// The planted knocker: a weighted hammer on a spike. The same device as in the open desert.
import * as THREE from 'three';
import { C, metal, clamp } from '../gl.js';
export function knocker(scene) {
  const g = new THREE.Group(), steel = metal(0x55504a), red = metal(0xa8341f, 0.5, 0.35), add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, t = (a, b, h, n = 18) => new THREE.CylinderGeometry(b, a, h, n);
  add(t(0.01, 0.05, 0.7), steel, 0, 0.15, 0); add(t(0.065, 0.065, 0.5), steel, 0, 0.7, 0); for (const y of [0.48, 0.92]) add(t(0.095, 0.095, 0.045), red, 0, y, 0); const ham = add(t(0.16, 0.16, 0.13, 22), red, 0, 0.78, 0); add(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshBasicMaterial({ color: C(4, 1.9, 0.4) }), 0, 1.0, 0); g.visible = false; scene.add(g);
  g.frame = (k, y) => { g.visible = !!k; if (k) { g.position.set(k.x, y, k.z); ham.position.y = 0.56 + 0.28 * clamp(k.beat / 0.42); } }; return g;
}
