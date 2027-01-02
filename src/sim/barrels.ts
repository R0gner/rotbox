/**
 * Barrels. The red one explodes (stepFuses() in sim.ts), a cold one freezes everybody around it for a moment, and an electric one
 * sends lightning from one to the next. All three do so to players as well. Numbers in BARRELS in content.ts.
 */
import { BARRELS, ICE, VOLT, zombieDamageScale, zombieHpScale } from './content';
import { daze as hold } from './duel';
import { chain, chill, daze } from './levels/toolbox';
import type { Fuse, Sim } from './sim';
import { hypot } from './hypot';

export const BARREL_KINDS = ['fire', 'ice', 'volt'] as const;
export type BarrelKind = (typeof BARREL_KINDS)[number];

/** How many there are at the start of a wave. The special ones take the place of some of the red ones. */
export const barrelCount = (wave: number): number => BARRELS.base + Math.min(BARRELS.more, Math.floor(wave / BARRELS.every));

/** What the next one is. In the arena all of them are red. */
export function drawBarrel(sim: Sim): BarrelKind {
  if (sim.arena) return 'fire';
  const roll = sim.rng.next();
  if (roll < BARRELS.ice) return 'ice';
  return roll < BARRELS.ice + BARRELS.volt ? 'volt' : 'fire';
}

/** Stuns with the means there are: zombies like any other stun, players like in the arena, and afterwards zombies are chilled */
function freeze(sim: Sim, x: number, y: number): void {
  sim.forNear(x, y, ICE.radius, (z) => { daze(sim, z, ICE.seconds); chill(sim, z, ICE.seconds + ICE.after); });
  for (const p of sim.players) if (p.alive && hypot(p.x - x, p.y - y) < ICE.radius + 4) hold(p, ICE.player);
}

/** True if the barrel was one of the special ones. Otherwise it explodes. */
export function goesOff(sim: Sim, { x, y, kind = 'fire', by = -1 }: Fuse): boolean {
  if (kind === 'fire') return false;
  sim.events.push({ t: 'barrel', kind, x, y, r: kind === 'ice' ? ICE.radius : VOLT.range });
  if (kind === 'ice') { freeze(sim, x, y); return true; }
  chain(sim, {
    of: 'barrel', by: -1, credit: by, x, y, range: VOLT.range, jump: VOLT.jump, most: VOLT.most, fade: VOLT.fade,
    dmg: VOLT.damage * zombieHpScale(sim.wave), stun: VOLT.stun, wild: VOLT.player * zombieDamageScale(sim.wave, !!sim.arena),
  });
  return true;
}
