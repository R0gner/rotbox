// npm run test:changed: the quick tests for what is different from origin/main, committed or not: types, the unit tests that
// matter, and the browser tests that were changed themselves. `npm run test:remote` runs the others that matter on GitHub.
// `npm run test:changed -- --browser` runs all browser tests that matter here, for whoever cannot use GitHub.
// `npm run test:changed -- --list` only says which.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { affected } from '../tests/e2e/affected.mjs';
import { KEEP, available, endWithParent, need } from '../tests/memory.mjs';
import { ROOT, tool } from './tool.mjs';

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const [base] = git('merge-base', 'origin/main', 'HEAD');
const files = [...new Set([...git('diff', '--name-only', '--no-renames', base), ...git('ls-files', '--others', '--exclude-standard')])];
if (!files.length) { console.log('Nothing is different from origin/main.'); process.exit(0); }

/** These read files from the disk, so nobody can tell from their imports what matters to them. They are quick. */
const READERS = ['affected', 'atlas', 'effects', 'i18n', 'icons', 'music', 'style', 'viewport'].map((n) => `tests/unit/${n}.test.ts`);
/** What every unit test depends on */
const everything = files.filter((f) => /^(package(-lock)?\.json|vite(st)?\.config\.ts|tsconfig\.json)$/.test(f));
const code = files.filter((f) => /\.(ts|mjs)$/.test(f) && existsSync(join(ROOT, f)));
// The threads of this test are not imported
if (code.some((f) => /^tests\/unit\/play/.test(f))) code.push('tests/unit/bots.test.ts');
// Its games are no code, and what stands in for Pixi is imported by nobody
if (files.some((f) => /^(tests\/plays|tools\/check)\//.test(f))) code.push('tests/unit/steady.test.ts');
// It builds the server and starts it, instead of importing it
if (code.some((f) => /^(server|src\/net)\//.test(f))) code.push('tests/unit/process.test.ts');

const specs = readdirSync(join(ROOT, 'tests/e2e')).flatMap((f) => /^(.*)\.spec\.ts$/.exec(f)?.[1] ?? []);
const { run: matter, unknown } = affected(files, specs), run = process.argv.includes('--browser') ? matter : matter.filter((s) => files.includes(`tests/e2e/${s}.spec.ts`));
const remote = matter.filter((s) => !run.includes(s)), left = specs.filter((s) => !matter.includes(s));

console.log(`${files.length} files are different from origin/main.`);
console.log(everything.length ? `Unit tests: all, because of ${everything.join(', ')}` : 'Unit tests: those that import something that has changed, and those that read files. Left out: the others.');
const names = (list) => (list.length === specs.length ? 'all' : list.join(', ') || 'none'), why = unknown.length ? `, because of ${unknown.join(', ')}` : '';
console.log(`Browser tests: ${names(run)}${remote.length ? '' : why}`);
if (remote.length) console.log(`Not here, but they matter: ${names(remote)}${why}\nCommit and run them on GitHub: npm run test:remote. Here: npm run test:changed -- --browser.`);
if (left.length) console.log(`Left out: ${left.join(', ')}\nGitHub runs all of them after every merge and before every release, and with npm run test:remote -- --all.`);
if (process.argv.includes('--list')) process.exit(0);

endWithParent();
/** quiet: what it says comes in one piece */
function start(script, args, quiet) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: ROOT, stdio: ['ignore', quiet ? 'pipe' : 'inherit', quiet ? 'pipe' : 'inherit'] }), said = [];
    child.stdout?.on('data', (d) => said.push(d));
    child.stderr?.on('data', (d) => said.push(d));
    child.on('close', (code) => { if (quiet) process.stdout.write(Buffer.concat(said)); done(code ?? 1); });
  });
}
const units = Promise.all([
  start(tool('tsc', 'typescript'), ['--noEmit'], true),
  start(tool('vitest'), everything.length ? ['run'] : ['related', '--run', ...new Set([...code, ...READERS])], true),
]);
const browser = () => start(tool('playwright', '@playwright/test'), ['test', ...run.map((s) => `/${s}.spec.ts`), '--reporter=list'], false);
if (run.length && available() < KEEP + need('unit') + need('browser')) {
  console.log('Little memory is available: first the unit tests, then the browser tests.');
  await units;
}
const codes = run.length ? (([seen, ours]) => [...ours, seen])(await Promise.all([browser(), units])) : await units;
const bad = ['types', 'unit tests', 'browser tests'].filter((_, i) => codes[i]);
console.log(bad.length ? `Failed: ${bad.join(', ')}` : `All of these passed.${remote.length ? ' The other browser tests that matter: npm run test:remote.' : ''}`);
process.exit(bad.length ? 1 : 0);
