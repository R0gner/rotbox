// The pieces and pages of the second round (d to g). One markup for all, a skin may bring its own arrangement of the shop.
import { ALONE, FIGHT, FORMS, PLAYERS, SHEET } from './facts.js';
const signs = {};
const SIGNS = ['up', 'down', 'right', 'left', 'check', 'cross', 'locked', 'heart', 'one', 'shield', 'reach', 'swords', 'speed', 'move', 'bolt', 'sparkle', 'heal', 'spikes', 'dice', 'blade', 'bullet', 'zombie', 'pause', 'dead'];
export const loadSigns = () => Promise.all(SIGNS.map(async (id) => { signs[id] = (await (await fetch(`/icons/ui-${id}.svg`)).text()).replace('<svg', '<svg class="sign" aria-hidden="true"'); }));
export const sign = (id) => signs[id];
export const icon = (id) => `<img class="icon" src="/icons/${id}.svg" alt="">`;
const STICK = '<svg class="stick" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 5v9M8 11l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2.500"/></svg>';
export const key = (label) => `<kbd>${label === 'R3' ? STICK : ''}${label}</kbd>`;
export const coins = (n, look = '') => `<span class="coins ${look}">${n}${icon('thing-coin')}</span>`;
export const hint = (k, text, more = '') => `<span class="hint">${key(k)}${text}${more}</span>`;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const PURPOSE = { one: ['one', 'Einer'], safe: ['shield', 'Schutz'], reach: ['reach', 'Reichweite'] };
export const purpose = (id) => (id ? `<span class="tag">${sign(PURPOSE[id][0])}${PURPOSE[id][1]}</span>` : '');
export const has = (o, state) => (o.state ?? '').split(' ').includes(state);
const rare = (n) => `<span class="rare">${'<u></u>'.repeat(n + 1)}</span>`;
export const slot = (id, more = '') => `<span class="slot">${icon(id)}${more}</span>`;
export const title = (text, more = '') => `<h3><span>${text}</span><i class="rule"></i>${more}</h3>`;

/** Exact: what is there, what healing adds, what is full */
export const bar = ([now, then, full]) => `<span class="bar"><u class="now" style="width:${now / full * 100}%"></u><u class="then" style="width:${(then - now) / full * 100}%"></u></span>`;
export const badge = (i) => `<span class="badge">${i + 1}</span>`;
export const who = (p, i) => `<div class="who">${badge(i)}<b>${p.name}</b><small>${p.role}</small></div>`;
export const health = (p) => `<div class="health"><span class="life">${sign('heart')}<b>${p.hp[0]}</b><small>/ ${p.hp[2]}</small></span>${bar(p.hp)}${p.heal ? `<span class="heal">Heilen auf <b>${p.hp[1]}</b>${coins(p.heal)}</span>` : '<span class="heal none">Leben ist voll</span>'}</div>`;
export const tabs = () => `<div class="tabs">${key('LB')}<b class="on">Angebote</b><b>Meine Werte</b><b>Letzte Runde</b>${key('RB')}</div>`;

const priceOf = (o) => has(o, 'sold') ? `<span class="done">${sign('check')}Gekauft</span>` : `<span class="price">${has(o, 'locked') ? sign('locked') : ''}${coins(o.price, has(o, 'poor') ? 'poor' : '')}</span>`;
const words = (o) => o.does.filter((d) => d.words).map((d) => `<i class="${d.dir}">${sign(d.dir)}${d.words}</i>`).join('');
const numbers = (o, stat) => o.does.map((d) => `<i class="${d.dir}">${sign(d.sign)}${d.by}${stat ? ` <em>${d.stat}</em>` : ''}</i>`).join('');
/** An offer as a row: `tell` is words, or the numbers with the name of the value */
export const offer = (o, tell = 'words') => `<div class="row offer ${tell} ${o.state ?? ''}">${slot(o.icon, rare(o.rarity))}<b class="name">${o.name}</b><small class="meta">${has(o, 'locked') ? 'gesperrt' : o.meta}</small>${priceOf(o)}<p class="does">${tell === 'numbers' ? numbers(o, true) : words(o)}</p>${tell === 'both' ? `<p class="does by">${numbers(o, true)}</p>` : ''}</div>`;
/** An offer as a slot of the grid */
export const cell = (o) => `<div class="cell offer ${o.state ?? ''}">${slot(o.icon, rare(o.rarity))}${priceOf(o)}<b class="name">${o.name}</b><p class="does">${numbers(o, true)}</p></div>`;

const step = (g) => `<span class="step">${ROMAN[g.level]}${sign('right')}${ROMAN[g.level + 1]}</span>`;
const GEAR = {
  ready: (g) => [step(g), coins(g.price)],
  leaves: (g) => [`<span class="level">${ROMAN[g.level]}</span>`, '<span class="mark">Würde ersetzt</span>'],
  learn: (g) => [`<span class="level">${ROMAN[g.level]}</span>`, `<span class="learn"><u style="width:${g.learnt}%"></u></span>`],
  poor: (g) => [step(g), coins(g.price, 'poor')],
};
/** What can be upgraded now is green as a whole row */
export const gear = (g) => { const [level, end] = GEAR[g.state](g); return `<div class="row gear ${g.state} ${g.on ? 'on' : ''}">${slot(g.icon)}<b class="name">${g.name}</b>${level}<span class="end">${end}</span><small class="meta">${g.mark ? `<span class="mark">${g.mark}</span>` : g.next}</small></div>`; };
export const gearCell = (g) => { const [level, end] = GEAR[g.state](g); return `<div class="cell gear ${g.state} ${g.on ? 'on' : ''}">${slot(g.icon)}${level}<b class="name">${g.name}</b><span class="end">${end}</span></div>`; };
export const stash = (p, places = 0) => `<div class="stash">${p.stash.map(([id, n]) => slot(id, n ? `<b class="many">${n}</b>` : '')).join('')}${'<span class="slot empty"></span>'.repeat(Math.max(0, places - p.stash.length))}</div>`;

const cols = (p) => `<thead><tr><th>Wert</th>${[p.from, p.to].map(([a, b]) => `<th>${a}${b ? `<b>${b}</b>` : ''}</th>`).join('')}<th>Unterschied</th></tr></thead>`;
/** Before, after, difference. Green and red only where it is clear what is better. */
export const table = (p, { notes = true, most = 99 } = {}) => `<table class="table">${cols(p)}<tbody>${p.rows.slice(0, most).map((r) => `<tr class="${r.dir}"><td>${r.name}</td><td>${r.was}</td><td>${r.will}</td><td>${r.dir ? sign(r.dir) : ''}${r.by}</td></tr>${notes && r.note ? `<tr class="note"><td colspan="4">${r.note}</td></tr>` : ''}`).join('')}</tbody></table>`;
export const headOf = (p) => `<div class="picked">${slot(p.icon)}<b class="name">${p.name}${p.step ? ` <span class="step">${p.step[0]}${sign('right')}${p.step[1]}</span>` : ''}</b>${coins(p.price, p.poor ? 'poor' : '')}<small class="meta">${p.meta}</small></div>`;
export const total = (p) => (p.total ? `<p class="total"><small>Insgesamt</small>${p.total.filter((t) => t[2]).map(([a, b, dir]) => `<span class="${dir ?? 'same'}">${a} <b>${b}</b></span>`).join('')}</p>` : '');
/** The same as a table: for which of my things it is good, and for which it does nothing */
export const reach = (p) => (p.total ? `<table class="table reach"><thead><tr><th>Wirkt auf</th><th>Insgesamt</th></tr></thead><tbody>${p.total.map(([a, b, dir = '']) => `<tr class="${dir}"><td>${a}</td><td>${dir ? sign(dir) : ''}${b}</td></tr>`).join('')}</tbody></table>` : '');
/** A number and its unit stay on one line */
const glue = (text) => text.replace(/(\d) (%|s\b)/g, '$1\u00a0$2');
const gain = (p, verb = 'Neu') => (p.gain ? `<p class="gain"><small>${verb}</small><b>${p.gain[0]}</b> ${purpose(p.gain[1])} ${glue(p.gain[2])}</p>` : '');
const more = (p) => (p.more ?? []).map(([head, forms]) => `<section class="more"><h4>${head}</h4>${forms.map(([name, id, text]) => `<p><b>${name}</b> ${purpose(id)} ${glue(text)}</p>`).join('')}</section>`).join('');
const keep = (p) => (p.keep ? `<p class="gain kept"><small>Bleibt</small><b>${p.keep[0]}</b> ${glue(p.keep[1])}</p>` : '');
/** Everything exact about what is selected */
export const exact = (p, look = {}) => `<section class="exact">${look.head === false ? '' : headOf(p.pick)}${p.pick.step ? '' : `<p class="say">${p.pick.say}</p>`}${table(p.pick, look)}${p.pick.more ? '' : gain(p.pick)}${keep(p.pick)}${look.reach ? reach(p.pick) : total(p.pick)}${look.more === false ? '' : more(p.pick)}</section>`;
export const swap = (p, look = {}) => `<section class="exact swap"><h2>Waffe tauschen?</h2><div class="trade"><div class="pair"><div>${slot(p.swap[1])}<b class="name">Pistole II</b><small class="meta">hast du</small></div>${sign('right')}<div class="new">${slot(p.pick.icon)}<b class="name">Schrotflinte II</b><small class="meta">Episch</small></div></div><p class="gain lost"><small>Du verlierst</small>${p.swap[0]}</p>${gain(p.pick, 'Du gewinnst')}${look.more === false ? '' : more({ more: p.pick.more.slice(1) })}</div>${table(p.pick, look)}</section>`;

export const acts = (p) => p.swap ? '' : `<div class="acts"><span class="hint ${p.act.startsWith('Zu') ? 'no' : ''}">${p.act.startsWith('Zu') ? '' : key('A')}${p.act}</span>${p.act === 'Verbessern' ? '' : hint('LT', 'Sperren')}${hint('R3', 'Details')}</div>`;
const button = (look, k, text, more = '') => `<button class="btn ${look}">${k ? key(k) : ''}<span>${text}</span>${more}</button>`;
export const foot = (p, touch = false) => `<div class="foot">${p.swap ? button('', 'X', 'Behalten') + button('go', 'A', 'Tauschen', coins(p.pick.price)) : `${touch ? button('', '', 'Sperren') : ''}${button('', touch ? '' : 'RT', 'Neu würfeln', coins(6))}${touch ? button('go', '', p.act, coins(p.pick.price)) : ''}${button(touch ? '' : 'go', touch ? '' : 'Y', 'Bereit', touch ? '' : '<small>halten</small>')}`}</div>`;
export const top = () => `<header class="top"><b>Welle 7 überstanden</b><span>Als Nächstes: Welle 8</span><i></i>${key('LB')}${hint('RB', 'Seite')}${hint('R3', 'Details')}${hint('X', 'Zurück')}${hint('Start', 'Menü')}</header>`;
export const COLORS = ['#4aa8ff', '#ff6b57', '#5fd66b', '#ffc845'];
export const panel = (i, body, look = '') => `<article class="panel ${look}" style="--p:${COLORS[i]}">${body}</article>`;
const purse = (p) => `<span class="purse">${coins(p.coins)}</span>`;

/** One column for each player, as today. The hole in the middle of today is where the exact values are. */
const tall = (p, i) => panel(i, `<div class="head">${who(p, i)}${purse(p)}</div>${health(p)}${tabs()}`
  + (p.swap ? `<div class="area fill">${swap(p)}</div>` : `<div class="area">${title('Angebote')}${p.offers.map((o) => offer(o)).join('')}</div><div class="area fill">${exact(p)}</div>`)
  + `<div class="area">${title('Deine Ausrüstung')}${p.gear.map(gear).join('')}${stash(p)}</div>${acts(p)}${foot(p)}`, p.swap ? 'tall swaps' : 'tall');
/** On the phone the most important values, the rest is one tap away */
export const brief = (p) => `${exact(p, { most: 7, more: false })}<button class="btn all">Alle Werte und Stufe III</button>`;
/** One player with a whole screen: offers, values and gear next to each other */
const wide = (p, touch, tell = 'words') => panel(0, `<div class="head">${who(p, 0)}${health(p)}${tabs()}${purse(p)}</div><div class="body"><div class="area">${title('Angebote')}${p.offers.map((o) => offer(o, touch ? tell : 'both')).join('')}${touch ? '' : `<div class="under">${acts(p)}</div>`}</div><div class="area fill">${touch ? brief(p) : exact(p)}</div><div class="area">${title('Deine Ausrüstung')}${p.gear.map(gear).join('')}${stash(p)}</div></div>${foot(p, touch)}`, 'wide');

const unit = ({ hp: [now, full], slots }, i) => { const p = PLAYERS[i]; return `<div class="unit ${now / full < .25 ? 'low' : ''}" style="--p:${COLORS[i]}"><span class="face">${icon(p.face)}</span>${badge(i)}<span class="life">${sign('heart')}<b>${now}</b><small>/ ${full}</small></span>${coins(p.coins)}${bar([now, now, full])}<div class="tools">${slots.map(([id, n, wait, k]) => `<span class="tool ${wait ? 'waits' : ''}">${icon(id)}<u style="height:${wait * 100}%"></u>${n ? `<b>${n}</b>` : ''}<kbd>${k}</kbd></span>`).join('')}</div></div>`; };
const choiceTable = () => `<table class="table three"><thead><tr><th>Wert</th><th>jetzt<b>${FORMS.heads[0]}</b></th><th>Stufe II<b>${FORMS.heads[1]}</b></th><th class="on">Stufe II<b>${FORMS.heads[2]}</b></th></tr></thead><tbody>${FORMS.rows.map(([name, was, a, b, da, db]) => `<tr class="${da ? 'up' : ''}"><td>${name}</td><td>${was}</td>${[[a, da], [b, db]].map(([v, d], i) => `<td class="${i ? 'on' : ''}">${d ? `<small>${sign('up')}${d}</small>` : ''}${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export const cards = () => FORMS.cards.map(([name, id, shot, line], i) => `<div class="card ${i ? 'on' : ''}"><b class="name">${name}</b>${purpose(id)}<img src="${shot}" alt=""><p>${line}</p></div>`).join('');

const colour = (look, name, text) => `<tr><td><u class="${look}"></u></td><td>${name}</td><td>${text}</td></tr>`;
const legend = () => `<table class="legend"><thead><tr><th></th><th>Farbe</th><th>heißt</th></tr></thead><tbody>${colour('c-good', 'Grün', 'wird besser, kannst du verbessern, kannst du bestätigen')}${colour('c-bad', 'Rot', 'Leben, wird schlechter, zu teuer')}${colour('c-coin', 'Gelb', 'Münzen und Preise, sonst nichts')}${colour('c-mine', 'Spielerfarbe', 'gehört dir, hast du ausgewählt')}${colour('c-text', 'Weiß', 'ist so, ohne Wertung')}${colour('c-dim', 'Grau', 'Nebensache, gerade nicht möglich')}</tbody></table><p class="aside">Nie die Farbe allein: Besser und schlechter haben ein Dreieck, zu teuer sagt es unten im Klartext, die Auswahl hat einen Rahmen.</p>`;
const parts = (skin) => { const p = PLAYERS[0], view = skin.offer ?? offer, own = skin.gear ?? gear; const o = (at, state) => view({ ...p.offers[at], state }); return `<main class="parts" style="--p:${COLORS[0]}">
<section class="area">${title('Farbe heißt')}${legend()}</section>
<section class="area">${title('Angebot')}<div class="${skin.grid ?? 'list'}">${o(1, '')}${o(1, 'on')}${o(2, 'poor')}${o(3, 'locked')}${o(4, 'sold')}${o(0, '')}</div><p class="aside">Der Reihe nach: frei, ausgewählt, zu teuer, gesperrt, gekauft, Waffe. Die Striche am Bild sind die Seltenheit, einer bis vier.</p></section>
<section class="area">${title('Schrift')}<p class="t1">Welle 7 überstanden</p><p class="t2">Schrotflinte II, Baseballschläger</p><p class="t3">Schneller beim Angreifen, 1.234 Schaden/s</p><p class="t4">Hilfsfähigkeit, alle 13,5 s, neu für dich</p><p class="aside">${skin.font}. Ziffern gleich breit: <br><span class="fig">1.111 +81 % 0,43 s</span><br><span class="fig">2.457 −20 % 1,30 s</span></p>${title(skin.about[0])}<ul>${skin.about[1].map((t) => `<li>${t}</li>`).join('')}</ul></section>
<section class="area">${title('Ausrüstung')}<div class="${skin.gearGrid ?? 'list'}">${own(p.gear[0])}${own({ ...p.gear[1], on: true })}${own({ ...p.gear[2], state: 'poor' })}${own(PLAYERS[1].gear[1])}${skin.gearGrid ? '' : own(PLAYERS[2].gear[0])}</div><p class="aside">Bereit, ausgewählt, zu teuer, lernt noch${skin.gearGrid ? '' : ', würde ersetzt'}.</p>${stash(p, 10)}</section>
<section class="area">${title('Vorher und nachher')}${headOf(p.pick)}${table(p.pick)}${total(p.pick)}${gain(ALONE.pick)}</section>
<section class="area">${title('Leben')}${health(p)}${health(PLAYERS[1])}${health(PLAYERS[2])}${title('Tasten')}<div class="foot">${button('', 'RT', 'Neu würfeln', coins(6))}${button('go', 'Y', 'Bereit', '<small>halten</small>')}</div><div class="foot">${button('', 'X', 'Zurück')}${button('off', '', 'Zu wenig Münzen')}</div><div class="acts">${hint('A', 'Kaufen')}${hint('LT', 'Sperren')}${hint('R3', 'Details')}</div>${tabs()}<div class="people">${PLAYERS.map((q, i) => `<span style="--p:${COLORS[i]}">${who(q, i)}</span>`).join('')}</div></section>
</main>`; };

export const pages = {
  shop4: (skin) => `${top()}<main class="four ${skin.four ?? ''}">${PLAYERS.map(skin.tall ?? tall).join('')}</main>`,
  shop1: (skin) => `${top()}<main class="one">${(skin.wide ?? wide)(ALONE, false)}</main>`,
  phone: (skin) => `<main class="one">${(skin.wide ?? wide)(ALONE, true, skin.tell)}</main>`,
  choice: () => { const p = PLAYERS[0]; return `${top()}<main class="mid">${panel(0, `<div class="head">${who(p, 0)}${health(p)}${purse(p)}</div><div class="body"><div class="area pick"><h2>Pistole: Welche Stufe II?</h2><small class="meta">Deine Wahl gilt für diesen Lauf.</small><div class="cards">${cards()}</div></div><div class="area fill">${title('Genaue Werte')}${choiceTable()}</div></div><div class="foot">${button('', 'X', 'Zurück')}${button('go', 'A', 'Verbessern', coins(14))}</div>`, 'choose')}</main>`; },
  fight: () => `<div class="field" data-free></div><div class="wave"><b>Welle 10</b><small>von 20</small><span>23 übrig</span></div><div class="boss"><span class="life">${icon('enemy-boss')}<b>Der Kasten</b></span><span class="left"><b>6.410</b> / 10.200</span>${bar([6410, 6410, 10200])}</div><main class="units">${FIGHT.map(unit).join('')}</main>`,
  parts,
};
export { PLAYERS, SHEET, purse };
