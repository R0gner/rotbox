/** What the knight has besides the sword: buckler, kite, spiked and tower shield, bash and taunt. See docs/levels.md. */
import { BASH, SHIELD, ZONES, levelPower, zombieHpScale, type AbilityId, type WeaponId } from '../content';
import { foes } from '../duel';
import { shieldOf, type Shield } from '../kits/shield';
import { PLAYER_RADIUS, TICK, angleDiff, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, addZone, beside } from '../units';
import { rulesOf } from '.';
import { MOST, daze, mark, radiusOf, shoot, show, splash } from './toolbox';
import type { AbilityLevels, Blocked, WeaponLevels } from './types';

/** Kinds of the form events. A stored block of the buckler adds 1 to ring. */
export const BUCKLER = { quick: 1, leg: 2, back: 3, ring: 3 } as const;
export const KITE = { plant: 1, lion: 2, unfurl: 3 } as const;
export const SPIKED = { barb: 1, quills: 2, shut: 3, open: 4 } as const;
export const TOWER = { pass: 1, bridge: 2, rise: 3 } as const;
export const RUSH = { ready: 1, fall: 2, back: 3, full: 4, gate: 5 } as const;
export const TAUNTED = { bicker: 1, duel: 2, won: 3, banner: 4 } as const;
/** Mode of the bullets that are spikes of a shield */
export const QUILL = 1;

const every = (sim: Sim, ticks: number) => !sim.replica && sim.tick % ticks === 0;
/** What an attack with a shield does, grown with the wave like its spikes */
const hurts = (sim: Sim, p: Player, base: number, power: number) => sim.damageOf(p, base * power * zombieHpScale(sim.wave), 'melee');
const behind = (p: Player, x: number, y: number) => Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) > Math.PI / 2;
const placeOf = (sim: Sim, id: number): number => sim.zid.subarray(0, sim.zn).indexOf(id);

/** Everybody on a straight strip from (x, y), long ahead and half to each side. Walls keep it off. */
function strip(sim: Sim, p: Player, of: AbilityId | WeaponId, x: number, y: number, a: number, long: number, half: number, dmg: number, stun: number, knock: number): void {
  if (sim.replica) return;
  const cx = Math.cos(a), cy = Math.sin(a);
  const under = (tx: number, ty: number, r: number) => {
    const along = (tx - x) * cx + (ty - y) * cy;
    return along > -r && along < long + r && Math.abs((tx - x) * cy - (ty - y) * cx) < half + r && sim.map.lineOfSight(x, y, tx, ty);
  };
  let hits = 0;
  sim.forNear(x + (cx * long) / 2, y + (cy * long) / 2, long / 2 + half, (z) => {
    if (hits >= MOST || sim.zhp[z]! <= 0 || !under(sim.zx[z]!, sim.zy[z]!, radiusOf(sim, z) * 0.6)) return;
    hits++;
    daze(sim, z, stun);
    sim.hurtZombie(z, dmg, cx * (knock || 1), cy * (knock || 1), p.id, false, false, SOURCE[of]);
  });
  for (const o of sim.players) if (o.alive && foes(o, p) && under(o.x, o.y, PLAYER_RADIUS)) sim.strike(o, p.id, dmg * 0.5, x, y, { source: SOURCE[of], knock, stun });
}

// ── Buckler ──────────────────────────────────────────────────────

/*
 * p.beat of its slot: bit 0 = the next strike of the other hand is a quick one, bits 1 and 2 = stored blocks,
 * the other five = ticks left in which letting go throws it
 */
/** pause: what is left of the pause after a quick strike */
const QUICK = { pause: 0.5 };
/** Letting go this many ticks after a perfect block throws it. away: seconds until it is back, leg: for each of its ways */
const DISCUS = { ticks: 31, away: 0.48, leg: 0.12, most: 3, first: 270, cone: 1.1, next: 180, damage: 24, knock: 130, duel: 0.5 };
/** Every stored block: a wave this wide, share of the damage of the disc */
const ECHO = { most: 3, r: 72, damage: 0.45, stun: 0.5 };
export const quick = (beat: number): boolean => (beat & 1) > 0;
export const stored = (beat: number): number => (beat >> 1) & 3;
export const throwable = (beat: number): number => beat >> 3;

/** Where the disc of a player is, whom it has met and where it goes. Only for half a second, so saves do without. */
interface Disc { x: number; y: number; to: number; met: Set<number>; left: number; echo: number; n: number }
const discs = new WeakMap<Player, Disc>();

/** Its next stop: a zombie, or -(player + 1). null: nobody in reach */
function nextStop(sim: Sim, p: Player, d: Disc): { to: number; x: number; y: number } | null {
  let best: number = d.n ? DISCUS.next : DISCUS.first, found: { to: number; x: number; y: number } | null = null;
  const consider = (to: number, x: number, y: number) => {
    const far = Math.hypot(x - d.x, y - d.y);
    if (far >= best || d.met.has(to) || (!d.n && Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) > DISCUS.cone) || !sim.map.lineOfSight(d.x, d.y, x, y)) return;
    best = far; found = { to, x, y };
  };
  sim.forNear(d.x, d.y, best, (z) => { if (sim.zhp[z]! > 0 && !(sim.zrise[z]! > 0)) consider(sim.zid[z]!, sim.zx[z]!, sim.zy[z]!); });
  for (const o of sim.players) if (o.alive && foes(o, p)) consider(-(o.id + 1), o.x, o.y);
  return found;
}
function fly(sim: Sim, p: Player, tier: number, d: Disc): void {
  const stop = d.n < DISCUS.most ? nextStop(sim, p, d) : null, to = stop ?? p, far = Math.hypot(to.x - d.x, to.y - d.y);
  show(sim, 'buckler', tier, stop ? BUCKLER.leg : BUCKLER.back, { x: d.x, y: d.y, a: Math.atan2(to.y - d.y, to.x - d.x), n: Math.round(far / 2), player: p.id });
  if (!stop) { discs.delete(p); return; }
  d.to = stop.to; d.left = DISCUS.leg; d.x = stop.x; d.y = stop.y; d.n++;
}
/** It is there: the hit, a wave for the stored blocks, and on to the next one */
function arrive(sim: Sim, p: Player, tier: number, d: Disc): void {
  const dmg = hurts(sim, p, DISCUS.damage, levelPower('buckler', tier)), z = placeOf(sim, d.to), o = d.to < 0 ? sim.players[-d.to - 1] : undefined;
  if (z >= 0) { d.x = sim.zx[z]!; d.y = sim.zy[z]!; }
  if (o) { d.x = o.x; d.y = o.y; }
  const a = Math.atan2(d.y - p.y, d.x - p.x);
  if (z >= 0) sim.hurtZombie(z, dmg, Math.cos(a) * DISCUS.knock, Math.sin(a) * DISCUS.knock, p.id, false, false, SOURCE.buckler);
  if (o) sim.strike(o, p.id, dmg * DISCUS.duel, p.x, p.y, { source: SOURCE.buckler, knock: DISCUS.knock });
  d.met.add(d.to);
  if (d.echo) {
    show(sim, 'buckler', tier, BUCKLER.ring + d.echo, { x: d.x, y: d.y, n: d.echo, player: p.id });
    splash(sim, { of: 'buckler', by: p.id, x: d.x, y: d.y, r: ECHO.r, dmg: dmg * ECHO.damage * d.echo, knock: 90, stun: ECHO.stun, duel: DISCUS.duel });
  }
  fly(sim, p, tier, d);
}

/** most: how many blocks it can store */
function perfectBuckler(sim: Sim, p: Player, shield: Shield, { how }: Blocked, most = 0): void {
  if (how !== 1) return;
  const beat = p.beat[shield.slot], other = shield.slot ? 0 : 1;
  p.weaponCd[other] = Math.min(0, p.weaponCd[other]);
  p.beat[shield.slot] = 1 | (Math.min(most, stored(beat) + 1) << 1) | ((shield.tier >= 3 ? DISCUS.ticks : 0) << 3);
  show(sim, 'buckler', shield.tier, BUCKLER.quick, { x: p.x, y: p.y, a: p.face, player: p.id });
}
function carryBuckler(sim: Sim, p: Player, slot: 0 | 1): void {
  const other = slot ? 0 : 1;
  let beat = p.beat[slot];
  // The quick strike has just been made
  if (quick(beat) && p.weaponCd[other] > 0) { p.weaponCd[other] *= QUICK.pause; beat -= 1; }
  if (throwable(beat)) beat -= 8;
  p.beat[slot] = beat;
  const d = sim.replica ? undefined : discs.get(p);
  if (d && (d.left -= TICK) < TICK / 2) arrive(sim, p, p.weapons[slot].tier, d);
}
function throwBuckler(sim: Sim, p: Player, shield: Shield): void {
  const beat = p.beat[shield.slot];
  if (!throwable(beat)) return;
  const d: Disc = { x: p.x, y: p.y, to: 0, met: new Set(), left: 0, echo: stored(beat), n: 0 };
  // Nobody there: it stays on the arm, and so do the stored blocks
  if (!nextStop(sim, p, d)) return;
  p.beat[shield.slot] = beat & 1;
  p.raise = -SHIELD.pause - DISCUS.away;
  if (sim.replica) return;
  discs.set(p, d);
  fly(sim, p, shield.tier, d);
}

// ── Kite shield ──────────────────────────────────────────────────

/** Share that still gets through to whoever is behind it, and how far that goes */
const STANDARD = { through: 0.8, r: 150 };
/** p.beat of its slot: ticks it has been standing still, from here on it is planted. Above it, only at level IV: what it has stored, in steps. */
const PLANTED = 60;
const PHALANX = { repels: 2 };
/** full: so many times the strength of the shield is all it stores. For that the lion does this damage. */
const LION = { full: 1, damage: 100, range: 260, half: 0.42, knock: 420, stun: 0.8, least: 0.15, duel: 0.5 };
export const planted = (beat: number): boolean => beat >= PLANTED;
/** 0..1: how full the lion is */
export const courage = (beat: number): number => Math.max(0, beat - PLANTED) / (255 - PLANTED);

/** It goes up with a crack of its cloth. Not when it is tapped again and again. */
function unfurl(sim: Sim, p: Player, slot: 0 | 1): void {
  if (p.raise > 0 && p.raise < TICK * 1.5) show(sim, 'kite', p.weapons[slot].tier, KITE.unfurl, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
}
function carryKite(sim: Sim, p: Player, slot: 0 | 1): void {
  const beat = p.beat[slot], { tier } = p.weapons[slot];
  unfurl(sim, p, slot);
  if (p.raise > 0 && !p.moving && p.dash <= 0) {
    if (beat < PLANTED && ++p.beat[slot] === PLANTED) show(sim, 'kite', tier, KITE.plant, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
    if (planted(p.beat[slot])) p.kx = p.ky = 0;
    return;
  }
  p.beat[slot] = 0;
  const share = courage(beat);
  if (tier < 4 || share < LION.least) return;
  show(sim, 'kite', tier, KITE.lion, { x: p.x, y: p.y, a: p.face, n: Math.round(share * 100), player: p.id, seen: true });
  splash(sim, { of: 'kite', by: p.id, x: p.x, y: p.y, r: LION.range, cone: [p.face, LION.half], dmg: hurts(sim, p, LION.damage * share, levelPower('kite', tier)), fade: 0.25, knock: LION.knock * (0.4 + 0.6 * share), stun: LION.stun, duel: LION.duel });
}
function storeKite(_sim: Sim, p: Player, shield: Shield, { kept }: Blocked): void {
  const beat = p.beat[shield.slot];
  if (planted(beat)) p.beat[shield.slot] = Math.min(255, beat + Math.ceil((kept / (shield.max * LION.full)) * (255 - PLANTED)));
}
/** Several of them in front and nobody in the back: that is what it is made for */
function standFirm(sim: Sim, p: Player, shield: Shield): 'stand' | 'release' | null {
  if (courage(p.beat[shield.slot]) > 0.6) return 'release';
  if (p.guard < shield.max * 0.35) return null;
  let front = 0, back = 0;
  sim.forNear(p.x, p.y, 120, (z, d) => {
    const at = behind(p, sim.zx[z]!, sim.zy[z]!);
    if (!at) front++;
    if (at && d < 80) back++;
  });
  return front >= 2 && !back ? 'stand' : null;
}

/** What still gets through to somebody because of a raised shield of their side */
export const sheltered = (sim: Sim, o: Player): number => sim.players.reduce((least, p) => {
  if (!p.alive || p.raise <= 0 || p.team !== o.team) return least;
  const shield = shieldOf(p);
  return shield ? Math.min(least, rulesOf(shield.id, shield.tier).shelters?.(sim, p, o) ?? 1) : least;
}, 1);

// ── Spiked shield ────────────────────────────────────────────────

/** Damage per second of a spike that sticks, 3 of them at most. duel: once, to whoever strikes it from close by */
const BARBS = { seconds: 3, dps: 2.6, ticks: 30, most: 3, sees: 420, duel: 5, reach: 95 };
/** p.beat of its slot counts the blocked hits */
const PORCUPINE = { hits: 8, spikes: 7, fan: 1.5, speed: 700, range: 230, damage: 11, knock: 120, pierce: 1 };
/** ticks between two looks at what has been done to whoever is in it */
const MAIDEN = { seconds: 2, share: 1 / 3, r: 95, damage: 12, most: 8, duel: 0.5 };
export const HELD = MAIDEN.seconds;
export const bristling = (beat: number): number => Math.min(1, beat / PORCUPINE.hits);

const barb = (sim: Sim, p: Player, z: number) => mark(sim, z, p.id, 'spiked', BARBS.seconds);
function blockSpiked(sim: Sim, p: Player, shield: Shield, { z, by, a }: Blocked): void {
  const power = levelPower('spiked', shield.tier), o = sim.players[by];
  if (z >= 0 && sim.zhp[z]! > 0) { barb(sim, p, z); show(sim, 'spiked', shield.tier, SPIKED.barb, { x: sim.zx[z]!, y: sim.zy[z]!, a, player: p.id }); }
  if (o && foes(o, p) && Math.hypot(o.x - p.x, o.y - p.y) < BARBS.reach) sim.strike(o, p.id, sim.damageOf(p, BARBS.duel * power, 'melee'), p.x, p.y, { source: SOURCE.spiked });
  if (shield.tier < 3 || ++p.beat[shield.slot] < PORCUPINE.hits) return;
  p.beat[shield.slot] = 0;
  show(sim, 'spiked', shield.tier, SPIKED.quills, { x: p.x, y: p.y, a: p.face, player: p.id });
  quills(sim, p.id, shield.tier, p.x, p.y, p.face, hurts(sim, p, PORCUPINE.damage, power));
}
function quills(sim: Sim, by: number, tier: number, x: number, y: number, face: number, dmg: number): void {
  for (let n = 0; n < PORCUPINE.spikes; n++) {
    const a = face + (n / (PORCUPINE.spikes - 1) - 0.5) * PORCUPINE.fan;
    shoot(sim, { of: 'spiked', tier, by, x: x + Math.cos(a) * 28, y: y + Math.sin(a) * 28, a, speed: PORCUPINE.speed, range: PORCUPINE.range, dmg, knock: PORCUPINE.knock, pierce: PORCUPINE.pierce, mode: QUILL });
  }
}
function carrySpiked(sim: Sim, p: Player, slot: 0 | 1): void {
  if (every(sim, BARBS.ticks)) {
    const dmg = hurts(sim, p, BARBS.dps * BARBS.ticks * TICK, levelPower('spiked', p.weapons[slot].tier));
    sim.forNear(p.x, p.y, BARBS.sees, (z) => {
      if (sim.zmarkt[z]! > 0 && sim.zmarkby[z] === p.id && sim.zmarkof[z] === SOURCE.spiked) sim.hurtZombie(z, dmg * Math.min(BARBS.most, sim.zmark[z]!), 0, 0, p.id, false, false, SOURCE.spiked);
    });
  }
  const m = sim.replica ? undefined : maidens.get(p);
  if (m) holdOn(sim, p, m);
}

/** Whom the two halves have shut in, for how long still, and the health they had when it was last looked at */
interface Maiden { id: number; left: number; hp: number; x: number; y: number }
const maidens = new WeakMap<Player, Maiden>();
function shut(sim: Sim, p: Player, tier: number, hits: readonly number[]): void {
  if (sim.replica || !hits.length) return;
  const far = (z: number) => Math.hypot(sim.zx[z]! - p.x, sim.zy[z]! - p.y);
  const z = hits.filter((i) => sim.zhp[i]! > 0).sort((a, b) => far(a) - far(b))[0];
  if (z === undefined) return;
  daze(sim, z, MAIDEN.seconds);
  sim.zkx[z] = sim.zky[z] = 0;
  barb(sim, p, z);
  maidens.set(p, { id: sim.zid[z]!, left: MAIDEN.seconds, hp: sim.zhp[z]!, x: sim.zx[z]!, y: sim.zy[z]! });
  show(sim, 'spiked', tier, SPIKED.shut, { x: sim.zx[z]!, y: sim.zy[z]!, a: p.face, n: Math.round(radiusOf(sim, z)), player: p.id });
}
/** What has been done to the one in it is done to those around it, too */
function holdOn(sim: Sim, p: Player, m: Maiden): void {
  const z = placeOf(sim, m.id), dead = z < 0 || sim.zhp[z]! <= 0, lost = m.hp - (dead ? 0 : sim.zhp[z]!);
  m.left -= TICK;
  if (!dead) { m.hp = sim.zhp[z]!; m.x = sim.zx[z]!; m.y = sim.zy[z]!; sim.zkx[z] = sim.zky[z] = 0; }
  if (lost > 0.01) splash(sim, { of: 'spiked', by: p.id, x: m.x, y: m.y, r: MAIDEN.r, dmg: lost * MAIDEN.share, fade: 0, skip: m.id, most: MAIDEN.most, duel: 0 });
  if (!dead && m.left > 0) return;
  maidens.delete(p);
  show(sim, 'spiked', p.weapons[1].id === 'spiked' ? p.weapons[1].tier : 4, SPIKED.open, { x: m.x, y: m.y, player: p.id });
}

// ── Tower shield ─────────────────────────────────────────────────

/** Shots of friends that come out through the slit. r: this close to the middle it is one */
const LOOPHOLE = { more: 1.15, r: 30, cadence: 0.78 };
/** Where the rush ends it falls over: how far ahead, how wide, damage, and for how long everybody lies there */
const BRIDGE = { long: 118, half: 50, damage: 15, stun: 1.6 };
/** p.beat of its slot: ticks it has been up without a wall, from this many on they stand. at: how far to the side each piece is */
const CASTLE = { ticks: 120, at: [36, 66], near: 80, life: 6, duel: 2 };
export const growing = (beat: number): number => Math.min(1, beat / CASTLE.ticks);
export const LOOPHOLE_SHARE = LOOPHOLE.more;

function loophole(sim: Sim, p: Player, tier: number): void {
  if (sim.replica || p.raise <= 0) return;
  const half = shieldOf(p)!.def.arc! / 2;
  for (let i = 0; i < sim.bn; i++) {
    const o = sim.players[sim.bowner[i]!], x = sim.bx[i]!, y = sim.by[i]!;
    if (!o || o === p || o.team !== p.team || Math.abs(x - p.x) > 60 || Math.abs(y - p.y) > 60 || Math.hypot(x - p.x, y - p.y) <= LOOPHOLE.r) continue;
    // It was within on the tick before, and leaves at the front
    if (nearest(sim.bpx[i]!, sim.bpy[i]!, x, y, p) > LOOPHOLE.r || Math.hypot(x - p.x, y - p.y) - Math.hypot(sim.bpx[i]! - p.x, sim.bpy[i]! - p.y) <= 0) continue;
    if (Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) > half) continue;
    sim.bdmg[i]! *= LOOPHOLE.more;
    show(sim, 'tower', tier, TOWER.pass, { x, y, a: Math.atan2(sim.bvy[i]!, sim.bvx[i]!), player: p.id });
  }
}
/** How close the way from one place to the next comes to somebody */
function nearest(x0: number, y0: number, x1: number, y1: number, p: { x: number; y: number }): number {
  const dx = x1 - x0, dy = y1 - y0, k = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x0 + dx * k - p.x, y0 + dy * k - p.y);
}
function castle(sim: Sim, p: Player, slot: 0 | 1): void {
  loophole(sim, p, p.weapons[slot].tier);
  if (sim.replica) return;
  const own = sim.units.filter((u) => u.kind === 'rampart' && u.owner === p.id && Math.hypot(u.x - p.x, u.y - p.y) < CASTLE.near), up = p.raise > 0 && p.dash <= 0;
  const life = sim.arena ? CASTLE.duel : CASTLE.life;
  // In the arena nobody stays behind them for good
  if (up && own.length && !sim.arena) for (const u of own) u.life = life;
  if (!up || own.length) { p.beat[slot] = up ? CASTLE.ticks : 0; return; }
  // They have been left behind: it starts over
  if (p.beat[slot] >= CASTLE.ticks) p.beat[slot] = 0;
  if (++p.beat[slot] < CASTLE.ticks) return;
  for (const side of [-1, 1]) for (const [n, at] of CASTLE.at.entries()) {
    const a = p.face + (side * Math.PI) / 2, back = 6 * n, x = p.x + Math.cos(a) * at - Math.cos(p.face) * back, y = p.y + Math.sin(a) * at - Math.sin(p.face) * back;
    // Not into a truck
    if (sim.map.isSolid(x, y)) continue;
    const u = addUnit(sim, p, 'rampart', x, y, levelPower('tower', p.weapons[slot].tier) / 2);
    if (u) { u.life = life; u.face = a; }
  }
  show(sim, 'tower', p.weapons[slot].tier, TOWER.rise, { x: p.x, y: p.y, a: p.face, player: p.id });
}

// ── Bash ─────────────────────────────────────────────────────────

/** The swing after it: seconds in which it counts, and factor on its damage */
const FOLLOW = { seconds: 1, damage: 1.15 };
/** Falling over: how far away the next one stands, how many times it goes on, share of the damage of the bash, seconds on the ground */
const DOMINO = { reach: 52, deep: 3, damage: 0.4, stun: 0.7, push: 220 };
/** The way back */
const BACK = { most: 0.3, speed: 820, least: 30 };
/** The ram of light: from the knight on, share of the damage of the bash. lane: how far apart its pieces are */
const RAM = { long: 200, half: 42, damage: 1.1, stun: 1, knock: 260, lane: 62 };
export const SIEGE = { long: RAM.long, half: RAM.half };

function follow(_sim: Sim, p: Player): void { p.follow = FOLLOW.seconds; }
/** Whoever was hit falls against those behind them, and they do the same */
function domino(sim: Sim, p: Player, hits: readonly number[], dmg: number): void {
  if (sim.replica) return;
  const down = new Set(hits);
  let row: readonly number[] = hits, n = 0;
  for (let deep = 1; deep <= DOMINO.deep && row.length; deep++) {
    const next: number[] = [];
    for (const from of row) sim.forNear(sim.zx[from]!, sim.zy[from]!, DOMINO.reach, (z) => {
      if (n >= MOST || down.has(z) || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0) return;
      n++; down.add(z); next.push(z);
      const a = Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x);
      daze(sim, z, DOMINO.stun);
      show(sim, 'bash', p.abilities[0].tier, RUSH.fall, { x: sim.zx[z]!, y: sim.zy[z]!, a, n: deep, player: p.id });
      sim.hurtZombie(z, dmg * DOMINO.damage, Math.cos(a) * DOMINO.push, Math.sin(a) * DOMINO.push, p.id, false, false, SOURCE.bash);
    });
    row = next;
  }
}
/** Something big was in the way: the shield is as good as new, also a broken one */
function refill(sim: Sim, p: Player): void {
  const shield = shieldOf(p);
  if (!shield || p.guard >= shield.max) return;
  p.guard = shield.max;
  show(sim, 'bash', p.abilities[0].tier, RUSH.full, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
}
/** Where the way back leads to, null if there is none any more. Everybody sees it, see src/render/levels/shields.ts */
export const wayBack = (p: Player): { x: number; y: number } | null => (p.spring > 0 && p.spring <= 1 && p.dash <= 0 && (p.backX || p.backY) ? { x: p.backX, y: p.backY } : null);
function leapBack(sim: Sim, p: Player, tier: number): boolean {
  const to = wayBack(p), far = to ? Math.hypot(to.x - p.x, to.y - p.y) : 0;
  if (!to || far < BACK.least) return false;
  p.dashA = Math.atan2(to.y - p.y, to.x - p.x);
  // Whole ticks, so that it ends there
  p.dash = Math.min(BACK.most, Math.max(TICK, Math.round(far / BACK.speed / TICK) * TICK) - TICK / 2);
  p.invuln = Math.max(p.invuln, p.dash + 0.08);
  p.spring = p.backX = p.backY = 0;
  show(sim, 'bash', tier, RUSH.back, { x: p.x, y: p.y, a: p.dashA, n: Math.min(255, far), player: p.id, seen: true });
  return true;
}
function siege(sim: Sim, p: Player, a: number): void {
  const { tier } = p.abilities[0], cx = Math.cos(a), cy = Math.sin(a), shield = shieldOf(p);
  show(sim, 'bash', tier, RUSH.gate, { x: p.x, y: p.y, a, player: p.id, seen: true });
  if (sim.replica) return;
  const base = BASH.damage * 1.9 + (shield && p.guard > 0 ? shield.def.damage * levelPower(shield.id, shield.tier) : 0);
  strip(sim, p, 'bash', p.x, p.y, a, RAM.long, RAM.half, sim.damageOf(p, base * RAM.damage, 'melee'), RAM.stun, RAM.knock);
  sim.zones = sim.zones.filter((z) => z.kind !== 'lane' || z.owner !== p.id);
  const from = { x: p.backX || p.x, y: p.backY || p.y }, whole = Math.hypot(p.x - from.x, p.y - from.y) + RAM.long;
  for (let d = 0; d <= whole; d += RAM.lane) {
    const x = from.x + cx * d, y = from.y + cy * d;
    if (sim.map.isSolid(x, y)) break;
    addZone(sim, p, 'lane', x, y, 1);
  }
}

// ── Taunt ────────────────────────────────────────────────────────

/** Every so many ticks: how many bite somebody next to them, and the damage of that */
const INSULT = { ticks: 24, most: 6, damage: 5, gap: 10 };
const LINE = { each: 1, most: 10 };
/** Factor on what everybody near the banner does */
const KING = { rally: 1.1 };
/** Id of whoever is challenged to a duel, or -(player + 1) */
const duels = new WeakMap<Player, number>();
const called = (sim: Sim, p: Player) => sim.zones.find((z) => z.kind === 'challenge' && z.owner === p.id);
/** How many have taken up the challenge */
export const challengers = (sim: Sim, p: Player, r: number): number => { let n = 0; sim.forNear(p.x, p.y, r, (z) => { if (!(sim.zrise[z]! > 0)) n++; }); return n; };

function bicker(sim: Sim, p: Player): void {
  const zone = every(sim, INSULT.ticks) ? called(sim, p) : undefined;
  if (!zone) return;
  const dmg = sim.damageOf(p, INSULT.damage * zombieHpScale(sim.wave), 'other');
  let n = 0;
  sim.forNear(p.x, p.y, zone.r, (z) => {
    if (n >= INSULT.most || sim.zstun[z]! > 0 || sim.zrise[z]! > 0 || sim.zhp[z]! <= 0 || (sim.zid[z]! + Math.floor(sim.tick / INSULT.ticks)) % 2) return;
    const x = sim.zx[z]!, y = sim.zy[z]!;
    let victim = -1;
    sim.forNear(x, y, radiusOf(sim, z) + INSULT.gap, (o) => { if (o !== z && sim.zhp[o]! > 0 && !(sim.zrise[o]! > 0)) victim = o; });
    if (victim < 0) return;
    n++;
    const a = Math.atan2(sim.zy[victim]! - y, sim.zx[victim]! - x);
    if (n <= 3) show(sim, 'taunt', p.abilities[1].tier, TAUNTED.bicker, { x: sim.zx[victim]!, y: sim.zy[victim]!, a, player: p.id });
    sim.hurtZombie(victim, dmg, Math.cos(a) * 40, Math.sin(a) * 40, p.id, false, false, SOURCE.taunt);
  });
}
function challenge(sim: Sim, p: Player, tier: number): void {
  const zone = sim.replica ? undefined : called(sim, p);
  if (!zone) return;
  let best = 0, x = 0, y = 0, id = 0;
  sim.forNear(p.x, p.y, zone.r, (z) => {
    const worth = sim.zhp[z]!;
    if (worth > best && !(sim.zrise[z]! > 0)) { best = worth; id = sim.zid[z]!; x = sim.zx[z]!; y = sim.zy[z]!; }
  });
  const foe = sim.players.filter((o) => o.alive && foes(o, p) && Math.hypot(o.x - p.x, o.y - p.y) < zone.r).sort((a, b) => b.hp - a.hp)[0];
  if (foe) { id = -(foe.id + 1); ({ x, y } = foe); }
  duels.delete(p);
  if (!id) return;
  duels.set(p, id);
  show(sim, 'taunt', tier, TAUNTED.duel, { x, y, n: Math.min(255, zone.life * 10), player: p.id });
}
function won(sim: Sim, p: Player, x: number, y: number): void {
  duels.delete(p);
  p.guard = shieldOf(p)?.max ?? p.guard;
  show(sim, 'taunt', p.abilities[1].tier, TAUNTED.won, { x, y, player: p.id });
}
function duel(sim: Sim, p: Player): void {
  bicker(sim, p);
  const id = sim.replica ? undefined : duels.get(p);
  if (id === undefined) return;
  const o = id < 0 ? sim.players[-id - 1] : undefined;
  if (o && !o.alive) { won(sim, p, o.x, o.y); return; }
  if (!called(sim, p)) duels.delete(p);
}
function banner(sim: Sim, p: Player, tier: number): void {
  challenge(sim, p, tier);
  if (sim.replica) return;
  sim.zones = sim.zones.filter((z) => z.kind !== 'banner' || z.owner !== p.id);
  const z = addZone(sim, p, 'banner', p.x, p.y, 1);
  if (z) z.life = called(sim, p)?.life ?? ZONES.banner.life;
  show(sim, 'taunt', tier, TAUNTED.banner, { x: p.x, y: p.y, player: p.id });
}
/** Factor on the damage of everybody near the banner of a friend, or their own */
export const rallied = (sim: Sim, p: Player): number => (sim.zones.some((z) => z.kind === 'banner' && beside(sim, z, p)) ? KING.rally : 1);

// ─────────────────────────────────────────────────────────────────

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  buckler: {
    levels: [
      {},
      { blocked: (sim, p, shield, hit) => perfectBuckler(sim, p, shield, hit), carried: carryBuckler },
      { lowered: throwBuckler, advice: (_sim, p, shield) => { const left = throwable(p.beat[shield.slot]); return left > 0 && left < DISCUS.ticks - 6 ? 'release' : null; } },
      { blocked: (sim, p, shield, hit) => perfectBuckler(sim, p, shield, hit, ECHO.most) },
    ],
  },
  kite: {
    levels: [
      {},
      { carried: unfurl, shelters: (_sim, p, o) => (o === p || (Math.hypot(o.x - p.x, o.y - p.y) < STANDARD.r && behind(p, o.x, o.y)) ? STANDARD.through : 1) },
      { carried: carryKite, repels: (p, shield) => (planted(p.beat[shield.slot]) ? PHALANX.repels : 1), advice: standFirm },
      { blocked: storeKite },
    ],
  },
  spiked: {
    levels: [
      {},
      { blocked: blockSpiked, carried: carrySpiked },
      { hit(sim, b, z, dead) { const p = sim.players[sim.bowner[b]!]; if (p && !dead) barb(sim, p, z); return false; } },
      { bashed(sim, p, hits) { shut(sim, p, shieldOf(p)?.tier ?? 4, hits); } },
    ],
    replay(sim, e) { if (e.kind === SPIKED.quills) quills(sim, e.player, e.tier, e.x, e.y, e.a, 0); },
  },
  tower: {
    levels: [
      {},
      { cadence: LOOPHOLE.cadence, carried(sim, p, slot) { loophole(sim, p, p.weapons[slot].tier); } },
      {
        landed(sim, p, a) {
          const shield = shieldOf(p);
          if (!shield || p.guard <= 0) return;
          show(sim, 'tower', shield.tier, TOWER.bridge, { x: p.x, y: p.y, a, player: p.id, seen: true });
          strip(sim, p, 'tower', p.x, p.y, a, BRIDGE.long, BRIDGE.half, hurts(sim, p, BRIDGE.damage, levelPower('tower', shield.tier)), BRIDGE.stun, 0);
        },
      },
      { carried: castle },
    ],
  },
};

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  bash: {
    levels: [
      {},
      {
        landed: follow,
        follows(s) {
          // The third cut of a row, for blades that have one, see sword.ts
          if (s.id === 'sword' && s.tier >= 2) s.p.beat[s.slot] = 2; else s.def.arc = Math.PI * 2;
          s.boost *= FOLLOW.damage;
          s.p.follow = 0;
          show(s.sim, 'bash', s.p.abilities[0].tier, RUSH.ready, { x: s.p.x, y: s.p.y, a: s.p.face, player: s.p.id, seen: true });
        },
      },
      { bashed(sim, p, hits, dmg) { domino(sim, p, hits, dmg); } },
      {
        recast: leapBack,
        bashed(sim, p, hits, dmg, strong) { domino(sim, p, hits, dmg); if (strong) refill(sim, p); },
        landed(sim, p, _a, stopped) { follow(sim, p); if (stopped) refill(sim, p); },
      },
      { landed(sim, p, a, stopped) { follow(sim, p); if (stopped) refill(sim, p); siege(sim, p, a); } },
    ],
  },
  taunt: {
    levels: [
      {},
      { carried: bicker },
      {
        used: challenge, carried: duel,
        reaped(sim, p, _slot, z) { if (duels.get(p) === sim.zid[z]) won(sim, p, sim.zx[z]!, sim.zy[z]!); },
      },
      { armour: (sim, p) => Math.min(LINE.most, LINE.each * challengers(sim, p, called(sim, p)?.r ?? 0)) },
      { used: banner },
    ],
  },
};
