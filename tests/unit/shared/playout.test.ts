import { expect, it } from 'vitest';
import { Playout } from '../../../src/net/shared/playout';

const STEP = 1 / 60;
/** States every `apart` steps that take `way` seconds. Returns the moments on screen and the delays. */
function run(clock: Playout, steps: number, apart: number, way: (t: number) => number, from = 0) {
  const mail: { at: number; time: number }[] = [], shown: number[] = [], delay: number[] = [];
  let last = 0;
  for (let i = from; i < from + steps; i++) {
    const t = i * STEP;
    if (i % apart === 0) mail.push({ time: t, at: (last = Math.max(last, t + way(t))) });
    while (mail.length && mail[0]!.at <= t + 1e-9) { const { time } = mail.shift()!; if (shown.length || from) clock.arrive(time, t); else clock.start(time, t); if (!shown.length) shown.push(clock.shown); }
    if (!shown.length) continue;
    shown.push(clock.advance(STEP, t));
    delay.push(clock.delay);
  }
  return { shown, delay };
}
const steps = (shown: number[]) => shown.slice(1).map((s, i) => s - shown[i]!);

it('on a steady line it is one interval in the past, whatever the interval, and moves evenly', () => {
  for (const apart of [1, 2, 3]) {
    const { shown, delay } = run(new Playout(3 * STEP), 600, apart, () => 0.05);
    expect(delay.at(-1)).toBeCloseTo(apart * STEP + 0.004, 3);
    for (const d of steps(shown.slice(300))) expect(d).toBeCloseTo(STEP, 3);
  }
});

it('on a line that shakes it is further in the past, but it does not wait for a hiccup', () => {
  const shaky = run(new Playout(STEP), 900, 1, (t) => 0.02 + 0.04 * Math.abs(Math.sin(t * 777)));
  expect(shaky.delay.at(-1)).toBeGreaterThan(0.04);
  expect(shaky.delay.at(-1)).toBeLessThan(0.08);
  const hiccup = run(new Playout(STEP), 900, 1, (t) => 0.02 + Math.max(0, 0.12 - (t % 3)));
  expect(Math.max(...hiccup.delay.slice(300))).toBeLessThan(0.05);
});

it('comes back down after a bad time, and never runs backwards', () => {
  const clock = new Playout(STEP), bad = run(clock, 300, 1, (t) => 0.02 + (Math.floor(t * 10) % 2 ? 0.1 : 0));
  expect(bad.delay.at(-1)).toBeGreaterThan(0.08);
  const good = run(clock, 300, 1, () => 0.02, 300);
  expect(good.delay.at(-1)).toBeLessThan(0.03);
  for (const d of [...steps(bad.shown), ...steps(good.shown)]) expect(d).toBeGreaterThanOrEqual(0);
});

it('stands still where the last state is, and hurries afterwards instead of jumping', () => {
  const { shown } = run(new Playout(STEP), 240, 1, (t) => 0.02 + (t > 2 && t < 2.2 ? 2.2 - t : 0)), moved = steps(shown);
  expect(moved.some((d) => d === 0)).toBe(true);
  expect(Math.max(...moved)).toBeLessThanOrEqual(3 * STEP + 1e-9);
  expect(3.98 - shown.at(-1)!).toBeLessThan(0.055);
});

it('a game that stands still changes nothing about the delay', () => {
  const clock = new Playout(STEP);
  run(clock, 300, 1, (t) => 0.02 + 0.03 * Math.abs(Math.sin(t * 777)));
  const { delay } = clock;
  for (let i = 0; i < 60; i++) { clock.arrive(5 + i * 0.2, 5 + i * 0.3, false); clock.advance(STEP, 5 + i * 0.3, true); }
  expect(clock.delay).toBe(delay);
});
