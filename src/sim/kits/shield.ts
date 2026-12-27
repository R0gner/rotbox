/** What everybody may ask about a shield. No import of the simulation, so menus and looks can use it on their own. */
import { rungOf } from '../rung';
import { SHIELD, weapon, weaponAt, levelPower, type WeaponDef, type WeaponId } from '../content';
import type { Player } from '../sim';

export interface Shield { slot: 0 | 1; id: WeaponId; tier: number; def: WeaponDef; max: number }

/** Damage a shield takes at this tier before it breaks */
export const shieldStrength = (id: WeaponId, tier: number): number => Math.round((weapon(id).block ?? 0) * levelPower(id, tier));

export function shieldOf(p: Player): Shield | null {
  const slot = p.weapons.findIndex((w) => weapon(w.id).kind === 'shield');
  if (slot < 0) return null;
  const { id } = p.weapons[slot]!, tier = rungOf(p.weapons[slot]!);
  return { slot: slot as 0 | 1, id, tier, def: weaponAt(id, tier), max: shieldStrength(id, tier) };
}

/** For the display: strength left and all of it, and how far a broken one is on its way back, 0 to 1. null without a shield */
export function guardState(p: Player): { left: number; max: number; back: number } | null {
  const shield = shieldOf(p);
  return shield && { left: Math.max(0, p.guard), max: shield.max, back: p.guard < 0 ? 1 + p.guard / SHIELD.broken : 1 };
}
/** Share of the shield that is left, all of it for whoever has none */
export const steadfast = (p: Player): number => { const g = guardState(p); return g ? Math.min(1, g.left / g.max) : 1; };
/** From this share on it says that it is about to break */
export const LOW_GUARD = 0.3;

/** On its way through the air, it cannot be raised */
export const thrown = (p: Player): boolean => p.raise < -SHIELD.pause - 0.01;
/** Rushing behind a shield, which then also blocks */
export const bashing = (p: Player): boolean => p.dash > 0 && p.abilities[0].id === 'bash' && p.guard > 0 && !!shieldOf(p);
export const raised = (p: Player): boolean => p.raise > 0 || bashing(p);

