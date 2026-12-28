/**
 * What somebody has already, in the shop: the panel with weapons, abilities and items, the page about one of them, and the
 * question before a new weapon takes the place of an old one. No DOM in here.
 */
import { t } from './i18n';
import { comparable, type Held } from './compare';
import { icon } from './icons';
import { factLines, factsOf } from './facts';
import { chosenForms, formIcon, formName, levelName, lineOf, nameOf, purposeWord, whatIsNew } from './levelwords';
import { coins, num, roman } from './markup';
import type { Wanted } from './measure';
import {
  PENDING, classOfWeapon, changed, deal, dealLines, fightLines, fightsOfDeal, itemValues, needsSlot, newsOf, section, single, table, target, thing, valueLines,
  type Deal, type Line, type Slot, type WeaponOffer,
} from './offers';
import { CHARACTERS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, abilityCooldown, item, learnPay, type ItemId, type PassiveId } from './sim/content';
import { nextForms } from './sim/forms';
import { gearAt, hasNext, lesson, levelPrice, needOf, progress, standing, xpOf, type Gear, type Place } from './sim/learning';
import { climber, rungOf } from './sim/rung';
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

/** How many coins the next level is short of, 0 if it is not unlocked or can be paid */
const short = (sim: Sim, p: Player, g: Gear): number => (standing(sim, g) === 'open' ? Math.max(0, levelPrice(sim, g) - Math.floor(p.money)) : 0);
/** What stands below the name: how far it has come, and what is missing */
function sayOf(sim: Sim, p: Player, place: Place, g: Gear): string {
  const G = t.shop.gear, next = roman(g.tier + 1);
  if (standing(sim, g) === 'perfect') return G.perfect;
  if (g.kind !== 'weapon' || !learns(sim, g)) return '';
  const lacks = short(sim, p, g);
  if (progress(g) >= 1) return lacks ? `<span class="got">${G.unlocked(next)}, </span>${t.shop.swap.missing(num(lacks))}` : G.unlocked(next);
  return G.onTheWay(percent(t, Math.floor(progress(g) * 100)), next, wavesLeft(sim, p, place as Slot));
}
/** One thing the next level can be. Whoever takes it has bought it. */
export interface Step { rung: number; picture: string; name: string; line: string; price: number }
/** What the next level can be, all at the same price. With two of them both are shown next to each other before anything is bought, see choosePage(). */
export function stepsOf(sim: Sim, g: Gear): Step[] {
  if (standing(sim, g) === 'perfect') return [];
  return (g.kind === 'weapon' ? nextForms(g) : [g.tier + 1])
    .map((rung) => ({ rung, picture: formIcon(g.id, rung), name: formName(g.id, rung), line: lineOf(g.id, rung, !!sim.arena), price: levelPrice(sim, g) }));
}
/** Somebody has to choose before they buy. They can also look at both without the coins for it. */
export const mustChoose = (sim: Sim, g: Gear): boolean => standing(sim, g) === 'open' && stepsOf(sim, g).length > 1;
/** The price of the next level, or that there are not enough coins if somebody has just tried */
const priceTag = (sim: Sim, g: Gear, poor: boolean) => (poor ? t.shop.poor : coins(levelPrice(sim, g)));

/**
 * One weapon or ability. The same pieces for the large panel and the small one: style.css leaves out what there is no room for.
 * goes: the selected offer would take its place. poor: somebody has just tried to buy it without the money
 */
export function tile(sim: Sim, p: Player, place: Place, goes: boolean, poor: boolean, steps = stepsOf(sim, gearAt(p, place))): string {
  const g = gearAt(p, place), G = t.shop.gear, state = standing(sim, g), next = roman(g.tier + 1), one = steps.length === 1, lacks = short(sim, p, g);
  const most = g.kind === 'weapon' ? MAX_WEAPON_TIER : MAX_ABILITY_TIER, bar = g.kind === 'weapon' && learns(sim, g);
  const rung = rungOf(g), kind = g.kind === 'weapon' ? chosenForms(g.id, rung).join(' · ') || classOfWeapon(g.id) : `<span class="which-one">${place === 2 ? t.actions.ability1 : t.actions.ability2} · </span>${seconds(abilityCooldown(g.id, g.tier, p.stats.cooldown))}`;
  const look = ['held', g.kind, state, steps.length > 1 && 'fork', lacks && 'poor', poor && 'tried', goes && 'goes'].filter(Boolean).join(' ');
  return `<button tabindex="-1" class="${look}" data-gear="${place}"><em>${formIcon(g.id, rung)}</em><span class="what"><b>${nameOf(g.id)}</b><b class="tier">${roman(g.tier)}</b><small>${kind}</small></span>${state === 'open' ? `<span class="rise">${icon('ui', 'up')}${next}</span>` : ''}`
    + `<span class="corner">${goes ? G.goes : g.kind === 'weapon' ? G.place(num(place + 1)) : ''}</span><span class="pips">${Array.from({ length: most }, (_, n) => `<i class="${n < g.tier ? 'on' : ''}"></i>`).join('')}<small>${G.level(roman(g.tier))}</small></span>`
    + `${bar ? `<span class="learn${progress(g) >= 1 ? ' full' : ''}"><i style="width:${(progress(g) * 100).toFixed(0)}%"></i></span>` : ''}<span class="say">${sayOf(sim, p, place, g)}</span>${state === 'open' && !one ? `<strong class="cost">${coins(levelPrice(sim, g))}</strong>` : ''}`
    + `${g.kind === 'weapon' ? steps.map(({ rung, name, line }) => (line ? `<span class="new">${name ? `<b>${state === 'open' ? name : `${G.level(next)}: ${name}`}</b> ` : ''}${purposeWord(g.id, rung)} ${line}</span>` : '')).join('') : ''}`
    // One button for each thing the next level can be. Their price is the same: where there is no room for it in both, .cost says it once.
    + `${state === 'open' ? `<span class="ups">${steps.map(({ picture, name }) => `<span class="up">${one ? icon('ui', 'up') : picture}<span>${one ? G.improve(next) : name}</span>${lacks ? `<span class="lacks">${coins(lacks)}<span class="word"> ${G.lacking}</span></span>` : ''}<strong>${priceTag(sim, g, poor)}</strong></span>`).join('')}</span>` : ''}</button>`;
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

/** From this level to one of the next */
const raise = (g: Held, rung: number): Deal => ({ old: g, next: { id: g.id, ...climber(rung) } });
/** What the form does, and every other value that is not what it was. The damage of a normal attack says so, and is left out if there is none. */
function exactly(sim: Sim, p: Player, g: Held, rung: number): Line[] {
  const f = factsOf(g.id, rung, !!sim.arena), { hit, often } = f, usual = t.stats.damage, S = t.shop, fought: string[] = [S.dps, S.compare.single, S.compare.crowd];
  // What is still being tried out has its place already, so that two forms next to each other always say the same things
  const rest = dealLines(sim, raise(g, rung), p).flatMap((l) => (l.now !== l.next ? [l] : l.next === PENDING && fought.includes(l.label) ? [{ ...l, now: '', only: true as const }] : []));
  // What a shield does while it is raised can be a fact of the form as well
  const V = t.catalogue.values, twice: string[] = [f.guard !== undefined && V.guard, f.walk !== undefined && V.raised].filter((l) => l !== false);
  const damage = rest.filter((l) => l.label === usual), others = rest.filter((l) => l.label !== usual && !twice.includes(l.label));
  const told = hit === undefined ? damage : often === 1 ? [] : damage.map((l) => ({ ...l, label: t.facts.otherwise }));
  return [...factLines(sim, p, g.id, rung, rungOf(g)), ...told, ...others];
}
export function fightsOfOwn(p: Player, at: number): Wanted[] {
  if (at > 1) return [];
  const w = p.weapons[at as Slot];
  return nextForms(w).flatMap((rung) => fightsOfDeal(raise(w, rung), p));
}
/** Everything about something this player has: what the next level brings, in words and in numbers, and what it can do now */
export function ownPage(sim: Sim, p: Player, at: number, poor: boolean): string {
  const o = owned(p)[at] ?? owned(p)[0]!, said = words(!!sim.arena);
  if (o.kind === 'item') return `${thing({ picture: icon('item', o.id), name: t.items[o.id], tag: `${t.rarity[item(o.id).rarity]!} · ${t.shop.have(num(o.n))}`, desc: said.itemDescs[o.id] }, `r${item(o.id).rarity}`, '')}${itemValues(sim, o.id)}`;
  if (o.kind === 'passive') { const { name, desc } = said.passives[o.id]; return thing({ picture: icon('passive', o.id), name, tag: t.lab.show.passive, desc }, '', ''); }
  const g = gearAt(p, o.place), G = t.shop.gear, state = standing(sim, g), now = rungOf(g), next = roman(g.tier + 1), list = g.kind === 'weapon' ? weaponValues(g.id, p.stats, shareOf(sim, p)) : [cooldownValue(g.id, p.stats.cooldown), ...abilityValues(g.id, shareOf(sim, p))];
  const lines = (rung: number) => (g.kind === 'weapon' ? exactly(sim, p, g, rung) : changed(valueLines(list, g.tier, list, rung, true)));
  // Whatever the next level does not change is not in its table
  const changing = new Set(g.kind === 'ability' ? stepsOf(sim, g).flatMap(({ rung }) => lines(rung).map((l) => l.label)) : []), rest = list.filter(({ label }) => !changing.has(label));
  const kind = g.kind === 'weapon' ? classOfWeapon(g.id) : o.place === 2 ? t.actions.ability1 : t.actions.ability2;
  const head = thing({
    picture: formIcon(g.id, now), name: levelName(g.id, now), tag: [...new Set([...chosenForms(g.id, now), formName(g.id, now)]), kind].filter(Boolean).join(' · '),
    desc: g.kind === 'weapon' ? said.weapons[g.id].desc : said.abilities[g.id].short,
  }, state === 'open' && levelPrice(sim, g) > p.money ? 'poor' : '', state === 'open' ? priceTag(sim, g, poor) : '');
  const far = sayOf(sim, p, o.place, g);
  return `${head}${far && `<p class="far ${state}">${far}${state === 'locked' ? `. <span class="dim">${G.learning}</span>` : ''}</p>`}${state === 'perfect' ? '' : section(t.shop.nextLevel(next), stepsOf(sim, g).map(({ rung }) => `${newsOf(sim, g.id, rung)}${table(lines(rung))}`).join(''))}`
    + `${section(t.shop.newAt(roman(g.tier)), newsOf(sim, g.id, now) + (g.kind === 'weapon' ? table(factLines(sim, p, g.id, now, null), 'bare') : ''))}${state === 'perfect' ? section(t.shop.values, single(list, now)) : ''}`
    // What an ability does in full is long, and whoever has it knows most of it
    + `${g.kind === 'ability' ? section(t.shop.works, `<p>${said.abilities[g.id].desc}</p>${state === 'perfect' ? '' : single(rest, now)}`) : ''}`;
}

// ── Before a weapon is replaced ────────────────────────────────────

const card = (w: Held, note: string, look: string) => `<div class="${look}"><em>${formIcon(w.id, rungOf(w))}</em><b>${levelName(w.id, w.tier)}</b><small>${classOfWeapon(w.id)}</small><small class="note">${note}</small></div>`;
/** What is given up with this weapon: its level, and what it has learnt on the way to the next one */
function loses(sim: Sim, w: Player['weapons'][number]): string {
  const form = formName(w.id, rungOf(w)), what = `${levelName(w.id, w.tier)}${form && ` (${form})`}`, far = Math.floor(progress(w) * 100);
  return learns(sim, { kind: 'weapon', ...w }) && far > 0 ? t.shop.swap.progress(what, percent(t, far), roman(w.tier + 1)) : what;
}
/**
 * Which of two things the next level is to be, to be decided at a glance: next to each other, each with its name, a word for what it is
 * good for, a small picture that moves and one line. exact: the whole text and every number instead. The shop marks the one that is chosen, so that the
 * pictures stay what they are. See "A choice at a glance" in docs/levels.md.
 */
export function choosePage(sim: Sim, p: Player, at: Slot, exact: boolean): string {
  const w = p.weapons[at], S = t.shop.swap;
  const more = (rung: number) => `<span class="long">${whatIsNew(w.id, rung, !!sim.arena)}</span>${table(exactly(sim, p, w, rung))}`;
  const one = ({ rung, name, line }: Step, n: number) => `<button tabindex="-1" data-slot="${n}"><b>${name}</b>${purposeWord(w.id, rung, true)}${exact ? '' : `<canvas data-show="${w.id} ${rung}"></canvas>`}${exact ? more(rung) : `<span class="does">${line}</span>`}</button>`;
  return `<h3>${nameOf(w.id)}: ${S.choose(roman(w.tier + 1))}</h3><p class="stays">${S.stays}</p><div class="forms-two${exact ? ' exact' : ''}" data-shows>${stepsOf(sim, gearAt(p, at)).map(one).join('')}</div>`;
}
/** The question itself. Nothing is paid before it is answered. */
export function swapPage(sim: Sim, o: WeaponOffer, p: Player, chosen: Slot | null): string {
  const S = t.shop.swap, at = target(o, p, chosen), d = deal(o, p, at), old = p.weapons[at], said = words(!!sim.arena), lines = comparable(d.old, d.next) ? fightLines(d, p, shareOf(sim, p)) : changed(dealLines(sim, d, p));
  const which = needsSlot(o, p) ? `<div class="which"><span>${S.which}</span><div>${p.weapons.map((w, n) => `<button tabindex="-1" data-slot="${n}" class="${n === at ? 'on' : ''}">${formIcon(w.id, rungOf(w))}<span>${levelName(w.id, w.tier)}</span></button>`).join('')}</div></div>` : '';
  const { short, desc } = said.weapons[o.id], gain = newsOf(sim, o.id, rungOf(o), false) || `<p>${short ?? desc}</p>`;
  return `<h3>${S.title}</h3><div class="two">${card(old, S.have, '')}${icon('ui', 'right')}${card(d.next, t.rarity[o.rarity]!, `next r${o.rarity}`)}</div>`
    + `${table(lines, 'swap')}<div class="lose"><b>${S.lose}</b> ${loses(sim, old)}</div><div class="gain"><b>${S.gain}</b> ${gain}</div>${which}`;
}
