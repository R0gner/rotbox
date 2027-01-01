/**
 * The scenes behind the menus. Each shows one thing that two people do together, and tells it in the same order: they get ready, something
 * comes, they deal with it, it is quiet again. Whatever is waited for has an end, so none of them can go on forever.
 */
import { Z_BRUTE } from '../content';
import { angleDiff } from '../sim';
import { ahead, far, towards, type Actor, type Point } from './actor';
import { isClear } from './places';
import type { Script, Stage } from './stage';

export interface Scene {
  /** A grenade, or somebody large: there is not more than one of these in a minute */
  big?: true;
  /** Where both begin it */
  marks(s: Stage): readonly [Point, Point] | null;
  play(s: Stage): Script;
}

/** The corner that marks() has found, for play() */
const at = new WeakMap<Stage, NonNullable<ReturnType<Stage['cover']>>>();
const corner = (s: Stage): readonly [Point, Point] | null => {
  const c = s.cover();
  if (!c) return null;
  at.set(s, c);
  return c.hide;
};
/** So far from one direction to the other */
const between = (a: number, b: number, share: number): number => a + angleDiff(b, a) * share;
/** Back behind the corner, with a new magazine */
function hides(o: Actor, to: Point, eyes: number): void { o.go(to); Object.assign(o, { eyes, sector: 0.9, free: false, loads: true, scan: 0.1 }); }
/** One step to the side, and whatever is there */
function leans(o: Actor, to: Point, eyes: number): void { o.go(to); Object.assign(o, { eyes, sector: 1.25, free: true, loads: false, scan: 0.16 }); }

/** Both behind something large. They look around the corner in turns: one shoots, the other loads. */
const peek: Scene = {
  marks: corner,
  *play(s) {
    const c = at.get(s)!, out = (n: number) => between(c.ahead, n ? c.ahead + Math.PI / 2 : c.ahead - Math.PI / 2, 0.35), side = (n: number) => c.ahead + (n ? 1 : -1) * 1.05;
    const eyes = [side(1), side(0)] as const, view = [out(1), out(0)] as const;
    s.duo.forEach((o, n) => hides(o, c.hide[n]!, eyes[n]!));
    yield* s.until(0.7);
    s.send(12, c.ahead, 1.2, { quick: 0.1 });
    yield* s.until(1.1);
    const first = s.sim.rng.int(0, 1), end = s.now + 21;
    for (let turn = 0; s.now < end; turn++) {
      const n = (first + turn) % 2, o = s.duo[n]!, mate = s.duo[1 - n]!;
      leans(o, c.peek[n]!, view[n]!);
      // For a moment both are out, so nobody comes closer meanwhile
      yield* s.until(0.3);
      if (s.foes(120) < 1) hides(mate, c.hide[1 - n]!, eyes[1 - n]!);
      if (turn === 2 || turn === 4) s.send(9, c.ahead, 1.5, { quick: 0.25 });
      // As long as there is something to shoot at, but not until the magazine is empty
      const since = s.now;
      yield* s.until(2.3, () => s.now > since + 0.8 && (o.empty || (!o.target && s.now > Math.max(o.shotAt, since) + 0.7)));
      if (turn > 5 && s.calm) break;
    }
    s.duo.forEach((o, n) => leans(o, c.peek[n]!, view[n]!));
    yield* s.clear(3);
    yield* s.until(0.8);
  },
};

/** One runs, the other stands and watches over them. Then the other way round, on and on in one direction. */
const bounds: Scene = {
  marks: (s) => { const p = s.open(110); return [ahead(p, Math.PI / 2, 45), ahead(p, -Math.PI / 2, 45)]; },
  *play(s) {
    const side = s.room(1) > s.room(-1) ? 1 : -1, way = side > 0 ? 0 : Math.PI, end = s.now + 19;
    let first = s.sim.rng.int(0, 1);
    for (const o of s.duo) Object.assign(o, { eyes: way + (o.pid === 0 ? 0.35 : -0.35), sector: 1.4 });
    s.send(7, way, 0.9);
    yield* s.until(0.8);
    for (let leg = 0; leg < 7 && s.now < end && (leg < 2 || s.room(side) > 60); leg++, first++) {
      const [runs, holds] = s.pair(first), lane = Math.sign(runs.p.y - holds.p.y || 1), to = ahead(ahead(holds.p, way, 175), way + Math.PI / 2, (Math.cos(way) > 0 ? lane : -lane) * 92);
      s.sim.map.collide(to.x, to.y, 30);
      Object.assign(holds, { eyes: way - lane * 0.1, sector: 1.5, free: true, loads: false, scan: 0.3 });
      holds.stay();
      // Shooting while running is for the films
      Object.assign(runs, { eyes: null, free: false, loads: true });
      runs.go({ x: s.sim.map.ox, y: s.sim.map.oy });
      s.send(leg % 2 ? 3 : 7, way + s.sim.rng.range(-0.5, 0.5), 1, { quick: 0.3 });
      yield* s.until(2.6, () => runs.there);
      Object.assign(runs, { eyes: way + lane * 0.25, sector: 1.5, free: true });
      // The one in front is ready before the other gets up
      yield* s.until(0.45);
      yield* s.until(1.6, () => s.foes(240) < 1);
    }
    yield* s.clear(4);
    yield* s.until(0.6);
  },
};

/** Back to back in the open, and they come from everywhere. Both turn like one, so that there is no side without eyes. */
const backs: Scene = {
  marks: (s) => { const p = s.open(230); return [ahead(p, 0, 20), ahead(p, Math.PI, 20)]; },
  *play(s) {
    const { mid } = s, [a, b] = s.duo, began = s.now, side = angleDiff(towards(b.p, a.p), 0), spin = s.chance(0.5) ? 0.3 : -0.3;
    function* turn(seconds: number, done?: () => boolean): Script {
      for (const end = s.now + seconds; s.now < end && !done?.();) {
        const now = side + spin * (s.now - began);
        a.go(ahead(mid, now, 20), 0.6); b.go(ahead(mid, now + Math.PI, 20), 0.6);
        Object.assign(a, { eyes: now, sector: 1.75, scan: 0.3, loads: true }); Object.assign(b, { eyes: now + Math.PI, sector: 1.75, scan: 0.3, loads: true });
        yield;
      }
    }
    yield* turn(1.2);
    for (const [n, quick] of [[12, 0], [14, 0.25], [18, 0.2]] as const) {
      s.send(n, s.sim.rng.range(0, 6.28), 5.6, { quick });
      yield* turn(5.2, () => s.now > began + 3 && s.calm);
      // Quiet for a breath: long enough to load
      yield* turn(0.9);
    }
    yield* turn(5, () => s.calm);
    // One step apart, and a look around
    a.go(ahead(mid, side + spin * (s.now - began), 60), 0.5); b.go(ahead(mid, side + spin * (s.now - began) + Math.PI, 60), 0.5);
    yield* s.until(1.2);
  },
};

/** One behind the other at the corner. A grenade around it, both wait with their faces to the wall, and then they go in, each to their own side. */
const breach: Scene = {
  big: true,
  marks: (s) => {
    if (!corner(s)) return null;
    const c = at.get(s)!, n = s.duo[0].p.abilities[1].id === 'grenade' ? 0 : 1, other = c.hide[1 - n]!, d = far(c.hide[n]!, other);
    const second = ahead(c.hide[n]!, towards(c.hide[n]!, other), Math.min(d, 36));
    return n ? [second, c.hide[1]] : [c.hide[0], second];
  },
  *play(s) {
    const c = at.get(s)!, n = s.duo[0].p.abilities[1].id === 'grenade' ? 0 : 1, [thrower, mate] = s.pair(n), wall = towards(c.hide[1 - n]!, c.hide[n]!), back = far(thrower.p, mate.p);
    const place = ahead(ahead(c.peek[n]!, wall, 18), c.ahead, 215);
    hides(thrower, c.hide[n]!, wall); hides(mate, ahead(c.hide[n]!, wall + Math.PI, Math.min(36, back)), wall + Math.PI);
    s.send(18, c.ahead, 0.9, { at: ahead(c.peek[n]!, c.ahead, 60), near: 0.72 });
    yield* s.until(0.9);
    // A look around the corner, until they are where it will go off
    Object.assign(thrower, { eyes: c.ahead, free: false });
    thrower.go(c.peek[n]!);
    yield* s.until(1.5, () => thrower.there && thrower.ready && (s.nearest(place)?.d ?? 1e9) < 75);
    thrower.lob = place;
    yield* s.until(1.8, () => !thrower.lob);
    thrower.lob = null;
    hides(thrower, c.hide[n]!, wall + Math.PI);
    s.send(11, c.ahead, 1.6, { quick: 0.3 });
    yield* s.until(0.7);
    // In: the first one far across, the second one close to the corner. Then on in turns, as long as somebody comes.
    const across = ahead(ahead(c.peek[n]!, wall, 85), c.ahead, 80), close = ahead(ahead(c.peek[n]!, wall, 6), c.ahead, 60);
    leans(thrower, isClear(s.sim.map, across, 20) ? across : c.peek[n]!, between(c.ahead, wall, 0.25));
    yield* s.until(0.35);
    leans(mate, isClear(s.sim.map, close, 18) ? close : c.peek[n]!, between(c.ahead, wall + Math.PI, 0.3));
    yield* s.until(0.9);
    for (let turn = 0; turn < 6 && (turn < 2 || !s.calm); turn++) {
      const o = s.duo[turn % 2 ? 1 - n : n]!, on = ahead(o.p, c.ahead, 55);
      if (isClear(s.sim.map, on, 20)) o.go(on, 0.7);
      yield* s.until(0.9);
    }
  },
};

/** More of them than two can hold. One always shoots while the other falls back behind them. */
const retreat: Scene = {
  marks: (s) => { const p = s.open(150); return [ahead(p, Math.PI / 2, 48), ahead(p, -Math.PI / 2, 48)]; },
  *play(s) {
    const side = s.room(1) > s.room(-1) ? 1 : -1, front = side > 0 ? Math.PI : 0;
    for (const o of s.duo) Object.assign(o, { eyes: front, sector: 1.2 });
    s.send(18, front, 1.3, { quick: 0.1 });
    yield* s.until(3.6, () => (s.nearest(s.mid)?.d ?? 1e9) < 270);
    for (let leg = 0, first = s.sim.rng.int(0, 1); leg < 5 && (leg < 2 || s.room(side) > 60); leg++, first++) {
      const [goes, holds] = s.pair(first), lane = Math.sign(goes.p.y - holds.p.y || 1), to = ahead(holds.p, front + Math.PI, 115);
      s.sim.map.collide(to.x, to.y + lane * 92, 30);
      Object.assign(holds, { eyes: front, sector: 1.6, free: true, loads: false }); holds.stay();
      Object.assign(goes, { eyes: null, free: false, loads: true }); goes.go({ x: s.sim.map.ox, y: s.sim.map.oy });
      yield* s.until(2.2, () => goes.there);
      Object.assign(goes, { eyes: front, sector: 1.6, free: true });
      yield* s.until(0.9);
      if (leg === 1 || leg === 2) s.send(7, front, 1.6, { quick: 0.3 });
      if (leg > 2 && s.calm) break;
    }
    yield* s.clear(6);
    yield* s.until(0.7);
  },
};

/** A large one. It goes for one of them, who draws it away, and the other shoots it from the side. When it turns around, so do they. */
const brute: Scene = {
  big: true,
  marks: (s) => { const p = s.open(260); return [ahead(p, Math.PI / 2, 60), ahead(p, -Math.PI / 2, 60)]; },
  *play(s) {
    const { mid } = s, from = s.chance(0.5) ? 0 : Math.PI, end = s.now + 20;
    // Nobody runs off so far that the other one is out of the picture
    const close = (p: Point): Point => (far(p, mid) > 210 ? ahead(mid, towards(mid, p), 210) : p);
    for (const o of s.duo) Object.assign(o, { eyes: from, sector: 1.3, loads: true });
    s.send(1, from, 0, { type: Z_BRUTE });
    s.send(9, from, 1.2, { quick: 0.1 });
    yield* s.until(2.2);
    let way = s.chance(0.5) ? 1 : -1, second = false, moved = -9;
    while (s.now < end) {
      const foe = s.nearest(s.mid, true);
      if (!foe && second) break;
      if (!foe) {
        // Another one out of the other direction
        second = true;
        s.send(1, from + Math.PI, 0, { type: Z_BRUTE });
        s.send(8, from + Math.PI, 1.2, { quick: 0.25 });
        yield* s.until(1.4);
        continue;
      }
      for (const o of s.duo) Object.assign(o, { eyes: towards(o.p, foe), sector: 1.6, free: true, scan: 0 });
      yield* s.until(0.2);
      // Whoever has made up their mind goes there first
      if (s.now < moved + 0.9) continue;
      moved = s.now;
      const [bait, flank] = far(foe, s.duo[0].p) <= far(foe, s.duo[1].p) ? s.duo : s.pair(1), away = towards(foe, bait.p), home = towards(foe, mid);
      // Back in a curve that stays around the middle, and the other one at a right angle to that
      const leaves = far(foe, bait.p) < 200, to = close(ahead(foe, between(away + way * 0.5, home, far(bait.p, mid) > 170 ? 0.55 : 0), 235)), beside = [1, -1].map((side) => close(ahead(foe, away + side * 1.5, 185))).sort((a, b) => far(a, flank.p) - far(b, flank.p))[0]!;
      if (leaves) { if (isClear(s.sim.map, to, 20)) bait.go(to, 0.8); else way = -way; } else bait.stay();
      if (far(beside, flank.p) > 60 && isClear(s.sim.map, beside, 20)) flank.go(beside, 0.75); else flank.stay();
    }
    s.duo.forEach((o) => { o.stay(); o.scan = 0.2; });
    yield* s.clear(4);
    yield* s.until(1);
  },
};

/** The narrow place that marks() has found, for play() */
const gap = new WeakMap<Stage, NonNullable<ReturnType<Stage['gate']>>>();
/** A crowd that has to come through a narrow place, and both wait at the other end of it, each with one half of it in their sights */
const gate: Scene = {
  marks: (s) => {
    const g = s.gate();
    if (!g) return null;
    gap.set(s, g);
    return g.stand;
  },
  *play(s) {
    const g = gap.get(s)!, end = s.now + 20;
    s.duo.forEach((o, n) => { o.go(g.stand[n]!); Object.assign(o, { eyes: towards(g.stand[n]!, g.mid), sector: 0.8, free: true, loads: true, scan: 0.12 }); });
    for (const n of [18, 14, 11]) {
      s.send(n, g.ahead, 0.6, { quick: 0.1, at: g.mid, near: 0.9 });
      yield* s.until(1.5);
      yield* s.until(5, () => s.calm || s.now > end);
    }
    yield* s.clear(3);
    yield* s.until(0.6);
  },
};

export const SCENES = { peek, bounds, backs, breach, retreat, gate, brute } satisfies Record<string, Scene>;
export type SceneId = keyof typeof SCENES;
