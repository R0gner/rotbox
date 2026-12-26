/** Items with a catch in words: what they give and cost, and whose fault the next wave is. No DOM in here. */
import { t } from './i18n';
import { changesOf, coins, num, playerName } from './markup';
import { FAST_SECONDS, NO_OMEN, crowdOf, fastLimit, item, payout, type ItemId, type Omen, type OmenId, type Stats } from './sim/content';
import { blame } from './sim/omens';
import type { Sim } from './sim/sim';
import { percent } from './statinfo';

/** These are counted, everything else is a percentage */
const COUNTED: ReadonlySet<OmenId> = new Set<OmenId>(['bosses', 'dark']);
type Said = typeof t.omens;
/** Always both sides of it: how many there are and what each of them endures */
function shift(n: number, said: Said): string {
  const times = crowdOf({ ...NO_OMEN, shift: n }), change = (factor: number) => `${factor > 1 ? '+' : ''}${percent(t, (factor - 1) * 100)}`;
  return said.shift(change(times), change(1 / times));
}
const omen = (what: OmenId, n: number, said: Said = t.omens): string => {
  if (what === 'shift') return shift(n, said);
  return said[what](COUNTED.has(what) ? num(n) : percent(t, n));
};


/** One thing that an item does. mood: good or bad news, empty if that depends on how somebody fights. of: a stat of the buyer, the next waves of everybody, or coins */
export interface Effect { text: string; mood: 'pos' | 'neg' | ''; of: 'stat' | 'wave' | 'coins' }
/** Everything with the same time or condition. title: how it is said in full, empty for what simply lasts */
export interface Effects { when: 'always' | 'next' | 'every' | 'grows' | 'wins'; title: string; all: Effect[] }

/**
 * Everything an item does, sorted by when it does it.
 * wave: the last one, so that coins and seconds are those of the shop after it. Without it they are those of the first shop.
 */
export function effectsOf(id: ItemId, said: Pick<typeof t, 'stats' | 'omens'> = t, wave?: number): Effects[] {
  const { mods, next, nextWave, everyWave, grows, wins, coins: now } = item(id), w = wave ?? 1, o = said.omens;
  const cash = (n: number | undefined, when = ''): Effect[] => (n ? [{ text: `+${coins(payout(n, when ? w : w + 1))} ${when}`.trim(), mood: 'pos', of: 'coins' }] : []);
  const change = (m: Partial<Stats> = {}) => changesOf(m, { ...t, stats: said.stats }).map(({ text, good }): Effect => ({ text, mood: good ? 'pos' : 'neg', of: 'stat' }));
  // What it does to everybody is never good news, except for a shift: who likes it depends on how they fight
  const waves = (all: Partial<Omen> = {}) => (Object.entries(all) as [OmenId, number][]).map(([k, n]): Effect => ({ text: omen(k, n, o), mood: k === 'shift' ? '' : 'neg', of: 'wave' }));
  const seconds = wave === undefined ? o.fastAnywhere(num(FAST_SECONDS)) : o.wins.fast(num(fastLimit(w + 1), 0));
  const all: Effects[] = [
    { when: 'always', title: '', all: [...cash(now, o.now), ...change(mods)] },
    { when: 'next', title: o.next, all: [...change(next), ...waves(nextWave)] },
    { when: 'every', title: o.every, all: waves(everyWave) },
    { when: 'grows', title: o.grows, all: change(grows) },
    { when: 'wins', title: wins ? (wins.when === 'fast' ? seconds : o.wins[wins.when]('')) : '', all: wins ? [...cash(wins.coins), ...change(wins.mods)] : [] },
  ];
  return all.filter((e) => e.all.length);
}
export const coloured = (all: readonly Effect[]): string[] => all.map(({ text, mood }) => `<span${mood && ` class="${mood}"`}>${text}</span>`);
const under = (title: string, all: readonly Effect[]) => `<span class="when">${title}</span> ${coloured(all).join(', ')}`;

/** The same as HTML, one entry for each effect or, where it has a time or a condition, for all with the same one */
export const itemEffects = (id: ItemId, said = t, wave?: number): string[] =>
  effectsOf(id, said, wave).flatMap(({ when, title, all }) => (when === 'always' ? coloured(all) : [under(title, all)]));

/** One line for everything that is not about the stats of the buyer right now: coins, bets, and what it does to the waves of everybody */
export const catches = (id: ItemId, wave: number): string[] => effectsOf(id, t, wave).flatMap(({ when, title, all }) => {
  const own = when === 'grows' || when === 'wins', rest = own ? all : all.filter((e) => e.of !== 'stat');
  if (!rest.length) return [];
  if (when === 'always') return coloured(rest);
  return [`${under(title, rest)}${own ? '' : ` <span class="dim">${t.omens.all}</span>`}`];
});

/** What is different in the coming wave, or in the one that begins, and who has done it. HTML, empty if it is a usual one. */
export function notice(sim: Sim): string {
  const by = new Map<string, string[]>();
  for (const { what, n, who } of blame(sim)) { const names = who.map((pid) => playerName(pid)).join(', '); by.set(names, [...(by.get(names) ?? []), omen(what, n)]); }
  return [...by].map(([names, all]) => `<span>${all.join(', ')} (${names})</span>`).join(' · ');
}
