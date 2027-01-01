/**
 * Pictures of a field with four people and a hundred zombies, to look at while painting one:
 * npm run field -- 'theme=supermarket&seed=2' 'theme=supermarket&seed=2&near' [--out folder]
 * npm run field -- --contrast 'theme=supermarket&seed=2&near' measures instead how far coins, bullets, zombies and people are from the floor in the light. With &water only on the water.
 * near: as in the game, without it the whole field. after=topple: with everything lying there that can fall over. moment=train or warns: when one passes or is announced.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const { values: { out, contrast }, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: '.vite-shot' }, contrast: { type: 'boolean', default: false } } });
mkdirSync(out, { recursive: true });

/** In the page: two pictures, and for every place how far the clearest pixels of the thing there are from the same ones without it, in OKLab times 100. all: with the colour, light: only how bright it is */
async function distance([without, withIt, spots]) {
  const pixels = async (png) => { const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), g = new OffscreenCanvas(b.width, b.height).getContext('2d'); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height); };
  const lab = ({ data, width }, x, y) => {
    const [r, g, b] = [0, 1, 2].map((k) => { const v = data[(y * width + x) * 4 + k] / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  };
  const [a, b] = [await pixels(without), await pixels(withIt)], all = [], light = [], floor = [];
  for (const [x, y] of spots) {
    if (x < 14 || y < 14 || x > a.width - 14 || y > a.height - 14) continue;
    const here = [];
    for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const p = lab(a, Math.round(x) + i, Math.round(y) + j), q = lab(b, Math.round(x) + i, Math.round(y) + j); here.push([Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), Math.abs(q[0] - p[0]), p[0]]); }
    here.sort((p, q) => q[0] - p[0]);
    const mean = (k) => (here.slice(0, 40).reduce((n, v) => n + v[k], 0) / 40) * 100;
    all.push(mean(0)); light.push(mean(1)); floor.push(mean(2));
  }
  const say = (list) => { list.sort((p, q) => p - q); return { mean: +(list.reduce((n, v) => n + v, 0) / list.length).toFixed(1), worstTenth: +list[Math.floor(list.length / 10)].toFixed(1) }; };
  return { n: all.length, all: say(all), light: say(light), floor: say(floor).mean };
}
const server = await createServer({ root: process.cwd(), logLevel: 'error', define: { __STILL__: 'false' }, optimizeDeps: { entries: ['tools/fields/page.html'] }, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
// The processor draws, never the graphics chip
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu-compositing', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const job of positionals) {
    const page = await browser.newPage({ viewport: { width: 1600, height: job.includes('near') ? 900 : 1076 } }), path = join(out, `${job.replace(/\W+/g, '-')}.png`);
    page.on('pageerror', (e) => console.error(String(e).slice(0, 400)));
    await page.goto(`${server.resolvedUrls.local[0]}tools/fields/page.html?${job}`);
    await page.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 90000 });
    if (contrast) {
      const shot = async (...what) => { const spots = await page.evaluate((w) => window.lay(...w), what); return [(await page.screenshot({ timeout: 90000 })).toString('base64'), spots]; };
      const [nothing] = await shot('nothing');
      for (const what of ['coins', 'bullets']) { const [png, spots] = await shot(what); console.log(job, what, JSON.stringify(await page.evaluate(distance, [nothing, png, spots]))); }
      for (const what of ['zombies', 'people']) { const [without] = await shot(what, true), [png, spots] = await shot(what); console.log(job, what, JSON.stringify(await page.evaluate(distance, [without, png, spots]))); }
    } else {
      await page.screenshot({ path, timeout: 90000 });
      console.log(path, await page.title());
    }
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
