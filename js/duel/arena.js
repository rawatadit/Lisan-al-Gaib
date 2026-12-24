// The ring: a sand bowl with climbable ledges, a terrace of rock, and the clan standing on it.
import * as THREE from 'three';
import { makeWorld, N, CELL, HALF } from '../world.js';
import { V, C, clamp, lerp, smooth, surface, weld, join, noise3, cloth, metal, std, wire } from '../gl.js';
import { D } from './rules.js'; import { CAST } from '../config.js'; import { loadCast, mob, mobMat } from '../cast.js';
export const SUN = Math.atan2(0.97, 0.24); // the terrace opens towards the sunset
export function ring() {
  const W = makeWorld('the ring'), base = 4; W.rocks.length = 0; W.spires.length = 0; W.home.r = 0;
  W.ledges = [{ x: -6.7, z: -4.6, r: 2 }, { x: 6.6, z: -4.9, r: 1.9 }, { x: -1.2, z: 8.3, r: 1.8 }]; const tops = [1.15, 1.3, 1.05];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, r = Math.hypot(x, z); if (r > 78) continue; const k = j * N + i; let gap = Math.abs(Math.atan2(Math.sin(Math.atan2(x, z) - SUN), Math.cos(Math.atan2(x, z) - SUN))); gap = smooth(0.5, 0.95, gap);
    let h = base + 0.16 * (W.noise(x / 7, z / 7) - 0.5) + 0.35 * smooth(8, 13, r), m = 0; const n = W.noise(x / 4 + 9, z / 4), wob = r + (n - 0.5) * 1.6; const t1 = smooth(12.6, 14, wob) * gap, t2 = smooth(16.4, 17.8, wob) * gap; h += t1 * (1.1 + 0.4 * n) + t2 * (1.5 + 0.5 * n); m = Math.max(m, t1);
    for (const [q, l] of W.ledges.entries()) { const e = smooth(l.r * 1.3, l.r * 0.86, Math.hypot(x - l.x, z - l.z)); h += e * tops[q]; m = Math.max(m, e); }
    const out = smooth(30, 74, r); W.H[k] = lerp(h - smooth(24, 34, r) * 1.8 * gap, W.dunes(x, z), out); W.M[k] = m * (1 - smooth(20, 27, r));
  }
  for (let i = 0; i < 17; i++) { const a = SUN + 0.95 + i / 16 * (6.28 - 1.9), d = 23 + 5 * Math.abs(Math.sin(i * 7.1)), s = 2.6 + 2.6 * Math.abs(Math.sin(i * 3.3)); W.spires.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, r: s, h: s * (1.5 + 1.4 * Math.abs(Math.cos(i * 5.7))), rot: i * 2.2 }); }
  for (const s of [-1, 1]) W.spires.push({ x: Math.sin(SUN + s * 0.72) * 21, z: Math.cos(SUN + s * 0.72) * 21, r: 2.2, h: 5, rot: s });
  W.rocks.push({ x: 0, z: 0, r: 16.5 }); return W;
}

export class Crowd {
  constructor(W, scene, low) {
    this.heat = { value: 0 }; this.beat = { value: 0 }; this.eye = { value: V(0, 0, 0) };
    const robe = (nu, nv, f, arm = 0) => surface(nu, nv, f, { arm: () => arm }), fix = g => { g.deleteAttribute('uv'); return g; };
    const body = weld(robe(26, 26, (u, v) => { const a = -u * 6.28318, y = lerp(0, 1.52, v), fold = (1 - v) ** 1.1, r = lerp(0.33, 0.155, Math.min(1, v * 1.2)) * (v > 0.8 ? 1 + 0.5 * Math.sin((v - 0.8) / 0.2 * 3.1) : 1) * (1 + fold * (0.1 * Math.sin(a * 7 + 1) + 0.05 * Math.sin(a * 13))); return [Math.cos(a) * r * 1.12, y, Math.sin(a) * r * 0.82]; }), 26, 26);
    const hood = weld(robe(22, 16, (u, v) => { const a = -u * 6.28318, e = lerp(-1.2, 1.571, v), open = Math.max(0, Math.sin(a)) ** 5 * (1 - Math.max(0, Math.sin(e)) ** 2), r = 0.155 * (1 - 0.42 * open); return [Math.cos(a) * Math.cos(e) * r, 1.67 + Math.sin(e) * r * 1.2, Math.sin(a) * Math.cos(e) * r * 1.15 - 0.02]; }), 22, 16);
    const arm = robe(12, 14, (u, v) => { const a = -u * 6.28318, r = lerp(0.075, 0.042, v) * (v > 0.93 ? 1.25 : 1); return [-0.2 - 0.05 * v + Math.cos(a) * r, 1.4 - v * 0.56, 0.03 + 0.1 * v + Math.sin(a) * r]; }, 1), arm2 = robe(12, 14, (u, v) => { const a = -u * 6.28318, r = lerp(0.075, 0.042, v); return [0.2 + 0.05 * v + Math.cos(a) * r, 1.4 - v * 0.5, 0.03 + 0.14 * v + Math.sin(a) * r]; }, 0.35), staff = robe(6, 2, (u, v) => { const a = -u * 6.28318; return [-0.25 + Math.cos(a) * 0.014, lerp(0.05, 1.9, v), 0.14 + Math.sin(a) * 0.014]; }, 1);
    const geo = join([body, hood, arm, arm2, staff].map(fix)), n = low ? 60 : 126, u = { heat: this.heat, beat: this.beat, eyeAt: this.eye };
    const V0 = 'uniform float heat,beat; uniform vec3 eyeAt; attribute float arm; varying vec3 vO,vTone; mat2 rt(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }';
    const move = `float id=float(gl_InstanceID),ph=fract(id*.618)*.5,on=step(fract(id*.377),heat*1.25),up=pow(max(0.,sin(beat*6.28318-ph)),2.)*on; float A=arm*(up*.9+on*1.5)*(.8+.4*fract(id*.71)); float near=smoothstep(2.2,4.2,distance(eyeAt.xz,(instanceMatrix*vec4(0.,0.,0.,1.)).xz));`;
    const mat = wire(std(0xffffff, 0.95, 0, { side: THREE.DoubleSide }), { land: true, uniforms: u, vpars: V0, normal: move + 'vec3 objectNormal=normal; if(arm>0.){ objectNormal.yz=rt(-A)*objectNormal.yz; }', vertex: 'vec3 transformed=position; vO=position; vTone=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\n vTone=instanceColor;\n#endif\n if(arm>0.){ transformed.yz-=vec2(1.4,.03); transformed.yz=rt(-A)*transformed.yz; transformed.yz+=vec2(1.4,.03); } transformed.y+=up*.045*step(.1,position.y); transformed.x+=.025*sin(uTime*.9+id)*position.y; transformed.z+=.03*up*position.y; transformed*=near;'.replace('uTime', 'beat*2.'), fpars: 'varying vec3 vO,vTone;', surf: `vec4 g=tri(tGrain,vO,normalize(cross(dFdx(vO),dFdy(vO))+1e-6),1.4); wn=normalize(wn+g.xyz*.25); diffuseColor.rgb=vTone*(.65+.5*g.w); vec3 h=vO-vec3(0.,1.66,.02); if(length(h.xy*vec2(1.,.8))<.085&&h.z>.02){ diffuseColor.rgb=vec3(.02,.013,.01); vec2 e=vec2(abs(h.x)-.034,h.y-.02); if(length(e)<.0125) glow=vec3(.03,.5,.46); } cav=mix(.5,1.,smoothstep(0.,.6,vO.y));` });
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !low; m.receiveShadow = true; m.frustumCulled = false; const q = new THREE.Quaternion(), tones = [0x6f5640, 0x8a6c4c, 0x55443a, 0x7b4f36, 0x9a8260, 0x4b4038, 0x64503f]; let k = 0;
    for (let i = 0; k < n && i < 900; i++) { const row = k % 3, a = SUN + 0.78 + (k + 0.5) / n * (6.28 - 1.56) + 0.05 * Math.sin(i * 9), r = [14.7, 15.7, 18.5][row] + 0.4 * Math.sin(i * 5.3), x = Math.sin(a) * r, z = Math.cos(a) * r, s = 0.96 + 0.14 * Math.abs(Math.sin(i * 7.7)); if (SEATS.some(o => Math.hypot(o.x - x, o.z - z) < 1.3)) { k++; m.setMatrixAt(k - 1, new THREE.Matrix4().makeScale(0, 0, 0)); continue; } q.setFromAxisAngle(V(0, 1, 0), Math.atan2(-x, -z) + 0.25 * Math.sin(i * 3)); m.setMatrixAt(k, new THREE.Matrix4().compose(V(x, W.height(x, z) - 0.03, z), q, V(s, s, s))); m.setColorAt(k, C(tones[(i * 3) % tones.length])); k++; }
    m.count = k; scene.add(m);
    if (CAST !== 'old') loadCast().then(K => { // the Blender-built figure takes over, with the same swinging arm and the same instances
      const was = m.geometry, still = !was.attributes.arm.array.some(x => x), g = mob(K).clone(); if (still) g.attributes.arm.array.fill(0); m.geometry = g; was.dispose(); const old = m.material;
      m.material = mobMat(K, { uniforms: u, vpars: V0.replace('attribute float arm; varying vec3 vO,vTone;', 'attribute float arm; varying vec3 vTone;'), normal: move + 'vec3 objectNormal=normal; if(arm>0.){ objectNormal.yz=rt(-A)*objectNormal.yz; }\n#ifdef USE_TANGENT\n vec3 objectTangent=vec3(tangent.xyz);\n#endif\n', move: 'vTone=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\n vTone=instanceColor;\n#endif\n if(arm>0.){ transformed.yz-=vec2(1.5,0.); transformed.yz=rt(-A)*transformed.yz; transformed.yz+=vec2(1.5,0.); } transformed.y+=up*.045*step(.1,position.y); transformed.x+=.025*sin(beat*1.8+id)*position.y*.6; transformed.z+=.03*up*position.y; transformed*=near;', fpars: 'varying vec3 vTone;', tone: 'vTone', pre: 'diffuseColor.rgb/=max(vTone,vec3(.01));' }); old.dispose();
    }).catch(e => console.info('Using the simple crowd:', e.message));
  }
  frame(dt, heat, eye) { this.heat.value += (heat - this.heat.value) * (1 - Math.exp(-dt * 3)); this.beat.value += dt * 1.55; this.eye.value.copy(eye); }
}
const seat = (a, r) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r, face: a + Math.PI });
export const SEATS = [seat(SUN + Math.PI + 0.02, 13.9), seat(SUN + Math.PI + 0.3, 13.9), seat(SUN + Math.PI - 0.34, 13.8)]; // Tamrak, Maren, Sela
