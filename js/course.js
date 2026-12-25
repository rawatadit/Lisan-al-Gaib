// The flight course: a 6 km corridor of dunes, a canyon, deep sand and a storm. No rendering here.
import { rng, hashSeed } from './world.js';
export const CUT = 3.2, WIDE = 400, Z0 = -260, Z1 = 6420, NX = Math.round(2 * WIDE / CUT) + 1, NZ = Math.round((Z1 - Z0) / CUT) + 1;
export const ZONES = { ambush: 560, chase: 900, canyon: 2150, flats: 3480, storm: 4900, end: 5750 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// plan: a race from races.js, or nothing for the campaign's own flight. The ground grid is the same size for both.
export function makeCourse(world, plan = null) {
  const R = rng(hashSeed('flight' + world.name)), noise = world.noise, Z = plan?.zones || ZONES, [A, a, B, b] = plan?.bend || [68, 135, 13, 58], gates = plan ? plan.arches || [] : [2520, 3010];
  const inCanyon = plan?.open ? () => 0 : z => smooth(Z.canyon - 60, Z.canyon + 160, z) * (1 - smooth(Z.flats - 160, Z.flats + 40, z));
  const cx = plan?.open ? z => 46 * Math.sin(z / 260) * smooth(200, 700, z) : z => { const k = smooth(Z.canyon - 250, Z.canyon + 200, z) * (1 - smooth(Z.flats - 200, Z.flats + 250, z)), u = z - Z.canyon; return k * (A * Math.sin(u / a) + B * Math.sin(u / b)); };
  const slope = z => (cx(z + 4) - cx(z - 4)) / 8;

  const mesas = [];
  for (let i = 0, z = 60; z < Z1; i++, z += 95 + R() * 120) {
    if (!plan?.open && z > Z.canyon - 260 && z < Z.flats + 160) continue;
    const s = i % 2 ? 1 : -1; mesas.push({ x: s * (95 + R() * 230), z, r: 18 + R() * 34, h: 24 + R() * 46 });
  }
  const pillars = [];
  if (!plan?.open) for (let z = Z.canyon + 260, i = 0; z < Z.flats - 200; z += (plan?.gap || 96) + R() * 30, i++) if (gates.every(g => Math.abs(z - g) > 45)) pillars.push({ x: cx(z) + (i % 2 ? 1 : -1) * (8 + R() * 11), z, r: 4 + R() * 2, h: 70, rot: R() * 6 });
  if (plan) { for (let z = Z.chase + 220; z < Z.end - 120; z += plan.pillars * (0.75 + 0.5 * R())) if (plan.open || z < Z.canyon - 150 || z > Z.flats + 250) pillars.push({ x: cx(z) + (R() - 0.5) * 150, z, r: 5 + R() * 4, h: 30 + R() * 30, rot: R() * 6 }); }
  else for (let i = 0; i < 9; i++) { const z = Z.chase + 150 + i * 115; pillars.push({ x: (R() - 0.5) * 170, z, r: 5 + R() * 4, h: 34 + R() * 26, rot: R() * 6 }); }
  if (!plan) for (let i = 0; i < 9; i++) { const z = Z.flats + 330 + i * 125; pillars.push({ x: (R() - 0.5) * 190, z, r: 5 + R() * 4, h: 30 + R() * 28, rot: R() * 6 }); }

  const raw = (x, z) => { // [height, rock]
    const flat = smooth(Z.flats, Z.flats + 200, z) * (Z.flats < Z.storm ? 1 : 0) * (1 - smooth(Z.storm - 200, Z.storm + 200, z));
    let h = world.dunes(x / 1.9 + 900, z / 1.9) * 2.1 * (1 - 0.45 * flat), rock = 0;
    const w = inCanyon(z + 30 * noise(x / 40 + 3, z / 90));
    if (w > 0.001) {
      const dx = x - cx(z), d = Math.abs(dx), s = dx > 0 ? 11 : 47, hw = 25 + 17 * noise(z / 48, s) + 7 * noise(z / 13, s + 5) + 110 * (1 - w) * (1 - w);
      let v = smooth(hw, hw + 15 + 12 * noise(z / 30, s + 9), d) * w; v = Math.min(1, Math.max(0, v + 0.03 * Math.sin(v * 31)));
      const top = 72 + 24 * noise(x / 55, z / 55) + 6 * noise(x / 12, z / 12), floor = mix(h, 3 + 4 * noise(x / 25, z / 25), w);
      h = floor + v * (top - floor) * (1 - 0.6 * smooth(210, 330, d)); rock = smooth(0.01, 0.09, v);
    }
    for (const m of mesas) {
      const dz = z - m.z, dx = x - m.x; if (Math.abs(dz) > m.r * 1.7 || Math.abs(dx) > m.r * 1.7) continue;
      const d = Math.hypot(dx, dz) / (m.r * (0.75 + 0.5 * noise(dx / 13 + m.x, dz / 13))); if (d > 1.3) continue;
      let v = smooth(1.25, 0.72, d); v = Math.min(1, Math.max(0, v + 0.035 * Math.sin(v * 25))); const t = m.h * (0.8 + 0.4 * noise(x / 15, z / 15)); h = Math.max(h, h + v * (t - h * 0.4)); rock = Math.max(rock, smooth(0.02, 0.12, v));
    }
    return [h, rock];
  };

  const H = new Float32Array(NX * NZ), M = new Float32Array(NX * NZ); let row = 0;
  // Built a few rows at a time, behind the takeoff scene.
  const build = rows => { for (const end = Math.min(NZ, row + rows); row < end; row++) for (let i = 0; i < NX; i++) { const [h, m] = raw(i * CUT - WIDE, Z0 + row * CUT); H[row * NX + i] = h; M[row * NX + i] = m; } return row >= NZ; };
  const sample = (A, k) => (x, z) => { const u = (x + WIDE) / CUT, v = (z - Z0) / CUT, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1 || j + 1 >= row) return raw(x, z)[k]; const f = u - i, g = v - j, o = j * NX + i; return mix(mix(A[o], A[o + 1], f), mix(A[o + NX], A[o + NX + 1], f), g); };
  const height = sample(H, 0), rock = sample(M, 1);
  const arches = gates.map(z => ({ x: cx(z), z, y: raw(cx(z), z)[0] - 1, r: 16, tube: 5, rot: Math.atan(slope(z)) }));
  const blooms = [];
  for (let z = plan ? 240 : Z.ambush - 380; z < Z.end - 150; z += 118 + R() * 50) { if (!plan && z > Z.ambush - 60 && z < Z.chase) continue; const c = inCanyon(z), x = cx(z) + (R() - 0.5) * (c > 0.5 ? 26 : 90); if (pillars.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 7) || rock(x, z) > 0.2) continue; blooms.push({ x, z, y: raw(x, z)[0] + 9 + R() * 20 }); }
  // Perks hang in pairs, left and right, so you choose one. In the canyon there is room for one.
  const perks = []; if (plan) { const bag = []; let n = 0, first = ['shield', 'double', 'mend', 'rush']; for (let z = 620; z < Z.end - 260; z += 430 + R() * 120, n++) { const tight = inCanyon(z) > 0.3; while (gates.some(g => Math.abs(g - z) < 60) || pillars.some(p => Math.abs(p.z - z) < 14)) z += 12; for (const s of tight ? [0] : [-1, 1]) { if (!bag.length) { bag.push('mend', 'mend', 'shield', 'rush', 'double', 'rack', 'smoke'); for (let i = bag.length - 1; i; i--) { const j = R() * (i + 1) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; } } let kind = first.shift() || bag.pop(); if (s === 1 && kind === perks[perks.length - 1].kind) kind = kind === 'mend' ? 'shield' : 'mend'; const x = cx(z) + s * 24; for (let i = pillars.length - 1; i >= 0; i--) if (Math.abs(pillars[i].z - z) < 60 && Math.abs(pillars[i].x - x) < 18) pillars.splice(i, 1); perks.push({ kind, x, z, y: raw(x, z)[0] + (tight ? 24 : 20 + R() * 10), pair: n }); } } }
  return { name: world.name, plan, Z, perks, wind: world.wind, noise, veins: [], cx, slope, inCanyon, mesas, pillars, arches, blooms, raw, H, M, build, height, rock, get ready() { return row >= NZ; }, onRock: (x, z) => rock(x, z) > 0.4 };
}
