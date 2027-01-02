/** Hammer, trap, defibrillator, hop, wall, first aid pack and adrenaline. See docs/levels.md. */
import { HOP, PACK, ZONES, abilityPower, hopping, packShare, shockDamage, shockOf, unit, gearScale, type AbilityId, type WeaponId } from '../content';
import { foes } from '../duel';
import { planLeap } from '../flight';
import { free, shove } from '../kits/builder';
import { needy, rush, treat } from '../kits/medic';
import { TILE, wallSpot } from '../map';
import { formAt, rungOf } from '../rung';
import { PLAYER_RADIUS, TICK, angleDiff, visible, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, addZone, reaches, type Unit, type Zone } from '../units';
import { hastenTools } from '../tools';
import { SHAKEN } from './limits';
import { chain, daze, hurl, later, placeOf, radiusOf, sever, show, splash, strip } from './toolbox';
import type { AbilityLevels, Strike, WeaponLevels } from './types';
import { hypot } from '../hypot';

/** What levels II and III show counts as theirs on every later level too, otherwise the small picture of IV would wait for it */
const own = (rung: number, level: 2 | 3): number => level | (rung & (level === 2 ? 8 : 24));

/** Kinds of the form events. 3 is BUILT, the same for everything that is built. */
export const HAMMERED = { nail: 1, held: 2, through: 3, plank: 4, repair: 5, gold: 6, solo: 7, jack: 8 } as const;
export const TRAPPED = { spring: 1, thud: 2, saw: 3, wire: 4, jaws: 5, dart: 6 } as const;
export const SHOCKED = { spark: 1, ring: 2, heart: 3, beat: 4, held: 5, jolt: 6, pace: 7 } as const;
export const HOPPED = { bonk: 1, plank: 2, again: 3, load: 4 } as const;
export const WALLED = { barb: 1, clamp: 2, bow: 4, hinge: 5 } as const;
export const PACKED = { stick: 1, dose: 2, open: 3, breath: 4, step: 5 } as const;
export const RUSHED = { needle: 1, breath: 2, back: 3, longer: 4 } as const;

const near = (a: { x: number; y: number }, b: { x: number; y: number }): number => hypot(a.x - b.x, a.y - b.y);
const mates = (sim: Sim, a: number, b: number): boolean => sim.players[a]?.team === sim.players[b]?.team;
/** Walls that stand for this player or for a friend */
const ownWalls = (sim: Sim, p: Player): Unit[] => sim.units.filter((u) => u.kind === 'wall' && mates(sim, u.owner, p.id));
const nearestWall = (sim: Sim, p: Player, at: { x: number; y: number }, far: number): Unit | undefined =>
  ownWalls(sim, p).filter((u) => near(u, at) <= far).sort((a, b) => near(a, at) - near(b, at))[0];
/** The first one that stands on something on the ground: a zombie, or an opponent. Nobody in the air. */
function first(sim: Sim, z: Zone, r: number): { i: number; o?: Player } | null {
  let best = 1e9, found: { i: number; o?: Player } | null = null;
  sim.forNear(z.x, z.y, r, (i, d) => { if (d < best && sim.zhp[i]! > 0 && !(sim.zair[i]! > 0)) { best = d; found = { i }; } });
  if (found) return found;
  const by = sim.players[z.owner]!, o = sim.players.find((q) => q.alive && foes(q, by) && q.fly <= 0 && !hopping(q) && q.dash <= 0 && near(q, z) < r + PLAYER_RADIUS);
  return o ? { i: -1, o } : null;
}

// ── Hammer ───────────────────────────────────────────────────────

/** Bits of Strike.mode: rapid jackhammer swing (III B), golden blow (IV) */
export const JACKED = 8, GOLDEN = 16;
export const NAIL = { reach: 46, most: 3, r: 11, hold: 1.2, damage: 0.5 };
/** II B, Dead Blow: extra damage when a blow hits only one enemy */
export const SOLO = { more: 0.75, duel: 0.35 };
/** What comes out behind a wall, and behind whoever was hit: how far, how wide to each side, share of the damage */
export const THROUGH = { far: 90, half: 28, wall: 0.8, body: 0.3, walls: 2, knock: 120 };
/** III B, Jackhammer: faster swing cooldown */
export const JACK = { cooldown: 0.34 };
/** Kills until there is a plank, how close to a wall somebody else's kills count, what a hit counts in the arena, share of the health it gives back */
export const PLANK = { kills: 5, wall: 160, duel: 1, heals: 0.35, far: 420, blows: 2 };
export const GOLD = { damage: 1.6, long: 175, half: 36, far: 150, seconds: 0.4, most: 10 };

const blow = (s: Strike): number => s.sim.damageOf(s.p, s.def.damage * s.boost * s.power, 'melee');
const struck = new WeakMap<Strike, { z: number; id: number; x: number; y: number }[]>();
function noteHammer(s: Strike, z: number): number {
  if (s.sim.replica) return 1;
  const list = struck.get(s) ?? struck.set(s, []).get(s)!, id = s.sim.zid[z]!;
  if (list.at(-1)?.id !== id) list.push({ z, id, x: s.sim.zx[z]!, y: s.sim.zy[z]! });
  return 1;
}
/** Dead Blow: if the swing hit only one enemy, slam them with extra weight */
function deadBlow(s: Strike, hits: number): void {
  const { sim, p, def, tier } = s;
  if (hits !== 1 || sim.replica) return;
  if (sim.arena) {
    const reach = def.range! + PLAYER_RADIUS * 2, half = def.arc! / 2;
    const o = sim.players.find((q) => {
      const d = near(q, p);
      return q.alive && foes(q, p) && d <= reach && (d <= 34 || Math.abs(angleDiff(Math.atan2(q.y - p.y, q.x - p.x), p.face)) <= half) && !sim.map.walled(p.x, p.y, q.x, q.y);
    });
    if (!o) return;
    sim.strike(o, p.id, blow(s) * SOLO.duel, p.x, p.y, { source: SOURCE.hammer, knock: 40 });
    show(sim, 'hammer', own(tier, 2), HAMMERED.solo, { x: o.x, y: o.y, a: p.face, player: p.id });
    return;
  }
  const one = struck.get(s)?.[0];
  if (!one) return;
  const z = sim.zid[one.z] === one.id ? one.z : placeOf(sim, one.id);
  const x = z >= 0 ? sim.zx[z]! : one.x, y = z >= 0 ? sim.zy[z]! : one.y;
  show(sim, 'hammer', own(tier, 2), HAMMERED.solo, { x, y, a: p.face, player: p.id });
  if (z >= 0 && sim.zhp[z]! > 0) sim.hurtZombie(z, blow(s) * SOLO.more, Math.cos(p.face) * 40, Math.sin(p.face) * 40, p.id, false, false, SOURCE.hammer);
}

function nail(s: Strike, hits: number): void {
  const { sim, p, tier } = s;
  if (hits || sim.replica) return;
  const x = p.x + Math.cos(p.face) * NAIL.reach, y = p.y + Math.sin(p.face) * NAIL.reach;
  if (sim.map.isSolid(x, y) || sim.map.isBlocked(x, y)) return;
  const old = sim.zones.filter((z) => z.kind === 'nail' && z.owner === p.id);
  // One in the ground is enough for one place
  if (old.some((z) => near(z, { x, y }) < NAIL.r * 2)) return;
  if (old.length >= NAIL.most) sim.zones.splice(sim.zones.indexOf(old[0]!), 1);
  addZone(sim, p, 'nail', x, y, 1);
  show(sim, 'hammer', own(tier, 2), HAMMERED.nail, { x, y, a: p.face, player: p.id });
}
/** The first one who steps on a nail is held by it */
function holds(sim: Sim, z: Zone, tier: number): void {
  const at = first(sim, z, NAIL.r), p = sim.players[z.owner]!;
  if (!at) return;
  const dmg = sim.damageOf(p, NAIL.damage * 28, 'melee');
  z.life = 0;
  if (at.o) sim.strike(at.o, p.id, dmg, z.x, z.y, { source: SOURCE.hammer, stun: NAIL.hold, knock: 0 });
  else { daze(sim, at.i, NAIL.hold); sim.hurtZombie(at.i, dmg, 0, 0, p.id, false, false, SOURCE.hammer); }
  show(sim, 'hammer', own(tier, 2), HAMMERED.held, { x: z.x, y: z.y });
}
/** The walls in reach of a blow. The same places as in Sim.sweep. */
function wallsHit(s: Strike): Unit[] {
  const { sim, p, def } = s, half = def.arc! / 2;
  return ownWalls(sim, p).filter((u) => {
    const b = unit(u.kind).block!, x = u.x + Math.max(-b, Math.min(b, p.x - u.x)), y = u.y + Math.max(-b, Math.min(b, p.y - u.y)), d = hypot(x - p.x, y - p.y);
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(y - p.y, x - p.x) - p.face), Math.cos(Math.atan2(y - p.y, x - p.x) - p.face)));
    return d < def.range! + PLAYER_RADIUS && (d <= 34 || off < half);
  }).sort((a, c) => near(a, p) - near(c, p)).slice(0, THROUGH.walls);
}
function through(s: Strike, hits: number): void {
  const { sim, p, def, tier } = s;
  if (sim.replica || s.mode & GOLDEN) return;
  const dmg = blow(s), met = new Set<number>(), walls = wallsHit(s), a = p.face, cx = Math.cos(a), cy = Math.sin(a);
  for (const u of walls) {
    // Right behind the block, whatever way it is hit
    const out = TILE / 2 / Math.max(Math.abs(cx), Math.abs(cy)) + 2, x = u.x + cx * out, y = u.y + cy * out;
    strip(sim, { of: 'hammer', by: p.id, x, y, a, long: THROUGH.far, half: THROUGH.half, dmg: dmg * THROUGH.wall, knock: THROUGH.knock, met });
    show(sim, 'hammer', own(tier, 3), HAMMERED.through, { x, y, a, n: 1, player: p.id });
  }
  if (walls.length || !hits) return;
  const from = def.range! + 6, x = p.x + cx * from, y = p.y + cy * from;
  if (!sim.map.lineOfSight(p.x, p.y, x, y)) return;
  strip(sim, { of: 'hammer', by: p.id, x, y, a, long: THROUGH.far, half: THROUGH.half, dmg: dmg * THROUGH.body, knock: THROUGH.knock, met });
  show(sim, 'hammer', own(tier, 3), HAMMERED.through, { x, y, a, player: p.id });
}
/** Kills with the hammer in the hand count, and all of the team right at a wall */
function gather(sim: Sim, p: Player, slot: 0 | 1, x: number, y: number, n: number): void {
  p.beat[slot] += n;
  if (p.beat[slot] < PLANK.kills) return;
  p.beat[slot] = 0;
  const rung = rungOf(p.weapons[slot]);
  // Nobody has the time to pick something up in a duel
  if (sim.arena) { p.stock[slot] = 1; show(sim, 'hammer', rung, HAMMERED.repair, { x: p.x, y: p.y, player: p.id }); return; }
  addZone(sim, p, 'plank', x, y, 1);
  show(sim, 'hammer', rung, HAMMERED.plank, { x, y });
}
function plank(sim: Sim, z: Zone, tier: number): void {
  const p = sim.players[z.owner]!, by = sim.players.find((o) => o.alive && o.team === p.team && near(o, z) < z.r + PLAYER_RADIUS);
  if (!by) return;
  z.life = 0;
  const u = nearestWall(sim, p, z, PLANK.far), slot = p.weapons.findIndex((w) => w.id === 'hammer') as 0 | 1;
  if (u) u.hp = Math.min(u.max, u.hp + u.max * PLANK.heals);
  if (p.alive) p.stock[slot] = Math.min(PLANK.blows, p.stock[slot] + 1);
  show(sim, 'hammer', tier, HAMMERED.repair, { x: u?.x ?? z.x, y: u?.y ?? z.y, n: u ? 1 : 0, player: by.id });
}
/** The whole row in front flies */
function row(s: Strike): void {
  const { sim, p, tier } = s, a = p.face, cx = Math.cos(a), cy = Math.sin(a);
  if (!(s.mode & GOLDEN)) return;
  show(sim, 'hammer', tier, HAMMERED.gold, { x: p.x, y: p.y, a, player: p.id });
  if (sim.replica) return;
  let n = 0;
  sim.forNear(p.x + (cx * GOLD.long) / 2, p.y + (cy * GOLD.long) / 2, GOLD.long / 2 + GOLD.half, (z) => {
    const dx = sim.zx[z]! - p.x, dy = sim.zy[z]! - p.y, along = dx * cx + dy * cy;
    if (n >= GOLD.most || along < -10 || along > GOLD.long || Math.abs(dx * cy - dy * cx) > GOLD.half + radiusOf(sim, z)) return;
    if (hurl(sim, z, cx * GOLD.far, cy * GOLD.far, GOLD.seconds, p.id, 0)) n++;
  });
  strip(sim, { of: 'hammer', by: p.id, x: p.x, y: p.y, a, long: GOLD.long, half: GOLD.half, dmg: blow(s) * 0.5, knock: 260, stun: 0.4, met: new Set() });
}

// ── Trap ─────────────────────────────────────────────────────────

/** How far out of the middle it catches, seconds until it is tense again, how far it throws and how long that takes, and what happens where they come down */
export const COIL = { r: 30, again: 5, min: 40, far: 140, aim: 60, seconds: 0.45, damage: 16, splash: 50, stun: 0.5, duel: 0.5 };
/** II B, Wolf Trap: heavy single-target jaw snap */
export const JAWS = { r: 30, again: 4, damage: 19, hold: 1.5, duel: 0.5, duelHold: 0.4 };
export const LINK = { far: 160, half: 5, damage: 9, ticks: 15 };
/** III B, Booby Trap: fires sharp iron spikes at nearby enemies */
export const DART = { reach: 175, ticks: 72, speed: 720, damage: 8, knock: 70, duel: 0.5 };
/** The saw: how wide, damage per second, and ticks between two bites */
export const SAW = { r: 20, damage: 22, ticks: 6, most: 6 };
/** Bits of z.n: the coil or jaws are loose, the way of the saw is in the others */
const LOOSE = 1, WAY = 128;
/** Kinds of what is due */
const DOWN = 1, TENSE = 2, DART_HIT = 3, DART_WAIT = 4;

export const isLoose = (z: Zone): boolean => !!((z.n ?? 0) & LOOSE);
const strength = (sim: Sim, z: Zone, dmg: number): number => sim.damageOf(sim.players[z.owner]!, dmg * z.power * gearScale(sim.wave), 'other');
/** Whoever is hurt by it costs the trap as much as a bite of its spikes does */
const wears = (z: Zone, bites: number): void => { z.life -= (bites * ZONES.spikes.wear) / z.power; };

function spring(sim: Sim, z: Zone, tier: number): void {
  if (isLoose(z)) return;
  const at = first(sim, z, COIL.r);
  if (!at) return;
  z.n = (z.n ?? 0) | LOOSE;
  const mine = own(tier, 2);
  later(sim, { t: COIL.again, of: 'trap', tier, kind: TENSE, by: z.owner, x: z.x, y: z.y });
  if (at.o) { sim.strike(at.o, z.owner, strength(sim, z, COIL.damage) * COIL.duel, z.x, z.y, { source: SOURCE.trap, stun: COIL.stun, knock: 0 }); show(sim, 'trap', mine, TRAPPED.spring, z); return; }
  const to = landing(sim, z, at.i), a = Math.atan2(to.y - sim.zy[at.i]!, to.x - sim.zx[at.i]!);
  show(sim, 'trap', mine, TRAPPED.spring, { x: z.x, y: z.y, a });
  // A boss is too heavy for it
  if (!hurl(sim, at.i, to.x - sim.zx[at.i]!, to.y - sim.zy[at.i]!, COIL.seconds, z.owner, 0)) { daze(sim, at.i, COIL.stun); return; }
  later(sim, { t: COIL.seconds, of: 'trap', tier: mine, kind: DOWN, by: z.owner, z: sim.zid[at.i]!, x: to.x, y: to.y, dmg: strength(sim, z, COIL.damage) });
}
function clamp(sim: Sim, z: Zone, tier: number): void {
  if (isLoose(z)) return;
  const at = first(sim, z, JAWS.r);
  if (!at) return;
  z.n = (z.n ?? 0) | LOOSE;
  const mine = own(tier, 2);
  later(sim, { t: JAWS.again, of: 'trap', tier, kind: TENSE, by: z.owner, x: z.x, y: z.y });
  if (at.o) {
    sim.strike(at.o, z.owner, strength(sim, z, JAWS.damage) * JAWS.duel, z.x, z.y, { source: SOURCE.trap, stun: JAWS.duelHold, knock: 0 });
    show(sim, 'trap', mine, TRAPPED.jaws, z);
    return;
  }
  daze(sim, at.i, JAWS.hold);
  sim.hurtZombie(at.i, strength(sim, z, JAWS.damage), 0, 0, z.owner, false, false, SOURCE.trap);
  wears(z, 2);
  show(sim, 'trap', mine, TRAPPED.jaws, { x: sim.zx[at.i]!, y: sim.zy[at.i]! });
}
function untense(sim: Sim, d: { kind: number; by: number; x: number; y: number }): void {
  if (d.kind !== TENSE) return;
  const z = sim.zones.find((o) => o.kind === 'spikes' && o.owner === d.by && near(o, d) < 1);
  if (z) z.n = (z.n ?? 0) & ~LOOSE;
}
/** Among the most of the others, otherwise the way it came from */
function landing(sim: Sim, z: Zone, i: number): { x: number; y: number } {
  let best: { x: number; y: number } | null = null, most = 0, looked = 0;
  sim.forNear(z.x, z.y, COIL.far, (o, d) => {
    if (o === i || d < COIL.min || looked >= 8 || !sim.map.lineOfSight(z.x, z.y, sim.zx[o]!, sim.zy[o]!)) return;
    looked++;
    let n = 0;
    sim.forNear(sim.zx[o]!, sim.zy[o]!, COIL.splash, () => { n++; });
    if (n > most) { most = n; best = { x: sim.zx[o]!, y: sim.zy[o]! }; }
  });
  if (best) return best;
  const a = sim.zrot[i]! + Math.PI;
  return { x: z.x + Math.cos(a) * COIL.aim, y: z.y + Math.sin(a) * COIL.aim };
}
function springs(sim: Sim, d: { kind: number; by: number; tier: number; z: number; x: number; y: number; dmg: number }): void {
  if (d.kind === TENSE) { untense(sim, d); return; }
  if (d.kind !== DOWN) return;
  const i = placeOf(sim, d.z), at = i >= 0 ? { x: sim.zx[i]!, y: sim.zy[i]! } : d;
  splash(sim, { of: 'trap', by: d.by, x: at.x, y: at.y, r: COIL.splash, dmg: d.dmg, stun: COIL.stun, knock: 90 });
  show(sim, 'trap', d.tier, TRAPPED.thud, at);
}

/** The trap this one is joined to: the closest other one of the same owner. Also for drawing it. */
export function linkOf(sim: Sim, z: Zone): Zone | null {
  let best: number = LINK.far, found: Zone | null = null;
  for (const o of sim.zones) {
    if (o === z || o.kind !== 'spikes' || o.owner !== z.owner) continue;
    const d = near(o, z);
    if (d < best) { best = d; found = o; }
  }
  return found && sim.map.lineOfSight(z.x, z.y, found.x, found.y) ? found : null;
}
function wire(sim: Sim, z: Zone, tier: number): void {
  if (sim.tick % LINK.ticks) return;
  const o = linkOf(sim, z);
  // Two that are joined to each other share one wire
  if (!o || (linkOf(sim, o) === z && sim.zones.indexOf(o) < sim.zones.indexOf(z))) return;
  const hits = sever(sim, { of: 'trap', by: z.owner, x: z.x, y: z.y, tx: o.x, ty: o.y, half: LINK.half, dmg: strength(sim, z, LINK.damage) * LINK.ticks * TICK });
  if (!hits) return;
  wears(z, hits);
  show(sim, 'trap', own(tier, 3), TRAPPED.wire, { x: (z.x + o.x) / 2, y: (z.y + o.y) / 2, a: Math.atan2(o.y - z.y, o.x - z.x), n: Math.round(near(o, z)) });
}
function shootDart(sim: Sim, z: Zone, tier: number): void {
  if (sim.due.some((d) => d.of === 'trap' && d.kind === DART_WAIT && Math.abs(d.x - z.x) < 1 && Math.abs(d.y - z.y) < 1)) return;
  const p = sim.players[z.owner]!;
  let best = DART.reach, target = 0, tx = 0, ty = 0;
  sim.forNear(z.x, z.y, DART.reach, (i, d) => {
    if (d < best && sim.zhp[i]! > 0 && !(sim.zrise[i]! > 0) && sim.map.lineOfSight(z.x, z.y, sim.zx[i]!, sim.zy[i]!)) { best = d; target = sim.zid[i]!; tx = sim.zx[i]!; ty = sim.zy[i]!; }
  });
  for (const o of sim.players) {
    const d = near(o, z);
    if (visible(o) && foes(o, p) && d < best && sim.map.lineOfSight(z.x, z.y, o.x, o.y)) { best = d; target = -(o.id + 1); tx = o.x; ty = o.y; }
  }
  if (!target) return;
  const a = Math.atan2(ty - z.y, tx - z.x);
  wears(z, 1);
  show(sim, 'trap', own(tier, 3), TRAPPED.dart, { x: z.x, y: z.y, a, n: Math.round(best / 2) });
  later(sim, { t: DART.ticks * TICK, of: 'trap', tier: own(tier, 3), kind: DART_WAIT, by: z.owner, x: z.x, y: z.y });
  later(sim, { t: Math.max(TICK, best / DART.speed), of: 'trap', tier: own(tier, 3), kind: DART_HIT, by: z.owner, z: target, x: z.x, y: z.y, dmg: strength(sim, z, DART.damage) });
}
function dartHit(sim: Sim, d: { kind: number; by: number; z: number; x: number; y: number; dmg: number }): void {
  if (d.kind !== DART_HIT) return;
  const i = d.z > 0 ? placeOf(sim, d.z) : -1, o = d.z < 0 ? sim.players[-d.z - 1] : undefined;
  if (i >= 0 && sim.zhp[i]! > 0) { const a = Math.atan2(sim.zy[i]! - d.y, sim.zx[i]! - d.x); sim.hurtZombie(i, d.dmg, Math.cos(a) * DART.knock, Math.sin(a) * DART.knock, d.by, false, false, SOURCE.trap); }
  if (o?.alive) sim.strike(o, d.by, d.dmg * DART.duel, d.x, d.y, { source: SOURCE.trap, knock: DART.knock });
}
/** Where the saw of a trap is: on its way to the next one and back, or around its own rim if there is none */
export function sawAt(sim: Sim, z: Zone, more = 0): { x: number; y: number; to: Zone | null } {
  const by = sim.players[z.owner], ownTrap = (by?.aside ?? by)?.weapons.find((w) => w.id === 'trap'), wired = !ownTrap || !formAt(rungOf(ownTrap), 3);
  const k = (((z.n ?? 0) >> 1) + more) / WAY, to = wired ? linkOf(sim, z) : null;
  if (!to) return { x: z.x + Math.cos(k * Math.PI * 2) * z.r, y: z.y + Math.sin(k * Math.PI * 2) * z.r, to };
  const there = 0.5 - 0.5 * Math.cos(k * Math.PI * 2);
  return { x: z.x + (to.x - z.x) * there, y: z.y + (to.y - z.y) * there, to };
}
function saw(sim: Sim, z: Zone, tier: number): void {
  const step = (((z.n ?? 0) >> 1) + 1) % WAY;
  z.n = ((z.n ?? 0) & LOOSE) | (step << 1);
  if (step % SAW.ticks) return;
  const { x, y } = sawAt(sim, z), hits = splash(sim, { of: 'trap', by: z.owner, x, y, r: SAW.r, dmg: strength(sim, z, SAW.damage) * SAW.ticks * TICK, fade: 0, most: SAW.most, duel: 0.5 });
  wears(z, hits);
  if (hits && step % (SAW.ticks * 3) === 0) show(sim, 'trap', tier, TRAPPED.saw, { x, y });
}

// ── Defibrillator ────────────────────────────────────────────────

/** Whoever was hit passes it on once: seconds until then and between two looks for somebody, how often it looks, how close */
export const SPARK = { wait: 0.35, every: 0.2, looks: 6, gap: 10, damage: 0.3, stun: 0.3, most: 8, duel: 0.25 };
/** II B, Heartstopper: massive extra jolt on the first target hit */
export const JOLT = { extra: 0.5, stun: 0.5, duel: 0.4 };
export const RING = { r: 85, damage: 0.12, knock: 260 };
const BACK = { r: 175, damage: 0.7, knock: 430, stun: 1 };
/** III B, Pacemaker: faster cooldown */
export const PACE = { cooldown: 4 };
/** pause: seconds until it holds somebody again. invuln: enough to get away */
export const HEART = { beats: 1, reach: 130, jump: 90, most: 3, damage: 0.12, fade: 0.85, stun: 0.25, pause: 30, invuln: 0.8, duel: 0.5 };

const rivalIn = (sim: Sim, p: Player, reach: number): Player | undefined =>
  sim.players.filter((o) => visible(o) && foes(o, p) && near(o, p) <= reach + PLAYER_RADIUS).sort((a, b) => near(a, p) - near(b, p))[0];

function sparks(sim: Sim, p: Player, tier: number, ids: readonly number[], dmg: number): void {
  const mine = own(tier, 2);
  if (sim.arena) {
    const o = rivalIn(sim, p, shockOf(tier).reach);
    if (!o) return;
    sim.strike(o, p.id, dmg * SPARK.duel, p.x, p.y, { source: SOURCE.defib });
    show(sim, 'defib', mine, SHOCKED.spark, { x: p.x, y: p.y, a: Math.atan2(o.y - p.y, o.x - p.x), n: Math.round(near(o, p)) });
    return;
  }
  for (const id of ids.slice(0, SPARK.most)) later(sim, { t: SPARK.wait, of: 'defib', tier: mine, kind: 1, by: p.id, z: id, n: SPARK.looks, dmg: dmg * SPARK.damage });
}
function jolt(sim: Sim, p: Player, tier: number, ids: readonly number[], dmg: number): void {
  const mine = own(tier, 2);
  if (sim.arena) {
    const o = rivalIn(sim, p, shockOf(tier).reach);
    if (!o) return;
    sim.strike(o, p.id, dmg * JOLT.duel, p.x, p.y, { source: SOURCE.defib });
    show(sim, 'defib', mine, SHOCKED.jolt, { x: o.x, y: o.y, player: p.id });
    return;
  }
  if (!ids.length) return;
  const i = placeOf(sim, ids[0]!);
  if (i < 0) return;
  show(sim, 'defib', mine, SHOCKED.jolt, { x: sim.zx[i]!, y: sim.zy[i]!, player: p.id });
  if (sim.zhp[i]! > 0) { daze(sim, i, JOLT.stun); sim.hurtZombie(i, dmg * JOLT.extra, 0, 0, p.id, false, false, SOURCE.defib); }
}
function leap(sim: Sim, d: { tier: number; by: number; z: number; n: number; dmg: number }): void {
  const from = placeOf(sim, d.z);
  if (from < 0) return;
  const x = sim.zx[from]!, y = sim.zy[from]!;
  let best = 1e9, to = -1;
  sim.forNear(x, y, radiusOf(sim, from) + SPARK.gap, (i, far) => { if (i !== from && sim.zhp[i]! > 0 && far < best && !(sim.zstun[i]! > 0)) { best = far; to = i; } });
  if (to < 0) { if (d.n > 1) later(sim, { ...d, t: SPARK.every, of: 'defib', kind: 1, n: d.n - 1 }); return; }
  const tx = sim.zx[to]!, ty = sim.zy[to]!;
  show(sim, 'defib', d.tier, SHOCKED.spark, { x, y, a: Math.atan2(ty - y, tx - x), n: Math.round(hypot(tx - x, ty - y)) });
  daze(sim, to, SPARK.stun);
  sim.hurtZombie(to, d.dmg, 0, 0, d.by, false, false, SOURCE.defib);
}
function push(sim: Sim, p: Player, at: Player, tier: number, r: number, dmg: number, knock: number, stun: number): void {
  splash(sim, { of: 'defib', by: p.id, x: at.x, y: at.y, r, dmg, knock, stun, fade: 0 });
  show(sim, 'defib', tier, SHOCKED.ring, { x: at.x, y: at.y, n: r });
}
function heart(sim: Sim, p: Player, tier: number): void {
  if (sim.replica) return;
  sim.zones = sim.zones.filter((z) => z.kind !== 'heart' || z.owner !== p.id);
  addZone(sim, p, 'heart', p.x, p.y, 1);
  show(sim, 'defib', tier, SHOCKED.heart, { x: p.x, y: p.y });
}
function throb(sim: Sim, z: Zone, tier: number): void {
  // Its life has already gone down by this tick. The first beat comes a moment after the shock.
  if (Math.floor(z.life / HEART.beats + 0.5) === Math.floor((z.life + TICK) / HEART.beats + 0.5)) return;
  const p = sim.players[z.owner]!;
  show(sim, 'defib', tier, SHOCKED.beat, z);
  chain(sim, { of: 'defib', by: z.owner, x: z.x, y: z.y, range: HEART.reach, jump: HEART.jump, most: HEART.most, fade: HEART.fade, dmg: sim.damageOf(p, shockDamage(tier, sim.wave), 'other') * HEART.damage, stun: HEART.stun, duel: HEART.duel });
}
const slotOf = (p: Player): 0 | 1 => (p.weapons[0].id === 'defib' ? 0 : 1);
/** This heart can keep somebody alive right now. Its owner needs a while until the next time. */
export const holdsOn = (sim: Sim, z: Zone): boolean => { const p = sim.players[z.owner]; return !sim.arena && !!p && p.after[slotOf(p)] <= 0; };
/** A killing blow next to a beating heart leaves 1 health. Server and local games only. */
export function hearten(sim: Sim, p: Player): boolean {
  const z = sim.zones.find((o) => o.kind === 'heart' && mates(sim, o.owner, p.id) && near(o, p) <= o.r && holdsOn(sim, o));
  if (!z) return false;
  const by = sim.players[z.owner]!;
  by.after[slotOf(by)] = HEART.pause;
  p.hp = 1;
  p.invuln = Math.max(p.invuln, HEART.invuln);
  show(sim, 'defib', rungOf(by.weapons[slotOf(by)]), SHOCKED.held, { x: p.x, y: p.y, player: p.id });
  return true;
}

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  hammer: {
    levels: [
      {},
      {
        purpose: 'safe', preview: { who: 'around', far: 54 },
        facts: { often: 'miss', extra: [1, NAIL.damage], stun: NAIL.hold, bosses: NAIL.hold * SHAKEN.boss },
        power: 1.22, swung: nail,
        lies: (sim, z, tier) => { if (z.kind !== 'nail') return false; holds(sim, z, tier); return true; },
        or: {
          purpose: 'one', preview: { who: 'big' },
          facts: { targets: 1, hit: 1 + SOLO.more },
          duel: { targets: null, hit: 1 + SOLO.duel },
          power: 1.03, cut: noteHammer, swung: deadBlow,
        },
      },
      {
        purpose: 'reach', preview: { who: 'row', far: 58 },
        facts: { often: 'hit', extra: [1, THROUGH.body], reach: THROUGH.far },
        power: [1.3, 1.15], gentle: true, swung: through,
        or: {
          purpose: 'speed', preview: { who: 'crowd', far: 58 },
          facts: { rate: 1 },
          stats: { cooldown: JACK.cooldown }, power: [1.16, 0.95],
          attack(s) { s.mode |= JACKED; },
          swung(s, hits) { if (hits && !s.sim.replica && (s.mode & JACKED)) show(s.sim, 'hammer', own(s.tier, 3), HAMMERED.jack, { x: s.p.x + Math.cos(s.p.face) * 44, y: s.p.y + Math.sin(s.p.face) * 44, a: s.p.face, player: s.p.id }); },
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 44, ahead: true, seconds: 3.4, sturdy: 0.4 },
        facts: { kills: PLANK.kills, hit: GOLD.damage, reach: GOLD.long, targets: GOLD.most },
        duel: { kills: null, often: Math.ceil(PLANK.kills / PLANK.duel), hit: GOLD.damage, reach: GOLD.long, targets: null },
        power: [1.5, 1.34, 1.38, 1.09],
        attack(s) { if (s.p.stock[s.slot]) { s.mode |= GOLDEN; s.p.stock[s.slot]--; } },
        shape(s) { if (s.mode & GOLDEN) { s.boost *= GOLD.damage; s.def.arc = 2.6; } },
        swung(s, hits) {
          row(s);
          if (s.sim.arena && !s.sim.replica && hits && !(s.mode & GOLDEN)) gather(s.sim, s.p, s.slot, s.p.x, s.p.y, PLANK.duel);
        },
        lies: (sim, z, tier) => { if (z.kind !== 'plank') return false; plank(sim, z, tier); return true; },
        reaped(sim, p, slot, z, by) {
          const x = sim.zx[z]!, y = sim.zy[z]!;
          if ((by === p.id && p.active === slot) || (by >= 0 && mates(sim, by, p.id) && nearestWall(sim, p, { x, y }, PLANK.wall))) gather(sim, p, slot, x, y, 1);
        },
      },
    ],
  },
  trap: {
    levels: [
      { power: 1 },
      {
        purpose: 'safe', preview: { who: 'crowd', far: 36, seconds: 3 },
        facts: { deals: COIL.damage, radius: COIL.splash, stun: COIL.stun, rest: COIL.again, bosses: COIL.stun * SHAKEN.boss },
        duel: { radius: null, deals: COIL.damage * COIL.duel },
        power: 1,
        lies: (sim, z, tier) => { spring(sim, z, tier); return false; },
        due: springs,
        or: {
          purpose: 'one', preview: { who: 'big', far: 14, seconds: 2.6 },
          facts: { targets: 1, deals: JAWS.damage, stun: JAWS.hold, rest: JAWS.again, bosses: JAWS.hold * SHAKEN.boss },
          duel: { deals: JAWS.damage * JAWS.duel, stun: JAWS.duelHold },
          power: 0.9,
          lies: (sim, z, tier) => { clamp(sim, z, tier); return false; },
          due: untense,
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 62, walks: true, seconds: 3.4, sturdy: 4 },
        facts: { deals: LINK.damage, reach: LINK.far },
        power: [1, 0.92],
        lies: (sim, z, tier) => { wire(sim, z, tier); return false; },
        or: {
          purpose: 'reach', preview: { who: 'row', far: 125, seconds: 3, sturdy: 3 },
          facts: { deals: DART.damage, reach: DART.reach },
          duel: { deals: DART.damage * DART.duel },
          power: [0.89, 0.86],
          lies: (sim, z, tier) => { shootDart(sim, z, tier); return false; },
          due: dartHit,
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 62, walks: true, seconds: 3.4, sturdy: 4 },
        facts: { deals: SAW.damage, targets: SAW.most },
        duel: { deals: SAW.damage * 0.5, targets: null },
        power: [1, 0.94, 0.92, 0.88],
        lies: (sim, z, tier) => { saw(sim, z, tier); return false; },
      },
    ],
  },
  defib: {
    levels: [
      { power: 1 },
      {
        purpose: 'many', preview: { who: 'crowd', far: 90, sturdy: 2 },
        facts: { often: 'hit', extra: [1, SPARK.damage], stun: SPARK.stun, bosses: SPARK.stun * SHAKEN.boss },
        duel: { extra: [1, SPARK.duel], stun: null },
        power: 1, shocks: sparks, due: leap,
        or: {
          purpose: 'one', preview: { who: 'big', far: 110 },
          facts: { targets: 1, hit: 1 + JOLT.extra, stun: JOLT.stun, bosses: JOLT.stun * SHAKEN.boss },
          duel: { targets: null, hit: 1 + JOLT.duel, stun: null },
          power: 0.87, shocks: jolt,
        },
      },
      {
        purpose: 'safe', preview: { who: 'around', far: 64, sturdy: 2 },
        facts: { often: 1, extra: [1, RING.damage], radius: RING.r },
        power: [1, 0.87],
        shocks(sim, p, tier, _ids, dmg) { push(sim, p, p, own(tier, 3), RING.r, dmg * RING.damage, RING.knock, 0); },
        revives(sim, p, o, tier) { push(sim, p, o, own(tier, 3), BACK.r, sim.damageOf(p, shockDamage(tier, sim.wave), 'other') * BACK.damage, BACK.knock, BACK.stun); },
        or: {
          purpose: 'speed', preview: { who: 'crowd', far: 100, seconds: 3.4, sturdy: 2 },
          facts: { next: 1 },
          stats: { cooldown: PACE.cooldown }, power: [0.95, 0.85],
          shocks(sim, p, tier) { show(sim, 'defib', own(tier, 3), SHOCKED.pace, { x: p.x, y: p.y, player: p.id }); },
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 95, seconds: 3, sturdy: 2 },
        facts: { extra: [1, HEART.damage], reach: HEART.reach, targets: HEART.most, lasts: ZONES.heart.life, rest: HEART.pause },
        duel: { extra: [1, HEART.damage * HEART.duel], targets: null, rest: null },
        power: [1, 0.9, 1.02, 0.92],
        shocks(sim, p, tier) { heart(sim, p, tier); },
        lies: (sim, z, tier) => { throb(sim, z, tier); return true; },
        carried(_sim, p, slot) { p.after[slot] = p.after[slot] < TICK * 1.5 ? 0 : p.after[slot] - TICK; },
      },
    ],
  },
};

// ── Hop ──────────────────────────────────────────────────────────

const HAT = { r: 58, damage: 26, stun: 0.7, knock: 40, most: 6, duel: 0.5 };
/** Taking off so close to an own wall, from its middle, goes this much further and gives it back a share of its health */
const SCAFFOLD = { near: 52, further: 1.5, heals: 0.1 };
const AGAIN = { distance: 0.6 };
const LOAD = { r: 85, damage: 1.5, stun: 0.6, knock: 180 };
/** p.stock[1]: a second jump is left, or this is it */
const LEFT = 1, SECOND = 2;

/** How far a hop goes from here, compared with the usual */
export const takeoff = (sim: Sim, p: Player, tier: number): number => (tier >= 3 && ownWalls(sim, p).some((u) => near(u, p) < SCAFFOLD.near) ? SCAFFOLD.further : 1);
export const canJumpAgain = (p: Player): boolean => p.abilities[0].id === 'hop' && p.form > 0 && p.stock[1] === LEFT;

function scaffold(sim: Sim, p: Player, tier: number): void {
  const u = nearestWall(sim, p, p, SCAFFOLD.near);
  if (!u) return;
  if (!sim.replica) u.hp = Math.min(u.max, u.hp + u.max * SCAFFOLD.heals);
  show(sim, 'hop', tier, HOPPED.plank, { x: u.x, y: u.y, a: p.dashA, player: p.id, seen: true });
}
function hat(sim: Sim, p: Player, tier: number): void {
  if (tier > 3) p.stock[1] = 0;
  const hits = splash(sim, { of: 'hop', by: p.id, x: p.x, y: p.y, r: HAT.r, dmg: sim.damageOf(p, HAT.damage * abilityPower(tier), 'other'), stun: HAT.stun, knock: HAT.knock, most: HAT.most, duel: HAT.duel });
  if (hits) show(sim, 'hop', tier, HOPPED.bonk, { x: p.x, y: p.y, n: hits });
}
/** The second jump comes down with everything that hangs on the crane */
function load(sim: Sim, p: Player, tier: number): void {
  if (p.stock[1] !== SECOND) { hat(sim, p, tier); return; }
  p.stock[1] = 0;
  splash(sim, { of: 'hop', by: p.id, x: p.x, y: p.y, r: LOAD.r, dmg: sim.damageOf(p, HAT.damage * abilityPower(tier) * LOAD.damage, 'other'), stun: LOAD.stun, knock: LOAD.knock, most: HAT.most, duel: HAT.duel });
  bricks(sim, p, tier);
}
/** What is left of the load stands where the player came from, for a while */
function bricks(sim: Sim, p: Player, tier: number): void {
  show(sim, 'hop', tier, HOPPED.load, { x: p.x, y: p.y, a: p.dashA, player: p.id, seen: true });
  if (sim.replica) return;
  const { x, y } = wallSpot(p.x, p.y, p.dashA + Math.PI, PLAYER_RADIUS);
  if (!free(sim, x, y)) return;
  const cx = -Math.cos(p.dashA), cy = -Math.sin(p.dashA), upright = Math.abs(cx) >= Math.abs(cy);
  addUnit(sim, p, 'bricks', x, y, 1);
  shove(sim, x, y, upright ? Math.sign(cx) : 0, upright ? 0 : Math.sign(cy));
}

// ── Wall ─────────────────────────────────────────────────────────

/** Nobody dies of it, or a wall alone would be enough: it stops at this share of their health */
const BARBS = { damage: 6, until: 0.5, ticks: 20, most: 4, duel: 0.3 };
/** Every so many ticks two joined pieces even out this share of the difference between them */
const SHARE = { ticks: 10, part: 0.05, seen: 0.12 };
/** The archer: how many joined pieces it takes, how far they shoot, how often and how hard, and how fast an arrow flies */
const TOWER = { pieces: 4, range: 300, every: 1.3, damage: 12, speed: 900, look: 30, duel: 0.35 };
/** Bits of the state of a wall next to its level: there is a tower on it, and somebody stands in its gate */
const ARCHER = 8, OPEN = 16;
export const isOpen = (u: Unit): boolean => !!((u.state ?? 0) & OPEN);
export const hasArcher = (u: Unit): boolean => !!((u.state ?? 0) & ARCHER);
/** The wall right next to this one, on this side */
export const beside = (sim: Sim, u: Unit, dx: number, dy: number): Unit | undefined =>
  sim.units.find((o) => o.kind === 'wall' && o.owner === u.owner && Math.abs(o.x - u.x - dx * TILE) < 4 && Math.abs(o.y - u.y - dy * TILE) < 4);

function barbs(sim: Sim, u: Unit, tier: number): void {
  if ((sim.tick + u.id) % BARBS.ticks) return;
  const p = sim.players[u.owner]!, dmg = sim.damageOf(p, BARBS.damage * gearScale(sim.wave) * BARBS.ticks * TICK, 'other');
  let n = 0;
  sim.forNear(u.x, u.y, unit(u.kind).radius * 1.5, (i) => {
    if (n >= BARBS.most || sim.zstun[i]! > 0 || sim.zhp[i]! <= sim.zmax[i]! * BARBS.until || !reaches(u, sim.zx[i]!, sim.zy[i]!, Math.min(22, radiusOf(sim, i)) + 3)) return;
    n++;
    sim.hurtZombie(i, Math.min(dmg, sim.zhp[i]! - sim.zmax[i]! * BARBS.until), 0, 0, u.owner, false, false, SOURCE.wall);
  });
  for (const o of sim.players) if (o.alive && foes(o, p) && reaches(u, o.x, o.y, PLAYER_RADIUS + 3)) { sim.strike(o, u.owner, dmg * BARBS.duel, u.x, u.y, { source: SOURCE.wall, seeping: true }); n++; }
  if (n) show(sim, 'wall', tier, WALLED.barb, u);
}
/** The door follows whoever walks through. It is only for the eyes and ears, see barring() for who gets through. */
function swing(sim: Sim, u: Unit, tier: number): void {
  const inside = sim.players.some((o) => o.alive && mates(sim, o.id, u.owner) && !hopping(o) && reaches(u, o.x, o.y, PLAYER_RADIUS));
  if (inside === isOpen(u)) return;
  u.state = (u.state ?? 0) ^ OPEN;
  if (inside) show(sim, 'wall', tier, WALLED.hinge, u);
}
function shares(sim: Sim, u: Unit, tier: number): void {
  if ((sim.tick + u.id) % SHARE.ticks) return;
  // To the right and below, so that every pair counts once
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    const o = beside(sim, u, dx, dy);
    if (!o || o.hp <= 0 || u.hp <= 0) continue;
    const d = (u.hp / u.max - o.hp / o.max) * SHARE.part;
    if (Math.abs(d) > SHARE.seen * SHARE.part && sim.tick % 60 < SHARE.ticks) show(sim, 'wall', tier, WALLED.clamp, { x: (u.x + o.x) / 2, y: (u.y + o.y) / 2, a: dx ? 0 : Math.PI / 2 });
    u.hp -= d * u.max;
    o.hp += d * o.max;
  }
}
/** All walls that are joined to this one, itself included */
function joined(sim: Sim, u: Unit): Unit[] {
  const all = [u];
  for (let k = 0; k < all.length; k++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const o = beside(sim, all[k]!, dx, dy); if (o && !all.includes(o)) all.push(o); }
  return all;
}
/** Over walls, but not over trucks */
function overWalls(sim: Sim, x: number, y: number, tx: number, ty: number): boolean {
  const n = Math.ceil(hypot(tx - x, ty - y) / 20);
  for (let i = 1; i < n; i++) if (sim.map.stops(x + ((tx - x) * i) / n, y + ((ty - y) * i) / n)) return false;
  return true;
}
function fortress(sim: Sim, u: Unit, tier: number): void {
  if ((sim.tick + u.id) % TOWER.look === 0) {
    const all = joined(sim, u), up = all.length >= TOWER.pieces && all.every((o) => o.id >= u.id);
    u.state = up ? (u.state ?? 0) | ARCHER : (u.state ?? 0) & ~ARCHER;
  }
  if (!hasArcher(u) || u.cd > 0) return;
  const p = sim.players[u.owner]!;
  let best = 1e9, z = 0, x = 0, y = 0;
  sim.forNear(u.x, u.y, TOWER.range, (i, d) => { if (d < best && overWalls(sim, u.x, u.y, sim.zx[i]!, sim.zy[i]!)) { best = d; z = sim.zid[i]!; x = sim.zx[i]!; y = sim.zy[i]!; } });
  for (const o of sim.players) { const d = near(o, u); if (o.alive && o.vanish <= 0 && foes(o, p) && d < Math.min(best, TOWER.range) && overWalls(sim, u.x, u.y, o.x, o.y)) { best = d; z = -(o.id + 1); x = o.x; y = o.y; } }
  // Nobody there: look again soon
  if (best > 1e8) { u.cd = 0.25; return; }
  u.cd = TOWER.every;
  u.face = Math.atan2(y - u.y, x - u.x);
  show(sim, 'wall', tier, WALLED.bow, { x: u.x, y: u.y, a: u.face, n: Math.round(best / 2) });
  later(sim, { t: Math.max(TICK, best / TOWER.speed), of: 'wall', tier, kind: 1, by: u.owner, z, x: u.x, y: u.y, dmg: sim.damageOf(p, TOWER.damage * gearScale(sim.wave), 'other') });
}

/** An arrow has arrived */
function arrow(sim: Sim, d: { by: number; z: number; x: number; y: number; dmg: number }): void {
  const i = d.z >= 0 ? placeOf(sim, d.z) : -1, o = d.z < 0 ? sim.players[-d.z - 1] : undefined;
  if (i >= 0) { const a = Math.atan2(sim.zy[i]! - d.y, sim.zx[i]! - d.x); sim.hurtZombie(i, d.dmg, Math.cos(a) * 40, Math.sin(a) * 40, d.by, false, false, SOURCE.wall); }
  if (o?.alive) sim.strike(o, d.by, d.dmg * TOWER.duel, d.x, d.y, { source: SOURCE.wall, knock: 40 });
}

// ── First aid pack ───────────────────────────────────────────────

/** How far it is thrown to somebody, half the angle, and below which share of their health somebody who throws it at nobody keeps it */
const STICK = { far: 280, angle: 1.1, close: 70, self: 0.5, seconds: 0.18 };
/** The most a shield holds, and how fast it fades */
export const DOSE = { most: 30, fades: 6 };
const LEGS = { speed: 135, far: 1200, below: 0.95 };
/** Every so many seconds everybody who does not belong there falls asleep */
const TENT = { breath: 2.6, sleep: 1, most: 12, duel: 0.5 };

const hurt = (o: Player): boolean => o.alive && o.hp < o.stats.maxHp * PACK.full;
/** The friend somebody who throws a pack now means: ahead, or right next to them. Themselves, if there is nobody and they need it. */
function recipient(sim: Sim, p: Player): Player | null {
  const ahead = (o: Player) => { const a = Math.atan2(o.y - p.y, o.x - p.x) - p.face; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= STICK.angle; };
  const all = sim.players.filter((o) => o !== p && hurt(o) && o.team === p.team && near(o, p) <= STICK.far && (near(o, p) < STICK.close || ahead(o)) && overWalls(sim, p.x, p.y, o.x, o.y));
  return all.sort((a, b) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp)[0] ?? (p.hp < p.stats.maxHp * STICK.self ? p : null);
}
function throwPack(sim: Sim, p: Player, tier: number, power: number): void {
  if (sim.replica) return;
  const o = recipient(sim, p);
  if (o) {
    show(sim, 'medpack', tier, PACKED.stick, { x: p.x, y: p.y, a: Math.atan2(o.y - p.y, o.x - p.x), n: Math.round(near(o, p) / 2), player: p.id });
    later(sim, { t: STICK.seconds, of: 'medpack', tier, kind: 1, by: p.id, z: -(o.id + 1), dmg: power * packShare(tier) });
    return;
  }
  sim.map.collide(p.x + Math.cos(p.face) * PACK.throw, p.y + Math.sin(p.face) * PACK.throw, PLAYER_RADIUS);
  addZone(sim, p, 'medpack', sim.map.ox, sim.map.oy, power * packShare(tier));
}
function arrives(sim: Sim, d: { tier: number; by: number; z: number; dmg: number }): void {
  const o = sim.players[-d.z - 1], p = sim.players[d.by]!;
  if (!o) return;
  const z = addZone(sim, p, 'medpack', o.x, o.y, d.dmg);
  // Whoever has fallen in the meantime leaves it lying there
  if (!z || !hurt(o)) return;
  if (d.tier > 4) { unfold(sim, z, d.tier); return; }
  // Off the ground at once, or they would step on it as well
  sim.zones.splice(sim.zones.indexOf(z), 1);
  treat(sim, z, o);
}
/** On its way to whoever needs it most */
function walk(sim: Sim, z: Zone, tier: number): void {
  z.px = z.x; z.py = z.y;
  const p = sim.players[z.owner]!, to = sim.players.filter((o) => o.alive && o.team === p.team && o.hp < o.stats.maxHp * LEGS.below && near(o, z) < LEGS.far).sort((a, b) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp)[0];
  if (!to) return;
  const d = near(to, z) || 1, step = Math.min(d, LEGS.speed * TICK);
  sim.map.collide(z.x + ((to.x - z.x) / d) * step, z.y + ((to.y - z.y) / d) * step, 10);
  z.x = sim.map.ox; z.y = sim.map.oy;
  if (d > z.r && sim.tick % 24 === 0) show(sim, 'medpack', tier, PACKED.step, z);
}
function unfold(sim: Sim, z: Zone, tier: number): void {
  Object.assign(z, { kind: 'tent', r: ZONES.tent.radius, life: ZONES.tent.life });
  show(sim, 'medpack', tier, PACKED.open, z);
}
/** As much in all as the pack would have healed, spread over its time and shared by whoever is in it */
function tend(sim: Sim, z: Zone, tier: number): void {
  const p = sim.players[z.owner]!, guests = sim.players.filter((o) => o.alive && o.team === p.team && near(o, z) <= z.r), ill = guests.filter(hurt), them = ill.length ? ill : guests;
  for (const o of guests) o.burn = 0;
  for (const o of them) treat(sim, z, o, (TICK / ZONES.tent.life / them.length) * (sim.arena ? TENT.duel : 1));
  if (sim.arena || Math.floor(z.life / TENT.breath) === Math.floor((z.life + TICK) / TENT.breath)) return;
  let n = 0;
  sim.forNear(z.x, z.y, z.r, (i) => { if (n < TENT.most) { n++; daze(sim, i, TENT.sleep); } });
  show(sim, 'medpack', tier, PACKED.breath, z);
}
/** What was more than somebody could take. It fades by itself, see fadeDose. */
export function overflow(sim: Sim, o: Player, tier: number, rest: number): void {
  const before = o.dose;
  o.dose = Math.min(DOSE.most, o.dose + rest);
  if (before < 1 && o.dose >= 1) show(sim, 'medpack', tier, PACKED.dose, { x: o.x, y: o.y, player: o.id });
}
/** Every tick for everybody, also as prediction */
export const fadeDose = (p: Player): void => { if (p.dose > 0) p.dose = Math.max(0, p.dose - DOSE.fades * TICK); };

// ── Adrenaline ───────────────────────────────────────────────────

/** Share of the time for whoever is touched, and how much longer it lasts for somebody without friends */
const NEEDLE = { touch: 46, share: 0.5, alone: 1.25 };
const SECOND_LIFE = { r: 150, knock: 460, harder: 1.3, stun: 0.6, damage: 20 };
/** Seconds for every kill and for how many of them, 3 s in all */
const CODE = { more: 0.12, most: 25 };

/** Whoever the medic touches meanwhile */
function needles(sim: Sim, p: Player, tier: number): void {
  if (sim.replica || p.rush <= 0 || p.abilities[1].id !== 'adrenaline') return;
  for (const o of sim.players) {
    if (o === p || !o.alive || o.team !== p.team || near(o, p) > NEEDLE.touch || !rush(sim, o, tier, NEEDLE.share)) continue;
    show(sim, 'adrenaline', tier, RUSHED.needle, { x: p.x, y: p.y, a: Math.atan2(o.y - p.y, o.x - p.x), n: Math.round(near(o, p)), player: o.id });
  }
}

/** Nobody to share it with: some of the other half stays with the medic */
function lonely(sim: Sim, p: Player): void {
  if (!sim.arena && p.rush > 0 && !sim.players.some((o) => o !== p && o.alive && o.team === p.team)) p.rush *= NEEDLE.alone;
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  hop: {
    levels: [
      {},
      { landed: (sim, p) => { hat(sim, p, p.abilities[0].tier); } },
      {
        used: scaffold,
      },
      {
        used(sim, p, tier) { scaffold(sim, p, tier); p.stock[1] = LEFT; },
        recast(sim, p, tier, way) {
          if (!canJumpAgain(p)) return false;
          const to = planLeap(sim, p, way, { ...HOP, distance: HOP.distance * AGAIN.distance });
          if (!to) return false;
          p.dashA = way;
          p.form = (to.ticks + 0.5) * TICK;
          p.stock[1] = SECOND;
          show(sim, 'hop', tier, HOPPED.again, { x: p.x, y: p.y, a: way, n: to.ticks, player: p.id, seen: true });
          return true;
        },
      },
      { landed: (sim, p) => { load(sim, p, 5); } },
    ],
  },
  wall: {
    levels: [
      {},
      { act: (sim, u) => { barbs(sim, u, 2); } },
      { sturdy: 0.7, act: (sim, u) => { barbs(sim, u, 3); shares(sim, u, 3); } },
      { gate: true, sturdy: 0.5, act: (sim, u) => { barbs(sim, u, 4); shares(sim, u, 4); swing(sim, u, 4); } },
      { sturdy: 0.42, act: (sim, u) => { barbs(sim, u, 5); shares(sim, u, 5); swing(sim, u, 5); fortress(sim, u, 5); }, due: arrow },
    ],
  },
  medpack: {
    levels: [
      {},
      { use: throwPack, due: arrives },
      { spare: overflow },
      { lies: (sim, z, tier) => { walk(sim, z, tier); return false; } },
      {
        lies(sim, z, tier) {
          if (z.kind === 'tent') { tend(sim, z, tier); return true; }
          walk(sim, z, tier);
          if (needy(sim, z)) unfold(sim, z, tier);
          return true;
        },
      },
    ],
  },
  adrenaline: {
    levels: [
      {},
      {
        used: lonely,
        carried(sim, p) { needles(sim, p, p.abilities[1].tier); },
      },
      {
        // Of the medic it is the tool: another pack would be more healing
        over(sim, p, tier) {
          if (p.abilities[0].id === 'medpack') hastenTools(p, 1);
          else p.abilityCd[0] = 0;
          show(sim, 'adrenaline', tier, RUSHED.breath, { x: p.x, y: p.y, player: p.id, seen: true });
        },
      },
      {
        spared(sim, p, tier) {
          splash(sim, { of: 'adrenaline', by: p.id, x: p.x, y: p.y, r: SECOND_LIFE.r, dmg: sim.damageOf(p, SECOND_LIFE.damage * abilityPower(tier), 'other'), knock: SECOND_LIFE.knock * (tier > 4 ? SECOND_LIFE.harder : 1), stun: SECOND_LIFE.stun, fade: 0 });
          show(sim, 'adrenaline', tier, RUSHED.back, { x: p.x, y: p.y, player: p.id });
        },
      },
      {
        used(sim, p) { lonely(sim, p); p.stock[1] = 0; },
        reaped(sim, p, _slot, _z, by) {
          if (p.rush <= 0 || p.stock[1] >= CODE.most || !((sim.players[by]?.rush ?? 0) > 0) || !mates(sim, by, p.id)) return;
          p.stock[1]++;
          for (const o of sim.players) if (o.alive && o.rush > 0 && o.team === p.team) o.rush += CODE.more;
          if (p.stock[1] % 5 === 1) show(sim, 'adrenaline', 5, RUSHED.longer, { x: p.x, y: p.y, n: p.stock[1], player: p.id });
        },
      },
    ],
  },
};
