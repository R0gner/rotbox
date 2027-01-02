/**
 * Shuriken, kunai, axe and fuma. See docs/levels.md.
 *
 * What they count stands in p.beat of their slot, every level with bits of its own (beatOf):
 *   shuriken IV throws since the last lines
 *   kunai    IV throws since the last dandelion
 *   axe      III throws of whoever never runs out. IV throws since the last giant
 */
import { WEAPONS, ZONES, capacity, levelPower, wayOut, weaponAt, type WeaponId, type ZoneKind } from '../content';
import { foes } from '../duel';
import { formAt, rungOf } from '../rung';
import { SOURCE, SOURCES } from '../tally';
import { TICK, angleDiff, timerOf, visible, type FormEvent, type Player, type Sim } from '../sim';
import { addZone, type Zone } from '../units';
import { nth } from './blades';
import { own } from './heavy';
import { MOST, SHAKEN } from './limits';
import { beatOf, daze, later, mark, placeOf, setBeat, sever, shoot, show, splash, unmark } from './toolbox';
import type { Due, Strike, WeaponLevels } from './types';
import { hypot } from '../hypot';

/** Kinds of the form events */
export const SHURIKEN = { back: 1, loose: 2, line: 3, saw: 4 } as const;
export const KUNAI = { pin: 1, bang: 2, refund: 3, nail: 4, seeds: 5 } as const;
export const AXE = { taken: 1, roll: 2, flop: 3 } as const;
export const FUMA = { cut: 1, caught: 2 } as const;
/** Bits of the mode of a star: one that was lying there, one that saws, and a throw that draws the lines */
export const LOOSE = 4, SAWS = 8, DRAWS = 16;
/** The throw that flies to all sides, and those of it that do not fly ahead */
export const DANDELION = 16, SEED = 32;
/** Bit of the mode of a fuma: a far bigger one */
export const WIDE = 8;
/** Bits of the mode of an axe: it rolls on, one or two are missing in the hand, and the giant */
export const ROLLING = 2, GONE1 = 4, GONE2 = 8, GIANT = 16;
/** Kinds of what is due and never shown */
const ARRIVES = 20, MARK = 21;

/** How fast a star comes back */
const BACK = { speed: 900 };
/** Pinball: so many more after the first. duel: there is hardly anybody to jump on to, so every hit is harder */
export const PINBALL = { passes: 2, duel: 1.2 };
/** Stars that lie there: at most so many, within reach of the hand and this close to the line of the throw, how many come along, share of the damage */
const CHART = { most: 8, reach: 340, aside: 120, along: 4, damage: 0.6, speed: 860, range: 420, cone: 0.3 };
/** It saws on in the first one: so many times, share of the hit, seconds between them */
export const SAW = { times: 2, damage: 0.35, pause: 0.14, duel: 0.2 };
/** Every so many throws, places at most, how far to the sides of a line, damage of a line, share in the arena */
export const LINES = { every: 5, places: 6, half: 12, damage: 0.5, duel: 0.4 };

/** Seconds one is held */
export const PIN = { seconds: 0.35, duel: 0.4 };
/** The third one in the same body goes off: for how long they stick, how far, damage. duel: share in the arena */
export const BANG = { hits: 3, seconds: 5, r: 80, damage: 1.35, duel: 0.9 };
/** How much harder it hits whoever has hardly any health left. duel: share on top */
export const COFFIN = { most: 1, duel: 0.5 };
/** So many to all sides */
export const DANDY = { every: 4, seeds: 9 };

/** Axes in the ground: at most so many, how close one has to come */
const STUCK = { most: 6, reach: 36, out: 0.4 };
/** Where it ends it rolls on: how far, how fast, share of the damage */
export const ROLL = { range: 190, speed: 430, damage: 0.35 };
/** Every axe missing in the hand makes the next one so much harder, two at most */
export const POCKETS = 0.25;
/** Where it ends everybody gets something: how far, share of the damage */
export const FLOP = { r: 80, damage: 0.15, knock: 160, duel: 0.5 };
/** The giant axe: damage, speed, range, push and how wide it is */
export const RAGNAROK = { every: 3, damage: 1.1, speed: 430, range: 430, knock: 260, bulk: 32 };

/** Ticks at the farthest point and the same in seconds (sim.ts is not there yet when the table below is read), a cut every so many of them, how far and how hard */
export const HOVER = { ticks: 36, seconds: 0.6, every: 12, r: 52, damage: 0.4, duel: 0.5 };
/** How much faster it comes home */
const YOYO = { faster: 1.3 };
/** How much of the steps of its owner it follows, in units per second */
export const LEASH = { speed: 230 };
/** How big the wheel is, usually 20. duel: one opponent is no more often in its way, so it hits harder */
export const FERRIS = { girth: 32, duel: 1.3 };
/** The shadow around the owner: how far away, how wide, turns, a cut every so many ticks */
export const MOON = { away: 70, r: 32, turn: 6.5, every: 8, damage: 0.28, duel: 0.5 };

const rungIn = (p: Player, id: WeaponId): number => { const w = p.weapons.find((x) => x.id === id); return w ? rungOf(w) : 0; };
const shot = (sim: Sim, by: number, id: WeaponId, rung: number): number => sim.damageOf(sim.players[by]!, weaponAt(id, rung).damage * levelPower(id, rung), 'ranged');
/** What bullet b does without luck */
const plain = (sim: Sim, b: number): number => sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1);

/** One goes back into the hand, into the emptier one of two. False if there is no room. */
function regain(sim: Sim, p: Player, id: WeaponId): boolean {
  if (sim.replica || !p.alive || p.aside) return false;
  const [slot] = ([0, 1] as const).filter((n) => p.weapons[n].id === id && p.ammo[n] < capacity(id, p.weapons[n].tier)).sort((a, b) => p.ammo[a] - p.ammo[b]);
  if (slot === undefined) return false;
  p.ammo[slot]++;
  // The step that is running would bring one too many
  if (p.ammo[slot] >= capacity(id, p.weapons[slot].tier)) p[timerOf(p, slot)] = 0;
  return true;
}
/** Puts something where bullet b ends, a little back out of a wall. The oldest goes when there are too many. */
function lay(sim: Sim, kind: ZoneKind, by: number, x: number, y: number, most: number, out = 0): void {
  if (sim.replica) return;
  const all = ownZones(sim, kind, by).filter((z) => z.life > out);
  // The oldest one goes, at once or within so many seconds
  if (all.length >= most && out) all[0]!.life = out;
  if (all.length >= most && !out) take(sim, [all[0]!]);
  addZone(sim, sim.players[by]!, kind, x, y, 1);
}
const spot = (sim: Sim, b: number) => (sim.map.stops(sim.bx[b]!, sim.by[b]!) ? { x: sim.bpx[b]!, y: sim.bpy[b]! } : { x: sim.bx[b]!, y: sim.by[b]! });
const ownZones = (sim: Sim, kind: ZoneKind, by: number): Zone[] => sim.zones.filter((z) => z.kind === kind && z.owner === by);
const take = (sim: Sim, gone: readonly Zone[]): void => { sim.zones = sim.zones.filter((z) => !gone.includes(z)); };

// ── Shuriken ─────────────────────────────────────────────────────

/** A star that has hit somebody flies back from where its way ends */
function comesBack(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! & LOOSE || !sim.hasHit(b)) return;
  const by = sim.bowner[b]!, p = sim.players[by]!, x = sim.bx[b]!, y = sim.by[b]!, far = hypot(p.x - x, p.y - y), tier = sim.blevel[b]!;
  show(sim, 'shuriken', own(tier, 2), SHURIKEN.back, { x, y, a: Math.atan2(p.y - y, p.x - x), n: far / 4, player: by });
  later(sim, { t: far / BACK.speed, of: 'shuriken', tier, kind: ARRIVES, by });
}
const sign = (sim: Sim, b: number, x: number, y: number) => lay(sim, 'sign', sim.bowner[b]!, x, y, LINES.places);

/** The first one it hits gets the rest of it. z: id of a zombie, or -(player + 1) */
function sawsOn(sim: Sim, b: number, z: number, share: number): void {
  if (sim.replica || !(sim.bmode[b]! & SAWS)) return;
  sim.bmode[b]! &= ~SAWS;
  for (let n = 1; n <= SAW.times; n++) later(sim, { t: n * SAW.pause, of: 'shuriken', tier: sim.blevel[b]!, kind: SHURIKEN.saw, by: sim.bowner[b]!, z, dmg: plain(sim, b) * share });
}
function bitesIn(sim: Sim, d: Due): void {
  if (d.kind !== SHURIKEN.saw) return;
  const o = d.z < 0 ? sim.players[-d.z - 1] : undefined, z = o ? -1 : placeOf(sim, d.z);
  if (!o?.alive && z < 0) return;
  const x = o ? o.x : sim.zx[z]!, y = o ? o.y : sim.zy[z]!;
  show(sim, 'shuriken', own(d.tier, 3), SHURIKEN.saw, { x, y, player: d.by });
  if (o) sim.strike(o, d.by, d.dmg, x, y, { source: SOURCE.shuriken });
  else sim.hurtZombie(z, d.dmg, 1, 0, d.by, false, false, SOURCE.shuriken);
}

/** Where a throw goes: to the closest one along it, or as far as it flies */
function goal(s: Strike): { x: number; y: number } {
  const { sim, p } = s;
  let best = CHART.range, to = { x: p.x + Math.cos(p.face) * best, y: p.y + Math.sin(p.face) * best };
  const look = (x: number, y: number) => {
    const d = hypot(x - p.x, y - p.y);
    if (d < best && Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) < CHART.cone && sim.map.lineOfSight(p.x, p.y, x, y)) { best = d; to = { x, y }; }
  };
  sim.forNear(p.x, p.y, best, (z) => look(sim.zx[z]!, sim.zy[z]!));
  for (const o of sim.players) if (visible(o) && foes(o, p)) look(o.x, o.y);
  return to;
}
/** Those that lie next to the way of this throw come along */
function chart(s: Strike): void {
  const { sim, p, tier } = s;
  if (sim.replica) return;
  const all = ownZones(sim, 'star', p.id);
  if (!all.length) return;
  const cx = Math.cos(p.face), cy = Math.sin(p.face), near = all.filter((z) => {
    const along = (z.x - p.x) * cx + (z.y - p.y) * cy;
    return along > -20 && along < CHART.reach && Math.abs((z.x - p.x) * cy - (z.y - p.y) * cx) < CHART.aside;
  }).slice(0, CHART.along);
  if (!near.length) return;
  const to = goal(s), dmg = shot(sim, p.id, 'shuriken', tier) * CHART.damage;
  for (const z of near) {
    const a = Math.atan2(to.y - z.y, to.x - z.x);
    show(sim, 'shuriken', own(tier, 3), SHURIKEN.loose, { x: z.x, y: z.y, a, player: p.id });
    shoot(sim, { of: 'shuriken', tier, by: p.id, x: z.x, y: z.y, a, speed: CHART.speed, range: CHART.range, dmg, knock: 40, mode: LOOSE });
  }
  take(sim, near);
}
/** From place to place, and with three or more back to the first */
function constellation(s: Strike): void {
  const { sim, p, slot, tier } = s, signs = ownZones(sim, 'sign', p.id), n = Math.min(LINES.every, beatOf(p, slot, 4) + 1);
  // It waits until there are two places
  const ready = n >= LINES.every && signs.length > 1;
  setBeat(p, slot, 4, ready ? 0 : n);
  if (!ready) return;
  s.mode |= DRAWS;
  if (sim.replica) return;
  const dmg = shot(sim, p.id, 'shuriken', tier) * LINES.damage, met = new Set<number>();
  for (let i = 0; i < signs.length - (signs.length > 2 ? 0 : 1); i++) {
    const from = signs[i]!, to = signs[(i + 1) % signs.length]!;
    show(sim, 'shuriken', tier, SHURIKEN.line, { x: from.x, y: from.y, a: Math.atan2(to.y - from.y, to.x - from.x), n: hypot(to.x - from.x, to.y - from.y) / 4, player: p.id });
    // Whoever stands where two of them meet is cut twice, nobody more often
    const once = new Set<number>();
    sever(sim, { of: 'shuriken', by: p.id, x: from.x, y: from.y, tx: to.x, ty: to.y, half: LINES.half, dmg, duel: LINES.duel, met: once });
    for (const id of once) met.add(id);
    if (met.size >= MOST) break;
  }
  take(sim, signs);
}

// ── Kunai ────────────────────────────────────────────────────────

function pin(sim: Sim, b: number, at: { x: number; y: number }): void {
  show(sim, 'kunai', own(sim.blevel[b]!, 2), KUNAI.pin, { ...at, player: sim.bowner[b]! });
}
function bang(sim: Sim, b: number, at: { x: number; y: number }): void {
  const by = sim.bowner[b]!, tier = sim.blevel[b]!;
  show(sim, 'kunai', own(tier, 3), KUNAI.bang, { ...at, player: by });
  splash(sim, { of: 'kunai', by, ...at, r: BANG.r, dmg: plain(sim, b) * BANG.damage, fade: 0.3, knock: 90, duel: BANG.duel });
}
/** One more sticks in an opponent. Zombies have marks for that. */
function sticks(sim: Sim, b: number, o: Player): void {
  if (sim.replica) return;
  const by = sim.bowner[b]!, z = -(o.id + 1), stuck = sim.due.filter((d) => d.kind === MARK && d.z === z && d.by === by);
  if (stuck.length + 1 < BANG.hits) { later(sim, { t: BANG.seconds, of: 'kunai', tier: sim.blevel[b]!, kind: MARK, by, z }); return; }
  sim.due = sim.due.filter((d) => !stuck.includes(d));
  bang(sim, b, { x: o.x, y: o.y });
}
const weak = (hp: number, most: number): number => 1 - Math.max(0, Math.min(1, hp / most));
/** The others of a throw to all sides. The usual three fly ahead. */
function seeds(sim: Sim, p: Player, tier: number, x: number, y: number, a: number): void {
  const { speed, range, knock, pierce } = weaponAt('kunai', tier), dmg = sim.replica ? 0 : shot(sim, p.id, 'kunai', tier);
  for (let n = 1; n <= DANDY.seeds; n++) shoot(sim, { of: 'kunai', tier, by: p.id, x, y, a: a + (n / (DANDY.seeds + 1)) * Math.PI * 2, speed: speed!, range: range!, dmg, knock, pierce, mode: SEED });
}

// ── Axe ──────────────────────────────────────────────────────────

function pickUp(sim: Sim, p: Player): void {
  if (sim.replica || !sim.zones.some((z) => z.kind === 'axe' && z.owner === p.id)) return;
  for (const z of ownZones(sim, 'axe', p.id)) {
    if (hypot(z.x - p.x, z.y - p.y) > STUCK.reach || !regain(sim, p, 'axe')) continue;
    take(sim, [z]);
    show(sim, 'axe', own(rungIn(p, 'axe'), 2), AXE.taken, { x: z.x, y: z.y, player: p.id });
  }
}
function rollsOn(sim: Sim, b: number, why: 'spent' | 'wall' | 'hit'): boolean {
  if (why === 'wall' || sim.bmode[b]! & (ROLLING | GIANT)) return false;
  const v = hypot(sim.bvx[b]!, sim.bvy[b]!) / ROLL.speed;
  sim.bmode[b]! |= ROLLING;
  sim.bvx[b]! /= v; sim.bvy[b]! /= v;
  sim.blife[b] = sim.bmax[b] = ROLL.range / ROLL.speed;
  sim.bdmg[b]! *= ROLL.damage;
  sim.bpierce[b] = 99;
  show(sim, 'axe', own(sim.blevel[b]!, 2), AXE.roll, { x: sim.bx[b]!, y: sim.by[b]!, player: sim.bowner[b]! });
  return true;
}
/** How many are gone from the hand. Whoever never runs out goes round. */
function missing(s: Strike): number {
  const { p, slot, def } = s, all = def.capacity!;
  if (s.left) return Math.max(0, Math.min(all - 1, all - s.left));
  const n = beatOf(p, slot, 3);
  setBeat(p, slot, 3, (n + 1) % all);
  return n;
}
const angry = (mode: number): number => 1 + POCKETS * (mode & GONE2 ? 2 : mode & GONE1 ? 1 : 0);
function flops(sim: Sim, b: number): void {
  const by = sim.bowner[b]!, { x, y } = spot(sim, b);
  show(sim, 'axe', own(sim.blevel[b]!, 3), AXE.flop, { x, y, player: by });
  splash(sim, { of: 'axe', by, x, y, r: FLOP.r, dmg: (plain(sim, b) / (sim.bmode[b]! & ROLLING ? ROLL.damage : 1)) * FLOP.damage, fade: 0.3, knock: FLOP.knock, duel: FLOP.duel, skip: sim.hasHit(b) ? sim.lastMet(b) : undefined });
}

// ── Fuma ─────────────────────────────────────────────────────────

/** Shortly before it turns around by itself */
const turns = (tier: number): number => wayOut(weaponAt('fuma', tier)) - TICK * 1.5;
/** Stands still at the farthest point before it turns around */
function hover(sim: Sim, b: number): void {
  const tier = sim.blevel[b]!;
  if (sim.bmax[b]! - sim.blife[b]! < turns(tier) || sim.bcount[b]! >= HOVER.ticks) return;
  sim.bvx[b] = sim.bvy[b] = 0;
  sim.blife[b]! += TICK;
  if (sim.bcount[b]!++ % HOVER.every || sim.replica) return;
  const at = { x: sim.bx[b]!, y: sim.by[b]! };
  show(sim, 'fuma', own(tier, 2), FUMA.cut, { ...at, player: sim.bowner[b]! });
  splash(sim, { of: 'fuma', by: sim.bowner[b]!, ...at, r: HOVER.r, dmg: sim.bdmg[b]! * HOVER.damage, fade: 0.2, duel: HOVER.duel });
}
/** It goes along with the steps of its owner: on its way only to the side of it, in its place wherever they go */
function follows(sim: Sim, b: number): void {
  const p = sim.players[sim.bowner[b]!], vx = sim.bvx[b]!, vy = sim.bvy[b]!, stands = !vx && !vy;
  if (!p?.alive || !p.moving || (!stands && sim.bmax[b]! - sim.blife[b]! >= turns(sim.blevel[b]!))) return;
  const a = Math.atan2(vy, vx), step = LEASH.speed * TICK, side = Math.sin(p.dashA - a) * step;
  const dx = stands ? Math.cos(p.dashA) * step : -Math.sin(a) * side, dy = stands ? Math.sin(p.dashA) * step : Math.cos(a) * side;
  if (!sim.map.stops(sim.bx[b]! + dx, sim.by[b]! + dy)) { sim.bx[b]! += dx; sim.by[b]! += dy; }
}
function hurries(sim: Sim, b: number): void {
  if (sim.bmax[b]! - sim.blife[b]! < wayOut(weaponAt('fuma', sim.blevel[b]!)) || !sim.players[sim.bowner[b]!]?.alive) return;
  sim.bvx[b]! *= YOYO.faster; sim.bvy[b]! *= YOYO.faster;
}
function caught(sim: Sim, b: number): void {
  const p = sim.players[sim.bowner[b]!]!, { x, y } = p, slot = p.active;
  if (sim.replica || !p.alive || p.weapons[slot].id !== 'fuma' || hypot(sim.bx[b]! - x, sim.by[b]! - y) > 40) return;
  p.weaponCd[slot] = Math.min(0, p.weaponCd[slot]);
  show(sim, 'fuma', own(sim.blevel[b]!, 2), FUMA.caught, { x, y, player: p.id });
}
/** There and back as far as it goes, compared with the usual wait */
const ROUND = (wayOut(WEAPONS.fuma) * (1 + 1 / (1.25 * YOYO.faster))) / WEAPONS.fuma.cooldown;

/** Where the shadow is, for whoever has one out there */
export function moonAt(sim: Sim, p: Player): { x: number; y: number } | null {
  if (!p.weapons.some((w) => w.id === 'fuma' && w.tier > 3)) return null;
  let out = false;
  for (let i = 0; i < sim.bn && !out; i++) out = sim.bowner[i] === p.id && sim.bsource[i] === SOURCE.fuma;
  const a = sim.time * MOON.turn;
  return out ? { x: p.x + Math.cos(a) * MOON.away, y: p.y + Math.sin(a) * MOON.away } : null;
}
function moon(sim: Sim, p: Player): void {
  if (sim.replica || sim.tick % MOON.every) return;
  const at = moonAt(sim, p);
  if (at) splash(sim, { of: 'fuma', by: p.id, ...at, r: MOON.r, dmg: shot(sim, p.id, 'fuma', rungIn(p, 'fuma')) * MOON.damage, fade: 0, knock: 40, duel: MOON.duel });
}

/** On clients: a star that is only there to be seen */
const loose = (sim: Sim, e: FormEvent): void =>
  sim.spawnBullet(e.x, e.y, e.a, CHART.speed, CHART.range / CHART.speed, 0, 0, 0, 0, Math.max(0, e.player), false, false, SOURCES.indexOf('shuriken'), e.tier, LOOSE);

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  shuriken: {
    levels: [
      {},
      {
        purpose: 'speed', facts: { often: 'hit' },
        power: 1.25,
        ends: comesBack,
        due(sim, d) { if (d.kind === ARRIVES) regain(sim, sim.players[d.by]!, 'shuriken'); },
        or: {
          purpose: 'many', facts: { passes: PINBALL.passes }, duel: { hit: PINBALL.duel }, stats: { pierce: PINBALL.passes }, power: 1.12,
          shape(s) { if (s.sim.arena) s.boost *= PINBALL.duel; },
        },
      },
      {
        purpose: 'reach', preview: { after: 3 }, facts: { extra: [CHART.along, CHART.damage], reach: CHART.reach, lasts: ZONES.star.life },
        power: [1.41, 1.15],
        attack: chart,
        ends(sim, b) {
          // Whoever has a star that comes back finds only those here that missed
          if (sim.bmode[b]! & LOOSE || (!formAt(sim.blevel[b]!, 2) && sim.hasHit(b))) return;
          const { x, y } = spot(sim, b);
          lay(sim, 'star', sim.bowner[b]!, x, y, CHART.most);
        },
        or: {
          purpose: 'one', facts: { extra: [SAW.times, SAW.damage] }, duel: { extra: [SAW.times, SAW.duel] },
          power: [1.02, 0.88],
          attack(s) { s.mode |= SAWS; },
          hit(sim, b, z, dead) { if (!dead) sawsOn(sim, b, sim.zid[z]!, SAW.damage); return false; },
          meets(sim, b, o) { sawsOn(sim, b, -(o.id + 1), SAW.duel); },
          due: bitesIn,
        },
      },
      {
        purpose: 'many', preview: { after: 4 }, facts: { often: LINES.every, extra: [1, LINES.damage], targets: LINES.places }, duel: { extra: [1, LINES.damage * LINES.duel], targets: null },
        power: [1.41, 1.21, 1.08, 1.1],
        attack: constellation,
        hit(sim, b, z) { sign(sim, b, sim.zx[z]!, sim.zy[z]!); return false; },
        meets(sim, b, o) { sign(sim, b, o.x, o.y); },
      },
    ],
    replay(sim, e) { if (e.kind === SHURIKEN.loose) loose(sim, e); },
  },
  kunai: {
    levels: [
      {},
      {
        purpose: 'safe', facts: { often: 'hit', stun: PIN.seconds, bosses: PIN.seconds * SHAKEN.boss }, duel: { stun: PIN.duel },
        power: 1.42,
        hit(sim, b, z, dead) {
          if (dead) return false;
          daze(sim, z, PIN.seconds);
          pin(sim, b, { x: sim.zx[z]!, y: sim.zy[z]! });
          return false;
        },
        meets(sim, b, o) {
          if (sim.replica || o.stun) return;
          sim.strike(o, sim.bowner[b]!, 1, o.x, o.y, { source: SOURCE.kunai, stun: PIN.duel });
          pin(sim, b, o);
        },
        or: {
          purpose: 'speed', facts: { often: 'kill' }, duel: { often: 'hit' },
          power: 1.3,
          reaped(sim, p, slot, _z, by) {
            if (by !== p.id || p.active !== slot || p.ammo[slot] >= capacity('kunai', p.weapons[slot].tier)) return;
            p.ammo[slot] = capacity('kunai', p.weapons[slot].tier);
            p[timerOf(p, slot)] = 0;
            show(sim, 'kunai', own(rungOf(p.weapons[slot]), 2), KUNAI.refund, { x: p.x, y: p.y, a: p.face, player: p.id });
          },
          // Nobody dies more than once there, so every hit gives back one
          meets(sim, b) { const p = sim.players[sim.bowner[b]!]!; if (regain(sim, p, 'kunai')) show(sim, 'kunai', own(sim.blevel[b]!, 2), KUNAI.refund, { x: p.x, y: p.y, a: p.face, player: p.id }); },
        },
      },
      {
        purpose: 'many', preview: { far: 110 }, facts: { same: BANG.hits, extra: [1, BANG.damage], radius: BANG.r }, duel: { extra: [1, BANG.damage * BANG.duel] },
        power: [1.03, 1.07],
        hit(sim, b, z, dead) {
          if (dead || mark(sim, z, sim.bowner[b]!, 'kunai', BANG.seconds) < BANG.hits) return false;
          unmark(sim, z);
          bang(sim, b, { x: sim.zx[z]!, y: sim.zy[z]! });
          return false;
        },
        meets: sticks,
        or: {
          purpose: 'one', facts: { most: COFFIN.most }, duel: { most: COFFIN.duel },
          power: [1.51, 1.38],
          wounds(sim, b, z) {
            const more = weak(sim.zhp[z]!, sim.zmax[z]!);
            if (more > 0.5) show(sim, 'kunai', own(sim.blevel[b]!, 3), KUNAI.nail, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
            return 1 + COFFIN.most * more;
          },
          meets(sim, b, o) {
            const more = weak(o.hp, o.stats.maxHp);
            if (!sim.replica && o.alive) sim.strike(o, sim.bowner[b]!, plain(sim, b) * COFFIN.duel * more, sim.bx[b]!, sim.by[b]!, { source: SOURCE.kunai });
          },
        },
      },
      {
        purpose: 'many', preview: { who: 'around', after: 2 }, facts: { often: DANDY.every, shots: DANDY.seeds + WEAPONS.kunai.pellets! },
        power: [1.28, 1.22, 1.56, 1.62],
        // Not in shape(): that one also runs on clients which get the seeds with the event
        attack(s) {
          if (!nth(s, 4, DANDY.every, DANDELION)) return;
          const { sim, p, tier } = s;
          show(sim, 'kunai', tier, KUNAI.seeds, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
          seeds(sim, p, tier, p.x, p.y, p.face);
        },
      },
    ],
    replay(sim, e) { const p = sim.players[e.player]; if (e.kind === KUNAI.seeds && p) seeds(sim, p, e.tier, e.x, e.y, e.a); },
  },
  axe: {
    levels: [
      {},
      {
        purpose: 'move', preview: { walks: false, ahead: true }, facts: { lasts: ZONES.axe.life },
        power: 1.3,
        ends(sim, b) { const { x, y } = spot(sim, b); lay(sim, 'axe', sim.bowner[b]!, x, y, STUCK.most, STUCK.out); },
        carried: pickUp,
        or: { purpose: 'reach', facts: { extra: [1, ROLL.damage], reach: WEAPONS.axe.range! + ROLL.range }, power: 1.2, stops: rollsOn },
      },
      {
        purpose: 'one', preview: { rounds: 2 }, facts: { most: POCKETS * 2 },
        power: [1.3, 1.02],
        attack(s) { const n = missing(s); s.mode |= n > 1 ? GONE2 : n ? GONE1 : 0; },
        shape(s) { s.boost *= angry(s.mode); },
        or: { purpose: 'many', facts: { often: 1, extra: [1, FLOP.damage], radius: FLOP.r }, duel: { extra: [1, FLOP.damage * FLOP.duel] }, power: [1.33, 1.22], ends: flops },
      },
      {
        purpose: 'many', preview: { after: 2 }, facts: { often: RAGNAROK.every, hit: RAGNAROK.damage, reach: RAGNAROK.range, radius: RAGNAROK.bulk },
        power: [1.67, 1.72, 2.2, 2.05],
        attack(s) { nth(s, 4, RAGNAROK.every, GIANT); },
        shape(s) {
          if (!(s.mode & GIANT)) return;
          Object.assign(s.def, { speed: RAGNAROK.speed, range: RAGNAROK.range, knock: RAGNAROK.knock, pierce: 99 });
          s.boost *= RAGNAROK.damage;
        },
        bulk: (mode) => (mode & GIANT ? RAGNAROK.bulk : 0),
      },
    ],
  },
  fuma: {
    levels: [
      {},
      {
        purpose: 'one', preview: { far: 290, seconds: 2.6 }, facts: { extra: [HOVER.ticks / HOVER.every, HOVER.damage], radius: HOVER.r, lasts: HOVER.seconds }, duel: { extra: [HOVER.ticks / HOVER.every, HOVER.damage * HOVER.duel] },
        power: 1.2, fly: hover,
        or: { purpose: 'speed', facts: { next: ROUND }, power: 0.92, fly: hurries, ends: caught },
      },
      {
        purpose: 'move', facts: { often: 'walking' },
        power: [1.86, 1.14], fly: follows,
        or: { purpose: 'many', facts: { radius: FERRIS.girth }, duel: { hit: FERRIS.duel }, stats: { girth: FERRIS.girth }, attack(s) { s.mode |= WIDE; }, shape(s) { if (s.sim.arena) s.boost *= FERRIS.duel; }, power: [1.13, 0.89] },
      },
      {
        purpose: 'many', preview: { who: 'around', seconds: 2.6 }, facts: { extra: [1, MOON.damage], reach: MOON.away + MOON.r }, duel: { extra: [1, MOON.damage * MOON.duel] },
        power: [1.98, 1.49, 1.37, 1.07], carried: moon,
      },
    ],
  },
};
