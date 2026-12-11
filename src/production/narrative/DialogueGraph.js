// Dialogue graphs: conversations authored as nodes (JSON-friendly), with
// conditions, choices, silence, personality reactions, flags, events and
// calls. The runner is headless: the UI is an adapter, so the same graph runs
// in the game, in the sandbox and in tests.
//
// { id, start, speakers: { keeper: { name: 'La Gardienne' } }, nodes: {
//   a: { say: ['keeper', 'Texte.'], expr: 'serene', next: 'b' },
//   b: { choice: [{ text: '…', next: 'c', if: 'trust.keeper >= 1', set: { f: true }, react: { keeper: 'kindness' } }],
//        timeout: 16, silence: 'd' },
//   c: { if: 'met && !angry', then: 'x', else: 'y' },
//   d: { set: { k: 1 }, inc: 'silences', emit: 'quest.start', call: 'openDoor', arg: 1, wait: 0.5, next: null },
// } }
import { check, identifiers } from './Condition.js';

export class DialogueGraph {
  constructor(def) { this.def = def; this.id = def.id; this.nodes = def.nodes; this.start = def.start; this.speakers = def.speakers || {}; }

  // static analysis used by the lint and the tests
  validate({ canon = [], expressions = null, maxLen = 170 } = {}) {
    const errors = [], warnings = [], N = this.nodes;
    const targets = (n) => [n.next, n.then, n.else, n.silence, ...(n.choice || []).map((c) => c.next)].filter((x) => x !== undefined && x !== null);
    if (!N[this.start]) errors.push(`start « ${this.start} » absent`);
    for (const [id, n] of Object.entries(N)) {
      for (const t of targets(n)) if (!N[t]) errors.push(`${id} → « ${t} » inexistant`);
      if (n.say) {
        const [who, text] = n.say;
        if (!this.speakers[who] && who !== 'narrator') errors.push(`${id} : locuteur « ${who} » non déclaré`);
        if (!text || !text.trim()) errors.push(`${id} : texte vide`);
        else if (text.length > maxLen) warnings.push(`${id} : ${text.length} caractères (> ${maxLen})`);
        for (const c of canon) if (text !== c && similarity(text, c) > 0.75) errors.push(`${id} : reformulation d'une réplique canonique (« ${c} ») interdite`);
      }
      if (expressions && n.expr && !expressions.includes(n.expr)) errors.push(`${id} : expression inconnue « ${n.expr} »`);
      const conds = [n.if, ...(n.choice || []).map((c) => c.if)].filter((c) => typeof c === 'string');
      for (const c of conds) { try { identifiers(c); } catch (e) { errors.push(`${id} : ${e.message}`); } }
      if (n.choice && !n.choice.length) errors.push(`${id} : choix vide`);
      if (!n.choice && !('if' in n) && !n.say && !n.set && !n.inc && !n.emit && !n.call && n.wait === undefined && n.react === undefined) warnings.push(`${id} : nœud sans effet`);
    }
    // reachability + every path ends (no node without exit that is not terminal by design)
    const seen = new Set(), stack = [this.start];
    while (stack.length) { const id = stack.pop(); if (seen.has(id) || !N[id]) continue; seen.add(id); stack.push(...targets(N[id])); }
    for (const id of Object.keys(N)) if (!seen.has(id)) warnings.push(`${id} : inatteignable`);
    return { ok: errors.length === 0, errors, warnings, reachable: seen.size, nodes: Object.keys(N).length };
  }

  // compile to the game's DialogueSystem step format (tree). Merges are inlined;
  // cycles are rejected because the game format cannot loop.
  toSteps({ reactCall = 'react' } = {}) {
    const N = this.nodes;
    const walk = (id, path) => {
      const out = [];
      while (id) {
        if (path.includes(id)) throw new Error(`cycle via « ${id} » : non compilable vers le format du jeu`);
        path = [...path, id];
        const n = N[id];
        if (n.set) out.push({ set: n.set });
        if (n.inc) out.push({ inc: n.inc });
        if (n.react) out.push({ call: reactCall, arg: n.react });
        if (n.call) out.push({ call: n.call, arg: n.arg });
        if (n.emit) out.push({ call: 'emit', arg: n.emit });
        if (n.wait) out.push({ wait: n.wait * 1000 });
        if (n.say) out.push([n.say[0], n.say[1], n.expr ? { expr: n.expr } : {}]);
        if ('if' in n) {
          const c = n.if;
          out.push({ if: (save) => check(c, (k) => save.get(k)), then: n.then ? walk(n.then, path) : [], else: n.else ? walk(n.else, path) : [] });
          return out;
        }
        if (n.choice) {
          out.push({ id: `${this.id}.${id}`, timeout: (n.timeout ?? 16) * 1000, noSilence: n.silence === undefined,
            choice: n.choice.map((c, i) => ({ text: c.text, key: c.key ?? i, set: c.set, if: c.if ? (save) => check(c.if, (k) => save.get(k)) : undefined,
              then: [...(c.react ? [{ call: reactCall, arg: c.react }] : []), ...(c.next ? walk(c.next, path) : [])] })),
            silence: n.silence ? walk(n.silence, path) : undefined });
          return out;
        }
        id = n.next;
      }
      return out;
    };
    return walk(this.start, []);
  }
}

// adapters: { say(speakerId, text, node) => Promise, choose(options, { timeout }) => Promise<{ index } | { silence: true }>,
//             call(name, arg) => Promise|void }
// ctx: { save, personalities: { id: Personality }, bus }
export class ConversationRunner {
  constructor(graph, { adapters, save, personalities = {}, bus = null, actors = {} }) {
    this.g = graph instanceof DialogueGraph ? graph : new DialogueGraph(graph);
    this.a = adapters; this.save = save; this.p = personalities; this.bus = bus; this.actors = actors;
    this.cancelled = false; this.visited = []; this.lines = [];
  }
  resolve = (name) => {
    for (const p of Object.values(this.p)) { const v = p.resolve(name); if (v !== undefined) return v; }
    if (name.startsWith('choice.')) return this.save.choice(name.slice(7));
    return this.save.get(name);
  };
  cancel() { this.cancelled = true; }
  react(r) {
    for (const [who, kind] of Object.entries(r)) {
      const p = this.p[who]; if (!p) continue;
      const expr = p.react(kind);
      this.actors[who]?.setExpression?.(expr);
      this.bus?.emit('dialogue.react', { conversation: this.g.id, who, kind, expr, trust: p.rel.trust });
    }
  }
  async run() {
    const N = this.g.nodes; let id = this.g.start, steps = 0;
    this.bus?.emit('dialogue.start', { id: this.g.id });
    try {
      while (id && !this.cancelled) {
        if (++steps > 10000) throw new Error('boucle de dialogue sans fin');
        const n = N[id]; this.visited.push(id);
        if (n.set) for (const [k, v] of Object.entries(n.set)) this.save.set(k, v);
        if (n.inc) this.save.inc(n.inc);
        if (n.react) this.react(n.react);
        if (n.emit) this.bus?.emit(n.emit, { conversation: this.g.id, node: id });
        if (n.call) await this.a.call?.(n.call, n.arg);
        if (n.wait) await this.a.wait?.(n.wait);
        if (n.say) {
          const [who, text] = n.say;
          if (n.expr) this.actors[who]?.setExpression?.(n.expr);
          this.actors[who]?.setSpeaking?.(true, text);
          this.lines.push({ who, text, node: id });
          this.bus?.emit('dialogue.line', { id: this.g.id, node: id, who, text });
          await this.a.say(who, text, n);
          this.actors[who]?.setSpeaking?.(false);
          if (this.cancelled) break;
        }
        if ('if' in n) { id = check(n.if, this.resolve) ? n.then : n.else; continue; }
        if (n.choice) {
          const opts = n.choice.filter((c) => !c.if || check(c.if, this.resolve));
          const r = await this.a.choose(opts.map((c) => c.text), { timeout: n.timeout ?? 16, allowSilence: n.silence !== undefined });
          const cid = `${this.g.id}.${id}`;
          if (this.cancelled) break;
          if (r.silence) {
            this.save.choice(cid, 'silence'); this.save.inc('silences');
            this.bus?.emit('dialogue.choice', { id: this.g.id, node: id, silence: true });
            Object.values(this.p).forEach((p) => p.id in (this.g.speakers || {}) && p.react('silence'));
            id = n.silence; continue;
          }
          const c = opts[r.index];
          this.save.choice(cid, c.key ?? n.choice.indexOf(c));
          if (c.set) for (const [k, v] of Object.entries(c.set)) this.save.set(k, v);
          if (c.react) this.react(c.react);
          this.bus?.emit('dialogue.choice', { id: this.g.id, node: id, index: n.choice.indexOf(c), text: c.text });
          id = c.next; continue;
        }
        id = n.next;
      }
    } finally {
      for (const a of Object.values(this.actors)) a?.setSpeaking?.(false);
      this.bus?.emit('dialogue.end', { id: this.g.id, cancelled: this.cancelled, visited: this.visited.length });
    }
    return { cancelled: this.cancelled, visited: this.visited, lines: this.lines };
  }
}

// normalised word overlap (Dice on word bigrams) to catch reformulated canon lines
export function similarity(a, b) {
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const big = (w) => { const s = new Map(); for (let i = 0; i < w.length - 1; i++) { const k = w[i] + ' ' + w[i + 1]; s.set(k, (s.get(k) || 0) + 1); } return s; };
  const A = big(norm(a)), B = big(norm(b)); let inter = 0, na = 0, nb = 0;
  for (const v of A.values()) na += v; for (const v of B.values()) nb += v;
  for (const [k, v] of A) inter += Math.min(v, B.get(k) || 0);
  return na + nb ? (2 * inter) / (na + nb) : 0;
}
