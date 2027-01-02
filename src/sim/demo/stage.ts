/** What all scenes are made of. A scene is a function that is gone through step by step: every yield is one step of the game. */
import { ZOMBIES, Z_BLOATER, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, isBig } from '../content';
import { WORLD_H, WORLD_W } from '../map';
import { TICK, type Sim } from '../sim';
import { ahead, far, towards, type Actor, type Point } from './actor';
import { STAGE, covers, gates, isClear, openPlace, type Cover, type Gate } from './places';
import { hypot } from '../hypot';

export type Script = Generator<void, void, void>;
/** Never more of them at once, whatever a scene asks for */
const MOST = 44;
/** Of those who walk: share of bloaters and of spitters */
const KINDS = { bloater: 0.07, spitter: 0.05 };
/** Between two crowds it is never empty for long: with fewer than that close by, some more come after so many seconds */
const FLOW = { few: 4, breath: 1.6, least: 3, most: 5 };
/** They come out of the ground this far away: about at the edge of the picture, which is wider than it is high */
const COMES = { x: 470, y: 340 };

export class Stage {
  readonly covers: readonly Cover[];
  readonly gates: readonly Gate[];
  /** Where the last ones came from, and where a few more do */
  from = 0;
  private last: Cover | null = null;
  private busyAt = 0;

  constructor(readonly sim: Sim, readonly duo: readonly [Actor, Actor]) { this.covers = covers(sim.map); this.gates = gates(sim.map); }

  get now(): number { return this.sim.time; }
  get mid(): Point { const [a, b] = this.duo; return { x: (a.p.x + b.p.x) / 2, y: (a.p.y + b.p.y) / 2 }; }
  /** Px to the edge of where they are seen well, to the right (1) or to the left (-1) */
  room(side: number): number { return side > 0 ? STAGE.r - this.mid.x : this.mid.x - STAGE.l; }
  chance(share: number): boolean { return this.sim.rng.next() < share; }
  /** One of the two, and the other one */
  pair(first: number): readonly [Actor, Actor] { return first % 2 ? [this.duo[1], this.duo[0]] : this.duo; }

  /** How many are left this close to the two */
  foes(within = 520): number {
    const { sim, mid } = this;
    let n = 0;
    for (let i = 0; i < sim.zn; i++) if (sim.zhp[i]! > 0 && hypot(sim.zx[i]! - mid.x, sim.zy[i]! - mid.y) < within) n++;
    return n;
  }
  /** No crowd any more */
  get calm(): boolean { return this.foes() < FLOW.few; }
  /** The closest one to somebody, or the closest large one */
  nearest(to: Point, big = false): Point & { d: number; type: number } | null {
    const { sim } = this;
    let best: Point & { d: number; type: number } | null = null;
    for (let i = 0; i < sim.zn; i++) {
      const at = { x: sim.zx[i]!, y: sim.zy[i]! }, d = far(at, to);
      if (sim.zhp[i]! > 0 && (!big || isBig(sim.ztype[i]!)) && (!best || d < best.d)) best = { ...at, d, type: sim.ztype[i]! };
    }
    return best;
  }

  /** So many come from there. wide: radians between the first and the last. quick: share of them that run. near: share of the usual distance. */
  send(n: number, from: number, wide: number, { type = Z_WALKER, quick = 0, at = this.mid, near = 1 }: { type?: number; quick?: number; at?: Point; near?: number } = {}): void {
    const { sim } = this;
    this.from = from;
    for (let k = 0; k < n && sim.zn < MOST; k++) {
      const a = from + (n > 1 ? (k / (n - 1) - 0.5) * wide : 0) + sim.rng.range(-0.07, 0.07), kind = type === Z_WALKER ? this.kind(quick) : type;
      const d = Math.min(COMES.x / Math.max(1e-3, Math.abs(Math.cos(a))), COMES.y / Math.max(1e-3, Math.abs(Math.sin(a)))) * near * sim.rng.range(0.92, 1.1);
      // On the field and not inside of a container, a little further off or closer if there is one
      const to = [0, 60, -60, 120, -120].map((more) => ahead(at, a, d + more)).map(({ x, y }) => ({ x: Math.min(WORLD_W - 60, Math.max(60, x)), y: Math.min(WORLD_H - 60, Math.max(60, y)) })).find((p) => isClear(sim.map, p, ZOMBIES[kind]!.radius + 2));
      // Not out of the ground in front of their feet, where the field ends
      if (!to || far(to, at) < 200) continue;
      sim.spawnZombie(kind, to.x, to.y, 0.8 + Math.min(k * 0.12, 1.8));
      // They are in a hurry, or there would be long breaks
      if (kind === Z_WALKER) sim.zspd[sim.zn - 1]! *= 1.35;
      if (kind === Z_BRUTE) sim.zspd[sim.zn - 1]! *= 1.15;
    }
  }

  private kind(quick: number): number {
    if (this.chance(quick)) return Z_RUNNER;
    const roll = this.sim.rng.next();
    if (roll < KINDS.bloater) return Z_BLOATER;
    return roll < KINDS.bloater + KINDS.spitter ? Z_SPITTER : Z_WALKER;
  }
  /** In every step: some more come when it gets too quiet */
  flow(): void {
    if (!this.calm) this.busyAt = this.now;
    if (this.now < this.busyAt + FLOW.breath) return;
    this.busyAt = this.now;
    const { from, sim: { rng } } = this;
    this.send(rng.int(FLOW.least, FLOW.most), from + rng.range(-0.6, 0.6), 0.9, { quick: 0.4 });
    // It is still the same side
    this.from = from;
  }

  /** Until it is so, or so many seconds are over */
  *until(seconds: number, done: () => boolean = () => false): Script {
    for (const end = this.now + seconds; this.now < end - TICK / 2 && !done();) yield;
  }
  /** Both look around freely and shoot at whatever comes */
  relax(): void { for (const o of this.duo) Object.assign(o, { eyes: null, sector: Math.PI, free: true, loads: false, scan: 0.22, lob: null }); }

  /** To another place, one behind the other: the first looks where they go, the second turns around now and then */
  *travel(marks: readonly [Point, Point], pace = 0.9): Script {
    this.relax();
    const first = far(this.duo[0].p, marks[0]) <= far(this.duo[1].p, marks[1]) ? 0 : 1, [lead, rear] = this.pair(first), to = [marks[first]!, marks[1 - first]!] as const;
    lead.loads = rear.loads = true;
    // Some come after them
    this.from = towards(marks[0], this.mid);
    if (far(marks[0], this.mid) > 150) this.send(6, this.from, 1.2, { quick: 0.35 });
    lead.go(to[0], pace);
    yield* this.until(0.35);
    const began = this.now;
    rear.go(to[1], pace);
    // Who has stopped to shoot has no goal, but is not there yet
    const is = (o: Actor, n: 0 | 1) => far(o.p, to[n]) < 18;
    while ((!is(lead, 0) || !is(rear, 1)) && this.now < began + 14) {
      const gap = far(lead.p, rear.p), t = (this.now - began) % 3.1, way = towards(rear.p, lead.p);
      // Nobody is left behind
      if (gap > 270 && !is(rear, 1)) lead.stay(); else lead.go(to[0], gap > 190 && !is(rear, 1) ? pace * 0.55 : pace);
      rear.go(to[1], gap > 150 ? 1 : pace);
      rear.eyes = !is(rear, 1) && t > 1.5 && t < 2.5 && gap < 170 ? way + Math.PI : null;
      if (this.foes(200) > 3) yield* this.stand(1.6);
      yield;
    }
    lead.eyes = rear.eyes = null;
  }
  /** They stop and shoot until there is room again */
  *stand(seconds: number): Script {
    const [a, b] = this.duo;
    a.stay(); b.stay();
    yield* this.until(seconds, () => this.foes(200) < 2);
  }
  /** Nearly nobody is left, or it takes too long */
  *clear(seconds: number): Script {
    for (const o of this.duo) Object.assign(o, { free: true, sector: Math.PI });
    yield* this.until(seconds, () => this.calm);
  }

  /** A corner close by, another one than the last time */
  cover(): Cover | null {
    const { mid } = this, others = this.covers.filter((c) => c !== this.last && (!this.last || far(c.mid, this.last.mid) > 90));
    others.sort((a, b) => far(a.mid, mid) - far(b.mid, mid));
    return (this.last = others[Math.min(others.length - 1, this.sim.rng.int(0, 2))] ?? null);
  }
  /** A narrow place, better a close one */
  gate(): Gate | null {
    const { mid } = this, by = (g: Gate) => far(g.mid, mid) + g.wide * 120;
    return [...this.gates].sort((a, b) => by(a) - by(b))[this.sim.rng.int(0, Math.min(1, this.gates.length - 1))] ?? null;
  }
  open(room = 200): Point { return openPlace(this.sim.map, this.sim.rng, this.mid, room, [180, 420]); }
}

