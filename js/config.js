// Every tuning number, upgrade and goal lives here. Later milestones add entries, not code.
export const T = {
  runSpeed: 8.4, softSpeed: 3.1, leapSpeed: 10.4, leapCooldown: 2.2,
  leapCrouch: 0.09, leapUp: 8.8, gravity: 24, leapHoldGravity: 17, leapSteer: 9, landTime: 0.36,
  runNoise: 0.42, softNoise: 0.04, leapNoise: 0.5, drillNoise: 1, decoyNoise: 0.95,
  hearRange: 90, hearFloor: 0.09, alertGain: 0.26, alertDecay: 0.035, huntAt: 0.35,
  drillRate: 3.1, greedMax: 3, greedTime: 12, packBase: 120, loadSlow: 0.14,
  wormProwl: 8, wormHunt: 11.2, wormAnger: 5, windup: 1.4, lock: 0.55,
  breachTime: 2.3, biteRadius: 7.6, closeCall: 14, nerveBonus: 12,
  duskAt: 210, keepOnDeath: 0.25, worldRadius: 285, decoyTime: 14,
};
export const COSTS = [60, 160, 360];
export const UPGRADES = [
  { id: 'soles', name: 'Felt soles', text: 'Running is 18% quieter per level' },
  { id: 'pack', name: 'Deep pack', text: 'Carry 60 more spice per level' },
  { id: 'drill', name: 'Hot drill', text: 'Drill 25% faster per level' },
  { id: 'decoy', name: 'Extra knocker', text: 'One more decoy each run per level' },
];
// Each goal bolts one part onto the flyer in camp. `done` reads the result of a finished run.
export const MILESTONES = [{
  name: 'Survive your first worm', next: 'Fly the deep desert',
  goals: [
    { id: 'home', part: 'Engine', text: 'Bring 40 spice home', done: r => r.home && r.haul >= 40 },
    { id: 'dodge', part: 'Front left wing', text: 'Survive a strike and get home', done: r => r.home && r.dodged > 0 },
    { id: 'fool', part: 'Front right wing', text: 'Make the worm eat a knocker', done: r => r.fooled > 0 },
    { id: 'greed', part: 'Rear left wing', text: 'Drill without stopping to triple speed', done: r => r.greed >= 2.99 },
    { id: 'big', part: 'Rear right wing', text: 'Bring 150 home in one run', done: r => r.home && r.haul >= 150 },
  ],
}];
