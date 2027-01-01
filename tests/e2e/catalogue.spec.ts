import { expect, test, type Page } from '@playwright/test';
import { fakePads, frames, go, press, shot, state } from './helpers';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await fakePads(page, 1);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 40 }); await frames(page, 3); };
const tab = (page: Page) => page.locator('#catalogue nav .cur');
const row = (page: Page, name: string) => page.locator('#catalogue .row', { has: page.locator(`div > b:text-is("${name}")`) });
const current = (page: Page) => page.locator('#catalogue .row.cur > div > b');
const last = (page: Page) => page.locator('#catalogue .row').last();
const enter = (page: Page) => go(page, 'Dev', /[CK]atalog/);

test('keyboard: open the catalogue, change sections, go down to the last entry and back', async ({ page }) => {
  for (let i = 0; i < 3; i++) await tap(page, 'ArrowDown');
  await expect(page.locator('#titleCorners .cur')).toHaveText('Dev');
  await tap(page, 'Enter');
  await mode(page).toBe('dev');
  for (let i = 0; i < 2; i++) await tap(page, 'ArrowDown');
  await expect(page.locator('#devList .cur')).toHaveText('Catalog');
  await tap(page, 'Enter');
  await mode(page).toBe('catalogue');
  await expect(tab(page)).toHaveText('Characters');
  await expect(current(page)).toHaveText('All-Rounder');
  await shot(page, 'catalogue');

  await tap(page, 'ArrowRight');
  await expect(tab(page)).toHaveText('Weapons');
  await expect(current(page)).toHaveText('Pistol');
  await expect(row(page, 'Pistol')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#catalogue h4').first()).toHaveText('Guns');
  await tap(page, 'ArrowUp'); // the sections follow each other in one list
  await expect(tab(page)).toHaveText('Characters');
  await expect(current(page)).toHaveText('Livewire');
  await tap(page, 'KeyA');
  await expect(tab(page)).toHaveText('Enemies');

  await expect(last(page)).not.toHaveClass(/cur/);
  await page.keyboard.down('ArrowDown'); // held: it repeats and stops at the end
  await expect(last(page)).toHaveClass(/cur/);
  await page.keyboard.up('ArrowDown');
  await expect(current(page)).toHaveText('The Gravedigger');
  await expect(last(page)).toBeInViewport({ ratio: 1 });
  await tap(page, 'Enter'); // there is nothing to confirm
  await mode(page).toBe('catalogue');

  await tap(page, 'Escape');
  await mode(page).toBe('dev');
  await expect(page.locator('#devList .cur')).toHaveText('Catalog');
});

test('mouse: open the catalogue, jump, turn the wheel to the last entry and go back', async ({ page }) => {
  await enter(page);
  await mode(page).toBe('catalogue');
  await page.locator('#catalogue nav').getByRole('button', { name: 'Items' }).click();
  await expect(tab(page)).toHaveText('Items');
  await expect(row(page, 'Old Steak')).toBeInViewport({ ratio: 1 });
  await expect(row(page, 'Old Steak').locator('.pos')).toHaveText('+12 Max health');
  await expect(row(page, 'Cold Coffee').locator('.neg')).toContainText('Regeneration');

  await expect(last(page)).not.toBeInViewport();
  await page.mouse.move(960, 700);
  await expect(async () => {
    await page.mouse.wheel(0, 1500);
    await expect(last(page)).toBeInViewport({ ratio: 1, timeout: 200 });
  }).toPass();
  await expect(tab(page)).toHaveText('Enemies');
  await expect(current(page)).toHaveCount(0); // the selection is for the keys

  await page.getByRole('button', { name: 'Close' }).click();
  await mode(page).toBe('dev');
});

test('controller: sections with left and right, B goes back', async ({ page }) => {
  await enter(page);
  await mode(page).toBe('catalogue');
  await press(page, 0, 15);
  await press(page, 0, 15);
  await expect(tab(page)).toHaveText('Abilities');
  await press(page, 0, 13);
  await expect(current(page)).toHaveText('Dive Roll');
  await press(page, 0, 1);
  await mode(page).toBe('dev');
});

test('nothing sticks out in either language, whatever the window looks like', async ({ page }) => {
  for (const lang of ['en', 'de']) {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await enter(page);
    await mode(page).toBe('catalogue');
    for (const [width, height] of [[1920, 1080], [1280, 720], [820, 900], [420, 800]] as const) {
      await page.setViewportSize({ width, height });
      const wide = await page.evaluate(() => {
        const edge = document.querySelector('#catalogue .entries')!.getBoundingClientRect();
        return [...document.querySelectorAll<HTMLElement>('#catalogue .row, #catalogue .row *, #catalogue header *')].filter((e) => {
          const r = e.getBoundingClientRect(), up = e.parentElement!.getBoundingClientRect();
          const cut = getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1;
          return r.right > edge.right + 1 || (!e.closest('em') && (cut || r.right > up.right + 1));
        }).map((e) => `${e.tagName} ${e.textContent}`);
      });
      expect(wide, `${lang} ${width}`).toEqual([]);
    }
    await page.setViewportSize({ width: 1920, height: 1080 });
  }
});
