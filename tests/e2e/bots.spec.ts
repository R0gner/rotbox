import { expect, test, type Browser, type Page } from '@playwright/test';
import { begin, beginByKey, beginOnline, createOnline, fakePads, frames, joinOnline, press, seats, shot, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
async function open(page: Page, pads = 0, path = '/?seed=5'): Promise<Page> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  return page;
}
const visitor = async (browser: Browser, path = '/') => open(await (await browser.newContext()).newPage(), 0, path);
test.beforeEach(() => { errors = []; });
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, ...keys: string[]) => { for (const k of keys) { await page.keyboard.press(k, { delay: 60 }); await frames(page); } };
/** The cards on the screen that is open, with bots or people */
const cards = (page: Page) => page.locator('.screen:visible .slot');
const bots = (page: Page) => page.locator('.screen:visible .slot.bot');
/** Character and skill of every bot as they are on screen */
const shown = (page: Page) => expect.poll(() => bots(page).evaluateAll((all) => all.map((e) => `${e.querySelector('strong')!.textContent} ${e.querySelector('.skills .on')!.textContent}`)));
const team = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.players.map((p: any) => (p.cpu ? `${p.char} ${p.cpu}` : p.char)) as string[]);
const LEFT = 14, RIGHT = 15, UP = 12, DOWN = 13;

test('mouse: add bots, choose characters and skills, remove one, play, restart and reload with the same ones', async ({ page }) => {
  await open(page);
  await seats(page);
  await cards(page).nth(1).locator('.add').click();
  await expect(page.locator('#slots .slot.on:not(.bot)')).toHaveCount(1); // whoever came with the mouse, and nobody else
  await shown(page).toEqual(['Acrobat normal']);
  await bots(page).first().locator('[data-step="-1"]').click();
  await bots(page).first().getByRole('button', { name: 'hard' }).click();
  await shown(page).toEqual(['All-Rounder hard']);
  await cards(page).nth(2).locator('.add').click(); // as good as the one before
  await cards(page).nth(3).locator('.add').click();
  await expect(bots(page)).toHaveCount(3);
  // Two more, then every seat is taken
  for (const n of [4, 5]) { await page.locator('.screen:visible .add').click(); await expect(bots(page)).toHaveCount(n); }
  await expect(page.locator('.screen:visible .add')).toHaveCount(0);
  for (const n of [4, 3]) { await bots(page).last().locator('.remove').click(); await expect(bots(page)).toHaveCount(n); }
  await bots(page).nth(1).locator('.remove').click();
  await expect(bots(page)).toHaveCount(2);
  await bots(page).nth(1).getByRole('button', { name: 'easy' }).click();
  for (let i = 0; i < 20 && (await bots(page).nth(1).locator('strong').textContent()) !== 'Ninja'; i++) { await bots(page).nth(1).locator('[data-step="1"]').click(); await frames(page); }
  await shown(page).toEqual(['All-Rounder hard', 'Ninja easy']);
  await page.locator('#setupList button', { hasText: 'Friendly fire' }).click();
  await shot(page, 'bots-mouse');

  await startLocal(page);
  const wanted = ['survivor', 'survivor hard', 'ninja easy'];
  expect(await team(page)).toEqual(wanted);
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.friendlyFire)).toBe(true);
  await expect(page.locator('#players .pl.far')).toHaveCount(2);
  // Bots shop by themselves, only the person has a column
  await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
  await expect(page.locator('#shop .col')).toHaveCount(1);
  await expect.poll(async () => (await state(page)).players[1].ready).toBe(true);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.startWave(); s.players.forEach((p: any) => s.hurtPlayer(p, 9999, 0, 0)); });
  await mode(page).toBe('over');
  await page.locator('#overList [data-i="0"]').click();
  await mode(page).toBe('game');
  expect(await team(page)).toEqual(wanted);

  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await seats(page);
  await shown(page).toEqual(['All-Rounder hard', 'Ninja easy']);
});

test('only the keyboard: up to the bots, change one, back to the own card, remove it, play', async ({ page }) => {
  await open(page);
  await tap(page, 'Space', 'ArrowUp');
  await expect(page.locator('.add.cur')).toHaveText('+ Add a bot Space');
  await tap(page, 'Space');
  // The cursor is on the new bot, left and right are for it now
  await expect(bots(page).first()).toHaveClass(/cur/);
  await expect(bots(page).first().locator('small')).toHaveText(/^\s*characterSpace skillC remove$/);
  await expect(cards(page).first().locator('small')).toHaveText(/back to you$/);
  await tap(page, 'ArrowRight', 'Enter');
  await shown(page).toEqual(['Bulldozer hard']);
  await expect(cards(page).first().locator('strong')).toHaveText('All-Rounder');

  await tap(page, 'ArrowDown', 'Enter', 'Enter'); // another one, one step up in skill
  await shown(page).toEqual(['Bulldozer hard', 'Acrobat easy']);
  await tap(page, 'ArrowDown', 'ArrowDown'); // past the button into the menu
  await expect(page.locator('#setupList .cur')).toContainText('Go');
  await expect(page.locator('#slots .cur')).toHaveCount(0);
  await tap(page, 'KeyD');
  await expect(cards(page).first().locator('strong')).toHaveText('Acrobat');
  await shown(page).toEqual(['Bulldozer hard', 'Acrobat easy']);

  await tap(page, 'ArrowUp', 'Escape', 'Escape'); // back to the own card, also when pressed twice
  await expect(page.locator('#setupList .cur')).toContainText('Go');
  await expect(cards(page).first()).toHaveClass(/on/);
  await tap(page, 'ArrowUp', 'ArrowUp', 'KeyC');
  await shown(page).toEqual(['Bulldozer hard']);
  await expect(cards(page).first()).toHaveClass(/on/);
  await tap(page, 'ArrowDown');
  await beginByKey(page);
  await mode(page).toBe('game');
  expect(await team(page)).toEqual(['acrobat', 'tank hard']);
});

test('only controllers: change a bot while the other one changes their own character, people take the seats of bots', async ({ page }) => {
  await open(page, 3);
  await press(page, 0, 0);
  await press(page, 0, UP); await press(page, 0, 0);
  await press(page, 0, RIGHT); await press(page, 0, 0);
  await shown(page).toEqual(['Bulldozer hard']);
  for (let i = 0; i < 4; i++) { await press(page, 0, DOWN); await press(page, 0, 0); }
  await shown(page).toEqual(['Bulldozer hard', 'Acrobat hard', 'Gunner hard', 'Tinkerer hard', 'Ninja hard']);

  // Every seat is taken: a person still gets one, the last bot goes
  await press(page, 0, DOWN);
  await expect(bots(page).last()).toContainText('A Controller joins instead');
  await press(page, 0, UP);
  await press(page, 1, 0);
  await shown(page).toEqual(['Bulldozer hard', 'Acrobat hard', 'Gunner hard', 'Tinkerer hard']);
  await expect(cards(page).nth(1).locator('.name')).toBeVisible();
  // The cursor stays with whoever has it, the others go on with their own card
  await expect(bots(page).last()).toHaveClass(/cur/);
  await press(page, 1, RIGHT); await press(page, 1, 0);
  await expect(cards(page).nth(1).locator('strong')).toHaveText('Acrobat');
  await press(page, 0, LEFT);
  await shown(page).toEqual(['Bulldozer hard', 'Acrobat hard', 'Gunner hard', 'Gunner hard']);
  await shot(page, 'bots-pads');
  await page.waitForTimeout(2500);
  await press(page, 1, 1); await press(page, 1, 1); await press(page, 1, 3); // not ready any more, then leaves, the bots stay
  await expect(cards(page).last()).toContainText('Free');
  await expect(bots(page)).toHaveCount(4);
  // The free seat comes next, the bot before it is one up
  for (const n of [3, 2, 1]) { if (n < 3) await press(page, 0, UP); await press(page, 0, 3); await expect(bots(page)).toHaveCount(n); }

  for (let i = 0; i < 10 && !(await page.locator('#setupList [data-i="0"].cur').count()); i++) await press(page, 0, DOWN);
  await begin(page);
  await mode(page).toBe('game');
  expect(await team(page)).toEqual(['survivor', 'tank hard']);
});

test('settings of older versions keep their bots', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('rotbox.setup', JSON.stringify({ friendlyFire: true, bots: 2, skill: 'hard' })));
  await open(page);
  await seats(page);
  await shown(page).toEqual(['All-Rounder hard', 'All-Rounder hard']);
  await expect(page.locator('#setupList button', { hasText: 'Friendly fire' })).toHaveText('Friendly fire: on');
});

test('online: the host sets up the bots, guests see them and take their seats', async ({ browser }) => {
  const a = await visitor(browser);
  await tap(a, 'Space');
  for (let i = 0; i < 5; i++) { await a.locator('#slots .add').first().click(); await expect(a.locator('#slots .slot.bot')).toHaveCount(i + 1); }
  await a.locator('#close').click();
  await mode(a).toBe('title');
  await createOnline(a);
  await shown(a).toEqual(['Acrobat normal', 'Bulldozer normal', 'Gunner normal', 'Tinkerer normal', 'Ninja normal']);
  for (let i = 0; i < 9 && !/cur/.test((await bots(a).first().getAttribute('class'))!); i++) await tap(a, 'ArrowUp'); // the first of them
  await expect(bots(a).first()).toHaveClass(/cur/);
  await tap(a, 'ArrowRight', 'Enter');
  await shown(a).toEqual(['Bulldozer hard', 'Bulldozer normal', 'Gunner normal', 'Tinkerer normal', 'Ninja normal']);

  const b = await visitor(browser, `/#${(await state(a)).code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  for (const p of [a, b]) await shown(p).toEqual(['Bulldozer hard', 'Bulldozer normal', 'Gunner normal', 'Tinkerer normal']);
  await expect(b.locator('#lobbySeats :is(.add, .remove, .bot [data-step])')).toHaveCount(0);
  await expect(b.locator('#lobbySettings')).toContainText('Friendly fire off');
  await shot(a, 'bots-lobby-host');
  await shot(b, 'bots-lobby-guest');
  for (const n of [3, 2, 1]) { await bots(a).nth(1).locator('.remove').click(); await expect(b.locator('#lobbySeats .bot')).toHaveCount(n); }
  await expect(cards(b).nth(3)).toContainText('Free');

  await beginOnline(a);
  for (const p of [a, b]) { await mode(p).toBe('game'); await expect.poll(() => team(p)).toEqual(['survivor', 'survivor', 'tank hard']); }
  for (const p of [a, b]) await p.context().close();
});
