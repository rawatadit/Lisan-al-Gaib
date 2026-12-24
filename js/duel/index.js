// Level 4, the duel with Joren. The fight itself is in rules.js; this is input, instruments, sound and endings.
import { Duel, D, MOVES } from './rules.js';
import { View } from './view.js';
import * as A from '../audio.js';
const HTML = `<div id="d-hud">
  <div class="life" id="d-youLife"><span>The smuggler</span><i><s></s><u></u></i><em id="d-focus"><u></u><b style="left:30%"></b><b style="left:35%"></b></em></div>
  <div class="life" id="d-foeLife"><span>Joren of the Veshar</span><i><s></s><u></u></i></div>
  <div id="d-low">
    <div id="d-seis"><canvas id="d-trace" aria-hidden="true"></canvas><span id="d-mood">The worm sleeps</span></div>
    <div id="d-kit"><span id="d-k1"><kbd>1</kbd> Quiet Step</span><span id="d-k2"><kbd>2</kbd> Sand Veil</span><span id="d-k3"><kbd>3</kbd> Knocker Drop</span></div>
  </div>
  <div id="d-stick"><i></i></div>
  <div id="d-pads"><button data-k="quiet" type="button">Quiet Step</button><button data-k="veil" type="button">Sand Veil</button><button data-k="knock" type="button">Knocker</button><button data-k="dodge" type="button">Dodge</button><button data-k="heavy" type="button">Thrust</button><button data-k="guard" type="button">Guard</button><button data-k="cut" type="button">Cut</button></div>
</div>
<main id="d-menu">
  <h1 id="d-big">The duel with Joren</h1>
  <p id="d-sub">He says you are worth only your water. Prove him wrong, and keep your feet quiet: the worm hears every heavy step on sand.</p>
  <button id="d-go" type="button">Step into the ring</button>
  <dl id="d-keys"></dl>
</main>
<div id="d-choice" hidden><p id="d-ask">Joren is on his knees. The clan is shouting for his water.</p><div><button id="d-kill" type="button">Kill him</button><button id="d-spare" type="button">Lower the knife</button></div></div>`;
const HINT = touch => (touch ? [['Stick', '<b>Move.</b> You always face Joren'], ['Cut', '<b>Cut.</b> Tap three times for a combo'], ['Thrust', '<b>Slow stab</b> that breaks a guard'], ['Guard', '<b>Block.</b> Tap just before a blow lands to parry'], ['Dodge', '<b>Dodge,</b> or climb a rock you push towards. Attack from the top to leap at him']] : [['<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>', '<b>Move.</b> You always face Joren'], ['<kbd>J</kbd> or click', '<b>Cut.</b> Three in a row makes a combo'], ['<kbd>K</kbd>', '<b>Thrust.</b> Slow, but breaks a guard'], ['<kbd>L</kbd> or <kbd>Shift</kbd>', '<b>Guard.</b> Tap just before a blow lands to parry'], ['<kbd>Space</kbd>', '<b>Dodge,</b> or climb a rock you move towards. Attack from the top to leap at him']]).concat([[touch ? 'Quiet Step' : '<kbd>1</kbd> Quiet Step', 'Slip behind him without a sound. He learns it if you repeat it'], [touch ? 'Sand Veil' : '<kbd>2</kbd> Sand Veil', 'Kick sand in his eyes'], [touch ? 'Knocker' : '<kbd>3</kbd> Knocker Drop', 'Once per fight. Three seconds later the worm strikes there']]);

function duel(ctx) {
  const { root, touch, calm } = ctx, $ = id => root.querySelector('#d-' + id), mem = { lost: ctx.checkpoint?.lost || 0 }; root.innerHTML = HTML;
  const cls = c => root.className = 'lv ' + c + (touch ? ' touch' : '');
  const view = new View(ctx.view, calm); let S, mode = 'title', slow = 1, stop = 0, endT = 0, over = false, told = {}, chant = 0; const held = {}, tap = {}, trace = []; let penT = 0, jolt = 0;
  cls('title');
  $('keys').innerHTML = HINT(touch).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  const fresh = title => { S = new Duel(view.world, Math.random, 1.06 + Math.min(0.5, mem.lost * 0.1)); S.g.ledges = view.world.ledges; view.you.fresh = view.foe.fresh = true; view.snap = true; view.crater = null; view.flipT = 0; view.quietIn = 0; view.heat = 0.2; view.land.clearSteps(); if (title) { S.you.x = -1.75; S.foe.x = 1.75; } }; fresh(true);
  const toast = (t, kind, s = 1.8) => ctx.toast(t, kind, s);
  const once = (k, m, kind, s = 3) => { if (told[k]) return; told[k] = 1; toast(m, kind, s); };
  function play() { A.start(); fresh(); mode = 'play'; told = {}; slow = 1; endT = 0; cls('play'); $('choice').hidden = true; toast('Read his shoulder. Guard as the blow lands', '', 3); for (const k in held) held[k] = false; for (const k in tap) tap[k] = false; document.activeElement?.blur(); }
  function menu(h, p, b) { mode = 'title'; cls('title'); $('big').textContent = h; $('sub').textContent = p; $('go').textContent = b; $('choice').hidden = true; }
  const ENDS = { killed: ['Joren is dead', 'The clan takes you in, and the cheering stops when his sister walks into the ring. Sela will teach you the worm because the law makes her. His duties are yours now.'], spared: ['Joren lives', 'The ring goes silent. You have shamed him, and by morning he is cast out. The clan trusts you less, but Sela saw what you did. His duties are yours now.'], lost: ['Your water belongs to the clan', 'Watch his shoulders, not the blade. A guard tapped just before the blow turns it aside and leaves him open.'] };
  function choose(kill) { if (S.state !== 'choice' || mode !== 'play' || endT < 1.2) return; S.choose(kill); $('choice').hidden = true; mem.lost = 0; endT = 0; slow = 0.8; }
  $('go').onclick = play; $('kill').onclick = () => choose(true); $('spare').onclick = () => choose(false);
  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyJ: 'cut', KeyK: 'heavy', KeyL: 'guard', ShiftLeft: 'guard', ShiftRight: 'guard', Space: 'dodge', Digit1: 'quiet', KeyU: 'quiet', Digit2: 'veil', KeyI: 'veil', Digit3: 'knock', KeyO: 'knock' };
  ctx.listen(window, 'keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.code]; if (!k || mode !== 'play') return; e.preventDefault(); if (e.repeat) return; held[k] = tap[k] = true; });
  ctx.listen(window, 'keyup', e => { const k = KEYS[e.code]; if (k) held[k] = false; });
  ctx.listen(ctx.canvas, 'pointerdown', e => { if (mode === 'play' && e.pointerType === 'mouse') tap[e.button === 2 ? 'heavy' : 'cut'] = true; }); ctx.listen(ctx.canvas, 'contextmenu', e => e.preventDefault());
  for (const b of $('pads').children) { b.onpointerdown = e => { e.preventDefault(); held[b.dataset.k] = tap[b.dataset.k] = true; b.setPointerCapture(e.pointerId); }; b.onpointerup = b.onpointercancel = () => held[b.dataset.k] = false; }
  const stick = { x: 0, y: 0 }; { const s = $('stick'); s.style.pointerEvents = 'auto'; s.style.touchAction = 'none'; const mv = e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; s.firstElementChild.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`; }; s.onpointerdown = e => { s.setPointerCapture(e.pointerId); mv(e); }; s.onpointermove = e => e.buttons && mv(e); s.onpointerup = s.onpointercancel = () => { stick.x = stick.y = 0; s.firstElementChild.style.transform = ''; }; }
  function input() {
    const x = (held.right ? 1 : 0) - (held.left ? 1 : 0) + stick.x, y = (held.up ? 1 : 0) - (held.down ? 1 : 0) - stick.y, c = view.cam.position, l = view.look, fx = l.x - c.x, fz = l.z - c.z, n = Math.hypot(fx, fz) || 1; const i = { x: (-fz * x + fx * y) / n, z: (fx * x + fz * y) / n, guard: !!held.guard || tap.guard }; for (const k of ['cut', 'heavy', 'dodge', 'quiet', 'veil', 'knock']) i[k] = !!tap[k]; for (const k in tap) tap[k] = false; return i;
  }
  const SND = { swing: e => A.hiss(3200, 700, 0.13, 0.16), hit: e => { A.tone(e.heavy ? 120 : 170, 55, 0.18, 0.5); A.hiss(1500, 200, 0.12, 0.35); }, parry: () => { A.tone(1900, 1300, 0.5, 0.2, 'triangle'); A.tone(2750, 2300, 0.35, 0.1, 'triangle'); A.hiss(7000, 2500, 0.1, 0.25); }, block: () => { A.tone(900, 500, 0.12, 0.18, 'triangle'); A.hiss(4000, 900, 0.08, 0.2); }, broken: () => { A.tone(500, 120, 0.4, 0.35, 'triangle'); A.hiss(3000, 300, 0.3, 0.35); }, dodge: () => A.hiss(900, 220, 0.2, 0.2), step: e => e.f.ledge ? 0 : A.hiss(800, 200, 0.08, 0.05), slam: e => { A.tone(90, 32, 0.5, 0.7 * (0.5 + e.k / 2)); A.hiss(1100, 90, 0.6, 0.6); }, land: () => { A.tone(100, 45, 0.18, 0.3); }, veil: () => A.hiss(2600, 300, 0.5, 0.4), quiet: () => A.hiss(500, 1400, 0.3, 0.07), swap: () => A.tone(1250, 1500, 0.07, 0.1, 'triangle'), knock: () => A.sfx.knock(), plant: () => A.hiss(2000, 200, 0.2, 0.3), strike: () => A.sfx.strike(), breach: () => A.sfx.breach(), lost: () => A.sfx.eaten(), fallen: () => { A.tone(70, 30, 1.6, 0.7); }, spared: () => A.sfx.edge() };
  function said(e) {
    const mine = e.f === S.you; SND[e.type]?.(e); if (e.type === 'noise') jolt = Math.max(jolt, Math.min(1, e.k * 9)); if (e.type === 'hit') stop = e.heavy ? 0.085 : 0.05; if (e.type === 'broken') stop = 0.09;
    if (e.type === 'parry') { stop = 0.1; slow = 0.45; if (mine) toast('Parried. Hit him now', 'good', 1); } else if (e.type === 'slip') { slow = 0.55; toast('Clean dodge', 'good', 0.9); } else if (e.type === 'broken') toast(mine ? 'Your guard is broken' : 'His guard is broken', mine ? 'bad' : 'good', 1.2); else if (e.type === 'block' && mine && e.hard) once('hands', 'He changed hands. Wait for the second swing, then parry', 'bad'); else if (e.type === 'wind' && e.f === S.foe && MOVES[e.move].breaks && !MOVES[e.move].air) once('lunge', 'A lunge goes through a guard. Dodge it or parry late', '', 2.4); else if (e.type === 'vault' && !mine) { once('ledge', 'He is going to leap. Move when he jumps', 'bad', 2.4); } else if (e.type === 'drum') toast('He is waking the worm. Hit him', 'bad', 2.2); else if (e.type === 'hush') toast('The chant breaks', 'good', 1.2); else if (e.type === 'learned') toast('He knows that trick now', 'bad', 1.4); else if (e.type === 'blind' && e.f === S.foe) toast('He cannot see', 'good', 1.2); else if (e.type === 'strike') toast(S.worm.fixed ? 'It is coming to the knocker' : 'It heard you. Get off the sand', 'bad', 2.2); else if (e.type === 'eaten') toast(mine ? 'The worm catches you' : 'The worm catches Joren', mine ? 'bad' : 'good', 1.6);
    else if (e.type === 'no') toast({ focus: 'Not enough focus. Land hits and parries', far: 'Get closer first', rock: 'Only on sand', spent: 'No knocker left' }[e.why], '', 1.2); else if (e.type === 'fallen') { endT = 0; slow = 0.3; root.classList.add('over'); } else if (e.type === 'lost') { endT = 0; slow = 0.4; root.classList.add('over'); mem.lost++; ctx.check({ lost: mem.lost }); }
  }
  function crowdNoise(dt) { const r = A.rig(); if (!r) return; chant += dt * 1.55; const h = view.heat; if (chant >= 1) { chant -= 1; if (h > 0.2) { A.tone(72, 44, 0.24, 0.32 * h); A.hiss(420, 160, 0.2, 0.3 * h); if (h > 0.5) for (const f of [118, 131, 149, 176]) A.tone(f * (0.98 + 0.04 * Math.random()), f * 0.86, 0.32, 0.05 * h, 'sawtooth'); } } }
  function hud(dt) {
    const { you, foe } = S, set = (el, v) => el.style.transform = `scaleX(${Math.max(0, v)})`; for (const [id, f] of [['youLife', you], ['foeLife', foe]]) { set($(id).querySelector('i u'), f.hp / f.max); set($(id).querySelector('i s'), f.hp / f.max); } set($('focus').firstElementChild, you.focus / 100);
    $('k1').className = you.focus >= D.quietCost ? 'on' : ''; $('k2').className = you.focus >= D.veilCost ? 'on' : ''; $('k3').className = S.knockers ? 'on' : ''; for (const [k, v] of [['quiet', you.focus >= D.quietCost], ['veil', you.focus >= D.veilCost], ['knock', S.knockers]]) $('pads').querySelector(`[data-k=${k}]`).style.opacity = v ? 1 : 0.45;
    const w = S.worm, bad = w.state !== 'under'; root.classList.toggle('danger', bad); const m = bad ? w.state === 'breach' ? 'It is here' : 'It is coming' : S.knocker ? 'The knocker is calling' : S.noise > 0.75 ? 'It is close to waking' : S.noise > 0.4 ? 'It stirs' : 'The worm sleeps'; if ($('mood').textContent !== m) $('mood').textContent = m; if (S.noise > 0.6 && !bad) once('noise', 'Too loud. Fight from the rock, or slow down', 'bad', 2.6);
    jolt *= Math.exp(-dt * 5); penT += dt; while (penT > 0.03) { penT -= 0.03; trace.push((jolt + (bad ? 0.8 : S.noise * 0.25)) * (0.5 + 0.5 * Math.random()) * (trace.length % 2 ? 1 : -1)); if (trace.length > 150) trace.shift(); }
    const c = $('trace'), r = Math.min(devicePixelRatio || 1, 2), W = c.clientWidth, H = c.clientHeight; if (!W) return; if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.strokeStyle = bad ? '#ffeeda' : '#3a1430'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath(); trace.forEach((t, i) => g.lineTo(W - (trace.length - i) * W / 150, H * 0.58 + t * H * 0.3)); g.stroke(); g.fillStyle = '#4a1d3833'; g.fillRect(0, H - 8, W, 8); g.fillStyle = bad ? '#ffeeda' : '#e2381c'; g.fillRect(0, H - 8, W * (bad ? 1 : S.noise), 8);
  }
  // One slice of game time. Tests call this directly.
  function advance(real, given) {
    let dt = real; if (stop > 0) { stop -= real; dt = real * 0.04; } else { dt = real * slow; if (S.state === 'fight') slow += (1 - slow) * Math.min(1, real * 3.5); }
    if (mode === 'play') { const i = given || input(); let left = dt; if (stop > 0) for (const k of ['cut', 'heavy', 'dodge', 'quiet', 'veil', 'knock', 'guard']) if (i[k]) tap[k] = true; while (left > 1e-6) { const h = Math.min(1 / 90, left); S.step(h, i); left -= h; for (const k of ['cut', 'heavy', 'dodge', 'quiet', 'veil', 'knock']) i[k] = false; for (const e of S.events.splice(0)) { said(e); view.react(e, S); } } hud(real);
      if (S.state !== 'fight') { endT += real; if (S.state === 'choice' && endT > 0.9) $('choice').hidden = false; if ((S.state === 'lost' && endT > 2.6) || (S.state === 'killed' && endT > 5) || (S.state === 'spared' && endT > 4.2)) { const [h, p] = ENDS[S.state]; if (S.state === 'lost') menu(h, p, 'Fight again'); else if (!over) { over = true; finish(h, p); } } } }
    else if (S.state === 'fight') { S.t += dt; } else S.step(dt, {});
    crowdNoise(real); A.mood({ t: S.t, w: { x: S.worm.x, z: S.worm.z, state: S.worm.state === 'strike' ? 'strike' : 'prowl' }, p: { x: S.worm.state === 'under' ? 999 : S.worm.x, z: S.worm.z, greed: 1 } }, mode === 'play'); view.frame(S, dt, { title: mode === 'title' && S.state === 'fight', real });
  }
  // What the clan remembers, and what the next levels read.
  function finish(title, text) {
    const spared = S.state === 'spared', secs = Math.round(S.t), hp = Math.round(100 * S.you.hp / S.you.max);
    ctx.done({ title, text, stats: [[secs + ' s', 'in the ring'], [hp + '%', 'health left']], trust: spared ? 5 : 20, set: { spared }, data: { secs, hp },
      legend: spared ? { real: `Beat Joren in ${secs} seconds and spared him`, told: 'the Quiet One put Joren on his knees and gave him back his own water.' } : { real: `Killed Joren after ${secs} seconds`, told: 'the Quiet One fought from noon to moonrise, and Joren’s knife never found skin.' } });
  }
  return { view, get S() { return S; }, get mode() { return mode; }, advance, play, choose, release() { for (const k in held) held[k] = false; stick.x = stick.y = 0; $('stick').firstElementChild.style.transform = ''; } };
}

export default class DuelLevel {
  constructor(ctx) { this.ctx = ctx; this.card = false; this.keys = this.touchKeys = HINT(ctx.touch).map(([a, b]) => `${a} ${b.replace(/\..*/, '')}`).join('<br>'); }
  async load() { if (!document.getElementById('duelcss')) await new Promise(r => { const l = document.createElement('link'); l.id = 'duelcss'; l.rel = 'stylesheet'; l.href = new URL('./duel.css', import.meta.url); l.onload = l.onerror = r; document.head.append(l); }); this.d = duel(this.ctx); }
  start() { this.d.advance(1 / 60); }
  tick(dt) { this.d.advance(dt); }
  resize(w, h) { this.d.view.resize(w, h); }
  pause() { this.d.release(); }
  stop() { this.d?.view.dispose(); }
}
