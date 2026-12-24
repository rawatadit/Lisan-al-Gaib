// Clan land: a fixed map (the same for everyone) with the hideout, the well, the stranded crew and the harvester's field.
import { makeWorld, N, CELL, HALF } from '../world.js';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export function local(o, x, z) { const s = Math.sin(o.face || 0), c = Math.cos(o.face || 0); return { x: o.x + x * c + z * s, z: o.z - x * s + z * c }; }

export const AT = {
  well: { x: 204.6, z: 38.2 }, elder: { x: 87.5, z: -9.5 }, basin: { x: -5, z: 9 },
  camp: { x: -97, z: -32 }, wreck: { x: -186, z: 92, face: 0.6 }, harvester: { x: 30, z: -176, face: 0.5 }, post: { x: 36, z: -104 },
};
// Hush posts stand around the harvester and hide its sound from the worm.
export const POSTS = [[-13, 12], [13, 12], [13, -13], [-13, -13]].map(([x, z]) => local(AT.harvester, x, z));
export const HORN = local(AT.harvester, 8.6, 3);

let made;
export function clanLand() {
  if (made) return made; const W = makeWorld('jorens debts');
  const flat = [[AT.harvester, 24, 52], [AT.wreck, 12, 30]].map(f => [...f, W.height(f[0].x, f[0].z)]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, k = j * N + i;
    for (const [o, r0, r1, h] of flat) { const d = Math.hypot(x - o.x, z - o.z); if (d < r1) W.H[k] = mix(h + (W.H[k] - h) * 0.12, W.H[k], smooth(r0, r1, d)); }
  }
  // Spice only grows where the harvester digs. Amounts under 1 keep it off the compass: it is not yours to take here.
  W.veins.forEach((v, i) => { const p = i < 6 ? local(AT.harvester, [-9, 10, -3, 17, -19, 4][i], [24, 21, 31, 2, -4, -22][i]) : { x: 900 + i * 20, z: 900 }; Object.assign(v, p, { amount: i < 6 ? 0.9 : 0, full: 0.9 }); });
  return made = W;
}
