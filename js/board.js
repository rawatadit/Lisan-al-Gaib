// The global leaderboard: listens for finished runs, sends them, and draws the boards. The rules are in tools/leaderboard.sql.
// The game never waits for it. Without a connection it stays quiet and keeps unsent runs for later.
//
//   window event 'sandwake:start'   { mode, course, v }                          the run's clock has started
//   window event 'sandwake:score'   { mode, course, v, score, time, finished …}  the run is over
//   open(mode, { course, onClose }) the full board
//   live                            true once the server has answered; window event 'boardlive' tells when it changes
//   <div id="feBoard"> gets the board of the run just flown, <div data-board="dunes"> the best of a course
import { URL as HOST, KEY } from './boardkey.js';
import { today } from './save.js';
import { RACES } from './races.js';

export const BOARDS = [...RACES.map(r => ({ id: `race-${r.id}`, mode: 'race', course: r.id, name: r.name })), { id: 'spice-daily', mode: 'spice', course: 'daily', name: 'Daily desert' }];
export let live = false;

// ---------- who is playing: a random key in this browser, no sign-up ----------
const STORE = 'sandwake.player'; let me = { key: '', name: '', unsent: [] };
try { me = { ...me, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch {}
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(me)); } catch {} };
const newKey = () => { me.key = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); keep(); };
export const name = () => me.name;

// ---------- server ----------
async function call(fn, args) { // the answer, or { error }. 'offline' when nothing came back
  if (!HOST) return { error: 'offline' };
  try {
    const r = await fetch(`${HOST}/rest/v1/rpc/lb_${fn}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { error: r.status >= 500 || r.status === 429 ? 'offline' : 'refused' }; setLive(true); return await r.json();
  } catch { return { error: 'offline' }; }
}
function setLive(v) { if (live === v) return; live = v; dispatchEvent(new Event('boardlive')); if (v) cards(); }
async function flush() { // runs that finished without a connection
  for (const u of [...me.unsent]) { const r = Date.now() - u.at > 864e5 ? {} : await call('finish', u.args); if (r.error === 'offline') return; me.unsent = me.unsent.filter(x => x !== u); keep(); }
}

// ---------- runs ----------
let ticket = null, last = null; // ticket: the run being played. last: { board, run, state } of the run just finished
addEventListener('sandwake:start', e => {
  const { mode, course, v } = e.detail, board = `${mode}-${course}`; last = null; if (!me.key) newKey();
  ticket = { board, answer: call('start', { p_key: me.key, p_board: board, p_v: v }) };
});
addEventListener('sandwake:score', async e => {
  const { day = today(), ...run } = e.detail, board = `${run.mode}-${run.course}`, t = ticket; ticket = null;
  const mine = last = { board, run, state: { wait: true } }; result();
  const a = t?.board === board ? await t.answer : { error: 'offline' }; let r = a;
  if (a.run) { const args = { p_key: me.key, p_run: a.run, p_result: run, p_day: day }; for (let i = 0; i < 3; i++) { r = await call('finish', args); if (r.error !== 'clock') break; await new Promise(f => setTimeout(f, 4000)); } // a slow start on the line makes the server's clock run behind
    if (r.error === 'offline') { me.unsent = [...me.unsent, { at: Date.now(), args }].slice(-10); keep(); r.later = true; } else flush(); }
  if (r.name && r.name !== me.name) { me.name = r.name; keep(); }
  if (mine === last) { mine.state = r; result(); } if (!r.error) cards();
});

// ---------- drawing ----------
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const num = n => Number(n).toLocaleString('en-US'), clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const nth = n => `${num(n)}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const of = id => BOARDS.find(b => b.id === id), unit = b => b?.mode === 'spice' ? 'Spice' : 'Score';

function table(b, d, short) {
  const row = (r, mine) => el('tr', mine ? 'me' : '', el('td', 'r', num(r.rank)), el('td', 'n', r.name || 'You, unnamed'), el('td', 's', num(r.score)), short ? null : el('td', 't', clock(r.time)));
  const body = el('tbody', '', ...d.rows.map(r => row(r, r.me)));
  if (d.me && !d.rows.some(r => r.me)) { if (d.me.rank > d.rows.length + 1) body.append(el('tr', 'gap', Object.assign(el('td'), { colSpan: 4 }))); body.append(row(d.me, true)); }
  const th = (cls, t) => Object.assign(el('th', cls, t), { scope: 'col' });
  return el('table', short ? 'lbt short' : 'lbt', el('thead', '', el('tr', '', th('r', '#'), th('n', 'Player'), th('s', unit(b)), short ? null : th('t', 'Time'))), body);
}

const WHY = { length: 'Use 2 to 16 characters.', letters: 'That has a character the board can’t show.', rude: 'Pick another name.', taken: 'Someone has that name already.', slow: 'Wait a few seconds, then try again.', offline: 'No connection to the leaderboard. Try again in a moment.' };
function nameForm(label, action, done) {
  const input = Object.assign(el('input'), { type: 'text', maxLength: 16, value: me.name, autocomplete: 'nickname', spellcheck: false, required: true, name: 'player' }), go = el('button', 'hot', action), err = el('p', 'err'); err.setAttribute('role', 'alert'); input.setAttribute('enterkeyhint', 'done');
  const f = el('form', 'lbname', el('label', '', el('span', '', label), input), go, err);
  for (const k of ['keydown', 'keyup']) f.addEventListener(k, e => { if (e.key !== 'Escape') e.stopPropagation(); }); // the game reads letters too
  f.onsubmit = async e => { e.preventDefault(); go.disabled = true; err.textContent = ''; const r = await call('name', { p_key: me.key, p_name: input.value }); go.disabled = false; if (r.error) { err.textContent = WHY[r.error] || 'That didn’t work. Try again.'; input.focus(); return; } me.name = r.name; keep(); done(); };
  return f;
}

// On the results screen: where this run stands, and the name field the first time.
async function result() {
  const box = document.getElementById('feBoard'); if (!box) return; if (!HOST || !last) { box.replaceChildren(); return; }
  const mine = last, s = mine.state; box.className = 'lbres'; box.setAttribute('aria-live', 'polite');
  const say = t => box.replaceChildren(el('p', '', t));
  if (s.wait) return say('Checking the leaderboard…');
  if (s.later) return say('No connection. This run will be sent next time you play online.'); if (s.error === 'version') return say('The leaderboard has moved to a newer version of the game. Reload the page to be ranked.');
  if (s.error === 'slow') return say('Too many runs in a short time, so this one isn’t ranked.'); if (s.error) return say('This run couldn’t be ranked.');
  const top = [s.isBest ? 'Your best run yet.' : `Your best is ${num(s.best)}.`, `${nth(s.all)} of all time, ${nth(s.today)} today.`].join(' ');
  if (!me.name) { box.replaceChildren(el('p', 'big', `This puts you ${nth(s.all)} of all time.`), nameForm('Name to show on the board', 'Post score', () => { s.name = me.name; cards(); result(); })); return; }
  const more = button('', 'Full leaderboard', () => open(mine.run.mode, { course: mine.run.course })); box.replaceChildren(el('p', 'big', top), more);
  const d = await call('board', { p_board: mine.board, p_key: me.key, p_limit: 3 }); if (mine === last && !d.error) box.replaceChildren(el('p', 'big', top), table(of(mine.board), d, true), more);
}

// On course cards: the best run so far.
export async function cards(root = document) {
  if (!live) return; await Promise.all([...root.querySelectorAll('[data-board]')].map(async c => { const b = BOARDS.find(b => b.course === c.dataset.board); if (!b) return; const d = await call('board', { p_board: b.id, p_key: me.key || null, p_limit: 1 }); if (d.error) return; c.className = 'lbcard'; c.replaceChildren(...(d.rows[0] ? [el('span', '', `Best: ${d.rows[0].name}, ${num(d.rows[0].score)}`)] : []), ...(d.me?.name ? [el('span', '', `You: ${nth(d.me.rank)}`)] : [])); }));
}

addEventListener('sandwake:courses', () => cards(document.getElementById('races') || document)); // the course screen has just been drawn

// ---------- the full board ----------
let box, now, ask = 0;
function build() {
  box = el('dialog', 'lb'); box.setAttribute('aria-labelledby', 'lbT'); document.body.append(box);
  box.addEventListener('keydown', e => e.stopPropagation()); box.addEventListener('close', () => { const f = now.onClose; now = null; f?.(); }); box.addEventListener('click', e => { if (e.target === box) box.close(); });
}
export function open(mode, { course, onClose } = {}) {
  if (!box) build(); const b = BOARDS.find(b => b.mode === mode && (!course || b.course === course)) || BOARDS[0]; now = { board: b, day: null, onClose, form: false }; if (!box.open) box.showModal(); draw(); box.scrollTop = 0;
}
async function draw() {
  const { board: b, day } = now, id = ++ask, pick = f => () => { f(); draw(); }, tab = (on, text, fn) => { const t = button(on ? 'on' : '', text, fn); t.setAttribute('aria-pressed', on); return t; };
  const x = button('x', 'Close', () => box.close()), list = el('div', 'lblist', el('p', '', 'Loading…')), foot = el('div', 'lbfoot'), at = document.activeElement?.closest?.('.lb') ? document.activeElement.textContent : '';
  const title = el('h2', '', 'Leaderboard'); title.id = 'lbT';
  box.replaceChildren(el('header', '', title, x), el('div', 'lbtabs', ...BOARDS.map(k => tab(k === b, k.name, pick(() => now.board = k)))), el('div', 'lbdays', tab(!day, 'All time', pick(() => now.day = null)), tab(!!day, 'Today', pick(() => now.day = today()))), list, foot);
  ([...box.querySelectorAll('button')].find(k => k.textContent === at) || x).focus({ preventScroll: true }); box.querySelector('.lbtabs .on').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (now.form) { foot.replaceChildren(nameForm('Your name on the board', 'Save name', pick(() => { now.form = false; result(); })), button('', 'Keep my name', pick(() => now.form = false))); foot.querySelector('input').focus(); }
  else if (me.name) { let sure = false; const gone = button('', 'Delete my scores', async () => { if (!sure) { sure = true; gone.textContent = 'Delete all my scores for good?'; return; } const r = await call('forget', { p_key: me.key }); if (r.error) { gone.textContent = 'That didn’t work. Try again'; sure = false; return; } me = { key: '', name: '', unsent: [] }; keep(); last = null; result(); cards(); if (now) draw(); }); foot.append(el('p', '', `You play as ${me.name}`), button('', 'Change name', pick(() => now.form = true)), gone); }
  const d = await call('board', { p_board: b.id, p_day: day, p_key: me.key || null, p_limit: 100 }); if (id !== ask || !now) return;
  if (d.error) list.replaceChildren(el('p', '', 'The leaderboard can’t be reached right now. Your own bests are safe on this device.'));
  else if (!d.rows.length && !d.me) list.replaceChildren(el('p', '', day ? 'Nobody has posted a run today. First place is open.' : 'Nobody has posted a run yet. First place is open.'));
  else { list.replaceChildren(table(b, d)); list.querySelector('.me')?.scrollIntoView({ block: 'nearest' }); }
}

if (HOST) call('board', { p_board: BOARDS[0].id, p_limit: 1 }).then(r => { if (!r.error && me.unsent.length) flush(); });
