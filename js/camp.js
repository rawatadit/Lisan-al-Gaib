// The Blender-built camp: tent, drums, lamp posts, mast, service cart. Replaces the simple one made in props.js once the files are here.
import * as THREE from 'three';
import { C, wire, std } from './gl.js';
import { sheets, unpack } from './stone.js';
let kit = null, files;
const SURF = glow => `cav=mix(.3,1.,texture2D(aoMap,vAoMapUv).r); vec3 f=normalize(cross(dFdx(vO),dFdy(vO))+1e-6); vec4 a=tri(tGrain,vO,f,2.6); float soft=1.-metalnessFactor; wn=normalize(wn+a.xyz*.16*soft); diffuseColor.rgb*=1.+(a.w-.5)*.4*soft; roughnessFactor=clamp(roughnessFactor+(a.w-.5)*.2,.05,1.);${glow}`;
export const loadCamp = low => files ||= Promise.all([sheets('camp', low), fetch(new URL('../model/camp.json', import.meta.url)).then(r => { if (!r.ok) throw Error('no camp file'); return r.json(); })]).then(([[map, orm, normal], j]) => {
  const make = (vertex, glow) => wire(std(0xffffff, 1, 1, { map, aoMap: orm, roughnessMap: orm, metalnessMap: orm, normalMap: normal, side: THREE.DoubleSide }), { land: true, vpars: 'varying vec3 vO; uniform float uTime;', vertex: `#include <begin_vertex>\n vO=position; ${vertex}`, fpars: 'varying vec3 vO;', surf: SURF(glow) });
  const solid = make('', ''), roof = make('{ float hang=smoothstep(3.42,2.85,position.y)*step(2.3,position.z),mid=.02*(1.-hang); transformed.z+=hang*(.07*sin(uTime*2.6+position.x*2.1)+.03*sin(uTime*5.3+position.x*5.)); transformed.y+=mid*sin(uTime*1.7+position.x*.9+position.z*.7)*smoothstep(3.2,1.,abs(position.x)); }', ' vec3 e=normalize(cameraPosition-vWp); glow=diffuseColor.rgb*uSun*.30*clamp(uSunDir.y*1.6+.15,0.,1.)*(1.-uNight)*smoothstep(.1,-.5,wn.y)*(.6+.6*a.w);');
  kit = { parts: Object.fromEntries(Object.entries(j).map(([k, p]) => [k, unpack(p)])), solid, roof }; return true;
}).catch(e => { console.info('Using the simple camp:', e.message); return false; });
export const prop = (name, parent, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(kit.parts[name], name === 'roof' ? kit.roof : kit.solid); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
export const stocked = () => !!kit;
// Takes over a Camp: same places, same lamps list (they swing), the flag and the flyer stay as they are.
export function furnish(camp, W, g) {
  if (!kit || camp.furnished) return; camp.furnished = true; g.remove(camp.simple); const y = (x, z) => W.height(x, z), flame = new THREE.MeshBasicMaterial({ color: C(5, 2.3, 0.7) }), drop = new THREE.SphereGeometry(0.075, 14, 10);
  const tent = new THREE.Group(); tent.position.set(-8.5, y(-8.5, -4) + 0.06, -4); tent.rotation.y = 0.5; g.add(tent); for (const n of ['tent', 'roof', 'curtain']) prop(n, tent);
  for (const [x, z, a] of [[-3.6, -9.5, 0.4], [-2.4, -9.9, 2.6], [-12.5, 0, 4]]) prop('drum', g, x, y(x, z) - 0.03, z, a);
  camp.lamps = [[-6, 12, 0.3], [6, 12, -0.4], [12, 3, 0.9], [-13, 4, 2.2]].map(([x, z, a]) => { const p = prop('post', g, x, y(x, z), z, a), h = new THREE.Group(); h.position.set(0.48, 3.2, 0); p.add(h); prop('lantern', h); const f = new THREE.Mesh(drop, flame); f.position.y = -0.47; f.scale.y = 1.6; h.add(f); return h; });
  prop('mast', g, 10, y(10, -6), -6, 0.5); prop('trolley', g, 8.6, y(8.6, 0.8), 0.8, 2.5);
}
