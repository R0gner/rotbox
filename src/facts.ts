/** What exactly a form does, for whoever wants to know: how often, how hard, how far, how long, and for whom not. Every number comes from `facts` of its entry in src/sim/levels, nothing is written by hand. No DOM in here. */
import { t } from './i18n';
import { num } from './markup';
import type { Line } from './offers';
import { DUEL, SHIELD, ZONES, gearScale, levelPower, shockOf, trapPower, weapon, weaponAt, type WeaponId } from './sim/content';
import { entryOf } from './sim/levels';
import type { Change, Facts } from './sim/levels/types';
import { TICK, type Player, type Sim } from './sim/sim';
import { toolWait } from './sim/tools';
import { percent, shareOf, weaponPower } from './statinfo';
import { changeBy } from './compare';
import { degrees, rangeOf, seconds } from './values';

/** hit: what a normal attack of this level does, and was: of the level before, null if there is nothing to compare with. rate, paced: the same for attacks per second */
interface Seen { id: WeaponId; rung: number; from: number | null; arena: boolean; hit: number; was: number | null; rate: number; paced: number | null; deals: (base: number) => number; heats: (base: number) => number }
type Show<K extends keyof Facts> = (v: NonNullable<Facts[K]>, s: Seen) => Omit<Line, 'label'>;

const plain = (next: string): Omit<Line, 'label'> => ({ now: '', next, by: '', mood: '', only: true });
const damage = (v: number) => num(v, v < 10 ? 1 : 0);
const share = (v: number) => percent(t, v * 100);
const plus = (v: number) => plain(`+${share(v)}`);
/** Before and after. Without anything before it only what is */
const step = (was: number | null, is: number, show: (v: number) => string): Omit<Line, 'label'> =>
  (was === null || show(was) === show(is) ? plain(show(is)) : { now: show(was), next: show(is), by: changeBy(is / was), mood: is > was ? 'pos' : 'neg' });
/** The same where less is better, or neither */
const turned = (l: Omit<Line, 'label'>, mood: 'less' | 'neither'): Omit<Line, 'label'> => (l.mood ? { ...l, mood: mood === 'neither' ? '' : l.mood === 'pos' ? 'neg' : 'pos' } : l);
const perSecond = (v: number) => t.shop.perSecond(num(v));
/** before: what it was if the form does not say so, null if nobody can know */
const change = (v: Change, before: number | null, s: Seen, show: (v: number) => string): Omit<Line, 'label'> => {
  const [was, is] = typeof v === 'number' ? [before, v] : v;
  return step(s.from && was, is, show);
};
const often = (v: NonNullable<Facts['often']>) => (typeof v === 'number' ? t.facts.every(v) : v === 'perfect' ? `${t.facts.when[v]} (${seconds(SHIELD.perfect)})` : t.facts.when[v]);
/** Another player shakes a stun off sooner */
const stunned = (v: number, arena: boolean) => (arena ? Math.min(DUEL.stunMost, v * DUEL.stun) : v);
const whole = (v: number) => num(Math.round(v));

/** In this order they stand on the page */
const SHOWN: { [K in keyof Facts]-?: Show<K> } = {
  often: (v) => plain(often(v)),
  same: (v) => plain(t.facts.same(v)),
  blocks: (v) => plain(t.facts.blocks(v)),
  kills: (v) => plain(t.facts.kills(v)),
  draws: (v) => plain(t.facts.draws(v)),
  after: (v) => plain(t.facts.inARow(v)),
  wait: (v) => plain(seconds(v)),
  window: (v) => plain(seconds(v * TICK)),
  shots: (v, s) => step(s.from && (weaponAt(s.id, s.from).pellets ?? 1), v, whole),
  hit: (v, s) => step(s.was, s.hit * v, damage),
  strikes: (v) => plain(t.facts.times(v)),
  rate: (v, s) => (typeof v === 'number' && s.rate ? step(s.paced, s.rate * v, perSecond) : change(v, null, s, share)),
  next: (v, s) => turned(step(s.paced && 1 / s.paced, v / s.rate, seconds), 'less'),
  spread: (v, s) => turned(step(s.from && weaponAt(s.id, s.from).spread!, weaponAt(s.id, s.rung).spread! * v, (a) => `±${degrees(a)}`), 'neither'),
  extra: ([n, part], s) => plain(`${n > 1 ? `${num(n)} × ` : ''}${damage(s.hit * part)}`),
  deals: (v, s) => { const [times, base] = typeof v === 'number' ? [1, v] : v; return plain(`${times > 1 ? `${num(times)} × ` : ''}${damage(s.deals(base))}`); },
  burns: ([dps, long], s) => plain(t.facts.burning(damage(s.heats(dps)), seconds(long))),
  grows: (v) => plus(v),
  most: (v) => plus(v),
  far: (v) => plus(v),
  weak: (v) => plus(v),
  below: (v) => plain(share(v)),
  passes: (v) => plain(t.facts.times(v)),
  passesLast: (v) => plain(t.facts.times(v)),
  arc: (v, s) => step(s.from && weaponAt(s.id, s.from).arc!, v, degrees),
  range: (v, s) => step(s.from && rangeOf(s.id, s.from), rangeOf(s.id, s.rung) + weaponAt(s.id, s.rung).range! * (v - 1), whole),
  reach: (v) => plain(whole(v)),
  radius: (v) => plain(whole(v)),
  targets: (v) => plain(whole(v)),
  push: (v, s) => step(s.from && (weaponAt(s.id, s.from).knock || null), weaponAt(s.id, s.rung).knock * v, whole),
  stun: (v, s) => plain(seconds(stunned(v, s.arena))),
  flees: (v) => plain(seconds(v)),
  lasts: (v) => plain(seconds(v)),
  slow: (v, s) => plain(share(s.arena ? v * DUEL.slow : v)),
  guard: (v, s) => step(s.from && weaponAt(s.id, s.from).arc!, v, degrees),
  through: (v, s) => turned(change(v, 1, s, share), 'less'),
  friends: (v, s) => turned(change(v, 1, s, share), 'less'),
  wears: (v, s) => turned(change(v, 1, s, share), 'less'),
  shares: (v) => plain(share(v)),
  rest: (v, s) => turned(change(v, null, s, seconds), 'less'),
  strength: (v, s) => change(v, null, s, share),
  full: (v, s) => turned(change(v, null, s, seconds), 'less'),
  mends: (v) => plain(t.facts.perSecond(share(v))),
  move: (v, s) => step(s.from && weaponAt(s.id, s.from).move, v, share),
  walk: (v, s) => step(s.from && weaponAt(s.id, s.from).move, weaponAt(s.id, s.rung).move * v, share),
  bosses: (v) => plain(v === 'none' ? t.facts.none : t.facts.only(seconds(v))),
};
/** What it is in this mode. There are no bosses in the arena. */
export function factsOf(id: WeaponId, rung: number, arena: boolean): Facts {
  const { facts = {}, duel = {} } = entryOf(id, rung) ?? {};
  return Object.fromEntries(Object.entries(arena ? { ...facts, bosses: null, ...duel } : facts).filter(([, v]) => v !== null));
}
/** from: the level before, to show what changes. null: only what is */
export function factLines(sim: Sim, p: Player, id: WeaponId, rung: number, from: number | null): Line[] {
  const { kind } = weapon(id), part = shareOf(sim, p) ?? 1;
  const deals = (base: number) => sim.damageOf(p, base * (id === 'trap' ? trapPower(rung) : levelPower(id, rung)) * gearScale(sim.wave), kind === 'tool' ? 'other' : 'melee') * part;
  const heats = (base: number) => sim.damageOf(p, base * levelPower(id, rung) * gearScale(sim.wave), 'fire') * part;
  if (kind === 'tool') {
    const bolt = (n: number) => sim.damageOf(p, shockOf(n).damage * gearScale(sim.wave), 'other') * part;
    const hit = id === 'defib' ? bolt(rung) : deals(ZONES.spikes.damage), was = from ? (id === 'defib' ? bolt(from) : sim.damageOf(p, ZONES.spikes.damage * trapPower(from) * gearScale(sim.wave), 'other') * part) : null;
    const rate = 1 / toolWait(id, rung, p.stats.cooldown), paced = from ? 1 / toolWait(id, from, p.stats.cooldown) : null;
    return linesOf(factsOf(id, rung, !!sim.arena), { id, rung, from, arena: !!sim.arena, hit, was, rate, paced, deals, heats });
  }
  if (kind !== 'melee' && kind !== 'ranged') return linesOf(factsOf(id, rung, !!sim.arena), { id, rung, from, arena: !!sim.arena, hit: 0, was: null, rate: 0, paced: null, deals, heats });
  const power = (n: number) => weaponPower(id, n, p.stats, part), now = power(rung), before = from ? power(from) : null;
  return linesOf(factsOf(id, rung, !!sim.arena), { id, rung, from, arena: !!sim.arena, hit: now.hit, was: before && before.hit, rate: now.rate, paced: before && before.rate, deals, heats });
}
function linesOf(f: Facts, s: Seen): Line[] {
  const line = <K extends keyof Facts>(k: K): Line => ({ label: k === 'hit' && f.shots ? t.facts.each : t.facts.labels[k], ...(SHOWN[k] as Show<K>)(f[k]!, s) });
  return (Object.keys(SHOWN) as (keyof Facts)[]).filter((k) => f[k] !== undefined).map(line);
}
