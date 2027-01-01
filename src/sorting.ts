/**
 * Whose controller is whose after the page was loaded again. A browser only numbers controllers, and the numbers may be other ones than
 * before. The only one of its kind is recognised, whoever is the only one with a controller just presses, and everybody else is asked, one
 * after the other. Nobody has a controller until it is known. Only for the game on its own address: in the lobby its page does the same.
 */
import { Awaited, type Device, type Pad } from './input';

/** What is kept of somebody at this screen. kind: what the browser calls the kind of their controller, empty: nobody knows */
export interface Kept { id: string; kind: string; name: string }

const DIRECTIONS: ReadonlySet<string> = new Set(['Up', 'Down', 'Left', 'Right']);
/** Presses that say "this one is mine". The cross only moves something, and the upper button says that somebody is not here. */
const claims = (pad: Pad): boolean => pad.fresh !== null && !DIRECTIONS.has(pad.fresh) && pad.fresh !== pad.button('extra');

export class Sorting {
  /** Those who had a controller, by seat, and the seats that are asked one after the other */
  private readonly all = new Map<number, Awaited>();
  private readonly asked: number[] = [];
  private line: number[] = [];
  /** seats: who sits here. Those with an Awaited wait for their controller. take: somebody has theirs now */
  constructor(private readonly seats: () => Device[], private readonly take: (seat: number, pad: Pad) => void) {
    seats().forEach((d, i) => { if (d instanceof Awaited) this.all.set(i, d); });
    if (this.all.size > 1) this.asked = [...this.all].filter(([, d]) => !this.alone(d.make)).map(([i]) => i);
    this.line = [...this.asked];
  }
  /** Whether nobody else had one like it */
  private alone(make: string): boolean { return !!make && [...this.all.values()].filter((d) => d.make === make).length === 1; }
  private waits(seat: number): Awaited | null { const d = this.seats()[seat]; return d instanceof Awaited ? d : null; }

  /** The seat whose turn it is, null: nobody is asked */
  get now(): number | null { return this.line[0] ?? null; }
  /** Those of all who were asked that have theirs already */
  get done(): number[] { return this.asked.filter((i) => !this.waits(i)); }
  /** Whoever is asked is not here. Their seat goes to the next one who presses something later. */
  skip(): void { this.line.shift(); }
  /** Somebody has pressed when it was not their turn: all of them once more */
  again(put: (seat: number, back: Awaited) => void): void {
    for (const i of this.asked) put(i, this.all.get(i)!);
    this.line = [...this.asked];
  }

  /** Once per frame. free: controllers that belong to nobody. heard: what is pressed counts already, it was not meant for the page before. */
  step(free: readonly Pad[], heard: boolean): void {
    const left = new Set(free), give = (seat: number, pad: Pad): void => { left.delete(pad); this.line = this.line.filter((i) => i !== seat); this.take(seat, pad); };
    // Changing the device in the menu is an answer as well
    this.line = this.line.filter((i) => this.waits(i));
    for (const [i, d] of this.all) {
      if (this.line.includes(i) || !this.waits(i)) continue;
      const same = [...left].filter((p) => p.make === d.make), only = same.length === 1 && this.alone(d.make);
      const single = !d.make && this.all.size === 1 && left.size === 1;
      if (only || single) give(i, only ? same[0]! : [...left][0]!);
    }
    for (const pad of left) {
      if (!claims(pad)) continue;
      if (this.now === null) { const seat = this.late(pad); if (seat !== undefined) give(seat, pad); continue; }
      if (!heard) return;
      give(this.now, pad);
      this.rest(left, pad.make, give);
      return; // the next one has to read first who is meant
    }
  }
  /** The last one gets what is left, if that is certain */
  private rest(left: ReadonlySet<Pad>, make: string, give: (seat: number, pad: Pad) => void): void {
    const [last, ...more] = this.line, [pad, ...others] = left;
    if (last === undefined || more.length || !pad || others.length) return;
    if (make && pad.make === make && this.all.get(last)!.make === make) give(last, pad);
  }
  /** Nobody is asked any more, but somebody presses who has none: the seat of one like it, otherwise the first one that waits */
  private late(pad: Pad): number | undefined {
    const waiting = [...this.all].filter(([i]) => this.waits(i));
    return (waiting.find(([, d]) => d.make === pad.make) ?? waiting[0])?.[0];
  }
}
