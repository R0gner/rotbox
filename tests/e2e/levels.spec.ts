/** The turret goes up a level: in the lab, in the shop, and online, where the other player has to see it as well. */
import { expect, test, type Page } from '@playwright/test';
import { beginByKey, beginOnline, createOnline, frames, joinOnline, shot, state } from './helpers';
import { host } from './host';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
const watch = (page: Page) => page.on('pageerror', (e) => errors.push(String(e)));
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors).toEqual([]));

const sim = <T>(page: Page, what: string) => page.evaluate((code) => new Function('sim', `return ${code}`)((window as any).__ROTBOX__.sim), what) as Promise<T>;
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);

test('lab: every level of the turret has its name, its picture and its sentence, and stands there as itself', async ({ page }) => {
  await page.goto('/?lab=engineer');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  const panel = page.locator('#lab'), form = panel.locator('[data-form="abilities 1"]');
  await panel.locator('[data-a="ability"][data-v="turret"]').click();
  for (const [n, name] of [[2, 'Turret II · Flame Tower'], [3, 'Turret III · Rocket Tower'], [4, 'Turret IV · Storm Tower'], [5, 'Turret V · Bastion']] as const) {
    await panel.locator(`[data-a="abilityTier"][data-v="${n}"][data-s="1"]`).click();
    await expect(form).toContainText(name);
    await expect(form.locator('img')).toHaveAttribute('src', new RegExp(`ability-turret-${n}`));
  }
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const before = await sim<number>(page, 'sim.units.length');
  await tap(page, 'KeyE');
  await expect.poll(() => sim<number>(page, 'sim.units.length')).toBeGreaterThan(before);
  expect(await sim<number>(page, 'sim.units.at(-1).state & 7')).toBe(5);
  await shot(page, 'levels-lab');
});

test('lab: of a weapon with two forms one can choose, and what was chosen stays on the way up', async ({ page }) => {
  await page.goto('/?lab=engineer');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  const panel = page.locator('#lab'), form = panel.locator('[data-form="weapons 0"]'), choice = panel.locator('[data-forms="0"]'), tier = (n: number) => panel.locator(`[data-a="weaponTier"][data-v="${n}"][data-s="0"]`);
  await panel.locator('[data-a="weapon"][data-v="pistol"][data-s="0"]').click();
  await expect(choice).toBeHidden();
  await tier(2).click();
  await expect(form).toContainText('Pistol II · Last Word');
  await choice.getByText('Elbow Room').click();
  await expect(form).toContainText('Pistol II · Elbow Room');
  await expect(form.locator('img')).toHaveAttribute('src', /weapon-pistol-2b/);
  await expect(choice.locator('.on')).toContainText('Elbow Room');
  await tier(3).click();
  await expect(form).toContainText('Pistol III · Twin Fangs');
  await choice.getByText('Peacock').click();
  await expect(form).toContainText('Pistol III · Peacock');
  await tier(4).click();
  await expect(form).toContainText('Pistol IV · The Judge');
  expect(await sim(page, 'sim.players[0].weapons[0]')).toEqual({ id: 'pistol', tier: 4, forms: 3 });
  await expect(page.locator('#players .cell').first()).toContainText('Pistol IV');
  // What was chosen can be taken back one by one
  await choice.getByText('Last Word').click();
  expect(await sim(page, 'sim.players[0].weapons[0]')).toEqual({ id: 'pistol', tier: 4, forms: 2 });
  await shot(page, 'levels-forms');
});

test('shop: the gear says what the next level is, and buying it shows the new form without holding anybody up', async ({ page }) => {
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await tap(page, 'Space'); await beginByKey(page);
  await mode(page).toBe('game');
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    p.abilities[1] = { id: 'turret', tier: 1, xp: 1e4 };
    s.openShop();
    p.money = 900;
  });
  await mode(page).toBe('shop');
  await frames(page);
  const turret = page.locator('[data-gear="3"]'), details = page.locator('.about');
  await expect(turret).toHaveClass(/open/);
  await expect(turret.locator('.rise')).toHaveText('II');
  await turret.hover();
  await expect(turret).toHaveClass(/cur/);
  await tap(page, 'KeyR');
  await expect(details).toContainText('Level II brings');
  await expect(details).toContainText('Flame Tower');
  await shot(page, 'levels-offer');
  await tap(page, 'KeyR');
  await turret.click();
  const moment = page.locator('.levelup');
  await expect(moment.locator('b')).toHaveText('Turret II');
  await expect(moment.locator('small')).toHaveText('Flame Tower');
  expect(await moment.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  await page.waitForTimeout(500);
  await shot(page, 'levels-up');
  expect(await sim(page, 'sim.players[0].abilities[1]')).toEqual({ id: 'turret', tier: 2, xp: 1e4 });
  // It makes way for whoever goes on shopping
  await tap(page, 'ArrowDown');
  await page.waitForTimeout(250);
  await expect(moment).toHaveCount(0, { timeout: 100 });
  // The last level is the bigger moment
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.abilities[1].tier = 4; p.money = 2000; });
  await expect(turret).toContainText('V');
  await turret.click();
  await expect(page.locator('.levelup.last')).toContainText('Bastion');
  await page.waitForTimeout(700);
  await shot(page, 'levels-last');
  await expect(moment).toHaveCount(0);
});

test('online: one player levels up, the other one sees the new form', async ({ browser }) => {
  const { room, sent, open, close } = host('LVLS', watch);
  const a = await open(browser), b = await open(browser);
  await createOnline(a);
  await joinOnline(b);
  await b.keyboard.type('lvls'); await b.keyboard.press('Enter');
  await mode(b).toBe('lobby');
  await beginOnline(a);
  for (const p of [a, b]) await mode(p).toBe('game');

  const s = room.sim!;
  s.players[0]!.abilities[1] = { id: 'turret', tier: 1, xp: 1e4 };
  s.openShop();
  s.players[0]!.money = 900;
  for (const p of [a, b]) await mode(p).toBe('shop');
  await a.locator('[data-gear="3"]').click();
  await expect(a.locator('.levelup')).toContainText('Flame Tower');
  expect(s.players[0]!.abilities[1]).toEqual({ id: 'turret', tier: 2, xp: 1e4 });
  await expect.poll(() => sim<number>(b, 'sim.players[0].abilities[1].tier')).toBe(2);

  // The server hears about being ready only once the key has been held
  sent.length = 0; // in the lobby it was about the characters
  await tap(a, 'KeyC');
  await a.waitForTimeout(600);
  expect(sent).not.toContain('ready');
  await a.keyboard.down('KeyC');
  await expect.poll(() => s.players[0]!.ready).toBe(true);
  await a.waitForTimeout(500);
  await a.keyboard.up('KeyC');
  expect(sent.filter((m) => m === 'ready')).toHaveLength(1);

  s.startWave();
  s.god = true;
  for (const p of [a, b]) await mode(p).toBe('game');
  await a.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await expect.poll(async () => { await tap(a, 'KeyE'); return s.units.length; }).toBeGreaterThan(0);
  await expect.poll(() => sim<number>(b, 'sim.units.length && sim.units[0].state & 7')).toBe(2);
  // And its flames, as soon as somebody is there to burn
  const u = s.units[0]!;
  s.spawnZombie(0, u.x + 70, u.y, 0);
  await expect.poll(() => sim<boolean>(b, 'sim.units.some((u) => (u.state & 8) > 0)'), { intervals: [50] }).toBe(true);
  await close();
});
