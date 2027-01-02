/**
 * Players in the air: how a leap goes, and spring plates, which throw whoever walks onto them. All of it is part of the
 * prediction: it depends on the player, the map, barrels and what stands there, which never moves.
 */
import { SPRING, ghost, unit, type UnitKind } from './content';
import { foes } from './duel';
import { posts } from './generator';
import { rulesOf, unitLevel } from './levels';
import { JUMP } from './levels/springplate';
import { show } from './levels/toolbox';
import { TILE } from './map';
import { PLAYER_RADIUS, TICK, moving, type Player, type PlayerInput, type Sim } from './sim';
import { pushOut, type Unit } from './units';
import { hypot } from './hypot';

export interface Leap { speed: number; distance: number; extra: number; least: number }

/** Walls of somebody else are as high as a truck, only the own ones and those of friends can be flown over */
export const foreign = (sim: Sim, p: Player): Unit[] => sim.units.filter((u) => unit(u.kind).block && sim.players[u.owner]?.team !== p.team);

/** Where one tick in the air leads. Trucks, the border and the walls of others are in the way, something low is not. */
export function glide(sim: Sim, x: number, y: number, a: number, speed: number, others: readonly Unit[]): { x: number; y: number } {
  const to = pushOut(others, sim.map, x + Math.cos(a) * speed * TICK, y + Math.sin(a) * speed * TICK, PLAYER_RADIUS);
  sim.map.collide(to.x, to.y, PLAYER_RADIUS, true);
  return { x: sim.map.ox, y: sim.map.oy };
}

/** One can stand there, and no building site is waiting for the place to be left */
function firm(sim: Sim, x: number, y: number): boolean {
  const pad = TILE / 2 + PLAYER_RADIUS - 1;
  if ([...sim.barrels, ...sim.crates, ...posts(sim)].some((b) => hypot(b.x - x, b.y - y) < PLAYER_RADIUS * 2)) return false;
  if (sim.units.some((u) => unit(u.kind).becomes && Math.abs(u.x - x) < pad && Math.abs(u.y - y) < pad)) return false;
  sim.map.collide(x, y, PLAYER_RADIUS - 0.1);
  if (sim.map.ox !== x || sim.map.oy !== y) return false;
  const out = pushOut(sim.units, sim.map, x, y, PLAYER_RADIUS - 0.1);
  return out.x === x && out.y === y;
}

/** How a leap in this direction would go: the ticks in the air and where it ends. null: there is no place to come down. */
export function planLeap(sim: Sim, p: Player, a: number, { speed, distance, extra, least }: Leap): { ticks: number; x: number; y: number } | null {
  const step = speed * TICK, usual = Math.round(distance / step), most = usual + Math.round(extra / step);
  const others = foreign(sim, p), way: { x: number; y: number }[] = [];
  let at = { x: p.x, y: p.y };
  while (way.length < most) {
    const next = glide(sim, at.x, at.y, a, speed, others);
    // Straight against something: there it ends
    if (hypot(next.x - at.x, next.y - at.y) < step * 0.3) break;
    way.push(next);
    at = next;
  }
  const good = (n: number) => { const to = way[n - 1]; return !!to && hypot(to.x - p.x, to.y - p.y) >= least && firm(sim, to.x, to.y); };
  const last = Math.min(usual, way.length);
  // A little further is better than coming down in front of the wall
  for (let n = last; n <= way.length; n++) if (good(n)) return { ticks: n, ...way[n - 1]! };
  for (let n = last - 1; n > 0; n--) if (good(n)) return { ticks: n, ...way[n - 1]! };
  return null;
}

const PLATE: UnitKind = 'springplate';
const underfoot = (sim: Sim, p: Player): Unit | undefined => sim.units.find((u) => u.kind === PLATE && hypot(u.x - p.x, u.y - p.y) < SPRING.step);

/**
 * This place has to be left before a plate throws the player. A place and not a plate, because the plate somebody has just put
 * down is not known in their own browser until the server has answered.
 */
export function holdStill(p: Player, x: number, y: number): void { p.spotX = x; p.spotY = y; }

/** A plate throws whoever walks onto it: friends where they walk, opponents not as far, and where its owner was aiming */
function board(sim: Sim, p: Player, walk: number): boolean {
  if ((p.spotX || p.spotY) && hypot(p.x - p.spotX, p.y - p.spotY) > SPRING.left) holdStill(p, 0, 0);
  if (p.fly < 0 || p.spotX || p.spotY || !p.moving || moving(p) || ghost(p) || p.form > 0 || p.sling > 0 || p.storm > 0 || p.mend > 0) return false;
  const u = underfoot(sim, p), by = u && sim.players[u.owner];
  if (!u || !by) return false;
  const foe = foes(by, p), a = foe ? u.face : walk, way = planLeap(sim, p, a, foe ? { ...SPRING, ...SPRING.foe } : SPRING);
  if (!way) return false;
  const tier = unitLevel(sim, u, 'springplate');
  // Half a tick more, so that rounding does not decide when it ends
  p.fly = (way.ticks + 0.5) * TICK;
  p.flyOf = by.id * 8 + tier;
  p.dashA = a;
  p.windup = p.charge = p.kx = p.ky = 0;
  show(sim, 'springplate', tier, JUMP, { x: u.x, y: u.y, a, n: way.ticks, player: p.id, seen: true });
  if (foe) rulesOf('springplate', tier).trodden?.(sim, u);
  return true;
}

/** One tick of a player on or over the plates. True while they are in the air, where they can do nothing else. */
export function stepFlight(sim: Sim, p: Player, inp: PlayerInput, walk: number): boolean {
  if (p.fly < 0) p.fly = p.fly > -TICK * 1.5 ? 0 : p.fly + TICK;
  if (p.fly <= 0 && !board(sim, p, walk)) return false;
  const by = sim.players[p.flyOf >> 3], foe = !!by && foes(by, p);
  p.fly -= TICK;
  // What is pressed in the air counts on landing, if it is still held then
  p.buttons = inp.buttons & p.buttons;
  if (!foe) p.invuln = Math.max(p.invuln, SPRING.invuln);
  ({ x: p.x, y: p.y } = glide(sim, p.x, p.y, p.dashA, SPRING.speed, foreign(sim, p)));
  if (p.fly > TICK) return true;
  p.fly = -(foe ? SPRING.foe.rest : SPRING.rest);
  const under = underfoot(sim, p);
  if (under) holdStill(p, under.x, under.y);
  sim.events.push({ t: 'touchdown', player: p.id });
  rulesOf('springplate', p.flyOf & 7).touchdown?.(sim, p, p.flyOf >> 3, p.flyOf & 7);
  return true;
}
