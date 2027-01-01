/** What a theme is made of. How to add one: docs/fields.md */
import { COLS, LOW, ROWS, TALL } from '../map';
import type { Rng } from '../rng';

/** Something that stands on the field, in tiles. variant: 0 to 3, which one of its looks it has. kind: what it is, where the size does not say it. low: one sees and shoots over it. tips: it falls over, see shelves.ts */
export interface Prop { c: number; r: number; w: number; h: number; variant: number; kind?: string; low?: true; tips?: true }
/** What can be on the ground of a tile (Site.wet): water slows down whoever walks in it, a ford does not. RAIL and DECK: a track, and where one crosses it */
export const WATER = 1, FORD = 2, RAIL = 3, DECK = 4;
/** So many rows belong to a track */
export const TRACK_ROWS = 3;
export interface Lamp { x: number; y: number }

export interface Theme {
  /** Puts everything onto an empty field. Chance only out of `site.rng`, and every loop has a largest number of tries. */
  build(site: Site): void;
  /** What stands there has gaps of two tiles between it or none, so that no large boss hangs in one. The yard is from before that. */
  wide?: true;
}

/** An empty field while something is put onto it */
export class Site {
  readonly solid = new Uint8Array(COLS * ROWS);
  /** The upper row of every track, see trains.ts */
  readonly tracks: number[] = [];
  /** What the ground of a tile is: 0, WATER, FORD, RAIL or DECK */
  readonly wet = new Uint8Array(COLS * ROWS);
  readonly props: Prop[] = [];
  readonly lamps: Lamp[] = [];
  /** Places in the open where some of a wave come out of the ground */
  readonly exits: Lamp[] = [];
  constructor(readonly rng: Rng) {}

  /** Room for something of this size: within the field, away from the middle, where people start, and with so many free tiles around it */
  hasRoom(c: number, r: number, w: number, h: number, gap = 1): boolean {
    if (c < 0 || r < 0 || c + w > COLS || r + h > ROWS) return false;
    if (Math.abs(c + w / 2 - COLS / 2) < 5 && Math.abs(r + h / 2 - ROWS / 2) < 4) return false;
    for (let y = Math.max(0, r - gap); y < Math.min(ROWS, r + h + gap); y++) for (let x = Math.max(0, c - gap); x < Math.min(COLS, c + w + gap); x++) if (this.solid[y * COLS + x]) return false;
    return true;
  }
  put(prop: Prop): void {
    const { c, r, w, h, low } = prop;
    for (let y = r; y < r + h; y++) this.solid.fill(low ? LOW : TALL, y * COLS + c, y * COLS + c + w);
    this.props.push(prop);
  }
}
