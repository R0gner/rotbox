import { expect, test, type Page } from '@playwright/test';
import { begin, createOnline, fakePads, frames, joinOnline, press, shot, state } from './helpers';

/** The defibrillator as it is played: pressed it shocks, held next to somebody who is down it revives. Both recharge separately. */
/* eslint-disable @typescript-eslint/no-explicit-any */
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode, { timeout: 15_000 });
const seat = (page: Page) => page.addInitScript(() => {
  localStorage.setItem('rotbox.char0', 'medic');
  if (!localStorage.getItem('rotbox.setup')) localStorage.setItem('rotbox.setup', JSON.stringify({ mode: 'waves', rounds: 3, bots: [{ char: 'tank', skill: 'easy' }] }));
});
const field = (page: Page) => page.evaluate(() => {
  const r = (window as any).__ROTBOX__, s = r.sim, p = s.players[r.net?.own[0] ?? 0];
  return { cd: p.weaponCd[1], mend: p.mend, mendCd: p.mendCd, struck: Array.from({ length: s.zn }, (_, i) => s.zhp[i]).filter((h) => h < 1e6).length, alive: s.players.map((o: any) => o.alive) };
});
/** Nobody disturbs: three zombies that stand still in front of the medic, and the friend stays where it is */
const calm = (page: Page) => page.evaluate(() => {
  const s = (window as any).__ROTBOX__.sim, p = s.players[0];
  s.god = true; s.toSpawn = 0; s.zn = 0; s.barrels = []; s.map.solid.fill(0);
  for (const dx of [90, 150, 210]) s.spawnZombie(0, p.x + dx, p.y, 0);
  for (let i = 0; i < 3; i++) { s.zrise[i] = 0; s.zstun[i] = 1e9; s.zhp[i] = 1e6; }
});
const fall = (page: Page) => page.evaluate(() => {
  const s = (window as any).__ROTBOX__.sim, [p, o] = s.players;
  s.god = false;
  o.x = o.px = p.x - 30; o.y = o.py = p.y; o.invuln = 0; o.stats.dodge = 0;
  s.hurtPlayer(o, 1e5, o.x + 9, o.y);
});

test('controller: X shocks, held next to a friend who is down it revives, and the panel shows both', async ({ page }) => {
  await fakePads(page, 1);
  await seat(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await press(page, 0, 0);
  await begin(page);
  await mode(page).toBe('game');
  await calm(page);
  await page.evaluate(() => { (window as any).pads[0].axes[2] = 1; });
  await frames(page, 6);
  const cell = page.locator('#players .cell[data-info^="weapon:defib"]');
  await expect(cell.locator('.mend')).toBeVisible();
  await press(page, 0, 2);
  await expect.poll(async () => (await field(page)).struck).toBe(3);
  expect((await field(page)).cd).toBeGreaterThan(4);
  await shot(page, 'defib-shock');
  // The shock still recharges, but reviving has its own cooldown
  await fall(page);
  await expect.poll(async () => (await field(page)).alive[1]).toBe(false);
  await page.evaluate(() => { (window as any).pads[0].buttons[2].pressed = true; });
  await expect.poll(async () => (await field(page)).mend).toBeGreaterThan(0.5);
  await expect(cell.locator('.left')).toHaveText(/^\d\.\d s$/);
  await shot(page, 'defib-mend');
  await expect.poll(async () => (await field(page)).alive[1], { timeout: 15_000 }).toBe(true);
  await page.evaluate(() => { (window as any).pads[0].buttons[2].pressed = false; });
  await expect(cell.locator('.mend')).toHaveText(/^(2[0-2]|1\d)$/);
  await shot(page, 'defib-revived');
});

test('online: the shock is predicted, and the prediction agrees', async ({ browser }) => {
  const open = async (path: string) => {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(() => { localStorage.setItem('rotbox.char0', 'medic'); localStorage.setItem('rotbox.setup', JSON.stringify({ mode: 'waves', rounds: 3, bots: [] })); });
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
  await a.keyboard.press('AltLeft', { delay: 80 });
  let most = 0;
  for (let i = 0; i < 12; i++) { most = Math.max(most, Math.abs((await state(a)).correction)); await a.waitForTimeout(40); }
  expect(most).toBeLessThan(12);
  const own = (await state(a)).own[0]!, cd = (p: Page) => p.evaluate((i) => (window as any).__ROTBOX__.sim.players[i].weaponCd[1] as number, own);
  // The cooldown runs on this screen, as predicted
  expect(await cd(a)).toBeGreaterThan(3);
  expect((await state(b)).players[own]!.weapons[1]!.id).toBe('defib');
});
