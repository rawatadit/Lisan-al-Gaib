// What levels 6 and 7 share: loading the desert, input, instruments, minimap, riding camera and cut scenes.
import { V, clamp, lerp } from '../gl.js';
import { makeWorld } from '../world.js';
import { today } from '../save.js';
import { makeDesert } from './desert.js';
import { RideScene } from './scene.js';
import { R } from './config.js';
import { sfx } from './sound.js';
import * as sound from './sound.js';
let desert = null; const wait = () => new Promise(r => setTimeout(r, 0));
const css = new URL('../../ride.css', import.meta.url).href;
const HTML = `<div id="rdhud"><div id="rdleft"><b id="rdnum"></b><span id="rdwhat"></span><i><u id="rdgrip"></u></i><em id="rdgripT">Grip</em></div><p id="rdprompt"></p><div id="rdlean"><b></b></div>
  <div id="rdmapbox"><canvas id="rdmap" aria-hidden="true"></canvas><span id="rdfar"></span></div><div id="rdkit"></div><div id="rdmark"><i></i><span></span></div><div id="rdhurt"></div>
  <div id="rdstick"><i></i></div><div id="rdpads"></div></div><div id="rdbars"><i></i><i></i><button id="rdskip" type="button">Skip</button></div>`;
export const RIDEKEYS = '<kbd>A D</kbd> steer &ensp;<kbd>Shift</kbd> surge<br><kbd>S</kbd> slow down and duck behind the ring<br><kbd>Space</kbd> dip, then leap out of the sand';

export class RideLevel {
  constructor(ctx, id) { this.c = ctx; this.id = id; this.key = {}; this.once = {}; this.stick = { x: 0, y: 0, id: null }; this.yaw = 0; this.pitch = 0.3; this.off = 0; this.offT = 0; this.cine = null; this.time = 0; }
  $(id) { return this.c.root.querySelector('#' + id); }
  async load() {
    if (!document.querySelector(`link[href="${css}"]`)) await new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; l.onload = l.onerror = r; document.head.append(l); });
    if (desert?.name !== today()) { await wait(); desert = makeDesert(makeWorld(today())); } while (desert.build(24) < 1) await wait(); this.world = desert; this.c.root.innerHTML = HTML; this.c.root.classList.toggle('touch', this.c.touch); this.scene = new RideScene(this.c.view, desert, this.id); await wait(); await this.scene.ready; this.input(); sound.start(); this.setup();
    this.c.view.mute = true; this.cine = { shots: [{ secs: 9, shot: () => ({ pos: V(0, 30, 90), look: V(0, 5, 0) }) }], i: 0, t: 0 }; this.tick(0.016); this.cine = null; this.scene.snap = true; this.c.view.mute = false; try { await this.c.view.r.compileAsync(this.c.view.scene, this.c.view.cam); } catch {}
  }
  pause(on) { this.clear(); if (on) sound.frame({ level: 0.0001 }); }
  stop() { sound.stop(); this.scene?.stop(); }

  // ---------- input ----------
  clear() { this.key = {}; this.once = {}; Object.assign(this.stick, { x: 0, y: 0, id: null }); const k = this.$('rdstick')?.firstElementChild; if (k) k.style.transform = ''; }
  input() {
    const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'shift', ShiftRight: 'shift', Space: 'space', KeyE: 'use' }, L = this.c.listen, w = this.c.canvas, s = this.stick, knob = this.$('rdstick').firstElementChild; let look = null, lx = 0, ly = 0;
    L(window, 'keydown', e => { const m = MAP[e.code]; if (m && e.target.tagName !== 'BUTTON') { if (!this.key[m]) this.once[m] = true; this.key[m] = true; e.preventDefault(); } if (e.code === 'KeyQ' && !e.repeat) this.once.knock = true; if ((e.code === 'Enter' || e.code === 'Space') && this.cine && !e.repeat) this.skip(); }); L(window, 'keyup', e => { const m = MAP[e.code]; if (m) this.key[m] = false; });
    L(w, 'pointerdown', e => { if (e.pointerType === 'touch' && s.id === null && e.clientX < innerWidth * 0.45) { s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; } else { look = e.pointerId; lx = e.clientX; ly = e.clientY; } w.setPointerCapture?.(e.pointerId); });
    L(w, 'pointermove', e => { if (e.pointerId === s.id) { let x = (e.clientX - s.ox) / 52, y = (e.clientY - s.oy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } s.x = x; s.y = y; knob.style.transform = `translate(${x * 37}px,${y * 37}px)`; } else if (e.pointerId === look) { const k = e.pointerType === 'touch' ? 0.007 : 0.005, d = (e.clientX - lx) * k; this.yaw -= d; this.off = clamp(this.off - d, -2.6, 2.6); this.offT = 1.6; this.pitch = clamp(this.pitch + (e.clientY - ly) * k * 0.7, 0.06, 0.95); lx = e.clientX; ly = e.clientY; } });
    for (const n of ['pointerup', 'pointercancel']) L(w, n, e => { if (e.pointerId === s.id) { s.id = null; s.x = s.y = 0; knob.style.transform = ''; } if (e.pointerId === look) look = null; }); L(this.$('rdskip'), 'click', () => this.skip());
  }
  pads(list) { const box = this.$('rdpads'); box.replaceChildren(...list.map(([label, k, big]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (big) b.className = 'big'; const off = () => this.key[k] = false; b.addEventListener('pointerdown', e => { e.preventDefault(); this.once[k] = true; this.key[k] = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, off); b.addEventListener('contextmenu', e => e.preventDefault()); return b; })); }
  kit(list) { this.$('rdkit').innerHTML = list.map(([k, t]) => `<span><kbd>${k}</kbd> ${t}</span>`).join(''); }
  axes() { const k = this.key, s = this.stick; return { x: clamp((k.right ? 1 : 0) - (k.left ? 1 : 0) + s.x, -1, 1), y: clamp((k.up ? 1 : 0) - (k.down ? 1 : 0) - s.y, -1, 1) }; }
  rideInput() { const a = this.axes(), i = { x: a.x, up: a.y, boost: this.key.shift, brake: a.y < -0.5, leap: this.once.space, grip: this.key.use || this.key.space }; this.once = {}; return i; }
  footInput(p, dt) {
    const a = this.axes(); if (p.speed > 1 && a.y > -0.2 && (this.offT -= dt) < 0) this.yaw += Math.atan2(Math.sin(p.face - this.yaw), Math.cos(p.face - this.yaw)) * Math.min(1, dt * 0.9);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), i = { mx: s * a.y - c * a.x, mz: c * a.y + s * a.x, soft: this.key.shift, leap: this.once.space, leapHold: this.key.space, knock: this.once.knock, hook: this.once.use }; this.once = {}; return i;
  }

  // ---------- cut scenes: a list of { secs, who, say, shot(k, t), start } ----------
  play(shots, then) { this.cine = { shots, i: -1, t: 0, then }; this.c.root.classList.add('cine'); this.nextShot(); }
  nextShot() { const c = this.cine, s = c.shots[++c.i]; if (!s) { this.endCine(); return; } c.t = 0; c.cut = true; this.c.say(s.who || '', s.say || '', s.secs + 0.3); s.start?.(); }
  endCine() { const c = this.cine; if (!c) return; this.cine = null; this.c.root.classList.remove('cine'); this.c.say(); this.once = {}; this.scene.snap = !c.soft; c.then?.(); }
  skip() { if (this.cine && !this.cine.held) this.endCine(); }
  cineShot(dt) { const c = this.cine, s = c.shots[c.i]; c.t += dt; const o = s.shot(clamp(c.t / s.secs), c.t); if (c.cut) { o.cut = true; c.cut = false; } if (c.t >= s.secs) this.nextShot(); return o; }

  // ---------- cameras ----------
  footShot(p) { const c = Math.cos(this.pitch), sx = Math.sin(this.yaw), cz = Math.cos(this.yaw), y = this.world.height(p.x, p.z), b = 10; return { pos: V(p.x - sx * b * c, y + 2 + p.lift * 0.35 + b * Math.sin(this.pitch), p.z - cz * b * c), look: V(p.x + sx * 4, y + 2.6 + p.lift * 0.6, p.z + cz * 4), fov: 60, k: 9 }; }
  rideShot(D, dt, { back = 16, high = 7.5 } = {}) { // sits behind the rider, wide in a leap, so you always feel how big it is
    const at = this.scene.at?.pos || V(D.seat.x, D.seat.y, D.seat.z), w = D.w; if ((this.offT -= dt) < 0) this.off *= Math.exp(-dt * 2.5); const q = D.at(R.seat), air = this.wide = lerp(this.wide || 0, D.jump ? 1 : 0, 1 - Math.exp(-dt * 2.2)), a = q.dir + this.off, ahead = w.dir - q.dir, b = back + air * 14 + (D.surging ? 2 : 0), s = Math.sin(a), c = Math.cos(a), g = at.y; let over = -99; for (let m = 6; m <= b + 8; m += 5) { const k = D.at(R.seat + m); if (Math.hypot(k.x - at.x + s * b, k.z - at.z + c * b) < 12) over = Math.max(over, k.y + 12.5); } // never inside the body when it arches
    const la = a + Math.atan2(Math.sin(ahead), Math.cos(ahead)) * 0.7 * (Math.abs(this.off) < 0.5 ? 1 : 0); return { pos: V(at.x - s * b, Math.max(g + high - air * 3, over), at.z - c * b), look: V(at.x + Math.sin(la) * 24, g + 0.5 - air * 2, at.z + Math.cos(la) * 24), fov: 58 + clamp((w.speed - 13) / 8) * 9 + air * 5, k: 5, lk: 6, tilt: D.rate * 0.18, low: 3 };
  }

  // From the side, to watch it go through something. Picks the flank with a clear view.
  sideShot(o, dir, k) { const y = this.world.height(o.x, o.z), at = s => ({ x: o.x + Math.cos(dir) * 40 * s + Math.sin(dir) * 14, z: o.z - Math.sin(dir) * 40 * s + Math.cos(dir) * 14 }), clear = q => Math.min(...this.world.solids.map(r => Math.hypot(r.x - q.x, r.z - q.z) - r.r)) - Math.max(0, this.world.height(q.x, q.z) - y) * 2, q = this.flank ||= clear(at(1)) > clear(at(-1)) ? at(1) : at(-1); return { pos: V(q.x, Math.max(this.world.height(q.x, q.z) + 5, y + 9 - k), q.z), look: V(o.x, y + 6, o.z), fov: 52 - 5 * k, k: 40 }; }

  // ---------- instruments ----------
  text(id, v) { const e = this.$(id); if (e.textContent !== v) e.textContent = v; }
  prompt(s) { const e = this.$('rdprompt'); if (e.dataset.s !== s) { e.dataset.s = s; e.innerHTML = s; } }
  k(key, touch) { return this.c.touch ? `the ${touch} button` : `<kbd>${key}</kbd>`; }
  lean(dir, hot) { const e = this.$('rdlean'); e.className = dir ? (dir < 0 ? 'on l' : 'on r') + (hot ? ' hot' : '') : ''; if (dir) { const t = dir < 0 ? '‹ Lean left' : 'Lean right ›'; if (e.firstElementChild.textContent !== t) e.firstElementChild.textContent = t; } }
  grip(v, on) { this.$('rdgrip').style.width = 100 * v + '%'; this.$('rdleft').classList.toggle('bad', on && v < 0.3); this.$('rdleft').classList.toggle('foot', !on); }
  hurt(k) { const h = this.$('rdhurt'); h.style.transition = 'none'; h.style.opacity = k; h.offsetWidth; h.style.transition = ''; h.style.opacity = 0; }
  mark(q, label) { // where to go, held to the screen's edge when it is behind you
    const e = this.$('rdmark'); if (!q) { e.className = ''; return; } const cam = this.c.view.cam, W = innerWidth, H = innerHeight, p = V(q.x, q.y ?? this.world.height(q.x, q.z) + 14, q.z), behind = p.clone().applyMatrix4(cam.matrixWorldInverse).z > 0; p.project(cam); let x = p.x * (behind ? -1 : 1), y = p.y; const lim = 1 - 70 / W * 2, out = behind || Math.abs(x) > lim; if (out) { x = Math.sign(x || 1) * lim; y = 0; } y = clamp(y, -0.35, 0.62); e.className = out ? x > 0 ? 'on side right' : 'on side left' : 'on'; e.style.transform = `translate(${(x + 1) / 2 * W}px,${(1 - y) / 2 * H}px)`; const s = e.lastElementChild; if (s.textContent !== label) s.textContent = label;
  }
  // points: [{ x, z, kind }] with kind: goal, gate, truck, flyer, pound, crew, knock
  map(D, me, yaw, points, range = 190) {
    const c = this.$('rdmap'), r = Math.min(devicePixelRatio || 1, 2), S = c.clientWidth; if (!S) return; if (c.width !== Math.round(S * r)) c.width = c.height = Math.round(S * r); const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, S, S); const m = S / 2, M = m - 5, k = M / range, fx = Math.sin(yaw), fz = Math.cos(yaw), TAU = 6.2832, at = o => { const x = o.x - me.x, z = o.z - me.z; return [m + (-x * fz + z * fx) * k, m - (x * fx + z * fz) * k]; };
    g.beginPath(); g.arc(m, m, M, 0, TAU); g.fillStyle = '#210c20d9'; g.fill(); g.save(); g.clip(); g.strokeStyle = '#ffeeda2b'; for (const q of [0.4, 0.75]) { g.beginPath(); g.arc(m, m, M * q, 0, TAU); g.stroke(); }
    for (const o of this.world.solids) { const [x, y] = at(o); if (Math.abs(x - m) > m + 20 || Math.abs(y - m) > m + 20) continue; g.beginPath(); g.arc(x, y, Math.max(2, o.r * k), 0, TAU); g.fillStyle = o.home ? '#ffc47a88' : '#b98570'; g.fill(); }
    if (D.up > 0.2) { g.lineCap = 'round'; g.strokeStyle = '#e8866c'; let [ax, ay] = at(D.w); const n = Math.min(80, D.w.trail.length); for (let i = 4; i < n; i += 5) { const [bx, by] = at(D.w.trail[i]); g.lineWidth = 9 * k * (1 - i / n * 0.7) + 1.5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); ax = bx; ay = by; } } g.restore();
    const beat = 0.5 + 0.5 * Math.sin(this.time * 7), col = { goal: '#2ff0dc', gate: '#ffc47a', truck: '#ff5a36', flyer: '#ff5a36', pound: '#ffeeda', crew: '#ffeeda', knock: '#ffc47a' };
    for (const o of points) { let [x, y] = at(o); const l = Math.hypot(x - m, y - m), e = M - 6, out = l > e; if (out) { if (o.kind !== 'goal' && o.kind !== 'flyer') continue; x = m + (x - m) / l * e; y = m + (y - m) / l * e; } g.fillStyle = g.strokeStyle = col[o.kind]; g.lineWidth = 2; g.beginPath(); if (o.kind === 'goal') { const s = 6 + beat * 2; g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.fill(); } else if (o.kind === 'flyer') { g.moveTo(x, y - 6); g.lineTo(x + 5, y + 5); g.lineTo(x - 5, y + 5); g.fill(); } else if (o.kind === 'pound') { g.arc(x, y, 3 + 8 * (1 - (o.beat || 0)), 0, TAU); g.stroke(); g.fillRect(x - 2, y - 2, 4, 4); } else { g.arc(x, y, o.kind === 'gate' ? 3 : 3.2, 0, TAU); g.fill(); } }
    if (D.up > 0.2) { const [x, y] = at(D.w); if (Math.hypot(x - m, y - m) < M) { g.save(); g.translate(x, y); g.rotate(yaw - D.w.dir); g.fillStyle = '#ff5a36'; g.strokeStyle = '#ffeeda'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 5); g.lineTo(0, 2); g.lineTo(-6, 5); g.closePath(); g.fill(); g.stroke(); g.restore(); } }
    const [x, y] = at(me); g.fillStyle = '#ffeeda'; g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fill(); g.strokeStyle = '#ffeedaaa'; g.lineWidth = 2; g.beginPath(); g.arc(m, m, M, 0, TAU); g.stroke();
  }
  hit(e) { sfx[e]?.(); }
}
export { sound, sfx };
