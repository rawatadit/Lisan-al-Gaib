// The ornithopter and the raider craft. Nose along +z. Parts sharing a material are merged into one mesh.
import * as THREE from 'three';
import { U, V, C, clamp, lerp, wire, std, metal, surface, weld, join } from './gl.js';
const tube = (r0, r1, h, n = 14) => new THREE.CylinderGeometry(r1, r0, h, n, 1), box = (x, y, z) => new THREE.BoxGeometry(x, y, z), ball = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
const lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: C(r, g, b) }), flip = g => { g.index.array.reverse(); g.computeVertexNormals(); return g; };
export class Kit { // gathers geometry per material, then bakes one mesh each
  constructor() { this.m = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { const g = geo.clone(); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz))); if (sx * sy * sz < 0) g.index.array.reverse(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g); return this; }
  both(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0) { for (const s of [1, -1]) this.add(mat, geo, s * x, y, z, rx, s * ry, s * rz); return this; }
  rod(mat, a, b, r0, r1 = r0, n = 10) { const d = b.clone().sub(a), g = tube(r0, r1, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); return this.add(mat, g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); }
  rods(mat, a, b, r0, r1, n) { this.rod(mat, a, b, r0, r1, n); return this.rod(mat, V(-a.x, a.y, a.z), V(-b.x, b.y, b.z), r0, r1, n); }
  into(p) { for (const [mat, l] of this.m) { const o = new THREE.Mesh(join(l), mat); o.castShadow = o.receiveShadow = !mat.isMeshBasicMaterial && !mat.transparent; p.add(o); } return p; }
}
// Body shape from cross-sections: [z, half width, half height, centre y, squareness 0..1]. An arc of it makes a hull plate.
function loft(secs) {
  const cv = k => new THREE.CatmullRomCurve3(secs.map(s => V(s[0], s[k[0]], s[k[1]])), false, 'centripetal'), A = cv([1, 2]), B = cv([3, 4]), zs = Array.from({ length: 241 }, (_, i) => A.getPoint(i / 240));
  const at = z => { let lo = 0, hi = 240; while (hi - lo > 1) { const m = lo + hi >> 1; if (zs[m].x < z) lo = m; else hi = m; } const t = (lo + clamp((z - zs[lo].x) / Math.max(1e-6, zs[hi].x - zs[lo].x))) / 240, a = A.getPoint(t), b = B.getPoint(t); return [Math.max(0, a.y), Math.max(0, a.z), b.y, clamp(b.z)]; };
  const P = (a, z, off = 0) => { const [w, h, y, q] = at(z), e = lerp(1, 0.62, q), c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e * (w + off), y + Math.sign(s) * Math.abs(s) ** e * (h + off), z]; };
  const z0 = secs[0][0], z1 = secs[secs.length - 1][0];
  const hull = (nu, nv) => weld(surface(nu, nv, (u, v) => P(u * 6.28318, lerp(z0, z1, v))), nu, nv);
  const plate = (a0, a1, p0, p1, off = 0.035, nu = 18, nv = 18) => surface(nu, nv, (u, v) => { const e = Math.min(u, 1 - u, v * 1.2, (1 - v) * 1.2) * 14; return P(lerp(a0, a1, u), lerp(p0, p1, v), off * clamp(e * 2 + 0.05)); });
  return { hull, plate, P };
}
let shared; export const mats = () => shared ||= {
  dark: metal(0x26282b, 0.5, 0.7), steel: metal(0x74706a, 0.36, 0.9), brass: metal(0xa06c34, 0.36, 0.85), paint: metal(0x94795a, 0.55, 0.35), stripe: metal(0x7c2a1c, 0.55, 0.3), slate: metal(0x6d6250, 0.5, 0.45),
  black: metal(0x121114, 0.38, 0.75), iron: metal(0x2d2224, 0.42, 0.8), blood: metal(0x5c100c, 0.4, 0.45), glass: std(0x1c130b, 0.06, 0.25, { emissive: 0x7a3a10, emissiveIntensity: 0.14, envMapIntensity: 2 }),
};
function wingSkin(base, vein, holes) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 1024, 128);
  for (let k = 0; k < 1600; k++) { x.fillStyle = `rgba(${k % 2 ? '30,18,10' : '235,195,135'},.05)`; x.fillRect(Math.random() * 1024, Math.random() * 128, 50 * Math.random(), 7 * Math.random()); }
  x.strokeStyle = vein; for (let k = 0; k < 46; k++) { x.lineWidth = k % 6 ? 1.6 : 4; x.beginPath(); x.moveTo(k * 23, 38); x.quadraticCurveTo(k * 23 + 16, 80, k * 23 + 54, 128); x.moveTo(k * 23, 38); x.lineTo(k * 23 + 22, 0); x.stroke(); }
  x.lineWidth = 3; for (const q of [38, 72, 100]) { x.beginPath(); x.moveTo(0, q); x.lineTo(1024, q + 5); x.stroke(); } x.lineWidth = 9; x.strokeRect(0, 0, 1024, 128);
  if (holes) { x.fillStyle = '#5b1009'; for (let k = 0; k < 5; k++) x.fillRect(760 + k * 40, 6, 20, 116); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const skinMat = (map, glow, opacity = 1) => wire(std(0xffffff, 0.42, 0.1, { map, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }), { surf: `float th=max(dot(-wn*sign(dot(wn,cameraPosition-vWp)),uSunDir),0.); glow=diffuseColor.rgb*uSun*${glow.toFixed(2)}*th*(1.-uNight);` });
const blade = (len, chord, sweep) => surface(56, 8, (u, v) => { const c = chord * (0.42 + 0.58 * Math.sin(Math.min(1, u * 1.02 + 0.1) * 2.9) ** 0.6) * (1 - 0.75 * u ** 9); return [u * len, 0.1 * Math.sin(v * 3.1) * (1 - u) + 0.03 * Math.sin(v * 19) * (1 - u) - u * u * 0.3, (v - 0.26) * c - u * u * sweep]; });

// Fast wings are drawn as one solid blade and a fan of faint ones, which reads as motion blur.
class Wings {
  constructor(body, list, mk) { this.list = list.map(d => { const root = new THREE.Group(); root.position.set(d.s * d.x, d.y, d.z); root.scale.x = d.s; body.add(root); const main = mk(true), ghosts = Array.from({ length: 5 }, () => mk(false)); root.add(main, ...ghosts); return { ...d, root, main, ghosts }; }); this.ph = 0; }
  // beat: strokes a second. tuck: 0 spread, 1 swept back and still.
  frame(dt, beat, tuck, bank = 0) {
    this.ph += dt * beat * 6.283; const blur = clamp((beat - 3) / 5) * (1 - tuck); for (const w of this.list) {
      const amp = w.amp * clamp(beat * 0.7) * (1 - tuck), sit = w.lift + bank * w.s * 0.08, ang = k => sit + amp * Math.sin(this.ph + w.ph + k);
      w.main.rotation.set(0.12 * Math.cos(this.ph + w.ph) * (1 - tuck), w.sweep + tuck * w.fold, lerp(ang(0), sit * 0.5 - 0.06, tuck)); w.ghosts.forEach((g, i) => { g.visible = blur > 0.02; g.rotation.set(0, w.sweep + tuck * w.fold, sit + amp * Math.sin((i / 4 - 0.5) * 2.6)); g.material.opacity = 0.17 * blur; }); }
  }
}
function wingMaker(map, glow, len, chord, sweep, spar, joint) {
  const g = blade(len, chord, sweep), solid = skinMat(map, glow), ghost = skinMat(map, glow, 0.2), k = new Kit(); k.add(spar, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.02, -chord * 0.2), V(len * 0.5, -0.05, -chord * 0.22 - sweep * 0.25), V(len * 0.985, -0.3, -chord * 0.12 - sweep * 0.97)]), 26, 0.06, 7)); k.add(joint, tube(0.17, 0.12, 0.9, 14), 0.4, 0, -0.1, 0, 0, -1.57); k.add(joint, ball(0.24, 16, 10), 0, 0, 0); for (let i = 0; i < 4; i++) k.add(joint, new THREE.TorusGeometry(0.16 - i * 0.012, 0.03, 6, 16), 0.3 + i * 0.16, 0, -0.1, 0, Math.PI / 2, 0);
  return main => { if (!main) { const m = new THREE.Mesh(g, ghost.clone()); m.material.onBeforeCompile = ghost.onBeforeCompile; m.material.customProgramCacheKey = ghost.customProgramCacheKey; m.renderOrder = 3; return m; } const o = new THREE.Group(), m = new THREE.Mesh(g, solid); m.castShadow = true; o.add(m); return k.into(o); };
}
const nozzle = (r, l) => new THREE.LatheGeometry([[r * 0.45, -l], [r * 0.72, -l * 0.94], [r * 0.8, -l * 0.6], [r * 1.02, -l * 0.42], [r * 1.05, l * 0.2], [r * 0.9, l * 0.62], [r * 0.94, l * 0.72], [r * 0.8, l], [r * 0.6, l * 0.96], [r * 0.5, l * 0.6], [r * 0.3, l * 0.55]].map(q => new THREE.Vector2(...q)), 28);
const flameMat = (r, g, b) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, uTime: U.uTime, col: { value: V(r, g, b) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float k,uTime; uniform vec3 col; void main(){ float a=pow(1.-v.y,2.2)*(.8+.2*sin(uTime*70.+v.y*22.))*k; gl_FragColor=vec4(mix(col,vec3(3.),pow(1.-v.y,8.))*a,1.); }' });
const flame = (mat, r, l) => { const g = surface(20, 14, (u, v) => { const a = u * 6.283, q = r * (1 - v) ** 0.55 * (1 + 0.35 * Math.sin(v * 5)); return [Math.cos(a) * q, Math.sin(a) * q, -v * l]; }); return new THREE.Mesh(g, mat); };

export class Ornithopter {
  constructor() {
    const g = this.group = new THREE.Group(), M = mats(), body = this.body = new THREE.Group(); g.add(body); const k = new Kit(), pi = Math.PI;
    const L = loft([[-8.9, 0.03, 0.05, 0.62, 0], [-8.2, 0.14, 0.17, 0.6, 0.2], [-6, 0.22, 0.26, 0.5, 0.3], [-3.6, 0.36, 0.42, 0.32, 0.4], [-2.2, 0.78, 0.74, 0.14, 0.4], [-0.6, 1.16, 1.02, 0.05, 0.35], [1, 1.2, 1.06, 0.02, 0.25], [2.6, 0.98, 0.92, -0.06, 0.15], [3.9, 0.56, 0.52, -0.22, 0.05], [4.5, 0.04, 0.04, -0.3, 0]]);
    k.add(M.slate, L.hull(56, 110));
    // Painted plates over a dark frame
    for (const [a, b, c, d, m] of [[0.5, 1.45, -3.4, -1.9, M.paint], [0.35, 1.5, -1.82, -0.1, M.paint], [-0.35, 0.28, -1.8, 0.2, M.paint], [-0.3, 0.32, 0.28, 2, M.paint], [-0.95, -0.42, -1.2, 1.9, M.slate], [-0.35, 0.3, 2.08, 3.5, M.slate], [0.35, 0.95, -0.02, 0.62, M.stripe], [-0.6, 0.6, -5.6, -3.6, M.paint], [-0.7, 0.7, -7.2, -5.75, M.slate]]) { k.add(m, L.plate(a, b, c, d, 0.05)); k.add(m, L.plate(pi - b, pi - a, c, d, 0.05)); }
    // Canopy: faceted glass with frames
    const top = 1.05, dome = (u, v) => { const z = lerp(0.65, 3.75, v), a = lerp(0.42, pi - 0.42, u), [x, y] = L.P(a, z), b = Math.sin(Math.min(1, v * 1.02) * pi) ** 0.55 * Math.sin((a - 0.42) / (pi - 0.84) * pi) ** 0.7; return [x * (1 + 0.04 * b), y + 0.42 * b * top, z]; };
    k.add(M.glass, surface(30, 30, dome)); for (const u of [0, 0.24, 0.5, 0.76, 1]) k.add(M.dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => V(...dome(u, i / 15)))), 40, 0.035, 6)); for (const v of [0.02, 0.3, 0.62]) k.add(M.dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => V(...dome(i / 15, v)))), 40, 0.045, 6));
    // Engines, intakes, pipes
    k.both(M.brass, nozzle(0.52, 1.25), 1.18, 0.62, -1.55, pi / 2); k.both(M.dark, tube(0.36, 0.36, 0.08, 24), 1.18, 0.62, -0.5, pi / 2); for (let i = 0; i < 6; i++) k.both(M.dark, new THREE.TorusGeometry(0.555, 0.02, 6, 30), 1.18, 0.62, -1.05 - i * 0.12); for (let i = 0; i < 9; i++) k.both(M.steel, box(0.03, 0.34, 0.1), 1.18 + Math.cos(i * 0.698) * 0.2, 0.62 + Math.sin(i * 0.698) * 0.2, -0.44, 0, 0, i * 0.698 - 1.57);
    for (const s of [1, -1]) for (const [o, r] of [[0, 0.045], [0.13, 0.03], [0.22, 0.03]]) k.add(o ? M.dark : M.steel, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.95, 0.2 - o, 0.2), V(s * 1.42, 0.12 - o, -0.6), V(s * 1.3, 0.1 - o, -1.9), V(s * 0.5, 0.22 - o * 0.5, -3)]), 30, r, 7));
    this.hot = lamp(0.1, 1.6, 1.35); k.both(this.hot, tube(0.26, 0.26, 0.05, 24), 1.18, 0.62, -2.68, pi / 2); this.fire = flameMat(0.12, 1.5, 1.25); this.flames = [1, -1].map(s => { const f = flame(this.fire, 0.3, 3.4); f.position.set(s * 1.18, 0.62, -2.72); body.add(f); return f; });
    // Wing gearbox, spine, antenna
    k.add(M.dark, new THREE.CapsuleGeometry(0.34, 1.9, 6, 16), 0, 1.12, -0.5, pi / 2, 0, 0, 1.5, 1, 0.8); for (let i = 0; i < 7; i++) k.add(M.steel, box(0.9 - i * 0.05, 0.07, 0.09), 0, 1.4 - i * 0.012, 0.35 - i * 0.26); for (let i = 0; i < 9; i++) k.add(M.dark, box(0.1, 0.16, 0.24), 0, L.P(1.571, -2.6 - i * 0.55)[1] + 0.06, -2.6 - i * 0.55); k.rod(M.steel, V(0.35, 0.95, -2), V(0.5, 2.1, -3.1), 0.02, 0.008, 6);
    // Tail fins
    const fin = surface(10, 8, (u, v) => { const c = lerp(1.5, 0.55, v); return [0.045 * Math.sin(u * pi) * (1 - v * 0.6), v * 1.9, -v * 0.95 - u * c]; }), fin2 = surface(10, 8, (u, v) => { const c = lerp(1.5, 0.55, v); return [-0.045 * Math.sin(u * pi) * (1 - v * 0.6), v * 1.9, -v * 0.95 - (1 - u) * c]; }); for (const r of [0.95, -0.95, 2.6, -2.6]) { const s = Math.abs(r) > 2 ? 0.6 : 1; for (const f of [fin, fin2]) k.add(Math.abs(r) > 2 ? M.dark : M.stripe, f, 0, 0.58, -7, 0, 0, r, s, s, s); }
    // Guns are for a later milestone; the mounts are here
    k.both(M.dark, tube(0.09, 0.07, 1.2, 12), 0.62, -0.75, 2.6, pi / 2); k.both(M.steel, box(0.26, 0.24, 0.7), 0.62, -0.72, 2);
    // Spice canisters slung underneath
    for (const s of [1, -1]) { for (const z of [-1.55, 0.95]) k.add(M.steel, tube(0.36, 0.36, 0.2, 20), s * 0.62, -1.25, z, pi / 2); for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; k.add(M.steel, tube(0.022, 0.022, 2.5, 6), s * 0.62 + Math.cos(a) * 0.33, -1.25 + Math.sin(a) * 0.33, -0.3, pi / 2); } for (const z of [-1.2, 0.6]) k.add(M.dark, box(0.12, 0.5, 0.2), s * 0.62, -0.88, z); }
    this.spice = lamp(0.03, 0.85, 0.75); this.tanks = [1, -1].map(s => { const t = new THREE.Mesh(tube(0.29, 0.29, 1, 24), this.spice), p = new THREE.Group(); p.rotation.x = pi / 2; p.position.set(s * 0.62, -1.25, -1.45); t.position.y = 0.5; p.add(t); body.add(p); return p; });
    k.into(body);
    // Landing legs fold away in flight
    this.legs = [[1, 1.7], [-1, 1.7], [1, -1.5], [-1, -1.5]].map(([s, z]) => { const p = new THREE.Group(), q = new Kit(); p.position.set(s * 0.95, -0.5, z); q.rod(M.dark, V(0, 0, 0), V(s * 0.75, -0.75, 0), 0.09, 0.07); q.rod(M.brass, V(s * 0.75, -0.75, 0), V(s * 0.95, -1.75, 0.1), 0.065, 0.05); q.add(M.dark, box(0.34, 0.09, 0.95), s * 0.95, -1.78, 0.15); q.into(p); p.s = s; body.add(p); return p; });
    const map = wingSkin('#a3794a', '#33200f'), mk = wingMaker(map, 0.24, 9.4, 1.25, 0.9, M.brass, M.dark);
    this.wings = new Wings(body, [{ s: 1, x: 0.62, y: 1.18, z: 0.35, ph: 0, amp: 0.42, lift: 0.16, sweep: -0.16, fold: 1.02 }, { s: -1, x: 0.62, y: 1.18, z: 0.35, ph: 0, amp: 0.42, lift: 0.16, sweep: -0.16, fold: 1.02 }, { s: 1, x: 0.62, y: 1.05, z: -1.1, ph: 2.4, amp: 0.42, lift: 0.02, sweep: 0.22, fold: 0.86 }, { s: -1, x: 0.62, y: 1.05, z: -1.1, ph: 2.4, amp: 0.42, lift: 0.02, sweep: 0.22, fold: 0.86 }], mk);
    this.state = { beat: 0, tuck: 0, legs: 0, heat: 0 };
  }
  frame(dt, { beat = 0, tuck = 0, legs = 0, heat = 0, bank = 0, load = 1 } = {}) {
    const s = this.state, k = r => 1 - Math.exp(-dt * r); s.beat += (beat - s.beat) * k(3); s.tuck += (tuck - s.tuck) * k(7); s.legs += (legs - s.legs) * k(2.4); s.heat += (heat - s.heat) * k(6); this.wings.frame(dt, s.beat, s.tuck, bank);
    this.legs.forEach(l => { l.rotation.z = -l.s * s.legs * 1.75; l.visible = s.legs < 0.97; }); this.flames.forEach(f => f.scale.set(0.8 + 0.3 * s.heat, 0.8 + 0.3 * s.heat, 0.15 + 1.1 * s.heat)); this.fire.uniforms.k.value = s.heat * 1.2; this.hot.color.setRGB(0.06 + 0.1 * s.heat, 0.25 + 1.9 * s.heat, 0.22 + 1.6 * s.heat); this.tanks.forEach(t => t.scale.y = Math.max(0.02, 2.35 * clamp(load)));
  }
}

export function rocket() { // shared shape for both sides' missiles
  const M = mats(), k = new Kit(); k.add(M.steel, tube(0.16, 0.16, 2, 14), 0, 0, 0, Math.PI / 2); k.add(M.blood, new THREE.ConeGeometry(0.16, 0.6, 14), 0, 0, 1.3, Math.PI / 2); for (let i = 0; i < 4; i++) k.add(M.dark, box(0.04, 0.7, 0.5), Math.cos(i * 1.571) * 0.25, Math.sin(i * 1.571) * 0.25, -0.8, 0, 0, i * 1.571 - 1.571); k.add(lamp(9, 4.5, 1.6), ball(0.24, 12, 8), 0, 0, -1.15); return k.into(new THREE.Group());
}
export class Raider {
  constructor() {
    const g = this.group = new THREE.Group(), body = this.body = new THREE.Group(); g.add(body); const S = Raider.shared ||= Raider.make(); // every copy reuses the same geometry
    for (const m of S.hull.children) { const o = new THREE.Mesh(m.geometry, m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; body.add(o); } for (const s of [1, -1]) { const f = new THREE.Mesh(S.flame, S.fire); f.position.set(s * 0.75, 0.5, -4.05); body.add(f); }
    this.muzzle = new THREE.Mesh(ball(0.42, 10, 8), S.flash); this.muzzle.position.set(1.75, -0.45, 3.7); body.add(this.muzzle); this.muzzle.visible = false;
    this.wings = new Wings(body, [{ s: 1, x: 1.1, y: 0.72, z: 0.5, ph: 0, amp: 0.36, lift: 0.3, sweep: -0.1, fold: 1 }, { s: -1, x: 1.1, y: 0.72, z: 0.5, ph: 0, amp: 0.36, lift: 0.3, sweep: -0.1, fold: 1 }, { s: 1, x: 1, y: 0.55, z: -1.5, ph: 2, amp: 0.36, lift: -0.08, sweep: 0.35, fold: 1 }, { s: -1, x: 1, y: 0.55, z: -1.5, ph: 2, amp: 0.36, lift: -0.08, sweep: 0.35, fold: 1 }], S.wing);
  }
  static make() {
    const M = mats(), k = new Kit(), pi = Math.PI, L = loft([[-5.4, 0.05, 0.05, 0.5, 0], [-4.4, 0.4, 0.3, 0.42, 0.5], [-2.4, 1.15, 0.62, 0.22, 0.6], [-0.4, 1.75, 0.8, 0.08, 0.6], [1.4, 1.45, 0.74, 0, 0.6], [3, 0.8, 0.5, -0.16, 0.6], [4.6, 0.34, 0.24, -0.42, 0.5], [5.5, 0.03, 0.03, -0.58, 0]]);
    k.add(M.black, L.hull(48, 90)); for (const [a, b, c, d, m] of [[0.4, 1.5, -2.6, -0.7, M.iron], [0.4, 1.5, -0.6, 1.2, M.iron], [-0.3, 0.32, -2.2, 1.3, M.blood], [0.5, 1.45, 1.3, 2.9, M.black], [0.35, 1.5, 3, 4.6, M.blood], [-1.3, -0.4, -1.6, 2, M.iron]]) { k.add(m, L.plate(a, b, c, d, 0.07)); k.add(m, L.plate(pi - b, pi - a, c, d, 0.07)); }
    const eye = lamp(5, 0.35, 0.12); for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const p = L.P(0.62 + i * 0.05, 3.6 - i * 0.55, 0.05); k.add(eye, ball(1, 14, 8), s * p[0], p[1], p[2], 0, s * 0.25, s * -0.5, 0.15, 0.055, 0.24); }
    for (const s of [1, -1]) { k.rod(M.iron, V(s * 0.7, -0.35, 3), V(s * 0.95, -0.95, 4.9), 0.13, 0.03, 8); k.rod(M.iron, V(s * 0.95, -0.95, 4.9), V(s * 0.45, -1.2, 5.9), 0.07, 0.01, 8); for (let i = 0; i < 5; i++) k.add(M.black, new THREE.ConeGeometry(0.1, 0.55 - i * 0.05, 5), s * (0.5 - i * 0.05), L.P(1.2, 0.4 - i * 0.85)[1] + 0.15, 0.4 - i * 0.85, -0.7, 0, s * -0.25); }
    k.both(M.iron, tube(0.3, 0.26, 1.9, 16), 1.75, -0.45, 0.7, pi / 2); k.both(M.dark, tube(0.12, 0.1, 1.9, 12), 1.75, -0.45, 2.4, pi / 2); k.both(M.steel, tube(0.16, 0.16, 0.25, 12), 1.75, -0.45, 3.3, pi / 2); k.both(M.black, box(0.9, 0.2, 0.9), 1.3, -0.25, 0.5, 0, 0, 0.3);
    k.both(M.iron, nozzle(0.5, 1), 0.75, 0.5, -3.1, pi / 2); const hot = lamp(4, 0.7, 0.15), fire = flameMat(1.8, 0.28, 0.06); fire.uniforms.k.value = 0.9; k.both(hot, tube(0.24, 0.24, 0.05, 20), 0.75, 0.5, -4, pi / 2);
    const fin = surface(8, 6, (u, v) => [0.05 * Math.sin(u * 3.14), v * 1.6, -v * 1.3 - u * lerp(1.7, 0.3, v)]), f2 = surface(8, 6, (u, v) => [-0.05 * Math.sin(u * 3.14), v * 1.6, -v * 1.3 - (1 - u) * lerp(1.7, 0.3, v)]); for (const r of [0.6, -0.6, 2.4, -2.4]) for (const f of [fin, f2]) k.add(M.blood, f, 0, 0.45, -3.6, 0, 0, r); 
    return { hull: k.into(new THREE.Group()), fire, flame: flame(fire, 0.3, 2.6).geometry, flash: lamp(9, 5, 1.6), wing: wingMaker(wingSkin('#241c1e', '#070607', true), 0.5, 8.2, 1.5, -1.6, M.iron, M.black) };
  }
  frame(dt, firing = false, side = 1) { this.wings.frame(dt, 9, 0); this.muzzle.visible = firing && Math.random() < 0.6; this.muzzle.position.x = 1.75 * side; this.muzzle.scale.setScalar(0.6 + Math.random() * 0.8); }
}
