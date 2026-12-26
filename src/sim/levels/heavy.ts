/** Bat, sledgehammer, chainsaw, ram, shockwave, dash and grenade. See docs/levels.md. */
import { halt } from '../bosses/digger';
import { DUEL, RAM, SHOCKWAVE, THROW, ZONES, Z_BRUTE, Z_EGG, isBig, isBoss, isLoose, abilityPower, byTier, grenadeRadius, type AbilityId, type WeaponId } from '../content';
import { foes } from '../duel';
import { PLAYER_RADIUS, TICK, angleDiff, type Grenade, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, addZone, nearest } from '../units';
import { rulesOf } from '.';
import { MOST, daze, hurl, shoot, show, splash, strip, toss } from './toolbox';
import type { AbilityLevels, Strike, WeaponLevels } from './types';

/** Kinds of the form events. The jumps of the ball of a grand slam are ball + 1 to 5. */
export const BAT = { clash: 1, fly: 2, ball: 2 } as const;
export const SLEDGE = { crack: 1, anvil: 2, shadow: 3, impact: 4 } as const;
export const SAW = { rev: 1, waltz: 2 } as const;
export const RAMMED = { heap: 1, quake: 2, gear: 3, boom: 4 } as const;
export const SHOCK = { after: 1, fall: 2, fault: 3, broken: 4, step: 5 } as const;
export const DASHED = { slip: 1, bump: 2, encore: 3, echo: 4 } as const;
/** The rings of a holy grenade are ring + 1 to 3 */
export const GRENADE = { splinters: 1, second: 2, ring: 2 } as const;

// ── What several of them need ────────────────────────────────────

interface Due { at: number; run: () => void }
const waiting = new WeakMap<Player, Due[]>();
/** Something that happens in a moment. Only on the server, only for what is over soon, so saves do without. */
export function later(sim: Sim, p: Player, seconds: number, run: () => void): void {
  if (sim.replica) return;
  const list = waiting.get(p) ?? waiting.set(p, []).get(p)!;
  list.push({ at: sim.tick + Math.round(seconds / TICK), run });
}
export function runDue(sim: Sim, p: Player): void {
  const list = waiting.get(p);
  if (!list?.length || sim.replica) return;
  waiting.set(p, list.filter((d) => d.at > sim.tick));
  // What was still open when its owner fell is forgotten
  for (const d of list) if (d.at <= sim.tick && d.at > sim.tick - 30) d.run();
}
export const placeOf = (sim: Sim, id: number): number => sim.zid.subarray(0, sim.zn).indexOf(id);
interface Stop { id: number; x: number; y: number }
/** Whoever is closest and has not been met yet: a zombie, or -(player + 1). null: nobody in reach */
function next(sim: Sim, p: Player, x: number, y: number, range: number, met: ReadonlySet<number>): Stop | null {
  let best = range, found: Stop | null = null;
  const consider = (id: number, tx: number, ty: number) => {
    const d = Math.hypot(tx - x, ty - y);
    if (d < best && !met.has(id) && sim.map.lineOfSight(x, y, tx, ty)) { best = d; found = { id, x: tx, y: ty }; }
  };
  sim.forNear(x, y, range, (z) => { if (sim.zhp[z]! > 0) consider(sim.zid[z]!, sim.zx[z]!, sim.zy[z]!); });
  for (const o of sim.players) if (o.alive && foes(o, p)) consider(-(o.id + 1), o.x, o.y);
  return found;
}
/** What a swing does, before luck and whatever cut() says */
const blow = (s: Strike): number => s.sim.damageOf(s.p, s.def.damage * s.boost * s.power, 'melee');

// ── Bat ──────────────────────────────────────────────────────────

/** Mode of a home run */
export const HOMER = 1;
/** p.beat of its slot. swing: what every swing adds, rest: every tick without one. Full: the next one is a home run */
const WINDUP = { full: 240, swing: 60, rest: 4 };
export const windup = (beat: number): number => Math.min(1, beat / WINDUP.full);
/** Whoever is knocked away: how many of a swing count, how far they get and how long that takes, share of the damage for whom they hit */
const SLUG = { most: 4, far: 75, seconds: 0.2, r: 12, damage: 0.5, knock: 200, hits: 1 };
const HOME = { damage: 2.5, duel: 1.5, far: 400, seconds: 0.45, hits: 6 };
/** Every jump of the ball hits harder than the one before */
const SLAM = { most: 5, first: 260, next: 180, damage: 0.7, more: 1.2, leg: 0.1, knock: 160, duel: 0.4 };

/** Somebody on their way through the air. Dead or alive, the others feel it. */
interface Body { x: number; y: number; vx: number; vy: number; until: number; tick: number; dmg: number; left: number; met: Set<number> }
const bodies = new WeakMap<Player, Body[]>();
/** Whom the swing that is going on has hit. Only for the length of one attack(). */
let struck: { id: number; x: number; y: number }[] = [];

function note(s: Strike, z: number): number {
  if (s.sim.replica) return 1;
  // The first one of a home run flies right out of the field, unless it is a boss
  if (s.mode === HOMER && !struck.length) hurl(s.sim, z, Math.cos(s.p.face) * HOME.far, Math.sin(s.p.face) * HOME.far, HOME.seconds, s.p.id, 0);
  struck.push({ id: s.sim.zid[z]!, x: s.sim.zx[z]!, y: s.sim.zy[z]! });
  return 1;
}
function send(s: Strike): void {
  const { sim, p } = s, hit = struck;
  struck = [];
  if (sim.replica || !hit.length) return;
  const met = new Set(hit.map((h) => h.id)), list = bodies.get(p) ?? bodies.set(p, []).get(p)!, dmg = blow(s) * SLUG.damage;
  hit.slice(0, SLUG.most).forEach((h, n) => {
    const homer = s.mode === HOMER && !n, a = homer ? p.face : Math.atan2(h.y - p.y, h.x - p.x), { far, seconds, hits } = homer ? HOME : SLUG, v = far / seconds;
    list.push({ x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, until: sim.tick + Math.round(seconds / TICK), tick: sim.tick, dmg, left: hits, met });
    if (homer) show(sim, 'bat', s.tier, BAT.fly, { x: h.x, y: h.y, a, player: p.id });
  });
}
function stepBodies(sim: Sim, p: Player, slot: 0 | 1): void {
  const list = bodies.get(p), { tier } = p.weapons[slot];
  if (!list?.length || sim.replica) return;
  bodies.set(p, list.filter((b) => {
    if (b.tick === sim.tick) return true;
    b.tick = sim.tick; b.x += b.vx * TICK; b.y += b.vy * TICK;
    if (sim.map.isSolid(b.x, b.y) || sim.map.isBlocked(b.x, b.y)) return false;
    const a = Math.atan2(b.vy, b.vx);
    sim.forNear(b.x, b.y, SLUG.r, (z) => {
      if (b.left <= 0 || sim.zhp[z]! <= 0 || b.met.has(sim.zid[z]!)) return;
      b.left--; b.met.add(sim.zid[z]!);
      show(sim, 'bat', tier, BAT.clash, { x: sim.zx[z]!, y: sim.zy[z]!, a, player: p.id });
      sim.hurtZombie(z, b.dmg, Math.cos(a) * SLUG.knock, Math.sin(a) * SLUG.knock, p.id, false, false, SOURCE.bat);
    });
    return b.left > 0 && sim.tick < b.until;
  }));
}
function windUp(sim: Sim, p: Player, slot: 0 | 1): void {
  stepBodies(sim, p, slot);
  if (p.weaponCd[slot] <= 0 && p.beat[slot] < WINDUP.full) p.beat[slot] = Math.min(WINDUP.full, p.beat[slot] + WINDUP.rest);
}
/** The ball of light on its way from one to the next */
function jump(sim: Sim, p: Player, tier: number, x: number, y: number, dmg: number, n: number, met: Set<number>): void {
  const to = n > SLAM.most ? null : next(sim, p, x, y, n > 1 ? SLAM.next : SLAM.first, met);
  if (!to) return;
  const a = Math.atan2(to.y - y, to.x - x);
  met.add(to.id);
  show(sim, 'bat', tier, BAT.ball + n, { x, y, a, n: Math.round(Math.hypot(to.x - x, to.y - y) / 2), player: p.id });
  later(sim, p, SLAM.leg, () => {
    const z = placeOf(sim, to.id), o = to.id < 0 ? sim.players[-to.id - 1] : undefined, at = z >= 0 ? { x: sim.zx[z]!, y: sim.zy[z]! } : o ?? to;
    if (z >= 0) sim.hurtZombie(z, dmg, Math.cos(a) * SLAM.knock, Math.sin(a) * SLAM.knock, p.id, false, false, SOURCE.bat);
    if (o) sim.strike(o, p.id, dmg * SLAM.duel, x, y, { source: SOURCE.bat, knock: SLAM.knock });
    jump(sim, p, tier, at.x, at.y, dmg * SLAM.more, n + 1, met);
  });
}

// ── Sledgehammer ─────────────────────────────────────────────────

/** Mode of a blow that calls a meteor */
export const METEOR = 1;
/** Ahead of the blow. every: so many ticks between two looks at who steps on it. damage: share of the blow */
export const CRACK = { long: 140, half: 20, seconds: 2, most: 3, every: 6, stun: 0.6, damage: 0.12 };
const ANVIL = { more: 1.6 };
/** p.beat of its slot: how hot the head is. A blow that hits heats it, one on somebody who is stunned twice as much. */
const HEAT = 4;
export const METEORS = { min: 70, far: 220, ahead: 150, cone: 0.7, delay: 0.4, r: 92, damage: 0.9, knock: 260, air: 0.7, duel: 0.5 };
export const heat = (beat: number): number => Math.min(1, beat / HEAT);

interface Crack { x: number; y: number; a: number; until: number; tick: number; dmg: number; met: Set<number> }
const cracks = new WeakMap<Player, Crack[]>();
function split(s: Strike): void {
  const { sim, p } = s, x = p.x + Math.cos(p.face) * 30, y = p.y + Math.sin(p.face) * 30;
  show(sim, 'sledge', s.tier, SLEDGE.crack, { x, y, a: p.face, player: p.id, seen: true });
  if (sim.replica) return;
  const list = cracks.get(p) ?? cracks.set(p, []).get(p)!;
  if (list.length >= CRACK.most) list.shift();
  list.push({ x, y, a: p.face, until: sim.tick + Math.round(CRACK.seconds / TICK), tick: sim.tick, dmg: blow(s) * CRACK.damage, met: new Set() });
}
function trip(sim: Sim, p: Player): void {
  runDue(sim, p);
  const list = cracks.get(p);
  if (!list?.length || sim.replica || sim.tick % CRACK.every) return;
  cracks.set(p, list.filter((c) => {
    if (c.tick !== sim.tick) strip(sim, { of: 'sledge', by: p.id, x: c.x, y: c.y, a: c.a, long: CRACK.long, half: CRACK.half, dmg: c.dmg, stun: CRACK.stun, met: c.met });
    c.tick = sim.tick;
    return sim.tick < c.until;
  }));
}
/** Zombies that lie on the anvil: they stay where they are. Only for the length of one attack(). */
let held: number[] = [];
function forge(s: Strike, z: number): number {
  if (s.sim.zstun[z]! <= 0 && s.sim.zair[z]! <= 0) return 1;
  held.push(z);
  return ANVIL.more;
}
function keep(s: Strike): number {
  const { sim, p } = s, n = held.length;
  if (!sim.replica) for (const z of held) sim.zkx[z] = sim.zky[z] = 0;
  if (n) show(sim, 'sledge', s.tier, SLEDGE.anvil, { x: p.x + Math.cos(p.face) * 62, y: p.y + Math.sin(p.face) * 62, a: p.face, n, player: p.id });
  held = [];
  split(s);
  return n;
}
/** Where one looks: the closest one there, otherwise the ground ahead */
function aimed(sim: Sim, p: Player): { x: number; y: number } {
  let best = 1e9, at = { x: p.x + Math.cos(p.face) * METEORS.ahead, y: p.y + Math.sin(p.face) * METEORS.ahead };
  const consider = (x: number, y: number) => {
    const d = Math.hypot(x - p.x, y - p.y), off = Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)), worth = d + off * 200;
    if (d < METEORS.min || d > METEORS.far || off > METEORS.cone || worth >= best || !sim.map.lineOfSight(p.x, p.y, x, y)) return;
    best = worth; at = { x, y };
  };
  sim.forNear(p.x, p.y, METEORS.far, (z) => { if (sim.zhp[z]! > 0) consider(sim.zx[z]!, sim.zy[z]!); });
  for (const o of sim.players) if (o.alive && foes(o, p)) consider(o.x, o.y);
  return at;
}
function meteor(s: Strike): void {
  const { sim, p, tier } = s;
  if (sim.replica) return;
  const { x, y } = aimed(sim, p), dmg = blow(s) * METEORS.damage;
  show(sim, 'sledge', tier, SLEDGE.shadow, { x, y, a: p.face, player: p.id });
  later(sim, p, METEORS.delay, () => {
    show(sim, 'sledge', tier, SLEDGE.impact, { x, y, player: p.id });
    splash(sim, { of: 'sledge', by: p.id, x, y, r: METEORS.r, dmg, fade: 0.4, knock: METEORS.knock, air: METEORS.air, duel: METEORS.duel });
  });
}

// ── Chainsaw ─────────────────────────────────────────────────────

/** Mode of a turn of the waltz */
export const WALTZ = 1;
const BITE = { most: 3, spinning: 5, seconds: 0.18 };
/**
 * p.beat of its slot: how often it is revved up, times 64, and what is left of that in steps of two ticks. The third gear of
 * level IV is the waltz. saw: so many seconds in somebody big count like a kill. pull: speed for its owner, every bite
 */
const REVS = { most: 3, seconds: 2, faster: 0.12, pull: 16, saw: 1.2, waltz: 1 };
const STEP = 64;
export const revs = (beat: number): number => beat >> 6;
export const waltzing = (p: Player, slot: 0 | 1): boolean => p.weapons[slot].id === 'chainsaw' && p.weapons[slot].tier >= 4 && revs(p.beat[slot]) >= REVS.most;

let gripped = 0;
function grip(s: Strike, z: number): number {
  const { sim } = s, big = isBig(sim.ztype[z]!);
  // A boss is too strong to be held
  if (!isBoss(sim.ztype[z]!) && gripped++ < (s.mode === WALTZ ? BITE.spinning : BITE.most)) daze(sim, z, BITE.seconds);
  if (big && s.tier >= 3) labour(s);
  return 1;
}
/** How long it has been in somebody big. Only the server counts. */
const labours = new WeakMap<Player, number>();
function labour(s: Strike): void {
  if (s.sim.replica) return;
  const t = (labours.get(s.p) ?? 0) + s.def.cooldown;
  labours.set(s.p, t >= REVS.saw ? 0 : t);
  if (t >= REVS.saw) rev(s.sim, s.p, s.slot);
}
function rev(sim: Sim, p: Player, slot: 0 | 1): void {
  const { tier } = p.weapons[slot];
  if (waltzing(p, slot)) return;
  const n = Math.min(REVS.most, revs(p.beat[slot]) + 1), waltz = tier >= 4 && n === REVS.most, before = revs(p.beat[slot]);
  p.beat[slot] = n * STEP + Math.round((waltz ? REVS.waltz : REVS.seconds) / TICK / 2);
  if (n > before) show(sim, 'chainsaw', tier, waltz ? SAW.waltz : SAW.rev, { x: p.x, y: p.y, a: p.face, n, player: p.id });
}
function coolDown(sim: Sim, p: Player, slot: 0 | 1): void {
  const beat = p.beat[slot];
  if (!beat || sim.tick & 1) return;
  p.beat[slot] = beat % STEP <= 1 ? 0 : beat - 1;
}
function throttle(s: Strike): void {
  const { p, slot } = s, n = revs(p.beat[slot]);
  if (!n) return;
  p.weaponCd[slot] *= 1 - REVS.faster * n;
  p.kx += Math.cos(p.face) * REVS.pull * n;
  p.ky += Math.sin(p.face) * REVS.pull * n;
}

// ── Ram ──────────────────────────────────────────────────────────

/** power: factor on its damage by level, because more of them are hit and some of it twice */
const PLOUGH = { most: 8, ahead: 32, row: 20, side: 21, stun: 0.9, power: [1, 1.2, 0.9, 0.85, 1.05] };
const WRECK = { r: 120, stun: 0.8, damage: 0.8, knock: 180, duel: 0.5 };
/** At the end of a train: like a barrel that hurts nobody else */
const TRAIN = { longer: 2, r: 130, damage: 1.5, knock: 420, stun: 0.6, duel: 0.5 };

/** Whom it pushes along, and whom it has already hit */
const loads = new WeakMap<Player, { ids: number[]; met: Set<number> }>();
const ramDamage = (sim: Sim, p: Player, tier: number) => sim.damageOf(p, RAM.damage * abilityPower(tier) * PLOUGH.power[tier - 1]!, 'melee');

/** Level I: whoever is in the way is thrown aside. Whoever is stunned has already been hit, unless somebody keeps count: then a stamp before it does not matter. */
function throwAside(sim: Sim, p: Player, tier: number, met?: Set<number>, catches?: (z: number) => boolean): void {
  if (sim.replica) return;
  const a = p.dashA, dmg = ramDamage(sim, p, tier);
  sim.forNear(p.x, p.y, PLAYER_RADIUS + RAM.reach, (z) => {
    if (met ? met.has(sim.zid[z]!) : sim.zstun[z]! > 0) return;
    met?.add(sim.zid[z]!);
    const caught = catches?.(z);
    sim.zstun[z] = RAM.stun;
    halt(sim, z);
    // Out of the way, to the side they are on
    const side = Math.sign(angleDiff(Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), a)) || 1, push = caught ? 1 : RAM.knock;
    sim.hurtZombie(z, dmg, Math.cos(a + side * 0.6) * push, Math.sin(a + side * 0.6) * push, p.id, false, false, SOURCE.ram);
  });
  for (const o of sim.players) {
    if (!foes(o, p) || !o.alive || o.invuln > 0 || Math.hypot(o.x - p.x, o.y - p.y) > PLAYER_RADIUS * 2 + RAM.reach) continue;
    sim.strike(o, p.id, dmg, p.x, p.y, { source: SOURCE.ram, knock: RAM.knock, stun: RAM.stun });
    o.invuln = Math.max(o.invuln, DUEL.thrown);
  }
}
function plough(sim: Sim, p: Player, tier: number): void {
  if (sim.replica) return;
  const { ids: load, met } = loads.get(p) ?? loads.set(p, { ids: [], met: new Set() }).get(p)!, cx = Math.cos(p.dashA), cy = Math.sin(p.dashA);
  throwAside(sim, p, tier, met, (z) => {
    if (load.length >= PLOUGH.most || !isLoose(sim.ztype[z]!) || (tier < 5 && sim.ztype[z] === Z_BRUTE)) return false;
    load.push(sim.zid[z]!);
    return true;
  });
  // In front of the horn, three in a row
  load.forEach((id, n) => {
    const z = placeOf(sim, id);
    if (z < 0 || sim.zhp[z]! <= 0) return;
    const side = (((n + 1) % 3) - 1) * PLOUGH.side, there = (d: number) => [p.x + cx * d - cy * side, p.y + cy * d + cx * side] as const;
    // Squeezed together in front of a wall, never pushed into it
    let ahead = PLOUGH.ahead + Math.floor(n / 3) * PLOUGH.row;
    while (ahead > 0 && !sim.map.lineOfSight(p.x, p.y, ...there(ahead))) ahead -= 10;
    sim.map.collide(...there(Math.max(0, ahead)), 13);
    sim.zx[z] = sim.map.ox; sim.zy[z] = sim.map.oy;
    sim.zkx[z] = sim.zky[z] = 0;
    sim.zstun[z] = Math.max(sim.zstun[z]!, 0.2);
  });
}
/** Something in the way that does not move: a truck, a wall, the border, or somebody big */
function stopped(sim: Sim, p: Player, tier: number): boolean {
  const step = RAM.speed * TICK, x = p.x + Math.cos(p.dashA) * step, y = p.y + Math.sin(p.dashA) * step;
  sim.map.collide(x, y, PLAYER_RADIUS);
  if (Math.hypot(sim.map.ox - p.x, sim.map.oy - p.y) < step * 0.4) return true;
  let big = false;
  sim.forNear(p.x, p.y, PLAYER_RADIUS + RAM.reach / 2, (z) => { big ||= sim.zhp[z]! > 0 && (isBoss(sim.ztype[z]!) || (tier < 5 && sim.ztype[z] === Z_BRUTE)); });
  return big;
}
function wreck(sim: Sim, p: Player, tier: number): void {
  plough(sim, p, tier);
  if (!stopped(sim, p, tier)) return;
  p.ram = 0;
  const x = p.x + Math.cos(p.dashA) * 24, y = p.y + Math.sin(p.dashA) * 24;
  show(sim, 'ram', tier, RAMMED.quake, { x, y, a: p.dashA, player: p.id });
  splash(sim, { of: 'ram', by: p.id, x, y, r: WRECK.r, dmg: ramDamage(sim, p, tier) * WRECK.damage, stun: WRECK.stun, knock: WRECK.knock, duel: WRECK.duel });
}
/** It is over: whoever was pushed along lies there in a heap */
function unload(sim: Sim, p: Player): void {
  const load = loads.get(p)?.ids;
  if (sim.replica || p.ram > 0 || !load) return;
  loads.delete(p);
  const { tier } = p.abilities[0], x = p.x + Math.cos(p.dashA) * 44, y = p.y + Math.sin(p.dashA) * 44;
  for (const id of load) { const z = placeOf(sim, id); if (z >= 0) daze(sim, z, PLOUGH.stun); }
  if (tier >= 5) {
    show(sim, 'ram', tier, RAMMED.boom, { x, y, a: p.dashA, n: load.length, player: p.id });
    splash(sim, { of: 'ram', by: p.id, x, y, r: TRAIN.r, dmg: ramDamage(sim, p, tier) * TRAIN.damage, knock: TRAIN.knock, stun: TRAIN.stun, duel: TRAIN.duel });
    return;
  }
  if (load.length) show(sim, 'ram', tier, RAMMED.heap, { x, y, a: p.dashA, n: load.length, player: p.id });
}
/** p.stock: the turn of this ram is used up */
function gear(sim: Sim, p: Player, tier: number, walk: number): boolean {
  if (p.ram <= 0 || p.stock[0]) return false;
  p.stock[0] = 1;
  p.dashA = p.face = walk;
  p.ram = byTier(RAM.seconds, RAM.perTier, tier) * (tier >= 5 ? TRAIN.longer : 1);
  p.invuln = Math.max(p.invuln, p.ram + 0.1);
  show(sim, 'ram', tier, RAMMED.gear, { x: p.x, y: p.y, a: walk, player: p.id, seen: true });
  return true;
}

// ── Shockwave ────────────────────────────────────────────────────

/** power: factor on its damage by level */
const STAMP = { damage: 14, knock: 760, acid: 200, power: [1, 0.95, 0.98, 0.68, 0.84] };
const AFTER = { seconds: 0.6, r: 0.8, damage: 0.6, stun: 0.6, knock: 300, duel: 0.5 };
/** Those in the inner third. Where they come down, they fall on others. */
const UPHEAVAL = { share: 1 / 3, air: 0.7, most: 6, r: 42, each: 3, damage: 0.6 };
export const FAULT = { long: 300, half: 24, most: 6, damage: 0.8, stun: 0.7, duel: 0.4 };
/** On broken ground: every so many units walked, a wave */
const TECTONIC = { every: 55, r: 88, damage: 0.32, stun: 0.35, knock: 120, duel: 0.3 };

function stamp(sim: Sim, p: Player, tier: number, power: number): void {
  const r = byTier(SHOCKWAVE.radius, SHOCKWAVE.perTier, tier), dmg = stamped(sim, p, tier), stun = SHOCKWAVE.stun * power * (1 - (1 - SHOCKWAVE.furious) * sim.fury);
  if (!sim.replica) sim.forNear(p.x, p.y, r, (z, d) => {
    const a = Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x);
    sim.zstun[z] = Math.max(sim.zstun[z]!, stun);
    halt(sim, z);
    if (tier >= 3 && d < r * UPHEAVAL.share) toss(sim, z, UPHEAVAL.air);
    sim.hurtZombie(z, dmg, Math.cos(a) * STAMP.knock, Math.sin(a) * STAMP.knock, p.id, false, false, SOURCE.shockwave);
  });
  if (!sim.replica) sim.shots = sim.shots.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) > STAMP.acid);
  for (const o of sim.players) if (Math.hypot(o.x - p.x, o.y - p.y) < r + PLAYER_RADIUS) sim.strike(o, p.id, dmg, p.x, p.y, { source: SOURCE.shockwave, knock: STAMP.knock, stun });
}
const stamped = (sim: Sim, p: Player, tier: number) => sim.damageOf(p, STAMP.damage * abilityPower(tier) * STAMP.power[tier - 1]!, 'other');
function aftershock(sim: Sim, p: Player, tier: number): void {
  later(sim, p, AFTER.seconds, () => {
    show(sim, 'shockwave', tier, SHOCK.after, { x: p.x, y: p.y, player: p.id });
    splash(sim, { of: 'shockwave', by: p.id, x: p.x, y: p.y, r: byTier(SHOCKWAVE.radius, SHOCKWAVE.perTier, tier) * AFTER.r, dmg: stamped(sim, p, tier) * AFTER.damage, fade: 0.3, stun: AFTER.stun, knock: AFTER.knock, duel: AFTER.duel });
  });
}
/** Those it has just thrown up come down on others */
function upheave(sim: Sim, p: Player, tier: number): void {
  if (sim.replica) return;
  const up: number[] = [], inner = byTier(SHOCKWAVE.radius, SHOCKWAVE.perTier, tier) * UPHEAVAL.share;
  sim.forNear(p.x, p.y, inner, (z) => { if (up.length < UPHEAVAL.most && sim.zair[z]! > 0) up.push(sim.zid[z]!); });
  if (up.length) later(sim, p, UPHEAVAL.air, () => {
    for (const id of up) {
      const z = placeOf(sim, id);
      if (z < 0) continue;
      const x = sim.zx[z]!, y = sim.zy[z]!;
      show(sim, 'shockwave', tier, SHOCK.fall, { x, y, player: p.id });
      splash(sim, { of: 'shockwave', by: p.id, x, y, r: UPHEAVAL.r, dmg: stamped(sim, p, tier) * UPHEAVAL.damage, fade: 0, stun: 0.4, skip: id, most: UPHEAVAL.each, duel: 0 });
    }
  });
}
function fault(sim: Sim, p: Player, tier: number): void {
  const met = new Set<number>(), dmg = stamped(sim, p, tier) * FAULT.damage;
  for (let n = 0; n < 4; n++) {
    const a = p.face + (n * Math.PI) / 2;
    show(sim, 'shockwave', tier, SHOCK.fault, { x: p.x, y: p.y, a, n, player: p.id });
    strip(sim, { of: 'shockwave', by: p.id, x: p.x, y: p.y, a, long: FAULT.long, half: FAULT.half, dmg, stun: FAULT.stun, most: FAULT.most, duel: FAULT.duel, met });
  }
}
/** Where a tank was at the last look, and how far they have walked over broken ground */
const walks = new WeakMap<Player, { x: number; y: number; far: number }>();
function breakGround(sim: Sim, p: Player, tier: number): void {
  if (sim.replica) return;
  sim.zones = sim.zones.filter((z) => z.kind !== 'rubble' || z.owner !== p.id);
  addZone(sim, p, 'rubble', p.x, p.y, 1);
  walks.set(p, { x: p.x, y: p.y, far: 0 });
  show(sim, 'shockwave', tier, SHOCK.broken, { x: p.x, y: p.y, player: p.id });
}
function tread(sim: Sim, p: Player, tier: number): void {
  const w = sim.replica ? undefined : walks.get(p);
  if (!w) return;
  const zone = sim.zones.find((z) => z.kind === 'rubble' && z.owner === p.id);
  if (!zone) { walks.delete(p); return; }
  if (Math.hypot(p.x - zone.x, p.y - zone.y) < zone.r) w.far += Math.min(20, Math.hypot(p.x - w.x, p.y - w.y));
  w.x = p.x; w.y = p.y;
  if (w.far < TECTONIC.every) return;
  w.far = 0;
  show(sim, 'shockwave', tier, SHOCK.step, { x: p.x, y: p.y, a: p.face, player: p.id });
  splash(sim, { of: 'shockwave', by: p.id, x: p.x, y: p.y, r: TECTONIC.r, dmg: stamped(sim, p, tier) * TECTONIC.damage, fade: 0.3, stun: TECTONIC.stun, knock: TECTONIC.knock, duel: TECTONIC.duel });
}
export const RUBBLE = ZONES.rubble.radius;

// ── Dash ─────────────────────────────────────────────────────────

/** p.follow counts it down. reach: how much further a blade gets */
const SLIP = { seconds: 0.5, speed: 1.6, damage: 1.25, reach: 22 };
const SHOULDER = { reach: 20, damage: 5, knock: 430, stun: 0.5, duel: 0.5 };
/** p.after: seconds in which a kill gives it back. p.stock: this one was given back, so the next one is not */
const ENCORE = 1;
/** share: of the damage of the attack it repeats, never more often than every so many seconds */
const IMAGE = { seconds: 1.5, share: 0.5, every: 0.25, most: 6, range: 440, speed: 900, blade: 24, half: 0.9, duel: 0.5 };

const slipping = (p: Player): boolean => p.follow > (p.abilities[0].tier >= 5 ? IMAGE.seconds - SLIP.seconds : 0);
export const slips = (p: Player): boolean => p.follow > 0 && p.dash <= 0 && p.abilities[0].id === 'dash' && slipping(p);
function slip(s: Strike): void {
  if (!slipping(s.p)) return;
  s.boost *= SLIP.damage;
  if (s.def.kind === 'melee') { s.def.range = s.def.range! + SLIP.reach; return; }
  // Flames burn out at the same place, only hotter
  if (s.def.flame) return;
  s.def.speed = s.def.speed! * SLIP.speed;
  s.def.pierce = s.def.pierce! + 1;
}
function rush(sim: Sim, p: Player): void {
  if (p.follow > 0) p.follow = Math.max(0, p.follow - TICK);
  if (p.after[0] > 0) p.after[0] = Math.max(0, p.after[0] - TICK);
  runDue(sim, p);
}
function shoulder(sim: Sim, p: Player, tier: number): void {
  if (sim.replica || p.dash <= 0) return;
  const a = p.dashA, dmg = sim.damageOf(p, SHOULDER.damage * abilityPower(tier), 'melee');
  sim.forNear(p.x, p.y, PLAYER_RADIUS + SHOULDER.reach, (z) => {
    if (sim.zstun[z]! > 0 || sim.zhp[z]! <= 0) return;
    const to = a + (Math.sign(angleDiff(Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), a)) || 1) * 1.1;
    daze(sim, z, SHOULDER.stun);
    show(sim, 'dash', tier, DASHED.bump, { x: sim.zx[z]!, y: sim.zy[z]!, a: to, player: p.id });
    sim.hurtZombie(z, dmg, Math.cos(to) * SHOULDER.knock, Math.sin(to) * SHOULDER.knock, p.id, false, false, SOURCE.dash);
  });
  for (const o of sim.players) {
    if (!foes(o, p) || !o.alive || o.invuln > 0 || Math.hypot(o.x - p.x, o.y - p.y) > PLAYER_RADIUS * 2 + SHOULDER.reach) continue;
    sim.strike(o, p.id, dmg * SHOULDER.duel, p.x, p.y, { source: SOURCE.dash, knock: SHOULDER.knock });
    o.invuln = Math.max(o.invuln, DUEL.thrown);
  }
}
function encore(sim: Sim, p: Player, tier: number): void {
  const given = p.stock[0] > 0;
  p.stock[0] = 0;
  p.after[0] = given ? 0 : p.dash + ENCORE;
  slipstream(sim, p, tier);
}
function slipstream(sim: Sim, p: Player, tier: number): void {
  p.follow = p.dash + (tier >= 5 ? IMAGE.seconds : SLIP.seconds);
  show(sim, 'dash', tier, DASHED.slip, { x: p.x, y: p.y, a: p.dashA, player: p.id, seen: true });
}
/** The image does what its owner does, at whoever is closest to it */
function echo(s: Strike): void {
  const { sim, p, def } = s, u = sim.replica ? undefined : sim.units.find((o) => o.kind === 'image' && o.owner === p.id);
  if (!u || u.cd > 0) return;
  const melee = def.kind === 'melee', reach = def.range! + IMAGE.blade, prey = nearest(sim, u, u.x, u.y, melee ? reach : IMAGE.range);
  u.face = prey ? Math.atan2(prey.y - u.y, prey.x - u.x) : p.face;
  // Fast weapons add up to one shot
  const every = Math.max(IMAGE.every, def.cooldown), share = IMAGE.share * Math.min(IMAGE.most, every / def.cooldown);
  const dmg = sim.damageOf(p, def.damage * (def.pellets ?? 1) * s.boost * s.power * share * (sim.arena ? IMAGE.duel : 1), melee ? 'melee' : 'ranged');
  u.cd = every - TICK / 2;
  show(sim, 'dash', p.abilities[0].tier, DASHED.echo, { x: u.x, y: u.y, a: u.face, n: melee ? 1 : 0, player: p.id });
  if (melee) splash(sim, { of: 'dash', by: p.id, x: u.x, y: u.y, r: reach, cone: [u.face, IMAGE.half], dmg, fade: 0, knock: 120 });
  else bolt(sim, p.id, u.x, u.y, u.face, dmg);
}
const bolt = (sim: Sim, by: number, x: number, y: number, a: number, dmg: number) =>
  shoot(sim, { of: 'dash', tier: 5, by, x: x + Math.cos(a) * 24, y: y + Math.sin(a) * 24, a, speed: IMAGE.speed, range: IMAGE.range, dmg, knock: 60, pierce: 1, mode: 1 });

// ── Grenade ──────────────────────────────────────────────────────

/** Grenade.mode: held for the longest throw, and the small one that comes after */
export const COOKED = 1, SMALL = 2;
/** It gets to the same place sooner, and goes off right there */
export const COOKED_FUSE = 0.4;
const way = (ticks: number) => 1 - THROW.drag ** ticks;
export const COOKED_SPEED = way(Math.round(THROW.fuse * 60)) / way(Math.round(COOKED_FUSE * 60));
/** power: factor on the damage by level */
const BLAST = { damage: 70, cooked: 1.15, power: [1, 0.97, 0.95, 0.72, 0.61] };
/** from: they start so far from the middle. Whoever lies there has had the explosion. */
const SPLINTERS = { most: 8, few: 4, from: 60, range: 130, speed: 620, damage: 0.14, knock: 90 };
/** p.after of its slot: seconds in which a tap throws the second one. p.stock: how hard the first one was thrown */
const POCKET = { seconds: 0.8, size: 0.75, damage: 0.55 };
/** Whoever is near enough already is left alone */
const HOLY = { seconds: 1, rings: 3, r: 190, near: 30, pull: 330 };

export const pinOf = (p: Player, strength: number): number => (strength > 0.99 && rulesOf('grenade', p.abilities.find((a) => a.id === 'grenade')?.tier ?? 1).cooks ? COOKED : 0);
/** How far it reaches */
export const blastRadius = (power: number, mode: number): number => grenadeRadius(power) * (mode === COOKED ? BLAST.cooked : 1) * (mode === SMALL ? POCKET.size : 1);
function goOff(sim: Sim, g: Grenade, tier: number): boolean {
  if (sim.replica) return false;
  sim.explode(g.x, g.y, blastRadius(g.power, g.mode ?? 0), blastOf(sim, g, tier), g.owner, false, SOURCE.grenade);
  return false;
}
const blastOf = (sim: Sim, g: Grenade, tier: number) => sim.damageOf(sim.players[g.owner]!, BLAST.damage * g.power * BLAST.power[tier - 1]! * (g.mode === SMALL ? POCKET.damage : 1), 'other');
function pineapple(sim: Sim, g: Grenade, tier: number): boolean {
  goOff(sim, g, tier);
  if (sim.replica) return false;
  const n = g.mode === SMALL ? SPLINTERS.few : SPLINTERS.most, a = sim.rng.range(0, Math.PI / 4);
  show(sim, 'grenade', tier, GRENADE.splinters, { x: g.x, y: g.y, a, n, player: g.owner });
  fragments(sim, g.owner, tier, g.x, g.y, a, n, blastOf(sim, { ...g, mode: 0 }, tier) * SPLINTERS.damage);
  return false;
}
function fragments(sim: Sim, by: number, tier: number, x: number, y: number, from: number, n: number, dmg: number): void {
  for (let k = 0; k < n; k++) {
    const a = from + (k / n) * Math.PI * 2;
    const sx = x + Math.cos(a) * SPLINTERS.from, sy = y + Math.sin(a) * SPLINTERS.from;
    if (sim.map.walled(x, y, sx, sy)) continue;
    shoot(sim, { of: 'grenade', tier, by, x: sx, y: sy, a, speed: SPLINTERS.speed, range: SPLINTERS.range, dmg, knock: SPLINTERS.knock, pierce: 1, mode: 1 });
  }
}
/** The key again right after the throw: a smaller one flies after it */
function pocket(sim: Sim, p: Player, tier: number): boolean {
  const slot = p.abilities[0].id === 'grenade' ? 0 : 1;
  if (p.after[slot] <= 0) return false;
  p.after[slot] = 0;
  sim.throwGrenade(p, p.x, p.y, p.stock[slot] / 255, abilityPower(tier), p.face, SMALL);
  show(sim, 'grenade', tier, GRENADE.second, { x: p.x, y: p.y, a: p.face, n: p.stock[slot], player: p.id, seen: true });
  return true;
}
/** It hovers and counts, and every ring pulls them closer */
function hover(sim: Sim, g: Grenade, tier: number): boolean {
  if (g.mode === SMALL || g.t < 1e-6 - HOLY.seconds) return pineapple(sim, g, tier);
  g.vx = g.vy = 0;
  const every = Math.round(HOLY.seconds / HOLY.rings / TICK), ticks = Math.round(-g.t / TICK);
  if (ticks % every || ticks / every >= HOLY.rings) return true;
  show(sim, 'grenade', tier, GRENADE.ring + 1 + ticks / every, { x: g.x, y: g.y, player: g.owner });
  let n = 0;
  if (!sim.replica) sim.forNear(g.x, g.y, HOLY.r, (z, d) => {
    if (n >= MOST || d < HOLY.near || isBoss(sim.ztype[z]!) || sim.ztype[z] === Z_EGG || sim.map.walled(g.x, g.y, sim.zx[z]!, sim.zy[z]!)) return;
    n++;
    const pull = (HOLY.pull * (sim.ztype[z] === Z_BRUTE ? 0.5 : 1)) / d;
    sim.zkx[z] = (g.x - sim.zx[z]!) * pull; sim.zky[z] = (g.y - sim.zy[z]!) * pull;
  });
  return true;
}

// ─────────────────────────────────────────────────────────────────

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  bat: {
    levels: [
      {},
      { power: 1.29, cut: note, swung: send, carried: stepBodies },
      {
        power: 1.33,
        attack(s) {
          const beat = s.p.beat[s.slot];
          s.mode = beat >= WINDUP.full ? HOMER : 0;
          s.p.beat[s.slot] = s.mode ? 0 : Math.min(WINDUP.full, beat + WINDUP.swing);
        },
        shape(s) { if (s.mode === HOMER) { s.boost *= s.sim.arena ? HOME.duel : HOME.damage; s.def.knock *= 1.4; } },
        carried: windUp,
      },
      {
        power: 1.54,
        swung(s, hits) {
          const at = struck[0], met = new Set(struck.map((h) => h.id));
          send(s);
          if (s.mode === HOMER && hits && !s.sim.replica) jump(s.sim, s.p, s.tier, at?.x ?? s.p.x, at?.y ?? s.p.y, blow(s) * SLAM.damage, 1, met);
        },
        carried(sim, p, slot) { runDue(sim, p); windUp(sim, p, slot); },
      },
    ],
  },
  sledge: {
    levels: [
      {},
      { power: 1.29, swung: split, carried: trip },
      { power: 1.62, cut: forge, swung: (s) => { keep(s); } },
      {
        power: 1.75,
        attack(s) { s.mode = s.p.beat[s.slot] >= HEAT ? METEOR : 0; },
        swung(s, hits) {
          const anvil = keep(s);
          if (s.mode === METEOR) { s.p.beat[s.slot] = 0; meteor(s); return; }
          if (hits) s.p.beat[s.slot] = Math.min(HEAT, s.p.beat[s.slot] + (anvil ? 2 : 1));
        },
      },
    ],
  },
  chainsaw: {
    levels: [
      {},
      { stats: { knock: 0 }, power: 1.3, attack() { gripped = 0; }, cut: grip },
      {
        power: 1.32,
        attack(s) { gripped = 0; throttle(s); },
        carried: coolDown,
        reaped(sim, p, slot, _z, by) { if (by === p.id && p.active === slot && p.using > 0) rev(sim, p, slot); },
      },
      {
        power: 1.4,
        attack(s) { gripped = 0; throttle(s); s.mode = waltzing(s.p, s.slot) ? WALTZ : 0; },
        shape(s) { if (s.mode === WALTZ) { s.def.arc = Math.PI * 2; s.def.range = s.def.range! + 10; } },
      },
    ],
  },
};

const wave = (more: (sim: Sim, p: Player, tier: number) => void) => (sim: Sim, p: Player, tier: number, power: number) => { stamp(sim, p, tier, power); more(sim, p, tier); };
export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  ram: {
    levels: [
      { rams: (sim, p, tier) => throwAside(sim, p, tier) },
      { rams: plough, carried: unload },
      { rams: wreck },
      { recast: gear, used(_sim, p) { p.stock[0] = 0; } },
      { used(_sim, p) { p.stock[0] = 0; p.ram *= TRAIN.longer; p.invuln = Math.max(p.invuln, p.ram + 0.1); } },
    ],
  },
  shockwave: {
    levels: [
      { use: stamp },
      { use: wave(aftershock), carried: runDue },
      { use: wave((sim, p, tier) => { aftershock(sim, p, tier); upheave(sim, p, tier); }) },
      { use: wave((sim, p, tier) => { aftershock(sim, p, tier); upheave(sim, p, tier); fault(sim, p, tier); }) },
      {
        use: wave((sim, p, tier) => { aftershock(sim, p, tier); upheave(sim, p, tier); fault(sim, p, tier); breakGround(sim, p, tier); }),
        carried(sim, p, slot) { runDue(sim, p); tread(sim, p, p.abilities[slot].tier); },
      },
    ],
  },
  dash: {
    levels: [
      {},
      { used: slipstream, rides: slip, carried: rush },
      { carried(sim, p, slot) { rush(sim, p); shoulder(sim, p, p.abilities[slot].tier); } },
      {
        used: encore,
        reaped(sim, p, slot, _z, by) {
          if (by !== p.id || p.after[slot] <= 0) return;
          p.after[slot] = 0; p.stock[slot] = 1; p.abilityCd[slot] = 0;
          show(sim, 'dash', p.abilities[slot].tier, DASHED.encore, { x: p.x, y: p.y, player: p.id });
        },
      },
      {
        used(sim, p, tier, power) {
          encore(sim, p, tier);
          const u = addUnit(sim, p, 'image', p.x, p.y, power);
          if (u) { u.cd = 0; u.state = tier; }
        },
        rides(s) { slip(s); echo(s); },
      },
    ],
    replay(sim, e) { if (e.kind === DASHED.echo && !e.n) bolt(sim, e.player, e.x, e.y, e.a, 0); },
  },
  grenade: {
    levels: [
      { bursts: goOff },
      { bursts: pineapple },
      { cooks: true },
      {
        used(_sim, p) { const slot = p.abilities[0].id === 'grenade' ? 0 : 1; p.after[slot] = POCKET.seconds; p.stock[slot] = Math.round(Math.min(1, p.windup / THROW.full) * 255); },
        recast: pocket,
        carried(_sim, p, slot) { if (p.after[slot] > 0) p.after[slot] = Math.max(0, p.after[slot] - TICK); },
      },
      { bursts: hover },
    ],
    replay(sim, e) {
      const p = sim.players[e.player];
      if (e.kind === GRENADE.splinters) fragments(sim, e.player, e.tier, e.x, e.y, e.a, e.n, 0);
      if (e.kind === GRENADE.second && p) sim.throwGrenade(p, e.x, e.y, e.n / 255, 1, e.a, SMALL);
    },
  },
};
