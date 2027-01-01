/**
 * Trains pass on the tracks of a field (Site.tracks), announced by light and sound, and take along whoever is there. When, where and from
 * which side comes out of the seed and the seconds since the wave has begun (Sim.rail), so that is all that is saved and sent.
 */
import { PLAYER_RADIUS, TICK, type Player, type Sim } from '../sim';
import { TRAIN, isBoss, zombieHpScale } from '../content';
import { COLS, TILE, WORLD_W, type GameMap } from '../map';
import { SOURCE } from '../tally';
import { hurtUnit } from '../units';
import { TRACK_ROWS } from './types';

/** top, bottom: of the track. to: 1 to the right, -1 to the left. wait: seconds until it comes in, 0 while it is there. front, back: where it begins and ends */
export interface Train { top: number; bottom: number; to: 1 | -1; wait: number; front: number; back: number }
const LENGTH = TRAIN.cars * TRAIN.car;

/** The one that is announced or there */
export function trainAt(map: GameMap, rail: number): Train | null {
  const since = rail - TRAIN.first;
  if (since < 0 || !map.tracks.length) return null;
  const n = Math.floor(since / TRAIN.every), t = since - n * TRAIN.every - TRAIN.warn, far = t * TRAIN.speed;
  if (far >= WORLD_W + LENGTH) return null;
  // First one track, then the other, and each from a side by chance
  const mixed = Math.imul((map.field?.seed ?? 0) ^ (n * 0x9e3779b1), 0x85ebca6b) >>> 0, to = mixed & 0x10000 ? 1 : -1, lead = Math.max(0, far);
  const top = map.tracks[(n + ((map.field?.seed ?? 0) & 1)) % map.tracks.length]! * TILE, front = to > 0 ? lead : WORLD_W - lead;
  return { top, bottom: top + TRACK_ROWS * TILE, to, wait: Math.max(0, -t), front, back: front - to * LENGTH };
}
const on = (t: Train, y: number): boolean => y > t.top && y < t.bottom;
/** In the air nobody is hit */
const flies = (p: Player): boolean => p.fly > 0 || p.sling > 0 || p.form > 0;

export function stepTrains(sim: Sim): void {
  const { map } = sim;
  if (!map.tracks.length) return;
  const was = trainAt(map, sim.rail);
  sim.rail += TICK;
  const t = trainAt(map, sim.rail);
  if (!t) return;
  const at = { x: t.to > 0 ? 0 : WORLD_W, y: (t.top + t.bottom) / 2 };
  if (!was) sim.events.push({ t: 'train', what: 'comes', ...at });
  if (t.wait > 0) return;
  if (!was || was.wait > 0) sim.events.push({ t: 'train', what: 'passes', ...at });
  const [left, right] = t.to > 0 ? [t.back, t.front] : [t.front, t.back], step = TRAIN.speed * TICK, under = (x: number, y: number, r: number): boolean => on(t, y) && x > left - r && x < right + r;
  /** The front of it has reached them in this step. Whoever is large is hit by that only, everybody else also by walking into its side */
  const ahead = (x: number): boolean => (t.front - x) * t.to >= 0 && (t.front - x) * t.to < step;
  for (let i = sim.zn - 1; i >= 0; i--) {
    const x = sim.zx[i]!, y = sim.zy[i]!;
    if (sim.zhp[i]! <= 0 || !under(x, y, 10)) continue;
    const boss = isBoss(sim.ztype[i]!);
    if (boss && !ahead(x)) continue;
    sim.hurtZombie(i, boss ? sim.zmax[i]! * TRAIN.boss : TRAIN.damage * zombieHpScale(sim.wave), t.to * TRAIN.push, 0, -1, false, false, SOURCE.barrel);
  }
  for (const p of sim.players) {
    if (!p.alive || p.invuln > 0 || flies(p) || !under(p.x, p.y, PLAYER_RADIUS)) continue;
    const middle = (t.top + t.bottom) / 2;
    sim.hurtPlayer(p, p.stats.maxHp * TRAIN.player, p.x - t.to, p.y + (p.y < middle ? 1 : -1), -1, { push: TRAIN.throws, most: TRAIN.player });
    // The rest of it does not hit the same one again
    p.invuln = Math.max(p.invuln, Math.abs(p.x - t.back) / TRAIN.speed + 0.2);
  }
  for (const u of sim.units) if (u.hp > 0 && under(u.x, u.y, 0) && ahead(u.x)) hurtUnit(sim, u, u.max);
}

/** How badly somebody wants to be away from here, 0 to 1: on a track on which a train is announced or still to come */
export function risky(map: GameMap, t: Train | null, x: number, y: number): number {
  if (!t || y < t.top - PLAYER_RADIUS || y > t.bottom + PLAYER_RADIUS || (t.wait <= 0 && (x - t.back) * t.to < 0)) return 0;
  // Between the barriers the way out is at the next crossing
  const r = Math.floor(t.top / TILE) - 1, c = Math.floor(x / TILE);
  let far = 0;
  while (far < COLS && map.solid[r * COLS + Math.max(0, c - far)] && map.solid[r * COLS + Math.min(COLS - 1, c + far)]) far++;
  return Math.min(1, 0.5 + far * 0.05 + (Math.min(y - t.top, t.bottom - y) / (t.bottom - t.top)) * 0.6);
}
