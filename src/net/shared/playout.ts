/**
 * Which moment of the game is on screen. States arrive at intervals and irregularly, and what is shown lies between two of
 * them, so it has to be a little in the past: one interval, and as much as most of them are late. All times are in seconds.
 */
import { quantile } from './quantile';

/** The states of so long say how irregular the line is */
const WINDOW = 2.5;
/** This share of the states is there in time. A hiccup is shorter than the rest, so it does not count. */
const IN_TIME = 0.85;
/** On top, for clocks that are not exact */
const SLACK = 0.004;
/** The delay moves by this share of the way in a second, so nothing on screen jumps with it */
const EASE = 3;
/** The same for the moment on screen */
const CHASE = 4;
/** So much further than time itself the picture moves at most, when it has something to make up for */
const HURRY = 3;
/** Further off than this it jumps */
const FAR = 0.3;

export class Playout {
  /** The moment on screen */
  shown = 0;
  /** So far in the past that is, compared with a state that arrives as quickly as possible */
  delay: number;
  private play = 0;
  /** For each state: how long after its own time it arrived. The two clocks have nothing to do with each other, only the differences count. */
  private arrivals: { time: number; way: number }[] = [];
  private quickest = 0;
  private late = 0;
  private newest = 0;

  /** interval: how far apart the states are, until that is known */
  constructor(private interval: number) { this.delay = interval + SLACK; }

  /** The first state, or the first one after a break */
  start(time: number, now: number): void {
    this.arrivals = [];
    this.newest = time;
    this.arrive(time, now);
    this.shown = this.play = time - this.delay;
  }
  /** measure: false while the game stands still. Nothing on screen may move then. */
  arrive(time: number, now: number, measure = true): void {
    const span = time - this.newest;
    this.newest = time;
    if (!measure) { this.arrivals = []; return; }
    if (span > 0 && span < 0.25) this.interval += (span - this.interval) * 0.25;
    this.arrivals.push({ time, way: now - time });
    while (this.arrivals[0]!.time < time - WINDOW) this.arrivals.shift();
    const ways = this.arrivals.map((a) => a.way);
    this.quickest = Math.min(...ways);
    this.late = quantile(ways, IN_TIME) - this.quickest;
  }
  /** dt later. steady: the game stands still, so the delay stays what it is. */
  advance(dt: number, now: number, steady = false): number {
    if (!steady) this.delay += (this.interval + this.late + SLACK - this.delay) * Math.min(1, dt * EASE);
    const off = now - this.quickest - this.delay - (this.play + dt);
    this.play = Math.abs(off) > FAR ? this.play + dt + off : Math.max(this.play, this.play + dt + off * Math.min(1, dt * CHASE));
    const next = Math.min(this.play, this.newest), step = next - this.shown;
    this.shown = step > FAR || step < 0 ? next : Math.min(next, this.shown + dt * HURRY);
    return this.shown;
  }
}
