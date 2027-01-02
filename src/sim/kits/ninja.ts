/** Ninja: see CHARACTERS in content.ts */
import { halt } from '../bosses/digger';
import { BACKSTAB, CLONE, abilityPower, isBoss, unit, gearScale, type UnitKind } from '../content';
import { foes } from '../duel';
import { SOURCE } from '../tally';
import { PLAYER_RADIUS, angleDiff, moving, type Sim } from '../sim';
import { addUnit, type Unit } from '../units';
import { rulesOf, unitLevel } from '../levels';
import { SWAPPED, THREE, atNight } from '../levels/shadows';
import type { Kit } from './types';
import { hypot } from '../hypot';

export const isClone = (kind: UnitKind) => kind === 'decoy' || kind === 'double';

/** The clone bursts: everybody around is hurt, thrown back and stunned */
function burst(sim: Sim, u: Unit): void {
  const p = sim.players[u.owner]!, level = unitLevel(sim, u, 'clone'), share = level > 4 && !sim.arena ? THREE.burst : 1, dmg = sim.damageOf(p, CLONE.damage * u.power, 'other') * share;
  sim.forNear(u.x, u.y, CLONE.radius, (i) => {
    const a = Math.atan2(sim.zy[i]! - u.y, sim.zx[i]! - u.x), boss = isBoss(sim.ztype[i]!);
    sim.zstun[i] = Math.max(sim.zstun[i]!, CLONE.stun * u.power * (boss ? 0.35 : 1));
    halt(sim, i);
    sim.hurtZombie(i, dmg * gearScale(sim.wave), Math.cos(a) * CLONE.knock, Math.sin(a) * CLONE.knock, u.owner, false, false, SOURCE.clone);
  });
  for (const o of sim.players) if (hypot(o.x - u.x, o.y - u.y) < CLONE.radius + PLAYER_RADIUS) sim.strike(o, u.owner, dmg, u.x, u.y, { source: SOURCE.clone, knock: CLONE.knock, stun: CLONE.stun * u.power });
  rulesOf('clone', level).falls?.(sim, u);
}

export const ninja: Kit = {
  abilities: {
    clone(sim, p, tier) {
      if (sim.replica) return;
      // New ones take the place of whatever still stands
      const old = sim.units.filter((u) => u.owner === p.id && isClone(u.kind));
      sim.units = sim.units.filter((u) => !old.includes(u));
      for (const u of old) burst(sim, u);
      // At the last level one more on either side, in the arena only the one
      const sides = tier > 4 && !sim.arena ? [0, -1, 1] : [0], across = p.face + Math.PI / 2;
      for (const side of sides) {
        const u = addUnit(sim, p, 'decoy', p.x + Math.cos(across) * side * THREE.side, p.y + Math.sin(across) * side * THREE.side, abilityPower(tier));
        if (u) u.state = tier;
      }
    },
  },
  /**
   * Swaps places with the clone, once per clone, twice from level IV on, and with the one closest to where one looks. Only reads the player and the units, so the prediction gets the same
   * place as the server. The clone itself is moved by the server alone.
   */
  recasts: {
    clone(sim, p) {
      if (moving(p)) return false;
      const aside = (o: Unit) => Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), p.face));
      const [u] = sim.units.filter((o) => o.owner === p.id && o.kind === 'decoy' && o.life > 0.25).sort((a, b) => aside(a) - aside(b));
      if (!u) return false;
      const x = p.x, y = p.y;
      p.x = p.px = u.x; p.y = p.py = u.y;
      p.kx = p.ky = 0;
      p.invuln = Math.max(p.invuln, CLONE.invuln);
      if (!sim.replica) {
        u.x = u.px = x; u.y = u.py = y; u.face = p.face;
        const again = unitLevel(sim, u, 'clone') > 3 && !((u.state ?? 0) & SWAPPED);
        u.state = (u.state ?? 0) | (again ? SWAPPED : 0);
        if (!again) u.kind = 'double';
      }
      // strength 1: not a new cast but the swap, x and y are where it began
      sim.events.push({ t: 'ability', player: p.id, id: 'clone', x, y, strength: 1 });
      return true;
    },
  },
  ends: { decoy: burst, double: burst },
  melee(sim, p, def, { x, y, face, r, factor }, damage) {
    if (def.cat !== 'blade') return 1;
    const a = Math.atan2(y - p.y, x - p.x), reach = BACKSTAB.busy + r;
    const stab = (p.ambush > 0 && p.abilities[0].id === 'vanish')
      // It looks away from the ninja
      || Math.abs(angleDiff(face, a)) < BACKSTAB.angle
      || atNight(sim, p, x, y)
      || sim.units.some((u) => isClone(u.kind) && !foes(sim.players[u.owner]!, p) && hypot(u.x - x, u.y - y) < reach + unit(u.kind).radius);
    if (!stab) return 1;
    sim.events.push({ t: 'stab', x, y, a, dmg: damage * factor });
    return factor;
  },
};
