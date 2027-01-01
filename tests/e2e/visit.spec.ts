/** Everybody on their own device, out of the lobby of Couchgames: the pages, the real server, and nobody types a code. The lobby is the pretended one of the SDK. */
import { expect, test, type Browser, type Frame, type Page } from '@playwright/test';
import { openLobby, type TestLobby } from 'couchgames-sdk/playwright';
import { frames, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Someone = Parameters<TestLobby['join']>[0];
const SLOW = { timeout: 30_000 };
const ADA: Someone = { name: 'Ada', input: 'keyboard' }, BEN: Someone = { name: 'Ben', input: 'touch' }, CEM: Someone = { name: 'Cem', input: 'keyboard' };

let lobby: TestLobby | null = null;
test.afterEach(async () => { const it = lobby; lobby = null; await it?.close(); });
test.beforeEach(() => { test.setTimeout(120_000); });
async function open(browser: Browser, baseURL: string | undefined, people: Someone[]): Promise<TestLobby> {
  lobby = await openLobby(browser, { game: `${baseURL}/`, mode: 'own', shared: 'en', people });
  for (const { name } of people) await inMode(lobby, name, 'lobby');
  return lobby;
}
const look = (frame: Frame) => frame.evaluate(() => {
  const r = (window as any).__ROTBOX__, { net, sim } = r;
  return {
    mode: r.mode as string, own: (net?.own ?? []) as number[], seats: (net?.seats ?? []) as string[], host: !!net?.host, names: (net?.profiles ?? []).map((p: any) => p.name) as string[], phase: sim.phase as string, paused: !!net?.pause,
    players: sim.players.map((p: any) => ({ x: p.x as number, y: p.y as number, char: p.char as string, cpu: !!p.cpu, gone: !!p.gone })) as { x: number; y: number; char: string; cpu: boolean; gone: boolean }[],
  };
});
const at = async (it: TestLobby, name: string) => look(await it.frame(name));
const inMode = (it: TestLobby, name: string, mode: string) => expect.poll(() => at(it, name).then((s) => s.mode, () => ''), { ...SLOW, message: `${name}: ${mode}` }).toBe(mode);
/** Everybody at these devices has chosen. The last one of them may begin, whoever that is. */
const chosen = async (it: TestLobby, names: string[]) => { for (const name of names) for (const b of await it.game(name).locator('#lobbySeats button.sure:not(.on)').all().then((all) => all.reverse())) await b.dispatchEvent('click'); };
const start = async (it: TestLobby, name: string) => { await it.game(name).getByRole('button', { name: 'Start game' }).click(); };
/**
 * Nobody fights in these tests, and a team that only stands there has lost after 13 seconds. So the game stands still, by
 * the menu of the lobby at one of the devices, whenever a page loads or a line is away: that takes as long as the machine
 * needs. It only runs where somebody walks or the time itself matters.
 */
const paused = (it: TestLobby, name: string, on: boolean) => expect.poll(async () => (await at(it, name)).paused, { ...SLOW, message: `${name}: ${on ? 'paused' : 'goes on'}` }).toBe(on);
const stop = async (it: TestLobby, by: string, names: string[]) => { it.pause(by); for (const name of names) await paused(it, name, true); };
const goOn = async (it: TestLobby, by: string, names: string[]) => { it.resume(by); for (const name of names) await paused(it, name, false); };
/** The menu is open before the run is there, so that it stands still from its beginning */
const startStill = async (it: TestLobby, name: string, by: string, names: string[]) => {
  await chosen(it, names);
  it.pause(by);
  await start(it, name);
  for (const n of names) { await inMode(it, n, 'game'); await paused(it, n, true); }
};

test('two devices: names and colours are there, one starts, one loads the page again, somebody comes late, somebody leaves', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [ADA, BEN]);
  for (const name of ['Ada', 'Ben']) {
    await expect(it.game(name).locator('#lobbySeats')).toContainText('Ada');
    await expect(it.game(name).locator('#lobbySeats')).toContainText('Ben');
    await expect(it.game(name).locator('#lobbyCode')).toBeHidden();
    await expect(it.game(name).getByRole('button', { name: 'Copy link' })).toHaveCount(0);
  }
  await shot(it.page('Ada'), 'visit-lobby');
  await shot(it.page('Ben'), 'visit-lobby-phone');
  // The same colour for the same person on both, and another one for each
  const colours = async (name: string) => it.game(name).locator('#lobbySeats .slot').evaluateAll((all) => all.slice(0, 2).map((e) => (e as HTMLElement).style.getPropertyValue('--c')));
  expect(await colours('Ada')).toEqual(await colours('Ben'));
  expect(new Set(await colours('Ada')).size).toBe(2);
  expect([(await at(it, 'Ada')).host, (await at(it, 'Ben')).host]).toEqual([true, false]);

  // Nobody has to wait for the host
  await startStill(it, 'Ben', 'Ada', ['Ada', 'Ben']);
  const [pid] = (await at(it, 'Ada')).own, before = (await at(it, 'Ben')).players[pid!]!.x;
  await goOn(it, 'Ada', ['Ada', 'Ben']);
  await it.page('Ada').keyboard.down('KeyD');
  await expect.poll(async () => Math.abs((await at(it, 'Ben')).players[pid!]!.x - before), SLOW).toBeGreaterThan(40);
  await it.page('Ada').keyboard.up('KeyD');
  await stop(it, 'Ada', ['Ada', 'Ben']);

  const mine = (await at(it, 'Ben')).own;
  await it.reload('Ben');
  await inMode(it, 'Ben', 'game');
  expect((await at(it, 'Ben')).own).toEqual(mine);

  expect(await it.join(CEM)).toBe(true);
  await inMode(it, 'Cem', 'game');
  await expect.poll(async () => (await at(it, 'Ada')).names.filter(Boolean).sort()).toEqual(['Ada', 'Ben', 'Cem']);

  it.leave('Ben');
  await expect.poll(async () => (await at(it, 'Ada')).players[mine[0]!]!.gone, SLOW).toBe(true);
  expect((await at(it, 'Cem')).mode).toBe('game');
  // Their place is free for them, too
  expect(await it.enter('Ben')).toBe(true);
  await inMode(it, 'Ben', 'game');
  it.check();
});

test('the host is gone: the next one decides, and gives it back', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [ADA, CEM]);
  await it.sleep('Ada');
  await expect.poll(async () => (await at(it, 'Cem')).host, SLOW).toBe(true);
  await it.wake('Ada');
  await expect.poll(async () => (await at(it, 'Ada')).host, SLOW).toBe(true);
  await expect.poll(async () => (await at(it, 'Cem')).host, SLOW).toBe(false);
  it.check();
});

/** What the contract asks for, and what is left of a phone lying on its side below the bars of a browser */
const PHONES = [{ width: 360, height: 560 }, { width: 390, height: 760 }, { width: 640, height: 320 }, { width: 844, height: 390 }];
test('a phone, upright and lying: everything can be read and tapped', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [BEN, ADA]), game = it.game('Ben');
  const fits = async (what: string) => {
    for (const size of PHONES) { await it.page('Ben').setViewportSize(size); await frames(await it.frame('Ben') as unknown as Page, 6); await shot(it.page('Ben'), `visit-${what}-${size.width}x${size.height}`); }
    // Lists scroll in a small window, so there everything has to be reached by scrolling
    expect((await it.tooSmall('Ben', PHONES, 44)).filter((x) => !x.endsWith('is cut off')), what).toEqual([]);
    for (const size of PHONES) {
      await it.page('Ben').setViewportSize(size);
      for (const b of await game.locator('.screen button:visible, #title button:visible').all()) await b.click({ trial: true, timeout: 5000 });
    }
    await it.page('Ben').setViewportSize(PHONES[2]!);
  };
  await fits('lobby');
  await game.getByRole('button', { name: 'Settings' }).tap();
  await inMode(it, 'Ben', 'settings');
  await fits('settings');
  await game.getByRole('button', { name: 'Back', exact: true }).tap();
  await inMode(it, 'Ben', 'lobby');
  await chosen(it, ['Ada', 'Ben']);
  it.pause('Ada'); // it stands still from its beginning, see startStill()
  await game.getByRole('button', { name: 'Start game' }).tap();
  await inMode(it, 'Ben', 'game');
  await paused(it, 'Ben', true);
  await fits('game');
  it.check();
});

test('two people at one laptop and one alone: each of them moves only their own, and a menu of the lobby stops the game for all', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [ADA, { name: 'Dora', input: 'controller', pad: 0, with: 'Ada' }, CEM]);
  await startStill(it, 'Cem', 'Ada', ['Ada', 'Cem']);
  const { own } = await at(it, 'Ada');
  expect(own).toHaveLength(2);
  const before = (await at(it, 'Cem')).players;
  await goOn(it, 'Ada', ['Ada', 'Cem']);
  it.hold('Dora', { left: [1, 0] });
  await expect.poll(async () => Math.abs((await at(it, 'Cem')).players[own[1]!]!.x - before[own[1]!]!.x), SLOW).toBeGreaterThan(40);
  it.hold('Dora');
  expect(Math.abs((await at(it, 'Cem')).players[own[0]!]!.x - before[own[0]!]!.x)).toBeLessThan(5);

  await stop(it, 'Ada', ['Cem']);
  await goOn(it, 'Ada', ['Cem']);
  it.check();
});

test('an arena is played to its end: every device tells the same result, once', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [ADA, CEM]);
  await it.game('Ada').getByRole('button', { name: /Arena/ }).click();
  const rounds = it.game('Ada').getByRole('button', { name: /^Rounds/ });
  while ((await rounds.textContent()) !== 'Rounds: 3') await rounds.click();
  await chosen(it, ['Ada', 'Cem']);
  await start(it, 'Ada');
  for (const name of ['Ada', 'Cem']) await inMode(it, name, 'game');
  // Ada stops playing her part: she is only gone for the rounds, which she loses
  await it.sleep('Ada');
  const cem = it.idOf('Cem');
  await expect.poll(async () => { const s = await at(it, 'Cem'); if (s.mode === 'shop') await (await it.frame('Cem')).evaluate(() => { const { net } = (window as any).__ROTBOX__; net.send({ t: 'ready', pid: net.own[0], on: true }); }); return s.mode; }, { timeout: 100_000, intervals: [500] }).toBe('over');
  await expect.poll(() => it.results.length).toBe(1);
  const [result] = it.results;
  expect(result).toMatchObject({ together: false, winners: [cem] });
  expect(result!.points[cem]).toBe(result!.rounds * 100);
  await expect(it.game('Cem').getByRole('button', { name: 'Back to the lobby' })).toBeVisible();
  await expect(it.game('Cem').getByRole('button', { name: 'Leave game' })).toHaveCount(0);
});

test('an old page loads itself again, and a line that breaks brings back the same place in the same run', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [ADA, CEM]);
  let old = true, lines = 0, cut = () => {};
  await it.page('Ada').routeWebSocket(/\/ws$/, (ws) => {
    if (old) { old = false; ws.onMessage(() => ws.send(JSON.stringify({ t: 'error', code: 'version' }))); return; }
    lines++;
    ws.connectToServer();
    cut = () => { void ws.close(); };
  });
  await it.reload('Ada');
  await expect.poll(() => old).toBe(false);
  await inMode(it, 'Ada', 'lobby');
  await startStill(it, 'Ada', 'Cem', ['Ada', 'Cem']);
  const { own } = await at(it, 'Ada'), time = () => it.frame('Ada').then((f) => f.evaluate(() => (window as any).__ROTBOX__.sim.time as number));
  const had = lines;
  cut();
  // It is back so soon that nothing is said about it
  await expect.poll(() => lines, SLOW).toBeGreaterThan(had);
  await expect(it.game('Ada').locator('#netStatus')).toBeHidden(SLOW);
  const before = await time();
  await goOn(it, 'Cem', ['Ada', 'Cem']);
  await expect.poll(time, SLOW).toBeGreaterThan(before);
  expect(await at(it, 'Ada')).toMatchObject({ own, mode: 'game' });
  it.check();
});

test('alone at a device: whatever is used last plays, without asking', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [{ name: 'Ben', input: 'keyboard' }]), frame = await it.frame('Ben');
  const plays = () => it.game('Ben').locator('#lobbySeats .device').first().textContent();
  expect(await plays()).toContain('Keyboard');
  const finger = (type: string) => frame.evaluate((t) => { dispatchEvent(new PointerEvent('pointerdown', { pointerType: t, bubbles: true })); }, type);
  await finger('touch');
  await expect.poll(plays).toContain('Touch');
  await it.page('Ben').keyboard.press('ArrowDown');
  await expect.poll(plays).toContain('Keyboard');
});

test('a silent loss of connection shows the sign and comes back into the same place', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [ADA, CEM]);
  await chosen(it, ['Ada', 'Cem']);
  await start(it, 'Ada');
  for (const name of ['Ada', 'Cem']) await inMode(it, name, 'game');
  const time = () => it.frame('Ada').then((f) => f.evaluate(() => (window as any).__ROTBOX__.sim.time as number));
  await expect.poll(time, SLOW).toBeGreaterThan(0.3);
  const { own } = await at(it, 'Ada');

  // Offline leaves the open WebSocket alone: no close event arrives, only snapshots stop
  await it.page('Ada').context().setOffline(true);
  const sign = it.game('Ada').locator('#netStatus');
  await expect(sign).toBeVisible({ timeout: 10_000 });
  const frozenAt = await time();
  await it.page('Ada').waitForTimeout(500);
  expect(await time()).toBe(frozenAt);

  await stop(it, 'Cem', ['Cem']);
  await it.page('Ada').context().setOffline(false);
  await expect(sign).toBeHidden(SLOW);
  await goOn(it, 'Cem', ['Ada', 'Cem']);
  await expect.poll(time, SLOW).toBeGreaterThan(frozenAt);
  expect(await at(it, 'Ada')).toMatchObject({ own, mode: 'game' });
  const before = (await at(it, 'Cem')).players[own[0]!]!.x;
  await it.page('Ada').keyboard.down('KeyD');
  await expect.poll(async () => Math.abs((await at(it, 'Cem')).players[own[0]!]!.x - before), SLOW).toBeGreaterThan(40);
  await it.page('Ada').keyboard.up('KeyD');
  it.check();
});

test('on a small phone lying on its side, messages about newcomers stay off the menu buttons', async ({ browser, baseURL }) => {
  const it = await open(browser, baseURL, [BEN]);
  await it.page('Ben').setViewportSize({ width: 780, height: 360 });
  await frames(await it.frame('Ben') as unknown as Page, 6);
  // Each message goes away after a few seconds, on a slow machine the first one before the second one is there. Here they stay until they are measured.
  await (await it.frame('Ben')).evaluate(() => { const { remove } = Element.prototype; Element.prototype.remove = function () { if (this.parentElement?.id !== 'toasts') remove.call(this); }; });
  expect(await it.join(ADA)).toBe(true);
  expect(await it.join(CEM)).toBe(true);
  const toasts = it.game('Ben').locator('#toasts > div');
  await expect(toasts).toHaveCount(2, SLOW);
  const frame = await it.frame('Ben');
  const overlaps = await frame.evaluate(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('#toasts > div')].map((e) => {
      e.style.animation = 'none';
      const r = e.getBoundingClientRect();
      e.style.animation = '';
      return { text: e.textContent ?? '', r };
    });
    const buttons = [...document.querySelectorAll<HTMLElement>('#lobbyList button')].filter((b) => b.checkVisibility()).map((b) => ({ text: b.textContent ?? '', r: b.getBoundingClientRect() }));
    const bad: string[] = [];
    for (const t of boxes) {
      if (t.r.left < -1 || t.r.top < -1 || t.r.right > innerWidth + 1 || t.r.bottom > innerHeight + 1) bad.push(`cut off: ${t.text}`);
      for (const b of buttons)
        if (Math.min(t.r.right, b.r.right) - Math.max(t.r.left, b.r.left) > 1 && Math.min(t.r.bottom, b.r.bottom) - Math.max(t.r.top, b.r.top) > 1)
          bad.push(`${t.text} overlaps ${b.text}`);
    }
    return bad;
  });
  expect(overlaps).toEqual([]);
  it.check();
});
