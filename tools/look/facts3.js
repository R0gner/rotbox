// Shared content for the third round of look samples (h, j, k): data without any looks.
// Texts and numbers come from src/sim/content.ts, src/i18n/de.ts and src/colors.ts.
// Players 1 to 4 are taken over from facts.js (after wave 7); players 5 and 6 are added in the same form.
// `up` and `down` say whether something gets better or worse.
const up = (words, sign, by, stat) => ({ dir: 'up', words, sign, by, stat });
const down = (words, sign, by, stat) => ({ dir: 'down', words, sign, by, stat });
/** Name, before, after, difference, better or worse, a sentence that explains it */
const row = (name, was, will, by = '', dir = '', note = '') => ({ name, was, will, by, dir, note });

/** Player colours from USUAL in src/colors.ts */
export const COLORS = ['#4aa8ff', '#ff6b57', '#5fd66b', '#ffc845', '#ff8fd0', '#a8fff5'];

/** Main menu of today (src/main.ts, src/ui.ts, src/i18n/de.ts) */
export const MENU = {
  title: 'ROTBOX',
  titleParts: ['ROT', 'BOX'],
  best: 'Bestleistung: Welle 14',
  version: 'v0.8.0',
  entries: [
    { id: 'play', label: 'Spielen', short: '1 bis 6 Spieler an diesem Bildschirm', selected: true },
    { id: 'online', label: 'Online', short: 'Spiel erstellen oder mit Code beitreten' },
    { id: 'settings', label: 'Einstellungen', short: 'Steuerung, Grafik und Ton' },
  ],
  corners: [
    { id: 'dev', label: 'Dev', icon: 'ui-flask', short: 'Labor, Tonlabor und Katalog' },
    { id: 'language', label: 'DE', fullLabel: 'Sprache: Deutsch', icon: 'flag-de', short: 'Sprache wechseln' },
  ],
  hints: [
    ['A', 'Auswählen'],
    ['X', 'Beenden'],
  ],
};

/** Character choice with six people: five controllers and one computer player */
export const CHOICE = {
  title: 'Wer spielt mit?',
  note: 'Wer noch an diesem Bildschirm mitspielt, kann jetzt einsteigen.',
  padsNote: '5 Controller erkannt',
  actions: [
    { id: 'go', label: 'Los geht’s', primary: true },
    { id: 'mode', label: 'Modus: Zombies' },
    { id: 'friendlyFire', label: 'Eigenbeschuss: aus' },
    { id: 'back', label: 'Zurück' },
  ],
  hints: [
    ['A', 'Bestätigen'],
    ['X', 'Zurück'],
    ['R3', 'Details'],
    ['Y', 'Bereit', 'halten'],
    ['Start', 'Los geht’s'],
  ],
  players: [
    {
      name: 'Spieler 1',
      color: COLORS[0],
      device: 'Controller 1',
      bot: false,
      state: 'ready',
      char: 'survivor',
      role: 'Allrounder',
      face: 'character-survivor',
      line: 'Von allem etwas.',
      plus: ['Pistole und Schläger', 'Bekommt mehr Münzen'],
      minus: ['Keine besondere Stärke'],
      weapons: [
        { icon: 'weapon-pistol', name: 'Pistole', kind: 'Schusswaffe' },
        { icon: 'weapon-bat', name: 'Baseballschläger', kind: 'Schweres' },
      ],
      abilities: [
        { icon: 'ability-dash', name: 'Sprint', kind: 'Hilfsfähigkeit', short: 'Ein schneller Satz, bei dem dich nichts verletzt.' },
        { icon: 'ability-grenade', name: 'Granate', kind: 'Spezialfähigkeit', short: 'Eine Explosion, je länger du hältst, desto weiter.' },
      ],
      passive: { icon: 'passive-haggler', name: 'Feilscher', short: 'Du bekommst 12 % mehr Münzen.' },
      compared: [
        { label: 'Leben', value: '100', share: 0.541 },
        { label: 'Tempo', value: '100 %', share: 0.877 },
        { label: 'Schaden/s', value: '46', share: 0.404 },
      ],
    },
    {
      name: 'Spieler 2',
      color: COLORS[1],
      device: 'Controller 2',
      bot: false,
      state: 'ready',
      char: 'ninja',
      role: 'Ninja',
      face: 'character-ninja',
      line: 'Eben war ich noch da.',
      plus: ['Schnell, stark im Nahkampf', 'Schlägt nach dem Verschwinden hart zu'],
      minus: ['Wenig Leben', 'Nur Klingen und Wurfwaffen'],
      weapons: [
        { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge' },
        { icon: 'weapon-shuriken', name: 'Shuriken', kind: 'Wurfwaffe' },
      ],
      abilities: [
        { icon: 'ability-vanish', name: 'Verschwinden', kind: 'Hilfsfähigkeit', short: 'Niemand sieht dich, aber du kannst nicht angreifen.' },
        { icon: 'ability-clone', name: 'Schattendoppel', kind: 'Spezialfähigkeit', short: 'Ein Abbild lockt die Zombies, platzt und betäubt.' },
      ],
      passive: { icon: 'passive-ambusher', name: 'Hinterhalt', short: 'Kurz nach deiner Hilfsfähigkeit machst du doppelten Schaden.' },
      compared: [
        { label: 'Leben', value: '75', share: 0.405 },
        { label: 'Tempo', value: '108 %', share: 0.947 },
        { label: 'Schaden/s', value: '104', share: 0.912 },
      ],
    },
    {
      name: 'Spieler 3',
      color: COLORS[2],
      device: 'Controller 3',
      bot: false,
      state: 'choosing',
      char: 'acrobat',
      role: 'Akrobat',
      face: 'character-acrobat',
      line: 'Steht nie still.',
      plus: ['Sehr schnell', 'Weicht manchen Treffern aus'],
      minus: ['Weniger Leben', 'Stößt Zombies weniger weit weg'],
      weapons: [
        { icon: 'weapon-pistol', name: 'Pistole', kind: 'Schusswaffe' },
        { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge' },
      ],
      abilities: [
        { icon: 'ability-roll', name: 'Hechtrolle', kind: 'Hilfsfähigkeit', short: 'Eine weite, sichere Rolle, danach musst du aufstehen.' },
        { icon: 'ability-grenade', name: 'Granate', kind: 'Spezialfähigkeit', short: 'Eine Explosion, je länger du hältst, desto weiter.' },
      ],
      passive: { icon: 'passive-nimble', name: 'Flink', short: 'Du entgehst 15 % aller Treffer.' },
      compared: [
        { label: 'Leben', value: '85', share: 0.459 },
        { label: 'Tempo', value: '114 %', share: 1.0 },
        { label: 'Schaden/s', value: '87', share: 0.763 },
      ],
    },
    {
      name: 'Spieler 4',
      color: COLORS[3],
      device: 'Controller 4',
      bot: false,
      state: 'ready',
      char: 'hunter',
      role: 'Jäger',
      face: 'character-hunter',
      line: 'Nie allein.',
      plus: ['Ein Hund kämpft mit', 'Starke Schüsse von weit weg'],
      minus: ['Langsame Schüsse', 'Keine Feuerwaffen'],
      weapons: [
        { icon: 'weapon-bow', name: 'Bogen', kind: 'Bogen' },
        { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge' },
      ],
      abilities: [
        { icon: 'ability-leap', name: 'Absprung', kind: 'Hilfsfähigkeit', short: 'Springt zurück und lässt Krähenfüße da, die bremsen.' },
        { icon: 'ability-sic', name: 'Fass!', kind: 'Spezialfähigkeit', short: 'Der Hund packt und beißt, wen du anvisierst.' },
      ],
      passive: { icon: 'passive-companion', name: 'Begleiter', short: 'Ein Hund folgt dir und kämpft für dich.' },
      compared: [
        { label: 'Leben', value: '75', share: 0.405 },
        { label: 'Tempo', value: '104 %', share: 0.912 },
        { label: 'Schaden/s', value: '87', share: 0.763 },
      ],
    },
    {
      name: 'Spieler 5',
      color: COLORS[4],
      device: 'Controller 5',
      bot: false,
      state: 'choosing',
      char: 'tank',
      role: 'Bulldozer',
      face: 'character-tank',
      line: 'Geht mitten rein.',
      plus: ['Viel Leben und Rüstung', 'Wer beißt, tut sich weh'],
      minus: ['Langsam', 'Keine Schusswaffen'],
      weapons: [
        { icon: 'weapon-sledge', name: 'Vorschlaghammer', kind: 'Schweres' },
        { icon: 'weapon-bat', name: 'Baseballschläger', kind: 'Schweres' },
      ],
      abilities: [
        { icon: 'ability-ram', name: 'Rammen', kind: 'Hilfsfähigkeit', short: 'Stürmt los, verletzt und betäubt alle im Weg.' },
        { icon: 'ability-shockwave', name: 'Schockwelle', kind: 'Spezialfähigkeit', short: 'Stößt alle um dich weg und betäubt sie kurz.' },
      ],
      passive: { icon: 'passive-spikes', name: 'Stacheln', short: 'Wer dich verletzt, tut sich selbst weh.' },
      compared: [
        { label: 'Leben', value: '185', share: 1.0 },
        { label: 'Tempo', value: '86 %', share: 0.754 },
        { label: 'Schaden/s', value: '114', share: 1.0 },
      ],
    },
    {
      name: 'Spieler 6',
      color: COLORS[5],
      device: 'Bot',
      bot: true,
      skill: 'normal',
      skills: ['leicht', 'normal', 'schwer'],
      state: 'ready',
      char: 'pyro',
      role: 'Pyromane',
      face: 'character-pyro',
      line: 'Alles brennt.',
      plus: ['Feuer springt von Zombie zu Zombie', 'Feuer macht nichts aus'],
      minus: ['Nur Feuer- und Wurfwaffen', 'Kurze Reichweite'],
      weapons: [
        { icon: 'weapon-sprayer', name: 'Feuerspritze', kind: 'Feuer' },
        { icon: 'weapon-torch', name: 'Fackel', kind: 'Feuer' },
      ],
      abilities: [
        { icon: 'ability-firedash', name: 'Feuersprint', kind: 'Hilfsfähigkeit', short: 'Ein sicherer Sprint, der Feuer hinterlässt.' },
        { icon: 'ability-inferno', name: 'Inferno', kind: 'Spezialfähigkeit', short: 'Ein Feuerring breitet sich um dich aus.' },
      ],
      passive: { icon: 'passive-fireproof', name: 'Feuerfest', short: 'Feuer und Explosionen tun dir kaum etwas.' },
      compared: [
        { label: 'Leben', value: '75', share: 0.405 },
        { label: 'Tempo', value: '100 %', share: 0.877 },
        { label: 'Schaden/s', value: '49', share: 0.43 },
      ],
    },
  ],
};

/** Shared header and wording for the shop pages */
export const SHOP = {
  title: 'Welle 7 überstanden',
  next: 'Als Nächstes: Welle 8',
  rerollCost: 6,
  tabs: ['Angebote', 'Meine Werte', 'Letzte Runde'],
  waiting: 'Warte auf die anderen …',
  hints: [
    ['LB', 'RB', 'Seite'],
    ['R3', 'Details'],
    ['X', 'Zurück'],
    ['Start', 'Menü'],
  ],
};

const SHOTGUN = (was) => ({
  icon: 'weapon-shotgun-2',
  name: 'Schrotflinte II',
  meta: 'Paukenschlag · Fernkampf · Schusswaffe · Episch',
  say: 'Räumt vor dir auf. Nah am stärksten.',
  price: 95,
  from: ['jetzt', was === 1 ? 'Pistole I' : 'Pistole II'],
  to: ['neu', 'Schrotflinte II'],
  rows: [
    ...(was === 1
      ? [
          row('Schaden/s, ein Ziel', '35', '59', '+69 %', 'up'),
          row('Schaden/s, Menge', '32', '91', '+190 %', 'up'),
          row('Reichweite', '350', '320', '−9 %', 'down'),
        ]
      : [
          row('Schaden/s, ein Ziel', '40', '59', '+46 %', 'up'),
          row('Schaden/s, Menge', '38', '91', '+141 %', 'up'),
          row('Reichweite', '400', '320', '−20 %', 'down'),
        ]),
    row('Tempo beim Angreifen', '95 %', '85 %', '−11 %', 'down'),
    row('Schaden', was === 1 ? '11' : '13', '12 × 8', was === 1 ? '×8,7' : '×7,5'),
    row('Angriffe/s', '4', '1,4', '−65 %'),
    row('Stoßkraft', '70', '190', '+171 %'),
    row('Munition', '12 Schuss', '6 Patronen'),
    row('Nachladen', '1,3 s', 'je 0,43 s'),
    row('Streuung', '±2°', '±17°'),
  ],
  gain: ['Paukenschlag', 'one', 'Frisch geladen trifft die erste viel härter.'],
  more: [
    ['Neu auf Stufe II', [['Paukenschlag', 'one', 'Lade sie von leer bis voll: Die erste Patrone trifft dann doppelt so hart. Schaden dabei 24.']]],
    [
      'Stufe III bringt',
      [
        ['Bananenschale', 'safe', 'Wer getroffen wird, fällt um. Betäubt für 0,5 s, Bosse nur 0,15 s.'],
        ['Fernweh', 'reach', 'Der Schrot fliegt um zwei Drittel weiter.'],
      ],
    ],
  ],
});

/**
 * Six players in the shop after wave 7, each in a different situation:
 * 1: item selected (Schutzweste)
 * 2: upgrade of own gear selected (Machete II -> III)
 * 3: compares a weapon to swap (Schrotflinte II replacing Pistole II)
 * 4: too few coins for selected offer (Stahlkern)
 * 5: looks at their own values ("Meine Werte" tab)
 * 6: ready and waits for the others
 */
export const PLAYERS = [
  {
    name: 'Spieler 1',
    role: 'Allrounder',
    face: 'character-survivor',
    color: COLORS[0],
    situation: 'item',
    tab: 'offers',
    ready: false,
    coins: 118,
    hp: [62, 97, 100],
    heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-shotgun-2', name: 'Schrotflinte II', meta: 'ersetzt Pistole I', price: 95, rarity: 2, does: [up('Viel mehr Schaden', 'swords', '+69 %', 'Schaden/s'), down('Langsamer beim Angreifen', 'speed', '−11 %', 'Angriff')] },
      { icon: 'item-vest', name: 'Schutzweste', meta: 'neu für dich', price: 30, rarity: 1, state: 'on', does: [up('Treffer tun weniger weh', 'shield', '+4', 'Rüstung'), up('Mehr Leben', 'heart', '+10', 'Leben')] },
      { icon: 'item-energy', name: 'Energydrink', meta: 'neu für dich', price: 135, rarity: 2, state: 'poor', does: [up('Schneller angreifen', 'speed', '+18 %', 'Angriff'), up('Schneller laufen', 'move', '+6 %', 'Tempo'), down('Weniger Leben', 'heart', '−8', 'Leben')] },
      { icon: 'item-watch', name: 'Taschenuhr', meta: 'neu für dich', price: 48, rarity: 1, state: 'locked', does: [up('Fähigkeiten öfter bereit', 'bolt', '+18 %', 'Aufladen')] },
      { icon: 'item-coffee', name: 'Kalter Kaffee', meta: 'hast du 1×', price: 24, rarity: 0, does: [up('Schneller angreifen', 'speed', '+9 %', 'Angriff'), down('Kostet langsam Leben', 'heal', '−0,1/s', 'Heilung')] },
    ],
    pick: {
      icon: 'item-vest',
      name: 'Schutzweste',
      meta: 'Selten · neu für dich',
      say: 'Weniger Schaden bei jedem Treffer und mehr Leben.',
      price: 30,
      from: ['vorher'],
      to: ['nachher'],
      rows: [
        row('Rüstung', '0', '4', '+4', 'up', 'Treffer schaden dir 21 % weniger.'),
        row('Max. Leben', '100', '110', '+10', 'up', 'Ein Schlurfer muss dich 25-mal beißen, bis du fällst.'),
      ],
      total: [['Zähigkeit', '+39 %', 'up'], ['Pistole', '±0'], ['Baseballschläger', '±0'], ['Tempo', '±0']],
    },
    gear: [
      { icon: 'weapon-pistol', name: 'Pistole', kind: 'Schusswaffe', level: 1, state: 'ready', price: 14, next: 'Letzter Gruß oder Platz da!' },
      { icon: 'weapon-bat-2', name: 'Baseballschläger', kind: 'Schweres', level: 2, state: 'ready', price: 15, next: 'Home Run: jeder fünfte Schlag 2,5-fach' },
      { icon: 'ability-dash', name: 'Sprint', kind: 'alle 3,9 s', level: 1, state: 'ready', price: 17, next: 'Hilfsfähigkeit, alle 3,9 s' },
      { icon: 'ability-grenade', name: 'Granate', kind: 'alle 10,5 s', level: 1, state: 'ready', price: 18, next: 'Spezialfähigkeit, alle 10,5 s' },
    ],
    stash: [['passive-haggler'], ['item-plaster'], ['item-clover', 2], ['item-coffee'], ['item-battery'], ['item-boots']],
    stats: { hp: '100', armor: '0', regen: '0,3/s', lifesteal: '0 %', thorns: '0 %', damage: '100 %', range: '100 %', melee: '100 %', attackSpeed: '109 %', crit: '5 %', pierce: '0', cooldown: '100 %', speed: '105 %', luck: '28' },
    act: 'Kaufen',
  },
  {
    name: 'Spieler 2',
    role: 'Ninja',
    face: 'character-ninja',
    color: COLORS[1],
    situation: 'upgrade',
    tab: 'offers',
    ready: false,
    coins: 64,
    hp: [68, 75, 75],
    heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-katana', name: 'Katana I', meta: 'ersetzt Machete II', price: 90, rarity: 3, state: 'poor', does: [up('Viel mehr Schaden', 'swords', '+61 %', 'Schaden/s'), up('Mehr Reichweite', 'reach', '+43 %', 'Reichweite')] },
      { icon: 'item-clover', name: 'Kleeblatt', meta: 'neu für dich', price: 35, rarity: 1, does: [up('Bessere Angebote', 'sparkle', '+14', 'Glück')] },
      { icon: 'item-boots', name: 'Laufschuhe', meta: 'hast du 2×', price: 26, rarity: 0, state: 'sold', does: [up('Schneller laufen', 'move', '+5 %', 'Tempo')] },
      { icon: 'item-brain', name: 'Gehirn im Glas', meta: 'neu für dich', price: 58, rarity: 2, does: [up('Fähigkeiten, Angriffe und Angebote besser', 'bolt', '+60 %', 'Aufladen'), up('', 'sparkle', '+20', 'Glück'), up('', 'speed', '+12 %', 'Angriff')] },
      { icon: 'item-cactus', name: 'Kaktus', meta: 'hast du 1×', price: 40, rarity: 1, does: [up('Wer dich verletzt, tut sich weh', 'spikes', '+60 %', 'Stacheln')] },
    ],
    pick: {
      icon: 'weapon-machete-2',
      name: 'Machete',
      step: ['II', 'III'],
      meta: 'Pfadschneider · Nahkampf · Klinge',
      say: 'Schnelle, kurze Hiebe.',
      price: 27,
      from: ['jetzt', 'Stufe II'],
      to: ['neu', 'Stufe III'],
      rows: [
        row('Schaden', '31', '40', '+26 %', 'up'),
        row('Schaden/s, ein Ziel', '146', '184', '+26 %', 'up'),
        row('Schaden/s, Menge', '836', '840', '+1 %', 'up'),
      ],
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
    stats: { hp: '75', armor: '0', regen: '0,4/s', lifesteal: '0 %', thorns: '60 %', damage: '100 %', range: '85 %', melee: '120 %', attackSpeed: '100 %', crit: '5 %', pierce: '0', cooldown: '100 %', speed: '118 %', luck: '0' },
    act: 'Verbessern',
  },
  {
    name: 'Spieler 3',
    role: 'Akrobat',
    face: 'character-acrobat',
    color: COLORS[2],
    situation: 'swap',
    tab: 'offers',
    ready: false,
    coins: 203,
    hp: [85, 85, 85],
    heal: 0,
    offers: [
      { weapon: true, icon: 'weapon-shotgun-2', name: 'Schrotflinte II', meta: 'ersetzt Pistole II', price: 95, rarity: 2, state: 'on', does: [up('Viel mehr Schaden', 'swords', '+46 %', 'Schaden/s'), down('Weniger Reichweite', 'reach', '−20 %', 'Reichweite')] },
      { weapon: true, icon: 'weapon-katana', name: 'Katana I', meta: 'ersetzt Machete I', price: 84, rarity: 3, does: [up('Viel mehr Schaden', 'swords', '+122 %', 'Schaden/s'), up('Mehr Reichweite', 'reach', '+43 %', 'Reichweite')] },
      { icon: 'item-exo', name: 'Exoskelett', meta: 'neu für dich', price: 88, rarity: 2, does: [up('Treffer tun weniger weh', 'shield', '+8', 'Rüstung'), up('Schneller laufen', 'move', '+10 %', 'Tempo'), up('Mehr Schaden', 'swords', '+15 %', 'Schaden')] },
      { icon: 'item-feather', name: 'Glücksfeder', meta: 'hast du 1×', price: 32, rarity: 1, does: [up('Manche Treffer gehen daneben', 'dice', '+6 %', 'Ausweichen')] },
      { icon: 'item-berserk', name: 'Berserkermaske', meta: 'neu für dich', price: 74, rarity: 2, does: [up('Nahkampf viel stärker', 'blade', '+45 %', 'Nahkampf'), up('Angriffe heilen', 'heal', '+2 %', 'Lebensraub'), down('Fernkampf schwächer', 'bullet', '−20 %', 'Fernkampf')] },
      { icon: 'item-plaster', name: 'Pflasterbox', meta: 'neu für dich', price: 22, rarity: 0, does: [up('Heilt dich langsam', 'heal', '+0,4/s', 'Heilung')] },
    ],
    pick: SHOTGUN(2),
    swap: ['Pistole II mit Platz da! und 100 % bis Stufe III', 'weapon-pistol-2b'],
    gear: [
      { icon: 'weapon-pistol-2b', name: 'Pistole', kind: 'Schusswaffe', level: 2, state: 'leaves', price: 19, next: 'Zwillingsbiss oder Pfauenrad' },
      { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge', level: 1, state: 'learn', learnt: 34, next: '34 % bis Stufe II, etwa 2 Wellen' },
      { icon: 'ability-roll', name: 'Hechtrolle', kind: 'alle 3 s', level: 1, state: 'ready', price: 17, next: 'Hilfsfähigkeit, alle 3 s' },
      { icon: 'ability-grenade', name: 'Granate', kind: 'alle 10,5 s', level: 1, state: 'ready', price: 18, next: 'Spezialfähigkeit, alle 10,5 s' },
    ],
    stash: [['passive-nimble'], ['item-feather'], ['item-vest'], ['item-energy'], ['item-coffee', 2]],
    stats: { hp: '87', armor: '4', regen: '−0,2/s', lifesteal: '0 %', thorns: '0 %', damage: '100 %', range: '100 %', melee: '100 %', attackSpeed: '136 %', crit: '5 %', pierce: '0', cooldown: '100 %', speed: '120 %', luck: '0' },
    act: 'Tauschen',
  },
  {
    name: 'Spieler 4',
    role: 'Jäger',
    face: 'character-hunter',
    color: COLORS[3],
    situation: 'poor',
    tab: 'offers',
    ready: false,
    coins: 37,
    hp: [48, 75, 75],
    heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-crossbow', name: 'Armbrust I', meta: 'ersetzt Bogen I', price: 110, rarity: 3, state: 'poor', does: [up('Mehr Schaden', 'swords', '+27 %', 'Schaden/s'), up('Mehr Reichweite', 'reach', '+25 %', 'Reichweite'), up('Schneller beim Angreifen', 'speed', '+11 %', 'Angriff')] },
      { icon: 'item-apbullets', name: 'Stahlkern', meta: 'neu für dich', price: 62, rarity: 2, state: 'poor on', does: [up('Schüsse gehen durch einen mehr', 'reach', '+1', 'Durchschlag'), up('Fernkampf stärker', 'bullet', '+10 %', 'Fernkampf')] },
      { icon: 'item-magnet', name: 'Magnet', meta: 'neu für dich', price: 28, rarity: 0, does: [up('Zieht Münzen an', 'reach', '+45 %', 'Sammelradius')] },
      { icon: 'item-steak', name: 'Altes Steak', meta: 'neu für dich', price: 34, rarity: 1, does: [up('Mehr Leben', 'heart', '+12', 'Leben')] },
      { icon: 'item-crown', name: 'Knochenkrone', meta: 'neu für dich', price: 96, rarity: 3, state: 'poor', does: [up('Viel stärkere, schnellere Angriffe', 'swords', '+40 %', 'Schaden'), up('', 'speed', '+25 %', 'Angriff'), down('Stärkere Zombies', 'zombie', '+10 %', 'Zombies')] },
    ],
    pick: {
      icon: 'item-apbullets',
      name: 'Stahlkern',
      meta: 'Episch · neu für dich',
      say: 'Schüsse treffen härter und gehen durch einen Zombie mehr.',
      price: 62,
      poor: true,
      from: ['vorher'],
      to: ['nachher'],
      rows: [
        row('Durchschlag', '0', '1', '+1', 'up', 'Bei Flammen und allem, was explodiert, bringt das nichts.'),
        row('Fernkampf', '100 %', '110 %', '+10 %', 'up', 'Fernkampfwaffen und dein Geschütz machen 10 % mehr Schaden.'),
      ],
      total: [['Bogen', '+17 %', 'up'], ['Machete', '±0'], ['Zähigkeit', '±0'], ['Tempo', '±0']],
    },
    gear: [
      { icon: 'weapon-bow', name: 'Bogen', kind: 'Bogen', level: 1, state: 'ready', price: 18, next: 'Falkenauge oder Windläufer' },
      { icon: 'weapon-machete', name: 'Machete', kind: 'Klinge', level: 1, state: 'learn', learnt: 58, next: '58 % bis Stufe II, etwa eine Welle' },
      { icon: 'ability-leap', name: 'Absprung', kind: 'alle 7,5 s', level: 1, state: 'ready', price: 25, next: 'Hilfsfähigkeit, alle 7,5 s' },
      { icon: 'ability-sic', name: 'Fass!', kind: 'alle 10,5 s', level: 1, state: 'ready', price: 26, next: 'Spezialfähigkeit, alle 10,5 s' },
    ],
    stash: [['passive-companion'], ['item-clover'], ['item-dice'], ['item-watch']],
    stats: { hp: '75', armor: '0', regen: '0/s', lifesteal: '0 %', thorns: '0 %', damage: '100 %', range: '100 %', melee: '100 %', attackSpeed: '100 %', crit: '13 %', pierce: '0', cooldown: '118 %', speed: '104 %', luck: '14' },
    act: 'Zu wenig Münzen',
  },
  {
    name: 'Spieler 5',
    role: 'Bulldozer',
    face: 'character-tank',
    color: COLORS[4],
    situation: 'stats',
    tab: 'stats',
    ready: false,
    coins: 92,
    hp: [148, 197, 197],
    heal: 13,
    offers: [
      { weapon: true, icon: 'weapon-chainsaw-2', name: 'Kettensäge II', meta: 'ersetzt Baseballschläger I', price: 60, rarity: 2, does: [up('Viel mehr Schaden', 'swords', '+312 %', 'Schaden/s'), down('Weniger Stoßkraft', 'reach', '−75 %', 'Stoßkraft')] },
      { icon: 'item-heart', name: 'Zweites Herz', meta: 'neu für dich', price: 40, rarity: 2, state: 'on', does: [up('Viel mehr Leben', 'heart', '+35', 'Leben'), up('Heilt dich langsam', 'heal', '+0,4/s', 'Heilung')] },
      { icon: 'item-gloves', name: 'Boxhandschuhe', meta: 'neu für dich', price: 14, rarity: 0, does: [up('Nahkampf stärker', 'blade', '+14 %', 'Nahkampf')] },
      { icon: 'item-leech', name: 'Blutegel', meta: 'neu für dich', price: 25, rarity: 1, does: [up('Angriffe heilen', 'heal', '+2 %', 'Lebensraub')] },
      { icon: 'item-plate', name: 'Blechplatte', meta: 'hast du 2×', price: 14, rarity: 0, does: [up('Treffer tun weniger weh', 'shield', '+2', 'Rüstung'), down('Langsamer laufen', 'move', '−2 %', 'Tempo')] },
    ],
    pick: {
      icon: 'item-heart',
      name: 'Zweites Herz',
      meta: 'Episch · neu für dich',
      say: 'Viel mehr Leben, und es wächst langsam nach.',
      price: 40,
      from: ['vorher'],
      to: ['nachher'],
      rows: [
        row('Max. Leben', '197', '232', '+35', 'up', 'In der nächsten Welle muss dich ein Schlurfer 55-mal beißen, bis du fällst.'),
        row('Regeneration', '0,4/s', '0,8/s', '+0,4/s', 'up', 'Du heilst 48 Leben pro Minute.'),
      ],
      total: [['Zähigkeit', '+18 %', 'up'], ['Vorschlaghammer', '±0'], ['Baseballschläger', '±0'], ['Tempo', '±0']],
    },
    gear: [
      { icon: 'weapon-sledge-2', name: 'Vorschlaghammer', kind: 'Schweres', level: 2, state: 'learn', learnt: 64, next: '64 % bis Stufe III, etwa eine Welle' },
      { icon: 'weapon-bat', name: 'Baseballschläger', kind: 'Schweres', level: 1, state: 'ready', price: 11, next: 'Billard oder Zahnlücke' },
      { icon: 'ability-ram', name: 'Rammen', kind: 'alle 7,5 s', level: 1, state: 'ready', price: 25, next: 'Hilfsfähigkeit, alle 7,5 s' },
      { icon: 'ability-shockwave', name: 'Schockwelle', kind: 'alle 13,5 s', level: 1, state: 'ready', price: 26, next: 'Spezialfähigkeit, alle 13,5 s' },
    ],
    stash: [['passive-spikes'], ['item-plate', 2], ['item-steak'], ['item-spring'], ['item-plaster']],
    stats: { hp: '197', armor: '8', regen: '0,4/s', lifesteal: '0 %', thorns: '100 %', damage: '100 %', range: '80 %', melee: '123 %', attackSpeed: '100 %', crit: '5 %', pierce: '0', cooldown: '100 %', speed: '82 %', luck: '0' },
    /** Detailed stat breakdown for the "Meine Werte" tab (StatRow from src/statinfo.ts) */
    statsDetail: [
      { group: 'Überleben', rows: [
        { name: 'Max. Leben', base: '185', bonus: '+12', total: '197', dir: 'up', note: 'In der nächsten Welle muss dich ein Schlurfer 46-mal beißen, bis du fällst.' },
        { name: 'Rüstung', base: '4', bonus: '+4', total: '8', dir: 'up', note: 'Treffer schaden dir 35 % weniger.' },
        { name: 'Regeneration', base: '0/s', bonus: '+0,4/s', total: '0,4/s', dir: 'up', note: 'Du heilst 24 Leben pro Minute.' },
        { name: 'Stacheln', base: '100 %', bonus: '±0', total: '100 %', dir: 'up', note: 'Wer dich verletzt, bekommt 32 Schaden ab.' },
      ] },
      { group: 'Angriff', rows: [
        { name: 'Nahkampf', base: '115 %', bonus: '+8 %', total: '123 %', dir: 'up', note: 'Nahkampfwaffen, Schilde, Wurfmesser und Rammen machen 23 % mehr Schaden.' },
        { name: 'Fernkampf', base: '80 %', bonus: '±0', total: '80 %', dir: 'down', note: 'Fernkampfwaffen machen 20 % weniger Schaden.' },
        { name: 'Stoßkraft', base: '100 %', bonus: '+40 %', total: '140 %', dir: 'up', note: 'Deine Waffen stoßen Zombies 40 % stärker weg.' },
        { name: 'Krit. Chance', base: '5 %', bonus: '±0', total: '5 %', dir: '' },
      ] },
      { group: 'Fähigkeiten & Tempo', rows: [
        { name: 'Aufladetempo', base: '100 %', bonus: '±0', total: '100 %', dir: '' },
        { name: 'Tempo', base: '86 %', bonus: '−4 %', total: '82 %', dir: 'down', note: 'Du läufst 18 % langsamer.' },
        { name: 'Glück', base: '0', bonus: '±0', total: '0', dir: '' },
      ] },
    ],
    act: 'Kaufen',
  },
  {
    name: 'Spieler 6',
    role: 'Pyromane',
    face: 'character-pyro',
    color: COLORS[5],
    situation: 'ready',
    tab: 'offers',
    ready: true,
    waitingText: 'Warte auf die anderen …',
    coins: 154,
    hp: [75, 75, 75],
    heal: 0,
    offers: [
      { weapon: true, icon: 'weapon-molotov-2', name: 'Molotowcocktail II', meta: 'ersetzt Fackel I', price: 38, rarity: 1, does: [up('Mehr Reichweite', 'reach', '+430 %', 'Reichweite'), up('Brennende Lache', 'swords', '+13/s', 'Feuer')] },
      { icon: 'item-battery', name: 'Autobatterie', meta: 'neu für dich', price: 39, rarity: 2, does: [up('Kills laden Fähigkeiten auf', 'bolt', '+2 %', 'Aufladung/Kill')] },
      { icon: 'item-piggy', name: 'Sparschwein', meta: 'neu für dich', price: 22, rarity: 1, does: [up('Mehr Münzen', 'sparkle', '+12 %', 'Münzen')] },
      { icon: 'item-gunpowder', name: 'Schwarzpulver', meta: 'hast du 1×', price: 25, rarity: 1, state: 'sold', does: [up('Mehr Schaden', 'swords', '+13 %', 'Schaden')] },
      { icon: 'item-metronome', name: 'Metronom', meta: 'neu für dich', price: 32, rarity: 2, does: [up('Schneller angreifen', 'speed', '+32 %', 'Angriff'), down('Schnellere Zombies', 'zombie', '+4 %', 'Zombies')] },
    ],
    pick: {
      icon: 'item-battery',
      name: 'Autobatterie',
      meta: 'Episch · neu für dich',
      say: 'Jeder Kill lädt beide Fähigkeiten ein wenig auf.',
      price: 39,
      from: ['vorher'],
      to: ['nachher'],
      rows: [
        row('Aufladung/Kill', '0 %', '2 %', '+2 %', 'up', 'Jeder Kill verkürzt die volle Abklingzeit beider Fähigkeiten um 2 %.'),
      ],
      total: [['Feuersprint', '+14 %', 'up'], ['Inferno', '+14 %', 'up'], ['Flammenwerfer', '±0'], ['Zähigkeit', '±0']],
    },
    gear: [
      { icon: 'weapon-flamer-2', name: 'Flammenwerfer', kind: 'Feuer', level: 2, state: 'learn', learnt: 47, next: '47 % bis Stufe III, etwa eine Welle' },
      { icon: 'weapon-torch', name: 'Fackel', kind: 'Feuer', level: 1, state: 'ready', price: 16, next: 'Brotkrumen oder Brandeisen' },
      { icon: 'ability-firedash-2', name: 'Feuersprint', kind: 'alle 4,2 s', level: 2, state: 'ready', price: 35, next: 'Hilfsfähigkeit, alle 4,2 s' },
      { icon: 'ability-inferno', name: 'Inferno', kind: 'alle 15,3 s', level: 1, state: 'ready', price: 38, next: 'Spezialfähigkeit, alle 15,3 s' },
    ],
    stash: [['passive-fireproof'], ['item-gunpowder'], ['item-coffee'], ['item-watch'], ['item-clover']],
    stats: { hp: '75', armor: '0', regen: '−0,1/s', lifesteal: '0 %', thorns: '0 %', damage: '117 %', range: '100 %', melee: '100 %', attackSpeed: '109 %', crit: '5 %', pierce: '0', cooldown: '118 %', speed: '100 %', luck: '14' },
    act: 'Bereit',
  },
];

/** Two players for shop2: more room, larger, more details */
export const SHOP2 = PLAYERS.slice(0, 2);

/** The first player alone with the weapon selected, for phone */
const [first] = PLAYERS;
export const ALONE = {
  ...first,
  pick: SHOTGUN(1),
  offers: first.offers.map((o, i) => ({ ...o, state: i === 0 ? 'on' : o.state === 'on' ? '' : o.state })),
  gear: first.gear.map((g, i) => (i ? g : { ...g, mark: 'Würde ersetzt' })),
};

/** Form choice data carried over from facts.js */
export const FORMS = {
  heads: ['Pistole I', 'Letzter Gruß', 'Platz da!'],
  cards: [
    ['Letzter Gruß', 'one', '/assets/shot.png', 'Die letzte Kugel trifft viel härter.'],
    ['Platz da!', 'safe', '/assets/push.png', 'Nachladen stößt alle in der Nähe weg.'],
  ],
  rows: [
    ['Wie oft', '–', 'letzte Kugel', 'jedes Nachladen'],
    ['Schaden/s, ein Ziel', '35', '63', '40', '+81 %', '+16 %'],
    ['Schaden/s, Menge', '32', '47', '38', '+50 %', '+20 %'],
    ['Schaden', '11', '15', '13', '+36 %', '+16 %'],
    ['Schaden dabei', '–', '75', '10'],
    ['Reichweite', '350', '400', '400', '+14 %', '+14 %'],
    ['Radius', '–', '–', '95'],
    ['Betäubt für', '–', '–', '0,45 s'],
    ['Gegen Bosse', '–', '–', '0,14 s'],
  ],
};

/** Fight HUD with six people and a boss over /assets/field6.png */
export const FIGHT6 = {
  field: '/assets/field6.png',
  wave: 5,
  goal: 20,
  left: 34,
  boss: { name: 'Der Kasten', icon: 'enemy-boss', hp: [2240, 3565] },
  /** Each player: name, short, role, face, color, hp [now, full], coins, slots: [icon, label, wait 0..1, key] */
  players: [
    {
      name: 'Spieler 1', short: 'S1', role: 'Allrounder', face: 'character-survivor', color: COLORS[0],
      hp: [62, 100], coins: 118,
      slots: [
        ['weapon-pistol', '7/12', 0, 'RT'],
        ['weapon-bat-2', '', 0, 'LT'],
        ['ability-dash', '', 0, 'LB'],
        ['ability-grenade', '6 s', 0.6, 'RB'],
      ],
    },
    {
      name: 'Spieler 2', short: 'S2', role: 'Ninja', face: 'character-ninja', color: COLORS[1],
      hp: [14, 75], coins: 64,
      slots: [
        ['weapon-machete-2', '', 0, 'RT'],
        ['weapon-shuriken', '3/8', 0, 'LT'],
        ['ability-vanish', '11 s', 0.82, 'LB'],
        ['ability-clone', '', 0, 'RB'],
      ],
    },
    {
      name: 'Spieler 3', short: 'S3', role: 'Akrobat', face: 'character-acrobat', color: COLORS[2],
      hp: [85, 85], coins: 203,
      slots: [
        ['weapon-pistol-2b', 'lädt', 0.55, 'RT'],
        ['weapon-machete', '', 0, 'LT'],
        ['ability-roll', '', 0, 'LB'],
        ['ability-grenade', '', 0, 'RB'],
      ],
    },
    {
      name: 'Spieler 4', short: 'S4', role: 'Jäger', face: 'character-hunter', color: COLORS[3],
      hp: [48, 75], coins: 37,
      slots: [
        ['weapon-bow', '', 0, 'RT'],
        ['weapon-machete', '', 0, 'LT'],
        ['ability-leap', '2 s', 0.3, 'LB'],
        ['ability-sic', '', 0, 'RB'],
      ],
    },
    {
      name: 'Spieler 5', short: 'S5', role: 'Bulldozer', face: 'character-tank', color: COLORS[4],
      hp: [148, 197], coins: 92,
      slots: [
        ['weapon-sledge-2', '', 0, 'RT'],
        ['weapon-bat', '', 0, 'LT'],
        ['ability-ram', '4 s', 0.53, 'LB'],
        ['ability-shockwave', '', 0, 'RB'],
      ],
    },
    {
      name: 'Spieler 6', short: 'S6', role: 'Pyromane', face: 'character-pyro', color: COLORS[5],
      hp: [56, 75], coins: 154,
      slots: [
        ['weapon-flamer-2', '6/10 l', 0, 'RT'],
        ['weapon-torch', '', 0, 'LT'],
        ['ability-firedash-2', '', 0, 'LB'],
        ['ability-inferno', '9 s', 0.58, 'RB'],
      ],
    },
  ],
};

/** Always all of them in the same order, so that everybody knows where to look */
export const SHEET = [
  ['Max. Leben', 'hp', '100'],
  ['Rüstung', 'armor', '0'],
  ['Regeneration', 'regen', '0/s'],
  ['Lebensraub', 'lifesteal', '0 %'],
  ['Stacheln', 'thorns', '0 %'],
  ['Schaden', 'damage', '100 %'],
  ['Fernkampf', 'range', '100 %'],
  ['Nahkampf', 'melee', '100 %'],
  ['Angriffstempo', 'attackSpeed', '100 %'],
  ['Krit. Chance', 'crit', '5 %'],
  ['Durchschlag', 'pierce', '0'],
  ['Aufladetempo', 'cooldown', '100 %'],
  ['Tempo', 'speed', '100 %'],
  ['Glück', 'luck', '0'],
];
