// For .github/workflows/measure.yml: under which names results are kept, and who plays what.
// node scripts/plan-measure.mjs keys    COMMIT, BASE, OPTIONS -> commit-key, base-key
// node scripts/plan-measure.mjs share   and COMMIT_KEY, BASE_KEY, COMMIT_KEPT, BASE_KEPT -> jobs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { ROOT } from './tool.mjs';

/** All runs of this account share 20 machines, and a complete test run needs 11 */
const MACHINES = 8;
/** One for each of their threads, the workflow starts as many */
export const PROCESSES = 4;
/** Every machine takes half a minute until it starts playing */
const RUNS_EACH = 8;

/** Options end up in a command line, so only what waves.ts needs: names, numbers and lists */
export const fits = (options) => /^[\w.,=:+\- ]*$/.test(options) && !/--(part|from|against|json)\b/.test(options);
/** [name, value] in an order of their own. What only changes the report is left out. */
export function played(options) {
  const words = options.split(' ').filter(Boolean), found = [];
  words.forEach((word, i) => { if (/^--[a-z]/.test(word)) found.push([word, /^--[a-z]/.test(words[i + 1] ?? '--x') ? '' : words[i + 1]]); });
  return found.filter(([name]) => name !== '--waves').sort(([a], [b]) => (a < b ? -1 : 1));
}
/** trees: what the runs depend on. Two commits with the same simulation have the same results. */
export const key = (trees, options) => `measured-${createHash('sha256').update(JSON.stringify([trees, played(options)])).digest('hex').slice(0, 32)}`;

/** sides: what still has to be played. Each job is a machine that plays the parts from `first` on, PROCESSES of them. */
export function share(sides, options) {
  const value = (name) => played(options).find(([n]) => n === name)?.[1];
  const runs = Number(value('--runs') ?? 48) * (value('--skills')?.split(',').length ?? 3);
  const each = Math.min(Math.floor(MACHINES / Math.max(1, sides.length)), Math.max(1, Math.ceil(runs / RUNS_EACH)));
  return sides.flatMap(({ sha, key }) => Array.from({ length: each }, (_, i) => ({ sha, key, first: i * PROCESSES + 1, of: each * PROCESSES })));
}

/** Minutes after which GitHub stops a machine, `timeout-minutes` in measure.yml */
export const LIMIT = 120;
/** Minutes that a machine needs for one run of a single computer player, the slowest there was on 2027-01-01. Four of them took eight times as long. */
const TAKES = { easy: 0.01, normal: 0.04, hard: 0.115 };
/** How many minutes the slowest machine will need, so that nobody waits for what GitHub stops in the end. sides: 2 to compare */
export function minutes(options, sides) {
  const value = (name) => played(options).find(([n]) => n === name)?.[1], skills = value('--skills')?.split(',') ?? Object.keys(TAKES);
  const machines = share(Array.from({ length: sides }, (_, i) => ({ sha: `${i}`, key: `${i}` })), options).length / sides;
  return Math.ceil(((Number(value('--runs') ?? 48) / machines) * skills.reduce((n, s) => n + (TAKES[s] ?? 0), 0)) * Number(value('--team') ?? 1) ** 1.5);
}

/** What a run of waves.ts is made of. The simulation imports nothing from outside of its folder, tests/unit/measure.test.ts looks. */
const PATHS = ['src/sim', 'tools/strategies', 'package-lock.json'];
if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const { COMMIT, BASE, OPTIONS = '', COMMIT_KEY, BASE_KEY, COMMIT_KEPT, BASE_KEPT } = process.env;
  if (!fits(OPTIONS)) throw new Error('These are no options of tools/strategies/waves.ts');
  const name = (commit) => key(execFileSync('git', ['rev-parse', ...PATHS.map((p) => `${commit}:${p}`)], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean), OPTIONS);
  if (process.argv[2] === 'keys') {
    for (const sha of [COMMIT, BASE]) if (sha && !/^[0-9a-f]{40}$/.test(sha)) throw new Error(`${sha} is no commit`);
    console.log(`commit-key=${name(COMMIT)}`);
    console.log(`base-key=${BASE ? name(BASE) : ''}`);
  }
  if (process.argv[2] === 'share') {
    const sides = [{ sha: COMMIT, key: COMMIT_KEY, kept: COMMIT_KEPT }, { sha: BASE, key: BASE_KEY, kept: BASE_KEPT }];
    console.log(`jobs=${JSON.stringify(share(sides.filter((s, i) => s.key && s.kept !== 'true' && !(i && s.key === COMMIT_KEY)), OPTIONS))}`);
  }
}
