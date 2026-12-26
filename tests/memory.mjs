// How much memory and how many threads are available, how many workers that is worth, and whose turn it is. For
// playwright.config.ts, vitest.config.ts and the simulations in tools/: all checkouts on a machine share them. When the
// memory is full the kernel ends anything, and without threads the browser tests fail only because they are slow.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism } from 'node:os';
import { SLOTS } from './e2e/ports.mjs';

/**
 * MB that a run needs: `base` without workers and `each` for every one. `settle`: seconds until most of that is taken.
 * Measured in December 2026 at the peak, all processes of a run (PSS) and the graphics memory of its Chromes, which is
 * a part of the normal memory here and which no process shows as its own:
 * - browser tests, 4 workers: 4500 in the first 40 seconds, 6600 after three and a half minutes (900 node, 4550 Chrome, 1100
 *   graphics). It keeps growing: Chromes that are six minutes old had 3000 of graphics memory. 1 worker at the end of a run: 2900.
 * - all unit tests: 1900 with 8 workers, 1240 with 2. The bots alone are 1000 of that.
 */
export const RUNS = {
  browser: { ports: SLOTS, most: 4, base: 600, each: 1500, settle: 30 },
  unit: { ports: [19_504, 19_505, 19_506, 19_507, 19_508, 19_509], most: 8, base: 1000, each: 120, settle: 5 },
};
/** MB that stay free for everybody else */
export const KEEP = 2000;
/** MB by which a browser run may still grow after its start */
export const GROWTH = 2000;
/** Whoever starts has this port until its memory is taken. Otherwise two at once would both count on the same memory. */
const START = 19_503;
/** Three quarters of the threads of this machine, each one is a port. A worker takes one, and so does a simulation. */
export const PLACES = Array.from({ length: Math.min(48, Math.max(2, Math.floor(availableParallelism() * 0.75))) }, (_, i) => 19_510 + i);
/** Simulations never take more than these, so tests always find some, however many simulations are waiting */
export const SIMULATIONS = PLACES.slice(0, Math.floor((PLACES.length * 2) / 3));

/** MB. Infinite means nobody has to care: GitHub has a machine for each run, and other systems do not say it like this. */
export function available() {
  if (process.env.CI || process.platform !== 'linux') return Infinity;
  const found = /^MemAvailable:\s+(\d+) kB$/m.exec(readFileSync(process.env.ROTBOX_MEMINFO ?? '/proc/meminfo', 'utf8'));
  return found ? Number(found[1]) / 1024 : Infinity;
}
export const need = (kind, workers = RUNS[kind].most) => RUNS[kind].base + RUNS[kind].each * workers;

/** How many workers to start with, 0 means wait. testing: the kinds of the other runs, threads: free places. Alone it always goes ahead. */
export function workers(kind, free, testing, threads = Infinity) {
  const { most, base, each } = RUNS[kind];
  // Two browser runs only if there is plenty
  const second = kind === 'browser' && testing.includes(kind);
  const fit = Math.min(most, threads, Math.floor((free - KEEP - base - (second ? GROWTH : 0)) / each));
  if (!testing.length) return Math.max(1, fit);
  return fit >= (second ? most : 2) ? fit : 0;
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export const say = (text) => console.error(`[tests] ${text}`);
/** An open port is the lock: nobody else can have it, and it is free again as soon as this process ends, however that happens */
export const take = (port) => new Promise((done) => {
  // Windows keeps some ports from everybody. Nobody is in there, and waiting would never end.
  const it = createServer().once('error', (e) => done(e.code === 'EADDRINUSE' ? null : { close() {} })).listen(port, '127.0.0.1', () => done(it));
  it.unref();
});
/** Takes up to so many of these ports, whichever are free */
export async function takeSome(ports, most) {
  const taken = [];
  for (const port of ports) {
    if (taken.length >= most) break;
    const it = await take(port);
    if (it) taken.push(it);
  }
  return taken;
}
/** Tries until something comes out. attempt() returns that, or a text that says what it is waiting for. */
export async function until(attempt) {
  for (let told = -Infinity; ; await wait(500)) {
    const result = await attempt();
    if (typeof result !== 'string') return result;
    if (Date.now() - told > 30_000) { told = Date.now(); say(`waiting: ${result}`); }
  }
}

/** Ends this process when whoever started it is gone, even without a word */
export function endWithParent() {
  const parent = process.ppid;
  setInterval(() => { if (process.ppid !== parent) process.exit(1); }, 500).unref();
}

/** Waits until this run may start and keeps its place until the process ends. Returns the number of workers. */
export async function turn(kind) {
  const { ports, most, settle } = RUNS[kind], limited = available() < Infinity;
  endWithParent();
  // GitHub has a machine for each run
  if (process.env.CI && kind === 'unit') return most;
  return until(async () => {
    const start = await take(START);
    if (!start) return 'another test run is just starting';
    const testing = [];
    let place = null;
    for (const [other, run] of Object.entries(RUNS)) for (const port of run.ports) {
      const free = await take(port);
      if (!free) { testing.push(other); continue; }
      if (!place && other === kind) { place = free; continue; }
      free.close();
    }
    // From the end, simulations are at the beginning
    const threads = place && !process.env.CI ? await takeSome(PLACES.toReversed(), most) : [];
    const free = available(), count = place ? workers(kind, free, testing, process.env.CI ? Infinity : threads.length) : 0;
    const room = [limited ? `${Math.round(free)} MB of memory` : '', `${threads.length < most ? threads.length : 'enough'} threads`].filter(Boolean).join(' and ');
    for (const it of threads.slice(count)) it.close();
    if (count) {
      if (count < most) say(`${count} instead of ${most} workers, ${room} are available`);
      if (limited) setTimeout(() => start.close(), settle * 1000).unref();
      else start.close();
      return count;
    }
    place?.close();
    start.close();
    return place ? `${room} are available, too little next to ${testing.length} other test runs` : `${ports.length} other test runs are using this machine`;
  });
}

/** Waits until a simulation may start, which is one process and one thread, and keeps its place until the process ends */
export async function simulation() {
  if (process.env.CI) return;
  await until(async () => (await takeSome(SIMULATIONS, 1))[0] ?? `${SIMULATIONS.length} simulations are running on this machine, no more at once`);
}
