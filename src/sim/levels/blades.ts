/**
 * Machete and katana. thrown.ts and shadows.ts have the rest of the package. See docs/levels.md.
 *
 * What they count stands in p.beat of their slot, every level with bits of its own (beatOf):
 *   machete  II cuts that make faster. IV cuts since the last leap
 *   katana   II cuts, every second one is quick. III cuts since the last far one. IV cuts since the last petals
 */
import type { WeaponId } from '../content';
import { PLAYER_RADIUS, angleDiff, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { own, rivals } from './heavy';
import { beatOf, later, placeOf, setBeat, show, splash } from './toolbox';
import type { Due, Strike, WeaponLevels } from './types';

/** Bit of Strike.mode of the machete: a cut with a leap */
export const LEAP = 16;
/** Bits of Strike.mode of the katana: the quick second one, the one that reaches far, and the one the petals come from */
export const QUICK = 2, FAR = 4, PETAL = 16;
/** Kinds of the form events */
export const MACHETE = { lop: 1, solo: 2, bulk: 3 } as const;
export const KATANA = { open: 1, far: 2, petals: 3, behind: 4 } as const;

/** Trailblazer: how much faster each hit makes, how many count, and seconds without a cut until it is over */
export const PATH = { faster: 0.05, most: 4, rest: 0.8 };
/** Quality Time: how much harder a cut is that finds only one. duel: there is only one there */
export const SOLO = { damage: 1.5, duel: 1.15 };
/** Disarming: share of a bite that is left. push: in the arena nobody bites */
export const LOPPED = 0.6;
const PUSH = 1.7;
/** Bulk Discount: more for everybody after the first, and at most. duel: for the only one there is */
export const BULK = { each: 0.12, most: 0.6, duel: 1.15 };
/** The leap: how hard it pushes ahead, which comes to about 40, further and wider cuts. duel: harder, since wide is worth nothing there */
export const KING = { every: 3, push: 370, range: 22, arc: 3.2, invuln: 0.1, duel: 1.5 };

/** Paper Cut: seconds until it hurts again, and share of the first. duel: share in the arena */
export const PAPER = { after: 0.5, damage: 0.4, duel: 0.5 };
/** Chop-Chop: every second one, and the share of the wait that is left before it */
export const CHOP = { every: 2, next: 0.35 };
/** Horizon: how much further, how wide */
export const HORIZON = { every: 4, range: 2.6, arc: 0.7, damage: 1.3 };
/** Rear View: share of the cut for those behind, half the angle */
export const REAR = { damage: 0.6, half: 1.25 };
/** Petals all around: how far, share of the cut, seconds until they fall */
export const PETALS = { every: 5, r: 135, damage: 0.6, after: 0.35, duel: 0.5 };

/** Every so many attacks one is special. Two levels never share their count. */
export function nth(s: Strike, level: 2 | 3 | 4, n: number, bit: number): boolean {
  const beat = beatOf(s.p, s.slot, level) + 1, now = beat >= n;
  setBeat(s.p, s.slot, level, now ? 0 : beat);
  if (now) s.mode |= bit;
  return now;
}

const ahead = (p: Player): boolean => p.moving && Math.abs(angleDiff(p.dashA, p.face)) < 0.5;
const damage = (s: Strike): number => s.sim.damageOf(s.p, s.def.damage * s.power, 'melee');

/** How many a cut will hit, before it hits the first */
const counted = new WeakMap<Strike, number>();
function crowd(s: Strike): number {
  const had = counted.get(s);
  if (had !== undefined) return had;
  const { sim, p, def } = s;
  let n = 0;
  sim.forNear(p.x, p.y, def.range! + PLAYER_RADIUS, (z, d) => {
    if (sim.zhp[z]! <= 0 || (d > 34 && Math.abs(angleDiff(Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), p.face)) > def.arc! / 2) || sim.map.walled(p.x, p.y, sim.zx[z]!, sim.zy[z]!)) return;
    n++;
  });
  counted.set(s, n);
  return n;
}
function alone(s: Strike, z: number): number {
  if (crowd(s) !== 1) return 1;
  show(s.sim, 'machete', own(s.tier, 2), MACHETE.solo, { x: s.sim.zx[z]!, y: s.sim.zy[z]!, a: s.p.face, player: s.p.id });
  return SOLO.damage;
}
function disarm(s: Strike, z: number): number {
  const { sim, p } = s;
  if (sim.replica || sim.zlop[z] || sim.zhp[z]! <= damage(s) * s.boost) return 1;
  sim.zlop[z] = 1;
  show(sim, 'machete', own(s.tier, 3), MACHETE.lop, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), player: p.id });
  return 1;
}

/** The cut hurts once more, wherever they are by then */
function paper(s: Strike, z: number): void {
  const { sim, p } = s;
  later(sim, { t: PAPER.after, of: 'katana', tier: s.tier, kind: KATANA.open, by: p.id, z, dmg: damage(s) * s.boost * PAPER.damage });
}
function opens(sim: Sim, d: Due): void {
  if (d.kind !== KATANA.open) return;
  const by = sim.players[d.by]!, o = d.z < 0 ? sim.players[-d.z - 1] : undefined, z = o ? -1 : placeOf(sim, d.z);
  if (!o?.alive && z < 0) return;
  const x = o ? o.x : sim.zx[z]!, y = o ? o.y : sim.zy[z]!, a = Math.atan2(y - by.y, x - by.x);
  show(sim, 'katana', own(d.tier, 2), KATANA.open, { x, y, a, player: d.by });
  if (o) sim.strike(o, d.by, d.dmg * PAPER.duel, by.x, by.y, { source: SOURCE.katana });
  else sim.hurtZombie(z, d.dmg, Math.cos(a), Math.sin(a), d.by, false, false, SOURCE.katana);
}
function behind(s: Strike): void {
  const { sim, p, def } = s, a = p.face + Math.PI;
  show(sim, 'katana', own(s.tier, 3), KATANA.behind, { x: p.x, y: p.y, a, player: p.id, seen: true });
  splash(sim, { of: 'katana', by: p.id, x: p.x, y: p.y, r: rangeOf(s) + PLAYER_RADIUS, dmg: damage(s) * s.boost * REAR.damage, fade: 0, knock: def.knock, cone: [a, REAR.half] });
}
/** What is far ahead is not as far behind */
const rangeOf = (s: Strike): number => s.def.range! / (s.mode & FAR ? HORIZON.range : 1);

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  machete: {
    levels: [
      {},
      {
        purpose: 'move', facts: { often: 'hit', grows: PATH.faster, most: PATH.faster * PATH.most, lasts: PATH.rest },
        power: 1.45,
        swung(s, hits) { if (hits) setBeat(s.p, s.slot, 2, Math.min(PATH.most, beatOf(s.p, s.slot, 2) + 1)); },
        stride: (p, slot) => 1 + PATH.faster * beatOf(p, slot, 2),
        carried(_sim, p, slot) { if (p.weaponCd[slot] < -PATH.rest) setBeat(p, slot, 2, 0); },
        or: {
          purpose: 'one', facts: { hit: SOLO.damage, targets: 1 }, duel: { hit: SOLO.duel, targets: null },
          power: 1.13, cut: alone,
          shape(s) { if (s.sim.arena) s.boost *= SOLO.duel; },
        },
      },
      {
        purpose: 'safe', facts: { often: 'hit', through: LOPPED }, duel: { through: null, push: PUSH },
        power: [1.8, 1.26], cut: disarm,
        shape(s) { if (s.sim.arena) s.def.knock *= PUSH; },
        or: {
          purpose: 'many', facts: { grows: BULK.each, most: BULK.most }, duel: { grows: null, most: null, hit: BULK.duel },
          power: [1.6, 1.16],
          cut(s, z) {
            const n = crowd(s) - 1;
            if (n > 1) show(s.sim, 'machete', own(s.tier, 3), MACHETE.bulk, { x: s.sim.zx[z]!, y: s.sim.zy[z]!, a: s.p.face, n, player: s.p.id });
            return 1 + Math.min(BULK.most, Math.max(0, n) * BULK.each);
          },
          shape(s) { if (s.sim.arena) s.boost *= BULK.duel; },
        },
      },
      {
        purpose: 'many', preview: { after: 1 }, facts: { often: KING.every, arc: KING.arc }, duel: { hit: KING.duel },
        power: [1.69, 1.26, 1.49, 1.16],
        attack(s) { nth(s, 4, KING.every, LEAP); },
        shape(s) {
          if (!(s.mode & LEAP)) return;
          s.def.range! += KING.range; s.def.arc = KING.arc;
          if (s.sim.arena) s.boost *= KING.duel;
        },
        swung(s) {
          const { p } = s;
          // Whoever stands or walks back stays where they are
          if (!(s.mode & LEAP) || !ahead(p)) return;
          p.kx = Math.cos(p.face) * KING.push; p.ky = Math.sin(p.face) * KING.push;
          p.invuln = Math.max(p.invuln, KING.invuln);
        },
      },
    ],
  },
  katana: {
    levels: [
      {},
      {
        purpose: 'one', facts: { often: 1, extra: [1, PAPER.damage], wait: PAPER.after }, duel: { extra: [1, PAPER.damage * PAPER.duel] },
        power: 1.05,
        cut(s, z) { if (!s.sim.replica) paper(s, s.sim.zid[z]!); return 1; },
        swung(s) { if (s.sim.arena && !s.sim.replica) for (const o of rivals(s, s.def.range!)) paper(s, -(o.id + 1)); },
        due: opens,
        or: {
          purpose: 'speed', facts: { often: CHOP.every, next: CHOP.next }, power: 0.93,
          attack(s) {
            const second = beatOf(s.p, s.slot, 2) > 0;
            if (second) s.mode |= QUICK;
            setBeat(s.p, s.slot, 2, second ? 0 : 1);
          },
          swung(s) { if (!(s.mode & QUICK)) s.p.weaponCd[s.slot] *= CHOP.next; },
        },
      },
      {
        purpose: 'reach', preview: { after: 2 }, facts: { often: HORIZON.every, range: HORIZON.range, hit: HORIZON.damage },
        power: [1.2, 1.08],
        attack(s) { nth(s, 3, HORIZON.every, FAR); },
        shape(s) {
          if (!(s.mode & FAR)) return;
          s.def.range! *= HORIZON.range; s.def.arc = HORIZON.arc;
          s.boost *= HORIZON.damage;
        },
        swung(s) { if (s.mode & FAR) show(s.sim, 'katana', own(s.tier, 3), KATANA.far, { x: s.p.x, y: s.p.y, a: s.p.face, player: s.p.id, seen: true }); },
        or: { purpose: 'many', preview: { who: 'around' }, facts: { often: 1, extra: [1, REAR.damage] }, power: [1.25, 1.13], swung: behind },
      },
      {
        purpose: 'many', preview: { who: 'around', after: 3 }, facts: { often: PETALS.every, extra: [1, PETALS.damage], radius: PETALS.r }, duel: { extra: [1, PETALS.damage * PETALS.duel] },
        power: [1.33, 1.18, 1.41, 1.23],
        attack(s) { nth(s, 4, PETALS.every, PETAL); },
        swung(s) { if (s.mode & PETAL) later(s.sim, { t: PETALS.after, of: 'katana', tier: s.tier, kind: KATANA.petals, by: s.p.id, dmg: damage(s) * PETALS.damage }); },
        due(sim, d) {
          const p = sim.players[d.by]!;
          if (d.kind !== KATANA.petals || !p.alive) return;
          show(sim, 'katana', d.tier, KATANA.petals, { x: p.x, y: p.y, a: p.face, player: d.by });
          splash(sim, { of: 'katana', by: d.by, x: p.x, y: p.y, r: PETALS.r, dmg: d.dmg, fade: 0, duel: PETALS.duel });
        },
      },
    ],
  },
};
