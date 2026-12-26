/** Adrenaline on screen: the pulse that leaves the medic, the trace to everybody it reaches, and how those look who have it. Used by looks/medic.ts. */
import type { Player, Sim } from '../sim/sim';
import { rand, type Renderer } from './renderer';

const PINK = 0xff5f96, PALE = 0xffd6e4, DEEP = 0xc81e5c;
/** Seconds until the ring is all the way out, until the second beat follows, until the trace arrives, and how long it stays */
const OUT = 0.42, SECOND = 0.17, WAY = 0.2, STAYS = 0.55;
/** Seconds between two beats of a heart full of adrenaline */
const BEAT = 0.55;

/** to: a friend it reaches, otherwise it is the ring around the medic */
interface Pulse { by: number; radius?: number; to?: number }
const running = new WeakMap<Renderer, (Pulse & { age: number })[]>();

export function pulse(r: Renderer, p: Pulse): void {
  const list = running.get(r) ?? [];
  running.set(r, list);
  list.push({ ...p, age: 0 });
}

/** The moment it takes hold of somebody, and when it keeps them on their feet */
export function beat(r: Renderer, x: number, y: number, strong = true): void {
  const A = r.atlas, k = strong ? 1 : 0.55;
  r.light(x, y, 700 * k, PINK, 0.5);
  r.emit({ tex: A.glow, x, y, life: 0.35 * k, size: 2.2 * k, tint: PALE, glow: true });
  r.emit({ tex: A.ring, x, y, life: 0.45, size: 0.3, grow: 5 * k, tint: PINK, glow: true });
  if (strong) r.emit({ tex: A.ring, x, y, life: 0.7, size: 0.15, grow: 2.4, tint: PINK, alpha: 0.7, glow: true });
  for (let i = 0; i < 22 * k; i++) {
    const a = rand(0, 6.28), v = rand(90, 330) * k;
    r.emit({ tex: A.glow, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.6), size: rand(0.12, 0.3), tint: i % 3 ? PINK : PALE, glow: true, drag: 5 });
  }
  if (strong) for (let i = 0; i < 5; i++) r.emit({ tex: A.extra.rushHeart!, x: x + rand(-20, 20), y: y + rand(-14, 6), vy: rand(-120, -60), life: rand(0.7, 1.1), size: rand(0.8, 1.3), drag: 1.5 });
}

/** How far the trace of a heart monitor strays from its line, k: 0 = its start, 1 = its end */
function trace(k: number): number {
  const at = (k * 2.5) % 1;
  if (at > 0.62) return 0;
  if (at > 0.5) return 9;
  if (at > 0.4) return -22;
  return at > 0.32 ? 6 : 0;
}

/** Everything that comes from this player, x and y: where they are drawn */
export function drawPulses(r: Renderer, sim: Sim, p: Player, x: number, y: number, dt: number): void {
  const list = running.get(r);
  if (!list?.length) return;
  for (const q of list) {
    if (q.by !== p.id) continue;
    const before = q.age;
    q.age += dt;
    const o = q.to === undefined ? undefined : sim.players[q.to];
    if (o) reach(r, q.age, before, x, y, o);
    if (!o && q.radius) ring(r, q.age, x, y, q.radius);
  }
  running.set(r, list.filter((q) => q.age < 1 && sim.players[q.by]?.alive));
}

function ring(r: Renderer, age: number, x: number, y: number, radius: number): void {
  for (const since of [age, age - SECOND]) {
    const k = since / OUT;
    if (k <= 0 || k >= 1.5) continue;
    const far = radius * (1 - (1 - Math.min(1, k)) ** 2), fade = Math.min(1, (1.5 - k) * 2);
    r.hud.circle(x, y, far).stroke({ width: 14, color: DEEP, alpha: 0.22 * fade }).circle(x, y, far).stroke({ width: 4, color: PINK, alpha: 0.85 * fade });
  }
}

function reach(r: Renderer, age: number, before: number, x: number, y: number, o: Player): void {
  const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1, steps = Math.max(6, Math.round(d / 5));
  const head = Math.min(1, age / WAY), fade = Math.min(1, Math.max(0, (STAYS - age) / 0.25));
  if (before < WAY && age >= WAY) beat(r, o.x, o.y, false);
  if (!fade) return;
  for (const [width, color, alpha] of [[9, DEEP, 0.35], [3, PALE, 0.95]] as const) {
    r.hud.moveTo(x, y);
    for (let i = 1; i <= steps * head; i++) {
      const k = i / steps, off = trace(k) * Math.min(1, d / 120);
      r.hud.lineTo(x + dx * k - (dy / d) * off, y + dy * k + (dx / d) * off);
    }
    r.hud.stroke({ width, color, alpha: alpha * fade, join: 'round', cap: 'round' });
  }
}

/** left: share of the time, 1 = all of it */
export function worn(r: Renderer, p: Player, x: number, y: number, left: number, dt: number): void {
  const A = r.atlas, at = (r.time % BEAT) / BEAT, thud = Math.exp(-at * 7) + 0.6 * Math.exp(-Math.abs(at - 0.28) * 14), from = -Math.PI / 2;
  // About to end: it flickers
  const show = p.rush > 1 || r.time % 0.25 < 0.16 ? 1 : 0.35;
  r.glow.put(A.glow, x, y, 0, 0.85 + 0.12 * thud, undefined, PINK, (0.24 + 0.16 * thud) * show);
  r.hud.moveTo(x, y - 30).arc(x, y, 30, from, from + Math.PI * 2 * Math.min(0.9999, left)).stroke({ width: 2.5, color: PINK, alpha: 0.9 * show });
  if (p.lifeline > 0) r.things.put(p.rushTier > 3 ? A.extra.whiteHeart! : A.extra.rushHeart!, x + 25, y - 25, 0, 1 + 0.18 * thud);
  // A short streak behind whoever runs
  if (p.moving && Math.random() < dt * 30) r.emit({ tex: A.glow, x: x + rand(-7, 7), y: y + rand(-7, 7), life: 0.28, size: 0.32, tint: PINK, glow: true, alpha: 0.45 });
}
