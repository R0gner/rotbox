/** Everybody chooses a character and says that they are ready, see "Ready" in docs/look.md. The lobby of Couchgames plays it in lobby.spec.ts and visit.spec.ts. */
import { expect, test, type Page } from '@playwright/test';
import { createOnline, fakePads, frames, hit, joinOnline, press, seats, shot, state, unplug } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const A = 0, X = 2, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const ready = (page: Page) => page.locator('.slots:visible .sure.on');
const begins = (page: Page) => page.locator('.list:visible button:has(> u)');
const put = (page: Page, pad: number, down: boolean) => page.evaluate(([p, d]) => { (window as any).pads[p as number].buttons[0].pressed = d; }, [pad, down] as const);
/** Holds it for longer than is needed */
const long = async (page: Page, pad: number) => { await put(page, pad, true); await page.waitForTimeout(1000); await put(page, pad, false); await frames(page); };
const chars = (page: Page) => page.locator('.slots:visible .slot.on .who strong').allTextContents();
/** Where everything stands that could move, and whatever has more words than room */
const places = (page: Page) => page.evaluate(() => {
  const all = [...document.querySelectorAll<HTMLElement>('.slots .slot, .slots .slot.on > *, .slots .ways > *, .slots .who strong, .screen .list, .screen .list button')].filter((e) => e.checkVisibility());
  const name = (e: HTMLElement) => `${e.className.replace(/ ?(ready|on|cur)\b/g, '')}`;
  return {
    at: all.map((e) => { const { x, y, width, height } = e.getBoundingClientRect(); return `${name(e)} ${[x, y, width, height].map(Math.round).join()}`; }),
    cut: all.filter((e) => e.matches('.ways > *, .list button') && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
  };
});
async function open(page: Page, people: number): Promise<void> {
  await fakePads(page, 6);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await press(page, 0, A);
  await mode(page).toBe('setup');
  for (let i = 1; i < people; i++) await press(page, i, A);
  await expect(page.locator('#slots .slot.on')).toHaveCount(people);
}

test('two controllers: the lower button makes ready, the left one takes it back, and whoever is last just keeps holding', async ({ page }) => {
  await open(page, 2);
  await expect(begins(page)).toHaveText('Waiting for 2'.replace('2', 'Player 1 and Player 2'));
  const before = await chars(page);
  await press(page, 1, RIGHT);
  const chosen = await chars(page);
  expect([chosen[0], chosen[1] === before[1]]).toEqual([before[0], false]);

  await press(page, 1, A);
  await expect(ready(page)).toHaveCount(1);
  await expect(page.locator('#slots .slot.ready [data-step]')).toHaveCount(0);
  await expect(begins(page)).toHaveText('Waiting for Player 1');
  for (const way of [LEFT, RIGHT, UP, DOWN]) await press(page, 1, way);
  expect(await chars(page)).toEqual(chosen);
  await expect(page.locator('#setupList button').first()).toHaveClass(/cur/);
  // Not leading and not the last: holding on does nothing
  await long(page, 1);
  expect((await state(page)).mode).toBe('setup');

  // Back takes it away, and only then it asks about the seat
  await press(page, 1, X);
  await expect(ready(page)).toHaveCount(0);
  await expect(page.locator('.leaving')).toHaveCount(0);
  await press(page, 1, X);
  await expect(page.locator('.leaving')).toHaveCount(1);
  await press(page, 1, A);
  await expect(ready(page)).toHaveCount(0);

  await press(page, 1, A);
  await put(page, 0, true);
  await mode(page).toBe('game');
  await put(page, 0, false);
  expect((await state(page)).players).toHaveLength(2);
});

test('whoever leads can begin without waiting, and the others play what is on their card', async ({ page }) => {
  await open(page, 3);
  const chosen = await chars(page);
  await press(page, 0, A);
  await expect(begins(page)).toHaveText(/^Begin without waiting/);
  await expect(page.locator('#setupNote')).toHaveText('Waiting for Player 2 and Player 3');
  // Holding on from being ready is not enough, that could be by accident
  await press(page, 0, X);
  await long(page, 0);
  expect((await state(page)).mode).toBe('setup');
  // Changing what counts for all takes nobody's ready away
  await press(page, 0, DOWN);
  await press(page, 0, A);
  await expect(page.locator('#setupList .modes .on').first()).toHaveText('Arena');
  await press(page, 0, A);
  await expect(ready(page)).toHaveCount(1);
  await press(page, 0, UP);
  await put(page, 0, true);
  await mode(page).toBe('game');
  await put(page, 0, false);
  const names = await page.evaluate(() => (window as any).__ROTBOX__.sim.players.length as number);
  expect([names, chosen.length]).toEqual([3, 3]);
});

test('nobody waits for a controller that is gone, and coming back to the page nobody is ready', async ({ page }) => {
  await open(page, 2);
  await press(page, 0, A);
  await unplug(page, 1);
  await expect(begins(page)).toHaveText(/^Go/);
  await press(page, 0, X);
  await press(page, 0, A);
  await expect(ready(page)).toHaveCount(1);
  await hit(page, '#setupList button:not([aria-disabled=true]):has-text("Back")');
  await mode(page).toBe('title');
  await press(page, 0, A);
  await mode(page).toBe('setup');
  await expect(ready(page)).toHaveCount(0);
});

for (const locale of ['en-US', 'de-DE']) for (const [width, height] of [[1920, 1080], [1280, 720], [1000, 600]] as const) test(`nothing moves when somebody is ready, with one, four and six people (${width} x ${height}, ${locale})`, async ({ browser }) => {
  const page = await browser.newPage({ locale });
  await page.setViewportSize({ width, height });
  await open(page, 1);
  for (const people of [1, 4, 6]) {
    for (let i = await page.locator('#slots .slot.on').count(); i < people; i++) await press(page, i, A);
    await expect(page.locator('#slots .slot.on')).toHaveCount(people);
    await frames(page);
    const before = await places(page);
    for (let i = people - 1; i >= 0; i -= people > 1 ? 2 : 1) await press(page, i, A);
    await expect(ready(page)).toHaveCount(Math.ceil(people / 2));
    await shot(page, `ready-${width}-${people}`);
    const after = await places(page);
    expect(after.at).toEqual(before.at);
    expect([...before.cut, ...after.cut]).toEqual([]);
    for (let i = people - 1; i >= 0; i -= people > 1 ? 2 : 1) await press(page, i, X);
    await expect(ready(page)).toHaveCount(0);
  }
  await page.close();
});

test('online everybody sees who is ready, the guest begins once all are, and the host without waiting', async ({ browser }) => {
  const a = await browser.newPage(), b = await browser.newPage();
  await fakePads(a, 1);
  await a.goto('/?seed=5');
  await createOnline(a, 1);
  const { code } = await state(a);
  await b.goto(`/#${code}`);
  await expect(b.locator('body')).toHaveClass(/loaded/);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(2);
  await expect(begins(b)).toHaveText(/^Waiting for/);

  // The first tap on the button that begins is about oneself
  await hit(b, '#lobbyList [data-i="0"]:not([aria-disabled=true])');
  await expect(ready(a)).toHaveCount(1);
  await expect(ready(b)).toHaveCount(1);
  await expect(begins(b)).toHaveText('Waiting for Player 1');
  await hit(b, '#lobbyList [data-i="0"]:not([aria-disabled=true])');
  await frames(b, 20);
  expect((await state(b)).mode).toBe('lobby');
  await press(a, 0, A);
  await expect(ready(b)).toHaveCount(2);
  await hit(b, '#lobbySeats button.sure');
  await expect(ready(a)).toHaveCount(1);
  await expect(begins(a)).toHaveText(/^Begin without waiting/);
  await put(a, 0, true);
  for (const page of [a, b]) await mode(page).toBe('game');
  await put(a, 0, false);
  await a.close(); await b.close();
});

test('with fingers ready is a button as large as a finger, alone one tap still begins', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 780, height: 360 } }), page = await context.newPage();
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await seats(page);
  const sure = page.locator('#slots button.sure'), box = (await sure.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  const before = await places(page);
  await sure.tap();
  await expect(ready(page)).toHaveCount(1);
  await shot(page, 'ready-phone');
  expect((await places(page)).at).toEqual(before.at);
  await sure.tap();
  await expect(ready(page)).toHaveCount(0);
  await hit(page, '#setupList [data-i="0"]:not([aria-disabled=true])');
  await mode(page).toBe('game');
  await context.close();
});
