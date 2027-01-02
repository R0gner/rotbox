/** Where the scenes play: corners to look around and open places, from the field as it is */
import { WORLD_H, WORLD_W, TILE, type GameMap } from '../map';
import type { Rng } from '../rng';
import { ahead, far, passes, type Point } from './actor';
import { hypot } from '../hypot';

/** A side of something large. Both stand behind it, each at a corner, and what comes is on the other side. */
export interface Cover {
  mid: Point;
  /** Out of sight, and one step to the side with a view past the corner */
  hide: readonly [Point, Point];
  peek: readonly [Point, Point];
  /** Where the others come from */
  ahead: number;
}

/** The camera shows no more than the field, and at the left there is a menu: only here both are in the middle of what is left */
export const STAGE = { l: 850, r: WORLD_W - 560, t: 400, b: WORLD_H - 400 };
const onStage = ({ x, y }: Point) => x > STAGE.l && x < STAGE.r && y > STAGE.t && y < STAGE.b;
const inside = ({ x, y }: Point, edge: number) => x > edge && y > edge && x < WORLD_W - edge && y < WORLD_H - edge;

/** Nothing stands closer than room */
export function isClear(map: GameMap, at: Point, room: number): boolean {
  for (const p of map.props) if (hypot(Math.max(p.c * TILE - at.x, 0, at.x - (p.c + p.w) * TILE), Math.max(p.r * TILE - at.y, 0, at.y - (p.r + p.h) * TILE)) < room) return false;
  return inside(at, room);
}

/** Px: from the corner along the wall and away from it */
const HIDE = { along: 17, away: 25 }, PEEK = { along: 23, away: 19 };

export function covers(map: GameMap): Cover[] {
  const out: Cover[] = [];
  for (const { c, r, w, h } of map.props) for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2, flat = side % 2 === 0, half = ((flat ? h : w) * TILE) / 2, deep = ((flat ? w : h) * TILE) / 2;
    // Only as wide as one of them: nobody would be behind it
    if (half < TILE) continue;
    const face = ahead({ x: (c + w / 2) * TILE, y: (r + h / 2) * TILE }, a, deep);
    const at = (s: number, along: number, away: number) => ahead(ahead(face, a, away), a + Math.PI / 2, s * along);
    const both = (along: number, away: number) => [at(-1, along, away), at(1, along, away)] as const;
    const cover: Cover = { mid: at(0, 0, HIDE.away), hide: both(half - HIDE.along, HIDE.away), peek: both(half + PEEK.along, PEEK.away), ahead: a + Math.PI };
    if (onStage(cover.mid) && cover.peek.every((p) => isClear(map, p, 17)) && passes(map, ...cover.hide, 24) && inside(ahead(face, a + Math.PI, deep * 2 + 260), 60)) out.push(cover);
  }
  return out;
}

/** A narrow place between two things. Both stand on one side of it, and what comes has to come through. */
export interface Gate { mid: Point; stand: readonly [Point, Point]; /** Where the others come from */ ahead: number; wide: number }
/** Px: so far behind it they stand, and so far apart */
const GATE = { back: 185, apart: 46, beyond: 330 };

export function gates(map: GameMap): Gate[] {
  const out: Gate[] = [], across = [false, true];
  for (const a of map.props) for (const b of map.props) for (const turned of across) {
    // Seen as if b was to the right of a
    const [al, aw, at, ah] = turned ? [a.r, a.h, a.c, a.w] : [a.c, a.w, a.r, a.h], [bl, , bt, bh] = turned ? [b.r, b.h, b.c, b.w] : [b.c, b.w, b.r, b.h];
    const wide = bl - al - aw, from = Math.max(at, bt), to = Math.min(at + ah, bt + bh);
    if (wide < 1 || wide > 3 || to <= from) continue;
    const x = (al + aw + wide / 2) * TILE, y = ((from + to) / 2) * TILE, mid = turned ? { x: y, y: x } : { x, y };
    for (const side of [0, Math.PI]) {
      const ahd = (turned ? 0 : Math.PI / 2) + side, back = ahead(mid, ahd, -GATE.back), stand = [ahead(back, ahd + Math.PI / 2, GATE.apart), ahead(back, ahd - Math.PI / 2, GATE.apart)] as const;
      if (onStage(back) && stand.every((p) => isClear(map, p, 20) && passes(map, p, mid, 4)) && inside(ahead(mid, ahd, GATE.beyond), 60) && passes(map, mid, ahead(mid, ahd, GATE.beyond * 0.6), 12)) out.push({ mid, stand, ahead: ahd, wide });
    }
  }
  return out;
}

/** An open place near the middle distance from here, as clear as there is one */
export function openPlace(map: GameMap, rng: Rng, from: Point, room: number, distance: readonly [number, number]): Point {
  let best = from, most = -1e9;
  for (let n = 0; n < 60; n++) {
    const at = { x: rng.range(STAGE.l, STAGE.r), y: rng.range(STAGE.t, STAGE.b) }, d = far(at, from);
    let clear = room;
    while (clear > 40 && !isClear(map, at, clear)) clear -= 20;
    const worth = clear * 2 - Math.max(0, distance[0] - d) - Math.max(0, d - distance[1]);
    if (worth > most) { most = worth; best = at; }
  }
  return best;
}
