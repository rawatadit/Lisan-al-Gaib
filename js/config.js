// Every tuning number, upgrade and goal lives here. Later milestones add entries, not code.
export const T = {
  runSpeed: 8.4, softSpeed: 3.1, leapSpeed: 10.4, leapCooldown: 2.2,
  leapCrouch: 0.09, leapUp: 8.8, gravity: 24, leapHoldGravity: 17, leapSteer: 9, landTime: 0.36,
  runNoise: 0.42, softNoise: 0.04, leapNoise: 0.5, drillNoise: 1, decoyNoise: 0.95,
  hearRange: 90, hearFloor: 0.09, alertGain: 0.32, alertDecay: 0.035, huntAt: 0.35,
  drillRate: 3.1, greedMax: 3, greedTime: 12, packBase: 120, loadSlow: 0.14,
  wormProwl: 6, wormHunt: 8.9, wormAnger: 3.6, windup: 1.4, lock: 0.55,
  breachTime: 4.5, biteRadius: 9.5, closeCall: 16, nerveBonus: 12,
  duskAt: 210, keepOnDeath: 0.25, worldRadius: 285, decoyTime: 14,
};
export const SMUGGLER = 'new'; // 'old' brings back the smuggler made in code
export const CAST = 'new'; // 'old' brings back the clan people made in code
export const WORM = 'new'; // 'old' brings back the worm made in code
export const COSTS = [60, 160, 360];
export const UPGRADES = [
  { id: 'soles', name: 'Felt soles', text: 'Running is 18% quieter per level' },
  { id: 'pack', name: 'Deep pack', text: 'Carry 60 more spice per level' },
  { id: 'drill', name: 'Hot drill', text: 'Drill 25% faster per level' },
  { id: 'decoy', name: 'Extra knocker', text: 'One more decoy each run per level' },
];
// Each goal improves the ornithopter. `done` reads the result of a finished run.
export const MILESTONES = [{
  name: 'Survive your first worm', next: 'Fly the deep desert',
  goals: [
    { id: 'home', part: 'Faster recharge', text: 'Bring 40 spice home', done: r => r.home && r.haul >= 40 },
    { id: 'dodge', part: 'Hull +10', text: 'Survive a strike and get home', done: r => r.home && r.dodged > 0 },
    { id: 'fool', part: 'Hull +10', text: 'Make the worm eat a knocker', done: r => r.fooled > 0 },
    { id: 'greed', part: 'Hull +10', text: 'Drill without stopping to triple speed', done: r => r.greed >= 2.99 },
    { id: 'big', part: 'Hull +10', text: 'Bring 150 home in one run', done: r => r.home && r.haul >= 150 },
  ],
}, {
  name: 'Outfly the raiders', next: 'Find a hideout',
  goals: [
    { id: 'reach', text: 'Reach the storm', done: r => r.home },
    { id: 'feed', text: 'Feed a raider to the worm', done: r => r.worm > 0 },
    { id: 'missile', text: 'Shoot down a raider', done: r => r.shotDown > 0 },
    { id: 'dive', text: 'Pull out of a dive so late a raider crashes', done: r => r.dived > 0 },
    { id: 'arches', text: 'Fly through both rock arches', done: r => r.arches >= 2 },
    { id: 'cargo', text: 'Deliver more spice than you left with', done: r => r.home && r.cargo > r.cargo0 },
    { id: 'clean', text: 'Arrive with 80% of your hull', done: r => r.home && r.hull >= 0.8 },
  ],
}];
// The ornithopter chase. Speeds in metres a second.
export const F = {
  speed: 50, fast: 78, turn: 0.72, climb: 0.52, agile: 3.4, ceiling: 74, sky: 122,
  dive: 114, divePitch: 1, brake: 16, brakeTime: 1.1, brakeCooldown: 7, overTime: 6,
  missiles: 4, lockTime: 0.7, lockAngle: 0.3, lockRange: 300, missile: 185, flares: 4, seeker: 42, seekerHit: 16, boostUse: 0.3, boostGain: 0.075,
  rollTime: 0.55, rollCooldown: 1.9, rollSpeed: 30, hull: 100, shot: 4, mine: 12, wall: 16, scrape: 7, maul: 34, spill: 0.6, bloom: 4,
  mend: 35, rush: 96, bolt: 20, boltSafe: 34, // races
  burst: 9, spread: 2.6, hitRadius: 3.6, flight: 0.22, wake: 0.34, leap: 66, contract: 60,
};
// The long walk. Water is 0 to 100; costs are per second.
export const L = {
  walk: 0.33, run: 1.35, lead: 1, rest: 0.04, jar: 35, collapse: 26, found: 56,
  softBeat: 0.19, runBeat: 0.35, beatNoise: 0.56, breakTime: 0.45, evenness: 0.16,
  cover: 0.74, calmTime: 11, gustTime: 7, badLanding: 62,
};
