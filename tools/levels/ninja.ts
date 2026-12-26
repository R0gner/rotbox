/**
 * What vanish and clone are worth to a whole ninja with a katana and kunai of the same level, in a crowd that never ends. Usage:
 *   npx vite build --ssr tools/levels/ninja.ts --outDir dist-levels --logLevel error && node dist-levels/server.mjs vanish clone --runs 16
 *
 *   dealt   damage per second without overkill
 *   lost    health lost per minute
 *   alive   seconds until the ninja falls, at most --seconds
 */
import { Bots } from '../../src/sim/bot';
import { MAX_ABILITY_TIER, MAX_WEAPON_TIER, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, abilitySlot, type AbilityId } from '../../src/sim/content';
import { openLab } from '../../src/sim/lab';
import { Sim, TICK } from '../../src/sim/sim';
import { arg, simulation } from '../strategies/options';

const seconds = Number(arg('seconds', '40')), runs = Number(arg('runs', '16'));
function fight(id: AbilityId, tier: number, seed: number) {
  const sim = new Sim(seed, 1, { characters: ['ninja'] }), p = sim.players[0]!, bots = new Bots(seed), gear = Math.min(MAX_WEAPON_TIER, tier);
  openLab(sim);
  p.cpu = 'hard';
  sim.wave = 12;
  p.weapons = [{ id: 'katana', tier: gear }, { id: 'kunai', tier: gear }];
  p.abilities[abilitySlot(id)] = { id, tier };
  sim.fillWeapons(p);
  const lab = sim.lab!;
  lab.endless = true;
  for (const [type, n] of [[Z_WALKER, 20], [Z_RUNNER, 5], [Z_SPITTER, 2], [Z_BRUTE, 1]] as const) lab.want[type] = n;
  let lost = 0, alive = seconds;
  for (let t = 0; t < seconds / TICK; t++) {
    sim.step(bots.drive(sim, [{ mx: 0, my: 0, buttons: 0 }]));
    sim.events = [];
    lost += p.stats.maxHp - p.hp;
    if (lost >= p.stats.maxHp && alive === seconds) alive = t * TICK;
    p.hp = p.stats.maxHp;
    p.alive = true;
  }
  return { dealt: p.damage / seconds, lost: (lost * 60) / seconds, alive };
}
await simulation();
for (const id of (['vanish', 'clone'] as const).filter((x) => process.argv.includes(x))) for (let tier = 1; tier <= MAX_ABILITY_TIER; tier++) {
  const all = Array.from({ length: runs }, (_, i) => fight(id, tier, 1000 + i * 7919)), mean = (k: keyof (typeof all)[number]) => Math.round((all.reduce((n, r) => n + r[k], 0) / runs) * 10) / 10;
  console.log(`${id.padEnd(8)} ${tier}  dealt ${mean('dealt')}  lost ${mean('lost')}  alive ${mean('alive')}`);
}
