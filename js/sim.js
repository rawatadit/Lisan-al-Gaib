// One run, as pure rules: player, worm, decoys. It draws nothing and reports through `events`,
// so it can be played by a person, a bot or a test.
import { T } from './config.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from, to, max) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -max, max); };

export class Run {
  constructor(world, up = {}, random = Math.random) {
    this.world = world; this.rand = random; this.up = up; this.t = 0; this.state = 'play'; this.events = []; this.decoys = [];
    this.cap = T.packBase + 60 * (up.pack || 0);
    this.stats = { dodged: 0, fooled: 0, greed: 1, nerve: 0 };
    this.p = { x: 0, z: 12, vx: 0, vz: 0, face: 0, noise: 0, lift: 0, leap: 0, phase: '', y: 0, vy: 0, land: 0, leapCd: 0, drilling: false, greed: 1, haul: 0, vein: null, rock: true, soft: false, speed: 0, decoys: 1 + (up.decoy || 0) };
    const a = random() * 6.28;
    this.w = { x: Math.cos(a) * 215, z: Math.sin(a) * 215, y: 0, dir: a + 2, depth: 7, state: 'prowl', t: 0, alert: 0, anger: 0, quiet: 0, heard: { x: 0, z: 0 }, orbit: a, mouth: 0, near: 99, sx: 0, sz: 0, speed: 0, trail: [] };
    this.w.y = world.height(this.w.x, this.w.z) - 7;
    for (let i = 0; i < 95; i++) this.w.trail.push({ x: this.w.x - Math.sin(this.w.dir) * i, y: this.w.y, z: this.w.z - Math.cos(this.w.dir) * i, dir: this.w.dir });
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  get dusk() { return clamp(this.t / T.duskAt, 0, 1.25); }
  get dark() { return this.t > T.duskAt; }
  get atHome() { return Math.hypot(this.p.x, this.p.z) < this.world.home.r * 0.85; }

  step(dt, inp) {
    this.t += dt;
    if (this.state === 'play') this.stepPlayer(dt, inp);
    this.stepDecoys(dt);
    this.stepWorm(dt);
  }

  stepPlayer(dt, inp) {
    const p = this.p, W = this.world, m = Math.min(1, Math.hypot(inp.mx, inp.mz));
    p.leapCd = Math.max(0, p.leapCd - dt);
    p.rock = W.onRock(p.x, p.z);
    p.vein = W.veins.find(v => v.amount > 0 && dist(v, p) < v.r) || null;
    const drilling = !!(inp.drill && p.vein && p.leap <= 0 && p.haul < this.cap);
    if (inp.drill && p.vein && p.haul >= this.cap && !p.fullSaid) { p.fullSaid = true; this.emit('full'); }
    if (inp.leap && p.leapCd <= 0 && p.leap <= 0) {
      p.leap = 1; p.phase = 'crouch'; p.crouch = T.leapCrouch; p.leapCd = T.leapCooldown;
      const a = m > 0.1 ? Math.atan2(inp.mx, inp.mz) : p.face; p.face = a;
      p.aim = a;
    }
    p.soft = inp.soft || (m > 0.05 && m < 0.55);
    if (p.leap > 0) {
      this.stepLeap(dt, inp, m);
    } else {
      const top = (p.soft ? T.softSpeed : T.runSpeed) * (1 - T.loadSlow * p.haul / this.cap) * (drilling ? 0 : 1) * (1 - 0.65 * p.land / T.landTime);
      const k = 1 - Math.exp(-dt * (p.land > 0 ? 6 : 11)), s = m > 0.05 ? 1 / Math.max(m, 0.001) : 0;
      p.vx += (inp.mx * s * top - p.vx) * k; p.vz += (inp.mz * s * top - p.vz) * k;
      if (m > 0.05 && !drilling) p.face = turn(p.face, Math.atan2(inp.mx, inp.mz), dt * 12);
    }
    p.land = Math.max(0, p.land - dt); p.x += p.vx * dt; p.z += p.vz * dt; p.speed = Math.hypot(p.vx, p.vz);
    for (const s of W.spires) { const d = dist(s, p), r = s.r * 0.95 + 0.5; if (d < r && d > 0) { p.x = s.x + (p.x - s.x) / d * r; p.z = s.z + (p.z - s.z) / d * r; } }
    const edge = Math.hypot(p.x, p.z); if (edge > T.worldRadius) { p.x *= T.worldRadius / edge; p.z *= T.worldRadius / edge; if (!this.edgeSaid) { this.edgeSaid = true; this.emit('edge'); } }

    if (drilling) {
      p.greed = Math.min(T.greedMax, p.greed + dt * (T.greedMax - 1) / T.greedTime);
      const got = Math.min(p.vein.amount, this.cap - p.haul, T.drillRate * p.greed * (1 + 0.25 * (this.up.drill || 0)) * dt);
      p.vein.amount -= got; p.haul += got; this.stats.greed = Math.max(this.stats.greed, p.greed);
      if (p.vein.amount <= 0.01) { p.vein.amount = 0; this.emit('dry'); }
    } else p.greed = 1;
    p.drilling = drilling;

    let n = 0;
    if (!p.rock) n = drilling ? T.drillNoise : p.phase === 'air' ? 0 : p.leap > 0 || p.land > 0 ? T.leapNoise : p.speed > 4 ? T.runNoise * (1 - 0.18 * (this.up.soles || 0)) : p.speed > 0.4 ? T.softNoise : 0;
    p.noise += (n - p.noise) * (1 - Math.exp(-dt * 9));

    if (inp.knock && p.decoys > 0) {
      p.decoys--; const x = p.x + Math.sin(p.face) * 17, z = p.z + Math.cos(p.face) * 17;
      this.decoys.push({ x, z, fx: p.x, fz: p.z, fly: 0.7, left: T.decoyTime, beat: 0 }); this.emit('throw');
    }
    if (inp.bank && this.atHome && p.haul > 0) { this.state = 'home'; this.emit('home'); }
  }

  // Crouch, push off, fly under gravity, land. Height is absolute, so leaping off a dune carries further.
  stepLeap(dt, inp, m) {
    const p = this.p, W = this.world, g = W.height(p.x, p.z);
    if (p.phase === 'crouch') {
      const k = Math.exp(-dt * 7); p.vx *= k; p.vz *= k; if ((p.crouch -= dt) > 0) return;
      const s = Math.sin(p.aim), c = Math.cos(p.aim), slope = (W.height(p.x + s, p.z + c) - g);
      p.phase = 'air'; p.vx = s * T.leapSpeed; p.vz = c * T.leapSpeed; p.vy = T.leapUp + clamp(slope, 0, 0.6) * T.leapSpeed * 0.8; p.y = g; p.lift = 0; this.emit('leap'); return;
    }
    if (m > 0.1) { p.vx += inp.mx / m * T.leapSteer * dt; p.vz += inp.mz / m * T.leapSteer * dt; const v = Math.hypot(p.vx, p.vz); if (v > T.leapSpeed) { p.vx *= T.leapSpeed / v; p.vz *= T.leapSpeed / v; } }
    p.vy -= (inp.leapHold && p.vy > 0 ? T.leapHoldGravity : T.gravity) * dt; p.y += p.vy * dt; p.lift = p.y - g;
    if (p.lift <= 0 && p.vy < 0) { p.lift = 0; p.leap = 0; p.phase = ''; p.land = T.landTime; p.vx *= 0.7; p.vz *= 0.7; this.emit('land', { impact: clamp(-p.vy / 14, 0.4, 1.3) }); } else p.lift = Math.max(0, p.lift);
  }

  stepDecoys(dt) {
    for (const d of this.decoys) {
      if (d.fly > 0) { d.fly -= dt; continue; }
      d.left -= dt; d.beat -= dt; if (d.beat <= 0) { d.beat = 0.55; this.emit('knock', d); }
    }
    this.decoys = this.decoys.filter(d => d.left > 0);
  }

  hear(dt) {
    const w = this.w, p = this.p, sense = this.dark ? 1.5 : 1;
    const loud = (o, n) => n * sense / (1 + (dist(o, w) / T.hearRange) ** 2);
    let best = this.state === 'play' ? loud(p, p.noise) : 0, src = p;
    for (const d of this.decoys) if (d.fly <= 0 && !this.world.onRock(d.x, d.z)) { const l = loud(d, T.decoyNoise) * 1.7; if (l > best) { best = l; src = d; } }
    w.hearing = best;
    if (best > T.hearFloor) {
      w.alert = Math.min(1, w.alert + best * T.alertGain * dt); w.quiet = 0;
      const k = 1 - Math.exp(-dt * (2 + best * 8)); w.heard.x += (src.x - w.heard.x) * k; w.heard.z += (src.z - w.heard.z) * k;
    } else { w.quiet += dt; w.alert = Math.max(0, w.alert - T.alertDecay * dt); }
  }

  set(state) { this.w.state = state; this.w.t = 0; this.emit(state); }

  stepWorm(dt) {
    const w = this.w, W = this.world; w.t += dt; this.hear(dt);
    if (this.t > 120) w.anger = Math.min(1, w.anger + dt * 0.004);
    let tx = w.x + Math.sin(w.dir) * 50, tz = w.z + Math.cos(w.dir) * 50, sp = T.wormProwl, depth = 6, mouth = 0;
    const blocked = () => W.rocks.find(r => dist(r, w.heard) < r.r + 1);
    if (w.state === 'prowl') {
      w.orbit += dt * 0.07; tx = this.p.x + Math.cos(w.orbit) * 105; tz = this.p.z + Math.sin(w.orbit) * 105; sp += 2 * w.anger;
      if (w.alert > T.huntAt) this.set('hunt');
    } else if (w.state === 'hunt') {
      tx = w.heard.x; tz = w.heard.z; sp = T.wormHunt + T.wormAnger * w.anger + (this.dark ? 2 : 0); depth = 1.6;
      const d = dist(w, w.heard), rock = blocked();
      if (rock && d < rock.r + 18) { w.rock = rock; this.set('circle'); }
      else if (d < 17) this.startStrike();
      else if (w.quiet > 10 && w.alert < 0.1) this.set('prowl');
    } else if (w.state === 'circle') {
      const r = w.rock, a = Math.atan2(w.z - r.z, w.x - r.x) + 0.5; sp = 11; depth = 2.2;
      tx = r.x + Math.cos(a) * (r.r + 15); tz = r.z + Math.sin(a) * (r.r + 15);
      if (w.quiet < 0.1 && !blocked()) this.set('hunt');
      else if (w.quiet > 5) { w.alert = 0; this.set('leave'); }
    } else if (w.state === 'leave') {
      sp = 13; depth = 5; if (w.t > 4.5) this.set(w.alert > T.huntAt ? 'hunt' : 'prowl');
    }

    if (w.state === 'strike') this.windup(dt);
    else if (w.state === 'breach') this.breach();
    else {
      w.dir = turn(w.dir, Math.atan2(tx - w.x, tz - w.z), dt * (w.state === 'hunt' ? 1.7 : 1.1));
      w.speed += (sp - w.speed) * Math.min(1, dt * 2);
      w.x += Math.sin(w.dir) * w.speed * dt; w.z += Math.cos(w.dir) * w.speed * dt;
      for (const r of W.rocks) { const d = dist(r, w), m = r.r + 7; if (d < m && d > 0) { const a = Math.atan2(w.x - r.x, w.z - r.z); w.x = r.x + Math.sin(a) * m; w.z = r.z + Math.cos(a) * m; const s = Math.sin(w.dir - a) >= 0 ? 1 : -1; w.dir = turn(w.dir, a + s * 1.4, dt * 5); } }
      w.depth += (depth - w.depth) * Math.min(1, dt * 1.6);
      const y = W.height(w.x, w.z) - w.depth; w.y += (y - w.y) * Math.min(1, dt * 5);
    }
    w.mouth += (mouth - w.mouth) * (w.state === 'breach' ? 0 : Math.min(1, dt * 3));
    const h = w.trail[0], g = Math.hypot(w.x - h.x, w.y - h.y, w.z - h.z);
    if (g > 1) { w.trail.unshift({ x: w.x, y: w.y, z: w.z, dir: w.dir }); if (w.trail.length > 110) w.trail.pop(); }
  }

  startStrike(x = this.w.heard.x, z = this.w.heard.z) {
    const w = this.w; w.sx = x; w.sz = z; w.from = { x: w.x, y: w.y, z: w.z }; w.near = 99;
    w.wind = T.windup - 0.3 * w.anger; w.locked = false; this.set('strike');
  }
  windup() {
    const w = this.w, W = this.world, k = clamp(w.t / w.wind), left = w.wind - w.t;
    if (left > T.lock && w.quiet < 0.1 && !W.onRock(w.heard.x, w.heard.z) && dist(w.heard, w.from) < 34) { w.sx = w.heard.x; w.sz = w.heard.z; }
    else if (!w.locked) {
      w.locked = true; w.dir = Math.atan2(w.sx - w.from.x, w.sz - w.from.z);
      for (let i = 0; i < 12; i++) { // choose a leap that lands in sand
        const a = w.dir + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3, x = w.sx + Math.sin(a) * 37, z = w.sz + Math.cos(a) * 37;
        if (W.rocks.every(r => Math.hypot(r.x - x, r.z - z) > r.r + 8)) { w.dir = a; break; }
      }
      this.emit('lock');
    }
    const e = k * k * (3 - 2 * k), g = W.height(w.sx, w.sz);
    w.x = w.from.x + (w.sx - w.from.x) * e; w.z = w.from.z + (w.sz - w.from.z) * e; w.y = w.from.y + (g - 20 - w.from.y) * Math.sin(k * Math.PI / 2);
    if (k >= 1) { w.ground = g; this.set('breach'); }
  }
  breach() {
    const w = this.w, W = this.world, p = this.p, k = clamp(w.t / T.breachTime), f = 42 * k ** 1.5;
    w.x = w.sx + Math.sin(w.dir) * f; w.z = w.sz + Math.cos(w.dir) * f; w.y = w.ground - 20 + 4 * 45 * k * (1 - k);
    w.mouth = k < 0.5 ? clamp(k * 9) : clamp((0.95 - k) * 3, 0.15, 1);
    const over = w.y - W.height(w.x, w.z);
    if (over > -5 && over < 6) {
      const d = dist(w, p); if (this.state === 'play') w.near = Math.min(w.near, d);
      if (this.state === 'play' && d < T.biteRadius && !p.rock) { this.state = 'dead'; this.emit('eaten'); }
      this.decoys = this.decoys.filter(o => { if (o.fly > 0 || dist(o, w) > 10) return true; this.stats.fooled++; this.emit('fooled'); return false; });
    }
    if (!w.landed && k > 0.8) { w.landed = true; this.emit('crash', { x: w.sx + Math.sin(w.dir) * 36, z: w.sz + Math.cos(w.dir) * 36 }); }
    if (k >= 1) {
      w.landed = false; w.alert = 0.12; w.anger = Math.min(1, w.anger + 0.14); w.speed = 13; w.depth = 18;
      if (this.state === 'play' && w.near < T.closeCall) {
        this.stats.dodged++; const b = Math.min(T.nerveBonus, this.cap - this.p.haul); this.p.haul += b; this.stats.nerve += b; this.emit('dodged', { bonus: Math.round(b) });
      }
      this.set('leave');
    }
  }
  result() {
    const home = this.state === 'home', haul = Math.floor(this.p.haul);
    return { home, haul, kept: home ? haul : Math.floor(haul * T.keepOnDeath), ...this.stats, time: this.t };
  }
}
