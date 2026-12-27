/** What a weapon or an ability is called at a level, what it looks like and what is new about it. Every menu asks here. No DOM in here. */
import { t } from './i18n';
import type { LevelText } from './i18n/levels/types';
import { icon } from './icons';
import { named, roman } from './markup';
import { WEAPONS, type AbilityId, type WeaponId } from './sim/content';
import { formAt, tierIn, wayTo } from './sim/rung';

type Id = WeaponId | AbilityId;
const isWeapon = (id: Id): id is WeaponId => Object.hasOwn(WEAPONS, id);
/** The texts of the levels up to this one, the last one first. Every tier in this file may be a rung, see src/sim/rung.ts. */
const textsOf = (id: Id, tier: number) => wayTo<Partial<LevelText>>(t.levels[id] ?? [], tier).slice().reverse();

/** What it is called at every level: a pistol stays a pistol */
export const nameOf = (id: Id): string => (isWeapon(id) ? t.weapons[id].name : t.abilities[id].name);
/** What it is called with its level */
export const levelName = (id: Id, tier: number): string => `${nameOf(id)} ${roman(tierIn(tier))}`;
/** What its form is called, or that of the last level before it that has a name. Only ever an addition to the name, '' if there is none. */
export const formName = (id: Id, tier: number): string => textsOf(id, tier).find((l) => l.name)?.name ?? '';
/** All of it, where there is room */
export const fullName = (id: Id, tier: number): string => [levelName(id, tier), formName(id, tier)].filter(Boolean).join(' · ');
export const formIcon = (id: Id, tier: number): string => (isWeapon(id) ? icon('weapon', id, tier) : icon('ability', id, tier));
/** What this level brings that the one before did not have. '' if only its numbers are better. every: about all ways to it, where nobody has chosen one */
export const whatIsNew = (id: Id, tier: number, arena: boolean, every = false): string => {
  const now = (t.levels[id]?.length ?? 0) < tierIn(tier) ? undefined : textsOf(id, tier)[0];
  return (arena && now?.arena) || (!every && tierIn(tier) > 3 && now?.ways?.[formAt(tier, 2)]) || now?.what || '';
};
/** The forms that were chosen on the way up to here, by their names. Nothing where there was nothing to choose. */
export const chosenForms = (id: Id, tier: number): string[] =>
  (t.levels[id] ?? []).some((l) => 'or' in l) ? textsOf(id, tier).slice().reverse().slice(1, 3).flatMap((l) => l.name ?? []) : [];
/** For the sound lab: what a sound of this level belongs to */
export const soundName = (id: Id, tier: number, key: string): string => textsOf(id, tier).find((l) => l.sounds?.[key])?.sounds?.[key] ?? '';
/** A form to choose, with its picture and its level */
export const formLabel = (id: Id, tier: number): string => named(formIcon(id, tier), `${roman(tierIn(tier))} ${formName(id, tier)}`);
