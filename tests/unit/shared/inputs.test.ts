import { describe, expect, it } from 'vitest';
import { InputQueue, type InputKind } from '../../../src/net/shared/inputs';

interface Input { x: number; b: number }
const kind: InputKind<Input> = { buttons: (i) => [i.b], press: (i, [b]) => ({ ...i, b: b! }), still: (i) => !i.x };
const open = () => new InputQueue(kind);
const go: Input = { x: 1, b: 0 };

/** One input per step, which arrive when `on` says so. Returns what was given out for each step. */
function play(q: InputQueue<Input>, steps: number, input: (seq: number) => Input, on: (step: number) => boolean = () => true, from = 1): (Input | null)[] {
  const way: number[] = [], out: (Input | null)[] = [];
  for (let i = 0; i < steps; i++) {
    way.push(from + i);
    if (on(i)) for (const seq of way.splice(0)) q.add(seq, input(seq));
    out.push(q.next());
  }
  return out;
}

describe('Waiting inputs', () => {
  it('are used one by one on a steady line, and none of them waits', () => {
    const q = open(), out = play(q, 50, (seq) => ({ x: seq, b: 0 }));
    expect(out.map((i) => i!.x)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect([q.ack, q.length]).toEqual([50, 0]);
  });

  it('nothing is there before the first one, and older ones than the newest are ignored', () => {
    const q = open();
    expect(q.next()).toBeNull();
    expect([q.add(5, go), q.add(5, go), q.add(4, go)]).toEqual([true, false, false]);
    expect([q.next(), q.ack]).toEqual([go, 5]);
  });

  it('a hiccup in the middle of a walk leaves nothing behind that waits, and as many steps are made as inputs were sent', () => {
    const q = open(), hole = (i: number) => i < 100 || i >= 107;
    const out = play(q, 200, () => go, hole);
    expect(out.every((i) => i!.x === 1)).toBe(true);
    expect([q.ack, q.length]).toEqual([200, 0]);
  });

  it('whoever stands still and sets off during a hiccup loses nothing at once, and what waits is gone after a second', () => {
    const q = open(), out: number[] = [], inputs = (seq: number) => (seq > 102 ? go : { x: 0, b: 0 });
    const hole = (i: number) => i < 100 || i >= 107;
    const way: number[] = [];
    let most = 0;
    for (let i = 0; i < 175; i++) {
      way.push(i + 1);
      if (hole(i)) for (const seq of way.splice(0)) q.add(seq, inputs(seq));
      out.push(q.next()!.x);
      most = Math.max(most, q.length);
    }
    expect(most).toBeGreaterThan(2);
    expect(q.length).toBe(0);
    expect(out.lastIndexOf(0)).toBeLessThan(108);
  });

  it('on a line that shakes they wait as long as it takes for most of them, not longer', () => {
    const q = open(), out: number[] = [];
    // Every third step nothing comes, and two the step after
    play(q, 300, () => go, (i) => i % 3 !== 0);
    const lengths = play(q, 60, () => go, (i) => i % 3 !== 0, 301).map(() => q.length);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(2);
    // And the ones that turn all the time are nearly all used
    const turn = open();
    for (const i of play(turn, 300, (seq) => ({ x: seq, b: 0 }), (k) => k % 3 !== 0).slice(150)) out.push(i!.x);
    expect(new Set(out).size).toBeGreaterThan(out.length * 0.9);
  });

  it('a device that has lost time itself is heard again right away', () => {
    const q = open();
    play(q, 100, () => go);
    for (let i = 0; i < 12; i++) q.next(); // nothing was calculated there for so long, so nothing comes later either
    const out = play(q, 30, (seq) => ({ x: seq, b: 0 }), () => true, 101);
    expect(out.slice(-20).map((i) => i!.x)).toEqual(Array.from({ length: 20 }, (_, i) => 111 + i));
  });

  it('after a long silence nothing is replaced any more', () => {
    const q = open();
    play(q, 10, () => go);
    for (let i = 0; i < 500; i++) q.next();
    expect(q.ack).toBeLessThan(40);
  });

  it('cleared, they are all used up without any effect. Another connection may count from the beginning.', () => {
    const q = open();
    for (let i = 1; i < 6; i++) q.add(i, { x: 1, b: 1 });
    q.clear();
    expect([q.ack, q.length, q.next()]).toEqual([5, 0, null]);
    q.reset();
    expect([q.add(1, go), q.next()]).toEqual([true, go]);
  });
});

describe('Buttons', () => {
  /** How often the button goes down in what was given out */
  const presses = (out: (Input | null)[]) => out.filter((i, n) => i && i.b & 1 && !((out[n - 1]?.b ?? 0) & 1)).length;
  const hiccups: [string, (i: number) => boolean][] = [
    ['a steady line', () => true], ['a line that shakes', (i) => i % 4 !== 0], ['short hiccups', (i) => i % 40 > 6], ['long ones', (i) => i % 90 > 17],
  ];
  it.each(hiccups)('none that is pressed gets lost: %s', (_, on) => {
    for (const x of [0, 1]) for (const [every, held] of [[23, 1], [31, 3], [47, 20]] as const) {
      const input = (seq: number): Input => ({ x, b: seq > 5 && seq < 850 && seq % every < held ? 1 : 0 });
      const out = play(open(), 900, input, on), pressed = presses(Array.from({ length: 900 }, (_, i) => input(i + 1)));
      expect(presses(out), `${x} ${every} ${held}`).toBeGreaterThanOrEqual(pressed);
      expect(out.at(-1)!.b).toBe(0);
    }
  });

  it('let go and pressed again in inputs that came too late is still two presses', () => {
    const q = open();
    play(q, 20, () => ({ x: 1, b: 1 }));
    const out = play(q, 30, (seq) => ({ x: 1, b: seq === 23 ? 0 : 1 }), (i) => i > 6, 21);
    expect(presses([{ x: 1, b: 1 }, ...out])).toBe(2);
  });
});
