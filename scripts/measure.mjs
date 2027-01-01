// npm run measure -- <options of tools/strategies/waves.ts>: plays the runs on up to 8 machines of GitHub and prints the report.
//   npm run measure -- --runs 800 --skills hard --compare
// --compare plays the same seeds with origin/main as well and prints both and the difference. --json prints the runs instead.
// What has been measured before with the same simulation and the same options is not played again.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { committed, failures, finished, gh, git, push, start, stop } from './github.mjs';
import { LIMIT, fits, minutes } from './plan-measure.mjs';

const args = process.argv.slice(2), compare = args.includes('--compare'), json = args.includes('--json');
const options = args.filter((a) => a !== '--compare' && a !== '--json');
if (compare && json) stop('--json and --compare do not go together.');
if (!fits(options.join(' '))) stop('Options are those of tools/strategies/waves.ts, without files and --part.');
const long = minutes(options.join(' '), compare ? 2 : 1);
if (long > LIMIT) stop(`This takes up to ${long} minutes for each machine, and GitHub stops them after ${LIMIT}. Fewer --runs, or one of the --skills at a time.`);
const commit = await committed();
if (!(await git('branch', '--remotes', '--contains', commit))) await push();
const base = compare ? await git('rev-parse', 'origin/main') : '';
// Always the workflow of main: what a run there keeps in the cache is there for everybody, on a branch only for that branch
const id = await start('measure.yml', 'main', { commit, base, options: options.join(' ') });
const run = await finished(id);
if (run.conclusion !== 'success') { console.log(await failures(id)); stop(`\nNothing measured, run ${id}: ${run.conclusion}.`); }
const folder = mkdtempSync(join(tmpdir(), 'rotbox-measure-'));
try {
  await gh('run', 'download', String(id), '--name', 'result', '--dir', folder);
  if (!json) console.log(`${commit.slice(0, 7)}${base ? ` against origin/main, ${base.slice(0, 7)}` : ''}`);
  process.stdout.write(readFileSync(join(folder, json ? 'runs.jsonl' : 'summary.txt'), 'utf8'));
} finally { rmSync(folder, { recursive: true }); }
