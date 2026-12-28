/** An online game is over although nobody at this screen has ended it: the page says why until somebody comes back, whatever they have in their hands. */
import { expect, test, type Page } from '@playwright/test';
import { createOnline, frames, hit, press, state } from './helpers';
import { host } from './host';

const errors: string[] = [], B = 1;
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const HALF_AN_HOUR = 30 * 60 * 60;
const phone = { viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true };

const ways: [string, number, object, (page: Page) => Promise<unknown>][] = [
  ['a key', 0, {}, (page) => page.keyboard.press('Escape')],
  ['the mouse', 0, {}, (page) => page.locator('#connectingBack').click()],
  ['a controller', 1, {}, (page) => press(page, 0, B)],
  ['a finger', 0, phone, (page) => page.locator('#connectingBack').tap()],
];
for (const [name, pads, options, back] of ways) test(`nobody has done anything for half an hour, and somebody comes back with ${name}`, async ({ browser }) => {
  const at = host('WAIT', (page) => page.on('pageerror', (e) => errors.push(String(e)))), page = await at.open(browser, pads, options);
  try {
    await createOnline(page);
    at.room.unused = HALF_AN_HOUR;
    const words = page.locator('#connecting h2');
    await expect(words).toHaveText('Nobody has done anything for half an hour, so the game was closed.');
    await page.waitForTimeout(7000); // longer than any other message
    await expect(words).toBeVisible();
    const button = page.locator('#connectingBack'), box = (await button.boundingBox())!, size = page.viewportSize()!;
    await expect(button).toHaveText(/Back/);
    if (options === phone) expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    await back(page);
    await mode(page).toBe('online');
    expect(errors).toEqual([]);
  } finally { await at.close(); }
});

test('a game that lets nobody in says why, and in words of its own if the page knows them', async ({ browser }) => {
  const at = host('SHUT', (page) => page.on('pageerror', (e) => errors.push(String(e))));
  try {
    for (const [words, said] of [['something newer', 'This game does not let you in.'], ['notFound', 'There is no game with this code.']] as const) {
      at.says.refuses = words;
      const page = await at.open(browser);
      await hit(page, '#titleList [data-i="1"]');
      await mode(page).toBe('online');
      await frames(page);
      await hit(page, '#onlineList [data-i="0"]');
      await expect(page.locator(words === 'notFound' ? '#toasts' : '#connecting h2')).toContainText(said);
    }
    expect(errors).toEqual([]);
  } finally { await at.close(); }
});
