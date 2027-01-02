/**
 * The prize of a boss. Every boss leaves a present where it died, and after its wave there is time to pick up everything that lies
 * there before the shop opens. Whoever walks over a present takes it for the team: only then is it drawn who gets it and what it is.
 * Numbers in SPOILS in content.ts.
 *
 * The time is part of the phase 'cleared': `claim` is above 0 as long as it runs, after it comes the usual short end.
 */
import { helps, kindles } from './benefit';
import { ITEMS, SPOILS, isBossWave, item, rarestChance, weapon, type ItemId, type Rarity } from './content';
import { ownArms, reaching } from './crates';
import { COLS, ROWS, TILE } from './map';
import { isOdd } from './omens';
import { PLAYER_RADIUS, TICK, type Player, type Sim } from './sim';
import { hypot } from './hypot';

export interface Trophy { x: number; y: number }

/** Half its size, so far it stays away from walls */
const SIZE = 16;

/** Never inside a wall, also none that somebody has built */
function freeSpot(sim: Sim, x: number, y: number): Trophy {
  const { map } = sim;
  map.collide(x, y, SIZE);
  const at = { x: map.ox, y: map.oy };
  // Out of one thing can be right into the next
  if (!map.isSolid(at.x, at.y) && !map.isBlocked(at.x, at.y)) return at;
  let best = at, near = Infinity;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const tx = (c + 0.5) * TILE, ty = (r + 0.5) * TILE, d = hypot(tx - at.x, ty - at.y);
    if (d < near && !map.isSolid(tx, ty) && !map.isBlocked(tx, ty)) { near = d; best = { x: tx, y: ty }; }
  }
  return best;
}

/** A boss has died here */
export function leaveTrophy(sim: Sim, x: number, y: number): void {
  if (sim.arena || sim.lab) return;
  const at = freeSpot(sim, x, y);
  sim.trophies.push(at);
  sim.events.push({ t: 'trophy', ...at });
}

/** More damage with weapons this player does not hold, paid for with those they do */
function backfires(p: Player, id: ItemId): boolean {
  const { mods } = item(id), held = ownArms(p).weapons.map((w) => weapon(w.id).kind);
  const uses = (sign: number) => (['ranged', 'melee'] as const).some((k) => (mods[k] ?? 0) * sign > 0 && held.includes(k));
  return uses(-1) && !uses(1);
}

/** Everything of one kind that a present for this player can hold */
export const presents = (p: Player, rarity: Rarity): ItemId[] =>
  (Object.keys(ITEMS) as ItemId[]).filter((id) => item(id).rarity === rarity && !isOdd(id) && !backfires(p, id) && kindles(p, id) && helps(p, { kind: 'item', id }));

/** Whoever has picked it up: everybody who is still in the run has the same chance, also the fallen */
function award(sim: Sim, { x, y }: Trophy): void {
  const p = sim.rng.pick(sim.players.filter((o) => !o.gone && !o.team));
  const rarest = sim.rng.next() < rarestChance(sim.wave, p.stats.luck), [first, second] = rarest ? [3, 2] as const : [2, 3] as const;
  const all = presents(p, first), id = sim.rng.pick(all.length ? all : presents(p, second));
  sim.giveItem(p, id);
  // More health does not bring anybody back
  if (!p.alive) p.hp = 0;
  sim.events.push({ t: 'award', player: p.id, id, x, y });
}

/** Once per tick, never on a client */
export function stepTrophies(sim: Sim): void {
  if (!sim.trophies.length) return;
  sim.trophies = sim.trophies.filter((o) => {
    if (!sim.players.some((p) => reaching(p) && hypot(p.x - o.x, p.y - o.y) <= SPOILS.reach + PLAYER_RADIUS)) return true;
    award(sim, o);
    return false;
  });
}

const somethingLies = (sim: Sim): boolean => sim.coins.length > 0 || sim.trophies.length > 0;

/** The wave is over. True if there is time to collect now, false if the shop comes as after every other wave. */
export function beginClaim(sim: Sim): boolean {
  if (!(isBossWave(sim.wave) || sim.omen.bosses > 0) || !somethingLies(sim)) return false;
  sim.claim = SPOILS.seconds;
  sim.events.push({ t: 'claim' });
  return true;
}

/** One tick of that time. True once it is over, what still lies there is lost then. */
export function stepClaim(sim: Sim): boolean {
  sim.claim -= TICK;
  if (sim.claim > 0 && somethingLies(sim)) return false;
  endClaim(sim);
  return true;
}

export function endClaim(sim: Sim): void {
  sim.claim = 0;
  sim.trophies = [];
}
