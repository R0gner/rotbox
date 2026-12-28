/**
 * Not a test: measures how long online play takes to answer, with a real room, real clients and a line that is not there.
 * lag.test.ts holds the limits, tools/net/lag.ts prints everything.
 */
import { row, type LineShape } from '../../src/net/shared/line';
import { botInput } from '../../src/sim/bot';
import { BTN_PRIMARY, type PlayerInput } from '../../src/sim/sim';
import { World, idle } from './world';

/** The way over the server, as people have it */
export const LINES = {
  steady: { ping: 22 },
  usual: { ping: 22, jitter: 12, stall: 120, every: 3000 },
  bad: { ping: 30, jitter: 25, stall: 250, every: 2000 },
} satisfies Record<string, LineShape>;
export type LineName = keyof typeof LINES;

export interface Lag {
  /** From the visible hit until the zombie is gone, in ms */
  hits: number[];
  /** From the pressed button until somebody else sees the shot, in ms */
  shots: number[];
  /** How far own players are drawn from where they are calculated, for every picture, in world units */
  offsets: number[];
  /** The same for somebody who runs all the time and turns now and then */
  running: number[];
  /** Inputs waiting on the server, for every step */
  waiting: number[];
}

const world = (line: LineShape, seed: number) => {
  const w = new World(line.ping, line.jitter, { stall: line.stall, every: line.every }, 7 + seed * 991);
  (w.room as unknown as { makeSeed: () => number }).makeSeed = () => 100 + seed;
  // Nothing but the own network is that quick
  if (line.ping < 10) w.transport = 'lan-peer';
  return w;
};

/** Somebody plays, and every zombie dies with one hit */
function hits(line: LineShape, seed: number, seconds: number, slow: boolean, into: Lag): void {
  const w = world(line, seed), c = w.client((x) => x.net.own.map((pid) => botInput(x.net.sim!, pid)));
  c.slow = slow;
  c.net.create(1, ['gunner']); w.run(1);
  c.net.send({ t: 'start' });
  const first = new Map<number, number>(), start = w.ms + 3000;
  let before = new Set<number>();
  w.run(seconds, () => {
    const s = w.room.sim, r = c.net.sim;
    if (!s || !r) return;
    if (s.phase === 'wave') {
      for (let i = 0; i < s.zn; i++) if (s.zhp[i]! > 0.1) s.zhp[i] = 0.1;
      for (const p of s.players) p.hp = p.stats.maxHp;
    }
    const events = c.events.splice(0);
    if (w.ms < start) return;
    if (r.phase === 'wave') { into.waiting.push(c.member!.queue.length); into.offsets.push(Math.hypot(c.me.ex, c.me.ey)); }
    const now = new Set(Array.from(r.zid.subarray(0, r.zn)));
    for (const e of events) {
      if (e.t !== 'hit') continue;
      let best = -1, near = 30;
      for (let i = 0; i < r.zn; i++) { const d = Math.hypot(r.zx[i]! - e.x, r.zy[i]! - e.y); if (d < near) { near = d; best = r.zid[i]!; } }
      if (best >= 0 && !first.has(best)) first.set(best, w.ms);
    }
    for (const id of before) {
      const at = first.get(id);
      if (now.has(id) || at === undefined) continue;
      if (w.ms - at < 1500) into.hits.push(w.ms - at);
      first.delete(id);
    }
    before = now;
  });
}

/** One presses the button now and then, the other one watches */
function shots(line: LineShape, seed: number, seconds: number, into: Lag): void {
  const w = world(line, seed + 50);
  let press = 0;
  const shoot = (): PlayerInput => ({ mx: 0, my: 0, ax: 1, ay: 0, buttons: press && w.ms - press < 60 ? BTN_PRIMARY : 0 });
  const a = w.client(() => [shoot()]), b = w.client(() => [idle]);
  a.net.create(1, ['gunner']); w.run(0.5); b.net.join('TEST', 1); w.run(0.5); a.net.send({ t: 'start' }); w.run(2);
  const s = w.room.sim!;
  s.god = true;
  s.toSpawn = 0; s.zn = 0;
  // Somebody has to be left, otherwise the wave is over
  s.spawnZombie(0, 60, 60, 0); s.zspd[0] = 0; s.zhp[0] = 1e9;
  let seen = true, next = w.ms;
  w.run(seconds, () => {
    if (!seen && b.events.some((e) => e.t === 'shot' && e.player === 0)) { into.shots.push(w.ms - press); seen = true; }
    b.events = [];
    if (w.ms < next) return;
    // Not in step with the hiccups
    next = w.ms + 737; seen = false; press = w.ms;
    s.fillWeapons(s.players[0]!);
  });
}

/** Nobody is there, one runs around, stands still for a moment now and then, and turns */
function running(line: LineShape, seed: number, seconds: number, slow: boolean, into: Lag): void {
  const w = world(line, seed + 100), random = row(seed * 77 + 5);
  let input = idle, next = 0;
  const a = w.client((c) => {
    if (c.w.ms >= next) {
      const angle = random() * Math.PI * 2, still = random() < 0.25;
      next = c.w.ms + 200 + random() * 900;
      input = still ? idle : { mx: Math.cos(angle), my: Math.sin(angle), buttons: 0 };
    }
    return [input];
  });
  a.slow = slow;
  a.net.create(1); w.run(0.5); a.net.send({ t: 'start' }); w.run(2);
  const s = w.room.sim!;
  s.god = true;
  s.toSpawn = 0; s.zn = 0;
  s.spawnZombie(0, 60, 60, 0); s.zspd[0] = 0; s.zhp[0] = 1e9;
  w.run(1);
  w.run(seconds, () => into.running.push(Math.hypot(a.me.ex, a.me.ey)));
}

export interface Measure { runs?: number; from?: number; seconds?: number; slow?: boolean }
export function lag(line: LineShape, { runs = 14, from = 0, seconds = 60, slow = false }: Measure = {}): Lag {
  const all: Lag = { hits: [], shots: [], offsets: [], running: [], waiting: [] };
  for (let k = from; k < from + runs; k++) { hits(line, k, seconds, slow, all); shots(line, k, seconds / 2, all); running(line, k, seconds / 2, slow, all); }
  return all;
}

export const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
