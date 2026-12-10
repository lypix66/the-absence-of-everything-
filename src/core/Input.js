// Keyboard / mouse input. Uses physical key codes so ZQSD (AZERTY) and WASD
// (QWERTY) both work without configuration. Falls back to drag-to-look when
// pointer lock is refused (sandboxed frames, some browsers).
export const IS_TOUCH = typeof window !== 'undefined' &&
  (/[?&]touch=1/.test(location.search) || / AbsenceApp/.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0));

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.dx = 0; this.dy = 0;
    this.locked = false;
    this.dragLook = false;   // fallback mode
    this.dragging = false;
    this.rightDown = false;
    this.sensitivity = 1;
    this.listeners = {};
    this.enabled = false;
    this.touch = IS_TOUCH;
    this.stick = { f: 0, s: 0, run: false };
    this.touchEyes = false;
    if (this.touch) this.initTouch();

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (!this.enabled) return;
      if (e.code === 'KeyE' || e.code === 'Enter') this.emit('interact');
      if (/^Digit[1-4]$/.test(e.code)) this.emit('choose', Number(e.code.slice(5)) - 1);
      if (e.code === 'ArrowUp') this.emit('choiceNav', -1);
      if (e.code === 'ArrowDown') this.emit('choiceNav', 1);
      if (e.code === 'Escape' && this.dragLook) this.emit('pause');
      if (e.code === 'KeyP') this.emit('pause');
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.rightDown = false; });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 2) this.rightDown = true;
      if (e.button === 0) {
        if (this.locked) this.emit('interact');
        else if (this.dragLook) this.dragging = true;
      }
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 2) this.rightDown = false;
      if (e.button === 0) this.dragging = false;
    });
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked || (this.dragLook && this.dragging)) {
        const k = this.dragLook && !this.locked ? 1.6 : 1;
        this.dx += e.movementX * k; this.dy += e.movementY * k;
      }
    });
    canvas.addEventListener('wheel', (e) => { if (this.enabled) this.emit('choiceNav', Math.sign(e.deltaY)); }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (was && !this.locked) this.emit('pause');
    });
  }

  get enabled() { return this._enabled; }
  set enabled(v) {
    this._enabled = v;
    if (!v) { this.touchEyes = false; this.stick = { f: 0, s: 0, run: false }; }
    document.body.classList.toggle('playing', !!v);
  }

  // Must be called from a user gesture.
  async lock() {
    if (this.touch) return;
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: false });
      if (p && p.then) await p;
      this.dragLook = false;
    } catch (err) {
      this.dragLook = true;
    }
    // Some browsers fail silently: detect after a beat.
    setTimeout(() => { if (!this.locked) this.dragLook = true; }, 400);
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  // Touch layout: left half = virtual stick (appears where the thumb lands),
  // right half = drag to look; buttons for eyes, interaction and pause.
  initTouch() {
    document.body.classList.add('touch');
    const root = document.getElementById('touch');
    const base = document.getElementById('stick'), knob = document.getElementById('knob');
    const R = 56;
    let stickId = null, sx = 0, sy = 0, lookId = null, lx = 0, ly = 0;
    const btn = (id, down, up) => {
      const b = document.getElementById(id);
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); down(); }, { passive: false });
      const end = (e) => { e.preventDefault(); e.stopPropagation(); b.classList.remove('on'); up && up(); };
      b.addEventListener('touchend', end, { passive: false });
      b.addEventListener('touchcancel', end, { passive: false });
    };
    btn('t-eyes', () => { if (this.enabled) this.touchEyes = true; }, () => { this.touchEyes = false; });
    btn('t-act', () => { if (this.enabled) this.emit('interact'); });
    btn('t-pause', () => { if (this.enabled) this.emit('pause'); });
    root.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.42 && stickId === null) {
          stickId = t.identifier; sx = t.clientX; sy = t.clientY;
          base.style.left = sx + 'px'; base.style.top = sy + 'px'; base.classList.add('on');
          knob.style.transform = 'translate(-50%,-50%)';
        } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
      }
    }, { passive: false });
    root.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          let dx = t.clientX - sx, dy = t.clientY - sy;
          const d = Math.hypot(dx, dy), m = Math.min(d, R) / (d || 1);
          dx *= m; dy *= m;
          knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
          const dead = (v) => (Math.abs(v) < 0.18 ? 0 : v);
          this.stick = { f: dead(-dy / R), s: dead(dx / R), run: d > R * 1.6 };
        } else if (t.identifier === lookId) {
          this.dx += (t.clientX - lx) * 2.2; this.dy += (t.clientY - ly) * 2.2;
          lx = t.clientX; ly = t.clientY;
        }
      }
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) { stickId = null; this.stick = { f: 0, s: 0, run: false }; base.classList.remove('on'); }
        if (t.identifier === lookId) lookId = null;
      }
    };
    root.addEventListener('touchend', end);
    root.addEventListener('touchcancel', end);
  }

  on(evt, fn) { (this.listeners[evt] ||= []).push(fn); }
  emit(evt, arg) { (this.listeners[evt] || []).forEach((f) => f(arg)); }

  axis() {
    if (this.touch && (this.stick.f || this.stick.s)) return { ...this.stick };
    const k = this.keys;
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    return { f, s, run: k.has('ShiftLeft') || k.has('ShiftRight') };
  }
  eyesHeld() { return this.enabled && (this.keys.has('KeyF') || this.keys.has('Space') || this.rightDown || this.touchEyes); }
  consumeLook() { const d = [this.dx * this.sensitivity, this.dy * this.sensitivity]; this.dx = 0; this.dy = 0; return d; }
}
