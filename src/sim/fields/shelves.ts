/**
 * What falls over when something explodes beside it (`Prop.tips`). It keeps its place, so no way opens or closes, but it is low from then on,
 * and whoever stood where it comes down is buried for a moment. GameMap.tipped says which ones lie there, in one number.
 */
import { TILE } from '../map';
import type { Sim } from '../sim';
import { SOURCE } from '../tally';
import { SHELF, zombieHpScale } from '../content';

/** Distance from a place to the closest point of a box */
const gap = (v: number, from: number, size: number): number => Math.max(from - v, 0, v - from - size);

/** An explosion of this size, by this player */
export function topple(sim: Sim, x: number, y: number, r: number, owner: number, credit: number): void {
  const { map } = sim;
  if (r < SHELF.blast) return;
  for (const [n, t] of map.tips.entries()) {
    const [left, top, w, h] = [t.c * TILE, t.r * TILE, t.w * TILE, t.h * TILE];
    if (map.side(n) || Math.hypot(gap(x, left, w), gap(y, top, h)) > SHELF.near) continue;
    // Away from where it was hit, over its long side
    const upright = h >= w, far = upright ? x < left + w / 2 : y < top + h / 2, to = far ? 1 : -1;
    map.tip(n, far ? 2 : 1);
    sim.events.push({ t: 'topple', n, x: left + w / 2, y: top + h / 2 });
    const bx = upright ? (far ? left + w : left - SHELF.reach) : left, by = upright ? top : far ? top + h : top - SHELF.reach;
    const bw = upright ? SHELF.reach : w, bh = upright ? h : SHELF.reach, damage = SHELF.damage * zombieHpScale(sim.wave);
    for (let i = sim.zn - 1; i >= 0; i--) {
      if (sim.zhp[i]! <= 0 || gap(sim.zx[i]!, bx, bw) > 0 || gap(sim.zy[i]!, by, bh) > 0) continue;
      sim.zstun[i] = Math.max(sim.zstun[i]!, SHELF.stun);
      sim.hurtZombie(i, damage, upright ? to * SHELF.knock : 0, upright ? 0 : to * SHELF.knock, owner, false, false, SOURCE.barrel, credit);
    }
  }
}
