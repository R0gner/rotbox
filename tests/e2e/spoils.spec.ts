import { expect, test, type Page } from '@playwright/test';
import { draws, fakePads, frames, press, seats, shot, startLocal, startRun, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

/** Wave 5 without anybody in it. far: how far to the right a present lies, and some coins that nobody gets */
const afterBoss = (page: Page, far: number, over = true) => page.evaluate(([d, end]) => {
  const s = (window as any).__ROTBOX__.sim, p = s.players[0];
  s.wave = 5; s.arrivals = []; s.loot = 0; s.barrels = []; s.map.solid.fill(0); s.zn = 0; s.bossPending = false; s.spawnStep = () => {};
  s.players.forEach((o: any, i: number) => { o.x = o.px = 700; o.y = o.py = 500 + i * 40; });
  s.trophies = [{ x: p.x + (d as number), y: p.y }];
  for (let i = 0; i < 4; i++) s.coins.push({ id: 900 + i, x: 1900 + i * 30, y: 1100, px: 1900 + i * 30, py: 1100, vx: 0, vy: 0, value: 2, age: 1, pull: false });
  s.toSpawn = end ? 0 : 1e6;
}, [far, over] as const);
const left = (page: Page) => page.locator('#left');

test('the time to collect is counted down, then the shop opens as always', async ({ page }) => {
  await startRun(page);
  await afterBoss(page, 600);
  await expect(left(page)).toHaveText(/^Collect: \d+ s$/);
  await expect(page.locator('#banner')).toContainText('Pick up what is left!');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.claim = 1; });
  await expect(left(page)).toHaveText('Cleared!');
  await expect(page.locator('#banner i')).toHaveText('4 coins left lying and lost');
  await expect.poll(async () => (await state(page)).phase).toBe('shop');
});

test('with four players in a small window neither the countdown nor the news covers a panel', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 360 });
  await fakePads(page, 4);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await seats(page);
  for (let i = 0; i < 4; i++) if (await page.locator('#slots .slot.on').count() < 4) await press(page, i, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(4);
  await startLocal(page);
  await afterBoss(page, 0);
  await expect(page.locator('#feed .award')).toContainText(/ gets /);
  await expect(page.locator('#feed .award img')).toBeVisible();
  await expect(left(page)).toHaveText(/^Collect: \d+ s$/);
  await clear(page);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true });
  test('both can be read next to the player and the buttons', async ({ page }) => {
    await page.goto('/?seed=5');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await startLocal(page);
    await expect(page.locator('#thumbs')).toBeVisible();
    await afterBoss(page, 0);
    await expect(page.locator('#feed .award')).toBeVisible();
    await expect(left(page)).toHaveText(/^Collect: \d+ s$/);
    await clear(page);
  });
});

/** Big enough, inside of the window, and on top of nothing else */
async function clear(page: Page): Promise<void> {
  await page.waitForTimeout(400);
  const seen = await page.evaluate(() => {
    const box = (e: Element) => { const { left: l, right: r, top: t, bottom: b } = e.getBoundingClientRect(); return { l, r, t, b }; };
    const others = [...document.querySelectorAll('#players .pl, #thumbs button')].filter((e) => (e as HTMLElement).checkVisibility()).map(box), mine = [document.querySelector('#left')!, document.querySelector('#feed .award')!];
    const boxes = mine.map(box), meet = (a: typeof boxes[0], b: typeof boxes[0]) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    return {
      boxes: [...boxes, ...others], sizes: mine.map((e) => parseFloat(getComputedStyle(e).fontSize)), inside: boxes.every((b) => b.l >= 0 && b.t >= 0 && b.r <= innerWidth && b.b <= innerHeight), others: others.length,
      met: boxes.flatMap((b) => others.filter((o) => meet(b, o))).length + Number(meet(boxes[0]!, boxes[1]!)),
    };
  });
  expect(seen, JSON.stringify(seen.boxes)).toMatchObject({ inside: true, met: 0 });
  expect(seen.others).toBeGreaterThan(0);
  for (const size of seen.sizes) expect(size).toBeGreaterThanOrEqual(14);
}

test.describe('with a picture', () => {
  test.use({ viewport: { width: 900, height: 520 } });
  test('the present is drawn, and marked at the edge when it is out of sight', async ({ page }) => {
    await draws(page);
    await startRun(page);
    /** How violet a part of the picture is */
    const violet = async (x: number, width: number) => {
      const png = (await page.screenshot({ clip: { x, y: 120, width, height: 260 } })).toString('base64');
      return page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 2]! > 170 && d[i + 2]! > d[i + 1]! + 50) n++;
        return n;
      }, png);
    };
    await afterBoss(page, 150, false);
    await frames(page, 8);
    await shot(page, 'present');
    expect(await violet(480, 260)).toBeGreaterThan(200);
    await page.evaluate(() => { (window as any).__ROTBOX__.sim.trophies = []; });
    await frames(page, 8);
    const none = await violet(840, 60);
    await afterBoss(page, 1100, false);
    await frames(page, 8);
    await shot(page, 'present-mark');
    expect(await violet(840, 60)).toBeGreaterThan(none + 150);
    await afterBoss(page, 0);
    await expect(page.locator('#feed .award')).toBeVisible();
    await page.waitForTimeout(2600);
    await shot(page, 'present-claim');
  });
});
