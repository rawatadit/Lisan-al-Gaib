// Level 3, the long walk, as pure rules. Same worm and same body as level 1, but no spice, no knockers and little water.
// A steady step is a beat, and the worm hears beats. Break your stride, rest on rock, and run only when the wind covers you.
import { Run } from './sim.js';
import { makeWorld } from './world.js';
import { T, L } from './config.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const START = { x: -15, z: 230 }, WRECK = { x: 44.8, z: 225.3 };
const ROCKS = [ // stepping stones from the crash to the clan's ridge. jar: the clan left water there
  { x: -24, z: 176, r: 9 }, { x: 34, z: 112, r: 8.5 }, { x: 96, z: 74, r: 9, jar: true }, { x: -18, z: 46, r: 9.5 },
  { x: -92, z: 8, r: 9, jar: true }, { x: 22, z: -22, r: 8.5 }, { x: -30, z: -88, r: 9.5 }, { x: 62, z: -104, r: 9, jar: true }, { x: 10, z: -146, r: 8 },
];
export const makeWalkWorld = () => makeWorld('the long walk', () => ({ home: { x: 0, z: -238, r: 24, top: 4.6, home: true }, rocks: ROCKS.map(r => ({ top: 2.2, ...r })) }));

export class Walk extends Run {
  constructor(world, { water = 100, at = START, stop = -1, jars = [], random = Math.random } = {}) {
    super(world, {}, random); const p = this.p, w = this.w; this.walk = true; this.random = random;
    p.x = at.x; p.z = at.z; p.decoys = 0; p.face = Math.PI; this.water = water; this.stop = stop; this.jars = jars; this.rhythm = 0; this.gust = 0; this.windT = 7; this.blowing = false; this.nz = 0; this.stepD = 0; this.steps = []; this.lastGap = 0; this.sinceBreak = 0; this.brk = 0; this.dry = 0; this.found = false;
    const a = random() * 6.28; w.orbit = a; w.x = p.x + Math.cos(a) * 125; w.z = p.z + Math.sin(a) * 125; w.dir = a + 2; w.y = world.height(w.x, w.z) - 7; w.trail.forEach((q, i) => Object.assign(q, { x: w.x - Math.sin(w.dir) * i, y: w.y, z: w.z - Math.cos(w.dir) * i, dir: w.dir }));
  }
  get dusk() { return 0.97 + 0.2 * clamp(this.t / 45); } // last light, then moonlight
  get dark() { return false; }
  get atHome() { return dist(this.p, this.world.home) < this.world.home.r * 0.85; }
  get jar() { const r = this.world.rocks.find(r => r.jar && dist(r, this.p) < r.r + 1), i = this.world.rocks.indexOf(r); return r && !this.jars.includes(i) ? i : -1; }

  step(dt, inp) {
    this.stepWind(dt); super.step(dt, inp);
  }
  // Loud, steady running tells the worm where you will be, so out here it strikes ahead of a runner. The ring shows it.
  windup() {
    super.windup(); const w = this.w, p = this.p; if (w.state !== 'strike' || w.locked || p.speed <= 4 || p.rock) return;
    const k = p.speed * L.lead * clamp(this.rhythm * 1.6 - 0.2) * (1 - 0.5 * this.gust), x = w.heard.x + Math.sin(p.face) * k, z = w.heard.z + Math.cos(p.face) * k; if (!this.world.onRock(x, z)) { w.sx = x; w.sz = z; }
  }
  stepWind(dt) {
    if ((this.windT -= dt) <= 0) { this.blowing = !this.blowing; this.windT = this.blowing ? L.gustTime + this.random() * 2 : L.calmTime + this.random() * 4; this.emit(this.blowing ? 'gust' : 'lull'); }
    this.gust = clamp(this.gust + dt * (this.blowing ? 0.6 : -0.45));
  }
  stepPlayer(dt, inp) {
    const p = this.p, spent = this.water <= 0, m = Math.hypot(inp.mx, inp.mz);
    if (inp.drill && this.jar >= 0) { if (!this.sip) { this.sip = true; this.jars.push(this.jar); this.water = Math.min(100, this.water + L.jar); this.emit('drink'); } } else if (inp.tap && !p.rock && p.leap <= 0 && p.speed > 1 && this.brk <= 0) this.breakStep();
    if (!inp.drill) this.sip = false;
    this.brk = Math.max(0, this.brk - dt); if (this.brk > 0.12) p.land = Math.max(p.land, 0.3);
    super.stepPlayer(dt, { ...inp, drill: false, bank: false, knock: false, soft: inp.soft || spent, leap: inp.leap && !spent }); p.haul = 0;

    // Your steps: evenly spaced ones add up to a rhythm
    const moving = p.speed > 0.6 && p.phase !== 'air'; this.sinceBreak += dt;
    if (p.rock) this.rhythm = Math.max(0, this.rhythm - dt * 0.8);
    else if (moving && this.brk <= 0) this.rhythm = Math.min(1, this.rhythm + dt * (p.soft ? L.softBeat : L.runBeat)); else if (!moving) this.rhythm = Math.max(0, this.rhythm - dt * 0.3);
    if (moving && !p.rock) { this.stepD += p.speed * dt; if (this.stepD > (p.soft ? 1.5 : 2.4)) { this.stepD = 0; this.steps.push({ t: this.t, loud: this.rhythm }); if (this.steps.length > 40) this.steps.shift(); } }

    let n = 0; const beat = this.rhythm * this.rhythm; // a little rhythm is safe, a lot is not
    if (!p.rock && p.phase !== 'air') n = p.leap > 0 || (p.land > 0 && this.brk <= 0) ? T.leapNoise : p.speed > 4 ? T.runNoise + 0.1 + 0.35 * beat : p.speed > 0.4 ? T.softNoise + L.beatNoise * beat : 0;
    n *= 1 - L.cover * this.gust; this.nz += (n - this.nz) * (1 - Math.exp(-dt * 9)); p.noise = this.nz;

    // Water
    this.water = Math.max(0, this.water - dt * (p.rock && p.speed < 1 ? L.rest : p.speed > 4 ? L.run : L.walk)); if (this.water < 25 && !this.thirst) { this.thirst = true; this.emit('thirst'); }
    if (this.water > 30) this.thirst = false;
    if (this.water <= 0) { if (!this.dry) this.emit('parched'); this.dry += dt; if (this.dry > L.collapse) { this.state = 'dead'; this.cause = 'thirst'; this.emit('collapse'); } } else this.dry = 0;

    const i = this.world.rocks.findIndex(r => !r.home && dist(r, p) < r.r * 0.9); if (i >= 0 && p.rock && i !== this.stop) { this.stop = i; this.emit('rest', { i, jar: this.jar >= 0 }); }
    if (!this.found && dist(p, this.world.home) < L.found) { this.found = true; this.state = 'found'; this.emit('found'); }
  }
  breakStep() { // evenly spaced breaks are a rhythm of their own
    const g = this.sinceBreak, even = this.lastGap && Math.abs(g - this.lastGap) < this.lastGap * L.evenness; this.lastGap = g; this.sinceBreak = 0; this.brk = L.breakTime; this.rhythm = Math.max(0, this.rhythm - (even ? 0.15 : 0.6)); this.steps.push({ t: this.t, brk: true, even }); this.emit('break', { even });
  }
  checkpoint() { const r = this.world.rocks[this.stop]; return { at: r ? { x: r.x, z: r.z + r.r * 0.45 } : START, stop: this.stop, water: Math.max(this.saved ?? 100, 45), jars: [...this.jars] }; }
}
