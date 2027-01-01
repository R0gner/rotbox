import { expect, test, type Page } from '@playwright/test';
import { beginOnline, createOnline, fakePads, frames, go, joinOnline, others, press, shot, state } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await fakePads(page, 4);
  // One PlayStation controller, its buttons are drawn
  await page.addInitScript(() => { (window as any).pads[1].id = 'DualSense Wireless Controller (Vendor: 054c)'; });
});
test.afterEach(() => expect(errors).toEqual([]));

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const open = async (page: Page, url: string) => { await page.goto(url); await expect(page.locator('body')).toHaveClass(/loaded/); await frames(page); };

/** Looks at what is visible right now. least: so many pictures have to be there, otherwise nothing would be checked */
async function check(page: Page, name: string, least: number): Promise<void> {
  await frames(page);
  const found = await page.evaluate(() => {
    // Same as in tests/unit/icons.test.ts. The arrow between two values is typography.
    const pictograph = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u2190\u2191\u2193-\u21ff\u2300-\u23ff\u2460-\u24ff\u2580-\u27bf\u27f0-\u27ff\u2900-\u297f\u2b00-\u2bff\u20e3\ufe0f\ue000-\uf8ff]/u;
    const seen = [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !/^(SCRIPT|STYLE)$/.test(e.tagName));
    const around = (e: Element) => { const p = e.closest('[id]'); return `#${p?.id} ${e.tagName}`; };
    const texts = seen.flatMap((e) => [
      ...[...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? ''),
      ...['title', 'aria-label', 'placeholder', 'alt'].map((a) => e.getAttribute(a) ?? ''),
      ...['::before', '::after'].map((p) => getComputedStyle(e, p).content),
    ].filter((s) => pictograph.test(s)).map((s) => `${around(e)}: ${s}`));
    const icons = seen.filter((e) => e.classList.contains('icon')), images = [...document.images];
    // Where an icon sits: it stays inside its box, clear of the text there, and level with the first line or the row
    const boxes = 'button, .cell, .row, .line, .skill, .item, .passive, article, .card, .slot, .pl, kbd, h3, #info';
    const box = (e: Element) => (e.closest(boxes) ?? e.parentElement!);
    const lines = (e: Element) => {
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out: DOMRect[] = [];
      while (walk.nextNode()) {
        const parent = walk.currentNode.parentElement!, range = document.createRange();
        // The time left, the stock of an ability and the ammunition are meant to lie on its picture
        if (!walk.currentNode.textContent!.trim() || parent.closest('.left, .ammo') || !parent.checkVisibility({ visibilityProperty: true })) continue;
        range.selectNodeContents(walk.currentNode);
        const clip = getComputedStyle(parent).overflowX === 'visible' ? null : parent.getBoundingClientRect();
        for (const r of range.getClientRects()) out.push(clip ? new DOMRect(r.x, r.y, Math.min(r.right, clip.right) - r.x, r.height) : r);
      }
      return out.filter((r) => r.width > 1);
    };
    const middle = (r: DOMRect) => r.y + r.height / 2;
    const where = (e: Element) => `${around(e)} in ${box(e).tagName}.${box(e).className}: ${(e as HTMLImageElement).src?.split('/').pop() ?? 'sign'}`;
    const outside = icons.filter((e) => {
      const r = e.getBoundingClientRect(), b = box(e).getBoundingClientRect(), chips = e.closest('.offer p')?.getBoundingClientRect();
      // Chips of an offer that no longer fit are cut off below, nobody sees their pictures
      if (chips && r.top >= chips.bottom) return false;
      return r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5;
    }).map(where);
    const covers = icons.filter((e) => {
      const r = e.getBoundingClientRect();
      return lines(box(e)).some((l) => Math.min(l.right, r.right) - Math.max(l.left, r.left) > 1 && Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top) > 1);
    }).map(where);
    const crooked = icons.flatMap((e) => {
      const beside = e.closest('.named, .coins, .choice'), em = e.closest('.row > em');
      // Narrow cards have the picture at the top on purpose
      const row = em && !getComputedStyle(em).alignSelf.endsWith('start') ? em.parentElement : null;
      const to = beside ? lines(beside)[0] : row?.getBoundingClientRect();
      const off = to ? middle(e.getBoundingClientRect()) - middle(to) : 0;
      return Math.abs(off) > 2 ? [`${where(e)}, ${off.toFixed(1)} px`] : [];
    });
    return {
      texts, count: icons.length, outside, covers, crooked,
      // Also those that are scrolled out of view or hidden
      broken: images.filter((i) => !i.complete || !i.naturalWidth).map((i) => `${around(i)}: ${i.src}`),
      flat: icons.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 9 || Math.abs(r.width - r.height) > 1; }).map((e) => `${around(e)}: ${JSON.stringify(e.getBoundingClientRect())}`),
      // Only ammunition, coins and signs may be smaller than what the pictures are made for
      small: icons.filter((e) => e.tagName === 'IMG' && !/(ammo|thing)-/.test((e as HTMLImageElement).src) && e.getBoundingClientRect().width < 20).map((e) => `${around(e)}: ${(e as HTMLImageElement).src}`),
      grabs: icons.filter((e) => getComputedStyle(e).pointerEvents !== 'none' || (e as HTMLImageElement).draggable === true).map(around),
    };
  });
  expect(found.texts, `${name}: emojis and symbol characters are forbidden. Use icon() from src/icons.ts, draw a missing picture with tools/icons`).toEqual([]);
  expect(found.broken, `${name}: these pictures did not load`).toEqual([]);
  expect(found.flat, `${name}: these icons have no proper size`).toEqual([]);
  expect(found.small, `${name}: too small to be recognised, set --icon`).toEqual([]);
  expect(found.grabs, `${name}: icons must not catch the mouse`).toEqual([]);
  expect(found.outside, `${name}: these icons stick out of their box`).toEqual([]);
  expect(found.covers, `${name}: these icons lie on text`).toEqual([]);
  expect(found.crooked, `${name}: these icons are not level with their line or row`).toEqual([]);
  expect(found.count, `${name}: icons on the screen`).toBeGreaterThanOrEqual(least);
  await shot(page, `icons-${name}`);
}
const click = async (page: Page, list: string, name: RegExp | string) => { await page.locator(list).getByRole('button', { name }).click(); await frames(page); };

for (const lang of ['en', 'de'] as const) {
  const en = lang === 'en';
  test(`no emojis from the title to the end of a run, all pictures load (${lang})`, async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, `/?seed=5&lang=${lang}`);
    await check(page, 'title', 2);
    await press(page, 0, 0); await press(page, 1, 0);
    await expect(page.locator('#slots .slot.on')).toHaveCount(2);
    await check(page, 'setup', 12);
    // Every character once, and back to the first one
    for (let i = 0; i < 14; i++) { await page.locator('#slots .slot').first().locator('[data-step="1"]').click(); await check(page, `character-${i}`, 12); }
    await expect(page.locator('#setup .guide kbd svg').first()).toBeVisible();

    await page.locator('#slots .add').first().click();
    await press(page, 0, 12); await press(page, 0, 12);
    await expect(page.locator('#slots .bot')).toHaveClass(/cur/);
    await check(page, 'setup-bot', 12);
    await press(page, 0, 3);
    await expect(page.locator('#slots .bot')).toHaveCount(0);

    await page.locator('#close').click(); // with several seats it asks first
    await mode(page).toBe('ask');
    await page.locator('#askList button').last().click();
    await mode(page).toBe('title');
    await click(page, '#titleList', 'Online');
    await check(page, 'online', 1);
    await page.locator('#onlineList button').last().click();
    await go(page, 'Dev');
    await check(page, 'dev', 1);
    await page.locator('#devList button').last().click();
    await click(page, '#titleList', en ? 'Settings' : 'Einstellungen');
    await mode(page).toBe('settings');
    await check(page, 'settings', 2);
    await click(page, '#settingsList', en ? 'Graphics' : 'Grafik');
    await check(page, 'graphics', 6);
    await page.locator('#graphicsList button').last().click();
    await click(page, '#settingsList', en ? 'Sound' : 'Ton');
    await check(page, 'sound', 4);
    await page.locator('#soundList button').last().click();
    await click(page, '#settingsList', en ? 'Controls' : 'Steuerung');
    await check(page, 'steering', 1);
    await click(page, '#steeringList', en ? 'Change keys' : 'Tasten ändern');
    await mode(page).toBe('controls');
    await check(page, 'keys-keyboard', 6); // with the arrow keys
    await page.locator('#controlsList button').first().click();
    await check(page, 'keys-pad', 2);
    await page.locator('#controlsList button').last().click();
    await click(page, '#steeringList', en ? 'Test controllers' : 'Controller testen');
    await mode(page).toBe('pads');
    await check(page, 'pads', 8);
    await page.locator('.pad-card [data-do=teach]').first().click();
    await check(page, 'pads-teaching', 7);
    await page.locator('#pads .back').click();
    await page.locator('#steeringList button').last().click();
    await page.locator('#settingsList button').last().click();

    await press(page, 0, 12); await press(page, 0, 12); // from the settings up to Play
    await press(page, 0, 0); await press(page, 1, 0);
    await expect(page.locator('#slots .slot.on')).toHaveCount(2);
    await others(page, -1);
  await page.locator('#setupList button').first().click();
    await mode(page).toBe('game');
    await check(page, 'hud', 10);
    await press(page, 0, 9);
    await mode(page).toBe('pause');
    await check(page, 'pause', 12);
    await press(page, 0, 0); // resume is selected
    await mode(page).toBe('game');

    // Everything the shop can offer, a few things at a time
    const offers = await page.evaluate(() => {
      const s = (window as any).__ROTBOX__.sim;
      for (const p of s.players) {
        p.items = { plaster: 1, clover: 2 };
        p.round.by = Object.fromEntries(['pistol', 'grenade', 'thorns', 'barrel', 'bloater'].map((k) => [k, { damage: 50, kills: 1, uses: 2, tries: 2, hits: 1 }]));
      }
      s.openShop();
      s.players[1].money = 0;
      s.players[0].offers = [{ kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'vest', rarity: 1, price: 30, sold: false }, { kind: 'item', id: 'watch', rarity: 1, price: 48, sold: true }];
      s.players[1].offers[2] = { kind: 'item', id: 'iou', rarity: 0, price: 0, sold: false }; // coins in a chip
      return s.players[0].offers.length;
    });
    await mode(page).toBe('shop');
    await expect(page.locator('.col').first().locator('.offer', { hasText: 'Katana' })).toBeVisible(); // these offers, not the ones before
    await expect(page.locator('.offer', { hasText: '…' })).toHaveCount(0); // what the weapons do is still being tried out
    await check(page, 'shop-offers', offers * 2);
    // The question before a weapon is replaced, and everything about something of the gear
    await press(page, 0, 0);
    await expect(page.locator('.swap')).toBeVisible();
    await check(page, 'shop-swap', offers);
    await press(page, 0, 1); await press(page, 0, 15); await press(page, 0, 11);
    await expect(page.locator('.col').first().locator('.about')).toHaveCount(1);
    await check(page, 'shop-gear', offers);
    await press(page, 0, 11); await press(page, 0, 1);
    for (const name of ['stats', 'round']) {
      for (const pad of [0, 1]) await press(page, pad, 8);
      await check(page, `shop-${name}`, 8);
    }
    for (const pad of [0, 1]) { await press(page, pad, 8); await page.locator('.col').nth(pad).locator('.go').click(); }
    await mode(page).toBe('game');
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; for (const p of s.players) s.hurtPlayer(p, 9999, 0, 0); });
    await mode(page).toBe('over');
    await check(page, 'over', 2); // the blocks of the players make room for the result
  });

  test(`no emojis in the catalogue, the lab and online, all pictures load (${lang})`, async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, `/?seed=5&lang=${lang}`);
    await go(page, 'Dev', en ? 'Catalog' : 'Katalog');
    const tabs = await page.locator('#catalogue nav button').count();
    expect(tabs).toBe(5);
    for (let i = 0; i < tabs; i++) { await page.locator('#catalogue nav button').nth(i).click(); await page.waitForTimeout(600); await check(page, `catalogue-${i}`, 100); }

    await open(page, `/?lab=knight&lang=${lang}`);
    for (const kind of ['character', 'weapon', 'ability', 'item']) {
      await page.locator(`#showcase [data-a="tab"][data-v="${kind}"]`).click();
      await page.locator('#showcase .sel [data-a="up"]').click();
      await check(page, `lab-${kind}`, 40);
    }
    await page.locator('#lab [data-a="items"]').click();
    await check(page, 'lab-items', 60);
    await page.locator('#showcase [data-a="close"]').click();
    await check(page, 'lab-closed', 40);

    await open(page, `/?lang=${lang}`);
    await createOnline(page, 1);
    await expect(page.locator('#lobbySeats .slot')).toHaveCount(4);
    await check(page, 'lobby', 12);

    // The second controller has buttons that are drawn
    const guest = await (await page.context().browser()!.newContext()).newPage();
    await fakePads(guest, 2);
    await guest.addInitScript(() => { (window as any).pads[1].id = 'DualSense Wireless Controller (Vendor: 054c)'; });
    await open(guest, `/?lang=${lang}#${(await state(page)).code}`);
    await joinOnline(guest, 1);
    await mode(guest).toBe('lobby');
    await beginOnline(page);
    await mode(page).toBe('game');
    await press(page, 0, 9);
    await expect(guest.locator('#hold')).toBeVisible();
    await check(guest, 'hold', 1);
    await expect(guest.locator('#hold button kbd svg')).toBeVisible({ timeout: 75_000 });
    await check(guest, 'hold-over', 2);
    await guest.context().close();
  });
}

test('icons keep their place with four players in a small window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await open(page, '/?seed=5&lang=de');
  for (const pad of [0, 1, 2, 3]) await press(page, pad, 0);
  await expect(page.locator('#slots .slot.on')).toHaveCount(4);
  await check(page, 'small-setup', 24);
  await others(page, -1);
  await page.locator('#setupList button').first().click();
  await mode(page).toBe('game');
  await check(page, 'small-hud', 16);
  // With the longest names
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim;
    s.openShop();
    for (const p of s.players) p.offers = [{ kind: 'weapon', id: 'hammer', tier: 2, rarity: 1, price: 148, sold: false }, { kind: 'weapon', id: 'flamer', tier: 3, rarity: 2, price: 160, sold: false }, { kind: 'item', id: 'pandora', rarity: 3, price: 134, sold: false }];
  });
  await mode(page).toBe('shop');
  for (const name of ['offers', 'stats', 'round']) {
    await check(page, `small-shop-${name}`, name === 'offers' ? 16 : 8);
    for (const pad of [0, 1, 2, 3]) await press(page, pad, 8);
  }
});

test('pictures are loaded once and are there at once when a menu is rebuilt', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (/(character|weapon|ability|item|passive|enemy|ammo|thing)-.*\.svg/.test(r.url())) asked.push(r.url()); });
  await open(page, '/?seed=5');
  const before = asked.length;
  expect(before).toBeGreaterThan(100);
  expect(new Set(asked).size).toBe(before);
  await press(page, 0, 0);
  for (let i = 0; i < 12; i++) {
    // Before anything could be fetched or painted
    expect(await page.evaluate(() => {
      (document.querySelector('#slots [data-step="1"]') as HTMLElement).click();
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done([...document.images].every((i) => i.complete && i.naturalWidth > 0)))));
    })).toBe(true);
  }
  await page.locator('#close').click();
  await go(page, 'Dev', 'Catalog');
  await frames(page);
  expect(asked.length).toBe(before);
});
