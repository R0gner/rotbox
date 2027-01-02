/**
 * Bullet time of the gunner: Light Feet, Cut, Freeze Frame, High Noon. While it lasts, time runs slower for everything
 * hostile around its owner, wherever they go. The circles of several gunners do not add up. See docs/levels.md.
 */
import { halt } from '../bosses/digger';
import { MAX_ABILITY_TIER, isBoss, zombieHpScale, type AbilityId } from '../content';
import { daze as stop, foes } from '../duel';
import { SOURCE } from '../tally';
import { PLAYER_RADIUS, TICK, type Player, type Sim } from '../sim';
import { rulesOf } from '.';
import { daze, show } from './toolbox';
import type { AbilityLevels } from './types';
import { hypot } from '../hypot';

export const CALM = {
  /** Seconds it lasts and how far it reaches, level by level */
  seconds: [2.4, 2.5, 2.6, 2.8, 3],
  radius: [190, 210, 230, 255, 280],
  /** px across the edge of the circle within which time comes back bit by bit. With a sharp edge, whatever moves along with its owner there would be slow and fast in turn, with every step */
  rim: 24,
  /** Share of their time that is missing: zombies and acid, and the Box */
  slow: 0.6,
  boss: 0.3,
  /** So much of that is gone once a wave that takes too long has reached its full fury */
  fury: 0.5,
  /** Seconds between two of them, whatever makes abilities recharge faster. The cooldown begins when it is over. */
  rest: 5,
  /** Opponents only feel the beginning */
  duel: { slow: 0.2, seconds: 0.6 },
};
/** III: whoever was charging needs so many seconds until the next try */
const CUT = { again: 1.5 };
/** IV: seconds everybody stands still at the end, opponents before DUEL.stun */
const STILL = { seconds: 0.7, duel: 0.3 };
/** V: share of the lost health that is lost once more, at most so much in the first wave. duel: share of that for opponents */
const NOON = { share: 0.25, most: 120, duel: 0.5 };
/** Kinds of the form events */
export const TIME = { cut: 1, still: 2, noon: 4 } as const;

const at = (list: readonly number[], tier: number) => list[Math.min(MAX_ABILITY_TIER, Math.max(1, tier)) - 1]!;
export const calmRadius = (tier: number): number => at(CALM.radius, tier);
export const calmSeconds = (tier: number, arena = false): number => (arena ? CALM.duel.seconds : at(CALM.seconds, tier));
const tierOf = (p: Player) => p.abilities[0].tier;
const inside = (p: Player, x: number, y: number, more = 0) => hypot(p.x - x, p.y - y) <= calmRadius(tierOf(p)) + more;

/** Everybody around whom time runs slower right now */
export const calms = (sim: { players: readonly Player[] }): Player[] => sim.players.filter((p) => p.alive && p.slowmo > 0);
/** How fast time runs for a zombie of this type at this place, or for acid if left out: 1 = as always */
export function paceAt(calm: readonly Player[], x: number, y: number, fury = 0, type = -1): number {
  let most = 0;
  for (const p of calm) most = Math.max(most, Math.min(1, (calmRadius(tierOf(p)) - hypot(p.x - x, p.y - y)) / CALM.rim + 0.5));
  return most > 0 ? 1 - (isBoss(type) ? CALM.boss : CALM.slow) * (1 - CALM.fury * fury) * most : 1;
}
/** Shooting and walking sideways slow nobody down who has light feet right now */
export const lightFeet = (p: Player): boolean => p.slowmo > 0 && !!rulesOf('bullettime', tierOf(p)).lightFeet;

/** After the ground has slowed everybody down: opponents, for a moment. Server and local games only. */
export function slowOpponents(sim: Sim): void {
  for (const p of calms(sim)) {
    if (calmSeconds(tierOf(p), !!sim.arena) - p.slowmo >= CALM.duel.seconds) continue;
    for (const o of sim.players) if (o.alive && foes(o, p) && inside(p, o.x, o.y, PLAYER_RADIUS)) o.slow = Math.max(o.slow, CALM.duel.slow);
  }
}

/** Not before the rest is over, even if kills have shortened the cooldown since */
export const rested = (p: Player): boolean => p.slowmo <= 0 && p.slowmo > -TICK / 2;

/** Every tick for every player. p.slowmo: above 0 the seconds left, below 0 the rest after it. Part of the prediction. */
export function flow(sim: Sim, p: Player): void {
  if (!p.slowmo) return;
  if (p.slowmo > 0) {
    p.slowmo -= TICK;
    if (p.slowmo <= TICK / 2) {
      p.slowmo = -CALM.rest;
      if (!sim.replica) rulesOf('bullettime', tierOf(p)).over?.(sim, p, tierOf(p));
    }
  } else p.slowmo = Math.min(0, p.slowmo + TICK);
  if (p.abilities[0].id === 'bullettime') p.abilityCd[0] = Math.max(p.abilityCd[0], p.slowmo > 0 ? p.slowmo + CALM.rest : -p.slowmo);
}

/** Whoever is about to charge or in the middle of it stops, and what flies towards the gunner drops */
function cut(sim: Sim, p: Player, tier: number): void {
  if (sim.replica) return;
  const r = calmRadius(tier);
  sim.forNear(p.x, p.y, r, (z) => {
    if (!sim.zstate[z]) return;
    halt(sim, z);
    sim.zcd[z] = Math.max(sim.zcd[z]!, CUT.again);
  });
  sim.shots = sim.shots.filter((s) => {
    if (!inside(p, s.x, s.y)) return true;
    sim.events.push({ t: 'splash', x: s.x, y: s.y });
    return false;
  });
  drop(sim, p, p.x, p.y, r);
  show(sim, 'bullettime', tier, TIME.cut, { x: p.x, y: p.y, player: p.id });
}
/** The shots of opponents end where they are */
function drop(sim: Sim, p: Player, x: number, y: number, r: number): void {
  for (let i = 0; i < sim.bn; i++) {
    const by = sim.players[sim.bowner[i]!];
    if (!by || !foes(by, p) || hypot(sim.bx[i]! - x, sim.by[i]! - y) > r) continue;
    sim.blife[i] = 0;
    sim.bblast[i] = 0;
  }
}
const opponents = (sim: Sim, p: Player): Player[] => sim.players.filter((o) => o.alive && foes(o, p) && inside(p, o.x, o.y, PLAYER_RADIUS));

function still(sim: Sim, p: Player, tier: number): void {
  sim.forNear(p.x, p.y, calmRadius(tier), (z) => daze(sim, z, STILL.seconds));
  for (const o of opponents(sim, p)) stop(o, STILL.duel);
  show(sim, 'bullettime', tier, TIME.still, { x: p.x, y: p.y, player: p.id });
}
function noon(sim: Sim, p: Player, tier: number): void {
  const most = NOON.most * zombieHpScale(sim.wave), source = SOURCE.bullettime;
  show(sim, 'bullettime', tier, TIME.noon, { x: p.x, y: p.y, player: p.id });
  sim.forNear(p.x, p.y, calmRadius(tier), (z) => {
    const lost = Math.min(most, (sim.zmax[z]! - sim.zhp[z]!) * NOON.share);
    if (lost > 0) sim.hurtZombie(z, lost, sim.zx[z]! - p.x, sim.zy[z]! - p.y, p.id, false, false, source);
  });
  for (const o of opponents(sim, p)) {
    const lost = Math.min(NOON.most, (o.stats.maxHp - o.hp) * NOON.share) * NOON.duel;
    if (lost > 0) sim.strike(o, p.id, lost, p.x, p.y, { source, knock: 0 });
  }
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  bullettime: {
    levels: [
      {
        use(sim, p, tier) {
          p.slowmo = calmSeconds(tier, !!sim.arena);
          p.abilityCd[0] = Math.max(p.abilityCd[0], CALM.rest) + p.slowmo;
          sim.fillWeapons(p);
        },
      },
      { lightFeet: true },
      { used: cut },
      { over: still },
      { over(sim, p, tier) { noon(sim, p, tier); still(sim, p, tier); } },
    ],
    replay(sim, e) { const p = sim.players[e.player]; if (p && e.kind === TIME.cut) drop(sim, p, e.x, e.y, calmRadius(e.tier)); },
  },
};
