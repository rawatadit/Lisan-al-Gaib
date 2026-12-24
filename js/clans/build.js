// The seven buildings and the water basin. Each kind draws whatever level it has reached.
import * as THREE from 'three';
import { V, C, clamp, lerp, cloth, metal, std, wire, surface, noise3, U } from '../gl.js';
import { Kit, Ornithopter } from '../craft.js';
import { PLOTS, TOWERS } from './hold.js';
const cyl = (r0, r1, h, n = 18) => new THREE.CylinderGeometry(r1, r0, h, n, 1), box = (x, y, z) => new THREE.BoxGeometry(x, y, z, 2, 2, 2), ball = (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b), lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: C(r, g, b) });
const lathe = (pts, n = 30) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
let shared; export const M = () => shared ||= {
  mud: wire(std(0x8a6240, 0.96, 0, { side: THREE.DoubleSide }), { land: true, vpars: 'varying vec3 vO;', vertex: '#include <begin_vertex>\n vO=position;', fpars: 'varying vec3 vO;', surf: 'vec4 a=tri(tRock,vWp,wn,.22),b=tri(tGrain,vWp,wn,.6); wn=normalize(wn+a.xyz*.45+b.xyz*.22); float band=fbm(vec2(vWp.y*1.7+a.w,3.)); diffuseColor.rgb*=(.5+.75*a.w)*(.8+.4*band); cav=.45+.6*a.w; float s=smoothstep(.55,.95,wn.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.28,.16),s*.6);' }),
  wood: cloth(0x3f2819), dark: metal(0x2a2b2e, 0.5, 0.7), steel: metal(0x76706a, 0.36, 0.9), brass: metal(0xa06c34, 0.36, 0.85), red: cloth(0x9c2f1c), sack: cloth(0x9a7a54), tan: cloth(0x7c6144), bone: wire(std(0xcdbb95, 0.62, 0, { side: THREE.DoubleSide }), { land: true, surf: 'vec4 a=tri(tRock,vWp,wn,.5); wn=normalize(wn+a.xyz*.35); diffuseColor.rgb*=.55+.6*a.w; cav=.5+.5*a.w;' }), glow: lamp(5, 2.4, 0.8), spice: lamp(0.03, 0.95, 0.82),
  water: new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 p; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying vec3 p; uniform float uTime; uniform vec3 uTop,uLow,uSun,uSunDir; void main(){ vec2 q=p.xz*2.1; vec2 d=vec2(sin(q.x*1.3+uTime*1.1)+sin(q.y*2.1-uTime*.9+q.x),cos(q.y*1.7+uTime*.8)+sin(q.x*2.3+uTime*1.3))*.035; vec3 n=normalize(vec3(d.x,1.,d.y)),e=normalize(cameraPosition-p),r=reflect(-e,n); float f=.06+.94*pow(1.-max(dot(n,e),0.),4.); vec3 sky=mix(uLow,uTop,smoothstep(0.,.6,r.y)); vec3 c=mix(vec3(.006,.05,.055),sky,f)+uSun*pow(max(dot(r,uSunDir),0.),240.)*3.+vec3(0.,.05,.045)*pow(sin(q.x*.7+uTime)*sin(q.y*.6-uTime*.7),2.); gl_FragColor=vec4(c,1.); }' }),
};
const tubeOf = (pts, r, n = 30) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 7);
const lampPost = (k, x, z, h = 2.6) => { const m = M(); k.add(m.wood, cyl(0.08, 0.05, h), x, h / 2, z); k.add(m.dark, cyl(0.14, 0.05, 0.12, 8), x, h + 0.28, z); k.add(m.glow, ball(0.1, 12, 8), x, h + 0.1, z); };

// Every maker gets (kit, level, group) with +z facing the middle of the hold.
const MAKE = {
  trap(k, n) { // tall scoops that wring water out of the wind
    const m = M(); for (let i = 0; i < n; i++) { const x = [0, -5.4, 5.4][i], z = [0, -1.8, -1.8][i], h = [11, 9, 9.6][i];
      k.add(m.mud, surface(28, 16, (u, v) => { const a = -u * 6.283, r = lerp(1.9, 1.05, v ** 0.7) * (1 + 0.05 * Math.sin(v * 40)); return [Math.cos(a) * r, v * h, Math.sin(a) * r]; }), x, 0, z);
      k.add(m.mud, surface(30, 22, (u, v) => { const a = -u * 6.283, e = v * 1.45, r = 1.05 + 1.25 * v ** 1.6, y = Math.sin(e) * 2.5, f = (1 - Math.cos(e)) * 2.6; return [Math.cos(a) * r, y + Math.sin(a) * r * -Math.sin(e), f + Math.sin(a) * r * Math.cos(e)]; }), x, h, z);
      for (let q = 0; q < 6; q++) k.add(m.dark, box(3.6 - Math.abs(q - 2.5) * 0.35, 0.06, 0.5), x, h + 0.65 + q * 0.68, z + 2.35, 0.55); for (let q = 0; q < 3; q++) k.add(m.brass, new THREE.TorusGeometry(1.9 - q * 0.24, 0.07, 6, 30), x, 1.4 + q * 2.6, z, Math.PI / 2);
      k.add(m.brass, tubeOf([V(x, 1.2, z + 1.8), V(x, 0.7, z + 3), V(x * 0.6, 0.35, 4), V(0, 0.4, 5.2)], 0.12)); }
    k.add(m.brass, lathe([[0, 0], [1.1, 0], [1.25, 0.2], [1.25, 1.5], [1, 1.9], [0, 2.05]]), 0, 0, 6); lampPost(k, 2.6, 6);
  },
  press(k, n) { // rollers over glowing vats
    const m = M(); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 5; k.add(m.mud, box(3.8, 1, 5.2), x, 0.4, 0); k.add(m.brass, lathe([[0, 0.1], [1.35, 0.1], [1.5, 0.3], [1.5, 1.2], [1.36, 1.25], [1.34, 0.95], [0, 0.93]]), x, 0.8, 1); k.add(m.spice, new THREE.CircleGeometry(1.33, 30), x, 1.86, 1, -Math.PI / 2); k.add(m.steel, cyl(0.8, 0.8, 2.5, 28), x, 3.2, 1, 0, 0, Math.PI / 2); for (let q = 0; q < 14; q++) { const a = q / 14 * 6.283; k.add(m.dark, box(2.5, 0.09, 0.12), x, 3.2 + Math.sin(a) * 0.8, 1 + Math.cos(a) * 0.8, -a); } for (const s of [-1, 1]) { k.add(m.wood, box(0.28, 4.4, 0.4), x + s * 1.55, 2.6, 1); k.add(m.wood, box(0.24, 4.4, 0.3), x + s * 1.55, 2.4, -1.3, 0.35); k.add(m.brass, cyl(0.4, 0.4, 0.2), x + s * 1.75, 3.2, 1, 0, 0, Math.PI / 2); } k.add(m.wood, box(3.7, 0.3, 0.5), x, 4.8, 1);
      k.add(m.dark, cyl(0.42, 0.3, 5.5), x + 1, 3.4, -1.7); k.add(m.dark, cyl(0.42, 0.42, 0.15), x + 1, 6.2, -1.7); for (let q = 0; q < 3; q++) k.add(m.sack, new THREE.CapsuleGeometry(0.34, 0.5, 5, 12), x - 1 + q * 0.7, 1.15, -1.6 + 0.2 * q, Math.PI / 2, q, 0, 1, 1, 0.8); }
    lampPost(k, -2.5 * n, 3.6);
  },
  halls(k, n) { // long tents on bent ribs
    const m = M(); for (let i = 0; i < n * 2; i++) { const x = ((i % 2) - 0.5) * 6.4 + 0.6 * Math.sin(i * 3), z = (i / 2 | 0) * -5.2 + 4, L = 4.4, w = 2.6, h = 2.7; k.add([m.sack, m.tan, m.red][(i * 2 + (i > 3)) % 3], surface(40, 22, (u, v) => { const a = v * Math.PI, t = u * 2 - 1, r = 1 - 0.14 * Math.abs(Math.sin(u * Math.PI * 4)) ** 0.6 * Math.sin(a), q = 1 - 0.3 * Math.abs(t) ** 6; return [Math.cos(a) * w * r * q, Math.max(0, Math.sin(a)) ** 0.8 * h * r * q, t * L / 2 * 1.05]; }), x, 0, z); for (let q = 0; q < 5; q++) k.add(m.bone, tubeOf(Array.from({ length: 9 }, (_, j) => { const a = j / 8 * Math.PI, c = 1 - 0.3 * Math.abs(q / 2 - 1) ** 6; return V(Math.cos(a) * w * 1.02 * c, Math.sin(a) ** 0.8 * h * 1.02 * c, (q / 4 - 0.5) * L * 1.02); }), 0.07, 24), x, 0, z); k.add(m.dark, new THREE.CircleGeometry(1.35, 24, 0, Math.PI), x, 0.05, z + L / 2 * 0.98); k.add(m.glow, ball(0.13), x + 0.3, 1.9, z + L / 2 + 0.15); k.add(m.sack, surface(10, 8, (u, v) => [(u - 0.5) * 2.6, 2.1 - v * 0.7, v * 1.5 + 0.08 * Math.sin(u * 12)]), x, 0, z + L / 2 * 0.95); for (const s of [-1, 1]) k.add(m.wood, cyl(0.04, 0.04, 1.5), x + s * 1.25, 0.75, z + L / 2 + 1.4); }
  },
  racks(k, n) { // knockers hung ready to throw
    const m = M(); for (let i = 0; i <= n; i++) { const x = (i - n / 2) * 2.3; k.add(m.wood, box(0.16, 2.3, 0.16), x - 0.9, 1.15, 0); k.add(m.wood, box(0.16, 2.3, 0.16), x + 0.9, 1.15, 0); k.add(m.wood, box(2.1, 0.16, 0.2), x, 2.25, 0); k.add(m.wood, box(2, 0.12, 0.7), x, 0.35, 0.1); for (const q of [-0.45, 0.45]) { k.add(m.steel, cyl(0.02, 0.09, 0.9), x + q, 0.75, 0.15); k.add(m.steel, cyl(0.12, 0.12, 0.7), x + q, 1.45, 0.15); k.add(m.red, cyl(0.29, 0.29, 0.24, 24), x + q, 1.6, 0.15); k.add(m.glow, ball(0.07, 10, 8), x + q, 1.9, 0.15); } } lampPost(k, -n * 1.2 - 2, 1);
  },
  yard(k, n) { // a gate of worm ribs, hooks and rope, one pair of ribs per crew
    const m = M(); for (let i = 0; i < n + 1; i++) { const z = 3 - i * 3.4, h = 9.5 - i * 0.7, w = 5 - i * 0.2; for (const s of [-1, 1]) k.add(m.bone, surface(12, 40, (u, v) => { const a = -u * 6.283, t = v * 1.72, r = 0.5 * (1 - v) ** 0.7 + 0.03, x = s * (w * Math.cos(t * 0.95 - 0.12)), y = Math.sin(t) * h * 0.95; return [x + Math.cos(a) * r, y - 0.4 + Math.cos(a) * r * 0.4, z + Math.sin(a) * r * 1.3]; })); }
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 2.8, z = 5.4; k.add(m.wood, box(2.2, 0.14, 0.16), x, 1.7, z); for (const s of [-1, 1]) k.add(m.wood, box(0.13, 1.8, 0.13), x + s, 0.9, z); for (let q = 0; q < 4; q++) { const X = x - 0.75 + q * 0.5; k.add(m.steel, tubeOf([V(X, 0.15, z + 0.35), V(X, 1.9, z + 0.05), V(X, 2.5, z), V(X, 2.65, z + 0.3), V(X, 2.35, z + 0.45)], 0.035, 24)); } for (let q = 0; q < 4; q++) k.add(m.sack, new THREE.TorusGeometry(0.42 - q * 0.02, 0.07, 8, 26), x + 0.3, 0.1 + q * 0.13, z + 1.3, Math.PI / 2); }
    lampPost(k, 6.4, 5); lampPost(k, -6.4, 5);
  },
  hangar(k, n, g) { // netting over parked ornithopters
    const m = M(); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 9.5, z = -Math.abs(i - (n - 1) / 2) * 2; const c = new Ornithopter(); c.group.scale.setScalar(0.72); c.group.position.set(x, 1.7, z); c.group.rotation.y = 0.12 * (i - 1); c.frame(0.5, { tuck: 1, load: 0 }); c.frame(3, { tuck: 1, load: 0 }); g.add(c.group); for (const [a, b] of [[-4, 3.4], [4, 3.4], [-4, -4.6], [4, -4.6]]) k.add(m.wood, cyl(0.11, 0.07, 5.2), x + a, 2.6, z + b); k.add(m.tan, surface(34, 34, (u, v) => { const e = Math.min(1, 5 * u * (1 - u)) * Math.min(1, 5 * v * (1 - v)); return [(u - 0.5) * 8.6, 5.2 - 0.7 * e ** 0.7 + 0.1 * noise3(u * 9, v * 9, i), (v - 0.5) * 8.6 - 0.6]; }), x, 0, z); k.add(m.dark, box(0.9, 0.9, 1.3), x + 3, 0.45, z + 2.6, 0, 0.4); k.add(m.brass, cyl(0.4, 0.4, 1.1), x - 3.1, 0.55, z + 2.7); }
  },
};
function tower(g, i) {
  const m = M(), k = new Kit(), legs = [0, 1, 2, 3].map(q => q * 1.571 + 0.785); for (const a of legs) k.rod(m.wood, V(Math.cos(a) * 2, -0.5, Math.sin(a) * 2), V(Math.cos(a) * 1.15, 7, Math.sin(a) * 1.15), 0.15, 0.11); for (const y of [2, 4.5]) for (let q = 0; q < 4; q++) { const r = lerp(2, 1.15, (y + 0.5) / 7.5), r2 = lerp(2, 1.15, (y + 2.5) / 7.5), a = legs[q], b = legs[(q + 1) % 4]; k.rod(m.wood, V(Math.cos(a) * r, y, Math.sin(a) * r), V(Math.cos(b) * r2, y + 2, Math.sin(b) * r2), 0.06, 0.06, 6); }
  k.add(m.wood, cyl(1.9, 1.9, 0.18, 8), 0, 7, 0); for (let q = 0; q < 8; q++) { const a = q * 0.785; k.add(m.wood, cyl(0.05, 0.05, 1), Math.cos(a) * 1.75, 7.5, Math.sin(a) * 1.75); } k.add(m.wood, new THREE.TorusGeometry(1.75, 0.06, 6, 8), 0, 8, 0, Math.PI / 2); for (const a of legs) k.add(m.wood, cyl(0.06, 0.06, 2.4), Math.cos(a) * 1.4, 8.2, Math.sin(a) * 1.4); k.add(m.red, surface(24, 10, (u, v) => { const a = -u * 6.283, r = v * 2.4; return [Math.cos(a) * r, 10.3 - v * 1 - 0.12 * v * Math.cos(a * 4) ** 2, Math.sin(a) * r]; })); k.add(m.glow, ball(0.1), 0, 9.3, 0); k.into(g);
  const t = new THREE.Group(), q = new Kit(); t.position.y = 8.2; q.add(m.dark, box(0.4, 0.4, 1.2), 0, 0, 0); q.add(m.steel, cyl(0.07, 0.05, 2.2), 0, 0.08, 1.2, Math.PI / 2); q.add(m.brass, cyl(0.22, 0.22, 0.5), 0, 0.05, -0.3, 0, 0, Math.PI / 2); q.add(m.dark, cyl(0.08, 0.08, 1.2), 0, -0.6, 0); q.into(t); g.add(t); g.gun = t;
}
export class Buildings {
  constructor(W, scene) { this.W = W; this.scene = scene; this.has = {}; this.up = {}; this.guns = []; this.root = new THREE.Group(); scene.add(this.root); this.basin(); }
  y(x, z) { return this.W.height(x, z); }
  basin() { const m = M(), k = new Kit(), g = this.core = new THREE.Group(); g.position.set(0, this.y(0, 6), 6); k.add(m.mud, lathe([[0, 0.12], [3.55, 0.12], [3.6, 0.75], [3.85, 0.95], [4.3, 0.9], [4.6, 0.45], [4.9, -0.4]], 54)); for (let i = 0; i < 9; i++) { const a = i * 0.698; k.add(m.mud, box(0.55, 1.5, 0.5), Math.cos(a) * 4.35, 0.65, Math.sin(a) * 4.35, 0, -a); if (i % 3 === 0) { k.add(m.dark, cyl(0.2, 0.12, 0.16, 8), Math.cos(a) * 4.35, 1.5, Math.sin(a) * 4.35); k.add(m.glow, ball(0.15), Math.cos(a) * 4.35, 1.66, Math.sin(a) * 4.35); } } k.into(g); const w = new THREE.Mesh(new THREE.CircleGeometry(3.62, 48), m.water); w.rotation.x = -Math.PI / 2; w.position.y = 0.62; g.add(w); this.root.add(g); }
  // b: { trap: 2, ... }. New work rises out of the ground.
  set(b, now) {
    for (const id in b) { if (this.has[id] === b[id]) continue; const grew = this.has[id] != null && b[id] > this.has[id]; this.has[id] = b[id]; if (this.up[id]) this.drop(this.up[id].g); delete this.up[id]; if (id === 'towers') this.guns = []; if (!b[id]) continue; const g = new THREE.Group(), p = PLOTS[id]; this.root.add(g);
      if (id === 'towers') for (let i = 0; i < b[id]; i++) { const o = TOWERS[i], t = new THREE.Group(); t.position.set(o.x, this.y(o.x, o.z), o.z); tower(t, i); g.add(t); this.guns.push(t.gun); }
      else { const k = new Kit(); MAKE[id](k, b[id], g); k.into(g); g.position.set(p.x, this.y(p.x, p.z) - 0.05, p.z); g.rotation.y = p.a + Math.PI; }
      this.up[id] = { g, y: g.position.y, t: grew && !now ? 0 : 1 }; }
  }
  drop(g) { g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); g.removeFromParent(); }
  frame(dt, dust) { for (const id in this.up) { const u = this.up[id]; if (u.t >= 1) { u.g.position.y = u.y; continue; } u.t = Math.min(1, u.t + dt / 1.6); const e = 1 - (1 - u.t) ** 3; u.g.position.y = u.y - 11 * (1 - e); const p = PLOTS[id]; for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = 3 + 3 * Math.random(); dust.add(p.x + Math.cos(a) * r, this.y(p.x, p.z) + 0.4, p.z + Math.sin(a) * r, Math.cos(a) * 3, 1.5, Math.sin(a) * 3, 1.6, 1.4, { grav: 0.5, grow: 2, op: 0.35 * (1 - u.t), drag: 1.5 }); } } }
  dispose() { this.drop(this.root); }
}
