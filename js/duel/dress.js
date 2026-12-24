// Puts the Blender-built smuggler (smuggler.js) on a Body. The Body still does all the moving; its joints steer the model's, and its own skin is hidden once the model has loaded.
import * as THREE from 'three';
import { SMUGGLER } from '../config.js';
import { Smuggler } from '../smuggler.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), DOWN = V(0, -1, 0), HIPS = 0.93;
const joint = (x, y) => { const o = new THREE.Group(); o.position.set(x, y, 0); return o; }, at = o => V(0, 0, 0).setFromMatrixPosition(o.matrixWorld);
export function dress(body, scene, low) {
  if (SMUGGLER === 'old') return;
  const man = new THREE.Group(), torso = new THREE.Group(), limb = (p, x, y, down, name) => { const o = joint(x, y), k = joint(0, -down); o.add(k); o[name] = k; p.add(o); return o; }; man.add(torso); man.visible = false; scene.add(man);
  const arms = [-1, 1].map(s => limb(torso, s * 0.3, 1.6, 0.34, 'elbow')), legs = [-1, 1].map(s => limb(man, s * 0.13, 0.86, 0.42, 'knee')), P = { man, torso, arms, legs, tank: new THREE.Group() }; torso.add(P.tank); P.tank.visible = false;
  const suit = new Smuggler(P, low); suit.ready.then(() => { man.visible = true; const keep = new Set(); body.knife.traverse(o => keep.add(o)); body.root.traverse(o => { if (o.isMesh && !keep.has(o)) o.visible = false; }); }).catch(e => console.info('Using the simple smuggler:', e.message));
  // Bend one limb so that its end reaches `end`, with the joint towards `pole`.
  const q = new THREE.Quaternion(), reach = (o, k, end, pole, a, b) => {
    const A = o.position, E = o.parent.worldToLocal(end), Q = o.parent.worldToLocal(pole), d = E.clone().sub(A), L = Math.min(a + b - 0.004, Math.max(0.12, d.length())); d.normalize(); const u = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - u * u)), side = Q.sub(A); side.addScaledVector(d, -side.dot(d)); if (side.lengthSq() < 1e-6) side.set(0, 0, 1); side.normalize();
    const mid = d.clone().multiplyScalar(u).addScaledVector(side, h), rest = d.clone().multiplyScalar(L).sub(mid).normalize(); o.quaternion.setFromUnitVectors(DOWN, mid.normalize()); k.quaternion.setFromUnitVectors(DOWN, rest.applyQuaternion(q.copy(o.quaternion).invert()));
  };
  const hq = new THREE.Quaternion(), cq = new THREE.Quaternion(), e = new THREE.Euler();
  body.after = (dt, ground) => {
    if (!man.visible) return; const B = body.bones, hips = at(B.hips); B.hips.getWorldQuaternion(hq); B.chest.getWorldQuaternion(cq);
    man.quaternion.copy(hq); man.position.copy(hips).sub(V(0, HIPS, 0).applyQuaternion(hq)); e.setFromQuaternion(hq.clone().invert().multiply(cq), 'XYZ'); torso.rotation.copy(e); torso.position.set(0, HIPS * (1 - Math.cos(e.x)), -HIPS * Math.sin(e.x)); man.updateMatrixWorld(true);
    ['R', 'L'].forEach((k, i) => { reach(arms[i], arms[i].elbow, at(B['hand' + k]), at(B['fore' + k]), 0.34, 0.31); reach(legs[i], legs[i].knee, at(B['foot' + k]), at(B['shin' + k]), 0.42, 0.37); });
    torso.position.set(0, 0, 0); suit.pose(P, dt, ground(man.position.x, man.position.z));
  };
}
