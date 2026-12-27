import { expect, test, type Page } from '@playwright/test';
import { draws, frames, shot, startRun } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const BROOD = 7, EGG = 8, HATCHLING = 9, DIGGER = 10;
/** An empty field in wave 10 with these around the player, [kind, dx, dy, how ripe an egg is, share of its health that is left] */
const field = (page: Page, all: readonly (readonly [number, number, number, number?, number?])[]) => page.evaluate((list) => {
  const s = (window as any).__ROTBOX__.sim, p = s.players[0];
  s.wave = 10; s.arrivals = []; s.loot = 0; s.barrels = []; s.map.solid.fill(0); s.zn = 0; s.bossPending = 0; s.toSpawn = 1; s.spawnStep = () => {}; s.stepZombies = () => {}; s.god = true;
  p.x = p.px = 1100; p.y = p.py = 800;
  for (const [type, dx, dy, ripe = 0, left = 1] of list) { s.spawnZombie(type, p.x + dx, p.y + dy, 0); s.zhp[s.zn - 1] *= left; if (ripe) s.zrot[s.zn - 1] = ripe * 6; }
}, all);

/** How much more red than anything else there is around this place */
const redAt = async (page: Page, x: number, y: number) => {
  const png = (await page.screenshot({ clip: { x: x - 60, y: y - 60, width: 120, height: 120 } })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) n += Math.max(0, d[i]! - d[i + 2]!);
    return n / d.length;
  }, png);
};

test('the announcement and the shop name the boss that comes', async ({ page }) => {
  await startRun(page);
  const announce = (bosses: number[]) => page.evaluate((b) => { (window as any).__ROTBOX__.sim.events.push({ t: 'wave', n: 10, bosses: b }); }, bosses);
  for (const [bosses, text] of [[[5], 'The Box is coming!'], [[7], 'The Brood Mother is coming!'], [[7, 5, 5], 'The Brood Mother and The Box are coming!'], [[5, 7, 10], 'The Box, The Brood Mother and The Gravedigger are coming!']] as const) {
    await announce([...bosses]);
    await expect(page.locator('#banner')).toContainText(text);
  }
  await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim; s.wave = 9; s.zn = 0; s.toSpawn = 0; s.spawnStep = () => {}; s.arrivals = []; s.loot = 0; });
  await expect(page.locator('#shop')).toContainText('Up next: The Brood Mother.');
});

test.describe('with a picture', () => {
  test.use({ viewport: { width: 1000, height: 560 } });
  test('eggs, the mother and the marks at the edge are drawn', async ({ page }) => {
    await draws(page);
    await startRun(page);
    /** How much teal there is in a part of the picture */
    const teal = async (x: number, width: number) => {
      const png = (await page.screenshot({ clip: { x, y: 120, width, height: 320 } })).toString('base64');
      return page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 1]! > 130 && d[i + 1]! > d[i]! + 60 && d[i + 2]! > d[i]! + 40) n++;
        return n;
      }, png);
    };
    await field(page, []);
    await frames(page, 30);
    const [none, edge] = [await teal(540, 380), await teal(930, 70)];
    await field(page, [[EGG, 150, -40, 0.1], [EGG, 230, 90, 0.9], [BROOD, -230, 0], [HATCHLING, 90, 130], [HATCHLING, 60, 160], [HATCHLING, 120, 165]]);
    await frames(page, 8);
    await shot(page, 'brood');
    expect(await teal(540, 380)).toBeGreaterThan(none + 300);
    await field(page, [[EGG, 1000, -40], [BROOD, 1000, 120], [EGG, -900, 0, 0.8]]);
    await frames(page, 8);
    await shot(page, 'brood-marks');
    expect(await teal(930, 70)).toBeGreaterThan(edge + 60);
  });

  test('an egg looks different with every step that it is more broken, and is marked at the edge', async ({ page }) => {
    await draws(page);
    await startRun(page);
    /** An egg above the player: dark pixels in the middle of it, which are the cracks, and how much is left of the bar below it */
    const look = async () => {
      const png = (await page.screenshot({ clip: { x: 480, y: 146, width: 40, height: 46 } })).toString('base64');
      return page.evaluate(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let cracks = 0, bar = 0;
        for (let i = 0; i < d.length; i += 4) {
          const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width), [r, green] = [d[i]!, d[i + 1]!];
          if (x >= 10 && x < 30 && y < 24 && r + green + d[i + 2]! < 260) cracks++;
          if (y >= 34 && (green > r + 80 || r > green + 80)) bar++;
        }
        return { cracks, bar };
      }, png);
    };
    const seen: { cracks: number; bar: number }[] = [];
    for (const left of [1, 0.8, 0.5, 0.2]) {
      await field(page, [[EGG, 0, -100, 0.1, left]]);
      await frames(page, 8);
      // Its glow beats every 1.6 seconds and hides some of the cracks: the mean of a whole beat, not whatever moment it is
      const beat: { cracks: number; bar: number }[] = [];
      for (let n = 0; n < 5; n++) { const from = Date.now(); beat.push(await look()); await page.waitForTimeout(Math.max(0, 322 - (Date.now() - from))); }
      seen.push({ cracks: beat.reduce((all, b) => all + b.cracks, 0) / 5, bar: beat.reduce((all, b) => all + b.bar, 0) / 5 });
    }
    const [whole, first, half, nearly] = seen, all = JSON.stringify(seen);
    for (const { cracks } of [half!, nearly!]) expect(cracks, all).toBeGreaterThan(whole!.cracks + 25);
    expect(whole!.bar, all).toBe(0);
    expect(nearly!.bar, all).toBeGreaterThan(5);
    expect(half!.bar, all).toBeGreaterThan(nearly!.bar + 10);
    expect(first!.bar, all).toBeGreaterThan(half!.bar + 10);
    await field(page, [[EGG, -210, -110, 0.1], [EGG, -70, -110, 0.1, 0.8], [EGG, 70, -110, 0.5, 0.5], [EGG, 210, -110, 0.9, 0.2], [EGG, 1000, -40], [EGG, 1000, 100, 0.2, 0.4]]);
    await frames(page, 8);
    await shot(page, 'eggs');
  });

  test('the furious Brood Mother is red, and the place where she comes down is marked', async ({ page }) => {
    await draws(page);
    await startRun(page);
    /** furious, what she does, for how long, and how far she jumps to the right */
    const pose = (mad: boolean, state = 0, t = 0, far = 0) => page.evaluate((v) => { const s = (window as any).__ROTBOX__.sim; s.zblows[0] = v.mad ? 255 : 0; s.zstate[0] = v.state; s.zt[0] = v.t; s.zrot[0] = 0; s.znext[0] = v.far; }, { mad, state, t, far });
    await field(page, [[BROOD, -260, -120]]);
    const at = [292, 143] as const, there = [560, 143] as const, seen: Record<string, number[]> = {};
    for (const [name, ...how] of [['calm', false], ['mad', true], ['crouch', true, 4, 0.3, 340], ['leap', true, 5, 0.17, 340]] as const) {
      await pose(...(how as unknown as [boolean, number, number, number]));
      await frames(page, 10);
      await shot(page, `brood-${name}`);
      seen[name] = [await redAt(page, ...at), await redAt(page, ...there)];
    }
    expect(seen.mad![0], JSON.stringify(seen)).toBeGreaterThan(seen.calm![0]! + 4);
    // Nothing there is red before, and the circle pulses
    for (const name of ['crouch', 'leap']) expect(seen[name]![1], JSON.stringify(seen)).toBeGreaterThan(seen.mad![1]! + 1);
  });

  test('the Gravedigger: the mound, the cracks, the blow and being stuck all look different, and the mound is marked at the edge', async ({ page }) => {
    await draws(page);
    await startRun(page);
    /** The state from DIGS and how long that still takes */
    const pose = (all: readonly (readonly [number, number, number, number])[]) => page.evaluate((list) => {
      const s = (window as any).__ROTBOX__.sim;
      list.forEach(([state, t, rot, rise], i) => { s.zstate[i] = state; s.zt[i] = t; s.zrot[i] = rot; s.zrise[i] = rise; });
    }, all);
    const picture = async () => (await page.screenshot({ clip: { x: 300, y: 80, width: 400, height: 400 } })).toString('base64');
    await field(page, [[DIGGER, -330, -90], [DIGGER, -90, 90], [DIGGER, 140, -90], [DIGGER, 330, 90]]);
    await pose([[4, 5, 0, 1e6], [5, 0.3, 0, 1e6], [1, 0.25, 0.4, 0], [6, 1.6, Math.PI, 0]]);
    await frames(page, 8);
    await shot(page, 'digger');
    const seen = new Set<string>();
    await field(page, [[DIGGER, 0, -60]]);
    for (const one of [[0, 0, 0, 0], [1, 0.3, 0, 0], [4, 5, 0, 1e6], [5, 0.3, 0, 1e6], [6, 1.6, 0, 0], [7, 0.3, 0, 0], [8, 0.3, 0, 0]] as const) {
      await pose([one]);
      await frames(page, 4);
      seen.add(await picture());
    }
    expect(seen.size).toBe(7);
    await field(page, [[DIGGER, 1000, 0], [5, -200, -80], [BROOD, 200, 120]]);
    await pose([[4, 5, 0, 1e6]]);
    await frames(page, 8);
    await shot(page, 'digger-marks');
  });

  test('the earth that the Gravedigger throws is announced where it comes down', async ({ page }) => {
    await draws(page);
    await startRun(page);
    await field(page, [[DIGGER, -260, -120]]);
    await page.evaluate(() => { (window as any).__ROTBOX__.sim.zstate[0] = 8; });
    await frames(page, 10);
    const at = [660, 160] as const, before = await redAt(page, ...at);
    // It stays in the air for the picture
    await page.evaluate(() => { const s = (window as any).__ROTBOX__.sim, x = s.players[0].x, y = s.players[0].y; s.clods = [[160, -120, 0.5], [0, 0, 0.15]].map(([dx, dy, left]) => ({ x: x + dx!, y: y + dy!, fx: x - 260, fy: y - 120, damage: 0, get t() { return left; }, set t(_) { /* */ } })); });
    await frames(page, 10);
    await shot(page, 'digger-toss');
    expect(await redAt(page, ...at)).toBeGreaterThan(before + 1);
  });
});
