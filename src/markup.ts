/** Small pieces of HTML and text that several menus use */
import { t } from './i18n';
import { icon } from './icons';
import { KEY_SIGNS, keyLabel } from './input';
import { number, statValue } from './statinfo';
import { FEEDS, STAT_FLAG, isGood, supplyAmount, type Stats, type WeaponDef } from './sim/content';
import { isExtra } from './sim/arena';
import type { Player, Sim } from './sim/sim';

export const byId = (id: string) => document.getElementById(id)!;
export const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V'][n] ?? String(n);
/** Names are typed by other people, they must never become HTML. The name of a key can be a character like <, too. */
export const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Sticks that are pressed in. The picture comes with the name, which also says the side, so that nobody tilts them instead. */
const STICKS: readonly string[] = ['L3', 'R3'];
/** A key with what is printed on it. l: a label of a device or what keyLabel() returns */
export function key(l: string): string {
  if (!l) return ''; // nothing is printed there, as on glass
  const sign = KEY_SIGNS[l];
  if (STICKS.includes(l)) return `<kbd class="press" aria-label="${(t.signNames as Record<string, string>)[l]}">${icon('ui', 'press-stick')}${l}</kbd>`;
  return sign ? `<kbd aria-label="${(t.signNames as Record<string, string>)[l] ?? l}">${icon('ui', sign)}</kbd>` : `<kbd>${escape(l)}</kbd>`;
}
/** The first for keys, mouse and controllers, the second for fingers. page.css shows one of them, so nothing is built again between touching and letting go. */
export const either = (keys: string, finger: string) => (!glass.here ? keys : `<span class="keys-only">${keys}</span><span class="tap-only">${finger}</span>`);
/** Whether this screen can be touched at all. Set by main.ts */
export const glass = { here: false };
/** An amount of money */
export const coins = (n: number) => `<span class="coins">${Math.floor(n)}${icon('thing', 'coin')}</span>`;
/** A price. What is missing for it stands in front: not only the colour says that it is too much, see .poor in look/parts.css */
export const priceFor = (price: number, money: number) => (price > money ? `<i class="short">${t.shop.short(number(t, price - Math.floor(money)))}</i> ${coins(price)}` : coins(price));
/** A picture and its name, never torn apart by a line break. info: what about() says, if it is explained at the mouse */
export const named = (picture: string, name: string, info = '') => `<span class="named"${info}>${picture}${name}</span>`;
/** A short sign with what it stands for in full, for screen readers */
export const spoken = (short: string, full: string) => `<span role="img" aria-label="${full}">${short}</span>`;
/** A value that left and right change */
export const choice = (value: string) => `<span class="choice">${icon('ui', 'left')} ${value} ${icon('ui', 'right')}</span>`;
export const keys = (codes: readonly string[]) => codes.map((k) => key(keyLabel(k))).join(' ');
export const num = (v: number, digits = 1) => number(t, v, digits);
/** A change of a stat */
export const sign = (k: keyof Stats, v: number) => (STAT_FLAG.has(k) ? '' : `${v > 0 ? '+' : ''}${statValue(t, k, v)}`);

/** A number of shots in the unit of the weapon: litres always with one decimal */
export const supply = (d: WeaponDef, shots: number) => supplyAmount(d, shots).toLocaleString(t.locale, { minimumFractionDigits: d.litres ? 1 : 0, maximumFractionDigits: 1 });
export const fullSupply = (d: WeaponDef) => num(supplyAmount(d, d.capacity!));
/** What a gun is fed with and how long it takes to reload */
export const feedText = (d: WeaponDef) => (d.feed ? `${icon('ammo', d.feed)}&nbsp;${t.feeds[d.feed].amount(fullSupply(d))}${d.reload ? `, ${(FEEDS[d.feed].single ? t.shop.perRound : t.shop.reloadTime)(num(d.reload, 2))}` : ''}` : '');
/** Changes of the stats, good ones green and bad ones red. said: the words of the arena, where they are true */
export const modifiers = (mods: Partial<Stats>, said = t) => changesOf(mods, said).map(({ text: what, good }) => `<span class="${good ? 'pos' : 'neg'}">${what}</span>`);
/** The same as plain text */
export const changesOf = (mods: Partial<Stats>, said = t) => (Object.entries(mods) as [keyof Stats, number][]).map(([k, v]) => ({ text: `${sign(k, v)} ${said.stats[k]}`.trim(), good: isGood(k, v) }));

/** of: the chosen name of a player as plain text, empty if there is none. Set by main.ts, which knows who plays. */
export const names: { of: (pid: number) => string } = { of: () => '' };
/** What a player is called, as HTML */
/** From how many letters on a name is written smaller, .long in the sheets */
export const LONG = 9;
export const playerName = (pid: number, short = false): string => escape(names.of(pid)) || (short ? t.hud.short(pid + 1) : t.hud.player(pid + 1));
/** The same, computer players are marked */
export const name = (p: Player): string => (p.cpu ? `${playerName(p.id)} (${t.hud.bot})` : playerName(p.id));
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export function text(e: HTMLElement, s: string): void {
  if (e.textContent !== s) e.textContent = s;
}
/** Replaces the content only when it is different */
export function fill(e: HTMLElement, html: string): void {
  if (e.dataset.html === html) return;
  e.dataset.html = html;
  e.innerHTML = html;
}

/** What stands somewhere about another thing than before is another element, see data-info */
const same = (a: Node, b: Node) => a.nodeName === b.nodeName && (!(a instanceof HTMLElement) || a.dataset.info === (b as HTMLElement).dataset.info);
function become(old: Node, next: Node): void {
  if (!same(old, next)) { (old as ChildNode).replaceWith(next); return; }
  if (!(old instanceof Element)) { if (old.nodeValue !== next.nodeValue) old.nodeValue = next.nodeValue; return; }
  const to = next as Element;
  for (const name of old.getAttributeNames()) if (!to.hasAttribute(name)) old.removeAttribute(name);
  for (const { name, value } of to.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
  becomeAll(old, [...old.childNodes], [...to.childNodes]);
}
function becomeAll(parent: Element, old: readonly ChildNode[], next: readonly ChildNode[]): void {
  next.forEach((n, i) => { if (old[i]) become(old[i], n); else parent.append(n); });
  for (const e of old.slice(next.length)) e.remove();
}
/**
 * Changes the content, or only the child at this place, into this HTML and keeps every element that is still there.
 * A click only counts for an element that is there from pressing to letting go, so whatever can be clicked must not be built again.
 */
export function renew(e: Element, html: string, child?: number): void {
  const made = document.createElement('template'), old = [...e.childNodes];
  made.innerHTML = html;
  becomeAll(e, child === undefined ? old : [e.children[child]!], [...made.content.childNodes]);
}

/** Which round of the arena it is, those after the last one break a tie */
export const roundName = (sim: Sim) => (isExtra(sim.arena!, sim.wave) ? t.arena.extra : t.arena.round(sim.wave, sim.arena!.rounds));
/** Who has won the last round, as HTML */
export const roundWinner = (sim: Sim) => { const { winner } = sim.arena!; return winner < 0 ? t.arena.nobody : t.arena.wins(playerName(winner)); };
