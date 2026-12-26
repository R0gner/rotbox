/**
 * Measures what every level of a weapon or a special does in the hands of a good computer player. Usage, from the root of the repository:
 *   npx vite build --ssr tools/levels/measure.ts --outDir dist-levels --logLevel error && node dist-levels/server.mjs pistol sword turret
 * --seconds 40, --runs 4   how long and how often everything is played
 * --json                   one line per level, --write adds them to tools/levels/baseline.json
 *
 *   crowd   damage per second without overkill, in a crowd that is always filled up again, and what it costs in health per minute
 *   single  damage per second to one boss that does not die
 *   power   both together: the root of crowd times single, so twice as much against many and half as much against one is the same
 *
 * baseline.json holds what the levels did before they got forms of their own. A level should stay within 10 % of it, see docs/levels.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Bots } from '../../src/sim/bot';
import { ABILITIES, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, Z_BLOATER, Z_BOSS, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, abilitySlot, type AbilityId, type WeaponId } from '../../src/sim/content';
import { openLab } from '../../src/sim/lab';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, TICK } from '../../src/sim/sim';
import { arg } from '../strategies/options';

const FILE = 'tools/levels/baseline.json';
const seconds = Number(arg('seconds', '40')), runs = Number(arg('runs', '4'));
/** Structures are measured by themselves: two of them stand next to somebody who does nothing, and neither falls. Otherwise only the bot is measured. */
const STANDS: readonly (WeaponId | AbilityId)[] = ['turret'];
export interface Measured { crowd: number; single: number; lost: number }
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

export function measure(id: WeaponId | AbilityId, tier: number): Measured {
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
const found: typeof known = {};
for (const id of wish.length ? all.filter((x) => wish.includes(x)) : all) {
  const most = id in WEAPONS ? MAX_WEAPON_TIER : MAX_ABILITY_TIER;
  found[id] = Array.from({ length: most }, (_, i) => measure(id, i + 1));
  found[id].forEach((m, i) => {
    const old = known[id]?.[i], change = (now: number, before?: number) => (before ? ` (${now >= before ? '+' : ''}${Math.round((now / before - 1) * 100)}%)` : '');
    console.log(args.includes('--json') ? JSON.stringify({ id, tier: i + 1, ...m }) : `${id.padEnd(11)} ${i + 1}  power ${power(m)}${change(power(m), old && power(old))}  crowd ${m.crowd}${change(m.crowd, old?.crowd)}  single ${m.single}${change(m.single, old?.single)}  lost ${m.lost}${change(m.lost, old?.lost)}`);
  });
}
if (args.includes('--write')) {
  const rows = Object.entries({ ...known, ...found }).map(([id, levels]) => `  "${id}": ${JSON.stringify(levels)}`);
  writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
}
