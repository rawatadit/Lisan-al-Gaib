// The battlefield: 2.6 km of dunes and rock running into the storm, then the open sand in the storm's eye. No drawing.
// Shaped like makeCourse's result, so FlightView can build its ground.
import { rng, hashSeed, makeWorld } from '../world.js';
import { CUT, WIDE, Z0, NX, NZ } from '../course.js';
export const WALL = 2750, EYE = { x: 0, z: 3900, r: 430 }, LINES = [430, 790, 1130, 1480, 1830, 2160, 2470], LANE = 125;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export function makeField(seed = 'war') {
  const world = makeWorld('2026-01-09'), noise = world.noise, R = rng(hashSeed(seed)), rocks = [];
  for (let z = 170, i = 0; z < WALL - 150; z += 58 + R() * 34, i++) { if (LINES.some(l => Math.abs(l - z) < 52)) continue; rocks.push({ x: (R() - 0.5) * 210, z, r: 8 + R() * 8, h: 13 + R() * 16 }); }
  for (let z = 40; z < WALL; z += 120 + R() * 90) for (const s of [1, -1]) rocks.push({ x: s * (185 + R() * 170), z: z + R() * 60, r: 20 + R() * 30, h: 26 + R() * 44, far: true });
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + R() * 0.3, r = EYE.r * (0.8 + R() * 0.12); rocks.push({ x: EYE.x + Math.sin(a) * r * 0.86, z: EYE.z + Math.cos(a) * r, r: 18 + R() * 20, h: 30 + R() * 40, far: true }); }
  const raw = (x, z) => { let h = world.dunes(x / 2 + 300, z / 2) * 1.7, rock = 0; for (const m of rocks) { const dz = z - m.z, dx = x - m.x; if (Math.abs(dz) > m.r * 1.7 || Math.abs(dx) > m.r * 1.7) continue; const d = Math.hypot(dx, dz) / (m.r * (0.75 + 0.5 * noise(dx / 13 + m.x, dz / 13))); if (d > 1.3) continue; let v = smooth(1.25, 0.72, d); v = Math.min(1, Math.max(0, v + 0.035 * Math.sin(v * 25))); h += v * (m.h * (0.8 + 0.4 * noise(x / 15, z / 15)) - h * 0.4); rock = Math.max(rock, smooth(0.02, 0.12, v)); } return [h, rock]; };
  const H = new Float32Array(NX * NZ), M = new Float32Array(NX * NZ), last = Math.ceil((EYE.z + EYE.r + 900 - Z0) / CUT); let row = 0;
  const build = n => { for (const end = Math.min(last, row + n); row < end; row++) for (let i = 0; i < NX; i++) { const [h, m] = raw(i * CUT - WIDE, Z0 + row * CUT); H[row * NX + i] = h; M[row * NX + i] = m; } return row >= last; };
  const sample = (A, k) => (x, z) => { const u = (x + WIDE) / CUT, v = (z - Z0) / CUT, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX - 1 || j + 1 >= row) return raw(x, z)[k]; const f = u - i, g = v - j, o = j * NX + i; return mix(mix(A[o], A[o + 1], f), mix(A[o + NX], A[o + NX + 1], f), g); }, height = sample(H, 0), rock = sample(M, 1);
  // What a worm's long back rides over: the dunes with the small bumps ironed out
  const dune = (x, z) => world.dunes(x / 2 + 300, z / 2) * 1.7, ride = (x, z) => (dune(x, z) * 2 + dune(x + 9, z) + dune(x - 9, z) + dune(x, z + 9) + dune(x, z - 9)) / 6;
  return { name: 'war', wind: world.wind, noise, rocks, veins: [], pillars: [], arches: [], blooms: [], raw, H, M, build, height, rock, ride, last, inCanyon: () => 0, cx: () => 0, slope: () => 0, get ready() { return row >= last; }, onRock: (x, z) => rock(x, z) > 0.4 };
}
