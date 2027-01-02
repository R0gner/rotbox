/**
 * The supply drop: red smoke somewhere far away, a plane, and a moment later a big crate that crushes whoever stands below. It takes
 * the place of the second weapon crate of a wave. What is in it never is rubbish, and there is a heart for everybody. Nobody waits for
 * those who stay where they are: after a while it is gone. Shooting it open and taking the weapon is up to crates.ts. Numbers in SUPPLY
 * in content.ts.
 */
// First, so that whoever imports this file does not turn the order of all the others around
import { PLAYER_RADIUS, TICK, type Player, type Sim } from './sim';
import { CRATES, SUPPLY, ZOMBIES, isBoss, unit, zombieHpScale } from './content';
import { farSpot } from './crates';
import { SOURCE } from './tally';
import { hurtUnit, pushOut, reaches } from './units';
import { hypot } from './hypot';

/** Where the smoke is, and the seconds until the crate comes down there */
export interface Drop { x: number; y: number; t: number }

/** Whether the second weapon crate of this wave comes by plane */
export const byPlane = (sim: Sim): boolean => sim.wave >= SUPPLY.from && sim.rng.next() < SUPPLY.chance;

/** The smoke goes up. In the middle of a place with room on all sides, so that nobody is ever locked in by the crate. */
export function callPlane(sim: Sim): void {
  const at = farSpot(sim, SUPPLY.away, true);
  if (!at) return;
  sim.drop = { ...at, t: SUPPLY.fall };
  sim.events.push({ t: 'supply', ...at, gone: false });
}

/** Once per tick of a wave, never on a client */
export function stepSupply(sim: Sim): void {
  const { drop } = sim;
  if (drop && (drop.t -= TICK) <= 0) { sim.drop = null; comeDown(sim, drop.x, drop.y); }
  sim.crates = sim.crates.filter((c) => {
    if (c.life === undefined || c.hp <= 0 || (c.life -= TICK) > 0) return true;
    sim.events.push({ t: 'supply', x: c.x, y: c.y, gone: true });
    return false;
  });
}

function comeDown(sim: Sim, x: number, y: number): void {
  sim.crates.push({ x, y, hp: SUPPLY.health, kind: 'supply', life: SUPPLY.life });
  sim.events.push({ t: 'crate', kind: 'supply', x, y, open: false });
  // Not with forNear(): the dead of this tick are gone already, and its grid does not know that
  for (let i = 0; i < sim.zn; i++) {
    if (sim.zhp[i]! <= 0 || sim.zrise[i]! > 0) continue;
    const def = ZOMBIES[sim.ztype[i]!]!, dx = sim.zx[i]! - x, dy = sim.zy[i]! - y, d = hypot(dx, dy) || 1;
    if (d > SUPPLY.push + def.radius) continue;
    const kx = (dx / d) * SUPPLY.knock, ky = (dy / d) * SUPPLY.knock;
    if (d > SUPPLY.radius + def.radius) { sim.zkx[i]! += kx * def.push; sim.zky[i]! += ky * def.push; continue; }
    sim.hurtZombie(i, isBoss(sim.ztype[i]!) ? sim.zmax[i]! * SUPPLY.boss : SUPPLY.damage * zombieHpScale(sim.wave), kx, ky, -1, false, false, SOURCE.barrel);
  }
  // What was built there since the smoke went up would only be in the way of whoever wants to get past
  for (const u of sim.units) if (unit(u.kind).solid && reaches(u, x, y, CRATES.body)) hurtUnit(sim, u, u.max * 10);
  for (const p of sim.players) if (p.alive) shoveOut(sim, p, x, y);
}

/** Hurts nobody, but nobody is left below it */
function shoveOut(sim: Sim, p: Player, x: number, y: number): void {
  const d = hypot(p.x - x, p.y - y);
  if (d >= SUPPLY.radius) return;
  const a = d > 1 ? Math.atan2(p.y - y, p.x - x) : p.face, far = Math.max(d, CRATES.body + 1);
  const to = pushOut(sim.units.filter((u) => u.hp > 0), sim.map, x + Math.cos(a) * far, y + Math.sin(a) * far, PLAYER_RADIUS, true);
  sim.map.collide(to.x, to.y, PLAYER_RADIUS);
  p.x = sim.map.ox; p.y = sim.map.oy;
  p.kx = Math.cos(a) * SUPPLY.shove; p.ky = Math.sin(a) * SUPPLY.shove;
}
