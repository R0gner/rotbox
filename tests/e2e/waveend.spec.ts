import { expect, test, type Page } from '@playwright/test';
import { fakePads, frames, startRun, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

/** Nobody is left in wave 3, and so many coins lie around */
const end = (page: Page, coins: number) => page.evaluate((n) => {
  const s = (window as any).__ROTBOX__.sim, p = s.players[0];
  s.wave = 3; s.arrivals = []; s.spawnStep = () => {}; s.map.solid.fill(0); s.barrels = []; s.zn = 0; s.toSpawn = 0;
  p.x = p.px = 700; p.y = p.py = 500; p.money = 100;
  for (let i = 0; i < n; i++) { const x = 1000 + (i % 8) * 30, y = 400 + Math.floor(i / 8) * 50; s.coins.push({ id: 900 + i, x, y, px: x, py: y, vx: 0, vy: 0, value: 2, age: 1, pull: false }); }
}, coins);
const phase = (page: Page) => expect.poll(async () => (await state(page)).phase);

test('the band says it, the coins turn in the middle, and the number in the shop counts up to what is there', async ({ page }) => {
  await startRun(page);
  await end(page, 24);
  await expect(page.locator('#band b')).toHaveText('Wave 3 survived');
  await expect(page.locator('#whirl')).toBeVisible();
  await phase(page).toBe('shop');
  await expect(page.locator('#whirl')).toBeHidden();
  const money = Math.floor((await state(page)).players[0].money);
  expect(money).toBeGreaterThan(100);
  await expect(page.locator('.col > header .coins')).toContainText(String(money));
  await expect(page.locator('body')).not.toHaveClass(/shop-(in|out)/);
});

test('without coins the band alone leads into the shop', async ({ page }) => {
  await startRun(page);
  await end(page, 0);
  await expect(page.locator('#band b')).toHaveText('Wave 3 survived');
  await expect(page.locator('#band span')).toHaveCount(0);
  await phase(page).toBe('shop');
  await expect(page.locator('#shop .col')).toBeInViewport({ ratio: 1 });
});

test('whoever goes on hammering a button when the shop opens buys nothing', async ({ page }) => {
  await fakePads(page);
  await startRun(page);
  await end(page, 24);
  // Inside of the page: on a busy machine the panels would stand before the next command arrives
  const bought = await page.evaluate(async () => {
    const r = (window as any).__ROTBOX__, frame = () => new Promise<number>(requestAnimationFrame), key = (type: string) => document.activeElement!.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }));
    let since = 0;
    for (let n = 0; ; n++) {
      key(n % 2 ? 'keyup' : 'keydown');
      const now = await frame();
      if (r.sim.phase === 'shop') { since ||= now; if (now - since > 400) break; }
    }
    key('keyup');
    return { sold: r.sim.players[0].offers.filter((o: any) => o.sold).length, ready: r.sim.players[0].ready };
  });
  // A weapon would ask first which one goes for it
  await expect(page.locator('.swap')).toHaveCount(0);
  expect(bought).toEqual({ sold: 0, ready: false });
  // Afterwards it buys as always
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.money = 900; p.offers = [{ kind: 'item', id: 'vest', rarity: 1, price: 30, sold: false }]; });
  await page.waitForTimeout(700);
  await frames(page);
  await page.keyboard.press('Space', { delay: 60 });
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.sim.players[0].offers.filter((o: any) => o.sold).length)).toBeGreaterThan(0);
});

test('reduced motion: no whirl, the shop is just there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startRun(page);
  await end(page, 24);
  await expect(page.locator('#band b')).toHaveText('Wave 3 survived');
  await expect(page.locator('#whirl')).toBeHidden();
  await phase(page).toBe('shop');
  await expect(page.locator('body')).not.toHaveClass(/shop-in/);
});
