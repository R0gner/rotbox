/**
 * The Gravedigger: digs in, and only a mound of earth goes for where somebody is going to be. The ground cracks and it breaks out.
 * Sometimes it dives again at once and comes up a second or third time, and only after the last one it is stuck in its own hole for a
 * moment: that is when it can be hurt most. After that it walks, hits with the shovel and throws earth and gravestones at whoever keeps
 * away. Every third blow wakes some of the dead that lie around. Numbers in GRAVE in content.ts.
 *
 * In the flat arrays of the zombies: `zstate` is what it does, see DIGS, and `zt` how long that still takes. `zcd` is the rest between
 * two blows, `znext` the time until it digs in again, `zblows` how many blows there have been, `zdives` how often it has
 * come up in this round and `zprey` the player it is after below the ground, plus 1. What it has thrown is in sim.clods. Below the
 * ground `zrise` is BURIED: whoever is not out of the ground yet can neither be hit nor aimed at, so everything else leaves it alone by itself.
 */
import { MOST_BLOW, GRAVE, TRICKS, Z_BRUTE, Z_DIGGER, Z_WALKER, isCommon } from '../content';
import { reaching } from '../crates';
import { PLAYER_RADIUS, TICK, angleDiff, visible, type Player, type Sim } from '../sim';
import { hurtUnit } from '../units';
import { unstoppable } from './brood';

/** What it does. 2 is taken: for the others that is a charge. */
export const DIGS = { walk: 0, blow: 1, dig: 3, under: 4, crack: 5, stuck: 6, burst: 7, toss: 8 } as const;
/** dig: it goes down. rumble: the mound moves. crack: it is about to come up at this place. up: it is out. swing: it lifts the shovel. raise: that one woke somebody. toss: a shovelful is in the air. thud: it lands. */
export const DIGGER_DEEDS = ['dig', 'rumble', 'crack', 'up', 'swing', 'blow', 'raise', 'toss', 'thud'] as const;
export type DiggerDeed = (typeof DIGGER_DEEDS)[number];
type Way = { x: number; y: number };
/** Earth and gravestones in the air: from where, where it comes down and in how many seconds */
export interface Clod { x: number; y: number; fx: number; fy: number; t: number; damage: number }
/** Which way somebody walks in rad, and how much they turn in rad per second, smoothed */
export interface Trail { a: number; w: number }
/** px per second. Nobody is taken for quicker than somebody who runs, otherwise a roll would lead it anywhere. */
function velocity(foe: Way): { a: number; v: number } {
  const { px = foe.x, py = foe.y } = foe as Partial<Way & { px: number; py: number }>, x = (foe.x - px) / TICK, y = (foe.y - py) / TICK;
  return { a: Math.atan2(y, x), v: Math.min(GRAVE.runs, Math.hypot(x, y)) };
}
/** Where somebody is going to be who keeps walking the same way, also when that is a bend. w: how much they turn. */
export function ahead(foe: Way, seconds: number, w = 0): Way {
  const { a, v } = velocity(foe), half = (w * seconds) / 2, far = v * seconds * (Math.abs(half) > 0.01 ? Math.sin(half) / half : 1);
  return { x: foe.x + Math.cos(a + half) * far, y: foe.y + Math.sin(a + half) * far };
}
const turning = (sim: Sim, foe: Way): number => sim.trails[sim.players.indexOf(foe as Player)]?.w ?? 0;
/** Watches how everybody walks */
function watch(sim: Sim): void {
  const { most, blend } = GRAVE.bend;
  sim.trails = sim.players.map((p, n) => {
    const old = sim.trails[n] ?? { a: 0, w: 0 }, { a, v } = velocity(p), turn = v < 20 ? 0 : angleDiff(a, old.a) / TICK;
    // A sudden turn is a new direction, not a bend
    return { a: v < 20 ? old.a : a, w: Math.max(-most, Math.min(most, old.w + ((Math.abs(turn) > GRAVE.bend.sudden ? 0 : turn) - old.w) * blend)) };
  });
}

const BURIED = 1e6;
export const buried = (sim: Sim, i: number): boolean => sim.ztype[i] === Z_DIGGER && (sim.zstate[i] === DIGS.under || sim.zstate[i] === DIGS.crack);
export const stuck = (sim: Sim, i: number): boolean => sim.ztype[i] === Z_DIGGER && sim.zstate[i] === DIGS.stuck;
/** Times the damage it takes */
export const exposed = (sim: Sim, i: number): number => (stuck(sim, i) ? GRAVE.stuck.taken : 1);

/** Whatever a zombie is winding up for is over. The Gravedigger does not get out of its hole any sooner through this, and the Brood Mother does not stop in the air. */
export function halt(sim: Sim, i: number): void {
  if (!buried(sim, i) && !stuck(sim, i) && !unstoppable(sim, i)) sim.zstate[i] = 0;
}

const tell = (sim: Sim, i: number, what: DiggerDeed): void => { sim.events.push({ t: 'grave', what, x: sim.zx[i]!, y: sim.zy[i]!, a: sim.zrot[i]! }); };
const begin = (sim: Sim, i: number, state: number, seconds: number): void => { sim.zstate[i] = state; sim.zt[i] = seconds; };

/** One tick of everything it does without walking. False when it walks like the others. foe: the closest one it can see, if there is one. dared: that one has challenged it. */
export function rooted(sim: Sim, i: number, foe: Way | null, dared: boolean, pace: number, damage: number): boolean {
  const state = sim.zstate[i]!;
  if (state === DIGS.walk) return false;
  sim.zkx[i] = sim.zky[i] = 0;
  if (!buried(sim, i) && sim.zstun[i]! > 0) { sim.zstun[i]! -= TICK; return true; }
  sim.zt[i]! -= TICK * pace;
  if (state === DIGS.under) { creep(sim, i, hunted(sim, i, foe, dared), pace); return true; }
  if (sim.zt[i]! <= 0) DONE[state]?.(sim, i, damage);
  return true;
}
/** What follows when the time is up */
const DONE: Partial<Record<number, (sim: Sim, i: number, damage: number) => void>> = {
  [DIGS.dig]: vanish,
  [DIGS.crack]: comeUp,
  [DIGS.blow]: strike,
  [DIGS.burst]: (sim, i) => { tell(sim, i, 'dig'); vanish(sim, i); sim.zt[i] = GRAVE.again.most; },
  [DIGS.toss]: (sim, i) => { begin(sim, i, DIGS.walk, 0); sim.zcd[i] = GRAVE.toss.rest; },
  [DIGS.stuck]: (sim, i) => { begin(sim, i, DIGS.walk, 0); sim.zcd[i] = GRAVE.blow.rest / 2; sim.znext[i] = sim.rng.range(GRAVE.walk.least, GRAVE.walk.most); },
};

/** One tick of walking. How much of its speed it uses. damage: of its blows. */
export function stalk(sim: Sim, i: number, foe: Way, d: number, pace: number, damage: number): number {
  const { near, windup } = GRAVE.blow, close = d < near * 0.6;
  sim.znext[i]! -= TICK * pace;
  if (sim.znext[i]! <= 0) { begin(sim, i, DIGS.dig, GRAVE.dig); sim.zdives[i] = 0; tell(sim, i, 'dig'); return 0; }
  if (d > GRAVE.toss.from && sim.zcd[i]! <= 0 && toss(sim, i, damage)) return 0;
  if (d > near || sim.zcd[i]! > 0) {
    if (close) sim.zrot[i]! += angleDiff(Math.atan2(foe.y - sim.zy[i]!, foe.x - sim.zx[i]!), sim.zrot[i]!) * 0.08;
    return close ? 0 : 1;
  }
  sim.zrot[i] = Math.atan2(foe.y - sim.zy[i]!, foe.x - sim.zx[i]!);
  begin(sim, i, DIGS.blow, windup);
  tell(sim, i, 'swing');
  return 0;
}

/** A shovelful for somebody who is out of reach: where they are going to be, and where they are now, so that neither walking on nor stopping helps */
function toss(sim: Sim, i: number, damage: number): boolean {
  const { from, to, seconds, windup, radius, damage: share } = GRAVE.toss, x = sim.zx[i]!, y = sim.zy[i]!, { map } = sim;
  const all = sim.players.filter((p) => { const d = Math.hypot(p.x - x, p.y - y); return visible(p) && d > from && d < to; });
  if (!all.length) return false;
  const foe = all[Math.floor(sim.rng.next() * all.length)]!, there = ahead(foe, seconds, turning(sim, foe));
  map.collide(there.x, there.y, 10);
  const first = { x: map.ox, y: map.oy }, places = Math.hypot(first.x - foe.x, first.y - foe.y) > radius ? [first, { x: foe.x, y: foe.y }] : [first];
  sim.zrot[i] = Math.atan2(first.y - y, first.x - x);
  for (const at of places) sim.clods.push({ ...at, fx: x, fy: y, t: seconds, damage: share * damage });
  begin(sim, i, DIGS.toss, windup);
  tell(sim, i, 'toss');
  return true;
}
/** What is in the air comes down, unless whoever has thrown it is gone */
export function stepClods(sim: Sim): void {
  if (!digs(sim)) { if (sim.clods.length) sim.clods = []; if (sim.trails.length) sim.trails = []; return; }
  watch(sim);
  if (!sim.clods.length) return;
  const { radius, push, units } = GRAVE.toss;
  for (const c of sim.clods) {
    c.t -= TICK;
    if (c.t > 0) continue;
    sim.events.push({ t: 'grave', what: 'thud', x: c.x, y: c.y, a: 0 });
    for (const p of sim.players) if (reaching(p) && Math.hypot(p.x - c.x, p.y - c.y) < radius + PLAYER_RADIUS) sim.hurtPlayer(p, c.damage, c.x, c.y, -1, { push, most: MOST_BLOW.boss });
    for (const u of sim.units) if (u.hp > 0 && Math.hypot(u.x - c.x, u.y - c.y) < radius) hurtUnit(sim, u, u.max * units);
  }
  sim.clods = sim.clods.filter((c) => c.t > 0);
}

/** The earth closes over it, and puts out what burns. In a team it goes for anybody, not for the closest one. */
function vanish(sim: Sim, i: number): void {
  begin(sim, i, DIGS.under, GRAVE.under.most);
  sim.zrise[i] = BURIED;
  const all = sim.players.filter(visible);
  sim.zprey[i] = all.length > 1 ? all[Math.floor(sim.rng.next() * all.length)]!.id + 1 : 0;
  for (const a of [sim.zstun, sim.zburn, sim.zchar, sim.zchill, sim.zmark, sim.zmarkt, sim.zwet, sim.zslow, sim.zfear]) a[i] = 0;
}

/** The one it has chosen, as long as they can be seen, but not when somebody has challenged it or left a bait */
function hunted(sim: Sim, i: number, foe: Way | null, dared: boolean): Way | null {
  const prey = sim.players[sim.zprey[i]! - 1];
  return !dared && prey && visible(prey) && foe && 'char' in foe ? prey : foe;
}

/** The mound: a little quicker than people walk, but it turns slowly. It goes for where somebody is going to be when it breaks out. Without anybody to be seen it waits. */
function creep(sim: Sim, i: number, prey: Way | null, pace: number): void {
  const { map } = sim, { speed, turn, near, lead } = GRAVE.under, foe = prey && ahead(prey, lead, turning(sim, prey)), x = sim.zx[i]!, y = sim.zy[i]!, d = foe ? Math.hypot(foe.x - x, foe.y - y) : 1e9;
  if (d < near || sim.zt[i]! <= 0) { begin(sim, i, DIGS.crack, GRAVE.up.windup); tell(sim, i, 'crack'); return; }
  if (!foe) return;
  let to: Way = foe;
  if (!map.lineOfSight(x, y, foe.x, foe.y)) { map.steer(x, y); to = { x: map.ox, y: map.oy }; }
  const off = angleDiff(Math.atan2(to.y - y, to.x - x), sim.zrot[i]!), most = turn * TICK * pace;
  sim.zrot[i]! += Math.max(-most, Math.min(most, off));
  // Slower in a bend, so that it does not circle around somebody
  const v = speed * pace * TICK * Math.max(0.35, Math.cos(Math.min(Math.PI / 2, Math.abs(off))));
  map.collide(x + Math.cos(sim.zrot[i]!) * v, y + Math.sin(sim.zrot[i]!) * v, 22);
  sim.zx[i] = map.ox; sim.zy[i] = map.oy;
  if ((sim.tick + sim.zid[i]!) % GRAVE.under.rumble === 0) tell(sim, i, 'rumble');
}

/** When it is hard, earth flies all around where it breaks out. Whoever has kept away has to look where it comes down. */
function scatter(sim: Sim, x: number, y: number, damage: number): void {
  const { loads, away, damage: share } = TRICKS.grave, turn = sim.rng.range(0, Math.PI * 2);
  for (let n = 0; n < loads; n++) {
    const a = turn + (n / loads) * Math.PI * 2;
    sim.map.collide(x + Math.cos(a) * away, y + Math.sin(a) * away, 10);
    sim.clods.push({ x: sim.map.ox, y: sim.map.oy, fx: x, fy: y, t: GRAVE.toss.seconds, damage: share * damage });
  }
}

function comeUp(sim: Sim, i: number, damage: number): void {
  const { radius, push, damage: share, units } = GRAVE.up, x = sim.zx[i]!, y = sim.zy[i]!;
  const { times, chance, hurt, longer, seconds } = GRAVE.again, dives = ++sim.zdives[i]!, more = dives < times && sim.rng.next() < (sim.zhp[i]! < sim.zmax[i]! / 2 ? hurt : chance);
  // Nobody knows before whether this was the last one
  begin(sim, i, more ? DIGS.burst : DIGS.stuck, more ? seconds : GRAVE.stuck.seconds + longer * (dives - 1));
  sim.zrise[i] = 0;
  tell(sim, i, 'up');
  if (sim.rules.trick) scatter(sim, x, y, damage);
  for (const p of sim.players) if (reaching(p) && Math.hypot(p.x - x, p.y - y) < radius + PLAYER_RADIUS) sim.hurtPlayer(p, share * damage, x, y, -1, { push, most: MOST_BLOW.boss });
  for (const u of sim.units) if (u.hp > 0 && Math.hypot(u.x - x, u.y - y) < radius) hurtUnit(sim, u, u.max * units);
}

/** Whether somebody is in the arc of the shovel */
export const inArc = (sim: Sim, i: number, x: number, y: number, more = 0): boolean =>
  Math.hypot(x - sim.zx[i]!, y - sim.zy[i]!) < GRAVE.blow.reach + more && Math.abs(angleDiff(Math.atan2(y - sim.zy[i]!, x - sim.zx[i]!), sim.zrot[i]!)) < GRAVE.blow.arc / 2 + (more ? 0.12 : 0);

function strike(sim: Sim, i: number, damage: number): void {
  const { push, damage: share, rest, units } = GRAVE.blow, x = sim.zx[i]!, y = sim.zy[i]!;
  begin(sim, i, DIGS.walk, 0);
  sim.zcd[i] = rest;
  sim.zblows[i]!++;
  tell(sim, i, 'blow');
  for (const p of sim.players) if (reaching(p) && inArc(sim, i, p.x, p.y, PLAYER_RADIUS)) sim.hurtPlayer(p, share * damage, x, y, -1, { push, most: MOST_BLOW.boss });
  for (const u of sim.units) if (u.hp > 0 && inArc(sim, i, u.x, u.y)) hurtUnit(sim, u, u.max * units);
  if (sim.zblows[i]! % GRAVE.raise.every) return;
  wake(sim, i);
  // Whoever has risen keeps everybody busy while it digs in
  sim.znext[i] = Math.min(sim.znext[i]!, GRAVE.raise.after);
}

/** Those who fell last and close by get up again, weaker, and worth nothing. They stay down after that. */
function wake(sim: Sim, i: number): void {
  const { most, reach, health, room } = GRAVE.raise, x = sim.zx[i]!, y = sim.zy[i]!;
  const all = sim.corpses.filter((c) => isCommon(c.type) && Math.hypot(c.x - x, c.y - y) < reach && !sim.players.some((p) => p.alive && Math.hypot(c.x - p.x, c.y - p.y) < room))
    .sort((a, b) => a.age - b.age).slice(0, most);
  if (!all.length) return;
  sim.corpses = sim.corpses.filter((c) => !all.includes(c));
  tell(sim, i, 'raise');
  for (const c of all) {
    const n = sim.zn;
    sim.spawnZombie(c.type === Z_BRUTE ? Z_WALKER : c.type, c.x, c.y, 0.8, health);
    if (sim.zn > n) sim.zraised[n] = 1;
  }
}

/** Whether somebody here needs the dead */
export const digs = (sim: Sim): boolean => { for (let i = 0; i < sim.zn; i++) if (sim.ztype[i] === Z_DIGGER && sim.zhp[i]! > 0) return true; return false; };
/** How far the shovel, the cracks or the way out are, 0..1 */
export const progress = (sim: Sim, i: number): number => {
  const all: Partial<Record<number, number>> = { [DIGS.blow]: GRAVE.blow.windup, [DIGS.dig]: GRAVE.dig, [DIGS.crack]: GRAVE.up.windup, [DIGS.stuck]: GRAVE.stuck.seconds, [DIGS.toss]: GRAVE.toss.windup }, whole = all[sim.zstate[i]!];
  return whole ? Math.min(1, Math.max(0, 1 - sim.zt[i]! / whole)) : 0;
};
