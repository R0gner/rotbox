/** Gunner: two guns at once (see akimbo in sim.ts), the bullet storm, and bullet time, whose rules are in levels/bullettime.ts */
import { byTier, MIN_COOLDOWN, STORM, stormPower, attackRate, rushRate, weapon, weaponAt } from '../content';
import { flow, rested } from '../levels/bullettime';
import { SOURCE } from '../tally';
import { ownArms } from '../crates';
import { crescendo } from '../levels/guns';
import { STORMING } from '../levels/types';
import { TICK, type Player, type Sim } from '../sim';
import type { Kit } from './types';

const SLOTS = [0, 1] as const;
/** What somebody without any gun storms with */
const SIDEARM = { id: 'pistol', tier: 1 } as const;

/** Where the storm points right now. It only depends on the time left, so that the prediction turns the same way. */
export const stormAngle = (p: Player) => p.storm * STORM.turn;

/** Every ranged weapon fires on its own, the second one the opposite way. A single one fires both ways. */
function storm(sim: Sim, p: Player): void {
  if (p.storm <= 0) return;
  p.storm = Math.max(0, p.storm - TICK);
  const level = p.abilities.find((a) => a.id === 'storm')?.tier ?? 1, power = stormPower(level, !!sim.arena), a = stormAngle(p), rush = crescendo(level, p.storm, !!sim.arena);
  // Always with the own guns, also while one out of a crate is in the hands
  const { weapons } = ownArms(p), ranged = SLOTS.filter((s) => weapon(weapons[s].id).kind === 'ranged');
  const guns = ranged.length ? ranged.map((s) => ({ slot: s, gun: weapons[s] })) : [{ slot: 0 as const, gun: SIDEARM }];
  guns.forEach(({ slot, gun }, n) => {
    if (p.weaponCd[slot] > 0) return;
    const usual = Math.max(MIN_COOLDOWN, (weaponAt(gun.id, gun.tier).cooldown * STORM.rate) / (attackRate(p.stats.attackSpeed) * rushRate(p))), cd = Math.max(MIN_COOLDOWN, usual / rush.pace);
    // A gun that cannot get any faster hits harder instead
    const harder = (rush.pace * cd * rush.share) / usual;
    p.weaponCd[slot] = Math.max(p.weaponCd[slot], -TICK) + cd;
    const ways = guns.length > 1 ? [n * Math.PI] : [0, Math.PI];
    for (const turned of ways) sim.attack(p, slot, { gun, angle: a + turned, boost: power * harder, source: SOURCE.storm, level, mode: STORMING });
  });
  p.using = 0.12;
}

export const gunner: Kit = {
  akimbo: true,
  abilities: {
    // Comes out of it with both guns full
    storm: (sim, p, tier) => {
      p.storm = byTier(STORM.seconds, STORM.perTier, tier);
      p.weaponCd = [0, 0];
      sim.fillWeapons(p);
    },
  },
  usable: { bullettime: (_, p) => rested(p) },
  lasting(sim, p) { storm(sim, p); flow(sim, p); },
};
