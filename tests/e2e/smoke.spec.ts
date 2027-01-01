/**
 * Quick check before a deployment. Has to pass on machines without a graphics card at a few frames per second,
 * so it uses a small window and only asks whether things work, not how fast.
 */
import { expect, test, type Page } from '@playwright/test';
import { draws, frames, state } from './helpers';

test.use({ viewport: { width: 480, height: 270 } });
test.setTimeout(150_000);
const slow = { timeout: 45_000 };

async function open(page: Page, path = '/'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await draws(page);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/, slow);
  await frames(page);
  return errors;
}
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode, slow);
/** What begins for everybody takes no click right after it has come, see src/hold.ts */
const click = (page: Page, list: string, i: number) => page.locator(`#${list} [data-i="${i}"]:not([aria-disabled=true])`).evaluate((b) => (b as HTMLElement).click());

test('a local game starts and runs', async ({ page }) => {
  const errors = await open(page, '/?seed=5');
  await expect(page.locator('#version')).toHaveText(/^(v\d+\.\d+\.\d+|dev [0-9a-f]{7})$/);
  await click(page, 'titleList', 0);
  await mode(page).toBe('setup');
  await click(page, 'setupList', 0);
  await mode(page).toBe('game');
  await expect.poll(async () => (await state(page)).time, slow).toBeGreaterThan(1);
  expect((await state(page)).players[0].alive).toBe(true);
  expect(errors).toEqual([]);
});

test('two browsers share an online game', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage(), b = await (await browser.newContext()).newPage();
  const errors = [await open(a)];
  await click(a, 'titleList', 1);
  await mode(a).toBe('online');
  await click(a, 'onlineList', 0);
  await mode(a).toBe('lobby');
  errors.push(await open(b, `/#${(await state(a)).code}`));
  await mode(b).toBe('online'); // the invitation opens it
  await click(b, 'onlineList', 1);
  await mode(b).toBe('lobby');
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(2, slow);
  await click(a, 'lobbyList', 0); // ready
  await expect(a.locator('#lobbyList button').first()).toHaveText(/^Begin without waiting/, slow);
  await click(a, 'lobbyList', 0);
  for (const p of [a, b]) {
    await mode(p).toBe('game');
    await expect.poll(async () => (await state(p)).time, slow).toBeGreaterThan(1);
    expect((await state(p)).players).toHaveLength(2);
  }
  expect(errors.flat()).toEqual([]);
});
