/** What is wrong with a zombie because of a level of some weapon: in the air, chilled, marked. Cheap, there may be hundreds. */
import { ZOMBIES } from '../sim/content';
import { TICK, type Sim } from '../sim/sim';
import { plateAir } from '../sim/levels/springplate';
import type { Renderer } from './renderer';

/** Seconds of a jump, and how high it goes. A shorter one is lower. */
const JUMP = 0.55, HIGH = 30;
/** Whoever is on the ground in the rules and not yet in the picture comes down from the highest place in so many seconds */
const DROP = 0.1;
/** Thrown by a spring plate of a level: how high */
const THROWN = [40, 40, 40, 75, 170];
/** The highest level anybody has here. Clients do not know which plate it was. */
const plateTier = (sim: Sim): number => sim.players.reduce((n, p) => (p.abilities[0].id === 'springplate' ? Math.max(n, p.abilities[0].tier) : n), 1);
/** Somebody in the air: how high it goes, how long that takes, how much of it is left, how high they are now, and when they were seen last */
export interface Flight { top: number; whole: number; left: number; high: number; seen: number }
/** Whoever was not in the picture for so long begins again */
const AWAY = 0.1;

/** How high zombie i is in this picture: down at the very moment in which the rules let it do something again */
function height(r: Renderer, sim: Sim, i: number): number {
  const id = sim.zid[i]!, up = sim.zair[i]! > 0;
  let f = r.aloft.get(id);
  if (f && r.time - f.seen > AWAY) { r.aloft.delete(id); f = undefined; }
  if (!up && !f) return 0;
  // Clients only know that somebody is in the air, not for how long
  const flies = sim.zfly[i]! > 0, tier = flies ? sim.zflytier[i]! || plateTier(sim) : 0, usual = tier ? plateAir(tier) : JUMP;
  const left = !up ? 0 : !sim.replica ? sim.zair[i]! + (1 - r.part) * TICK : f ? Math.max(0, f.left - r.passed) : usual;
  if (up && (!f || left > f.left + TICK)) {
    // Thrown again on the way: on from where they are
    const top = Math.max(f?.high ?? 0, tier ? THROWN[tier - 1]! : HIGH * Math.min(1, left / JUMP)), share = Math.asin((f?.high ?? 0) / top) / Math.PI;
    if (!f) {
      if (r.aloft.size > 300) for (const [other, { seen }] of r.aloft) if (r.time - seen > AWAY) r.aloft.delete(other);
      r.aloft.set(id, f = { top, whole: 0, left: 0, high: 0, seen: 0 });
    }
    f.top = top; f.whole = left / (1 - share);
  }
  const { top, whole, high } = f!, to = Math.sin(Math.min(1, Math.max(0, 1 - left / whole)) * Math.PI) * top;
  // Nobody is on the ground at once: also when the rules end it early
  f!.high = up ? to : Math.max(0, high - (top * r.passed) / DROP);
  f!.left = left; f!.seen = r.time;
  if (!up && f!.high <= 0) r.aloft.delete(id);
  return f!.high;
}

export const CHILLED = 0xa4dcff;
/** Within the circle of a bullet time */
export const SLOWED = 0xbdb8f4;
/** How high zombie i is right now. Also draws its marks and the frost on it. */
export function drawStatus(r: Renderer, sim: Sim, i: number, x: number, y: number): number {
  const id = sim.zid[i]!, size = ZOMBIES[sim.ztype[i]!]!.radius;
  const was = r.aloft.size > 0 && r.aloft.has(id), high = height(r, sim, i);
  // A rocket leaves sparks behind
  if (high && sim.zfly[i]! > 0 && plateTier(sim) >= 5 && Math.random() < 0.5) r.emit({ x, y: y - high, vx: Math.random() * 60 - 30, vy: 90, life: 0.3, size: 0.35, tint: 0xffb050, glow: true });
  // Down again
  if (was && !r.aloft.has(id)) {
    r.emit({ tex: r.atlas.smoke, x, y, life: 0.35, size: size / 40, grow: 1, alpha: 0.4, tint: 0xa8a090 });
  }
  if (sim.zchill[i]! > 0) r.glow.put(r.atlas.glow, x, y - high, 0, size / 30, size / 30, 0x59b8ff, 0.35);
  // Frozen stiff, not just slow
  if (sim.zchill[i]! > 0 && sim.zstun[i]! > 0) r.fxBatch.put(r.atlas.extra.iceBlock!, x, y - high, id, size / 22, size / 22, 0xffffff, 0.9);
  // Wet with fuel: dark, with a shine that runs over them
  if (sim.zwet[i]! > 0) {
    r.fxBatch.put(r.atlas.dot, x, y - high, 0, size / 5.5, size / 5.5, 0x1c2410, 0.42);
    const run = (r.time * 0.9 + id * 0.37) % 1;
    r.glow.put(r.atlas.cut, x - size * 0.5 + run * size, y - high - size * 0.25, 0.8, 0.3, 0.45, 0xb8f060, 0.7 * Math.sin(run * Math.PI));
  }
  // One pip for each mark, over the head
  const marks = Math.min(3, sim.zmark[i]!);
  for (let n = 0; n < marks; n++) {
    const px = x + (n - (marks - 1) / 2) * 9, py = y - high - size - 9;
    r.fxBatch.put(r.atlas.dot, px, py, 0, 0.85, 0.85, 0x1a0c08, 0.9);
    r.glow.put(r.atlas.dot, px, py, 0, 0.6, 0.6, 0xff7a4a, 1);
  }
  return high;
}
