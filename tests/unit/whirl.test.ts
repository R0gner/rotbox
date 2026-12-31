import { describe, expect, it } from 'vitest';
import { GATHER, STREAM, counted, gathering, risesAt, streaming, type Point } from '../../src/whirl';

const middle: Point = { x: 960, y: 560 }, far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const starts: Point[] = [{ x: 40, y: 1000 }, { x: 1800, y: 90 }, { x: 960, y: 200 }, { x: 990, y: 570 }, { x: 960, y: 560 }];

describe('the coins at the end of a wave', () => {
  for (const rate of [60, 144]) it(`fly into the middle without a jump and never back, at ${rate} pictures per second`, () => {
    for (const from of starts) for (const seed of [0, 0.4, 0.99]) {
      let last = gathering(from, middle, 0, seed, 40), way = far(last, middle);
      expect(last).toEqual(from);
      const outside = way > 120;
      for (let t = 0; t < 1.9; t += 1 / rate) {
        const at = gathering(from, middle, t, seed, 40), now = far(at, middle);
        expect(far(at, last) * rate, `${JSON.stringify(from)} after ${t}`).toBeLessThan(4200);
        if (outside) expect(now).toBeLessThanOrEqual(way + 0.01);
        last = at; way = now;
      }
      expect(way).toBeLessThan(95);
    }
  });
  it('are all there before the shop opens after 2.2 seconds, however many they are', () => {
    for (const many of [1, 2, 12, 60]) expect(risesAt(many - 1, many) + GATHER.fly).toBeLessThan(1.8);
    expect(risesAt(3, 4)).toBeLessThan(risesAt(80, 90));
  });
  it('stream from where they turned to where the number stands, within 0.8 seconds', () => {
    expect(STREAM.spread + STREAM.fly).toBeLessThan(0.8);
    const from = { x: 1000, y: 600 }, to = { x: 300, y: 80 };
    expect(far(streaming(from, middle, to, 0), from)).toBeLessThan(0.01);
    expect(far(streaming(from, middle, to, 1), to)).toBeLessThan(0.01);
  });
  it('are counted as they arrive, and whoever has less by now sees that at once', () => {
    expect([0, 0.5, 0.99, 1].map((share) => counted(40, 70.4, share))).toEqual([40, 55, 70, 70.4]);
    expect(counted(40, 12, 0.3)).toBe(12);
  });
});
