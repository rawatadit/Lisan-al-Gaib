// The race side of FlightMode: course screen, loading, points and results. Mixed into the class in flightmode.js.
import { clamp } from './gl.js';
import { store } from './save.js';
import { makeCourse } from './course.js';
import { makeWorld, rng, hashSeed } from './world.js';
import { Flight } from './flight.js';
import { PERKS, VERSION, course as raceOf } from './races.js';
import { badge } from './raceview.js';
import * as ui from './raceui.js';
import * as sound from './flightaudio.js';
const body = document.body, $ = id => document.getElementById(id), tell = (name, detail) => dispatchEvent(new CustomEvent('sandwake:' + name, { detail }));
const set = (i, v) => { const e = $(i); if (e.textContent !== v) e.textContent = v; };

export const RaceMode = {
  openRaces() {
    if (!this.keyed) { this.keyed = true; $('perkKey').querySelector('ul').innerHTML = ui.perkKey(badge); $('raceBack').onclick = () => this.exit(); $('raceList').onclick = e => { const b = e.target.closest('[data-course]'); if (b && this.stage === 'menu') this.startRace(b.dataset.course); }; }
    this.on = true; this.paused = false; this.stage = 'menu'; sound.stop(); body.classList.add('fly', 'fended', 'race'); body.classList.remove('cine'); body.classList.toggle('touch', this.touch); $('fend').hidden = $('fpause').hidden = true; $('raceList').innerHTML = ui.cards(); $('races').hidden = false; $('races').scrollTop = 0; this.white(0);
    tell('courses'); [...$('raceList').querySelectorAll('button:enabled')].pop()?.focus({ preventScroll: true });
  },
  startRace(id) {
    const plan = raceOf(id); if (!plan) return this.openRaces(); const name = 'race-' + id;
    Object.assign(this, { race: plan, Z: plan.zones, haul: 0, on: true, paused: false, over: 0, fired: {}, replay: 0, stage: 'load', warmT: 0, warming: false });
    if (this.course?.name !== name) this.course = makeCourse(makeWorld(name, () => ({ home: { x: 0, z: 0, r: 22, top: 3.4, home: true }, rocks: [] })), plan); this.fv.racing(); this.fv.load(this.course);
  },
  loadFrame(dt) {
    const k = this.fv.work(26), t = `Reading the map, ${Math.round(k * 100)}%`, b = $('races').hidden ? $('feS') : $('raceList').querySelector(`[data-course="${this.race.id}"] small`); if (b && k < 1) b.textContent = t; if (k < 1) return;
    if (!this.warming) { this.warming = true; this.warmDone = this.raced; if (!this.raced) Promise.resolve(this.fv.warm()).catch(() => {}).then(() => this.warmDone = true); } this.warmT += dt; if (this.warmDone || this.warmT > 6) this.launchRace();
  },
  launchRace() {
    const c = this.race; this.raced = true; $('races').hidden = $('fend').hidden = $('fpause').hidden = true; body.classList.add('fly', 'race'); body.classList.remove('fended', 'cine'); this.toastT = 0; $('ftoast').className = ''; $('fpts').innerHTML = $('fperks').innerHTML = ''; $('fperks').dataset.k = ''; $('fspiceT').textContent = 'points'; $('fquit').textContent = $('fcamp').textContent = 'All courses'; this.clear(); sound.start();
    this.fv.enter(); this.view.cam.clearViewOffset(); this.view.hidePlayer = true; this.f = new Flight(this.course, { cargo: 60, knocks: c.knocks || 2, z: 0, random: rng(hashSeed(c.id)) }); this.stage = 'fly'; this.whiteT = 0.7; this.mood = this.beat = 0; this.toast(c.name, '', 2); tell('start', { mode: 'race', course: c.id, v: VERSION }); $('world').focus();
  },
  raceDone() {
    const r = this.f.report(), out = ui.settle(r); store(); this.stage = 'end'; sound.stop(); $('feT').textContent = out.title; $('feS').textContent = out.says; $('feN').innerHTML = out.nums; $('feG').innerHTML = out.rows; $('feBoard').innerHTML = ''; $('fnext').hidden = !out.next; this.nextId = out.next; $('fend').hidden = false; $('fend').scrollTop = 0; body.classList.add('fended'); $('fagain').focus({ preventScroll: true }); this.white(0); tell('score', r);
  },
  raceHud() {
    const f = this.f; set('fspice', ui.num(f.points)); set('fdist', `${ui.clock(f.t)}, ${Math.max(0, (this.Z.end - f.p.z) / 1000).toFixed(1)} km to go`);
    const c = f.combo > 1 ? `<b style="opacity:${clamp(f.comboT / 1.5, 0.35, 1).toFixed(1)}">${f.combo}×</b>` : '', el = $('fhullT'); if (el.dataset.c !== c) { el.dataset.c = c; el.innerHTML = 'Hull' + c; }
    const l = Object.entries(f.on).filter(([, v]) => v > 0), k = l.map(([a]) => a).join(), box = $('fperks'); if (box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = l.map(([a]) => `<span style="--c:${PERKS[a].color}">${PERKS[a].name}<i><u></u></i></span>`).join(''); } l.forEach(([a, v], i) => { box.children[i].querySelector('u').style.width = 100 * v / PERKS[a].last + '%'; });
  },
  raceEvent(e) { // true when the event needs nothing more
    const k = e.type, fv = this.fv; if (k === 'points') { const b = document.createElement('b'); b.textContent = `+${e.n}`; if (e.n >= 300) b.className = 'big'; const box = $('fpts'); box.append(b); if (box.children.length > 4) box.firstChild.remove(); setTimeout(() => b.remove(), 1100); }
    else if (k === 'perk') { const q = PERKS[e.kind]; this.toast(`${q.name}. ${q.text}`, 'good', 1.8); if (e.kind === 'rush') sound.sfx.whoosh(); } else if (k === 'blocked') { this.toast('Shield took it', 'good', 1.3); fv.shake = Math.max(fv.shake, 0.5); } else if (k === 'broke') this.toast('Combo lost', 'bad', 1.1); else if (k === 'static') this.toast('Lightning building. Get low', 'bad', 1.7);
    else if (k === 'bolt') { fv.bolt3(e.x, e.y ?? this.course.height(e.x, e.z), e.z); fv.shake = Math.max(fv.shake, 0.6); } else if (k === 'ready') this.toast(this.f.alive.length > 1 ? 'Raiders behind you' : 'A raider is behind you', 'bad'); else if (k === 'ace') { this.toast('Captain Vess has found you. Three hits to bring her down', 'bad', 3.6); sound.sfx.sting(); }
    else if (k === 'acehit') { fv.boom(e.x, e.y, e.z); this.toast(e.left > 1 ? 'Hit. Two more' : 'Hit. One more', 'good', 1.6); } else return false; return true;
  },
};
