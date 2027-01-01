/**
 * Raise Dead: Pallbearers, Old Habits, Again, King of Graves. Wand: Shooting Star or Bogeyman, Evil Eye or Forked Lightning, Bone Conductor. Skull Staff: Chatterer,
 * Company, Lich Lord. Soul Storm: Undertow, Lament, Eye of the Storm. Claws: Open Wounds, Feast, Elder Blood. Scythe: Harvest,
 * Reaper's Due, Last Harvest. Wraith Form: Cold Touch, Collector, Possession, Banshee. Bat Form: Blood Trail, Scatter, Roost,
 * Night Court. Blood Nova: Clot, Red Tide, Transfusion, Blood Moon. See docs/levels.md.
 */
import { RISEN, SOULS, UNITS, ZONES, Z_EGG, isBig, isBoss, abilityPower, abilitySlot, batSeconds, raiseSeconds, shareOf, unit, weaponAt, levelPower, gearScale, ghost, type AbilityId, type WeaponId } from '../content';
import { rising } from '../corpses';
import { daze as stop, foes } from '../duel';
import { KIT_ENDS } from '../kits';
import { heal, suck } from '../kits/vampire';
import { rungOf, tierIn } from '../rung';
import { SOURCE } from '../tally';
import { PLAYER_RADIUS, TICK, abilityWait, visible, type FormEvent, type Player, type Sim } from '../sim';
import { addUnit, addZone, type Unit } from '../units';
import { unitLevel } from '.';
import { SHAKEN } from './limits';
import { chill, mark, marked, radiusOf, scare, shatter, shoot, show, splash, usual } from './toolbox';
import type { AbilityLevels, Prey, Strike, WeaponLevels } from './types';

/** What levels II and III show counts as theirs on every later level too, otherwise the small picture of IV would wait for it */
const own = (rung: number, level: 2 | 3): number => level | (rung & (level === 2 ? 8 : 24));

const off = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Closest zombie or opponent of a player in sight of a place */
function closest(sim: Sim, p: Player, x: number, y: number, range: number): Prey | null {
  let best = range, found: Prey | null = null;
  sim.forNear(x, y, range, (i, d) => {
    if (d < best && sim.zhp[i]! > 0 && !(sim.zrise[i]! > 0) && sim.map.lineOfSight(x, y, sim.zx[i]!, sim.zy[i]!)) { best = d; found = { x: sim.zx[i]!, y: sim.zy[i]!, r: radiusOf(sim, i), i }; }
  });
  for (const o of sim.players) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (d < best && visible(o) && foes(o, p) && sim.map.lineOfSight(x, y, o.x, o.y)) { best = d; found = { x: o.x, y: o.y, r: 14, i: -(o.id + 1) }; }
  }
  return found;
}
/** Final damage to whoever closest() has found */
function bite(sim: Sim, p: Player, at: Prey, dmg: number, of: WeaponId | AbilityId, x: number, y: number, knock = 1): void {
  const a = Math.atan2(at.y - y, at.x - x), source = SOURCE[of];
  if (at.i < 0) sim.strike(sim.players[-at.i - 1]!, p.id, dmg, x, y, { source, knock });
  else sim.hurtZombie(at.i, dmg, Math.cos(a) * knock, Math.sin(a) * knock, p.id, false, false, source);
}
/** What a shot of this weapon does right now, without what is special about it */
const shotDamage = (sim: Sim, p: Player, id: WeaponId, tier: number) => sim.damageOf(p, weaponAt(id, tier).damage * levelPower(id, tier), 'ranged');
/** The place of a weapon of at least this level in the hand of somebody, -1 without */
const slotOf = (p: Player, id: WeaponId, tier: number): number => p.weapons.findIndex((w) => w.id === id && tierIn(rungOf(w)) >= tier);

// ── Raise Dead ─────────────────────────────────────────────────────

/** Kinds of its form events */
export const RAISED = { again: 1, leap: 2, charge: 3, gather: 4, merge: 5, heads: 6 } as const;

/**
 * The state of one of the raised, which clients know: its level in the lowest three bits, four for how far it still has to
 * climb out of the ground, and the highest once it has had its second life.
 */
const CLIMB = { shift: 3, mask: 15 << 3, steps: 14, step: 0.05 };
const SPENT = 128;
/** 1 = still deep in the ground, 0 = out of it */
export const climbing = (u: Unit): number => ((u.state ?? 0) & CLIMB.mask) / (CLIMB.steps << CLIMB.shift);
/** Puts it into the ground. The time runs in cd, which nobody needs down there. */
export function bury(u: Unit, tier: number): void {
  u.state = ((u.state ?? 0) & SPENT) | tier | (CLIMB.steps << CLIMB.shift);
  u.cd = CLIMB.steps * CLIMB.step;
}
export function climb(u: Unit): void {
  const steps = Math.max(0, Math.min(CLIMB.steps, Math.ceil(u.cd / CLIMB.step - 0.01)));
  u.state = ((u.state ?? 0) & ~CLIMB.mask) | (steps << CLIMB.shift);
}
/** Falls for good, even if it had a second life left */
export function crumble(u: Unit): void { u.hp = 0; u.state = (u.state ?? 0) | SPENT; }
/** On their second life */
export const again = (u: Unit): boolean => !!((u.state ?? 0) & SPENT) && u.kind !== 'hydra';

/** What the new habits of a level are paid with: share of the strength of the raised */
const ARMY = [1, 1, 0.83, 0.575, 0.82];
export const worth = (tier: number): number => ARMY[tier - 1]!;

/** Shoulder to shoulder: share of a bite that every other one this close takes off, and how many count */
export const BEARERS = { near: 62, each: 0.2, most: 3 };
/** aim of a unit counts ticks: above 0 it is rushing, below 0 it is getting its breath back */
const LEAP = { from: 60, to: 190, ticks: 15, speed: 560, damage: 2.2, rest: 130 };
const CHARGE = { from: 70, to: 280, ticks: 32, speed: 430, damage: 0.6, every: 6, r: 34, knock: 260, most: 5, rest: 200 };
/** Pools of one player at the same time */
const BILE = { most: 6 };
const AGAIN = { health: 0.5 };
export const HYDRA = { heads: 6, reach: 92, most: 3 };

const isRaised = (u: Unit) => UNITS[u.kind].source === 'raise';
const raisedDamage = (sim: Sim, u: Unit, share = 1) => sim.damageOf(sim.players[u.owner]!, unit(u.kind).damage! * share * u.power * gearScale(sim.wave), 'other');
/** The others of the same player that stand close, for the rules and for the picture */
export const shoulders = (units: readonly Unit[], u: Unit): Unit[] =>
  units.filter((o) => o !== u && o.owner === u.owner && isRaised(o) && !climbing(o) && Math.abs(o.x - u.x) < BEARERS.near && Math.hypot(o.x - u.x, o.y - u.y) < BEARERS.near);

/** One step straight ahead, faster than on foot */
function rush(sim: Sim, u: Unit, speed: number): void {
  sim.map.collide(u.x + Math.cos(u.face) * speed * TICK, u.y + Math.sin(u.face) * speed * TICK, unit(u.kind).radius, true);
  u.x = sim.map.ox; u.y = sim.map.oy;
}
/** Turns to its prey and starts to run, once it has got its breath back */
function rushes(sim: Sim, u: Unit, at: Prey | null, dist: number, { from, to, ticks }: { from: number; to: number; ticks: number }, kind: number): boolean {
  if (!at || u.aim || dist < from || dist > to) return false;
  u.aim = ticks;
  u.face = Math.atan2(at.y - u.y, at.x - u.x);
  show(sim, 'raise', unitLevel(sim, u, 'raise'), kind, { x: u.x, y: u.y, a: u.face, player: u.owner });
  return true;
}
/** They do what they did when they were alive */
function habits(sim: Sim, u: Unit, at: Prey | null, dist: number): boolean {
  const left = u.aim ?? 0;
  if (left < 0) u.aim = left + 1;
  if (u.kind === 'risenRunner') {
    if (left <= 0) return rushes(sim, u, at, dist, LEAP, RAISED.leap);
    u.aim = left - 1 || -LEAP.rest;
    rush(sim, u, LEAP.speed);
    if (!at || dist > unit(u.kind).radius + at.r + 8) return true;
    bite(sim, sim.players[u.owner]!, at, raisedDamage(sim, u, LEAP.damage), 'raise', u.x, u.y, 120);
    u.aim = -LEAP.rest;
    return true;
  }
  if (u.kind !== 'risenBrute') return false;
  if (left <= 0) return rushes(sim, u, at, dist, CHARGE, RAISED.charge);
  u.aim = left - 1 || -CHARGE.rest;
  rush(sim, u, CHARGE.speed);
  if (left % CHARGE.every === 0) splash(sim, { of: 'raise', by: u.owner, x: u.x + Math.cos(u.face) * 20, y: u.y + Math.sin(u.face) * 20, r: CHARGE.r, dmg: raisedDamage(sim, u, CHARGE.damage), fade: 0, knock: CHARGE.knock, most: CHARGE.most });
  return true;
}
/** The bolt of a spitter leaves a pool where it bursts */
function pool(sim: Sim, b: number): void {
  if (sim.replica) return;
  const by = sim.bowner[b]!, mine = sim.zones.filter((z) => z.kind === 'bile' && z.owner === by), tier = sim.players[by]!.abilities[1].tier;
  if (mine.length >= BILE.most) sim.zones.splice(sim.zones.indexOf(mine[0]!), 1);
  addZone(sim, sim.players[by]!, 'bile', sim.bx[b]!, sim.by[b]!, worth(tier));
}
/** Whoever falls gets up once more, with half of the health. A bloater bursts both times. */
function getUp(sim: Sim, u: Unit): boolean {
  if ((u.state ?? 0) & SPENT) return false;
  const tier = unitLevel(sim, u, 'raise');
  KIT_ENDS[u.kind]?.(sim, u);
  u.state = SPENT;
  bury(u, tier);
  u.hp = u.max * AGAIN.health;
  u.aim = 0;
  show(sim, 'raise', tier, RAISED.again, { x: u.x, y: u.y, player: u.owner });
  return true;
}
/** Those a hydra would be made of right now: the ones with the least time left. Nobody if it is not possible. */
export function limbs(sim: Sim, p: Player): Unit[] {
  const { id, tier } = p.abilities[abilitySlot('raise')], mine = id === 'raise' && tier >= 5 ? sim.units.filter((u) => u.owner === p.id && isRaised(u)) : [];
  if (mine.some((u) => u.kind === 'hydra')) return [];
  // Raising the next ones goes first
  if (ghost(p) || (abilityWait(p, 1) <= 0 && rising(sim, p).length)) return [];
  const up = mine.filter((u) => !climbing(u));
  return up.length < HYDRA.heads ? [] : up.sort((a, b) => a.hp / a.max - b.hp / b.max).slice(0, HYDRA.heads);
}
function merge(sim: Sim, p: Player, tier: number): boolean {
  const six = limbs(sim, p);
  if (!six.length) return false;
  const mean = (of: (u: Unit) => number) => six.reduce((n, u) => n + of(u), 0) / six.length, x = mean((u) => u.x), y = mean((u) => u.y);
  show(sim, 'raise', tier, RAISED.merge, { x, y, player: p.id, seen: true });
  if (sim.replica) return true;
  for (const u of six) show(sim, 'raise', tier, RAISED.gather, { x: u.x, y: u.y, a: Math.atan2(y - u.y, x - u.x), n: Math.hypot(x - u.x, y - u.y) / 2, player: p.id });
  sim.units = sim.units.filter((u) => !six.includes(u));
  const u = addUnit(sim, p, 'hydra', x, y, mean((o) => o.power));
  if (!u) return true;
  u.life = raiseSeconds(tier);
  u.state = SPENT;
  bury(u, tier);
  return true;
}
/** Every head looks for somebody of its own. It walks like the others. */
function heads(sim: Sim, u: Unit): boolean {
  if (u.cd > 0) return false;
  const p = sim.players[u.owner]!, all: Prey[] = [];
  sim.forNear(u.x, u.y, HYDRA.reach, (i) => { if (all.length < HYDRA.heads && sim.zhp[i]! > 0 && !(sim.zrise[i]! > 0)) all.push({ x: sim.zx[i]!, y: sim.zy[i]!, r: radiusOf(sim, i), i }); });
  for (const o of sim.players) if (visible(o) && foes(o, p) && Math.hypot(o.x - u.x, o.y - u.y) < HYDRA.reach) all.push({ x: o.x, y: o.y, r: 14, i: -(o.id + 1) });
  if (!all.length) return false;
  u.cd = unit('hydra').cooldown!;
  const bites = Math.min(HYDRA.heads, all.length * HYDRA.most);
  // An opponent is a crowd of one, and gets one bite
  for (let n = 0; n < bites; n++) { const at = all[n % all.length]!; if (at.i >= 0 || n < all.length) bite(sim, p, at, raisedDamage(sim, u), 'raise', u.x, u.y, 60); }
  const [first] = all;
  show(sim, 'raise', 5, RAISED.heads, { x: u.x, y: u.y, a: Math.atan2(first!.y - u.y, first!.x - u.x), n: bites, player: u.owner });
  return false;
}

// ── Wand ───────────────────────────────────────────────────────────

/** Bits of Strike.mode: the bolt that frightens, a half of one that has split, the one that plays the notes, and such a note */
export const DREAD = 2, FORK = 8, PLAYS = 16, NOTE = 32;
/** note: the first of five kinds, each a tone higher */
export const WAND = { curse: 2, dread: 4, fork: 5, note: 10 } as const;

/** Shooting Star: how much stronger a bolt is at the end of its way */
export const FAR = { more: 0.9 };
/** Every so many bolts, and seconds of fear. An opponent is thrown back instead. */
const FRIGHT = { every: 4, seconds: 1.8, duel: 1.35, knock: 6 };
/** A bolt that hits goes on as two: angle to its way, how far and how fast, share of the damage */
const SPLIT = { angles: [-0.75, 0.75], range: 190, speed: 460, share: 0.4 };
/** Bolts are counted once for all levels, up to a number that all of them divide */
const BOLTS = 12;
/** Evil Eye: every hit makes the next ones on the same body so much harder, up to so many, and seconds until it fades. duel: nobody is cursed in the arena, there every bolt hits so much harder */
export const CURSE = { each: 0.2, most: 3, seconds: 4, duel: 1.3 };
/** The bolt that plays the notes */
const SCORE = 6;
/** Notes that can wait, how far each one finds somebody, seconds between two, share of the damage of a bolt */
export const NOTES = { most: 5, range: 420, apart: 0.08, damage: 0.28, speed: 640 };

/** It gathers strength on its way */
function ripen(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! & (FORK | NOTE)) return;
  const share = (flown: number) => 1 + (FAR.more * Math.max(0, flown)) / sim.bmax[b]!, now = sim.bmax[b]! - sim.blife[b]!;
  sim.bdmg[b]! *= share(now) / share(now - TICK);
}
const count = ({ p, slot }: Strike): void => { p.beat[slot] = (p.beat[slot] + 1) % BOLTS; };
/** This bolt is one of every so many. Level I has counted it already. */
const every = (n: number, mode: number) => (s: Strike): void => { if (s.p.beat[s.slot] % n === 0) s.mode |= mode; };
function curse(sim: Sim, b: number, z: number): number {
  const by = sim.bowner[b]!, had = marked(sim, z, by, 'wand');
  mark(sim, z, by, 'wand', CURSE.seconds);
  sim.zmark[z] = Math.min(CURSE.most, had + 1);
  if (had === CURSE.most - 1) show(sim, 'wand', sim.blevel[b]!, WAND.curse, { x: sim.zx[z]!, y: sim.zy[z]!, player: by });
  return 1 + CURSE.each * had;
}
const notesOf = (sim: Sim, p: Player) => sim.zones.filter((z) => z.kind === 'note' && z.owner === p.id);
/** The power of a note that is about to be played is below 0 */
const waits = (z: { power: number }) => z.power > 0;
function writeDown(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! & (FORK | PLAYS | NOTE)) return;
  const p = sim.players[sim.bowner[b]!]!, notes = notesOf(sim, p).filter(waits);
  if (notes.length >= NOTES.most) sim.zones.splice(sim.zones.indexOf(notes[0]!), 1);
  addZone(sim, p, 'note', sim.bx[b]!, sim.by[b]!, 1);
}
/** The sixth bolt plays all that is written: one after the other, so that it becomes a tune */
function strikeUp(s: Strike): void {
  every(SCORE, PLAYS)(s);
  if (s.sim.replica || !(s.mode & PLAYS)) return;
  notesOf(s.sim, s.p).filter(waits).forEach((z, n) => { z.power = -n - 1; z.life = NOTES.apart * n + TICK; });
}
function play(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica) return;
  const tier = rungOf(p.weapons[slot]);
  for (const z of sim.zones) {
    if (z.kind !== 'note' || z.owner !== p.id || waits(z) || z.life <= 0 || z.life > TICK * 1.5) continue;
    z.life = 0;
    const at = closest(sim, p, z.x, z.y, NOTES.range), a = at ? Math.atan2(at.y - z.y, at.x - z.x) : p.face, k = Math.min(NOTES.most, -z.power) - 1;
    note(sim, p.id, z.x, z.y, a, tier, shotDamage(sim, p, 'wand', tier) * NOTES.damage);
    show(sim, 'wand', tier, WAND.note + k, { x: z.x, y: z.y, a, n: k, player: p.id });
  }
}
const note = (sim: Sim, by: number, x: number, y: number, a: number, tier: number, dmg: number) => shoot(sim, { of: 'wand', tier, by, x, y, a, speed: NOTES.speed, range: NOTES.range + 60, dmg, knock: 40, mode: NOTE });

/** Whoever it hits has seen something, and runs */
function frighten(sim: Sim, b: number, z: number, dead: boolean): boolean {
  if (dead || !(sim.bmode[b]! & DREAD)) return false;
  scare(sim, z, FRIGHT.seconds);
  show(sim, 'wand', sim.blevel[b]!, WAND.dread, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
  return false;
}
/** Two weaker ones look for others */
function fork(sim: Sim, b: number, why: string): boolean {
  if (why !== 'hit' || sim.bmode[b]! & (FORK | NOTE)) return false;
  show(sim, 'wand', sim.blevel[b]!, WAND.fork, { x: sim.bx[b]!, y: sim.by[b]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
  shatter(sim, b, { of: 'wand', angles: SPLIT.angles, speed: SPLIT.speed, range: SPLIT.range, share: SPLIT.share, mode: FORK, knock: 20 });
  return false;
}

// ── Skull Staff ────────────────────────────────────────────────────

/** Bits of Strike.mode: hunting skull (II B), grave ground (III B), sends all circling (IV), plus bullet-only flags for watch and joined skulls */
export const HOUND = 2, GRAVE_SHOT = 8, MANY = 16, WATCH = 32, JOINED = 64;
export const SKULL = { bite: 1, join: 2, home: 3, send: 4, snap: 5, grave: 6, hound: 7 } as const;

/** II A, Chatterer: the second bite as a share of the damage, ticks after the first one */
export const CHATTER = { damage: 0.3, ticks: 8, range: 130 };
/** II B, Bloodhound: flies far and turns sharply after prey */
export const HOUND_AT = { range: 740, seek: 4.5 };
/** III A, Company: skulls of the killed that join, share of the damage, range, and arena damage boost */
export const COMPANY = { most: 3, damage: 0.25, range: 240, pierce: 1, duel: 1.25 };
/** III B, Grasping Hands: how many grave patches at once, and arena damage boost */
export const GRAVES = { most: 3, duel: 1.2 };
/** IV, Lich Lord: circling skulls, reach, ticks between bites, bite damage, sent damage, fan angle */
export const LICH = { most: 6, reach: 85, ticks: 30, damage: 0.05, sent: 0.14, fan: 0.22 };
/** In the counter of a skull: ticks until second bite (0..15), joined count (16..48), laid a grave (64), met opponent (128) */
const TEETH = 15, FRIEND = 16, LAID = 64, MET = 128;

/** Bites the one it has met n contacts ago once more */
function chomp(sim: Sim, b: number, n: number): void {
  const id = sim.bulletHits[b * 4 + n]!, x = sim.bx[b]!, y = sim.by[b]!, p = sim.players[sim.bowner[b]!]!, dmg = sim.bdmg[b]! * CHATTER.damage;
  let at: Prey | null = null;
  if (id > 0) sim.forNear(x, y, CHATTER.range, (z) => { if (sim.zid[z] === id && sim.zhp[z]! > 0) at = { x: sim.zx[z]!, y: sim.zy[z]!, r: radiusOf(sim, z), i: z }; });
  const o = id < 0 ? sim.players[-id - 1] : undefined;
  if (o?.alive && Math.hypot(o.x - x, o.y - y) < CHATTER.range) at = { x: o.x, y: o.y, r: 14, i: id };
  sim.bcount[b]! &= ~TEETH;
  if (!at) return;
  const { x: tx, y: ty } = at as Prey;
  show(sim, 'skullstaff', own(sim.blevel[b]!, 2), SKULL.bite, { x: tx, y: ty, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: p.id });
  bite(sim, p, at, dmg, 'skullstaff', x, y);
}
/** Only the skull that was fired bites twice, gathers others, or lays grasping hands */
const leads = (sim: Sim, b: number) => !(sim.bmode[b]! & (JOINED | WATCH));
function gnaw(sim: Sim, b: number, _z: number, dead: boolean): boolean {
  if (!leads(sim, b)) return false;
  if (sim.bcount[b]! & TEETH) chomp(sim, b, 1);
  if (!dead) sim.bcount[b]! |= CHATTER.ticks;
  return false;
}
function chatter(sim: Sim, b: number): void {
  if (sim.replica || !leads(sim, b)) return;
  // Opponents are not zombies, so nobody has told it yet
  if (sim.bulletHits[b * 4]! < 0 && !(sim.bcount[b]! & MET)) sim.bcount[b]! |= MET | CHATTER.ticks;
  if (sim.bcount[b]! & TEETH && !(--sim.bcount[b]! & TEETH)) chomp(sim, b, 0);
}
function lastBite(sim: Sim, b: number): void {
  if (sim.replica || !leads(sim, b)) return;
  if (sim.bcount[b]! & TEETH || (sim.bulletHits[b * 4]! < 0 && !(sim.bcount[b]! & MET))) chomp(sim, b, 0);
}
const follow = (sim: Sim, by: number, x: number, y: number, a: number, tier: number, dmg: number) => shoot(sim, { of: 'skullstaff', tier, by, x, y, a, speed: 440, range: COMPANY.range, dmg, knock: 50, pierce: COMPANY.pierce, mode: JOINED });
function join(sim: Sim, b: number, z: number, dead: boolean): boolean {
  if (!dead || !leads(sim, b) || sim.arena || (sim.bcount[b]! & (3 * FRIEND)) >= COMPANY.most * FRIEND) return false;
  sim.bcount[b]! += FRIEND;
  const x = sim.zx[z]!, y = sim.zy[z]!, a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), by = sim.bowner[b]!, tier = sim.blevel[b]!;
  follow(sim, by, x, y, a, tier, sim.bdmg[b]! * COMPANY.damage);
  show(sim, 'skullstaff', own(tier, 3), SKULL.join, { x, y, a, player: by });
  return false;
}
function layGrave(sim: Sim, b: number, x: number, y: number): void {
  if (sim.replica || !leads(sim, b) || sim.bcount[b]! & LAID) return;
  const p = sim.players[sim.bowner[b]!];
  if (!p) return;
  sim.bcount[b]! |= LAID;
  const mine = sim.zones.filter((z) => z.kind === 'grave' && z.owner === p.id);
  if (mine.length >= GRAVES.most) sim.zones.splice(sim.zones.indexOf(mine[0]!), 1);
  addZone(sim, p, 'grave', x, y, 1);
  show(sim, 'skullstaff', own(sim.blevel[b]!, 3), SKULL.grave, { x, y, player: p.id });
}
/** Instead of being lost it comes back and keeps watch */
function comeHome(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! & WATCH) return;
  const p = sim.players[sim.bowner[b]!]!, slot = slotOf(p, 'skullstaff', 4), x = sim.bx[b]!, y = sim.by[b]!;
  if (slot < 0 || !p.alive || p.beat[slot as 0 | 1] >= LICH.most) return;
  p.beat[slot as 0 | 1]++;
  show(sim, 'skullstaff', rungOf(p.weapons[slot as 0 | 1]), SKULL.home, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 3, player: p.id });
}
const sent = (sim: Sim, by: number, x: number, y: number, a: number, many: number, tier: number, dmg: number) => {
  for (let k = 0; k < many; k++) {
    const turn = (k - (many - 1) / 2) * LICH.fan, to = a + turn + (many % 2 && !turn ? LICH.fan / 2 : 0);
    shoot(sim, { of: 'skullstaff', tier, by, x: x + Math.cos(to) * 26, y: y + Math.sin(to) * 26, a: to, speed: 470, range: 420, dmg, knock: 40, pierce: 1, mode: WATCH });
  }
};
function sendAll(s: Strike): void {
  const { sim, p, slot, tier } = s, many = Math.min(LICH.most, p.beat[slot]);
  if (!many) return;
  p.beat[slot] = 0;
  s.mode |= MANY;
  sent(sim, p.id, p.x, p.y, p.face, many, tier, shotDamage(sim, p, 'skullstaff', tier) * LICH.sent);
  show(sim, 'skullstaff', tier, SKULL.send, { x: p.x, y: p.y, a: p.face, n: many, player: p.id, seen: true });
}
function keepWatch(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot || !p.beat[slot] || sim.tick % LICH.ticks !== p.id * 5) return;
  const at = closest(sim, p, p.x, p.y, LICH.reach), rung = rungOf(p.weapons[slot]);
  if (!at) return;
  // The more there are, the harder they bite
  bite(sim, p, at, shotDamage(sim, p, 'skullstaff', rung) * LICH.damage * (0.5 + p.beat[slot] / 4), 'skullstaff', p.x, p.y, 60);
  show(sim, 'skullstaff', rung, SKULL.snap, { x: at.x, y: at.y, a: Math.atan2(at.y - p.y, at.x - p.x), player: p.id });
}

// ── Soul Storm ─────────────────────────────────────────────────────

/** Bits of Strike.mode: tight far stream (II B), giant fused soul (III B), opens the eye (IV), plus bullet-only flags for the eye and stray souls */
export const WISP = 2, FUSED = 8, OPENS = 16, EYE = 32, STRAY = 64;
export const STORM = { home: 1, loose: 2, scream: 3, eye: 4, wisp: 5, slam: 6 } as const;
/** Two numbers in one: souls that wait (bits 0..3), and shots in a row times 16 */
const ROW = 16;
export const waiting = (beat: number): number => beat % ROW;

/** II A, Undertow: souls that wait, reach, ticks between launches, damage share */
export const UNDERTOW = { most: 8, range: 210, ticks: 24, damage: 0.25 };
/** II B, Will-o'-Wisp: focused long-range stream */
export const STREAM = { range: 820, spread: 0.12 };
/** III A, Lament: souls in the same body to scream, radius, stun, damage share, and arena boost */
export const LAMENT = { souls: 4, again: 16, seconds: 3, r: 95, stun: 0.6, damage: 0.5, duel: 1.25 };
/** III B, Soul Eater: four souls fused into one giant soul */
export const FUSE = { damage: 3.4, knock: 2.5 };
/** IV, Eye of the Storm: shots in a row, pause reset, speed, duration, soul cadence, pull */
export const EYE_OF = { shots: 5, rest: 0.35, speed: 80, seconds: 3, ticks: 18, damage: 0.25, soul: 0.13, r: 115, pull: 18, turn: 2.4 };

function drift(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! & (EYE | STRAY) || sim.bulletHits[b * 4]) return;
  const p = sim.players[sim.bowner[b]!]!, slot = slotOf(p, 'soulstorm', 2) as 0 | 1, x = sim.bx[b]!, y = sim.by[b]!;
  if (slot < 0 || !p.alive || waiting(p.beat[slot]) >= UNDERTOW.most) return;
  p.beat[slot]++;
  show(sim, 'soulstorm', own(rungOf(p.weapons[slot]), 2), STORM.home, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 3, player: p.id });
}
const stray = (sim: Sim, by: number, x: number, y: number, a: number, tier: number, dmg: number) => shoot(sim, { of: 'soulstorm', tier, by, x, y, a, speed: 430, range: 300, dmg, knock: 30, mode: STRAY });
/** They leave by themselves as soon as somebody comes close */
function guard(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot || !waiting(p.beat[slot]) || sim.tick % UNDERTOW.ticks !== p.id) return;
  const at = closest(sim, p, p.x, p.y, UNDERTOW.range), rung = rungOf(p.weapons[slot]);
  if (!at) return;
  p.beat[slot]--;
  const a = Math.atan2(at.y - p.y, at.x - p.x), x = p.x + Math.cos(a) * 24, y = p.y + Math.sin(a) * 24;
  stray(sim, p.id, x, y, a, rung, shotDamage(sim, p, 'soulstorm', rung) * UNDERTOW.damage);
  show(sim, 'soulstorm', own(rung, 2), STORM.loose, { x, y, a, player: p.id });
}
function lament(sim: Sim, b: number, z: number, dead: boolean): boolean {
  if (dead || sim.bmode[b]! & EYE) return false;
  const by = sim.bowner[b]!, x = sim.zx[z]!, y = sim.zy[z]!;
  if (mark(sim, z, by, 'soulstorm', LAMENT.seconds) % LAMENT.again !== LAMENT.souls) return false;
  show(sim, 'soulstorm', own(sim.blevel[b]!, 3), STORM.scream, { x, y, player: by });
  splash(sim, { of: 'soulstorm', by, x, y, r: LAMENT.r, dmg: sim.bdmg[b]! * LAMENT.damage, stun: LAMENT.stun });
  return false;
}
const open = (sim: Sim, by: number, x: number, y: number, a: number, dmg: number, tier = 4) => shoot(sim, { of: 'soulstorm', tier, by, x, y, a, speed: EYE_OF.speed, range: EYE_OF.speed * EYE_OF.seconds, dmg, pierce: 99, mode: EYE });
function inARow(s: Strike): void {
  const { sim, p, slot, tier } = s, souls = waiting(p.beat[slot]), shots = (p.beat[slot] - souls) / ROW + 1, opens = shots >= EYE_OF.shots;
  p.beat[slot] = souls + (opens ? 0 : shots * ROW);
  if (!opens) return;
  s.mode |= OPENS;
  const x = p.x + Math.cos(p.face) * 44, y = p.y + Math.sin(p.face) * 44;
  open(sim, p.id, x, y, p.face, shotDamage(sim, p, 'soulstorm', tier) * EYE_OF.damage, tier);
  show(sim, 'soulstorm', tier, STORM.eye, { x, y, a: p.face, player: p.id, seen: true });
}
/** The eye pulls at everybody around and spits souls, each in another direction. They find somebody by themselves. */
function whirl(sim: Sim, b: number): void {
  if (!(sim.bmode[b]! & EYE)) return;
  const age = sim.bcount[b]!++, x = sim.bx[b]!, y = sim.by[b]!;
  if (age % EYE_OF.ticks === 0) stray(sim, sim.bowner[b]!, x, y, off(age * EYE_OF.turn), sim.blevel[b]!, (sim.bdmg[b]! * EYE_OF.soul) / EYE_OF.damage);
  if (sim.replica || age % 6) return;
  sim.forNear(x, y, EYE_OF.r, (z, d) => {
    if (d < 20 || sim.zfly[z]! > 0) return;
    const pull = (EYE_OF.pull * 13) / radiusOf(sim, z);
    sim.zkx[z]! += ((x - sim.zx[z]!) / d) * pull; sim.zky[z]! += ((y - sim.zy[z]!) / d) * pull;
  });
}

// ── Claws ──────────────────────────────────────────────────────────

/** Bits of Strike.mode: bleeding (II A), prowler sprint (II B), critical feast swing (III A), wide shredder (III B) */
export const BLEEDING = 1, PROWL = 2, FED = 4, SHRED = 8;
export const CLAWS = { gulp: 1, blood: 2, bleed: 3 } as const;
/** II A, Open Wounds: each hit opens wounds up to 5, bleeding every 30 ticks; arena damage boost */
export const WOUNDS = { most: 5, seconds: 2, ticks: 30, damage: 0.0825, duel: 1.25 };
/** II B, Prowler: faster walking speed while slashing */
export const PROWLER = { speed: 1.28 };
/** III A, Feast: next 3 hits after any kill crit; in arena every 3rd swing crits */
export const FEAST = { swings: 3, duelEvery: 3 };
/** III B, Shredder: twice as wide cleave arc */
export const SHREDDER = { arc: 3.4 };
/** IV, Elder Blood: third claw ticks after swing, damage share, reach, half-angle */
export const ELDER = { ticks: 12, damage: 0.4, reach: 128, half: 0.72, most: 6, duel: 0.5 };
/** The beat of the claws: swings that will be critical in the lowest two bits, above them the ticks until the third claw strikes */
const CLAW = { shift: 2, fed: 3 };
export const wounded = (sim: Sim, z: number, p: Player): number => (sim.zmarkt[z]! > 0 && sim.zmarkby[z] === p.id && sim.zmarkof[z] === SOURCE.claws ? sim.zmark[z]! : 0);

const meleeDamage = (sim: Sim, p: Player, id: WeaponId, tier: number) => sim.damageOf(p, weaponAt(id, tier).damage * levelPower(id, tier), 'melee');
function openUp(s: Strike, z: number): number {
  const full = wounded(s.sim, z, s.p) >= WOUNDS.most;
  mark(s.sim, z, s.p.id, 'claws', WOUNDS.seconds);
  if (full) s.sim.zmark[z] = WOUNDS.most;
  return 1;
}
function bleed(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || (sim.tick + p.id * 5) % WOUNDS.ticks) return;
  const rung = rungOf(p.weapons[slot]), dmg = meleeDamage(sim, p, 'claws', rung) * WOUNDS.damage;
  let shown = 0;
  for (let z = 0; z < sim.zn; z++) {
    const n = wounded(sim, z, p);
    if (!n) continue;
    if (shown++ < 3) show(sim, 'claws', own(rung, 2), CLAWS.bleed, { x: sim.zx[z]!, y: sim.zy[z]!, n, player: p.id });
    sim.hurtZombie(z, dmg * n, Math.cos(sim.zrot[z]!), Math.sin(sim.zrot[z]!), p.id, false, false, SOURCE.claws);
  }
}
function feast(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  if (by !== p.id) return;
  const rung = rungOf(p.weapons[slot]), full = (p.beat[slot] & CLAW.fed) === FEAST.swings;
  p.beat[slot] = (p.beat[slot] & ~CLAW.fed) | FEAST.swings;
  if (!full) show(sim, 'claws', own(rung, 3), CLAWS.gulp, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
}
function feastAttack(s: Strike): void {
  const { p, slot } = s;
  if (s.sim.arena) {
    const n = ((p.beat[slot] & CLAW.fed) + 1) % FEAST.duelEvery;
    p.beat[slot] = (p.beat[slot] & ~CLAW.fed) | n;
    if (!n) s.mode |= FED;
    return;
  }
  if (p.beat[slot] & CLAW.fed) s.mode |= FED;
}
function swallow(s: Strike, hits: number): void {
  if (s.sim.arena || !(s.mode & FED) || !hits) return;
  const left = Math.max(0, (s.p.beat[s.slot] & CLAW.fed) - 1);
  s.p.beat[s.slot] = (s.p.beat[s.slot] & ~CLAW.fed) | left;
}
function thirdClaw(sim: Sim, p: Player, slot: 0 | 1): void {
  p.beat[slot] &= CLAW.fed;
  const rung = rungOf(p.weapons[slot]);
  show(sim, 'claws', rung, CLAWS.blood, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
  splash(sim, { of: 'claws', by: p.id, x: p.x, y: p.y, r: ELDER.reach, dmg: meleeDamage(sim, p, 'claws', rung) * ELDER.damage, fade: 0.2, knock: 20, cone: [p.face, ELDER.half], most: ELDER.most, duel: ELDER.duel });
}

// ── Scythe ─────────────────────────────────────────────────────────

/** Bits of Strike.mode: harvested boost (II A), push-away ward (II B), forward grapple hook (III B), moonlight blade (IV) */
export const REAPED = 1, WARD = 2, HOOKED = 8, THROWN = 16;
export const REAPER = { due: 1, bell: 2, thrown: 3, hook: 4 } as const;
/** II A, Harvest: each hit boosts next swing by 8%, up to 6 */
export const HARVEST = { each: 0.08, most: 6 };
/** II B, Scarecrow: sweeps enemies away instead of pulling them in */
export const SCARECROW = { knock: 140 };
/** III A, Reaper's Due: finishes anyone below 15% health (not brutes/bosses); arena damage boost */
export const DUE = { share: 0.15, shown: 6, duel: 1.25 };
/** III B, Grapple: spectral hook reaches ahead and pulls distant enemies in */
export const HOOK = { reach: 240, half: 26, damage: 0.45, pull: 340, most: 4 };
/** IV, Last Harvest: kills for moonlight blade, arena swing cadence, orbiting sixths */
export const LAST = { souls: 5, parts: 6, ticks: 7, reach: 168, damage: 0.8, knock: 170, most: 8, duel: 0.5, duelEvery: 5 };
/**
 * The beat of the scythe:
 * - bits 0..2 (SHEAF.heads): heads of the last swing for II A Harvest (0..6)
 * - bits 3..6 (SHEAF.soulMask): souls for IV Last Harvest (0..8), or active moonlight step (9..14), or arena swings (0..4)
 * - bits 7..9 (SHEAF.fromShift): starting sixth of the moonlight circle (0..5)
 */
const SHEAF = { heads: 7, shift: 3, soulMask: 15, fromShift: 7 };
const soulBits = (beat: number) => (beat >> SHEAF.shift) & SHEAF.soulMask;
const setMoon = (beat: number, val: number, from = beat >> SHEAF.fromShift) => (beat & SHEAF.heads) | ((val & SHEAF.soulMask) << SHEAF.shift) | ((from & 7) << SHEAF.fromShift);
export const sheaf = (beat: number): number => (soulBits(beat) > LAST.souls ? 0 : beat & SHEAF.heads);
export const dueSouls = (beat: number): number => (soulBits(beat) > LAST.souls ? 0 : soulBits(beat));
const underWay = (beat: number) => Math.max(0, soulBits(beat) - LAST.souls);

function gather(s: Strike): void {
  const n = sheaf(s.p.beat[s.slot]);
  if (!n) return;
  s.boost *= 1 + HARVEST.each * n;
  s.mode |= REAPED;
}
function bind(s: Strike, hits: number): void {
  const { p, slot } = s;
  if (!underWay(p.beat[slot])) p.beat[slot] = (p.beat[slot] & ~SHEAF.heads) | Math.min(HARVEST.most, hits);
}
/** Finishes whoever is below the threshold */
function reap(s: Strike): void {
  const { sim, p, def, tier } = s, half = def.arc! / 2;
  if (sim.replica) return;
  let n = 0;
  sim.forNear(p.x, p.y, def.range! + PLAYER_RADIUS, (z, d) => {
    const left = sim.zhp[z]!, a = Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x);
    if (isBig(sim.ztype[z]!) || left >= sim.zmax[z]! * DUE.share || (d > 34 && Math.abs(off(a - p.face)) > half) || sim.map.walled(p.x, p.y, sim.zx[z]!, sim.zy[z]!)) return;
    if (n++ < DUE.shown) show(sim, 'scythe', own(tier, 3), REAPER.due, { x: sim.zx[z]!, y: sim.zy[z]!, a: a + Math.PI, n: Math.min(255, d / 2), player: p.id });
    sim.hurtZombie(z, left + 1, -Math.cos(a), -Math.sin(a), p.id, false, false, SOURCE.scythe);
  });
  if (n) show(sim, 'scythe', own(tier, 3), REAPER.bell, { x: p.x, y: p.y, n, player: p.id });
}
/** Spectral hook straight ahead: hurts and pulls distant enemies into scythe range */
function grapple(s: Strike): void {
  const { sim, p, tier } = s;
  if (sim.replica) return;
  const cx = Math.cos(p.face), cy = Math.sin(p.face), dmg = meleeDamage(sim, p, 'scythe', tier) * HOOK.damage;
  let n = 0, farthest = HOOK.reach * 0.65;
  sim.forNear(p.x + cx * (HOOK.reach * 0.5), p.y + cy * (HOOK.reach * 0.5), HOOK.reach * 0.5 + HOOK.half, (z) => {
    if (n >= HOOK.most || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0) return;
    const dx = sim.zx[z]! - p.x, dy = sim.zy[z]! - p.y, on = dx * cx + dy * cy, offLine = Math.abs(dx * cy - dy * cx);
    if (on < 45 || on > HOOK.reach || offLine > HOOK.half + radiusOf(sim, z) * 0.6 || sim.map.walled(p.x, p.y, sim.zx[z]!, sim.zy[z]!)) return;
    n++; farthest = Math.max(farthest, on);
    const d = Math.hypot(dx, dy) || 1;
    sim.hurtZombie(z, dmg, (-dx / d) * HOOK.pull, (-dy / d) * HOOK.pull, p.id, false, false, SOURCE.scythe);
  });
  for (const o of sim.players) {
    if (!o.alive || !foes(o, p)) continue;
    const dx = o.x - p.x, dy = o.y - p.y, on = dx * cx + dy * cy, offLine = Math.abs(dx * cy - dy * cx);
    if (on < 45 || on > HOOK.reach || offLine > HOOK.half + PLAYER_RADIUS || sim.map.walled(p.x, p.y, o.x, o.y)) continue;
    farthest = Math.max(farthest, on);
    sim.strike(o, p.id, dmg, p.x, p.y, { source: SOURCE.scythe, knock: -HOOK.pull });
  }
  show(sim, 'scythe', own(tier, 3), REAPER.hook, { x: p.x, y: p.y, a: p.face, n: Math.min(255, Math.round(farthest / 2)), player: p.id });
}
function collectSoul(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  if (by !== p.id || sim.arena || underWay(p.beat[slot])) return;
  const gain = usual(sim, z);
  if (!gain) return;
  p.beat[slot] = setMoon(p.beat[slot], Math.min(LAST.souls, dueSouls(p.beat[slot]) + gain));
}
function moonAttack(s: Strike): void {
  const { p, slot } = s;
  if (underWay(p.beat[slot])) return;
  if (s.sim.arena) {
    const next = (soulBits(p.beat[slot]) + 1) % LAST.duelEvery;
    p.beat[slot] = setMoon(p.beat[slot], next);
    if (!next) s.mode |= THROWN;
    return;
  }
  if (dueSouls(p.beat[slot]) === LAST.souls) s.mode |= THROWN;
}
function moonSwung(s: Strike): void {
  const { sim, p, slot } = s;
  if (!(s.mode & THROWN)) return;
  const from = ((Math.round((p.face / (Math.PI * 2)) * LAST.parts) % LAST.parts) + LAST.parts) % LAST.parts;
  p.beat[slot] = setMoon(p.beat[slot], LAST.souls + 1, from);
  show(sim, 'scythe', s.tier, REAPER.thrown, { x: p.x, y: p.y, a: (from / LAST.parts) * Math.PI * 2, player: p.id, seen: true });
}
/** The second blade cuts one sixth of the circle after the other, over everything low */
function circle(sim: Sim, p: Player, slot: 0 | 1): void {
  const part = underWay(p.beat[slot]);
  if (!part || sim.tick % LAST.ticks) return;
  const rung = rungOf(p.weapons[slot]), from = p.beat[slot] >> SHEAF.fromShift, a = ((from + part - 1) / LAST.parts) * Math.PI * 2;
  splash(sim, { of: 'scythe', by: p.id, x: p.x, y: p.y, r: LAST.reach, dmg: meleeDamage(sim, p, 'scythe', rung) * LAST.damage, fade: 0, knock: -LAST.knock, cone: [off(a), Math.PI / LAST.parts], most: LAST.most, duel: LAST.duel });
  p.beat[slot] = part < LAST.parts ? setMoon(p.beat[slot], LAST.souls + part + 1, from) : setMoon(p.beat[slot], 0, 0);
}

// ── Wraith form ────────────────────────────────────────────────────

export const GHOST = { cold: 1, soul: 2, taken: 3, scream: 4 } as const;
/** How close counts as passed through, and seconds of the cold, at the last level until the scream */
const COLD = { near: 12, seconds: 2, long: 5 };
const COLLECT = { every: 4 };
/** Taking somebody along: how close, seconds, strength as a share of that of the raised */
export const POSSESS = { near: 34, seconds: 5, power: 0.8 };
/** daze: opponents, who do not run away */
export const SCREAM = { r: 260, seconds: 2, daze: 0.4 };

/** The living it walks through. collects: whether it takes souls from them */
function haunt(sim: Sim, p: Player, collects: boolean): void {
  if (sim.replica || !ghost(p)) return;
  const { tier } = p.abilities[0], seconds = tier > 4 ? COLD.long : COLD.seconds;
  sim.forNear(p.x, p.y, COLD.near, (z) => {
    const fresh = !(sim.zchill[z]! > 0);
    chill(sim, z, seconds);
    if (!fresh) return;
    show(sim, 'wraith', tier, GHOST.cold, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
    if (!collects || p.char !== 'necromancer') return;
    p.stock[0] = (p.stock[0] + 1) % COLLECT.every;
    if (p.stock[0]) return;
    p.souls = Math.min(SOULS.max, p.souls + shareOf(sim.omen, sim.ztype[z]!));
    show(sim, 'wraith', tier, GHOST.soul, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
  });
}
function possess(sim: Sim, p: Player, tier: number): void {
  let best = 1e9, z = -1;
  sim.forNear(p.x, p.y, POSSESS.near, (i, d) => { if (d < best && !isBoss(sim.ztype[i]!) && sim.ztype[i] !== Z_EGG) { best = d; z = i; } });
  if (z < 0) return;
  const type = sim.ztype[z]!, x = sim.zx[z]!, y = sim.zy[z]!, raise = p.abilities[1].id === 'raise' ? p.abilities[1].tier : 1;
  sim.hurtZombie(z, sim.zhp[z]! + 1, 1, 0, p.id, false, false, SOURCE.wraith);
  // It walks on, so there is nobody left to raise
  sim.corpses = sim.corpses.filter((c) => c.age > 0 || c.x !== x || c.y !== y);
  // A bloater does not burst before its time is up
  sim.fuses = sim.fuses.filter((f) => f.x !== x || f.y !== y);
  const u = addUnit(sim, p, RISEN[type]!, x, y, abilityPower(tier) * POSSESS.power * shareOf(sim.omen, type));
  if (!u) return;
  u.life = POSSESS.seconds;
  // It has only this one life
  u.state = SPENT | raise;
  show(sim, 'wraith', tier, GHOST.taken, { x, y, player: p.id });
}
function scream(sim: Sim, p: Player, tier: number): void {
  show(sim, 'wraith', tier, GHOST.scream, { x: p.x, y: p.y, player: p.id });
  sim.forNear(p.x, p.y, SCREAM.r, (z) => { if (sim.zchill[z]! > 0) scare(sim, z, SCREAM.seconds); });
  for (const o of sim.players) if (o.alive && foes(o, p) && Math.hypot(o.x - p.x, o.y - p.y) < SCREAM.r) stop(o, SCREAM.daze);
}
function scared(sim: Sim, p: Player, _slot: 0 | 1, z: number): void {
  if (!(sim.zfear[z]! > 0) || p.char !== 'necromancer') return;
  p.souls = Math.min(SOULS.max, p.souls + shareOf(sim.omen, sim.ztype[z]!));
  show(sim, 'wraith', p.abilities[0].tier, GHOST.soul, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
}

// ── Bat form ───────────────────────────────────────────────────────

export const BAT = { bite: 1, roost: 2 } as const;
/** Bites of the swarm: how wide it is, damage at level III */
const SWARM = { r: 40, damage: 5 };
/** The two others fly so far beside it, after so many seconds. look: off the way by this much is a side */
export const SCATTER = { beside: 92, seconds: 0.25, look: 0.5 };
/** Bats that stay: how many, how long, ticks between two bites of the same one, damage, how far, kills for one more, most of them */
export const ROOST = { bats: 2, seconds: 6, ticks: 96, damage: 4, reach: 120, kills: 10, most: 6 };
/** p.stock of the bats: those of the roost in the lowest three bits, above them the kills towards the next one */
const COURT = { bats: 7, shift: 3 };
export const roosting = (p: Player): number => (p.abilities[0].id === 'bats' ? p.stock[0] & COURT.bats : 0);

/** How far beside the player the two other swarms are, 0 without them */
export const apart = (p: Player): number =>
  p.abilities[0].id === 'bats' && p.abilities[0].tier > 2 && p.form > 0 ? SCATTER.beside * Math.min(1, Math.max(0, batSeconds(p.abilities[0].tier) - p.form) / SCATTER.seconds) : 0;
/** Where the vampire appears when the key is pressed: at the swarm on the side they look to. Part of the prediction. */
export function chosen(p: Player): { x: number; y: number } {
  const turn = off(p.face - p.dashA), side = Math.abs(turn) < SCATTER.look || Math.abs(turn) > Math.PI - SCATTER.look ? 0 : Math.sign(turn), d = apart(p) * side;
  return { x: p.x - Math.sin(p.dashA) * d, y: p.y + Math.cos(p.dashA) * d };
}
/** Whoever the swarm has just reached is bitten once */
function nibble(sim: Sim, p: Player, tier: number, swarms: readonly number[]): void {
  const dmg = sim.damageOf(p, SWARM.damage * abilityPower(tier), 'other'), beside = apart(p), sx = -Math.sin(p.dashA), sy = Math.cos(p.dashA);
  for (const k of beside ? swarms : [0]) {
    const x = p.x + sx * k * beside, y = p.y + sy * k * beside, bx = p.px + sx * k * beside, by = p.py + sy * k * beside;
    sim.forNear(x, y, SWARM.r, (z) => {
      if (Math.hypot(sim.zx[z]! - bx, sim.zy[z]! - by) <= SWARM.r + radiusOf(sim, z)) return;
      show(sim, 'bats', tier, BAT.bite, { x: sim.zx[z]!, y: sim.zy[z]!, a: p.dashA, player: p.id });
      sim.hurtZombie(z, dmg, Math.cos(p.dashA) * 20, Math.sin(p.dashA) * 20, p.id, false, false, SOURCE.bats);
    });
    for (const o of sim.players) if (o.alive && foes(o, p) && Math.hypot(o.x - x, o.y - y) <= SWARM.r + PLAYER_RADIUS && Math.hypot(o.x - bx, o.y - by) > SWARM.r + PLAYER_RADIUS) sim.strike(o, p.id, dmg, p.x, p.y, { source: SOURCE.bats, knock: 20 });
  }
}
function settle(_sim: Sim, p: Player, tier: number): void {
  p.stock[0] = (p.stock[0] & ~COURT.bats) | Math.max(ROOST.bats, roosting(p));
  p.after[0] = tier > 4 ? 0 : ROOST.seconds;
}
function flutter(sim: Sim, p: Player): void {
  const n = roosting(p), { tier } = p.abilities[0];
  if (!n) return;
  if (tier < 5 && (p.after[0] = Math.max(0, p.after[0] - TICK)) === 0) { p.stock[0] = 0; return; }
  if (sim.replica || sim.tick % Math.round(ROOST.ticks / n)) return;
  const at = closest(sim, p, p.x, p.y, ROOST.reach);
  if (!at) return;
  show(sim, 'bats', tier, BAT.roost, { x: at.x, y: at.y, a: Math.atan2(at.y - p.y, at.x - p.x), n: Math.hypot(at.x - p.x, at.y - p.y) / 2, player: p.id });
  bite(sim, p, at, sim.damageOf(p, ROOST.damage * abilityPower(tier), 'other'), 'bats', p.x, p.y, 15);
}
/** Every tenth own kill calls one more, once there is a court */
function call(sim: Sim, p: Player, _slot: 0 | 1, z: number, by: number): void {
  const n = roosting(p);
  if (by !== p.id || !n || n >= ROOST.most || sim.arena) return;
  const kills = (p.stock[0] >> COURT.shift) + usual(sim, z);
  p.stock[0] = kills < ROOST.kills ? n | (kills << COURT.shift) : n + 1;
}

// ── Blood Nova ─────────────────────────────────────────────────────

export const BLOOD = { clot: 1, burst: 2, beat: 3, thread: 4, moon: 5, lance: 6 } as const;
/** Share of the damage of the nova itself, level by level: what comes later takes something off it */
export const NOVAS = { first: [1, 1, 1, 0.58, 0.5] };
/** One clot for so much health that was too much, as a share of all of it */
export const CLOTS = { share: 0.06, most: 2, duel: 1 };
export const TIDE = { speed: 1.25 };
/** Seconds until the second heart beats, share of the damage */
export const HEARTS = { wait: 0.7, damage: 0.4 };
/** Seconds, how far away somebody may die, ticks between two lances, their damage at level III and reach */
export const MOON = { seconds: 6, r: 620, ticks: 6, damage: 1.5, reach: 280, duel: 2 };
/** p.stock of the nova: clots in the lowest two bits, whether its owner stands in the pool, and the blood that waits to strike */
const VEIN = { clots: 3, tide: 4, shift: 3, most: 31, seen: 4 };
const novaOf = (p: Player) => (p.abilities[1].id === 'bloodnova' ? p.stock[1] : 0);
export const clots = (p: Player): number => novaOf(p) & VEIN.clots;
export const inTide = (p: Player): boolean => !!(novaOf(p) & VEIN.tide);
/** Seconds left of the moon */
export const moon = (p: Player): number => (p.abilities[1].id === 'bloodnova' && p.abilities[1].tier > 4 ? p.after[1] : 0);
const lasts = (sim: Sim, tier: number) => (tier < 5 ? HEARTS.wait : sim.arena ? MOON.duel : MOON.seconds);

function clot(sim: Sim, p: Player, tier: number, rest: number): void {
  const n = Math.min(sim.arena ? CLOTS.duel : CLOTS.most, Math.floor(rest / (CLOTS.share * p.stats.maxHp)));
  if (n <= clots(p)) return;
  p.stock[1] = (p.stock[1] & ~VEIN.clots) | n;
  show(sim, 'bloodnova', tier, BLOOD.clot, { x: p.x, y: p.y, n, player: p.id });
}
/** Friends first, the rest dries */
function transfuse(sim: Sim, p: Player, tier: number, rest: number, radius: number): void {
  const friends = sim.players.filter((o) => o !== p && o.alive && o.team === p.team && o.hp < o.stats.maxHp && Math.hypot(o.x - p.x, o.y - p.y) <= radius);
  let left = rest;
  for (const [n, o] of friends.entries()) {
    const gain = Math.min(o.stats.maxHp - o.hp, left / (friends.length - n));
    left -= gain;
    heal(o, gain);
    show(sim, 'bloodnova', tier, BLOOD.thread, { x: o.x, y: o.y, a: Math.atan2(p.y - o.y, p.x - o.x), n: Math.hypot(p.x - o.x, p.y - o.y) / 2, player: o.id });
  }
  clot(sim, p, tier, left);
}
function ward(sim: Sim, p: Player): boolean {
  if (!clots(p)) return false;
  p.stock[1]--;
  show(sim, 'bloodnova', p.abilities[1].tier, BLOOD.burst, { x: p.x, y: p.y, n: clots(p), player: p.id });
  return true;
}
function flood(sim: Sim, p: Player): void {
  if (sim.replica) return;
  sim.zones = sim.zones.filter((z) => z.kind !== 'redtide' || z.owner !== p.id);
  addZone(sim, p, 'redtide', p.x, p.y, 1);
}
function wade(sim: Sim, p: Player): void {
  if (sim.replica) return;
  const inside = sim.zones.some((z) => z.kind === 'redtide' && z.owner === p.id && Math.hypot(z.x - p.x, z.y - p.y) < z.r);
  p.stock[1] = (p.stock[1] & ~VEIN.tide) | (inside ? VEIN.tide : 0);
}
function hearts(sim: Sim, p: Player, tier: number): void {
  flood(sim, p);
  p.after[1] = lasts(sim, tier);
  if (tier > 4) show(sim, 'bloodnova', tier, BLOOD.moon, { x: p.x, y: p.y, player: p.id });
}
/** What goes on after it: the pool, the second heart, the moon */
function pulse(sim: Sim, p: Player): void {
  wade(sim, p);
  const { tier } = p.abilities[1], before = p.after[1];
  if (before <= 0) return;
  p.after[1] = before < TICK * 1.5 ? 0 : before - TICK;
  if (sim.replica) return;
  if (!p.after[1]) p.stock[1] &= VEIN.clots | VEIN.tide;
  const second = lasts(sim, tier) - HEARTS.wait + TICK / 2;
  if (before > second && p.after[1] <= second) {
    show(sim, 'bloodnova', tier, BLOOD.beat, { x: p.x, y: p.y, player: p.id });
    suck(sim, p, tier, abilityPower(tier) * HEARTS.damage);
  }
  const blood = p.stock[1] >> VEIN.shift;
  if (!blood || sim.tick % MOON.ticks) return;
  const at = closest(sim, p, p.x, p.y, MOON.reach);
  if (at) {
    p.stock[1] -= 1 << VEIN.shift;
    show(sim, 'bloodnova', tier, BLOOD.lance, { x: p.x, y: p.y, a: Math.atan2(at.y - p.y, at.x - p.x), n: Math.hypot(at.x - p.x, at.y - p.y) / 2, player: p.id });
    bite(sim, p, at, sim.damageOf(p, MOON.damage * abilityPower(tier), 'other'), 'bloodnova', p.x, p.y, 10);
  }
}
function called(sim: Sim, p: Player, _slot: 0 | 1, z: number): void {
  if (moon(p) <= 0 || Math.hypot(sim.zx[z]! - p.x, sim.zy[z]! - p.y) > MOON.r || p.stock[1] >> VEIN.shift >= VEIN.most) return;
  const blood = Math.min(usual(sim, z), VEIN.most - (p.stock[1] >> VEIN.shift));
  if (!blood) return;
  p.stock[1] += blood << VEIN.shift;
  // In a crowd a few streams of blood say enough
  if (p.stock[1] >> VEIN.shift <= VEIN.seen) sim.events.push({ t: 'leech', player: p.id, x: sim.zx[z]!, y: sim.zy[z]! });
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  raise: {
    levels: [
      {},
      { bears: (sim, u) => 1 - BEARERS.each * Math.min(BEARERS.most, shoulders(sim.units, u).length) },
      { hunts: habits, ends: pool },
      { rises: getUp },
      { recast: merge, hunts: (sim, u, at, dist) => (u.kind === 'hydra' ? heads(sim, u) : habits(sim, u, at, dist)) },
    ],
  },
  wraith: { levels: [{}, { carried: (sim, p) => haunt(sim, p, false) }, { carried: (sim, p) => haunt(sim, p, true) }, { over: possess }, { over(sim, p, tier) { possess(sim, p, tier); scream(sim, p, tier); }, reaped: scared }] },
  bats: { levels: [{}, { passes: (sim, p, tier) => nibble(sim, p, tier, [0]) }, { passes: (sim, p, tier) => nibble(sim, p, tier, [-1, 0, 1]) }, { over: settle, carried: flutter }, { reaped: call }] },
  bloodnova: {
    levels: [
      {},
      { spills: clot, wards: ward },
      { used: flood, carried: wade },
      { used: hearts, carried: pulse, spills: transfuse },
      { reaped: called },
    ],
  },
};

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  wand: {
    levels: [
      { attack: count },
      {
        purpose: 'reach', preview: { who: 'big', far: 320 }, facts: { far: FAR.more },
        stats: { range: 460 }, power: 1.2, fly: ripen,
        or: {
          purpose: 'safe', preview: { after: 2 }, facts: { often: FRIGHT.every, flees: FRIGHT.seconds, bosses: 'none' }, duel: { flees: null, hit: FRIGHT.duel },
          power: 1.2, attack: every(FRIGHT.every, DREAD), hit: frighten,
          shape(s) { if (s.mode & DREAD && s.sim.arena) { s.boost *= FRIGHT.duel; s.def.knock *= FRIGHT.knock; } },
        },
      },
      {
        purpose: 'one', facts: { often: 1, grows: CURSE.each, most: CURSE.each * CURSE.most, lasts: CURSE.seconds }, duel: { hit: CURSE.duel, grows: null, most: null, lasts: null },
        power: [1.18, 1.38], wounds: curse, shape(s) { if (s.sim.arena) s.boost *= CURSE.duel; },
        or: { purpose: 'many', facts: { often: 1, extra: [SPLIT.angles.length, SPLIT.share], reach: SPLIT.range }, power: [1.18, 1.32], stops: fork },
      },
      { purpose: 'many', preview: { seconds: 3.4 }, facts: { often: SCORE, extra: [NOTES.most, NOTES.damage], reach: NOTES.range }, power: [1.14, 1.24, 1.3, 1.42], attack: strikeUp, ends: writeDown, carried: play },
    ],
    replay(sim, e) {
      const by = Math.max(0, e.player);
      if (e.kind >= WAND.note) note(sim, by, e.x, e.y, e.a, e.tier, 0);
    },
  },
  skullstaff: {
    levels: [
      {},
      {
        purpose: 'one', preview: { who: 'big' },
        facts: { often: 1, extra: [1, CHATTER.damage] },
        power: 1.15, hit: gnaw, fly: chatter, ends: lastBite,
        or: {
          purpose: 'reach', preview: { who: 'row', far: 165, sturdy: 2 },
          facts: { range: 1 },
          stats: { range: HOUND_AT.range, seek: HOUND_AT.seek }, power: 1.48,
          attack(s) { s.mode |= HOUND; },
          hit(sim, b, z) {
            if (sim.bmode[b]! & HOUND && leads(sim, b)) show(sim, 'skullstaff', own(sim.blevel[b]!, 2), SKULL.hound, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
            return false;
          },
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 100 },
        facts: { often: 'kill', extra: [COMPANY.most, COMPANY.damage], reach: COMPANY.range },
        duel: { often: null, extra: null, reach: null, hit: COMPANY.duel },
        power: [1.16, 1.5], hit: join,
        shape(s) { if (s.sim.arena) s.boost *= COMPANY.duel; },
        or: {
          purpose: 'safe', preview: { who: 'crowd', far: 100 },
          facts: { often: 1, radius: ZONES.grave.radius, slow: ZONES.grave.slow, lasts: ZONES.grave.life },
          duel: { hit: GRAVES.duel },
          power: [1.22, 1.52],
          attack(s) { s.mode |= GRAVE_SHOT; },
          shape(s) { if (s.sim.arena) s.boost *= GRAVES.duel; },
          hit(sim, b, z) { layGrave(sim, b, sim.zx[z]!, sim.zy[z]!); return false; },
          meets(sim, b, o) { layGrave(sim, b, o.x, o.y); },
          ends(sim, b) { layGrave(sim, b, sim.bx[b]!, sim.by[b]!); },
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', after: 2, seconds: 3.2 },
        facts: { targets: LICH.most, extra: [1, LICH.sent], reach: LICH.reach },
        power: [1.18, 1.54, 1.36, 1.72], attack: sendAll, ends: comeHome, carried: keepWatch,
      },
    ],
    replay(sim, e) {
      const by = Math.max(0, e.player);
      if (e.kind === SKULL.join) follow(sim, by, e.x, e.y, e.a, e.tier, 0);
      if (e.kind === SKULL.send) sent(sim, by, e.x, e.y, e.a, e.n, e.tier, 0);
    },
  },
  soulstorm: {
    levels: [
      {},
      {
        purpose: 'safe', preview: { who: 'around', seconds: 3.2 },
        facts: { often: 'miss', targets: UNDERTOW.most, extra: [1, UNDERTOW.damage], reach: UNDERTOW.range },
        power: 1.26, ends: drift, carried: guard,
        or: {
          purpose: 'reach', preview: { who: 'row', far: 165, sturdy: 2 },
          facts: { spread: 1, range: 1 },
          stats: { range: STREAM.range, spread: STREAM.spread }, power: 1.08,
          attack(s) { s.mode |= WISP; },
          hit(sim, b, z) {
            if (sim.bmode[b]! & WISP && !(sim.bmode[b]! & (EYE | STRAY))) show(sim, 'soulstorm', own(sim.blevel[b]!, 2), STORM.wisp, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
            return false;
          },
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 110, sturdy: 3 },
        facts: { same: LAMENT.souls, extra: [1, LAMENT.damage], radius: LAMENT.r, stun: LAMENT.stun, bosses: LAMENT.stun * SHAKEN.boss },
        duel: { same: null, extra: null, radius: null, stun: null, hit: LAMENT.duel },
        power: [1.58, 1.48], hit: lament,
        shape(s) { if (s.sim.arena) s.boost *= LAMENT.duel; },
        or: {
          purpose: 'one', preview: { who: 'big', far: 130 },
          facts: { shots: 1, hit: FUSE.damage, push: FUSE.knock },
          stats: { pellets: 1, spread: 0 }, power: [1.88, 1.86],
          attack(s) { s.mode |= FUSED; },
          shape(s) { if (s.mode & FUSED) { s.boost *= FUSE.damage; s.def.knock *= FUSE.knock; } },
          hit(sim, b, z) {
            if (sim.bmode[b]! & FUSED && !(sim.bmode[b]! & (EYE | STRAY))) show(sim, 'soulstorm', own(sim.blevel[b]!, 3), STORM.slam, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
            return false;
          },
          meets(sim, b, o) {
            if (sim.bmode[b]! & FUSED && !(sim.bmode[b]! & (EYE | STRAY))) show(sim, 'soulstorm', own(sim.blevel[b]!, 3), STORM.slam, { x: o.x, y: o.y, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
          },
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', after: 3, seconds: 3.2 },
        facts: { often: EYE_OF.shots, extra: [1, EYE_OF.damage], radius: EYE_OF.r, lasts: EYE_OF.seconds },
        power: [1.62, 1.52, 1.96, 1.9], attack: inARow, fly: whirl,
        carried(_sim, p, slot) { if (p.weaponCd[slot] < -EYE_OF.rest) p.beat[slot] = waiting(p.beat[slot]); },
      },
    ],
    replay(sim, e: FormEvent) {
      const by = Math.max(0, e.player);
      if (e.kind === STORM.loose) stray(sim, by, e.x, e.y, e.a, e.tier, 0);
      if (e.kind === STORM.eye) open(sim, by, e.x, e.y, e.a, 0, e.tier);
    },
  },
  claws: {
    levels: [
      {},
      {
        purpose: 'one', preview: { who: 'big', far: 54 },
        facts: { often: 1, extra: [WOUNDS.most, WOUNDS.damage], lasts: WOUNDS.seconds },
        duel: { often: null, extra: null, lasts: null, hit: WOUNDS.duel },
        power: 1.04, cut: openUp, carried: bleed,
        attack(s) { s.mode |= BLEEDING; },
        shape(s) { if (s.sim.arena) s.boost *= WOUNDS.duel; },
        or: {
          purpose: 'move', preview: { who: 'crowd', far: 54, ahead: true },
          facts: { often: 1, walk: PROWLER.speed },
          power: 1.55,
          stride: (p) => (p.using > 0 ? PROWLER.speed : 1),
          attack(s) { s.mode |= PROWL; },
        },
      },
      {
        purpose: 'moment', preview: { who: 'crowd', far: 54 },
        facts: { often: 'kill', strikes: FEAST.swings },
        duel: { often: FEAST.duelEvery, strikes: null },
        power: [1.2, 1.66], reaped: feast, swung: swallow, attack: feastAttack,
        shape(s) { if (s.mode & FED) s.def.sure = true; },
        or: {
          purpose: 'many', preview: { who: 'around', far: 48 },
          facts: { arc: SHREDDER.arc },
          stats: { arc: SHREDDER.arc }, power: [1.28, 1.9],
          attack(s) { s.mode |= SHRED; },
        },
      },
      {
        purpose: 'reach', preview: { who: 'row', far: 54 },
        facts: { often: 'hit', extra: [1, ELDER.damage], reach: ELDER.reach, targets: ELDER.most },
        duel: { extra: [1, ELDER.damage * ELDER.duel], targets: null },
        power: [1.24, 1.7, 1.32, 1.94],
        swung(s, hits) {
          // A fast hand does not wait for the last one
          if (s.p.beat[s.slot] >> CLAW.shift) thirdClaw(s.sim, s.p, s.slot);
          if (hits) s.p.beat[s.slot] |= ELDER.ticks << CLAW.shift;
        },
        carried(sim, p, slot) {
          const wait = p.beat[slot] >> CLAW.shift;
          if (wait > 1) p.beat[slot] -= 1 << CLAW.shift;
          if (wait === 1) thirdClaw(sim, p, slot);
        },
      },
    ],
  },
  scythe: {
    levels: [
      {},
      {
        purpose: 'many', preview: { who: 'crowd', far: 60, sturdy: 2 },
        facts: { often: 'hit', grows: HARVEST.each, most: HARVEST.each * HARVEST.most },
        power: 1.2, attack: gather, swung: bind,
        or: {
          purpose: 'safe', preview: { who: 'around', far: 54, sturdy: 2 },
          facts: { push: 1 },
          stats: { pull: 0, knock: SCARECROW.knock }, power: 1.42,
          attack(s) { s.mode |= WARD; },
        },
      },
      {
        purpose: 'one', preview: { who: 'crowd', far: 60, sturdy: 2 },
        facts: { often: 'hit', below: DUE.share, bosses: 'none' },
        duel: { often: null, below: null, hit: DUE.duel },
        power: [1.5, 1.84],
        shape(s) { if (s.sim.arena) s.boost *= DUE.duel; },
        swung: reap,
        or: {
          purpose: 'reach', preview: { who: 'row', far: 130 },
          facts: { often: 1, extra: [1, HOOK.damage], reach: HOOK.reach, targets: HOOK.most },
          duel: { targets: null },
          power: [1.26, 1.44],
          attack(s) { s.mode |= HOOKED; },
          swung: grapple,
        },
      },
      {
        purpose: 'many', preview: { who: 'crowd', far: 52, seconds: 3.4 },
        facts: { kills: LAST.souls, extra: [1, LAST.damage], reach: LAST.reach, targets: LAST.most },
        duel: { kills: null, often: LAST.duelEvery, extra: [1, LAST.damage * LAST.duel], targets: null },
        power: [1.68, 1.88, 1.36, 1.44],
        reaped: collectSoul, attack: moonAttack, swung: moonSwung, carried: circle,
      },
    ],
  },
};
