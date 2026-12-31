import { expect, test, type Page } from '@playwright/test';
import { fakePads, frames, go, press, shot, startLocal, state, stick } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await fakePads(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

const openShop = (page: Page, money: number) => page.evaluate((m) => {
  const s = (window as any).__ROTBOX__.sim;
  s.openShop();
  s.players.forEach((p: any) => { p.money = m; });
}, money);
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);

async function startWithKeyboard(page: Page): Promise<void> {
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('game');
  await frames(page); // the game has to see Enter released before the next key
}

test('keyboard: join, start, move, shoot, strike, ability, pause', async ({ page }) => {
  await shot(page, 'title');
  await startWithKeyboard(page);
  const before = (await state(page)).players[0];
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyJ');
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  await expect.poll(async () => (await state(page)).players[0].x).toBeGreaterThan(before.x + 30);
  expect((await state(page)).players[0].face).toBeCloseTo(0);
  await page.keyboard.up('KeyJ');
  await page.keyboard.press('KeyK', { delay: 60 });
  expect((await state(page)).players[0].active).toBe(1);
  await page.keyboard.press('KeyL', { delay: 60 });
  expect((await state(page)).players[0].abilityCd[0]).toBeGreaterThan(0);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('Escape', { delay: 60 });
  await expect(page.locator('#pause')).toBeVisible();
  const time = (await state(page)).time;
  await page.waitForTimeout(200);
  expect((await state(page)).time).toBe(time);
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('game');
});

test('walk backwards: WASD moves, arrows aim, space and V attack; nobody aims for the player', async ({ page }) => {
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('game');
  const before = (await state(page)).players[0];
  await page.keyboard.down('KeyA'); await page.keyboard.down('ArrowRight'); await page.keyboard.down('Space');
  await expect.poll(async () => (await state(page)).players[0].x).toBeLessThan(before.x - 30);
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  expect((await state(page)).players[0].face).toBeCloseTo(0);
  await page.keyboard.up('Space');
  await page.keyboard.press('AltLeft', { delay: 60 });
  expect((await state(page)).players[0].active).toBe(1);
  // Shooting goes on while Alt is held, V still strikes as well
  await page.keyboard.down('AltLeft'); await frames(page, 3);
  await page.keyboard.down('Space'); await page.keyboard.up('AltLeft');
  await expect.poll(async () => (await state(page)).players[0].active).toBe(0);
  await page.keyboard.up('Space');
  await page.keyboard.press('KeyV', { delay: 60 });
  expect((await state(page)).players[0].active).toBe(1);
  await page.keyboard.up('KeyA'); await page.keyboard.up('ArrowRight');

  await page.keyboard.press('Escape', { delay: 60 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await shot(page, 'menu');
  // Every quick tap of an arrow key counts in menus
  const current = () => page.locator('#settingsList .cur').getAttribute('data-i');
  const first = Number(await current());
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowDown', { delay: 40 }); await frames(page, 3); }
  expect(Number(await current())).toBe(first + 3);
  // People aim themselves, also when an older version has remembered automatic aiming
  await expect(page.locator('#settingsList')).not.toContainText('Aiming');
  await page.evaluate(() => { localStorage.setItem('rotbox.autoaim', '1'); });
  await page.reload();

  await startWithKeyboard(page);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, q = s.players[0]; s.god = true; s.map.solid.fill(0); q.face = 0; s.spawnZombie(4, q.x - 250, q.y, 0); });
  await frames(page, 60);
  expect((await state(page)).players[0].face).toBe(0);
});

/** Nothing in the way, nobody dies */
const clearMap = (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = true; s.map.solid.fill(0); });
const face = async (page: Page) => { const f = (await state(page)).players[0].face; return { x: Math.cos(f), y: Math.sin(f) }; };
const labels = (page: Page) => page.locator('#players .cell kbd');

test('arrow keys and mouse both aim, the last one used counts and is shown', async ({ page }) => {
  await startWithKeyboard(page);
  await clearMap(page);
  await expect(labels(page).first()).toHaveText('Space');
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await face(page)).y).toBeLessThan(-0.9);
  await shot(page, 'aim-keys');
  await page.keyboard.up('ArrowUp');

  // The mouse aims and shoots to the left while the keyboard walks to the right
  await page.mouse.move(100, 540, { steps: 4 });
  await expect.poll(async () => (await face(page)).x).toBeLessThan(-0.9);
  await expect(labels(page).first()).toHaveText('Mouse L');
  await expect(labels(page).nth(1)).toHaveText('Mouse R');
  const before = await state(page);
  expect(before.bullets).toBe(0);
  await page.keyboard.down('KeyD');
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  await expect.poll(async () => (await state(page)).players[0].x).toBeGreaterThan(before.players[0].x + 30);
  expect((await face(page)).x).toBeLessThan(-0.9);
  await shot(page, 'aim-mouse');
  await page.mouse.up();
  await page.keyboard.up('KeyD');
  // Its aim stays, also without moving it. The keys attack, too, and do not take it away.
  await page.waitForTimeout(400);
  expect((await face(page)).x).toBeLessThan(-0.9);
  await expect.poll(async () => (await state(page)).bullets).toBe(0);
  await page.keyboard.down('Space');
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  await page.keyboard.up('Space');
  await expect(labels(page).first()).toHaveText('Mouse L');
  await page.mouse.click(100, 540, { button: 'right', delay: 60 });
  await expect.poll(async () => (await state(page)).players[0].active).toBe(1);

  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await face(page)).y).toBeGreaterThan(0.9);
  await expect(labels(page).first()).toHaveText('Space');
  await page.keyboard.up('ArrowDown');
  // Letting go gives the aim back to walking, not to the mouse
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await face(page)).x).toBeGreaterThan(0.9);
  await page.keyboard.up('KeyD');
  // A click is enough to get it back
  await page.mouse.down();
  await expect.poll(async () => (await face(page)).x).toBeLessThan(-0.9);
  await page.mouse.up();
  await expect(labels(page).first()).toHaveText('Mouse L');
});

test('a mouse that lies around or gets a bump does not take over the aim', async ({ page }) => {
  await page.mouse.move(1700, 540);
  await startWithKeyboard(page);
  await clearMap(page);
  await page.keyboard.press('KeyA', { delay: 100 }); // looks to the other side
  await expect.poll(async () => (await face(page)).x).toBeLessThan(-0.9);
  for (const x of [1712, 1700, 1709]) {
    await page.mouse.move(x, 540);
    await page.waitForTimeout(300);
    expect((await face(page)).x).toBeLessThan(-0.9);
  }
  await expect(labels(page).first()).toHaveText('Space');
  await page.mouse.move(1600, 540, { steps: 4 });
  await expect.poll(async () => (await face(page)).x).toBeGreaterThan(0.9);
  await expect(labels(page).first()).toHaveText('Mouse L');
  // The next run starts without it, even when it was started with a click
  await page.keyboard.press('Escape', { delay: 60 });
  await page.locator('#pauseList button', { hasText: 'Main menu' }).click();
  await mode(page).toBe('title');
  await startLocal(page);
  await frames(page);
  await expect(labels(page).first()).toHaveText('Space');
});

test('the keyboard and the mouse are one player, a click on a free slot is the same as Space', async ({ page }) => {
  const seats = page.locator('#slots .slot.on');
  await page.keyboard.press('Space', { delay: 60 });
  await expect(seats).toHaveCount(1);
  await expect(seats.locator('span').first()).toHaveText('Keyboard');
  await expect(page.locator('#slots .slot').nth(1)).toHaveText(/^Free\s*A Controller\s*\+ Add a bot\s*$/); // not offered a second time
  for (const i of [1, 3]) { await page.locator('#slots .slot').nth(i).click({ position: { x: 20, y: 20 } }); await frames(page); }
  await expect(seats).toHaveCount(1);
  await mode(page).toBe('setup');
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('title'); // the last one to leave closes the screen
  await startLocal(page);
  expect((await state(page)).players).toHaveLength(1);

  // One click in the shop buys once, whatever row the keys have selected
  await openShop(page, 500);
  await mode(page).toBe('shop');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].offers[2] = { kind: 'item', id: 'steak', rarity: 0, price: 20, sold: false }; });
  await page.locator('[data-row="2"]').click();
  await frames(page);
  expect((await state(page)).players[0].money).toBe(480);
});

test('keyboard: the menu opens while a controller is missing', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await page.locator('#slots .slot').nth(1).click({ position: { x: 20, y: 20 } });
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('game');
  await page.evaluate(() => { (window as any).padCount = 0; });
  await frames(page);
  await page.keyboard.press('Escape', { delay: 60 });
  await frames(page);
  await mode(page).toBe('pause');
});

test('there is exactly one button to join per device', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0); // on Play, that is the first seat
  for (const k of ['KeyJ', 'Numpad1', 'Enter']) { await page.keyboard.press(k, { delay: 60 }); await frames(page); }
  await page.locator('#setup h2').click();
  await frames(page);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await expect(page.locator('#slots .slot').nth(1)).toContainText(/^Free\s*Space Keyboard/);
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await page.evaluate(() => { (window as any).padCount = 2; });
  for (const b of [7, 9]) await press(page, 1, b); // RT and Start
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await press(page, 1, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(3);
  await mode(page).toBe('setup');
});

test('names can be typed in the slot, are shown in the game and remembered', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  const name = page.locator('#slots .name');
  await name.click();
  await expect(page.locator('#slots .slot.on')).toHaveCount(1); // a click into the field is no request to join
  await page.keyboard.type('Q <b>x');
  await press(page, 0, 0);
  await mode(page).toBe('game'); // starting from the controller keeps what was typed
  await expect(page.locator('#players .top > b')).toHaveText('Q <b>x');
  await openShop(page, 100);
  await expect(page.locator('#shopCols header b')).toHaveText('Q <b>x');
  await page.reload();
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await expect(name).toHaveValue('Q <b>x');

  // Somebody else joining does not interrupt typing
  await name.fill('Ann');
  await page.evaluate(() => { (window as any).padCount = 2; });
  await press(page, 1, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await page.keyboard.type('a');
  await expect(name.first()).toHaveValue('Anna');
  await page.keyboard.press('Enter');
  await expect(name.first()).not.toBeFocused();
  await mode(page).toBe('setup');
  await shot(page, 'names');
});

test('controller: the right stick aims, RT shoots', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await press(page, 0, 9);
  await mode(page).toBe('game');
  const before = (await state(page)).players[0];
  await page.evaluate(() => { const g = (window as any).pads[0]; g.axes = [-1, 0, 1, 0]; g.buttons[7].pressed = true; });
  await expect.poll(async () => (await state(page)).players[0].x).toBeLessThan(before.x - 30);
  await expect.poll(async () => (await state(page)).bullets).toBeGreaterThan(0);
  expect((await state(page)).players[0].face).toBeCloseTo(0);
});

test('four controllers play at once and shop separately', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 4; });
  for (let i = 0; i < 4; i++) await press(page, i, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(4);
  await press(page, 0, 9);
  await mode(page).toBe('game');
  const a = await state(page);
  expect(a.players).toHaveLength(4);
  await stick(page, 0, 1, 0); await stick(page, 1, -1, 0); await stick(page, 2, 0, 1); await stick(page, 3, 0, -1);
  await expect.poll(async () => { const b = await state(page); return b.players[0].x - a.players[0].x > 30 && a.players[1].x - b.players[1].x > 30 && b.players[2].y - a.players[2].y > 30 && a.players[3].y - b.players[3].y > 30; }).toBe(true);
  for (let i = 0; i < 4; i++) await stick(page, i, 0, 0);

  await openShop(page, 500);
  await expect(page.locator('#shop .col')).toHaveCount(4);
  // Every column has to fit on the screen without scrolling
  for (const c of await page.locator('#shop .col').all()) { const r = (await c.boundingBox())!; expect(r.y + r.height).toBeLessThanOrEqual(1080); }
  await press(page, 1, 0); await press(page, 1, 0); // player 2 buys the highlighted offer, a weapon asks first
  const c = await state(page);
  expect(c.players[1].money).toBeLessThan(500);
  expect(c.players[0].money).toBe(500);
  await shot(page, 'shop4');
  // Everybody holds the upper button
  await page.evaluate(() => { for (const p of (window as any).pads) p.buttons[3].pressed = true; });
  await expect.poll(async () => (await state(page)).wave).toBe(2);
  await page.evaluate(() => { for (const p of (window as any).pads) p.buttons[3].pressed = false; });
  await mode(page).toBe('game');
});

test('shop with the mouse: swap the second weapon and go on', async ({ page }) => {
  await startLocal(page);
  await openShop(page, 500);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].offers[2] = { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }; });
  await page.locator('[data-row="2"]').click();
  await page.locator('[data-slot="1"]').click();
  await page.locator('[data-swap]').click();
  const s = await state(page);
  expect(s.players[0].weapons.map((w: any) => w.id)).toEqual(['pistol', 'katana']);
  expect(s.players[0].money).toBe(410);
  await page.getByText('Ready', { exact: true }).click();
  await expect.poll(async () => (await state(page)).wave).toBe(2);
});

test('shop with the keyboard: Esc opens the menu, Enter picks there and is not ready afterwards', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page, 100);
  await mode(page).toBe('shop');
  await expect(page.locator('.row.go')).toContainText('Ready');
  await shot(page, 'shop1');
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('pause');
  // In the menu, Enter picks the highlighted entry instead of always resuming
  for (let i = 0; i < 2; i++) { await page.keyboard.press('KeyS', { delay: 60 }); await frames(page); }
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('settings');
  await frames(page);
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('pause');
  await frames(page);
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('shop');
  await frames(page);
  // Whoever holds C is ready
  await page.keyboard.down('KeyC');
  await expect.poll(async () => (await state(page)).wave).toBe(2);
  await page.keyboard.up('KeyC');
  await mode(page).toBe('game');
});

test('the FPS counter can be switched on in the menu and is remembered', async ({ page }) => {
  await expect(page.locator('#debug')).toHaveText('');
  await go(page, 'Dev', 'FPS counter: off');
  await expect(page.locator('#debug')).toHaveText(/^\d+ FPS$/);
  await page.reload();
  await expect(page.locator('#debug')).toHaveText(/^\d+ FPS$/);
});

test('graphics: limit, resolution and effects work at once and are remembered', async ({ page }) => {
  const button = (name: string | RegExp) => page.locator('#graphicsList').getByRole('button', { name });
  const width = () => page.evaluate(() => document.querySelector('canvas')!.width);
  await go(page, 'Dev', 'FPS counter: off', 'Back');
  await startLocal(page);
  const full = await width();
  await page.keyboard.press('Escape', { delay: 60 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Graphics' }).click();
  for (let i = 0; i < 4; i++) await button(/^FPS limit/).click();
  await expect(button(/^FPS limit/)).toContainText('30 FPS');
  await expect.poll(async () => Number.parseInt(await page.locator('#debug').innerText())).toBeLessThanOrEqual(32);
  await button(/^Resolution/).click();
  await button(/^Effects/).click();
  await expect(button(/^Effects/)).toContainText('low');
  expect(Math.abs((await width()) - full * 0.75)).toBeLessThan(2);
  await shot(page, 'graphics');
  await page.keyboard.press('Escape', { delay: 60 });
  await expect(page.locator('#settingsList .cur')).toHaveText('Graphics');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await expect.poll(async () => Math.abs((await width()) - full * 0.75)).toBeLessThan(2);
});

test('defeat shows the result and allows a restart', async ({ page }) => {
  await startWithKeyboard(page);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.hurtPlayer(s.players[0], 999, 0, 0); });
  await expect(page.locator('#overText')).toContainText('Overrun');
  await page.waitForTimeout(1000);
  await page.keyboard.press('KeyJ', { delay: 60 });
  await mode(page).toBe('game');
  expect((await state(page)).players[0].hp).toBe(100);
});

test('language can be switched and is remembered', async ({ page }) => {
  const entry = page.locator('#titleCorners [data-i="4"]');
  await expect(entry).toHaveText('EN');
  await entry.click();
  await expect(entry).toHaveText('DE');
  await expect(page.locator('#titleList')).toContainText('Spielen');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.reload();
  await expect(page.locator('#titleList')).toContainText('Spielen');
  await startLocal(page);
  await expect(page.locator('#wave')).toHaveText('Welle 1 / 20');
  await openShop(page, 100);
  await expect(page.locator('#shopTitle')).toHaveText('Welle 1 überstanden');
  await expect(page.locator('#shopCols')).toContainText('Leben ist voll');
});

test('lab: pick a weapon and an enemy with the mouse, attack with Space', async ({ page }) => {
  await expect(page.locator('#lab')).toBeHidden();
  await go(page, 'Dev', 'Lab');
  await mode(page).toBe('game');
  const panel = page.locator('#lab'), total = panel.locator('[data-n="total"]');
  await expect(panel).toBeVisible();
  const enemies = () => page.evaluate(() => (window as any).__ROTBOX__.sim.zn as number);
  await panel.locator('[data-a="weapon"][data-v="smg"][data-s="0"]').click();
  await expect(panel.locator('[data-v="smg"][data-s="0"]')).toHaveClass('on');
  await panel.locator('[data-a="frozen"]').click();
  await panel.locator('[data-a="amount"][data-v="1"]').click();
  await panel.locator('[data-a="spawn"][data-v="4"]').click();
  expect(await enemies()).toBe(1);
  await expect(total).toHaveText('0');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await shot(page, 'lab');
  await page.keyboard.down('Space');
  await expect(total).not.toHaveText('0');
  await page.keyboard.up('Space');
  await page.keyboard.press('Space', { delay: 60 });
  expect(await enemies()).toBeLessThanOrEqual(1);
  expect((await state(page)).players[0].weapons[0].id).toBe('smg');

  await page.keyboard.press('Escape', { delay: 60 });
  await expect(page.locator('#pause')).toBeVisible();
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await mode(page).toBe('title');
  await expect(panel).toBeHidden();
});

test('German browsers start in German', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'de-DE' }), page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('#titleList [data-i="0"]')).toHaveText('Spielen');
  await context.close();
});

test('the light stays on the player after the window was resized', async ({ page }) => {
  await startWithKeyboard(page);
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.waitForTimeout(300);
  const [w, h] = await page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.clientWidth, c.clientHeight]; });
  expect([w, h]).toEqual([1000, 700]);
  await shot(page, 'resized');
});

// The other tests open /?seed=5, and runs with a test query are never saved
const open = async (page: Page) => {
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/loaded/);
};
const reload = async (page: Page) => {
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
};
const resume = async (page: Page) => page.getByRole('button', { name: 'Resume' }).click();

test('a reload in the middle of a wave continues the run, paused', async ({ page }) => {
  await open(page);
  await startWithKeyboard(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyD');
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.money = 77; p.hp = 63; });
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('pause');
  const before = await state(page);
  await reload(page);
  await mode(page).toBe('pause');
  const after = await state(page);
  expect([after.wave, after.time]).toEqual([before.wave, before.time]);
  expect(after.players[0]).toEqual(before.players[0]);
  await shot(page, 'restored');
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('game');
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(before.time);
});

test('a reload in the shop keeps the offers', async ({ page }) => {
  const offers = () => page.evaluate(() => JSON.stringify((window as any).__ROTBOX__.sim.players[0].offers));
  await open(page);
  await startWithKeyboard(page);
  await openShop(page, 100);
  await mode(page).toBe('shop');
  const before = await offers();
  await reload(page);
  await mode(page).toBe('pause');
  await resume(page);
  await mode(page).toBe('shop');
  await expect(page.locator('#shop .col')).toHaveCount(1);
  expect(await offers()).toBe(before);
  await page.getByText('Ready', { exact: true }).click();
  await expect.poll(async () => (await state(page)).wave).toBe(2);
});

test('after going to the main menu a reload shows the title', async ({ page }) => {
  await open(page);
  await startWithKeyboard(page);
  await page.keyboard.press('Escape', { delay: 60 });
  await page.getByRole('button', { name: 'Main menu' }).click();
  await reload(page);
  await mode(page).toBe('title');
});

test('the lab is not saved', async ({ page }) => {
  await open(page);
  await go(page, 'Dev', 'Lab');
  await mode(page).toBe('game');
  await reload(page);
  await mode(page).toBe('title');
});

test('a lost run does not come back', async ({ page }) => {
  await open(page);
  await startWithKeyboard(page);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.hurtPlayer(s.players[0], 999, 0, 0); });
  await mode(page).toBe('over');
  await reload(page);
  await mode(page).toBe('title');
});

test('a controller that is not reported after a reload keeps its seat, the keyboard can resume', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await press(page, 0, 9);
  await mode(page).toBe('game');
  await reload(page); // the fake starts without controllers again
  await mode(page).toBe('pause');
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('game');
  const x = (await state(page)).players[0].x;
  await page.evaluate(() => { (window as any).padCount = 1; });
  await stick(page, 0, 1, 0);
  await expect.poll(async () => (await state(page)).players[0].x).toBeGreaterThan(x + 30);
});
