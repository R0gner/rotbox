/** Spring Plate: Domino Plate, Quake Plate, Clay Pigeons, Launch Pad. How players fly is in src/sim/flight.ts. See docs/levels.md. */
import { gearScale, SPRING, Z_BRUTE, abilityPower, byTier, isLoose, type AbilityId } from '../content';
import { holdStill } from '../flight';
import type { Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, type Unit } from '../units';
import { unitLevel } from '.';
import { hurl, radiusOf, show, splash, thickest } from './toolbox';
import type { AbilityLevels } from './types';
import { hypot } from '../hypot';

/** Kinds of its form events. throw: n is how many. jump: a player, n is how many ticks it takes. boom: the fireworks, n is their colour. */
export const JUMP = 1;
export const PLATE = { jump: JUMP, throw: 2, burst: 4, land: 5, quake: 6, boom: 7 } as const;
/** In the state of a plate next to its level: the spring is still out. Clients draw it. */
export const SPRUNG = 8;

/** The moment it is put down: everybody within r is thrown out of there. knock and stun: for opponents, who are not thrown */
const BURST = { r: 115, most: 12, out: 190, seconds: 0.45, damage: 9, invuln: 0.35, knock: 620, stun: 0.5 };
/** How far it throws, how many at once, and seconds between two throws */
const FAR = [220, 260, 300, 320, 330], MOST_AT_ONCE = 3, EVERY = 0.75;
/** Seconds in the air by level: up to III over the others, then high enough for the turret, then into the sky */
const AIR = [0.55, 0.55, 0.55, 0.9, 1.15];
/** So many it throws before it is worn out, at level III like everything that goes through byTier: 8, 12, 15, 17, 19. A brute counts as two. */
const USES = { at: 15, perTier: 2 };
/** Whoever comes down hits those below, and is hurt as well */
const FALL = { r: 34, damage: 10, air: 0.35, most: 4 };
const QUAKE = { r: 105, damage: 16, stun: 0.6, knock: 240 };
/** Turrets of the owner do so many times their damage to whoever is in the air */
const CLAY = 2;
/** Opponents lie there for so long, before DUEL.stun */
const PRONE = 0.6;
/** Into the sky, and down again on the thickest crowd within range */
const SKY = { near: 60, range: 430, crowd: 80, spread: 34, r: 85, damage: 11, knock: 200, most: 7 };

export const plateUses = (tier: number): number => Math.round(byTier(USES.at, USES.perTier, tier));
export const plateRange = (tier: number): number => FAR[tier - 1]!;
export const plateAir = (tier: number): number => AIR[tier - 1]!;
export const burstRadius = BURST.r;
export const burstDamage = (power: number): number => BURST.damage * power;

const powerOf = (sim: Sim, by: number, tier: number, damage: number) => sim.damageOf(sim.players[by]!, damage * abilityPower(tier) * gearScale(sim.wave), 'other');
const wear = (u: Unit, tier: number, uses = 1) => {
  const left = u.hp - (u.max / plateUses(tier)) * uses;
  // Without the leftovers of adding decimals, they would be another use
  u.hp = left > u.max * 1e-6 ? left : Math.min(0, left);
};

/** Everybody close by flies away, and the plate stays where it happened */
function burst(sim: Sim, x: number, y: number, by: number, tier: number): void {
  const damage = powerOf(sim, by, tier, BURST.damage);
  let n = 0;
  sim.forNear(x, y, BURST.r, (z, d) => {
    if (n >= BURST.most || sim.zfly[z]! > 0 || sim.map.walled(x, y, sim.zx[z]!, sim.zy[z]!)) return;
    n++;
    const a = Math.atan2(sim.zy[z]! - y, sim.zx[z]! - x), out = Math.max(60, BURST.out - d * 0.5);
    hurl(sim, z, Math.cos(a) * out, Math.sin(a) * out, BURST.seconds, by, tier);
    sim.hurtZombie(z, damage, Math.cos(a), Math.sin(a), by, false, false, SOURCE.springplate);
  });
  for (const o of sim.players)
    if (o.id !== by && o.alive && hypot(o.x - x, o.y - y) < BURST.r + 14 && !sim.map.walled(x, y, o.x, o.y) && o.team !== sim.players[by]!.team)
      sim.strike(o, by, damage, x, y, { source: SOURCE.springplate, knock: BURST.knock, stun: BURST.stun });
}

/** Where everybody flies who is on the plate now */
type Way = (sim: Sim, u: Unit, tier: number) => (z: number) => { dx: number; dy: number };
const ahead: Way = (sim, u, tier) => () => {
  const a = u.face + sim.rng.range(-0.14, 0.14), d = plateRange(tier) * sim.rng.range(0.88, 1.06);
  return { dx: Math.cos(a) * d, dy: Math.sin(a) * d };
};
/** Where most of the others stand, otherwise ahead as before */
const skyward: Way = (sim, u, tier) => {
  const to = thickest(sim, u.x, u.y, SKY.near, SKY.range, SKY.crowd);
  if (!to) return ahead(sim, u, tier);
  const off = () => sim.rng.range(-SKY.spread, SKY.spread);
  return (z) => ({ dx: to.x + off() - sim.zx[z]!, dy: to.y + off() - sim.zy[z]! });
};

function spring(sim: Sim, u: Unit, way: Way): void {
  const tier = unitLevel(sim, u, 'springplate');
  u.state = tier | (u.cd > EVERY - 0.3 ? SPRUNG : 0);
  if (u.cd > 0) return;
  const on: number[] = [];
  sim.forNear(u.x, u.y, SPRING.step - 5, (z) => { if (on.length < MOST_AT_ONCE && !(sim.zair[z]! > 0) && isLoose(sim.ztype[z]!)) on.push(z); });
  if (!on.length) return;
  const to = way(sim, u, tier);
  for (const z of on) {
    const { dx, dy } = to(z);
    if (hurl(sim, z, dx, dy, plateAir(tier), u.owner, tier)) wear(u, tier, sim.ztype[z] === Z_BRUTE ? 2 : 1);
  }
  sprung(sim, u, on.length);
}
function sprung(sim: Sim, u: Unit, n: number): void {
  const tier = unitLevel(sim, u, 'springplate');
  u.cd = EVERY;
  u.state = tier | SPRUNG;
  show(sim, 'springplate', tier, PLATE.throw, { x: u.x, y: u.y, a: u.face, n });
}

/** Zombie z hits those it comes down on, and they fall as well */
function domino(sim: Sim, z: number, by: number, tier: number): void {
  const x = sim.zx[z]!, y = sim.zy[z]!, dmg = powerOf(sim, by, tier, FALL.damage);
  show(sim, 'springplate', tier, PLATE.land, { x, y });
  splash(sim, { of: 'springplate', by, x, y, r: FALL.r + radiusOf(sim, z) - 13, dmg, fade: 0, air: FALL.air, most: FALL.most, skip: sim.zid[z]! });
  sim.hurtZombie(z, dmg, 0, 1, by, false, false, SOURCE.springplate);
}
/** Zombie z was a rocket, and this is the end of it */
function fireworks(sim: Sim, x: number, y: number, by: number, tier: number): void {
  show(sim, 'springplate', tier, PLATE.boom, { x, y, n: sim.rng.int(0, 2) });
  splash(sim, { of: 'springplate', by, x, y, r: SKY.r, dmg: powerOf(sim, by, tier, SKY.damage), knock: SKY.knock, most: SKY.most });
}

/** In the air for a turret of the same tinkerer that has a plate for it */
export const isClay = (sim: Sim, z: number, by: number): boolean => sim.zfly[z]! > 0 && sim.zflytier[z]! >= 4 && sim.zflyby[z] === by;
/**
 * The closest one in the air that this turret can see, and where a shot of this speed meets it: nobody up there can turn aside,
 * and aimed at where it is now every shot would pass behind it. speed 0: the shot is there at once.
 */
export function clay(sim: Sim, u: Unit, range: number, speed: number): { x: number; y: number } | null {
  let best = 1e9, found: { x: number; y: number } | null = null;
  sim.forNear(u.x, u.y, range, (z, d) => {
    if (d >= best || !isClay(sim, z, u.owner) || !sim.map.lineOfSight(u.x, u.y, sim.zx[z]!, sim.zy[z]!)) return;
    best = d;
    found = meet(sim, u, z, speed);
  });
  return found;
}
function meet(sim: Sim, u: Unit, z: number, speed: number): { x: number; y: number } {
  let to = { x: sim.zx[z]!, y: sim.zy[z]! };
  // Three rounds are exact enough. Further than where it comes down it does not fly.
  for (let n = 0; speed && n < 3; n++) {
    const t = Math.min(sim.zfly[z]!, hypot(to.x - u.x, to.y - u.y) / speed);
    to = { x: sim.zx[z]! + sim.zkx[z]! * t, y: sim.zy[z]! + sim.zky[z]! * t };
  }
  return to;
}
/** Factor on the damage to somebody in the air. Fire that still burns on them has the same source, and counts as well. */
export const inTheAir = (sim: Sim, z: number, source: number): number => (source === SOURCE.turret && sim.zflytier[z]! >= 4 ? CLAY : 1);

/** An opponent comes down. Friends do not feel anything. */
function hard(sim: Sim, p: { id: number; team: number; x: number; y: number }, by: number, tier: number): boolean {
  const o = sim.players[p.id]!;
  if (o.team === sim.players[by]?.team) return false;
  if (tier >= 2) sim.strike(o, by, powerOf(sim, by, tier, FALL.damage), p.x, p.y, { source: SOURCE.springplate, knock: 0, stun: tier >= 4 ? PRONE : undefined });
  return true;
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  springplate: {
    levels: [
      {
        use(sim, p, tier, power) {
          // As exact as it travels to the clients, so that they step on it in the same tick
          const x = Math.round(p.x * 25) / 25, y = Math.round(p.y * 25) / 25;
          holdStill(p, x, y);
          p.invuln = Math.max(p.invuln, BURST.invuln);
          show(sim, 'springplate', tier, PLATE.burst, { x, y, a: p.face, player: p.id, seen: true });
          if (sim.replica) return;
          const u = addUnit(sim, p, 'springplate', x, y, power);
          if (u) { u.state = tier | SPRUNG; u.cd = EVERY; }
          burst(sim, x, y, p.id, tier);
        },
        act: (sim, u) => spring(sim, u, ahead),
        trodden: (sim, u) => { if (sim.replica) return; wear(u, unitLevel(sim, u, 'springplate')); sprung(sim, u, 1); },
        lands: (sim, z, _by, tier) => show(sim, 'springplate', tier, PLATE.land, { x: sim.zx[z]!, y: sim.zy[z]! }),
      },
      { lands: domino, touchdown: hard },
      {
        touchdown(sim, p, by, tier) {
          if (hard(sim, p, by, tier)) return;
          const { x, y } = p;
          show(sim, 'springplate', tier, PLATE.quake, { x, y, player: p.id, seen: true });
          splash(sim, { of: 'springplate', by, x, y, r: QUAKE.r, dmg: powerOf(sim, by, tier, QUAKE.damage), stun: QUAKE.stun, knock: QUAKE.knock });
        },
      },
      // What makes it special happens in the turret, see clay() and inTheAir()
      { act: (sim, u) => spring(sim, u, ahead) },
      {
        act: (sim, u) => spring(sim, u, skyward),
        lands(sim, z, by, tier) {
          const x = sim.zx[z]!, y = sim.zy[z]!;
          domino(sim, z, by, tier);
          fireworks(sim, x, y, by, tier);
        },
      },
    ],
  },
};
