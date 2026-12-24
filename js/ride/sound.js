// The ridden worm's voice and the sand rushing past. Wind, drums and guns come from the flight's sound.
import { rig, tone, hiss, sfx as run } from '../audio.js';
import * as air from '../flightaudio.js';
let e = null;
export function start() {
  air.start(); const r = rig(); if (!r || e) return; const { ac, out, nb } = r, bus = ac.createGain(); bus.gain.value = 0.0001; bus.connect(out);
  const noise = (type, f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(bus); s.start(); return { s, b, g }; };
  const sand = noise('bandpass', 1500, 0.4), low = noise('lowpass', 70, 5), o = ac.createOscillator(), og = ac.createGain(), of = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = 27; of.type = 'lowpass'; of.frequency.value = 120; og.gain.value = 0; o.connect(of).connect(og).connect(bus); o.start(); e = { ac, bus, sand, low, o, og, nodes: [sand.s, low.s, o] };
}
export function stop() { air.stop(); if (!e) return; const q = e; e = null; q.bus.gain.setTargetAtTime(0.0001, q.ac.currentTime, 0.25); setTimeout(() => { q.nodes.forEach(n => n.stop()); q.bus.disconnect(); }, 1500); }
// near: 0..1 how close the worm is, speed in m/s, tension 0..1 drives the drums
export function frame({ near = 0, speed = 0, tension = 0, level = 1 }) { air.frame({ beat: 0, heat: 0.1, tension, level }); if (!e) return; const t = e.ac.currentTime, to = (p, v, k = 0.15) => p.setTargetAtTime(v, t, k), v = Math.min(1, speed / 20); to(e.bus.gain, level); to(e.sand.g.gain, 0.3 * near * v); to(e.sand.b.frequency, 900 + 1100 * v); to(e.low.g.gain, 1.5 * near * (0.35 + 0.65 * v)); to(e.og.gain, 0.16 * near); to(e.o.frequency, 23 + 11 * v); }
const chime = (...n) => n.forEach((f, i) => tone(f, f, 0.5, 0.13, 'triangle', i * 0.09));
export const sfx = {
  ...run, ...air.sfx, leapFoot: run.leap,
  gulp: () => { tone(90, 30, 1.6, 0.6, 'sawtooth'); hiss(1800, 120, 1.6, 0.8); }, hooked: () => { tone(620, 140, 0.25, 0.4, 'square'); hiss(3200, 400, 0.4, 0.5); tone(60, 95, 1.6, 0.5, 'sawtooth'); }, slip: () => { tone(480, 200, 0.18, 0.25, 'square'); hiss(4000, 900, 0.2, 0.25); },
  warn: () => tone(52, 74, 0.8, 0.5, 'sawtooth'), roll: () => tone(46, 82, 1, 0.55, 'sawtooth'), buck: () => { tone(74, 30, 0.8, 0.7, 'sawtooth'); hiss(1500, 160, 0.7, 0.6); }, slid: () => hiss(2600, 300, 0.5, 0.5), held: () => { tone(80, 34, 0.7, 0.5, 'triangle'); chime(330, 494); }, hurtgrip: () => { tone(160, 45, 0.4, 0.5, 'square'); hiss(2000, 200, 0.4, 0.5); }, top: () => chime(294, 392, 494, 587), yours: () => { tone(48, 96, 2.4, 0.6, 'sawtooth'); chime(294, 392, 494, 587, 784); },
  dip: () => tone(70, 36, 0.8, 0.6, 'sawtooth'), leap: () => { tone(110, 38, 1.8, 0.4, 'sawtooth'); hiss(2400, 200, 1.6, 0.8); }, slam: () => { tone(58, 22, 1.4, 1); hiss(1400, 80, 1.9, 1); }, rock: () => { tone(120, 28, 0.6, 0.8, 'square'); hiss(900, 90, 0.7, 0.8); }, gate: () => chime(392, 587), comb: () => chime(392, 523, 659, 784),
  pound: () => tone(88, 34, 0.35, 0.55), ram: () => { tone(210, 40, 0.7, 0.6, 'square'); hiss(3200, 160, 0.9, 0.8); }, crunch: () => { tone(260, 40, 0.4, 0.5, 'square'); hiss(2600, 200, 0.5, 0.7); }, alarm: () => { for (let i = 0; i < 4; i++) tone(330, 495, 0.42, 0.13, 'sawtooth', i * 0.5); }, hit: () => { tone(300, 80, 0.1, 0.22, 'square'); }, cheer: () => { for (let i = 0; i < 9; i++) tone(180 + Math.random() * 190, 210 + Math.random() * 190, 0.9, 0.05, 'sawtooth', Math.random() * 0.7); },
};
