// Level 7, Bring the worm. Rules only: Karth's harvesters, gun trucks, flyers, pounders and carriers against a ridden worm.
import { R, RAID as K } from './config.js';
import { WormDrive, wrap } from './drive.js';
import { START } from './desert.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export class Raid {
  // from: { site, stats } to go on from a checkpoint
  constructor(world, from = null, random = Math.random) {
    this.world = world; this.rand = random; this.events = []; this.t = 0; this.stage = 'ride'; this.stats = { wrecked: 0, lifted: 0, trucks: 0, flyers: 0, carriers: 0, spared: 0, crushed: 0, pounders: 0, thrown: 0, ...from?.stats }; this.gone = 0;
    this.shots = []; this.harvesters = []; this.trucks = []; this.flyers = []; this.pounders = []; this.crews = []; this.carriers = []; this.site = from?.site || 0;
    const S = world.sites, a = this.site ? S[this.site - 1] : START, to = S[this.site]; this.drive = new WormDrive(world, { x: a.x, z: a.z, dir: toward(a, to) }); this.muster();
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  clear(x, z, r = 12) { return this.world.solids.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r); }
  spot(c, d0, d1, r) { for (let i = 0; i < 60; i++) { const a = this.rand() * 6.28, d = d0 + this.rand() * (d1 - d0), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (this.clear(x, z, r)) return { x, z }; } return { x: c.x + d0, z: c.z }; }

  muster() { // set out the next field
    this.saved = { site: this.site, stats: { ...this.stats } }; // what a checkpoint keeps
    const c = this.at = this.world.sites[this.site], S = this.plan = K.sites[this.site], n = S.hp.length, w = this.drive.w, a = toward(w, c) + 1.571; this.alarm = false; this.alarmT = 0; this.trucks = []; this.pounders = []; this.carriers = []; this.flyers = [];
    this.harvesters = S.hp.map((hp, i) => { const o = (i - (n - 1) / 2) * 62, x = c.x + Math.sin(a) * o, z = c.z + Math.cos(a) * o; return { x, z, dir: a + (i ? 2.6 : 0.4), hp, max: hp, state: 'work', y: 0, t: 0, hitT: 0, lift: 0, carry: S.carry + i * 22 }; });
    for (let i = 0; i < S.trucks; i++) { const h = this.harvesters[i % n], b = i * 2.4 + this.rand(); this.trucks.push({ home: h, x: h.x + Math.cos(b) * 34, z: h.z + Math.sin(b) * 34, dir: b, orbit: b, speed: 0, gun: 1 + this.rand() * 2, burst: 0, aim: 0, live: true, t: 0 }); }
    const near = this.world.rocks.filter(r => r.site === this.site); for (let i = 0; i < S.pounders; i++) { const r = near[i], q = r ? { x: r.x + (c.x - r.x) / far(r, c) * (r.r + 13), z: r.z + (c.z - r.z) / far(r, c) * (r.r + 13) } : this.spot(c, 70, 100, 14); this.pounders.push({ ...q, live: true, beat: this.rand() }); }
    for (let i = 0; i < S.flyers; i++) this.flyers.push({ orbit: i * 6.28 / S.flyers, x: c.x, z: c.z, y: K.flyHigh + 30, vx: 0, vy: 0, vz: 0, dir: 0, bank: 0, state: 'circle', wait: 4 + i * K.flyEvery * 0.8, live: true, t: 0 });
    this.emit('site', { n: this.site, name: S.name });
  }

  step(dt, inp) {
    this.t += dt; const D = this.drive, w = D.w, near = far(w, this.at); let pull = 0; this.lure = null;
    if (this.alarm) for (const p of this.pounders) if (p.live) { const d = far(w, p); if (d < K.pull && !D.air) { const off = wrap(toward(w, p) - w.dir), k = K.pullTurn * (1 - d / K.pull) * clamp(1.4 - Math.abs(off) / 2.2); pull -= Math.sign(off) * k * clamp(Math.abs(off) * 3); this.lure = p; } }
    D.step(dt, this.stage === 'ride' ? { ...inp, pull } : { aim: w.dir + 0.2, free: true }); this.duck = !!inp.brake; w.mouth += ((this.harvesters.some(h => h.state !== 'dead' && far(h, w) < 55 && Math.abs(wrap(toward(w, h) - w.dir)) < 0.9) ? 1 : 0.06) - w.mouth) * Math.min(1, dt * 1.6);
    if (!this.alarm && near < K.sight && this.stage === 'ride') { this.alarm = true; this.emit('alarm', { n: this.site }); }
    if (this.alarm) this.alarmT += dt;
    this.stepHarvesters(dt, w, D); this.stepTrucks(dt, w, D); this.stepFlyers(dt, w, D); this.stepCrews(dt, w, D); this.stepShots(dt, D);
    for (const p of this.pounders) if (p.live && this.alarm) { p.beat -= dt; if (p.beat <= 0) { p.beat = 1.1; this.emit('pound', p); } if (this.under(p, 9)) { p.live = false; this.stats.pounders++; this.emit('crunch', { x: p.x, z: p.z, what: 'pounder' }); } }
    for (const e of D.events) { if (e.type === 'slam') this.slam(e); this.events.push(e); } D.events.length = 0;
    if (D.lost && this.stage === 'ride') { this.stats.thrown++; this.stage = 'thrown'; this.over = 0; this.emit('fell'); }
    if (this.stage === 'ride' && this.harvesters.every(h => h.state === 'dead' || h.state === 'gone') && !this.crews.length) {
      if ((this.gone += dt) > 2) { this.gone = 0; this.emit('cleared', { n: this.site }); if (++this.site < K.sites.length) this.muster(); else { this.site--; this.stage = 'done'; this.emit('won'); } }
    }
  }
  // Is this spot being crushed? Only the parts of the body that touch the sand count.
  under(o, r) { const D = this.drive, n = D.nearest(o.x, o.z, 60); return n.d < r && n.y < this.world.height(n.x, n.z) + 9; }

  slam({ x, z }) {
    const at = { x, z }; for (const h of this.harvesters) if (far(h, at) < R.slam + 4) this.ram(h, 3, true);
    for (const t of this.trucks) if (t.live && far(t, at) < R.slam) this.crush(t); for (const p of this.pounders) if (p.live && far(p, at) < R.slam) { p.live = false; this.stats.pounders++; this.emit('crunch', { x: p.x, z: p.z, what: 'pounder' }); }
  }
  ram(h, n, slam = false) {
    if (h.hitT > 0 || h.state === 'dead' || h.state === 'gone' || h.y > 14) return; const w = this.drive.w; h.hitT = 2.4; h.hp = Math.max(0, h.hp - n); const dir = toward(w, h); h.x += Math.sin(dir) * 3; h.z += Math.cos(dir) * 3;
    if (h.hp > 0) { w.speed *= 0.55; this.drive.spend(0.05, 'ram'); this.emit('ram', { x: h.x, z: h.z, left: h.hp, h, n }); return; }
    const c = this.carriers.find(c => c.h === h && c.state !== 'leave'); if (c && c.state !== 'come') { c.state = 'fall'; c.t = 0; this.stats.carriers++; this.emit('carrier', { x: c.x, y: c.y, z: c.z }); } else if (c) c.state = 'leave';
    h.state = 'dead'; h.t = 0; this.stats.wrecked++; this.emit('wreck', { x: h.x, z: h.z, h, slam });
    const a = this.crewWay(h, w); this.crews.push({ x: h.x + Math.sin(a) * 14, z: h.z + Math.cos(a) * 14, dir: a, t: 0, live: true }); this.emit('crew');
  }
  // The crew drives off to whichever side is furthest from you.
  crewWay(h, w) { const away = toward(w, h); return [1.2, -1.2, 0.6, -0.6, 1.8, -1.8].map(o => away + o).find(a => [20, 50, 80, 110].every(d => this.clear(h.x + Math.sin(a) * d, h.z + Math.cos(a) * d, 6))) ?? away; }
  crush(t) { t.live = false; t.t = 0; this.stats.trucks++; this.emit('crunch', { x: t.x, z: t.z, what: 'truck' }); }

  stepHarvesters(dt, w, D) {
    for (const h of this.harvesters) {
      h.t += dt; h.hitT = Math.max(0, h.hitT - dt); if (h.state === 'dead' || h.state === 'gone') continue;
      if (h.state === 'work') { h.x += Math.sin(h.dir) * 0.8 * dt; h.z += Math.cos(h.dir) * 0.8 * dt; }
      if (far({ x: w.x + Math.sin(w.dir) * 5, z: w.z + Math.cos(w.dir) * 5 }, h) < K.harvester && w.y < this.world.height(w.x, w.z) + 13) this.ram(h, D.air ? 3 : w.speed > (R.cruise + R.surge) / 2 ? 2 : 1);
      if (this.alarmT > h.carry && !h.called) { h.called = true; const a = this.rand() * 6.28; this.carriers.push({ h, x: h.x + Math.cos(a) * 230, z: h.z + Math.sin(a) * 230, y: 85, dir: a, state: 'come', t: 0 }); this.emit('carry', { h }); }
    }
    for (const c of this.carriers) {
      c.t += dt; const h = c.h, g = this.world.height(h.x, h.z), d = far(c, h);
      if (c.state === 'come') { const v = Math.min(26, 3 + d * 0.4); c.dir = d > 6 ? toward(c, h) : c.dir; c.x += (h.x - c.x) / Math.max(1, d) * v * dt; c.z += (h.z - c.z) / Math.max(1, d) * v * dt; const y = g + 17 + Math.min(65, d * 0.35); c.y += clamp(y - c.y, -12 * dt, 12 * dt); if (d < 3 && c.y < g + 19) { c.state = 'clamp'; c.t = 0; h.state = 'lift'; this.emit('clamp', { h }); } }
      else if (c.state === 'clamp') { c.x = h.x; c.z = h.z; if (c.t > 9) { c.state = 'lift'; c.t = 0; } }
      else if (c.state === 'lift') { h.y += Math.min(6, c.t * 1.6) * dt; c.y = g + 17 + h.y; c.x = h.x; c.z = h.z; if (h.y > 14 && !h.away) { h.away = true; } if (h.y > 45) { h.state = 'gone'; c.state = 'leave'; this.stats.lifted++; this.emit('away'); } }
      else if (c.state === 'leave') { c.x += Math.sin(c.dir) * 24 * dt; c.z += Math.cos(c.dir) * 24 * dt; c.y += 9 * dt; if (h.state === 'gone') { h.x = c.x; h.z = c.z; h.y = c.y - g - 17; } }
      else if (c.state === 'fall') c.y = Math.max(g + 3, c.y - (4 + c.t * 14) * dt);
      if (c.state === 'lift' && h.y <= 14 && h.y > 0 && D.air && far(w, c) < 20) this.ram(h, 9);
    }
  }

  stepTrucks(dt, w, D) {
    const seat = D.seat;
    for (const t of this.trucks) {
      t.t += dt; if (!t.live) continue; const h = t.home, d = far(t, seat), done = h.state === 'dead' || h.state === 'gone', fear = far(t, w) < 48;
      let want = K.truckSpeed * (this.alarm ? 1 : 0.35), to; if (done && this.harvesters.every(o => o.state === 'dead' || o.state === 'gone')) { to = toward(this.at, t); if (far(t, this.at) > 170) { t.live = false; t.fled = true; continue; } } else { if (done) t.home = this.harvesters.find(o => o.state !== 'dead' && o.state !== 'gone') || h; t.orbit += dt * want / 42; const q = { x: t.home.x + Math.cos(t.orbit) * 42, z: t.home.z + Math.sin(t.orbit) * 42 }; to = toward(t, q); if (fear) { const off = wrap(toward(w, t) - w.dir); to = w.dir + (off >= 0 ? 1.45 : -1.45); want *= 1.25; } } // scatter to the side of its path
      t.dir += clamp(wrap(to - t.dir), -1.5 * dt, 1.5 * dt); t.speed += (want - t.speed) * Math.min(1, dt * 1.5); const nx = t.x + Math.sin(t.dir) * t.speed * dt, nz = t.z + Math.cos(t.dir) * t.speed * dt; if (this.clear(nx, nz, 4)) { t.x = nx; t.z = nz; } else t.dir += dt * 2.5; t.aim = toward(t, seat);
      if (this.under(t, 8.5)) { this.crush(t); continue; }
      if (!this.alarm || this.stage !== 'ride' || d > K.gunRange) continue; t.gun -= dt; if (t.gun < 0.5 && !t.told) { t.told = true; this.emit('aim', { x: t.x, z: t.z, d }); }
      if (t.gun <= 0) { if (t.burst <= 0) t.burst = 5; t.burst--; t.gun = t.burst ? 0.13 : K.gunEvery * (0.8 + 0.5 * this.rand()); if (!t.burst) t.told = false; this.fire({ x: t.x, y: this.world.height(t.x, t.z) + 3, z: t.z }, seat, D, 2 + d * 0.022, K.hit); }
    }
  }
  fire(from, seat, D, spread, cost) {
    const d = Math.hypot(seat.x - from.x, seat.y - from.y, seat.z - from.z), t = d / K.round, v = D.w.speed, r = () => (this.rand() + this.rand() - 1) * spread, x = seat.x + Math.sin(seat.dir) * v * t + r(), y = seat.y + 0.8 + r() * 0.6, z = seat.z + Math.cos(seat.dir) * v * t + r(), l = Math.hypot(x - from.x, y - from.y, z - from.z) / K.round;
    this.shots.push({ ...from, vx: (x - from.x) / l, vy: (y - from.y) / l, vz: (z - from.z) / l, t: 0, cost }); this.emit('shot', { ...from, d });
  }
  stepShots(dt, D) {
    const s = D.seat; for (const b of this.shots) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (!b.hit && Math.hypot(b.x - s.x, b.y - s.y - 0.8, b.z - s.z) < 2.1) { b.hit = true; b.t = 9; if (this.stage === 'ride') { D.spend(b.cost * (this.duck ? K.duck : 1), 'shot'); this.emit('hit', { ducked: this.duck }); } } } this.shots = this.shots.filter(b => b.t < 1.7);
  }

  // Flyers circle high, then swoop low along your line, shooting. That pass is when a leap can catch them.
  stepFlyers(dt, w, D) {
    const seat = D.seat; for (const f of this.flyers) {
      f.t += dt; if (!f.live) { if (f.y > 0) { f.vy -= 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; const g = this.world.height(f.x, f.z); if (f.y < g + 1 && !f.down) { f.down = true; f.y = -99; this.emit('flyerDown', { x: f.x, z: f.z }); } } continue; }
      const g = this.world.height(f.x, f.z); let tx, ty, tz; const left = this.harvesters.every(h => h.state === 'dead' || h.state === 'gone');
      if (left) { const a = toward(this.at, f); tx = f.x + Math.sin(a) * 90; tz = f.z + Math.cos(a) * 90; ty = 130; if (f.y > 115) { f.live = false; f.y = -99; f.down = true; continue; } }
      else if (f.state === 'circle') { f.orbit += dt * 0.32; const c = this.alarm ? seat : this.at; tx = c.x + Math.cos(f.orbit) * 105; tz = c.z + Math.sin(f.orbit) * 105; ty = K.flyHigh + Math.sin(f.t) * 3 + g * 0.5; if (this.alarm && this.stage === 'ride' && (f.wait -= dt) <= 0 && !this.flyers.some(o => o.live && o.state !== 'circle')) { f.state = 'line'; f.t2 = 0; f.told = false; this.emit('swoop', { f }); } }
      else if (f.state === 'line') { // meet the worm head-on, low
        f.t2 += dt; const lead = 1.1; tx = w.x + Math.sin(w.dir) * w.speed * lead; tz = w.z + Math.cos(w.dir) * w.speed * lead; const d = far(f, w); ty = this.world.height(f.x, f.z) + (d < 100 ? K.flyLow : lerpY(d)); f.gun = (f.gun || 0) - dt; if (d < 90 && d > 38 && f.gun <= 0) { f.gun = 0.13; this.fire(f, seat, D, 3 + d * 0.014, K.hit * 0.9); } if (d < 60 && !f.told) { f.told = true; this.emit('low', { f }); } if (d < 17 || f.t2 > 11) { f.state = 'climb'; f.t2 = 0; f.away = f.dir; } }
      else { f.t2 += dt; tx = f.x + Math.sin(f.away) * 80; tz = f.z + Math.cos(f.away) * 80; ty = f.t2 < 0.9 ? K.flyLow + g : K.flyHigh + g * 0.5; if (f.t2 > 3.2) { f.state = 'circle'; f.wait = K.flyEvery * (0.8 + 0.6 * this.rand()); f.orbit = Math.atan2(f.z - seat.z, f.x - seat.x); } }
      const dx = tx - f.x, dz = tz - f.z, dy = ty - f.y, to = Math.atan2(dx, dz), t = clamp(wrap(to - f.dir), -1.25 * dt, 1.25 * dt); f.dir += t; f.bank += (clamp(-t / dt * 0.75, -0.9, 0.9) - f.bank) * Math.min(1, dt * 4); f.vy += (clamp(dy * 1.1, -24, 20) - f.vy) * Math.min(1, dt * 2.4); f.vx = Math.sin(f.dir) * K.flySpeed; f.vz = Math.cos(f.dir) * K.flySpeed; f.x += f.vx * dt; f.z += f.vz * dt; f.y = Math.max(g + 9, f.y + f.vy * dt);
      if (D.air && Math.hypot(f.x - w.x, f.y - w.y - 3, f.z - w.z) < K.flyCatch) { f.live = false; f.t = 0; f.vy = 6; f.vx *= 0.45; f.vz *= 0.45; this.stats.flyers++; this.emit('caught', { x: f.x, y: f.y, z: f.z }); }
    }
  }
  stepCrews(dt, w) {
    for (const c of this.crews) { c.t += dt; const away = toward(w, c); if (far(w, c) < 45) c.dir += clamp(wrap(away - c.dir), -0.9 * dt, 0.9 * dt); const nx = c.x + Math.sin(c.dir) * K.crewSpeed * dt, nz = c.z + Math.cos(c.dir) * K.crewSpeed * dt; if (this.clear(nx, nz, 4)) { c.x = nx; c.z = nz; } else c.dir += dt * 2.5; if (c.t > 1.5 && this.under(c, 8)) { c.live = false; this.stats.crushed++; this.emit('crushed', { x: c.x, z: c.z }); } else if (c.t > K.crewRun) { c.live = false; this.stats.spared++; this.emit('spared'); } }
    this.crews = this.crews.filter(c => c.live);
  }
  result() { return { ...this.stats, spice: this.stats.wrecked * K.spice }; }
}
const lerpY = d => K.flyLow + (K.flyHigh - K.flyLow) * clamp((d - 100) / 60);
