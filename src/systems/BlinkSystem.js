// Closing the eyes. The renderer already fades vision (G.uEyes) and the audio
// engine muffles the world; this system gives the gesture consequences:
// "shifts" registered by the world fire when the player opens their eyes again
// after keeping them closed long enough inside a shift's zone.
//   shift: { id, zone: (pos) => bool, minClosed (s), enabled: () => bool, onReopen(closed), once }
// It also tells the HUD when something is waiting behind the eyelids, so the
// player always knows this is their gesture, never a random event.
export class BlinkSystem {
  constructor(game) {
    this.game = game;
    this.shifts = [];
    this.closedT = 0;
    this.wasClosed = false;
    this.el = document.getElementById('blink-hint');
    this.totalBlinks = 0;
  }
  add(s) { this.shifts.push({ minClosed: 1.2, once: true, done: false, ...s }); return s; }
  remove(id) { this.shifts = this.shifts.filter((s) => s.id !== id); }
  available(pos) { return this.shifts.find((s) => !s.done && (!s.enabled || s.enabled()) && s.zone(pos)); }

  update(dt, eyes, pos) {
    const closed = eyes > 0.92;
    if (closed) this.closedT += dt;
    if (this.wasClosed && eyes < 0.5) {
      // eyes reopened
      const c = this.closedT;
      if (c > 0.35) this.totalBlinks++;
      for (const s of this.shifts) {
        if (s.done || (s.enabled && !s.enabled()) || !s.zone(pos) || c < s.minClosed) continue;
        if (s.once) s.done = true;
        s.onReopen?.(c);
      }
      this.closedT = 0;
      this.wasClosed = false;
    }
    if (closed) this.wasClosed = true;
    if (!closed && !this.wasClosed) this.closedT = 0;
    const av = this.available(pos);
    this.el?.classList.toggle('on', !!av && eyes < 0.5);
  }
}
