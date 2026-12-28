import { expect, test, type Browser, type Page } from '@playwright/test';
import { createOnline, fakePads, frames, go, joinOnline, press, shot, startLocal, startRun, state } from './helpers';

/** The screen after the last wave of the usual run: going on without an end, or stopping. The rules are in tests/unit/goal.test.ts. */
/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
const watch = (page: Page) => page.on('pageerror', (e) => errors.push(String(e)));
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(async ({ browser }) => { expect(errors).toEqual([]); for (const c of browser.contexts()) await c.close(); });

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode, { timeout: 15_000 });
const entries = (page: Page) => page.locator('#overList button');
/** The last zombies of this wave are dead, the rest happens by itself */
const clear = (page: Page, wave: number) => page.evaluate((n) => {
  const s = (window as any).__ROTBOX__.sim;
  s.god = true;
  s.wave = n - 1;
  s.startWave();
  s.zn = s.toSpawn = s.guests = 0;
  s.internals = { ...s.internals, bossPending: 0 };
}, wave);

test('the counter shows the goal, a held button chooses nothing there, and it goes on without an end', async ({ page }) => {
  await fakePads(page);
  await startRun(page);
  await expect(page.locator('#wave')).toHaveText('Wave 1 / 20');
  await clear(page, 20);
  await expect(page.locator('#wave')).toHaveText('Wave 20 / 20');
  await expect(page.locator('#banner')).not.toContainText('shop');
  // Still shooting when the screen comes, and then tapping on in a hurry
  await page.keyboard.down('KeyJ');
  // Inside of the page: on a busy machine the lock would be over before the next command arrives
  const phase = await page.evaluate(async () => {
    const r = (window as any).__ROTBOX__, frame = () => new Promise(requestAnimationFrame);
    const key = (type: string) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyJ', key: 'j' }));
    while (r.mode !== 'over' || !document.querySelector('#overList button')) await frame();
    key('keyup'); await frame(); await frame();
    key('keydown'); await frame(); await frame(); key('keyup');
    document.querySelector<HTMLElement>('#overList button')!.click();
    await frame(); await frame();
    return r.sim.phase as string;
  });
  expect(phase).toBe('goal');
  await page.keyboard.up('KeyJ');
  await expect(page.locator('#overText h2')).toHaveText('You made it');
  await expect(entries(page)).toHaveText(['Keep going without an end', 'Play again', 'Other characters', 'Main menu']);
  await expect(page.locator('#overText .waits')).toHaveCount(0);

  await page.waitForTimeout(1000);
  await page.keyboard.press('Enter', { delay: 60 });
  await mode(page).toBe('shop');
  await expect(page.locator('#shop .col')).toHaveCount(1);
  await page.evaluate(() => (window as any).__ROTBOX__.sim.setReady(0, true));
  await mode(page).toBe('game');
  await expect(page.locator('#wave')).toHaveText('Wave 21');
  // Dying later is a defeat, but the goal still counts
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = false; s.players[0].invuln = 0; s.hurtPlayer(s.players[0], 9999, 0, 0); });
  await mode(page).toBe('over');
  await expect(page.locator('#overText h2')).toHaveText('Overrun');
  await expect(page.locator('#overText .goal')).toHaveText('All 20 waves survived');
  await expect(entries(page)).toHaveCount(3);
  await page.waitForTimeout(1000);
  await go(page, 'Main menu');
  await expect(page.locator('#best')).toHaveText('Personal best: wave 21 · all 20 waves survived');
});

test('a reload at the goal comes back to it, and stopping leads to the menu', async ({ page }) => {
  await fakePads(page);
  await page.goto('/'); // with a seed nothing is saved
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await startLocal(page);
  await clear(page, 20);
  await mode(page).toBe('over');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('pause');
  await go(page, 'Resume');
  await mode(page).toBe('over');
  expect((await state(page)).phase).toBe('goal');
  await page.waitForTimeout(1000);
  // It could still go on, so both ways out ask first. Staying leads back to the choice.
  await page.goBack({ waitUntil: 'commit' });
  await mode(page).toBe('ask');
  await expect(page.locator('#ask')).toContainText('End this run?');
  await go(page, 'Stay');
  await mode(page).toBe('over');
  expect((await state(page)).phase).toBe('goal');
  await page.waitForTimeout(1000);
  await go(page, 'Main menu');
  await mode(page).toBe('ask');
  await page.locator('#askList button', { hasText: 'Main menu' }).click();
  await mode(page).toBe('title');
  await expect(page.locator('#best')).toContainText('all 20 waves survived');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('title');
});

/**
 * Nobody wants to play 20 waves for this, so the way from the server is bent: every snapshot says what `window`
 * of the test wants. What the server does is in the unit tests.
 */
async function online(browser: Browser, path: string, bend: { phase: number }, sent: string[], pads = 0): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  watch(page);
  await fakePads(page, pads);
  await page.routeWebSocket('**/ws', (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => { if (typeof m === 'string') sent.push(JSON.parse(m).t); server.send(m); });
    server.onMessage((m) => {
      if (typeof m !== 'string' && bend.phase >= 0) { m.writeUInt8(bend.phase, 8); m.writeUInt16LE(20, 9); m.writeUInt8(1, 11); m.writeUInt8(42, 18); }
      ws.send(m);
    });
  });
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  return page;
}

test('online the host decides, the others see what they are waiting for and are asked before they leave', async ({ browser }) => {
  const SHOP = 2, GOAL = 3, bend = { phase: -1 }, byHost: string[] = [], byGuest: string[] = [];
  const a = await online(browser, '/?server=1', bend, byHost);
  await createOnline(a);
  const b = await online(browser, `/?server=1#${(await state(a)).code}`, bend, byGuest, 1);
  await joinOnline(b, 0);
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  bend.phase = GOAL;
  for (const p of [a, b]) await mode(p).toBe('over');
  await expect(entries(a)).toHaveText(['Keep going without an end', 'Play again', 'Other characters', 'Leave game']);
  await expect(entries(b)).toHaveText(['Leave game']);
  await expect(a.locator('#overText .waits')).toHaveText('Does it go on? 42 s left');
  await expect(b.locator('#overText .waits')).toHaveText('The host decides whether it goes on. 42 s left');
  await shot(b, 'goal-guest');

  // Pressing on does not throw anybody out
  await b.waitForTimeout(1000);
  await press(b, 0, 0);
  await mode(b).toBe('ask');
  await press(b, 0, 0);
  await mode(b).toBe('over');
  await b.waitForTimeout(1000);
  await press(b, 0, 0);
  await mode(b).toBe('ask');

  await go(a, 'Keep going without an end');
  await expect.poll(() => byHost).toContain('goOn');
  expect(byGuest).not.toContain('leave');
  bend.phase = SHOP;
  // Also out of the question
  for (const p of [a, b]) await mode(p).toBe('shop');
  await frames(b);
});
