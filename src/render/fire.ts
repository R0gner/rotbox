/** Fire on screen: burning ground, the ring of an inferno, burning zombies and things bursting into flames. Textures from looks/pyro.ts. */
import type { ZoneKind } from '../sim/content';
import type { Sim } from '../sim/sim';
import type { Zone } from '../sim/units';
import type { Renderer } from './renderer';

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** How fast a flame flickers and sways, the same for everything that burns */
function tongue(r: Renderer, x: number, y: number, size: number, seed: number, alpha: number): void {
  const f = 0.82 + 0.18 * Math.sin(r.time * 13 + seed * 2.3) + 0.1 * Math.sin(r.time * 23 + seed);
  r.glow.put(r.atlas.extra.pyroFlame!, x, y, 0.2 * Math.sin(r.time * 7 + seed * 1.7), size * (2 - f) * 0.95, size * f, 0xffffff, alpha, 0.5, 0.78);
}
export { tongue };

/** Fire out of a hose. tints: young, older, almost gone. size: how wide it is, compared with a flamethrower */
export function flying(r: Renderer, x: number, y: number, age: number, i: number, tints: readonly [number, number, number] = [0xffd070, 0xff7a20, 0xc03010], size = 1): void {
  const s = (0.22 + age * 0.75) * size;
  r.glow.put(r.atlas.glow, x, y, 0, s, s, age < 0.35 ? tints[0] : age < 0.7 ? tints[1] : tints[2], 0.6 * (1 - age * 0.7));
  if (i % 4 === 0) r.lights.put(r.atlas.glow, x, y, 0, 2.6, 2.6, tints[1], 0.35);
}

/** Where a flame of burning ground stands already in this picture. No two in one place, however many patches lie on top of each other: whoever stands in there has to be seen. */
const taken = new Set<number>();
const PLACE = 24;
export const kindle = (): void => taken.clear();

/** So many patches in the picture have all their flames, more of them share as many */
const PATCHES = 30;
/** How wide a patch is in the picture, by its place: one that gets wider spreads. Online each snapshot has patches of its own, so not by the object. */
export interface Spread { r: number; seen: number }
/** How quickly it spreads, per second: a tenth of a second for nearly all of it */
const SPREADS = 25;
const BURNING: readonly ZoneKind[] = ['fire', 'trail', 'embers', 'oil', 'napalm', 'campfire'];
/** Seconds after which a patch is another one */
const AWAY = 0.25;
function spread(r: Renderer, z: Zone): number {
  const place = (Math.round(z.x) * 4096 + Math.round(z.y)) * BURNING.length + BURNING.indexOf(z.kind), was = r.spreads.get(place);
  if (!was || r.time - was.seen > AWAY) {
    if (r.spreads.size > 300) for (const [other, { seen }] of r.spreads) if (r.time - seen > AWAY) r.spreads.delete(other);
    r.spreads.set(place, { r: z.r, seen: r.time });
    return z.r;
  }
  if (was.seen !== r.time) { was.r += (z.r - was.r) * (1 - Math.exp(-SPREADS * r.passed)); was.seen = r.time; }
  return was.r;
}
/** A patch of burning ground: scorched earth, flames that always stand at the same places, and light */
export function patch(r: Renderer, z: Zone, sim: Sim): void {
  const A = r.atlas, fade = Math.min(1, z.life * 1.6), seed = z.x * 0.13 + z.y * 0.07, wide = spread(r, z);
  r.things.put(A.extra.pyroScorch!, z.x, z.y, seed, wide / 30, wide / 30, 0xffffff, 0.85 * fade);
  // A bed of embers under the zombies, and its shine above them
  r.things.put(A.glow, z.x, z.y, 0, wide / 40, wide / 40, 0xff5208, (0.7 + 0.12 * Math.sin(r.time * 9 + seed)) * fade);
  r.glow.put(A.glow, z.x, z.y, 0, wide / 48, wide / 48, 0xff4a08, 0.3 * fade);
  r.lights.put(A.glow, z.x, z.y, 0, wide / 17, wide / 17, 0xff8a30, 0.55 * fade);
  const full = Math.max(2, Math.round(Math.min(10, Math.max(z.r < 24 ? 2 : 4, z.r / 7)) * Math.min(1, PATCHES / sim.zones.length))), n = r.lowEffects ? Math.ceil(full / 2) : full;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed, d = Math.sqrt((i + 0.35) / n) * wide * 0.82;
    const x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d * 0.9 + 6, place = Math.floor(x / PLACE) * 4096 + Math.floor(y / PLACE);
    if (taken.has(place)) continue;
    taken.add(place);
    tongue(r, x, y, (r.lowEffects ? 1 : 0.82) * (0.75 + ((i * 37) % 10) / 22) * (0.4 + 0.6 * fade), i + seed, 0.9 * fade);
  }
  if (!r.lowEffects && Math.random() < 0.07) r.emit({ x: z.x + rand(-wide, wide) * 0.6, y: z.y + rand(-wide, wide) * 0.6, vx: rand(-20, 20), vy: rand(-90, -40), life: rand(0.4, 0.8), size: rand(0.2, 0.35), tint: 0xffb040, glow: true, drag: 1 });
}

/** The ring of the inferno: a wall of flames running outwards */
function ring(r: Renderer, z: Zone): void {
  const A = r.atlas, fade = Math.min(1, z.life * 4), full = Math.min(56, Math.round(z.r / 4) + 8), n = r.lowEffects ? Math.ceil(full / 2) : full;
  r.glow.put(A.ring, z.x, z.y, 0, z.r / 56, z.r / 56, 0xff5208, 0.45 * fade);
  r.glow.put(A.glow, z.x, z.y, 0, z.r / 55, z.r / 55, 0xff3a00, 0.3 * fade);
  r.lights.put(A.glow, z.x, z.y, 0, z.r / 22, z.r / 22, 0xff9a40, 0.95 * fade);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, d = z.r - 4 - (i % 3) * 7;
    tongue(r, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d + 6, (r.lowEffects ? 1.35 : 1.05) * (i % 2 ? 1 : 0.75), i * 3.1, fade);
  }
  if (!r.lowEffects) for (let i = 0; i < 3; i++) {
    const a = rand(0, 6.28);
    r.emit({ tex: A.smoke, x: z.x + Math.cos(a) * z.r * 0.8, y: z.y + Math.sin(a) * z.r * 0.8, vy: -20, life: rand(0.5, 0.9), size: rand(0.4, 0.8), grow: 0.8, alpha: 0.35, tint: 0x2a2320 });
  }
}

export const FIRE_ZONES: Partial<Record<ZoneKind, (r: Renderer, z: Zone, sim: Sim) => void>> = { fire: patch, trail: patch, embers: patch, oil: patch, napalm: patch, nova: ring };

/** Pitch at the feet of whoever burns in it: a dark puddle that stays as it is, and a thread behind each foot. Under everybody, so that a horde stands in the dark instead of in more colours. */
export function pitch(r: Renderer, x: number, y: number, radius: number, id: number): void {
  const k = Math.min(1.5, radius / 14);
  r.things.put(r.atlas.extra.pyroPitch!, x, y + 6 * k, (id % 7) * 0.9, 1.5 * k, 1.5 * k, 0xffffff, 0.9);
}

/** A spark flies over and lights somebody: a bright grain with a short tail, seen for as long as it needs to cross the gap */
const FLIES = 0.16;
export function hops(r: Renderer, { x, y, tx, ty }: { x: number; y: number; tx: number; ty: number }): void {
  const vx = (tx - x) / FLIES, vy = (ty - y) / FLIES, rot = Math.atan2(vy, vx);
  for (let i = 0; i < 4; i++) r.emit({ tex: r.atlas.glow, x: x - vx * i * 0.012, y: y - vy * i * 0.012, vx, vy, rot, drag: 0, life: FLIES, size: 0.34 - i * 0.07, tint: i ? 0xff8a20 : 0xfff0b0, glow: true });
  r.emit({ tex: r.atlas.extra.pyroFlame!, x: tx, y: ty, life: 0.22, size: 0.7, grow: 1.2, glow: true });
}

/** Flames on a zombie, and the light they give */
export function burning(r: Renderer, x: number, y: number, radius: number, id: number): void {
  const k = radius / 14;
  r.glow.put(r.atlas.glow, x, y, 0, 0.34 * k, 0.34 * k, 0xff5a0a, 0.4);
  tongue(r, x + Math.sin(id) * 6 * k, y + 1, 0.54 * k, id, 0.8);
  if (id % 4 === 0) r.lights.put(r.atlas.glow, x, y, 0, 2.6 * k, 2.6 * k, 0xff8a30, 0.45);
  if (r.lowEffects) return;
  tongue(r, x - Math.sin(id * 3) * 8 * k, y + 9 * k, 0.38 * k, id * 5 + 1, 0.7);
  if (Math.random() < 0.03) r.emit({ tex: r.atlas.smoke, x, y: y - 8, vy: -35, life: 0.7, size: 0.3, grow: 0.8, alpha: 0.35, tint: 0x302824 });
}

/** A flare, bottle or fireball comes down */
export function burst(r: Renderer, x: number, y: number, radius: number, big: boolean): void {
  const A = r.atlas, k = radius / 68;
  r.light(x, y, radius * 6, 0xff8a30, 0.35);
  r.shake = Math.min(20, r.shake + (big ? 3 : 1));
  r.stamp(A.crater, x, y, rand(0, 6), k * 0.9, 0x000000, 0.55);
  r.emit({ tex: A.glow, x, y, life: 0.18, size: 1.7 * k, tint: 0xffd070, glow: true });
  r.emit({ tex: A.ring, x, y, life: 0.26, size: 0.2 * k, grow: 4.2 * k, tint: 0xff7a18, glow: true });
  for (let i = 0; i < (big ? 14 : 9); i++) {
    const a = rand(0, 6.28), v = rand(60, 330) * k;
    r.emit({ tex: A.extra.pyroFlame!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.2, 0.45), size: rand(0.5, 1.1), grow: -1.4, tint: 0xffffff, glow: true, drag: 6 });
  }
  // Broken glass
  if (big) for (let i = 0; i < 6; i++) { const a = rand(0, 6.28); r.emit({ x, y, vx: Math.cos(a) * rand(120, 260), vy: Math.sin(a) * rand(120, 260), life: 0.3, size: 0.3, tint: 0xbfe8c0, glow: true }); }
}
