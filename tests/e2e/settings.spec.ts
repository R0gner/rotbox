import { expect, test, type Page } from '@playwright/test';
import { begin, fakePads, frames, go, press, shot, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const settings = (page: Page, text: string | RegExp) => page.locator(':is(#settingsList, #steeringList) button', { hasText: text });
const row = (page: Page, text: string) => page.locator('#controlsList button', { hasText: text });
/** Starts with a click, that means with the keyboard */
async function start(page: Page): Promise<void> {
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  await frames(page);
}
async function openSettings(page: Page): Promise<void> {
  await tap(page, 'Escape');
  await page.locator('#pauseList button', { hasText: 'Settings' }).click();
  await mode(page).toBe('settings');
}

test('in fullscreen Escape opens the menu instead of leaving it', async ({ page }) => {
  await page.addInitScript(() => {
    const board = (navigator as any).keyboard, lock = board.lock.bind(board), unlock = board.unlock.bind(board);
    (window as any).locked = null;
    board.lock = async (codes: string[]) => { await lock(codes); (window as any).locked = codes; };
    board.unlock = () => { unlock(); (window as any).locked = null; };
  });
  const locked = () => page.evaluate(() => (window as any).locked), full = () => page.evaluate(() => !!document.fullscreenElement);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await startLocal(page);
  await page.keyboard.press('KeyF');
  await expect.poll(locked).toEqual(['Escape']); // the browser has agreed
  await page.keyboard.press('Escape', { delay: 100 });
  await expect.poll(async () => (await state(page)).mode).toBe('pause');
  expect(await full()).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(locked).toBeNull();
});

test('change a key in the middle of a game: it works at once, is shown and remembered, the mouse button stays', async ({ page }) => {
  await start(page);
  await openSettings(page);
  await shot(page, 'settings');
  const time = (await state(page)).time;
  await go(page, 'Controls', 'Change keys');
  await mode(page).toBe('controls');
  await row(page, 'Utility').click();
  await expect(row(page, 'Utility')).toContainText('press a key');
  await shot(page, 'controls');
  await tap(page, 'Control'); // not possible, keeps waiting
  await expect(row(page, 'Utility')).toContainText('press a key');
  await tap(page, 'ShiftLeft');
  await expect(row(page, 'Utility')).toContainText('Shift');
  // F is the key for fullscreen, unless somebody plays with it
  await row(page, 'Primary weapon').click();
  await tap(page, 'KeyF');
  await expect(row(page, 'Primary weapon').locator('kbd')).toHaveText(['Mouse L', 'F']);
  await shot(page, 'controls-changed');
  expect((await state(page)).time).toBe(time);

  await tap(page, 'Escape'); await mode(page).toBe('steering');
  await tap(page, 'Escape'); await mode(page).toBe('settings');
  await tap(page, 'Escape'); await mode(page).toBe('pause');
  await tap(page, 'Escape'); await mode(page).toBe('game');
  await expect(page.locator('#players')).toContainText('Shift');
  await page.keyboard.down('KeyF');
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  await page.keyboard.up('KeyF');
  expect(await page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  await expect.poll(async () => (await state(page)).bullets).toBe(0);
  await page.mouse.move(960, 200);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  await page.mouse.up();
  await tap(page, 'ShiftLeft');
  await expect.poll(async () => (await state(page)).players[0].abilityCd[0]).toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('pause');
  await page.locator('#pauseList button', { hasText: 'Settings' }).click();
  await go(page, 'Controls', 'Change keys');
  await expect(row(page, 'Utility')).toContainText('Shift');
  await row(page, 'Reset these keys').click();
  await expect(row(page, 'Utility')).toContainText('Q');
});

test('only the keyboard: pick a line with Enter, cancel with Escape, swap two keys', async ({ page }) => {
  await start(page);
  await tap(page, 'Escape');
  await tap(page, 'ArrowDown'); await tap(page, 'ArrowDown'); await tap(page, 'Enter');
  await mode(page).toBe('settings');
  await tap(page, 'Enter');
  await mode(page).toBe('steering');
  await tap(page, 'Enter');
  await mode(page).toBe('controls');
  await expect(page.locator('#menuKey')).toHaveText('Open the menu: Esc');
  await tap(page, 'ArrowDown'); await tap(page, 'Enter');
  await expect(row(page, 'Walk up')).toContainText('press a key');
  await tap(page, 'Escape');
  await mode(page).toBe('controls');
  await expect(row(page, 'Walk up')).toContainText('W');
  await tap(page, 'Enter');
  await tap(page, 'KeyS');
  await expect(row(page, 'Walk up')).toContainText('S');
  await expect(row(page, 'Walk down')).toContainText('W');
  await expect(page.locator('#controlsList .cur')).toContainText('Walk up'); // the key did not move the menu
});

test('mouse buttons can be used, the click does nothing else', async ({ page }) => {
  await start(page);
  await openSettings(page);
  await go(page, 'Controls', 'Change keys');
  await row(page, 'Reload').click();
  await row(page, 'Back').click();
  await mode(page).toBe('controls');
  await expect(row(page, 'Reload').locator('kbd')).toHaveText(['Mouse L', 'R']);
  await expect(row(page, 'Primary weapon').locator('kbd')).toHaveText(['Space', 'J']);
});

test('change a button with the controller alone', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0); // join
  await begin(page, 0, 0);
  await mode(page).toBe('game');
  // The press that opens the question is not the answer
  await press(page, 0, 9); await mode(page).toBe('pause');
  await press(page, 0, 13); await press(page, 0, 13); await press(page, 0, 0); await mode(page).toBe('settings');
  await press(page, 0, 0); await mode(page).toBe('steering');
  await press(page, 0, 0); await mode(page).toBe('controls');
  await expect(row(page, 'Keys for')).toContainText('Controller');
  await expect(page.locator('#menuKey')).toHaveText('Open the menu: Start');
  await press(page, 0, 13); await press(page, 0, 0);
  await expect(row(page, 'Primary weapon')).toContainText('press a button');
  await press(page, 0, 5);
  await expect(row(page, 'Primary weapon')).toContainText('RB');
  await press(page, 0, 1); await mode(page).toBe('steering');
  await expect(page.locator('#steeringList .cur')).toContainText('Change keys');
});

test('the settings open from the title screen, too', async ({ page }) => {
  await go(page, 'Settings');
  await mode(page).toBe('settings');
  await settings(page, 'Language').click();
  await expect(page.locator('#settings h2')).toHaveText('Einstellungen');
  await tap(page, 'Escape');
  await mode(page).toBe('title');
  await go(page, 'Einstellungen', 'Steuerung');
  await expect(settings(page, 'spielt mit')).toHaveCount(0);
  await tap(page, 'Escape'); await tap(page, 'Escape');

  // Everybody who has just played can change their device in here
  await start(page);
  await tap(page, 'Escape');
  await go(page, 'Hauptmenü');
  await mode(page).toBe('title');
  await page.evaluate(() => { (window as any).padCount = 1; });
  await go(page, 'Einstellungen', 'Steuerung');
  await expect(settings(page, 'Spieler 1 spielt mit')).toContainText('Tastatur');
  await settings(page, 'Spieler 1 spielt mit').click();
  await expect(settings(page, 'Spieler 1 spielt mit')).toContainText('Controller 1');
});
