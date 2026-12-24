// Instruments for level 5: the task panel, and marks for goals, lights and crew on the game's own compass and minimap.
import { J } from './rules.js';
import { AT } from './place.js';
const $ = id => document.getElementById(id), RANGE = 120, TAU = Math.PI * 2;
export const HTML = '<div id="t5-hurt"></div><div id="t5-lit"></div><div id="t5-bars"></div><div id="t5-panel"></div><div id="t5-hold"><u></u></div><p id="t5-next"></p>';
const PANEL = {
  water: '<b></b>measures<i><u></u></i><i class="slosh"><u></u></i><em></em>',
  crew: '<p></p><p></p><p></p><em></em>',
  harvester: '<div class="pips"><small>Hush posts</small><s></s><s></s><s></s><s></s></div><div class="pips life"><small>You</small><s></s><s></s><s></s></div><i class="slosh"><u></u></i><em></em>',
};
const put = (e, v) => { if (e.textContent !== v) e.textContent = v; }, cls = (e, v) => { if (e.className !== v) e.className = v; };

export class Gauges {
  constructor(root) { root.innerHTML = HTML; this.root = root; this.hurt = 0; }
  task(name) { this.name = name; $('t5-panel').innerHTML = PANEL[name]; this.hurt = 0; }
  draw(run, yaw, dt) {
    const p = $('t5-panel'), q = s => p.querySelector(s), all = s => [...p.querySelectorAll(s)], say = (t, bad) => { put(q('em'), t); cls(q('em'), bad ? 'bad' : ''); };
    if (this.name === 'water') {
      put(q('b'), String(Math.floor(run.p.haul))); const [a, b] = all('u'); a.style.width = 100 * run.p.haul / J.water + '%'; b.style.width = 100 * run.slosh + '%'; cls(b.parentNode, 'slosh' + (run.slosh > J.brim ? ' hot' : ''));
      say(!run.filled ? 'The skins are empty' : run.spilling ? 'Spilling. Slow down' : run.slosh > 0.3 ? 'The water is slopping' : 'The water is still', run.spilling);
    } else if (this.name === 'crew') {
      run.crew.forEach((c, i) => { const e = p.children[i], s = c.state === 'dead' ? 'taken' : c.state === 'safe' ? 'safe' : c.down > 0 ? 'down' : !run.found ? 'stranded' : c.state === 'follow' ? (d => d > 13 ? `${Math.round(d / 3) * 3} m back` : 'with you')(Math.hypot(c.x - run.p.x, c.z - run.p.z)) : 'waiting'; if (e.dataset.s !== s) { e.dataset.s = s; e.innerHTML = `${c.name}<span>${s}</span>`; e.className = s === 'taken' ? 'dead' : s; } });
      say(!run.found ? 'Find the truck' : run.leading ? 'They step as loud as you do' : 'They hold still', false);
    } else {
      const [posts, life] = all('.pips'); [...posts.querySelectorAll('s')].forEach((s, i) => cls(s, i < run.cut ? 'off' : '')); [...life.querySelectorAll('s')].forEach((s, i) => cls(s, i < run.hp ? '' : 'off')); q('u').style.width = 100 * run.seen + '%'; cls(q('.slosh'), 'slosh' + (run.alarm > 0 ? ' hot' : ''));
      say(run.loud ? 'Get clear' : run.alarm > 0 ? 'They see you. Break the light' : run.hid ? 'Hidden under the hull' : run.seen > 0.05 ? 'A light is on you' : 'Unseen', run.loud || run.alarm > 0);
    }
    const h = $('t5-hold'); cls(h, run.spot && run.hold > 0.01 ? 'on' : ''); h.firstElementChild.style.width = 100 * run.hold + '%';
    this.hurt = Math.max(0, this.hurt - dt * 1.4); $('t5-hurt').style.opacity = this.hurt; $('t5-lit').style.opacity = this.name === 'harvester' && !run.loud ? 0.8 * run.seen : 0; this.marks(run, yaw);
  }
  goals(run) { if (this.name === 'harvester' && !run.loud) return run.spots.filter(s => !s.off && !s.done).map(s => ({ ...s, soft: s.id === 'horn' })); const g = run.goal ? [run.goal] : [], e = run.spots.find(s => s.id === 'give' && !s.off && !s.done); return e ? [...g, { ...e, soft: true }] : g; }
  marks(run, yaw) {
    const p = run.p, fx = Math.sin(yaw), fz = Math.cos(yaw), goals = this.goals(run), rel = o => { const dx = o.x - p.x, dz = o.z - p.z; return [-dx * fz + dz * fx, dx * fx + dz * fz]; };
    { const c = $('compass'), g = c.getContext('2d'), W = c.clientWidth, mid = W / 2; g.textAlign = 'center'; g.font = '600 14px "Barlow Semi Condensed",sans-serif'; g.shadowColor = '#2a1028'; g.shadowBlur = 5;
      const used = []; for (const o of goals) { const [a, b] = rel(o), t = Math.atan2(a, b) / 1.35, x = mid + Math.max(-1, Math.min(1, t)) * (mid - 22); g.globalAlpha = Math.abs(t) > 1 ? 0.6 : 1; g.fillStyle = o.soft ? '#ffeeda' : '#ffc47a'; g.beginPath(); g.moveTo(x - 7, 8); g.lineTo(x + 7, 8); g.lineTo(x, 24); g.fill(); if (used.every(u => Math.abs(u - x) > 34)) { g.fillText(`${Math.round(Math.hypot(a, b))} m`, x, 47); used.push(x); } } g.globalAlpha = 1; g.shadowBlur = 0; }
    const c = $('map'), W = c.clientWidth, g = c.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2), R = W / 2 - 5, S = R / RANGE; if (W < 40) return; g.setTransform(k, 0, 0, k, 0, 0); g.translate(W / 2, W / 2); const at = o => { const [a, b] = rel(o); return [a * S, -b * S]; };
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
    if (this.name === 'harvester' && !run.wrecked) { const [x, y] = at(AT.harvester), f = AT.harvester.face, a = Math.atan2(-Math.sin(f) * fz + Math.cos(f) * fx, Math.sin(f) * fx + Math.cos(f) * fz); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#8b8078'; g.fillRect(-7.2 * S, -12.2 * S, 14.4 * S, 24.4 * S); g.restore(); for (const l of run.lights) { const [u, v] = at(l); g.fillStyle = run.alarm > 0 ? '#ff5a3688' : '#ffe6a088'; g.beginPath(); g.arc(u, v, J.light * S, 0, TAU); g.fill(); } }
    for (const q of run.crew) if (q.state !== 'dead' && run.found) { const [x, y] = at(q); g.fillStyle = '#ffeeda'; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); } g.restore();
    for (const o of goals) { let [x, y] = at(o); const l = Math.hypot(x, y), m = R - 6; if (l > m) { x *= m / l; y *= m / l; } g.strokeStyle = o.soft ? '#ffeeda' : '#ffc47a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 4 + 1.5 * Math.sin(run.t * 4), 0, TAU); g.stroke(); }
  }
}
