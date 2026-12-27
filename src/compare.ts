/** Is it worth it? Compares a weapon with the one it would replace, and an item with going without. No DOM in here. */
import { t } from './i18n';
import { nameOf } from './levelwords';
import { num } from './markup';
import { weaponFight } from './measure';
import { DODGE_MAX, armorFactor, weapon, weaponAt, type ItemId, type Stats, type WeaponId } from './sim/content';
import { shieldStrength } from './sim/kits/shield';
import type { Player } from './sim/sim';
import { percent, statsWith } from './statinfo';
import { rangeOf } from './values';

export interface Held { id: WeaponId; tier: number }
/** One line of the comparison. ratio: how many times as good */
export interface Row { fact?: keyof Facts; label: string; now: string; next: string; ratio: number }
export interface Verdict { text: string; mood: 'pos' | 'neg' | 'mixed' }

/** Less than this is no difference */
const SAME = 1.1;
const LOT = 1.6;
/** 1 = better, -1 = worse, 0 = about the same */
export const side = (ratio: number) => (ratio > SAME ? 1 : ratio < 1 / SAME ? -1 : 0);
const sane = (ratio: number) => (Number.isFinite(ratio) && ratio > 0 ? ratio : 1);

const isFighting = ({ id }: Held) => weapon(id).kind === 'melee' || weapon(id).kind === 'ranged';
/** Shields and tools have no damage per second */
export const comparable = (a: Held, b: Held): boolean => isFighting(a) && isFighting(b);

interface Facts { single: number; crowd: number; range: number; move: number }
const factsOf = ({ id, tier }: Held, stats: Stats): Facts => ({ ...weaponFight(id, tier, stats), range: rangeOf(id, tier), move: weaponAt(id, tier).move });

/** through: only in the arena, see shareOf. There are no crowds there. */
export function weaponRows(old: Held, next: Held, stats: Stats, through?: number): Row[] {
  const a = factsOf(old, stats), b = factsOf(next, stats), T = t.shop.compare, part = through ?? 1, whole = (v: number) => num(v, 0);
  const row = (k: keyof Facts, label: string, show: (v: number) => string): Row => ({ fact: k, label, now: show(a[k]), next: show(b[k]), ratio: sane(b[k] / a[k]) });
  return [
    row('single', through === undefined ? T.single : t.shop.dps, (v) => whole(v * part)),
    ...(through === undefined ? [row('crowd', T.crowd, whole)] : []),
    row('range', t.catalogue.values.range, whole),
    row('move', T.move, (v) => percent(t, v * 100)),
  ];
}

/** One thing that is better or worse. s: 1 = better, -1 = worse, 0 = the same */
type Point = [s: number, text: string];
/** way: whether it is worth it for its damage. split: better against one thing and worse against another */
interface Judged { way: number; damage: string; split?: [good: string, bad: string]; more: Point[] }
/** left: what else is in the hands afterwards */
function judge(old: Held, next: Held, left: Held, stats: Stats, through?: number): Judged {
  const a = factsOf(old, stats), b = factsOf(next, stats), T = t.shop.compare, B = t.shop.brief;
  const single = sane(b.single / a.single), crowd = through === undefined ? sane(b.crowd / a.crowd) : single;
  const far = ({ id }: Held) => weapon(id).kind === 'ranged', disarmed = far(old) && !far(next) && !far(left);
  const more: Point[] = [
    disarmed ? [-1, T.noRanged] : [side(b.range / a.range), b.range > a.range ? T.farther : T.closer],
    [side(b.move / a.move), b.move > a.move ? T.faster : T.slower],
  ];
  if (side(single) * side(crowd) < 0) {
    const crowds = crowd > single;
    return { way: 0, damage: crowds ? T.forCrowds : T.forSingles, split: crowds ? [B.crowds, B.notSingles] : [B.singles, B.notCrowds], more };
  }
  const all = Math.sqrt(single * crowd), way = side(all) || Math.sign(side(single) + side(crowd)), much = all > LOT || all < 1 / LOT;
  return { way, damage: way ? (way > 0 ? (much ? T.muchMore : T.more) : (much ? T.muchLess : T.less)) : T.equal, more };
}
export function weaponVerdict(old: Held, next: Held, left: Held, stats: Stats, through?: number): Verdict {
  const { way, damage, more } = judge(old, next, left, stats, through);
  return sentence(way, damage, more);
}

/** The same as labels: without a single number, those are in the details */
export interface Word { text: string; mood: 'pos' | 'neg' | '' }
const wordOf = ([s, text]: Point): Word => ({ text: text.charAt(0).toUpperCase() + text.slice(1), mood: s ? (s > 0 ? 'pos' : 'neg') : '' });
export function weaponWords(old: Held, next: Held, left: Held, stats: Stats, through?: number): Word[] {
  const { way, damage, split, more } = judge(old, next, left, stats, through);
  return [...(split ? [wordOf([1, split[0]]), wordOf([-1, split[1]])] : [wordOf([way, damage])]), ...more.filter(([s]) => s).map(wordOf)];
}
/** A shield is worth what it keeps away */
export function shieldWords(old: Held, next: Held): Word[] {
  const T = t.shop.compare, way = side(shieldStrength(next.id, next.tier) / shieldStrength(old.id, old.tier)), move = side(weaponAt(next.id, next.tier).move / weaponAt(old.id, old.tier).move);
  return [wordOf([way, way ? (way > 0 ? T.blocksMore : T.blocksLess) : T.blocksEqual]), ...(move ? [wordOf([move, move > 0 ? T.lighter : T.heavier])] : [])];
}

/** What speaks for the same follows after a comma, the opposite after a "but" */
function sentence(way: number, head: string, more: readonly Point[]): Verdict {
  const good = more.filter(([s]) => s > 0).map(([, x]) => x), bad = more.filter(([s]) => s < 0).map(([, x]) => x);
  const [along, against] = way < 0 ? [bad, good] : [good, bad];
  const text = [head, ...along].join(', ') + (against.length ? `, ${t.shop.compare.but} ${against.join(', ')}` : '');
  const mood = way >= 0 && !bad.length && (way || good.length) ? 'pos' : way <= 0 && !good.length && (way || bad.length) ? 'neg' : 'mixed';
  return { text, mood };
}

/** By how much something changes. Empty if nobody would see it. */
export function changeBy(ratio: number): string {
  const diff = Math.round((ratio - 1) * 100);
  if (!diff) return '';
  return ratio >= 3 ? `×${num(ratio, ratio < 10 ? 1 : 0)}` : `${diff > 0 ? '+' : ''}${percent(t, diff)}`;
}
/** Only what makes a difference gets a color. The change stands behind it. */
export function rowHtml({ now, next, ratio }: Row): string {
  const color = { 1: 'pos', 0: 'dim', [-1]: 'neg' }[side(ratio) as 0 | 1 | -1], by = changeBy(ratio);
  return `${now} → <span class="${color}">${next}${by && ` <small>${by}</small>`}</span>`;
}

/** How long somebody lasts: health, armor and dodging together */
const toughness = (s: Stats) => s.maxHp / armorFactor(s.armor) / (1 - Math.min(DODGE_MAX, Math.max(0, s.dodge)) / 100);

/** What an item does to the damage of the weapons, one by one if it is not the same for both, to how much somebody survives and to their pace. Small changes count here. */
export function itemSummary(id: ItemId, p: Pick<Player, 'stats' | 'weapons'>): string {
  const after = statsWith(p.stats, id), T = t.shop.compare, armed = p.weapons.filter(isFighting);
  const damage = (w: Held, s: Stats) => { const f = weaponFight(w.id, w.tier, s); return Math.sqrt(f.single * f.crowd); };
  const each = armed.map((w): [string, number] => [nameOf(w.id), sane(damage(w, after) / damage(w, p.stats))]), alike = each.every(([, r]) => Math.abs(r - each[0]![1]) < 0.02);
  const parts: [string, number][] = [...(alike && each[0] ? [[T.damage, each[0][1]] as [string, number]] : each), [T.toughness, toughness(after) / toughness(p.stats)], [T.pace, (100 + after.speed) / (100 + p.stats.speed)]];
  return parts.map(([label, r]) => [label, Math.round((sane(r) - 1) * 100)] as const).filter(([, n]) => n)
    .map(([label, n]) => `<span class="${n > 0 ? 'pos' : 'neg'}">${label}&nbsp;${n > 0 ? '+' : ''}${percent(t, n)}</span>`).join(' · ');
}
