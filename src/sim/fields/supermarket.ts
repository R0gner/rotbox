/**
 * The supermarket: long shelves in aisles, tills in front and a store room at the back. Along an aisle one sees far, across it not at all,
 * until something explodes beside a shelf: then it falls over (shelves.ts), and one shoots over it.
 */
import { COLS, ROWS, WORLD_H, WORLD_W } from '../map';
import type { Theme } from './types';

/** Free tiles around everything, so that the largest boss gets through */
const GAP = 2;
/** Counted from the side with the tills: the tills, the columns or rows with shelves, and the wall of the store room */
const TILL = { c: 4, rows: [3, 7, 11, 18, 22, 26], w: 3 };
const SHELVES = { columns: [11, 15, 19, 23, 27, 31], halves: [3, 19], long: 10, rows: [3, 7, 11, 20, 24, 28], from: 11, to: 35 };
const WALL = { c: 38, parts: [[0, 5], [9, 5], [18, 5], [27, 5]] } as const;
const STORE = { from: 41, to: 46, pallets: 6, tries: 80, shapes: [[2, 2], [2, 1], [1, 2]] } as const;
/** How often there is a freezer, which is low, in place of a shelf, and something on offer in the wide aisle in the middle */
const CHANCE = { freezer: 0.25, offer: 0.8 };

export const supermarket: Theme = {
  wide: true,
  build(site) {
    const { rng } = site, left = rng.next() < 0.5, along = rng.next() < 0.5, x = (c: number, w = 1): number => (left ? c : COLS - c - w), look = (): number => rng.int(0, 3);
    for (const r of TILL.rows) site.put({ c: x(TILL.c, TILL.w), r, w: TILL.w, h: 1, variant: look(), kind: 'till', low: true });
    for (const [r, h] of WALL.parts) site.put({ c: x(WALL.c), r, w: 1, h, variant: look(), kind: 'wall' });
    for (let n = 0, tries = 0; n < STORE.pallets && tries < STORE.tries; tries++) {
      const [w, h] = rng.pick(STORE.shapes), c = x(rng.int(STORE.from, STORE.to - w), w), r = rng.int(2, ROWS - 2 - h);
      if (!site.hasRoom(c, r, w, h, GAP)) continue;
      site.put({ c, r, w, h, variant: look(), kind: 'pallet' });
      n++;
    }
    const shelf = (c: number, r: number, w: number, h: number): void =>
      site.put(rng.next() < CHANCE.freezer ? { c, r, w, h, variant: look(), kind: 'freezer', low: true } : { c, r, w, h, variant: look(), kind: 'shelf', tips: true });
    if (along) for (const r of SHELVES.rows) {
      const { from, to } = SHELVES, cut = rng.int(20, 24);
      shelf(x(from, cut - from), r, cut - from, 1);
      shelf(x(cut + 3, to - cut - 3), r, to - cut - 3, 1);
    } else for (const c of SHELVES.columns) for (const r of SHELVES.halves) shelf(x(c), r, 1, SHELVES.long);
    for (const c of [12, 16, 31, 35]) {
      const at = { c: x(c, 2), r: rng.pick([14, 15, 16]), w: 2, h: 1 };
      if (rng.next() < CHANCE.offer && site.hasRoom(at.c, at.r, at.w, at.h, GAP)) site.put({ ...at, variant: look(), kind: 'offer', low: true });
    }
    for (const [fx, fy] of [[0.28, 0.28], [0.62, 0.26], [0.28, 0.76], [0.62, 0.76], [0.9, 0.2], [0.9, 0.8]] as const)
      site.lamps.push({ x: (left ? fx : 1 - fx) * WORLD_W + rng.range(-50, 50), y: fy * WORLD_H + rng.range(-30, 30) });
  },
};
