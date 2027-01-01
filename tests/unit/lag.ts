/**
 * Not a test: measures how long online play takes to answer, with a real room, real clients and a line that is not there.
 * lag.test.ts holds the limits, tools/net/lag.ts prints everything.
 */
import { row, type LineShape } from 'couchgames-sdk/net';
import { botInput } from '../../src/sim/bot';
import { BTN_PRIMARY, type PlayerInput } from '../../src/sim/sim';
import { World, idle, type Client } from './world';

/** The way over the server, as people have it */
export const LINES = {
  steady: { ping: 22 },
  usual: { ping: 22, jitter: 12, stall: 120, every: 3000 },
  bad: { ping: 30, jitter: 25, stall: 250, every: 2000 },
} satisfies Record<string, LineShape>;
export type LineName = keyof typeof LINES;
/** Who computes: the server, the page that is measured, which is alone, or another page in the same network */
export type By = 'server' | 'me' | 'page';
const BEST = 100, WEAK = 1;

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
  return new World(line.ping, line.jitter, { stall: line.stall, every: line.every }, 7 + seed * 991, 100 + seed);
};
/** They come in, and the game starts as soon as the right one computes */
function begin(w: World, by: By, all: Client[], chars?: 'gunner'[]): void {
  if (by === 'page') { w.client(undefined, BEST).net.create(1); w.run(0.5); }
  all.forEach((c, i) => { if (i || by === 'page') c.net.join('TEST', 1, chars); else c.net.create(1, chars); w.run(0.5); });
  w.run(0.5);
  w.until(() => all.every((c) => c.net.computes === by), 120);
  w.clients.find((c) => c.net.host)!.net.send({ t: 'start' }); // whoever came first does not have to wait for the others
}
const score = (by: By) => ({ server: 0, me: BEST, page: WEAK })[by];

/** Somebody plays, and every zombie dies with one hit */
function hits(line: LineShape, seed: number, seconds: number, slow: boolean, by: By, into: Lag): void {
  const w = world(line, seed), c = w.client((x) => x.net.own.map((pid) => botInput(x.net.sim!, pid)), score(by));
  c.slow = slow;
  begin(w, by, [c], ['gunner']);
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
function shots(line: LineShape, seed: number, seconds: number, by: By, into: Lag): void {
  const w = world(line, seed + 50);
  let press = 0;
  const shoot = (): PlayerInput => ({ mx: 0, my: 0, ax: 1, ay: 0, buttons: press && w.ms - press < 60 ? BTN_PRIMARY : 0 });
  const a = w.client(() => [shoot()], score(by)), b = w.client(() => [idle], score(by));
  begin(w, by, [a, b], ['gunner']);
  w.run(2);
  const me = a.net.own[0]!;
  const s = w.room.sim!;
  s.god = true;
  s.toSpawn = 0; s.zn = 0;
  // Somebody has to be left, otherwise the wave is over
  s.spawnZombie(0, 60, 60, 0); s.zspd[0] = 0; s.zhp[0] = 1e9;
  let seen = true, next = w.ms;
  w.run(seconds, () => {
    if (!seen && b.events.some((e) => e.t === 'shot' && e.player === me)) { into.shots.push(w.ms - press); seen = true; }
    b.events = [];
    if (w.ms < next) return;
    // Not in step with the hiccups
    next = w.ms + 737; seen = false; press = w.ms;
    s.fillWeapons(s.players[me]!);
  });
}

/** Nobody is there, one runs around, stands still for a moment now and then, and turns */
function running(line: LineShape, seed: number, seconds: number, slow: boolean, by: By, into: Lag): void {
  const w = world(line, seed + 100), random = row(seed * 77 + 5);
  let input = idle, next = 0;
  const a = w.client((c) => {
    if (c.w.ms >= next) {
      const angle = random() * Math.PI * 2, still = random() < 0.25;
      next = c.w.ms + 200 + random() * 900;
      input = still ? idle : { mx: Math.cos(angle), my: Math.sin(angle), buttons: 0 };
    }
    return [input];
  }, score(by));
  a.slow = slow;
  begin(w, by, [a]);
  w.run(2);
  const s = w.room.sim!;
  s.god = true;
  s.toSpawn = 0; s.zn = 0;
  s.spawnZombie(0, 60, 60, 0); s.zspd[0] = 0; s.zhp[0] = 1e9;
  w.run(1);
  w.run(seconds, () => into.running.push(Math.hypot(a.me.ex, a.me.ey)));
}

export interface Measure { runs?: number; from?: number; seconds?: number; slow?: boolean; by?: By }
export function lag(line: LineShape, { runs = 14, from = 0, seconds = 60, slow = false, by = 'server' }: Measure = {}): Lag {
  const all: Lag = { hits: [], shots: [], offsets: [], running: [], waiting: [] };
  for (let k = from; k < from + runs; k++) { 
    hits(line, k, seconds, slow, by, all);
    // Alone there is nobody to see it
    if (by !== 'me') shots(line, k, seconds / 2, by, all);
    running(line, k, seconds / 2, slow, by, all);
  }
  return all;
}

export const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / values.length;
