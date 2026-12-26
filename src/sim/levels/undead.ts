/**
 * Raise Dead: Pallbearers, Old Habits, Again, King of Graves. Wand: Whisper, Hex, Bone Conductor. Skull Staff: Chatterer,
 * Company, Lich Lord. Soul Storm: Undertow, Lament, Eye of the Storm. See docs/levels.md.
 */
import { UNITS, abilitySlot, raiseSeconds, shareOf, unit, weaponAt, levelPower, zombieHpScale, ghost, type AbilityId, type WeaponId } from '../content';
import { rising } from '../corpses';
import { foes } from '../duel';
import { KIT_ENDS } from '../kits';
import { SOURCE } from '../tally';
import { TICK, abilityWait, visible, type FormEvent, type Player, type Sim } from '../sim';
import { addUnit, addZone, type Unit } from '../units';
import { unitLevel } from '.';
import { mark, radiusOf, shoot, show, splash, unmark } from './toolbox';
import type { AbilityLevels, Prey, Strike, WeaponLevels } from './types';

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
const slotOf = (p: Player, id: WeaponId, tier: number): number => p.weapons.findIndex((w) => w.id === id && w.tier >= tier);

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
const own = (sim: Sim, u: Unit, share = 1) => sim.damageOf(sim.players[u.owner]!, unit(u.kind).damage! * share * u.power * zombieHpScale(sim.wave), 'other');
/** The others of the same player that stand close, for the rules and for the picture */
export const shoulders = (units: readonly Unit[], u: Unit): Unit[] =>
  units.filter((o) => o !== u && o.owner === u.owner && isRaised(o) && !climbing(o) && Math.abs(o.x - u.x) < BEARERS.near && Math.hypot(o.x - u.x, o.y - u.y) < BEARERS.near);

/** One step straight ahead, faster than on foot */
function rush(sim: Sim, u: Unit, speed: number): void {
  sim.map.collide(u.x + Math.cos(u.face) * speed * TICK, u.y + Math.sin(u.face) * speed * TICK, unit(u.kind).radius);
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
    bite(sim, sim.players[u.owner]!, at, own(sim, u, LEAP.damage), 'raise', u.x, u.y, 120);
    u.aim = -LEAP.rest;
    return true;
  }
  if (u.kind !== 'risenBrute') return false;
  if (left <= 0) return rushes(sim, u, at, dist, CHARGE, RAISED.charge);
  u.aim = left - 1 || -CHARGE.rest;
  rush(sim, u, CHARGE.speed);
  if (left % CHARGE.every === 0) splash(sim, { of: 'raise', by: u.owner, x: u.x + Math.cos(u.face) * 20, y: u.y + Math.sin(u.face) * 20, r: CHARGE.r, dmg: own(sim, u, CHARGE.damage), fade: 0, knock: CHARGE.knock, most: CHARGE.most });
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
  for (let n = 0; n < bites; n++) { const at = all[n % all.length]!; if (at.i >= 0 || n < all.length) bite(sim, p, at, own(sim, u), 'raise', u.x, u.y, 60); }
  const [first] = all;
  show(sim, 'raise', 5, RAISED.heads, { x: u.x, y: u.y, a: Math.atan2(first!.y - u.y, first!.x - u.x), n: bites, player: u.owner });
  return false;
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
};

// ── Wand ───────────────────────────────────────────────────────────

/** Strike.mode: an ordinary bolt, the one with the hex, and a note that was played */
export const HEXED = 1, NOTE = 2;
/** note: the first of five kinds, each a tone higher */
export const WAND = { whisper: 1, hex: 2, echo: 3, note: 10 } as const;

/** Who has just fallen can be heard for so many seconds. r: how close the bolt has to pass, each: what it gets on top, most: so many times */
const WHISPER = { seconds: 3, r: 30, each: 0.3, most: 3 };
/** Every so many bolts, how many deaths it echoes, how close they have to be, seconds until it is gone, share of the damage of a bolt. bolt: factor on the one that brings it */
const HEX = { every: 6, deaths: 3, r: 170, seconds: 8, damage: 1.2, bolt: 1.7 };
/** Notes that can wait, how far each one finds somebody, seconds between two, share of the damage of a bolt */
export const NOTES = { most: 5, range: 420, apart: 0.08, damage: 0.28, speed: 640 };

/** A bolt that comes past one of the own dead, or past a place where somebody has just fallen, takes strength along */
function listen(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b] === NOTE || sim.bcount[b]! >= WHISPER.most) return;
  const by = sim.bowner[b]!, x = sim.bx[b]!, y = sim.by[b]!, px = x - sim.bvx[b]! * TICK, py = y - sim.bvy[b]! * TICK, first = sim.bmax[b]! - sim.blife[b]! < TICK * 1.5;
  const passes = (at: { x: number; y: number }) => Math.abs(at.x - x) < WHISPER.r && Math.hypot(at.x - x, at.y - y) < WHISPER.r && (first || Math.hypot(at.x - px, at.y - py) >= WHISPER.r);
  if (!sim.units.some((u) => u.owner === by && isRaised(u) && passes(u)) && !sim.corpses.some((c) => c.age < WHISPER.seconds && passes(c))) return;
  const n = sim.bcount[b]!++;
  sim.bdmg[b]! *= (1 + WHISPER.each * (n + 1)) / (1 + WHISPER.each * n);
  show(sim, 'wand', sim.blevel[b]!, WAND.whisper, { x, y, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), n: n + 1, player: by });
}
function count(s: Strike): void {
  const { beat } = s.p;
  beat[s.slot] = (beat[s.slot] + 1) % HEX.every;
  if (!beat[s.slot]) s.mode = HEXED;
}
function curse(sim: Sim, b: number, z: number, dead: boolean): boolean {
  if (dead || sim.bmode[b] !== HEXED) return false;
  const by = sim.bowner[b]!;
  mark(sim, z, by, 'wand', HEX.seconds);
  // Everybody sees by the marks how many are left
  sim.zmark[z] = HEX.deaths;
  show(sim, 'wand', sim.blevel[b]!, WAND.hex, { x: sim.zx[z]!, y: sim.zy[z]!, player: by });
  return false;
}
/** Somebody dies: whoever is hexed close by feels it */
function echo(sim: Sim, p: Player, slot: 0 | 1, dead: number): void {
  const x = sim.zx[dead]!, y = sim.zy[dead]!, { tier } = p.weapons[slot];
  let cursed = -1;
  sim.forNear(x, y, HEX.r, (z) => { if (z !== dead && sim.zhp[z]! > 0 && sim.zmark[z]! > 0 && sim.zmarkby[z] === p.id && sim.zmarkof[z] === SOURCE.wand) cursed = z; });
  if (cursed < 0) return;
  const tx = sim.zx[cursed]!, ty = sim.zy[cursed]!, n = --sim.zmark[cursed]!;
  if (!n) unmark(sim, cursed);
  show(sim, 'wand', tier, WAND.echo, { x: tx, y: ty, a: Math.atan2(y - ty, x - tx), n: Math.hypot(x - tx, y - ty), player: p.id });
  sim.hurtZombie(cursed, shotDamage(sim, p, 'wand', tier) * HEX.damage * shareOf(sim.omen, sim.ztype[dead]!), 1, 0, p.id, false, false, SOURCE.wand);
}
const notesOf = (sim: Sim, p: Player) => sim.zones.filter((z) => z.kind === 'note' && z.owner === p.id);
/** The power of a note that is about to be played is below 0 */
const waits = (z: { power: number }) => z.power > 0;
function writeDown(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]) return;
  const p = sim.players[sim.bowner[b]!]!, notes = notesOf(sim, p).filter(waits);
  if (notes.length >= NOTES.most) sim.zones.splice(sim.zones.indexOf(notes[0]!), 1);
  addZone(sim, p, 'note', sim.bx[b]!, sim.by[b]!, 1);
}
/** The sixth bolt plays all that is written: one after the other, so that it becomes a tune */
function strikeUp(s: Strike): void {
  count(s);
  if (s.sim.replica || s.mode !== HEXED) return;
  notesOf(s.sim, s.p).filter(waits).forEach((z, n) => { z.power = -n - 1; z.life = NOTES.apart * n + TICK; });
}
function play(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica) return;
  const { tier } = p.weapons[slot];
  for (const z of sim.zones) {
    if (z.kind !== 'note' || z.owner !== p.id || waits(z) || z.life <= 0 || z.life > TICK * 1.5) continue;
    z.life = 0;
    const at = closest(sim, p, z.x, z.y, NOTES.range), a = at ? Math.atan2(at.y - z.y, at.x - z.x) : p.face, k = Math.min(NOTES.most, -z.power) - 1;
    note(sim, p.id, z.x, z.y, a, tier, shotDamage(sim, p, 'wand', tier) * NOTES.damage);
    show(sim, 'wand', tier, WAND.note + k, { x: z.x, y: z.y, a, n: k, player: p.id });
  }
}
const note = (sim: Sim, by: number, x: number, y: number, a: number, tier: number, dmg: number) => shoot(sim, { of: 'wand', tier, by, x, y, a, speed: NOTES.speed, range: NOTES.range + 60, dmg, knock: 40, mode: NOTE });

// ── Skull Staff ────────────────────────────────────────────────────

/** Strike.mode of its skulls: one that has joined, and one that was keeping watch. MANY: a shot that sends some along. */
export const JOINED = 1, WATCH = 2, MANY = 3;
export const SKULL = { bite: 1, join: 2, home: 3, send: 4, snap: 5 } as const;

/** The second bite: share of the damage, ticks after the first one */
const CHATTER = { damage: 0.3, ticks: 8, range: 130 };
/** Those who join: how many per shot, share of the damage, how far they fly */
const COMPANY = { most: 3, damage: 0.25, range: 240, pierce: 1 };
/** Those who keep watch: how many, how close somebody may come, ticks between two bites, share of the damage, and that of those who are sent */
export const LICH = { most: 6, reach: 85, ticks: 30, damage: 0.05, sent: 0.14, fan: 0.22 };
/** In the counter of a skull: ticks until it bites again, how many have joined it, and whether it has met an opponent */
const TEETH = 15, FRIEND = 16, MET = 128;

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
  show(sim, 'skullstaff', sim.blevel[b]!, SKULL.bite, { x: tx, y: ty, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: p.id });
  bite(sim, p, at, dmg, 'skullstaff', x, y);
}
/** Only the skull that was fired bites twice, and only that one gathers others */
const leads = (sim: Sim, b: number) => sim.bmode[b] === 0 || sim.bmode[b] === MANY;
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
  gnaw(sim, b, z, dead);
  if (!dead || !leads(sim, b) || sim.arena || (sim.bcount[b]! & ~MET) >= COMPANY.most * FRIEND) return false;
  sim.bcount[b]! += FRIEND;
  const x = sim.zx[z]!, y = sim.zy[z]!, a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), by = sim.bowner[b]!, tier = sim.blevel[b]!;
  follow(sim, by, x, y, a, tier, sim.bdmg[b]! * COMPANY.damage);
  show(sim, 'skullstaff', tier, SKULL.join, { x, y, a, player: by });
  return false;
}
/** Instead of being lost it comes back and keeps watch */
function comeHome(sim: Sim, b: number): void {
  lastBite(sim, b);
  if (sim.replica || sim.bmode[b] === WATCH) return;
  const p = sim.players[sim.bowner[b]!]!, slot = slotOf(p, 'skullstaff', 4), x = sim.bx[b]!, y = sim.by[b]!;
  if (slot < 0 || !p.alive || p.beat[slot as 0 | 1] >= LICH.most) return;
  p.beat[slot as 0 | 1]++;
  show(sim, 'skullstaff', 4, SKULL.home, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 3, player: p.id });
}
const sent = (sim: Sim, by: number, x: number, y: number, a: number, many: number, tier: number, dmg: number) => {
  for (let k = 0; k < many; k++) {
    const turn = (k - (many - 1) / 2) * LICH.fan, to = a + turn + (many % 2 && !turn ? LICH.fan / 2 : 0);
    shoot(sim, { of: 'skullstaff', tier, by, x: x + Math.cos(to) * 26, y: y + Math.sin(to) * 26, a: to, speed: 470, range: 420, dmg, knock: 40, pierce: 1, mode: WATCH });
  }
};
function sendAll(s: Strike): void {
  const { sim, p, slot, tier } = s, many = p.beat[slot];
  if (!many) return;
  p.beat[slot] = 0;
  s.mode = MANY;
  sent(sim, p.id, p.x, p.y, p.face, many, tier, shotDamage(sim, p, 'skullstaff', tier) * LICH.sent);
  show(sim, 'skullstaff', tier, SKULL.send, { x: p.x, y: p.y, a: p.face, n: many, player: p.id, seen: true });
}
function keepWatch(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot || !p.beat[slot] || sim.tick % LICH.ticks !== p.id * 5) return;
  const at = closest(sim, p, p.x, p.y, LICH.reach), { tier } = p.weapons[slot];
  if (!at) return;
  // The more there are, the harder they bite
  bite(sim, p, at, shotDamage(sim, p, 'skullstaff', tier) * LICH.damage * (0.5 + p.beat[slot] / 4), 'skullstaff', p.x, p.y, 60);
  show(sim, 'skullstaff', tier, SKULL.snap, { x: at.x, y: at.y, a: Math.atan2(at.y - p.y, at.x - p.x), player: p.id });
}

// ── Soul Storm ─────────────────────────────────────────────────────

/** Strike.mode: a shot that opens the eye. EYE: the eye itself. STRAY: a soul that has waited, or one from the eye */
export const OPENS = 1, EYE = 2, STRAY = 3;
export const STORM = { home: 1, loose: 2, scream: 3, eye: 4 } as const;
/** Two numbers in one: souls that wait, and shots in a row times 16 */
const ROW = 16;
export const waiting = (beat: number): number => beat % ROW;

/** Souls that wait: how many, how close somebody has to come, ticks between two that leave */
export const UNDERTOW = { most: 8, range: 210, ticks: 24, damage: 0.25 };
/** The scream: souls in the same body, the next one after so many more, seconds without one until it starts over */
const LAMENT = { souls: 4, again: 16, seconds: 3, r: 95, stun: 0.6, damage: 0.5 };
/** The eye: shots in a row, seconds of a pause that end the row. How it flies, ticks between two souls, how it pulls */
export const EYE_OF = { shots: 5, rest: 0.35, speed: 80, seconds: 3, ticks: 18, damage: 0.25, soul: 0.13, r: 115, pull: 18, turn: 2.4 };

function drift(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! >= EYE || sim.bulletHits[b * 4]) return;
  const p = sim.players[sim.bowner[b]!]!, slot = slotOf(p, 'soulstorm', 2) as 0 | 1, x = sim.bx[b]!, y = sim.by[b]!;
  if (slot < 0 || !p.alive || waiting(p.beat[slot]) >= UNDERTOW.most) return;
  p.beat[slot]++;
  show(sim, 'soulstorm', p.weapons[slot].tier, STORM.home, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 3, player: p.id });
}
const stray = (sim: Sim, by: number, x: number, y: number, a: number, tier: number, dmg: number) => shoot(sim, { of: 'soulstorm', tier, by, x, y, a, speed: 430, range: 300, dmg, knock: 30, mode: STRAY });
/** They leave by themselves as soon as somebody comes close */
function guard(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot || !waiting(p.beat[slot]) || sim.tick % UNDERTOW.ticks !== p.id) return;
  const at = closest(sim, p, p.x, p.y, UNDERTOW.range), { tier } = p.weapons[slot];
  if (!at) return;
  p.beat[slot]--;
  const a = Math.atan2(at.y - p.y, at.x - p.x), x = p.x + Math.cos(a) * 24, y = p.y + Math.sin(a) * 24;
  stray(sim, p.id, x, y, a, tier, shotDamage(sim, p, 'soulstorm', tier) * UNDERTOW.damage);
  show(sim, 'soulstorm', tier, STORM.loose, { x, y, a, player: p.id });
}
function lament(sim: Sim, b: number, z: number, dead: boolean): boolean {
  if (dead || sim.bmode[b] === EYE) return false;
  const by = sim.bowner[b]!, x = sim.zx[z]!, y = sim.zy[z]!;
  if (mark(sim, z, by, 'soulstorm', LAMENT.seconds) % LAMENT.again !== LAMENT.souls) return false;
  show(sim, 'soulstorm', sim.blevel[b]!, STORM.scream, { x, y, player: by });
  splash(sim, { of: 'soulstorm', by, x, y, r: LAMENT.r, dmg: sim.bdmg[b]! * LAMENT.damage, stun: LAMENT.stun });
  return false;
}
const open = (sim: Sim, by: number, x: number, y: number, a: number, dmg: number) => shoot(sim, { of: 'soulstorm', tier: 4, by, x, y, a, speed: EYE_OF.speed, range: EYE_OF.speed * EYE_OF.seconds, dmg, pierce: 99, mode: EYE });
function inARow(s: Strike): void {
  const { sim, p, slot, tier } = s, souls = waiting(p.beat[slot]), shots = (p.beat[slot] - souls) / ROW + 1, opens = shots >= EYE_OF.shots;
  p.beat[slot] = souls + (opens ? 0 : shots * ROW);
  if (!opens) return;
  s.mode = OPENS;
  const x = p.x + Math.cos(p.face) * 44, y = p.y + Math.sin(p.face) * 44;
  open(sim, p.id, x, y, p.face, shotDamage(sim, p, 'soulstorm', tier) * EYE_OF.damage);
  show(sim, 'soulstorm', tier, STORM.eye, { x, y, a: p.face, player: p.id, seen: true });
}
/** The eye pulls at everybody around and spits souls, each in another direction. They find somebody by themselves. */
function whirl(sim: Sim, b: number): void {
  if (sim.bmode[b] !== EYE) return;
  const age = sim.bcount[b]!++, x = sim.bx[b]!, y = sim.by[b]!;
  if (age % EYE_OF.ticks === 0) stray(sim, sim.bowner[b]!, x, y, off(age * EYE_OF.turn), 4, (sim.bdmg[b]! * EYE_OF.soul) / EYE_OF.damage);
  if (sim.replica || age % 6) return;
  sim.forNear(x, y, EYE_OF.r, (z, d) => {
    if (d < 20 || sim.zfly[z]! > 0) return;
    const pull = (EYE_OF.pull * 13) / radiusOf(sim, z);
    sim.zkx[z]! += ((x - sim.zx[z]!) / d) * pull; sim.zky[z]! += ((y - sim.zy[z]!) / d) * pull;
  });
}

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  wand: {
    levels: [
      {},
      { stats: { range: 400 }, power: 1.3, fly: listen },
      {
        power: 1.54, attack: count,
        shape(s) { if (s.mode === HEXED) s.boost *= HEX.bolt; },
        hit: curse, reaped: echo,
      },
      { power: 1.55, attack: strikeUp, ends: writeDown, carried: play },
    ],
    replay(sim, e) {
      const by = Math.max(0, e.player);
      if (e.kind >= WAND.note) { note(sim, by, e.x, e.y, e.a, e.tier, 0); return; }
      if (e.kind !== WAND.whisper) return;
      // Which of the bolts here it was: the closest one
      let best = 60, b = -1;
      for (let i = 0; i < sim.bn; i++) { const d = Math.hypot(sim.bx[i]! - e.x, sim.by[i]! - e.y); if (d < best && sim.bsource[i] === SOURCE.wand && sim.bowner[i] === e.player) { best = d; b = i; } }
      if (b >= 0) sim.bcount[b] = e.n;
    },
  },
  skullstaff: {
    levels: [
      {},
      { power: 1.15, hit: gnaw, fly: chatter, ends: lastBite },
      { power: 1.16, hit: join },
      { power: 1.18, attack: sendAll, ends: comeHome, carried: keepWatch },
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
      { power: 1.26, ends: drift, carried: guard },
      { power: 1.58, hit: lament },
      {
        power: 1.62, attack: inARow, fly: whirl,
        carried(sim, p, slot) { if (p.weaponCd[slot] < -EYE_OF.rest) p.beat[slot] = waiting(p.beat[slot]); guard(sim, p, slot); },
      },
    ],
    replay(sim, e: FormEvent) {
      const by = Math.max(0, e.player);
      if (e.kind === STORM.loose) stray(sim, by, e.x, e.y, e.a, e.tier, 0);
      if (e.kind === STORM.eye) open(sim, by, e.x, e.y, e.a, 0);
    },
  },
};
