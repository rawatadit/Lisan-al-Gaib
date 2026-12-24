// The ridden worm and its rider: finds the worm's back, stands the smuggler on it, and draws the hooks and lines.
import * as THREE from 'three';
import { V, clamp, lerp, metal, std, wire } from '../gl.js';
import { Worm } from '../wormnew.js';
import { girth } from './drive.js';
const STEP = 1.05, UP = V(0, 1, 0);

export class Mount extends Worm {
  constructor(scene, low) {
    super(scene, low); this.ring = { value: new THREE.Vector4(0, 0, 0, 0) }; // metre of the glowing seam, its strength; metre and strength of the opened ring
    this.ready = this.ready.then(() => { this.root.traverse(o => { if (o.isMesh && o.customDepthMaterial?.customProgramCacheKey?.() === 'wormnew') this.brand(o.material); }); return this.bumps(); });
  }
  // The seam to hook, and the flesh under an opened ring, painted into the hide.
  brand(mat) {
    const f = mat.onBeforeCompile, key = mat.customProgramCacheKey; mat.customProgramCacheKey = () => key() + 'ridden'; mat.onBeforeCompile = s => {
      f(s); s.uniforms.uRing = this.ring; s.fragmentShader = 'uniform vec4 uRing;\n' + s.fragmentShader.replace('normal=normalize((viewMatrix*vec4(wn,0.)).xyz);', `{
        float ang=mod(vS.x,6.28318), jag=fbm(vec2(vS.y*.8,ang*3.))-.5;
        float seam=exp(-pow((vS.y-uRing.x)/.42,2.)); glow+=vec3(1.5,.62,.13)*seam*uRing.y*(.55+.45*sin(uTime*7.)); float gap=smoothstep(.62,.2,abs(vS.y-uRing.z+jag*.25)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.07,.05),gap*uRing.w); roughnessFactor=mix(roughnessFactor,.3,gap*uRing.w); glow+=vec3(.16,.02,.01)*gap*uRing.w; }
        normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`); }; mat.needsUpdate = true;
  }
  async bumps() { try { const i = await new THREE.ImageLoader().loadAsync(new URL('../../model/worm_h.png', import.meta.url).href), c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 64, 256); this.map = x.getImageData(0, 0, 64, 256).data; } catch { this.map = null; } }
  frame(run, W, land) {
    super.frame(run, W, land); const w = run.w, D = this.data, n = D.length / 8, c = Math.cos(w.roll || 0), s = Math.sin(w.roll || 0); this.roll = w.roll || 0;
    // Roll the whole body about its spine by turning the side vectors.
    if (this.roll) for (let k = 0; k < n; k++) { const f = this.axes(k), i = (n + k) * 4; D[i] = f.s.x * c + f.n.x * s; D[i + 1] = f.s.y * c + f.n.y * s; D[i + 2] = f.s.z * c + f.n.z * s; }
    if (this.head && this.roll) this.head.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.roll * -1)); this.spine.needsUpdate = true; this.pour.value = w.state === 'ride' ? clamp((w.speed - 4) / 12) : this.pour.value;
  }
  point(u) { const D = this.data, n = D.length / 8, i = clamp(Math.floor(u), 0, n - 2), f = clamp(u - i), a = i * 4; return V(lerp(D[a], D[a + 4], f), lerp(D[a + 1], D[a + 5], f), lerp(D[a + 2], D[a + 6], f)); }
  axes(u) { const D = this.data, n = D.length / 8, i = (n + clamp(Math.round(u), 0, n - 1)) * 4, t = this.point(u - 1).sub(this.point(u + 1)).normalize(), s = V(D[i], D[i + 1], D[i + 2]); s.addScaledVector(t, -s.dot(t)).normalize(); return { t, s, n: V(0, 0, 0).crossVectors(t, s) }; }
  // Skin of the body `m` metres back. ang is measured in the world: 0 left flank, PI/2 top, PI right flank.
  skin(m, ang) {
    const u = m / STEP, a = ang - this.roll, f = this.axes(u), o = f.s.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.n, Math.sin(a) * 0.95); let h = 0.75; if (this.map) { const x = Math.floor(((a / 6.28318 % 1) + 1) % 1 * 64), y = Math.floor(m / 18 % 1 * 256); h = this.map[(y * 64 + x) * 4] / 255 * 2 - 0.25; } const r = girth(m); this.hs = h;
    return { p: this.point(u).addScaledVector(o, r + h * r / 4.45), n: o.normalize(), t: f.t };
  }
  dispose(scene) { scene.remove(this.root); this.root.traverse(o => { if (o.isMesh || o.isPoints) { o.geometry.dispose(); o.customDepthMaterial?.dispose(); } }); this.spine.dispose(); }
}

// Two hook poles with lines back to the hands.
export class Rider {
  constructor(scene, player) {
    this.player = player; const g = this.group = new THREE.Group(), steel = metal(0x6a625a, 0.35, 0.85), wood = wire(std(0x4a3222, 0.8), { surf: '' }), cord = std(0x2a2019, 0.9); scene.add(g); this.k = 0;
    const claw = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.16, 0.02), V(0, 0.3, 0.12), V(0, 0.26, 0.3), V(0, 0.08, 0.36)]), 18, 0.026, 8), pole = new THREE.CylinderGeometry(0.024, 0.03, 1, 10); pole.translate(0, 0.5, 0);
    this.hooks = [1, -1].map(s => { const p = new THREE.Mesh(pole, wood), c = new THREE.Mesh(claw, steel), l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)), new THREE.LineBasicMaterial({ color: 0x2a1c14 })); p.castShadow = c.castShadow = true; l.frustumCulled = false; g.add(p, c, l); return { s, p, c, l }; }); g.visible = false; this.q = new THREE.Quaternion(); this.pos = V(0, 0, 0);
  }
  // high: 0 hanging on the flank, 1 standing on top. lean: -1..1. duck: 0..1
  frame(dt, run, worm, { m, side = 1, high = 1, lean = 0, duck = 0, brace = 0, t = 0, cheer = 0 }) {
    const P = this.player, man = P.man, top = clamp((high - 0.55) / 0.45), ang = side > 0 ? lerp(-0.12, 1.5708, high) : lerp(3.2616, 1.5708, high), at = worm.skin(m, ang); this.group.visible = true;
    const p = run.p, snap = this.pos.distanceTo(at.p) > 5; this.pos.lerp(at.p, snap ? 1 : 1 - Math.exp(-dt * 24)); this.pos.x = at.p.x; this.pos.z = at.p.z; Object.assign(p, { x: at.p.x, z: at.p.z, speed: 0, lift: 0, phase: '', leap: 0 }); P.frame(run, this.pos.y, dt, false);
    // Hanging, you face the hide and climb it. On top, you face where it is going.
    const round = V(0, 0, 0).crossVectors(at.t, at.n).multiplyScalar(side), climbUp = round.dot(UP) < 0 ? round.negate() : round, up = climbUp.clone().addScaledVector(at.n, 0.35).normalize().lerp(at.n.clone().lerp(UP, 0.55).normalize(), top).normalize(), fwd = at.n.clone().negate().lerp(at.t, top); fwd.addScaledVector(up, -fwd.dot(up)).normalize(); const left = V(0, 0, 0).crossVectors(up, fwd);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, fwd)); this.q.slerp(q, snap ? 1 : 1 - Math.exp(-dt * 14)); man.quaternion.copy(this.q); man.rotateZ(lean * 0.3 * top); man.position.copy(this.pos).addScaledVector(at.n, lerp(0.35, -0.06, top));
    const L = P.legs, A = P.arms, sq = 0.3 + duck * 0.75 + brace * 0.35, step = Math.sin(t * 5) * (1 - top); L.forEach((l, i) => { const f = i ? 1 : -1; l.rotation.set(lerp(-0.7 + step * f * 0.5, f * 0.42 - sq, top), 0, (i ? 1 : -1) * 0.24 * top); l.knee.rotation.x = lerp(1.1 - step * f * 0.5, sq * 1.8 + 0.12, top); }); man.position.addScaledVector(up, -0.86 * (1 - Math.cos(sq)) * top - 0.05); P.drill.visible = false;
    P.torso.rotation.set(lerp(0.12, -0.16 + duck * 0.8 + brace * 0.3, top), 0, -lean * 0.18); A.forEach((a, i) => { const f = i ? 1 : -1, wave = cheer && i ? cheer : 0; a.rotation.set(lerp(lerp(-2.5 + step * f * 0.4, -1.12 + duck * 0.35 + 0.05 * Math.sin(t * 3 + i), top), -2.95 + 0.12 * Math.sin(t * 6), wave), 0, f * 0.16); a.elbow.rotation.x = lerp(-0.42 - duck * 0.4, -0.1, wave); }); P.sway.value.set(0, -0.22 * top, 0.12 * top); man.updateMatrixWorld(true);
    this.hooks.forEach((h, i) => { // a pole from the glove to the ring, then the line trailing from its end
      const hand = A[h.s > 0 ? 1 : 0].elbow.localToWorld(V(0, -0.33, 0)), an = worm.skin(m - lerp(0.2, 2.3, top), ang + h.s * lerp(0.05, 0.1, top) + (1 - top) * side * 0.26), tip = an.p.clone().addScaledVector(an.n, 0.12), d = tip.clone().sub(hand), len = d.length(); h.p.position.copy(hand); h.p.quaternion.setFromUnitVectors(UP, d.clone().normalize()); h.p.scale.set(1, len, 1); const f = d.clone().normalize(), n = an.n.clone(), x = V(0, 0, 0).crossVectors(n, f).normalize(); h.c.position.copy(tip).addScaledVector(f, -0.2); h.c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, V(0, 0, 0).crossVectors(x, n))); h.c.scale.setScalar(1.3); h.p.visible = h.c.visible = !(cheer > 0.3 && i === 0);
      const a = h.l.geometry.attributes.position, e = hand.clone().addScaledVector(at.t, -1.7).addScaledVector(left, h.s * -0.5); e.y = hand.y - 0.75; for (let k = 0; k < 14; k++) { const u = k / 13; a.setXYZ(k, lerp(hand.x, e.x, u) + Math.sin(t * 7 + k) * 0.05 * u, lerp(hand.y, e.y, u) - Math.sin(u * 3.14) * 0.3, lerp(hand.z, e.z, u)); } a.needsUpdate = true; });
    return { pos: this.pos, up, fwd, top };
  }
  hide() { this.group.visible = false; }
}
