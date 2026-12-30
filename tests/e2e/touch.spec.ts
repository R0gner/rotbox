import { expect, test, type Browser, type Page } from '@playwright/test';
import { createOnline, fakePads, frames, go, joinOnline, press, shot, startLocal, state } from './helpers';

/** Playing with nothing but fingers, on a phone held sideways. Several of them at once go through the debugger of the browser. */
/* eslint-disable @typescript-eslint/no-explicit-any */
test.describe.configure({ mode: 'parallel' });

const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
let errors: string[] = [];
test.beforeEach(() => { errors = []; });
test.afterEach(() => expect(errors).toEqual([]));

class Hand {
  private points = new Map<number, { x: number; y: number }>();
  private constructor(readonly page: Page, private readonly send: (type: string, touchPoints: object[]) => Promise<unknown>) {}
  static async on(page: Page): Promise<Hand> {
    const cdp = await page.context().newCDPSession(page);
    return new Hand(page, (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints } as any));
  }
  private async tell(type: string): Promise<void> {
    await this.send(type, [...this.points].map(([id, p]) => ({ id, ...p })));
    await frames(this.page, 3);
  }
  async down(id: number, x: number, y: number): Promise<void> { this.points.set(id, { x, y }); await this.tell('touchStart'); }
  /** By this much, in two steps like a real finger */
  async drag(id: number, dx: number, dy: number): Promise<void> {
    const from = this.points.get(id)!;
    for (const k of [0.5, 1]) { this.points.set(id, { x: from.x + dx * k, y: from.y + dy * k }); await this.tell('touchMove'); }
  }
  async up(id: number): Promise<void> {
    await this.send('touchEnd', [{ id, ...this.points.get(id)! }]); // only this one, the others stay
    this.points.delete(id);
    await frames(this.page, 3);
  }
  async on(id: number, selector: string): Promise<void> {
    await expect(this.page.locator(selector)).toBeVisible();
    const b = (await this.page.locator(selector).boundingBox())!;
    await this.down(id, b.x + b.width / 2, b.y + b.height / 2);
  }
}

async function phone(browser: Browser, path = '/?seed=5', viewport = { width: 844, height: 390 }, pads = 0): Promise<{ page: Page; hand: Hand }> {
  const page = await (await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  if (pads) await fakePads(page, pads);
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await frames(page);
  return { page, hand: await Hand.on(page) };
}
/** Starting without having joined means playing by touch. A single zombie comes from below. */
async function play(page: Page): Promise<void> {
  await startLocal(page);
  await expect(page.locator('#thumbs')).toBeVisible();
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; p = s.players[0]; s.god = true; s.toSpawn = 0; s.spawnZombie(0, p.x, p.y + 340, 0); s.zhp[s.zn - 1] = 1e6; });
}
/** One that nobody can kill, close to the player. The first one keeps the wave going. */
const enemy = (page: Page, dx: number, dy: number) => page.evaluate(([x, y]) => {
  const s = (window as any).__ROTBOX__.sim, p = s.players[0];
  s.spawnZombie(0, p.x + x!, p.y + y!, 0);
  s.zhp[s.zn - 1] = 1e6;
}, [dx, dy]);
const me = async (page: Page) => (await state(page)).players[0]!;
const equip = (page: Page, weapons: string[], ability?: string) => page.evaluate(([w, a]) => {
  const p = (window as any).__ROTBOX__.sim.players[0];
  (w as string[]).forEach((id, i) => { p.weapons[i] = { id, tier: 1 }; p.ammo[i] = 6; });
  if (a) p.abilities[1] = { id: a, tier: 1 };
}, [weapons, ability ?? ''] as const);
/** Collects what happens in the simulation from now on */
const listen = (page: Page) => page.evaluate(() => {
  const s = (window as any).__ROTBOX__.sim, all: any[] = ((window as any).log = []), step = s.step.bind(s);
  s.step = (inputs: any) => { step(inputs); for (const e of s.events) if (!all.includes(e)) all.push(e); (window as any).input = { ...inputs[0] }; };
});
const log = (page: Page, type: string) => page.evaluate((k) => (window as any).log.filter((e: any) => e.t === k), type) as Promise<any[]>;
const input = (page: Page) => page.evaluate(() => (window as any).input) as Promise<{ mx: number; my: number; ax?: number; ay?: number; buttons: number }>;

test('walks and fires at the same time in different directions, dragging the fire button aims', async ({ browser }) => {
  const { page, hand } = await phone(browser);
  await play(page); await listen(page);
  const before = await me(page);
  await hand.down(1, 130, 260);
  await hand.drag(1, -60, 0);
  await hand.on(2, '#thumbs .fire');
  await hand.drag(2, 0, -50);
  await expect.poll(async () => (await log(page, 'shot')).length).toBeGreaterThan(1);
  await expect.poll(async () => (await me(page)).x).toBeLessThan(before.x - 60);
  expect((await me(page)).face).toBeCloseTo(-Math.PI / 2, 1);
  await hand.drag(2, 100, 50); // the stick has followed, the other way counts at once
  await expect.poll(async () => Math.cos((await me(page)).face)).toBeGreaterThan(0.7);
  await shot(page, 'touch-fight');
  await hand.up(1);
  expect(await input(page)).toMatchObject({ mx: 0, my: 0, buttons: 1 });
  await hand.up(2);
  expect((await input(page)).buttons).toBe(0);
  // The free area on the right only aims
  await hand.down(3, 500, 200);
  await hand.drag(3, -60, 0);
  expect(await input(page)).toMatchObject({ ax: -1, buttons: 0 });
  await hand.up(3);
  await page.context().close();
});

test('a bow draws while held and shoots where it aimed on release, a grenade flies there too', async ({ browser }) => {
  const { page, hand } = await phone(browser);
  await play(page); await equip(page, ['bow', 'bat'], 'grenade'); await listen(page);
  await hand.on(1, '#thumbs .fire');
  await hand.drag(1, -50, 0);
  await expect.poll(() => page.evaluate(() => (window as any).__ROTBOX__.sim.players[0].charge)).toBeGreaterThan(0.5);
  expect(await log(page, 'shot')).toEqual([]);
  await hand.up(1);
  await expect.poll(async () => (await log(page, 'shot')).length).toBe(1);
  expect(Math.cos((await log(page, 'shot'))[0].a)).toBeCloseTo(-1, 1);

  const cooldown = async () => (await me(page)).abilityCd[1];
  await hand.on(1, '#thumbs .ability2');
  await hand.drag(1, 0, -50);
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.players[0].windup)).toBeGreaterThan(0);
  expect(await cooldown()).toBe(0);
  await hand.up(1);
  await expect.poll(cooldown).toBeGreaterThan(0);
  expect((await me(page)).face).toBeCloseTo(-Math.PI / 2, 1);
  await expect(page.locator('#thumbs .ability2')).toHaveClass(/waits/);
  await expect(page.locator('#thumbs .ability2 .secs')).toHaveText(/^\d+$/);
  await page.context().close();
});

/** As this character, on a phone that has played it before */
async function playAs(browser: Browser, char: string): Promise<{ page: Page; hand: Hand }> {
  const { page, hand } = await phone(browser);
  await page.evaluate((c) => localStorage.setItem('rotbox.char0', c), char);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await play(page); await listen(page);
  return { page, hand };
}

test('the medic shocks with the second button, which darkens until it can be used again', async ({ browser }) => {
  const { page, hand } = await playAs(browser, 'medic'), button = page.locator('#thumbs .weapon2');
  await enemy(page, 60, 0);
  await hand.on(1, '#thumbs .weapon2');
  await hand.up(1);
  await expect.poll(async () => (await log(page, 'tool')).map((e) => e.weapon)).toEqual(['defib']);
  await expect(button).toHaveClass(/waits/);
  await expect(button.locator('.secs')).toHaveText(/^\d+$/);
  await expect(button.locator('.mend')).toBeHidden(); // nobody there to revive
  await shot(page, 'touch-medic');
  await page.context().close();
});

test('the builder lays all spike traps and builds a wall when the button is let go', async ({ browser }) => {
  const { page, hand } = await playAs(browser, 'builder'), button = page.locator('#thumbs .weapon2');
  await expect(page.locator('#thumbs .reload')).toBeHidden(); // a hammer and traps, nothing to reload
  const own = (what: 'ammo' | 'weaponCd') => page.evaluate((k) => (window as any).__ROTBOX__.sim.players[0][k][1] as number, what), full = await own('ammo');
  for (let n = 1; n <= full; n++) {
    await hand.on(1, '#thumbs .weapon2');
    await hand.up(1);
    await expect.poll(async () => (await log(page, 'tool')).length).toBe(n);
    // Half a second between two of them
    if (n < full) { await expect(button).not.toHaveClass(/waits/); await expect.poll(() => own('weaponCd')).toBeLessThanOrEqual(0); }
  }
  await expect(button).toHaveClass(/waits/);
  await expect(button.locator('.secs')).toHaveText(/^\d+$/);
  const blocks = () => page.evaluate(() => (window as any).__ROTBOX__.sim.units.filter((u: any) => u.kind === 'site' || u.kind === 'wall').length);
  await hand.on(1, '#thumbs .ability2');
  expect(await blocks()).toBe(0); // only shown where it would go
  await hand.up(1);
  await expect.poll(blocks).toBe(1);
  await shot(page, 'touch-builder');
  await page.context().close();
});

test('holding fire turns nobody, until the aiming help is switched on', async ({ browser }) => {
  const { page, hand } = await phone(browser);
  await play(page); await enemy(page, -300, 0);
  // They stand still: otherwise it depends on the time in the menus whether the one from below is closer in the end
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.zstun.fill(1e6, 0, s.zn); });
  const face = async () => Math.cos((await me(page)).face), look = () => page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].face = 0; });
  await look();
  await hand.on(1, '#thumbs .fire');
  await page.waitForTimeout(900);
  expect(await face()).toBeCloseTo(1);
  await hand.up(1);
  await hand.on(1, '#thumbs [data-do=menu]'); await hand.up(1);
  await mode(page).toBe('pause');
  await go(page, 'Settings', 'Controls', 'Touch controls');
  await page.locator('#touchList button', { hasText: 'Aiming help' }).tap();
  await expect(page.locator('#touchList')).toContainText('Aiming help: on');
  await go(page, 'Back', 'Back', 'Back', 'Resume');
  await mode(page).toBe('game');
  await look();
  await hand.on(1, '#thumbs .fire');
  await expect.poll(face).toBeLessThan(-0.95);
  await hand.up(1);
  await page.context().close();
});

test('nothing stays pressed after a pause, a cancelled touch or a lost window', async ({ browser }) => {
  const { page, hand } = await phone(browser);
  await play(page); await listen(page);
  const still = async () => { await frames(page, 6); expect(await input(page)).toEqual({ mx: 0, my: 0, buttons: 0 }); };
  const hold = async () => { await hand.down(1, 130, 260); await hand.drag(1, 60, 0); await hand.on(2, '#thumbs .fire'); expect(await input(page)).toMatchObject({ buttons: 1 }); expect((await input(page)).mx).toBeCloseTo(1); };
  await hold();
  // With both thumbs down a third finger still reaches the menu
  await hand.on(3, '#thumbs [data-do=menu]'); await hand.up(3);
  await mode(page).toBe('pause');
  await expect(page.locator('#thumbs')).toBeHidden();
  await page.keyboard.press('Escape', { delay: 60 }); // the fingers are still there
  await mode(page).toBe('game');
  await still();
  await hand.drag(1, 30, 30);
  await still();
  await hand.up(1); await hand.up(2);
  await hold();
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await still();
  await hand.up(1); await hand.up(2);
  await hold();
  await page.evaluate(() => { for (const id of [...Array(40).keys()]) document.getElementById('thumbs')!.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, pointerType: 'touch' })); });
  await expect.poll(async () => (await input(page)).buttons).toBe(0);
  expect((await input(page)).mx).toBe(0);
  await page.context().close();
});

/** What lies on top of each other or outside of the window, and what is too small for a finger */
const clashes = (page: Page) => page.evaluate(() => {
  const found: string[] = [], seen = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.checkVisibility({ visibilityProperty: true }));
  const name = (e: Element) => e.id || e.className;
  const parts = [...seen('#thumbs .thumb, #thumbs .stick.walk, #thumbs .tools button'), ...seen('#players .pl, #waveBox')];
  const box = (e: Element) => e.getBoundingClientRect(), round = (e: Element) => e.matches('.thumb, .stick');
  parts.forEach((a, i) => {
    const r = box(a);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) found.push(`${name(a)} leaves the window`);
    if (a.closest('#thumbs') && Math.min(r.width, r.height) < 43.9) found.push(`${name(a)} is small: ${r.width}`);
    for (const b of parts.slice(i + 1)) {
      const q = box(b), dx = (r.left + r.right - q.left - q.right) / 2, dy = (r.top + r.bottom - q.top - q.bottom) / 2;
      const over = round(a) && round(b) ? Math.hypot(dx, dy) < (r.width + q.width) / 2 : r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom;
      if (over) found.push(`${name(a)} and ${name(b)}`);
    }
  });
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls');
  return found;
});

test('the buttons overlap neither each other nor the displays, in every size', async ({ browser }) => {
  const { page } = await phone(browser);
  await play(page);
  for (const settings of [{}, { size: 140, second: true }, { size: 140, second: true, mirrored: true }]) {
    await page.evaluate((s) => localStorage.setItem('rotbox.touch', JSON.stringify(s)), settings);
    await page.reload();
    await expect(page.locator('body')).toHaveClass(/loaded/);
    await play(page);
    for (const [width, height] of [[844, 390], [667, 375], [932, 430], [1180, 820], [390, 844], [832, 300], [780, 280], [640, 280]] as const) {
      await page.setViewportSize({ width, height });
      await frames(page, 4);
      expect.soft(await clashes(page), `${width} x ${height} ${JSON.stringify(settings)}`).toEqual([]);
      await expect(page.locator('p.turn')).toBeVisible({ visible: width < height });
      await shot(page, `touch-${width}-${JSON.stringify(settings).length}`);
    }
  }
  await page.context().close();
});

/** At this screen: whoever holds the phone and three bots, or so many */
async function team(page: Page, settings: object, mode4 = 'waves', mates = 3): Promise<void> {
  await page.evaluate(([s, m, n]) => {
    localStorage.setItem('rotbox.touch', JSON.stringify(s));
    localStorage.setItem('rotbox.setup', JSON.stringify({ mode: m, rounds: 5, friendlyFire: false, bots: ['tank', 'medic', 'ninja', 'pyro', 'hunter'].slice(0, n).map((char) => ({ char, skill: 'easy' })) }));
  }, [settings, mode4, mates] as const);
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await play(page);
  expect((await state(page)).players).toHaveLength(mates + 1);
}
// One test for each: every team is a page load and a start of its own
for (const kind of ['waves', 'arena']) for (const [name, settings] of [['usual buttons', {}], ['large buttons', { size: 140, second: true }], ['large buttons, mirrored', { size: 140, second: true, mirrored: true }]] as const) {
  for (const [n, many] of [[4, 'four'], [6, 'six']] as const) test(`with ${many} players the displays stay small: ${kind}, ${name}`, async ({ browser }) => {
    const { page } = await phone(browser, '/?seed=5', { width: 832, height: 384 });
    await team(page, settings, kind, n - 1);
    await page.evaluate(() => { (window as any).__ROTBOX__.sim.players[0].money = 12345; });
    for (const [width, height] of [[832, 384], [740, 360], [390, 844], [832, 300], [780, 280], [640, 280]] as const) {
      await page.setViewportSize({ width, height });
      await frames(page, 4);
      const size = await page.locator('#players').evaluate((e) => { const all = [...e.querySelectorAll('.pl, .pl *')].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()); return { w: Math.max(...all.map((r) => r.right)) - Math.min(...all.map((r) => r.left)), h: Math.max(...all.map((r) => r.bottom)) - Math.min(...all.map((r) => r.top)), touch: getComputedStyle(e).pointerEvents }; });
      expect.soft(size.w, `${kind} ${width}`).toBeLessThanOrEqual(201);
      expect.soft(size.h, `${kind} ${width}`).toBeLessThanOrEqual(48);
      expect(size.touch).toBe('none');
      expect.soft(await clashes(page), `${kind} ${width} x ${height} ${JSON.stringify(settings)}`).toEqual([]);
    }
    await page.context().close();
  });
}
test('with four players the displays show who is weak, down or vanished', async ({ browser }) => {
  const { page } = await phone(browser, '/?seed=5', { width: 832, height: 384 });
  await team(page, {});
  const mate = (n: number) => page.locator('#players .far').nth(n), scale = (n: number) => mate(n).locator('.bar i').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await expect(page.locator('#players .pl:not(.far) .bar span')).toHaveText(/^\d+ \/ \d+$/);
  await page.evaluate(() => {
    const s = (window as any).__ROTBOX__.sim, [, weak, down, gone] = s.players;
    s.step = () => {}; // nobody heals or acts meanwhile
    weak.hp = weak.stats.maxHp * 0.2; down.alive = false; down.hp = 0; gone.vanish = 3;
  });
  await expect(mate(0)).toHaveClass(/low/);
  await expect.poll(() => scale(0)).toBeCloseTo(0.2, 1);
  await expect(mate(1).locator('.mate svg')).toBeVisible();
  await expect(mate(2).locator('.mate img')).toBeVisible();
  await expect(mate(0).locator('.mate')).toBeEmpty();
  await page.evaluate(() => { const p = (window as any).__ROTBOX__.sim.players[0]; p.alive = false; });
  const own = page.locator('#players .pl:not(.far) .bar span');
  await expect(own).toContainText('Down');
  expect(await own.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.context().close();
});

test('the player stays between the thumbs, also in the corners of the map', async ({ browser }) => {
  const { page } = await phone(browser);
  await play(page);
  for (const [width, height] of [[844, 390], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const [x, y] of [[20, 1580], [2380, 1580], [20, 20]] as const) {
      const at = await page.evaluate(async ([px, py]) => {
        const r = (window as any).__ROTBOX__, p = r.sim.players[0];
        p.x = p.px = px; p.y = p.py = py;
        await new Promise((done) => setTimeout(done, 900));
        return r.at(0);
      }, [x, y]);
      const free = await page.evaluate(({ x: px, y: py }) => [...document.querySelectorAll('#thumbs .thumb, #thumbs .stick.walk')].every((e) => { const r = e.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py) > r.width / 2 + 8; }), at);
      expect(free, `${width} ${x} ${y}: ${JSON.stringify(at)}`).toBe(true);
      expect(at.x > 0 && at.x < width && at.y > 0 && at.y < height).toBe(true);
    }
  }
  await page.context().close();
});

test('buttons are arranged by dragging and resized, that survives a reload', async ({ browser }) => {
  const { page, hand } = await phone(browser);
  const open = async () => { await go(page, 'Settings', 'Controls', 'Touch controls', 'Arrange buttons'); await mode(page).toBe('arrange'); };
  const middle = async (s: string) => { const b = (await page.locator(s).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; };
  await open();
  const reload = '#arrange [data-part=reload]', before = await middle(reload);
  await hand.on(1, reload);
  await hand.drag(1, -120, -60);
  await hand.up(1);
  const after = await middle(reload);
  expect(after.x).toBeCloseTo(before.x - 120, -0.5); expect(after.y).toBeCloseTo(before.y - 60, -0.5);
  for (let i = 0; i < 3; i++) await page.locator('#arrange [data-do=larger]').tap();
  await expect(page.locator('#arrange .bar b')).toHaveText('Reload: 130 %');
  await frames(page);
  const large = await middle(reload);
  expect(large.w).toBeGreaterThan(before.w * 1.2);
  await shot(page, 'touch-arrange');
  await page.locator('#arrange [data-do=done]').tap();
  await mode(page).toBe('touch');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await play(page);
  const inGame = await middle('#thumbs .reload');
  expect(inGame.x).toBeCloseTo(large.x, 0); expect(inGame.y).toBeCloseTo(large.y, 0); expect(inGame.w).toBeCloseTo(large.w, 0);
  // In a small window it is still there, and it can be reset
  await page.setViewportSize({ width: 568, height: 320 });
  await frames(page);
  const small = (await page.locator('#thumbs .reload').boundingBox())!;
  expect(small.x >= 0 && small.y >= 0 && small.x + small.width <= 568 && small.y + small.height <= 320).toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await open();
  await page.locator('#arrange [data-do=reset]').tap();
  await frames(page);
  expect((await middle(reload)).x).toBeCloseTo(before.x, 0);
  await page.context().close();
});

test('lab: the panels open and close, the controls come back', async ({ browser }) => {
  const { page, hand } = await phone(browser);
  await go(page, 'Dev', 'Lab');
  await mode(page).toBe('game');
  await expect(page.locator('#lab')).toBeHidden();
  await hand.on(1, '#thumbs [data-do=panels]'); await hand.up(1);
  await expect(page.locator('#lab')).toBeVisible();
  await expect(page.locator('#thumbs .fire')).toBeHidden();
  await page.locator('#lab button[data-a=frozen]').tap();
  expect(await page.evaluate(() => (window as any).__ROTBOX__.sim.lab.frozen)).toBe(true);
  await hand.on(1, '#thumbs [data-do=panels]'); await hand.up(1);
  await expect(page.locator('#lab')).toBeHidden();
  await expect(page.locator('#thumbs .fire')).toBeVisible();
  await page.context().close();
});

test('a controller at the phone plays, and the seat changes to touch and back in the middle of a game', async ({ browser }) => {
  const { page } = await phone(browser, '/?seed=5', undefined, 1);
  await press(page, 0, 0);
  await startLocal(page);
  await expect(page.locator('#thumbs')).toBeHidden();
  await press(page, 0, 9);
  await mode(page).toBe('pause');
  await press(page, 0, 13); await press(page, 0, 15);
  for (let i = 0; i < 3 && !(await page.locator('#pauseList button').nth(1).textContent())!.includes('Touch'); i++) await press(page, 0, 15);
  await press(page, 0, 1);
  await mode(page).toBe('game');
  await expect(page.locator('#thumbs')).toBeVisible();
  await expect(page.locator('#thumbs kbd, #players kbd')).toHaveCount(0);
  await page.context().close();
});

test('online: others see who plays by touch, walking works through the server, the pause lets go', async ({ browser }) => {
  const { page, hand } = await phone(browser, '/');
  await createOnline(page);
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/#${(await state(page)).code}`);
  await expect(guest.locator('body')).toHaveClass(/loaded/);
  await joinOnline(guest);
  await expect(guest.locator('#lobbySeats .slot').first()).toContainText('Touch');
  await page.locator('#lobbyList [data-i="0"]').tap();
  await mode(page).toBe('game');
  await expect(page.locator('#thumbs')).toBeVisible();
  const own = async (p: Page) => (await state(p)).players[0]!, before = await own(page);
  await hand.down(1, 130, 260); await hand.drag(1, 0, -60);
  await expect.poll(async () => Math.hypot((await own(guest)).x - before.x, (await own(guest)).y - before.y), { timeout: 10_000 }).toBeGreaterThan(50);
  expect((await state(page)).correction).toBeLessThan(20);
  await hand.on(2, '#thumbs [data-do=menu]'); await hand.up(2);
  await mode(page).toBe('pause');
  await expect(guest.locator('#hold')).toBeVisible();
  await guest.context().close(); await page.context().close();
});

/** The run is saved as if somebody had played it with the keyboard, like versions without touch did */
const keyboardRun = async (page: Page) => {
  await page.evaluate(() => {
    const run = JSON.parse(localStorage.getItem('rotbox.run')!), set = Storage.prototype.setItem;
    localStorage.setItem('rotbox.name.kb1', 'Max');
    localStorage.setItem('rotbox.run', JSON.stringify({ ...run, devices: ['kb1'] }));
    Storage.prototype.setItem = function (k, v) { if (k !== 'rotbox.run') set.call(this, k, v); }; // leaving the page does not save again
  });
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await mode(page).toBe('pause');
};
test('a run that was played with the keyboard goes on by touch on a phone, with the same name', async ({ browser }) => {
  const { page, hand } = await phone(browser, '/');
  await play(page);
  await keyboardRun(page);
  await expect(page.locator('#pauseList [data-i="1"]')).toContainText('Touch');
  await page.locator('#pauseList button', { hasText: 'Resume' }).tap();
  await mode(page).toBe('game');
  await expect(page.locator('#players')).toContainText('Max');
  const x = async () => (await state(page)).players[0].x, before = await x();
  await hand.down(1, 120, 290);
  await hand.drag(1, 60, 0);
  await expect.poll(x).toBeGreaterThan(before + 20);
});
test('a computer with a touch screen: a tap on the field takes the seat only if nobody uses the keyboard', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: true })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  // The browser would say that there is nothing but fingers. Some phones wrongly say the opposite, they get here as well.
  await page.addInitScript(() => { const ask = matchMedia; window.matchMedia = (q) => ask.call(window, q.includes('coarse') ? 'not all' : q); });
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/loaded/);
  await page.locator('#titleList [data-i="0"]').tap(); // from now on this is played by touch
  await mode(page).toBe('setup');
  await play(page);
  for (const keys of [true, false]) {
    await keyboardRun(page);
    await expect(page.locator('#pauseList [data-i="1"]')).toContainText('Keyboard');
    if (keys) await page.keyboard.press('KeyD', { delay: 60 });
    await page.locator('#pauseList button', { hasText: 'Resume' }).tap();
    await mode(page).toBe('game');
    await page.touchscreen.tap(400, 300);
    await frames(page, 4);
    await expect(page.locator('#thumbs')).toBeVisible({ visible: !keys });
  }
});
