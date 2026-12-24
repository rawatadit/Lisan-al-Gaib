// House Karth's machines: the harvester, a stranded sifter truck, and the hush posts. All built in code.
// Harvester: .group with its nose along +z and its feet at y 0, about 24 m long, 14 wide, 13 high.
//   frame(dt, { work: 0..1, broken: 0..1 })   broken splits it in two halves that tilt and sink
import * as THREE from 'three';
import { V, C, clamp, lerp, smooth, metal, std, surface, join } from '../gl.js';
const tube = (r0, r1, h, n = 16) => new THREE.CylinderGeometry(r1, r0, h, n, 1), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: C(r, g, b) }), PI = Math.PI;
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647);

// Gathers geometry per material, then makes one mesh each.
export class Kit {
  constructor() { this.m = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const g = geo.clone(); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this; }
  both(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(mat, geo, x, y, z, rx, ry, rz).add(mat, geo, -x, y, z, rx, -ry, -rz); }
  rod(mat, a, b, r, n = 8) { const d = b.clone().sub(a), g = tube(r, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return this.add(mat, g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
  into(p) { for (const [mat, l] of this.m) { const o = new THREE.Mesh(join(l), mat); o.castShadow = o.receiveShadow = !mat.isMeshBasicMaterial; p.add(o); } return p; }
}
// A chamfered block from a side profile [z, y][], w wide. Faces are flat, edges catch the light.
export function prism(P, w, b = 0.14) {
  const n = P.length, cx = P.reduce((a, p) => a + p[0], 0) / n, cy = P.reduce((a, p) => a + p[1], 0) / n, inn = P.map(([z, y]) => { const d = Math.hypot(z - cx, y - cy) || 1; return [z - (z - cx) / d * b * 1.3, y - (y - cy) / d * b * 1.3]; }), pos = [], ix = [];
  const area = P.reduce((a, p, i) => { const q = P[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), quad = (a, b1, c, d) => { const k = pos.length / 3; pos.push(...a, ...b1, ...c, ...d); area < 0 ? ix.push(k, k + 2, k + 1, k, k + 3, k + 2) : ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, h = w / 2;
  const rows = [[-h, inn], [-h + b, P], [h - b, P], [h, inn]]; for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [x0, A] = rows[r], [x1, B] = rows[r + 1]; quad([x0, A[i][1], A[i][0]], [x1, B[i][1], B[i][0]], [x1, B[j][1], B[j][0]], [x0, A[j][1], A[j][0]]); }
  const tri = THREE.ShapeUtils.triangulateShape(inn.map(p => new THREE.Vector2(...p)), []); for (const s of [-1, 1]) { const k = pos.length / 3; for (const p of inn) pos.push(s * h, p[1], p[0]); for (const [a, b1, c] of tri) { const q = inn[a], u = inn[b1], v = inn[c], up = (u[0] - q[0]) * (v[1] - q[1]) - (v[0] - q[0]) * (u[1] - q[1]) > 0; (s > 0) === up ? ix.push(k + a, k + c, k + b1) : ix.push(k + a, k + b1, k + c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const block = (w, h, l, b = 0.1) => prism([[-l / 2, -h / 2], [l / 2, -h / 2], [l / 2, h / 2], [-l / 2, h / 2]], w, b);

let M; const mats = () => M ||= { shell: metal(0x5b4a3c, 0.58, 0.4), plate: metal(0x74604a, 0.6, 0.35), dark: metal(0x29282a, 0.5, 0.65), iron: metal(0x47403b, 0.48, 0.7), blood: metal(0x7a1f14, 0.55, 0.35), brass: metal(0x9a6a36, 0.4, 0.8), tread: metal(0x201f20, 0.75, 0.4), amber: lamp(7, 3.2, 0.9), red: lamp(5, 0.35, 0.1), slit: lamp(3.2, 1.7, 0.6), spice: lamp(0.05, 1.3, 1.1), hot: lamp(3.4, 0.8, 0.14) };

function track(k, x, z, len, h, w) { // one crawler: a belt of plates round its wheels
  const r = h / 2, half = len / 2 - r, per = 4 * half + 2 * PI * r, n = Math.round(per / 0.62), pad = block(w, 0.17, 0.5, 0.05), bar = block(w * 0.96, 0.16, 0.12, 0.03);
  for (let i = 0; i < n; i++) { let s = i / n * per, py, pz, a; if (s < 2 * half) { py = 0; pz = half - s; a = 0; } else if ((s -= 2 * half) < PI * r) { const q = s / r; pz = -half - Math.sin(q) * r; py = r - Math.cos(q) * r; a = q; } else if ((s -= PI * r) < 2 * half) { py = h; pz = -half + s; a = PI; } else { const q = (s - 2 * half) / r; pz = half + Math.sin(q) * r; py = r + Math.cos(q) * r; a = PI + q; } k.add(M.tread, pad, x, py, z + pz, a); k.add(M.dark, bar, x + 0, py - 0.1 * Math.cos(a), z + pz + 0.1 * Math.sin(-a), a); }
  for (let i = 0; i < 5; i++) { const q = z + lerp(-half, half, i / 4), R = i % 4 ? r * 0.62 : r * 0.86, y = i % 4 ? R + 0.12 : r; k.add(M.iron, tube(R, R, w * 0.86, 24), x, y, q, 0, 0, PI / 2); for (const s of [-1, 1]) { k.add(M.brass, tube(R * 0.35, R * 0.28, 0.2, 12), x + s * w * 0.46, y, q, 0, 0, PI / 2); for (let j = 0; j < 6; j++) k.add(M.dark, tube(0.05, 0.05, 0.1, 6), x + s * w * 0.45, y + Math.sin(j * 1.047) * R * 0.65, q + Math.cos(j * 1.047) * R * 0.65, 0, 0, PI / 2); } }
  k.add(M.shell, prism([[-half - r * 0.9, h * 1.02], [half + r * 0.9, h * 1.02], [half + r * 0.3, h * 1.32], [-half - r * 0.3, h * 1.32]], w * 1.12, 0.1), x, 0, z); k.add(M.dark, block(w * 0.5, h * 0.45, len * 0.6), x, h * 0.55, z);
}
function crust(k, R, side, n) { // hatches, boxes and pipes over a flat wall: { x, y0, y1, z0, z1 }
  for (let i = 0; i < n; i++) { const w = 0.35 + R() * 1.5, h = 0.25 + R() * 0.9, d = 0.06 + R() * R() * 0.45, y = lerp(side.y0, side.y1, R()), z = lerp(side.z0 + w / 2, side.z1 - w / 2, R()), m = [M.shell, M.plate, M.plate, M.iron, M.dark, M.blood][R() * (i % 9 ? 5 : 6) | 0]; k.add(m, block(d * 2, h, w, 0.035), side.x, y, z); if (i % 4 === 0) { const L = 1 + R() * 3; k.add(M.dark, tube(0.06, 0.06, L, 8), side.x + Math.sign(side.x) * 0.16, y, clamp(z, side.z0 + L / 2, side.z1 - L / 2), PI / 2); } }
}
function deck(k, R, z0, y0, z1, y1, w, n) { // plates bolted over a slope that runs from (z0, y0) to (z1, y1)
  const L = Math.hypot(z1 - z0, y1 - y0), a = -Math.atan2(y1 - y0, z1 - z0), rows = Math.max(1, Math.round(L / 1.3)); for (let r = 0; r < rows; r++) { let x = -w / 2 + 0.1; while (x < w / 2 - 0.5) { const q = Math.min(w / 2 - 0.1 - x, 0.7 + R() * 1.7), t = (r + 0.5) / rows, d = 0.05 + R() * 0.12; k.add([M.shell, M.plate, M.plate, M.iron, M.blood][R() * 4.25 | 0], block(q - 0.07, d * 2, L / rows - 0.07, 0.03), x + q / 2, lerp(y0, y1, t), lerp(z0, z1, t), a); for (const s of [-1, 1]) k.add(M.dark, tube(0.045, 0.045, d * 2 + 0.05, 6), x + q / 2 + s * (q / 2 - 0.14), lerp(y0, y1, t), lerp(z0, z1, t), a); x += q; } }
  for (let i = 0; i < n; i++) { const t = R(), x = (R() - 0.5) * (w - 1.2), h = 0.2 + R() * 0.4; k.add(i % 3 ? M.dark : M.iron, block(0.3 + R() * 0.7, h, 0.3 + R() * 0.8, 0.04), x, lerp(y0, y1, t) + h * 0.4, lerp(z0, z1, t), a); }
}
function rail(k, x0, x1, z0, z1, y) { const pts = [V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1)]; pts.forEach((a, i) => { const b = pts[(i + 1) % 4], L = a.distanceTo(b), n = Math.max(1, Math.round(L / 1.1)); for (const h of [0.55, 1.05]) k.rod(M.iron, a.clone().add(V(0, h, 0)), b.clone().add(V(0, h, 0)), 0.028, 5); for (let j = 0; j < n; j++) { const p = a.clone().lerp(b, j / n); k.rod(M.iron, p, p.clone().add(V(0, 1.05, 0)), 0.03, 5); } }); }
function ladder(k, x, z, y0, y1) { for (const s of [-0.28, 0.28]) k.rod(M.iron, V(x, y0, z + s), V(x, y1, z + s), 0.035, 6); for (let y = y0 + 0.3; y < y1; y += 0.36) k.rod(M.iron, V(x, y, z - 0.28), V(x, y, z + 0.28), 0.025, 5); }

export class Harvester {
  constructor() {
    mats(); this.group = new THREE.Group(); const R = rnd(4711), F = this.front = new THREE.Group(), B = this.rear = new THREE.Group(); this.group.add(F, B); this.t = 0; this.vents = [];
    let k = new Kit(); // ---- front half: intake, bridge
    for (const s of [-1, 1]) track(k, s * 5, 5.4, 9.4, 2.9, 2.5);
    k.add(M.shell, prism([[0, 2.2], [8.6, 2.2], [10.6, 3.6], [10.1, 5.4], [7.2, 6.4], [0, 6.8]], 9.2, 0.22)); k.add(M.plate, prism([[0.15, 6.6], [7, 6.2], [6.4, 7.4], [0.15, 7.9]], 7.6, 0.16)); k.add(M.dark, prism([[0, 1.5], [7.8, 1.5], [8.4, 2.4], [0, 2.4]], 6.6, 0.12));
    for (const s of [-1, 1]) { crust(k, R, { x: s * 4.6, y0: 3.7, y1: 6, z0: 0.4, z1: 8 }, 46); crust(k, R, { x: s * 3.8, y0: 6.9, y1: 7.4, z0: 0.5, z1: 5.6 }, 14); }
    k.add(M.plate, prism([[2, 7.6], [6.2, 7.2], [6.9, 8.5], [5.7, 10.1], [2.4, 10.4]], 5.2, 0.2)); k.add(M.blood, prism([[2.2, 10.3], [5.7, 10], [5.2, 10.6], [2.6, 10.8]], 4.4, 0.1)); k.add(M.dark, prism([[6.02, 8.75], [6.86, 8.72], [6.42, 9.5], [5.9, 9.5]], 4.7, 0.05)); // bridge
    for (let i = 0; i < 7; i++) k.add(M.slit, block(0.44, 0.34, 0.06, 0.01), -1.8 + i * 0.6, 9.12, 6.71, -0.5); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add(M.slit, block(0.04, 0.3, 0.5, 0.01), s * 2.62, 9.3, 3.4 + i * 0.85);
    deck(k, R, 10.1, 5.4, 7.2, 6.4, 9, 7); deck(k, R, 10.6, 3.6, 10.1, 5.4, 9, 0); deck(k, R, 7, 6.22, 6.4, 7.4, 7.4, 2); deck(k, R, 5.7, 10.1, 6.7, 8.8, 0.9, 0);
    rail(k, -3.6, 3.6, 0.5, 2, 7.8); ladder(k, 4.78, 3, 1.9, 7.4); ladder(k, -4.78, 3, 1.9, 7.4); k.rod(M.dark, V(1.6, 10.7, 3), V(1.6, 14.2, 3), 0.05); k.rod(M.dark, V(-1.7, 10.7, 3.4), V(-1.7, 13, 3.4), 0.04); k.add(M.red, new THREE.SphereGeometry(0.13, 10, 8), 1.6, 14.25, 3); k.add(M.iron, tube(0.75, 0.2, 0.35, 20), -0.4, 11.1, 3.4, 0.5);
    for (const s of [-1, 1]) { k.rod(M.iron, V(s * 4.4, 4.7, 8), V(s * 4.7, 2.2, 12.1), 0.26, 10); k.rod(M.brass, V(s * 4.5, 6, 7.4), V(s * 4.7, 3, 11.8), 0.15, 10); k.add(M.iron, tube(0.75, 0.75, 0.6, 20), s * 4.75, 1.95, 12.1, 0, 0, PI / 2); for (const z of [9.9, 8.6]) { k.add(M.dark, block(0.6, 0.45, 0.5, 0.06), s * 3.2, z > 9 ? 5.75 : 6.35, z, 0.2); k.add(M.amber, tube(0.17, 0.17, 0.04, 14), s * 3.2, z > 9 ? 5.72 : 6.32, z + 0.27, PI / 2 + 0.2); } }
    k.add(M.shell, prism([[9.4, 4.2], [12.6, 3.5], [13.2, 2.9], [12.9, 3.9], [10, 5]], 9, 0.1)); k.add(M.brass, new THREE.LatheGeometry([[0.08, 0], [0.12, 0.5], [0.24, 0.85], [0.55, 1.1], [0.5, 1.1], [0.1, 0.6]].map(p => new THREE.Vector2(...p)), 18), 5.1, 4.1, 3.9, 0, 0, -PI / 2.3); k.into(F);
    const d = this.drum = new THREE.Group(); d.position.set(0, 1.95, 12.1); F.add(d); k = new Kit(); k.add(M.iron, tube(1.15, 1.15, 8.9, 28), 0, 0, 0, 0, 0, PI / 2); const tooth = new THREE.ConeGeometry(0.2, 0.95, 5); for (let i = 0; i < 88; i++) { const a = i * 0.74, x = -4.2 + 8.4 * i / 87; k.add(i % 3 ? M.dark : M.brass, tooth, x, Math.cos(a) * 1.5, Math.sin(a) * 1.5, a); } k.into(d);
    k = new Kit(); // ---- rear half: engine, spice tanks, chutes
    for (const s of [-1, 1]) track(k, s * 5, -6, 9.4, 2.9, 2.5);
    k.add(M.shell, prism([[-10.8, 3.6], [-9.6, 2.2], [0, 2.2], [0, 6.8], [-8.6, 7.2], [-11, 6]], 9.2, 0.22)); k.add(M.dark, prism([[-9, 1.5], [0, 1.5], [0, 2.4], [-9.4, 2.4]], 6.6, 0.12)); k.add(M.plate, prism([[-8.4, 7], [-0.2, 6.7], [-0.2, 8], [-7.6, 8.3]], 5.4, 0.16)); for (const s of [-1, 1]) crust(k, R, { x: s * 4.6, y0: 3.7, y1: 6.2, z0: -9, z1: -0.4 }, 52);
    for (const s of [-1, 1]) { k.add(M.iron, new THREE.CapsuleGeometry(0.95, 5.4, 8, 24), s * 3.65, 7.75, -4.2, PI / 2); for (let i = 0; i < 5; i++) { k.add(M.brass, new THREE.TorusGeometry(0.98, 0.07, 6, 28), s * 3.65, 7.75, -6.6 + i * 1.2); } k.add(M.spice, block(0.05, 0.2, 4.2, 0.01), s * 4.6, 7.85, -4.2); }
    for (let i = 0; i < 4; i++) { const x = i % 2 ? 1.15 : -1.15, z = -2.2 - (i >> 1) * 2.7, h = 3.4 + (i % 3) * 0.55; k.add(M.dark, tube(0.62, 0.5, h, 20), x, 8 + h / 2, z); k.add(M.iron, tube(0.72, 0.72, 0.3, 20), x, 8.2, z); k.add(M.iron, tube(0.56, 0.62, 0.4, 20), x, 8 + h, z); k.add(M.hot, tube(0.42, 0.42, 0.03, 18), x, 8.2 + h, z); this.vents.push(V(x, 8.4 + h, z)); }
    deck(k, R, -11, 6, -8.6, 7.2, 9, 5); deck(k, R, -7.4, 8.28, -0.3, 8, 5.2, 8);
    rail(k, -2.5, 2.5, -8.1, -6.9, 8.25); for (let i = 0; i < 9; i++) k.add(i % 2 ? M.dark : M.hot, block(6, 0.14, 0.1, 0.02), 0, 4 + i * 0.22, -11.0 + i * 0.012, -0.1); k.add(M.shell, prism([[-10.4, 3.4], [-13.6, 1.1], [-13.9, 1.5], [-10.8, 4.4]], 4.6, 0.1)); for (const s of [-1, 1]) k.rod(M.dark, V(s * 2.2, 6.4, -10.6), V(s * 2.2, 1.6, -13.5), 0.07);
    k.rod(M.iron, V(3.2, 8.2, -7.6), V(6.6, 13.2, -8.6), 0.2, 10); k.rod(M.iron, V(3.2, 8.2, -6.6), V(6.6, 13.2, -8.6), 0.12, 8); k.rod(M.dark, V(6.6, 13.2, -8.6), V(6.6, 8, -8.6), 0.03, 5); k.add(M.dark, block(0.5, 0.7, 0.5), 6.6, 7.8, -8.6); for (const s of [-1, 1]) k.add(M.amber, tube(0.15, 0.15, 0.04, 12), s * 4.2, 6.9, -9.2, PI / 2 + 0.3); k.into(B);
    // Torn insides, seen once it breaks
    k = new Kit(); for (let i = 0; i < 26; i++) k.add(i % 4 ? M.dark : M.hot, block(0.2 + R() * 0.8, 0.2 + R(), 0.4 + R() * 1.4, 0.04), (R() - 0.5) * 7.6, 2.6 + R() * 4.6, R() * 0.6, R(), R(), R()); for (const g of [F, B]) { const q = new THREE.Group(); k.into(q); g.add(q); if (g === B) q.rotation.y = PI; }
  }
  frame(dt, { work = 1, broken = 0 } = {}) {
    this.t += dt * work; this.drum.rotation.x += dt * 2.6 * work * (1 - broken); const a = smooth(0, 0.45, broken), z = smooth(0.25, 1, broken), j = work * 0.018; this.group.position.y = (this.group.baseY || 0) + Math.sin(this.t * 31) * j * (1 - a);
    this.front.rotation.set(-0.5 * a - 0.35 * z, 0.16 * a, 0.2 * a); this.front.position.set(0.8 * a, -13 * z + 1.6 * a * (1 - z), 3.2 * a); this.rear.rotation.set(0.62 * a + 0.35 * z, -0.12 * a, -0.26 * a); this.rear.position.set(-0.6 * a, -14.5 * z + 1.1 * a * (1 - z), -3 * a); this.group.visible = broken < 0.995;
  }
}

// A sifter truck, nose along +z. The crew's ride before it broke down.
export function truck() {
  mats(); const g = new THREE.Group(), k = new Kit(), R = rnd(99); for (const s of [-1, 1]) track(k, s * 2.2, -0.2, 7.4, 1.7, 1.1);
  k.add(M.shell, prism([[-4, 1.3], [3.2, 1.3], [4.1, 2], [3.5, 2.7], [-4, 2.9]], 3.9, 0.14)); k.add(M.plate, prism([[0.9, 2.7], [3.4, 2.6], [2.7, 4.1], [1, 4.25]], 3.3, 0.14)); k.add(M.dark, prism([[2.55, 3], [3.28, 2.98], [2.8, 3.8], [2.45, 3.8]], 2.8, 0.04)); for (const s of [-1, 1]) { crust(k, R, { x: s * 1.95, y0: 1.7, y1: 2.6, z0: -3.8, z1: 3 }, 22); k.add(M.dark, tube(0.24, 0.24, 0.2, 14), s * 1.4, 2.35, 3.9, PI / 2); }
  k.add(M.iron, new THREE.CapsuleGeometry(0.85, 1.7, 8, 22), 0, 3.5, -2, 0, 0, PI / 2); for (const x of [-0.8, 0, 0.8]) k.add(M.brass, new THREE.TorusGeometry(0.88, 0.05, 6, 26), x, 3.5, -2, 0, PI / 2); k.add(M.blood, block(1.3, 0.08, 1), -0.6, 3.95, 1.7, -0.9); k.rod(M.dark, V(1.5, 2.8, -3.6), V(1.5, 5.6, -3.7), 0.04); k.into(g);
  const l = g.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshBasicMaterial({ color: C(7, 2.6, 0.5) })); l.position.set(1.5, 5.7, -3.7); g.add(l); return g;
}
// A hush post: it swallows the sound around the harvester.
export function hushPost() {
  mats(); const g = new THREE.Group(), k = new Kit(); k.add(M.dark, tube(0.16, 0.1, 3.6, 12), 0, 1.8, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094; k.rod(M.iron, V(0, 1.1, 0), V(Math.cos(a) * 0.95, -0.15, Math.sin(a) * 0.95), 0.05); k.add(M.iron, tube(0.18, 0.14, 0.1, 10), Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95); } for (let i = 0; i < 4; i++) k.add(i % 2 ? M.iron : M.blood, new THREE.LatheGeometry([[0.12, 0], [0.5 - i * 0.05, 0.14], [0.54 - i * 0.05, 0.2], [0.12, 0.12]].map(p => new THREE.Vector2(...p)), 24), 0, 2.2 + i * 0.32, 0); k.add(M.dark, block(0.4, 0.55, 0.32), 0, 1.15, 0.2); k.into(g);
  g.lamp = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 20), new THREE.MeshBasicMaterial({ color: C(6, 0.5, 0.12) })); g.lamp.rotation.x = PI / 2; g.lamp.position.y = 3.62; g.add(g.lamp); return g;
}
