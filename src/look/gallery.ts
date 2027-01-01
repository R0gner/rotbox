/**
 * The gallery: every part of parts.css, the HUD and the shop in every state, in all languages next to each other. It uses what the game
 * itself uses to draw them, so a part that changes there changes here. Nothing in it can be pressed, only the colour can be changed.
 */
import './gallery.css';
import { PLAYER_CSS } from '../colors';
import { LANGUAGES, saidIn, t, type Lang } from '../i18n';
import { icon } from '../icons';
import { SCROLL_SPEED, type Labels, type MenuInput } from '../input';
import { choosePage, swapPage, tile } from '../gear';
import { holdLabel } from '../hold';
import { purposeWord } from '../levelwords';
import { coins, key, playerName } from '../markup';
import { weaponFight } from '../measure';
import { deal, fightsOfDeal, offerLine, offerPage, type WeaponOffer } from '../offers';
import { healButton, ownerHead } from '../shop';
import { CHARACTERS, DEFAULT_CHARACTER, ITEMS, LEARN, MAX_WEAPON_TIER, WEAPONS, item, type CharacterId, type ItemId, type WeaponId } from '../sim/content';
import { Sim, type Offer, type Player } from '../sim/sim';
import { playerBlock, readyButton } from '../ui';

/** Behind the address it opens the gallery right away */
export const GALLERY = '#parts';

type Part = keyof typeof t.gallery.parts;
type State = keyof typeof t.gallery.states;
type Sample = readonly [state: State, html: string];
const LANGS = Object.keys(LANGUAGES) as Lang[];
const CAPS: Labels = ['RT', 'LT', 'RB', 'LB'];

/** Whatever has the longest name in this language: if that fits, everything does */
const longest = <K extends string>(all: readonly K[], name: (id: K) => string): K => all.reduce((a, b) => (name(b).length > name(a).length ? b : a));
const keysOf = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as K[];
/** One of the lines is the selected one, like Focus or the shop would mark it */
const mark = (html: string, look = 'cur') => html.replace(/class="/, `class="${look} `);

/** A game in the shop, for the parts that say something about one. It never goes on. */
function shop(char: CharacterId): { sim: Sim; p: Player } {
  const sim = new Sim(1, 1, { characters: [char] });
  sim.wave = 6;
  sim.openShop();
  const p = sim.players[0]!;
  p.money = 500;
  p.hp = p.stats.maxHp * 0.6;
  return { sim, p };
}
const itemOffer = (id: ItemId): Offer => ({ kind: 'item', id, rarity: item(id).rarity, price: item(id).price, sold: false });
const weaponOffer = (id: WeaponId): WeaponOffer => ({ kind: 'weapon', id, tier: 2, rarity: 1, price: 38, sold: false });

/** Everything there is, in the language that is spoken right now */
function samples(pid: number): Record<Part, Sample[]> {
  const S = t.shop, char = longest(keysOf(CHARACTERS), (c) => t.characters[c].name), { sim, p } = shop(DEFAULT_CHARACTER);
  p.id = pid;
  const button = (label: string, look = '', cap = 'A', more = '') => `<button tabindex="-1" class="btn ${look}">${cap && key(cap)}<b>${label}</b>${more}</button>`;
  const held = (share: number) => `<button tabindex="-1" class="btn go">${holdLabel(t.setup.go, 'A').replace('<u>', `<u style="transform:scaleX(${share})">`)}</button>`;
  const long = itemOffer(longest(keysOf(ITEMS), (id) => t.items[id])), gun = weaponOffer(longest(keysOf(WEAPONS).filter((id) => WEAPONS[id].kind === 'ranged' && WEAPONS[id].cat === WEAPONS[p.weapons[0].id].cat), (id) => t.weapons[id].name));
  for (const w of fightsOfDeal(deal(gun, p, 0), p)) weaponFight(...w);
  const line = (o: Offer, more: Partial<Offer> = {}, money = 500) => { p.money = money; const html = offerLine(sim, { ...o, ...more } as Offer, p, 0, false); p.money = 500; return html; };
  const learnt = (xp: number, tier: number, money = 500, goes = false) => { Object.assign(p.weapons[0], { tier, xp }); p.money = money; const html = tile(sim, p, 0, goes, false); p.money = 500; return html; };
  const heal = (share: number, money = 500) => { p.hp = p.stats.maxHp * share; p.money = money; const html = healButton(sim, p, ''); p.money = 500; return html; };
  const choose = (exact: boolean) => { Object.assign(p.weapons[0], { tier: 1, xp: LEARN.needs[1]! }); return `<div class="about swap">${choosePage(sim, p, 0, exact).replace('class="option"', 'class="option on"')}</div>`; };
  const head = (ready: boolean) => { const was = p.char; p.char = char; p.ready = ready; const html = `<header class="owner">${ownerHead(sim, p).join('')}</header>`; p.char = was; p.ready = false; return html; };
  const seat = (name: string) => `<div class="seat"><header class="owner"><em class="face">${icon('character', char)}</em><div><b>${name}</b><small>${t.characters[char].name}</small></div></header></div>`;
  const sure = (on: boolean) => `<div class="slot on"><div class="ways">${readyButton(pid, on, { kind: 'pad', sign: () => 'A' }, true)}</div></div>`;
  const block = (share: number, far = false) => hudBlock(p, share, far);
  const rows = {
    button: [
      ['normal', button(t.hints.details)], ['selected', button(t.hints.details, 'cur')], ['pressed', button(t.hints.details, 'down')], ['go', button(S.swap.go, 'go', 'A', coins(38))],
      ['held', held(0.6)], ['off', button(S.allLocked, 'off', '')], ['poor', button(S.poor, 'poor off', '', coins(38))],
    ],
    menu: [['normal', `<div class="side"><p class="whose"><b>${t.menu.pause}</b></p><div class="list">${[t.steering.title, t.sound.title, t.graphics.title].map((x, i) => `<button tabindex="-1" class="${i ? '' : 'cur'}">${x}</button>`).join('')}</div></div>`]],
    key: [['normal', ['A', 'ZR', 'R3', 'ArrowLeft', 'Esc'].map(key).join(' ')]],
    panel: [['normal', `<div class="plate"><div class="part-head">${S.groups.gear}</div><p>${t.gallery.title}</p></div>`]],
    owner: [['normal', head(false)], ['ready', head(true)]],
    health: [['normal', heal(0.6)], ['selected', mark(heal(0.6))], ['poor', heal(0.6, 0)], ['full', heal(1)]],
    offer: [
      ['normal', line(long)], ['selected', mark(line(long))], ['normal', line(gun)], ['selected', mark(line(gun))], ['poor', line(long, {}, 0)], ['kept', line(long, { locked: true })], ['sold', line(long, { sold: true })],
    ],
    gear: [
      ['locked', learnt(LEARN.needs[1]! / 2, 1)], ['open', learnt(LEARN.needs[1]!, 1)], ['selected', mark(learnt(LEARN.needs[1]!, 1))], ['poor', learnt(LEARN.needs[1]!, 1, 0)],
      ['goes', learnt(LEARN.needs[1]! / 2, 1, 500, true)], ['perfect', learnt(0, MAX_WEAPON_TIER)],
    ],
    option: [['front', choose(false)], ['details', choose(true)]],
    tag: [['normal', [...new Set(keysOf(WEAPONS).map((id) => purposeWord(id, 2)))].filter(Boolean).join(' ')], ['better', `<span class="mark pos">${icon('ui', 'up')}+12 %</span>`], ['worse', `<span class="mark neg">${icon('ui', 'down')}-12 %</span>`]],
    gauge: [
      ['normal', '<span class="gauge"><i style="transform:scaleX(.62)"></i></span>'], ['better', '<span class="gauge"><i class="then" style="transform:scaleX(.9)"></i><i style="transform:scaleX(.62)"></i></span>'], ['far', '<span class="gauge far"><i style="transform:scaleX(.4)"></i></span>'],
    ],
    tabs: [['normal', `<nav class="tabs">${key('LB')}${Object.values(S.pages).map((x, i) => `<button tabindex="-1" class="${i ? '' : 'on'}">${x}</button>`).join('')}${key('RB')}</nav>`]],
    question: [['normal', `<div class="plate question"><h3>${t.ask.table}</h3><p>${t.ask.tableText}</p>${button(t.ask.stay, 'cur')}${button(t.ask.yes, '', '')}</div>`]],
    notice: [['normal', `<div class="notice">${icon('ui', 'check')}<span>${S.ready}</span></div>`], ['bad', `<div class="notice bad">${icon('ui', 'cross')}<span>${S.poor}</span></div>`]],
    seat: [['taken', seat(playerName(pid))], ['free', `<div class="seat free"><b>${t.setup.free}</b><span>${key('A')} ${t.hints.join}</span></div>`]],
    sure: [['normal', sure(false)], ['ready', sure(true)], ['far', `<div class="slot on">${readyButton(pid, true, null, false)}</div>`]],
    hud: [['normal', block(0.62)], ['low', block(0.12)], ['dead', block(0)], ['far', block(0.62, true)]],
    table: [['normal', `<div class="about">${offerPage(sim, long, p, 0, false)}</div>`]],
    swap: [['normal', (() => { Object.assign(p.weapons[0], { tier: 1, xp: 0 }); return `<div class="about swap">${swapPage(sim, gun, p, 0)}</div>`; })()]],
  } satisfies Record<Part, Sample[]>;
  return rows;
}

/** What the HUD would write into the block while the game goes on */
function hudBlock(p: Player, share: number, far: boolean): string {
  const box = document.createElement('div'), max = Math.round(p.stats.maxHp), hp = Math.ceil(max * share);
  box.innerHTML = playerBlock(p, far ? undefined : CAPS, false);
  const block = box.firstElementChild as HTMLElement, put = (what: string, html: string) => { const e = block.querySelector(what); if (e) e.innerHTML = html; };
  put('.bar > span', hp ? `<b>${hp}</b>` : t.hud.down);
  put('u i', '148');
  put('.ammo i', '7');
  block.querySelector<HTMLElement>('.track i')!.style.transform = `scaleX(${share})`;
  block.classList.toggle('low', share > 0 && share < 0.3);
  block.classList.toggle('dead', !share);
  block.querySelector('.cell')?.classList.add('act');
  return box.innerHTML;
}

export class Gallery {
  /** Whose colour it is */
  private pid = 0;
  constructor(private readonly root: HTMLElement, private readonly moved: () => void) {
    root.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('nav [data-of]'); if (b) this.paint(Number(b.dataset.of)); });
  }
  open(): void {
    this.root.innerHTML = `<header><h2>${t.gallery.title}</h2><nav class="tabs">${PLAYER_CSS.slice(0, 6).map((c, i) => `<button tabindex="-1" data-of="${i}" style="--c:${c}">${t.hud.short(i + 1)}</button>`).join('')}</nav></header><div class="entries"></div>`;
    this.paint(this.pid);
    this.root.querySelector('.entries')!.scrollTop = 0;
  }
  /** Reacts to a device. True: it wants to leave. */
  input(m: MenuInput): boolean {
    if (m.back || (m.start && !m.enter)) return true;
    const list = this.root.querySelector('.entries')!, step = m.down ? 1 : m.up ? -1 : 0, side = m.right || m.next ? 1 : m.left || m.prev ? -1 : 0;
    if (m.scroll) list.scrollBy(0, m.scroll * SCROLL_SPEED);
    if (step) list.scrollBy(0, step * list.clientHeight * 0.4);
    if (side) { this.paint((this.pid + side + 6) % 6); this.moved(); }
    return false;
  }

  private paint(pid: number): void {
    this.pid = pid;
    this.root.style.setProperty('--c', PLAYER_CSS[pid]!);
    this.root.querySelectorAll('nav button').forEach((b, i) => b.classList.toggle('on', i === pid));
    const said = LANGS.map((lang) => ({ lang, all: saidIn(lang, () => samples(pid)) })), G = t.gallery, list = this.root.querySelector('.entries')!;
    list.innerHTML = keysOf(G.parts).map((part) => `<section data-part="${part}"><h3>${G.parts[part]}</h3>${said.map(({ lang, all }) => `<div class="lines" lang="${lang}">${
      all[part].map(([state, html]) => `<figure data-of="${part}"><figcaption>${G.states[state]}</figcaption><div class="col" data-p="${pid}${lang}" inert>${html}</div></figure>`).join('')}</div>`).join('')}</section>`).join('');
  }
}
