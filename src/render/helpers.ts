import type { Unit } from '../sim/units';

/** Seconds in which one appears or is gone, and in which one gets all the way out of the ground */
const COMES = 0.12, RISES = 0.66;
/**
 * Px per second, and how much of it one gains per second: about as fast as a dog leaps, see DOG in content.ts, but not from one picture to
 * the next. The rules know no run-up, and put it next to its prey at once. Further than that many px, and it has been brought to its owner.
 */
const QUICK = 1250, GAINS = 26000, BROUGHT = 220;
interface Shown { u: Unit; x: number; y: number; there: number; up: number; picture: number; /** Px per second */ v: number }

/**
 * Helpers in the picture. The rules put them there and take them away within one step: several become one, or one comes back to life.
 * Nobody could see what has become of whom, so they come and go within a moment.
 */
export class Helpers {
  private readonly all = new Map<number, Shown>();
  private picture = 0;
  private dt = 0;
  /** Where the one asked for last is in the picture */
  x = 0;
  y = 0;
  begin(dt: number): void { this.picture++; this.dt = dt; }
  /** Is in the rules, and here in the picture. Returns how much of it is there, 0 to 1. */
  of(u: Unit, x: number, y: number): number {
    let s = this.all.get(u.id);
    if (!s) this.all.set(u.id, (s = { u, x, y, there: 0, up: 0, picture: 0, v: 0 }));
    const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy), most = Math.min(QUICK, s.v + GAINS * this.dt) * this.dt, part = d > most && d < BROUGHT ? most / d : 1;
    if (this.dt > 0) s.v = part < 1 || d < BROUGHT ? (d * part) / this.dt : 0;
    this.x = s.x += dx * part; this.y = s.y += dy * part;
    s.u = u; s.picture = this.picture; s.there = Math.min(1, s.there + this.dt / COMES);
    return s.there;
  }
  /** How far it is out of the ground, 0 to 1. The rules count that in a few steps. */
  up(u: Unit, now: number): number {
    const s = this.all.get(u.id);
    if (!s) return now;
    return (s.up = Math.min(now, s.up + this.dt / RISES));
  }
  /** Those that are gone in the rules, for as long as something of them is left to see. After all the others. */
  gone(draw: (u: Unit, x: number, y: number, there: number) => void): void {
    for (const [id, s] of this.all) {
      if (s.picture === this.picture) continue;
      s.there -= this.dt / COMES;
      if (s.there <= 0) this.all.delete(id); else draw(s.u, s.x, s.y, s.there);
    }
  }
}
