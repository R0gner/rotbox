import { expect, test, type Page } from '@playwright/test';
import { begin, beginOnline, createOnline, fakePads, frames, go, joinOnline, ownClock, press, shot, startClock, startLocal, startRun, state } from './helpers';
import { host } from './host';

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
  await expect(page.locator('#band')).not.toContainText('shop');
  // Still shooting when the screen comes, and then tapping on in a hurry
  await page.keyboard.down('KeyJ');
  await ownClock(page);
  // Inside of the page, and the clock stands: on a busy machine the lock would be over before the next command arrives
  const phase = await page.evaluate(async () => {
    const r = (window as any).__ROTBOX__, frame = () => new Promise(requestAnimationFrame);
    const key = (type: string) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyJ', key: 'j' }));
    while (r.mode !== 'over' || !document.querySelector('#overList button')) await frame();
    (window as any).clock.stop();
    key('keyup'); await frame(); await frame();
    key('keydown'); await frame(); await frame(); key('keyup');
    document.querySelector<HTMLElement>('#overList button')!.click();
    await frame(); await frame();
    return r.sim.phase as string;
  });
  expect(phase).toBe('goal');
  await expect(entries(page).first()).toHaveAttribute('aria-disabled', 'true');
  await startClock(page);
  await page.keyboard.up('KeyJ');
  await expect(page.locator('#overText h2')).toHaveText('You made it');
  await expect(entries(page)).toHaveText([/^Keep going without an end/, /^Play again/, 'Other characters', 'Main menu']);
  await expect(page.locator('#overText .waits')).toHaveCount(0);

  await expect(entries(page).first()).toHaveAttribute('aria-disabled', 'false');
  await page.keyboard.press('Enter', { delay: 60 }); // a press is enough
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
  await expect(page.locator('#best')).toHaveText('Personal best: wave 21 · Medium · all 20 waves survived');
});

const A = 0, RT = 7;
/** What ends a run, and where one press leads afterwards */
const ENDS = {
  goal: ['shop', (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 20; s.openShop(); })],
  defeat: ['game', (page: Page) => page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = false; s.players[0].invuln = 0; s.hurtPlayer(s.players[0], 9999, 0, 0); })],
} as const;
for (const [end, [next, finish]] of Object.entries(ENDS))
  test(`whoever hammers on the buttons when the run ends does not skip the result, a press after that is enough (${end})`, async ({ page }) => {
    await fakePads(page, 1);
    await page.goto('/?seed=5');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await press(page, 0, A);
    await mode(page).toBe('setup');
    await begin(page, 0, A);
    await mode(page).toBe('game');
    await ownClock(page);
    // Inside of the page, and the clock stands: on a busy machine the time would be over before the next command arrives
    await page.evaluate(([a, rt]) => {
      const r = (window as any).__ROTBOX__, { buttons } = (window as any).pads[0], seen = ((window as any).seen = { early: 0, pale: [] as number[], left: 0, place: '' });
      const place = () => [...document.querySelectorAll('#overList button')].map((b) => { const { x, y, width, height } = b.getBoundingClientRect(); return [x, y, width, height].map(Math.round).join(); }).join(' ');
      let n = 0;
      const frame = () => {
        const b = document.querySelector<HTMLElement>('#overList button'), down = n++ % 4 < 2, here = r.mode === 'over' && b;
        if (seen.early && !here) { seen.left++; return; }
        if (here) {
          (window as any).clock.stop();
          if (seen.early >= 30) { buttons[a!].pressed = buttons[rt!].pressed = false; dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', key: 'Enter' })); seen.place = place(); return; }
          seen.early++;
          seen.pale.push(Number(getComputedStyle(b).opacity));
          if (down) { b.click(); dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' })); } else dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', key: 'Enter' }));
        }
        buttons[a!].pressed = buttons[rt!].pressed = down;
        requestAnimationFrame(frame);
      };
      frame();
    }, [A, RT]);
    await finish(page);
    await expect.poll(() => page.evaluate(() => (window as any).seen.place || (window as any).seen.left)).toBeTruthy();
    const seen = await page.evaluate(() => (window as any).seen);
    expect(seen.left).toBe(0);
    expect(Math.max(...seen.pale)).toBeLessThan(0.7);
    await mode(page).toBe('over');
    await startClock(page);

    // From then on they can be used: clear, and exactly where they were
    await expect(entries(page).first()).toHaveAttribute('aria-disabled', 'false');
    expect(await entries(page).first().evaluate((b) => getComputedStyle(b).opacity)).toBe('1');
    expect(await entries(page).evaluateAll((all) => all.map((b) => { const { x, y, width, height } = b.getBoundingClientRect(); return [x, y, width, height].map(Math.round).join(); }).join(' '))).toBe(seen.place);
    await expect(page.locator('#overList .holds')).toHaveCount(0);
    await press(page, 0, A);
    await mode(page).toBe(next);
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

test('online the host decides, the others see what they are waiting for and are asked before they leave', async ({ browser }) => {
  const { room, sent, open, close } = host('GRAL', watch), a = await open(browser), b = await open(browser, 1);
  await createOnline(a);
  await joinOnline(b, 0);
  await mode(b).toBe('code');
  await b.keyboard.type('gral');
  await b.keyboard.press('Enter');
  await mode(b).toBe('lobby');
  await beginOnline(a);
  for (const p of [a, b]) await mode(p).toBe('game');
  // Nobody wants to play 20 waves for this
  const s = room.sim!;
  s.god = true;
  s.wave = 19;
  s.startWave();
  s.zn = s.toSpawn = s.guests = 0;
  s.internals = { ...s.internals, bossPending: 0 };
  for (const p of [a, b]) await mode(p).toBe('over');
  await expect(entries(a)).toHaveText([/^Keep going without an end/, /^Play again/, 'Other characters', 'Leave game']);
  await expect(entries(b)).toHaveText(['Leave game']);
  await expect(a.locator('#overText .waits')).toHaveText(/^Does it go on\? \d+ s left$/);
  await expect(b.locator('#overText .waits')).toHaveText(/^The host decides whether it goes on\. \d+ s left$/);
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
  await expect.poll(() => sent).toContain('goOn');
  expect(room.members).toHaveLength(2);
  // Also out of the question
  for (const p of [a, b]) await mode(p).toBe('shop');
  await frames(b);
  await close();
});
