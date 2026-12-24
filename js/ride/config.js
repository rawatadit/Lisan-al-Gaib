// Every tuning number and goal for the worm riding levels (6 and 7). Metres, seconds, radians.
// The worm is 88 metres long, so it is slow and heavy: Aditya asked for that. Its size does the work, not its speed.
export const R = {
  cruise: 14.5, surge: 21, slow: 8.5, turn: 0.36, surgeTurn: 0.27, slowTurn: 0.5, weight: 1.7, ride: 3, seat: 12,
  dip: 0.6, leapUp: 16.5, leapSpeed: 19, gravity: 11.5, leapRest: 3.5, slam: 21,
  // Grip is the one meter: surging, leaping, rock and gunfire all spend it. Riding steady or ducking wins it back.
  gripBack: 0.075, duckBack: 0.18, surgeCost: 0.06, steerCost: 0.02, leapCost: 0.16, rockCost: 0.28,
  edge: 500,
};
export const FIRST = {
  comeFrom: 170, comeSpeed: 17, passSpeed: 8.4, passMax: 11, seams: [14, 27, 40, 53], hookReach: 5, hookWindow: 2.6, lose: 66, bite: 6,
  climb: 0.105, lift: 0.025, buckEvery: 2.2, buckWarn: 0.85, buckTime: 0.65, slip: 0.3, tames: 5, tameEvery: 2.6, tameWarn: 1.25, gateHalf: 23, par: 100,
};
export const RAID = {
  sight: 230, harvester: 15, truckSpeed: 12, gunRange: 110, gunEvery: 3, round: 105, hit: 0.016, duck: 0.25, crewRun: 12, crewSpeed: 13,
  flyHigh: 46, flyLow: 16, flySpeed: 36, flyEvery: 9, flyCatch: 15, pull: 140, pullTurn: 0.42,
  sites: [
    { name: 'The first harvester', hp: [3], trucks: 2, flyers: 0, pounders: 0, carry: 38 },
    { name: 'The guarded field', hp: [4], trucks: 3, flyers: 2, pounders: 2, carry: 45 },
    { name: 'The great field', hp: [4, 4], trucks: 4, flyers: 3, pounders: 2, carry: 52 },
  ],
  spice: 60,
};
// Extra goals. `done` reads the level's result.
export const GOALS = {
  6: [
    { text: 'Hook on with your first knocker', done: r => r.knockers <= 1 },
    { text: 'Ride through all seven gates', done: r => r.gates >= 7 },
    { text: 'Leap over the Comb', done: r => r.comb },
    { text: 'Answer every roll', done: r => r.tameMiss === 0 },
    { text: `Finish the ride in ${FIRST.par} seconds`, done: r => r.time <= FIRST.par },
  ],
  7: [
    { text: 'Wreck all four harvesters', done: r => r.wrecked >= 4 },
    { text: 'Catch a flyer in a leap', done: r => r.flyers > 0 },
    { text: 'Take a carrier while it lifts', done: r => r.carriers > 0 },
    { text: 'Let every crew go', done: r => r.wrecked > 0 && r.crushed === 0 },
    { text: 'Never be thrown', done: r => r.thrown === 0 },
  ],
};
