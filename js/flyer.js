// The player's ornithopter: the Blender model once it has loaded, the one made in code until then (or if it can't load).
import * as THREE from 'three';
import { Ornithopter } from './craft.js';
import { loadHero, Hero } from './hero.js';

let kit = null, asked = null; const waiting = new Set();
// Resolves to true when the model is ready, false if it could not be loaded.
export function loadFlyer(low) { return asked ||= loadHero(null, low).then(k => { kit = k; for (const f of waiting) f.swap(); waiting.clear(); return true; }).catch(e => { console.info('Using the simple ornithopter:', e.message); return false; }); }

export class Flyer {
  // `ground`: placed by its feet at 2.33 above the ground (camp), so the shorter-legged model sits lower.
  constructor(ground = false) { this.group = new THREE.Group(); this.ground = ground; this.set(kit ? new Hero(kit) : new Ornithopter()); if (!kit) waiting.add(this); }
  set(craft) { if (this.craft) this.group.remove(this.craft.group); this.craft = craft; this.group.add(craft.group); craft.group.position.y = this.ground && craft instanceof Hero ? -0.58 : 0; }
  swap() { const s = { ...this.state }, roll = this.body.rotation.z; this.set(new Hero(kit)); this.state = s; this.body.rotation.z = roll; this.frame(0, s); }
  get body() { return this.craft.body; }
  get state() { return this.craft.state; }
  set state(s) { this.craft.state = s; }
  frame(dt, pose) { this.craft.frame(dt, pose); }
}
