// What the long walk has instead of a camp: carved waystones, sealed water jars and the clan's ridge.
import * as THREE from 'three';
import { V, C, clamp, lerp, wire, std, cloth, metal, surface, weld, noise3 } from './gl.js';
import { Kit } from './craft.js';
function carving() { // a worm spiral, a row of steps and tally marks, as height
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); for (let i = 0; i < 150; i++) { const a = i * 0.13, r = 8 + i * 0.52; x.lineTo(128 + Math.cos(a) * r, 150 + Math.sin(a) * r); } x.stroke(); x.lineWidth = 6; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; x.beginPath(); x.moveTo(128 + Math.cos(a) * 96, 150 + Math.sin(a) * 96); x.lineTo(128 + Math.cos(a) * 108, 150 + Math.sin(a) * 108); x.stroke(); }
  x.lineWidth = 8; let px = 70; for (const [dx, dy] of [[0, 0], [26, 34], [-10, 26], [38, 30], [14, 40], [-30, 22]]) { px += dx; } [[86, 300], [128, 322], [104, 352], [158, 372], [134, 410], [96, 436]].forEach(([a, b], i) => { x.beginPath(); x.ellipse(a, b, 9, 15, i % 2 ? 0.3 : -0.3, 0, 7); x.stroke(); }); for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(62 + i * 16, 476); x.lineTo(62 + i * 16 + (i % 5 === 4 ? -58 : 0), i % 5 === 4 ? 492 : 500); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export class ClanLand {
  constructor(W, g) {
    const tex = { value: carving() }, stone = wire(std(0xffffff, 0.9), { land: true, uniforms: { tCarve: tex }, vpars: 'varying vec3 vO;', vertex: '#include <begin_vertex>\n vO=position;', fpars: 'varying vec3 vO; uniform sampler2D tCarve;', surf: `
      vec4 a=tri(tRock,vWp,wn,.16),b=tri(tRock,vWp,wn,.6); vec3 g=wn; wn=normalize(wn+a.xyz*.9+b.xyz*.5); vec3 c=mix(vec3(.16,.075,.05),vec3(.4,.23,.14),a.w*.7+b.w*.4)*(.6+.6*b.w);
      vec2 q=vec2(.5+sign(vO.z)*vO.x*.95,1.-(2.75-vO.y)/2.55); if(abs(vO.z)>.12&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ float h=texture2D(tCarve,q).r,e=.006,hx=texture2D(tCarve,q+vec2(e,0.)).r-h,hy=texture2D(tCarve,q+vec2(0.,e)).r-h; wn=normalize(wn+vec3(hx*sign(vO.z),hy,0.)*1.1); c*=1.-.6*h; cav*=1.-.55*h; glow+=vec3(.01,.34,.3)*h*uNight*.55; }
      float sand=smoothstep(.55,.9,g.y)+smoothstep(.7,.0,vO.y)*.6; c=mix(c,vec3(.5,.29,.155),clamp(sand,0.,.85)); diffuseColor.rgb=c;` });
    const slab = weld(surface(48, 30, (u, v) => { const a = -u * 6.28318, c = Math.cos(a), s = Math.sin(a), y = v * 3.1 - 0.3, w = lerp(0.62, 0.42, v ** 2) * (v > 0.93 ? Math.sqrt(Math.max(0, 1 - ((v - 0.93) / 0.07) ** 2)) : 1), n = noise3(c * 2 + 5, y * 1.6, s * 2) - 0.5; return [Math.sign(c) * Math.abs(c) ** 0.45 * w * (1 + n * 0.16), y + n * 0.12 * v, Math.sign(s) * Math.abs(s) ** 0.6 * w * 0.36 * (1 + n * 0.3)]; }), 48, 30);
    const put = (x, z, ry, s = 1, tilt = 0) => { const m = new THREE.Mesh(slab, stone); m.position.set(x, W.height(x, z) - 0.15, z); m.rotation.set(tilt, ry, tilt * 0.6); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    // Stones mark the way from where you wake to the ridge, one at every refuge
    put(-3.4, 224, 0.25, 0.95, 0.09); put(4.6, 219, -0.3, 0.7, -0.14); W.rocks.forEach((r, i) => { if (r.home) return; const a = i * 1.9 + 0.6, x = r.x + Math.cos(a) * r.r * 0.55, z = r.z + Math.abs(Math.sin(a)) * r.r * 0.55; put(x, z, Math.sin(i * 3) * 0.4, 0.9 + 0.35 * Math.abs(Math.sin(i * 5)), 0.06 * Math.sin(i * 7)); });
    const H = W.home; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(H.x + s * (5.5 + i * 5.5), H.z + 20.5 - i * 3, -s * (0.15 + i * 0.2), 1.55 - i * 0.2, 0.03 * s);
    // Water jars, waxed shut
    const clay = wire(std(0x8a4a2c, 0.7), { land: true, surf: 'vec4 r=tri(tRock,vWp,wn,1.4); wn=normalize(wn+r.xyz*.3); diffuseColor.rgb*=.6+.7*r.w;' }), wax = cloth(0x2c5a58), cord = cloth(0xb89a6a); this.jars = new Map();
    W.rocks.forEach((r, i) => { if (!r.jar) return; const o = new THREE.Group(), k = new Kit(); k.add(clay, new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.31, 0.16], [0.35, 0.36], [0.3, 0.56], [0.17, 0.7], [0.14, 0.78], [0.18, 0.83], [0.15, 0.86], [0, 0.86]].map(q => new THREE.Vector2(...q)), 36)); k.add(wax, new THREE.SphereGeometry(0.175, 24, 12), 0, 0.84, 0, 0, 0, 0, 1, 0.45, 1); for (const y of [0.5, 0.74]) k.add(cord, new THREE.TorusGeometry(y > 0.6 ? 0.165 : 0.33, 0.016, 6, 30), 0, y, 0, 1.57); k.into(o); o.position.set(r.x + 2.6, W.height(r.x + 2.6, r.z + 3) - 0.04, r.z + 3); g.add(o); this.jars.set(i, o); });
    // One hooded lamp up on the ridge, the only light for miles
    this.light = new THREE.PointLight(0xff9a4a, 60, 45, 1.7); const lx = H.x + 3, lz = H.z + 4; this.light.position.set(lx, W.height(lx, lz) + 2.2, lz); g.add(this.light); const f = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: C(5, 2.3, 0.7) })); f.position.copy(this.light.position); f.scale.y = 1.5; g.add(f);
  }
  frame(t) { this.light.intensity = 130 * (0.93 + 0.07 * Math.sin(t * 11) * Math.sin(t * 7.3)); }
  drink(i) { const o = this.jars.get(i); if (o) { o.rotation.z = 1.5; o.position.y += 0.28; } }
  reset(taken) { for (const [i, o] of this.jars) { if (o.rotation.z && !taken.includes(i)) { o.rotation.z = 0; o.position.y -= 0.28; } else if (!o.rotation.z && taken.includes(i)) this.drink(i); } }
}
