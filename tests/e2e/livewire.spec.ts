import { expect, test, type Page } from '@playwright/test';
import { begin, beginByKey, fakePads, frames, press, shot, startLocal, state, stick } from './helpers';

/** Poles and the swing with every kind of input. Nothing here aims with a second stick or a mouse: the way one walks is enough. */
/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel' });

const open = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('rotbox.char0', 'livewire'));
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
};
/** An empty field, and one zombie far away that keeps the wave going */
const calm = (page: Page) => page.evaluate(() => {
  const s = (window as any).__ROTBOX__.sim, p = s.players[0];
  s.god = true; s.toSpawn = 0; s.zn = 0; s.barrels = []; s.map.solid.fill(0);
  s.spawnZombie(0, p.x, p.y + 900, 0);
  s.zstun[0] = 1e9; s.zhp[0] = 1e6;
  (window as any).home = { x: p.x, y: p.y };
});
/** So far to the right of where the wave began */
const stand = (page: Page, dx: number) => page.evaluate((d) => {
  const p = (window as any).__ROTBOX__.sim.players[0], home = (window as any).home;
  p.x = p.px = home.x + d; p.y = p.py = home.y;
}, dx);
const poles = (page: Page) => page.evaluate(() => (window as any).__ROTBOX__.sim.units.filter((u: any) => u.kind === 'pylon').map((u: any) => Math.round(u.x - (window as any).home.x)) as number[]);
const wire = (page: Page) => page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; return { sling: p.sling as number, side: p.side as number, hub: Math.round(p.hubX - (window as any).home.x), cd: p.abilityCd[0] as number }; });
const ROUND = 2;

/** Two poles in a row, onto the first, on to the second, and off. What walks and presses is up to the kind of input. */
async function play(page: Page, right: (on: boolean) => Promise<void>, swing: () => Promise<void>, pole: () => Promise<void>, button: string): Promise<void> {
  await calm(page);
  await right(true);
  await pole();
  await expect.poll(async () => (await poles(page)).length).toBe(1);
  // They go on walking until the pole stands, on a slow machine quite far: the next one still has to be in reach
  await stand(page, 200);
  await pole();
  await expect.poll(async () => (await poles(page)).length).toBe(2);
  const [first, second] = (await poles(page)) as [number, number];
  await stand(page, first - 260);
  await swing();
  await expect.poll(async () => await wire(page)).toMatchObject({ sling: ROUND, hub: first });
  // The button says that it does something, although the swing recharges only after it
  await expect(page.locator(button)).not.toHaveClass(/waits/);
  await shot(page, `swing-${button.length}`);
  await swing();
  await expect.poll(async () => await wire(page)).toMatchObject({ hub: second });
  await expect.poll(async () => (await wire(page)).sling).toBe(ROUND);
  await right(false);
  await swing();
  await expect.poll(async () => (await wire(page)).sling).not.toBe(ROUND);
  await expect.poll(async () => (await wire(page)).sling).toBe(0);
  expect((await wire(page)).cd).toBeGreaterThan(0);
  expect((await state(page)).players[0]!.alive).toBe(true);
}

test('keys alone: a pole, a swing, on to the next one and off', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Enter', { delay: 60 });
  await frames(page);
  await beginByKey(page);
  await expect.poll(async () => (await state(page)).mode).toBe('game');
  // Let go for a few pictures, otherwise a second press right after it looks like one long one
  const key = async (code: string) => { await page.keyboard.press(code, { delay: 60 }); await frames(page); };
  await play(page, (on) => (on ? page.keyboard.down('KeyD') : page.keyboard.up('KeyD')), () => key('KeyQ'), () => key('KeyE'), '#players .cell[data-info^="ability:swing"]');
});

test('controller: the left stick alone says where to', async ({ page }) => {
  await fakePads(page, 1);
  await open(page);
  await press(page, 0, 0);
  await begin(page);
  await expect.poll(async () => (await state(page)).mode).toBe('game');
  await play(page, (on) => stick(page, 0, on ? 1 : 0, 0), () => press(page, 0, 4), () => press(page, 0, 5), '#players .cell[data-info^="ability:swing"]');
});

test('fingers: one on the stick, one taps', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })).newPage();
  await open(page);
  await startLocal(page);
  await expect(page.locator('#thumbs')).toBeVisible();
  const cdp = await page.context().newCDPSession(page), points = new Map<number, { x: number; y: number }>();
  const tell = async (type: string) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points].map(([id, p]) => ({ id, ...p })) } as any); await frames(page, 3); };
  const lift = async (id: number) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, ...points.get(id)! }] } as any); points.delete(id); await frames(page, 3); };
  const tap = async (selector: string) => {
    const b = (await page.locator(selector).boundingBox())!;
    points.set(2, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
    await tell('touchStart');
    await lift(2);
  };
  const right = async (on: boolean) => {
    if (!on) return lift(1);
    points.set(1, { x: 130, y: 260 }); await tell('touchStart');
    points.set(1, { x: 190, y: 260 }); await tell('touchMove');
  };
  await play(page, right, () => tap('#thumbs .ability1'), () => tap('#thumbs .ability2'), '#thumbs .ability1');
  await expect(page.locator('#thumbs .ability1')).toHaveClass(/waits/);
  await page.context().close();
});
