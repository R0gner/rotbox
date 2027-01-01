/**
 * Drafts for issue #209: a field is a theme and a seed, and this is what stands on it. Nothing of it is in the game yet.
 * Every theme has a generator, and whatever it makes has to pass check() before anybody sees it.
 */
import { COLS, ROWS } from '../../src/sim/map';
import { Rng } from '../../src/sim/rng';

export const THEMES = ['graveyard', 'supermarket', 'underground', 'forest'] as const;
export type Theme = (typeof THEMES)[number];
/** What one can walk on, and what it is */
export const PLAIN = 0, PATH = 1, WATER = 2, FORD = 3, TRACK = 4, STORE = 5;
export interface Thing { kind: string; c: number; r: number; w: number; h: number; v: number; low: boolean }
export interface Plan { theme: Theme; seed: number; things: Thing[]; solid: Uint8Array; flat: Uint8Array; tries: number }

/** So often a generator may begin again */
const TRIES = 60;
const at = (c: number, r: number): number => r * COLS + c;

class Site {
  readonly things: Thing[] = [];
  readonly solid = new Uint8Array(COLS * ROWS);
  readonly flat = new Uint8Array(COLS * ROWS);
  constructor(readonly rng: Rng) {}

  free(c: number, r: number, w: number, h: number, gap: number): boolean {
    if (c < 0 || r < 0 || c + w > COLS || r + h > ROWS) return false;
    // The middle stays clear, people start there
    if (Math.abs(c + w / 2 - COLS / 2) < 4 + w / 2 && Math.abs(r + h / 2 - ROWS / 2) < 3 + h / 2) return false;
    for (let y = Math.max(0, r - gap); y < Math.min(ROWS, r + h + gap); y++) for (let x = Math.max(0, c - gap); x < Math.min(COLS, c + w + gap); x++) if (this.solid[at(x, y)]) return false;
    return true;
  }
  /** low: one can shoot over it */
  put(kind: string, c: number, r: number, w: number, h: number, low = false, gap = 0): boolean {
    if (!this.free(c, r, w, h, gap)) return false;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) this.solid[at(x, y)] = low ? 2 : 1;
    this.things.push({ kind, c, r, w, h, v: this.rng.int(0, 1000), low });
    return true;
  }
  /** Somewhere, with room around it, and not on water or tracks */
  scatter(kind: string, count: number, shapes: readonly (readonly [number, number])[], low: boolean, gap = 2, ok: (c: number, r: number) => boolean = () => true): void {
    for (let tries = 0, n = 0; tries < 200 && n < count; tries++) {
      const [w, h] = this.rng.pick(shapes), c = this.rng.int(3, COLS - 3 - w), r = this.rng.int(3, ROWS - 3 - h);
      if (ok(c, r) && this.dry(c, r, w, h) && this.put(kind, c, r, w, h, low, gap)) n++;
    }
  }
  dry(c: number, r: number, w: number, h: number): boolean {
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (this.flat[at(x, y)]! >= WATER) return false;
    return true;
  }
  area(what: number, c: number, r: number, w: number, h: number): void {
    for (let y = Math.max(0, r); y < Math.min(ROWS, r + h); y++) for (let x = Math.max(0, c); x < Math.min(COLS, c + w); x++) this.flat[at(x, y)] = what;
  }
}

/** Four quarters with rows of graves, two avenues between them */
function graveyard(s: Site): void {
  const { rng } = s;
  s.area(PATH, 22, 0, 4, ROWS); s.area(PATH, 0, 14, COLS, 4);
  const quarters = [[3, 3], [27, 3], [3, 19], [27, 19]] as const, crypts = new Set([rng.int(0, 1), rng.int(2, 3)]);
  quarters.forEach(([c0, r0], q) => {
    if (crypts.has(q)) s.put('crypt', c0 + rng.int(3, 11), r0 + rng.int(1, 4), 4, 3, false, 1);
    for (let n = 0, tries = 0; n < 2 && tries < 20; tries++) if (s.put('deadtree', c0 + rng.int(0, 17), r0 + rng.pick([2, 6]), 1, 1, false, 1)) n++;
    const lane = rng.int(5, 11);
    for (let r = r0; r < r0 + 10; r += 4) for (let c = c0; c < c0 + 18; c += 2) {
      // A way across the rows
      if (c >= c0 + lane && c < c0 + lane + 3) continue;
      if (rng.next() < 0.14) continue;
      if (rng.next() < 0.1 && c < c0 + 14 && s.put('fence', c, r, 3, 1, true, 1)) { c += 2; continue; }
      if (!s.free(c, r, 1, 1, 1)) continue;
      const open = rng.next() < 0.26 && s.free(c, r + 1, 1, 1, 0);
      s.put('stone', c, r, 1, 1, true);
      if (open) s.put('grave', c, r + 1, 1, 1, true);
    }
  });
}

/** Tills at one side, a store room at the other, aisles along or across */
function supermarket(s: Site): void {
  const { rng } = s, left = rng.next() < 0.5, along = rng.next() < 0.5;
  const x = (c: number, w = 1): number => (left ? c : COLS - c - w);
  // Tills, and the doors behind them
  for (const r of [3, 7, 11, 18, 22, 26]) s.put('till', x(4, 3), r, 3, 1, true);
  // A wall with three ways through, and what stands behind it
  s.area(STORE, x(38, 10), 0, 10, ROWS);
  for (const [r, h] of [[0, 5], [9, 5], [18, 5], [27, 5]] as const) s.put('wall', x(38), r, 1, h);
  for (let n = 0, tries = 0; n < 6 && tries < 80; tries++) { const [w, h] = rng.pick([[2, 2], [2, 1], [1, 2]] as const); if (s.put('pallet', x(rng.int(41, 46 - w), w), rng.int(2, ROWS - 2 - h), w, h, false, 2)) n++; }
  const pieces: [number, number, number, number][] = [];
  if (along) for (const r of [3, 7, 11, 20, 24, 28]) { const cut = rng.int(20, 24); pieces.push([x(11, cut - 11), r, cut - 11, 1], [x(cut + 3, 35 - cut - 3), r, 35 - cut - 3, 1]); }
  else for (const c of [11, 15, 19, 23, 27, 31]) for (const r of [3, 19]) pieces.push([x(c), r, 1, 10]);
  const fallen = rng.int(0, pieces.length - 1);
  pieces.forEach(([c, r, w, h], i) => {
    if (i === fallen) { if (w > h) s.put('fallen', c, r, w, 2, true); else s.put('fallen', c, r, 2, h, true); return; }
    if (rng.next() < 0.22) { s.put('freezer', c, r, w, h, true); return; }
    s.put('shelf', c, r, w, h);
  });
  for (const c of [12, 16, 31, 35]) if (rng.next() < 0.8) s.put(rng.pick(['fruit', 'tins']), x(c, 2), rng.pick([14, 15, 16]), 2, 1, true, 2);
}

/** Two tracks across the field, with a barrier at each side that is open only here and there */
function underground(s: Site): void {
  const { rng } = s, up = rng.int(7, 8), down = rng.int(21, 22);
  for (const r of [up, down]) {
    s.area(TRACK, 0, r, COLS, 3);
    const ways = [rng.int(5, 9), rng.int(18, 26), rng.int(35, 39)];
    for (const c of ways) s.area(FORD, c, r, 4, 3);
    for (const side of [r - 1, r + 3]) for (let c = 2; c < COLS - 2; c++) {
      if (ways.some((w) => c >= w && c < w + 4)) continue;
      let w = 1;
      while (w < 6 && c + w < COLS - 2 && !ways.some((o) => c + w >= o && c + w < o + 4)) w++;
      s.put('barrier', c, side, w, 1, true);
      c += w - 1;
    }
  }
  s.put('stairs', 4, 14, 5, 3, false, 1); s.put('stairs', COLS - 9, 14, 5, 3, false, 1);
  for (const r of [1, ROWS - 4]) s.put('stairs', rng.int(10, COLS - 16), r, 5, 3, false, 1);
  s.put('kiosk', rng.pick([13, 32]), up + 5, 3, 2, false, 1); s.put('kiosk', rng.pick([4, 41]), rng.pick([1, ROWS - 3]), 3, 2, false, 1);
  for (let c = 4 + rng.int(0, 2); c < COLS - 3; c += 6) for (const r of [2, up + 6, down - 4, ROWS - 3]) s.put('pillar', c, r, 1, 1, false, 2);
  for (let n = 0, tries = 0; n < 7 && tries < 90; tries++) { const c = rng.int(3, COLS - 6), r = rng.pick([1, 2, 3, up + 7, ROWS - 4, ROWS - 3]); if (s.dry(c, r, 2, 1) && s.put(rng.next() < 0.7 ? 'bench' : 'machine', c, r, 2, 1, true, 2)) n++; }
}

/** A creek from edge to edge with two fords and a bridge, groups of trees, a hut or two */
function forest(s: Site): void {
  const { rng } = s, x0 = rng.pick([0.27, 0.73]) * COLS, a = rng.range(0, 6.28), b = rng.range(0, 6.28);
  const creek = (r: number): number => Math.round(x0 + Math.sin(r * 0.2 + a) * 3.2 + Math.sin(r * 0.43 + b) * 1.3);
  const fords = [rng.int(3, 6), rng.int(13, 16), rng.int(23, 26)];
  for (let r = 0; r < ROWS; r++) s.area(fords.some((f) => r >= f && r < f + 3) ? FORD : WATER, creek(r) - 1, r, 4, 1);
  s.scatter('hut', 2, [[4, 3], [3, 3]], false, 3);
  const bank = (c: number, r: number): boolean => Math.abs(c + 1 - creek(r)) > 5;
  // Groups: every tree next to another one, and room for the largest between two groups
  for (let g = 0, tries = 0; g < 30 && tries < 700; tries++) {
    const c = rng.int(2, COLS - 4), r = rng.int(2, ROWS - 4);
    if (!s.dry(c, r, 1, 1) || !s.free(c, r, 1, 1, 2)) continue;
    const size = rng.int(3, 8), group: [number, number][] = [[c, r]];
    for (let k = 0; k < 30 && group.length < size; k++) {
      const [gc, gr] = rng.pick(group), [dc, dr] = rng.pick([[1, 0], [0, 1], [-1, 0], [0, -1]] as const), nc = gc + dc, nr = gr + dr;
      if (nc < 2 || nr < 2 || nc > COLS - 3 || nr > ROWS - 3 || group.some(([oc, or]) => oc === nc && or === nr) || !s.dry(nc, nr, 1, 1) || !s.free(nc, nr, 1, 1, 2)) continue;
      group.push([nc, nr]);
    }
    for (const [tc, tr] of group) s.put('tree', tc, tr, 1, 1);
    g++;
  }
  // A corner with one way in gets a tree as well, and what is a corner then, too
  const open = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < COLS && r < ROWS && !s.solid[at(c, r)];
  for (let round = 0, more = true; more && round < 20; round++) {
    more = false;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (open(c, r) && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => open(c + x!, r + y!)).length < 2) more = s.put('tree', c, r, 1, 1) || more;
  }
  s.scatter('log', 5, [[3, 1], [1, 3]], true, 2, bank);
  s.scatter('rock', 6, [[1, 1], [2, 1]], true, 2, bank);
}

const MAKE: Record<Theme, (s: Site) => void> = { graveyard, supermarket, underground, forest };

export interface Report { ok: boolean; cut: number; ends: number; narrow: number; free: number; room: number }
/** cut: free tiles nobody gets to. ends: tiles with only one way in. narrow: tiles where the largest boss does not fit on its way through the whole field. room: places with something free on all sides, for crates and the generator */
export function check(solid: Uint8Array): Report {
  const open = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < COLS && r < ROWS && !solid[at(c, r)];
  const flood = (start: number, ok: (c: number, r: number) => boolean): Set<number> => {
    const seen = new Set([start]), todo = [start];
    while (todo.length) {
      const i = todo.pop()!, c = i % COLS, r = (i / COLS) | 0;
      for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) if (ok(x, y) && !seen.has(at(x, y))) { seen.add(at(x, y)); todo.push(at(x, y)); }
    }
    return seen;
  };
  // Two tiles are 100 units, the largest boss needs 92
  const wide = (c: number, r: number): boolean => open(c, r) && open(c + 1, r) && open(c, r + 1) && open(c + 1, r + 1);
  const middle = at(COLS / 2, ROWS / 2), all = flood(middle, open), boss = new Set<number>();
  for (const i of flood(middle, wide)) for (const d of [0, 1, COLS, COLS + 1]) boss.add(i + d);
  let free = 0, ends = 0, narrow = 0, room = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!open(c, r)) continue;
    free++;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => open(c + x!, r + y!)).length < 2) ends++;
    if (!boss.has(at(c, r))) narrow++;
    if ([-1, 0, 1].every((y) => [-1, 0, 1].every((x) => open(c + x, r + y)))) room++;
  }
  const cut = free - all.size;
  return { ok: !cut && !ends && narrow < free * 0.12 && room > 120, cut, ends, narrow, free, room };
}

export function planField(theme: Theme, seed: number): Plan {
  for (let tries = 1; tries <= TRIES; tries++) {
    const s = new Site(new Rng(seed * 1009 + tries * 7919 + THEMES.indexOf(theme)));
    MAKE[theme](s);
    if (check(s.solid).ok) return { theme, seed, things: s.things, solid: s.solid, flat: s.flat, tries };
  }
  throw new Error(`${theme} ${seed}: no field in ${TRIES} tries`);
}
