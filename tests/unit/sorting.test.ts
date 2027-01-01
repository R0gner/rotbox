/** Whose controller is whose after the page was loaded again */
import { describe, expect, it, vi } from 'vitest';
import type { Device, Pad } from '../../src/input';

vi.stubGlobal('location', { search: '?lang=en' });
const { Awaited } = await import('../../src/input'), { Sorting } = await import('../../src/sorting');

const XBOX = 'Xbox', PS = 'DualSense', KEYS = { id: 'kb1' } as Device;
const pad = (index: number, make: string): Pad => ({ id: `pad${index}`, make, fresh: null, button: () => 'Y' }) as unknown as Pad;

/** makes: the controllers of everybody before, null: the keyboard. now: what the browser shows after loading */
function table(makes: (string | null)[], now: Pad[]) {
  const seats: Device[] = makes.map((m, i) => (m === null ? KEYS : new Awaited(`pad${i}`, m, `P${i}`))), sorting = new Sorting(() => seats, (i, p) => { seats[i] = p; });
  const step = (heard = true) => sorting.step(now.filter((p) => !seats.includes(p)), heard);
  const press = (p: Pad, key = 'A', heard = true) => { (p as { fresh: string | null }).fresh = key; step(heard); (p as { fresh: string | null }).fresh = null; };
  return { seats, sorting, step, press, now };
}

describe('after the page was loaded again', () => {
  it('two different controllers are recognised, whatever their numbers are', () => {
    const a = pad(0, PS), b = pad(1, XBOX), { seats, sorting, step } = table([XBOX, PS], [a, b]);
    expect(sorting.now).toBeNull();
    step();
    expect(seats).toEqual([b, a]);
  });
  it('a browser that shows a controller only once it is pressed: the others wait for theirs', () => {
    const a = pad(0, PS), b = pad(1, XBOX), { seats, step, now } = table([XBOX, PS], [a]);
    step();
    expect(seats[1]).toBe(a);
    expect(seats[0]).toBeInstanceOf(Awaited);
    now.push(b); step();
    expect(seats[0]).toBe(b);
  });
  it('whoever has the only controller is never asked, and gets it at once or with a press', () => {
    const a = pad(3, PS), b = pad(1, XBOX), one = table([null, XBOX], [a]);
    expect(one.sorting.now).toBeNull();
    one.step();
    expect(one.seats[1], 'another kind: only after a press').toBeInstanceOf(Awaited);
    one.press(a);
    expect(one.seats).toEqual([KEYS, a]);
    const twins = table([XBOX], [b, pad(2, XBOX)]);
    twins.step();
    expect(twins.seats[0]).toBeInstanceOf(Awaited);
    twins.press(b);
    expect(twins.seats[0]).toBe(b);
    const old = table([''], [a]);
    old.step();
    expect(old.seats[0], 'saved by an older version').toBe(a);
  });
  it('the same kind: one after the other, and the last one gets what is left', () => {
    const [a, b, c] = [pad(0, XBOX), pad(1, XBOX), pad(2, XBOX)] as const, { seats, sorting, step, press } = table([XBOX, XBOX, XBOX], [a, b, c]);
    step();
    expect(sorting.now).toBe(0);
    press(b, 'A', false);
    expect(sorting.now, 'too early').toBe(0);
    for (const key of ['Left', 'Y']) press(b, key);
    expect(sorting.now, 'says nothing').toBe(0);
    press(b);
    expect([seats[0], sorting.now, sorting.done]).toEqual([b, 1, [0]]);
    press(c);
    expect(seats).toEqual([b, c, a]);
    expect(sorting.now).toBeNull();
  });
  it('only those who cannot be told apart are asked, and not with the controller that is known', () => {
    const a = pad(0, XBOX), b = pad(1, PS), c = pad(2, XBOX), { seats, sorting, press } = table([PS, XBOX, XBOX], [a, b, c]);
    expect(sorting.now).toBe(1);
    press(b);
    expect([seats[0], sorting.now]).toEqual([b, 1]);
    press(c);
    expect(seats).toEqual([b, c, a]);
  });
  it('nobody knows the kinds: all are asked, and the last one is not guessed', () => {
    const a = pad(0, ''), b = pad(1, ''), { sorting, press } = table(['', ''], [a, b]);
    press(a);
    expect(sorting.now).toBe(1);
  });
  it('whoever is not here is left out and may come later, asking again begins from the start', () => {
    const a = pad(0, XBOX), b = pad(1, XBOX), { seats, sorting, press } = table([XBOX, XBOX], [a, b]);
    press(a);
    expect(seats, 'the second one got the rest').toEqual([a, b]);
    sorting.again((i, back) => { seats[i] = back; });
    expect([sorting.now, sorting.done]).toEqual([0, []]);
    sorting.skip();
    press(a);
    expect(seats[1]).toBe(a);
    expect(sorting.now).toBeNull();
    press(b);
    expect(seats).toEqual([b, a]);
  });
});
