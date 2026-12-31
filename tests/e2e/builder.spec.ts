import { expect, test, type Page } from '@playwright/test';
import { begin, createOnline, fakePads, frames, joinOnline, press, shot, startLocal, state, stick } from './helpers';

/** The builder as it is played: build a wall, hop over it, lay a trap. With the keyboard, with a controller, and online. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode, { timeout: 15_000 });
const field = (page: Page) => page.evaluate(() => {
  const r = (window as any).__ROTBOX__, s = r.sim, p = s.players[r.net?.own[0] ?? 0];
  return { x: p.x, y: p.y, air: p.form > 0, traps: s.zones.length, ammo: p.ammo[1], units: s.units.map((u: any) => u.kind).join(), wall: s.units.find((u: any) => u.kind === 'wall')?.x as number | undefined, cd: p.abilityCd[0] };
});
const seat = (page: Page) => page.addInitScript(() => { localStorage.setItem('rotbox.char0', 'builder'); });
/** Nobody disturbs, and nothing stands in the way */
const calm = (page: Page) => page.evaluate(() => {
  const s = (window as any).__ROTBOX__.sim;
  s.god = true; s.toSpawn = 0; s.zn = 0; s.barrels = []; s.map.solid.fill(0);
  s.spawnZombie(0, 60, 60, 0);
  s.zstun[0] = 1e9;
});
const built = (page: Page) => expect.poll(async () => (await field(page)).units, { timeout: 15_000 }).toBe('wall');

test('keyboard: a wall takes its time, Q hops over it, Alt lays a trap', async ({ page }) => {
  await seat(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.keyboard.press('Space', { delay: 80 });
  await startLocal(page);
  await calm(page);
  await page.mouse.move(1500, 470);
  await frames(page, 10);
  await page.keyboard.press('KeyE', { delay: 250 });
  await expect.poll(async () => (await field(page)).units).toBe('site');
  await page.waitForTimeout(2000);
  expect((await field(page)).units).toBe('site');
  await shot(page, 'builder-site');
  await built(page);
  const before = await field(page);
  await page.keyboard.press('KeyQ', { delay: 80 });
  await expect.poll(async () => { const f = await field(page); return !f.air && f.x > f.wall!; }).toBe(true);
  expect(before.x).toBeLessThan(before.wall!);
  await page.keyboard.press('AltLeft', { delay: 80 });
  await expect.poll(async () => (await field(page)).traps).toBe(1);
  expect((await field(page)).ammo).toBe(2);
  await shot(page, 'builder-trap');
});

test('controller: calling off with the attack button does not attack, B hops over the wall', async ({ page }) => {
  await fakePads(page, 1);
  await seat(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await press(page, 0, 0);
  await begin(page);
  await mode(page).toBe('game');
  await calm(page);
  await page.evaluate(() => { const w = window as any; w.swings = 0; w.pads[0].axes[2] = 1; const f = () => { if (w.__ROTBOX__.sim.players[0].weaponCd[0] > 0) w.swings++; requestAnimationFrame(f); }; f(); });
  const hold = (b: number, on: boolean) => page.evaluate(([i, v]) => { (window as any).pads[0].buttons[i as number].pressed = v; }, [b, on] as const);
  await hold(3, true); await frames(page, 8);
  await hold(0, true); await frames(page, 8);
  await hold(3, false); await frames(page, 8);
  await hold(0, false); await frames(page, 8);
  expect([await page.evaluate(() => (window as any).swings), (await field(page)).units]).toEqual([0, '']);
  await press(page, 0, 3);
  await built(page);
  await stick(page, 0, 1, 0);
  await page.waitForTimeout(500);
  const before = await field(page);
  expect(before.x).toBeLessThan(before.wall!);
  await press(page, 0, 1);
  await expect.poll(async () => (await field(page)).x).toBeGreaterThan(before.wall! + 25);
  await stick(page, 0, 0, 0);
  await press(page, 0, 2);
  await expect.poll(async () => (await field(page)).traps).toBe(1);
});

test('online: both see the wall, the hop and the trap, and the prediction agrees', async ({ browser }) => {
  const open = async (path: string) => {
    const page = await (await browser.newContext()).newPage();
    await seat(page);
    await page.goto(path);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    return page;
  };
  const a = await open('/');
  await createOnline(a);
  const b = await open(`/#${(await state(a)).code}`);
  await joinOnline(b);
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');
  await a.bringToFront();
  await a.mouse.move(1500, 470);
  await frames(a, 10);
  await a.keyboard.press('KeyE', { delay: 250 });
  await expect.poll(async () => (await field(b)).units).toContain('site');
  await expect.poll(async () => (await field(a)).units, { timeout: 15_000 }).toContain('wall');
  const before = await field(a);
  await a.keyboard.press('KeyQ', { delay: 80 });
  let most = 0;
  for (let i = 0; i < 12; i++) { most = Math.max(most, Math.abs((await state(a)).correction)); await a.waitForTimeout(40); }
  const after = await field(a);
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(80);
  expect(most).toBeLessThan(12);
  await a.keyboard.press('AltLeft', { delay: 80 });
  await expect.poll(async () => (await field(b)).traps).toBe(1);
  const own = (await state(a)).own[0]!;
  // Nobody moves any more, the other window may only be a moment late
  await expect.poll(async () => { const [here, there] = [(await state(a)).players[own], (await state(b)).players[own]]; return Math.hypot(here.x - there.x, here.y - there.y); }).toBeLessThan(8);
});
