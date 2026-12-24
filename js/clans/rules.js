// Level 8 as pure rules: ten days, one hideout, four clans who do not like each other. Draws nothing.
export const DAYS = 10, RAIDS = [3, 6, 9], JOIN = 65, SQUAD = 12;
const clamp = (x, a = 0, b = 100) => Math.min(b, Math.max(a, x));
export const CLANS = {
  orrun: { name: 'Orrun', who: 'the riders', lead: 'Idra', rival: 'dhemet', col: '#ff8a4a', gift: 'Two worm crews for the war' },
  sahl: { name: 'Sahl', who: 'the well-keepers', lead: 'Old Besh', rival: 'izmar', col: '#6fd0ff', gift: '4 water a day and 8 fighters' },
  dhemet: { name: 'Dhemet', who: 'the scavengers', lead: 'Kessa', rival: 'orrun', col: '#e8d36a', gift: 'Two ornithopters, and cheaper building' },
  izmar: { name: 'Izmar', who: 'the blades', lead: 'Rhuk', rival: 'sahl', col: '#ff6d8a', gift: '16 of the best fighters in the desert' },
};
export const BUILD = {
  trap: { name: 'Wind trap', text: '+3 water a day', cost: [35, 60, 95] },
  press: { name: 'Spice press', text: '+18 spice a day', cost: [40, 70, 110] },
  halls: { name: 'Halls', text: 'Room for 12 more fighters', cost: [30, 55, 85] },
  towers: { name: 'Watchtower', text: 'Shoots at raids', cost: [40, 65, 90] },
  racks: { name: 'Knocker rack', text: '+1 knocker in every raid', cost: [30, 50, 75] },
  yard: { name: 'Riders’ yard', text: '+1 worm crew for the war', cost: [60, 90, 125] },
  hangar: { name: 'Hangar', text: '+1 ornithopter for the war', cost: [60, 90, 125] },
};
// What the clans ask for. Costs are spice, water, or men who are away for two days.
export const ASKS = [
  { id: 'o1', clan: 'orrun', text: 'A Karth harvester is parked on our calling ground. No worm will come while it runs.', opts: [{ label: 'Send 8 fighters to wreck it', men: 8, gain: 22, legend: 4, spice: -25 }, { label: 'Pay the crew to move', spice: 40, gain: 13 }] },
  { id: 'o2', clan: 'orrun', text: 'My youngest rider fell on her first ride. She needs a healer and four days of water.', opts: [{ label: 'Give the water', water: 7, gain: 21 }, { label: 'Send your own healer’s crew', men: 4, gain: 14 }] },
  { id: 'o3', clan: 'orrun', text: 'Dhemet crews drag engines over our dunes. The worms are half mad with it. Tell them to stop.', opts: [{ label: 'Order the engines off', gain: 20, rival: 16 }, { label: 'Buy felt for their sledges', spice: 45, gain: 14, rival: -4 }] },
  { id: 'o4', clan: 'orrun', text: 'They say you ride Old Thirst. My people want to see it, tonight, all of them.', opts: [{ label: 'Ride for them', gain: 18, legend: 7 }, { label: 'Teach three of them instead', men: 3, gain: 15 }] },
  { id: 's1', clan: 'sahl', text: 'Our deep well has failed. We have children here, and nine days of water between them.', opts: [{ label: 'Fill their skins', water: 9, gain: 25, legend: 2 }, { label: 'Dig with them', men: 6, gain: 17 }] },
  { id: 's2', clan: 'sahl', text: 'Izmar took water from us in the bad year. Sixty litres. We want it said out loud.', opts: [{ label: 'Say it in front of both clans', gain: 21, rival: 15 }, { label: 'Pay part of the debt yourself', water: 6, gain: 15, rival: -6 }] },
  { id: 's3', clan: 'sahl', text: 'We found eleven Karth soldiers in the sand, alive. Some want their water. I would rather not.', opts: [{ label: 'Let them walk home', water: 3, gain: 19, legend: 2, rival: 5 }, { label: 'Ransom them', spice: -45, gain: 6 }] },
  { id: 's4', clan: 'sahl', text: 'The old wind trap at Tel Ama still turns. It needs brass, and hands that know brass.', opts: [{ label: 'Buy the brass', spice: 45, gain: 20 }, { label: 'Lend 5 fighters', men: 5, gain: 14 }] },
  { id: 'd1', clan: 'dhemet', text: 'There is a whole raider craft down in the salt. We can fly it, if someone keeps Karth off us.', opts: [{ label: 'Guard them with 8 fighters', men: 8, gain: 23, legend: 2 }, { label: 'Fund a faster sledge', spice: 45, gain: 17 }] },
  { id: 'd2', clan: 'dhemet', text: 'We trade parts for spice. Karth pays more than you do. Change my mind.', opts: [{ label: 'Match Karth’s price', spice: 55, gain: 22 }, { label: 'Tell them what Karth does to traders', gain: 9, legend: 1 }] },
  { id: 'd3', clan: 'dhemet', text: 'The riders cut our cables again. Next time someone falls. Do something about Orrun.', opts: [{ label: 'Make Orrun pay for the cable', gain: 20, rival: 15 }, { label: 'Pay for it yourself', spice: 38, gain: 14, rival: -4 }] },
  { id: 'd4', clan: 'dhemet', text: 'Eleven of ours are locked in a Karth repair yard. Nobody gets out of there. You would, people say.', opts: [{ label: 'Break them out', men: 10, gain: 26, legend: 5 }, { label: 'Buy them back', spice: 60, gain: 18 }] },
  { id: 'i1', clan: 'izmar', text: 'We do not follow people. We follow blades. Send your best and we will see.', opts: [{ label: 'Send 6 fighters to the ring', men: 6, gain: 20, legend: 2 }, { label: 'Step into the ring yourself', gain: 17, legend: 5, water: 3 }] },
  { id: 'i2', clan: 'izmar', text: 'A Karth paymaster crosses the pan tonight with six guards. We want company.', opts: [{ label: 'Ride along', men: 7, gain: 20, legend: 3, spice: -40, rival: 4 }, { label: 'Give them the route, stay home', gain: 9 }] },
  { id: 'i3', clan: 'izmar', text: 'Sahl calls us thieves at every well. One word from you would end it.', opts: [{ label: 'Say Izmar owes nothing', gain: 21, rival: 16 }, { label: 'Send water to both', water: 8, gain: 16, rival: -8 }] },
  { id: 'i4', clan: 'izmar', text: 'We lost nineteen at the wall. Their knives hang here with nobody to carry them.', opts: [{ label: 'Give 6 fighters to Izmar for good', gone: 6, gain: 27 }, { label: 'Pay for the burial water', water: 7, gain: 18 }] },
];
const TALES = { // what happened, and how it is told by morning
  start: ['A few smugglers and a clan share a rock shelf', 'The Quiet One struck the cliff, and it opened'],
  raidWon: ['You held the shelf against a Karth raid', 'A thousand came. The sand kept them all'], raidWorm: ['Your knocker brought the worm onto a Karth squad', 'The Quiet One spoke, and the desert answered'],
  raidLost: ['Karth broke in and burned part of the base', 'Karth burned the hold, and the smoke spelled a name'], join: ['A clan agreed to fight beside you', 'A clan knelt before the Quiet One, all of them, at once'],
};

export class Hold {
  // story: { trust 0..100, water, legends, spared, raids: number of harvesters wrecked in level 7 }
  constructor(story = {}, random = Math.random, saved) {
    this.rand = random; this.events = []; if (saved) { Object.assign(this, structuredClone(saved)); return; }
    const t = story.trust ?? 40, k = story.spared; this.day = 1; this.spice = 110; this.water = 14 + Math.min(20, story.water ?? 6); this.men = 16; this.legend = clamp(8 + 4 * (story.legends ?? 4)); this.b = { trap: 0, press: 0, halls: 0, towers: 0, racks: 0, yard: 0, hangar: 0 };
    this.trust = { orrun: 12 + t * 0.2, sahl: 12 + t * 0.2 + (k === true ? 8 : 0), dhemet: 10 + t * 0.15 + Math.min(8, 2 * (story.raids ?? 1)), izmar: 8 + t * 0.15 + (k === false ? 10 : k === true ? -4 : 0) }; for (const c in this.trust) this.trust[c] = Math.round(this.trust[c]);
    this.joined = {}; this.away = []; this.used = []; this.helped = false; this.gave = {}; this.recruited = 0; this.raids = { won: 0, lost: 0, worm: 0 }; this.lost = 0; this.tales = [TALES.start]; this.report = null; this.deal();
  }
  save() { const { rand, events, ...s } = this; return structuredClone(s); }
  say(type, d = {}) { this.events.push({ type, ...d }); }
  get room() { return 24 + 12 * this.b.halls + (this.joined.sahl ? 8 : 0) + (this.joined.izmar ? 16 : 0); }
  get out() { return this.away.reduce((n, a) => n + a.men, 0); }
  get clans() { return Object.keys(this.joined); }
  get raidTonight() { return RAIDS.includes(this.day); }
  get raidIn() { const n = RAIDS.find(r => r >= this.day); return n == null ? null : n - this.day; }
  get income() { return { spice: 16 + 18 * this.b.press, water: 2 + 3 * this.b.trap + (this.joined.sahl ? 4 : 0) - Math.floor(this.men / 16) }; }
  get army() { return { men: this.men + this.out, crews: this.b.yard + (this.joined.orrun ? 2 : 0), wings: this.b.hangar + (this.joined.dhemet ? 2 : 0), clans: this.clans, legend: this.legend }; }

  price(id) { const c = BUILD[id].cost[this.b[id]]; return c == null ? null : Math.round(c * (this.joined.dhemet ? 0.75 : 1)); }
  build(id) { const c = this.price(id); if (c == null || c > this.spice) return false; this.spice -= c; this.b[id]++; this.say('built', { id, level: this.b[id] }); return true; }
  // Fighters join for a share of the water. Your name makes them come cheaper.
  get wage() { return Math.max(3, 6 - Math.floor(this.legend / 30)); }
  recruit() { const n = Math.min(4, this.room - this.men - this.out); if (n <= 0 || this.water < this.wage) return 0; this.water -= this.wage; this.men += n; this.recruited += n; this.say('recruit', { n }); return n; }
  give(clan) { if (this.gave[clan] || this.water < 5) return false; this.water -= 5; this.gave[clan] = 1; this.move(clan, 7); this.say('gave', { clan }); return true; }

  move(clan, n) {
    if (!this.joined[clan]) this.trust[clan] = clamp(Math.round(this.trust[clan] + n)); if (this.trust[clan] < JOIN || this.joined[clan]) return;
    this.joined[clan] = this.day; this.trust[clan] = Math.max(this.trust[clan], JOIN); if (clan === 'sahl') this.men += 8; if (clan === 'izmar') this.men += 16; this.legend = clamp(this.legend + 4); this.tales.push([`${CLANS[clan].name} agreed to fight beside you`, TALES.join[1]]); this.say('join', { clan });
  }
  deal() { // two askers a day, clans still undecided first
    const open = ASKS.filter(a => !this.used.includes(a.id)), rank = open.map(a => [(this.joined[a.clan] ? 2 : 0) + this.rand(), a]).sort((a, b) => a[0] - b[0]).map(r => r[1]), one = rank[0], two = rank.find(a => a.clan !== one?.clan); this.asks = [one, two].filter(Boolean).map(a => a.id);
  }
  can(o) { return (o.spice || 0) <= this.spice && (o.water || 0) <= this.water && (o.men || 0) + (o.gone || 0) <= this.men - 4; }
  help(id, i) {
    const a = ASKS.find(q => q.id === id), o = a?.opts[i]; if (!o || this.helped || !this.asks.includes(id) || !this.can(o)) return false; this.helped = true; this.used.push(id); this.spice -= o.spice || 0; this.water -= o.water || 0; if (o.gone) this.men -= o.gone;
    if (o.men) { this.men -= o.men; this.away.push({ men: o.men, back: this.day + 2, clan: a.clan }); } this.legend = clamp(this.legend + (o.legend || 0)); this.move(a.clan, o.gain); if (o.rival) this.move(CLANS[a.clan].rival, -o.rival); this.say('helped', { clan: a.clan }); return true;
  }

  // Raids grow with the days and with the size of your legend.
  raid() { const n = RAIDS.indexOf(this.day), size = Math.round(14 + 12 * n + this.legend * 0.14); return { n, size, brutes: n * 2 + (this.legend > 60 ? 2 : 0), strafe: n, men: this.men, towers: this.b.towers, knocks: 1 + this.b.racks, blades: !!this.joined.izmar }; }
  raided(r) { // r: { won, lost, worm }
    this.men = Math.max(6, this.men - r.lost); this.lost += r.lost; this.raids[r.won ? 'won' : 'lost']++; this.raids.worm += r.worm; let gone = null;
    if (r.won) { this.legend = clamp(this.legend + 7); this.spice += 35; for (const c in CLANS) this.move(c, 3); this.tales.push(TALES.raidWon); }
    else { const up = Object.keys(this.b).filter(k => this.b[k]); if (up.length) { gone = up[this.rand() * up.length | 0]; this.b[gone]--; } this.spice = Math.round(this.spice * 0.65); this.water = Math.round(this.water * 0.7); this.tales.push(TALES.raidLost); }
    if (r.worm > 2) { this.legend = clamp(this.legend + 5); this.tales.push(TALES.raidWorm); } return { gone };
  }
  dawn() { // the next morning. Returns what changed
    this.day++; const i = this.income, back = this.away.filter(a => a.back <= this.day), home = back.reduce((n, a) => n + a.men, 0); this.away = this.away.filter(a => a.back > this.day); this.men += home; this.spice += i.spice; this.water = Math.max(0, this.water + i.water);
    const come = Math.min(Math.max(0, this.room - this.men - this.out), Math.floor(this.legend / 22)); this.men += come; this.helped = false; this.gave = {}; this.deal(); this.report = { ...i, home, come, tale: this.tales[this.tales.length - 1] }; return this.report;
  }
  get over() { return this.day >= DAYS; }
}
