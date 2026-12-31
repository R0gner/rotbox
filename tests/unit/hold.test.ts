import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { Hold, HOLD, SETTLE, Settling } = await import('../../src/hold');

/** Holds a button for so many pictures of this length. Says after how many it was enough. */
function heldFor(hold: InstanceType<typeof Hold>, frames: number, ms: number): number | null {
  for (let n = 1; n <= frames; n++) if (hold.step(true, ms) === 'done') return n;
  return null;
}

describe('what begins for everybody is held', () => {
  it('takes 0.6 seconds, at every number of pictures per second', () => {
    expect(HOLD.all).toBe(600);
    for (const rate of [30, 60, 75, 144]) {
      const n = heldFor(new Hold(), 1000, 1000 / rate)!;
      expect(Math.abs(n * (1000 / rate) - HOLD.all), `${rate} pictures`).toBeLessThanOrEqual(1000 / rate + 0.001);
    }
  });
  it('does nothing when it is let go too early, however often', () => {
    for (let press = 0; press < 20; press++) {
      const hold = new Hold();
      expect(heldFor(hold, 5, 16)).toBe(null);
      expect(hold.step(false, 16)).toBe('short');
    }
  });
  it('fills from nothing to all of it', () => {
    const hold = new Hold();
    expect(hold.share).toBe(0);
    heldFor(hold, 6, 50);
    expect(hold.share).toBeCloseTo(0.5);
    heldFor(hold, 6, 50);
    expect(hold.share).toBe(1);
  });
  it('is not over because a picture hangs, and never goes backwards', () => {
    const hold = new Hold();
    expect(hold.step(true, 5000)).toBe('on');
    const before = hold.share;
    hold.step(true, -20);
    expect(hold.share).toBe(before);
  });
  it('is quicker for ready in the shop', () => {
    expect(heldFor(new Hold(HOLD.own), 100, 50)).toBe(8);
  });
});

describe('a pointer waits for what has only just come or moved', () => {
  it('counts from the first picture on, and again after a move', () => {
    const s = new Settling();
    expect(s.isOver(0)).toBe(false);
    s.look('10 20', 1000);
    expect(s.isOver(1000 + SETTLE - 1)).toBe(false);
    s.look('10 20', 1400);
    expect(s.isOver(1000 + SETTLE)).toBe(true);
    s.look('10 64', 1600);
    expect(s.isOver(1601)).toBe(false);
    expect(s.isOver(1600 + SETTLE)).toBe(true);
  });
  it('counts again on another page, even if everything is at the same place', () => {
    const s = new Settling();
    s.look('10 20', 0);
    s.reset();
    expect(s.isOver(5000)).toBe(false);
    s.look('10 20', 5000);
    expect(s.isOver(5001)).toBe(false);
  });
});
