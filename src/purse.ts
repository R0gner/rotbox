/** What stands on the counters while the coins of a wave are still on their way: the money is there already, but they have to arrive first, see waveend.ts */
import { counted } from './whirl';

const waiting = new Map<number, { before: number; share: number }>();
export const purse = {
  /** From now on it stays at this until something arrives */
  hold(id: number, money: number): void { waiting.set(id, { before: money, share: 0 }); },
  /** share: how much of it is here, 0 to 1 */
  arrive(id: number, share: number): void { const w = waiting.get(id); if (w) w.share = Math.max(w.share, share); },
  release(): void { waiting.clear(); },
  shown({ id, money }: { id: number; money: number }): number { const w = waiting.get(id); return w ? counted(w.before, money, w.share) : money; },
};
