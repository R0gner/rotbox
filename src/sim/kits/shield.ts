/** What everybody may ask about a shield. No import of the simulation, so menus and looks can use it on their own. */
import { SHIELD, weapon, weaponAt, levelPower, type WeaponDef, type WeaponId } from '../content';
import type { Player } from '../sim';

export interface Shield { slot: 0 | 1; id: WeaponId; tier: number; def: WeaponDef; max: number }

/** Damage a shield takes at this tier before it breaks */
export const shieldStrength = (id: WeaponId, tier: number): number => Math.round((weapon(id).block ?? 0) * levelPower(id, tier));

export function shieldOf(p: Player): Shield | null {
  const slot = p.weapons.findIndex((w) => weapon(w.id).kind === 'shield');
  if (slot < 0) return null;
  const { id, tier } = p.weapons[slot]!;
  return { slot: slot as 0 | 1, id, tier, def: weaponAt(id, tier), max: shieldStrength(id, tier) };
}

/** On its way through the air, it cannot be raised */
export const thrown = (p: Player): boolean => p.raise < -SHIELD.pause - 0.01;
/** Rushing behind a shield, which then also blocks */
export const bashing = (p: Player): boolean => p.dash > 0 && p.abilities[0].id === 'bash' && p.guard > 0 && !!shieldOf(p);
export const raised = (p: Player): boolean => p.raise > 0 || bashing(p);

