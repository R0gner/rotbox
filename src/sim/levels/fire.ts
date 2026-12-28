/**
 * Flamethrower, torch, flare gun, sprayer, molotov, dragon cannon, fire dash and inferno. See docs/levels.md.
 *
 * What the weapons count stands in p.beat of their slot, every level with bits of its own (beatOf):
 *   flamer    III ticks that the flame stays blue
 *   torch     III swings since the last breath. IV swings since the last bird
 *   flaregun  IV shots since the last call
 *   sprayer   III shots that are left of the jet
 *   molotov   III bottles since the last tar. IV bottles since the last crate
 *   dragon    III kills since the last shot that came back. IV shots since the last dragon
 */
import { BURN, DUEL, FIRE, UNITS, ZONES, byTier, isBoss, isLoose, abilityPower, levelPower, weaponAt, gearScale, type AbilityId, type WeaponId, type ZoneKind } from '../content';
import { sear } from '../burn';
import { daze as dazeRival, foes } from '../duel';
import { scorch } from '../kits/pyro';
import { PLAYER_RADIUS, TICK, angleDiff, visible, type Player, type PlayerInput, type Sim } from '../sim';
import { rungOf, tierIn } from '../rung';
import { SOURCE } from '../tally';
import { addUnit, addZone, type Zone } from '../units';
import { nth } from './blades';
import { SHAKEN } from './limits';
import { own, runDue, later as soon } from './heavy';
import { MOST, beatOf, daze, later, placeOf, radiusOf, scare, setBeat, shoot, show, splash, type Splash } from './toolbox';
import type { AbilityLevels, Due, Strike, WeaponLevels } from './types';

/** Kinds of the form events */
export const FLAMER = { flare: 1, wall: 2 } as const;
export const TORCH = { drop: 1, breath: 2, bird: 3, brand: 4 } as const;
export const FLARE = { signal: 1, light: 2, call: 3, shadow: 4, impact: 5, spark: 6 } as const;
export const SPRAY = { caramel: 1 } as const;
export const BREW = { family: 1, tar: 2, head: 3, crate: 4 } as const;
export const DRAGON = { coin: 1, ancient: 2, heart: 3, flee: 4 } as const;
export const DASH = { loop: 1, smoke: 2, blast: 3 } as const;
export const SUN = { kindled: 1, back: 2, ash: 3, rise: 4, ray: 5 } as const;

// ── What several of them need ────────────────────────────────────

/** What a hit of this weapon does at its level, or a share of it */
const worth = (sim: Sim, p: Player, id: WeaponId, tier: number, share = 1): number => {
  const def = weaponAt(id, tier);
  return sim.damageOf(p, def.damage * levelPower(id, tier) * share, def.kind === 'melee' ? 'melee' : 'ranged');
};
/** Like the ring of an inferno: grows with the health of the zombies */
const blaze = (sim: Sim, p: Player, damage: number, power: number): number => sim.damageOf(p, damage * power * gearScale(sim.wave), 'other');
const slotOf = (p: Player, id: WeaponId): 0 | 1 => (p.weapons[0].id === id ? 0 : 1);
/** What burning does at most, for the details: damage per second, and for how long */
const burns = (id: WeaponId, longer = 1) => [BURN[id]!.dps, BURN[id]!.seconds * longer] as const;
/** Harder where there is only one, for forms that are of use in a crowd only. For shape(). */
const harder = (much: number) => (s: Strike): void => { if (s.sim.arena) s.boost *= much; };
const ticks = (seconds: number) => Math.round(seconds / TICK);

/** A small explosion: like splash(), but barrels and crates go up as well */
function blast(sim: Sim, s: Splash): void {
  if (sim.replica) return;
  splash(sim, { flame: true, duel: 0.5, ...s });
  for (const b of sim.barrels) if (Math.hypot(b.x - s.x, b.y - s.y) < s.r) { b.hp -= s.dmg; if (!b.keg) b.by = s.by; }
  for (const c of sim.crates) if (Math.hypot(c.x - s.x, c.y - s.y) < s.r) c.hp -= s.dmg;
}
/** Bullet b turns towards whoever is worth it most: the closest one that it has not just hit. Clients do the same. */
function steer(sim: Sim, b: number, range: number, cone: number, turn: number, bonus?: (z: number) => number): void {
  const x = sim.bx[b]!, y = sim.by[b]!, vx = sim.bvx[b]!, vy = sim.bvy[b]!, a = Math.atan2(vy, vx);
  let best = 1e9, off = 0, most = turn;
  const consider = (tx: number, ty: number, d: number, extra: number, limit: number) => {
    const to = angleDiff(Math.atan2(ty - y, tx - x), a), score = d + Math.abs(to) * 60 - extra;
    if (Math.abs(to) < cone && score < best && sim.map.lineOfSight(x, y, tx, ty)) { best = score; off = to; most = limit; }
  };
  sim.forNear(x, y, range, (z, d) => { if (sim.zhp[z]! > 0 && !(sim.zrise[z]! > 0) && !sim.metBy(b, sim.zid[z]!)) consider(sim.zx[z]!, sim.zy[z]!, d, bonus?.(z) ?? 0, turn); });
  const owner = sim.players[sim.bowner[b]!]!;
  for (const o of sim.players) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (visible(o) && foes(o, owner) && d < range && !sim.metBy(b, -(o.id + 1))) consider(o.x, o.y, d, 0, turn * DUEL.seek);
  }
  const by = Math.max(-most, Math.min(most, off)), cos = Math.cos(by), sin = Math.sin(by);
  sim.bvx[b] = vx * cos - vy * sin;
  sim.bvy[b] = vx * sin + vy * cos;
}
/** Where bullet b came down, back out of the wall it may have flown into */
const spotOf = (sim: Sim, b: number) => (sim.map.isSolid(sim.bx[b]!, sim.by[b]!) ? { x: sim.bpx[b]!, y: sim.bpy[b]! } : { x: sim.bx[b]!, y: sim.by[b]! });
const ownZones = (sim: Sim, p: Player, ...kinds: ZoneKind[]): Zone[] => sim.zones.filter((z) => z.owner === p.id && kinds.includes(z.kind));
const near = (z: Zone, x: number, y: number) => Math.hypot(z.x - x, z.y - y);
const without = (sim: Sim, gone: readonly Zone[]) => { sim.zones = sim.zones.filter((z) => !gone.includes(z)); };

// ── Flamethrower ─────────────────────────────────────────────────

/** Bits of the mode: a hotter flame, and the pieces of the wall */
export const BLUE = 4, WALL = 16;
/** Wildfire. damage: share of what a hit of the flames does, every: seconds between two of them. duel: how much hotter the flame is instead */
export const WILDFIRE = { r: 66, every: 0.25, most: 6, damage: 0.8, duel: 1.12 };
/** Fire Lance: how far, how fast, so that it burns as long on its way, and how little it strays */
export const LANCE = { range: 210, speed: 645, spread: 0.13 };
/** Blue Flame. after: seconds on the same one, gap: no longer than this without a hit, stays: ticks that it stays blue */
export const HOT = { after: 1, gap: 0.2, stays: 30, damage: 1.7 };
/** Firewall: how much harder the flames push */
export const FIREWALL = { knock: 13 };
/** Dragon's Lung: what is left in the tank at the very end */
export const LUNG = { pieces: 7, gap: 27, ahead: 26, range: 250, speed: 300, damage: 9, knock: 130, duel: 0.5 };

const flared = new WeakMap<Player, number>();
/** Whoever dies in flames goes up in them */
function wildfire(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  if (by !== p.id || p.active !== slot || !(sim.zburn[z]! > 0) || Math.abs(sim.tick - (flared.get(p) ?? -99)) < ticks(WILDFIRE.every)) return;
  flared.set(p, sim.tick);
  const x = sim.zx[z]!, y = sim.zy[z]!, rung = rungOf(p.weapons[slot]);
  show(sim, 'flamer', own(rung, 2), FLAMER.flare, { x, y, player: p.id });
  splash(sim, { of: 'flamer', by: p.id, x, y, r: WILDFIRE.r, dmg: worth(sim, p, 'flamer', rung, WILDFIRE.damage), most: WILDFIRE.most, fade: 0, flame: true });
}
const targets = new WeakMap<Player, { id: number; since: number; last: number }>();
/** Somebody is in the flames, a player as -(id + 1) */
function heatUp(sim: Sim, b: number, id: number): void {
  const p = sim.players[sim.bowner[b]!]!, t = targets.get(p), now = sim.tick;
  if (!t || now - t.last > ticks(HOT.gap) || now < t.last) { targets.set(p, { id, since: now, last: now }); return; }
  if (t.id !== id) return;
  t.last = now;
  if (now - t.since >= ticks(HOT.after)) setBeat(p, slotOf(p, 'flamer'), 3, HOT.stays);
}
function exhale(s: Strike): void {
  const { sim, p, tier } = s;
  if (s.left !== 1) return;
  show(sim, 'flamer', tier, FLAMER.wall, { x: p.x, y: p.y, a: p.face, player: p.id });
  wall(sim, p.id, tier, p.x, p.y, p.face, worth(sim, p, 'flamer', tier, LUNG.damage * (sim.arena ? LUNG.duel : 1)));
}
/** Pieces of fire side by side that walk on together */
function wall(sim: Sim, by: number, tier: number, x: number, y: number, a: number, dmg: number): void {
  const cx = Math.cos(a), cy = Math.sin(a);
  for (let n = 0; n < LUNG.pieces; n++) {
    const side = (n - (LUNG.pieces - 1) / 2) * LUNG.gap, sx = x + cx * LUNG.ahead - cy * side, sy = y + cy * LUNG.ahead + cx * side;
    if (!sim.map.lineOfSight(x, y, sx, sy)) continue;
    shoot(sim, { of: 'flamer', tier, by, x: sx, y: sy, a, speed: LUNG.speed, range: LUNG.range, dmg, knock: LUNG.knock, pierce: 99, mode: WALL });
  }
}

// ── Torch ────────────────────────────────────────────────────────

/** Bits of the mode: a swing that ends with a breath of fire, one all around, and the one the bird rises from */
export const EATER = 4, WHEEL = 8, PHOENIX = 16;
/** Breadcrumbs: a drop after so many steps. duel: nobody walks into them there */
export const CRUMBS = { every: 60, duel: 1.05 };
/** Branding Iron: how much harder whoever burns is hit. duel: the same for everybody there */
export const BRAND = { damage: 1.5, duel: 1.2 };
export const BREATH = { every: 5, r: 138, half: 0.5, damage: 0.75, knock: 90, duel: 0.5 };
/** Fire Wheel: all the way around */
export const WHEELING = { arc: Math.PI * 2, duel: 1.12 };
export const BIRD = { every: 8, r: 110, lasts: 1.5, reach: 32, damage: 1.5, most: 24, duel: 0.5 };
export const swingsLeft = (p: Player, slot: 0 | 1): number => BREATH.every - 1 - beatOf(p, slot, 3);
export const plumes = (p: Player, slot: 0 | 1): number => beatOf(p, slot, 4);

const steps = new WeakMap<Player, { x: number; y: number; far: number }>();
function drip(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot) return;
  const w = steps.get(p) ?? steps.set(p, { x: p.x, y: p.y, far: 0 }).get(p)!;
  w.far += Math.min(20, Math.hypot(p.x - w.x, p.y - w.y));
  w.x = p.x; w.y = p.y;
  if (w.far < CRUMBS.every) return;
  w.far = 0;
  const rung = rungOf(p.weapons[slot]);
  addZone(sim, p, 'pitch', p.x, p.y, levelPower('torch', rung));
  show(sim, 'torch', own(rung, 2), TORCH.drop, { x: p.x, y: p.y, player: p.id });
}
function brand(s: Strike, z: number): number {
  const { sim, p } = s;
  if (!(sim.zburn[z]! > 0)) return 1;
  show(sim, 'torch', own(s.tier, 2), TORCH.brand, { x: sim.zx[z]!, y: sim.zy[z]!, a: p.face, player: p.id });
  return BRAND.damage;
}
function breathe(s: Strike): void {
  const { sim, p } = s;
  if (!(s.mode & EATER)) return;
  show(sim, 'torch', own(s.tier, 3), TORCH.breath, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
  splash(sim, { of: 'torch', by: p.id, x: p.x, y: p.y, r: BREATH.r, cone: [p.face, BREATH.half], dmg: sim.damageOf(p, s.def.damage * s.boost * s.power * BREATH.damage, 'melee'), fade: 0, knock: BREATH.knock, flame: true, duel: BREATH.duel });
}
/** The bird while it flies. a: where it rose */
interface Bird { from: number; a: number; met: Set<number> }
const birds = new WeakMap<Player, Bird>();
function rise(s: Strike): void {
  const { sim, p } = s;
  if (!(s.mode & PHOENIX) || sim.replica) return;
  birds.set(p, { from: sim.tick, a: p.face, met: new Set() });
  show(sim, 'torch', s.tier, TORCH.bird, { x: p.x, y: p.y, a: p.face, player: p.id });
}
function fly(sim: Sim, p: Player, slot: 0 | 1): void {
  const n = sim.replica ? undefined : birds.get(p);
  if (!n || sim.tick < n.from || sim.tick - n.from > ticks(BIRD.lasts)) return;
  const a = n.a + ((sim.tick - n.from) / ticks(BIRD.lasts)) * Math.PI * 2, x = p.x + Math.cos(a) * BIRD.r, y = p.y + Math.sin(a) * BIRD.r, dmg = worth(sim, p, 'torch', rungOf(p.weapons[slot]), BIRD.damage);
  sim.forNear(x, y, BIRD.reach, (z) => {
    if (n.met.size >= BIRD.most || n.met.has(sim.zid[z]!) || sim.zhp[z]! <= 0) return;
    n.met.add(sim.zid[z]!);
    sim.hurtZombie(z, dmg, Math.cos(a) * 160, Math.sin(a) * 160, p.id, false, true, SOURCE.torch);
  });
  for (const o of sim.players) {
    if (!o.alive || !foes(o, p) || n.met.has(-(o.id + 1)) || Math.hypot(o.x - x, o.y - y) > BIRD.reach + PLAYER_RADIUS) continue;
    n.met.add(-(o.id + 1));
    sim.strike(o, p.id, dmg * BIRD.duel, x, y, { source: SOURCE.torch, knock: 160 });
  }
}

// ── Flare gun ────────────────────────────────────────────────────

/** Bit of the mode: the shot that calls the shells */
export const CALLING = 16;
/** Sparkler: it sticks to whoever is this close to where it comes down, and goes on spraying: how often, how long after one another, share of the shot */
export const SPARKLER = { reach: 34, times: 5, every: 0.25, damage: 0.18, duel: 0.4 };
/** Like Moths. duel: how much hotter it is where nobody runs after a light */
export const MOTHS = { duel: 1.1 };
/** Limelight: so many at once */
export const LIGHTS = { most: 2, duel: 1.1 };
/** New Year's Eve: seconds between two shots, and for one more round */
export const EVE = { cooldown: 0.4, reload: 0.32 };
export const MISSION = { every: 3, shells: 5, first: 0.55, gap: 0.24, warning: 0.45, wide: 62, r: 66, damage: 0.52, duel: 0.2, knock: 220 };

/** The player and the place of a flare that has just come down */
const landed = (sim: Sim, b: number) => ({ p: sim.players[sim.bowner[b]!]!, tier: sim.blevel[b]!, ...spotOf(sim, b) });
function signal(sim: Sim, b: number): void {
  if (sim.replica) return;
  const { p, x, y, tier } = landed(sim, b), u = addUnit(sim, p, 'flare', x, y, 1);
  if (u) u.state = tierIn(tier);
  show(sim, 'flaregun', own(tier, 2), FLARE.signal, { x, y, player: p.id });
}
function illuminate(sim: Sim, b: number): void {
  if (sim.replica) return;
  const { p, x, y, tier } = landed(sim, b), lights = ownZones(sim, p, 'flarelight');
  without(sim, lights.slice(0, Math.max(0, lights.length - LIGHTS.most + 1)));
  addZone(sim, p, 'flarelight', x, y, 1);
  show(sim, 'flaregun', own(tier, 3), FLARE.light, { x, y, player: p.id });
}
/** The one closest to there: a zombie by its id, a player as -(id + 1), 0 for nobody */
function closest(sim: Sim, p: Player, x: number, y: number, reach: number): number {
  let best = reach + 40, id = 0;
  sim.forNear(x, y, reach, (z, d) => { if (d - radiusOf(sim, z) < best && sim.zhp[z]! > 0) { best = d - radiusOf(sim, z); id = sim.zid[z]!; } });
  for (const o of sim.players) { const d = Math.hypot(o.x - x, o.y - y) - PLAYER_RADIUS; if (visible(o) && foes(o, p) && d < Math.min(best, reach)) { best = d; id = -(o.id + 1); } }
  return id;
}
/** Somebody found with closest(), if they are still there */
function target(sim: Sim, id: number): { x: number; y: number; hurt: (by: number, dmg: number, of: WeaponId, duel: number) => void } | null {
  const o = id < 0 ? sim.players[-id - 1] : undefined, z = o ? -1 : placeOf(sim, id);
  if (o) return o.alive ? { x: o.x, y: o.y, hurt: (by, dmg, of, duel) => sim.strike(o, by, dmg * duel, o.x, o.y, { source: SOURCE[of] }) } : null;
  return z < 0 ? null : { x: sim.zx[z]!, y: sim.zy[z]!, hurt: (by, dmg, of) => sim.hurtZombie(z, dmg, 1, 0, by, false, true, SOURCE[of]) };
}
function stick(sim: Sim, b: number): void {
  if (sim.replica) return;
  const { p, x, y, tier } = landed(sim, b), z = closest(sim, p, x, y, SPARKLER.reach);
  if (z) for (let n = 1; n <= SPARKLER.times; n++) later(sim, { t: n * SPARKLER.every, of: 'flaregun', tier, kind: FLARE.spark, by: p.id, z, dmg: worth(sim, p, 'flaregun', tier, SPARKLER.damage) });
}
function spray(sim: Sim, d: Due): void {
  const at = d.kind === FLARE.spark ? target(sim, d.z) : null;
  if (!at) return;
  show(sim, 'flaregun', own(d.tier, 2), FLARE.spark, { x: at.x, y: at.y, player: d.by });
  at.hurt(d.by, d.dmg, 'flaregun', SPARKLER.duel);
}
function call(sim: Sim, b: number): void {
  if (sim.replica || !(sim.bmode[b]! & CALLING)) return;
  const { p, x, y, tier } = landed(sim, b), dmg = worth(sim, p, 'flaregun', tier, MISSION.damage);
  show(sim, 'flaregun', tier, FLARE.call, { x, y, player: p.id });
  for (let n = 0; n < MISSION.shells; n++) {
    const a = n * 2.4 + sim.rng.range(0, 1), d = MISSION.wide * Math.sqrt(n / MISSION.shells), when = MISSION.first + n * MISSION.gap, shell = { of: 'flaregun', tier, by: p.id, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, dmg } as const;
    later(sim, { ...shell, t: when - MISSION.warning, kind: FLARE.shadow });
    later(sim, { ...shell, t: when, kind: FLARE.impact });
  }
}
function shell(sim: Sim, { kind, tier, by, x, y, dmg }: Due): void {
  if (kind !== FLARE.shadow && kind !== FLARE.impact) return;
  show(sim, 'flaregun', tier, kind, { x, y, player: by });
  if (kind === FLARE.impact) blast(sim, { of: 'flaregun', by, x, y, r: MISSION.r, dmg, knock: MISSION.knock, duel: MISSION.duel });
}
export const SHELL = MISSION.warning;

// ── Sprayer ──────────────────────────────────────────────────────

/** Bits of the mode: what lands as caramel, and a jet under pressure */
export const STICKY = 2, JET = 4;
/** Slow Burn: seconds that whoever it hits stays wet. duel: how much hotter it is instead */
export const WET = { seconds: 4, duel: 1.12 };
/** Caramel: every so many shots, and seconds that whoever it hits is stuck */
export const CARAMEL = { every: 10, seconds: 0.5 };
/** Geyser. rest: seconds without a shot, shots: so many of them are the jet, pause: shorter, and what is left of it is gone */
export const GEYSER = { rest: 1, shots: 16, pause: 0.3, range: 2, speed: 1.75, spread: 0.35, damage: 1.45 };
/** Watering Can: streams, the angle between them, how much each strays and what it does. duel: only one of them finds somebody who is alone */
export const CAN = { streams: 3, fan: 0.3, spread: 0.1, damage: 0.45, duel: 0.75 };
/** Hellhound: how far its flames smell somebody, how far to the side, and how fast they turn, every so many ticks */
export const HOUND = { range: 95, cone: 1.2, turn: 0.32, every: 3 };
/** How much pressure there is, 0 to 1 */
export const pressure = (p: Player, slot: 0 | 1): number => beatOf(p, slot, 3) / GEYSER.shots || Math.max(0, Math.min(1, -p.weaponCd[slot] / GEYSER.rest));

function pump(_sim: Sim, p: Player, slot: 0 | 1): void {
  const rest = -p.weaponCd[slot], full = rest >= GEYSER.rest;
  if (full || (rest > GEYSER.pause && beatOf(p, slot, 3) < GEYSER.shots)) setBeat(p, slot, 3, full ? GEYSER.shots : 0);
}
function release(s: Strike): void {
  const left = beatOf(s.p, s.slot, 3);
  if (!left) return;
  s.mode |= JET;
  setBeat(s.p, s.slot, 3, left - 1);
}
function glue(sim: Sim, b: number, z: number): boolean {
  if (!(sim.bmode[b]! & STICKY)) return false;
  daze(sim, z, CARAMEL.seconds);
  show(sim, 'sprayer', own(sim.blevel[b]!, 2), SPRAY.caramel, { x: sim.zx[z]!, y: sim.zy[z]!, player: sim.bowner[b]! });
  return false;
}
function glueRival(sim: Sim, b: number, o: Player): void {
  if (!(sim.bmode[b]! & STICKY)) return;
  dazeRival(o, CARAMEL.seconds);
  show(sim, 'sprayer', own(sim.blevel[b]!, 2), SPRAY.caramel, { x: o.x, y: o.y, player: sim.bowner[b]! });
}

// ── Molotov ──────────────────────────────────────────────────────

/** Bits of the mode: what is in the bottle. Without any it is oil. */
export const TAR = 4, CRATE = 16;
/** Family Size: how far its pool reaches */
export const FAMILY = { r: 102 };
/** Quarterback: how far and how fast */
export const LONG = { range: 500, speed: 640 };
export const PIT = { every: 2 };
/** Headache: how close to the bottle a head has to be, and what it takes on top of the bottle */
export const HEAD = { reach: 30, damage: 1.3, duel: 0.4 };
export const LAST = { every: 3, bottles: 6, gap: 0.13, apart: 44, r: 64, damage: 0.7, knock: 120, pool: 50, life: 3, duel: 0.5 };

function family(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b]! & (TAR | CRATE)) return;
  const { p, x, y, tier } = landed(sim, b), pool = ownZones(sim, p, 'oil').sort((o, q) => near(o, x, y) - near(q, x, y))[0];
  if (!pool) return;
  pool.r = FAMILY.r;
  show(sim, 'molotov', own(tier, 2), BREW.family, { x: pool.x, y: pool.y, n: pool.r, player: p.id });
}
function smash(sim: Sim, b: number): void {
  if (sim.replica) return;
  const { p, x, y, tier } = landed(sim, b), at = target(sim, closest(sim, p, x, y, HEAD.reach));
  if (!at) return;
  show(sim, 'molotov', own(tier, 2), BREW.head, { x: at.x, y: at.y, player: p.id });
  at.hurt(p.id, worth(sim, p, 'molotov', tier, HEAD.damage), 'molotov', HEAD.duel);
}
function pit(sim: Sim, b: number): void {
  if (sim.replica || !(sim.bmode[b]! & TAR)) return;
  const { p, x, y, tier } = landed(sim, b);
  addZone(sim, p, 'tar', x, y, 1);
  show(sim, 'molotov', own(tier, 3), BREW.tar, { x, y, player: p.id });
}
function unload(sim: Sim, b: number): void {
  if (sim.replica || !(sim.bmode[b]! & CRATE)) return;
  const { p, x, y, tier } = landed(sim, b), a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), dmg = worth(sim, p, 'molotov', tier, LAST.damage);
  for (let n = 0; n < LAST.bottles; n++) {
    const d = n * LAST.apart, side = n ? (n % 2 ? 1 : -1) * 20 : 0, tx = x + Math.cos(a) * d - Math.sin(a) * side, ty = y + Math.sin(a) * d + Math.cos(a) * side;
    if (!sim.map.walled(x, y, tx, ty)) later(sim, { t: n * LAST.gap, of: 'molotov', tier, kind: BREW.crate, by: p.id, x: tx, y: ty, dmg, n });
  }
}
function serve(sim: Sim, { kind, tier, by, x, y, dmg, n }: Due): void {
  if (kind !== BREW.crate) return;
  show(sim, 'molotov', tier, BREW.crate, { x, y, n, player: by });
  blast(sim, { of: 'molotov', by, x, y, r: LAST.r, dmg, knock: LAST.knock, duel: LAST.duel });
  const z = addZone(sim, sim.players[by]!, 'oil', x, y, levelPower('molotov', tier));
  if (z && near(z, x, y) < 1 && z.r !== FAMILY.r) { z.r = LAST.pool; z.life = LAST.life; }
}

// ── Dragon cannon ────────────────────────────────────────────────

/** Bit of the mode of the shot that is the dragon itself */
export const ANCIENT = 16;
/** Big Mouth: how wide its shots are. duel: harder, since wide is worth little there */
export const MOUTH = { girth: 22, duel: 1.05 };
/** Heartburn: how much harder the first one is hit. duel: there is only one */
export const HEARTBURN = { damage: 1.7, duel: 1.2 };
/** Hoard: every so many kills a shot. duel: how much harder they are where hardly anybody dies */
export const HOARD = { every: 3, duel: 1.1 };
/** Cold Feet: seconds they run, and how close to a hit. push: in the arena nobody runs */
export const FEAR = { seconds: 1.2, r: 70, push: 1.8 };
export const WYRM = { every: 6, seconds: 2, speed: 340, range: 280, cone: 2.2, turn: 0.15, damage: 0.8 };

function hoard(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  if (by !== p.id || p.aside || p.active !== slot) return;
  const kills = beatOf(p, slot, 3) + 1, rung = rungOf(p.weapons[slot]);
  setBeat(p, slot, 3, kills % HOARD.every);
  if (kills < HOARD.every || p.ammo[slot] >= weaponAt('dragon', rung).capacity!) return;
  const x = sim.zx[z]!, y = sim.zy[z]!;
  p.ammo[slot]++;
  show(sim, 'dragon', own(rung, 3), DRAGON.coin, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 3, player: p.id });
}
/** Only the first one a shot meets. sim.bcount of the bullet says whether it had somebody. */
function heartburn(sim: Sim, b: number, z: number): number {
  if (sim.bcount[b]) return 1;
  sim.bcount[b] = 1;
  show(sim, 'dragon', own(sim.blevel[b]!, 2), DRAGON.heart, { x: sim.zx[z]!, y: sim.zy[z]!, player: sim.bowner[b]! });
  return HEARTBURN.damage;
}
/** Everybody close to somebody it hits */
function frighten(sim: Sim, b: number, z: number): boolean {
  sim.forNear(sim.zx[z]!, sim.zy[z]!, FEAR.r, (i) => {
    if (sim.zhp[i]! <= 0 || !isLoose(sim.ztype[i]!)) return;
    if (!(sim.zfear[i]! > 0)) show(sim, 'dragon', own(sim.blevel[b]!, 3), DRAGON.flee, { x: sim.zx[i]!, y: sim.zy[i]!, player: sim.bowner[b]! });
    scare(sim, i, FEAR.seconds);
  });
  return false;
}

// ── Fire dash ────────────────────────────────────────────────────

/** power: factor on the damage of its trail by level, because more and more comes on top of it */
export const TRAIL_POWER = [1, 0.78, 0.63, 0.72, 0.75];
const BOOTS = { r: 88, damage: 4, knock: 240 };
/** Seconds that the feet go on burning. p.after of its slot counts them. */
const FEET = 1.8;
/** gap: how far apart the points are. A loop is closed as soon as a point comes this close to an old one. */
const LOOP = { gap: 22, close: 34, least: 7, area: 2600, damage: 20, most: 14, patch: 70 };
const SMOKE = 40;
const COMET = { turn: 7, wait: 0.2, every: 0.055, gap: 46, r: 58, damage: 6, knock: 120 };

/** The feet steer a comet. Part of the prediction. */
export function bend(p: Player, inp: PlayerInput): void {
  if (p.abilities[0].tier < 5 || Math.hypot(inp.mx, inp.my) < 0.05) return;
  const most = COMET.turn * TICK;
  p.dashA += Math.max(-most, Math.min(most, angleDiff(Math.atan2(inp.my, inp.mx), p.dashA)));
}
interface Point { x: number; y: number }
/** Where the feet have burnt since the last dash. smoke: where the last puff of it was. dashing: the dash itself is still going on */
interface Path { points: Point[]; smoke: Point | null; dashing: boolean }
const paths = new WeakMap<Player, Path>();
function start(sim: Sim, p: Player, tier: number, power: number): void {
  if (tier >= 3) p.after[0] = FEET;
  if (sim.replica) return;
  splash(sim, { of: 'firedash', by: p.id, x: p.x, y: p.y, r: BOOTS.r, dmg: blaze(sim, p, BOOTS.damage, power), knock: BOOTS.knock, flame: true, duel: 0.5 });
  paths.set(p, { points: [{ x: p.x, y: p.y }], smoke: null, dashing: true });
}
/** Even or odd: how often a line to the right crosses the edge */
const inside = (loop: readonly Point[], x: number, y: number): boolean => {
  let within = false;
  loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]!; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) within = !within; });
  return within;
};
function close(sim: Sim, p: Player, tier: number, loop: readonly Point[]): boolean {
  const area = Math.abs(loop.reduce((n, a, i) => { const b = loop[(i + 1) % loop.length]!; return n + a.x * b.y - b.x * a.y; }, 0)) / 2;
  if (area < LOOP.area) return false;
  const x = loop.reduce((n, q) => n + q.x, 0) / loop.length, y = loop.reduce((n, q) => n + q.y, 0) / loop.length, r = Math.max(...loop.map((q) => Math.hypot(q.x - x, q.y - y))), dmg = blaze(sim, p, LOOP.damage, abilityPower(tier));
  show(sim, 'firedash', tier, DASH.loop, { x, y, n: r, player: p.id });
  let hits = 0;
  sim.forNear(x, y, r, (z) => {
    if (hits >= LOOP.most || sim.zhp[z]! <= 0 || !inside(loop, sim.zx[z]!, sim.zy[z]!)) return;
    hits++;
    sim.hurtZombie(z, dmg, 0, 0, p.id, false, true, SOURCE.firedash);
  });
  for (const o of sim.players) if (o.alive && foes(o, p) && inside(loop, o.x, o.y)) sim.strike(o, p.id, dmg * 0.5, x, y, { source: SOURCE.firedash });
  const z = addZone(sim, p, 'trail', x, y, abilityPower(tier) * TRAIL_POWER[tier - 1]!);
  if (z) { z.r = Math.max(z.r, Math.min(LOOP.patch, r * 0.75)); z.life = byTier(ZONES.trail.life, FIRE.trailPerTier, tier); }
  return true;
}
function stepFeet(sim: Sim, p: Player, slot: 0 | 1): void {
  const dashing = p.dash > 0, { tier } = p.abilities[slot];
  if (!dashing && p.after[slot] > 0) p.after[slot] = Math.max(0, p.after[slot] - TICK);
  runDue(sim, p);
  const path = sim.replica ? undefined : paths.get(p);
  if (!path) return;
  if (path.dashing && !dashing) { path.dashing = false; if (tier >= 5) trailOff(sim, p, tier, path.points); }
  if (tier >= 4) swallow(sim, p);
  if (!dashing && p.after[slot] <= 0) { if (!ownZones(sim, p, 'smoke').length) paths.delete(p); return; }
  const last = path.points.at(-1)!;
  if (Math.hypot(p.x - last.x, p.y - last.y) < LOOP.gap) return;
  // The dash lays its own trail, see kits/pyro.ts
  if (!dashing) scorch(sim, p);
  const at = { x: p.x, y: p.y };
  if (tier >= 4 && (!path.smoke || Math.hypot(at.x - path.smoke.x, at.y - path.smoke.y) >= SMOKE)) {
    if (!path.smoke) show(sim, 'firedash', tier, DASH.smoke, { ...at, player: p.id });
    path.smoke = at;
    addZone(sim, p, 'smoke', at.x, at.y, 1);
  }
  path.points.push(at);
  const from = path.points.findIndex((q, i) => i <= path.points.length - 1 - LOOP.least && Math.hypot(q.x - at.x, q.y - at.y) < LOOP.close);
  if (from >= 0 && close(sim, p, tier, path.points.slice(from))) path.points = [at];
}
/** Acid does not get through the smoke */
function swallow(sim: Sim, p: Player): void {
  if (!sim.shots.length) return;
  const smoke = ownZones(sim, p, 'smoke');
  if (smoke.length) sim.shots = sim.shots.filter((s) => {
    if (!smoke.some((z) => near(z, s.x, s.y) < z.r)) return true;
    sim.events.push({ t: 'splash', x: s.x, y: s.y });
    return false;
  });
}
function trailOff(sim: Sim, p: Player, tier: number, points: readonly Point[]): void {
  const dmg = blaze(sim, p, COMET.damage, abilityPower(tier)), at: Point[] = [];
  for (const q of points) if (!at.length || Math.hypot(q.x - at.at(-1)!.x, q.y - at.at(-1)!.y) >= COMET.gap) at.push(q);
  at.forEach((q, n) => soon(sim, p, COMET.wait + n * COMET.every, () => {
    show(sim, 'firedash', tier, DASH.blast, { ...q, n, player: p.id });
    blast(sim, { of: 'firedash', by: p.id, ...q, r: COMET.r, dmg, fade: 0.3, knock: COMET.knock });
  }));
}

// ── Inferno ──────────────────────────────────────────────────────

const KINDLE = { each: 0.05, most: 10, r: 320 };
const STORM = { pulses: 3, every: 0.14, pull: 300, near: 34, damage: 2.5, duel: 0.25 };
const ASHES = { seconds: 2.5 };
const RAYS = { every: 0.25, damage: 7, boss: 0.08, duel: 0.03 };

/** Where the last one went off, how far it got, and until when whoever dies there turns to ash */
const pyres = new WeakMap<Player, { x: number; y: number; r: number; until: number }>();
function kindle(sim: Sim, p: Player, tier: number, power: number): void {
  const nova = sim.replica ? undefined : ownZones(sim, p, 'nova').at(-1);
  if (!nova) return;
  let n = 0;
  sim.forNear(p.x, p.y, KINDLE.r, (z) => { if (n < KINDLE.most && sim.zburn[z]! > 0 && sim.zhp[z]! > 0) n++; });
  nova.life *= 1 + KINDLE.each * n;
  if (n) show(sim, 'inferno', tier, SUN.kindled, { x: p.x, y: p.y, n, player: p.id });
  const { x, y } = nova, wait = nova.life, r = nova.r + ZONES.nova.grow * wait;
  pyres.set(p, { x, y, r, until: sim.tick + ticks(wait + ASHES.seconds) });
  if (tier < 3) return;
  for (let k = 0; k < STORM.pulses; k++) soon(sim, p, wait + k * STORM.every, () => {
    if (!k) show(sim, 'inferno', tier, SUN.back, { x, y, n: r / 2, player: p.id });
    suck(sim, p, x, y, r * (1 - k * 0.2), blaze(sim, p, STORM.damage, power));
  });
}
function suck(sim: Sim, p: Player, x: number, y: number, r: number, dmg: number): void {
  let n = 0;
  sim.forNear(x, y, r, (z, d) => {
    if (n >= MOST || d < STORM.near || sim.zhp[z]! <= 0 || sim.zfly[z]! > 0 || sim.map.walled(x, y, sim.zx[z]!, sim.zy[z]!)) return;
    n++;
    sear(sim, z, dmg, p.id, SOURCE.inferno);
    // As far as it is away, the heavy ones less
    const pull = (STORM.pull * Math.min(1, d / 120) * (radiusOf(sim, z) > 18 ? 0.35 : 1)) / d;
    sim.zkx[z] = (x - sim.zx[z]!) * pull; sim.zky[z] = (y - sim.zy[z]!) * pull;
  });
  for (const o of sim.players) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (o.alive && foes(o, p) && d < r && d > STORM.near) sim.strike(o, p.id, dmg * STORM.duel, 2 * o.x - x, 2 * o.y - y, { source: SOURCE.inferno, knock: STORM.pull });
  }
}
function crumble(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  const at = pyres.get(p), x = sim.zx[z]!, y = sim.zy[z]!, { tier } = p.abilities[slot];
  if (by !== p.id || !at || sim.tick > at.until || Math.hypot(x - at.x, y - at.y) > at.r) return;
  const u = addUnit(sim, p, 'ash', x, y, 1);
  if (!u) return;
  u.state = tier; u.face = sim.zrot[z]!;
  show(sim, 'inferno', tier, SUN.ash, { x: u.x, y: u.y, player: p.id });
}
/** The sun goes where its owner goes, and burns whoever burns already */
function shine(sim: Sim, p: Player, slot: 0 | 1): void {
  runDue(sim, p);
  const sun = sim.replica ? undefined : ownZones(sim, p, 'sun')[0];
  if (!sun) return;
  sun.x = p.x; sun.y = p.y;
  if (sim.tick % ticks(RAYS.every)) return;
  let best: number = sun.r, z = -1, who: Player | null = null;
  sim.forNear(p.x, p.y, sun.r, (i, d) => { if (d < best && sim.zburn[i]! > 0 && sim.zhp[i]! > 0 && sim.map.lineOfSight(p.x, p.y, sim.zx[i]!, sim.zy[i]!)) { best = d; z = i; } });
  for (const o of sim.players) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (visible(o) && foes(o, p) && o.burn > 0 && d < best) { best = d; who = o; } }
  if (z < 0 && !who) return;
  const { tier } = p.abilities[slot], x = who ? who.x : sim.zx[z]!, y = who ? who.y : sim.zy[z]!, dmg = blaze(sim, p, RAYS.damage, abilityPower(tier));
  show(sim, 'inferno', tier, SUN.ray, { x, y, player: p.id });
  if (who) sim.strike(who, p.id, dmg * RAYS.duel, p.x, p.y, { source: SOURCE.inferno });
  else sear(sim, z, dmg * (isBoss(sim.ztype[z]!) ? RAYS.boss : 1), p.id, SOURCE.inferno);
}

// ─────────────────────────────────────────────────────────────────

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  flamer: {
    levels: [
      {},
      {
        purpose: 'many', facts: { often: 'kill', radius: WILDFIRE.r, targets: WILDFIRE.most, extra: [1, WILDFIRE.damage], burns: burns('flamer') }, duel: { often: null, radius: null, targets: null, extra: null, burns: null, hit: WILDFIRE.duel },
        power: 1.26, reaped: wildfire, shape: harder(WILDFIRE.duel),
        or: { purpose: 'reach', facts: { reach: LANCE.range }, stats: { range: LANCE.range, speed: LANCE.speed, spread: LANCE.spread }, power: 1.2 },
      },
      {
        purpose: 'one', preview: { seconds: 3 }, facts: { wait: HOT.after, hit: HOT.damage },
        power: [1.41, 1.34],
        hit(sim, b, z) { heatUp(sim, b, sim.zid[z]!); return false; },
        meets(sim, b, o) { heatUp(sim, b, -(o.id + 1)); },
        carried(_sim, p, slot) { const left = beatOf(p, slot, 3); if (left) setBeat(p, slot, 3, left - 1); },
        attack(s) { if (beatOf(s.p, s.slot, 3)) s.mode |= BLUE; },
        shape(s) { if (s.mode & BLUE) s.boost *= HOT.damage; },
        or: { purpose: 'safe', facts: { push: FIREWALL.knock }, power: [1.48, 1.46], shape(s) { s.def.knock *= FIREWALL.knock; } },
      },
      { purpose: 'many', preview: { rounds: 40 }, facts: { often: 'last', extra: [1, LUNG.damage], reach: LUNG.range }, duel: { extra: [1, LUNG.damage * LUNG.duel] }, power: [1.41, 1.33, 1.55, 1.48], attack: exhale },
    ],
    replay(sim, e) { if (e.kind === FLAMER.wall) wall(sim, Math.max(0, e.player), e.tier, e.x, e.y, e.a, 0); },
  },
  torch: {
    levels: [
      {},
      {
        purpose: 'move', facts: { often: 'walking', radius: ZONES.pitch.radius, lasts: ZONES.pitch.life, burns: burns('torch') }, duel: { hit: CRUMBS.duel },
        power: 1.3, carried: drip, shape: harder(CRUMBS.duel),
        or: { purpose: 'one', facts: { often: 'burning', hit: BRAND.damage }, duel: { often: null, hit: BRAND.duel }, power: 1.09, cut: brand, shape: harder(BRAND.duel) },
      },
      {
        purpose: 'reach', preview: { after: 3 }, facts: { often: BREATH.every, extra: [1, BREATH.damage], reach: BREATH.r }, duel: { extra: [1, BREATH.damage * BREATH.duel] },
        power: [1.4, 1.16], attack(s) { nth(s, 3, BREATH.every, EATER); }, swung: breathe,
        or: {
          purpose: 'many', preview: { who: 'around' }, facts: { arc: WHEELING.arc }, duel: { hit: WHEELING.duel }, stats: { arc: WHEELING.arc },
          power: [1.39, 1.1], attack(s) { s.mode |= WHEEL; }, shape: harder(WHEELING.duel),
        },
      },
      {
        purpose: 'many', preview: { who: 'around', after: 7 }, facts: { often: BIRD.every, extra: [1, BIRD.damage], targets: BIRD.most, reach: BIRD.r + BIRD.reach }, duel: { extra: [1, BIRD.damage * BIRD.duel], targets: null },
        power: [1.62, 1.38, 1.62, 1.31], attack(s) { nth(s, 4, BIRD.every, PHOENIX); }, swung: rise, carried: fly,
      },
    ],
  },
  flaregun: {
    levels: [
      {},
      {
        purpose: 'safe', preview: { who: 'crowd', seconds: 3 }, facts: { lasts: UNITS.flare.life, bosses: 'none' }, duel: { lasts: null, hit: MOTHS.duel },
        power: 1.2, ends: signal, shape: harder(MOTHS.duel),
        or: { purpose: 'one', facts: { extra: [SPARKLER.times, SPARKLER.damage], targets: 1, lasts: SPARKLER.times * SPARKLER.every }, duel: { extra: [SPARKLER.times, SPARKLER.damage * SPARKLER.duel], targets: null }, power: 1.12, ends: stick, due: spray },
      },
      {
        purpose: 'many', facts: { weak: ZONES.flarelight.exposes, radius: ZONES.flarelight.radius, lasts: ZONES.flarelight.life }, duel: { weak: null, radius: null, lasts: null, hit: LIGHTS.duel },
        power: [1.41, 1.28], ends: illuminate, shape: harder(LIGHTS.duel),
        or: { purpose: 'speed', facts: { rate: 1 }, stats: { cooldown: EVE.cooldown, reload: EVE.reload }, power: [1.45, 1.28] },
      },
      {
        purpose: 'many', preview: { after: 2, seconds: 3 }, facts: { often: MISSION.every, extra: [MISSION.shells, MISSION.damage], radius: MISSION.r }, duel: { extra: [MISSION.shells, MISSION.damage * MISSION.duel] },
        power: [1.43, 1.36, 1.42, 1.29], attack(s) { nth(s, 4, MISSION.every, CALLING); }, ends: call, due: shell,
      },
    ],
  },
  sprayer: {
    levels: [
      {},
      {
        purpose: 'one', facts: { burns: burns('sprayer', FIRE.wet) }, duel: { burns: null, hit: WET.duel },
        power: 1.28, hit(sim, _b, z) { sim.zwet[z] = WET.seconds; return false; }, shape: harder(WET.duel),
        or: {
          purpose: 'safe', preview: { who: 'crowd', after: 6 }, facts: { often: CARAMEL.every, stun: CARAMEL.seconds, bosses: CARAMEL.seconds * SHAKEN.boss }, duel: { bosses: null },
          power: 1.19, attack(s) { nth(s, 2, CARAMEL.every, STICKY); }, hit: glue, meets: glueRival,
        },
      },
      {
        purpose: 'reach', facts: { wait: GEYSER.rest, strikes: GEYSER.shots, hit: GEYSER.damage },
        power: [1.35, 1.4], carried: pump, attack: release,
        shape(s) { if (s.mode & JET) { s.def.range = s.def.range! * GEYSER.range; s.def.speed = s.def.speed! * GEYSER.speed; s.def.spread = s.def.spread! * GEYSER.spread; s.boost *= GEYSER.damage; } },
        or: {
          purpose: 'many', facts: { shots: CAN.streams, hit: CAN.damage }, duel: { hit: CAN.duel }, stats: { pellets: CAN.streams, fan: CAN.fan, spread: CAN.spread },
          power: [1.31, 1.22], shape(s) { s.boost *= s.sim.arena ? CAN.duel : CAN.damage; },
        },
      },
      {
        purpose: 'many', facts: { often: 1, radius: HOUND.range }, power: [1.46, 1.45, 1.44, 1.4],
        fly(sim, b) { if ((sim.tick + b) % HOUND.every === 0) steer(sim, b, HOUND.range, HOUND.cone, HOUND.turn); },
      },
    ],
  },
  molotov: {
    levels: [
      {},
      {
        purpose: 'many', facts: { radius: FAMILY.r, lasts: ZONES.oil.life, burns: [ZONES.oil.damage, BURN.molotov!.seconds] }, power: 1.23, ends: family,
        or: { purpose: 'reach', preview: { far: 240 }, facts: { reach: LONG.range }, stats: { range: LONG.range, speed: LONG.speed }, power: 1.34 },
      },
      {
        purpose: 'safe', preview: { who: 'crowd', after: 1 }, facts: { often: PIT.every, slow: ZONES.tar.slow, radius: ZONES.tar.radius, lasts: ZONES.tar.life },
        power: [1.83, 2.15], attack(s) { nth(s, 3, PIT.every, TAR); }, ends: pit, dry: (sim, b) => !!(sim.bmode[b]! & TAR),
        or: { purpose: 'one', facts: { extra: [1, HEAD.damage], targets: 1 }, duel: { extra: [1, HEAD.damage * HEAD.duel], targets: null }, power: [1.22, 1.35], ends: smash },
      },
      {
        purpose: 'many', preview: { after: 2 }, facts: { often: LAST.every, strikes: LAST.bottles, extra: [LAST.bottles, LAST.damage], radius: LAST.r }, duel: { extra: [LAST.bottles, LAST.damage * LAST.duel] },
        power: [2.09, 2.2, 1.45, 1.57], attack(s) { nth(s, 4, LAST.every, CRATE); }, ends: unload, due: serve, dry: (sim, b) => !!(sim.bmode[b]! & CRATE),
      },
    ],
  },
  dragon: {
    levels: [
      {},
      {
        purpose: 'many', facts: { radius: MOUTH.girth }, duel: { hit: MOUTH.duel }, stats: { girth: MOUTH.girth }, power: 1.24, shape: harder(MOUTH.duel),
        or: { purpose: 'one', facts: { hit: HEARTBURN.damage, targets: 1 }, duel: { hit: HEARTBURN.duel, targets: null }, stats: { girth: 11 }, power: 1.1, wounds: heartburn, shape: harder(HEARTBURN.duel) },
      },
      {
        purpose: 'speed', facts: { kills: HOARD.every }, duel: { kills: null, hit: HOARD.duel }, power: [1.47, 1.32], reaped: hoard, shape: harder(HOARD.duel),
        or: { purpose: 'safe', facts: { often: 'hit', flees: FEAR.seconds, radius: FEAR.r, bosses: 'none' }, duel: { often: null, flees: null, radius: null, push: FEAR.push }, power: [1.68, 1.47], hit: frighten, shape(s) { if (s.sim.arena) s.def.knock *= FEAR.push; } },
      },
      {
        purpose: 'many', preview: { after: 5, seconds: 3 }, facts: { often: WYRM.every, hit: WYRM.damage, lasts: WYRM.seconds, burns: burns('dragon') }, duel: { hit: null },
        power: [1.72, 1.5, 1.99, 1.72],
        attack(s) { if (nth(s, 4, WYRM.every, ANCIENT)) show(s.sim, 'dragon', s.tier, DRAGON.ancient, { x: s.p.x, y: s.p.y, a: s.p.face, player: s.p.id, seen: true }); },
        shape(s) { if (s.mode & ANCIENT) { s.def.speed = WYRM.speed; s.def.range = WYRM.speed * WYRM.seconds; if (!s.sim.arena) s.boost *= WYRM.damage; } },
        fly(sim, b) { if (sim.bmode[b]! & ANCIENT && (sim.tick + b) % 2 === 0) steer(sim, b, WYRM.range, WYRM.cone, WYRM.turn); },
      },
    ],
  },
};

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  firedash: {
    levels: [
      {},
      { used: start },
      { carried: stepFeet },
      { carried: stepFeet },
      { carried: stepFeet },
    ],
  },
  inferno: {
    levels: [
      {},
      { used: kindle },
      { carried: runDue },
      { reaped: crumble },
      {
        used(sim, p, tier, power) {
          kindle(sim, p, tier, power);
          if (sim.replica) return;
          without(sim, ownZones(sim, p, 'sun'));
          addZone(sim, p, 'sun', p.x, p.y, power);
          show(sim, 'inferno', tier, SUN.rise, { x: p.x, y: p.y, player: p.id });
        },
        carried: shine,
      },
    ],
  },
};
