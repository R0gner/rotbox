import { angleDiff } from '../sim/sim';

/** Radians per second at most: half a turn takes a sixth of a second */
const QUICK = 20;
/** How quickly the rest of a turn is made up, per second: what comes in steps is even, and at most a few hundredths of a second late */
const SOFT = 30;
/** Radians and px that nobody sees: whoever is torn to and fro by less than that, by two preys as close as each other or by a crowd, holds still */
const PLAY = 0.026, ROOM = 1.2;
/** So much of the rest of a turn is made up in dt seconds */
export const turnOn = (from: number, to: number, dt: number): number => from + Math.max(-QUICK * dt, Math.min(QUICK * dt, angleDiff(to, from) * (1 - Math.exp(-SOFT * dt))));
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
  /** What is shown of it: it follows with some play */
  private readonly held = new Float32Array(SLOTS);
  private picture = 1;
  private most = 0;
  private share = 0;
  /** Before every picture. dt: seconds since the last one */
  begin(dt: number): void { this.picture++; this.most = QUICK * dt; this.share = 1 - Math.exp(-SOFT * dt); }
  /** Whoever was not in the last picture looks where they should right away */
  of(id: number, to: number): number {
    const i = id & (SLOTS - 1);
    let held = to;
    if (this.who[i] === id && this.picture - this.seen[i]! <= 1) {
      const from = this.turn[i]!;
      to = from + Math.max(-this.most, Math.min(this.most, angleDiff(to, from) * this.share));
      held = this.held[i]!;
      const off = angleDiff(to, held);
      held = Math.abs(off) <= PLAY ? held : to - Math.sign(off) * PLAY;
    }
    this.who[i] = id; this.seen[i] = this.picture; this.turn[i] = to; this.held[i] = held;
    return held;
  }
}

/** Where zombies are in the picture: never further than ROOM from where they are in the rules, and without the trembling of those that push into a crowd */
export class Places {
  private readonly who = new Int32Array(SLOTS).fill(-1);
  private readonly seen = new Uint32Array(SLOTS);
  private readonly held = new Float32Array(SLOTS * 2);
  private picture = 1;
  /** Of the one asked for last */
  x = 0;
  y = 0;
  begin(): void { this.picture++; }
  of(id: number, x: number, y: number): void {
    const i = id & (SLOTS - 1);
    if (this.who[i] === id && this.picture - this.seen[i]! <= 1) {
      const dx = x - this.held[i * 2]!, dy = y - this.held[i * 2 + 1]!, d2 = dx * dx + dy * dy, back = d2 <= ROOM * ROOM ? 1 : ROOM / Math.sqrt(d2);
      x -= dx * back; y -= dy * back;
    }
    this.who[i] = id; this.seen[i] = this.picture; this.held[i * 2] = x; this.held[i * 2 + 1] = y;
    this.x = x; this.y = y;
  }
}
