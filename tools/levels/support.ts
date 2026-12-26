/**
 * What the things of a builder and a medic are worth to the whole character, in a crowd that never ends. Usage:
 *   npx vite build --ssr tools/levels/support.ts --outDir dist-levels --logLevel error && node dist-levels/server.mjs trap wall --runs 8
 * Only the one that is measured goes up, everything else stays at level II. all: everything goes up together.
 * --mate     a survivor with a pistol fights along, for what is meant for friends
 * --brain easy  how good the players are: hard if left out
 *
 *   dealt   damage per second without overkill, of everybody
 *   own     share of it that this thing did
 *   lost    health lost per minute, per player. What is healed does not count against it.
 *   healed  health per minute out of packs
 *   alive   seconds until the first one falls, at most --seconds
 */
import { Bots, type BotSkill } from '../../src/sim/bot';
import { ABILITIES, MAX_ABILITY_TIER, MAX_WEAPON_TIER, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, type CharacterId } from '../../src/sim/content';
import { openLab } from '../../src/sim/lab';
import { Sim, TICK } from '../../src/sim/sim';
import type { Source } from '../../src/sim/tally';
import { arg, simulation } from '../strategies/options';

const THINGS = { hammer: 'builder', trap: 'builder', hop: 'builder', wall: 'builder', builder: 'builder', defib: 'medic', medpack: 'medic', adrenaline: 'medic', medic: 'medic' } as const satisfies Record<string, CharacterId>;
type Thing = keyof typeof THINGS;
const seconds = Number(arg('seconds', '60')), runs = Number(arg('runs', '8')), mate = process.argv.includes('--mate'), brain = arg('brain', 'hard') as BotSkill;

function fight(id: Thing, tier: number, seed: number) {
  const char = THINGS[id], sim = new Sim(seed, mate ? 2 : 1, { characters: mate ? [char, 'survivor'] : [char] }), p = sim.players[0]!, bots = new Bots(seed), all = id === char;
  openLab(sim);
  sim.wave = 12;
  for (const o of sim.players) {
    o.cpu = brain;
    const level = (thing: string, most: number) => Math.min(most, o === p && (all || thing === id) ? tier : 2);
    o.weapons = o.weapons.map((w) => ({ ...w, tier: level(w.id, MAX_WEAPON_TIER) })) as typeof o.weapons;
    if (o === p) o.abilities = o.abilities.map((a) => ({ ...a, tier: level(a.id, MAX_ABILITY_TIER) })) as typeof o.abilities;
    sim.fillWeapons(o);
  }
  const lab = sim.lab!;
  lab.endless = true;
  for (const [type, n] of [[Z_WALKER, 16], [Z_RUNNER, 4], [Z_SPITTER, 1], [Z_BRUTE, 1]] as const) lab.want[type] = n * (mate ? 1.5 : 1) | 0;
  let lost = 0, healed = 0, alive = seconds;
  for (let t = 0; t < seconds / TICK; t++) {
    const before = sim.players.map((o) => o.hp);
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    for (const e of sim.events) if (e.t === 'healed') healed += e.hp;
    sim.events = [];
    sim.players.forEach((o, i) => {
      lost += Math.max(0, before[i]! - Math.max(0, o.hp));
      if (o.alive) return;
      alive = Math.min(alive, t * TICK);
      o.alive = true;
      o.hp = o.stats.maxHp;
      o.invuln = 1;
    });
  }
  const dealt = sim.players.reduce((n, o) => n + o.damage, 0), own = (p.round.by as Partial<Record<Source, { damage: number }>>)[id as Source]?.damage ?? 0;
  return { dealt: dealt / seconds, own: own / seconds, lost: (lost * 60) / seconds / sim.players.length, healed: ((healed + sim.players.reduce((n, o) => n + o.round.medkit, 0)) * 60) / seconds / 2, alive };
}
await simulation();
for (const id of (Object.keys(THINGS) as Thing[]).filter((x) => process.argv.slice(2).includes(x))) {
  const most = id in ABILITIES || id === THINGS[id] ? MAX_ABILITY_TIER : MAX_WEAPON_TIER;
  for (let tier = 1; tier <= most; tier++) {
    const list = Array.from({ length: runs }, (_, i) => fight(id, tier, 1000 + i * 7919)), mean = (k: keyof (typeof list)[number]) => (list.reduce((n, r) => n + r[k], 0) / runs).toFixed(1);
    console.log(`${id.padEnd(10)} ${tier}  dealt ${mean('dealt').padStart(6)}  own ${mean('own').padStart(6)}  lost ${mean('lost').padStart(6)}  healed ${mean('healed').padStart(6)}  alive ${mean('alive')}`);
  }
}
