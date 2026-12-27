/** Choosing the form of a weapon. What a form is stands in rung.ts, what it does in src/sim/levels, the idea in docs/levels.md. */
import { MAX_WEAPON_TIER, type Held, type WeaponId } from './content';
import { levelsOf } from './levels';
import type { Rng } from './rng';
import { climber, formsIn, rungOf, rungsAt, tierIn } from './rung';

/** Every way to have a weapon at a level, as rungs: one, two or four */
export const formsOf = (id: WeaponId, tier: number): number[] => rungsAt(levelsOf(id), tier);
/** The forms there are at a level, whatever the other levels are: for lists of all of them */
export const formsAt = (id: WeaponId, level: number): number[] => (levelsOf(id)[level - 1]?.or ? [level, level | (1 << (level + 1))] : [level]);
/**
 * Everything that can be chosen about a weapon that is there already, for the lab: for every level up to its own with two forms
 * both of them. at: the form alone, for its name and picture. rung: the whole weapon with it.
 */
export const choices = (id: WeaponId, rung: number): { at: number; rung: number }[][] =>
  [2, 3].filter((level) => level <= tierIn(rung)).map((level) => formsAt(id, level)).filter((all) => all.length > 1)
    .map((all) => all.map((at) => ({ at, rung: (rung & ~(all[1]! & ~7)) | (at & ~7) })));
/**
 * What the next level of a weapon somebody carries can be, as rungs: nothing at the last level, one if there is nothing to
 * choose, otherwise the first and the second form. Names, pictures, texts and numbers of each come from the usual functions,
 * with the rung as their tier: formName(id, rung), formIcon(id, rung), whatIsNew(id, rung, arena), weaponAt(id, rung).
 */
export function nextForms(w: Readonly<Held>): number[] {
  if (w.tier >= MAX_WEAPON_TIER) return [];
  const had = formsIn(rungOf(w));
  // The way so far stays, so only the bit of the new level may be different
  return formsOf(w.id, w.tier + 1).filter((r) => (formsIn(r) & (w.tier < 2 ? 0 : w.tier === 2 ? 1 : 3)) === had);
}
/** The weapon has this rung from now on. For a new one: takeForm({ id, tier: 1 }, rung) */
export function takeForm<T extends Held>(w: T, rung: number): T {
  delete w.forms;
  return Object.assign(w, climber(rung));
}
/** The next level. With rng it draws the form, which is how computer players choose, without it is the first one. */
export function climb(w: Held, rng?: Rng): void {
  const all = nextForms(w);
  if (all.length) takeForm(w, rng && all.length > 1 ? rng.pick(all) : all[0]!);
}
/** One of the ways to have a weapon at a level, for those that are found or sold with some levels already */
export const drawForm = (id: WeaponId, tier: number, rng: Rng): number => { const all = formsOf(id, tier); return all.length > 1 ? rng.pick(all) : all[0]!; };
