// All sound is synthesized with WebAudio (no files): fire crackle, wind, a slow music box,
// and small effects. Starts on the first user gesture (browsers require one).
let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let musicGain: GainNode | undefined;
let reverb: ConvolverNode | undefined;
let started = false;
let muted = false;

function noiseBuffer(c: AudioContext, seconds: number, brown = false) {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }
  return buf;
}

function impulse(c: AudioContext, seconds: number) {
  const buf = c.createBuffer(2, c.sampleRate * seconds, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  }
  return buf;
}

function loopNoise(c: AudioContext, brown: boolean, filter: BiquadFilterType, freq: number, gain: number) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, 4, brown);
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(master!);
  src.start();
  return g;
}

/** One short noise burst through a filter: crackles, paper, whooshes. */
function burst(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', sweepTo?: number) {
  if (!ctx || !master || muted) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, dur + 0.05);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.05);
}

function tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0, toReverb = true) {
  if (!ctx || !master || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(toReverb && reverb ? reverb : master);
  if (toReverb) g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// A minor pentatonic around A4: calm and never clashes.
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];

function scheduleMusic() {
  if (!ctx || !musicGain) return;
  const note = SCALE[Math.floor(Math.random() * SCALE.length)];
  if (!muted) {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = note;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    o.connect(g).connect(musicGain);
    o.start(t);
    o.stop(t + 3);
  }
  setTimeout(scheduleMusic, 1400 + Math.random() * 2600);
}

function scheduleCrackle() {
  if (Math.random() < 0.7) burst(0.03 + Math.random() * 0.05, 1500 + Math.random() * 3500, 2, 0.05 + Math.random() * 0.12, 'highpass');
  setTimeout(scheduleCrackle, 60 + Math.random() * 420);
}

export function startAudio() {
  if (started) {
    void ctx?.resume();
    return;
  }
  started = true;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, 2.5);
  const rv = ctx.createGain();
  rv.gain.value = 0.35;
  reverb.connect(rv).connect(master);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.7;
  musicGain.connect(reverb);
  musicGain.connect(master);

  loopNoise(ctx, true, 'lowpass', 380, 0.22); // fire rumble
  const wind = loopNoise(ctx, false, 'lowpass', 420, 0.018); // wind outside
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.014;
  lfo.connect(lfoGain).connect(wind.gain);
  lfo.start();
  scheduleCrackle();
  setTimeout(scheduleMusic, 1500);
}

export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.1);
}
export const isMuted = () => muted;

export const sfx = {
  whoosh: () => burst(0.55, 300, 1.2, 0.35, 'bandpass', 2400),
  flare: () => {
    burst(1.4, 120, 0.7, 0.5, 'lowpass', 900);
    for (let i = 0; i < 6; i++) setTimeout(() => burst(0.04, 2500 + Math.random() * 3000, 2, 0.2, 'highpass'), i * 90 + Math.random() * 80);
  },
  chime: (i = 0) => {
    tone(SCALE[(i * 2) % SCALE.length] * 2, 1.6, 0.06, 'sine', 0);
    tone(SCALE[(i * 2 + 2) % SCALE.length] * 2, 1.6, 0.04, 'sine', 0.08);
  },
  paper: () => burst(0.07, 3800, 0.8, 0.04, 'highpass'),
  tick: () => {
    burst(0.02, 4000, 3, 0.1, 'bandpass');
    tone(880, 0.4, 0.04, 'sine', 0.01);
  },
  bell: () => {
    tone(523.25, 2.4, 0.12, 'sine');
    tone(659.25, 2.4, 0.08, 'sine', 0.15);
    tone(783.99, 2.6, 0.08, 'sine', 0.3);
  },
  click: () => tone(660, 0.15, 0.04, 'triangle', 0, false),
  /** A short cartoon meow: a sawtooth that rises then falls, through a moving band-pass. */
  meow: () => {
    if (!ctx || !master || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t);
    o.frequency.linearRampToValueAtTime(820, t + 0.18);
    o.frequency.linearRampToValueAtTime(430, t + 0.6);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(900, t);
    f.frequency.linearRampToValueAtTime(1800, t + 0.2);
    f.frequency.linearRampToValueAtTime(700, t + 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.06);
    g.gain.setValueAtTime(0.2, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    o.connect(f).connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.7);
  },
  /** A purr: low rumble pulsing about 26 times a second. */
  purr: () => {
    if (!ctx || !master || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 2, true);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 280;
    const pulse = ctx.createGain();
    pulse.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 26;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(pulse.gain);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.9, t + 0.3);
    env.gain.setValueAtTime(0.9, t + 1.3);
    env.gain.linearRampToValueAtTime(0, t + 1.9);
    src.connect(f).connect(pulse).connect(env).connect(master);
    src.start(t);
    lfo.start(t);
    src.stop(t + 2);
    lfo.stop(t + 2);
  },
  /** Sleigh-bell jingle. */
  jingle: (n = 7) => {
    for (let i = 0; i < n; i++) tone(2200 + Math.random() * 1600, 0.35, 0.025, 'triangle', i * 0.045 + Math.random() * 0.03);
  },
  /** A glass ornament tink, pitched by index. */
  tink: (i = 0) => tone(SCALE[i % SCALE.length] * 4, 0.9, 0.035, 'sine'),
  /** Rising sparkle arpeggio. */
  sparkle: () => SCALE.forEach((f, i) => tone(f * 2, 0.8, 0.03, 'sine', i * 0.06)),
  cuckoo: () => {
    tone(659.25, 0.35, 0.09, 'triangle', 0);
    tone(523.25, 0.5, 0.09, 'triangle', 0.28);
  },
  /** Soft cushion thump. */
  thump: () => burst(0.18, 140, 0.8, 0.35, 'lowpass', 60),
  boing: () => {
    if (!ctx || !master || muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(260, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.45);
  },
  sip: () => burst(0.25, 900, 1.5, 0.08, 'bandpass', 2200),
};
