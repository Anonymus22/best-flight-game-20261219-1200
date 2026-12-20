// Synthesized sound: prop engine hum, ring chime, thuds. No audio files.
// One job: own the WebAudio graph; starts only after a user gesture.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const sub = ctx.createOscillator();
  sub.type = 'square';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter);
  sub.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(ctx.destination);
  engineOsc.start();
  sub.start();
  engineOsc._sub = sub;
}

export function engineSound(throttle, speed, running) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  const freq = 52 + throttle * 74 + speed * 0.35;
  engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
  engineOsc._sub.frequency.setTargetAtTime(freq * 0.5 + 2, t, 0.08);
  engineGain.gain.setTargetAtTime(muted || !running ? 0 : 0.045 + throttle * 0.05, t, 0.12);
}

function tone(freq, delay, length, type, volume) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delay;
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function noiseBurst(length, volume, lowpassHz) {
  if (!ctx || muted) return;
  const frames = Math.floor(ctx.sampleRate * length);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpassHz;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();
}

export function playEvent(name) {
  if (!ctx || muted) return;
  if (name === 'ring') { tone(880, 0, 0.22, 'sine', 0.16); tone(1318, 0.09, 0.34, 'sine', 0.14); }
  else if (name === 'hit') { noiseBurst(0.32, 0.3, 500); tone(96, 0, 0.3, 'triangle', 0.2); }
  else if (name === 'crash') { noiseBurst(0.9, 0.42, 380); tone(64, 0, 0.8, 'triangle', 0.24); }
  else if (name === 'landed') {
    noiseBurst(0.18, 0.12, 2400);
    tone(659, 0.12, 0.2, 'sine', 0.13);
    tone(880, 0.28, 0.24, 'sine', 0.13);
    tone(1175, 0.46, 0.42, 'sine', 0.15);
  } else if (name === 'bounce') { noiseBurst(0.14, 0.1, 1800); }
  else if (name === 'click') { tone(660, 0, 0.08, 'sine', 0.08); }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() { return muted; }
