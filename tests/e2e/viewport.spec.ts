import { expect, test, type Page } from '@playwright/test';
import { beginOnline, calm, createOnline, fakePads, frames, go, joinOnline, press, seats, shot, startLocal, state } from './helpers';

/**
 * The game always fills the window and the browser never shows a scrollbar. Whatever is longer than the window scrolls
 * inside of its menu, with what is selected in sight. Every screen has to be in here.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const SIZES = [[1920, 1080], [1366, 768], [1024, 640], [800, 600], [640, 360], [390, 844], [2560, 720]] as const;

test.describe.configure({ mode: 'parallel', timeout: 240_000 });
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const open = async (page: Page, path = '/') => { await page.goto(path); await expect(page.locator('body')).toHaveClass(/loaded/); await frames(page); };
const entry = (page: Page, list: string, text: string) => page.locator(`#${list} button`, { hasText: text });
/** One player per device: the keyboard, then controllers */
async function join(page: Page, players: number): Promise<void> {
  await seats(page);
  await page.evaluate((n) => { (window as any).padCount = n; }, players - 1);
  for (let i = 0; i < players - 1; i++) await press(page, i, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(players);
}
async function start(page: Page): Promise<void> {
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
}
/** A shop with long texts, and numbers of a whole run */
async function openShop(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    for (const p of s.players) {
      p.items = { plaster: 1, clover: 2, vest: 3, steak: 1, crown: 1, metronome: 1, megaphone: 1 };
      p.round.by = Object.fromEntries(['pistol', 'bat', 'grenade', 'dash', 'knives', 'turret', 'smg'].map((id, i) => [id, { damage: 900 - i * 90, kills: 21, uses: 142, tries: 142, hits: 87 }]));
    }
    s.openShop();
    for (const p of s.players) {
      p.money = 500;
      p.offers = [
        { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'exo', rarity: 3, price: 30, sold: false },
        { kind: 'item', id: 'brain', rarity: 3, price: 50, sold: false }, { kind: 'item', id: 'watch', rarity: 2, price: 48, sold: false }, { kind: 'item', id: 'coffee', rarity: 0, price: 24, sold: false },
        // With a long text, on top of the usual offers, and a notice about the next wave above it all
        { kind: 'item', id: 'pandora', rarity: 3, price: 60, sold: false },
      ];
    }
  });
  await mode(page).toBe('shop');
}

/** Everything that is wrong with the window as it is now. Tries to scroll it as well. */
const problems = (page: Page): Promise<string[]> => page.evaluate(() => {
  const found: string[] = [], w = innerWidth, h = innerHeight, root = document.documentElement, { body } = document;
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id && `#${e.id}`}${typeof e.className === 'string' && e.className ? `.${e.className.trim().replace(/\s+/g, '.')}` : ''}`;
  const shown = [...body.querySelectorAll<HTMLElement>('*')].filter((e) => !(e instanceof SVGElement) && e.checkVisibility({ visibilityProperty: true }));

  // The page: nothing to scroll in either direction, whoever asks for it
  if (root.scrollHeight > root.clientHeight || root.scrollWidth > root.clientWidth) found.push(`the page is ${root.scrollWidth} x ${root.scrollHeight}`);
  if (root.clientWidth !== w || root.clientHeight !== h) found.push('the window has a scrollbar');
  scrollTo(300, 300);
  for (const e of [root, body, ...document.querySelectorAll('.screen')]) { e.scrollTop = 300; e.scrollLeft = 300; }
  for (const e of shown.filter((x) => x.matches('button, input, .row, .line, .card.sel, .slot, .pl')).slice(-3)) e.scrollIntoView();
  document.querySelector('#debug')!.scrollIntoView({ block: 'end' });
  const moved = [root, body, ...document.querySelectorAll('.screen')].filter((e) => e.scrollTop || e.scrollLeft);
  if (scrollX || scrollY || moved.length) found.push(`scrolled: ${moved.map(name)}`);

  const c = document.querySelector('#stage canvas')!.getBoundingClientRect();
  if ([c.left, c.top, c.right - w, c.bottom - h].some((v) => Math.abs(v) > 0.01)) found.push(`the canvas covers ${c.left} ${c.top} ${c.right} ${c.bottom}`);

  for (const e of shown) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), px = (v: string) => parseFloat(v) || 0;
    if (s.display === 'inline' || e instanceof HTMLCanvasElement) continue;
    const upright = e.offsetWidth - e.clientWidth - px(s.borderLeftWidth) - px(s.borderRightWidth) > 1;
    const lying = e.offsetHeight - e.clientHeight - px(s.borderTopWidth) - px(s.borderBottomWidth) > 1;
    if (lying) found.push(`${name(e)} scrolls sideways`);
    // At the edge it would look like the scrollbar of the browser
    if (upright && r.right > w - 4) found.push(`${name(e)} has a scrollbar at the edge of the window`);
    if (upright && r.width > w - 4 && r.height > h - 4) found.push(`${name(e)} has a scrollbar and covers the window`);
  }
  // Nothing is cut off at the edge
  const parts = shown.filter((e) => e.parentElement!.matches('.screen, #hold, #fail, #hud, #players, #shopCols, #catalogue > header') || e.matches('#lab, #showcase, #toasts > div, #netStatus'));
  for (const e of parts) {
    // The numbers of a countdown jump: what counts is where they come to rest
    e.style.animation = 'none';
    const r = e.getBoundingClientRect();
    e.style.animation = '';
    if (r.height && (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1)) found.push(`${name(e)} is cut off: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
  }
  // The buttons of the shop stay inside of their column
  for (const e of shown.filter((x) => x.parentElement!.matches('.col'))) {
    const r = e.getBoundingClientRect(), col = e.parentElement!.getBoundingClientRect();
    if (r.bottom > col.bottom + 1 || r.right > col.right + 1) found.push(`${name(e)} sticks out of its column`);
  }
  return found;
});

/** Selected buttons and lines that cannot be seen, because the window or their list ends before them */
// What is inert is only a picture of something selected, in the gallery
const hidden = (page: Page): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.list .cur, .slots .cur, .col:first-child .cur, .entries .cur, .card.sel')].filter((e) => e.checkVisibility() && !e.closest('[inert]')).flatMap((e) => {
  const r = e.getBoundingClientRect(), card = e.closest('.slot');
  // The free seat next to four or five people lies in the corner, outside of the list
  const apart = !!card && getComputedStyle(card).position === 'absolute', box = (apart ? null : e.closest('.list, .slots, .exact, .page, .entries, .cards'))?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
  const top = Math.max(0, box.top), bottom = Math.min(innerHeight, box.bottom), room = Math.min(r.height, bottom - top);
  const seen = Math.min(r.bottom, bottom) - Math.max(r.top, top);
  return room > 12 && seen >= room - 2 ? [] : [`${e.textContent!.slice(0, 30)}: ${Math.round(seen)} of ${Math.round(r.height)}`];
}));

/** Looks at the screen in every size. The same page is used all the time, so the game has to follow. */
async function everySize(page: Page, screen: string, also: () => Promise<void> = async () => {}): Promise<void> {
  for (const [width, height] of SIZES) {
    const at = `${screen} at ${width} x ${height}`;
    await page.setViewportSize({ width, height });
    await frames(page, 3);
    await expect.soft.poll(() => hidden(page), { message: `selected in ${at}` }).toEqual([]);
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, 40);
    await calm(page); // on a busy machine it would scroll after the key below
    expect.soft(await problems(page), at).toEqual([]);
    // The wheel and the check have moved the lists, a key brings the selection back
    await also();
    await shot(page, `vp-${screen}-${width}x${height}`);
  }
}
/** Goes through a menu: every entry can be reached and seen */
async function walk(page: Page, key = 'ArrowDown', steps = 3): Promise<void> {
  for (let i = 0; i < steps; i++) {
    await tap(page, key);
    await expect.soft.poll(() => hidden(page), { message: `${(await state(page)).mode} ${JSON.stringify(page.viewportSize())}` }).toEqual([]);
  }
}
const seen = (page: Page) => () => walk(page);

test('title, players, online, code, connecting, dev, settings, controls, graphics, sound and keys', async ({ page }) => {
  test.setTimeout(240_000);
  await page.routeWebSocket('**/ws', () => {}); // never answers
  await open(page);
  await everySize(page, 'title', seen(page));
  await join(page, 1);
  for (let i = 0; i < 3; i++) await page.locator('#slots .add').first().click();
  await tap(page, 'ArrowUp');
  await everySize(page, 'setup-bots', () => walk(page, 'ArrowUp', 13));
  for (let i = 0; i < 3; i++) await page.locator('#slots .bot .remove').first().click();
  await everySize(page, 'setup', seen(page));
  await page.locator('#close').click();
  await mode(page).toBe('title');
  await join(page, 4);
  await everySize(page, 'setup4', seen(page));
  await page.locator('#slots .name').first().focus();
  await everySize(page, 'names');

  await page.locator('#close').click(); // for everybody, so it asks
  await mode(page).toBe('ask');
  await everySize(page, 'ask', seen(page));
  await page.locator('#askList button').last().click();
  await mode(page).toBe('title');
  await go(page, 'Dev');
  await everySize(page, 'dev', seen(page));
  await go(page, 'Back', 'Settings');
  await everySize(page, 'settings', seen(page));
  await entry(page, 'settingsList', 'Graphics').click();
  await everySize(page, 'graphics', seen(page));
  await entry(page, 'graphicsList', 'Back').click();
  await entry(page, 'settingsList', 'Sound').click();
  await everySize(page, 'sound', seen(page));
  await entry(page, 'soundList', 'Back').click();
  await entry(page, 'settingsList', 'Controls').click();
  await everySize(page, 'steering', seen(page));
  await entry(page, 'steeringList', 'Change keys').click();
  await everySize(page, 'controls', () => walk(page, 'ArrowDown', 14));
  await page.locator('#controlsList button').nth(2).click();
  await everySize(page, 'controls-asking');
  for (let i = 0; i < 4; i++) await tap(page, 'Escape');
  await mode(page).toBe('title');

  await joinOnline(page);
  await everySize(page, 'code');
  await page.locator('#codeBack').click();
  await mode(page).toBe('online');
  await everySize(page, 'online', seen(page));
  await go(page, 'Create a game');
  await mode(page).toBe('connecting');
  await everySize(page, 'connecting');
});

test('arena: mode, rounds, a fight, the shop and the end', async ({ page }) => {
  await open(page);
  await seats(page);
  await entry(page, 'setupList', 'Arena').click();
  await everySize(page, 'arena-setup', seen(page));
  await join(page, 2);
  await everySize(page, 'arena-setup2', seen(page));
  await startLocal(page);
  await everySize(page, 'arena-countdown');
  await expect(page.locator('#hold')).toBeHidden();
  await everySize(page, 'arena-round');
  const fall = () => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.hurtPlayer(s.players[1], 9999, 0, 0, 0, { seeping: true }); s.players[1].invuln = 0; s.hurtPlayer(s.players[1], 9999, 0, 0, 0, { seeping: true }); });
  await fall();
  await expect.poll(async () => (await state(page)).mode, { timeout: 20_000 }).toBe('shop'); // the winner has a moment to look around
  await everySize(page, 'arena-shop');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.arena.rounds = 1; s.finish(); });
  await mode(page).toBe('over');
  await everySize(page, 'arena-over', seen(page));
});

test('the controller test, with none, one and four of them, and while teaching', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).pads[1].id = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'; (window as any).pads[2].id = 'Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)'; });
  await go(page, 'Settings', 'Controls', 'Test controllers');
  await mode(page).toBe('pads');
  await everySize(page, 'pads-none');
  for (const n of [1, 4]) {
    await page.evaluate((k) => { (window as any).padCount = k; }, n);
    await expect(page.locator('.pad-card')).toHaveCount(n);
    await everySize(page, `pads-${n}`);
  }
  await page.locator('.pad-card [data-do=teach]').nth(1).click();
  await everySize(page, 'pads-teaching');
});

test('after loading: whose controller is whose, with six people and long names', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { for (let i = 0; i < 6; i++) localStorage.setItem(`rotbox.name.pad${i}`, 'Wilhelmina W'.slice(0, 12)); });
  await page.evaluate(() => { (window as any).padCount = 6; });
  for (let i = 0; i < 6; i++) await press(page, i, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(6);
  await start(page);
  await page.addInitScript(() => { (window as any).padCount = 6; });
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('sort');
  for (let i = 0; i < 4; i++) {
    await expect(page.locator('#sortSkip')).toHaveAttribute('aria-disabled', 'false');
    await press(page, i, 0);
    await expect(page.locator('#sortDone span')).toHaveCount(i + 1);
  }
  await everySize(page, 'sort');
});

test('touch controls and arranging them', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }));
  await open(page);
  await go(page, 'Settings', 'Controls', 'Touch controls');
  await everySize(page, 'touch', seen(page));
  await entry(page, 'touchList', 'Second fire button').click();
  await entry(page, 'touchList', 'Arrange buttons').click();
  await mode(page).toBe('arrange');
  await everySize(page, 'arrange', () => walk(page, 'ArrowDown', 2));
});

test('all sections of the sound lab, with something picked', async ({ page }) => {
  await open(page);
  await go(page, 'Dev', 'Sound lab');
  await mode(page).toBe('soundlab');
  const tabs = page.locator('#soundlab nav button'), count = await tabs.count();
  for (let i = 0; i < count; i++) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await tabs.nth(i).click();
    await page.locator('#soundlab .entries button').nth(1).click();
    await everySize(page, `soundlab${i}`, () => walk(page, 'ArrowDown', 2));
  }
});

test('the gallery of all parts', async ({ page }) => {
  await open(page);
  await go(page, 'Dev', 'Parts of the look');
  await mode(page).toBe('parts');
  await everySize(page, 'parts', () => walk(page, 'ArrowDown', 2));
});

test('all sections of the catalogue', async ({ page }) => {
  await open(page);
  await go(page, 'Dev', 'Catalog');
  await mode(page).toBe('catalogue');
  for (let i = 0; i < 5; i++) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.locator('#catalogue nav button').nth(i).click();
    await everySize(page, `catalogue${i}`, () => walk(page, 'ArrowDown', 1));
  }
  for (const key of ['PageDown', 'End', 'Space', 'Home']) await tap(page, key);
  expect(await problems(page)).toEqual([]);
});

for (const players of [1, 4])
  test(`game, shop, pause and game over with ${players}`, async ({ page }) => {
    await open(page);
    await join(page, players);
    await start(page);
    await everySize(page, `game${players}`);
    for (const key of ['ArrowDown', 'ArrowRight', 'Space', 'PageDown', 'End']) await tap(page, key);
    expect(await problems(page)).toEqual([]);

    await tap(page, 'Escape');
    await everySize(page, `pause${players}`, seen(page));
    await tap(page, 'Escape');
    await openShop(page);
    for (const name of ['offers', 'stats', 'round']) {
      await everySize(page, `shop${players}-${name}`, () => walk(page, 'ArrowDown', 7));
      await tap(page, 'Tab');
      for (let i = 0; i < players - 1; i++) await press(page, i, 4);
    }
    // The question before a weapon is replaced, and everything about something of the gear
    const column = page.locator('.col').first();
    await column.locator('[data-row="0"]').click();
    await expect(page.locator('.swap')).toBeVisible();
    await everySize(page, `shop${players}-swap`);
    await column.locator('[data-keep]').click();
    await expect(page.locator('.swap')).toHaveCount(0);
    // Which of two forms, with the longest texts: everybody in their own column, one of them without the coins
    await page.evaluate(() => (window as any).__ROTBOX__.sim.players.forEach((p: any, i: number) => { p.weapons[0] = { id: ['sword', 'wand', 'bow', 'pistol'][i], tier: 1 + (i & 1), xp: 1e4 }; if (i) p.money = 3; }));
    for (const c of await page.locator('.col').all()) await c.locator('[data-gear="0"]').click();
    await expect(page.locator('.forms-two')).toHaveCount(players);
    await everySize(page, `shop${players}-forms`);
    for (const c of await page.locator('.col').all()) await c.locator('[data-keep]').click();
    await column.locator('[data-gear="4"]').click();
    await column.locator('[data-details]').click();
    await expect(page.locator('.about')).toHaveCount(1);
    await everySize(page, `shop${players}-gear`);
    await column.locator('[data-details]').click();
    // The wheel moves the page of the shop and nothing else
    await page.setViewportSize({ width: 800, height: 600 });
    await tap(page, 'Tab'); await tap(page, 'Tab'); // the last round, the stats may all fit
    const list = page.locator('.page').first();
    await list.evaluate((e) => { e.scrollTop = 0; });
    await list.hover();
    await page.mouse.wheel(0, 120);
    await expect.poll(() => list.evaluate((e) => e.scrollTop)).toBeGreaterThan(50);
    expect(await problems(page)).toEqual([]);

    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.startWave(); s.god = false; s.players.forEach((p: any) => s.hurtPlayer(p, 9999, 0, 0)); });
    await mode(page).toBe('over');
    await everySize(page, `over${players}`, seen(page));
  });

/** The blocks of the players: how much of the picture they cover, and what is wrong with where they are */
const blocks = (page: Page) => page.evaluate(() => {
  const all = [...document.querySelectorAll('#players .pl')].map((e) => e.getBoundingClientRect()), wrong: string[] = [];
  all.forEach((a, i) => {
    if (a.left < 0 || a.right > innerWidth || a.bottom > innerHeight) wrong.push(`${i} leaves the window`);
    for (const b of all.slice(i + 1)) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) wrong.push(`${i} is on another one`);
  });
  for (const e of document.querySelectorAll<HTMLElement>('#players .pl u, #players .bar > span')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') wrong.push(`cut off: ${e.textContent}`);
  for (const e of document.querySelectorAll('#players .pl u')) if (e.getBoundingClientRect().right > e.closest('.pl')!.getBoundingClientRect().right) wrong.push(`sticks out: ${e.textContent}`);
  return { many: all.length, share: all.reduce((sum, r) => sum + r.width * r.height, 0) / innerWidth / innerHeight, high: Math.max(...all.map((r) => r.height)), wrong };
});
test('the HUD is small with one to six players, also in the first wave with all keys', async ({ page }) => {
  await open(page);
  await join(page, 6);
  await start(page);
  await page.evaluate(() => { for (const p of (window as any).__ROTBOX__.sim.players) p.money = 12345; });
  for (let n = 6; n > 0; n--) {
    await page.evaluate((k) => { (window as any).__ROTBOX__.sim.players.forEach((p: any, i: number) => { p.gone = i >= k; }); }, n);
    for (const [width, height] of [[1920, 1080], [1280, 720]] as const) for (const wave of [1, 7]) {
      const at = `${n} at ${width} x ${height} in wave ${wave}`;
      await page.setViewportSize({ width, height });
      await page.evaluate((w) => { const s = (window as any).__ROTBOX__.sim; s.wave = w; if (w > 1) s.time += 60; }, wave);
      await expect(page.locator('#players .cell kbd:visible')).toHaveCount(wave === 1 ? n * 4 : 0);
      const { many, share, high, wrong } = await blocks(page);
      expect(many, at).toBe(n);
      expect.soft(wrong, at).toEqual([]);
      // Only in the small window, and only while the keys are there, it is a little more
      expect.soft(share, at).toBeLessThan(width === 1280 && wave === 1 ? 0.115 : 0.09);
      expect.soft(high, at).toBeLessThan(height * 0.13);
    }
  }
});

test('whatever has to be seen is seen behind a block of the HUD: it fades, and comes back afterwards', async ({ page }) => {
  await open(page);
  await join(page, 2);
  await start(page);
  const first = page.locator('#players .pl').first(), seen = () => first.locator('.face').evaluate((e) => Number(getComputedStyle(e).opacity));
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, [p, o] = s.players;
    s.step = () => {}; s.zn = 0; s.crates = []; s.finds = []; s.trophies = [];
    p.x = p.px = 1150; o.x = o.px = 1250; p.y = p.py = o.y = o.py = 700;
  });
  await page.waitForTimeout(1500); // until the camera is there
  await expect(first).not.toHaveClass(/behind/);
  expect(await seen()).toBe(1);
  // Something out of a crate lies right behind the first block
  await page.evaluate(() => {
    const r = (window as any).__ROTBOX__, a = r.at(0), b = r.at(1), scale = (b.x - a.x) / 100, box = document.querySelector('#players .pl')!.getBoundingClientRect();
    r.sim.finds.push({ x: 1150 + ((box.left + box.right) / 2 - a.x) / scale, y: 700 + ((box.top + box.bottom) / 2 - a.y) / scale, kind: 'prize', life: 60 });
  });
  await expect(first).toHaveClass(/behind/);
  await expect.poll(seen).toBeCloseTo(0.25);
  await expect(page.locator('#players .pl').nth(1)).not.toHaveClass(/behind/);
  // Little health is still said as loudly as before
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].hp = 5; });
  await expect.poll(() => first.locator('.top').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.finds = []; s.players[0].hp = 100; });
  await expect(first).not.toHaveClass(/behind/);
  await expect.poll(seen).toBe(1);
  // In a pause everything can be read and asked about
  await tap(page, 'Escape');
  await mode(page).toBe('pause');
  await expect(first.locator('.who')).toBeVisible();
  await expect(page.locator('#players .cell kbd:visible')).toHaveCount(8);
});

for (const players of [1, 4])
  test(`the goal with ${players}, and a defeat after it`, async ({ page }) => {
    await open(page);
    await join(page, players);
    await start(page);
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 20; s.time = 2345; for (const p of s.players) { p.kills = 1234; p.damage = 234567; } });
    await everySize(page, `counter${players}`);
    await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
    await mode(page).toBe('over');
    await everySize(page, `goal${players}`, seen(page));
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.goOn(); s.startWave(); s.god = false; for (const p of s.players) { p.invuln = 0; s.hurtPlayer(p, 9999, 0, 0); } });
    await expect(page.locator('#overText .goal')).toBeVisible();
    await everySize(page, `after-goal${players}`, seen(page));
  });

test('lab with panel and showcase', async ({ page }) => {
  await open(page, '/?lab=hunter');
  await everySize(page, 'lab-character');
  for (const tab of ['weapon', 'ability', 'item']) {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.locator(`#showcase [data-a="tab"][data-v="${tab}"]`).click();
    await everySize(page, `lab-${tab}`, async () => { await tap(page, 'PageDown'); expect.soft(await hidden(page), tab).toEqual([]); });
  }
  await tap(page, 'KeyB');
  await everySize(page, 'lab-closed');
});

test('online lobby, an online pause and messages', async ({ page, browser }) => {
  await open(page);
  await createOnline(page);
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await expect(page.locator('#lobbySeats .slot.on')).toHaveCount(2);
  await everySize(page, 'lobby', seen(page));
  const guest = await (await browser.newContext()).newPage();
  await open(guest, `/#${(await state(page)).code}`);
  await joinOnline(guest);
  await mode(guest).toBe('lobby');
  await everySize(guest, 'lobby-guest', seen(guest));
  await beginOnline(page);
  await mode(guest).toBe('game');
  await everySize(guest, 'online');
  await tap(page, 'Escape');
  await expect(guest.locator('#hold')).toBeVisible();
  await everySize(guest, 'hold');
  await expect(guest.locator('#hold button')).toBeVisible({ timeout: 75_000 });
  await everySize(guest, 'hold-over');
  await tap(guest, 'Escape');
  await everySize(guest, 'pause-online', seen(guest));
  await entry(guest, 'pauseList', 'Settings').click();
  await expect(guest.locator('#settingsNote')).toContainText('Connection:');
  await everySize(guest, 'settings-online', seen(guest));
  await guest.context().close();

  // Messages and the last resort if nothing works
  await page.evaluate(() => {
    const status = document.getElementById('netStatus')!, fail = document.getElementById('fail')!;
    status.hidden = false;
    status.textContent = 'Connection lost, trying again';
    document.getElementById('toasts')!.innerHTML = '<div class="bad">There is no game with this code any more. Has somebody closed it?</div>'.repeat(3);
    fail.querySelector('pre')!.textContent = 'Error: something went wrong\n'.repeat(80);
  });
  await everySize(page, 'messages');
  await page.evaluate(() => { document.getElementById('fail')!.hidden = false; });
  await everySize(page, 'fail');
});

test('a phone, by tapping only: menus, a fight, the shop and the lab', async ({ browser }) => {
  const page = await (await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  // The mouse and the keys of the other tests would make it a computer again
  const check = async (screen: string) => {
    await expect(page.locator('body')).toHaveClass(/touch/);
    for (const [width, height] of [[390, 844], [844, 390]] as const) {
      await page.setViewportSize({ width, height });
      await frames(page, 3);
      expect.soft(await problems(page), `${screen} at ${width} x ${height}, touch`).toEqual([]);
      await shot(page, `vp-touch-${screen}-${width}`);
    }
  };
  await open(page);
  await check('title');
  await seats(page);
  await check('setup');
  await page.locator('#close').tap();
  for (const way of [['Online'], ['Settings', 'Graphics'], ['Settings', 'Controls'], ['Dev', 'Catalog']]) {
    for (const text of way) { await go(page, text); await check(text); }
    for (const _ of way) { await page.locator('#close').tap(); await frames(page); }
  }
  await mode(page).toBe('title');
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  await check('game');
  await openShop(page);
  await check('shop');
  await page.locator('#shopMenu').tap();
  await mode(page).toBe('pause');
  await check('pause');
  await entry(page, 'pauseList', 'Other characters').tap();
  await mode(page).toBe('ask');
  await check('ask');
  await entry(page, 'askList', 'Stay').tap();
  await entry(page, 'pauseList', 'Main menu').tap();
  await go(page, 'Dev', 'Lab');
  await mode(page).toBe('game');
  await check('lab');
  await page.locator('#thumbs [data-do=panels]').tap();
  await expect(page.locator('#showcase')).toBeVisible();
  await check('lab-panels');
  await page.context().close();
});

test('the canvas covers the window with a fractional device scale and in fullscreen', async ({ browser }) => {
  for (const deviceScaleFactor of [1.25, 1.5, 3]) {
    const page = await (await browser.newContext({ deviceScaleFactor, viewport: { width: 1366, height: 768 } })).newPage();
    await open(page);
    for (const [width, height] of [[1366, 768], [1093, 615], [391, 843]] as const) {
      await page.setViewportSize({ width, height });
      await frames(page);
      expect(await problems(page), `${deviceScaleFactor} ${width}`).toEqual([]);
      // Drawn for this size, not stretched
      const [w, h] = await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#stage canvas')!; return [c.width, c.height]; });
      expect(Math.abs(w! / h! - width / height)).toBeLessThan(0.01);
    }
    await page.evaluate(() => document.documentElement.requestFullscreen().catch(() => {}));
    await frames(page);
    expect(await problems(page), `${deviceScaleFactor} fullscreen`).toEqual([]);
    await page.context().close();
  }
});
