// The deep desert the worm is ridden across: two and a half times the area of the harvest map, with taller dunes. No rendering here.
// Same fields as makeWorld() in world.js, so the harvest game's player, worm, dust and rock code all work on it.
import { rng, hashSeed } from '../world.js';
export const RN = 561, RCELL = 2, RHALF = (RN - 1) * RCELL / 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const polar = (deg, r) => ({ x: Math.sin(deg / 57.2958) * r, z: Math.cos(deg / 57.2958) * r });

export const GATES = [[35, 185], [75, 262], [115, 315], [160, 312], [205, 255], [250, 292], [300, 240]].map(a => polar(...a));
export const START = { x: 20, z: 80 }, FINISH = { x: -20, z: 78 }, FIELD = { x0: -200, x1: 200, z0: 22, z1: 160 }, SITES = [{ x: 165, z: -50 }, { x: -25, z: -385 }, { x: -400, z: 40 }];
// Each gate faces along the route through it.
GATES.forEach((g, i) => { const a = i ? GATES[i - 1] : START, b = GATES[i + 1] || FINISH; g.dir = Math.atan2(b.x - a.x, b.z - a.z); });
const [C0, C1] = [GATES[2], GATES[3]];
export const COMB = { x: (C0.x + C1.x) / 2, z: (C0.z + C1.z) / 2, dir: Math.atan2(C1.x - C0.x, C1.z - C0.z), half: 52 };

export function makeDesert(base) {
  const R = rng(hashSeed('ride' + base.name)), noise = base.noise, dunes = (x, z) => base.dunes(x / 1.5 + 330, z / 1.5 - 120) * 1.4;
  const home = { x: 0, z: 0, r: 24, top: 6, home: true }, rocks = [home], spires = [];
  for (let i = -4; i <= 4; i++) { const s = i * COMB.half / 4, c = Math.cos(COMB.dir), n = Math.sin(COMB.dir); rocks.push({ x: COMB.x + c * s, z: COMB.z - n * s, r: 9.5, top: 2.2 + R() * 1.4, comb: true }); }
  const route = [START, ...GATES, FINISH], seg = (x, z) => { let m = 1e9; for (let i = 1; i < route.length; i++) { const a = route[i - 1], b = route[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - a.x - dx * t, z - a.z - dz * t)); } return m; };
  const open = (x, z, r) => !(x > FIELD.x0 - r && x < FIELD.x1 + r && z > FIELD.z0 - r && z < FIELD.z1 + r) && seg(x, z) > r + 36 && rocks.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r + 26);
  // Two rocks stand beside each of the later fields. Karth's pounders lure the worm on to them.
  SITES.forEach((s, i) => { if (i) for (let k = 0, n = 0; k < 2 && n < 900; n++) { const a = R() * 6.28, d = 95 + R() * 40, r = 11 + R() * 5, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (Math.hypot(x, z) > 480 || !open(x, z, r)) continue; rocks.push({ x, z, r, top: 5 + R() * 4, site: i }); k++; } });
  for (let n = 0; rocks.length < 27 && n < 5000; n++) { const a = R() * 6.28, d = 50 + 440 * Math.sqrt(R()), r = 9 + R() * 13, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!open(x, z, r) || SITES.some(s => Math.hypot(s.x - x, s.z - z) < 110 + r)) continue; rocks.push({ x, z, r, top: 4 + R() * 5 }); }
  for (const r of rocks) r.base = dunes(r.x, r.z);
  for (const k of rocks) { if (k.home) continue; for (let i = 0, n = k.comb ? 2 : 3 + (R() * 3 | 0); i < n; i++) { const a = R() * 6.28, d = k.r * (0.2 + R() * 0.5), s = (k.comb ? 1.4 : 2.4) + R() * k.r * 0.18; spires.push({ x: k.x + Math.cos(a) * d, z: k.z + Math.sin(a) * d, r: s, h: k.comb ? s * 1.5 : s * (1.6 + R() * 2.8), rot: R() * 6.28 }); } }
  for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.36, s = 5.5 + R() * 2.6 - Math.abs(i - 3) * 0.5; spires.push({ x: Math.sin(a) * 17, z: Math.cos(a) * 17, r: s, h: s * (2.6 + R() * 1.4), rot: R() * 6.28 }); } // a wall of stone behind the clan
  const gates = GATES.map((g, i) => ({ ...g, i, posts: [1, -1].map(s => ({ x: g.x + Math.cos(g.dir) * s * 27, z: g.z - Math.sin(g.dir) * s * 27, r: 5 + R(), h: 25 + R() * 6, rot: R() * 6.28 })) }));

  const near = 1.6, rockAt = (x, z) => { let best = 0, at = null; for (const k of rocks) { const dx = x - k.x, dz = z - k.z, L = k.r * near; if (dx > L || dx < -L || dz > L || dz < -L) continue; const v = smooth(1.28, 0.86, Math.hypot(dx, dz) / (k.r * (0.88 + 0.24 * noise(dx / 6 + k.x, dz / 6)))); if (v > best) { best = v; at = k; } } return [best, at]; };
  const H = new Float32Array(RN * RN), M = new Float32Array(RN * RN); let row = 0;
  // Built a few rows at a time so the loading screen stays alive. Returns progress, 0 to 1.
  const build = rows => { for (const end = Math.min(RN, row + rows); row < end; row++) for (let i = 0; i < RN; i++) { const x = i * RCELL - RHALF, z = row * RCELL - RHALF, [m, k] = rockAt(x, z); let h = dunes(x, z); if (m) h = mix(h, k.base + k.top + noise(x / 5, z / 5) * (k.home ? 0.4 : 1.6), m); H[row * RN + i] = h; M[row * RN + i] = m; } return row / RN; };
  const cr = t => [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2];
  const sample = A => (x, z) => { const u = Math.min(RN - 2.001, Math.max(1, (x + RHALF) / RCELL)), v = Math.min(RN - 2.001, Math.max(1, (z + RHALF) / RCELL)), i = u | 0, j = v | 0, a = cr(u - i), b = cr(v - j); let h = 0; for (let q = 0; q < 4; q++) { const k = (j + q - 1) * RN + i - 1; h += b[q] * (a[0] * A[k] + a[1] * A[k + 1] + a[2] * A[k + 2] + a[3] * A[k + 3]); } return h; };
  const mask = sample(M);
  return { name: base.name, wind: base.wind, noise, home, rocks, spires, gates, solids: [...rocks, ...gates.flatMap(k => k.posts)], veins: [], sites: SITES, comb: COMB, H, M, dunes, build, get ready() { return row >= RN; }, height: sample(H), onRock: (x, z) => mask(x, z) > 0.45, rng: R };
}
