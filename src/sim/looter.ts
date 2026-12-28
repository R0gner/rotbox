/**
 * The loot runner: a zombie with a sack that harms nobody and runs. Every hit costs it coins, its death the rest, and after a while
 * it is gone. It always runs to one of a few places around the map, on a way around everything, and never to where somebody stands:
 * so it leads across the map and does not end up in a corner. Nobody has to kill it for a wave to end. Numbers in LOOTER in content.ts.
 *
 * In the flat arrays of the zombies `zt` is the time it has left and `zlos` the place it runs to.
 */
import { LOOTER, ZOMBIES, Z_LOOTER, lootPurse, waveSpawnSeconds } from './content';
import { COLS, ROWS, WORLD_H, WORLD_W } from './map';
import { TICK, visible, type Sim } from './sim';

const IN = 240;
/** Around the edge, far enough from it that nobody is cornered there, and one in the middle */
const PLACES = [[IN, IN], [0.5, IN], [-IN, IN], [IN, 0.5], [0.5, 0.5], [-IN, 0.5], [IN, -IN], [0.5, -IN], [-IN, -IN]] as const;
export const LOOTER_PLACES = PLACES.length;
const along = (v: number, size: number): number => (v === 0.5 ? size / 2 : (v + size) % size);
/** Worked out anew every time it is needed, so there is nothing to save */
const flow = new Int16Array(COLS * ROWS);

function place(sim: Sim, n: number): { x: number; y: number } {
  const [x, y] = PLACES[n]!;
  sim.map.collide(along(x, WORLD_W), along(y, WORLD_H), ZOMBIES[Z_LOOTER]!.radius);
  return { x: sim.map.ox, y: sim.map.oy };
}

/** Whether one comes in this wave, and when. Not in the arena and not in the lab. */
export function planLooter(sim: Sim): void {
  sim.loot = 0;
  if (sim.arena || sim.lab || sim.wave < LOOTER.from || sim.rng.next() >= LOOTER.chance) return;
  sim.loot = waveSpawnSeconds(sim.wave) * sim.rng.range(...LOOTER.at);
}

/** Once per tick, never on a client */
export function stepLooter(sim: Sim): void {
  if (sim.phase !== 'wave') { sim.loot = 0; escape(sim); return; }
  if (sim.loot <= 0 || (sim.loot -= TICK) > 0) return;
  sim.loot = 0;
  // Where nobody is, and not always at the same place
  const alive = sim.players.filter((p) => p.alive);
  const far = PLACES.map((_, n) => ({ n, d: Math.min(1200, ...alive.map((p) => Math.hypot(place(sim, n).x - p.x, place(sim, n).y - p.y))) })).filter((o) => o.d >= LOOTER.away);
  if (!far.length) return;
  const { x, y } = place(sim, sim.rng.pick(far).n);
  sim.spawnZombie(Z_LOOTER, x, y, 0.8, 1 + LOOTER.perPlayer * (sim.headcount - 1));
  sim.events.push({ t: 'looter', x, y, gone: false });
}

export const isLooter = (sim: Sim, i: number): boolean => sim.ztype[i] === Z_LOOTER;
export function looters(sim: Sim): number {
  let n = 0;
  for (let i = 0; i < sim.zn; i++) if (isLooter(sim, i)) n++;
  return n;
}

/** Gone with what is left. all: also those with time left, because the wave is over */
function vanish(sim: Sim, i: number): void {
  sim.zhp[i] = 0;
  sim.events.push({ t: 'looter', x: sim.zx[i]!, y: sim.zy[i]!, gone: true });
}
function escape(sim: Sim): void {
  for (let i = 0; i < sim.zn; i++) if (isLooter(sim, i) && sim.zhp[i]! > 0) vanish(sim, i);
}

/** Where to next: far away from here and from everybody, not past somebody, and only where there is a way */
function choose(sim: Sim, i: number): number {
  const x = sim.zx[i]!, y = sim.zy[i]!, now = sim.zlos[i]!, hunters = sim.players.filter(visible);
  sim.map.updateFlow([{ x, y }], flow);
  let best = -1e9, to = now;
  PLACES.forEach((_, n) => {
    const at = place(sim, n), d = Math.hypot(at.x - x, at.y - y);
    if (d < LOOTER.arrived * 2 || flow[Math.floor(at.y / (WORLD_H / ROWS)) * COLS + Math.floor(at.x / (WORLD_W / COLS))]! < 0) return;
    let score = Math.min(d, 1100) * 0.5 + sim.rng.range(0, 250);
    for (const p of hunters) {
      const near = Math.hypot(p.x - x, p.y - y) || 1, past = ((p.x - x) * (at.x - x) + (p.y - y) * (at.y - y)) / (near * d);
      score += Math.min(LOOTER.fear, Math.hypot(at.x - p.x, at.y - p.y)) / hunters.length;
      if (near < LOOTER.fear) score -= Math.max(0, past) * (LOOTER.fear * 1.5 - near);
    }
    if (score > best) { best = score; to = n; }
  });
  return to;
}

/** One tick of running. pace: how fast time goes for it. Returns where it wants to go and how fast, or null when it is gone. */
export function flee(sim: Sim, i: number, pace: number, slowed: number): { x: number; y: number } | null {
  const x = sim.zx[i]!, y = sim.zy[i]!, { map } = sim;
  // Its time begins when it has climbed out of the ground, see spawnZombie()
  if (sim.zt[i]! <= 0) { sim.zt[i] = LOOTER.seconds; sim.zlos[i] = choose(sim, i); }
  sim.zt[i]! -= TICK;
  if (sim.zt[i]! <= 0) { vanish(sim, i); return null; }
  if (sim.zstun[i]! > 0) return { x: 0, y: 0 };
  let to = place(sim, sim.zlos[i]!);
  const close = sim.players.filter((p) => visible(p) && Math.hypot(p.x - x, p.y - y) < LOOTER.scare);
  const cutOff = (sim.tick + sim.zid[i]!) % LOOTER.look === 0 && close.some((p) => (p.x - x) * (to.x - x) + (p.y - y) * (to.y - y) > 0);
  if (cutOff || Math.hypot(to.x - x, to.y - y) < LOOTER.arrived) { sim.zlos[i] = choose(sim, i); to = place(sim, sim.zlos[i]!); }
  map.updateFlow([to], flow);
  map.steer(x, y, flow);
  let dx = map.ox - x, dy = map.oy - y;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  // A step aside for whoever is right next to it
  for (const p of close) {
    const near = Math.hypot(p.x - x, p.y - y) || 1, push = Math.max(0, 1 - near / LOOTER.scare) * 0.7;
    dx += ((x - p.x) / near) * push; dy += ((y - p.y) / near) * push;
  }
  const l = Math.hypot(dx, dy) || 1, sp = sim.zspd[i]! * (1 - Math.max(slowed, 1 - pace));
  return { x: (dx / l) * sp, y: (dy / l) * sp };
}

/** What a hit costs it. The sack is emptied in steps, so that there is nothing to remember but its health. before: health before the hit */
export function spill(sim: Sim, i: number, before: number): void {
  const { coins, byHits } = LOOTER, lost = (hp: number) => Math.floor((1 - Math.max(0, hp) / sim.zmax[i]!) * coins * byHits + 1e-6);
  const n = (sim.zhp[i]! > 0 ? lost(sim.zhp[i]!) : coins) - lost(before), value = lootPurse(sim.wave) / coins;
  for (let c = 0; c < n; c++) sim.dropCoin(sim.zx[i]!, sim.zy[i]!, value);
}
