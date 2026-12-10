// Reusable dialogue runner.
//
// A dialogue is an array of steps, nested for branches, so long conversations
// stay readable as data (see worlds/threshold/story.js):
//   ['kai', 'Texte.', { expr: 'curious', hold: 3000 }]   a spoken line
//   { choice: [{ text, set, then: [...] }, ...], silence: [...], id, timeout, noSilence }
//   { if: 'flag' | (save) => bool, then: [...], else: [...] }
//   { set: { flag: value } } | { inc: 'flag' } | { expr: 'sad' } (Kai)
//   { call: 'name', arg } -> world.dialogueCall(name, arg)   (scripted events)
//   { wait: ms }   { pause: ms } (a written silence)
// Speakers are registered with a display name, a voice and an optional actor
// (actor.setSpeaking / actor.headPosition / actor.setExpression).
import { gwait as wait } from '../core/time.js';

export class DialogueSystem {
  constructor(game) {
    this.game = game;
    this.speakers = {};
    this.active = null;
    this.handlers = {};
    this.log = [];
  }
  speaker(id, def) { this.speakers[id] = def; }
  on(name, fn) { this.handlers[name] = fn; }
  get busy() { return !!this.active; }

  cond(c) {
    const save = this.game.save;
    if (typeof c === 'function') return !!c(save);
    if (typeof c === 'string') return c.startsWith('!') ? !save.has(c.slice(1)) : save.has(c);
    return !!c;
  }

  // focus: conversation (player looks at the speaker, slows down); ambient: overlay only
  async run(steps, { id = 'dlg', focus = true, with: withActor = null } = {}) {
    while (this.active) await wait(100); // never interleave two conversations
    const token = (this.active = { id, focus, withActor });
    const { player } = this.game;
    if (focus) { player.speedMul = 0.35; }
    try { await this.exec(steps, token, id); }
    finally {
      if (focus) { player.speedMul = 1; player.lookTarget = null; player.lookTargetWeight = 0; }
      for (const s of Object.values(this.speakers)) s.actor?.setSpeaking?.(false);
      this.active = null;
    }
  }

  async exec(steps, token, id) {
    const { ui, save } = this.game;
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      if (Array.isArray(st) && typeof st[0] === 'string' && typeof st[1] === 'string') {
        await this.line(st[0], st[1], st[2] || {}, token);
      } else if (Array.isArray(st)) {
        await this.exec(st, token, id);
      } else if (st.choice) {
        const opts = st.choice.filter((o) => !o.if || this.cond(o.if));
        const r = await ui.choose(opts.map((o) => ({ text: o.text })), { silenceAfter: st.timeout || 16000, allowSilence: !st.noSilence });
        const cid = st.id || `${id}.${i}`;
        if (r.silence) { save.choice(cid, 'silence'); save.inc('silences'); if (st.silence) await this.exec(st.silence, token, id); }
        else {
          const o = opts[r.index]; save.choice(cid, o.key ?? r.index);
          if (o.set) Object.entries(o.set).forEach(([k, v]) => save.set(k, v));
          this.log.push({ id: cid, text: o.text });
          if (o.then) await this.exec(o.then, token, id);
        }
      } else if ('if' in st) {
        if (this.cond(st.if)) { if (st.then) await this.exec(st.then, token, id); }
        else if (st.else) await this.exec(st.else, token, id);
      } else if (st.set) Object.entries(st.set).forEach(([k, v]) => save.set(k, v));
      else if (st.inc) save.inc(st.inc);
      else if (st.expr) this.speakers.kai?.actor?.setExpression?.(st.expr);
      else if (st.call) { const h = this.handlers[st.call]; if (h) await h(st.arg); }
      else if (st.wait || st.pause) await wait(st.wait || st.pause);
    }
  }

  async line(who, text, opt, token) {
    const { ui, player } = this.game;
    const sp = this.speakers[who] || { name: who };
    const actor = sp.actor;
    if (opt.expr && this.speakers.kai?.actor) this.speakers.kai.actor.setExpression(opt.expr);
    if (actor) {
      actor.setSpeaking?.(true);
      if (token.focus && actor.headPosition) { player.lookTarget = actor.headPosition(); player.lookTargetWeight = opt.look ?? 1.6; }
    }
    this.log.push({ who, text });
    await ui.say(sp.name, text, { hold: opt.hold, pitch: sp.pitch ?? 92, style: sp.style || 'other', voice: sp.voice });
    actor?.setSpeaking?.(false);
  }
}
