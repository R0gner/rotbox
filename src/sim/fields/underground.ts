/**
 * The underground: three platforms with pillars, stairs and kiosks, and two tracks between them behind low barriers, which are open at three
 * crossings each. One shoots over the barriers, but only gets to the other side where the trains pass (trains.ts).
 */
import { COLS, ROWS } from '../map';
import { DECK, RAIL, TRACK_ROWS, type Theme } from './types';

/** Tiles between two things, and how wide a crossing is */
const GAP = 2, CROSSING = 4;
const TRACKS = [[7, 8], [21, 22]] as const, WAYS = [[5, 9], [18, 26], [35, 39]] as const;
/** Free at both ends of a track, and the longest piece of a barrier */
const ENDS = 2, PIECE = 6;
const FEW = { most: 7, tries: 90 } as const;

export const underground: Theme = {
  wide: true,
  build(site) {
    const { rng } = site, [up, down] = TRACKS.map(([a, b]) => rng.int(a, b)) as [number, number], look = (): number => rng.int(0, 3);
    const block = (kind: string, c: number, r: number, w: number, h: number, low = false): boolean => {
      if (!site.hasRoom(c, r, w, h, GAP) || [up, down].some((t) => r < t + TRACK_ROWS && r + h > t)) return false;
      site.put({ c, r, w, h, variant: look(), kind, ...(low && { low }) });
      return true;
    };
    for (const top of [up, down]) {
      site.tracks.push(top);
      const ways = WAYS.map(([a, b]) => rng.int(a, b)), crossed = (c: number): boolean => ways.some((w) => c >= w && c < w + CROSSING);
      for (let r = top; r < top + TRACK_ROWS; r++) for (let c = 0; c < COLS; c++) site.wet[r * COLS + c] = crossed(c) ? DECK : RAIL;
      for (const r of [top - 1, top + TRACK_ROWS]) for (let c = ENDS; c < COLS - ENDS;) {
        let w = 0;
        while (w < PIECE && c + w < COLS - ENDS && !crossed(c + w)) w++;
        if (w) site.put({ c, r, w, h: 1, variant: look(), kind: 'barrier', low: true });
        c += w || 1;
      }
    }
    for (const c of [4, COLS - 9]) block('stairs', c, 14, 5, 3);
    for (const r of [0, ROWS - 3]) block('stairs', rng.int(10, COLS - 16), r, 5, 3);
    block('kiosk', rng.pick([13, 32]), up + 6, 3, 2); block('kiosk', rng.pick([4, 41]), rng.pick([0, ROWS - 2]), 3, 2);
    for (let c = 4 + rng.int(0, 2); c < COLS - 3; c += 6) for (const r of [2, up + 6, down - 4, ROWS - 3]) block('pillar', c, r, 1, 1);
    for (let n = 0, tries = 0; n < FEW.most && tries < FEW.tries; tries++) if (block(rng.next() < 0.7 ? 'bench' : 'machine', rng.int(3, COLS - 6), rng.pick([2, 3, up + 7, ROWS - 4, ROWS - 3]), 2, 1, true)) n++;
    for (const [x, y] of [[0.14, 0.12], [0.5, 0.13], [0.86, 0.12], [0.2, 0.5], [0.8, 0.5], [0.14, 0.87], [0.5, 0.88], [0.86, 0.87]] as const)
      site.lamps.push({ x: x * COLS * 50 + rng.range(-50, 50), y: y * ROWS * 50 + rng.range(-20, 20) });
  },
};
