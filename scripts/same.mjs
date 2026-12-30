// npm run same: does the simulation still do exactly the same as in origin/main? For whoever makes it quicker.
// Plays 52 games with computer players on both and compares digests of all state and events. `-- --ticks 20000` plays longer.
// Of the first games that are different it says the step, the field, and what was there before and after.
// Whatever changes a rule or a number is different, and that is no mistake.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compare, textOfDifference } from 'couchgames-check/check';
import { ROOT, tool } from './tool.mjs';

/** So many games are looked at closely: the first difference is what matters, and one change of a rule is in all of them */
const PARTS = 4, SHOWN = 5, TOOL = 'tools/strategies/same.ts', OUT = join(ROOT, 'dist-same'), main = join(OUT, 'main');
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
const [one, two] = [await play('before'), await play('after')].map((all) => all.map((line) => JSON.parse(line)));
const other = two.map((after, i) => ({ after, block: after.blocks.findIndex((b, n) => b !== one[i].blocks[n]), shorter: one[i].blocks.length > after.blocks.length })).filter((o) => o.block >= 0 || o.shorter);
if (other.length) {
  console.log(`${other.length} of ${two.length} games are different from origin/main:`);
  const [before, after] = await Promise.all(['before', 'after'].map((out) => import(pathToFileURL(join(OUT, out, 'server.mjs')).href)));
  for (const [n, { after: { name, blocks, end }, block }] of other.entries()) {
    if (n >= SHOWN) { console.log(`"${name}": different as well, ${end}`); continue; }
    // Up to the block before it everything is the same, so nobody has to look at that
    const from = (block < 0 ? blocks.length : block) * after.BLOCK, game = after.cases.findIndex((c) => c.name === name);
    const difference = await compare(before.subject, after.subject, { game: 'rotbox', version: 'origin/main', seed: 0, steps: from + after.BLOCK, setup: { game, from }, inputs: [] });
    console.log(difference ? textOfDifference(name, difference, from + after.BLOCK, 'origin/main', 'here') : `"${name}": only its length is another one, ${end}`);
  }
} else console.log(`All ${two.length} games are exactly the same as in origin/main.`);
rmSync(OUT, { recursive: true, force: true });
process.exit(other.length ? 1 : 0);
