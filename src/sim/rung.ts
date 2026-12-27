/**
 * A weapon has a level, and at levels II and III one of two forms. The rung is both in one number: the level in the lowest
 * three bits, above them one bit for level II and one for level III, set for the second form. So the rung of a weapon that
 * only has its first forms is its level, and whatever asks for a tier (weaponAt, levelPower, rulesOf, looksOf, formIcon ...)
 * takes a rung. Whoever compares levels of a weapon with two forms asks tierIn() first. Nothing is loaded here.
 */

/** As it is carried. forms: the bits above, left out as long as there are only first forms, so also in every older save. */
export interface Climber { tier: number; forms?: number }

/** The bits of forms that count at a level */
const reached = (tier: number): number => (tier < 2 ? 0 : tier === 2 ? 1 : 3);
export const rungOf = ({ tier, forms }: Readonly<Climber>): number => (forms ? tier | ((forms & reached(tier)) << 3) : tier);
export const tierIn = (rung: number): number => rung & 7;
export const formsIn = (rung: number): number => rung >> 3;
/** Which form it has at level II or III: 0 = the first, 1 = the second */
export const formAt = (rung: number, level: 2 | 3): number => (rung >> (level + 1)) & 1;
/** A rung as it is carried */
export const climber = (rung: number): Climber => (formsIn(rung) ? { tier: tierIn(rung), forms: formsIn(rung) } : { tier: rung });

/** The same way one level earlier */
export const below = (rung: number): number => rungOf({ tier: tierIn(rung) - 1, forms: formsIn(rung) });

/** An entry of a level, `or` is the second form of it */
export interface Forked<T> { or?: T }
/** The entries up to a rung, of every level the form that was chosen */
export function wayTo<T extends object>(levels: readonly (T & Forked<object>)[], rung: number): readonly T[] {
  const all: readonly T[] = levels.slice(0, tierIn(rung));
  if (!levels.some((l) => l.or)) return all;
  const other = (level: 2 | 3) => formAt(rung, level) && levels[level - 1]?.or;
  return all.map((l, i) => (((i === 1 || i === 2) && other((i + 1) as 2 | 3)) || l) as T);
}
/** All rungs of a level: one if there is nothing to choose up to here, otherwise two or four */
export function rungsAt(levels: readonly Forked<object>[], tier: number): number[] {
  const two = [2, 3].filter((n) => n <= tier && levels[n - 1]?.or).map((n) => 1 << (n + 1));
  return two.reduce<number[]>((all, bit) => [...all, ...all.map((r) => r | bit)], [tier]);
}
