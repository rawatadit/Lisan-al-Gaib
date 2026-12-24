// The hideout: a rock shelf with a ring of cliffs at its back, open sand in front. No drawing here.
import { makeWorld, N, CELL, HALF } from '../world.js';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const SHELF = 40, TOP = 7.2;
// Where each building stands. Angles: 0 is +z, the open side.
const at = (a, r) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r, a });
export const PLOTS = {
  trap: at(2.45, 25), press: at(-1.75, 25), halls: at(-2.55, 24), towers: at(0.75, 33), racks: at(1.35, 19), yard: at(1.85, 29), hangar: at(-1.0, 29),
};
export const TOWERS = [at(0, 35), at(1.0, 35), at(-1.0, 36.5)];
export function makeHold() {
  const W = makeWorld('the hold'), base = 4.5; W.spires.length = 0;
  // Rocks near the shelf would block the approaches, so only distant ones stay as cover.
  W.rocks = W.rocks.filter(k => k.home || Math.hypot(k.x, k.z) > 74); const near = Array.from({ length: 7 }, (_, i) => at(-1.75 + i * 0.58, 58 + 9 * Math.abs(Math.sin(i * 4.1)))).map((p, i) => ({ x: p.x, z: p.z, r: 5.5 + 1.6 * Math.abs(Math.sin(i * 2.3)), top: 1.6 }));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, r = Math.hypot(x, z), k = j * N + i; if (r > 150) continue; const n = W.noise(x / 6 + 9, z / 6), fine = W.noise(x / 2.3, z / 2.3), wob = r + (n - 0.5) * 6, front = smooth(-0.35, 0.6, z / Math.max(1, r));
    let h = lerp(base + (W.dunes(x, z) - base) * 0.45, W.dunes(x, z), smooth(70, 140, r)), m = 0; // calm sand near the hold
    const s = smooth(SHELF + 7 + 5 * front, SHELF - 1 - 2 * front, wob); h = lerp(h, TOP + 0.35 * (fine - 0.5) + 0.7 * smooth(26, 38, wob) * (n - 0.5), s); m = Math.max(m, smooth(0.25, 0.6, s) * (0.62 + 0.38 * smooth(17, 27, r)));
    for (const o of near) { const e = smooth(1.35, 0.8, Math.hypot(x - o.x, z - o.z) / (o.r * (0.85 + 0.3 * n))); h = Math.max(h, h * (1 - e) + e * (base + 2 + o.top + 0.6 * fine)); m = Math.max(m, e); }
    if (r > 74) m = Math.max(m, W.M[k] * smooth(74, 90, r)); W.H[k] = r > 74 && W.M[k] > 0.05 ? Math.max(h, W.H[k] * smooth(74, 90, r)) : h; W.M[k] = m;
  }
  W.rocks[0] = { x: 0, z: 0, r: SHELF, top: 3.4, home: true, base }; W.home = W.rocks[0]; near.forEach(o => W.rocks.push({ ...o, base }));
  // Cliffs behind the hold, tallest in the middle.
  for (let i = 0; i < 19; i++) { const a = Math.PI + (i - 9) * 0.152, k = 1 - Math.abs(i - 9) / 11, q = Math.abs(Math.sin(i * 7.3)); W.spires.push({ ...at(a, 39 + 5 * q), r: 5 + 3.5 * q, h: 11 + 19 * k + 8 * Math.abs(Math.cos(i * 3.7)), rot: i * 1.9 }); }
  near.forEach((o, i) => W.spires.push({ x: o.x + 1.5 * Math.sin(i * 3), z: o.z + 1.5 * Math.cos(i * 5), r: 1.7, h: 3.6 + 1.5 * Math.abs(Math.sin(i * 9)), rot: i }));
  W.veins.forEach((v, i) => { const d = Math.hypot(v.x, v.z); if (d < 95) { v.x *= 100 / d; v.z *= 100 / d; } v.amount = v.full; });
  W.noSpire = (x, z, pad = 0) => W.spires.every(s => Math.hypot(s.x - x, s.z - z) > s.r + pad); return W;
}
function lerp(a, b, t) { return a + (b - a) * t; }
