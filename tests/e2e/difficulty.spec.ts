/** Easy, medium and hard: chosen with everything there is to choose with, for the whole group, and never in the way of the held start. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openLobby } from 'couchgames-sdk/playwright';
import { begin, createOnline, fakePads, frames, hit, joinOnline, press, seats, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(() => { errors = []; });
test.afterEach(() => expect(errors).toEqual([]));
async function open(page: Page, path = '/?seed=5', pads = 0): Promise<Page> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
  return page;
}
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const row = (page: Page, list = 'setupList') => page.locator(`#${list} button`, { has: page.locator('[data-difficulties]') });
const chosen = (page: Page, list = 'setupList') => expect(row(page, list).locator('.on'));
const played = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.difficulty as string);
const defeat = (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = false; for (const p of s.players) { p.invuln = 0; s.hurtPlayer(p, 9999, 0, 0); } });
const UP = 12, DOWN = 13, A = 0;

test('mouse: takes the one it is on, says what that means, the run has it, the end shows it, and it is remembered', async ({ page }) => {
  // With a seed in the address nothing is saved
  await open(page, '/');
  await seats(page);
  await chosen(page).toHaveText('Medium');
  const said = new Set<string>();
  for (const name of ['Hard', 'Easy', 'Hard']) {
    await row(page).getByText(name, { exact: true }).click();
    await chosen(page).toHaveText(name);
    said.add((await row(page).locator('.means').textContent())!);
  }
  expect(said.size).toBe(2);
  // None in the arena
  await page.locator('#setupList .modes').getByText('Arena').click();
  await expect(row(page)).toHaveCount(0);
  await page.locator('#setupList .modes').getByText('Arena').click();
  await chosen(page).toHaveText('Hard');

  await startLocal(page);
  expect(await played(page)).toBe('hard');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('pause');
  expect(await played(page)).toBe('hard');
  await hit(page, '#pauseList [data-i="0"]');
  await mode(page).toBe('game');
  await defeat(page);
  await mode(page).toBe('over');
  await expect(page.locator('#overText .difficulty')).toHaveText('Difficulty: Hard');
});

test('a controller alone: one press takes the next one, nothing begins by it, and the start is still held', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  await press(page, 0, A);
  await mode(page).toBe('setup');
  await expect(page.locator('#setupList .cur')).toContainText('Go');
  for (let i = 0; i < 4 && !(await page.locator('#setupList .cur [data-difficulties]').count()); i++) await press(page, 0, DOWN);
  for (const name of ['Hard', 'Easy', 'Medium', 'Hard']) { await press(page, 0, A); await chosen(page).toHaveText(name); }
  await mode(page).toBe('setup');
  for (let i = 0; i < 4 && !(await page.locator('#setupList [data-i="0"].cur').count()); i++) await press(page, 0, UP);
  // Pressed only for a moment it begins nothing
  await press(page, 0, A);
  await mode(page).toBe('setup');
  await begin(page, 0, A);
  await mode(page).toBe('game');
  expect(await played(page)).toBe('hard');
});

test('keyboard alone', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Space', { delay: 60 });
  await mode(page).toBe('setup');
  await frames(page);
  for (let i = 0; i < 4 && !(await page.locator('#setupList .cur [data-difficulties]').count()); i++) { await page.keyboard.press('ArrowDown', { delay: 60 }); await frames(page); }
  for (const name of ['Hard', 'Easy']) { await page.keyboard.press('Enter', { delay: 60 }); await frames(page); await chosen(page).toHaveText(name); }
  await mode(page).toBe('setup');
});

test.describe('with fingers alone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 780, height: 340 } });
  test('every one of the three is large enough and takes itself', async ({ page }) => {
    await open(page);
    await seats(page);
    expect((await row(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const name of ['Easy', 'Hard', 'Medium', 'Easy']) {
      const chip = row(page).getByText(name, { exact: true });
      expect((await chip.boundingBox())!.width).toBeGreaterThanOrEqual(44);
      await chip.tap();
      await chosen(page).toHaveText(name);
    }
    await hit(page, '#setupList [data-i="0"]');
    await mode(page).toBe('game');
    expect(await played(page)).toBe('easy');
  });
});

test('online: whoever made the room chooses for everybody, guests see it and have it in the run and at its end', async ({ page, browser }: { page: Page; browser: Browser }) => {
  await open(page);
  await createOnline(page);
  await row(page, 'lobbyList').getByText('Hard', { exact: true }).click();
  await chosen(page, 'lobbyList').toHaveText('Hard');
  const guest = await open(await (await browser.newContext()).newPage(), `/#${await page.locator('#lobbyCode').textContent()}`);
  await joinOnline(guest);
  await mode(guest).toBe('lobby');
  await expect(guest.locator('#lobbySettings')).toContainText('Hard');
  await expect(row(guest, 'lobbyList')).toHaveCount(0);
  await hit(page, '#lobbyList [data-i="0"]');
  for (const p of [page, guest]) { await mode(p).toBe('game'); expect(await played(p)).toBe('hard'); }
});

test('in the lobby of Couchgames it is chosen in the same place', async ({ browser, baseURL }) => {
  const lobby = await openLobby(browser, { game: `${baseURL}/`, shared: 'en', people: [{ name: 'Ada', input: 'keyboard' }] });
  const game = lobby.game(), it = game.locator('#setupList button', { has: game.locator('[data-difficulties]') });
  await game.locator('#titleList [data-i="0"]').click();
  await it.getByText('Easy', { exact: true }).click();
  await expect(it.locator('.on')).toHaveText('Easy');
  await lobby.close();
});
