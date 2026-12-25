// The ornithopter races: five fixed courses, the perks on them, and the score. No drawing here.
// The leaderboard copies total() and plausible() into its database, so raise VERSION whenever a course or a rule changes.
import { save } from './save.js';
export const VERSION = 1;

// zones: where each stretch starts, in metres. foes: raiders kept on your tail per stretch. day: 0.1 high sun to 1 dusk.
// par: seconds; quicker than that earns points. medals: bronze, silver, gold. style: the most a run could earn.
export const RACES = [
  { id: 'dunes', name: 'First Light', text: 'Open dunes and two raiders. Learn the moves.', length: 3500, day: 0.3, par: 78, medals: [3000, 5500, 8000], style: 30000,
    zones: { ambush: 0, chase: 380, canyon: 2900, flats: 2900, storm: 2900, end: 3500 }, open: 1, pillars: 150, foes: { open: 1, canyon: 1, flats: 1, storm: 2 }, hard: -0.3, missiles: 1.4 },
  { id: 'needle', name: 'The Needle', text: 'Three kilometres of canyon and five arches to thread.', length: 4300, day: 0.14, par: 95, medals: [6000, 12000, 18000], style: 60000,
    zones: { ambush: 0, chase: 330, canyon: 720, flats: 3850, storm: 3900, end: 4300 }, bend: [60, 128, 14, 61], arches: [1180, 1680, 2230, 2790, 3360], gap: 128, pillars: 170, foes: { open: 1, canyon: 2, flats: 2, storm: 2 }, hard: 0, missiles: 1.25 },
  { id: 'worm', name: 'Worm Country', text: 'Deep sand. Something huge hears every wingbeat.', length: 4400, day: 0.6, par: 98, medals: [5000, 10000, 15000], style: 60000,
    zones: { ambush: 0, chase: 330, canyon: 420, flats: 420, storm: 4000, end: 4400 }, open: 1, pillars: 190, foes: { open: 2, canyon: 2, flats: 2, storm: 3 }, hard: 0, missiles: 1.1, worm: 11, knocks: 4 },
  { id: 'storm', name: 'Stormfront', text: 'Lightning takes whoever flies highest.', length: 4700, day: 0.5, par: 104, medals: [5000, 10000, 16000], style: 60000,
    zones: { ambush: 0, chase: 330, canyon: 1000, flats: 1000, storm: 1000, end: 4700 }, open: 1, pillars: 130, foes: { open: 2, canyon: 3, flats: 3, storm: 3 }, hard: -0.25, missiles: 1, bolts: 6.5, murk: 0.55 },
  { id: 'gauntlet', name: 'The Gauntlet', text: 'Everything at once, and Captain Vess of House Karth.', length: 5700, day: 0.68, par: 126, medals: [8000, 16000, 25000], style: 90000,
    zones: { ambush: 0, chase: 330, canyon: 1300, flats: 2900, storm: 4350, end: 5700 }, arches: [1680, 2350], gap: 100, pillars: 135, foes: { open: 2, canyon: 3, flats: 3, storm: 4 }, hard: 0.1, missiles: 0.95, bolts: 8, ace: 3150 },
];
export const course = id => RACES.find(r => r.id === id);

// What each move is worth, before the combo.
export const POINTS = { missile: 300, dive: 400, arch: 400, worm: 500, bolt: 400, ace: 2500, thread: 150, slip: 100, dodged: 50, fooled: 50, missed: 150, bloom: 25, perk: 50 };
export const COMBO = { step: 0.5, max: 4, hold: 7 };

export const PERKS = {
  mend: { name: 'Repair', text: 'Hull +35', color: '#7dff8a', last: 5 },
  shield: { name: 'Shield', text: 'Stops the next hit', color: '#8fd0ff', last: 20 },
  rush: { name: 'Overdrive', text: 'Free speed', color: '#ff9b3d', last: 6 },
  double: { name: 'Double points', text: 'Everything counts twice', color: '#ffe14d', last: 12 },
  rack: { name: 'Full rack', text: 'Missiles, flares and a knocker', color: '#ff6a4d', last: 0 },
  smoke: { name: 'Smoke screen', text: 'They cannot aim', color: '#e9dcc8', last: 7 },
};

// result: { v, mode, course, score, time, finished, medal, downed, hull, metres, style }
export function total(r) {
  const c = course(r.course); return Math.floor(r.metres / 10) + r.style + (r.finished ? 1000 + 100 * Math.max(0, Math.floor(c.par - r.time)) + 10 * r.hull : 0);
}
export const medal = (id, finished, score) => finished ? course(id).medals.filter(m => score >= m).length : 0;
export function plausible(r) {
  const c = course(r.course), int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  return !!c && r.v === VERSION && int(r.metres, 0, c.length) && int(r.hull, 0, 100) && int(r.downed, 0, 60) && int(r.style, 0, c.style) && r.time > 0 && r.time < 400 && r.metres <= r.time * 114 + 60
    && (!r.finished || r.metres === c.length && r.hull > 0 && r.time >= c.length / 100) && r.score === total(r) && r.medal === medal(r.course, r.finished, r.score);
}

// ---------- the player's own records, kept in save.race ----------
export function records() { const s = save.race ||= {}; s.best ||= {}; s.done ||= {}; s.runs ||= 0; return s; }
export const unlocked = i => i === 0 || !!records().done[RACES[i - 1].id];
export function raceBest() { const l = Object.values(records().best), sum = l.reduce((a, b) => a + b.score, 0); return !l.length ? '' : `Best ${Math.max(...l.map(b => b.score)).toLocaleString('en')}`; }
