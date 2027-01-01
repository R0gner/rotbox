// npm run measure -- <options of tools/strategies/waves.ts>: plays the runs on up to 8 machines of GitHub and prints the report.
//   npm run measure -- --runs 800 --skills hard --compare
// --compare plays the same seeds with origin/main as well and prints both and the difference.
// With --theme it is the yard of origin/main, whatever the theme is. --json prints the runs instead.
// What has been measured before with the same simulation and the same options is not played again.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const shown = `${commit.slice(0, 7)}${base ? ` against origin/main, ${base.slice(0, 7)}` : ''}`;

/** Plays this on GitHub and gives back what of the result is asked for: runs.jsonl or summary.txt */
async function play(of, against, options, file) {
  // Always the workflow of main: what a run there keeps in the cache is there for everybody, on a branch only for that branch
  const id = await start('measure.yml', 'main', { commit: of, base: against, options: options.join(' ') }), run = await finished(id);
  if (run.conclusion !== 'success') { console.log(await failures(id)); stop(`\nNothing measured, run ${id}: ${run.conclusion}.`); }
  const folder = mkdtempSync(join(tmpdir(), 'rotbox-measure-'));
  try {
    await gh('run', 'download', String(id), '--name', 'result', '--dir', folder);
    return readFileSync(join(folder, file), 'utf8');
  } finally { rmSync(folder, { recursive: true }); }
}

const theme = options.indexOf('--theme');
if (compare && theme >= 0) {
  // A theme is measured against the yard: main may not have it yet, and if it has, both sides would be the same place. One after the other.
  const yard = options.toSpliced(theme, 2), here = await play(commit, '', options, 'runs.jsonl'), there = await play(base, '', yard, 'runs.jsonl');
  const folder = mkdtempSync(join(tmpdir(), 'rotbox-measure-')), from = join(folder, 'here.jsonl'), against = join(folder, 'there.jsonl');
  try {
    writeFileSync(from, here); writeFileSync(against, there);
    execFileSync('npx', ['vite', 'build', '--ssr', 'tools/strategies/waves.ts', '--outDir', 'dist-waves', '--logLevel', 'error'], { stdio: 'inherit' });
    console.log(`${shown}, in the yard there`);
    process.stdout.write(execFileSync('node', ['dist-waves/server.mjs', ...options, '--from', from, '--against', against], { encoding: 'utf8', maxBuffer: 2 ** 26 }));
  } finally { rmSync(folder, { recursive: true }); }
} else {
  const result = await play(commit, base, options, json ? 'runs.jsonl' : 'summary.txt');
  if (!json) console.log(shown);
  process.stdout.write(result);
}
