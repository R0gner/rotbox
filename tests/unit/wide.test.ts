import { describe, expect, it } from 'vitest';
import type { WeaponId } from '../../src/sim/content';
import { SOURCE } from '../../src/sim/tally';
import { FIRE, scene } from './levels/scene';

/** One shot through ten who are held in one place: how often it hits each of them */
function hitsOnTen(id: WeaponId, tier: number): number[] {
  const { sim, p, run, dummy } = scene('survivor', { weapon: [id, tier] });
  run(1);
  const spots = Array.from({ length: 10 }, (_, n) => { const x = p.x + 90 + (n % 4) * 6, y = p.y - 9 + Math.floor(n / 4) * 9; return { id: dummy(x, y), x, y }; });
  const hits = new Map(spots.map((o) => [o.id, 0])), inner = sim as unknown as { stepBullets(): void }, fly = inner.stepBullets.bind(sim), hurt = sim.hurtZombie.bind(sim);
  let flying = false;
  sim.hurtZombie = (i, ...how) => {
    if (flying && how[6] === SOURCE[id]) hits.set(sim.zid[i]!, (hits.get(sim.zid[i]!) ?? 0) + 1);
    hurt(i, ...how);
  };
  inner.stepBullets = () => {
    // They push each other apart in every step: back again before the shot flies on
    for (const o of spots) {
      const i = sim.zid.subarray(0, sim.zn).indexOf(o.id);
      sim.zx[i] = sim.zpx[i] = o.x; sim.zy[i] = sim.zpy[i] = o.y; sim.zkx[i] = sim.zky[i] = 0;
    }
    flying = true; fly(); flying = false;
  };
  run(1, FIRE);
  run(120);
  return [...hits.values()];
}
const ONCE = Array(10).fill(1);

describe('Wide shots in a dense crowd', () => {
  // A bullet remembers the last four only, see `enters` in WeaponDef
  for (const [id, tier] of [['sword', 3], ['sword', 4], ['dragon', 1], ['dragon', 2], ['railgun', 1]] as const)
    it(`${id} ${tier} hits everybody once`, () => expect(hitsOnTen(id, tier)).toEqual(ONCE));
  it('the buzzsaw uses up all of its hits, and comes back to nobody more than once', () => {
    const hits = hitsOnTen('buzzsaw', 1);
    expect([hits.reduce((a, b) => a + b, 0), Math.max(...hits) <= 2]).toEqual([7, true]);
  });
});
