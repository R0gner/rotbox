/**
 * Coins are worth walking for. Picked up while the wave is on they heal whoever walked, and at its end (after a boss: 10 s later, see spoils.ts) only half of the value that still
 * lies there comes by itself, the other half goes out. The money counts for everybody in the team. Numbers in COINS in content.ts.
 *
 * On a client this only moves the coins. Money and health come from the server.
 */
import { COINS, coinHeal } from './content';
import { TICK, type Player, type Sim } from './sim';
import { hypot } from './hypot';

export interface Coin {
  id: number; x: number; y: number; px: number; py: number; vx: number; vy: number; value: number; age: number;
  /** On its way to a player */
  pull: boolean;
  /** Nobody gets it any more: seconds until it is out */
  out?: number;
}

/**
 * The wave is over. Every second coin goes out, and those that fly over are worth the share of everything together that the difficulty leaves.
 * Which ones depends only on their numbers, so that clients see the same. Returns what is lost.
 */
export function divide(sim: Sim): number {
  const lying = sim.coins.filter((c) => !c.pull && c.out === undefined), sum = (list: readonly Coin[]) => list.reduce((n, c) => n + c.value, 0);
  if (!lying.length) return 0;
  const even = lying.filter((c) => c.id % 2 === 0), comes = even.length ? even : lying.slice(0, 1), all = sum(lying), share = (all * sim.rules.rest) / sum(comes);
  for (const c of comes) { c.pull = true; c.value *= share; }
  // Never set and deleted again: that would make every coin slow for the rest of the run
  for (const c of lying) if (!c.pull) c.out = COINS.fade;
  return all * (1 - sim.rules.rest);
}

/** What is still on its way when the shop opens */
export const onTheWay = (sim: Sim): number => sim.coins.reduce((n, c) => n + (c.out === undefined ? c.value : 0), 0);

/** So slow that it does not change where a coin is any more, not even in the last digit */
const STILL = 1e-14;
const slower = (v: number): number => (Math.abs(v) < STILL ? 0 : v * 0.92);

export function stepCoins(sim: Sim): void {
  const alive = sim.players.filter((p) => p.alive && !p.team), over = sim.phase === 'cleared' && sim.claim <= 0;
  if (!alive.length) return;
  if (over) divide(sim);
  const healed = new Map<Player, number>(), widest = COINS.reach * (1 + Math.max(...alive.map((p) => p.stats.pickup)) / 100), far = widest * widest * 1.0001;
  sim.coins = sim.coins.filter((c) => {
    c.px = c.x; c.py = c.y;
    c.age += TICK;
    if (c.out !== undefined) return (c.out -= TICK) > 0;
    let tp = alive[0]!, td = 1e9;
    for (const p of alive) {
      const dx = p.x - c.x, dy = p.y - c.y;
      // Most coins lie where nobody is, and the distance takes a root
      if (!c.pull && dx * dx + dy * dy > far) continue;
      const d = hypot(dx, dy);
      if (d < td) { td = d; tp = p; }
    }
    if (c.age > 0.25 && td < COINS.reach * (1 + tp.stats.pickup / 100)) c.pull = true;
    if (c.pull) {
      // It gets quicker from what it had, and never from how long it has lain there
      const { start, gain, most } = over ? COINS.home : COINS.fly, v = Math.min(most, Math.max(start, hypot(c.vx, c.vy)) + gain * TICK);
      // Whoever runs away takes it along, so it comes closer with every step
      const step = v * TICK + Math.max(0, td - hypot(tp.px - c.x, tp.py - c.y));
      // Its next step would reach them: never past them and back
      if (td < COINS.arrives + step) {
        if (!sim.replica) {
          pay(sim, c.value);
          if (!over) healed.set(tp, (healed.get(tp) ?? 0) + c.value);
        }
        sim.events.push({ t: 'coin', id: c.id, x: c.x, y: c.y, value: c.value });
        return false;
      }
      const dx = (tp.x - c.x) / td, dy = (tp.y - c.y) / td;
      c.vx = dx * v; c.vy = dy * v;
      c.x += dx * step; c.y += dy * step;
      return true;
    }
    c.vx = slower(c.vx); c.vy = slower(c.vy);
    sim.map.collide(c.x + c.vx * TICK, c.y + c.vy * TICK, 6);
    c.x = sim.map.ox; c.y = sim.map.oy;
    return true;
  });
  for (const [p, value] of healed) heal(sim, p, value);
}

/** Every coin counts for everyone, nobody steals loot */
function pay(sim: Sim, worth: number): void {
  for (const p of sim.players) {
    const value = worth * (1 + p.stats.greed / 100);
    p.money += value;
    p.round.coins += value;
  }
}

/** Only for the one who walked, and nothing beyond full health */
function heal(sim: Sim, p: Player, value: number): void {
  const hp = Math.min(p.stats.maxHp - p.hp, p.stats.maxHp * coinHeal(value, sim.wave, sim.headcount));
  if (hp <= 0) return;
  p.hp += hp;
  p.round.gathered += hp;
  sim.events.push({ t: 'gathered', player: p.id, hp });
}
