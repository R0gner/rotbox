/** Opened by the lobby of Couchgames: into a wave and back, in the set-ups people really have on one laptop. The lobby is the pretended one of the SDK. */
import { expect, test, type Browser, type Frame, type Page } from '@playwright/test';
import { openLobby, type Button, type TestLobby } from 'couchgames-sdk/playwright';
import { frames, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Someone = Parameters<TestLobby['join']>[0];
const SLOW = { timeout: 20_000 };
const KEYS: Someone = { name: 'Ada', input: 'keyboard' }, PAD: Someone = { name: 'Ben', input: 'controller', pad: 0 }, PHONE: Someone = { name: 'Cem', input: 'controller' }, OTHER: Someone = { name: 'Dora', input: 'controller' };

let lobby: TestLobby | null = null;
test.afterEach(async () => { const it = lobby; lobby = null; await it?.close(); });
async function open(browser: Browser, baseURL: string | undefined, people: Someone[], shared = 'en'): Promise<[TestLobby, Frame]> {
  lobby = await openLobby(browser, { game: `${baseURL}/`, shared, people, ...(process.env.SHOTS ? { sizes: { screen: { width: 960, height: 540 } } } : {}) });
  const frame = await lobby.frame();
  await expect.poll(() => look(frame).then((s) => s.mode), SLOW).toBe('title');
  return [lobby, frame];
}
const look = (frame: Frame) => frame.evaluate(() => {
  const r = (window as any).__ROTBOX__;
  return { mode: r.mode as string, phase: r.sim.phase as string, time: r.sim.time as number, players: r.sim.players.map((p: any) => ({ x: p.x as number, y: p.y as number, face: p.face as number, char: p.char as string, cpu: p.cpu as string | null, gone: p.gone as boolean, ammo: p.ammo })) };
});
const inMode = (frame: Frame, mode: string) => expect.poll(() => look(frame).then((s) => s.mode), SLOW).toBe(mode);
/** The game looks once for every picture, and a busy machine draws few of them */
const press = (at: TestLobby, name: string, button: Button) => at.press(name, button, 160);
/** Nobody comes, but the wave goes on: only the way of the input counts */
const calm = (frame: Frame) => frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = true; sim.toSpawn = 1; sim.spawnAcc = -1e9; sim.zn = 0; });
/** What stands where the lobby shows its code, in the sizes of laptops: the last quarter of the width, down to 9 % of the height. And what has no room below any more because of that. */
async function misplaced(at: TestLobby, frame: Frame): Promise<string[]> {
  const page = at.page(), usual = page.viewportSize()!, found: string[] = [];
  for (const [width, height] of [[1280, 640], [1280, 720], [1366, 768], [1536, 864], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await frames(frame as unknown as Page, 6);
    found.push(...await frame.evaluate(() => [...document.querySelectorAll<HTMLElement>('.screen button, .screen h2, .slot header, .col header, #close, #feed > *, #toasts > *')].flatMap((e) => {
      const b = document.createRange();
      b.selectNodeContents(e);
      const r = b.getBoundingClientRect();
      const covered = r.right > innerWidth * 0.75 && r.top < innerHeight * 0.09 && r.bottom > 0, below = !!e.closest('.list, .foot') && r.bottom > innerHeight;
      return e.checkVisibility() && r.width && (covered || below) ? [`${innerWidth}x${innerHeight} ${e.id || e.tagName} ${e.textContent} ${Math.round(r.top)}`] : [];
    })));
  }
  await page.setViewportSize(usual);
  return found;
}
/** The stick of a person moves their character, and only that one */
async function walks(at: TestLobby, frame: Frame, name: string, pid: number): Promise<void> {
  const before = (await look(frame)).players;
  at.hold(name, { left: [1, 0] });
  await expect.poll(async () => Math.abs((await look(frame)).players[pid]!.x - before[pid]!.x), SLOW).toBeGreaterThan(25);
  at.hold(name);
  const after = (await look(frame)).players;
  for (const [i, p] of before.entries()) if (i !== pid) expect(Math.hypot(after[i]!.x - p.x, after[i]!.y - p.y), `player ${i}`).toBeLessThan(5);
}
async function back(at: TestLobby, frame: Frame, name: string): Promise<void> {
  await press(at, name, 'start');
  await inMode(frame, 'pause');
  await press(at, name, 'up');
  await expect(at.game().locator('#pauseList .cur')).toHaveText(/Back to the lobby|Zurück zur Lobby/);
  await shot(at.page(), `lobby-pause-${name}`);
  await press(at, name, 'a');
  // The lobby asks, the game does not
  await at.page().getByRole('button', { name: 'Yes, stop' }).click();
  await expect.poll(() => at.playing, SLOW).toEqual([]);
}

test('keyboard with mouse and a real controller: from the lobby into a wave, and back', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [KEYS, PAD]), game = at.game(), page = at.page();
  await expect(game.locator('#titleList')).toContainText('Back to the lobby');
  await expect(game.locator('#titleList')).not.toContainText('Online');
  await page.keyboard.press('Enter', { delay: 120 });
  await inMode(frame, 'setup');
  await expect(game.locator('#slots .slot.on b.name')).toHaveText(['Ada', 'Ben']);
  await expect(game.locator('#slots .device')).toHaveText(['Keyboard', 'Controller']);
  // Everybody chooses for themselves
  const names = game.locator('#slots .slot.on .who strong'), [ada, ben] = await names.allTextContents();
  await press(at, 'Ben', 'right');
  await expect(names.nth(1)).not.toHaveText(ben!);
  await expect(names.nth(0)).toHaveText(ada!);
  await press(at, 'Ben', 'a');
  await inMode(frame, 'game');
  await calm(frame);
  expect((await look(frame)).players).toHaveLength(2);
  await walks(at, frame, 'Ben', 1);
  // The keyboard walks, the mouse aims
  const before = (await look(frame)).players[0]!;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await look(frame)).players[0]!.x - before.x, SLOW).toBeGreaterThan(25);
  await page.keyboard.up('KeyD');
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.move(width / 2, 60, { steps: 12 });
  await expect.poll(async () => Math.sin((await look(frame)).players[0]!.face), SLOW).toBeLessThan(-0.7);
  at.check();
  await back(at, frame, 'Ben');
});

test('a real controller and a phone as a controller: pushing the right stick of the phone aims and shoots', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [PAD, PHONE], 'de'), game = at.game();
  await expect(game.locator('#titleList')).toContainText('Zurück zur Lobby');
  await shot(at.page(), 'lobby-title');
  await press(at, 'Cem', 'a');
  await inMode(frame, 'setup');
  await expect(game.locator('#slots .slot.on b.name')).toHaveText(['Ben', 'Cem']);
  await expect(game.locator('#slots .device')).toHaveText(['Controller', 'Handy']);
  // Hints call the buttons of a phone by what stands on the phone
  await expect(game.locator('#setup .guide')).toContainText('OK');
  await press(at, 'Cem', 'a');
  await inMode(frame, 'game');
  await calm(frame);
  await walks(at, frame, 'Ben', 0);
  await walks(at, frame, 'Cem', 1);
  const shots = () => frame.evaluate(() => (window as any).__ROTBOX__.sim.bn as number);
  expect(await shots()).toBe(0);
  at.hold('Cem', { right: [0, -1] });
  await expect.poll(shots, SLOW).toBeGreaterThan(0);
  expect(Math.sin((await look(frame)).players[1]!.face)).toBeLessThan(-0.7);
  at.hold('Cem');
  at.check();
  await back(at, frame, 'Cem');
});

test('two phones and nothing else: through the shop into the next wave, and back', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [PHONE, OTHER]), game = at.game();
  await press(at, 'Cem', 'a');
  await inMode(frame, 'setup');
  await press(at, 'Dora', 'a');
  await inMode(frame, 'game');
  await calm(frame);
  await walks(at, frame, 'Dora', 1);
  await frame.evaluate(() => { (window as any).__ROTBOX__.sim.toSpawn = 0; });
  await inMode(frame, 'shop');
  await expect(game.locator('#shopCols .col')).toHaveCount(2);
  await expect(game.locator('#shopCols .col').first()).toContainText('Special');
  await shot(at.page(), 'lobby-shop');
  expect(await misplaced(at, frame)).toEqual([]);
  for (const name of ['Cem', 'Dora']) at.hold(name, { buttons: ['y'] });
  await inMode(frame, 'game');
  for (const name of ['Cem', 'Dora']) at.hold(name);
  expect(await frame.evaluate(() => (window as any).__ROTBOX__.sim.wave)).toBe(2);
  at.check();
  await back(at, frame, 'Dora');
});

test('in the middle of a run people fall asleep, come back, change what they play with, leave and come', async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const [at, frame] = await open(browser, baseURL, [KEYS, PAD, PHONE]), game = at.game(), toasts = game.locator('#toasts');
  const cpu = (pid: number) => expect.poll(async () => (await look(frame)).players[pid]!.cpu, SLOW);
  await press(at, 'Ben', 'a');
  await inMode(frame, 'setup');
  // Somebody who is still choosing a figure has a card already, nobody waits for them
  at.choosing('Cem');
  await expect(game.locator('#slots .device').nth(2)).toHaveText('Choosing a figure');
  await shot(at.page(), 'lobby-setup');
  expect(await misplaced(at, frame)).toEqual([]);
  await press(at, 'Ben', 'a');
  await inMode(frame, 'game');
  await calm(frame);
  await cpu(2).toBe('normal');
  at.choosing('Cem', false);
  await cpu(2).toBe(null);

  await at.sleep('Ben');
  await cpu(1).toBe('normal');
  await expect(toasts).toContainText('Ben is away, a bot takes over');
  expect((await look(frame)).mode).toBe('game');
  await at.wake('Ben');
  await cpu(1).toBe(null);

  // From a phone to a real controller: the same character goes on
  await at.change('Cem', { pad: 1 });
  const x = (await look(frame)).players[2]!.x;
  at.hold('Cem', { left: [1, 0] });
  await expect.poll(async () => Math.abs((await look(frame)).players[2]!.x - x), SLOW).toBeGreaterThan(25);
  at.hold('Cem');

  at.leave('Ben');
  await expect.poll(async () => (await look(frame)).players[1]!.gone, SLOW).toBe(true);
  expect(await at.join(OTHER)).toBe(true);
  await expect.poll(async () => (await look(frame)).players[1]!.gone, SLOW).toBe(false);
  await expect(toasts).toContainText('Dora joined');
  await expect(game.locator('#players')).toContainText('Dora');

  // The lobby lies over the game: it stands still
  at.pause();
  await frame.waitForTimeout(300);
  const { time } = await look(frame);
  await frame.waitForTimeout(400);
  expect((await look(frame)).time).toBe(time);
  at.resume();
  await expect.poll(async () => (await look(frame)).time, SLOW).toBeGreaterThan(time);

  // The page is loaded again: the run is still there, with everybody
  await at.reload();
  const again = await at.frame();
  await inMode(again, 'pause');
  expect((await look(again)).players.map((p) => p.gone)).toEqual([false, false, false]);
  at.check();
});

test('after a defeat whoever has just come can start the next run, and a keyboard that belongs to nobody helps out', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [PHONE]), game = at.game(), { keyboard } = at.page();
  for (const mode of ['setup', 'game']) { await keyboard.press('Enter', { delay: 120 }); await inMode(frame, mode); }
  expect((await look(frame)).players).toHaveLength(1);
  await calm(frame);
  await keyboard.press('Escape', { delay: 120 });
  await inMode(frame, 'pause');
  await expect(game.locator('#pause .whose')).toHaveCount(1);
  await keyboard.press('Escape', { delay: 120 });
  await inMode(frame, 'game');
  // Everybody is away: nobody would see what a bot does
  await at.sleep('Cem');
  await inMode(frame, 'pause');
  expect((await look(frame)).players[0]!.cpu).toBe(null);
  await at.wake('Cem');
  await press(at, 'Cem', 'b');
  await inMode(frame, 'game');
  await frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = false; for (const p of sim.players) { p.invuln = 0; sim.hurtPlayer(p, 9999, 0, 0); } });
  await inMode(frame, 'over');
  await expect(game.locator('#overList')).toContainText('Back to the lobby');
  await at.join(OTHER);
  at.leave('Cem');
  await frame.waitForTimeout(1200); // presses right after a defeat do not count
  await press(at, 'Dora', 'a');
  await inMode(frame, 'game');
  expect((await look(frame)).players).toHaveLength(1);
  await expect(game.locator('#players')).toContainText('Dora');
  at.check();
});
