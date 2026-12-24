// The Blender-built smuggler. Dresses a Player (props.js): takes over its body parts as bones and adds a coat that swings. Appears once its files have loaded.
import * as THREE from 'three';
import { U, V, clamp, lerp, wire, std } from './gl.js';
const file = f => new URL(`../model/${f}`, import.meta.url).href, HIP = 0.9, NECK = 1.72, STRANDS = 9, KNOTS = 4, STEP = 1 / 90, REACH = [0, 0.13, 0.27, 0.42];
let files; // shared by every smuggler
const half = t => { const i = t.image; if (i.width <= 1024) return; const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; };
const load = low => files ||= Promise.all([...['color', 'orm', 'normal'].map(n => new THREE.TextureLoader().loadAsync(file(`smuggler_${n}.webp`)).then(t => { if (low) half(t); t.anisotropy = 8; if (n === 'color') t.colorSpace = THREE.SRGBColorSpace; return t; })), fetch(file('smuggler.json')).then(r => { if (!r.ok) throw Error('no model file'); return r.json(); })]).then(([map, orm, normal, j]) => {
  const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, g = new THREE.BufferGeometry(), at = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  at('position', new Float32Array(raw(j.position)), 3); at('normal', new Int16Array(raw(j.normal)), 3, true); at('tangent', new Int8Array(raw(j.tangent)), 4, true); at('uv', new Uint16Array(raw(j.uv)), 2, true); at('skinIndex', new Uint8Array(raw(j.skinIndex)), 4); at('skinWeight', new Uint8Array(raw(j.skinWeight)), 4, true); at('flap', new Uint8Array(raw(j.flap)), 4, true); g.setIndex(new THREE.BufferAttribute(j.wide ? new Uint32Array(raw(j.index)) : new Uint16Array(raw(j.index)), 1));
  const m = wire(std(0xffffff, 1, 1, { map, aoMap: orm, roughnessMap: orm, metalnessMap: orm, normalMap: normal, side: THREE.DoubleSide }), { sun: 'texture2D(uShade,(vWp.xz+uHalf)/(2.*uHalf)).r*edge', vpars: 'attribute vec4 flap; varying vec3 vO; varying float vThin; uniform float uTime;', vertex: `vec3 transformed=position; vO=position; vThin=flap.y; { float a=position.x*9.+position.z*7.; transformed+=objectNormal*flap.x*(.016*sin(uTime*6.3+a-position.y*8.)+.010*sin(uTime*10.7+a*1.7)); }`, fpars: 'varying vec3 vO; varying float vThin; float edge=1.;',
    surf: 'float pale=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb*=mix(1.,.55,smoothstep(.22,.55,pale)*(1.-metalnessFactor)); cav=texture2D(aoMap,vAoMapUv).r; cav=mix(.35,1.,cav); vec4 g=tri(tGrain,vO,normalize(cross(dFdx(vO),dFdy(vO))+1e-6),5.); float soft=1.-metalnessFactor; wn=normalize(wn+g.xyz*.14*soft); diffuseColor.rgb*=1.+(g.w-.5)*.35*soft; roughnessFactor=clamp(roughnessFactor+(g.w-.5)*.2,.05,1.); vec3 eye=normalize(cameraPosition-vWp); float nv=dot(wn,eye); edge=smoothstep(-.02,.22,nv); wn=normalize(wn+eye*max(0.,.12-nv)); glow=vThin*diffuseColor.rgb*uSun*.10*pow(clamp(dot(-wn,uSunDir),0.,1.),1.3)*(1.-uNight)*cav;' });
  return { g, m, joints: j.joints };
});
const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), q = new THREE.Quaternion();

export class Smuggler {
  constructor(player, low) { this.neck = V(0, 0, 0); this.ready = load(low).then(k => { this.dress(player, k); player.suit = this; return true; }); }
  dress(P, { g, m, joints }) {
    const { man, torso, legs, arms, tank } = P, strip = o => o.children.filter(k => k.isMesh && k !== tank).forEach(k => o.remove(k)); [man, torso, ...legs, ...legs.map(l => l.knee), ...arms, ...arms.map(l => l.elbow)].forEach(strip);
    tank.position.z = -0.44; tank.scale.x = tank.scale.z = 0.62; const head = this.head = new THREE.Group(); head.position.y = NECK; torso.add(head);
    this.rest = joints.map(j => V(...j)); this.cloth = []; const bones = [man, torso, arms[0], arms[0].elbow, arms[1], arms[1].elbow, legs[0], legs[0].knee, legs[1], legs[1].knee, head], inv = [[0, 0, 0], [0, 0, 0], ...[-1, 1].flatMap(s => [[s * 0.3, 1.6, 0], [s * 0.3, 1.26, 0]]), ...[-1, 1].flatMap(s => [[s * 0.13, 0.86, 0], [s * 0.13, 0.44, 0]]), [0, NECK, 0]];
    this.along = []; for (let k = 0; k < STRANDS; k++) for (let i = 0; i < KNOTS - 1; i++) { const o = new THREE.Group(), r = this.rest[k * KNOTS + i]; man.add(o); this.cloth.push(o); bones.push(o); inv.push(r.toArray()); this.along.push(this.rest[k * KNOTS + i + 1].clone().sub(r).normalize()); }
    const mesh = this.mesh = new THREE.SkinnedMesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; man.add(mesh); mesh.bind(new THREE.Skeleton(bones, inv.map(p => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))), new THREE.Matrix4());
    this.at = this.rest.map(() => V(0, 0, 0)); this.was = this.rest.map(() => V(0, 0, 0)); this.gap = this.rest.map((r, i) => i % KNOTS ? r.distanceTo(this.rest[i - 1]) : 0); this.side = this.rest.map((r, i) => i >= KNOTS ? r.distanceTo(this.rest[i - KNOTS]) : 0); this.root = null;
  }
  // Call after the limbs are posed for this frame.
  pose(P, dt, ground) {
    const { man, torso, legs } = P, lean = torso.rotation.x; torso.position.y += HIP * (1 - Math.cos(lean)); torso.position.z = -HIP * Math.sin(lean); this.head.rotation.set(-lean * 0.7, -torso.rotation.y * 0.8, 0); man.updateMatrixWorld(true); this.neck.set(0.15, 1.72, -0.08).applyMatrix4(torso.matrixWorld);
    const n = this.rest.length, at = this.at, was = this.was, M = man.matrixWorld, calm = !this.root || this.root.distanceTo(man.position) > 3; if (calm) for (let i = 0; i < n; i++) was[i].copy(at[i].copy(this.rest[i]).applyMatrix4(M)); (this.root ||= V(0, 0, 0)).copy(man.position);
    const goal = this.goal ||= this.rest.map(() => V(0, 0, 0)), limbs = this.limbs ||= [0, 1, 2, 3].map(() => [V(0, 0, 0), V(0, 0, 0), 0]); for (let i = 0; i < n; i++) goal[i].copy(this.rest[i]).applyMatrix4(i % KNOTS ? M : torso.matrixWorld);
    legs.forEach((l, i) => { limbs[i * 2][0].setFromMatrixPosition(l.matrixWorld); limbs[i * 2][1].setFromMatrixPosition(l.knee.matrixWorld); limbs[i * 2][2] = 0.185; limbs[i * 2 + 1][0].copy(limbs[i * 2][1]); limbs[i * 2 + 1][1].set(0, -0.36, 0).applyMatrix4(l.knee.matrixWorld); limbs[i * 2 + 1][2] = 0.145; });
    const steps = Math.min(5, Math.max(1, Math.round(dt / STEP))), h = Math.min(dt, 0.055) / steps, wx = U.uWind.value.x, wz = U.uWind.value.y, t = U.uTime.value; this.from ||= goal.map(g => g.clone()); if (calm) this.from.forEach((f, i) => f.copy(goal[i]));
    for (let s = 1; s <= steps; s++) {
      const f = s / steps, drag = Math.exp(-0.55 * h), pull = 46 * h * h;
      for (let i = 0; i < n; i++) {
        if (!(i % KNOTS)) { at[i].lerpVectors(this.from[i], goal[i], f); continue; } const p = at[i], w = was[i], row = i % KNOTS, gust = 1.6 + 1.6 * Math.sin(t * 3.1 + i * 0.35) + Math.sin(t * 7.3 + i); a.copy(p).sub(w).multiplyScalar(drag); w.copy(p); p.add(a); p.x += wx * gust * h * h; p.z += wz * gust * h * h; p.y -= 9.8 * h * h; const k = pull * (1.5 - row * 0.28); p.x += (goal[i].x - p.x) * k; p.y += (goal[i].y - p.y) * k; p.z += (goal[i].z - p.z) * k; a.copy(p).sub(goal[i]); const far = a.length(), most = REACH[row]; if (far > most) p.copy(goal[i]).addScaledVector(a, most / far);
      }
      for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
        const row = i % KNOTS; if (!row) continue; const p = at[i];
        if (i >= KNOTS) { const o = at[i - KNOTS], d = p.distanceTo(o) || 1e-4, L = this.side[i], to = clamp(d, L * 0.7, L * 1.25); if (to !== d) { a.copy(p).sub(o).multiplyScalar((to / d - 1) * 0.5); p.add(a); o.sub(a); } }
        for (const [A, B, R] of limbs) { b.copy(B).sub(A); const u = clamp(a.copy(p).sub(A).dot(b) / b.lengthSq()); c.copy(A).addScaledVector(b, u); a.copy(p).sub(c); const d = a.length(); if (d < R) p.addScaledVector(a, (R / (d || 1) - 1) * 0.8); }
        const o = at[i - 1]; a.copy(p).sub(o).setLength(this.gap[i]); p.copy(o).add(a); if (p.y < ground + 0.05) p.y = ground + 0.05;
      }
    }
    this.from.forEach((f, i) => f.copy(goal[i])); const back = this.back ||= new THREE.Matrix4(); back.copy(M).invert();
    for (let k = 0, j = 0; k < STRANDS; k++) for (let i = 0; i < KNOTS - 1; i++, j++) { const o = this.cloth[j]; a.copy(at[k * KNOTS + i]).applyMatrix4(back); b.copy(at[k * KNOTS + i + 1]).applyMatrix4(back).sub(a).normalize(); o.position.copy(a); o.quaternion.copy(q.setFromUnitVectors(this.along[j], b)); }
  }
}
