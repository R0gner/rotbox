/** The turret goes up a level: in the lab, in the shop, and online, where the other player has to see it as well. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { Room, type Link, type Member } from '../../server/room';
import { createOnline, frames, joinOnline, shot, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
const watch = (page: Page) => page.on('pageerror', (e) => errors.push(String(e)));
test.beforeEach(({ page }) => { errors = []; watch(page); });
test.afterEach(() => expect(errors).toEqual([]));

const sim = <T>(page: Page, what: string) => page.evaluate((code) => new Function('sim', `return ${code}`)((window as any).__ROTBOX__.sim), what) as Promise<T>;
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);

/** What the engineer finds in the shop: the turret one level up, and nothing else that could be selected first */
const stock = (s: any, pid: number, id: string, rarity: number) => {
  s.players[pid].money = 900;
  s.players[pid].offers = [{ kind: id === 'turret' ? 'ability' : 'weapon', id, price: 40, rarity, sold: false }];
};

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
  await expect(form).toContainText('Pistol III · Tapper');
  await choice.getByText('Fan Fire').click();
  await expect(form).toContainText('Pistol III · Fan Fire');
  await tier(4).click();
  await expect(form).toContainText('Pistol IV · The Judge');
  expect(await sim(page, 'sim.players[0].weapons[0]')).toEqual({ id: 'pistol', tier: 4, forms: 3 });
  await expect(page.locator('#players .cell').first()).toContainText('Pistol IV');
  // What was chosen can be taken back one by one
  await choice.getByText('Last Word').click();
  expect(await sim(page, 'sim.players[0].weapons[0]')).toEqual({ id: 'pistol', tier: 4, forms: 2 });
  await shot(page, 'levels-forms');
});

test('shop: the card says what the next level is, and buying it shows the new form without holding anybody up', async ({ page }) => {
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await tap(page, 'Space'); await tap(page, 'Enter');
  await mode(page).toBe('game');
  await page.evaluate((code) => {
    const s = (window as any).__ROTBOX__.sim, p = s.players[0];
    p.abilities[1] = { id: 'turret', tier: 1 };
    s.openShop();
    new Function('s', 'pid', 'id', 'rarity', `(${code})(s, pid, id, rarity)`)(s, 0, 'turret', 1);
  }, stock.toString());
  await mode(page).toBe('shop');
  await frames(page);
  const cols = page.locator('#shopCols');
  // The name stays, what the form is called is an addition
  await expect(cols.locator('[data-row="0"] b').first()).toHaveText('Turret II');
  await expect(cols).toContainText('Flame Tower');
  await shot(page, 'levels-offer');
  await page.locator('[data-row="0"]').first().click();
  const moment = page.locator('.levelup');
  await expect(moment.locator('b')).toHaveText('Turret II');
  await expect(moment.locator('small')).toHaveText('Flame Tower');
  expect(await moment.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  await page.waitForTimeout(500);
  await shot(page, 'levels-up');
  expect(await sim(page, 'sim.players[0].abilities[1]')).toEqual({ id: 'turret', tier: 2 });
  // It makes way for whoever goes on shopping
  await tap(page, 'ArrowDown');
  await page.waitForTimeout(250);
  await expect(moment).toHaveCount(0, { timeout: 100 });
  // The last level is the bigger moment
  await page.evaluate((code) => {
    const s = (window as any).__ROTBOX__.sim;
    s.players[0].abilities[1].tier = 4;
    new Function('s', 'pid', 'id', 'rarity', `(${code})(s, pid, id, rarity)`)(s, 0, 'turret', 4);
  }, stock.toString());
  await expect(cols).toContainText('Bastion');
  await page.locator('[data-row="0"]').first().click();
  await expect(page.locator('.levelup.last')).toContainText('Bastion');
  await page.waitForTimeout(700);
  await shot(page, 'levels-last');
  await expect(moment).toHaveCount(0);
});

/** A real room of the server, only that it lives in here, where the test can put something into the shop */
function host() {
  const room = new Room('LVLS', () => 4242), pages: Page[] = [], sent: string[] = [];
  let token = 0;
  let next = performance.now();
  const loop = setInterval(() => { for (; next <= performance.now(); next += 1000 / 60) room.tick(); }, 4);
  const open = async (browser: Browser): Promise<Page> => {
    const page = await (await browser.newContext()).newPage();
    watch(page);
    await page.routeWebSocket(/\/ws/, (ws) => {
      const link: Link = { send: (d) => ws.send(typeof d === 'string' ? d : Buffer.from(d)), backlog: 0 };
      let member: Member | null = null;
      ws.onMessage((data) => {
        if (typeof data !== 'string') { if (member) room.input(member, data); return; }
        const msg = JSON.parse(data);
        sent.push(msg.t);
        if (member) { room.message(member, msg); return; }
        const joined = room.join(link, String(token++), msg.players ?? 1, msg.chars, msg.profiles);
        if (joined !== 'full') member = joined;
      });
    });
    await page.goto('/');
    await expect(page.locator('body')).toHaveClass(/loaded/);
    pages.push(page);
    return page;
  };
  return { room, sent, open, close: async () => { clearInterval(loop); for (const p of pages) await p.context().close(); } };
}

test('online: one player levels up, the other one sees the new form', async ({ browser }) => {
  const { room, sent, open, close } = host();
  const a = await open(browser), b = await open(browser);
  await createOnline(a);
  await joinOnline(b);
  await b.keyboard.type('lvls'); await b.keyboard.press('Enter');
  await mode(b).toBe('lobby');
  await a.locator('#lobbyList [data-i="0"]').click();
  for (const p of [a, b]) await mode(p).toBe('game');

  const s = room.sim!;
  s.players[0]!.abilities[1] = { id: 'turret', tier: 1 };
  s.openShop();
  stock(s, 0, 'turret', 1);
  for (const p of [a, b]) await mode(p).toBe('shop');
  await expect(a.locator('#shopCols')).toContainText('Flame Tower');
  await a.locator('[data-row="0"]').first().click();
  await expect(a.locator('.levelup')).toContainText('Flame Tower');
  expect(s.players[0]!.abilities[1]).toEqual({ id: 'turret', tier: 2 });
  await expect.poll(() => sim<number>(b, 'sim.players[0].abilities[1].tier')).toBe(2);

  // The server hears about being ready only once the key has been held
  await tap(a, 'KeyE');
  await a.waitForTimeout(600);
  expect(sent).not.toContain('ready');
  await a.keyboard.down('KeyE');
  await expect.poll(() => s.players[0]!.ready).toBe(true);
  await a.waitForTimeout(500);
  await a.keyboard.up('KeyE');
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
