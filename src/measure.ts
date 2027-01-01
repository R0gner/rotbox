/**
 * How far a dash goes or how hard a turret hits is part of the simulation and not written down in content.ts.
 * So things are tried out in an empty lab here, and the menus can never claim anything else than what happens. No DOM in here.
 */
import { rulesOf } from './sim/levels';
import { CALM, calmRadius } from './sim/levels/bullettime';
import { reloadShare } from './sim/levels/guns';
import {
  BASE_STATS, CLONE, RING, SWING, ringRate, swingSeconds, packShare, lifelineHealth, rushRadius, rushRate, byTier, raiseMost, raiseReach, raiseWindow, stockOf, DOG, DOG_STATE, UNITS, FEEDS, NOVA, STORM, stormPower, ZOMBIES, ZONES, Z_WALKER, abilityPower, abilitySlot, buildSeconds, hopping, unit, weapon, weaponAt,
  type AbilityId, type Stats, type WeaponId, type ZoneDef,
} from './sim/content';
import { HEARTS, NOVAS, worth } from './sim/levels/undead';
import { openLab } from './sim/lab';
import { WORLD_H, WORLD_W } from './sim/map';
import { Rng } from './sim/rng';
import { climber } from './sim/rung';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, PLAYER_RADIUS, Sim, TICK, moving, type GameEvent, type Player } from './sim/sim';
import { burstDamage, burstRadius, plateRange, plateUses } from './sim/levels/springplate';
import { EXIT, mostPoles } from './sim/levels/livewire';
import { THREE } from './sim/levels/shadows';
import { towerDps, towerRange } from './sim/levels/turret';
import type { Zone } from './sim/units';
import { weaponPower } from './statinfo';

interface Arena { sim: Sim; p: Player; step: (buttons?: number, walk?: number) => GameEvent[] }

function arena(): Arena {
  const sim = new Sim(1, 1), p = sim.players[0]!;
  openLab(sim);
  sim.map.solid.fill(0);
  sim.units = [];
  sim.lab!.frozen = sim.god = true;
  // Always the average roll of the dice: no critical hits, no spread
  sim.rng.next = () => 0.5;
  Object.assign(p, { x: WORLD_W / 2, y: WORLD_H / 2, face: 0, stats: { ...BASE_STATS } });
  p.weapons[0] = { id: 'pistol', tier: 1 };
  const step = (buttons = 0, walk = 0) => {
    sim.events = [];
    sim.step([{ mx: walk, my: 0, ax: 1, ay: 0, buttons }]);
    return sim.events;
  };
  step(); // buttons count as held at first
  return { sim, p, step };
}

/** What an ability does at a tier. Everything it has nothing to do with is 0. */
export interface Effect {
  distance: number; invulnerable: number; seconds: number; speed: number; attackSpeed: number; armor: number;
  /** The hardest single hit, and how far it reaches: around the player or the explosion, or straight ahead */
  damage: number; radius: number; range: number; stun: number;
  /** Damage per second to a single zombie, by fire, spikes or an ally */
  dps: number; slow: number;
  /** Allies and structures it brings, or knives it throws, and the health of one of them */
  count: number; health: number;
  /** Share of the damage of the own weapons, and of the maximum health that comes back at most */
  weapons: number; heal: number;
  /** Health points that a pack gives back */
  mends: number;
  /** Reloading faster by this share, and the health somebody goes on with after a killing blow that was blocked */
  reload: number; lifeline: number;
  /** Uses that can be saved up, if more than one */
  stock: number;
  /** Seconds until one piece of a wall stands */
  builds: number;
  /** Zombies that a spring plate throws before it is worn out */
  throws: number;
  /** Raising: seconds that the dead may have been dead */
  window: number;
}

const LONGEST = 40 / TICK;

function start(id: AbilityId, tier: number): Arena & { button: number } {
  const slot = abilitySlot(id), a = arena();
  a.p.abilities[slot] = { id, tier };
  // As many of the dead as there can be, right at the feet
  if (id === 'raise') for (let n = 0; n < raiseMost(tier); n++) a.sim.corpses.push({ x: a.p.x, y: a.p.y, type: Z_WALKER, age: 0 });
  return { ...a, button: slot ? BTN_ABILITY2 : BTN_ABILITY1 };
}

/** What happens to the player, and what appears in the arena */
function tryMotion(id: AbilityId, tier: number) {
  const { sim, p, step, button } = start(id, tier);
  const walk = () => { p.using = 0; step(0, 1); return p.x - p.px; };
  const attack = () => { p.weaponCd[0] = 0; step(BTN_PRIMARY); return p.weaponCd[0] + TICK; };
  const pace = walk(), pause = attack(), from = p.x;
  sim.bn = 0;
  step(button);
  if (id === 'wall') step(); // built when the key is released
  const states = () => Math.max(p.rage, p.vanish, hopping(p) ? 0 : p.form, p.storm, p.slowmo, p.rush);
  const lasts = states() && states() + TICK, thrown = p.storm ? 0 : sim.bn, units = sim.units.map((u) => ({ ...u }));
  let time = 0, invulnerable = Math.max(0, p.invuln), range = 0;
  // Everything on the ground as fresh as it was laid
  const zones = new Map<Zone, Zone>(), look = () => { for (const z of sim.zones) if (!zones.has(z)) zones.set(z, { ...z, life: z.life + TICK }); };
  look();
  for (; moving(p) && time < 5; time += TICK) { step(); look(); if (hopping(p)) invulnerable = time + TICK + p.invuln; }
  const distance = lasts ? 0 : Math.abs(p.x - from);
  for (; thrown && sim.bn; step()) range = Math.max(range, Math.hypot(sim.bx[0]! - from, sim.by[0]! - p.y));
  const speed = lasts && !p.storm ? walk() / pace - 1 : 0, attackSpeed = p.rage > 0 || p.rush > 0 ? pause / attack() - 1 : 0, reload = rushRate(p) - 1;
  // Forms renew their protection until they end
  for (; (p.form > 0) && time < 10; time += TICK) { step(); invulnerable = Math.max(invulnerable, time + p.invuln); }
  return { lasts, distance, invulnerable, speed, attackSpeed, reload, zones: [...zones.values()], units, thrown, range };
}

/** What happens to a dense row of zombies that starts right at the player, so that everything hits something */
function tryHits(id: AbilityId, tier: number) {
  const { sim, p, step, button } = start(id, tier), from = p.x;
  for (let d = 0; d <= 400; d++) sim.spawnZombie(Z_WALKER, from + d, p.y, 0);
  sim.zhp.fill(1e9);
  let damage = 0, reach = 0, radius = 0, stun = 0;
  const look = (events: GameEvent[]) => {
    const ring = sim.zones.some((z) => (ZONES[z.kind] as ZoneDef).grow);
    for (const e of events) {
      if (e.t === 'explosion') radius = e.r;
      if (e.t !== 'hit' || (e.flame && !ring)) continue;
      damage = Math.max(damage, e.dmg);
      reach = Math.max(reach, e.x - from - ZOMBIES[Z_WALKER]!.radius);
    }
    for (let i = 0; i < sim.zn; i++) stun = Math.max(stun, sim.zstun[i]!);
    // What burns or lies on the ground counts on its own
    sim.zburn.fill(0);
    sim.zones = sim.zones.filter((z) => (ZONES[z.kind] as ZoneDef).grow);
  };
  look(step(button));
  look(step()); // a grenade is thrown when the key is released
  for (const g of sim.grenades) g.vx = g.vy = 0;
  for (const b of sim.barrels) b.hp = 0;
  const busy = () => moving(p) || sim.bn || sim.zones.length || sim.units.length || sim.grenades.length || sim.barrels.length || sim.fuses.length;
  for (let n = 0; busy() && n < LONGEST; n++) look(step());
  return { damage, reach, radius, stun };
}

/** Allies that keep fighting are read off the units themselves instead of waiting for them */
const FIGHTS = new Set<AbilityId>(['turret', 'raise', 'sic', 'wall', 'storm', 'springplate', 'swing', 'pylon']);

function tryAbility(id: AbilityId, tier: number): Effect {
  const m = tryMotion(id, tier), power = abilityPower(tier);
  const h = FIGHTS.has(id) ? { damage: 0, reach: 0, radius: 0, stun: 0 } : tryHits(id, tier);
  const zones = m.zones.map((z) => ({ ...z, def: ZONES[z.kind] as ZoneDef })), lying = zones.filter((z) => !z.def.grow), first = m.units[0];
  const most = (all: readonly number[]) => Math.max(0, ...all);
  const fighter = first && unit(first.kind);
  const effect: Effect = {
    distance: m.distance, invulnerable: m.invulnerable, speed: m.speed, attackSpeed: m.attackSpeed, reload: m.reload, lifeline: 0,
    seconds: m.lasts || most(lying.map((z) => (z.def.stays ? 0 : z.life))) || (first && fighter?.drains ? first.life : fighter?.becomes ? 0 : (fighter?.life ?? 0)),
    armor: most(zones.map((z) => z.def.armor ?? 0)), slow: most(zones.map((z) => z.def.slow)),
    damage: h.damage, radius: h.radius || (m.distance || m.thrown ? 0 : h.reach) || most(lying.map((z) => z.r)), range: fighter?.range ?? m.range, stun: h.stun,
    dps: most([...lying.map((z) => z.def.damage * z.power), fighter?.damage ? (fighter.damage * power) / fighter.cooldown! : 0]),
    count: m.thrown || m.units.filter((u) => u.kind === first!.kind).length, health: first?.max ?? 0, weapons: 0, heal: 0,
    mends: 0, stock: stockOf(id, tier) > 1 ? stockOf(id, tier) : 0, builds: fighter?.becomes ? buildSeconds(tier) : 0, throws: 0, window: 0,
  };
  return { ...effect, ...SPECIAL[id]?.(tier, power) };
}

/** What cannot be seen from the outside, straight from the numbers the simulation uses */
const SPECIAL: Partial<Record<AbilityId, (tier: number, power: number) => Partial<Effect>>> = {
  // Its reach is where the dead lie, not how far they go
  raise: (tier, power) => ({ radius: raiseReach(tier), window: raiseWindow(tier), range: 0, dps: (UNITS.risenWalker.damage * power * worth(tier)) / UNITS.risenWalker.cooldown }),
  storm: (tier) => ({ weapons: stormPower(tier), attackSpeed: 1 / STORM.rate - 1 }),
  bullettime: (tier) => ({ radius: calmRadius(tier), slow: CALM.slow }),
  // Both hearts, where there are two
  bloodnova: (tier, power) => ({ damage: NOVA.damage * power * (NOVAS.first[tier - 1]! + (tier > 3 ? HEARTS.damage : 0)), heal: Math.round(byTier(NOVA.victims, NOVA.victimsPerTier, tier)) * NOVA.heal }),
  adrenaline: (tier) => ({ radius: rushRadius(tier), lifeline: lifelineHealth(tier) }),
  turret: (tier, power) => ({ dps: towerDps(tier, power), range: towerRange(tier) }),
  springplate: (tier, power) => ({ damage: burstDamage(power), radius: burstRadius, distance: plateRange(tier), throws: plateUses(tier), count: 0, health: 0 }),
  // Nothing happens without a pole. The crack at the end of it from level III on
  swing: (tier, power) => ({ seconds: swingSeconds(tier), radius: RING.radius, range: SWING.reach, damage: tier > 2 ? EXIT.damage * power : 0 }),
  pylon: (tier) => ({ radius: RING.radius, attackSpeed: ringRate(tier), reload: ringRate(tier), count: mostPoles(tier) }),
  // The last level has three that burst, each of them weaker
  clone: (tier, power) => (tier > 4 ? { damage: CLONE.damage * power * THREE.burst * 3 } : {}),
  medpack: (tier, power) => ({ mends: ZONES.medpack.heals * power * packShare(tier) }),
  sic: (tier, power) => ({ ...tryDog(tier), damage: DOG.pounce * power, dps: (DOG.bite * power) / DOG.biteEvery, range: DOG.range, count: 0, health: 0 }),
};

/** How long the dog holds on to its prey */
function tryDog(tier: number): Partial<Effect> {
  const { sim, p, step, button } = start('sic', tier);
  sim.spawnZombie(Z_WALKER, p.x + 200, p.y, 0);
  sim.zhp.fill(1e9);
  step(button);
  let ticks = 0;
  for (let n = 0; n < LONGEST && sim.units.length; n++) { step(); if (sim.units[0]?.state === DOG_STATE.hold) ticks++; }
  return { seconds: ticks * TICK };
}

/** How far a shot flies, measured from the player. A bow is drawn all the way first. */
function tryRange(id: WeaponId, tier: number): number {
  const { sim, p, step } = arena();
  p.x = 100;
  p.weapons[0] = { id, ...climber(tier) };
  sim.fillWeapons(p);
  for (let n = 0; !sim.bn && n < 200; n++) step(!weaponAt(id, 1).draw || p.charge < 1 ? BTN_PRIMARY : 0);
  let far = 0;
  while (sim.bn) { far = Math.max(far, Math.hypot(sim.bx[0]! - p.x, sim.by[0]! - p.y)); step(); }
  return far;
}

/** Walking speed of a character without any changes, in units per second */
function tryWalk(): number {
  const { p, step } = arena();
  step(0, 1);
  return (p.x - p.px) / TICK;
}

/** None of this ever changes, so each thing is tried out once */
function once<A extends (string | number)[], R>(measure: (...a: A) => R): (...a: A) => R {
  const known = new Map<string, R>();
  return (...a) => {
    const k = a.join();
    if (!known.has(k)) known.set(k, measure(...a));
    return known.get(k)!;
  };
}
export const abilityEffect = once(tryAbility);
const measuredRange = once(tryRange);
export const shotRange = (id: WeaponId, tier = 1) => measuredRange(id, tier);
export const walkingSpeed = once(tryWalk);
/** Damage per second of a weapon in a real fight, with reloading: to a single zombie, and to a dense crowd */
export interface Fight { single: number; crowd: number }
const FIGHT_SECONDS = 12;
/** Health of everybody in the crowd: between a walker and a brute. They die and others take their place, because some weapons do something then. */
const CROWD_HEALTH = 60;
/** So many steps of the game between two looks at the clock */
const SLICE = 24;
/** A generator, so that it can be spread over several frames */
function* tryFight(id: WeaponId, tier: number, stats: Stats, crowd: boolean): Generator<undefined, number> {
  const { sim, p, step } = arena(), dice = new Rng(7), melee = weapon(id).kind === 'melee';
  sim.rng.next = () => dice.next();
  // Critical hits are added afterwards, luck would only blur a comparison
  Object.assign(p, { stats: { ...stats, crit: 0 } });
  p.weapons[0] = { id, ...climber(tier) };
  sim.fillWeapons(p);
  const near = melee ? 45 : Math.min(150, weaponAt(id, tier).range! * 0.5), at: [number, number][] = [];
  if (crowd) for (let row = 0; row < 4; row++) for (let n = -2; n <= 2; n++) at.push([near + row * 32, n * 32]);
  else at.push([near, 0]);
  const home = { x: p.x, y: p.y }, before = p.damage, { takes } = rulesOf(id, tier), ids = at.map(() => -1);
  /** Nobody is pushed out of place, and whoever has died is replaced */
  const line = (n: number) => {
    const [x, y] = at[n]!;
    let i = ids[n]! < 0 ? -1 : sim.zid.subarray(0, sim.zn).indexOf(ids[n]!);
    if (i < 0) {
      i = sim.zn;
      sim.spawnZombie(Z_WALKER, home.x + x, home.y + y, 0);
      ids[n] = sim.zid[i]!;
      sim.zhp[i] = sim.zmax[i] = crowd ? CROWD_HEALTH : 1e9;
    }
    // Time stands still for whoever is frozen, but a blow stuns nobody for ever
    sim.zstun[i] = Math.max(0, sim.zstun[i]! - TICK);
    if (takes && sim.bn > 0) return;
    sim.zx[i] = home.x + x; sim.zy[i] = home.y + y; sim.zkx[i] = sim.zky[i] = 0;
  };
  for (let n = 0; n < FIGHT_SECONDS / TICK; n++) {
    Object.assign(p, home, { kx: 0, ky: 0 });
    for (let z = 0; z < at.length; z++) line(z);
    sim.coins = [];
    step(!weaponAt(id, tier).draw || p.charge < 1 ? BTN_PRIMARY : 0);
    if (n % SLICE === SLICE - 1) yield;
  }
  return ((p.damage - before) / FIGHT_SECONDS) * (1 + Math.min(1, Math.max(0, stats.crit) / 100));
}
const fights = new Map<string, Fight>();
const MOST_FIGHTS = 600;
function* bothFights(id: WeaponId, tier: number, stats: Stats): Generator<undefined, Fight> {
  return { single: yield* tryFight(id, tier, stats, false), crowd: yield* tryFight(id, tier, stats, true) };
}
const nameOfFight = (id: WeaponId, tier: number, stats: Stats) => `${id} ${tier} ${Object.values(stats).join()}`;
/** Begun by fightsFor() and not done yet */
const begun = new Map<string, Generator<undefined, Fight>>();
/** Goes on until it is done, or until the time is over */
function finish(k: string, work: Generator<undefined, Fight>, until = Infinity): Fight | null {
  for (;;) {
    const { done, value } = work.next();
    if (done) {
      begun.delete(k);
      if (fights.size >= MOST_FIGHTS) fights.delete(fights.keys().next().value!);
      fights.set(k, value);
      return value;
    }
    if (performance.now() >= until) return null;
  }
}
/** Tried out once for every weapon, tier and set of stats */
export function weaponFight(id: WeaponId, tier: number, stats: Stats): Fight {
  const k = nameOfFight(id, tier, stats);
  return fights.get(k) ?? finish(k, begun.get(k) ?? bothFights(id, tier, stats))!;
}
export type Wanted = readonly [id: WeaponId, tier: number, stats: Stats];
/** Whether it takes no time any more. Trying it out takes some 30 ms, longer than a frame. */
export const fightKnown = (...[id, tier, stats]: Wanted): boolean => fights.has(nameOfFight(id, tier, stats));
/** Tries these out without holding up a menu: call it once per frame with everything that is needed, the most urgent first, and how many milliseconds it may take */
export function fightsFor(wanted: readonly Wanted[], ms: number): void {
  const until = performance.now() + ms, open = new Map(wanted.filter((w) => !fightKnown(...w)).map((w) => [nameOfFight(...w), w]));
  for (const k of begun.keys()) if (!open.has(k)) begun.delete(k);
  for (const [k, [id, tier, stats]] of open) {
    const work = begun.get(k) ?? bothFights(id, tier, { ...stats });
    begun.set(k, work);
    if (!finish(k, work, until) || performance.now() >= until) return;
  }
}
/** How far a melee weapon reaches, measured from the middle of the character */
export const meleeRange = (id: WeaponId, tier = 1) => weaponAt(id, tier).range! + PLAYER_RADIUS;

/** Damage per second at a tier, all pellets hitting one target, without critical hits. reloading: on average over emptying the weapon and loading it again. */
export function weaponDps(id: WeaponId, tier: number, reloading = false): number {
  const d = weaponAt(id, tier), { hit, pellets, rate } = weaponPower(id, tier, BASE_STATS), damage = hit * pellets;
  if (!reloading || !d.feed) return damage * rate;
  const reload = d.reload! * (FEEDS[d.feed].single ? d.capacity! : 1) * reloadShare(id, tier);
  return (damage * d.capacity!) / ((d.capacity! - 1) * d.cooldown + Math.max(d.cooldown, reload));
}
