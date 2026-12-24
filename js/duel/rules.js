// The duel as pure rules: two fighters, the noise they make, and the worm that hears it.
// It draws nothing and reports through `events`, so a person, a bot or a test can play it.
export const D = {
  radius: 11, runSpeed: 5.2, guardSpeed: 2, backSpeed: 0.72, hp: 100, foeHp: 215, foeHurt: 0.54,
  parry: 0.2, blockKeep: 0.25, guardMax: 60, guardBack: 14, parryStun: 1.05,
  dodgeTime: 0.42, dodgeSpeed: 8.6, dodgeSafe: 0.27, buffer: 0.22,
  noiseStep: 0.022, noiseDodge: 0.055, noiseMiss: 0.07, noiseHit: 0.045, noiseLand: 0.16, noiseDecay: 0.02, drumNoise: 0.14,
  strikeTime: 2.5, strikeLock: 1.05, strikeRadius: 4.6, breachTime: 4.2, wormHurt: 30, fuse: 3,
  quietCost: 35, veilCost: 30, veilReach: 3.6, blind: 2.4, lost: 0.75, vaultReach: 2.6, dropReach: 6.5,
};
// wind: warning before the blow. rest: open to a counter after it. step: how far it carries you.
export const MOVES = {
  cut1: { wind: 0.15, hit: 0.08, rest: 0.2, reach: 2.25, dmg: 6, push: 0.7, step: 0.6, next: 'cut2' },
  cut2: { wind: 0.14, hit: 0.08, rest: 0.22, reach: 2.25, dmg: 6, push: 0.7, step: 0.6, next: 'cut3' },
  cut3: { wind: 0.22, hit: 0.09, rest: 0.4, reach: 2.4, dmg: 11, push: 2.4, step: 1 },
  thrust: { wind: 0.4, hit: 0.1, rest: 0.42, reach: 2.6, dmg: 16, push: 2.6, step: 1.8, breaks: true },
  drop: { air: true, wind: 0.62, hit: 0.08, rest: 0.4, reach: 2.6, dmg: 22, push: 3, breaks: true },
  jab: { wind: 0.36, hit: 0.08, rest: 0.3, reach: 2.35, dmg: 8, push: 0.8, step: 0.8, next: 'back' },
  back: { wind: 0.3, hit: 0.08, rest: 0.5, reach: 2.4, dmg: 9, push: 1.6, step: 0.9 },
  lunge: { wind: 0.62, hit: 0.12, rest: 0.72, reach: 2.7, dmg: 17, push: 3, step: 3.2, breaks: true },
  hands: { wind: 0.74, hit: 0.09, rest: 0.6, reach: 2.5, dmg: 15, push: 2, step: 1.3, swap: 0.4 },
  turn: { wind: 0.16, hit: 0.08, rest: 0.35, reach: 2.4, dmg: 10, push: 2.2, step: 0.3 },
  breaker: { air: true, wind: 0.95, hit: 0.1, rest: 1.05, reach: 3.1, dmg: 24, push: 4, breaks: true, loud: 0.26 },
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), turn = (a, b, m) => a + clamp(wrap(b - a), -m, m);

export class Duel {
  // ground: { height(x, z), ledges: [{ x, z, r }] }
  constructor(ground, random = Math.random, ease = 1) {
    this.g = ground; this.rand = random; this.ease = ease; this.t = 0; this.state = 'fight'; this.events = []; this.noise = 0; this.stats = { parries: 0, strikes: 0, hits: 0 };
    const f = (who, x, face, hp) => ({ who, x, z: 0, y: 0, face, hp, max: hp, focus: 0, guard: D.guardMax, act: 'free', t: 0, move: null, done: false, len: 0, vx: 0, vz: 0, px: 0, pz: 0, blind: 0, lost: 0, since: 9, buf: null, bufT: 0, ledge: null, speed: 0, learn: 0, stepD: 0, combo: 0 });
    this.you = f('you', -3.2, Math.PI / 2, D.hp); this.foe = f('foe', 3.2, -Math.PI / 2, D.foeHp); this.you.focus = 30;
    this.knockers = 1; this.knocker = null; this.worm = { state: 'under', t: 0, x: 0, z: 0, wind: D.strikeTime, target: null, locked: false };
    this.ai = { think: 1.2, circle: 1, circleT: 0, drum: 14, breaker: 9, want: 'close', angry: 0, fear: 0 };
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  other(f) { return f === this.you ? this.foe : this.you; }
  onLedge(p) { return this.g.ledges.find(l => dist(l, p) < l.r) || null; }
  loud(k, f) { if (f.ledge) return; if (this.worm.state === 'under' && !this.knocker) { this.noise = clamp(this.noise + k); this.worm.target = f; } this.emit('noise', { k, f }); }
  set(f, act, len = 0, move = null) { f.act = act; f.t = 0; f.len = len; f.move = move; f.done = false; }

  step(dt, input) {
    this.t += dt; const { you, foe } = this;
    if (this.state !== 'fight') { for (const f of [you, foe]) this.body(f, dt, {}); return; }
    this.body(you, dt, input); this.body(foe, dt, this.think(dt));
    this.apart(); this.wormStep(dt);
    if (this.worm.state === 'under') this.noise = clamp(this.noise - D.noiseDecay * dt);
    if (foe.hp <= 0 && this.state === 'fight') { foe.hp = 0; foe.y = 0; this.set(foe, 'fallen'); this.state = 'choice'; this.emit('fallen'); }
    else if (you.hp <= 0 && this.state === 'fight') { you.hp = 0; this.set(you, 'dead'); this.state = 'lost'; this.emit('lost'); }
  }
  choose(kill) { if (this.state !== 'choice') return; this.state = kill ? 'killed' : 'spared'; this.set(this.you, kill ? 'finish' : 'lower'); if (kill) this.set(this.foe, 'dead'); this.emit(this.state); }

  body(f, dt, inp) {
    const o = this.other(f), G = this.g; f.t += dt; f.since += dt; f.blind = Math.max(0, f.blind - dt); f.lost = Math.max(0, f.lost - dt); f.guard = Math.min(D.guardMax, f.guard + D.guardBack * dt * (f.act === 'guard' ? 0.35 : 1));
    for (const k of ['cut', 'heavy', 'dodge', 'quiet', 'veil', 'knock', 'breaker', 'drum', 'lunge', 'hands', 'jab']) if (inp[k]) { f.buf = k; f.bufT = D.buffer; }
    if (f.buf && (f.bufT -= dt) <= 0) f.buf = null;
    const toFoe = Math.atan2(o.x - f.x, o.z - f.z), mv = Math.hypot(inp.x || 0, inp.z || 0), mx = mv > 0.1 ? inp.x / Math.max(1, mv) : 0, mz = mv > 0.1 ? inp.z / Math.max(1, mv) : 0; let vx = 0, vz = 0;
    if (f.act === 'free' || f.act === 'guard') {
      if (inp.guard && f.act === 'free' && f.blind <= 0) { this.set(f, 'guard'); f.since = 0; } else if (!inp.guard && f.act === 'guard') this.set(f, 'free');
      if (f.lost <= 0) f.face = turn(f.face, toFoe, dt * 11);
      const fwd = mx * Math.sin(f.face) + mz * Math.cos(f.face), sp = (f.act === 'guard' ? D.guardSpeed : D.runSpeed * (f === this.foe ? 0.86 : 1) * (fwd < -0.3 ? D.backSpeed : 1)) * (f.blind > 0 ? 0.5 : 1); vx = mx * sp; vz = mz * sp;
      if (f.buf) this.begin(f, mx, mz);
    } else if (f.act === 'attack') this.attack(f, o, dt);
    else if (f.act === 'dodge') { const k = 1 - f.t / f.len; vx = f.px * k * D.dodgeSpeed * 1.35; vz = f.pz * k * D.dodgeSpeed * 1.35; if (f.t >= f.len) this.set(f, 'free'); }
    else if (f.act === 'vault' || f.act === 'hop') { const k = clamp(f.t / f.len); f.x = f.from.x + (f.to.x - f.from.x) * k; f.z = f.from.z + (f.to.z - f.from.z) * k; f.y = Math.sin(k * Math.PI) * 0.75; if (k >= 1) { f.y = 0; f.ledge = this.onLedge(f); if (!f.ledge) this.loud(0.05, f); this.emit('land', { f, k: 0.5 }); this.set(f, 'free'); } }
    else if (f.act === 'quiet') { // a silent half circle round to the blind side
      const k = clamp(f.t / f.len), e = k * k * (3 - 2 * k), a = f.arc.a + f.arc.d * e, r = f.arc.r + (1.75 - f.arc.r) * e; f.x = o.x + Math.sin(a) * r; f.z = o.z + Math.cos(a) * r; f.face = Math.atan2(o.x - f.x, o.z - f.z);
      if (k >= 1) { this.set(f, 'free'); f.ledge = this.onLedge(f); if (f.arc.known) { o.lost = 0; o.face = Math.atan2(f.x - o.x, f.z - o.z); if (o.act === 'free' || o.act === 'guard') this.start(o, 'turn'); this.emit('learned'); } }
    } else if (f.act === 'veil') { if (!f.done && f.t > 0.22) { f.done = true; this.emit('veil', { f }); if (dist(f, o) < D.veilReach && !o.ledge && !(o.act === 'attack' && MOVES[o.move].air)) { o.blind = D.blind; o.buf = null; if (o.act === 'guard' || o.act === 'drum') this.set(o, 'free'); this.emit('blind', { f: o }); } } if (f.t >= f.len) this.set(f, 'free'); }
    else if (f.act === 'plant') { if (!f.done && f.t > 0.3) { f.done = true; this.knocker = { x: f.x + Math.sin(f.face) * 0.8, z: f.z + Math.cos(f.face) * 0.8, t: D.fuse, beat: 0 }; this.emit('plant'); } if (f.t >= f.len) this.set(f, 'free'); }
    else if (f.act === 'drum') { this.noise = this.worm.state === 'under' && !this.knocker ? clamp(this.noise + D.drumNoise * dt) : this.noise; if (this.worm.state === 'under') this.worm.target = this.you; if (f.t >= f.len) this.set(f, 'free'); }
    else if (['stun', 'hurt', 'thrown'].includes(f.act)) { const k = Math.exp(-dt * (f.act === 'thrown' ? 2.4 : 6)); vx = f.px; vz = f.pz; f.px *= k; f.pz *= k; if (f.act === 'thrown') f.y = Math.max(0, Math.sin(clamp(f.t / 0.6) * Math.PI) * 1.5); if (f.t >= f.len) { f.y = 0; this.set(f, 'free'); } }
    // Ground: ledges are climbed with a vault, never walked up. The ring's edge is people.
    const lx = f.x, lz = f.z; f.x += vx * dt; f.z += vz * dt; const air = f.act === 'vault' || f.act === 'hop' || (f.act === 'attack' && MOVES[f.move].air && f.t < MOVES[f.move].wind);
    if (!air) { if (!f.ledge) for (const l of G.ledges) { const d = dist(l, f), m = l.r + 0.35; if (d < m) { const k = m / Math.max(d, 0.01); f.x = l.x + (f.x - l.x) * k; f.z = l.z + (f.z - l.z) * k; } } else if (dist(f.ledge, f) > f.ledge.r + 0.3) { f.ledge = null; this.loud(0.04, f); this.emit('land', { f, k: 0.4 }); } }
    const R = Math.hypot(f.x, f.z), m = D.radius - 0.6; if (R > m && !f.ledge) { f.x *= m / R; f.z *= m / R; }
    f.vx = (f.x - lx) / dt; f.vz = (f.z - lz) / dt; f.speed = Math.hypot(f.vx, f.vz);
    if ((f.act === 'free' || f.act === 'guard') && f.speed > 1) { f.stepD += f.speed * dt; if (f.stepD > 1.25) { f.stepD = 0; if (f.act !== 'guard') this.loud(D.noiseStep * (f === this.foe ? 0.6 : 1), f); this.emit('step', { f }); } }
  }
  // Turns a buffered button into an action, if it can be paid for.
  begin(f, mx, mz) {
    const b = f.buf, o = this.other(f), d = dist(f, o); f.buf = null;
    if (b === 'cut' || b === 'heavy' || b === 'breaker' || b === 'jab' || b === 'lunge' || b === 'hands') {
      if (f.ledge && !o.ledge && d < (b === 'breaker' ? 12 : D.dropReach) && d > 1.6) return this.start(f, f === this.foe ? 'breaker' : 'drop');
      return this.start(f, { cut: 'cut1', heavy: 'thrust', breaker: 'lunge' }[b] || b);
    }
    if (b === 'dodge') {
      let near = null, best = D.vaultReach; if (!f.ledge) for (const l of this.g.ledges) { const e = dist(l, f) - l.r; if (e < best && (mx * (l.x - f.x) + mz * (l.z - f.z)) / Math.max(dist(l, f), 0.1) > 0.55) { best = e; near = l; } }
      if (near) return this.vault(f, near);
      if (!mx && !mz) { mx = -Math.sin(f.face); mz = -Math.cos(f.face); }
      if (f.ledge) { const l = f.ledge, x = l.x + mx * (l.r + 1.3), z = l.z + mz * (l.r + 1.3), r = Math.hypot(x, z), m = Math.min(1, (D.radius - 0.8) / r); f.from = { x: f.x, z: f.z }; f.to = { x: x * m, z: z * m }; f.ledge = null; this.emit('dodge', { f }); return this.set(f, 'hop', 0.4); }
      const n = Math.hypot(mx, mz); f.px = mx / n; f.pz = mz / n; this.set(f, 'dodge', D.dodgeTime); this.loud(D.noiseDodge, f); return this.emit('dodge', { f });
    }
    if (b === 'quiet') { if (f.focus < D.quietCost || d > 5.5 || o.ledge) return this.emit('no', { why: f.focus < D.quietCost ? 'focus' : 'far' }); f.focus -= D.quietCost; const a = Math.atan2(f.x - o.x, f.z - o.z), behind = o.face + Math.PI, dd = wrap(behind - a); f.arc = { a, d: Math.abs(dd) < 0.5 ? dd : dd, r: d, known: o.learn >= 2 && this.rand() < 0.3 + 0.2 * (o.learn - 2) && o.blind <= 0 }; o.learn++; o.lost = D.lost + 0.4; this.set(f, 'quiet', 0.4); f.ledge = null; return this.emit('quiet', { f }); }
    if (b === 'veil') { if (f.focus < D.veilCost || f.ledge) return this.emit('no', { why: f.ledge ? 'rock' : 'focus' }); f.focus -= D.veilCost; return this.set(f, 'veil', 0.5); }
    if (b === 'knock') { if (!this.knockers || f.ledge || this.worm.state !== 'under') return this.emit('no', { why: f.ledge ? 'rock' : 'spent' }); this.knockers--; return this.set(f, 'plant', 0.55); }
    if (b === 'drum') { this.set(f, 'drum', 3.2); this.emit('drum'); }
  }
  vault(f, l) { const k = Math.min(1, l.r * 0.35 / Math.max(0.1, dist(l, f))); f.from = { x: f.x, z: f.z }; f.to = { x: l.x + (f.x - l.x) * k, z: l.z + (f.z - l.z) * k }; this.set(f, 'vault', 0.4); this.emit('vault', { f }); }
  start(f, move) { this.set(f, 'attack', 0, move); f.from = { x: f.x, z: f.z }; f.swapped = false; if (MOVES[move].air) { f.ledge = null; } this.emit('wind', { f, move }); }
  attack(f, o, dt) {
    const m = MOVES[f.move], slow = f === this.foe ? this.ease : 1, wind = m.wind * slow, aim = Math.atan2(o.x - f.x, o.z - f.z);
    if (f.t < wind) {
      if (f.lost <= 0 && f.t < wind * 0.75) f.face = turn(f.face, aim + (f.blind > 0 ? Math.sin(this.t * 3) * 1.1 : 0), dt * (m.air ? 6 : 7));
      if (m.swap && !f.swapped && f.t > m.swap * slow) { f.swapped = true; this.emit('swap', { f }); }
      if (m.air) { // crouch, then an arc that ends just short of the target; it follows until the jump
        const j = wind * 0.42; if (f.t < j) { f.to = { x: o.x - Math.sin(aim) * 1.3, z: o.z - Math.cos(aim) * 1.3 }; f.jumped = false; } else { if (!f.jumped) { f.jumped = true; this.emit('leap', { f }); } const k = (f.t - j) / (wind - j); f.x = f.from.x + (f.to.x - f.from.x) * k; f.z = f.from.z + (f.to.z - f.from.z) * k; f.y = Math.sin(k * Math.PI) * 2 + (1 - k) * 0.2; } }
      else { const k = f.t / wind; if (k > 0.5 && dist(f, o) > 1.5) { f.x += Math.sin(f.face) * m.step / (wind * 0.5) * dt; f.z += Math.cos(f.face) * m.step / (wind * 0.5) * dt; } }
    } else if (!f.done) {
      f.done = true; f.y = 0; if (m.air) { this.emit('slam', { f, k: m.loud ? 1 : 0.5 }); f.ledge = this.onLedge(f); this.loud(m.loud || D.noiseLand, f); } this.emit('swing', { f, move: f.move }); this.contact(f, o, m);
    } else if (f.t > wind + m.hit + m.rest * 0.45 && m.next && f.buf && ['cut', 'jab'].includes(f.buf)) { f.buf = null; this.start(f, m.next); }
    else if (f.t > wind + m.hit + m.rest) this.set(f, 'free');
  }
  contact(f, o, m) {
    if (this.state !== 'fight') return;
    const d = dist(f, o), off = Math.abs(wrap(Math.atan2(o.x - f.x, o.z - f.z) - f.face)), high = !!o.ledge !== !!f.ledge && !m.air, reach = m.reach - (high ? 0.35 : 0);
    const safe = o.act === 'quiet' || o.act === 'vault' || (o.act === 'thrown') || (o.act === 'attack' && MOVES[o.move].air && o.t > MOVES[o.move].wind * 0.42 && o.y > 0.5) || (o.act === 'dodge' && o.t < D.dodgeSafe);
    if (d > reach || off > (m.air ? 3.2 : 0.95) || safe) { this.loud(D.noiseMiss, f); if (safe && d < reach && o.act === 'dodge') { o.focus = clamp(o.focus + 12, 0, 100); this.emit('slip', { f: o }); } return this.emit('miss', { f }); }
    const facing = Math.abs(wrap(Math.atan2(f.x - o.x, f.z - o.z) - o.face)) < 1.3, away = Math.atan2(o.x - f.x, o.z - f.z), shove = (k, act, len) => { this.set(o, act, len); o.px = Math.sin(away) * k; o.pz = Math.cos(away) * k; o.y = 0; };
    if (o.act === 'guard' && facing && o.lost <= 0) {
      if (o.since < D.parry && !m.loud) { this.stats.parries += o === this.you ? 1 : 0; o.focus = clamp(o.focus + 32, 0, 100); o.guard = D.guardMax; this.set(f, 'stun', D.parryStun); f.px = -Math.sin(away) * 3; f.pz = -Math.cos(away) * 3; this.set(o, 'free'); return this.emit('parry', { f: o }); }
      if (!m.breaks) { const keep = m.swap ? 0.65 : D.blockKeep; o.hp -= m.dmg * keep * (f === this.foe ? D.foeHurt : 1); o.guard -= m.dmg * 1.5; o.px = Math.sin(away); this.loud(D.noiseHit * 0.6, o); if (o.guard <= 0) { o.guard = D.guardMax * 0.5; shove(2, 'stun', 1); return this.emit('broken', { f: o }); } o.x += Math.sin(away) * 0.25; o.z += Math.cos(away) * 0.25; return this.emit('block', { f: o, hard: m.swap }); }
    }
    const open = o.lost > 0 || !facing || o.act === 'stun' || o.blind > 0, dmg = m.dmg * (open ? 1.45 : 1) * (f === this.foe ? D.foeHurt : 1); o.hp -= dmg; f.focus = clamp(f.focus + (f === this.you ? 7 : 11), 0, 100); o.combo = this.t - (o.hitT || -9) < 1.3 ? o.combo + 1 : 1; o.hitT = this.t; if (f === this.you) this.stats.hits++; o.lost = 0;
    const armour = o.act === 'attack' && o === this.foe && !open && m.dmg < 10 && o.t > MOVES[o.move].wind * 0.2; // light cuts don't stop a committed blow
    if (o.act === 'drum') this.emit('hush'); if (!armour) shove(m.push * 3.2, m.push > 2 ? 'stun' : 'hurt', m.push > 2 ? 0.62 : 0.3); if (o === this.foe && o.combo >= 2 && !open && !armour) { o.combo = 0; o.len = 0.12; this.ai.angry = 0.9; } this.loud(D.noiseHit, o); this.emit('hit', { f: o, dmg, open, heavy: m.dmg > 12 });
  }
  apart() { const a = this.you, b = this.foe, d = dist(a, b), m = 1.05; if (d < m && a.y < 0.6 && b.y < 0.6 && a.act !== 'quiet') { const k = (m - d) / 2, x = (b.x - a.x) / (d || 1), z = (b.z - a.z) / (d || 1); a.x -= x * k; a.z -= z * k; b.x += x * k; b.z += z * k; } }

  wormStep(dt) {
    const w = this.worm, K = this.knocker; w.t += dt;
    if (K && w.state === 'under') { K.t -= dt; K.beat -= dt; if (K.beat <= 0) { K.beat = 0.42; this.emit('knock'); } if (K.t < D.strikeTime - 0.5) this.rise({ x: K.x, z: K.z }, true); }
    else if (w.state === 'under' && this.noise >= 1) this.rise(w.target || this.you, false);
    if (w.state === 'strike') { const left = w.wind - w.t; if (!w.locked) { if (left > D.strikeLock && !w.fixed) { w.x = w.target.x; w.z = w.target.z; } else { w.locked = true; this.emit('lock'); } } if (left <= 0) { w.state = 'breach'; w.t = 0; w.hit = false; this.knocker = null; this.stats.strikes++; this.emit('breach'); } }
    else if (w.state === 'breach') {
      for (const f of [this.you, this.foe]) { const d = dist(f, w); if (f.ledge || d > D.strikeRadius) continue; if (w.t < 0.3 && f.act !== 'thrown') { f.hp = Math.max(f === this.foe ? 1 : 0, f.hp - D.wormHurt); const a = Math.atan2(f.x - w.x, f.z - w.z); this.set(f, 'thrown', 1.5); f.px = Math.sin(a) * 9; f.pz = Math.cos(a) * 9; f.blind = 0; this.emit('eaten', { f }); } else if (w.t < 3.4) { const k = D.strikeRadius / Math.max(d, 0.1); f.x = w.x + (f.x - w.x) * k; f.z = w.z + (f.z - w.z) * k; } }
      if (w.t > D.breachTime) { w.state = 'under'; w.t = 0; this.noise = 0.05; this.emit('gone'); }
    }
  }
  rise(at, fixed) { const w = this.worm; w.state = 'strike'; w.t = 0; w.wind = fixed ? D.strikeTime - 0.5 : D.strikeTime; w.fixed = fixed; w.locked = false; w.target = at; w.x = at.x; w.z = at.z; this.emit('strike'); }

  // Joren. He answers with the same buttons you have, plus his own three moves.
  think(dt) {
    const A = this.ai, f = this.foe, y = this.you, d = dist(f, y), hurt = 1 - f.hp / f.max, R = this.rand, inp = { x: 0, z: 0 }, go = (tx, tz, k = 1) => { const l = Math.hypot(tx, tz) || 1; inp.x += tx / l * k; inp.z += tz / l * k; };
    A.think -= dt; A.drum -= dt; A.breaker -= dt; A.circleT -= dt; if (A.circleT <= 0) { A.circleT = 1.2 + R() * 1.8; A.circle = R() < 0.5 ? -1 : 1; }
    const w = this.worm, K = this.knocker, danger = w.state === 'strike' ? w : K; // the worm frightens him too, a beat late
    if (danger && dist(danger, f) < D.strikeRadius + 1.2 && !f.ledge) { A.fear += dt; if (A.fear > 0.62 && f.blind <= 0) { const inward = Math.hypot(danger.x, danger.z) > 4.5; go(f.x - danger.x + (inward ? -danger.x * 0.8 : 0), f.z - danger.z + (inward ? -danger.z * 0.8 : 0)); if (A.fear > 1.1 && R() < dt * 2.5) inp.dodge = true; return inp; } } else A.fear = 0;
    if (f.act === 'guard') { inp.guard = A.hold > 0; A.hold -= dt; return inp; }
    if (f.act === 'attack') { if (f.move === 'jab' && f.done && R() < dt * 9) inp.jab = true; return inp; }
    if (f.act !== 'free') return inp;
    if (f.lost > 0) return inp;
    if (f.ledge) { if (A.think <= 0) { inp.breaker = true; A.think = 0.5; } return inp; }
    if (A.angry > 0) { A.angry -= dt; if (d < 2.9 && R() < dt * 7) { A.angry = 0; if (R() < 0.6) { this.start(f, 'turn'); return inp; } } if (y.act === 'attack' && d < 3) { inp.guard = true; A.hold = 0.55; return inp; } }
    // Read the blow that is coming. He guesses more often as the fight goes on.
    if (y.act === 'attack' && !y.done && d < 3.4 && f.blind <= 0) { if (A.read !== y.start) { A.read = y.start = this.t; A.roll = R(); } const heavy = MOVES[y.move].breaks; if (heavy ? A.roll < 0.4 : A.roll < 0.36 + 0.2 * hurt) { if (heavy) { inp.dodge = true; go(-(y.z - f.z), y.x - f.x, 1); } else { inp.guard = true; A.hold = 0.5 + R() * 0.3; } return inp; } }
    const ux = (y.x - f.x) / (d || 1), uz = (y.z - f.z) / (d || 1);
    if (f.blind > 0) { go(-ux, -uz, 0.6); if (A.think <= 0 && R() < 0.4) { inp.jab = true; A.think = 0.8; } return inp; }
    if (d > 2.5) go(ux, uz, y.ledge ? 0.25 : 1); else if (d < 1.6) go(-ux, -uz, 0.5); go(-uz * A.circle, ux * A.circle, d > 4 ? 0.35 : 0.6);
    if (A.think > 0) { if (d < 3.2) { inp.x *= 0.55; inp.z *= 0.55; } return inp; }
    if (A.breaker <= 0 && hurt > 0.12) { const l = this.g.ledges.filter(l => dist(l, y) > l.r + 1).sort((a, b) => dist(a, f) - dist(b, f))[0]; if (l && dist(l, f) < 6.5) { A.breaker = 11 + R() * 5; A.think = 0.85; this.vault(f, l); return inp; } }
    if (A.drum <= 0 && hurt > 0.3 && d > 3.4 && w.state === 'under' && !K) { A.drum = 17 + R() * 6; inp.drum = true; A.think = 0.6; return inp; }
    if (y.ledge && d < 4) { A.think = 0.5; if (R() < 0.35) inp.lunge = true; return inp; }
    if (d < 2.7) { const r = R(), swap = hurt > 0.18 ? 0.3 : 0; inp[r < swap ? 'hands' : r < swap + 0.24 ? 'lunge' : 'jab'] = true; A.think = (1.15 + R() * 1.1) * (1 - 0.35 * hurt) * (0.5 + 0.5 * this.ease); }
    else if (d < 4.6 && R() < 0.3) { inp.lunge = true; A.think = 1.1 + R() * 0.7; } else A.think = 0.12;
    return inp;
  }
}
