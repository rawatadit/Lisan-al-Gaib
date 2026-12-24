// The desert: a seeded layout (rocks, spice veins) and a height grid. No rendering here.
export const N = 561, CELL = 1.25, HALF = (N - 1) * CELL / 2;
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function hashSeed(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// layout(R) may hand in its own home, rocks and jars (see walk.js); without it the day's harvest desert is made.
export function makeWorld(name, layout) {
  const seed = hashSeed(name), R = rng(seed);
  const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const ridge = u => { const t = u - Math.floor(u); return t < 0.68 ? smooth(0, 1, t / 0.68) : 1 - smooth(0, 1, (t - 0.68) / 0.32); };
  const wind = R() * 6.28, cw = Math.cos(wind), sw = Math.sin(wind);
  const dunes = (x, z) => {
    const a = x * cw + z * sw, b = z * cw - x * sw, w = noise(x / 85, z / 85);
    return 8.5 * ridge((a + 46 * w) / 66) * (0.3 + 0.7 * noise(a / 130 + 9, b / 130)) + 2 * ridge((a * 0.9 + b * 0.4 + 22 * noise(x / 40, z / 40)) / 25) * noise(x / 60 + 5, z / 60) + 3 * noise(x / 170, z / 170 + 3);
  };

  const plan = layout?.(R), home = plan?.home || { x: 0, z: 0, r: 22, top: 3.4, home: true }, rocks = [home], veins = [];
  if (plan) { rocks.push(...plan.rocks); for (let i = 0; i < 12; i++) veins.push({ x: 900 + i, z: 900, amount: 0, full: 1, r: 0.01 }); } // no spice out here
  const far = (list, x, z, d) => list.every(o => Math.hypot(o.x - x, o.z - z) > d + (o.r || 0));
  const COUNT = 12;
  for (let i = 0, n = 0; !plan && i < COUNT && n < 4000; n++) {
    const d = 58 + 190 * (i / (COUNT - 1)) + (R() - 0.5) * 20, a = i * 2.4 + wind + (R() - 0.5) * 1.4;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!far(veins, x, z, 36)) continue;
    const amount = Math.round(38 + d * 0.32);
    veins.push({ x, z, amount, full: amount, r: 5.5 }); i++;
  }
  // A refuge stands a tense sprint away from most veins, never next to one.
  for (let n = 0; !plan && rocks.length < 14 && n < 4000; n++) {
    const v = veins[(rocks.length - 1) % veins.length], a = R() * 6.28, d = 30 + R() * 22, r = 6.5 + R() * 5;
    const x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
    if (Math.hypot(x, z) > 262 || !far(rocks, x, z, 24 + r) || !far(veins, x, z, 17 + r)) continue;
    rocks.push({ x, z, r, top: 2 + R() * 1.6 });
  }
  for (const r of rocks) r.base = dunes(r.x, r.z);

  const spires = [];
  for (const k of rocks) {
    if (k.home) continue;
    for (let i = 0, n = 2 + (R() * 3 | 0); i < n; i++) {
      const a = R() * 6.28, d = k.r * (0.25 + R() * 0.5), s = 1.2 + R() * 1.7;
      spires.push({ x: k.x + Math.cos(a) * d, z: k.z + Math.sin(a) * d, r: s, h: s * (1.3 + R() * 2.6), rot: R() * 6.28 });
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.27, s = 4 + R() * 2.4 - Math.abs(i - 4) * 0.35;
    spires.push({ x: home.x + Math.cos(a) * 17.5, z: home.z + Math.sin(a) * 17.5, r: s, h: s * (2.5 + R() * 1.5) - Math.abs(i - 4), rot: R() * 6.28 });
  }

  const rockAt = (x, z) => {
    let best = 0, at = null;
    for (const k of rocks) {
      const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz);
      if (d > k.r * 1.6) continue;
      const v = smooth(1.28, 0.86, d / (k.r * (0.88 + 0.24 * noise(dx / 5 + k.x, dz / 5))));
      if (v > best) { best = v; at = k; }
    }
    return [best, at];
  };
  const raw = (x, z) => {
    const [m, k] = rockAt(x, z), h = dunes(x, z);
    return m ? mix(h, k.base + k.top + noise(x / 4, z / 4) * (k.home ? 0.3 : 0.9) + (1 - Math.abs(noise(x / 2.1, z / 2.1) * 2 - 1)) * (k.home ? 0.12 : 0.45), m) : h;
  };
  const H = new Float32Array(N * N), M = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF; H[j * N + i] = raw(x, z); M[j * N + i] = rockAt(x, z)[0];
  }
  // Smooth (Catmull-Rom) lookup. land.js does the same sum on the GPU, so feet meet the drawn sand.
  const cr = t => [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2];
  const sample = A => (x, z) => {
    const u = Math.min(N - 2.001, Math.max(1, (x + HALF) / CELL)), v = Math.min(N - 2.001, Math.max(1, (z + HALF) / CELL)), i = u | 0, j = v | 0, a = cr(u - i), b = cr(v - j);
    let h = 0; for (let q = 0; q < 4; q++) { const k = (j + q - 1) * N + i - 1; h += b[q] * (a[0] * A[k] + a[1] * A[k + 1] + a[2] * A[k + 2] + a[3] * A[k + 3]); } return h;
  };
  const mask = sample(M);
  return { name, home, plan, wind, noise, rocks, veins, spires, H, M, dunes, height: sample(H), onRock: (x, z) => mask(x, z) > 0.45, rng: R };
}
