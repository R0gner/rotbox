import { buildField, type Field } from './fields';
import { WATER, type Lamp, type Prop, type Site } from './fields/types';
import { listed } from './fields/yard';
import { Rng } from './rng';
import { hypot } from './hypot';

export const TILE = 50;
export const COLS = 48;
export const ROWS = 32;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;
/** What stands on a tile. One sees, shoots and throws over what is low. */
export const TALL = 1, LOW = 2;
/** How many tiles of detour zombies prefer over breaking through a built wall */
export const BREACH = 8;

/** Steps between two places that are looked at one by one. No way on the field is that long */
const MOST_STEPS = 1000;

/** Two bits for each one in one number */
export const MOST_TIPS = 16;
/** What stands on the field (see fields/), path finding (flow field) and line of sight. */
export class GameMap {
  /** 0: free, TALL or LOW. Nobody walks through either of them. */
  readonly solid = new Uint8Array(COLS * ROWS);
  /** Tiles with a built wall on them, filled from the units every tick */
  readonly blocked = new Uint8Array(COLS * ROWS);
  private walls = 0;
  /** Something low stands here, so that somebody can be in sight without a straight way to them */
  low = false;
  readonly props: Prop[] = [];
  readonly lamps: Lamp[] = [];
  /** Where some of a wave come out of the ground, if the theme has such places */
  readonly exits: Lamp[] = [];
  /** The upper row of every track, see fields/trains.ts */
  readonly tracks: number[] = [];
  /** Water on the ground, see Site.wet. Nobody asks for it where there is none. */
  readonly wet = new Uint8Array(COLS * ROWS);
  private creek = false;
  /** What can fall over, and which of it has: two bits for each one, 0 stands, 1 lies to the left or up, 2 to the right or down */
  readonly tips: Prop[] = [];
  tipped = 0;
  /** null: a list out of an old save */
  field: Field | null = null;
  /** Where the row of chance of the field has ended */
  restState = 0;
  /** Counts the fields there have been, for whoever paints them */
  laid = 0;
  /** Distance of every tile to the closest player, -1 = unreachable */
  readonly dist = new Int16Array(COLS * ROWS);
  private queue = new Int32Array(COLS * ROWS);
  /** The tiles that dist was worked out for, empty if there were walls */
  private flowFor = '';
  /** Result of the last collide/steer call, avoids allocating an object per zombie */
  ox = 0;
  oy = 0;

  constructor(field: Field) {
    this.lay(field);
  }

  /** Another field. Whatever stood on the old one is somewhere else now, see moveOn() */
  lay(field: Field): void {
    const site = buildField(field);
    this.take(site);
    this.field = { ...field };
    this.restState = site.rng.state;
  }
  private take({ solid, wet, tracks, props, lamps, exits }: Site): void {
    this.solid.set(solid);
    this.wet.set(wet);
    this.tracks.splice(0, Infinity, ...tracks);
    this.creek = wet.includes(WATER);
    this.props.splice(0, Infinity, ...props);
    this.lamps.splice(0, Infinity, ...lamps);
    this.exits.splice(0, Infinity, ...exits);
    this.tips.splice(0, Infinity, ...props.filter((p) => p.tips));
    this.tipped = 0;
    this.low = solid.includes(LOW);
    this.setBlocked([]);
    this.flowFor = '';
    this.laid++;
  }

  side(n: number): number { return (this.tipped >>> (n * 2)) & 3; }
  tip(n: number, side: number): void { this.setTipped((this.tipped | (side << (n * 2))) >>> 0); }
  /** All of them at once. False if that cannot be: nothing changes then. */
  setTipped(tipped: number): boolean {
    if (tipped === this.tipped) return true;
    const side = (n: number): number => (tipped >>> (n * 2)) & 3, { tips } = this;
    for (let n = 0; n < MOST_TIPS; n++) if (side(n) === 3 || (side(n) && n >= tips.length)) return false;
    this.tipped = tipped;
    for (const [n, { c, r, w, h }] of tips.entries()) for (let y = r; y < r + h; y++) this.solid.fill(side(n) ? LOW : TALL, y * COLS + c, y * COLS + c + w);
    this.low = this.solid.includes(LOW);
    return true;
  }

  /** The obstacles of an old save, which does not know its seed. False if they do not stand as they do in any yard: then nothing changes. */
  rebuild(props: readonly Prop[], lamps: readonly Lamp[]): boolean {
    const site = listed(props, new Rng(0));
    if (!site) return false;
    site.lamps.push(...lamps);
    this.take(site);
    this.field = null;
    return true;
  }
  /** Old saves know the seed of their run, and mostly that is the one of their field */
  recognise(field: Field): boolean {
    if (this.field) return true;
    const { props } = buildField(field), same = props.length === this.props.length && props.every((p, i) => { const o = this.props[i]!; return p.c === o.c && p.r === o.r && p.w === o.w && p.h === o.h && p.variant === o.variant; });
    if (same) this.field = { ...field };
    return same;
  }

  /** Nobody can stand here */
  isSolid(x: number, y: number): boolean {
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    return this.solid[r * COLS + c] !== 0;
  }
  /** From this tile on in one direction: how much more of the same obstacle there is, in px. Infinity if the field ends behind it */
  private further(c: number, r: number, dc: number, dr: number, climbs: boolean): number {
    for (let n = 0; ; n++) {
      c += dc; r += dr;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return Infinity;
      const what = this.solid[r * COLS + c];
      if (!what || (climbs && what === LOW)) return n * TILE;
    }
  }
  /** Whoever walks here is in the water */
  wades(x: number, y: number): boolean { return this.creek && this.wet[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)] === WATER; }
  /** Nothing flies through here: bullets, grenades and looks go over what is low */
  stops(x: number, y: number): boolean {
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    return this.solid[r * COLS + c] === TALL;
  }

  setBlocked(spots: readonly { x: number; y: number }[]): void {
    if (this.walls) this.blocked.fill(0);
    this.walls = spots.length;
    for (const s of spots) this.blocked[Math.floor(s.y / TILE) * COLS + Math.floor(s.x / TILE)] = 1;
  }

  isBlocked(x: number, y: number): boolean {
    return this.walls > 0 && this.blocked[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)] === 1;
  }

  /** Pushes a circle out of walls and obstacles, result in ox/oy. climbs: what is low is not in the way, as for the dog and the raised dead */
  collide(x: number, y: number, rad: number, climbs = false): void {
    x = Math.min(WORLD_W - rad, Math.max(rad, x));
    y = Math.min(WORLD_H - rad, Math.max(rad, y));
    const c0 = Math.max(0, Math.floor((x - rad) / TILE)), c1 = Math.min(COLS - 1, Math.floor((x + rad) / TILE));
    const r0 = Math.max(0, Math.floor((y - rad) / TILE)), r1 = Math.min(ROWS - 1, Math.floor((y + rad) / TILE));
    const { solid } = this;
    // Mostly there is nothing around: whoever is no wider than a tile touches four of them at most
    if (r1 - r0 < 2 && c1 - c0 < 2 && !(solid[r0 * COLS + c0]! | solid[r0 * COLS + c1]! | solid[r1 * COLS + c0]! | solid[r1 * COLS + c1]!)) { this.ox = x; this.oy = y; return; }
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const what = solid[r * COLS + c];
        if (!what || (climbs && what === LOW)) continue;
        const left = c * TILE, top = r * TILE;
        const nx = Math.min(left + TILE, Math.max(left, x)), ny = Math.min(top + TILE, Math.max(top, y));
        const dx = x - nx, dy = y - ny, d2 = dx * dx + dy * dy;
        if (d2 >= rad * rad) continue;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          x = nx + (dx / d) * rad;
          y = ny + (dy / d) * rad;
        } else {
          // Center is inside the obstacle: take the shortest way out of all of it, and not only out of this tile
          const on = (dc: number, dr: number): number => this.further(c, r, dc, dr, climbs);
          const l = x - left + on(-1, 0), ri = left + TILE - x + on(1, 0), t = y - top + on(0, -1), b = top + TILE - y + on(0, 1), m = Math.min(l, ri, t, b);
          switch (m) {
            case Infinity: break;
            case l: x -= l + rad; break;
            case ri: x += ri + rad; break;
            case t: y -= t + rad; break;
            default: y += b + rad;
          }
        }
      }
    this.ox = x;
    this.oy = y;
  }

  /** A wall that somebody built stands between these two places */
  walled(x0: number, y0: number, x1: number, y1: number): boolean {
    if (!this.walls) return false;
    const n = Math.min(MOST_STEPS, Math.ceil(hypot(x1 - x0, y1 - y0) / 6));
    for (let i = 0; i <= n; i++) if (this.isBlocked(x0 + ((x1 - x0) * i) / n || x0, y0 + ((y1 - y0) * i) / n || y0)) return true;
    return false;
  }

  /** One sees and shoots from here to there. Whoever wants to walk asks way(). */
  lineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    const d = hypot(x1 - x0, y1 - y0), n = Math.min(MOST_STEPS, Math.ceil(d / 18));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (this.stops(x, y) || this.isBlocked(x, y)) return false;
    }
    return true;
  }
  /** One can walk straight from here to there */
  way(x0: number, y0: number, x1: number, y1: number): boolean {
    if (!this.lineOfSight(x0, y0, x1, y1)) return false;
    if (!this.low) return true;
    const n = Math.min(MOST_STEPS, Math.ceil(hypot(x1 - x0, y1 - y0) / 18));
    for (let i = 1; i < n; i++) if (this.isSolid(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return false;
    return true;
  }

  /** dist: where the result goes, for those who look for a way of their own */
  updateFlow(targets: readonly { x: number; y: number }[], dist = this.dist): void {
    const { queue, solid } = this;
    if (dist === this.dist) {
      // Mostly everybody is still on the same tile
      const tiles = this.walls ? '' : targets.map((t) => Math.floor(t.y / TILE) * COLS + Math.floor(t.x / TILE)).join();
      if (tiles && tiles === this.flowFor) return;
      this.flowFor = tiles;
    }
    dist.fill(-1);
    let head = 0, tail = 0;
    for (const t of targets) {
      const i = Math.floor(t.y / TILE) * COLS + Math.floor(t.x / TILE);
      if (dist[i] === -1) { dist[i] = 0; queue[tail++] = i; }
    }
    if (this.walls) { this.flowThroughWalls(tail, dist); return; }
    while (head < tail) {
      const i = queue[head++]!, c = i % COLS, d = dist[i]! + 1;
      if (c > 0 && dist[i - 1] === -1 && !solid[i - 1]) { dist[i - 1] = d; queue[tail++] = i - 1; }
      if (c < COLS - 1 && dist[i + 1] === -1 && !solid[i + 1]) { dist[i + 1] = d; queue[tail++] = i + 1; }
      if (i >= COLS && dist[i - COLS] === -1 && !solid[i - COLS]) { dist[i - COLS] = d; queue[tail++] = i - COLS; }
      if (i < COLS * (ROWS - 1) && dist[i + COLS] === -1 && !solid[i + COLS]) { dist[i + COLS] = d; queue[tail++] = i + COLS; }
    }
  }

  /** The same where walls can be broken through: entering one costs as much as a detour of BREACH tiles */
  private flowThroughWalls(targets: number, dist: Int16Array): void {
    const { queue, solid, blocked } = this;
    // One list per distance still to be worked on, used round robin: no step is longer than BREACH + 1
    const lists: number[][] = Array.from({ length: BREACH + 2 }, () => []);
    for (let k = 0; k < targets; k++) lists[0]!.push(queue[k]!);
    let open = targets;
    const visit = (i: number, from: number) => {
      if (solid[i]) return;
      const d = from + 1 + (blocked[i] ? BREACH : 0);
      if (dist[i] !== -1 && dist[i]! <= d) return;
      dist[i] = d;
      lists[d % lists.length]!.push(i);
      open++;
    };
    for (let d = 0; open > 0; d++) {
      const list = lists[d % lists.length]!;
      for (const i of list) {
        open--;
        // Found a shorter way meanwhile
        if (dist[i] !== d) continue;
        const c = i % COLS;
        if (c > 0) visit(i - 1, d);
        if (c < COLS - 1) visit(i + 1, d);
        if (i >= COLS) visit(i - COLS, d);
        if (i < COLS * (ROWS - 1)) visit(i + COLS, d);
      }
      list.length = 0;
    }
  }

  /** Next waypoint towards a player, result in ox/oy. */
  steer(x: number, y: number, dist = this.dist): void {
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(x / TILE))), r = Math.min(ROWS - 1, Math.max(0, Math.floor(y / TILE)));
    let best = dist[r * COLS + c]!, bc = c, br = r;
    if (best < 0) best = 32767;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const nc = c + dc, nr = r + dr;
        if ((!dc && !dr) || nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const d = dist[nr * COLS + nc]!;
        if (d < 0 || d >= best) continue;
        if (dc && dr && (this.solid[r * COLS + nc] || this.solid[nr * COLS + c] || this.blocked[r * COLS + nc] || this.blocked[nr * COLS + c])) continue;
        best = d; bc = nc; br = nr;
      }
    this.ox = (bc + 0.5) * TILE;
    this.oy = (br + 0.5) * TILE;
  }
}

/** Where a piece of wall goes: the first tile in the facing direction, corners included, that the builder does not stand on */
export function wallSpot(x: number, y: number, face: number, body: number): { x: number; y: number } {
  const spot = { x, y };
  // Two tiles away nobody stands on it any more
  for (let d = TILE / 2; d <= TILE * 3; d += 2) {
    spot.x = (Math.floor((x + Math.cos(face) * d) / TILE) + 0.5) * TILE;
    spot.y = (Math.floor((y + Math.sin(face) * d) / TILE) + 0.5) * TILE;
    if (hypot(Math.max(0, Math.abs(spot.x - x) - TILE / 2), Math.max(0, Math.abs(spot.y - y) - TILE / 2)) >= body) break;
  }
  return spot;
}
