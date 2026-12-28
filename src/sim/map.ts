import { Rng } from './rng';

export const TILE = 50;
export const COLS = 48;
export const ROWS = 32;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;
/** How many tiles of detour zombies prefer over breaking through a built wall */
export const BREACH = 8;

/** The obstacles of a field: how many at most, and how many tiles they are wide and high */
const MOST_PROPS = 26;
const SHAPES = [[1, 1], [1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [2, 2]] as const;
/** Steps between two places that are looked at one by one. No way on the field is that long */
const MOST_STEPS = 1000;

export interface Prop {
  c: number;
  r: number;
  w: number;
  h: number;
  variant: number;
}

/** Arena with random obstacles, path finding (flow field) and line of sight. */
export class GameMap {
  readonly solid = new Uint8Array(COLS * ROWS);
  /** Tiles with a built wall on them, filled from the units every tick */
  readonly blocked = new Uint8Array(COLS * ROWS);
  private walls = 0;
  readonly props: Prop[] = [];
  readonly lamps: { x: number; y: number }[] = [];
  /** Distance of every tile to the closest player, -1 = unreachable */
  readonly dist = new Int16Array(COLS * ROWS);
  private queue = new Int32Array(COLS * ROWS);
  /** The tiles that dist was worked out for, empty if there were walls */
  private flowFor = '';
  /** Result of the last collide/steer call, avoids allocating an object per zombie */
  ox = 0;
  oy = 0;

  constructor(rng: Rng) {
    for (let tries = 0; tries < 500 && this.props.length < MOST_PROPS; tries++) {
      const [w, h] = rng.pick(SHAPES);
      const c = rng.int(3, COLS - 3 - w), r = rng.int(3, ROWS - 3 - h);
      if (this.hasRoom(c, r, w, h)) this.put({ c, r, w, h, variant: rng.int(0, 3) });
    }
    for (const [fx, fy] of [[0.17, 0.2], [0.5, 0.13], [0.83, 0.2], [0.17, 0.8], [0.5, 0.87], [0.83, 0.8]] as const)
      this.lamps.push({ x: fx * WORLD_W + rng.range(-60, 60), y: fy * WORLD_H + rng.range(-40, 40) });
  }

  private hasRoom(c: number, r: number, w: number, h: number): boolean {
    // The middle stays clear, players start there.
    if (Math.abs(c + w / 2 - COLS / 2) < 5 && Math.abs(r + h / 2 - ROWS / 2) < 4) return false;
    // Always keep one free tile between obstacles, so every spot stays reachable.
    for (let y = r - 1; y <= r + h; y++) for (let x = c - 1; x <= c + w; x++) if (this.solid[y * COLS + x]) return false;
    return true;
  }
  private put(prop: Prop): void {
    const { c, r, w, h } = prop;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) this.solid[y * COLS + x] = 1;
    this.props.push(prop);
  }

  /** The obstacles of another field instead of its own. False if they do not stand as they do on every field: then it has only some of them. */
  rebuild(props: readonly Prop[]): boolean {
    this.solid.fill(0);
    this.props.length = 0;
    return props.length <= MOST_PROPS && props.every((p) => {
      const { c, r, w, h } = p, ok = SHAPES.some(([x, y]) => x === w && y === h) && c >= 3 && c <= COLS - 3 - w && r >= 3 && r <= ROWS - 3 - h && this.hasRoom(c, r, w, h);
      if (ok) this.put(p);
      return ok;
    });
  }

  isSolid(x: number, y: number): boolean {
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    return this.solid[r * COLS + c] === 1;
  }

  setBlocked(spots: readonly { x: number; y: number }[]): void {
    if (this.walls) this.blocked.fill(0);
    this.walls = spots.length;
    for (const s of spots) this.blocked[Math.floor(s.y / TILE) * COLS + Math.floor(s.x / TILE)] = 1;
  }

  isBlocked(x: number, y: number): boolean {
    return this.walls > 0 && this.blocked[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)] === 1;
  }

  /** Pushes a circle out of walls and obstacles, result in ox/oy. */
  collide(x: number, y: number, rad: number): void {
    x = Math.min(WORLD_W - rad, Math.max(rad, x));
    y = Math.min(WORLD_H - rad, Math.max(rad, y));
    const c0 = Math.max(0, Math.floor((x - rad) / TILE)), c1 = Math.min(COLS - 1, Math.floor((x + rad) / TILE));
    const r0 = Math.max(0, Math.floor((y - rad) / TILE)), r1 = Math.min(ROWS - 1, Math.floor((y + rad) / TILE));
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        if (!this.solid[r * COLS + c]) continue;
        const left = c * TILE, top = r * TILE;
        const nx = Math.min(left + TILE, Math.max(left, x)), ny = Math.min(top + TILE, Math.max(top, y));
        const dx = x - nx, dy = y - ny, d2 = dx * dx + dy * dy;
        if (d2 >= rad * rad) continue;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          x = nx + (dx / d) * rad;
          y = ny + (dy / d) * rad;
        } else {
          // Center is inside the obstacle: take the shortest way out
          const l = x - left, ri = left + TILE - x, t = y - top, b = top + TILE - y, m = Math.min(l, ri, t, b);
          switch (m) {
            case l: x = left - rad; break;
            case ri: x = left + TILE + rad; break;
            case t: y = top - rad; break;
            default: y = top + TILE + rad;
          }
        }
      }
    this.ox = x;
    this.oy = y;
  }

  /** A wall that somebody built stands between these two places */
  walled(x0: number, y0: number, x1: number, y1: number): boolean {
    if (!this.walls) return false;
    const n = Math.min(MOST_STEPS, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6));
    for (let i = 0; i <= n; i++) if (this.isBlocked(x0 + ((x1 - x0) * i) / n || x0, y0 + ((y1 - y0) * i) / n || y0)) return true;
    return false;
  }

  lineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.min(MOST_STEPS, Math.ceil(d / 18));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (this.isSolid(x, y) || this.isBlocked(x, y)) return false;
    }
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
    if (Math.hypot(Math.max(0, Math.abs(spot.x - x) - TILE / 2), Math.max(0, Math.abs(spot.y - y) - TILE / 2)) >= body) break;
  }
  return spot;
}
