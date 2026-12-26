/** Sword: Whirling Blade, Oathblade, Dawnbringer. See docs/levels.md. */
import { ZONES, type WeaponId } from '../content';
import { shieldOf } from '../kits/shield';
import { TICK, type Player, type Sim } from '../sim';
import { addZone } from '../units';
import { shoot, show, splash } from './toolbox';
import type { Strike, WeaponLevels } from './types';

/** Strike.mode: the third cut in a row goes all the way around */
export const WHIRL = 1;
export const SWORD = { dawn: 1 } as const;

/** Cuts in a row, and seconds without one after the pause of the weapon that break the row */
const ROW = { cuts: 3, rest: 0.7 };
const SPIN = { arc: Math.PI * 2, knock: 2.4, damage: 1.18 };
/** The crescent that flies ahead: share of the damage of the cut, how far and how fast, and where it begins */
const CRESCENT = { damage: 0.3, range: 170, speed: 640, from: 44 };
/** The great sword: how far ahead and how wide it comes down, share of the damage of a cut, seconds in the air, share for the arena */
const DAWN = { ahead: 88, r: 95, damage: 0.95, air: 0.55, knock: 60, duel: 0.6 };
/** Share of a full shield that comes back per second on hallowed ground */
const HALLOW = 0.12;

const damage = (s: Strike) => s.sim.damageOf(s.p, s.def.damage, 'melee') * s.boost;

function crescent(s: Strike): void {
  if (s.mode === WHIRL) return;
  const { sim, p } = s, cx = Math.cos(p.face), cy = Math.sin(p.face);
  shoot(sim, { of: 'sword', tier: s.tier, by: p.id, x: p.x + cx * CRESCENT.from, y: p.y + cy * CRESCENT.from, a: p.face, speed: CRESCENT.speed, range: CRESCENT.range, dmg: damage(s) * s.power * CRESCENT.damage, knock: 40, pierce: 99 });
}

function dawn(s: Strike): void {
  const { sim, p } = s, x = p.x + Math.cos(p.face) * DAWN.ahead, y = p.y + Math.sin(p.face) * DAWN.ahead;
  show(sim, 'sword', s.tier, SWORD.dawn, { x, y, a: p.face, player: p.id, seen: true });
  if (sim.replica) return;
  splash(sim, { of: 'sword', by: p.id, x, y, r: DAWN.r, dmg: (damage(s) / SPIN.damage) * s.power * DAWN.damage, fade: 0.3, knock: DAWN.knock, air: DAWN.air, duel: DAWN.duel });
  sim.zones = sim.zones.filter((z) => z.kind !== 'hallow' || z.owner !== p.id);
  addZone(sim, p, 'hallow', x, y, 1);
}

/** On hallowed ground the shield gets its strength back, also a raised one */
function hallowed(sim: Sim, p: Player): void {
  const shield = sim.replica || p.guard < 0 ? null : shieldOf(p);
  if (!shield || p.guard >= shield.max || !sim.zones.some((z) => z.kind === 'hallow' && z.owner === p.id && Math.hypot(z.x - p.x, z.y - p.y) < z.r + ZONES.hallow.radius * 0.2)) return;
  p.guard = Math.min(shield.max, p.guard + shield.max * HALLOW * TICK);
}

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  sword: {
    levels: [
      {},
      {
        power: 1.22,
        attack(s) {
          const { beat } = s.p;
          beat[s.slot] = (beat[s.slot] + 1) % ROW.cuts;
          if (!beat[s.slot]) s.mode = WHIRL;
        },
        shape(s) {
          if (s.mode !== WHIRL) return;
          s.def.arc = SPIN.arc;
          s.def.knock *= SPIN.knock;
          s.boost *= SPIN.damage;
        },
        carried(_sim, p, slot) { if (p.weaponCd[slot] < -ROW.rest) p.beat[slot] = 0; },
      },
      { power: 1.3, stats: { girth: 24, enters: true }, swung: crescent },
      {
        power: 1.32,
        swung(s) { crescent(s); if (s.mode === WHIRL) dawn(s); },
        carried(sim, p, slot) { if (p.weaponCd[slot] < -ROW.rest) p.beat[slot] = 0; hallowed(sim, p); },
      },
    ],
  },
};
