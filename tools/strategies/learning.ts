/**
 * Measures how fast every weapon gets its levels: which share of the experience of a wave it brings, and when level IV is unlocked with that
 * for one that is there from the first wave, and for one that comes in the shop after wave 7. Usage, from the root of the repository:
 *   npx vite build --ssr tools/strategies/learning.ts --outDir dist-learning --logLevel error && node dist-learning/server.mjs --runs 2
 * Options:
 *   --runs 2             runs per character and weapon
 *   --until 12           so many waves each
 *   --weapons bat,smg    only these
 *   --chars tank,hunter  only these characters
 *   --team 4             with so many bots, the others with what they usually have
 *   --skill hard         which computer players
 *
 * Everybody plays with every weapon that fits, never swaps it and buys everything else as usual. Nobody dies: they stand up again right
 * away, otherwise only the best runs would get far enough.
 */
import { Bots, type BotSkill } from '../../src/sim/bot';
import { CHARACTERS, LEARN, WEAPONS, fits, isPrize, learnPay, weapon, type CharacterId, type WeaponId } from '../../src/sim/content';
import { arrivalTier, lesson } from '../../src/sim/learning';
import { Sim } from '../../src/sim/sim';
import { arg, listed, simulation } from './options';

const runs = Number(arg('runs', '2')), team = Number(arg('team', '1')), skill = arg('skill', 'hard') as BotSkill, until = Number(arg('until', '12')), COMES = 7;
const cast = listed('chars', Object.keys(CHARACTERS) as CharacterId[]), arms = listed('weapons', (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id) && weapon(id).kind !== 'tool'));

/** The share of the experience of all these waves that a weapon has got */
function play(char: CharacterId, slot: 0 | 1, id: WeaponId, seed: number): number {
  const chars = Array.from({ length: team }, (_, i) => (i ? cast[(seed + i * 5) % cast.length]! : char)), sim = new Sim(seed, team, { characters: chars }), bots = new Bots(seed), p = sim.players[0]!;
  for (const o of sim.players) o.cpu = skill;
  p.weapons[slot] = { id, tier: 1 };
  sim.fillWeapons(p);
  let got = 0, all = 0;
  while (sim.wave <= until) {
    if (sim.phase === 'shop') {
      got += lesson(p.used[slot]) * learnPay(sim.wave);
      all += learnPay(sim.wave);
      if (process.argv.includes('--blocks')) console.log(sim.wave, id, p.last.by[id]?.uses, p.last.by[id]?.hits.toFixed(0), p.used[slot].toFixed(2));
      if (sim.wave === until) break;
      // Whatever would take its place is not for sale
      for (const o of p.offers) if (o.kind === 'weapon') o.sold = true;
      bots.shop(sim);
      continue;
    }
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    sim.events = [];
    for (const o of sim.players) if (o.hp < o.stats.maxHp * 0.3) o.hp = o.stats.maxHp * 0.7;
  }
  return got / all;
}
/** After which wave it has the experience for level IV, with this share of what every wave brings. after: the wave before the shop it comes from */
function done(share: number, after: number): number {
  let xp = after ? LEARN.needs[arrivalTier(after) - 1]! : 0, w = after;
  while (xp < LEARN.needs[3]! && w < 40) { const more = learnPay(++w) * share; if (xp + more >= LEARN.needs[3]!) return w - 1 + (LEARN.needs[3]! - xp) / more; xp += more; }
  return w;
}

await simulation();
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
for (const id of arms) {
  const all = cast.flatMap((char) => ([0, 1] as const).filter((slot) => fits(char, slot, id)).map((slot) => ({ char, slot, share: mean(Array.from({ length: runs }, (_, n) => play(char, slot, id, 100 + n * 7919))) }))), share = mean(all.map((x) => x.share));
  if (all.length) console.log(`${id.padEnd(11)} ${share.toFixed(2)}  level IV after wave ${done(share, 0).toFixed(1)}, from wave ${COMES + 1} on ${done(share, COMES).toFixed(1)}   ${all.map((x) => `${x.char}${x.slot ? ' 2nd' : ''} ${done(x.share, 0).toFixed(1)}`).join(', ')}`);
}
