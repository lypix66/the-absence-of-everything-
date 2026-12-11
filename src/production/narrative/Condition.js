// Tiny, safe condition language for dialogue and triggers (no eval):
//   met_keeper && !angry
//   trust.keeper >= 2 || (silences > 1 && mood.keeper.valence < 0)
//   choice.intro == 'silence'
// Identifiers are resolved by a resolver(name) supplied by the caller.
const TOK = /\s*(>=|<=|==|!=|&&|\|\||[()!<>]|-?\d+(?:\.\d+)?|'[^']*'|"[^"]*"|true|false|[A-Za-z_][\w.:-]*)/y;

export function tokenize(src) {
  const out = []; TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) {
    const start = TOK.lastIndex; const m = TOK.exec(src);
    if (!m) { if (/^\s*$/.test(src.slice(start))) break; throw new Error(`condition invalide près de « ${src.slice(start, start + 12)} »`); }
    out.push(m[1]);
  }
  return out;
}

export function parse(src) {
  const t = tokenize(src); let i = 0;
  const peek = () => t[i], next = () => t[i++];
  const expect = (v) => { if (next() !== v) throw new Error(`« ${v} » attendu dans « ${src} »`); };
  function or() { let l = and(); while (peek() === '||') { next(); const r = and(); const a = l; l = { op: '||', a, b: r }; } return l; }
  function and() { let l = cmp(); while (peek() === '&&') { next(); const r = cmp(); const a = l; l = { op: '&&', a, b: r }; } return l; }
  function cmp() { const l = unary(); if (['>=', '<=', '==', '!=', '<', '>'].includes(peek())) { const op = next(); return { op, a: l, b: unary() }; } return l; }
  function unary() { if (peek() === '!') { next(); return { op: '!', a: unary() }; } return atom(); }
  function atom() {
    const v = next();
    if (v === undefined) throw new Error(`condition incomplète : « ${src} »`);
    if (v === '(') { const e = or(); expect(')'); return e; }
    if (/^-?\d/.test(v)) return { lit: Number(v) };
    if (v === 'true' || v === 'false') return { lit: v === 'true' };
    if (/^['"]/.test(v)) return { lit: v.slice(1, -1) };
    if (/^[A-Za-z_]/.test(v)) return { id: v };
    throw new Error(`jeton inattendu « ${v} » dans « ${src} »`);
  }
  const e = or();
  if (i < t.length) throw new Error(`jeton en trop « ${t[i]} » dans « ${src} »`);
  return e;
}

export function evaluate(ast, resolve) {
  if ('lit' in ast) return ast.lit;
  if ('id' in ast) return resolve(ast.id);
  const a = () => evaluate(ast.a, resolve), b = () => evaluate(ast.b, resolve);
  switch (ast.op) {
    case '!': return !a();
    case '&&': return !!a() && !!b();
    case '||': return !!a() || !!b();
    case '==': return a() == b(); // eslint-disable-line eqeqeq
    case '!=': return a() != b(); // eslint-disable-line eqeqeq
    case '<': return (a() ?? 0) < (b() ?? 0);
    case '>': return (a() ?? 0) > (b() ?? 0);
    case '<=': return (a() ?? 0) <= (b() ?? 0);
    case '>=': return (a() ?? 0) >= (b() ?? 0);
  }
  throw new Error('opérateur inconnu ' + ast.op);
}
const cache = new Map();
export function check(src, resolve) {
  if (typeof src === 'function') return !!src(resolve);
  if (typeof src === 'boolean') return src;
  if (!cache.has(src)) cache.set(src, parse(src));
  return !!evaluate(cache.get(src), resolve);
}
// identifiers used by a condition (lint: unknown flags, speakers)
export function identifiers(src) { const out = []; const walk = (n) => { if (!n) return; if (n.id) out.push(n.id); walk(n.a); walk(n.b); }; walk(parse(src)); return out; }
