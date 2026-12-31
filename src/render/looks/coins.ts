/** Coins, and what somebody sees of being healed by them. Rules in src/sim/coins.ts */
import { COINS } from '../../sim/content';
import type { Player, Sim } from '../../sim/sim';
import type { Coin } from '../../sim/coins';
import { rand, type Renderer } from '../renderer';
import type { Look } from './types';

const HEAL = 0x7dff9a;
/** A number comes when nothing was added for so many seconds, or after so many at the latest */
const HANDFUL = { pause: 0.35, most: 1.4 };

/** Since when those that come by themselves at the end of a wave are on their way */
const leaving = new WeakMap<Coin, { at: number; x: number; y: number }>();
const LEAVES = 0.25;
/** The wave is over, and whatever still comes flies to somebody */
export const comesAlong = (sim: Sim, c: Coin): boolean => sim.phase === 'cleared' && sim.claim <= 0 && c.out === undefined;

export function drawCoins(r: Renderer, sim: Sim, lerp: (a: number, b: number) => number): void {
  const A = r.atlas;
  for (const c of sim.coins) {
    // They are so quick that they would only go back and forth. src/waveend.ts has them now, behind the menus they rise and go out.
    if (comesAlong(sim, c)) {
      if (r.coinsElsewhere) continue;
      if (!leaving.has(c)) leaving.set(c, { at: r.time, x: c.px, y: c.py });
      const { at, x, y } = leaving.get(c)!, q = Math.max(0, 1 - (r.time - at) / LEAVES);
      r.things.put(A.coin, x, y - (1 - q) * 16, 0, 1, 1, 0xffffff, q);
      continue;
    }
    const x = lerp(c.px, c.x), y = lerp(c.py, c.y), left = c.out === undefined ? 1 : Math.max(0, c.out / COINS.fade), turn = c.out === undefined ? Math.abs(Math.cos(r.time * 4 + c.x)) * 0.7 + 0.3 : 1;
    r.shadows.put(A.shadow, x + 2, y + 4, 0, 0.2 * left);
    // Those that nobody gets any more turn grey, sink and go out
    r.things.put(A.coin, x, y + (1 - left) * 5, 0, turn * (0.4 + 0.6 * left), 0.4 + 0.6 * left, left < 1 ? 0x77727c : 0xffffff, left);
    if (left === 1) r.glow.put(A.glow, x, y, 0, 0.16, 0.16, 0xffc93a, 0.35);
  }
}

/** Not shown yet, by player */
const handfuls = new WeakMap<Player, { hp: number; quiet: number; age: number }>();

export const coins: Look = {
  events(r, sim, e) {
    if (e.t !== 'gathered') return;
    const p = sim.players[e.player]!, h = handfuls.get(p) ?? { hp: 0, quiet: 0, age: 0 };
    h.hp += e.hp;
    h.quiet = 0;
    handfuls.set(p, h);
    r.emit({ tex: r.atlas.glow, x: p.x + rand(-12, 12), y: p.y + rand(-8, 8), vy: rand(-70, -35), life: rand(0.3, 0.5), size: rand(0.1, 0.18), tint: HEAL, glow: true });
  },
  every(r, _sim, p, _v, x, y, dt) {
    const h = handfuls.get(p);
    if (!h || h.hp <= 0) return;
    h.quiet += dt;
    h.age += dt;
    if (h.quiet < HANDFUL.pause && h.age < HANDFUL.most) return;
    // Less than one is kept for the next handful
    const whole = Math.round(h.hp);
    if (whole) { r.label(`+${whole}`, x, y - 12, HEAL, 20); h.hp = 0; }
    h.age = h.quiet = 0;
  },
};
