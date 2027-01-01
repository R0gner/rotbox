import { expect, test, type Page } from '@playwright/test';
import { beginOnline, createOnline, fakePads, frames, ownClock, press, startClock, startLocal, state, stick, stopClock } from './helpers';

/** After the page was loaded again the browser may have numbered the controllers differently: everybody gets their own before it goes on, see src/sorting.ts */
/* eslint-disable @typescript-eslint/no-explicit-any */
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', SWITCH = '057e-2009-Pro Controller', NAMES = ['Ada', 'Ben', 'Cleo'];
const A = 0, B = 1, X = 2, Y = 3, LEFT = 14;
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
  // What is plugged in: the order is another one after loading
  await page.addInitScript(() => {
    const kinds = JSON.parse(sessionStorage.getItem('test.kinds') ?? 'null') as string[] | null;
    if (!kinds) return;
    kinds.forEach((id, i) => { (window as any).pads[i].id = id; });
    (window as any).padCount = kinds.length;
  });
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const who = (page: Page) => page.locator('#sortWho b');
const plug = (page: Page, kinds: string[]) => page.evaluate((k) => sessionStorage.setItem('test.kinds', JSON.stringify(k)), kinds);
const loaded = async (page: Page) => { await expect(page.locator('body')).toHaveClass(/loaded/); await frames(page); };
const load = async (page: Page, kinds: string[]) => { await plug(page, kinds); await page.reload(); await loaded(page); };
/** What is pressed as soon as the page is there was meant for the fight */
const counts = async (page: Page) => { await expect(page.locator('#sortSkip')).toHaveAttribute('aria-disabled', 'false'); };
const answer = async (page: Page, pad: number, button = A) => { await counts(page); await press(page, pad, button); };
async function open(page: Page, kinds: string[]): Promise<void> {
  await page.goto('/');
  await loaded(page);
  await page.evaluate((names) => names.forEach((n, i) => localStorage.setItem(`rotbox.name.pad${i}`, n)), NAMES);
  await load(page, kinds);
}
async function play(page: Page, kinds: string[]): Promise<void> {
  await open(page, kinds);
  for (let i = 0; i < kinds.length; i++) await press(page, i, A);
  await expect(page.locator('#slots .slot.on')).toHaveCount(kinds.length);
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
}
/** Whom a controller moves. In a pause it goes on first. */
async function moves(page: Page, pad: number): Promise<number[]> {
  const before = (await state(page)).players.map((p) => p.x);
  await stick(page, pad, 1, 0);
  await expect.poll(async () => (await state(page)).players.some((p, i) => p.x > before[i]! + 15)).toBe(true);
  const after = (await state(page)).players.flatMap((p, i) => (p.x > before[i]! + 15 ? [i] : []));
  await stick(page, pad, 0, 0);
  await frames(page);
  return after;
}
const calm = (page: Page) => page.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = true; sim.zn = 0; });

test('controllers of different kinds are recognised under another number, and the names go along', async ({ page }) => {
  await play(page, [XBOX, SWITCH]);
  await load(page, [SWITCH, XBOX]);
  await mode(page).toBe('pause');
  await expect(page.locator('#sort')).toBeHidden();
  await press(page, 0, 13);
  await expect(page.locator('#pause .whose')).toContainText('Ben');
  await press(page, 0, 9);
  await mode(page).toBe('game');
  await calm(page);
  expect(await moves(page, 0)).toEqual([1]);
  expect(await moves(page, 1)).toEqual([0]);
});

test('of the same kind everybody is asked, one after the other, while the game stands still', async ({ page }) => {
  await ownClock(page);
  await play(page, [XBOX, XBOX, XBOX]);
  await stopClock(page);
  await load(page, [XBOX, XBOX, XBOX]);
  await mode(page).toBe('sort');
  const { time } = await state(page);
  await expect(who(page)).toHaveText('Ada');
  await expect(page.locator('#sortAgain')).toBeHidden();
  await press(page, 1, A); // too early
  await expect(who(page)).toHaveText('Ada');
  await expect(page.locator('#sortSkip')).toHaveAttribute('aria-disabled', 'true');
  await startClock(page);
  await answer(page, 2, LEFT); // moves something, says nothing
  await expect(who(page)).toHaveText('Ada');
  await answer(page, 2);
  await expect(who(page)).toHaveText('Ben');
  await expect(page.locator('#sortDone')).toHaveText('Ada');
  expect((await state(page)).time).toBe(time);
  await answer(page, 0);
  // The last one has what is left
  await mode(page).toBe('pause');
  await press(page, 1, 13);
  await expect(page.locator('#pause .whose')).toContainText('Cleo');
  await press(page, 1, 9);
  await mode(page).toBe('game');
  await calm(page);
  expect(await moves(page, 2)).toEqual([0]);
  expect(await moves(page, 0)).toEqual([1]);
  // And it is kept: loaded in the same order again the question is the same, with the same names
  await load(page, [XBOX, XBOX, XBOX]);
  await mode(page).toBe('sort');
  await expect(who(page)).toHaveText('Ada');
});

test('somebody is not here, and a wrong press is taken back: with controllers, the keyboard and the mouse', async ({ page }) => {
  await play(page, [XBOX, XBOX, XBOX]);
  await load(page, [XBOX, XBOX, XBOX]);
  await mode(page).toBe('sort');
  await answer(page, 1);
  await expect(who(page)).toHaveText('Ben');
  await answer(page, 1, X); // Ada has theirs: going back asks again
  await expect(who(page)).toHaveText('Ada');
  await answer(page, 0);
  await expect(who(page)).toHaveText('Ben');
  await counts(page);
  await page.locator('#sortAgain').click();
  await expect(who(page)).toHaveText('Ada');
  await answer(page, 2, Y); // any of them may say so
  await expect(who(page)).toHaveText('Ben');
  await counts(page);
  await page.locator('#sortSkip').click();
  await expect(who(page)).toHaveText('Cleo');
  await answer(page, 2);
  await mode(page).toBe('pause');
  // Whoever comes later just presses
  await press(page, 0, 13);
  await expect(page.locator('#pause .whose')).toContainText('Ada');
});

test('alone at the screen nobody is asked, whatever number the controller has', async ({ page }) => {
  await play(page, [XBOX]);
  await load(page, [SWITCH, XBOX]);
  await mode(page).toBe('pause');
  await press(page, 1, 9);
  await mode(page).toBe('game');
  await calm(page);
  expect(await moves(page, 1)).toEqual([0]);
});

test('a place online: the round is paused for the question, and everybody plays their own', async ({ page }) => {
  await open(page, [XBOX, XBOX]);
  await createOnline(page, 2);
  await beginOnline(page);
  await mode(page).toBe('game');
  const { own } = await state(page);
  await load(page, [XBOX, XBOX]);
  await mode(page).toBe('sort');
  await expect(who(page)).toHaveText('Ada');
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.net?.pause?.by ?? null)).toBe(own[0]);
  await answer(page, 1, B);
  await mode(page).toBe('game');
  expect((await state(page)).own).toEqual(own);
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.net.pause), { timeout: 10_000 }).toBeNull();
  const names = await page.evaluate(() => (window as any).__ROTBOX__.net.profiles.slice(0, 2).map((p: any) => p?.name));
  expect(names).toEqual(['Ada', 'Ben']);
  expect(await moves(page, 1)).toEqual([own[0]]);
  expect(await moves(page, 0)).toEqual([own[1]]);
});
