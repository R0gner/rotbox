// What the second round (d to g) shows: the shop of four players after wave 7, played in the game on 2026-12-28.
// Texts and numbers come from src/i18n/de.ts and the details pages, some sentences are shorter here. Made up: how far a weapon has learnt, and who carries which items.
// `up` and `down` say whether something gets better or worse.
const up = (words, sign, by, stat) => ({ dir: 'up', words, sign, by, stat }), down = (words, sign, by, stat) => ({ dir: 'down', words, sign, by, stat });
/** Name, before, after, difference, better or worse, a sentence that explains it */
const row = (name, was, will, by = '', dir = '', note = '') => ({ name, was, will, by, dir, note });

const SHOTGUN = (was) => ({
  icon: 'weapon-shotgun-2', name: 'Schrotflinte II', meta: 'Paukenschlag · Fernkampf · Schusswaffe · Episch', say: 'Räumt vor dir auf. Nah am stärksten.', price: 95, from: ['jetzt', was === 1 ? 'Pistole I' : 'Pistole II'], to: ['neu', 'Schrotflinte II'],
  rows: [
    ...(was === 1 ? [row('Schaden/s, ein Ziel', '35', '59', '+69 %', 'up'), row('Schaden/s, Menge', '32', '91', '+190 %', 'up'), row('Reichweite', '350', '320', '−9 %', 'down')] : [row('Schaden/s, ein Ziel', '40', '59', '+46 %', 'up'), row('Schaden/s, Menge', '38', '91', '+141 %', 'up'), row('Reichweite', '400', '320', '−20 %', 'down')]),
    row('Tempo beim Angreifen', '95 %', '85 %', '−11 %', 'down'), row('Schaden', was === 1 ? '11' : '13', '12 × 8', was === 1 ? '×8,7' : '×7,5'), row('Angriffe/s', '4', '1,4', '−65 %'), row('Stoßkraft', '70', '190', '+171 %'),
    row('Munition', '12 Schuss', '6 Patronen'), row('Nachladen', '1,3 s', 'je 0,43 s'), row('Streuung', '±2°', '±17°'),
  ],
  gain: ['Paukenschlag', 'one', 'Frisch geladen trifft die erste viel härter.'],
  more: [['Neu auf Stufe II', [['Paukenschlag', 'one', 'Lade sie von leer bis voll: Die erste Patrone trifft dann doppelt so hart. Schaden dabei 24.']]], ['Stufe III bringt', [['Bananenschale', 'safe', 'Wer getroffen wird, fällt um. Betäubt für 0,5 s, Bosse nur 0,15 s.'], ['Fernweh', 'reach', 'Der Schrot fliegt um zwei Drittel weiter.']]]],
});

export const PLAYERS = [
  {
    name: 'Spieler 1', role: 'Allrounder', face: 'character-survivor', coins: 118, hp: [62, 97, 100], heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-shotgun-2', name: 'Schrotflinte II', meta: 'ersetzt Pistole I', price: 95, rarity: 2, does: [up('Viel mehr Schaden', 'swords', '+69 %', 'Schaden/s'), down('Langsamer beim Angreifen', 'speed', '−11 %', 'Angriff')] },
      { icon: 'item-vest', name: 'Schutzweste', meta: 'neu für dich', price: 30, rarity: 1, state: 'on', does: [up('Treffer tun weniger weh', 'shield', '+4', 'Rüstung'), up('Mehr Leben', 'heart', '+10', 'Leben')] },
      { icon: 'item-energy', name: 'Energydrink', meta: 'neu für dich', price: 135, rarity: 2, state: 'poor', does: [up('Schneller angreifen', 'speed', '+18 %', 'Angriff'), up('Schneller laufen', 'move', '+6 %', 'Tempo'), down('Weniger Leben', 'heart', '−8', 'Leben')] },
      { icon: 'item-watch', name: 'Taschenuhr', meta: 'neu für dich', price: 48, rarity: 1, state: 'locked', does: [up('Fähigkeiten öfter bereit', 'bolt', '+18 %', 'Aufladen')] },
      { icon: 'item-coffee', name: 'Kalter Kaffee', meta: 'hast du 1×', price: 24, rarity: 0, does: [up('Schneller angreifen', 'speed', '+9 %', 'Angriff'), down('Kostet langsam Leben', 'heal', '−0,1/s', 'Heilung')] },
    ],
    pick: {
      icon: 'item-vest', name: 'Schutzweste', meta: 'Selten · neu für dich', say: 'Weniger Schaden bei jedem Treffer und mehr Leben.', price: 30, from: ['vorher'], to: ['nachher'],
      rows: [row('Rüstung', '0', '4', '+4', 'up', 'Treffer schaden dir 21 % weniger.'), row('Max. Leben', '100', '110', '+10', 'up', 'Ein Schlurfer muss dich 25-mal beißen, bis du fällst.')],
      total: [['Zähigkeit', '+39 %', 'up'], ['Pistole', '±0'], ['Baseballschläger', '±0'], ['Tempo', '±0']],
    },
    gear: [
      { icon: 'weapon-pistol', name: 'Pistole', kind: 'Schusswaffe', level: 1, state: 'ready', price: 14, next: 'Letzter Gruß oder Platz da!' },
      { icon: 'weapon-bat-2', name: 'Baseballschläger', kind: 'Schweres', level: 2, state: 'ready', price: 15, next: 'Home Run: jeder fünfte Schlag 2,5-fach' },
      { icon: 'ability-dash', name: 'Sprint', kind: 'alle 3,9 s', level: 1, state: 'ready', price: 17, next: 'Hilfsfähigkeit, alle 3,9 s' },
      { icon: 'ability-grenade', name: 'Granate', kind: 'alle 10,5 s', level: 1, state: 'ready', price: 18, next: 'Spezialfähigkeit, alle 10,5 s' },
    ],
    stash: [['passive-haggler'], ['item-plaster'], ['item-clover', 2], ['item-coffee'], ['item-battery'], ['item-boots']],
    stats: { hp: '100', armor: '0', range: '100 %', melee: '100 %', luck: '0', speed: '100 %' }, act: 'Kaufen',
  },
  {
    name: 'Spieler 2', role: 'Ninja', face: 'character-ninja', coins: 64, hp: [68, 75, 75], heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-katana', name: 'Katana I', meta: 'ersetzt Machete II', price: 90, rarity: 3, state: 'poor', does: [up('Viel mehr Schaden', 'swords', '+61 %', 'Schaden/s'), up('Mehr Reichweite', 'reach', '+43 %', 'Reichweite')] },
      { icon: 'item-clover', name: 'Kleeblatt', meta: 'neu für dich', price: 35, rarity: 1, does: [up('Bessere Angebote', 'sparkle', '+14', 'Glück')] },
      { icon: 'item-boots', name: 'Laufschuhe', meta: 'hast du 2×', price: 26, rarity: 0, state: 'sold', does: [up('Schneller laufen', 'move', '+5 %', 'Tempo')] },
      { icon: 'item-brain', name: 'Gehirn im Glas', meta: 'neu für dich', price: 58, rarity: 2, does: [up('Fähigkeiten, Angriffe und Angebote besser', 'bolt', '+60 %', 'Aufladen'), up('', 'sparkle', '+20', 'Glück'), up('', 'speed', '+12 %', 'Angriff')] },
      { icon: 'item-cactus', name: 'Kaktus', meta: 'hast du 1×', price: 40, rarity: 1, does: [up('Wer dich verletzt, tut sich weh', 'spikes', '+60 %', 'Stacheln')] },
    ],
    pick: {
      icon: 'weapon-machete-2', name: 'Machete', step: ['II', 'III'], meta: 'Pfadschneider · Nahkampf · Klinge', say: 'Schnelle, kurze Hiebe.', price: 27, from: ['jetzt', 'Stufe II'], to: ['neu', 'Stufe III'],
      rows: [row('Schaden', '31', '40', '+26 %', 'up'), row('Schaden/s, ein Ziel', '146', '184', '+26 %', 'up'), row('Schaden/s, Menge', '836', '840', '+1 %', 'up')],
      gain: ['Armab', '', 'Wer unter die Hälfte seiner Lebenspunkte fällt, verliert einen Arm. Seine Bisse tun dann nur noch halb so weh.'],
      keep: ['Pfadschneider', 'Jeder Hieb, der im Vorwärtsgehen trifft, macht dich 5 % schneller, bis zu 20 %.'],
    },
    gear: [
      { icon: 'weapon-machete-2', name: 'Machete', kind: 'Klinge', level: 2, state: 'ready', on: true, price: 27, next: 'Armab: Bisse nur noch halb so stark' },
      { icon: 'weapon-shuriken', name: 'Shuriken', kind: 'Wurfwaffe', level: 1, state: 'learn', learnt: 81, next: '81 % bis Stufe II, etwa eine Welle' },
      { icon: 'ability-vanish', name: 'Verschwinden', kind: 'alle 13,5 s', level: 1, state: 'ready', price: 36, next: 'Hilfsfähigkeit, alle 13,5 s' },
      { icon: 'ability-clone', name: 'Schattendoppel', kind: 'alle 18 s', level: 1, state: 'ready', price: 36, next: 'Spezialfähigkeit, alle 18 s' },
    ],
    stash: [['passive-ambusher'], ['item-plaster'], ['item-boots', 2], ['item-cactus']],
    stats: { hp: '75', armor: '0', range: '85 %', melee: '120 %', luck: '0', speed: '108 %' }, act: 'Verbessern',
  },
  {
    name: 'Spieler 3', role: 'Akrobat', face: 'character-acrobat', coins: 203, hp: [85, 85, 85], heal: 0,
    offers: [
      { weapon: true, icon: 'weapon-shotgun-2', name: 'Schrotflinte II', meta: 'ersetzt Pistole II', price: 95, rarity: 2, state: 'on', does: [up('Viel mehr Schaden', 'swords', '+46 %', 'Schaden/s'), down('Weniger Reichweite', 'reach', '−20 %', 'Reichweite')] },
      { weapon: true, icon: 'weapon-katana', name: 'Katana I', meta: 'ersetzt Machete I', price: 84, rarity: 3, does: [up('Viel mehr Schaden', 'swords', '+122 %', 'Schaden/s'), up('Mehr Reichweite', 'reach', '+43 %', 'Reichweite')] },
      { icon: 'item-exo', name: 'Exoskelett', meta: 'neu für dich', price: 88, rarity: 2, does: [up('Treffer tun weniger weh', 'shield', '+8', 'Rüstung'), up('Schneller laufen', 'move', '+10 %', 'Tempo'), up('Mehr Schaden', 'swords', '+15 %', 'Schaden')] },
      { icon: 'item-feather', name: 'Glücksfeder', meta: 'hast du 1×', price: 32, rarity: 1, does: [up('Manche Treffer gehen daneben', 'dice', '+6 %', 'Ausweichen')] },
      { icon: 'item-berserk', name: 'Berserkermaske', meta: 'neu für dich', price: 74, rarity: 2, does: [up('Nahkampf viel stärker', 'blade', '+45 %', 'Nahkampf'), up('Angriffe heilen', 'heal', '+2 %', 'Lebensraub'), down('Fernkampf schwächer', 'bullet', '−20 %', 'Fernkampf')] },
      { icon: 'item-plaster', name: 'Pflasterbox', meta: 'neu für dich', price: 22, rarity: 0, does: [up('Heilt dich langsam', 'heal', '+0,4/s', 'Heilung')] },
    ],
    pick: SHOTGUN(2), swap: ['Pistole II mit Platz da! und 100 % bis Stufe III', 'weapon-pistol-2b'],
    gear: [
      { icon: 'weapon-pistol-2b', name: 'Pistole', kind: 'Schusswaffe', level: 2, state: 'leaves', price: 19, next: 'Zwillingsbiss oder Pfauenrad' },
      { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge', level: 1, state: 'learn', learnt: 34, next: '34 % bis Stufe II, etwa 2 Wellen' },
      { icon: 'ability-roll', name: 'Hechtrolle', kind: 'alle 3 s', level: 1, state: 'ready', price: 17, next: 'Hilfsfähigkeit, alle 3 s' },
      { icon: 'ability-grenade', name: 'Granate', kind: 'alle 10,5 s', level: 1, state: 'ready', price: 18, next: 'Spezialfähigkeit, alle 10,5 s' },
    ],
    stash: [['passive-nimble'], ['item-feather'], ['item-vest'], ['item-energy'], ['item-coffee', 2]],
    stats: { hp: '85', armor: '0', range: '100 %', melee: '100 %', luck: '0', speed: '114 %' }, act: 'Tauschen',
  },
  {
    name: 'Spieler 4', role: 'Jäger', face: 'character-hunter', coins: 37, hp: [48, 75, 75], heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-crossbow', name: 'Armbrust I', meta: 'ersetzt Bogen I', price: 110, rarity: 3, state: 'poor', does: [up('Mehr Schaden', 'swords', '+27 %', 'Schaden/s'), up('Mehr Reichweite', 'reach', '+25 %', 'Reichweite'), up('Schneller beim Angreifen', 'speed', '+11 %', 'Angriff')] },
      { icon: 'item-apbullets', name: 'Stahlkern', meta: 'neu für dich', price: 62, rarity: 2, state: 'poor on', does: [up('Schüsse gehen durch einen mehr', 'reach', '+1', 'Durchschlag'), up('Fernkampf stärker', 'bullet', '+10 %', 'Fernkampf')] },
      { icon: 'item-magnet', name: 'Magnet', meta: 'neu für dich', price: 28, rarity: 0, does: [up('Zieht Münzen an', 'reach', '+45 %', 'Sammelradius')] },
      { icon: 'item-steak', name: 'Altes Steak', meta: 'neu für dich', price: 34, rarity: 1, does: [up('Mehr Leben', 'heart', '+12', 'Leben')] },
      { icon: 'item-crown', name: 'Knochenkrone', meta: 'neu für dich', price: 96, rarity: 3, state: 'poor', does: [up('Viel stärkere, schnellere Angriffe', 'swords', '+40 %', 'Schaden'), up('', 'speed', '+25 %', 'Angriff'), down('Stärkere Zombies', 'zombie', '+10 %', 'Zombies')] },
    ],
    pick: {
      icon: 'item-apbullets', name: 'Stahlkern', meta: 'Episch · neu für dich', say: 'Schüsse treffen härter und gehen durch einen Zombie mehr.', price: 62, poor: true, from: ['vorher'], to: ['nachher'],
      rows: [row('Durchschlag', '0', '1', '+1', 'up', 'Bei Flammen und allem, was explodiert, bringt das nichts.'), row('Fernkampf', '100 %', '110 %', '+10 %', 'up', 'Fernkampfwaffen und dein Geschütz machen 10 % mehr Schaden.')],
      total: [['Bogen', '+17 %', 'up'], ['Machete', '±0'], ['Zähigkeit', '±0'], ['Tempo', '±0']],
    },
    gear: [
      { icon: 'weapon-bow', name: 'Bogen', kind: 'Bogen', level: 1, state: 'ready', price: 18, next: 'Falkenauge oder Windläufer' },
      { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge', level: 1, state: 'learn', learnt: 58, next: '58 % bis Stufe II, etwa eine Welle' },
      { icon: 'ability-hop', name: 'Absprung', kind: 'alle 7,5 s', level: 1, state: 'ready', price: 25, next: 'Hilfsfähigkeit, alle 7,5 s' },
      { icon: 'ability-sic', name: 'Fass!', kind: 'alle 10,5 s', level: 1, state: 'ready', price: 26, next: 'Spezialfähigkeit, alle 10,5 s' },
    ],
    stash: [['passive-companion'], ['item-clover'], ['item-dice'], ['item-watch']],
    stats: { hp: '75', armor: '0', range: '100 %', melee: '100 %', luck: '0', speed: '104 %' }, act: 'Zu wenig Münzen',
  },
];
/** The same first player alone, with the weapon selected */
const [first] = PLAYERS;
export const ALONE = { ...first, pick: SHOTGUN(1), offers: first.offers.map((o, i) => ({ ...o, state: i === 0 ? 'on' : o.state === 'on' ? '' : o.state })), gear: first.gear.map((g, i) => (i ? g : { ...g, mark: 'Würde ersetzt' })) };

export const FORMS = {
  heads: ['Pistole I', 'Letzter Gruß', 'Platz da!'],
  cards: [['Letzter Gruß', 'one', '/assets/shot.png', 'Die letzte Kugel trifft viel härter.'], ['Platz da!', 'safe', '/assets/push.png', 'Nachladen stößt alle in der Nähe weg.']],
  rows: [['Wie oft', '–', 'letzte Kugel', 'jedes Nachladen'], ['Schaden/s, ein Ziel', '35', '63', '40', '+81 %', '+16 %'], ['Schaden/s, Menge', '32', '47', '38', '+50 %', '+20 %'], ['Schaden', '11', '15', '13', '+36 %', '+16 %'], ['Schaden dabei', '–', '75', '10'], ['Reichweite', '350', '400', '400', '+14 %', '+14 %'], ['Radius', '–', '–', '95'], ['Betäubt für', '–', '–', '0,45 s'], ['Gegen Bosse', '–', '–', '0,14 s']],
};
/** Health, then weapon, weapon, ability, ability: icon, number on it, share of the wait that is left, key */
export const FIGHT = [
  { hp: [62, 100], slots: [['weapon-pistol', '7/12', 0, 'RT'], ['weapon-bat-2', '', 0, 'LT'], ['ability-dash', '', 0, 'LB'], ['ability-grenade', '6 s', .6, 'RB']] },
  { hp: [14, 75], slots: [['weapon-machete-2', '', 0, 'RT'], ['weapon-shuriken', '3/8', 0, 'LT'], ['ability-vanish', '11 s', .82, 'LB'], ['ability-clone', '', 0, 'RB']] },
  { hp: [85, 85], slots: [['weapon-pistol-2b', 'lädt', .55, 'RT'], ['weapon-machete', '', 0, 'LT'], ['ability-roll', '', 0, 'LB'], ['ability-grenade', '', 0, 'RB']] },
  { hp: [48, 75], slots: [['weapon-bow', '', 0, 'RT'], ['weapon-machete', '', 0, 'LT'], ['ability-hop', '2 s', .3, 'LB'], ['ability-sic', '', 0, 'RB']] },
];
/** Always all of them in the same order, so that everybody knows where to look */
export const SHEET = [['Max. Leben', 'hp', '100'], ['Rüstung', 'armor', '0'], ['Regeneration', '', '0/s'], ['Lebensraub', '', '0 %'], ['Stacheln', '', '0 %'], ['Schaden', '', '100 %'], ['Fernkampf', 'range', '100 %'], ['Nahkampf', 'melee', '100 %'], ['Angriffstempo', '', '100 %'], ['Krit. Chance', '', '5 %'], ['Durchschlag', '', '0'], ['Aufladetempo', '', '100 %'], ['Tempo', 'speed', '100 %'], ['Glück', 'luck', '0']];
