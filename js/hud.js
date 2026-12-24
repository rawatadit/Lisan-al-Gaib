const $ = id => document.getElementById(id);
const fit = c => { const r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };
const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
const trace = []; let toastT = 0, penT = 0;
export function toast(msg, kind = '', secs = 2.6) { const t = $('toast'); t.textContent = msg; t.className = 'on ' + kind; toastT = secs; }
export function reset() { trace.length = 0; toastT = 0; $('toast').className = ''; }
const MOOD = { prowl: 'All quiet', leave: 'It is circling back', hunt: 'It is hunting you', circle: 'It is waiting by the rock', strike: 'Leap clear', breach: 'Leap clear' };

export function draw(run, yaw, dt, bearings = true) {
  const p = run.p, w = run.w, wd = Math.hypot(w.x - p.x, w.z - p.z);
  text('spice', String(Math.floor(p.haul))); text('cap', `of ${run.cap} spice`); $('bar').style.width = 100 * p.haul / run.cap + '%';
  text('greed', p.drilling ? `Drilling ×${p.greed.toFixed(1)}` : ''); text('knocks', String(p.decoys));
  $('leapK').className = p.leapCd > 0 ? 'off' : ''; $('knockK').className = p.decoys ? '' : 'off'; $('tKnock').textContent = `Knocker ${p.decoys}`; $('tLeap').style.opacity = p.leapCd > 0 ? 0.45 : 1; $('tKnock').style.opacity = p.decoys ? 1 : 0.45;
  const s = Math.max(0, 210 - run.t); text('sun', s > 0 ? `Sunset in ${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}` : 'Night: it hears further');
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').className = '';
  const near = w.state === 'strike' || (w.state === 'breach' && wd < 50); document.body.classList.toggle('danger', near);
  const heard = w.hearing > 0.09 && w.state === 'prowl';
  text('mood', near ? 'Leap clear' : p.rock && w.state !== 'prowl' ? 'Rock: it cannot reach you' : w.state === 'breach' ? 'It struck elsewhere' : w.state === 'hunt' && w.quiet > 1 ? 'It is searching. Stay soft' : heard ? 'It hears something' : MOOD[w.state]);

  // Seismograph: dark pen is your noise, red pen is the worm.
  penT += dt; while (penT > 0.025) { penT -= 0.025; const near2 = Math.max(0, 1 - wd / 130); trace.push([p.noise * (0.6 + 0.4 * Math.random()) * (trace.length % 2 ? 1 : -1), near2 * (w.state === 'prowl' ? 0.35 : 1) * Math.sin(run.t * 31) * (0.7 + 0.3 * Math.random())]); if (trace.length > 240) trace.shift(); }
  let [g, W, H] = fit($('trace')); g.strokeStyle = '#4a1d3822'; g.lineWidth = 1; for (let x = W - (run.t * 24) % 24; x > 0; x -= 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (const [k, c, lw] of [[1, near ? '#ffeeda' : '#e2381c', 2.4], [0, '#3a1430', 1.6]]) { g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); trace.forEach((t, i) => g.lineTo(W - (trace.length - i) * W / 240, H * 0.6 + t[k] * H * 0.36)); g.stroke(); }
  g.fillStyle = '#4a1d3833'; g.fillRect(0, H - 6, W, 6); g.fillStyle = near ? '#ffeeda' : '#e2381c'; g.fillRect(0, H - 6, W * (w.state === 'prowl' ? Math.min(1, w.alert / 0.35) : 1), 6);

  // Compass
  [g, W, H] = fit($('compass')); const fx = Math.sin(yaw), fz = Math.cos(yaw), span = 1.35, mid = W / 2;
  const at = o => { const dx = o.x - p.x, dz = o.z - p.z; return Math.atan2(-dx * fz + dz * fx, dx * fx + dz * fz); }, X = b => mid + Math.max(-1, Math.min(1, b / span)) * (mid - 22);
  g.strokeStyle = '#ffeedacc'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, 27); g.lineTo(W - 8, 27); g.moveTo(mid, 21); g.lineTo(mid, 33); g.stroke();
  g.font = '600 14px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center'; g.shadowColor = '#2a1028'; g.shadowBlur = 5;
  const by = list => list.map(o => [Math.hypot(o.x - p.x, o.z - p.z), o]).sort((a, b) => a[0] - b[0]);
  const mark = (o, d, col, shape, label) => { const b = at(o), x = X(b); g.globalAlpha = Math.abs(b) > span ? 0.5 : 1; g.fillStyle = col; g.beginPath(); shape(x); g.fill(); if (label) g.fillText(label, x, 47); g.globalAlpha = 1; };
  if (bearings) {
    for (const [d, r] of by(run.world.rocks.filter(r => !r.home)).slice(0, 2)) if (d > r.r) mark(r, d, '#d8a08c', x => { g.moveTo(x - 8, 25); g.lineTo(x - 2, 12); g.lineTo(x + 8, 25); }, '');
    const used = []; for (const [d, v] of by(run.world.veins.filter(v => v.amount > 1)).slice(0, 4)) { const x = X(at(v)), clear = used.every(u => Math.abs(u - x) > 30); used.push(x); mark(v, d, '#2ff0dc', x => { g.moveTo(x, 9); g.lineTo(x + 6, 18); g.lineTo(x, 27); g.lineTo(x - 6, 18); }, clear ? `${Math.round(d)}` : ''); }
    const hd = Math.hypot(p.x, p.z); if (hd > 24) mark({ x: 0, z: 0 }, hd, '#ffc47a', x => { g.moveTo(x - 9, 18); g.lineTo(x, 8); g.lineTo(x + 9, 18); g.rect(x - 6, 18, 12, 8); }, '');
    if (wd < 135 || w.state !== 'prowl') { const x = X(at(w)), k = 0.35 + 0.65 * Math.max(0, 1 - wd / 140); g.strokeStyle = '#ff5a36'; g.lineWidth = 3 + 3 * k; for (let i = 0; i < 3; i++) { g.globalAlpha = Math.max(0, Math.sin(run.t * 6 - i)) * 0.7 + 0.3; g.beginPath(); g.arc(x, 27, 5 + i * 6 * k, Math.PI, 0); g.stroke(); } g.globalAlpha = 1; }
  }
}
