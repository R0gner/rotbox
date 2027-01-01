/**
 * The graveyard: rows of stones in four quarters, two avenues between them, crypts and dead trees. One shoots over nearly everything and
 * walks around it. Some of a wave climb out of the open graves.
 */
import { COLS, ROWS, TILE, WORLD_H, WORLD_W } from '../map';
import type { Site, Theme } from './types';

/** Upper left corner of each quarter, how large they are, and how far apart the rows in them */
const QUARTERS = [[3, 2], [27, 2], [3, 19], [27, 19]] as const, WIDE = 18, ROW = 4, EACH = 3;
/** Free tiles around everything, so that the largest boss gets through. In a row the stones stand side by side. */
const GAP = 2;
const CRYPT = { w: 4, h: 3 };
/** How often there is a tree or a piece of fence in place of stones, graves in front of a row, and a fence from one row to the next */
const CHANCE = { tree: 0.17, fence: 0.15, graves: 0.45, across: 0.55 };

export const graveyard: Theme = {
  wide: true,
  build(site) {
    const { rng } = site, crypts = [rng.int(0, 1), rng.int(2, 3)];
    QUARTERS.forEach(([c, r], q) => {
      const top = r + rng.int(0, 1);
      if (crypts.includes(q)) site.put({ c: c + rng.int(2, WIDE - CRYPT.w - 2), r: top + rng.int(0, 1) * ROW, ...CRYPT, variant: rng.int(0, 3), kind: 'crypt' });
      for (let n = 0; n < EACH; n++) row(site, c, c + WIDE, top + n * ROW);
      for (let n = 0; n < EACH - 1; n++) if (rng.next() < CHANCE.across) across(site, c, c + WIDE, top + n * ROW);
    });
    for (const [fx, fy] of [[0.24, 0.24], [0.76, 0.24], [0.5, 0.06], [0.5, 0.94], [0.24, 0.78], [0.76, 0.78]] as const)
      site.lamps.push({ x: fx * WORLD_W + rng.range(-60, 60), y: fy * WORLD_H + rng.range(-30, 30) });
  },
};

/** Groups of stones, with a way through between two of them */
function row(site: Site, from: number, to: number, r: number): void {
  const { rng } = site;
  for (let c = from + rng.int(0, 2); c < to;) {
    const roll = rng.next(), variant = rng.int(0, 3), wide = roll < CHANCE.tree ? 1 : Math.min(rng.int(2, 5), to - c);
    if (!site.hasRoom(c, r, wide, 1, GAP)) { c++; continue; }
    group(site, c, r, wide, roll, variant);
    c += wide + GAP + rng.int(0, 1);
  }
}
function group(site: Site, c: number, r: number, wide: number, roll: number, variant: number): void {
  if (roll < CHANCE.tree) return site.put({ c, r, w: 1, h: 1, variant, kind: 'tree' });
  if (roll < CHANCE.tree + CHANCE.fence) return site.put({ c, r, w: wide, h: 1, variant, kind: 'fence', low: true });
  stones(site, c, r, wide);
}
function stones(site: Site, c: number, r: number, wide: number): void {
  const { rng } = site;
  for (let n = 0; n < wide; n++) site.put({ c: c + n, r, w: 1, h: 1, variant: rng.int(0, 3), kind: 'stone', low: true });
  if (rng.next() >= CHANCE.graves) return;
  // Next to each other, a single place between two of them would be too narrow
  const open = rng.int(1, Math.min(2, wide)), first = c + rng.int(0, wide - open);
  for (let n = 0; n < open; n++) {
    if (r + 2 >= ROWS || site.solid[(r + 1) * COLS + first + n]) return;
    site.put({ c: first + n, r: r + 1, w: 1, h: 1, variant: rng.int(0, 3), kind: 'grave', low: true });
    site.exits.push({ x: (first + n + 0.5) * TILE, y: (r + 2.5) * TILE });
  }
}
/** A fence from a stone of this row to one of the next, where nothing else is close */
function across(site: Site, from: number, to: number, r: number): void {
  const { rng, solid } = site, free = (c: number, h: number) => !solid[(r + h) * COLS + c];
  for (let tries = 0; tries < 12; tries++) {
    const c = rng.int(from, to - 1);
    let clear = !free(c, 0) && !free(c, ROW);
    for (let x = c - GAP; x <= c + GAP; x++) for (let h = 1; h < ROW; h++) clear &&= free(x, h);
    if (!clear) continue;
    site.put({ c, r: r + 1, w: 1, h: ROW - 1, variant: rng.int(0, 3), kind: 'fence', low: true });
    return;
  }
}
