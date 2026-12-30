import { expect, it, vi } from 'vitest';
import type { Renderer } from '../../src/render/renderer';
import { SUPPLY } from '../../src/sim/content';
import { Sim, TICK } from '../../src/sim/sim';

vi.mock('pixi.js', () => import('../../tools/check/pixi'));
vi.stubGlobal('location', { search: '?lang=en' });
await import('../../src/render/renderer');          // first: it takes the looks, and they take it
const { drawSupply } = await import('../../src/render/looks/supply');

it.each([true, false])('the plane of a supply drop flies evenly, online: %s', (online) => {
  const sim = new Sim(1, 5), ways: number[] = [], plane = { x: 0 }, shadow = {}, nobody = { put: () => {} };
  const r = { time: 0, passed: 0, part: 1, atlas: { extra: { planeShadow: shadow } }, glow: nobody, lights: nobody, shadows: nobody, fxBatch: { put: (tex: unknown, x: number) => { if (tex === shadow) plane.x = x; } }, emit: () => {} };
  sim.replica = online;
  let acc = 0, last = NaN;
  // A step of the rules here, the time of the picture itself online
  sim.drop = { x: 500, y: 400, t: SUPPLY.fall - 3 };
  for (let n = 0; n < 100; n++) {
    acc += 1 / 144;
    if (online) sim.drop.t -= 1 / 144;
    else while (acc >= TICK) { acc -= TICK; sim.drop.t -= TICK; }
    r.part = acc / TICK;
    drawSupply(r as unknown as Renderer, sim);
    if (n) ways.push(plane.x - last);
    last = plane.x;
  }
  expect(Math.min(...ways)).toBeCloseTo(900 / 144, 3);
  expect(Math.max(...ways)).toBeCloseTo(900 / 144, 3);
});
