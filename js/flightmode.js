// Runs a flight from takeoff to landing: input, cut scenes, on-screen instruments, results.
import * as THREE from 'three';
import { V, clamp, lerp, smooth } from './gl.js';
import { MILESTONES, F } from './config.js';
import { save, store } from './save.js';
import { makeCourse, ZONES } from './course.js';
import { PERKS, records } from './races.js';
import { HTML as RACES_HTML } from './raceui.js';
import { RaceMode } from './racemode.js';
import { Flight } from './flight.js';
import { FlightView } from './flightview.js';
import * as sound from './flightaudio.js';
const body = document.body, $ = id => document.getElementById(id), goals = MILESTONES[1].goals;
const HTML = `<div id="fhud">
  <div id="fleft"><b id="fspice">0</b><span id="fspiceT">spice aboard</span><i><u id="fhull"></u></i><em id="fhullT">Hull</em></div>
  <div id="fway"><i><u id="fgo"></u></i><span id="fdist"></span></div>
  <div id="fcorner"><button id="fpauseBtn" type="button">Pause</button></div>
  <div id="ftoast" role="status"></div><p id="fprompt"></p>
  <div id="fradar"><canvas id="fmap" aria-hidden="true"></canvas><span id="flab"></span></div>
  <div id="fkit"><div id="fboost"><i><u></u></i></div><span id="kB"><kbd>Shift</kbd> Speed, <kbd>S</kbd> dives</span><span id="kX"><kbd>X</kbd> Hard brake</span><span id="kR"><kbd>Space</kbd> Roll</span><span id="kF"><kbd>F</kbd> Missiles <b id="fms">4</b></span><span id="kQ"><kbd>Q</kbd> Flares <b id="ffl">4</b></span><span id="kK"><kbd>E</kbd> Knocker <b id="fkn">2</b></span></div>
  <div id="fstick"><i></i></div><div id="fpads"><button id="ftF" type="button">Fire</button><button id="ftQ" type="button">Flares</button><button id="ftX" type="button">Brake</button><button id="ftK" type="button">Knocker</button><button id="ftR" type="button">Roll</button><button id="ftB" type="button">Tuck</button></div>
  <div id="fsight"><svg viewBox="-50 -50 100 100"><path d="M-40-22V-40H-22M22-40H40V-22M40 22V40H22M-22 40H-40V22"/><circle r="30" pathLength="100"/></svg></div><div id="fwarn"><b></b></div>
  <div id="fpts" aria-hidden="true"></div><div id="fperks"></div><div id="fhurt"></div></div>
  <div id="bars"><i></i><i></i><p id="cap2"></p><button id="skip" type="button">Skip</button></div><div id="fwhite"></div>
  <div id="fpause" hidden><div><h2>Paused</h2><p id="fkeys"></p><button id="fresume" type="button">Keep flying</button><button id="fquit" type="button">Turn back to camp</button></div></div>
  <div id="fend" hidden><div><h2 id="feT"></h2><p id="feS"></p><div id="feN"></div><ul id="feG"></ul><div id="feBoard"></div><button id="fnext" type="button" hidden>Next course</button><button id="fagain" type="button">Fly again</button><button id="fcamp" type="button">Back to camp</button></div></div>`;
export const FLYKEYS = '<kbd>W A S D</kbd> or arrows: climb, dive, steer<br><kbd>Shift</kbd> speed &ensp;<kbd>Shift</kbd> and <kbd>S</kbd> nose dive<br><kbd>X</kbd> hard brake &ensp;<kbd>Space</kbd> roll &ensp;<kbd>C</kbd> look back<br><kbd>F</kbd> or click: missile &ensp;<kbd>Q</kbd> flares &ensp;<kbd>E</kbd> knocker';
const FTKEYS = 'Left stick climbs, dives and steers. Tuck for speed, and push the stick down to dive. Brake makes raiders fly past. Fire when the sight locks. Flares fool missiles.';
const ease = x => smooth(0, 1, x);

export class FlightMode {
  constructor(view, { world, idle, done, storm, crash }) {
    this.view = view; this.hooks = { world, idle, done, storm, crash }; this.on = false; this.fv = new FlightView(view); document.body.insertAdjacentHTML('beforeend', HTML + RACES_HTML); this.Z = ZONES; this.race = null; this.key = {}; this.once = {}; this.stick = { x: 0, y: 0, id: null }; this.input(); this.touch = matchMedia('(pointer:coarse)').matches; save.fly ||= { runs: 0, best: 0, goals: {}, seen: false }; save.fly.learn ||= {};
  }
  // cargo: spice from the run just finished, or 0 for a paid contract
  // race: true opens the course screen; with a course id it flies that one
  start({ cargo = 0, quick = false, race = false, course = null } = {}) {
    if (race) { if (course) this.startRace(course); else this.openRaces(); return; } this.race = null; this.Z = ZONES; body.classList.remove('race'); $('fspiceT').textContent = 'spice aboard'; $('fhullT').textContent = 'Hull'; $('fhullT').dataset.c = ''; $('fpts').innerHTML = $('fperks').innerHTML = $('feBoard').innerHTML = ''; $('fquit').textContent = 'Turn back to camp'; $('fcamp').textContent = 'Back to camp'; $('fnext').hidden = true;
    const W = this.hooks.world(); if (!this.course || this.course.name !== W.name) { this.course = makeCourse(W); } this.fv.load(this.course); this.haul = cargo; this.on = true; this.paused = false; this.over = 0; this.fired = {}; body.classList.add('fly'); body.classList.toggle('touch', this.touch); $('fend').hidden = $('fpause').hidden = true; this.toastT = 0; $('ftoast').className = ''; $('fprompt').innerHTML = ''; this.clear(); sound.start();
    this.quick = quick; if (quick) this.launch(this.Z.chase - 130); else this.takeoff(); $('world').focus();
  }
  opts() { const g = save.fly.goals, m = save.goals; return { cargo: this.haul || F.contract, hull: 10 * ['dodge', 'fool', 'greed', 'big'].filter(k => m[k]).length, tuned: !!m.home, knocks: 2 + (save.up.decoy || 0) }; }

  // ---------- scene 1: load up and lift off from camp ----------
  takeoff() {
    this.stage = 'takeoff'; this.st = 0; this.run = this.hooks.idle(); this.view.hidePlayer = false; this.view.snap = true; this.view.setTitle?.(); const c = this.view.camp, f = c.flyer; this.home = { p: f.position.clone(), r: f.rotation.clone() }; this.bars(true, this.haul ? `${this.haul} spice to sell beyond the storm` : 'A paid contract: sixty spice, beyond the storm'); this.warmed = false; Object.assign(this.run.p, { x: 13, z: 8.5, haul: 60, vx: 0, vz: 0 }); this.white(0);
  }
  takeoffFrame(dt) {
    const v = this.view, r = this.run, p = r.p, craft = v.camp.craft, g = craft.group, H = this.home, W = v.world; this.st += dt; const t = this.st, D = v.dust; if (!this.warmed && t > 0.4) { this.warmed = true; this.fv.warm(); }
    const dx = H.p.x + 2 - p.x, dz = H.p.z + 1.4 - p.z, d = Math.hypot(dx, dz), aboard = d < 0.6 || t > 2.5; if (!aboard) { p.face = Math.atan2(dx, dz); p.speed = 6.2; p.x += dx / d * 6.2 * dt; p.z += dz / d * 6.2 * dt; } else p.speed = 0; v.hidePlayer = aboard; p.haul = r.cap * 0.6; r.t += dt;
    const spin = clamp((t - 2.5) / 2), rise = ease((t - 4.4) / 3.6), go = Math.max(0, t - 5.3), h = H.r.y, fx = Math.sin(h), fz = Math.cos(h); craft.frame(dt, { beat: t > 2.5 ? 1 + spin * 9 : 0, tuck: t > 2.4 ? 0 : 0.35, legs: t > 5.4 ? 1 : 0, heat: spin * 0.4 + clamp(go) * 0.6, load: aboard ? 1 : 0.03 });
    g.position.set(H.p.x + fx * go * go * 7, H.p.y + rise * 11 + go * go * 0.9, H.p.z + fz * go * go * 7); g.rotation.set(clamp(go * 0.3, 0, 0.24), h, Math.sin(t * 5) * 0.02 * rise);
    if (spin > 0.2 && rise < 0.95) for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, q = 2 + Math.random() * 4, x = H.p.x + Math.cos(a) * q, z = H.p.z + Math.sin(a) * q; D.add(x, W.height(x, z) + 0.3, z, Math.cos(a) * 13 * spin, 0.8 + Math.random() * 1.5, Math.sin(a) * 13 * spin, 1.1, 1.8, { grav: -0.1, grow: 3, op: 0.3 * spin * (1 - rise), drag: 1.3 }); }
    v.mute = true; v.frame(r, dt, { title: false, yaw: 0, pitch: 0.3 }); v.mute = false;
    const c = v.cam, at = (x, y, z) => V(x, Math.max(y, W.height(x, z) + 0.7), z), y0 = W.height(H.p.x, H.p.z), T = g.position; let pos, look, fov = 42;
    if (t < 2.5) { const k = t / 2.5; pos = at(H.p.x - 4.5 - k * 0.8, y0 + 1.5, H.p.z + 11); look = V(lerp(p.x, H.p.x + 1, 0.45), y0 + 2.2, lerp(p.z, H.p.z, 0.5)); fov = 46; } else if (t < 4.7) { const k = (t - 2.5) / 2.2; pos = at(H.p.x + 8.5 - k, y0 + 1.2 + k, H.p.z + 5.5 + k * 1.5); look = V(H.p.x, y0 + 2.6, H.p.z - 0.5); } else { const k = t - 4.7; pos = at(H.p.x + fx * 26 + 7, y0 + 2.4, H.p.z + fz * 26 + 3); look = V(T.x, T.y + 0.5, T.z); fov = 44 + k * 3; }
    c.fov = fov; c.position.copy(pos); const sh = spin * (1 - rise) * 0.05; c.position.x += Math.sin(t * 60) * sh; c.position.y += Math.sin(t * 73) * sh; c.lookAt(look); c.updateProjectionMatrix(); c.updateMatrixWorld(); v.sky.dome.position.copy(c.position); this.render(v, dt);
    sound.frame({ beat: 1 + spin * 9, heat: clamp(go), level: spin }); if (t > 5.4 && !this.fired.up) { this.fired.up = true; sound.sfx.whoosh(); }
    const prep = this.fv.work(t > 7.4 ? 40 : 7); this.white(clamp((t - 7) / 0.7)); if (t > 7.9 && prep >= 1) { this.endTakeoff(); this.launch(0); }
  }
  render(v) { v.land.frame(this.run, 0.016, this.run.p, v.post); v.post.render(v.scene, v.cam, v.sunDir || new THREE.Vector3(0.97, 0.3, 0.24).normalize(), v.sky.exposure, 0, this.st); }
  endTakeoff() { const f = this.view.camp.flyer; f.position.copy(this.home.p); f.rotation.copy(this.home.r); this.view.camp.craft.state = { beat: 0, tuck: 0.35, legs: 0, heat: 0 }; this.view.camp.craft.frame(0.001, { tuck: 0.35 }); this.view.cam.clearViewOffset(); }

  // ---------- in the air ----------
  launch(z) {
    while (this.fv.work(200) < 1); this.fv.enter(); this.view.cam.clearViewOffset(); this.stage = 'fly'; this.f = new Flight(this.course, { ...this.opts(), z }); this.whiteT = 0.9; this.bars(false); this.mood = 0; this.replay = 0; if (z > this.Z.ambush) { this.f.startChase(); this.toast('They are right behind you', 'bad'); } else this.toast('Head for the storm wall', '', 3.5); this.blips = [];
  }
  ambush() {
    this.stage = 'cine'; this.st = 0; const f = this.f, p = f.p; this.fired = {}; this.stand = V(p.x + 15, Math.max(p.y - 9, this.course.height(p.x + 15, p.z + 62) + 3), p.z + 62); f.topUp(2, true); f.raiders.forEach((r, i) => Object.assign(r, { x: p.x + (i ? -13 : 7), y: p.y + 3 + i * 3, z: p.z - 150 - i * 22, ox: i ? -13 : 7, oy: 1 + i * 3, lag: 1.5 + i * 0.3 })); this.bars(true, 'Raiders. House Karth wants the spice'); sound.sfx.sting();
  }
  cineShot(orbit) {
    const f = this.f, p = f.p, t = this.st, [r] = f.raiders, S = this.stand; if (t < 4.6) return { pos: S, look: V(p.x, p.y + 2 * ease(t - 2), p.z), fov: lerp(62, 44, ease((t - 1.6) / 1.2)) };
    if (t < 6.6) { const k = (t - 4.6) / 2, s = Math.sin(r.h), c = Math.cos(r.h), o = lerp(9, 6, k), a = lerp(12, 8, k); return { pos: V(r.x - c * o + s * a, r.y + lerp(-0.8, 1.6, k), r.z + s * o + c * a), look: V(r.x, r.y + 0.1, r.z + 0.6), fov: 44, tilt: 0.1 }; }
    const k = ease((t - 8.5) / 1.15), a = lerp(2.78, 0, k), [pos] = orbit(a, lerp(15.5, 16.5, k), lerp(2.6, 5.2, k), 0, 0), fwd = orbit(0, 0, 0, 26, 2.4)[1], back = V(p.x + 1, p.y + 1.5, p.z - 8); return { pos, look: back.lerp(fwd, k), fov: lerp(52, 64, k) };
  }
  cineFrame(dt) {
    this.st += dt; const f = this.f, t = this.st, once = (k, at, fn) => { if (t > at && !this.fired[k]) { this.fired[k] = 1; fn(); } }; once('a', 1.05, () => { sound.sfx.whoosh(); this.fv.shake = 0.5; }); once('b', 2.6, () => { sound.sfx.whoosh(); this.fv.shake = 0.9; }); once('c', 6.7, () => this.bars(true, 'They shoot at the ring. Do not be in it'));
    if (t > 7.1 && t < 8.5) { this.gun = (this.gun || 0) - dt; if (this.gun < 0) { this.gun = 0.085; const r = f.raiders[Math.random() < 0.6 ? 0 : 1]; if (r) { const s = Math.random() < 0.5 ? -1 : 1; f.rounds.push({ r, ox: r.x - f.p.x, oy: r.y - f.p.y, oz: r.z - f.p.z, tx: f.p.x + s * (5 + Math.random() * 6), ty: f.p.y + (Math.random() - 0.4) * 9, g: {}, t: 0, side: s }); sound.sfx.shot(); } } }
    if (t > 9.65) this.endCine();
  }
  endCine() { if (this.stage === 'takeoff') { this.endTakeoff(); this.launch(0); return; } if (this.stage !== 'cine') return; this.stage = 'fly'; this.bars(false); this.f.startChase(); this.fv.snap = true; save.fly.seen = true; store(); this.toast('Lose them in the storm', 'bad', 3); this.clear(); }

  tick(dt) {
    if (!this.on || this.paused) return; dt = Math.min(dt, 0.05); if (this.stage === 'menu') return; if (this.stage === 'load') return this.loadFrame(dt); if (this.stage === 'takeoff') return this.takeoffFrame(dt); if (this.stage === 'end') { this.fv.frame(this.f, dt * 0.35, {}); return; }
    const f = this.f, slow = this.stage === 'cine' && this.st > 2.6 && this.st < 3.3 ? 0.7 : f.state === 'down' ? 0.7 : !this.race && (this.replay = Math.max(0, this.replay - dt)) > 0 ? 0.3 : (this.beat = Math.max(0, (this.beat || 0) - dt)) > 0 ? 0.35 : 1, d = dt * slow, inp = this.read(), look = !this.race && this.replay > 0 && f.state === 'fly' && this.stage === 'fly', n = Math.max(1, Math.ceil(d / 0.017)); f.grace = look; for (let i = 0; i < n; i++) { f.step(d / n, inp); inp.roll = inp.knock = inp.fire = inp.flare = inp.brake = false; }
    this.events(); if (this.stage === 'cine') this.cineFrame(dt); const cine = this.stage === 'cine', p = f.p;
    this.whiteT = Math.max(0, this.whiteT - dt * 1.3); this.white(this.whiteT);
    this.fv.frame(f, d, { shot: cine ? o => this.cineShot(o) : null, back: (this.key.back || (look && this.replay > 0.15)) && !cine, fire: cine && this.st > 7.1 && this.st < 8.5 }); if (!cine) this.hud(dt);
    const busy = f.raiders.some(r => r.ring); this.mood += ((f.state !== 'fly' ? 0 : f.phase === 'calm' ? 0 : cine ? 0.35 : { open: 0.55, canyon: 0.7, flats: 0.8, storm: 1 }[f.zone] + (busy ? 0.1 : 0)) - this.mood) * Math.min(1, dt * 2); sound.frame({ beat: 10, heat: p.boosting ? 1 : 0.35, tension: this.mood, storm: smooth(this.Z.storm, this.Z.end, p.z), level: f.crashed ? 0.05 : 1 });
    if (f.state !== 'fly') { this.over += dt; if (f.state === 'home') this.white(clamp((this.over - 1.6) / 1.2) * 0.75, '#8a5a34'); if (this.over > (f.state === 'home' ? 2.9 : 3.6)) this.finish(); }
  }

  events() {
    const f = this.f, fv = this.fv, p = f.p, W = this.course, SAY = { canyon: ['Canyon. Thread the arches, they will not all make it', '', 3.6], flats: ['Deep sand. Fly low and it hears you', 'bad', 3.6], storm: [this.race?.bolts ? 'Into the storm. When it crackles, get low' : 'Into the storm. Hold on', '', 3] };
    for (const e of f.events) {
      const k = e.type; if (k === 'kill' && e.how !== 'dive') { fv.boom(e.x, e.y, e.z, e.how === 'missile'); sound.sfx.boom(); }
      const L = save.fly.learn, know = { flare: 'flare', fire: 'fire', brake: 'brake', pullup: 'dive' }[k]; if (know) L[know] = (L[know] || 0) + 1;
      if (k === 'boom') { fv.boom(e.x, e.y, e.z, e.big); sound.sfx.boom(); } else if (k !== 'crash' && k !== 'hurt') sound.sfx[k]?.();
      if (k === 'ambush') this.ambush();
      else if (k === 'hurt') { sound.sfx.hurt(); fv.shake = Math.max(fv.shake, e.how === 'shot' ? 0.45 : 1); fv.leak = 0.5; const h = $('fhurt'); h.style.transition = 'none'; h.style.opacity = e.how === 'shot' ? 0.5 : 0.95; h.offsetWidth; h.style.transition = ''; h.style.opacity = 0; if (e.how === 'worm') this.toast('It nearly had you', 'bad'); }
      else if (k === 'kill') { if (e.how === 'missile') { this.beat = 0.45; fv.shake = Math.max(fv.shake, 0.6); } else this.replay = 1.5; this.toast({ worm: 'The worm took one', arch: 'One hit the arch', missile: 'Shot down', dive: 'It could not pull up', bolt: 'Lightning took one' }[e.how], 'good'); if (e.ace) this.toast('Captain Vess is down', 'good', 3.5); }
      else if (this.race && this.raceEvent(e)) continue;
      else if (k === 'launch') this.toast('Missile behind you', 'bad', 1.6); else if (k === 'fooled') this.toast('It took the flare', 'good', 1.3); else if (k === 'slip') this.toast('Rolled past it', 'good', 1.3); else if (k === 'nolock') this.toast('Hold a raider in your sights first', '', 1.3); else if (k === 'empty') this.toast('No missiles left. Spice rings reload you', '', 1.6); else if (k === 'noflare') this.toast('No flares left', '', 1.2);
      else if (k === 'brake') { if (e.n) { this.toast('They overshot', 'good', 1.4); setTimeout(() => this.on && sound.sfx.whoosh(), 350); fv.shake = Math.max(fv.shake, 0.6); } } else if (k === 'pullup') fv.shake = Math.max(fv.shake, 0.8); else if (k === 'thread') { if (!f.alive.some(r => r.doom)) this.toast('Through the arch', 'good', 1.4); } else if (k === 'bloom') this.toast(`+${F.bloom} spice${{ flares: ', +1 flare', shots: ', +1 missile' }[e.kind] || ''}`, 'good', 1);
      else if (k === 'zone') this.toast(...SAY[e.zone]); else if (k === 'pass') this.toast('One is passing you. Watch for mines', 'bad', 2.2); else if (k === 'onrock') this.toast('No worm under rock', '', 1.4); else if (k === 'noknock') this.toast(p.knocks ? 'The worm is already up' : 'No knockers left', '', 1.2); else if (k === 'missed') this.toast('Close call', 'good', 1.4); else if (k === 'more' && f.stats.downed) this.toast('More of them', 'bad', 1.4);
      else if (k === 'breach' || k === 'thud') { fv.dust.burst(W, e.x, e.z, k === 'breach' ? 1.7 : 1.1); this.view.land.crater(e.x, e.z); fv.shake = Math.max(fv.shake, 1.1 * clamp(1 - Math.hypot(e.x - p.x, e.z - p.z) / 200)); }
      else if (k === 'down') this.toast('You are hit', 'bad', 3); else if (k === 'crash') { fv.boom(e.x, e.y, e.z, true); fv.dust.burst(W, e.x, e.z, 0.7); fv.shake = 1.3; sound.sfx.boom(); } else if (k === 'home') this.toast('You lost them in the storm', 'good', 4);
    }
    f.events.length = 0;
  }
  finish() {
    if (this.race) return this.raceDone(); const r = this.f.result(), had = this.haul, S = save.fly; this.stage = 'end'; sound.stop(); let pay;
    if (r.home && this.hooks.storm?.()) { // the first time, the storm wins: nothing is sold, and the story takes over (crossing.js)
      S.runs++; goals.filter(g => g.id !== 'cargo' && g.done(r)).forEach(g => S.goals[g.id] = 1); store(); this.haul = 0; this.fv.leave(); this.on = false; body.classList.remove('fly', 'fended', 'cine', 'touch'); this.white(0); this.hooks.crash(); return;
    }
    // The haul is already banked. Selling it beyond the storm doubles it; losing the craft loses most of it.
    if (r.home) pay = r.cargo; else pay = had ? -Math.min(save.bank, Math.round(had * 0.5)) : 0; save.bank += pay; S.runs++; const best = r.home && r.cargo > S.best; if (r.home) S.best = Math.max(S.best, r.cargo); const fresh = goals.filter(g => !S.goals[g.id] && g.done(r)).map(g => g.id); fresh.forEach(i => S.goals[i] = 1); store();
    $('feT').textContent = r.home ? 'Through the storm' : 'Shot down'; $('feS').textContent = r.home ? `You sold ${r.cargo} spice.${best && S.runs > 1 ? ' Your best delivery yet.' : ''}` : `You made it ${Math.round(r.far * 100)}% of the way.${pay ? ` Half the haul burned: ${-pay} spice.` : ''}`;
    $('feN').innerHTML = `<div><b>${r.home ? '+' + pay : pay}</b>spice</div><div><b>${r.downed}</b>raiders lost</div><div><b>${r.dodged}</b>bursts dodged</div>`; $('feG').innerHTML = goals.map(g => `<li class="${S.goals[g.id] ? 'done' : ''} ${fresh.includes(g.id) ? 'new' : ''}"><span>${g.text}</span></li>`).join('');
    this.haul = 0; $('fend').hidden = false; body.classList.add('fended'); $('fagain').focus({ preventScroll: true }); this.white(0);
  }
  exit() { if (this.race && this.stage !== 'menu') return this.openRaces(); this.race = null; $('races').hidden = true; body.classList.remove('race'); sound.stop(); if (this.stage === 'takeoff') this.endTakeoff(); this.fv.leave(); this.on = false; this.paused = false; body.classList.remove('fly', 'fended', 'cine', 'touch'); $('fend').hidden = $('fpause').hidden = true; this.white(0); this.hooks.done(); }

  // ---------- instruments ----------
  toast(m, kind = '', s = 2.4) { const t = $('ftoast'); t.textContent = m; t.className = 'on ' + kind; this.toastT = s; }
  white(a, col = '#f0cfa0') { const w = $('fwhite'); w.style.background = col; w.style.opacity = a; }
  bars(on, cap = '') { body.classList.toggle('cine', on); if (on) $('cap2').textContent = cap; }
  hud(dt) {
    const f = this.f, p = f.p, set = (i, v) => { const e = $(i); if (e.textContent !== v) e.textContent = v; }; if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('ftoast').className = '';
    if (!this.race) set('fspice', String(Math.floor(p.cargo))); $('fhull').style.width = 100 * p.hull / p.max + '%'; $('fleft').classList.toggle('bad', p.hull / p.max < 0.35); $('fgo').style.width = 100 * clamp(p.z / this.Z.end) + '%'; if (!this.race) set('fdist', `${Math.max(0, (this.Z.end - p.z) / 1000).toFixed(1)} km to the storm`); $('fboost').querySelector('u').style.width = 100 * p.boost + '%'; set('fkn', String(p.knocks)); $('kR').className = p.rollCd > 0 ? 'off' : ''; $('kK').className = p.knocks ? '' : 'off'; $('ftR').style.opacity = p.rollCd > 0 ? 0.45 : 1; set('ftK', `Knocker ${p.knocks}`);
    set('fms', String(p.shots)); set('ffl', String(p.flares)); $('kF').className = p.shots ? '' : 'off'; $('kQ').className = p.flares ? '' : 'off'; $('kX').className = p.brakeCd > 0 ? 'off' : ''; $('ftX').style.opacity = p.brakeCd > 0 ? 0.45 : 1; set('ftF', `Fire ${p.shots}`); set('ftQ', `Flares ${p.flares}`); this.sight(dt); if (this.race) this.raceHud();
    const T = this.touch, w = f.w, L = save.fly.learn, key = (k, t) => T ? t : `<kbd>${k}</kbd>`, open = f.zone !== 'canyon', followers = f.alive.some(r => r.state === 'follow' && p.z - r.z < 130), lk = f.raiders.find(r => r.ring), S = this.race ? { runs: records().runs, goals: save.fly.goals } : save.fly, wd = Math.hypot(w.sx - p.x, w.sz - p.z); let s = '';
    if (f.state !== 'fly') s = ''; else if (w.state === 'strike' && w.why === 'hunt' && w.sz > p.z - 20) s = 'It is coming up. Climb or turn away'; else if (this.race && p.z < this.Z.chase) s = S.runs > 2 ? '' : p.z < 170 ? (T ? 'Steer with the left stick' : 'Steer with <kbd>W A S D</kbd>') : T ? 'Hold Tuck for speed' : 'Hold <kbd>Shift</kbd> for speed'; else if (f.bolt && p.alt > F.boltSafe) s = 'Get low'; else if (f.phase === 'calm') s = p.z < 330 ? (T ? 'Steer with the left stick' : 'Steer with <kbd>W A S D</kbd>') : p.z < this.Z.ambush - 170 ? (T ? 'Hold Tuck for speed' : 'Hold <kbd>Shift</kbd> to tuck the wings for speed') : 'Something on the radar, behind you'; else if (f.incoming && !(L.flare > 1)) s = p.flares ? `Drop flares with ${key('Q', 'Flares')}` : 'Roll just before it hits'; else if (f.lock.t >= 1 && p.shots && !(L.fire > 2)) s = `Locked. Fire with ${key('F', 'Fire')}`; else if (S.runs < 3 && lk?.ring.locked) s = T ? 'Roll out of the ring' : 'Roll out with <kbd>Space</kbd>'; else if (S.runs < 3 && lk) s = 'Get out of the ring before it closes'; else if (!L.brake && followers && p.brakeCd <= 0 && p.z > this.Z.chase + 260) s = `Brake hard with ${key('X', 'Brake')}. They will fly past you`; else if (L.brake && !L.fire && f.lock.r) s = 'Keep the raider in your sights'; else if (!L.dive && open && L.fire && p.z > this.Z.chase + 700 && p.alt < 45 && !p.diving) s = 'Climb high, then dive to shake them'; else if (!L.dive && open && L.fire && p.alt >= 45 && !p.diving) s = T ? 'Hold Tuck and push down. Pull up late' : 'Hold <kbd>Shift</kbd> and <kbd>S</kbd>. Pull up late'; else if (f.zone === 'flats' && w.alert > 0.35) s = 'It hears your wings. Climb'; else if (!S.goals.feed && p.knocks && w.state === 'prowl' && f.zone === 'flats' && f.alive.length) s = `Stay low and drop a knocker${T ? '' : ' with <kbd>E</kbd>'}. The worm does the rest`;
    const el = $('fprompt'); if (el.dataset.s !== s) { el.dataset.s = s; el.innerHTML = s; }
    this.radar(dt);
  }
  sight(dt) { // brackets on the raider ahead, and a warning for whatever is chasing you
    const f = this.f, e = $('fsight'), r = f.lock.r, w = $('fwarn'), m = f.incoming, cam = this.view.cam; let on = false; if (r && f.state === 'fly') { const q = V(r.x, r.y, r.z).project(cam); on = q.z < 1 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1; if (on) { e.style.transform = `translate(${(q.x + 1) / 2 * innerWidth}px,${(1 - q.y) / 2 * innerHeight}px) scale(${1.25 - 0.25 * f.lock.t}) rotate(${(1 - f.lock.t) * 45}deg)`; e.querySelector('circle').style.strokeDashoffset = 100 - 100 * f.lock.t; } }
    e.className = on ? f.lock.t >= 1 ? 'on lock' : 'on' : ''; w.className = m ? 'on' : ''; if (m) { const t = `Missile ${Math.round(m.d)} m`; if (w.firstElementChild.textContent !== t) w.firstElementChild.textContent = t; if ((this.warnT = (this.warnT || 0) - dt) < 0) { this.warnT = clamp(m.d / 260, 0.07, 0.4); sound.sfx.warn(); } }
  }
  radar(dt) {
    const f = this.f, p = f.p, c = $('fmap'), r = Math.min(devicePixelRatio || 1, 2), S = c.clientWidth, g = c.getContext('2d'); if (c.width !== S * r) c.width = c.height = S * r; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, S, S); const m = S / 2, cy = S * 0.5, k = m / 210, sn = Math.sin(p.h), cs = Math.cos(p.h), at = (x, z) => { const dx = x - p.x, dz = z - p.z; return [m - (dx * cs - dz * sn) * k, cy - (dx * sn + dz * cs) * k]; };
    g.save(); g.beginPath(); g.arc(m, m, m - 1, 0, 7); g.clip(); g.fillStyle = '#2a1028cc'; g.fillRect(0, 0, S, S); g.fillStyle = '#a8674a'; const q = S / 26; for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) { const a = -(i * q + q / 2 - m) / k, b = -(j * q + q / 2 - cy) / k; if (this.course.rock(p.x + a * cs + b * sn, p.z - a * sn + b * cs) > 0.4) g.fillRect(i * q, j * q, q + 0.5, q + 0.5); }
    g.strokeStyle = '#ffeeda30'; g.lineWidth = 1; for (const u of [0.33, 0.66]) { g.beginPath(); g.arc(m, cy, m * u, 0, 7); g.stroke(); } const sw = f.t * 3; g.strokeStyle = '#ffeeda55'; g.lineWidth = 2; g.beginPath(); g.moveTo(m, cy); g.lineTo(m + Math.cos(sw) * m, cy + Math.sin(sw) * m); g.stroke();
    g.fillStyle = '#2ff0dc'; for (const b of f.blooms) if (!b.got) { const [x, y] = at(b.x, b.z); g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); } for (const o of f.perks) if (!o.got && Math.abs(o.z - p.z) < 260) { const [x, y] = at(o.x, o.z); g.fillStyle = PERKS[o.kind].color; g.fillRect(x - 3.5, y - 3.5, 7, 7); } g.fillStyle = '#ffc47a'; for (const o of f.mines) { const [x, y] = at(o.x, o.z); g.fillRect(x - 2.5, y - 2.5, 5, 5); }
    for (const o of f.missiles) { const [x, y] = at(o.x, o.z); g.fillStyle = o.own ? '#2ff0dc' : '#ffffff'; g.beginPath(); g.arc(x, y, o.own ? 2.5 : 3.6, 0, 7); g.fill(); } g.fillStyle = '#ffc47a'; for (const o of f.flares) { const [x, y] = at(o.x, o.z); g.fillRect(x - 1, y - 1, 2, 2); }
    const w = f.w; if (w.state !== 'prowl') { const [x, y] = at(w.sx, w.sz); g.strokeStyle = '#ff5a36'; g.lineWidth = 2.5; for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(x, y, 3 + (f.t * 26 + i * 8) % 16, 0, 7); g.stroke(); } }
    const foes = f.alive.map(r => [r.x, r.z, r.h, r.ring]); if (f.phase === 'calm' && p.z > this.Z.ambush - 170) { const d = lerp(205, 120, clamp((p.z - this.Z.ambush + 170) / 170)); foes.push([p.x - 26, p.z - d, 0], [p.x + 30, p.z - d - 18, 0]); if ((this.pingT = (this.pingT || 0) - dt) < 0) { this.pingT = 0.5; sound.sfx.blip(); } }
    for (const [x0, z0, h, ring] of foes) { let [x, y] = at(x0, z0); const e = Math.hypot(x - m, y - cy), M = m - 8; if (e > M) { x = m + (x - m) / e * M; y = cy + (y - cy) / e * M; } g.save(); g.translate(x, y); g.rotate(p.h - h); g.fillStyle = ring && Math.sin(f.t * 30) > 0 ? '#ffeeda' : '#ff5a36'; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.fill(); g.restore(); }
    g.fillStyle = '#ffeeda'; g.beginPath(); g.moveTo(m, cy - 8); g.lineTo(m + 5.5, cy + 6); g.lineTo(m, cy + 3); g.lineTo(m - 5.5, cy + 6); g.fill(); g.restore(); const n = foes.length; $('flab').textContent = n ? `${n} ${n === 1 ? 'raider' : 'raiders'}` : 'Clear'; $('fradar').classList.toggle('bad', n > 0);
  }

  // ---------- controls ----------
  read() { const k = this.key, o = this.once, s = this.stick, x = clamp((k.right ? 1 : 0) - (k.left ? 1 : 0) + s.x, -1, 1), y = clamp((k.up ? 1 : 0) - (k.down ? 1 : 0) - s.y, -1, 1), i = { x, y, boost: k.boost, roll: o.roll, knock: o.knock, fire: o.fire, flare: o.flare, brake: o.brake }; this.once = {}; return i; }
  clear() { this.key = {}; this.once = {}; Object.assign(this.stick, { x: 0, y: 0, id: null }); const e = $('fstick').firstElementChild; e.style.transform = ''; }
  pause(v) { if (!this.on || ['end', 'menu', 'load'].includes(this.stage)) return; this.paused = v; $('fpause').hidden = !v; $('fkeys').innerHTML = this.touch ? FTKEYS : FLYKEYS + (this.race ? '<br><kbd>R</kbd> start over' : ''); this.clear(); if (v) { sound.frame({ level: 0.0001 }); $('fresume').focus(); } else $('world').focus(); }
  input() {
    const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'boost', ShiftRight: 'boost', KeyC: 'back' }, world = $('world');
    addEventListener('keydown', e => { if (!this.on) return; if (this.stage === 'menu') { if (e.code === 'Escape') { e.preventDefault(); this.exit(); } return; } if (this.race && e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey && e.target.tagName !== 'INPUT' && (this.stage === 'fly' || this.stage === 'end')) { this.startRace(this.race.id); return; } if (this.stage === 'end' || this.stage === 'load') return; if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.pause(!this.paused); e.preventDefault(); return; } if (this.paused) return; const m = MAP[e.code]; if (m) { this.key[m] = true; e.preventDefault(); } if (e.code === 'Space' || e.code === 'Enter') { if (e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) { if (this.stage !== 'fly') this.endCine(); else if (e.code === 'Space') this.once.roll = true; } } } const O = { KeyE: 'knock', KeyQ: 'flare', KeyF: 'fire', KeyX: 'brake' }[e.code]; if (O && !e.repeat) this.once[O] = true; });
    world.addEventListener('pointerdown', e => { if (this.on && this.stage === 'fly' && !this.paused && e.pointerType === 'mouse' && e.button === 0) this.once.fire = true; });
    addEventListener('keyup', e => { const m = MAP[e.code]; if (m) this.key[m] = false; }); addEventListener('blur', () => this.on && !this.paused && this.pause(true)); document.addEventListener('visibilitychange', () => document.hidden && this.on && !this.paused && this.pause(true));
    const s = this.stick, knob = $('fstick').firstElementChild; world.addEventListener('pointerdown', e => { if (!this.on || this.stage !== 'fly' || e.pointerType !== 'touch') return; if (!this.touch) { this.touch = true; body.classList.add('touch'); } if (s.id === null && e.clientX < innerWidth * 0.55) { s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; world.setPointerCapture?.(e.pointerId); } });
    world.addEventListener('pointermove', e => { if (!this.on || e.pointerId !== s.id) return; let x = (e.clientX - s.ox) / 52, y = (e.clientY - s.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } s.x = x; s.y = y; knob.style.transform = `translate(${x * 37}px,${y * 37}px)`; }); for (const n of ['pointerup', 'pointercancel']) world.addEventListener(n, e => { if (e.pointerId === s.id) { s.id = null; s.x = s.y = 0; knob.style.transform = ''; } });
    const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); on(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => off?.()); b.addEventListener('contextmenu', e => e.preventDefault()); }; hold('ftB', () => this.key.boost = true, () => this.key.boost = false); hold('ftR', () => this.once.roll = true); hold('ftK', () => this.once.knock = true); hold('ftF', () => this.once.fire = true); hold('ftQ', () => this.once.flare = true); hold('ftX', () => this.once.brake = true);
    $('fpauseBtn').onclick = () => { $('fpauseBtn').blur(); this.pause(true); }; $('fresume').onclick = () => this.pause(false); $('fquit').onclick = () => this.exit(); $('skip').onclick = () => { $('skip').blur(); this.endCine(); }; $('fcamp').onclick = () => this.exit(); $('fnext').onclick = () => this.startRace(this.nextId); $('fagain').onclick = () => { if (this.race) return this.startRace(this.race.id); body.classList.remove('fended'); this.start({ quick: true }); };
  }
}
Object.assign(FlightMode.prototype, RaceMode);
