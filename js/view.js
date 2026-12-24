// Draws a Run with three.js. Reads the simulation, never changes it.
import * as THREE from 'three';
import { U, V, clamp, lerp, loadTextures } from './gl.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { Land } from './land.js';
import { Worm } from './worm.js';
import { Dust } from './dust.js';
import { loadStone } from './stone.js';
import { loadCamp, furnish } from './camp.js';
import { Player, Camp, pegs } from './props.js';
import { ClanLand } from './clan.js';
import { Flyer, loadFlyer } from './flyer.js';

export class View {
  constructor(canvas, calm) {
    this.calm = calm; const low = this.low = matchMedia('(pointer:coarse)').matches;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping;
    this.ratio = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.5); this.slow = 0; loadTextures(low ? 4 : 8); this.ready = loadFlyer(low); this.craft = new Flyer(true);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, 0.3, 1600);
    this.sky = new Sky(this.scene, r, low); this.sun = this.sky.sun; this.post = new Post(r, low); this.land = new Land(this, low); this.player = new Player(this.scene, low); this.worm = new Worm(this.scene, low); this.dust = new Dust(this.scene, low, calm); this.pegs = pegs(this.scene); this.ready = Promise.all([this.ready, this.worm.ready, this.player.ready, loadStone(low), loadCamp(low).then(() => { if (this.camp instanceof Camp) furnish(this.camp, this.world, this.group); })]);
    this.shake = 0; this.camPos = V(0, 20, 30); this.look = V(0, 2, 0); this.world = null; this.fov = 60;
  }
  setWorld(W) {
    if (this.group) { this.group.remove(this.craft.group); this.scene.remove(this.group); this.group.traverse(o => { o.geometry?.dispose(); }); }
    this.world = W; const g = this.group = new THREE.Group(); this.scene.add(g); this.land.build(W, g); this.camp = W.plan ? new ClanLand(W, g) : new Camp(W, g, this.craft);
  }
  clearSteps() { this.land.clearSteps(); }
  burst(x, z, k = 1) { this.dust.burst(this.world, x, z, k); this.land.crater(x, z); }
  // Sand thrown by feet: a small kick at push-off, a low ring on landing.
  thud(x, z, face, k, land) { const y = this.world.height(x, z) + 0.1, R = Math.random, s = Math.sin(face), c = Math.cos(face); this.dip = land ? 0.42 * k : -0.08; for (let i = 0; i < (land ? 16 : 7); i++) { const a = R() * 6.28, v = (land ? 2.6 : 1.2) * k; this.dust.add(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, Math.cos(a) * v + (land ? s * 2 : -s * 2.5), 0.5 + R() * 0.7, Math.sin(a) * v + (land ? c * 2 : -c * 2.5), 0.7, 1 + R() * 0.7, { grav: 0.3, grow: 2, op: 0.26 * k, drag: 2 }); } for (let i = 0; i < (land ? 46 : 26); i++) { const a = R() * 6.28, v = (1 + 3 * R()) * k; this.dust.add(x, y, z, Math.cos(a) * v + (land ? s * 2.5 : -s * 3.5), 1 + R() * 3.2 * k, Math.sin(a) * v + (land ? c * 2.5 : -c * 3.5), 0.03 + 0.05 * R(), 0.8, { grav: 11, grow: 0, op: 1, kind: 1, drag: 0.4 }); } }
  resize(w, h, shift = 0, up = 0) { this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.post.size(w * this.ratio, h * this.ratio); this.cam.aspect = w / h; if (shift || up) this.cam.setViewOffset(w, h, -shift, up, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.size = [w, h, shift, up]; this.dust.scale.value = h * this.ratio * 0.9; }
  frame(run, dt, ctl) {
    const p = run.p, w = run.w, W = this.world; U.uTime.value += dt; const t = U.uTime.value, gy = W.height(p.x, p.z), under = p.rock ? 0 : this.land.lift(p.x, p.z), lift = this.under = p.phase === 'air' ? (this.under || 0) + (under - (this.under || 0)) * (1 - Math.exp(-dt * 4)) : under;
    this.sky.set(ctl.title ? 0.5 : run.dusk, V(p.x, gy, p.z)); this.worm.frame(run, W, this.land); this.player.frame(run, gy + lift, dt, this.hidePlayer); this.land.drawSteps(p, dt); this.dust.frame(run, W, dt, (x, z) => this.land.lift(x, z), ctl.title); this.camp.frame(t);
    this.pegs.forEach((g, i) => { const d = run.decoys[i]; g.visible = !!d; if (!d) return; const f = clamp(d.fly / 0.7), x = lerp(d.x, d.fx, f), z = lerp(d.z, d.fz, f); g.position.set(x, W.height(x, z) + Math.sin(f * Math.PI) * 5, z); g.rotation.x = f * 9; g.ham.position.y = 1 + 0.5 * clamp(d.beat / 0.55); });

    // Camera
    const wd = Math.hypot(w.x - p.x, w.z - p.z), big = w.state === 'breach' && wd < 90;
    if (ctl.title) { const a = 1.0 + Math.sin(t * 0.07) * 0.14, x = Math.sin(a) * 24, z = Math.cos(a) * 24; this.camPos.set(x, Math.max(W.height(x, z) + 1.6, W.home.base + 6.6), z); this.look.set(1, W.home.base + 6.3, -4); }
    else {
      const c = Math.cos(ctl.pitch), close = big && wd < 50, sagT = this.dip = (this.dip || 0) * Math.exp(-dt * 7), sag = this.sag = (this.sag || 0) + (sagT * 1.6 - (this.sag || 0)) * (1 - Math.exp(-dt * 16)), back = run.state === 'dead' ? 34 : close ? 29 : big ? 16 : 10, sx = Math.sin(ctl.yaw), cz = Math.cos(ctl.yaw), want = V(p.x - sx * back * c, gy + 1.9 + p.lift * 0.35 - sag * 0.7 + back * Math.sin(ctl.pitch), p.z - cz * back * c);
      want.y = Math.max(want.y, W.height(want.x, want.z) + 1.3); const k = this.snap ? 1 : 1 - Math.exp(-dt * (big ? 5 : 9)), tgt = V(p.x + sx * 4, gy + 2.6 + p.lift * 0.6 - this.sag, p.z + cz * 4); this.snap = false;
      if (big || run.state === 'dead') tgt.lerp(V(w.x, Math.max(gy, Math.min(gy + 16, w.y + 2)), w.z), run.state === 'dead' ? 0.6 : close ? 0.4 : 0.12);
      this.camPos.lerp(want, k); this.look.lerp(tgt, 1 - Math.exp(-dt * (big ? 5 : 14)));
    }
    this.shake = Math.max(this.shake - dt * 1.4, w.state === 'strike' && wd < 60 ? 0.35 : w.state === 'hunt' ? 0.2 * clamp(1 - wd / 55) : 0);
    const s = this.calm || ctl.title ? 0 : this.shake * this.shake * 1.1, tt = t * 34; this.cam.position.copy(this.camPos).add(V(Math.sin(tt) * s, Math.sin(tt * 1.3 + 1) * s, Math.sin(tt * 0.9 + 2) * s)); this.cam.lookAt(this.look);
    const fov = (big ? 68 : 58 + clamp(p.speed / 18) * 4) + (this.cam.aspect < 0.8 ? 12 : 0); if (Math.abs(fov - this.fov) > 0.05) { this.fov += (fov - this.fov) * Math.min(1, dt * 4); this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    this.cam.updateMatrixWorld(); this.sky.dome.position.copy(this.cam.position);
    if (this.mute) return; // tests step without drawing
    this.land.frame(run, dt, ctl.title ? V(4, 0, 4) : p, this.post); this.post.render(this.scene, this.cam, U.uSunDir.value, this.sky.exposure, U.uNight.value, t);
  }
  // Slow machines get fewer pixels, then no shadows, rather than a choppy chase.
  pace(ms) { this.slow = this.slow * 0.97 + (ms > 26 ? 1 : 0) * 0.03; if (this.slow > 0.6) { this.slow = 0; if (this.ratio > 0.62) { this.ratio = Math.max(0.6, this.ratio * 0.78); if (this.ratio < 1) this.post.samples = 2; this.resize(...this.size); } else if (this.sun.castShadow) this.sun.castShadow = false; } }
}
