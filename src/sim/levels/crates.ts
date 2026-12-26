/** Weapons out of crates that do more than fly and hit. They have only one level, and their numbers are all in content.ts. */
import { SOAKED, TESLA, type WeaponId } from '../content';
import { chain, chill } from './toolbox';
import type { WeaponLevels } from './types';

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  tesla: {
    levels: [{
      // The bullet itself is not to be seen: the lightning goes from the gun to whoever it hits, and on from there
      hit(sim, b, z) {
        const by = sim.bowner[b]!, p = sim.players[by]!, x = sim.zx[z]!, y = sim.zy[z]!;
        sim.events.push({ t: 'bolt', x: p.x + Math.cos(p.face) * 40, y: p.y + Math.sin(p.face) * 40, tx: x, ty: y, n: 0 });
        chain(sim, { of: 'tesla', by, x, y, range: TESLA.jump, jump: TESLA.jump, most: TESLA.most, fade: TESLA.fade, dmg: sim.bdmg[b]! * TESLA.fade, stun: TESLA.stun, skip: sim.zid[z] });
        return false;
      },
    }],
  },
  waterpistol: { levels: [{ hit(sim, _b, z) { chill(sim, z, SOAKED); return false; } }] },
};
