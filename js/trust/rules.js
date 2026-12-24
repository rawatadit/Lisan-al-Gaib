// Joren's debts, as pure rules: carry water, bring a stranded crew in, wreck a harvester. Built on the desert run in sim.js.
// It draws nothing and reports through `events`, so bots can play it.
import { Run } from '../sim.js';
import { T } from '../config.js';
import { AT, POSTS, HORN, local } from './place.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const J = {
  water: 40, gift: 8, slosh: 0.27, calm: 0.42, sloshLeap: 0.34, brim: 0.6, spill: 2.6, dry: 0.12, scare: 4, least: 6, heavy: 2.3,
  crewRun: 7.3, crewHurt: 5.6, crewSoft: 3.05, crewCatch: 3.85, gap: 2.3, react: 0.42, dive: 7.9, crewBite: 7.4, trip: [8, 14], tripNoise: 1, tripTime: 0.9,
  hush: 34, muffle: 0.1, cut: 3.6, cutNoise: 0.12, light: 7.2, patrol: 8, chase: 8.3, notice: 0.62, look: 4.5, alarm: 5, shot: 1.3, miss: 0.6, eave: 2.4, hp: 3, roar: 2.4,
};
export const TASKS = ['water', 'crew', 'harvester'];
const NAMES = ['Dov', 'Imre', 'Kest'];

export class Debt extends Run {
  constructor(world, task, up = {}, random = Math.random) {
    super(world, up, random); this.task = task; this.spots = []; this.hold = 0; this.spot = null; this.goal = null; this.crew = []; this.lights = []; this.solids = []; this.tally = {}; const p = this.p;
    if (task === 'water') {
      this.cap = J.water; p.decoys = 1 + (up.decoy || 0); this.put(AT.well.x - 5, AT.well.z + 0.6, 1.6); this.placeWorm(-2.4, 110); this.slosh = 0; this.filled = false; this.gave = false; this.sky = [0.18, 0.62, 150];
      this.spots = [{ id: 'fill', ...AT.well, r: 3.4, time: 1.8, say: 'fill the skins' }, { id: 'give', ...AT.elder, r: 3, time: 1.1, say: `give her ${J.gift} measures`, off: true }, { id: 'pour', ...AT.basin, r: 3.6, time: 1.6, say: 'pour the water', off: true }]; this.goal = AT.well;
    } else if (task === 'crew') {
      p.decoys = 3 + (up.decoy || 0); this.put(AT.camp.x - 5, AT.camp.z + 5, -0.7); this.placeWorm(2.4, 120); this.sky = [1.12, 1.25, 90]; this.found = false; this.saved = 0; this.goal = AT.wreck;
      this.crew = NAMES.map((name, i) => ({ name, i, ...local(AT.wreck, [2.8, -0.6, 1.2][i], [5.4, 6.2, 7.2][i]), face: 2.2 + i * 0.5, speed: 0, noise: 0, state: 'wait', hurt: i === 2, trail: [], trip: 6 + random() * 4, down: 0, fear: 0, rock: false }));
      this.spots = [{ id: 'find', ...AT.wreck, r: 10, time: 0.01, say: 'speak to them' }]; this.solids = [{ ...AT.wreck, w: 3.4, l: 4.6 }];
    } else {
      p.decoys = 2 + (up.decoy || 0); this.put(AT.post.x + 3.5, AT.post.z - 5.5, Math.PI + 0.12); this.placeWorm(0.4, 170); this.sky = [0.45, 0.72, 160]; this.cut = 0; this.hp = J.hp; this.seen = 0; this.alarm = 0; this.shotT = 1; this.warned = false; this.hits = 0;
      this.spots = POSTS.map((o, i) => ({ id: 'cut', n: i, ...o, r: 2.6, time: J.cut, say: 'cut the hush post', noise: J.cutNoise })).concat({ id: 'horn', ...HORN, r: 2.8, time: 1.3, say: 'sound the horn and warn the crew', off: true });
      this.solids = [{ ...AT.harvester, w: 7.2, l: 12.2 }]; this.lights = [0, 1, 2].map(i => ({ i, a: i * 2.09 + random() * 2, vx: 0, vz: 0 })); this.lights.forEach(l => { this.beat(l, 0); l.x = l.cx = l.tx; l.z = l.cz = l.tz; }); this.hands = []; this.goal = POSTS[0];
    }
  }
  put(x, z, face) { Object.assign(this.p, { x, z, face }); }
  placeWorm(a, d) { const w = this.w, p = this.p; w.x = p.x + Math.cos(a) * d; w.z = p.z + Math.sin(a) * d; w.orbit = a; w.y = this.world.height(w.x, w.z) - 7; w.trail = Array.from({ length: 95 }, (_, i) => ({ x: w.x - Math.sin(w.dir) * i, y: w.y, z: w.z - Math.cos(w.dir) * i, dir: w.dir })); }
  get dusk() { const [a, b, s] = this.sky || [0.3, 0.3, 1]; return a + (b - a) * clamp(this.t / s); }
  get dark() { return this.task === 'crew'; }
  get atHome() { return false; }
  over(state, how) { if (this.state !== 'play') return; this.state = state; this.how = how; this.emit(state, { how }); }

  step(dt, inp) {
    const p = this.p, was = p.haul; super.step(dt, { ...inp, drill: false, bank: false }); p.haul = Math.min(was, p.haul); // no spice bonus for close calls here
    if (this.state !== 'play') { if (this.lights.length) { this.stepHands(dt); this.stepLights(dt); } return; }
    for (const s of this.solids) this.block(p, s, 0.5);
    this.stepSpot(dt, inp); if (this.state === 'play') this[this.task + 'Task'](dt);
  }
  block(o, s, r) { // keep out of a box
    const sn = Math.sin(s.face), c = Math.cos(s.face), dx = o.x - s.x, dz = o.z - s.z, x = dx * c - dz * sn, z = dx * sn + dz * c, w = s.w + r, l = s.l + r; if (this.wrecked || Math.abs(x) > w || Math.abs(z) > l) return;
    const q = w - Math.abs(x) < l - Math.abs(z) ? local(s, Math.sign(x || 1) * w, z) : local(s, x, Math.sign(z || 1) * l); o.x = q.x; o.z = q.z;
  }

  // Hold the use key near a spot.
  stepSpot(dt, inp) {
    const p = this.p, s = p.leap > 0 ? null : this.spots.find(s => !s.off && !s.done && dist(s, p) < s.r) || null; if (s !== this.spot) { this.spot = s; this.hold = 0; } this.busy = false; this.tapped = !!inp.use && !this.wasUse && !s; this.wasUse = !!inp.use;
    if (s && s.id === 'find') { s.done = true; this.spot = null; this.used(s); return; }
    if (inp.use && s && !this.spent) { this.busy = true; this.hold += dt / s.time; const k = Math.exp(-dt * 14); p.vx *= k; p.vz *= k; if (s.noise) p.noise = Math.max(p.noise, s.noise); if (this.hold >= 1) { s.done = this.spent = true; this.hold = 0; this.spot = null; this.used(s); } }
    else { this.hold = Math.max(0, this.hold - dt * 1.5); if (!inp.use) this.spent = false; }
  }
  used(s) {
    const p = this.p, on = id => this.spots.filter(q => q.id === id).forEach(q => q.off = false); this.emit('used', { id: s.id, n: s.n });
    if (s.id === 'fill') { p.haul = J.water; this.filled = true; on('pour'); on('give'); this.goal = AT.basin; }
    if (s.id === 'give') { p.haul = Math.max(0, p.haul - J.gift); this.gave = true; }
    if (s.id === 'pour') { this.tally = { water: Math.floor(p.haul), gave: this.gave }; this.over('won'); }
    if (s.id === 'find') { this.found = true; this.goal = AT.camp; this.follow(true); }
    if (s.id === 'cut') { this.cut++; this.emit('cut', { n: s.n, left: 4 - this.cut }); if (this.cut === 1) on('horn'); this.lights.sort((a, b) => dist(a, s) - dist(b, s))[0].look = { t: J.look, x: s.x, z: s.z }; if (this.cut === 4) this.roar(); }
    if (s.id === 'horn') { this.warned = true; this.raise(); this.hands = Array.from({ length: 6 }, (_, i) => ({ ...local(AT.harvester, i % 2 ? 8.5 : -8.5, -6 + i * 1.6), wait: 0.4 + i * 0.35, speed: 0, face: 0, gone: false })); }
  }

  // ---------- 1. water: it slops when you hurry, and dries in the sun ----------
  waterTask(dt) {
    const p = this.p, w = this.w; if (!this.filled) return; const air = p.phase === 'air', up = air && !this.wasAir, run = p.speed > 4.4 && p.leap <= 0; this.wasAir = air;
    this.slosh = clamp(this.slosh + dt * (run ? J.slosh : p.leap > 0 ? 0 : -J.calm) + (up ? J.sloshLeap : 0)); const lose = Math.max(0, this.slosh - J.brim) / (1 - J.brim) * J.spill; this.spilling = lose > 0.05; p.haul = Math.max(0, p.haul - (lose + J.dry) * dt);
    if (w.state === 'breach' && !this.scared && w.near < 13) { this.scared = true; p.haul = Math.max(0, p.haul - J.scare); this.emit('splash'); } if (w.state !== 'breach') this.scared = false;
    if (p.haul < J.least) this.over('lost', 'dry');
  }

  // ---------- 2. crew: they walk in your footsteps, as loudly as you do ----------
  follow(v) { this.leading = v; for (const c of this.crew) if (c.state === 'wait' || c.state === 'follow') { c.state = v ? 'follow' : 'wait'; c.trail = v ? [{ x: this.p.x, z: this.p.z }] : []; } this.emit(v ? 'follow' : 'stay'); }
  crewStep(c, dt) {
    const p = this.p, w = this.w, W = this.world; c.rock = W.onRock(c.x, c.z); c.noise = 0; if (c.state === 'dead') { c.speed = 0; return; } let sp = 0, tx = c.x, tz = c.z;
    const danger = (w.state === 'strike' || (w.state === 'breach' && w.t < 1.1)) && !c.rock && Math.hypot(w.sx - c.x, w.sz - c.z) < 12.5;
    if (c.state === 'safe') { const s = local({ ...AT.camp, face: c.i * 2.1 }, 0, 2.4); if (dist(s, c) > 0.4) { tx = s.x; tz = s.z; sp = 2.4; } }
    else if (danger) { c.fear += dt; if (c.fear > J.react * (c.hurt ? 1.25 : 1)) { const a = Math.atan2(c.x - w.sx, c.z - w.sz) + 0.2 * (c.i - 1); tx = c.x + Math.sin(a) * 9; tz = c.z + Math.cos(a) * 9; sp = J.dive * (c.hurt ? 0.86 : 1); c.down = 0; c.scat = true; } }
    else {
      c.fear = 0; if (c.scat) { c.scat = false; c.trail = this.leading ? [{ x: p.x, z: p.z }] : []; }
      if (c.down > 0) { c.down -= dt; c.noise = c.rock ? 0 : J.tripNoise; }
      else if (c.state === 'follow') {
        const h = c.trail; let left = 0, a = c; for (const q of h) { left += dist(a, q); a = q; } left += dist(a, p); const want = J.gap * (c.i + 1);
        if (left > want && h.length) { const soft = p.soft || (p.speed < 4 && left < want + 7), top = soft ? (left > want + 3 ? J.crewCatch : J.crewSoft) : c.hurt ? J.crewHurt : J.crewRun; sp = top * clamp((left - want) / 1.2, 0.25); while (h.length > 1 && dist(c, h[0]) < 0.7) h.shift(); tx = h[0].x; tz = h[0].z; if (h.length === 1 && dist(c, h[0]) < 0.4) sp = 0; }
        if (sp > 0.5 && !c.rock && (c.trip -= dt * (c.hurt ? 1 : 0.32)) < 0) { c.trip = J.trip[0] + this.rand() * (J.trip[1] - J.trip[0]); c.down = J.tripTime; sp = 0; this.emit('trip', { c }); }
      }
    }
    const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz); c.speed += (sp - c.speed) * Math.min(1, dt * 9); if (d > 0.05 && c.speed > 0.05) { const f = Math.atan2(dx, dz), m = Math.min(d, c.speed * dt); c.face += Math.atan2(Math.sin(f - c.face), Math.cos(f - c.face)) * Math.min(1, dt * 9); c.x += dx / d * m; c.z += dz / d * m; }
    for (const s of W.spires) { const e = dist(s, c), r = s.r * 0.95 + 0.4; if (e < r && e > 0) { c.x = s.x + (c.x - s.x) / e * r; c.z = s.z + (c.z - s.z) / e * r; } } for (const s of this.solids) this.block(c, s, 0.4);
    if (!c.rock && !c.noise) c.noise = c.speed > 4 ? 0.34 : c.speed > 0.4 ? 0.04 : 0;
    if (w.state === 'breach' && !c.rock) { const o = w.y - W.height(w.x, w.z); if (o > -5 && o < 6 && dist(w, c) < J.crewBite) { c.state = 'dead'; this.emit('taken', { c }); return; } }
    if (c.state !== 'safe' && this.found && dist(c, AT.camp) < 10 && c.rock) { c.state = 'safe'; this.saved++; this.emit('safe', { c }); }
  }
  crewTask(dt) {
    const p = this.p, l = this.crumb; if (this.found && this.tapped) this.follow(!this.leading);
    if (!l || dist(l, p) > 0.9) { this.crumb = { x: p.x, z: p.z }; for (const c of this.crew) if (c.state === 'follow') c.trail.push(this.crumb); }
    for (const c of this.crew) this.crewStep(c, dt); const live = this.crew.filter(c => c.state !== 'dead');
    if (!live.length) this.over('lost', 'crew'); else if (live.every(c => c.state === 'safe')) { this.tally = { crew: this.saved }; this.over('won'); }
  }

  // ---------- 3. harvester: cut the posts that hide it, stay out of the light, let the worm do the rest ----------
  beat(l, dt) { l.a += dt * J.patrol * (1 + 0.15 * this.cut) / 21 * (l.i === 1 ? -1 : 1); const r = 23 + 9 * Math.sin(l.a * 1.7 + l.i * 2.1), q = local(AT.harvester, Math.cos(l.a) * r, Math.sin(l.a) * r); l.tx = q.x; l.tz = q.z; }
  stepLights(dt) { // x, z: where the beam lands. cx, cz: the raider craft carrying it, a little behind
    const p = this.p, chase = this.alarm > 0 && this.state === 'play'; for (const l of this.lights) {
      if (this.wrecked) { l.off = true; l.tx = l.x + 300; l.tz = l.z - 200; } else if (chase) { l.tx = p.x + [0, 4, -4][l.i] + p.vx * 0.3 * l.i; l.tz = p.z + [0, 3, -3][l.i] + p.vz * 0.3 * l.i; } else if (l.look && (l.look.t -= dt) > -1.5) { if (l.look.t < J.look - 0.5) { l.tx = l.look.x; l.tz = l.look.z; } } else this.beat(l, dt);
      const dx = l.tx - l.x, dz = l.tz - l.z, d = Math.hypot(dx, dz), v = this.wrecked ? 26 : chase ? J.chase : 10, m = Math.min(d, v * dt), k = Math.min(1, dt * 1.5); if (d > 0.01) { l.x += dx / d * m; l.z += dz / d * m; l.vx = dx / d * m / dt; l.vz = dz / d * m / dt; }
      l.on = !l.off && !this.hid && dist(l, p) < J.light; l.cx += (l.x - l.vx * 0.9 - l.cx) * k; l.cz += (l.z - l.vz * 0.9 - l.cz) * k;
    }
  }
  // Under the hull's overhang the beams cannot reach you.
  under(o) { const H = AT.harvester, s = Math.sin(H.face), c = Math.cos(H.face), dx = o.x - H.x, dz = o.z - H.z; return !this.wrecked && Math.abs(dx * c - dz * s) < 7.2 + J.eave && Math.abs(dx * s + dz * c) < 12.2 + J.eave; }
  raise() { if (!(this.alarm > 0)) { this.emit('alarm'); this.shotT = 0.9; } this.alarm = J.alarm; this.seen = 1; }
  roar() { const w = this.w, H = AT.harvester; this.loud = true; this.emit('roar'); if (dist(w, H) > 135) { const a = Math.atan2(w.x - H.x, w.z - H.z); w.x = H.x + Math.sin(a) * 125; w.z = H.z + Math.cos(a) * 125; w.dir = a + Math.PI; w.trail.forEach((q, i) => Object.assign(q, { x: w.x + Math.sin(a) * i, z: w.z + Math.cos(a) * i, dir: w.dir })); } }
  stepHands(dt) { for (const h of this.hands) { if (h.gone || (h.wait -= dt) > 0) continue; const dx = -1 - h.x, dz = -232 - h.z, d = Math.hypot(dx, dz); if (d < 7) { h.gone = true; h.speed = 0; continue; } h.face = Math.atan2(dx, dz); h.speed = 6.6; h.x += dx / d * 6.6 * dt; h.z += dz / d * 6.6 * dt; this.block(h, this.solids[0], 0.6); } }
  harvesterTask(dt) {
    const p = this.p, w = this.w, H = AT.harvester; this.hid = this.under(p); this.stepLights(dt); this.stepHands(dt); const lit = !this.loud && this.lights.some(l => l.on); if (this.loud) this.alarm = 0; // they have a worm to worry about now
   
    this.seen = clamp(this.seen + dt * (lit ? 1 / (J.notice * (p.soft ? 1.7 : 1)) : -0.55)); if (lit && this.seen >= 1) this.raise(); if (this.alarm > 0 && !lit && (this.alarm -= dt) <= 0) this.emit('lostyou');
    this.shotT -= dt; if (this.alarm > 0 && lit && this.shotT <= 0 && p.phase !== 'air') { this.shotT = J.shot; if (p.speed > 6 && this.rand() < J.miss) this.emit('miss'); else { this.hp--; this.hits++; this.emit('shot'); if (this.hp <= 0) return this.over('lost', 'shot'); } }
    this.goal = this.loud ? AT.post : this.spots.filter(s => s.id === 'cut' && !s.done).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (w.state === 'breach' && Math.hypot(w.sx - H.x, w.sz - H.z) < 15) { this.wrecked = true; if (dist(p, H) < 15 && !p.rock) { this.how = 'worm'; this.state = 'dead'; this.emit('eaten'); return; } this.tally = { warned: this.warned, clean: !this.hits }; this.over('won'); }
  }

  hear(dt) { // like sim.js, with more things to hear
    const w = this.w, p = this.p, sense = this.dark ? 1.5 : 1, H = AT.harvester, mute = o => this.task === 'harvester' && dist(o, H) < J.hush ? J.muffle + (1 - J.muffle) * (this.cut / 4) ** 1.5 : 1, loud = (o, n) => n * sense * mute(o) / (1 + (dist(o, w) / T.hearRange) ** 2);
    let best = this.state === 'play' ? loud(p, p.noise) * (this.filled && p.noise > 0.1 ? J.heavy : 1) : 0, src = p; const hark = (o, l) => { if (l > best) { best = l; src = o; } };
    for (const d of this.decoys) if (d.fly <= 0 && !this.world.onRock(d.x, d.z)) hark(d, loud(d, T.decoyNoise) * 1.7);
    for (const c of this.crew || []) if (c.noise) hark(c, loud(c, c.noise)); if (this.loud && !this.wrecked) hark(H, loud(H, J.roar) + 0.4);
    w.hearing = best; if (best > T.hearFloor) { w.alert = Math.min(1, w.alert + best * T.alertGain * dt); w.quiet = 0; const k = 1 - Math.exp(-dt * (2 + best * 8)); w.heard.x += (src.x - w.heard.x) * k; w.heard.z += (src.z - w.heard.z) * k; } else { w.quiet += dt; w.alert = Math.max(0, w.alert - T.alertDecay * dt); }
  }
}

// How the clan counts it: 12 in all.
export function count(t) {
  const n = { water: 0, gave: 0, crew: 0, wreck: 0, warned: 0, clean: 0 };
  if (t.water) { n.water = t.water.water >= 28 ? 3 : t.water.water >= 18 ? 2 : 1; n.gave = +!!t.water.gave; }
  if (t.crew) n.crew = t.crew.crew + (t.crew.crew === 3); if (t.harvester) { n.wreck = 2; n.warned = +t.harvester.warned; n.clean = +t.harvester.clean; }
  return { ...n, total: Object.values(n).reduce((a, b) => a + b, 0) };
}
