import { expect, test } from '@playwright/test';
import { draws, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
test('coins fill the health bar, and the end of a wave says what was left lying', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await draws(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.mode)).toBe('game');
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    s.arrivals = []; s.toSpawn = 1e6; s.spawnStep = () => {}; s.map.solid.fill(0); s.barrels = []; s.zn = 0;
    p.x = p.px = 700; p.y = p.py = 500; p.hp = p.stats.maxHp / 2; p.stats.regen = 0;
    for (let i = 0; i < 6; i++) s.coins.push({ id: 900 + i, x: 640 + i * 8, y: 500, px: 640 + i * 8, py: 500, vx: 0, vy: 0, value: 2, age: 1, pull: false });
  });
  const health = () => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return p.hp / p.stats.maxHp; });
  await expect.poll(health).toBeGreaterThan(0.6);
  await page.waitForTimeout(420);
  await shot(page, 'coins-heal');
  // Ten coins far away, and nobody is left
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    for (let i = 0; i < 10; i++) s.coins.push({ id: 920 + i, x: 1000 + (i % 5) * 30, y: 430 + Math.floor(i / 5) * 60, px: 1000 + (i % 5) * 30, py: 430 + Math.floor(i / 5) * 60, vx: 0, vy: 0, value: 2, age: 1, pull: false });
    s.toSpawn = 0;
  });
  const lost = page.locator('#banner i');
  await expect(lost).toHaveText('10 coins left lying and lost');
  await shot(page, 'coins-lost');
  expect(errors).toEqual([]);
});
