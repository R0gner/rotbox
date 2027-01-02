/** Allies, structures and effects on the ground. Only the server and local games run this, clients get the result. */
import {
  BURN, CROWDING, FIRE, GNAW, RAISE, UNITS, ZOMBIES, ZONES, isBoss, biteOf, flight, unit, weapon, zombieDamageScale, gearScale, early,
  type AbilityId, type UnitKind, type WeaponId, type ZoneDef, type ZoneKind, WADE,
} from './content';
import { SOURCE } from './tally';
import { KIT_ENDS } from './kits';
import { ignite } from './burn';
import { steadfast } from './kits/shield';
import { foes, passRing, tread } from './duel';
import type { GameMap } from './map';
import type { Prey } from './levels/types';
import { TICK, visible, type Player, type Sim } from './sim';
import { actDog } from './kits/hunter';
import { pickUp } from './kits/medic';
import { finish } from './kits/builder';
import { levelIn, renew, rulesOf, unitLevel } from './levels';
import { climb, climbing } from './levels/undead';
import { slowOpponents } from './levels/bullettime';
import { hypot } from './hypot';

/** A wave that takes too long: furious zombies tear structures down this much faster, so nobody waits it out behind walls */
const FURY_BITE = 25;

export interface Unit {
  id: number; kind: UnitKind; owner: number;
  x: number; y: number; px: number; py: number; face: number;
  hp: number; max: number;
  /** Seconds left, Infinity is stored as 0 in `life` of UNITS and never counts down. For those that drain: seconds that full health lasts. */
  life: number;
  /** Seconds until the next attack */
  cd: number;
  power: number;
  /** What it is doing, for those that have more than one thing to do, and whom it is after */
  state?: number;
  aim?: number;
  /** Health it got back so far, where there is a limit to that */
  mended?: number;
}
export interface Zone {
  kind: ZoneKind; owner: number; x: number; y: number; r: number; life: number; power: number;
  /** What it is doing, for those that do something. 0 to 255, clients know it. */
  n?: number;
  /** Where it was before the last step, for those that move. Only for the picture, clients do not know it. */
  px?: number; py?: number;
}

const strength = (sim: Sim, u: { kind: UnitKind; power: number }) => unit(u.kind).hp * u.power * zombieDamageScale(sim.wave, !!sim.arena);

export function addUnit(sim: Sim, p: Player, kind: UnitKind, x: number, y: number, power: number): Unit | null {
  if (sim.replica) return null;
  const d = unit(kind), own = sim.units.filter((u) => u.owner === p.id && u.kind === kind);
  if (own.length >= d.limit) removeUnit(sim, own[0]!);
  sim.map.collide(x, y, d.radius);
  const max = strength(sim, { kind, power }), at = { x: sim.map.ox, y: sim.map.oy };
  const u: Unit = { id: sim.newUnitId(), kind, owner: p.id, ...at, px: at.x, py: at.y, face: p.face, hp: max, max, life: d.life, cd: 0.4, power };
  sim.units.push(u);
  return u;
}

const STANDING: Record<keyof typeof CROWDING, (sim: Sim, p: Player) => number> = {
  turret: (sim, p) => sim.units.filter((u) => u.owner === p.id && u.kind === 'turret').length,
  springplate: (sim, p) => sim.units.filter((u) => u.owner === p.id && u.kind === 'springplate').length,
  mine: (sim, p) => sim.barrels.filter((b) => b.keg && b.by === p.id).length,
  wall: (sim, p) => sim.units.filter((u) => u.owner === p.id && (u.kind === 'wall' || u.kind === 'site')).length,
  trap: (sim, p) => sim.zones.filter((z) => z.owner === p.id && z.kind === 'spikes').length,
};
/** So many times as long as usual it takes to recharge, because of what this player has already built with it. See CROWDING. */
export function crowding(sim: Sim, p: Player, id: AbilityId | WeaponId): number {
  if (!Object.hasOwn(CROWDING, id)) return 1;
  const kind = id as keyof typeof CROWDING;
  return 1 + CROWDING[kind] * STANDING[kind](sim, p);
}

export function addZone(sim: Sim, p: Player, kind: ZoneKind, x: number, y: number, power: number): Zone | null {
  if (sim.replica) return null;
  const d: ZoneDef = ZONES[kind], z: Zone = { kind, owner: p.id, x, y, r: d.radius, life: d.life, power };
  if (d.burns) {
    const own = sim.zones.filter((o) => o.owner === p.id && (ZONES[o.kind] as ZoneDef).burns);
    const fed = own.find((o) => o.kind === kind && hypot(o.x - x, o.y - y) < d.radius * FIRE.same);
    if (fed) { fed.life = Math.max(fed.life, d.life); fed.power = Math.max(fed.power, power); return fed; }
    // The oldest one goes out, which takes a moment: gone at once it is a hole in the picture
    const lit = own.filter((o) => o.life > FIRE.out);
    if (lit.length >= FIRE.patches) lit[0]!.life = FIRE.out;
  }
  sim.zones.push(z);
  return z;
}

export function removeUnit(sim: Sim, u: Unit): void {
  sim.units = sim.units.filter((o) => o !== u);
  sim.events.push({ t: 'broken', kind: u.kind, x: u.x, y: u.y });
  KIT_ENDS[u.kind]?.(sim, u);
  if (u.kind === 'turret') rulesOf('turret', unitLevel(sim, u, 'turret')).falls?.(sim, u);
}

export function hurtUnit(sim: Sim, u: Unit, damage: number): void {
  if (!sim.replica) u.hp -= damage;
}

/** At the start of a wave: as strong as the wave asks for, with the same share of health */
export function refitUnits(sim: Sim): void {
  sim.units = sim.units.filter((u) => (!unit(u.kind).life || unit(u.kind).becomes) && !unit(u.kind).drains && !sim.players[u.owner]?.gone);
  for (const u of sim.units) { const share = u.hp / u.max; renew(sim, u); u.max = strength(sim, u); u.hp = u.max * share; }
  sim.zones = sim.zones.filter((z) => (ZONES[z.kind] as ZoneDef).stays && !sim.players[z.owner]?.gone);
}

/** The player whose challenge holds a zombie standing there, the closest one if there are several */
export function lurer(sim: Sim, among: readonly Zone[], x: number, y: number): Player | null {
  let best = 1e9, found: Player | null = null;
  for (const z of among) {
    const p = sim.players[z.owner]!;
    if (!visible(p)) continue;
    const dist = hypot(p.x - x, p.y - y);
    if (dist <= z.r && dist < best) { best = dist; found = p; }
  }
  return found;
}
/** Extra armor of a player from their own effects on the ground, or from the banner of a friend */
export const zoneArmor = (sim: Sim, p: Player): number =>
  Math.max(challenged(sim, p), ...sim.zones.filter((z) => z.kind === 'banner' && z.owner !== p.id && beside(sim, z, p)).map((z) => challenged(sim, sim.players[z.owner]!)));
/** Against zombies it is worth as much as is left of the shield of whoever has called */
const challenged = (sim: Sim, p: Player): number =>
  (sim.arena ? 1 : steadfast(p)) * sim.zones.reduce((most, z) => {
    const { armor, source }: ZoneDef = ZONES[z.kind];
    return z.owner === p.id && armor ? Math.max(most, armor + (rulesOf(source, p.abilities.find((a) => a.id === source)?.tier ?? 1).armour?.(sim, p) ?? 0)) : most;
  }, 0);
/** On the side of whoever made it, and within it */
export const beside = (sim: Sim, z: Zone, p: Player): boolean => p.alive && sim.players[z.owner]!.team === p.team && hypot(p.x - z.x, p.y - z.y) <= z.r;

/** The zones that `lurer` looks through: once per step, there may be hundreds of others */
export const challenges = (sim: Sim): Zone[] => sim.zones.filter((z) => (ZONES[z.kind] as ZoneDef).lure);

/** What zombies go for besides the players */
export const baits = (sim: Sim): Unit[] => sim.units.filter((u) => unit(u.kind).bait);

/** Nobody is wider than this against a wall, so that the big ones still fit where they walk */
const WALL_GIRTH = 22;

/** A circle at this place touches the unit, which is a circle or a square */
export function reaches(u: Unit, x: number, y: number, pad: number): boolean {
  const d = unit(u.kind), dx = x - u.x, dy = y - u.y;
  if (!d.block) return hypot(dx, dy) < d.radius + pad;
  return hypot(Math.max(0, Math.abs(dx) - d.block), Math.max(0, Math.abs(dy) - d.block)) < pad;
}

/** The units that are walls, for the path finding and line of sight of the map */
export const walls = (units: readonly Unit[]): Unit[] => units.filter((u) => unit(u.kind).block);

/** The units that somebody can be pushed out of: most are not, and every zombie would look at all of them */
export const solids = (units: readonly Unit[]): readonly Unit[] => units.filter((u) => unit(u.kind).solid);

function outOfSquare(units: readonly Unit[], map: GameMap, u: Unit, half: number, x: number, y: number, radius: number): { x: number; y: number } {
  const dx = x - u.x, dy = y - u.y, nx = Math.max(-half, Math.min(half, dx)), ny = Math.max(-half, Math.min(half, dy));
  const ex = dx - nx, ey = dy - ny, d = hypot(ex, ey);
  if (d >= radius) return { x, y };
  if (d > 0.01) return { x: u.x + nx + (ex / d) * radius, y: u.y + ny + (ey / d) * radius };
  // The middle is inside: the shortest way out that leads neither into the next block of the row nor into an obstacle
  const out = half + radius;
  const ways = [{ x: u.x - out, y }, { x: u.x + out, y }, { x, y: u.y - out }, { x, y: u.y + out }]
    .sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y));
  return ways.find((w) => !map.isSolid(w.x, w.y) && !units.some((o) => o !== u && unit(o.kind).block && reaches(o, w.x, w.y, 1))) ?? ways[0]!;
}

/** Keeps somebody with this radius out of everything solid. player: walks through what only stops zombies. Also part of the prediction. */
export function pushOut(units: readonly Unit[], map: GameMap, x: number, y: number, radius: number, player = false): { x: number; y: number } {
  for (const u of units) {
    const { solid, yields, block: half, radius: size } = unit(u.kind);
    // Every zombie asks this about every wall: most are far away
    if (!solid || (player && yields) || Math.abs(x - u.x) >= size + radius || Math.abs(y - u.y) >= size + radius) continue;
    if (half) { ({ x, y } = outOfSquare(units, map, u, half, x, y, Math.min(WALL_GIRTH, radius))); continue; }
    const dx = x - u.x, dy = y - u.y, d = hypot(dx, dy), min = radius + size;
    if (d < min && d > 0.01) { x = u.x + (dx / d) * min; y = u.y + (dy / d) * min; }
  }
  return { x, y };
}

/** What is in the way of this player: friends walk through a gate */
export const barring = (sim: Sim, p: Player): readonly Unit[] => (sim.units.some((u) => opens(sim, u, p)) ? sim.units.filter((u) => !opens(sim, u, p)) : sim.units);
export const opens = (sim: Sim, u: Unit, p: Player): boolean => u.kind === 'wall' && sim.players[u.owner]?.team === p.team && !!rulesOf('wall', unitLevel(sim, u, 'wall')).gate;

export function stepUnits(sim: Sim): void {
  const scale = zombieDamageScale(sim.wave) * early(sim.rules, 'damage', sim.wave) * (1 + sim.omen.damage / 100) * (1 + FURY_BITE * sim.fury);
  for (const u of sim.units) {
    const d = unit(u.kind), rules = rulesOf(d.source, unitLevel(sim, u, d.source)), bite = scale * (d.source === 'wall' ? GNAW : 1) * (rules.bears?.(sim, u) ?? 1);
    u.px = u.x; u.py = u.y;
    if (d.life) u.life -= TICK;
    u.cd -= TICK;
    // Whoever touches it, bites it
    sim.forNear(u.x, u.y, d.radius * (d.block ? 1.5 : 1) + 2, (i) => {
      if (d.flat || sim.lab?.frozen || sim.zstun[i]! > 0) return;
      if (d.block && !reaches(u, sim.zx[i]!, sim.zy[i]!, Math.min(WALL_GIRTH, ZOMBIES[sim.ztype[i]!]!.radius) + 3)) return;
      u.hp -= (ZOMBIES[sim.ztype[i]!]!.damage * biteOf(sim.omen, sim.ztype[i]!) * bite * (sim.zstate[i] === 2 ? 2 : 1) * TICK) / 0.8;
    });
    ACT[u.kind]?.(sim, u);
  }
  for (const u of sim.units) {
    const { life, source } = unit(u.kind);
    if ((u.hp <= 0 || (life && u.life <= 0)) && !rulesOf(source, unitLevel(sim, u, source)).rises?.(sim, u)) removeUnit(sim, u);
  }
}

/** What the kinds do on their own. Decoys just stand there. */
const ACT: Partial<Record<UnitKind, (sim: Sim, u: Unit) => void>> = {
  turret: (sim, u) => rulesOf('turret', unitLevel(sim, u, 'turret')).act?.(sim, u),
  wall: (sim, u) => rulesOf('wall', unitLevel(sim, u, 'wall')).act?.(sim, u),
  springplate: (sim, u) => rulesOf('springplate', unitLevel(sim, u, 'springplate')).act?.(sim, u),
  pylon: (sim, u) => rulesOf('pylon', unitLevel(sim, u, 'pylon')).act?.(sim, u),
  site: (sim, u) => finish(sim, u),
  dog: (sim, u) => actDog(sim, u),
  packdog: (sim, u) => actDog(sim, u),
  risenWalker: risen,
  risenRunner: risen,
  risenSpitter: risen,
  risenBloater: risen,
  risenBrute: risen,
  colossus: risen,
  hydra: risen,
};

/** Nothing to do before it has climbed out of the ground */
function risen(sim: Sim, u: Unit): void {
  if (climbing(u)) { climb(u); return; }
  u.hp -= (u.max * TICK) / Math.max(TICK, u.life);
  if (u.hp <= 0) return;
  hunt(sim, u);
  // Beside each other instead of in one heap
  let { x, y } = u;
  for (const o of sim.units) {
    if (o === u || ACT[o.kind] !== risen) continue;
    const dx = x - o.x, dy = y - o.y, d = hypot(dx, dy), gap = unit(u.kind).radius + unit(o.kind).radius - d;
    if (gap > 0 && d > 0.01) { x += (dx / d) * gap * 0.2; y += (dy / d) * gap * 0.2; }
  }
  sim.map.collide(x, y, unit(u.kind).radius, true);
  u.x = sim.map.ox; u.y = sim.map.oy;
}

/** px. For less than that nobody takes a step: it is only what is left of a calculation */
export const SLACK = 0.01;

/** Goes to the closest zombie around the owner and attacks it, otherwise stays with the owner */
function hunt(sim: Sim, u: Unit): void {
  const d = unit(u.kind), p = sim.players[u.owner]!, prey = nearest(sim, u, p.x, p.y, d.range!), to = prey ?? p;
  const dist = hypot(to.x - u.x, to.y - u.y), level = unitLevel(sim, u, d.source);
  if (rulesOf(d.source, level).hunts?.(sim, u, prey, dist)) return;
  const gun = d.shoots && weapon(d.shoots), touch = prey ? d.radius + prey.r : 55;
  const close = prey && gun ? gun.range! * RAISE.aimed : touch;
  if (dist > close + SLACK) {
    // As close as it has to be and no closer, or it would take a step and wait for one in turn
    const step = Math.min(dist - close, d.speed! * TICK * (sim.map.wades(u.x, u.y) ? 1 - WADE : 1));
    sim.map.collide(u.x + ((to.x - u.x) / dist) * step, u.y + ((to.y - u.y) / dist) * step, d.radius, true);
    u.x = sim.map.ox; u.y = sim.map.oy;
    u.face = Math.atan2(to.y - u.y, to.x - u.x);
  }
  if (!prey || u.cd > 0 || dist > (gun ? gun.range! * RAISE.aimed : touch) + 8) return;
  // Its end does the damage, see KIT_ENDS
  if (d.bursts) { u.hp = 0; return; }
  u.cd = d.cooldown!;
  if (d.shoots && gun) {
    u.face = Math.atan2(prey.y - u.y, prey.x - u.x);
    const x = u.x + Math.cos(u.face) * d.radius, y = u.y + Math.sin(u.face) * d.radius;
    sim.spawnBullet(x, y, u.face, gun.speed!, flight(gun), sim.damageOf(p, d.damage! * u.power * gearScale(sim.wave), 'other'), gun.knock, 0, 0, u.owner, false, false, SOURCE[d.source], level);
    sim.events.push({ t: 'shot', x, y, a: u.face, weapon: d.shoots, player: -1 });
    return;
  }
  if (prey.i >= 0) sim.hurtZombie(prey.i, sim.damageOf(p, d.damage! * u.power * gearScale(sim.wave), 'other'), Math.cos(u.face) * 60, Math.sin(u.face) * 60, u.owner, false, false, SOURCE[d.source]);
  else sim.strike(sim.players[-prey.i - 1]!, u.owner, d.damage! * u.power, u.x, u.y, { source: SOURCE[d.source], knock: 60 });
}

/** Closest zombie or enemy that this unit can see. i: zombie, or -(player + 1) */
export function nearest(sim: Sim, u: Unit, x: number, y: number, range: number): Prey | null {
  let best = 1e9, found: Prey | null = null;
  const consider = (tx: number, ty: number, r: number, i: number) => {
    const d = hypot(tx - u.x, ty - u.y);
    if (d < best && sim.map.lineOfSight(u.x, u.y, tx, ty)) { best = d; found = { x: tx, y: ty, r, i }; }
  };
  sim.forNear(x, y, range, (i) => consider(sim.zx[i]!, sim.zy[i]!, ZOMBIES[sim.ztype[i]!]!.radius, i));
  for (const o of sim.players) if (visible(o) && foes(o, sim.players[u.owner]!) && hypot(o.x - x, o.y - y) <= range) consider(o.x, o.y, 14, -(o.id + 1));
  return found;
}

/** Damage and slowing of everything on the ground. zslow only lives for this tick, zlit until the players have had their next one. */
export function stepZones(sim: Sim): void {
  for (let i = 0; i < sim.zn; i++) sim.zslow[i] = sim.map.wades(sim.zx[i]!, sim.zy[i]!) ? WADE * (isBoss(sim.ztype[i]!) ? 0.5 : 1) : 0;
  sim.zlit.fill(0, 0, sim.zn);
  for (const p of sim.players) p.slow = 0;
  for (const z of sim.zones) {
    const d: ZoneDef = ZONES[z.kind], p = sim.players[z.owner]!;
    if (!d.stays) z.life -= TICK;
    const tier = levelIn(p, d.source);
    if (rulesOf(d.source, tier).lies?.(sim, z, tier)) continue;
    if (d.heals) { pickUp(sim, z); continue; }
    if (d.grow) { sweepRing(sim, z, p, d); continue; }
    if (d.lure) { z.x = p.x; z.y = p.y; if (!p.alive) z.life = 0; }
    if (d.hastens) for (const o of sim.players) if (o.slow <= 0 && beside(sim, z, o)) o.slow = -d.hastens;
    if (d.damage || d.slow || d.lure) tread(sim, z, d);
    if (d.exposes) sim.forNear(z.x, z.y, z.r, (i) => { sim.zlit[i] = Math.max(sim.zlit[i]!, d.exposes!); });
    const bite = d.damage > 0 && (sim.tick & 7) === 0;
    // A lane or a banner does nothing to them
    if (!d.slow && !bite) continue;
    sim.forNear(z.x, z.y, z.r, (i) => {
      sim.zslow[i] = Math.max(sim.zslow[i]!, isBoss(sim.ztype[i]!) ? d.slow / 2 : d.slow);
      if (bite) z.life -= (d.wear ?? 0) / z.power;
      if (bite && d.burns) ignite(sim, i, BURN[d.source]!.seconds, sim.damageOf(p, d.damage * z.power * gearScale(sim.wave), 'fire'), z.owner, SOURCE[d.source], 1);
      if (bite && !d.burns) sim.hurtZombie(i, sim.damageOf(p, d.damage * z.power * gearScale(sim.wave) * 8 * TICK, 'other'), 0, 0, z.owner, false, false, SOURCE[d.source]);
    });
  }
  sim.zones = sim.zones.filter((z) => z.life > 0);
  slowOpponents(sim);
}

/** The ring grows and hits what it passes on this tick */
function sweepRing(sim: Sim, z: Zone, p: Player, d: ZoneDef): void {
  const from = z.r;
  z.r += d.grow! * TICK;
  passRing(sim, z, d, from);
  sim.forNear(z.x, z.y, z.r, (i, dist) => {
    // What it already reached on the last tick has had its share
    if (dist - ZOMBIES[sim.ztype[i]!]!.radius <= from && from > d.radius) return;
    const a = Math.atan2(sim.zy[i]! - z.y, sim.zx[i]! - z.x);
    sim.hurtZombie(i, sim.damageOf(p, d.damage * z.power * gearScale(sim.wave), 'other'), Math.cos(a) * 120, Math.sin(a) * 120, z.owner, false, true, SOURCE[d.source]);
  });
}

export const UNIT_KINDS = Object.keys(UNITS) as UnitKind[];
export const ZONE_KINDS = Object.keys(ZONES) as ZoneKind[];
