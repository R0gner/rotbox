/** Which of two forms a weapon gets: chosen in the shop with a controller alone, with fingers alone, by four at one screen and online. */
import { expect, test, type Page } from '@playwright/test';
import { createOnline, draws, fakePads, frames, joinOnline, press, shot, startLocal, state, stick } from './helpers';
import { host } from './host';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
const watch = (page: Page) => page.on('pageerror', (e) => errors.push(String(e)));
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors).toEqual([]));

const A = 0, B = 1, DETAILS = 11, DOWN = 13, LEFT = 14, RIGHT = 15;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const weapon = (page: Page, pid = 0, place = 0) => page.evaluate(([i, n]) => { const { id, tier, forms = 0 } = (window as any).__ROTBOX__.sim.players[i!].weapons[n!]; return [id, tier, forms]; }, [pid, place]);
const money = (page: Page, pid = 0) => page.evaluate((i) => (window as any).__ROTBOX__.sim.players[i].money as number, pid);
const pay = (page: Page, coins: number) => page.evaluate((n) => { (window as any).__ROTBOX__.sim.players[0].money = n; }, coins);
/** A shop in which the first weapon of everybody is ready for its next level */
async function openShop(page: Page, coins = 900): Promise<void> {
  await page.evaluate((n) => {
    const s = (window as any).__ROTBOX__.sim;
    s.openShop();
    s.players.forEach((p: any, i: number) => { p.money = n; p.weapons[0] = { id: ['pistol', 'sword', 'bow', 'wand'][i], tier: 1, xp: 1e4 }; });
  }, coins);
  await mode(page).toBe('shop');
  await frames(page);
}
const push = async (page: Page, x: number) => { await stick(page, 0, x, 0); await frames(page); await stick(page, 0, 0, 0); await frames(page); };
/** What the moment of a level-up has said so far. It is over so soon that a busy machine would miss it. */
const watchMoments = (page: Page) => page.evaluate(() => {
  const said: string[] = (window as any).raised = [];
  new MutationObserver((all) => { for (const m of all) for (const e of m.addedNodes) if (e instanceof HTMLElement && e.matches('.levelup')) said.push(e.querySelector('small')!.textContent!); }).observe(document.getElementById('shop')!, { childList: true });
});
const raised = (page: Page) => page.evaluate(() => (window as any).raised as string[]);
const question = (page: Page) => page.locator('.forms-two'), cards = (page: Page) => page.locator('.forms-two [data-slot]'), chosen = (page: Page) => page.locator('.forms-two .on');
const go = (page: Page) => page.locator('[data-swap]');

test('a controller alone: none is chosen at first, a direction leads to either, back buys nothing, and it goes on that way up to the last level', async ({ page }) => {
  test.setTimeout(120_000);
  await fakePads(page, 1);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await press(page, 0, A);
  await startLocal(page);
  await openShop(page);
  await watchMoments(page);
  await press(page, 0, RIGHT);
  const own = page.locator('[data-gear="0"]');
  await expect(own).toHaveClass(/cur/);
  await expect(own).toContainText('Last Word');
  await expect(own).toContainText('Elbow Room');
  await press(page, 0, A);

  // Both next to each other and equal in size: a name, a word, a picture, one line, and no number anywhere
  await expect(cards(page)).toHaveCount(2);
  for (const [n, all] of [['Last Word', 'One', 'The last round hits far harder.'], ['Elbow Room', 'Safety', 'Reloading shoves away everybody close by.']].entries()) {
    const card = cards(page).nth(n);
    expect((await card.innerText()).split(/\n+/).filter(Boolean)).toEqual(all);
    await expect(card.locator('.purpose svg')).toHaveCount(1);
    await expect(card.locator('canvas')).toHaveCount(1);
  }
  const [one, two] = await Promise.all([0, 1].map((n) => cards(page).nth(n).boundingBox()));
  expect([two!.y, two!.width, two!.height].map(Math.round)).toEqual([one!.y, one!.width, one!.height].map(Math.round));
  await expect(page.locator('.stays')).toHaveText('Your choice stays for this run.');
  await shot(page, 'forms-two');

  // Everything else is behind the button for details, which says so, and the way back is the same
  await expect(page.locator('.deal [data-details]')).toHaveText(/Exact values/);
  await expect(page.locator('.deal [data-details] kbd')).toHaveCount(1);
  await press(page, 0, DETAILS);
  await expect(question(page)).toHaveClass(/exact/);
  for (const c of await cards(page).all()) {
    expect((await c.locator('.long').innerText()).length).toBeGreaterThan(45);
    await expect(c.locator('.pair').filter({ hasText: 'How often' })).toHaveCount(1);
    await expect(c.locator('canvas')).toHaveCount(0);
  }
  await expect(page.locator('.deal [data-details]')).toHaveText(/Back to the pictures/);
  await press(page, 0, DETAILS);
  await expect(page.locator('.forms-two canvas')).toHaveCount(2);

  // Nothing is chosen, so confirm buys nothing and does not show its key
  await expect(chosen(page)).toHaveCount(0);
  await expect(go(page)).toHaveText(/Choose one/);
  await expect(go(page).locator('kbd')).toHaveCount(0);
  await press(page, 0, A);
  expect([await weapon(page), await money(page)]).toEqual([['pistol', 1, 0], 900]);
  await expect(question(page)).toBeVisible();

  await press(page, 0, RIGHT);
  await expect(chosen(page)).toContainText('Elbow Room');
  await expect(go(page).locator('kbd')).toHaveCount(1);
  await press(page, 0, LEFT);
  await expect(chosen(page)).toContainText('Last Word');
  await push(page, 1);
  await expect(chosen(page)).toContainText('Elbow Room');

  await press(page, 0, B);
  await expect(question(page)).toHaveCount(0);
  await expect(own).toHaveClass(/cur/);
  expect([await weapon(page), await money(page)]).toEqual([['pistol', 1, 0], 900]);
  // What was chosen before is forgotten
  await press(page, 0, A);
  await expect(chosen(page)).toHaveCount(0);
  await press(page, 0, RIGHT);
  await press(page, 0, A);
  await expect.poll(() => raised(page)).toEqual(['Elbow Room']);
  await expect.poll(() => weapon(page)).toEqual(['pistol', 2, 1]);
  expect(await money(page)).toBeLessThan(900);
  await expect(question(page)).toHaveCount(0);
  await expect(own).toContainText('Elbow Room');
  await expect(own.locator('> em img')).toHaveAttribute('src', /weapon-pistol-2b/);

  await pay(page, 9000);
  await press(page, 0, A);
  await press(page, 0, LEFT);
  await press(page, 0, A);
  await expect.poll(() => weapon(page)).toEqual(['pistol', 3, 1]);
  // The last level is only one, nothing has to be chosen
  await press(page, 0, A);
  await expect.poll(() => weapon(page)).toEqual(['pistol', 4, 1]);
  await expect(question(page)).toHaveCount(0);
  await expect(own).toContainText('Elbow Room · Twin Fangs');
  await shot(page, 'forms-way');
});

test('without the coins both can be looked at, and it says how many are missing', async ({ page }) => {
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('game');
  await openShop(page, 3);
  await page.locator('[data-gear="0"]').click();
  await expect(cards(page)).toHaveCount(2);
  await expect(go(page)).toHaveText(/\d+ coins missing/);
  const missing = Number(/\d+/.exec(await go(page).innerText())![0]);
  // Pointing at one chooses it, a click on it would buy it
  await cards(page).nth(1).hover();
  await expect(chosen(page)).toContainText('Elbow Room');
  await cards(page).nth(1).click();
  await page.keyboard.press('Enter', { delay: 60 });
  await frames(page);
  expect([await weapon(page), await money(page)]).toEqual([['pistol', 1, 0], 3]);
  await expect(question(page)).toBeVisible();
  await shot(page, 'forms-poor');
  await pay(page, 3 + missing);
  await expect(go(page)).not.toHaveText(/missing/);
  await cards(page).nth(1).click();
  await expect.poll(() => weapon(page)).toEqual(['pistol', 2, 1]);
  expect(await money(page)).toBe(0);
});

for (const lang of ['en', 'de']) test(`four at one screen: everybody chooses in their own column (${lang})`, async ({ page }) => {
  await fakePads(page, 4);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  for (let i = 0; i < 4; i++) await press(page, i, A);
  await startLocal(page);
  await openShop(page);
  const col = (n: number) => page.locator('.col').nth(n);
  // To the gear below the offers, whatever is in the shop
  for (let i = 0; i < 4; i++) await press(page, i, RIGHT);
  for (const i of [0, 1, 3]) await press(page, i, A);
  for (const [i, n] of [2, 2, 0, 2].entries()) await expect(col(i).locator('.forms-two [data-slot]')).toHaveCount(n);
  await press(page, 1, RIGHT);
  for (const [i, n] of [0, 1, 0, 0].entries()) await expect(col(i).locator('.forms-two .on')).toHaveCount(n);
  expect(await page.locator('.forms-two').evaluateAll((all) => all.flatMap((e) => { const r = e.getBoundingClientRect(), c = e.closest('.col')!.getBoundingClientRect(); return r.left < c.left || r.right > c.right || e.scrollWidth > e.clientWidth + 1 ? [e.textContent] : []; }))).toEqual([]);
  expect(await page.locator('.forms-two :is(b, .does), .foot span').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
  await shot(page, `forms-four-${lang}`);
  await press(page, 1, A);
  await expect.poll(() => weapon(page, 1)).toEqual(['sword', 2, 1]);
  await press(page, 3, LEFT); await press(page, 3, A);
  await expect.poll(() => weapon(page, 3)).toEqual(['wand', 2, 0]);
  await press(page, 0, B);
  await press(page, 2, DOWN);
  expect([await weapon(page, 0), await weapon(page, 2)]).toEqual([['pistol', 1, 0], ['bow', 1, 0]]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  test('fingers alone: the first tap on one chooses it, the second one buys it, and the button does as well', async ({ page }) => {
    await page.goto('/?seed=5');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await expect(page.locator('body')).toHaveClass(/touch/);
    await startLocal(page);
    await openShop(page);
    await page.waitForTimeout(700); // taps right after the fight do not count
    const own = page.locator('[data-gear="0"]');
    await own.tap(); await own.tap();
    await expect(cards(page)).toHaveCount(2);
    // The names, what they do and both buttons are in sight without scrolling
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.forms-two :is(.purpose, canvas, b, .does), .stays, [data-details], [data-keep], [data-swap]')].flatMap((e) => {
      const r = e.getBoundingClientRect(), room = (e.closest('.page') ?? document.body).getBoundingClientRect();
      return r.top < room.top - 1 || r.bottom > room.bottom + 1 || r.left < room.left - 1 || r.right > room.right + 1 ? [e.textContent] : [];
    }))).toEqual([]);
    await shot(page, 'forms-phone');
    await go(page).tap();
    expect(await weapon(page)).toEqual(['pistol', 1, 0]);
    await page.locator('[data-details]').tap();
    await expect(question(page)).toHaveClass(/exact/);
    await page.locator('[data-details]').tap();
    await expect(question(page)).not.toHaveClass(/exact/);
    await cards(page).nth(1).tap();
    await expect(chosen(page)).toContainText('Elbow Room');
    await cards(page).nth(0).tap();
    await expect(chosen(page)).toContainText('Last Word');
    expect(await weapon(page)).toEqual(['pistol', 1, 0]);
    await page.locator('[data-keep]').tap();
    await expect(question(page)).toHaveCount(0);
    expect(await weapon(page)).toEqual(['pistol', 1, 0]);
    await own.tap(); await own.tap();
    await cards(page).nth(1).tap(); await cards(page).nth(1).tap();
    await expect.poll(() => weapon(page)).toEqual(['pistol', 2, 1]);
    await pay(page, 9000);
    await own.tap(); await own.tap();
    await cards(page).nth(1).tap();
    await go(page).tap();
    await expect.poll(() => weapon(page)).toEqual(['pistol', 3, 3]);
  });
});

test('online: a guest chooses, the server decides, and everybody sees which way it went', async ({ browser }) => {
  test.setTimeout(120_000); // two browsers and a server, on a busy machine as well
  const { room, sent, open, close } = host('FRMS', watch);
  const a = await open(browser), b = await open(browser);
  await createOnline(a);
  await joinOnline(b);
  await mode(b).toBe('code');
  await b.keyboard.type('frms'); await b.keyboard.press('Enter');
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  const s = room.sim!, guest = s.players[1]!;
  s.openShop();
  guest.weapons[0] = { id: 'bow', tier: 1, xp: 1e4 };
  guest.money = 900;
  for (const p of [a, b]) await mode(p).toBe('shop');
  await expect.poll(() => weapon(b, 1)).toEqual(['bow', 1, 0]);
  await watchMoments(b);
  await b.locator('[data-gear="0"]').click();
  await expect(cards(b)).toHaveCount(2);
  expect(sent).not.toContain('level');
  await cards(b).nth(1).click();
  await expect.poll(() => guest.weapons[0]).toEqual({ id: 'bow', tier: 2, forms: 1, xp: 1e4 });
  expect(guest.money).toBeLessThan(900);
  expect(sent.filter((m) => m === 'level')).toHaveLength(1);
  for (const p of [a, b]) await expect.poll(() => weapon(p, 1)).toEqual(['bow', 2, 1]);
  await expect.poll(async () => (await raised(b)).length).toBe(1);
  s.startWave();
  s.god = true;
  for (const p of [a, b]) await mode(p).toBe('game');
  // The owner has its picture in the panel, the others see it on the field, which is drawn from this
  await expect(b.locator('#players .cell img[src*="weapon-bow-2b"]')).toHaveCount(1);
  expect(await weapon(a, 1)).toEqual(['bow', 2, 1]);
  await close();
});

/** Colours and place of every dot of the small pictures, as one number each */
const pictures = (page: Page) => page.locator('.forms-two canvas').evaluateAll((all) => all.map((c) => {
  const { width, height } = c as HTMLCanvasElement, { data } = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height);
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum = (sum * 31 + data[i]!) | 0;
  return { sum, colours: new Set(new Uint32Array(data.buffer)).size };
}));
test('the small pictures play the weapon, and only the one that is chosen moves', async ({ page }) => {
  draws(page);
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('game');
  await openShop(page);
  await page.locator('[data-gear="0"]').click();
  await expect.poll(async () => (await pictures(page)).every((p) => p.colours > 200), { timeout: 60_000 }).toBe(true);
  await cards(page).nth(1).hover();
  await expect(chosen(page)).toContainText('Elbow Room');
  // The first one goes on to its best moment and stays there, the second one goes on and on
  await expect.poll(async () => { const one = await pictures(page); await frames(page); await frames(page); const two = await pictures(page); return [one[0]!.sum === two[0]!.sum, one[1]!.sum === two[1]!.sum]; }, { timeout: 60_000 }).toEqual([true, false]);
});
