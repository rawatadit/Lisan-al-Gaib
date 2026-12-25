// Draws a flight: course terrain, craft, gunfire, the storm wall, and the camera for play and cut scenes.
import * as THREE from 'three';
import { U, AIR, NOISE, V, clamp, lerp, smooth, wire, std, surface, noise3 } from './gl.js';
import { LIFT, SAND, FP } from './land.js';
import { CUT, WIDE, Z0, NX, NZ, ZONES } from './course.js';
import { F } from './config.js';
import { Raider, rocket } from './craft.js';
import { Flyer } from './flyer.js';
import { RaceView } from './raceview.js';
const rnd = () => Math.random() - 0.5, DAY = 0.5, STEP = 50;

export class FlightView {
  constructor(view) {
    this.v = view; const g = this.group = new THREE.Group(); g.visible = false; view.scene.add(g); this.ground = new THREE.Group(); g.add(this.ground); this.chunks = [];
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; this.white = white;
    const flat = { value: V(0, 0, 0) }; this.mat = wire(std(0xffffff, 0.97), { sun: 'vSun', uniforms: { ...view.land.u, uSpice: { value: [new THREE.Vector4(0, -99999, 1, 0)] }, uPatch: flat }, fpars: FP(1) + 'varying float vSun;', surf: SAND(1).replace('texture2D(tRock,vWp.xz*.13).b', 'tri(tRock,vWp,wn,.13).w'), vpars: `attribute float rock,sun; varying float vRock,vChurn,vSun; ${LIFT}`,
      normal: 'vec2 L=vec2(0.),dl=vec2(0.); if(distance(position.xz,uStrike.xy)<110.){ L=lift(position.xz)*(1.-rock); vec2 e=vec2(1.2,0.); dl=(vec2(lift(position.xz+e.xy).x,lift(position.xz+e.yx).x)-lift(position.xz).x)/1.2*(1.-rock); } vec3 objectNormal=normalize(normal+vec3(-dl.x,0.,-dl.y));', vertex: 'vec3 transformed=position; transformed.y+=L.x; vRock=rock; vChurn=L.y; vSun=sun;' });
    this.ship = new Flyer(); g.add(this.ship.group); this.raiders = Array.from({ length: 6 }, () => { const r = new Raider(); r.group.visible = false; g.add(r.group); return r; });
    const spark = new THREE.PointLight(0xffa050, 0, 120, 1.6); this.spark = spark; g.add(spark);
    this.shots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 13), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 1.5, 0.4) }), 90); this.shots.frustumCulled = false; g.add(this.shots);
    const ringMat = () => new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { lock: { value: 0 }, k: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 v; uniform float lock,k,uTime; void main(){ float r=length(v),a=atan(v.y,v.x),w=fwidth(r)*1.2; float ring=smoothstep(.035+w,.018,abs(r-1.)); float dash=mix(smoothstep(.1,.25,abs(fract(a*1.2732+uTime*.35)-.5)),1.,lock); float close=smoothstep(.016+w,.006,abs(r-mix(1.75,1.,k)))*(1.-lock); float fill=(1.-smoothstep(.95,1.,r))*mix(.0,.07+.04*sin(uTime*40.),lock); float tick=(1.-lock)*step(.995,abs(cos(a*2.)))*step(1.,r)*step(r,1.22); float o=max(max(ring*dash,close*.75),max(fill,tick)); if(o<.01) discard; gl_FragColor=vec4(mix(vec3(2.6,1.1,.3),vec3(5.,.35,.1),lock),o); }` });
    this.rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), ringMat()); m.renderOrder = 9; m.visible = false; g.add(m); return m; });
    const mg = new THREE.IcosahedronGeometry(1, 1), mp = mg.attributes.position; for (let i = 0; i < mp.count; i++) { const q = V(mp.getX(i), mp.getY(i), mp.getZ(i)), s = (Math.abs(q.x) > 0.84 || Math.abs(q.y) > 0.84 || Math.abs(q.z) > 0.84) ? 1.55 : 0.95; mp.setXYZ(i, q.x * s, q.y * s, q.z * s); } mg.computeVertexNormals();
    this.mines = Array.from({ length: 8 }, () => { const o = new THREE.Group(), a = new THREE.Mesh(mg, std(0x1a1416, 0.35, 0.8)), b = new THREE.Mesh(new THREE.SphereGeometry(1.12, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.6, 0.15), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); a.scale.setScalar(1.15); a.castShadow = true; o.add(a, b); o.glow = b; o.visible = false; g.add(o); return o; });
    const rk = rocket(); this.rockets = Array.from({ length: 7 }, () => { const o = rk.clone(); o.visible = false; g.add(o); return o; });
    this.makeStorm(g); this.camPos = V(0, 0, 0); this.look = V(0, 0, 0); this.shake = 0; this.flash = 0; this.bolt = 0; this.bank = 0; this.dust = view.dust;
  }
  makeStorm(g) {
    const geo = surface(60, 16, (u, v) => { const a = (u - 0.5) * 2.3; return [Math.sin(a) * 1500, v * 470 - 30, (1 - Math.cos(a)) * -700 - v * v * 60]; });
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, near: { value: 0 }, bolt: { value: 0 } }, vertexShader: 'varying vec2 v; varying vec3 p; void main(){ v=uv; vec4 w=modelMatrix*vec4(position,1.); p=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec2 v; varying vec3 p; uniform float near,bolt; ${AIR}${NOISE} float bil(vec2 q){ return fbm(q)+.55*abs(fbm(q*2.3+4.)-.5); }
      void main(){ vec2 q=vec2(v.x*13.,v.y*3.4); q.x+=uTime*.045; q.y-=uTime*.02; float w=fbm(q*.7+uTime*.02); q+=w*.9; float d=bil(q),dx=bil(q+vec2(.12,0.))-d,dy=bil(q+vec2(0.,.12))-d; float top=.74+.3*fbm(vec2(v.x*9.+uTime*.02,2.))-.08; float a=smoothstep(top,top-.22,v.y+(d-.5)*.35); a*=smoothstep(0.,.1,v.x)*smoothstep(1.,.9,v.x);
        float lit=clamp(.5+(-dx)*3.4+dy*2.6,0.,1.4); vec3 c=mix(vec3(.13,.062,.035),vec3(.66,.38,.2),d*.75+.15)*(uAmb*.9+uSun*lit*.42); c*=mix(.42,1.05,smoothstep(0.,.75,v.y)); float fl=bolt*exp(-pow(distance(v*vec2(6.,1.),vec2(2.2+2.*fract(floor(uTime*.5)*.37),.35)),2.)*2.2); c+=vec3(1.,.8,.6)*fl*1.6*(d+.2);
        c=mix(c,haze(normalize(p-cameraPosition)),mix(.42,.1,near)); gl_FragColor=vec4(c,a); }` });
    this.storm = new THREE.Mesh(geo, m); this.storm.frustumCulled = false; this.storm.renderOrder = -0.5; g.add(this.storm);
  }

  // ---------- terrain, a slice per frame ----------
  load(course) {
    if (this.course === course) return; this.course = course; this.Z = course.Z || ZONES; this.day = course.plan?.day ?? DAY; this.done = false; this.queue = null; for (const c of this.ground.children) c.geometry?.dispose(); this.ground.clear(); this.chunks = [];
  }
  // Races build their extra objects the first time one is flown.
  racing() { this.race ||= new RaceView(this.group, this.dust); }
  bolt3(x, y, z) { this.race?.strike(x, y, z, this.v.cam); this.flash = 0.8; this.spark.position.set(x, y + 6, z); this.bolt = 1; }
  work(ms) { // returns 0..1
    if (this.done) return 1; const end = performance.now() + ms, c = this.course;
    while (performance.now() < end) {
      if (!c.ready) { c.build(12); continue; }
      if (!this.queue) { this.queue = []; const el = lerp(0.36, -0.07, this.day / 1.02); this.sunDir = V(0.97, 0, 0.24).normalize().multiplyScalar(Math.cos(el)); this.sunDir.y = Math.sin(el); for (let j = 0; j < NZ - 1; j += STEP) for (let i = 0; i < NX - 1; i += STEP) this.queue.push([i, j]); for (let z = Z0; z < 7200; z += 832) this.queue.push([-1, z], [1, z]); this.total = this.queue.length; this.scenery(); }
      const q = this.queue.shift(); if (!q) { this.done = true; return 1; } if (Math.abs(q[0]) === 1 && this.queue.length < 24) this.side(...q); else this.chunk(...q);
    }
    return !c.ready ? 0.3 : 0.3 + 0.7 * (1 - this.queue.length / this.total);
  }
  mesh(p, n, r, s, ix, z) { const q = new THREE.BufferGeometry(), A = (k, a, w) => q.setAttribute(k, new THREE.BufferAttribute(a, w)); A('position', p, 3); A('normal', n, 3); A('rock', r, 1); A('sun', s, 1); q.setIndex(ix); q.computeBoundingSphere(); q.boundingSphere.radius += 6; const m = new THREE.Mesh(q, this.mat); m.receiveShadow = true; m.zc = z; this.ground.add(m); this.chunks.push(m); return m; }
  chunk(i0, j0) {
    const H = this.course.H, M = this.course.M, a = Math.min(STEP, NX - 1 - i0) + 1, b = Math.min(STEP, NZ - 1 - j0) + 1, p = new Float32Array(a * b * 3), n = new Float32Array(a * b * 3), r = new Float32Array(a * b), s = new Float32Array(a * b), ix = [], D = this.sunDir, fl = Math.hypot(D.x, D.z), kx = D.x / fl, kz = D.z / fl, k = D.y / fl;
    const h = (i, j) => H[Math.min(NZ - 1, Math.max(0, j)) * NX + Math.min(NX - 1, Math.max(0, i))];
    for (let v = 0; v < b; v++) for (let u = 0; u < a; u++) {
      const i = i0 + u, j = j0 + v, o = v * a + u, y = h(i, j), nx = h(i - 1, j) - h(i + 1, j), nz = h(i, j - 1) - h(i, j + 1), ny = 2 * CUT, l = Math.hypot(nx, ny, nz); p.set([i * CUT - WIDE, y, Z0 + j * CUT], o * 3); n.set([nx / l, ny / l, nz / l], o * 3); r[o] = M[j * NX + i];
      let c = 1; for (let t = 1.2; t < 62; t += 0.7 + t * 0.09) { const g = y + 0.6 + t * CUT * k - h(Math.round(i + kx * t), Math.round(j + kz * t)); c = Math.min(c, 0.5 + g / (t * CUT * 0.07 + 0.8)); if (c < 0 || t * CUT * k > 90) break; } c = clamp(c); s[o] = c * c * (3 - 2 * c);
      if (u < a - 1 && v < b - 1) ix.push(o, o + a, o + 1, o + a, o + a + 1, o + 1);
    }
    this.mesh(p, n, r, s, ix, Z0 + (j0 + b / 2) * CUT);
  }
  side(s, z0) { // coarse land out to the haze
    const c = this.course, a = 34, b = 33, p = new Float32Array(a * b * 3), r = new Float32Array(a * b), sun = new Float32Array(a * b).fill(1), ix = []; for (let v = 0; v < b; v++) for (let u = 0; u < a; u++) { const x = s * (WIDE - 6 + (u * 14 + u * u * 0.75)), z = z0 + v * 26, [h, m] = c.raw(x, z), o = v * a + u; p.set([x, h - (u ? 0 : 2.5), z], o * 3); r[o] = m; if (u < a - 1 && v < b - 1) s > 0 ? ix.push(o, o + a, o + 1, o + a, o + a + 1, o + 1) : ix.push(o, o + 1, o + a, o + 1, o + a + 1, o + a); }
    this.mesh(p, new Float32Array(a * b * 3), r, sun, ix, z0 + 416).geometry.computeVertexNormals();
  }
  scenery() {
    const c = this.course, L = this.v.land, g = this.ground, q = new THREE.Quaternion(), rock = L.rockMat.clone(); rock.onBeforeCompile = L.rockMat.onBeforeCompile; rock.customProgramCacheKey = L.rockMat.customProgramCacheKey;
    [0, 1, 2, 3].forEach(k => { const l = c.pillars.filter((_, i) => i % 4 === k); if (!l.length) return; const m = new THREE.InstancedMesh(L.rockShape(k + 1), rock, l.length); l.forEach((s, i) => { m.setMatrixAt(i, new THREE.Matrix4().compose(V(s.x, c.height(s.x, s.z) + s.h * 0.3, s.z), q.setFromEuler(new THREE.Euler(0, s.rot, 0)), V(s.r * 1.15, s.h * 0.72, s.r * 1.15))); m.setColorAt(i, new THREE.Color().setScalar(0.9 + 0.25 * Math.abs(Math.sin(i * 7 + k)))); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); });
    c.arches.forEach((a, n) => { const o = new THREE.Mesh(surface(90, 34, (u, v) => { const t = lerp(-0.32, Math.PI + 0.32, u), b = -v * 6.28318, top = Math.sin(clamp(t, 0, Math.PI)), w = a.tube * (1.15 + 0.9 * (1 - top) ** 2) * (1 + 0.55 * (noise3(u * 9 + n * 7, Math.cos(b) * 1.6, Math.sin(b) * 1.6) - 0.5) + 0.22 * (noise3(u * 26, Math.cos(b) * 4, Math.sin(b) * 4 + n) - 0.5) + 0.07 * Math.sin((Math.sin(t) * 24 + Math.cos(b) * 3) * 1.4)), R = a.r + a.tube + (w - a.tube) * 0.8 + Math.cos(b) * w; return [Math.cos(t) * R, Math.sin(t) * R * 1.02, Math.sin(b) * w * 1.25]; }), rock); o.position.set(a.x, a.y + 2, a.z); o.rotation.y = a.rot; o.castShadow = o.receiveShadow = true; g.add(o); });
    const cry = this.cry = new THREE.InstancedMesh(L.cry.geometry, L.cry.material, c.blooms.length * 5); cry.frustumCulled = false; g.add(cry);
    const halo = this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: 'varying vec2 v; varying float d; void main(){ v=uv*2.-1.; vec4 c=viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); d=-c.z; c.xy+=position.xy*length(instanceMatrix[0].xyz); gl_Position=projectionMatrix*c; }', fragmentShader: 'varying vec2 v; varying float d; uniform float uTime; void main(){ float r=length(v); float a=exp(-r*r*5.)*.16+smoothstep(.05,.0,abs(r-.82-.03*sin(uTime*4.)))*.5; gl_FragColor=vec4(vec3(.05,1.1,.95)*a*smoothstep(1.,.9,r)*smoothstep(900.,300.,d),1.); }' }), c.blooms.length); halo.frustumCulled = false; g.add(halo);
  }

  // ---------- switching between camp and course ----------
  enter() {
    const v = this.v; this.group.visible = true; v.group.visible = v.land.near.visible = v.land.steps.visible = v.player.man.visible = v.player.scarfMesh.visible = false; U.uShade.value = this.white; for (const c of v.land.u.uCrater.value) c.z = 0; v.pegs.forEach(p => p.visible = false); v.dust.life.fill(0); this.snap = true; this.t = 0; this.cine = null; this.shake = this.flash = 0; this.dead = 0;
  }
  leave() { const v = this.v; this.group.visible = false; v.group.visible = v.land.near.visible = v.land.steps.visible = true; U.uShade.value = v.land.shade.texture; U.uMist.value = 0.0037; v.dust.life.fill(0); v.land.clearSteps(); v.snap = true; v.shake = 0; v.cam.up.set(0, 1, 0); v.pegs.forEach(p => p.visible = false); }
  warm() { let done; try { this.group.visible = true; this.v.group.visible = false; done = this.v.r.compileAsync(this.group, this.v.cam, this.v.scene); done.catch(() => {}); } catch {} this.group.visible = false; this.v.group.visible = true; return done; }

  boom(x, y, z, big) { const d = this.dust, n = big ? 1 : 0.5, R = Math.random; this.flash = 1; this.spark.position.set(x, y + 2, z); for (let i = 0; i < 26 * n; i++) d.add(x + rnd() * 3, y + rnd() * 3, z + rnd() * 3, rnd() * 26, rnd() * 20 + 5, rnd() * 26, 3 + R() * 3, 0.5 + R() * 0.6, { grav: -3, grow: 1.6, op: 0.95, kind: 4, drag: 3 }); for (let i = 0; i < 24 * n; i++) d.add(x + rnd() * 4, y + rnd() * 4, z + rnd() * 4, rnd() * 16, 4 + R() * 12, rnd() * 16, 3.5 + R() * 4, 2 + R() * 2, { grav: -2, grow: 2.2, op: 0.7, kind: 3, drag: 1.6 }); for (let i = 0; i < 46 * n; i++) d.add(x, y, z, rnd() * 50, rnd() * 34 + 14, rnd() * 50, 0.3 + R() * 0.4, 1.4, { grav: 22, grow: 0, op: 1, kind: 4, drag: 0.4 }); }

  // ---------- one frame ----------
  frame(f, dt, opt = {}) {
    const v = this.v, p = f.p, w = f.w, c = this.course, d = this.dust, R = Math.random; U.uTime.value += dt; this.t += dt; const t = U.uTime.value, storm = Math.max(smooth(this.Z.storm - 500, this.Z.end + 40, p.z), (c.plan?.murk || 0) * smooth(300, 1500, p.z));
    v.sky.set(this.day + 0.14 * smooth(this.Z.canyon, this.Z.end, p.z), V(p.x, c.height(p.x, p.z) + 6, p.z)); U.uMist.value = 0.0021 + 0.0085 * storm ** 2; if (storm > 0) { U.uLow.value.lerp(new THREE.Color(0.4, 0.215, 0.11), storm * 0.8); U.uTop.value.lerp(new THREE.Color(0.2, 0.115, 0.07), storm * 0.85); }
    if (storm > 0.25 && R() < dt * 0.55) this.bolt = 1; this.bolt = Math.max(0, this.bolt - dt * 4) * (R() < 0.12 ? 0.4 : 1);

    // Our craft
    const roll = p.roll > 0 ? (1 - p.roll / F.rollTime) : 0, S = this.ship, hurt = f.state === 'down'; S.group.visible = !(hurt && f.crashed); S.group.position.set(p.x, p.y + Math.sin(t * 2.1) * 0.12, p.z); this.flare = (this.flare || 0) + ((p.brake > 0 ? 1 : 0) - (this.flare || 0)) * (1 - Math.exp(-dt * 7)); S.group.rotation.set(-p.pitch * 0.9 + (p.boosting ? 0.1 : 0) - this.flare * 0.75, p.h, 0, 'YXZ'); S.body.rotation.z = p.bank + rnd() * 0.012 + (roll ? p.rollDir * smooth(0, 1, roll) * 6.283 : 0);
    S.frame(dt, { beat: hurt ? 2 : 10 + p.pitch * 8 + this.flare * 6, tuck: p.boosting || p.roll > 0 ? 1 : 0, legs: 1, heat: hurt ? 0.1 : p.boosting ? 1 : 0.4, bank: p.bank, load: p.cargo / p.cargo0 });
    const fx = Math.sin(p.h), fz = Math.cos(p.h), g = c.height(p.x, p.z);
    if (p.alt < 15 && c.rock(p.x, p.z) < 0.3 && f.state !== 'down') for (let i = 0; i < 2; i++) { const o = (i ? 1 : -1) * (2 + R() * 5); d.add(p.x - fx * 5 + fz * o, g + 0.5, p.z - fz * 5 - fx * o, fz * o * 1.6 + p.vx * 0.25, 2 + R() * 3, -fx * o * 1.6 + p.vz * 0.25, 2 + R() * 2, 1.8, { grav: 1, grow: 2.6, op: 0.34 * (1 - p.alt / 17), drag: 1.4 }); }
    const hp = p.hull / p.max; if (hp < 0.55 && R() < (hurt ? 1 : 0.7 - hp)) d.add(p.x - fx * 3, p.y + 0.8, p.z - fz * 3, p.vx * 0.6 + rnd() * 2, 1.5, p.vz * 0.6 + rnd() * 2, 1.1 + (hurt ? 1.5 : 0), 1.3, { grav: -1.5, grow: 2.2, op: 0.6, kind: 3, drag: 1.2 }); if (hurt && !f.crashed && R() < 0.8) d.add(p.x, p.y, p.z, p.vx * 0.7, 1, p.vz * 0.7, 2, 0.5, { grav: -2, grow: 1.2, op: 0.9, kind: 4 });
    if ((this.leak = Math.max(0, (this.leak || 0) - dt)) > 0) for (let i = 0; i < 3; i++) d.add(p.x - fx + rnd(), p.y - 1.4, p.z - fz + rnd(), p.vx * 0.5 + rnd() * 4, rnd() * 3, p.vz * 0.5 + rnd() * 4, 0.22, 1, { grav: 7, grow: 0, op: 1, kind: 2, drag: 0.4 });
    if (!v.calm) for (let i = 0; i < (p.boosting ? 4 : 1) + storm * 5; i++) d.add(p.x + rnd() * 60, p.y + rnd() * 34, p.z + 40 + R() * 90, storm * 16, -1, storm * -20, 0.07 + storm * 0.05, 1.6, { grav: 0, grow: 0, op: 0.7, kind: 1, drag: 0 }); if (storm > 0.15 && !v.calm && R() < storm) d.add(p.x + rnd() * 120, p.y + rnd() * 40, p.z + 90 + R() * 80, 14, 0, -26, 16, 2.4, { grav: 0, grow: 0.6, op: 0.16 * storm, drag: 0 });

    // Raiders
    this.raiders.forEach((o, i) => { const r = f.raiders[i]; o.group.visible = !!r; if (!r) return; o.group.position.set(r.x, r.y, r.z); o.group.rotation.set(-r.pitch, r.h, 0, 'YXZ'); o.body.rotation.z = r.bank; o.group.scale.setScalar(r.ace ? 1.5 : 1); const fire = !!r.ring?.locked && r.ring.t < 0.8; o.frame(dt, fire || (opt.fire && i === 0), Math.sin(t * 60) > 0 ? 1 : -1); if (r.state === 'down' && r.how !== 'dive') { d.add(r.x, r.y, r.z, r.vx * 0.5, 1, r.vz * 0.5, 2, 1.6, { grav: -1, grow: 2, op: 0.7, kind: 3 }); d.add(r.x, r.y, r.z, r.vx * 0.7, 1, r.vz * 0.7, 1.8, 0.4, { grav: 0, grow: 1, op: 0.9, kind: 4 }); } });
    const rs = f.raiders.filter(r => r.ring), cam = v.cam; this.rings.forEach((m, i) => { const r = rs[i]; m.visible = !!r; if (!r) return; const q = r.ring; m.position.set(q.x, q.y, p.z + 1); m.quaternion.copy(cam.quaternion); m.scale.setScalar(F.spread + F.hitRadius * 0.85); m.material.uniforms.lock.value = q.locked ? 1 : 0; m.material.uniforms.k.value = clamp(q.t / q.aim); });
    const mx = new THREE.Matrix4(), a = V(0, 0, 0), b = V(0, 0, 0), up = V(0, 1, 0), n0 = Math.min(90, f.rounds.length); for (let i = 0; i < n0; i++) { const s = f.rounds[i], u = s.t / F.flight; a.set(p.x + s.ox + 1.7 * s.side, p.y + s.oy - 0.5, p.z + s.oz); b.set(s.tx, s.ty, p.z); const e = b.clone().sub(a); a.addScaledVector(e, u); mx.lookAt(e, V(0, 0, 0), up); mx.setPosition(a); this.shots.setMatrixAt(i, mx); } this.shots.count = n0; this.shots.instanceMatrix.needsUpdate = true;
    this.rockets.forEach((o, i) => { const m = f.missiles[i]; o.visible = !!m; if (!m) return; o.position.set(m.x, m.y, m.z); o.lookAt(m.x + m.vx, m.y + m.vy, m.z + m.vz); o.scale.setScalar(m.own ? 1.15 : 1.5); const l = Math.hypot(m.vx, m.vy, m.vz) || 1; for (let j = 0; j < 4; j++) { const b = 1.6 + j * l * dt / 4; d.add(m.x - m.vx / l * b, m.y - m.vy / l * b, m.z - m.vz / l * b, rnd(), rnd() + 0.4, rnd(), 0.7, m.own ? 1.2 : 1.7, { grav: -0.2, grow: 2.2, op: 0.5, kind: m.own ? 0 : 3, drag: 1 }); } d.add(m.x, m.y, m.z, m.vx * 0.8, m.vy * 0.8, m.vz * 0.8, 0.8, 0.16, { grav: 0, grow: 0.5, op: 1, kind: 4, drag: 0 }); });
    for (const s of f.flares) { d.add(s.x, s.y, s.z, s.vx * 0.9, s.vy * 0.9, s.vz * 0.9, 1.5 * (1 - s.t / 3.4), 0.14, { grav: 0, grow: 0, op: 1, kind: 4, drag: 0 }); if (R() < 0.6) d.add(s.x, s.y, s.z, rnd() * 2, 1, rnd() * 2, 0.9, 1.6, { grav: -0.3, grow: 2, op: 0.4, drag: 1 }); }
    if (p.diving && !v.calm) for (const s of [1, -1]) d.add(p.x + Math.cos(p.h) * s * 5 - p.vx * 0.05, p.y - p.vy * 0.05 + 1, p.z - Math.sin(p.h) * s * 5 - p.vz * 0.05, 0, 0, 0, 0.35, 0.6, { grav: 0, grow: 1.5, op: 0.45, drag: 0 });
    this.mines.forEach((o, i) => { const m = f.mines[i]; o.visible = !!m; if (m) { o.position.set(m.x, m.y + Math.sin(t * 3 + i) * 0.4, m.z); o.rotation.y = t + i; o.glow.scale.setScalar(1.35 + 0.35 * Math.sin(t * 14 + i)); } });
    f.blooms.forEach((s, i) => { const near = !s.got && s.z > p.z - 60 && s.z < p.z + 1000; for (let k = 0; k < 5; k++) { const q = near ? (k ? 0.75 : 1.5) : 0, A = t * 0.9 + k * 1.571 + i; mx.compose(V(s.x + (k ? Math.cos(A) * 1.8 : 0), s.y - q * 0.6 + Math.sin(t * 1.4 + k) * 0.4, s.z + (k ? Math.sin(A) * 1.8 : 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(k ? 0.4 : 0, A, k ? 0.5 : 0.12)), V(q * 1.3, q * 1.3, q * 1.3)); this.cry.setMatrixAt(i * 5 + k, mx); } const h = near ? 13 : 0; mx.makeScale(h, h, h); mx.setPosition(s.x, s.y, s.z); this.halo.setMatrixAt(i, mx); if (near && s.z < p.z + 260 && R() < 0.25) d.add(s.x + rnd() * 9, s.y + rnd() * 9, s.z + rnd() * 3, 0, 2, 0, 0.16, 1.2, { grav: -1, grow: 0, op: 1, kind: 2 }); }); this.cry.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;
    v.pegs.forEach((o, i) => { const k = f.knockers[i]; o.visible = !!k; if (k) { o.position.set(k.x, k.y, k.z); o.rotation.x = k.t * 5 * (k.y > c.height(k.x, k.z) + 1 ? 1 : 0); o.ham.position.y = 1 + 0.5 * Math.abs(Math.sin(k.t * 9)); } });

    // Worm and dust borrow the ground game's code
    const as = { w, t: f.t, state: 'play', p: { x: p.x, z: p.z, rock: true, soft: true, speed: 0, drilling: false } }; v.worm.frame(as, c, v.land); d.frame(as, c, dt, (x, z) => v.land.lift(x, z), false); for (const k of v.land.u.uCrater.value) if (k.z > 0) k.z = Math.min(1, k.z + dt * 1.6);
    this.race?.frame(f, dt, t);
    this.flash = Math.max(0, this.flash - dt * 3.5); this.spark.intensity = this.flash * 9000;

    this.camera(f, dt, opt); const q = cam.position; for (const m of this.chunks) m.visible = m.zc > q.z - 1100 && m.zc < q.z + 1250; v.sky.dome.position.copy(q);
    const real = this.Z.end + 160 - q.z, D = clamp(Math.abs(real), 60, 1050); this.storm.visible = real > -100; this.storm.position.set(q.x * 0.9, 0, q.z + D); this.storm.scale.setScalar(clamp(D / Math.max(real, 1) * 1.25, 0.36, 1)); const su = this.storm.material.uniforms; su.near.value = clamp(1 - real / 2200); su.bolt.value = this.bolt;
    if (v.mute) return; v.post.render(v.scene, cam, U.uSunDir.value, v.sky.exposure * (1 + this.bolt * 0.25 * storm + (opt.white || 0) * 3), U.uNight.value, t);
  }
  camera(f, dt, opt) {
    const v = this.v, p = f.p, c = this.course, cam = v.cam, clear = (q, m = 1.6) => { q.y = Math.max(q.y, c.height(q.x, q.z) + m); return q; }; let fov = 62, tilt = 0;
    const orbit = (ang, r, h, look, up) => { const s = Math.sin(p.h * 0.75 + ang), k = Math.cos(p.h * 0.75 + ang); return [V(p.x - s * r, p.y + h - p.pitch * r * 0.35, p.z - k * r), V(p.x + s * look, p.y + up + p.pitch * look * 0.55, p.z + k * look)]; };
    if (opt.shot) { const s = opt.shot(orbit); this.camPos.copy(clear(s.pos, 1.2)); this.look.copy(s.look); fov = s.fov || 50; tilt = s.tilt || 0; this.snap = true; this.fov = fov; }
    else if (f.state === 'down') { this.dead += dt; const [a] = orbit(0.9 + this.dead * 0.25, 24, 9, 0, 0); this.camPos.lerp(clear(a), 1 - Math.exp(-dt * 2)); this.look.lerp(V(p.x, p.y, p.z), 1 - Math.exp(-dt * 8)); }
    else if (f.state === 'home') { this.look.lerp(V(p.x, p.y + 2, p.z), 1 - Math.exp(-dt * 6)); this.camPos.z += 16 * dt; this.camPos.y += 3 * dt; clear(this.camPos); }
    else {
      const back = opt.back, [a, l] = orbit(back ? Math.PI : 0, (p.boosting ? 14.5 : 16.5) * (cam.aspect < 0.8 ? 1.35 : 1), back ? 3.5 : 5.2, back ? 30 : 26, back ? 0 : 2.4), k = this.snap || back !== this.wasBack ? 1 : 1 - Math.exp(-dt * (cam.aspect < 0.8 ? 16 : 9)); this.wasBack = back; this.snap = false;
      const steep = clamp((Math.abs(p.pitch) - 0.3) * 3) * p.vy * dt; if (k < 1) { this.camPos.y += steep; this.look.y += steep; } this.camPos.x = lerp(this.camPos.x, a.x, k); this.camPos.y = lerp(this.camPos.y, a.y, k * 0.8 + 0.2 * (k === 1)); this.camPos.z = a.z; clear(this.camPos, 2.2); this.look.x = lerp(this.look.x, l.x, k); this.look.y = lerp(this.look.y, l.y, k); this.look.z = l.z; fov = p.diving ? 92 : p.brake > 0 ? 58 : p.boosting ? 80 : 64; tilt = -p.bank * 0.16;
    }
    this.shake = Math.max(0, this.shake - dt * 1.7); const w = f.w, near = w.state === 'breach' || w.state === 'strike' ? 0.45 * clamp(1 - Math.hypot(w.x - p.x, w.z - p.z) / 160) : 0, s = v.calm ? 0 : Math.max(this.shake, near, p.diving ? 0.42 : p.boosting ? 0.2 : 0) ** 2 * 1.3, tt = this.t * 36; cam.position.copy(this.camPos).add(V(Math.sin(tt) * s, Math.sin(tt * 1.3 + 1) * s, 0)); this.bank += (tilt - this.bank) * Math.min(1, dt * 6); cam.up.set(Math.sin(this.bank), Math.cos(this.bank), 0); cam.lookAt(this.look);
    if (cam.aspect < 0.8) fov += 12; this.fov += (fov - this.fov || 0) * Math.min(1, dt * 4); if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
}
