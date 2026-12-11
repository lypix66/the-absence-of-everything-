// Who speaks when. Conversations are requested with a priority:
//   bark (1)     passing remark, interrupted by anything
//   ambient (2)  overheard exchange, waits or is interrupted by main
//   main (3)     story conversation, never interrupted, never interleaved
// Requests from the same source respect a cooldown; a lower-priority request
// arriving while something more important plays is dropped (barks) or queued.
export const PRIORITY = { bark: 1, ambient: 2, main: 3 };

export class ConversationManager {
  constructor({ bus = null, clock = () => 0 } = {}) { this.bus = bus; this.clock = clock; this.current = null; this.queue = []; this.cool = new Map(); this.log = []; }
  // run(token) => Promise ; token.cancelled is set on interruption (runner.cancel)
  request({ id, priority = 'main', run, cancel = null, cooldown = 0, source = id }) {
    const pr = PRIORITY[priority] ?? 3, now = this.clock();
    if ((this.cool.get(source) ?? -Infinity) > now) { this.note(id, 'cooldown'); return Promise.resolve({ status: 'cooldown' }); }
    const req = { id, pr, run, cancel, cooldown, source, priority };
    if (this.current) {
      if (pr > this.current.pr && this.current.pr < PRIORITY.main) { this.interrupt(); }
      else if (pr === PRIORITY.bark) { this.note(id, 'dropped'); return Promise.resolve({ status: 'dropped' }); }
      else return new Promise((res) => { req.res = res; this.queue.push(req); this.queue.sort((a, b) => b.pr - a.pr); this.note(id, 'queued'); });
    }
    return this.start(req);
  }
  async start(req) {
    this.current = req; this.note(req.id, 'start'); this.bus?.emit('conversation.start', { id: req.id, priority: req.priority });
    let result;
    try { result = await req.run(); } finally {
      this.cool.set(req.source, this.clock() + req.cooldown);
      const status = req.interrupted ? 'interrupted' : 'done';
      this.note(req.id, status); this.bus?.emit('conversation.end', { id: req.id, status });
      if (this.current === req) this.current = null;
      req.res?.({ status, result });
      const next = this.queue.shift(); if (next && !this.current) this.start(next);
    }
    return { status: req.interrupted ? 'interrupted' : 'done', result };
  }
  interrupt() { const c = this.current; if (!c) return; c.interrupted = true; c.cancel?.(); this.bus?.emit('conversation.interrupted', { id: c.id }); this.current = null; }
  get busy() { return !!this.current; }
  note(id, what) { this.log.push({ id, what, t: this.clock() }); }
}
