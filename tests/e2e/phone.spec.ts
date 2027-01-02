import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { beginOnline, calm, createOnline, fakePads, frames, go, press, seats, shot, startLocal, state } from './helpers';

/**
 * Menus on a phone, with nothing but fingers: no key, no mouse and no controller is used in here. Every screen is
 * measured: whatever can be tapped is large enough, nothing lies on top of it and nothing is outside of the window.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel', timeout: 120_000 });
const PHONE = { hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } };
// 832 x 300 and the like: the bar of the browser takes its part of a phone lying on its side
const LOW = [[832, 328], [832, 300], [780, 280], [640, 280]] as const;
const SIZES = [[667, 375], [740, 360], [832, 384], [844, 390], [932, 430], [1180, 820], [390, 844], ...LOW] as const;
test.use(PHONE);
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
async function open(page: Page, path = '/?seed=5'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await expect(page.locator('body')).toHaveClass(/touch/);
  await frames(page);
}
const entry = (page: Page, list: string, text: string) => page.locator(`#${list} button`, { hasText: text });
async function join(page: Page): Promise<void> {
  await seats(page);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
}
async function openShop(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    p.items = { plaster: 1, clover: 2, vest: 3, steak: 1, crown: 1, metronome: 1, megaphone: 1 };
    p.round.by = Object.fromEntries(['pistol', 'bat', 'grenade', 'dash'].map((id, i) => [id, { damage: 900 - i * 90, kills: 21, uses: 142, tries: 142, hits: 87 }]));
    s.openShop();
    p.money = 500;
    p.offers = [
      { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'exo', rarity: 3, price: 30, sold: false },
      { kind: 'item', id: 'brain', rarity: 3, price: 50, sold: false }, { kind: 'item', id: 'coffee', rarity: 0, price: 10, sold: false }, { kind: 'item', id: 'gloves', rarity: 0, price: 9, sold: false },
      // With a long text, on top of the usual offers. The three items above have made the notice about the next wave long as well.
      { kind: 'item', id: 'pandora', rarity: 3, price: 60, sold: false },
    ];
  });
  await mode(page).toBe('shop');
  await page.waitForTimeout(700); // taps right after the fight do not count
}
const me = (page: Page) => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { money: p.money as number, items: { ...p.items }, weapons: p.weapons.map((w: any) => w.id) as string[], ready: p.ready as boolean }; });

/** A finger that stays for a while, or moves away before it lifts */
async function finger(page: Page, on: Locator, { ms = 0, dy = 0 } = {}): Promise<void> {
  await frames(page); // the last tap may still be changing the menu
  await on.scrollIntoViewIfNeeded();
  const r = (await on.boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2, cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: at }] });
  await send('touchStart', y);
  for (let i = 1; dy && i <= 8; i++) { await send('touchMove', y + (dy * i) / 8); await frames(page, 1); }
  if (ms) await page.waitForTimeout(ms);
  await send('touchEnd', y + dy);
  await frames(page);
  if (dy) await calm(page); // while a list still glides on, the next tap only stops it
  await cdp.detach();
}

/** Everything a finger could be meant for, as it is in the window now */
const problems = (page: Page): Promise<string[]> => page.evaluate(() => {
  const found: string[] = [], w = innerWidth, h = innerHeight;
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id && `#${e.id}`}${typeof e.className === 'string' && e.className ? `.${e.className.trim().replace(/\s+/g, '.')}` : ''} "${(e as HTMLElement).innerText?.slice(0, 20).replace(/\s+/g, ' ')}"`;
  const things = [...document.querySelectorAll<HTMLElement>('.screen :is(button, input:not(#codeInput), .row[data-row], .slot:not(.on)), #hold button, #lab button, #showcase :is(button, input), #thumbs .tools button')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('.osk:not(#codeKeys)'));
  const scroller = (e: Element) => e.parentElement!.closest<HTMLElement>('.list, .slots, .page, .stash, .entries, .screen .cards, #overText, #lab, #showcase');
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight) found.push(`the page is ${root.scrollWidth} x ${root.scrollHeight}`);
  if (!things.length) found.push('nothing to tap');
  for (const e of things) {
    const box = scroller(e);
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect(), page = box?.getBoundingClientRect();
    // All exact values of a form can be more than a low window holds: such a card, and nothing else, may be longer than its page, which scrolls
    if (page && e.matches('.forms-two.exact button') && r.height > page.height && r.left >= page.left && r.right <= page.right) continue;
    if (r.width < 43.5 || r.height < 43.5) found.push(`${name(e)} is only ${Math.round(r.width)} x ${Math.round(r.height)}`);
    if (r.left < -0.5 || r.right > w + 0.5 || (r.height <= h && (r.top < -0.5 || r.bottom > h + 0.5))) found.push(`${name(e)} is outside: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    const b = box?.getBoundingClientRect();
    if (b && r.height <= b.height && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) found.push(`${name(e)} cannot be scrolled into sight`);
    // Whatever cuts it off, and the window itself: after scrolling to it all of a button is there
    if (e.matches('button')) for (let a = e.parentElement; a; a = a.parentElement) {
      const c = a.getBoundingClientRect(), cuts = getComputedStyle(a).overflowY !== 'visible';
      if (!cuts || (r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.left >= c.left - 1 && r.right <= c.right + 1)) continue;
      found.push(`${name(e)} is cut off by ${a.id || a.className}: ${Math.round(Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top))} of ${Math.round(r.height)} px`);
      break;
    }
    // The middle belongs to it, except for the cards with a button on them
    const top = document.elementFromPoint((r.left + r.right) / 2, Math.min(h - 1, (Math.max(r.top, b?.top ?? 0) + Math.min(r.bottom, b?.bottom ?? h)) / 2));
    if (!top || !(e.contains(top) || top.contains(e))) found.push(`${name(e)} is below ${top ? name(top) : 'nothing'}`);
    for (const o of things) {
      // What scrolls ends above an entry that always stays there
      if (o === e || o.contains(e) || e.contains(o) || scroller(o) !== box || [e, o].some((x) => getComputedStyle(x).position === 'sticky')) continue;
      const q = o.getBoundingClientRect(), dx = Math.max(q.left - r.right, r.left - q.right), dy = Math.max(q.top - r.bottom, r.top - q.bottom);
      // The letters of a keyboard may be closer
      if (Math.max(dx, dy) < (e.closest('#codeKeys') ? 3.5 : 7.5)) found.push(`${name(e)} is ${Math.round(Math.max(dx, dy))} px from ${name(o)}`);
    }
    if (e.scrollWidth > e.clientWidth + 1 && !(e instanceof HTMLInputElement)) found.push(`${name(e)} is too narrow for its text`);
  }
  // No empty caps, and no key that nobody has here
  for (const k of document.querySelectorAll('kbd')) if (k.checkVisibility() && !k.textContent && !k.querySelector('svg')) found.push('an empty key cap');
  for (const e of document.querySelectorAll<HTMLElement>('.screen > *')) {
    const r = e.getBoundingClientRect();
    if (r.height && (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1)) found.push(`${name(e)} is cut off: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
  }
  // Nothing lies on top of its neighbour
  // In the shop of one player the headline stands in the column, so there it is about what is in that
  const parts = [...document.querySelectorAll<HTMLElement>('.screen > :not(#shopCols), #shopCols .col > *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height);
  parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => {
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    if (a.id !== 'shopMenu' && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) found.push(`${name(a)} and ${name(b)} overlap`);
  }));
  return [...new Set(found)];
});
/** What goes on or back has to be there at once, before anybody has scrolled: these are never part of what scrolls away */
const alwaysThere = (page: Page): Promise<string[]> => page.evaluate(() => {
  for (const e of document.querySelectorAll('.list, .slots, .page, #overText')) e.scrollTop = 0;
  const all = [...document.querySelectorAll<HTMLElement>('#close, #shopMenu, .foot button, .hp button, .deal button, #setupList button:first-child, #lobbyList button:first-child, #overList button, #askList button, .screen > .list button:last-child, #pads > .back, #hold button')];
  return all.filter((e) => e.checkVisibility({ visibilityProperty: true })).flatMap((e) => {
    const r = e.getBoundingClientRect();
    let top = 0, bottom = innerHeight;
    for (let a = e.parentElement; a; a = a.parentElement) if (getComputedStyle(a).overflowY !== 'visible') { const c = a.getBoundingClientRect(); top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); }
    const seen = Math.min(r.bottom, bottom) - Math.max(r.top, top);
    return seen >= r.height - 1 ? [] : [`"${e.innerText.replace(/\s+/g, ' ').slice(0, 20) || e.id}" is not there at once: ${Math.max(0, Math.round(seen))} of ${Math.round(r.height)} px`];
  });
});
async function measure(page: Page, screen: string): Promise<void> {
  const before = page.viewportSize()!;
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await frames(page, 4);
    // Upright and on tablets the longest lists may end below, the button in the corner is there all the same
    const there = width > height && height < 520 ? await alwaysThere(page) : [];
    expect.soft([...there, ...await problems(page)], `${screen} at ${width} x ${height}`).toEqual([]);
    await shot(page, `phone-${screen}-${width}`);
  }
  await page.setViewportSize(before);
  await frames(page, 4);
}

/** The first card is seen as a whole, its seats need no scrolling, and the first entry of the menu, which starts the game, can be seen without scrolling */
async function atFirstSight(page: Page, at: string, seats: string, list: string): Promise<void> {
  const found = await page.evaluate(([seatsId, listId]) => {
    const box = document.getElementById(seatsId)!, menu = document.getElementById(listId)!, bad: string[] = [];
    const inside = (e: Element, b: DOMRect, what: string) => {
      const r = e.getBoundingClientRect();
      if (!r.height || r.left < Math.max(0, b.left) - 0.5 || r.top < Math.max(0, b.top) - 0.5 || r.right > Math.min(innerWidth, b.right) + 0.5 || r.bottom > Math.min(innerHeight, b.bottom) + 0.5) bad.push(`${what}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    };
    box.scrollTop = menu.scrollTop = 0;
    const card = box.querySelector('.slot.on')!, room = card.getBoundingClientRect();
    inside(card, box.getBoundingClientRect(), 'card');
    for (const what of ['.name', '.turn', '[data-step="1"]', '[data-step="-1"]', 'strong', '.body']) inside(card.querySelector(what)!, room, what);
    const body = card.querySelector('.body')!;
    if (body.scrollHeight > body.clientHeight || body.scrollWidth > body.clientWidth) bad.push(`the page is cut off: ${body.scrollHeight} in ${body.clientHeight}`);
    if (box.scrollHeight > box.clientHeight) bad.push(`the seats scroll: ${box.scrollHeight} in ${box.clientHeight}`);
    inside(menu.children[0]!, menu.getBoundingClientRect(), menu.children[0]!.textContent!);
    return bad;
  }, [seats, list] as const);
  expect.soft(found, at).toEqual([]);
}

test('one player by touch sees the whole card and the start button at once, before a game and in the lobby', async ({ browser }) => {
  for (const locale of ['de-DE', 'en-US']) {
    const page = await (await browser.newContext({ ...PHONE, locale })).newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(() => { localStorage.setItem('rotbox.best', '10'); localStorage.setItem('rotbox.char0', 'ninja'); });
    await open(page, '/');
    await join(page);
    const everySize = async (seats: string, list: string) => {
      for (const [width, height] of [[832, 384], [740, 360], [932, 430], [390, 844], [360, 740], [430, 932], ...LOW] as const) {
        await page.setViewportSize({ width, height });
        for (const turned of ['overview', 'details']) {
          await frames(page, 4);
          await atFirstSight(page, `${seats} ${locale} ${width} x ${height}, ${turned}`, seats, list);
          await page.locator(`#${seats} .turn`).tap();
        }
      }
    };
    await everySize('slots', 'setupList');
    // With a bot the seats scroll, but each card still fits as a whole
    await page.setViewportSize({ width: 740, height: 360 });
    await page.locator('#slots .add').first().tap();
    await expect(page.locator('#slots .slot.bot')).toHaveCount(1);
    expect(await page.locator('#slots').evaluate((box) => [...box.querySelectorAll('.slot.on')].every((e) => e.getBoundingClientRect().height <= box.clientHeight))).toBe(true);
    await page.locator('#slots .bot .remove').tap();
    await page.locator('#close').tap();
    await createOnline(page);
    await everySize('lobbySeats', 'lobbyList');
    await page.context().close();
  }
});

test('with a controller next to it: giving up a seat asks in the own card, and the corner asks for everybody', async ({ page }) => {
  await fakePads(page, 1);
  await open(page);
  await join(page);
  await press(page, 0, 0);
  const cards = page.locator('#slots .slot.on'), question = page.locator('#slots .leaving');
  await expect(cards).toHaveCount(2);
  const cross = cards.filter({ hasText: 'Touch' }).locator('[data-do=leave]');
  await cross.tap();
  await expect(question).toHaveCount(1);
  await measure(page, 'leaving');
  await question.locator('.stay').tap();
  await expect(question).toHaveCount(0);
  await page.locator('#close').tap();
  await mode(page).toBe('ask');
  await measure(page, 'ask-table');
  await entry(page, 'askList', 'Stay').tap();
  await mode(page).toBe('setup');
  await cross.tap();
  await question.locator('.giveUp').tap();
  await expect(cards).toHaveCount(1);
});

test('after loading, whose controller is whose: whoever is not here is tapped away', async ({ page }) => {
  await fakePads(page, 2);
  await open(page, '/');
  await press(page, 0, 0); await press(page, 1, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await startLocal(page);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('sort');
  const counts = () => expect(page.locator('#sortSkip')).toHaveAttribute('aria-disabled', 'false');
  await counts();
  await page.locator('#sortSkip').tap();
  await expect(page.locator('#sortWho')).toHaveText('Player 2');
  await counts();
  await page.locator('#sortSkip').tap();
  await mode(page).toBe('pause');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('sort');
  await measure(page, 'sort');
});

test('from the title through all menus and back, everything is large enough', async ({ page }) => {
  await page.routeWebSocket('**/ws', () => {}); // never answers
  await open(page);
  await measure(page, 'title');
  await join(page);
  await expect(page.locator('#setup :not(.tap-only) > kbd:visible')).toHaveCount(0); // only how a controller joins
  // The seat is given up again with a button of its own
  await page.locator('#slots [data-do=leave]').tap();
  await mode(page).toBe('title');
  await frames(page);
  await join(page);
  await expect(page.locator('#slots .slot.on')).toContainText('Touch');
  const who = page.locator('#slots .slot.on strong'), first = await who.textContent();
  await page.locator('#slots .slot.on [data-step="1"]').tap();
  await expect(who).not.toHaveText(first!);
  await page.locator('#slots .add').first().tap();
  await expect(page.locator('#slots .bot')).toHaveCount(1);
  await page.locator('#slots .bot [data-skill=hard]').tap();
  await expect(page.locator('#slots .bot [data-skill=hard]')).toHaveClass(/on/);
  await measure(page, 'setup');
  await page.locator('#slots .bot .remove').tap();
  await expect(page.locator('#slots .bot')).toHaveCount(0);
  await entry(page, 'setupList', 'Back').tap();
  await mode(page).toBe('title');

  await entry(page, 'titleList', 'Settings').tap();
  await mode(page).toBe('settings');
  await measure(page, 'settings');
  for (const [text, name] of [['Graphics', 'graphics'], ['Sound', 'sound']] as const) {
    await entry(page, 'settingsList', text).tap();
    await mode(page).toBe(name);
    await measure(page, name);
    if (name === 'sound') {
      // Values go up, and down again on the arrow at their left
      const music = page.locator('#soundList button').first(), before = await music.textContent();
      const arrow = (await music.locator('.choice').boundingBox())!;
      await page.touchscreen.tap(arrow.x + 6, arrow.y + arrow.height / 2);
      await expect(music).not.toHaveText(before!);
      await page.touchscreen.tap(arrow.x + arrow.width - 6, arrow.y + arrow.height / 2);
      await expect(music).toHaveText(before!);
    }
    await entry(page, `${name}List`, 'Back').tap();
    await mode(page).toBe('settings');
  }
  await entry(page, 'settingsList', 'Controls').tap();
  await mode(page).toBe('steering');
  await measure(page, 'steering');
  for (const [text, name] of [['Change keys', 'controls'], ['Touch controls', 'touch']] as const) {
    await entry(page, 'steeringList', text).tap();
    await mode(page).toBe(name);
    await measure(page, name);
    await entry(page, `${name}List`, 'Back').tap();
    await mode(page).toBe('steering');
  }
  await entry(page, 'steeringList', 'Test controllers').tap();
  await mode(page).toBe('pads');
  await measure(page, 'pads');
  await page.locator('#pads .back').tap();
  await entry(page, 'steeringList', 'Back').tap();
  await entry(page, 'settingsList', 'Back').tap();
  await mode(page).toBe('title');

  await go(page, 'Dev');
  await mode(page).toBe('dev');
  await measure(page, 'dev');
  await go(page, 'Sound lab');
  await mode(page).toBe('soundlab');
  await measure(page, 'soundlab');
  await page.locator('#close').tap();
  await mode(page).toBe('dev');
  await go(page, 'Parts of the look');
  await mode(page).toBe('parts');
  await measure(page, 'parts');
  await page.locator('#parts > header nav button').nth(2).tap();
  await expect(page.locator('#parts > header .on')).toHaveText('P3');
  await page.locator('#close').tap();
  await mode(page).toBe('dev');
  await go(page, 'Catalog');
  await mode(page).toBe('catalogue');
  await measure(page, 'catalogue');
  await page.locator('#catalogue nav button').nth(3).tap();
  await expect(page.locator('#catalogue nav .cur')).toHaveText('Items');
  await page.locator('#close').tap();
  await mode(page).toBe('dev');
  await entry(page, 'devList', 'Back').tap();
  await mode(page).toBe('title');

  await entry(page, 'titleList', 'Online').tap();
  await mode(page).toBe('online');
  await measure(page, 'online');
  await entry(page, 'onlineList', 'Create a game').tap();
  await mode(page).toBe('connecting');
  await measure(page, 'connecting');
  await page.locator('#connectingBack').tap();
  await mode(page).toBe('online');
  await entry(page, 'onlineList', 'Back').tap();
  await mode(page).toBe('title');
});

/** What somebody sees without scrolling, whether it can be read, and signs of keys that nobody has here */
const atAGlance = (page: Page, scrolls: boolean): Promise<string[]> => page.evaluate((mayScroll) => {
  const found: string[] = [], screen = document.getElementById(document.body.dataset.screen!)!, close = document.getElementById('close')!.getBoundingClientRect();
  const texts = [...screen.querySelectorAll<HTMLElement>('*')].filter((e) => !(e instanceof SVGElement) && e.checkVisibility({ visibilityProperty: true }) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
  for (const e of texts) {
    const r = e.getBoundingClientRect(), size = parseFloat(getComputedStyle(e).fontSize), what = e.textContent!.trim().slice(0, 25);
    if (size < 11.99) found.push(`"${what}" is only ${size} px high`);
    if (!e.closest('.list, .entries, .cards') && r.right > close.left + 1 && r.top < close.bottom - 1) found.push(`"${what}" is below the button that closes`);
    if (e.matches('kbd') && !e.closest('#controls, [inert]')) found.push(`a key cap: ${what}`);
  }
  for (const e of screen.querySelectorAll<HTMLElement>('.list, .entries, .cards')) {
    if (e.scrollHeight <= e.clientHeight + 1) continue;
    if (!mayScroll) found.push(`${e.id || e.className} scrolls: ${e.scrollHeight} in ${e.clientHeight}`);
    if (parseFloat(getComputedStyle(e).getPropertyValue('--more')) < 20) found.push(`${e.id || e.className} does not show that there is more`);
  }
  return found;
}, scrolls);
test('menus at a glance: short lists do not scroll, long ones say so, everything can be read', async ({ page }) => {
  await open(page);
  await page.evaluate(() => localStorage.setItem('rotbox.fps', '1'));
  await open(page);
  const look = async (name: string, scrolls = false) => {
    await mode(page).toBe(name);
    for (const [width, height] of [[740, 360], [832, 384], [390, 844], [832, 300]] as const) {
      await page.setViewportSize({ width, height });
      await frames(page);
      expect.soft(await atAGlance(page, scrolls), `${name} at ${width} x ${height}`).toEqual([]);
      await expect(page.locator('#debug')).toBeHidden();
    }
  };
  const visit = async (list: string, text: string, name: string, scrolls = false) => { await entry(page, list, text).tap(); await look(name, scrolls); };
  const close = () => page.locator('#close').tap();
  await look('title');
  await visit('titleList', 'Settings', 'settings');
  await visit('settingsList', 'Graphics', 'graphics'); await close();
  await visit('settingsList', 'Sound', 'sound'); await close();
  await visit('settingsList', 'Controls', 'steering');
  await visit('steeringList', 'Change keys', 'controls', true); await close();
  await visit('steeringList', 'Test controllers', 'pads'); await close();
  await visit('steeringList', 'Touch controls', 'touch'); await visit('touchList', 'Arrange buttons', 'arrange');
  for (let i = 0; i < 4; i++) await close();
  await visit('titleCorners', 'Dev', 'dev');
  await visit('devList', 'Sound lab', 'soundlab', true); await close();
  await visit('devList', 'Parts of the look', 'parts', true); await close();
  await visit('devList', 'Catalog', 'catalogue', true); await close(); await close();
  await visit('titleList', 'Online', 'online');
  await visit('onlineList', 'Join with a code', 'code'); await close(); await close();
  await startLocal(page);
  await page.locator('#thumbs [data-do=menu]').tap();
  await look('pause');
  await entry(page, 'pauseList', 'Other characters').tap();
  await look('ask');
  await measure(page, 'ask-others');
  await entry(page, 'askList', 'Stay').tap();
  await mode(page).toBe('pause');
  await entry(page, 'pauseList', 'Resume').tap();
  await mode(page).toBe('game');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 20; s.openShop(); });
  await expect(page.locator('#overText .made')).toBeVisible();
  await look('over');
  await measure(page, 'goal');
  await page.waitForTimeout(700);
  await entry(page, 'overList', 'Keep going').tap();
  await mode(page).toBe('shop');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.startWave(); });
  await mode(page).toBe('game');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.players[0].invuln = 0; s.hurtPlayer(s.players[0], 9999, 0, 0); });
  await look('over');
});

test('shop: the first tap shows, the second one or the button buys, scrolling buys nothing', async ({ page }) => {
  await open(page);
  await startLocal(page);
  await openShop(page);
  await measure(page, 'shop');
  const row = (n: number) => page.locator(`.page [data-row="${n}"]`), title = (n: number) => row(n).locator('b').first();

  // Also the one that is selected from the start is not bought by the first tap
  await title(0).tap();
  await expect(row(0)).toHaveClass(/cur/);
  expect((await me(page)).money).toBe(500);
  await title(2).tap();
  await expect(row(2)).toHaveClass(/cur/);
  expect((await me(page)).money).toBe(500);
  await title(2).tap();
  await expect.poll(async () => (await me(page)).items.brain).toBe(1);
  expect((await me(page)).money).toBe(450);

  // A finger that scrolls, twice at the same place
  await title(1).tap();
  for (const dy of [-60, 60]) await finger(page, title(1), { dy });
  expect((await me(page)).money).toBe(450);
  await page.locator('[data-buy]').tap();
  await expect.poll(async () => (await me(page)).items.exo).toBe(1);

  // A weapon asks what goes for it, the first tap only selects it like every other line
  const question = page.locator('.swap');
  await title(0).tap();
  await expect(question).toHaveCount(0);
  await title(0).tap();
  await expect(question).toBeVisible();
  await measure(page, 'shop-swap');
  await page.locator('[data-slot="0"]').tap();
  await expect(page.locator('[data-slot].on')).toContainText('Pistol');
  await page.locator('[data-keep]').tap();
  await expect(question).toHaveCount(0);
  expect((await me(page)).weapons).toEqual(['pistol', 'bat']);
  await page.locator('[data-buy]').tap();
  await expect(page.locator('[data-slot].on')).toContainText('Baseball Bat');
  await page.locator('[data-swap]').tap();
  await expect.poll(async () => (await me(page)).weapons).toEqual(['pistol', 'katana']);
  await expect(row(0)).toContainText('Sold');

  // The gear: the first tap shows, the second one buys the level
  const own = page.locator('[data-gear="2"]'), tier = () => page.evaluate(() => (window as any).__ROTBOX__.sim.players[0].abilities[0].tier);
  // One that has not been used enough says so, also after the second tap
  await own.tap(); await own.tap();
  await expect(own).toHaveClass(/cur/);
  await measure(page, 'shop-learning');
  expect(await tier()).toBe(1);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].abilities[0].xp = 30; });
  await page.locator('[data-details]').tap();
  await measure(page, 'shop-gear');
  await page.locator('[data-details]').tap();
  await own.tap(); await own.tap();
  await expect.poll(tier).toBe(2);
  await expect(page.locator('.levelup')).toBeVisible();
  await expect(page.locator('.levelup')).toHaveCount(0); // its moment lies over the column on purpose
  // Which of two forms
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].weapons[0] = { id: 'sword', tier: 1, xp: 1e4 }; });
  await page.locator('[data-gear="0"]').tap(); await page.locator('[data-gear="0"]').tap();
  await expect(page.locator('.forms-two')).toBeVisible();
  await measure(page, 'shop-forms');
  await page.locator('[data-keep]').tap();
  await title(0).tap();

  // Everything about it, from one offer to the next, and back. The buttons stay where they are.
  const at = () => page.locator('.foot, .deal').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })), before = await at();
  await page.locator('[data-details]').tap();
  await expect(page.locator('.thing b')).toHaveText('Katana I');
  expect(await at()).toEqual(before);
  await measure(page, 'shop-details');
  await page.locator('.steps [data-step="1"]').tap();
  await expect(page.locator('.thing b')).not.toHaveText('Katana I');
  await page.locator('[data-details]').tap();
  await expect(page.locator('.thing')).toHaveCount(0);

  await page.locator('[data-page=stats]').tap();
  await measure(page, 'shop-stats');
  await page.locator('[data-page=round]').tap();
  await page.locator('[data-scope=run]').tap();
  await expect(page.locator('[data-scope=run]')).toHaveClass(/on/);
  await measure(page, 'shop-round');

  // The menu, back, and out of the game
  await page.locator('#shopMenu').tap();
  await mode(page).toBe('pause');
  await measure(page, 'pause');
  await entry(page, 'pauseList', 'Resume').tap();
  await mode(page).toBe('shop');
  await page.locator('.foot .go').tap();
  await mode(page).toBe('game');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = false; const p = s.players[0]; p.invuln = 0; s.hurtPlayer(p, 9999, 0, 0); });
  await mode(page).toBe('over');
  await measure(page, 'over');
  await page.waitForTimeout(700);
  await entry(page, 'overList', 'Other characters').tap();
  await mode(page).toBe('setup');
});

test('shop: a tap on the lock locks and buys nothing, first aid needs a second tap', async ({ page }) => {
  await open(page);
  await startLocal(page);
  await openShop(page);
  const lock = (n: number) => page.locator(`.page [data-lock="${n}"]`), heal = page.locator('[data-heal]');
  const now = () => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { locked: p.offers.flatMap((o: any, i: number) => (o.locked ? [i] : [])), hp: p.hp, money: p.money }; });
  await lock(2).tap(); await lock(4).tap(); await lock(4).tap(); await lock(0).tap();
  await expect.poll(async () => (await now()).locked).toEqual([0, 2]);
  expect((await now()).money).toBe(500);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].hp = 20; });
  for (const [width, height] of [[844, 390], [780, 360], [832, 300], [780, 280]] as const) {
    await page.setViewportSize({ width, height });
    await frames(page);
    expect.soft(await problems(page), `${width} x ${height}`).toEqual([]);
    // All six lines are in sight at once
    expect.soft(await page.locator('.page').evaluate((e) => e.scrollHeight - e.clientHeight), `${width} x ${height}`).toBeLessThanOrEqual(1);
  }
  // No letters are smaller than 11 px, even with a notice
  await page.setViewportSize({ width: 832, height: 300 });
  await page.locator('.page [data-row="1"] b').first().tap();
  await frames(page);
  expect.soft(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#shop *')].filter((e) => !(e instanceof SVGElement) && e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11).map((e) => e.textContent))).toEqual([]);
  await page.setViewportSize({ width: 780, height: 360 });
  await shot(page, 'phone-locked');
  await heal.tap();
  await expect(heal).toHaveClass(/cur/);
  await expect(page.locator('.deal')).toContainText('Heal');
  expect((await now()).hp).toBe(20);
  await heal.tap();
  await expect.poll(async () => (await now()).hp).toBe(55);
  // From another page the first tap shows what it does as well
  await page.locator('[data-page=stats]').tap();
  await heal.tap();
  await expect(heal).toHaveClass(/cur/);
  expect((await now()).hp).toBe(55);
  await page.locator('[data-buy]').tap();
  await expect.poll(async () => (await now()).hp).toBe(90);
});

test('a level-up is in nobody\'s way: not of the next tap, the menu or the back gesture, and the round buttons show the form', async ({ page }) => {
  await open(page);
  await startLocal(page);
  await openShop(page);
  const stock = (tier: number) => page.evaluate((n) => {
    const p = (window as any).__ROTBOX__.sim.players[0];
    p.abilities[1] = { id: 'turret', tier: n, xp: 1e4 };
    p.money = 2000;
    p.offers = [{ kind: 'item', id: 'coffee', rarity: 0, price: 10, sold: false }];
  }, tier);
  const own = page.locator('[data-gear="3"]'), name = own.locator('.tier'), coffee = page.locator('.page [data-row="0"] b').first(), moment = page.locator('.levelup');
  await stock(2);
  await expect(name).toHaveText('II');
  await own.tap(); await own.tap();
  await expect(moment).toContainText('Rocket Tower');
  // It lies over the column on purpose, but no finger may hit it
  expect((await problems(page)).filter((p) => !/ and div\.levelup.* overlap$/.test(p))).toEqual([]);
  // The next one is bought at once, with two taps like always, and then it is out of the way
  await coffee.tap();
  await expect(page.locator('.page [data-row="0"]')).toHaveClass(/cur/);
  expect((await me(page)).items.coffee ?? 0).toBe(0);
  await coffee.tap();
  await expect.poll(async () => (await me(page)).items.coffee).toBe(1);
  await expect(moment).toHaveCount(0, { timeout: 900 });
  // One step back leads into the menu as always, and the moment does not begin again behind it
  await stock(4);
  await expect(name).toHaveText('IV');
  await own.tap(); await own.tap();
  await expect(moment).toContainText('Bastion');
  await page.goBack({ waitUntil: 'commit' });
  await mode(page).toBe('pause');
  await frames(page); // nobody is so fast that the menu is never seen
  await page.goBack({ waitUntil: 'commit' });
  await mode(page).toBe('shop');
  await expect(moment).toHaveCount(0, { timeout: 300 });
  // The same with the button in the corner
  await stock(3);
  await expect(name).toHaveText('III');
  await own.tap(); await own.tap();
  await expect(moment).toContainText('Storm Tower');
  await page.locator('#shopMenu').tap();
  await mode(page).toBe('pause');
  await frames(page);
  await entry(page, 'pauseList', 'Resume').tap();
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].weapons = [{ id: 'pistol', tier: 4 }, { id: 'sword', tier: 3 }]; });
  await page.locator('.foot .go').tap();
  await mode(page).toBe('game');
  for (const src of ['ability-turret-4', 'weapon-pistol-4', 'weapon-sword-3']) await expect(page.locator(`#thumbs img[src*="${src}"]:visible`).first()).toBeVisible();
});

test('holding a finger explains, clicks nothing, and the next tap only closes', async ({ page }) => {
  await open(page);
  await join(page);
  const box = page.locator('#info'), picture = page.locator('#slots .slot.on .gear [data-info]').first();
  // A tap opens nothing, although the browser reports a mouse there
  await picture.tap();
  await page.waitForTimeout(500);
  await expect(box).toBeHidden();
  await finger(page, picture, { ms: 600 });
  await expect(box).toBeVisible();
  await page.waitForTimeout(600);
  await expect(box).toBeVisible();
  await shot(page, 'phone-info');
  await entry(page, 'setupList', 'Go').tap();
  await expect(box).toBeHidden();
  await page.waitForTimeout(200);
  expect((await state(page)).mode).toBe('setup');
  await entry(page, 'setupList', 'Go').tap();
  await mode(page).toBe('game');
  await openShop(page);
  await page.locator('[data-page=stats]').tap();
  const line = page.locator('.sheet .value').nth(3);
  await finger(page, line, { ms: 600 });
  await expect(box).toBeVisible();
  await page.waitForTimeout(300);
  expect((await me(page)).money).toBe(500);
  // Every explanation fits into the window
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await frames(page);
    for (const e of [page.locator('.sheet .value').first(), line]) {
      await page.touchscreen.tap(2, 2);
      await e.scrollIntoViewIfNeeded();
      await finger(page, e, { ms: 550 });
      await expect(box).toBeVisible();
      const cut = await box.evaluate((b) => { const r = b.getBoundingClientRect(); return b.scrollHeight > b.clientHeight + 1 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight; });
      expect.soft(cut, `${width} x ${height}`).toBe(false);
    }
  }
});

test('the panels of the lab open, everything in them can be tapped, and close again', async ({ page }) => {
  await open(page);
  await go(page, 'Dev', 'Lab');
  await mode(page).toBe('game');
  await expect(page.locator('#showcase')).toBeHidden();
  await expect(page.locator('#lab')).toBeHidden();
  const toggle = page.locator('#thumbs [data-do=panels]');
  await toggle.tap();
  await expect(page.locator('#lab')).toBeVisible();
  await measure(page, 'lab');
  await page.locator('#lab [data-a=character][data-v=ninja]').tap();
  await expect.poll(async () => (await state(page)).players[0].char).toBe('ninja');
  await page.locator('#showcase header [data-v=weapon]').tap();
  await measure(page, 'lab-weapons');
  await toggle.tap();
  await expect(page.locator('#lab')).toBeHidden();
});

test('lists follow the finger, the page does not', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await open(page);
  await finger(page, page.locator('#title h1'), { dy: -90 });
  expect(await page.evaluate(() => [scrollX, scrollY, document.getElementById('title')!.scrollTop])).toEqual([0, 0, 0]);
  await go(page, 'Settings', 'Controls', 'Change keys');
  const list = page.locator('#controlsList'), top = () => list.evaluate((e) => e.scrollTop);
  await finger(page, list.locator('button').nth(3), { dy: -90 });
  await expect.poll(top).toBeGreaterThan(30);
  await expect(list).not.toContainText('press a'); // no key is asked for
  await open(page);
  await go(page, 'Dev', 'Catalog');
  const entries = page.locator('#catalogue .entries');
  await finger(page, entries, { dy: -120 });
  await expect.poll(() => entries.evaluate((e) => e.scrollTop)).toBeGreaterThan(50);
});

const phone = async (browser: Browser) => {
  const page = await (await browser.newContext(PHONE)).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  return page;
};
test('two phones online: name, code, sharing the link and a pause', async ({ browser }) => {
  const [host, guest] = [await phone(browser), await phone(browser)];
  await host.addInitScript(() => { (navigator as any).share = async (what: any) => { (window as any).shared = what; }; });
  await open(host);
  await join(host);
  const name = host.locator('#slots .name');
  await name.tap();
  await expect(name).toBeFocused();
  // As small as the window gets with the keyboard of the phone
  await host.setViewportSize({ width: 844, height: 170 });
  await frames(host);
  const at = (await name.boundingBox())!;
  expect(at.y >= 0 && at.y + at.height <= 170).toBe(true);
  expect(await name.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
  await host.keyboard.insertText('Anna');
  await host.setViewportSize(PHONE.viewport);
  await host.touchscreen.tap(5, 200); // somewhere else
  await expect(name).not.toBeFocused();
  await host.locator('#close').tap();
  await createOnline(host);
  await expect(host.locator('#lobbySeats .name')).toHaveValue('Anna');
  await entry(host, 'lobbyList', 'Share link').tap();
  const { code } = await state(host);
  expect(await host.evaluate(() => (window as any).shared.url)).toContain(`#${code}`);

  await open(guest);
  await go(guest, 'Online', 'Join with a code'); // without a seat it takes one
  await mode(guest).toBe('code');
  await expect(guest.locator('#codeInput')).not.toBeFocused();
  await measure(guest, 'code');
  const letter = (c: string) => guest.locator(`#codeKeys [data-c="${c}"]`).tap();
  await letter(code[0] === 'A' ? 'B' : 'A');
  await guest.locator('#codeErase').tap();
  for (const c of code) await letter(c);
  await guest.locator('#codeJoin').tap();
  await mode(guest).toBe('lobby');
  await expect(guest.locator('#lobbySeats')).toContainText('Anna');
  await expect(host.locator('#lobbySeats .slot.on')).toHaveCount(2);
  await measure(host, 'lobby');
  await measure(guest, 'lobby-guest');
  await beginOnline(host);
  await mode(guest).toBe('game');
  await host.locator('#thumbs [data-do=menu]').tap();
  await expect(guest.locator('#hold')).toBeVisible();
  await measure(guest, 'hold');
  await entry(host, 'pauseList', 'Settings').tap();
  await expect(host.locator('#settingsNote')).toContainText('Connection:');
  await measure(host, 'settings-online');
  await entry(host, 'settingsList', 'Latency: off').tap();
  await expect(entry(host, 'settingsList', 'Latency: on')).toBeVisible();
  await Promise.all([host, guest].map((p) => p.context().close()));
});

test('fullscreen turns to the side, and without fullscreen it says what to do', async ({ page }) => {
  await page.addInitScript(() => {
    (Element.prototype as any).requestFullscreen = async () => { (window as any).full = true; };
    (ScreenOrientation.prototype as any).lock = async (to: string) => { (window as any).turned = to; };
  });
  const press = async () => {
    await entry(page, 'titleList', 'Settings').tap();
    await entry(page, 'settingsList', 'Fullscreen').tap();
  };
  await open(page);
  await press();
  await expect.poll(() => page.evaluate(() => [(window as any).full, (window as any).turned])).toEqual([true, 'landscape']);
  await page.addInitScript(() => { delete (Element.prototype as any).requestFullscreen; });
  await open(page);
  await press();
  await expect(page.locator('#toasts')).toContainText('Add to Home Screen');
});

test('the first game takes the whole screen once, and whoever has left it finds the way back in the pause menu', async ({ page }) => {
  await page.addInitScript(() => {
    let full: Element | null = null;
    const set = (e: Element | null) => { full = e; document.dispatchEvent(new Event('fullscreenchange')); };
    (window as any).asked = 0;
    Object.defineProperty(document, 'fullscreenElement', { get: () => full });
    (Element.prototype as any).requestFullscreen = async function (this: Element) { (window as any).asked++; set(this); };
    (window as any).leaveFull = () => set(null);
  });
  const asked = () => page.evaluate(() => (window as any).asked as number), button = entry(page, 'pauseList', 'Fullscreen');
  await open(page);
  await join(page);
  expect(await asked()).toBe(0);
  await entry(page, 'setupList', 'Go').tap();
  await mode(page).toBe('game');
  expect(await asked()).toBe(1);
  const menu = page.locator('#thumbs [data-do=menu]');
  await menu.tap();
  await mode(page).toBe('pause');
  await expect(entry(page, 'pauseList', 'Resume')).toBeVisible();
  await expect(button).toHaveCount(0);
  // Left, as by the back gesture: going on asks for nothing, the button does
  await page.evaluate(() => (window as any).leaveFull());
  await expect(button).toBeVisible();
  await measure(page, 'pause-bar');
  // More entries there never are
  await expect(page.locator('#pauseList button')).toHaveCount(6);
  for (const [width, height] of [[832, 384], [832, 300]] as const) {
    await page.setViewportSize({ width, height });
    await frames(page);
    expect.soft(await atAGlance(page, false), `six entries at ${width} x ${height}`).toEqual([]);
  }
  await entry(page, 'pauseList', 'Resume').tap();
  await mode(page).toBe('game');
  expect(await asked()).toBe(1);
  await openShop(page);
  await page.locator('#shopMenu').tap();
  await button.tap();
  expect(await asked()).toBe(2);
  await expect(button).toHaveCount(0);
  await mode(page).toBe('pause');
});

for (const pads of [1, 3]) {
  test(`${pads + 1} players at one phone: in the shop every button stays in the window`, async ({ page }) => {
    await fakePads(page);
    await open(page);
    await join(page);
    await page.evaluate((n) => { (window as any).padCount = n; }, pads);
    for (let i = 0; i < pads; i++) await press(page, i, 0);
    await expect(page.locator('#slots .slot.on')).toHaveCount(pads + 1);
    for (let i = 0; i < pads; i++) await press(page, i, 0);
    await entry(page, 'setupList', 'Waiting for').tap(); // the last one, so it begins
    await mode(page).toBe('game');
    await openShop(page);
    await expect(page.locator('.col')).toHaveCount(pads + 1);
    for (const [width, height] of [[740, 360], [832, 384], [900, 420], ...LOW] as const) {
      await page.setViewportSize({ width, height });
      await frames(page);
      // Fingers only use their own column, the first one
      const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.col:first-child :is(.foot, .deal, .hp) button, #shopMenu')].filter((e) => e.checkVisibility()).flatMap((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5 ? [`${e.innerText.slice(0, 12)} ${Math.round(r.width)} x ${Math.round(r.height)}`] : []; }));
      expect.soft([...await alwaysThere(page), ...small], `${width} x ${height}`).toEqual([]);
    }
  });
}

for (const lang of ['en', 'de']) test(`one player at a phone and others elsewhere, as in a visit: the line with the others leaves every button in the window, also with the question which form (${lang})`, async ({ page }) => {
  await open(page, `/?seed=5&lang=${lang}`);
  await join(page);
  // Bots are not at this screen either, so they stand in that line
  for (let n = 1; n <= 2; n++) { await page.locator('#slots [data-do="add"]').first().tap(); await expect(page.locator('#slots .slot.on')).toHaveCount(n + 1); }
  await page.evaluate(() => document.body.classList.add('visit'));
  await page.locator('#setupList button').first().tap();
  await mode(page).toBe('game');
  await openShop(page);
  await expect(page.locator('#shopTeam span')).toHaveCount(2);
  for (const [width, height] of [[667, 375], [740, 360], [780, 360], [844, 384], [844, 390], ...LOW] as const) {
    await page.setViewportSize({ width, height });
    await frames(page, 4);
    expect.soft([...await alwaysThere(page), ...await problems(page)], `${width} x ${height}`).toEqual([]);
  }
  // All eight forms to choose from. The first line of both has to be in sight, the numbers may go on below.
  for (const [id, tier] of [['pistol', 1], ['sword', 1], ['bow', 1], ['wand', 1], ['pistol', 2], ['sword', 2], ['bow', 2], ['wand', 2]] as const) {
    await page.setViewportSize(PHONE.viewport);
    await page.evaluate(([what, n]) => { (window as any).__ROTBOX__.sim.players[0].weapons[0] = { id: what, tier: n, xp: 1e4 }; }, [id, tier] as const);
    const own = page.locator('[data-gear="0"]');
    await own.tap(); await own.tap();
    await expect(page.locator('.forms-two')).toBeVisible();
    for (const [width, height] of [[390, 844], [667, 375], [740, 360], [780, 360], [844, 390], ...LOW] as const) {
      await page.setViewportSize({ width, height });
      await frames(page, 4);
      const cutOff = () => [...document.querySelectorAll<HTMLElement>('.forms-two :is(button, b, .purpose, .does, .long, .pair > *)')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => `cut off: ${e.textContent}`);
      const lost = await page.evaluate(cutOff);
      const names = await page.evaluate(() => { document.querySelector('.page')!.scrollTop = 0; return [...document.querySelectorAll('.forms-two:not(.exact) :is(.purpose, canvas, .does), .forms-two b:not(.pair b)')].filter((e) => e.getBoundingClientRect().bottom > document.querySelector('.page')!.getBoundingClientRect().bottom).map((e) => `below the edge: ${e.textContent}`); });
      expect.soft([...lost, ...names, ...await alwaysThere(page), ...await problems(page)], `${id} ${tier} at ${width} x ${height}`).toEqual([]);
      await shot(page, `visit-forms-${lang}-${id}${tier}-${width}x${height}`);
      // And the same with everything about both
      await page.locator('[data-details]').tap();
      await expect(page.locator('.forms-two')).toHaveClass(/exact/);
      expect.soft([...await page.evaluate(cutOff), ...await alwaysThere(page), ...await problems(page)], `${id} ${tier} in detail at ${width} x ${height}`).toEqual([]);
      await page.locator('[data-details]').tap();
    }
    await page.locator('[data-keep]').tap();
  }
});

test('can be installed: manifest and icons are there', async ({ page, request }) => {
  await open(page);
  const file = await request.get('/manifest.json');
  expect(file.headers()['content-type']).toContain('json');
  const { icons, display, orientation } = await file.json();
  expect([display, orientation]).toEqual(['fullscreen', 'landscape']);
  const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  for (const { src, sizes } of [...icons, { src: touch, sizes: '180x180' }]) {
    expect((await request.get(src)).headers()['content-type']).toBe('image/png');
    expect(await page.evaluate(async (url) => { const i = new Image(); i.src = url; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, src)).toBe(sizes);
  }
});
