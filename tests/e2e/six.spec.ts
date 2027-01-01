/**
 * Five and six people at one television: every page that is divided between them, with the longest names, in both languages and at every size
 * of a screen. The check of Couchgames looks at them (docs/surfaces.md over there), and one game is played from the first menu into the second wave.
 */
import { expect, test, type Page } from '@playwright/test';
import { openLobby } from 'couchgames-sdk/playwright';
import { Surfaces, surfaceText, type SurfaceException } from 'couchgames-check/playwright';
import { begin, beginByKey, createOnline, fakePads, frames, go, joinOnline, press, settle, shot, state } from './helpers';
import { installTour, tour } from './tour';

/* eslint-disable @typescript-eslint/no-explicit-any */
const A = 0, B = 1, Y = 3, SELECT = 8, START = 9, R3 = 11, DOWN = 13, RIGHT = 15;
const SIZES = [[1280, 720], [1920, 1080], [3840, 2160]] as const;
/** PLAYERS=4 shows what was like that before there were more */
const PLAYERS = (process.env.PLAYERS ?? '5,6').split(',').map(Number);
const NAMES = ['WWWWWWWWWWWW', 'Wilhelmine M', 'Maximiliane', 'Gwendolyn MW', 'Mohammed WMW', 'MMMMMMMMMMMM'];

/** Limits are in pixels of a picture of 1280 x 720, as everywhere in this check */
const KNOWN: SurfaceException[] = [
  // What is like that with four as well. How the menus look is not decided here.
  { rule: 'scrolls', at: '.slot .exact', limit: 760, reason: 'the details of a character are read with the right stick, with four as well' },
  { rule: 'scrolls', at: '#shop .page', limit: 660, reason: 'the pages of the shop are read with the right stick, with four as well' },
  { rule: 'scrolls', at: '#shop .peek', limit: 660, reason: 'everything about the selected offer is read with the right stick, the same is in the details with four as well' },
  { rule: 'scrolls', at: '.cards', limit: 1120, reason: 'the test of the controllers is as long as there are controllers, at 1280 x 720 with four as well' },
  { rule: 'cut-off', at: '#shop .page.offers .offer', limit: 40, reason: 'the last offer of a list that scrolls' },
  { rule: 'cut-off', at: '#lobby .share', limit: 12, reason: 'the invitation is two lines in the room of one, with four as well' },
  { rule: 'contrast', at: '.forms-two span', limit: 4.2, reason: 'the word for what a form is good against, on the colour of the chosen one, with four as well' },
  { rule: 'cut-off', at: '.offer p i', limit: 120, reason: 'at 1280 x 720 two lines of labels are all there is room for, with four as well: the details have all of them' },
  // What is only like that with five or six, and why
  { rule: 'covered', at: '#shop .page.round .line :is(b, strong, .named, dt, dd, p, span, u)', limit: 100, reason: 'the last line of a page that scrolls ends at the buttons, with four as well' },
  { rule: 'cut-off', at: '#shop .offer small span', limit: 10, reason: 'the kind of a weapon next to its name and price, in a sixth of 1920 pixels: the picture says it as well' },
  { rule: 'cut-off', at: '#shop .col header b', limit: 32, reason: 'twelve times W next to five digits of coins, in a sixth of 1280 pixels' },
  { rule: 'cut-off', at: '#players .who', limit: 40, reason: 'twelve times W in a sixth of 1280 pixels, in the pause' },
];

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
let errors: string[] = [];
test.beforeEach(({ page }) => { errors = []; page.on('pageerror', (e) => errors.push(String(e))); });
test.afterEach(() => expect(errors).toEqual([]));

/** With a seed every run is the same, but nothing is saved */
async function open(page: Page, pads: number, lang: string, seed = '&seed=5'): Promise<void> {
  await fakePads(page, pads);
  await page.goto(`/?lang=${lang}${seed}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
}
/** Everybody sits down, the first one opens the page with it */
async function sit(page: Page, n: number): Promise<void> {
  for (let i = 0; i < n; i++) { await press(page, i, A); await expect(page.locator('#slots .slot.on')).toHaveCount(i + 1); }
}
async function named(page: Page, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await page.locator(`.slot.on input.name[data-device="pad${i}"]:visible`).fill(NAMES[i]!);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await frames(page);
}
/** Looks at the page at every size */
const looks = (page: Page, seen: Surfaces, n: number, lang: string) => async (name: string): Promise<void> => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await frames(page, 6);
    await shot(page, `${name}-${n}-${lang}-${height}`);
    await seen.look(page, { name: `${name}, ${n} players, ${lang}, ${width} x ${height}` });
  }
};
/**
 * The game has decided for itself how large its letters are. And nobody taps on a television: whoever is there has a controller or a mouse.
 * The 44 px for fingers are the matter of phone.spec.ts.
 */
const surfaces = () => new Surfaces(KNOWN.map((e) => ({ ...e, sometimes: true })), { as: 'screen', text: false, target: 1 });
const done = (seen: Surfaces) => expect(surfaceText(seen.findings)).toBe('');

/** Something of everything, with long names: weapons, abilities, items, numbers of a long run */
const dress = (page: Page) => page.evaluate(() => {
  const s = (window as any).__ROTBOX__.sim;
  s.god = true;
  s.players.forEach((p: any, i: number) => {
    p.weapons = [{ id: ['sword', 'pistol', 'wand', 'bow', 'pistol', 'sword'][i], tier: 1 + (i % 4), xp: 1e4 }, { id: i % 2 ? 'pistol' : 'sword', tier: i % 2 ? 2 : 4, xp: 10 }];
    p.kills = 1234 + i; p.damage = 234567 + i; p.money = 12345;
    p.items = { plaster: 1, clover: 2, vest: 3, steak: 1, crown: 1, metronome: 1, megaphone: 1 };
    p.round.alive = 60;
    p.round.by = Object.fromEntries(['pistol', 'bat', 'grenade', 'dash', 'knives', 'turret', 'smg'].map((id, k) => [id, { damage: 9000 - k * 900, kills: 21, uses: 142, tries: 142, hits: 87 }]));
  });
});
const offers = (page: Page) => page.evaluate(() => {
  for (const p of (window as any).__ROTBOX__.sim.players) {
    p.money = 12345;
    p.offers = [
      { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'exo', rarity: 3, price: 30, sold: false },
      { kind: 'item', id: 'brain', rarity: 3, price: 50, sold: false }, { kind: 'item', id: 'watch', rarity: 2, price: 48, sold: false }, { kind: 'item', id: 'pandora', rarity: 3, price: 60, sold: false },
    ];
  }
});

test.describe.configure({ mode: 'parallel', timeout: 240_000 });
for (const lang of ['en', 'de']) for (const n of PLAYERS) {
  test(`${n} people choose, ${lang}`, async ({ page }) => {
    const seen = surfaces(), look = looks(page, seen, n, lang);
    await open(page, 6, lang);
    await sit(page, n);
    await named(page, n);
    // Everybody has a card in the same row
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await frames(page);
      const tops = await page.locator('#slots .slot.on').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect(new Set(tops).size, `${width}`).toBe(1);
    }
    await look('choice');
    for (let i = 0; i < n; i++) for (let k = 0; k <= i; k++) await press(page, i, RIGHT);
    await look('choice-others');
    for (let i = 0; i < n; i++) await press(page, i, R3);
    await expect(page.locator('#slots .exact')).toHaveCount(n);
    await look('choice-details');
    done(seen);
  });

  test(`${n} controllers are tested, ${lang}`, async ({ page }) => {
    const seen = surfaces(), look = looks(page, seen, n, lang);
    await open(page, n, lang);
    await go(page, ...(lang === 'de' ? ['Einstellungen', 'Steuerung', 'Controller testen'] : ['Settings', 'Controls', 'Test controllers']));
    await expect(page.locator('.pad-card')).toHaveCount(n);
    await look('pads');
    done(seen);
  });

  test(`${n} people in the lobby, ${lang}`, async ({ page }) => {
    const seen = surfaces(), look = looks(page, seen, n, lang);
    await open(page, 6, lang);
    await createOnline(page, n);
    await expect(page.locator('#lobbySeats .slot.on')).toHaveCount(n);
    await named(page, n);
    await look('lobby');
    done(seen);
  });

  test(`${n} people play, ${lang}`, async ({ page }) => {
    const seen = surfaces(), look = looks(page, seen, n, lang);
    await open(page, 6, lang);
    await sit(page, n);
    await named(page, n);
    for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) await press(page, i, RIGHT);
    await begin(page);
    await mode(page).toBe('game');
    await dress(page);
    await page.waitForTimeout(2500); // the name of the wave
    await look('hud');
    await press(page, 0, START);
    await mode(page).toBe('pause');
    await look('pause');
    await press(page, 0, R3);
    await expect(page.locator('.info:not(#info)')).toBeVisible();
    await look('pause-info');
    await press(page, 0, R3);
    await press(page, 0, B);
    await mode(page).toBe('game');
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = false; s.players.forEach((p: any) => { p.invuln = 0; p.stats.dodge = 0; s.hurtPlayer(p, 99999, 0, 0); }); });
    await mode(page).toBe('over');
    await look('over');
    done(seen);
  });

  test(`${n} people shop, ${lang}`, async ({ page }) => {
    const seen = surfaces(), look = looks(page, seen, n, lang);
    await open(page, 6, lang);
    await sit(page, n);
    await named(page, n);
    for (let i = 0; i < n; i++) for (let k = 0; k < i; k++) await press(page, i, RIGHT);
    await begin(page);
    await mode(page).toBe('game');
    await dress(page);
    await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
    await mode(page).toBe('shop');
    await settle(page);
    await offers(page);
    const all = async (button: number) => { for (let i = 0; i < n; i++) await press(page, i, button); };
    await expect(page.locator('#shop .col')).toHaveCount(n);
    await look('shop-offers');
    await page.locator('#shop .col [data-details]').evaluateAll((e) => e.forEach((b) => (b as HTMLElement).click()));
    await look('shop-details');
    await page.locator('#shop .col [data-details]').evaluateAll((e) => e.forEach((b) => (b as HTMLElement).click()));
    await all(SELECT);
    await look('shop-stats');
    await all(SELECT);
    await look('shop-round');
    await all(SELECT);
    // Which of two forms, with the longest texts
    await page.evaluate(() => (window as any).__ROTBOX__.sim.players.forEach((p: any, i: number) => { p.weapons[0] = { id: ['sword', 'wand', 'bow', 'pistol', 'sword', 'wand'][i], tier: 1 + (i & 1), xp: 1e4 }; if (i % 3 === 1) p.money = 3; }));
    await page.locator('.col [data-gear="0"]').evaluateAll((e) => e.forEach((b) => (b as HTMLElement).click()));
    await expect(page.locator('.forms-two')).toHaveCount(n);
    await look('forms');
    await page.locator('.col [data-keep]').evaluateAll((e) => e.forEach((b) => (b as HTMLElement).click()));
    for (let i = 1; i < n; i++) await page.locator('#shop .col').nth(i).locator('[data-ready]').click();
    await look('shop-ready');
    done(seen);
  });

  test(`${n} people reach the goal, and the end of an arena, ${lang}`, async ({ page }) => {
    const seen = surfaces(), look = looks(page, seen, n, lang);
    await open(page, 6, lang);
    await sit(page, n);
    await named(page, n);
    await begin(page);
    await mode(page).toBe('game');
    await dress(page);
    await page.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.wave = 20; sim.time = 2345; sim.openShop(); });
    await mode(page).toBe('over');
    await look('goal');
    await page.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.goOn(); });
    await page.goto(`/?seed=6&lang=${lang}`);
    await page.evaluate(() => { localStorage.removeItem('rotbox.run'); localStorage.setItem('rotbox.setup', JSON.stringify({ mode: 'arena', rounds: 5, bots: [], friendlyFire: false })); });
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/loaded/);
    if ((await state(page)).mode === 'title') await sit(page, n);
    await begin(page);
    await mode(page).toBe('game');
    await dress(page);
    await look('arena-hud');
    await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
    await mode(page).toBe('shop');
    await settle(page);
    await look('arena-shop');
    await page.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.arena.rounds = 1; sim.arena.wins = sim.players.map((_: any, i: number) => (i === 1 ? 5 : i % 3)); sim.finish(); });
    await mode(page).toBe('over');
    await look('arena-over');
    done(seen);
  });
}

/** Lets these controllers fight zombies: towards the closest one while it is far, aim and hold the trigger */
const hunt = (page: Page, n: number) => page.evaluate((count) => {
  let fought = false;
  setInterval(() => {
    const r = (window as any).__ROTBOX__, s = r.sim, fights = r.mode === 'game', ends = fought && !fights;
    fought = fights;
    for (let k = 0; k < count && (fights || ends); k++) {
      const pad = (window as any).pads[k], me = s.players[k];
      pad.axes = [0, 0, 0, 0];
      pad.buttons[7].pressed = false;
      if (!fights || !me?.alive) continue;
      let near = Infinity, at = 0;
      for (let i = 0; i < s.zn; i++) { const d = Math.hypot(s.zx[i] - me.x, s.zy[i] - me.y); if (d < near) { near = d; at = i; } }
      if (near === Infinity) continue;
      const a = Math.atan2(s.zy[at] - me.y, s.zx[at] - me.x), walk = near > 70 ? 1 : 0;
      pad.axes = [Math.cos(a) * walk, Math.sin(a) * walk, Math.cos(a), Math.sin(a)];
      pad.buttons[7].pressed = near < 420;
    }
  }, 30);
}, n);

test('five controllers: from the choice of characters through a wave into the shop and the next wave', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page, 5, 'en');
  await sit(page, 5);
  // Everybody turns to another character
  for (let i = 0; i < 5; i++) for (let k = 0; k < i; k++) await press(page, i, RIGHT);
  const chosen = await page.locator('#slots .slot.on strong').allTextContents();
  expect(new Set(chosen).size).toBe(5);
  await begin(page, 4);
  await mode(page).toBe('game');
  const from = await state(page);
  expect(from.players).toHaveLength(5);
  expect(new Set(from.players.map((p) => p.char)).size).toBe(5);
  await expect(page.locator('#players .pl:not(.far)')).toHaveCount(5);
  // A short wave, and nobody dies in it
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = true; s.toSpawn = Math.min(s.toSpawn, 40); });
  await hunt(page, 5);
  await expect.poll(async () => { const now = await state(page); return now.players.filter((p, i) => Math.hypot(p.x - from.players[i]!.x, p.y - from.players[i]!.y) > 20).length; }, { timeout: 30_000 }).toBe(5);
  await expect.poll(async () => (await state(page)).mode, { timeout: 120_000 }).toBe('shop');
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.players.every((p: any) => p.damage > 0))).toBe(true);
  await expect(page.locator('#shop .col')).toHaveCount(5);
  await settle(page);

  // Everybody buys with their own controller, and only for themselves
  await page.evaluate(() => { for (const p of (window as any).__ROTBOX__.sim.players) { p.money = 500; p.offers = ['vest', 'clover', 'energy'].map((id) => ({ kind: 'item', id, rarity: 1, price: 30, sold: false })); } });
  await frames(page);
  const purses = async () => (await state(page)).players.map((p) => p.money);
  for (let i = 4; i >= 0; i--) {
    for (let k = 0; k < i % 3; k++) await press(page, i, DOWN);
    await press(page, i, A);
    await expect.poll(purses).toEqual([0, 1, 2, 3, 4].map((k) => (k >= i ? 470 : 500)));
  }
  // Ready is a button that is held
  const hold = (pads: number[], on: boolean) => page.evaluate(([all, b, v]) => { for (const i of all) (window as any).pads[i].buttons[b].pressed = v; }, [pads, Y, on] as const);
  await hold([0, 1, 2, 3], true);
  await expect.poll(async () => (await state(page)).players.map((p) => p.ready)).toEqual([true, true, true, true, false]);
  expect((await state(page)).wave).toBe(1);
  await hold([0, 1, 2, 3], false);
  await hold([4], true);
  await expect.poll(async () => (await state(page)).wave).toBe(2);
  await hold([4], false);
  await mode(page).toBe('game');
  const next = await state(page);
  expect(next.players.map((p) => p.alive)).toEqual([true, true, true, true, true]);
});

test('six at one screen, with the keyboard: the fifth and the sixth lead everywhere with their controller, and the page goes on after a reload', async ({ page }) => {
  await installTour(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await open(page, 5, 'en', '');
  // The first one leads, and only their controller reaches the menu and the bots
  for (let i = 0; i < 4; i++) { await press(page, i, A); await expect(page.locator('#slots .slot.on')).toHaveCount(i + 1); }
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(5);
  // The one free seat that is left takes a bot, and whoever comes takes its place
  await expect(page.locator('#slots .slot:not(.on) .add')).toBeVisible();
  const way = await tour(page, [DOWN], 0);
  expect([way.missing, way.ugly]).toEqual([[], []]);
  for (let i = 0; i < 20 && !(await page.locator('#slots .add.cur, #slots .slot.cur:not(.on)').count()); i++) await press(page, 0, DOWN);
  await press(page, 0, A);
  await expect(page.locator('#slots .slot.bot')).toHaveCount(1);
  await shot(page, 'choice-bot');
  await press(page, 4, A);
  await expect(page.locator('#slots .slot.bot')).toHaveCount(0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(6);
  await beginByKey(page);
  await mode(page).toBe('game');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = true; s.openShop(); });
  await mode(page).toBe('shop');
  await settle(page);
  await offers(page);
  for (const [pad, seat] of [[3, 4], [4, 6]] as const) {
    // The same things are in every column, so those of this one have its number behind them
    const all = await tour(page, [DOWN, RIGHT, 14, 5, 12], pad);
    expect([all.missing.filter((what) => what.endsWith(` (${seat})`)), all.ugly], `controller ${pad + 1}`).toEqual([[], []]);
    expect(all.seen).toBeGreaterThanOrEqual(14);
  }
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await expect.poll(async () => (await state(page)).players.length).toBe(6);
  expect((await state(page)).wave).toBe(1);
});

test('six on two devices: five at one, one at the other, and a seventh finds no place', async ({ browser }) => {
  test.setTimeout(180_000);
  const visitor = async (pads: number, path = '/') => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await fakePads(page, pads);
    await page.goto(path);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    return page;
  };
  const a = await visitor(5);
  await createOnline(a, 5);
  const link = `/#${(await state(a)).code}`, b = await visitor(0, link);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  for (const p of [a, b]) await expect(p.locator('#lobbySeats .slot.on')).toHaveCount(6);
  await begin(a);
  for (const p of [a, b]) { await mode(p).toBe('game'); await expect(p.locator('#players .pl')).toHaveCount(6); }
  await shot(a, 'online-five'); await shot(b, 'online-one');
  // Nothing of the panels lies outside of the window or on each other, whether they are own ones or those of the others
  for (const p of [a, b]) {
    const boxes = await p.locator('#players .pl').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom] as const));
    for (const [i, [l, t, r, u]] of boxes.entries()) {
      expect([l >= 0, t >= 0, r <= 1280, u <= 720], `panel ${i}`).toEqual([true, true, true, true]);
      for (const [x, y, x2, y2] of boxes.slice(i + 1)) expect(l < x2 - 1 && x < r - 1 && t < y2 - 1 && y < u - 1, `panel ${i}`).toBe(false);
    }
  }
  const c = await visitor(0, link);
  await joinOnline(c);
  await expect(c.locator('body')).toContainText('full');
  expect((await state(c)).mode).not.toBe('game');
  for (const p of [a, b, c]) await p.context().close();
});

test('six phones and computers out of the lobby of Couchgames, each with one player', async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  const names = ['Ada', 'Ben', 'Cem', 'Dora', 'Emil', 'Fred'];
  const it = await openLobby(browser, { game: `${baseURL}/`, mode: 'own', shared: 'en', people: names.map((name, i) => ({ name, input: i % 2 ? 'touch' as const : 'keyboard' as const })) });
  try {
    const at = async (name: string) => (await it.frame(name)).evaluate(() => { const { mode: m, net, sim } = (window as any).__ROTBOX__; return { mode: m as string, seats: (net?.seats ?? []) as string[], players: sim.players.length as number }; });
    const all = async (what: string) => { for (const name of names) await expect.poll(() => at(name).then((s) => s.mode, () => ''), { timeout: 60_000, message: name }).toBe(what); };
    await all('lobby');
    for (const name of names) await expect(it.game(name).locator('#lobbySeats .slot.on')).toHaveCount(6);
    const colours = await it.game('Ada').locator('#lobbySeats .slot').evaluateAll((e) => e.map((x) => (x as HTMLElement).style.getPropertyValue('--c')));
    expect(new Set(colours).size).toBe(6);
    await shot(it.page('Ada'), 'visit-six'); await shot(it.page('Ben'), 'visit-six-phone');
    for (const name of names) { const sure = it.game(name).locator('#lobbySeats button.sure'); if (names.indexOf(name) % 2) await sure.tap(); else await sure.click(); }
    for (const name of names) await expect(it.game(name).locator('#lobbySeats .sure.on')).toHaveCount(6);
    await it.game('Ada').getByRole('button', { name: 'Start game' }).click();
    await all('game');
    for (const name of names) expect((await at(name)).players).toBe(6);
    await shot(it.page('Ben'), 'visit-six-phone-game');
  } finally { await it.close(); }
});
