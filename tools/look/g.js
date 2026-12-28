// The sheet: every player has a corner of the screen, and in it one table that always has all own values in the same order.
// Whatever is selected writes into that table what it would change. The corner has the shape of a phone on its side: one arrangement for all.
import { SHEET, acts, foot, gear, headOf, health, offer, panel, purse, sign, stash, swap, table, title, total, who, exact } from './pieces.js';
export const font = 'IBM Plex Sans Condensed';
export const about = ['So ist es gebaut', ['Jeder hat eine Ecke, so breit wie ein quer gehaltenes Handy.', 'Eigene Werte immer sichtbar, immer in derselben Reihenfolge.', 'Die Auswahl schreibt ihre Änderung direkt hinein.', 'Keine Kästen, nur Spalten und Linien.']];
export const four = 'corners', tell = 'numbers';
const FROM = { 'Max. Leben': 'Max. Leben', 'Fernkampf': 'Fernkampf' };
function sheet(p) {
  const changes = Object.fromEntries(p.pick.rows.map((r) => [FROM[r.name] ?? r.name, r]));
  const lines = SHEET.map(([name, id, usual]) => { const c = changes[name]; return c ? `<tr class="${c.dir}"><td>${name}</td><td>${c.was}</td><td>${sign('right')}${c.will}</td><td>${c.by}</td></tr>` : `<tr><td>${name}</td><td>${p.stats[id] ?? usual}</td><td></td><td></td></tr>`; }).join('');
  return `<table class="table sheet"><tbody>${lines}</tbody></table>`;
}
const values = (p) => p.pick.total ? `${title('Deine Werte', `<small>mit ${p.pick.name}</small>`)}${sheet(p)}${total(p.pick)}` : `${headOf(p.pick)}${exact(p, { head: false })}`;
export const tall = (p, i) => panel(i, `<div class="head">${who(p, i)}${health(p)}${purse(p)}</div><div class="body">`
  + (p.swap ? `<div class="area fill both">${swap(p)}</div>` : `<div class="area">${title('Angebote')}${p.offers.map((o) => offer(o, 'numbers')).join('')}</div><div class="area fill">${values(p)}</div>`)
  + `<div class="area">${title('Ausrüstung')}${p.gear.map((g) => gear({ ...g, next: g.next.split(':')[0].replace(' bis Stufe II', '') })).join('')}${stash(p)}</div></div><div class="deal">${acts(p)}${foot(p)}</div>`, 'quad');
