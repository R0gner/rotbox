/**
 * Levels of the own gear. A weapon gets experience by being used, enough of it unlocks the next level, and coins buy that in any shop
 * after it. Abilities and tools need no experience. Neither does anything in the arena, which is too short for it. Numbers in LEARN in content.ts.
 *
 * Experience is counted up over the whole run and stays with the weapon. So nothing is lost for whoever has to save up for a level first.
 */
import { ARRIVAL, LEARN, MAX_ABILITY_TIER, MAX_WEAPON_TIER, abilityLevelPrice, learnPay, priceScale, upgradePrice, weapon, zombieDamageScale, type AbilityId, type WeaponId } from './content';
import { ownArms } from './crates';
import type { Player, Sim } from './sim';
import { SOURCES } from './tally';

/** A weapon somebody carries. xp: left out while it has no more than its level takes */
export interface Arm { id: WeaponId; tier: number; xp?: number }

/** Experience that a level takes */
export const needOf = (tier: number): number => LEARN.needs[Math.min(tier, MAX_WEAPON_TIER) - 1]!;
/** Whatever comes at a level has the experience for it */
export const xpOf = ({ tier, xp = 0 }: Arm): number => Math.max(xp, needOf(tier));
/** Tools can always be made better, like abilities */
const learns = (id: WeaponId): boolean => weapon(id).kind !== 'tool';
/** How far a weapon is on its way to the next level, 0..1. At 1 that can be bought. The last one has none. */
export const progress = (w: Arm): number =>
  !hasNext(w) ? 1 : Math.min(1, (xpOf(w) - needOf(w.tier)) / (needOf(w.tier + 1) - needOf(w.tier)));

/** Whether it learns anything that is still to come */
export const hasNext = (w: Arm): boolean => learns(w.id) && w.tier < MAX_WEAPON_TIER;
/** The level that its experience is enough for */
export const learntTier = (w: Arm): number => (learns(w.id) ? LEARN.needs.filter((n) => xpOf(w) >= n).length : MAX_WEAPON_TIER);

/** What of the experience of a wave this share of the work brings, 0..1. LEARN.enough brings all of it, and the first zombies teach the most: so whoever changes between two weapons learns both. */
export const lesson = (share: number): number => Math.sqrt(Math.min(1, share / LEARN.enough));
/** Somebody has done this share of the work of one player in this wave with a weapon */
export function practise(sim: Sim, p: Player, source: number, share: number): void {
  if (sim.arena || sim.lab || sim.replica || !(share > 0)) return;
  const id = SOURCES[source], { weapons } = ownArms(p), slot = weapons[0].id === id ? 0 : weapons[1].id === id ? 1 : -1;
  if (slot < 0 || !learns(weapons[slot as 0 | 1].id)) return;
  const w = weapons[slot as 0 | 1], before = p.used[slot as 0 | 1]!, now = before + share;
  p.used[slot as 0 | 1] = now;
  w.xp = xpOf(w) + learnPay(sim.wave) * (lesson(now) - lesson(before));
}
/** A shield has kept this much damage away */
export const parried = (sim: Sim, p: Player, source: number, damage: number): void =>
  practise(sim, p, source, LEARN.block * (1 + damage / zombieDamageScale(sim.wave) / LEARN.bite));

/** Experience that usual use would have brought in so many waves: for whoever joins later, and for runs from before there was any */
export function usualXp(waves: number): number {
  let xp = 0;
  for (let w = 1; w <= waves; w++) xp += learnPay(w) * LEARN.usual;
  return xp;
}

/** The level at which new weapons come after this wave */
export const arrivalTier = (wave: number): number => ARRIVAL.from.filter((w) => wave >= w).length;

// ── Buying ─────────────────────────────────────────────────────────

/** Where the next level goes: 0 and 1 are the weapons, 2 and 3 the abilities */
export type Place = 0 | 1 | 2 | 3;
export const PLACES: readonly Place[] = [0, 1, 2, 3];
export type Gear = ({ kind: 'weapon' } & Arm) | { kind: 'ability'; id: AbilityId; tier: number };
export const gearAt = (p: Player, place: Place): Gear => (place < 2 ? { kind: 'weapon', ...p.weapons[place as 0 | 1] } : { kind: 'ability', ...p.abilities[(place - 2) as 0 | 1] });

/** perfect: there is no further level. locked: it has to be used for longer */
export type Standing = 'open' | 'locked' | 'perfect';
export function standing(sim: Sim, g: Gear): Standing {
  if (g.tier >= (g.kind === 'weapon' ? MAX_WEAPON_TIER : MAX_ABILITY_TIER)) return 'perfect';
  return g.kind === 'ability' || sim.arena || progress(g) >= 1 ? 'open' : 'locked';
}
/** What the next level costs in this shop */
export const levelPrice = (sim: Sim, g: Gear): number =>
  Math.round(g.kind === 'ability' ? abilityLevelPrice(g.id, g.tier, sim.wave, !!sim.arena) : weapon(g.id).price * priceScale(sim.wave) * upgradePrice(g.tier));
export const canLevel = (sim: Sim, p: Player, place: Place): boolean => {
  const g = gearAt(p, place);
  return standing(sim, g) === 'open' && p.money >= levelPrice(sim, g);
};
