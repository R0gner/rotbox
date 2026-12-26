import { expect, test, type Page } from '@playwright/test';
import { waveCount } from '../../src/sim/content';
import { fakePads, frames, press, seats, shot, startLocal, state, stick } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await fakePads(page);
  await page.goto('/?seed=5');
  await expect(page.locator('body')).toHaveClass(/loaded/);
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const tap = async (page: Page, key: string) => { await page.keyboard.press(key, { delay: 60 }); await frames(page); };
const push = async (page: Page, pad: number, x: number, y: number) => { await stick(page, pad, x, y); await frames(page); await stick(page, pad, 0, 0); await frames(page); };

/** Medkit, armor, a new weapon, a second item, an ability. Then the shop after a wave with some numbers. */
async function openShop(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    s.players.forEach((p: any) => {
      p.stats.regen = 0.4;
      p.items = { plaster: 1, clover: 2 };
      Object.assign(p.round, { time: 62, alive: 58, taken: 34, hurt: 5, crits: 12, biggest: 44, lifesteal: 7, regen: 21 });
      p.round.by = {
        pistol: { damage: 600, kills: 21, uses: 142, tries: 142, hits: 87 }, bat: { damage: 300, kills: 9, uses: 30, tries: 30, hits: 24 },
        grenade: { damage: 100, kills: 3, uses: 4, tries: 0, hits: 0 }, dash: { damage: 0, kills: 0, uses: 9, tries: 0, hits: 0 },
      };
    });
    s.openShop();
    s.players.forEach((p: any) => {
      p.money = 500;
      p.offers = [
        { kind: 'medkit', price: 9, sold: false }, { kind: 'item', id: 'vest', rarity: 1, price: 30, sold: false }, { kind: 'weapon', id: 'katana', rarity: 3, price: 90, sold: false },
        { kind: 'item', id: 'energy', rarity: 2, price: 50, sold: false }, { kind: 'ability', id: p.abilities[0].id, rarity: 0, price: 48, sold: false },
      ];
    });
  });
  await mode(page).toBe('shop');
  await frames(page);
}
async function startWithKeyboard(page: Page): Promise<void> {
  await tap(page, 'Space');
  await tap(page, 'Enter');
  await mode(page).toBe('game');
}
const current = (page: Page) => page.locator('#shopCols .cur');

test('Enter buys, right goes from reroll to ready', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await expect(current(page)).toHaveAttribute('data-row', '1');
  await expect(page.locator('.change')).toContainText('0 → 4');
  await expect(page.locator('.change')).toContainText('Hits do 21% less damage');
  await shot(page, 'shop-offers');
  await tap(page, 'Enter');
  const s = await state(page);
  expect([s.phase, s.players[0].money, s.players[0].ready]).toEqual(['shop', 470, false]);

  for (let i = 0; i < 4; i++) await tap(page, 'KeyS');
  await expect(current(page)).toHaveAttribute('data-row', '5');
  await expect(current(page)).toContainText('Reroll');
  await tap(page, 'KeyD');
  await expect(current(page)).toHaveText('Ready');
  await tap(page, 'ArrowLeft');
  await expect(current(page)).toContainText('Reroll');
  await tap(page, 'ArrowRight');
  await tap(page, 'KeyW');
  await expect(current(page)).toHaveAttribute('data-row', '4');
  await tap(page, 'KeyS'); await tap(page, 'KeyD');
  await tap(page, 'Enter');
  await expect.poll(async () => (await state(page)).wave).toBe(2);
});

test('whoever still holds the trigger when the shop opens buys nothing', async ({ page }) => {
  await startWithKeyboard(page);
  await page.keyboard.down('Space');
  await frames(page);
  await openShop(page);
  await frames(page, 10);
  await page.keyboard.up('Space');
  expect((await state(page)).players[0].money).toBe(500);
});

test('left and right choose the slot of a new weapon, Enter buys into it', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await tap(page, 'KeyS');
  const slot = page.locator('[data-row="2"] [data-slot].on');
  await expect(slot).toContainText('replaces Pistol');
  await tap(page, 'KeyD');
  await expect(slot).toContainText('replaces Baseball Bat');
  await expect(page.locator('.change')).toContainText('(compared to Baseball Bat)');
  await shot(page, 'shop-slot');
  await tap(page, 'Enter');
  expect((await state(page)).players[0].weapons.map((w: any) => w.id)).toEqual(['pistol', 'katana']);
});

test('Tab turns the pages: own stats and the last round', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await tap(page, 'Tab');
  await expect(page.locator('nav .on')).toHaveText('My stats');
  const cells = (stat: string) => page.locator(`.sheet [data-info^="stat:${stat}:"] > *`);
  await expect(cells('greed')).toHaveText(['Coins', '112%', '–', '112%']);
  await expect(cells('regen')).toHaveText(['Regeneration', '0/s', '+0.4/s', '0.4/s']);
  // The sentences are in the info box
  await cells('regen').first().hover();
  await expect(page.locator('#info')).toContainText('You heal 24 health per minute.');
  await expect(page.locator('#info')).toContainText('Total0.4/s');
  await page.mouse.move(5, 5);
  await shot(page, 'shop-stats');
  await tap(page, 'Tab');
  await expect(page.locator('nav .on')).toHaveText('Last round');
  const lines = page.locator('.line:has(.share)');
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0)).toContainText('Pistol');
  await expect(lines.nth(0)).toContainText('60%');
  await expect(lines.nth(0)).toContainText('21 kills · 142 shots · 61% hit');
  await expect(lines.nth(2)).toContainText('used 4×');
  await expect(page.locator('.page')).toContainText('34 (5 hits)');
  await shot(page, 'shop-round');
  await tap(page, 'KeyD');
  await expect(page.locator('.scope .on')).toContainText('Whole run');
  // Reroll and ready are below every page
  await tap(page, 'KeyW'); await tap(page, 'KeyA');
  await expect(current(page)).toContainText('Reroll');
  await tap(page, 'Tab');
  await expect(page.locator('nav .on')).toHaveText('Offers');

  await page.getByText('Last round').click();
  await expect(page.locator('.scope .on')).toContainText('Whole run');
  await page.locator('[data-scope="wave"]').click();
  await expect(page.locator('.scope .on')).toContainText('Wave 1');
});

test('pointing at an offer shows what it changes without buying it', async ({ page }) => {
  await startLocal(page);
  await openShop(page);
  await page.locator('[data-row="3"]').hover();
  await expect(page.locator('.change')).toContainText('Your weapons attack 18% faster.');
  await page.locator('[data-slot="1"]').hover();
  await expect(page.locator('.change')).toContainText('(compared to Baseball Bat)');
  expect((await state(page)).players[0].money).toBe(500);
});

test('controllers and the keyboard turn pages for themselves, also while waiting', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await tap(page, 'Space');
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await press(page, 0, 9);
  await mode(page).toBe('game');
  await openShop(page);
  const on = (i: number) => page.locator('.col').nth(i).locator('nav .on');
  await expect(page.locator('.col').nth(0).locator('nav kbd')).toHaveText(['LB', 'RB']);
  await expect(page.locator('.col').nth(1).locator('nav kbd')).toHaveText('Tab');
  await press(page, 0, 8);
  await expect(on(0)).toHaveText('My stats');
  await expect(on(1)).toHaveText('Offers');
  await tap(page, 'Tab'); await tap(page, 'Tab');
  await expect(on(1)).toHaveText('Last round');
  // B: back to the offers, once more to the ready button
  await press(page, 0, 1); await press(page, 0, 1); await press(page, 0, 0);
  expect((await state(page)).players[0].ready).toBe(true);
  await press(page, 0, 8); await press(page, 0, 8);
  await expect(on(0)).toHaveText('Last round');
  await push(page, 0, 1, 0);
  await expect(page.locator('.col').nth(0).locator('.scope .on')).toContainText('Whole run');
  expect((await state(page)).players[0].ready).toBe(true);
});

test('fits on small and large screens with one to four players', async ({ page }) => {
  test.setTimeout(120_000);
  for (let n = 1; n <= 4; n++) {
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await page.evaluate(() => { (window as any).padCount = 4; });
    for (let i = 0; i < n; i++) await press(page, i, 0);
    await startLocal(page);
    await openShop(page);
    for (const [width, height] of [[1280, 640], [1920, 1080]] as const) {
      await page.setViewportSize({ width, height });
      for (const name of ['offers', 'stats', 'round']) {
        await frames(page);
        await shot(page, `fit-${n}-${height}-${name}`);
        const cols = await page.locator('#shop .col').all();
        expect(cols).toHaveLength(n);
        let right = 0;
        for (const c of cols) {
          const r = (await c.boundingBox())!, foot = (await c.locator('.foot').boundingBox())!;
          expect(r.x).toBeGreaterThanOrEqual(right);
          expect(r.y + r.height).toBeLessThanOrEqual(height);
          expect(foot.y + foot.height).toBeLessThanOrEqual(r.y + r.height);
          right = r.x + r.width;
          // Nothing sticks out sideways
          expect(await c.evaluate((e) => [e, ...e.querySelectorAll('.page, nav, .foot, .change')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className))).toEqual([]);
        }
        expect(right).toBeLessThanOrEqual(width);
        for (let i = 0; i < n; i++) await press(page, i, 8);
      }
    }
  }
});

/** Many different items, a stat at its limit, one that has got worse and the longest names */
async function dress(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    s.players.forEach((p: any, i: number) => {
      // The forms with the longest names in either language
      p.weapons = [{ id: 'sword', tier: i % 2 ? 4 : 2 }, { id: i % 2 ? 'pistol' : 'sword', tier: i % 2 ? 2 : 4 }];
      p.abilities[1] = { id: 'turret', tier: i % 2 ? 2 : 3 };
      for (const id of ['steak', 'boots', 'scope', 'gloves', 'coffee', 'magnet', 'plate', 'plaster', 'clover', 'dice', 'watch', 'piggy', 'vest', 'vest', 'berserk', 'berserk', 'supply', 'serum', 'oath', 'target', 'card']) s.giveItem(p, id);
      p.stats.dodge = 60;
    });
    s.openShop();
  });
  await mode(page).toBe('shop');
  await frames(page);
}
/** Everything on the page with the stats that is not in sight, cut off or not in its column */
const untidy = (page: Page, all = true): Promise<string[]> => page.evaluate((whole) => [...document.querySelectorAll<HTMLElement>('.page.stats')].flatMap((box) => {
  const found: string[] = [], room = box.getBoundingClientRect(), rows = [...box.querySelectorAll<HTMLElement>('.value')], shown = [...box.querySelectorAll<HTMLElement>('.sheet *')].filter((e) => !(e instanceof SVGElement) && e.checkVisibility());
  if (rows.length !== 25) found.push(`${rows.length} rows`);
  if (whole && box.scrollHeight > box.clientHeight + 1) found.push(`${box.scrollHeight} px in ${box.clientHeight}`);
  for (const e of shown) {
    const r = e.getBoundingClientRect(), range = document.createRange();
    if (r.right > room.right + 1 || r.left < room.left - 1 || (whole && r.bottom > room.bottom + 1)) found.push(`outside: ${e.textContent}`);
    if (e.children.length || !e.textContent) continue;
    range.selectNodeContents(e);
    const text = range.getBoundingClientRect();
    if (text.width > r.width + 1 || text.height > e.closest<HTMLElement>('.value, .top, .arm, .skills > div, .items > span')!.getBoundingClientRect().height + 3) found.push(`cut off: ${e.textContent}`);
  }
  // One right edge per column, two of them where the halves stand next to each other
  for (const n of [1, 2, 3]) {
    const edges = new Set(rows.map((r) => { const c = r.children[n]!, range = document.createRange(); range.selectNodeContents(c); return c.textContent ? Math.round(range.getBoundingClientRect().right) : -1; }).filter((x) => x >= 0));
    if (Math.max(...edges) - Math.min(...edges) > 1 && edges.size > 2) found.push(`column ${n} ends at ${[...edges]}`);
  }
  return found;
}), all);

for (const lang of ['en', 'de']) test(`all stats are in sight at once, nothing is cut off (${lang})`, async ({ page }) => {
  test.setTimeout(120_000);
  for (const [players, sizes] of [[2, [[1920, 1080], [1366, 768], [1280, 720]]], [4, [[1920, 1080]]]] as const) {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await page.evaluate(() => { (window as any).padCount = 4; });
    for (let i = 0; i < players; i++) await press(page, i, 0);
    await startLocal(page);
    await dress(page);
    for (let i = 0; i < players; i++) await press(page, i, 8);
    await expect(page.locator('.sheet')).toHaveCount(players);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await frames(page);
      expect.soft(await untidy(page), `${players} at ${width} x ${height}`).toEqual([]);
    }
  }
});

test('the page with the stats scrolls by keyboard and controller where it is too long, the buttons below stay selected', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await tap(page, 'Space');
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await press(page, 0, 9);
  await mode(page).toBe('game');
  await dress(page);
  await page.setViewportSize({ width: 700, height: 420 });
  await press(page, 0, 8); await tap(page, 'Tab');
  const col = (i: number) => page.locator('.col').nth(i), top = (i: number) => col(i).locator('.page').evaluate((e) => e.scrollTop);
  expect(await untidy(page, false)).toEqual([]);
  for (const [i, down, up, right] of [[0, () => press(page, 0, 13), () => press(page, 0, 12), () => press(page, 0, 15)], [1, () => tap(page, 'KeyS'), () => tap(page, 'KeyW'), () => tap(page, 'KeyD')]] as const) {
    await expect(col(i).locator('.cur')).toContainText('Reroll');
    await down(); await down();
    const at = await top(i);
    expect(at).toBeGreaterThan(80);
    await right();
    await expect(col(i).locator('.cur')).toHaveText('Ready');
    expect(await top(i)).toBe(at);
    for (let n = 0; n < 30; n++) await down();
    expect(await col(i).locator('.page').evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop)).toBeLessThan(2);
    await up();
    expect(await top(i)).toBeGreaterThan(0);
  }
  // The other pages still have their lines
  await tap(page, 'Tab'); await tap(page, 'Tab');
  await expect(col(1).locator('.cur')).toHaveAttribute('data-row', '1');
});

test('reroll on the page with the stats shows the new offers', async ({ page }) => {
  await startWithKeyboard(page);
  await openShop(page);
  await tap(page, 'Tab');
  await tap(page, 'Enter');
  await expect(page.locator('nav .on')).toHaveText('Offers');
  expect((await state(page)).players[0].money).toBeLessThan(500);
});

test('the info button of a controller explains the stats row by row', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await press(page, 0, 0);
  await press(page, 0, 9);
  await mode(page).toBe('game');
  await dress(page);
  await press(page, 0, 8);
  const box = page.locator('.info:not(#info)'), at = page.locator('.look');
  await press(page, 0, 11);
  await expect(at).toHaveAttribute('data-info', /^stat:maxHp:/);
  await expect(box).toContainText('Max health');
  const order: string[] = [];
  for (let i = 0; i < 25; i++) { order.push((await at.getAttribute('data-info'))!.split(':')[1]!); await press(page, 0, 13); }
  expect(order).toEqual(await page.locator('.value').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.info!.split(':')[1])));
  await expect(at).toHaveAttribute('data-info', /^weapon:/);
  for (let i = 0; i < 21; i++) await press(page, 0, 12);
  await expect(at).toHaveAttribute('data-info', /^stat:dodge:/);
  await expect(box).toContainText('You avoid 50% of all hits.');
  await expect(box).toContainText('Totalmax. 50%');
  await expect(at.locator('b')).toHaveText('max. 50%');
});

/** Nothing, one item, and more than there will ever be: where the columns are, and whether all of the notice can be read */
async function notices(page: Page): Promise<{ at: string[]; full: boolean[] }> {
  const at: string[] = [], full: boolean[] = [];
  for (const items of [{}, { megaphone: 1 }, { megaphone: 1, crown: 1, metronome: 1, fuse: 1, tooth: 1, socks: 1, hourglass: 1, invite: 1, soup: 1 }]) {
    await page.evaluate((own) => { (window as any).__ROTBOX__.sim.players.forEach((p: any, i: number) => { p.items = i % 2 && Object.keys(own).length > 1 ? { megaphone: 1 } : own; p.fresh = p.items; }); }, items);
    await frames(page);
    at.push(await page.evaluate(() => [...document.querySelectorAll('.col, .col > *, .page .row')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }).join(' ')));
    full.push(await page.locator('#shopNews').evaluate((e) => e.scrollHeight <= e.clientHeight + 1));
  }
  return { at, full };
}
for (const lang of ['en', 'de']) test(`the notice about the next wave never moves the columns (${lang})`, async ({ page }) => {
  await page.goto(`/?seed=5&lang=${lang}`);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.evaluate(() => { (window as any).padCount = 1; });
  await tap(page, 'Space'); await press(page, 0, 0);
  await startLocal(page);
  await openShop(page);
  for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720], [800, 600]] as const) {
    await page.setViewportSize({ width, height });
    await frames(page);
    const { at, full } = await notices(page);
    expect.soft(at[1], `${width}`).toBe(at[0]);
    expect.soft(at[2], `${width}`).toBe(at[0]);
    expect.soft(full, `${width}`).toEqual([true, true, true]);
  }
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 832, height: 384 } });
  for (const lang of ['en', 'de']) test(`offers in two columns, all stats at once, the buttons always in sight (${lang})`, async ({ page }) => {
    await page.goto(`/?seed=5&lang=${lang}`);
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await startLocal(page);
    await dress(page);
    await openShop(page);
    await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.items = { steak: 2, boots: 1, scope: 1, gloves: 1, coffee: 1, magnet: 1, plate: 1, clover: 2, dice: 1, watch: 1 }; });
    await page.waitForTimeout(700); // taps right after the fight do not count
    const { at, full } = await notices(page);
    expect([at[1], at[2], full[1]]).toEqual([at[0], at[0], true]);
    // The sixth offer, and a notice above
    await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.items = { steak: 2, boots: 1, scope: 1, gloves: 1, coffee: 1, magnet: 1, plate: 1, clover: 2, dice: 1, watch: 1, megaphone: 1, serum: 1 }; p.fresh = { serum: 1 }; p.offers.push({ kind: 'item', id: 'bell', rarity: 0, price: 16, sold: false }); });
    for (const [width, height] of [[832, 384], [740, 360]] as const) {
      await page.setViewportSize({ width, height });
      // As if there were a notch at both sides
      for (const notch of [0, 40]) for (const name of ['offers', 'stats', 'round']) {
        await page.evaluate((n) => { for (const e of ['--edge-l', '--edge-r']) document.body.style.setProperty(e, n ? `${n}px` : ''); }, notch);
        await page.locator(`[data-page=${name}]`).tap();
        await frames(page);
        const where = `${name} at ${width} x ${height}, notch ${notch}`;
        expect.soft(await page.evaluate((n) => [...document.querySelectorAll<HTMLElement>('#shopTitle, #shopMenu, #shopNews, .col, .col > *, .foot .row, .col nav button')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height).flatMap((e) => {
          const r = e.getBoundingClientRect(), wide = e.scrollWidth > e.clientWidth + 1;
          return wide || r.left < n || r.right > innerWidth - n || r.top < 0 || r.bottom > innerHeight ? [`${e.id || e.className} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}${wide ? ' too wide' : ''}`] : [];
        }), notch), where).toEqual([]);
        if (name === 'stats' && (!notch || width === 832)) expect.soft(await untidy(page), where).toEqual([]);
        // Nothing tiny, only the word at a limit may be a bit smaller
        expect.soft(await page.locator('.col *').evaluateAll((all) => all.filter((e) => e.checkVisibility() && !e.matches('.value small') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11.99).map((e) => e.textContent)), where).toEqual([]);
        if (name !== 'offers') continue;
        const rows = await page.locator('.page .row').evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(), p = e.closest('.page')!.getBoundingClientRect(); return { left: Math.round(r.left), hidden: Math.round(r.bottom - p.bottom) }; }));
        expect.soft(new Set(rows.map((r) => r.left)).size, where).toBe(2);
        if (!notch && width === 832) expect.soft(Math.max(...rows.map((r) => r.hidden)), where).toBeLessThanOrEqual(1);
      }
    }
  });
});

test('names, tiers and one decimal: the card shows what an upgrade changes', async ({ page }) => {
  await seats(page);
  await page.locator('#slots .name').fill('<b>Max');
  await startLocal(page);
  await openShop(page);
  await page.evaluate(() => {
    const p = (window as any).__ROTBOX__.sim.players[0];
    p.abilities[1] = { id: 'rage', tier: 1 };
    p.offers[1] = { kind: 'ability', id: 'rage', rarity: 2, price: 58, sold: false };
    p.offers[4] = { kind: 'item', id: 'watch', rarity: 1, price: 28, sold: false };
  });
  await expect(page.locator('#shopCols header b')).toHaveText('<b>Max');
  await expect(page.locator('[data-row="1"]')).toContainText('20 s cooldown · Lasts: 4 s');
  await expect(page.locator('.change')).toContainText('Cooldown 24 s → 20 s');
  await expect(page.locator('.change')).toContainText('Lasts 2.8 s → 4 s');
  await expect(page.locator('[data-row="4"]')).toContainText('+18% Recharge speed');
});

test('the dinner bell: everybody reads whose fault it is, and the next wave is bigger', async ({ page }) => {
  await page.evaluate(() => { (window as any).padCount = 1; });
  await tap(page, 'Space');
  await press(page, 0, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(2);
  await startLocal(page);
  await page.evaluate(() => { (window as any).__ROTBOX__.sim.god = true; });
  await openShop(page);
  await expect(page.locator('#shopOmens')).toBeEmpty();
  const before = await page.locator('.col').first().boundingBox();
  await page.evaluate(() => { for (const p of (window as any).__ROTBOX__.sim.players) p.offers.push({ kind: 'item', id: 'bell', rarity: 0, price: 16, sold: false }); });
  const row = page.locator('.col').first().locator('[data-row="5"]');
  await expect(row).toContainText('Dinner Bell');
  await expect(row.locator('.pos')).toContainText('+60% Attack speed');
  await expect(row.locator('.neg')).toHaveText('50% more zombies');
  for (let i = 0; i < 4; i++) await tap(page, 'KeyS');
  await expect(row).toHaveClass(/cur/);
  await expect(page.locator('.change').first()).toContainText('50% more zombies');
  await tap(page, 'Enter');
  await expect(row).toContainText('Sold');
  const names = await page.locator('.col').first().textContent();
  await expect(page.locator('#shopOmens')).toHaveText(/^Next wave:? 50% more zombies \(.+\)$/);
  expect(names).toContain((await page.locator('#shopOmens').textContent())!.match(/\((.+)\)/)![1]);
  expect(await page.locator('.col').first().boundingBox()).toEqual(before);
  await shot(page, 'shop-omen');

  const usual = await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; const { wave } = s; for (const p of s.players) s.setReady(p.id, true); return wave; });
  await expect.poll(async () => (await state(page)).wave).toBe(usual + 1);
  await expect(page.locator('#banner i')).toHaveText(/^50% more zombies \(.+\)$/);
  await shot(page, 'wave-omen');
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.spawnTotal)).toBe(Math.round(waveCount(usual + 1, 2) * 1.5));
});
