import { expect, it } from 'vitest';
import { Pace, type Line } from '../../../src/net/shared/pace';

const limits = { hz: 60, bytes: 60_000, busy: [3, 6], apart: 4 };
/** How many states are sent in this many steps */
function run(pace: Pace, from: number, steps: number, bytes: number, load = 0, line: Line | ((step: number) => Line) = { backlog: 0, age: 5 }, least = 1): number {
  let sent = 0;
  for (let step = from; step < from + steps; step++) if (pace.due(step, load, typeof line === 'function' ? line(step) : line, least)) { pace.sent(step, bytes); sent++; }
  return sent;
}

it('with every step while there is little to say, less often the more it is', () => {
  expect([500, 1500, 2500, 90_000].map((bytes) => run(new Pace(limits), 0, 600, bytes))).toEqual([600, 300, 200, 150]);
  expect(run(new Pace(limits), 0, 600, 500, 0, { backlog: 0, age: 5 }, 3)).toBe(200);
});

it('a busy machine sends less, and more only once there is room for that', () => {
  const pace = new Pace(limits);
  expect([run(pace, 0, 600, 500, 0), run(pace, 600, 600, 500, 3), run(pace, 1200, 600, 500, 6)]).toEqual([600, 300, 200]);
  expect(run(pace, 1800, 600, 500, 2.8)).toBe(300);
  expect(run(pace, 2400, 600, 500, 2)).toBeGreaterThan(590);
});

it('whoever is behind gets less until it is over, a line that is only long does not count, and nothing is made up for', () => {
  const far = { backlog: 0, age: 40 };
  expect(run(new Pace(limits), 0, 600, 500, 0, far)).toBe(600);
  const pace = new Pace(limits);
  run(pace, 0, 60, 500);
  expect(run(pace, 60, 60, 500, 0, { backlog: 0, age: 20 })).toBe(30);
  expect(run(pace, 120, 60, 500, 0, { backlog: 0, age: 60 })).toBe(15);
  expect(run(pace, 180, 60, 500, 0, { backlog: 20_000, age: 5 })).toBe(30);
  expect(run(pace, 240, 60, 500, 0, { backlog: 1e6, age: 5 })).toBe(0);
  expect([run(pace, 300, 1, 500), run(pace, 301, 60, 500)]).toEqual([1, 60]);
});
