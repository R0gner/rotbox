import { expect, test, type Page } from '@playwright/test';
import { createOnline, fakePads, frames, go, press, seats, startLocal, state } from './helpers';

/** The back gesture of phones, the back button of browsers and the button that closes a menu. */
/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel', timeout: 90_000 });
const PHONE = { hasTouch: true, isMobile: true, viewport: { width: 832, height: 384 } };
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const entry = (page: Page, list: string, text: string) => page.locator(`#${list} button`, { hasText: text });
/** There is a page before the game, as after following a link */
async function open(page: Page, path = '/?seed=5'): Promise<void> {
  await page.goto('/manifest.json');
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
}
const back = async (page: Page, to: string) => { await page.goBack({ waitUntil: 'commit' }); await mode(page).toBe(to); await frames(page); };
const length = (page: Page) => page.evaluate(() => history.length);
const leftFor = (page: Page) => expect.poll(() => page.url()).toContain('manifest.json');
/** Every menu below another one: its list, what stands on the entry, and what that opens. One step back leads up again. */
type Below = readonly [list: string, text: string, name: string, below?: readonly Below[]];
const MENUS: readonly Below[] = [
  ['titleList', 'Play', 'setup'],
  ['titleList', 'Online', 'online', [['onlineList', 'Join with a code', 'code'], ['onlineList', 'Create a game', 'connecting']]],
  ['titleList', 'Settings', 'settings', [
    ['settingsList', 'Controls', 'steering', [['steeringList', 'Change keys', 'controls'], ['steeringList', 'Touch controls', 'touch', [['touchList', 'Arrange buttons', 'arrange']]], ['steeringList', 'Test controllers', 'pads']]],
    ['settingsList', 'Sound', 'sound'], ['settingsList', 'Graphics', 'graphics'],
  ]],
  ['titleCorners', 'Dev', 'dev', [['devList', 'Sound lab', 'soundlab'], ['devList', 'Catalog', 'catalogue']]],
];
/** Into every one of them and back to where it came from */
async function through(menus: readonly Below[], from: string, enter: (list: string, text: string, name: string) => Promise<void>, leave: (to: string) => Promise<void>): Promise<void> {
  for (const [list, text, name, below = []] of menus) {
    await enter(list, text, name);
    await through(below, name, enter, leave);
    await leave(from);
  }
}
const tapTo = async (page: Page, list: string, text: string, to: string) => { await entry(page, list, text).tap(); await mode(page).toBe(to); };
/** Something lies neither below the button nor beyond the window */
const covered = (page: Page) => page.evaluate(() => {
  const b = document.getElementById('close')!, r = b.getBoundingClientRect(), found: string[] = [];
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) found.push('outside');
  if (document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)?.closest('#close') !== b) found.push('something is on top');
  if (!b.getAttribute('aria-label')) found.push('no label');
  const shown = [...document.querySelectorAll<HTMLElement>('.screen *')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && (e.matches('button, input, h2, h3') || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())));
  for (const e of shown) {
    const q = e.getBoundingClientRect(), box = e.closest('.list, .entries, .cards')?.getBoundingClientRect();
    if (q.width && q.right > r.left + 1 && q.left < r.right - 1 && Math.min(q.bottom, box?.bottom ?? 1e5) > r.top + 1 && Math.max(q.top, box?.top ?? 0) < r.bottom - 1) found.push(`covers ${e.tagName} ${e.className} ${e.textContent!.slice(0, 20)}`);
  }
  return found;
});

test.describe('by touch', () => {
  test.use(PHONE);

  test('one step back in every menu, the button in the corner does the same', async ({ page }) => {
    await page.routeWebSocket('**/ws', () => {}); // never answers
    await open(page);
    for (const how of ['gesture', 'button'] as const) {
      const leave = async (to: string) => {
        if (how === 'gesture') { await back(page, to); return; }
        for (const [width, height] of [[740, 360], [390, 844], [832, 384]] as const) {
          await page.setViewportSize({ width, height });
          await frames(page);
          expect.soft(await covered(page), `${(await state(page)).mode} at ${width}`).toEqual([]);
        }
        const b = (await page.locator('#close').boundingBox())!;
        expect.soft([b.width, b.height]).toEqual([48, 44]);
        await page.locator('#close').tap();
        await mode(page).toBe(to);
      };
      await through(MENUS, 'title', (list, text, name) => tapTo(page, list, text, name), leave);
    }
  });

  test('in a game: fight, pause, settings and shop, and the history does not grow', async ({ page }) => {
    await open(page);
    await startLocal(page);
    const long = await length(page);
    for (let i = 0; i < 3; i++) {
      await back(page, 'pause');
      await tapTo(page, 'pauseList', 'Settings', 'settings');
      await back(page, 'pause');
      await back(page, 'game');
    }
    await page.evaluate(() => (window as any).__ROTBOX__.sim.openShop());
    await mode(page).toBe('shop');
    await back(page, 'pause');
    await back(page, 'shop');
    expect(await length(page)).toBe(long);
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await page.touchscreen.tap(400, 5);
    expect(await length(page)).toBe(long);
  });

  test('on the title it asks: stay, a second step back, and quit', async ({ page }) => {
    await open(page);
    await page.touchscreen.tap(400, 380);
    await back(page, 'ask');
    await expect(page.locator('#ask')).toContainText('Quit Rotbox?');
    expect(await covered(page)).toEqual([]);
    await entry(page, 'askList', 'Stay').tap();
    await mode(page).toBe('title');
    await back(page, 'ask');
    await page.goBack({ waitUntil: 'commit' });
    await leftFor(page);
    await open(page);
    await page.touchscreen.tap(400, 380);
    await back(page, 'ask');
    await entry(page, 'askList', 'Quit').tap();
    await leftFor(page);
  });

  test('where the page may not close itself it says how to go on', async ({ page }) => {
    await page.addInitScript(() => { window.close = () => {}; History.prototype.back = () => {}; });
    await open(page);
    await page.touchscreen.tap(400, 380);
    await back(page, 'ask');
    await entry(page, 'askList', 'Quit').tap();
    await expect(page.locator('#ask')).toContainText('Go back once more');
    await expect(page.locator('#askList button')).toHaveCount(1);
    await page.touchscreen.tap(400, 5); // sets no new guard
    await page.goBack({ waitUntil: 'commit' });
    await leftFor(page);
  });

  test('what lies on top closes first: a held explanation, a name, the panels of the lab', async ({ page }) => {
    await open(page);
    await seats(page);
    const picture = (await page.locator('#slots .slot.on [data-info]').first().boundingBox())!, cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: picture.x + picture.width / 2, y: picture.y + picture.height / 2 }] });
    await expect(page.locator('#info')).toBeVisible();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await back(page, 'setup');
    await expect(page.locator('#info')).toBeHidden();
    await page.waitForTimeout(800); // until then a tap belongs to the explanation
    await page.locator('#slots .name').tap();
    await expect(page.locator('#slots .name')).toBeFocused();
    await back(page, 'setup');
    await expect(page.locator('#slots .name')).not.toBeFocused();
    await back(page, 'title');
    await go(page, 'Dev', 'Lab');
    await mode(page).toBe('game');
    await page.locator('#thumbs [data-do=panels]').tap();
    await expect(page.locator('#lab')).toBeVisible();
    await back(page, 'game');
    await expect(page.locator('#lab')).toBeHidden();
    await back(page, 'pause');
  });

  test('without a touch in between a CloseWatcher takes the gesture, and lets go on the question', async ({ page }) => {
    await page.addInitScript(() => {
      const open: any[] = ((window as any).watchers = []);
      (window as any).CloseWatcher = class { onclose: any = null; constructor() { open.push(this); } destroy() { open.splice(open.indexOf(this), 1); } };
      (window as any).gesture = () => { const w = open.pop(); w?.onclose(); return !!w; };
    });
    const gesture = () => page.evaluate(() => (window as any).gesture()) as Promise<boolean>;
    await open(page);
    expect(await gesture()).toBe(true);
    await mode(page).toBe('ask');
    expect(await gesture()).toBe(false); // the browser would leave now
    await entry(page, 'askList', 'Stay').tap();
    await tapTo(page, 'titleList', 'Settings', 'settings');
    await tapTo(page, 'settingsList', 'Graphics', 'graphics');
    for (const to of ['settings', 'title', 'ask']) { expect(await gesture()).toBe(true); await mode(page).toBe(to); }
    await page.goBack({ waitUntil: 'commit' });
    await leftFor(page);
  });
});

test.describe('at a computer', () => {
  test('back closes menus, Escape does as before, and nobody is held who has not used the page', async ({ page }) => {
    await open(page);
    await entry(page, 'titleList', 'Settings').click();
    await entry(page, 'settingsList', 'Sound').click();
    await back(page, 'settings');
    await page.keyboard.press('Escape', { delay: 60 });
    await mode(page).toBe('title');
    await back(page, 'ask');
    await page.keyboard.press('Escape', { delay: 60 });
    await mode(page).toBe('title');
    await back(page, 'ask');
    await page.keyboard.press('ArrowDown', { delay: 60 });
    await expect(page.locator('#askList .cur')).toHaveText('Quit');
    await page.keyboard.press('Enter', { delay: 60 });
    await leftFor(page);
    await open(page);
    await page.goBack({ waitUntil: 'commit' });
    await leftFor(page);
  });

  test('the button closes by mouse in every menu and covers nothing', async ({ page }) => {
    await page.routeWebSocket('**/ws', () => {});
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page);
    const visit = async (list: string, text: string, name: string) => { await entry(page, list, text).click(); await mode(page).toBe(name); };
    const close = async (to: string) => { await frames(page); expect.soft(await covered(page), (await state(page)).mode).toEqual([]); await page.locator('#close').click(); await mode(page).toBe(to); };
    const noTouch = (all: readonly Below[]): Below[] => all.filter(([, , name]) => name !== 'touch').map(([list, text, name, below]) => [list, text, name, below && noTouch(below)]);
    await through(noTouch(MENUS), 'title', visit, close);
    await expect(page.locator('#close')).toBeHidden();
  });

  test('a controller answers the question', async ({ page }) => {
    await fakePads(page, 1);
    await open(page);
    await page.mouse.click(5, 5);
    await back(page, 'ask');
    await press(page, 0, 1);
    await mode(page).toBe('title');
    await page.mouse.click(5, 5);
    await back(page, 'ask');
    await press(page, 0, 13);
    await press(page, 0, 0).catch(() => {}); // the page is gone before the button is up
    await leftFor(page);
  });

  test('online: the code stays in the address, with others there it asks before leaving', async ({ page, browser }) => {
    await open(page, '/');
    await createOnline(page);
    const { code } = await state(page), guest = await (await browser.newContext()).newPage();
    await open(guest, `/#${code}`);
    await expect(entry(guest, 'onlineList', code)).toHaveClass(/cur/); // one press is enough
    await guest.mouse.click(5, 5);
    await back(guest, 'title');
    await back(guest, 'ask');
    await guest.keyboard.press('Escape', { delay: 60 });
    expect(guest.url()).toContain(`#${code}`);
    await go(guest, 'Online', code);
    await mode(guest).toBe('lobby');
    await expect(page.locator('#lobbySeats .slot.on')).toHaveCount(2);
    await back(page, 'ask');
    await expect(page.locator('#ask')).toContainText('Leave the online game?');
    await back(page, 'lobby');
    expect(page.url()).toContain(`#${code}`);
    await entry(page, 'lobbyList', 'Start game').click();
    // Either of them may be the first to hear of it, and a step back in the lobby is another one
    for (const p of [guest, page]) await mode(p).toBe('game');
    await back(page, 'pause');
    expect(page.url()).toContain(`#${code}`);
    await back(page, 'game');
    // Another code typed into the address is taken, and going back still works
    await guest.context().close();
    await back(page, 'pause');
    await entry(page, 'pauseList', 'Leave game').click();
    await mode(page).toBe('title');
    expect(page.url()).not.toContain('#');
    await page.evaluate(() => { location.hash = 'ABCD'; });
    await expect(entry(page, 'onlineList', 'ABCD')).toBeVisible();
    await back(page, 'title');
    await back(page, 'ask');
    expect(page.url()).toContain('#ABCD');
    await page.goBack({ waitUntil: 'commit' });
    await leftFor(page);
  });
});
