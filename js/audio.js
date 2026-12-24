// All sound is synthesised, so there are no files to load.
let ac, out, wind, rumble, drill, drillOsc, nb, muted = false;
export function start() {
  if (ac) { ac.resume?.(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(comp).connect(ac.destination);
  nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return g; };
  wind = loop('bandpass', 420, 0.7); rumble = loop('lowpass', 85, 4); drill = loop('bandpass', 1500, 2);
  drillOsc = ac.createOscillator(); drillOsc.type = 'sawtooth'; const g = ac.createGain(); g.gain.value = 0.35; drillOsc.connect(g).connect(drill); drillOsc.start();
}
export function mute(v) { muted = v; if (out) out.gain.setTargetAtTime(v ? 0 : 0.8, ac.currentTime, 0.05); }
const to = (p, v, t = 0.12) => p.setTargetAtTime(v, ac.currentTime, t);
export function mood(run, playing) {
  if (!ac) return; const w = run.w, p = run.p, d = Math.hypot(w.x - p.x, w.z - p.z), near = Math.max(0, 1 - d / 120);
  to(wind.gain, 0.05 + 0.025 * Math.sin(run.t * 0.5), 0.5);
  to(rumble.gain, playing ? near * near * (w.state === 'hunt' ? 1.5 : w.state === 'strike' ? 2.2 : 0.7) : 0);
  to(drill.gain, playing && p.drilling ? 0.17 : 0, 0.04); to(drillOsc.frequency, 55 + 42 * p.greed);
}
export const rig = () => ac && { ac, out, nb };
export function tone(f, f2, len, vol, type = 'sine', when = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05); }
export function hiss(f, f2, len, vol) { if (!ac) return; const t = ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + len); }
const chime = (...n) => n.forEach((f, i) => tone(f, f, 0.5, 0.13, 'triangle', i * 0.09));
export const sfx = {
  step: () => hiss(900, 200, 0.09, 0.07), hunt: () => { tone(70, 38, 1.6, 0.5); tone(105, 55, 1.4, 0.2, 'triangle'); }, strike: () => { tone(48, 90, 1.3, 0.6, 'triangle'); },
  breach: () => { tone(120, 27, 3.8, 0.4, 'sawtooth'); tone(76, 34, 4.1, 0.4, 'square'); hiss(2200, 130, 3.6, 0.9); }, crash: () => { tone(62, 24, 1.1, 0.9); hiss(1300, 90, 1.5, 0.9); },
  leap: () => { hiss(700, 220, 0.16, 0.22); hiss(2100, 420, 0.6, 0.11); }, land: (e = {}) => { const k = e.impact || 0.6; tone(95, 42, 0.2, 0.34 * k); hiss(1100, 160, 0.38, 0.3 * k); }, knock: () => { tone(170, 62, 0.16, 0.45); }, throw: () => hiss(3000, 700, 0.4, 0.15),
  dodged: () => chime(392, 587, 784), dry: () => chime(523, 415), full: () => chime(523, 659, 784), home: () => chime(392, 523, 659, 784, 1046), eaten: () => { tone(120, 28, 1.6, 0.6, 'sawtooth'); }, buy: () => chime(659, 988), fooled: () => chime(330, 494, 659, 880), edge: () => chime(220, 196), dusk: () => chime(330, 262, 196),
};
