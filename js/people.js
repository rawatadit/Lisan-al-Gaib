// People other than the player: Maren in flight gear, and the clan in desert robes. Merged meshes, one per material.
import * as THREE from 'three';
import { V, C, clamp, lerp, wire, std, cloth, metal, surface, weld, noise3 } from './gl.js';
import { Kit } from './craft.js';
import { CAST } from './config.js';
import { loadCast, mob, mobMat } from './cast.js';
import { Body, STAND } from './duel/body.js';
const cyl = (r0, r1, h, n = 14) => new THREE.CylinderGeometry(r1, r0, h, n, 1), ball = (r, a = 22, b = 14) => new THREE.SphereGeometry(r, a, b), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14), box = (x, y, z) => new THREE.BoxGeometry(x, y, z, 2, 2, 2);
const lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: C(r, g, b) }), flip = g => { g.index.array.reverse(); g.computeVertexNormals(); return g; };
let shared; const M = () => shared ||= {
  white: wire(std(0xb9ab9c, 0.35), { surf: '' }), lips: wire(std(0x7a4032, 0.5), { surf: '' }), skin: wire(std(0x9a5f3e, 0.55), { surf: '' }), dark: cloth(0x2b2023), leather: cloth(0x5a3826, { roughness: 0.55 }), suit: cloth(0x6e5a40), red: cloth(0xa8341f), teal: cloth(0x2c5a58), steel: metal(0x8a8580, 0.25, 0.95), glass: std(0x0b2a2b, 0.05, 0.4, { emissive: 0x0a6a62, emissiveIntensity: 0.35, envMapIntensity: 2 }), hair: cloth(0x1c1210),
  eyes: lamp(0.03, 0.62, 0.62), robes: [0x8f7552, 0x6f5538, 0x5a4636, 0xa08a66, 0x4b3a33].map(c => cloth(c)),
};
export const materials = M;
const limb = (k, mat, a, b, r0, r1) => k.rod(mat, a, b, r0, r1, 14).add(mat, ball(r1, 14, 10), b.x, b.y, b.z).add(mat, ball(r0, 14, 10), a.x, a.y, a.z);
// The Blender-built people (cast.js) stand in for these once their files are here. Nothing moves until then, so a posed Body is enough.
const dressed = (group, look, pose, y = 0, air = false) => loadCast().then(() => { const b = new Body(group, look); b.knife.visible = !!look.knife; b.set = P => { for (let i = 0; i < 2; i++) b.toward({ ...STAND, ...P }, 60, 1); b.frame(1 / 30, 0, y, 0, 0, () => y, air); }; b.set(pose); return b; });
const only = (o, keep) => o.children.slice().forEach(c => c !== keep && c !== keep?.root && c.removeFromParent());
// A gloved forearm and hand, fingers curled. Points along -y from the elbow; the hand is at y = -0.3.
export function forearm(sleeve, glove) {
  const k = new Kit(); k.add(sleeve, surface(24, 14, (u, v) => { const a = -u * 6.28318, r = lerp(0.062, 0.048, v) + 0.006 * Math.sin(v * 26 + Math.sin(a) * 1.5); return [Math.cos(a) * r, -v * 0.25, Math.sin(a) * r]; })); k.add(glove, cyl(0.046, 0.056, 0.09, 18), 0, -0.235, 0); k.add(glove, box(0.085, 0.09, 0.04), 0, -0.32, 0.004);
  for (let f = 0; f < 4; f++) { const x = -0.033 + f * 0.022; k.rod(glove, V(x, -0.36, 0.004), V(x, -0.4, 0.03), 0.0125, 0.012, 8); k.rod(glove, V(x, -0.4, 0.03), V(x, -0.385, 0.066), 0.012, 0.0105, 8); k.add(glove, ball(0.0125, 8, 6), x, -0.4, 0.03); k.add(glove, ball(0.0105, 8, 6), x, -0.385, 0.066); }
  k.rod(glove, V(0.042, -0.3, 0.01), V(0.058, -0.335, 0.045), 0.0145, 0.012, 8); k.add(glove, ball(0.012, 8, 6), 0.058, -0.335, 0.045); return k.into(new THREE.Group());
}
// Maren. sitting: strapped into the right-hand seat. Otherwise standing with bound hands.
export class Maren {
  constructor(sitting) {
    const m = M(), g = this.group = new THREE.Group(), k = new Kit(), y0 = sitting ? 0 : 0.98;
    const body = surface(40, 26, (u, v) => { const a = u * 6.28318, r = lerp(0.19, 0.215, Math.sin(v * 2.6)) * (v > 0.86 ? 1 - (v - 0.86) * 4.4 : 1) + 0.007 * Math.sin(v * 34 + Math.sin(a * 2) * 2); return [Math.cos(a) * r * 1.08, y0 + v * 0.58, Math.sin(a) * r * 0.72]; }); k.add(m.suit, weld(flip(body), 40, 26));
    for (const s of [-1, 1]) { k.add(m.leather, box(0.045, 0.52, 0.02), s * 0.1, y0 + 0.31, 0.15, -0.07, 0, s * 0.1); k.add(m.suit, ball(0.085), s * 0.2, y0 + 0.5, 0); } k.add(m.steel, cyl(0.045, 0.045, 0.03, 16), 0, y0 + 0.2, 0.165, 1.57); k.add(m.leather, box(0.42, 0.06, 0.3), 0, y0 + 0.02, 0);
    if (sitting) for (const s of [-1, 1]) { limb(k, m.suit, V(s * 0.1, 0.02, 0.05), V(s * 0.13, 0.03, 0.46), 0.1, 0.08); limb(k, m.suit, V(s * 0.22, 0.48, 0), V(s * 0.25, 0.24, 0.17), 0.062, 0.055); limb(k, m.suit, V(s * 0.25, 0.24, 0.17), V(s * 0.12, 0.27, 0.42), 0.052, 0.04); k.add(m.leather, ball(0.05), s * 0.12, 0.28, 0.45, 0, 0, 0, 1, 0.8, 1.2); }
    else for (const s of [-1, 1]) { limb(k, m.suit, V(s * 0.1, 0.98, 0), V(s * 0.11, 0.52, 0.03), 0.098, 0.075); limb(k, m.leather, V(s * 0.11, 0.5, 0.03), V(s * 0.12, 0.1, 0), 0.078, 0.06); k.add(m.leather, box(0.1, 0.09, 0.26), s * 0.12, 0.045, 0.05); limb(k, m.suit, V(s * 0.21, 1.47, 0), V(s * 0.24, 1.2, 0.05), 0.06, 0.052); limb(k, m.suit, V(s * 0.24, 1.2, 0.05), V(s * 0.05, 1.14, 0.24), 0.05, 0.038); k.add(m.leather, ball(0.045), s * 0.04, 1.14, 0.27); }
    if (!sitting) { const R = m.robes[3], w = V(0.17, 1.6, 0.235); limb(k, R, V(0.4, 1.56, -0.12), V(0.4, 1.46, 0.12), 0.075, 0.065); limb(k, R, V(0.4, 1.46, 0.12), w, 0.065, 0.048); k.add(m.leather, ball(0.045), 0.135, 1.615, 0.245); k.rod(m.dark, V(0.18, 1.6, 0.25), V(0.09, 1.63, 0.245), 0.014, 0.014, 8); k.add(m.steel, box(0.22, 0.03, 0.006), -0.02, 1.655, 0.225, 0, -0.12, 0.2); k.add(m.white, box(0.215, 0.007, 0.008), -0.021, 1.666, 0.2255, 0, -0.12, 0.2); } // the captor's arm, and a blade under the chin
    k.into(g); const h = this.head = new THREE.Group(); h.position.y = y0 + 0.62; g.add(h); const q = new Kit();
    q.add(m.skin, cyl(0.055, 0.05, 0.12), 0, 0.01, 0); q.add(m.skin, flip(surface(36, 28, (u, v) => { const a = u * 6.28318, e = (v - 0.5) * Math.PI, f = Math.max(0, Math.sin(a)) * Math.cos(e), jaw = v < 0.42 ? 1 - (0.42 - v) * 0.55 : 1; return [Math.cos(a) * Math.cos(e) * 0.079 * jaw, 0.155 + Math.sin(e) * 0.115, Math.sin(a) * Math.cos(e) * 0.094 * (jaw * 0.4 + 0.6) + 0.024 * f ** 14 * (v > 0.4 && v < 0.56 ? 1 : 0.15)]; })));
    q.add(m.leather, flip(surface(36, 20, (u, v) => { const a = u * 6.28318 + 1.5708, e = lerp(-0.75, 1.571, v), open = Math.max(0, Math.cos(a - 1.5708)) ** 3 * (e < 0.55 ? 1 : Math.max(0, 1 - (e - 0.55) * 3)), r = 0.104 * (1 - 0.42 * open) + 0.002 * Math.sin(a * 6); return [Math.cos(a) * Math.cos(e) * r, 0.17 + Math.sin(e) * r * 1.16, Math.sin(a) * Math.cos(e) * r * 1.1 - 0.008]; })));
    const gy = sitting ? 0.172 : 0.262; for (const s of [-1, 1]) { q.add(m.steel, cyl(0.034, 0.034, 0.03, 20), s * 0.037, gy, sitting ? 0.088 : 0.07, 1.57 - (sitting ? 0 : 0.5), s * 0.2); q.add(m.glass, ball(0.029, 16, 10), s * 0.037, gy + (sitting ? 0 : 0.008), sitting ? 0.1 : 0.082, 0, 0, 0, 1, 1, 0.45); if (!sitting) { q.add(m.white, ball(0.0125, 12, 8), s * 0.032, 0.174, 0.083, 0, 0, 0, 1.25, 0.72, 0.7); q.add(m.dark, ball(0.0068, 10, 8), s * 0.031, 0.1735, 0.0885); q.rod(m.hair, V(s * 0.016, 0.194, 0.0925), V(s * 0.05, 0.192, 0.079), 0.0042, 0.003, 6); } q.add(m.steel, cyl(0.036, 0.036, 0.022, 18), s * 0.1, 0.155, 0, 0, 0, 1.57); }
    q.add(m.dark, new THREE.TorusGeometry(0.1, 0.0085, 6, 30), 0, gy, 0, 1.57 - (sitting ? 0 : 0.35), 0, 0); if (sitting) { q.rod(m.steel, V(-0.1, 0.14, 0.02), V(-0.05, 0.098, 0.1), 0.005, 0.005, 6); q.add(m.dark, ball(0.013, 10, 8), -0.045, 0.098, 0.103); }
    q.add(m.teal, weld(flip(surface(36, 12, (u, v) => { const a = u * 6.28318, b = v * 6.28318, w = 0.036 + 0.009 * Math.sin(a * 5 + b * 2), r = 0.092 + Math.cos(b) * w; return [Math.cos(a) * r, 0.008 + Math.sin(b) * w * 1.1 + 0.012 * Math.sin(a), Math.sin(a) * r]; })), 36, 12)); if (CAST !== 'old') this.dress(sitting, m); if (!sitting) q.add(m.lips, ball(0.019, 14, 8), 0, 0.098, 0.082, 0, 0, 0, 1.15, 0.34, 0.5); q.into(h);
  }
  dress(sitting, m) {
    const look = { who: 'maren', suit: 0x6e5a40, over: 0x7d8a86, sash: 0x5a3826, scarf: 0x2c5a58, skin: 0xb07c58, head: 'bare', hair: 0x2a1710, skirt: sitting ? 0 : 0.4, sit: sitting }, pose = sitting ? { hip: [0, 0, 0], lean: -0.04, R: [-0.13, 1.25, 0.4], L: [0.13, 1.25, 0.4], fR: [-0.13, 0.5, 0.6], fL: [0.13, 0.5, 0.6] } : { R: [-0.045, 1.1, 0.27], L: [0.045, 1.08, 0.27], nod: -0.05 };
    dressed(this.group, look, pose, sitting ? -0.98 : 0, sitting).then(b => {
      only(this.group, b); const h = this.head = b.bones.head, q = new Kit(); // goggles pushed up on the brow
      for (const s of [-1, 1]) { q.add(m.steel, cyl(0.031, 0.031, 0.026, 20), s * 0.036, 0.212, 0.112, 1.57 - 0.55, s * 0.25); q.add(m.glass, ball(0.027, 16, 10), s * 0.037, 0.219, 0.122, 0, 0, 0, 1, 1, 0.45); } q.add(m.dark, new THREE.TorusGeometry(0.1, 0.0075, 6, 34), 0, 0.200, 0.008, 1.57 - 0.12, 0, 0, 0.86, 1.13, 1.4); q.into(h);
    }).catch(e => console.info('Using the simple Maren:', e.message));
  }
}
const CAPTOR = { R: [0.12, 1.5, 0.42], blade: [-0.95, 0.12, 0.25], L: [0.24, 1.2, 0.3], lean: 0.1 };
// A robed clan fighter. rise(k) stands them up out of the rock, 0 crouched and covered, 1 upright.
export class Clansman {
  constructor(i, { knife = false, tall = 1, sash = false } = {}) {
    const m = M(), g = this.group = new THREE.Group(), T = this.body = new THREE.Group(); g.add(T); const k = new Kit(), robe = m.robes[i % 5], over = m.robes[(i + 2) % 5], sd = i * 3.7;
    k.add(robe, weld(flip(surface(56, 34, (u, v) => { const a = u * 6.28318, f = (1 - v) ** 1.1, r = lerp(0.44, 0.215, Math.min(1, v * 1.3)) * (v > 0.86 ? 1 - (v - 0.86) * 2.6 : 1) * (1 + f * (0.12 * Math.sin(a * 7 + sd) + 0.05 * Math.sin(a * 13 + sd * 2))); return [Math.cos(a) * r * 1.1, lerp(0.04, 1.6, v) + 0.04 * f * Math.sin(a * 3 + sd), Math.sin(a) * r * 0.86]; })), 56, 34));
    k.add(over, surface(34, 24, (u, v) => { const a = (u - 0.5) * 4.1 - 1.5708, r = lerp(0.5 + 0.06 * Math.sin(sd), 0.3, v ** 0.6) + 0.05 * (1 - v) * Math.sin(u * 30 + sd); return [Math.cos(a) * r * 1.14, lerp(0.42, 1.62, v) - 0.12 * Math.abs(u - 0.5), Math.sin(a) * r * 0.95]; })); // cloth is double sided
    k.add(m.leather, new THREE.TorusGeometry(0.262, 0.04, 8, 32), 0, 1.03, 0, 1.57, 0, 0, 1.1, 0.88, 1.5); if (sash) k.add(m.red, box(0.13, 0.62, 0.03), 0.06, 1.28, 0.22, -0.14, 0, 0.55);
    k.add(over, weld(flip(surface(44, 28, (u, v) => { const a = u * 6.28318 + 1.5708, e = lerp(-1.15, 1.571, v), o = Math.max(0, Math.cos(a - 1.5708)) ** 5 * (1 - Math.max(0, Math.sin(e)) ** 2), r = 0.2 * (1 - 0.34 * o) + 0.01 * noise3(u * 14 + sd, v * 9, 2) + 0.009 * Math.sin(e * 9 + sd); return [Math.cos(a) * Math.cos(e) * r, 1.8 + Math.sin(e) * r * 1.24, Math.sin(a) * Math.cos(e) * r * 1.16 - 0.015]; })), 44, 28)); k.add(m.skin, ball(0.13, 30, 20), 0, 1.81, 0.042, 0, 0, 0, 0.94, 1.12, 1); k.rod(m.skin, V(0, 1.865, 0.158), V(0, 1.79, 0.19), 0.013, 0.02, 10); // a strip of face
    k.add(robe, weld(flip(surface(44, 24, (u, v) => { const a = u * 6.28318, e = lerp(-1.3, 0.12, v), f = Math.max(0, Math.sin(a)), r = 0.143 + 0.006 * Math.sin(v * 21 + Math.cos(a) * 3 + sd) + 0.022 * f ** 10 * v; return [Math.cos(a) * Math.cos(e) * r, 1.79 + Math.sin(e) * r * 1.15 + 0.016 * f ** 6 * v, 0.045 + Math.sin(a) * Math.cos(e) * r]; })), 44, 24)); k.add(over, cyl(0.145, 0.14, 0.05, 30), 0, 1.9, 0.034, -0.1, 0, 0.03); // wrapped nose and mouth, band over the brow
    for (const s of [-1, 1]) { k.add(m.dark, ball(0.021, 12, 8), s * 0.048, 1.838, 0.152, 0, 0, 0, 1.35, 0.72, 0.7); k.add(m.eyes, ball(0.0115, 10, 8), s * 0.047, 1.838, 0.164, 0, 0, 0, 1.3, 0.85, 0.7); limb(k, robe, V(s * 0.24, 1.5, 0), V(s * 0.31, 1.22, 0.05), 0.085, 0.08); if (!(knife && s < 0)) { limb(k, robe, V(s * 0.31, 1.22, 0.05), V(s * 0.24, 1, 0.2), 0.08, 0.07); k.add(m.leather, ball(0.05), s * 0.235, 0.98, 0.225); } }
    k.into(T); if (knife) { const A = this.arm = new THREE.Group(); A.position.set(-0.31, 1.22, 0.05); T.add(A); const q = new Kit(); limb(q, robe, V(0, 0, 0), V(0.03, -0.05, 0.27), 0.08, 0.06); q.add(m.leather, ball(0.05), 0.03, -0.05, 0.33); q.rod(m.dark, V(0.03, -0.09, 0.33), V(0.03, 0.04, 0.34), 0.016, 0.016, 8); q.add(m.steel, surface(8, 14, (u, v) => { const w = 0.021 * (1 - v ** 3), a = (u - 0.5) * 2; return [0.03 + 0.004 * (1 - Math.abs(a)) , 0.04 + v * 0.27, 0.345 + a * w - 0.06 * v * v]; })); q.add(m.steel, surface(8, 14, (u, v) => { const w = 0.021 * (1 - v ** 3), a = (0.5 - u) * 2; return [0.03 - 0.004 * (1 - Math.abs(a)), 0.04 + v * 0.27, 0.345 + a * w - 0.06 * v * v]; })); q.into(A); }
    g.scale.setScalar(tall); this.tall = tall; this.sd = sd; if (CAST !== 'old') this.dress(i, knife, sash, robe).catch(e => console.info('Using the simple clan:', e.message));
  }
  async dress(i, knife, sash, robe) {
    const T = this.body, BIG = 1.09; // the old figures stood taller
    if (!knife && !sash) { const K = await loadCast(), o = new THREE.Mesh(mob(K), mobMat(K, { uniforms: { uTone: { value: robe.color } }, fpars: 'uniform vec3 uTone;', tone: 'uTone' })); only(T); o.castShadow = o.receiveShadow = true; o.scale.setScalar(BIG); T.add(o); return; }
    const look = sash ? { suit: 0x3a332c, over: 0x5b4a38, sash: 0xa8341f, skin: 0x8a5a3c, head: 'hood', skirt: 0.75, cape: 0.42, wide: 1.1 } : i === 2 ? { suit: 0x35313a, over: 0x4a5560, sash: 0x8c3b22, skin: 0x7a4a30, wrap: 0x59646e, head: 'wrap', bareArms: true, skirt: 0.62, wide: 1.16, pauldron: true, knife: true } : { who: 'dov', suit: 0x4a4038, over: 0x8a6f4c, sash: 0x3a4557, skin: 0x7a4a30, wrap: 0x8a6f4c, head: 'wrap', veil: true, skirt: 0.5, wide: 1.05, knife: true };
    const b = await dressed(T, look, {}); only(T, b); b.root.scale.setScalar(BIG); this.b = b; this.hold = null; if (knife) this.held();
  }
  // The knife arm follows this.arm, which the scenes turn: level at 0, raised below it.
  held() { const r = this.arm.rotation.x, k = this.arm.visible ? r : 'neck'; if (k === this.hold) return; this.hold = k; const c = Math.cos(r), s = Math.sin(r); this.b.set(k === 'neck' ? CAPTOR : { R: [-0.27, 1.2 - 0.05 * c - 0.3 * s, 0.05 + 0.3 * c - 0.05 * s], blade: [0.1, 0.9 * c, 0.45 + 0.6 * s], L: [0.22, 1.02, 0.2], twist: 0.12 }); }

  rise(k, t) { if (this.b && this.arm) this.held(); const e = clamp(k); this.body.scale.set(lerp(1.25, 1, e), lerp(0.34, 1, e), lerp(1.3, 1, e)); this.body.rotation.x = lerp(0.7, 0, e) + 0.012 * Math.sin(t * 1.3 + this.sd); this.body.rotation.z = 0.01 * Math.sin(t * 0.9 + this.sd * 2); }
}
