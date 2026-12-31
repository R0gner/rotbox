import { describe, expect, it } from 'vitest';
import { BACK, EDGE, Fade, type Area } from '../../src/behind';
import { KeyCaps, NEW_KEYS } from '../../src/keycaps';

const block: Area = { l: 400, t: 640, r: 640, b: 706 }, at = (x: number, y: number, r = 20) => [{ x, y, r }];

describe('what lies over the field fades while somebody is behind it', () => {
  it('goes in the same picture in which they touch it, from every side, and not for anybody next to it', () => {
    for (const spots of [at(500, 670), at(500, 621), at(381, 670), at(659, 670), [...at(0, 0), ...at(500, 670)]]) expect(new Fade().step(block, spots, 16)).toBe(true);
    for (const spots of [[], at(500, 619), at(379, 670), at(661, 670)]) expect(new Fade().step(block, spots, 16)).toBe(false);
  });
  it('comes back once they have been out for a while', () => {
    const fade = new Fade();
    fade.step(block, at(500, 670), 16);
    let ms = 0;
    while (fade.step(block, at(500, 300), 16)) ms += 16;
    expect(ms).toBeGreaterThan(BACK - 32);
    expect(ms).toBeLessThanOrEqual(BACK);
  });
  it('never flickers for somebody who walks along its edge', () => {
    const fade = new Fade();
    let changes = 0, was = false;
    for (let i = 0; i < 600; i++) {
      const on = fade.step(block, at(500, 620 + Math.sin(i / 3) * EDGE * 0.9), 16);
      if (on !== was) changes++;
      was = on;
    }
    expect(changes).toBe(1);
  });
});

describe('the keys below the pictures', () => {
  it('are there in the whole first wave', () => {
    const caps = new KeyCaps();
    for (const now of [0, 9, 40, 90]) expect(caps.shown('0.0', 'pistolRT', now, true)).toBe(true);
    expect(caps.shown('0.0', 'pistolRT', 91, false)).toBe(false);
  });
  it('come back for ten seconds with something new, or on another button, only at this place', () => {
    const caps = new KeyCaps(), both = (now: number, a: string, b: string) => [caps.shown('0.0', a, now, false), caps.shown('0.1', b, now, false)];
    both(0, 'pistolRT', 'batLT');
    expect(both(NEW_KEYS, 'pistolRT', 'batLT')).toEqual([false, false]);
    expect(both(50, 'smgRT', 'batLT')).toEqual([true, false]);
    expect(both(50 + NEW_KEYS - 0.1, 'smgRT', 'batLT')).toEqual([true, false]);
    expect(both(50 + NEW_KEYS, 'smgRT', 'batLT')).toEqual([false, false]);
    expect(both(70, 'smgSpace', 'batLT')).toEqual([true, false]);
  });
  it('begin again with a new run, whose clock begins at zero', () => {
    const caps = new KeyCaps();
    caps.shown('0.0', 'pistolRT', 500, false);
    expect(caps.shown('0.0', 'pistolRT', 600, false)).toBe(false);
    expect(caps.shown('0.0', 'pistolRT', 3, false)).toBe(true);
  });
});
