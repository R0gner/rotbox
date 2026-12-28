// Pictures of the look samples. The processor draws, never a graphics chip.
// node tools/look/shoot.mjs --assets <folder> --out <folder> [--look d,e,f,g] [--page shop4,shop1,choice,fight,phone,parts]
// The first round: --look a,b,c --page shop,choice,fight,parts,phone
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name, other) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? other : process.argv[at + 1]; };
const here = import.meta.dirname, assets = arg('assets'), out = arg('out');
if (!assets || !out) throw new Error('--assets and --out are needed, see README.md');
const roots = { icons: join(here, '../../src/icons'), assets };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)), [, first, ...rest] = path.split('/');
  try {
    const body = await readFile(roots[first] ? join(roots[first], ...rest) : join(here, path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));
const sizes = { shop1: { viewport: { width: 1366, height: 768 } }, phone: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2 } };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--render-node-override=/dev/null', '--disable-gpu-compositing'] });
await Promise.all(arg('look', 'd,e,f,g').split(',').map(async (look) => {
  for (const name of arg('page', 'shop4,shop1,choice,fight,phone,parts').split(',')) {
    const page = await browser.newPage(sizes[name] ?? { viewport: { width: 1920, height: 1080 } });
    page.on('console', (m) => console.log(look, name, m.text()));
    page.on('pageerror', (e) => console.log(look, name, String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html?look=${look}&page=${name}`);
    await page.locator('body[data-ready]').waitFor({ timeout: 15_000 });
    // What a strict eye may miss: text that is cut off, or anything outside of the window
    const wrong = await page.evaluate(() => [...document.querySelectorAll('body *')].flatMap((e) => {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e), text = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
      if (!r.width || e.closest('.badge, svg') || e.closest('[data-free]')) return [];
      const cut = text && e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline', off = r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1;
      return cut || off ? [`${cut ? 'cut' : 'outside'}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 40)}"`] : [];
    }));
    // A row may not run into the next one, whatever is in it
    const over = await page.evaluate(() => [...document.querySelectorAll('.offer, .tile, .card, .unit, .btn, .row, .cell, .area, .panel, .exact, .head')].flatMap((e) => { const box = e.getBoundingClientRect(); return [...e.querySelectorAll('b, small, p, i, span, strong, td, th')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && !x.closest('[data-free]') && (r.bottom > box.bottom + 1 || r.right > box.right + 1); }).map((x) => `over: ${e.className} "${x.textContent.trim().slice(0, 40)}"`); }));
    // The second round has small letters on purpose, but not smaller than this
    const tiny = 'abc'.includes(look) ? [] : await page.evaluate((least) => [...document.querySelectorAll('body *')].filter((e) => !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < least).map((e) => `tiny ${getComputedStyle(e).fontSize}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 24)}"`), name === 'phone' ? 12 : 13);
    // Two texts may never lie on each other
    const clash = 'abc'.includes(look) ? [] : await page.evaluate(() => { const all = [...document.querySelectorAll('.row, .cell, .head, .health, .picked, .unit, h3, .acts, .foot, .top, .tabs')].flatMap((box) => { const kids = [...box.children].filter((k) => k.textContent.trim() && getComputedStyle(k).position !== 'absolute'); return kids.flatMap((a, i) => kids.slice(i + 1).filter((b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3; }).map((b) => `clash in ${box.className}: "${a.textContent.trim().slice(0, 24)}" and "${b.textContent.trim().slice(0, 24)}"`)); }); return all; });
    const small = name === 'phone' ? await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 44).map((b) => `under 44 px: ${b.textContent.trim()}`)) : [];
    // Contrast of every text against the first solid colour behind it. Only for what stands on a flat colour, that is nearly all of it.
    const pale = await page.evaluate(() => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number), light = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      const found = new Set();
      for (const e of document.querySelectorAll('body *')) {
        if (e.closest('svg') || e.closest('.sold, .off, .slot, .empty') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
        let at = e, back = null;
        for (; at && !back; at = at.parentElement) { const c = getComputedStyle(at).getPropertyValue('--on').trim() || getComputedStyle(at).backgroundColor, v = rgb(c.startsWith('#') ? `${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)}` : c); if (v[3] === undefined || v[3] > .9) back = v; }
        if (!back || e.closest('.fight')) continue;
        const a = light(rgb(getComputedStyle(e).color)), b = light(back), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (ratio < 4.5) found.add(`contrast ${ratio.toFixed(1)}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 24)}"`);
      }
      return [...found];
    });
    for (const w of new Set([...wrong, ...over, ...small, ...tiny, ...clash, ...pale])) console.log(look, name, w);
    await page.screenshot({ path: `${out}/rotbox-${look}-${name}.png` });
    await page.close();
  }
}));
await browser.close();
server.close();
