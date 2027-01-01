/** Takes pictures of the drafts, one after the other in one browser, drawn by the processor: node tools/fields/shoot.mjs <folder> forest:2 forest:2:near ... */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const [out, ...jobs] = process.argv.slice(2);
const server = await createServer({ root: process.cwd(), logLevel: 'error', define: { __STILL__: 'false' }, optimizeDeps: { entries: ['tools/fields/page.html'] }, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0], b = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu-compositing', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const job of jobs) {
    const [theme, seed = '1', near] = job.split(':'), page = await b.newPage({ viewport: near ? { width: 1600, height: 900 } : { width: 1600, height: 1076 }, locale: 'de-DE' });
    page.on('pageerror', (e) => console.log('ERR', job, String(e).slice(0, 400)));
    page.on('console', (m) => { if (m.type() === 'error') console.log('LOG', job, m.text().slice(0, 300)); });
    await page.goto(`${base}tools/fields/page.html?theme=${theme}&seed=${seed}${near ? '&near=1' : ''}`);
    await page.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 90_000 }).catch(() => console.log('not ready', job));
    await page.screenshot({ path: `${out}/${theme}-${seed}${near ? '-near' : ''}.png`, timeout: 90_000 });
    console.log(await page.title());
    await page.close();
  }
} finally { await b.close(); await server.close(); }
