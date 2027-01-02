/** A new field after every boss, after every wave, or the same one for the whole run: the choice before a run, and the change while the shop is open. */
import { expect, test, type Page } from '@playwright/test';
import { beginOnline, createOnline, draws, fakePads, frames, inMode, joinOnline, press, seats, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(() => { errors = []; });
test.afterEach(() => expect(errors).toEqual([]));
async function open(page: Page, path = '/?seed=5', pads = 0): Promise<void> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  await frames(page);
}
const row = (page: Page, list = 'setupList') => page.locator(`#${list} button`, { hasText: 'Field:' });
const seed = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.map.field.seed as number);
/** Chosen on this device */
const everyWave = (page: Page) => page.addInitScript(() => localStorage.setItem('rotbox.setup', JSON.stringify({ fields: 'new', since: 1 })));
const wins = (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = true; s.arrivals = []; s.loot = 0; s.toSpawn = 0; s.zn = 0; s.bossPending = 0; });

test('new after every boss is there first, another choice is remembered, and the run has it', async ({ page }) => {
  await open(page, '/');
  await seats(page);
  await expect(row(page)).toHaveText('Field: new after every boss');
  await row(page).click();
  await expect(row(page)).toHaveText('Field: new after every wave');
  await row(page).click();
  await expect(row(page)).toHaveText('Field: stays the same');
  // There is none for the arena
  await page.locator('#setupList .modes').getByText('Arena').click();
  await expect(row(page)).toHaveCount(0);
  await page.locator('#setupList .modes').getByText('Arena').click();
  await startLocal(page);
  const first = await seed(page);
  await wins(page);
  await inMode(page, 'shop');
  expect(await seed(page)).toBe(first);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  expect([await seed(page), await page.evaluate(() => (window as any).__ROTBOX__.sim.fields)]).toEqual([first, 'same']);
});

test('a controller alone changes it', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  await press(page, 0, 0);
  await inMode(page, 'setup');
  for (let i = 0; i < 6 && !(await page.locator('#setupList .cur', { hasText: 'Field:' }).count()); i++) await press(page, 0, 13);
  await press(page, 0, 0);
  await expect(row(page)).toHaveText('Field: new after every wave');
  expect((await state(page)).mode).toBe('setup');
});

test('the next one is painted while the shop is open, and a reload there finds the same one', async ({ page }) => {
  await draws(page);
  await page.setViewportSize({ width: 480, height: 270 });
  await everyWave(page);
  await open(page, '/');
  await startLocal(page);
  const first = await seed(page), holds = () => page.evaluate(() => (window as any).__ROTBOX__.perf.holds as boolean);
  await wins(page);
  await inMode(page, 'shop');
  const second = await seed(page);
  expect(second).not.toBe(first);
  await expect.poll(holds, { timeout: 60_000 }).toBe(false);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  expect(await seed(page)).toBe(second);
  // Whoever is quicker than the painting gets the field at once
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; for (const p of s.players) s.setReady(p.id, true); s.god = true; s.toSpawn = 0; s.zn = 0; s.openShop(); for (const p of s.players) s.setReady(p.id, true); });
  await frames(page);
  expect([await holds(), await seed(page) === second]).toEqual([false, false]);
});

test('online the guest is on the same field as the host, whoever chose it', async ({ page, browser }) => {
  await open(page);
  await createOnline(page);
  await expect(row(page, 'lobbyList')).toHaveText('Field: new after every boss');
  const guest = await (await browser.newContext()).newPage();
  await open(guest, `/#${await page.locator('#lobbyCode').textContent()}`);
  await joinOnline(guest);
  await inMode(guest, 'lobby');
  await expect(guest.locator('#lobbySettings')).toContainText('Field: new after every boss');
  await beginOnline(page);
  for (const p of [page, guest]) await inMode(p, 'game');
  expect(await seed(guest)).toBe(await seed(page));
});

test('the shop says where it goes on when that is somewhere else, and shows a plan of it where there is room', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, '/?theme=graveyard&seed=5');
  await startLocal(page);
  await wins(page);
  await inMode(page, 'shop');
  const plan = page.locator('#shopField');
  await expect(page.locator('#shopSub')).toHaveText('Up next: wave 2');
  await expect(plan).toBeHidden();
  // From the last wave on this field to the boss, and then past it
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 5; s.openShop(); });
  await expect(page.locator('#shopSub')).toHaveText('Up next: wave 6 in the graveyard');
  await expect(plan).toBeVisible();
  const [box, head] = [(await plan.boundingBox())!, (await page.locator('#shopNews').boundingBox())!];
  expect(box.height).toBeLessThanOrEqual(head.height);
  await page.setViewportSize({ width: 780, height: 360 });
  await expect(plan).toBeHidden();
});
