/** Mono-wires: the hand of an android with a glowing wire out of its wrist. How a strike shows is in crack(), and every level uses it, see render/levels/wires.ts. */
import { WEAPONS, weaponOf, type WeaponId } from '../../sim/content';
import { rungOf, tierIn } from '../../sim/rung';
import { ROUND, STAYING, clear, reachOf } from '../../sim/levels/wires';
import { angleDiff, type Player, type Sim } from '../../sim/sim';
import type { Synth } from '../../synth';
import { effect } from '../../voices';
import { GRIP, WEAPON_H, WEAPON_W, circle, rr, type Ctx } from '../draw';
import type { PlayerView, Renderer } from '../renderer';
import type { Look } from './types';

/** The colours of a wire, from its edge to its core */
export const GLOW = 0xff5a10, HEAT = 0xff9a3c, CORE = 0xfff4dc;

/** A glowing line in a picture of a weapon */
export function glowing(g: Ctx, way: (g: Ctx) => void, width = 1.5): void {
  g.lineCap = g.lineJoin = 'round';
  for (const [w, color] of [[width + 4, 'rgba(255,80,10,.35)'], [width + 1.6, '#ff8a2a'], [width * 0.7, '#fff6e0']] as const) { g.beginPath(); way(g); g.lineWidth = w; g.strokeStyle = color; g.stroke(); }
}
export interface Metal { /** Forearm, its bands, and the metal of the hand */ body: string; band: string; metal?: string }
const INK = '#14161c';
/** Where a wire comes out of the wrist */
export const port = (g: Ctx, x: number, y: number, r = 2.6): void => { circle(g, x, y, r, '#2a2e38', 1); circle(g, x, y, r * 0.62, '#ffb347'); circle(g, x, y, r * 0.3, '#fff6e0'); };
/**
 * The hand of an android, seen from above, with the wrist behind it: it takes the place of the right hand, so its middle is at (0, 0). half: how thick
 * the forearm is, back: how far it goes up the arm
 */
export function android(g: Ctx, { body, band, metal = '#c3ccd8' }: Metal, half = 4.6, back = 12): void {
  rr(g, -back, -half, back - 3.5, half * 2, 2.4, body, INK, 1.5);
  rr(g, -back + 2.4, -half + 0.8, 2, half * 2 - 1.6, 0.6, band, '', 0);
  // Thumb, four fingers, the back of the hand with its knuckles
  g.save(); g.translate(1, 4.6); g.rotate(0.7); rr(g, -1, -1.7, 8, 3.4, 1.5, metal, INK, 1.2); g.restore();
  for (const [y, a, n] of [[-4.2, -0.16, 7], [-1.5, -0.04, 8.6], [1.3, 0.06, 8.2], [3.9, 0.18, 6.6]] as const) { g.save(); g.translate(4.5, y); g.rotate(a); rr(g, -1, -1.35, n, 2.7, 1.2, metal, INK, 1.1); g.beginPath(); g.moveTo(n * 0.5, -1); g.lineTo(n * 0.5, 1); g.lineWidth = 0.9; g.strokeStyle = INK; g.stroke(); g.restore(); }
  rr(g, -3.6, -5.2, 9.6, 10.4, 2.6, metal, INK, 1.4);
  rr(g, -2.2, -3.9, 6.6, 2, 1, 'rgba(255,255,255,.45)', '', 0);
  rr(g, -4.8, -half - 0.8, 3.2, half * 2 + 1.6, 1.3, '#7d8796', INK, 1.3);
}
/** What hangs out of a wrist at (x, y) while nobody strikes, and trails behind the hand */
export const loose = (x: number, y: number, side: number, long: number) => (g: Ctx): void => { g.moveTo(x, y); g.bezierCurveTo(x + long * 0.2, y + side * long * 0.42, x + long * 0.62, y + side * long * 0.5, x + long * 0.72, y + side * long * 0.2); g.bezierCurveTo(x + long * 0.77, y + side * long * 0.05, x + long * 0.88, y - side * long * 0.02, x + long, y + side * long * 0.12); };
/** A hand with what hangs out of it. bare: without that, for as long as it strikes */
export type Hand = (g: Ctx, bare?: boolean) => void;
const SIZE = 1.28;
/** Everything that is metal is drawn bigger than a hand of flesh, so that it can be seen from above */
const big = (g: Ctx, draw: () => void): void => { g.save(); g.scale(SIZE, SIZE); draw(); g.restore(); };
export const oneWire = (m: Metal, more?: (g: Ctx) => void): Hand => (g, bare) => { big(g, () => android(g, m, 4.6, 10.4)); if (!bare) glowing(g, loose(-4, 0, 1, 34), 1.6); big(g, () => { port(g, -3.2, 0); more?.(g); }); };
export const twoWires = (m: Metal, more?: (g: Ctx) => void): Hand => (g, bare) => { big(g, () => android(g, m, 5, 10.4)); if (!bare) for (const y of [-1, 1]) glowing(g, loose(-4, y * 5.2, y, 29), 1.5); big(g, () => { for (const y of [-1, 1]) port(g, -3.2, y * 4.2, 2.3); more?.(g); }); };
/** The forearm is a drum, and what comes out of it is as thick as a rope */
export const thickWire = (m: Metal, more?: (g: Ctx) => void): Hand => (g, bare) => {
  big(g, () => { android(g, m, 7.6, 10.4); circle(g, -5, 0, 5.6, '#8d97a6', 1.4); circle(g, -5, 0, 3.6, '#ff8a2a', 1.1); });
  if (!bare) glowing(g, loose(-6, 0, 1, 42), 3.4);
  big(g, () => { port(g, -5, 0, 3); more?.(g); });
};
/** The hands of a weapon from level I on without their wires, as textures for crack() */
export const bare = (id: WeaponId, hands: readonly Hand[]): Record<string, [number, number, (g: Ctx) => void]> =>
  Object.fromEntries(hands.map((hand, n) => [`bare-${id}-${n + 1}`, [WEAPON_W, WEAPON_H, (g) => { g.translate(GRIP - WEAPON_W / 2, 0); hand(g, true); }]]));

/**
 * How a wire is drawn. strands: how far each of them is behind the first one, in seconds, and how thick it is. lag: so many seconds the end of it
 * is behind the hand, which is what bends it. marks: on whoever it touches on its way
 */
export interface Lash { strands: readonly (readonly [behind: number, width: number])[]; lag: number; marks: (r: Renderer, x: number, y: number, marks: readonly { x: number; y: number }[]) => void }
const POINTS = 16, OUT = 0.022, IN = 0.07;
const ease = (s: number): number => s * s * (3 - 2 * s);
/** Where the wire points at a moment of its strike, from 1 on the right side of the funnel to -1 on the left one and back. once: how long one way takes. Almost at the same speed all the way, only the turn is round */
export const swept = (t: number, once: number): number => { const s = Math.min(1, Math.max(0, t / once)), b = Math.min(1, Math.max(0, t / once - 1)), go = (k: number) => 0.6 * k + 0.4 * ease(k); return 1 - 2 * go(s) + 2 * go(b); };
/** The strike that runs, and where it was in the last picture */
interface Shown { t: number; was: number; round: boolean }
const shown = new WeakMap<PlayerView, Shown>();

/** A line with a glow around it */
function stroke(r: Renderer, points: readonly number[], width: number, alpha: number, color = HEAT): void {
  for (const [w, tint, part] of [[width + 7, GLOW, 0.16], [width + 2.6, color, 0.5], [width, CORE, 1]] as const) {
    r.hud.moveTo(points[0]!, points[1]!);
    for (let n = 2; n < points.length; n += 2) r.hud.lineTo(points[n]!, points[n + 1]!);
    r.hud.stroke({ width: w, color: tint, alpha: alpha * part, cap: 'round', join: 'round' });
  }
}
/** Where the wrist is that the wire comes out of */
export const handAt = (p: Player, v: PlayerView, x: number, y: number): { x: number; y: number } => {
  const { pose } = v.motion, c = Math.cos(p.face), s = Math.sin(p.face);
  return { x: x + pose.x * c - pose.y * s, y: y + pose.x * s + pose.y * c };
};

/**
 * The strike of this moment, every frame while the weapon is in the hand: a thread that is pulled through the funnel from right to left and back, its end behind
 * the hand. Whoever it touches glows in that moment. The rules hit at the beginning and at the turn, never after it has touched somebody. */
export function crack(r: Renderer, sim: Sim, p: Player, v: PlayerView, x: number, y: number, { strands, lag, marks }: Lash): void {
  const { t, rate } = v.motion, held = p.weapons[p.active], def = weaponOf(held), once = def.sweep! / Math.max(rate, 1), all = once * 2;
  let w = shown.get(v);
  if (t < (w?.t ?? Infinity) && t < 0.1) {
    shown.set(v, w = { t, was: 0, round: !!(v.mode & ROUND) && held.id === 'monowire' });
    r.light(x + Math.cos(p.face) * def.range! * 0.6, y + Math.sin(p.face) * def.range! * 0.6, def.range! * 1.5, HEAT, 0.16);
  }
  // What hangs out of the wrist is what strikes
  const rung = rungOf(held), striking = t < all + lag + IN;
  v.weapon.texture = (striking && r.atlas.extra[`bare-${held.id}-${tierIn(rung)}`]) || r.atlas.forms[held.id]?.[tierIn(rung)] || r.atlas.weapons[held.id];
  if (!w) return;
  w.t = t;
  const last = w.was;
  w.was = t;
  if (p.vanish > 0 || t > all + lag + IN + 0.06) return;
  const reach = reachOf(p, def), half = w.round ? Math.PI : def.arc! / 2, hand = handAt(p, v, x, y), dim = Math.min(1, Math.max(0, (all + lag + IN - t) / IN));
  const at = (k: number, when: number) => p.face + half * swept(when - lag * k ** 1.4, once);
  // As far as the funnel goes, so everybody sees what it reaches
  const rim: number[] = [], pieces = w.round ? 40 : 12;
  for (let n = 0; n <= pieces; n++) { const a = p.face + half * ((2 * n) / pieces - 1), far = clear(sim, x, y, a, reach); rim.push(x + Math.cos(a) * far, y + Math.sin(a) * far); }
  stroke(r, rim, 0.8, 0.34 * dim);
  const spin = (when: number, width: number, alpha: number) => {
    const long = Math.min(1, when / OUT) * (when > all + lag ? dim : 1), far = clear(sim, x, y, at(1, when), reach) * long, points = [hand.x, hand.y];
    for (let n = 1; n <= POINTS; n++) { const k = n / POINTS, a = at(k, when), d = k * far, near = Math.max(0, 1 - k * 2.5); points.push(x + Math.cos(a) * d + (hand.x - x) * near, y + Math.sin(a) * d + (hand.y - y) * near); }
    stroke(r, points, width, alpha);
  };
  for (const [behind, width] of strands) {
    const when = t - behind;
    if (when <= 0) continue;
    // Where it has just been, fainter and fainter
    if (when < all + lag) for (const n of [5, 4, 3, 2, 1]) if (when > n * 0.01) spin(when - n * 0.01, width * 0.8, 0.34 * (1 - n / 6));
    spin(when, width, dim);
  }
  const touched: { x: number; y: number }[] = [];
  if (t < all + lag) sim.forNear(x, y, reach, (i, d) => {
    if (touched.length > 5) return;
    const zx = sim.zx[i]!, zy = sim.zy[i]!, off = angleDiff(Math.atan2(zy - y, zx - x), p.face), k = d / reach, side = (when: number) => Math.sign(half * swept(when - lag * k ** 1.4, once) - off);
    if (Math.abs(off) <= half && side(last) !== side(t) && sim.map.lineOfSight(x, y, zx, zy)) touched.push({ x: zx, y: zy });
  });
  if (touched.length) marks(r, x, y, touched);
}
/** A strike that stays: the wire lies where its owner looks by now, and trembles */
export function beam(r: Renderer, sim: Sim, p: Player, v: PlayerView, x: number, y: number, seconds: number): void {
  const { t } = v.motion;
  if (!(v.mode & STAYING) || t < WEAPONS.longwire.sweep * 2 || t > seconds || p.vanish > 0) return;
  const far = clear(sim, x, y, p.face, reachOf(p, weaponOf(p.weapons[p.active]))), hand = handAt(p, v, x, y), ex = x + Math.cos(p.face) * far, ey = y + Math.sin(p.face) * far, points: number[] = [];
  for (let n = 0; n <= POINTS; n++) { const k = n / POINTS, off = 2.2 * Math.sin(k * Math.PI) * Math.sin(r.time * 47 + k * 9); points.push(hand.x + (ex - hand.x) * k - Math.sin(p.face) * off, hand.y + (ey - hand.y) * k + Math.cos(p.face) * off); }
  stroke(r, points, 3, Math.min(1, (seconds - t) / 0.15));
  r.lights.put(r.atlas.glow, (x + ex) / 2, (y + ey) / 2, 0, far / 60, far / 60, HEAT, 0.35);
}
/** A wire between two places */
export const line = (r: Renderer, x: number, y: number, tx: number, ty: number, width: number, alpha: number): void => stroke(r, [x, y, tx, ty], width, alpha);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Whoever it has cut: an edge that glows for a moment, across the way of the wire */
export function cuts(r: Renderer, x: number, y: number, marks: readonly { x: number; y: number }[], size: number, tint = HEAT): void {
  for (const m of marks) {
    const a = Math.atan2(m.y - y, m.x - x) + rnd(-0.25, 0.25);
    r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: a + 0.5, life: 0.34, size: size * 1.15, tint: GLOW, glow: true, alpha: 0.9 });
    r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: a + 0.5, life: 0.2, size: size * 0.8, tint: 0xffffff, glow: true });
    for (let i = 0; i < 3; i++) { const d = a + rnd(-0.7, 0.7), f = rnd(90, 260); r.emit({ x: m.x, y: m.y, vx: Math.cos(d) * f, vy: Math.sin(d) * f, life: rnd(0.14, 0.3), size: rnd(0.18, 0.34), tint, glow: true, drag: 5 }); }
  }
}

/** The way there and the way back of a wire, each as long as `long`. The way back is softer, otherwise it gets on everybody's nerves twice a second. */
export function sway(s: Synth, long: number, low: number, high: number, volume: number, q = 1.8, at = 0): void {
  s.burst(long, volume, 'bandpass', low, high, q, at, long * 0.6);
  s.burst(long * 1.15, volume * 0.6, 'bandpass', high * 0.85, low * 1.1, q, at + long, long * 0.25);
}

export const wires: Look = {
  weapons: {
    monowire: oneWire({ body: '#2c313c', band: '#ff8a2a' }),
    twinwire: twoWires({ body: '#5b2f4d', band: '#f08aa8' }),
    longwire: thickWire({ body: '#23262e', band: '#ff8a2a' }),
  },
  weaponSounds: {
    // There and back is heard as two: a hiss that rises, a small crack where the wire turns, and a softer hiss that falls. Somebody who catches fire sizzles.
    monowire: {
      swing: effect('swing', 0.36, (s) => { sway(s, 0.13, 1400, 7200, 0.44); s.crack(0.36, 4200, 0.125, 0.015); s.grains(4, 0.06, 0.22, 3800, 8200, 0.135, 5, 0.014); }, { trim: 2, room: 'near' }),
      strike: effect('strike', 0.42, (s) => { s.burst(0.36, 0.36, 'highpass', 6400, 3600, 0.8, 0.03, 0.02); s.grains(9, 0.28, 0.24, 2600, 6400, 0.04, 4, 0.02); s.squelch(0.1, 0.3, 900, 0.02); }, { trim: 1 }),
    },
    twinwire: {
      swing: effect('swing', 0.42, (s) => { for (const at of [0, 0.032]) { sway(s, 0.14, 1100 + at * 9000, 6200, 0.36, 1.8, at); s.crack(0.3, 3600 + at * 20000, at + 0.135, 0.014); } s.grains(5, 0.08, 0.22, 3200, 7600, 0.16, 5, 0.014); }, { trim: 2, room: 'near' }),
      strike: effect('strike', 0.46, (s) => { s.burst(0.4, 0.4, 'highpass', 5600, 3000, 0.8, 0.03, 0.02); s.grains(12, 0.32, 0.26, 2200, 5800, 0.04, 4, 0.02); s.squelch(0.12, 0.32, 820, 0.02); }, { trim: 1 }),
    },
    // Takes its time, and where it turns it is a whip for cattle
    longwire: {
      swing: effect('swing', 0.62, (s) => { sway(s, 0.17, 500, 5600, 0.56, 1.5); s.driven(3, 0.7, (d) => { d.crack(0.8, 2400, 0.165, 0.02); d.thump(240, 80, 0.1, 0.6, 0.165); }); s.grains(10, 0.18, 0.3, 2600, 7600, 0.18, 5, 0.018); }, { trim: 2, room: 'far' }),
      strike: effect('strike', 0.7, (s) => { s.burst(0.6, 0.45, 'highpass', 5200, 2200, 0.8, 0.05, 0.03); s.grains(18, 0.5, 0.3, 1800, 5200, 0.06, 4, 0.024); s.squelch(0.18, 0.5, 620, 0.04); }, { trim: 2 }),
    },
  },
};
