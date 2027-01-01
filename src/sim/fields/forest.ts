/**
 * The forest: trees in groups, a hut or two, logs and rocks, and a creek from edge to edge. There are no straight lines, so one sees them late,
 * and water slows down whoever walks in it (WADE), people and zombies alike. Over the three fords everybody is as quick as on land.
 */
import { COLS, ROWS } from '../map';
import { FORD, WATER, type Site, type Theme } from './types';

/** The bends of the creek, in tiles, and how wide it is */
const CREEK = { at: [0.27, 0.73], wide: 4, bends: [[0.2, 3.2], [0.43, 1.3]], fords: [[3, 6], [13, 16], [23, 26]], ford: 3 } as const;
/** Free tiles between two things, so that the largest boss gets through */
const GAP = 2;
/** With more groups than that one hardly has a free line to shoot along, and runs end about two waves earlier */
const GROUPS = { most: 18, tries: 700, trees: [3, 8], spread: 30 } as const;
/** So often places with one way in are looked for and closed with a tree */
const ROUNDS = 20;
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

const dry = (site: Site, c: number, r: number, w: number, h: number): boolean => {
  for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (site.wet[y * COLS + x]) return false;
  return true;
};
const fits = (site: Site, c: number, r: number, w: number, h: number, gap: number): boolean => site.hasRoom(c, r, w, h, gap) && dry(site, c, r, w, h);

function scatter(site: Site, kind: string, count: number, shapes: readonly (readonly [number, number])[], gap: number, low: boolean): void {
  const { rng } = site;
  for (let tries = 0, n = 0; tries < 200 && n < count; tries++) {
    const [w, h] = rng.pick(shapes), c = rng.int(3, COLS - 3 - w), r = rng.int(3, ROWS - 3 - h);
    if (!fits(site, c, r, w, h, gap)) continue;
    site.put({ c, r, w, h, variant: rng.int(0, 3), kind, ...(low && { low }) });
    n++;
  }
}

export const forest: Theme = {
  wide: true,
  build(site) {
    const { rng } = site, middle = rng.pick(CREEK.at) * COLS, phases = CREEK.bends.map(() => rng.range(0, 6.28)), fords = CREEK.fords.map(([a, b]) => rng.int(a, b));
    for (let r = 0; r < ROWS; r++) {
      const c = Math.round(middle + CREEK.bends.reduce((n, [often, far], i) => n + Math.sin(r * often + phases[i]!) * far, 0)) - 1;
      site.wet.fill(fords.some((f) => r >= f && r < f + CREEK.ford) ? FORD : WATER, r * COLS + c, r * COLS + c + CREEK.wide);
    }
    const tree = (c: number, r: number): void => site.put({ c, r, w: 1, h: 1, variant: rng.int(0, 3), kind: 'tree' });
    scatter(site, 'hut', 2, [[4, 3], [3, 3]], GAP + 1, false);
    for (let g = 0, tries = 0; g < GROUPS.most && tries < GROUPS.tries; tries++) {
      const c = rng.int(2, COLS - 4), r = rng.int(2, ROWS - 4);
      if (!fits(site, c, r, 1, 1, GAP)) continue;
      const size = rng.int(...GROUPS.trees), group: [number, number][] = [[c, r]];
      for (let k = 0; k < GROUPS.spread && group.length < size; k++) {
        const [gc, gr] = rng.pick(group), [dc, dr] = rng.pick(SIDES), nc = gc + dc, nr = gr + dr;
        if (nc < 2 || nr < 2 || nc > COLS - 3 || nr > ROWS - 3 || group.some(([oc, or]) => oc === nc && or === nr) || !fits(site, nc, nr, 1, 1, GAP)) continue;
        group.push([nc, nr]);
      }
      for (const [tc, tr] of group) tree(tc, tr);
      g++;
    }
    // A place with one way in gets a tree as well, and what is one then, too
    const open = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < COLS && r < ROWS && !site.solid[r * COLS + c];
    for (let round = 0, more = true; more && round < ROUNDS; round++) {
      more = false;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (open(c, r) && dry(site, c, r, 1, 1) && SIDES.filter(([x, y]) => open(c + x, r + y)).length < 2) { tree(c, r); more = true; }
    }
    scatter(site, 'log', 5, [[3, 1], [1, 3]], GAP, true);
    scatter(site, 'rock', 6, [[1, 1], [2, 1]], GAP, true);
    for (const [x, y] of [[0.14, 0.24], [0.5, 0.14], [0.86, 0.26], [0.16, 0.78], [0.52, 0.86], [0.85, 0.76]] as const)
      site.lamps.push({ x: x * COLS * 50 + rng.range(-70, 70), y: y * ROWS * 50 + rng.range(-50, 50) });
  },
};
