/** Pyro: see CHARACTERS in content.ts */
import { byTier, abilityPower, FIRE, ZONES } from '../content';
import { TRAIL_POWER, bend } from '../levels/fire';
import type { Kit } from './types';
import { addZone } from '../units';
import { TICK, type Player, type Sim } from '../sim';

/** A patch of the trail behind a fire dash */
export function scorch(sim: Sim, p: Player): void {
  const { tier } = p.abilities[0], z = addZone(sim, p, 'trail', p.x, p.y, abilityPower(tier) * TRAIL_POWER[tier - 1]!);
  if (z) z.life = byTier(ZONES.trail.life, FIRE.trailPerTier, tier);
}

export const pyro: Kit = {
  fireproof: FIRE.proof,
  deal: (_p, damage, burning) => (burning ? damage * FIRE.bonus : damage),
  abilities: {
    // The trail is laid in steps, as long as the dash lasts
    firedash(sim, p, tier) {
      p.dash = byTier(FIRE.dash, FIRE.dashPerTier, tier);
      p.invuln = Math.max(p.invuln, p.dash + 0.12);
      scorch(sim, p);
    },
    inferno(sim, p, tier, power) {
      const z = addZone(sim, p, 'nova', p.x, p.y, power);
      if (z) z.life = byTier(ZONES.nova.life, FIRE.novaPerTier, tier);
      // Right around the feet it keeps burning
      addZone(sim, p, 'fire', p.x, p.y, power);
    },
  },
  steps: {
    firedash(sim, p, inp) {
      if (p.dash <= 0) return;
      bend(p, inp);
      // Every other tick is every 27 units of the dash, and where it ends
      if (sim.tick % 2 === 0 || p.dash <= TICK) scorch(sim, p);
    },
  },
};
