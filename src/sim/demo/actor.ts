/**
 * One of the two behind the menus. A scene says where to be, where to look and whether to shoot, and this walks there, turns and pulls the
 * trigger like somebody who has done it before: no step without a reason, eyes and gun always in the same direction, short bursts.
 */
import { THROW, capacity, isBig, throwStrength, weaponOf, type AbilityId } from '../content';
import { COLS, ROWS, type GameMap } from '../map';
import { rungOf } from '../rung';
import { BTN_ABILITY2, BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, PLAYER_RADIUS, TICK, akimbo, angleDiff, reloadOf, type Player, type PlayerInput, type Sim } from '../sim';
import { hypot } from '../hypot';

export interface Point { x: number; y: number }
export const far = (a: Point, b: Point): number => hypot(a.x - b.x, a.y - b.y);
export const towards = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x);
export const ahead = ({ x, y }: Point, a: number, d: number): Point => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });

/** Somebody fits through on the straight way */
export function passes(map: GameMap, a: Point, b: Point, room = PLAYER_RADIUS + 2): boolean {
  const d = far(a, b) || 1, nx = (-(b.y - a.y) / d) * room, ny = ((b.x - a.x) / d) * room;
  return [-1, 0, 1].every((s) => map.lineOfSight(a.x + nx * s, a.y + ny * s, b.x + nx * s, b.y + ny * s));
}

/** Radians per second they turn at most, looking around and with somebody in their sights, and how soon that is reached */
const TURNS = { calm: 4.5, aims: 10, gain: 11, soon: 14 };
/** Px: close enough to stand still, and so far off before another step is worth it. slows: from here on slower and slower. */
const STAND = { at: 3, off: 13, slows: 34 };
/** Of quick guns: seconds of a burst and of the pause after it */
const BURST = { on: 0.42, off: 0.2, below: 0.15 };
/** holds: seconds a bow stays drawn with nobody in sight. eases: so much of the draw goes back in a second. */
const BOW = { holds: 0.5, eases: 6 };
/** Px: closer than that everybody is shot at, wherever they should look. sight: nobody shoots further, it would be outside of the picture */
const NEAR = 105, SIGHT = 430;
/** Whoever has not come this far, in px, after so many seconds has something in the way */
const STUCK = { px: 12, seconds: 0.6 };
/** Px: whoever is this close is too close for a gun, one step back. room: so far off they have to be before it goes on. bat: with a gun that is ready only from here on. pass: they walk around each other. mate: closer than that to the other one, and it is everybody's business. leash: further apart a step back leads to the other one */
const CLOSE = { off: 50, room: 95, mate: 130, bat: 40, pass: 44, leash: 220 };

/** What they do to a crowd by themselves, and when: so many within so many px */
const CROWD: Partial<Record<AbilityId, { n: number; within: number }>> = { storm: { n: 6, within: 210 }, knives: { n: 5, within: 190 }, sic: { n: 3, within: 330 }, raise: { n: 5, within: 330 }, turret: { n: 6, within: 400 } };
/** A grenade goes where so many are within so many px of each other, between these distances from whoever throws it, and not at the other one's feet. ahead: px that they come closer until it goes off. */
const LOB = { n: 5, within: 85, near: 150, far: 330, mate: 150, ahead: 50 };
/** Seconds between two such things, no matter who of them does it: each of them should be seen */
const TURN = 1.8;

export class Actor {
  /** Where to look when there is nobody to shoot at. null: where they walk */
  eyes: number | null = null;
  /** The part of the field that is theirs, in both directions from where the eyes are */
  sector = Math.PI;
  /** They may shoot */
  free = true;
  /** Loads as soon as something is missing */
  loads = false;
  /** How far they let their eyes wander, in radians */
  scan = 0.22;
  /** A grenade goes there, and then this is null */
  lob: Point | null = null;
  /** Keeps the grenade for what the scene does with it */
  saves = false;
  usedAt = -9;
  /** The number of the zombie in their sights, 0: none */
  target = 0;
  shotAt = -9;
  /** Something was in the way and they have stopped */
  blocked = false;

  private goal: Point | null = null;
  private pace = 1;
  private via: Point | null = null;
  private readonly flow = new Int16Array(COLS * ROWS);
  private vx = 0;
  private vy = 0;
  private turn = 0;
  private walks = false;
  /** Where they were when they last had got somewhere */
  private from = { x: 0, y: 0, at: 0 };
  private backAt = -9;
  /** Of the other one, where they walk past: 1 or -1, 0: they are not in the way */
  private side = 0;
  private throws = 0;
  private burst = 0;
  private seenAt = -9;
  private struckAt = -9;

  constructor(private readonly sim: Sim, readonly pid: 0 | 1) {}

  get p(): Player { return this.sim.players[this.pid]!; }
  get there(): boolean { return !this.goal || far(this.p, this.goal) < STAND.off + 4; }
  get empty(): boolean { const { p } = this, size = this.size; return size > 0 && p.ammo[0] <= 0; }
  get wantsMore(): boolean { return this.size > 0 && this.p.ammo[0] < this.size * 0.75; }
  get busy(): boolean { return reloadOf(this.p, 0) > 0; }
  get walking(): boolean { return this.walks; }
  private get size(): number { const w = this.p.weapons[0]; return capacity(w.id, rungOf(w)); }

  go(to: Point, pace = 1): void {
    this.pace = pace;
    if (this.goal && far(this.goal, to) < 2) return;
    // A goal that moves a little does not begin a new way
    if (!this.goal || far(this.goal, to) > 24) this.from = { x: this.p.x, y: this.p.y, at: this.sim.time };
    this.goal = { x: to.x, y: to.y };
    this.via = null;
    this.blocked = false;
    this.sim.map.updateFlow([to], this.flow);
  }
  stay(): void { this.goal = null; this.walks = false; }

  input(mate: Actor): PlayerInput {
    const { p, sim } = this, i = this.pick(mate), step = this.steer(mate.p);
    const foe = i < 0 ? null : { x: sim.zx[i]!, y: sim.zy[i]! }, at = this.lob ?? foe;
    const idle = this.eyes ?? (this.walks ? Math.atan2(this.vy, this.vx) : p.face);
    const want = at ? towards(p, at) : idle + (this.walks && this.eyes === null ? 0 : this.scan * Math.sin(sim.time * 1.15 + this.pid * 2.4));
    const most = at ? TURNS.aims : TURNS.calm, rate = Math.max(-most, Math.min(most, angleDiff(want, p.face) * TURNS.gain));
    this.turn += (rate - this.turn) * (1 - Math.exp(-TURNS.soon * 3 * TICK));
    const face = p.face + this.turn * TICK, off = Math.abs(angleDiff(want, face));
    let buttons = this.trigger(foe, off, mate);
    if (this.special(mate)) buttons |= BTN_ABILITY2;
    if (this.loads && !foe && this.wantsMore && !this.busy && sim.tick % 2) buttons |= BTN_RELOAD;
    if (buttons & (BTN_PRIMARY | BTN_SECONDARY)) this.shotAt = sim.time;
    return { mx: step.x, my: step.y, ax: Math.cos(face), ay: Math.sin(face), buttons };
  }

  get ready(): boolean { return this.p.abilityCd[1] <= 0; }
  /** Against a crowd: aims a grenade, or true for what works right away */
  private special(mate: Actor): boolean {
    const { p, sim } = this, { id } = p.abilities[1], rule = CROWD[id];
    if (sim.tick % 8 !== this.pid * 4 || this.lob || !this.ready || sim.time < Math.max(this.usedAt, mate.usedAt) + TURN) return false;
    if (rule) {
      if (this.count(p, rule.within) < rule.n) return false;
      // It stands in the way for a while, so not next to a wall
      if (id === 'turret' && ![0, 1, 2, 3, 4, 5].every((k) => passes(sim.map, p, ahead(p, (k * Math.PI) / 3, 50), 4))) return false;
      this.usedAt = sim.time;
      return true;
    }
    if (id !== 'grenade' || this.saves || !this.free) return false;
    let most = LOB.n - 1;
    for (let i = 0; i < sim.zn; i++) {
      const at = { x: sim.zx[i]!, y: sim.zy[i]! }, d = far(at, p);
      if (sim.zhp[i]! <= 0 || sim.zrise[i]! > 0 || d < LOB.near || d > LOB.far || far(at, mate.p) < LOB.mate || !sim.map.lineOfSight(p.x, p.y, at.x, at.y)) continue;
      const n = this.count(at, LOB.within);
      if (n <= most) continue;
      most = n;
      this.lob = ahead(at, towards(at, p), LOB.ahead);
    }
    if (this.lob) this.usedAt = sim.time;
    return false;
  }
  /** How many stand there */
  private count(at: Point, within: number): number {
    const { sim } = this;
    let n = 0;
    for (let i = 0; i < sim.zn; i++) if (sim.zhp[i]! > 0 && sim.zrise[i]! <= 0 && hypot(sim.zx[i]! - at.x, sim.zy[i]! - at.y) < within) n++;
    return n;
  }

  private trigger(foe: Point | null, off: number, mate: Actor): number {
    if (foe) this.seenAt = this.sim.time;
    if (this.lob) return this.throwIt(this.lob, off);
    if (foe && (this.free || far(this.p, foe) < NEAR)) return this.shoot(foe, off, mate);
    return this.p.charge > 0 ? this.eases() : 0;
  }
  /** Nobody to shoot at: the bow stays drawn for a moment, then the string goes back slowly and without a shot. The rules only know letting go. */
  private eases(): number {
    const { p, sim } = this;
    if (sim.time < this.seenAt + BOW.holds) return BTN_PRIMARY;
    p.charge -= TICK * BOW.eases;
    if (p.charge > 0.1) return BTN_PRIMARY;
    p.charge = 0;
    return 0;
  }

  /** The closest one in their part of the field, or whoever comes too close. Each takes one of their own if there are several, except when the other one needs help. */
  private pick(mate: Actor): number {
    const { sim, p } = this, w = weaponOf(p.weapons[0]), reach = Math.min(SIGHT, w.range! * 0.95), middle = this.eyes ?? p.face;
    let best = -1, least = 1e9;
    for (let i = 0; i < sim.zn; i++) {
      if (sim.zhp[i]! <= 0 || sim.zrise[i]! > 0.25) continue;
      const x = sim.zx[i]!, y = sim.zy[i]!, d = hypot(x - p.x, y - p.y);
      const near = far({ x, y }, mate.p) < CLOSE.mate;
      if (d > reach || (d > NEAR && !near && Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), middle)) > this.sector)) continue;
      const id = sim.zid[i]!, cost = d + (near ? -90 : 0) + (mate.target === id && !near && !isBig(sim.ztype[i]!) ? 110 : 0) - (this.target === id ? 70 : 0);
      if (cost >= least || !sim.map.lineOfSight(p.x, p.y, x, y)) continue;
      least = cost; best = i;
    }
    this.target = best < 0 ? 0 : sim.zid[best]!;
    return best;
  }

  private shoot(foe: Point, off: number, mate: Actor): number {
    const { p } = this, def = weaponOf(p.weapons[0]), d = far(p, foe), o = mate.p;
    // A blow is over before the gun is back in their hands
    const struck = this.sim.time < this.struckAt + 0.35;
    if (weaponOf(p.weapons[1]).kind === 'melee' && d < (struck || this.busy || this.empty ? weaponOf(p.weapons[1]).range! : CLOSE.bat)) {
      if (off >= 0.7) return 0;
      this.struckAt = this.sim.time;
      return BTN_SECONDARY;
    }
    if (struck) return 0;
    // Never past the ear of the other one
    const a = towards(p, foe), dx = o.x - p.x, dy = o.y - p.y, along = dx * Math.cos(a) + dy * Math.sin(a), beside = Math.abs(dy * Math.cos(a) - dx * Math.sin(a));
    const lined = off < Math.max(0.09, Math.min(0.3, 20 / d)) && !(along > 0 && along < d && beside < 20);
    if (def.draw) return p.charge >= 1 && lined ? 0 : BTN_PRIMARY;
    if (!lined || (this.busy && p.ammo[0] <= 0)) return 0;
    if (def.cooldown < BURST.below) {
      this.burst = (this.burst + TICK) % (BURST.on + BURST.off);
      if (this.burst > BURST.on) return 0;
    }
    return akimbo(p) ? BTN_PRIMARY | BTN_SECONDARY : BTN_PRIMARY;
  }

  /** Holds the key as long as it takes to get there, as soon as they look there */
  private throwIt(to: Point, off: number): number {
    const seconds = Math.max(TICK * 2, throwStrength(far(this.p, to)) * THROW.full);
    if (!this.throws && off > 0.05) return 0;
    this.throws += TICK;
    if (this.throws <= seconds) return BTN_ABILITY2;
    this.throws = 0;
    this.lob = null;
    return 0;
  }

  /** Where the feet go: straight on if there is room, otherwise around what stands there. Speeds up and slows down softly. */
  private steer(mate: Point): Point {
    const { goal, p, sim } = this;
    // In a storm of bullets nobody takes a step
    if (p.storm > 0) { this.walks = false; this.vx = this.vy = 0; return { x: 0, y: 0 }; }
    let x = 0, y = 0;
    const d = goal ? far(p, goal) : 0;
    const walked = this.walks;
    this.walks = !!goal && d > (walked ? STAND.at : STAND.off);
    if (this.walks && !walked) this.from = { x: p.x, y: p.y, at: sim.time };
    if (goal && this.walks) {
      if (far(p, this.from) > STUCK.px) this.from = { x: p.x, y: p.y, at: sim.time };
      if (sim.time - this.from.at > STUCK.seconds) { this.blocked = d > STAND.off; this.stay(); return { x: 0, y: 0 }; }
      // The next one only when they have reached it or cannot get there: at a corner two of them would take turns
      if (!this.via || far(p, this.via) < 16 || (sim.tick % 10 === this.pid * 5 && (passes(sim.map, p, goal) || !passes(sim.map, p, this.via, PLAYER_RADIUS - 4)))) this.via = this.next(goal);
      const pace = this.pace * Math.min(1, 0.35 + d / STAND.slows), a = towards(p, this.around(mate, towards(p, this.via), d) ?? this.via);
      x = Math.cos(a) * pace; y = Math.sin(a) * pace;
    }
    const back = this.stepBack(mate);
    if (back) {
      x = back.x; y = back.y;
      this.walks = false;
      this.backAt = sim.time;
      this.from.at = sim.time;
    }
    // And not forward again before there is room, or they would tremble
    if (!back && sim.time < this.backAt + 1.2 && this.closest() < CLOSE.room) { x = y = 0; this.walks = false; }
    const k = 1 - Math.exp(-(this.walks || back ? 11 : 22) * TICK);
    this.vx += (x - this.vx) * k; this.vy += (y - this.vy) * k;
    return hypot(this.vx, this.vy) < 0.06 ? { x: 0, y: 0 } : { x: this.vx, y: this.vy };
  }

  /** Around the other one and not through them: a place at that side of them where there is room, and the same one until they are past */
  private around(mate: Point, way: number, left: number): Point | null {
    const { p, sim } = this, gap = far(p, mate), off = angleDiff(towards(p, mate), way);
    if (gap > CLOSE.pass || left < gap + CLOSE.pass || Math.abs(off) > 1.3) { this.side = 0; return null; }
    const spot = (side: number) => ahead(mate, way + (side * Math.PI) / 2, CLOSE.pass * 0.85), near = off < 0 ? 1 : -1;
    this.side ||= [near, -near].find((side) => passes(sim.map, p, spot(side))) ?? 0;
    return this.side ? spot(this.side) : null;
  }
  private closest(): number {
    const { p, sim } = this;
    let d = 1e9;
    for (let i = 0; i < sim.zn; i++) if (sim.zhp[i]! > 0 && sim.zrise[i]! <= 0) d = Math.min(d, hypot(sim.zx[i]! - p.x, sim.zy[i]! - p.y));
    return d;
  }
  /** Away from whoever is so close that the gun is past them already */
  private stepBack(mate: Point): Point | null {
    const { p, sim } = this;
    let x = 0, y = 0;
    for (let i = 0; i < sim.zn; i++) {
      const dx = p.x - sim.zx[i]!, dy = p.y - sim.zy[i]!, d = hypot(dx, dy);
      if (d >= CLOSE.off || sim.zhp[i]! <= 0 || sim.zrise[i]! > 0) continue;
      x += dx / (d || 1); y += dy / (d || 1);
    }
    if (!x && !y) return null;
    // And not away from the other one for ever
    const gap = far(p, mate);
    if (gap > CLOSE.leash) { const k = Math.min(2.5, gap / CLOSE.leash); x += ((mate.x - p.x) / gap) * k; y += ((mate.y - p.y) / gap) * k; }
    const a = Math.atan2(y, x);
    // To the side if there is a wall behind them
    const way = [0, 0.8, -0.8, 1.5, -1.5].find((side) => passes(sim.map, p, ahead(p, a + side, 26)));
    return way === undefined ? null : ahead({ x: 0, y: 0 }, a + way, 0.9);
  }

  /** The furthest place on the way that can be reached straight */
  private next(goal: Point): Point {
    const { p, sim: { map }, flow } = this;
    if (passes(map, p, goal)) return goal;
    let at: Point = p, best: Point | null = null;
    for (let n = 0; n < 14; n++) {
      map.steer(at.x, at.y, flow);
      const to = { x: map.ox, y: map.oy };
      if (best && !passes(map, p, to)) break;
      best = at = to;
    }
    return best ?? goal;
  }
}
