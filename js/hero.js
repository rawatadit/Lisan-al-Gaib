// The Blender-built ornithopter. Drop-in for Ornithopter in craft.js: same .group, .body and frame(dt, {beat, tuck, legs, heat, bank, load}).
// Stands 1.75 above the ground when parked.
import * as THREE from 'three';
import { U, V, clamp, lerp, wire, std } from './gl.js';
const at = f => new URL(`../model/${f}`, import.meta.url).href;
// Phones get half-size sheets, to spare their memory.
const half = t => { const i = t.image; if (i.width <= 2048) return; const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; };
const pic = (f, srgb, tick, low) => new THREE.TextureLoader().loadAsync(at(f)).then(t => { if (low) half(t); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; tick?.(); return t; });
// The model: named parts in a tree, with their buffers as base64.
const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm);
const model = () => fetch(at('ornithopter.json')).then(r => { if (!r.ok) throw Error('no ornithopter file'); return r.json(); }).then(j => {
  const parts = j.meshes.map(m => { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(new Float32Array(raw(m.p)), 3)); g.setAttribute('normal', attr(new Int16Array(raw(m.n)), 3, true)); g.setAttribute('uv', attr(new Float32Array(raw(m.u)), 2)); if (m.t) g.setAttribute('tangent', attr(new Int8Array(raw(m.t)), 4, true)); g.setIndex(attr(new (m.wide ? Uint32Array : Uint16Array)(raw(m.i)), 1)); g.computeBoundingSphere(); return { g, mat: Object.assign(new THREE.MeshBasicMaterial(), { name: m.mat }) }; });
  const node = i => { const n = j.nodes[i], q = parts[n.mesh], o = q ? new THREE.Mesh(q.g, q.mat) : new THREE.Group(); o.name = n.name; if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); for (const c of n.children || []) o.add(node(c)); return o; };
  const scene = new THREE.Group(); scene.add(...j.roots.map(node)); return { scene };
});
const lamp = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

export async function loadHero(tick, low) {
  const [gltf, color, normal, orm, wing, wingN] = await Promise.all([model().then(g => (tick?.(), g)), pic('color.webp', true, tick, low), pic('normal.webp', false, tick, low), pic('orm.webp', false, tick), pic('wing.webp', true, tick), pic('wing_n.webp', false, tick)]);
  // Painted hull: colour, bumps, roughness and metal all come from the baked sheet. Fine sand grain is added up close.
  const hull = wire(std(0xffffff, 1, 1, { map: color, normalMap: normal, roughnessMap: orm, metalnessMap: orm, envMapIntensity: 1.15 }), { vpars: 'varying vec3 vO,vOn;', vertex: '#include <begin_vertex>\n vO=position; vOn=normal;', fpars: 'varying vec3 vO,vOn;', land: true,
    surf: 'cav=texture2D(roughnessMap,vRoughnessMapUv).r; vec4 g=tri(tGrain,vO,normalize(vOn),1.9); wn=normalize(wn+g.xyz*.045); diffuseColor.rgb*=.88+.24*g.w; roughnessFactor=clamp(roughnessFactor+(g.w-.5)*.16,.24,1.);' });
  const glass = wire(std(0x20150b, 0.05, 0, { transparent: true, envMapIntensity: 2.4, depthWrite: false }), { fpars: '', surf: 'float f=pow(clamp(1.-abs(dot(wn,normalize(cameraPosition-vWp))),0.,1.),3.); diffuseColor.a=.30+.62*f;' });
  const skin = (o = 1) => wire(std(0xffffff, 0.34, 0, { map: wing, normalMap: wingN, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide, transparent: true, alphaTest: 0.04 * o, opacity: o, depthWrite: o === 1, forceSinglePass: true, envMapIntensity: 1.3 }), { land: true, surf: 'float th=max(dot(-wn*sign(dot(wn,cameraPosition-vWp)),uSunDir),0.); glow=diffuseColor.rgb*diffuseColor.rgb*vec3(1.25,.95,.6)*uSun*2.1*pow(th,.7)*(1.-uNight);' });
  // Blades bend towards the tip: the bend is a morph target, so every copy can share one mesh and material.
  gltf.scene.traverse(o => { if (!o.isMesh || !/^wing_.._(wing|membrane)$/.test(o.name) || o.geometry.morphAttributes.position) return; const p = o.geometry.attributes.position, b = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const u = Math.max(0, p.getX(i) / 9 - 0.12); b[i * 3 + 1] = u * u; } o.geometry.morphAttributes.position = [new THREE.BufferAttribute(b, 3)]; o.geometry.morphTargetsRelative = true; o.geometry.boundingSphere = new THREE.Sphere(V(4.5, 0, 0), 7); });
  const spice = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime }, vertexShader: 'varying vec3 p,n,e; void main(){ p=position; n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); e=-normalize(q.xyz); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec3 p,n,e; uniform float uTime; float h(vec3 q){ return fract(sin(dot(floor(q),vec3(17.1,71.7,43.3)))*43758.5); } void main(){ float f=abs(dot(n,e)), s=h(p*46.), s2=h(p*18.+9.); float a=.45+.35*sin(uTime*1.7+s2*6.28); vec3 c=mix(vec3(.01,.22,.21),vec3(.04,1.25,1.05),f*(.45+.55*s2*a)); c+=vec3(.5,1.6,1.4)*step(.965,s)*a; gl_FragColor=vec4(c,1.); }' });
  return { scene: gltf.scene, mats: { hull, glass, membrane: skin(), lamp: lamp(5, 3.4, 1.8), dial: lamp(0.05, 0.9, 0.75), nav: lamp(5, 0.5, 0.15), spice, burn: lamp(0.06, 0.25, 0.22) }, ghost: () => skin(0.2) };
}
const flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec2 v; varying float f; void main(){ v=uv; vec4 q=modelViewMatrix*vec4(position,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(q.xyz))); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying vec2 v; varying float f; uniform float k,uTime; void main(){ float y=clamp(v.y,0.,1.), e=clamp(f,0.,1.), d=.8+.2*sin(y*30.-uTime*60.); float a=(1.-y)*(1.-y)*smoothstep(0.,.06,y)*e*e*e*k*mix(1.,d,y); gl_FragColor=vec4(clamp(mix(vec3(.05,.62,.56),vec3(.75,1.25,1.15),pow(1.-y,6.)*e)*a,0.,4.),1.); }' });

export class Hero {
  constructor(kit) {
    this.group = new THREE.Group(); const b = this.body = kit.scene.clone(true); this.group.add(b); this.mats = kit.mats; const N = n => b.getObjectByName(n);
    b.traverse(o => { if (!o.isMesh) return; const n = o.material.name; o.material = kit.mats[n] || kit.mats.hull; o.castShadow = n === 'hull' || n === 'membrane'; o.receiveShadow = o.castShadow; if (o.geometry.morphAttributes.position) o.updateMorphTargets(); if (n === 'glass') o.renderOrder = 2; });
    const def = { F: { amp: 0.42, lift: 0.15, sweep: -0.13, ph: 0, fold: 1.2 }, R: { amp: 0.42, lift: 0.03, sweep: 0.24, ph: 2.4, fold: 0.95 } };
    this.wings = ['FL', 'FR', 'RL', 'RR'].map(k => { const o = N('wing_' + k), s = k[1] === 'L' ? 1 : -1, m = o.getObjectByName(`wing_${k}_membrane`), ghosts = Array.from({ length: 5 }, () => { const p = new THREE.Group(), g = new THREE.Mesh(m.geometry, kit.ghost()); g.scale.copy(m.scale); g.updateMorphTargets(); g.renderOrder = 3; p.position.copy(o.position); p.add(g); b.add(p); return p; }); return { o, s, ghosts, ...def[k[0]] }; });
    this.legs = ['FL', 'FR', 'RL', 'RR'].map(k => ({ o: N('leg_' + k), s: k[1] === 'L' ? 1 : -1 }));
    const geo = new THREE.CylinderGeometry(0.05, 0.25, 1, 24, 12, true); geo.translate(0, 0.5, 0); geo.rotateX(-Math.PI / 2); this.flames = ['nozzle_L', 'nozzle_R'].map(n => { const f = new THREE.Mesh(geo, flame); f.position.copy(N(n).position); f.position.z += 0.35; b.add(f); return f; });
    this.spice = N('spice'); this.ph = 0; this.state = { beat: 0, tuck: 0, legs: 0, heat: 0 };
  }
  frame(dt, { beat = 0, tuck = 0, legs = 0, heat = 0, bank = 0, load = 1 } = {}) {
    const s = this.state, k = r => 1 - Math.exp(-dt * r); s.beat += (beat - s.beat) * k(3); s.tuck += (tuck - s.tuck) * k(7); s.legs += (legs - s.legs) * k(2.4); s.heat += (heat - s.heat) * k(6);
    this.ph += dt * s.beat * 6.283; const open = 1 - s.tuck, blur = clamp((s.beat - 3) / 5) * open;
    for (const w of this.wings) { const amp = w.amp * clamp(s.beat * 0.7) * open, sit = w.lift + bank * w.s * 0.08, turn = w.s * (w.sweep * open + s.tuck * w.fold), a = this.ph + w.ph; w.o.children.forEach(c => { c.morphTargetInfluences[0] = -1.5 * Math.cos(a) * (amp / 0.42); }); w.o.rotation.set(-0.16 * Math.cos(a) * clamp(s.beat) * open, turn, w.s * lerp(sit + amp * Math.sin(a), sit * 0.5, s.tuck), 'YZX'); w.ghosts.forEach((g, i) => { g.visible = blur > 0.02; g.rotation.set(0, turn, w.s * (sit + amp * Math.sin((i / 4 - 0.5) * 2.6)), 'YZX'); g.children[0].morphTargetInfluences[0] = (i - 2) * -0.25; g.children[0].material.opacity = 0.2 * blur; }); }
    this.legs.forEach(l => { l.o.rotation.set(1.45 * s.legs, 0, -0.45 * l.s * s.legs); l.o.scale.setScalar(1 - 0.45 * s.legs * s.legs); l.o.visible = s.legs < 0.96; }); // folded away in flight
    this.flames.forEach(f => { f.visible = s.heat > 0.02; f.scale.set(1, 1, 0.3 + 3.2 * s.heat); }); flame.uniforms.k.value = s.heat * 1.1; this.mats.burn.color.setRGB(0.06 + 0.5 * s.heat, 0.2 + 1.9 * s.heat, 0.18 + 1.7 * s.heat); this.spice.scale.z = Math.max(0.02, clamp(load));
  }
}
