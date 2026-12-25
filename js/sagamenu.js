// The "All levels" list on the home screen: replay a level, watch its scenes, and read what the clan says about you.
import * as S from './saga.js';
import { built } from './levels.js';
import { save, store } from './save.js';
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
export class SagaMenu {
  constructor(box, { play, scene }) { this.box = box; this.play = play; this.scene = scene; }
  button(cls, title, note, fn) { const b = el('button', cls, title); b.type = 'button'; if (note) b.append(el('small', '', note)); b.onclick = fn; return b; }
  row(l, next) {
    const done = S.story.done[l.id], open = built(l.id) && S.reached(l.id), b = this.button('', l.name, done ? 'Play again' : open ? l.line : 'Locked', () => this.play(l.id)), li = el('li', done ? 'done' : l === next ? 'now' : '', b); b.disabled = !open;
    if (l.id === 3 && save.walk?.crashed) { li.append(this.button('sc', 'Watch the crash', '', () => this.scene('crash'))); if (save.walk.walked) li.append(this.button('sc', 'Meet the clan', '', () => this.scene('found'))); } return li;
  }
  draw() {
    S.catchUp(); const next = S.next(), out = [], tales = S.legends().filter(l => l.told);
    for (const act of new Set(S.LEVELS.map(l => l.act))) { const L = S.LEVELS.filter(l => l.act === act), ol = el('ol', '', ...L.map(l => this.row(l, next))); ol.style.counterReset = `n ${L[0].id - 1}`; out.push(el('h3', '', act), ol); }
    if (tales.length) out.push(el('h3', '', 'What the clan tells about you'), ...tales.map(l => el('p', 'tale', l.told, el('small', '', `What happened: ${l.real}`))));
    if (!S.story.open && next) out.push(this.button('sc', 'Unlock every level', '', () => { S.story.open = true; store(); this.draw(); })); this.box.replaceChildren(...out);
  }
}
