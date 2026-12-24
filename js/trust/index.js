// Level 5, Joren's debts: carry the water, bring the crew in, wreck the harvester. The rules are in rules.js, the words in scenes.js.
import * as THREE from 'three';
import { U, V, clamp, lerp } from '../gl.js';
import * as A from '../audio.js';
import * as hud from '../hud.js';
import { Body, STAND } from '../duel/body.js';
import { ACT } from '../duel/poses.js';
import { LOOKS } from '../duel/view.js';
import { AT, clanLand, local } from './place.js';
import { Debt, TASKS, count } from './rules.js';
import { ClanSet } from './set.js';
import { Gauges } from './gauges.js';
import { PLACES, script } from './scenes.js';
const $ = id => document.getElementById(id), body = document.body, R = Math.random, none = { mx: 0, mz: 0 };
const PEOPLE = { tamrak: LOOKS.tamrak, sela: LOOKS.sela, maren: LOOKS.maren,
  ysra: { suit: 0x3a332f, over: 0x59646e, sash: 0x8c3b22, skin: 0x74492f, head: 'hood', skirt: 0.8, cape: 0.4, tall: 0.9 },
  dov: { suit: 0x4a4038, over: 0x8a6f4c, sash: 0x3a4557, skin: 0x7a4a30, wrap: 0x8a6f4c, head: 'wrap', skirt: 0.5, wide: 1.1 }, imre: { suit: 0x3c3a40, over: 0x5b4a38, sash: 0xa9793f, skin: 0x8a5a3c, head: 'bare', skirt: 0.45 }, kest: { suit: 0x4d3a30, over: 0x9c2f1c, sash: 0x6f5a44, skin: 0x7d5036, wrap: 0xa08a66, head: 'wrap', skirt: 0.4, tall: 0.93 } };
const KEYS = '<kbd>W A S D</kbd> walk &ensp;<kbd>Shift</kbd> soft-step &ensp;<kbd>E</kbd> use, hold<br><kbd>Space</kbd> leap, hold to go further<br><kbd>Q</kbd> knocker decoy &ensp;Drag to look<br><kbd>E</kbd> tells the crew to wait or follow';
const TOUCH = 'Left stick: push gently to soft-step, fully to run. Drag the right side to look. Hold Use near things. With the crew, tap Use to make them wait or follow.';
const FAIL = {
  dry: ['The skins are dry', 'Running makes the water slop, and leaps spill it. Soft-step until it settles, then hurry again.'], crew: ['No one came back', 'If it hunts you, make them wait and draw it away with a knocker. Rock is safe for them too.'],
  shot: ['The guns found you', 'The lights cannot reach under the harvester’s hull. Watch where they go, then cut.'], worm: ['It took you with the machine', 'When the last post falls, run. Do not stop to watch.'], eaten: ['Swallowed', 'It strikes where it last heard you. Go soft, then leap clear.'],
};

export default class Debts {
  constructor(ctx) { this.ctx = ctx; this.keys = KEYS; this.touchKeys = TOUCH; const c = ctx.checkpoint || {}; this.at = c.at || 0; this.tally = c.tally || {}; this.again = !!c.again; this.touch = ctx.touch; this.key = {}; this.once = {}; this.yaw = 0; this.pitch = 0.34; this.idle = 9; this.stick = { x: 0, y: 0, id: null }; }

  async load() {
    if (!$('trustcss')) await new Promise(r => { const l = document.createElement('link'); l.id = 'trustcss'; l.rel = 'stylesheet'; l.href = new URL('./trust.css', import.meta.url); l.onload = l.onerror = r; document.head.append(l); });
    const v = this.view = this.ctx.view, W = this.W = clanLand(); this.old = { world: v.world, hide: v.hidePlayer }; this.gauges = new Gauges(this.ctx.root); $('tDrill').textContent = 'Use';
    v.group.remove(v.craft.group); v.scene.remove(v.group); v.group.traverse(o => o.geometry?.dispose()); v.world = W; const g = v.group = new THREE.Group(); v.scene.add(g); v.land.build(W, g); this.set = v.camp = new ClanSet(W, g, v); v.hidePlayer = false; v.clearSteps();
    this.cast = {}; for (const n in PEOPLE) { const b = this.cast[n] = new Body(g, PEOPLE[n]); b.root.visible = false; } this.ground = (x, z) => W.height(x, z) + (W.onRock(x, z) ? 0 : v.land.lift(x, z));
    // Warm every material up now, so nothing stalls when it first appears.
    const hidden = []; g.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } }); v.r.compile(v.scene, v.cam); hidden.forEach(o => o.visible = false);
    body.classList.add('lv5', 't5-scene', 'play'); hud.reset(); this.listen();
  }
  start() { const names = ['opening', 'crew', 'harvester']; if (this.at >= 3) this.scene('end'); else if (this.again) this.task(TASKS[this.at]); else this.scene(names[this.at]); }
  stop() {
    this.dead = true; const v = this.view; body.classList.remove('lv5', 't5-scene', 'play', 'danger'); $('tDrill').textContent = 'Drill'; if (!v || !this.cast) return;
    for (const n in this.cast) this.cast[n].root.traverse(o => { o.skeleton?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); }); v.hidePlayer = this.old.hide; v.dip = v.shake = 0; v.snap = true; if (this.old.world) v.setWorld(this.old.world);
  }
  pause() { this.clear(); }
  resize() {}

  // ---------- input ----------
  clear() { this.key = {}; this.once = {}; Object.assign(this.stick, { x: 0, y: 0, id: null }); this.look = null; $('stick').firstElementChild.style.transform = ''; }
  listen() {
    const on = this.ctx.listen, c = this.ctx.canvas, st = this.stick, MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', ArrowLeft: 'tl', ArrowRight: 'tr', ShiftLeft: 'soft', ShiftRight: 'soft', KeyE: 'use', Space: 'leap' };
    on(window, 'keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('button')) return; const k = MAP[e.code]; if (k) e.preventDefault(); if (this.shots) { if (!e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter')) this.skip(); return; } if (k) this.key[k] = true; if (!e.repeat && e.code === 'Space') this.once.leap = true; if (!e.repeat && e.code === 'KeyQ') this.once.knock = true; });
    on(window, 'keyup', e => { const k = MAP[e.code]; if (k) this.key[k] = false; });
    on(c, 'pointerdown', e => { if (e.pointerType === 'touch' && !this.touch) { this.touch = true; body.classList.add('touch'); } if (this.shots) return this.skip(); if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && st.id === null) Object.assign(st, { id: e.pointerId, ox: e.clientX, oy: e.clientY }); else this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { c.setPointerCapture(e.pointerId); } catch {} });
    on(c, 'pointermove', e => {
      if (e.pointerId === st.id) { let x = (e.clientX - st.ox) / 52, y = (e.clientY - st.oy) / 52; const l = Math.max(1, Math.hypot(x, y)); st.x = x /= l; st.y = y /= l; $('stick').firstElementChild.style.transform = `translate(${x * 37}px,${y * 37}px)`; }
      else if (this.look?.id === e.pointerId) { const k = e.pointerType === 'touch' ? 0.007 : 0.005, q = this.look; this.yaw -= (e.clientX - q.x) * k; this.pitch = clamp(this.pitch + (e.clientY - q.y) * k * 0.7, 0.06, 0.95); q.x = e.clientX; q.y = e.clientY; this.idle = 0; }
    });
    for (const n of ['pointerup', 'pointercancel']) on(c, n, e => { if (e.pointerId === st.id) { Object.assign(st, { x: 0, y: 0, id: null }); $('stick').firstElementChild.style.transform = ''; } if (this.look?.id === e.pointerId) this.look = null; });
    const pad = (id, down, up) => { on($(id), 'pointerdown', e => { e.preventDefault(); down(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) on($(id), n, () => up?.()); };
    pad('tDrill', () => this.key.use = true, () => this.key.use = false); pad('tLeap', () => this.key.leap = this.once.leap = true, () => this.key.leap = false); pad('tKnock', () => this.once.knock = true);
  }
  input(dt) {
    const k = this.key, s = this.stick, p = this.run.p, b = v => v ? 1 : 0, side = b(k.right) - b(k.left) + s.x, fwd = b(k.up) - b(k.down) - s.y, turn = b(k.tl) - b(k.tr); if (turn) { this.yaw += turn * dt * 2.2; this.idle = 0.6; }
    this.idle += dt; if (this.idle > 1.3 && p.speed > 1 && p.leap <= 0 && fwd > -0.2) this.yaw += Math.atan2(Math.sin(p.face - this.yaw), Math.cos(p.face - this.yaw)) * Math.min(1, dt * 0.9);
    const sn = Math.sin(this.yaw), c = Math.cos(this.yaw), i = { mx: sn * fwd - c * side, mz: c * fwd + sn * side, soft: k.soft, use: k.use, leap: this.once.leap, leapHold: k.leap, knock: this.once.knock }; this.once = {}; return i;
  }

  // ---------- scenes ----------
  scene(name) {
    const S = script(name, { spared: this.ctx.story.story.spared !== false, tally: this.tally, points: count(this.tally).total }), at = PLACES[S.place]; this.name = name; this.shots = S.shots; this.shot = -1; this.run = null; this.after = false; body.classList.add('t5-scene'); body.classList.remove('danger'); $('t5-next').textContent = this.touch ? 'Tap to go on' : 'Space to go on'; this.clear();
    const r = this.stage = new Debt(this.W, S.place === 'post' ? 'harvester' : 'water'); r.sky = [S.sky, S.sky, 1]; r.w.alert = 0; this.set.show(S.place === 'post' ? 'harvester' : S.place === 'camp' ? 'camp' : 'home'); this.set.fill(S.pool || 0.12); this.where = {};
    for (const [n, q] of Object.entries({ ...at, ...S.extra })) { if (S.only && !S.only.includes(n)) continue; if (n === 'you') { r.put(q[0], q[1], q[2]); continue; } this.where[n] = q; } for (const n in this.cast) { this.cast[n].root.visible = !!this.where[n]; this.cast[n].fresh = true; }
    r.placeWorm(2.2, 230); this.view.clearSteps(); this.view.snap = true; this.next(); if (name === 'opening' && !this.live) { this.live = true; } else this.ctx.fade(0, 0.6);
  }
  skip() { if (this.busy || this.shotT < 0.35) return; this.next(); }
  next() {
    const s = this.shots[++this.shot]; if (!s) { this.shot--; this.leaveScene(); return; } this.shotT = 0; this.shotLen = s.line ? 2.4 + s.line.length * 0.062 : 3.4; this.ctx.say(s.who, s.line || '', 99);
  }
  async leaveScene() {
    if (this.busy) return; this.busy = true; await this.ctx.fade(1, 0.5); this.busy = false; if (this.dead) return; this.ctx.say();
    const go = { opening: () => this.task('water'), crew: () => this.scene('crewGo'), crewGo: () => this.task('crew'), harvester: () => this.scene('harvesterGo'), harvesterGo: () => this.task('harvester'), end: () => this.finish() }[this.name]; go();
  }
  tickScene(dt) {
    const s = this.shots[this.shot], r = this.stage, k = Math.min(1, (this.shotT += dt) / this.shotLen), e = k * (2 - k); if (this.shotT > this.shotLen) this.next(); if (!this.shots) return;
    r.t += dt; if (r.lights.length) { r.stepLights(dt); this.set.raid(r, dt, 0, this.view.dust); }
    for (const n in this.where) { const [x, z, f] = this.where[n], talk = s.who?.toLowerCase() === n && this.shotT < this.shotLen - 1.2; this.person(n, dt, x, z, f, talk ? 'talk' : 'stand'); }
    const h = (q, w = 1) => V(q[0] + (s.drift?.[0] || 0) * e * w, q[1] + (s.drift?.[1] || 0) * e * w, q[2] + (s.drift?.[2] || 0) * e * w), H = this.W.height.bind(this.W), c = h(s.cam), l = h(s.look, 0), tall = this.view.cam.aspect < 0.8 ? 1.45 : 1; c.y += H(s.cam[0], s.cam[2]); l.y += H(s.look[0], s.look[2]); c.y = Math.max(c.y, H(c.x, c.z) + 0.6);
    this.view.hidePlayer = s.fov < 34; // out of the way of a close-up
    this.draw(r, dt, () => ({ pos: c, look: l, fov: s.fov * tall }));
  }
  person(n, dt, x, z, face, act, sp = 0) {
    const b = this.cast[n], t = U.uTime.value + n.length * 3 + n.charCodeAt(0), p = structuredClone(STAND), br = Math.sin(t * 1.5) * 0.008; b.root.visible = true; p.hip[1] += br; p.R = [-0.21, 0.98 + br, 0.16]; p.L = [0.21, 0.97 + br, 0.15];
    if (n === 'ysra') { p.lean = 0.2; p.nod = -0.12; } if (act === 'talk') { p.R = [-0.2 + 0.05 * Math.sin(t * 2.1), 1.18 + 0.07 * Math.sin(t * 2.9), 0.32 + 0.04 * Math.sin(t * 1.7)]; p.nod += 0.05 * Math.sin(t * 3.3); p.twist = 0.08 * Math.sin(t * 1.3); }
    if (act === 'walk') { const q = t * lerp(5, 10, clamp(sp / 8)), a = clamp(sp / 6) * 0.24 + 0.05, s = Math.sin(q); p.lean = 0.05 + sp * 0.035; p.R = [-0.24, 1 + 0.06 * Math.abs(s), 0.06 + a * s]; p.L = [0.24, 1 + 0.06 * Math.abs(s), 0.06 - a * s]; p.twist = 0.12 * s * clamp(sp / 6); if (n === 'kest') { p.roll = 0.09 * s; p.L = [0.16, 1.02, 0.1]; } }
    if (act === 'low') { p.hip[1] -= 0.3; p.lean = 0.42; p.R = [-0.2, 0.62, 0.26]; p.L = [0.2, 0.62, 0.26]; } b.toward(act === 'down' ? ACT.fallen : p, act === 'walk' ? 16 : 7, dt); b.frame(dt, x, this.ground(x, z), z, face, this.ground);
  }
  // The game's own frame, with a camera of ours on top.
  draw(run, dt, shot) {
    const v = this.view, c = v.cam; v.mute = true; v.frame(run, dt, { title: false, yaw: this.yaw, pitch: this.pitch }); v.mute = false; const s = shot?.();
    if (s) { c.position.copy(s.pos); c.lookAt(s.look); if (Math.abs(c.fov - s.fov) > 0.01) { c.fov = v.fov = s.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); v.sky.dome.position.copy(c.position); v.sky.set(run.dusk, s.look); }
    if (this.noDraw) return; v.land.frame(run, dt, s ? s.look : run.p, v.post); v.post.render(v.scene, c, U.uSunDir.value, v.sky.exposure, U.uNight.value, U.uTime.value);
  }

  // ---------- tasks ----------
  task(name) {
    this.shots = null; this.live = true; this.name = name; const r = this.run = new Debt(this.W, name); this.over = 0; this.film = 0; this.filmed = false; this.filmA = null; this.broken = 0; this.told = {}; this.stepD = this.humT = 0; this.set.show(name); this.set.fill(name === 'water' ? 0.12 : Math.max(0.3, this.tally.water.water / 40)); this.set.posts.forEach(p => { p.fall = 0; p.rotation.z = 0; }); this.set.harvester.frame(0, { work: 1, broken: 0 });
    for (const n in this.cast) { this.cast[n].root.visible = false; this.cast[n].fresh = true; } this.extras = name === 'water' ? { ysra: [AT.elder.x, AT.elder.z, 1.3], sela: PLACES.basin.sela } : name === 'crew' ? { sela: PLACES.camp.sela } : { sela: PLACES.post.sela };
    const w = this.view; w.hidePlayer = false; w.clearSteps(); w.snap = true; this.yaw = r.p.face; this.pitch = 0.34; this.idle = 9; hud.reset(); this.gauges.task(name); body.classList.remove('t5-scene'); this.clear(); this.ctx.fade(0, 0.6); this.ctx.canvas.focus?.();
    this.ctx.toast({ water: 'The far well. Fill the skins', crew: 'Find the truck, west across the sand', harvester: 'Cut the four hush posts' }[name], '', 3.6);
  }
  tell(id, who, line, secs = 5) { if (this.told[id]) return; this.told[id] = 1; this.ctx.say(who, line, secs); }
  events() {
    const r = this.run, w = r.w, p = r.p, v = this.view, T = this.ctx.toast, near = o => clamp(1 - Math.hypot(o.x - p.x, o.z - p.z) / 130);
    for (const e of r.events) {
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (e.type === 'breach') { v.burst(w.sx, w.sz, 1); v.shake = Math.max(v.shake, 1.25 * near({ x: w.sx, z: w.sz })); } if (e.type === 'crash') { v.burst(e.x, e.z, 0.8); v.shake = Math.max(v.shake, 1.1 * near(e)); } if (e.type === 'leap' || e.type === 'land') v.thud(p.x, p.z, p.face, e.impact || 0.7, e.type === 'land');
      if (e.type !== 'breach' || d < 150) A.sfx[e.type]?.(e);
      if (e.type === 'hunt') { T(r.loud ? 'It hears the harvester' : this.name === 'crew' && r.found ? 'It heard you. Make them wait, or go soft' : 'It heard you. Reach rock, or go soft', 'bad'); } if (e.type === 'strike' && d < 45) T('Get out of the ring', 'bad', 1.4); if (e.type === 'fooled') T('It swallowed the knocker', 'good'); if (e.type === 'dodged') T('Close call', 'good'); if (e.type === 'edge') T('Nothing lives past here');
      if (e.type === 'used') this.used(e); if (e.type === 'splash') T('The shock spilled some water', 'bad'); if (e.type === 'follow' && this.told.found) { T('They follow you'); A.tone(520, 620, 0.12, 0.1, 'triangle'); } if (e.type === 'stay') { T('They hold still'); A.tone(620, 460, 0.14, 0.1, 'triangle'); }
      if (e.type === 'trip') { T(`${e.c.name} fell`, 'bad', 1.5); A.sfx.land({ impact: 0.6 }); } if (e.type === 'taken') { T(`It took ${e.c.name}`, 'bad', 3); A.sfx.eaten(); } if (e.type === 'safe') { T(`${e.c.name} is safe`, 'good'); A.tone(520, 780, 0.4, 0.14, 'triangle'); }
      if (e.type === 'cut' && e.left) { T(`${e.left} post${e.left > 1 ? 's' : ''} left. A light is coming`, 'good'); if (e.left === 3) this.tell('horn', 'Sela', 'The horn is on the hull, if you mean to use it.'); }
      if (e.type === 'roar') { T('It roars for the whole desert. Run', 'bad', 4); v.shake = 0.7; A.tone(58, 44, 3.5, 0.7, 'sawtooth'); A.hiss(600, 90, 3, 0.6); }
      if (e.type === 'alarm' && !r.loud) { T('They have seen you', 'bad'); A.tone(620, 880, 0.35, 0.16, 'square'); A.tone(620, 880, 0.35, 0.16, 'square'); } if (e.type === 'lostyou') T('They lost you', 'good');
      if (e.type === 'shot' || e.type === 'miss') { const n = [...r.lights].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; this.set.guards[n.i].fire = 0.4; for (let i = 0; i < 5; i++) A.tone(260, 70, 0.08, 0.2, 'square', i * 0.06); for (let i = 0; i < 26; i++) { const a = R() * 6.28, q = 1 + R() * 2; v.dust.add(p.x + Math.cos(a) * q, this.ground(p.x, p.z) + 0.1, p.z + Math.sin(a) * q, Math.cos(a), 2 + R() * 4, Math.sin(a), 0.05 + 0.08 * R(), 0.8, { grav: 12, grow: 0, op: 1, kind: i % 6 ? 1 : 4 }); } if (e.type === 'shot') { this.gauges.hurt = 1; v.shake = 0.6; A.sfx.land({ impact: 1.2 }); T(r.hp > 1 ? 'You are hit. Get under the hull' : 'One more will end you', 'bad'); } }
      if (e.type === 'won') { if (this.name === 'harvester') { this.film = 0.001; this.ctx.toast('', '', 0.01); body.classList.add('t5-scene'); $('t5-next').textContent = ''; } else { this.over = 1.8; A.sfx.home(); } } if (e.type === 'lost') this.over = 1.8; if (e.type === 'eaten') { this.over = 3; }
    }
    r.events.length = 0;
  }
  used(e) {
    const T = this.ctx.toast, r = this.run; A.sfx.throw();
    if (e.id === 'fill') { this.pour(); T('Forty measures. Walk them home', 'good', 3); } if (e.id === 'give') { this.pour(); this.tell('gave', 'Ysra', 'Heavy skins, and you stopped. Go softly, water-bearer.'); } if (e.id === 'pour') { this.pour(); T(`${Math.floor(r.p.haul)} measures poured`, 'good', 3); }
    if (e.id === 'find') { this.tell('found', 'Dov', 'We heard it circle all afternoon. Tell us when to walk, and when to stop.', 5.5); T('Lead them back to the camp', 'good', 3); }
    if (e.id === 'cut') { A.tone(1300, 300, 0.35, 0.25, 'triangle'); A.hiss(3000, 200, 0.4, 0.4); } if (e.id === 'horn') { A.tone(196, 196, 1.6, 0.4, 'sawtooth'); A.tone(147, 147, 1.6, 0.35, 'sawtooth'); T('The workers run. So should you', 'bad', 3); }
  }
  pour() { for (let i = 0; i < 6; i++) A.tone(700 + R() * 500, 300 + R() * 200, 0.12, 0.07, 'sine', i * 0.07); A.hiss(2400, 700, 0.6, 0.12); }
  prompt() {
    const r = this.run, w = r.w, p = r.p, E = this.touch ? 'Hold Use' : 'Hold <kbd>E</kbd>', e = this.touch ? 'Tap Use' : '<kbd>E</kbd>'; let s = '';
    if (r.state !== 'play') s = ''; else if (w.state === 'strike' && Math.hypot(w.sx - p.x, w.sz - p.z) < 16) s = p.leapCd > 0 ? '' : this.touch ? 'Tap Leap' : 'Leap with <kbd>Space</kbd>. Hold it to go further';
    else if (r.spot && r.spot.id !== 'find') s = `${E} to ${r.spot.say}`; else if (this.name === 'crew' && r.found && (w.state !== 'prowl' || r.t < 200)) s = `${e} ${this.touch ? 'to make' : 'makes'} them ${r.leading ? 'wait' : 'follow'}`;
    else if (this.name === 'water' && r.filled && r.slosh > 0.45) s = this.touch ? 'Push the stick gently to settle the water' : 'Hold <kbd>Shift</kbd> to settle the water'; else if (this.name === 'harvester' && r.alarm > 0) s = 'Get under the hull, or outrun the light'; const q = $('prompt'); if (q.dataset.s !== s) { q.dataset.s = s; q.innerHTML = s; }
  }
  tickTask(dt) {
    const r = this.run, v = this.view, slow = this.film ? 0.6 : 1, sd = dt * slow, n = Math.max(1, Math.ceil(sd / 0.017)), inp = r.state === 'play' ? this.input(dt) : { ...none }; for (let i = 0; i < n; i++) { r.step(sd / n, inp); inp.leap = inp.knock = false; } this.events();
    for (const k in this.extras) { const [x, z, f] = this.extras[k], near = Math.hypot(x - r.p.x, z - r.p.z); this.cast[k].root.visible = near < 90 && !this.film; if (near < 90 && !this.film) this.person(k, dt, x, z, near < 14 ? Math.atan2(r.p.x - x, r.p.z - z) : f, 'stand'); }
    if (this.name === 'water' && r.filled && !r.gave && Math.hypot(r.p.x - AT.elder.x, r.p.z - AT.elder.z) < 22) this.tell('elder', 'Old woman', 'You, with the full skins. It is a long way to the basin, and longer at my age.', 6);
    if (this.name === 'crew') for (const c of r.crew) { const k = c.name.toLowerCase(); if (c.state === 'dead') { this.cast[k].root.visible = false; continue; } const hush = c.state === 'wait' && r.found; this.person(k, sd, c.x, c.z, c.face, c.down > 0 ? 'down' : c.speed > 0.35 ? 'walk' : hush ? 'low' : 'stand', c.speed); if (c.speed > 5 && R() < 0.3) v.dust.add(c.x, this.ground(c.x, c.z) + 0.1, c.z, 0, 0.5, 0, 0.5, 1.1, { grav: 0.2, grow: 2.2, op: 0.18 }); }
    if (r.wrecked) this.wreck(sd); if (this.name === 'harvester') { this.set.raid(r, sd, this.broken, v.dust); this.humT -= dt; const d = Math.hypot(r.p.x - AT.harvester.x, r.p.z - AT.harvester.z); if (this.humT < 0 && !r.wrecked) { this.humT = 0.62; const k = clamp(1 - d / 120) * (r.loud ? 1 : 0.35); A.tone(64, 40, 0.4, 0.05 + 0.5 * k); A.hiss(500, 120, 0.25, 0.02 + 0.2 * k); } }
    A.mood(r, r.state === 'play'); this.stepD += r.p.speed * sd; if (this.stepD > 2.4) { this.stepD = 0; if (!r.p.soft && r.p.lift === 0) A.sfx.step(); } if (r.busy && R() < dt * 9) r.spot?.id === 'cut' ? A.hiss(4200, 1500, 0.09, 0.12) : r.spot?.id !== 'horn' && A.tone(500 + R() * 600, 300, 0.1, 0.05);
    this.draw(r, sd, this.film ? () => this.filmShot(dt) : () => this.clearView(r.p)); if (!this.film) { hud.draw(r, this.yaw, dt); this.gauges.draw(r, this.yaw, dt); this.prompt(); }
    if (this.over && (this.over -= dt) <= 0) { this.over = 0; r.state === 'won' ? this.won() : this.lost(); }
  }
  // Keep the camera out of the harvester and the truck.
  clearView(p) {
    const c = this.view.cam, H = this.W.height, w = this.run.w, big = w.state === 'breach' && Math.hypot(w.x - p.x, w.z - p.z) < 90, lead = this.name === 'crew' && this.run.found && !big ? 1 : 0, from = V(p.x, H(p.x, p.z) + 2 + p.lift * 0.6, p.z), o = c.position.clone(); let k = 1;
    this.back = lerp(this.back || 0, lead, 0.03); o.sub(from).multiplyScalar(1 + 0.55 * this.back).add(from); o.y = Math.max(o.y + 0.8 * this.back, H(o.x, o.z) + 1.3); // further back while leading, so the crew stay in the picture
    const walls = this.run.wrecked ? [] : this.run.solids.map(s => ({ s, top: H(s.x, s.z) + (this.name === 'crew' ? 3.4 : 11), sn: Math.sin(s.face), cs: Math.cos(s.face) })), stones = this.W.spires.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < 24);
    const inside = q => walls.some(({ s, top, sn, cs }) => { const dx = q.x - s.x, dz = q.z - s.z; return q.y < top && Math.abs(dx * cs - dz * sn) < s.w + 0.45 && Math.abs(dx * sn + dz * cs) < s.l + 0.45; }) || stones.some(s => Math.hypot(q.x - s.x, q.z - s.z) < s.r * 1.12 && q.y < H(s.x, s.z) + s.h * 1.1);
    if (!big) for (let t = 0.06; t <= 1; t += 0.04) if (inside(from.clone().lerp(o, t))) { k = Math.max(0.2, t - 0.06); break; }
    this.pull = k < (this.pull ?? 1) ? lerp(this.pull ?? 1, k, 0.3) : lerp(this.pull ?? 1, k, 0.05); if (this.pull > 0.98 && this.back < 0.01) return null; const pos = from.clone().lerp(o, this.pull); const near = 1 - this.pull; const s0 = this.run.solids[0], nose = this.name === 'harvester' && (p.x - s0.x) * Math.sin(s0.face) + (p.z - s0.z) * Math.cos(s0.face) > 12.3; pos.y += near * (nose ? 5 : 1.5); return { pos, look: this.view.look.clone().lerp(V(p.x + Math.sin(this.yaw) * 1.5, from.y - 1.1, p.z + Math.cos(this.yaw) * 1.5), near * 0.8), fov: c.fov };
  }
  // The worm takes the harvester: it comes up under the drum, the hull breaks in two and goes down.
  wreck(dt) {
    const was = this.broken, k = this.broken = Math.min(1, was + dt / 4.2), H = AT.harvester, D = this.view.dust, y = this.W.height(H.x, H.z), boom = (x, h, z, n) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, v = 3 + 11 * R(); D.add(x, y + h, z, Math.cos(a) * v, 3 + R() * 13, Math.sin(a) * v, i % 3 ? 0.18 + 0.25 * R() : 2.5 + 2 * R(), i % 3 ? 0.9 + R() : 1.8 + R(), i % 3 ? { grav: 12, grow: -0.1, op: 1, kind: 4, drag: 0.4 } : { grav: -0.6, grow: 2, op: 0.4, kind: 3, drag: 1 }); } A.hiss(1500, 60, 1.6, 0.8); A.tone(90, 26, 1.2, 0.7); this.view.shake = Math.max(this.view.shake, 0.8); };
    for (const [t, x, h, z] of [[0.02, 0, 4, 2], [0.2, 4, 7, -6], [0.38, -4, 6, 7], [0.62, 1, 4, -2]]) if (was < t && k >= t) { const q = local(H, x, z); boom(q.x, h, q.z, 70); }
    if (k < 1) for (let i = 0; i < 4; i++) { const a = R() * 6.28, r = 9 + 5 * R(); D.add(H.x + Math.cos(a) * r, y + 0.5, H.z + Math.sin(a) * r, -Math.cos(a) * 3, 1 + 3 * R(), -Math.sin(a) * 3, 2 + R() * 2, 2, { grav: 1, grow: 1.8, op: 0.3 }); }
  }
  filmShot(dt) {
    const t = this.film += dt, H = AT.harvester, y = this.W.height(H.x, H.z), a = (this.filmA ??= Math.atan2(this.run.p.x - H.x, this.run.p.z - H.z)) + 0.25 + t * 0.035, d = 47 - t * 0.9, x = H.x + Math.sin(a) * d, z = H.z + Math.cos(a) * d, s = this.ctx.calm ? 0 : this.view.shake * 0.5, j = U.uTime.value * 34;
    if (t > 8.2 && !this.filmed) { this.filmed = true; this.over = 0.01; } return { pos: V(x + Math.sin(j) * s, Math.max(this.W.height(x, z) + 2.2, y + 4) + Math.sin(j * 1.3) * s, z), look: V(H.x, y + lerp(6, 9, clamp(t / 2)) - 4 * clamp((t - 4.5) / 3), H.z), fov: 50 };
  }
  async won() {
    const r = this.run; Object.assign(this.tally, { [this.name]: r.tally }); if (this.name === 'crew') this.tally.saved = r.crew.filter(c => c.state === 'safe').map(c => c.name.toLowerCase()); this.at++; this.ctx.check({ at: this.at, tally: this.tally });
    this.busy = true; await this.ctx.fade(1, 0.7); this.busy = false; if (this.dead) return; this.film = 0; this.filmA = null; this.scene([, 'crew', 'harvester', 'end'][this.at]);
  }
  async lost() { const r = this.run, [title, text] = FAIL[r.how] || FAIL.eaten; this.busy = true; await this.ctx.fade(1, 0.6); if (this.dead) return; this.ctx.check({ at: this.at, tally: this.tally, again: true }); this.ctx.fail({ title, text }); }
  finish() {
    const n = count(this.tally), { water, crew, harvester: h } = this.tally, all = crew.crew === 3, some = `${crew.crew} of a stranded crew of three`;
    const legend = h.clean ? { real: `Cut four hush posts without being hit and fed a harvester to the worm`, told: 'the Quiet One whispered to a Karth machine, and the desert closed its mouth over it.' } : all ? { real: 'Walked a stranded crew of three home at night', told: 'the Quiet One led thirty people over open sand in the dark, and the worm walked beside them like a dog.' } : { real: `Brought home ${water.water} measures of water and ${some}`, told: 'the Quiet One carried a whole well home on one shoulder and fed a harvester to the worm for its supper.' };
    this.finished = true; this.ctx.done({ title: 'Joren’s debts are paid', text: n.total >= 8 ? 'The clan has stopped watching your hands and started watching the horizon with you.' : 'The clan lets you stay. Trust will take longer.', stats: [[water.water, 'measures carried'], [`${crew.crew} of 3`, 'crew saved'], [h.warned ? 'Yes' : 'No', 'workers warned']], trust: Math.round(n.total * 2.5), water: Math.round(water.water / 4), legend, data: { crew: crew.crew, gaveWater: !!water.gave, warnedCrew: !!h.warned } });
  }
  tick(dt) { if (this.dead || this.finished) return; if (this.shots) this.tickScene(dt); else if (this.run) this.tickTask(dt); }
}
