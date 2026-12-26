/** Items with a catch in words: what they give and cost, and whose fault the next wave is. No DOM in here. */
import { t } from './i18n';
import { coins, modifiers, num, playerName } from './markup';
import { FAST_SECONDS, NO_OMEN, crowding, fastLimit, item, payout, type ItemId, type Omen, type OmenId, type Stats } from './sim/content';
import { blame } from './sim/omens';
import type { Sim } from './sim/sim';
import { percent } from './statinfo';

/** These are counted, everything else is a percentage */
const COUNTED: ReadonlySet<OmenId> = new Set<OmenId>(['bosses', 'dark']);
/** Always both sides of it: how many there are and what each of them endures */
function shift(n: number): string {
  const times = crowding({ ...NO_OMEN, shift: n }), change = (factor: number) => `${factor > 1 ? '+' : ''}${percent(t, (factor - 1) * 100)}`;
  return t.omens.shift(change(times), change(1 / times));
}
const omen = (what: OmenId, n: number): string => {
  if (what === 'shift') return shift(n);
  return t.omens[what](COUNTED.has(what) ? num(n) : percent(t, n));
};
/** What it does to everybody is never good news, except for a shift: who likes it depends on how they fight */
const omens = (all: Partial<Omen>): string[] => (Object.entries(all) as [OmenId, number][]).map(([k, n]) => `<span${k === 'shift' ? '' : ' class="neg"'}>${omen(k, n)}</span>`);

/**
 * Everything an item does, one entry for each effect or, where it has a time or a condition, for all with the same one.
 * wave: the last one, so that coins and seconds are those of the shop after it. Without it they are those of the first shop.
 */
export function itemEffects(id: ItemId, said = t, wave?: number): string[] {
  const { mods, next, nextWave, everyWave, grows, wins, coins: now } = item(id), w = wave ?? 1, o = said.omens;
  const under = (title: string, all: readonly string[]) => (all.length ? [`<span class="when">${title}</span> ${all.join(', ')}`] : []);
  const cash = (n: number, when = '') => `<span class="pos">+${coins(payout(n, when ? w : w + 1))} ${when}</span>`.replace(' </span>', '</span>');
  const seconds = wave === undefined ? o.fastAnywhere(num(FAST_SECONDS)) : o.wins.fast(num(fastLimit(w + 1), 0));
  const change = (m: Partial<Stats> = {}) => modifiers(m, said);
  return [
    ...(now ? [cash(now, o.now)] : []), ...change(mods),
    ...under(o.next, [...change(next), ...omens(nextWave ?? {})]),
    ...under(o.every, omens(everyWave ?? {})),
    ...under(o.grows, change(grows)),
    ...(wins ? under(wins.when === 'fast' ? seconds : o.wins[wins.when](''), [...(wins.coins ? [cash(wins.coins)] : []), ...change(wins.mods)]) : []),
  ];
}

/** The lines below the stats of a selected offer: whatever is not about the stats of the buyer right now */
export const catches = (id: ItemId, wave: number): string => {
  const { nextWave, everyWave, grows, wins } = item(id), o = t.omens;
  const all = (when: string, what: Partial<Omen> | undefined) => (what ? `<div><b>${omens(what).join(', ')}</b><i>${when} ${o.all}</i></div>` : '');
  const later = grows || wins ? itemEffects(id, t, wave).at(-1)! : '';
  return `${all(o.next, nextWave)}${all(o.every, everyWave)}${later && `<div>${later}</div>`}`;
};

/** What is different in the coming wave, or in the one that begins, and who has done it. HTML, empty if it is a usual one. */
export function notice(sim: Sim): string {
  const by = new Map<string, string[]>();
  for (const { what, n, who } of blame(sim)) { const names = who.map((pid) => playerName(pid)).join(', '); by.set(names, [...(by.get(names) ?? []), omen(what, n)]); }
  return [...by].map(([names, all]) => `<span>${all.join(', ')} (${names})</span>`).join(' · ');
}
