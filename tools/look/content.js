// What all directions show, taken from today's pages (texts of src/i18n/de.ts). A direction only brings its style sheet and a skin:
// how the wave, the health and the boss look. Everything else is the same markup for all three.
const signs = {};
const SIGNS = ['up', 'down', 'right', 'left', 'check', 'cross', 'locked', 'unlocked', 'heart', 'one', 'shield', 'pause', 'dead'];
export const loadSigns = () => Promise.all(SIGNS.map(async (id) => { signs[id] = (await (await fetch(`/icons/ui-${id}.svg`)).text()).replace('<svg', '<svg class="sign" aria-hidden="true"'); }));
export const sign = (id) => signs[id];
export const icon = (id) => `<img class="icon" src="/icons/${id}.svg" alt="">`;
export const key = (label) => `<kbd>${label}</kbd>`;
export const coins = (n) => `<span class="coins"><b>${n}</b>${icon('thing-coin')}</span>`;
export const COLORS = ['#4aa8ff', '#ff6b57', '#5fd66b', '#ffc845'];

const plus = (text) => ({ text, good: true }), minus = (text) => ({ text, good: false });
const PURPOSE = { one: ['one', 'Einer'], safe: ['shield', 'Schutz'] };
export const purpose = (id) => `<span class="tag ${id}">${sign(PURPOSE[id][0])}${PURPOSE[id][1]}</span>`;

const PLAYERS = [
  {
    name: 'Spieler 1', coins: 118, hp: [62, 97, 100], heal: 13,
    weapon: { icon: 'weapon-shotgun-2', name: 'Schrotflinte II', meta: 'ersetzt Pistole I', price: 95, rarity: 2, does: [plus('Viel mehr Schaden'), minus('Langsamer beim Angreifen')], form: ['Paukenschlag', 'one'] },
    items: [
      { icon: 'item-vest', name: 'Schutzweste', meta: 'neu für dich', price: 30, rarity: 1, does: [plus('+4 Rüstung'), plus('+10 Max. Leben')], state: 'on' },
      { icon: 'item-energy', name: 'Energydrink', meta: 'neu für dich', price: 135, rarity: 2, does: [plus('+18 % Angriffstempo'), plus('+6 % Tempo'), minus('−8 Max. Leben')], state: 'poor', missing: 17 },
      { icon: 'item-watch', name: 'Taschenuhr', meta: 'neu für dich', price: 48, rarity: 1, does: [plus('+18 % Aufladetempo')], state: 'locked' },
      { icon: 'item-coffee', name: 'Kalter Kaffee', meta: 'hast du 1×', price: 24, rarity: 0, does: [plus('+9 % Angriffstempo'), minus('−0,1/s Regeneration')] },
    ],
    gear: [
      { icon: 'weapon-pistol', name: 'Pistole', kind: 'Schusswaffe', level: 1, of: 4, learnt: 1, say: 'Stufe II freigespielt', forms: [['Letzter Gruß', 'one', 'Die letzte Kugel trifft viel härter.', 'weapon-pistol-2'], ['Platz da!', 'safe', 'Nachladen stößt alle in der Nähe weg.', 'weapon-pistol-2b']], price: 14 },
      { icon: 'weapon-bat-2', name: 'Baseballschläger', kind: 'Schweres', level: 2, of: 4, learnt: 1, say: 'Stufe III freigespielt', next: ['Home Run', 'Jeder fünfte Schlag trifft 2,5-fach, und der Erste fliegt aus dem Feld.'], price: 15, to: 'III' },
      { icon: 'ability-dash', name: 'Sprint', kind: 'Hilfsfähigkeit · 3,9 s', level: 1, of: 5, price: 17, to: 'II' },
      { icon: 'ability-grenade', name: 'Granate', kind: 'Spezialfähigkeit · 10,5 s', level: 1, of: 5, price: 18, to: 'II' },
    ],
    stash: [['passive-haggler'], ['item-plaster'], ['item-clover', 2], ['item-coffee'], ['item-battery']],
    acts: [['A', 'Kaufen'], ['LT', 'Sperren'], ['RT', 'Details']],
  },
  {
    name: 'Spieler 2', coins: 64, hp: [68, 75, 75], heal: 13,
    weapon: { icon: 'weapon-katana', name: 'Katana I', meta: 'ersetzt Machete I', price: 90, rarity: 3, does: [plus('Viel mehr Schaden'), plus('Mehr Reichweite')], state: 'poor', missing: 26 },
    items: [
      { icon: 'item-clover', name: 'Kleeblatt', meta: 'neu für dich', price: 35, rarity: 1, does: [plus('+14 Glück')] },
      { icon: 'item-boots', name: 'Laufschuhe', meta: 'hast du 2×', price: 26, rarity: 0, does: [plus('+5 % Tempo')], state: 'sold' },
      { icon: 'item-brain', name: 'Gehirn im Glas', meta: 'neu für dich', price: 58, rarity: 2, does: [plus('+60 % Aufladetempo'), plus('+20 Glück'), plus('+12 % Angriffstempo')], state: 'on' },
      { icon: 'item-cactus', name: 'Kaktus', meta: 'hast du 1×', price: 40, rarity: 1, does: [plus('+60 % Stacheln')] },
    ],
    gear: [
      { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge', level: 1, of: 4, learnt: .34, say: '34 % bis Stufe II, etwa 2 Wellen', next: ['Stufe II: Pfadschneider', 'Jeder Hieb, der im Vorwärtsgehen trifft, macht dich 5 % schneller.'] },
      { icon: 'weapon-shuriken', name: 'Shuriken', kind: 'Wurfwaffe', level: 1, of: 4, learnt: .81, say: '81 % bis Stufe II, etwa eine Welle', next: ['Stufe II: Zurück zum Absender', 'Ein Stern, der zwei getroffen hat, fliegt zurück in deine Hand.'] },
      { icon: 'ability-vanish', name: 'Verschwinden', kind: 'Hilfsfähigkeit · 13,5 s', level: 1, of: 5, price: 36, to: 'II' },
      { icon: 'ability-clone', name: 'Schattendoppel', kind: 'Spezialfähigkeit · 18 s', level: 1, of: 5, price: 36, to: 'II' },
    ],
    stash: [['passive-ambusher'], ['item-plaster'], ['item-boots', 2], ['item-cactus']],
    acts: [['A', 'Kaufen'], ['LT', 'Sperren'], ['RT', 'Details']],
  },
];
const FORMS = [
  {
    name: 'Letzter Gruß', purpose: 'one', shot: '/assets/shot.png', line: 'Die letzte Kugel trifft viel härter.', long: 'Die letzte Kugel jedes Magazins trifft um ein Mehrfaches härter als die anderen.',
    values: [['Wie oft', '', 'letzte Kugel'], ['Schaden dabei', '11', '75'], ['Schaden sonst', '11', '15'], ['Schaden/s, ein Ziel', '35', '63'], ['Schaden/s, Menge', '32', '47'], ['Reichweite', '350', '400']],
  },
  {
    name: 'Platz da!', purpose: 'safe', shot: '/assets/push.png', line: 'Nachladen stößt alle in der Nähe weg.', long: 'Immer wenn du nachlädst, werden alle in deiner Nähe weggestoßen und stolpern.',
    values: [['Wie oft', '', 'jedes Nachladen'], ['Zusatzschaden', '', '10'], ['Radius', '', '95'], ['Betäubt für', '', '0,45 s'], ['Gegen Bosse', '', 'nur 0,14 s'], ['Schaden', '11', '13'], ['Schaden/s, ein Ziel', '35', '40'], ['Reichweite', '350', '400']],
  },
];
/** hp, full, coins, then weapon, weapon, ability, ability: icon, note, share of the wait that is left */
const FIGHT = [
  { hp: [62, 100], face: 'character-survivor', coins: 118, slots: [['weapon-pistol', '7', 0], ['weapon-bat-2', '', 0], ['ability-dash', '', 0], ['ability-grenade', '6', .6]] },
  { hp: [14, 75], face: 'character-ninja', coins: 64, slots: [['weapon-machete', '', 0], ['weapon-shuriken', '8', 0], ['ability-vanish', '11', .82], ['ability-clone', '', 0]] },
  { hp: [85, 85], face: 'character-acrobat', coins: 203, slots: [['weapon-pistol', '0', .55], ['weapon-machete', '', 0], ['ability-roll', '', 0], ['ability-grenade', '', 0]] },
  { hp: [48, 75], face: 'character-hunter', coins: 37, slots: [['weapon-bow', '', 0], ['weapon-machete', '', 0], ['ability-hop', '2', .3], ['ability-sic', '', 0]] },
];

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const effect = ({ text, good }) => `<i class="${good ? 'pos' : 'neg'}">${sign(good ? 'up' : 'down')}${text}</i>`;
export const pips = (n, of) => `<span class="pips">${Array.from({ length: of }, (_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</span>`;
/** Ten pieces: what is there, and what could be there */
export const meter = (now, then, full, look = '') => `<span class="meter ${look}">${Array.from({ length: 10 }, (_, i) => { const at = (i + .5) / 10; return `<u class="${at < now / full ? 'on' : at < then / full ? 'then' : ''}"></u>`; }).join('')}</span>`;
export const learn = (share) => `<span class="learn${share >= 1 ? ' full' : ''}"><u style="width:${share * 100}%"></u></span>`;

/** What can be bought. The price is a piece of its own at the end: only what has one can be bought. */
export function offer(o) {
  const state = o.state ?? '', stub = state === 'sold' ? `<span class="done">${sign('check')}Gekauft</span>` : `${coins(o.price)}${state === 'poor' ? `<small>${o.missing} fehlen</small>` : ''}${state === 'locked' ? `<small class="lock">${sign('locked')}Gesperrt</small>` : ''}`;
  return `<div class="offer r${o.rarity} ${state}"><em class="pic">${icon(o.icon)}<span class="rare">${'<u></u>'.repeat(o.rarity + 1)}</span></em><div class="what"><b class="name">${o.name}</b><small class="meta">${o.meta}</small>`
    + `<p class="does">${o.does.map(effect).join('')}${o.form ? `<i class="form">${o.form[0]} ${purpose(o.form[1])}</i>` : ''}</p></div>`
    + `<div class="stub">${stub}</div></div>`;
}
const buy = (label, price, picture = '', look = '') => `<button class="btn buy ${look}">${picture}<span>${label}</span>${coins(price)}</button>`;
function tile(g) {
  const weapon = g.learnt !== undefined, up = !weapon && g.price;
  return `<div class="tile ${weapon ? 'weapon' : 'ability'}"><em class="pic">${icon(g.icon)}</em><div class="what"><b class="name">${g.name} ${ROMAN[g.level]}</b><small class="meta">${g.kind}</small>${pips(g.level, g.of)}</div>${up ? buy(sign('up'), g.price, '', 'small') : ''}`
    + `${weapon ? `<div class="grow">${learn(g.learnt)}<small class="say">${g.say}</small></div>` : ''}`
    + `${g.next ? `<p class="next"><b>${g.next[0]}</b> ${g.next[1]}</p>` : ''}${g.forms ? g.forms.map(([name, p, line]) => `<p class="next"><b>${name}</b> ${purpose(p)} ${line}</p>`).join('') : ''}`
    + `${weapon && g.price ? `<div class="ups">${g.forms ? g.forms.map(([name]) => buy(name, g.price)).join('') : buy(`Auf ${g.to} verbessern`, g.price, sign('up'))}</div>` : ''}</div>`;
}
const gear = (p) => `<div class="gear"><h4>Deine Ausrüstung</h4>${p.gear.map(tile).join('')}<div class="stash">${p.stash.map(([id, n]) => `<span>${icon(id)}${n ? `<small>×${n}</small>` : ''}</span>`).join('')}</div></div>`;
const who = (p) => `<header class="who"><b>${p.name}</b>${coins(p.coins)}</header>`;
const heal = ({ hp: [now, then, full], heal }) => `<div class="heal"><b>Heilen</b><span class="from">${now}${sign('right')}${then}</span>${meter(now, then, full)}${coins(heal)}</div>`;
export const tabs = (on = 0) => `<nav class="tabs">${key('LB')}${['Angebote', 'Meine Werte', 'Letzte Runde'].map((x, i) => `<button class="${i === on ? 'on' : ''}">${x}</button>`).join('')}${key('RB')}</nav>`;
const acts = (all) => `<div class="acts">${all.map(([k, label]) => `<span>${key(k)}${label}</span>`).join('')}</div>`;
export const btn = (label, { cap = '', look = '', price = 0, small = '' } = {}) => `<button class="btn ${look}">${cap && key(cap)}<span>${label}</span>${price ? coins(price) : ''}${small && `<small>${small}</small>`}</button>`;

const top = (skin) => `<header class="top">${skin.wave(7, 8)}<p class="menu"><span>${key('LB')}${key('RB')}Seite</span><span>${key('Start')}Menü</span></p></header>`;
const column = (p, i, left) => `<section class="col p${i}" style="--c:${COLORS[i]}">${who(p)}<div class="left">${left}</div>${gear(p)}</section>`;
function shop(skin) {
  const left = (p) => `${heal(p)}${tabs()}<div class="offers"><h4>Neue Waffe</h4>${offer(p.weapon)}<h4>Items</h4>${p.items.map(offer).join('')}</div>${acts(p.acts)}<div class="foot">${btn('Neu würfeln', { cap: 'X', price: 6 })}${btn('Bereit', { cap: 'Y', look: 'go', small: 'halten' })}</div>`;
  return `<main class="shop">${top(skin)}<div class="cols">${PLAYERS.map((p, i) => column(p, i, left(p))).join('')}</div></main>`;
}

export function card(f, look = '', exact = false) {
  const value = ([label, before, after]) => `<div><dt>${label}</dt><dd>${before ? `<s>${before}</s>${sign('right')}` : ''}<b>${after}</b></dd></div>`;
  return `<div class="card ${look} ${exact ? 'exact' : ''}"><h3 class="name">${f.name}</h3>${purpose(f.purpose)}${exact ? `<p class="long">${f.long}</p><dl>${f.values.map(value).join('')}</dl>` : `<span class="shot"><img src="${f.shot}" alt=""></span><p class="line">${f.line}</p>`}</div>`;
}
function choice(skin) {
  const p = PLAYERS[0];
  return `<main class="shop choice">${top(skin)}<div class="cols"><section class="col p0" style="--c:${COLORS[0]}">${who(p)}<div class="left"><div class="ask"><h2>Pistole: Welche Stufe II?</h2><p>Deine Wahl gilt für diesen Lauf.</p></div>
    <div class="cards">${card(FORMS[0])}${card(FORMS[1], 'on')}</div><div class="foot">${btn('Zurück', { cap: 'B' })}${btn('Genaue Werte', { cap: 'RT' })}${btn('Verbessern', { cap: 'A', look: 'go', price: 14 })}</div></div>
    <aside class="turned"><p class="hint">${key('RT')}dreht die Karten um</p>${card(FORMS[1], 'on', true)}</aside></section></div></main>`;
}
const phone = () => `<main class="choice phone" style="--c:${COLORS[0]}"><header class="who"><button class="btn icon-only" aria-label="Zurück">${sign('left')}</button><h2>Pistole: Welche Stufe II?</h2>${coins(118)}</header>
  <div class="cards">${card(FORMS[0])}${card(FORMS[1], 'on')}</div><div class="foot"><p>Deine Wahl gilt für diesen Lauf.</p>${btn('Genaue Werte')}${btn('Verbessern', { look: 'go', price: 14 })}</div></main>`;

const KEYS = ['RT', 'LT', 'LB', 'RB'];
const slot = ([id, note, wait], i, active) => `<div class="slot ${i < 2 ? 'arm' : 'able'} ${active ? 'on' : ''} ${wait ? 'waits' : ''}"><em>${icon(id)}${wait ? `<u style="height:${wait * 100}%"></u>` : ''}</em>${note ? `<b class="${i < 2 ? 'ammo' : 'wait'}">${note}</b>` : ''}${key(KEYS[i])}</div>`;
export const unit = (skin, p, i) => `<section class="unit ${p.hp[0] / p.hp[1] < .3 ? 'low' : ''}" style="--c:${COLORS[i]}">${skin.health(p, i)}<div class="top"><b class="id">S${i + 1}</b><span class="hp">${sign('heart')}<b>${p.hp[0]}</b></span>${coins(p.coins)}</div><div class="slots">${p.slots.map((s, n) => slot(s, n, n === 0)).join('')}</div></section>`;
const fight = (skin) => `<main class="fight"><img class="field" src="/assets/field.png" alt="" data-free><div class="now">${skin.now(10, 20, 23)}</div>${skin.boss('Der Kasten', .64)}<div class="units">${FIGHT.map((p, i) => unit(skin, p, i)).join('')}</div></main>`;

function parts(skin) {
  const [a, b, c, d] = PLAYERS[0].items, box = (name, html, look = '') => `<section class="box ${look}"><h4>${name}</h4>${html}</section>`;
  const states = (label, more) => ['', 'on', 'down', 'off'].map((s) => btn(label, { ...more, look: `${more.look ?? ''} ${s}` })).join('');
  const levels = [[100, 100], [62, 100], [35, 100], [12, 100]].map((hp, i) => `<div class="unit ${hp[0] < 30 ? 'low' : ''}" style="--c:${COLORS[i]}">${skin.health({ ...FIGHT[i], hp }, i)}</div>`).join('');
  return `<main class="parts" style="--c:${COLORS[0]}">
    ${box('Knopf: normal, ausgewählt, gedrückt, aus', `<div class="grid4">${states('Zurück', { cap: 'B' })}${states('Bereit', { cap: 'Y', look: 'go' })}${states('Kaufen', { look: 'buy', price: 14 })}</div>`, 'buttons')}
    ${box('Tasten', `<div class="flow">${['A', 'B', 'X', 'Y', 'LT', 'RB', 'Start', 'Leertaste'].map(key).join('')}</div>`, 'keys')}
    ${box('Schilder', `<div class="flow">${purpose('one')}${purpose('safe')}${effect(plus('+4 Rüstung'))}${effect(minus('−8 Max. Leben'))}${coins(118)}</div>`, 'tags')}
    ${box('Karte: normal, ausgewählt, zu teuer, gesperrt, gekauft', `<div class="offers">${[d, a, b, c, PLAYERS[1].items[1]].map(offer).join('')}</div>`, 'rows')}
    ${box('Reiter', tabs(1), 'nav')}
    ${box('Leben: voll, verletzt, schwer verletzt, fast tot', `<div class="levels">${levels}</div>`, 'life')}
    ${box('Balken', `<div class="bars">${meter(62, 97, 100)}${learn(.34)}${learn(1)}<div class="flow">${pips(2, 4)}<small>Stufe II</small></div></div>`, 'bar')}
    ${box('Anzeige im Kampf', `<div class="one-unit">${unit(skin, FIGHT[0], 0)}</div>`, 'hud')}
    ${box('Hinweis', `<div class="notice">${icon('thing-supply')}<p><b>Kiste im Anflug</b>Sie landet neben dem Bus.</p></div>`, 'say-it')}
    ${box('Eine Frage', `<div class="dialog"><h2>Wirklich beenden?</h2><p>Dein Lauf ist gespeichert.</p><div class="foot">${btn('Weiterspielen', { cap: 'B', look: 'on' })}${btn('Beenden', { cap: 'A', look: 'bad' })}</div></div>`, 'question')}
    ${box('Schrift und Farben', `<div class="type"><p class="t0">Welle 10</p><p class="t1">Der Kasten kommt!</p><p class="t2">Letzter Gruß 0123456789</p><p class="t3">Übergroße Schläger, süße Äxte</p><p class="t4">Die letzte Kugel jedes Magazins trifft um ein Mehrfaches härter als die anderen.</p><p class="t5">Klein, auf dem Telefon: Nachladen stößt alle in der Nähe weg.</p></div><div class="swatches">${skin.colours.map(([name, use]) => `<span><u style="background:var(--${name})"></u>${use}</span>`).join('')}</div>`, 'words')}
  </main>`;
}
export const pages = { shop, choice, fight, parts, phone };
