// Level 6, First ride: call Old Thirst with a knocker, hook on, climb, hold on, and ride the gates back to the clan.
import { V, clamp, lerp, smooth } from '../gl.js';
import { RideLevel, RIDEKEYS, sound, sfx } from './level.js';
import { FirstRide } from './first.js';
import { GOALS, FIRST as F } from './config.js';
import { FINISH, START } from './desert.js';

export default class First extends RideLevel {
  constructor(ctx) { super(ctx, 6); this.keys = '<kbd>W A S D</kbd> run &ensp;<kbd>Q</kbd> knocker &ensp;<kbd>E</kbd> hook, hold on<br>On its back: ' + RIDEKEYS; this.touchKeys = 'Left stick runs, climbs and steers. Tap Hook beside a glowing ring, and hold Grip when it bucks. On its back, Surge is speed and Leap jumps out of the sand.'; }
  setup() {
    this.g = new FirstRide(this.world); this.day = 0.34; this.show = 0; const c = this.c;
    if (c.checkpoint?.riding) { const g = this.g; g.stats = { ...g.stats, ...c.checkpoint.stats }; g.drive.place({ ...START, dir: 0.9 }); g.foot.w = g.drive.w; g.high = 1; g.hookM = 12; g.stage = 'ride'; } this.mode();
  }
  start() {
    if (this.g.stage === 'ride') { this.c.toast('It remembers you', 'good'); return; } const c = this.world.home, y = this.world.height(0, 22), s = this.c.story.story.spared; this.yaw = 0; this.c.view.player.scarf.forEach(q => q.set(0, -50, 0));
    this.play([
      { secs: 4.6, shot: k => ({ pos: V(lerp(-34, -22, k), y + lerp(11, 7, k), lerp(66, 52, k)), look: V(0, y + 4, 14), fov: 44 }), who: 'Tamrak', say: 'No one is grown here until they have ridden.' },
      { secs: 4.4, shot: k => ({ pos: V(lerp(-12, -10.5, k), y + 3.2, 16.4), look: V(3, y + lerp(1.6, 1.2, k), 25), fov: 40 }), who: 'Sela', say: s === false ? 'My brother taught me this. Now the law says I teach you.' : 'You left my brother his life. So I will give you his lesson.' },
      { secs: 5, shot: k => ({ pos: V(-3.5, y + 3.4, 21.5), look: V(2, y - lerp(2, 1, k), 60), fov: 52 }), who: 'Sela', say: 'Plant the knocker and stand aside. When it comes, do not run from it. Run with it.' },
    ], () => { this.scene.snap = true; });
  }
  mode() { // which keys and buttons matter now
    const s = this.g.stage, on = this.g.mounted, m = s === 'climb' ? 'climb' : s === 'tame' ? 'tame' : on ? 'ride' : 'foot'; if (m === this.m) return; this.m = m;
    if (m === 'foot') { this.kit([['Q', 'Knocker'], ['E', 'Hook'], ['Space', 'Leap'], ['Shift', 'Soft-step']]); this.pads([['Knocker', 'knock'], ['Leap', 'space'], ['Hook', 'use', true]]); } else if (m === 'climb') { this.kit([['W', 'Climb'], ['E', 'Hold on']]); this.pads([['Grip', 'use', true]]); } else if (m === 'tame') { this.kit([['A D', 'Lean']]); this.pads([]); } else { this.kit([['A D', 'Steer'], ['Shift', 'Surge'], ['S', 'Slow'], ['Space', 'Leap']]); this.pads([['Surge', 'shift'], ['Leap', 'space', true]]); }
  }
  events() {
    const g = this.g, S = this.scene, c = this.c, D = g.drive, SAY = { onrock: ['Rock carries no sound. Throw it on to sand', 'bad'], hooked: ['Hooked. Now climb', 'good'], slip: ['The hook slipped. Aim for a glowing ring', 'bad'], slid: ['Hold on when it bucks', 'bad'], fell: ['It threw you. Run with it and hook again', 'bad', 3], held: null, hurtgrip: ['Lean the other way', 'bad'], comb: ['Clean over the Comb', 'good'], rock: ['Rock. It hates rock', 'bad'], retry: ['It shook you off. Again', 'bad', 3], edge: ['Nothing lives past here. It turns back', '', 2.6], tired: ['Your arms give out. Ease off', 'bad', 1.4], lost: ['It has gone under. Call it again', 'bad', 3] };
    for (const e of g.events) {
      const k = e.type; if (k === 'leap' || k === 'land') { if (!g.mounted) { this.c.view.thud.call({ world: this.world, dust: c.view.dust }, g.foot.p.x, g.foot.p.z, g.foot.p.face, e.impact || 0.7, k === 'land'); (k === 'leap' ? sfx.leapFoot : sfx.land)(e); continue; } } sfx[k]?.(e);
      if (SAY[k]) c.toast(...SAY[k]); if (k === 'throw') c.toast('Now stand well aside', '', 3);
      if (k === 'stage') { this.mode(); if (e.stage === 'coming') { sfx.hunt(); c.say('Sela', 'There. The sand is moving.', 3.4); } if (e.stage === 'beside') c.say('Sela', 'Now. Run with it!', 2.6); }
      if (k === 'gulp') { S.burst(e.x, e.z, 1.1); S.shake = 0.9; } if (k === 'buck' || k === 'hurtgrip') S.shake = Math.max(S.shake, 0.7); if (k === 'slid' || k === 'hurtgrip') this.hurt(0.5);
      if (k === 'leap' || k === 'slam') { S.burst(e.x, e.z, k === 'leap' ? 0.8 : 1.3); S.shake = k === 'slam' ? 1.15 : 0.6; } if (k === 'rock') { S.shake = 1; this.hurt(0.6); }
      if (k === 'yours') this.yours(); if (k === 'gate') c.toast(`Gate ${e.n} of 7`, 'good', 1.5); if (k === 'missed') c.toast('You missed that gate', '', 1.6); if (k === 'eaten') { S.burst(g.foot.p.x, g.foot.p.z, 0.9); this.over = 2.4; } if (k === 'home') this.finale();
    } g.events.length = 0;
  }
  yours() { // it stops fighting: the camera pulls back over the desert
    const S = this.scene; this.c.check({ riding: true, stats: { ...this.g.stats } }); this.play([{ secs: 6.2, who: '', say: 'Old Thirst stops fighting. It is listening.', shot: k => { const p = S.at.pos, a = this.g.drive.at(12).dir + 2.5 - k * 0.9, r = lerp(13, 62, smooth(0, 1, k)); return { pos: V(p.x + Math.sin(a) * r, p.y + lerp(2, 27, smooth(0, 1, k)), p.z + Math.cos(a) * r), look: V(p.x, p.y + 1 - k * 4, p.z), fov: 50, k: 30 }; } }], () => { this.c.toast('Ride the lit gates', 'good', 3); }); this.cine.auto = true;
  }
  finale() {
    const S = this.scene; sfx.cheer(); this.cheer = 0; this.play([
      { secs: 5, shot: k => { const y = this.world.height(0, 22); return { pos: V(lerp(-7, -4, k), y + 4.4, 13), look: S.at.pos.clone().add(V(0, 1, 0)), fov: 52, k: 20 }; }, start: () => { this.cheer = 0.01; } },
      { secs: 5.2, who: 'Tamrak', say: 'It crossed the sand under them and did not wake. Remember who you saw. The Quiet One.', shot: (k, t) => { const p = S.at.pos, a = this.g.drive.at(12).dir + 2.2 + t * 0.12; return { pos: V(p.x + Math.sin(a) * 8.5, p.y + 1.6, p.z + Math.cos(a) * 8.5), look: V(p.x, p.y + 1.3, p.z), fov: 46, k: 26 }; } },
      { secs: 4.6, shot: k => { const p = S.at.pos, a = this.g.drive.at(12).dir + 0.6; return { pos: V(p.x + Math.sin(a) * 58, p.y + 14, p.z + Math.cos(a) * 58), look: V(p.x, p.y - 2, p.z), fov: 40, k: 20 }; } },
    ], () => this.finish()); this.cine.auto = true;
  }
  finish() {
    if (this.ended) return; this.ended = true; const r = this.g.result(), won = GOALS[6].filter(q => q.done(r)), n = won.length; this.c.done({ title: 'You rode Old Thirst', text: n === 5 ? 'Every gate, every roll. Sela has nothing left to teach you.' : `Next time: ${GOALS[6].find(q => !q.done(r)).text.toLowerCase()}.`, stats: [[`${r.time}s`, 'on its back'], [`${r.gates}/7`, 'gates'], [`${n}/5`, 'feats']], trust: 10 + n * 2,
      legend: { real: `You rode the scarred worm through ${r.gates} gates in ${r.time} seconds.`, told: r.falls ? 'The worm threw the Quiet One to the sky, and the sky gave them back.' : 'The worm bowed its head, and the Quiet One stepped on to it from the air.' }, data: { rideTime: r.time, falls: r.falls } });
  }
  promptText() {
    const g = this.g, T = this.k.bind(this), b = g.buck, p = g.foot.p; switch (g.stage) {
      case 'call': return g.foot.decoys.length ? '' : p.rock ? 'Walk out on to open sand' : `Throw the knocker with ${T('Q', 'Knocker')}`;
      case 'coming': { const d = Math.hypot(p.x - g.bait.x, p.z - g.bait.z); return d < 11 ? 'Too close. Stand back from the knocker' : 'Wait for it. It will pass in front of you'; }
      case 'beside': return !g.close ? 'Get beside it. Do not cross its mouth' : Math.abs(g.gap) < F.hookWindow ? `Hook it now with ${T('E', 'Hook')}` : g.gap > 0 ? 'Let the next glowing ring come to you' : 'Run with it to the glowing ring';
      case 'climb': return b ? `Hold on with ${T('E', 'Grip')}` : this.c.touch ? 'Push up to climb' : 'Climb with <kbd>W</kbd>';
      case 'tame': return g.tamed ? `${g.tamed} of ${F.tames}` : 'It will roll to throw you. Lean the other way';
      case 'ride': { const D = g.drive, C = this.world.comb, dx = D.w.x - C.x, dz = D.w.z - C.z, a = dx * Math.sin(C.dir) + dz * Math.cos(C.dir), l = dx * Math.cos(C.dir) - dz * Math.sin(C.dir); if (a < 0 && a > -80 && Math.abs(l) < 70) return a > -34 ? `Leap now with ${T('Space', 'Leap')}` : 'The Comb. You have to go over it'; if (g.next === 0) return this.c.touch ? 'Steer with the left stick' : 'Steer with <kbd>A</kbd> and <kbd>D</kbd>'; if (g.next === 1) return `Surge with ${T('Shift', 'Surge')}. It costs grip`; return ''; }
    } return '';
  }
  tick(dt) {
    const g = this.g, D = g.drive, p = g.foot.p, S = this.scene; if (this.ended) dt *= 0.4; this.time += dt; const cine = this.cine, stage = g.stage; let inp = { mx: 0, mz: 0 };
    if (!cine || cine.auto) { const auto = cine?.auto, slow = auto && stage === 'ride' ? 0.6 : 1; inp = auto ? (this.once = {}, { x: 0, aim: Math.atan2(this.world.gates[0].x - D.w.x, this.world.gates[0].z - D.w.z) }) : g.mounted ? this.rideInput() : this.footInput(p, dt); const n = Math.max(1, Math.ceil(dt / 0.017)), t0 = g.time; for (let i = 0; i < n; i++) { g.step(dt * slow / n, inp); inp.leap = inp.knock = inp.hook = false; } if (auto) g.time = t0; this.events(); }
    const on = g.mounted, b = g.buck; let ring = this.scene.worm.ring.value; ring.set(g.seam || 0, stage === 'beside' && g.close !== undefined ? 1 : 0, on ? g.hookM - 2.3 * clamp((g.high - 0.55) / 0.45) : 0, on ? 1 : 0); if (this.cheer) this.cheer = Math.min(1, this.cheer + dt * 0.6);
    const lean = stage === 'tame' && b ? (b.hit ? (b.ok ?? true) : 1) * clamp(inp.x || 0, -1, 1) : clamp(D.rate * 2.4, -1, 1), pose = on ? { m: g.hookM, side: g.side, high: g.high, lean, duck: inp.brake ? 0.6 : 0, brace: (D.jump ? 0.8 : 0) + (stage === 'tame' ? 0.4 : 0) + (inp.grip && stage === 'climb' ? 0.5 : 0), cheer: this.cheer || 0 } : null;
    let shot; if (this.cine) shot = this.cineShot(dt); else if (stage === 'climb') { const at = S.at?.pos || V(p.x, p.y || 5, p.z), q = D.at(g.hookM), c = Math.cos(q.dir) * g.side, s = -Math.sin(q.dir) * g.side, f = 1 - g.high; shot = { pos: V(at.x + c * lerp(4, 11, f) + Math.sin(q.dir) * lerp(-8, 4, f), at.y + lerp(5, 1.5, f), at.z + s * lerp(4, 11, f) + Math.cos(q.dir) * lerp(-8, 4, f)), look: V(at.x + Math.sin(q.dir) * lerp(3, 0, f), at.y + 1.5, at.z + Math.cos(q.dir) * lerp(3, 0, f)), fov: 56, k: 5, shake: b?.hit ? 0.55 : 0 }; } else if (on) shot = this.rideShot(D, dt, stage === 'tame' ? { back: 13, high: 6 } : {});
    else { shot = this.footShot(p); const near = clamp(1 - Math.hypot(D.w.x - p.x, D.w.z - p.z) / 90) * (D.up > 0.3 ? 1 : 0); shot.shake = near * 0.42; if (stage === 'coming' || stage === 'beside') { shot.pos.y += 1.2 * near + (stage === 'coming' ? 3 : 0); shot.fov = 60 + 10 * near; } }
    if (stage === 'coming' && !this.cine && this.offT < 0 && p.speed < 1) { const a = Math.atan2(D.w.x - p.x, D.w.z - p.z); this.yaw += Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)) * Math.min(1, dt * 1.2); } else if (stage === 'coming') this.offT -= dt; // turn to watch it come
    this.day = lerp(0.34, 0.68, clamp(g.time / 130)); S.frame(dt, { run: g.foot, drive: D, day: this.day, shot, rider: pose, next: stage === 'ride' ? g.next : -1, cheer: this.cheer || 0, plume: stage === 'coming', focus: this.cine && !cine?.auto ? { x: 0, z: 25 } : p });
    const dist = Math.hypot(D.w.x - p.x, D.w.z - p.z); sound.frame({ near: on ? 1 : clamp(1.15 - dist / 130) * (D.up > 0.2 ? 1 : 0), speed: D.w.speed, tension: { coming: 0.35, beside: 0.65, climb: 0.7, tame: 0.75, ride: 0.55, done: 0.3 }[stage] || 0, level: 1 }); this.hud(stage, on);
    if (this.over && (this.over -= dt) <= 0) { this.over = 0; this.c.fail({ title: 'Swallowed', text: 'Never stand in line with its mouth. Throw the knocker, back off, and let it pass you.' }); }
  }
  hud(stage, on) {
    const g = this.g, D = g.drive, p = g.foot.p, gate = this.world.gates[g.next], to = gate || FINISH; this.grip(D.grip, on); this.text('rdnum', stage === 'ride' || stage === 'done' ? `${g.stats.gates}` : String(p.decoys)); this.text('rdwhat', stage === 'ride' || stage === 'done' ? 'of 7 gates' : on ? '' : 'knockers'); if (stage === 'climb' || stage === 'tame') this.text('rdnum', '');
    this.prompt(this.cine ? '' : this.promptText()); const b = g.buck; this.lean(stage === 'tame' && b && !b.hit && !this.cine ? -b.dir : 0, b?.t > 0.6); this.mark(stage === 'ride' && !this.cine ? { x: to.x, z: to.z } : null, gate ? `Gate ${g.next + 1}` : 'The clan');
    const pts = this.world.gates.map(q => ({ ...q, kind: q.i === g.next && stage === 'ride' ? 'goal' : 'gate' })); if (stage === 'ride' && !gate) pts.push({ ...FINISH, kind: 'goal' }); for (const k of g.foot.decoys) pts.push({ x: k.x, z: k.z, kind: 'knock' }); const yaw = on ? D.at(12).dir : this.yaw; this.map(D, p, yaw, pts, on ? 190 : 130); const d = Math.hypot(D.w.x - p.x, D.w.z - p.z); this.text('rdfar', on ? `${Math.round(D.w.speed * 3.6)} km/h` : D.up > 0.2 && stage !== 'call' ? `Worm ${Math.round(d / 5) * 5} m` : 'No worm yet');
  }
}
