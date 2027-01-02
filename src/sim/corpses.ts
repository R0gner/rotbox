/** The dead of the last seconds, for whoever can raise them: see RAISE in content.ts and kits/necromancer.ts */
import { digs } from './bosses/digger';
import { RAISE, RISEN, ZOMBIES, raiseMost, raiseReach, raiseWindow, unit } from './content';
import { formAt, rungOf } from './rung';
import { TICK, type Player, type Sim } from './sim';
import { hypot } from './hypot';

/** Where a zombie died. type: place in ZOMBIES, age: seconds since then */
export interface Corpse { x: number; y: number; type: number; age: number }

const raises = (p: Player): boolean => p.abilities[1].id === 'raise';
/** Somebody whose wand hears where one has just fallen, see levels/undead.ts */
const listens = (p: Player): boolean => p.weapons.some((w) => w.id === 'wand' && w.tier > 1 && !formAt(rungOf(w), 2));
const LONGEST = Math.max(...RAISE.window);

/** Remembers a dead zombie, as long as there is somebody who could raise or hear it, also among the bosses */
export function bury(sim: Sim, x: number, y: number, type: number): void {
  if (!sim.players.some((p) => raises(p) || listens(p)) && !digs(sim)) return;
  sim.corpses.push({ x, y, type, age: 0 });
  if (sim.corpses.length > RAISE.remember) sim.corpses.shift();
}

/** Graves in a ring around a player, within reach of the first level */
export function dig(sim: Sim, p: Player, types: readonly number[]): void {
  types.forEach((type, k) => {
    const a = p.face + 0.4 + (k / types.length) * Math.PI * 2, d = raiseReach(1) * (k % 2 ? 0.55 : 0.85);
    sim.map.collide(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, ZOMBIES[type]!.radius);
    sim.corpses.push({ x: sim.map.ox, y: sim.map.oy, type, age: 0 });
  });
}

export function stepCorpses(sim: Sim): void {
  for (const c of sim.corpses) c.age += TICK;
  if (sim.corpses.some((c) => c.age > LONGEST)) sim.corpses = sim.corpses.filter((c) => c.age <= LONGEST);
}

/** The dead that Raise Dead would bring back right now, the strongest first and then the freshest. slack: from a bit further away as well */
export function rising(sim: Sim, p: Player, slack = 0): Corpse[] {
  if (!raises(p)) return [];
  const { tier } = p.abilities[1], reach = raiseReach(tier) + slack, window = raiseWindow(tier), worth = (c: Corpse) => unit(RISEN[c.type]!).hp;
  return sim.corpses.filter((c) => c.age <= window && hypot(c.x - p.x, c.y - p.y) <= reach)
    .sort((a, b) => worth(b) - worth(a) || a.age - b.age).slice(0, raiseMost(tier));
}
