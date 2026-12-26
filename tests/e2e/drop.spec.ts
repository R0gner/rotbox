import { expect, test, type Page } from '@playwright/test';
import { draws, frames, shot, startRun } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));
// Without a graphics card one picture of a window of 1000 x 600 takes up to 5 seconds. So: a small one, few pictures, and none of them against the clock.
const WIDTH = 480, HEIGHT = 300;
test.use({ viewport: { width: WIDTH, height: HEIGHT } });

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
/** Once what is there now has been drawn: points of the picture that are clearly red, those of them at the right edge, and those that are bright */
async function look(page: Page): Promise<{ red: number; edge: number; bright: number }> {
  await frames(page, 8);
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let red = 0, edge = 0, bright = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i]! + d[i + 1]! + d[i + 2]! > 480) bright++;
      if (d[i]! <= 130 || d[i]! <= d[i + 2]! * 1.7 || d[i]! <= d[i + 1]! * 1.3) continue;
      red++;
      if ((i / 4) % c.width > c.width - 60) edge++;
    }
    return { red, edge, bright };
  }, png);
}

test('a supply drop: smoke, a mark at the edge from far away, then a crate that can be shot open', async ({ page }) => {
  await start(page);
  // So long that it does not come down while a picture is taken
  const smoke = (dx: number, dy: number) => page.evaluate(([x, y]) => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; s.drop = { x: p.x + x!, y: p.y + y!, t: 60 }; }, [dx, dy]);
  const empty = await look(page);
  await smoke(1100, 0);
  const far = await look(page);
  expect(far.edge, 'the mark at the edge').toBeGreaterThan(empty.edge + 30);
  await smoke(110, -20);
  const near = await look(page);
  expect(near.red - near.edge, 'the smoke').toBeGreaterThan(empty.red - empty.edge + 100);
  await shot(page, 'drop-smoke');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.drop.t = 0.01; });
  await page.waitForFunction(() => { const s = (window as any).__ROTBOX__.sim; return !s.drop && s.crates.length === 1 && s.crates[0].kind === 'supply'; });
  await frames(page, 2);
  await shot(page, 'drop-crate');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.crates[0].hp = 0; });
  await page.waitForFunction(() => { const s = (window as any).__ROTBOX__.sim; return !s.crates.length && s.finds.length === 2; });
});

test('a generator: standing next to it is enough, then its tower lights up the place', async ({ page }) => {
  await start(page);
  // Not close enough yet, so it cannot start while the picture is taken
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.omen = { ...s.omen, dark: 1 };
    s.generator = { x: p.x + 130, y: p.y, state: 'idle', t: 0, by: -1, face: 0, cd: 0 };
  });
  const dark = await look(page);
  expect(await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; return [s.told, s.generator.state, s.generator.t]; })).toEqual([true, 'idle', 0]);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; p.x = p.px = s.generator.x - 65; });
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.generator.t > 0);
  await shot(page, 'generator-start');
  // How long it takes is a matter of the unit tests
  await page.evaluate(() => { const g = (window as any).__ROTBOX__.sim.generator; if (g.state === 'idle') g.t = 2.99; });
  await page.waitForFunction(() => (window as any).__ROTBOX__.sim.generator.state === 'on');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.generator.t = 60; });
  const lit = await look(page);
  expect(lit.bright, 'the light').toBeGreaterThan(dark.bright + 200);
  await shot(page, 'generator-on');
});
