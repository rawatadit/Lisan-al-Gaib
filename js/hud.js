const $ = id => document.getElementById(id);
const fit = c => { const r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };
const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
const trace = []; let toastT = 0, penT = 0;
export function toast(msg, kind = '', secs = 2.6) { const t = $('toast'); t.textContent = msg; t.className = 'on ' + kind; toastT = secs; }
export function reset() { trace.length = 0; toastT = 0; lastD = null; closing = 0; $('toast').className = ''; }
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

  radar(run, yaw, dt);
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
    const hm = run.world.home, hd = Math.hypot(p.x - hm.x, p.z - hm.z); if (hd > 24) mark(hm, hd, '#ffc47a', x => { g.moveTo(x - 9, 18); g.lineTo(x, 8); g.lineTo(x + 9, 18); g.rect(x - 6, 18, 12, 8); }, '');
    if (wd < 135 || w.state !== 'prowl') { const x = X(at(w)), k = 0.35 + 0.65 * Math.max(0, 1 - wd / 140); g.strokeStyle = '#ff5a36'; g.lineWidth = 3 + 3 * k; for (let i = 0; i < 3; i++) { g.globalAlpha = Math.max(0, Math.sin(run.t * 6 - i)) * 0.7 + 0.3; g.beginPath(); g.arc(x, 27, 5 + i * 6 * k, Math.PI, 0); g.stroke(); } g.globalAlpha = 1; }
  }
}

// Minimap: you are at the centre, the way you look is up. The worm is always shown; past the rim it becomes an arrow.
const RANGE = 120; let lastD = null, closing = 0;
function radar(run, yaw, dt) {
  const p = run.p, w = run.w, [g, W] = fit($('map')); if (W < 40) return; const R = W / 2 - 5, S = R / RANGE, fx = Math.sin(yaw), fz = Math.cos(yaw), TAU = Math.PI * 2;
  const at = o => { const dx = o.x - p.x, dz = o.z - p.z; return [(-dx * fz + dz * fx) * S, -(dx * fx + dz * fz) * S]; }, rim = ([x, y], m = 0) => { const l = Math.hypot(x, y), k = l > R - m ? (R - m) / l : 1; return [x * k, y * k, k < 1]; };
  const hot = w.state === 'hunt' || w.state === 'strike' || w.state === 'breach' || w.state === 'circle', beat = 0.5 + 0.5 * Math.sin(run.t * (hot ? 11 : 3));
  g.translate(W / 2, W / 2); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = '#210c20d9'; g.fill(); g.save(); g.clip();
  g.strokeStyle = '#ffeeda2b'; g.lineWidth = 1; for (const r of [40, 80]) { g.beginPath(); g.arc(0, 0, r * S, 0, TAU); g.stroke(); }
  const cone = g.createLinearGradient(0, 0, 0, -R); cone.addColorStop(0, '#ffeeda40'); cone.addColorStop(1, '#ffeeda00'); g.fillStyle = cone; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52); g.fill();
  for (const r of run.world.rocks) { const [x, y] = at(r); g.beginPath(); g.arc(x, y, Math.max(3.5, r.r * S), 0, TAU); g.fillStyle = r.home ? '#ffc47a66' : '#b98570'; g.fill(); }
  g.fillStyle = '#2ff0dc'; for (const v of run.world.veins) if (v.amount > 1) { const [x, y] = at(v), s = 3 + 1.6 * v.amount / v.full; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.75, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.75, y); g.fill(); }
  for (const d of run.decoys) { const [x, y] = at(d), q = 1 - (d.beat || 0) / 0.55; g.strokeStyle = '#ffc47a'; g.lineWidth = 1.5; g.globalAlpha = 1 - q; g.beginPath(); g.arc(x, y, 2 + q * 9, 0, TAU); g.stroke(); g.globalAlpha = 1; g.fillStyle = '#ffc47a'; g.fillRect(x - 2, y - 2, 4, 4); }
  // Where it last heard something: that is where it will strike.
  if (w.state === 'hunt' || w.state === 'strike') { const [x, y] = at(w.state === 'strike' ? { x: w.sx, z: w.sz } : w.heard), r = Math.max(5, 7 * S) + 2 * beat; g.strokeStyle = '#ff5a36'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
  // Its body follows its real path, thick at the head.
  const tr = w.trail, n = Math.min(78, tr.length); g.lineCap = 'round'; g.strokeStyle = hot ? '#ff5a36' : '#e8866c'; let [ax, ay] = at(w); for (let i = 3; i < n; i += 4) { const [bx, by] = at(tr[i]); g.lineWidth = 5.5 * (1 - i / n * 0.75); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); ax = bx; ay = by; }
  g.restore(); const [hx, hy, out] = rim(at(w), 7), rel = out ? Math.atan2(hx, -hy) : Math.atan2(-Math.sin(w.dir) * fz + Math.cos(w.dir) * fx, Math.sin(w.dir) * fx + Math.cos(w.dir) * fz);
  if (hot) { g.strokeStyle = '#ff5a36'; g.lineWidth = 2; g.globalAlpha = 1 - beat; g.beginPath(); g.arc(hx, hy, 6 + 9 * beat, 0, TAU); g.stroke(); g.globalAlpha = 1; }
  g.save(); g.translate(hx, hy); g.rotate(rel); g.fillStyle = '#ff5a36'; g.strokeStyle = '#ffeeda'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 6); g.lineTo(0, 3); g.lineTo(-6.5, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
  const [cx, cy, away] = rim(at(run.world.home), 7); g.fillStyle = '#ffc47a'; if (away || Math.hypot(cx, cy) > 12) { g.beginPath(); g.moveTo(cx - 6, cy); g.lineTo(cx, cy - 6); g.lineTo(cx + 6, cy); g.lineTo(cx + 4, cy); g.lineTo(cx + 4, cy + 5); g.lineTo(cx - 4, cy + 5); g.lineTo(cx - 4, cy); g.fill(); }
  g.save(); g.rotate(Math.atan2(-Math.sin(p.face) * fz + Math.cos(p.face) * fx, Math.sin(p.face) * fx + Math.cos(p.face) * fz)); g.fillStyle = '#ffeeda'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2.5); g.lineTo(-5, 5); g.fill(); g.restore();
  g.strokeStyle = hot ? '#ff5a36' : '#ffeedaaa'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
  const d = Math.hypot(w.x - p.x, w.z - p.z); if (lastD !== null && dt > 0) closing += ((lastD - d) / dt - closing) * Math.min(1, dt * 2.5); lastD = d; text('far', d < 12 ? 'Worm right here' : `Worm ${Math.round(d / 5) * 5} m${closing > 1.5 ? ', closing' : closing < -1.5 ? ', leaving' : ''}`); $('far').className = d < 60 && closing > 1.5 ? 'near' : '';
}
