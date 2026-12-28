/**
 * The inputs of one device on whoever computes the game, which needs exactly one for every step.
 *
 * The device numbers its inputs and predicts itself with them. `ack` is the last one that is part of the state: the device
 * takes that state and plays everything newer on top of it. An input that is not here in time is replaced by the one before
 * it and counts as used, so both sides have made the same number of steps and nothing has to be corrected as long as the
 * device has gone on doing the same. When the real one arrives, only a button that was pressed in it is still of interest.
 *
 * So a hiccup leaves nothing behind that waits. How long inputs wait before they are used follows from how irregularly
 * they arrive: just so long that most of them are in time.
 */
import { quantile } from './quantile';

/** What the queue has to know about an input. Buttons are bits, one number for each player at the device. */
export interface InputKind<T> {
  buttons(input: T): readonly number[];
  press(input: T, buttons: readonly number[]): T;
  /** Nobody moves with it: doing it once more or less changes no position */
  still(input: T): boolean;
}

/** This share of the inputs may be late */
const LATE = 0.15;
/** As many inputs say how irregular the line is, two seconds */
const WINDOW = 120;
/** That is looked at every so many steps */
const LOOK = 6;
/** For so many steps in a row a missing input is replaced. Then nobody is there. */
const GUESSES = 20;
/** So many steps in a row with nothing but late inputs: the device has lost time itself and will not make up for it */
const LOST = 4;
/** What waits too long is gone after about so many steps */
const DRAIN = 50;
/** More than this never waits */
const MOST = 20;

export class InputQueue<T> {
  /** The last input that is part of the state */
  ack = 0;
  private waiting: { seq: number; input: T }[] = [];
  /** The newest one that has arrived */
  private newest = 0;
  private last: T | null = null;
  /** Steps so far, and the last one before which something has arrived */
  private step = 0;
  private heard = 0;
  /** Number of the input minus steps so far, for each arrival: how far ahead of the state it was */
  private ahead: number[] = [];
  /** What `ack + 1 - step` should be, so that all but a few are in time. null: not known yet */
  private wanted: number | null = null;
  /** Buttons of the last input in the order of their numbers, and of the last one that was given out */
  private raw: readonly number[] = [];
  private given: readonly number[] = [];
  /** Buttons that were pressed in an input that was not used, and still have to be */
  private owed: number[] = [];
  private onlyLate = 0;
  private skipAt = 0;
  private skipEvery = 0;

  constructor(private readonly kind: InputKind<T>) {}

  get length(): number { return this.waiting.length; }

  /** Something has arrived. false: it is older than what is already here. */
  add(seq: number, input: T): boolean {
    if (seq <= this.newest) return false;
    if (!this.ahead.length) this.ack = seq - 1;
    this.newest = seq;
    this.heard = this.step;
    this.ahead.push(seq - this.step);
    if (this.ahead.length > WINDOW) this.ahead.shift();
    if (seq <= this.ack) this.skip(input); else this.waiting.push({ seq, input });
    return true;
  }

  /** The input for the next step. null: there has not been any. */
  next(): T | null {
    this.follow();
    this.step++;
    if (this.wanted === null || this.step % LOOK === 0) this.look();
    this.drain();
    const first = this.waiting.shift();
    if (first) {
      this.ack = first.seq;
      this.last = this.give(first.input);
      return this.last;
    }
    if (this.last === null) return null;
    // Waiting costs nothing while nobody moves, and it is right as long as inputs should wait longer than they do
    const guess = this.step - this.heard <= GUESSES && !this.kind.still(this.last) && this.excess >= 0;
    if (guess) this.ack++;
    return this.last;
  }

  /** Everything here is used up and without effect, as in a pause. Whoever sends the next one begins anew. */
  clear(): void {
    this.ack = Math.max(this.ack, this.newest);
    this.waiting = [];
    this.ahead = [];
    this.last = this.wanted = null;
    this.raw = this.given = [];
    this.owed = [];
    this.onlyLate = 0;
  }
  /** Another connection, which may count from the beginning */
  reset(): void {
    this.clear();
    this.ack = this.newest = 0;
  }

  /** So many steps longer than necessary do inputs wait. Below 0: not long enough. */
  private get excess(): number {
    return this.wanted === null ? 0 : this.wanted - (this.ack + 1 - this.step);
  }
  private look(): void {
    // An input that arrives after n steps can be used in step n + 1
    if (this.ahead.length) this.wanted = quantile(this.ahead, LATE) - 1;
  }
  /** Notices when a device is behind for good, not only for the length of a hiccup */
  private follow(): void {
    if (this.heard !== this.step || !this.ahead.length) return;
    this.onlyLate = this.newest <= this.ack ? this.onlyLate + 1 : 0;
    if (this.onlyLate < LOST) return;
    this.ack = this.newest;
    this.onlyLate = 0;
    this.ahead = this.ahead.slice(-LOST);
    this.wanted = null;
  }

  private drain(): void {
    while (this.waiting.length > MOST) this.skipFirst();
    // Those that change nothing are free
    while (this.excess > 0 && this.waiting.length > 1 && this.harmless(this.waiting[0]!.input)) this.skipFirst();
    const { excess } = this;
    if (excess <= 0 || this.waiting.length < 2) { this.skipEvery = 0; return; }
    // The others one by one: each is a step that the device has made and the state has not
    const every = Math.max(2, Math.floor(DRAIN / excess));
    if (!this.skipEvery || every < this.skipEvery) { this.skipEvery = every; this.skipAt = Math.min(Math.max(this.skipAt, this.step), this.step + every); }
    if (this.step < this.skipAt) return;
    this.skipAt = this.step + this.skipEvery;
    this.skipFirst();
  }
  private harmless(input: T): boolean {
    return this.last !== null && this.kind.still(input) && this.kind.still(this.last) && this.kind.buttons(input).every((b, i) => b === (this.raw[i] ?? 0));
  }
  private skipFirst(): void {
    const { seq, input } = this.waiting.shift()!;
    this.ack = seq;
    this.skip(input);
  }
  private skip(input: T): void {
    const now = this.kind.buttons(input);
    this.owed = now.map((b, i) => (this.owed[i] ?? 0) | (b & ~(this.raw[i] ?? 0)));
    this.raw = now;
  }
  /** Adds the buttons that are owed. One that has been held until now is let go first, otherwise nobody would notice. */
  private give(input: T): T {
    const now = this.raw = this.kind.buttons(input);
    const held = now.map((_, i) => (this.owed[i] ?? 0) & (this.given[i] ?? 0));
    this.given = now.map((b, i) => (b & ~held[i]!) | ((this.owed[i] ?? 0) & ~held[i]!));
    const changed = this.given.some((b, i) => b !== now[i]);
    this.owed = held;
    return changed ? this.kind.press(input, this.given) : input;
  }
}
