import { expect, test, type Page } from '@playwright/test';
import { begin, beginByKey, createOnline, fakePads, frames, go, press, seats, startLocal, state } from './helpers';

/** How the menus hang together: who gets a seat when, where back leads, and what one press is enough for */
/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel' });
let errors: string[] = [];
test.beforeEach(() => { errors = []; });
test.afterEach(() => expect(errors).toEqual([]));

const A = 0, B = 1, X = 2, Y = 3, DOWN = 13;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, ...keys: string[]) => { for (const k of keys) { await page.keyboard.press(k, { delay: 60 }); await frames(page); } };
const taken = (page: Page) => page.locator('#slots .slot.on');
async function open(page: Page, path = '/?seed=5', pads = 0): Promise<void> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
}

test('the same button takes a seat and starts a game when it is held, whatever somebody plays with', async ({ browser }) => {
  const ways: [string, (page: Page) => Promise<void>, ((page: Page) => Promise<void>)?][] = [
    ['Space', (p) => tap(p, 'Space'), (p) => beginByKey(p, 'Space')], ['Enter', (p) => tap(p, 'Enter'), (p) => beginByKey(p)], ['a controller', (p) => press(p, 0, A), (p) => begin(p, 0, A)],
    ['the mouse', async (p) => { await p.locator('.list button:visible').first().click(); await frames(p); }],
  ];
  for (const [name, confirm, hold = confirm] of ways) {
    const page = await (await browser.newContext()).newPage();
    await open(page, '/?seed=5', 1);
    await expect(page.locator('#titleList .cur')).toHaveText('Play');
    await expect(page.locator('#title .slot')).toHaveCount(0);
    await confirm(page);
    await mode(page).toBe('setup');
    await expect(taken(page), name).toHaveCount(1);
    await expect(page.locator('#setupList .cur')).toContainText('Go');
    await hold(page);
    await mode(page).toBe('game');
    expect((await state(page)).players, name).toHaveLength(1);
    await page.context().close();
  }
});

test('the others join at the cards, back asks each of them in their own card, the last one closes the screen', async ({ page }) => {
  await open(page, '/?seed=5', 2);
  await press(page, 0, A);
  await mode(page).toBe('setup');
  await press(page, 1, A);
  await tap(page, 'Space');
  await expect(taken(page)).toHaveCount(3);
  // Pressing back twice changes nothing, and neither does confirming: staying comes first
  const question = page.locator('#slots .leaving');
  await tap(page, 'Escape');
  await expect(question).toHaveText(/^Give up your seat\?.*Space\s*Stay\s*C\s*Give up the seat$/);
  await press(page, 0, 15); // the others go on meanwhile
  await expect(taken(page).first().locator('strong')).not.toHaveText('All-Rounder');
  await tap(page, 'Escape');
  await expect(question).toHaveCount(0);
  for (const [back, stay] of [[X, A], [B, B], [X, 9]] as const) { await press(page, 1, back); await expect(question).toHaveCount(1); await press(page, 1, stay); await expect(question).toHaveCount(0); }
  await expect(taken(page)).toHaveCount(3);
  await mode(page).toBe('setup');
  await tap(page, 'Escape', 'KeyC');
  await expect(taken(page)).toHaveCount(2);
  await mode(page).toBe('setup');
  await page.waitForTimeout(2500); // right after somebody has come back does nothing, that might be a mistake
  await press(page, 0, X); await press(page, 0, Y);
  await expect(taken(page)).toHaveCount(1);
  await mode(page).toBe('setup');
  await press(page, 1, B);
  await mode(page).toBe('title');
  await expect(page.locator('#titleList .cur')).toHaveText('Play');
  // Everybody is free again
  await press(page, 1, A);
  await expect(taken(page)).toHaveCount(1);
});

test('the entry goes back for everybody, the button in the corner asks first, and nobody is left over', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  const corner = async () => { await page.locator('#close').click(); await mode(page).toBe('ask'); await expect(page.locator('#askList .cur')).toHaveText('Stay'); await go(page, 'Main menu'); };
  for (const leave of [corner, () => go(page, 'Back')]) {
    await seats(page);
    await press(page, 0, A);
    await expect(taken(page)).toHaveCount(2);
    await leave();
    await mode(page).toBe('title');
    await frames(page);
    await seats(page);
    await expect(taken(page)).toHaveCount(1);
    await page.locator('#close').click();
    await mode(page).toBe('title');
  }
});

test('after a game the same people are still there', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  await seats(page);
  await press(page, 0, A);
  await expect(taken(page)).toHaveCount(2);
  await startLocal(page);
  await tap(page, 'Escape');
  await go(page, 'Main menu');
  await mode(page).toBe('title');
  await seats(page);
  await expect(taken(page)).toHaveCount(2);
});

test('the corners of the title: down leads there, left and right change between them, up leads back', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  const cur = page.locator('#title .cur');
  for (let i = 0; i < 3; i++) await press(page, 0, DOWN);
  await expect(cur).toHaveText('Dev');
  await press(page, 0, 15);
  await expect(cur).toHaveText('EN');
  await press(page, 0, A);
  await expect(cur).toHaveText('DE');
  await expect(page.locator('#titleList button').first()).toHaveText('Spielen');
  await press(page, 0, 14);
  await expect(cur).toHaveText('Dev');
  await press(page, 0, 12);
  await expect(cur).toHaveText('Einstellungen');
});

test('Escape on the title starts nothing and picks nothing', async ({ page }) => {
  await open(page);
  await tap(page, 'Escape');
  expect((await state(page)).mode).toBe('title');
  await tap(page, 'ArrowDown', 'Escape');
  expect((await state(page)).mode).toBe('title');
});

test('an invitation: one press joins, whatever somebody plays with', async ({ page, browser }) => {
  test.setTimeout(120_000); // three browsers one after the other, on a busy machine as well
  await open(page, '/');
  await createOnline(page);
  const { code } = await state(page);
  for (const [n, confirm] of [(p: Page) => tap(p, 'Space'), (p: Page) => press(p, 0, A)].entries()) {
    const guest = await (await browser.newContext()).newPage();
    await open(guest, `/#${code}`, 1);
    await mode(guest).toBe('online');
    await expect(guest.locator('#onlineList .cur')).toContainText(code);
    await confirm(guest);
    await mode(guest).toBe('lobby');
    expect((await state(guest)).own, `guest ${n}`).toHaveLength(1);
    await guest.context().close();
    // The place waits for a moment, the page might only be loading again
    await expect(page.locator('#lobbySeats .slot.on')).toHaveCount(1, { timeout: 20_000 });
  }
});

test('changing keys starts with what the menu was opened with', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  await go(page, 'Settings', 'Controls');
  for (const [confirm, back, what] of [[() => press(page, 0, A), () => press(page, 0, B), 'Controller'], [() => tap(page, 'Enter'), () => tap(page, 'Escape'), 'Keyboard']] as const) {
    await confirm();
    await mode(page).toBe('controls');
    await expect(page.locator('#controlsList button').first()).toContainText(what);
    await back();
    await mode(page).toBe('steering');
  }
});
