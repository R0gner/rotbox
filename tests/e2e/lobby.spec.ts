/** Opened by the lobby of Couchgames: into a wave and back, in the set-ups people really have on one laptop. The lobby is the pretended one of the SDK. */
import { expect, test, type Browser, type Frame, type Page } from '@playwright/test';
import { openLobby, type Button, type TestLobby } from 'couchgames-sdk/playwright';
import { frames, shot } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Someone = Parameters<TestLobby['join']>[0];
const SLOW = { timeout: 20_000 };
const KEYS: Someone = { name: 'Ada', input: 'keyboard' }, PAD: Someone = { name: 'Ben', input: 'controller', pad: 0 }, PHONE: Someone = { name: 'Cem', input: 'controller' }, OTHER: Someone = { name: 'Dora', input: 'controller' };

let lobby: TestLobby | null = null;
test.afterEach(async () => { const it = lobby; lobby = null; await it?.close(); });
async function open(browser: Browser, baseURL: string | undefined, people: Someone[], shared = 'en'): Promise<[TestLobby, Frame]> {
  lobby = await openLobby(browser, { game: `${baseURL}/`, shared, people, ...(process.env.SHOTS ? { sizes: { screen: { width: 960, height: 540 } } } : {}) });
  const frame = await lobby.frame();
  await expect.poll(() => look(frame).then((s) => s.mode), SLOW).toBe('title');
  return [lobby, frame];
}
const look = (frame: Frame) => frame.evaluate(() => {
  const r = (window as any).__ROTBOX__;
  return { mode: r.mode as string, phase: r.sim.phase as string, time: r.sim.time as number, players: r.sim.players.map((p: any) => ({ x: p.x as number, y: p.y as number, face: p.face as number, char: p.char as string, cpu: p.cpu as string | null, gone: p.gone as boolean, ammo: p.ammo })) };
});
const inMode = (frame: Frame, mode: string) => expect.poll(() => look(frame).then((s) => s.mode), SLOW).toBe(mode);
/**
 * Presses a button and lets go of it. The game looks at controllers once for every picture, like every game in a browser. After a change of
 * the window a slow machine takes so long for one that a press of a fixed length begins and ends before the next. So this waits until
 * the news has reached the game and pictures have followed, for both halves.
 */
async function press(at: TestLobby, name: string, button: Button): Promise<void> {
  const frame = await at.frame();
  for (const down of [true, false]) {
    await frame.evaluate((want) => {
      (window as any).HEARD = new Promise<void>((done) => {
        addEventListener('message', function heard({ data }) {
          const pads = data?.couchgamesTestPads as Record<string, { buttons: number[] } | null> | undefined;
          const now = pads ? Object.values(pads).flatMap((p) => p?.buttons ?? []) : data?.t === 'pad' ? data.buttons as number[] : null;
          if (!now || now.some((v) => v > 0) !== want) return;
          removeEventListener('message', heard);
          done();
        });
      });
    }, down);
    at.hold(name, down ? { buttons: [button] } : {});
    await frame.evaluate(() => (window as any).HEARD);
    await frames(frame as unknown as Page, 3);
  }
}
/** The others are ready, and the last one holds a button until the game begins for everybody, see src/hold.ts */
async function begin(at: TestLobby, frame: Frame, name: string, ...others: string[]): Promise<void> {
  for (const other of others) if (other === KEYS.name) await type(at, 'Enter'); else await press(at, other, 'a');
  at.hold(name, { buttons: ['a'] });
  await inMode(frame, 'game');
  at.hold(name);
}
async function beginByKey(at: TestLobby, frame: Frame): Promise<void> {
  const { keyboard } = at.page();
  await keyboard.down('Enter');
  await inMode(frame, 'game');
  await keyboard.up('Enter');
  await frames(frame as unknown as Page, 3);
}
/** The same for a key: without a picture after it, the next press would look like the same one, still held */
async function type(at: TestLobby, key: string): Promise<void> {
  const frame = await at.frame(), { keyboard } = at.page();
  await keyboard.down(key);
  await frames(frame as unknown as Page, 3);
  await keyboard.up(key);
  await frames(frame as unknown as Page, 3);
}
/** Nobody comes, but the wave goes on: only the way of the input counts */
const calm = (frame: Frame) => frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = true; sim.toSpawn = 1; sim.spawnAcc = -1e9; sim.zn = 0; });
/** Laptops, also with the bars of the browser around the page */
const LAPTOPS = [[960, 540], [1280, 620], [1366, 640], [1280, 720], [1366, 768], [1536, 864], [1920, 1080]] as const;
/**
 * What stands where the lobby shows its code: the last quarter of the width, down to 9 % of the height. Words that lie over other words or
 * leave their button or the window. What has scrolled out of sight does not count, and neither does what ends in dots.
 */
async function misplaced(at: TestLobby, frame: Frame, sizes: readonly (readonly [number, number])[] = LAPTOPS): Promise<string[]> {
  const page = at.page(), usual = page.viewportSize()!, found: string[] = [];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await frames(frame as unknown as Page, 6);
    await shot(page, `lobby-${(await look(frame)).mode}-${width}x${height}`);
    found.push(...(await frame.evaluate(() => {
      interface Box { left: number; top: number; right: number; bottom: number }
      const wrong: string[] = [], common = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
      const area = (b: Box) => (b.right - b.left > 1.5 && b.bottom - b.top > 1.5 ? (b.right - b.left) * (b.bottom - b.top) : 0);
      const words: { text: string; box: Box; of: Element }[] = [], shown = [...document.querySelectorAll<HTMLElement>('.screen *, #hud *, #close, #toasts *, #banner, #band')].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
      for (const e of shown) for (const n of e.childNodes) {
        if (n.nodeType !== Node.TEXT_NODE || !n.textContent!.trim()) continue;
        const r = document.createRange();
        r.selectNodeContents(n);
        for (const line of r.getClientRects()) {
          // Of a line the letters take about two thirds
          const slack = line.height * 0.17, text = `"${n.textContent!.trim().slice(0, 40)}"`;
          let box: Box = { left: line.left, right: line.right, top: line.top + slack, bottom: line.bottom - slack };
          const whole = area(box), button = e.closest('button, .btn');
          for (let a: Element | null = e; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible' || getComputedStyle(a).overflowY !== 'visible') box = common(box, a.getBoundingClientRect());
          if (!area(box)) continue;
          if (button && area(common(box, button.getBoundingClientRect())) < whole * 0.98 && getComputedStyle(e).textOverflow !== 'ellipsis' && !button.closest('.list, .page')) wrong.push(`${text} leaves its button`);
          const cap = e.closest('kbd')?.getBoundingClientRect();
          if (cap && area(common(box, cap)) < whole * 0.98) wrong.push(`${text} leaves its key`);
          if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) wrong.push(`${text} leaves the window`);
          if (box.right > innerWidth * 0.75 && box.top < innerHeight * 0.09) wrong.push(`${text} lies below the code of the lobby`);
          words.push({ text, box, of: e });
        }
      }
      for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) if (a.of !== b.of && area(common(a.box, b.box))) wrong.push(`${a.text} and ${b.text} lie over each other`);
      const end = document.querySelector('#overText')!;
      if (end.scrollHeight > end.clientHeight + 1) wrong.push('the result has to be scrolled');
      return [...new Set(wrong)].map((x) => `${document.body.dataset.screen} ${innerWidth}x${innerHeight}: ${x}`);
    })));
  }
  await page.setViewportSize(usual);
  return found;
}
/** The stick of a person moves their character, and only that one */
async function walks(at: TestLobby, frame: Frame, name: string, pid: number): Promise<void> {
  const before = (await look(frame)).players;
  at.hold(name, { left: [1, 0] });
  await expect.poll(async () => Math.abs((await look(frame)).players[pid]!.x - before[pid]!.x), SLOW).toBeGreaterThan(25);
  at.hold(name);
  const after = (await look(frame)).players;
  for (const [i, p] of before.entries()) if (i !== pid) expect(Math.hypot(after[i]!.x - p.x, after[i]!.y - p.y), `player ${i}`).toBeLessThan(5);
}
async function back(at: TestLobby, frame: Frame, name: string): Promise<void> {
  await press(at, name, 'start');
  await inMode(frame, 'pause');
  await press(at, name, 'up');
  await expect(at.game().locator('#pauseList .cur')).toHaveText(/Back to the lobby|Zurück zur Lobby/);
  await shot(at.page(), `lobby-pause-${name}`);
  await press(at, name, 'a');
  // The lobby asks, the game does not
  await at.page().getByRole('button', { name: 'Yes, stop' }).click();
  await expect.poll(() => at.playing, SLOW).toEqual([]);
}

test('keyboard with mouse and a real controller: from the lobby into a wave, and back', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [KEYS, PAD]), game = at.game(), page = at.page();
  await expect(game.locator('#titleList')).toContainText('Back to the lobby');
  await expect(game.locator('#titleList')).not.toContainText('Online');
  await type(at, 'Enter');
  await inMode(frame, 'setup');
  await expect(game.locator('#slots .slot.on b.name')).toHaveText(['Ada', 'Ben']);
  await expect(game.locator('#slots .device')).toHaveText(['Keyboard', 'Controller']);
  // Everybody chooses for themselves
  const names = game.locator('#slots .slot.on .who strong'), [ada, ben] = await names.allTextContents();
  await press(at, 'Ben', 'right');
  await expect(names.nth(1)).not.toHaveText(ben!);
  await expect(names.nth(0)).toHaveText(ada!);
  await begin(at, frame, 'Ben', 'Ada');
  await calm(frame);
  expect((await look(frame)).players).toHaveLength(2);
  await walks(at, frame, 'Ben', 1);
  // The keyboard walks, the mouse aims
  const before = (await look(frame)).players[0]!;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await look(frame)).players[0]!.x - before.x, SLOW).toBeGreaterThan(25);
  await page.keyboard.up('KeyD');
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.move(width / 2, 60, { steps: 12 });
  await expect.poll(async () => Math.sin((await look(frame)).players[0]!.face), SLOW).toBeLessThan(-0.7);
  at.check();
  await back(at, frame, 'Ben');
});

test('a real controller and a phone as a controller: pushing the right stick of the phone aims and shoots', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [PAD, PHONE], 'de'), game = at.game();
  await expect(game.locator('#titleList')).toContainText('Zurück zur Lobby');
  // Before anybody has pressed anything
  await expect(game.locator('#title .guide')).toContainText('A');
  await shot(at.page(), 'lobby-title');
  await press(at, 'Cem', 'a');
  await inMode(frame, 'setup');
  await expect(game.locator('#slots .slot.on b.name')).toHaveText(['Ben', 'Cem']);
  await expect(game.locator('#slots .device')).toHaveText(['Controller', 'Handy']);
  // Hints call the buttons of a phone by what stands on the phone
  await expect(game.locator('#setup .guide')).toContainText('Info');
  await expect(game.locator('#slots .sure').nth(1)).toHaveText(/OK\s*Bereit/);
  await press(at, 'Ben', 'a');
  // Ben leads, so they could go ahead
  await expect(game.locator('#setupNote')).toHaveText('Wartet auf Cem');
  await expect(game.locator('#setupList .cur')).toHaveText(/^Ohne Warten starten/);
  await press(at, 'Cem', 'a');
  await expect(game.locator('#slots .ready')).toHaveCount(2);
  await expect(game.locator('#setupList .cur .holds')).toHaveText(/OK\s*halten/);
  await begin(at, frame, 'Cem');
  await calm(frame);
  await walks(at, frame, 'Ben', 0);
  await walks(at, frame, 'Cem', 1);
  const shots = () => frame.evaluate(() => (window as any).__ROTBOX__.sim.bn as number);
  expect(await shots()).toBe(0);
  at.hold('Cem', { right: [0, -1] });
  await expect.poll(shots, SLOW).toBeGreaterThan(0);
  expect(Math.sin((await look(frame)).players[1]!.face)).toBeLessThan(-0.7);
  at.hold('Cem');
  at.check();
  await back(at, frame, 'Cem');
});

test('two phones and nothing else: through the shop into the next wave, and back', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [PHONE, OTHER]), game = at.game();
  await press(at, 'Cem', 'a');
  await inMode(frame, 'setup');
  await begin(at, frame, 'Dora', 'Cem');
  await calm(frame);
  await walks(at, frame, 'Dora', 1);
  await frame.evaluate(() => { (window as any).__ROTBOX__.sim.toSpawn = 0; });
  await inMode(frame, 'shop');
  await expect(game.locator('#shopCols .col')).toHaveCount(2);
  await expect(game.locator('#shopCols .col').first()).toContainText('Special');
  await shot(at.page(), 'lobby-shop');
  expect(await misplaced(at, frame)).toEqual([]);
  for (const name of ['Cem', 'Dora']) at.hold(name, { buttons: ['y'] });
  await inMode(frame, 'game');
  for (const name of ['Cem', 'Dora']) at.hold(name);
  expect(await frame.evaluate(() => (window as any).__ROTBOX__.sim.wave)).toBe(2);
  at.check();
  await back(at, frame, 'Dora');
});

test('in the middle of a run people fall asleep, come back, change what they play with, leave and come', async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const [at, frame] = await open(browser, baseURL, [KEYS, PAD, PHONE]), game = at.game(), toasts = game.locator('#toasts');
  const cpu = (pid: number) => expect.poll(async () => (await look(frame)).players[pid]!.cpu, SLOW);
  await press(at, 'Ben', 'a');
  await inMode(frame, 'setup');
  // Somebody who is still choosing a figure has a card already, nobody waits for them
  at.choosing('Cem');
  await expect(game.locator('#slots .device').nth(2)).toHaveText('Choosing a figure');
  await shot(at.page(), 'lobby-setup');
  expect(await misplaced(at, frame)).toEqual([]);
  await begin(at, frame, 'Ben', 'Ada');
  await calm(frame);
  await cpu(2).toBe('normal');
  at.choosing('Cem', false);
  await cpu(2).toBe(null);

  await at.sleep('Ben');
  await cpu(1).toBe('normal');
  await expect(toasts).toContainText('Ben is away, a bot takes over');
  expect((await look(frame)).mode).toBe('game');
  await at.wake('Ben');
  await cpu(1).toBe(null);

  // From a phone to a real controller: the same character goes on
  await at.change('Cem', { pad: 1 });
  const x = (await look(frame)).players[2]!.x;
  at.hold('Cem', { left: [1, 0] });
  await expect.poll(async () => Math.abs((await look(frame)).players[2]!.x - x), SLOW).toBeGreaterThan(25);
  at.hold('Cem');

  at.leave('Ben');
  await expect.poll(async () => (await look(frame)).players[1]!.gone, SLOW).toBe(true);
  expect(await at.join(OTHER)).toBe(true);
  await expect.poll(async () => (await look(frame)).players[1]!.gone, SLOW).toBe(false);
  await expect(toasts).toContainText('Dora joined');
  await expect(game.locator('#players')).toContainText('Dora');

  // The lobby lies over the game: it stands still
  at.pause();
  await frame.waitForTimeout(300);
  const { time } = await look(frame);
  await frame.waitForTimeout(400);
  expect((await look(frame)).time).toBe(time);
  at.resume();
  await expect.poll(async () => (await look(frame)).time, SLOW).toBeGreaterThan(time);

  // The page is loaded again: the run is still there, with everybody
  await at.reload();
  const again = await at.frame();
  await inMode(again, 'pause');
  expect((await look(again)).players.map((p) => p.gone)).toEqual([false, false, false]);
  at.check();
});

test('after a defeat whoever has just come can start the next run, and a keyboard that belongs to nobody helps out', async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [PHONE]), game = at.game(), cem = at.idOf('Cem');
  await type(at, 'Enter');
  await inMode(frame, 'setup');
  await beginByKey(at, frame);
  expect((await look(frame)).players).toHaveLength(1);
  await calm(frame);
  await type(at, 'Escape');
  await inMode(frame, 'pause');
  await expect(game.locator('#pause .whose')).toHaveCount(1);
  await type(at, 'Escape');
  await inMode(frame, 'game');
  // Everybody is away: nobody would see what a bot does
  await at.sleep('Cem');
  await inMode(frame, 'pause');
  expect((await look(frame)).players[0]!.cpu).toBe(null);
  await at.wake('Cem');
  await press(at, 'Cem', 'b');
  await inMode(frame, 'game');
  await frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = false; for (const p of sim.players) { p.invuln = 0; sim.hurtPlayer(p, 9999, 0, 0); } });
  await inMode(frame, 'over');
  await expect(game.locator('#overList')).toContainText('Back to the lobby');
  // The evening hears about it, once: together, and lost
  await expect.poll(() => at.results).toMatchObject([{ together: true, rounds: 1, points: { [cem]: 50 }, winners: [] }]);
  await at.join(OTHER);
  at.leave('Cem');
  await frame.waitForTimeout(1200); // presses right after a defeat do not count
  await begin(at, frame, 'Dora');
  expect((await look(frame)).players).toHaveLength(1);
  await expect(game.locator('#players')).toContainText('Dora');
  at.check();
});

test('the way back asks only as long as a run is going on', async ({ browser, baseURL }) => {
  const [at] = await open(browser, baseURL, [KEYS]);
  const leave = () => at.game().locator('button:visible', { hasText: 'Back to the lobby' }).click();
  // In the menu nothing is lost
  await leave();
  await expect.poll(() => at.playing, SLOW).toEqual([]);
  await at.begin();
  const frame = await at.frame();
  await inMode(frame, 'title');
  await type(at, 'Enter');
  await inMode(frame, 'setup');
  await beginByKey(at, frame);
  await calm(frame);
  await type(at, 'Escape');
  await inMode(frame, 'pause');
  await leave();
  await at.page().getByRole('button', { name: 'Keep playing' }).click();
  expect(at.playing).toHaveLength(1);
  await frame.waitForTimeout(900);
  if ((await look(frame)).mode === 'pause') await type(at, 'Escape');
  await inMode(frame, 'game');
  await frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = false; for (const p of sim.players) { p.invuln = 0; sim.hurtPlayer(p, 9999, 0, 0); } });
  await inMode(frame, 'over');
  await frame.waitForTimeout(1200); // presses right after a defeat do not count
  await leave();
  await expect.poll(() => at.playing, SLOW).toEqual([]);
  at.check();
});

for (const language of ['en', 'de']) test(`in the window of a laptop nothing lies over anything else, with two people (${language})`, async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const [at, frame] = await open(browser, baseURL, [{ ...PAD, name: 'Maximilian' }, { ...PHONE, name: 'Constantin' }], language), found: string[] = [];
  await press(at, 'Constantin', 'a');
  await inMode(frame, 'setup');
  found.push(...await misplaced(at, frame));
  await press(at, 'Maximilian', 'a');
  await expect(frame.locator('#slots .ready')).toHaveCount(1);
  found.push(...await misplaced(at, frame));
  await begin(at, frame, 'Constantin');
  await calm(frame);
  await frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.wave = 17; for (const p of sim.players) { p.money = 1234; p.level = 14; } });
  found.push(...await misplaced(at, frame));
  // With long texts, everything somebody can afford, and a notice about the next wave
  await frame.evaluate(() => {
    const { sim } = (window as any).__ROTBOX__;
    for (const p of sim.players) p.items = { plaster: 1, clover: 2, vest: 3, steak: 1, crown: 1, metronome: 1, megaphone: 1 };
    sim.openShop();
    for (const p of sim.players) {
      p.money = 1234; p.hp = 5;
      p.offers = [
        { kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'exo', rarity: 3, price: 30, sold: false }, { kind: 'item', id: 'brain', rarity: 3, price: 50, sold: false },
        { kind: 'item', id: 'watch', rarity: 2, price: 48, sold: false }, { kind: 'item', id: 'pandora', rarity: 3, price: 60, sold: false },
      ];
    }
  });
  await inMode(frame, 'shop');
  found.push(...await misplaced(at, frame));
  // The details of an offer, and the question before a weapon is replaced
  await press(at, 'Maximilian', 'rt');
  found.push(...await misplaced(at, frame));
  await press(at, 'Maximilian', 'a');
  await expect(frame.locator('.swap')).toBeVisible();
  found.push(...await misplaced(at, frame));
  await press(at, 'Maximilian', 'b');
  for (const name of ['Maximilian', 'Constantin']) at.hold(name, { buttons: ['y'] });
  await inMode(frame, 'game');
  for (const name of ['Maximilian', 'Constantin']) at.hold(name);
  await frame.evaluate(() => { const { sim } = (window as any).__ROTBOX__; sim.god = false; for (const p of sim.players) { p.invuln = 0; sim.hurtPlayer(p, 99999, 0, 0); } });
  await inMode(frame, 'over');
  found.push(...await misplaced(at, frame));
  expect(found).toEqual([]);
  at.check();
});

for (const language of ['en', 'de']) test(`with the keyboard the words on the buttons of the shop are whole, their room for the names on a phone is not needed (${language})`, async ({ browser, baseURL }) => {
  const [at, frame] = await open(browser, baseURL, [KEYS], language);
  await type(at, 'Enter');
  await inMode(frame, 'setup');
  await beginByKey(at, frame);
  await calm(frame);
  await frame.evaluate(() => {
    const { sim } = (window as any).__ROTBOX__;
    sim.openShop();
    Object.assign(sim.players[0], { money: 500, hp: 5, offers: [{ kind: 'weapon', id: 'katana', tier: 1, rarity: 3, price: 90, sold: false }, { kind: 'item', id: 'exo', rarity: 3, price: 30, sold: false }] });
  });
  await inMode(frame, 'shop');
  for (const [width, height] of LAPTOPS) {
    await at.page().setViewportSize({ width, height });
    await frames(frame as unknown as Page, 6);
    await expect(frame.locator('.deal > *')).toHaveCount(3);
    expect.soft(await frame.locator('.deal span, .foot span').evaluateAll((all) => all.filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), `${width} x ${height}`).toEqual([]);
  }
  at.check();
});

test('20 taps on a phone are 20 taps, also those that begin and end between two pictures', async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  const [at, frame] = await open(browser, baseURL, [PHONE]);
  await press(at, 'Cem', 'a');
  await inMode(frame, 'setup');
  await frame.evaluate(() => {
    const w = window as any, name = () => document.querySelector('#slots .slot.on .who strong')!.textContent;
    w.taps = { counted: 0, between: 0 };
    let was = name(), down = false, pictures = 0;
    addEventListener('message', ({ data }) => {
      if (data?.t !== 'pad') return;
      const now = data.buttons[15] > 0;
      if (now && !down) pictures = 0;
      if (!now && down && !pictures) w.taps.between++;
      down = now;
    });
    // Every other picture takes long, as on a computer that has something else to do
    let slow = false;
    const picture = () => {
      pictures++;
      if (name() !== was) { was = name(); w.taps.counted++; }
      slow = !slow;
      for (const end = performance.now() + (slow ? 130 : 0); performance.now() < end;);
      requestAnimationFrame(picture);
    };
    requestAnimationFrame(picture);
  });
  for (let i = 0; i < 20; i++) {
    at.hold('Cem', { buttons: ['right'] });
    await frame.waitForTimeout(30);
    at.hold('Cem');
    await frames(frame as unknown as Page, 4);
  }
  const taps = await frame.evaluate(() => (window as any).taps as { counted: number; between: number });
  expect(taps.between, 'some were over before the game could look').toBeGreaterThan(0);
  expect(taps.counted).toBe(20);
  at.check();
});
