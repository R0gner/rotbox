/** Builder: see CHARACTERS in content.ts. The traps are a tool, see tools.ts */
import type { Kit } from './types';
import { HOP, MASON, TRAPS, WALL, ZOMBIES, ZONES, buildSeconds, hopDistance, hopping, trapPower, unit } from '../content';
import { TILE, wallSpot } from '../map';
import { PLAYER_RADIUS, TICK, type Player, type Sim } from '../sim';
import { foreign, glide, planLeap } from '../flight';
import { addUnit, addZone, reaches, type Unit, type Zone } from '../units';

const inside = (o: { x: number; y: number }, x: number, y: number, pad: number) => Math.abs(o.x - x) < TILE / 2 + pad && Math.abs(o.y - y) < TILE / 2 + pad;

/** Nothing is ever built into something solid, a barrel, a crate, a player or another building site */
function free(sim: Sim, x: number, y: number, self?: Unit): boolean {
  if (sim.map.isSolid(x, y)) return false;
  if ([...sim.barrels, ...sim.crates].some((b) => inside(b, x, y, 10))) return false;
  // Who hops over a site comes down somewhere else, so it does not have to wait for them
  if (sim.players.some((p) => p.alive && !(self && hopping(p)) && inside(p, x, y, PLAYER_RADIUS - 1))) return false;
  return !sim.units.some((u) => u !== self && (unit(u.kind).becomes ? inside(u, x, y, 0) : unit(u.kind).solid && reaches(u, x, y, TILE / 2 - 1)));
}

/** Where the next piece of wall would go, and whether it can be built there */
export function plan(sim: Sim, p: Player): { x: number; y: number; ok: boolean } {
  const { x, y } = wallSpot(p.x, p.y, p.face, PLAYER_RADIUS);
  const have = sim.units.filter((u) => u.owner === p.id && (u.kind === 'wall' || u.kind === 'site')).length;
  return { x, y, ok: have < unit('wall').limit && free(sim, x, y) };
}

/**
 * Zombies standing where a block went up are shoved to its far side, or to another one where that is taken:
 * wedged between a block and a truck they would never get out again.
 */
function shove(sim: Sim, x: number, y: number, fx: number, fy: number): void {
  const out = TILE / 2 + 16, sides: [number, number][] = [[fx, fy], [fy, fx], [-fy, -fx], [-fx, -fy]];
  const [dx, dy] = sides.find(([sx, sy]) => !sim.map.isSolid(x + sx * TILE, y + sy * TILE) && !sim.map.isBlocked(x + sx * TILE, y + sy * TILE)) ?? sides[0]!;
  sim.forNear(x, y, TILE / 2, (i) => {
    const zx = sim.zx[i]!, zy = sim.zy[i]!;
    if (Math.abs(zx - x) > TILE / 2 + 8 || Math.abs(zy - y) > TILE / 2 + 8) return;
    sim.map.collide(dx ? x + dx * out : zx, dy ? y + dy * out : zy, 14);
    sim.zx[i] = sim.map.ox;
    sim.zy[i] = sim.map.oy;
  });
}

function besieged(sim: Sim, u: Unit): boolean {
  let found = false;
  sim.forNear(u.x, u.y, unit(u.kind).radius * 1.5, (i) => { found ||= reaches(u, sim.zx[i]!, sim.zy[i]!, ZOMBIES[sim.ztype[i]!]!.radius + 6); });
  return found;
}

/** A building site grows, and becomes a wall when its time is up. Then it waits as long as somebody stands in it. */
export function finish(sim: Sim, u: Unit): void {
  // One piece after the other. One that waits for somebody to step out does not hold up the next.
  if (sim.units.find((o) => o.kind === 'site' && o.owner === u.owner && o.life > TICK * 1.5) !== u && u.life > TICK * 1.5) { u.life += TICK; return; }
  // The damage it takes meanwhile is still missing in the end
  if (u.life > 0) u.hp = Math.min(u.max, u.hp + (u.max * (1 - WALL.begun) * TICK) / (buildSeconds(u.state || 3) - TICK * 2));
  if (u.life > 0) return;
  u.life = TICK;
  if (!free(sim, u.x, u.y, u)) return;
  u.kind = 'wall';
  u.life = 0;
  const cx = Math.cos(u.face), cy = Math.sin(u.face), upright = Math.abs(cx) >= Math.abs(cy);
  shove(sim, u.x, u.y, upright ? Math.sign(cx) || 1 : 0, upright ? 0 : Math.sign(cy));
}

/** How a hop in this direction would go: the ticks in the air and where it ends. null: there is no place to come down. */
export const planHop = (sim: Sim, p: Player, a: number) => planLeap(sim, p, a, { ...HOP, distance: hopDistance(p.abilities[0].tier) });

/** The own traps, and the one somebody stands on: laying one there renews it */
const trapsOf = (sim: Sim, p: Player): Zone[] => sim.zones.filter((z) => z.kind === 'spikes' && z.owner === p.id);
export const underfoot = (sim: Sim, p: Player): Zone | undefined => trapsOf(sim, p).find((z) => Math.hypot(z.x - p.x, z.y - p.y) < z.r);
/** As many as there may be, and none here to renew */
export const trapsFull = (sim: Sim, p: Player): boolean => !underfoot(sim, p) && trapsOf(sim, p).length >= TRAPS;

export const builder: Kit = {
  tools: {
    trap: {
      tap(sim, p, tier) {
        if (trapsFull(sim, p)) return false;
        const power = trapPower(tier), old = underfoot(sim, p);
        if (sim.replica) return true;
        if (!old) { addZone(sim, p, 'spikes', p.x, p.y, power); return true; }
        old.life = ZONES.spikes.life;
        old.power = Math.max(old.power, power);
        return true;
      },
    },
  },
  usable: { hop: (sim, p) => p.form <= 0 && planHop(sim, p, p.dashA) !== null },
  abilities: {
    hop(sim, p) {
      // Half a tick more, so that rounding does not decide when it ends
      p.form = (planHop(sim, p, p.dashA)!.ticks + 0.5) * TICK;
      p.windup = 0;
      p.kx = p.ky = 0;
    },
    wall(sim, p, tier, power) {
      const s = plan(sim, p), u = s.ok ? addUnit(sim, p, 'site', s.x, s.y, power) : null;
      if (!u) return;
      u.life = buildSeconds(tier);
      u.state = tier;
      u.hp = u.max * WALL.begun;
    },
  },
  forms: {
    hop(sim, p) {
      p.form -= TICK;
      p.invuln = Math.max(p.invuln, HOP.invuln);
      ({ x: p.x, y: p.y } = glide(sim, p.x, p.y, p.dashA, HOP.speed, foreign(sim, p)));
      if (p.form > TICK) return;
      p.form = 0;
      sim.events.push({ t: 'touchdown', player: p.id });
    },
  },
  // Mason: what stands close by slowly repairs itself, but not while a zombie is at it
  step(sim, p) {
    if (sim.replica || sim.tick % 15) return;
    for (const u of sim.units)
      if (u.owner === p.id && u.hp < u.max && unit(u.kind).solid && Math.hypot(u.x - p.x, u.y - p.y) < MASON.range && !besieged(sim, u))
        u.hp = Math.min(u.max, u.hp + u.max * MASON.perSecond * TICK * 15);
  },
};
