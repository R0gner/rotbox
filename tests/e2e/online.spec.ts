import { expect, test, type Browser, type Page } from '@playwright/test';
import { createOnline, fakePads, frames, joinOnline, press, shot, state, stick } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
async function open(browser: Browser, path = '/', pads = 0): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 }); // up to three pages share a slow machine
  return page;
}
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
test.beforeEach(() => { errors = []; });
test.afterEach(async ({ browser }) => { expect(errors).toEqual([]); for (const c of browser.contexts()) await c.close(); });

test('two players at one screen, one with a code, one with a link into the running game', async ({ browser }) => {
  const a = await open(browser, '/', 2);
  await createOnline(a, 2);
  await expect(a.locator('#lobbyCode')).toHaveText(/^[A-Z]{4}$/);
  const code = (await a.locator('#lobbyCode').textContent())!;

  const b = await open(browser);
  await joinOnline(b);
  await b.keyboard.type(code.toLowerCase());
  await expect(b.locator('#codeBoxes')).toHaveText(code);
  await b.keyboard.press('Enter');
  await mode(b).toBe('lobby');
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(3);
  // Names reach the others right away and are never treated as HTML
  await b.locator('#lobbySeats .name').fill('<i>Bo</i>');
  await b.keyboard.press('Enter');
  await expect(a.locator('#lobbySeats .slot').nth(2).locator('b').first()).toHaveText('<i>Bo</i>');
  // Everybody sees what the others play with
  await expect(a.locator('#lobbySeats .slot').nth(2).locator('.device')).toHaveText('Keyboard');
  await expect(b.locator('#lobbySeats .slot').first().locator('.device')).toHaveText('Controller');
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(3);
  await shot(a, 'lobby');
  // Loaded before the game starts, nobody defends the team meanwhile
  const c = await open(browser, `/#${code}`);
  await expect(c.locator('#onlineList [data-i="1"]')).toContainText(code);

  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  expect((await state(a)).own).toEqual([0, 1]);
  expect((await state(b)).own).toEqual([2]);
  await expect(a.locator('#players .pl.far b')).toHaveText('<i>Bo</i>');

  // A fourth player joins the running game through the link
  await joinOnline(c);
  await mode(c).toBe('game');
  expect((await state(c)).own).toEqual([3]);
  await expect(a.locator('#players .pl')).toHaveCount(4);
  await expect(a.locator('#players .pl.far')).toHaveCount(2);
  await shot(a, 'online');
  await shot(c, 'online-guest');
});

test('everybody sees everybody move and shoot', async ({ browser }) => {
  const a = await open(browser, '/', 2);
  await createOnline(a, 2);
  const b = await open(browser, `/#${(await state(a)).code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(3);
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');

  const before = await state(b);
  await stick(a, 0, -1, 0); await stick(a, 1, 0, -1);
  await b.keyboard.down('KeyD');
  await expect.poll(async () => before.players[0].x - (await state(b)).players[0].x).toBeGreaterThan(60);
  await expect.poll(async () => before.players[1].y - (await state(b)).players[1].y).toBeGreaterThan(60);
  await expect.poll(async () => (await state(a)).players[2].x - before.players[2].x).toBeGreaterThan(60);
  await stick(a, 0, 0, 0); await stick(a, 1, 0, 0);
  await b.keyboard.up('KeyD');
  // The map is random. Shoot back across the middle, which is always clear, otherwise a wall close by can swallow every bullet between two checks
  await b.keyboard.press('KeyA', { delay: 60 });
  await b.keyboard.down('KeyJ');
  await expect.poll(async () => (await state(a)).bullets, { intervals: [70] }).toBeGreaterThan(0);
  await b.keyboard.up('KeyJ');
  // Now they stand still. How long it takes until both show that depends on the machine.
  await expect.poll(async () => {
    const [sa, sb] = [await state(a), await state(b)];
    return Math.max(...[0, 1, 2].map((i) => Math.hypot(sa.players[i].x - sb.players[i].x, sa.players[i].y - sb.players[i].y)));
  }, { timeout: 15_000 }).toBeLessThan(6);
});

test('the creator leaves, the others play on with bots, and somebody returns with the same code', async ({ browser }) => {
  // All browsers are open before the game starts: nobody defends the team here, on a slow machine it would be dead by the time one has loaded
  const a = await open(browser, '/', 2);
  await createOnline(a, 2);
  await expect(a.locator('#lobbyCode')).toHaveText(/^[A-Z]{4}$/);
  const link = `/#${await a.locator('#lobbyCode').textContent()}`;
  const [b, c, d] = await Promise.all([open(browser, link), open(browser, link), open(browser, link)]);
  for (const p of [b, c]) { await joinOnline(p); await mode(p).toBe('lobby'); }
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(4);
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b, c]) await mode(p).toBe('game');

  // The creator closes the browser: the others play on, a bot takes over
  await a.context().close();
  await expect.poll(async () => (await state(b)).bots).toEqual([0, 1]);
  const time = (await state(b)).time;
  await expect.poll(async () => (await state(b)).time).toBeGreaterThan(time + 1);

  // Somebody returns with the same code and gets one of these characters back
  await joinOnline(d);
  await mode(d).toBe('game');
  expect((await state(d)).own).toEqual([0]);
  await expect.poll(async () => (await state(b)).bots).toEqual([1]);
});

const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const hold = (page: Page) => page.locator('#hold'), time = async (page: Page) => (await state(page)).time;
const runs = async (page: Page) => { const t = await time(page); await expect.poll(() => time(page)).toBeGreaterThan(t + 0.3); };
const stands = async (page: Page) => { await frames(page, 15); const t = await time(page); await page.waitForTimeout(500); expect(await time(page)).toBe(t); };
/** Two browsers in a running game, the first belongs to Ann */
async function annAndGuest(browser: Browser): Promise<[a: Page, b: Page]> {
  const a = await open(browser);
  await createOnline(a);
  await a.locator('#lobbySeats .name').fill('<i>Ann</i>');
  await a.keyboard.press('Enter');
  const b = await open(browser, `/#${(await state(a)).code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) { await mode(p).toBe('game'); await runs(p); }
  return [a, b];
}

test('a menu pauses the game for everybody, that player continues it, after a countdown', async ({ browser }) => {
  const [a, b] = await annAndGuest(browser);
  await tap(a, 'Escape');
  await expect(a.locator('#pause .whose')).toHaveText(/^Paused for everybody\. The game goes on when you continue\. The others can do so in 0:\d\d\.$/);
  await expect(hold(b).locator('h2')).toHaveText('Paused by <i>Ann</i>');
  await expect(hold(a)).toBeHidden();
  await mode(b).toBe('game');
  await stands(b);
  await shot(a, 'online-pause-own');
  await shot(b, 'online-pause-others');

  // The own menu can be used meanwhile, closing it does not continue the game
  await tap(b, 'Escape');
  await mode(b).toBe('pause');
  await expect(b.locator('#pause .whose')).toHaveText(/^Paused by <i>Ann<\/i>\. Close your menu and wait\. You can continue in 0:\d\d\.$/);
  await expect(hold(b)).toBeHidden();
  await shot(b, 'online-pause-menu');
  await tap(b, 'Escape');
  await mode(b).toBe('game');
  await expect(hold(b)).toContainText('Paused by');
  await stands(b);

  // A menu that is still open after the countdown closes by itself
  await tap(b, 'Escape');
  await b.locator('#pauseList button', { hasText: 'Settings' }).click();
  await mode(b).toBe('settings');
  await tap(a, 'Escape');
  await mode(a).toBe('game');
  for (const p of [a, b]) await expect(hold(p).locator('b')).toHaveText(/[123]/);
  await shot(a, 'online-countdown');
  await shot(b, 'online-countdown-menu');
  await mode(b).toBe('settings');
  await mode(b).toBe('game');
  for (const p of [a, b]) { await expect(hold(p)).toBeHidden(); await runs(p); }
});

test('opening a menu during the countdown takes over the pause, leaving does not leave the others waiting', async ({ browser }) => {
  const [a, b] = await annAndGuest(browser);
  await tap(a, 'Escape');
  await expect(hold(b)).toContainText('Paused by');
  await tap(a, 'Escape');
  await expect(hold(b).locator('b')).toHaveText(/[123]/);
  await tap(b, 'Escape');
  await expect(hold(a)).toContainText('Paused by Player 2');
  await expect(b.locator('#pause .whose')).toContainText('Paused for everybody');
  await stands(a);
  // Leaving instead of continuing does not leave the others waiting
  await b.locator('#pauseList button', { hasText: 'Leave game' }).click();
  await mode(b).toBe('title');
  await expect(hold(b)).toBeHidden();
  await runs(a);
});

test('a forgotten pause can be ended by anybody else, with a key, a controller or a click', async ({ browser }) => {
  test.setTimeout(300_000); // against a published version it is a whole minute each time
  const later = { timeout: 75_000 };
  const go = (page: Page) => hold(page).locator('button');
  const waits = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.net.pause?.wait ?? -1);
  const a = await open(browser, '/', 1);
  await createOnline(a);
  await press(a, 0, 0);
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(2);
  const b = await open(browser, `/?lang=de#${(await state(a)).code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await b.locator('#lobbySeats .name').fill('Anna');
  await b.keyboard.press('Enter');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');

  // Too early: the key does nothing. Below the menu as well as in it.
  await tap(a, 'Escape');
  await a.locator('#pauseList button', { hasText: 'Settings' }).click();
  await expect(hold(b)).toContainText(/Weiter in 0:\d\d möglich\./);
  await expect(go(b)).toHaveCount(0);
  await shot(b, 'pause-before');
  await tap(b, 'Space');
  expect(await waits(b)).toBeGreaterThan(0);
  await expect(hold(b)).not.toHaveClass(/count/);
  await expect(go(b)).toHaveText('Leertaste Fortsetzen', later);
  await expect(a.locator('#settings .whose')).toContainText('The others can do so now, too. A Continue');
  await shot(b, 'pause-after');
  await tap(b, 'Space');
  await expect(hold(a).locator('b')).toHaveText(/[123]/);
  await mode(a).toBe('game'); // the menu has gone before the countdown is over
  await expect(hold(a).locator('b')).toHaveText(/[123]/);
  await expect(a.locator('#toasts')).toContainText('Anna continued the game');
  await tap(a, 'Escape'); // meant for the menu that has just closed
  for (const p of [a, b]) { await expect(hold(p)).toBeHidden(); await mode(p).toBe('game'); }
  const time = (await state(b)).time;
  await expect.poll(async () => (await state(b)).time).toBeGreaterThan(time + 0.3);

  // The second player of the same screen, by controller. Until Player 1 may pause again the other one does: nobody fights,
  // the team would not live that long. Taking over in the countdown lets no time pass at all.
  await tap(b, 'Escape');
  await expect(hold(a)).toContainText('Paused by Anna');
  await a.waitForTimeout(6000);
  await tap(b, 'Escape');
  await expect(hold(a).locator('b')).toHaveText(/[123]/);
  await tap(a, 'Escape');
  await expect(a.locator('#pause .whose')).toContainText('The others can do so in 0:');
  await expect(a.locator('#pause .whose kbd')).toHaveText('A', later);
  await press(a, 0, 0);
  await mode(a).toBe('game');
  await expect(a.locator('#toasts')).toContainText('Player 2 continued the game');
  for (const p of [a, b]) await expect(hold(p)).toBeHidden();

  // And by click
  await b.waitForTimeout(500);
  await tap(b, 'Escape');
  await mode(b).toBe('pause');
  await expect(go(a)).toHaveText('Space A Continue', later);
  await go(a).click();
  await mode(b).toBe('game');
  await expect(b.locator('#toasts')).toContainText('Spieler 1 hat das Spiel fortgesetzt');
});

test('a guest sees the statistics of the last round', async ({ browser }) => {
  test.setTimeout(180_000);
  const a = await open(browser);
  await createOnline(a);
  const b = await open(browser, `/?bot=1#${(await state(a)).code}`); // plays by itself
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(2);
  await a.locator('#lobbyList [data-i="0"]').click();
  await mode(b).toBe('game');
  // The first wave has to be won for real, nobody can reach into the server
  await expect.poll(async () => (await state(b)).phase, { timeout: 150_000 }).toBe('shop');
  await b.locator('[data-page="round"]').click();
  await expect(b.locator('.line:has(.share)').first()).toContainText('%');
  const damage = await b.evaluate(() => { const r = (window as any).__ROTBOX__; return Object.values(r.sim.players[r.net.own[0]].last.by).reduce((n: number, x: any) => n + x.damage, 0); });
  expect(damage).toBeGreaterThan(20);
  await expect(b.locator('.big b').first()).toHaveText(Math.round(damage).toLocaleString('en-US'));
  await shot(b, 'online-round');
});

test('unknown code shows an error and returns to the menu', async ({ browser }) => {
  const p = await open(browser, '/#ZZZZ');
  await joinOnline(p);
  await expect(p.locator('#toasts')).toContainText('no game with this code');
  await mode(p).toBe('online');
});

test('the code can be entered with a controller, the lobby takes more local players', async ({ browser }) => {
  const a = await open(browser);
  await createOnline(a);
  const code = (await state(a)).code, letters = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const b = await open(browser, '/', 2);
  await joinOnline(b, 0);
  // Three rows of eight letters, one below the other: the first one is selected
  const push = async (button: number, n: number) => { for (let k = 0; k < n; k++) await press(b, 0, button); };
  // At the edges it goes on at the other side
  const at = b.locator('#code button.cur');
  await push(14, 1); await expect(at).toHaveText('H');
  await push(15, 1); await expect(at).toHaveText('A');
  await push(12, 1); await expect(at).toHaveId('codeBack');
  await push(13, 1); await expect(at).toHaveText('D'); // that one is in the middle
  await push(14, 3); await expect(at).toHaveText('A');
  let [x, y] = [0, 0];
  for (const c of code) {
    const i = letters.indexOf(c), to = [i % 8, Math.floor(i / 8)] as const;
    // The last row is a letter shorter: sideways in the first one
    await push(12, y); await push(to[0] > x ? 15 : 14, Math.abs(to[0] - x)); await push(13, to[1]);
    [x, y] = to;
    await expect(b.locator('#codeKeys .cur')).toHaveText(c);
    await press(b, 0, 0);
  }
  await expect(b.locator('#codeBoxes')).toHaveText(code);
  await press(b, 0, 0);
  await mode(b).toBe('lobby');
  await press(b, 1, 0); // second controller joins in the lobby
  await expect(a.locator('#lobbySeats .slot.on')).toHaveCount(3);
  await expect.poll(async () => (await state(b)).own).toEqual([1, 2]);
  // The first one leaves, the second one stays. One press alone only asks.
  await press(b, 0, 2);
  await expect(b.locator('#lobbySeats .leaving')).toHaveCount(1);
  expect((await state(b)).own).toEqual([1, 2]);
  await press(b, 0, 3);
  await expect.poll(async () => (await state(b)).own).toEqual([2]);
});

test('playing over a slow line keeps the own player steady', async ({ browser }) => {
  const a = await open(browser, '/?lag=150&bot=1');
  await mode(a).toBe('game');
  await a.goto('/?lag=150');
  await expect(a.locator('body')).toHaveClass(/loaded/);
  await createOnline(a);
  await a.locator('#lobbyList [data-i="0"]').click();
  await mode(a).toBe('game');
  await a.waitForTimeout(800);
  const x = (await state(a)).players[0].x;
  await a.keyboard.down('KeyD');
  await a.waitForTimeout(110);
  expect((await state(a)).players[0].x).toBeGreaterThan(x + 4); // moves before the server can have answered
  await a.waitForTimeout(900);
  await a.keyboard.up('KeyD');
  expect((await state(a)).correction).toBeLessThan(6);
  expect(await a.evaluate(() => (window as any).__ROTBOX__.net.rtt)).toBeGreaterThan(0.12);
  expect(await a.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('server');
});

test('LAN host uses WebRTC with ultra-low latency and elects a stronger device in the lobby', async ({ browser }) => {
  const weak = await open(browser, '/?hostScore=10');
  await createOnline(weak);
  const code = (await state(weak)).code;
  expect(await weak.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-host');

  // Stronger device joins the lobby and automatically takes over hosting on the LAN
  const strong = await open(browser, `/?hostScore=120#${code}`);
  await joinOnline(strong);
  await mode(strong).toBe('lobby');
  await expect.poll(() => strong.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-host');
  await expect.poll(() => weak.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-peer');
  await expect(strong.locator('#lobbySeats .slot.on')).toHaveCount(2);
  await expect(weak.locator('#lobbySeats .slot.on')).toHaveCount(2);

  await strong.locator('#lobbyList [data-i="0"]').click();
  for (const p of [weak, strong]) await mode(p).toBe('game');

  // Peer plays directly over LAN WebRTC with ultra-low RTT
  const before = await state(strong);
  await weak.keyboard.down('KeyD');
  await expect.poll(async () => (await state(strong)).players[0].x - before.players[0].x).toBeGreaterThan(60);
  await weak.keyboard.up('KeyD');
  await expect.poll(() => weak.evaluate(() => (window as any).__ROTBOX__.net.rtt)).toBeLessThan(0.045);
  await expect.poll(() => strong.evaluate(() => (window as any).__ROTBOX__.net.rtt)).toBeLessThan(0.03);

  // If the strong host closes its browser, the remaining peer seamlessly becomes the new LAN host
  await strong.context().close();
  await expect.poll(() => weak.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-host');
  await expect.poll(async () => (await state(weak)).bots).toEqual([1]);
  const t0 = (await state(weak)).time;
  await expect.poll(async () => (await state(weak)).time).toBeGreaterThan(t0 + 0.8);
});

test('local host can be disabled in the online menu and latency display works', async ({ browser }) => {
  const a = await open(browser);
  await a.getByRole('button', { name: 'Dev' }).click();
  await a.getByRole('button', { name: 'Latency: off' }).click();
  await a.getByRole('button', { name: 'Back' }).click();
  await a.getByRole('button', { name: 'Online' }).click();
  await a.getByRole('button', { name: 'Local host: on' }).click();
  await expect(a.getByRole('button', { name: 'Local host: off' })).toBeVisible();
  await a.locator('#onlineList [data-i="0"]').click();
  await mode(a).toBe('lobby');
  expect(await a.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('server');
  await a.locator('#lobbyList [data-i="0"]').click();
  await mode(a).toBe('game');
  await expect(a.locator('#debug')).toContainText(/^\d+ ms · Server$/);
});

test('backgrounded LAN host yields automatically to an active peer', async ({ browser }) => {
  const a = await open(browser, '/?hideMs=300');
  await createOnline(a);
  const code = (await state(a)).code;
  const b = await open(browser, `/#${code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  await expect.poll(() => a.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-host');
  await expect.poll(() => b.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-peer');

  // Simulate host tab going to the background: after 300 ms it yields hosting to b
  await a.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => b.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-host');
  await expect.poll(() => a.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-peer');
  const t0 = (await state(b)).time;
  await expect.poll(async () => (await state(b)).time).toBeGreaterThan(t0 + 0.6);
});

test('remote-only room without WebRTC migrates automatically to the backend server', async ({ browser }) => {
  const a = await open(browser);
  await createOnline(a);
  const code = (await state(a)).code;
  expect(await a.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('lan-host');

  // Peer cannot reach host via LAN WebRTC (?noRtc=1): room moves seamlessly to the server for both
  const b = await open(browser, `/?noRtc=1#${code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await expect.poll(() => a.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('server');
  await expect.poll(() => b.evaluate(() => (window as any).__ROTBOX__.net.transport)).toBe('server');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  const t0 = (await state(b)).time;
  await expect.poll(async () => (await state(b)).time).toBeGreaterThan(t0 + 0.5);
});
