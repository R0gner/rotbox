/** Mono-wires: a grip with a glowing wire on it. How a crack shows is in crack(), and every level uses it, see render/levels/wires.ts. */
import { weaponOf } from '../../sim/content';
import { ENCORE, STAYING, clear, reachOf } from '../../sim/levels/wires';
import type { Player, Sim } from '../../sim/sim';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import type { PlayerView, Renderer } from '../renderer';
import type { Look } from './types';

/** The colours of a wire, from its edge to its core */
export const GLOW = 0xff5a10, HEAT = 0xff9a3c, CORE = 0xfff4dc;

/** A glowing line in a picture of a weapon */
export function glowing(g: Ctx, way: (g: Ctx) => void, width = 1.5): void {
  g.lineCap = g.lineJoin = 'round';
  for (const [w, color] of [[width + 4, 'rgba(255,80,10,.35)'], [width + 1.6, '#ff8a2a'], [width * 0.7, '#fff6e0']] as const) { g.beginPath(); way(g); g.lineWidth = w; g.strokeStyle = color; g.stroke(); }
}
/** Loops of wire that hang from the grip at x */
export const coil = (x: number, loops: number, r: number) => (g: Ctx): void => { for (let n = 0; n < loops; n++) { g.moveTo(x + n * r * 0.9 + r, 0); g.ellipse(x + n * r * 0.9, 0, r, r * 1.25, 0, 0, Math.PI * 2); } };
/** The grip, with a ring where the wire comes out. long: how far it goes back and ahead */
export function grip(g: Ctx, back: number, ahead: number, body: string, band: string, half = 2.9): void {
  rr(g, -back, -half, back + ahead, half * 2, 2, body);
  for (let x = -back + 3; x < ahead - 4; x += 4) rr(g, x, -half + 0.6, 1.4, half * 2 - 1.2, 0.5, band, '', 0);
  rr(g, ahead - 2, -half - 1.4, 4, half * 2 + 2.8, 1.4, '#c9d2de');
}

/** How a wire is drawn: at which shares of half the funnel a strand lies, and how thick it is. bend: how far it swings out before it snaps straight */
export interface Lash { strands: readonly (readonly [off: number, width: number])[]; bend: number; color?: number }
/** Seconds until it is straight, and until it is gone after that. AGAIN: when the second one begins */
const SNAPS = 0.05, FADES = 0.15, AGAIN = 0.12, POINTS = 14;
/** Where the running crack of a player went. Everything in the rules happened at its first moment, so the wire stays there. */
interface Shown { t: number; a: number; ends: { x: number; y: number }[]; rim: { x: number; y: number }[]; side: number }
const shown = new WeakMap<PlayerView, Shown>();

/** A line with a glow around it */
function stroke(r: Renderer, points: readonly number[], width: number, alpha: number, color = HEAT): void {
  for (const [w, tint, part] of [[width + 7, GLOW, 0.16], [width + 2.6, color, 0.5], [width, CORE, 1]] as const) {
    r.hud.moveTo(points[0]!, points[1]!);
    for (let n = 2; n < points.length; n += 2) r.hud.lineTo(points[n]!, points[n + 1]!);
    r.hud.stroke({ width: w, color: tint, alpha: alpha * part, cap: 'round', join: 'round' });
  }
}
/** From the hand to its end. s: 0 = just let go, 1 = straight */
function strand(r: Renderer, x: number, y: number, end: { x: number; y: number }, s: number, bend: number, width: number, alpha: number, color?: number): void {
  const dx = end.x - x, dy = end.y - y, far = Math.hypot(dx, dy) || 1, left = (1 - s) ** 1.5, long = 1 - 0.3 * left, points: number[] = [];
  for (let n = 0; n <= POINTS; n++) {
    const k = n / POINTS, off = far * bend * left * Math.sin(k * Math.PI * 0.9) + far * 0.05 * left * Math.sin(k * 11);
    points.push(x + dx * k * long - (dy / far) * off, y + dy * k * long + (dx / far) * off);
  }
  stroke(r, points, width, alpha, color);
}
/** Where the hand that holds it is */
export const handAt = (p: Player, v: PlayerView, x: number, y: number): { x: number; y: number } => {
  const { pose } = v.motion, c = Math.cos(p.face), s = Math.sin(p.face), hx = pose.x + Math.cos(pose.a) * 12 * pose.len, hy = pose.y + Math.sin(pose.a) * 12 * pose.len;
  return { x: x + hx * c - hy * s, y: y + hx * s + hy * c };
};

/** The crack of this moment, every frame while the weapon is in the hand. Its strands end where the funnel does, and a thin line between them shows how wide it was. */
export function crack(r: Renderer, sim: Sim, p: Player, v: PlayerView, x: number, y: number, { strands, bend, color }: Lash): void {
  const { t } = v.motion, def = weaponOf(p.weapons[p.active]);
  let w = shown.get(v);
  if (t < (w?.t ?? Infinity) && t < 0.1) {
    const reach = reachOf(p, def), half = def.arc! / 2, spot = (off: number) => { const a = p.face + half * off, far = clear(sim, x, y, a, reach); return { x: x + Math.cos(a) * far, y: y + Math.sin(a) * far }; };
    w = { t, a: p.face, side: -(w?.side ?? 1), ends: strands.map(([off]) => spot(off)), rim: Array.from({ length: 11 }, (_, n) => spot(n / 5 - 1)) };
    shown.set(v, w);
    r.light(x + Math.cos(p.face) * reach * 0.6, y + Math.sin(p.face) * reach * 0.6, reach * 1.5, HEAT, 0.12);
  }
  if (!w) return;
  w.t = t;
  if (p.vanish > 0) return;
  const hand = handAt(p, v, x, y);
  for (const begins of def.cooldown < 1 && v.mode & ENCORE ? [0, AGAIN] : [0]) {
    const since = t - begins, s = Math.min(1, since / SNAPS), alpha = since < SNAPS ? 1 : 1 - (since - SNAPS) / FADES;
    if (since < 0 || alpha <= 0) continue;
    const side = begins ? -w.side : w.side;
    strands.forEach(([off, width], n) => strand(r, hand.x, hand.y, w.ends[n]!, s, bend * (off ? Math.sign(off) * side : side), width, alpha * Math.min(1, 0.35 + width / 3), color));
    if (s > 0.5) stroke(r, w.rim.flatMap((o) => [o.x, o.y]), 0.8, alpha * 0.4, color);
  }
}
/** A crack that stays: the wire lies where its owner looks by now, and trembles */
export function beam(r: Renderer, sim: Sim, p: Player, v: PlayerView, x: number, y: number, seconds: number): void {
  const { t } = v.motion;
  if (!(v.mode & STAYING) || t < SNAPS || t > seconds || p.vanish > 0) return;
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

export const wires: Look = {
  weapons: {
    // A short grip, one wire
    monowire: (g) => { grip(g, 9, 11, '#2c313c', '#4c5464'); glowing(g, coil(18, 2, 4.6)); glowing(g, (c) => { c.moveTo(26, 2); c.quadraticCurveTo(33, 8, 40, 3); }, 1.2); },
    // Two wires that come out of a fork
    twinwire: (g) => {
      grip(g, 9, 10, '#3a2530', '#6b4152');
      for (const s of [-1, 1]) { rr(g, 11, s * 5 - 1.6, 8, 3.2, 1.2, '#c9d2de'); glowing(g, (c) => { c.moveTo(19, s * 5); c.bezierCurveTo(26, s * 13, 33, s * 1, 42, s * 9); }, 1.3); }
      rr(g, 9, -6.5, 4, 13, 1.5, '#8f9aab');
    },
    // A long grip for both hands, with a drum
    longwire: (g) => {
      grip(g, 14, 15, '#23262e', '#b3471e', 3.4); rr(g, 2, -7, 10, 14, 3, '#59616f'); circle(g, 7, 0, 3.4, '#ff8a2a', 1.2);
      glowing(g, coil(23, 3, 6), 2); glowing(g, (c) => { c.moveTo(36, 3); c.bezierCurveTo(44, 12, 50, -6, 60, 3); }, 1.8);
    },
  },
  weaponSounds: {
    // A hiss that rises, a short electric crack at its end. Somebody who catches fire sizzles.
    monowire: {
      swing: effect('swing', 0.3, (s) => { s.burst(0.075, 0.5, 'bandpass', 1400, 7200, 1.8, 0, 0.05); s.crack(0.5, 4200, 0.055, 0.016); s.grains(5, 0.07, 0.3, 3800, 8200, 0.062, 5, 0.014); }, { trim: 2, room: 'near' }),
      strike: effect('strike', 0.42, (s) => { s.burst(0.36, 0.36, 'highpass', 6400, 3600, 0.8, 0.03, 0.02); s.grains(9, 0.28, 0.24, 2600, 6400, 0.04, 4, 0.02); s.squelch(0.1, 0.3, 900, 0.02); }, { trim: 1 }),
    },
    twinwire: {
      swing: effect('swing', 0.36, (s) => { for (const at of [0, 0.035]) { s.burst(0.08, 0.42, 'bandpass', 1100 + at * 9000, 6200, 1.8, at, 0.05); s.crack(0.42, 3600 + at * 20000, at + 0.055, 0.015); } s.grains(7, 0.09, 0.28, 3200, 7600, 0.08, 5, 0.014); }, { trim: 2, room: 'near' }),
      strike: effect('strike', 0.46, (s) => { s.burst(0.4, 0.4, 'highpass', 5600, 3000, 0.8, 0.03, 0.02); s.grains(12, 0.32, 0.26, 2200, 5800, 0.04, 4, 0.02); s.squelch(0.12, 0.32, 820, 0.02); }, { trim: 1 }),
    },
    // Takes its time, and then it is a whip for cattle
    longwire: {
      swing: effect('swing', 0.6, (s) => { s.burst(0.13, 0.6, 'bandpass', 500, 5600, 1.5, 0, 0.1); s.driven(3, 0.7, (d) => { d.crack(0.9, 2400, 0.1, 0.02); d.thump(240, 80, 0.1, 0.7, 0.1); }); s.grains(12, 0.2, 0.34, 2600, 7600, 0.115, 5, 0.018); s.burst(0.3, 0.12, 'bandpass', 1800, 600, 0.8, 0.13); }, { trim: 2, room: 'far' }),
      strike: effect('strike', 0.7, (s) => { s.burst(0.6, 0.45, 'highpass', 5200, 2200, 0.8, 0.05, 0.03); s.grains(18, 0.5, 0.3, 1800, 5200, 0.06, 4, 0.024); s.squelch(0.18, 0.5, 620, 0.04); }, { trim: 2 }),
    },
  },
};
