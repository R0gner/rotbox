import { expect, test, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { beginByKey, createOnline, fakePads, frames, joinOnline, press, seats, shot, state } from './helpers';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await fakePads(page);
  // No ?seed: such runs are not saved, and this test reloads into its run
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

test('the ninja vanishes and shows up again', async ({ page }) => {
  const name = page.locator('#slots .slot.on strong');
  await page.keyboard.press('Space', { delay: 60 });
  await expect(name).toHaveText('All-Rounder');
  // To the left until it is the ninja's turn
  for (let i = 0; i < 20 && (await name.textContent()) !== 'Ninja'; i++) {
    await frames(page);
    const before = await name.textContent();
    await page.keyboard.press('KeyA', { delay: 60 });
    await expect(name).not.toHaveText(before!);
  }
  await expect(name).toHaveText('Ninja');
  await frames(page);
  await beginByKey(page);
  await expect.poll(async () => (await state(page)).mode).toBe('game');
  await frames(page);
  const left = page.locator('.cell .left').nth(0), vanished = () => page.evaluate(() => (window as unknown as { __ROTBOX__: { sim: { players: { vanish: number }[] } } }).__ROTBOX__.sim.players[0]!.vanish > 0);
  await page.keyboard.press('KeyQ', { delay: 60 });
  await expect.poll(vanished).toBe(true);
  await expect(left).toHaveText(/^\d\.\d s$/);
  await shot(page, 'vanished');
  // The same key ends it early
  await frames(page);
  await page.keyboard.press('KeyQ', { delay: 60 });
  await expect.poll(vanished).toBe(false);
  await expect(left).toHaveText('');
  await shot(page, 'appeared');
});

test('adrenaline shows on the panel of everybody it reaches, a friend played by the computer as well', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('rotbox.setup', JSON.stringify({ mode: 'waves', rounds: 3, bots: [{ char: 'tank', skill: 'easy' }] })));
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  const name = page.locator('#slots .slot.on:not(.bot) strong');
  await page.keyboard.press('Space', { delay: 60 });
  await expect(name).toHaveText('All-Rounder');
  await frames(page);
  for (const last of ['Livewire', 'Medic']) {
    await page.keyboard.press('KeyA', { delay: 60 });
    await expect(name).toHaveText(last);
    await frames(page);
  }
  await beginByKey(page);
  await expect.poll(async () => (await state(page)).mode).toBe('game');
  const chips = page.locator('#players .pl .rush');
  await expect(chips).toHaveCount(2);
  for (const i of [0, 1]) await expect(chips.nth(i)).toBeHidden();
  await page.evaluate(() => { const [p, o] = (window as unknown as { __ROTBOX__: { sim: { players: { x: number; y: number; px: number; py: number; abilities: { tier: number }[] }[] } } }).__ROTBOX__.sim.players; p!.abilities[1]!.tier = 4; o!.x = o!.px = p!.x + 60; o!.y = o!.py = p!.y; });
  await page.keyboard.press('KeyE', { delay: 60 });
  for (const i of [0, 1]) {
    await expect(chips.nth(i)).toBeVisible();
    await expect(chips.nth(i)).toHaveText(/^\d\.\d s$/);
    // It still blocks a killing blow
    await expect(chips.nth(i).locator('.sign')).toBeVisible();
  }
  await shot(page, 'adrenaline');
  for (const i of [0, 1]) await expect(chips.nth(i)).toBeHidden({ timeout: 9000 });
});

test('choose a character with keys and mouse, play it, and find it again after a reload', async ({ page }) => {
  const slot = page.locator('#slots .slot.on'), name = slot.locator('strong');
  await page.keyboard.press('Space', { delay: 60 });
  await expect(name).toHaveText('All-Rounder');
  await frames(page);
  await page.keyboard.press('KeyD', { delay: 60 });
  await expect(name).toHaveText('Acrobat');
  await frames(page);
  await page.keyboard.press('KeyA', { delay: 60 });
  await expect(name).toHaveText('All-Rounder');
  await slot.locator('[data-step="1"]').click();
  await expect(name).toHaveText('Acrobat');
  await shot(page, 'characters');

  await beginByKey(page);
  await expect.poll(async () => (await state(page)).mode).toBe('game');
  await frames(page);
  expect((await state(page)).players[0]).toMatchObject({ char: 'acrobat' });
  await page.keyboard.down('KeyD');
  await page.keyboard.press('KeyQ', { delay: 60 });
  await expect.poll(async () => (await state(page)).players[0].abilityCd[0]).toBeGreaterThan(0);
  await page.keyboard.up('KeyD');
  await shot(page, 'dive-roll');

  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  // The run comes back paused, with the same character
  expect((await state(page)).players[0]).toMatchObject({ char: 'acrobat' });
  await page.getByRole('button', { name: 'Main menu' }).click();
  await seats(page);
  await expect(name).toHaveText('Acrobat');
  // Also without a saved run
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.keyboard.press('Space', { delay: 60 });
  await expect(name).toHaveText('Acrobat');
});

/**
 * Every character on both pages of the first card: where card, arrows, page button and menu are, relative to the window,
 * and what does not fit into the body. All of it inside of the page, a click for each would take minutes.
 */
const everyCharacter = (page: Page) => page.evaluate(async () => {
  const places = new Set<string>(), wrong: string[] = [], names = new Set<string>();
  const card = () => document.querySelector<HTMLElement>('#slots .slot.on')!, find = (what: string) => card().querySelector<HTMLElement>(what)!;
  const rect = (e: Element) => e.getBoundingClientRect(), wait = async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); };
  const overlap = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
  for (const shows of ['.intro', '.exact']) {
    if (!find(shows)) { find('.turn').click(); await wait(); }
    for (let i = 0; i < 13; i++) {
      const who = `${find('strong').textContent} ${shows}`, body = find('.body'), room = rect(body);
      names.add(who);
      if (![...card().querySelectorAll('.face, .portrait, .exact')].some((e) => e.checkVisibility())) wrong.push(`${who}: nothing to see`);
      // The details scroll: the edge says so, and their end can be reached. Another character starts at the top.
      const text = card().querySelector<HTMLElement>('.exact');
      if (text) {
        if (text.scrollTop) wrong.push(`${who}: does not start at the top`);
        if (!text.classList.contains('more') || text.offsetWidth !== text.clientWidth) wrong.push(`${who}: no soft edge, or a scrollbar`);
        text.scrollTop = 1e5;
        await wait();
        const end = rect(find('.exact section:last-child'));
        if (find('.exact').classList.contains('more') || end.bottom > room.bottom + 1) wrong.push(`${who}: the end cannot be reached`);
      }
      if (!find(shows)) wrong.push(`${who}: the page has changed`);
      places.add(JSON.stringify([card(), find('[data-step="-1"]'), find('[data-step="1"]'), find('.turn'), document.querySelector('#setupList')!, document.querySelector('#setup h2')!].map((e) => { const r = rect(e); return [r.x, r.y, r.width, r.height]; })));
      if (body.scrollHeight > body.clientHeight || body.scrollWidth > body.clientWidth) wrong.push(`${who}: ${body.scrollWidth} x ${body.scrollHeight} in ${body.clientWidth} x ${body.clientHeight}`);
      // On a phone lying on its side the portrait stands outside of the page
      const rows = [...body.children].filter((e) => e.checkVisibility()).map(rect), parts = [...body.querySelectorAll('.intro > *, .things > div > span, .passive > *, .compared > span')].filter((e) => e.checkVisibility()).map(rect);
      for (const all of [rows, parts]) all.forEach((r, n) => {
        if (!r.width || r.left < room.left - 0.5 || r.right > room.right + 0.5 || r.top < room.top - 0.5 || r.bottom > room.bottom + 0.5) wrong.push(`${who}: part ${n} is cut off`);
        if (all.slice(n + 1).some((o) => overlap(r, o))) wrong.push(`${who}: part ${n} lies on another one`);
      });
      for (const e of card().querySelectorAll<HTMLElement>('header, .exact header b, strong, .turn, .hints, .things span, .compared, .exact')) if (e.scrollWidth > e.clientWidth + 1) wrong.push(`${who}: "${e.textContent}" is too long`);
      find('[data-step="1"]').click();
      await wait();
    }
  }
  return { places: [...places], wrong, seen: names.size };
});
/** The arena has texts of its own */
async function inArena(page: Page, at: string, finger = false): Promise<void> {
  const arena = page.locator('#setupList .modes').getByText('Arena');
  await (finger ? arena.tap() : arena.click());
  await expect(page.locator('#setupList .modes:not(.three) .on')).toHaveText('Arena');
  await frames(page);
  const { places, wrong } = await everyCharacter(page);
  expect.soft(wrong, `${at}, arena`).toEqual([]);
  expect.soft(places, `${at}, arena`).toHaveLength(1);
}
async function visit(browser: Browser, options: BrowserContextOptions, pads = 0): Promise<Page> {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page, pads);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
  return page;
}

test('nothing moves and everything fits, for every character on both pages', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const locale of ['en-US', 'de-DE']) for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720]] as const) {
    const at = `${locale} ${width} x ${height}`, page = await visit(browser, { locale, viewport: { width, height } });
    const menu = () => page.locator('#setupList').boundingBox(), cards = () => page.locator('#slots .slot').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    await page.keyboard.press('Space', { delay: 60 });
    await expect(page.locator('#slots .slot.on')).toHaveCount(1);
    await frames(page);
    const before = [await menu(), await cards()];
    await page.locator('#slots .add').first().click();
    await expect(page.locator('#slots .slot.bot')).toHaveCount(1);
    await frames(page);
    expect([await menu(), await cards()], `${at}: with a bot`).toEqual(before);
    const { places, wrong, seen } = await everyCharacter(page);
    expect.soft(wrong, at).toEqual([]);
    expect.soft(places, at).toHaveLength(1);
    expect(seen).toBe(26);
    expect.soft(await page.evaluate(() => ['slots', 'setupList'].map((id) => { const e = document.getElementById(id)!; return e.scrollHeight - e.clientHeight; })), `${at}: nothing to scroll`).toEqual([0, 0]);
    if (height === 720) await inArena(page, at);
    await page.context().close();
  }
});

test('nothing moves and everything fits on a phone, lying and upright', async ({ browser }) => {
  for (const [locale, width, height] of [['de-DE', 844, 390], ['en-US', 390, 844]] as const) {
    const page = await visit(browser, { locale, viewport: { width, height }, hasTouch: true, isMobile: true });
    await seats(page);
    await expect(page.locator('#slots .slot.on')).toHaveCount(1);
    await frames(page);
    const { places, wrong, seen } = await everyCharacter(page);
    expect.soft(wrong, `${width}`).toEqual([]);
    expect.soft(places, `${width}`).toHaveLength(1);
    expect(seen).toBe(26);
    // A finger turns the page, from its button at the end of the card, and the card stays where it is
    const turn = page.locator('#slots .turn');
    const exact = page.locator('#slots .exact'), open = await exact.count();
    await turn.tap();
    await expect(exact).toHaveCount(1 - open);
    const at = await turn.boundingBox();
    await turn.tap();
    await expect(exact).toHaveCount(open);
    expect(await turn.boundingBox()).toEqual(at);
    await inArena(page, `${width}`, true);
    await page.context().close();
  }
});

test('the page of a card is turned by mouse, keyboard and controller, and stays open for other characters', async ({ browser }) => {
  const page = await visit(browser, { locale: 'en-US' }, 1), LB = 4, RB = 5, R3 = 11, BACK = 8, UP = 12, RIGHT = 15;
  const pad = page.locator('#slots .slot').nth(0), own = page.locator('#slots .slot').nth(1), bot = page.locator('#slots .slot.bot');
  // The one at the keyboard, the one with the controller, who was first and leads, and the bot
  const details = async (...all: boolean[]) => { for (const [i, open] of all.entries()) await expect([own, pad, bot][i]!.locator('.exact'), `card ${i}`).toHaveCount(open ? 1 : 0); };
  const tab = async () => { await page.keyboard.press('Tab', { delay: 60 }); await frames(page); };
  await press(page, 0, 0);
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await page.locator('#slots .add').first().click();
  await expect(bot).toHaveCount(1);
  await details(false, false, false);

  // Mouse: each card on its own
  await own.locator('.turn').click();
  await details(true, false, false);
  await expect(own.locator('.turn')).toHaveText('ROverview');
  await bot.locator('.turn').click();
  await details(true, false, true);
  await own.locator('[data-step="1"]').click();
  await expect(own.locator('strong')).toHaveText('Acrobat');
  await details(true, false, true);
  await bot.locator('.turn').click();

  // Keyboard: R turns it, Tab does nothing, not even to the focus. In the name field it is a letter.
  await page.keyboard.press('KeyR', { delay: 60 }); await frames(page);
  await details(false, false, false);
  await tab();
  await details(false, false, false);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await own.locator('.name').click();
  await page.keyboard.type('Mrx');
  await tab();
  await details(false, false, false);
  await expect(own.locator('.name')).toHaveValue('Mrx');
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());

  // Controller: the right stick pressed in and nothing else, and the line of hints says so
  await expect(pad.locator('.turn kbd')).toHaveText('R3');
  for (const b of [LB, RB, BACK]) { await press(page, 0, b); await details(false, false, false); }
  await press(page, 0, R3);
  await details(false, true, false);
  await expect(page.locator('.guide')).toContainText('R3 Overview');
  // Held it explains, and the page stays
  await expect(page.locator('.guide')).toContainText('R3 Hold: info');
  const box = page.locator('.info:not(#info)'), down = (on: boolean) => page.evaluate((v) => { (window as unknown as { pads: { buttons: { pressed: boolean }[] }[] }).pads[0]!.buttons[11]!.pressed = v; }, on);
  await down(true);
  await expect(box).toHaveCount(1);
  await down(false); await frames(page);
  await expect(box).toHaveCount(1);
  await details(false, true, false);
  await press(page, 0, R3);
  await expect(box).toHaveCount(0);
  await details(false, true, false);
  await press(page, 0, RIGHT);
  await details(false, true, false);
  await press(page, 0, R3);
  await details(false, false, false);
  await expect(page.locator('.guide')).toContainText('R3 Details');
  await press(page, 0, R3);
  await details(false, true, false);
  // At a bot it is the card of the bot. Its page stays with the character as well.
  await press(page, 0, UP); await press(page, 0, UP);
  await expect(bot).toHaveClass(/cur/);
  await expect(bot.locator('.turn kbd')).toHaveText('R3');
  await expect(pad.locator('.turn kbd')).toHaveCount(0);
  await press(page, 0, R3);
  await details(false, true, true);
  await press(page, 0, RIGHT);
  await details(false, true, true);
  await expect(page.locator('.guide')).toContainText('R3 Overview');
  // At the button for another bot there is no page to turn: the same button explains the own card
  await press(page, 0, 13);
  await expect(page.locator('#slots .add.cur')).toHaveCount(1);
  await expect(page.locator('.guide')).toContainText('R3 Info');
  await expect(page.locator('.guide')).not.toContainText('RT');
  await press(page, 0, R3);
  await details(false, true, true);
  await expect(box).toHaveCount(1);
  await press(page, 0, R3);
  await expect(box).toHaveCount(0);

  // Whoever comes next starts with the overview
  await bot.locator('.remove').click();
  await page.locator('#slots .add').first().click();
  await expect(bot).toHaveCount(1);
  await details(false, true, false);
  await press(page, 0, 1);
  await expect.poll(async () => { await page.waitForTimeout(300); if (!await page.locator('#slots .leaving').count()) await press(page, 0, 1); return page.locator('#slots .leaving').count(); }, { timeout: 15_000 }).toBe(1);
  await press(page, 0, 3);
  await expect(page.locator('#slots .slot.on:not(.bot)')).toHaveCount(1);
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on:not(.bot)')).toHaveCount(2);
  await details(false, false, false);
  await page.context().close();
});

test('a stick that is still pressed in when the cards open turns no card', async ({ browser }) => {
  const page = await visit(browser, { locale: 'en-US' }, 1), pressed = (on: boolean) => page.evaluate((v) => { (window as unknown as { pads: { buttons: { pressed: boolean }[] }[] }).pads[0]!.buttons[11]!.pressed = v; }, on);
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await press(page, 0, 1);
  await pressed(true);
  await frames(page);
  await press(page, 0, 0);
  if (!(await page.locator('#slots .slot.on').count())) await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await frames(page, 20);
  await expect(page.locator('#slots .exact')).toHaveCount(0);
  await pressed(false);
  await frames(page);
  await expect(page.locator('#slots .exact')).toHaveCount(0);
  await press(page, 0, 11);
  await expect(page.locator('#slots .exact')).toHaveCount(1);
  await page.context().close();
});

test('the details scroll with keyboard, wheel and controller, each on its own card, and the keys are named', async ({ browser }) => {
  const page = await visit(browser, { locale: 'en-US' }, 1), card = (i: number) => page.locator('#slots .slot').nth(i);
  const top = (i: number) => card(i).locator('.exact').evaluate((e) => Math.round(e.scrollTop));
  const tilt = (y: number) => page.evaluate((v) => { (window as unknown as { pads: { axes: number[] }[] }).pads[0]!.axes[3] = v; }, y);
  await page.keyboard.press('Space', { delay: 60 });
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await expect(page.locator('#slots .scrolls')).toHaveCount(0);
  await page.keyboard.press('KeyR', { delay: 60 });
  await press(page, 0, 11);
  await expect(card(0).locator('.scrolls')).toHaveText('Page up Page down Scroll');
  await expect(card(1).locator('.scrolls')).toHaveText('Right stick Scroll');
  // The line of the page says it as well, so the card with the controller does not say it twice
  await expect(card(1).locator('.scrolls')).toBeHidden();
  await expect(page.locator('#setup .guide')).toContainText('Scroll');

  const entry = await page.locator('#setupList .cur').textContent();
  // Held until it is far enough: how far a while takes it depends on the machine
  await page.keyboard.down('PageDown');
  await expect.poll(() => top(0)).toBeGreaterThan(20);
  await page.keyboard.up('PageDown');
  expect(await top(1)).toBe(0);
  await tilt(1);
  await expect.poll(() => top(1)).toBeGreaterThan(60);
  await tilt(0);
  await expect(page.locator('#setupList .cur')).toHaveText(entry!);
  // Something else on the card changes: whoever reads goes on reading
  await frames(page);
  const read = await top(0);
  await page.locator('#slots .add').first().click();
  // First to the button for another bot, then to the bot
  for (const at of ['.add', '.bot']) {
    await page.keyboard.press('ArrowUp', { delay: 60 });
    await frames(page); // two presses in one frame are one
    await expect(page.locator(`#slots ${at}.cur`)).toHaveCount(1);
  }
  expect(await top(0)).toBe(read);
  for (let i = 0; i < 2; i++) { await page.keyboard.press('ArrowDown', { delay: 60 }); await frames(page); }
  await expect(page.locator('#slots .cur')).toHaveCount(0);
  await page.keyboard.down('PageUp');
  await expect.poll(() => top(0)).toBe(0);
  await page.keyboard.up('PageUp');
  await card(0).locator('.exact').hover();
  await page.mouse.wheel(0, 120);
  await expect.poll(() => top(0)).toBeGreaterThan(60);
  // Another character starts at the top
  await page.keyboard.press('ArrowRight', { delay: 60 });
  await expect(card(0).locator('strong')).toHaveText('Acrobat');
  expect(await top(0)).toBe(0);
  await page.context().close();
});

test('lobby: others show their overview without a button, as high as the own card, and nothing moves when they come', async ({ browser }) => {
  const [host, guest] = await Promise.all([visit(browser, { locale: 'en-US' }), visit(browser, { locale: 'en-US' })]);
  await host.keyboard.press('Space', { delay: 60 });
  await host.locator('#slots .add').first().click();
  await host.locator('#close').click();
  await createOnline(host);
  await expect.poll(async () => (await state(host)).mode).toBe('lobby');
  await expect(host.locator('#lobbySeats .bot')).toHaveCount(1);
  const layout = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#lobbySeats .slot, #lobbyList')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  const before = await layout(host);
  await guest.goto(`/#${(await state(host)).code}`);
  await guest.reload();
  await expect(guest.locator('body')).toHaveClass(/loaded/);
  await joinOnline(guest);
  await expect.poll(async () => (await state(guest)).mode).toBe('lobby');
  await expect(host.locator('#lobbySeats .slot.on:not(.bot)')).toHaveCount(2);
  await host.locator('#lobbySeats .bot .turn').click();
  await host.locator('#lobbySeats .slot').first().locator('.turn').click();
  await expect(host.locator('#lobbySeats .exact')).toHaveCount(2);
  expect(await layout(host)).toEqual(before);
  // Only the own card has a button there, neither that of the host nor the bot
  await expect(guest.locator('#lobbySeats .bot')).toHaveCount(1);
  await expect(guest.locator('#lobbySeats .turn')).toHaveCount(1);
  await expect(guest.locator('#lobbySeats .exact')).toHaveCount(0);
  expect(new Set((await layout(guest)).slice(0, 4).map((r) => r[3])).size).toBe(1);
  await host.context().close(); await guest.context().close();
});
