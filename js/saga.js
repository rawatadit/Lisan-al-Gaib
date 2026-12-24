// The story: which levels exist, in what order, and what is remembered between them.
// No drawing here, so tests can use it in node.
import { save, store } from './save.js';

// `load` brings in the level's class (see levels.js for its shape). Levels without one are not built yet.
// Levels 1 and 2 belong to main.js and flightmode.js, and 3 follows the flight, so they are started by hooks.
export const LEVELS = [
  { id: 1, name: 'Harvest', act: 'The smuggler', line: 'Dig spice for House Karth, and bring it home.' },
  { id: 2, name: 'Fly it out', act: 'The smuggler', line: 'Raiders want the haul. The storm wants everyone.' },
  { id: 3, name: 'The long walk', act: 'The stranger', line: 'Cross the clan’s sand at night with little water.' },
  { id: 4, name: 'The duel', act: 'The stranger', line: 'Joren says you are worth only your water.' },
  { id: 5, name: 'Joren’s debts', act: 'The stranger', line: 'His duties are yours now.' },
  { id: 6, name: 'First ride', act: 'The stranger', line: 'For once, you want the worm to come.' },
  { id: 7, name: 'Bring the worm', act: 'The legend', line: 'Now you are what Karth fears.' },
  { id: 8, name: 'Unite the clans', act: 'The legend', line: 'A hideout becomes a base.' },
  { id: 9, name: 'The storm war', act: 'The legend', line: 'Back into the storm, on purpose.' },
];
export const level = id => LEVELS.find(l => l.id === id);

// done[id] = the last result of that level. Trust and water are added up from there, so replays never count twice.
const fresh = () => ({ done: {}, spared: null, truth: null, spent: 0, data: {}, check: {}, open: false });
export const story = save.saga = { ...fresh(), ...save.saga };
export function restart() { for (const k in story) delete story[k]; Object.assign(story, fresh()); store(); }

const sum = k => Object.values(story.done).reduce((n, r) => n + (r[k] || 0), 0);
export const trust = () => Math.max(0, Math.min(100, sum('trust')));   // 0 to 100: how far the clans believe in you
export const water = () => Math.max(0, sum('water') - story.spent);     // litres you own
export function spend(litres) { if (water() < litres) return false; story.spent += litres; store(); return true; }
export const legends = () => LEVELS.map(l => story.done[l.id]?.legend && { level: l.id, ...story.done[l.id].legend }).filter(Boolean); // { real, told }

// The level the story is waiting on, or null at the end.
export const next = () => LEVELS.find(l => !story.done[l.id]) || null;
export const reached = id => story.open || id <= (next()?.id ?? 99);

// Store a finished level. r: { trust, water, spice, legend: { real, told }, set: { spared, truth }, data: {...} }
export function complete(id, r = {}) {
  const { set = {}, data, spice = 0, trust: t = 0, water: w = 0, legend } = r;
  if ('spared' in set) story.spared = set.spared; if ('truth' in set) story.truth = set.truth;
  if (data) story.data[id] = { ...story.data[id], ...data };
  story.done[id] = { trust: t, water: w, ...(legend ? { legend } : {}) }; delete story.check[id];
  save.bank += spice; store();
}

// Levels 1 to 3 keep their own records, so their results are turned into story results here.
const better = (id, r) => { const had = story.done[id]; if (!had || (r.trust || 0) + (r.water || 0) >= (had.trust || 0) + (had.water || 0)) complete(id, r); };
export function harvested(res) { better(1, { legend: res.dodged ? { real: `Dodged the worm ${res.dodged === 1 ? 'once' : res.dodged + ' times'} and brought ${res.haul} spice home`, told: 'the Quiet One sat a whole night under the worm’s jaw, and it forgot to close.' } : { real: `Brought ${res.haul} spice home unseen`, told: 'the Quiet One walked over the worm’s back and it dreamed of rain.' } }); }
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function walked(r) {
  const litres = Math.max(0, Math.min(3, Math.round((r.water || 0) / 33))), res = { title: 'The clan finds you', text: 'They have Maren at knifepoint, and one of them wants your water. His name is Joren.', stats: [[clock(r.time), r.best ? 'best crossing' : 'crossing']], trust: 5, water: litres, legend: { real: `Crossed the deep sand in ${clock(r.time)}`, told: 'the Quiet One crossed the deep sand in one breath, and left no footprints.' } };
  if (!story.done[2]) complete(2); better(3, res); return res;
}
// Players who were here before the story was joined up keep what they did.
export function catchUp() { if (save.goals?.home && !story.done[1]) complete(1); if ((save.walk?.crashed || save.walk?.walked) && !story.done[2]) { if (!story.done[1]) complete(1); complete(2); } if (save.walk?.walked && !story.done[3]) complete(3, { trust: 5, water: 1 }); }
