// Words and markup for the races: the course screen, the results, and the small instruments.
import { RACES, PERKS, records, unlocked, course } from './races.js';
const MEDAL = ['No medal', 'Bronze', 'Silver', 'Gold'], num = n => n.toLocaleString('en'), clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
export { num, clock };
export const HTML = `<div id="races" hidden><div><header><h2>Ornithopter race</h2><p>Same craft and same maps for everyone. Score by flying fast and flying well. Chain moves for a combo of up to 4×.</p></header>
  <ul id="raceList"></ul><section id="perkKey"><h3>Drops to grab</h3><ul></ul></section><button id="raceBack" type="button">Back</button></div></div>`;
// A small elevation drawing of each course: its stretches, arches and storm.
function strip(r) {
  const X = z => (z / r.length * 300).toFixed(1), Z = r.zones; let s = '', ground = 'M0 44'; for (let i = 0; i <= 60; i++) { const z = i / 60 * r.length, can = !r.open && z > Z.canyon && z < Z.flats, h = can ? 16 + 5 * Math.sin(i * 2.7) : 38 - 3.5 * Math.abs(Math.sin(i * 0.9 + r.length)); ground += `L${i * 5} ${h.toFixed(1)}`; }
  s += `<path class="g" d="${ground}L300 48L0 48Z"/>`; if (Z.storm < r.length) s += `<rect class="s" x="${X(Z.storm)}" width="${X(r.length - Z.storm)}" height="48"/>`; for (const a of r.arches || []) s += `<path class="a" d="M${X(a) - 5} 40v-8a5 5 0 0 1 10 0v8"/>`; if (r.worm) s += '<path class="w" d="M96 40c4-26 26-26 30-2M196 40c4-26 26-26 30-2"/>'; if (r.bolts) for (const z of [0.62, 0.85]) { const x = 300 * z; s += `<path class="b" d="M${x} 4l-7 15h7l-6 15"/>`; } if (r.ace) s += `<path class="r" d="M${X(r.ace)} 20l9 5-9 5 3-5z"/>`;
  return `<svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
}
export function cards() {
  const S = records(); return RACES.map((r, i) => { const b = S.best[r.id], open = unlocked(i); return `<li class="${open ? '' : 'shut'}"><button type="button" data-course="${r.id}" ${open ? '' : 'disabled'}><b>${i + 1}. ${r.name}</b><span>${open ? r.text : `Finish ${RACES[i - 1].name} to open it`}</span>${strip(r)}<small>${b ? `<em class="m${b.medal}">${MEDAL[b.medal]}</em> Best ${num(b.score)}` : open ? `${(r.length / 1000).toFixed(1)} km. Bronze at ${num(r.medals[0])}` : ''}</small></button><div data-board="${r.id}"></div></li>`; }).join('');
}
export const perkKey = badge => Object.entries(PERKS).map(([k, p]) => `<li><img src="${badge(k, 96).toDataURL()}" alt=""><span><b>${p.name}</b>${p.text}</span></li>`).join('');
// Stores the run and returns what to say about it.
export function settle(r) {
  const S = records(), c = course(r.course), old = S.best[r.course], best = !old || r.score > old.score || r.score === old.score && r.time < old.time, i = RACES.indexOf(c); S.runs++; if (best) S.best[r.course] = { score: r.score, time: r.time, medal: Math.max(r.medal, old?.medal || 0) }; const first = r.finished && !S.done[r.course]; if (r.finished) S.done[r.course] = 1;
  const next = r.finished && r.medal < 3 ? `${MEDAL[r.medal + 1]} at ${num(c.medals[r.medal])}.` : '', says = r.finished ? r.medal ? `${MEDAL[r.medal]} medal. ${next}` : next : `Shot down after ${(r.metres / 1000).toFixed(1)} km.`;
  const under = Math.max(0, Math.floor(c.par - r.time)), rows = [['Distance', Math.floor(r.metres / 10)], ['Moves', r.style], ...(r.finished ? [['Finished', 1000], [`${under} s under ${c.par} s`, 100 * under], [`Hull ${r.hull}%`, 10 * r.hull]] : [])];
  return { title: r.finished ? c.name : 'Shot down', says: `${best && old ? 'Your best yet. ' : ''}${says}${first && RACES[i + 1] ? ` ${RACES[i + 1].name} is open.` : ''}`.trim(), nums: `<div><b class="m${r.medal}">${num(r.score)}</b>points</div><div><b>${clock(r.time)}</b>time</div><div><b>${r.downed}</b>raiders down</div>`, rows: rows.map(([a, b]) => `<li class="row"><span>${a}</span><b>${num(b)}</b></li>`).join(''), next: r.finished || S.done[r.course] ? RACES[i + 1]?.id : null };
}
