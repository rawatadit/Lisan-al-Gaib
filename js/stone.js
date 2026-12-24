// Sculpted sandstone: four tall formations and four boulders, made in Blender. Anything built before the files arrive is upgraded in place.
import * as THREE from 'three';
const file = f => new URL(`../model/${f}`, import.meta.url).href, late = []; let kit = null, files;
const half = t => { const i = t.image; if (i.width <= 1024) return; const c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; };
export const sheets = (name, low) => Promise.all(['color', 'orm', 'normal'].map(n => new THREE.TextureLoader().loadAsync(file(`${name}_${n}.webp`)).then(t => { if (low) half(t); t.anisotropy = 8; if (n === 'color') t.colorSpace = THREE.SRGBColorSpace; return t; })));
export function unpack(p) { // see pack.py
  const raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, g = new THREE.BufferGeometry(), at = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  at('position', new Float32Array(raw(p.position)), 3); at('normal', new Int16Array(raw(p.normal)), 3, true); at('tangent', new Int8Array(raw(p.tangent)), 4, true); at('uv', new Uint16Array(raw(p.uv)), 2, true); g.setIndex(new THREE.BufferAttribute(p.wide ? new Uint32Array(raw(p.index)) : new Uint16Array(raw(p.index)), 1)); return g;
}
const into = (g, k) => { for (const n in g.attributes) g.deleteAttribute(n); for (const n in k.attributes) g.setAttribute(n, k.attributes[n]); g.setIndex(k.index); g.boundingSphere = g.boundingBox = null; };
const paint = m => { [m.map, m.aoMap, m.normalMap] = kit.maps; m.needsUpdate = true; };
// seed 1..4 = formations, 5..8 = boulders. Returns null until loaded; pass what you built instead to `later`.
// Other seeds are the clan's hideout: 13 is the lintel over its door, seen from below, so it needs a boulder; the rest are formations.
const which = s => Number.isInteger(s) && s > 0 && s < 5 ? 'big' + (s - 1) : s === 13 ? 'small0' : s > 4 && s < 9 ? 'small' + (s - 5) : 'big' + Math.floor(Math.abs(s)) % 4;
export const rock = seed => { if (!kit) return null; const k = which(seed) + (kit.low ? 'lite' : ''); return kit.parts[k] ||= unpack(kit.raw[k]); };
export const later = (geo, seed) => { late.push(() => into(geo, rock(seed))); return geo; };
export const painted = m => { if (kit) paint(m); else late.push(() => paint(m)); return m; };
export const loadStone = low => files ||= Promise.all([sheets('rocks', low), fetch(file('rocks.json')).then(r => { if (!r.ok) throw Error('no rocks file'); return r.json(); })]).then(([maps, raw]) => { kit = { maps, raw, low, parts: {} }; late.splice(0).forEach(f => f()); return true; }).catch(e => { console.info('Using the simple rocks:', e.message); return false; });
