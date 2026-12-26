/**
 * The Brood Mother: slow, keeps away and lays eggs all over the map. A few quick ones hatch from every egg that is neither shot nor
 * walked over in time. She cannot be cornered, so everybody gets to her, and whoever does is thrown back by a scream now and then.
 * Numbers in BROOD in content.ts.
 *
 * In the flat arrays of the zombies, for her: `zstate` 1 while she takes the breath for a scream and `zt` how long that still takes,
 * `zcd` the rest after one, `znext` the time until the next eggs. For an egg: `zt` the time until it hatches, and `zrot` how far it
 * is, because that is what clients get to see of it, see ripeness().
 */
import { MOST_BLOW, BROOD, Z_BROOD, Z_EGG, Z_HATCHLING, ZOMBIES } from '../content';
import { reaching, standing } from '../crates';
import { COLS, TILE, WORLD_H, WORLD_W } from '../map';
import { PLAYER_RADIUS, TICK, angleDiff, visible, type Sim } from '../sim';

/** lay: there is an egg. hatch: it is open. breath: a scream is about to come. */
export type BroodDeed = 'lay' | 'hatch' | 'breath' | 'scream';
interface Way { x: number; y: number }

/** Up to here an egg turns while it ripens, less than once around */
const RIPE = 6;
/** 0 = just laid, 1 = about to hatch */
export const ripeness = (sim: Sim, i: number): number => Math.min(1, Math.max(0, sim.zrot[i]! / RIPE));

const alive = (sim: Sim, type: number): number[] => {
  const all: number[] = [];
  for (let i = 0; i < sim.zn; i++) if (sim.ztype[i] === type && sim.zhp[i]! > 0) all.push(i);
  return all;
};
const burst = (sim: Sim, i: number): void => {
  sim.zhp[i] = 0;
  sim.events.push({ t: 'kill', x: sim.zx[i]!, y: sim.zy[i]!, a: 0, type: Z_EGG, force: 100 });
};
const border = (x: number, y: number): number => Math.min(x, y, WORLD_W - x, WORLD_H - y);

// ── Eggs ───────────────────────────────────────────────────────────

/** Somewhere in the open: not on top of anybody or anything, not too far for everybody, and not next to another egg */
function nest(sim: Sim, eggs: readonly Way[]): Way | null {
  const { away, within, apart } = BROOD.egg, { map, rng } = sim, near = sim.players.filter((p) => p.alive), taken = standing(sim);
  for (let n = 0; n < 40; n++) {
    map.collide(rng.range(90, WORLD_W - 90), rng.range(90, WORLD_H - 90), ZOMBIES[Z_EGG]!.radius);
    const at = { x: map.ox, y: map.oy }, d = Math.min(...near.map((p) => Math.hypot(p.x - at.x, p.y - at.y)));
    if (d < away || d > within || map.isSolid(at.x, at.y) || map.isBlocked(at.x, at.y)) continue;
    if (taken.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < TILE * 1.5)) continue;
    // Where nobody gets to it is no use
    if (map.dist[Math.floor(at.y / TILE) * COLS + Math.floor(at.x / TILE)]! < 0) continue;
    if (eggs.every((o) => Math.hypot(o.x - at.x, o.y - at.y) >= apart)) return at;
  }
  return null;
}

function lay(sim: Sim): void {
  const mates = sim.headcount - 1, eggs: Way[] = alive(sim, Z_EGG).map((i) => ({ x: sim.zx[i]!, y: sim.zy[i]! }));
  const most = BROOD.most + BROOD.mostPerPlayer * mates;
  for (let n = BROOD.clutch + BROOD.clutchPerPlayer * mates; n > 0 && eggs.length < most; n--) {
    const at = nest(sim, eggs);
    if (!at) return;
    eggs.push(at);
    sim.spawnZombie(Z_EGG, at.x, at.y, 0.6);
    sim.events.push({ t: 'brood', what: 'lay', ...at });
  }
}

/** One tick of an egg. pace: how fast time goes for it. */
export function hatching(sim: Sim, i: number, pace: number): void {
  sim.zkx[i] = sim.zky[i] = 0;
  const x = sim.zx[i]!, y = sim.zy[i]!, { seconds, brood } = BROOD.egg;
  if (sim.players.some((p) => reaching(p) && Math.hypot(p.x - x, p.y - y) < ZOMBIES[Z_EGG]!.radius + PLAYER_RADIUS)) { burst(sim, i); return; }
  // Its time begins when it has come out of the ground
  if (sim.zt[i]! <= 0) sim.zt[i] = seconds;
  if (sim.zstun[i]! > 0) { sim.zstun[i]! -= TICK; return; }
  sim.zt[i]! -= TICK * pace;
  sim.zrot[i] = (1 - Math.max(0, sim.zt[i]!) / seconds) * RIPE;
  if (sim.zt[i]! > 0) return;
  sim.zhp[i] = 0;
  sim.events.push({ t: 'brood', what: 'hatch', x, y });
  const turn = sim.rng.range(0, Math.PI * 2);
  for (let n = 0; n < brood; n++) {
    const a = turn + (n / brood) * Math.PI * 2;
    sim.spawnZombie(Z_HATCHLING, x + Math.cos(a) * 9, y + Math.sin(a) * 9, 0.3);
  }
}

/** A boss has died. The eggs of the last Brood Mother die with her. */
export function orphan(sim: Sim, i: number): void {
  if (sim.ztype[i] === Z_BROOD && !alive(sim, Z_BROOD).length) for (const egg of alive(sim, Z_EGG)) burst(sim, egg);
}

// ── The mother ─────────────────────────────────────────────────────

function scream(sim: Sim, x: number, y: number, damage: number): void {
  sim.events.push({ t: 'brood', what: 'scream', x, y });
  for (const p of sim.players) if (p.alive && Math.hypot(p.x - x, p.y - y) < BROOD.scream.radius + PLAYER_RADIUS) sim.hurtPlayer(p, damage, x, y, -1, { push: BROOD.scream.push, most: MOST_BLOW.boss });
}

/**
 * One tick of her. foe: the closest one she can see, ahead: the direction on the way there. dared: somebody has challenged her.
 * Returns where she wants to go and how much of her speed she uses.
 */
export function tend(sim: Sim, i: number, foe: Way, ahead: Way, pace: number, dared: boolean, damage: number): Way & { pace: number } {
  const x = sim.zx[i]!, y = sim.zy[i]!, { rest, windup, near } = BROOD.scream, still = { ...ahead, pace: 0 };
  const turnTo = (a: number) => { sim.zrot[i]! += angleDiff(a, sim.zrot[i]!) * 0.08; };
  if (sim.zstate[i] === 1) {
    sim.zt[i]! -= TICK * pace;
    if (sim.zt[i]! > 0) return still;
    sim.zstate[i] = 0;
    sim.zcd[i] = rest;
    scream(sim, x, y, BROOD.scream.damage * damage);
    return still;
  }
  sim.znext[i]! -= TICK * pace;
  if (sim.znext[i]! <= 0) { sim.znext[i] = BROOD.every; lay(sim); }
  const d = Math.hypot(foe.x - x, foe.y - y);
  if (d < near && sim.zcd[i]! <= 0) {
    sim.zstate[i] = 1; sim.zt[i] = windup;
    sim.events.push({ t: 'brood', what: 'breath', x, y });
    return still;
  }
  if (dared) return { ...ahead, pace: 1 };
  const to = stroll(sim, i, foe, ahead);
  if (!to.pace) turnTo(Math.atan2(foe.y - y, foe.x - x));
  return to;
}

/** So far ahead she looks for a better place */
const STEP = 90;
/** The way that keeps the distance without leading into a corner, or none at all */
function stroll(sim: Sim, i: number, foe: Way, ahead: Way): Way & { pace: number } {
  const x = sim.zx[i]!, y = sim.zy[i]!, { map } = sim, calm = 1 - BROOD.furious * sim.fury, near = BROOD.near * calm, far = BROOD.far * calm;
  if (Math.hypot(foe.x - x, foe.y - y) > far) return { ...ahead, pace: 1 };
  const foes = sim.players.filter(visible), facing = sim.zrot[i]!;
  const worth = (px: number, py: number): number => {
    const d = Math.min(Math.hypot(foe.x - px, foe.y - py), ...foes.map((p) => Math.hypot(p.x - px, p.y - py)));
    return -Math.max(0, near - d) / 100 - Math.max(0, d - far) / 100 - (Math.max(0, BROOD.edge - border(px, py)) / 100) * 1.3;
  };
  // Staying is a little better than a way that changes nothing
  let best = worth(x, y) + 0.12, to: Way & { pace: number } = { ...ahead, pace: 0 };
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), px = x + dx * STEP, py = y + dy * STEP;
    if (map.isSolid(px, py) || map.isBlocked(px, py) || map.isSolid(x + dx * 45, y + dy * 45) || map.isBlocked(x + dx * 45, y + dy * 45)) continue;
    const score = worth(px, py) + Math.cos(angleDiff(a, facing)) * 0.1;
    if (score > best) { best = score; to = { x: dx, y: dy, pace: 1 }; }
  }
  return to;
}
