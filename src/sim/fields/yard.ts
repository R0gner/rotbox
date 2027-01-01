/** The yard: crates, wrecks, containers and bunkers, scattered, with a way around each of them */
import { COLS, ROWS, WORLD_H, WORLD_W } from '../map';
import type { Rng } from '../rng';
import { Site, type Prop, type Theme } from './types';

/** How many obstacles at most, how often it is tried, and how many tiles they are wide and high */
const MOST = 26, TRIES = 500;
const SHAPES = [[1, 1], [1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [2, 2]] as const;
/** So far they stay away from the fence */
const EDGE = 3;

export const yard: Theme = {
  // The order of what is drawn by chance is the field that everybody knows: the same seed has to stay the same yard
  build(site) {
    const { rng } = site;
    for (let tries = 0; tries < TRIES && site.props.length < MOST; tries++) {
      const [w, h] = rng.pick(SHAPES);
      const c = rng.int(EDGE, COLS - EDGE - w), r = rng.int(EDGE, ROWS - EDGE - h);
      if (site.hasRoom(c, r, w, h)) site.put({ c, r, w, h, variant: rng.int(0, 3) });
    }
    for (const [fx, fy] of [[0.17, 0.2], [0.5, 0.13], [0.83, 0.2], [0.17, 0.8], [0.5, 0.87], [0.83, 0.8]] as const)
      site.lamps.push({ x: fx * WORLD_W + rng.range(-60, 60), y: fy * WORLD_H + rng.range(-40, 40) });
  },
};

/** The yard of a save from before a field was a theme and a seed: a list. null: they do not stand as they do in any yard */
export function listed(props: readonly Prop[], rng: Rng): Site | null {
  const site = new Site(rng);
  const fits = ({ c, r, w, h }: Prop) => SHAPES.some(([x, y]) => x === w && y === h) && c >= EDGE && c <= COLS - EDGE - w && r >= EDGE && r <= ROWS - EDGE - h && site.hasRoom(c, r, w, h);
  return props.length <= MOST && props.every((p) => { const ok = fits(p); if (ok) site.put(p); return ok; }) ? site : null;
}
