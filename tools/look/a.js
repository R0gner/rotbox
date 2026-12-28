import { icon } from './content.js';
export const colours = [['ground', 'Tisch'], ['piece', 'Spielstein: hier geht etwas'], ['gold', 'Münzen, Preis'], ['go', 'Los, besser'], ['bad', 'Schlechter, zu wenig, Gefahr'], ['c', 'Farbe des Spielers: ausgewählt']];
export const wave = (done, next) => `<div class="wave"><h1>Welle ${done} überstanden</h1><p>Als Nächstes: Welle ${next}</p></div>`;
export const now = (n, of, left) => `<b>Welle ${n}<small>/${of}</small></b><p>${left} übrig</p>`;
/** The face loses its colour from the top. A plaster below 70 %, a crack below 30 %. */
export function health({ hp: [now, full], face }) {
  const gone = (1 - now / full) * 100, share = now / full;
  const plaster = '<svg class="plaster" viewBox="0 0 40 24"><path d="M6 3 34 2q4 0 4 5v9q0 5-4 5L6 22q-4 0-4-5V8q0-5 4-5z" fill="#f2c99a" stroke="#120e18" stroke-width="3"/><path d="M14 4v17M26 4v17" stroke="#120e18" stroke-width="2"/><path d="M18 9h0M22 9h0M18 15h0M22 15h0" stroke="#8b4c2d" stroke-width="3" stroke-linecap="round"/></svg>';
  const crack = '<svg class="crack" viewBox="0 0 40 60"><path d="M22-4 14 14l9 6-10 14 8 6-6 16" fill="none" stroke="#120e18" stroke-width="5" stroke-linejoin="round"/></svg>';
  return `<div class="face" style="--gone:${gone}%"><span class="pale">${icon(face)}</span><span class="alive">${icon(face)}</span>${gone ? '<u></u>' : ''}${share < .7 ? plaster : ''}${share < .3 ? crack : ''}</div>`;
}
export const boss = (name, share) => `<div class="boss"><span class="mask">${icon('enemy-boss')}</span><b>${name}</b><span class="life"><u style="width:${share * 100}%"></u></span></div>`;
