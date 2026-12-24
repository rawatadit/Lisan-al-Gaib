// The worm on screen: the Blender model once it has loaded, the one made in code until then (or if it can't load, or if WORM in config.js is 'old').
// Everything hangs under `group`, so a scene can scale or hide the worm without knowing which model it is.
import * as THREE from 'three';
import { WORM } from './config.js';
import { Worm as Simple } from './worm3d.js';
import { Worm as Sculpted } from './wormnew.js';

export class Worm {
  constructor(scene, low) {
    this.group = new THREE.Group(); scene.add(this.group); const o = this.model = new Simple(this.group, low); this.radius = 4.6; this.ready = Promise.resolve(false); if (WORM === 'old') return;
    const next = new Sculpted(this.group, low);
    this.ready = next.ready.then(() => { this.group.remove(o.head, o.tube); this.model = next; this.radius = 7; return true; }).catch(e => { console.info('Using the simple worm:', e.message); return false; });
  }
  get head() { return this.model.head; }
  show(on) { const m = this.model; if (m.root) m.root.visible = on; else m.tube.visible = m.head.visible = on; }
  frame(run, W, land) { this.model.frame(run, W, land); }
}
