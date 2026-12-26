/** Machete: Path Cutter, Lopper, Jungle King. Katana: Clean Cut, Sheath, Thousand Petals. thrown.ts and shadows.ts have the rest of the package. See docs/levels.md. */
import type { AbilityId, WeaponId } from '../content';
import { SOURCE } from '../tally';
import { PLAYER_RADIUS, angleDiff, type GameEvent, type Player } from '../sim';
import { daze, later, marked, mark, placeOf, show } from './toolbox';
import type { AbilityLevels, Strike, WeaponLevels } from './types';

/** Strike.mode of the machete: a cut with a leap. Of the katana: a cut out of the sheath */
export const LEAP = 1;
export const DRAWN = 1;
/** Kinds of the form events */
export const MACHETE = { lop: 1, leap: 2 } as const;
export const KATANA = { open: 1, draw: 2, petals: 3 } as const;

/** Cuts that hit while walking ahead: how much faster each one makes, how many count, and seconds without a cut until it is over */
export const PATH = { faster: 0.05, most: 4, rest: 0.8, ahead: 0.5 };
/** Whoever has less than this share of their health left after a cut loses an arm, and bites with this share of the damage */
const LOP = { below: 0.5 };
export const LOPPED = 0.5;
/** The leap: how hard it pushes ahead, which comes to about 40 with every cut, further and wider cuts, and more damage */
const KING = { push: 370, range: 18, arc: 0.5, damage: 1.1, invuln: 0.1 };

/** The second cut: seconds until it opens, share of the first, for how long the same one gets no other, and how long they stand still */
const CLEAN = { after: 0.5, damage: 0.55, again: 1.8, stun: 0.45 };
/** Out of the sheath: seconds without a cut, reach, how wide, damage, how far its owner goes along, the same in the arena */
export const SHEATH = { wait: 1.5, short: 1, range: 246, arc: 0.62, damage: 1.7, way: 226, duel: 160, invuln: 0.2 };
/** Cuts for every other one it has touched: at most so many, share of the first, seconds until they fall */
const PETALS = { most: 6, damage: 0.16, after: 0.45 };

const ahead = (p: Player): boolean => p.moving && Math.abs(angleDiff(p.dashA, p.face)) < PATH.ahead;
const damage = (s: Strike): number => s.sim.damageOf(s.p, s.def.damage * s.power, 'melee');

/** Counts the cuts of whoever clears a path */
function path(s: Strike, hits: number): void {
  if (hits && ahead(s.p)) s.p.beat[s.slot] = Math.min(PATH.most, s.p.beat[s.slot] + 1);
}

/** The blade is in its sheath and the next cut a drawn one */
export const sheathed = (p: Player, slot: 0 | 1): boolean =>
  p.weapons[slot].id === 'katana' && p.weapons[slot].tier > 2 && p.weaponCd[slot] < -(p.weapons[slot].tier > 3 ? SHEATH.short : SHEATH.wait);
/** Where a drawn cut takes its owner: only along the way they walk, as far as there is room. null: they stay where they are */
export function drawnTo(s: Pick<Strike, 'sim' | 'p'>): { x: number; y: number } | null {
  const { sim: { map, arena }, p } = s, cx = Math.cos(p.face), cy = Math.sin(p.face);
  if (!ahead(p)) return null;
  let d = 0;
  while (d < (arena ? SHEATH.duel : SHEATH.way) && !map.isSolid(p.x + cx * (d + 20), p.y + cy * (d + 20)) && !map.isBlocked(p.x + cx * (d + 20), p.y + cy * (d + 20))) d += 6;
  map.collide(p.x + cx * d, p.y + cy * d, PLAYER_RADIUS);
  return { x: map.ox, y: map.oy };
}

/** Whom the cut of a strike has touched so far */
const touched = new WeakMap<Strike, number[]>();
function clean(s: Strike, z: number): number {
  const { sim, p } = s;
  if (sim.replica) return 1;
  (touched.get(s) ?? touched.set(s, []).get(s)!).push(sim.zid[z]!);
  if (marked(sim, z, p.id, 'katana')) return 1;
  mark(sim, z, p.id, 'katana', CLEAN.again);
  daze(sim, z, CLEAN.stun);
  later(sim, { t: CLEAN.after, of: 'katana', tier: s.tier, kind: KATANA.open, by: p.id, z: sim.zid[z]!, dmg: damage(s) * s.boost * CLEAN.damage });
  return 1;
}

function draw(s: Strike): void {
  if (s.mode !== DRAWN) return;
  const { sim, p } = s, to = drawnTo(s), { x, y } = p;
  // Only when there is a way to go
  if (to) {
    p.x = p.px = to.x; p.y = p.py = to.y;
    p.kx = p.ky = 0;
    p.invuln = Math.max(p.invuln, SHEATH.invuln);
  }
  show(sim, 'katana', s.tier, KATANA.draw, { x, y, a: p.face, n: to ? Math.hypot(to.x - x, to.y - y) / 2 : 0, player: p.id, seen: true });
}
function petals(s: Strike): void {
  const met = touched.get(s) ?? [], n = Math.min(PETALS.most, met.length - 1), { sim, p } = s;
  if (s.mode !== DRAWN || n < 1) return;
  met.slice(0, 12).forEach((z, i) => later(sim, { t: PETALS.after + i * 0.05, of: 'katana', tier: s.tier, kind: KATANA.petals, by: p.id, z, n, dmg: damage(s) * PETALS.damage * n }));
}

/** These events move somebody somewhere else at once */
export const leaps = (e: GameEvent): e is GameEvent & { t: 'form' } => e.t === 'form' && ((e.of === 'katana' && e.kind === KATANA.draw) || (e.of === 'kunai' && e.kind === THUNDER_LEAP));
/** Kind of the event with which somebody comes out behind a sealed one, see thrown.ts */
export const THUNDER_LEAP = 4;

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  machete: {
    levels: [
      {},
      {
        power: 1.38,
        swung: path,
        stride: (p, slot) => 1 + PATH.faster * p.beat[slot],
        carried(_sim, p, slot) { if (p.weaponCd[slot] < -PATH.rest) p.beat[slot] = 0; },
      },
      {
        power: 1.74,
        cut(s, z) {
          const { sim } = s, left = sim.zhp[z]! - damage(s) * s.boost;
          if (sim.replica || sim.zlop[z] || left <= 0 || left > sim.zmax[z]! * LOP.below) return 1;
          sim.zlop[z] = 1;
          show(sim, 'machete', s.tier, MACHETE.lop, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.zy[z]! - s.p.y, sim.zx[z]! - s.p.x), player: s.p.id });
          return 1;
        },
      },
      {
        power: 2.04,
        attack(s) { if (s.p.beat[s.slot] >= PATH.most && ahead(s.p)) s.mode = LEAP; },
        shape(s) {
          if (s.mode !== LEAP) return;
          s.def.range! += KING.range; s.def.arc! += KING.arc;
          s.boost *= KING.damage;
        },
        swung(s, hits) {
          const { p } = s;
          if (s.mode === LEAP) {
            p.kx = Math.cos(p.face) * KING.push; p.ky = Math.sin(p.face) * KING.push;
            p.invuln = Math.max(p.invuln, KING.invuln);
          }
          path(s, hits);
        },
      },
    ],
  },
  katana: {
    levels: [
      {},
      {
        power: 1.2,
        cut: clean,
        due(sim, d) {
          const z = placeOf(sim, d.z);
          if (z < 0) return;
          const x = sim.zx[z]!, y = sim.zy[z]!, a = Math.atan2(y - sim.players[d.by]!.y, x - sim.players[d.by]!.x);
          show(sim, 'katana', d.tier, d.kind, { x, y, a, n: d.n, player: d.by });
          sim.hurtZombie(z, d.dmg, Math.cos(a), Math.sin(a), d.by, false, false, SOURCE.katana);
        },
      },
      {
        power: 1.5,
        attack(s) { if (s.p.beat[s.slot]) { s.mode = DRAWN; s.p.beat[s.slot] = 0; } },
        shape(s) {
          if (s.mode !== DRAWN) return;
          s.def.range = SHEATH.range; s.def.arc = SHEATH.arc;
          s.boost *= SHEATH.damage;
        },
        swung: draw,
        carried(_sim, p, slot) { p.beat[slot] = sheathed(p, slot) ? 1 : 0; },
      },
      { power: 1.75, swung(s) { draw(s); petals(s); } },
    ],
  },
};
export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {};
