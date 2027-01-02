/**
 * What the levels of several weapons and abilities need: areas, chains, throwing up, chilling, marks, extra shots.
 * On clients nothing in here hurts or changes anybody. All damage is final, so take it through sim.damageOf before.
 * Numbers belong into the file of the level, only what is the same for all of them stands here.
 */
import { halt } from '../bosses/digger';
import { ZOMBIES, Z_BRUTE, isBig, isBoss, isLoose, shareOf } from '../content';
import { foes } from '../duel';
import { ignite } from '../burn';
import { SOURCE, type Source } from '../tally';
import { PLAYER_RADIUS, TICK, visible, type Player, type Sim } from '../sim';
import { rulesOf } from '.';
import { CHILL, MOST, SHAKEN } from './limits';
import type { Due } from './types';
import { hypot } from '../hypot';

export { CHILL, MOST };

/** Every tick, before the zombies move */
export function stepStatus(sim: Sim): void {
  const { zair, zchill, zfear, zmarkt, zfly, zwet } = sim;
  for (let i = 0; i < sim.zn; i++) {
    if (zair[i]! > 0) zair[i] = Math.max(0, zair[i]! - TICK);
    if (zfly[i]! > 0 && (zfly[i] = Math.max(0, zfly[i]! - TICK)) < TICK / 2) land(sim, i);
    if (zchill[i]! > 0) zchill[i] = Math.max(0, zchill[i]! - TICK);
    if (zwet[i]! > 0) zwet[i] = Math.max(0, zwet[i]! - TICK);
    if (zfear[i]! > 0) zfear[i] = Math.max(0, zfear[i]! - TICK);
    if (zmarkt[i]! > 0 && (zmarkt[i] = Math.max(0, zmarkt[i]! - TICK)) === 0) sim.zmark[i] = 0;
  }
}

/** Puts something off: `due` of this level gets it after so many seconds */
export function later(sim: Sim, d: Omit<Due, 'n' | 'z' | 'x' | 'y' | 'dmg'> & Partial<Due>): void {
  if (!sim.replica && sim.due.length < 400) sim.due.push({ n: 0, z: 0, x: 0, y: 0, dmg: 0, ...d });
}
export function stepDue(sim: Sim): void {
  if (!sim.due.length) return;
  const now: Due[] = [];
  sim.due = sim.due.filter((d) => (d.t -= TICK) > TICK / 2 || !now.push(d));
  for (const d of now) if (sim.players[d.by]) rulesOf(d.of, d.tier).due?.(sim, d);
}
/** Place of the zombie with this id, -1 if it is gone */
export function placeOf(sim: Sim, id: number): number {
  for (let i = 0; i < sim.zn; i++) if (sim.zid[i] === id) return sim.zhp[i]! > 0 ? i : -1;
  return -1;
}
/** This player has marked this zombie with this */
export const marked = (sim: Sim, z: number, by: number, of: Source): number => (sim.zmarkt[z]! > 0 && sim.zmarkby[z] === by && sim.zmarkof[z] === SOURCE[of] ? sim.zmark[z]! : 0);

/** Shows something that belongs to one level, see FormEvent. seen: this code also runs as prediction of the player */
export function show(sim: Sim, of: Source, tier: number, kind: number, at: { x: number; y: number; a?: number; n?: number; player?: number; seen?: boolean }): void {
  const { x, y, a = 0, n = 0, player = -1, seen = false } = at;
  if (sim.replica && !seen) return;
  sim.events.push({ t: 'form', of, tier, kind, x, y, a, n: Math.min(255, n), player, seen });
}

/**
 * For whatever counts kills in whole numbers: how many usual zombies a dead one was. Many weak ones (see SHIFT) would pay off
 * twice otherwise. What is left of a whole one counts by chance.
 */
export function usual(sim: Sim, z: number): number {
  const n = shareOf(sim.omen, sim.ztype[z]!), rest = n % 1;
  return n - rest + Number(rest > 0 && sim.rng.next() < rest);
}

/** Stops a zombie. The big ones shake it off sooner. */
export function daze(sim: Sim, z: number, seconds: number): void {
  if (sim.replica) return;
  const type = sim.ztype[z]!, share = isBoss(type) ? SHAKEN.boss : type === Z_BRUTE ? SHAKEN.brute : 1;
  sim.zstun[z] = Math.max(sim.zstun[z]!, seconds * share);
  halt(sim, z);
}
/** Throws a zombie up. It can do nothing until it is down again. The big ones stay on the ground and are only stopped. */
export function toss(sim: Sim, z: number, seconds: number): void {
  if (sim.replica) return;
  daze(sim, z, seconds);
  if (isLoose(sim.ztype[z]!) && !isBig(sim.ztype[z]!)) sim.zair[z] = Math.max(sim.zair[z]!, seconds);
}
/** Seconds until somebody who was thrown is back on their feet */
const DOWN = 0.5;
/** A brute flies only so far, compared with the others */
const HEAVY = 0.5;
/**
 * Throws a zombie through the air to somewhere else: over the others and over walls that somebody built, not through trucks.
 * It lies there for a moment, and what happens where it comes down is `lands` of the spring plate. Bosses, eggs and the loot runner stay where they are.
 */
export function hurl(sim: Sim, z: number, dx: number, dy: number, seconds: number, by: number, tier: number): boolean {
  const type = sim.ztype[z]!;
  if (sim.replica || !isLoose(type) || sim.zfly[z]! > 0) return false;
  const share = type === Z_BRUTE ? HEAVY : 1;
  // Whole ticks, so that it gets exactly there
  const time = Math.round(seconds / TICK) * TICK;
  sim.zkx[z] = (dx * share) / time; sim.zky[z] = (dy * share) / time;
  sim.zfly[z] = sim.zair[z] = time;
  sim.zflyby[z] = by; sim.zflytier[z] = tier;
  sim.zstun[z] = Math.max(sim.zstun[z]!, time + DOWN);
  halt(sim, z);
  return true;
}
function land(sim: Sim, z: number): void {
  sim.zfly[z] = sim.zair[z] = sim.zkx[z] = sim.zky[z] = 0;
  if (sim.zhp[z]! > 0) rulesOf('springplate', sim.zflytier[z]!).lands?.(sim, z, sim.zflyby[z]!, sim.zflytier[z]!);
}
/** Makes a zombie run away. A brute gets over it sooner, a boss is not afraid, and a loot runner runs anyway. */
export function scare(sim: Sim, z: number, seconds: number): void {
  const type = sim.ztype[z]!;
  if (sim.replica || !isLoose(type)) return;
  sim.zfear[z] = Math.max(sim.zfear[z]!, type === Z_BRUTE ? seconds / 2 : seconds);
  halt(sim, z);
  sim.zcd[z] = Math.max(sim.zcd[z]!, sim.zfear[z]!);
}
export function chill(sim: Sim, z: number, seconds: number): void {
  if (!sim.replica) sim.zchill[z] = Math.max(sim.zchill[z]!, seconds);
}
/** One more mark on a zombie, and how many it has now. Everybody sees up to three. Marks of another player or weapon start over. */
export function mark(sim: Sim, z: number, by: number, of: Source, seconds: number): number {
  if (sim.replica) return 0;
  const own = sim.zmarkt[z]! > 0 && sim.zmarkby[z] === by && sim.zmarkof[z] === SOURCE[of];
  sim.zmark[z] = own ? Math.min(255, sim.zmark[z]! + 1) : 1;
  sim.zmarkby[z] = by; sim.zmarkof[z] = SOURCE[of]; sim.zmarkt[z] = seconds;
  return sim.zmark[z]!;
}
export function unmark(sim: Sim, z: number): void {
  if (!sim.replica) sim.zmark[z] = sim.zmarkt[z] = 0;
}

/** Kinds of the form events of swing and pylon, see livewire.ts. shot: the wire flies to a pole. The names for those of the poles are their own. */
export const LIVE = { shot: 1, off: 2, bounce: 3, crack: 4, ball: 5, blaze: 6 } as const;
export const POLE = { lit: 1, whip: 2 } as const;

export interface Splash {
  of: Source;
  by: number;
  x: number; y: number; r: number;
  dmg: number;
  /** Share of the damage that is missing at the edge, half of it if left out */
  fade?: number;
  /** Away from the middle, below 0 towards it */
  knock?: number;
  stun?: number;
  air?: number;
  chill?: number;
  /** Sets alight: seconds and damage per second */
  burn?: readonly [number, number];
  /** Id of a zombie that has had its share already */
  skip?: number;
  /** Share of the damage against players of another side */
  duel?: number;
  most?: number;
  /** Only those in this cone: direction and half its angle */
  cone?: readonly [number, number];
  flame?: boolean;
}
const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Everybody in a circle or a cone. Walls keep it off. Returns how many it hit. */
export function splash(sim: Sim, s: Splash): number {
  if (sim.replica) return 0;
  const { x, y, r, dmg, by, fade = 0.5, knock = 0, duel = 1, most = MOST } = s, source = SOURCE[s.of], p = sim.players[by]!;
  const reach = (tx: number, ty: number, d: number) => (!s.cone || d < 24 || off(Math.atan2(ty - y, tx - x), s.cone[0]) <= s.cone[1]) && !sim.map.walled(x, y, tx, ty);
  let hits = 0;
  sim.forNear(x, y, r, (z, d) => {
    if (hits >= most || sim.zhp[z]! <= 0 || sim.zid[z] === s.skip || !reach(sim.zx[z]!, sim.zy[z]!, d)) return;
    hits++;
    const a = Math.atan2(sim.zy[z]! - y, sim.zx[z]! - x), f = 1 - fade * Math.min(1, d / r);
    if (s.stun) daze(sim, z, s.stun);
    if (s.air) toss(sim, z, s.air);
    if (s.chill) chill(sim, z, s.chill);
    if (s.burn) ignite(sim, z, s.burn[0], s.burn[1], by, source, 1);
    if (dmg) sim.hurtZombie(z, dmg * f, Math.cos(a) * (knock || 1), Math.sin(a) * (knock || 1), by, false, !!s.flame, source);
  });
  for (const o of sim.players) {
    const d = hypot(o.x - x, o.y - y);
    if (o.id === by || !o.alive || !foes(o, p) || d > r + 14 || !reach(o.x, o.y, d)) continue;
    sim.strike(o, by, dmg * duel * (1 - fade * Math.min(1, d / r)), x, y, { source, knock, stun: Math.max(s.stun ?? 0, s.air ?? 0) || undefined, seeping: !!s.flame });
    hits++;
  }
  return hits;
}

export interface Strip {
  of: Source;
  by: number;
  /** From here on into this direction, so long, and half as wide to each side */
  x: number; y: number; a: number; long: number; half: number;
  dmg: number;
  stun?: number;
  knock?: number;
  /** Share of the damage against players of another side, half of it if left out */
  duel?: number;
  most?: number;
  /** Ids of those that have had their share, or -(player + 1). Whoever is hit now is added. */
  met?: Set<number>;
}
/** Everybody on a straight strip. Walls keep it off. */
export function strip(sim: Sim, { of, by, x, y, a, long, half, dmg, stun = 0, knock = 0, duel = 0.5, most = MOST, met }: Strip): void {
  if (sim.replica) return;
  const cx = Math.cos(a), cy = Math.sin(a), p = sim.players[by]!;
  const under = (tx: number, ty: number, r: number) => {
    const along = (tx - x) * cx + (ty - y) * cy;
    return along > -r && along < long + r && Math.abs((tx - x) * cy - (ty - y) * cx) < half + r && sim.map.lineOfSight(x, y, tx, ty);
  };
  let hits = 0;
  sim.forNear(x + (cx * long) / 2, y + (cy * long) / 2, long / 2 + half, (z) => {
    if (hits >= most || sim.zhp[z]! <= 0 || met?.has(sim.zid[z]!) || !under(sim.zx[z]!, sim.zy[z]!, radiusOf(sim, z) * 0.6)) return;
    hits++;
    met?.add(sim.zid[z]!);
    daze(sim, z, stun);
    sim.hurtZombie(z, dmg, cx * (knock || 1), cy * (knock || 1), by, false, false, SOURCE[of]);
  });
  for (const o of sim.players) {
    if (!o.alive || !foes(o, p) || met?.has(-(o.id + 1)) || !under(o.x, o.y, PLAYER_RADIUS)) continue;
    met?.add(-(o.id + 1));
    sim.strike(o, by, dmg * duel, x, y, { source: SOURCE[of], knock, stun });
  }
}

export interface Chain {
  of: Source;
  /** -1: nobody, then credit gets the numbers */
  by: number;
  credit?: number;
  /** Damage to players, who are in its way like everybody else then */
  wild?: number;
  x: number; y: number;
  /** How far the first jump goes, and all others */
  range: number;
  jump: number;
  /** How many it hits, and what is left of the damage after every jump */
  most: number;
  fade: number;
  dmg: number;
  stun?: number;
  duel?: number;
  /** Id of a zombie that has had its share already */
  skip?: number;
  /** Whoever this is true for is hit first */
  first?: (z: number) => boolean;
}
/** Lightning from one to the next, always to the closest that has not been hit. Its looks and sound are the event 'bolt'. Returns how many it hit. */
export function chain(sim: Sim, c: Chain): number {
  if (sim.replica) return 0;
  const met = new Set<number>(c.skip === undefined ? [] : [c.skip]), p = sim.players[c.by], source = SOURCE[c.of];
  const meant = (o: Player) => c.wild !== undefined || (!!p && foes(o, p));
  let { x, y } = c, dmg = c.dmg, n = 0;
  for (; n < c.most; n++) {
    let best = n ? c.jump : c.range, i = -1, who: Player | null = null;
    sim.forNear(x, y, best, (z, far) => {
      const d = !n && c.first?.(z) ? far / 100 : far;
      if (d < best && sim.zhp[z]! > 0 && !(sim.zrise[z]! > 0) && !met.has(sim.zid[z]!) && !sim.map.walled(x, y, sim.zx[z]!, sim.zy[z]!)) { best = d; i = z; }
    });
    for (const o of sim.players) {
      const d = hypot(o.x - x, o.y - y);
      if (d < best && visible(o) && meant(o) && !met.has(-(o.id + 1)) && !sim.map.walled(x, y, o.x, o.y)) { best = d; who = o; i = -1; }
    }
    if (i < 0 && !who) break;
    const tx = who ? who.x : sim.zx[i]!, ty = who ? who.y : sim.zy[i]!, a = Math.atan2(ty - y, tx - x);
    sim.events.push({ t: 'bolt', x, y, tx, ty, n });
    met.add(who ? -(who.id + 1) : sim.zid[i]!);
    if (who && c.wild !== undefined) sim.hurtPlayer(who, c.wild, x, y);
    if (who && c.wild === undefined) sim.strike(who, c.by, dmg * (c.duel ?? 1), x, y, { source, stun: c.stun });
    if (!who) {
      if (c.stun) daze(sim, i, c.stun);
      sim.hurtZombie(i, dmg, Math.cos(a), Math.sin(a), c.by, false, false, source, c.credit ?? c.by);
    }
    x = tx; y = ty; dmg *= c.fade;
  }
  return n;
}

export interface Shot { of: Source; tier: number; by: number; x: number; y: number; a: number; speed: number; range: number; dmg: number; knock?: number; pierce?: number; mode?: number }
/** One more projectile. On clients it is only decoration. Its rules are those of the level it belongs to. */
export function shoot(sim: Sim, s: Shot): void {
  sim.spawnBullet(s.x, s.y, s.a, s.speed, s.range / s.speed, s.dmg, s.knock ?? 0, s.pierce ?? 0, 0, s.by, false, false, SOURCE[s.of], s.tier, s.mode ?? 0);
}

/**
 * p.beat of a weapon whose levels count different things: each has five bits of its own, so it can count up to 31. A weapon with
 * two forms needs this as soon as two levels of one way count. Whoever shares one counter lets level I or II do the counting.
 */
export const COUNTS = 31;
export const beatOf = (p: Player, slot: 0 | 1, level: 2 | 3 | 4): number => (p.beat[slot] >> ((level - 2) * 5)) & COUNTS;
export function setBeat(p: Player, slot: 0 | 1, level: 2 | 3 | 4, n: number): void {
  const at = (level - 2) * 5;
  p.beat[slot] = (p.beat[slot] & ~(COUNTS << at)) | (Math.min(COUNTS, Math.max(0, n)) << at);
}

export interface Pieces { of: Source; angles: readonly number[]; speed: number; range: number; share: number; mode: number; knock?: number; pierce?: number }
/**
 * Bullet b breaks into smaller ones, at these angles to its way. They leave alone whom it has hit last. Give them a mode of their
 * own that breaks no more. For stops() and ends(), which also run on clients, where the pieces are only decoration.
 */
export function shatter(sim: Sim, b: number, { of, angles, speed, range, share, mode, knock, pierce }: Pieces): void {
  const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), dmg = (sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1)) * share;
  for (const off of angles) {
    const n = sim.bn;
    shoot(sim, { of, tier: sim.blevel[b]!, by: sim.bowner[b]!, x: sim.bx[b]!, y: sim.by[b]!, a: a + off, speed, range, dmg, knock, pierce, mode });
    if (sim.bn > n) for (const k of [3, 2, 1, 0]) sim.meet(n, sim.lastMet(b, k));
  }
}

/** Everybody on a straight line, half: how far to its sides. Nobody whose id is in met, and whoever it hits is put there. Returns how many. */
export function sever(sim: Sim, l: { of: Source; by: number; x: number; y: number; tx: number; ty: number; half: number; dmg: number; duel?: number; most?: number; met?: Set<number> }): number {
  if (sim.replica) return 0;
  const { x, y, tx, ty, half, dmg, by, duel = 1, most = MOST, met = new Set<number>() } = l, dx = tx - x, dy = ty - y, far = hypot(dx, dy) || 1, cx = dx / far, cy = dy / far;
  const off = (px: number, py: number, r: number) => { const along = Math.max(0, Math.min(far, (px - x) * cx + (py - y) * cy)); return hypot(px - x - cx * along, py - y - cy * along) > half + r; };
  let hits = 0;
  sim.forNear(x + dx / 2, y + dy / 2, far / 2 + half, (z) => {
    if (hits >= most || sim.zhp[z]! <= 0 || met.has(sim.zid[z]!) || off(sim.zx[z]!, sim.zy[z]!, radiusOf(sim, z))) return;
    met.add(sim.zid[z]!); hits++;
    sim.hurtZombie(z, dmg, cx, cy, by, false, false, SOURCE[l.of]);
  });
  for (const o of sim.players) {
    if (o.id === by || !o.alive || !foes(o, sim.players[by]!) || met.has(-(o.id + 1)) || off(o.x, o.y, 14)) continue;
    met.add(-(o.id + 1)); hits++;
    sim.strike(o, by, dmg * duel, x, y, { source: SOURCE[l.of] });
  }
  return hits;
}

/** Where most of them stand: the one with the most others within r, at least min and at most max away and in sight. null if there is nobody. */
export function thickest(sim: Sim, x: number, y: number, min: number, max: number, r: number): { x: number; y: number; n: number } | null {
  let best: { x: number; y: number; n: number } | null = null, looked = 0;
  sim.forNear(x, y, max, (z, d) => {
    if (d < min || looked >= 24 || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0) return;
    // Every third one is enough to find a crowd
    if (best && sim.zid[z]! % 3) return;
    looked++;
    const tx = sim.zx[z]!, ty = sim.zy[z]!;
    if (!sim.map.lineOfSight(x, y, tx, ty)) return;
    let n = 0;
    sim.forNear(tx, ty, r, () => { n++; });
    if (!best || n > best.n) best = { x: tx, y: ty, n };
  });
  return best;
}
export const radiusOf = (sim: Sim, z: number): number => ZOMBIES[sim.ztype[z]!]!.radius;
