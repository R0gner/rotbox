/**
 * Measures what every level of a weapon or a special does in the hands of a good computer player. Usage, from the root of the repository:
 *   npx vite build --ssr tools/levels/measure.ts --outDir dist-levels --logLevel error && node dist-levels/server.mjs pistol sword turret
 * --seconds 40, --runs 4   how long and how often everything is played
 * --forms                  how often what only levels have was seen, for those in the hands of a knight
 * --json                   one line per level, --write adds them to tools/levels/baseline.json
 *
 *   crowd   damage per second without overkill, in a crowd that is always filled up again, and what it costs in health per minute
 *   single  damage per second to one boss that does not die
 *   power   both together: the root of crowd times single, so twice as much against many and half as much against one is the same
 *
 * What a knight carries for the other hand is no weapon of its own. Shields, bash and taunt are measured in the hands of a whole
 * knight with a sword of the same level, spitters in the crowd and a friend at their side who fights with a pistol:
 *   kept    damage per minute that shield and armour kept away from the knight, with what got through as lost
 *   mate    damage per minute the friend had to take
 *   stops   how many of the crowd are stunned at any moment
 *
 * baseline.json holds what the levels did before they got forms of their own. A level should stay within 10 % of it, see docs/levels.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Bots } from '../../src/sim/bot';
import { ABILITIES, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, Z_BLOATER, Z_BOSS, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, abilitySlot, type AbilityId, type WeaponId } from '../../src/sim/content';
import { KITS } from '../../src/sim/kits';
import { openLab } from '../../src/sim/lab';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, TICK, type Player } from '../../src/sim/sim';
import { SOURCE, from } from '../../src/sim/tally';
import { arg, simulation } from '../strategies/options';

const FILE = 'tools/levels/baseline.json';
const seconds = Number(arg('seconds', '40')), runs = Number(arg('runs', '4'));
/** Structures are measured by themselves: two of them stand next to somebody who does nothing, and neither falls. Otherwise only the bot is measured. */
const STANDS: readonly (WeaponId | AbilityId)[] = ['turret'];
/** Whatever only makes sense together with a sword */
const KNIGHTLY: readonly (WeaponId | AbilityId)[] = ['buckler', 'kite', 'spiked', 'tower', 'bash', 'taunt'];
export interface Measured { crowd: number; single: number; lost: number; kept?: number; mate?: number; stops?: number }
const power = (m: Measured) => Math.round(Math.sqrt(m.crowd * m.single) * 10) / 10;

function play(id: WeaponId | AbilityId, tier: number, seed: number, crowd: boolean): { damage: number; lost: number } {
  const sim = new Sim(seed, 1), p = sim.players[0]!, bots = new Bots(seed), armed = id in WEAPONS, stands = STANDS.includes(id);
  openLab(sim);
  p.cpu = 'hard';
  sim.wave = 14;
  if (armed) p.weapons = [{ id: id as WeaponId, tier }, { id: id as WeaponId, tier }];
  else p.abilities[abilitySlot(id as AbilityId)] = { id: id as AbilityId, tier };
  sim.fillWeapons(p);
  const lab = sim.lab!;
  lab.endless = true;
  // With nobody else fighting there would be nobody to raise
  if (id === 'raise') lab.graves = [[Z_WALKER, 6], [Z_RUNNER, 3], [Z_SPITTER, 1], [Z_BLOATER, 1], [Z_BRUTE, 1]];
  lab.want[Z_WALKER] = crowd ? 24 : 0;
  lab.want[Z_RUNNER] = crowd ? 6 : 0;
  lab.want[Z_BRUTE] = crowd ? 2 : 0;
  lab.want[Z_BOSS] = crowd ? 0 : 1;
  let lost = 0;
  for (let t = 0; t < seconds / TICK; t++) {
    // Only one weapon at a time, and nothing but an ability when that is measured
    p.ammo[1] = 0;
    if (stands) {
      p.abilityCd[abilitySlot(id as AbilityId)] = 0;
      for (const u of sim.units) u.hp = u.max;
      sim.step([{ mx: 0, my: 0, ax: t % 2 ? 1 : -1, ay: 0, buttons: t % 60 < 2 && sim.units.length < 2 ? (abilitySlot(id as AbilityId) ? BTN_ABILITY2 : BTN_ABILITY1) : 0 }]);
    } else {
      const [input] = bots.drive(sim, [{ mx: 0, my: 0, buttons: 0 }]);
      const others = BTN_PRIMARY | BTN_SECONDARY;
      sim.step([armed ? input! : { ...input!, buttons: input!.buttons & ~others }]);
    }
    sim.events = [];
    if (!crowd) sim.zhp.fill(1e7, 0, sim.zn);
    lost += Math.max(0, p.stats.maxHp - p.hp);
    p.hp = p.stats.maxHp;
  }
  return { damage: lab.damage / seconds, lost: (lost * 60) / seconds };
}

/** Form events per minute */
const seen = new Map<string, number>();
/** A knight with a sword of the same level. What is not measured stays at level I. */
function fight(id: WeaponId | AbilityId, tier: number, seed: number, crowd: boolean): Required<Omit<Measured, 'single'>> {
  const sim = new Sim(seed, 2, { characters: ['knight', 'survivor'] }), [p, mate] = sim.players as [Player, Player], bots = new Bots(seed);
  openLab(sim);
  p.cpu = mate.cpu = 'hard';
  sim.wave = 14;
  p.weapons = [{ id: 'sword', tier: Math.min(MAX_WEAPON_TIER, tier) }, { id: id in WEAPONS ? id as WeaponId : 'buckler', tier: id in WEAPONS ? tier : 1 }];
  if (id in ABILITIES) p.abilities[abilitySlot(id as AbilityId)] = { id: id as AbilityId, tier };
  sim.fillWeapons(p);
  KITS.knight!.wave!(sim, p);
  const lab = sim.lab!, many: readonly (readonly [number, number])[] = [[Z_WALKER, 24], [Z_RUNNER, 6], [Z_SPITTER, 4], [Z_BRUTE, 2]];
  lab.endless = true;
  if (crowd) for (const [type, n] of many) lab.want[type] = n;
  else lab.want[Z_BOSS] = 1;
  const sum = { lost: 0, kept: 0, mate: 0, stops: 0 };
  for (let t = 0; t < seconds / TICK; t++) {
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    if (crowd) for (const e of sim.events) if (e.t === 'form' && e.of === id) seen.set(`${id} ${tier}: ${e.kind}`, (seen.get(`${id} ${tier}: ${e.kind}`) ?? 0) + 60 / seconds / runs);
    sim.events = [];
    if (!crowd) sim.zhp.fill(1e7, 0, sim.zn);
    for (let i = 0; i < sim.zn; i++) if (sim.zstun[i]! > 0) sum.stops++;
    sum.lost += Math.max(0, p.stats.maxHp - p.hp);
    sum.mate += Math.max(0, mate.stats.maxHp - mate.hp);
    for (const o of sim.players) { o.hp = o.stats.maxHp; o.alive = true; }
  }
  sum.kept = from(p.round, SOURCE[p.weapons[1].id]).hits;
  const minute = 60 / seconds;
  return { crowd: p.damage / seconds, lost: sum.lost * minute, kept: sum.kept * minute, mate: sum.mate * minute, stops: sum.stops / (seconds / TICK) };
}
function measureKnight(id: WeaponId | AbilityId, tier: number): Measured {
  const all = Array.from({ length: runs }, (_, i) => fight(id, tier, 1000 + i * 7919, true)), alone = Array.from({ length: runs }, (_, i) => fight(id, tier, 1000 + i * 7919, false));
  const mean = (rows: typeof all, k: keyof (typeof all)[number]) => Math.round((rows.reduce((n, r) => n + r[k], 0) / runs) * 10) / 10;
  return { crowd: mean(all, 'crowd'), single: mean(alone, 'crowd'), lost: mean(all, 'lost'), kept: mean(all, 'kept'), mate: mean(all, 'mate'), stops: mean(all, 'stops') };
}

export function measure(id: WeaponId | AbilityId, tier: number): Measured {
  if (KNIGHTLY.includes(id)) return measureKnight(id, tier);
  const mean = (crowd: boolean) => {
    const all = Array.from({ length: runs }, (_, i) => play(id, tier, 1000 + i * 7919, crowd));
    return { damage: all.reduce((n, r) => n + r.damage, 0) / runs, lost: all.reduce((n, r) => n + r.lost, 0) / runs };
  };
  const crowd = mean(true), single = mean(false), short = (v: number) => Math.round(v * 10) / 10;
  return { crowd: short(crowd.damage), single: short(single.damage), lost: short(crowd.lost) };
}

const args = process.argv.slice(2), values = new Set(['seconds', 'runs'].map((n) => args[args.indexOf(`--${n}`) + 1]).filter((_, i) => args.includes(`--${['seconds', 'runs'][i]}`)));
const wish = args.filter((a) => !a.startsWith('--') && !values.has(a));
const all = [...Object.keys(WEAPONS), ...Object.keys(ABILITIES)] as (WeaponId | AbilityId)[];
let known: Record<string, Measured[]> = {};
try { known = JSON.parse(readFileSync(FILE, 'utf8')) as typeof known; } catch { /* the first time */ }
await simulation();
const found: typeof known = {};
for (const id of wish.length ? all.filter((x) => wish.includes(x)) : all) {
  const most = id in WEAPONS ? MAX_WEAPON_TIER : MAX_ABILITY_TIER;
  found[id] = Array.from({ length: most }, (_, i) => measure(id, i + 1));
  found[id].forEach((m, i) => {
    const old = known[id]?.[i], change = (now: number, before?: number) => (before ? ` (${now >= before ? '+' : ''}${Math.round((now / before - 1) * 100)}%)` : '');
    console.log(args.includes('--json') ? JSON.stringify({ id, tier: i + 1, ...m }) : `${id.padEnd(11)} ${i + 1}  power ${power(m)}${change(power(m), old && power(old))}  crowd ${m.crowd}${change(m.crowd, old?.crowd)}  single ${m.single}${change(m.single, old?.single)}  lost ${m.lost}${change(m.lost, old?.lost)}${m.stops === undefined ? '' : `  kept ${m.kept}${change(m.kept!, old?.kept)}  mate ${m.mate}${change(m.mate!, old?.mate)}  stops ${m.stops}${change(m.stops, old?.stops)}`}`);
  });
}
if (args.includes('--forms')) for (const [what, n] of [...seen].sort()) console.log(what, Math.round(n * 10) / 10);
if (args.includes('--write')) {
  const rows = Object.entries({ ...known, ...found }).map(([id, levels]) => `  "${id}": ${JSON.stringify(levels)}`);
  writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
}
