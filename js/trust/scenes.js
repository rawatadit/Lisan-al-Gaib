// The words and pictures between the tasks. A shot is { cam, look, fov, drift, who, line }; positions are x, height above the sand, z.
import { AT, POSTS, local } from './place.js';
const A = AT.camp, P = AT.post, B = AT.basin, H = AT.harvester, away = (o, p) => Math.atan2(p.x - o.x, p.z - o.z);
export const PLACES = {
  // who stands where: [x, z, facing]
  court: { you: [0.4, 6.4, Math.PI], tamrak: [0, 1.6, 0], sela: [2.5, 2.9, -0.5], maren: [-2.4, 3.6, 0.9] },
  basin: { you: [B.x + 0.4, B.z + 3, Math.PI], sela: [B.x + 2.7, B.z + 0.4, -1.2], ysra: [B.x - 2.7, B.z + 0.2, 1.3], maren: [B.x + 3.6, B.z + 3.2, -1.9] },
  camp: { you: [A.x, A.z + 3.2, Math.PI], sela: [A.x + 0.6, A.z - 0.2, 0.1], dov: [A.x - 2.2, A.z + 0.6, 0.7], imre: [A.x - 3, A.z + 2.6, 1.4], kest: [A.x + 2.9, A.z + 1.8, -1.4] },
  post: { you: [P.x + 3.6, P.z - 4.6, away(P, H)], sela: [P.x + 5.4, P.z - 4.3, away(P, H) - 0.55] },
};
const wide = { cam: [7.4, 3.2, 12.4], look: [-0.5, 2.6, -3], fov: 46, drift: [-1.2, -0.3, -1.2] }, tam = { cam: [1.3, 1.9, 5.4], look: [0, 1.62, 1.6], fov: 30, drift: [-0.25, 0, -0.2] }, sel = { cam: [0.9, 1.75, 6.2], look: [2.4, 1.5, 2.9], fov: 28, drift: [0.2, 0, -0.2] }, mar = { cam: [-0.6, 1.8, 6.6], look: [-2.3, 1.5, 3.6], fov: 30, drift: [-0.2, 0, 0] }, over = { cam: [2.4, 2.4, 10], look: [-0.2, 1.4, 2], fov: 38, drift: [-0.4, 0, -0.5] };
const poolW = { cam: [B.x + 4.6, 2.6, B.z + 7.4], look: [B.x, 1, B.z], fov: 42, drift: [-0.6, -0.1, -0.5] }, bSel = { cam: [B.x + 0.2, 1.8, B.z + 3.4], look: [B.x + 2.7, 1.5, B.z + 0.4], fov: 32, drift: [0.15, 0, -0.1] }, bYs = { cam: [B.x + 0.3, 1.75, B.z + 3.2], look: [B.x - 2.7, 1.45, B.z + 0.2], fov: 30, drift: [-0.2, 0, -0.1] };
const campW = { cam: [A.x + 3.4, 2.6, A.z + 8.6], look: [A.x - 0.4, 1.3, A.z + 0.6], fov: 42, drift: [-0.6, 0, -0.4] }, cSel = { cam: [A.x - 0.9, 1.75, A.z + 3.4], look: [A.x + 0.6, 1.5, A.z - 0.2], fov: 32, drift: [0.15, 0, -0.1] }, cKest = { cam: [A.x + 0.6, 1.7, A.z + 3.9], look: [A.x + 2.9, 1.45, A.z + 1.8], fov: 30, drift: [0.1, 0, -0.1] };
const far = { cam: [P.x + 8.4, 3.4, P.z + 2], look: [H.x + 3, 5, H.z], fov: 38, drift: [0, 0.4, 0] }, pSel = { cam: [P.x + 9.6, 2.5, P.z - 7.2], look: [P.x + 5.6, 1.6, P.z - 4.3], fov: 33, drift: [0.15, 0, 0] };
const [hx, hz] = (q => [q.x, q.z])(local(H, 25, 25)), post1 = POSTS[1], close = { cam: [post1.x + 4.2, 1.9, post1.z + 3.4], look: [post1.x, 1.7, post1.z], fov: 36, drift: [-0.4, 0.1, 0] }, beams = { cam: [hx, 7, hz], look: [H.x, 4, H.z], fov: 50, drift: [-1.4, 0, -0.6] };
const L = (shot, who, line) => ({ ...shot, who, line });

export function script(name, { spared, tally, points }) {
  const w = tally.water, c = tally.crew, h = tally.harvester;
  if (name === 'opening') return { place: 'court', sky: 0.12, shots: [L(wide), ...(spared ? [
    L(tam, 'Tamrak', 'Joren walks alone tonight. You left him his life, and took his place.'),
    L(sel, 'Sela', 'My brother’s debts did not walk with him. Water for the hideout. A stranded crew. A Karth machine.'),
    L(sel, 'Sela', 'You let him breathe. I have not decided what that makes you.'),
  ] : [
    L(tam, 'Tamrak', 'Joren is water now. By our law, what he owed, you owe.'),
    L(sel, 'Sela', 'Three debts. Water for the hideout. A stranded crew. A Karth machine that eats our sand.'),
    L(sel, 'Sela', 'I will not call you brother. Pay my brother’s debts, and I will call you something.'),
  ]), L(mar, 'Maren', 'It’s that or the open sand. I’d start with the water.'),
  L(over, 'Tamrak', 'The far well is full. Fill the skins and walk them home. Whoever runs with water arrives with none.')] };

  if (name === 'crew') return { place: 'basin', sky: 0.92, pool: Math.max(0.3, w.water / 40), shots: [L(poolW, 'Sela', w.water >= 28 ? `${w.water} measures. My brother never brought back thirty.` : w.water >= 18 ? `${w.water} measures. Enough. Not generous, but enough.` : `${w.water} measures. The sand drank better than we did.`),
    ...(w.gave ? [L(bYs, 'Ysra', 'You stopped for an old woman on the rock, and did not ask her name. It is Ysra. Joren was my son.'), L(bYs, 'Ysra', spared ? 'He is out there because of you. He is alive because of you. Drink, and sit.' : 'I should spit in your cup. Instead I filled mine from it. Go, before I think longer.')]
      : [L(bYs, 'Ysra', 'You walked past me on the rock with full skins. My name is Ysra. Joren was my son.'), L(bYs, 'Ysra', 'He always stopped.')]),
    L(bSel, 'Sela', 'My mother has said more to you than to me this year. Come. A crew is stuck on the open sand, and it is getting dark.')] };
  if (name === 'crewGo') return { place: 'camp', sky: 1.1, only: ['you', 'sela'], shots: [L(cSel, 'Sela', 'Three people, one dead truck, west across the sand. The worm hears better at night.'), L(campW, 'Sela', 'They will step where you step, as loudly as you step. If it hunts you, make them stand still.'), L(cSel, 'Sela', 'Kest is hurt and will fall. Do not shout at them. I will hear it.')] };
  if (name === 'harvester') return { place: 'camp', sky: 1.24, only: ['you', 'sela', ...(tally.saved || [])], shots: [L(campW, 'Sela', c.crew === 3 ? 'Three went out. Three came back. That has not happened since I was small.' : c.crew === 2 ? 'Two. We will pour water for the third at dawn.' : 'One. You will carry the other two names. That is also law.'),
    ...(tally.saved?.includes('kest') ? [L(cKest, 'Kest', 'I fell on every dune between here and there. You waited every time.')] : []), L(cSel, 'Sela', 'Sleep a little. In the morning we go and break something.')] };
  if (name === 'harvesterGo') return { place: 'post', sky: 0.45, shots: [L(far, 'Sela', 'House Karth’s harvester. It has shaken this field for nine days, and the worm has never come.'), L(close, 'Sela', 'Hush posts. Four of them. They swallow the sound, so it never hears the feast on its table.'), L(beams, 'Sela', 'The craft hunt with light. Under the machine’s own belly, the beams cannot reach you.'),
    L(pSel, 'Sela', 'Cut all four, then run. There is a horn on the hull. If you want the workers to live, sound it. It will also wake the guns.')] };
  // the end
  const words = points >= 11 ? 'There is nothing left on Joren’s string of debts. I have started one of my own, and it is to you.' : points >= 8 ? 'The debts are paid. You will eat with us, and no one will count what you take.' : points >= 5 ? 'The debts are paid. Some of them with other people’s blood. We will remember both halves.' : 'The debts are paid, as a man pays who is counting his own coins. It will do.';
  return { place: 'court', sky: 0.78, pool: Math.max(0.3, w.water / 40), extra: { ysra: [3.9, 4.4, -1.2] }, shots: [L(wide), L(tam, 'Tamrak', words),
    ...(h.warned ? [L(mar, 'Maren', 'You sounded their own horn for them. Karth crews talk, you know. They’ll talk about that.')] : [L(mar, 'Maren', 'There were people on that machine. I’m not saying anything. I’m just saying it.')]),
    L(sel, 'Sela', spared ? 'I have decided what sparing him makes you. Patient. The worm likes patient.' : 'I said I would call you something. Quiet One. It is what the worm calls you, when it cannot find you.'),
    L(over, 'Sela', 'Sleep. Tomorrow you stop running from it. Tomorrow I teach you to ride.')] };
}
