/** Barrels and the loot runner on the field. */
import { expect, test, type Page } from '@playwright/test';
import { draws, frames, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));
test.use({ viewport: { width: 900, height: 520 } });

/** A wave for one player in which nothing comes by itself, with everything but the field hidden */
async function start(page: Page): Promise<void> {
  await draws(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.mode)).toBe('game');
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.god = true; s.arrivals = []; s.loot = 0; s.toSpawn = 1e6; s.spawnStep = () => {}; s.map.solid.fill(0); s.barrels = []; s.zn = 0;
    p.x = p.px = 1000; p.y = p.py = 800; p.face = 0;
  });
  await page.addStyleTag({ content: 'body > :not(#stage) { visibility: hidden !important }' });
}
/** How many pixels of this part of the picture have changed clearly */
async function changed(page: Page, clip: { x: number; y: number; width: number; height: number }, act: () => Promise<void>): Promise<number> {
  const take = async () => (await page.screenshot({ clip })).toString('base64');
  const before = await take();
  await act();
  return page.evaluate(async ([a, b]) => {
    const [x, y] = await Promise.all([a!, b!].map(async (data) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      return g.getImageData(0, 0, c.width, c.height).data;
    }));
    let n = 0;
    for (let i = 0; i < x!.length; i += 4) if (Math.abs(x![i]! - y![i]!) + Math.abs(x![i + 1]! - y![i + 1]!) + Math.abs(x![i + 2]! - y![i + 2]!) > 120) n++;
    return n;
  }, [before, await take()]);
}

test('barrels of all kinds are drawn, and what they do', async ({ page }) => {
  await start(page);
  await frames(page, 8);
  const middle = { x: 300, y: 60, width: 500, height: 400 };
  const seen = await changed(page, middle, async () => {
    await page.evaluate(() => {
      const s = (window as any).__ROTBOX__.sim;
      s.barrels = ['fire', 'ice', 'volt'].map((kind, n) => ({ x: 1070 + n * 70, y: 720, hp: 12, kind }));
      s.spawnZombie(6, 1100, 860, 0);
      s.zstun[0] = 60; s.zrot[0] = 0;
    });
    await frames(page, 8);
  });
  expect(seen).toBeGreaterThan(600);
  await shot(page, 'field');
  const set = (kind: string) => page.evaluate((k) => {
    const s = (window as any).__ROTBOX__.sim;
    s.zn = 0; s.barrels = [{ x: 1190, y: 800, hp: 12, kind: k }];
    for (const [x, y] of [[1130, 760], [1150, 850], [1230, 740], [1260, 830], [1330, 790]]) { s.spawnZombie(0, x, y, 0); s.zhp[s.zn - 1] = s.zmax[s.zn - 1] = 1e6; }
  }, kind);
  const go = () => page.evaluate(() => { (window as any).__ROTBOX__.sim.barrels[0].hp = 0; });
  await set('volt');
  await go();
  await expect.poll(() => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; return [...s.zhp.slice(0, s.zn)].some((hp: number) => hp < 1e6); })).toBe(true);
  await frames(page, 2);
  await shot(page, 'field-volt');
  await set('ice');
  await go();
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.sim.zchill[0] > 0)).toBe(true);
  await page.waitForTimeout(350);
  await shot(page, 'field-ice');
});

test('a loot runner out of sight has a mark at the edge', async ({ page }) => {
  await start(page);
  await frames(page, 8);
  const marked = await changed(page, { x: 840, y: 160, width: 60, height: 200 }, async () => {
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.spawnZombie(6, 1900, 800, 0); s.zstun[0] = 60; });
    await frames(page, 8);
  });
  expect(marked).toBeGreaterThan(200);
  await shot(page, 'field-mark');
});
