// Every sound is made in the browser with Web Audio, so there are no files to load.
const STORE = 'reef-muted';

export function createSound() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;
  try { muted = localStorage.getItem(STORE) === '1'; } catch { /* storage blocked */ }
  const last = {};

  /** True at most once every `gap` seconds for each kind of sound. */
  function ready(kind, gap) {
    if (!ctx || muted || ctx.state !== 'running') return false;
    if (ctx.currentTime - (last[kind] ?? -Infinity) < gap) return false;
    last[kind] = ctx.currentTime;
    return true;
  }

  /** One note that slides from one pitch to another and fades out. */
  function tone(from, to, length, volume, { delay = 0, type = 'sine' } = {}) {
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** A low wash of water that slowly swells, with a bubble now and then. */
  function startAmbient() {
    noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let level = 0;
    for (let i = 0; i < data.length; i++) {
      level = (level + (Math.random() * 2 - 1) * 0.02) / 1.02;
      data[i] = level * 3.5;
    }
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    const gain = ctx.createGain();
    gain.gain.value = 0.22;
    const swell = ctx.createOscillator();
    const depth = ctx.createGain();
    swell.frequency.value = 0.11;
    depth.gain.value = 170;
    swell.connect(depth).connect(filter.frequency);
    source.connect(filter).connect(gain).connect(master);
    source.start();
    swell.start();
    setInterval(() => {
      if (Math.random() > 0.45 || !ready('bubble', 0.5)) return;
      const pitch = 320 + Math.random() * 380;
      for (let i = 0; i < 1 + Math.floor(Math.random() * 3); i++) tone(pitch + i * 60, (pitch + i * 60) * 2, 0.09, 0.035, { delay: i * 0.11 });
    }, 900);
  }

  // Browsers only allow sound after a tap, click or key press.
  function unlock() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || muted) return;
    if (!ctx) {
      ctx = new Context();
      master = ctx.createGain();
      master.connect(ctx.destination);
      startAmbient();
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
  }
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (!muted) ctx.resume();
  });

  return {
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(STORE, muted ? '1' : '0'); } catch { /* storage blocked */ }
      if (muted) ctx?.suspend();
      else unlock();
      return muted;
    },
    eat() {
      if (!ready('eat', 0.08)) return;
      tone(520, 180, 0.09, 0.22, { type: 'triangle' });
      tone(700, 1100, 0.07, 0.08, { delay: 0.07 });
    },
    evolve() {
      if (!ready('evolve', 3)) return;
      [392, 494, 587, 784, 988].forEach((f, i) => tone(f, f * 1.01, 0.55, 0.14, { delay: i * 0.1, type: 'triangle' }));
    },
    /** An arcade-style alert: a punchy kick, a fast climbing run and a double zap. Call it for as long as there is danger. */
    shark(gap) {
      if (!ready('shark', gap)) return;
      tone(180, 55, 0.22, 0.4);
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, f * 1.03, 0.09, 0.07, { delay: i * 0.055, type: 'square' }));
      [0.38, 0.52].forEach((delay) => {
        tone(880, 1760, 0.12, 0.09, { delay, type: 'sawtooth' });
        tone(1760, 2637, 0.12, 0.08, { delay, type: 'triangle' });
        tone(150, 60, 0.12, 0.28, { delay });
      });
    },
  };
}
