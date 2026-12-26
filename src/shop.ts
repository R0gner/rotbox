/** The shop between two waves: one column per player at this screen, each with three pages. */
import { t } from './i18n';
import { SCROLL_SPEED, type Labels, type MenuInput } from './input';
import { icon } from './icons';
import { about, statTotal } from './info';
import { comparable, itemSummary, rowHtml, weaponRows, weaponVerdict } from './compare';
import { LevelUps } from './levelup';
import { formIcon, formName, levelName, nameOf, whatIsNew } from './levelwords';
import { byId, clock, coins, feedText, fill, key, name, named, num, playerName, roman, roundWinner, sign, text } from './markup';
import { PLAYER_CSS } from './render/renderer';
import {
  ABILITIES, CHARACTERS, isGood, item, MAX_ABILITY_TIER, MAX_WEAPON_TIER, MEDKIT_HEAL, RECOIL, medkitShare, STAT_FLAG, WEAPONS, abilityCooldown, abilitySlot, fits, isBossWave, weapon, weaponAt, levelPower, zombieHpScale,
  type AbilityId, type ItemId, type Stats, type WeaponDef, type WeaponId,
} from './sim/content';
import { isExtra } from './sim/arena';
import type { Offer, Player, Sim } from './sim/sim';
import type { Source, SourceTally, Tally } from './sim/tally';
import { helps } from './sim/benefit';
import { brief, tooMuch } from './sim/omens';
import { catches, itemEffects, notice } from './omentext';
import { shieldStrength } from './sim/kits/shield';
import { explain, percent, shareOf, statLevel, statTable, statsWith, weaponPower, type StatRow } from './statinfo';
import type { LocalPlayer } from './ui';
import { growing, weaponValues } from './values';
import { words } from './words';

/** Where shop actions go: straight into the local simulation or to the server */
export interface ShopActions {
  buy(pid: number, index: number, slot: 0 | 1): void;
  reroll(pid: number): void;
  ready(pid: number, on: boolean): void;
}

const PAGES = ['offers', 'stats', 'round'] as const;
type Page = (typeof PAGES)[number];

/**
 * What one player looks at. Below the lines of every page are two more places next to each other: reroll and ready.
 * The page with the stats has no lines, so the selection stays there.
 */
interface View {
  page: Page;
  /** Selected line */
  row: number;
  /** Lines of the page without reroll and ready */
  lines: number;
  /** Where a new weapon goes */
  slot: 0 | 1;
  /** Statistics of the whole run instead of the last wave */
  run: boolean;
  /** Line that was too expensive a moment ago. It says so instead of its price until then. */
  denied: { row: number; until: number } | null;
  /** What a finger has touched last. Only touching the same thing again buys it. */
  tapped: string;
}
/** Milliseconds that it says so */
const DENIED = 1600;
const isDenied = (v: View, row: number) => v.denied?.row === row && performance.now() < v.denied.until;

/** Pixels that up and down scroll a page without lines */
const STEP = 60;
/** Line of the statistics that switches between the wave and the run */
const SCOPE = 0;
/** Stands for the reroll button where lines are counted: its number is another one on every page */
const REROLL = -1;

export class Shop {
  private views = new Map<number, View>();
  private html = new Map<number, string>();
  /** Line that was last scrolled to */
  private shown = new Map<number, string>();
  private mouse = { x: -1, y: -1 };
  private readonly levelUps = new LevelUps((k) => this.sound(k));
  constructor(private readonly sound: (k: 'move' | 'ok' | 'no' | 'level' | 'lastLevel') => void) {}

  /** Forget cached HTML after a change of language */
  refresh(): void {
    this.html.clear();
  }

  /** The window has another size: scrolls to the selected line again */
  resized(): void {
    this.html.clear();
    this.shown.clear();
  }

  /** Another screen is shown */
  leave(): void {
    this.levelUps.stop();
  }

  open(sim: Sim, locals: readonly LocalPlayer[]): void {
    this.levelUps.reset();
    this.views = new Map(locals.map((l) => [l.pid, { page: 'offers', row: first(sim.players[l.pid]), lines: sim.players[l.pid]?.offers.length ?? 0, slot: 0, run: false, denied: null, tapped: '' }]));
    this.html.clear();
    this.shown.clear();
    byId('shopCols').innerHTML = locals.map((l) => `<section class="col" data-p="${l.pid}" style="--c:${PLAYER_CSS[l.pid]}"></section>`).join('');
  }

  // ── Input ────────────────────────────────────────────────────────

  input(sim: Sim, pid: number, m: MenuInput, act: ShopActions): void {
    const p = sim.players[pid]!, v = this.views.get(pid);
    if (!v) return;
    const page = byId('shopCols').querySelector(`[data-p="${pid}"] .page`);
    if (m.scroll) page?.scrollBy(0, m.scroll * SCROLL_SPEED);
    const turn = m.page || m.next ? 1 : m.prev ? PAGES.length - 1 : 0;
    if (turn) { this.turn(v, PAGES[(PAGES.indexOf(v.page) + turn) % PAGES.length]!); return; }
    const confirm = m.confirm || m.enter;
    if (p.ready) {
      if (m.back || (confirm && holdsReady(v))) { act.ready(pid, false); this.sound('move'); return; }
      // Whoever waits can still read, but not shop
      if (v.page === 'offers') return;
    }
    if (v.page === 'stats' && page && (m.up || m.down)) {
      const before = page.scrollTop;
      page.scrollBy(0, m.down ? STEP : -STEP);
      if (page.scrollTop !== before) this.sound('move');
    }
    if (move(v, p, m)) this.sound('move');
    if (confirm) { this.use(sim, p, v, v.slot, act); return; }
    if (m.alt) { this.use(sim, p, v, 1, act); return; }
    if (m.back) { this.goBack(v); return; }
    if (m.extra) { this.turn(v, 'offers'); this.reroll(sim, p, v, act); }
  }

  /** From the other pages to the offers, from there to the ready button */
  private goBack(v: View): void {
    if (v.page === 'offers') v.row = v.lines + 1;
    else this.turn(v, 'offers');
  }

  private turn(v: View, page: Page): void {
    if (v.page === page) return;
    // Without lines it is at reroll or ready, and stays where it was if it was at one of them
    const lines = page === 'stats' ? 0 : Infinity, row = page === 'stats' ? Number(v.row > v.lines) : page === 'offers' ? 1 : 0;
    Object.assign(v, { page, lines, row, slot: 0, tapped: '' });
    this.sound('move');
  }

  /** The simulation refuses it as well, but only in here somebody says why */
  private afford(p: Player, v: View, price: number, row: number): void {
    v.denied = price > p.money ? { row, until: performance.now() + DENIED } : null;
  }
  private reroll(sim: Sim, p: Player, v: View, act: ShopActions): void {
    if (v.page === 'stats' && !p.ready) this.turn(v, 'offers'); // the new ones have to be seen
    this.afford(p, v, sim.rerollPrice(p), REROLL);
    act.reroll(p.id);
  }

  /** Buys or triggers what is selected */
  private use(sim: Sim, p: Player, v: View, slot: 0 | 1, act: ShopActions): void {
    v.tapped = '';
    if (v.row === v.lines) { this.reroll(sim, p, v, act); return; }
    if (v.row > v.lines) { this.sound('ok'); act.ready(p.id, !p.ready); return; }
    if (v.page === 'offers') {
      const o = p.offers[v.row];
      this.afford(p, v, o && !o.sold && allowed(sim, p, o) ? o.price : 0, v.row);
      act.buy(p.id, v.row, slot);
    }
    if (v.page === 'round' && v.row === SCOPE) { v.run = !v.run; this.sound('move'); }
  }

  /** finger: nothing rests on an offer before it is touched, so the first tap only shows what it would change */
  click(sim: Sim, target: HTMLElement, act: ShopActions, finger = false): void {
    const at = (name: string) => target.closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    const pid = Number(at('p') ?? -1), p = sim.players[pid], v = this.views.get(pid);
    if (!p || !v) return;
    const page = at('page'), scope = at('scope'), row = at('row'), slot = at('slot');
    if (page) { this.turn(v, page as Page); return; }
    if (at('buy') !== undefined) { this.use(sim, p, v, v.slot, act); return; }
    if (scope) { v.run = scope === 'run'; v.row = SCOPE; this.sound('move'); return; }
    if (row === undefined) return;
    const r = Number(row), o = v.page === 'offers' ? p.offers[r] : undefined;
    if (p.ready && (v.page === 'offers' || r >= v.lines)) { act.ready(pid, false); return; }
    if (v.row !== r) v.slot = 0;
    v.row = r;
    if (slot !== undefined) v.slot = slot === '1' ? 1 : 0;
    if (finger && o) {
      const now = `${r} ${slot ?? ''}`, again = v.tapped === now;
      v.tapped = now;
      if (!again) { this.sound('move'); return; }
    }
    // A new weapon needs a slot, so the first click only selects. The lines of the other pages have nothing to trigger.
    if (r < v.lines && (!o || (needsSlot(o, p) && slot === undefined))) return;
    this.use(sim, p, v, v.slot, act);
  }

  /** Pointing at an offer shows what it would change, because a click already buys it */
  hover(sim: Sim, e: MouseEvent): void {
    // A mouse that lies still must not take the selection back when the lines below it change
    if (e.clientX === this.mouse.x && e.clientY === this.mouse.y) return;
    this.mouse = { x: e.clientX, y: e.clientY };
    const at = (name: string) => (e.target as HTMLElement).closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    const pid = Number(at('p') ?? -1), v = this.views.get(pid), row = Number(at('row') ?? -1), slot = at('slot');
    if (!v || v.page !== 'offers' || sim.players[pid]?.ready || row < 0 || row >= v.lines) return;
    if (v.row !== row) v.slot = 0;
    v.row = row;
    if (slot !== undefined) v.slot = slot === '1' ? 1 : 0;
    this.shown.set(pid, place(v)); // no scrolling away under the mouse
  }

  // ── Drawing ──────────────────────────────────────────────────────

  draw(sim: Sim, locals: readonly LocalPlayer[], secondsLeft: number): void {
    fill(byId('shopMenu'), icon('ui', 'pause'));
    byId('shopMenu').ariaLabel = t.menu.pause;
    fill(byId('shopTitle'), sim.arena ? roundWinner(sim) : t.shop.title(sim.wave));
    text(byId('shopSub'), `${upNext(sim)}${secondsLeft ? ` · ${t.shop.timeLeft(secondsLeft)}` : ''}`);
    const omens = notice(sim);
    fill(byId('shopOmens'), omens && `<b>${t.omens.next}</b> ${omens}`);
    // The room for it is always there, so the columns stay where they are. A very long one gets smaller letters.
    const letters = byId('shopOmens').textContent!.length;
    byId('shopNews').classList.toggle('long', letters > 150);
    byId('shopNews').classList.toggle('longest', letters > 220);
    byId('shopNews').classList.toggle('none', !!sim.arena);
    // In the arena everybody is on the list, because it is the standing as well
    const others = sim.players.filter((p) => !p.gone && (sim.arena || !locals.some((l) => l.pid === p.id)));
    fill(byId('shopTeam'), others.map((p) => `<span class="${p.ready ? 'ok' : ''}" style="--c:${PLAYER_CSS[p.id]}">${name(p)} ${sim.arena ? `<i>${sim.arena.wins[p.id] ?? 0}${icon('ui', 'crown')}</i> ` : ''}${p.ready ? icon('ui', 'check') : '…'}</span>`).join(''));
    locals.forEach((l, i) => {
      const p = sim.players[l.pid], v = this.views.get(l.pid), el = byId('shopCols').children[i] as HTMLElement | undefined;
      if (p && v && el) this.drawColumn(sim, p, l, v, el);
    });
  }

  private drawColumn(sim: Sim, p: Player, l: LocalPlayer, v: View, el: HTMLElement): void {
    const levelledUp = this.levelUps.watch(p, el, !!sim.arena);
    const html = column(sim, p, l, v);
    if (html === this.html.get(p.id)) return;
    this.html.set(p.id, html);
    if (!levelledUp) this.levelUps.goOn(p.id);
    const at = place(v), before = this.shown.get(p.id) ?? '', top = el.querySelector('.page')?.scrollTop ?? 0;
    this.shown.set(p.id, at);
    el.innerHTML = html;
    el.classList.toggle('ready', p.ready);
    const page = el.querySelector('.page')!;
    // Stay where the player has scrolled to, unless another line was selected
    if (before.startsWith(v.page)) page.scrollTop = top;
    if (at === before) return;
    if (v.row === 0 && v.lines) page.scrollTop = 0; // what stands above the first line, as far as there is room
    el.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
  }
}

function upNext(sim: Sim): string {
  const next = sim.wave + 1;
  if (sim.arena) return isExtra(sim.arena, next) ? t.arena.nextExtra : t.arena.next(next, sim.arena.rounds);
  return isBossWave(next) ? t.shop.nextBoss : t.shop.next(next);
}

const place = (v: View) => `${v.page} ${v.row}`;
/** The first line worth looking at: a medkit is easy to see anyway */
const first = (p: Player | undefined) => (!p || p.offers[0]?.kind === 'medkit' ? 1 : 0);
/** Confirming here takes back being ready */
const holdsReady = (v: View) => v.page === 'offers' || v.row > v.lines;

/** Moves the selection. True if something changed. */
function move(v: View, p: Player, m: MenuInput): boolean {
  const { row, slot, run } = v, reroll = v.lines, ready = v.lines + 1;
  if (m.up && v.lines) v.row = row >= reroll ? reroll - 1 : row ? row - 1 : ready;
  if (m.down && v.lines) v.row = row >= reroll ? 0 : row + 1;
  if (m.left || m.right) sideways(v, p, m.right ? 1 : 0);
  if (v.row !== row) v.slot = 0;
  return v.row !== row || v.slot !== slot || v.run !== run;
}

function sideways(v: View, p: Player, side: 0 | 1): void {
  if (v.row >= v.lines) { v.row = v.lines + side; return; }
  const o = p.offers[v.row];
  if (v.page === 'offers' && o && !o.sold && needsSlot(o, p)) v.slot = side;
  if (v.page === 'round' && v.row === SCOPE) v.run = side === 1;
}

const isNew = (o: Offer, p: Player) => o.kind === 'weapon' && !p.weapons.some((w) => w.id === o.id);
/** Only a weapon that fits into both places has to be asked about */
function needsSlot(o: Offer, p: Player): boolean {
  return o.kind === 'weapon' && isNew(o, p) && fits(p.char, 0, o.id) && fits(p.char, 1, o.id);
}
/** Where it goes: the chosen place, or the only one it fits into */
const target = (o: Offer, p: Player, chosen: 0 | 1): 0 | 1 => (o.kind !== 'weapon' || fits(p.char, chosen, o.id) ? chosen : chosen ? 0 : 1);

// ── A column ───────────────────────────────────────────────────────

const LINES: Record<Page, (sim: Sim, p: Player, v: View) => string[]> = {
  offers: (sim, p, v) => p.offers.map((o, r) => offer(sim, o, p, v, r)),
  stats: () => [],
  round: (sim, p, v) => roundLines(sim, p, v),
};

function column(sim: Sim, p: Player, l: LocalPlayer, v: View): string {
  const { device } = l, shopping = v.page === 'offers', content = LINES[v.page](sim, p, v);
  v.lines = content.length;
  v.row = Math.min(v.row, v.lines + 1);
  const cur = (r: number) => (r === v.row && !(p.ready && shopping) ? 'cur' : ''), price = sim.rerollPrice(p);
  const lines = shopping ? content : content.map((html, r) => `<div class="line ${cur(r)}" data-row="${r}">${html}</div>`);
  return `<header><b>${playerName(p.id)}</b><strong>${coins(p.money)}</strong></header>
    <div class="hp"><i style="transform:scaleX(${p.hp / p.stats.maxHp})"></i><span>${t.shop.health(Math.ceil(p.hp), Math.round(p.stats.maxHp))}</span></div>
    <nav>${device.kind === 'pad' ? key(device.sign('prev')) : ''}${PAGES.map((x) => `<button tabindex="-1" data-page="${x}" class="${x === v.page ? 'on' : ''}">${t.shop.pages[x]}</button>`).join('')}${key(device.kind === 'pad' ? device.sign('next') : device.pageLabel)}</nav>
    <div class="page ${v.page}">${shopping ? loadout(p, device.labels) : ''}${v.page === 'stats' ? statPage(sim, p) : ''}<div class="lines">${lines.join('')}</div></div>
    ${shopping ? details(sim, p, l, v) : ''}
    <div class="foot"><div class="row btn ${price > p.money ? 'poor' : ''} ${cur(v.lines)}" data-row="${v.lines}">${p.ready ? '' : key(device.menuLabels[3])} ${isDenied(v, REROLL) ? `<b>${t.shop.poor}</b>` : `${t.shop.reroll} <b>${coins(price)}</b>`}</div>
    <div class="row btn go ${cur(v.lines + 1)}" data-row="${v.lines + 1}">${p.ready ? t.shop.waiting : t.shop.ready}</div></div>`;
}

function loadout(p: Player, l: Labels): string {
  // A long name is cut off, its tier never
  const cell = (label: string, picture: string, what: string, tier: number, info: string) => `<div${info}>${key(label)}<em>${picture}</em><span>${what}</span>&nbsp;${roman(tier)}</div>`;
  return `<div class="load">${p.weapons.map((w, i) => cell(l[i]!, formIcon(w.id, w.tier), nameOf(w.id), w.tier, about('weapon', w.id, p.id, w.tier))).join('')}${
    p.abilities.map((a, i) => cell(l[i + 2]!, formIcon(a.id, a.tier), nameOf(a.id), a.tier, about('ability', a.id, p.id, a.tier))).join('')}</div>`;
}

// ── Offers ─────────────────────────────────────────────────────────

/** Between two values. A line never starts with it. */
const DOT = '&nbsp;· ';

/** info: marks the card for the info box */
interface Card { icon: string; name: string; tag: string; desc: string; info?: string }

function offer(sim: Sim, o: Offer, p: Player, v: View, r: number): string {
  const selected = r === v.row && !p.ready, c = card(sim, o, p, target(o, p, selected ? v.slot : 0)), { info = '' } = c;
  const useless = !o.sold && !allowed(sim, p, o);
  const cls = ['row', `r${o.kind === 'medkit' ? 0 : o.rarity}`, o.sold && 'sold', useless && 'useless', o.price > p.money && 'poor', selected && 'cur'].filter(Boolean).join(' ');
  return `<div class="${cls}" data-row="${r}"${info}><em>${c.icon}</em><div><strong>${useless ? reason(p, o) : o.sold ? t.shop.sold : isDenied(v, r) ? t.shop.poor : coins(o.price)}</strong><b>${c.name}</b> <small>${c.tag}</small><p>${c.desc}</p>${o.kind === 'weapon' && isNew(o, p) && !o.sold && !useless ? slots(p, o.id, selected ? target(o, p, v.slot) : -1) : ''}</div></div>`;
}

/** The same rules as in Sim.buy */
const allowed = (sim: Sim, p: Player, o: Offer) => helps(p, o) && !(o.kind === 'item' && tooMuch(sim, o.id));
function reason(p: Player, o: Offer): string {
  if (o.kind === 'item' && helps(p, o)) return t.omens.full;
  return o.kind === 'medkit' ? t.shop.fullHealth : t.shop.useless;
}

/** Where a new weapon can go. The lines keep their height whatever is selected, so nothing jumps away from the mouse. */
function slots(p: Player, id: WeaponId, chosen: number): string {
  const slot = (w: { id: WeaponId; tier: number }, i: number) => `<button tabindex="-1" data-slot="${i}" class="${i === chosen ? 'on' : ''}">${i ? '' : icon('ui', 'left')} ${t.shop.replaces(nameOf(w.id))} ${i ? icon('ui', 'right') : ''}</button>`;
  return `<div class="places">${p.weapons.map((w, i) => (fits(p.char, i as 0 | 1, id) ? slot(w, i) : '')).join('')}</div>`;
}

/** What the selected offer would change */
function details(sim: Sim, p: Player, { device }: LocalPlayer, v: View): string {
  const o = p.offers[v.row];
  if (!o || o.sold || p.ready) return '<div class="change"></div>';
  if (!allowed(sim, p, o)) return `<div class="change"><p>${reason(p, o)}</p></div>`;
  const place = needsSlot(o, p) ? `<small>${t.shop.replaces(nameOf(p.weapons[v.slot].id))}</small>` : '';
  const buy = `<button tabindex="-1" class="buy tap-only" data-pad="confirm" data-buy><span>${t.shop.buyNow} ${coins(o.price)}</span>${place}</button>`;
  const enter = device.enterLabel ? ` ${key(device.enterLabel)}` : '';
  return `<div class="change"><div class="what">${change(sim, o, p, target(o, p, v.slot))}</div>${o.price > p.money ? `<p class="neg">${t.shop.poor}</p>` : `<p class="keys-only">${key(device.menuLabels[0])}${enter} ${t.shop.buy}</p>${buy}`}</div>`;
}

/** slot: where a new weapon would go */
function card(sim: Sim, o: Offer, p: Player, slot: 0 | 1): Card {
  switch (o.kind) {
    case 'medkit': return { icon: icon('thing', 'medkit'), ...t.shop.medkit, ...(medkitShare(p.char) < MEDKIT_HEAL && { desc: t.shop.medkitWeak(num(medkitShare(p.char) * 100)) }) };
    case 'item': return {
      icon: icon('item', o.id), name: t.items[o.id], tag: t.rarity[o.rarity]!, desc: itemEffects(o.id, words(!!sim.arena), sim.wave).join(', '), info: about('item', o.id, p.id),
    };
    case 'weapon': return weaponCard(sim, o.id, o.rarity, p, slot);
    case 'ability': return abilityCard(sim, o.id, o.rarity, p);
  }
}

const mods = (id: ItemId) => [...new Set([...Object.keys(item(id).mods), ...Object.keys(item(id).next ?? {})])] as (keyof Stats)[];
/** The tier after buying it: one more than the own one, or the first */
const nextTier = (own: { tier: number } | undefined, most: number) => Math.min(most, own ? own.tier + 1 : 1);
const upgrade = (own: unknown) => (own ? `<span class="pos">${t.shop.upgrade}</span> ` : '');
/** An upgrade says what the next level brings, everything else what the thing is */
const saying = (sim: Sim, own: unknown, id: WeaponId | AbilityId, tier: number, desc: string) => { const news = own ? whatIsNew(id, tier, !!sim.arena) : ''; return `${upgrade(own)}${news ? `<span class="news">${news}</span>` : desc}`; };
/** What the form is called stands in front of the kind, never in place of the name */
const kindOf = (id: WeaponId | AbilityId, tier: number, kind: string) => [formName(id, tier), kind].filter(Boolean).join(' · ');

function weaponCard(sim: Sim, id: WeaponId, rarity: number, p: Player, slot: 0 | 1): Card {
  const d = weapon(id), { desc } = words(!!sim.arena).weapons[id], hit = d.damage * (shareOf(sim, p) ?? 1), own = p.weapons.find((w) => w.id === id), tier = nextTier(own, MAX_WEAPON_TIER);
  const tag = `${kindOf(id, tier, t.shop[d.kind])} · ${t.rarity[rarity]}`, said = saying(sim, own, id, tier, desc), name = own ? levelName(id, tier) : t.weapons[id].name, info = about('weapon', id, p.id, tier, own ? p.weapons.indexOf(own) : slot);
  if (d.kind === 'shield') return { icon: formIcon(id, tier), name, tag, info, desc: `${said} <span class="dim">${shieldText(sim, id, tier, p.stats)}</span>` };
  if (d.kind === 'tool') return { icon: formIcon(id, tier), name, tag, info, desc: `${said} <span class="dim">${toolText(sim, p, id, tier)}</span>` };
  const damage = `${num(hit * levelPower(id, tier), hit < 10 ? 1 : 0)}${(d.pellets ?? 1) > 1 ? `×${d.pellets}` : ''}`;
  const ammo = d.feed ? `${DOT}${feedText(d)}` : '';
  return {
    icon: formIcon(id, tier), name, tag, info,
    desc: `${said} <span class="dim">${t.shop.weaponStats(damage, num(1 / (weaponAt(id, tier).cooldown + (d.draw ?? 0))))}${ammo}${handlingText(d)}</span>`,
  };
}

/** What using it does to the own feet: its weight, and the recoil where it is strong */
const handlingText = (d: WeaponDef) =>
  `${d.move < 1 ? `${DOT}${t.shop.slower(percent(t, (1 - d.move) * 100))}` : ''}${(d.recoil ?? 0) >= RECOIL.heavy ? `${DOT}${t.shop.kicks}` : ''}`;

/** A shield is not measured in damage per second but in what it keeps away */
function shieldText(sim: Sim, id: WeaponId, tier: number, stats: Stats): string {
  const d = weaponAt(id, tier), text = t.shop.shieldStats(num(shieldStrength(id, tier), 0), num((d.arc! * 180) / Math.PI, 0), percent(t, d.move * 100));
  return d.spikes && !sim.arena ? `${text} · ${t.shop.spikes(num(weaponPower(id, tier, stats).hit * zombieHpScale(1), 0))}` : text;
}

/** Every tool has values of its own, the same as in the info box. most: only the first ones, where there is little room */
const toolText = (sim: Sim, p: Player, id: WeaponId, tier: number, most = Infinity): string => weaponValues(id, p.stats, shareOf(sim, p)).filter((v) => !v.minor).slice(0, most).map((v) => `${v.label}: ${v.at(tier)}`).join(DOT);

function abilityCard(sim: Sim, id: AbilityId, rarity: number, p: Player): Card {
  const own = p.abilities.find((a) => a.id === id), tier = nextTier(own, MAX_ABILITY_TIER);
  return {
    icon: formIcon(id, tier), name: levelName(id, tier), info: about('ability', id, p.id, tier), tag: `${kindOf(id, tier, abilitySlot(id) ? t.actions.ability2 : t.actions.ability1)} · ${t.rarity[rarity]}`,
    desc: `${saying(sim, own, id, tier, words(!!sim.arena).abilities[id].desc)} <span class="dim">${[t.shop.cooldown(num(abilityCooldown(id, tier, p.stats.cooldown))), ...growing(id, shareOf(sim, p)).map((v) => `${v.label}:&nbsp;${v.at(tier)}`)].join(DOT)}</span>`,
  };
}

const changeLine = (what: string, now: string, after: string, better: boolean, why = '') =>
  `<div><b>${what}</b> ${now} → <span class="${better ? 'pos' : 'neg'}">${after}</span>${why && `<i>${why}</i>`}</div>`;

/** What buying it would change, now and afterwards */
function change(sim: Sim, o: Offer, p: Player, slot: 0 | 1): string {
  switch (o.kind) {
    case 'medkit': return changeLine(t.shop.medkit.tag, num(Math.ceil(p.hp), 0), num(Math.ceil(Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * medkitShare(p.char))), 0), true);
    case 'item': return itemChange(sim, o.id, p);
    case 'weapon': return weaponChange(sim, o.id, p, slot);
    case 'ability': return abilityChange(sim, o.id, p);
  }
}

function itemChange(sim: Sim, id: ItemId, p: Player): string {
  const stats = statsWith(p.stats, id), after = { stats, abilities: p.abilities }, said = words(!!sim.arena);
  // What only lasts for a wave is no gain for good, its lines say so
  const sum = sim.arena || item(id).next ? '' : itemSummary(id, p), overall = sum && `<p class="verdict"><small>${t.shop.compare.overall}</small> ${sum}</p>`;
  // More health in percent shows up as more health
  return overall + mods(id).map((k) => (k === 'bulk' ? 'maxHp' : k)).map((k) => {
    const only = item(id).next?.[k] ? `${said.omens.next} ` : '';
    const why = only + explain(said, k, after, sim.wave, !!sim.arena);
    if (STAT_FLAG.has(k)) return `<div><b class="pos">${said.stats[k]}</b><i>${why}</i></div>`;
    return changeLine(said.stats[k], statTotal(k, p.stats[k]), statTotal(k, stats[k]), isGood(k, stats[k] - p.stats[k]), why);
  }).join('') + (sim.arena ? '' : catches(id, sim.wave));
}

function weaponChange(sim: Sim, id: WeaponId, p: Player, slot: 0 | 1): string {
  const through = shareOf(sim, p), own = p.weapons.find((w) => w.id === id), old = own ?? p.weapons[slot];
  if (weapon(id).kind === 'shield') {
    const before = shieldStrength(old.id, old.tier), after = shieldStrength(id, nextTier(own, MAX_WEAPON_TIER));
    return changeLine(t.shop.shieldStrength, `${num(before, 0)}${own ? '' : ` (${nameOf(old.id)})`}`, num(after, 0), after >= before);
  }
  // Nothing else fits into its place, so it is always compared with itself
  if (weapon(id).kind === 'tool') {
    const from = own?.tier ?? 1, to = nextTier(own, MAX_WEAPON_TIER);
    return weaponValues(id, p.stats, through).filter((v) => v.at(from) !== v.at(to) && !v.minor).map((v) => changeLine(v.label, v.at(from), v.at(to), true)).join('');
  }
  const next = { id, tier: nextTier(own, MAX_WEAPON_TIER) }, left = p.weapons[p.weapons[0] === old ? 1 : 0];
  if (!comparable(old, next)) return '';
  const { text: said, mood } = weaponVerdict(old, next, left, p.stats, through), than = own ? '' : `<small>${t.shop.compare.than(nameOf(old.id))}</small>`;
  return `<p class="verdict ${mood}">${said}${than && ` ${than}`}</p><dl class="versus">${weaponRows(old, next, p.stats, through).map((r) => `<dt>${r.label}</dt><dd>${rowHtml(r)}</dd>`).join('')}</dl>`;
}

/** The cooldown and everything else that the next level changes */
function abilityChange(sim: Sim, id: AbilityId, p: Player): string {
  const own = p.abilities.find((a) => a.id === id), old = own ?? p.abilities[abilitySlot(id)];
  const now = abilityCooldown(old.id, old.tier, p.stats.cooldown), next = abilityCooldown(id, nextTier(own, MAX_ABILITY_TIER), p.stats.cooldown);
  const show = (s: number) => t.shop.seconds(num(s));
  const cooldown = changeLine(t.shop.cooldownName, `${show(now)}${own ? '' : ` (${nameOf(old.id)})`}`, show(next), next <= now);
  // Two different abilities have little to compare, a better one of the same has
  const to = nextTier(own, MAX_ABILITY_TIER);
  return own ? cooldown + growing(id, shareOf(sim, p)).filter((v) => v.at(own.tier) !== v.at(to)).map((v) => changeLine(v.label, v.at(own.tier), v.at(to), !v.raw || v.raw(to) >= v.raw(own.tier))).join('') : cooldown;
}

// ── Own stats ──────────────────────────────────────────────────────

/** Every stat in one table, below it the gear. Nothing in here can be chosen, the info box explains each line. */
function statPage(sim: Sim, p: Player): string {
  const T = t.shop.table, { stats: names, omens } = words(!!sim.arena), head = `<div class="top"><span>${T.stat}</span><span>${T.base}</span><span>${T.change}</span><span>${T.total}</span></div>`;
  const groups = statTable(p).map((rows) => `<div class="group">${rows.map((r) => statLine(p, r, names)).join('')}</div>`);
  // The second head is for the second half, where there is room for two next to each other
  return `<div class="sheet" data-look>${head}${head}${groups.join('')}
    <div class="top arms"><span>${T.weapons}</span><span>${T.hit}</span><span>${T.rate}</span><span>${T.dps}</span></div>${p.weapons.map((w) => weaponLine(sim, p, w)).join('')}
    <div class="top skills"><span>${T.abilities}</span><span>${T.cooldown}</span></div><div class="skills">${p.abilities.map((a) => abilityLine(p, a)).join('')}</div>
    <div class="items">${belongings(p, omens.brief)}</div></div>`;
}

function statLine(p: Player, { stat: k, base, change }: StatRow, names: typeof t.stats): string {
  const flag = STAT_FLAG.has(k), name = (t.statsShort as Partial<typeof t.stats>)[k] ?? names[k];
  // What ends with the wave looks different, the items below say it in words and the info box from what it comes
  const passes = (Object.keys(p.fresh) as ItemId[]).some((id) => brief(p, id, k));
  const changed = change ? `<i class="${isGood(k, change) ? 'pos' : 'neg'}${passes ? ' brief' : ''}">${flag ? icon('ui', 'check') : sign(k, change)}</i>` : '<i class="none">–</i>';
  return `<div class="value ${change ? 'changed' : ''}"${about('stat', k, p.id)}><span>${name}</span><span>${flag ? statTotal(k, base) : statLevel(t, k, base)}</span>${changed}<b>${statTotal(k, p.stats[k])}</b></div>`;
}

/** A long name is cut off, its tier never */
const thingName = (picture: string, what: string, tier: number) => `<span class="thing">${picture}<span>${what}</span>&nbsp;${roman(tier)}</span>`;

function weaponLine(sim: Sim, p: Player, { id, tier }: Player['weapons'][number]): string {
  const start = `<div class="arm"${about('weapon', id, p.id, tier)}>${thingName(formIcon(id, tier), nameOf(id), tier)}`;
  if (weapon(id).kind === 'shield') return `${start}<b class="blocks">${t.shop.blocks(num(shieldStrength(id, tier), 0))}</b></div>`;
  if (weapon(id).kind === 'tool') return `${start}<b class="blocks">${toolText(sim, p, id, tier, 1)}</b></div>`;
  const { hit, pellets, rate, dps } = weaponPower(id, tier, p.stats, shareOf(sim, p));
  return `${start}<span>${num(hit)}${pellets > 1 ? `×${pellets}` : ''}</span><span>${num(rate)}</span><b>${num(dps, 0)}</b></div>`;
}

const abilityLine = (p: Player, { id, tier }: Player['abilities'][number]) =>
  `<div${about('ability', id, p.id, tier)}>${thingName(formIcon(id, tier), nameOf(id), tier)}<b>${t.shop.seconds(num(abilityCooldown(id, tier, p.stats.cooldown)))}</b></div>`;

/** The passive and the items as pictures only. Their names are in the info box and for screen readers. */
function belongings(p: Player, forNow: string): string {
  const { passive } = CHARACTERS[p.char], picture = (info: string, name: string, html: string) => `<span role="img" aria-label="${name}"${info}>${html}</span>`;
  const items = (Object.entries(p.items) as [ItemId, number][]).filter(([, n]) => n > 0).map(([id, n]) => {
    const count = n > 1 ? ` ×${n}` : '';
    return picture(about('item', id, p.id), `${t.items[id]}${count}`, `${icon('item', id)}${count && `<small>×${n}</small>`}${item(id).next && p.fresh[id] ? `<small class="brief">${forNow}</small>` : ''}`);
  });
  return [picture(about('passive', passive, p.id), t.passives[passive].name, icon('passive', passive)), ...items].join('');
}

// ── Statistics ─────────────────────────────────────────────────────

const EXTRA_ICONS = { thorns: icon('item', 'cactus'), barrel: icon('thing', 'barrel'), bloater: icon('enemy', 'bloater') } as const;
const isWeapon = (s: Source): s is WeaponId => Object.hasOwn(WEAPONS, s);
const isAbility = (s: Source): s is AbilityId => Object.hasOwn(ABILITIES, s);

function sourceName(s: Source, pid: number): string {
  if (isWeapon(s)) return named(icon('weapon', s), t.weapons[s].name, about('weapon', s, pid));
  if (isAbility(s)) return named(icon('ability', s), t.abilities[s].name, about('ability', s, pid));
  return named(EXTRA_ICONS[s], t.tally.sources[s]);
}

const isShield = (s: Source) => isWeapon(s) && weapon(s).kind === 'shield';

function usesOf(s: Source, n: string): string {
  if (!isWeapon(s)) return t.tally.used(n);
  if (isShield(s)) return t.tally.blocks(n);
  if (weapon(s).kind === 'tool') return t.tally.used(n);
  return weapon(s).kind === 'melee' ? t.tally.swings(n) : t.tally.shots(n);
}

function roundLines(sim: Sim, p: Player, v: View): string[] {
  const s = v.run ? p.total : p.last, said = words(!!sim.arena).tally, all = Object.entries(s.by) as [Source, SourceTally][];
  const rows = all.filter(([id, r]) => r.damage > 0 || (isWeapon(id) && r.uses > 0)).sort(([, a], [, b]) => b.damage - a.damage);
  const sum = rows.reduce((n, [, r]) => n + r.damage, 0), kills = rows.reduce((n, [, r]) => n + r.kills, 0), most = rows[0]?.[1].damage || 1;
  const scope = (id: string, label: string, on: boolean) => `<button tabindex="-1" data-scope="${id}" class="${on ? 'on' : ''}">${label}</button>`;
  const big = (value: string, label: string) => `<div><b>${value}</b>${label}</div>`;
  return [
    `<div class="scope">${scope('wave', `${icon('ui', 'left')} ${said.wave(sim.wave)}`, !v.run)}${scope('run', `${said.run} ${icon('ui', 'right')}`, v.run)}</div>
    <div class="big">${big(num(sum, 0), t.tally.damage)}${big(num(kills, 0), t.tally.kills)}${big(num(s.alive ? sum / s.alive : 0), t.tally.dps)}</div>${rows.length ? '' : `<p>${t.tally.nothing}</p>`}`,
    ...rows.map(([id, r]) => sourceLine(p.id, id, r, sum ? r.damage / sum : 0, r.damage / most)),
    facts(s),
  ];
}

function sourceLine(pid: number, id: Source, r: SourceTally, share: number, bar: number): string {
  const more = [t.tally.killed(num(r.kills, 0)), r.uses && usesOf(id, num(r.uses, 0)), r.tries && !isShield(id) && t.tally.hitRate(percent(t, (r.hits / r.tries) * 100)), isShield(id) && r.hits && t.tally.blocked(num(r.hits, 0))].filter(Boolean).join(' · ');
  return `<div class="top"><b>${sourceName(id, pid)}</b><strong>${num(r.damage, 0)}</strong><u>${percent(t, share * 100)}</u></div>
    <div class="share"><i style="width:${(bar * 100).toFixed(1)}%"></i></div><p>${more}</p>`;
}

function facts(s: Tally): string {
  const T = t.tally, whole = (n: number) => num(n, 0);
  const always: [string, string][] = [
    [T.taken, T.takenValue(whole(s.taken), whole(s.hurt))], [T.crits, whole(s.crits)], [T.biggest, whole(s.biggest)], [T.coins, whole(s.coins)],
    [T.alive, T.aliveValue(clock(s.alive), clock(s.time))],
  ];
  const sometimes: [string, number][] = [[T.dodged, s.dodged], [T.lifesteal, s.lifesteal], [T.regen, s.regen], [T.medkit, s.medkit], [T.downs, s.downs], [T.revived, s.revived]];
  const all = [...always, ...sometimes.filter(([, n]) => n >= 0.5).map(([label, n]): [string, string] => [label, whole(n)])];
  return `<dl>${all.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>`;
}
