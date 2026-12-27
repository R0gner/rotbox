/**
 * The shop between two waves: one column per player at this screen, each with three pages. The offers are calm lines or,
 * turned around, everything about one of them. What an offer says is in offers.ts, in here is what is selected and drawn.
 * Every part of a column has its place and its size, whatever is in it. So nothing moves while somebody goes through the offers.
 */
import { t } from './i18n';
import { SCROLL_SPEED, type Device, type MenuInput } from './input';
import { icon } from './icons';
import { about, statTotal } from './info';
import { softEdge } from './focus';
import { LevelUps } from './levelup';
import { formIcon, nameOf } from './levelwords';
import { byId, clock, coins, fill, key, name, named, num, playerName, renew, roman, roundWinner, sign, text } from './markup';
import { fightsFor, type Wanted } from './measure';
import { allowed, fightsOf, healBox, healed, lockable, needsSlot, offerBox, offerLine, offerPage, reason, target } from './offers';
import { PLAYER_CSS } from './render/renderer';
import { ABILITIES, CHARACTERS, STAT_FLAG, WEAPONS, abilityCooldown, bossesOf, isBossWave, isGood, item, weapon, type AbilityId, type ItemId, type WeaponId } from './sim/content';
import { isExtra } from './sim/arena';
import type { Place } from './sim/learning';
import type { Player, Sim } from './sim/sim';
import type { Source, SourceTally, Tally } from './sim/tally';
import { brief } from './sim/omens';
import { notice } from './omentext';
import { shieldStrength } from './sim/kits/shield';
import { percent, shareOf, statLevel, statTable, weaponPower, type StatRow } from './statinfo';
import type { LocalPlayer } from './ui';
import { weaponValues } from './values';
import { bossNames, words } from './words';

/** Where shop actions go: straight into the local simulation or to the server */
export interface ShopActions {
  buy(pid: number, index: number, slot: 0 | 1): void;
  lock(pid: number, index: number, on: boolean): void;
  heal(pid: number): void;
  level(pid: number, place: Place): void;
  reroll(pid: number): void;
  ready(pid: number, on: boolean): void;
}

const PAGES = ['offers', 'stats', 'round'] as const;
type Page = (typeof PAGES)[number];

/** What one player looks at */
interface View {
  page: Page;
  /** The offers are turned around: everything about the selected one */
  detail: boolean;
  /** Selected offer, or HEAL */
  row: number;
  /** Where a new weapon goes */
  slot: 0 | 1;
  /** Statistics of the whole run instead of the last wave */
  run: boolean;
  /** Offer that was too expensive a moment ago. It says so instead of its price until then. */
  denied: { row: number; until: number } | null;
  /** The offer that a finger has touched last. Only touching the same one again buys it. */
  tapped: number;
  /** The offer that the mouse rests on, and since when */
  over: { row: number; since: number } | null;
  /** The mouse has chosen this one and is on its way to the buttons below: other lines on the way there do not count */
  pinned: boolean;
  /** Milliseconds that the button for ready has been held, null if it is not */
  held: number | null;
}
/** Milliseconds that it says so */
const DENIED = 1600;
const isDenied = (v: View, row: number) => v.denied?.row === row && performance.now() < v.denied.until;
/** Stands for the reroll button where offers are counted */
const REROLL = -1;
/** The same for the button above the offers that heals. It can be selected like one of them. */
const HEAL = -2;

/** Milliseconds that the button for ready has to be held */
const HOLD = 400;
/** One frame counts at most this many of them, so a picture that hangs makes nobody ready */
const HOLD_FRAME = 50;
/** Milliseconds that the mouse rests on an offer before it is selected. On its way across the list it changes nothing. */
const REST = 120;
/** Milliseconds per frame for trying out weapons */
const FIGHTS = 6;
/** Pixels that up and down scroll a page without offers */
const STEP = 60;

export class Shop {
  private views = new Map<number, View>();
  /** What was put into an element last, so that only what is different changes */
  private html = new WeakMap<Element, readonly string[]>();
  /** What was scrolled to last */
  private shown = new Map<number, string>();
  private mouse = { x: -1, y: -1 };
  private readonly levelUps = new LevelUps((k) => this.sound(k));
  constructor(private readonly sound: (k: 'move' | 'ok' | 'no' | 'level' | 'lastLevel') => void) {}

  /** Forget cached HTML after a change of language */
  refresh(): void {
    this.html = new WeakMap();
  }

  /** The window has another size: scrolls to the selected line again */
  resized(): void {
    this.shown.clear();
  }

  /** Another screen is shown */
  leave(): void {
    this.levelUps.stop();
    this.letGo();
  }
  /** Whether going back leads to the offers */
  isElsewhere(pid: number): boolean { const v = this.views.get(pid); return !!v && v.page !== 'offers'; }
  /** Whatever somebody holds down does not count any more */
  letGo(): void {
    for (const v of this.views.values()) v.held = null;
  }

  open(locals: readonly LocalPlayer[]): void {
    this.levelUps.reset();
    this.views = new Map(locals.map((l) => [l.pid, { page: 'offers', detail: false, row: 0, slot: 0, run: false, denied: null, tapped: -1, over: null, pinned: false, held: null }]));
    this.refresh();
    this.shown.clear();
    byId('shopCols').innerHTML = locals.map((l) => `<section class="col" data-p="${l.pid}" style="--c:${PLAYER_CSS[l.pid]}"><header></header><div class="hp"></div><nav></nav><div class="page"></div><div class="change"></div><div class="deal"></div><div class="foot"></div></section>`).join('');
  }

  // ── Input ────────────────────────────────────────────────────────

  input(sim: Sim, pid: number, m: MenuInput, act: ShopActions, ms: number): void {
    const p = sim.players[pid]!, v = this.views.get(pid);
    if (!v) return;
    const { scroll, holding, ...presses } = m;
    if (Object.values(presses).some(Boolean)) this.levelUps.goOn(pid);
    const page = byId('shopCols').querySelector(`[data-p="${pid}"] .page`);
    if (scroll) page?.scrollBy(0, scroll * SCROLL_SPEED);
    this.hold(p, v, m.extra, holding, act, ms);
    const turn = m.page || m.next ? 1 : m.prev ? PAGES.length - 1 : 0;
    if (turn) { this.turn(v, PAGES[(PAGES.indexOf(v.page) + turn) % PAGES.length]!); return; }
    if (m.back) { this.goBack(p, v, act); return; }
    if (m.alt) { this.reroll(sim, p, v, act); return; }
    if (v.page === 'offers') { this.shopping(sim, p, v, m, act); return; }
    if (page && (m.up || m.down)) {
      const before = page.scrollTop;
      page.scrollBy(0, m.down ? STEP : -STEP);
      if (page.scrollTop !== before) this.sound('move');
    }
    if (v.page === 'round' && (m.left || m.right)) this.scope(v, m.right);
  }

  private shopping(sim: Sim, p: Player, v: View, m: MenuInput, act: ShopActions): void {
    if (m.details) { this.flip(v); return; }
    if (m.lock) { this.lock(p, v.row, act); return; }
    if (m.up || m.down) { this.step(p, v, m.down ? 1 : -1, !!sim.arena); return; }
    const o = p.offers[v.row], side = m.right ? 1 : 0;
    if ((m.left || m.right) && o && needsSlot(o, p) && v.slot !== side) { v.slot = side; this.sound('move'); }
    if (m.confirm || m.enter) this.buy(sim, p, v, act);
  }

  /** Being ready takes a moment on purpose, taking it back does not */
  private hold(p: Player, v: View, pressed: boolean, holding: boolean, act: ShopActions, ms: number): void {
    if (pressed) {
      if (p.ready) this.setReady(p, v, false, act);
      else v.held = 0;
      return;
    }
    if (v.held === null) return;
    if (!holding || p.ready) { v.held = null; return; }
    v.held += Math.min(HOLD_FRAME, ms);
    if (v.held >= HOLD) this.setReady(p, v, true, act);
  }
  private setReady(p: Player, v: View, on: boolean, act: ShopActions): void {
    v.held = null;
    this.sound(on ? 'ok' : 'move');
    act.ready(p.id, on);
  }

  /** From the details to the overview, from the other pages to the offers. There it only takes back being ready. */
  private goBack(p: Player, v: View, act: ShopActions): void {
    if (v.page !== 'offers') { this.turn(v, 'offers'); return; }
    if (v.detail) { this.flip(v); return; }
    if (p.ready) this.setReady(p, v, false, act);
  }
  private flip(v: View): void {
    if (v.row === HEAL) { this.sound('no'); return; } // the box says it all
    Object.assign(v, { detail: !v.detail, tapped: -1, over: null });
    this.sound('move');
  }
  private turn(v: View, page: Page): void {
    if (v.page === page) return;
    Object.assign(v, { page, tapped: -1, over: null });
    this.sound('move');
  }
  private scope(v: View, run: boolean): void {
    if (v.run === run) return;
    v.run = run;
    this.sound('move');
  }
  private select(v: View, row: number): void {
    if (v.row !== row) v.slot = 0;
    v.row = row;
  }
  /** Round through the button that heals and the offers, in the details only through these */
  private step(p: Player, v: View, by: number, arena: boolean): void {
    const all = [...(v.detail || arena ? [] : [HEAL]), ...p.offers.keys()], n = all.length;
    if (n < 2) return;
    this.select(v, all[(all.indexOf(v.row) + by + n) % n]!);
    this.sound('move');
  }

  /** The simulation refuses it as well, but only in here somebody says why */
  private afford(p: Player, v: View, price: number, row: number): void {
    v.denied = price > p.money ? { row, until: performance.now() + DENIED } : null;
  }
  private reroll(sim: Sim, p: Player, v: View, act: ShopActions): void {
    if (p.ready || sim.allLocked(p)) { this.sound('no'); return; }
    const price = sim.rerollPrice(p);
    this.afford(p, v, price, REROLL);
    if (price <= p.money) Object.assign(v, { page: 'offers', detail: false, slot: 0, tapped: -1 }); // the new ones have to be seen
    act.reroll(p.id);
  }
  private lock(p: Player, row: number, act: ShopActions): void {
    const o = p.offers[row];
    if (!o || !lockable(p, o)) { this.sound('no'); return; }
    this.sound(o.locked ? 'move' : 'ok');
    act.lock(p.id, row, !o.locked);
  }
  private heal(sim: Sim, p: Player, v: View, act: ShopActions): void {
    if (p.ready) { this.sound('no'); return; }
    this.afford(p, v, p.hp < p.stats.maxHp ? sim.medkitPrice(p) : 0, HEAL);
    act.heal(p.id);
  }
  private buy(sim: Sim, p: Player, v: View, act: ShopActions): void {
    if (v.row === HEAL) { this.heal(sim, p, v, act); return; }
    const o = p.offers[v.row];
    v.tapped = -1;
    if (!o || p.ready) { this.sound('no'); return; }
    this.afford(p, v, !o.sold && allowed(sim, p, o) ? o.price : 0, v.row);
    act.buy(p.id, v.row, target(o, p, v.slot));
  }

  /** finger: nothing rests on an offer before it is touched, so the first tap only shows what it would change */
  click(sim: Sim, place: HTMLElement, act: ShopActions, finger = false): void {
    const at = (name: string) => place.closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    const pid = Number(at('p') ?? -1), p = sim.players[pid], v = this.views.get(pid);
    if (!p || !v) return;
    this.levelUps.goOn(pid);
    const does: Record<string, (value: string) => void> = {
      page: (x) => this.turn(v, x as Page), scope: (x) => this.scope(v, x === 'run'), step: (x) => this.step(p, v, Number(x), !!sim.arena),
      lock: (x) => { this.select(v, Number(x)); Object.assign(v, { tapped: -1, over: null }); this.lock(p, v.row, act); }, heal: () => this.pick(sim, p, v, HEAL, act, finger),
      buy: () => this.buy(sim, p, v, act), details: () => this.flip(v),
      reroll: () => this.reroll(sim, p, v, act), ready: () => this.setReady(p, v, !p.ready, act),
      slot: (x) => { v.slot = x === '1' ? 1 : 0; this.sound('move'); }, row: (x) => this.pick(sim, p, v, Number(x), act, finger),
    };
    for (const [what, run] of Object.entries(does)) {
      const value = at(what);
      if (value !== undefined) { run(value); return; }
    }
  }
  /** A line was clicked or touched */
  private pick(sim: Sim, p: Player, v: View, row: number, act: ShopActions, finger: boolean): void {
    const o = p.offers[row], again = v.tapped === row;
    // What first aid does stands in the box of the overview. A finger wants to see that first.
    if (row === HEAL && finger) Object.assign(v, { page: 'offers', detail: false });
    if (row !== HEAL || !v.detail) this.select(v, row);
    v.over = null;
    if ((!o && row !== HEAL) || p.ready) { this.sound('move'); return; }
    // A new weapon may have two places to go to. The mouse chooses one below and buys it there.
    const asks = !finger && !!o && needsSlot(o, p);
    if (asks) v.pinned = true;
    if (asks || (finger && !again)) { v.tapped = row; this.sound('move'); return; }
    if (row === HEAL) { v.tapped = -1; this.heal(sim, p, v, act); return; }
    this.buy(sim, p, v, act);
  }

  /** Pointing at an offer shows what it would change, because a click already buys it */
  hover(e: MouseEvent): void {
    // A mouse that lies still must not take the selection back when the lines below it change
    if (e.clientX === this.mouse.x && e.clientY === this.mouse.y) return;
    this.mouse = { x: e.clientX, y: e.clientY };
    const at = (name: string) => (e.target as HTMLElement).closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    const v = this.views.get(Number(at('p') ?? -1)), row = at('heal') === undefined ? Number(at('row') ?? -1) : HEAL;
    for (const other of this.views.values()) if (other !== v) other.over = null;
    if (!v) return;
    if (row === -1 || (row === HEAL && (v.detail || v.page !== 'offers'))) {
      v.over = null;
      // The gap between two lines still belongs to the list
      if (!(e.target as HTMLElement).closest('.page')) v.pinned = false;
      return;
    }
    if (!v.pinned && v.over?.row !== row) v.over = { row, since: performance.now() };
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
    this.tryOut(sim, locals);
    locals.forEach((l, i) => {
      const p = sim.players[l.pid], v = this.views.get(l.pid), el = byId('shopCols').children[i] as HTMLElement | undefined;
      if (p && v && el) this.drawColumn(sim, p, l, v, el);
    });
  }

  /** What the weapons do is tried out in fights, a few milliseconds of them per frame: first what somebody looks at, then the rest */
  private tryOut(sim: Sim, locals: readonly LocalPlayer[]): void {
    const now: Wanted[] = [], later: Wanted[] = [];
    for (const { pid } of locals) {
      const p = sim.players[pid], v = this.views.get(pid);
      if (!p || v?.page !== 'offers') continue;
      p.offers.forEach((o, i) => {
        if (i === v.row) { if (o.kind === 'weapon' || v.detail) now.push(...fightsOf(o, p, v.slot)); return; }
        if (o.kind === 'weapon' && !v.detail) later.push(...fightsOf(o, p, 0));
      });
    }
    fightsFor([...now, ...later], FIGHTS);
  }

  /** Puts these pieces into an element, one child each. Only those that are different change, and what is pressed right now stays. True if there were any. */
  private put(e: Element, pieces: readonly string[]): boolean {
    const before = this.html.get(e);
    if (before?.length === pieces.length && pieces.every((x, i) => x === before[i])) return false;
    this.html.set(e, pieces);
    if (before?.length !== pieces.length) { e.innerHTML = pieces.join(''); return true; }
    if (pieces.length < 2) { renew(e, pieces.join('')); return true; }
    pieces.forEach((x, i) => { if (x !== before[i]) renew(e, x, i); });
    return true;
  }

  private drawColumn(sim: Sim, p: Player, { device }: LocalPlayer, v: View, el: HTMLElement): void {
    if (v.over && performance.now() - v.over.since >= REST) { if (v.row !== v.over.row) { this.select(v, v.over.row); this.shown.set(p.id, place(v)); } v.over = null; }
    if (v.row !== HEAL || sim.arena) v.row = Math.max(0, Math.min(v.row, p.offers.length - 1));
    const [header, hp, nav, page, box, acts, foot] = el.children as unknown as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    const shopping = v.page === 'offers', detail = shopping && v.detail, o = p.offers[v.row];
    this.levelUps.watch(p, el, !!sim.arena);

    this.put(header, [`<b>${playerName(p.id)}</b>`, `<strong>${coins(p.money)}</strong>`]);
    hp.classList.toggle('heals', !sim.arena);
    this.put(hp, sim.arena ? [bar(p.hp / p.stats.maxHp), `<span>${t.shop.health(Math.ceil(p.hp), Math.round(p.stats.maxHp))}</span>`] : [healButton(sim, p, v)]);
    hp.firstElementChild!.classList.toggle('cur', shopping && v.row === HEAL);
    this.put(nav, [`${device.kind === 'pad' ? key(device.sign('prev')) : ''}${PAGES.map((x) => `<button tabindex="-1" data-page="${x}" class="${x === v.page ? 'on' : ''}">${t.shop.pages[x]}</button>`).join('')}${key(device.kind === 'pad' ? device.sign('next') : device.pageLabel)}`]);

    el.classList.toggle('ready', p.ready);
    el.classList.toggle('detail', detail);
    const kind = detail ? 'about exact' : v.page;
    if (page.dataset.kind !== kind) { page.dataset.kind = kind; page.className = `page ${kind}`; this.html.delete(page); }
    this.put(page, content(sim, p, v));
    if (shopping && !detail) [...page.children].forEach((e, i) => e.classList.toggle('cur', i === v.row));
    this.scrollTo(p.id, v, page);
    this.put(box, [shopping && !detail ? (v.row === HEAL ? healBox(p) : offerBox(sim, o, p, v.slot)) : detail && device.kind !== 'pad' ? steps(v.row, p.offers.length) : '']);
    box.classList.toggle('steps', detail && device.kind !== 'pad');
    if (!detail) softEdge(box);
    if (detail) softEdge(page);

    this.put(acts, actions(sim, p, v, device));
    this.put(foot, [rerollButton(sim, p, v, device), readyButton(p, device)]);
    foot.querySelector<HTMLElement>('u')?.style.setProperty('transform', `scaleX(${v.held === null ? 0 : Math.min(1, v.held / HOLD).toFixed(3)})`);
  }

  /** Whatever is new to look at begins at the top. The overview goes only as far as the selected line needs. */
  private scrollTo(pid: number, v: View, page: HTMLElement): void {
    const at = place(v);
    if (this.shown.get(pid) === at) return;
    this.shown.set(pid, at);
    if (v.page === 'offers' && !v.detail) page.children[v.row]?.scrollIntoView({ block: 'nearest' });
    else page.scrollTop = 0;
  }
}

function upNext(sim: Sim): string {
  const next = sim.wave + 1;
  if (sim.arena) return isExtra(sim.arena, next) ? t.arena.nextExtra : t.arena.next(next, sim.arena.rounds);
  return isBossWave(next) ? t.shop.nextBoss(bossNames(bossesOf(next))) : t.shop.next(next);
}

const place = (v: View) => `${v.page} ${v.page === 'offers' ? `${v.detail} ${v.row}` : v.run}`;

// ── A column ───────────────────────────────────────────────────────

/** What a page shows, in pieces */
function content(sim: Sim, p: Player, v: View): string[] {
  const o = p.offers[v.row];
  switch (v.page) {
    case 'offers': return v.detail && o ? [offerPage(sim, o, p, v.slot, isDenied(v, v.row), v.row)] : p.offers.map((x, i) => offerLine(sim, x, p, i === v.row ? v.slot : 0, i, isDenied(v, i)));
    case 'stats': return [statPage(sim, p)];
    case 'round': return roundLines(sim, p, v).map((html) => `<div class="line">${html}</div>`);
  }
}

/** One offer further without going back to the overview. A controller has its directions for that. */
const steps = (row: number, all: number) =>
  `<button tabindex="-1" data-step="-1" aria-label="${t.shop.lastOffer}">${icon('ui', 'up')}</button><span>${row + 1} / ${all}</span><button tabindex="-1" data-step="1" aria-label="${t.shop.nextOffer}">${icon('ui', 'down')}</button>`;

const bar = (share: number, look = '') => `<i class="${look}" style="transform:scaleX(${share})"></i>`;
/** First aid is no offer: it is always there, always at this place, and says why it cannot be bought */
function healButton(sim: Sim, p: Player, v: View): string {
  const max = p.stats.maxHp, [now, next] = healed(p), hurt = p.hp < max, price = sim.medkitPrice(p), poor = hurt && price > p.money;
  const why = !hurt ? t.shop.fullHealth : isDenied(v, HEAL) ? t.shop.poor : '';
  return `<button tabindex="-1" data-heal class="${poor ? 'poor' : ''}${hurt ? '' : ' off'}">${hurt ? bar(next / max, 'then') : ''}${bar(p.hp / max)}<b>${hurt ? `<small>${t.shop.heal}</small>${now}${icon('ui', 'right')}${next}` : now} / ${Math.round(max)}</b><strong>${why || coins(price)}</strong></button>`;
}

/** What the most important buttons do with the selected offer. Each has its place, also when there is nothing to do. */
function actions(sim: Sim, p: Player, v: View, device: Device): string[] {
  const button = (does: string, pad: 'confirm' | 'lock' | 'details', label: string, more = '') => `<button tabindex="-1" data-${does} data-pad="${pad}" aria-label="${label}">${key(device.sign(pad))}${more}<span>${label}</span></button>`;
  // The stats need the room. Fingers lock on the line itself.
  const touch = device.kind === 'touch';
  if (v.page !== 'offers') return [];
  const enter = device.enterLabel ? `<span class="also">${key(device.enterLabel)}</span>` : '';
  if (v.row === HEAL) {
    const not = p.ready ? ' ' : p.hp >= p.stats.maxHp ? t.shop.fullHealth : sim.medkitPrice(p) > p.money ? t.shop.poor : '';
    return [not ? `<span>${not}</span>` : button('buy', 'confirm', t.shop.heal, enter), ...(touch ? [] : ['<span></span>']), '<span></span>'];
  }
  const o = p.offers[v.row], lock = lockable(p, o) ? button(`lock="${v.row}"`, 'lock', o!.locked ? t.shop.unlock : t.shop.lock, icon('ui', o!.locked ? 'locked' : 'unlocked')) : '<span></span>';
  const not = !o || p.ready ? ' ' : o.sold ? t.shop.sold : !allowed(sim, p, o) ? reason(p, o) : o.price > p.money ? t.shop.poor : '';
  return [not ? `<span>${not}</span>` : button('buy', 'confirm', t.shop.buy, enter), ...(touch ? [] : [lock]), button('details', 'details', v.detail ? t.hints.overview : t.hints.details)];
}

/** Whoever waits cannot use it, so its key is gone then */
function rerollButton(sim: Sim, p: Player, v: View, device: Device): string {
  if (sim.allLocked(p)) return `<button tabindex="-1" class="row btn off" data-reroll data-pad="alt"><span>${t.shop.allLocked}</span></button>`;
  const price = sim.rerollPrice(p), label = isDenied(v, REROLL) ? `<b>${t.shop.poor}</b>` : `${t.shop.reroll} <b>${coins(price)}</b>`;
  return `<button tabindex="-1" class="row btn ${price > p.money ? 'poor' : ''}" data-reroll data-pad="alt">${p.ready ? '' : key(device.sign('alt'))}<span>${label}</span></button>`;
}
/** It fills up while its key is held. A click or a tap is enough. */
function readyButton(p: Player, device: Device): string {
  const cap = key(device.sign('extra'));
  return `<button tabindex="-1" class="row btn go" data-ready data-pad="extra"><u></u>${cap}<span>${p.ready ? t.shop.waiting : t.shop.ready}</span>${cap && !p.ready ? `<small>${t.shop.hold}</small>` : ''}</button>`;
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
  if (weapon(id).kind === 'tool') {
    // Every tool has values of its own, there is room for the first one
    const v = weaponValues(id, p.stats, shareOf(sim, p)).find((x) => !x.minor);
    return `${start}<b class="blocks">${v ? `${v.label}: ${v.at(tier)}` : ''}</b></div>`;
  }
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

const EXTRA_ICONS = { thorns: icon('item', 'cactus'), barrel: icon('thing', 'barrel'), bloater: icon('enemy', 'bloater'), generator: icon('thing', 'generator') } as const;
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
  const sometimes: [string, number][] = [[T.dodged, s.dodged], [T.lifesteal, s.lifesteal], [T.regen, s.regen], [T.medkit, s.medkit], [T.gathered, s.gathered], [T.downs, s.downs], [T.revived, s.revived]];
  const all = [...always, ...sometimes.filter(([, n]) => n >= 0.5).map(([label, n]): [string, string] => [label, whole(n)])];
  return `<dl>${all.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>`;
}
