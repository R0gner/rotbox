/**
 * How often one device gets the state of the game: as often as there are steps, and less often the more there is to say, the
 * busier the machine is and the further the device is behind. Whatever is left out stays out, nothing is ever made up for.
 */

export interface PaceLimits {
  /** Steps per second */
  hz: number;
  /** Bytes per second for one device */
  bytes: number;
  /** ms that all games together may take for one step. From each of them on, states come one step further apart. */
  busy: readonly number[];
  /** Never further apart than this many steps because of size or work */
  apart: number;
}
export interface Line {
  /** Bytes that wait here to be sent */
  backlog: number;
  /** Steps since the state that the device has said it has. null: it does not say. */
  age: number | null;
}

/** Bytes waiting here from which on nothing more is sent, and from which on it is less */
const FULL = 64_000, SLOW = 16_000;
/** Steps by which a device is further behind than usual, from which on it gets less, and much less */
const BEHIND = 9, FAR = 30;
/** What is slower goes back to quicker only when there is so much room for that, otherwise it would change all the time. The size of a state changes less than the work. */
const ROOM = { size: 0.93, work: 0.85 }, NONE = { size: 1, work: 1 };

export class Pace {
  /** Steps from one state to the next, without what the line of the device says */
  apart = 1;
  private size = 0;
  private last = -Infinity;
  /** The least that this device is behind, which is the length of its way. Grows slowly in case the way does. */
  private usual = Infinity;

  constructor(private readonly limits: PaceLimits) {}

  /** Whether the device gets the state after this step. load: ms that all games together take for a step. least: steps from one to the next at least */
  due(step: number, load: number, line: Line, least = 1): boolean {
    this.usual = line.age === null ? Infinity : Math.min(this.usual + 0.01, line.age);
    if (line.backlog > FULL) return false;
    const { most } = this, want = Math.max(1, this.needed(load, NONE));
    if (want > this.apart) this.apart = Math.min(most, want);
    if (want < this.apart) this.apart = Math.min(this.apart, Math.max(1, this.needed(load, ROOM)));
    return step - this.last >= Math.max(least, this.apart) * this.factor(line);
  }
  sent(step: number, bytes: number): void {
    this.last = step;
    this.size = this.size ? this.size + (bytes - this.size) * 0.1 : bytes;
  }

  private get most(): number { return this.limits.apart; }
  private needed(load: number, room: typeof NONE): number {
    const { hz, bytes, busy } = this.limits;
    const size = Math.ceil((this.size * hz) / (bytes * room.size)), work = 1 + busy.filter((ms) => load >= ms * room.work).length;
    return Math.min(this.most, Math.max(size, work));
  }
  private factor({ backlog, age }: Line): number {
    const behind = age === null ? 0 : age - this.usual;
    if (behind > FAR) return 4;
    return behind > BEHIND || backlog > SLOW ? 2 : 1;
  }
}
