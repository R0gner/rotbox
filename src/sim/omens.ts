/**
 * Items with a catch: they change the next wave or every wave for everybody, are bets on a wave, or work only in the next one.
 * What helps belongs to the buyer alone. What they do to the zombies hits everybody in full, so everybody is told whose fault it is.
 * All of it is worked out from what the players carry (items, fresh, grown), so clients know it as well.
 */
import { NO_OMEN, OMEN_LEAST, OMEN_MOST, fastLimit, item, payout, type Feat, type ItemId, type Omen, type OmenId, type Stats } from './content';
import type { Player, Sim } from './sim';

/** Does more than add to the stats for good, or has a real price. These come on top of the usual offers. */
const PRICED: ReadonlySet<ItemId> = new Set<ItemId>(['card', 'target', 'iou']);
export const isOdd = (id: ItemId): boolean => {
  const d = item(id);
  return PRICED.has(id) || !!(d.next || d.nextWave || d.everyWave || d.grows || d.wins);
};
/** Changes the zombies, for everybody */
export const isOmen = (id: ItemId): boolean => !!(item(id).nextWave || item(id).everyWave);

const entries = <K extends string>(o: Partial<Record<K, number>> | undefined) => Object.entries(o ?? {}) as [K, number][];

/** What the items of one player do to the next wave. In the middle of a wave: to that one. */
function share(p: Player): Omen {
  const sum = { ...NO_OMEN };
  if (p.gone) return sum;
  for (const [id, n] of entries(p.items)) for (const [k, v] of entries(item(id).everyWave)) sum[k] += v * n;
  for (const [id, n] of entries(p.fresh)) for (const [k, v] of entries(item(id).nextWave)) sum[k] += v * n;
  return sum;
}
const total = (sim: Sim): Omen => {
  const sum = { ...NO_OMEN };
  if (!sim.arena) for (const p of sim.players) for (const [k, v] of entries(share(p))) sum[k] += v;
  return sum;
};
/** What all items together do to the next wave */
export function gather(sim: Sim): Omen {
  const sum = total(sim);
  for (const [k, most] of entries(OMEN_MOST)) sum[k] = Math.max(OMEN_LEAST[k], Math.min(most, sum[k]));
  return sum;
}
/** One more of this would be beyond what a wave may become */
export function tooMuch(sim: Sim, id: ItemId): boolean {
  if (!isOmen(id)) return false;
  const now = total(sim), { nextWave, everyWave } = item(id);
  return [...entries(nextWave), ...entries(everyWave)].some(([k, v]) => (v > 0 ? now[k] + v > OMEN_MOST[k] : now[k] + v < OMEN_LEAST[k]));
}

/** One line of the notice: what is different, how much, and who has done it. Whoever pulls the other way is not to blame. */
export interface Blame { what: OmenId; n: number; who: number[] }
export function blame(sim: Sim): Blame[] {
  const all = gather(sim), shares = sim.players.map(share);
  return entries(all).filter(([, n]) => n).map(([what, n]) => ({ what, n, who: sim.players.filter((_, i) => shares[i]![what] * n > 0).map((p) => p.id) }));
}

/** What everybody has achieved in the wave that is just over, by player. Before the fallen get up and the numbers are closed. */
export function judge(sim: Sim): Record<Feat, boolean>[] {
  const here = sim.players.filter((p) => !p.gone), standing = here.every((p) => !p.round.downs && !(here.length < 2 && p.round.weak)), seconds = Math.max(...here.map((p) => p.round.time), 0);
  return sim.players.map((p) => ({ survived: p.alive && !p.round.downs, unhurt: !p.round.hurt, fast: seconds <= fastLimit(sim.wave), standing }));
}

/** Nothing of it is left once its wave is over */
const passes = (id: ItemId): boolean => {
  const d = item(id);
  return !d.everyWave && !d.grows && !Object.keys(d.mods).length;
};

/** The wave is over: what was only for it ends, bets are decided, and what grows does so. */
export function settle(sim: Sim, p: Player, feats: Record<Feat, boolean>): void {
  for (const [id, n] of entries(p.fresh)) {
    const { next, wins } = item(id), won = !!wins && feats[wins.when];
    if (next) sim.change(p, next, -n);
    if (wins) sim.events.push({ t: 'bet', player: p.id, id, won });
    if (won && wins.coins) p.money += payout(wins.coins, sim.wave) * n;
    if (won && wins.mods) { grow(sim, p, id, wins.mods, n); continue; }
    if (!passes(id)) continue;
    p.items[id]! -= n;
    if (p.items[id]! <= 0) delete p.items[id];
  }
  p.fresh = {};
  if (feats.survived) for (const [id, n] of entries(p.items)) { const { grows } = item(id); if (grows) grow(sim, p, id, grows, n); }
}
function grow(sim: Sim, p: Player, id: ItemId, mods: Partial<Stats>, n: number): void {
  sim.change(p, mods, n);
  p.grown[id] = (p.grown[id] ?? 0) + n;
}

/** What an item has added to the stats of its owner for good so far, all of the same kind together */
type Carried = Pick<Player, 'items' | 'fresh' | 'grown'>;
export function given(p: Carried, id: ItemId, k: keyof Stats): number {
  const d = item(id);
  return (d.mods[k] ?? 0) * (p.items[id] ?? 0) + (d.grows?.[k] ?? d.wins?.mods?.[k] ?? 0) * (p.grown[id] ?? 0);
}
/** What it adds until the wave is over */
export const brief = (p: Carried, id: ItemId, k: keyof Stats): number => (item(id).next?.[k] ?? 0) * (p.fresh[id] ?? 0);
