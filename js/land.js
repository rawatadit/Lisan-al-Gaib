// Ground: a fine patch that follows the player, a coarse sheet around it, dunes to the horizon, rocks, crystals, footprints.
import { rock, later, painted } from './stone.js';
import * as THREE from 'three';
import { N, CELL, HALF } from './world.js';
import { U, V, C, clamp, lerp, smooth, wire, std, noise3, surface, weld } from './gl.js';
export const MOUNDS = 22, CRATERS = 4;
export const LIFT = `
  uniform float uTime; uniform vec3 uMound[${MOUNDS}]; uniform vec4 uStrike; uniform vec3 uCrater[${CRATERS}]; uniform vec3 uPatch;
  float hh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float nn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
  vec2 lift(vec2 p){ float h=0.; for(int i=0;i<${MOUNDS};i++){ vec2 d=p-uMound[i].xy; h=max(h,uMound[i].z*exp(-dot(d,d)/26.)); }
    float churn=clamp(h*.5,0.,1.); h+=churn*(nn(p*1.1)*.7+nn(p*2.7)*.35-.45);
    float r=distance(p,uStrike.xy),q=uStrike.w*smoothstep(uStrike.z*1.6,uStrike.z*.3,r); h+=uStrike.w*exp(-r*r/60.)*2.6+q*(nn(p*.9)*1.1-.4+sin(r*1.7-uTime*26.)*.13); churn=max(churn,q);
    for(int i=0;i<${CRATERS};i++){ float c=distance(p,uCrater[i].xy)+(nn(p*.55)-.5)*2.6,k=uCrater[i].z; if(c<16.){ float a=(c-7.)/2.2; h+=k*(-2.3*exp(-c*c/19.)+1.15*exp(-a*a)); churn=max(churn,k*smoothstep(11.,6.,c)); } }
    return vec2(h,churn); }`;
export const SAND = veins => `
  float rk=smoothstep(.22,.55,vRock+(texture2D(tRock,vWp.xz*.13).b-.5)*.5), eye=length(vWp-cameraPosition); vec3 eyeV=(vWp-cameraPosition)/eye; vec2 p=vWp.xz; mat2 W=mat2(uWind.y,uWind.x,-uWind.x,uWind.y); vec2 q=W*p;
  vec3 r1=texture2D(tRipple,q/7.5).xyz,r2=texture2D(tRipple,q.yx*vec2(-1.,1.)/57.+.3).xyz,r3=texture2D(tRipple,q/3.1+.6).xyz,g=texture2D(tGrain,p/2.1).xyz; float mac=texture2D(tRipple,p/230.).b,mid=texture2D(tRock,p/61.).b,slip=smoothstep(.95,.86,wn.y);
  float patchy=smoothstep(.3,.62,mid+mac*.35-.1); vec2 k=(r1.xy*2.-1.)*mix(.16,.68,patchy)*(.3+.7*smoothstep(110.,22.,eye))*(1.-slip*.8)*(1.-vChurn)+(r3.xy*2.-1.)*.3*(1.-patchy)*(1.-vChurn)+(r2.xy*2.-1.)*.3; vec2 gw=k*W+(g.xy*2.-1.)*.3*smoothstep(40.,4.,eye);
  if(vChurn>.01){ vec4 t=tri(tRock,vWp,vec3(0.,1.,0.),.21); gw+=t.xz*1.3*vChurn; cav*=mix(1.,.45+.75*t.w,vChurn); }
  vec3 wr=normalize(wn+vec3(gw.x,0.,gw.y)*(1.-rk));
  vec3 c=mix(vec3(.4,.205,.098),vec3(.6,.355,.19),clamp(mac*.75+(vWp.y-3.)*.045+(g.z-.5)*.7,0.,1.)); c*=mix(1.,.72+.42*r1.b,patchy*(1.-slip)*(1.-vChurn)); c=mix(c,c*1.1+.015,slip*.6); c*=1.-.3*vChurn*(1.-.5*g.z); cav*=.8+.2*r1.b;
  if(rk>.001){ vec4 a=tri(tRock,vWp,wn,.115),b=tri(tRock,vWp,wn,.43); vec3 rn=normalize(wn+a.xyz*1.1+b.xyz*.55); float band=fbm(vec2(vWp.y*2.2+a.w,3.)); vec3 rc=mix(vec3(.17,.075,.045),vec3(.38,.2,.115),band*.6+a.w*.5)*(.55+.7*b.w); float sand=smoothstep(.72,.5,a.w*.7+b.w*.3+(1.-wn.y)*1.4); rc=mix(rc,c,sand*.85); wr=normalize(mix(wr,mix(rn,wn,sand*.75),rk)); c=mix(c,rc,rk); cav*=mix(1.,.35+.75*a.w,rk*(1.-sand)); }
  for(int i=0;i<${veins};i++){ vec2 o=p-uSpice[i].xy; float l=length(o); if(l<uSpice[i].z*1.7){ float s=smoothstep(1.25,.25,l/uSpice[i].z+(mid-.5)*1.1+(r1.b-.5)*.5)*uSpice[i].w*(1.-rk); c=mix(c,vec3(.02,.21,.2),s*.8); vec2 gc=floor(p*16.),gf=fract(p*16.)-.5; float gr=h2(gc); vec2 go=vec2(h2(gc+7.3),h2(gc+3.1))-.5; float sp=step(.90,gr)*smoothstep(.20,.04,length(gf-go*.55))*(.35+.65*pow(.5+.5*sin(uTime*(1.+2.*gr)+gr*400.+dot(eyeV.xz,go)*30.),3.))*s*2.6; glow+=vec3(.01,.5,.44)*(s*.05+sp*.55*smoothstep(30.,6.,eye)); roughnessFactor-=s*.35; } }
  vec2 w=vec2(q.x*.21+sin(q.y*.07)*.6,q.y*.021-uTime*.42); float blow=smoothstep(.5,.86,fbm(w*vec2(1.6,1.))*.72+fbm(w*vec2(5.,2.3)+vec2(0.,-uTime*.5))*.42); blow*=(1.-rk*.6)*smoothstep(4.,14.,eye)*smoothstep(170.,60.,eye)*uBlow; c=mix(c,vec3(.72,.47,.27),blow*.42); wr=normalize(mix(wr,wn,blow*.6));
  float gl=h2(floor(p*31.)); if(gl>.985&&eye<20.){ vec3 e=normalize(cameraPosition-vWp),n=normalize(wn+(vec3(h2(floor(p*31.)+3.),.6,h2(floor(p*31.)+9.))-vec3(.5,0.,.5))*1.4); glow+=uSun*pow(max(dot(n,normalize(e+uSunDir)),0.),90.)*.6*(1.-rk)*smoothstep(20.,8.,eye)*(1.-uNight); }
  float sr=distance(p,uStrike.xy); glow+=vec3(1.,.09,.02)*uStrike.w*smoothstep(.75,0.,abs(sr-uStrike.z+(g.z-.5)*1.3+(mid-.5)*1.2))*1.1; c*=1.-.35*uStrike.w*smoothstep(uStrike.z,uStrike.z-3.,sr);
  wn=wr; diffuseColor.rgb=c; roughnessFactor=min(roughnessFactor,.97);`;
export const FP = v => `varying float vRock,vChurn; uniform vec4 uSpice[${v}]; uniform vec4 uStrike; uniform vec3 uPatch; uniform float uBlow;`;

export class Land {
  constructor(view, low) {
    this.view = view; this.low = low; this.half = low ? 40 : 60;
    this.u = { uMound: { value: Array.from({ length: MOUNDS }, () => V(0, 0, 0)) }, uStrike: { value: new THREE.Vector4(0, 0, 7, 0) }, uCrater: { value: Array.from({ length: CRATERS }, () => V(0, 0, 0)) }, uSpice: { value: [] }, uPatch: { value: V(0, 0, 0) }, uBlow: { value: view.calm ? 0.35 : 1 }, uH: { value: null } };
    this.makeSteps(); this.shadeAt = V(0, 9, 0);
    this.shade = new THREE.WebGLRenderTarget(700, 700, { depthBuffer: false }); U.uShade.value = this.shade.texture; U.uHalf.value = HALF;
    this.shadeMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uH: this.u.uH, dir: { value: V(0, 1, 0) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 v; uniform highp sampler2D uH; uniform vec3 dir;
      float H(vec2 p){ vec2 q=clamp((p+${HALF}.)/${CELL},vec2(0.),vec2(${N - 2}.)); ivec2 i=ivec2(q); vec2 f=q-vec2(i); return mix(mix(texelFetch(uH,i,0).r,texelFetch(uH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uH,i+ivec2(0,1),0).r,texelFetch(uH,i+ivec2(1,1),0).r,f.x),f.y); }
      void main(){ vec2 p=v*${2 * HALF}.-${HALF}.; float y=H(p)+.12,s=1.,t=1.2; float k=dir.y/length(dir.xz); vec2 d=normalize(dir.xz); for(int i=0;i<56;i++){ float g=y+t*k-H(p+d*t); s=min(s,.5+g/(t*.045+.1)); if(s<0.)break; t+=.8+t*.055; if(t*k>16.)break; } s=clamp(s,0.,1.); gl_FragColor=vec4(vec3(s*s*(3.-2.*s)),1.); }` });
  }
  mats(n) {
    if (this.nearMat && this.n === n) return; this.n = n;
    const cell = `uniform highp sampler2D uH; attribute float edge; varying float vRock,vChurn; ${LIFT}
      vec4 crw(float t){ return vec4(((2.-t)*t-1.)*t,(3.*t-5.)*t*t+2.,((4.-3.*t)*t+1.)*t,(t-1.)*t*t)*.5; } vec4 crd(float t){ return vec4((4.-3.*t)*t-1.,(9.*t-10.)*t,(8.-9.*t)*t+1.,(3.*t-2.)*t)*.5; }
      vec4 ground(vec2 p){ vec2 q=clamp((p+${HALF}.)/${CELL},vec2(1.),vec2(${N}.-2.01)); vec2 b=floor(q),f=q-b; ivec2 i=ivec2(b); vec4 x=crw(f.x),y=crw(f.y),dx=crd(f.x),dy=crd(f.y); vec4 o=vec4(0.); for(int j=0;j<4;j++)for(int k=0;k<4;k++){ vec2 s=texelFetch(uH,i+ivec2(k-1,j-1),0).rg; o+=vec4(s.r*x[k]*y[j],s.r*dx[k]*y[j]/${CELL},s.r*x[k]*dy[j]/${CELL},s.g*x[k]*y[j]); } return o; }`;
    const near = { land: true, uniforms: this.u, fpars: FP(n), surf: SAND(n), vpars: cell,
      normal: `vec2 P=position.xz+uPatch.xy; vec4 G=ground(P); vec2 L=lift(P); float soft=1.-clamp(G.w*1.4,0.,1.); vec2 e=vec2(.35,0.); vec2 dl=(vec2(lift(P+e.xy).x,lift(P+e.yx).x)-L.x)/.35*soft; vec3 objectNormal=normalize(vec3(-G.y-dl.x,1.,-G.z-dl.y));`,
      vertex: `vec3 transformed=vec3(P.x,G.x+L.x*soft,P.y); vRock=clamp(G.w,0.,1.); vChurn=L.y*soft; if(edge>0.) transformed.y-=edge*.0;` };
    this.nearMat = wire(std(0xffffff, 0.97), near);
    this.farMat = wire(std(0xffffff, 0.97), { ...near, vpars: `attribute float rock; varying float vRock,vChurn; ${LIFT}`, normal: `vec2 L=lift(position.xz)*(1.-rock); vec2 e=vec2(1.2,0.); vec2 dl=(vec2(lift(position.xz+e.xy).x,lift(position.xz+e.yx).x)-lift(position.xz).x)/1.2*(1.-rock); vec3 objectNormal=normalize(normal+vec3(-dl.x,0.,-dl.y));`, vertex: 'vec3 transformed=position; transformed.y+=L.x; vRock=rock; vChurn=L.y;', surf: 'if(max(abs(vWp.x-uPatch.x),abs(vWp.z-uPatch.y))<uPatch.z) discard;' + near.surf });
    const step = this.low ? 0.8 : 0.5, k = Math.round(this.half * 2 / step), g = new THREE.PlaneGeometry(this.half * 2, this.half * 2, k, k); g.rotateX(-Math.PI / 2); g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); this.near = new THREE.Mesh(g, this.nearMat); this.near.frustumCulled = false; this.near.receiveShadow = true; this.view.scene.add(this.near);
  }
  build(W, g) {
    U.uWind.value.set(Math.cos(W.wind), Math.sin(W.wind)); this.W = W; this.u.uSpice.value = W.veins.map(v => new THREE.Vector4(v.x, v.z, v.r, 1)); this.mats(W.veins.length);
    const d = new Float32Array(N * N * 2); for (let i = 0; i < N * N; i++) { d[i * 2] = W.H[i]; d[i * 2 + 1] = W.M[i]; } this.u.uH.value?.dispose(); const t = this.u.uH.value = new THREE.DataTexture(d, N, N, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true; this.shadeAt.set(0, 9, 0);
    const Q = (N - 1) / 2 + 1, pos = new Float32Array(Q * Q * 3), nor = new Float32Array(Q * Q * 3), rock = new Float32Array(Q * Q), ix = [];
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const k = j * Q + i, a = i * 2, b = j * 2, h = (x, z) => W.H[Math.min(N - 1, Math.max(0, z)) * N + Math.min(N - 1, Math.max(0, x))]; pos.set([a * CELL - HALF, h(a, b), b * CELL - HALF], k * 3); const n = V(h(a - 1, b) - h(a + 1, b), 2 * CELL, h(a, b - 1) - h(a, b + 1)).normalize(); nor.set([n.x, n.y, n.z], k * 3); rock[k] = W.M[b * N + a]; if (i < Q - 1 && j < Q - 1) ix.push(k, k + Q, k + 1, k + Q, k + Q + 1, k + 1); }
    const mesh = (p, n, r, x) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setAttribute('rock', new THREE.BufferAttribute(r, 1)); q.setIndex(x); const m = new THREE.Mesh(q, this.farMat); m.frustumCulled = false; m.receiveShadow = true; g.add(m); return q; }; mesh(pos, nor, rock, ix);
    const R = 34, S = 240, fp = [], fi = []; for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const a = j / S * Math.PI * 2, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r = HALF * sq * 0.985 + i * i * 0.8, x = Math.cos(a) * r, z = Math.sin(a) * r; fp.push(x, W.dunes(x, z) * (1 + i / 14) - (i ? 0 : 0.6), z); if (i < R && j < S) { const k = i * (S + 1) + j; fi.push(k, k + 1, k + S + 1, k + 1, k + S + 2, k + S + 1); } }
    mesh(new Float32Array(fp), new Float32Array(fp.length), new Float32Array(fp.length / 3), fi).computeVertexNormals();
    this.rocks(W, g); this.crystals(W, g); for (const c of this.u.uCrater.value) c.set(0, 0, 0); this.craterI = 0;
  }
  rocks(W, g) {
    const mat = wire(std(0xffffff, 0.93), { vpars: 'varying float vBase; varying vec3 vTone;', fpars: 'varying float vBase; varying vec3 vTone;', vertex: '#include <begin_vertex>\n vBase=position.y; vTone=vec3(1.);\n#ifdef USE_INSTANCING_COLOR\n vTone=instanceColor;\n#endif', surf: `
      #if defined(USE_NORMALMAP) && defined(USE_TANGENT)
      { vec3 g=normalize(cross(dFdx(vWp),dFdy(vWp))); g*=sign(dot(g,cameraPosition-vWp)); vec4 a=tri(tRock,vWp,g,.16),b=tri(tGrain,vWp,g,.55); vec3 m=wn; cav=texture2D(aoMap,vAoMapUv).r; vec3 c=diffuseColor.rgb*(.62+.55*a.w)*(.80+.40*b.w); wn=normalize(wn+a.xyz*.55+b.xyz*.30);
      float ledge=smoothstep(.55,.85,m.y+(.5-a.w)*.5+(b.w-.5)*.2); c=mix(c,vec3(.5,.29,.155)*(.85+.3*b.w),ledge*.8); wn=normalize(mix(wn,m,ledge*.6)); float low=smoothstep(-.22,-.42,vBase+(a.w-.5)*.12); c=mix(c,vec3(.44,.25,.135),low*.55); cav*=.45+.55*a.w; roughnessFactor=.94; diffuseColor.rgb=c; }
      #else
      // shapes made in code (arches, or before the sculpts arrive)
      #ifdef USE_NORMALMAP
      wn=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
      #endif
      vec4 a=tri(tRock,vWp,wn,.075),b=tri(tRock,vWp,wn,.31); vec3 g=wn; float band=fbm(vec2(vWp.y*.62+n2(vWp.xz*.12)*1.6,7.)),fine=fbm(vec2(vWp.y*3.4+a.w*2.,1.)); wn=normalize(wn+a.xyz*1.15+b.xyz*.6);
      vec3 c=mix(vec3(.2,.082,.047),vec3(.46,.235,.13),smoothstep(.25,.75,band)); c=mix(c,vec3(.52,.34,.22),smoothstep(.62,.74,fine)*.45); c*=.5+.75*a.w; c*=.75+.4*b.w; float stain=smoothstep(.5,.75,fbm(vec2(vWp.x+vWp.z,vWp.y*.09)*.7)); c*=1.-.4*stain*(1.-g.y);
      float sand=smoothstep(.45,.8,g.y+(.5-a.w)*.5); c=mix(c,vec3(.5,.29,.155),sand*.85); wn=normalize(mix(wn,g,sand*.6)); cav=(.3+.85*a.w)*mix(.55,1.,smoothstep(-.35,.25,vBase)); diffuseColor.rgb=c*vTone;
      #endif\n` }); mat.vertexColors = false; painted(mat);
    const shape = (seed, small) => rock(seed) || later(plain(seed, small), seed), plain = (seed, small) => { const nu = small ? 20 : this.low ? 36 : 64, nv = small ? 14 : this.low ? 26 : 46; return weld(surface(nu, nv, (u, v) => { const a = -u * 6.28318, e = (v - 0.5) * Math.PI, s = seed * 17.3; let x = Math.cos(e) * Math.cos(a), y = Math.sin(e), z = Math.cos(e) * Math.sin(a); const n = noise3(x * 1.3 + s, y * 1.1, z * 1.3), m = noise3(x * 3 + s, y * 2.2 + s, z * 3), f = noise3(x * 8 + s, y * 7, z * 8 + s), rid = 1 - Math.abs(noise3(x * 2.6 + s, y * 0.45 + s, z * 2.6) * 2 - 1), Y = Math.sign(y) * Math.abs(y) ** 0.62; const lay = Y * 5.5 + n * 1.6 + s, st = lay - Math.floor(lay), ledge = st < 0.82 ? st / 0.82 * 0.6 : (1 - st) / 0.18 * 0.6; const r = (Math.cos(e) ** 0.35) * (0.62 + n * 0.5 + m * 0.22 + f * 0.07 - rid ** 5 * 0.24 + ledge * 0.13 - Math.max(0, Y) * 0.2); return [Math.cos(a) * r, Y * (0.86 + n * 0.28) + f * 0.03, Math.sin(a) * r]; }), nu, nv); };
    this.rockMat = mat; this.rockShape = shape; // the flight course borrows these
    const shapes = [1, 2, 3, 4].map(s => shape(s)), small = [5, 6, 7, 8].map(s => shape(s, true)), q = new THREE.Quaternion(), M = (x, y, z, sx, sy, sz, rx, ry, rz) => new THREE.Matrix4().compose(V(x, y, z), q.setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
    const put = (list, shadow = true, set = shapes) => set.forEach((s, k) => { const l = list.filter((_, i) => i % 4 === k); if (!l.length) return; const m = new THREE.InstancedMesh(s, mat, l.length); l.forEach((o, i) => { m.setMatrixAt(i, o.m); m.setColorAt(i, C().setScalar(o.c || 1)); }); m.castShadow = shadow; m.receiveShadow = shadow; m.frustumCulled = false; g.add(m); });
    put(W.spires.map((s, i) => ({ m: M(s.x, W.height(s.x, s.z) + s.h * 0.34, s.z, s.r * 1.2, s.h * 0.86, s.r * 1.2, 0, s.rot, 0.04 * Math.sin(i * 5)), c: 0.85 + 0.3 * Math.abs(Math.sin(i * 2.7)) })));
    const scree = []; W.rocks.forEach((k, a) => { for (let i = 0; i < 22; i++) { const h = n => Math.abs(Math.sin(i * 12.9 + a * 7.7 + n * 3.3) * 43.7) % 1, t = h(1) * 6.28, d = k.r * (0.8 + 0.5 * h(2)); if (k.home && Math.sin(t) > -0.1) continue; const x = k.x + Math.cos(t) * d, z = k.z + Math.sin(t) * d, s = 0.16 + 1.15 * h(3) ** 3; scree.push({ m: M(x, W.height(x, z) + s * 0.12, z, s * 1.4, s * 0.8, s, h(4) * 0.6, h(5) * 6, h(6) * 0.5), c: 0.8 + 0.3 * h(7) }); } }); put(scree, true, small);
    put(Array.from({ length: 22 }, (_, i) => { const a = i * 0.29 + Math.sin(i * 5) * 0.2, d = 440 + 170 * Math.abs(Math.sin(i * 3)), w = 26 + 50 * Math.abs(Math.sin(i * 9)), h = 30 + 46 * Math.abs(Math.cos(i * 4)); return { m: M(Math.cos(a) * d, 4, Math.sin(a) * d, w, h, w * 0.8, 0, i, 0) }; }), false);
  }
  crystals(W, g) {
    // One uneven six-sided crystal with narrow bevels, a skewed point and flat faces. `edge` marks the bevels.
    const pr = [], ed = [], R = [1, 0.78, 1.12, 0.9, 1.06, 0.74], lv = [[0.15, -0.5], [0.27, -0.05], [0.31, 0.5], [0.26, 1.08]], tip = V(0.05, 1.66, -0.04), at = (k, a) => { const [r, y] = lv[k], i = Math.floor(a) % 6, f = a % 1, m = lerp(R[i], R[(i + 1) % 6], f), g = a / 6 * 6.283; return V(Math.cos(g) * r * m, y + (k === 3 ? 0.13 * Math.sin(g * 1.0 + 1) : 0), Math.sin(g) * r * m); };
    const tri3 = (p, q, r, e) => { pr.push(...p, ...q, ...r); ed.push(...e); }, B = 0.07;
    for (let i = 0; i < 6; i++) for (const [a0, a1, e] of [[i + B, i + 1 - B, 0], [i + 1 - B, i + 1 + B, 1]]) { for (let k = 0; k < 3; k++) { const p = at(k, a0), q = at(k, a1), r = at(k + 1, a0), s = at(k + 1, a1); tri3(p, r, q, [e, e, e]); tri3(q, r, s, [e, e, e]); } const p = at(3, a0), q = at(3, a1), t0 = tip.clone().lerp(p, 0.05), t1 = tip.clone().lerp(q, 0.05); tri3(p, t0, q, [e, e, e]); tri3(q, t0, t1, [e, e, e]); tri3(t0, tip, t1, [1, 1, 1]); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pr, 3)); geo.setAttribute('edge', new THREE.Float32BufferAttribute(ed, 1)); geo.computeVertexNormals();
    // Cloudy at the root, clear at the point, with cracks and veils that shift with the view as if they were inside.
    const mat = wire(std(0x0a6f6a, 0.07, 0.0, { envMapIntensity: 1.9 }), { land: true, vpars: 'attribute float edge; varying float vY,vE; varying vec3 vI;', fpars: 'varying float vY,vE; varying vec3 vI;', vertex: '#include <begin_vertex>\n vY=position.y; vE=edge; vI=vec3(0.);\n#ifdef USE_INSTANCING\n vI=instanceMatrix[3].xyz;\n#endif', surf: `vec3 e=normalize(cameraPosition-vWp),g=wn,q=vWp-vI; float nv=max(dot(g,e),0.),rim=pow(1.-nv,3.),thru=pow(max(dot(-e,uSunDir),0.),3.),size=clamp(vY/1.6,0.,1.); vec3 into=refract(-e,g,.68);
      vec4 d=tri(tGrain,q,g,1.6); vec3 u=q*vec3(1.,.38,1.)+into*.32,u2=q*vec3(1.,.7,1.)+into*.12; float v1=fbm(u.xy*3.1+u.z*2.3),v2=fbm(u2.zy*4.3+u2.x*3.1+9.),veil=smoothstep(.38,.72,v1),crack=(1.-smoothstep(.0,.022,abs(v2-.47)))*smoothstep(.35,.6,v1); vec4 a=vec4(d.xyz*.5,v2); float milk=smoothstep(.55,-.1,vY+(a.w-.5)*.5); wn=normalize(wn+d.xyz*.05+a.xyz*.05);
      vec3 deep=mix(vec3(.002,.055,.070),vec3(.012,.27,.25),veil*.6+size*.35); diffuseColor.rgb=mix(deep,vec3(.16,.40,.36),milk*.6); float sand=smoothstep(.02,-.32,vY+(d.w-.5)*.4)*.8; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.29,.155),sand);
      glow=(vec3(.004,.25,.235)*(.10+.40*veil+.62*size*size)+vec3(.10,.85,.74)*(crack*.22+vE*.13+rim*.26)+vec3(.05,.75,.62)*thru*uSun*(.18+.35*veil))*(1.-sand); roughnessFactor=mix(.05+.10*d.w,.55,max(milk*.6,sand)); cav=mix(.35,1.,smoothstep(-.3,.6,vY));` });
    const cr = this.cr = []; W.veins.forEach((v, k) => { for (let i = 0; i < 42; i++) { const c = i % 6, cl = i / 6 | 0, h = n => Math.abs(Math.sin(i * 7.9 + k * 3.7 + n * 5.1) * 91.7) % 1, a = cl * 2.4 + k, d = cl ? v.r * 0.78 * Math.sqrt(cl / 7) : 0.9; cr.push({ k, i, x: v.x + Math.cos(a) * d + (h(1) - 0.5) * 0.9, z: v.z + Math.sin(a) * d + (h(2) - 0.5) * 0.9, s: (c ? 0.22 + 0.42 * h(3) : 0.8 + 0.5 * h(3)) * (1.15 - cl * 0.06), a: h(4) * 6.28, t: (h(5) - 0.5) * (c ? 1.5 : 0.4), u: (h(6) - 0.5) * (c ? 1.5 : 0.4) }); } });
    const m = this.cry = new THREE.InstancedMesh(geo, mat, cr.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); this.amount = [];
  }
  makeSteps() {
    const g = new THREE.PlaneGeometry(0.46, 0.7); g.rotateX(-Math.PI / 2); const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: U, vertexShader: 'varying vec2 v; varying vec3 sd,wp; uniform vec3 uLightDir; void main(){ v=uv*2.-1.; mat3 m=mat3(instanceMatrix); sd=uLightDir*m; vec4 w=instanceMatrix*vec4(position,1.); wp=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec2 v; varying vec3 sd,wp; uniform vec3 uAmb,uSun; float H(vec2 p){ float w=.36+.1*p.y; float d=length(vec2(p.x/w,p.y/.72)); return -smoothstep(1.,.62,d)+.2*exp(-pow((d-1.2)/.2,2.)); } void main(){ float e=.05,h=H(v); vec3 n=normalize(vec3(-(H(v+vec2(e,0.))-h)*.6,e*3.4,(H(v+vec2(0.,e))-h)*.6)); vec3 s=normalize(sd); float k=max(dot(n,s),0.)/max(s.y,.12)-1.; float a=clamp(abs(k)*.5,0.,k>0.?.22:.55)+.16*clamp(-h,0.,1.); a*=smoothstep(1.,.8,max(abs(v.x),abs(v.y)))*smoothstep(60.,25.,distance(wp,cameraPosition)); gl_FragColor=vec4(k>0.?vec3(.6,.36,.2)*(uAmb*.6+uSun*.25):vec3(.07,.03,.02)*uAmb,a); }' });
    this.steps = new THREE.InstancedMesh(g, mat, 220); this.steps.frustumCulled = false; this.stepI = 0; this.stepD = 0; this.view.scene.add(this.steps); this.clearSteps();
  }
  clearSteps() { const m = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 220; i++) this.steps.setMatrixAt(i, m); this.steps.instanceMatrix.needsUpdate = true; for (const c of this.u.uCrater.value) c.z = 0; }
  drawSteps(p, dt) { this.stepD += p.speed * dt; if (p.rock || p.lift > 0 || this.stepD < (p.soft ? 0.75 : 1.25)) return; this.stepD = 0; const s = this.stepI % 2 ? 0.2 : -0.2, x = p.x + Math.cos(p.face) * s, z = p.z - Math.sin(p.face) * s, W = this.W, n = V(W.height(x - 0.4, z) - W.height(x + 0.4, z), 0.8, W.height(x, z - 0.4) - W.height(x, z + 0.4)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.face)); this.steps.setMatrixAt(this.stepI++ % 220, new THREE.Matrix4().compose(V(x, W.height(x, z) + 0.03, z), q, V(1, 1, 1))); this.steps.instanceMatrix.needsUpdate = true; }
  crater(x, z) { this.u.uCrater.value[this.craterI++ % CRATERS].set(x, z, 0.01); }
  lift(x, z) { // the same bulge the shader draws, minus its small lumps
    let h = 0; for (const m of this.u.uMound.value) h = Math.max(h, m.z * Math.exp(-((x - m.x) ** 2 + (z - m.y) ** 2) / 26)); const S = this.u.uStrike.value; h += S.w * Math.exp(-((x - S.x) ** 2 + (z - S.y) ** 2) / 60) * 2.6;
    for (const c of this.u.uCrater.value) { const d = Math.hypot(x - c.x, z - c.y); if (d < 16) h += c.z * (-2.3 * Math.exp(-d * d / 19) + 1.15 * Math.exp(-(((d - 7) / 2.2) ** 2))); } return h; }
  frame(run, dt, focus, post) {
    for (const c of this.u.uCrater.value) if (c.z > 0) c.z = Math.min(1, c.z + dt * 1.6);
    const s = CELL * 2, x = Math.round(focus.x / s) * s, z = Math.round(focus.z / s) * s; this.u.uPatch.value.set(x, z, this.half - 0.6);
    const D = U.uLightDir.value; if (D.distanceTo(this.shadeAt) > 0.004) { this.shadeAt.copy(D); this.shadeMat.uniforms.dir.value.copy(D); post.pass(this.shadeMat, this.shade); }
    const W = this.W, m = new THREE.Matrix4(), q = new THREE.Quaternion(); W.veins.forEach((v, k) => { const f = v.amount / v.full; if (this.amount[k] === f) return; this.amount[k] = f; this.u.uSpice.value[k].w = 0.25 + 0.75 * f; this.cr.forEach((c, i) => { if (c.k !== k) return; const s = c.s * clamp(f * 1.6 - c.i / 70); q.setFromEuler(new THREE.Euler(c.t, c.a, c.u)); m.compose(V(c.x, W.height(c.x, c.z) + 0.1 * s, c.z), q, V(s, s * 1.15, s)); this.cry.setMatrixAt(i, m); }); this.cry.instanceMatrix.needsUpdate = true; });
  }
}
