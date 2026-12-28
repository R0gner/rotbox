import { describe, expect, it } from 'vitest';
import { quantile } from '../../src/net/shared/quantile';
import { LINES, lag, mean, type LineName } from './lag';

/** ms. What tools/net/lag.ts says is lower, this leaves room for the few runs and the steps of 17 ms */
const MOST: Record<LineName, { hits: number; shots: number; running: number }> = {
  steady: { hits: 50, shots: 84, running: 0.01 },
  usual: { hits: 84, shots: 134, running: 0.3 },
  bad: { hits: 100, shots: 184, running: 1 },
};

describe('Online play over the server answers quickly', () => {
  it.each(Object.keys(LINES) as LineName[])('on this line: %s', (name) => {
    const { hits, shots, running, waiting } = lag(LINES[name], { runs: 8, seconds: 30 }), most = MOST[name];
    expect(hits.length).toBeGreaterThan(20);
    expect(quantile(hits, 0.5), 'from the visible hit until the zombie is gone').toBeLessThanOrEqual(most.hits);
    expect(quantile(shots, 0.5), 'from the pressed button until others see the shot').toBeLessThanOrEqual(most.shots);
    expect(mean(running), 'corrections of somebody who runs').toBeLessThanOrEqual(most.running);
    expect(mean(waiting), 'inputs that wait on the server').toBeLessThanOrEqual(1.5);
  });
});
