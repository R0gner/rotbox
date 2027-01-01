// For .github/workflows/measure.yml: under which names results are kept, and who plays what.
// node scripts/plan-measure.mjs keys    COMMIT, BASE, OPTIONS, BASE_OPTIONS -> commit-key, base-key
// node scripts/plan-measure.mjs share   and COMMIT_KEY, BASE_KEY, RUNS, files with what is there -> jobs, runs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { ROOT } from './tool.mjs';

/** So many play at once, `max-parallel` in measure.yml: the whole organization shares 20 machines, and a complete test run needs 11 */
export const MACHINES = 5;
/** One for each of their threads. They take their runs from one list. */
export const PROCESSES = 4;
/** What a machine plays at a time, in minutes. Small, so that none is still busy when the others are done long ago, but it takes most of a minute until it plays. */
const PIECE = 6;
/** GitHub starts no more than 256 */
const MOST_JOBS = 40;
/** With --within: so many runs say how much the results scatter, and that says how many it takes */
export const FIRST = 100;

/** Options end up in a command line, so only what waves.ts needs: names, numbers and lists */
export const fits = (options) => /^[\w.,=:+\- ]*$/.test(options) && !/--(part|from|against|json|skip|processes|worker|need)\b/.test(options);
/** [name, value] in an order of their own */
export function given(options) {
  const words = options.split(' ').filter(Boolean), found = [];
  words.forEach((word, i) => { if (/^--[a-z]/.test(word)) found.push([word, /^--[a-z]/.test(words[i + 1] ?? '--x') ? '' : words[i + 1]]); });
  return found.sort(([a], [b]) => (a < b ? -1 : 1));
}
const value = (options, name) => given(options).find(([n]) => n === name)?.[1];
/** What decides on a single run. Left out is what only changes the report, and how many there are: the first hundred of 400 are the same as of 100. */
export const played = (options) => given(options).filter(([name]) => !['--waves', '--runs', '--within'].includes(name));
/** trees: what the runs depend on. Two commits with the same simulation have the same results. */
export const key = (trees, options) => `runs-${createHash('sha256').update(JSON.stringify([trees, played(options)])).digest('hex').slice(0, 32)}`;

const SKILLS = ['easy', 'normal', 'hard'];
const skillsOf = (options) => value(options, '--skills')?.split(',').filter((s) => SKILLS.includes(s)) ?? SKILLS;
/** How many runs are asked for. With --within that is the most there can be. */
export const runsOf = (options) => Number(value(options, '--runs') ?? (value(options, '--within') ? 800 : 48));

/** Minutes that a machine needs for one run of a single computer player, the slowest there was on 2027-01-01. Four of them took eight times as long. */
const TAKES = { easy: 0.01, normal: 0.04, hard: 0.115 };
/** Late waves take the longest: to wave 30 it is 63 % of what it is to 40, to 20 a third */
const SOONER = 1.6;
/** Minutes of one machine for these runs */
export const work = (options, runs) => runs * skillsOf(options).reduce((n, s) => n + TAKES[s], 0) * Number(value(options, '--team') ?? 1) ** 1.5 * (Number(value(options, '--until') ?? 40) / 40) ** SOONER;

/** How many runs of each skill are in there without a gap, from the first one on. What came after a gap is played again. */
export function complete(lines, options) {
  const first = Number(value(options, '--first') ?? 1000), there = new Set(lines.filter(Boolean).map((l) => { const { skill, seed } = JSON.parse(l); return `${skill} ${seed}`; }));
  let n = 0;
  while (skillsOf(options).every((s) => there.has(`${s} ${first + n * 7919}`))) n++;
  return n;
}
/** sides: [{ sha, key, options, kept }]. What is missing until there are so many runs, in pieces: each job is a machine that plays part `part` of `of`. */
export function share(sides, runs) {
  return sides.flatMap(({ sha, key, options, kept = 0 }) => {
    const missing = (runs - kept) * skillsOf(options).length;
    if (missing <= 0) return [];
    const of = Math.min(MOST_JOBS / sides.length, Math.ceil(missing / PROCESSES), Math.max(1, Math.ceil(work(options, runs - kept) / PIECE)));
    return Array.from({ length: of }, (_, i) => ({ sha, key, options, skip: kept, runs, part: i + 1, of }));
  });
}

/** Minutes after which GitHub stops a machine, `timeout-minutes` in measure.yml */
export const LIMIT = 120;
/** How long it takes from the first machine to the last one, if nobody else needs them, and what the longest of them has to play. sides: 2 to compare */
export function minutes(options, sides) {
  const jobs = share(Array.from({ length: sides }, (_, i) => ({ sha: `${i}`, key: `${i}`, options })), runsOf(options)), all = work(options, runsOf(options)) * sides;
  return { all: Math.ceil(all / Math.min(MACHINES, jobs.length || 1) + jobs.length / MACHINES), one: Math.ceil(all / (jobs.length || 1)) };
}

/** What a run of waves.ts is made of. The simulation imports nothing from outside of its folder, tests/unit/measure.test.ts looks. */
const PATHS = ['src/sim', 'tools/strategies', 'package-lock.json'];
if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { COMMIT, BASE, OPTIONS = '', BASE_OPTIONS, COMMIT_KEY, BASE_KEY, RUNS } = process.env, theirs = BASE_OPTIONS || OPTIONS;
  for (const options of [OPTIONS, theirs]) if (!fits(options)) throw new Error('These are no options of tools/strategies/waves.ts');
  const name = (commit, options) => key(execFileSync('git', ['rev-parse', ...PATHS.map((p) => `${commit}:${p}`)], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean), options);
  if (process.argv[2] === 'keys') {
    for (const sha of [COMMIT, BASE]) if (sha && !/^[0-9a-f]{40}$/.test(sha)) throw new Error(`${sha} is no commit`);
    console.log(`commit-key=${name(COMMIT, OPTIONS)}`);
    console.log(`base-key=${BASE ? name(BASE, theirs) : ''}`);
  }
  if (process.argv[2] === 'share') {
    const sides = [{ sha: COMMIT, key: COMMIT_KEY, options: OPTIONS }, { sha: BASE, key: BASE_KEY, options: theirs }].filter((s, i) => s.key && !(i && s.key === COMMIT_KEY));
    for (const s of sides) { const file = `measured/${s.key}.jsonl`; s.kept = existsSync(file) ? complete(readFileSync(file, 'utf8').split('\n'), s.options) : 0; }
    // What is there already is never less than what is asked for first
    const runs = RUNS ? Math.min(Number(RUNS), runsOf(OPTIONS)) : value(OPTIONS, '--within') && BASE_KEY ? Math.min(FIRST, runsOf(OPTIONS)) : runsOf(OPTIONS);
    console.log(`runs=${runs}`);
    console.log(`jobs=${JSON.stringify(share(sides, runs))}`);
  }
}
