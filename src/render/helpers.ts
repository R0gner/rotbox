import type { Unit } from '../sim/units';

/** Seconds in which one appears or is gone, and in which one gets all the way out of the ground */
const COMES = 0.12, RISES = 0.66;
interface Shown { u: Unit; x: number; y: number; there: number; up: number; picture: number }

/**
 * Helpers in the picture. The rules put them there and take them away within one step: several become one, or one comes back to life.
 * Nobody could see what has become of whom, so they come and go within a moment.
 */
export class Helpers {
  private readonly all = new Map<number, Shown>();
  private picture = 0;
  private dt = 0;
  begin(dt: number): void { this.picture++; this.dt = dt; }
  /** Is in the rules, and here in the picture. Returns how much of it is there, 0 to 1. */
  of(u: Unit, x: number, y: number): number {
    let s = this.all.get(u.id);
    if (!s) this.all.set(u.id, (s = { u, x, y, there: 0, up: 0, picture: 0 }));
    s.u = u; s.x = x; s.y = y; s.picture = this.picture; s.there = Math.min(1, s.there + this.dt / COMES);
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
