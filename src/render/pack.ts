/** Where many pictures go on one texture. */
export interface Size { w: number; h: number }

/** Between two pictures, so that none shines into the next one when it is drawn smaller */
const GAP = 3, EDGE = 2;

/**
 * Rows of pictures, the tallest ones first: whatever shares a row is about equally high, so hardly anything stays empty.
 * Every picture goes into the first row with room for it. Gives the place of each one and the height that all of them take.
 */
export function pack(sizes: readonly Size[], wide: number): { at: { x: number; y: number }[]; height: number } {
  const at = sizes.map(() => ({ x: 0, y: 0 })), rows: { x: number; y: number }[] = [];
  let height = EDGE;
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b]!.h - sizes[a]!.h || sizes[b]!.w - sizes[a]!.w || a - b);
  for (const i of order) {
    const { w, h } = sizes[i]!;
    let row = rows.find((r) => r.x + w + EDGE <= wide);
    if (!row) {
      rows.push((row = { x: EDGE, y: height }));
      height += h + GAP;
    }
    at[i] = { x: row.x, y: row.y };
    row.x += w + GAP;
  }
  return { at, height };
}
