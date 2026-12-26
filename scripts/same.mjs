// npm run same: does the simulation still do exactly the same as in origin/main? For whoever makes it quicker.
// Plays 52 games with computer players on both and compares digests of all state and events. `-- --ticks 20000` plays longer.
// Whatever changes a rule or a number is different, and that is no mistake.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tool } from './tool.mjs';

const PARTS = 4, TOOL = 'tools/strategies/same.ts', OUT = join(ROOT, 'dist-same'), main = join(OUT, 'main');
const run = (command, args, cwd = ROOT) => execFileSync(command, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
const build = (entry, out) => run(process.execPath, [tool('vite'), 'build', '--ssr', entry, '--outDir', join(OUT, out), '--logLevel', 'error']);
const play = (out) => Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((done, failed) => {
  const child = spawn(process.execPath, [join(OUT, out, 'server.mjs'), '--part', `${i + 1}/${PARTS}`, ...process.argv.slice(2)], { stdio: ['ignore', 'pipe', 'inherit'] }), said = [];
  child.stdout.on('data', (d) => said.push(d));
  child.on('close', (code) => (code ? failed(new Error(`${out} has ended (${code})`)) : done(Buffer.concat(said).toString().split('\n').filter(Boolean))));
}))).then((parts) => parts.flat());

rmSync(OUT, { recursive: true, force: true });
mkdirSync(main, { recursive: true });
run('git', ['archive', '--output', join(OUT, 'main.tar'), 'origin/main', 'src', 'tools/strategies', 'tests/memory.mjs', 'tests/e2e/ports.mjs']);
run('tar', ['-xf', '../main.tar'], main);
// Both play the same games, also if this is what has changed
copyFileSync(join(ROOT, TOOL), join(main, TOOL));
build(join(main, TOOL), 'before');
build(TOOL, 'after');
const before = await play('before'), after = await play('after'), other = after.filter((line, i) => line !== before[i]);
rmSync(OUT, { recursive: true, force: true });
console.log(other.length ? `${other.length} of ${after.length} games are different from origin/main:\n${other.join('\n')}` : `All ${after.length} games are exactly the same as in origin/main.`);
process.exit(other.length ? 1 : 0);
