// Equipment: everything that can be had lies in a grid of slots, everything exact about the selected one stands in one place
import { acts, cell, exact, foot, gearCell, health, panel, purse, stash, swap, tabs, title, who, brief } from './pieces.js';
export const font = 'Archivo, Breite 80';
export const about = ['So ist es gebaut', ['Alles, was man haben kann, liegt in einem festen Raster.', 'Alles Genaue steht an einer einzigen Stelle.', 'Beim Tauschen bleiben die Angebote sichtbar.', 'Leere Fächer zeigen, wo noch Platz ist.']];
export const offer = cell, gear = gearCell, grid = 'cells', gearGrid = 'cells own';
const lots = (p) => `<div class="area">${title('Angebote')}<div class="cells">${p.offers.map(cell).join('')}${'<div class="cell none"></div>'.repeat(6 - p.offers.length)}</div></div>`;
const mine = (p, places) => `<div class="area">${title('Deine Ausrüstung')}<div class="cells own">${p.gear.map(gearCell).join('')}</div>${stash(p, places)}</div>`;
export const tall = (p, i) => panel(i, `<div class="head">${who(p, i)}${purse(p)}</div>${health(p)}${tabs()}${lots(p)}${mine(p, 11)}<div class="area fill inspect">${p.swap ? swap(p, { more: false }) : exact(p, { reach: true })}</div>${acts(p)}${foot(p)}`, 'tall');
export const wide = (p, touch) => panel(0, `<div class="head">${who(p, 0)}${health(p)}${tabs()}${purse(p)}</div><div class="body"><div class="side">${lots(p)}${mine(p, touch ? 0 : 11)}${touch ? '' : acts(p)}</div><div class="area fill inspect">${touch ? brief(p) : exact(p)}</div></div>${foot(p, touch)}`, 'wide');
