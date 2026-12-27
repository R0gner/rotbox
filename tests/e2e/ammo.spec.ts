import { expect, test } from '@playwright/test';
import { fakePads, frames, press, shot, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('supplies: rounds and litres in the player panel, reload by key and by right stick', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.keyboard.press('Space', { delay: 60 });
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await page.keyboard.press('Enter', { delay: 60 });
  await expect.poll(async () => (await state(page)).mode).toBe('game');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });

  const cell = page.locator('#players .pl').first().locator('.cell').first(), ammo = cell.locator('.ammo');
  const player = (i: number) => page.evaluate((n) => { const p = (window as any).__ROTBOX__.sim.players[n]; return { left: p.ammo[0] as number, reload: p.reload as number }; }, i);
  await expect(ammo).toContainText('12/12');
  await page.keyboard.press('KeyJ', { delay: 60 });
  await expect(ammo).not.toContainText('12/12');
  await page.keyboard.press('KeyR', { delay: 60 });
  await expect(cell.locator('span')).toHaveText('Reloading');
  await shot(page, 'reloading');
  await expect(ammo).toContainText('12/12');
  await expect(cell.locator('span')).toHaveText('Pistol');

  await press(page, 0, 7); // RT
  await expect.poll(async () => (await player(1)).left).toBeLessThan(12);
  await press(page, 0, 11); // right stick
  await expect.poll(async () => (await player(1)).reload).toBeGreaterThan(0);
  await expect.poll(async () => (await player(1)).left).toBe(12);

  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, p = s.players[0]; p.weapons[0] = { id: 'flamer', tier: 1 }; s.fillWeapons(p); p.ammo[0] = 64; });
  await expect(ammo).toContainText('6.4 / 10 l');
  await page.keyboard.press('KeyR', { delay: 60 });
  await expect(cell.locator('span')).toHaveText('Changing tank');
  await shot(page, 'tank');
  expect(errors).toEqual([]);
});

for (const touch of [false, true]) test(`a shield says what is left of it and when it is broken, ${touch ? 'by touch' : 'on the panel'}`, async ({ browser }) => {
  const page = await (await browser.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : {})).newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await startLocal(page);
  // guard: strength left, below 0 broken for so many seconds more
  const wear = (guard: number) => page.evaluate((g) => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.god = true;
    p.char = 'knight';
    p.weapons = [{ id: 'sword', tier: 1 }, { id: 'buckler', tier: 1 }];
    p.guard = g; p.worn = 60;
  }, guard);
  await wear(60);
  const part = touch ? page.locator('#thumbs .weapon2') : page.locator('#players .pl').first().locator('.cell').nth(1), left = part.locator(touch ? '.count' : '.ammo');
  await expect(left).toHaveText(touch ? '60' : '60/60');
  await expect(part).not.toHaveClass(/scarce/);
  await wear(12);
  await expect(left).toHaveText(touch ? '12' : '12/60');
  await expect(part).toHaveClass(/scarce/);
  await shot(page, `shield-low-${touch}`);
  await wear(-4);
  if (touch) await expect(part.locator('.secs')).toHaveText(/[1-4]/); else await expect(left).toHaveText('0/60');
  await shot(page, `shield-broken-${touch}`);
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.sim.players[0].guard as number), { timeout: 20000 }).toBeGreaterThan(0);
  await expect(left).toHaveText(touch ? '21' : '21/60');
  await shot(page, `shield-back-${touch}`);
  expect(errors).toEqual([]);
});
