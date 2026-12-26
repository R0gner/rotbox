import { expect, test, type Page } from '@playwright/test';
import { draws, shot, startRun } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));
test.use({ viewport: { width: 1000, height: 600 } });

/** An empty field in which nothing comes by itself, without anything of the page around it */
async function start(page: Page): Promise<void> {
  await draws(page);
  await startRun(page, '/?seed=5');
  await page.addStyleTag({ content: 'body > :not(#stage) { visibility: hidden !important }' });
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.god = true; s.arrivals = []; s.toSpawn = 1e6; s.spawnStep = () => {}; s.map.solid.fill(0); s.barrels = [];
    p.x = p.px = 1100; p.y = p.py = 800;
  });
}
/** Points of the picture that are clearly red, and those that are bright */
async function colours(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ red: number; bright: number }> {
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let red = 0, bright = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i]! > 130 && d[i]! > d[i + 2]! * 1.7 && d[i]! > d[i + 1]! * 1.3) red++; if (d[i]! + d[i + 1]! + d[i + 2]! > 480) bright++; }
    return { red, bright };
  }, png);
}

test('a supply drop: smoke, a mark at the edge from far away, then a crate that can be shot open', async ({ page }) => {
  await start(page);
  const right = { x: 920, y: 100, width: 80, height: 400 }, before = await colours(page, right);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; s.drop = { x: p.x + 1100, y: p.y, t: 60 }; });
  await expect.poll(async () => (await colours(page, right)).red, { message: 'the mark at the edge' }).toBeGreaterThan(before.red + 60);
  const middle = { x: 520, y: 100, width: 400, height: 400 }, empty = await colours(page, middle);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; s.drop = { x: p.x + 190, y: p.y - 20, t: 60 }; });
  await expect.poll(async () => (await colours(page, middle)).red, { message: 'the smoke' }).toBeGreaterThan(empty.red + 400);
  // Pictures take their time on a slow machine, so the clock only runs from here on
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.drop.t = 2; });
  await page.waitForFunction(() => { const { drop } = (window as any).__ROTBOX__.sim; return !drop || drop.t < 1.2; });
  await shot(page, 'drop-smoke');
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.crates.some((c: any) => c.kind === 'supply'));
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.crates[0].life < 18.8);
  await shot(page, 'drop-crate');
  await page.evaluate(() => { for (const c of (window as any).__ROTBOX__.sim.crates) c.hp = 0; });
  await page.waitForFunction(() => { const s = (window as any).__ROTBOX__.sim; return !s.crates.length && s.finds.length === 2; });
});

test('a generator: standing next to it is enough, then its tower lights up the place', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.omen = { ...s.omen, dark: 1 };
    s.generator = { x: p.x + 130, y: p.y, state: 'idle', t: 0, by: -1, face: 0, cd: 0 };
  });
  const middle = { x: 300, y: 100, width: 400, height: 400 };
  // Not close enough yet, so it cannot start while the picture is taken
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.told);
  const { bright } = await colours(page, middle);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; p.x = p.px = s.generator.x - 65; });
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.generator.t > 1.8);
  await shot(page, 'generator-start');
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.generator.state === 'on');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.generator.t = 60; });
  await expect.poll(async () => (await colours(page, middle)).bright).toBeGreaterThan(bright + 1000);
  await shot(page, 'generator-on');
});
