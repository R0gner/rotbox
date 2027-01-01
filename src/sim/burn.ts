/** Fire: burning zombies, and what fire weapons leave behind. Numbers in BURN, FIRE and ZONES in content.ts. */
import { rungOf } from './rung';
import { BURN, FIRE, WEAPONS, ZOMBIES, damageBoost, isPrize, levelPower, weapon, weaponAt, cratePower, gearScale, type WeaponDef, type WeaponId } from './content';
import { SOURCE, SOURCES } from './tally';
import { KITS } from './kits';
import { levelIn, rulesOf } from './levels';
import { stepScalds } from './duel';
import { addZone } from './units';
import { TICK, visible, type Player, type Sim } from './sim';

/** The weapon a bullet came from, undefined for those of abilities */
export const shotDef = (source: number, level = 1): WeaponDef | undefined => (Object.hasOwn(WEAPONS, SOURCES[source]!) ? weaponAt(SOURCES[source] as WeaponId, level) : undefined);

/**
 * What counts as fire besides hits that say so (`flame`): everything in BURN. All of it together: the flames of sprayer, flamethrower and
 * fire hose, the hits of torch, flare gun, molotov and dragon cannon and what their levels do, the inferno with its ring, its storm and its
 * rays, the fire dash, the flame tower, the breath of the third head of the dog. Burning ground and arrows of fire only set alight, and
 * burning goes through sear(). Explosions are no fire, those of barrels, rockets and bloaters neither.
 */
export const isFire = (source: number): boolean => FIERY[source]!;
const FIERY = SOURCES.map((s) => Object.hasOwn(BURN, s));

/** Sets zombie i on fire, or keeps it burning. spread: how often the fire may still be passed on. */
export function ignite(sim: Sim, i: number, seconds: number, dps: number, owner: number, source: number, spread: number): void {
  if (sim.replica || sim.zhp[i]! <= 0) return;
  const lit = sim.zburn[i]! > 0;
  if (sim.zwet[i]! > 0) seconds *= FIRE.wet;
  // The strongest fire counts, and it gets the numbers
  if (!lit || dps >= sim.zbdps[i]!) { sim.zbdps[i] = dps; sim.zbown[i] = owner; sim.zbsrc[i] = source; }
  sim.zbgen[i] = lit ? Math.max(sim.zbgen[i]!, spread) : spread;
  sim.zburn[i] = Math.max(sim.zburn[i]!, seconds);
}

/** Damage per second of whatever a player sets alight with one of their weapons or abilities, before it grows with the waves. Nearly all a wire does is burning, so there it counts as melee too. */
export function heat(p: Player, id: WeaponId): number {
  const held = p.weapons.find((w) => w.id === id), own = Object.hasOwn(WEAPONS, id);
  return BURN[id]!.dps * (own ? levelPower(id, held ? rungOf(held) : 1) : 1) * damageBoost(p.stats.damage) * (own && weapon(id).cat === 'wire' ? damageBoost(p.stats.melee) : 1);
}

/** A hit: fire weapons and fire abilities set alight */
export function struck(sim: Sim, i: number, owner: number, source: number): void {
  // Only for the hit itself: what dies of it may light others
  if (searing) { searing = false; return; }
  const id = SOURCES[source] as WeaponId, b = BURN[id], p = sim.players[owner];
  if (!b || !p) return;
  // A weapon out of a crate is as strong in everybody's hands
  const prize = Object.hasOwn(WEAPONS, id) && isPrize(id);
  ignite(sim, i, b.seconds, prize ? b.dps * levelPower(id, 1) * cratePower(sim.wave) : heat(p, id) * gearScale(sim.wave), owner, source, FIRE.spread);
}

/** The damage being dealt right now is that of the burning itself. Only set until the hit has arrived. */
let searing = false;

/** Fire that hurts but does not light anew, so it keeps nobody burning */
export function sear(sim: Sim, i: number, dmg: number, owner: number, source: number): void {
  searing = true;
  sim.hurtZombie(i, dmg, 0, 0, owner, false, true, source);
  searing = false;
}

/** Damage every few ticks, and passing it on */
export function stepBurn(sim: Sim): void {
  stepScalds(sim);
  const bite = (sim.tick & 7) === 0, every = Math.round(FIRE.every / TICK);
  for (let i = 0; i < sim.zn; i++) {
    if (sim.zburn[i]! <= 0 || sim.zhp[i]! <= 0) { if (sim.zchar[i]! > 0) sim.zchar[i] = Math.max(0, sim.zchar[i]! - FIRE.char.cool * TICK); continue; }
    sim.zchar[i] = Math.min(FIRE.char.most, sim.zchar[i]! + TICK);
    sim.zburn[i] = Math.max(0, sim.zburn[i]! - TICK);
    if (sim.zbgen[i]! > 0 && (sim.tick + sim.zid[i]!) % every === 0) pass(sim, i);
    if (!bite) continue;
    // Burning is no hit: it neither flashes nor lights anew
    const flash = sim.zflash[i]!;
    sear(sim, i, sim.zbdps[i]! * 8 * TICK, sim.zbown[i]!, sim.zbsrc[i]!);
    sim.zflash[i] = flash;
  }
}

function pass(sim: Sim, i: number): void {
  const id = SOURCES[sim.zbsrc[i]!]!, wide = rulesOf(id, levelIn(sim.players[sim.zbown[i]!], id)).catches;
  let left = wide?.most ?? 2;
  sim.forNear(sim.zx[i]!, sim.zy[i]!, ZOMBIES[sim.ztype[i]!]!.radius + (wide?.reach ?? FIRE.reach), (j) => {
    if (j === i || left <= 0 || sim.zburn[j]! > 0) return;
    left--;
    const seconds = BURN[id as WeaponId]?.seconds ?? 2;
    ignite(sim, j, seconds, sim.zbdps[i]! * FIRE.passed, sim.zbown[i]!, sim.zbsrc[i]!, sim.zbgen[i]! - 1);
  });
}

/** Seconds a thrown bottle flies: as far as whoever it is aimed at, otherwise all the way */
export function lobLife(sim: Sim, p: Player, aim: number, def: WeaponDef): number {
  const max = def.range!, cx = Math.cos(aim), cy = Math.sin(aim);
  let near = max;
  const consider = (x: number, y: number) => {
    const dx = x - p.x, dy = y - p.y, along = dx * cx + dy * cy;
    if (along > 0 && Math.abs(dx * cy - dy * cx) < 45) near = Math.min(near, along);
  };
  sim.forNear(p.x + cx * max * 0.5, p.y + cy * max * 0.5, max * 0.55, (i) => consider(sim.zx[i]!, sim.zy[i]!));
  for (const o of sim.players) if (o !== p && visible(o) && (o.team !== p.team || sim.friendlyFire)) consider(o.x, o.y);
  return Math.max(90, near) / def.speed!;
}

/** Bullet i leaves fire on its way */
export function shotTrail(sim: Sim, i: number, def: WeaponDef): void {
  if ((sim.tick + i) % 7 === 0) addZone(sim, sim.players[sim.bowner[i]!]!, def.trail!, sim.bx[i]!, sim.by[i]!, weaponPower(sim, i));
}

const weaponPower = (sim: Sim, i: number): number => {
  const id = SOURCES[sim.bsource[i]!] as WeaponId;
  return levelPower(id, Math.max(1, sim.blevel[i]!));
};

/** Bullet i comes down: everything around catches fire and the ground keeps burning. True if it hurt a zombie. */
export function burstShot(sim: Sim, i: number, def: WeaponDef): boolean {
  if (sim.replica) return false;
  // Back out of the wall it may have flown into
  const inWall = sim.map.isSolid(sim.bx[i]!, sim.by[i]!), x = inWall ? sim.bpx[i]! : sim.bx[i]!, y = inWall ? sim.bpy[i]! : sim.by[i]!;
  const owner = sim.bowner[i]!, source = sim.bsource[i]!, r = def.blast ?? 70, dmg = sim.bdmg[i]!;
  let hit = false;
  sim.forNear(x, y, r, (z) => {
    hit = true;
    const a = Math.atan2(sim.zy[z]! - y, sim.zx[z]! - x);
    // Weaker towards the edge, like an explosion
    const f = 1 - 0.3 * Math.min(1, Math.hypot(sim.zx[z]! - x, sim.zy[z]! - y) / r);
    sim.hurtZombie(z, dmg * f, Math.cos(a) * def.knock, Math.sin(a) * def.knock, owner, false, true, source);
  });
  for (const b of sim.barrels) if (Math.hypot(b.x - x, b.y - y) < r) { b.hp -= dmg; if (!b.keg) b.by = owner; }
  for (const c of sim.crates) if (Math.hypot(c.x - x, c.y - y) < r) c.hp -= dmg;
  for (const p of sim.players) if (KITS[p.char]?.fireproof === undefined && Math.hypot(p.x - x, p.y - y) < r) sim.strike(p, owner, dmg * 0.6, x, y, { source, knock: def.knock });
  if (!rulesOf(SOURCES[source]!, Math.max(1, sim.blevel[i]!)).dry?.(sim, i)) addZone(sim, sim.players[owner]!, def.burst!, x, y, weaponPower(sim, i));
  sim.events.push({ t: 'ignite', x, y, r, big: source !== SOURCE.flaregun });
  return hit;
}
