// A worm with someone on its back: heading, speed, depth, leaps and grip. Pure rules, no drawing.
// Shared by levels 6, 7 and 9. The world needs height(x, z), rocks [{ x, z, r }], and optionally solids (rocks plus pillars) and edge (radius). Give step() { x: -1 left .. 1 right, boost, brake, leap } or { aim: heading } to let it steer itself.
import { R } from './config.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class WormDrive {
  constructor(world, at = {}) { this.world = world; this.events = []; this.place(at); }
  // up: 0 deep under the sand, 1 riding on the surface
  place({ x = 0, z = 0, dir = 0, up = 1, speed = R.cruise } = {}) {
    this.up = this.upTo = up; this.grip = 1; this.rest = 0; this.rate = 0; this.gone = 0; this.jump = null; this.cool = 0; this.rockT = 0; this.vy = 0; this.lost = false; this.turning = 0;
    const w = this.w = { x, z, y: 0, dir, state: 'ride', t: 0, mouth: 0, speed, trail: [], sx: 0, sz: -9999, roll: 0, near: 99, heard: { x, z }, alert: 0, quiet: 9, anger: 0, hearing: 0 };
    w.y = this.level(); for (let i = 1; i <= 104; i++) { const tx = x - Math.sin(dir) * i, tz = z - Math.cos(dir) * i; w.trail.push({ x: tx, z: tz, y: this.level(tx, tz, -i), dir }); }
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  get air() { return this.jump?.phase === 'air'; }
  get surging() { return this.w.speed > (R.cruise + R.surge) / 2; }
  spend(n, why) { if (this.lost) return; this.grip -= n; this.rest = 0.7; if (this.grip <= 0) { this.grip = 0; this.lost = true; this.emit('thrown', { why }); } }

  // It ploughs through crests instead of tracing every bump.
  level(x = this.w.x, z = this.w.z, gone = this.gone) {
    const W = this.world, s = Math.sin(this.w.dir), c = Math.cos(this.w.dir); let g = 0; for (const d of [-9, -3, 3, 9]) g += W.height(x + s * d, z + c * d) / 4;
    const e = this.up * this.up * (3 - 2 * this.up); return g + lerp(-15, R.ride, e) + 0.9 * e * Math.sin(gone / 14);
  }

  step(dt, inp = {}) {
    const w = this.w, W = this.world; w.t += dt; w.near = 99; this.cool = Math.max(0, this.cool - dt); this.rockT = Math.max(0, this.rockT - dt); this.rest = Math.max(0, this.rest - dt);
    let x = inp.x || 0; if (inp.aim !== undefined) x = clamp(-wrap(inp.aim - w.dir) * 2.2, -1, 1); x = clamp(x + (inp.pull || 0), -1.2, 1.2);
    const edge = Math.hypot(w.x, w.z); if (edge > (W.edge || R.edge)) { const home = wrap(Math.atan2(-w.x, -w.z) - w.dir); if (Math.abs(home) > 0.5) x = home > 0 ? -1.2 : 1.2; if (!this.edgeSaid) { this.edgeSaid = true; this.emit('edge'); } } else this.edgeSaid = false;
    const boost = inp.boost && !inp.brake && !this.lost, want = inp.speed ?? (this.air ? Math.max(R.leapSpeed, w.speed) : boost ? R.surge : inp.brake ? R.slow : R.cruise), turn = (boost ? R.surgeTurn : inp.brake ? R.slowTurn : R.turn) * (this.air ? 0.3 : 1);
    this.rate += (x * turn - this.rate) * (1 - Math.exp(-dt * R.weight)); w.dir = wrap(w.dir - this.rate * dt); this.turning = x; w.roll += (this.rate * 0.42 - w.roll) * (1 - Math.exp(-dt * 3));
    w.speed += (want - w.speed) * (1 - Math.exp(-dt * (want > w.speed ? 0.9 : 1.3)));
    w.x += Math.sin(w.dir) * w.speed * dt; w.z += Math.cos(w.dir) * w.speed * dt; this.gone += w.speed * dt; this.up += clamp(this.upTo - this.up, -dt * 0.55, dt * 0.55);

    if (inp.leap && !this.jump && this.cool <= 0 && this.up > 0.9 && !this.lost) { this.jump = { phase: 'dip', t: 0 }; this.spend(R.leapCost, 'leap'); this.emit('dip'); }
    const g = this.level(), J = this.jump;
    if (J) {
      J.t += dt;
      if (J.phase === 'dip') { w.y += (g - 7 - w.y) * (1 - Math.exp(-dt * 4)); if (J.t > R.dip) { J.phase = 'air'; J.t = 0; this.vy = R.leapUp; J.x = w.x; J.z = w.z; this.emit('leap', { x: w.x, z: w.z }); } }
      else { this.vy -= R.gravity * dt; w.y += this.vy * dt; if (this.vy < 0 && w.y < g - 1.5) { this.jump = null; this.cool = R.leapRest; this.emit('slam', { x: w.x, z: w.z }); } }
    } else w.y += (g - w.y) * (1 - Math.exp(-dt * 3.2));

    if (!this.air && this.up > 0.4) for (const r of W.solids || W.rocks) {
      const dx = w.x - r.x, dz = w.z - r.z, d = Math.hypot(dx, dz), m = r.r + 7; if (d > m || d < 0.01) continue; const a = Math.atan2(dx, dz); w.x = r.x + Math.sin(a) * m; w.z = r.z + Math.cos(a) * m;
      const s = Math.sin(w.dir - a) >= 0 ? 1 : -1; w.dir = wrap(w.dir + clamp(wrap(a + s * 1.35 - w.dir), -dt * 5, dt * 5)); this.rate *= 0.8; if (this.rockT <= 0) { this.rockT = 1.4; w.speed *= 0.55; this.emit('rock', { x: r.x + Math.sin(a) * r.r, z: r.z + Math.cos(a) * r.r }); this.spend(R.rockCost, 'rock'); }
    }
    if (!this.lost && !inp.free) { if (boost && !this.air) { this.grip -= R.surgeCost * dt; this.rest = Math.max(this.rest, 0.35); if (this.grip < 0.02) { this.grip = 0.02; this.emit('tired'); } } this.grip -= R.steerCost * Math.abs(x) * dt * (this.grip > 0.1 ? 1 : 0); if (this.rest <= 0) this.grip = Math.min(1, this.grip + (inp.brake ? R.duckBack : R.gripBack) * dt); }

    const h = w.trail[0]; if (Math.hypot(w.x - h.x, w.y - h.y, w.z - h.z) > 1) { w.trail.unshift({ x: w.x, y: w.y, z: w.z, dir: w.dir }); if (w.trail.length > 112) w.trail.pop(); }
  }

  // A point `m` metres back along the body.
  at(m) { let a = this.w, left = m; for (const b of this.w.trail) { const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (left <= d) { const t = d ? left / d : 0; return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), dir: b.dir }; } left -= d; a = b; } return { ...a, dir: a.dir }; }
  get seat() { const q = this.at(R.seat); q.y += 7.2; return q; }
  // The closest part of the body: d metres away, m metres from the head, side 1 for its left flank.
  nearest(x, z, to = 78) { let a = this.w, m = 0, best = { d: 1e9 }; for (const b of this.w.trail) { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz, t = l2 ? clamp(((x - a.x) * dx + (z - a.z) * dz) / l2) : 0, px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz), L = Math.hypot(dx, b.y - a.y, dz); if (d < best.d) best = { d, m: m + L * t, x: px, z: pz, y: lerp(a.y, b.y, t), dir: b.dir, side: Math.cos(b.dir) * (x - px) - Math.sin(b.dir) * (z - pz) >= 0 ? 1 : -1 }; m += L; if (m > to) break; a = b; } return best; }
}
// How thick the body is m metres back (matches girth() in wormnew.js).
export const girth = m => { const u = m / 1.05, e = clamp(u / 83), s = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }; return lerp(5.5, 6.9, s(0, 5, u)) * (e > 0.5 ? 1 - ((e - 0.5) / 0.5) ** 1.7 * 0.95 : 1 + 0.1 * Math.sin(e * 6.28)); };
