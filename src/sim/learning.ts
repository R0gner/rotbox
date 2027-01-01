/**
 * Levels of the own gear. A weapon or an ability gets experience by being used, enough of it unlocks the next level, and coins buy that in
 * any shop after it. Tools need no experience. Neither does anything in the arena, which is too short for it. Numbers in LEARN in content.ts.
 *
 * A weapon learns by its share of the work. Many abilities do no damage, so what counts for them is how much of the wave they spend
 * recharging: a dash has to be used several times for that, a turret once, and items that recharge faster change nothing about it.
 * One that was not needed for a while catches up when it is.
 *
 * Experience is counted up over the whole run and stays with what has learnt it. So nothing is lost for whoever has to save up for a level first.
 */
import { ARRIVAL, LEARN, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, WORK, abilityCooldown, abilityLevelPrice, learnPay, priceScale, upgradePrice, waveSpawnSeconds, weapon, zombieDamageScale, type AbilityId, type Held, type WeaponId } from './content';
import { ownArms } from './crates';
import type { Player, Sim } from './sim';
import { SOURCES } from './tally';

/** A weapon somebody carries. xp: left out while it has no more than its level takes */
export interface Arm extends Held { xp?: number }
/** The same for an ability */
export interface Skill { id: AbilityId; tier: number; xp?: number }
type Learner = Arm | Skill;

const isWeapon = (id: Learner['id']): id is WeaponId => id in WEAPONS;
const needsOf = (id: Learner['id']): readonly number[] => (isWeapon(id) ? LEARN.needs : LEARN.abilities);
const mostOf = (id: Learner['id']): number => (isWeapon(id) ? MAX_WEAPON_TIER : MAX_ABILITY_TIER);
/** Experience that a level takes */
export const needOf = (id: Learner['id'], tier: number): number => needsOf(id)[Math.min(tier, mostOf(id)) - 1]!;
/** Whatever comes at a level has the experience for it */
export const xpOf = ({ id, tier, xp = 0 }: Learner): number => Math.max(xp, needOf(id, tier));
/** Tools can always be made better */
const learns = (id: Learner['id']): boolean => !isWeapon(id) || weapon(id).kind !== 'tool';
/** How far something is on its way to the next level, 0..1. At 1 that can be bought. The last one has none. */
export const progress = (w: Learner): number =>
  !hasNext(w) ? 1 : Math.min(1, (xpOf(w) - needOf(w.id, w.tier)) / (needOf(w.id, w.tier + 1) - needOf(w.id, w.tier)));

/** Whether it learns anything that is still to come */
export const hasNext = (w: Learner): boolean => learns(w.id) && w.tier < mostOf(w.id);
/** The level that its experience is enough for */
export const learntTier = (w: Learner): number => (learns(w.id) ? needsOf(w.id).filter((n) => xpOf(w) >= n).length : mostOf(w.id));

/** What of the experience of a wave this share brings, 0..1. LEARN.enough brings all of it, and the beginning teaches the most: so whoever changes between two weapons learns both, and an ability that was needed only once has learnt something. */
export const lesson = (share: number): number => Math.sqrt(Math.min(1, share / LEARN.enough));
/** Experience that this part of a wave brings, 0..1. An ability that is behind usual use learns up to twice as much, until it has caught up: whoever keeps one for the right moment does not have to press it without a reason. */
export function earns(w: Learner, wave: number, part: number): number {
  const xp = learnPay(wave) * part;
  return isWeapon(w.id) ? xp : xp + Math.min(xp, Math.max(0, usualXp(wave - 1) - xpOf(w)));
}
/** More of this wave has been done with what is at this place */
function learn(sim: Sim, p: Player, place: Place, w: Learner, share: number): void {
  const before = p.used[place], now = before + share;
  p.used[place] = now;
  w.xp = xpOf(w) + earns(w, sim.wave, lesson(now) - lesson(before));
}
/** Somebody has done this share of the work of one player in this wave with a weapon */
export function practise(sim: Sim, p: Player, source: number, share: number): void {
  if (sim.arena || sim.lab || sim.replica || !(share > 0)) return;
  const id = SOURCES[source], { weapons } = ownArms(p), slot = weapons[0].id === id ? 0 : weapons[1].id === id ? 1 : -1;
  if (slot < 0 || !learns(weapons[slot as 0 | 1].id)) return;
  learn(sim, p, slot as 0 | 1, weapons[slot as 0 | 1], share);
}
/** Somebody has used an ability, or has had seconds of use from one of those in WORK. After the last zombie that teaches nothing more. */
export function train(sim: Sim, p: Player, slot: 0 | 1, seconds?: number): void {
  if (sim.arena || sim.lab || sim.replica || sim.phase !== 'wave') return;
  const a = p.abilities[slot], work = WORK[a.id];
  if (work !== undefined && seconds === undefined) return;
  learn(sim, p, (slot + 2) as Place, a, (seconds === undefined ? abilityCooldown(a.id, a.tier, p.stats.cooldown) : seconds * (work ?? 1)) / waveSpawnSeconds(sim.wave));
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
export type Gear = ({ kind: 'weapon' } & Arm) | ({ kind: 'ability' } & Skill);
export const gearAt = (p: Player, place: Place): Gear => (place < 2 ? { kind: 'weapon', ...p.weapons[place as 0 | 1] } : { kind: 'ability', ...p.abilities[(place - 2) as 0 | 1] });

/** perfect: there is no further level. locked: it has to be used for longer */
export type Standing = 'open' | 'locked' | 'perfect';
export function standing(sim: Sim, g: Gear): Standing {
  if (g.tier >= mostOf(g.id)) return 'perfect';
  return sim.arena || progress(g) >= 1 ? 'open' : 'locked';
}
/** What the next level costs in this shop */
export const levelPrice = (sim: Sim, g: Gear): number =>
  Math.round(g.kind === 'ability' ? abilityLevelPrice(g.id, g.tier, sim.wave, !!sim.arena) : weapon(g.id).price * priceScale(sim.wave) * upgradePrice(g.tier));
export const canLevel = (sim: Sim, p: Player, place: Place): boolean => {
  const g = gearAt(p, place);
  return standing(sim, g) === 'open' && p.money >= levelPrice(sim, g);
};
