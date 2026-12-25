// What only the races draw: perk drops under their canopies, lightning, the shield and the smoke screen.
import * as THREE from 'three';
import { U, V, C, clamp, std, cloth, metal } from './gl.js';
import { PERKS } from './races.js';
const R = Math.random, rnd = () => R() - 0.5;

// Icons are drawn as strokes on a 128 px sheet.
const ICON = {
  mend: g => { g.moveTo(64, 34); g.lineTo(64, 94); g.moveTo(34, 64); g.lineTo(94, 64); },
  shield: g => { g.moveTo(64, 30); g.lineTo(94, 42); g.quadraticCurveTo(94, 80, 64, 98); g.quadraticCurveTo(34, 80, 34, 42); g.closePath(); },
  rush: g => { for (const x of [32, 58]) { g.moveTo(x, 36); g.lineTo(x + 30, 64); g.lineTo(x, 92); } },
  double: g => { g.moveTo(28, 50); g.lineTo(54, 88); g.moveTo(54, 50); g.lineTo(28, 88); g.moveTo(70, 52); g.bezierCurveTo(72, 30, 104, 32, 98, 56); g.lineTo(70, 88); g.lineTo(102, 88); },
  rack: g => { for (const x of [38, 64, 90]) { g.moveTo(x, 96); g.lineTo(x, 50); g.lineTo(x, 34); g.moveTo(x - 9, 48); g.lineTo(x, 32); g.lineTo(x + 9, 48); } },
  smoke: g => { for (const [x, y, r] of [[46, 74, 17], [70, 56, 21], [88, 78, 14]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } },
};
export function badge(kind, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / 128, size / 128); g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#1c0a1acc'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.strokeStyle = PERKS[kind].color; g.lineWidth = 6; g.stroke(); g.lineWidth = 11; g.beginPath(); ICON[kind](g); g.stroke(); return c;
}

export class RaceView {
  constructor(group, dust) {
    this.dust = dust; const root = this.group = new THREE.Group(); group.add(root); this.signs = {}; this.cloths = {}; this.glows = {};
    for (const k in PERKS) { const t = new THREE.CanvasTexture(badge(k)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.signs[k] = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }); this.cloths[k] = cloth(new THREE.Color(PERKS[k].color).multiplyScalar(0.55)); this.glows[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(PERKS[k].color).multiplyScalar(3.2) }); }
    // A canopy of eight sagging panels, lines, and a crate
    const cap = new THREE.SphereGeometry(4.2, 48, 14, 0, 6.2832, 0, 1.15), p = cap.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), s = 1 - 0.1 * Math.abs(Math.sin(a * 4)) * clamp((4.2 - y) / 2.4), r = 1 + 0.08 * Math.abs(Math.sin(a * 4)); p.setXYZ(i, x * s * r, y * 0.72 * s, z * s * r); } cap.computeVertexNormals();
    const lines = []; for (let i = 0; i < 8; i++) { const a = i * 0.7854; lines.push(Math.cos(a) * 3.75, 1.25, Math.sin(a) * 3.75, Math.cos(a) * 0.5, -3.1, Math.sin(a) * 0.5); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const box = new THREE.BoxGeometry(1.7, 1.5, 1.7), rim = new THREE.BoxGeometry(1.82, 0.18, 1.82), dark = metal(0x2c2a2c, 0.5, 0.7), hull = metal(0x5c5348, 0.55, 0.5), rope = new THREE.LineBasicMaterial({ color: 0x2a1d18 });
    this.drops = Array.from({ length: 6 }, () => { const o = new THREE.Group(), canopy = new THREE.Mesh(cap, this.cloths.mend), crate = new THREE.Group(), a = new THREE.Mesh(box, hull), glow = new THREE.Mesh(rim, this.glows.mend), sign = new THREE.Sprite(this.signs.mend); crate.position.y = -3.9; crate.add(a, glow); for (const y of [-0.7, 0.7]) { const m = new THREE.Mesh(rim, dark); m.position.y = y; crate.add(m); } a.castShadow = canopy.castShadow = true; canopy.position.y = 0.6; sign.position.set(0, -1.1, 0); sign.scale.setScalar(4.6); sign.renderOrder = 8; o.add(canopy, crate, new THREE.LineSegments(lg, rope), sign); o.visible = false; root.add(o); return Object.assign(o, { canopy, glow, sign, crate }); });
    this.boltMat = new THREE.MeshBasicMaterial({ color: C(9, 8, 14), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); this.boltMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat); this.boltMesh.frustumCulled = false; this.boltMesh.visible = false; root.add(this.boltMesh); this.boltT = 0;
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, k: { value: 0 } }, vertexShader: 'varying vec3 n,e,p; void main(){ p=position; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); e=-normalize(q.xyz); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec3 n,e,p; uniform float uTime,k; void main(){ float f=pow(1.-abs(dot(n,e)),2.6),w=.5+.5*sin(p.y*22.+uTime*5.); gl_FragColor=vec4(vec3(.25,.6,1.)*(f*.55+.025*w)*k,1.); }' })); this.bubble.renderOrder = 6; root.add(this.bubble);
  }
  strike(x, y, z, cam) { // a jagged ribbon from the clouds, with two forks
    const v = [], ix = [], run = (a, b, w, n) => { let q = a.clone(); const side = V(1, 0, 0).applyQuaternion(cam.quaternion); for (let i = 0; i <= n; i++) { const o = v.length / 3, k = w * (1 - 0.6 * i / n); v.push(q.x - side.x * k, q.y - side.y * k, q.z - side.z * k, q.x + side.x * k, q.y + side.y * k, q.z + side.z * k); if (i < n) ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); q = a.clone().lerp(b, (i + 1) / n); if (i < n - 1) { q.x += rnd() * a.distanceTo(b) * 0.16; q.z += rnd() * 10; } if (w > 0.3 && i && R() < 0.22) run(q.clone(), V(q.x + rnd() * 90, q.y - 20 - R() * 50, q.z + rnd() * 30), 0.13, 7); } };
    run(V(x + rnd() * 70, y + 240, z + rnd() * 60), V(x, y, z), 0.42, 26); const g = this.boltMesh.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); this.boltT = 0.42;
  }
  frame(f, dt, t) {
    const p = f.p, on = f.on || {}, d = this.dust; this.group.visible = !!f.race; if (!f.race) return;
    const near = f.perks.filter(k => !k.got && k.z > p.z - 25 && k.z < p.z + 850).slice(0, 6); this.drops.forEach((o, i) => { const k = near[i]; o.visible = !!k; if (!k) return; const s = Math.sin(t * 1.1 + k.x) * 0.09; o.position.set(k.x, k.y + 1.5 + Math.sin(t * 0.9 + k.z) * 0.6, k.z); o.rotation.set(s, t * 0.25 + k.z, s * 0.7); o.canopy.material = this.cloths[k.kind]; o.glow.material = this.glows[k.kind]; o.sign.material = this.signs[k.kind]; o.sign.scale.setScalar(4.6 + clamp((k.z - p.z) / 400) * 7); });
    const b = this.bubble; b.visible = on.shield > 0 && f.state === 'fly'; if (b.visible) { b.position.set(p.x, p.y, p.z); b.scale.set(5.2, 3.3, 7); b.rotation.y = p.h; b.material.uniforms.k.value = on.shield < 4 ? 0.55 + 0.45 * Math.sin(t * 12) : 1; }
    if (on.smoke > 0) for (let i = 0; i < 3; i++) d.add(p.x + rnd() * 4, p.y + rnd() * 2, p.z - 5 - R() * 4, p.vx * 0.15 + rnd() * 9, rnd() * 5 + 1, p.vz * 0.15, 4 + R() * 3, 2.6, { grav: -0.2, grow: 2.6, op: 0.62, kind: 0, drag: 1 });
    if (on.mend > 0 && R() < 0.6) d.add(p.x + rnd() * 5, p.y + rnd() * 2.5, p.z + rnd() * 6, p.vx * 0.96, 2, p.vz * 0.96, 0.14, 0.6, { grav: -2, grow: 0, op: 1, kind: 2, drag: 0 });
    if (f.bolt) for (let i = 0; i < 2; i++) d.add(p.x + rnd() * 14, p.y + rnd() * 3, p.z + rnd() * 7, p.vx, rnd() * 14, p.vz, 0.16, 0.14, { grav: 0, grow: 0, op: 1, kind: 4, drag: 0 });
    this.boltT = Math.max(0, this.boltT - dt); this.boltMesh.visible = this.boltT > 0; this.boltMat.opacity = this.boltT > 0.3 || this.boltT < 0.2 ? clamp(this.boltT * 5) : 0.25;
  }
}
