/** What every field has to be, whatever its theme is */
import { COLS, ROWS } from '../map';

/** Tiles around the middle that are free: people start there, and whoever comes along with them */
const START = { c: 3, r: 2 };
/** Places with something free on all sides, for the supply drop, the generator, eggs and poles */
const ROOM = 120;

/** cut: free tiles that nobody gets to. ends: free tiles with one way in, where somebody could hide. room: see ROOM. start: nothing stands where people start */
export interface Report { cut: number; ends: number; room: number; start: boolean }
export function inspect(solid: Uint8Array): Report {
  const open = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid[r * COLS + c];
  const ways = (c: number, r: number): number => Number(open(c + 1, r)) + Number(open(c - 1, r)) + Number(open(c, r + 1)) + Number(open(c, r - 1));
  const middle = (ROWS / 2) * COLS + COLS / 2, seen = new Uint8Array(COLS * ROWS), todo = [middle];
  seen[middle] = 1;
  let free = 0, reached = 0, ends = 0, room = 0, start = true;
  while (todo.length) {
    const i = todo.pop()!, c = i % COLS, r = (i - c) / COLS;
    reached++;
    for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) if (open(x, y) && !seen[y * COLS + x]) { seen[y * COLS + x] = 1; todo.push(y * COLS + x); }
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!open(c, r)) { start &&= c < COLS / 2 - START.c || c >= COLS / 2 + START.c || r < ROWS / 2 - START.r || r >= ROWS / 2 + START.r; continue; }
    free++;
    if (ways(c, r) < 2) ends++;
    let all = true;
    for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) all &&= open(x, y);
    if (all) room++;
  }
  return { cut: free - reached, ends, room, start };
}
export function isGood(solid: Uint8Array): boolean {
  const { cut, ends, room, start } = inspect(solid);
  return start && !cut && !ends && room >= ROOM;
}
