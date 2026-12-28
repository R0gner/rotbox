import { expect, it } from 'vitest';
import { Line, row } from '../../../src/net/shared/line';
import { RoundTrip } from '../../../src/net/shared/roundtrip';

it('a line takes half of the ping for each way, shakes, holds everything up now and then and keeps the order', () => {
  const steady = new Line({ ping: 20 });
  expect([0, 5, 100].map((t) => steady.arrival(t))).toEqual([10, 15, 110]);
  const line = new Line({ ping: 20, jitter: 10, stall: 100, every: 1000 }, row(3)), at = Array.from({ length: 300 }, (_, i) => line.arrival(i * 10));
  expect(at).toEqual([...at].sort((a, b) => a - b));
  at.forEach((t, i) => { expect(t - i * 10).toBeGreaterThanOrEqual(10); expect(t % 1000).toBeGreaterThanOrEqual(100); });
  expect(Math.max(...at.map((t, i) => t - i * 10))).toBeGreaterThan(80);
  expect([row(5)(), row(5)()]).toEqual([row(5)(), row(5)()]);
});

it('the way there and back follows what is measured, and the first time counts completely', () => {
  const trip = new RoundTrip(0.05);
  expect(trip.seconds).toBe(0.05);
  trip.add(1, 1.2);
  expect(trip.seconds).toBeCloseTo(0.2);
  for (let i = 0; i < 40; i++) trip.add(i, i + 0.1);
  expect(trip.seconds).toBeCloseTo(0.1, 2);
  trip.again();
  trip.add(0, 9);
  expect(trip.seconds).toBe(1); // no longer than that
  trip.reset();
  expect(trip.seconds).toBe(0.05);
});
