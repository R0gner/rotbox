/**
 * What an offer in the shop is, in two lengths: a line with at most three effects and a box with the most important
 * values, and a page with everything exactly. All numbers come from the lists of the game, nothing is worked out in
 * here. No DOM in here.
 */
import { t } from './i18n';
import { changeBy, comparable, itemSummary, side, weaponRows, weaponVerdict, type Held, type Row } from './compare';
import { icon } from './icons';
import { about, statTotal } from './info';
import { formIcon, formName, levelName, nameOf, whatIsNew } from './levelwords';
import { coins, num, roman, sign } from './markup';
import { fightKnown, type Wanted } from './measure';
import { catches, coloured, effectsOf } from './omentext';
import { helps } from './sim/benefit';
import {
  MAX_ABILITY_TIER, MAX_WEAPON_TIER, MEDKIT_HEAL, STAT_FLAG, abilitySlot, fits, isGood, item, medkitShare, weapon,
  type AbilityId, type ItemId, type Stats, type WeaponId,
} from './sim/content';
import { tooMuch } from './sim/omens';
import type { Offer, Player, Sim } from './sim/sim';
import { counted, explain, shareOf, statsWith } from './statinfo';
import { NONE, abilityValues, cooldownValue, growing, weaponValues, type Value } from './values';
import { words } from './words';

type Slot = 0 | 1;
type Mood = 'pos' | 'neg' | '';
/** One value before and after. by: how much that is, why: what it means */
interface Line { label: string; now: string; next: string; by: string; mood: Mood; why?: string; info?: string }
/** One of the labels of a line. lead: the time or the condition of it */
interface Chip { text: string; mood: Mood | 'news' | 'dim'; lead?: string }

/** It is not known yet: the fights are still being tried out, see fightsFor() */
const PENDING = '…';
const MOST_CHIPS = 3;

// ── What can be bought ─────────────────────────────────────────────

const isNew = (o: Offer, p: Player) => o.kind === 'weapon' && !p.weapons.some((w) => w.id === o.id);
/** A new weapon that is still there replaces one, everything else has its place */
export const replaces = (o: Offer, p: Player) => !o.sold && isNew(o, p);
/** Only a weapon that fits into both places has to be asked about */
export const needsSlot = (o: Offer, p: Player): boolean => o.kind === 'weapon' && replaces(o, p) && fits(p.char, 0, o.id) && fits(p.char, 1, o.id);
/** Where it goes: the chosen place, or the only one it fits into */
export const target = (o: Offer, p: Player, chosen: Slot): Slot => (o.kind !== 'weapon' || fits(p.char, chosen, o.id) ? chosen : chosen ? 0 : 1);
/** The same rules as in Sim.buy */
export const allowed = (sim: Sim, p: Player, o: Offer) => helps(p, o) && !(o.kind === 'item' && tooMuch(sim, o.id));
export function reason(p: Player, o: Offer): string {
  if (o.kind === 'item' && helps(p, o)) return t.omens.full;
  return t.shop.useless;
}

/** Whether it can be kept for later. The same rules as in Sim.lock */
export const lockable = (p: Player, o: Offer | undefined): boolean => !!o && !p.ready && !o.sold && helps(p, o);

/** The level that is for sale: one more than the own one, or the first. What has been bought is the own one. */
function tierOf(o: Offer, own: { tier: number } | undefined, most: number): number {
  if (!own) return 1;
  return o.sold ? own.tier : Math.min(most, own.tier + 1);
}
interface Deal { own: Held | undefined; old: Held; next: Held }
function deal(o: Offer & { kind: 'weapon' }, p: Player, slot: Slot): Deal {
  const own = p.weapons.find((w) => w.id === o.id);
  return { own, old: own ?? p.weapons[target(o, p, slot)], next: { id: o.id, tier: tierOf(o, own, MAX_WEAPON_TIER) } };
}

/** The fights that the page of this offer needs, the most important ones first. In the overview an item needs none. */
export function fightsOf(o: Offer, p: Player, slot: Slot): Wanted[] {
  if (o.sold) return [];
  if (o.kind === 'weapon') {
    const { old, next } = deal(o, p, slot);
    return comparable(old, next) ? [[old.id, old.tier, p.stats], [next.id, next.tier, p.stats]] : [];
  }
  if (o.kind !== 'item') return [];
  const after = statsWith(p.stats, o.id);
  return p.weapons.filter((w) => comparable(w, w)).flatMap((w): Wanted[] => [[w.id, w.tier, p.stats], [w.id, w.tier, after]]);
}
const known = (all: readonly Wanted[]) => all.every((w) => fightKnown(...w));

// ── Values before and after ────────────────────────────────────────

/** Small whole numbers are counted, everything else is a share */
function difference(a: number, b: number): string {
  if (Number.isInteger(a) && Number.isInteger(b) && Math.max(a, b) <= 10) return a === b ? '' : `${b > a ? '+' : ''}${num(b - a)}`;
  return a > 0 && b > 0 ? changeBy(b / a) : '';
}
const moodOf = (way: number): Mood => (way ? (way > 0 ? 'pos' : 'neg') : '');

/** same: a better one of the same. Between two different things more of something is not always better, so there it has no color. */
function valueLines(was: readonly Value[], from: number, will: readonly Value[], to: number, same: boolean): Line[] {
  return [...new Set([...will, ...was].map((v) => v.label))].map((label): Line => {
    const a = was.find((v) => v.label === label), b = will.find((v) => v.label === label), now = a?.at(from) ?? NONE, next = b?.at(to) ?? NONE;
    const x = a?.raw?.(from), y = b?.raw?.(to), measured = x !== undefined && y !== undefined && now !== next;
    return { label, now, next, by: measured ? difference(x, y) : '', mood: measured && same ? moodOf((y - x) * (b!.less ? -1 : 1)) : '' };
  }).filter((l) => l.now !== NONE || l.next !== NONE);
}
const changed = (all: readonly Line[]) => all.filter((l) => l.now !== l.next);

const rowLine = ({ label, now, next, ratio }: Row): Line => ({ label, now, next, by: changeBy(ratio), mood: moodOf(side(ratio)) });
/** What two weapons do in a fight. Until that is known the lines are there already. */
function fightLines({ old, next }: Deal, p: Player, through?: number): Line[] {
  if (known([[old.id, old.tier, p.stats], [next.id, next.tier, p.stats]])) return weaponRows(old, next, p.stats, through).map(rowLine);
  const T = t.shop.compare, labels = [through === undefined ? T.single : t.shop.dps, ...(through === undefined ? [T.crowd] : []), t.catalogue.values.range, T.move];
  return labels.map((label) => ({ label, now: PENDING, next: PENDING, by: '', mood: '' }));
}
/** minor: also what only matters where there is a lot of room */
function gearLines(d: Deal, p: Player, through: number | undefined, minor: boolean): Line[] {
  const list = (id: WeaponId) => weaponValues(id, p.stats, through).filter((v) => minor || !v.minor);
  return valueLines(list(d.old.id), d.old.tier, list(d.next.id), d.next.tier, d.old.id === d.next.id);
}
/** all: every value, not only the most important that a better level improves */
function skillLines(o: Offer & { kind: 'ability' }, p: Player, through: number | undefined, all: boolean): Line[] {
  const own = p.abilities.find((a) => a.id === o.id), old = own ?? p.abilities[abilitySlot(o.id)], tier = tierOf(o, own, MAX_ABILITY_TIER);
  const list = (id: AbilityId) => [...(all ? abilityValues(id, through) : growing(id, through)), cooldownValue(id, p.stats.cooldown)];
  // Two different abilities have little to compare, only how long one waits for them
  return own || all ? valueLines(list(old.id), old.tier, list(o.id), tier, !!own) : valueLines([cooldownValue(old.id, p.stats.cooldown)], old.tier, [cooldownValue(o.id, p.stats.cooldown)], tier, true);
}

/** More health in percent shows up as more health */
const shownAs = (k: keyof Stats): keyof Stats => (k === 'bulk' ? 'maxHp' : k);
function itemLines(sim: Sim, id: ItemId, p: Player): Line[] {
  const after = { stats: statsWith(p.stats, id), abilities: p.abilities }, arena = !!sim.arena, said = words(arena), { mods, next = {} } = item(id);
  const line = (k: keyof Stats, passes: boolean): Line => {
    const now = p.stats[k], then = after.stats[k], gain = counted(k, then).total - counted(k, now).total, flag = STAT_FLAG.has(k);
    return {
      label: `${passes ? `<i class="brief">${said.omens.next}</i> ` : ''}${said.stats[k]}`, now: statTotal(k, now) || NONE, next: statTotal(k, then) || NONE,
      by: gain && !flag ? sign(k, gain) : '', mood: isGood(k, then - now) ? 'pos' : 'neg', why: explain(said, k, after, sim.wave, arena), info: about('stat', k, p.id),
    };
  };
  const keys = (m: Partial<Stats>) => [...new Set((Object.keys(m) as (keyof Stats)[]).map(shownAs))];
  return [...keys(mods).map((k) => line(k, false)), ...keys(next).filter((k) => !(k in mods)).map((k) => line(k, true))];
}

/** Health now, and after first aid */
export const healed = (p: Player): readonly [now: number, next: number] => [Math.ceil(p.hp), Math.ceil(Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * medkitShare(p.char)))];
function medkitLine(p: Player): Line {
  const [now, next] = healed(p);
  return { label: t.shop.medkit.tag, now: num(now, 0), next: num(next, 0), by: next > now ? `+${num(next - now, 0)}` : '', mood: next > now ? 'pos' : '' };
}

/** The most important ones, for the box and the labels */
function mainLines(sim: Sim, o: Offer, p: Player, slot: Slot): Line[] {
  const through = shareOf(sim, p);
  switch (o.kind) {
    case 'item': return itemLines(sim, o.id, p);
    case 'ability': return changed(skillLines(o, p, through, false));
    case 'weapon': {
      const d = deal(o, p, slot);
      return comparable(d.old, d.next) ? fightLines(d, p, through) : changed(gearLines(d, p, through, false));
    }
  }
}

// ── The labels of a line ───────────────────────────────────────────

const short = ({ label, by, next, mood }: Line): Chip => ({ text: `${label} ${by || next}`, mood });
/** The strongest first, those of a weapon in short words */
function weaponChips(d: Deal, p: Player, through?: number): Chip[] {
  if (!known([[d.old.id, d.old.tier, p.stats], [d.next.id, d.next.tier, p.stats]])) return [{ text: PENDING, mood: 'dim' }];
  const rows = weaponRows(d.old, d.next, p.stats, through), B = t.shop.brief, at = (k: Row['fact']) => rows.find((r) => r.fact === k);
  const single = at('single')!, crowd = at('crowd'), way = side(single.ratio), alike = !crowd || side(crowd.ratio) === way;
  const chip = (r: Row, label: string): Chip[] => (side(r.ratio) ? [{ text: `${label} ${changeBy(r.ratio)}`, mood: moodOf(side(r.ratio)) }] : []);
  // One word for the damage, unless it is better against one of the two only
  const damage = alike ? chip(single, B.damage) : [...chip(single, B.single), ...chip(crowd, B.crowd)];
  return [...(damage.length ? damage : [{ text: t.shop.compare.equal, mood: 'dim' } as const]), ...chip(at('range')!, B.range), ...chip(at('move')!, B.move)];
}
/** Of every time and condition something, and that first: nobody must miss the catch where there is little room */
function itemChips(sim: Sim, id: ItemId): Chip[] {
  const said = words(!!sim.arena), groups = effectsOf(id, { stats: { ...said.stats, ...t.statsShort }, omens: { ...said.omens, shift: t.shop.brief.shift } }, sim.wave), longest = Math.max(...groups.map((g) => g.all.length));
  const all = Array.from({ length: longest }, (_, n) => groups.flatMap((g) => g.all[n] ? [{ when: g.when, ...g.all[n] }] : [])).flat();
  const chips = all.slice(0, MOST_CHIPS).map(({ when, text, mood }, i): Chip => ({ text, mood, ...(when !== 'always' && when !== all[i - 1]?.when && { lead: t.shop.brief[when] }) }));
  return all.length > MOST_CHIPS ? [...chips, { text: t.shop.more(num(all.length - MOST_CHIPS)), mood: 'dim' }] : chips;
}
function chipsOf(sim: Sim, o: Offer, p: Player, slot: Slot): Chip[] {
  const through = shareOf(sim, p), arena = !!sim.arena;
  /** Whoever goes up a level gets something new as well, that is worth more than the third number */
  const better = (id: WeaponId | AbilityId, tier: number, chips: Chip[]): Chip[] => (whatIsNew(id, tier, arena) ? [{ text: t.shop.news, mood: 'news' as const }, ...chips] : chips).slice(0, MOST_CHIPS);
  switch (o.kind) {
    case 'item': return itemChips(sim, o.id);
    case 'ability': {
      if (o.sold) return [];
      const own = p.abilities.find((a) => a.id === o.id), tier = tierOf(o, own, MAX_ABILITY_TIER), chips = mainLines(sim, o, p, slot).map(short), wait = cooldownValue(o.id, p.stats.cooldown);
      // Another ability that takes just as long
      return chips.length || own ? better(o.id, tier, chips) : [{ text: `${wait.label} ${wait.at(tier)}`, mood: 'dim' }];
    }
    case 'weapon': {
      if (o.sold) return [];
      const d = deal(o, p, slot), chips = comparable(d.old, d.next) ? weaponChips(d, p, through) : mainLines(sim, o, p, slot).map(short);
      return d.own ? better(o.id, d.next.tier, chips) : chips.slice(0, MOST_CHIPS);
    }
  }
}

// ── A line ─────────────────────────────────────────────────────────

/** tag: what kind of thing it is, short: where there is little room. info: marks it for the info box */
interface Card { picture: string; name: string; tag: string; short: string; desc: string; info: string; rarity: number }
function cardOf(sim: Sim, o: Offer, p: Player, slot: Slot): Card {
  const said = words(!!sim.arena), all = (...parts: string[]) => parts.filter(Boolean).join(' · ');
  switch (o.kind) {
    case 'item': {
      const rarity = t.rarity[o.rarity]!, n = p.items[o.id] ?? 0;
      return { picture: icon('item', o.id), name: t.items[o.id], tag: all(rarity, n ? t.lab.show.have(n) : ''), short: rarity, desc: said.itemDescs[o.id], info: about('item', o.id, p.id), rarity: o.rarity };
    }
    case 'weapon': {
      const { own, next: { id, tier } } = deal(o, p, slot), kind = t.shop[weapon(id).kind], rarity = t.rarity[o.rarity]!, form = formName(id, tier);
      return {
        picture: formIcon(id, tier), name: levelName(id, tier), tag: all(form, kind, rarity), short: form || all(kind, rarity), desc: said.weapons[id].desc,
        info: about('weapon', id, p.id, tier, own ? p.weapons.findIndex((w) => w.id === id) : target(o, p, slot)), rarity: o.rarity,
      };
    }
    case 'ability': {
      const { id } = o, tier = tierOf(o, p.abilities.find((a) => a.id === id), MAX_ABILITY_TIER), form = formName(id, tier), role = abilitySlot(id) ? t.actions.ability2 : t.actions.ability1;
      return { picture: formIcon(id, tier), name: levelName(id, tier), tag: all(form, role, t.rarity[o.rarity]!), short: form || role, desc: said.abilities[id].desc, info: about('ability', id, p.id, tier), rarity: o.rarity };
    }
  }
}

/** What stands in place of the price. poor: somebody has just tried to buy it without the money */
function priceOf(sim: Sim, o: Offer, p: Player, poor: boolean): string {
  if (o.sold) return t.shop.sold;
  if (!allowed(sim, p, o)) return reason(p, o);
  return poor ? t.shop.poor : coins(o.price);
}
/** Its state as classes */
const stateOf = (sim: Sim, o: Offer, p: Player) => [o.sold && 'sold', !o.sold && !allowed(sim, p, o) && 'useless', !o.sold && o.price > p.money && 'poor', o.locked && 'locked'].filter(Boolean).join(' ');
const chipHtml = ({ text, mood, lead }: Chip) => `<span>${lead ? `<i class="lead">${lead}</i>` : ''}<i class="${mood}">${text}</i></span>`;

/** At the end of the line, for the mouse and for fingers. Its room is always there. Whoever waits only sees what is locked. */
function lockHtml(o: Offer, p: Player, row: number): string {
  const picture = icon('ui', o.locked ? 'locked' : 'unlocked'), look = `lock${o.locked ? ' on' : ''}`;
  if (!lockable(p, o)) return `<span class="${look}">${o.locked ? picture : ''}</span>`;
  return `<button tabindex="-1" class="${look}" data-lock="${row}" data-pad="lock" aria-label="${o.locked ? t.shop.unlock : t.shop.lock}">${picture}</button>`;
}

/** One offer in the overview. Whatever it is, it is as high as all others, see .offer in style.css */
export function offerLine(sim: Sim, o: Offer, p: Player, slot: Slot, row: number, poor: boolean): string {
  const c = cardOf(sim, o, p, slot);
  return `<div class="row offer r${c.rarity} ${stateOf(sim, o, p)}" data-row="${row}"${c.info}><em>${c.picture}</em><div class="what"><b>${c.name}</b><small>${c.short}</small><strong>${priceOf(sim, o, p, poor)}</strong><p>${chipsOf(sim, o, p, slot).map(chipHtml).join('')}</p></div>${lockHtml(o, p, row)}</div>`;
}

// ── The box and the page ───────────────────────────────────────────

/** Which weapon makes way. Nothing for what has its place already. */
export function places(o: Offer | undefined, p: Player, chosen: Slot): string {
  if (!o || o.kind !== 'weapon' || !replaces(o, p)) return '';
  const at = target(o, p, chosen);
  const place = ({ id, tier }: Held, i: number) => `<button tabindex="-1" data-slot="${i}" class="${i === at ? 'on' : ''}">${formIcon(id, tier)}<span>${nameOf(id)}</span>&nbsp;${roman(tier)}</button>`;
  return `<div class="places"><span>${t.shop.instead}</span>${p.weapons.map((w, i) => (fits(p.char, i as Slot, o.id) ? place(w, i) : '')).join('')}</div>`;
}
/** Words that stay the same stand there once and take the whole width */
const wordy = (s: string) => s.replace(/<[^>]*>|&\w+;/g, '').length > 14;
const lineHtml = ({ label, now, next, by, mood, why, info = '' }: Line) =>
  `<div class="pair"${info}><span>${label}</span>${now === next && wordy(next) ? `<b class="whole">${next}</b>` : `<span>${now}</span><b class="${mood}">${next}</b><b class="${mood}">${by}</b>`}${why ? `<i>${why}</i>` : ''}</div>`;
const table = (all: readonly Line[]) => (all.length ? `<div class="pairs">${all.map(lineHtml).join('')}</div>` : '');
const notes = (all: readonly string[]) => all.map((n) => `<p>${n}</p>`).join('');

/** What the selected offer would change, for the box below the offers. It is always as high, so the most important comes first. */
export function offerBox(sim: Sim, o: Offer | undefined, p: Player, slot: Slot): string {
  if (!o) return '';
  if (o.sold) return `<p class="dim">${t.shop.sold}</p>`;
  if (!allowed(sim, p, o)) return `<p class="dim">${reason(p, o)}</p>`;
  const lines = mainLines(sim, o, p, slot).map(({ why: _, info: __, ...l }) => l);
  return `${places(o, p, slot)}${table(lines)}${o.kind === 'item' && !sim.arena ? notes(catches(o.id, sim.wave)) : ''}`;
}

/** The same for first aid, which is always there */
export function healBox(p: Player): string {
  const share = medkitShare(p.char), { name, desc } = t.shop.medkit;
  if (p.hp >= p.stats.maxHp) return `<p class="dim">${t.shop.fullHealth}</p>`;
  return `<b>${name}</b>${table([medkitLine(p)])}<p>${share < MEDKIT_HEAL ? t.shop.medkitWeak(num(share * 100)) : desc}</p>`;
}

const section = (title: string, html: string) => (html ? `<section><h4>${title}</h4>${html}</section>` : '');
/** What is new about this level, and what the next one would bring */
function levels(sim: Sim, id: WeaponId | AbilityId, tier: number, most: number, list: readonly Value[]): string {
  const news = (n: number) => { const what = whatIsNew(id, n, !!sim.arena); return what && `<p>${what}</p>`; };
  const next = tier < most ? section(t.shop.nextLevel(roman(tier + 1)), `${news(tier + 1)}${table(changed(valueLines(list, tier, list, tier + 1, true)))}`) : `<section><p class="dim">${t.shop.lastLevel}</p></section>`;
  return `${tier > 1 ? section(t.shop.newAt(roman(tier)), news(tier)) : ''}${next}`;
}

function weaponPage(sim: Sim, o: Offer & { kind: 'weapon' }, p: Player, slot: Slot): string {
  const through = shareOf(sim, p), d = deal(o, p, slot), { id, tier } = d.next, list = weaponValues(id, p.stats, through), more = levels(sim, id, tier, MAX_WEAPON_TIER, list);
  if (o.sold) return `${section(t.shop.values, single(list, tier))}${more}`;
  const title = d.own ? t.shop.changes : t.shop.versus(levelName(d.old.id, d.old.tier)), all = gearLines(d, p, through, true);
  if (!comparable(d.old, d.next)) return `${section(title, table(all))}${more}`;
  // What has been tried out in a fight does not stand there a second time as it is on paper
  const V = t.catalogue.values, fought: string[] = [V.dps, V.dpsReloading, V.range, V.move], fight = fightLines(d, p, through), left = p.weapons[p.weapons.indexOf(d.old as Player['weapons'][number]) ? 0 : 1];
  const verdict = known(fightsOf(o, p, slot)) ? weaponVerdict(d.old, d.next, left, p.stats, through) : { text: PENDING, mood: 'mixed' };
  return `${section(title, `<p class="verdict ${verdict.mood}">${verdict.text}</p>${table([...fight, ...all.filter((l) => !fought.includes(l.label))])}`)}${more}`;
}
/** Only what it is, without anything to compare */
const single = (list: readonly Value[], tier: number) => table(list.filter((v) => v.at(tier) !== NONE).map((v) => ({ label: v.label, now: '', next: v.at(tier), by: '', mood: '' })));

function abilityPage(sim: Sim, o: Offer & { kind: 'ability' }, p: Player): string {
  const through = shareOf(sim, p), { id } = o, own = p.abilities.find((a) => a.id === id), tier = tierOf(o, own, MAX_ABILITY_TIER), list = [...abilityValues(id, through), cooldownValue(id, p.stats.cooldown)];
  // They are measured without the items of whoever has it
  const plain = Object.keys(p.items).length ? `<p class="dim">${t.info.plain}</p>` : '';
  const values = o.sold ? section(t.shop.values, single(list, tier) + plain) : section(own ? t.shop.changes : t.shop.versus(nameOf(p.abilities[abilitySlot(id)].id)), table(skillLines(o, p, through, true)) + plain);
  return `${values}${levels(sim, id, tier, MAX_ABILITY_TIER, list)}`;
}

function itemPage(sim: Sim, o: Offer & { kind: 'item' }, p: Player): string {
  const { id } = o, arena = !!sim.arena, waves = arena ? '' : section(t.shop.waves, notes(catches(id, sim.wave)));
  // Bought already, so there is no before and after any more
  if (o.sold) return `${section(t.shop.values, notes(effectsOf(id, words(arena), sim.wave).filter((g) => g.when === 'always').flatMap((g) => coloured(g.all))))}${waves}`;
  // What only lasts for a wave is no gain for good, its lines say so
  const sum = arena || item(id).next ? '' : known(fightsOf(o, p, 0)) ? itemSummary(id, p) : PENDING;
  return `${section(t.shop.changes, table(itemLines(sim, id, p)))}${sum && section(t.shop.compare.overall, `<p>${sum}</p>`)}${waves}`;
}

const PAGE: { [K in Offer['kind']]: (sim: Sim, o: Offer & { kind: K }, p: Player, slot: Slot) => string } = {
  item: itemPage, weapon: weaponPage, ability: abilityPage,
};
/** Everything about one offer. It scrolls where it is longer than its room. */
export function offerPage(sim: Sim, o: Offer, p: Player, slot: Slot, poor: boolean, row = 0): string {
  const c = cardOf(sim, o, p, slot), page = PAGE[o.kind] as (sim: Sim, o: Offer, p: Player, slot: Slot) => string;
  return `<div class="thing r${c.rarity} ${stateOf(sim, o, p)}"${c.info}><em>${c.picture}</em><div><strong>${priceOf(sim, o, p, poor)}</strong><b>${c.name}</b><small>${c.tag}</small><p>${c.desc}</p></div>${lockHtml(o, p, row)}</div>${places(o, p, slot)}${page(sim, o, p, slot)}`;
}
