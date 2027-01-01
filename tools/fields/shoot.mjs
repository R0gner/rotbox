/**
 * Pictures of a field with four people and a hundred zombies, to look at while painting one:
 * npm run field -- 'theme=supermarket&seed=2' 'theme=supermarket&seed=2&near' [--out folder]
 * near: as in the game, without it the whole field. after=topple: with everything lying there that can fall over.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const { values: { out }, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string', default: '.vite-shot' } } });
mkdirSync(out, { recursive: true });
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
    await page.screenshot({ path, timeout: 90000 });
    console.log(path, await page.title());
    await page.close();
  }
} finally { await browser.close(); await server.close(); }
