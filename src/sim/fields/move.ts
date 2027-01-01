/** On to another field: what comes along, where everybody stands then, and what somebody gets back to place it anew */
import { UNITS, unit, type AbilityId, type UnitKind } from '../content';
import { WORLD_H, WORLD_W } from '../map';
import { PLAYER_RADIUS, type Player, type Sim } from '../sim';
import { LARGEST_SEED } from './index';

/** Somebody gets back no more than this of one thing. It is sent in a byte. */
const MOST = 60;
/** What somebody has built, and the ability that builds it. Powder kegs are barrels. Traps last for seconds only, and their supply is full in every wave anyway. */
const BUILT: Partial<Record<UnitKind, AbilityId>> = { turret: 'turret', springplate: 'springplate', wall: 'wall', site: 'wall', pylon: 'pylon' };

/** Where somebody begins, in a circle around the middle. That is free on every field. */
export function startOf(n: number, all: number): { x: number; y: number; face: number } {
  const face = (n / all) * Math.PI * 2;
  return { x: WORLD_W / 2 + Math.cos(face) * 40 * Math.min(1, all - 1), y: WORLD_H / 2 + Math.sin(face) * 40, face };
}

/** How many of them this player has standing around, of what the ability in this place builds */
function standing(sim: Sim, p: Player, slot: 0 | 1): number {
  const { id } = p.abilities[slot];
  if (id === 'mine') return sim.barrels.filter((b) => b.keg && b.by === p.id).length;
  return sim.units.filter((u) => u.owner === p.id && BUILT[u.kind] === id).length;
}

/** In the shop, while nothing moves. Coins and bullets are gone by then, see openShop(). */
export function moveOn(sim: Sim): void {
  for (const p of sim.players) p.stock = [Math.min(MOST, standing(sim, p, 0)), Math.min(MOST, standing(sim, p, 1))];
  // Whoever walks by themselves comes along
  sim.units = sim.units.filter((u) => 'speed' in UNITS[u.kind] && !unit(u.kind).drains && !sim.players[u.owner]?.gone);
  Object.assign(sim, { zones: [], barrels: [], corpses: [], clods: [], trails: [], shots: [], due: [], fuses: [], generator: null, rail: 0, railBefore: 0 });
  const { map, players } = sim;
  map.lay({ theme: sim.themeOf(sim.wave + 1), seed: sim.rng.int(0, LARGEST_SEED) });
  for (const [i, p] of players.entries()) {
    const { x, y, face } = startOf(i, players.length);
    Object.assign(p, { x, y, px: x, py: y, face, kx: 0, ky: 0, ex: 0, ey: 0, sling: 0, backX: 0, backY: 0, spotX: x, spotY: y });
  }
  sim.units.forEach((u, i) => {
    const p = players[u.owner]!, a = p.face + 2 + (i % 3) * 0.7;
    map.collide(p.x + Math.cos(a) * 40, p.y + Math.sin(a) * 40, Math.max(PLAYER_RADIUS, unit(u.kind).radius));
    u.x = u.px = map.ox; u.y = u.py = map.oy;
  });
  // The first zombies of the next wave know the way at once
  map.updateFlow(players.filter((p) => !p.gone));
}
