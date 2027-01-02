/** A new field after every boss, after every wave, or the same one for the whole run: the choice before a run, and the change while the shop is open. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { beginOnline, createOnline, draws, fakePads, frames, inMode, joinOnline, press, seats, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(() => { errors = []; });
test.afterEach(() => expect(errors).toEqual([]));
async function open(page: Page, path = '/?seed=5', pads = 0): Promise<void> {
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  await frames(page);
}
const row = (page: Page, list = 'setupList') => page.locator(`#${list} button`, { hasText: 'New map:' });
const place = (page: Page, list = 'setupList') => page.locator(`#${list} button`, { hasText: /^Map:/ });
const theme = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.map.field.theme as string);
const seed = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.map.field.seed as number);
/** Chosen on this device */
const everyWave = (page: Page) => page.addInitScript(() => localStorage.setItem('rotbox.setup', JSON.stringify({ fields: 'new', since: 1 })));
const wins = (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = true; s.arrivals = []; s.loot = 0; s.toSpawn = 0; s.zn = 0; s.bossPending = 0; });

test('new after every boss is there first, another choice is remembered, and the run has it', async ({ page }) => {
  await open(page, '/');
  await seats(page);
  await expect(row(page)).toHaveText('New map: after every boss');
  await row(page).click();
  await expect(row(page)).toHaveText('New map: after every wave');
  await row(page).click();
  await expect(row(page)).toHaveText('New map: never');
  // There is none for the arena
  await page.locator('#setupList .modes').getByText('Arena').click();
  await expect(row(page)).toHaveCount(0);
  await page.locator('#setupList .modes').getByText('Arena').click();
  await startLocal(page);
  const first = await seed(page);
  await wins(page);
  await inMode(page, 'shop');
  expect(await seed(page)).toBe(first);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  expect([await seed(page), await page.evaluate(() => (window as any).__ROTBOX__.sim.fields)]).toEqual([first, 'same']);
});

test('a controller alone changes it', async ({ page }) => {
  await open(page, '/?seed=5', 1);
  await press(page, 0, 0);
  await inMode(page, 'setup');
  for (let i = 0; i < 7 && !(await page.locator('#setupList .cur', { hasText: 'New map:' }).count()); i++) await press(page, 0, 13);
  await press(page, 0, 0);
  await expect(row(page)).toHaveText('New map: after every wave');
  expect((await state(page)).mode).toBe('setup');
});

test('a map can be chosen, is remembered, and the next one is of the same kind', async ({ page }) => {
  await open(page, '/');
  await seats(page);
  // Once around, and on to the graveyard
  for (const name of ['Random', 'Yard', 'Graveyard', 'Supermarket', 'Forest', 'Underground', 'Random', 'Yard']) {
    await expect(place(page)).toHaveText(`Map: ${name}`);
    await place(page).click();
  }
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  await seats(page);
  await expect(place(page)).toHaveText('Map: Graveyard');
  await startLocal(page);
  const first = await seed(page);
  expect(await theme(page)).toBe('graveyard');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.wave = 5; });
  await wins(page);
  await inMode(page, 'shop');
  await expect(page.locator('#shopSub')).toHaveText('Up next: wave 6 in the graveyard');
  expect([await theme(page), await seed(page) === first]).toEqual(['graveyard', false]);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.theme)).toBe('graveyard');
});

/** What is wrong with the two for the map: text that does not fit, more than two lines, not in one row (beside), too low for a finger */
const cramped = (list: Locator, beside: boolean, touch: boolean) => list.evaluate((e, [inOneRow, fingers]) => {
  const all = [...e.querySelectorAll<HTMLElement>('button:has(> .half)')], [a, b] = all.map((x) => x.getBoundingClientRect()), found: string[] = [];
  if (all.length !== 2) return [`${all.length} of them`];
  if (inOneRow && (Math.abs(a!.top - b!.top) > 1 || Math.abs(a!.height - b!.height) > 1 || a!.right > b!.left + 1)) found.push('not next to each other');
  for (const x of all) {
    const s = getComputedStyle(x), text = document.createRange(), r = x.getBoundingClientRect();
    text.selectNodeContents(x);
    const t = text.getBoundingClientRect();
    if (t.left < r.left + 1 || t.right > r.right - 1 || t.top < r.top || t.bottom > r.bottom) found.push(`${x.textContent} needs ${Math.round(t.width)} x ${Math.round(t.height)} of ${Math.round(r.width)} x ${Math.round(r.height)}, ${[t.left - r.left, r.right - t.right, t.top - r.top, r.bottom - t.bottom].map(Math.round)} left around it`);
    if (t.height > 2.2 * parseFloat(s.lineHeight)) found.push(`${x.textContent} has more than two lines`);
    if (fingers && r.height < 43.5) found.push(`${x.textContent} is ${r.height} high`);
  }
  return found;
}, [beside, touch] as const);
for (const locale of ['de-DE', 'en-US']) for (const hasTouch of [false, true])
  test(`both can be read with their longest words, in every window, and share a row wherever room is short (${locale}${hasTouch ? ', by touch' : ''})`, async ({ browser }) => {
    const page = await (await browser.newContext({ locale, hasTouch, isMobile: hasTouch })).newPage();
    await page.addInitScript(() => localStorage.setItem('rotbox.setup', JSON.stringify({ theme: 'supermarket', fields: 'new', since: 1 })));
    await open(page);
    await seats(page);
    const everySize = async (list: string) => {
      for (const [width, height] of [[1920, 1080], [1366, 768], [1024, 640], [800, 600], [640, 360], [568, 320], [740, 360], [832, 300], [932, 430], [390, 844], [360, 740]] as const) {
        await page.setViewportSize({ width, height });
        await frames(page, 3);
        // By touch every row is higher. Large windows have room for it, and the narrowest column has none for two
        const beside = !hasTouch || width < 560 || (width > 700 && height <= 520);
        expect.soft(await cramped(page.locator(`#${list}`), beside, hasTouch), `${list} at ${width} x ${height}`).toEqual([]);
      }
    };
    await everySize('setupList');
    await (hasTouch ? page.locator('#close').tap() : page.locator('#close').click());
    await createOnline(page);
    await everySize('lobbyList');
    await page.context().close();
  });

test('the next one is painted while the shop is open, and a reload there finds the same one', async ({ page }) => {
  await draws(page);
  await page.setViewportSize({ width: 480, height: 270 });
  await everyWave(page);
  await open(page, '/');
  await startLocal(page);
  const first = await seed(page), holds = () => page.evaluate(() => (window as any).__ROTBOX__.perf.holds as boolean);
  await wins(page);
  await inMode(page, 'shop');
  const second = await seed(page);
  expect(second).not.toBe(first);
  await expect.poll(holds, { timeout: 60_000 }).toBe(false);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  expect(await seed(page)).toBe(second);
  // Whoever is quicker than the painting gets the field at once
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; for (const p of s.players) s.setReady(p.id, true); s.god = true; s.toSpawn = 0; s.zn = 0; s.openShop(); for (const p of s.players) s.setReady(p.id, true); });
  await frames(page);
  expect([await holds(), await seed(page) === second]).toEqual([false, false]);
});

test('online the guest is on the same field as the host, whoever chose it', async ({ page, browser }) => {
  await open(page);
  await createOnline(page);
  await expect(row(page, 'lobbyList')).toHaveText('New map: after every boss');
  const guest = await (await browser.newContext()).newPage();
  await open(guest, `/#${await page.locator('#lobbyCode').textContent()}`);
  await joinOnline(guest);
  await inMode(guest, 'lobby');
  await expect(guest.locator('#lobbySettings')).toContainText('Map: Random. New map: after every boss.');
  await place(page, 'lobbyList').click();
  await place(page, 'lobbyList').click();
  await expect(guest.locator('#lobbySettings')).toContainText('Map: Graveyard. New map: after every boss.');
  await beginOnline(page);
  for (const p of [page, guest]) await inMode(p, 'game');
  expect(await seed(guest)).toBe(await seed(page));
  expect([await theme(page), await theme(guest)]).toEqual(['graveyard', 'graveyard']);
});

test('the shop says where it goes on when that is somewhere else, and shows a plan of it where there is room', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, '/?theme=graveyard&seed=5');
  await startLocal(page);
  await wins(page);
  await inMode(page, 'shop');
  const plan = page.locator('#shopField');
  await expect(page.locator('#shopSub')).toHaveText('Up next: wave 2');
  await expect(plan).toBeHidden();
  // From the last wave on this field to the boss, and then past it
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 5; s.openShop(); });
  await expect(page.locator('#shopSub')).toHaveText('Up next: wave 6 in the graveyard');
  await expect(plan).toBeVisible();
  const [box, head] = [(await plan.boundingBox())!, (await page.locator('#shopNews').boundingBox())!];
  expect(box.height).toBeLessThanOrEqual(head.height);
  await page.setViewportSize({ width: 780, height: 360 });
  await expect(plan).toBeHidden();
});
