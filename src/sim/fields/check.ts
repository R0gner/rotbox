/** What every field has to be, whatever its theme is */
import { COLS, ROWS } from '../map';

/** Tiles around the middle that are free: people start there, and whoever comes along with them */
const START = { c: 3, r: 2 };
/** Places with something free on all sides, for the supply drop, the generator, eggs and poles */
const ROOM = 120;

/** cut: free tiles that nobody gets to. ends: free tiles with one way in, where somebody could hide. room: see ROOM. start: nothing stands where people start */
export interface Report { cut: number; ends: number; room: number; start: boolean }
export function inspect(solid: Uint8Array): Report {
  // A border of solid tiles around it, so that nobody has to ask where the field ends
  const W = COLS + 2, all = new Uint8Array(W * (ROWS + 2)).fill(1), at = (c: number, r: number): number => (r + 1) * W + c + 1;
  solid.forEach((v, i) => { if (!v) all[at(i % COLS, Math.floor(i / COLS))] = 0; });
  const middle = at(COLS / 2, ROWS / 2), seen = Uint8Array.from(all), todo = [middle];
  seen[middle] = 1;
  let free = 0, reached = 0, ends = 0, room = 0, start = true;
  const visit = (i: number): void => { if (!seen[i]) { seen[i] = 1; todo.push(i); } };
  while (todo.length) {
    const i = todo.pop()!;
    reached++;
    visit(i + 1); visit(i - 1); visit(i + W); visit(i - W);
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = at(c, r);
    if (all[i]) { start &&= c < COLS / 2 - START.c || c >= COLS / 2 + START.c || r < ROWS / 2 - START.r || r >= ROWS / 2 + START.r; continue; }
    free++;
    const sides = all[i + 1]! + all[i - 1]! + all[i + W]! + all[i - W]!;
    if (sides > 2) ends++;
    if (!sides && !all[i + W + 1] && !all[i + W - 1] && !all[i - W + 1] && !all[i - W - 1]) room++;
  }
  return { cut: free - reached, ends, room, start };
}
/** Free tiles that somebody two tiles wide does not get to, starting from the middle */
export function narrow(solid: Uint8Array): number {
  const fits = (i: number): boolean => i % COLS < COLS - 1 && i < COLS * (ROWS - 1) && !solid[i] && !solid[i + 1] && !solid[i + COLS] && !solid[i + COLS + 1];
  const middle = (ROWS / 2) * COLS + COLS / 2, seen = new Uint8Array(COLS * ROWS), under = new Uint8Array(COLS * ROWS), todo = [middle];
  seen[middle] = 1;
  while (todo.length) {
    const i = todo.pop()!;
    if (!fits(i)) continue;
    under[i] = under[i + 1] = under[i + COLS] = under[i + COLS + 1] = 1;
    for (const o of [i % COLS ? i - 1 : -1, i + 1, i - COLS, i + COLS]) if (o >= 0 && !seen[o]) { seen[o] = 1; todo.push(o); }
  }
  return solid.reduce((n, v, i) => n + (v || under[i] ? 0 : 1), 0);
}
/** wide: see Theme */
export function isGood(solid: Uint8Array, wide = false): boolean {
  const { cut, ends, room, start } = inspect(solid);
  return start && !cut && !ends && room >= ROOM && !(wide && narrow(solid));
}
