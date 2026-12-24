// Ground for the riding desert: the harvest map's sand and rock shaders on a wider grid, with a fine patch that follows the worm.
import * as THREE from 'three';
import { U, V, C, smooth, wire, std, noise3 } from '../gl.js';
import { MOUNDS, CRATERS, LIFT, SAND, FP, Land } from '../land.js';
import { RN as N, RCELL as CELL, RHALF as HALF } from './desert.js';
const TALL = 26; // no dune is higher than this, so shade rays can stop there

export class RideLand {
  constructor(view, scene, low, calm) {
    this.view = view; this.low = low; this.half = low ? 44 : 64; this.group = new THREE.Group(); scene.add(this.group);
    this.u = { uMound: { value: Array.from({ length: MOUNDS }, () => V(0, 0, 0)) }, uStrike: { value: new THREE.Vector4(0, -9999, 7, 0) }, uCrater: { value: Array.from({ length: CRATERS }, () => V(0, 0, 0)) }, uSpice: { value: [new THREE.Vector4(0, -99999, 1, 0)] }, uPatch: { value: V(0, 0, 0) }, uBlow: { value: calm ? 0.35 : 1 }, uH: { value: null } };
    this.craterI = 0; this.shadeAt = V(0, 9, 0); this.shade = new THREE.WebGLRenderTarget(900, 900, { depthBuffer: false });
    this.shadeMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uH: this.u.uH, dir: { value: V(0, 1, 0) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 v; uniform highp sampler2D uH; uniform vec3 dir;
      float H(vec2 p){ vec2 q=clamp((p+${HALF}.)/${CELL.toFixed(1)},vec2(0.),vec2(${N - 2}.)); ivec2 i=ivec2(q); vec2 f=q-vec2(i); return mix(mix(texelFetch(uH,i,0).r,texelFetch(uH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uH,i+ivec2(0,1),0).r,texelFetch(uH,i+ivec2(1,1),0).r,f.x),f.y); }
      void main(){ vec2 p=v*${2 * HALF}.-${HALF}.; float y=H(p)+.15,s=1.,t=1.6; float k=dir.y/length(dir.xz); vec2 d=normalize(dir.xz); for(int i=0;i<60;i++){ float g=y+t*k-H(p+d*t); s=min(s,.5+g/(t*.045+.14)); if(s<0.)break; t+=1.1+t*.055; if(t*k>${TALL}.)break; } s=clamp(s,0.,1.); gl_FragColor=vec4(vec3(s*s*(3.-2.*s)),1.); }` });
    const c = CELL.toFixed(1), cell = `uniform highp sampler2D uH; varying float vRock,vChurn; ${LIFT}
      vec4 crw(float t){ return vec4(((2.-t)*t-1.)*t,(3.*t-5.)*t*t+2.,((4.-3.*t)*t+1.)*t,(t-1.)*t*t)*.5; } vec4 crd(float t){ return vec4((4.-3.*t)*t-1.,(9.*t-10.)*t,(8.-9.*t)*t+1.,(3.*t-2.)*t)*.5; }
      vec4 ground(vec2 p){ vec2 q=clamp((p+${HALF}.)/${c},vec2(1.),vec2(${N}.-2.01)); vec2 b=floor(q),f=q-b; ivec2 i=ivec2(b); vec4 x=crw(f.x),y=crw(f.y),dx=crd(f.x),dy=crd(f.y); vec4 o=vec4(0.); for(int j=0;j<4;j++)for(int k=0;k<4;k++){ vec2 s=texelFetch(uH,i+ivec2(k-1,j-1),0).rg; o+=vec4(s.r*x[k]*y[j],s.r*dx[k]*y[j]/${c},s.r*x[k]*dy[j]/${c},s.g*x[k]*y[j]); } return o; }`;
    const near = { land: true, uniforms: this.u, fpars: FP(1), surf: SAND(1), vpars: cell,
      normal: `vec2 P=position.xz+uPatch.xy; vec4 G=ground(P); vec2 L=lift(P); float soft=1.-clamp(G.w*1.4,0.,1.); vec2 e=vec2(.35,0.); vec2 dl=(vec2(lift(P+e.xy).x,lift(P+e.yx).x)-L.x)/.35*soft; vec3 objectNormal=normalize(vec3(-G.y-dl.x,1.,-G.z-dl.y));`, vertex: 'vec3 transformed=vec3(P.x,G.x+L.x*soft,P.y); vRock=clamp(G.w,0.,1.); vChurn=L.y*soft;' };
    this.nearMat = wire(std(0xffffff, 0.97), near);
    this.farMat = wire(std(0xffffff, 0.97), { ...near, vpars: `attribute float rock; varying float vRock,vChurn; ${LIFT}`, normal: 'vec2 L=lift(position.xz)*(1.-rock); vec3 objectNormal=normal;', vertex: 'vec3 transformed=position; transformed.y+=L.x; vRock=rock; vChurn=L.y;', surf: 'if(max(abs(vWp.x-uPatch.x),abs(vWp.z-uPatch.y))<uPatch.z) discard;' + near.surf });
    const k = Math.round(this.half * 2 / (low ? 0.9 : 0.5)), g = new THREE.PlaneGeometry(this.half * 2, this.half * 2, k, k); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, this.nearMat); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m);
  }
  build(W) {
    this.W = W; const d = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { d[i * 2] = W.H[i]; d[i * 2 + 1] = W.M[i]; } const t = this.u.uH.value = new THREE.DataTexture(d, N, N, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true;
    const Q = (N - 1) / 2 + 1, pos = new Float32Array(Q * Q * 3), nor = new Float32Array(Q * Q * 3), rock = new Float32Array(Q * Q), ix = [], h = (x, z) => W.H[Math.min(N - 1, Math.max(0, z)) * N + Math.min(N - 1, Math.max(0, x))];
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const k = j * Q + i, a = i * 2, b = j * 2; pos.set([a * CELL - HALF, h(a, b), b * CELL - HALF], k * 3); const n = V(h(a - 1, b) - h(a + 1, b), 2 * CELL, h(a, b - 1) - h(a, b + 1)).normalize(); nor.set([n.x, n.y, n.z], k * 3); rock[k] = W.M[b * N + a]; if (i < Q - 1 && j < Q - 1) ix.push(k, k + Q, k + 1, k + Q, k + Q + 1, k + 1); }
    const mesh = (p, n, r, x) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setAttribute('rock', new THREE.BufferAttribute(r, 1)); q.setIndex(x); const m = new THREE.Mesh(q, this.farMat); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); return q; }; mesh(pos, nor, rock, ix);
    const A = 30, S = 240, fp = [], fi = []; for (let i = 0; i <= A; i++) for (let j = 0; j <= S; j++) { const a = j / S * Math.PI * 2, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r = HALF * sq * 0.985 + i * i * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r; fp.push(x, W.dunes(x, z) * (1 + i / 16) - (i ? 0 : 0.6), z); if (i < A && j < S) { const k = i * (S + 1) + j; fi.push(k, k + 1, k + S + 1, k + 1, k + S + 2, k + S + 1); } } mesh(new Float32Array(fp), new Float32Array(fp.length), new Float32Array(fp.length / 3), fi).computeVertexNormals();
    // Rocks, gate pillars and far mesas use the harvest map's stone.
    const L = this.view.land, q = new THREE.Quaternion(), put = (list, shadow, small) => [1, 2, 3, 4].forEach((s, k) => { const l = list.filter((_, i) => i % 4 === k); if (!l.length) return; const m = new THREE.InstancedMesh(L.rockShape(small ? s + 4 : s, small), L.rockMat, l.length); l.forEach((o, i) => { m.setMatrixAt(i, new THREE.Matrix4().compose(V(o.x, o.y, o.z), q.setFromEuler(new THREE.Euler(0, o.rot, o.tip || 0)), V(o.sx, o.sy, o.sx * (o.flat || 1)))); m.setColorAt(i, C().setScalar(0.85 + 0.3 * Math.abs(Math.sin(i * 2.7 + k)))); }); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; this.group.add(m); });
    put(W.spires.map((s, i) => ({ x: s.x, z: s.z, y: W.height(s.x, s.z) + s.h * 0.34, sx: s.r * 1.2, sy: s.h * 0.86, rot: s.rot, tip: 0.04 * Math.sin(i * 5) })), true);
    put(W.gates.flatMap(k => k.posts).map(s => ({ x: s.x, z: s.z, y: W.height(s.x, s.z) + s.h * 0.3, sx: s.r * 1.1, sy: s.h * 0.78, rot: s.rot })), true);
    const scree = []; W.rocks.forEach((k, a) => { for (let i = 0; i < 16; i++) { const f = n => Math.abs(Math.sin(i * 12.9 + a * 7.7 + n * 3.3) * 43.7) % 1, t = f(1) * 6.28, d = k.r * (0.85 + 0.45 * f(2)), x = k.x + Math.cos(t) * d, z = k.z + Math.sin(t) * d, s = 0.3 + 1.6 * f(3) ** 3; if (k.home && z > 14) continue; scree.push({ x, z, y: W.height(x, z) + s * 0.12, sx: s * 1.3, sy: s * 0.8, rot: f(5) * 6 }); } }); put(scree, true, true);
    put(Array.from({ length: 20 }, (_, i) => { const a = i * 0.314 + Math.sin(i * 5) * 0.2, d = 860 + 180 * Math.abs(Math.sin(i * 3)), w = 50 + 90 * Math.abs(Math.sin(i * 9)); return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: 6, sx: w, sy: 48 + 80 * Math.abs(Math.cos(i * 4)), rot: i, flat: 0.8 }; }), false);
  }
  crater(x, z) { this.u.uCrater.value[this.craterI++ % CRATERS].set(x, z, 0.01); }
  lift(x, z) { return Land.prototype.lift.call(this, x, z); }
  frame(dt, focus, post) {
    for (const c of this.u.uCrater.value) if (c.z > 0) c.z = Math.min(1, c.z + dt * 1.2);
    const s = CELL * 2, x = Math.round(focus.x / s) * s, z = Math.round(focus.z / s) * s; this.u.uPatch.value.set(x, z, this.half - 0.6);
    const D = U.uLightDir.value; if (D.distanceTo(this.shadeAt) > 0.006) { this.shadeAt.copy(D); this.shadeMat.uniforms.dir.value.copy(D); post.pass(this.shadeMat, this.shade); }
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.nearMat.dispose(); this.farMat.dispose(); this.shade.dispose(); this.shadeMat.dispose(); this.u.uH.value?.dispose(); }
}
