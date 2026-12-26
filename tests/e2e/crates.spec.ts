import { expect, test, type Page } from '@playwright/test';
import { draws, frames, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

/** A wave for one player on the left half of the map, in which nothing comes by itself */
async function start(page: Page, path = '/?seed=5'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.mode)).toBe('game');
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.god = true; s.arrivals = []; s.toSpawn = 1e6; s.spawnStep = () => {}; s.map.solid.fill(0); s.barrels = [];
    p.x = p.px = 700; p.y = p.py = 500;
  });
}

test('a weapon out of a crate: in the panel with what is left, fired by both buttons, then the own ones are back', async ({ page }) => {
  await start(page);
  const cells = page.locator('#players .pl .cells'), first = cells.locator('.cell').first(), name = first.locator('span'), left = first.locator('.ammo');
  await expect(name).toHaveText('Pistol');
  // The question mark lies at the feet: what it is depends on the draw
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; p.ammo[0] = 9; s.finds.push({ x: p.x, y: p.y, kind: 'prize', life: 60 }); });
  await expect(cells).toHaveClass(/found/);
  await expect(cells.locator('.cell:visible')).toHaveCount(3);
  await expect(name).not.toHaveText('Pistol');
  // One that is known, and nearly used up
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; for (const w of p.weapons) w.id = 'chicken'; p.ammo[0] = 2; });
  await expect(name).toHaveText('Rubber Chicken');
  await expect(left).toHaveText('2/14');
  await expect(first).toHaveClass(/scarce/);
  await shot(page, 'crate-weapon');
  // The key of the second weapon does the same
  await page.keyboard.down('KeyK');
  await expect(cells).not.toHaveClass(/found/);
  await page.keyboard.up('KeyK');
  await expect(name).toHaveText('Pistol');
  await expect(left).toHaveText('9/12');
  await expect(cells.locator('.cell:visible')).toHaveCount(4);
});

test.describe('with a picture', () => {
  test.use({ viewport: { width: 900, height: 520 } });
  test('crates, hearts and question marks are drawn, and marked at the edge when they are out of sight', async ({ page }) => {
    await draws(page);
    await start(page);
    await page.addStyleTag({ content: 'body > :not(#stage) { visibility: hidden !important }' });
    const put = (far: number) => page.evaluate((d) => {
      const s = (window as any).__ROTBOX__.sim, { x, y } = s.players[0], hp = 24;
      s.crates = [{ x: x + 170 + d, y: y - 90, hp, kind: 'weapon' }, { x: x + 170 + d, y: y + 90, hp, kind: 'medical' }];
      s.finds = [{ x: x + 110 + d, y, kind: 'prize', life: 60 }, { x: x - 100, y: y + 60, kind: 'heart', life: 60 }];
    }, far);
    /** How yellow or red the right edge is, where the marks are */
    const edge = async () => {
      const png = (await page.screenshot({ clip: { x: 840, y: 60, width: 60, height: 340 } })).toString('base64');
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
        for (let i = 0; i < d.length; i += 4) if (d[i]! > 200 && d[i + 2]! < 150) n++;
        return n;
      }, png);
    };
    await frames(page, 8);
    const none = await edge();
    await put(0);
    await frames(page, 8);
    await shot(page, 'crates');
    await put(900);
    await frames(page, 8);
    await shot(page, 'crates-marks');
    expect(await edge()).toBeGreaterThan(none + 200);
  });
});
