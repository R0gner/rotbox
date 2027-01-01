/** Explains stats and weapons in numbers a player can use. Takes everything from the formulas of the game. No DOM in here. */
import type { Messages } from './i18n/en';
import {
  addMods, item, rerollFactor, takenFactor, AMBUSH_SECONDS, ARENA, DODGE_MAX, DUEL, REFUND, SECOND_WIND, THORNS, ZOMBIES, Z_WALKER, MIN_COOLDOWN, STAT_FACTOR, STAT_FLAG, STAT_LIMITS, STAT_PERCENT, abilityCooldown, arenaShare, armorFactor, attackRate, characterStats, damageBoost, heated, rarityWeights, weaponAt,
  leechShare, levelPower, zombieDamageScale, zombieHpScale, type ItemId, type Stats, type WeaponId,
  BASE_STATS, isPrize,
} from './sim/content';
import type { Player, Sim } from './sim/sim';

export const number = (t: Messages, v: number, digits = 1) => v.toLocaleString(t.locale, { maximumFractionDigits: digits });
export const percent = (t: Messages, v: number, digits = 0) => `${number(t, v, digits)}${t.locale.startsWith('de') ? ' %' : '%'}`;
/** The value of a stat as it is kept, without a sign for a plus. Good for a change, statLevel() says what somebody has. */
export function statValue(t: Messages, k: keyof Stats, v: number): string {
  if (STAT_FLAG.has(k)) return '';
  if (k === 'regen') return t.shop.perSecond(number(t, v));
  return STAT_PERCENT.has(k) ? percent(t, v, 1) : number(t, v);
}

/** How the stats page sorts them: survival, attack, fire, ammunition and abilities, everything else. Only bulk is not there, it is part of maxHp. A test makes sure that nothing else is missing. */
export const STAT_GROUPS: readonly (readonly (keyof Stats)[])[] = [
  ['maxHp', 'armor', 'taken', 'regen', 'dodge', 'lifesteal', 'thorns', 'secondWind'],
  ['damage', 'ranged', 'melee', 'fire', 'attackSpeed', 'crit', 'knock', 'pierce', 'ambush'],
  ['mire', 'leap', 'refund', 'endless', 'cooldown', 'recharge'],
  ['speed', 'pickup', 'greed', 'luck', 'reroll'],
];
/** base: what the character starts with, change: everything since then, total: what counts in the game. limit: it stops there. */
export interface StatRow { stat: keyof Stats; base: number; change: number; total: number; limit: 'min' | 'max' | null }
/** Without what is left over from adding decimals, and never -0 */
const tidy = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
/** What of a value counts in the game */
export function counted(k: keyof Stats, v: number): Pick<StatRow, 'total' | 'limit'> {
  const { min = -Infinity, max = Infinity } = STAT_LIMITS[k] ?? {}, total = tidy(v);
  if (total >= max) return { total: max, limit: 'max' };
  return total < min ? { total: min, limit: 'min' } : { total, limit: null };
}
export function statRow(k: keyof Stats, { char, stats }: Pick<Player, 'char' | 'stats'>): StatRow {
  const base = characterStats(char)[k];
  return { stat: k, base: tidy(base), change: tidy(stats[k] - base), ...counted(k, stats[k]) };
}
export const statTable = (p: Pick<Player, 'char' | 'stats'>): StatRow[][] => STAT_GROUPS.map((group) => group.map((k) => statRow(k, p)));
/** How much of a stat somebody has. Factors as a share of the normal value, because a difference of nothing says nothing. */
export const statLevel = (t: Messages, k: keyof Stats, v: number): string => (STAT_FACTOR.has(k) ? percent(t, 100 + v, 1) : statValue(t, k, v));

type Buyer = Pick<Player, 'stats' | 'abilities'>;
type Explain = (t: Messages, p: Buyer, wave: number, arena: boolean) => string;

/** For everything that is a factor: how much it differs from 1, and whether it is more */
const versus = (t: Messages, factor: number): [string, boolean] => [percent(t, Math.abs(factor - 1) * 100), factor >= 1];
const chance = (t: Messages, v: number, most = 100) => percent(t, Math.min(most, Math.max(0, v)));
/** Never below nothing, where a negative value has no effect */
const plus = (v: number) => Math.max(0, v);

/** How many zombies a kill counts for */
const worth = (arena: boolean) => (arena ? ARENA.prey : 1);

const EXPLAIN: Record<keyof Stats, Explain> = {
  maxHp: (t, { stats }, wave, arena) => {
    if (arena) return t.effects.maxHp(number(t, stats.maxHp / (armorFactor(stats.armor) * takenFactor(stats.taken)), 0));
    const bite = Math.max(1, ZOMBIES[Z_WALKER]!.damage * zombieDamageScale(wave + 1) * armorFactor(stats.armor) * takenFactor(stats.taken));
    return t.effects.maxHp(number(t, Math.ceil(stats.maxHp / bite)));
  },
  regen: (t, { stats }) => t.effects.regen(number(t, Math.abs(stats.regen) * 60, 0), stats.regen >= 0),
  armor: (t, { stats }, _wave, arena) => {
    const [n, more] = versus(t, armorFactor(stats.armor));
    if (arena && stats.armor > 0) return t.arena.armor(n, versus(t, heated(stats.armor))[0]);
    return t.effects.armor(n, !more || stats.armor === 0);
  },
  speed: (t, { stats }) => t.effects.speed(...versus(t, 1 + stats.speed / 100)),
  damage: (t, { stats }) => t.effects.damage(...versus(t, damageBoost(stats.damage))),
  ranged: (t, { stats }) => t.effects.ranged(...versus(t, damageBoost(stats.ranged))),
  melee: (t, { stats }) => t.effects.melee(...versus(t, damageBoost(stats.melee))),
  fire: (t, { stats }) => t.effects.fire(...versus(t, damageBoost(stats.fire))),
  mire: (t, { stats }) => t.effects.mire(percent(t, counted('mire', stats.mire).total)),
  leap: (t, { stats }) => t.effects.leap(number(t, counted('leap', stats.leap).total)),
  attackSpeed: (t, { stats }) => t.effects.attackSpeed(...versus(t, attackRate(stats.attackSpeed))),
  crit: (t, { stats }) => t.effects.crit(chance(t, stats.crit)),
  cooldown: (t, { stats, abilities }) => {
    const [utility, special] = abilities.map((a) => `${t.abilities[a.id].name} ${t.shop.seconds(number(t, abilityCooldown(a.id, a.tier, stats.cooldown)))}`);
    // The rate is the inverse of the waiting time, so this is exactly the value of the stat
    return t.effects.cooldown(...versus(t, 1 + counted('cooldown', stats.cooldown).total / 100), utility!, special!);
  },
  lifesteal: (t, { stats }, wave, arena) => t.effects.lifesteal(number(t, arena ? plus(stats.lifesteal) : plus(stats.lifesteal) * 10 * leechShare(wave + 1))),
  pickup: (t, { stats }) => t.effects.pickup(...versus(t, 1 + stats.pickup / 100)),
  greed: (t, { stats }) => t.effects.greed(...versus(t, 1 + stats.greed / 100)),
  luck: (t, { stats }, wave) => {
    const weights = rarityWeights(wave, stats.luck), all = weights.reduce((a, b) => a + b, 0);
    const [, rare, epic, legendary] = weights.map((w) => percent(t, (w / all) * 100));
    return t.effects.luck(rare!, epic!, legendary!);
  },
  knock: (t, { stats }) => t.effects.knock(...versus(t, 1 + stats.knock / 100)),
  pierce: (t, { stats }) => t.effects.pierce(number(t, plus(stats.pierce))),
  endless: (t, { stats }) => t.effects.endless(stats.endless > 0),
  dodge: (t, { stats }) => t.effects.dodge(chance(t, stats.dodge, DODGE_MAX)),
  thorns: (t, { stats }, wave, arena) => t.effects.thorns(arena ? percent(t, DUEL.thorns * plus(stats.thorns)) : number(t, (THORNS.damage * zombieHpScale(wave + 1) * plus(stats.thorns)) / 100, 0)),
  ambush: (t, { stats }) => t.effects.ambush(percent(t, plus(stats.ambush)), number(t, AMBUSH_SECONDS)),
  recharge: (t, { stats }, _wave, arena) => t.effects.recharge(percent(t, Math.min(100, plus(stats.recharge) * worth(arena)), 1)),
  refund: (t, { stats }, _wave, arena) => t.effects.refund(chance(t, stats.refund * worth(arena)), percent(t, REFUND * 100)),
  secondWind: (t, { stats }) => t.effects.secondWind(number(t, plus(stats.secondWind)), number(t, stats.maxHp * SECOND_WIND.health, 0)),
  bulk: (t, { stats }) => t.effects.bulk(...versus(t, 1 + stats.bulk / 100)),
  taken: (t, { stats }) => t.effects.taken(...versus(t, takenFactor(stats.taken))),
  reroll: (t, { stats }) => t.effects.reroll(...versus(t, rerollFactor(stats.reroll))),
};
/** wave: the one that was just finished. In the arena t has to be the words of the arena. */
export const explain = (t: Messages, k: keyof Stats, p: Buyer, wave: number, arena = false): string => EXPLAIN[k](t, p, wave, arena);

/** The stats after buying an item, what only lasts for a wave included, with the same limits as Sim.giveItem */
export function statsWith(stats: Stats, id: ItemId): Stats {
  const after = { ...stats }, { mods, next } = item(id);
  addMods(after, mods);
  if (next) addMods(after, next);
  return after;
}

/** In the arena: the share of their damage that gets through to others. In a shop that of the next round. undefined: against zombies */
export const shareOf = (sim: Sim, p: Player): number | undefined => (sim.arena ? arenaShare(p.char, sim.headcount, sim.wave + (sim.phase === 'shop' ? 1 : 0)) : undefined);
/** One attack, attacks per second and damage per second on a single target, critical hits included, without reloading. share: of the damage that gets through, see arenaShare */
export function weaponPower(id: WeaponId, tier: number, stats: Stats, share = 1): { hit: number; pellets: number; rate: number; dps: number } {
  const d = weaponAt(id, tier), pellets = d.pellets ?? 1;
  // Out of a crate, and the same for everybody
  if (isPrize(id)) stats = BASE_STATS;
  const hit = share * d.damage * levelPower(id, tier) * damageBoost(stats.damage) * damageBoost(d.kind === 'ranged' ? stats.ranged : stats.melee);
  const rate = 1 / Math.max(MIN_COOLDOWN, (d.cooldown + (d.draw ?? 0)) / attackRate(stats.attackSpeed));
  return { hit, pellets, rate, dps: hit * pellets * rate * (1 + Math.min(1, plus(stats.crit) / 100)) };
}
