/** Lightning on screen: bolts that jump from body to body, and those who twitch from them. Used by looks/medic.ts and the renderer. */
import type { GameEvent } from '../sim/sim';
import { memory } from './memory';
import { rand, type Renderer } from './renderer';

const CORE = 0xffffff, BLUE = 0x6fd0ff, DEEP = 0x2f7dff;
/** Seconds between two jumps, how long a bolt stands, and how long it keeps its shape */
const DELAY = 0.022, STAYS = 0.34, FLICKER = 0.045;

type Bolt = Omit<Extract<GameEvent, { t: 'bolt' }>, 't'> & { age: number; shape: number; points: number[]; fork: number[] };
const flying = new WeakMap<Renderer, Bolt[]>();
/** Zombies a bolt has hit, by id, with the time at which they stop twitching even if the stun lasts */
const charged = memory<number>();

/** A jagged line, as x and y in turns. wide: how far it strays, compared with its length */
function jagged(x0: number, y0: number, x1: number, y1: number, wide: number): number[] {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(3, Math.round(d / 15)), nx = -(y1 - y0) / d, ny = (x1 - x0) / d, out = [x0, y0];
  for (let i = 1; i < n; i++) {
    const k = i / n, off = rand(-1, 1) * Math.min(16, d * wide) * Math.sin(k * Math.PI) ** 0.5;
    out.push(x0 + (x1 - x0) * k + nx * off, y0 + (y1 - y0) * k + ny * off);
  }
  out.push(x1, y1);
  return out;
}

export function addBolt(r: Renderer, e: Extract<GameEvent, { t: 'bolt' }>): void {
  let list = flying.get(r);
  if (!list) flying.set(r, (list = []));
  list.push({ ...e, age: -e.n * DELAY, shape: 0, points: [], fork: [] });
}

/** A bolt arrives: a flash, sparks and light */
function strike(r: Renderer, b: Bolt): void {
  const A = r.atlas;
  r.emit({ tex: A.glow, x: b.tx, y: b.ty, life: 0.14, size: 0.6, tint: 0x9fdcff, glow: true });
  r.light(b.tx, b.ty, 200, BLUE, 0.28);
  for (let i = 0; i < 6; i++) {
    const a = rand(0, 6.28), v = rand(120, 380);
    r.emit({ x: b.tx, y: b.ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.12, 0.3), size: rand(0.25, 0.5), tint: i % 2 ? BLUE : CORE, glow: true, drag: 6 });
  }
}

function line(r: Renderer, points: readonly number[], width: number, color: number, alpha: number): void {
  r.hud.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) r.hud.lineTo(points[i]!, points[i + 1]!);
  r.hud.stroke({ width, color, alpha, join: 'round', cap: 'round' });
}

/** Once per frame, when the display on top is empty again */
export function drawBolts(r: Renderer, dt: number): void {
  const list = flying.get(r);
  if (!list?.length) return;
  let n = 0;
  for (const b of list) {
    const before = b.age;
    b.age += dt;
    if (b.age >= STAYS) continue;
    list[n++] = b;
    if (b.age < 0) continue;
    if (before < 0 || !b.points.length) strike(r, b);
    if (b.age >= b.shape) {
      b.shape = b.age + FLICKER;
      b.points = jagged(b.x, b.y, b.tx, b.ty, 0.2);
      // A side branch that ends in the air
      const at = 2 * Math.floor(b.points.length / 4), x = b.points[at]!, y = b.points[at + 1]!, a = Math.atan2(b.ty - b.y, b.tx - b.x) + rand(0.5, 1.1) * (Math.random() < 0.5 ? 1 : -1), l = rand(16, 34);
      b.fork = jagged(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 0.3);
    }
    const fade = Math.min(1, (STAYS - b.age) / 0.2);
    line(r, b.points, 16, DEEP, 0.25 * fade);
    line(r, b.points, 7, BLUE, 0.6 * fade);
    line(r, b.fork, 2.5, BLUE, 0.7 * fade);
    line(r, b.points, 3, CORE, fade);
    r.glow.put(r.atlas.glow, b.tx, b.ty, 0, 0.45, 0.45, BLUE, 0.45 * fade);
  }
  list.length = n;
}

/** Remembers who has been hit. Bolts only say where, that is all a client knows. */
export function charge(r: Renderer, sim: { zn: number; zx: Float32Array; zy: Float32Array; zid: Int32Array }, e: { tx: number; ty: number }): void {
  let best = 30, id = -1;
  for (let i = 0; i < sim.zn; i++) {
    const d = Math.hypot(sim.zx[i]! - e.tx, sim.zy[i]! - e.ty);
    if (d < best) { best = d; id = sim.zid[i]!; }
  }
  const own = charged(r);
  for (const [old, until] of own) if (until < r.time) own.delete(old);
  if (id >= 0) own.set(id, r.time + 2);
}

/** A stunned zombie at this place. Returns how far it is turned: whoever was hit by a bolt twitches, with sparks running over the body. */
export function twitch(r: Renderer, x: number, y: number, radius: number, id: number): number {
  if ((charged(r).get(id) ?? 0) < r.time) return 0;
  const k = radius / 14, step = Math.floor(r.time * 22) + id;
  r.glow.put(r.atlas.glow, x, y, 0, 0.42 * k, 0.42 * k, BLUE, 0.35 + 0.15 * Math.sin(r.time * 40 + id));
  if (step % 3) {
    const a = step * 2.4, b = a + 1.9, far = radius * 1.05;
    line(r, jagged(x + Math.cos(a) * far, y + Math.sin(a) * far, x + Math.cos(b) * far, y + Math.sin(b) * far, 0.35), 1.8, step % 2 ? 0xd8f4ff : BLUE, 0.9);
  }
  return Math.sin(step * 2.1) * 0.24;
}
