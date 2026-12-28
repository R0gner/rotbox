// One page of one direction: index.html?look=a&page=shop
const q = new URLSearchParams(location.search), look = q.get('look') ?? 'd', page = q.get('page') ?? 'shop4';
// a to c are the first round, d to g the second: other texts, other sizes
const [base, content] = 'abc'.includes(look) ? ['base.css', './content.js'] : ['tight.css', './pieces.js'];
const style = (href) => new Promise((done) => { const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href }); css.onload = done; document.head.append(css); });
const [{ pages, loadSigns }, { default: only, ...skin }] = await Promise.all([import(content), import(`./${look}.js`), style(base).then(() => style(`${look}.css`))]);
await loadSigns();
document.body.className = `look-${look} page-${page}`;
document.body.innerHTML = pages[page](only ?? skin);
await document.fonts.ready;
await Promise.all([...document.images].map((i) => i.decode().catch(() => console.error(`missing ${i.src}`))));
document.body.dataset.ready = '1';
