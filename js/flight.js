// One flight, as pure rules: the ornithopter, raiders, their guns and mines, and the worm. Draws nothing.
import { F } from './config.js';
import { ZONES as Z } from './course.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

export class Flight {
  constructor(course, { cargo = 60, hull = 0, tuned = false, knocks = 2, z = 0, random = Math.random } = {}) {
    this.c = course; this.rand = random; this.t = 0; this.state = 'fly'; this.events = []; this.raiders = []; this.rounds = []; this.mines = []; this.knockers = []; this.tuned = tuned;
    this.blooms = course.blooms.map(b => ({ ...b, got: false })); this.phase = z < Z.ambush ? 'calm' : 'chase'; this.nextAim = 2.2; this.nextPass = 9; this.nextId = 0; this.doneZones = {};
    const x = course.cx(z), hp = F.hull + hull;
    this.p = { x, z, y: course.height(x, z) + 26, h: Math.atan(course.slope(z)), pitch: 0, bank: 0, speed: F.speed, vx: 0, vy: 0, vz: F.speed, boost: 1, boosting: false, roll: 0, rollCd: 0, rollDir: 1, hull: hp, max: hp, cargo, cargo0: cargo, knocks, safe: 0, alt: 26 };
    this.stats = { downed: 0, worm: 0, arches: 0, hits: 0, dodged: 0, blooms: 0, max: hp };
    this.trail = []; for (let i = 0; i < 260; i++) this.trail.push({ x, y: this.p.y, z: z - i * F.speed / 60 });
    this.w = { x: x + 400, y: -60, z, dir: 0, state: 'prowl', t: 0, mouth: 0, sx: 0, sz: 0, trail: [], alert: 0 }; this.resetWorm(this.w.x, z, 0);
    this.arch = course.arches.map(() => 0);
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get zone() { const z = this.p.z; return z < Z.chase ? 'open' : z < Z.canyon ? 'open' : z < Z.flats ? 'canyon' : z < Z.storm ? 'flats' : 'storm'; }
  get alive() { return this.raiders.filter(r => r.state !== 'down'); }

  step(dt, inp) {
    this.t += dt; this.stepShip(dt, inp); this.trail.unshift({ x: this.p.x, y: this.p.y, z: this.p.z, dt }); if (this.trail.length > 420) this.trail.length = 420;
    if (this.state === 'fly' && this.phase === 'chase') this.direct(dt);
    this.stepRaiders(dt); this.stepRounds(dt); this.stepWorm(dt);
    if (this.state === 'fly' && this.phase === 'calm' && this.p.z > Z.ambush) { this.phase = 'ambush'; this.emit('ambush'); }
    if (this.state === 'fly' && this.p.z > Z.end) { this.state = 'home'; this.emit('home'); }
  }
  startChase() { this.phase = 'chase'; this.nextAim = 1.6; this.topUp(2); }

  stepShip(dt, inp) {
    const p = this.p, c = this.c, scripted = this.state !== 'fly' || this.phase === 'ambush', ix = scripted ? 0 : inp.x, iy = scripted ? 0 : inp.y, tan = Math.atan(c.slope(p.z + 14));
    if (this.state === 'down') { p.vy -= 13 * dt; p.h += dt * 0.5; p.bank += dt * 4; p.pitch = Math.max(-0.9, p.pitch - dt * 0.5); p.speed *= 1 - dt * 0.15; p.x += Math.sin(p.h) * p.speed * dt; p.z += Math.cos(p.h) * p.speed * dt; p.y += p.vy * dt; const g = c.height(p.x, p.z); if (p.y < g + 1 && !this.crashed) { this.crashed = true; this.emit('crash', { x: p.x, y: g, z: p.z }); } if (this.crashed) { p.y = g + 0.6; p.speed = 0; } return; }
    p.boosting = !scripted && inp.boost && p.boost > 0.02 && !(p.spent && p.boost < 0.25); p.spent = inp.boost && !p.boosting;
    p.boost = clamp(p.boost + dt * (p.boosting ? -F.boostUse : F.boostGain * (this.tuned ? 1.5 : 1)));
    p.speed += ((p.boosting ? F.fast : F.speed) - p.speed) * (1 - Math.exp(-dt * 2.2));
    p.rollCd = Math.max(0, p.rollCd - dt); p.safe = Math.max(0, p.safe - dt);
    if (!scripted && inp.roll && p.rollCd <= 0) { p.roll = F.rollTime; p.rollCd = F.rollCooldown; p.rollDir = Math.abs(ix) > 0.15 ? Math.sign(ix) : p.bank >= 0 ? 1 : -1; this.emit('roll'); }
    if (p.roll > 0) p.roll = Math.max(0, p.roll - dt);

    const off = p.x - c.cx(p.z), room = 165; let want = tan - ix * F.turn; if (Math.abs(off) > room) want = tan - Math.sign(off) * 0.5 * clamp((Math.abs(off) - room) / 25) + (Math.sign(off) === Math.sign(-ix) ? 0 : want - tan);
    p.h += (want - p.h) * (1 - Math.exp(-dt * F.agile)); p.bank += (ix * 0.95 - p.bank) * (1 - Math.exp(-dt * 5));
    let up = iy * F.climb; const ahead = Math.max(c.height(p.x + p.vx * 0.55, p.z + p.vz * 0.55), c.height(p.x, p.z)), low = p.y - ahead;
    if (c.rock(p.x + p.vx * 0.55, p.z + p.vz * 0.55) < 0.3 && low < 9) up = Math.max(up, 0.075 * (9 - low)); // dunes lift you a little; rock does not
    if (scripted) up = clamp((24 - (p.y - ahead)) * 0.03, -0.25, 0.3);
    if (p.y > F.ceiling - 8) up = Math.min(up, (F.ceiling - p.y) * 0.05);
    p.pitch += (up - p.pitch) * (1 - Math.exp(-dt * F.agile));
    const dash = p.roll > 0 ? F.rollSpeed * p.rollDir : 0, cp = Math.cos(p.pitch);
    p.vx = Math.sin(p.h) * cp * p.speed - dash * Math.cos(p.h); p.vz = Math.cos(p.h) * cp * p.speed; p.vy = Math.sin(p.pitch) * p.speed;
    const z0 = p.z; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;

    // Things to hit
    const g = c.height(p.x, p.z); p.alt = p.y - g;
    if (p.alt < 2.4) { const rock = c.rock(p.x, p.z) > 0.3; p.y = Math.max(p.y, Math.min(g + 2.4, p.y + 40 * dt)); if (rock) { const s = Math.sign(c.cx(p.z) - p.x) || 1, e = 3, gx = c.height(p.x + e, p.z) - c.height(p.x - e, p.z); p.x -= Math.sign(gx || -s) * 45 * dt; p.h += (tan - Math.sign(gx || -s) * 0.35 - p.h) * Math.min(1, dt * 9); if (p.safe <= 0) this.hurt(F.wall, 'wall'); } else { p.pitch = Math.max(p.pitch, 0.2); if (p.safe <= 0) this.hurt(F.scrape, 'scrape'); } }
    for (const k of c.pillars) { const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz); if (d < k.r + 1.6 && p.y < c.height(k.x, k.z) + k.h) { const s = Math.sign(dx) || 1; p.x = k.x + s * Math.sqrt(Math.max(0, (k.r + 1.7) ** 2 - dz * dz)); p.h += s * dt * 4; if (p.safe <= 0) this.hurt(F.wall, 'wall'); } else if (d < k.r + 6 && !k.near) { k.near = true; } }
    c.arches.forEach((a, i) => { if (z0 < a.z && p.z >= a.z) { const d = Math.hypot(p.x - a.x, p.y - a.y - 2); if (d < a.r - 0.8) { this.stats.arches++; this.emit('thread'); const r = this.alive.filter(r => r.state !== 'pass').sort((q, s) => s.z - q.z)[0]; if (r) r.doom = a; } else if (d < a.r + a.tube * 2 - 0.5 && p.safe <= 0) this.hurt(F.wall, 'wall'); } });
    for (const b of this.blooms) if (!b.got && Math.abs(b.z - p.z) < 7 && Math.hypot(b.x - p.x, b.y - p.y) < 7.5) { b.got = true; this.stats.blooms++; p.boost = Math.min(1, p.boost + 0.35); p.cargo += F.bloom; this.emit('bloom', b); }
    if (!scripted && inp.knock) { if (p.knocks > 0 && this.w.state === 'prowl') this.drop(); else this.emit('noknock'); }
  }
  hurt(n, how) {
    const p = this.p; if (this.state !== 'fly' || this.phase === 'ambush' || this.grace) return; p.hull -= n; const lost = p.cargo0 * n * F.spill / 100; p.cargo = Math.max(0, p.cargo - lost); this.stats.hits++; this.emit('hurt', { how, n }); if (how !== 'shot') p.safe = 0.9;
    if (p.hull <= 0) { p.hull = 0; this.state = 'down'; p.vy = 4; this.emit('down'); }
  }

  // ---------- raiders ----------
  topUp(n, quiet) { let added = 0; while (this.alive.length < n) { const i = this.nextId++, p = this.p, s = i % 2 ? 1 : -1; this.raiders.push({ id: i, x: p.x + s * 40, y: p.y + 25, z: p.z - 230, px: p.x, bank: 0, h: p.h, pitch: 0, ox: s * (9 + 5 * (i % 3)), oy: 3 + 4 * (i % 2), lag: 1.45 + 0.4 * (i % 3), state: 'follow', t: 0, ring: null, vx: 0, vy: 0, vz: p.speed }); added++; } if (added && !quiet) this.emit('more', { n: added }); }
  direct(dt) {
    const p = this.p, zone = this.zone, once = (k, z, f) => { if (p.z > z && !this.doneZones[k]) { this.doneZones[k] = true; f(); } };
    once('mid', Z.chase + 620, () => this.topUp(2)); once('canyon', Z.canyon - 60, () => { this.topUp(3); this.emit('zone', { zone: 'canyon' }); });
    once('flats', Z.flats + 60, () => { this.topUp(3); this.emit('zone', { zone: 'flats' }); if (this.w.state === 'prowl') this.strike(p.x + (this.rand() < 0.5 ? -62 : 62), p.z + 190, 1.1, 'show'); });
    once('flats2', Z.flats + 760, () => this.topUp(3)); once('storm', Z.storm, () => { this.topUp(4); this.emit('zone', { zone: 'storm' }); });
    const hard = { open: 0, canyon: 0.35, flats: 0.6, storm: 1 }[zone], busy = this.raiders.filter(r => r.ring), free = this.alive.filter(r => !r.ring && r.state === 'follow' && p.z - r.z < 190);
    this.nextAim -= dt; if (this.nextAim <= 0 && free.length && busy.length < (hard > 0.5 ? 2 : 1)) { const r = free[this.rand() * free.length | 0]; r.ring = { x: p.x + (this.rand() - 0.5) * 24, y: p.y + (this.rand() - 0.5) * 14, t: 0, aim: mix(1.35, 1, hard), locked: false, shot: 0 }; this.emit('aim', { id: r.id }); this.nextAim = mix(2.5, 1.35, hard) + this.rand() * 0.8; }
    this.nextPass -= dt; if (this.nextPass <= 0 && zone !== 'canyon' && p.z < Z.canyon - 330 | p.z > Z.flats + 300 && p.z < Z.end - 500 && free.length > 1) { const r = free[0]; r.state = 'pass'; r.t = 0; r.side = this.rand() < 0.5 ? -1 : 1; r.laid = 0; this.emit('pass'); this.nextPass = 11 + this.rand() * 4; }
  }
  stepRaiders(dt) {
    const p = this.p, c = this.c;
    for (const r of this.raiders) {
      r.t += dt; if (r.state === 'gone') continue;
      if (r.state === 'down') { r.vy -= 22 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.bank += dt * 7; if (r.y < c.height(r.x, r.z)) { r.state = 'gone'; this.emit('boom', { x: r.x, y: r.y, z: r.z, big: true }); } continue; }
      let i = 0, a = 0; while (i < this.trail.length - 2 && a < r.lag) { a += this.trail[i].dt || 1 / 60; i++; } const q = this.trail[i], narrow = 1 - 0.75 * c.inCanyon(q.z), wob = Math.sin(this.t * 1.3 + r.id * 2) * 4 * narrow;
      let tx = q.x + r.ox * narrow + wob, ty = q.y + r.oy * mix(0.5, 1, narrow) + Math.cos(this.t * 1.7 + r.id) * 2, tz = q.z, k = 2.6;
      if (this.state !== 'fly') { ty += 60 * clamp(r.exit = (r.exit || 0) + dt * 0.5); tx += r.ox * 6 * r.exit; }
      if (r.state === 'pass') { // sweeps past, lays mines ahead of you, then falls back
        const u = r.t; if (u > 6) r.state = 'follow'; else if (u < 4.6) { const f = clamp(u / 2.1), e = f * f * (3 - 2 * f); tx = p.x + r.side * mix(26, u > 2 ? 4 : 17, e) + p.vx * 0.4; ty = p.y + mix(10, 5, e); tz = p.z + mix(-60, 118, e); k = 4.5; if (u > 2.3 && r.laid < 4 && u > 2.3 + r.laid * 0.5) { r.laid++; this.mines.push({ x: r.x + (this.rand() - 0.5) * 6, y: Math.max(r.y - 1, c.height(r.x, r.z) + 5), z: r.z - 6, t: 0 }); this.emit('mine'); } } else { ty = p.y + 45; tx = p.x + r.side * 60; tz = p.z + mix(118, -50, clamp((u - 4.6) / 1.4)); k = 3; }
      }
      ty = Math.max(ty, c.height(r.x, r.z) + 5); const e = 1 - Math.exp(-dt * k), x0 = r.x, y0 = r.y, z0 = r.z;
      r.x += p.vx * dt * 0 + (tx - r.x) * e; r.y += (ty - r.y) * e; r.z += p.speed * dt * 0.9; r.z += (tz - r.z) * e;
      const iv = 1 / Math.max(dt, 1e-4), kk = 1 - Math.exp(-dt * 6); r.vx += ((r.x - x0) * iv - r.vx) * kk; r.vy += ((r.y - y0) * iv - r.vy) * kk; r.vz += ((r.z - z0) * iv - r.vz) * kk;
      const h = Math.atan2(r.vx, Math.max(8, r.vz)), dh = h - r.h; r.h += dh * kk; r.bank += (clamp(-dh * 9, -1.1, 1.1) - r.bank) * Math.min(1, dt * 4); r.pitch = clamp(r.vy / 50, -0.5, 0.5);
      if (r.doom && r.z > r.doom.z - 3) { this.kill(r, 'arch'); continue; }
      if (r.ring) this.aim(r, dt);
    }
    this.raiders = this.raiders.filter(r => r.state !== 'gone');
    for (const m of this.mines) { m.t += dt; if (!m.done && Math.abs(m.z - p.z) < 4 && Math.hypot(m.x - p.x, m.y - p.y) < 5) { m.done = true; this.emit('boom', m); if (p.roll <= 0) this.hurt(F.mine, 'mine'); } }
    this.mines = this.mines.filter(m => !m.done && m.z > p.z - 30);
  }
  // The gunner aims where you are heading, then holds that spot. Change direction before it locks.
  aim(r, dt) {
    const p = this.p, g = r.ring; g.t += dt; if (this.state !== 'fly') { r.ring = null; return; }
    g.x += this.c.slope(p.z) * p.vz * dt; const lead = 0.34, high = clamp((p.alt - 34) / 30), rvx = p.vx - this.c.slope(p.z) * p.vz;
    if (!g.locked) { const k = 1 - Math.exp(-dt * (4.2 + 4 * high) * (p.boosting ? 0.55 : 1)); g.x += (p.x + rvx * lead - g.x) * k; g.y += (p.y + p.vy * lead - g.y) * k; if (g.t > g.aim) { g.locked = true; g.t = 0; g.hit = false; this.emit('locked'); } }
    else { while (g.shot < F.burst && g.t > g.shot * 0.085) { g.shot++; const a = this.rand() * 6.28, d = Math.sqrt(this.rand()) * F.spread; this.rounds.push({ r, ox: r.x - p.x, oy: r.y - p.y, oz: r.z - p.z, tx: g.x + Math.cos(a) * d, ty: g.y + Math.sin(a) * d, g, t: 0, side: g.shot % 2 ? 1 : -1 }); if (g.shot % 2) this.emit('shot', { id: r.id }); } if (g.t > 1.15) { if (!g.hit && Math.hypot(g.x - p.x, g.y - p.y) < 26) { this.stats.dodged++; this.emit('dodged'); } r.ring = null; } }
  }
  stepRounds(dt) {
    const p = this.p; for (const b of this.rounds) { const t0 = b.t; b.t += dt; b.tx += this.c.slope(p.z) * p.vz * dt; if (t0 < F.flight && b.t >= F.flight && p.roll <= 0 && Math.hypot(b.tx - p.x, b.ty - p.y) < F.hitRadius) { b.g.hit = true; b.dead = true; this.hurt(F.shot, 'shot'); } }
    this.rounds = this.rounds.filter(b => !b.dead && b.t < F.flight * 3.2);
  }
  kill(r, how) { r.state = 'down'; r.ring = null; r.vy = 6; this.stats.downed++; if (how === 'worm') this.stats.worm++; this.emit('kill', { how, x: r.x, y: r.y, z: r.z }); }

  // ---------- the worm ----------
  resetWorm(x, z, dir) { const w = this.w; w.x = x; w.z = z; w.dir = dir; w.y = this.c.height(x, z) - 40; w.trail = []; for (let i = 0; i < 95; i++) w.trail.push({ x: x - Math.sin(dir) * i, y: w.y, z: z - Math.cos(dir) * i, dir }); }
  drop() { // a knocker calls the worm up just as the nearest raider passes over it
    const p = this.p; p.knocks--; let x = p.x, z = p.z + 8; const r = this.alive.filter(r => r.state === 'follow').sort((a, b) => b.z - a.z)[0]; const eta = r ? (z - r.z) / Math.max(20, r.vz) : 1.9;
    this.knockers.push({ x, z, y: p.y - 2, t: 0 }); this.emit('drop'); for (let i = 0; i < 8 && this.c.onRock(x, z); i++) z -= 6; if (this.c.onRock(x, z)) { this.emit('onrock'); return; } this.prey = r; this.strike(x, z, clamp(eta - 0.42, 0.7, 2.4), 'knock');
  }
  strike(x, z, wind, why) { const w = this.w, g = this.c.height(x, z), dir = why === 'knock' ? Math.PI : (this.rand() < 0.5 ? 1 : -1) * 1.3; this.resetWorm(x - Math.sin(dir) * 12, z - Math.cos(dir) * 12, dir); w.y = g - 45; Object.assign(w, { sx: x, sz: z, wind, state: 'strike', t: 0, why, ground: g, landed: false }); for (const q of w.trail) q.y = w.y; this.emit('strike', { x, z, why }); }
  stepWorm(dt) {
    const w = this.w, p = this.p; w.t += dt; for (const k of this.knockers) { k.t += dt; k.y = Math.max(this.c.height(k.x, k.z) + 0.5, k.y - 60 * dt); } this.knockers = this.knockers.filter(k => k.t < 2.6);
    if (w.state === 'prowl') { // flying low over deep sand wakes it
      const deep = this.zone === 'flats' && this.phase === 'chase' && this.state === 'fly', near = deep && p.alt < 24 && !this.c.onRock(p.x, p.z); w.alert = clamp(w.alert + dt * (near ? F.wake * (1.4 - p.alt / 30) : -0.25));
      if (w.alert >= 1) { const s = 1.75; w.alert = 0; this.strike(p.x + p.vx * s, p.z + p.vz * s, 1.25, 'hunt'); }
    } else if (w.state === 'strike') { let k = clamp(w.t / w.wind); const q = w.why === 'knock' && this.prey;
      if (q && q.state === 'follow') { // it listens for the raider that trails you and rises under it
        const eta = (w.sz - q.z) / Math.max(20, q.vz); k = clamp(1 - (eta - 0.42) / 1.6, 0, w.t > 3 ? 1 : eta < 0.42 ? 1 : 0.98); w.sx += clamp(q.x + q.vx * 0.42 - w.sx, -16 * dt, 16 * dt); w.ground = this.c.height(w.sx, w.sz); } w.x = w.sx - Math.sin(w.dir) * 12 * (1 - k); w.z = w.sz - Math.cos(w.dir) * 12 * (1 - k); w.y = w.ground - 45 + 23 * k; if (k >= 1) { w.state = 'breach'; w.t = 0; w.near = 99; this.emit('breach', { x: w.sx, z: w.sz }); } }
    else if (w.state === 'breach') {
      const T = 2.9, k = clamp(w.t / T), f = 58 * k ** 1.4; w.x = w.sx + Math.sin(w.dir) * f; w.z = w.sz + Math.cos(w.dir) * f; w.y = w.ground - 22 + 4 * F.leap * k * (1 - k); w.mouth = k < 0.5 ? clamp(k * 9) : clamp((0.95 - k) * 3, 0.15, 1);
      const bite = (o, R) => { if (o.y < w.ground - 3) return false; for (let i = 0; i < 26; i += 5) { const q = i ? w.trail[i] : w; if (q && Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) < (i ? R - 3 : R)) return true; } return false; };
      if (k < 0.8) { for (const r of this.alive) if (bite(r, w.why === 'knock' && r === this.prey ? 20 : 13)) this.kill(r, 'worm'); if (this.state === 'fly') { const d = Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z); w.near = Math.min(w.near, d); if (w.why !== 'show' && p.safe <= 0 && bite(p, 8.5)) { p.vy = 20; p.pitch = 0.4; this.hurt(F.maul, 'worm'); } } }
      if (!w.landed && k > 0.85) { w.landed = true; this.emit('thud', { x: w.x, z: w.z }); }
      if (k >= 1) { w.state = 'prowl'; w.t = 0; w.mouth = 0; if (this.state === 'fly' && w.why === 'hunt' && w.near < 30) this.emit('missed'); this.resetWorm(w.x, w.z, w.dir); w.y -= 40; }
    }
    const h = w.trail[0], g = Math.hypot(w.x - h.x, w.y - h.y, w.z - h.z); if (g > 1) { w.trail.unshift({ x: w.x, y: w.y, z: w.z, dir: w.dir }); if (w.trail.length > 110) w.trail.pop(); }
  }
  result() { const p = this.p, home = this.state === 'home'; return { home, cargo: Math.round(p.cargo), cargo0: p.cargo0, hull: p.hull / p.max, z: p.z, far: clamp(p.z / Z.end), time: this.t, ...this.stats }; }
}
