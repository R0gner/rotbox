import { expect, test, type Page } from '@playwright/test';
import { fakePads, frames, press, seats, shot, startLocal, state, unplug } from './helpers';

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

const A = 0, B = 1, START = 9, DOWN = 13, LEFT = 14, RIGHT = 15;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const pads = (page: Page, n: number) => page.evaluate((k) => { (window as any).padCount = k; }, n);
const entry = (page: Page, text: string) => page.locator('#pauseList button', { hasText: text });
const cursor = (page: Page) => page.locator('#pauseList .cur');
const owner = (page: Page) => page.locator('#pause .whose');
const reload = async (page: Page) => { await page.reload(); await expect(page.locator('body')).toHaveClass(/loaded/); };
/** From the title screen into a game, with the entry at the top each time */
async function start(page: Page): Promise<void> {
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  await frames(page);
}
async function twoPads(page: Page): Promise<void> {
  await pads(page, 2);
  await press(page, 0, A); await press(page, 1, A);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await start(page);
}

test('the menu belongs to whoever opened it', async ({ page }) => {
  await twoPads(page);
  await tap(page, 'Escape'); // nobody plays with the keyboard and no controller is missing
  await mode(page).toBe('game');

  await press(page, 1, START);
  await mode(page).toBe('pause');
  await expect(owner(page)).toHaveText('Menu of Player 2');
  await expect(cursor(page)).toHaveText('Resume');
  await shot(page, 'pause-owner');
  for (const b of [DOWN, A, B, START]) await press(page, 0, b);
  await tap(page, 'Enter');
  await mode(page).toBe('pause');
  await expect(cursor(page)).toHaveText('Resume');

  await press(page, 1, DOWN); await press(page, 1, DOWN); await press(page, 1, A);
  await mode(page).toBe('settings');
  await expect(page.locator('#settings .whose')).toHaveText('Menu of Player 2');
  for (const b of [B, START]) await press(page, 0, b);
  await mode(page).toBe('settings');
  await press(page, 1, DOWN); await press(page, 1, DOWN); await press(page, 1, A);
  await mode(page).toBe('graphics');
  await expect(page.locator('#graphics .whose')).toHaveText('Menu of Player 2');
  for (const b of [RIGHT, B, START]) await press(page, 0, b);
  await mode(page).toBe('graphics');
  await expect(page.locator('#graphicsList .cur')).toContainText('display');
  await press(page, 1, B);
  await mode(page).toBe('settings');
  await press(page, 1, B);
  await expect(cursor(page)).toHaveText('Settings');
  await press(page, 1, START);
  await mode(page).toBe('game');

  // The same in the shop, with the roles swapped
  await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
  await mode(page).toBe('shop');
  await press(page, 0, START);
  await expect(owner(page)).toHaveText('Menu of Player 1');
  await press(page, 1, START);
  await mode(page).toBe('pause');
  await entry(page, 'Resume').click(); // nobody plays with the keyboard, so everybody may click
  await mode(page).toBe('shop');
});

test('switch the device in the menu and back, the name goes along', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('rotbox.name.pad0', 'Guest'));
  await seats(page);
  await page.locator('#slots .name').fill('Max');
  await start(page);
  await pads(page, 2);
  await press(page, 0, B);

  await tap(page, 'Escape');
  await expect(cursor(page)).toHaveText('Resume');
  await expect(owner(page)).toHaveText(''); // plays alone
  await tap(page, 'ArrowDown');
  await expect(cursor(page)).toHaveText('Play with: Keyboard');
  await shot(page, 'pause-switch');
  await tap(page, 'ArrowRight');
  await expect(cursor(page)).toHaveText('Play with: Controller 1');
  await expect(page.locator('#players .cell kbd')).toHaveText(['RT', 'LT', 'LB', 'RB']);
  await expect(page.locator('#players .who')).toHaveText('Max');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rotbox.run')!).devices.map((d: any) => d.id))).toEqual(['pad0']);
  // Until the menu is closed both devices work
  await press(page, 0, RIGHT);
  await expect(cursor(page)).toContainText('Controller 2');
  expect(await page.evaluate(() => ['pad0', 'pad1', 'kb1'].map((d) => localStorage.getItem(`rotbox.name.${d}`)))).toEqual(['Guest', 'Max', 'Max']);
  await tap(page, 'ArrowRight');
  await expect(cursor(page)).toContainText('Keyboard');
  await tap(page, 'ArrowRight');
  await expect(cursor(page)).toContainText('Controller 1');
  await tap(page, 'Escape');
  await mode(page).toBe('game');

  // From now on only the controller plays
  const x = (await state(page)).players[0].x;
  await page.keyboard.press('KeyD', { delay: 200 });
  await tap(page, 'KeyQ');
  expect((await state(page)).players[0]).toMatchObject({ x, abilityCd: [0, 0] });
  await press(page, 0, B);
  await expect.poll(async () => (await state(page)).players[0].abilityCd[0]).toBeGreaterThan(0);

  await press(page, 0, START);
  await expect(cursor(page)).toHaveText('Resume');
  await press(page, 0, DOWN); await press(page, 0, LEFT);
  await expect(cursor(page)).toContainText('Keyboard');
  await press(page, 0, START);
  await mode(page).toBe('game');
  await page.keyboard.down('KeyD');
  await expect.poll(async () => Math.abs((await state(page)).players[0].x - x)).toBeGreaterThan(10);
  await page.keyboard.up('KeyD');
});

test('the controller of the owner is unplugged: the menu is free, the keyboard takes over for that player', async ({ page }) => {
  await twoPads(page);
  await press(page, 0, START);
  await expect(owner(page)).toHaveText('Menu of Player 1');
  await expect(entry(page, 'Play with')).toHaveCount(1);
  await unplug(page, 0);
  await expect(owner(page)).toHaveText('');
  await expect(entry(page, 'Play with')).toHaveCount(0);
  await expect(cursor(page)).toHaveText('Resume');

  await tap(page, 'ArrowDown'); // takes the menu, and counts already
  await expect(owner(page)).toHaveText('Menu of Player 1');
  await expect(cursor(page)).toHaveText('Play with: Controller 1');
  await press(page, 1, START);
  await mode(page).toBe('pause');
  await tap(page, 'ArrowRight');
  await expect(cursor(page)).toContainText('Keyboard');
  await tap(page, 'Escape');
  await mode(page).toBe('game');
  await expect(page.locator('#players .cell kbd').first()).toHaveText('Space');

  // A question for a new button goes with its owner, the next press is not the answer
  await press(page, 1, START); await press(page, 1, DOWN); await press(page, 1, DOWN);
  for (let i = 0; i < 3; i++) await press(page, 1, A);
  await mode(page).toBe('controls');
  await press(page, 1, DOWN); await press(page, 1, A);
  const primary = page.locator('#controlsList button', { hasText: 'Primary weapon' });
  await expect(primary).toContainText('press a button');
  await unplug(page, 1);
  await expect(primary).not.toContainText('press a button');
  for (let i = 0; i < 4; i++) await tap(page, 'Escape');
  await mode(page).toBe('game');
  await page.evaluate(() => { (window as any).pads[1].connected = true; });
  await frames(page);

  // Unplugging opens the menu for nobody in particular, so the other player can close it as well
  await unplug(page, 1);
  await mode(page).toBe('pause');
  await expect(owner(page)).toHaveText('');
  await tap(page, 'Enter');
  await mode(page).toBe('game');
});

test('a restored run belongs to the first one who presses something', async ({ page }) => {
  await twoPads(page);
  await page.evaluate(() => { (window as any).pads[1].id = 'another kind'; }); // otherwise it is asked first whose is whose, see sorting.spec.ts
  await frames(page);
  await page.addInitScript(() => { (window as any).pads[1].id = 'another kind'; });
  await reload(page);
  await mode(page).toBe('pause');
  await expect(page.locator('#pauseList button')).toHaveCount(4);
  await expect(cursor(page)).toHaveText('Resume');
  await pads(page, 2);
  await press(page, 1, DOWN);
  await expect(owner(page)).toHaveText('Menu of Player 2');
  await expect(cursor(page)).toHaveText('Play with: Controller 2');
  await press(page, 0, START);
  await mode(page).toBe('pause');
  await press(page, 1, START);
  await mode(page).toBe('game');
});

test('only the clicks of the owner count, also while a new button is asked for', async ({ page }) => {
  await pads(page, 1);
  await press(page, 0, A);
  await page.locator('#slots .slot').nth(1).click({ position: { x: 20, y: 20 } });
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await start(page);

  await press(page, 0, START);
  await expect(owner(page)).toHaveText('Menu of Player 1');
  for (const text of ['Resume', 'Play with', 'Settings', 'Main menu']) await entry(page, text).click();
  await tap(page, 'Escape');
  await mode(page).toBe('pause');
  await expect(cursor(page)).toHaveText('Resume');
  await press(page, 0, DOWN); await press(page, 0, DOWN);
  for (let i = 0; i < 3; i++) await press(page, 0, A);
  await mode(page).toBe('controls');
  await press(page, 0, DOWN); await press(page, 0, A);
  const primary = page.locator('#controlsList button', { hasText: 'Primary weapon' });
  await expect(primary).toContainText('press a button');
  await tap(page, 'Escape');
  await primary.click();
  await expect(primary).toContainText('press a button');
  await press(page, 0, 5);
  await expect(primary).toContainText('RB');
  for (const b of [B, B, B, START]) await press(page, 0, b);
  await mode(page).toBe('game');

  await tap(page, 'Escape');
  await expect(owner(page)).toHaveText('Menu of Player 2');
  await entry(page, 'Settings').click();
  await mode(page).toBe('settings');
  await press(page, 0, B);
  await mode(page).toBe('settings');
});

test('runs and keys from the time of several keyboards still work', async ({ page }) => {
  await start(page);
  await tap(page, 'Escape');
  const run = await page.evaluate(() => localStorage.getItem('rotbox.run')!);
  const leave = (devices: string[], keys: object) => page.evaluate(([r, d, k]) => {
    localStorage.setItem('rotbox.run', JSON.stringify({ ...JSON.parse(r as string), devices: d }));
    localStorage.setItem('rotbox.keys', JSON.stringify(k));
  }, [run, devices, keys] as const);

  // The game saves its run when the page closes, so it has to be over first
  await entry(page, 'Main menu').click();
  await mode(page).toBe('title');
  await leave(['kb2'], { kb2: { up: ['ArrowUp'], primary: ['Numpad1'] } });
  await reload(page);
  await mode(page).toBe('pause');
  await expect(entry(page, 'Play with')).toContainText('Keyboard');
  await tap(page, 'Escape');
  await mode(page).toBe('game');
  await expect(page.locator('#players .cell kbd').first()).toHaveText('Space');

  // Two players with one keyboard are not possible any more
  await tap(page, 'Escape');
  await entry(page, 'Main menu').click();
  await mode(page).toBe('title');
  await leave(['kbm', 'kb2'], { kbm: 5 });
  await reload(page);
  await mode(page).toBe('title');
  await start(page);
});
