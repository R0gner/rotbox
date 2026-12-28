/**
 * Saves a local run and restores it so that it continues exactly where it was. Stores state only:
 * balancing comes from content.ts of whatever version loads the save.
 */
import {
  ABILITIES, BOT_SKILLS, CHARACTERS, DEFAULT_CHARACTER, GOAL, ITEMS, NO_OMEN, OMEN_LEAST, OMEN_MOST, type Omen, type OmenId, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, ZOMBIES, UNITS, ZONES, abilitySlot, capacity, characterStats, fits, weapon, weaponTierFactor, type AbilityId, type CharacterId, type ItemId, type Stats, type UnitKind, type WeaponId, type ZoneKind, type Held,
} from './content';
import { formsOf, takeForm } from './forms';
import { COLS, ROWS, type Prop } from './map';
import { rungOf } from './rung';
import { SOURCES, readTally, type Tally } from './tally';
import { BARREL_KINDS } from './barrels';
import type { Coin } from './coins';
import type { Clod, Trail } from './bosses/digger';
import { MAX_BULLETS, MAX_ZOMBIES, Sim, type Barrel, type EnemyShot, type Fuse, type Grenade, type Offer, type Phase, type Player } from './sim';
import type { Arena } from './arena';
import type { Corpse } from './corpses';
import { usualXp, type Arm } from './learning';
import { CRATE_KINDS, FIND_KINDS, ownArms, type Arrival, type Aside, type Crate, type Find } from './crates';
import { GENERATOR_STATES, type Generator } from './generator';
import type { Drop } from './supply';
import type { Trophy } from './spoils';
import type { Due } from './levels/types';
import { walls, type Unit, type Zone } from './units';

/** One for each of four players in the arena, see sideOf */
const MAX_SIDES = 5;
/** Raise it only when old saves can no longer be read. */
export const SAVE_VERSION = 1;

export const ZOMBIE_ARRAYS = ['zx', 'zy', 'zpx', 'zpy', 'zkx', 'zky', 'zhp', 'zmax', 'zrot', 'zspd', 'zcd', 'zflash', 'zstun', 'zrise', 'zstate', 'zt', 'ztype', 'zlos', 'zid', 'zwalk', 'zburn', 'zbdps', 'zbown', 'zbsrc', 'zbgen', 'zchar', 'zair', 'zchill', 'zfear', 'zmark', 'zmarkt', 'zmarkby', 'zmarkof', 'zfly', 'zflyby', 'zflytier', 'zelite', 'zwet', 'zlop', 'znext', 'zblows', 'zraised', 'zdives', 'zprey'] as const;
/** Older saves do not have these: nothing burns or is marked then, nobody is elite, and bullets are those of level I */
const LATER = new Set<string>(['zburn', 'zbdps', 'zbown', 'zbsrc', 'zbgen', 'zchar', 'zair', 'zchill', 'zfear', 'zmark', 'zmarkt', 'zmarkby', 'zmarkof', 'zfly', 'zflyby', 'zflytier', 'zelite', 'zwet', 'zlop', 'znext', 'zblows', 'zraised', 'zdives', 'zprey', 'blevel', 'bmode', 'bcount']);
export const BULLET_ARRAYS = ['bx', 'by', 'bpx', 'bpy', 'bvx', 'bvy', 'blife', 'bmax', 'bdmg', 'bknock', 'bpierce', 'bblast', 'bowner', 'bcrit', 'bflame', 'bsource', 'blevel', 'bmode', 'bcount'] as const;

/** Everything in saveSim() except the large flat typed arrays (which binary checkpoints copy raw). */
export function saveSimHeader(sim: Sim) {
  const { phase, wave, tick, time, god, friendlyFire, endless, toSpawn, arena, omen, guests, players, shots, grenades, units, zones, clods, trails, corpses, barrels, crates, finds, arrivals, loot, drop, generator, told, coins, trophies, claim, due } = sim;
  const { props, lamps } = sim.map;
  return {
    version: SAVE_VERSION,
    levels: MAX_ABILITY_TIER,
    rng: sim.rng.state,
    phase, wave, tick, time, god, friendlyFire, endless, toSpawn, arena, omen, guests,
    ...sim.internals,
    map: { props, lamps },
    players, shots, grenades, units, zones, clods, trails, corpses, barrels, crates, finds, arrivals, loot, drop, generator, told, coins, trophies, claim, due,
  };
}

/** Parts of the result still point into the running sim, so turn it into JSON right away. Events are left out. */
export function saveSim(sim: Sim) {
  const rows = <K extends (typeof ZOMBIE_ARRAYS | typeof BULLET_ARRAYS)[number]>(names: readonly K[], n: number) =>
    Object.fromEntries(names.map((k) => [k, Array.from(sim[k].subarray(0, n))])) as Record<K, number[]>;
  const header = saveSimHeader(sim);
  return {
    ...header,
    map: { ...header.map, solid: Array.from(sim.map.solid), dist: Array.from(sim.map.dist) },
    zombies: rows(ZOMBIE_ARRAYS, sim.zn),
    bullets: rows(BULLET_ARRAYS, sim.bn),
    bulletHits: Array.from(sim.bulletHits.subarray(0, sim.bn * 4)),
  };
}

/** null for anything this version cannot read: a damaged save, another version, unknown content. */
export function loadSim(data: unknown): Sim | null {
  try {
    return read(data, false);
  } catch {
    return null;
  }
}

/** Restores everything except the flat typed arrays (caller populates map.solid, map.dist, zombies, bullets, bulletHits). */
export function loadSimHeader(data: unknown): Sim | null {
  try {
    return read(data, true);
  } catch {
    return null;
  }
}

// ── Checks. Each one throws on a value the game could not work with. ──

type Check<T> = (v: unknown) => T;
type Shape<T> = { [K in keyof T]: Check<T[K]> };

function check(ok: boolean): asserts ok {
  if (!ok) throw new Error('bad save');
}
/** JSON turns NaN and Infinity into null, so those are rejected here too. */
const num: Check<number> = (v) => (check(typeof v === 'number' && Number.isFinite(v)), v);
const int = (min: number, max = Number.MAX_SAFE_INTEGER): Check<number> => (v) => {
  const n = num(v);
  check(Number.isInteger(n) && n >= min && n <= max);
  return n;
};
const bool: Check<boolean> = (v) => (check(typeof v === 'boolean'), v);
const obj: Check<Record<string, unknown>> = (v) => (check(typeof v === 'object' && v !== null && !Array.isArray(v)), v as Record<string, unknown>);
/** For values that older saves do not have */
const maybe = <T>(item: Check<T>): Check<T | undefined> => (v) => (v === undefined ? v : item(v));
const list = <T>(item: Check<T>, min = 0, max = 10000): Check<T[]> => (v) => {
  check(Array.isArray(v) && v.length >= min && v.length <= max);
  return v.map(item);
};
const shape = <T>(fields: Shape<T>): Check<T> => (v) => {
  const o = obj(v);
  return Object.fromEntries(Object.entries<Check<unknown>>(fields).map(([k, f]) => [k, f(o[k])])) as T;
};
const id = <T extends object>(table: T): Check<keyof T & string> => (v) => (check(typeof v === 'string' && Object.hasOwn(table, v)), v as keyof T & string);
const oneOf = <T extends string>(all: readonly T[]): Check<T> => (v) => (check(all.includes(v as T)), v as T);
const pair = <T>(item: Check<T>): Check<[T, T]> => (v) => list(item, 2, 2)(v) as [T, T];
/** Raise Dead used to bring skeletons */
const unitKind: Check<UnitKind> = (v) => (v === 'skeleton' ? 'risenWalker' : id(UNITS)(v));
/** Tar of a molotov used to be of another kind while it burnt */
const zoneKind: Check<ZoneKind> = (v) => (v === 'burntar' ? 'tar' : id(ZONES)(v));
/** A tier above the current maximum can only come from older balancing. */
const tier = (most: number): Check<number> => (v) => Math.min(most, int(1)(v));
const gear = <T extends object>(table: T, maxTier: number) => shape<{ id: keyof T & string; tier: number }>({ id: id(table), tier: tier(maxTier) });
/** A weapon with its forms. One that there is not (any more) is the first one. */
const held: Check<Held> = (v) => {
  const w = gear(WEAPONS, MAX_WEAPON_TIER)(v), rung = rungOf({ tier: w.tier, forms: int(0)(obj(v).forms ?? 0) });
  return formsOf(w.id, w.tier).includes(rung) ? takeForm<Held>(w, rung) : w;
};
const arm: Check<Arm> = (v) => {
  const { xp } = obj(v);
  return { ...held(v), ...(xp !== undefined && { xp: num(xp) }) };
};

/** Older saves say at which level it was locked */
const wasLocked = (v: unknown): true => { check(v === true || (typeof v === 'object' && v !== null)); return true; };
const offer: Check<Offer> = (v) => {
  const o = obj(v), base = { price: num(o.price), sold: bool(o.sold), ...(o.locked !== undefined && { locked: wasLocked(o.locked) }) };
  const rarity = int(0, 3)(o.rarity) as 0 | 1 | 2 | 3;
  if (o.kind === 'item') return { kind: 'item', id: id(ITEMS)(o.id), rarity, ...base };
  check(o.kind === 'weapon');
  return { kind: 'weapon', ...held({ tier: 1, ...o }), rarity, ...base };
};

const items: Check<Player['items']> = (v) =>
  Object.fromEntries(Object.entries(obj(v)).map(([k, n]) => [id(ITEMS)(k), int(1)(n)])) as Partial<Record<ItemId, number>>;

/** Whatever a saved value lacks comes from the character */
const stats = (fallback: Stats): Check<Stats> => (v) => {
  const o = obj(v);
  return Object.fromEntries(Object.entries(fallback).map(([k, base]) => [k, o[k] === undefined ? base : num(o[k])])) as unknown as Stats;
};

/**
 * Some abilities have become tools of the same name, first the spike trap. A character that has a tool today but not in
 * this save gets it with the level of that ability, and keeps the better one of the two old weapons if it fits, and
 * every ability it still has. Whoever else had bought such an ability has the one of their character instead.
 */
function abilitiesToTools(o: Record<string, unknown>, more: number): Record<string, unknown> {
  // A weapon out of a crate hides the own ones, and saves with one are newer than any of this
  if (!Array.isArray(o.abilities) || o.aside) return o;
  const char = o.char === undefined ? DEFAULT_CHARACTER : id(CHARACTERS)(o.char), own = CHARACTERS[char], saved = o.abilities.map(obj);
  const moved = (v: unknown) => typeof v === 'string' && !Object.hasOwn(ABILITIES, v) && Object.hasOwn(WEAPONS, v) && weapon(v as WeaponId).kind === 'tool';
  const place = ([0, 1] as const).find((n) => weapon(own.weapons[n]).kind === 'tool'), weapons = pair(held)(o.weapons);
  if (place === undefined || weapons[place].id === own.weapons[place]) return { ...o, abilities: saved.map((a, n) => (moved(a.id) ? { ...a, id: own.abilities[n === 0 ? 0 : 1] } : a)) };
  const tool = own.weapons[place], other = place ? 0 : 1, before = saved.find((a) => a.id === tool);
  const value = (w: (typeof weapons)[number]) => weapon(w.id).price * weaponTierFactor(w.tier);
  const best = weapons.filter((w) => fits(char, other, w.id)).sort((a, b) => value(b) - value(a))[0] ?? { id: own.weapons[other], tier: 1 };
  const level = { id: tool, tier: before ? Math.min(MAX_WEAPON_TIER, int(1)(before.tier) + more) : 1 };
  return {
    ...o, weapons: place ? [best, level] : [level, best], abilities: own.abilities.map((a) => saved.find((s) => s.id === a) ?? { id: a, tier: 1 }),
    ammo: undefined, active: other, reload: 0, reload2: 0, windup: 0, form: 0, weaponCd: [0, 0], abilityCd: [0, 0],
  };
}

/** What a character has instead of an ability that it no longer has, at the same level */
const REPLACED: Partial<Record<CharacterId, Partial<Record<AbilityId, AbilityId>>>> = { engineer: { blink: 'springplate' }, gunner: { roll: 'bullettime' } };
/** fresh is a new player: whatever the save does not have keeps its value. more: levels that every ability gets on top. waves: how many are behind them */
function player(v: unknown, fresh: Player, more: number, waves: number): Player {
  const o = abilitiesToTools(obj(v), more);
  // Saves from before there were characters are all survivors
  const char = o.char === undefined ? DEFAULT_CHARACTER : id(CHARACTERS)(o.char);
  const tally: Check<Tally> = (t) => readTally(obj(t));
  const special: Partial<Shape<Player>> = {
    round: tally, last: tally, total: tally,
    id: int(fresh.id, fresh.id), char: id(CHARACTERS),
    weapons: pair(arm), used: pair(num), abilities: pair(gear(ABILITIES, MAX_ABILITY_TIER)),
    weaponCd: pair(num), abilityCd: pair(num), ammo: pair(int(0)), beat: pair(int(0, 65535)), stock: pair(int(0, 255)), after: pair(num),
    active: (a) => int(0, 1)(a) as 0 | 1,
    aside: (a) => (a === null ? null : shape<Aside>({ weapons: pair(arm), ammo: pair(int(0)), reload: num, reload2: num, weaponCd: pair(num), beat: pair(int(0, 65535)), active: (n) => int(0, 1)(n) as 0 | 1 })(a)),
    prize: (w) => (w === null ? null : id(WEAPONS)(w)),
    stats: stats(characterStats(char)), items, fresh: items, grown: items, 
    // First aid and the levels of the own gear were offers once
    offers: (all) => list(offer)(Array.isArray(all) ? all.filter((v) => !['medkit', 'ability'].includes(String(obj(v).kind))) : all),
    team: int(0, MAX_SIDES), rushTier: int(0, MAX_ABILITY_TIER), lifeline: int(0, 1),
    cpu: (c) => (c === null ? null : id(BOT_SKILLS)(c)),
  };
  const p = Object.fromEntries(Object.entries(fresh).map(([k, value]) => {
    const read = special[k as keyof Player] ?? (typeof value === 'boolean' ? bool : num);
    return [k, o[k] === undefined ? value : read(o[k])];
  })) as unknown as Player;
  const now = (a: AbilityId): AbilityId => REPLACED[char]?.[a] ?? a;
  // It starts out ready: the wait belonged to the old one
  if (now(p.abilities[0].id) !== p.abilities[0].id) p.abilityCd[0] = 0;
  for (const a of p.abilities) a.id = now(a.id);
  // Saves from before every ability had its place: each kind takes the best one there is, otherwise what the character starts with
  if (p.abilities.some((a, n) => abilitySlot(a.id) !== n)) {
    const best = (slot: 0 | 1) => p.abilities.filter((a) => abilitySlot(a.id) === slot).sort((a, b) => b.tier - a.tier)[0];
    p.abilities = [best(0) ?? { id: CHARACTERS[char].abilities[0], tier: 1 }, best(1) ?? { id: CHARACTERS[char].abilities[1], tier: 1 }];
    p.abilityCd = [0, 0];
  }
  // From before weapons had experience: as much as usual use would have brought, and only new weapons and items are for sale
  if (o.used === undefined) {
    for (const w of ownArms(p).weapons) w.xp = usualXp(waves);
    const arms = p.offers.filter((x) => x.kind === 'weapon' && (x.sold || !p.weapons.some((w) => w.id === x.id)));
    p.offers = [...arms, ...p.offers.filter((x) => x.kind === 'item')];
  }
  // Saves from before weapons could run empty: full ones for the weapons that were saved
  if (o.ammo === undefined) p.ammo = [capacity(p.weapons[0].id, p.weapons[0].tier), capacity(p.weapons[1].id, p.weapons[1].tier)];
  return p;
}

/** null: a run against zombies, also in every save from before there was an arena */
const arena = (players: number): Check<Arena | null> => (v) => {
  if (v === undefined || v === null) return null;
  const pid = int(0, players - 1), last: Check<Arena['hits'][number]> = (h) => (h === null ? null : shape<{ by: number; at: number }>({ by: pid, at: num })(h));
  return shape<Arena>({ rounds: int(1, 99), wins: list(int(0), players, players), winner: int(-1, players - 1), t: num, x: num, y: num, hits: list(last, players, players) })(v);
};

function read(data: unknown, skipArrays: boolean): Sim {
  const o = obj(data);
  check(o.version === SAVE_VERSION);
  const saved = list(obj, 1, 4)(o.players);
  const sim = new Sim(0, saved.length);
  const owner = int(0, saved.length - 1), credit = { by: maybe(int(-1, saved.length - 1)), keg: maybe(bool) };
  const old = o.levels === undefined;
  saved.forEach((p, i) => { sim.players[i] = player(p, sim.players[i]!, old ? 2 : 0, int(1)(o.wave) - (o.phase === 'wave' ? 1 : 0)); });
  check(old || o.levels === MAX_ABILITY_TIER);
  if (old) for (const p of sim.players) for (const a of p.abilities) a.tier = Math.min(MAX_ABILITY_TIER, a.tier + 2);

  sim.rng.state = int(0, 0xffffffff)(o.rng);
  sim.phase = id({ wave: 0, cleared: 0, shop: 0, goal: 0, over: 0 } satisfies Record<Phase, 0>)(o.phase);
  sim.wave = int(1)(o.wave);
  sim.tick = int(0)(o.tick);
  sim.time = num(o.time);
  sim.god = bool(o.god);
  // Older saves do not have it
  sim.friendlyFire = o.friendlyFire === undefined ? false : bool(o.friendlyFire);
  sim.arena = arena(saved.length)(o.arena);
  // Older saves are from before there was a goal: whoever is past it goes on
  sim.endless = o.endless === undefined ? !sim.arena && (sim.wave > GOAL || (sim.wave === GOAL && sim.phase === 'shop')) : bool(o.endless);
  sim.toSpawn = int(0)(o.toSpawn);
  // Older saves are from before items could change a wave, or not in every way yet
  sim.omen = o.omen === undefined ? { ...NO_OMEN } : shape<Omen>(Object.fromEntries((Object.keys(NO_OMEN) as OmenId[]).map((k) => [k, (v: unknown) => (v === undefined ? 0 : int(OMEN_LEAST[k], OMEN_MOST[k])(v))])) as Shape<Omen>)(o.omen);
  sim.guests = o.guests === undefined ? 0 : int(0, OMEN_MOST.bosses)(o.guests);
  sim.events = [];

  const pos = { x: num, y: num }, moving = { ...pos, px: num, py: num, vx: num, vy: num };
  sim.internals = {
    nextId: int(1)(o.nextId), nextShot: int(1)(o.nextShot), nextCoin: int(1)(o.nextCoin), nextUnit: int(1)(o.nextUnit ?? 1),
    spawnTotal: int(0)(o.spawnTotal), spawnAcc: num(o.spawnAcc), bossPending: int(0)(typeof o.bossPending === 'boolean' ? Number(o.bossPending) : o.bossPending), phaseT: num(o.phaseT),
    fuses: list(shape<Fuse>({ ...pos, t: num, r: num, damage: num, owner: int(-1, saved.length - 1), hurts: bool, acid: bool, kind: maybe(oneOf(BARREL_KINDS)), ...credit }))(o.fuses),
  };
  sim.shots = list(shape<EnemyShot>({ ...moving, id: int(1), life: num, damage: num }))(o.shots);
  sim.grenades = list(shape<Grenade>({ ...moving, t: num, power: num, owner, mode: maybe(int(0, 2)) }))(o.grenades);
  // Older saves have turrets instead, which only lasted for seconds
  sim.units = list(shape<Unit>({ ...pos, px: num, py: num, id: int(1), kind: unitKind, owner, face: num, hp: num, max: num, life: num, cd: num, power: num, state: maybe(num), aim: maybe(num), mended: maybe(num) }))(o.units ?? []);
  sim.clods = list(shape<Clod>({ ...pos, fx: num, fy: num, t: num, damage: num }))(o.clods ?? []);
  sim.trails = list(shape<Trail>({ a: num, w: num }))(o.trails ?? []);
  sim.zones = list(shape<Zone>({ ...pos, kind: zoneKind, owner, r: num, life: num, power: num, n: maybe(int(0, 255)) }))(o.zones ?? []);
  sim.due = list(shape<Due>({ t: num, of: oneOf(SOURCES), tier: int(1), kind: int(0), by: int(0, sim.players.length - 1), z: int(-99), x: num, y: num, dmg: num, n: num }))(o.due ?? []);
  sim.corpses = list(shape<Corpse>({ ...pos, type: int(0, ZOMBIES.length - 1), age: num }))(o.corpses ?? []);
  // Older saves only know the red ones, and no loot runner
  sim.barrels = list(shape<Barrel>({ ...pos, hp: num, kind: maybe(oneOf(BARREL_KINDS)), ...credit }))(o.barrels);
  sim.loot = o.loot === undefined ? 0 : num(o.loot);
  // Older saves are from before there were crates: the next wave brings some
  sim.crates = list(shape<Crate>({ ...pos, hp: num, kind: oneOf(CRATE_KINDS), life: maybe(num) }))(o.crates ?? []);
  sim.finds = list(shape<Find>({ ...pos, kind: oneOf(FIND_KINDS), life: num, good: maybe(bool) }))(o.finds ?? []);
  sim.arrivals = list(shape<Arrival>({ kind: oneOf(CRATE_KINDS), wait: num }))(o.arrivals ?? []);
  // Older saves are from before the supply drop and the generator
  const none = <T>(item: Check<T>): Check<T | null> => (v) => (v === undefined || v === null ? null : item(v));
  sim.drop = none(shape<Drop>({ ...pos, t: num }))(o.drop);
  sim.generator = none(shape<Generator>({ ...pos, state: oneOf(GENERATOR_STATES), t: num, by: int(-1, saved.length - 1), face: num, cd: num }))(o.generator);
  sim.told = o.told === undefined ? false : bool(o.told);
  sim.coins = list(shape<Coin>({ ...moving, id: int(1), value: num, age: num, pull: bool, out: maybe(num) }))(o.coins);
  // Older saves are from when bosses left only coins
  sim.trophies = list(shape<Trophy>(pos))(o.trophies ?? []);
  sim.claim = o.claim === undefined ? 0 : num(o.claim);

  const map = obj(o.map), tiles = COLS * ROWS;
  const prop = shape<Prop>({ c: int(0, COLS - 1), r: int(0, ROWS - 1), w: int(1, COLS), h: int(1, ROWS), variant: int(0, 3) });
  sim.map.props.splice(0, Infinity, ...list(prop)(map.props));
  sim.map.lamps.splice(0, Infinity, ...list(shape<{ x: number; y: number }>(pos))(map.lamps));
  if (skipArrays) return sim;

  sim.map.solid.set(list(int(0, 1), tiles, tiles)(map.solid));
  sim.map.dist.set(list(int(-1, tiles), tiles, tiles)(map.dist));
  sim.map.setBlocked(walls(sim.units));

  // Flat arrays: every one has to hold the same number of entries
  const fill = (names: readonly (typeof ZOMBIE_ARRAYS | typeof BULLET_ARRAYS)[number][], source: unknown, max: number): number => {
    const from = obj(source), n = list(num, 0, max)(from[names[0]!]).length;
    for (const k of names) if (k !== 'bsource' && !(LATER.has(k) && from[k] === undefined)) sim[k].set(list(k === 'ztype' ? int(0, ZOMBIES.length - 1) : num, n, n)(from[k]));
    return n;
  };
  sim.zn = fill(ZOMBIE_ARRAYS, o.zombies, MAX_ZOMBIES);
  sim.bn = fill(BULLET_ARRAYS, o.bullets, MAX_BULLETS);
  // Only for the statistics, older saves do not have it
  sim.bsource.set(list((v) => Math.min(SOURCES.length - 1, int(0)(v)), sim.bn, sim.bn)(obj(o.bullets).bsource ?? Array(sim.bn).fill(0)));
  // Negative entries are players
  sim.bulletHits.set(list(int(-saved.length), sim.bn * 4, sim.bn * 4)(o.bulletHits));
  return sim;
}
