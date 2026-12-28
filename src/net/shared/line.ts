/** A line that is not there: how long messages take on it, for tests and for trying things out. Times are in milliseconds. */

export interface LineShape {
  /** There and back without anything else */
  ping: number;
  /** Up to so much is added to each way, evenly spread */
  jitter?: number;
  /** For so long nothing gets through ... */
  stall?: number;
  /** ... once in this time */
  every?: number;
}

/** One direction. Messages arrive in the order in which they were sent, like on a WebSocket: a late one holds up all behind it. */
export class Line {
  private last = 0;
  constructor(readonly shape: LineShape, private readonly random: () => number = Math.random) {}

  /** When something arrives that is sent now */
  arrival(now: number): number {
    const { ping, jitter = 0, stall = 0, every = 0 } = this.shape;
    let at = now + ping / 2 + (jitter && this.random() * jitter);
    if (every > 0) { const into = at % every; if (into < stall) at += stall - into; }
    this.last = Math.max(this.last, at);
    return this.last;
  }
}

/** The same row of numbers every time. seed: a whole number above 0 */
export function row(seed: number): () => number {
  let n = seed;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}
