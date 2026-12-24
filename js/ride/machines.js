// House Karth's ground machines and the carrier. Each part list is merged once and shared by every copy. Noses point along +z.
import * as THREE from 'three';
import { V, C, clamp, lerp, cloth, metal, surface } from '../gl.js';
import { Kit, mats } from '../craft.js';
const tube = (r0, r1, h, n = 18) => new THREE.CylinderGeometry(r1, r0, h, n, 1), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), ball = (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b), PI = Math.PI;
const lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: C(r, g, b) });
let set; const M = () => set ||= { ...mats(), rust: metal(0x5b3423, 0.7, 0.4), sooty: metal(0x1b181a, 0.6, 0.6), eye: lamp(6, 0.5, 0.12), lit: lamp(5, 2.6, 0.9), hot: lamp(4, 0.8, 0.15), tyre: cloth(0x1c1718) };
// A slab with sloping ends and sides, seen from +z.
const wedge = (w0, w1, h, l0, l1) => { const g = box(1, h, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > 0; p.setX(i, Math.sign(p.getX(i)) * (t ? w1 : w0) / 2); p.setZ(i, Math.sign(p.getZ(i)) * (t ? l1 : l0) / 2); } const q = g.toNonIndexed(); q.computeVertexNormals(); q.setIndex([...Array(q.attributes.position.count).keys()]); return q; };
const parts = {}; const make = (name, build) => { const src = parts[name] ||= build(new Kit(), M()).into(new THREE.Group()); const g = new THREE.Group(); for (const m of src.children) { const o = new THREE.Mesh(m.geometry, m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; g.add(o); } return g; };
const wheel = (k, m, r, w, x, y, z) => { for (const s of [1, -1]) { k.add(m.tyre, tube(r, r, w, 22), s * x, y, z, 0, 0, PI / 2); k.add(m.tyre, new THREE.TorusGeometry(r * 0.94, r * 0.12, 6, 22), s * (x + w * 0.42), y, z, 0, PI / 2, 0); k.add(m.rust, tube(r * 0.55, r * 0.4, w * 0.35, 12), s * (x + w * 0.5), y, z, 0, 0, -s * PI / 2); for (let i = 0; i < 9; i++) k.add(m.tyre, box(w * 1.06, 0.12, 0.26), s * x, y + Math.cos(i * 0.698) * r, z + Math.sin(i * 0.698) * r, i * 0.698, 0, 0); } };

export class Truck { // six wheels, armoured cab, twin guns on a ring
  constructor(guns = true) {
    this.group = new THREE.Group(); this.body = make(guns ? 'truck' : 'crew', (k, m) => {
      for (const z of [2.3, 0, -2.2]) wheel(k, m, 0.85, 0.62, 1.5, 0.85, z); k.add(m.iron, box(2.1, 0.5, 6.6), 0, 1.15, 0); k.add(m.black, wedge(2.9, 1.9, 1.15, 3.1, 1.7), 0, 1.95, 1.9); k.add(m.glass, box(1.7, 0.42, 0.06), 0, 2.12, 3.1, -0.55); k.add(m.blood, box(2.95, 0.16, 2.6), 0, 1.42, 1.9); k.add(m.iron, wedge(2.4, 2.9, 0.7, 0.5, 1.4), 0, 0.95, 3.5, 0.15);
      for (const s of [1, -1]) { k.add(m.eye, box(0.3, 0.14, 0.08), s * 0.95, 1.42, 3.48); k.add(m.iron, box(0.5, 0.12, 5.9), s * 1.5, 1.86, -0.1); k.add(m.sooty, tube(0.1, 0.12, 1.5), s * 1.05, 2.5, 0.35); k.add(m.black, new THREE.ConeGeometry(0.12, 0.7, 6), s * 1.35, 1.6, 3.5, 1.2, 0, s * -0.3); }
      if (guns) { k.add(m.black, wedge(2.7, 2.2, 0.9, 3.4, 3), 0, 1.8, -1.5); k.add(m.blood, box(2.75, 0.12, 0.5), 0, 1.75, -2.6); } else { k.add(m.rust, wedge(2.7, 2.1, 1.35, 3.6, 3), 0, 2, -1.5); for (let i = 0; i < 3; i++) for (const s of [1, -1]) k.add(m.lit, box(0.05, 0.22, 0.45), s * 1.22, 2.15, -0.5 - i); k.add(m.steel, box(1.4, 0.1, 2.4), 0, 2.72, -1.5); } return k; }); this.group.add(this.body);
    if (guns) { const t = this.turret = make('turret', (k, m) => { k.add(m.iron, tube(0.95, 0.85, 0.3, 20), 0, 0, 0); k.add(m.black, wedge(1.5, 0.9, 0.8, 1.5, 0.8), 0, 0.5, 0); for (const s of [1, -1]) { k.add(m.steel, tube(0.1, 0.08, 2.4, 10), s * 0.42, 0.55, 1.5, PI / 2); k.add(m.dark, tube(0.15, 0.15, 0.4, 10), s * 0.42, 0.55, 2.6, PI / 2); } k.add(m.eye, ball(0.12), 0, 0.72, 0.6); return k; }); t.position.set(0, 2.4, -1.4); this.group.add(t); }
  }
}
export class Carrier { // a flying crane: four lift engines around an open frame, with clamps below
  constructor() {
    this.group = make('carrier', (k, m) => {
      k.add(m.black, wedge(6, 4, 2.4, 25, 21), 0, 1.6, 0); k.add(m.iron, wedge(3.4, 2, 1.6, 9, 5), 0, 3.4, 6); k.add(m.glass, box(2.4, 0.7, 0.1), 0, 2.1, 12, -0.45); k.add(m.blood, box(6.1, 0.4, 5), 0, 1.4, 4); for (let i = 0; i < 6; i++) k.add(m.sooty, box(5.2, 0.35, 0.5), 0, 2.85, -9 + i * 2);
      for (const s of [1, -1]) { for (const z of [8, -8]) { k.add(m.iron, box(9, 0.9, 2.1), s * 6.6, 1.9, z); k.add(m.iron, tube(3.1, 3.1, 1.9, 30), s * 12, 1.8, z); k.add(m.sooty, tube(2.7, 2.7, 1.94, 28), s * 12, 1.8, z); k.add(m.blood, new THREE.TorusGeometry(3.1, 0.18, 8, 34), s * 12, 2.7, z, PI / 2); k.add(m.hot, tube(1.6, 2, 0.12, 24), s * 12, 0.8, z); for (let i = 0; i < 6; i++) k.add(m.steel, box(5.6, 0.12, 0.3), s * 12, 2.8, z, 0, i * PI / 6, 0); } k.add(m.eye, box(0.3, 0.3, 0.3), s * 2.7, 0.6, 11.6); k.rod(m.steel, V(s * 2.6, 0.5, 7), V(s * 5.4, -6, 6), 0.3, 0.22); k.rod(m.steel, V(s * 2.6, 0.5, -7), V(s * 5.4, -6, -6), 0.3, 0.22); k.add(m.iron, box(0.8, 1.1, 15), s * 5.5, -6.2, 0); }
      const fin = surface(8, 6, (u, v) => [0.12 * Math.sin(u * PI), v * 4.4, -v * 2.6 - u * lerp(3.6, 1.4, v)]), fin2 = surface(8, 6, (u, v) => [-0.12 * Math.sin(u * PI), v * 4.4, -v * 2.6 - (1 - u) * lerp(3.6, 1.4, v)]); for (const s of [1, -1]) for (const f of [fin, fin2]) k.add(m.blood, f, s * 1.6, 2.6, -8, 0, 0, -s * 0.35); return k; });
  }
}
