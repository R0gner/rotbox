/**
 * Mono-Wire, Twin Mono-Wire and Heavy Mono-Wire. See docs/levels.md.
 *
 * A wire sweeps through a funnel in front of the hand, from right to left and back again. Everybody in the funnel is hit at two moments, however
 * many they are: when the button is pressed, and when the wire turns. Not when it passes them: a strike has to answer at once, and like this all
 * that waits is one entry in sim.due, which a saved game knows anyway. Each of the two does half the damage. Whatever counts per strike
 * (what a level does, the abilities, what somebody is practised in) does so with the first one only, see turnsBack() and comesBack().
 *
 * Trucks and walls keep it off, see Sim.sweep(). The hits themselves are little, the burning that follows does the rest, see BURN, and the second
 * hit only renews it. So whatever makes a melee weapon stronger counts for the burning of a wire as well, see heat() in burn.ts.
 *
 * What the weapons count stands in p.beat of their slot, every level with bits of its own (beatOf):
 *   monowire  III strikes since the last that went all around
 *   twinwire  IV strikes since the last that tied somebody
 *   longwire  IV strikes since the last that stayed
 */
import { BURN, FIRE, SWEEP_RATE, WEAPONS, ZONES, gearScale, levelPower, weaponOf, type Held, type WeaponDef, type WeaponId } from '../content';
import { heat, ignite, sear } from '../burn';
import { daze as dazeRival, foes, scald } from '../duel';
import { KITS } from '../kits';
import { PLAYER_RADIUS, TICK, angleDiff, type FormEvent, type Player, type Sim } from '../sim';
import { rungOf } from '../rung';
import { SOURCE } from '../tally';
import { addZone } from '../units';
import { SHAKEN } from './limits';
import { own } from './heavy';
import { MOST, beatOf, daze, later, mark, marked, radiusOf, setBeat, show, splash, strip, unmark } from './toolbox';
import type { Due, Strike, WeaponLevels } from './types';
import { rulesOf } from './index';

/** Kinds of the form events */
export const MONO = { line: 1, tied: 2, burnout: 3 } as const;
export const TWIN = { tie: 1, snap: 2 } as const;
export const LONG = { boom: 1, fire: 2 } as const;
/** The same for all three: the wire has turned and hits again. For sim.due the mode of the strike comes on top, for the event it is n. */
export const BACK = 32;
/** Bits of the mode: a strike that goes all around, one that ties everybody together, and one that stays */
export const ROUND = 4, TYING = 16, STAYING = 16;

// ── The funnel ───────────────────────────────────────────────────

/** How far a wire reaches in these hands, from the middle of whoever holds it. The rules, the looks and computer players all ask here, so whoever makes it longer does that with `stretch` of their kit. */
export const reachOf = (p: Player, def: WeaponDef): number => def.range! * (KITS[p.char]?.stretch?.(p) ?? 1) + PLAYER_RADIUS;
/** So the funnel of a swing gets as long as that */
const stretched = (s: Strike): void => { s.def.range = reachOf(s.p, s.def) - PLAYER_RADIUS; };
/** How far it gets in this direction before a truck or a wall stops it */
export function clear(sim: Sim, x: number, y: number, a: number, reach: number): number {
  let far = reach;
  while (far > 24 && !sim.map.lineOfSight(x, y, x + Math.cos(a) * far, y + Math.sin(a) * far)) far -= 12;
  return Math.max(24, far);
}
/** Those of other sides in the funnel of a strike, and how far away they are */
function rivals({ sim, p, def }: Strike): { o: Player; d: number }[] {
  return sim.players.flatMap((o) => {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    const met = o.alive && foes(o, p) && d <= def.range! + PLAYER_RADIUS * 2 && (d <= 34 || Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), p.face)) <= def.arc! / 2) && sim.map.lineOfSight(p.x, p.y, o.x, o.y);
    return met ? [{ o, d }] : [];
  });
}

// ── There and back ───────────────────────────────────────────────

/** Seconds from right to left at this pace: whoever strikes faster has a faster wire, see attack() in render/melee.ts */
function sweepOf(p: Player, slot: 0 | 1, def: WeaponDef): number {
  const wait = p.weaponCd[slot];
  return def.sweep! / (wait > 0 ? Math.min(SWEEP_RATE, Math.max(1, def.cooldown / wait)) : 1);
}
/** dmg: of one of the two hits, with everything that counts at the moment of the press */
function turnsBack({ sim, p, slot, id, tier, def, mode }: Strike, dmg: number): void {
  later(sim, { t: sweepOf(p, slot, def), of: id, tier, kind: BACK | mode, by: p.id, dmg });
}
/** The same funnel again, from where its owner stands and looks by now. Not if they have put it away. */
function comesBack(sim: Sim, { of, tier, kind, by, dmg }: Due): void {
  const p = sim.players[by]!, w = p.weapons[p.active];
  if (!(kind & BACK) || !p.alive || w.id !== of) return;
  const s: Strike = { sim, p, slot: p.active, id: w.id, tier, def: { ...weaponOf(w) }, boost: 1, power: 1, mode: kind & ~BACK, left: 0 };
  const rules = rulesOf(w.id, tier), fires = new Map<number, number>(), burns = sim.players.map((o) => o.burn);
  rules.shape?.(s);
  const hits = sim.sweep(p, s.def, dmg, (s.def.knock * (1 + p.stats.knock / 100)) / 2, SOURCE[w.id], rules.cools ? (z) => { fires.set(z, sim.zburn[z]!); return 1; } : undefined);
  if (hits) show(sim, of, tier, BACK, { x: p.x, y: p.y, a: p.face, n: s.mode, player: p.id });
  if (!rules.cools) return;
  // What the first hit has blown out stays out, and what it has lit burns no longer than it would have
  for (const [z, left] of fires) sim.zburn[z] = left;
  sim.players.forEach((o, n) => { o.burn = burns[n]!; });
}
/** On the other pages: blood where it hits again. Whether it hurt is up to the server. */
function shownAgain(sim: Sim, e: FormEvent): void {
  const p = sim.players[e.player], w = p?.weapons.find((h) => h.id === e.of);
  if (e.kind !== BACK || !p || !w) return;
  const s: Strike = { sim, p, slot: p.active, id: w.id, tier: e.tier, def: { ...weaponOf(w) }, boost: 1, power: 1, mode: e.n, left: 0 };
  rulesOf(w.id, e.tier).shape?.(s);
  sim.sweep(p, s.def, s.def.damage / 2, s.def.knock / 2, SOURCE[w.id]);
}
const there = { shape: stretched, turns: turnsBack, due: comesBack };

/** What the fire of a wire does per second, to zombies or to another player */
const hot = (sim: Sim, p: Player, id: WeaponId, duel = false): number => heat(p, id) * (duel ? 1 : gearScale(sim.wave));
const light = (sim: Sim, z: number, p: Player, id: WeaponId, times = 1): void => ignite(sim, z, BURN[id]!.seconds, hot(sim, p, id) * times, p.id, SOURCE[id], FIRE.spread);
const scorch = (sim: Sim, o: Player, p: Player, id: WeaponId, times = 1): void => scald(o, p, SOURCE[id], BURN[id]!.seconds, hot(sim, p, id, true) * times);
const powerNow = (w: Held): number => levelPower(w.id, rungOf(w));
const ticks = (seconds: number) => Math.round(seconds / TICK);
/** Harder where there is only one, for forms that need a crowd. For shape(). */
const harder = (much: number) => (s: Strike): void => { if (s.sim.arena) s.boost *= much; };
/** Every so many strikes. Sets the bit for that one. */
const nth = (every: number, level: 3 | 4, bit: number) => (s: Strike): void => {
  const n = (beatOf(s.p, s.slot, level) + 1) % every;
  setBeat(s.p, s.slot, level, n);
  if (!n) s.mode |= bit;
};
/** The next strike is the special one */
export const next = (p: Player, slot: 0 | 1, id: 'monowire' | 'twinwire' | 'longwire'): boolean =>
  id === 'monowire' ? beatOf(p, slot, 3) === RIDE.every - 1 : beatOf(p, slot, 4) === (id === 'twinwire' ? TIES.every : BEAM.every) - 1;

// ── Mono-Wire ────────────────────────────────────────────────────

/** Hot Tip: the outermost share of the wire, and how much hotter it burns */
export const TIP = { share: 0.25, heat: 1.6 };
/** Deadline: how far out it lies, as a share of the reach, how wide it is, for how long, and how close somebody has to come. times: looks at it while it lies there */
export const LINE = { at: 0.72, arc: 1.7, lasts: 1, near: 9, every: 0.125 };
/** Merry-Go-Round: every so many strikes go all the way around, there and back */
export const RIDE = { every: 3, arc: Math.PI * 2 };
/** House Arrest: how long somebody is held, and how long until they can be tied again. duel: seconds before DUEL.stun */
export const LEGS = { held: 0.7, free: 2.4, duel: 0.4 };
/** Burnout: share of the burning that is left, all at once. duel: the same there */
export const OUT = { share: 0.35, duel: 0.4 };

/** What a strike has to remember while it goes through everybody */
interface Mind { tips: number[]; lit: number[]; burning: Map<Player, number>; }
const minds = new WeakMap<Strike, Mind>();
const mindOf = (s: Strike): Mind => minds.get(s) ?? minds.set(s, { tips: [], lit: [], burning: new Map() }).get(s)!;

function tip(s: Strike, z: number): number {
  const { sim, p, def } = s;
  if (Math.hypot(sim.zx[z]! - p.x, sim.zy[z]! - p.y) >= (def.range! + PLAYER_RADIUS) * (1 - TIP.share)) mindOf(s).tips.push(z);
  return 1;
}
/** Only afterwards: what is hit has to burn as usual first, and the next levels ask whether it did so before */
function tipped(s: Strike): void {
  const { sim, p, def } = s;
  if (sim.replica) return;
  for (const z of mindOf(s).tips) if (sim.zhp[z]! > 0) light(sim, z, p, 'monowire', TIP.heat);
  for (const { o, d } of rivals(s)) if (d >= (def.range! + PLAYER_RADIUS) * (1 - TIP.share)) scorch(sim, o, p, 'monowire', TIP.heat);
}

/** The line: part of a circle around where its owner stood. a: its middle, r: how far out */
function draw(s: Strike): void {
  const { sim, p, def } = s, r = reachOf(p, def) * LINE.at, tier = own(s.tier, 2);
  show(sim, 'monowire', tier, MONO.line, { x: p.x, y: p.y, a: p.face, n: r, player: p.id, seen: true });
  later(sim, { t: LINE.every, of: 'monowire', tier, kind: MONO.line, by: p.id, x: p.x, y: p.y, dmg: p.face, z: Math.round(r), n: Math.round(LINE.lasts / LINE.every) });
}
function guards(sim: Sim, d: Due): void {
  const p = sim.players[d.by]!, r = d.z, on = (x: number, y: number, wide: number) => Math.abs(Math.hypot(x - d.x, y - d.y) - r) < LINE.near + wide && Math.abs(angleDiff(Math.atan2(y - d.y, x - d.x), d.dmg)) < LINE.arc / 2 && sim.map.lineOfSight(d.x, d.y, x, y);
  sim.forNear(d.x, d.y, r + LINE.near, (z) => { if (on(sim.zx[z]!, sim.zy[z]!, radiusOf(sim, z) * 0.6)) light(sim, z, p, 'monowire'); });
  for (const o of sim.players) if (o.alive && foes(o, p) && on(o.x, o.y, PLAYER_RADIUS)) scorch(sim, o, p, 'monowire');
  if (d.n > 1) later(sim, { ...d, t: LINE.every, n: d.n - 1 });
}

const ride = (s: Strike): void => { if (s.mode & ROUND) s.def.arc = RIDE.arc; };

function tieLegs(s: Strike, z: number): number {
  const { sim, p } = s;
  if (sim.replica || sim.zmarkt[z]! > 0) return 1;
  mark(sim, z, p.id, 'monowire', LEGS.free);
  daze(sim, z, LEGS.held);
  show(sim, 'monowire', own(s.tier, 3), MONO.tied, { x: sim.zx[z]!, y: sim.zy[z]!, n: radiusOf(sim, z), player: p.id });
  return 1;
}

/** Whoever burns already takes all that is left of it at once, and is out then: so the strikes light and blow out in turns */
function burnout(s: Strike, z: number): number {
  const { sim, p } = s, left = sim.zburn[z]! * sim.zbdps[z]!;
  if (sim.replica || left <= 0) return 1;
  mindOf(s).lit.push(z);
  show(sim, 'monowire', s.tier, MONO.burnout, { x: sim.zx[z]!, y: sim.zy[z]!, n: radiusOf(sim, z), player: p.id });
  sear(sim, z, left * OUT.share, p.id, SOURCE.monowire);
  return 1;
}
function remember(s: Strike): void {
  if (!s.sim.replica) for (const o of s.sim.players) if (o.burn > 0 && foes(o, s.p)) mindOf(s).burning.set(o, o.burn * o.burnDps);
}
function goesOut(s: Strike): void {
  const { sim, p } = s, { lit, burning } = mindOf(s);
  if (sim.replica) return;
  for (const z of lit) sim.zburn[z] = 0;
  for (const { o } of rivals(s)) {
    const left = burning.get(o);
    if (!left) continue;
    show(sim, 'monowire', s.tier, MONO.burnout, { x: o.x, y: o.y, n: PLAYER_RADIUS, player: p.id });
    sim.strike(o, p.id, left * OUT.duel, p.x, p.y, { source: SOURCE.monowire, seeping: true });
    o.burn = 0;
  }
}

// ── Twin Mono-Wire ───────────────────────────────────────────────

/** Hot Gossip: the gap the fire jumps, and to how many at a time. duel: how much harder it is where nobody stands close together */
export const GOSSIP = { reach: 34, most: 4, duel: 1.1 };
/** Hands Off: how close somebody has to come, and how often that is looked at */
export const HANDS = { r: 62, every: 0.25 };
/** In It Together: how many at once, for how long, what a death does to the others, as a share of a hit with all of its burning. duel: share of a strike on top where nobody can be tied to anybody */
export const TIES = { every: 4, most: MOST, seconds: 3, share: 0.45, duel: 1.5 };
/** A hit of the twin wires with everything that burns afterwards, as a number of hits */
const WHOLE = 1 + (BURN.twinwire!.dps * BURN.twinwire!.seconds) / WEAPONS.twinwire.damage;

function handsOff(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot || p.aside || sim.tick % ticks(HANDS.every)) return;
  sim.forNear(p.x, p.y, HANDS.r, (z) => { if (sim.map.lineOfSight(p.x, p.y, sim.zx[z]!, sim.zy[z]!)) light(sim, z, p, 'twinwire'); });
  for (const o of sim.players) if (o.alive && foes(o, p) && Math.hypot(o.x - p.x, o.y - p.y) < HANDS.r + PLAYER_RADIUS) scorch(sim, o, p, 'twinwire');
}
function tie(s: Strike, z: number): number {
  const { sim, p } = s, { tips } = mindOf(s);
  if (!(s.mode & TYING) || sim.replica || tips.length >= TIES.most || sim.zhp[z]! <= 0) return 1;
  unmark(sim, z);
  mark(sim, z, p.id, 'twinwire', TIES.seconds);
  const last = tips.at(-1);
  if (last !== undefined) link(sim, s.tier, TWIN.tie, p.id, last, z);
  tips.push(z);
  return 1;
}
/** A wire between two of them, from the one to the other */
function link(sim: Sim, tier: number, kind: number, by: number, from: number, to: number): void {
  const x = sim.zx[from]!, y = sim.zy[from]!, dx = sim.zx[to]! - x, dy = sim.zy[to]! - y;
  show(sim, 'twinwire', tier, kind, { x, y, a: Math.atan2(dy, dx), n: Math.hypot(dx, dy) / 2, player: by });
}
/** One of those tied together has died, and the others feel it. Each of them is free first, so nobody is hurt twice by the same one. */
function snap(sim: Sim, p: Player, slot: 0 | 1, z: number): void {
  if (!marked(sim, z, p.id, 'twinwire')) return;
  unmark(sim, z);
  const w = p.weapons[slot], tier = rungOf(w), dmg = sim.damageOf(p, weaponOf(w).damage * powerNow(w) * WHOLE * TIES.share, 'melee');
  for (let i = 0; i < sim.zn; i++) {
    if (sim.zhp[i]! <= 0 || !marked(sim, i, p.id, 'twinwire')) continue;
    link(sim, tier, TWIN.snap, p.id, z, i);
    sear(sim, i, dmg, p.id, SOURCE.twinwire);
  }
}

// ── Heavy Mono-Wire ──────────────────────────────────────────────

/** Sonic Boom: around the end of the wire */
export const BOOM = { r: 60, stun: 0.5, damage: 0.35, knock: 60, duel: 0.5 };
/** Lighthouse: how long it stays, how often it cuts meanwhile, how wide it is to each side, and the share of a strike every time. duel: of that */
export const BEAM = { every: 4, lasts: 1, gap: 0.2, half: 11, damage: 0.35, duel: 0.5 };
/** Seconds a fire lasts where somebody has burned to death */
export const CAMP = { lasts: ZONES.campfire.life, duel: 1.1 };

/** The very end of the wire, in front of whatever stops it */
const endOf = ({ sim, p }: Strike, reach: number): { x: number; y: number } => {
  const far = clear(sim, p.x, p.y, p.face, reach - 10);
  return { x: p.x + Math.cos(p.face) * far, y: p.y + Math.sin(p.face) * far };
};
const announce = (s: Strike): void => show(s.sim, 'longwire', s.tier, LONG.boom, { ...endOf(s, reachOf(s.p, s.def)), a: s.p.face, player: s.p.id, seen: true });
function boom(s: Strike): void {
  const { sim, p } = s;
  splash(sim, { of: 'longwire', by: p.id, ...endOf(s, s.def.range! + PLAYER_RADIUS), r: BOOM.r, dmg: sim.damageOf(p, s.def.damage * s.boost * s.power * BOOM.damage, 'melee'), knock: BOOM.knock, stun: BOOM.stun, duel: BOOM.duel });
}
function campfire(sim: Sim, p: Player, slot: 0 | 1, z: number): void {
  if (!(sim.zburn[z]! > 0) || sim.zbown[z] !== p.id || sim.zbsrc[z] !== SOURCE.longwire) return;
  addZone(sim, p, 'campfire', sim.zx[z]!, sim.zy[z]!, powerNow(p.weapons[slot]));
  show(sim, 'longwire', rungOf(p.weapons[slot]), LONG.fire, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
}
function stays(s: Strike): void {
  const { sim, p, tier } = s;
  if (s.mode & STAYING) later(sim, { t: BEAM.gap, of: 'longwire', tier, kind: STAYING, by: p.id, n: Math.round(BEAM.lasts / BEAM.gap), dmg: sim.damageOf(p, s.def.damage * s.boost * s.power * BEAM.damage, 'melee') });
}
/** It lies where its owner looks by now, and cuts whoever is in its way */
function beams(sim: Sim, d: Due): void {
  const p = sim.players[d.by]!, w = p.weapons[p.active];
  if (!p.alive || w.id !== 'longwire') return;
  const far = reachOf(p, weaponOf(w));
  strip(sim, { of: 'longwire', by: p.id, x: p.x, y: p.y, a: p.face, long: far, half: BEAM.half, dmg: d.dmg, duel: BEAM.duel, most: Infinity });
  if (d.n > 1) later(sim, { ...d, t: BEAM.gap, n: d.n - 1 });
}

const burns = (id: WeaponId, times = 1) => [BURN[id]!.dps * times, BURN[id]!.seconds] as const;

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  monowire: {
    levels: [
      there,
      {
        purpose: 'reach', preview: { who: 'big', far: 104 }, facts: { burns: burns('monowire', TIP.heat) },
        stats: { range: 150 }, power: 1.05,
        cut: tip, swung: tipped,
        or: {
          purpose: 'safe', preview: { who: 'row', far: 150, ahead: false }, facts: { lasts: LINE.lasts, burns: burns('monowire') },
          stats: { range: 150 }, power: 1.15,
          attack: draw, due(sim, d) { if (d.kind === MONO.line) guards(sim, d); },
        },
      },
      {
        purpose: 'many', preview: { who: 'around', after: 2 }, facts: { often: RIDE.every, arc: RIDE.arc },
        stats: { range: 170 }, power: [1.2, 1.3],
        attack: nth(RIDE.every, 3, ROUND), shape: ride,
        or: {
          purpose: 'safe', preview: { who: 'crowd' }, facts: { stun: LEGS.held, wait: LEGS.free, bosses: LEGS.held * SHAKEN.boss }, duel: { stun: LEGS.duel, wait: null },
          stats: { range: 170 }, power: [1.25, 1.35],
          cut: tieLegs,
          swung(s) { if (!s.sim.replica) for (const { o } of rivals(s)) dazeRival(o, LEGS.duel); },
        },
      },
      {
        purpose: 'one', preview: { after: 1 }, facts: { often: 'burning', shares: OUT.share }, duel: { shares: OUT.duel },
        // Less for the ways with the hot tip: it makes what is blown out hotter, and nothing in between lights it anew
        stats: { range: 190 }, power: [1.2, 1.35, 1.3, 1.35],
        attack: remember, cut: burnout, swung: goesOut, cools: true,
      },
    ],
    replay: shownAgain,
  },
  twinwire: {
    levels: [
      there,
      {
        purpose: 'many', facts: { targets: GOSSIP.most, radius: GOSSIP.reach }, duel: { targets: null, radius: null, hit: GOSSIP.duel },
        stats: { range: 120 }, power: 1.12, catches: GOSSIP, shape(s) { stretched(s); harder(GOSSIP.duel)(s); },
      },
      {
        purpose: 'safe', preview: { who: 'around' }, facts: { radius: HANDS.r, burns: burns('twinwire') },
        stats: { range: 136 }, power: 1.27, carried: handsOff,
      },
      {
        purpose: 'many', preview: { after: 3 }, facts: { often: TIES.every, targets: TIES.most, lasts: TIES.seconds, extra: [1, WHOLE * TIES.share] }, duel: { targets: null, lasts: null, extra: null, hit: TIES.duel },
        stats: { range: 152 }, power: 1.5,
        attack: nth(TIES.every, 4, TYING),
        shape(s) { stretched(s); harder(s.mode & TYING ? GOSSIP.duel * TIES.duel : GOSSIP.duel)(s); },
        cut: tie, reaped: snap,
      },
    ],
    replay: shownAgain,
  },
  longwire: {
    levels: [
      there,
      {
        purpose: 'safe', preview: { who: 'row', far: 130 }, facts: { radius: BOOM.r, stun: BOOM.stun, extra: [1, BOOM.damage], bosses: BOOM.stun * SHAKEN.boss }, duel: { extra: [1, BOOM.damage * BOOM.duel] },
        stats: { range: 280 }, power: 1.25, attack: announce, swung: boom,
      },
      {
        purpose: 'many', preview: { who: 'row', far: 110 }, facts: { often: 'kill', lasts: CAMP.lasts, radius: ZONES.campfire.radius, burns: [ZONES.campfire.damage, BURN.longwire!.seconds] }, duel: { often: null, lasts: null, radius: null, burns: null, hit: CAMP.duel },
        stats: { range: 315 }, power: 1.7, reaped: campfire, shape(s) { stretched(s); harder(CAMP.duel)(s); },
      },
      {
        purpose: 'reach', preview: { who: 'row', far: 110, after: 3 }, facts: { often: BEAM.every, lasts: BEAM.lasts, extra: [Math.round(BEAM.lasts / BEAM.gap), BEAM.damage] }, duel: { extra: [Math.round(BEAM.lasts / BEAM.gap), BEAM.damage * BEAM.duel] },
        stats: { range: 350 }, power: 1.85,
        attack(s) { nth(BEAM.every, 4, STAYING)(s); announce(s); }, swung(s) { boom(s); stays(s); }, due(sim, d) { if (d.kind === STAYING) beams(sim, d); else comesBack(sim, d); },
      },
    ],
    replay: shownAgain,
  },
};
