/** What the knight has besides the sword: buckler, kite, spiked and tower shield, bash and taunt. See docs/levels.md. */
import { BASH, SHIELD, WEAPONS, ZONES, gearScale, isBig, isLoose, levelPower, phasedIn, type AbilityId, type WeaponId } from '../content';
import { foes } from '../duel';
import { shieldOf, type Shield } from '../kits/shield';
import { below, rungOf, tierIn } from '../rung';
import { TICK, angleDiff, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, addZone, beside } from '../units';
import { rulesOf } from '.';
import { MOST, SHAKEN } from './limits';
import { COUNTS, beatOf, daze, mark, radiusOf, setBeat, shoot, show, splash, strip } from './toolbox';
import type { AbilityLevels, Blocked, WeaponLevels } from './types';

/** Kinds of the form events */
export const BUCKLER = { quick: 1, leg: 2, back: 3, round: 4, punch: 5, ring: 6 } as const;
export const KITE = { plant: 1, lion: 2, unfurl: 3, brisk: 4, thunder: 5 } as const;
export const SPIKED = { barb: 1, quills: 2, shut: 3, open: 4, shell: 5, jab: 6 } as const;
export const TOWER = { strike: 1, bridge: 2, rise: 3, spare: 4, plough: 5 } as const;
export const RUSH = { ready: 1, fall: 2, back: 3, full: 4, gate: 5 } as const;
export const TAUNTED = { bicker: 1, duel: 2, won: 3, banner: 4 } as const;
/** Mode of the bullets that are spikes of a shield */
export const QUILL = 1;

const every = (sim: Sim, ticks: number) => !sim.replica && sim.tick % ticks === 0;
/** What an attack with a shield does, grown with the wave like its spikes */
const hurts = (sim: Sim, p: Player, base: number, power: number) => sim.damageOf(p, base * power * gearScale(sim.wave), 'melee');
const behind = (p: Player, x: number, y: number) => Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) > Math.PI / 2;
/** Which level each of the effects belongs to, by its kind */
const LEVEL_OF = { buckler: [0, 2, 3, 3, 2, 3, 4], kite: [0, 3, 4, 2, 2, 3], spiked: [0, 2, 3, 4, 4, 2, 3], tower: [0, 2, 3, 4, 2, 3] } as const;
type Forged = keyof typeof LEVEL_OF;
/** An effect of a shield, always under the level it comes from: the small picture of a higher one waits for what is new there */
function tell(sim: Sim, id: Forged, rung: number, kind: number, at: Parameters<typeof show>[4]): void {
  let from = rung;
  while (tierIn(from) > LEVEL_OF[id][kind]!) from = below(from);
  show(sim, id, from, kind, at);
}
const placeOf = (sim: Sim, id: number): number => sim.zid.subarray(0, sim.zn).indexOf(id);

/**
 * What a shield counts stands in p.beat of its slot, five bits for each of its levels, see beatOf() in toolbox.ts. Bites happen on the server only,
 * so whatever they change gets to the clients with the next snapshot.
 */
const slotOf = (p: Player, id: WeaponId): 0 | 1 => (p.weapons[0].id === id ? 0 : 1);
/** Two clocks that fit into five bits, steps per second: for a second at most, and for two (counted every four ticks) */
const FAST = 30, SLOW = 15;
/** For how long it has been up, in steps of the fast clock, a second at most */
const upFor = (p: Player): number => Math.max(0, Math.min(COUNTS, Math.round(p.raise * FAST)));
/** It went up in this tick. Not when it is tapped again and again. */
const goesUp = (p: Player): boolean => p.raise > 0 && p.raise < TICK * 1.5;
/** Hurts whoever has just struck the shield: a zombie, or an opponent who stands close by. duel: share of the damage for that one */
function payBack(sim: Sim, p: Player, id: WeaponId, { z, by, a }: Blocked, dmg: number, knock: number, duel = 0.5, stun = 0): boolean {
  const o = sim.players[by], x = Math.cos(a) * knock, y = Math.sin(a) * knock;
  if (z >= 0 && sim.zhp[z]! > 0) { sim.hurtZombie(z, dmg, x || 1, y || 1, p.id, false, false, SOURCE[id]); return true; }
  if (!o || paying.has(p) || !foes(o, p) || Math.hypot(o.x - p.x, o.y - p.y) > CLOSE) return false;
  paying.add(p);
  sim.strike(o, p.id, dmg * duel, p.x, p.y, { source: SOURCE[id], knock, stun });
  paying.delete(p);
  return true;
}
const CLOSE = 95;
/** Whose shield is hurting somebody right now. The thorns of that one strike the shield as well, and that must not hurt them again, and so on. */
const paying = new WeakSet<Player>();

// ── Buckler: Riposte or Tortoise, Discus or Right Hook, Echo ──

/** What a tortoise blocks */
const ALL_AROUND = Math.PI * 2;
/** Letting go throws it once it has been up for so long (see upFor). away: seconds until it is back, leg: for each of its ways */
const DISCUS = { up: 0.5, away: 0.48, leg: 0.12, most: 3, first: 270, cone: 1.1, next: 180, damage: 4, knock: 130, duel: 0.5 };
/** What whoever bites into a perfect block gets */
const PUNCH = { damage: 60, knock: 420, duel: 0.4 };
/** rest: so long until it rings again, in seconds */
const ECHO = { r: 115, damage: 6, stun: 0.8, knock: 90, duel: 0.5, rest: 2 };
/** The other hand is about to strike at once */
export const quick = (p: Player): boolean => beatOf(p, slotOf(p, 'buckler'), 2) > 0;
export const throwable = (p: Player): boolean => p.raise > 0 && beatOf(p, slotOf(p, 'buckler'), 3) >= DISCUS.up * FAST;
/** 0..1: how far it is until it rings again */
export const tuned = (p: Player): number => 1 - beatOf(p, slotOf(p, 'buckler'), 4) / (ECHO.rest * SLOW);

/** Where the disc of a player is, whom it has met and where it goes. Only for half a second, so saves do without. */
interface Disc { x: number; y: number; to: number; met: Set<number>; left: number; n: number }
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
  tell(sim, 'buckler', tier, stop ? BUCKLER.leg : BUCKLER.back, { x: d.x, y: d.y, a: Math.atan2(to.y - d.y, to.x - d.x), n: Math.round(far / 2), player: p.id });
  if (!stop) { discs.delete(p); return; }
  d.to = stop.to; d.left = DISCUS.leg; d.x = stop.x; d.y = stop.y; d.n++;
}
/** It is there: the hit, and on to the next one */
function arrive(sim: Sim, p: Player, tier: number, d: Disc): void {
  const dmg = hurts(sim, p, DISCUS.damage, levelPower('buckler', tier)), z = placeOf(sim, d.to), o = d.to < 0 ? sim.players[-d.to - 1] : undefined;
  if (z >= 0) { d.x = sim.zx[z]!; d.y = sim.zy[z]!; }
  if (o) { d.x = o.x; d.y = o.y; }
  const a = Math.atan2(d.y - p.y, d.x - p.x);
  if (z >= 0) sim.hurtZombie(z, dmg, Math.cos(a) * DISCUS.knock, Math.sin(a) * DISCUS.knock, p.id, false, false, SOURCE.buckler);
  if (o) sim.strike(o, p.id, dmg * DISCUS.duel, p.x, p.y, { source: SOURCE.buckler, knock: DISCUS.knock });
  d.met.add(d.to);
  fly(sim, p, tier, d);
}
function throwBuckler(sim: Sim, p: Player, shield: Shield): void {
  const ready = beatOf(p, shield.slot, 3) >= DISCUS.up * FAST;
  setBeat(p, shield.slot, 3, 0);
  if (!ready) return;
  const d: Disc = { x: p.x, y: p.y, to: 0, met: new Set(), left: 0, n: 0 };
  // Nobody there: it stays on the arm
  if (!nextStop(sim, p, d)) return;
  p.raise = -SHIELD.pause - DISCUS.away;
  if (sim.replica) return;
  discs.set(p, d);
  fly(sim, p, shield.tier, d);
}
function echo(sim: Sim, p: Player, shield: Shield): void {
  if (beatOf(p, shield.slot, 4)) return;
  setBeat(p, shield.slot, 4, ECHO.rest * SLOW);
  tell(sim, 'buckler', shield.tier, BUCKLER.ring, { x: p.x, y: p.y, player: p.id });
  splash(sim, { of: 'buckler', by: p.id, x: p.x, y: p.y, r: ECHO.r, dmg: hurts(sim, p, ECHO.damage, levelPower('buckler', shield.tier)), fade: 0, knock: ECHO.knock, stun: ECHO.stun, duel: ECHO.duel });
}

// ── Kite shield: Umbrella or Featherweight, Breakwater or Thunder Block, Lionheart ──

/** Share of a hit that still gets through to whoever holds it up, from all sides, and to friends this close */
const COVER = { self: 0.65, friends: 0.8, r: 150 };
/** Seconds of standing still, and how many times as far whoever bites falls back then */
const FIRM = { still: 0.5, repels: 2.5 };
const THUNDER = { r: 120, half: 0.95, damage: 9, knock: 90, most: 8, duel: 0.5 };
/** full: so many times the strength of the shield is all it stores. For that the lion does this damage. */
const LION = { full: 1, damage: 100, range: 260, half: 0.42, knock: 420, stun: 0.8, least: 0.15, duel: 0.5 };
const stillFor = (): number => Math.round(FIRM.still / TICK);
export const planted = (p: Player): number => beatOf(p, slotOf(p, 'kite'), 3) / stillFor();
/** 0..1: how full the lion is */
export const courage = (p: Player): number => beatOf(p, slotOf(p, 'kite'), 4) / COUNTS;

const raises = (id: Forged, kind: number) => (sim: Sim, p: Player, slot: 0 | 1): void => {
  if (goesUp(p)) tell(sim, id, rungOf(p.weapons[slot]), kind, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
};
function standFirm(sim: Sim, p: Player, slot: 0 | 1): void {
  const still = beatOf(p, slot, 3);
  if (p.raise <= 0 || p.moving || p.dash > 0) { setBeat(p, slot, 3, 0); return; }
  if (still < stillFor()) {
    setBeat(p, slot, 3, still + 1);
    if (still + 1 >= stillFor()) tell(sim, 'kite', rungOf(p.weapons[slot]), KITE.plant, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
    return;
  }
  p.kx = p.ky = 0;
}
/** A computer player: several of them in front and nobody in the back, that is what it is made for */
function holdsOut(sim: Sim, p: Player, shield: Shield): 'stand' | 'release' | null {
  if (courage(p) > 0.6) return 'release';
  if (p.guard < shield.max * 0.35) return null;
  let front = 0, back = 0;
  sim.forNear(p.x, p.y, 120, (z, d) => {
    const at = behind(p, sim.zx[z]!, sim.zy[z]!);
    if (!at) front++;
    if (at && d < 80) back++;
  });
  return front >= 2 && !back ? 'stand' : null;
}
/** seen: the browser of its owner has predicted it */
function lion(sim: Sim, p: Player, slot: 0 | 1, seen: boolean): void {
  const share = courage(p), tier = rungOf(p.weapons[slot]);
  setBeat(p, slot, 4, 0);
  if (share < LION.least) return;
  tell(sim, 'kite', tier, KITE.lion, { x: p.x, y: p.y, a: p.face, n: Math.round(share * 100), player: p.id, seen });
  splash(sim, { of: 'kite', by: p.id, x: p.x, y: p.y, r: LION.range, cone: [p.face, LION.half], dmg: hurts(sim, p, LION.damage * share, levelPower('kite', tier)), fade: 0.25, knock: LION.knock * (0.4 + 0.6 * share), stun: LION.stun, duel: LION.duel });
}

/** What still gets through to somebody because of a raised shield of their side */
export const sheltered = (sim: Sim, o: Player): number => sim.players.reduce((least, p) => {
  if (!p.alive || p.raise <= 0 || p.team !== o.team) return least;
  const shield = shieldOf(p);
  return shield ? Math.min(least, rulesOf(shield.id, shield.tier).shelters?.(sim, p, o) ?? 1) : least;
}, 1);

// ── Spiked shield: Fishhook or Jawbreaker, Porcupine or Pressure Cooker, Iron Maiden ──

/** Damage per second of a spike that sticks, 3 of them at most. duel: once, to whoever strikes it from close by */
const BARBS = { seconds: 3, dps: 2.6, ticks: 30, most: 3, sees: 420, duel: 5 };
/** Share of what a bite costs the shield that it gets back at once */
const SHELL = { spares: 0.6, duel: 0.3 };
const FAN = { from: 28, hits: 6, spikes: 7, wide: 1.5, speed: 700, range: 230, damage: 11, knock: 120, pierce: 1 };
/** full: seconds of holding for all of it */
const CHARGED = { full: 2, damage: 70, knock: 200, least: 0.2, duel: 0.35 };
/** ticks between two looks at what has been done to whoever is in it */
const MAIDEN = { seconds: 2, share: 1 / 3, r: 95, most: 8, duel: 0.5, stun: 0.4 };
export const HELD = MAIDEN.seconds;
/** 0..1: how close the next fan is, or how much the spikes are charged */
export const bristling = (p: Player): number => Math.min(1, beatOf(p, slotOf(p, 'spiked'), 3) / (FAN.hits - 1));
export const charged = (p: Player): number => Math.min(1, beatOf(p, slotOf(p, 'spiked'), 3) / (CHARGED.full * SLOW));

function barb(sim: Sim, p: Player, shield: Shield, hit: Blocked): void {
  const { z, a } = hit;
  if (z < 0) { payBack(sim, p, 'spiked', hit, sim.damageOf(p, BARBS.duel * levelPower('spiked', shield.tier), 'melee'), 0, 1); return; }
  if (sim.zhp[z]! <= 0) return;
  mark(sim, z, p.id, 'spiked', BARBS.seconds);
  tell(sim, 'spiked', shield.tier, SPIKED.barb, { x: sim.zx[z]!, y: sim.zy[z]!, a, player: p.id });
}
function bleed(sim: Sim, p: Player, slot: 0 | 1): void {
  if (!every(sim, BARBS.ticks)) return;
  const dmg = hurts(sim, p, BARBS.dps * BARBS.ticks * TICK, levelPower('spiked', rungOf(p.weapons[slot])));
  sim.forNear(p.x, p.y, BARBS.sees, (z) => {
    if (sim.zmarkt[z]! > 0 && sim.zmarkby[z] === p.id && sim.zmarkof[z] === SOURCE.spiked) sim.hurtZombie(z, dmg * Math.min(BARBS.most, sim.zmark[z]!), 0, 0, p.id, false, false, SOURCE.spiked);
  });
}
/** A perfect block has cost nothing, and a broken shield is broken */
function shell(sim: Sim, p: Player, shield: Shield, { how, kept, a }: Blocked): void {
  if (how) return;
  const cost = sim.arena ? kept : Math.min(kept + shield.max * SHIELD.wear * phasedIn(SHIELD, sim.wave), shield.max * SHIELD.most);
  p.guard = Math.min(shield.max, p.guard + cost * (sim.arena ? SHELL.duel : SHELL.spares));
  tell(sim, 'spiked', shield.tier, SPIKED.shell, { x: p.x, y: p.y, a, player: p.id });
}
function fan(sim: Sim, p: Player, { slot, tier }: Shield): void {
  const n = beatOf(p, slot, 3) + 1;
  setBeat(p, slot, 3, n % FAN.hits);
  if (n < FAN.hits) return;
  tell(sim, 'spiked', tier, SPIKED.quills, { x: p.x, y: p.y, a: p.face, player: p.id });
  quills(sim, p.id, tier, p.x, p.y, p.face, hurts(sim, p, FAN.damage, levelPower('spiked', tier)));
}
function quills(sim: Sim, by: number, tier: number, x: number, y: number, face: number, dmg: number): void {
  for (let n = 0; n < FAN.spikes; n++) {
    const a = face + (n / (FAN.spikes - 1) - 0.5) * FAN.wide;
    shoot(sim, { of: 'spiked', tier, by, x: x + Math.cos(a) * FAN.from, y: y + Math.sin(a) * FAN.from, a, speed: FAN.speed, range: FAN.range, dmg, knock: FAN.knock, pierce: FAN.pierce, mode: QUILL });
  }
}
function charge(sim: Sim, p: Player, slot: 0 | 1): void {
  if (p.raise <= 0) { setBeat(p, slot, 3, 0); return; }
  if (every(sim, 4)) setBeat(p, slot, 3, Math.min(CHARGED.full * SLOW, beatOf(p, slot, 3) + 1));
}
function jab(sim: Sim, p: Player, { slot, tier }: Shield, hit: Blocked): void {
  const k = charged(p);
  setBeat(p, slot, 3, 0);
  if (k < CHARGED.least || !payBack(sim, p, 'spiked', hit, hurts(sim, p, CHARGED.damage * k, levelPower('spiked', tier)), CHARGED.knock * k, CHARGED.duel)) return;
  tell(sim, 'spiked', tier, SPIKED.jab, { x: p.x, y: p.y, a: hit.a, n: Math.round(k * 100), player: p.id });
}

/** Whom the two halves have shut in, for how long still, and the health they had when it was last looked at */
interface Maiden { id: number; left: number; hp: number; x: number; y: number }
const maidens = new WeakMap<Player, Maiden>();
/** A perfect block shuts in whoever bit, one at a time */
function shut(sim: Sim, p: Player, { tier }: Shield, hit: Blocked): void {
  const { how, z } = hit;
  if (how !== 1 || maidens.has(p)) return;
  if (z < 0) { payBack(sim, p, 'spiked', hit, sim.damageOf(p, BARBS.duel * levelPower('spiked', tier), 'melee'), 0, MAIDEN.duel, MAIDEN.stun); return; }
  if (sim.zhp[z]! <= 0) return;
  daze(sim, z, MAIDEN.seconds);
  sim.zkx[z] = sim.zky[z] = 0;
  maidens.set(p, { id: sim.zid[z]!, left: MAIDEN.seconds, hp: sim.zhp[z]!, x: sim.zx[z]!, y: sim.zy[z]! });
  tell(sim, 'spiked', tier, SPIKED.shut, { x: sim.zx[z]!, y: sim.zy[z]!, a: p.face, n: Math.round(radiusOf(sim, z)), player: p.id });
}
/** What has been done to the one in it is done to those around it, too */
function holdOn(sim: Sim, p: Player, slot: 0 | 1): void {
  const m = sim.replica ? undefined : maidens.get(p);
  if (!m) return;
  const z = placeOf(sim, m.id), dead = z < 0 || sim.zhp[z]! <= 0, lost = m.hp - (dead ? 0 : sim.zhp[z]!);
  m.left -= TICK;
  if (!dead) { m.hp = sim.zhp[z]!; m.x = sim.zx[z]!; m.y = sim.zy[z]!; sim.zkx[z] = sim.zky[z] = 0; }
  if (lost > 0.01) splash(sim, { of: 'spiked', by: p.id, x: m.x, y: m.y, r: MAIDEN.r, dmg: lost * MAIDEN.share, fade: 0, skip: m.id, most: MAIDEN.most, duel: 0 });
  if (!dead && m.left > 0) return;
  maidens.delete(p);
  tell(sim, 'spiked', rungOf(p.weapons[slot]), SPIKED.open, { x: m.x, y: m.y, player: p.id });
}

// ── Tower shield: Loophole or Plan B, Drawbridge or Plough, Castle ──

/** Speed of the other hand behind the slit */
const OPEN = 1;
/** share: so strong is the one that takes its place. rest: seconds until there is another one, counted in so many steps */
const SPARE = { share: 0.6, rest: 20, steps: 30 };
/** Letting go drops it once it has been up for so long (see upFor): how far ahead, how wide, damage, for how long everybody lies there, and seconds until it is back on the arm */
const BRIDGE = { up: 22 / FAST, long: 118, half: 50, damage: 26, stun: 1, away: 0.5, duel: 0.5 };
/** Walking pushes so many ahead, at this speed, if they stand this close to the middle and in this cone. Nobody big. */
const PLOUGH = { most: 4, speed: 190, r: 58, half: 0.95, ticks: 24, duel: 150 };
/** Seconds it has been up without a wall until they stand. at: how far to the side each piece is */
const CASTLE = { up: 2, at: [36, 66], near: 80, life: 6, duel: 2 };
export const growing = (p: Player): number => Math.min(1, beatOf(p, slotOf(p, 'tower'), 4) / (CASTLE.up * SLOW));
/** 0..1: how far it is until there is a spare one */
export const spare = (p: Player): number => 1 - beatOf(p, slotOf(p, 'tower'), 2) / SPARE.steps;
export const falls = (p: Player): boolean => p.raise > 0 && beatOf(p, slotOf(p, 'tower'), 3) >= BRIDGE.up * FAST;

/** Shows every strike of the other hand through the slit. Whenever its pause has become longer, it has just struck. */
function loophole(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica) return;
  const pause = Math.max(0, Math.min(COUNTS, Math.ceil(p.weaponCd[slot ? 0 : 1] * 20))), had = beatOf(p, slot, 2);
  setBeat(p, slot, 2, pause);
  if (p.raise > 0 && pause > had) tell(sim, 'tower', rungOf(p.weapons[slot]), TOWER.strike, { x: p.x, y: p.y, a: p.face, player: p.id });
}
function swapIn(sim: Sim, p: Player, slot: 0 | 1): void {
  const rest = beatOf(p, slot, 2), shield = p.guard < 0 && !rest && !sim.replica ? shieldOf(p) : null;
  if (rest && every(sim, Math.round(SPARE.rest / SPARE.steps / TICK))) setBeat(p, slot, 2, rest - 1);
  if (!shield) return;
  setBeat(p, slot, 2, SPARE.steps);
  p.guard = shield.max * SPARE.share;
  tell(sim, 'tower', shield.tier, TOWER.spare, { x: p.x, y: p.y, a: p.face, player: p.id });
}
/** So many stand where it would fall */
function under(sim: Sim, p: Player): number {
  const cx = Math.cos(p.face), cy = Math.sin(p.face), at = (x: number, y: number) => { const along = (x - p.x) * cx + (y - p.y) * cy; return along > 0 && along < BRIDGE.long + 10 && Math.abs((x - p.x) * cy - (y - p.y) * cx) < BRIDGE.half + 8; };
  let n = sim.players.filter((o) => o.alive && foes(o, p) && at(o.x, o.y)).length;
  sim.forNear(p.x + cx * 60, p.y + cy * 60, 90, (z) => { if (sim.zhp[z]! > 0 && at(sim.zx[z]!, sim.zy[z]!)) n++; });
  return n;
}
function drop(sim: Sim, p: Player, shield: Shield): void {
  const ready = beatOf(p, shield.slot, 3) >= BRIDGE.up * FAST;
  setBeat(p, shield.slot, 3, 0);
  // Nobody there: it stays on the arm
  if (!ready || !under(sim, p)) return;
  p.raise = -SHIELD.pause - BRIDGE.away;
  tell(sim, 'tower', shield.tier, TOWER.bridge, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
  strip(sim, { of: 'tower', by: p.id, x: p.x, y: p.y, a: p.face, long: BRIDGE.long, half: BRIDGE.half, dmg: hurts(sim, p, BRIDGE.damage, levelPower('tower', shield.tier)), stun: BRIDGE.stun, duel: BRIDGE.duel });
}
function plough(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.raise <= 0 || p.dash > 0 || !p.moving || Math.abs(angleDiff(p.dashA, p.face)) > Math.PI / 3) return;
  const cx = Math.cos(p.face), cy = Math.sin(p.face), ahead = (x: number, y: number) => Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) < PLOUGH.half;
  let n = 0;
  sim.forNear(p.x, p.y, PLOUGH.r, (z) => {
    const type = sim.ztype[z]!;
    if (n >= PLOUGH.most || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0 || isBig(type) || !isLoose(type) || !ahead(sim.zx[z]!, sim.zy[z]!)) return;
    n++;
    const more = PLOUGH.speed - (sim.zkx[z]! * cx + sim.zky[z]! * cy);
    if (more > 0) { sim.zkx[z]! += cx * more; sim.zky[z]! += cy * more; }
  });
  for (const o of sim.players) {
    if (!o.alive || o.dash > 0 || !foes(o, p) || Math.hypot(o.x - p.x, o.y - p.y) > PLOUGH.r || !ahead(o.x, o.y)) continue;
    n++;
    const more = PLOUGH.duel - (o.kx * cx + o.ky * cy);
    if (more > 0) { o.kx += cx * more; o.ky += cy * more; }
  }
  if (n && every(sim, PLOUGH.ticks)) tell(sim, 'tower', rungOf(p.weapons[slot]), TOWER.plough, { x: p.x, y: p.y, a: p.face, n, player: p.id });
}
function castle(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica) return;
  const own = sim.units.filter((u) => u.kind === 'rampart' && u.owner === p.id && Math.hypot(u.x - p.x, u.y - p.y) < CASTLE.near), up = p.raise > 0 && p.dash <= 0;
  const life = sim.arena ? CASTLE.duel : CASTLE.life, tier = rungOf(p.weapons[slot]);
  // In the arena nobody stays behind them for good
  if (up && own.length && !sim.arena) for (const u of own) u.life = life;
  if (!up || own.length) { setBeat(p, slot, 4, up ? CASTLE.up * SLOW : 0); return; }
  // They have been left behind: it starts over
  if (beatOf(p, slot, 4) >= CASTLE.up * SLOW) setBeat(p, slot, 4, 0);
  if (!every(sim, 4)) return;
  setBeat(p, slot, 4, beatOf(p, slot, 4) + 1);
  if (beatOf(p, slot, 4) < CASTLE.up * SLOW) return;
  for (const side of [-1, 1]) for (const [n, at] of CASTLE.at.entries()) {
    const a = p.face + (side * Math.PI) / 2, back = 6 * n, x = p.x + Math.cos(a) * at - Math.cos(p.face) * back, y = p.y + Math.sin(a) * at - Math.sin(p.face) * back;
    // Not into a truck
    if (sim.map.isSolid(x, y)) continue;
    const u = addUnit(sim, p, 'rampart', x, y, levelPower('tower', tier) / 2);
    if (u) { u.life = life; u.face = a; }
  }
  tell(sim, 'tower', tier, TOWER.rise, { x: p.x, y: p.y, a: p.face, player: p.id });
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
  strip(sim, { of: 'bash', by: p.id, x: p.x, y: p.y, a, long: RAM.long, half: RAM.half, dmg: sim.damageOf(p, base * RAM.damage, 'melee'), stun: RAM.stun, knock: RAM.knock });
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
  const dmg = sim.damageOf(p, INSULT.damage * gearScale(sim.wave), 'other');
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
      {
        purpose: 'speed', facts: { often: 'perfect' },
        blocked(sim, p, shield, { how }) {
          if (how !== 1) return;
          const other = shield.slot ? 0 : 1;
          p.weaponCd[other] = Math.min(0, p.weaponCd[other]);
          setBeat(p, shield.slot, 2, 1);
          tell(sim, 'buckler', shield.tier, BUCKLER.quick, { x: p.x, y: p.y, a: p.face, player: p.id });
        },
        // The quick strike has just been made
        carried(_sim, p, slot) { if (p.weaponCd[slot ? 0 : 1] > 0) setBeat(p, slot, 2, 0); },
        or: {
          purpose: 'safe', power: 1.25, stats: { arc: ALL_AROUND }, facts: { guard: ALL_AROUND }, preview: { guard: 'up' },
          blocked(sim, p, shield, { a }) { if (Math.abs(angleDiff(a, p.face)) > WEAPONS.buckler.arc / 2) tell(sim, 'buckler', shield.tier, BUCKLER.round, { x: p.x, y: p.y, a, player: p.id }); },
        },
      },
      {
        purpose: 'reach', facts: { often: 'letgo', wait: DISCUS.up, deals: DISCUS.damage, reach: DISCUS.first, targets: DISCUS.most, rest: DISCUS.away }, duel: { deals: DISCUS.damage * DISCUS.duel }, power: [1.7, 1.6], preview: { guard: 'lowers' },
        lowered: throwBuckler,
        carried(sim, p, slot) {
          setBeat(p, slot, 3, Math.min(DISCUS.up * FAST, upFor(p)));
          const d = sim.replica ? undefined : discs.get(p);
          if (d && (d.left -= TICK) < TICK / 2) arrive(sim, p, rungOf(p.weapons[slot]), d);
        },
        advice: (_sim, p) => (throwable(p) && p.raise > 0.6 ? 'release' : null),
        or: {
          purpose: 'moment', facts: { often: 'perfect', deals: PUNCH.damage }, duel: { deals: PUNCH.damage * PUNCH.duel },
          blocked(sim, p, shield, hit) {
            if (hit.how === 1 && payBack(sim, p, 'buckler', hit, hurts(sim, p, PUNCH.damage, levelPower('buckler', shield.tier)), PUNCH.knock, PUNCH.duel)) tell(sim, 'buckler', shield.tier, BUCKLER.punch, { x: p.x, y: p.y, a: hit.a, player: p.id });
          },
        },
      },
      {
        purpose: 'many', facts: { often: 'perfect', deals: ECHO.damage, radius: ECHO.r, targets: MOST, stun: ECHO.stun, bosses: ECHO.stun * SHAKEN.boss }, duel: { deals: ECHO.damage * ECHO.duel, targets: null }, power: [1.8, 1.7, 2.05, 1.95], preview: { who: 'around' },
        blocked(sim, p, shield, { how }) { if (how === 1) echo(sim, p, shield); },
        carried(sim, p, slot) { if (every(sim, 4)) setBeat(p, slot, 4, beatOf(p, slot, 4) - 1); },
      },
    ],
  },
  kite: {
    levels: [
      {},
      {
        purpose: 'safe', facts: { through: COVER.self, friends: COVER.friends, radius: COVER.r }, preview: { guard: 'up' },
        carried: raises('kite', KITE.unfurl),
        shelters: (_sim, p, o) => (o === p ? COVER.self : Math.hypot(o.x - p.x, o.y - p.y) < COVER.r ? COVER.friends : 1),
        or: { purpose: 'move', facts: { walk: 1 }, preview: { walks: false, ahead: true, guard: 'up' }, stats: { move: 1 }, carried: raises('kite', KITE.brisk) },
      },
      {
        purpose: 'moment', facts: { often: 'still', wait: FIRM.still, push: FIRM.repels }, duel: { push: null }, preview: { who: 'row', guard: 'up' },
        carried: standFirm, repels: (p) => (planted(p) >= 1 ? FIRM.repels : 1), advice: holdsOut,
        or: {
          purpose: 'many', facts: { blocks: 1, deals: THUNDER.damage, reach: THUNDER.r, targets: THUNDER.most }, duel: { deals: THUNDER.damage * THUNDER.duel, targets: null }, preview: { guard: 'up' },
          blocked(sim, p, shield) {
            tell(sim, 'kite', shield.tier, KITE.thunder, { x: p.x, y: p.y, a: p.face, player: p.id });
            splash(sim, { of: 'kite', by: p.id, x: p.x, y: p.y, r: THUNDER.r, cone: [p.face, THUNDER.half], dmg: hurts(sim, p, THUNDER.damage, levelPower('kite', shield.tier)), fade: 0, knock: THUNDER.knock, most: THUNDER.most, duel: THUNDER.duel });
          },
        },
      },
      {
        purpose: 'many', facts: { often: 'letgo', deals: LION.damage, reach: LION.range, targets: MOST, stun: LION.stun, bosses: LION.stun * SHAKEN.boss }, duel: { deals: LION.damage * LION.duel, targets: null }, preview: { guard: 'lowers', after: 12 },
        blocked(sim, p, shield, { how, kept }) {
          setBeat(p, shield.slot, 4, beatOf(p, shield.slot, 4) + Math.ceil((kept / (shield.max * LION.full)) * COUNTS));
          // Nobody lets go of a shield that breaks
          if (how === 2) lion(sim, p, shield.slot, false);
        },
        lowered: (sim, p, shield) => lion(sim, p, shield.slot, true),
        advice: (_sim, p) => (courage(p) > 0.6 ? 'release' : null),
      },
    ],
  },
  spiked: {
    levels: [
      {},
      { purpose: 'one', facts: { blocks: 1, deals: BARBS.dps * BARBS.seconds, lasts: BARBS.seconds }, duel: { deals: null, lasts: null }, preview: { who: 'row', guard: 'up' }, blocked: barb, carried: bleed, or: { purpose: 'safe', facts: { wears: 1 - SHELL.spares }, duel: { wears: 1 - SHELL.duel }, power: 1.25, preview: { who: 'crowd', guard: 'up' }, blocked: shell } },
      {
        purpose: 'many', facts: { blocks: FAN.hits, deals: [FAN.spikes, FAN.damage], reach: FAN.from + FAN.range }, power: [1.7, 1.45], preview: { guard: 'up', after: FAN.hits - 1 },
        blocked: fan,
        or: { purpose: 'moment', facts: { full: CHARGED.full, deals: CHARGED.damage }, duel: { deals: CHARGED.damage * CHARGED.duel }, preview: { who: 'row', guard: 'up' }, carried: charge, blocked: jab },
      },
      { purpose: 'one', facts: { often: 'perfect', shares: MAIDEN.share, radius: MAIDEN.r, targets: MAIDEN.most, stun: MAIDEN.seconds, bosses: MAIDEN.seconds * SHAKEN.boss }, duel: { shares: null, radius: null, targets: null, stun: MAIDEN.stun }, power: [2.05, 1.95, 2.05, 1.95], preview: { who: 'crowd' }, blocked: shut, carried: holdOn },
    ],
    replay(sim, e) { if (e.kind === SPIKED.quills) quills(sim, e.player, e.tier, e.x, e.y, e.a, 0); },
  },
  tower: {
    levels: [
      {},
      {
        purpose: 'speed', facts: { rate: [SHIELD.cadence, OPEN] }, preview: { guard: 'up' }, cadence: OPEN, carried: loophole,
        or: { purpose: 'safe', facts: { often: 'breaks', rest: [SHIELD.broken, 0], strength: [SHIELD.back, SPARE.share] }, preview: { who: 'crowd', guard: 'up', rounds: 1 }, carried: swapIn },
      },
      {
        purpose: 'many', facts: { often: 'letgo', wait: BRIDGE.up, deals: BRIDGE.damage, reach: BRIDGE.long, targets: MOST, stun: BRIDGE.stun, rest: BRIDGE.away, bosses: BRIDGE.stun * SHAKEN.boss }, duel: { deals: BRIDGE.damage * BRIDGE.duel, targets: null }, power: [1.7, 1.5], preview: { guard: 'lowers' },
        lowered: drop,
        carried(_sim, p, slot) { setBeat(p, slot, 3, Math.min(BRIDGE.up * FAST, upFor(p))); },
        advice: (sim, p) => (falls(p) && under(sim, p) > 1 ? 'release' : null),
        or: { purpose: 'move', facts: { often: 'walking', targets: PLOUGH.most, bosses: 'none' }, duel: { targets: null }, preview: { who: 'row', walks: false, ahead: true, guard: 'up' }, carried: plough },
      },
      { purpose: 'safe', facts: { wait: CASTLE.up, lasts: CASTLE.life }, duel: { lasts: CASTLE.duel }, power: [2.05, 1.6, 2.05, 2.05], preview: { guard: 'up', seconds: 3 }, carried: castle },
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
