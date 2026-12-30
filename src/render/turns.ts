import { angleDiff } from '../sim/sim';

/** Radians per second at most: half a turn takes a sixth of a second */
const QUICK = 20;
/** How quickly the rest of a turn is made up, per second: what comes in steps is even, and at most a few hundredths of a second late */
const SOFT = 30;
/** More than are ever there at once. Numbers are given one after the other, so two of them in the same place are a rare thing, and look as the rules say. */
const SLOTS = 4096;

/**
 * Which way zombies are turned in the picture. The rules turn them in steps, some of them by half a circle at once; a body needs a moment for it.
 * Where they stand, bite and spit does not depend on it. There may be hundreds: no objects, and nothing in a step of the simulation.
 */
export class Turns {
  private readonly who = new Int32Array(SLOTS).fill(-1);
  private readonly seen = new Uint32Array(SLOTS);
  private readonly turn = new Float32Array(SLOTS);
  private picture = 1;
  private most = 0;
  private share = 0;
  /** Before every picture. dt: seconds since the last one */
  begin(dt: number): void { this.picture++; this.most = QUICK * dt; this.share = 1 - Math.exp(-SOFT * dt); }
  /** Whoever was not in the last picture looks where they should right away */
  of(id: number, to: number): number {
    const i = id & (SLOTS - 1);
    if (this.who[i] === id && this.picture - this.seen[i]! <= 1) {
      const from = this.turn[i]!;
      to = from + Math.max(-this.most, Math.min(this.most, angleDiff(to, from) * this.share));
    }
    this.who[i] = id; this.seen[i] = this.picture; this.turn[i] = to;
    return to;
  }
}
