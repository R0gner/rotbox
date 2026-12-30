// Pictures of the look samples. The processor draws, never a graphics chip.
// Third round:  node tools/look/shoot.mjs --assets <folder> --out <folder> --look h,j,k --page menu,choice6,shop6,shop2,fight6,phone
// Second round: node tools/look/shoot.mjs --assets <folder> --out <folder> --look d,e,f,g --page shop4,shop1,choice,fight,phone,parts
// First round:  node tools/look/shoot.mjs --assets <folder> --out <folder> --look a,b,c --page shop,choice,fight,parts,phone
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name, other) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? other : process.argv[at + 1]; };
const here = import.meta.dirname, assets = arg('assets'), out = arg('out');
if (!assets || !out) throw new Error('--assets and --out are needed, see README.md');
await mkdir(out, { recursive: true });

const roots = { icons: join(here, '../../src/icons'), assets };
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)), [, first, ...rest] = path.split('/');
  if (path === '/favicon.ico') { res.writeHead(204).end(); return; }
  try {
    const body = await readFile(roots[first] ? join(roots[first], ...rest) : join(here, path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.once('listening', done));

const sizes = {
  shop1: { viewport: { width: 1366, height: 768 } },
  phone: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2 },
};
const FIRST_ROUND = new Set(['a', 'b', 'c']);
const SECOND_ROUND = new Set(['d', 'e', 'f', 'g']);
const ownPage = (look) => existsSync(join(here, look, 'index.html'));
const defaultPages = (look) => {
  if (FIRST_ROUND.has(look)) return 'shop,choice,fight,parts,phone';
  if (SECOND_ROUND.has(look)) return 'shop4,shop1,choice,fight,phone,parts';
  return 'menu,choice6,shop6,shop2,fight6,phone';
};

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=swiftshader', '--render-node-override=/dev/null', '--disable-gpu-compositing'],
});

try {
  const looks = arg('look', 'h,j,k').split(',');
  const explicitPages = arg('page', '');
  for (const look of looks) {
    const pages = (explicitPages || defaultPages(look)).split(',');
    const isFirst = FIRST_ROUND.has(look);
    const hasOwn = ownPage(look);
    for (const name of pages) {
      const page = await browser.newPage(sizes[name] ?? { viewport: { width: 1920, height: 1080 } });
      page.on('console', (m) => console.log(look, name, m.text()));
      page.on('pageerror', (e) => console.log(look, name, String(e)));
      const url = hasOwn
        ? `http://127.0.0.1:${server.address().port}/${look}/index.html?page=${name}`
        : `http://127.0.0.1:${server.address().port}/index.html?look=${look}&page=${name}`;
      await page.goto(url);
      await page.locator('body[data-ready]').waitFor({ timeout: 15_000 });
      // What a strict eye may miss: text that is cut off, or anything outside of the window
      const wrong = await page.evaluate(() => [...document.querySelectorAll('body *')].flatMap((e) => {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e), text = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
        if (!r.width || e.closest('.badge, svg') || e.closest('[data-free]')) return [];
        const cut = text && e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline', off = r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1;
        return cut || off ? [`${cut ? 'cut' : 'outside'}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 40)}"`] : [];
      }));
      // A row may not run into the next one, whatever is in it
      const over = await page.evaluate(() => [...document.querySelectorAll('.offer, .tile, .card, .unit, .btn, .row, .cell, .area, .panel, .exact, .head, .entry, .player, button, tr, li')].flatMap((e) => {
        const box = e.getBoundingClientRect();
        if (!box.width || !box.height || e.closest('[data-free]')) return [];
        return [...e.querySelectorAll('b, small, p, i, span, strong, td, th, h1, h2, h3, h4')].filter((x) => {
          const r = x.getBoundingClientRect();
          return r.width && !x.closest('[data-free]') && (r.bottom > box.bottom + 1 || r.right > box.right + 1);
        }).map((x) => `over: ${e.className || e.tagName} "${x.textContent.trim().slice(0, 40)}"`);
      }));
      // From the second round on letters have a minimum size: 13 px on TV, 12 px on phone
      const tiny = isFirst ? [] : await page.evaluate((least) => [...document.querySelectorAll('body *')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && r.height && !e.closest('svg, [data-free]') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < least;
      }).map((e) => `tiny ${getComputedStyle(e).fontSize}: ${e.className || e.tagName} "${e.textContent.trim().slice(0, 24)}"`), name === 'phone' ? 12 : 13);
      // Two texts may never lie on each other
      const clash = isFirst ? [] : await page.evaluate(() => {
        const boxes = document.querySelectorAll('.row, .cell, .head, .health, .picked, .unit, h3, .acts, .foot, .top, .tabs, .entry, .player, .hud, .card, .offer, .gear, header, footer, nav');
        return [...boxes].flatMap((box) => {
          if (box.closest('[data-free]')) return [];
          const kids = [...box.children].filter((k) => {
            const r = k.getBoundingClientRect(), s = getComputedStyle(k);
            return r.width && r.height && k.textContent.trim() && s.position !== 'absolute' && s.position !== 'fixed' && !k.closest('[data-free]');
          });
          return kids.flatMap((a, i) => kids.slice(i + 1).filter((b) => {
            const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
            return Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3;
          }).map((b) => `clash in ${box.className || box.tagName}: "${a.textContent.trim().slice(0, 24)}" and "${b.textContent.trim().slice(0, 24)}"`));
        });
      });
      const small = name === 'phone' ? await page.evaluate(() => [...document.querySelectorAll('button, [role="button"]')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height < 44;
      }).map((b) => `under 44 px: ${b.textContent.trim()}`)) : [];
      // Contrast of every text against the first solid colour behind it. Only for what stands on a flat colour, that is nearly all of it.
      const pale = await page.evaluate(() => {
        const rgb = (c) => c.match(/[\d.]+/g).map(Number), light = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
        const found = new Set();
        for (const e of document.querySelectorAll('body *')) {
          const r = e.getBoundingClientRect();
          if (!r.width || !r.height || e.closest('svg') || e.closest('.sold, .off, .slot, .empty, [data-free]') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
          let at = e, back = null;
          for (; at && !back; at = at.parentElement) {
            const c = getComputedStyle(at).getPropertyValue('--on').trim() || getComputedStyle(at).backgroundColor;
            const v = rgb(c.startsWith('#') ? `${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)}` : c);
            if (v[3] === undefined || v[3] > .9) back = v;
          }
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
  }
} finally {
  await browser.close();
  server.close();
}
