/** Necromancer: see CHARACTERS in content.ts */
import { RISEN, SOULS, WRAITH, raiseMost, raiseSeconds, shareOf, unit, wraithSeconds, gearScale } from '../content';
import { rising } from '../corpses';
import { BTN_ABILITY1, TICK, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit } from '../units';
import { HYDRA, bury, crumble, worth } from '../levels/undead';
import { rulesOf } from '../levels';
import type { Kit } from './types';
import { hypot } from '../hypot';

/** Everything of this player that was raised */
const raised = (sim: Sim, p: Player) => sim.units.filter((u) => u.owner === p.id && unit(u.kind).source === 'raise');

export const necromancer: Kit = {
  usable: { raise: (sim, p) => rising(sim, p).length > 0 },
  abilities: {
    wraith(_sim, p, tier) {
      p.form = wraithSeconds(tier);
      p.invuln = Math.max(p.invuln, p.form);
    },
    raise(sim, p, tier, power) {
      const strength = power * worth(tier) * (1 + SOULS.power * p.souls);
      p.souls = 0;
      if (sim.replica) return;
      const dead = rising(sim, p), all = raised(sim, p), before = all.filter((u) => u.kind !== 'hydra');
      // A hydra takes the places of those it was made of
      const most = raiseMost(tier) - (all.length - before.length) * HYDRA.heads;
      sim.corpses = sim.corpses.filter((c) => !dead.includes(c));
      // No more than the level allows: the oldest crumble
      for (const u of before.slice(0, Math.max(0, before.length + dead.length - most))) crumble(u);
      for (const c of dead) {
        const u = addUnit(sim, p, RISEN[c.type]!, c.x, c.y, strength * shareOf(sim.omen, c.type));
        if (u) { u.life = raiseSeconds(tier); bury(u, tier); }
      }
    },
  },
  ends: {
    risenBloater(sim, u) {
      const d = unit(u.kind), p = sim.players[u.owner]!;
      sim.explode(u.x, u.y, d.bursts!, sim.damageOf(p, d.damage! * u.power * gearScale(sim.wave), 'other'), u.owner, false, SOURCE.raise, true);
    },
  },
  steps: {
    wraith(sim, p, _input, pressed) {
      if (p.form <= 0) return;
      // Not on the tick the key started it
      const started = p.form === wraithSeconds(p.abilities[0].tier);
      p.form = pressed & BTN_ABILITY1 && !started ? 0 : Math.max(0, p.form - TICK);
      // What was left of the protection ends with the form
      if (p.form <= 0) {
        p.invuln = Math.min(p.invuln, 0.25);
        const { tier } = p.abilities[0];
        if (!sim.replica) rulesOf('wraith', tier).over?.(sim, p, tier);
        return;
      }
      if (sim.replica) return;
      for (const u of raised(sim, p)) {
        if (hypot(u.x - p.x, u.y - p.y) > WRAITH.healRange) continue;
        const mended = u.mended ?? 0, gain = Math.max(0, Math.min(u.max - u.hp, u.max * WRAITH.heal * TICK, u.max * WRAITH.most - mended));
        u.hp += gain;
        u.mended = mended + gain;
      }
    },
  },
  reap(_sim, p, x, y, worth) {
    if (p.char === 'necromancer' && hypot(p.x - x, p.y - y) <= SOULS.range) p.souls = Math.min(SOULS.max, p.souls + worth);
  },
};
