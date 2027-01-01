/** Which offers of the shop are of any use to a player. The server refuses the others, the shop greys them out. */
import { BURN, BURNS, DODGE_MAX, KINDLED, LEAP_MOST, MIRE_MOST, WARMS, REROLL_LEAST, damageBoost, isPrize, isGood, item, WEAPONS, fits, weapon, type AbilityId, type ItemId, type Stats, type WeaponDef, type WeaponId } from './content';
import { rulesOf } from './levels';
import { rungOf } from './rung';
import type { Player } from './sim';

/** The player has such a weapon, or can get one */
const canCarry = (p: Player, is: (d: WeaponDef) => boolean) =>
  p.weapons.some((w) => is(weapon(w.id))) || (Object.keys(WEAPONS) as WeaponId[]).some((id) => is(weapon(id)) && (fits(p.char, 0, id) || fits(p.char, 1, id)));
const knows = (p: Player, ...ids: AbilityId[]) => p.abilities.some((a) => ids.includes(a.id));
const inBurn = (id: WeaponId | AbilityId) => Object.hasOwn(BURN, id);
/** What of their own sets others alight, so that fire damage is worth something. A spark now and then, like that of some late levels, does not count, and neither does what only burns from its next level on. */
export const burning = ({ weapons, abilities, aside }: Pick<Player, 'weapons' | 'abilities'> & Partial<Pick<Player, 'aside'>>): (Player['weapons'][number] | Player['abilities'][number])[] => [
  ...(aside?.weapons ?? weapons).filter((w) => !isPrize(w.id) && (inBurn(w.id) || rulesOf(w.id, rungOf(w)).fiery)), ...abilities.filter((a) => inBurn(a.id) && BURNS[a.id]?.[a.tier - 1] !== 0),
];
const lights = (p: Player) => burning(p).length > 0 || canCarry(p, (d) => d.cat === 'fire' || d.cat === 'wire');
/** An item for those who play with fire, and for nobody else */
export const isFiery = (id: ItemId): boolean => { const { mods } = item(id); return !!(mods.fire || mods.mire || mods.leap); };
/** How much of what this does is burning right now, with the fire damage somebody has already. ranged and melee are left out, they grow the other part. */
function share(p: Player, { id, tier }: ReturnType<typeof burning>[number]): number {
  const all = BURNS[id], plain = all ? all[Math.min(all.length, tier) - 1]! : KINDLED, hot = plain * damageBoost(p.stats.fire);
  return hot / (hot + 1 - plain);
}
/** How much more damage one of their things does with so much more fire damage, 0.1 = 10 % more of everything it does */
export const warmer = (p: Player, thing: ReturnType<typeof burning>[number], fire: number): number => share(p, thing) * (damageBoost(p.stats.fire + fire) / damageBoost(p.stats.fire) - 1);
/** An ability does about so much less than a weapon, as long as nobody has used either */
const ABILITY = 0.1;
/** The same for everything a player does, by what each of their things has done in this run */
export function ablaze(p: Player): number {
  const done = (id: WeaponId | AbilityId) => p.total.by[id]?.damage ?? 0, things = [...(p.aside?.weapons ?? p.weapons), ...p.abilities], any = things.some((g) => done(g.id) > 0);
  const counts = (id: WeaponId | AbilityId) => (any ? done(id) : Object.hasOwn(WEAPONS, id) ? 1 : ABILITY), all = things.reduce((n, g) => n + counts(g.id), 0);
  return burning(p).reduce((n, g) => n + counts(g.id) * share(p, g), 0) / (all || 1);
}
/** How many lots an item has among the others of its rarity: one, for fire up to three, and none where it would do next to nothing */
export function kindling(p: Player, id: ItemId): number {
  if (!isFiery(id)) return 1;
  if (!burning(p).length || !helps(p, { kind: 'item', id })) return 0;
  const { fire, leap } = item(id).mods as Partial<Stats>, part = ablaze(p), { stats } = p;
  if (fire && part * (damageBoost(stats.fire + fire) / damageBoost(stats.fire) - 1) < WARMS.damage) return 0;
  if (leap && part < WARMS.leap) return 0;
  return Math.min(3, Math.max(1, Math.round(part * 4)));
}
const usesAmmo = (p: Player) => p.stats.endless <= 0 && canCarry(p, (d) => !!d.feed);

/** When more of a stat helps. Those that are missing here always do. */
const HELPS: Partial<Record<keyof Stats, (p: Player) => boolean>> = {
  ranged: (p) => knows(p, 'turret') || canCarry(p, (d) => d.kind === 'ranged'),
  melee: (p) => knows(p, 'knives', 'ram') || canCarry(p, (d) => d.kind === 'melee'),
  fire: lights,
  mire: (p) => lights(p) && p.stats.mire < MIRE_MOST,
  leap: (p) => lights(p) && p.stats.leap < LEAP_MOST,
  pierce: (p) => canCarry(p, (d) => d.kind === 'ranged' && !d.flame && !d.blast && d.pierce! < 90),
  endless: usesAmmo,
  refund: (p) => usesAmmo(p) && p.stats.refund < 100,
  crit: (p) => p.stats.crit < 100,
  dodge: (p) => p.stats.dodge < DODGE_MAX,
  reroll: (p) => p.stats.reroll > REROLL_LEAST,
};

/** Nobody lends anything to somebody who already gives away so many percent of their coins */
const MOST_DEBT = -48;

type Ware = { kind: 'item'; id: ItemId } | { kind: 'weapon'; id: WeaponId };
/** One effect that helps is enough. What an item takes away does not matter here. */
export function helps(p: Player, o: Ware): boolean {
  switch (o.kind) {
    case 'item': {
      const { mods, next, grows, wins, coins } = item(o.id), all = [mods, next, grows, wins?.mods].flatMap((m) => Object.entries(m ?? {}) as [keyof Stats, number][]);
      return !!wins?.coins || (!!coins && p.stats.greed > MOST_DEBT) || all.some(([k, n]) => isGood(k, n) && (HELPS[k]?.(p) ?? true));
    }
    // What somebody has already gets better by its levels, see learning.ts
    case 'weapon': return !p.weapons.some((w) => w.id === o.id) && (fits(p.char, 0, o.id) || fits(p.char, 1, o.id));
  }
}
