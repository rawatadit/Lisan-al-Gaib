// Draws a Run with three.js. Reads the simulation, never changes it.
import * as THREE from 'three';
import { N, CELL, HALF } from './world.js';
import { T } from './config.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const SPICE = 0x2ff0dc, MOUNDS = 12;
// Late afternoon, sunset, night.
const SKY = [
  { at: 0, top: 0x3f8f9c, low: 0xffcf96, sun: 0xffe2ad, light: 3.1, sky: 0xffd9b0, ground: 0x9a4a48, amb: 1.5 },
  { at: 0.62, top: 0x4a4a86, low: 0xff8a5c, sun: 0xff9a55, light: 2.7, sky: 0xf0a4a0, ground: 0x7a3558, amb: 1.4 },
  { at: 1, top: 0x1b1840, low: 0x8a3f66, sun: 0xb58cff, light: 1.0, sky: 0x8f7fd0, ground: 0x40204e, amb: 1.35 },
  { at: 1.25, top: 0x0d1030, low: 0x3f2b62, sun: 0x9fb4ff, light: 1.0, sky: 0x7f8be0, ground: 0x2c1a48, amb: 1.3 },
].map(k => ({ ...k, top: C(k.top), low: C(k.low), sun: C(k.sun), sky: C(k.sky), ground: C(k.ground) }));

export class View {
  constructor(canvas, calm) {
    this.calm = calm; this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.ratio = Math.min(devicePixelRatio || 1, 1.75); this.slow = 0;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0xffcf96, 0.0052);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.3, 1600);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(1536, 1536); s.camera.left = s.camera.bottom = -62; s.camera.right = s.camera.top = 62; s.camera.near = 10; s.camera.far = 320; s.bias = -0.0008; s.normalBias = 0.5;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x884444, 1.4);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.u = { uTime: { value: 0 }, uMound: { value: Array.from({ length: MOUNDS }, () => V(0, 0, 0)) }, uStrike: { value: new THREE.Vector4() }, uSpice: { value: [] } };
    this.makeSky(); this.makePlayer(); this.makeWorm(); this.makeDust(); this.makeSteps(); this.makeDecoys();
    this.shake = 0; this.camPos = V(0, 20, 30); this.look = V(0, 2, 0); this.world = null; this.fov = 60;
  }

  // ---------- desert ----------
  setWorld(W, parts) {
    if (this.world) { this.scene.remove(this.land); this.land.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
    this.world = W; const g = this.land = new THREE.Group(); this.scene.add(g);
    const pos = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), rock = new Float32Array(N * N), idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, l = W.H[j * N + Math.max(0, i - 1)], r = W.H[j * N + Math.min(N - 1, i + 1)], u = W.H[Math.max(0, j - 1) * N + i], d = W.H[Math.min(N - 1, j + 1) * N + i];
      pos.set([i * CELL - HALF, W.H[k], j * CELL - HALF], k * 3); const n = V(l - r, 2 * CELL, u - d).normalize(); nor.set([n.x, n.y, n.z], k * 3); rock[k] = W.M[k];
      if (i < N - 1 && j < N - 1) idx.push(k, k + N, k + 1, k + N, k + N + 1, k + 1);
    }
    const land = (p, n, m, ix) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setAttribute('rock', new THREE.BufferAttribute(m, 1)); q.setIndex(ix); return q; };
    this.u.uSpice.value = W.veins.map(v => new THREE.Vector4(v.x, v.z, v.r, 1));
    const mat = this.sandMaterial(W.veins.length);
    const near = new THREE.Mesh(land(pos, nor, rock, idx), mat); near.receiveShadow = true; near.frustumCulled = false; g.add(near);
    // A coarse ring of dunes out to the horizon.
    const R = 26, S = 120, fp = [], fi = [];
    for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) {
      const a = j / S * Math.PI * 2, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), d = HALF * sq * 0.985 + i * i * 1.35, x = Math.cos(a) * d, z = Math.sin(a) * d;
      fp.push(x, W.dunes(x, z) * (1 + i / 12) - (i ? 0 : 0.6), z);
      if (i < R && j < S) { const k = i * (S + 1) + j; fi.push(k, k + 1, k + S + 1, k + 1, k + S + 2, k + S + 1); }
    }
    const fg = land(new Float32Array(fp), new Float32Array(fp.length), new Float32Array(fp.length / 3), fi); fg.computeVertexNormals(); const far = new THREE.Mesh(fg, mat); far.frustumCulled = false; g.add(far);

    const stone = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const put = (list, geo, make, material = stone) => { const m = new THREE.InstancedMesh(geo, material, list.length); list.forEach((o, i) => { m.setMatrixAt(i, make(o, i)); m.setColorAt(i, C(o.color || 0x8c4a44)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
    const M4 = (p, q, s) => new THREE.Matrix4().compose(p, q, s), rot = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    const tones = [0x9a5148, 0x84434a, 0xa85f4c, 0x733a48];
    W.spires.forEach((s, i) => s.color = tones[i % 4]);
    put(W.spires, boulder(3), s => M4(V(s.x, W.height(s.x, s.z) + s.h * 0.3, s.z), rot(0, s.rot, 0.06), V(s.r * 1.15, s.h * 0.85, s.r * 1.15)));
    const scree = []; W.rocks.forEach((k, a) => { for (let i = 0; i < 9; i++) { const t = i * 0.7 + a, d = k.r * (0.86 + 0.3 * Math.abs(Math.sin(i * 7.3 + a))); if (k.home && Math.sin(t) > -0.1) continue; scree.push({ x: k.x + Math.cos(t) * d, z: k.z + Math.sin(t) * d, s: 0.4 + 0.8 * Math.abs(Math.sin(i * 3.1 + a)), t, color: tones[i % 4] }); } });
    put(scree, boulder(8), s => M4(V(s.x, W.height(s.x, s.z) + s.s * 0.2, s.z), rot(s.t, s.t * 2, 0), V(s.s * 1.3, s.s, s.s)));
    const mesas = Array.from({ length: 16 }, (_, i) => ({ a: i * 0.41 + Math.sin(i * 5) * 0.2, d: 430 + 90 * Math.abs(Math.sin(i * 3)), w: 34 + 40 * Math.abs(Math.sin(i * 9)), h: 34 + 40 * Math.abs(Math.cos(i * 4)), color: 0x6d3447 }));
    put(mesas, boulder(5), m => M4(V(Math.cos(m.a) * m.d, 8, Math.sin(m.a) * m.d), rot(0, m.a * 3, 0), V(m.w, m.h, m.w * 0.7))).castShadow = false;

    // Spice: crystals that shrink as a vein drains.
    const cr = []; W.veins.forEach((v, k) => { for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 0.7 + v.r * 0.75 * Math.sqrt(i / 16); cr.push({ k, x: v.x + Math.cos(a) * d, z: v.z + Math.sin(a) * d, s: (0.35 + 0.65 * Math.abs(Math.sin(i * 4.7 + k))) * (1.3 - i / 26), a, tilt: 0.35 * Math.sin(i * 3.3) }); } });
    this.crystals = put(cr, new THREE.ConeGeometry(0.34, 1.9, 5), () => new THREE.Matrix4(), new THREE.MeshLambertMaterial({ color: SPICE, emissive: 0x0fae9f, emissiveIntensity: 0.75, flatShading: true }));
    cr.forEach((c, i) => this.crystals.setColorAt(i, C(0xffffff))); this.cr = cr; this.crAmount = [];
    this.makeCamp(g, W, parts);
  }

  sandMaterial(veins) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      const shared = `uniform float uTime; uniform vec3 uMound[${MOUNDS}]; uniform vec4 uStrike; uniform vec4 uSpice[${veins}]; varying vec3 vP; varying float vRock;\n`;
      s.vertexShader = shared + `attribute float rock;
        float lift(vec2 p){ float h=0.; for(int i=0;i<${MOUNDS};i++){ vec2 d=p-uMound[i].xy; h=max(h,uMound[i].z*exp(-dot(d,d)/26.)); }
          float r=distance(p,uStrike.xy); h+=uStrike.w*exp(-r*r/60.)*2.6+uStrike.w*sin(r*1.3-uTime*22.)*.22*smoothstep(uStrike.z*1.5,0.,r); return h; }\n` + s.vertexShader
        .replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal; float L=lift(position.xz)*(1.-rock);
          objectNormal=normalize(normal+vec3(L-lift(position.xz+vec2(.8,0.)),0.,L-lift(position.xz+vec2(0.,.8)))*1.25*(1.-rock));`)
        .replace('#include <begin_vertex>', 'vec3 transformed=position; transformed.y+=L; vP=transformed; vRock=rock;');
      s.fragmentShader = shared + `float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }\n` + s.fragmentShader
        .replace('#include <color_fragment>', `
          float big=n2(vP.xz*.035), sand=1.-smoothstep(.25,.6,vRock+(n2(vP.xz*.9)-.5)*.35);
          vec3 c=mix(vec3(.72,.27,.13),vec3(.93,.47,.22),smoothstep(0.,11.,vP.y)*.7+big*.4);
          c*=.93+.14*n2(vP.xz*vec2(.5,2.3)); c=mix(vec3(.27,.105,.09)*(.75+.6*n2(vP.xz*.6)),c,sand);
          for(int i=0;i<${veins};i++){ vec2 q=vP.xz-uSpice[i].xy; float r=length(q)/uSpice[i].z+(n2(vP.xz*.8)-.5)*.5; c=mix(c,vec3(.02,.55,.5),smoothstep(1.15,.35,r)*uSpice[i].w*.85*sand); }
          float sr=distance(vP.xz,uStrike.xy); c*=1.-.5*uStrike.w*smoothstep(uStrike.z+1.,uStrike.z-2.,sr)*sand;
          c=mix(c,vec3(1.,.16,.07),uStrike.w*smoothstep(1.1,0.,abs(sr-uStrike.z))*.9*sand);
          diffuseColor.rgb=c;`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          { float dc=length(vViewPosition), fade=smoothstep(75.,12.,dc)*sand; float w=n2(vP.xz*.16)*9.; vec2 dir=normalize(vec2(.8,.6)); float ph=dot(vP.xz,dir)*4.2+w;
            float g=cos(ph)*.2*fade; normal=normalize(normal+(viewMatrix*vec4(dir.x*g,0.,dir.y*g,0.)).xyz);
            if(sand<.5){ vec3 e=vec3(n2(vP.xz*1.4)-.5,0.,n2(vP.zx*1.4+7.)-.5); normal=normalize(normal+(viewMatrix*vec4(e,0.)).xyz*.7); } }`);
    };
    return m;
  }

  makeCamp(g, W, parts) {
    const camp = new THREE.Group(), y = (x, z) => W.height(x, z), L = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
    const add = (geo, mat, x, yy, z, p = camp) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, yy, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    const wood = L(0x4a2636), cloth = L(0xf2dcc0, { side: THREE.DoubleSide }), red = L(0xe2492f, { side: THREE.DoubleSide });
    // Awning
    const tent = new THREE.Group(); tent.position.set(-8.5, y(-8.5, -4), -4); tent.rotation.y = 0.5; camp.add(tent);
    for (const [a, b, h] of [[-3, -2.4, 2.6], [3, -2.4, 2.6], [-3, 2.4, 3.5], [3, 2.4, 3.5]]) add(new THREE.CylinderGeometry(0.09, 0.12, h, 5), wood, a, h / 2, b, tent);
    const aw = new THREE.PlaneGeometry(7, 6, 8, 6), ap = aw.attributes.position; for (let i = 0; i < ap.count; i++) { const u = ap.getX(i), v = ap.getY(i); ap.setZ(i, 3.05 + v * -0.18 - 0.5 * Math.cos(u * 0.45) * Math.cos(v * 0.5)); } aw.rotateX(-Math.PI / 2); aw.computeVertexNormals(); add(aw, red, 0, 0, 0, tent);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(1.1, 0.8, 0.9), L([0x6b3a48, 0x8a5648, 0x4f3050][i % 3]), -2 + (i % 3) * 1.25, 0.4 + (i > 2 ? 0.8 : 0), -1.3 + (i > 2 ? 0.1 : 0), tent).rotation.y = i * 0.2;
    // Lanterns mark the way home at night.
    this.lamps = []; for (const [x, z] of [[-6, 12], [6, 12], [12, 3], [-13, 4]]) { add(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 5), wood, x, y(x, z) + 1.6, z); this.lamps.push(add(new THREE.OctahedronGeometry(0.42), new THREE.MeshBasicMaterial({ color: 0xffc36b }), x, y(x, z) + 3.4, z)); }
    const lamp = this.campLight = new THREE.PointLight(0xffa04d, 60, 45, 1.6); lamp.position.set(1, y(1, 3) + 5, 3); camp.add(lamp);
    const pole = add(new THREE.CylinderGeometry(0.1, 0.16, 15, 6), wood, 10, y(10, -6) + 7, -6); this.flag = add(new THREE.PlaneGeometry(5, 1.5, 12, 1), red, 12.6, pole.position.y + 6.3, -6);
    // The flyer. Its missing parts are the goals still open.
    const f = this.flyer = new THREE.Group(); f.position.set(4, y(4, -3) + 1.75, -3); f.rotation.y = -0.65; camp.add(f);
    const hull = L(0x3f6f78), dark = L(0x27344a), brass = L(0xd99a4e);
    const body = add(new THREE.SphereGeometry(1, 9, 7), hull, 0, 0, 0.6, f); body.scale.set(1.35, 1.2, 2.7);
    const glass = add(new THREE.SphereGeometry(1, 8, 6), L(0xffd28a, { emissive: 0x9a5a20, emissiveIntensity: 0.4 }), 0, 0.42, 1.75, f); glass.scale.set(1.05, 0.95, 1.5);
    const tail = add(new THREE.CylinderGeometry(0.14, 0.62, 6.5, 7), hull, 0, 0.3, -4.6, f); tail.rotation.x = -Math.PI / 2 - 0.06;
    for (const s of [-1, 1]) { const fin = add(new THREE.BoxGeometry(1.8, 0.08, 0.9), dark, s * 0.85, 0.6, -7.5, f); fin.rotation.z = s * 0.5; for (const z of [-0.9, 1.7]) { const leg = add(new THREE.CylinderGeometry(0.07, 0.11, 2.3, 5), dark, s * 1.4, -0.95, z, f); leg.rotation.z = s * 0.6; } }
    this.parts = {};
    const wing = (id, s, z, sweep) => { const w = new THREE.Group(); w.position.set(s * 0.8, 1, z); const sh = new THREE.Shape(); sh.moveTo(0, -0.18); sh.quadraticCurveTo(4, -0.7, 8.6, -0.25); sh.quadraticCurveTo(9.3, 0.35, 8.2, 0.75); sh.quadraticCurveTo(4, 1.25, 0, 0.3); const m = add(new THREE.ShapeGeometry(sh, 6), L(0xffd9a0, { side: THREE.DoubleSide, transparent: true, opacity: 0.82, emissive: 0x7a3a18, emissiveIntensity: 0.35 }), 0, 0, 0, w); m.rotation.x = -Math.PI / 2; const sp = add(new THREE.CylinderGeometry(0.05, 0.12, 8.6, 5), brass, 4.3, 0.03, 0.1, w); sp.rotation.z = -Math.PI / 2; w.scale.x = s; w.rotation.y = s * sweep; w.rotation.z = s * 0.34; f.add(w); this.parts[id] = w; };
    wing('dodge', 1, 1, -0.12); wing('fool', -1, 1, -0.12); wing('greed', 1, -0.9, 0.3); wing('big', -1, -0.9, 0.3);
    const eng = new THREE.Group(); f.add(eng); this.parts.home = eng; const e1 = add(new THREE.CylinderGeometry(0.62, 0.8, 1.5, 8), brass, 0, 1.15, -0.9, eng); e1.rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 8), new THREE.MeshBasicMaterial({ color: SPICE }), 0, 1.15, -1.72, eng).rotation.x = Math.PI / 2;
    this.setParts(parts); g.add(camp);
  }
  setParts(goals) { for (const id in this.parts) this.parts[id].visible = !!goals[id]; }

  // ---------- sky ----------
  makeSky() {
    this.sky = { top: { value: C(0) }, low: { value: C(0) }, sun: { value: C(0) }, dir: { value: V(0, 1, 0) }, night: { value: 0 }, uTime: this.u.uTime };
    const m = new THREE.ShaderMaterial({ uniforms: this.sky, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,low,sun,dir; uniform float night,uTime;
        float h(vec3 p){ return fract(sin(dot(p,vec3(17.1,71.7,43.3)))*43758.5); }
        float disc(vec3 v,vec3 c,float r){ return smoothstep(r,r*.97,acos(clamp(dot(v,c),-1.,1.))); }
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(low,top,pow(smoothstep(0.,.62,y),.62));
          float s=max(dot(v,dir),0.); c+=sun*(pow(s,7.)*.22+pow(s,60.)*.35)*(1.-night*.8); c=mix(c,vec3(1.,.93,.76),disc(v,dir,.062)*(1.-night));
          for(int i=0;i<4;i++){ float f=float(i); c=mix(c,mix(low,sun,.35),smoothstep(.014,0.,abs(v.y-.07-f*.045-.012*sin(atan(v.x,v.z)*(3.+f)+f*2.)))*.28*(1.-night)); }
          vec3 m1=normalize(vec3(-.55,.42,.7)),m2=normalize(vec3(-.32,.56,.75)); float b1=disc(v,m1,.075),b2=disc(v,m2,.026);
          float lit=smoothstep(-.03,.05,dot(v-m1,normalize(vec3(.6,.4,-.2)))); c=mix(c,mix(top*1.15,vec3(1.,.88,.78),lit),b1*(.55+.45*night)); c=mix(c,vec3(.75,1.,.95),b2*(.5+.5*night));
          vec3 g=floor(v*150.); c+=step(.9972,h(g))*smoothstep(.42,.12,length(fract(v*150.)-.5))*1.5*night*smoothstep(.02,.3,v.y)*(1.-b1)*(.6+.4*sin(uTime*2.+h(g+3.)*40.));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 40, 24), m); this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.scene.add(this.dome);
  }
  setTime(day, focus) {
    let i = 0; while (i < SKY.length - 2 && day > SKY[i + 1].at) i++;
    const a = SKY[i], b = SKY[i + 1], t = clamp((day - a.at) / (b.at - a.at)), night = clamp((day - 0.8) / 0.3), s = this.sky;
    for (const k of ['top', 'low', 'sun']) s[k].value.lerpColors(a[k], b[k], t); s.night.value = night;
    const el = lerp(0.42, -0.1, Math.min(1, day)); s.dir.value.set(0.78, Math.sin(el), -0.62).normalize();
    this.scene.fog.color.copy(s.low.value);
    this.sun.color.copy(s.sun.value); this.sun.intensity = lerp(a.light, b.light, t); this.hemi.color.lerpColors(a.sky, b.sky, t); this.hemi.groundColor.lerpColors(a.ground, b.ground, t); this.hemi.intensity = lerp(a.amb, b.amb, t);
    const d = day < 0.9 ? V(0.78, Math.max(0.3, Math.sin(el) * 1.25), -0.62) : V(-0.55, 0.75, 0.6); d.normalize();
    const fx = Math.round(focus.x / 2) * 2, fz = Math.round(focus.z / 2) * 2; this.sun.target.position.set(fx, focus.y, fz); this.sun.position.set(fx, focus.y, fz).addScaledVector(d, 150);
    if (this.campLight) this.campLight.intensity = 50 + 260 * night;
  }

  // ---------- smuggler ----------
  makePlayer() {
    const g = this.man = new THREE.Group(), L = (c, o) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o }), robe = L(0xf0d9b8), dark = L(0x3a2238), wrap = L(0x8a5a4a);
    const add = (geo, m, x, y, z, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    this.torso = new THREE.Group(); g.add(this.torso);
    add(new THREE.CylinderGeometry(0.27, 0.56, 1.05, 8), robe, 0, 1.12, 0, this.torso); add(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 8), dark, 0, 1.08, 0, this.torso);
    add(new THREE.SphereGeometry(0.4, 8, 5), robe, 0, 1.6, 0, this.torso).scale.set(1.1, 0.55, 0.85);
    const hood = add(new THREE.SphereGeometry(0.31, 8, 7), robe, 0, 1.97, -0.03, this.torso); hood.scale.set(1, 1.15, 1.1); add(new THREE.SphereGeometry(0.24, 7, 6), dark, 0, 1.95, 0.13, this.torso);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.055, 5, 4), new THREE.MeshBasicMaterial({ color: 0x9ffcf0 }), s * 0.09, 1.99, 0.34, this.torso);
    add(new THREE.BoxGeometry(0.62, 0.8, 0.34), wrap, 0, 1.42, -0.42, this.torso);
    this.tank = add(new THREE.CylinderGeometry(0.17, 0.17, 0.7, 8), new THREE.MeshBasicMaterial({ color: SPICE }), 0, 1.45, -0.66, this.torso); add(new THREE.CylinderGeometry(0.2, 0.2, 0.74, 8, 1, true, -1, 2), dark, 0, 1.45, -0.66, this.torso);
    this.legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.18, 0.75, 0); g.add(p); add(new THREE.CylinderGeometry(0.12, 0.15, 0.75, 6), dark, 0, -0.37, 0, p); add(new THREE.BoxGeometry(0.22, 0.13, 0.4), wrap, 0, -0.7, 0.06, p); return p; });
    this.arms = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.38, 1.62, 0); this.torso.add(p); add(new THREE.CylinderGeometry(0.09, 0.14, 0.78, 6), robe, 0, -0.36, 0, p); return p; });
    this.drill = new THREE.Group(); g.add(this.drill); this.drill.position.set(0, 0, 0.75); add(new THREE.BoxGeometry(0.85, 0.09, 0.09), dark, 0, 1.3, 0, this.drill); add(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0xe2492f, flatShading: true }), 0, 1.05, 0, this.drill);
    this.bit = add(new THREE.CylinderGeometry(0.17, 0.03, 1.1, 5), new THREE.MeshLambertMaterial({ color: 0xd99a4e, flatShading: true }), 0, 0.35, 0, this.drill);
    // Scarf: a short rope simulation.
    this.scarf = Array.from({ length: 8 }, () => V(0, 0, 0)); const sg = this.scarfGeo = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3)); const ix = []; for (let i = 0; i < 7; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); sg.setIndex(ix);
    const sm = new THREE.Mesh(sg, L(0xe8432a, { side: THREE.DoubleSide, emissive: 0x5a1008 })); sm.frustumCulled = false; sm.castShadow = true; this.scarfMesh = sm; this.scene.add(g, sm); this.walk = 0;
  }
  drawPlayer(run, dt) {
    const p = run.p, g = this.man, w = run.w, ground = this.world.height(p.x, p.z) + (p.rock ? 0 : this.moundAt(p.x, p.z));
    const gone = run.state === 'dead'; g.visible = this.scarfMesh.visible = !(gone && w.t > 0.25) && !this.hidePlayer;
    g.position.set(p.x, ground + p.lift, p.z); g.rotation.y = p.face;
    this.walk += p.speed * dt * (p.soft ? 1.5 : 1.25); const sw = Math.sin(this.walk) * clamp(p.speed / 7) * (p.soft ? 0.5 : 0.95);
    this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw; this.arms[0].rotation.x = p.drilling ? -1.1 : -sw * 0.8; this.arms[1].rotation.x = p.drilling ? -1.1 : sw * 0.8;
    const lean = p.leap > 0 ? 0.75 : p.soft && p.speed > 0.5 ? 0.42 : p.drilling ? 0.16 : clamp(p.speed / 8.4) * 0.24; this.torso.rotation.x += (lean - this.torso.rotation.x) * Math.min(1, dt * 12);
    this.torso.position.y = Math.abs(Math.cos(this.walk)) * clamp(p.speed / 8) * 0.09 - (p.soft && p.speed > 0.4 ? 0.14 : 0) + (p.drilling ? Math.sin(run.t * 70) * 0.02 : 0);
    this.drill.visible = p.drilling; this.bit.rotation.y += dt * 30 * p.greed; this.bit.position.y = 0.35 + Math.sin(run.t * 26) * 0.08;
    this.tank.scale.y = 0.06 + 0.94 * p.haul / run.cap;
    const s = this.scarf, sy = Math.sin(p.face), cy = Math.cos(p.face); s[0].set(p.x - sy * 0.3, ground + p.lift + 1.72, p.z - cy * 0.3); if (s[1].distanceTo(s[0]) > 6) s.forEach((q, i) => q.set(s[0].x - sy * i * 0.3, s[0].y, s[0].z - cy * i * 0.3));
    for (let i = 1; i < 8; i++) { s[i].x += dt * (1.6 + Math.sin(run.t * 5 + i)); s[i].z += dt * (0.9 + 1.4 * Math.sin(run.t * 6.1 - i * 0.8)); s[i].y -= dt * 2.4; const d = s[i].clone().sub(s[i - 1]); d.setLength(0.3); s[i].copy(s[i - 1]).add(d); s[i].y = Math.max(s[i].y, ground + 0.1); }
    const a = this.scarfGeo.attributes.position; s.forEach((q, i) => { const w2 = 0.17 - i * 0.008; a.setXYZ(i * 2, q.x, q.y + w2, q.z); a.setXYZ(i * 2 + 1, q.x, q.y - w2, q.z); }); a.needsUpdate = true; this.scarfGeo.computeVertexNormals();
  }

  // ---------- worm ----------
  makeWorm() {
    const RINGS = this.RINGS = 84, SIDES = this.SIDES = 20, n = RINGS * SIDES, g = this.tube = new THREE.BufferGeometry(), col = new Float32Array(n * 3), ix = [];
    const plate = C(0xd9b592), groove = C(0x5b2c3a), belly = C(0xf0d8b8), c = C(0);
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      const seg = i % 4, a = j / SIDES * 6.283, under = clamp(-Math.sin(a) * 1.4 - 0.3); c.copy(plate).lerp(belly, under).lerp(groove, seg === 3 ? 0.85 : seg * 0.12).multiplyScalar(0.86 + 0.14 * Math.sin(j * 2.6 + (i / 4 | 0) * 1.7)); c.toArray(col, (i * SIDES + j) * 3);
      if (i < RINGS - 1) { const p = i * SIDES + j, q = i * SIDES + (j + 1) % SIDES; ix.push(p, q, p + SIDES, q, q + SIDES, p + SIDES); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix);
    const skin = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }); this.tubeMesh = new THREE.Mesh(g, skin); this.tubeMesh.castShadow = this.tubeMesh.receiveShadow = true; this.tubeMesh.frustumCulled = false; this.scene.add(this.tubeMesh);
    const h = this.head = new THREE.Group(); this.scene.add(h); this.petals = [];
    const shell = new THREE.MeshLambertMaterial({ color: 0xe0bd98, flatShading: true }), inner = new THREE.MeshLambertMaterial({ color: 0x9c2f3c, flatShading: true, side: THREE.BackSide, emissive: 0x3a0610 }), tooth = new THREE.MeshLambertMaterial({ color: 0xfff1d6, flatShading: true });
    const prof = [[4.75, 0], [4.7, 2], [4.1, 4.4], [2.9, 6.8], [1.3, 8.8], [0.1, 9.8]].map(([r, y]) => new THREE.Vector2(r, y)), K = 5, half = Math.PI / K * 0.97;
    for (let k = 0; k < K; k++) {
      const a = new THREE.Group(), p = new THREE.Group(), geo = new THREE.LatheGeometry(prof, 5, -half, half * 2); geo.translate(0, 0, -4.7); a.rotation.y = k / K * 6.283; p.position.z = 4.7; a.add(p); h.add(a);
      const out = new THREE.Mesh(geo, shell), inn = new THREE.Mesh(geo, inner); out.castShadow = true; inn.scale.setScalar(0.985); p.add(out, inn); this.petals.push(p); shell.side = THREE.FrontSide;
      for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1, row = i >> 1, r = [4.4, 4.0, 3.2, 2.1, 0.9][row], y = [1.6, 3.4, 5.3, 7.2, 8.9][row], t = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.7 - row * 0.2, 5), tooth); const an = row === 4 ? 0 : side * half * 0.72; t.position.set(Math.sin(an) * r, y, Math.cos(an) * r - 4.7); t.rotation.set(-1.75, 0, -an * 0.8); p.add(t); }
    }
    const gul = new THREE.CylinderGeometry(4.6, 1.2, 9, 18, 5, true), gc = [], gp = gul.attributes.position; for (let i = 0; i < gp.count; i++) { const t = (gp.getY(i) + 4.5) / 9; C(SPICE).lerp(C(0x7a1c30), clamp(t * 1.5)).toArray(gc, i * 3); } gul.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); gul.translate(0, -4.3, 0);
    h.add(new THREE.Mesh(gul, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); const core = new THREE.Mesh(new THREE.CircleGeometry(1.3, 12), new THREE.MeshBasicMaterial({ color: 0xc8fff6 })); core.rotation.x = -Math.PI / 2; core.position.y = -8.6; h.add(core);
    const ring = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 2.1, 5), tooth, 54), m4 = new THREE.Matrix4(); for (let i = 0; i < 54; i++) { const row = i / 18 | 0, an = (i % 18 + row * 0.5) / 18 * 6.283, r = 4.1 - row * 0.95, e = new THREE.Euler(-1.25, an, 0, 'YXZ'); m4.compose(V(Math.sin(an) * r, -0.4 - row * 2.1, Math.cos(an) * r), new THREE.Quaternion().setFromEuler(e), V(1, 1 - row * 0.15, 1)); ring.setMatrixAt(i, m4); } ring.frustumCulled = false; h.add(ring);
    this.gulletLight = new THREE.PointLight(SPICE, 0, 16, 1.8); this.gulletLight.position.y = 1.5; h.add(this.gulletLight);
  }
  drawWorm(run) {
    const w = run.w, pos = this.tube.attributes.position, tr = [{ x: w.x, y: w.y, z: w.z, dir: w.dir }, ...w.trail], P = [], STEP = 1.05;
    let i = 0, left = 0, a = tr[0]; P.push(a);
    while (P.length < this.RINGS && i < tr.length - 1) { const b = tr[i + 1], d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (left + d < STEP) { left += d; a = b; i++; continue; } const t = (STEP - left) / d; a = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), dir: b.dir }; left = 0; P.push(a); }
    while (P.length < this.RINGS) { const q = P[P.length - 1]; P.push({ ...q, x: q.x - Math.sin(q.dir) * STEP, z: q.z - Math.cos(q.dir) * STEP }); }
    const t = V(0, 0, 0), s = V(0, 0, 0), n = V(0, 0, 0), up = V(0, 0, 0);
    for (let k = 0; k < this.RINGS; k++) {
      const f = P[Math.max(0, k - 1)], b = P[Math.min(this.RINGS - 1, k + 1)], q = P[k]; t.set(f.x - b.x, f.y - b.y, f.z - b.z).normalize(); s.set(Math.cos(q.dir), 0, -Math.sin(q.dir)); s.addScaledVector(t, -s.dot(t)).normalize(); n.crossVectors(t, s);
      const e = k / this.RINGS, R = 4.75 * (e > 0.55 ? 1 - ((e - 0.55) / 0.45) ** 1.6 * 0.93 : 1 + 0.12 * Math.sin(e * 5.7)) * (k % 4 === 3 ? 0.9 : 1.04 - (k % 4) * 0.02);
      for (let j = 0; j < this.SIDES; j++) { const an = j / this.SIDES * 6.283, r = R * (1 + (j % 4 === 1 && k % 4 === 0 ? 0.07 : 0)); up.copy(s).multiplyScalar(Math.cos(an) * r).addScaledVector(n, Math.sin(an) * r); pos.setXYZ(k * this.SIDES + j, q.x + up.x, q.y + up.y, q.z + up.z); }
      if (k === 0) { this.head.position.set(q.x, q.y, q.z); this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s.clone(), t.clone(), s.clone().cross(t))); }
    }
    pos.needsUpdate = true; this.tube.computeBoundingSphere();
    this.petals.forEach((p, k) => p.rotation.x = 0.04 + w.mouth * (1.02 + 0.1 * Math.sin(run.t * 9 + k * 2))); this.gulletLight.intensity = w.mouth * 90;
    // Sand rises over whatever part of the body is shallow.
    this.u.uMound.value.forEach((m, k) => { const q = P[Math.min(P.length - 1, k * 4)], depth = this.world.height(q.x, q.z) - q.y; m.set(q.x, q.z, depth < -6 ? 0 : 3.4 * clamp((9.5 - depth) / 6) * (1 - k / MOUNDS * 0.8)); });
    const S = this.u.uStrike.value, on = w.state === 'strike' ? clamp(w.t / 0.35) : w.state === 'breach' ? clamp(1 - w.t * 2.5) : 0; S.set(w.sx, w.sz, T.biteRadius, on);
  }
  moundAt(x, z) { let h = 0; for (const m of this.u.uMound.value) { const d = (x - m.x) ** 2 + (z - m.y) ** 2; h = Math.max(h, m.z * Math.exp(-d / 26)); } const S = this.u.uStrike.value, r2 = (x - S.x) ** 2 + (z - S.y) ** 2; return h + S.w * Math.exp(-r2 / 60) * 2.6; }

  // ---------- particles ----------
  makeDust() {
    const n = this.DN = 1100, g = new THREE.BufferGeometry(), at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.d = { p: at('position', 3), c: at('tint', 3), s: at('size', 1), a: at('fade', 1), v: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n).fill(1), grav: new Float32Array(n), grow: new Float32Array(n), base: new Float32Array(n), i: 0 };
    this.dustU = { scale: { value: 500 }, light: { value: C(0xffffff) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.dustU, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 tint; attribute float size,fade; uniform float scale; varying vec4 c; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); c=vec4(tint,fade); gl_PointSize=min(220.,size*scale/max(1.,-q.z)); gl_Position=projectionMatrix*q; }',
      fragmentShader: `varying vec4 c; uniform vec3 light; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q); if(r>.5) discard; float glow=step(1.5,c.a); gl_FragColor=vec4(glow>.5?c.rgb:c.rgb*light*(1.12-.5*gl_PointCoord.y),(c.a-2.*glow)*smoothstep(.5,.3,r));
        #include <colorspace_fragment>
        }` });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; this.scene.add(pts); this.sandC = C(0xf4b680); this.spiceC = C(SPICE);
  }
  puff(x, y, z, vx, vy, vz, size, life, { grav = 6, grow = 1, spice = false } = {}) {
    const d = this.d, i = d.i = (d.i + 1) % this.DN; d.p.setXYZ(i, x, y, z); d.v.set([vx, vy, vz], i * 3); d.life[i] = d.max[i] = life; d.grav[i] = grav; d.grow[i] = grow; d.base[i] = size; const c = spice ? this.spiceC : this.sandC; d.c.setXYZ(i, c.r, c.g, c.b); d.glow ??= new Uint8Array(this.DN); d.glow[i] = spice ? 1 : 0;
  }
  burst(x, z, n, power, size) { const y = this.world.height(x, z); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random() ** 0.5, u = Math.random(); this.puff(x + Math.cos(a) * 5 * r, y, z + Math.sin(a) * 5 * r, Math.cos(a) * power * (0.3 + r * 0.6), power * (0.5 + u * 1.3), Math.sin(a) * power * (0.3 + r * 0.6), size * (0.4 + Math.random()), 1.2 + Math.random() * 1.6, { grav: 17, grow: 2.2 }); } }
  drawDust(run, dt) {
    const d = this.d, w = run.w, p = run.p, W = this.world, rnd = () => Math.random() - 0.5, wh = W.height(w.x, w.z), gh = W.height(p.x, p.z);
    const shallow = clamp((9 - (wh - w.y)) / 6);
    if (w.state !== 'breach' && w.state !== 'strike' && shallow > 0.2) for (let i = 0; i < (w.state === 'hunt' ? 4 : 1); i++) { const s = rnd() * 9; this.puff(w.x + Math.cos(w.dir) * s, wh + 2 * shallow, w.z - Math.sin(w.dir) * s, Math.cos(w.dir) * s * 0.9 + rnd() * 2, 2 + Math.random() * 4 * shallow, -Math.sin(w.dir) * s * 0.9 + rnd() * 2, 1.6 + Math.random() * 2.4, 1.3 + Math.random(), { grav: 5, grow: 2.4 }); }
    if (w.state === 'strike') for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = Math.random() * 7; this.puff(w.sx + Math.cos(a) * r, W.height(w.sx + Math.cos(a) * r, w.sz + Math.sin(a) * r) + 1, w.sz + Math.sin(a) * r, 0, 3 + Math.random() * 6, 0, 0.5, 0.7, { grav: 15 }); }
    if (w.state === 'breach') for (let i = 0; i < 9; i++) { const q = w.trail[Math.random() * Math.min(50, w.trail.length) | 0], a = Math.random() * 6.28; if (Math.abs(q.y - W.height(q.x, q.z)) < 5) this.puff(q.x + Math.cos(a) * 5, W.height(q.x, q.z) + 1, q.z + Math.sin(a) * 5, Math.cos(a) * 6, 4 + Math.random() * 8, Math.sin(a) * 6, 2.2, 1.5, { grav: 12, grow: 2 }); else this.puff(q.x + Math.cos(a) * 4, q.y - 2, q.z + Math.sin(a) * 4, rnd() * 2, -2, rnd() * 2, 1, 1.2, { grav: 14 }); }
    if (p.drilling) { const fx = p.x + Math.sin(p.face) * 0.75, fz = p.z + Math.cos(p.face) * 0.75; for (let i = 0; i < 1 + p.greed; i++) this.puff(fx, gh + 0.2, fz, rnd() * 5, 3 + Math.random() * 3 * p.greed, rnd() * 5, 0.28 + Math.random() * 0.2, 0.8, { grav: 12, grow: 0.2, spice: Math.random() < 0.75 }); }
    else if (!p.soft && p.speed > 5 && !p.rock && Math.random() < 0.5) this.puff(p.x, gh + 0.15, p.z, rnd() * 1.5, 0.8 + Math.random(), rnd() * 1.5, 0.45, 0.8, { grav: 1.5, grow: 2.5 });
    for (const v of W.veins) if (v.amount > 0 && Math.random() < 0.16) { const a = Math.random() * 6.28, r = Math.random() * v.r, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; this.puff(x, W.height(x, z), z, 0.5, 2.6 + Math.random() * 2.4, 0.3, 0.3 + v.amount / 260, 4.5, { grav: -0.35, grow: 0.4, spice: true }); }
    if (!this.calm && Math.random() < 0.5) { const x = p.x + rnd() * 70, z = p.z + rnd() * 70; this.puff(x, W.height(x, z) + 0.4, z, 9, 0.5, 5, 0.9, 1.6, { grav: 0.4, grow: 2 }); }
    for (let i = 0; i < this.DN; i++) { if (d.life[i] <= 0) { d.a.array[i] = 0; continue; } d.life[i] -= dt; const j = i * 3, t = 1 - d.life[i] / d.max[i]; d.v[j + 1] -= d.grav[i] * dt; const k = 1 - dt * 0.7; d.v[j] *= k; d.v[j + 2] *= k; for (let q = 0; q < 3; q++) d.p.array[j + q] += d.v[j + q] * dt; d.s.array[i] = d.base[i] * (1 + d.grow[i] * t); d.a.array[i] = Math.max(0, Math.min(1, t * 8) * (1 - t) * 0.62) + (d.glow?.[i] ? 2 : 0); }
    d.p.needsUpdate = d.c.needsUpdate = d.s.needsUpdate = d.a.needsUpdate = true;
    this.dustU.light.value.copy(this.hemi.color).multiplyScalar(0.5).lerp(this.sun.color, 0.5).multiplyScalar(this.sky.night.value > 0.5 ? 0.6 : 1);
  }
  makeSteps() { const g = new THREE.CircleGeometry(0.2, 7); g.scale(0.75, 1.35, 1); g.rotateX(-Math.PI / 2); this.steps = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x5a2030, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 160); this.steps.frustumCulled = false; this.stepI = 0; this.stepD = 0; this.scene.add(this.steps); this.clearSteps(); }
  clearSteps() { const m = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 160; i++) this.steps.setMatrixAt(i, m); this.steps.instanceMatrix.needsUpdate = true; }
  drawSteps(p, dt) { this.stepD += p.speed * dt; if (p.rock || p.lift > 0 || this.stepD < (p.soft ? 0.75 : 1.25)) return; this.stepD = 0; const s = this.stepI % 2 ? 0.2 : -0.2, x = p.x + Math.cos(p.face) * s, z = p.z - Math.sin(p.face) * s, W = this.world, n = V(W.height(x - 0.5, z) - W.height(x + 0.5, z), 1, W.height(x, z - 0.5) - W.height(x, z + 0.5)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.face)); this.steps.setMatrixAt(this.stepI++ % 160, new THREE.Matrix4().compose(V(x, W.height(x, z) + 0.05, z), q, V(1, 1, 1))); this.steps.instanceMatrix.needsUpdate = true; }
  makeDecoys() { this.pegs = Array.from({ length: 5 }, () => { const g = new THREE.Group(), L = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), a = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.05, 2.1, 6), L(0x3a2238)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.4, 8), L(0xe2492f)), c = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd36b })); a.position.y = 0.8; b.position.y = 1.5; c.position.y = 2; a.castShadow = b.castShadow = true; g.add(a, b, c); g.ham = b; g.visible = false; this.scene.add(g); return g; }); }

  // ---------- frame ----------
  resize(w, h, shift = 0, up = 0) { this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.cam.aspect = w / h; if (shift || up) this.cam.setViewOffset(w, h, -shift, up, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.size = [w, h, shift, up]; this.dustU.scale.value = h * this.ratio * 0.9; }
  frame(run, dt, ctl) {
    const p = run.p, w = run.w, W = this.world; this.u.uTime.value += dt;
    this.drawWorm(run); this.drawPlayer(run, dt); this.drawSteps(p, dt); this.drawDust(run, dt);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    W.veins.forEach((v, k) => { const f = v.amount / v.full; if (this.crAmount[k] === f) return; this.crAmount[k] = f; this.u.uSpice.value[k].w = 0.25 + 0.75 * f; this.cr.forEach((c, i) => { if (c.k !== k) return; const s = c.s * clamp(f * 1.5 - (i % 16) / 32); q.setFromEuler(new THREE.Euler(c.tilt, c.a, c.tilt)); m.compose(V(c.x, W.height(c.x, c.z) + 0.6 * s, c.z), q, V(s, s, s)); this.crystals.setMatrixAt(i, m); }); this.crystals.instanceMatrix.needsUpdate = true; });
    this.pegs.forEach((g, i) => { const d = run.decoys[i]; g.visible = !!d; if (!d) return; const f = clamp(d.fly / 0.7), x = lerp(d.x, d.fx, f), z = lerp(d.z, d.fz, f); g.position.set(x, W.height(x, z) + Math.sin(f * Math.PI) * 5, z); g.rotation.x = f * 9; g.ham.position.y = 1.2 + 0.6 * clamp(d.beat / 0.55); });
    const fp = this.flag.geometry.attributes.position; for (let i = 0; i < fp.count; i++) { const x = fp.getX(i) + 2.5; fp.setZ(i, Math.sin(x * 1.6 - run.t * 6) * 0.13 * x); } fp.needsUpdate = true;
    this.flyer.rotation.z = Math.sin(run.t * 0.8) * 0.008;

    // Camera
    const gy = W.height(p.x, p.z), wd = Math.hypot(w.x - p.x, w.z - p.z), big = w.state === 'breach' && wd < 90;
    if (ctl.title) {
      const a = 1.0 + Math.sin(this.u.uTime.value * 0.07) * 0.14, x = Math.sin(a) * 27, z = Math.cos(a) * 27; this.camPos.set(x, Math.max(W.height(x, z) + 2, W.home.base + 8.5), z); this.look.set(1, W.home.base + 6.5, -4);
    } else {
      const c = Math.cos(ctl.pitch), close = big && wd < 50, back = run.state === 'dead' ? 34 : close ? 25 : big ? 16 : 11.5, sx = Math.sin(ctl.yaw), cz = Math.cos(ctl.yaw), want = V(p.x - sx * back * c, gy + 2.2 + back * Math.sin(ctl.pitch), p.z - cz * back * c);
      want.y = Math.max(want.y, W.height(want.x, want.z) + 1.3); const k = this.snap ? 1 : 1 - Math.exp(-dt * (big ? 5 : 9)), tgt = V(p.x + sx * 4, gy + 2.6 + p.lift * 0.3, p.z + cz * 4); this.snap = false;
      if (big || run.state === 'dead') tgt.lerp(V(w.x, Math.max(gy, Math.min(gy + 13, w.y + 2)), w.z), run.state === 'dead' ? 0.6 : close ? 0.4 : 0.12);
      this.camPos.lerp(want, k); this.look.lerp(tgt, 1 - Math.exp(-dt * (big ? 5 : 14)));
    }
    this.shake = Math.max(this.shake - dt * 1.4, w.state === 'strike' && wd < 60 ? 0.35 : w.state === 'hunt' ? 0.2 * clamp(1 - wd / 55) : 0);
    const s = this.calm || ctl.title ? 0 : this.shake * this.shake * 1.1, tt = this.u.uTime.value * 34; this.cam.position.copy(this.camPos).add(V(Math.sin(tt) * s, Math.sin(tt * 1.3 + 1) * s, Math.sin(tt * 0.9 + 2) * s)); this.cam.lookAt(this.look);
    const fov = (big ? 70 : 60 + clamp(p.speed / 18) * 4) + (this.cam.aspect < 0.8 ? 12 : 0); if (Math.abs(fov - this.fov) > 0.05) { this.fov += (fov - this.fov) * Math.min(1, dt * 4); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    this.dome.position.copy(this.cam.position); this.setTime(ctl.title ? 0.44 : run.dusk, V(p.x, gy, p.z)); this.r.render(this.scene, this.cam);
  }
  // Slow machines get fewer pixels, then no shadows, rather than a choppy chase.
  pace(ms) { this.slow = this.slow * 0.97 + (ms > 26 ? 1 : 0) * 0.03; if (this.slow > 0.6) { this.slow = 0; if (this.ratio > 0.8) { this.ratio = Math.max(0.75, this.ratio * 0.78); this.resize(...this.size); } else if (this.sun.castShadow) this.sun.castShadow = false; } }
}
function boulder(seed) { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.17 * Math.sin(x * 4.1 + seed) * Math.sin(z * 3.7 + seed * 2) + 0.1 * Math.sin(y * 9 + seed + x * 2), s = 1 + 0.08 * Math.sign(Math.sin(y * 11 + seed)); p.setXYZ(i, x * n * s, Math.sign(y) * Math.abs(y) ** 0.75 * (1 + 0.1 * Math.sin(x * 5)), z * n * s); } g.computeVertexNormals(); return g; }
