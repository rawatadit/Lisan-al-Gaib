const KEY = 'sandwake.v1';
const fresh = () => ({ bank: 0, best: 0, runs: 0, up: {}, goals: {}, daily: {}, mute: false, taught: false });
let s = fresh();
try { s = { ...s, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
export const save = s;
export function store() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
export function today() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
