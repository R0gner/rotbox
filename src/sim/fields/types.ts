/** What a theme is made of. How to add one: docs/fields.md */
import { COLS, ROWS } from '../map';
import type { Rng } from '../rng';

/** Something that stands on the field, in tiles. variant: 0 to 3, which one of its looks it has */
export interface Prop { c: number; r: number; w: number; h: number; variant: number }
export interface Lamp { x: number; y: number }

export interface Theme {
  /** Puts everything onto an empty field. Chance only out of `site.rng`, and every loop has a largest number of tries. */
  build(site: Site): void;
}

/** An empty field while something is put onto it */
export class Site {
  readonly solid = new Uint8Array(COLS * ROWS);
  readonly props: Prop[] = [];
  readonly lamps: Lamp[] = [];
  constructor(readonly rng: Rng) {}

  /** Room for something of this size: within the field, away from the middle, where people start, and with one free tile around it */
  hasRoom(c: number, r: number, w: number, h: number): boolean {
    if (c < 0 || r < 0 || c + w > COLS || r + h > ROWS) return false;
    if (Math.abs(c + w / 2 - COLS / 2) < 5 && Math.abs(r + h / 2 - ROWS / 2) < 4) return false;
    for (let y = Math.max(0, r - 1); y <= Math.min(ROWS - 1, r + h); y++) for (let x = Math.max(0, c - 1); x <= Math.min(COLS - 1, c + w); x++) if (this.solid[y * COLS + x]) return false;
    return true;
  }
  put(prop: Prop): void {
    const { c, r, w, h } = prop;
    for (let y = r; y < r + h; y++) this.solid.fill(1, y * COLS + c, y * COLS + c + w);
    this.props.push(prop);
  }
}
