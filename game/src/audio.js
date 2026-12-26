// Tiny synthesized sound effects (WebAudio, no files). Created lazily after a user gesture.

let context = null;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor) context = new AudioCtor();
  }
  if (context && context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, start, duration, type = 'sine', gain = 0.12, slideTo = null) {
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + start + duration);
  amp.gain.setValueAtTime(0, ctx.currentTime + start);
  amp.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.05);
}

function noise(start, duration, gain = 0.15, filterFreq = 400) {
  const ctx = ensureContext();
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, ctx.currentTime + start);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(ctx.currentTime + start);
}

export const sounds = {
  start() { tone(523, 0, 0.22); tone(659, 0.1, 0.22); tone(784, 0.2, 0.34); },
  shard() { tone(1047, 0, 0.16, 'triangle', 0.1); tone(1568, 0.07, 0.22, 'triangle', 0.08); },
  beacon() { tone(392, 0, 0.4); tone(587, 0.12, 0.4); tone(784, 0.24, 0.55); tone(1047, 0.38, 0.7, 'triangle', 0.09); },
  mount() { tone(330, 0, 0.14, 'triangle'); tone(440, 0.09, 0.18, 'triangle'); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.16, 0.5, 'triangle', 0.11)); },
  lose() { [440, 392, 330, 262].forEach((f, i) => tone(f, i * 0.22, 0.45, 'sine', 0.1)); },
  warn() { tone(880, 0, 0.14, 'square', 0.05); tone(880, 0.2, 0.14, 'square', 0.05); },
  growl() { tone(96, 0, 0.7, 'sawtooth', 0.14, 64); noise(0, 0.6, 0.06, 300); },
  thunder() { noise(0, 1.6, 0.28, 220); noise(0.08, 0.5, 0.18, 900); },
  rainStart() { noise(0, 1.2, 0.05, 2400); },
  pickup() { tone(659, 0, 0.14, 'triangle', 0.11); tone(988, 0.1, 0.24, 'triangle', 0.11); },
  quest() { tone(587, 0, 0.16, 'triangle', 0.1); tone(880, 0.12, 0.28, 'triangle', 0.1); },
  rps() { tone(440, 0, 0.1, 'triangle', 0.1); tone(554, 0.14, 0.1, 'triangle', 0.1); tone(659, 0.28, 0.16, 'triangle', 0.1); },
  sword() { tone(1568, 0, 0.3, 'sawtooth', 0.05, 392); },
  dragon() { tone(147, 0, 1.1, 'sawtooth', 0.13, 294); tone(220, 0.25, 0.9, 'triangle', 0.1, 440); noise(0.1, 0.9, 0.05, 700); },
  egg() { [1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.09, 0.2, 'sine', 0.09)); },
  wind() { noise(0, 0.9, 0.045, 1200); },
  // --- movement: hooves / footsteps / wheels, terrain-coloured ---
  hoof(tier = 1, terrain = 'road') {
    // tier 0 walk (soft pair), 1 trot (diagonal clip-clop), 2 gallop (4-beat roll)
    const hard = terrain === 'road' ? 900 : terrain === 'forest' ? 420 : 600;
    const vol = terrain === 'road' ? 0.16 : 0.1;
    if (tier === 0) { noise(0, 0.07, vol * 0.8, hard); noise(0.13, 0.07, vol * 0.65, hard); }
    else if (tier === 1) { noise(0, 0.06, vol, hard); noise(0.09, 0.06, vol * 0.85, hard); }
    else { [0, 0.07, 0.15, 0.21].forEach((d, i) => noise(d, 0.055, vol * (i === 3 ? 1.15 : 0.85), hard)); }
    tone(terrain === 'road' ? 210 : 140, 0, 0.06, 'sine', 0.05, 90);
  },
  step(terrain = 'grass', sprint = false) {
    const f = terrain === 'road' ? 1100 : terrain === 'forest' ? 2600 : 1500;
    noise(0, terrain === 'forest' ? 0.16 : 0.09, sprint ? 0.13 : 0.09, f); // leaves crackle in forest
    if (terrain === 'forest') noise(0.05, 0.1, 0.05, 3400);
    tone(120, 0, 0.05, 'sine', 0.035, 70);
  },
  wheel(terrain = 'road') {
    noise(0, 0.32, terrain === 'road' ? 0.05 : 0.035, terrain === 'road' ? 700 : 420);
    tone(96, 0, 0.22, 'triangle', 0.028, 74); // wooden creak
  },
  // Oar blade entering / leaving the water: a soft splash + drip.
  oarSplash(strong = false) {
    noise(0, strong ? 0.34 : 0.24, strong ? 0.16 : 0.11, 1500);
    noise(0.05, 0.2, 0.07, 2400);
    tone(strong ? 320 : 380, 0.02, 0.16, 'sine', 0.035, 180);
    tone(720, 0.14, 0.09, 'sine', 0.02, 520);
  },
  boatBump() { tone(110, 0, 0.18, 'triangle', 0.1, 70); noise(0, 0.16, 0.08, 700); },
  struggleClick(n = 0) { tone(520 + n * 45, 0, 0.09, 'square', 0.07, 760 + n * 45); noise(0, 0.07, 0.06, 1600); },
  bite() { tone(82, 0, 0.32, 'sawtooth', 0.16, 52); noise(0, 0.26, 0.12, 420); },
  fishSplash() { noise(0, 0.18, 0.05, 2100); tone(880, 0.02, 0.1, 'sine', 0.02, 520); },
  // --- event stingers ---
  heartbeat() { tone(58, 0, 0.13, 'sine', 0.22, 44); tone(52, 0.17, 0.11, 'sine', 0.16, 40); },
  gong() { tone(392, 0, 0.9, 'triangle', 0.16, 388); tone(587, 0, 0.7, 'sine', 0.1, 580); noise(0, 0.25, 0.05, 2600); },
  horn() { tone(233, 0, 0.42, 'sawtooth', 0.09, 220); tone(349, 0.05, 0.38, 'sawtooth', 0.06, 330); },
  dragonWind() { noise(0, 1.3, 0.12, 900); noise(0.25, 1.0, 0.09, 1500); },
  thunderFar() { noise(0, 2.2, 0.2, 160); noise(0.35, 1.4, 0.12, 320); },
  crickets() {
    for (let i = 0; i < 5; i++) tone(4400 + (i % 2) * 350, i * 0.09, 0.05, 'sine', 0.016);
  },
  birdsong() {
    tone(2400, 0, 0.09, 'sine', 0.05, 3200); tone(2900, 0.12, 0.08, 'sine', 0.045, 2100);
    tone(2600, 0.24, 0.12, 'sine', 0.04, 3400);
  },
  leaves() { noise(0, 0.28, 0.055, 3000); noise(0.1, 0.2, 0.04, 4200); },
  // --- jumping ---
  jump(mounted = false) {
    if (mounted) { // horse grunt + harness creak + whoosh
      tone(180, 0, 0.22, 'sawtooth', 0.05, 320);
      noise(0, 0.3, 0.07, 1100); tone(96, 0.02, 0.24, 'triangle', 0.04, 140);
    } else {
      tone(420, 0, 0.18, 'sine', 0.07, 780); noise(0, 0.16, 0.035, 1800);
    }
  },
  land(mounted = false, terrain = 'grass') {
    const f = terrain === 'road' ? 800 : terrain === 'forest' ? 500 : 650;
    if (mounted) { // four hooves + wheels thump, wood groan
      [0, 0.05, 0.1, 0.16].forEach((d) => noise(d, 0.09, 0.17, f));
      tone(82, 0, 0.3, 'sine', 0.16, 48); tone(120, 0.04, 0.26, 'triangle', 0.05, 84);
    } else {
      noise(0, 0.1, 0.12, f); tone(110, 0, 0.14, 'sine', 0.1, 60);
      if (terrain === 'forest') noise(0.03, 0.14, 0.06, 3000);
    }
  },
};
