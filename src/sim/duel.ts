/** What a hit does to a player of another side, beyond the damage: in the arena and against the opponents of the lab. Numbers in DUEL in content.ts. */
import { rungOf } from './rung';
import { ARENA, BURN, DUEL, WEAPONS, arenaShare, armorFactor, damageBoost, heated, levelPower, type WeaponId, type ZoneDef } from './content';
import { KITS } from './kits';
import { SOURCE, SOURCES, countHit } from './tally';
import { PLAYER_RADIUS, TICK, moving, type Player, type Sim } from './sim';
import type { Zone } from './units';

/** More about a hit than its damage. Everything can be left out. */
export interface Blow {
  source?: number;
  crit?: boolean;
  /** As for zombies, below 0 it pulls */
  knock?: number;
  stun?: number;
  /** Fire, spikes: it comes again and again and cannot be dodged or blocked */
  seeping?: boolean;
}

export const foes = (a: Player, b: Player): boolean => a.team !== b.team;

/** Metal gets hot: armour does not help against fire in the arena, it makes it worse */
function heat(sim: Sim, p: Player, source: number): number {
  const what = SOURCES[source]!, { armor } = p.stats;
  if (!sim.arena || armor <= 0 || !(WEAPONS[what as WeaponId]?.cat === 'fire' || ARENA.hot.includes(what))) return 1;
  return heated(armor) / armorFactor(armor);
}
/** Share of the damage that gets through */
const share = (sim: Sim, by: Player, source: number) => (sim.arena ? arenaShare(by.char, sim.headcount, sim.wave) * (ARENA.share[SOURCES[source]!] ?? 1) : 1);

/** A hit by `by` against p, who is on another side. Server and local games only. */
export function hit(sim: Sim, p: Player, by: Player, damage: number, fx: number, fy: number, blow: Blow): void {
  const { source = -1, crit = false, seeping = false } = blow, before = p.hp;
  const full = (KITS[by.char]?.deal?.(by, damage, p.burn > 0) ?? damage) * share(sim, by, source) * heat(sim, p, source);
  // Remembered before, because the hit may be the last one
  if (sim.arena) sim.arena.hits[p.id] = { by: by.id, at: sim.arena.t };
  const real = sim.hurtPlayer(p, full, fx, fy, by.id, { seeping, push: blow.knock === undefined ? undefined : blow.knock * DUEL.knock });
  if (!real) return;
  const dealt = Math.min(real, before);
  by.damage += dealt;
  if (source >= 0) countHit(by.round, source, dealt, crit, !p.alive);
  if (by.alive && by.stats.lifesteal > 0) {
    const hp = by.hp;
    by.hp = Math.min(by.stats.maxHp, hp + (dealt * by.stats.lifesteal) / 100);
    by.round.lifesteal += by.hp - hp;
  }
  if (!p.alive) return;
  if (blow.stun) daze(p, blow.stun);
  const b = BURN[SOURCES[source] as WeaponId];
  if (b && !seeping) scald(p, by, source, b.seconds, b.dps * (Object.hasOwn(WEAPONS, SOURCES[source]!) ? levelPower(SOURCES[source] as WeaponId, rungOf(by.weapons.find((w) => w.id === SOURCES[source]) ?? { tier: 1 })) : 1) * damageBoost(by.stats.damage));
  if (p.stats.thorns > 0 && !seeping && source !== SOURCE.thorns && Math.hypot(by.x - p.x, by.y - p.y) < DUEL.thornsReach)
    hit(sim, by, p, (real / share(sim, p, SOURCE.thorns)) * DUEL.thorns * (p.stats.thorns / 100), p.x, p.y, { source: SOURCE.thorns });
}

/** Cannot do anything for a moment, and cannot be stunned again right afterwards: below 0 the time until then counts up */
export function daze(p: Player, seconds: number): void {
  if (p.stun === 0 && p.invuln <= 0) p.stun = Math.min(DUEL.stunMost, seconds * DUEL.stun);
}
/** Part of the prediction. True while stunned */
export function stunned(p: Player): boolean {
  if (p.stun === 0) return false;
  const held = p.stun > 0;
  p.stun = held ? p.stun - TICK : Math.min(0, p.stun + TICK);
  if (held && p.stun <= 0) p.stun = -DUEL.steady;
  return held;
}

/** Sets a player on fire, or keeps them burning. The strongest fire counts. */
export function scald(p: Player, by: Player, source: number, seconds: number, dps: number): void {
  if (KITS[p.char]?.fireproof !== undefined) return;
  if (p.burn <= 0 || dps >= p.burnDps) { p.burnDps = dps; p.burnBy = by.id; p.burnSource = source; }
  p.burn = Math.max(p.burn, seconds);
}

/** Ticks between two bites. A function, because this file may be loaded before sim.ts */
const every = () => Math.round(DUEL.bite / TICK);
/** Whoever dashes, rolls, leaps, rams or hops puts out their flames */
export function stepScalds(sim: Sim): void {
  for (const p of sim.players) {
    if (p.burn <= 0) continue;
    p.burn = p.alive && !moving(p) ? Math.max(0, p.burn - TICK) : 0;
    if (p.alive && p.burn > 0 && sim.tick % every() === 0) sim.strike(p, p.burnBy, p.burnDps * DUEL.bite, p.x, p.y, { source: p.burnSource, seeping: true });
  }
}

/** Something on the ground and the players of other sides who stand in it */
export function tread(sim: Sim, z: Zone, d: ZoneDef): void {
  const p = sim.players[z.owner]!;
  for (const o of sim.players) {
    if (!o.alive || !foes(o, p) || Math.hypot(o.x - z.x, o.y - z.y) > z.r + PLAYER_RADIUS) continue;
    // Who flies, rolls or jumps over it does not touch it
    if (o.dash > 0 || o.form > 0 || o.fly > 0) continue;
    o.slow = Math.max(o.slow, d.lure ? DUEL.challenge : d.slow * DUEL.slow);
    if (d.damage <= 0 || sim.tick % every()) continue;
    z.life -= ((d.wear ?? 0) * every()) / 8 / z.power;
    const damage = sim.damageOf(p, d.damage * z.power, 'other');
    if (d.burns) scald(o, p, SOURCE[d.source], BURN[d.source]!.seconds, damage);
    else sim.strike(o, p.id, damage * DUEL.bite, z.x, z.y, { source: SOURCE[d.source], seeping: true });
  }
}
/** The ring of an inferno has just grown from this radius */
export function passRing(sim: Sim, z: Zone, d: ZoneDef, before: number): void {
  const p = sim.players[z.owner]!;
  for (const o of sim.players) {
    const near = Math.hypot(o.x - z.x, o.y - z.y) - PLAYER_RADIUS;
    if (!o.alive || !foes(o, p) || near > z.r || (near <= before && before > d.radius)) continue;
    if (KITS[o.char]?.fireproof === undefined) sim.strike(o, p.id, sim.damageOf(p, d.damage * z.power, 'other'), z.x, z.y, { source: SOURCE[d.source], knock: 120 });
  }
}
