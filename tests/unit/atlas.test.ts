import { describe, expect, it, vi } from 'vitest';
import { pack } from '../../src/render/pack';

interface Frame { x: number; y: number; w: number; h: number }
const frames: Frame[] = [];
const canvas = { width: 0, height: 0, getContext: () => pen };
const sheet = { update: () => {}, resize: (w: number, h: number) => { canvas.width = w; canvas.height = h; } };
/** The texture may get no higher than 4096. This is where a quarter of it is still free, enough to think about it in peace. */
const HIGHEST = 3072;
// All of Pixi in one file: reading its thousand single ones takes up to half a minute on a busy machine
vi.mock('pixi.js', async () => ({
  ...(await vi.importActual<object>('../../node_modules/pixi.js/dist/pixi.mjs')),
  Rectangle: class { constructor(public x: number, public y: number, public w: number, public h: number) {} },
  Texture: class { source = sheet; static from = () => new this({}); constructor({ frame }: { frame?: Frame }) { if (frame) frames.push((this.frame = frame)); } frame?: Frame; },
}));
/** Takes every call and every value, and draws nothing */
const pen: object = new Proxy(() => pen, { get: () => pen, set: () => true });

it('all graphics fit onto the atlas next to each other', async () => {
  vi.stubGlobal('document', { createElement: () => canvas, documentElement: {}, querySelectorAll: () => [] });
  vi.stubGlobal('location', { search: '?lang=en' });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  const { LONGEST, buildAtlas } = await import('../../src/render/atlas');
  buildAtlas(); // throws when it is full
  expect(frames.length).toBeGreaterThan(100);
  expect(canvas.width).toBe(LONGEST);
  const overlap = (a: Frame, b: Frame) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  expect(frames.filter((f, i) => f.x + f.w > canvas.width || f.y + f.h > canvas.height || frames.some((o, k) => k > i && overlap(f, o)))).toEqual([]);
  const used = frames.reduce((n, f) => n + f.w * f.h, 0) / (canvas.width * canvas.height);
  const report = `The atlas is ${canvas.height} of ${LONGEST} high (${Math.round((canvas.width * canvas.height * 4) / 2 ** 20)} MB), ${frames.length} pictures cover ${Math.round(used * 100)} % of that`;
  console.info(report);
  expect(canvas.height, `${report}. Draw large and soft pictures smaller, or cut off empty borders.`).toBeLessThanOrEqual(HIGHEST);
  expect(used, `${report}. Too much of it stays empty.`).toBeGreaterThan(0.6);
});

describe('Packing', () => {
  it('leaves hardly anything empty, in whatever order they come', () => {
    const sizes = Array.from({ length: 300 }, (_, i) => ({ w: 20 + ((i * 37) % 180), h: 10 + ((i * 53) % 120) }));
    const { at, height } = pack(sizes, 1024), area = sizes.reduce((n, s) => n + s.w * s.h, 0);
    expect(area / (1024 * height)).toBeGreaterThan(0.85);
    expect(at.every((p, i) => p.x >= 0 && p.x + sizes[i]!.w <= 1024 && p.y + sizes[i]!.h <= height)).toBe(true);
    expect(pack([...sizes].reverse(), 1024).height).toBe(height);
  });
});
