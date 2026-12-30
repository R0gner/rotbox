import { describe, expect, it } from 'vitest';
import { quantile } from 'couchgames-sdk/net';
import { LINES, lag, mean, type By, type LineName } from './lag';

/** ms. What tools/net/lag.ts says is lower, this leaves room for the few runs and the steps of 17 ms */
const SERVER: Record<LineName, { hits: number; shots: number; running: number }> = {
  steady: { hits: 50, shots: 84, running: 0.01 },
  usual: { hits: 84, shots: 134, running: 0.3 },
  bad: { hits: 100, shots: 184, running: 1 },
};
/** A page alone, and another page in the same network. There are two players then, with more zombies between them, which alone makes it 17 ms more */
const ALONE = { hits: 34, shots: 0, running: 0.01 }, NEAR = { hits: 67, shots: 84, running: 0.3 };

describe('Online play answers quickly', () => {
  it.each<[By, LineName, typeof ALONE]>([
    ...(Object.keys(LINES) as LineName[]).map((name): [By, LineName, typeof ALONE] => ['server', name, SERVER[name]]), ['me', 'usual', ALONE], ['page', 'usual', NEAR], ['page', 'bad', { ...NEAR, running: 0.5 }],
  ])('%s computes, with this line to the server: %s', (by, name, most) => {
    const { hits, shots, running, waiting } = lag(LINES[name], { runs: 8, seconds: 30, by });
    expect(hits.length).toBeGreaterThan(20);
    expect(quantile(hits, 0.5), 'from the visible hit until the zombie is gone').toBeLessThanOrEqual(most.hits);
    if (shots.length) expect(quantile(shots, 0.5), 'from the pressed button until others see the shot').toBeLessThanOrEqual(most.shots);
    expect(mean(running), 'corrections of somebody who runs').toBeLessThanOrEqual(most.running);
    expect(mean(waiting), 'inputs that wait for the next step').toBeLessThanOrEqual(1.5);
    // Minutes of play, on a machine that may have other things to do
  }, 90_000);
});
