/**
 * What an offer in the shop is, in two lengths: a line that says in words what it does, and a page with everything
 * exactly. What somebody has already is in gear.ts. All numbers come from the lists of the game, nothing is worked out
 * in here. No DOM in here.
 */
import { t } from './i18n';
import { changeBy, comparable, itemSummary, shieldWords, side, weaponRows, weaponVerdict, weaponWords, type Held, type Row } from './compare';
import { icon } from './icons';
import { statTotal } from './info';
import { factLines } from './facts';
import { chosenForms, formIcon, formName, levelName, lineOf, purposeWord, whatIsNew } from './levelwords';
import { coins, named, num, priceFor, roman, sign } from './markup';
import { fightKnown, type Wanted } from './measure';
import { catches, coloured, effectsOf, glanceOf, statSign, type Glimpse } from './omentext';
import { burning, helps, isFiery, warmer } from './sim/benefit';
import { MAX_WEAPON_TIER, MEDKIT_HEAL, STAT_FLAG, WEAPONS, fits, isGood, item, medkitShare, weapon, type AbilityId, type ItemId, type Stats, type WeaponId } from './sim/content';
import { nextForms } from './sim/forms';
import { tooMuch } from './sim/omens';
import { below, rungOf, tierIn } from './sim/rung';
import type { Offer, Player, Sim } from './sim/sim';
import { counted, explain, percent, shareOf, statsWith } from './statinfo';
import { NONE, weaponValues, type Value } from './values';
import { words } from './words';

export type Slot = 0 | 1;
export type Mood = 'pos' | 'neg' | '';
/** One value before and after. by: how much that is, why: what it means. ratio: how many times as much, if it can be told. only: there is nothing to compare it with */
export interface Line { label: string; now: string; next: string; by: string; mood: Mood; why?: string; ratio?: number; only?: true }
/** One of the labels of a weapon */
interface Chip { text: string; mood: Mood | 'goes' | 'form' | 'dim' }
export type WeaponOffer = Offer & { kind: 'weapon' };

/** It is not known yet: the fights are still being tried out, see fightsFor() */
export const PENDING = '…';

// ── What can be bought ─────────────────────────────────────────────

/** Only a weapon that fits into both places has to be asked about */
export const needsSlot = (o: Offer, p: Player): boolean => o.kind === 'weapon' && !o.sold && fits(p.char, 0, o.id) && fits(p.char, 1, o.id);
/** Where a new weapon goes: the only place it fits into, else the chosen one. Before anybody has chosen that is the one of its kind, and of two of them the lower level. */
export function target(o: WeaponOffer, p: Player, chosen: Slot | null = null): Slot {
  if (!fits(p.char, 0, o.id)) return 1;
  if (!fits(p.char, 1, o.id)) return 0;
  if (chosen !== null) return chosen;
  const [a, b] = p.weapons, like = (w: Held) => weapon(w.id).kind === weapon(o.id).kind;
  if (like(a) !== like(b)) return like(a) ? 0 : 1;
  return b.tier < a.tier ? 1 : 0;
}
/** The same rules as in Sim.buy */
export const allowed = (sim: Sim, p: Player, o: Offer) => helps(p, o) && !(o.kind === 'item' && tooMuch(sim, o.id));
export function reason(p: Player, o: Offer): string {
  if (o.kind === 'item' && helps(p, o)) return t.omens.full;
  return t.shop.useless;
}

/** Whether it can be kept for later. The same rules as in Sim.lock */
export const lockable = (p: Player, o: Offer | undefined): boolean => !!o && !p.ready && !o.sold && helps(p, o);

/** What is there, and what would be there instead */
export interface Deal { old: Held; next: Held }
export const deal = (o: WeaponOffer, p: Player, slot: Slot | null): Deal => ({ old: p.weapons[target(o, p, slot)], next: o });
/** What stays in the other hand */
const other = (d: Deal, p: Player): Held => p.weapons[p.weapons.indexOf(d.old as Player['weapons'][number]) ? 0 : 1];

export const fightsOfDeal = ({ old, next }: Deal, p: Player): Wanted[] => (comparable(old, next) ? [[old.id, rungOf(old), p.stats], [next.id, rungOf(next), p.stats]] : []);
/** The fights that the page of this offer needs, the most important ones first. In the overview an item needs none. */
export function fightsOf(o: Offer, p: Player, slot: Slot | null): Wanted[] {
  if (o.sold) return [];
  if (o.kind === 'weapon') return fightsOfDeal(deal(o, p, slot), p);
  const after = statsWith(p.stats, o.id);
  return p.weapons.filter((w) => comparable(w, w)).flatMap((w): Wanted[] => [[w.id, rungOf(w), p.stats], [w.id, rungOf(w), after]]);
}
export const known = (all: readonly Wanted[]) => all.every((w) => fightKnown(...w));

// ── Values before and after ────────────────────────────────────────

/** Small whole numbers are counted, everything else is a share */
function difference(a: number, b: number): string {
  if (Number.isInteger(a) && Number.isInteger(b) && Math.max(a, b) <= 10) return a === b ? '' : `${b > a ? '+' : ''}${num(b - a)}`;
  return a > 0 && b > 0 ? changeBy(b / a) : '';
}
const moodOf = (way: number): Mood => (way ? (way > 0 ? 'pos' : 'neg') : '');

/** same: a better one of the same. Between two different things more of something is not always better, so there it has no color. */
export function valueLines(was: readonly Value[], from: number, will: readonly Value[], to: number, same: boolean): Line[] {
  return [...new Set([...will, ...was].map((v) => v.label))].map((label): Line => {
    const a = was.find((v) => v.label === label), b = will.find((v) => v.label === label), now = a?.at(from) ?? NONE, next = b?.at(to) ?? NONE;
    const x = a?.raw?.(from), y = b?.raw?.(to), measured = x !== undefined && y !== undefined && now !== next;
    return { label, now, next, by: measured ? difference(x, y) : '', ...(measured && x > 0 && y > 0 && { ratio: y / x }), mood: measured && same ? moodOf((y - x) * (b!.less ? -1 : 1)) : '' };
  }).filter((l) => l.now !== NONE || l.next !== NONE);
}
export const changed = (all: readonly Line[]) => all.filter((l) => l.now !== l.next);

const rowLine = ({ label, now, next, ratio }: Row): Line => ({ label, now, next, ratio, by: changeBy(ratio), mood: moodOf(side(ratio)) });
/** What two weapons do in a fight. Until that is known the lines are there already. */
export function fightLines({ old, next }: Deal, p: Player, through?: number): Line[] {
  if (known([[old.id, rungOf(old), p.stats], [next.id, rungOf(next), p.stats]])) return weaponRows(old, next, p.stats, through).map(rowLine);
  const T = t.shop.compare, labels = [through === undefined ? T.single : t.shop.dps, ...(through === undefined ? [T.crowd] : []), t.catalogue.values.range, T.move];
  return labels.map((label) => ({ label, now: PENDING, next: PENDING, by: '', mood: '' }));
}
/** Everything that is different: first what was tried out in a fight, which does not stand there a second time as it is on paper */
export function dealLines(sim: Sim, d: Deal, p: Player): Line[] {
  const through = shareOf(sim, p), list = (id: WeaponId) => weaponValues(id, p.stats, through), all = valueLines(list(d.old.id), rungOf(d.old), list(d.next.id), rungOf(d.next), d.old.id === d.next.id);
  if (!comparable(d.old, d.next)) return all;
  const V = t.catalogue.values, fought: string[] = [V.dps, V.dpsReloading, V.range, V.move];
  return [...fightLines(d, p, through), ...all.filter((l) => !fought.includes(l.label))];
}
/** More health in percent shows up as more health */
const shownAs = (k: keyof Stats): keyof Stats => (k === 'bulk' ? 'maxHp' : k);
function itemLines(sim: Sim, id: ItemId, p: Player): Line[] {
  const after = { stats: statsWith(p.stats, id), abilities: p.abilities }, arena = !!sim.arena, said = words(arena), { mods, next = {} } = item(id);
  const line = (k: keyof Stats, passes: boolean): Line => {
    const now = p.stats[k], then = after.stats[k], gain = counted(k, then).total - counted(k, now).total, flag = STAT_FLAG.has(k);
    return {
      label: `${passes ? `<i class="brief">${said.omens.next}</i> ` : ''}${statSign(k)}${said.stats[k]}`, now: statTotal(k, now) || NONE, next: statTotal(k, then) || NONE,
      by: gain && !flag ? sign(k, gain) : '', mood: isGood(k, then - now) ? 'pos' : 'neg', why: explain(said, k, after, sim.wave, arena),
    };
  };
  const keys = (m: Partial<Stats>) => [...new Set((Object.keys(m) as (keyof Stats)[]).map(shownAs))];
  return [...keys(mods).map((k) => line(k, false)), ...keys(next).filter((k) => !(k in mods)).map((k) => line(k, true))];
}

/** Health now, and after first aid */
export const healed = (p: Player): readonly [now: number, next: number] => [Math.ceil(p.hp), Math.ceil(Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * medkitShare(p.char)))];

// ── The labels of a line ───────────────────────────────────────────

/** Whether it is better than what makes way for it, in words. The numbers are in the details. */
function weaponChips(sim: Sim, o: WeaponOffer, p: Player): Chip[] {
  const d = deal(o, p, null), { old, next } = d, form = formName(next.id, rungOf(next)), goes: Chip = { text: t.shop.instead(levelName(old.id, old.tier)), mood: 'goes' };
  const said = !comparable(old, next) ? shieldWords(old, next) : known(fightsOfDeal(d, p)) ? weaponWords(old, next, other(d, p), p.stats, shareOf(sim, p)) : [{ text: PENDING, mood: '' as const }];
  // What gets better first: where there is no room for all of it, what makes way is what can be left out
  return [...said.map(({ text, mood }): Chip => ({ text, mood: mood || 'dim' })), ...(form ? [{ text: `${form} ${purposeWord(next.id, rungOf(next))}`, mood: 'form' } as const] : []), goes];
}
/** About as wide as a half is in pixels, in full or in single words. n: with how many of its words */
const wide = (all: readonly Glimpse[], lead = '', n = all.length, letter = 7.5) => all.reduce((sum, x, i) => sum + (i < n ? x.text.length * letter : 0) + (x.more ? 28 : 21), lead ? (lead.length + 2) * letter : 0);
/** In how narrow a line a half still has all of its words, see .fit in shop.css. In a narrower one its first word stays. */
const FITS = [155, 175, 200] as const;
/** One row for both halves, where that is all there is */
const ROW = 146;
/** Which of their things an item makes better, where it is only for some of them, and how much more damage each does with it: of everything, the hit as well. Empty where it is about something else. */
function betters(id: ItemId, p: Player): { id: WeaponId | AbilityId; tier: number; gain: string }[] {
  if (!isFiery(id)) return [];
  const { fire } = item(id).mods, all = burning(p).map((g) => ({ id: g.id, tier: g.tier, more: fire ? warmer(p, g, fire) * 100 : 0 }));
  return all.sort((a, b) => Number(Object.hasOwn(WEAPONS, b.id)) - Number(Object.hasOwn(WEAPONS, a.id)) || b.more - a.more).map(({ more, ...g }) => ({ ...g, gain: fire ? `+${percent(t, more)}` : '' }));
}
/** So many of them are on the card, weapons first because they do most of the damage. All are in the details. */
const AIDS = 2;
/**
 * What an item does for me and what it costs, each half in its own colour: nobody must miss the catch. The numbers are in the details.
 * It is there in full and in single words, shop.css shows what there is room for, and only the pictures where not even the words fit.
 */
function itemHtml(sim: Sim, id: ItemId, p: Player): string {
  const { brief, ...full } = glanceOf(id, words(!!sim.arena), sim.wave, sim.players.filter((p) => !p.gone).length < 2);
  const things = betters(id, p).slice(0, AIDS), lit = things.reduce((n, { gain }) => n + 20 + gain.length * 7.5, 0), aids = lit ? `<i class="aids">${things.map(({ id: own, tier, gain }) => `${formIcon(own, tier)}${gain}`).join(' ')}</i>` : '';
  const bits = (all: readonly Glimpse[]) => all.map(({ sign, text, mood, more = '' }) => `<i class="${mood}">${sign}&#8288;${more && `<u>${more}</u>`}<q>${text}</q></i>`).join(' ');
  const half = (all: readonly Glimpse[], lead = '', more = '') => (all.length ? `<span class="fit${FITS.find((w) => wide(all, lead) <= w) ?? ''}">${lead && `<i class="lead">${lead}</i> `}${bits(all)}${more}</span>` : '');
  const line = ({ lead, good, bad }: typeof brief, look: string) => `<p class="glance ${look}">${half(good, lead, aids)} ${half(bad)}</p>`;
  const rows = Math.max(wide(full.good, full.lead) + lit, wide(full.bad)) <= 250 ? ' rows' : '';
  const both = lit + wide(brief.good, brief.lead) + wide(brief.bad), rest = lit + wide(brief.good, '', 0) + wide(brief.bad), six = lit + wide(brief.good, '', 0) + wide(brief.bad, '', 0);
  return line(full, `full${rows}`) + line(brief, ['words', both > ROW && 'two', rest > ROW && 'crowd', six > 65 && 'more', six > 90 && 'most'].filter(Boolean).join(' '));
}
const wordsOf = (sim: Sim, o: Offer, p: Player): string => (o.kind === 'item' ? itemHtml(sim, o.id, p) : `<p>${o.sold ? '' : weaponChips(sim, o, p).map(chipHtml).join('')}</p>`);

// ── A line ─────────────────────────────────────────────────────────

/** Melee · Blade. Some kinds are a class of their own. */
export const classOfWeapon = (id: WeaponId): string => [...new Set([t.shop[weapon(id).kind], t.shop.classes[weapon(id).cat]])].join(' · ');
/** tag: what it is and whether there are some already, short: the same without its rarity, brief: hardly more than a word, for a phone */
interface Card { picture: string; name: string; tag: string; short: string; brief: string; desc: string; rarity: number }
function cardOf(sim: Sim, o: Offer, p: Player): Card {
  const said = words(!!sim.arena), rarity = t.rarity[o.rarity]!;
  if (o.kind === 'item') {
    const n = p.items[o.id] ?? 0, own = n ? t.shop.have(num(n)) : t.shop.first;
    return { picture: icon('item', o.id), name: t.items[o.id], tag: `${rarity} · ${own}`, short: own, brief: n ? `${num(n)}×` : t.shop.firstShort, desc: said.itemDescs[o.id], rarity: o.rarity };
  }
  const { id } = o, tier = rungOf(o), form = formName(id, tier), kind = classOfWeapon(id);
  return { picture: formIcon(id, tier), name: levelName(id, tier), tag: [...new Set([...chosenForms(id, tier), form]), kind, rarity].filter(Boolean).join(' · '), short: kind, brief: t.shop.classes[weapon(id).cat], desc: said.weapons[id].desc, rarity: o.rarity };
}

/** What stands in place of the price. poor: somebody has just tried to buy it without the money */
function priceOf(sim: Sim, o: Offer, p: Player, poor: boolean): string {
  if (o.sold) return t.shop.sold;
  if (!allowed(sim, p, o)) return reason(p, o);
  return poor ? t.shop.poor : priceFor(o.price, p.money);
}
/** Its state as classes */
const stateOf = (sim: Sim, o: Offer, p: Player) => [o.sold && 'sold', !o.sold && !allowed(sim, p, o) && 'useless', !o.sold && allowed(sim, p, o) && o.price > p.money && 'poor', o.locked && 'locked'].filter(Boolean).join(' ');
const chipHtml = ({ text, mood }: Chip) => `<span><i class="${mood}">${text}</i></span>`;

/** At the end of the line, for the mouse and for fingers. Its room is always there. Whoever waits only sees what is locked. */
function lockHtml(o: Offer, p: Player, row: number): string {
  const picture = icon('ui', o.locked ? 'locked' : 'unlocked'), look = `lock${o.locked ? ' on' : ''}`;
  if (!lockable(p, o)) return `<span class="${look}">${o.locked ? picture : ''}</span>`;
  return `<button tabindex="-1" class="${look}" data-lock="${row}" data-pad="lock" aria-label="${o.locked ? t.shop.unlock : t.shop.lock}">${picture}</button>`;
}

/** One offer in the overview. Whatever it is, it is as high as all others, see .offer in shop.css */
export function offerLine(sim: Sim, o: Offer, p: Player, row: number, poor: boolean): string {
  const c = cardOf(sim, o, p);
  return `<div class="row entry offer r${c.rarity} ${stateOf(sim, o, p)}" data-row="${row}"><em>${c.picture}</em><div class="what"><b>${c.name}</b><small${o.kind === 'item' && !p.items[o.id] ? ' class="first"' : ''}><span>${c.short}</span><span class="brief">${c.brief}</span></small><strong class="price">${priceOf(sim, o, p, poor)}</strong>${wordsOf(sim, o, p)}</div>${lockHtml(o, p, row)}</div>`;
}

// ── The page ───────────────────────────────────────────────────────

/** Words that stay the same stand there once and take the whole width */
const wordy = (s: string) => s.replace(/<[^>]*>|&\w+;/g, '').length > 14;
/** Of two values the larger one fills its bar */
const barHtml = (part: number, mood = '') => `<u class="${mood}"><i style="width:${(Math.min(1, part) * 100).toFixed(0)}%"></i></u>`;
/** While its number is worked out a line is as high as with it. Otherwise the buttons below jump away from whoever is about to click one. */
const barsOf = (ratio: number | undefined, next: string): readonly [string, string] => {
  if (ratio) return [barHtml(1 / ratio), barHtml(ratio, 'next')];
  return next === PENDING ? [barHtml(0), barHtml(0, 'next')] : ['', ''];
};
function lineHtml({ label, now, next, by, mood, why, ratio, only }: Line, bars: boolean): string {
  const [had, gets] = bars ? barsOf(ratio, next) : ['', ''];
  return `<div class="pair"><span>${label}</span>${only || (now === next && wordy(next)) ? `<b class="whole">${next}</b>` : `<span>${now}${had}</span><b class="${mood}">${next}${gets}</b><b class="${mood}">${by}</b>`}${why ? `<i>${why}</i>` : ''}</div>`;
}
/** Every table says what its columns are. swap: between two different things instead of before and after, with bars. bare: without a head */
export function table(all: readonly Line[], look: 'change' | 'swap' | 'bare' = 'change'): string {
  if (!all.length) return '';
  const H = t.shop.heads, [now, next] = look === 'swap' ? [H.now, H.next] : [H.before, H.after];
  const head = look === 'bare' ? '' : `<div class="pair head"><span>${H.value}</span><span>${now}</span><span>${next}</span><span>${H.by}</span></div>`;
  return `<div class="pairs">${head}${all.map((l) => lineHtml(l, look === 'swap')).join('')}</div>`;
}
export const notes = (all: readonly string[]) => all.map((n) => `<p>${n}</p>`).join('');
export const section = (title: string, html: string) => (html ? `<section><h4>${title}</h4>${html}</section>` : '');
/** Only what it is, without anything to compare */
export const single = (list: readonly Value[], tier: number) => table(list.filter((v) => v.at(tier) !== NONE).map((v) => ({ label: v.label, now: '', next: v.at(tier), by: '', mood: '' })), 'bare');
/** What a level brings that the one before did not have, by its name: what it is for, in one line, and long: the whole text below it */
export function newsOf(sim: Sim, id: WeaponId | AbilityId, tier: number, long = true): string {
  const arena = !!sim.arena, line = lineOf(id, tier, arena), what = whatIsNew(id, tier, arena), before = tierIn(tier) > 1 ? formName(id, below(tier)) : '', form = formName(id, tier);
  return line && `<p>${form && form !== before ? `<b>${form}.</b> ` : ''}${purposeWord(id, tier)} ${line}</p>${long && what !== line ? `<p class="dim">${what}</p>` : ''}`;
}
/** The first lines of every page: picture, name, what it is and what it costs. more: at its end */
export const thing = (c: { picture: string; name: string; tag: string; desc: string }, look: string, price: string, more = '') =>
  `<div class="thing ${look}"><em>${c.picture}</em><div><strong class="price">${price}</strong><b>${c.name}</b><small>${c.tag}</small><p>${c.desc}</p></div>${more}</div>`;

function weaponPage(sim: Sim, o: WeaponOffer, p: Player, slot: Slot | null): string {
  const through = shareOf(sim, p), d = deal(o, p, slot), { id } = o, tier = rungOf(o);
  const news = section(t.shop.newAt(roman(o.tier)), newsOf(sim, id, tier) + table(factLines(sim, p, id, tier, null), 'bare')) + (o.tier < MAX_WEAPON_TIER ? section(t.shop.nextLevel(roman(o.tier + 1)), nextForms(o).map((r) => newsOf(sim, id, r) + table(factLines(sim, p, id, r, null), 'bare')).join('')) : '');
  if (o.sold) return `${section(t.shop.values, single(weaponValues(id, p.stats, through), tier))}${news}`;
  const verdict = !comparable(d.old, d.next) ? '' : known(fightsOfDeal(d, p)) ? weaponVerdict(d.old, d.next, other(d, p), p.stats, through) : { text: PENDING, mood: 'mixed' };
  return `${section(t.shop.versus(levelName(d.old.id, d.old.tier)), `${verdict && `<p class="verdict ${verdict.mood}">${verdict.text}</p>`}${table(dealLines(sim, d, p), 'swap')}`)}${news}`;
}
/** What an item is good for on its own, for whoever has it already */
export function itemValues(sim: Sim, id: ItemId): string {
  const all = effectsOf(id, words(!!sim.arena), sim.wave).filter((g) => g.when === 'always').flatMap((g) => coloured(g.all));
  return `${section(t.shop.values, notes(all))}${sim.arena ? '' : section(t.shop.waves, notes(catches(id, sim.wave)))}`;
}
function itemPage(sim: Sim, o: Offer & { kind: 'item' }, p: Player): string {
  const { id } = o, arena = !!sim.arena;
  // Bought already, so there is no before and after any more
  if (o.sold) return itemValues(sim, id);
  // What only lasts for a wave is no gain for good, its lines say so
  const sum = arena || item(id).next ? '' : known(fightsOf(o, p, 0)) ? itemSummary(id, p) : PENDING;
  const things = betters(id, p).map((g) => `<p>${named(formIcon(g.id, g.tier), levelName(g.id, g.tier))}${g.gain && ` <b class="pos">${t.shop.compare.hotter(g.gain)}</b>`}</p>`).join('');
  return `${section(t.shop.changes, table(itemLines(sim, id, p)))}${section(t.shop.compare.helps, things)}${sum && section(t.shop.compare.overall, `<p>${sum}</p>`)}${arena ? '' : section(t.shop.waves, notes(catches(id, sim.wave)))}`;
}
/** Everything about one offer but its name and price */
export const exactOffer = (sim: Sim, o: Offer, p: Player, slot: Slot | null): string => (o.kind === 'item' ? itemPage(sim, o, p) : weaponPage(sim, o, p, slot));
/** Everything about one offer. It scrolls where it is longer than its room. */
export function offerPage(sim: Sim, o: Offer, p: Player, slot: Slot | null, poor: boolean, row = 0): string {
  const c = cardOf(sim, o, p);
  return `${thing(c, `r${c.rarity} ${stateOf(sim, o, p)}`, priceOf(sim, o, p, poor), lockHtml(o, p, row))}${exactOffer(sim, o, p, slot)}`;
}
/** What first aid does right now */
export function exactHeal(p: Player): string {
  const [now, next] = healed(p);
  return next > now ? table([{ label: t.shop.medkit.tag, now: num(now, 0), next: num(next, 0), by: `+${num(next - now, 0)}`, mood: 'pos' }]) : `<p>${t.shop.fullHealth}</p>`;
}
/** The same for first aid, which is always there */
export function healPage(sim: Sim, p: Player): string {
  const share = medkitShare(p.char), { name, tag, desc } = t.shop.medkit, [now, next] = healed(p), hurt = next > now;
  return `${thing({ picture: icon('thing', 'medkit'), name, tag, desc: share < MEDKIT_HEAL ? t.shop.medkitWeak(num(share * 100)) : desc }, '', hurt ? coins(sim.medkitPrice(p)) : t.shop.fullHealth)}${hurt ? exactHeal(p) : ''}`;
}
