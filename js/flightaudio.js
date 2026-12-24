// Engine, guns, alarms and a synthesised drum track for the flight.
import { rig, tone, hiss } from './audio.js';
let e = null, next = 0, step = 0;
export function start() {
  const r = rig(); if (!r || e) return; const { ac, out, nb } = r, bus = ac.createGain(); bus.gain.value = 0.0001; bus.connect(out);
  const noise = (type, f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(bus); s.start(); return { s, b, g }; };
  const wind = noise('bandpass', 700, 0.5), flap = noise('lowpass', 260, 2), jet = noise('bandpass', 1100, 1.2), lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 18; lg.gain.value = 0.28; lfo.connect(lg).connect(flap.g.gain); lfo.start();
  const hum = ac.createOscillator(), hg = ac.createGain(), hf = ac.createBiquadFilter(); hum.type = 'sawtooth'; hum.frequency.value = 62; hf.type = 'lowpass'; hf.frequency.value = 300; hg.gain.value = 0.1; hum.connect(hf).connect(hg).connect(bus); hum.start(); e = { ac, bus, wind, flap, jet, lfo, lg, hum, hg, nodes: [wind.s, flap.s, jet.s, lfo, hum] }; next = 0; step = 0;
}
export function stop() { if (!e) return; const q = e, t = q.ac.currentTime; e = null; q.bus.gain.cancelScheduledValues(t); q.bus.gain.setTargetAtTime(0.0001, t, 0.25); setTimeout(() => { q.nodes.forEach(n => n.stop()); q.bus.disconnect(); }, 1500); }
// beat: wing strokes a second, heat: throttle, tension 0..1 drives the drums
export function frame({ beat = 9, heat = 0.3, tension = 0, level = 1, storm = 0 }) {
  if (!e) return; const t = e.ac.currentTime, to = (p, v, k = 0.1) => p.setTargetAtTime(v, t, k); to(e.bus.gain, level); to(e.lfo.frequency, Math.max(1, beat * 2)); to(e.flap.g.gain, 0.34 * Math.min(1, beat / 5) * (1 - heat * 0.5)); to(e.lg.gain, 0.3 * Math.min(1, beat / 5) * (1 - heat * 0.6)); to(e.wind.g.gain, 0.05 + 0.1 * heat + 0.25 * storm, 0.3); to(e.jet.g.gain, 0.02 + 0.2 * heat); to(e.jet.b.frequency, 700 + 1300 * heat); to(e.hum.frequency, 50 + 46 * heat); to(e.hg.gain, 0.06 + 0.08 * heat);
  if (tension <= 0.02 || level < 0.1) { next = 0; return; } if (!next || next < t - 0.3) { next = t + 0.05; step = 0; }
  while (next < t + 0.12) { const w = next - t, s = step % 16, v = 0.25 + 0.5 * tension; if ([0, 3, 6, 8, 11, 14].includes(s)) tone(s % 8 ? 92 : 74, 36, 0.24, 0.62 * v, 'sine', w); if (tension > 0.45 && (s === 4 || s === 12)) tone(210, 90, 0.12, 0.26 * v, 'triangle', w); if (tension > 0.7 && s % 2) tone(320, 180, 0.05, 0.09 * v, 'triangle', w); if (s === 0) { const r = [55, 55, 65.4, 49][(step / 16 | 0) % 4]; tone(r, r, 1.7, 0.2 * v, 'sawtooth', w); tone(r * 1.5, r * 1.5, 1.6, 0.07 * v, 'triangle', w); } step++; next += 0.118; }
}
export const sfx = {
  aim: () => { tone(740, 740, 0.07, 0.09, 'square'); tone(740, 740, 0.07, 0.09, 'square', 0.14); }, locked: () => tone(1180, 1180, 0.22, 0.11, 'square'), shot: () => { tone(420, 90, 0.09, 0.2, 'sawtooth'); hiss(3800, 500, 0.08, 0.2); },
  hurt: () => { tone(180, 45, 0.25, 0.5, 'square'); hiss(2400, 200, 0.3, 0.6); }, roll: () => hiss(600, 3200, 0.45, 0.3), dodged: () => hiss(5000, 900, 0.18, 0.12), bloom: () => [784, 988, 1318].forEach((f, i) => tone(f, f, 0.4, 0.11, 'triangle', i * 0.06)), drop: () => { tone(500, 160, 0.3, 0.2, 'triangle'); hiss(1600, 400, 0.25, 0.2); },
  boom: () => { tone(110, 24, 1.1, 0.8); hiss(3000, 90, 1.3, 1); }, kill: () => [392, 523, 659].forEach((f, i) => tone(f, f, 0.5, 0.12, 'triangle', 0.12 + i * 0.08)), thread: () => [523, 784].forEach((f, i) => tone(f, f, 0.4, 0.12, 'triangle', i * 0.08)), blip: () => tone(1568, 1568, 0.09, 0.12), whoosh: () => { hiss(300, 2600, 0.7, 0.55); tone(70, 150, 0.8, 0.3, 'sawtooth'); }, sting: () => { tone(55, 52, 2.2, 0.45, 'sawtooth'); tone(82, 78, 2, 0.25, 'sawtooth'); tone(116, 110, 1.8, 0.14, 'square'); }, mine: () => tone(260, 420, 0.12, 0.1, 'square'),
  strike: () => tone(48, 90, 1.2, 0.6, 'triangle'), breach: () => { tone(150, 34, 2.1, 0.4, 'sawtooth'); tone(95, 42, 2.3, 0.4, 'square'); hiss(2600, 160, 2, 0.9); }, thud: () => { tone(62, 24, 1.1, 0.9); hiss(1300, 90, 1.5, 0.9); }, down: () => tone(500, 60, 2.2, 0.3, 'sawtooth'), home: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.6, 0.13, 'triangle', i * 0.1)),
};
