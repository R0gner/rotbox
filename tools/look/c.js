import { icon } from './content.js';
export const colours = [['ground', 'Blech der Kiste'], ['kraft', 'Anhänger: das gibt es'], ['paper', 'Frisches Papier: ausgewählt'], ['orange', 'Los, Gurt'], ['good', 'Besser'], ['red', 'Schlechter, zu wenig, Gefahr']];
export const wave = (done, next) => `<div class="wave"><h1>Welle ${done} überstanden</h1><p>Als Nächstes: Welle ${next}</p></div>`;
export const now = (n, of, left) => `<b>Welle ${n}<small>/${of}</small></b><p>${left} übrig</p>`;
/** A bag of blood. The label on it is the player, the marks are quarters. */
export function health({ hp: [now, full] }, i) {
  const share = now / full, top = 24 + (1 - share) * 82, bag = 'M20 12h40q12 0 12 14v62q0 20-16 22H24Q8 108 8 88V26q0-14 12-14z';
  return `<svg class="bag" viewBox="0 0 80 124"><defs><clipPath id="bag${i}${now}"><path d="${bag}"/></clipPath></defs><path d="M34 12V2h12v10M33 109v12M47 109v12" fill="none" stroke="#14160f" stroke-width="7"/><path d="M33 109v11M47 109v11" stroke="#e8dfc4" stroke-width="2.500"/>
    <g clip-path="url(#bag${i}${now})"><path d="M0 0h80v124H0z" fill="#d9d5c0"/><path d="M0 ${top}q20-5 40 0t40 0V124H0z" fill="#b3201b"/><path d="M60 0h20v124H60z" fill="#14160f" opacity=".16"/></g>
    <path d="${bag}" fill="none" stroke="#14160f" stroke-width="5"/><path d="M12 45h9M12 65h9M12 86h9" stroke="#14160f" stroke-width="3"/>
    <path d="M27 40h34v34H27z" fill="var(--c)" stroke="#14160f" stroke-width="3"/><text x="44" y="64" text-anchor="middle" font-size="20" fill="#14160f">S${i + 1}</text></svg>`;
}
export const boss = (name, share) => `<div class="boss"><b>${icon('enemy-boss')}${name}</b><span class="marks">${Array.from({ length: 20 }, (_, i) => `<u class="${i < share * 20 ? 'on' : ''}"></u>`).join('')}</span></div>`;
