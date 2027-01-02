import { expect, test, type Page } from '@playwright/test';
import { begin, fakePads, frames, ownClock, press, settle, shot, startClock, state } from './helpers';
import { DOWN, KINDS, LEFT, RIGHT, UP, buttonOf, choose, hintsOf, installTour, lookAround, lookOf, quick, tour, write, type Kind, type Tour } from './tour';

/**
 * Whatever reacts to the mouse or the keyboard has to work with nothing but a controller. No mouse and no key is used in
 * here. Every screen has to be in here: a new button that no direction leads to fails the test. If something has a button
 * of its own instead, it says so with data-pad, and a test has to press that button.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel' });
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, RT = 7, BACK = 8, START = 9, R3 = 11;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
async function open(page: Page, path = '/?seed=5', pads = 1, kinds: Kind[] = []): Promise<void> {
  await fakePads(page, pads);
  await page.addInitScript((ids) => ids.forEach((id, i) => { (window as any).pads[i].id = id; }), kinds.map((k) => KINDS[k].id));
  await installTour(page);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
}
const entry = (list: string, i: number) => `#${list} [data-i="${i}"]`;
/** Lists grow, so entries of long ones are found by their text */
async function find(page: Page, list: string, what: number | string): Promise<number> {
  if (typeof what === 'number') return what;
  const all = await page.locator(`#${list} button`).evaluateAll((e) => e.map((b) => [b.textContent!, Number((b as HTMLElement).dataset.i)] as const)), it = all.find(([s]) => s.includes(what));
  expect(it, `${what} in ${all.join(', ')}`).toBeDefined();
  return it![1];
}
/** Down to an entry and confirm */
async function pick(page: Page, list: string, what: number | string): Promise<void> {
  const i = await find(page, list, what);
  for (let n = 0; n < 20 && !(await page.locator(`${entry(list, i)}.cur`).count()); n++) await quick(page, 0, DOWN);
  // What begins from the choice of characters has to be held
  if (await page.locator(`${entry(list, i)} > u`).count()) await begin(page, 0, A); else await quick(page, 0, A);
}
/** Through several menus */
const way = async (page: Page, ...steps: [list: string, what: number | string][]) => { for (const [list, what] of steps) await pick(page, list, what); };
/** Whoever confirms on Play has a seat, the others join there */
const join = async (page: Page, n = 1) => { for (let i = 0; i < n; i++) await quick(page, i, A); await expect(page.locator('#slots .slot.on')).toHaveCount(n); };
const join0 = async (page: Page, confirm: number) => { await quick(page, 0, confirm); await expect(page.locator('#slots .slot.on')).toHaveCount(1); };
async function play(page: Page): Promise<void> {
  await begin(page); await mode(page).toBe('game');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
}
async function openShop(page: Page, money = 500): Promise<void> {
  await page.evaluate((coins) => {
    const s = (window as any).__ROTBOX__.sim;
    for (const p of s.players) { p.items = { plaster: 1, clover: 2 }; p.round.by = { pistol: { damage: 600, kills: 21, uses: 142, tries: 142, hits: 87 } }; }
    s.openShop();
    for (const p of s.players) {
      p.money = coins;
      p.offers = [
        { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'vest', rarity: 1, price: 30, sold: false }, { kind: 'item', id: 'energy', rarity: 2, price: 50, sold: false },
      ];
    }
  }, money);
  await mode(page).toBe('shop');
  await frames(page);
}
/** Nothing is left over, and whatever was selected could be seen */
function complete(t: Tour, screen: string, least: number, shortcuts: string[] = []): void {
  expect.soft(t.missing, `${screen}: no way leads here with a controller. Make it part of the menu (src/focus.ts), or give it a button of its own with data-pad`).toEqual([]);
  expect.soft(t.ugly, `${screen}: selected, but nobody can see it`).toEqual([]);
  expect.soft(t.seen, `${screen}: elements reached`).toBeGreaterThanOrEqual(least);
  expect.soft(t.shortcuts, `${screen}: these have a button of their own, a test in this file has to press it`).toEqual(shortcuts);
}
/** In the corner of every menu, tests go back with the button for it all the time */
const CLOSE = ['#close: back'];
/** The first button for a bot is part of the menu, those after it do the same */
const CARD = ['.add: confirm', '.name: extra', '.slot: confirm', '.sure: confirm', '.turn: details', 'button: left', 'button: right'];
const SEATS = [...CLOSE, ...CARD];

test('title, players, bots, settings and what is below, online and dev: every element can be reached', async ({ page }) => {
  test.setTimeout(120_000);
  await page.routeWebSocket('**/ws', () => {}); // never answers
  await open(page);
  const list = [DOWN];
  complete(await tour(page, list), 'title', 5);
  for (let i = 0; i < 5 && !(await page.locator(`${entry('titleList', 0)}.cur`).count()); i++) await quick(page, 0, DOWN);
  await join(page);
  complete(await tour(page, list), 'setup', 5, SEATS);
  await quick(page, 0, A); // the last one reached was the button for a bot
  await expect(page.locator('#slots .slot.bot.cur')).toHaveCount(1);
  complete(await tour(page, list), 'setup with a bot', 5, [...SEATS, '.on: confirm', '.remove: extra', 'button: confirm'].sort());
  for (let i = 0; i < 12 && !(await page.locator('#slots .slot.bot.cur').count()); i++) await quick(page, 0, UP);
  await quick(page, 0, Y);
  await expect(page.locator('#slots .slot.bot')).toHaveCount(0);
  await pick(page, 'setupList', 'Back');
  await mode(page).toBe('title');
  await pick(page, 'titleList', 'Settings');
  await mode(page).toBe('settings');
  complete(await tour(page, list), 'settings', 6, CLOSE);
  for (const [i, name, least] of [['Graphics', 'graphics', 5], ['Sound', 'sound', 4], ['Controls', 'steering', 3]] as const) {
    await pick(page, 'settingsList', i);
    await mode(page).toBe(name);
    complete(await tour(page, list), name, least, CLOSE);
    if (name !== 'steering') { await quick(page, 0, B); await mode(page).toBe('settings'); }
  }
  await pick(page, 'steeringList', 'Change keys');
  await mode(page).toBe('controls');
  complete(await tour(page, list), 'controls', 8, CLOSE);
  await quick(page, 0, B); await mode(page).toBe('steering');
  await quick(page, 0, B); await quick(page, 0, B); await mode(page).toBe('title');
  await pick(page, 'titleCorners', 'Dev');
  await mode(page).toBe('dev');
  complete(await tour(page, list), 'dev', 5, CLOSE);
  await quick(page, 0, B); await mode(page).toBe('title');
  await pick(page, 'titleList', 'Online');
  await mode(page).toBe('online');
  complete(await tour(page, list), 'online', 3, CLOSE);
  await pick(page, 'onlineList', 1);
  await mode(page).toBe('code');
  complete(await tour(page), 'code', 25, [...CLOSE, '#codeInput: confirm']);
  await quick(page, 0, B); await mode(page).toBe('online');
  await pick(page, 'onlineList', 0);
  await mode(page).toBe('connecting');
  await quick(page, 0, B); // nobody has to wait forever
  await mode(page).toBe('online');
});

test('test controllers: a held button does what stands on it, for every button of the screen', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s: string) => { (window as any).copied = s; } } }));
  await open(page);
  await way(page, ['titleList', 'Settings'], ['settingsList', 'Controls'], ['steeringList', 'Test controllers']);
  await mode(page).toBe('pads');
  const hold = async (label: string, done: () => Promise<void>) => {
    const b = buttonOf('xbox', label), set = (on: boolean) => page.evaluate(([n, v]) => { (window as any).pads[0].buttons[n as number].pressed = v; }, [b, on] as const);
    await set(true); await done(); await set(false); await frames(page, 3);
  };
  // Every button that a mouse can press says which one to hold
  const buttons = page.locator('#pads button');
  for (const b of await buttons.all()) await expect(b.locator('kbd')).not.toHaveCount(0);
  const cap = (what: string) => page.locator(`#pads [data-do=${what}] kbd`).evaluate((e) => e.getAttribute('aria-label') ?? e.textContent!);
  const labels = await page.locator('[data-do=labels]').textContent();
  await hold((await cap('copy'))!, async () => { await expect.poll(() => page.evaluate(() => (window as any).copied)).toContain('mapping: standard'); });
  await hold((await cap('teach'))!, async () => { await expect(page.locator('.lesson')).toBeVisible(); });
  await quick(page, 0, A); // the first lesson
  await hold('A', async () => { await expect(page.locator('.lesson')).toHaveCount(0); });
  await hold((await cap('labels'))!, async () => { await expect(page.locator('[data-do=labels]')).not.toHaveText(labels!); });
  await hold('X', async () => { await mode(page).toBe('steering'); });
});

test('game over, pause and shop: every element can be reached', async ({ page }) => {
  await open(page);
  await join(page);
  await play(page);
  await quick(page, 0, START);
  await mode(page).toBe('pause');
  complete(await tour(page, [DOWN]), 'pause', 5, CLOSE);
  await quick(page, 0, B); await mode(page).toBe('game');
  await openShop(page);
  // Three offers, the button that heals, two weapons, two abilities, the passive, two items, three pages and the switch of the statistics. Everything else has its button, the next test presses them.
  // The way ends on another page than the offers, only those have the buttons to buy and for details.
  const BUTTONS = ['.row: alt', '.row: extra'];
  await expect(page.locator('#shop .deal [data-pad=confirm], #shop .deal [data-pad=lock], #shop .deal [data-pad=details]')).toHaveCount(3);
  complete(await tour(page, [DOWN, RIGHT, LEFT, RB, UP]), 'shop', 16, BUTTONS);
  // The question before a weapon is replaced: both that could go, and an answer each has its button
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.startWave(); });
  await mode(page).toBe('game');
  await openShop(page);
  await quick(page, 0, A);
  await expect(page.locator('.swap')).toBeVisible();
  const chosen = page.locator('.swap [data-slot].on');
  await expect(page.locator('.foot [data-pad=back] kbd, .foot [data-pad=confirm] kbd')).toHaveCount(2);
  await quick(page, 0, LEFT); await expect(chosen).toHaveAttribute('data-slot', '0');
  await quick(page, 0, RIGHT); await expect(chosen).toHaveAttribute('data-slot', '1');
  await quick(page, 0, B);
  await expect(page.locator('.swap')).toHaveCount(0);
  // Which of two forms: none is chosen at first, a direction leads to either
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].weapons[0] = { id: 'pistol', tier: 1, xp: 1e4 }; });
  await quick(page, 0, RIGHT); await quick(page, 0, A);
  await expect(page.locator('.forms-two')).toBeVisible();
  await expect(chosen).toHaveCount(0);
  await expect(page.locator('.foot [data-pad=back] kbd, .foot [data-pad=confirm] kbd')).toHaveCount(1); // nothing to confirm yet
  for (const [way, n] of [[RIGHT, 1], [LEFT, 0]] as const) {
    await quick(page, 0, way);
    await expect(chosen).toHaveAttribute('data-slot', String(n));
    expect(new Set(await page.locator('.forms-two button').evaluateAll((all) => all.map((e) => getComputedStyle(e).borderColor))).size).toBe(2);
  }
  await expect(page.locator('.foot [data-pad=back] kbd, .foot [data-pad=confirm] kbd')).toHaveCount(2);
  await quick(page, 0, B); await quick(page, 0, LEFT);
  // The details, one after the other: all offers, everything of the gear, first aid, and the first offer again
  await quick(page, 0, R3);
  const through = async (n: number) => { const names: (string | null)[] = []; for (let i = 0; i < n; i++) { names.push(await page.locator('.thing b').first().textContent()); await quick(page, 0, DOWN); } return names; };
  const names = await through(12);
  expect([...names.slice(0, 3), names[10], names[11]]).toEqual(['Katana I', 'Body Armor', 'Energy Drink', 'First Aid Kit', 'Katana I']);
  expect(new Set(names).size).toBe(11);
  await quick(page, 0, B);
  await quick(page, 0, START); await mode(page).toBe('pause'); await quick(page, 0, START);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.startWave(); s.god = false; });
  await expect(async () => {
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.hurtPlayer(s.players[0], 9999, 0, 0); });
    expect((await state(page)).mode).toBe('over');
  }).toPass();
  await expect(page.locator('#overList .cur')).toBeVisible(); // the list comes one frame later
  complete(await tour(page, [DOWN]), 'over', 3);
  await page.waitForTimeout(1000);
  await pick(page, 'overList', 'Main menu');
  await mode(page).toBe('title');
});

test('after loading: both answers that are no controller have a button of their own', async ({ page }) => {
  await open(page, '/', 3);
  for (let i = 0; i < 3; i++) await press(page, i, A);
  await expect(page.locator('#slots .slot.on')).toHaveCount(3);
  await play(page);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('sort');
  const counts = () => expect(page.locator('#sortSkip')).toHaveAttribute('aria-disabled', 'false'), who = page.locator('#sortWho');
  await counts(); await press(page, 0, A);
  await expect(who).toHaveText('Player 2');
  await counts();
  complete(await tour(page), 'sort', 0, ['#sortAgain: back', '#sortSkip: extra']);
  await press(page, 2, Y);
  await expect(who).toHaveText('Player 3');
  await counts(); await press(page, 0, X);
  await expect(who).toHaveText('Player 1');
});

test('the goal: every entry is reached, and going on leads to the shop', async ({ page }) => {
  await open(page);
  await join(page);
  await play(page);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 20; s.openShop(); });
  await mode(page).toBe('over');
  await expect(page.locator('#overList .cur')).toBeVisible();
  complete(await tour(page, [DOWN]), 'goal', 4);
  await page.waitForTimeout(1000);
  await pick(page, 'overList', 'Keep going');
  await mode(page).toBe('shop');
});

test('touch controls: every setting and every button that can be arranged is reached, sizes change', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 }));
  await open(page);
  await way(page, ['titleList', 'Settings'], ['settingsList', 'Controls'], ['steeringList', 'Touch controls']);
  await mode(page).toBe('touch');
  complete(await tour(page, [DOWN]), 'touch', 7, CLOSE);
  await pick(page, 'touchList', 'Second fire button');
  await pick(page, 'touchList', 'Arrange buttons');
  await mode(page).toBe('arrange');
  complete(await tour(page), 'arrange', 11, CLOSE);
  await quick(page, 0, B);
  await pick(page, 'touchList', 'Arrange buttons');
  const chosen = page.locator('#arrange .bar b');
  await choose(page, 0, '#arrange [data-do=larger]');
  await expect(chosen).toHaveText('Primary weapon: 110 %');
  await choose(page, 0, '#arrange [data-do=reset]');
  await expect(chosen).toHaveText('Primary weapon: 100 %');
  await choose(page, 0, '#arrange [data-do=larger]');
  await quick(page, 0, RIGHT); await quick(page, 0, A); // from the bar to a button on the field
  await expect(chosen).not.toContainText('Primary weapon');
  await quick(page, 0, LEFT);
  await choose(page, 0, '#arrange [data-do=done]');
  await expect(page.locator('#touchList .cur')).toHaveText('Arrange buttons');
  await quick(page, 0, B);
  await expect(page.locator('#steeringList .cur')).toHaveText('Touch controls');
});

test('gallery: every part in both languages and every state, a controller changes the colour, scrolls and goes back', async ({ page }) => {
  await open(page);
  await way(page, ['titleCorners', 'Dev'], ['devList', 'Parts of the look']);
  await mode(page).toBe('parts');
  const parts = page.locator('#parts .entries > section'), on = page.locator('#parts > header .on'), list = page.locator('#parts .entries');
  expect(await parts.count()).toBeGreaterThan(15);
  for (const lang of ['en', 'de']) await expect(page.locator(`#parts .entries > section > [lang=${lang}]:not(:empty)`)).toHaveCount(await parts.count());
  await expect(on).toHaveText('P1');
  await quick(page, 0, RIGHT);
  await expect(on).toHaveText('P2');
  await quick(page, 0, LEFT); await quick(page, 0, LEFT);
  await expect(on).toHaveText('P6');
  await quick(page, 0, DOWN);
  await expect.poll(() => list.evaluate((e) => e.scrollTop)).toBeGreaterThan(100);
  await quick(page, 0, B);
  await mode(page).toBe('dev');
  await expect(page.locator('#devList .cur')).toHaveText('Parts of the look');
  // Behind the address as well
  await page.goto('/#parts'); await page.reload(); await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('parts');
});

/** The tabs of the sound lab in their order, how much there is to reach in each of them at least, and in how many tests: every press costs a lot on a page this long */
const SOUND_TABS: readonly (readonly [name: string, least: number, parts?: number])[] = [
  ['Music', 25], ['Fight', 18], ['Weapons', 60, 2], ['Abilities', 50, 2], ['Enemies', 20], ['Players', 25], ['Waves and arena', 25], ['Menus', 20],
];
async function openSounds(page: Page): Promise<void> {
  await open(page);
  await way(page, ['titleCorners', 'Dev'], ['devList', 'Sound lab']);
  await mode(page).toBe('soundlab');
  // Everything on the right side is there only once something has been picked
  await choose(page, 0, '#soundlab .entries [data-a=track]');
}
// Each tab by itself: there are more sounds with every package, and all of them in one test took 4 minutes
for (const [i, [name, least, parts = 1]] of SOUND_TABS.entries()) for (let part = 0; part < parts; part++) test(`sound lab, ${name}${parts > 1 ? ` (${part + 1} of ${parts})` : ''}: every button and slider can be reached`, async ({ page }) => {
  test.setTimeout(120_000);
  await openSounds(page);
  for (let n = 0; n < i; n++) await quick(page, 0, RB);
  await expect(page.locator('#soundlab nav .on')).toHaveText(name);
  complete(await tour(page, [DOWN, RIGHT, UP, LEFT], 0, 1200, part, parts), `sound lab ${name}`, least, ['#close: back']);
});

test('sound lab: every tab has a test, values change, a note is written and the thumbs have buttons', async ({ page }) => {
  await openSounds(page);
  const tab = page.locator('#soundlab nav .on');
  // A new tab needs an entry in SOUND_TABS
  await expect(page.locator('#soundlab nav button')).toHaveText(SOUND_TABS.map(([name]) => name));
  for (const [name] of SOUND_TABS) { await expect(tab).toHaveText(name); await quick(page, 0, RB); }
  await expect(tab).toHaveText('Music');
  await quick(page, 0, RB); await quick(page, 0, RB);
  await expect(tab).toHaveText('Weapons');
  await quick(page, 0, A);
  await quick(page, 0, Y);
  await expect(page.locator('#soundlab .tiles .on .mark svg')).toHaveCount(1);
  await expect(page.locator('#soundlab [data-a=down]')).toHaveClass(/on/);
  await quick(page, 0, RT);
  await expect(page.locator('#soundlab [data-a=up]')).toHaveClass(/on/);
  for (let i = 0; i < 12 && !(await page.locator('#soundlab aside .cur').count()); i++) await quick(page, 0, RIGHT);
  await choose(page, 0, '#soundlab input');
  await write(page, 0, '#soundlab .osk', 'Gut');
  await quick(page, 0, START);
  await expect(page.locator('#soundlab input')).toHaveValue('Gut');
  await mode(page).toBe('soundlab');
  expect(await page.evaluate(() => localStorage.getItem('rotbox.soundlab.judgements'))).toContain('Gut');
  // Left and right change what is selected, like the hint says
  const volume = page.locator('#soundlab [data-slide=music]');
  for (let i = 0; i < 20 && !(await volume.evaluate((e) => e.classList.contains('cur'))); i++) await quick(page, 0, DOWN);
  await expect.poll(async () => (await hintsOf(page))[0]!.what).toBe('Change');
  await quick(page, 0, LEFT);
  await expect(volume).toContainText('50 %');
  await quick(page, 0, B);
  await mode(page).toBe('dev');
  await expect(page.locator('#devList .cur')).toHaveText('Sound lab');
});

test('catalogue: sections, scrolling with the right stick, explanations and back', async ({ page }) => {
  await open(page);
  await way(page, ['titleCorners', 'Dev'], ['devList', 'Catalog']);
  await mode(page).toBe('catalogue');
  complete(await tour(page, [RB]), 'catalogue', 5, ['#close: back']);
  const cur = page.locator('#catalogue nav .cur');
  await expect(cur).toHaveText('Enemies');
  await quick(page, 0, LB); await expect(cur).toHaveText('Items');
  for (let i = 0; i < 3; i++) await quick(page, 0, LB);
  await expect(cur).toHaveText('Characters');
  const top = () => page.locator('#catalogue .entries').evaluate((e) => e.scrollTop);
  await page.waitForTimeout(500);
  const before = await top();
  await page.evaluate(() => { (window as any).pads[0].axes[3] = 1; }); await frames(page, 12);
  await page.evaluate(() => { (window as any).pads[0].axes[3] = 0; }); await frames(page);
  expect(await top()).toBeGreaterThan(before + 60);
  await quick(page, 0, R3);
  await expect(page.locator('.info:not(#info)')).toBeVisible();
  await quick(page, 0, B);
  await expect(page.locator('.info:not(#info)')).toHaveCount(0);
  await mode(page).toBe('catalogue');
  await quick(page, 0, B);
  await mode(page).toBe('dev');
});

test('lab: every button of both panels can be reached, tabs change, a note is written', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await way(page, ['titleCorners', 'Dev'], ['devList', 'Lab']);
  await mode(page).toBe('game');
  await quick(page, 0, BACK);
  await expect(page.locator('#showcase .cur')).toBeVisible();
  await shot(page, 'lab-focus');
  const x = (await state(page)).players[0].x;
  const tab = page.locator('#showcase header .on');
  await expect(tab).toHaveText('Characters');
  await quick(page, 0, RB); await expect(tab).toHaveText('Weapons');
  await quick(page, 0, LB); await expect(tab).toHaveText('Characters');
  const note = '#showcase .card.sel input';
  await choose(page, 0, note);
  await expect(page.locator('#showcase .osk')).toBeVisible();
  await write(page, 0, '#showcase .osk', 'Gut');
  await quick(page, 0, Y);
  await quick(page, 0, START);
  await expect(page.locator(note)).toHaveValue('Gut ');
  expect(await page.evaluate(() => localStorage.getItem('rotbox.lab.judgements'))).toContain('Gut');
  complete(await tour(page, [DOWN, RIGHT, UP, LEFT], 0, 3500), 'lab', 90);
  expect((await state(page)).players[0].x).toBe(x); // the character has not moved
  // A click does what it does with the mouse, and B gives the character back
  await choose(page, 0, '#lab [data-a="character"][data-v="ninja"]');
  await expect.poll(async () => (await state(page)).players[0].char).toBe('ninja');
  await quick(page, 0, B);
  await expect(page.locator('#lab .cur, #showcase .cur')).toHaveCount(0);
  expect((await state(page)).players[0].abilityCd).toEqual([0, 0]);
  await quick(page, 0, RIGHT); await page.evaluate(() => { (window as any).pads[0].axes[0] = 1; });
  await expect.poll(async () => (await state(page)).players[0].x).not.toBe(x);
});

/**
 * How the info box lies to what it explains. Both are measured at the same moment: one call after the other
 * would sometimes see the time before a change and the time after it.
 */
const beside = (page: Page) => page.evaluate(() => {
  const [b, a] = ['.info:not(#info)', '.look'].map((s) => { const e = document.querySelector(s); return e?.checkVisibility() ? e.getBoundingClientRect() : null; });
  if (!b || !a) return `${b ? 'what it explains' : 'the box'} is gone`;
  return b.left >= a.right - 1 || b.right <= a.left + 1 || b.top >= a.bottom - 1 || b.bottom <= a.top + 1 ? 'beside' : 'on top of it';
});

test('the info box stays when the stats in the shop change below it', async ({ page }) => {
  await open(page);
  await join(page);
  await play(page);
  await openShop(page);
  await quick(page, 0, RB); await quick(page, 0, R3);
  await expect.poll(() => beside(page)).toBe('beside');
  // A message comes after the frame has been drawn, so this sees what a player sees
  const seen = await page.evaluate(async () => {
    const p = (window as any).__ROTBOX__.sim.players[0], place = document.querySelector('.col .page')!, { port1, port2 } = new MessageChannel();
    let changed = 0, gone = 0, before = place.textContent;
    for (let n = 1; n <= 60; n++) {
      p.stats.damage = n * 10;
      await new Promise((done) => { port1.onmessage = done; requestAnimationFrame(() => port2.postMessage(0)); });
      if (!document.querySelector('.look')?.checkVisibility() || !document.querySelector('.info:not(#info)')?.checkVisibility()) gone++;
      if (place.textContent !== before) changed++;
      before = place.textContent;
    }
    return { changed: changed > 30, gone };
  });
  expect(seen).toEqual({ changed: true, gone: 0 });
});

test('everything the info box explains can be asked about: players, shop, pause and lab', async ({ page }) => {
  test.setTimeout(240_000);
  const box = page.locator('.info:not(#info)');
  /** held: where the button turns to the details as well */
  const look = async (where: string, least: number, held = false) => {
    if (held) await page.evaluate((b) => { (window as any).pads[0].buttons[b].pressed = true; }, R3); else await quick(page, 0, R3);
    await expect(box).toBeVisible();
    if (held) { await page.evaluate((b) => { (window as any).pads[0].buttons[b].pressed = false; }, R3); await frames(page); }
    complete(await lookAround(page, where), `explanations in ${where}`, least);
    // Next to what it explains, not on top of it
    expect(await beside(page), where).toBe('beside');
    await quick(page, 0, R3);
    await expect(box).toHaveCount(0);
  };
  await open(page);
  await join(page);
  await look('#slots', 6, true);
  await play(page);
  await openShop(page);
  await quick(page, 0, RB); await look('.col', 25);
  await quick(page, 0, RB); await look('.col', 1);
  await quick(page, 0, START); await mode(page).toBe('pause');
  await look('#players', 5);
  await quick(page, 0, UP); await quick(page, 0, B); await mode(page).toBe('shop');
  await open(page, '/?seed=5');
  await way(page, ['titleCorners', 'Dev'], ['devList', 'Lab']);
  await mode(page).toBe('game');
  await quick(page, 0, BACK);
  await look('#lab, #showcase', 40);
});

const nameOf = (page: Page, pad: number) => page.evaluate((i) => localStorage.getItem(`rotbox.name.pad${i}`), pad);
/** Holds a button for as long as it takes to mean something else than a tap, counted by the game */
const held = async (page: Page, pad: number, b: number): Promise<void> => {
  const set = (on: boolean) => page.evaluate(([p, n, v]) => { (window as any).pads[p as number].buttons[n as number].pressed = v; }, [pad, b, on] as const);
  await set(true); await frames(page, 5); await page.waitForTimeout(700); await frames(page, 5); await set(false); await frames(page, 3);
};
const osk = (pad: number) => `.slot:has([data-device="pad${pad}"]) .osk`;

test('a name is written, corrected, kept and taken back, the card shows its keys', async ({ page }) => {
  await open(page);
  await join(page);
  await expect(page.locator('#slots .naming kbd')).toHaveText('Y');
  await quick(page, 0, Y);
  await expect(page.locator(osk(0))).toBeVisible();
  await expect(page.locator('#slots .name')).toBeFocused(); // a real keyboard could help
  await shot(page, 'osk-one');
  await write(page, 0, osk(0), 'Jö');
  await quick(page, 0, X); // delete
  await write(page, 0, osk(0), 'ürß');
  await quick(page, 0, Y);
  await quick(page, 0, RB);
  await write(page, 0, osk(0), '7');
  await expect(page.locator('#slots .name')).toHaveValue('Jürß 7');
  await quick(page, 0, START);
  await expect(page.locator(osk(0))).toHaveCount(0);
  expect(await nameOf(page, 0)).toBe('Jürß 7');
  await expect(page.locator('#slots .name')).toHaveValue('Jürß 7');
  await expect(page.locator('#slots .name')).not.toBeFocused();
  // Never longer than what can be typed, and the cross brings the old one back
  await quick(page, 0, Y);
  await choose(page, 0, `${osk(0)} [data-c="a"]`);
  for (let i = 0; i < 12; i++) await quick(page, 0, A);
  await expect(page.locator('#slots .name')).toHaveValue('Jürß 7aaaaaa');
  await choose(page, 0, `${osk(0)} [data-act="cancel"]`);
  await expect(page.locator('#slots .name')).toHaveValue('Jürß 7');
  expect(await nameOf(page, 0)).toBe('Jürß 7');
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  // Back takes away one letter after the other, and only then it goes back
  await quick(page, 0, Y);
  await expect(page.locator(`${osk(0)} .acts kbd`).filter({ hasText: 'X' })).toHaveCount(1);
  for (let i = 0; i < 6; i++) { await expect(page.locator(`${osk(0)} [data-act="erase"] kbd`)).toHaveText('X'); await quick(page, 0, X); }
  await expect(page.locator('#slots .name')).toHaveValue('');
  await expect(page.locator(`${osk(0)} [data-act="cancel"] kbd`)).toHaveText('X');
  await quick(page, 0, X);
  await expect(page.locator(osk(0))).toHaveCount(0);
  expect(await nameOf(page, 0)).toBe('Jürß 7');
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  // The arrows of the card are left and right, and every key of the keyboard can be reached
  const who = page.locator('#slots strong'), first = await who.textContent();
  await quick(page, 0, RIGHT); await expect(who).not.toHaveText(first!);
  await quick(page, 0, LEFT); await expect(who).toHaveText(first!);
  await quick(page, 0, Y);
  const all = await tour(page, [DOWN, RIGHT, UP, LEFT]);
  expect(all.missing.filter((n) => !/"i"|"add"/.test(n))).toEqual([]);
  expect(all.ugly).toEqual([]);
});

test('real keys work in the field at the same time', async ({ page }) => {
  await open(page);
  await join(page);
  await quick(page, 0, Y);
  await write(page, 0, osk(0), 'A');
  await page.locator('#slots .name').pressSequentially('nna');
  await write(page, 0, osk(0), 'b');
  await page.keyboard.press('Enter');
  await expect(page.locator(osk(0))).toHaveCount(0);
  expect(await nameOf(page, 0)).toBe('Annab');
});

test('four type at once, on Xbox and PlayStation controllers, and nobody disturbs the others', async ({ page }) => {
  await open(page, '/?seed=5', 4, ['xbox', 'playstation', 'xbox', 'playstation']);
  await join(page, 4);
  await expect(page.locator('#slots .naming kbd').nth(0)).toHaveText('Y');
  await expect(page.locator('#slots .naming kbd').nth(1)).toHaveAttribute('aria-label', 'Triangle');
  for (const pad of [0, 1, 2, 3]) await quick(page, pad, Y);
  await expect(page.locator('.osk:not(#codeKeys)')).toHaveCount(4);
  await expect(page.locator(`${osk(1)} [data-act="cancel"] kbd`)).toHaveAttribute('aria-label', 'Square');
  await shot(page, 'osk-four');
  const names = ['Anna', 'Ben', 'Cleo', 'Dag'];
  await Promise.all(names.map((n, pad) => write(page, pad, osk(pad), n)));
  // Somebody in between leaves while the others go on
  await quick(page, 0, START); await quick(page, 0, X); await quick(page, 0, Y);
  await expect(page.locator('#slots .slot.on')).toHaveCount(3);
  await write(page, 1, osk(1), 'x');
  for (const pad of [1, 2, 3]) await quick(page, pad, START);
  for (const [pad, name] of ['Anna', 'Benx', 'Cleo', 'Dag'].entries()) expect(await nameOf(page, pad)).toBe(name);
  await expect(page.locator('#slots .name').nth(0)).toHaveValue('Benx');
});

test('the keyboard on the screen fits into every window', async ({ page }) => {
  await open(page, '/?seed=5', 4);
  await join(page, 4);
  for (const pad of [0, 1, 2, 3]) await quick(page, pad, Y);
  for (const [width, height] of [[1920, 1080], [1366, 768], [1024, 640], [800, 600], [640, 360], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await frames(page, 6);
    const bad = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.osk:not(#codeKeys) button')].flatMap((b) => {
      const r = b.getBoundingClientRect(), box = b.closest('.slots')!.getBoundingClientRect(), card = b.closest('.slot')!.getBoundingClientRect();
      const inside = r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.left >= card.left && r.right <= card.right + 0.5 && r.bottom <= innerHeight;
      return inside && r.width > 12 ? [] : [`${b.textContent} ${Math.round(r.left)} ${Math.round(r.top)} ${Math.round(r.width)}`];
    }));
    expect.soft(bad, `${width} x ${height}`).toEqual([]);
  }
});

test('online with controllers only: the code from the keys on the screen, the lobby, a name for the others', async ({ browser }) => {
  test.setTimeout(120_000);
  const [host, guest] = await Promise.all([0, 1].map(async () => (await browser.newContext()).newPage())) as [Page, Page];
  await open(host);
  await way(host, ['titleList', 'Online'], ['onlineList', 0]);
  await mode(host).toBe('lobby');
  await frames(host);
  complete(await tour(host, [DOWN]), 'lobby', 5, CARD);
  const { code } = await state(host);

  await open(guest);
  await way(guest, ['titleList', 'Online'], ['onlineList', 1]);
  await mode(guest).toBe('code');
  await write(guest, 0, '#codeKeys', `${code[0]}${code[0]}`);
  await quick(guest, 0, X); // back takes away the last letter first
  await write(guest, 0, '#codeKeys', code.slice(1));
  await quick(guest, 0, A); // joining is selected after the last letter
  await mode(guest).toBe('lobby');
  await quick(guest, 0, Y);
  await write(guest, 0, osk(0), 'Zoe');
  await quick(guest, 0, START);
  await expect(host.locator('#lobbySeats .slot').nth(1).locator('b').first()).toHaveText('Zoe');
  // Going back asks, and staying is selected
  await quick(guest, 0, X);
  await mode(guest).toBe('ask');
  await expect(guest.locator('#askList .cur')).toHaveText('Stay');
  await quick(guest, 0, A);
  await mode(guest).toBe('lobby');

  // In a pause the others see a button that a controller can press as well
  await pick(host, 'lobbyList', 0);
  await mode(guest).toBe('game');
  await quick(host, 0, START);
  await mode(host).toBe('pause');
  await pick(host, 'pauseList', 'Settings');
  await mode(host).toBe('settings');
  complete(await tour(host, [DOWN]), 'settings online', 7, CLOSE);
  await quick(host, 0, B);
  await mode(host).toBe('pause');
  await expect(guest.locator('#hold button')).toHaveAttribute('data-pad', 'confirm', { timeout: 20_000 });
  await quick(guest, 0, A);
  await expect(guest.locator('#hold b')).toBeVisible();
  await Promise.all([host, guest].map((p) => p.context().close()));
});

for (const kind of Object.keys(KINDS) as Kind[])
  test(`a game begins for everybody only when a button is held, and the button says so (${kind})`, async ({ page }) => {
    await open(page, '/?seed=5', 2, [kind, kind]);
    const go = page.locator('#setupList [data-i="0"]'), bar = () => go.locator('u').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    // The press that took the seat goes on, and nothing begins
    await join0(page, A);
    await page.evaluate((b) => { (window as any).pads[0].buttons[b].pressed = true; }, A);
    await expect(page.locator('#titleList')).toBeHidden();
    await page.evaluate((b) => { (window as any).pads[0].buttons[b].pressed = false; }, A);
    await frames(page);
    // Its key with the word, and the line below does not say it again
    await expect(go.locator('.holds')).toContainText('hold');
    expect(buttonOf(kind, await go.locator('kbd').evaluate((e) => e.getAttribute('aria-label') ?? e.textContent!))).toBe(A);
    expect((await hintsOf(page)).map((h) => h.what)).not.toContain('Select');
    await expect(page.locator('#slots .slot.on .hints').first()).toBeHidden();
    // Quick presses, one after the other, by two people and with both buttons
    for (const button of [A, A, START, START, A, A]) { await quick(page, 0, button); await quick(page, 1, button); }
    await mode(page).toBe('setup');
    await expect.poll(bar).toBe(0);
    // It fills while it is held, and letting go empties it
    const filled = await page.evaluate(async (b) => {
      const u = document.querySelector<HTMLElement>('#setupList [data-i="0"] u')!, button = (window as any).pads[1].buttons[b], from = performance.now();
      const at = () => Number(/[\d.]+/.exec(u.style.transform)?.[0] ?? 0);
      let most = 0;
      button.pressed = true;
      while (most < 0.3 && performance.now() - from < 10_000) { await new Promise(requestAnimationFrame); most = Math.max(most, at()); }
      button.pressed = false;
      return most;
    }, A);
    expect(filled).toBeGreaterThanOrEqual(0.3);
    await expect.poll(bar).toBe(0);
    await mode(page).toBe('setup');
    // Anybody may begin
    await begin(page, 1, A);
    await mode(page).toBe('game');
  });

test('a click that comes too early begins nothing, a later one is enough', async ({ page }) => {
  await open(page);
  await ownClock(page);
  // Inside of the page, and the clock stands: on a busy machine the moment would be over before the next command arrives
  const hasty = await page.evaluate(async () => {
    const r = (window as any).__ROTBOX__, frame = () => new Promise(requestAnimationFrame), go = () => document.querySelector<HTMLElement>('#setupList [data-i="0"]');
    document.querySelector<HTMLElement>('#titleList [data-i="0"]')!.click();
    while (r.mode !== 'setup' || !go()) await frame();
    (window as any).clock.stop();
    go()!.click();
    await frame();
    return r.mode as string;
  });
  expect(hasty).toBe('setup');
  await startClock(page);
  await page.locator('#setupList [data-i="0"]').click();
  await mode(page).toBe('game');
});

/** Presses every button that a hint shows, from every selected entry, and looks whether something happens */
const SCREENS: Record<string, { path: [list: string, what: string][]; list: string }> = {
  title: { path: [], list: 'title' }, // with the corners
  setup: { path: [['titleList', 'Play']], list: 'setupList' },
  online: { path: [['titleList', 'Online']], list: 'onlineList' },
  dev: { path: [['titleCorners', 'Dev']], list: 'devList' },
  settings: { path: [['titleList', 'Settings']], list: 'settingsList' },
  steering: { path: [['titleList', 'Settings'], ['settingsList', 'Controls']], list: 'steeringList' },
  graphics: { path: [['titleList', 'Settings'], ['settingsList', 'Graphics']], list: 'graphicsList' },
  sound: { path: [['titleList', 'Settings'], ['settingsList', 'Sound']], list: 'soundList' },
  controls: { path: [['titleList', 'Settings'], ['settingsList', 'Controls'], ['steeringList', 'Change keys']], list: 'controlsList' },
};
/**
 * With an Xbox controller every hint at every entry. The other controllers show other names and have confirm and back
 * swapped, nothing else depends on them: every name has to exist there, and every kind of hint is pressed once per screen.
 */
for (const kind of Object.keys(KINDS) as Kind[]) for (const [screen, { path, list }] of Object.entries(SCREENS))
  test(`every hint does what it says, whatever is selected: ${screen} (${kind})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.routeWebSocket('**/ws', () => {});
    const number = (label: string) => buttonOf(kind, label), [confirm, back] = [A, X];
    await open(page, '/?seed=5', 1, [kind]);
    const there = async (i: number) => {
      // What was pressed before may have turned to the arena, which has fewer entries
      await page.evaluate(() => localStorage.removeItem('rotbox.setup'));
      await page.goto('/?seed=5&lang=en');
      await expect(page.locator('body')).toHaveClass(/loaded/);
      for (const [from, to] of path) await choose(page, 0, entry(from, await find(page, from, to)), confirm);
      await mode(page).toBe(screen);
      for (let n = 0; n < i; n++) await quick(page, 0, DOWN);
      await expect(page.locator(entry(list, i))).toHaveClass(/cur/);
    };
    /** Whether everything is as it was before a press: the screen, the selection, the hints, and no message that could go away meanwhile */
    const still = async (i: number, hints: string | null) => (await state(page)).mode === screen && (await page.locator(`${entry(list, i)}.cur`).count()) === 1
      && !(await page.locator('#toasts').textContent()) && (!hints || JSON.stringify(await hintsOf(page)) === hints);
    /** Loading the page again is slow, so only where taking back the last press does not lead there */
    const again = async (i: number, hints: string, last: number) => {
      if (await still(i, hints)) return;
      // What opened something else is closed, what turned something turns it back, and the selection returns
      const opened = (await state(page)).mode !== screen || (await page.locator('.osk:not(#codeKeys), .info:not(#info)').count()) > 0;
      await quick(page, 0, opened ? back : last);
      for (let n = 0; n < count && (await state(page)).mode === screen && !(await page.locator(`${entry(list, i)}.cur`).count()); n++) await quick(page, 0, DOWN);
      if (!(await still(i, hints))) await there(i);
    };
    await there(0);
    const count = await page.locator(`#${list} button`).count(), pressed = new Set<string>();
    // The rows of keys are all the same kind
    const rows = screen === 'controls' ? [0, 1, count - 2, count - 1] : [...Array(count).keys()];
    for (const i of rows) {
      if (i && (await still(i - 1, null))) await quick(page, 0, DOWN);
      if (!(await still(i, null))) await there(i);
      const all = await hintsOf(page), hints = JSON.stringify(all);
      let last = back;
      for (const h of all) for (const label of h.labels) {
        const button = number(label);
        // Resetting keys that nobody has changed shows nothing
        if (screen === 'controls' && i === count - 2 && h.what === 'Select') continue;
        if (kind !== 'xbox' && pressed.has(`${label} ${h.what}`)) continue;
        pressed.add(`${label} ${h.what}`);
        await again(i, hints, last);
        last = button;
        const before = await lookOf(page);
        if (h.what === 'Hold: info') await held(page, 0, button); else await quick(page, 0, button);
        await frames(page, 3);
        expect.soft(await lookOf(page), `${screen}, entry ${i}: ${label} "${h.what}" does nothing`).not.toBe(before);
      }
    }
    // A plain list only has one hint to select and one to go back or to change
    expect(pressed.size, 'different hints that were pressed').toBeGreaterThanOrEqual(2);
  });

for (const kind of Object.keys(KINDS) as Kind[])
  test(`arena: mode, rounds, a refused start and a bot, as the hints say (${kind})`, async ({ page }) => {
    test.setTimeout(240_000);
    const number = (label: string) => buttonOf(kind, label), confirm = A, list = page.locator('#setupList');
    const press = async (what: string) => {
      const hint = (await hintsOf(page)).find((h) => h.what === what);
      expect(hint, `a hint for "${what}"`).toBeDefined();
      await quick(page, 0, number(hint!.labels.at(-1)!));
      await frames(page, 2);
    };
    const to = async (text: string) => { for (let n = 0; n < 20 && !(await list.locator('.cur', { hasText: text }).count()); n++) await quick(page, 0, DOWN); await expect(list.locator('.cur')).toContainText(text); };
    await open(page, '/?seed=5', 1, [kind]);
    await join0(page, confirm);
    await to('Arena');
    await press('Change');
    await expect(list.locator('.modes:not(.three) .on')).toHaveText('Arena');
    await to('Rounds');
    const rounds = await list.locator('.cur').textContent();
    // Left and right stay with the own character
    const own = page.locator('#slots .slot').first().locator('strong'), who = await own.textContent();
    await press('Character');
    await expect(own).not.toHaveText(who!);
    await expect(list.locator('.cur')).toHaveText(rounds!);
    await press('Change');
    await expect(list.locator('.cur')).not.toHaveText(rounds!);
    complete(await tour(page, [DOWN]), 'setup for the arena', 5, SEATS);
    // Alone it does not start, neither from the menu nor with the start button
    await to('Go');
    await begin(page, 0, confirm);
    await mode(page).toBe('setup');
    await expect(page.locator('#setupNote')).toHaveClass(/urgent/);
    await expect(page.locator('#setupNote')).toContainText('at least two');
    // The cursor is at the button that helps, start leads back from there and is refused as well
    await expect(page.locator('#slots .add.cur')).toHaveCount(1);
    await quick(page, 0, START); await expect(list.locator('.cur')).toContainText('Go');
    await begin(page); await expect(page.locator('#slots .add.cur')).toHaveCount(1);
    await mode(page).toBe('setup');
    await press('Add a bot');
    await expect(page.locator('#setupNote')).not.toHaveClass(/urgent/);
    await press('Back to you');
    await begin(page, 0, confirm);
    await mode(page).toBe('game');
    await expect(page.locator('#hold')).toContainText('Round 1 of');
    // The menu holds the countdown
    await quick(page, 0, START);
    await mode(page).toBe('pause');
    await page.waitForTimeout(3500);
    expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.arena.t)).toBe(0);
    await press('Resume');
    await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.sim.arena.t), { timeout: 20_000 }).toBeGreaterThan(0);
  });

for (const kind of Object.keys(KINDS) as Kind[])
  test(`at the bots every hint does what it says, and back never removes anybody (${kind})`, async ({ page }) => {
    const number = (label: string) => buttonOf(kind, label), confirm = A, back = X;
    const bots = page.locator('#slots .slot.bot'), people = page.locator('#slots .slot.on:not(.bot)'), card = page.locator('#slots .slot.bot.cur');
    const press = async (what: string) => {
      const hint = (await hintsOf(page)).find((h) => h.what === what);
      expect(hint, `a hint for "${what}"`).toBeDefined();
      await quick(page, 0, number(hint!.labels.at(-1)!));
      await frames(page, 2);
    };
    await open(page, '/?seed=5', 2, [kind, kind]);
    await join0(page, confirm);
    await press('Bots');
    await press('Add a bot');
    await expect(card).toHaveCount(1);
    // The card and the line below name the same buttons
    const caps = await card.locator('small kbd').evaluateAll((all) => all.map((k) => k.getAttribute('aria-label') ?? k.textContent!));
    const below = (await hintsOf(page)).filter((h) => ['Character', 'Skill', 'Remove bot'].includes(h.what)).flatMap((h) => h.labels);
    expect(caps).toEqual(below);
    const who = card.locator('strong'), before = await who.textContent();
    await press('Character'); await expect(who).not.toHaveText(before!);
    await press('Skill'); await expect(card.locator('.skills .on')).toHaveText('hard');
    // Here the button for the own name removes the bot, so there is no hint for it
    expect((await hintsOf(page)).map((h) => h.what)).not.toContain('Your name');
    await press('Back to you');
    await press('Your name');
    await expect(page.locator(osk(0))).toBeVisible();
    await quick(page, 0, back);
    await expect(page.locator(osk(0))).toHaveCount(0);
    await quick(page, 0, UP); await quick(page, 0, UP);
    await expect(card).toHaveCount(1);
    // Explains what the bot has
    await held(page, 0, number((await hintsOf(page)).find((h) => h.what === 'Hold: info')!.labels[0]!));
    await expect(card.locator('.look')).toHaveCount(1);
    await quick(page, 0, back);
    await expect(card).toHaveCount(1);
    // Back, also twice in a row: to the menu, everybody stays
    await quick(page, 0, back); await quick(page, 0, back);
    await expect(page.locator('#setupList .cur')).toContainText('Go');
    await expect(bots).toHaveCount(1); await expect(people).toHaveCount(1);

    // Somebody else has their own card and nothing else, whatever they press
    await quick(page, 1, confirm);
    await expect(people).toHaveCount(2);
    await quick(page, 0, UP); await quick(page, 0, UP);
    await expect(card).toHaveCount(1);
    await quick(page, 1, DOWN);
    await expect(card).toHaveCount(1);
    await quick(page, 0, back);
    await expect(people).toHaveCount(2); await expect(bots).toHaveCount(1);
    await expect(page.locator('#setupList .cur')).toHaveCount(1);
    // From there left and right are for the own card again, and up and down lead to the bots
    const own = page.locator('#slots .slot').first().locator('strong'), mine = await own.textContent();
    await expect.poll(async () => (await hintsOf(page)).map((h) => h.what)).toContain('Bots');
    await press('Character'); await expect(own).not.toHaveText(mine!);

    await quick(page, 0, UP); await quick(page, 0, UP);
    await expect(card).toHaveCount(1);
    await press('Remove bot');
    await expect(bots).toHaveCount(0); await expect(people).toHaveCount(2);
    await press('Back to you');
    await expect.poll(async () => (await hintsOf(page)).map((h) => h.what), { timeout: 15_000 }).toContain('leave');
    await press('leave');
    await expect(people).toHaveCount(2);
    await press('Stay');
    await expect(page.locator('.leaving')).toHaveCount(0);
    await press('leave'); await press('Give up the seat');
    await expect(people).toHaveCount(1);
  });

for (const people of [1, 6]) for (const [width, height] of people > 1 ? [[1280, 720], [1920, 1080]] as const : [[1280, 720], [700, 420]] as const)
  test(`shop: down goes once round through everything, and up the same way back (${people} at ${width} x ${height})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await open(page, '/?seed=5', people);
    await join(page, people);
    await play(page);
    await openShop(page);
    // Everybody the same way, the last one is looked at
    const pad = people - 1, col = page.locator('.col').nth(pad);
    const all = await col.evaluate((c) => [...c.querySelectorAll<HTMLElement>('[data-heal], .page [data-row], .arsenal [data-gear]')].filter((e) => e.checkVisibility()).length);
    expect(all).toBeGreaterThan(7);
    /** What is selected, and what of it and its neighbours cannot be seen */
    const here = () => col.evaluate((c) => {
      const lines = [...c.querySelectorAll<HTMLElement>('[data-heal], .page [data-row], .arsenal [data-gear]')].filter((e) => e.checkVisibility()), at = lines.findIndex((e) => e.classList.contains('cur'));
      const seen = (e: HTMLElement) => { const r = e.getBoundingClientRect(), box = (e.closest('.page, .stash, .arsenal') ?? c).getBoundingClientRect(); return r.top >= box.top - 2 && r.bottom <= box.bottom + 2 && r.left >= box.left - 2 && r.right <= box.right + 2; };
      return { at, hidden: [at - 1, at, at + 1].filter((i) => lines[i] && !seen(lines[i]!)) };
    });
    // Where the page is lower than three lines, the neighbours cannot all be seen
    const roomy = await col.evaluate((c) => c.querySelector('.page')!.clientHeight >= 3 * c.querySelector<HTMLElement>('.offer')!.offsetHeight + 40), walked: number[] = [], back: number[] = [];
    const first = (await here()).at;
    for (const [button, way] of [[DOWN, walked], [UP, back]] as const) for (let i = 0; i < all; i++) {
      await quick(page, pad, button);
      const { at, hidden } = await here();
      way.push(at);
      expect.soft(hidden.filter((n) => roomy || n === at), `at ${at}`).toEqual([]);
    }
    const round = Array.from({ length: all }, (_, i) => (first + 1 + i) % all);
    expect(walked).toEqual(round);
    expect(back).toEqual([...round.slice(0, -1).reverse(), first]);
    // The short cut to the gear leads back to where one was
    await quick(page, pad, DOWN);
    const was = (await here()).at;
    await quick(page, pad, RIGHT);
    expect((await here()).at).toBeGreaterThan(was);
    await quick(page, pad, LEFT);
    expect((await here()).at).toBe(was);
  });

for (const kind of Object.keys(KINDS) as Kind[])
  test(`shop: the button for reroll works on every page and from every line, or says why not (${kind})`, async ({ page }) => {
    test.setTimeout(120_000);
    const number = (label: string) => buttonOf(kind, label), confirm = A, back = X;
    await open(page, '/?seed=5', 1, [kind]);
    await quick(page, 0, confirm);
    await play(page);
    await openShop(page);
    const reroll = page.locator('.foot .btn').first(), me = () => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { rerolls: p.rerolls as number, money: p.money as number }; });
    const label = (at: string) => page.locator(at).evaluate((e) => e.getAttribute('aria-label') ?? e.textContent!);
    const button = number(await label('.foot .btn:first-child kbd'));
    const next = number(await label('.col nav kbd:last-child'));
    for (const turn of [0, 1, 2]) for (const [row, way] of (turn ? [[], [DOWN]] : [[UP], [], [DOWN], [number(await label('.deal [data-details] kbd'))]]).entries()) {
      await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.phase = 'wave'; });
      await mode(page).toBe('game');
      await page.evaluate(() => { (window as any).__ROTBOX__.sim.wave++; });
      await openShop(page);
      for (let i = 0; i < turn; i++) await quick(page, 0, next);
      for (const b of way) await quick(page, 0, b);
      // Also with something of the gear selected
      if (!turn && row === 2) await quick(page, 0, RIGHT);
      const before = (await me()).rerolls;
      await settle(page);
      await quick(page, 0, button);
      expect.soft((await me()).rerolls, `page ${turn}, line ${row}`).toBe(before + 1);
      await expect(page.locator('.col nav .on')).toHaveText('Offers');
      await expect(page.locator('.col.detail')).toHaveCount(0);
    }
    // Too poor: nothing is bought, and it says why. The hint for buying is gone.
    await openShop(page, 2);
    await settle(page);
    await quick(page, 0, DOWN);
    await expect(page.locator('.deal')).toContainText('coins missing');
    await expect(page.locator('.deal [data-buy]')).toHaveCount(0);
    await quick(page, 0, button);
    await expect(reroll).toContainText('Not enough coins');
    await expect(reroll).toContainText('Reroll');
    await quick(page, 0, confirm);
    await expect(page.locator('.row.cur strong')).toHaveText('Not enough coins');
    expect((await me()).money).toBe(2);
    // The hint for buying buys
    await openShop(page);
    await quick(page, 0, DOWN);
    await quick(page, 0, number(await label('.deal [data-buy] kbd')));
    expect((await me()).money).toBeLessThan(500);
    // Whoever is ready cannot reroll, so there is no hint either. Here two play, otherwise the wave would start.
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.startIfReady = () => {}; });
    const go = number(await label('.foot .go kbd'));
    await page.evaluate((b) => { (window as any).pads[0].buttons[b].pressed = true; }, go);
    await expect(page.locator('.col.ready')).toHaveCount(1);
    await page.evaluate((b) => { (window as any).pads[0].buttons[b].pressed = false; }, go);
    await frames(page);
    await expect(page.locator('.foot .btn:first-child kbd')).toHaveCount(0);
    await expect(page.locator('.foot .go kbd')).toHaveCount(1); // takes it back
    await expect(page.locator('.deal [data-buy]')).toHaveCount(0);
    const details = number(await label('.deal [data-details] kbd'));
    await quick(page, 0, details);
    await expect(page.locator('.col.detail')).toHaveCount(1);
    await quick(page, 0, back);
    await expect(page.locator('.col.detail')).toHaveCount(0);
    await expect(page.locator('.col.ready')).toHaveCount(1);
    for (const h of await hintsOf(page)) for (const l of h.labels.filter((x) => number(x) >= 0 && h.what !== 'Menu')) {
      const before = await lookOf(page);
      await quick(page, 0, number(l));
      expect.soft(await lookOf(page), `ready: ${l} "${h.what}"`).not.toBe(before);
      if (h.what === 'Info') await quick(page, 0, number(l));
    }
  });

for (const kind of Object.keys(KINDS) as Kind[])
  test(`shop: one button locks and unlocks, and first aid is bought like an offer (${kind})`, async ({ page }) => {
    const confirm = A, label = (at: string) => page.locator(at).evaluate((e) => e.getAttribute('aria-label') ?? e.textContent!);
    await open(page, '/?seed=5', 1, [kind]);
    await quick(page, 0, confirm);
    await play(page);
    await openShop(page);
    const me = () => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { locked: p.offers.map((o: any) => !!o.locked), first: p.offers[0].id, hp: p.hp, money: p.money }; });
    expect(await label('.deal [data-lock] kbd')).toBe({ xbox: 'LT', playstation: 'L2', nintendo: 'ZL' }[kind]);
    const lock = buttonOf(kind, await label('.deal [data-lock] kbd')), reroll = buttonOf(kind, await label('.foot .btn:first-child kbd'));
    await quick(page, 0, lock);
    expect((await me()).locked).toEqual([true, false, false]);
    await expect(page.locator('.offer.cur .lock')).toHaveClass(/on/);
    await quick(page, 0, reroll);
    expect(await me()).toMatchObject({ first: 'katana' });
    await quick(page, 0, lock);
    expect((await me()).locked).not.toContain(true);
    // Everything locked: the button has no key any more, and says why
    for (let i = 0; i < (await me()).locked.length; i++) { await quick(page, 0, lock); await quick(page, 0, DOWN); }
    await expect(page.locator('[data-reroll]')).toHaveText('Everything is locked');
    // Up from the first offer is first aid, which cannot be locked but has its details
    for (let i = 0; i < 20 && !(await page.locator('[data-heal].cur').count()); i++) await quick(page, 0, UP);
    await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.hp = 20; p.money = 500; });
    await expect(page.locator('[data-heal]')).toHaveClass(/cur/);
    await expect(page.locator('.deal [data-lock]')).toHaveCount(0);
    await quick(page, 0, confirm);
    expect(await me()).toMatchObject({ hp: 55 });
    expect((await me()).money).toBeLessThan(500);
  });

test('pressing the right stick in with a slight tilt turns to the details, scrolling with it does not', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 420 });
  await open(page);
  await join(page);
  await play(page);
  await openShop(page);
  const col = page.locator('.col'), top = () => page.locator('.col .page').evaluate((e) => e.scrollTop);
  /** Pushes the stick this far, presses it in for a moment and lets go of both, all of it inside of the page */
  const pressTilted = (far: number, before: number) => page.evaluate(async ([y, n]) => {
    const pad = (window as any).pads[0], wait = async (k: number) => { while (k--) await new Promise(requestAnimationFrame); };
    pad.axes[3] = y; await wait(n!);
    pad.buttons[11].pressed = true; await wait(4);
    pad.buttons[11].pressed = false; pad.axes[3] = 0; await wait(4);
  }, [far, before]);
  await pressTilted(0.5, 0);
  await expect(col).toHaveClass(/detail/);
  expect(await top()).toBe(0);
  await pressTilted(1, 10);
  await expect(col).toHaveClass(/detail/);
  expect(await top()).toBeGreaterThan(0);
  await pressTilted(0.5, 0);
  await expect(col).not.toHaveClass(/detail/);
});

test('two at one screen: the shop belongs to each, explanations stay inside of the own column', async ({ page }) => {
  await open(page, '/?seed=5', 2);
  await join(page, 2);
  await play(page);
  await openShop(page);
  for (const pad of [0, 1]) { await press(page, pad, RB); await press(page, pad, R3); }
  const box = page.locator('.info:not(#info)');
  await expect(box).toHaveCount(2);
  for (const i of [0, 1]) {
    const c = (await page.locator('.col').nth(i).boundingBox())!, b = (await box.nth(i).boundingBox())!;
    expect(b.x >= c.x - 1 && b.x + b.width <= c.x + c.width + 1).toBe(true);
  }
  await press(page, 0, B);
  await expect(box).toHaveCount(1);
});
