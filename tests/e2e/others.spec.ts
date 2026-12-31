import { expect, test, type Browser, type Page } from '@playwright/test';
import { begin, createOnline, fakePads, frames, joinOnline, press, seats, shot, startLocal, state } from './helpers';

/** "Other characters": out of a run back to the choice of characters. What the server allows is in tests/unit/others.test.ts. */
/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(() => { errors = []; });
test.afterEach(async ({ browser }) => { expect(errors).toEqual([]); for (const c of browser.contexts()) await c.close(); });

const A = 0, B = 1, UP = 12, DOWN = 13, RIGHT = 15, START = 9;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode, { timeout: 15_000 });
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const entry = (page: Page, list: string, text: string) => page.locator(`#${list} button`, { hasText: text });
const chars = async (page: Page) => (await state(page)).players.map((p) => p.char);
const saved = (page: Page) => page.evaluate(() => localStorage.getItem('rotbox.run') !== null);
/** The names on the cards of everybody who takes part */
const cards = (page: Page) => page.locator('.screen:visible .slot.on strong');
async function open(page: Page, path = '/', pads = 0): Promise<Page> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
  return page;
}
const defeat = (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = false; for (const p of s.players) { p.invuln = 0; s.hurtPlayer(p, 9999, 0, 0); } });
/** Down to an entry and confirm, with nothing but a controller */
async function pick(page: Page, list: string, text: string): Promise<void> {
  await expect(entry(page, list, text)).toBeVisible();
  for (let i = 0; i < 9 && !(await page.locator(`#${list} .cur`, { hasText: text }).count()); i++) await press(page, 0, DOWN);
  // Going on for everybody has to be held, a question before it is only pressed
  if (await page.locator(`#${list} .cur > u`).count()) await begin(page, 0, A); else await press(page, 0, A);
}

test('from the pause menu it asks first, then everybody is still there with their character, and the run is gone', async ({ page }) => {
  await open(page, '/', 1);
  await seats(page);
  await press(page, 0, A);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await press(page, 0, RIGHT);
  await page.locator('#slots .add').first().click();
  const before = await cards(page).allTextContents();
  expect(before).toHaveLength(3);
  await entry(page, 'setupList', 'Friendly fire').click();
  await startLocal(page);
  const played = await chars(page);
  expect(await saved(page)).toBe(true);

  await tap(page, 'Escape');
  await mode(page).toBe('pause');
  await entry(page, 'pauseList', 'Other characters').click();
  await mode(page).toBe('ask');
  await expect(page.locator('#ask')).toContainText('Play with other characters?');
  // The question belongs to the menu: the game stands still, and only its owner answers
  const { time } = await state(page);
  await press(page, 0, DOWN); await press(page, 0, A);
  await page.waitForTimeout(300);
  expect(await state(page)).toMatchObject({ mode: 'ask', time });
  await entry(page, 'askList', 'Stay').click();
  await mode(page).toBe('pause');
  await tap(page, 'Escape');
  await mode(page).toBe('game');
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(time);

  await tap(page, 'Escape');
  await entry(page, 'pauseList', 'Other characters').click();
  await entry(page, 'askList', 'Other characters').click();
  await mode(page).toBe('setup');
  expect(await cards(page).allTextContents()).toEqual(before);
  await expect(entry(page, 'setupList', 'Friendly fire')).toContainText('on');
  expect(await saved(page)).toBe(false);
  // Whoever changes nothing only has to start
  await startLocal(page);
  expect(await chars(page)).toEqual(played);
});

test('after a defeat it needs no question, but it does at the goal, all of it with a controller', async ({ page }) => {
  await open(page, '/', 1);
  await press(page, 0, A);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await begin(page);
  await mode(page).toBe('game');
  const [first] = await chars(page);
  await defeat(page);
  await mode(page).toBe('over');
  // Still pressing when the screen comes: that was meant for the fight
  await press(page, 0, DOWN);
  await page.evaluate(() => document.querySelector<HTMLElement>('#overList .cur')!.dataset.i).then((i) => expect(i).toBe('1'));
  await page.waitForTimeout(1000);
  await pick(page, 'overList', 'Other characters');
  await mode(page).toBe('setup');
  await press(page, 0, RIGHT);
  await begin(page);
  await mode(page).toBe('game');
  expect((await chars(page))[0]).not.toBe(first);

  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 20; s.openShop(); });
  await mode(page).toBe('over');
  await page.waitForTimeout(1000);
  await pick(page, 'overList', 'Other characters');
  await mode(page).toBe('ask');
  await press(page, 0, B);
  await mode(page).toBe('over');
  await page.waitForTimeout(1000);
  await pick(page, 'overList', 'Other characters');
  await mode(page).toBe('ask');
  await pick(page, 'askList', 'Other characters');
  await mode(page).toBe('setup');
});

test('the lab has no such entry', async ({ page }) => {
  await open(page, '/?lab=hunter');
  await mode(page).toBe('game');
  await tap(page, 'Escape');
  await expect(entry(page, 'pauseList', 'Main menu')).toBeVisible();
  await expect(entry(page, 'pauseList', 'Other characters')).toHaveCount(0);
});

test('online the host leads everybody back to the lobby of the same game, whatever they have open', async ({ browser }) => {
  const visitor = async (b: Browser, path = '/', pads = 0) => open(await (await b.newContext()).newPage(), path, pads);
  const a = await visitor(browser);
  await createOnline(a);
  const { code } = await state(a), b = await visitor(browser, `/#${code}`, 1);
  await joinOnline(b, 0);
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');

  // The guest does not see it, and is deep in the settings when it happens
  await press(b, 0, START);
  await expect(entry(b, 'pauseList', 'Leave game')).toBeVisible();
  await expect(entry(b, 'pauseList', 'Other characters')).toHaveCount(0);
  await pick(b, 'pauseList', 'Settings');
  await mode(b).toBe('settings');
  await tap(a, 'Escape');
  await entry(a, 'pauseList', 'Other characters').click();
  await expect(a.locator('#askText')).toContainText('for everybody');
  await shot(a, 'others-ask-online');
  // Whoever is pressing at that moment meant something else, so it must not start the game at once
  const hasty = b.evaluate(async () => {
    const r = (window as any).__ROTBOX__, frame = () => new Promise(requestAnimationFrame), start = () => document.querySelector<HTMLElement>('#lobbyList [data-i="0"]');
    while (r.mode !== 'lobby') await frame();
    const a = (window as any).pads[0].buttons[0];
    a.pressed = true;
    await frame(); await frame();
    a.pressed = false;
    start()?.click();
    await frame();
    return start() !== null;
  });
  await entry(a, 'askList', 'Other characters').click();
  for (const p of [a, b]) await mode(p).toBe('lobby');
  expect(await hasty).toBe(true);
  await b.waitForTimeout(500);
  for (const p of [a, b]) await mode(p).toBe('lobby');
  await expect(b.locator('#toasts')).toContainText('wants to play with other characters');
  await expect(a.locator('#toasts')).not.toContainText('other characters');
  for (const p of [a, b]) { expect((await state(p)).code).toBe(code); await expect(p.locator('#lobbySeats .slot.on')).toHaveCount(2); await expect(p.locator('#hold')).toBeHidden(); }

  // Somebody else can join, characters are chosen, and it goes on
  const c = await visitor(browser, `/#${code}`);
  await joinOnline(c);
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(3);
  await b.waitForTimeout(700);
  await press(b, 0, RIGHT);
  await press(b, 0, UP);
  const shown = await cards(b).nth(1).textContent();
  await expect(cards(a).nth(1)).toHaveText(shown!);
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b, c]) await mode(p).toBe('game');
  const all = await chars(b);
  expect(all).toHaveLength(3);
  expect(all[1]).not.toBe(all[2]);
  await expect.poll(async () => (await state(b)).time).toBeGreaterThan(0.2);
});
