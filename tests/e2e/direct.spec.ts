/** Who computes the game, in real browsers. The way to the server is made longer, as from home: a page only computes if its lines are clearly shorter. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { beginOnline, createOnline, fakePads, frames, joinOnline, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const LATER = 50;
let errors: string[] = [];
/** plays: by itself, so that a wave lasts for as long as slow browsers need */
interface Device { score?: number; direct?: boolean; code?: string; plays?: boolean }
async function open(browser: Browser, { score = 100, direct = true, code, plays }: Device = {}): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
  await page.addInitScript(([later, lines]) => {
    if (!lines) delete (window as any).RTCPeerConnection;
    const own = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage')!;
    // Everything from the server a little later, in order
    Object.defineProperty(WebSocket.prototype, 'onmessage', { ...own, set(hear: (e: MessageEvent) => void) { own.set!.call(this, (e: MessageEvent) => { setTimeout(() => hear(e), later as number); }); } });
  }, [LATER, direct] as const);
  await page.goto(`/?score=${score}${plays ? '&bot=1' : ''}${code ? `#${code}` : ''}`);
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
  if (plays) return page;
  if (code) await joinOnline(page); else await createOnline(page);
  return page;
}
const mode = (page: Page, wanted: string) => expect.poll(async () => (await state(page)).mode, { timeout: 20_000 }).toBe(wanted);
const who = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.net?.computes as string | undefined);
const computes = (page: Page, wanted: string) => expect.poll(() => who(page), { timeout: 45_000 }).toBe(wanted);
/** From now on this page remembers how far wave and clock ever went back, and everything that was said */
const watch = (page: Page) => page.evaluate(() => {
  const seen = (window as any).seen = { back: 0, most: 0, modes: [] as string[] };
  setInterval(() => {
    const r = (window as any).__ROTBOX__, shown = r.net?.buffer?.[0]?.time as number | undefined;
    if (seen.modes.at(-1) !== r.mode) seen.modes.push(r.mode);
    if (shown === undefined) return;
    seen.back = Math.max(seen.back, seen.most - shown);
    seen.most = Math.max(seen.most, shown);
  }, 10);
});
const seen = (page: Page) => page.evaluate(() => (window as any).seen as { back: number; modes: string[] });
/** Weapons: the own ones, also while somebody carries what was in a crate */
const mine = (page: Page) => page.evaluate(() => {
  const { sim, net } = (window as any).__ROTBOX__, p = sim.players[net.own[0]];
  return { own: [...net.own] as number[], wave: sim.wave as number, money: p.money as number, weapons: (p.aside ?? p).weapons.map((w: { id: string }) => w.id) as string[], char: p.char as string, gone: p.gone as boolean };
});
/** Goes on, and nobody was thrown out of anything */
async function goesOn(page: Page, { money, ...before }: Awaited<ReturnType<typeof mine>>, modes = ['game']): Promise<void> {
  const from = (await state(page)).time;
  await expect.poll(async () => (await state(page)).time, { timeout: 15_000 }).toBeGreaterThan(from + 0.5);
  const after = await mine(page);
  expect(after).toMatchObject(before);
  expect(after.money).toBeGreaterThanOrEqual(money);
  const { back, modes: all } = await seen(page);
  expect(back).toBeLessThan(0.5);
  expect(all).toEqual(modes);
}
/** Two in the same network in the first wave, the page of the first one computes */
async function pair(browser: Browser) {
  const a = await open(browser), { code } = await state(a), b = await open(browser, { score: 1, code, plays: true });
  await Promise.all([mode(b, 'lobby'), computes(a, 'me'), computes(b, 'page')]);
  await beginOnline(a);
  await Promise.all([a, b].map((p) => mode(p, 'game')));
  await Promise.all([a, b].map(watch));
  await expect.poll(async () => (await state(b)).time).toBeGreaterThan(1);
  return { a, b, code, before: { a: await mine(a), b: await mine(b) } };
}
/** Opens the menu of somebody, and closes it */
async function pause(page: Page): Promise<void> { await page.keyboard.press('Escape'); await mode(page, 'pause'); await frames(page); }

const cases: Record<string, (browser: Browser) => Promise<void>> = {
  'alone this page computes, and with a second one in the same network it changes only when nobody notices': async (browser) => {
    const a = await open(browser), { code } = await state(a);
    await computes(a, 'me');
    await beginOnline(a);
    await mode(a, 'game');
    await watch(a);
    const before = await mine(a), b = await open(browser, { score: 1, code, plays: true });
    await mode(b, 'game');
    await computes(b, 'server');
    // The line stands for long, but there is a wave
    await a.waitForTimeout(4500);
    expect(await who(a)).toBe('server');
    // A menu holds the game for everybody, the shop does the same
    await pause(a);
    await a.locator('#pauseList button', { hasText: 'Settings' }).click();
    const note = a.locator('#settingsNote');
    await Promise.all([computes(a, 'me'), computes(b, 'page')]);
    // Whoever looks at it sees it
    await expect(note).toHaveText('Connection: direct, the game runs on this device');
    await a.keyboard.press('Escape');
    await mode(a, 'pause');
    await a.keyboard.press('Escape');
    await mode(a, 'game');
    await goesOn(a, before, ['game', 'pause', 'settings', 'pause', 'game']);
  },
  'a third one without a direct line comes and leaves again': async (browser) => {
    const { a, b, code, before } = await pair(browser), c = await open(browser, { direct: false, code });
    await mode(c, 'game');
    await Promise.all([a, b, c].map((p) => computes(p, 'server')));
    await Promise.all([goesOn(a, before.a), goesOn(b, before.b)]);
    await c.evaluate(() => (window as any).__ROTBOX__.net.leave());
    await pause(a);
    // One of the two: a page that could not keep up while the third browser started is not asked again
    await expect.poll(async () => (await Promise.all([a, b].map(who))).sort().join(), { timeout: 45_000 }).toBe('me,page');
    await a.keyboard.press('Escape');
    await mode(a, 'game');
    await goesOn(b, before.b);
  },
  'whoever computes closes the page': async (browser) => {
    const { a, b, before } = await pair(browser);
    await a.close({ runBeforeUnload: false });
    await computes(b, 'server');
    await goesOn(b, before.b);
    expect((await state(b)).players[0]!.gone).toBe(false);
  },
  'whoever computes hides the page': async (browser) => {
    const { a, b, before } = await pair(browser), hide = (hidden: boolean) => a.evaluate((on) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => on });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true);
    await computes(b, 'server');
    await goesOn(b, before.b);
    await hide(false);
    await goesOn(a, before.a);
  },
  'the page that computes is loaded again': async (browser) => {
    const { a, b, before } = await pair(browser);
    await a.reload();
    await expect(a.locator('body')).toHaveClass(/loaded/, { timeout: 45_000 });
    await mode(a, 'game');
    await goesOn(b, before.b);
    await watch(a);
    await goesOn(a, before.a);
  },
};
test.beforeEach(() => { errors = []; });
for (const [name, play] of Object.entries(cases)) test(name, async ({ browser }) => {
  test.setTimeout(120_000); // up to three browsers, on a busy machine as well
  await play(browser);
  expect(errors).toEqual([]);
  for (const c of browser.contexts()) await c.close();
});
