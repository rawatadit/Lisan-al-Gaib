// Lit dust and sand grains, one draw call.
import * as THREE from 'three';
import { U, AIR, clamp } from './gl.js';
const rnd = () => Math.random() - 0.5;
export class Dust {
  constructor(scene, low, calm) {
    const n = this.n = low ? 900 : 1700, g = new THREE.BufferGeometry(), at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.calm = calm; this.low = low;
    this.p = at('position', 3); this.a = at('info', 4); this.v = new Float32Array(n * 3); for (const k of ['life', 'max', 'grav', 'grow', 'base', 'op', 'spin', 'drag']) this[k] = new Float32Array(n); this.max.fill(1); this.kind = new Uint8Array(n); this.i = 0; this.scale = { value: 500 };
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, scale: this.scale }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 info; uniform float scale; varying vec4 vi; varying vec3 wp; varying vec3 sd; uniform vec3 uLightDir; void main(){ vi=info; wp=position; vec4 q=viewMatrix*vec4(position,1.); sd=mat3(viewMatrix)*uLightDir; gl_PointSize=min(info.w>.5&&info.w<2.5?scale*.012:900.,info.x*scale/max(.6,-q.z)); vi.y*=smoothstep(1.,4.+info.x,-q.z); gl_Position=projectionMatrix*q; }`,
      fragmentShader: `varying vec4 vi; varying vec3 wp,sd; uniform sampler2D tPuff; ${AIR}
        void main(){ vec2 q=gl_PointCoord-.5; float cs=cos(vi.z),sn=sin(vi.z); mat2 R=mat2(cs,sn,-sn,cs); vec2 u=R*q; if(max(abs(u.x),abs(u.y))>.5) discard;
          vec3 light=uAmb*1.15+uSun*.42;
          if(vi.w>2.5){ vec3 t=texture2D(tPuff,u+.5).rgb; float a=t.b*vi.y; if(a<.004) discard; vec3 c=vi.w>3.5?mix(vec3(1.6,.22,.03),vec3(9.,4.6,1.2),smoothstep(.25,.9,a)):vec3(.045,.036,.034)*(.5+t.r)*light*1.6; gl_FragColor=vec4(fogged(c,wp,cameraPosition),min(1.,a*1.4)); return; }
          if(vi.w>1.5){ float r=length(q)*2.; if(r>1.) discard; gl_FragColor=vec4(fogged(vec3(.03,.75,.66)*(1.6-1.2*r)*(1.+.6*uNight*-1.),wp,cameraPosition),vi.y*(1.-r*r)); return; }
          if(vi.w>.5){ float r=length(q)*2.; if(r>1.) discard; gl_FragColor=vec4(fogged(vec3(.55,.33,.17)*light*(1.2-q.y),wp,cameraPosition),vi.y*(1.-r*r)); return; }
          vec3 t=texture2D(tPuff,u+.5).rgb; float a=t.b*vi.y; if(a<.004) discard; vec2 n2=(t.rg*2.-1.)*R; vec3 n=vec3(n2.x,n2.y,.55); n=normalize(n); vec3 eye=normalize(wp-cameraPosition); float s=max(dot(eye,uSunDir),0.);
          vec3 c=vec3(.62,.41,.25)*(uAmb*1.05+uSun*(.12+.62*max(dot(n,sd)*.7+.3,0.))+uSun*pow(s,5.)*(1.-t.b)*.55*(1.-uNight)); gl_FragColor=vec4(fogged(c,wp,cameraPosition),a); }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  }
  // kind: 0 puff, 1 grain, 2 spice mote, 3 smoke, 4 fire
  add(x, y, z, vx, vy, vz, size, life, { grav = 3, grow = 1, op = 0.5, kind = 0, drag = 0.8 } = {}) { const i = this.i = (this.i + 1) % this.n; this.p.setXYZ(i, x, y, z); this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz; this.life[i] = this.max[i] = life; this.grav[i] = grav; this.grow[i] = grow; this.base[i] = size; this.op[i] = op; this.kind[i] = kind; this.drag[i] = drag; this.a.array[i * 4 + 2] = Math.random() * 6.28; this.spin[i] = rnd() * 0.5; }
  burst(W, x, z, k) {
    const y = W.height(x, z), n = this.low ? 0.5 : 1;
    for (let i = 0; i < 110 * n; i++) { const a = Math.random() * 6.28, r = 0.4 + 0.6 * Math.random(), u = Math.random(); this.add(x + Math.cos(a) * 5 * r, y + u * 2, z + Math.sin(a) * 5 * r, Math.cos(a) * (5 + 9 * r) * k, (3 + u * 17) * k, Math.sin(a) * (5 + 9 * r) * k, 3 + 4 * Math.random(), 1.8 + Math.random() * 2.4, { grav: 9, grow: 1.9, op: 0.42, drag: 1.3 }); }
    for (let i = 0; i < 60 * n; i++) { const a = i / 60 / n * 6.28, s = 13 + 6 * Math.random(); this.add(x + Math.cos(a) * 6, y + 0.8, z + Math.sin(a) * 6, Math.cos(a) * s * k, 1 + Math.random() * 1.5, Math.sin(a) * s * k, 3.4, 2.6 + Math.random(), { grav: 0.4, grow: 2.2, op: 0.3, drag: 1.5 }); }
    for (let i = 0; i < 330 * n; i++) { const a = Math.random() * 6.28, r = Math.random(); this.add(x + Math.cos(a) * 5 * r, y + 0.5, z + Math.sin(a) * 5 * r, Math.cos(a) * 13 * r * k, (8 + 20 * Math.random()) * k, Math.sin(a) * 13 * r * k, 0.1 + 0.32 * Math.random() ** 3, 1.6 + Math.random() * 1.5, { grav: 20, grow: 0, op: 1, kind: 1, drag: 0.15 }); }
  }
  frame(run, W, dt, lift, title) {
    const w = run.w, p = run.p, wh = W.height(w.x, w.z), gh = W.height(p.x, p.z) + (p.rock ? 0 : lift(p.x, p.z)), c = Math.cos(w.dir), s = Math.sin(w.dir), shallow = clamp((9 - (wh - w.y)) / 6), R = Math.random, wx = Math.cos(W.wind), wz = Math.sin(W.wind);
    if (w.state !== 'breach' && w.state !== 'strike' && shallow > 0.2) {
      const hot = w.state === 'hunt' || w.state === 'circle'; for (let i = 0; i < (hot ? 3 : 1); i++) { const o = rnd() * 9; this.add(w.x + c * o, wh + 2.2 * shallow, w.z - s * o, c * o * 0.8 + rnd() * 2 + wx * 2, 1.5 + R() * 4 * shallow, -s * o * 0.8 + rnd() * 2 + wz * 2, 2.2 + R() * 2.6, 2 + R() * 1.6, { grav: 1.6, grow: 2.2, op: 0.36 * shallow }); }
      if (hot) for (let i = 0; i < 7; i++) { const o = (R() < 0.5 ? -1 : 1) * (2 + R() * 3); this.add(w.x + c * o + s * 3, wh + 2, w.z - s * o + c * 3, c * o * 1.6, 3 + R() * 5, -s * o * 1.6, 0.08 + 0.16 * R(), 1, { grav: 15, grow: 0, op: 1, kind: 1, drag: 0.1 }); }
    }
    if (w.state === 'strike') for (let i = 0; i < 9; i++) { const a = R() * 6.28, r = 7.5 * Math.sqrt(R()), x = w.sx + Math.cos(a) * r, z = w.sz + Math.sin(a) * r, y = W.height(x, z) + lift(x, z); if (i) this.add(x, y, z, rnd(), 2 + R() * 5, rnd(), 0.07 + 0.13 * R(), 0.8, { grav: 14, grow: 0, op: 1, kind: 1 }); else this.add(x, y, z, 0, 1, 0, 2, 1.4, { grav: 0, op: 0.22 }); }
    if (w.state === 'breach') for (let i = 0; i < 16; i++) { // sand pouring off the body, dust at the holes
      const q = w.trail[R() * Math.min(55, w.trail.length) | 0], a = R() * 6.28, qh = W.height(q.x, q.z), qs = Math.sin(q.dir), qc = Math.cos(q.dir); if (Math.abs(q.y - qh) < 5) this.add(q.x + Math.cos(a) * 5, qh + 1, q.z + Math.sin(a) * 5, Math.cos(a) * 6, 2 + R() * 7, Math.sin(a) * 6, 3, 2.2, { grav: 4, grow: 1.8, op: 0.34, drag: 1.2 }); else if (q.y > qh) { const o = rnd() * 9; this.add(q.x + qc * o, q.y - 2 + rnd() * 4, q.z - qs * o, rnd() * 2, -1, rnd() * 2, i % 5 ? 0.1 + 0.2 * R() : 2, 1.7, i % 5 ? { grav: 16, grow: 0, op: 1, kind: 1, drag: 0.1 } : { grav: 6, grow: 1.6, op: 0.25 }); } }
    if (p.drilling) { const fx = p.x + Math.sin(p.face) * 0.75, fz = p.z + Math.cos(p.face) * 0.75; for (let i = 0; i < 2 + p.greed; i++) this.add(fx, gh + 0.1, fz, rnd() * 5, 2.5 + R() * 2.6 * p.greed, rnd() * 5, 0.05 + R() * 0.08, 0.9, { grav: 12, grow: 0, op: 1, kind: R() < 0.6 ? 2 : 1, drag: 0.2 }); if (R() < 0.5) this.add(fx, gh + 0.3, fz, wx * 2, 0.8, wz * 2, 0.8, 1.4, { grav: -0.2, grow: 2, op: 0.22 }); }
    else if (!title && !p.soft && p.speed > 5 && !p.rock) { if (R() < 0.35) this.add(p.x, gh + 0.15, p.z, rnd() + wx, 0.5, rnd() + wz, 0.55, 1.2, { grav: 0.2, grow: 2.4, op: 0.2 }); if (R() < 0.6) this.add(p.x, gh + 0.1, p.z, -p.vx * 0.15 + rnd() * 2, 1.5 + R(), -p.vz * 0.15 + rnd() * 2, 0.05, 0.5, { grav: 10, grow: 0, op: 1, kind: 1 }); }
    for (const v of W.veins) if (v.amount > 0 && R() < 0.2) { const a = R() * 6.28, r = R() * v.r, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; this.add(x, W.height(x, z), z, 0.3, 1.8 + R() * 2.4, 0.3, 0.07 + v.amount / 1500, 5, { grav: -0.35, grow: 0.4, op: 1, kind: 2, drag: 0.1 }); }
    if (!this.calm && R() < 0.4) { const x = p.x + rnd() * 90, z = p.z + rnd() * 90; this.add(x, W.height(x, z) + 0.5, z, wx * 7, 0.3, wz * 7, 3.4, 3, { grav: 0, grow: 1.4, op: 0.085, drag: 0 }); }
    const P = this.p.array, A = this.a.array, D = this.v; for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { A[i * 4] = A[i * 4 + 1] = 0; P[i * 3 + 1] = -999; continue; } this.life[i] -= dt; const j = i * 3, t = 1 - this.life[i] / this.max[i], k = Math.exp(-dt * this.drag[i]); D[j + 1] -= this.grav[i] * dt; D[j] *= k; D[j + 2] *= k; if (this.kind[i] === 0) D[j + 1] *= k; P[j] += D[j] * dt; P[j + 1] += D[j + 1] * dt; P[j + 2] += D[j + 2] * dt; A[i * 4] = this.base[i] * (1 + this.grow[i] * Math.sqrt(Math.max(0, t))); A[i * 4 + 1] = this.op[i] * Math.min(1, t * 9) * Math.max(0, 1 - t) ** (this.kind[i] ? 0.4 : 1.2); A[i * 4 + 2] += this.spin[i] * dt; A[i * 4 + 3] = this.kind[i]; }
    this.p.needsUpdate = this.a.needsUpdate = true;
  }
}
