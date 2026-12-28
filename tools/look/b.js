import { icon, sign } from './content.js';
export const colours = [['ground', 'Asphalt'], ['plate', 'Schild im Dunkeln'], ['white', 'Angestrahlt: ausgewählt'], ['yellow', 'Kostet Münzen'], ['go', 'Los, besser'], ['red', 'Abgesperrt, zu teuer, Gefahr']];
/** The sign at the end of a German town: what lies behind is crossed out, the next place stands above it */
export const wave = (done, next) => `<div class="wave"><div class="town"><span>Welle ${next}${sign('up')}</span><b>Welle ${done}</b></div><p><b>Überstanden</b>Als Nächstes: Welle ${next}</p></div>`;
export const now = (n, of, left) => `<b>Welle ${n}<small>/${of}</small></b><p>${left} übrig</p>`;
/** A barrier: each stripe is a tenth, what is gone has broken off */
const plank = (share) => `<div class="plank"><span class="gone"></span><span class="wood ${share < 1 ? 'broken' : ''}" style="width:${share * 100}%"><u style="width:${100 / share}%"></u></span></div>`;
const lamp = '<svg class="lamp" viewBox="0 0 32 40"><path d="M9 28h14v9H9z" fill="#161616"/><circle cx="16" cy="16" r="14" fill="#161616"/><circle class="light" cx="16" cy="16" r="10.500"/><path d="M10 13a7 7 0 0 1 5-4" fill="none" stroke="#fff" stroke-width="2.500" stroke-linecap="round"/></svg>';
export const health = ({ hp: [now, full] }) => `<div class="health">${lamp}${plank(now / full)}</div>`;
export const boss = (name, share) => `<div class="boss">${lamp}${plank(share)}${lamp}<b>${icon('enemy-boss')}${name}</b></div>`;
