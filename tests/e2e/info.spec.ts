import { expect, test, type Page } from '@playwright/test';
import { createOnline, frames, joinOnline, shot, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const box = (page: Page) => page.locator('#info');
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
}
/** The middle of an element. The panels of the players cannot be hovered the usual way, the mouse goes through them. */
async function pointAt(page: Page, what: string): Promise<void> {
  // Not there for a moment while a card is being drawn again
  let r: Awaited<ReturnType<ReturnType<Page['locator']>['boundingBox']>> = null;
  await expect.poll(async () => (r = await page.locator(what).first().boundingBox())).not.toBeNull();
  if (!r) return;
  const { x, y, width, height } = r as { x: number; y: number; width: number; height: number };
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 3 });
}
/** Inside of the window and not on top of what it explains */
async function wellPlaced(page: Page, what: string): Promise<void> {
  const b = (await box(page).boundingBox())!, a = (await page.locator(what).first().boundingBox())!, view = page.viewportSize()!;
  expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= view.width && b.y + b.height <= view.height).toBe(true);
  expect(b.x >= a.x + a.width || b.x + b.width <= a.x || b.y >= a.y + a.height || b.y + b.height <= a.y).toBe(true);
}

test('cards of the players: abilities and characters are explained, and the box goes when its element does', async ({ page }) => {
  await open(page, '/?seed=5');
  await page.keyboard.press('Space', { delay: 60 });
  for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 640 }]) {
    await page.setViewportSize(size);
    await frames(page);
    await pointAt(page, '#slots [data-info^="ability:grenade"]');
    await expect(box(page)).toContainText('hold the key to throw further');
    await expect(box(page)).toContainText('Cooldown');
    await wellPlaced(page, '#slots [data-info^="ability:grenade"]');
    await page.mouse.move(5, 5);
    await expect(box(page)).toBeHidden();
  }
  await pointAt(page, '#slots strong');
  await expect(box(page)).toContainText('Can carry');
  // Another character by key: the mouse lies still, the text follows
  await page.keyboard.press('KeyD', { delay: 60 });
  await expect(box(page)).toContainText('Dodges some hits');
});

test('never in a fight, where the mouse aims, but in the break', async ({ page }) => {
  await open(page, '/?seed=5');
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  const cell = '#players [data-info^="weapon:pistol"]';
  await page.mouse.move(960, 400);
  await pointAt(page, cell);
  await page.waitForTimeout(1000);
  await expect(box(page)).toBeHidden();
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('pause');
  await page.mouse.move(5, 5);
  await pointAt(page, cell);
  await expect(box(page)).toContainText('Reliable and precise.');
  await wellPlaced(page, cell);
});

test('shop: every stat and every source of damage is explained, passing by opens nothing, and the box survives a rebuilt column', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, '/?seed=5');
  await startLocal(page);
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    p.items = { clover: 2 };
    p.stats.luck = 24;
    p.round.by = { pistol: { damage: 600, kills: 21, uses: 142, tries: 142, hits: 87 } };
    s.openShop();
  });
  await mode(page).toBe('shop');
  // Offers and the gear have their details, no box lies on top of them
  await pointAt(page, '.offer');
  await page.waitForTimeout(900);
  await expect(box(page)).toBeHidden();
  await page.keyboard.press('Tab', { delay: 60 });
  // How often it has opened, counted in the page, so that a slow machine does not matter
  await page.evaluate(() => {
    const w = window as any, info = document.getElementById('info')!;
    w.opened = 0;
    new MutationObserver(() => { if (!info.hidden) w.opened++; }).observe(info, { attributes: true, attributeFilter: ['hidden'] });
  });
  const luck = '.sheet [data-info^="stat:luck"]', r = (await page.locator(luck).boundingBox())!;
  await page.mouse.move(r.x + 40, 5);
  await page.mouse.move(r.x + 40, r.y + r.height / 2);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as any).opened)).toBe(0);
  await pointAt(page, luck);
  await expect(box(page)).toContainText('Clover ×2');
  await wellPlaced(page, luck);
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.money = 77; p.stats.armor += 3; });
  await expect(page.locator('#shopCols header strong')).toContainText('77');
  await frames(page);
  await expect(box(page)).toBeVisible();
  await page.keyboard.press('Tab', { delay: 60 });
  await expect(box(page)).toBeHidden();
  await pointAt(page, '.page.round [data-info^="weapon:pistol"]');
  await expect(box(page)).toContainText('Reliable and precise.');
});

test('online lobby: the cards of others too, and their names stay text', async ({ browser }) => {
  const [a, b] = await Promise.all([0, 1].map(async () => (await browser.newContext()).newPage())) as [Page, Page];
  await open(a, '/');
  await createOnline(a);
  await open(b, `/#${(await state(a)).code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await b.locator('#lobbySeats .name').fill('<img src=x>');
  await b.keyboard.press('Enter');
  await expect(a.locator('#lobbySeats .on')).toHaveCount(2);
  await pointAt(a, '#lobbySeats .on:nth-child(2) [data-info^="ability"]');
  await expect(box(a)).toContainText('Cooldown');
  expect(await a.locator('#info img[src="x"], #lobbySeats img[src="x"]').count()).toBe(0);
  await Promise.all([a.context().close(), b.context().close()]);
});
