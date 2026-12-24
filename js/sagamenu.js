// The story panel at camp: continue, replay a chapter, and what the clan says about you.
import * as S from './saga.js';
import { built } from './levels.js';
import { save, store } from './save.js';
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
export class SagaMenu {
  constructor(box, { play, scene }) { this.box = box; this.play = play; this.scene = scene; }
  button(cls, title, note, fn) { const b = el('button', cls, title); b.type = 'button'; if (note) b.append(el('small', '', note)); b.onclick = fn; return b; }
  draw() {
    this.box.classList.toggle('new', S.next()?.id === 1 && !S.story.done[1]);
    S.catchUp(); const n = S.next(), out = [el('h2', '', n?.id === 1 ? 'The story' : 'Story')], head = out[0]; if (S.trust() || S.water()) head.append(el('span', '', `${S.trust()} trust, ${S.water()} litres`));
    if (!n) out.push(el('p', '', 'The war is over. Every level is open to replay.')); else if (!built(n.id)) out.push(el('p', '', `Next is ${n.name}, which is still being built.`)); else if (n.id === 1) out.push(el('p', '', 'Bring any spice home to begin.')); else out.push(this.button('hot', `Continue: ${n.name}`, n.line, () => this.play(n.id)));
    const list = el('ol', ''); for (const l of S.LEVELS) { const done = S.story.done[l.id], ready = built(l.id), open = ready && S.reached(l.id), b = this.button('', l.name, !ready ? 'Being built' : done ? 'Play again' : open ? l.line : 'Locked', () => this.play(l.id)); b.disabled = !open; const li = el('li', done ? 'done' : '', b); if (l.id === 3 && save.walk?.crashed) li.append(this.button('sc', 'Watch the crash', '', () => this.scene('crash')), ...(save.walk.walked ? [this.button('sc', 'Meet the clan', '', () => this.scene('found'))] : [])); list.append(li); } const all = el('details', '', el('summary', '', 'All levels'), list); all.open = this.wide; all.ontoggle = () => this.wide = all.open; out.push(all);
    const L = S.legends().filter(l => l.told); if (L.length) { const t = el('details', '', el('summary', '', 'What the clan tells about you'), ...L.map(l => el('p', 'tale', l.told, el('small', '', `What happened: ${l.real}`)))); t.open = this.tales; t.ontoggle = () => this.tales = t.open; out.push(t); }
    if (!S.story.open && n) all.append(this.button('sc', 'Unlock every level', '', () => { S.story.open = true; store(); this.draw(); })); this.box.replaceChildren(...out);
  }
}
