import { expect, test, type Page } from '@playwright/test';
import { begin, fakePads, frames, go, press, settle, shot, state } from './helpers';

/** Controllers of every kind: what they are called, where their buttons are, and the screen that tests and teaches them */
/* eslint-disable @typescript-eslint/no-explicit-any */
const PRO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', PS5 = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', PRO_LINUX = '057e-2009-Nintendo Switch Pro Controller', JOYCON = 'Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)';
interface Kind { id: string; raw?: { buttons: number; axes: number } }

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
async function open(page: Page, kinds: readonly Kind[], url = '/?seed=5'): Promise<void> {
  await fakePads(page, kinds.length);
  await page.addInitScript((all) => {
    all.forEach(({ id, raw }, i) => {
      const p = (window as any).pads[i];
      p.id = id;
      if (raw) Object.assign(p, { mapping: '', axes: Array(raw.axes).fill(0), buttons: Array.from({ length: raw.buttons }, () => ({ pressed: false, touched: false, value: 0 })) });
    });
  }, kinds);
  await page.goto(url);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
}
const hold = async (page: Page, pad: number, button: number, down: boolean) => {
  await page.evaluate(([p, b, on]) => { (window as any).pads[p as number].buttons[b as number].pressed = on; }, [pad, button, down] as const);
  await frames(page);
};
const push = async (page: Page, pad: number, axis: number, value: number) => {
  await page.evaluate(([p, a, v]) => { (window as any).pads[p!].axes[a!] = v; }, [pad, axis, value]);
  await frames(page);
};
const setting = (page: Page, text: string) => page.locator('#steeringList button', { hasText: text });
async function openTest(page: Page): Promise<void> {
  await go(page, 'Settings', 'Controls', 'Test controllers');
  await mode(page).toBe('pads');
  await frames(page);
}
const card = (page: Page, i = 0) => page.locator('.pad-card').nth(i);
const lit = (page: Page, i = 0) => card(page, i).locator('.pad-art [data-b].on').evaluateAll((all) => all.map((e) => (e as SVGElement).dataset.b));

/** confirm, back: the lower and the left button. silent: the right one, and what it does. trigger: the right one, by its number. label: what is printed on it, it brings new offers. panel: what the player panel names for both weapons and both abilities */
const SHOPPERS = [
  { name: 'Switch Pro Controller', kind: { id: PRO }, confirm: 0, back: 2, silent: [1, 'confirm'], start: 9, trigger: 7, label: 'ZR', leave: 'Y', panel: ['ZR', 'ZL', 'L', 'R'] },
  { name: 'Switch Pro Controller in Firefox on Linux without mapping', kind: { id: PRO_LINUX, raw: { buttons: 14, axes: 6 } }, confirm: 0, back: 3, silent: [1, 'confirm'], start: 10, trigger: 8, label: 'ZR', leave: 'Y', panel: ['ZR', 'ZL', 'L', 'R'] },
  { name: 'Xbox controller', kind: { id: XBOX }, confirm: 0, back: 2, silent: [1, 'back'], start: 9, trigger: 7, label: 'RT', leave: 'X', panel: ['RT', 'LT', 'LB', 'RB'] },
  { name: 'PlayStation controller', kind: { id: PS5 }, confirm: 0, back: 2, silent: [1, 'back'], start: 9, trigger: 7, label: 'R2', leave: 'Square', panel: ['R2', 'L2', 'L1', 'R1'] },
] as const;
/** press: the number of the right stick pressed in, there and back */
const TURNERS = [
  { name: 'Switch Pro Controller', kind: { id: PRO }, confirm: 0, label: 'R3', press: [11, 11] },
  { name: 'Switch Pro Controller in Firefox on Linux without mapping', kind: { id: PRO_LINUX, raw: { buttons: 14, axes: 6 } }, confirm: 0, label: 'R3', press: [13, 13] },
  { name: 'PlayStation controller', kind: { id: PS5 }, confirm: 0, label: 'R3', press: [11, 11] },
] as const;
for (const s of TURNERS)
  test(`the button that turns the page of a card is on it from the start and works: ${s.name}`, async ({ page }) => {
    await open(page, [s.kind]);
    await press(page, 0, s.confirm);
    const turn = page.locator('#slots .slot.on .turn'), exact = page.locator('#slots .slot.on .exact');
    await expect(turn.locator('kbd')).toHaveText(s.label);
    await expect(turn.locator('kbd svg'), 'the picture of a stick that is pressed in').toHaveCount(1);
    // In front of the word, larger than any other key of the card, and all of it inside of the button
    await expect(turn).toHaveText(`${s.label}Details`);
    const [cap, button, other] = await Promise.all([turn.locator('kbd').boundingBox(), turn.boundingBox(), page.locator('#slots .slot.on .naming kbd').boundingBox()]);
    expect(cap!.height).toBeGreaterThan(other!.height);
    expect(cap!.y >= button!.y && cap!.x >= button!.x && cap!.y + cap!.height <= button!.y + button!.height).toBe(true);
    for (const [i, b] of s.press.entries()) {
      await press(page, 0, b);
      await expect(exact).toHaveCount(i % 2 ? 0 : 1);
    }
  });

for (const s of SHOPPERS)
  test(`the hints fit the buttons: ${s.name}`, async ({ page }) => {
    await open(page, [s.kind]);
    const slots = page.locator('#slots .slot.on');
    await press(page, 0, s.confirm);
    await expect(slots).toHaveCount(1);
    const leave = slots.locator('small kbd').last();
    expect(await leave.getAttribute('aria-label') ?? await leave.textContent()).toBe(s.leave);
    await press(page, 0, s.back);
    await mode(page).toBe('title'); // the last one to leave closes the screen
    // The right button does what people of this controller are used to, and no hint names it
    const [right, does] = s.silent;
    if (does === 'confirm') { await press(page, 0, right); await expect(slots).toHaveCount(1); await press(page, 0, s.back); }
    else { await press(page, 0, s.confirm); await expect(slots).toHaveCount(1); await press(page, 0, right); }
    await mode(page).toBe('title');

    await press(page, 0, s.confirm);
    await begin(page, 0, s.confirm);
    await mode(page).toBe('game');
    await expect(page.locator('#players .cell kbd')).toHaveText([...s.panel]);
    // By position: the right trigger fires the primary weapon on all of them, and so does the lower button
    const bullets = async () => (await state(page)).bullets;
    for (const button of [s.trigger, 0]) {
      await expect.poll(bullets).toBe(0);
      await hold(page, 0, button, true);
      await expect.poll(bullets).toBeGreaterThan(0);
      await hold(page, 0, button, false);
    }

    await page.evaluate(() => { const g = (window as any).__ROTBOX__.sim; g.openShop(); g.players[0].money = 500; });
    await mode(page).toBe('shop');
    await settle(page);
    const hint = page.locator('.col .foot kbd').first();
    expect(await hint.getAttribute('aria-label') ?? await hint.textContent()).toBe(s.label);
    await press(page, 0, s.trigger);
    await expect.poll(async () => (await state(page)).players[0].money).toBeLessThan(500);
    await press(page, 0, s.start);
    await mode(page).toBe('pause');
  });

test('a single Joy-Con has one trigger only: the panel names the button for the other weapon', async ({ page }) => {
  await open(page, [{ id: JOYCON }]);
  await press(page, 0, 1);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await begin(page, 0, 1);
  await mode(page).toBe('game');
  await expect(page.locator('#players .cell kbd')).toHaveText(['ZR', 'B', 'SL', 'SR']);
});

test('a single Joy-Con: its stick pressed in turns to the details, held it explains, its trigger brings new offers and its small shoulder button locks', async ({ page }) => {
  const STICK = 10, TRIGGER = 7, SMALL = 8, box = page.locator('.info:not(#info)');
  await open(page, [{ id: JOYCON }]);
  await press(page, 0, 1);
  const turn = page.locator('#slots .slot.on .turn kbd'), exact = page.locator('#slots .slot.on .exact');
  await expect(turn).toHaveText('R3');
  await press(page, 0, STICK); await expect(exact).toHaveCount(1);
  await press(page, 0, STICK); await expect(exact).toHaveCount(0);
  await expect(page.locator('.guide')).toContainText('R3 Hold: info');
  await hold(page, 0, STICK, true); await expect(box).toHaveCount(1); await hold(page, 0, STICK, false);
  await press(page, 0, STICK); await expect(box).toHaveCount(0);
  await expect(exact).toHaveCount(0);
  await begin(page, 0, 1);
  await mode(page).toBe('game');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.openShop(); });
  await mode(page).toBe('shop');
  await frames(page);
  await expect(page.locator('.deal [data-lock] kbd')).toHaveText('R');
  await expect(page.locator('.foot kbd').first()).toHaveText('ZR');
  await press(page, 0, SMALL);
  await expect(page.locator('.offer.cur .lock')).toHaveClass(/on/);
  await expect(page.locator('nav .on')).toHaveText('Offers');
  await settle(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].money = 500; });
  await press(page, 0, TRIGGER);
  await expect.poll(async () => (await state(page)).players[0].money).toBeLessThan(500);
  await expect(box).toHaveCount(0);
  await press(page, 0, STICK);
  await expect(page.locator('.col.detail')).toHaveCount(1);
  await press(page, 0, STICK);
  // Where nothing has details the stick explains
  await press(page, 0, 5);
  await expect(page.locator('.guide')).toContainText('R3 Info');
  await press(page, 0, STICK);
  await expect(box).toHaveCount(1);
});

test('the test screen lights up what is pressed and leaves when back is held', async ({ page }) => {
  await open(page, [{ id: PRO }, { id: PS5 }, { id: XBOX }, { id: JOYCON }]);
  await openTest(page);
  await expect(page.locator('.pad-card')).toHaveCount(4);
  await expect(page.locator('.pad-card header')).toContainText(['Switch Pro Controller', 'PlayStation 5', 'Xbox', 'Joy-Con, right']);
  await hold(page, 0, 3, true);
  await hold(page, 1, 7, true);
  await push(page, 0, 0, 1);
  expect([await lit(page, 0), await lit(page, 1), await lit(page, 2)]).toEqual([['Y'], ['RT'], []]);
  await expect(card(page).locator('.does p.on').first()).toContainText('Left stick');
  await expect(card(page).locator('.does')).toContainText('X Hold: ready. Type a name, remove a bot / Special');
  await expect(card(page).locator('.raw')).toContainText(`${PRO} | mapping: standard | buttons: 17 | axes: 1.00 0.00 0.00 0.00 | pressed: 3`);
  expect(await card(page).locator('.pad-art g[data-stick=l]').getAttribute('transform')).toBe('translate(15.0 0.0)');
  await shot(page, 'pads-four');
  await hold(page, 0, 3, false); await hold(page, 1, 7, false); await push(page, 0, 0, 0);
  expect(await lit(page, 0)).toEqual([]);

  // Short presses of everything do nothing else
  for (const b of [0, 1, 2, 3, 8, 9, 12, 13]) await press(page, 0, b);
  await mode(page).toBe('pads');
  await expect(page.locator('#pads .back')).toContainText('hold Y');
  await hold(page, 0, 2, true); // the left one: Y
  await mode(page).toBe('steering');
  await hold(page, 0, 2, false);
  await expect(page.locator('#steeringList .cur')).toContainText('Test controllers');

  await setting(page, 'Test controllers').click();
  await page.keyboard.press('Escape', { delay: 60 });
  await mode(page).toBe('steering');
  await setting(page, 'Test controllers').click();
  await page.locator('#pads .back').click();
  await mode(page).toBe('steering');
});

test('without a controller it says what to do, one that is plugged in shows up', async ({ page }) => {
  await open(page, []);
  await openTest(page);
  await expect(page.locator('#pads .cards')).toContainText('press any button');
  await page.evaluate(() => { (window as any).padCount = 1; });
  await expect(page.locator('.pad-card')).toHaveCount(1);
  await expect(page.locator('.nobody')).toHaveCount(0);
  await page.evaluate(() => { (window as any).padCount = 0; });
  await expect(page.locator('.nobody')).toBeVisible();
});

test('labels can be chosen for a controller that pretends to be one for Xbox', async ({ page }) => {
  await open(page, [{ id: XBOX }]);
  await openTest(page);
  const labels = card(page).locator('[data-do=labels]');
  await expect(labels).toContainText('automatic');
  await hold(page, 0, 7, true); // held, on the controller itself
  await expect(labels).toContainText('Xbox');
  await hold(page, 0, 7, false);
  await labels.click(); await labels.click();
  await expect(labels).toContainText('Nintendo');
  await expect(page.locator('#pads .back')).toContainText('hold Y');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await press(page, 0, 1); // the right one confirms now, too
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await press(page, 0, 2);
  await mode(page).toBe('title');
});

test('vibration', async ({ page }) => {
  await open(page, [{ id: XBOX }]);
  await openTest(page);
  await card(page).locator('[data-do=rumble]').click();
  await expect(page.locator('#toasts')).toContainText('cannot make this controller vibrate');
  await page.evaluate(() => { (window as any).pads[0].vibrationActuator = { playEffect: (...a: unknown[]) => { (window as any).rumbled = a; return Promise.resolve(); } }; });
  await hold(page, 0, 0, true);
  await expect.poll(() => page.evaluate(() => (window as any).rumbled?.[1].strongMagnitude)).toBe(1);
});

test('teaching a controller with swapped buttons, from the lab', async ({ page }) => {
  // Nobody knows it, it has no mapping, lower and right button have changed places, triggers and d-pad are axes
  await open(page, [{ id: '1234-5678-Strange Pad', raw: { buttons: 10, axes: 8 } }], '/?lab=knight');
  await page.evaluate(() => { const p = (window as any).pads[0]; p.axes[2] = p.axes[5] = -1; });
  await mode(page).toBe('game');
  await page.locator('#lab [data-a=pads]').click();
  await mode(page).toBe('pads');
  await expect(card(page)).toContainText('Unknown kind');
  await card(page).locator('[data-do=teach]').click();

  const lesson = card(page).locator('.lesson b');
  const buttons = async (all: readonly (readonly [string, number])[]) => { for (const [text, b] of all) { await expect(lesson).toContainText(text); await press(page, 0, b); } };
  const axes = async (all: readonly (readonly [string, number, number])[]) => {
    for (const [text, a, v] of all) {
      await expect(lesson).toContainText(text);
      const rest = await page.evaluate((i) => (window as any).pads[0].axes[i], a);
      await push(page, 0, a, v); await push(page, 0, a, rest);
    }
  };
  await buttons([['lower one', 1], ['right one', 0], ['left one', 2], ['upper one', 3], ['shoulder button at the left', 4], ['shoulder button at the right', 5]]);
  await axes([['trigger at the left', 2, 1], ['trigger at the right', 5, 1]]);
  await buttons([['left of the middle', 6], ['right of the middle', 7], ['left stick down', 8]]);
  await press(page, 0, 1); // no right stick to press: skipped with the lower button
  await axes([['up', 7, -1], ['down', 7, 1], ['left', 6, -1], ['right', 6, 1], ['left stick to the right', 0, 1], ['left stick towards', 1, 1], ['right stick to the right', 3, 1], ['right stick towards', 4, 1]]);
  await expect(page.locator('#toasts')).toContainText('Learned');
  await expect(card(page).locator('header')).toContainText('taught');

  await hold(page, 0, 1, true);
  expect(await lit(page)).toEqual(['A']);
  await hold(page, 0, 1, false);
  await push(page, 0, 7, -1); await push(page, 0, 2, 1);
  expect((await lit(page)).sort()).toEqual(['LT', 'Up']);
  await push(page, 0, 7, 0); await push(page, 0, 2, -1);
  await hold(page, 0, 0, true); // back is the right one
  await mode(page).toBe('game');
  await hold(page, 0, 0, false);

  // Remembered, until it is taken back
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await press(page, 0, 1);
  await expect(page.locator('#slots .slot.on')).toHaveCount(1);
  await press(page, 0, 0);
  await mode(page).toBe('title');
  await openTest(page);
  await card(page).locator('[data-do=reset]').click();
  await expect(card(page).locator('header')).not.toContainText('taught');
  await hold(page, 0, 0, true);
  expect(await lit(page)).toEqual(['A']);
});

test('teaching can be stopped by holding the lower button or with Escape', async ({ page }) => {
  await open(page, [{ id: PRO }]);
  await openTest(page);
  await hold(page, 0, 3, true); // X: teach
  await shot(page, 'pads-switch');
  await expect(card(page).locator('.lesson')).toBeVisible();
  await hold(page, 0, 3, false);
  await press(page, 0, 0);
  await expect(card(page).locator('.lesson b')).toContainText('right one');
  await hold(page, 0, 0, true);
  await expect(card(page).locator('.lesson')).toHaveCount(0);
  await page.waitForTimeout(1200);
  await mode(page).toBe('pads'); // the same press does not leave the screen
  await hold(page, 0, 0, false);
  await card(page).locator('[data-do=teach]').click();
  await page.keyboard.press('Escape', { delay: 60 });
  await expect(card(page).locator('.lesson')).toHaveCount(0);
  await mode(page).toBe('pads');
});
