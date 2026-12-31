/**
 * Where the coins are that come along at the end of a wave: out of the places where they lie in a curve into the middle, round and round
 * there, and once the shop opens in streams to whoever they belong to. Only numbers, drawn by waveend.ts. Seconds and pixels of the window.
 */
export interface Point { x: number; y: number }

/** wait: before the first one rises, spread: until the last one does, fly: how long each is on its way, turn: how fast the whirl turns in the end, in radians per second */
export const GATHER = { wait: 0.22, spread: 0.6, fly: 0.8, turn: 8.5 };
/** The same for the way out of the whirl */
export const STREAM = { spread: 0.32, fly: 0.46 };

/** More than these are not drawn, they would only be a lump */
export const MOST = 90;
/** Which place somebody has in the whirl: seed is a number for this coin from 0 to 1 */
const orbit = (seed: number, many: number, unit: number): number => unit * (14 + (18 + 4.2 * Math.sqrt(many)) * Math.sqrt(seed) * 1.35);

const smooth = (u: number): number => u * u * (3 - 2 * u);
/** When the nth of so many rises */
export const risesAt = (n: number, many: number): number => GATHER.wait + (many > 1 ? (n / (many - 1)) * Math.min(GATHER.spread, many * 0.05) : 0);

/** from: where it lay, middle: of the whirl, t: seconds since it rises, unit: how large everything is. It never goes back: the angle only grows, and the way to the middle only gets shorter. */
export function gathering(from: Point, middle: Point, t: number, seed: number, many: number, unit = 1): Point {
  if (t <= 0) return { ...from };
  const dx = from.x - middle.x, dy = from.y - middle.y, far = Math.hypot(dx, dy), u = Math.min(1, t / GATHER.fly), ring = orbit(seed, many, unit);
  const r = far + (ring - far) * smooth(u) ** 1.25, a = Math.atan2(dy, dx) + GATHER.turn * (u < 1 ? (u * u * GATHER.fly) / 2 : t - GATHER.fly / 2);
  return { x: middle.x + Math.cos(a) * r, y: middle.y + Math.sin(a) * r };
}

/** Out of the whirl: first on outwards the way it was turning, then faster and faster to its place. u: 0 to 1 */
export function streaming(from: Point, middle: Point, to: Point, u: number, unit = 1): Point {
  const dx = from.x - middle.x, dy = from.y - middle.y, far = Math.hypot(dx, dy) || 1, out = 95 * unit;
  const via = { x: from.x + ((dx - dy * 1.2) / far) * out, y: from.y + ((dy + dx * 1.2) / far) * out }, k = Math.max(0, Math.min(1, u)) ** 1.35, q = 1 - k;
  return { x: q * q * from.x + 2 * q * k * via.x + k * k * to.x, y: q * q * from.y + 2 * q * k * via.y + k * k * to.y };
}
/** What stands on the counter while so much of it has arrived, 0 to 1. Only whole coins. */
export const counted = (before: number, now: number, share: number): number => (share >= 1 || now < before ? now : before + Math.floor((now - before) * share));
