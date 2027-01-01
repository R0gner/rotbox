import { expect, test, type Page } from '@playwright/test';
import { en } from '../../src/i18n/en';
import { ITEMS, RULES, WEAPONS, early, waveCount, type WeaponId } from '../../src/sim/content';
import { nextForms } from '../../src/sim/forms';
import { begin, beginByKey, calm, fakePads, frames, ownClock, press, seats, settle, shot, startLocal, state, stick } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const push = async (page: Page, pad: number, x: number, y: number) => { await stick(page, pad, x, y); await frames(page); await stick(page, pad, 0, 0); await frames(page); };

/** Armor, a new weapon, a second item, an ability, a third item. Then the shop after a wave with some numbers. */
async function openShop(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    s.players.forEach((p: any) => {
      p.stats.regen = 0.4;
      p.items = { plaster: 1, clover: 2 };
      Object.assign(p.round, { time: 62, alive: 58, taken: 34, hurt: 5, crits: 12, biggest: 44, lifesteal: 7, regen: 21 });
      p.round.by = {
        pistol: { damage: 600, kills: 21, uses: 142, tries: 142, hits: 87 }, bat: { damage: 300, kills: 9, uses: 30, tries: 30, hits: 24 },
        grenade: { damage: 100, kills: 3, uses: 4, tries: 0, hits: 0 }, dash: { damage: 0, kills: 0, uses: 9, tries: 0, hits: 0 },
      };
    });
    s.openShop();
    s.players.forEach((p: any) => {
      p.money = 500;
      p.offers = [
        { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'vest', rarity: 1, price: 30, sold: false },
        { kind: 'item', id: 'energy', rarity: 2, price: 50, sold: false }, { kind: 'item', id: 'watch', rarity: 1, price: 48, sold: false },
        { kind: 'item', id: 'coffee', rarity: 0, price: 24, sold: false },
      ];
    });
  });
  await mode(page).toBe('shop');
  await frames(page);
}
async function startWithKeyboard(page: Page): Promise<void> {
  await tap(page, 'Space');
  await beginByKey(page);
  await mode(page).toBe('game');
}
const current = (page: Page) => page.locator('#shopCols .cur');

/** Holds a key or a button for this long, counted by the game: a busy machine draws late */
const hold = async (page: Page, key: string, ms: number) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await frames(page); };
const button = (page: Page, pad: number, n: number, on: boolean) => page.evaluate(([p, b, o]) => { (window as any).pads[p as number].buttons[b as number].pressed = o; }, [pad, n, on] as const);
const ready = async (page: Page) => (await state(page)).players.map((p: any) => p.ready);
/** Nobody can start the wave by being ready */
const stay = (page: Page) => page.evaluate(() => { (window as any).__ROTBOX__.sim.startIfReady = () => {}; });
const Y = 3, B = 1, RT = 7, R3 = 11;

test('Enter buys, the selection stays, and up and down go round through the offers and the button that heals', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await expect(current(page)).toHaveAttribute('data-row', '0');
  // Each kind has its heading, and a line says whether there are some already
  await expect(page.locator('.offers h4')).toHaveText(['New weapon', 'Items']);
  await expect(current(page)).toContainText('replaces Baseball Bat I');
  await tap(page, 'KeyS');
  await expect(current(page)).toContainText('Hits hurt less');
  await expect(current(page)).toContainText('new for you');
  await shot(page, 'shop-offers');
  await tap(page, 'Enter');
  const s = await state(page);
  expect([s.phase, s.players[0].money, s.players[0].ready]).toEqual(['shop', 470, false]);
  await expect(current(page)).toHaveAttribute('data-row', '1');
  await expect(current(page).locator('strong')).toHaveText('Sold');
  const seen: (string | null)[] = [];
  // One round: the offers, the gear with everything in it, first aid, and the offers again
  const gear = await page.locator('.arsenal [data-gear]').count(), marked = page.locator('.col .cur');
  for (let i = 0; i < 6 + gear; i++) { await tap(page, 'KeyS'); seen.push(await marked.evaluate((e: HTMLElement) => e.dataset.row ?? (e.dataset.gear ? `gear ${e.dataset.gear}` : 'heal'))); }
  expect(seen).toEqual(['2', '3', '4', ...Array.from({ length: gear }, (_, i) => `gear ${i}`), 'heal', '0', '1']);
  await tap(page, 'KeyW'); await tap(page, 'KeyW');
  await expect(page.locator('[data-heal]')).toHaveClass(/cur/);
  await tap(page, 'KeyW');
  await expect(page.locator('.arsenal [data-gear].cur')).toHaveAttribute('data-gear', String(gear - 1));
});

test('yellow is only what can be paid right now, and everything else says what is missing', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  const paid = (coins: number) => page.evaluate(async (n) => {
    const p = (window as any).__ROTBOX__.sim.players[0];
    p.hp = 20; p.money = n; p.weapons[0].xp = 1e4;
    p.offers = [30, 50].map((price, i) => ({ kind: 'item', id: i ? 'energy' : 'vest', rarity: 1, price, sold: false }));
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const look = (what: string) => { const e = document.querySelector<HTMLElement>(what)!, coin = e.querySelector('.coins') ?? e, line = e.closest<HTMLElement>('.entry, .health, .btn')!; return { color: getComputedStyle(coin).color, missing: /\d+ (coins missing|short)/.test(line.textContent!) }; };
    return { cheap: look('[data-row="0"] .price'), dear: look('[data-row="1"] .price'), heal: look('[data-heal] .price'), reroll: look('[data-reroll] b'), level: look('[data-gear="0"] .price') };
  }, coins);
  const rich = await paid(500), yellow = rich.cheap;
  expect(yellow.missing).toBe(false);
  for (const it of Object.values(rich)) expect(it).toEqual(yellow);
  // It changes with the coins, one offer after the other
  const some = await paid(30);
  expect(some.cheap).toEqual(yellow);
  expect(some.dear.color).not.toBe(yellow.color);
  expect(some.dear.missing).toBe(true);
  for (const it of Object.values(await paid(1))) { expect(it.color).toBe(some.dear.color); expect(it.missing).toBe(true); }
  expect(await paid(500)).toEqual(rich);
});

test('ready has to be held: too short does nothing, the button fills up, pressing it again takes it back, going back does not', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await stay(page);
  await expect(page.locator('.foot .go')).toHaveText(/C\s*hold\s*Ready/);
  await hold(page, 'KeyC', 120);
  await page.waitForTimeout(500);
  expect(await ready(page)).toEqual([false]);
  await expect(page.locator('.foot .go u')).toHaveCSS('transform', 'matrix(0, 0, 0, 1, 0, 0)');
  // Several short ones are not a long one
  for (let i = 0; i < 4; i++) await hold(page, 'KeyC', 100);
  expect(await ready(page)).toEqual([false]);
  await page.keyboard.down('KeyC');
  await expect.poll(() => page.locator('.foot .go u').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)).toBeGreaterThan(0.1);
  await expect.poll(() => ready(page)).toEqual([true]);
  // Still held: once is enough
  await page.waitForTimeout(700);
  expect(await ready(page)).toEqual([true]);
  await page.keyboard.up('KeyC');
  await frames(page);
  await expect(page.locator('.foot .go')).toContainText('Waiting for the others');
  // Whoever waits can still read, but neither buy nor reroll
  await tap(page, 'KeyS'); await tap(page, 'Enter'); await tap(page, 'KeyV');
  await expect(current(page)).toHaveAttribute('data-row', '1');
  expect((await state(page)).players[0].money).toBe(500);
  await tap(page, 'KeyC');
  expect(await ready(page)).toEqual([false]);
  await hold(page, 'KeyC', 900);
  expect(await ready(page)).toEqual([true]);
  // There is nothing to go back to: Escape opens the menu, and whoever is ready stays ready
  await tap(page, 'Escape');
  await mode(page).toBe('pause');
  await tap(page, 'Escape');
  await mode(page).toBe('shop');
  expect(await ready(page)).toEqual([true]);
  await tap(page, 'KeyC');
  expect(await ready(page)).toEqual([false]);
  // One click is enough, in both directions
  await page.locator('.foot .go').click(); await frames(page);
  expect(await ready(page)).toEqual([true]);
  await page.locator('.foot .go').click(); await frames(page);
  expect(await ready(page)).toEqual([false]);
});

test('several players hold ready each for themselves, the last one starts the wave', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 2; });
  for (const i of [0, 1]) await press(page, i, 0);
  await startLocal(page);
  await openShop(page);
  await button(page, 0, Y, true);
  await page.waitForTimeout(100);
  await button(page, 1, Y, true);
  await frames(page, 2);
  await button(page, 1, Y, false);
  await expect.poll(() => ready(page)).toEqual([true, false]);
  await button(page, 0, Y, false);
  await page.waitForTimeout(500);
  expect(await ready(page)).toEqual([true, false]);
  await button(page, 1, Y, true);
  await expect.poll(async () => (await state(page)).wave).toBe(2);
  await button(page, 1, Y, false);
});

test('what is still held from the fight makes nobody ready and turns nothing', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await begin(page);
  await mode(page).toBe('game');
  // Both triggers, the stick for reloading, the ability on the shoulder and the upper button
  for (const b of [RT, R3, 6, Y]) await button(page, 0, b, true);
  await frames(page);
  await openShop(page);
  await page.waitForTimeout(900);
  expect(await ready(page)).toEqual([false]);
  await expect(page.locator('.col.detail')).toHaveCount(0);
  for (const b of [RT, R3, 6, Y]) await button(page, 0, b, false);
  await frames(page);
  await expect(page.locator('.col.detail')).toHaveCount(0);
  expect((await state(page)).players[0].money).toBe(500);
  // Pressed again it does what it says
  await press(page, 0, R3);
  await expect(page.locator('.col.detail')).toHaveCount(1);
});

test('whoever is still pulling the trigger when the shop opens buys no new offers, a moment later the trigger does', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await begin(page);
  await mode(page).toBe('game');
  await ownClock(page);
  // All of it inside of the page, and the clock stands, so that a busy machine is not too late
  const spent = await page.evaluate(async (rt) => {
    const r = (window as any).__ROTBOX__, frame = () => new Promise(requestAnimationFrame), it = (window as any).pads[0].buttons[rt];
    r.sim.openShop(); r.sim.players[0].money = 500;
    while (r.mode !== 'shop') await frame();
    (window as any).clock.stop();
    const from = performance.now(), tap = async () => { it.pressed = true; await frame(); await frame(); it.pressed = false; await frame(); await frame(); return 500 - r.sim.players[0].money; };
    const early = await tap();
    (window as any).clock.start();
    while (performance.now() - from < 800) await frame();
    return { early, late: await tap() };
  }, RT);
  expect(spent.early).toBe(0);
  expect(spent.late).toBeGreaterThan(0);
});

test('details: one button there and back, up and down go on in there, the shoulder buttons only turn pages', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await begin(page);
  await mode(page).toBe('game');
  await openShop(page);
  const col = page.locator('.col'), name = page.locator('.thing b');
  await expect(page.locator('.deal')).toHaveText(/A\s*Buy\s*LT\s*Lock\s*R3\s*Details/);
  await press(page, 0, R3);
  await expect(col).toHaveClass(/detail/);
  await expect(name).toHaveText('Katana I');
  await expect(page.locator('.about')).toContainText('Compared to Baseball Bat I');
  await expect(page.locator('.about')).toContainText('Level II brings');
  await expect(page.locator('.deal')).toHaveText(/A\s*Buy\s*LT\s*Lock\s*R3\s*Overview/);
  await press(page, 0, 13);
  await expect(name).toHaveText('Body Armor');
  await expect(page.locator('.about .head').first()).toHaveText(/Value\s*before\s*after\s*difference/);
  await expect(page.locator('.about')).toContainText('Hits do 21% less damage');
  // What is bought stays in sight
  await press(page, 0, 0);
  await expect(name).toHaveText('Body Armor');
  await expect(page.locator('.thing strong')).toHaveText('Sold');
  // Right leads to the gear, and what is selected there is explained as well
  await press(page, 0, 15);
  await expect(name).toHaveText('Pistol I');
  await expect(page.locator('.about')).toContainText('Level II brings');
  await press(page, 0, 14);
  await expect(name).toHaveText('Body Armor');
  // Back leads to the overview and no further
  await press(page, 0, B);
  await expect(col).not.toHaveClass(/detail/);
  await expect(current(page)).toHaveAttribute('data-row', '1');
  await press(page, 0, B);
  await expect(current(page)).toHaveAttribute('data-row', '1');
  expect(await ready(page)).toEqual([false]);
  // Other pages: back leads to the offers, and the button for details explains what stands there
  await press(page, 0, 5);
  await expect(page.locator('nav .on')).toHaveText('My stats');
  await expect(page.locator('.deal')).toBeHidden();
  await expect(page.locator('.guide')).toContainText('X Offers');
  await press(page, 0, R3);
  await expect(page.locator('nav .on')).toHaveText('My stats');
  await expect(page.locator('.info:not(#info)')).toHaveCount(1);
  await press(page, 0, R3);
  await expect(page.locator('.info:not(#info)')).toHaveCount(0);
  await press(page, 0, B);
  await expect(page.locator('nav .on')).toHaveText('Offers');
  await expect(col).not.toHaveClass(/detail/);
  await press(page, 0, R3); await press(page, 0, 4);
  await expect(page.locator('nav .on')).toHaveText('Last round');
});

/** Where every part of the shop is and how large. Lines count from the top of their list, it scrolls where the window is low. */
const parts = (page: Page): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.col, .col > *, .offers h4, .offer, .offer > *, .offer .what > *, .hp > *, .foot > *, .deal > *, nav > *, .arsenal > *')].filter((e) => e.checkVisibility()).map((e) => {
  const r = e.getBoundingClientRect(), list = e.closest<HTMLElement>('.offer, .offers h4') && e.closest<HTMLElement>('.page'), top = list ? list.scrollTop - list.getBoundingClientRect().top : 0;
  return `${e.parentElement!.className.split(' ').slice(0, 2).join('.')} ${e.className.split(' ').filter((c) => c && !['cur', 'more', 'long', 'on', 'locked', 'goes'].includes(c)).join(' ')} ${e.closest<HTMLElement>('.offer')?.dataset.row ?? ''}: ${[r.left, r.top + top, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(' ')}`;
}));
for (const lang of ['en', 'de']) for (const n of [1, 4]) test(`nothing moves while somebody goes through the offers, in the overview and in the details: ${n} (${lang})`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.evaluate((k) => { (window as any).padCount = k; }, n);
  for (let i = 0; i < n; i++) await press(page, i, 0);
  await startLocal(page);
  await openShop(page);
  // Something of every kind: sold, useless, too expensive, with and without a choice, with the longest texts
  await page.evaluate(() => { for (const p of (window as any).__ROTBOX__.sim.players) { p.money = 100; p.hp = p.stats.maxHp; p.offers[1] = { kind: 'item', id: 'pandora', rarity: 3, price: 60, sold: false }; p.offers[2].sold = true; p.offers[3].price = 900; p.offers.splice(1, 0, { kind: 'weapon', id: p.weapons[0].id, tier: 1, rarity: 0, price: 14, sold: false }); } });
  for (const [width, height] of [[1920, 1080], [1280, 720]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('.offer', { hasText: '…' })).toHaveCount(0); // what the weapons do is still being tried out
    await frames(page, 8);
    for (const where of ['overview', 'details']) {
      const before = await parts(page), at = `${where} at ${width}`;
      expect(before.length).toBeGreaterThan(where === 'overview' ? 40 * n : 12 * n);
      for (let step = 0; step < 8; step++) {
        for (let i = 0; i < n; i++) await press(page, i, step === 7 ? 15 : 13); // the last step leads to the gear
        // Half of them are locked on the way
        if (step % 2) for (let i = 0; i < n; i++) await press(page, i, 6);
        await calm(page);
        // In place of what cannot be bought stands why, its half of the line stays the same
        expect.soft(await parts(page), `${at}, step ${step}`).toEqual(before);
      }
      for (let i = 0; i < n; i++) { await press(page, i, 14); await press(page, i, R3); }
      await frames(page);
    }
  }
});

for (const lang of ['en', 'de']) test(`every line of a weapon says all it has to in one to four columns, nothing is cut off (${lang})`, async ({ page }) => {
  test.setTimeout(150_000);
  const stock = [
    ['weapon', 'sledge'], ['weapon', 'katana'], ['weapon', 'shotgun'], ['weapon', 'flamer'], ['weapon', 'hammer'], ['weapon', 'smg'],
  ];
  for (const n of [1, 4]) {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await page.evaluate((k) => { (window as any).padCount = k; }, n);
    for (let i = 0; i < n; i++) await press(page, i, 0);
    await startLocal(page);
    await openShop(page);
    for (let from = 0; from < stock.length; from += 5) {
      await page.evaluate((all) => { for (const p of (window as any).__ROTBOX__.sim.players) p.offers = all.map(([kind, id]) => ({ kind, id, tier: 3, rarity: 3, price: 120, sold: false })); }, stock.slice(from, from + 5));
      for (const [width, height] of [[1920, 1080], [1280, 720]] as const) {
        await page.setViewportSize({ width, height });
        // How long the comparison takes depends on the machine, and is not what is looked at here
        await expect.poll(() => page.locator('.offer').evaluateAll((all) => all.some((e) => e.textContent!.includes('…'))), { timeout: 30_000 }).toBe(false);
        expect.soft(await page.locator('.offer').evaluateAll((all) => all.flatMap((e) => {
          const r = e.getBoundingClientRect(), title = e.querySelector('b')!, labels = [...e.querySelectorAll('p > span')].slice(0, 3), room = e.querySelector('p')!.getBoundingClientRect();
          return [
            ...(title.scrollWidth > title.clientWidth + 1 ? [`${title.textContent} is cut off`] : []), ...(e.scrollHeight > e.clientHeight + 1 ? [`${title.textContent} is higher than its line`] : []),
            ...labels.filter((x, i) => (i < 2 || innerWidth > 1300) && (x.getBoundingClientRect().bottom > Math.min(r.bottom, room.bottom + 1) || [...x.children].some((c) => c.scrollWidth > c.clientWidth + 1))).map((x) => `${title.textContent}: ${x.textContent} is not in sight`),
          ];
        })), `${n} at ${width}`).toEqual([]);
      }
    }
  }
});

const WINDOWS = {
  mouse: [[1920, 1080], [1366, 768], [1024, 640], [800, 600]],
  touch: [[667, 375], [740, 360], [780, 360], [844, 390], [932, 430], [390, 844], [780, 280], [1180, 820]],
} as const;
for (const lang of ['en', 'de']) for (const [by, windows] of Object.entries(WINDOWS)) test(`every item says all of its catch, and all it does in the words there is room for, by ${by} (${lang})`, async ({ browser }) => {
  test.setTimeout(150_000);
  const ids = Object.keys(ITEMS), touch = by === 'touch';
  for (const n of [1, 4]) {
    const page = await (await browser.newContext(touch ? { hasTouch: true, isMobile: true, viewport: { width: 780, height: 360 } } : {})).newPage();
    await fakePads(page);
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    if (n > 1 || !touch) {
      await page.evaluate((k) => { (window as any).padCount = k; }, n);
      for (let i = 0; i < n; i++) await press(page, i, 0);
    }
    await startLocal(page);
    await openShop(page);
    for (const [width, height] of windows) {
      // Four at one low phone have next to no room for a list
      if (n > 1 && height < 300) continue;
      await page.setViewportSize({ width, height });
      for (let from = 0; from < ids.length; from += 13) {
        await page.evaluate((all) => { for (const p of (window as any).__ROTBOX__.sim.players) p.offers = all.map((id) => ({ kind: 'item', id, rarity: 2, price: 125, sold: false })); }, ids.slice(from, from + 13));
        await frames(page, 4);
        expect.soft(await page.locator('.offer').evaluateAll((all) => all.flatMap((e) => {
          const r = e.getBoundingClientRect(), shown = [...e.querySelectorAll<HTMLElement>('.glance')].filter((p) => p.getClientRects().length), p = shown[0]!, room = p.getBoundingClientRect(), name = e.querySelector('b')!.textContent;
          const out = (x: Element) => { const c = x.getBoundingClientRect(); return !c.width || c.top < r.top || c.bottom > r.bottom || c.right > r.right; }, words = document.createRange();
          words.selectNodeContents(p);
          const { bottom, right } = words.getBoundingClientRect(), pictures = p.classList.contains('most');
          return [
            ...(shown.length === 1 ? [] : [`${name} says it ${shown.length} times`]), ...([...p.querySelectorAll(':is(.neg, .both) .icon')].some(out) ? [`${name} hides its catch`] : []),
            ...(!pictures && (bottom > r.bottom + 1 || right > room.right + 1) ? [`${name} is cut off`] : []),
          ];
        })), `${n} at ${width}x${height}`).toEqual([]);
      }
    }
    await page.context().close();
  }
});

test('whoever still holds the trigger when the shop opens buys nothing', async ({ page }) => {
  await startWithKeyboard(page);
  await page.keyboard.down('Space');
  await frames(page);
  await openShop(page);
  await frames(page, 10);
  await page.keyboard.up('Space');
  expect((await state(page)).players[0].money).toBe(500);
});

const arms = async (page: Page) => (await state(page)).players[0].weapons.map((w: any) => w.id);
test('a new weapon asks before it takes the place of an old one: which one goes, keep or swap, and coins only then', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  const goes = page.locator('.arsenal .goes'), question = page.locator('.swap'), chosen = question.locator('[data-slot].on');
  // Before it is asked the gear shows already what would go
  await expect(goes).toHaveAttribute('data-gear', '1');
  await tap(page, 'Enter');
  await expect(question).toContainText('Swap weapon?');
  await expect(question.locator('.two')).toHaveText(/Baseball Bat I.*yours.*Katana I/);
  await expect(question.locator('.head')).toHaveText(/Value\s*now\s*new\s*difference/);
  await expect(question.locator('.lose')).toContainText('Baseball Bat I');
  await expect(chosen).toHaveText(/^Baseball Bat\sI$/);
  await tap(page, 'KeyA');
  await expect(chosen).toHaveText(/^Pistol\sI$/);
  await expect(question.locator('.lose')).toContainText('Pistol I');
  await expect(page.locator('.foot')).toHaveText(/Keep.*Swap/);
  await shot(page, 'shop-swap');
  // Back keeps everything
  await tap(page, 'Escape');
  await expect(question).toHaveCount(0);
  await expect(current(page)).toHaveAttribute('data-row', '0');
  expect([(await state(page)).players[0].money, await arms(page)]).toEqual([500, ['pistol', 'bat']]);
  // Too poor: it can be looked at, and says why not
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].money = 20; });
  await tap(page, 'Enter');
  await expect(page.locator('[data-swap]')).toContainText('coins missing');
  await tap(page, 'Enter');
  await expect(question).toHaveCount(1);
  expect(await arms(page)).toEqual(['pistol', 'bat']);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].money = 500; });
  await tap(page, 'Enter');
  await expect(question).toHaveCount(0);
  expect([(await state(page)).players[0].money, await arms(page)]).toEqual([410, ['pistol', 'katana']]);
  await expect(page.locator('.offer').first()).toContainText('Sold');
  await expect(goes).toHaveCount(0);
});

test('the gear is next to the offers: levels are bought there, what is not unlocked says so, and the way leads there and back', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  // Level IV has one form: one press buys it directly, without a choice screen
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.weapons[0] = { id: 'hammer', tier: 3, xp: 99999 }; p.weapons[1].xp = 0; });
  const own = (n: number) => page.locator(`.arsenal [data-gear="${n}"]`), now = () => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { money: p.money, tiers: [...p.weapons, ...p.abilities].map((g: any) => g.tier) }; });
  await expect(own(0)).toContainText('Level IV unlocked');
  await expect(own(1)).toContainText('0% to level II');
  await expect(page.locator('.arsenal .stash button')).toHaveCount(3); // the passive and two kinds of items
  await tap(page, 'KeyS'); await tap(page, 'KeyS');
  await tap(page, 'KeyD');
  await expect(own(0)).toHaveClass(/cur/);
  await expect(page.locator('.deal')).toHaveText(/Upgrade/);
  await tap(page, 'Enter');
  await expect.poll(async () => (await now()).tiers).toEqual([4, 1, 1, 1]);
  const { money } = await now();
  expect(money).toBeLessThan(500);
  await tap(page, 'KeyS');
  await expect(own(1)).toHaveClass(/cur/);
  await expect(page.locator('.deal')).toContainText('Use it more first');
  await tap(page, 'Enter');
  expect(await now()).toEqual({ money, tiers: [4, 1, 1, 1] });
  // It is the same with an ability: it says what is missing, and one click is enough once it has been used
  await expect(own(2)).toContainText('0% to level II');
  await own(2).click();
  expect(await now()).toEqual({ money, tiers: [4, 1, 1, 1] });
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].abilities[0].xp = 30; });
  await expect(own(2)).toContainText('Level II unlocked');
  await own(2).click();
  await expect.poll(async () => (await now()).tiers).toEqual([4, 1, 2, 1]);
  await shot(page, 'shop-gear');
  // Back leads to the offer from before
  await tap(page, 'Escape');
  await expect(current(page)).toHaveAttribute('data-row', '2');
});

for (const lang of ['en', 'de']) test(`one player at 1440 x 810: all five offers, the whole gear and the button to buy are in sight (${lang})`, async ({ page }) => {
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await startWithKeyboard(page);
  await openShop(page);
  await page.setViewportSize({ width: 1440, height: 810 });
  await frames(page);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.offer, .deal > *, .foot > *, .arsenal > *, .held > *, [data-buy] span')].filter((e) => e.checkVisibility()).flatMap((e) => {
    const r = e.getBoundingClientRect(), room = (e.closest('.page, .arsenal') ?? e.closest('.col')!).getBoundingClientRect();
    return r.top < room.top - 1 || r.bottom > room.bottom + 1 || r.left < room.left - 1 || r.right > room.right + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' ? [`${e.className} ${e.textContent}`] : [];
  }))).toEqual([]);
});

const sold = (page: Page) => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { locked: p.offers.map((o: any, i: number) => (o.locked ? i : -1)).filter((i: number) => i >= 0), ids: p.offers.map((o: any) => o.id), hp: p.hp, money: p.money, rerolls: p.rerolls }; });
test('T and a click on the lock keep an offer, everything locked leaves nothing to reroll', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  const lock = (n: number) => page.locator(`.page [data-lock="${n}"]`), reroll = page.locator('[data-reroll]');
  await expect(page.locator('.deal [data-lock]')).toHaveText(/T\s*Lock/);
  await tap(page, 'KeyT');
  await expect(page.locator('.deal [data-lock]')).toHaveText(/T\s*Unlock/);
  await lock(2).click();
  await frames(page);
  expect(await sold(page)).toMatchObject({ locked: [0, 2], money: 500 });
  await expect(page.locator('.offer.locked')).toHaveCount(2);
  await shot(page, 'shop-locked');
  await settle(page);
  await tap(page, 'KeyV');
  const after = await sold(page);
  expect([after.ids[0], after.ids[2], after.locked, after.rerolls]).toEqual(['katana', 'energy', [0, 2], 1]);
  for (const n of [...after.ids.keys()].filter((i) => i !== 0 && i !== 2)) await lock(n as number).click();
  await expect(reroll).toHaveText('Everything is locked');
  await tap(page, 'KeyV');
  expect((await sold(page)).rerolls).toBe(1);
  await lock(2).click();
  await expect(reroll).toContainText('Reroll');
  // In the details as well
  await tap(page, 'KeyR');
  await expect(page.locator('.thing .lock')).not.toHaveClass(/on/);
  await tap(page, 'KeyT');
  await expect(page.locator('.thing .lock')).toHaveClass(/on/);
});

test('the health is the button that heals: with the keys, with the mouse, and off when nothing is missing', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  const heal = page.locator('[data-heal]');
  await expect(heal).toHaveText(/100 \/ 100\s*Health is full/);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].hp = 20; });
  await expect(heal).toHaveText(/Heal\s*20\s*55 \/ 100\s*9/);
  await tap(page, 'KeyW');
  await expect(heal).toHaveClass(/cur/);
  await expect(page.locator('.deal')).toHaveText(/Heal/);
  await tap(page, 'KeyR');
  await expect(page.locator('.about')).toContainText('First Aid Kit');
  await tap(page, 'KeyR');
  await tap(page, 'Enter');
  expect(await sold(page)).toMatchObject({ hp: 55, money: 491 });
  await heal.click(); await heal.click();
  await expect(heal).toContainText('Health is full');
  await heal.click();
  const { hp, money } = await sold(page);
  expect(hp).toBe(100);
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.hp = 20; p.money = 1; });
  await heal.click();
  await expect(heal).toContainText('Not enough coins');
  expect(money).toBeLessThan(470);
});

test('Tab turns the pages: own stats and the last round', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await tap(page, 'Tab');
  await expect(page.locator('nav .on')).toHaveText('My stats');
  const cells = (stat: string) => page.locator(`.sheet [data-info^="stat:${stat}:"] > *`);
  await expect(cells('greed')).toHaveText(['Coins', '112%', '–', '112%']);
  await expect(cells('regen')).toHaveText(['Regeneration', '0/s', '+0.4/s', '0.4/s']);
  // The sentences are in the info box
  await cells('regen').first().hover();
  await expect(page.locator('#info')).toContainText('You heal 24 health per minute.');
  await expect(page.locator('#info')).toContainText('Total0.4/s');
  await page.mouse.move(5, 5);
  await shot(page, 'shop-stats');
  await tap(page, 'Tab');
  await expect(page.locator('nav .on')).toHaveText('Last round');
  const lines = page.locator('.line:has(.share)');
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText('Pistol');
  await expect(lines.nth(0)).toContainText('60%');
  await expect(lines.nth(0)).toContainText('21 kills · 142 shots · 61% hit');
  await expect(lines.nth(2)).toContainText('used 4×');
  await expect(page.locator('.page')).toContainText('34 (5 hits)');
  await shot(page, 'shop-round');
  await tap(page, 'KeyD');
  await expect(page.locator('.scope .on')).toContainText('Whole run');
  // Nothing is selected in here, the buttons below work all the same
  await expect(current(page)).toHaveCount(0);
  await tap(page, 'Tab');
  await expect(page.locator('nav .on')).toHaveText('Offers');

  await page.locator('[data-page=round]').click();
  await expect(page.locator('.scope .on')).toContainText('Whole run');
  await page.locator('[data-scope="wave"]').click();
  await expect(page.locator('.scope .on')).toContainText('Wave 1');
});

test('pointing at an offer selects it without buying it, a click on a weapon asks', async ({ page }) => {
  await startLocal(page);
  await openShop(page);
  await page.locator('[data-row="2"]').hover();
  await expect(page.locator('[data-row="2"]')).toHaveClass(/cur/);
  // Pointing at the gear selects there
  await page.locator('[data-gear="1"]').hover();
  await expect(page.locator('[data-gear="1"]')).toHaveClass(/cur/);
  await page.locator('[data-row="0"]').click();
  await expect(page.locator('.swap')).toBeVisible();
  // While it is asked the mouse may cross everything on its way
  await page.locator('[data-gear="2"]').hover();
  await page.waitForTimeout(300);
  await page.locator('.swap [data-slot="0"]').click();
  await expect(page.locator('.swap [data-slot].on')).toContainText('Pistol');
  await page.locator('[data-keep]').click();
  await expect(page.locator('.swap')).toHaveCount(0);
  await page.locator('[data-details]').click();
  await expect(page.locator('.about')).toContainText('Compared to Baseball Bat');
  // Arrows for the mouse lead to the next offer without going back
  await page.locator('.steps [data-step="1"]').click();
  await expect(page.locator('.thing b')).toHaveText('Body Armor');
  expect((await state(page)).players[0].money).toBe(500);
});

test('the question which weapon goes does not move while its numbers are worked out', async ({ page }) => {
  await startLocal(page);
  await openShop(page);
  await page.locator('[data-row="0"] b').first().waitFor();
  const seen = await page.evaluate(async () => {
    const tops = new Set<number>(), texts = new Set<boolean>();
    document.querySelector<HTMLElement>('[data-row="0"] b')!.click();
    for (let more = 20; more > 0;) {
      await new Promise(requestAnimationFrame);
      const slot = document.querySelector('.swap [data-slot="0"]');
      if (!slot) continue;
      const waits = document.querySelector('.swap')!.textContent!.includes('…');
      tops.add(Math.round(slot.getBoundingClientRect().top)); texts.add(waits);
      if (!waits) more--;
      // Another number of the player, and all of it is worked out once more
      if (more === 10 && texts.size < 2) { (window as any).__ROTBOX__.sim.players[0].stats.damage += 50; more--; }
    }
    return { places: tops.size, waited: texts.has(true) };
  });
  expect(seen).toEqual({ places: 1, waited: true });
});

test('a click counts although the line under the mouse changes before the button is let go', async ({ page }) => {
  await startLocal(page);
  await openShop(page);
  const change = (what: string, price: number) => page.evaluate(([w, n]) => { const p = (window as any).__ROTBOX__.sim.players[0]; if (w === 'price') p.offers[0].price = n; else Object.assign(p.offers[0], { id: w, price: n }); }, [what, price] as const);
  const line = page.locator('[data-row="0"]'), name = line.locator('b'), slot = page.locator('.swap [data-slot="0"]');
  await expect(line).not.toContainText('…'); // the fights that try it out are over
  // On the way its numbers change, like they do when these fights end
  await name.hover();
  await page.mouse.down();
  await change('price', 77);
  await expect(line).toContainText('77');
  await page.mouse.up();
  // The same for the place it goes to
  await expect(slot).not.toHaveClass(/on/);
  await slot.hover();
  await page.mouse.down();
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].stats.damage += 50; });
  await frames(page, 20);
  await page.mouse.up();
  await expect(slot).toHaveClass(/on/);
  await page.locator('[data-keep]').click();
  // Another weapon came to this place: nothing is bought, at most it asks
  await page.locator('[data-row="2"]').hover();
  await expect(page.locator('[data-row="2"]')).toHaveClass(/cur/);
  await name.hover();
  await page.mouse.down();
  await change('machete', 60);
  await expect(line).toContainText('60');
  await page.mouse.up();
  await frames(page);
  expect((await state(page)).players[0].money).toBe(500);
});

test('controllers and the keyboard turn pages for themselves, also while waiting', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await tap(page, 'Space');
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await begin(page);
  await mode(page).toBe('game');
  await openShop(page);
  const on = (i: number) => page.locator('.col').nth(i).locator('nav .on');
  await expect(page.locator('.col').nth(0).locator('nav kbd')).toHaveText(['LB', 'RB']);
  await expect(page.locator('.col').nth(1).locator('nav kbd')).toHaveText(['Q', 'E']);
  await press(page, 0, 8);
  await expect(on(0)).toHaveText('My stats');
  await expect(on(1)).toHaveText('Offers');
  // Tab does the same as E
  await tap(page, 'KeyE'); await tap(page, 'Tab');
  await expect(on(1)).toHaveText('Last round');
  await tap(page, 'KeyQ'); await expect(on(1)).toHaveText('My stats');
  await tap(page, 'KeyE');
  // B: back to the offers. Ready is held on every page.
  await press(page, 0, 1);
  await expect(on(0)).toHaveText('Offers');
  await button(page, 0, Y, true);
  await expect.poll(async () => (await state(page)).players[0].ready).toBe(true);
  await button(page, 0, Y, false);
  await frames(page);
  await press(page, 0, 8); await press(page, 0, 8);
  await expect(on(0)).toHaveText('Last round');
  await push(page, 0, 1, 0);
  await expect(page.locator('.col').nth(0).locator('.scope .on')).toContainText('Whole run');
  expect((await state(page)).players[0].ready).toBe(true);
});

test('fits on small and large screens with one to four players', async ({ page }) => {
  test.setTimeout(120_000);
  for (let n = 1; n <= 4; n++) {
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await page.evaluate(() => { (window as any).padCount = 4; });
    for (let i = 0; i < n; i++) await press(page, i, 0);
    await startLocal(page);
    await openShop(page);
    for (const [width, height] of [[1280, 640], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      for (const name of ['offers', 'stats', 'round']) {
        await frames(page);
        await shot(page, `fit-${n}-${height}-${name}`);
        const cols = await page.locator('#shop .col').all();
        expect(cols).toHaveLength(n);
        let right = 0;
        for (const c of cols) {
          const r = (await c.boundingBox())!, foot = (await c.locator('.foot').boundingBox())!;
          expect(r.x).toBeGreaterThanOrEqual(right);
          expect(r.y + r.height).toBeLessThanOrEqual(height);
          expect(foot.y + foot.height).toBeLessThanOrEqual(r.y + r.height);
          right = r.x + r.width;
          // Nothing sticks out sideways
          expect(await c.evaluate((e) => [e, ...e.querySelectorAll('.page, nav, .foot, .arsenal, .deal')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className))).toEqual([]);
        }
        expect(right).toBeLessThanOrEqual(width);
        for (let i = 0; i < n; i++) await press(page, i, 8);
      }
    }
  }
});

for (const lang of ['de', 'en']) test(`a keyboard next to controllers: what its buttons do can be read in full (${lang})`, async ({ page }) => {
  await fakePads(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const pads of [1, 2, 3]) {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await seats(page);
    await page.evaluate((n) => { (window as any).padCount = n; }, pads);
    for (let i = 0; i < pads; i++) await press(page, i, 0);
    await expect(page.locator('#slots .slot.on')).toHaveCount(pads + 1);
    await startLocal(page);
    await openShop(page);
    await expect(page.locator('#shop .deal [data-buy]')).toHaveCount(pads + 1);
    // Locked and with the details open the words are others
    for (const other of [false, true]) for (const width of [1920, 1600, 1280]) {
      await page.setViewportSize({ width, height: width * 9 / 16 });
      if (other && width === 1920) { await page.locator('.col:first-child .deal [data-lock]').click(); await page.locator('.col:first-child .deal [data-details]').click(); }
      await frames(page);
      expect.soft(await page.locator('.deal button > span, .foot span').evaluateAll((all) => all.filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), `${pads + 1} at ${width}${other ? ', locked, details' : ''}`).toEqual([]);
    }
  }
});

/** Many different items, a stat at its limit, one that has got worse and the longest names */
async function dress(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    s.players.forEach((p: any, i: number) => {
      // The forms with the longest names in either language
      p.weapons = [{ id: 'sword', tier: i % 2 ? 4 : 2 }, { id: i % 2 ? 'pistol' : 'sword', tier: i % 2 ? 2 : 4 }];
      p.abilities[1] = { id: 'turret', tier: i % 2 ? 2 : 3 };
      for (const id of ['steak', 'boots', 'scope', 'gloves', 'coffee', 'magnet', 'plate', 'plaster', 'clover', 'dice', 'watch', 'piggy', 'vest', 'vest', 'berserk', 'berserk', 'supply', 'serum', 'oath', 'target', 'card']) s.giveItem(p, id);
      p.stats.dodge = 60;
    });
    s.openShop();
  });
  await mode(page).toBe('shop');
  await frames(page);
}
/** Everything on the page with the stats that is not in sight, cut off or not in its column */
const untidy = (page: Page, all = true): Promise<string[]> => page.evaluate((whole) => [...document.querySelectorAll<HTMLElement>('.page.stats')].flatMap((box) => {
  const found: string[] = [], room = box.getBoundingClientRect(), rows = [...box.querySelectorAll<HTMLElement>('.value')], shown = [...box.querySelectorAll<HTMLElement>('.sheet *')].filter((e) => !(e instanceof SVGElement) && e.checkVisibility());
  if (rows.length !== 25) found.push(`${rows.length} rows`);
  if (whole && box.scrollHeight > box.clientHeight + 1) found.push(`${box.scrollHeight} px in ${box.clientHeight}`);
  for (const e of shown) {
    const r = e.getBoundingClientRect(), range = document.createRange();
    if (r.right > room.right + 1 || r.left < room.left - 1 || (whole && r.bottom > room.bottom + 1)) found.push(`outside: ${e.textContent}`);
    if (e.children.length || !e.textContent) continue;
    range.selectNodeContents(e);
    const text = range.getBoundingClientRect();
    if (text.width > r.width + 1 || text.height > e.closest<HTMLElement>('.value, .top')!.getBoundingClientRect().height + 3) found.push(`cut off: ${e.textContent}`);
  }
  // One right edge per column, two of them where the halves stand next to each other
  for (const n of [1, 2, 3]) {
    const edges = new Set(rows.map((r) => { const c = r.children[n]!, range = document.createRange(); range.selectNodeContents(c); return c.textContent ? Math.round(range.getBoundingClientRect().right) : -1; }).filter((x) => x >= 0));
    if (Math.max(...edges) - Math.min(...edges) > 1 && edges.size > 2) found.push(`column ${n} ends at ${[...edges]}`);
  }
  return found;
}), all);

for (const lang of ['en', 'de']) test(`all stats are in sight at once, nothing is cut off (${lang})`, async ({ page }) => {
  test.setTimeout(120_000);
  for (const [players, sizes] of [[2, [[1920, 1080], [1366, 768], [1280, 720]]], [4, [[1920, 1080]]]] as const) {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await page.evaluate(() => { (window as any).padCount = 4; });
    for (let i = 0; i < players; i++) await press(page, i, 0);
    await startLocal(page);
    await dress(page);
    for (let i = 0; i < players; i++) await press(page, i, 8);
    await expect(page.locator('.sheet')).toHaveCount(players);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await frames(page);
      expect.soft(await untidy(page), `${players} at ${width} x ${height}`).toEqual([]);
    }
  }
});

test('the page with the stats scrolls by keyboard and controller where it is too long', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await tap(page, 'Space');
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await begin(page);
  await mode(page).toBe('game');
  await dress(page);
  await page.setViewportSize({ width: 700, height: 420 });
  await press(page, 0, 8); await tap(page, 'Tab');
  const col = (i: number) => page.locator('.col').nth(i), top = (i: number) => col(i).locator('.page').evaluate((e) => e.scrollTop);
  expect(await untidy(page, false)).toEqual([]);
  for (const [i, down, up, right] of [[0, () => press(page, 0, 13), () => press(page, 0, 12), () => press(page, 0, 15)], [1, () => tap(page, 'KeyS'), () => tap(page, 'KeyW'), () => tap(page, 'KeyD')]] as const) {
    await down(); await down();
    const at = await top(i);
    expect(at).toBeGreaterThan(80);
    await right();
    expect(await top(i)).toBe(at);
    for (let n = 0; n < 30; n++) await down();
    expect(await col(i).locator('.page').evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop)).toBeLessThan(2);
    await up();
    expect(await top(i)).toBeGreaterThan(0);
  }
  // The other pages still have their lines
  await tap(page, 'Tab'); await tap(page, 'Tab');
  await expect(col(1).locator('.cur')).toHaveAttribute('data-row', '0');
});

test('reroll on the page with the stats shows the new offers', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await settle(page);
  await tap(page, 'Tab');
  await tap(page, 'KeyV');
  await expect(page.locator('nav .on')).toHaveText('Offers');
  expect((await state(page)).players[0].money).toBeLessThan(500);
});

test('the info button of a controller explains the stats row by row', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await begin(page);
  await mode(page).toBe('game');
  await dress(page);
  await press(page, 0, 8);
  const box = page.locator('.info:not(#info)'), at = page.locator('.look');
  await press(page, 0, 11);
  await expect(at).toHaveAttribute('data-info', /^stat:maxHp:/);
  await expect(box).toContainText('Max health');
  const order: string[] = [];
  for (let i = 0; i < 25; i++) { order.push((await at.getAttribute('data-info'))!.split(':')[1]!); await press(page, 0, 13); }
  expect(order).toEqual(await page.locator('.value').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.info!.split(':')[1])));
  for (let i = 0; i < 25 && !(await at.getAttribute('data-info'))!.startsWith('stat:dodge:'); i++) await press(page, 0, 12);
  await expect(at).toHaveAttribute('data-info', /^stat:dodge:/);
  await expect(box).toContainText('You avoid 50% of all hits.');
  await expect(box).toContainText('Totalmax. 50%');
  await expect(at.locator('b')).toHaveText('max. 50%');
});

/** Nothing, one item, and more than there will ever be: where the columns are, and whether all of the notice can be read */
async function notices(page: Page): Promise<{ at: string[]; full: boolean[] }> {
  const at: string[] = [], full: boolean[] = [];
  // As many different ones each time, only what they say about the next wave is different
  const calm = Object.fromEntries(['vest', 'plaster', 'clover', 'steak', 'boots', 'scope', 'gloves', 'coffee', 'magnet'].map((id) => [id, 1])), { magnet: _, ...rest } = calm;
  for (const items of [calm, { ...rest, megaphone: 1 }, { megaphone: 1, crown: 1, metronome: 1, fuse: 1, tooth: 1, socks: 1, hourglass: 1, invite: 1, soup: 1 }]) {
    await page.evaluate(([own, before]) => { (window as any).__ROTBOX__.sim.players.forEach((p: any, i: number) => { p.items = i % 2 && 'crown' in own ? before : own; p.fresh = p.items; }); }, [items, { ...rest, megaphone: 1 }]);
    await frames(page);
    at.push(await page.evaluate(() => [...document.querySelectorAll('.col, .col > *, .page .row, .foot > *')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }).join(' ')));
    full.push(await page.locator('#shopNews').evaluate((e) => e.scrollHeight <= e.clientHeight + 1));
  }
  return { at, full };
}
for (const lang of ['en', 'de']) test(`the notice about the next wave never moves the columns (${lang})`, async ({ page }) => {
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.evaluate(() => { (window as any).padCount = 1; });
  await tap(page, 'Space'); await press(page, 0, 0);
  await startLocal(page);
  await openShop(page);
  for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720], [800, 600]] as const) {
    await page.setViewportSize({ width, height });
    await frames(page);
    const { at, full } = await notices(page);
    expect.soft(at[1], `${width}`).toBe(at[0]);
    expect.soft(at[2], `${width}`).toBe(at[0]);
    expect.soft(full, `${width}`).toEqual([true, true, true]);
  }
});

/**
 * The next level of the first weapon can be paid, that of the second one still has to be learnt, the coins are short for the first ability, and the second one still has to be used.
 * Then what every place says without its colours, and whatever is cut off or sticks out.
 */
async function raises(page: Page, weapon = 'hammer'): Promise<void> {
  await page.evaluate((id) => { for (const p of (window as any).__ROTBOX__.sim.players) { p.weapons = [{ id, tier: 1, xp: 99999 }, { id: 'bat', tier: 1, xp: 5 }]; p.offers[0].sold = true; } }, weapon);
  await frames(page);
  const price = await page.locator('.arsenal [data-gear="0"] strong').first().textContent();
  await page.evaluate((n) => { for (const p of (window as any).__ROTBOX__.sim.players) { p.money = n; Object.assign(p.abilities[0], { tier: 4, xp: 1e4 }); p.abilities[1].xp = 5; } }, Number(price));
  await frames(page);
}
const signs = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.arsenal')].map((all) => [...all.querySelectorAll<HTMLElement>('.held')].slice(0, 4).map((e) => {
  const seen = (what: string) => [...e.querySelectorAll<HTMLElement>(what)].filter((x) => x.checkVisibility()), cut = (x: HTMLElement) => getComputedStyle(x).display !== 'inline' && x.scrollWidth > x.clientWidth + 1;
  const { right, bottom } = e.getBoundingClientRect(), out = (x: HTMLElement) => x.getBoundingClientRect().right > right + 1 || x.getBoundingClientRect().bottom > bottom + 1;
  return { rise: seen('.rise').map((x) => x.textContent).join(), filled: seen('.rise').some((x) => getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)'), lacks: seen('.lacks, .say').some((x) => /missing|fehlen/.test(x.textContent!) && x.textContent!.match(/[1-9]/) !== null), bar: seen('.learn:not(.full)').length, wrong: seen(':scope > *, .up > *').filter((x) => cut(x) || out(x)).map((x) => `${x.className}: ${x.textContent}`) };
})));
const AT_ONCE = [{ rise: 'II', filled: true, lacks: false, bar: 0, wrong: [] }, { rise: '', filled: false, lacks: false, bar: 1, wrong: [] }, { rise: 'V', filled: false, lacks: true, bar: 0, wrong: [] }, { rise: '', filled: false, lacks: false, bar: 1, wrong: [] }];
for (const lang of ['en', 'de']) for (const n of [1, 2, 4]) test(`what can have its next level is seen at once, and not by its colour alone: ${n} (${lang})`, async ({ page }) => {
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.evaluate((k) => { (window as any).padCount = k; }, n);
  for (let i = 0; i < n; i++) await press(page, i, 0);
  await startLocal(page);
  await openShop(page);
  await raises(page);
  for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 640]] as const) {
    await page.setViewportSize({ width, height });
    await frames(page, 6);
    await shot(page, `raise-${n}-${width}-${lang}`);
    expect.soft(await signs(page), `${width}`).toEqual(Array(n).fill(AT_ONCE));
  }
  // Bought, it is back to normal at once
  const own = page.locator('.arsenal').first().locator('[data-gear="2"]');
  await page.evaluate(() => { for (const p of (window as any).__ROTBOX__.sim.players) { p.money = 9999; p.abilities[0].tier = 4; } });
  await expect(own).not.toHaveClass(/poor/);
  await own.click();
  await expect(own).toHaveClass(/perfect/);
  await expect(own.locator('.rise')).toHaveCount(0);
});

/** Everything can have its next level: two weapons, each with a choice of two, and both abilities. rich: with the coins for it */
async function forks(page: Page, ids: readonly string[], rich: boolean): Promise<void> {
  await page.evaluate(([pair, much]) => { for (const p of (window as any).__ROTBOX__.sim.players) { p.money = much ? 900 : 1; p.items = { plaster: 1, clover: 2, steak: 2, boots: 1, scope: 1 }; p.weapons = pair.map((id: string) => ({ id, tier: 1, xp: 99999 })); for (const a of p.abilities) a.xp = 99999; } }, [ids, rich] as const);
  await frames(page);
}
/** What is cut off in the gear, sticks out of its row or lies on something else, and every row that does not say its price or what is missing */
const crammed = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.arsenal')].flatMap((all, player) => {
  const seen = (e: Element) => (e as HTMLElement).checkVisibility(), box = (e: Element) => e.getBoundingClientRect(), wrong: string[] = [], tell = (e: Element, why: string) => wrong.push(`${player} ${e.className || e.tagName} ${e.textContent!.slice(0, 30)}: ${why}`);
  const inside = (e: Element, room: Element) => { const a = box(e), b = box(room); return a.left >= b.left - 1 && a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1; };
  for (const e of [...all.children].filter(seen)) if (!inside(e, all.closest('.col')!)) tell(e, 'leaves the column');
  for (const row of all.querySelectorAll<HTMLElement>('.held')) {
    const parts = [...row.querySelectorAll<HTMLElement>(':scope > *, .what > *, .up, .up > *, .coins')].filter(seen);
    for (const e of parts) {
      if (!inside(e, row)) tell(e, 'leaves its row');
      // What it does may end in dots, a name and a price never
      if (getComputedStyle(e).display !== 'inline' && !e.matches('.new') && e.scrollWidth > e.clientWidth + 1) tell(e, 'is cut off');
    }
    for (const list of [row, ...row.querySelectorAll('.ups, .up')]) {
      const next = [...list.children].filter(seen);
      next.forEach((a, i) => { for (const b of next.slice(i + 1)) { const p = box(a), q = box(b); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1 && !a.matches('em')) tell(b, `lies on ${a.className}`); } });
    }
    if (!parts.some((e) => /\d/.test(e.textContent!) && e.matches('.coins'))) tell(row, 'has no price');
  }
  const stash = all.querySelector('.stash')!;
  if (seen(stash) && innerHeight > 520 && stash.scrollHeight > stash.clientHeight + 1) tell(stash, 'has to scroll');
  return wrong;
}));
const FORKED = [['shotgun', 'launcher'], ['smg', 'minigun']] as const;
test('what a shield does while it is raised is said once for each of its forms', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await startLocal(page);
  await openShop(page);
  const labels = page.locator('.forms-two .pair:not(.head) > :first-child');
  for (const [id, fact, value] of [['buckler', en.facts.labels.guard, en.catalogue.values.guard], ['kite', en.facts.labels.walk, en.catalogue.values.raised]] as const) {
    await forks(page, [id, 'bat'], true);
    await press(page, 0, 15); await press(page, 0, 0); await press(page, 0, 11);
    await expect(labels.filter({ hasText: fact })).toHaveCount(1);
    expect((await labels.allInnerTexts()).filter((l) => l.trim() === value)).toEqual([]);
    await press(page, 0, 11); await press(page, 0, 2); await press(page, 0, 2);
  }
});
for (const lang of ['en', 'de']) for (const n of [1, 2, 3, 4]) test(`both weapons wait for a choice of two and nothing is cut off: ${n} (${lang})`, async ({ page }) => {
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.evaluate((k) => { (window as any).padCount = k; }, n);
  for (let i = 0; i < n; i++) await press(page, i, 0);
  await startLocal(page);
  await openShop(page);
  for (const [width, height] of [[1920, 1080], [1600, 900], [1536, 864], [1366, 640], [1280, 720], [1280, 620], [1024, 640]] as const) {
    await page.setViewportSize({ width, height });
    for (const ids of FORKED) for (const rich of [true, false]) {
      await forks(page, ids, rich);
      await expect(page.locator('.held.fork.open')).toHaveCount(2 * n);
      expect.soft(await crammed(page), `${ids.join()} at ${width} x ${height}, ${rich ? 'rich' : 'poor'}`).toEqual([]);
    }
  }
  // The longest names there are, where the buttons are the narrowest
  if (n !== 2) return;
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((w) => nextForms({ id: w, tier: 1 }).length > 1)) {
    await forks(page, [id, id], true);
    expect.soft(await crammed(page), id).toEqual([]);
  }
});

test.describe('on a phone', () => {
  for (const lang of ['en', 'de']) for (const n of [1, 2]) test(`both weapons wait for a choice of two and nothing is cut off: ${n} (${lang})`, async ({ page }) => {
    await fakePads(page, n);
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    if (n > 1) for (let i = 0; i < n; i++) await press(page, i, 0);
    await startLocal(page);
    await openShop(page);
    for (const [width, height] of [[832, 384], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      for (const ids of FORKED) for (const rich of [true, false]) {
        await forks(page, ids, rich);
        expect.soft(await crammed(page), `${ids.join()} at ${width}, ${rich ? 'rich' : 'poor'}`).toEqual([]);
      }
    }
  });
  for (const lang of ['en', 'de']) test(`what can have its next level is seen at once (${lang})`, async ({ page }) => {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await startLocal(page);
    await openShop(page);
    await raises(page);
    for (const [width, height] of [[832, 384], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      await frames(page, 6);
      await shot(page, `raise-phone-${width}-${lang}`);
      expect.soft(await signs(page), `${width}`).toEqual([AT_ONCE]);
    }
  });
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 832, height: 384 } });
  for (const lang of ['en', 'de']) test(`offers in two columns, all stats at once, the buttons always in sight (${lang})`, async ({ page }) => {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await startLocal(page);
    await dress(page);
    await openShop(page);
    await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.items = { steak: 2, boots: 1, scope: 1, gloves: 1, coffee: 1, magnet: 1, plate: 1, clover: 2, dice: 1, watch: 1 }; });
    await page.waitForTimeout(700); // taps right after the fight do not count
    const { at, full } = await notices(page);
    expect([at[1], at[2], full[1]]).toEqual([at[0], at[0], true]);
    // The sixth offer, and a notice above
    await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.items = { steak: 2, boots: 1, scope: 1, gloves: 1, coffee: 1, magnet: 1, plate: 1, clover: 2, dice: 1, watch: 1, megaphone: 1, serum: 1 }; p.fresh = { serum: 1 }; p.offers.push({ kind: 'item', id: 'bell', rarity: 0, price: 16, sold: false }); });
    for (const [width, height] of [[832, 384], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      // As if there were a notch at both sides
      for (const notch of [0, 40]) for (const name of ['offers', 'stats', 'round']) {
        await page.evaluate((n) => { for (const e of ['--edge-l', '--edge-r']) document.body.style.setProperty(e, n ? `${n}px` : ''); }, notch);
        await page.locator(`[data-page=${name}]`).tap();
        await frames(page);
        const where = `${name} at ${width} x ${height}, notch ${notch}`;
        expect.soft(await page.evaluate((n) => [...document.querySelectorAll<HTMLElement>('#shopTitle, #shopMenu, #shopNews, .col, .col > *, .foot .row, .col nav button')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height).flatMap((e) => {
          const r = e.getBoundingClientRect(), wide = e.scrollWidth > e.clientWidth + 1;
          return wide || r.left < n || r.right > innerWidth - n || r.top < 0 || r.bottom > innerHeight ? [`${e.id || e.className} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}${wide ? ' too wide' : ''}`] : [];
        }), notch), where).toEqual([]);
        if (name === 'stats' && (!notch || width === 832)) expect.soft(await untidy(page), where).toEqual([]);
        // Nothing tiny, only the word at a limit may be a bit smaller
        expect.soft(await page.locator('.col *').evaluateAll((all) => all.filter((e) => e.checkVisibility() && !e.matches('.value small') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11.99).map((e) => e.textContent)), where).toEqual([]);
        if (name !== 'offers') continue;
        const rows = await page.locator('.page .row').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(), p = e.closest('.page')!.getBoundingClientRect(); return { left: Math.round(r.left), hidden: Math.round(r.bottom - p.bottom) }; }));
        expect.soft(new Set(rows.map((r) => r.left)).size, where).toBe(2);
        if (!notch && width === 832) expect.soft(Math.max(...rows.map((r) => r.hidden)), where).toBeLessThanOrEqual(1);
      }
    }
  });
});

test('names, tiers and one decimal: the details of the gear show what the next level changes', async ({ page }) => {
  await seats(page);
  await page.locator('#slots .name').fill('<b>Max');
  await startLocal(page);
  await openShop(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].abilities[1] = { id: 'rage', tier: 1 }; });
  await expect(page.locator('#shopCols header b')).toHaveText('<b>Max');
  await expect(page.locator('[data-row="3"]')).toContainText('Abilities ready sooner');
  await page.locator('[data-gear="3"]').hover();
  await expect(page.locator('[data-gear="3"]')).toHaveClass(/cur/);
  await page.locator('[data-details]').click();
  await expect(page.locator('.about')).toHaveText(/Cooldown\s*24 s\s*20 s/);
  await expect(page.locator('.about')).toHaveText(/Lasts\s*2.8 s\s*4 s/);
});

test('the dinner bell: everybody reads whose fault it is, and the next wave is bigger', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await tap(page, 'Space');
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  await openShop(page);
  await expect(page.locator('#shopOmens')).toBeEmpty();
  const before = await page.locator('.col').first().boundingBox();
  await page.evaluate(() => { for (const p of (window as any).__ROTBOX__.sim.players) p.offers.push({ kind: 'item', id: 'bell', rarity: 0, price: 16, sold: false }); });
  const row = page.locator('.col').first().locator('[data-row="5"]');
  await expect(row).toContainText('Dinner Bell');
  await expect(row.locator('.full .pos')).toContainText('Much faster attacks');
  await expect(row.locator('.full .neg')).toContainText('Many more zombies');
  for (let i = 0; i < 5; i++) await tap(page, 'KeyS');
  await expect(row).toHaveClass(/cur/);
  await tap(page, 'KeyR');
  await expect(page.locator('.about').first()).toContainText('50% more zombies');
  await tap(page, 'KeyR');
  await tap(page, 'Enter');
  await expect(row).toContainText('Sold');
  const names = await page.locator('.col').first().textContent();
  await expect(page.locator('#shopOmens')).toHaveText(/^Next wave:? 50% more zombies \(.+\)$/);
  expect(names).toContain((await page.locator('#shopOmens').textContent())!.match(/\((.+)\)/)![1]);
  expect(await page.locator('.col').first().boundingBox()).toEqual(before);
  await shot(page, 'shop-omen');

  const usual = await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; const { wave } = s; for (const p of s.players) s.setReady(p.id, true); return wave; });
  await expect.poll(async () => (await state(page)).wave).toBe(usual + 1);
  await expect(page.locator('#banner i')).toHaveText(/^50% more zombies \(.+\)$/);
  await shot(page, 'wave-omen');
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.spawnTotal)).toBe(Math.round(waveCount(usual + 1, 2) * early(RULES.medium, 'count', usual + 1) * 1.5));
});
