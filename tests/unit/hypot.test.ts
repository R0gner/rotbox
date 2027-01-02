import { expect, test } from 'vitest';
import { hypot } from '../../src/sim/hypot';
import { Rng } from '../../src/sim/rng';

test('hypot() is Math.hypot() to the last bit, so nothing that is decided by a distance changes', () => {
  const rng = new Rng(7), single = new Float32Array(2), wrong: number[][] = [];
  const same = (x: number, y: number) => { if (!Object.is(hypot(x, y), Math.hypot(x, y))) wrong.push([x, y]); };
  for (let i = 0; i < 200_000; i++) {
    // From what is left of a calculation to further than the field is wide, and as rough as the arrays of the zombies have it
    const size = 10 ** rng.range(-14, 4), x = rng.range(-size, size), y = rng.range(-1, 1) * (i % 2 ? size : 2400);
    same(x, y);
    single.set([x, y]);
    same(single[0]!, single[1]!);
  }
  for (const [x, y] of [[0, 0], [-0, 0], [-0, -0], [3, -4], [5, 5], [-5, 5], [0, -7], [7, 0], [1e-300, 1e-300], [1e300, 1e300]] as const) same(x, y);
  expect(wrong).toEqual([]);
});
