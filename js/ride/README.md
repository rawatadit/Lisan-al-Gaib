# Riding the worm (levels 6 and 7)
Rules, no drawing: config.js (numbers), desert.js (the map), drive.js (WormDrive: steering, surge, leap, grip), first.js (level 6), raid.js (level 7).
Drawing: land.js (ground), mount.js (Mount = ridden worm, Rider = smuggler on it), machines.js (Truck, Carrier), scene.js (RideScene: everything in one frame).
Levels: level.js (input, instruments, minimap, cameras, cut scenes), six.js, seven.js, sound.js, ../../ride.css (loaded by level.js).
Needs: ../wormnew.js, ../people.js, ../props.js, ../craft.js, ../trust/harvester.js, model/worm_h.png.

Reuse: `const d = new WormDrive(world, { x, z, dir, up: 1, speed })`, then `d.step(dt, { x: -1..1, boost, brake, leap, aim })` where aim (radians, 0 = +z) replaces x for riders you do not control, and `free: true` costs no grip.
`d.w` is the worm record every worm drawing takes, `d.grip` 0..1, `d.lost` true when thrown, `d.at(m)` the spine m metres back, `d.nearest(x, z)`, `d.events` (dip, leap, slam, rock, tired, thrown, edge; empty it yourself).
`world` needs height(x, z), onRock(x, z), rocks [{ x, z, r }] and what desert.js returns.
Draw: `worm = new Mount(group, low); await worm.ready; worm.frame({ w: d.w, t }, world, land); rider = new Rider(group, view.player); rider.frame(dt, run, worm, { m: 12, side: 1, high: 1, lean, duck, brace, t })`.
