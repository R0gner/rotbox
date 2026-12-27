/**
 * What somebody has already, in the shop: the panel with weapons, abilities and items, the page about one of them, and the
 * question before a new weapon takes the place of an old one. No DOM in here.
 */
import { t } from './i18n';
import { comparable, type Held } from './compare';
import { icon } from './icons';
import { formIcon, formName, levelName, nameOf, whatIsNew } from './levelwords';
import { coins, num, roman } from './markup';
import type { Wanted } from './measure';
import {
  classOfWeapon, changed, deal, dealLines, fightLines, fightsOfDeal, itemValues, needsSlot, newsOf, section, single, table, target, thing, valueLines,
  type Deal, type Slot, type WeaponOffer,
} from './offers';
import { CHARACTERS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, abilityCooldown, item, learnPay, type ItemId, type PassiveId } from './sim/content';
import { gearAt, hasNext, lesson, levelPrice, needOf, progress, standing, xpOf, type Gear, type Place } from './sim/learning';
import type { Player, Sim } from './sim/sim';
import { percent, shareOf } from './statinfo';
import { abilityValues, cooldownValue, seconds, weaponValues } from './values';
import { words } from './words';

/** The places for weapons and abilities, then the passive and every kind of item */
export type Own = { kind: 'gear'; place: Place } | { kind: 'passive'; id: PassiveId } | { kind: 'item'; id: ItemId; n: number };
export function owned(p: Player): Own[] {
  const items = (Object.entries(p.items) as [ItemId, number][]).filter(([, n]) => n > 0).map(([id, n]): Own => ({ kind: 'item', id, n }));
  return [...([0, 1, 2, 3] as const).map((place): Own => ({ kind: 'gear', place })), { kind: 'passive', id: CHARACTERS[p.char].passive }, ...items];
}

// ── The panel ──────────────────────────────────────────────────────

/** In about how many more waves the next level is unlocked, if it goes on as in the last one. null if that cannot be said. */
export function wavesLeft(sim: Sim, p: Player, slot: Slot): number | null {
  const w = p.weapons[slot], gain = learnPay(sim.wave + 1) * lesson(p.used[slot]!), left = needOf(w.tier + 1) - xpOf(w), waves = Math.ceil(left / gain);
  return gain > 0 && waves < 10 ? Math.max(1, waves) : null;
}
/** Whether there is a bar at all: not in the arena, and not for what can always be made better */
const learns = (sim: Sim, g: Gear): boolean => g.kind === 'weapon' && !sim.arena && hasNext(g);

/** Why the next level cannot be bought right now, '' if it can */
export function refuses(sim: Sim, p: Player, g: Gear): string {
  switch (standing(sim, g)) {
    case 'perfect': return t.shop.gear.perfect;
    case 'locked': return t.shop.gear.locked;
    case 'open': return levelPrice(sim, g) > p.money ? t.shop.poor : '';
  }
}

/** What stands below the name: how far it has come */
function sayOf(sim: Sim, p: Player, place: Place, g: Gear): string {
  const G = t.shop.gear, next = roman(g.tier + 1);
  if (standing(sim, g) === 'perfect') return G.perfect;
  if (g.kind !== 'weapon' || !learns(sim, g)) return '';
  return progress(g) >= 1 ? G.unlocked(next) : G.onTheWay(percent(t, Math.floor(progress(g) * 100)), next, wavesLeft(sim, p, place as Slot));
}
/** One thing the next level can be. Whoever takes it has bought it. */
export interface Step { picture: string; name: string; what: string; price: number }
/** What the next level can be, all at the same price. Today that is always one thing. With two, both are shown next to each other, see choosePage(). */
export function stepsOf(sim: Sim, g: Gear): Step[] {
  if (standing(sim, g) === 'perfect') return [];
  const tier = g.tier + 1;
  return [{ picture: formIcon(g.id, tier), name: formName(g.id, tier), what: whatIsNew(g.id, tier, !!sim.arena), price: levelPrice(sim, g) }];
}
/** The price of the next level, or that there are not enough coins if somebody has just tried */
const priceTag = (sim: Sim, g: Gear, poor: boolean) => (poor ? t.shop.poor : coins(levelPrice(sim, g)));

/**
 * One weapon or ability. The same pieces for the large panel and the small one: style.css leaves out what there is no room for.
 * goes: the selected offer would take its place. poor: somebody has just tried to buy it without the money
 */
export function tile(sim: Sim, p: Player, place: Place, goes: boolean, poor: boolean, steps = stepsOf(sim, gearAt(p, place))): string {
  const g = gearAt(p, place), G = t.shop.gear, state = standing(sim, g), next = roman(g.tier + 1), one = steps.length === 1;
  const most = g.kind === 'weapon' ? MAX_WEAPON_TIER : MAX_ABILITY_TIER, bar = g.kind === 'weapon' && learns(sim, g);
  const kind = g.kind === 'weapon' ? classOfWeapon(g.id) : `${place === 2 ? t.actions.ability1 : t.actions.ability2} · ${seconds(abilityCooldown(g.id, g.tier, p.stats.cooldown))}`;
  const look = ['held', g.kind, state, state === 'open' && levelPrice(sim, g) > p.money && 'poor', goes && 'goes'].filter(Boolean).join(' ');
  return `<button tabindex="-1" class="${look}" data-gear="${place}"><em>${formIcon(g.id, g.tier)}</em><span class="what"><b>${nameOf(g.id)}</b><b class="tier">${roman(g.tier)}</b><small>${kind}</small></span>`
    + `<span class="corner">${goes ? G.goes : g.kind === 'weapon' ? G.place(num(place + 1)) : ''}</span><span class="pips">${Array.from({ length: most }, (_, n) => `<i class="${n < g.tier ? 'on' : ''}"></i>`).join('')}<small>${G.level(roman(g.tier))}</small></span>`
    + `${bar ? `<span class="learn${progress(g) >= 1 ? ' full' : ''}"><i style="width:${(progress(g) * 100).toFixed(0)}%"></i></span>` : ''}<span class="say">${sayOf(sim, p, place, g)}</span>`
    + `${g.kind === 'weapon' ? steps.map(({ name, what }) => (what ? `<span class="new">${name ? `<b>${state === 'open' ? G.news(name) : `${G.level(next)}: ${name}.`}</b> ` : ''}${what}</span>` : '')).join('') : ''}`
    // One button for each thing the next level can be. Their price is the same, so the small one says it once.
    + `${state === 'open' ? `<span class="ups">${steps.map(({ picture, name }) => `<span class="up">${one ? icon('ui', 'up') : picture}<span>${one ? G.improve(next) : name}</span><strong>${priceTag(sim, g, poor)}</strong></span>`).join('')}</span>` : ''}</button>`;
}

/** The passive and the items as pictures. Whatever is selected says its name where the buttons are, and everything in the details. */
function things(p: Player, forNow: string): string {
  const all = owned(p).slice(4).map((o, i) => {
    if (o.kind === 'gear') return '';
    const name = nameOfOwn(o), count = o.kind === 'item' && o.n > 1 ? `<small>×${o.n}</small>` : '', passes = o.kind === 'item' && item(o.id).next && p.fresh[o.id];
    return `<button tabindex="-1" data-gear="${i + 4}" aria-label="${name}">${icon(o.kind, o.id)}${count}${passes ? `<small class="brief">${forNow}</small>` : ''}</button>`;
  });
  return `<div class="stash${all.length > 24 ? ' lots' : all.length > 12 ? ' many' : ''}">${all.join('')}</div>`;
}
const nameOfOwn = (o: Exclude<Own, { kind: 'gear' }>): string => (o.kind === 'item' ? `${t.items[o.id]}${o.n > 1 ? ` ×${o.n}` : ''}` : t.passives[o.id].name);
/** What the selected one is called, where its button would be. Weapons and abilities have one. */
export const ownName = (p: Player, at: number): string => { const o = owned(p)[at]; return !o ? '' : o.kind === 'gear' ? nameOf(gearAt(p, o.place).id) : nameOfOwn(o); };

/** The whole panel, in pieces. goes: this weapon would make way for what is selected */
export function gearPanel(sim: Sim, p: Player, goes: Slot | null, poor: number | null): string[] {
  return [`<h4>${t.shop.groups.gear}</h4>`, ...([0, 1, 2, 3] as const).map((n) => tile(sim, p, n, n === goes, poor === n)), things(p, words(!!sim.arena).omens.brief)];
}

// ── The page about one of them ─────────────────────────────────────

/** From this level to the next one */
const raise = (g: Held): Deal => ({ old: { id: g.id, tier: g.tier }, next: { id: g.id, tier: g.tier + 1 } });
export function fightsOfOwn(p: Player, at: number): Wanted[] {
  if (at > 1) return [];
  const w = p.weapons[at as Slot];
  return w.tier < MAX_WEAPON_TIER ? fightsOfDeal(raise(w), p) : [];
}
/** Everything about something this player has: what the next level brings, in words and in numbers, and what it can do now */
export function ownPage(sim: Sim, p: Player, at: number, poor: boolean): string {
  const o = owned(p)[at] ?? owned(p)[0]!, said = words(!!sim.arena);
  if (o.kind === 'item') return `${thing({ picture: icon('item', o.id), name: t.items[o.id], tag: `${t.rarity[item(o.id).rarity]!} · ${t.shop.have(num(o.n))}`, desc: said.itemDescs[o.id] }, `r${item(o.id).rarity}`, '')}${itemValues(sim, o.id)}`;
  if (o.kind === 'passive') { const { name, desc } = said.passives[o.id]; return thing({ picture: icon('passive', o.id), name, tag: t.lab.show.passive, desc }, '', ''); }
  const g = gearAt(p, o.place), G = t.shop.gear, state = standing(sim, g), next = g.tier + 1, list = g.kind === 'weapon' ? weaponValues(g.id, p.stats, shareOf(sim, p)) : [cooldownValue(g.id, p.stats.cooldown), ...abilityValues(g.id, shareOf(sim, p))];
  const lines = state === 'perfect' ? [] : g.kind === 'weapon' ? changed(dealLines(sim, raise(g), p)) : changed(valueLines(list, g.tier, list, next, true));
  const head = thing({
    picture: formIcon(g.id, g.tier), name: levelName(g.id, g.tier), tag: [formName(g.id, g.tier), g.kind === 'weapon' ? classOfWeapon(g.id) : o.place === 2 ? t.actions.ability1 : t.actions.ability2].filter(Boolean).join(' · '),
    desc: g.kind === 'weapon' ? said.weapons[g.id].desc : said.abilities[g.id].desc,
  }, state === 'open' && levelPrice(sim, g) > p.money ? 'poor' : '', state === 'open' ? priceTag(sim, g, poor) : '');
  const far = sayOf(sim, p, o.place, g);
  return `${head}${far && `<p class="far ${state}">${far}${state === 'locked' ? `. <span class="dim">${G.learning}</span>` : ''}</p>`}${state === 'perfect' ? '' : section(t.shop.nextLevel(roman(next)), `${newsOf(sim, g.id, next)}${table(lines)}`)}`
    + `${section(t.shop.newAt(roman(g.tier)), newsOf(sim, g.id, g.tier))}${state === 'perfect' ? section(t.shop.values, single(list, g.tier)) : ''}`;
}

// ── Before a weapon is replaced ────────────────────────────────────

const card = ({ id, tier }: Held, note: string, look: string) => `<div class="${look}"><em>${formIcon(id, tier)}</em><b>${levelName(id, tier)}</b><small>${classOfWeapon(id)}</small><small class="note">${note}</small></div>`;
/** What is given up with this weapon: its level, and what it has learnt on the way to the next one */
function loses(sim: Sim, w: Player['weapons'][number]): string {
  const form = formName(w.id, w.tier), what = `${levelName(w.id, w.tier)}${form && ` (${form})`}`, far = Math.floor(progress(w) * 100);
  return learns(sim, { kind: 'weapon', ...w }) && far > 0 ? t.shop.swap.progress(what, percent(t, far), roman(w.tier + 1)) : what;
}
/** Which of two things the next level is to be: next to each other, each with its picture and what it does. chosen: the one that would be bought */
export function choosePage(steps: readonly Step[], tier: number, chosen: number): string {
  const one = ({ picture, name, what }: Step, n: number) => `<button tabindex="-1" data-slot="${n}" class="${n === chosen ? 'on' : ''}"><em>${picture}</em><b>${name}</b><span>${what}</span></button>`;
  return `<h3>${t.shop.swap.choose(roman(tier))}</h3><div class="forms-two">${steps.map(one).join('')}</div>`;
}
/** The question itself. Nothing is paid before it is answered. */
export function swapPage(sim: Sim, o: WeaponOffer, p: Player, chosen: Slot | null): string {
  const S = t.shop.swap, at = target(o, p, chosen), d = deal(o, p, at), old = p.weapons[at], said = words(!!sim.arena), lines = comparable(d.old, d.next) ? fightLines(d, p, shareOf(sim, p)) : changed(dealLines(sim, d, p));
  const which = needsSlot(o, p) ? `<div class="which"><span>${S.which}</span><div>${p.weapons.map((w, n) => `<button tabindex="-1" data-slot="${n}" class="${n === at ? 'on' : ''}">${formIcon(w.id, w.tier)}<span>${levelName(w.id, w.tier)}</span></button>`).join('')}</div></div>` : '';
  const gain = newsOf(sim, o.id, o.tier) || `<p>${said.weapons[o.id].desc}</p>`;
  return `<h3>${S.title}</h3><div class="two">${card(old, S.have, '')}${icon('ui', 'right')}${card(d.next, t.rarity[o.rarity]!, `next r${o.rarity}`)}</div>`
    + `${table(lines, 'swap')}<div class="lose"><b>${S.lose}</b> ${loses(sim, old)}</div><div class="gain"><b>${S.gain}</b> ${gain}</div>${which}`;
}
