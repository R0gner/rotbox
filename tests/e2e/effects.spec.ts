import { expect, test, type Page } from '@playwright/test';
import { fakePads, go, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel' });
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
});
test.afterEach(() => expect(errors).toEqual([]));

const effects = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.effects as { drawn: number; lost: string[]; bytes: number; complete: boolean; refused: boolean });
/** Counts the voices from now on */
const listen = (page: Page) => page.addInitScript(() => {
  const own = AudioBufferSourceNode.prototype.start;
  (window as any).heard = 0;
  AudioBufferSourceNode.prototype.start = function (...a) { if (!(this.context instanceof OfflineAudioContext)) (window as any).heard++; own.apply(this, a as []); };
});
const heard = (page: Page) => page.evaluate(() => (window as any).heard as number);
const open = async (page: Page) => { await page.goto('/'); await expect(page.locator('body')).toHaveClass(/loaded/); };
/** Asks which packs the page fetches. Not in the name of a file from the build: three addresses, whatever they are called. */
const packs = (page: Page) => { const all: string[] = []; page.on('request', (r) => { if (/effects-\w+-[^/]*\.ogg$/.test(r.url())) all.push(r.url()); }); return all; };
/** Four characters played by the computer against a big wave, then the shop, and another one with a boss */
async function play(page: Page): Promise<void> {
  const wave = (n: number) => page.evaluate((n) => { const s = (window as any).__ROTBOX__.sim; s.wave = n - 1; for (const p of s.players) p.money = 900; s.openShop(); }, n);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.god = true; s.players[0].cpu = 'hard'; ['gunner', 'pyro', 'engineer'].forEach((c, i) => { s.addPlayer(i + 1, c).cpu = 'hard'; }); });
  await page.waitForTimeout(6000);
  await wave(15);
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; if (s.phase === 'shop') s.startWave(); });
  await page.waitForTimeout(9000);
}

test('in a run nothing is drawn and nothing is left out, and only what it needs is decoded', async ({ page }) => {
  const asked = packs(page);
  await listen(page);
  await open(page);
  await page.locator('#title h1').click();
  await expect.poll(async () => (await effects(page)).complete, { timeout: 15_000 }).toBe(true);
  await startLocal(page);
  await play(page);
  expect(await heard(page)).toBeGreaterThan(100);
  const { drawn, lost, bytes } = await effects(page);
  expect({ drawn, lost }).toEqual({ drawn: 0, lost: [] });
  // All of them are 140 MB
  expect(bytes).toBeGreaterThan(10e6);
  expect(bytes).toBeLessThan(120e6);
  expect(new Set(asked).size).toBe(3);
  expect(asked).toHaveLength(3);
});

test('a browser that cannot decode them draws what it needs, and nothing ahead', async ({ page }) => {
  await page.addInitScript(() => { OfflineAudioContext.prototype.decodeAudioData = () => Promise.reject(new DOMException('no Ogg', 'EncodingError')); });
  await listen(page);
  await open(page);
  await page.locator('#title h1').click();
  await expect.poll(async () => (await effects(page)).refused, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(1000);
  expect((await effects(page)).drawn).toBeLessThan(10); // the click
  await startLocal(page);
  await play(page);
  expect(await heard(page)).toBeGreaterThan(100);
  const { drawn } = await effects(page);
  expect(drawn).toBeGreaterThan(20);
  expect(drawn).toBeLessThan(900);
});

test('without the files it is drawn as well', async ({ page }) => {
  await page.route(/effects-\w+-[^/]*\.ogg$/, (route) => route.abort());
  await listen(page);
  await open(page);
  await page.locator('#title h1').click();
  await go(page, 'Settings');
  await expect.poll(() => heard(page)).toBeGreaterThan(0);
  expect(await effects(page)).toMatchObject({ complete: false, refused: false });
  expect((await state(page)).mode).toBe('settings');
});

test('muted, no file is loaded, and all of them once it is heard again', async ({ page }) => {
  const asked = packs(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('was')) { sessionStorage.setItem('was', '1'); localStorage.setItem('rotbox.muted', '1'); } });
  await open(page);
  await page.locator('#title h1').click();
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);
  await page.keyboard.press('KeyM');
  await expect.poll(() => asked.length, { timeout: 15_000 }).toBe(3);
  await expect.poll(async () => (await effects(page)).bytes, { timeout: 15_000 }).toBeGreaterThan(1e6);
  expect((await effects(page)).drawn).toBe(0);
});
