import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const sheets = [...readdirSync(new URL('../../src/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).map((f) => `src/${f}`), 'index.html'];
/** Selectors and declarations, also those inside of media queries */
const rules = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selectors: selector!.split(',').map((s) => s.trim()), body: body! }));
/** Elements that fill the window: the page and the screens, by class or by id */
const screens = [...read('index.html').matchAll(/id="(\w+)" class="screen(?: side)?"/g)].map((m) => `#${m[1]}`);
const fillsWindow = (selector: string) => {
  const last = selector.split(/[\s>+~]+/).pop()!;
  return /^(html|body|\*|:root)(?![\w-])/.test(last) || /\.screen(?![\w-])/.test(last) || screens.some((id) => new RegExp(`${id}(?![\\w-])`).test(last));
};
const scrolls = (body: string) => /overflow(-[xy])?\s*:[^;]*\b(auto|scroll|overlay)\b/.test(body);

describe('The browser never shows a scrollbar', () => {
  it('neither the page nor a screen may scroll, only what is inside of them', () => {
    expect(sheets).toContain('src/look/page.css');
    expect(sheets).toContain('src/look/catalogue.css');
    expect(screens).toContain('#catalogue');
    const bad = sheets.flatMap((file) => rules(read(file)).filter((r) => scrolls(r.body)).flatMap((r) => r.selectors.filter(fillsWindow).map((s) => `${file}: ${s}`)));
    expect(bad).toEqual([]);
    expect(read('index.html')).not.toMatch(/style="[^"]*overflow/);
  });
  it('the page is fixed to the window, scrollbars look the same everywhere, only details with a soft edge have none', () => {
    const css = read('src/look/page.css'), of = (selector: string) => rules(css).filter((r) => r.selectors.includes(selector)).map((r) => r.body).join(';');
    for (const s of ['html', 'body', '.screen']) expect(of(s), s).toMatch(/overflow: clip/);
    const hides = rules(css).filter((r) => r.body.includes('scrollbar-width: none'));
    expect(hides.map((r) => r.selectors)).toEqual([['.slot .exact', '.page.about', '.page.offers', '.stash']]);
    for (const file of sheets) expect(read(file).replace('scrollbar-width: none', '').match(/scrollbar-(width|color)/g)?.length ?? 0, file).toBe(file === 'src/look/page.css' ? 2 : 0);
  });
});
