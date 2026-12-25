// One flight, as pure rules: the ornithopter, raiders, their guns and mines, and the worm. Draws nothing.
import { F } from './config.js';
import { ZONES } from './course.js';
import { POINTS, COMBO, PERKS, VERSION, total, medal } from './races.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

// Seconds the worm hangs in the air, and how long its jaws take to reach flying height.
const LEAP = 4, RISE = 0.58;

export class Flight {
  constructor(course, { cargo = 60, hull = 0, tuned = false, knocks = 2, z = 0, random = Math.random } = {}) {
    this.c = course; this.Z = course.Z || ZONES; const race = this.race = course.plan || null; this.rand = random; this.t = 0; this.state = 'fly'; this.events = []; this.raiders = []; this.rounds = []; this.mines = []; this.missiles = []; this.flares = []; this.lock = { r: null, t: 0 }; this.nextMissile = 7; this.short = 0; this.knockers = []; this.tuned = tuned;
    this.blooms = course.blooms.map(b => ({ ...b, got: false })); this.phase = !race && z < this.Z.ambush ? 'calm' : 'chase'; this.perks = (course.perks || []).map(k => ({ ...k })); this.style = 0; this.combo = 1; this.comboT = 0; this.on = { mend: 0, shield: 0, rush: 0, double: 0, smoke: 0 }; this.boltT = race?.bolts || 0; this.bolt = null; this.wormT = race?.worm || 0; this.z0 = z; this.nextAim = 2.2; this.nextPass = 9; this.nextId = 0; this.doneZones = {};
    const x = course.cx(z), hp = F.hull + hull;
    this.p = { x, z, y: course.height(x, z) + 26, h: Math.atan(course.slope(z)), pitch: 0, bank: 0, speed: F.speed, vx: 0, vy: 0, vz: F.speed, boost: 1, boosting: false, roll: 0, rollCd: 0, rollDir: 1, hull: hp, max: hp, cargo, cargo0: cargo, knocks, shots: F.missiles, flares: F.flares, flareCd: 0, brake: 0, brakeCd: 0, diving: false, top: 0, floor: 999, safe: 0, alt: 26 };
    this.stats = { downed: 0, worm: 0, arches: 0, hits: 0, dodged: 0, blooms: 0, shotDown: 0, dived: 0, flared: 0, max: hp };
    this.trail = []; for (let i = 0; i < 260; i++) this.trail.push({ x, y: this.p.y, z: z - i * F.speed / 60 });
    this.w = { x: x + 400, y: -60, z, dir: 0, state: 'prowl', t: 0, mouth: 0, sx: 0, sz: 0, trail: [], alert: 0 }; this.resetWorm(this.w.x, z, 0);
    this.arch = course.arches.map(() => 0);
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get zone() { const z = this.p.z; return z < this.Z.chase ? 'open' : z < this.Z.canyon ? 'open' : z < this.Z.flats ? 'canyon' : z < this.Z.storm ? 'flats' : 'storm'; }
  get alive() { return this.raiders.filter(r => r.state !== 'down'); }

  step(dt, inp) {
    this.t += dt; if (this.race) this.stepRace(dt); this.stepShip(dt, inp); this.trail.unshift({ x: this.p.x, y: this.p.y, z: this.p.z, dt }); if (this.trail.length > 420) this.trail.length = 420;
    if (this.state === 'fly' && this.phase === 'chase') this.direct(dt);
    this.stepRaiders(dt); this.stepRounds(dt); this.stepMissiles(dt, inp); this.stepWorm(dt);
    if (this.state === 'fly' && this.phase === 'calm' && this.p.z > this.Z.ambush) { this.phase = 'ambush'; this.emit('ambush'); }
    if (this.state === 'fly' && this.p.z > this.Z.end) { this.state = 'home'; this.emit('home'); }
  }
  startChase() { this.phase = 'chase'; this.nextAim = 1.6; this.topUp(2); }

  stepShip(dt, inp) {
    const p = this.p, c = this.c, scripted = this.state !== 'fly' || this.phase === 'ambush', ix = scripted ? 0 : inp.x, iy = scripted ? 0 : inp.y, tan = Math.atan(c.slope(p.z + 14));
    if (this.state === 'down') { p.vy -= 13 * dt; p.h += dt * 0.5; p.bank += dt * 4; p.pitch = Math.max(-0.9, p.pitch - dt * 0.5); p.speed *= 1 - dt * 0.15; p.x += Math.sin(p.h) * p.speed * dt; p.z += Math.cos(p.h) * p.speed * dt; p.y += p.vy * dt; const g = c.height(p.x, p.z); if (p.y < g + 1 && !this.crashed) { this.crashed = true; this.emit('crash', { x: p.x, y: g, z: p.z }); } if (this.crashed) { p.y = g + 0.6; p.speed = 0; } return; }
    p.brakeCd = Math.max(0, p.brakeCd - dt); p.brake = Math.max(0, p.brake - dt); if (!scripted && inp.brake && p.brakeCd <= 0) this.pullBrake();
    const ceil = mix(F.sky, F.ceiling, c.inCanyon(p.z + 60)), dive = !scripted && inp.boost && iy < -0.4 && p.brake <= 0 && p.y - c.height(p.x + p.vx * 0.3, p.z + p.vz * 0.3) > 9;
    p.boosting = !scripted && inp.boost && p.brake <= 0 && (dive || p.boost > 0.02 && !(p.spent && p.boost < 0.25)); p.spent = inp.boost && !p.boosting; this.stepDive(dive);
    const rush = this.on.rush > 0; p.boost = clamp(p.boost + dt * (dive ? 0.12 : rush ? 0.3 : p.boosting ? -F.boostUse : F.boostGain * (this.tuned ? 1.5 : 1)));
    const top = p.brake > 0 ? F.brake : dive ? F.dive : rush ? F.rush : p.boosting ? F.fast : F.speed; p.speed += (top - p.speed) * (1 - Math.exp(-dt * (p.brake > 0 ? 4.5 : top < p.speed ? 0.75 : 2.2))); // speed from a dive carries on
    p.rollCd = Math.max(0, p.rollCd - dt); p.safe = Math.max(0, p.safe - dt);
    if (!scripted && inp.roll && p.rollCd <= 0) { p.roll = F.rollTime; p.rollCd = F.rollCooldown; p.rollDir = Math.abs(ix) > 0.15 ? Math.sign(ix) : p.bank >= 0 ? 1 : -1; this.emit('roll'); }
    if (p.roll > 0) p.roll = Math.max(0, p.roll - dt);

    const off = p.x - c.cx(p.z), room = 165; let want = tan - ix * F.turn; if (Math.abs(off) > room) want = tan - Math.sign(off) * 0.5 * clamp((Math.abs(off) - room) / 25) + (Math.sign(off) === Math.sign(-ix) ? 0 : want - tan);
    p.h += (want - p.h) * (1 - Math.exp(-dt * F.agile)); p.bank += (ix * 0.95 - p.bank) * (1 - Math.exp(-dt * 5));
    let up = dive ? -F.divePitch : iy * F.climb; const ahead = Math.max(c.height(p.x + p.vx * 0.55, p.z + p.vz * 0.55), c.height(p.x, p.z)), low = p.y - ahead;
    if (c.rock(p.x + p.vx * 0.55, p.z + p.vz * 0.55) < 0.3 && low < 9) up = Math.max(up, 0.075 * (9 - low)); // dunes lift you a little; rock does not
    if (scripted) up = clamp((24 - (p.y - ahead)) * 0.03, -0.25, 0.3);
    if (p.y > ceil - 8) up = Math.min(up, (ceil - p.y) * 0.05); if (p.brake > 0) up = Math.max(up, 0.1);
    p.pitch += (up - p.pitch) * (1 - Math.exp(-dt * F.agile * (p.pitch < -0.4 && up > p.pitch ? 2 : 1)));
    const dash = p.roll > 0 ? F.rollSpeed * p.rollDir : 0, cp = Math.cos(p.pitch);
    p.vx = Math.sin(p.h) * cp * p.speed - dash * Math.cos(p.h); p.vz = Math.cos(p.h) * cp * p.speed; p.vy = Math.sin(p.pitch) * p.speed;
    const z0 = p.z; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;

    // Things to hit
    const g = c.height(p.x, p.z); p.alt = p.y - g;
    if (p.alt < 2.4) { const rock = c.rock(p.x, p.z) > 0.3; p.y = Math.max(p.y, Math.min(g + 2.4, p.y + 40 * dt)); if (rock) { const s = Math.sign(c.cx(p.z) - p.x) || 1, e = 3, gx = c.height(p.x + e, p.z) - c.height(p.x - e, p.z); p.x -= Math.sign(gx || -s) * 45 * dt; p.h += (tan - Math.sign(gx || -s) * 0.35 - p.h) * Math.min(1, dt * 9); if (p.safe <= 0) this.hurt(F.wall, 'wall'); } else { p.pitch = Math.max(p.pitch, 0.2); if (p.safe <= 0) this.hurt(F.scrape, 'scrape'); } }
    for (const k of c.pillars) { const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz); if (d < k.r + 1.6 && p.y < c.height(k.x, k.z) + k.h) { const s = Math.sign(dx) || 1; p.x = k.x + s * Math.sqrt(Math.max(0, (k.r + 1.7) ** 2 - dz * dz)); p.h += s * dt * 4; if (p.safe <= 0) this.hurt(F.wall, 'wall'); } else if (d < k.r + 6 && !k.near) { k.near = true; } }
    c.arches.forEach((a, i) => { if (z0 < a.z && p.z >= a.z) { const d = Math.hypot(p.x - a.x, p.y - a.y - 2); if (d < a.r - 0.8) { this.stats.arches++; this.emit('thread'); this.score('thread'); const r = this.alive.filter(r => r.state !== 'pass').sort((q, s) => s.z - q.z)[0]; if (r) r.doom = a; } else if (d < a.r + a.tube * 2 - 0.5 && p.safe <= 0) this.hurt(F.wall, 'wall'); } });
    for (const b of this.blooms) if (!b.got && Math.abs(b.z - p.z) < 7 && Math.hypot(b.x - p.x, b.y - p.y) < 7.5) { b.got = true; this.stats.blooms++; p.boost = Math.min(1, p.boost + 0.35); p.cargo += F.bloom; const kind = p.flares < F.flares && p.flares <= p.shots ? 'flares' : p.shots < F.missiles ? 'shots' : ''; if (kind) p[kind]++; this.emit('bloom', { kind }); this.score('bloom'); }
    if (!scripted && inp.knock) { if (p.knocks > 0 && this.w.state === 'prowl') this.drop(); else this.emit('noknock'); }
  }
  hurt(n, how) {
    const p = this.p; if (this.state !== 'fly' || this.phase === 'ambush' || this.grace) return; if (this.on.shield > 0) { this.on.shield = 0; p.safe = Math.max(p.safe, 1.2); this.guard = 1.2; this.emit('blocked'); return; } if (this.guard > 0) return; if (this.race) { if (this.combo > 1) this.emit('broke'); this.combo = 1; this.comboT = 0; } p.hull -= n; const lost = p.cargo0 * n * F.spill / 100; p.cargo = Math.max(0, p.cargo - lost); this.stats.hits++; this.emit('hurt', { how, n }); if (how !== 'shot') p.safe = 0.9;
    if (p.hull <= 0) { p.hull = 0; this.state = 'down'; p.vy = 4; this.emit('down'); }
  }

  // ---------- moves ----------
  pullBrake() { // stop short: whoever is on your tail flies past into your sights
    const p = this.p; p.brake = F.brakeTime; p.brakeCd = F.brakeCooldown; let i = 0; for (const r of this.alive) if (r.state === 'follow' && p.z - r.z < 150) { Object.assign(r, { state: 'over', t: -0.12 * i, ring: null, side: i % 2 ? 1 : -1, slot: i }); i++; } this.emit('brake', { n: i });
  }
  stepDive(dive) { // pull out low after a long drop and the raider behind you cannot
    const p = this.p; if (dive) { if (!p.diving) { p.diving = true; p.top = p.y; p.floor = 999; this.emit('dive'); } p.floor = Math.min(p.floor, p.alt); return; } if (!p.diving) return; p.floor = Math.min(p.floor, p.alt);
    if (p.pitch > -0.06) { p.diving = false; const deep = p.top - p.y; if (deep > 38 && p.floor < 16 && this.state === 'fly') { const r = this.alive.filter(r => r.state === 'follow' && p.z - r.z < 190).sort((a, b) => b.z - a.z)[0]; this.emit('pullup'); if (r && !r.ace && !(this.t < this.wary)) { this.wary = this.t + 11; this.stats.dived++; this.kill(r, 'dive'); r.vy = -34; } } }
  }
  stepMissiles(dt, inp) {
    const p = this.p, c = this.c, live = this.state === 'fly' && this.phase === 'chase', L = this.lock; p.flareCd = Math.max(0, p.flareCd - dt);
    // Sight: hold a raider near the nose to lock on
    const off = r => { const dx = r.x - p.x, dy = r.y - p.y, dz = r.z - p.z, d = Math.hypot(dx, dy, dz); if (dz < 18 || d > F.lockRange) return 9; const sp = Math.hypot(p.vx, p.vy, p.vz) || 1; return Math.acos(clamp((dx * p.vx + dy * p.vy * 0.5 + dz * p.vz) / d / sp, -1, 1)); };
    let best = null, a = F.lockAngle; if (live) for (const r of this.alive) { if (this.missiles.some(m => m.own && m.to === r)) continue; const o = off(r) - (r === L.r ? 0.08 : 0); if (o < a) { a = o; best = r; } }
    if (best !== L.r) { L.r = best; L.t = 0; if (best) this.emit('sight'); } if (best) { const t = L.t; L.t = Math.min(1, t + dt / F.lockTime); if (t < 1 && L.t >= 1) this.emit('lockon'); }
    if (live && inp.fire && p.shots > 0 && best && L.t < 1) this.want = 0.8; this.want = Math.max(0, (this.want || 0) - dt); // pressed a moment early: fires as the sight locks
    if (live && (inp.fire || this.want > 0 && L.t >= 1) && !(this.want > 0 && L.t < 1)) { this.want = 0; if (p.shots > 0 && best && L.t >= 1) { p.shots--; this.missiles.push({ own: true, to: best, x: p.x, y: p.y - 1.2, z: p.z + 3, vx: p.vx, vy: p.vy - 6, vz: p.vz + 30, t: 0 }); this.emit('fire'); L.r = null; L.t = 0; } else this.emit(p.shots > 0 ? 'nolock' : 'empty'); }
    if (live && inp.flare) { if (p.flares > 0 && p.flareCd <= 0) { p.flares--; p.flareCd = 0.8; const l = []; for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1; l.push({ x: p.x, y: p.y, z: p.z - 3, vx: p.vx * 0.8 + s * (16 + i * 5), vy: 15 - i * 2, vz: p.vz * (1.02 - i * 0.05), t: 0 }); } this.flares.push(...l); let n = 0; for (const m of this.missiles) if (!m.own && !m.lost && !m.bait && Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) < 260) { m.bait = l[n++ % 8]; this.stats.flared++; } this.emit('flare', { n }); } else if (p.flares <= 0) this.emit('noflare'); }
    for (const f of this.flares) { f.t += dt; f.vy -= 9 * dt; f.vx *= 1 - dt * 0.6; f.vz *= 1 - dt * 0.7; f.x += f.vx * dt; f.y = Math.max(c.height(f.x, f.z) + 0.5, f.y + f.vy * dt); f.z += f.vz * dt; } this.flares = this.flares.filter(f => f.t < 2.8);
    for (const m of this.missiles) {
      m.t += dt; const q = m.own ? m.to : m.bait || p, dx = q.x - m.x, dy = q.y - m.y, dz = q.z - m.z, d = Math.hypot(dx, dy, dz) || 1; m.d = d; if (m.own && (q.state === 'down' || q.state === 'gone')) m.lost = true;
      if (!m.lost) { const sp = m.own ? F.missile : (m.bait ? 90 : p.speed + F.seeker * clamp(m.t * 1.4, 0.35, 1)), k = 1 - Math.exp(-dt * (m.own ? 7 : 4)); const lead = m.own ? Math.min(0.5, d / 170) : 0.12, ax = dx + (q.vx || 0) * lead, ay = dy + (q.vy || 0) * lead, az = dz + (q.vz || 0) * lead, l = Math.hypot(ax, ay, az) || 1; m.vx += (ax / l * sp - m.vx) * k; m.vy += (ay / l * sp - m.vy) * k; m.vz += (az / l * sp - m.vz) * k; }
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt; const g = c.height(m.x, m.z); if (!m.lost && m.y < g + 2 && c.rock(m.x, m.z) < 0.3) m.y = g + 2; else if (m.y < g) { m.dead = true; this.emit('boom', m); continue; }
      if (m.own) { if (!m.lost && d < 8) { m.dead = true; this.stats.shotDown++; this.kill(q, 'missile'); } }
      else if (m.bait) { if (d < 6) { m.dead = true; this.emit('boom', m); this.emit('fooled'); this.score('fooled'); } }
      else if (!m.lost && this.state === 'fly') { if (d < 5) { if (p.roll > 0) { m.lost = true; m.t = 5; this.stats.dodged++; this.emit('dodged'); this.emit('slip'); this.score('slip'); } else { m.dead = true; this.emit('boom', m); this.hurt(F.seekerHit, 'missile'); } } else if (m.z > p.z + 8) { m.lost = true; m.t = 5; } }
      if (m.t > (m.lost ? 6.2 : 7)) m.dead = true;
    }
    this.missiles = this.missiles.filter(m => !m.dead); this.incoming = this.missiles.filter(m => !m.own && !m.lost && !m.bait).sort((x, y) => x.d - y.d)[0] || null;
  }

  // ---------- raiders ----------
  topUp(n, quiet) { let added = 0; while (this.alive.length < n) { const i = this.nextId++, p = this.p, s = i % 2 ? 1 : -1; this.raiders.push({ id: i, x: p.x + s * 40, y: p.y + 25, z: p.z - 230, px: p.x, bank: 0, h: p.h, pitch: 0, ox: s * (9 + 5 * (i % 3)), oy: 3 + 4 * (i % 2), lag: 1.45 + 0.4 * (i % 3), state: 'follow', t: 0, ring: null, vx: 0, vy: 0, vz: p.speed }); added++; } if (added && !quiet) this.emit('more', { n: added }); }
  direct(dt) {
    const p = this.p, zone = this.zone, once = (k, z, f) => { if (p.z > z && !this.doneZones[k]) { this.doneZones[k] = true; f(); } };
    if (!this.race) { once('mid', this.Z.chase + 620, () => this.topUp(2)); once('canyon', this.Z.canyon - 60, () => { this.topUp(3); this.emit('zone', { zone: 'canyon' }); });
    once('flats', this.Z.flats + 60, () => { this.topUp(3); this.emit('zone', { zone: 'flats' }); if (this.w.state === 'prowl') this.strike(p.x + (this.rand() < 0.5 ? -62 : 62), p.z + 190, 1.1, 'show'); });
    once('flats2', this.Z.flats + 760, () => this.topUp(3)); once('storm', this.Z.storm, () => { this.topUp(4); this.emit('zone', { zone: 'storm' }); }); }
    if (this.race) this.raceFoes(once);
    const hard = clamp({ open: 0, canyon: 0.35, flats: 0.6, storm: 1 }[zone] + (this.race?.hard || 0), -0.5, 1), blind = this.on.smoke > 0 || this.race && p.z < this.Z.chase + 120, busy = this.raiders.filter(r => r.ring), free = this.alive.filter(r => !r.ring && r.state === 'follow' && p.z - r.z < 190);
    // Lost raiders are replaced after a breather, and now and then one fires a homing missile
    const want = this.race ? p.z < this.Z.chase ? 0 : this.race.foes[zone] : { open: 2, canyon: 3, flats: 3, storm: 4 }[zone]; this.short = this.alive.length < want ? this.short + dt : 0; if (this.short > 9) { this.short = 0; this.topUp(this.alive.length + 1); }
    this.nextMissile -= dt; if (this.nextMissile <= 0 && !blind && p.z < this.Z.end - 260) { const r = free.find(r => p.z - r.z > 45); if (r) { this.missiles.push({ own: false, r, x: r.x, y: r.y - 1, z: r.z + 4, vx: r.vx, vy: r.vy + 6, vz: r.vz + 10, t: 0 }); this.emit('launch'); this.nextMissile = (mix(15, 10, hard) + this.rand() * 3) * (this.race?.missiles || 1); } }
    this.nextAim -= dt; if (this.nextAim <= 0 && !blind && free.length && busy.length < (hard > 0.5 ? 2 : 1)) { const r = free[this.rand() * free.length | 0]; r.ring = { x: p.x + (this.rand() - 0.5) * 24, y: p.y + (this.rand() - 0.5) * 14, t: 0, aim: mix(1.35, 1, hard), locked: false, shot: 0 }; if (r.ace) r.ring.aim *= 0.8; this.emit('aim', { id: r.id }); this.nextAim = mix(2.5, 1.35, hard) + this.rand() * 0.8; }
    this.nextPass -= dt; if (this.nextPass <= 0 && zone !== 'canyon' && (this.race ? p.z > this.Z.chase + 500 && (this.race.open || p.z < this.Z.canyon - 330 || p.z > this.Z.flats + 300) : p.z < this.Z.canyon - 330 | p.z > this.Z.flats + 300) && p.z < this.Z.end - 500 && free.length > 1) { const r = free[0]; r.state = 'pass'; r.t = 0; r.side = this.rand() < 0.5 ? -1 : 1; r.laid = 0; this.emit('pass'); this.nextPass = 11 + this.rand() * 4; }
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
      if (r.state === 'over') { // overshot: stuck in front of you, weaving
        const u = r.t; if (u > F.overTime + 1.4) r.state = 'follow'; else if (u < F.overTime) { const e = clamp(u / 1.3), n = 1 - 0.7 * c.inCanyon(r.z), bend = c.cx(r.z) - c.cx(p.z); tz = p.z + mix(-55, 78 + r.slot * 26, e * e * (3 - 2 * e)); tx = p.x * (1 - 0.6 * (1 - n)) + c.cx(p.z) * 0.6 * (1 - n) + bend + r.side * 11 * n + Math.sin(u * 1.5 + r.id) * 15 * n; ty = p.y + 4 + Math.sin(u * 1.1 + r.id * 2) * 6; k = 3.6; } else { ty = p.y + 48; tx = r.x + r.side * 14; tz = p.z + mix(78, -60, clamp((u - F.overTime) / 1.4)); k = 2.6; }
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
    if (this.on.smoke > 0) { r.ring = null; return; } if (!g.locked) { const k = 1 - Math.exp(-dt * (4.2 + 4 * high) * (p.boosting ? 0.55 : 1)); g.x += (p.x + rvx * lead - g.x) * k; g.y += (p.y + p.vy * lead - g.y) * k; if (g.t > g.aim) { g.locked = true; g.t = 0; g.hit = false; this.emit('locked'); } }
    else { while (g.shot < F.burst && g.t > g.shot * 0.085) { g.shot++; const a = this.rand() * 6.28, d = Math.sqrt(this.rand()) * F.spread; this.rounds.push({ r, ox: r.x - p.x, oy: r.y - p.y, oz: r.z - p.z, tx: g.x + Math.cos(a) * d, ty: g.y + Math.sin(a) * d, g, t: 0, side: g.shot % 2 ? 1 : -1 }); if (g.shot % 2) this.emit('shot', { id: r.id }); } if (g.t > 1.15) { if (!g.hit && Math.hypot(g.x - p.x, g.y - p.y) < 26) { this.stats.dodged++; this.emit('dodged'); this.score('dodged'); } r.ring = null; } }
  }
  stepRounds(dt) {
    const p = this.p; for (const b of this.rounds) { const t0 = b.t; b.t += dt; b.tx += this.c.slope(p.z) * p.vz * dt; if (t0 < F.flight && b.t >= F.flight && p.roll <= 0 && Math.hypot(b.tx - p.x, b.ty - p.y) < F.hitRadius) { b.g.hit = true; b.dead = true; this.hurt(F.shot, 'shot'); } }
    this.rounds = this.rounds.filter(b => !b.dead && b.t < F.flight * 3.2);
  }
  kill(r, how) {
    if (r.hp > 1 && how !== 'worm') { r.hp--; r.doom = null; this.emit('acehit', { left: r.hp, x: r.x, y: r.y, z: r.z }); this.score(how); if (r.state === 'over') r.t = Math.max(r.t, F.overTime); return; }
    this.score(r.ace ? 'ace' : how); this.downAt(r, how);
  }
  downAt(r, how) { r.state = 'down'; r.ring = null; r.vy = 6; this.stats.downed++; r.how = how; if (how === 'worm') this.stats.worm++; this.emit('kill', { how, ace: !!r.ace, x: r.x, y: r.y, z: r.z }); }

  // ---------- races: perks, points, lightning, the ace ----------
  score(what) { if (!this.race || this.state !== 'fly') return; const n = Math.round(POINTS[what] * this.combo) * (this.on.double > 0 ? 2 : 1); this.style += n; this.emit('points', { what, n, combo: this.combo }); this.combo = Math.min(COMBO.max, this.combo + COMBO.step); this.comboT = COMBO.hold; }
  get points() { return Math.floor(this.metres / 10) + this.style; }
  get metres() { return Math.floor(clamp(this.p.z, 0, this.Z.end)); }
  stepRace(dt) {
    const p = this.p, on = this.on; this.guard = Math.max(0, (this.guard || 0) - dt); if (this.state !== 'fly') return;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 1; if (on.mend > 0) p.hull = Math.min(p.max, p.hull + F.mend / PERKS.mend.last * Math.min(dt, on.mend)); for (const k in on) if (on[k] > 0) on[k] = Math.max(0, on[k] - dt);
    for (const k of this.perks) if (!k.got && Math.abs(k.z - p.z) < 7 && Math.hypot(k.x - p.x, k.y - p.y) < 9.5) { for (const q of this.perks) if (q.pair === k.pair) q.got = true; k.taken = true; this.take(k.kind); }
    if (this.race.bolts && p.z > this.Z.storm + 60 && p.z < this.Z.end - 150) this.stepBolt(dt); if (this.race.worm && p.z > this.Z.flats + 250 && p.z < this.Z.end - 350 && (this.wormT -= dt) < 0 && this.w.state === 'prowl') { this.wormT = this.race.worm * (0.8 + 0.4 * this.rand()); const s = 2.3; this.w.alert = 0; this.strike(p.x + p.vx * s + (this.rand() - 0.5) * 26, p.z + p.vz * s, 1.5, 'hunt'); }
  }
  take(kind) {
    const p = this.p; if (kind === 'rack') { p.shots = F.missiles; p.flares = F.flares; p.knocks++; } else this.on[kind] = PERKS[kind].last;
    if (kind === 'smoke') { for (const m of this.missiles) if (!m.own) { m.lost = true; m.t = 5; } for (const r of this.raiders) r.ring = null; } if (kind === 'rush') p.boost = 1; this.emit('perk', { kind }); this.score('perk');
  }
  // Lightning: a warning, then it takes the highest flyer. Stay low and it takes a raider instead.
  stepBolt(dt) {
    const p = this.p; if (!this.bolt) { if ((this.boltT -= dt) < 0) { this.bolt = { t: 1.7 }; this.emit('static'); } return; } if ((this.bolt.t -= dt) > 0) return; this.bolt = null; this.boltT = this.race.bolts * (0.8 + 0.5 * this.rand());
    const r = this.alive.filter(r => !r.ace).sort((a, b) => b.y - a.y)[0]; if (p.alt > F.boltSafe && !(r && r.y > p.y + 25)) { this.emit('bolt', { x: p.x, y: p.y, z: p.z }); if (p.roll <= 0) this.hurt(F.bolt, 'bolt'); }
    else if (r && r.y - this.c.height(r.x, r.z) > F.boltSafe) { this.emit('bolt', { x: r.x, y: r.y, z: r.z }); this.kill(r, 'bolt'); } else this.emit('bolt', { x: p.x + (this.rand() < 0.5 ? -1 : 1) * (45 + this.rand() * 40), z: p.z + 130 });
  }
  raceFoes(once) {
    const c = this.race, Z = this.Z; once('start', Z.chase, () => { this.topUp(c.foes.open, true); this.emit('ready'); }); if (Z.canyon < Z.flats) once('canyon', Z.canyon - 60, () => { this.topUp(c.foes.canyon); this.emit('zone', { zone: 'canyon' }); });
    if (Z.flats < Z.storm - 100) once('flats', Z.flats + 60, () => { this.topUp(c.foes.flats); this.emit('zone', { zone: 'flats' }); if (this.w.state === 'prowl') this.strike(this.p.x + (this.rand() < 0.5 ? -62 : 62), this.p.z + 190, 1.1, 'show'); }); once('storm', Z.storm, () => { this.topUp(c.foes.storm); this.emit('zone', { zone: 'storm' }); });
    if (c.ace) once('ace', c.ace, () => { this.topUp(this.alive.length + 1, true); const r = this.raiders[this.raiders.length - 1]; Object.assign(r, { ace: true, hp: 3, ox: 5, oy: 6, lag: 1.25 }); this.emit('ace'); });
  }
  report() { // what the results screen and the leaderboard get
    const p = this.p, r = { v: VERSION, mode: 'race', course: this.race.id, score: 0, time: Math.round(this.t * 100) / 100, finished: this.state === 'home', medal: 0, downed: this.stats.downed, hull: Math.max(0, Math.round(100 * p.hull / p.max)), metres: this.metres, style: this.style }; if (r.finished) { r.metres = this.race.length; r.hull = Math.max(1, r.hull); } r.score = total(r); r.medal = medal(r.course, r.finished, r.score); return r;
  }

  // ---------- the worm ----------
  resetWorm(x, z, dir) { const w = this.w; w.x = x; w.z = z; w.dir = dir; w.y = this.c.height(x, z) - 40; w.trail = []; for (let i = 0; i < 95; i++) w.trail.push({ x: x - Math.sin(dir) * i, y: w.y, z: z - Math.cos(dir) * i, dir }); }
  drop() { // a knocker calls the worm up just as the nearest raider passes over it
    const p = this.p; p.knocks--; let x = p.x, z = p.z + 8; const r = this.alive.filter(r => r.state === 'follow').sort((a, b) => b.z - a.z)[0]; const eta = r ? (z - r.z) / Math.max(20, r.vz) : 1.9;
    this.knockers.push({ x, z, y: p.y - 2, t: 0 }); this.emit('drop'); for (let i = 0; i < 8 && this.c.onRock(x, z); i++) z -= 6; if (this.c.onRock(x, z)) { this.emit('onrock'); return; } this.prey = r; this.strike(x, z, clamp(eta - RISE, 0.7, 2.4), 'knock');
  }
  strike(x, z, wind, why) { const w = this.w, g = this.c.height(x, z), dir = why === 'knock' ? Math.PI : (this.rand() < 0.5 ? 1 : -1) * 1.3; this.resetWorm(x - Math.sin(dir) * 12, z - Math.cos(dir) * 12, dir); w.y = g - 45; Object.assign(w, { sx: x, sz: z, wind, state: 'strike', t: 0, why, ground: g, landed: false }); for (const q of w.trail) q.y = w.y; this.emit('strike', { x, z, why }); }
  stepWorm(dt) {
    const w = this.w, p = this.p; w.t += dt; for (const k of this.knockers) { k.t += dt; k.y = Math.max(this.c.height(k.x, k.z) + 0.5, k.y - 60 * dt); } this.knockers = this.knockers.filter(k => k.t < 2.6);
    if (w.state === 'prowl') { // flying low over deep sand wakes it
      const deep = this.zone === 'flats' && this.phase === 'chase' && this.state === 'fly', near = deep && p.alt < 24 && !this.c.onRock(p.x, p.z); w.alert = clamp(w.alert + dt * (near ? F.wake * (1.4 - p.alt / 30) : -0.25));
      if (w.alert >= 1) { const s = 1.35 + RISE; w.alert = 0; this.strike(p.x + p.vx * s, p.z + p.vz * s, 1.25, 'hunt'); }
    } else if (w.state === 'strike') { let k = clamp(w.t / w.wind); const q = w.why === 'knock' && this.prey;
      if (q && q.state === 'follow') { // it listens for the raider that trails you and rises under it
        const eta = (w.sz - q.z) / Math.max(20, q.vz); k = clamp(1 - (eta - RISE) / 1.6, 0, w.t > 3 ? 1 : eta < RISE ? 1 : 0.98); w.sx += clamp(q.x + q.vx * RISE - w.sx, -16 * dt, 16 * dt); w.ground = this.c.height(w.sx, w.sz); } w.x = w.sx - Math.sin(w.dir) * 12 * (1 - k); w.z = w.sz - Math.cos(w.dir) * 12 * (1 - k); w.y = w.ground - 45 + 23 * k; if (k >= 1) { w.state = 'breach'; w.t = 0; w.near = 99; this.emit('breach', { x: w.sx, z: w.sz }); } }
    else if (w.state === 'breach') {
      const k = clamp(w.t / LEAP), f = 58 * k ** 1.4; w.x = w.sx + Math.sin(w.dir) * f; w.z = w.sz + Math.cos(w.dir) * f; w.y = w.ground - 22 + 4 * F.leap * k * (1 - k); w.mouth = k < 0.5 ? clamp(k * 9) : clamp((0.95 - k) * 3, 0.15, 1);
      const bite = (o, R) => { if (o.y < w.ground - 3) return false; for (let i = 0; i < 26; i += 5) { const q = i ? w.trail[i] : w; if (q && Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) < (i ? R - 3 : R)) return true; } return false; };
      if (k < 0.8) { for (const r of this.alive) if (bite(r, w.why === 'knock' && r === this.prey ? 20 : 13)) this.kill(r, 'worm'); if (this.state === 'fly') { const d = Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z); w.near = Math.min(w.near, d); if (w.why !== 'show' && p.safe <= 0 && bite(p, 8.5)) { p.vy = 20; p.pitch = 0.4; this.hurt(F.maul, 'worm'); } } }
      if (!w.landed && k > 0.85) { w.landed = true; this.emit('thud', { x: w.x, z: w.z }); }
      if (k >= 1) { w.state = 'prowl'; w.t = 0; w.mouth = 0; if (this.state === 'fly' && w.why === 'hunt' && w.near < 30) { this.emit('missed'); this.score('missed'); } this.resetWorm(w.x, w.z, w.dir); w.y -= 40; }
    }
    const h = w.trail[0], g = Math.hypot(w.x - h.x, w.y - h.y, w.z - h.z); if (g > 1) { w.trail.unshift({ x: w.x, y: w.y, z: w.z, dir: w.dir }); if (w.trail.length > 110) w.trail.pop(); }
  }
  result() { const p = this.p, home = this.state === 'home'; return { home, cargo: Math.round(p.cargo), cargo0: p.cargo0, hull: p.hull / p.max, z: p.z, far: clamp(p.z / this.Z.end), time: this.t, ...this.stats }; }
}
