// npm run measure -- <options of tools/strategies/waves.ts>: plays the runs on machines of GitHub and prints the report.
//   npm run measure -- --skills hard --within 0.5 --compare
// --compare plays the same seeds with origin/main as well and prints both and the difference.
// --within 0.5 plays as many as it takes until the difference is off by no more than half a wave, at most --runs of them, 800 without it.
// With --theme it is the yard of origin/main, whatever the theme is. --json prints the runs instead.
// What has been played before with the same simulation and the same options is not played again.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { committed, failures, finished, gh, git, push, start, stop } from './github.mjs';
import { LIMIT, fits, minutes, runsOf } from './plan-measure.mjs';

const args = process.argv.slice(2), compare = args.includes('--compare'), json = args.includes('--json');
const options = args.filter((a) => a !== '--compare' && a !== '--json'), said = options.join(' ');
if (compare && json) stop('--json and --compare do not go together.');
if (!compare && options.includes('--within')) stop('--within is about a difference, so it needs --compare.');
if (!fits(said)) stop('Options are those of tools/strategies/waves.ts, without files and without those that share the runs.');
const { all, one } = minutes(said, compare ? 2 : 1);
if (one > LIMIT) stop(`A machine would play for up to ${one} minutes, and GitHub stops it after ${LIMIT}. Fewer --runs, or one of the --skills at a time.`);
const commit = await committed();
if (!(await git('branch', '--remotes', '--contains', commit))) await push();
const base = compare ? await git('rev-parse', 'origin/main') : '';
console.log(`${options.includes('--within') ? `At most ${runsOf(said)} runs, up to` : 'About'} ${all} minutes, if nobody else needs the machines and nothing was played before.`);

// A theme is measured against the yard: main may not have it yet, and if it has, both sides would be the same place
const theme = options.indexOf('--theme'), yard = compare && theme >= 0 ? options.toSpliced(theme, 2).join(' ') : '';
// Always the workflow of main: what a run there keeps in the cache is there for everybody, on a branch only for that branch
const id = await start('measure.yml', 'main', { commit, base, options: said, 'base-options': yard }), run = await finished(id);
if (run.conclusion !== 'success') { console.log(await failures(id)); stop(`\nNothing measured, run ${id}: ${run.conclusion}.`); }
const folder = mkdtempSync(join(tmpdir(), 'rotbox-measure-'));
try {
  await gh('run', 'download', String(id), '--name', 'result', '--dir', folder);
  if (!json) console.log(`${commit.slice(0, 7)}${base ? ` against origin/main, ${base.slice(0, 7)}${yard ? ', in the yard there' : ''}` : ''}`);
  process.stdout.write(readFileSync(join(folder, json ? 'runs.jsonl' : 'summary.txt'), 'utf8'));
} finally { rmSync(folder, { recursive: true }); }
