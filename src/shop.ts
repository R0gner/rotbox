/**
 * The shop between two waves: one column per player at this screen, each with three pages. The offers are calm lines or,
 * turned around, everything about one of them. Next to them is the gear, always in view, where levels are bought. A new weapon
 * asks before it takes the place of an old one. What an offer says is in offers.ts, what the gear says in gear.ts, in here is what is selected and drawn.
 * Every part of a column has its place and its size, whatever is in it. So nothing moves while somebody goes through the offers.
 */
import { t } from './i18n';
import { SCROLL_SPEED, type Device, type MenuInput } from './input';
import { planOf } from './fieldplan';
import { icon } from './icons';
import { about, statTotal } from './info';
import { fillUp, Hold, HOLD, HOLD_BAR, holdKey, nudge } from './hold';
import { softEdge, step as nextTo, type Direction, type Stop } from './focus';
import { choosePage, exactOwn, fightsOfOwn, gearPanel, mustChoose, owned, ownName, ownPage, refuses, stepsOf, swapPage } from './gear';
import { LevelUps } from './levelup';
import { byId, clock, coins, fill, key, LONG, name, named, num, playerName, priceFor, renew, roundWinner, sign, text } from './markup';
import { fightsFor, type Wanted } from './measure';
import { allowed, exactHeal, exactOffer, fightsOf, healPage, healed, lockable, needsSlot, offerLine, offerPage, reason, target } from './offers';
import { PLAYER_CSS } from './colors';
import { ABILITIES, STAT_FLAG, WEAPONS, bossesOf, isBossWave, isGood, weapon, type AbilityId, type ItemId, type WeaponId } from './sim/content';
import { isExtra } from './sim/arena';
import { gearAt, levelPrice, type Place } from './sim/learning';
import type { Player, Sim } from './sim/sim';
import type { Source, SourceTally, Tally } from './sim/tally';
import { brief } from './sim/omens';
import { notice } from './omentext';
import { percent, statLevel, statTable, type StatRow } from './statinfo';
import type { LocalPlayer } from './ui';
import { bossNames, words } from './words';
import { purse } from './purse';

/** Where shop actions go: straight into the local simulation or to the server */
export interface ShopActions {
  buy(pid: number, index: number, slot: 0 | 1): void;
  lock(pid: number, index: number, on: boolean): void;
  heal(pid: number): void;
  /** rung: which of two, see levelUp() of the simulation */
  level(pid: number, place: Place, rung?: number): void;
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
  /** Selected offer, HEAL, or something of the gear, see OWN */
  row: number;
  /** What was selected last among the offers and in the gear: the way there leads to it again */
  last: number;
  own: number;
  /** The question is open whether the selected weapon may take the place of an old one, or what the next level is to be. Nothing is paid before the answer. */
  asks: boolean;
  /** Which one makes way, or which of two levels it is. null: nobody has chosen yet. Then the one it is most like makes way, but of two levels none is bought. */
  slot: 0 | 1 | null;
  /** The whole text and the numbers of the two levels instead of their pictures */
  exact: boolean;
  /** Statistics of the whole run instead of the last wave */
  run: boolean;
  /** Offer that was too expensive a moment ago. It says so instead of its price until then. */
  denied: { row: number; until: number } | null;
  /** The offer that a finger has touched last. Only touching the same one again buys it. */
  tapped: number;
  /** The offer that the mouse rests on, and since when */
  over: { row: number; since: number } | null;
  /** The button for ready, as long as it is held */
  held: Hold | null;
}
/** Milliseconds that it says so */
const DENIED = 1600;
const isDenied = (v: View, row: number) => v.denied?.row === row && performance.now() < v.denied.until;
/** Nothing was tapped, and the mouse is on nothing */
const NOTHING = -3;
/** Stands for the reroll button where offers are counted */
const REROLL = -1;
/** The same for the button above the offers that heals. It can be selected like one of them. */
const HEAL = -2;
/** This and everything below: the gear, in the order of owned() */
const OWN = -10;
const rowOf = (at: number) => OWN - at;
/** Which of the gear is selected, -1 if it is something else */
const ownAt = (row: number) => (row <= OWN ? OWN - row : -1);
/** So many of them have levels, the others can only be read about */
const LEVELLED = 4;
/** The offers next to the gear need this much room, for one and for two players. Otherwise the gear is small, below them. */
const WIDE = [900, 1180], HIGH = 521;
/** The exact values of whatever is selected stand below the offers from this height on, or next to them for one player in a window this wide */
const TALL = 900, SOLO = 1300, NARROWEST = 250;
/** From this height on the gear is a list of lines, below it is a row of tiles */
const LINES = 700;

/** So many milliseconds after the shop has opened new offers cannot be bought with a button: it is the one that was firing just now */
const FIRED = 600;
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
  private openedAt = -Infinity;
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
  isElsewhere(pid: number): boolean { const v = this.views.get(pid); return !!v && (v.page !== 'offers' || (v.row <= OWN && !v.detail && !v.asks)); }
  /** Whether going back does something here, otherwise Escape opens the menu */
  goesBack(pid: number): boolean { const v = this.views.get(pid); return !!v && (v.page !== 'offers' || v.row <= OWN || v.detail || v.asks); }
  /** Whether the button for details has something to turn to, see shopping() and answer() */
  hasDetails(pid: number): boolean { const v = this.views.get(pid); return !!v && v.page === 'offers' && (!v.asks || v.row <= OWN); }
  /** Whatever somebody holds down does not count any more */
  letGo(): void {
    for (const v of this.views.values()) v.held = null;
  }

  open(locals: readonly LocalPlayer[]): void {
    this.levelUps.reset();
    this.openedAt = performance.now();
    this.views = new Map(locals.map((l) => [l.pid, { page: 'offers', detail: false, row: 0, last: 0, own: 0, asks: false, slot: null, exact: false, run: false, denied: null, tapped: NOTHING, over: null, held: null }]));
    this.refresh();
    this.shown.clear();
    byId('shopCols').innerHTML = locals.map((l) => `<section class="col" data-p="${l.pid}" style="--c:${PLAYER_CSS[l.pid]}"><header class="owner"></header><div class="hp"></div><nav class="tabs"></nav><div class="page"></div><div class="peek"></div><div class="steps"></div><div class="arsenal"></div><div class="deal"></div><div class="foot"></div></section>`).join('');
  }

  // ── Input ────────────────────────────────────────────────────────

  input(sim: Sim, pid: number, m: MenuInput, act: ShopActions, ms: number): void {
    const p = sim.players[pid]!, v = this.views.get(pid);
    if (!v) return;
    const { scroll, holding, confirming, asking, ...presses } = m;
    if (Object.values(presses).some(Boolean)) this.levelUps.goOn(pid);
    const column = byId('shopCols').querySelector(`[data-p="${pid}"]`), page = column?.querySelector(column.matches('.peeks') ? '.peek' : '.page') ?? null;
    if (scroll) page?.scrollBy(0, scroll * SCROLL_SPEED);
    this.hold(p, v, m.extra, holding, act, ms);
    const turn = m.page || m.next ? 1 : m.prev ? PAGES.length - 1 : 0;
    if (v.asks) { if (!turn) { this.answer(sim, p, v, m, act, page); return; } v.asks = false; }
    if (turn) { this.turn(v, PAGES[(PAGES.indexOf(v.page) + turn) % PAGES.length]!); return; }
    if (m.back) { this.goBack(v); return; }
    if (m.alt) { if (performance.now() - this.openedAt > FIRED) this.reroll(sim, p, v, act); return; }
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
    const way = (['up', 'down', 'left', 'right'] as const).find((d) => m[d]);
    if (way) { this.go(p, v, way, !!sim.arena); return; }
    if (m.confirm || m.enter) this.buy(sim, p, v, act);
  }
  /** Down and up go once round through everything, see step(). Left and right are a short cut to the gear and back, and to what stands side by side in there. */
  private go(p: Player, v: View, way: Direction, arena: boolean): void {
    if (way === 'up' || way === 'down') { this.step(p, v, way === 'down' ? 1 : -1, arena); return; }
    const at = ownAt(v.row), all = v.detail ? [] : this.tiles(p);
    if (at < 0) {
      const last = Math.min(v.own, owned(p).length - 1), there = v.detail || all.some((e) => gearOf(e) === last) ? last : all[0] && gearOf(all[0]);
      if (way === 'right' && there !== undefined) this.choose(v, rowOf(there));
      return;
    }
    const stops = all.map((e): Stop => ({ rect: e.getBoundingClientRect(), scroller: -1, seen: true })), from = stops[all.findIndex((e) => gearOf(e) === at)], next = from ? nextTo(from, stops, way) : -1;
    if (next >= 0) { this.choose(v, rowOf(gearOf(all[next]!))); return; }
    if (way === 'left') this.toOffers(v);
  }
  /** What of the gear is on the screen. Where there is no room for the items only the details show them. */
  private tiles(p: Player): HTMLElement[] {
    return [...byId('shopCols').querySelectorAll<HTMLElement>(`[data-p="${p.id}"] .arsenal [data-gear]`)].filter((e) => e.checkVisibility());
  }
  private choose(v: View, row: number): void {
    this.select(v, row);
    this.sound('move');
  }
  private toOffers(v: View): void { this.choose(v, v.last); }

  /** The question is open: left and right say which weapon goes, up and down read on */
  private answer(sim: Sim, p: Player, v: View, m: MenuInput, act: ShopActions, page: Element | null): void {
    if (m.back) { this.keep(v); return; }
    if (m.details && v.row <= OWN) { this.lookCloser(v); return; }
    const side = m.right ? 1 : 0;
    if ((m.left || m.right) && this.mayChoose(p, v) && chosenAt(p, v) !== side) { v.slot = side; this.sound('move'); }
    if (m.up || m.down) page?.scrollBy(0, m.down ? STEP : -STEP);
    if (m.confirm || m.enter) this.swap(sim, p, v, act);
  }
  private mayChoose(p: Player, v: View): boolean { const o = p.offers[v.row]; return v.row <= OWN || (!!o && needsSlot(o, p)); }
  private keep(v: View): void {
    Object.assign(v, { asks: false, slot: null, tapped: NOTHING });
    this.sound('move');
  }
  private swap(sim: Sim, p: Player, v: View, act: ShopActions): void {
    const o = p.offers[v.row], at = ownAt(v.row);
    if (at >= 0) { this.take(sim, p, v, at as Place, act); return; }
    if (o?.kind !== 'weapon' || o.sold || p.ready || !allowed(sim, p, o)) { this.sound('no'); return; }
    this.afford(p, v, o.price, v.row);
    act.buy(p.id, v.row, target(o, p, v.slot));
    if (o.price <= p.money || o.sold) Object.assign(v, { asks: false, slot: null, tapped: NOTHING });
  }

  /** One of two levels. It stays for the whole run, so nothing happens before one of them is chosen. */
  private take(sim: Sim, p: Player, v: View, at: Place, act: ShopActions): void {
    const g = gearAt(p, at), step = v.slot === null ? undefined : stepsOf(sim, g)[v.slot];
    if (!step || p.ready || step.price > p.money) { this.sound('no'); return; }
    act.level(p.id, at, step.rung);
    Object.assign(v, { asks: false, slot: null, tapped: NOTHING });
  }

  /** Being ready takes a moment on purpose, taking it back does not */
  private hold(p: Player, v: View, pressed: boolean, holding: boolean, act: ShopActions, ms: number): void {
    if (pressed) {
      if (p.ready) this.setReady(p, v, false, act);
      else v.held = new Hold(HOLD.own);
      return;
    }
    if (v.held === null) return;
    if (p.ready) { v.held = null; return; }
    switch (v.held.step(holding, ms)) {
      case 'done': this.setReady(p, v, true, act); break;
      case 'short':
        v.held = null;
        nudge(byId('shopCols').querySelector(`[data-p="${p.id}"] [data-ready]`));
    }
  }
  private setReady(p: Player, v: View, on: boolean, act: ShopActions): void {
    v.held = null;
    v.asks = false;
    this.sound(on ? 'ok' : 'move');
    act.ready(p.id, on);
  }

  /** From the details to the overview, from the other pages to the offers. There it does nothing: whoever is ready stays ready. */
  private goBack(v: View): void {
    if (v.page !== 'offers') { this.turn(v, 'offers'); return; }
    if (v.detail) { this.flip(v); return; }
    if (v.row <= OWN) this.toOffers(v);
  }
  /** Between the two pictures and everything about them */
  private lookCloser(v: View): void {
    v.exact = !v.exact;
    this.sound('move');
  }
  private flip(v: View): void {
    if (v.asks) { this.lookCloser(v); return; }
    Object.assign(v, { detail: !v.detail, tapped: NOTHING, over: null });
    this.sound('move');
  }
  private turn(v: View, page: Page): void {
    if (v.page === page) return;
    Object.assign(v, { page, asks: false, tapped: NOTHING, over: null });
    this.sound('move');
  }
  private scope(v: View, run: boolean): void {
    if (v.run === run) return;
    v.run = run;
    this.sound('move');
  }
  private select(v: View, row: number): void {
    if (v.row !== row) v.slot = null;
    if (row > OWN) v.last = row;
    else v.own = ownAt(row);
    v.row = row;
  }
  /** One round from top to bottom, as everything stands there: first aid, the offers, the gear, and from its end to first aid again */
  private step(p: Player, v: View, by: number, arena: boolean): void {
    const seen = v.detail ? null : new Set(this.tiles(p).map(gearOf)), all = roundOf(p, arena).filter((row) => ownAt(row) < 0 || !seen || seen.has(ownAt(row))), n = all.length;
    if (n < 2) return;
    this.choose(v, all[(all.indexOf(v.row) + by + n) % n]!);
  }

  /** The simulation refuses it as well, but only in here somebody says why */
  private afford(p: Player, v: View, price: number, row: number): void {
    v.denied = price > p.money ? { row, until: performance.now() + DENIED } : null;
  }
  private reroll(sim: Sim, p: Player, v: View, act: ShopActions): void {
    if (p.ready || sim.allLocked(p)) { this.sound('no'); return; }
    const price = sim.rerollPrice(p);
    this.afford(p, v, price, REROLL);
    if (price <= p.money) { this.select(v, Math.max(0, v.last)); Object.assign(v, { page: 'offers', detail: false, slot: null, tapped: NOTHING }); } // the new ones have to be seen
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
    if (v.row <= OWN) { this.improve(sim, p, v, act); return; }
    const o = p.offers[v.row];
    v.tapped = NOTHING;
    if (!o || p.ready) { this.sound('no'); return; }
    // A weapon goes for another one: that is asked first, also of whoever can only look
    if (o.kind === 'weapon' && !o.sold && allowed(sim, p, o)) { v.asks = true; this.sound('move'); return; }
    this.afford(p, v, !o.sold && allowed(sim, p, o) ? o.price : 0, v.row);
    act.buy(p.id, v.row, 0);
  }
  /** The next level of something of the gear */
  private improve(sim: Sim, p: Player, v: View, act: ShopActions): void {
    const at = ownAt(v.row);
    v.tapped = NOTHING;
    if (p.ready || at >= LEVELLED) { this.sound('no'); return; }
    const g = gearAt(p, at as Place), why = refuses(sim, p, g);
    if (mustChoose(sim, g)) { Object.assign(v, { asks: true, slot: null, exact: false }); this.sound('move'); return; }
    this.afford(p, v, why === t.shop.poor ? levelPrice(sim, g) : 0, v.row);
    act.level(p.id, at as Place);
  }

  /** finger: nothing rests on an offer before it is touched, so the first tap only shows what it would change */
  click(sim: Sim, place: HTMLElement, act: ShopActions, finger = false): void {
    const at = (name: string) => place.closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    const pid = Number(at('p') ?? -1), p = sim.players[pid], v = this.views.get(pid);
    if (!p || !v) return;
    this.levelUps.goOn(pid);
    const does: Record<string, (value: string) => void> = {
      page: (x) => this.turn(v, x as Page), scope: (x) => this.scope(v, x === 'run'), step: (x) => this.step(p, v, Number(x), !!sim.arena),
      lock: (x) => { this.select(v, Number(x)); Object.assign(v, { tapped: NOTHING, over: null }); this.lock(p, v.row, act); }, heal: () => this.pick(sim, p, v, HEAL, act, finger),
      gear: (x) => this.pick(sim, p, v, rowOf(Number(x)), act, finger), keep: () => this.keep(v), swap: () => this.swap(sim, p, v, act),
      buy: () => this.buy(sim, p, v, act), details: () => this.flip(v),
      reroll: () => this.reroll(sim, p, v, act), ready: () => this.setReady(p, v, !p.ready, act),
      slot: (x) => this.point(sim, p, v, x === '1' ? 1 : 0, act, finger), row: (x) => this.pick(sim, p, v, Number(x), act, finger),
    };
    for (const [what, run] of Object.entries(does)) {
      const value = at(what);
      if (value !== undefined) { run(value); return; }
    }
  }
  /** One of the two in the question. A weapon that makes way is only chosen, a level is bought like an offer: with a click, or when a finger touches it again. */
  private point(sim: Sim, p: Player, v: View, side: 0 | 1, act: ShopActions, finger: boolean): void {
    const again = v.slot === side;
    v.slot = side;
    if (v.row <= OWN && (again || !finger)) { this.swap(sim, p, v, act); return; }
    this.sound('move');
  }
  /** A line was clicked or touched. A finger wants to see first what it does. */
  private pick(sim: Sim, p: Player, v: View, row: number, act: ShopActions, finger: boolean): void {
    const again = v.tapped === row;
    if (row === HEAL && finger) Object.assign(v, { page: 'offers', detail: false });
    if (row !== HEAL || !v.detail) this.select(v, row);
    Object.assign(v, { over: null, asks: false, ...(row <= OWN && { page: 'offers' }) });
    if ((row >= 0 && !p.offers[row]) || p.ready || ownAt(row) >= LEVELLED) { this.sound('move'); return; }
    if (finger && !again) { v.tapped = row; this.sound('move'); return; }
    if (row === HEAL) { v.tapped = NOTHING; this.heal(sim, p, v, act); return; }
    this.buy(sim, p, v, act);
  }

  /** Pointing at an offer shows what it would change, because a click already buys it */
  hover(e: MouseEvent): void {
    // A mouse that lies still must not take the selection back when the lines below it change
    if (e.clientX === this.mouse.x && e.clientY === this.mouse.y) return;
    this.mouse = { x: e.clientX, y: e.clientY };
    const at = (name: string) => (e.target as HTMLElement).closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
    const v = this.views.get(Number(at('p') ?? -1)), gear = at('gear'), row = gear !== undefined ? rowOf(Number(gear)) : at('heal') !== undefined ? HEAL : Number(at('row') ?? NOTHING);
    for (const other of this.views.values()) if (other !== v) other.over = null;
    if (!v) return;
    const side = at('slot');
    if (v.asks && v.row <= OWN && side !== undefined) v.slot = side === '1' ? 1 : 0;
    // The details are about one thing, and the question as well
    if (row === NOTHING || v.asks || v.detail || v.page !== 'offers') { v.over = null; return; }
    if (v.over?.row !== row) v.over = { row, since: performance.now() };
  }

  // ── Drawing ──────────────────────────────────────────────────────

  /** The one that is there */
  private plan = '';
  draw(sim: Sim, locals: readonly LocalPlayer[], secondsLeft: number): void {
    fill(byId('shopMenu'), icon('ui', 'pause'));
    byId('shopMenu').ariaLabel = t.menu.pause;
    fill(byId('shopTitle'), sim.arena ? roundWinner(sim) : t.shop.title(sim.wave));
    text(byId('shopSub'), `${upNext(sim)}${secondsLeft ? ` · ${t.shop.timeLeft(secondsLeft)}` : ''}`);
    const omens = notice(sim);
    fill(byId('shopOmens'), omens && `<b>${t.omens.next}</b> ${omens}`);
    // The room for it is always there, so the columns stay where they are. A very long one gets smaller letters.
    const letters = byId('shopOmens').textContent!.length;
    // What the next wave brings is worth more than a picture of where, so the plan only takes the room that is left
    const plan = byId('shopField'), src = !sim.movesAfter(sim.wave) || letters > 60 ? '' : planOf(sim.map);
    plan.hidden = !src;
    if (src && this.plan !== src) { this.plan = src; plan.style.backgroundImage = `url(${src})`; }
    byId('shopNews').classList.toggle('long', letters > 150);
    byId('shopNews').classList.toggle('longest', letters > 220);
    byId('shopNews').classList.toggle('none', !!sim.arena);
    // In the arena everybody is on the list, because it is the standing as well
    const others = sim.players.filter((p) => !p.gone && (sim.arena || !locals.some((l) => l.pid === p.id)));
    fill(byId('shopTeam'), others.map((p) => `<span class="${p.ready ? 'ok' : ''}" style="--c:${PLAYER_CSS[p.id]}">${name(p)} ${sim.arena ? `<i>${sim.arena.wins[p.id] ?? 0}${icon('ui', 'crown')}</i> ` : ''}${p.ready ? icon('ui', 'check') : '…'}</span>`).join(''));
    const cols = byId('shopCols');
    cols.classList.toggle('wide', isWide());
    cols.classList.toggle('solo', isSolo());
    cols.classList.toggle('lines', hasLines());
    this.tryOut(sim, locals);
    locals.forEach((l, i) => {
      const p = sim.players[l.pid], v = this.views.get(l.pid), el = cols.children[i] as HTMLElement | undefined;
      if (p && v && el) this.drawColumn(sim, p, l, v, el);
    });
  }

  /** What the weapons do is tried out in fights, a few milliseconds of them per frame: first what somebody looks at, then the rest */
  private tryOut(sim: Sim, locals: readonly LocalPlayer[]): void {
    const now: Wanted[] = [], later: Wanted[] = [];
    for (const { pid } of locals) {
      const p = sim.players[pid], v = this.views.get(pid);
      if (!p || v?.page !== 'offers') continue;
      const exact = v.detail || hasPeek();
      if ((v.asks ? v.exact : exact) && v.row <= OWN) now.push(...fightsOfOwn(p, ownAt(v.row)));
      p.offers.forEach((o, i) => {
        if (i === v.row) { if (o.kind === 'weapon' || exact) now.push(...fightsOf(o, p, v.slot)); }
        if (o.kind === 'weapon' && !v.detail) later.push(...fightsOf(o, p, null));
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
    const last = p.offers.length - 1;
    // Something may be gone since the last picture
    if (v.row <= OWN) v.row = Math.max(v.row, rowOf(owned(p).length - 1));
    if (v.row > last || (v.row === HEAL && sim.arena)) v.row = Math.max(0, Math.min(v.row, last));
    const [header, hp, nav, page, peek, more, gear, acts, foot] = el.children as unknown as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    const o = p.offers[v.row];
    // Sold, or something else came to this place: there is nothing to ask any more
    if (v.asks && !(v.row <= OWN ? mustChoose(sim, gearAt(p, ownAt(v.row) as Place)) : o?.kind === 'weapon' && !o.sold && allowed(sim, p, o))) v.asks = false;
    const shopping = v.page === 'offers', asks = shopping && v.asks, detail = shopping && v.detail && !asks, own = ownAt(v.row);
    // The question about a new weapon stands there as well, so that the offers stay in sight. The two levels to choose from need more room.
    const peeks = shopping && hasPeek() && !detail && !(asks && own >= 0), aside = peeks && asks;
    this.levelUps.watch(p, el, !!sim.arena);

    this.put(header, ownerHead(sim, p));
    hp.classList.toggle('heals', !sim.arena);
    this.put(hp, sim.arena ? [`<div class="health"><b>${t.shop.health(Math.ceil(p.hp), Math.round(p.stats.maxHp))}</b><span class="gauge">${bar(p.hp / p.stats.maxHp)}</span></div>`] : [healButton(sim, p, isDenied(v, HEAL) ? t.shop.poor : '')]);
    hp.firstElementChild!.classList.toggle('cur', shopping && v.row === HEAL);
    this.put(nav, [`${key(device.sign('prev'))}${PAGES.map((x) => `<button tabindex="-1" data-page="${x}" class="${x === v.page ? 'on' : ''}">${t.shop.pages[x]}</button>`).join('')}${key(device.sign('next'))}`]);

    el.classList.toggle('ready', p.ready);
    el.classList.toggle('detail', detail);
    el.classList.toggle('asks', asks);
    el.classList.toggle('peeks', peeks);
    const kind = aside ? v.page : asks ? 'about swap' : detail ? 'about exact' : v.page;
    if (page.dataset.kind !== kind) { page.dataset.kind = kind; page.className = `page ${kind}`; this.html.delete(page); }
    this.put(page, aside ? overview(sim, p, v) : content(sim, p, v));
    this.peek(sim, p, v, peek, peeks, aside);
    // Not in the HTML: the pictures would begin again
    if (asks && own >= 0) page.querySelectorAll<HTMLElement>('.forms-two > button').forEach((e) => e.classList.toggle('on', Number(e.dataset.slot) === v.slot));
    if (shopping && !detail && (!asks || aside)) page.querySelectorAll<HTMLElement>('.offer').forEach((e) => e.classList.toggle('cur', Number(e.dataset.row) === v.row));
    this.scrollTo(p.id, v, page);
    if (detail || (asks && !aside)) softEdge(page);
    const all = detail && device.kind !== 'pad' ? roundOf(p, !!sim.arena) : [];
    this.put(more, [all.length > 1 ? steps(all.indexOf(v.row), all.length) : '']);

    this.put(gear, shopping || isWide() ? gearPanel(sim, p, shopping && o?.kind === 'weapon' && !o.sold && allowed(sim, p, o) ? target(o, p, v.slot) : null, isDenied(v, v.row) && own >= 0 ? own : null) : []);
    gear.querySelectorAll<HTMLElement>('[data-gear]').forEach((e) => e.classList.toggle('cur', shopping && Number(e.dataset.gear) === own));

    this.put(acts, actions(sim, p, v, device));
    // A phone as a controller has whole words on its keys
    acts.classList.toggle('worded', device.sign('lock').length > 3);
    this.put(foot, asks ? answers(p, own >= 0 ? levelPrice(sim, gearAt(p, own as Place)) : o!.price, v, device) : [rerollButton(sim, p, v, device), readyButton(p, device)]);
    fillUp(foot, v.held?.share ?? 0);
  }

  /** Next to the offers, where there is room: everything exactly about whatever is selected, or the question about a new weapon */
  private peek(sim: Sim, p: Player, v: View, e: HTMLElement, on: boolean, asks: boolean): void {
    const what = on ? `${place(v)} ${p.offers[v.row]?.id}` : '';
    this.put(e, on ? asks ? shopPage(sim, p, v) : [peekPage(sim, p, v)] : []);
    e.className = `peek${on ? asks ? ' about swap' : ' about' : ''}`;
    if (e.dataset.what !== what) { e.dataset.what = what; e.scrollTop = 0; }
    if (on) softEdge(e);
  }

  /** Whatever is new to look at begins at the top. The overview goes only as far as the selected line needs. */
  private scrollTo(pid: number, v: View, page: HTMLElement): void {
    const at = place(v);
    if (this.shown.get(pid) === at) return;
    this.shown.set(pid, at);
    if (v.page !== 'offers' || v.detail || v.asks) { page.scrollTop = 0; return; }
    // The neighbours first, so that everybody sees where it goes on, and then the line itself: it has the last word
    const all = [...page.parentElement!.querySelectorAll<HTMLElement>('.page [data-row], .arsenal [data-gear]')], here = all.findIndex((e) => (v.row <= OWN ? gearOf(e) === ownAt(v.row) : e.dataset.row === String(v.row)));
    if (here >= 0) for (const e of [all[here + 1], all[here - 1], all[here]]) e?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function upNext(sim: Sim): string {
  const next = sim.wave + 1;
  if (sim.arena) return isExtra(sim.arena, next) ? t.arena.nextExtra : t.arena.next(next, sim.arena.rounds);
  // Where it is only matters when it is somewhere else. That field lies there already
  const where = sim.movesAfter(sim.wave) ? t.shop.where[sim.map.field?.theme ?? 'yard'] : null;
  return isBossWave(next) ? t.shop.nextBoss(bossNames(bossesOf(next)), where) : t.shop.next(next, where);
}

const place = (v: View) => `${v.page} ${v.page === 'offers' ? `${v.detail} ${v.asks} ${v.exact} ${v.row}` : v.run}`;

// ── A column ───────────────────────────────────────────────────────

/** What a page shows, in pieces */
function content(sim: Sim, p: Player, v: View): string[] {
  switch (v.page) {
    case 'offers': return shopPage(sim, p, v);
    case 'stats': return [statPage(sim, p)];
    case 'round': return roundLines(sim, p, v).map((html) => `<div class="line">${html}</div>`);
  }
}
function shopPage(sim: Sim, p: Player, v: View): string[] {
  const o = p.offers[v.row], own = ownAt(v.row);
  if (v.asks && own >= 0) return [choosePage(sim, p, own as 0 | 1, v.exact)];
  if (v.asks && o?.kind === 'weapon') return [swapPage(sim, o, p, v.slot)];
  if (v.detail && own >= 0) return [ownPage(sim, p, own, isDenied(v, v.row))];
  if (v.detail) return [o ? offerPage(sim, o, p, v.slot, isDenied(v, v.row), v.row) : healPage(sim, p)];
  return overview(sim, p, v);
}
/** All offers. What comes first of its kind has a heading above it. */
function overview(sim: Sim, p: Player, v: View): string[] {
  return p.offers.flatMap((x, i) => [...(p.offers[i - 1]?.kind === x.kind ? [] : [`<h4>${t.shop.groups[x.kind]}</h4>`]), offerLine(sim, x, p, i, isDenied(v, i))]);
}
/** The same as in the details, but without what the line of it says already */
function peekPage(sim: Sim, p: Player, v: View): string {
  const o = p.offers[v.row], own = ownAt(v.row);
  if (own >= 0) return exactOwn(sim, p, own);
  return o ? exactOffer(sim, o, p, v.slot) : exactHeal(p);
}
/** Everything that up and down go through */
const roundOf = (p: Player, arena: boolean): number[] => [...(arena ? [] : [HEAL]), ...p.offers.keys(), ...owned(p).map((_, i) => rowOf(i))];
const gearOf = (e: HTMLElement) => Number(e.dataset.gear);
/** Which of the two is chosen in the question */
const chosenAt = (p: Player, v: View): 0 | 1 | null => { const o = p.offers[v.row]; return o?.kind === 'weapon' ? target(o, p, v.slot) : v.slot; };
const isWide = () => { const n = byId('shopCols').children.length; return n <= WIDE.length && innerWidth >= WIDE[n - 1]! && innerHeight >= HIGH; };
const byTouch = () => document.body.classList.contains('touch');
const isSolo = () => !byTouch() && byId('shopCols').children.length === 1 && innerWidth >= SOLO && innerHeight >= HIGH;
const hasPeek = () => isSolo() || (!byTouch() && innerHeight >= TALL && innerWidth / byId('shopCols').children.length >= NARROWEST);
const hasLines = () => isWide() || (!byTouch() && innerHeight >= LINES && innerWidth >= WIDE[0]!);

/** One thing further without going back to the overview. A controller has its directions for that. */
const steps = (row: number, all: number) =>
  `<button tabindex="-1" data-step="-1" aria-label="${t.shop.lastOffer}">${icon('ui', 'up')}</button><span>${row + 1} / ${all}</span><button tabindex="-1" data-step="1" aria-label="${t.shop.nextOffer}">${icon('ui', 'down')}</button>`;

const bar = (share: number, look = '') => `<i class="${look}" style="transform:scaleX(${share})"></i>`;
/** Who it is, and how much money there is */
export const ownerHead = (sim: Sim, p: Player): string[] => [
  `<em class="face">${icon('character', p.char)}</em>`, `<div><b${playerName(p.id).length > LONG ? ' class="long"' : ''}>${playerName(p.id)}</b><small>${p.ready ? `${icon('ui', 'check')}${t.shop.ready}` : words(!!sim.arena).characters[p.char].name}</small></div>`, `<strong>${coins(purse.shown(p))}</strong>`,
];
/** First aid is no offer: it is always there, always at this place, and says why it cannot be bought */
export function healButton(sim: Sim, p: Player, denied: string): string {
  const max = p.stats.maxHp, [now, next] = healed(p), hurt = p.hp < max, price = sim.medkitPrice(p), poor = hurt && price > p.money;
  const why = hurt ? denied : t.shop.fullHealth;
  return `<button tabindex="-1" data-heal class="health${poor ? ' poor' : ''}${hurt ? '' : ' off'}"><b>${hurt ? `<small>${t.shop.heal}</small> ${now}${icon('ui', 'right')}${next}` : now} / ${Math.round(max)}</b><strong class="price">${why || priceFor(price, p.money)}</strong><span class="gauge">${hurt ? bar(next / max, 'then') : ''}${bar(p.hp / max)}</span></button>`;
}

/** What the most important buttons do with whatever is selected. Each has its place, also when there is nothing to do. */
function actions(sim: Sim, p: Player, v: View, device: Device): string[] {
  const button = (does: string, pad: 'confirm' | 'lock' | 'details', label: string, more = '') => `<button tabindex="-1" data-${does} data-pad="${pad}" aria-label="${label}">${key(device.sign(pad))}${more}<span>${label}</span></button>`;
  // The stats need the room, and the question has buttons of its own
  if (v.page !== 'offers' || (v.asks && v.row > OWN)) return [];
  if (v.asks) return [button('details', 'details', v.exact ? t.shop.swap.glance : t.shop.swap.exact)];
  const lacks = (price: number) => (price > p.money ? t.shop.swap.missing(num(price - Math.floor(p.money))) : '');
  const o = p.offers[v.row], own = ownAt(v.row), enter = device.enterLabel ? `<span class="also">${key(device.enterLabel)}</span>` : '';
  const buy = (label: string, not: string) => (not || p.ready ? `<span>${p.ready ? '' : not}</span>` : button('buy', 'confirm', label, enter));
  const first = own >= LEVELLED ? `<span>${ownName(p, own)}</span>` : own >= 0 ? buy(t.shop.gear.improveIt, mustChoose(sim, gearAt(p, own as Place)) ? '' : refuses(sim, p, gearAt(p, own as Place)))
    : v.row === HEAL ? buy(t.shop.heal, p.hp >= p.stats.maxHp ? t.shop.fullHealth : lacks(sim.medkitPrice(p)))
      // A weapon can be looked at next to the old one without the coins for it
      : buy(t.shop.buy, !o ? ' ' : o.sold ? t.shop.sold : !allowed(sim, p, o) ? reason(p, o) : o.kind !== 'weapon' ? lacks(o.price) : '');
  const lock = lockable(p, o) ? button(`lock="${v.row}"`, 'lock', o!.locked ? t.shop.unlock : t.shop.lock, icon('ui', o!.locked ? 'locked' : 'unlocked')) : '<span></span>';
  // Fingers lock on the line itself
  return [first, ...(device.kind === 'touch' ? [] : [lock]), button('details', 'details', v.detail ? t.hints.overview : t.hints.details)];
}
/** In place of the buttons below while the question is open. Without the coins it can still be looked at, and says so. */
function answers(p: Player, price: number, v: View, device: Device): string[] {
  const S = t.shop.swap, own = v.row <= OWN, poor = price > p.money, open = own && v.slot === null, pay = isDenied(v, v.row) ? '' : coins(price);
  const go = poor ? `<i class="short">${S.missing(num(price - Math.floor(p.money)))}</i>` : open ? S.first : own ? t.shop.gear.improveIt : S.go;
  return [
    `<button tabindex="-1" class="row btn" data-keep data-pad="back">${key(device.sign('back'))}<span>${own ? t.hints.back : S.keep}</span></button>`,
    `<button tabindex="-1" class="row btn go ${poor ? 'poor off' : open ? 'off' : ''}" data-swap data-pad="confirm">${poor || open ? '' : key(device.sign('confirm'))}<span>${go}</span><b>${pay}</b></button>`,
  ];
}

/** Whoever waits cannot use it, so its key is gone then */
function rerollButton(sim: Sim, p: Player, v: View, device: Device): string {
  if (sim.allLocked(p)) return `<button tabindex="-1" class="row btn off" data-reroll data-pad="alt"><span>${t.shop.allLocked}</span></button>`;
  const price = sim.rerollPrice(p), label = isDenied(v, REROLL) ? `<b>${t.shop.poor}</b>` : `${t.shop.reroll} <b>${priceFor(price, p.money)}</b>`;
  return `<button tabindex="-1" class="row btn ${price > p.money ? 'poor off' : ''}" data-reroll data-pad="alt">${p.ready ? '' : key(device.sign('alt'))}<span>${label}</span></button>`;
}
/** It fills up while its key is held. A click or a tap is enough. */
function readyButton(p: Player, device: Device): string {
  const sign = device.sign('extra');
  return `<button tabindex="-1" class="row btn go" data-ready data-pad="extra">${HOLD_BAR}${p.ready ? key(sign) : holdKey(sign)}<span>${p.ready ? t.shop.waiting : t.shop.ready}</span></button>`;
}

// ── Own stats ──────────────────────────────────────────────────────

/** Every stat in one table. Nothing in here can be chosen, the info box explains each line. */
function statPage(sim: Sim, p: Player): string {
  const T = t.shop.table, { stats: names } = words(!!sim.arena), head = `<div class="top"><span>${T.stat}</span><span>${T.base}</span><span>${T.change}</span><span>${T.total}</span></div>`;
  const groups = statTable(p).map((rows) => `<div class="group">${rows.map((r) => statLine(p, r, names)).join('')}</div>`);
  // The second head is for the second half, where there is room for two next to each other
  return `<div class="sheet" data-look>${head}${head}${groups.join('')}</div>`;
}

function statLine(p: Player, { stat: k, base, change }: StatRow, names: typeof t.stats): string {
  const flag = STAT_FLAG.has(k), name = (t.statsShort as Partial<typeof t.stats>)[k] ?? names[k];
  // What ends with the wave looks different, the info box says from what it comes
  const passes = (Object.keys(p.fresh) as ItemId[]).some((id) => brief(p, id, k));
  const changed = change ? `<i class="${isGood(k, change) ? 'pos' : 'neg'}${passes ? ' brief' : ''}">${flag ? icon('ui', 'check') : sign(k, change)}</i>` : '<i class="none">–</i>';
  return `<div class="value ${change ? 'changed' : ''}"${about('stat', k, p.id)}><span>${name}</span><span>${flag ? statTotal(k, base) : statLevel(t, k, base)}</span>${changed}<b>${statTotal(k, p.stats[k])}</b></div>`;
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
