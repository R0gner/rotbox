/**
 * For looking, not a test: the small pictures of all forms of some weapons on one sheet, each at its best moment.
 *   SHEET=smg,rifle OUT=<folder> npx playwright test pictures        first rows II, II B, III, III B, IV of smg, then those of rifle
 */
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { draws, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const weapons = (process.env.SHEET ?? '').split(',').filter(Boolean), RUNGS = { II: 2, 'II B': 10, III: 3, 'III B': 19, IV: 4 };
test.use({ viewport: { width: 1300, height: Math.max(300, weapons.length * 200) } });
test('a sheet of small pictures', async ({ page }) => {
  test.skip(!weapons.length, 'only with SHEET');
  test.setTimeout(240_000);
  draws(page);
  // Nothing moves then, so every picture is the one that says most
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.keyboard.press('Space', { delay: 60 });
  await startLocal(page);
  await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
  await expect.poll(async () => (await state(page)).mode).toBe('shop');
  await page.evaluate((all) => {
    const e = document.createElement('div');
    e.id = 'sheet';
    e.style.cssText = 'position:fixed;inset:0;z-index:99;background:#111;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;color:#fff;font-size:13px';
    e.innerHTML = all.map(([show, name]) => `<div data-shows><canvas data-show="${show}" style="width:100%;aspect-ratio:1.6;display:block"></canvas>${name}</div>`).join('');
    document.getElementById('shopCols')!.append(e);
  }, weapons.flatMap((id) => Object.entries(RUNGS).map(([name, rung]) => [`${id} ${rung}`, `${id} ${name}`])));
  // Each has something on it, and then nothing changes any more
  const sums = () => page.locator('#sheet canvas').evaluateAll((all) => all.map((c) => { const { width, height } = c as HTMLCanvasElement; return new Set(new Uint32Array((c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height).data.buffer)).size; }));
  await expect.poll(async () => { const one = await sums(); await page.waitForTimeout(1500); return one.every((n) => n > 200) && String(one) === String(await sums()); }, { timeout: 200_000 }).toBe(true);
  await page.screenshot({ path: join(process.env.OUT ?? 'test-results', 'pictures.png') });
});
