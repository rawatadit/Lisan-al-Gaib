// Level 6, First ride. Rules only: call the worm, run beside it, hook a ring, climb, hold on while it fights, then ride the gates.
import { Run } from '../sim.js';
import { R, FIRST as F } from './config.js';
import { WormDrive, girth } from './drive.js';
import { FINISH, START } from './desert.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), side = (q, g) => [(q.x - g.x) * Math.sin(g.dir) + (q.z - g.z) * Math.cos(g.dir), (q.x - g.x) * Math.cos(g.dir) - (q.z - g.z) * Math.sin(g.dir)];

// Stages: call, coming, beside, sink (it got away), climb, tame, ride, done, dead.
export class FirstRide {
  constructor(world, random = Math.random) {
    this.world = world; this.rand = random; this.events = []; this.t = 0; this.drive = new WormDrive(world, { x: 0, z: 400, up: 0 });
    this.foot = new Run(world, { decoy: 2 }, random); this.foot.w = this.drive.w; Object.assign(this.foot.p, { x: 0, z: 31, face: 0 }); // the harvest game's walker
    this.stats = { knockers: 0, slips: 0, falls: 0, tameMiss: 0, gates: 0, comb: false, low: 1 }; this.stage = 'call'; this.st = 0; this.next = 0; this.time = 0; this.high = 0; this.buck = null; this.side = 1; this.hookM = R.seat; this.tamed = 0; this.mark = { ...START, dir: 0.9 };
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  set(s) { this.stage = s; this.st = 0; this.emit('stage', { stage: s }); }
  get mounted() { return ['climb', 'tame', 'ride', 'done'].includes(this.stage); }
  pass(list) { for (const e of list) this.events.push(e); list.length = 0; }

  // inp on foot: { mx, mz, soft, leap, leapHold, knock, hook }. On the worm: { x, up, grip, boost, brake, leap }.
  step(dt, inp) {
    this.t += dt; this.st += dt; const f = this.foot, p = f.p; f.t = this.t;
    if (!this.mounted) { const had = p.decoys; if (this.stage !== 'call' || f.decoys.length) inp.knock = false; if (this.stage !== 'dead') f.stepPlayer(dt, inp); f.stepDecoys(dt); if (p.decoys < had) this.stats.knockers++; this.pass(f.events); }
    this[this.stage](dt, inp, p, this.drive, this.drive.w); this.pass(this.drive.events);
  }

  call(dt, inp, p, D) {
    const k = this.foot.decoys.find(d => d.fly <= 0); if (!k) return;
    if (this.world.onRock(k.x, k.z)) { this.foot.decoys.length = 0; p.decoys++; this.stats.knockers--; this.emit('onrock'); return; }
    // It comes in square to the line between you and the knocker, so its flank goes past you.
    const a = Math.atan2(k.x - p.x, k.z - p.z), clear = d => { for (let s = -F.comeFrom; s < 130; s += 10) if (this.world.rocks.some(r => Math.hypot(k.x + Math.sin(d) * s - r.x, k.z + Math.cos(d) * s - r.z) < r.r + 14)) return false; return true; };
    const s = this.rand() < 0.5 ? 1 : -1, dir = [1.571, -1.571, 1.35, -1.35, 1.79, -1.79].map(o => a + o * s).find(clear) ?? a + 1.571 * s;
    D.place({ x: k.x - Math.sin(dir) * F.comeFrom, z: k.z - Math.cos(dir) * F.comeFrom, dir, up: 0.45, speed: F.comeSpeed }); this.foot.w = D.w; this.bait = k; this.set('coming');
  }
  coming(dt, inp, p, D, w) {
    const k = this.bait, d = Math.hypot(k.x - w.x, k.z - w.z); k.left = 9; D.upTo = d < 90 ? 1 : 0.7; w.mouth = clamp((55 - d) / 30); D.step(dt, { aim: Math.atan2(k.x - w.x, k.z - w.z), speed: d < 45 ? 13 : F.comeSpeed, free: true });
    if (this.bitten(p, w)) return; if (d < 4) { this.foot.decoys.length = 0; this.emit('gulp', { x: k.x, z: k.z }); this.speed = F.passSpeed; this.hookT = 0; this.set('beside'); }
  }
  bitten(p, w) { if (Math.hypot(w.x + Math.sin(w.dir) * 4 - p.x, w.z + Math.cos(w.dir) * 4 - p.z) > F.bite || p.rock || p.lift > 7) return false; this.foot.state = 'dead'; this.emit('eaten'); this.set('dead'); return true; }

  beside(dt, inp, p, D, w) {
    this.speed = Math.min(F.passMax, this.speed + dt * 0.12); w.mouth = Math.max(0, w.mouth - dt * 0.4); D.step(dt, { aim: w.dir + 0.12 * Math.sin(this.st * 0.35), speed: this.speed, free: true }); if (this.bitten(p, w)) return;
    const n = this.near = D.nearest(p.x, p.z), r = girth(n.m); if (n.d < r + 0.6 && n.y > this.world.height(n.x, n.z) - 2) { const a = Math.atan2(p.x - n.x, p.z - n.z); p.x = n.x + Math.sin(a) * (r + 0.6); p.z = n.z + Math.cos(a) * (r + 0.6); } // its flank pushes you aside
    this.hookT = Math.max(0, this.hookT - dt); this.close = n.d < r + F.hookReach; this.seam = F.seams.reduce((a, b) => Math.abs(b - n.m) < Math.abs(a - n.m) ? b : a); this.gap = this.seam - n.m;
    if (inp.hook && this.hookT <= 0 && this.close) {
      if (Math.abs(this.gap) < F.hookWindow) { this.side = n.side; this.hookM = this.seam; this.high = 0.06; this.buck = null; this.buckT = F.buckEvery; D.grip = 1; this.emit('hooked'); this.set('climb'); return; }
      this.hookT = 0.8; this.stats.slips++; this.emit('slip');
    }
    if (n.m > F.lose || n.d > 55) { D.upTo = 0; this.emit('lost'); this.set('sink'); }
  }
  sink(dt, inp, p, D) { D.step(dt, { speed: 14, free: true }); if (this.st > 3.5) { p.decoys = Math.max(1, p.decoys); this.set('call'); } }

  // Go up between bucks, hold on during them. `high` runs from 0 at the flank to 1 on its back.
  climb(dt, inp, p, D, w) {
    const hold = !!inp.grip, b = this.buck; D.step(dt, { aim: this.circle(w), speed: 11, free: true }); w.roll = this.side * -0.22 + (b?.hit ? Math.sin(b.t * 14) * 0.13 : 0);
    if (!b) { if ((this.buckT -= dt) <= 0) { this.buck = { t: 0 }; this.emit('warn'); } }
    else { b.t += dt; if (b.t > F.buckWarn && !b.hit) { b.hit = true; this.emit('buck'); } if (b.hit && !hold && !b.slipped) { b.slipped = true; this.high -= F.slip; this.emit('slid'); } if (b.t > F.buckWarn + F.buckTime) { this.buck = null; this.buckT = F.buckEvery * (0.7 + 0.6 * this.rand()); } }
    if (!hold) this.high += dt * (F.lift + (inp.up > 0.3 ? F.climb : 0)); this.sit(p, D);
    if (this.high < 0) this.fall(p, D); else if (this.high >= 1) { this.high = 1; this.buck = null; this.tameT = 1.8; this.tamed = 0; this.emit('top'); this.set('tame'); }
  }
  // It circles the open field while you are still learning to hold on.
  circle(w) { const cx = 10, cz = 92, a = Math.atan2(w.x - cx, w.z - cz) + 0.75; return Math.atan2(cx + Math.sin(a) * 72 - w.x, cz + Math.cos(a) * 60 - w.z); }
  // It rolls to throw you. Lean the other way when the roll comes.
  tame(dt, inp, p, D, w) {
    const b = this.buck, warn = F.tameWarn - 0.07 * this.tamed; D.step(dt, { aim: this.circle(w), speed: 13, free: true }); this.sit(p, D);
    if (!b) { if ((this.tameT -= dt) <= 0) { this.buck = { t: 0, dir: this.rand() < 0.5 ? -1 : 1 }; this.emit('roll', { dir: this.buck.dir }); } }
    else {
      b.t += dt; w.roll += (b.dir * 0.7 * clamp((b.t - warn * 0.5) * 2.5) - w.roll) * (1 - Math.exp(-dt * 5));
      if (b.t > warn && !b.hit) { b.hit = true; if (inp.x * b.dir < -0.3) { this.tamed++; this.emit('held', { n: this.tamed }); } else { this.stats.tameMiss++; this.emit('hurtgrip'); D.spend(0.34, 'roll'); } }
      if (b.t > warn + 0.8) { this.buck = null; this.tameT = F.tameEvery * (0.4 + 0.3 * this.rand()); if (this.tamed >= F.tames && !D.lost) { D.grip = 1; this.emit('yours'); this.set('ride'); return; } }
    }
    if (D.lost) this.fall(p, D);
  }
  ride(dt, inp, p, D, w) {
    const was = { x: w.x, z: w.z }; this.time += dt; D.step(dt, inp); this.sit(p, D); this.stats.low = Math.min(this.stats.low, D.grip);
    if (D.lost) { this.stats.falls++; D.place({ ...this.mark }); D.grip = 0.7; this.foot.w = D.w; this.emit('retry'); return; }
    const C = this.world.comb, [c0] = side(was, C), [c1, cl] = side(w, C); if (c0 < 0 && c1 >= 0 && Math.abs(cl) < C.half + 6 && D.air) { this.stats.comb = true; this.emit('comb'); }
    const g = this.world.gates[this.next];
    if (g) { const [a] = side(was, g), [b, l] = side(w, g); if (a < 0 && b >= 0 && Math.abs(l) < 150) { const ok = Math.abs(l) < F.gateHalf; if (ok) this.stats.gates++; this.next++; this.mark = { x: w.x, z: w.z, dir: g.dir }; this.emit(ok ? 'gate' : 'missed', { n: this.next, x: g.x, z: g.z }); } }
    else if (Math.hypot(w.x - FINISH.x, w.z - FINISH.z) < 50) { this.emit('home'); this.set('done'); }
  }
  done(dt, inp, p, D, w) { const a = Math.atan2(w.x, w.z) + 0.65; D.step(dt, { aim: Math.atan2(Math.sin(a) * 72 - w.x, Math.cos(a) * 72 - w.z), speed: 11, free: true }); this.sit(p, D); }
  dead(dt, inp, p, D, w) { w.mouth = Math.max(0, 1 - this.st); D.upTo = 0; D.step(dt, { speed: 12, free: true }); }

  // Keeps the walker's record on the worm, so camera, minimap and sound have one place to look.
  sit(p, D) { if (this.stage !== 'climb') this.hookM += (R.seat - this.hookM) * 0.02; const q = D.at(this.hookM); Object.assign(p, { x: q.x, z: q.z, face: q.dir, speed: 0, rock: true, vx: 0, vz: 0, leap: 0, phase: '', lift: 0, land: 0 }); }
  fall(p, D) { const q = D.at(this.hookM), s = this.side, r = girth(this.hookM) + 3; this.stats.falls++; p.x = q.x + Math.cos(q.dir) * r * s; p.z = q.z - Math.sin(q.dir) * r * s; p.rock = false; D.lost = false; D.grip = 1; D.w.roll = 0; this.buck = null; this.speed = F.passSpeed; this.hookT = 0.8; this.high = 0; this.set('beside'); this.emit('fell'); }
  result() { return { time: Math.round(this.time), ...this.stats }; }
}
