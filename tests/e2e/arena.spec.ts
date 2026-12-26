import { expect, test, type Browser, type Page } from '@playwright/test';
import { createOnline, fakePads, fight, frames, joinOnline, press, shot, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
async function open(browser: Browser, path = '/', pads = 1): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  return page;
}
const mode = (page: Page, timeout = 5000) => expect.poll(async () => (await state(page)).mode, { timeout });
const wins = (page: Page) => page.evaluate(() => [...(window as any).__ROTBOX__.sim.arena.wins] as number[]);
const option = (page: Page, list: string, text: string) => page.locator(`#${list} button`, { hasText: text });
/** As many rounds as a short match has */
async function shortMatch(page: Page, list: string): Promise<void> {
  await option(page, list, 'Arena').click();
  for (let i = 0; i < 4 && !(await option(page, list, 'Rounds: 3').count()); i++) { await option(page, list, 'Rounds').click(); await frames(page); }
  await expect(option(page, list, 'Rounds: 3')).toBeVisible();
}
test.beforeEach(() => { errors = []; });
test.afterEach(async ({ browser }) => { expect(errors).toEqual([]); for (const c of browser.contexts()) await c.close(); });

test('a whole match on one screen against a bot, with a reload in between and a rematch', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await open(browser);
  await press(page, 0, 0);
  await shortMatch(page, 'setupList');
  // Alone there is nobody to fight
  await page.locator('#setupList [data-i="0"]').click();
  await expect(page.locator('#setupNote')).toContainText('at least two');
  expect((await state(page)).mode).toBe('setup');
  await press(page, 0, 0); // the cursor is on a card to add a bot
  await expect(page.locator('#slots .slot.bot')).toHaveCount(1);
  await page.locator('#slots .slot.bot').getByRole('button', { name: 'easy' }).click();
  await page.locator('#setupList [data-i="0"]').click();
  await mode(page).toBe('game');
  await expect(page.locator('#hold')).toContainText('Round 1 of 3');
  await expect(page.locator('#score span')).toHaveCount(2);
  await fight(page, 1);

  for (let round = 1; ; round++) {
    await mode(page, 90_000).toMatch(/shop|over/);
    expect((await wins(page)).reduce((a, b) => a + b)).toBeLessThanOrEqual(round);
    if ((await state(page)).mode === 'over') break;
    await expect(page.locator('#shopTeam')).toContainText('Player 1');
    const { money } = (await state(page)).players[0];
    expect(money).toBeGreaterThan(30);
    if (round === 1) {
      const before = await wins(page);
      await page.reload();
      await expect(page.locator('body')).toHaveClass(/loaded/);
      expect(await wins(page)).toEqual(before);
      await fight(page, 1);
      await mode(page).toBe('pause');
      await press(page, 0, 0);
      await mode(page).toBe('shop');
    }
    await page.locator('#shop .btn.go').click();
    await mode(page).toBe('game');
  }
  const total = await wins(page), best = Math.max(...total);
  expect(total.filter((n) => n === best)).toHaveLength(1);
  await expect(page.locator('#over')).toContainText(`Player ${total.indexOf(best) + 1}`);
  await shot(page, 'arena-over');
  await page.locator('#overList [data-i="0"]').click();
  await mode(page).toBe('game');
  expect(await wins(page)).toEqual([0, 0]);
});

test('a match online between two people: the host chooses, both see the same, and leaving gives it away', async ({ browser }) => {
  test.setTimeout(300_000);
  const a = await open(browser), b = await open(browser);
  await createOnline(a, 1);
  await shortMatch(a, 'lobbyList');
  await a.locator('#lobbyList [data-i="0"]').click(); // alone it does not start
  await a.waitForTimeout(300);
  expect((await state(a)).mode).toBe('lobby');
  await b.evaluate((code) => { location.hash = code; }, (await state(a)).code);
  await joinOnline(b, 0);
  await mode(b).toBe('lobby');
  await expect(b.locator('#lobbySettings')).toContainText('Arena');
  await expect(b.locator('#lobbySettings')).toContainText('3 rounds');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) { await mode(p).toBe('game'); await expect(p.locator('#hold')).toContainText('Round 1 of 3'); await fight(p, 1); }

  for (;;) {
    await mode(a, 90_000).toMatch(/shop|over/);
    await mode(b).toBe((await state(a)).mode);
    expect(await wins(b)).toEqual(await wins(a));
    if ((await state(a)).mode === 'over') break;
    for (const p of [a, b]) await p.locator('#shop .btn.go').click();
    await mode(a, 10_000).toBe('game');
  }
  expect(await a.locator('#over h2').textContent()).toBe(await b.locator('#over h2').textContent());
  // At the end the guest may lead everybody back to the lobby as well, and the arena stays chosen
  await b.locator('#overList button', { hasText: 'Other characters' }).click();
  for (const p of [a, b]) await mode(p).toBe('lobby');
  await expect(a.locator('#toasts')).toContainText('wants to play with other characters');
  await expect(b.locator('#lobbySettings')).toContainText('3 rounds');
  await a.waitForTimeout(700);
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  expect(await wins(b)).toEqual([0, 0]);

  await b.context().close();
  await mode(a, 200_000).toMatch(/shop|over/);
  expect((await wins(a))[1]).toBe(0);
});

test('a menu holds the countdown of an online round and later the clock of the ring', async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await open(browser), b = await open(browser), clock = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.arena.t as number);
  await createOnline(a, 1);
  await option(a, 'lobbyList', 'Arena').click();
  await b.evaluate((code) => { location.hash = code; }, (await state(a)).code);
  await joinOnline(b, 0);
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await expect(p.locator('#hold')).toContainText('Round 1 of');
  const pauseAndGoOn = async () => {
    await press(a, 0, 9);
    await mode(a).toBe('pause');
    await expect(b.locator('#hold')).toContainText('Paused by');
    await b.waitForTimeout(500);
    const before = [await clock(a), await clock(b)];
    await b.waitForTimeout(4000);
    expect([await clock(a), await clock(b)]).toEqual(before);
    await press(a, 0, 1);
    await mode(a).toBe('game');
    await expect.poll(() => clock(b), { timeout: 10_000 }).toBeGreaterThan(before[1]!);
    for (const p of [a, b]) await expect(p.locator('#hold')).toBeHidden();
    return before[1];
  };
  expect(await pauseAndGoOn()).toBe(0);
  expect(await pauseAndGoOn()).toBeGreaterThan(0);
  for (const p of [a, b]) await p.context().close();
});

test('four cards, the entries of the arena and the button hints fit, in both languages', async ({ browser }) => {
  test.setTimeout(240_000);
  const bots = ['necromancer', 'engineer', 'survivor'].map((char) => ({ char, skill: 'normal' }));
  for (const [locale, width, height] of [['de-DE', 1280, 720], ['en-US', 1280, 720], ['de-DE', 1920, 1080], ['en-US', 1920, 1080]] as const) {
    const page = await (await browser.newContext({ locale, viewport: { width, height } })).newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await fakePads(page, 1);
    await page.addInitScript((s) => { if (!localStorage.getItem('rotbox.setup')) localStorage.setItem('rotbox.setup', JSON.stringify(s)); }, { mode: 'arena', rounds: 10, bots });
    await page.goto('/?seed=5');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await press(page, 0, 0);
    /** Pixels that something would have to be scrolled */
    const hidden = (cards: string, list: string) => page.evaluate((ids) => ids.map((id) => { const e = document.getElementById(id)!; return e.scrollHeight - e.clientHeight; }), [cards, list]);
    await expect(page.locator('#slots .slot.on')).toHaveCount(4);
    await expect(page.locator('.guide')).toBeVisible();
    expect(await hidden('slots', 'setupList'), `setup ${locale} ${height}`).toEqual([0, 0]);
    await shot(page, `arena-overview-${locale}-${height}`);
    await press(page, 0, 1);
    await mode(page).toBe('title');
    await createOnline(page, 1);
    await expect(page.locator('#lobbySeats .slot.on')).toHaveCount(4);
    await frames(page);
    expect(await hidden('lobbySeats', 'lobbyList'), `lobby ${locale} ${height}`).toEqual([0, 0]);
    await shot(page, `arena-lobby-${locale}-${height}`);
    await page.context().close();
  }
});
