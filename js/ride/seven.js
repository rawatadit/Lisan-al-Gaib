// Level 7, Bring the worm: ride Old Thirst into three of Karth's fields and wreck the harvesters before they are lifted out.
import { V, clamp, lerp, smooth } from '../gl.js';
import { RideLevel, RIDEKEYS, sound, sfx } from './level.js';
import { Raid } from './raid.js';
import { GOALS, RAID as K } from './config.js';
const DAYS = [0.5, 0.72, 0.88];

export default class Raids extends RideLevel {
  constructor(ctx) { super(ctx, 7); this.keys = RIDEKEYS + '<br>Surge or leap into a harvester to hurt it most. Drive over the trucks.'; this.touchKeys = 'Left stick steers, and pulling down ducks behind the ring. Surge is speed, Leap jumps out of the sand. Hit harvesters at speed or from a leap.'; }
  setup() {
    const from = this.c.checkpoint; this.r = new Raid(this.world, from); this.day = DAYS[this.r.site]; this.foot = { p: { x: 0, z: 0, vx: 0, vz: 0, face: 0, lift: 0, leap: 0, phase: '', vy: 0, land: 0, speed: 0, soft: false, drilling: false, greed: 1, haul: 0, rock: true, decoys: 0 }, w: this.r.drive.w, cap: 120, t: 0, state: 'play', decoys: [] };
    this.kit([['A D', 'Steer'], ['Shift', 'Surge'], ['S', 'Duck'], ['Space', 'Leap']]); this.pads([['Surge', 'shift'], ['Leap', 'space', true]]);
  }
  start() {
    if (this.c.checkpoint) { this.c.toast(K.sites[this.r.site].name, '', 2.6); return; } const h = this.r.harvesters[0], y = this.world.height(h.x, h.z), S = this.scene;
    this.play([
      { secs: 5, say: 'House Karth is stripping the deep sand. The clan has asked for one thing.', shot: k => ({ pos: V(h.x + lerp(34, 27, k), y + lerp(15, 11, k), h.z + lerp(20, 32, k)), look: V(h.x, y + 5, h.z), fov: 48 }) },
      { secs: 3.4, who: 'Sela', say: 'Bring the worm.', shot: k => { const w = this.r.drive.w; w.mouth = 0.45 * Math.sin(k * 3.1); return { pos: V(w.x + Math.sin(w.dir) * lerp(46, 26, k) + 7, w.y + 3, w.z + Math.cos(w.dir) * lerp(46, 26, k)), look: V(w.x, w.y + 5, w.z), fov: 50 }; } },
    ], () => { this.c.toast('Hit the harvester before it is lifted out', '', 3.4); }); this.cine.far = true;
  }
  events() {
    const r = this.r, S = this.scene, c = this.c, y = e => this.world.height(e.x, e.z), at = this.foot.p, near = (e, k = 200) => clamp(1 - Math.hypot(e.x - at.x, e.z - at.z) / k);
    const SAY = { alarm: ['They have seen the sand move', 'bad', 2.4], swoop: ['Flyer coming at you, low', 'bad', 2.2], low: ['Leap now to catch it', '', 1.2], caught: ['Out of the sky', 'good'], clamp: ['The carrier has it. Hit them now', 'bad', 3], away: ['They lifted it out', 'bad', 3], carry: ['A carrier is coming for the harvester', 'bad', 3], carrier: ['You took the carrier with it', 'good', 3], spared: ['The crew got away. They will tell everyone', 'good', 3], crushed: ['Nobody walks home from that', '', 3], rock: ['Rock. It hates rock', 'bad'], edge: ['Nothing lives past here. It turns back', '', 2.6], tired: ['Your arms give out. Ease off', 'bad', 1.4] };
    for (const e of r.events) {
      const k = e.type; if (k === 'shot') { if (e.d < 90) sfx.shot(); continue; } if (k === 'pound' && near(e, 170) <= 0) continue; if (k !== 'wreck' && k !== 'flyerDown') sfx[k]?.(e); if (SAY[k]) c.toast(...SAY[k]);
      if (k === 'ram') { c.toast(e.n === 1 ? 'Too slow. Surge or leap' : 'It is cracking. Again', e.n === 1 ? '' : 'good', 1.8); S.boom(e.x, y(e) + 5, e.z, false); S.shake = 1; }
      if (k === 'wreck') { sfx.boom(); S.boom(e.x, y(e) + 6, e.z); S.burst(e.x, e.z, 1.2); S.shake = 1.35; S.wreck(e.h); this.slow = 1; this.flank = null; this.hit3 = { at: { x: e.x, z: e.z }, dir: r.drive.w.dir, t: 0 }; c.toast('Harvester down', 'good', 2); } if (k === 'crew') this.crewT = 2.6;
      if (k === 'crunch') { S.boom(e.x, y(e) + 1.5, e.z, false); S.shake = Math.max(S.shake, 0.7); c.toast(e.what === 'pounder' ? 'Pounder silenced' : 'Truck crushed', 'good', 1.3); } if (k === 'crushed') S.boom(e.x, y(e) + 1.5, e.z, false); if (k === 'caught') { S.boom(e.x, e.y, e.z, false); this.slow = 0.7; } if (k === 'flyerDown') { sfx.boom(); S.boom(e.x, y(e) + 1, e.z, false); } if (k === 'carrier') S.boom(e.x, e.y, e.z);
      if (k === 'leap' || k === 'slam') { S.burst(e.x, e.z, k === 'leap' ? 0.8 : 1.35); S.shake = k === 'slam' ? 1.2 : 0.6; } if (k === 'rock') { S.shake = 1; this.hurt(0.6); } if (k === 'hit') this.hurt(e.ducked ? 0.12 : 0.34);
      if (k === 'site' && e.n) { c.check(r.saved); c.toast(`${e.name}. Follow the marker`, 'good', 3.6); } if (k === 'fell') { this.over = 2.6; S.shake = 1; this.hurt(1); c.toast('It threw you', 'bad', 3); } if (k === 'won') this.finale();
    } r.events.length = 0;
  }
  finale() {
    const S = this.scene, h = this.r.at, y = this.world.height(h.x, h.z); this.play([
      { secs: 5.4, say: this.r.stats.wrecked ? 'By night there is no Karth machine left digging in the deep sand.' : 'Karth keeps its machines. But its crews have seen you now.', shot: (k, t) => { const p = S.at.pos, a = this.r.drive.at(12).dir + 2.6 - t * 0.1; return { pos: V(p.x + Math.sin(a) * 34, p.y + 7, p.z + Math.cos(a) * 34), look: V(p.x, p.y, p.z), fov: 46, k: 18 }; } },
      { secs: 5, who: 'Maren', say: 'They will not send crews next time. They will send everything.', shot: k => { const p = S.at.pos, a = this.r.drive.at(12).dir + 0.5; return { pos: V(p.x + Math.sin(a) * lerp(12, 9, k), p.y + 2, p.z + Math.cos(a) * lerp(12, 9, k)), look: V(p.x, p.y + 1.2, p.z), fov: 44, k: 24 }; } },
    ], () => this.finish()); this.cine.auto = true;
  }
  finish() {
    if (this.ended) return; this.ended = true; const r = this.r.result(), n = GOALS[7].filter(q => q.done(r)).length, mercy = r.crushed === 0; this.c.done({ title: r.wrecked ? 'Karth is afraid' : 'They got away', text: n === 5 ? 'No machine, no flyer, no mistake.' : `Next time: ${GOALS[7].find(q => !q.done(r)).text.toLowerCase()}.`, stats: [[`${r.wrecked}/4`, 'harvesters'], [r.trucks + r.flyers + r.carriers, 'escorts'], [`${n}/5`, 'feats']], trust: Math.min(15, r.wrecked * 2 + r.spared + n - (r.crushed ? 2 : 0)), water: Math.min(10, r.wrecked * 2 + (r.wrecked >= 4 ? 2 : 0)), spice: r.spice,
      legend: { real: `You wrecked ${r.wrecked} of 4 Karth harvesters from a worm’s back${mercy ? ' and let the crews go' : ''}.`, told: mercy ? 'The desert ate the machines and spat out the men, to carry the news.' : 'The desert opened, and not one of Karth’s people walked out of it.' }, data: { harvesters: r.wrecked, crewsSpared: r.spared } });
  }
  promptText() {
    const r = this.r, D = r.drive, w = D.w, h = this.goal, T = this.k.bind(this); if (r.stage !== 'ride') return ''; if (r.lure) return 'A pounder is pulling it. Steer away, or crush the pounder'; if (D.grip < 0.28) return this.c.touch ? 'Pull the stick down to duck and get your grip back' : 'Duck with <kbd>S</kbd> to get your grip back'; if (!h) return r.crews.length ? 'Let them go, or ride them down' : '';
    const d = Math.hypot(h.x - w.x, h.z - w.z), off = Math.abs(Math.atan2(Math.sin(Math.atan2(h.x - w.x, h.z - w.z) - w.dir), Math.cos(Math.atan2(h.x - w.x, h.z - w.z) - w.dir))); if (r.site || r.stats.wrecked) return d < 66 && d > 44 && off < 0.3 ? `Leap with ${T('Space', 'Leap')}` : ''; return d < 66 && d > 42 && off < 0.35 ? `Leap on to it with ${T('Space', 'Leap')}` : d < 130 && off < 0.6 ? `Surge into it with ${T('Shift', 'Surge')}` : d < 90 ? 'Swing round and line it up' : 'Ride at the harvester';
  }
  tick(dt) {
    const r = this.r, D = r.drive, S = this.scene, auto = this.cine?.auto; if (this.ended) dt *= 0.4; this.time += dt; this.slow = Math.max(0, (this.slow || 0) - dt); const d = dt * (this.slow > 0 ? 0.4 : 1); let inp = { x: 0 };
    if (!this.cine || auto) { inp = auto || this.hit3 ? (this.once = {}, { x: 0, free: true }) : this.rideInput(); const n = Math.max(1, Math.ceil(d / 0.017)); for (let i = 0; i < n; i++) { r.step(d / n, inp); inp.leap = false; } this.events(); } else { D.step(dt, { speed: 9, x: 0, free: true }); D.events.length = 0; for (const h of r.harvesters) h.t += dt; }
    const w = D.w, live = r.harvesters.filter(h => h.state !== 'dead' && h.state !== 'gone').sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z)); this.goal = live[0]; S.worm.ring.value.set(0, 0, 12 - 2.3, 1); this.c.root.classList.toggle('wide', !!this.hit3);
    const thrown = r.stage === 'thrown', far = this.cine?.far && this.cine.i === 0, shot = this.cine ? this.cineShot(d) : this.hit3 ? this.sideShot(this.hit3.at, this.hit3.dir, clamp(this.hit3.t / 2.2)) : this.rideShot(D, d); if (this.hit3) { if (!this.hit3.t) shot.cut = true; this.hit3.t += dt; if (this.hit3.t > 2.2 || this.cine) { this.hit3 = null; S.snap = true; } } this.day += (DAYS[r.site] + 0.02 - this.day) * Math.min(1, dt * 0.06);
    S.frame(d, { run: this.foot, drive: D, raid: r, day: this.day, shot, rider: { m: 12, high: 1, lean: clamp(D.rate * 2.4, -1, 1), duck: inp.brake ? 1 : thrown ? 1 : 0, brace: D.jump ? 0.8 : 0 }, next: -1, focus: far ? r.harvesters[0] : this.foot.p });
    sound.frame({ near: 1, speed: w.speed, tension: thrown ? 0 : r.stage === 'done' ? 0.2 : r.alarm ? 0.95 : 0.5, level: 1 }); this.hud(); if (this.crewT && (this.crewT -= dt) <= 0) { this.crewT = 0; if (r.crews.length) this.c.toast('The crew is running. Your choice', '', 3); } if (this.over && (this.over -= dt) <= 0) { this.over = 0; this.c.check({ ...r.saved, stats: { ...r.saved.stats, thrown: r.stats.thrown } }); this.c.fail({ title: 'Thrown', text: 'Gunfire, rock and surging all wear out your grip. Duck behind the ring to get it back.' }); }
  }
  hud() {
    const r = this.r, D = r.drive, h = this.goal, p = this.foot.p; this.grip(D.grip, true); this.text('rdnum', String(r.stats.wrecked)); this.text('rdwhat', 'of 4 harvesters'); this.prompt(this.cine ? '' : this.promptText()); this.lean(0); const c = h && r.carriers.find(q => q.h === h), left = h && !c ? Math.ceil(h.carry - r.alarmT) : 0, d = h ? Math.round(Math.hypot(h.x - D.w.x, h.z - D.w.z) / 5) * 5 : 0;
    this.mark(h && !this.cine ? { x: h.x, z: h.z, y: this.world.height(h.x, h.z) + h.y + 19 } : null, h ? c ? `Being lifted, ${d} m` : r.alarm ? `Carrier in ${Math.max(0, left)} s, ${d} m` : `${d} m` : '');
    const pts = [...r.trucks.filter(t => t.live).map(t => ({ ...t, kind: 'truck' })), ...r.pounders.filter(q => q.live).map(q => ({ ...q, kind: 'pound' })), ...r.crews.map(q => ({ ...q, kind: 'crew' })), ...r.harvesters.filter(q => q.state !== 'dead' && q.state !== 'gone').map(q => ({ ...q, kind: 'goal' })), ...r.flyers.filter(f => f.live).map(f => ({ ...f, kind: 'flyer' }))]; this.map(D, p, D.at(12).dir, pts); this.text('rdfar', `${Math.round(D.w.speed * 3.6)} km/h`);
  }
}
