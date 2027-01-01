import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const state = (page: Page) => page.evaluate(() => {
  const r = (window as any).__ROTBOX__;
  return {
    mode: r.mode as string, wave: r.sim.wave as number, phase: r.sim.phase as string, time: r.sim.time as number, bullets: r.sim.bn as number,
    code: (r.net?.code ?? '') as string, own: (r.net?.own ?? []) as number[], bots: [...(r.net?.bots ?? [])] as number[], correction: (r.net?.correction ?? 0) as number,
    players: r.sim.players.map((p: any) => ({ char: p.char, x: p.x, y: p.y, face: p.face, hp: p.hp, alive: p.alive, gone: p.gone, money: p.money, active: p.active, ready: p.ready, weapons: p.weapons, offers: p.offers.length, abilityCd: [...p.abilityCd] })),
  };
});

/** Six simulated Xbox controllers, driven through window.pads. */
export async function fakePads(page: Page, count = 0): Promise<void> {
  await page.addInitScript((n) => {
    const pads = [0, 1, 2, 3, 4, 5].map((index) => ({
      index, id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    }));
    (window as any).pads = pads;
    (window as any).padCount = n;
    navigator.getGamepads = () => pads.slice(0, (window as any).padCount) as any;
  }, count);
}

/**
 * A clock that a test can stop, for whatever only counts or only does not count for a moment: with it, it does not matter how long a busy
 * machine needs for the next frame or the next command. After this there are `stopClock()` and `startClock()`, and inside of the page
 * `clock.stop()` and `clock.start()`. Frames go on meanwhile, but for the game no time passes. Stopped, it stays so when the page is
 * loaded again.
 */
export async function ownClock(page: Page): Promise<void> {
  const make = () => {
    const w = window as any, KEY = 'test.clock';
    if (w.clock || location.protocol === 'about:') return;
    const now = performance.now.bind(performance), next = requestAnimationFrame.bind(window);
    let lost = 0, at = sessionStorage.getItem(KEY) ? now() : null;
    performance.now = () => at ?? now() - lost;
    window.requestAnimationFrame = (f) => next(() => f(performance.now()));
    w.clock = {
      stop: () => { at ??= now() - lost; sessionStorage.setItem(KEY, 'stopped'); },
      start: () => { if (at !== null) lost = now() - at; at = null; sessionStorage.removeItem(KEY); },
    };
  };
  await page.addInitScript(make);
  await page.evaluate(make);
}
export const stopClock = (page: Page) => page.evaluate(() => (window as any).clock.stop());
export const startClock = (page: Page) => page.evaluate(() => (window as any).clock.start());

/** Until the game has drawn a few frames */
export const frames = (page: Page, n = 4) => page.evaluate((k) => new Promise<void>((done) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : done()); f(); }), n);
/** The trigger fired just now, so the shop only takes it for new offers a moment after it has opened, see FIRED in src/shop.ts */
export const settle = (page: Page) => page.waitForTimeout(700);
/** Until no list is scrolling any more */
export const calm = (page: Page) => page.evaluate(async () => {
  const at = () => [...document.querySelectorAll('.list, .slots, .page, .entries, .cards')].map((e) => e.scrollTop).join();
  for (let was = at(), same = 0; same < 6;) { await new Promise(requestAnimationFrame); const now = at(); same = now === was ? same + 1 : 0; was = now; }
});
/**
 * Holds a button until the game has drawn a few frames, so slow machines do not miss it. All of it happens inside the
 * page: with a round trip before the release, a busy machine would hold the button long enough to repeat.
 */
export const press = (page: Page, pad: number, button: number): Promise<void> => page.evaluate(async ([p, b]) => {
  const frames = async () => { for (let n = 0; n < 4; n++) await new Promise(requestAnimationFrame); };
  const it = (window as any).pads[p!].buttons[b!];
  it.pressed = true;
  await frames();
  it.pressed = false;
  await frames();
}, [pad, button]);
/** Until another page is there, or it is clear that none comes: what begins from the choice of characters has to be held, see src/hold.ts */
const untilBegun = (page: Page): Promise<void> => page.evaluate(async () => {
  const r = (window as any).__ROTBOX__, was = r.mode, from = performance.now();
  for (let n = 0; r.mode === was && (n < 40 || performance.now() - from < 1500); n++) await new Promise(requestAnimationFrame);
});
/** Everybody with a controller at this screen has chosen, apart from one */
export async function others(page: Page, but: number): Promise<void> {
  const pads = await page.locator('.slots:visible .slot.on:not(.ready) input[data-device^=pad]').evaluateAll((all) => all.map((e) => Number((e as HTMLElement).dataset.device!.slice(3))));
  for (const pad of pads) if (pad !== but) await press(page, pad, 0);
  // Whoever begins with a key needs it for that
  if (but >= 0 && await page.locator('.slots:visible .slot.on:not(.ready) input[data-device^=kb]').count()) { await page.keyboard.press('Space', { delay: 60 }); await frames(page); }
}
/** Everybody else at this screen is ready, and the last one holds a button of a controller until the game has begun */
export async function begin(page: Page, pad = 0, button = 9): Promise<void> {
  await others(page, pad);
  // Whoever leads online does not wait for the rest: ready first, then held
  const ahead = await page.evaluate(() => { const { net, mode } = (window as any).__ROTBOX__; return mode === 'lobby' && net.missing.some((pid: number) => !net.own.includes(pid)); });
  if (ahead && !(await page.locator(`.slots:visible .ready input[data-device=pad${pad}]`).count())) await press(page, pad, 0);
  const put = (down: boolean) => page.evaluate(([p, b, d]) => { (window as any).pads[p as number].buttons[b as number].pressed = d; }, [pad, button, down]);
  await put(true);
  await untilBegun(page);
  await put(false);
  await frames(page);
}
/** The same with a key */
export async function beginByKey(page: Page, code = 'Enter'): Promise<void> {
  await others(page, -1);
  await page.keyboard.down(code);
  await untilBegun(page);
  await page.keyboard.up(code);
  await frames(page);
}
/** Pulls the plug. The others keep their numbers. */
export async function unplug(page: Page, pad: number): Promise<void> {
  await page.evaluate((i) => {
    (window as any).pads[i].connected = false;
    dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: { index: i } }));
  }, pad);
  await frames(page);
}
export const stick = (page: Page, pad: number, x: number, y: number) =>
  page.evaluate(([p, a, b]) => { (window as any).pads[p!].axes[0] = a; (window as any).pads[p!].axes[1] = b; }, [pad, x, y]);
/** Lets these controllers fight for the players at this screen in the arena: walk up to the closest enemy, aim and shoot */
export const fight = (page: Page, pads: number) => page.evaluate((n) => {
  let fought = false;
  setInterval(() => {
    const r = (window as any).__ROTBOX__, s = r.sim, flow = ((window as any).flow ??= new Int16Array(s.map.solid.length));
    // In menus the buttons belong to the test, letting go here would swallow a press
    const fights = r.mode === 'game', ends = fought && !fights;
    fought = fights;
    for (let k = 0; k < n && (fights || ends); k++) {
      const pad = (window as any).pads[k], me = s.players[r.net?.own[k] ?? k];
      pad.axes = [0, 0, 0, 0];
      pad.buttons[0].pressed = false;
      if (!fights || !me?.alive) continue;
      const far = (o: any) => Math.hypot(o.x - me.x, o.y - me.y);
      const foe = s.players.filter((o: any) => o.alive && o !== me).sort((a: any, b: any) => far(a) - far(b))[0];
      if (!foe) continue;
      const seen = s.map.lineOfSight(me.x, me.y, foe.x, foe.y), aim = Math.atan2(foe.y - me.y, foe.x - me.x);
      s.map.updateFlow([foe], flow);
      s.map.steer(me.x, me.y, flow);
      const way = seen ? aim : Math.atan2(s.map.oy - me.y, s.map.ox - me.x), walk = seen && far(foe) < 160 ? 0 : 1;
      pad.axes = [Math.cos(way) * walk, Math.sin(way) * walk, Math.cos(aim), Math.sin(aim)];
      pad.buttons[0].pressed = seen && far(foe) < 320 && performance.now() % 400 < 300;
    }
  }, 30);
}, pads);
export const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

// ── The way through the menus ─────────────────────────────────────

export const inMode = (page: Page, ...modes: string[]) => expect.poll(async () => modes.includes((await state(page)).mode)).toBe(true);
/** With a finger where there are only fingers, a click would make it a computer */
export async function hit(page: Page, selector: string): Promise<void> {
  const e = page.locator(selector);
  if (await page.evaluate(() => document.body.classList.contains('touch'))) await e.tap(); else await e.click();
}
/** Picks entries by what is written on them, one menu after the other. The corners of the title screen count as well. */
export async function go(page: Page, ...entries: (string | RegExp)[]): Promise<void> {
  for (const hasText of entries) {
    const e = page.locator(':is(.list, #titleCorners) button:visible', { hasText }).first();
    if (await page.evaluate(() => document.body.classList.contains('touch'))) await e.tap(); else await e.click();
    await frames(page, 2);
  }
}
/** From the title screen to the cards of the players. Whoever clicks or taps has a seat then. */
export async function seats(page: Page): Promise<void> {
  if ((await state(page)).mode === 'setup') return;
  await hit(page, '#titleList [data-i="0"]');
  await inMode(page, 'setup');
}
/** Into a local game, with everybody who has a seat already */
export async function startLocal(page: Page): Promise<void> {
  await seats(page);
  await others(page, -1);
  await hit(page, '#setupList [data-i="0"]');
  await inMode(page, 'game');
}
/**
 * Opens the game and starts a run for one player at the keyboard. Where the field is drawn without a graphics card, a
 * frame of a large window takes a second as soon as other tests draw as well, and every look at the page waits for the
 * next one. So this waits much longer than usual. A test that draws should take a small window.
 */
export async function startRun(page: Page, path = '/?seed=5'): Promise<void> {
  const timeout = 45_000;
  await page.goto(path);
  await expect(page.locator('body')).toHaveClass(/loaded/, { timeout });
  await page.keyboard.press('Space', { delay: 60 });
  await expect(page.locator('#slots .slot.on')).toHaveCount(1, { timeout });
  await beginByKey(page);
  await expect.poll(async () => (await state(page)).mode, { timeout }).toBe('game');
}
/** From the title screen into a new lobby: with the mouse, or with so many controllers */
export async function createOnline(page: Page, pads = 0): Promise<void> {
  await hit(page, '#titleList [data-i="1"]');
  await inMode(page, 'online');
  await frames(page);
  if (pads) await press(page, 0, 0); else await hit(page, '#onlineList [data-i="0"]');
  await inMode(page, 'lobby');
  for (let i = 1; i < pads; i++) { await press(page, i, 0); await expect.poll(async () => (await state(page)).own.length).toBe(i + 1); }
}
/** The host begins from the lobby with a click, without waiting for whoever is still choosing. The first click is about their own card, unless they are alone. */
export async function beginOnline(page: Page): Promise<void> {
  const go = '#lobbyList [data-i="0"]', waits = /^(Waiting|Wartet)/;
  await others(page, -1);
  if (waits.test((await page.locator(go).textContent())!)) { await hit(page, go); await expect(page.locator(go)).not.toHaveText(waits); }
  await hit(page, go);
}
/** The second entry of the online menu: with an invitation into that game, otherwise to the code. An invitation opens the menu by itself. */
export async function joinOnline(page: Page, pad = -1): Promise<void> {
  if ((await state(page)).mode === 'title') await hit(page, '#titleList [data-i="1"]');
  await inMode(page, 'online');
  await frames(page);
  if (pad < 0) { await hit(page, '#onlineList [data-i="1"]'); return; }
  while (!(await page.locator('#onlineList [data-i="1"].cur').count())) await press(page, pad, 13);
  await press(page, pad, 0);
}
/**
 * The build of the tests does not draw the field, that is most of the work. Whatever looks at the picture calls this
 * before it opens the page. Everything else of the game is the same: simulation, menus, input, effects and sounds.
 * The processor draws, and on a busy machine it takes its time, so such a test gets more of it.
 */
export const draws = (at: Page | BrowserContext) => {
  const info = test.info();
  info.setTimeout(Math.max(info.timeout, 180_000));
  return at.addInitScript(() => { (window as any).DRAWS = true; });
};
