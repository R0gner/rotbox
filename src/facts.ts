/** What exactly a form does, for whoever wants to know: how often, how hard, how far, how long, and for whom not. Every number comes from `facts` of its entry in src/sim/levels, nothing is written by hand. No DOM in here. */
import { t } from './i18n';
import { num } from './markup';
import type { Line } from './offers';
import { DUEL, weapon, weaponAt, type WeaponId } from './sim/content';
import { entryOf } from './sim/levels';
import type { Facts } from './sim/levels/types';
import { TICK, type Player, type Sim } from './sim/sim';
import { percent, shareOf, weaponPower } from './statinfo';
import { changeBy } from './compare';
import { rangeOf, seconds } from './values';

/** hit: what a normal attack of this level does, and was: of the level before, null if there is nothing to compare with */
interface Seen { id: WeaponId; rung: number; from: number | null; arena: boolean; hit: number; was: number | null }
type Show<K extends keyof Facts> = (v: NonNullable<Facts[K]>, s: Seen) => Omit<Line, 'label'>;

const plain = (next: string): Omit<Line, 'label'> => ({ now: '', next, by: '', mood: '', only: true });
const damage = (v: number) => num(v, v < 10 ? 1 : 0);
const share = (v: number) => percent(t, v * 100);
const plus = (v: number) => plain(`+${share(v)}`);
/** Before and after. Without anything before it only what is */
const step = (was: number | null, is: number, show: (v: number) => string): Omit<Line, 'label'> =>
  (was === null || show(was) === show(is) ? plain(show(is)) : { now: show(was), next: show(is), by: changeBy(is / was), mood: is > was ? 'pos' : 'neg' });
const often = (v: NonNullable<Facts['often']>) => (typeof v === 'number' ? t.facts.every(v) : t.facts.when[v]);
/** Another player shakes a stun off sooner */
const stunned = (v: number, arena: boolean) => (arena ? Math.min(DUEL.stunMost, v * DUEL.stun) : v);
const whole = (v: number) => num(Math.round(v));

/** In this order they stand on the page */
const SHOWN: { [K in keyof Facts]-?: Show<K> } = {
  often: (v) => plain(often(v)),
  same: (v) => plain(t.facts.same(v)),
  draws: (v) => plain(t.facts.draws(v)),
  window: (v) => plain(seconds(v * TICK)),
  shots: (v, s) => step(s.from && (weaponAt(s.id, s.from).pellets ?? 1), v, whole),
  hit: (v, s) => step(s.was, s.hit * v, damage),
  extra: ([n, part], s) => plain(`${n > 1 ? `${num(n)} × ` : ''}${damage(s.hit * part)}`),
  grows: (v) => plus(v),
  most: (v) => plus(v),
  far: (v) => plus(v),
  passes: (v) => plain(t.facts.times(v)),
  passesLast: (v) => plain(t.facts.times(v)),
  arc: (v, s) => step(s.from && weaponAt(s.id, s.from).arc!, v, (a) => `${num((a * 180) / Math.PI, 0)}°`),
  range: (v, s) => step(s.from && rangeOf(s.id, s.from), rangeOf(s.id, s.rung) + weaponAt(s.id, s.rung).range! * (v - 1), whole),
  reach: (v) => plain(whole(v)),
  radius: (v) => plain(whole(v)),
  targets: (v) => plain(whole(v)),
  stun: (v, s) => plain(seconds(stunned(v, s.arena))),
  flees: (v) => plain(seconds(v)),
  lasts: (v) => plain(seconds(v)),
  slow: (v, s) => plain(share(s.arena ? v * DUEL.slow : v)),
  mends: (v) => plain(t.facts.perSecond(share(v))),
  move: (v, s) => step(s.from && weaponAt(s.id, s.from).move, v, share),
  bosses: (v) => plain(v === 'none' ? t.facts.none : t.facts.only(seconds(v))),
};
/** What it is in this mode. There are no bosses in the arena. */
export function factsOf(id: WeaponId, rung: number, arena: boolean): Facts {
  const { facts = {}, duel = {} } = entryOf(id, rung) ?? {};
  return Object.fromEntries(Object.entries(arena ? { ...facts, bosses: null, ...duel } : facts).filter(([, v]) => v !== null));
}
/** from: the level before, to show what changes. null: only what is */
export function factLines(sim: Sim, p: Player, id: WeaponId, rung: number, from: number | null): Line[] {
  const { kind } = weapon(id);
  if (kind !== 'melee' && kind !== 'ranged') return linesOf(factsOf(id, rung, !!sim.arena), { id, rung, from, arena: !!sim.arena, hit: 0, was: null });
  const hit = (n: number) => weaponPower(id, n, p.stats, shareOf(sim, p) ?? 1).hit;
  return linesOf(factsOf(id, rung, !!sim.arena), { id, rung, from, arena: !!sim.arena, hit: hit(rung), was: from && hit(from) });
}
function linesOf(f: Facts, s: Seen): Line[] {
  const line = <K extends keyof Facts>(k: K): Line => ({ label: k === 'hit' && f.shots ? t.facts.each : t.facts.labels[k], ...(SHOWN[k] as Show<K>)(f[k]!, s) });
  return (Object.keys(SHOWN) as (keyof Facts)[]).filter((k) => f[k] !== undefined).map(line);
}
