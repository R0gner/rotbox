/**
 * How long online play takes to answer on three lines. Limits for it: tests/unit/lag.test.ts.
 *   npx vite build --ssr tools/net/lag.ts --outDir dist-lag --logLevel error && node dist-lag/server.mjs --runs 14 --line usual
 * --slow: with 30 pictures per second. --by me: this page computes and is alone. --by page: another page in the same network does, with two players and more zombies, compare it with itself
 */
import { quantile as share } from 'couchgames-sdk/net';
import { LINES, lag, mean, type By, type LineName } from '../../tests/unit/lag';
import { arg, simulation } from '../strategies/options';

const runs = Number(arg('runs', '14')), only = arg('line', ''), by = arg('by', 'server') as By;
await simulation();
for (const name of Object.keys(LINES) as LineName[]) {
  if (only && only !== name) continue;
  const { hits, shots, offsets, running, waiting } = lag(LINES[name], { runs, by, slow: process.argv.includes('--slow') });
  const say = (what: string, v: number[], digits = 0) => v.length && console.log(`${name.padEnd(7)}${what.padEnd(28)} median ${share(v, 0.5).toFixed(digits)}, 90 % ${share(v, 0.9).toFixed(digits)}, 99 % ${share(v, 0.99).toFixed(digits)}, most ${share(v, 1).toFixed(digits)}, mean ${mean(v).toFixed(2)} of ${v.length}`);
  say('hit until gone', hits);
  say('button until others see it', shots);
  say('correction in a fight', offsets, 1);
  say('correction while running', running, 1);
  say('inputs waiting', waiting);
}
