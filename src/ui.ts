import { DEFAULTS, LAYOUT_IDS, PAD_KEYS, SCROLL_KEYS, actionsOf, isMouse, type Action, type LayoutId, type Layouts } from './controls';
import { leaders, ringCloses, standing } from './sim/arena';
import { t } from './i18n';
import { keyLabel, type Device, type Labels, type MenuButton, type Pad } from './input';
import { icon } from './icons';
import { formIcon, nameOf } from './levelwords';
import { detailPage, overviewPage } from './card';
import { softEdge } from './focus';
import { about, type Owner } from './info';
import { byId, clock, either, fill, key, keys, LONG, name, named, num, playerName, roman, roundName, roundWinner, supply, text } from './markup';
import { creditLines } from './music';
import type { Osk } from './osk';
import { CODE_LENGTH } from 'couchgames-sdk/net';
import { MAX_PLAYERS, NAME_LENGTH, isOpen, type BotChoice, type Pause, type Profile, type Seat } from './net/protocol';
import { PLAYER_CSS } from './colors';
import { Shop } from './shop';
import { ARENA, BOT_SKILLS, ENEMIES, FEEDS, GOAL, LOW_AMMO, abilityCooldown, isBoss, rescuer, reviveSeconds, stockOf, weapon, weaponOf, type AbilityId, type CharacterId, type Difficulty, type WeaponId, type ItemId } from './sim/content';
import { rising } from './sim/corpses';
import { opposes } from './sim/lab';
import { rungOf, tierIn } from './sim/rung';
import { toolWait } from './sim/tools';
import { LOW_GUARD, guardState } from './sim/kits/shield';
import { XP_BAR, showXp } from './xpbar';
import { KeyCaps } from './keycaps';
import { purse } from './purse';
import { swinging } from './sim/kits/livewire';
import { abilityStock, abilityWait, akimbo, reloadOf, type Player, type Sim } from './sim/sim';

const $ = byId;
/** Who stands in the main menu, one in each colour */
const CREW: readonly CharacterId[] = ['survivor', 'acrobat', 'tank', 'gunner', 'engineer', 'ninja'];
/** v0.1.0 for a release, dev and the commit for everything else, see vite.config.ts */
declare const __VERSION__: string;
const isPastGoal = (sim: Sim) => sim.endless || sim.wave > GOAL;
/** Abilities that last a while, with the seconds that are left of them */
const LASTING: Partial<Record<AbilityId, (p: Player) => number>> = { vanish: (p) => p.vanish, ram: (p) => p.ram, rage: (p) => p.rage, storm: (p) => p.storm, bullettime: (p) => p.slowmo, adrenaline: (p) => p.rush, swing: (p) => (swinging(p) ? Math.max(0, p.slingT) : 0) };
/** The second use of the defibrillator recharges on its own: a heart that is lit while somebody can be revived, otherwise the seconds until then */
export function reviving(sim: Sim, p: Player, w: WeaponId, cell: HTMLElement): void {
  const mark = cell.querySelector<HTMLElement>('.mend')!, team = sim.players.some((o) => o !== p && !o.gone && o.team === p.team);
  mark.hidden = w !== 'defib' || !team;
  mark.classList.toggle('ready', p.mendCd <= 0);
  text(mark.querySelector('i')!, p.mendCd > 0 ? String(Math.ceil(p.mendCd)) : '');
}
/** How long it still takes to get somebody back up */
export const reviveLeft = (p: Player): string => timeLeft(p.mend > 0 ? reviveSeconds(rescuer(p)) - p.mend : 0);
/** How much a tool without a supply still has to recharge, 1 to 0, like an ability */
export function toolShare(p: Player, n: 0 | 1): number {
  const { id, tier } = p.weapons[n], d = weapon(id);
  return d.kind === 'tool' && !d.feed ? Math.min(1, Math.max(0, p.weaponCd[n]! / toolWait(id, tier, p.stats.cooldown))) : 0;
}
/** The corner of an ability: how many it would raise, what is in stock, or the seconds it lasts */
export function abilityNote(sim: Sim, p: Player, n: 0 | 1): string {
  const a = p.abilities[n];
  if (a.id === 'raise' && abilityWait(p, n) <= 0) return String(rising(sim, p).length);
  // So many stood on the last field and can be placed at once, see moveOn()
  if (p.abilityCd[n] < -1e-6) return String(abilityStock(p, n));
  return stockOf(a.id, a.tier) > 1 ? `${abilityStock(p, n)}/${stockOf(a.id, a.tier)}` : timeLeft(LASTING[a.id]?.(p) ?? 0);
}
/** How much of the cooldown is left before it can be used, 1 to 0. On the wire the key always does something: on to the next pole, or off. */
export const abilityShare = (p: Player, n: 0 | 1): number => (p.abilities[n].id === 'swing' && swinging(p) ? 0 : Math.min(1, abilityWait(p, n) / abilityCooldown(p.abilities[n].id, p.abilities[n].tier, p.stats.cooldown)));
/** Without a medic the fallen have to wait for the end of the wave */
function downText(sim: Sim, p: Player): string {
  if (sim.arena) return t.arena.down;
  if (sim.players.some((o) => o.alive && o.team === p.team && rescuer(o))) return t.hud.downMedic;
  return sim.lab ? t.lab.down : t.hud.down;
}
/** What is up with a teammate, as a picture next to the small bar on phones. Nobody learns that an opponent has vanished. */
function mateState(p: Player, away: boolean, friend: boolean): string {
  if (!p.alive) return icon('ui', 'dead');
  if (away) return icon('ui', 'pause');
  if (p.rush > 0) return icon('ability', 'adrenaline');
  return friend && p.vanish > 0 ? icon('ability', 'vanish') : '';
}
/** Below the round: who has won it, or what the ring is up to */
function roundState(sim: Sim): string {
  const a = sim.arena!;
  if (sim.phase !== 'wave') return roundWinner(sim);
  return ringCloses(a) ? t.arena.ringCloses : t.arena.ringIn(Math.ceil(ARENA.ring.calm - a.t));
}
/** So many cards are always there. When all of them are taken, the next free seat is a small one of its own, never more than one. */
const USUAL_SEATS = 4;
const isTaken = (card: string): boolean => card.startsWith('<div class="slot on');
const shownSeats = (all: readonly string[], taken: number): string[] => {
  let spare = all.length - Math.max(USUAL_SEATS, taken + 1);
  return [...all].reverse().filter((card) => isTaken(card) || spare-- <= 0).reverse();
};
/** Name in the color of the player */
const colored = (pid: number) => `<b style="--c:${PLAYER_CSS[pid]}">${playerName(pid)}</b>`;
const timeLeft = (s: number) => (s > 0 ? t.hud.seconds(s.toLocaleString(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })) : '');

/** What the card of a character shows besides its name. arrows: what a click on them changes, null: nothing to change here. page: what is below the name. turn: the button for the other page, empty if there is none */
interface Look { arrows: string | null; page: string; turn: string }
/**
 * The rows of a card from the name down to the button. Each has the same height for every character and both pages, see
 * .slot in seats.css. On a phone lying on its side the portrait (.face) stands next to both pages.
 */
function character(id: CharacterId, seat: number, { arrows, page, turn }: Look): string {
  const self = about('character', id, seat);
  const arrow = (step: number, label: string) => (arrows ? `<button tabindex="-1" ${arrows} data-step="${step}" data-pad="${step < 0 ? 'left' : 'right'}">${label}</button>` : '');
  return `<div class="who">${arrow(-1, icon('ui', 'left'))}<strong${self}>${t.characters[id].name}</strong><em class="face"${self}>${icon('character', id)}</em>${arrow(1, icon('ui', 'right'))}</div>
    <div class="body">${page}</div>${turn}`;
}

/**
 * Says that somebody has chosen, and takes it back. by: who can press it, null: somebody at another device, who is only seen.
 * The key and the check mark have the same place, so nothing on the card moves. key: whether the button of a controller is about this right now
 */
export function readyButton(seat: number, on: boolean, by: Pick<Device, 'kind' | 'sign'> | null, keyed: boolean): string {
  const inside = `<i>${on ? icon('ui', 'check') : by && by.kind !== 'touch' && keyed ? key(by.sign('confirm')) : ''}</i><span>${t.shop.ready}</span>`;
  return by ? `<button tabindex="-1" class="sure${on ? ' on' : ''}" data-do="ready" data-pad="${on ? 'back' : 'confirm'}" data-seat="${seat}">${inside}</button>` : `<div class="ways"><span class="sure on">${inside}</span></div>`;
}

/** What stays the same about the ammunition of a weapon in the HUD. The number goes into the empty element. */
function ammo(id: WeaponId): string {
  const { feed } = weapon(id);
  return `${feed ? icon('ammo', feed) : ''}<i></i>`;
}

export type Screen = 'title' | 'setup' | 'online' | 'dev' | 'code' | 'connecting' | 'lobby' | 'game' | 'shop' | 'pause' | 'settings' | 'graphics' | 'sound' | 'steering' | 'controls' | 'touch' | 'arrange' | 'pads' | 'soundlab' | 'parts' | 'catalogue' | 'over' | 'ask' | 'sort';

/** A player at this screen and the device that controls it */
export interface LocalPlayer { pid: number; device: Device }

/** A device with its picture */
const DEVICE_ICONS = { keyboard: icon('ui', 'keyboard'), pad: icon('ui', 'controller'), touch: icon('ui', 'touch') };
const deviceTag = (kind: Device['kind'], name: string) => named(DEVICE_ICONS[kind], name);

/**
 * The bots on the overview of the players. change: whether this screen decides about them. at: the bot the cursor is
 * on, the one after the last is the button for another bot, below 0: the cursor is in the menu. by: whose cursor it is.
 */
export interface Team { bots: readonly BotChoice[]; change: boolean; at: number; by: Device | null }

const leftRight = () => `${key('ArrowLeft')} ${key('ArrowRight')}`, upDown = () => `${key('ArrowUp')} ${key('ArrowDown')}`;
/** Below a card. With a controller in use the line of the page says the same, then this one stays empty, see .guided in seats.css */
const hints = (by: Device | null | undefined, ...all: string[]) => `<small class="hints${by?.kind === 'pad' ? ' guided' : ''}">${all.map((s) => `<span>${s}</span>`).join('')}</small>`;

/** Scrolls a card into sight. One that is higher than its box stays where it is as long as most of what is seen belongs to it, otherwise it would jump with every tap. */
function reveal(box: HTMLElement, card: Element, fresh: boolean): void {
  const r = card.getBoundingClientRect(), b = box.getBoundingClientRect(), tall = r.height > b.height;
  if (tall && !fresh && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > b.height / 2) return;
  card.scrollIntoView({ block: tall ? 'start' : 'nearest' });
}

const tiered = (name: string, tier: number) => `${name}${tier > 1 ? ` ${roman(tierIn(tier))}` : ''}`;
/** The block of a player in the HUD, without what changes all the time. l: what the buttons are called, undefined for whoever plays somewhere else. The name is only seen in a pause. */
export function playerBlock(p: Player, l: Labels | undefined, touched: boolean): string {
  const called = playerName(p.id, true), who = `<b class="who${called.length > LONG ? ' long' : ''}">${called}</b>`, face = `<em class="face"${about('character', p.char, p.id)}>${icon('character', p.char)}</em>`;
  const bar = `<div class="bar"><div class="track"><i></i></div><span></span></div>`, rush = `<div class="rush" hidden>${icon('ability', 'adrenaline')}<i></i>${icon('ui', 'heart')}</div>`;
  if (!l) return `<div class="pl far" style="--c:${PLAYER_CSS[p.id]}">${rush}${who}${face}<div class="top">${bar}</div><em class="mate"></em></div>`;
  const cell = (kind: 'weapon' | 'ability', id: WeaponId | AbilityId, picture: string, name: string, tier: number, labs: readonly string[], extra = '') => `<div class="cell"${about(kind, id, p.id, tier)}><em>${picture}</em><i class="cd"></i><span>${tiered(name, tier)}</span>${extra}${labs.length > 1 ? `<div class="both">${labs.map(key).join('')}</div>` : key(labs[0]!)}</div>`;
  // The buttons of a phone and some keys have whole words on them
  const words = l.some((x) => /<kbd>[^<]{6,}/.test(key(x)));
  // One out of a crate lies in both hands, so it takes both places and both buttons
  return `<div class="pl${touched ? ' touched' : ''}${words ? ' words' : ''}" style="--c:${PLAYER_CSS[p.id]}">${rush}${who}${face}<div class="top">${bar}<u><i></i>${icon('thing', 'coin')}</u></div><div class="cells${p.aside ? ' found' : ''}">${
    p.weapons.map((w, n) => cell('weapon', w.id, formIcon(w.id, rungOf(w)), nameOf(w.id), rungOf(w), p.aside ? [l[0]!, l[1]!] : [l[n]!], `<b class="ammo">${ammo(w.id)}</b>${XP_BAR}<i class="rl"></i>${w.id === 'defib' ? `<b class="mend" hidden>${icon('ui', 'heart')}<i></i></b><b class="left"></b>` : ''}`)).join('')}${
    p.abilities.map((a, n) => cell('ability', a.id, formIcon(a.id, a.tier), nameOf(a.id), a.tier, [l[n + 2]!], `<b class="left"></b>${XP_BAR}`)).join('')}</div></div>`;
}

/** All menus and displays as HTML above the playing field. Works with every controller, keyboard and mouse. */
export class Ui {
  private slotHtml = new Map<string, string>();
  private readonly keyCaps = new KeyCaps();
  private hudParts = new Map<number, { hp: HTMLElement; hpText: HTMLElement; money: HTMLElement | null; cells: HTMLElement[]; cds: HTMLElement[]; ammo: HTMLElement[]; names: HTMLElement[]; reloads: HTMLElement[]; xps: HTMLElement[]; rush: HTMLElement; root: HTMLElement }>();
  private hudKey = '';
  private bannerTimer = 0;
  menuIndex = 0;
  sound: (k: 'move' | 'ok' | 'no' | 'level' | 'lastLevel') => void = () => {};
  /** Chosen names as plain text, empty if there is none */
  deviceName: (d: Device) => string = () => '';
  /** Whether the match being prepared is one in the arena. Set by main.ts. */
  forArena: () => boolean = () => false;
  /** The keyboard on the screen that somebody types their name with */
  typing: (d: Device) => Osk | null = () => null;
  /** Whose card shows the details instead of the overview: a device at this screen, or the nth bot */
  detailed: (who: Device | number) => boolean = () => false;
  /** Whether this player is being asked if they give up their seat */
  leaving: (d: Device) => boolean = () => false;
  /** In the lobby and before a local game, by player: whether they have chosen */
  ready: (pid: number) => boolean = () => false;
  /** Whether the buttons of somebody are about their own card right now. Whoever leads may be at the menu or a bot. */
  atCard: (d: Device) => boolean = () => true;
  /** Whose values and keys the details show. Set by main.ts. */
  ownerOf: (seat: number) => Owner | null = () => null;
  /** Opened by the lobby: names and seats come from there. What stands on the card instead of the device, empty: they are there. null: opened directly. */
  visit: ((seat: number) => string) | null = null;
  /** The controller used last: hints for everybody show its letters. null: there is none */
  pad: Pad | null = null;
  private readonly hints = document.createElement('p');
  readonly shop = new Shop((k) => this.sound(k));

  /** What a player is called, as HTML */
  name(pid: number): string { return playerName(pid); }

  show(s: Screen): void {
    document.body.dataset.screen = s;
    if (s !== 'shop') this.shop.leave();
    this.menuIndex = 0;
    this.shownRow = '';
  }

  /** Forget cached HTML after a change of language */
  refresh(): void {
    this.hudKey = '';
    this.pages.clear();
    this.shop.refresh();
  }

  private set(id: string, html: string): void { fill($(id), html); }

  /** Replaces only the slots that changed, otherwise somebody joining would interrupt others typing their name. */
  private slots(id: string, all: readonly string[]): void {
    const box = $(id), before = box.querySelector('.cur'), taken = all.filter(isTaken).length, list = shownSeats(all, taken);
    // From four on the layout depends on how many there are, see .slots[data-taken] in seats.css
    if (taken < USUAL_SEATS) delete box.dataset.taken; else box.dataset.taken = String(taken);
    while (box.children.length > list.length) { box.lastElementChild!.remove(); this.slotHtml.delete(`${id}${box.children.length}`); }
    list.forEach((html, i) => {
      const old = box.children[i], k = `${id}${i}`;
      if (old && this.slotHtml.get(k) === html) return;
      this.slotHtml.set(k, html);
      const fresh = !old?.classList.contains('on');
      // Changing the own character while typing: the name so far is kept
      if (old?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      const read = old?.querySelector<HTMLElement>('.exact'), at = read?.scrollTop ?? 0;
      if (old) old.outerHTML = html; else box.insertAdjacentHTML('beforeend', html);
      // Whoever reads goes on reading when something else on the card has changed. Another character starts at the top.
      const now = box.children[i]!.querySelector<HTMLElement>('.exact');
      if (now && at && now.dataset.of === read!.dataset.of) now.scrollTop = at;
      // Whoever joins or changes their character sees it, also in a small window
      if (html.includes('data-step')) reveal(box, box.children[i]!, fresh);
    });
    // The cursor is more important than whatever else has changed
    const cursor = box.querySelector('.cur');
    if (cursor !== before) cursor?.scrollIntoView({ block: 'nearest' });
    // Only what is longer than its room has a key for it
    box.querySelectorAll('.exact').forEach(softEdge);
  }
  /** The last page of every seat, putting one together takes a while and nearly every frame needs the same */
  private readonly pages = new Map<number, { of: string; html: string }>();
  private page(id: CharacterId, seat: number, details: boolean): string {
    const arena = this.forArena(), owner = details ? this.ownerOf(seat) : null, of = [id, details, arena, owner?.through, ...(owner?.labels ?? [])].join(), last = this.pages.get(seat);
    if (last?.of === of) return last.html;
    const html = details ? `<div class="exact" data-of="${id}">${detailPage(id, seat, arena, owner)}</div>` : overviewPage(id, seat, arena);
    this.pages.set(seat, { of, html });
    return html;
  }
  /** Fills in the names outside of the HTML, so that a changed name does not replace its own input */
  private fillNames(id: string, devices: readonly Device[]): void {
    for (const e of $(id).querySelectorAll('input')) {
      const d = devices.find((x) => x.id === e.dataset.device), osk = d ? this.typing(d) : null, name = osk?.text ?? (d ? this.deviceName(d) : '');
      if (e !== document.activeElement && e.value !== name) e.value = name;
      // The keyboard lives in the card of its player and moves along when the card is built again
      const card = e.closest('.slot')!, old = card.querySelector('.osk');
      card.classList.toggle('typing', !!osk);
      if (old && old !== osk?.root) old.remove();
      if (osk && old !== osk.root) { card.append(osk.root); card.scrollIntoView({ block: 'nearest' }); }
    }
  }
  /** away: the button for names takes away a bot right now */
  private nameInput(d: Device, seat: number, away: boolean): string {
    if (this.visit) return `<div class="naming"><b class="name">${playerName(seat)}</b></div>`;
    return `<div class="naming"><input class="name" data-device="${d.id}" data-pad="extra" maxlength="${NAME_LENGTH}" placeholder="${t.setup.name}" aria-label="${t.setup.name}" autocomplete="off" autocapitalize="words" enterkeyhint="done" spellcheck="false">${away ? '' : key(d.sign('extra'))}</div>`;
  }

  /** In place of everything else in the card, staying comes first */
  private leaveQuestion(d: Device, seat: number): string {
    const answer = (does: string, pad: MenuButton, label: string) => `<button tabindex="-1" class="${does}" data-do="${does}" data-pad="${pad}" data-seat="${seat}">${key(d.sign(pad))}<span>${label}</span></button>`;
    return `<div class="leaving"><b>${t.ask.seat}</b><p>${t.ask.seatText}</p>${answer('stay', 'confirm', t.ask.stay)}${answer('giveUp', 'extra', t.ask.giveUp)}</div>`;
  }

  /** Turns the page of a card, with a large key in front. whose: what the button says about its seat, by: who can do so with a button right now */
  private turn(details: boolean, whose: string, by: Device | null, more = ''): string {
    return `<div class="ways"><button tabindex="-1" class="turn" data-pad="details" data-do="turn" ${whose}>${by ? key(by.sign('details')) : ''}<span data-other="${details ? t.hints.details : t.hints.overview}">${details ? t.hints.overview : t.hints.details}</span></button>${more}</div>`;
  }
  /** What moves the text of the details. Only seen while it is longer than its room, see .long in seats.css */
  private scrolling(d: Device): string {
    const all = d.kind === 'keyboard' ? Object.values(SCROLL_KEYS).map(keyLabel) : [t.keys.rightStick];
    return `<i class="scrolls">${all.map(key).join(' ')} ${t.hints.scroll}</i>`;
  }

  /** One way to join per kind of device. There is only one keyboard, so it is not offered twice. */
  private joinHint(joined: readonly Device[]): string {
    if (this.visit) return t.lobby.seat;
    const pad = `${key(this.sign('confirm'))} ${deviceTag('pad', t.devices.pad)}`, keyboard = joined.some((d) => d.kind === 'keyboard') ? '' : `${key(t.keyNames.Space)} ${deviceTag('keyboard', t.devices.keyboard)}<br>`;
    // One person per touch screen, whoever comes next needs a controller
    return either(`${keyboard}${pad}`, joined.some((d) => d.kind === 'touch') ? pad : deviceTag('touch', t.setup.tap));
  }

  /** Keys and buttons, those of a controller as they are printed on it */
  private keys(all: readonly string[]): string {
    return all.map((k) => key((PAD_KEYS as readonly string[]).includes(k) ? this.pad?.cap(k) ?? k : keyLabel(k))).join(' ');
  }
  private sign(b: MenuButton): string { return this.pad?.sign(b) ?? { confirm: 'A', start: 'Start' }[b as string] ?? ''; }
  /** Opens the menu and cannot be changed */
  private menuKey(id: LayoutId): string { return id === 'pad' ? this.sign('start') : 'Esc'; }

  /** Which buttons of the controller do what right now: their labels and a word each. null: nobody holds one */
  guide(all: readonly (readonly [labels: readonly string[], what: string])[] | null): void {
    const { hints } = this, screen = document.body.dataset.screen, home = document.querySelector(`.screen#${screen}`) ?? document.body;
    hints.hidden = !all?.length;
    hints.className = 'guide';
    if (hints.parentElement !== home) home.append(hints);
    if (all) fill(hints, all.map(([labels, what]) => `<span>${labels.map(key).join(' ')} ${what}</span>`).join(''));
  }

  /** first: number of the first one, when a menu is in more than one place */
  private buttons(entries: readonly string[], first = 0): string {
    return entries.map((e, i) => `<button class="${first + i === this.menuIndex ? 'cur' : ''}" data-i="${first + i}">${e}</button>`).join('');
  }
  /** Vertical menu. The entry at menuIndex is highlighted. */
  list(id: string, entries: readonly string[]): void {
    this.set(id, this.buttons(entries));
    // In a small window the list may be longer than the room it has
    const row = `${id} ${this.menuIndex} ${entries.length}`;
    if (this.shownRow === row) return;
    this.shownRow = row;
    $(id).children[this.menuIndex]?.scrollIntoView({ block: 'nearest' });
  }
  /** The row that was last scrolled to */
  private shownRow = '';

  /** The window has another size: what is selected may be out of sight now */
  resized(): void {
    this.shownRow = '';
    for (const e of document.querySelectorAll('.slots .cur')) e.scrollIntoView({ block: 'nearest' });
    this.shop.resized();
  }

  toast(message: string, bad = false, ms = bad ? 6000 : 3500): void {
    const e = document.createElement('div');
    e.textContent = message;
    if (bad) e.className = 'bad';
    $('toasts').append(e);
    setTimeout(() => e.remove(), ms);
  }

  status(message: string | null): void {
    const e = $('netStatus');
    e.hidden = message === null;
    text(e, message ?? '');
  }
  /** wrong: why it does not come about, null while it still may. It stays until somebody goes back, and the button for it is there for everybody. */
  connecting(wrong: string | null): void {
    const page = $('connecting');
    text(page.querySelector('h2')!, wrong ?? t.online.connecting);
    page.querySelector('.list')!.classList.toggle('tap-only', !wrong);
  }

  /** Asks one person after the other for their controller, see sorting.ts. now: whose turn it is, done: who has theirs, by: whose buttons are shown, null: there are only fingers, early: nothing counts yet */
  sort(now: number, done: readonly number[], charOf: (pid: number) => CharacterId, by: Device | null, early: boolean): void {
    const who = (pid: number): string => `<span style="--c:${PLAYER_CSS[pid]}"><i>${icon('character', charOf(pid))}</i><b>${this.name(pid)}</b></span>`;
    fill($('sortWho'), who(now));
    fill($('sortDone'), done.map(who).join(''));
    const button = (id: string, does: 'extra' | 'back', label: string): void => { const b = $(id); fill(b, `${key(by?.sign(does) ?? '')} <span>${label}</span>`); b.setAttribute('aria-disabled', String(early)); };
    button('sortSkip', 'extra', t.sort.notHere(this.name(now)));
    button('sortAgain', 'back', t.sort.again);
    $('sortAgain').hidden = !done.length;
  }

  // ── Title, players and lobby ──────────────────────────────────────────────

  /** best, made: of this difficulty, made: whether the goal was ever reached. inList: so many entries are in the middle, the others stand apart in the corners */
  title(best: number, made: boolean, difficulty: Difficulty, entries: readonly string[], inList: number): void {
    fill($('best'), best ? `${t.title.best(best)} <small>· ${t.difficulty.names[difficulty]}</small>${made ? ` <small>· ${t.title.goal(GOAL)}</small>` : ''}` : '');
    this.set('crew', CREW.map((id, i) => `<span style="--c:${PLAYER_CSS[i]}">${icon('character', id)}</span>`).join(''));
    this.list('titleList', entries.slice(0, inList));
    this.set('titleCorners', `${this.buttons(entries.slice(inList), inList)}<span id="version">${__VERSION__}</span>`);
  }

  /** Who takes part at this screen, before a local game */
  setup(joined: readonly Device[], devices: readonly Device[], chars: readonly CharacterId[], team: Team, entries: readonly string[], layouts: Layouts, note: { text: string; urgent: boolean; waits: boolean }): void {
    // The first seat always waits for a person
    const people = Math.max(1, joined.length);
    this.slots('slots', Array.from({ length: MAX_PLAYERS }, (_, i) => {
      const d = joined[i];
      return d ? this.own(d, i, chars[i]!, team, !this.visit) : this.open(i, i - people, MAX_PLAYERS - people, team, joined);
    }));
    this.fillNames('slots', joined);
    const pads = devices.filter((d) => d.id.startsWith('pad') && d.connected).length;
    text($('padinfo'), this.visit ? '' : pads ? t.setup.pads(pads) : t.setup.noPads);
    fill($('setupNote'), note.text);
    $('setupNote').classList.toggle('waits', note.waits);
    $('setupNote').classList.toggle('urgent', note.urgent);
    this.list('setupList', entries);
    this.keysTable(layouts);
  }

  /** Somebody at this screen */
  private own(d: Device, seat: number, char: CharacterId, team: Team, leaves: boolean): string {
    // Left and right belong to a bot as long as the cursor of this player is there
    const away = team.by === d && team.at >= 0, details = this.detailed(d), ready = this.ready(seat);
    const change = ready ? [`${key(d.sign('back'))} ${t.setup.undo}`] : [`${leftRight()} ${t.setup.character}`];
    const keys = away ? [`${key(d.sign('back'))} ${t.setup.back}`] : [...(details ? [this.scrolling(d)] : []), ...change, ...(leaves && !ready ? [`${key(d.sign('back'))} ${t.setup.leave}`] : [])];
    const leave = leaves && !ready ? `<button tabindex="-1" class="leave tap-only" data-pad="back" data-do="leave" data-seat="${seat}" aria-label="${t.setup.leave}">${icon('ui', 'cross')}</button>` : '';
    const top = `<b>${t.hud.player(seat + 1)}</b><span class="device">${this.visit?.(seat) || deviceTag(d.kind, d.name)}</span>`;
    if (this.leaving(d)) return `<div class="slot on" style="--c:${PLAYER_CSS[seat]}"><header>${top}</header>${this.leaveQuestion(d, seat)}</div>`;
    const look = { arrows: ready ? null : `data-do="seat" data-seat="${seat}"`, page: this.page(char, seat, details), turn: this.turn(details, `data-seat="${seat}"`, away ? null : d, readyButton(seat, ready, d, this.atCard(d))) };
    return `<div class="slot on${ready ? ' ready' : ''}" style="--c:${PLAYER_CSS[seat]}"><header>${top}${leave}</header>${this.nameInput(d, seat, away)}${character(char, seat, look)}${d.kind === 'touch' ? '' : hints(d, ...keys)}</div>`;
  }

  /** A seat without a person, the nth of all: a bot has it, or nobody. n below 0: kept for a person */
  private open(seat: number, n: number, all: number, team: Team, joined: readonly Device[], how = this.joinHint(joined)): string {
    const bot = team.bots[n], here = team.at === n && n >= 0, next = n === team.bots.length;
    if (bot) return this.bot(seat, n, bot, team, !this.visit && team.bots.length === all && n === all - 1 ? `${this.joinHint(joined)} ${t.setup.joinInstead}` : '');
    const label = here ? ` ${key(team.by!.sign('confirm'))}` : next && joined.length ? ` ${key('ArrowUp')}` : '';
    const add = team.change && n >= 0 ? `<button tabindex="-1" class="add${here ? ' cur' : ''}" data-do="add"${next ? '' : ' data-pad="confirm"'}>+ ${t.setup.addBot}${label}</button>` : '';
    return `<div class="slot" data-pad="confirm"><b>${t.setup.free}</b><span>${how}</span>${add}</div>`;
  }

  /** join: how a person takes this seat, empty if there are free ones */
  private bot(seat: number, n: number, { char, skill }: BotChoice, { change, at, by }: Team, join: string): string {
    const here = at === n && by, off = change ? '' : ' disabled';
    const skills = Object.keys(BOT_SKILLS).map((k) => `<button tabindex="-1" class="${k === skill ? 'on' : ''}" data-pad="confirm" data-do="skill" data-bot="${n}" data-skill="${k}"${off}>${t.setup.skills[k as BotChoice['skill']]}</button>`);
    const details = change && this.detailed(n), keys = here
      ? [...(details ? [this.scrolling(by)] : []), `${leftRight()} ${t.setup.character}`, `${key(by.sign('confirm'))} ${t.setup.skill}`, `${key(by.sign('extra'))} ${t.setup.remove}`]
      : [join || (change ? `${upDown()} ${t.setup.change}` : '')].filter(Boolean);
    const look = { arrows: change ? `data-do="char" data-bot="${n}"` : null, page: this.page(char, seat, details), turn: change ? this.turn(details, `data-bot="${n}"`, here || null) : '' };
    const remove = change ? `<button tabindex="-1" class="remove" data-pad="extra" data-do="remove" data-bot="${n}" aria-label="${t.setup.remove}">${icon('ui', 'cross')}</button>` : '';
    return `<div class="slot on bot${here ? ' cur' : ''}" style="--c:${PLAYER_CSS[seat]}"><header><b>${t.hud.player(seat + 1)} <i class="tag">${t.hud.bot}</i></b>${remove}</header>
      <div class="skills">${skills.join('')}</div>${character(char, seat, look)}${hints(here || null, ...keys)}</div>`;
  }

  private keysTable(layouts: Layouts): void {
    const buttons: Action[] = ['primary', 'secondary', 'ability1', 'ability2', 'reload'];
    const cells = (tag: string, all: string[]) => `<tr>${all.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
    this.set('keysTable', cells('th', ['', t.keys.move, t.keys.aim, ...buttons.map((a) => t.actions[a]), t.keys.menu]) + LAYOUT_IDS.map((id) => {
      const l = layouts[id], four = (all: Action[], stick: string) => (l[all[0]!] ? keys(all.map((a) => l[a]![0]!)) : stick);
      const aim = `${id === 'keyboard' ? `${named(icon('ui', 'mouse'), t.keys.mouse)} / ` : ''}${four(['aimUp', 'aimLeft', 'aimDown', 'aimRight'], t.keys.rightStick)}`;
      // The mouse button and the first key, further ones are in the settings
      const first = (a: Action) => this.keys([l[a]!.find(isMouse), l[a]!.find((k) => !isMouse(k))].filter((k) => k !== undefined));
      return cells('td', [deviceTag(id, t.devices[id]), four(['up', 'left', 'down', 'right'], t.keys.leftStick), aim, ...buttons.map(first), key(this.menuKey(id))]);
    }).join(''));
  }

  code(letters: string, cursor: number): void {
    this.set('codeBoxes', Array.from({ length: CODE_LENGTH }, (_, i) => `<i class="${i === cursor ? 'cur' : ''}">${letters[i] ?? ''}</i>`).join(''));
  }

  /** summary: the settings as text, for those who cannot change them */
  lobby(code: string, seats: readonly Seat[], chars: readonly CharacterId[], profiles: readonly Profile[], locals: readonly LocalPlayer[], team: Team, entries: readonly string[], summary: string): void {
    text($('lobbyCode'), code);
    fill($('lobbySettings'), summary);
    const devices = locals.map((l) => l.device), open = seats.flatMap((s, i) => (isOpen(s) ? [i] : []));
    this.slots('lobbySeats', seats.slice(0, MAX_PLAYERS).map((s, i) => {
      if (isOpen(s)) return this.open(i, open.indexOf(i), open.length, team, devices, this.visit ? t.lobby.seat : `<i class="why">${t.online.addHint}<br></i>${this.joinHint(devices)}`);
      const d = locals.find((l) => l.pid === i)?.device, kind = profiles[i]?.device;
      if (d) return this.own(d, i, chars[i]!, team, !this.visit && locals.length > 1);
      const device = kind ? `<span class="device">${deviceTag(kind, t.devices[kind])}</span>` : '';
      const ready = s === 'remote' && this.ready(i);
      return `<div class="slot on${ready ? ' ready' : ''}" style="--c:${PLAYER_CSS[i]}"><header><b>${this.name(i)}</b>${device}</header><div class="status">${s === 'away' ? t.online.away : t.online.remote}</div>${character(chars[i]!, i, { arrows: null, page: this.page(chars[i]!, i, false), turn: ready ? readyButton(i, true, null, false) : '' })}</div>`;
    }));
    this.fillNames('lobbySeats', devices);
    this.list('lobbyList', entries);
  }

  /** Coins have healed somebody: their bar lights up */
  fed(pid: number): void {
    this.hudParts.get(pid)?.hp.parentElement!.animate([{ transform: 'scale(1.06)' }, { transform: 'none' }], 250);
  }

  // ── HUD ──────────────────────────────────────────────────────────

  hud(sim: Sim, locals: readonly LocalPlayer[], bots: ReadonlySet<number>): void {
    const paused = document.body.dataset.screen === 'pause';
    const labels = new Map<number, Labels>(locals.map((l) => [l.pid, l.device.labels]));
    // Whoever plays by touch has all of it on the buttons, see touchview.ts
    const touched = new Set(locals.filter((l) => l.device.kind === 'touch').map((l) => l.pid));
    // Own players first. Opponents of the lab have no panel.
    const list = sim.players.filter((p) => !p.gone && !opposes(p)).sort((a, b) => Number(labels.has(b.id)) - Number(labels.has(a.id)) || a.id - b.id);
    const k = list.map((p) => (labels.has(p.id) ? `${p.id}${p.char}${labels.get(p.id)}${touched.has(p.id)}${p.weapons.map((w) => w.id + rungOf(w))}${p.abilities.map((a) => a.id + a.tier)}` : `${p.id}${p.char}`) + this.name(p.id)).join(';');
    if (k !== this.hudKey) {
      this.hudKey = k;
      $('players').innerHTML = list.map((p) => playerBlock(p, labels.get(p.id), touched.has(p.id))).join('');
      this.hudParts = new Map(list.map((p, i) => {
        const r = $('players').children[i] as HTMLElement;
        return [p.id, {
          root: r, rush: r.querySelector<HTMLElement>('.rush')!, hp: r.querySelector<HTMLElement>('.bar i')!, hpText: r.querySelector<HTMLElement>('.bar span')!, money: r.querySelector<HTMLElement>('u i'),
          cells: [...r.querySelectorAll<HTMLElement>('.cell')], cds: [...r.querySelectorAll<HTMLElement>('.cd')],
          ammo: [...r.querySelectorAll<HTMLElement>('.ammo i')], names: [...r.querySelectorAll<HTMLElement>('.cell span')], reloads: [...r.querySelectorAll<HTMLElement>('.rl')], xps: [...r.querySelectorAll<HTMLElement>('.xp')],
        }];
      }));
    }
    for (const p of list) {
      const h = this.hudParts.get(p.id)!;
      h.root.classList.toggle('dead', !p.alive);
      h.root.classList.toggle('low', p.alive && p.hp < p.stats.maxHp * 0.3);
      const share = Math.min(1, Math.max(0, p.hp / p.stats.maxHp));
      h.hp.style.transform = `scaleX(${share})`;
      fill(h.hpText, p.alive ? `<b>${Math.ceil(p.hp)}</b>` : h.money ? downText(sim, p) : '');
      if (!h.money) fill(h.root.querySelector('.mate')!, mateState(p, bots.has(p.id), locals.some((l) => sim.players[l.pid]?.team === p.team)));
      // Whoever has adrenaline in their blood, not only the medic. The heart: it still blocks a killing blow
      h.rush.hidden = !p.alive || p.rush <= 0;
      h.rush.classList.toggle('safe', p.lifeline > 0);
      text(h.rush.querySelector('i')!, timeLeft(p.rush));
      if (!h.money) continue;
      text(h.money, String(Math.floor(purse.shown(p))));
      p.abilities.forEach((_, n) => {
        h.cds[n + 2]!.style.transform = `scaleY(${abilityShare(p, n as 0 | 1)})`;
        text(h.cells[n + 2]!.querySelector<HTMLElement>('.left')!, abilityNote(sim, p, n as 0 | 1));
        showXp(h.xps[n + 2]!, sim, p, (n + 2) as 2 | 3);
      });
      h.cells.forEach((c, n) => {
        c.classList.toggle('act', n === p.active || (n < 2 && (!!p.aside || akimbo(p))));
        const what = `${n < 2 ? p.weapons[n]!.id : p.abilities[n - 2]!.id}${labels.get(p.id)![n]}`;
        c.classList.toggle('key', this.keyCaps.shown(`${p.id}.${n}`, what, sim.time, sim.wave === 1 && !sim.lab) || paused);
      });
      h.root.classList.toggle('keys', h.cells.some((c) => c.classList.contains('key')));
      p.weapons.forEach((w, n) => {
        showXp(h.xps[n]!, sim, p, n as 0 | 1);
        if (w.id === 'defib') { reviving(sim, p, w.id, h.cells[n]!); text(h.cells[n]!.querySelector<HTMLElement>('.left')!, reviveLeft(p)); }
        const d = weaponOf(w), endless = p.stats.endless > 0 && !p.aside, left = p.ammo[p.aside ? 0 : n]!;
        const reload = reloadOf(p, n as 0 | 1), busy = !!d.feed && reload > 0, tool = d.kind === 'tool', wait = tool ? toolWait(w.id, rungOf(w), p.stats.cooldown) : d.reload ?? 0;
        const guard = d.kind === 'shield' && !p.aside ? guardState(p) : null, unfed = p.aside ? num(left) : '';
        text(h.ammo[n]!, guard ? num(Math.ceil(guard.left)) : !d.feed ? unfed : endless ? '∞' : supply(d, left));
        text(h.names[n]!, busy && !tool ? t.feeds[d.feed!].reloading : tiered(nameOf(w.id), w.tier));
        h.cells[n]!.classList.toggle('scarce', guard ? guard.left <= guard.max * LOW_GUARD : (!!d.feed || !!p.aside) && !endless && left <= d.capacity! * LOW_AMMO);
        // Single rounds fill the bar in steps, everything else in one long go. One more for a tool takes so long that it has a bar of its own.
        const loaded = !busy ? 0 : FEEDS[d.feed!].single && !tool ? left / d.capacity! : 1 - reload / wait;
        // A broken shield comes back like a magazine
        const done = guard && guard.back < 1 ? guard.back : loaded;
        // A tool without a supply recharges like an ability
        h.cds[n]!.style.transform = `scaleY(${toolShare(p, n as 0 | 1)})`;
        h.reloads[n]!.style.transform = `scaleX(${Math.min(1, Math.max(0, done))})`;
      });
    }
    fill($('score'), sim.arena ? list.map((p) => `<span class="${p.alive ? '' : 'out'}">${colored(p.id)}${p.alive ? '' : icon('ui', 'dead')} ${sim.arena!.wins[p.id] ?? 0}${icon('ui', 'crown')}</span>`).join('') : '');
    text($('wave'), sim.arena ? roundName(sim) : sim.lab || isPastGoal(sim) ? t.hud.wave(sim.wave) : t.hud.waveOf(sim.wave, GOAL));
    if (sim.arena) fill($('left'), roundState(sim));
    else text($('left'), this.claimText(sim) || (sim.phase === 'cleared' || sim.phase === 'goal' ? t.hud.cleared : t.hud.left(sim.remaining)));
    $('waveBox').classList.toggle('claim', sim.claim > 0);
    // The arena counts in the middle, and in the lab the corners belong to its panels
    $('waveBox').classList.toggle('middle', !!sim.arena || !!sim.lab);
    this.bosses(sim);
  }

  /** One bar for each boss at the top: how much is left of it */
  private bosses(sim: Sim): void {
    const all: number[] = [];
    for (let i = 0; i < sim.zn; i++) if (isBoss(sim.ztype[i]!) && sim.zhp[i]! > 0) all.push(i);
    const box = $('bosses');
    fill(box, all.map((i) => `<div class="boss">${icon('enemy', ENEMIES[sim.ztype[i]!]!)}<b>${t.enemies[sim.ztype[i]!]}</b><div class="track"><i></i></div></div>`).join(''));
    all.forEach((i, n) => {
      box.children[n]!.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${Math.min(1, Math.max(0, sim.zhp[i]!) / sim.zmax[i]!)})`;
    });
  }

  /** How long the prize of a boss can still be collected, empty when it is not that time */
  private claimText(sim: Sim): string {
    return sim.claim > 0 ? t.hud.claimLeft(Math.ceil(sim.claim)) : '';
  }

  /** What was in the present of a boss, and who has it now */
  award(player: number, id: ItemId): void {
    const e = document.createElement('div');
    e.className = 'award';
    e.innerHTML = `${icon('item', id)}<span>${t.hud.award(colored(player), `<strong>${t.items[id]}</strong>`)}</span>`;
    $('feed').append(e);
    setTimeout(() => e.remove(), 6000);
  }

  /** small: in the middle of a fight, where it must not cover anybody */
  banner(title: string, sub: string, small = false): void {
    const b = $('banner');
    b.classList.toggle('small', small);
    b.innerHTML = `<b>${title}</b><span>${sub}</span>`;
    b.classList.remove('go');
    void b.offsetWidth;
    b.classList.add('go');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => b.classList.remove('go'), 2400);
  }

  /** Who got whom, for a moment. gold: what a player at this screen got for it */
  frag(player: number, by: number, gold: number): void {
    const e = document.createElement('div');
    e.innerHTML = by < 0 ? `${icon('ui', 'dead')}${colored(player)} ${t.arena.out}` : `${colored(by)}${icon('ui', 'swords')}${colored(player)}${gold ? ` <u>+${gold}${icon('thing', 'coin')}</u>` : ''}`;
    $('feed').append(e);
    setTimeout(() => e.remove(), 5000);
  }

  // ── Pause and game over ──────────────────────────────────────────

  pause(entries: readonly string[]): void {
    this.list('pauseList', entries);
  }

  /** Below the title of the pause menu, the settings and the keys. owner: whose menu it is, null if that goes without saying. note: HTML */
  menuHead(owner: number | null, note: string): void {
    const html = `${owner === null ? '' : `<b style="--c:${PLAYER_CSS[owner]}">${t.menu.whose(this.name(owner))}</b>`}${note ? `<span>${note}</span>` : ''}`;
    for (const e of document.querySelectorAll<HTMLElement>('.whose')) fill(e, html);
  }

  /** The confirm buttons of these players and what they do in a pause */
  private continueHint(waiting: readonly LocalPlayer[]): string {
    return [...new Set(waiting.map((l) => l.device.menuLabels[0]))].map(key).concat(t.online.continue).join(' ');
  }

  /** What an open menu says about the online pause, as HTML. pause: null until the server has answered. waiting: players at this screen who could continue */
  pauseNote(pause: Pause | null, own: readonly number[], seats: readonly Seat[], waiting: readonly LocalPlayer[]): string {
    const wait = clock(pause?.wait ?? 0), hint = pause && !pause.wait && waiting.length ? ` ${this.continueHint(waiting)}` : '';
    if (pause && !own.includes(pause.by)) {
      const who = `${t.online.pausedBy(this.name(pause.by))}.`;
      if (pause.countdown) return `${who} ${t.online.closeAndWait}`;
      return pause.wait ? `${who} ${t.online.closeAndWait} ${t.online.continueIn(wait)}` : `${who} ${t.online.closeToContinue}${hint}`;
    }
    if (pause?.countdown) return ''; // the numbers say it all
    const alone = seats.filter((s) => s === 'here' || s === 'remote' || s === 'away').length < 2;
    if (!pause || alone) return t.online.pausedForAll;
    return `${t.online.pausedForAll} ${pause.wait ? t.online.othersIn(wait) : t.online.othersNow}${hint}`;
  }

  /** Above everything else: who has paused the online game, then the countdown for everybody. null: nothing to say. waiting: players at this screen who could continue. start: what begins after the countdown, as HTML */
  hold(pause: Pause | null, waiting: readonly LocalPlayer[] = [], start = ''): void {
    const e = $('hold');
    e.hidden = !pause;
    if (!pause) { document.body.classList.remove('starting'); return; }
    e.classList.toggle('count', pause.countdown > 0);
    document.body.classList.toggle('starting', !!pause.countdown && !!start);
    const who = this.name(pause.by);
    fill(e, pause.countdown ? `<b>${pause.countdown}</b>${start || `<span>${t.online.goesOn}</span>`}` : `<h2 style="--c:${PLAYER_CSS[pause.by]}">${icon('ui', 'pause')}${t.online.pausedBy(who)}</h2>${pause.wait ? `<span>${t.online.hasToContinue(who)}</span><span>${t.online.continueIn(clock(pause.wait))}</span>` : `<button tabindex="-1" data-pad="confirm">${this.continueHint(waiting)}</button>`}`);
  }

  settings(entries: readonly string[], note: string): void {
    text($('settingsNote'), note);
    this.list('settingsList', entries);
  }

  steering(entries: readonly string[], pads: number): void {
    text($('steeringNote'), pads ? '' : t.setup.noPads);
    this.list('steeringList', entries);
  }

  soundMenu(entries: readonly string[]): void {
    this.list('soundList', entries);
    fill($('soundNote'), `${t.sound.credits} ${creditLines().map((line) => `<span>${line}</span>`).join(' ')}`);
  }

  touch(entries: readonly string[]): void {
    this.list('touchList', entries);
  }

  graphics(entries: readonly string[]): void {
    this.list('graphicsList', entries);
  }

  /** The keys of one layout. asking: the action that waits for its new key */
  controls(id: LayoutId, layouts: Layouts, asking: Action | null, before: string, after: readonly string[]): void {
    const rows = actionsOf(DEFAULTS[id]).map((a) => `<span>${t.actions[a]}</span><span>${a === asking ? `<em>${id === 'pad' ? t.settings.pressPad : t.settings.press}</em>` : this.keys(layouts[id][a]!)}</span>`);
    this.list('controlsList', [before, ...rows, ...after]);
    this.set('menuKey', `${t.settings.openMenu}: ${key(this.menuKey(id))}`);
  }

  /** A question before something ends */
  ask(title: string, about: string, entries: readonly string[]): void {
    text($('askTitle'), title);
    text($('askText'), about);
    this.list('askList', entries);
  }

  /** The end of a run, by defeat or at the goal. note: what is being waited for */
  over(sim: Sim, record: boolean, entries: readonly string[], note = ''): void {
    if (sim.arena) { this.finalStanding(sim, entries); return; }
    // Nobody has decided at the goal: it is still no defeat
    const made = sim.phase === 'goal' || (sim.endless && sim.wave === GOAL), summary = (made ? t.over.allWaves : t.over.summary)(sim.wave, clock(sim.time));
    this.set('overText', `${made ? `<h2 class="made">${t.over.made}</h2>` : `<h2>${t.over.title}</h2>`}<p>${record ? t.over.record + summary : summary[0]!.toUpperCase() + summary.slice(1)}</p><p class="difficulty">${t.difficulty.title}: <b>${t.difficulty.names[sim.difficulty]}</b></p>${!made && isPastGoal(sim) ? `<p class="goal">${icon('ui', 'crown')}${t.over.goal(GOAL)}</p>` : ''}${note ? `<p class="waits">${note}</p>` : ''}<table><tr><th></th><th></th><th>${t.over.kills}</th><th>${t.over.damage}</th></tr>${
      sim.players.filter((p) => !p.gone && !opposes(p)).map((p) => `<tr style="--c:${PLAYER_CSS[p.id]}"><td class="who">${icon('character', p.char)}</td><td><b>${name(p)}</b></td><td>${p.kills}</td><td>${num(p.damage, 0)}</td></tr>`).join('')}</table>`);
    this.list('overList', entries);
  }

  /** The end of a match in the arena */
  private finalStanding(sim: Sim, entries: readonly string[]): void {
    const { wins } = sim.arena!, [first] = leaders(sim), head = [t.arena.won, t.over.kills, t.over.damage].map((h) => `<th>${h}</th>`).join('');
    const rows = standing(sim).map((p, i) => `<tr class="${p === first ? 'first' : ''}" style="--c:${PLAYER_CSS[p.id]}"><td class="who">${icon('character', p.char)}</td><td>${i + 1} <b>${name(p)}</b></td><td>${wins[p.id] ?? 0}</td><td>${p.kills}</td><td>${num(p.damage, 0)}</td></tr>`);
    this.set('overText', `<h2 class="champion" style="--c:${PLAYER_CSS[first?.id ?? 0]}">${icon('ui', 'crown')}${first ? t.arena.champion(playerName(first.id)) : ''}</h2><p>${t.arena.after(sim.wave, clock(sim.time))}</p><table><tr><th></th><th></th>${head}</tr>${rows.join('')}</table>`);
    this.list('overList', entries);
  }
}
