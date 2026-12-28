/** Items with a catch in words: what they give and cost, and whose fault the next wave is. No DOM in here. */
import { t } from './i18n';
import { icon, type SignId } from './icons';
import { changesOf, coins, num, playerName } from './markup';
import { FAST_SECONDS, NO_OMEN, crowdOf, fastLimit, isGood, item, payout, type ItemId, type Omen, type OmenId, type Stats } from './sim/content';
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

// ── At a glance ────────────────────────────────────────────────────

const ui = (id: SignId) => () => icon('ui', id), coin = () => icon('thing', 'coin'), walker = () => icon('enemy', 'walker');
/** One picture for each stat, the same wherever it is about it. Two of them share one where they mean the same to somebody. */
const STAT_SIGNS: Record<keyof Stats, () => string> = {
  maxHp: ui('heart'), bulk: ui('heart'), secondWind: ui('heart'), regen: ui('heal'), lifesteal: ui('heal'), armor: ui('shield'), taken: ui('shield'),
  dodge: () => icon('passive', 'nimble'), thorns: () => icon('passive', 'spikes'), speed: ui('move'), damage: ui('swords'), ambush: ui('swords'), ranged: ui('bullet'), melee: ui('blade'),
  attackSpeed: ui('speed'), crit: ui('burst'), pierce: ui('reach'), knock: ui('push'), endless: ui('bullet'), refund: ui('bullet'), cooldown: ui('bolt'), recharge: ui('bolt'),
  luck: ui('sparkle'), reroll: ui('reset'), greed: coin, pickup: coin,
};
const OMEN_SIGNS: Record<OmenId, () => string> = {
  count: walker, speed: walker, health: walker, damage: walker, rush: walker, shift: walker, elites: ui('crown'), runners: () => icon('enemy', 'runner'), bosses: () => icon('enemy', 'boss'), dark: ui('moon'),
};
export const statSign = (k: keyof Stats): string => STAT_SIGNS[k]();
/** From here on it is a lot of it, in percent or health */
const MUCH = 30;

/** One thing at a glance: a picture and a few words. mood: green, red, or both at once. more: a plus or a minus, for a stat that is named by a word */
export interface Glimpse { sign: string; text: string; mood: 'pos' | 'neg' | 'both'; more?: string }
/** lead: the time of everything in it, if all of it has the same one. brief: the same for little room, one word for each picture */
export interface Glance { lead: string; good: Glimpse[]; bad: Glimpse[]; brief: { lead: string; good: Glimpse[]; bad: Glimpse[] } }
/** With the word it has where there is little room */
interface Built extends Glimpse { word: string }
const first = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * An item in one line, built out of its entry, so that a new one says by itself what it does and what the catch is. Without numbers, those
 * are in the details. alone: nobody else plays, then nobody else can fall
 */
export function glanceOf(id: ItemId, said: Pick<typeof t, 'glance'> = t, wave = 1, alone = false): Glance {
  const { mods, next, nextWave, everyWave, grows, wins, coins: now } = item(id), G = said.glance, W = G.when, B = G.brief, own = G.items[id];
  const lasts = Object.keys(mods).length > 0 || !!(everyWave || grows || wins || now), lead = !lasts ? W.next : '';
  const stats = (all: Partial<Stats> = {}, when = '') => (Object.entries(all) as [keyof Stats, number][]).map(([k, n]): Built =>
    ({ sign: statSign(k), word: B.stats[k], more: isGood(k, n) ? '+' : '−', text: `${when} ${G.stats[k](n > 0, Math.abs(n) >= MUCH)}`.trim(), mood: isGood(k, n) ? 'pos' : 'neg' }));
  const waves = (all: Partial<Omen> = {}, when = '') => (Object.entries(all) as [OmenId, number][]).map(([k, n]): Built =>
    ({ sign: OMEN_SIGNS[k](), word: B.omens[k](n > 0), text: `${when} ${G.omens[k](k === 'shift' ? n > 0 : n >= MUCH)}`.trim(), mood: k === 'shift' ? 'both' : 'neg' }));
  const cash = (n: number | undefined, text: (n: string) => string, w: number): Built[] => (n ? [{ sign: coin(), word: num(payout(n, w), 0), more: '+', text: text(num(payout(n, w), 0)), mood: 'pos' }] : []);
  const soon = lead ? '' : W.next;
  const all: Built[] = [
    ...cash(now, G.now, wave + 1), ...cash(wins?.coins, G.coins, wave), ...stats(wins?.mods), ...stats(next, soon), ...stats(mods, next || now ? W.always : ''), ...stats(grows, W.grows),
    ...(wins ? [{ sign: icon('ui', 'dice'), text: G.wins[alone && wins.when === 'standing' ? 'alone' : wins.when], word: B.bet, mood: 'neg' } as const] : []), ...waves(nextWave, soon), ...waves(everyWave, W.every),
  ];
  const of = (good: boolean) => all.filter((x) => (x.mood === 'pos') === good);
  const half = (good: boolean, instead?: string): Glimpse[] => {
    const those = of(good);
    return (instead && those[0] ? [{ ...those[0], text: instead }] : those).map(({ sign, text, mood }) => ({ sign, text: first(text), mood }));
  };
  // The same picture twice says nothing new
  const words = (good: boolean): Glimpse[] => of(good).filter((x, i, those) => those.findIndex((y) => y.sign === x.sign) === i).map(({ sign, word, mood, more }) => ({ sign, text: word, mood, more }));
  return { lead: first(lead), good: half(true, own?.good), bad: half(false, (alone && own?.alone) || own?.bad), brief: { lead: lead && B.next, good: words(true), bad: words(false) } };
}
/** All of its words, as long as they are read */
export const glanceText = ({ lead, good, bad }: Glance): string => [lead, ...[...good, ...bad].map((x) => x.text)].filter(Boolean).join(' ');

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
