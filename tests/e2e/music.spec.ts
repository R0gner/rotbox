import { expect, test, type Page } from '@playwright/test';
import { fakePads, frames, go, press, shot, startLocal, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
});
test.afterEach(() => expect(errors).toEqual([]));

const open = async (page: Page) => { await page.goto('/'); await expect(page.locator('body')).toHaveClass(/loaded/); await frames(page); };
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const music = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.music as { files: string[]; failed: string[]; piece: string; decoded: Record<string, number>; playing: Record<string, { fade: number; position: number; cutoff: number }> });
/** The pieces that take turns in the menu, in their order */
const PIECES = ['crowd-hammer', 'clean-soul', 'groove-grove'];
const moment = (track: string) => (PIECES.includes(track) ? 'menu' : track);
/** What the only track that plays is for, null while there is none or a crossfade is running */
const track = (page: Page) => expect.poll(async () => { const all = Object.keys((await music(page)).playing); return all.length === 1 ? moment(all[0]!) : null; }, { timeout: 15_000 });
const row = (page: Page, text: string | RegExp) => page.locator('#soundList button', { hasText: text });
async function openSound(page: Page): Promise<void> {
  await go(page, 'Settings', 'Sound');
  await mode(page).toBe('sound');
}

test('the sound menu changes both volumes with keys, mouse and controller, and they are remembered', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).padCount = 1; });
  await openSound(page);
  await expect(row(page, 'Music')).toContainText('60 %');
  await expect(row(page, 'Effects')).toContainText('80 %');
  await shot(page, 'sound');
  await tap(page, 'ArrowLeft');
  await expect(row(page, 'Music')).toContainText('50 %');
  await press(page, 0, 13); await press(page, 0, 15); await press(page, 0, 15); await press(page, 0, 15);
  await expect(row(page, 'Effects')).toContainText('100 %'); // and no further
  await row(page, 'Effects').click();
  await expect(row(page, 'Effects')).toContainText('0 %');
  await tap(page, 'KeyM');
  await expect(row(page, /^Sound:/)).toContainText('off');
  await tap(page, 'Escape');
  await mode(page).toBe('settings');
  await expect(page.locator('#settingsList .cur')).toHaveText('Sound');

  await open(page);
  await openSound(page);
  await expect(page.locator('#soundList button')).toHaveText([/50 %/, /\D0 %/, /off/, 'Back']);
});

test('the tracks load and decode, follow the game and go on where they were', async ({ page }) => {
  await open(page);
  await page.locator('#title h1').click(); // browsers play nothing before that
  await track(page).toBe('menu');
  // One piece and the waves, the rest has time
  await expect.poll(async () => (await music(page)).files.map(moment)).toEqual(['menu', 'wave']);
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  await track(page).toBe('wave');
  const { piece } = await music(page);
  await expect.poll(async () => (await music(page)).files).toEqual([piece, 'wave', 'boss']);
  await expect.poll(async () => (await music(page)).playing.wave!.cutoff).toBeGreaterThan(1000);
  await tap(page, 'Escape');
  await expect.poll(async () => (await music(page)).playing.wave!.cutoff).toBeLessThan(500);
  await tap(page, 'Escape');
  await expect.poll(async () => (await music(page)).playing.wave!.position).toBeGreaterThan(3);
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 4; s.openShop(); });
  await track(page).toBe('menu');
  // The same piece, and further on
  await expect.poll(async () => (await music(page)).playing[piece]?.position ?? 0).toBeGreaterThan(2);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.startWave(); });
  await track(page).toBe('boss');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.openShop(); });
  await track(page).toBe('menu');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.startWave(); });
  await track(page).toBe('wave');
  const now = await music(page);
  expect(now.playing.wave!.position).toBeGreaterThan(4);
  expect(now.failed).toEqual([]);
  expect(Object.keys(now.decoded).length).toBeLessThanOrEqual(2);
});

test('in the arena it is quiet before a round, changes with the ring, and the menu plays in the shop', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem('rotbox.setup', JSON.stringify({ mode: 'arena', rounds: 3, bots: [{ char: 'medic', skill: 'easy' }] })));
  await open(page);
  await page.locator('#title h1').click();
  await track(page).toBe('menu');
  // One piece and the waves, the rest has time
  await expect.poll(async () => (await music(page)).files.map(moment)).toEqual(['menu', 'wave']);
  await startLocal(page);
  await expect.poll(async () => (await music(page)).playing.wave?.cutoff ?? 0).toBeGreaterThan(900); // not muffled like in a pause
  await expect(page.locator('#hold')).toBeHidden({ timeout: 10_000 });
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; for (const p of s.players) p.hp = p.stats.maxHp = 1e6; });
  await expect.poll(async () => (await music(page)).playing.wave!.cutoff).toBeGreaterThan(4000);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.arena.t = 20; });
  await track(page).toBe('boss');
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.openShop(); });
  await track(page).toBe('menu');
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 4; s.startWave(); });
  await track(page).toBe('wave'); // the fifth round is no boss
  expect((await music(page)).failed).toEqual([]);
});

test('the game starts without waiting for the music, and plays without it', async ({ page }) => {
  let ask = 0;
  await page.route(/\/(?!effects-)[^/]*\.ogg/, async (route) => { ask++; await route.abort(); });
  await open(page);
  await startLocal(page);
  await expect.poll(() => ask).toBe(5); // every piece of the menu is tried
  const { time } = await state(page);
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(time);
  expect((await music(page)).playing).toEqual({});
});

test('after the end of a piece the next one plays', async ({ page }) => {
  await open(page);
  await page.locator('#title h1').click();
  await track(page).toBe('menu');
  const { piece } = await music(page), next = PIECES[(PIECES.indexOf(piece) + 1) % PIECES.length]!;
  await go(page, 'Dev', 'Sound lab');
  await mode(page).toBe('soundlab');
  const lab = page.locator('#soundlab');
  await expect(lab.locator('article b').filter({ hasText: /^(Crowd Hammer|Clean Soul|Groove Grove)$/ })).toHaveCount(3);
  // A piece has no loop point, and stops at its end
  await expect(lab.locator('[data-a=seam]')).toHaveCount(2);
  const play = lab.locator(`[data-a=track][data-v=${next}]`), bar = lab.locator(`[data-slide=${next}]`);
  await play.click();
  await expect(play).toHaveText('Pause');
  await expect.poll(async () => (await music(page)).playing[next]?.position ?? 0, { timeout: 15_000 }).toBeGreaterThan(1);
  const { width, height } = (await bar.boundingBox())!;
  await bar.click({ position: { x: width - 4, y: height / 2 } });
  await expect.poll(async () => (await music(page)).playing[next]?.position ?? 0).toBeGreaterThan(180);
  await expect(play).toHaveText('Play', { timeout: 15_000 });
  await expect(bar).toContainText('0:00');
  await tap(page, 'Escape');
  await mode(page).toBe('dev');
  await track(page).toBe('menu');
  expect(Object.keys((await music(page)).playing)).toEqual([piece]); // the game has its own turn

  await page.evaluate((id) => { const m = (window as any).__ROTBOX__.tracks; m.seek(id, 1e6); }, piece);
  await expect.poll(async () => Object.keys((await music(page)).playing)).toEqual([]);
  await expect.poll(async () => Object.keys((await music(page)).playing), { timeout: 15_000 }).toEqual([next]);
  const now = await music(page);
  expect(now.playing[next]!.position).toBeLessThan(5);
  expect(now.failed).toEqual([]);
  expect(Object.keys(now.decoded).length).toBeLessThanOrEqual(2);
});

test('the credits below the sound menu fit on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 832, height: 384 });
  await open(page);
  await openSound(page);
  const note = page.locator('#soundNote');
  await expect(note).toHaveText('Music: Kevin MacLeod (CC-BY 4.0): Crowd Hammer, Clean Soul, Groove Grove, Cephalopod, Obliteration');
  const lines = await note.evaluate((e) => { const { lineHeight, fontSize } = getComputedStyle(e); return e.clientHeight / (parseFloat(lineHeight) || parseFloat(fontSize) * 1.2); });
  expect(lines).toBeLessThan(3.5); // the word in front has a line of its own
  const box = (await note.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(384);
});
