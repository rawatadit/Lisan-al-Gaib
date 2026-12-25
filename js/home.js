// The first screen: the campaign with its progress, and every part of the game that can be played by itself.
// It only shows and asks. main.js starts things, through the hooks:
//   campaign()   go on with the story        mode(id)   play one part by itself
//   board()      open the leaderboard        mute()     sound on or off, returns true when muted
import * as S from './saga.js';
import { save, today } from './save.js';
let raceBest = null; // the ornithopter race brings its own record line, see races.js

export const MODES = [
  { id: 'race', name: 'Ornithopter race', line: 'Five courses against raiders, worm and storm.', best: () => raceBest?.() ?? (save.fly?.best ? `Best delivery ${save.fly.best} spice` : '') },
  { id: 'ride', name: 'Worm ride', line: 'Ram House Karth’s harvesters from a worm’s back.', best: () => save.solo?.ride ? `Best ${save.solo.ride.wrecked} of 4 harvesters` : '' },
  { id: 'duel', name: 'Knife duel', line: 'One opponent, one ring of sand.', best: () => save.solo?.duel ? `Fastest win ${save.solo.duel.secs} s` : '' },
  { id: 'spice', name: 'Spice run', line: 'Drill deep and get home. New desert daily.', best: () => save.best ? `Today ${save.daily[today()] || 0}, best ever ${save.best}` : '' },
];
// Keeps the better of two results of a part played by itself.
export function keep(id, r) { const had = (save.solo ||= {})[id]; if (id === 'ride' ? !had || r.wrecked > had.wrecked : !had || r.secs < had.secs) save.solo[id] = r; }

const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const btn = (cls, fn, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.onclick = fn; return b; };

export class Home {
  constructor(box, hooks) {
    this.box = box; this.hooks = hooks; this.ready = false; this.note = 'Raising the dunes…';
    this.boardBtn = btn('', hooks.board, 'Leaderboard'); this.boardBtn.hidden = true; this.muteBtn = btn('', () => this.sound(hooks.mute()), ''); this.sound(save.mute);
    this.go = btn('hot', hooks.campaign); this.bar = el('div', 'track'); this.bar.setAttribute('role', 'img'); this.where = el('p', 'where'); this.all = btn('text', () => this.open(true), 'All levels');
    this.cards = MODES.map(m => { const pic = el('img'); pic.src = `img/${m.id}.webp`; pic.alt = ''; m.el = btn('card', () => hooks.mode(m.id), pic, el('b', '', m.name), el('span', '', m.line), el('em', '')); return m.el; });
    box.append(el('header', '', el('h1', '', 'Sandwake'), el('nav', '', this.boardBtn, this.muteBtn)), el('section', 'camp', this.go, this.bar, el('div', 'under', this.where, this.all)), el('section', 'modes', el('h2', '', 'Jump straight in'), el('div', 'cards', ...this.cards)));
    this.sheet = document.getElementById('chapters'); this.sheet.querySelector('.shut').onclick = () => this.open(false); this.sheet.onclick = e => e.target === this.sheet && this.open(false);
    addEventListener('keydown', e => { if (e.code === 'Escape' && !this.sheet.hidden) { e.preventDefault(); this.open(false); } });
    import('./races.js').then(m => { raceBest = m.raceBest; this.draw(); }).catch(() => {});
    this.draw();
  }
  open(on) { this.sheet.hidden = !on; this.box.inert = on; if (on) { this.hooks.levels(); this.sheet.querySelector('.shut').focus(); } else this.all.focus({ preventScroll: true }); }
  sound(off) { this.muteBtn.textContent = off ? 'Sound off' : 'Sound on'; }
  board(live) { this.boardBtn.hidden = !live; }
  // The desert is drawn and everything can start; or it never will, and `why` says so.
  loaded() { this.ready = true; this.draw(); }
  wait(note, failed) { this.note = note; this.failed = failed; this.draw(); }
  focus() { this.go.focus({ preventScroll: true }); }
  draw() {
    S.catchUp(); const n = S.next(), done = S.LEVELS.filter(l => S.story.done[l.id]).length, begun = done > 0;
    this.go.replaceChildren(!this.ready ? el('b', '', this.failed ? 'Cannot start' : 'Loading') : el('b', '', !n ? 'Replay the last level' : begun ? `Continue: ${n.name}` : 'Play the campaign'), el('span', '', !this.ready ? this.note : n ? n.line : 'The war is over. The desert remembers you.'));
    this.go.disabled = this.all.disabled = !this.ready; this.cards.forEach((c, i) => { c.disabled = !this.ready; const t = MODES[i].best(); c.lastElementChild.textContent = t; c.lastElementChild.hidden = !t; });
    const acts = [...new Set(S.LEVELS.map(l => l.act))]; this.bar.replaceChildren(...acts.map(a => { const L = S.LEVELS.filter(l => l.act === a), row = el('div', '', ...L.map(l => el('i', S.story.done[l.id] ? 'done' : l === n ? 'now' : ''))), g = el('div', 'act' + (L.includes(n) ? ' on' : ''), row, el('small', '', a)); g.style.flexGrow = L.length; return g; }));
    this.bar.setAttribute('aria-label', `${done} of ${S.LEVELS.length} levels finished`); this.where.textContent = `${done} of ${S.LEVELS.length} levels finished` + (S.trust() ? `, ${S.trust()} trust` : '') + (S.water() ? `, ${S.water()} litres of water` : '');
  }
}
