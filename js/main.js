import { T, COSTS, UPGRADES, MILESTONES } from './config.js';
import { save, store, today } from './save.js';
import { makeWorld } from './world.js';
import { Run } from './sim.js';
import { View } from './view.js';
import * as audio from './audio.js';
import * as hud from './hud.js';
import { FlightMode } from './flightmode.js';
import { Story } from './crossing.js';
import { Levels } from './levels.js';
import { SagaMenu } from './sagamenu.js';
import { Home, MODES, keep } from './home.js';
import * as saga from './saga.js';

const $ = id => document.getElementById(id), body = document.body, canvas = $('world');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const ms = MILESTONES[0], fly = MILESTONES[1];
let flight, story, levels, menu, home, board, cargo = 0; // cargo: the haul waiting to be flown out
let from = 'home'; // the screen a flight goes back to: 'home' or 'camp'
let solo = false; // flying outside the campaign, where the storm does not start the story
let view, world, run, playing = false, paused = false, ended = 0, dusk = false, hintT = 0, touch = matchMedia('(pointer:coarse)').matches, attractT = 4;
const ctl = { yaw: Math.PI, pitch: 0.34, title: true }, key = {}, once = {}; let lookIdle = 9;
const stick = { x: 0, y: 0, id: null };

const KEYS = '<kbd>W A S D</kbd> run &ensp;<kbd>Shift</kbd> soft-step &ensp;<kbd>E</kbd> drill, bank<br><kbd>Space</kbd> leap, hold to go further<br><kbd>Q</kbd> knocker decoy &ensp;Drag to look';
const TKEYS = 'Left stick: push gently to soft-step, fully to run. Drag the right side to look. Hold Leap to go further.';

// ---------- home screen ----------
function showHome() {
  body.classList.remove('play', 'danger'); body.classList.add('home'); ctl.title = true; playing = false; cargo = 0; home.draw(); $('home').scrollTop = 0; size(); if (home.ready) home.focus();
}
const free = () => home.ready && !(playing || flight.on || story.on || levels.on);
function campaign() { if (!free()) return; from = 'home'; levels.play((saga.next() || saga.LEVELS.at(-1)).id); }
function playMode(id) {
  if (!free()) return; const m = MODES.find(m => m.id === id); from = 'home';
  if (id === 'spice') { camp(); size(); $('go').focus({ preventScroll: true }); } else if (id === 'race') takeOff({ race: true }); else levels.play({ ride: 7, duel: 4 }[id], m);
}
// A part played by itself has ended. The campaign is not touched; only the record on its card.
function finished(id, r) { if (id === 'ride') { if (r.data.harvesters) keep(id, { wrecked: r.data.harvesters, spared: r.data.crewsSpared }); } else keep(id, { secs: r.data.secs, hp: r.data.hp }); store(); }
function takeOff(o) { audio.start(); if (world.name !== today()) loadWorld(); solo = !!o.race; ctl.title = false; size(); body.classList.add('play'); flight.start(o); if (o.race) return; $('fcamp').textContent = from === 'home' ? 'Home screen' : 'Back to camp'; $('fquit').textContent = from === 'home' ? 'Leave to the home screen' : 'Turn back to camp'; }

// ---------- camp screen, between spice runs ----------
function camp(res, fresh = []) {
  body.classList.remove('play', 'danger', 'home'); ctl.title = true; playing = false;
  const goals = ms.goals, open = goals.filter(g => !save.goals[g.id]).length;
  $('big').textContent = !res ? 'Spice run' : res.home ? 'You made it home' : res.quit ? 'Run abandoned' : 'Swallowed';
  $('sub').textContent = !res ? 'Drill spice. Stay quiet. Get home before the worm finds you.' : res.home ? (res.dodged ? 'It came for you and went hungry.' : 'It never got close. You could have stayed longer.') : res.quit ? 'You left the haul in the sand.' : res.kept ? `A quarter of your haul washed up at camp. You were carrying ${res.haul}.` : 'It strikes where it last heard you. Move softly, then leap.';
  const next = UPGRADES.map(u => ({ u, c: COSTS[save.up[u.id] || 0] })).filter(o => o.c).sort((a, b) => a.c - b.c)[0];
  $('sum').innerHTML = !res ? '' : `<div><b>+${res.kept}</b>spice banked</div><div><b>${res.dodged}</b>strikes survived</div><div><b>×${res.greed.toFixed(1)}</b>best greed</div>` + (next ? `<div class="next">${save.bank >= next.c ? `You can afford ${next.u.name.toLowerCase()} now` : `${next.c - save.bank} more spice for ${next.u.name.toLowerCase()}`}<i><u style="width:${Math.min(100, 100 * save.bank / next.c)}%"></u></i></div>` : '');
  $('go').textContent = res ? 'Go again' : 'Enter the desert'; $('keys').innerHTML = touch ? TKEYS : KEYS;
  $('msName').textContent = ms.name; $('msNote').textContent = open ? `Each goal toughens your ornithopter. ${open} to go.` : 'Your ornithopter is as tough as it gets.';
  $('goals').innerHTML = goals.map(g => `<li class="${save.goals[g.id] ? 'done' : ''} ${fresh.includes(g.id) ? 'new' : ''}"><span>${g.text}</span><small>${g.part}</small></li>`).join('');
  cargo = res?.home ? res.haul : 0; const F2 = save.fly?.goals || {}; $('flyBtn').className = cargo ? 'hot' : ''; $('flyBtn').innerHTML = cargo ? `Fly it out<small>Sell ${cargo} spice beyond the storm for as much again</small>` : 'Fly a contract<small>Carry 60 spice through the storm. Raiders are out</small>';
  $('ms2').textContent = fly.name; $('goals2').innerHTML = fly.goals.map(g => `<li class="${F2[g.id] ? 'done' : ''}"><span>${g.text}</span></li>`).join('');
  shop(); const d = today(); $('daily').textContent = `Today’s desert is the same all day, so learn it. Best haul today: ${save.daily[d] || 0}. Best ever: ${save.best}.`;
  $('camp').scrollTop = 0;
}
function shop() {
  $('bank').textContent = `${save.bank} spice`;
  $('shop').innerHTML = UPGRADES.map(u => { const l = save.up[u.id] || 0, c = COSTS[l]; return `<button type="button" id="buy-${u.id}" ${!c || save.bank < c ? 'disabled' : ''}><span data-l="${'◆'.repeat(l)}${'◇'.repeat(3 - l)}">${u.name}</span><small>${u.text}</small><b>${c || 'Full'}</b></button>`; }).join('');
}
$('shop').onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const id = b.id.slice(4), l = save.up[id] || 0; save.bank -= COSTS[l]; save.up[id] = l + 1; store(); audio.start(); audio.sfx.buy(); shop(); $('buy-' + id).focus(); };

// ---------- run ----------
function loadWorld() { const d = today(); world = makeWorld(d); view.setWorld(world); }
function idle() { world.veins.forEach(v => v.amount = v.full); run = new Run(world, {}); view.hidePlayer = true; attractT = 3; }
function begin() {
  if (!free()) return; audio.start(); if (world.name !== today()) loadWorld();
  world.veins.forEach(v => v.amount = v.full); run = new Run(world, save.up); view.hidePlayer = false; view.clearSteps(); view.snap = true;
  Object.assign(ctl, { title: false, pitch: 0.34 }); const v = world.veins[0]; ctl.yaw = Math.atan2(v.x, v.z + 1); // start facing the nearest spice
  run.p.x = Math.sin(ctl.yaw) * 11; run.p.z = Math.max(-2, Math.cos(ctl.yaw) * 11); run.p.face = ctl.yaw;
  body.classList.add('play'); body.classList.toggle('touch', touch); playing = true; paused = false; ended = 0; dusk = false; hud.reset(); clear(); size(); canvas.focus(); score('start');
  hud.toast(save.runs ? 'Bring back more than last time' : 'Blue shimmer on the horizon is spice', '', 3.5);
}
// The leaderboard listens for these (board.js).
const score = (what, more) => dispatchEvent(new CustomEvent('sandwake:' + what, { detail: { mode: 'spice', course: 'daily', v: 1, day: world.name, ...more } }));
// The long walk is played by this same loop with its own rules (walk.js); crossing.js does the rest.
function playWalk(r, fresh) {
  run = r; view.hidePlayer = false; view.clearSteps(); view.snap = true; Object.assign(ctl, { title: false, pitch: 0.34, yaw: Math.PI }); body.classList.remove('story'); body.classList.add('play'); body.classList.toggle('touch', touch); playing = true; paused = false; ended = 0; dusk = true; hud.reset(); clear(); size(); canvas.focus(); $('tDrill').textContent = 'Break step'; $('fade').style.opacity = 0;
  hud.toast(fresh ? 'Carved stones. This is someone’s land' : 'Back at the last rock', '', 3.5);
}
function finish(quit) {
  if (run.walk) {
    if (!quit && run.state === 'dead') { story.retry(); return; }
    playing = false; $('tDrill').textContent = 'Drill'; if (quit) { story.exit(); return; } story.on = true; story.build(); story.go('found'); return;
  }
  const res = run.result(); if (quit) { res.quit = true; res.kept = 0; res.home = false; }
  save.bank += res.kept; save.runs++; const d = today(); if (res.home) { save.best = Math.max(save.best, res.haul); save.daily = { [d]: Math.max(save.daily[d] || 0, res.haul) }; save.taught = true; }
  const fresh = quit ? [] : ms.goals.filter(g => !save.goals[g.id] && g.done(res)).map(g => g.id); fresh.forEach(id => save.goals[id] = 1); if (res.home && res.haul > 0) saga.harvested(res); store(); if (res.home && res.haul > 0) score('score', { score: res.haul, time: run.t, finished: true });
  idle(); view.snap = true; camp(res, fresh); size(); $('go').focus({ preventScroll: true }); $('fade').style.opacity = 0;
}
function pause(v) { if (!playing || ended) return; paused = v; $('pause').hidden = !v; $('pauseKeys').innerHTML = touch ? TKEYS : KEYS; clear(); if (v) $('resume').focus(); }
const clear = () => { for (const k in key) key[k] = false; for (const k in once) once[k] = false; stick.x = stick.y = 0; stick.id = null; $('stick').firstElementChild.style.transform = ''; };

const SAY = {
  hunt: ['It heard you. Reach rock, or go soft', 'bad'], strike: ['Get out of the ring', 'bad', 1.4], full: ['Pack full. Take it home', 'good'], dry: ['This vein is dry'],
  fooled: ['It swallowed the knocker', 'good'], edge: ['Nothing lives past here'],
};
function events() {
  for (const e of run.events) {
    const own = run.walk && playing && story.event(e, hud.toast); if (e.type === 'found') ended = 0.02; if (e.type === 'collapse') ended = 3; if (own) continue;
    const w = run.w, d = Math.hypot(w.x - run.p.x, w.z - run.p.z);
    if (e.type === 'breach') { view.burst(w.sx, w.sz, 1); view.shake = Math.max(view.shake, 1.25 * Math.max(0, 1 - d / 140)); }
    if (e.type === 'crash') { view.burst(e.x, e.z, 0.8); view.shake = Math.max(view.shake, 1.1 * Math.max(0, 1 - d / 120)); }
    if (e.type === 'leap' || e.type === 'land') view.thud(run.p.x, run.p.z, run.p.face, e.impact || 0.7, e.type === 'land');
    if (!playing) continue;
    if (e.type !== 'breach' || d < 150) audio.sfx[e.type]?.(e);
    if (e.type === 'strike' && d > 45) continue;
    if (SAY[e.type]) hud.toast(...SAY[e.type]);
    if (e.type === 'dodged') hud.toast(e.bonus ? `Close call. +${e.bonus} spice` : 'Close call', 'good');
    if (e.type === 'home') { ended = 1.5; hud.toast(`${Math.floor(run.p.haul)} spice home safe`, 'good', 5); }
    if (e.type === 'eaten') ended = 3;
  }
  run.events.length = 0;
}
function prompt() {
  const p = run.p, w = run.w, E = touch ? 'Hold Drill' : 'Hold <kbd>E</kbd>'; let s = '';
  if (run.state !== 'play') s = '';
  else if (run.walk) s = story.prompt(touch);
  else if (w.state === 'breach' && Math.hypot(w.x - p.x, w.z - p.z) < 60) s = '';
  else if (w.state === 'strike' && Math.hypot(w.sx - p.x, w.sz - p.z) < 16) s = p.leapCd > 0 ? '' : touch ? 'Tap Leap' : 'Leap with <kbd>Space</kbd>. Hold it to go further';
  else if (run.atHome && p.haul > 0) s = `${E} to bank ${Math.floor(p.haul)} spice and end the run`;
  else if (p.vein && !p.drilling && p.haul < run.cap) s = `${E} to drill. Longer holds drill faster`;
  else if (!save.taught) {
    if (w.state === 'hunt') s = touch ? 'Push the stick gently to soft-step away' : 'Hold <kbd>Shift</kbd> to soft-step away';
    else if (p.haul > 25) s = 'Follow the house on the compass to get home';
    else if (run.t < 25 && !p.vein) s = touch ? 'Run toward a blue diamond' : 'Run with <kbd>W A S D</kbd> toward a blue diamond on the compass';
  }
  const el = $('prompt'); if (el.dataset.s !== s) { el.dataset.s = s; el.innerHTML = s; }
}

// ---------- input ----------
const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', ArrowLeft: 'tl', ArrowRight: 'tr', ShiftLeft: 'soft', ShiftRight: 'soft', KeyE: 'use' };
addEventListener('keydown', e => {
  if (!playing) return; if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) pause(!paused); e.preventDefault(); return; } if (paused) return;
  const m = MAP[e.code]; if (m) { key[m] = true; e.preventDefault(); } if (e.code === 'Space') { if (!e.repeat) once.leap = true; key.leap = true; e.preventDefault(); } if (e.code === 'KeyQ' && !e.repeat) once.knock = true; if (e.code === 'KeyE' && !e.repeat) once.tap = true; if (e.code === 'KeyM' && !e.repeat) toggleMute();
});
addEventListener('keyup', e => { const m = MAP[e.code]; if (m) key[m] = false; if (e.code === 'Space') key.leap = false; });
addEventListener('blur', () => pause(true)); document.addEventListener('visibilitychange', () => document.hidden && pause(true));
let lookId = null, lx = 0, ly = 0;
canvas.addEventListener('pointerdown', e => {
  if (!playing) return; if (e.pointerType === 'touch' && !touch) { touch = true; body.classList.add('touch'); }
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; }
  else { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; } canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 52, y = (e.clientY - stick.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; $('stick').firstElementChild.style.transform = `translate(${x * 37}px,${y * 37}px)`; }
  else if (e.pointerId === lookId) { const k = e.pointerType === 'touch' ? 0.007 : 0.005; ctl.yaw -= (e.clientX - lx) * k; ctl.pitch = Math.min(0.95, Math.max(0.06, ctl.pitch + (e.clientY - ly) * k * 0.7)); lx = e.clientX; ly = e.clientY; lookIdle = 0; }
});
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } if (e.pointerId === lookId) lookId = null; });
const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); on(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => off?.()); b.addEventListener('contextmenu', e => e.preventDefault()); };
hold('tDrill', () => { key.use = true; once.tap = true; }, () => key.use = false); hold('tLeap', () => { once.leap = true; key.leap = true; }, () => key.leap = false); hold('tKnock', () => once.knock = true);
$('go').onclick = begin; $('flyBtn').onclick = () => { if (!free()) return; from = 'camp'; takeOff({ cargo }); }; $('toHome').onclick = () => free() && showHome(); $('pauseBtn').onclick = () => pause(true); $('resume').onclick = () => { pause(false); canvas.focus(); }; $('quit').onclick = () => { paused = false; $('pause').hidden = true; finish(true); };
function toggleMute() { save.mute = !save.mute; store(); audio.mute(save.mute); $('muteBtn').textContent = save.mute ? 'Sound off' : 'Sound on'; return save.mute; }
$('muteBtn').onclick = () => { toggleMute(); $('muteBtn').blur(); }; audio.mute(save.mute); if (save.mute) $('muteBtn').textContent = 'Sound off';

function input(dt) {
  const side = (key.right ? 1 : 0) - (key.left ? 1 : 0) + stick.x, fwd = (key.up ? 1 : 0) - (key.down ? 1 : 0) - stick.y, tl = (key.tl ? 1 : 0) - (key.tr ? 1 : 0);
  if (tl) { ctl.yaw += tl * dt * 2.2; lookIdle = 0.6; }
  // The camera drifts in behind you once you stop steering it.
  lookIdle += dt; if (lookIdle > 1.3 && run.p.speed > 1 && run.p.leap <= 0 && fwd > -0.2) { const d = Math.atan2(Math.sin(run.p.face - ctl.yaw), Math.cos(run.p.face - ctl.yaw)); ctl.yaw += d * Math.min(1, dt * 0.9); }
  const s = Math.sin(ctl.yaw), c = Math.cos(ctl.yaw), i = { mx: s * fwd - c * side, mz: c * fwd + s * side, soft: key.soft, drill: key.use, bank: key.use, tap: once.tap, leap: once.leap, leapHold: key.leap, knock: once.knock };
  once.leap = once.knock = once.tap = false; return i;
}

// ---------- loop ----------
let last = 0; const none = { mx: 0, mz: 0 }; let stepD = 0;
function size() { const w = innerWidth, h = innerHeight; view?.resize(w, h, ctl.title && w > 760 ? Math.min(400, w * 0.42) / 2 : 0, ctl.title ? w <= 760 ? h * 0.27 : body.classList.contains('home') ? h * 0.1 : 0 : 0); }
function tick(dt) {
  if (paused) return; if (flight?.on) { flight.tick(dt); return; } if (story?.on) { story.tick(dt); return; } if (levels?.on) { levels.tick(dt); return; }
  if (!playing) { // The worm puts on a show behind the menu.
    run.p.x = 0; run.p.z = 6; attractT -= dt; if (attractT < 0) { attractT = 13; const z = -22 + Math.random() * 14; run.w.x = -68; run.w.z = z + 40; run.w.trail.length = 1; run.startStrike(-66, z); } run.t = Math.min(run.t, 100);
  }
  const inp = playing && run.state === 'play' ? input(dt) : none, n = Math.max(1, Math.ceil(dt / 0.017));
  for (let i = 0; i < n; i++) { run.step(dt / n, inp); inp.leap = inp.knock = inp.tap = false; }
  events(); if (story?.on) return; if (run.walk) story.frameWalk(dt); view.frame(run, dt, ctl); audio.mood(run, playing && run.state === 'play');
  if (!playing) return;
  if (!dusk && run.dark) { dusk = true; audio.sfx.dusk(); hud.toast('Night falls. It hears further now', 'bad', 3.5); }
  stepD += run.p.speed * dt; if (stepD > 2.4) { stepD = 0; if (!run.p.soft && run.p.lift === 0) audio.sfx.step(); }
  hud.draw(run, ctl.yaw, dt); if (run.walk) story.hudWalk(); prompt();
  if (ended) { ended -= dt; if (ended < 0.5) $('fade').style.opacity = 1; if (ended <= 0) { ended = 0; finish(); } }
}
function loop(t) { requestAnimationFrame(loop); const raw = t - last; last = t; if (raw > 0 && raw < 500) view.pace(raw); tick(Math.min(0.05, raw / 1000)); }

async function boot() {
  home = new Home($('home'), { campaign, mode: playMode, levels: () => menu.draw(), mute: () => { audio.start(); return toggleMute(); }, board: () => board?.open(undefined, { onClose: () => home.focus() }) }); showHome();
  try { view = new View(canvas, calm); } catch { home.wait('This browser has 3D graphics (WebGL) turned off, so the desert can’t be drawn. Try another browser.', true); return; }
  loadWorld(); idle(); home.wait('Rolling out the ornithopter…'); await Promise.race([view.ready, new Promise(r => setTimeout(r, 12000))]); // slow line: start with the simple one, the model follows
  size(); addEventListener('resize', size);
  flight = new FlightMode(view, { world: () => world, idle: () => { idle(); return run; }, done: () => { idle(); if (from === 'home') return showHome(); camp(); size(); $('flyBtn').focus({ preventScroll: true }); },
    storm: () => !solo && story.due, crash: () => { ctl.title = false; size(); story.start('crash'); } });
  story = new Story(view, { play: playWalk, day: () => { loadWorld(); idle(); }, done: showHome,
    walked: r => { if (r.time == null) return false; const res = saga.walked(r); story.exit(); levels.card(3, res); return true; } });
  levels = new Levels(view, { mute: toggleMute, finished, home: () => { if (view.world !== world) loadWorld(); view.hidden = false; view.snap = true; idle(); showHome(); }, play: id => { if (id === 1) begin(); else if (id === 2) takeOff({ cargo: 0 }); else { audio.start(); ctl.title = false; size(); save.walk?.crashed ? story.startWalk() : story.start('crash'); } } });
  const shut = () => { home.open(false); };
  menu = new SagaMenu($('saga'), { play: id => { if (free()) { shut(); from = 'home'; levels.play(id); } }, scene: k => { if (!free()) return; shut(); audio.start(); ctl.title = false; size(); story.start(k); } });
  home.loaded();
  import('./board.js').then(b => { board = b; const live = () => home.board(!!b.live); live(); addEventListener('boardlive', live); }).catch(() => {}); // the leaderboard is optional
  if (!window.__manual) requestAnimationFrame(t => { last = t; loop(t); });
  window.sandwake = { home, flight, story, levels, saga, menu, get run() { return run; }, view, ctl, tick, begin, key, once, T }; // handy in the console
}
setTimeout(boot, 30);
