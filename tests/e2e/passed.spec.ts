/**
 * In Firefox the lobby of Couchgames reads the controllers, and the game gets their buttons as messages. Such a controller next to one of
 * the same kind that the game reads itself: everything on the screen and in a fight is the same. The lobby is the pretended one of the SDK.
 */
import { expect, test, type Frame, type Page } from '@playwright/test';
import { openLobby, type Button, type TestLobby } from 'couchgames-sdk/playwright';
import { frames, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SLOW = { timeout: 30_000 }, XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b12)';
/** Ben's has a number, Cem's comes as messages */
const PEOPLE = [{ name: 'Ben', input: 'controller', pad: 0, padId: XBOX }, { name: 'Cem', input: 'controller', padId: XBOX }] as const;
const BOTH = ['Ben', 'Cem'] as const;

let lobby: TestLobby | null = null;
test.beforeEach(() => { test.setTimeout(120_000); });
test.afterEach(async () => { const it = lobby; lobby = null; await it?.close(); });

const modeOf = (frame: Frame) => frame.evaluate(() => (window as any).__ROTBOX__.mode as string);
const inMode = (frame: Frame, mode: string) => expect.poll(() => modeOf(frame), SLOW).toBe(mode);
const settled = (frame: Frame) => frames(frame as unknown as Page, 4);
/** All keys that are drawn in there, each of them once */
const caps = (frame: Frame, where: string) => frame.evaluate((css) => [...new Set([...document.querySelectorAll(`${css} kbd`)].filter((e) => e.checkVisibility()).map((e) => e.outerHTML))].sort(), where);
/** What everybody's hands say to the simulation, from now on. In a run online it is the prediction that gets it. */
const listen = (frame: Frame) => frame.evaluate(() => {
  const w = window as any, { sim } = w.__ROTBOX__, step = sim.step.bind(sim), predict = sim.predict.bind(sim), hear = (pid: number, input: any) => { w.HANDS[pid] = (w.HANDS[pid] ?? 0) | (input?.buttons ?? 0); };
  w.HANDS = {};
  sim.step = (inputs: any) => { for (const p of sim.players) hear(p.id, inputs instanceof Map ? inputs.get(p.id) : inputs[p.id]); return step(inputs); };
  sim.predict = (pid: number, input: any, again: boolean) => { if (!again) hear(pid, input); return predict(pid, input, again); };
  sim.god = true;
});
async function does(at: TestLobby, frame: Frame, name: string, pid: number, button: Button): Promise<number> {
  const heard = () => frame.evaluate((id) => (window as any).HANDS[id] as number ?? 0, pid);
  at.hold(name);
  await settled(frame);
  await frame.evaluate(() => { (window as any).HANDS = {}; });
  at.hold(name, { buttons: [button] });
  await expect.poll(heard, { ...SLOW, message: `${name}: ${button} does something` }).toBeGreaterThan(0);
  const out = await heard();
  at.hold(name);
  return out;
}
/** The first weapon with the right trigger, the second one with the left trigger and the left button */
const FIGHT = { rt: 1, lt: 2, x: 2 } as const;

test('at one screen: caps, hints and the fight are the same', async ({ browser, baseURL }) => {
  const at = lobby = await openLobby(browser, { game: `${baseURL}/`, shared: 'en', people: PEOPLE }), frame = await at.frame(), game = at.game();
  await inMode(frame, 'title');
  at.hold('Cem', { buttons: ['a'] });
  await inMode(frame, 'setup');
  at.hold('Cem');
  await settled(frame);
  await expect(game.locator('#slots .slot.on b.name')).toHaveText([...BOTH]);
  await expect(game.locator('#slots .device')).toHaveText(['Controller', 'Controller']);
  const [ben, cem] = [await caps(frame, '#slots .slot.on:nth-child(1)'), await caps(frame, '#slots .slot.on:nth-child(2)')];
  expect(ben.length).toBeGreaterThan(0);
  expect(cem).toEqual(ben);

  at.hold('Ben', { buttons: ['a'] });
  await expect(game.locator('#slots .ready')).toHaveCount(1);
  at.hold('Ben');
  await settled(frame);
  at.hold('Cem', { buttons: ['a'] });
  await inMode(frame, 'game');
  at.hold('Cem');
  await listen(frame);
  await frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.toSpawn = 1; sim.spawnAcc = -1e9; sim.zn = 0; });
  for (const [button, bit] of Object.entries(FIGHT)) for (const [pid, name] of BOTH.entries()) expect(await does(at, frame, name, pid, button as Button), `${name}: ${button}`).toBe(bit);

  await frame.evaluate(() => { (window as any).__ROTBOX__.sim.toSpawn = 0; });
  await inMode(frame, 'shop');
  await expect(game.locator('#shopCols .col')).toHaveCount(2);
  await settled(frame);
  const keys = (pid: number) => caps(frame, `#shopCols .col[data-p="${pid}"]`);
  await expect.poll(async () => (await keys(0)).length, SLOW).toBeGreaterThan(3);
  await expect.poll(async () => JSON.stringify(await keys(1)) === JSON.stringify(await keys(0)), SLOW).toBe(true);
  await shot(at.page(), 'passed-shop');
  at.check();
});

test('everybody at their own device: caps, hints and the fight are the same', async ({ browser, baseURL }) => {
  const at = lobby = await openLobby(browser, { game: `${baseURL}/`, mode: 'own', shared: 'en', people: PEOPLE }), all = [await at.frame('Ben'), await at.frame('Cem')] as const;
  for (const frame of all) await inMode(frame, 'lobby');
  for (const [i, name] of BOTH.entries()) {
    await settled(all[i]!);
    await expect(at.game(name).locator('#lobbySeats .device').first()).toHaveText('Controller');
  }
  // Only who leads is shown the way up to the settings
  const [ben, cem] = (await Promise.all(all.map((frame) => caps(frame, '#lobbySeats')))).map((keys) => keys.filter((k) => !k.includes('Arrow up'))) as [string[], string[]];
  expect(ben.length).toBeGreaterThan(0);
  expect(cem).toEqual(ben);
  await at.game('Ben').getByRole('button', { name: /Arena/ }).click();
  for (const name of BOTH) await at.game(name).locator('#lobbySeats button.sure:not(.on)').first().dispatchEvent('click');
  await at.game('Ben').getByRole('button', { name: 'Start game' }).click();
  for (const frame of all) { await inMode(frame, 'game'); await listen(frame); }
  for (const [button, bit] of Object.entries(FIGHT)) for (const [i, name] of BOTH.entries()) {
    const pid = await all[i]!.evaluate(() => (window as any).__ROTBOX__.net.own[0] as number);
    expect(await does(at, all[i]!, name, pid, button as Button), `${name}: ${button}`).toBe(bit);
  }
  // Whoever is gone loses the round, and is back for the shop that follows it
  await at.sleep('Ben');
  await inMode(all[1], 'shop');
  await at.wake('Ben');
  // The page may have noticed that the controller was gone, and then it waits in the pause
  await expect(async () => {
    if (await modeOf(all[0]) === 'pause') await at.press('Ben', 'start', 200);
    expect(await modeOf(all[0])).toBe('shop');
  }).toPass(SLOW);
  const keys = (frame: Frame) => caps(frame, '#shopCols .col');
  await expect.poll(async () => (await keys(all[0])).length, SLOW).toBeGreaterThan(3);
  await expect.poll(async () => JSON.stringify(await keys(all[1])) === JSON.stringify(await keys(all[0])), SLOW).toBe(true);
  at.check();
});
