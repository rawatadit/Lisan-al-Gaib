// A raid on the hold, as pure rules. You move squads; the worm belongs to whoever makes the least noise.
import { Run } from '../sim.js';
import { T } from '../config.js';
import { SHELF, TOWERS } from './hold.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), turn = (from, to, max) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -max, max); };
export const R = {
  clan: { hp: 34, speed: 6.6, hit: 13, pace: 0.75 }, blade: { hp: 42, speed: 7, hit: 17, pace: 0.7 }, trooper: { hp: 27, speed: 3.1, hit: 6, pace: 1, range: 23, shot: 8, reload: 1.5 }, brute: { hp: 120, speed: 2.7, hit: 21, pace: 1.15 },
  core: 100, coreAt: { x: 0, z: 6 }, coreRing: 11, throwRange: 48, towerRange: 62, towerHit: 11, towerPace: 1, aggro: 13, leash: 20, fightNoise: 0.075, strafeWarn: 2.4, strafeWide: 4, strafeHit: 24,
};
// The same worm as level 1, but it listens to battles instead of one smuggler.
class Hunter extends Run {
  constructor(W, rand) { super(W, {}, rand); this.state = 'raid'; this.sources = []; const w = this.w; w.x = 150; w.z = 60; w.trail.forEach((t, i) => { t.x = 150 - Math.sin(w.dir) * i; t.z = 60 - Math.cos(w.dir) * i; }); }
  hear(dt) {
    const w = this.w; let best = 0, src = null; for (const s of this.sources) { const l = s.n * 1.3 / (1 + (D(s, w) / 130) ** 2); if (l > best) { best = l; src = s; } } w.hearing = best;
    if (best > T.hearFloor) { w.alert = Math.min(1, w.alert + best * 0.42 * dt); w.quiet = 0; if (w.state === 'prowl' || w.state === 'leave' || w.state === 'circle') { w.heard.x = src.x; w.heard.z = src.z; } else { const k = 1 - Math.exp(-dt * (2 + best * 8)); w.heard.x += (src.x - w.heard.x) * k; w.heard.z += (src.z - w.heard.z) * k; } } else { w.quiet += dt; w.alert = Math.max(0, w.alert - 0.05 * dt); }
  }
}
export class Raid {
  // o: { n, size, brutes, strafe, men, towers, knocks, blades }
  constructor(world, o, rand = Math.random) {
    this.W = world; this.o = o; this.rand = rand; this.t = 0; this.state = 'fight'; this.events = []; this.core = R.core; this.men = []; this.squads = []; this.id = 0; this.knocks = o.knocks; this.pegs = []; this.shots = []; this.worm = 0; this.killed = 0; this.lost = 0; this.hunter = new Hunter(world, rand); this.hunter.p = { x: 0, z: 0 }; this.passes = []; this.step4 = 0;
    const n = Math.max(1, Math.min(5, Math.ceil(o.men / 10))), post = [[0, 30], [22, 24], [-22, 24], [32, 6], [-32, 6]];
    for (let i = 0; i < n; i++) { const c = Math.floor(o.men / n) + (i < o.men % n ? 1 : 0), blade = o.blades && i === 0; this.squad('clan', post[i][0], post[i][1], Array(c).fill(blade ? 'blade' : 'clan'), { name: blade ? 'Izmar blades' : ['First', 'Second', 'Third', 'Fourth', 'Fifth'][i] + ' squad', key: i + 1 }); }
    // Landing parties, from two or three sides of the open front.
    const waves = 2 + (o.size > 34 ? 1 : 0) + (o.size > 48 ? 1 : 0), first = rand() < 0.5 ? -1 : 1; this.waves = []; for (let i = 0; i < waves; i++) this.waves.push({ at: 3 + i * (i < 2 ? 16 : 20), a: (i % 2 ? -first : first) * (0.35 + 0.75 * rand()) * (i === 2 ? 0.3 : 1), n: Math.round(o.size / waves), brutes: Math.floor(o.brutes / waves) + (i < o.brutes % waves ? 1 : 0) });
    this.total = this.waves.reduce((s, w) => s + w.n + w.brutes, 0); this.nextPass = o.strafe ? 24 : 1e9;
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  squad(side, x, z, kinds, extra) {
    const s = { id: this.id++, side, x, z, tx: x, tz: z, men: [], size: kinds.length, face: side === 'clan' ? 0 : Math.atan2(-x, -z), ...extra }; kinds.forEach((kind, i) => { const [ox, oz] = slot(i, kinds.length), m = { side, kind, hp: R[kind].hp, max: R[kind].hp, x: x + ox, z: z + oz, i, sq: s, face: s.face, sp: 0, cd: this.rand(), gun: this.rand() * 1.5, hitT: 0, foe: null }; s.men.push(m); this.men.push(m); }); this.squads.push(s); return s;
  }
  get mine() { return this.squads.filter(s => s.side === 'clan' && s.men.length); }
  get foes() { return this.men.filter(m => m.side === 'karth'); }
  get left() { return this.total - this.killed; }
  order(id, x, z) { const s = this.squads.find(q => q.id === id); if (!s || !s.men.length || this.state !== 'fight') return false; const r = Math.hypot(x, z); if (r > 135) { x *= 135 / r; z *= 135 / r; } s.tx = x; s.tz = z; s.attack = null; this.emit('order', { x, z, s }); return true; }
  knock(x, z) { // thrown by the nearest fighter
    if (this.state !== 'fight') return 'over'; if (this.knocks <= 0) return 'none'; if (this.W.onRock(x, z)) return 'rock'; let by = null, d = 1e9; for (const m of this.men) if (m.side === 'clan') { const q = Math.hypot(m.x - x, m.z - z); if (q < d) { d = q; by = m; } } if (!by || d > R.throwRange) return 'far';
    this.knocks--; this.pegs.push({ x, z, fx: by.x, fz: by.z, fly: 0.9, left: 13, beat: 0 }); this.emit('throw', { x, z }); return 'ok';
  }
  hurt(m, n, how) { if (m.hp <= 0) return; m.hp -= n; m.hitT = 0.2; if (m.hp > 0) return; m.sq.men = m.sq.men.filter(q => q !== m); if (m.side === 'karth') this.killed++; else this.lost++; if (how === 'worm' && m.side === 'karth') this.worm++; this.emit('fall', { m, how }); }

  step(dt) {
    this.t += dt; for (const w of this.waves) if (!w.done && this.t > w.at) { w.done = true; const x = Math.sin(w.a) * 118, z = Math.cos(w.a) * 118; this.emit('land', { x, z, a: w.a }); w.drop = 4.2; w.x = x; w.z = z; }
    for (const w of this.waves) if (w.drop > 0 && (w.drop -= dt) <= 0) { const k = [...Array(w.brutes).fill('brute'), ...Array(w.n).fill('trooper')]; for (let i = 0; i < k.length; i += 9) { const o = (i / 9 - (k.length / 9 - 1) / 2) * 9; this.squad('karth', w.x + Math.cos(w.a) * o, w.z - Math.sin(w.a) * o, k.slice(i, i + 9), {}); } }
    this.battle(dt); this.towers(dt); this.strafe(dt); this.stepPegs(dt); this.bite(dt); this.men = this.men.filter(m => m.hp > 0);
    if (this.state !== 'fight') return; const landed = this.waves.every(w => w.done && !(w.drop > 0));
    if (this.core <= 0) this.end(false); else if (landed && !this.foes.length) this.end(true); else if (!this.mine.length) this.end(false);
  }
  end(won) { this.state = won ? 'won' : 'lost'; this.emit(this.state); }

  battle(dt) {
    const M = this.men, heavy = this.step4++ % 6 === 0, noise = []; this.taking = 0;
    for (const s of this.squads) { if (!s.men.length) continue; // squads drift with their men
      let x = 0, z = 0; for (const m of s.men) { x += m.x; z += m.z; } s.x = x / s.men.length; s.z = z / s.men.length; if (s.side === 'karth') { const foe = s.men.some(m => m.foe); if (!foe) { const d = D(s, R.coreAt); s.tx = R.coreAt.x + (s.x - R.coreAt.x) / Math.max(d, 1) * Math.max(0, d - 14); s.tz = R.coreAt.z + (s.z - R.coreAt.z) / Math.max(d, 1) * Math.max(0, d - 14); if (d < 24) { s.tx = R.coreAt.x; s.tz = R.coreAt.z; } } else { s.tx = s.x; s.tz = s.z; } } }
    for (const m of M) {
      if (m.hp <= 0) continue; const K = R[m.kind], s = m.sq; m.hitT = Math.max(0, m.hitT - dt); m.cd -= dt; m.gun -= dt; m.swing = Math.max(0, (m.swing || 0) - dt); m.fire = Math.max(0, (m.fire || 0) - dt);
      if (heavy || (m.foe && m.foe.hp <= 0)) { // look for someone to fight
        const reach = K.range || R.aggro; let best = reach, foe = null; for (const o of M) if (o.side !== m.side && o.hp > 0) { const d = D(o, m); if (d < best && (K.range || Math.hypot(o.x - s.tx, o.z - s.tz) < R.leash)) { best = d; foe = o; } } m.foe = foe; m.rock = this.W.onRock(m.x, m.z);
        let px = 0, pz = 0; for (const o of M) if (o !== m) { const dx = m.x - o.x, dz = m.z - o.z, q = dx * dx + dz * dz; if (q < 1.7 && q > 0) { const l = Math.sqrt(q); px += dx / l * (1.3 - l); pz += dz / l * (1.3 - l); } } m.px = px; m.pz = pz;
      }
      const [ox, oz] = slot(s.men.indexOf(m), s.men.length); let gx = s.tx + ox, gz = s.tz + oz, sp = K.speed, want = 0; const f = m.foe; if (f) { const d = D(f, m); if (d < 1.9) { gx = m.x; gz = m.z; m.face = turn(m.face, Math.atan2(f.x - m.x, f.z - m.z), dt * 12); if (m.cd <= 0) { m.cd = K.pace * (0.85 + 0.3 * this.rand()); m.swing = 0.3; this.hurt(f, K.hit * (0.75 + 0.5 * this.rand()), 'blade'); if (!m.rock) this.emit('clash', { x: m.x, z: m.z }); } if (!m.rock) noise.push(m); }
        else if (K.range) { gx = m.x; gz = m.z; m.face = turn(m.face, Math.atan2(f.x - m.x, f.z - m.z), dt * 7); if (m.gun <= 0) { m.gun = K.reload * (0.8 + 0.5 * this.rand()); m.fire = 0.12; const moving = f.sp > 4, cover = f.rock ? 0.55 : 1, hit = this.rand() < (moving ? 0.34 : 0.58) * cover * clamp(1.3 - d / 34, 0.4, 1); this.shots.push({ x: m.x, z: m.z, tx: f.x + (hit ? 0 : (this.rand() - 0.5) * 3), tz: f.z + (hit ? 0 : (this.rand() - 0.5) * 3), t: 0.12 }); this.emit('shot', { x: m.x, z: m.z }); if (hit) this.hurt(f, K.shot, 'shot'); } }
        else { gx = f.x; gz = f.z; } }
      const dx = gx - m.x, dz = gz - m.z, d = Math.hypot(dx, dz); if (d > 0.5) want = Math.min(sp, d * 3); m.sp += (want - m.sp) * Math.min(1, dt * 8); if (d > 0.05 && m.sp > 0.1) { const a = Math.atan2(dx, dz); if (d > 0.7) m.face = turn(m.face, a, dt * 9); m.x += dx / d * Math.min(m.sp * dt, d); m.z += dz / d * Math.min(m.sp * dt, d); } else if (!f && s.side === 'clan') m.face = turn(m.face, Math.atan2(m.x, m.z), dt * 2);
      m.x += (m.px || 0) * dt * 5; m.z += (m.pz || 0) * dt * 5; for (const o of this.W.spires) { const q = Math.hypot(m.x - o.x, m.z - o.z), r = o.r + 0.4; if (q < r && q > 0) { m.x = o.x + (m.x - o.x) / q * r; m.z = o.z + (m.z - o.z) / q * r; } }
      if (m.side === 'karth' && !f && D(m, R.coreAt) < R.coreRing) { this.taking++; }
    }
    if (this.taking && this.state === 'fight') { this.core = Math.max(0, this.core - dt * Math.min(9, 0.9 * this.taking)); if ((this.coreT = (this.coreT || 0) - dt) < 0) { this.coreT = 2.5; this.emit('core'); } }
    // Fighting on open sand is what the worm hears. Marching feet are padded on both sides.
    this.hunter.sources = clusters(noise).map(c => ({ x: c.x, z: c.z, n: Math.min(0.85, c.n * R.fightNoise) })); for (const p of this.pegs) if (p.fly <= 0) this.hunter.sources.push({ x: p.x, z: p.z, n: 1.7 });
    this.shots = this.shots.filter(s => (s.t -= dt) > 0);
  }
  towers(dt) { this.tw ||= TOWERS.slice(0, this.o.towers).map(t => ({ ...t, cd: 0 })); for (const t of this.tw) { if ((t.cd -= dt) > 0) continue; let best = R.towerRange, foe = null; for (const m of this.men) if (m.side === 'karth') { const d = D(m, t); if (d < best) { best = d; foe = m; } } if (foe) { t.cd = R.towerPace; t.a = Math.atan2(foe.x - t.x, foe.z - t.z); this.shots.push({ x: t.x, z: t.z, tx: foe.x, tz: foe.z, t: 0.12, high: 9 }); this.emit('bolt', t); if (this.rand() < 0.8) this.hurt(foe, R.towerHit, 'bolt'); } } }
  strafe(dt) { // a raider marks a line across your thickest squad, then rakes it
    if (this.state === 'fight' && this.t > this.nextPass && this.mine.length) { this.nextPass = this.t + 26 - 4 * this.o.strafe; const s = this.mine.sort((a, b) => b.men.length - a.men.length)[0], a = this.rand() * 0.9 - 0.45 + Math.atan2(s.x, s.z); this.passes.push({ x: s.x, z: s.z, a: a + Math.PI, t: -R.strafeWarn, len: 44 }); this.emit('mark', { x: s.x, z: s.z }); }
    for (const p of this.passes) { const was = p.t; p.t += dt; if (p.t < 0 || p.t > 1) continue; const s = Math.sin(p.a), c = Math.cos(p.a), u0 = (Math.max(0, was) - 0.5) * p.len, u1 = (p.t - 0.5) * p.len; if (was < 0) this.emit('rake', p); for (const m of this.men) { if (m.side !== 'clan') continue; const dx = m.x - p.x, dz = m.z - p.z, u = dx * s + dz * c, v = Math.abs(dx * c - dz * s); if (u >= u0 && u < u1 && v < R.strafeWide) this.hurt(m, R.strafeHit * (0.7 + 0.6 * this.rand()), 'strafe'); } }
    this.passes = this.passes.filter(p => p.t < 3);
  }
  stepPegs(dt) { for (const p of this.pegs) { if (p.fly > 0) { p.fly -= dt; continue; } p.left -= dt; if ((p.beat -= dt) <= 0) { p.beat = 0.5; this.emit('knock', p); } } this.pegs = this.pegs.filter(p => p.left > 0); }
  bite(dt) {
    const h = this.hunter, w = h.w; h.t = this.t; h.events.length = 0; h.stepWorm(dt); for (const e of h.events) if (['strike', 'breach', 'crash', 'hunt'].includes(e.type)) this.emit(e.type, { x: e.x ?? w.sx, z: e.z ?? w.sz });
    if (w.state !== 'breach') return; const over = w.y - this.W.height(w.x, w.z); if (over < -5 || over > 6) return; for (const m of this.men) if (!this.W.onRock(m.x, m.z) && D(m, w) < T.biteRadius + 1) this.hurt(m, 999, 'worm'); this.pegs = this.pegs.filter(p => p.fly > 0 || D(p, w) > 11);
  }
  result() { return { won: this.state === 'won', lost: this.lost, worm: this.worm, killed: this.killed }; }
}
export function slot(i, n) { const w = Math.min(6, Math.ceil(Math.sqrt(n * 1.6))), r = i / w | 0, c = i % w; return [(c - (w - 1) / 2) * 1.9 + (r % 2) * 0.7 + 0.3 * Math.sin(i * 7), (r - 0.6) * -1.9 + 0.3 * Math.cos(i * 5)]; }
function clusters(list) { const out = []; for (const m of list) { const c = out.find(q => Math.hypot(q.x - m.x, q.z - m.z) < 12); if (c) { c.x += (m.x - c.x) / (c.n + 1); c.z += (m.z - c.z) / (c.n + 1); c.n++; } else out.push({ x: m.x, z: m.z, n: 1 }); } return out; }
