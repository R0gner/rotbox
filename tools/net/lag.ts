/**
 * How long online play takes to answer over the server, on three lines. Limits for it: tests/unit/lag.test.ts.
 *   npx vite build --ssr tools/net/lag.ts --outDir dist-lag --logLevel error && node dist-lag/server.mjs --runs 14 --line usual
 * --slow: with 30 pictures per second. --near: with 3 ms, to a page in the same network
 */
import { quantile as share } from '../../src/net/shared/quantile';
import { LINES, lag, mean, type LineName } from '../../tests/unit/lag';
import { arg, simulation } from '../strategies/options';

const runs = Number(arg('runs', '14')), only = arg('line', '');
await simulation();
for (const name of Object.keys(LINES) as LineName[]) {
  if (only && only !== name) continue;
  const { hits, shots, offsets, running, waiting } = lag({ ...LINES[name], ...(process.argv.includes('--near') && { ping: 3 }) }, { runs, slow: process.argv.includes('--slow') });
  const say = (what: string, v: number[], digits = 0) => console.log(`${name.padEnd(7)}${what.padEnd(28)} median ${share(v, 0.5).toFixed(digits)}, 90 % ${share(v, 0.9).toFixed(digits)}, 99 % ${share(v, 0.99).toFixed(digits)}, most ${share(v, 1).toFixed(digits)}, mean ${mean(v).toFixed(2)} of ${v.length}`);
  say('hit until gone', hits);
  say('button until others see it', shots);
  say('correction in a fight', offsets, 1);
  say('correction while running', running, 1);
  say('inputs waiting', waiting);
}
