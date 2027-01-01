/** What two versions that have played the same seeds say about each other. For waves.ts, tests in tests/unit/measure.test.ts */

/** How a run went: the wave it ended in, or the one after the limit, and the share of the full health that each wave survived has cost */
export interface Course { wave: number; lost: readonly number[] }

export const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
/** How far the mean of these is off, one standard error */
export const error = (list: readonly number[]): number => { const m = mean(list); return Math.sqrt(mean(list.map((x) => (x - m) ** 2)) / Math.max(1, list.length - 1)); };

/** More runs than this share that were stopped at the limit: what they would have done after it is not seen, and a difference looks smaller than it is */
export const BLIND = 0.2;

/**
 * Who falls sooner, wave by wave: of those that are still there on both sides, how many fall on each. A run that was stopped counts as long as
 * it was watched, and never as a defeat (log-rank test). ratio: defeats of ours for one of theirs, from `low` to `high` with one standard error.
 * clear: how many standard errors it is away from no difference, positive when ours last longer.
 */
export function defeats(ours: readonly Course[], theirs: readonly Course[], until: number): { ratio: number; low: number; high: number; clear: number } {
  let more = 0, spread = 0;
  for (let wave = 1; wave <= until; wave++) {
    const here = ours.filter((r) => r.wave >= wave).length, there = theirs.filter((r) => r.wave >= wave).length, all = here + there;
    if (!here || !there) break;
    const fell = ours.filter((r) => r.wave === wave).length, both = fell + theirs.filter((r) => r.wave === wave).length;
    more += fell - (both * here) / all;
    spread += (both * here * there * (all - both)) / (all * all * Math.max(1, all - 1));
  }
  if (!spread) return { ratio: 1, low: 1, high: 1, clear: 0 };
  const at = more / spread, off = 1 / Math.sqrt(spread);
  return { ratio: Math.exp(at), low: Math.exp(at - off), high: Math.exp(at + off), clear: -more / Math.sqrt(spread) };
}

/** A wave that a team did not live to see counts as so many times its full health */
const FALLEN = 2;
/** Without it, a run that lost next to nothing would count for more than all others */
const LEAST = 0.05;
/** How hard it was: the health that an average wave up to the limit has cost, as a logarithm. 0.1 more is 10 % more. */
export const strain = (r: Course, until: number): number => {
  const survived = r.lost.slice(0, Math.min(until, r.wave - 1));
  return Math.log((survived.reduce((a, b) => a + b, 0) + FALLEN * (until - survived.length)) / until + LEAST);
};

/**
 * How many runs it takes until the mean of these differences is off by no more than `within`, judged by how much the first ones scatter. Their
 * mean must not matter here: going on until a difference looks clear finds differences that are not there.
 */
export const enough = (differences: readonly number[], within: number): number =>
  Math.max(differences.length, Math.ceil((error(differences) / within) ** 2 * differences.length));
