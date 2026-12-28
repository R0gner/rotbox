// One page of one direction: index.html?look=a&page=shop
import { pages, loadSigns } from './content.js';
const q = new URLSearchParams(location.search), look = q.get('look') ?? 'a', page = q.get('page') ?? 'shop';
const css = document.createElement('link');
Object.assign(css, { rel: 'stylesheet', href: `${look}.css` });
const [skin] = await Promise.all([import(`./${look}.js`), loadSigns(), new Promise((done) => { css.onload = done; document.head.append(css); })]);
document.body.className = `look-${look} page-${page}`;
document.body.innerHTML = pages[page](skin);
await document.fonts.ready;
await Promise.all([...document.images].map((i) => i.decode().catch(() => console.error(`missing ${i.src}`))));
document.body.dataset.ready = '1';
