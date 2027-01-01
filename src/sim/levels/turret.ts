/** Turret: Flame Tower, Rocket Tower, Storm Tower, Bastion. Each level is a tower of its own. See docs/levels.md. */
import { gearScale, type AbilityId } from '../content';
import { TICK, type FormEvent, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, nearest, type Unit } from '../units';
import { unitLevel } from '.';
import { clay, isClay } from './springplate';
import { chain, shoot, show, splash, thickest } from './toolbox';
import { BUILT, type AbilityLevels } from './types';

/** Kinds of its form events. For gun and rocket a is the direction, which is all a client needs to let them fly. */
export const TURRET = { gun: 1, rocket: 2, build: BUILT, charge: 4, blaze: 5, zap: 6 } as const;
/** Strike.mode of its projectiles */
export const ROCKET = 1, GUN = 2;
/** In the state of a tower next to its level: its flames are burning right now. Clients draw them. */
export const BLAZING = 8;

/** Level I. All damage is multiplied by the power of the ability and keeps up with the wave, see gearScale */
const POP = { damage: 5, every: 0.3, range: 340, spread: 0.05, knock: 50, speed: 900 };
/** The cone: how far, half its angle, how far it sweeps to both sides and how fast it turns. damage: per second. burn: seconds, damage per second */
export const FLAMES = { range: 165, angle: 0.42, sweep: 0.3, turn: 6, every: 6, damage: 4.5, burn: [2, 2.6] as const, most: 4 };
const ROCKETS = { damage: 12, r: 85, every: 2.4, most: 7, range: 430, near: 80, speed: 430, knock: 260, stun: 0.25 };
/** Seconds between two sounds of the flames */
const BREATH = 0.6;
const STORM = { damage: 12.3, every: 1.35, range: 300, jump: 150, most: 5, fade: 0.8, stun: 0.35, last: 9, charge: 0.35 };
const BASTION = {
  gun: { damage: 2.2, every: 0.2, range: 380, speed: 980 },
  flames: { damage: 1.4, burn: [2, 0.8] as const, range: 125 },
  salvo: { damage: 4, shots: 3, every: 4, apart: 0.14 },
  shock: { damage: 4, every: 1.6, reach: 40, most: 3 },
};

type Prey = { x: number; y: number };
const owner = (sim: Sim, u: Unit): Player => sim.players[u.owner]!;
const hurts = (sim: Sim, u: Unit, damage: number, kind: 'ranged' | 'fire' = 'ranged') => sim.damageOf(owner(sim, u), damage * u.power * gearScale(sim.wave), kind);
/** So many ticks apart, and not all towers at the same time */
const beat = (sim: Sim, u: Unit, seconds: number, after = 0) => (sim.tick + u.id * 7) % Math.round(seconds / TICK) === Math.round(after / TICK);
const muzzle = (u: Unit, ahead: number, side = 0) => ({ x: u.x + Math.cos(u.face) * ahead - Math.sin(u.face) * side, y: u.y + Math.sin(u.face) * ahead + Math.cos(u.face) * side });
const look = (u: Unit, to: Prey) => { u.face = Math.atan2(to.y - u.y, to.x - u.x); };
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Whoever a plate of the same tinkerer has thrown into the air comes first, from level IV of the plate on. speed: of the shot, 0 if it is there at once */
const target = (sim: Sim, u: Unit, range: number, speed: number): Prey | null => clay(sim, u, range, speed) ?? nearest(sim, u, u.x, u.y, range);

function pop(sim: Sim, u: Unit): void {
  const at = target(sim, u, POP.range, POP.speed);
  if (!at) return;
  look(u, at);
  if (u.cd > 0) return;
  u.cd = POP.every;
  const { x, y } = muzzle(u, 20);
  sim.spawnBullet(x, y, u.face + sim.rng.range(-POP.spread, POP.spread), POP.speed, 0.5, hurts(sim, u, POP.damage), POP.knock, 0, 0, u.owner, false, false, SOURCE.turret);
  sim.events.push({ t: 'shot', x, y, a: u.face, weapon: 'smg', player: -1 });
}

/** Turns to the closest one, sweeps over the others and burns. True while there is somebody to burn. */
function blaze(sim: Sim, u: Unit, { range, damage, burn }: { range: number; damage: number; burn: readonly [number, number] }): boolean {
  const at = target(sim, u, range, 0), level = unitLevel(sim, u, 'turret');
  u.state = level | (at ? BLAZING : 0);
  if (!at) return false;
  // Only for the ears: the flames themselves are in the state
  if (beat(sim, u, BREATH)) show(sim, 'turret', level, TURRET.blaze, u);
  const want = Math.atan2(at.y - u.y, at.x - u.x) + Math.sin(sim.time * 4 + u.id) * FLAMES.sweep, most = FLAMES.turn * TICK;
  u.face += Math.max(-most, Math.min(most, angle(want - u.face)));
  if ((sim.tick + u.id) % FLAMES.every) return true;
  const seconds = FLAMES.every * TICK;
  splash(sim, {
    of: 'turret', by: u.owner, x: u.x, y: u.y, r: range, cone: [u.face, FLAMES.angle], fade: 0.4, most: FLAMES.most, flame: true,
    dmg: hurts(sim, u, damage * seconds), burn: [burn[0], hurts(sim, u, burn[1], 'fire')],
  });
  return true;
}

function launch(sim: Sim, u: Unit, damage: number, ahead: number, side: number): void {
  const { x, y } = muzzle(u, ahead, side), tier = unitLevel(sim, u, 'turret');
  shoot(sim, { of: 'turret', tier, by: u.owner, x, y, a: u.face, speed: ROCKETS.speed, range: ROCKETS.range, dmg: hurts(sim, u, damage), mode: ROCKET });
  show(sim, 'turret', tier, TURRET.rocket, { x, y, a: u.face });
}
/** Where a rocket is worth most: into the crowd, otherwise at whoever is closest */
const crowd = (sim: Sim, u: Unit): Prey | null => clay(sim, u, ROCKETS.range, ROCKETS.speed) ?? thickest(sim, u.x, u.y, ROCKETS.near, ROCKETS.range, ROCKETS.r) ?? nearest(sim, u, u.x, u.y, ROCKETS.range);

function rockets(sim: Sim, u: Unit): void {
  const at = u.cd <= 0.5 || (sim.tick + u.id) % 15 === 0 ? crowd(sim, u) : null;
  if (!at) return;
  look(u, at);
  if (u.cd > 0) return;
  // One tube after the other
  u.aim = u.aim ? 0 : 1;
  u.cd = ROCKETS.every;
  launch(sim, u, ROCKETS.damage, 20, u.aim ? 6 : -6);
}

/** A rocket hits: on top of whoever was in the way, everybody around gets the damage it carries */
function burst(sim: Sim, b: number): void {
  if (sim.bmode[b] !== ROCKET || sim.replica) return;
  const x = sim.bx[b]!, y = sim.by[b]!;
  sim.events.push({ t: 'explosion', x, y, r: ROCKETS.r, acid: false });
  splash(sim, { of: 'turret', by: sim.bowner[b]!, x, y, r: ROCKETS.r, dmg: sim.bdmg[b]!, knock: ROCKETS.knock, stun: ROCKETS.stun, most: ROCKETS.most });
}

function storm(sim: Sim, u: Unit): void {
  const at = nearest(sim, u, u.x, u.y, STORM.range);
  if (at) look(u, at);
  // It only charges with somebody there, and shows it
  if (!at) { u.cd = Math.max(u.cd, STORM.charge); return; }
  if (u.cd > STORM.charge - TICK && u.cd <= STORM.charge) show(sim, 'turret', 4, TURRET.charge, u);
  if (u.cd > 0) return;
  u.cd = STORM.every;
  strike(sim, u, STORM.damage, STORM.most);
}
function strike(sim: Sim, u: Unit, damage: number, most: number, range = STORM.range): void {
  if (chain(sim, { of: 'turret', by: u.owner, x: u.x, y: u.y, range, jump: STORM.jump, most, fade: STORM.fade, dmg: hurts(sim, u, damage), stun: STORM.stun, first: (z) => isClay(sim, z, u.owner) })) show(sim, 'turret', unitLevel(sim, u, 'turret'), TURRET.zap, u);
}

function bastion(sim: Sim, u: Unit): void {
  const { gun, flames, salvo, shock } = BASTION;
  // Whoever bites it gets a shock
  if (beat(sim, u, shock.every) && nearest(sim, u, u.x, u.y, shock.reach)) strike(sim, u, shock.damage, shock.most, shock.reach);
  // The arena has no crowd to fire a salvo at
  const shots = sim.arena ? 1 : salvo.shots;
  for (let n = 0; n < shots; n++) if (beat(sim, u, salvo.every, n * salvo.apart)) {
    const at = crowd(sim, u), { face } = u;
    if (!at) break;
    look(u, at);
    u.face += (n - (shots - 1) / 2) * 0.14;
    launch(sim, u, salvo.damage, 8, n % 2 ? 17 : -17);
    u.face = face;
  }
  if (blaze(sim, u, flames)) return;
  const at = target(sim, u, gun.range, gun.speed);
  if (!at) return;
  look(u, at);
  if (u.cd > 0) return;
  u.cd = gun.every;
  u.aim = u.aim ? 0 : 1;
  const { x, y } = muzzle(u, 28, u.aim ? 6 : -6), a = u.face + sim.rng.range(-0.04, 0.04);
  shoot(sim, { of: 'turret', tier: 5, by: u.owner, x, y, a, speed: BASTION.gun.speed, range: gun.range + 30, dmg: hurts(sim, u, gun.damage), knock: 40, mode: GUN });
  show(sim, 'turret', 5, TURRET.gun, { x, y, a });
}

function replay(sim: Sim, e: FormEvent): void {
  const by = Math.max(0, e.player);
  if (e.kind === TURRET.gun) shoot(sim, { of: 'turret', tier: 5, by, x: e.x, y: e.y, a: e.a, speed: BASTION.gun.speed, range: BASTION.gun.range + 30, dmg: 0, mode: GUN });
  if (e.kind === TURRET.rocket) shoot(sim, { of: 'turret', tier: e.tier, by, x: e.x, y: e.y, a: e.a, speed: ROCKETS.speed, range: ROCKETS.range, dmg: 0, mode: ROCKET });
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  turret: {
    levels: [
      {
        use(sim, p, tier, power) {
          const u = addUnit(sim, p, 'turret', p.x + Math.cos(p.face) * 34, p.y + Math.sin(p.face) * 34, power);
          if (!u) return;
          u.state = tier;
          show(sim, 'turret', tier, TURRET.build, u);
        },
        act: pop,
      },
      { act: (sim, u) => { blaze(sim, u, FLAMES); } },
      { act: rockets, ends: burst },
      { act: storm, falls: (sim, u) => { strike(sim, u, STORM.damage, STORM.last); } },
      { act: bastion },
    ],
    replay,
  },
};
/** What one tower does in a second to as many as it can reach at once, for the menus: one for the guns, a crowd for everything else */
export function towerDps(tier: number, power: number): number {
  const { gun, salvo } = BASTION, jumps = Array.from({ length: STORM.most }, (_, n) => STORM.fade ** n).reduce((a, b) => a + b, 0);
  const all = [
    POP.damage / POP.every, (FLAMES.damage + FLAMES.burn[1]) * FLAMES.most, (ROCKETS.damage / ROCKETS.every) * ROCKETS.most, (STORM.damage / STORM.every) * jumps,
    gun.damage / gun.every + ((salvo.damage * salvo.shots) / salvo.every) * ROCKETS.most,
  ];
  return all[tier - 1]! * power;
}
export const towerRange = (tier: number): number => [POP.range, FLAMES.range, ROCKETS.range, STORM.range, BASTION.gun.range][tier - 1]!;
/** How far the flames of a level reach */
export const towerFlames = (tier: number): number => (tier > 2 ? BASTION.flames.range : FLAMES.range);
