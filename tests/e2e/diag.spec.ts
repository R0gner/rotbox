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


for (const size of [{ width: 1000, height: 600 }, { width: 480, height: 300 }]) test.describe(String(size.width), () => {
  test.use({ viewport: size });
  test('diag', async ({ page }) => {
    test.setTimeout(120_000);
    await start(page);
    await page.evaluate(() => { const w = window as any; w.n = 0; const f = () => { w.n++; requestAnimationFrame(f); }; f(); });
    const clip = { x: size.width / 2 + 20, y: 20, width: size.width / 2 - 40, height: size.height - 40 }, out: string[] = [];
    const look = async (what: string) => {
      const t0 = Date.now(), c = await colours(page, clip), s = await page.evaluate(() => { const r = (window as any).__ROTBOX__; return { n: (window as any).n, t: r.sim.drop?.t, fx: r.renderer?.effectCount, simtime: r.sim.time }; });
      out.push(`${what} at ${t0 % 1e6} took ${Date.now() - t0} red ${c.red} bright ${c.bright} frames ${s.n} drop ${s.t?.toFixed(2)} fx ${s.fx} sim ${s.simtime.toFixed(2)}`);
    };
    await look('empty'); await look('empty');
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; s.drop = { x: p.x + 120, y: p.y - 20, t: 60 }; });
    for (let i = 0; i < 10; i++) await look('smoke');
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; s.drop = null; s.omen = { ...s.omen, dark: 1 }; s.generator = { x: p.x + 100, y: p.y, state: 'idle', t: 0, by: -1, face: 0, cd: 0 }; });
    for (let i = 0; i < 4; i++) await look('dark');
    await page.evaluate(() => { const g = (window as any).__ROTBOX__.sim.generator; g.state = 'on'; g.t = 60; });
    for (let i = 0; i < 4; i++) await look('on');
    console.log(`DIAG ${size.width}\n${out.join('\n')}`);
  });
});
