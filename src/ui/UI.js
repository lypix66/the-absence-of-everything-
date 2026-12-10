// Narrative & HUD layer (DOM). Typography carries the voice of the game:
// a serif for what is said, a quiet sans for what is merely practical.
const $ = (id) => document.getElementById(id);
import { gwait as wait } from '../core/time.js';
import { G } from '../render/glsl.js';

export class UI {
  constructor(audio) {
    this.audio = audio;
    this.el = {
      sub: $('subtitle'), speaker: $('speaker'), line: $('line'),
      choices: $('choices'),
      fragment: $('fragment'), hint: $('hint'), prompt: $('prompt'),
      chapter: $('chapter'), center: $('center-text'), dot: $('dot'), toast: $('toast'),
    };
    this.choiceState = null;
    this.hintTimer = null;
    this.skipRequested = false;
  }

  // --- spoken lines ---
  async say(speaker, text, { hold = null, murmur = true, pitch = 92, style = 'other', voice = null } = {}) {
    const { sub, speaker: sp, line } = this.el;
    sp.textContent = speaker || '';
    sub.dataset.style = style;
    line.innerHTML = '';
    // words fade in one after another, like a thought forming
    const words = text.split(' ');
    words.forEach((w, i) => {
      const s = document.createElement('span');
      s.textContent = w + (i < words.length - 1 ? ' ' : '');
      s.style.animationDelay = `${i * 55}ms`;
      line.appendChild(s);
    });
    sub.classList.add('show');
    if (murmur && style !== 'narration') {
      if (voice === 'kai') this.audio.kaiVoice?.(text); else this.audio.murmur(text, { pitch });
    }
    const ms = hold ?? Math.max(2600, 900 + text.length * 52);
    this.skipRequested = false;
    const t0 = G.uTime.value;
    while ((G.uTime.value - t0) * 1000 < ms && !this.skipRequested) await wait(50);
    this.skipRequested = false;
    sub.classList.remove('show');
    await wait(480);
  }
  skip() { this.skipRequested = true; }

  // Ambient lines (inhabitants talking among themselves, Kai thinking aloud
  // while walking): never block, never steal the camera; queued and short.
  bark(speaker, text, { ms = null } = {}) {
    const b = document.getElementById('bark');
    if (!b) return;
    const el = document.createElement('div');
    el.className = 'bark-line';
    el.innerHTML = `<b></b><span></span>`;
    el.querySelector('b').textContent = speaker;
    el.querySelector('span').textContent = text;
    b.appendChild(el);
    while (b.children.length > 3) b.firstChild.remove();
    requestAnimationFrame(() => el.classList.add('show'));
    const hold = ms ?? Math.max(3200, 1200 + text.length * 55);
    wait(hold).then(() => { el.classList.remove('show'); wait(900).then(() => el.remove()); });
  }

  // A pause that is part of the dialogue (silences are written, not incidental).
  async silence(ms) { await wait(ms); }

  // --- choices (+ the option to say nothing) ---
  choose(options, { silenceAfter = 11000, allowSilence = true } = {}) {
    const { choices } = this.el;
    choices.innerHTML = '';
    const all = allowSilence ? [...options, { text: '…', silence: true }] : [...options];
    all.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'choice' + (o.silence ? ' quiet' : '');
      b.innerHTML = `<kbd>${i + 1}</kbd><span></span>`;
      b.querySelector('span').textContent = o.silence ? 'Ne rien dire' : o.text;
      b.addEventListener('click', () => this.resolveChoice(i));
      b.addEventListener('mouseenter', () => this.highlight(i));
      choices.appendChild(b);
    });
    const track = document.createElement('div');
    track.id = 'silence-track'; track.innerHTML = '<div id="silence-bar"></div>';
    if (allowSilence) choices.appendChild(track);
    const silenceBar = track.firstChild;
    choices.classList.add('show');
    silenceBar.style.transform = 'scaleX(0)';
    return new Promise((resolve) => {
      const st = (this.choiceState = { all, resolve, idx: 0 });
      this.highlight(0);
      // waiting is an answer: the silence bar fills on game time (frozen in pause)
      const t0 = G.uTime.value;
      (async () => {
        while (this.choiceState === st) {
          await wait(50);
          const k = (G.uTime.value - t0) * 1000 / silenceAfter;
          silenceBar.style.transform = `scaleX(${Math.min(1, k)})`;
          if (allowSilence && k >= 1 && this.choiceState === st) this.resolveChoice(all.length - 1, true);
        }
      })();
    });
  }
  get choosing() { return !!this.choiceState; }
  highlight(i) {
    if (!this.choiceState) return;
    const n = this.choiceState.all.length;
    this.choiceState.idx = ((i % n) + n) % n;
    [...this.el.choices.children].forEach((c, k) => c.classList.toggle('active', k === this.choiceState.idx));
  }
  nav(d) { if (this.choiceState) { this.highlight(this.choiceState.idx + d); this.audio.tick(1500, 0.015); } }
  confirm() { if (this.choiceState) this.resolveChoice(this.choiceState.idx); }
  resolveChoice(i, timedOut = false) {
    const st = this.choiceState; if (!st || i >= st.all.length) return;
    this.choiceState = null;
    this.el.choices.classList.remove('show');
    const o = st.all[i];
    this.audio.tick(o.silence ? 600 : 1100, 0.025);
    st.resolve(o.silence ? { silence: true, timedOut } : { index: i, text: o.text });
  }

  // --- memory fragments: large, centred, slow ---
  async fragment(lines, { hold = 9000 } = {}) {
    const f = this.el.fragment;
    f.innerHTML = '';
    lines.forEach((l, i) => {
      const p = document.createElement('p');
      p.textContent = l; p.style.animationDelay = `${0.4 + i * 1.6}s`;
      f.appendChild(p);
    });
    f.classList.add('show');
    await wait(hold + lines.length * 1200);
    f.classList.remove('show');
    await wait(1800);
  }

  // Centre text used by the intro and the end.
  async center(text, { hold = 3200, cls = '' } = {}) {
    const c = this.el.center;
    c.className = cls; c.textContent = text;
    void c.offsetWidth; c.classList.add('show');
    await wait(hold);
    c.classList.remove('show');
    await wait(1600);
  }

  async chapter(numeral, title, question, { hold = 5200 } = {}) {
    const c = this.el.chapter;
    c.querySelector('.num').textContent = numeral;
    c.querySelector('.ttl').textContent = title;
    c.querySelector('.q').textContent = question;
    c.classList.add('show');
    await wait(hold);
    c.classList.remove('show');
    await wait(2000);
  }

  hint(text, ms = 6000) {
    const h = this.el.hint;
    clearTimeout(this.hintTimer);
    h.innerHTML = text; h.classList.add('show');
    this.hintTimer = setTimeout(() => h.classList.remove('show'), ms);
  }
  hideHint() { this.el.hint.classList.remove('show'); }

  prompt(text) {
    const p = this.el.prompt;
    if (text) { p.innerHTML = text; p.classList.add('show'); this.el.dot.classList.add('focus'); }
    else { p.classList.remove('show'); this.el.dot.classList.remove('focus'); }
    const ta = document.getElementById('t-act');
    if (ta) { ta.classList.toggle('ready', !!text); if (text) ta.textContent = text.replace(/<kbd>.*?<\/kbd>/g, '').replace(/<[^>]+>/g, '').trim(); }
  }
  toast(text, ms = 3500) {
    const t = this.el.toast; t.textContent = text; t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), ms);
  }
}
