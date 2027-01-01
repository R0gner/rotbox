/**
 * Saves a local run and restores it so that it continues exactly where it was. Stores state only:
 * balancing comes from content.ts of whatever version loads the save.
 */
import {
  ABILITIES, BOT_SKILLS, DIFFICULTIES, CHARACTERS, DEFAULT_CHARACTER, GOAL, ITEMS, NO_OMEN, OMEN_LEAST, OMEN_MOST, type Omen, type OmenId, MAX_ABILITY_TIER, MAX_PLAYERS, MAX_WEAPON_TIER, WEAPONS, ZOMBIES, UNITS, ZONES, abilitySlot, bossesOf, capacity, characterStats, fits, weapon, weaponTierFactor, type AbilityId, type CharacterId, type ItemId, type Stats, type UnitKind, type WeaponId, type ZoneKind, type Held,
} from './content';
import { formsOf, takeForm } from './forms';
import { FIELD_CHOICES, LARGEST_SEED, THEME_CHOICES, THEME_IDS, type Field } from './fields';
import type { Lamp, Prop } from './fields/types';
import { BREACH, COLS, ROWS, WORLD_H, WORLD_W } from './map';
import { rungOf } from './rung';
import { SOURCES, readTally, type Tally } from './tally';
import { BARREL_KINDS } from './barrels';
import type { Enemy, Mind, Minds, Plan } from './bot';
import type { Coin } from './coins';
import type { Clod, Trail } from './bosses/digger';
import { BTN_ALL, MAX_BULLETS, MAX_ZOMBIES, Sim, type Barrel, type EnemyShot, type Fuse, type Grenade, type Offer, type Phase, type Player } from './sim';
import { sideOf, type Arena } from './arena';
import type { Corpse } from './corpses';
import { usualXp, type Arm, type Skill } from './learning';
import { CRATE_KINDS, FIND_KINDS, ownArms, type Arrival, type Aside, type Crate, type Find } from './crates';
import { GENERATOR_STATES, type Generator } from './generator';
import type { Drop } from './supply';
import type { Trophy } from './spoils';
import { LOOTER_PLACES } from './looter';
import type { Due } from './levels/types';
import { walls, type Unit, type Zone } from './units';

/** The last player of a full game in the arena, see sideOf */
const MAX_SIDES = sideOf(MAX_PLAYERS - 1);
/** Raise it only when old saves can no longer be read. */
export const SAVE_VERSION = 1;

export const ZOMBIE_ARRAYS = ['zx', 'zy', 'zpx', 'zpy', 'zkx', 'zky', 'zhp', 'zmax', 'zrot', 'zspd', 'zcd', 'zflash', 'zstun', 'zrise', 'zstate', 'zt', 'ztype', 'zlos', 'zid', 'zwalk', 'zburn', 'zbdps', 'zbown', 'zbsrc', 'zbgen', 'zchar', 'zair', 'zchill', 'zfear', 'zmark', 'zmarkt', 'zmarkby', 'zmarkof', 'zfly', 'zflyby', 'zflytier', 'zelite', 'zwet', 'zlop', 'znext', 'zblows', 'zraised', 'zdives', 'zprey', 'zlit'] as const;
/** Older saves do not have these: nothing burns or is marked then, nobody is elite, and bullets are those of level I */
const LATER = new Set<string>(['zburn', 'zbdps', 'zbown', 'zbsrc', 'zbgen', 'zchar', 'zair', 'zchill', 'zfear', 'zmark', 'zmarkt', 'zmarkby', 'zmarkof', 'zfly', 'zflyby', 'zflytier', 'zelite', 'zwet', 'zlop', 'znext', 'zblows', 'zraised', 'zdives', 'zprey', 'zlit', 'blevel', 'bmode', 'bcount']);
export const BULLET_ARRAYS = ['bx', 'by', 'bpx', 'bpy', 'bvx', 'bvy', 'blife', 'bmax', 'bdmg', 'bknock', 'bpierce', 'bblast', 'bowner', 'bcrit', 'bflame', 'bsource', 'blevel', 'bmode', 'bcount'] as const;

/** Everything in saveSim() except the large flat typed arrays (which binary checkpoints copy raw). */
export function saveSimHeader(sim: Sim) {
  const { phase, wave, tick, time, god, friendlyFire, difficulty, fields, theme, tour, endless, toSpawn, arena, omen, guests, players, shots, grenades, units, zones, clods, rail, trails, corpses, barrels, crates, finds, arrivals, loot, drop, generator, told, coins, trophies, claim, due } = sim;
  const { field, props, lamps, tipped } = sim.map;
  return {
    version: SAVE_VERSION,
    levels: MAX_ABILITY_TIER,
    rng: sim.rng.state,
    phase, wave, tick, time, god, friendlyFire, difficulty, fields, theme, tour, endless, toSpawn, arena, omen, guests,
    ...sim.internals,
    map: field ? { field, ...(tipped && { tipped }) } : { props, lamps },
    players, shots, grenades, units, zones, clods, ...(rail && { rail }), trails, corpses, barrels, crates, finds, arrivals, loot, drop, generator, told, coins, trophies, claim, due,
  };
}

/** Parts of the result still point into the running sim, so turn it into JSON right away. Events are left out. */
export function saveSim(sim: Sim) {
  const rows = <K extends (typeof ZOMBIE_ARRAYS | typeof BULLET_ARRAYS)[number]>(names: readonly K[], n: number) =>
    Object.fromEntries(names.map((k) => [k, Array.from(sim[k].subarray(0, n))])) as Record<K, number[]>;
  const header = saveSimHeader(sim);
  return {
    ...header,
    map: { ...header.map, dist: Array.from(sim.map.dist) },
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

/**
 * What a game can work with in ordinary time. All of it is well above what happens in late waves with a full game, so it only
 * has to be touched when there is something new that comes in larger numbers.
 */
const MOST = { waves: 1000, spawn: 1e7, offers: 20, items: 9999, stat: 1e6, radius: 2000, speed: 1e5, coinSpeed: 1e7, outside: 1000, xp: 1e6, rail: 1e6 };
/** How long each list can be. A bloater leaves a fuse, and nearly every zombie of a wave a coin */
export const LONGEST = {
  fuses: MAX_ZOMBIES, shots: 4000, grenades: 200, units: COLS * ROWS, clods: 200, trails: 200, zones: 600, due: 400, corpses: 1000, barrels: 400, crates: 50, finds: 200, arrivals: 50, coins: 20_000,
  trophies: 100, lamps: 20,
};

type Check<T> = (v: unknown) => T;
type Shape<T> = { [K in keyof T]: Check<T[K]> };

function check(ok: boolean): asserts ok {
  if (!ok) throw new Error('bad save');
}
/** No number of a game is larger. JSON turns NaN and Infinity into null, so those are rejected here too. */
const LARGEST = 1e12;
const range = (min: number, max: number): Check<number> => (v) => (check(typeof v === 'number' && v >= min && v <= max), v);
const num = range(-LARGEST, LARGEST);
const int = (min: number, max = LARGEST): Check<number> => (v) => {
  const n = num(v);
  check(Number.isInteger(n) && n >= min && n <= max);
  return n;
};
const bool: Check<boolean> = (v) => (check(typeof v === 'boolean'), v);
const obj: Check<Record<string, unknown>> = (v) => (check(typeof v === 'object' && v !== null && !Array.isArray(v)), v as Record<string, unknown>);
/** For values that older saves do not have */
const maybe = <T>(item: Check<T>): Check<T | undefined> => (v) => (v === undefined ? v : item(v));
const list = <T>(item: Check<T>, min: number, max: number): Check<T[]> => (v) => {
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
/** Experience, and what somebody has done in a wave */
const learnt = range(0, MOST.xp);
const arm: Check<Arm> = (v) => {
  const { xp } = obj(v);
  return { ...held(v), ...(xp !== undefined && { xp: learnt(xp) }) };
};
const skill: Check<Skill> = (v) => {
  const { xp } = obj(v);
  return { ...gear(ABILITIES, MAX_ABILITY_TIER)(v), ...(xp !== undefined && { xp: learnt(xp) }) };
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
  Object.fromEntries(Object.entries(obj(v)).map(([k, n]) => [id(ITEMS)(k), int(1, MOST.items)(n)])) as Partial<Record<ItemId, number>>;

/** Whatever a saved value lacks comes from the character */
const stats = (fallback: Stats): Check<Stats> => (v) => {
  const o = obj(v);
  return Object.fromEntries(Object.entries(fallback).map(([k, base]) => [k, o[k] === undefined ? base : range(k === 'maxHp' ? 1 : -MOST.stat, MOST.stat)(o[k])])) as unknown as Stats;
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
function player(v: unknown, fresh: Player, more: number, waves: number, players: number): Player {
  const o = abilitiesToTools(obj(v), more);
  // Saves from before there were characters are all survivors
  const char = o.char === undefined ? DEFAULT_CHARACTER : id(CHARACTERS)(o.char);
  const tally: Check<Tally> = (t) => readTally(obj(t));
  const { x, y } = onField, push = range(-MOST.speed, MOST.speed);
  const special: Partial<Shape<Player>> = {
    x, y, px: x, py: y, spotX: x, spotY: y, backX: x, backY: y, kx: push, ky: push, slow: range(-1, 1), charge: range(0, 2),
    sling: int(0, 3), side: int(-1, 1), slingT: range(-1, 5), hubX: x, hubY: y, spare: int(0, 1), markX: x, markY: y, hum: range(0, 1), humT: range(0, 5),
    flyOf: int(0, players * 8 - 1), burnBy: int(-1, players - 1), burnSource: int(0, SOURCES.length - 1), buttons: int(0, BTN_ALL),
    round: tally, last: tally, total: tally,
    id: int(fresh.id, fresh.id), char: id(CHARACTERS),
    weapons: pair(arm), abilities: pair(skill),
    // Older saves only have it for the weapons
    used: (all) => { const [a, b, c = 0, d = 0] = list(learnt, 2, 4)(all); return [a!, b!, c, d]; },
    weaponCd: pair(num), abilityCd: pair(num), ammo: pair(int(0)), beat: pair(int(0, 65535)), stock: pair(int(0, 255)), after: pair(num),
    active: (a) => int(0, 1)(a) as 0 | 1,
    aside: (a) => (a === null ? null : shape<Aside>({ weapons: pair(arm), ammo: pair(int(0)), reload: num, reload2: num, weaponCd: pair(num), beat: pair(int(0, 65535)), active: (n) => int(0, 1)(n) as 0 | 1 })(a)),
    prize: (w) => (w === null ? null : id(WEAPONS)(w)),
    stats: stats(characterStats(char)), items, fresh: items, grown: items, 
    // First aid and the levels of the own gear were offers once
    offers: (all) => list(offer, 0, MOST.offers)(Array.isArray(all) ? all.filter((v) => !['medkit', 'ability'].includes(String(obj(v).kind))) : all),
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
  // The same from before abilities had any
  if (!Array.isArray(o.used) || o.used.length < 4) for (const a of p.abilities) a.xp = usualXp(waves);
  // Saves from before weapons could run empty: full ones for the weapons that were saved
  if (o.ammo === undefined) p.ammo = [capacity(p.weapons[0].id, p.weapons[0].tier), capacity(p.weapons[1].id, p.weapons[1].tier)];
  return p;
}

/** Whatever stands on the field, and whatever flies: that can be a little outside for a moment */
const onField = { x: range(0, WORLD_W), y: range(0, WORLD_H) };
const flying = { x: range(-MOST.outside, WORLD_W + MOST.outside), y: range(-MOST.outside, WORLD_H + MOST.outside) };

/** null: a run against zombies, also in every save from before there was an arena */
const arena = (players: number): Check<Arena | null> => (v) => {
  if (v === undefined || v === null) return null;
  const pid = int(0, players - 1), last: Check<Arena['hits'][number]> = (h) => (h === null ? null : shape<{ by: number; at: number }>({ by: pid, at: num })(h));
  return shape<Arena>({ rounds: int(1, 99), wins: list(int(0), players, players), winner: int(-1, players - 1), t: num, ...onField, hits: list(last, players, players) })(v);
};

function read(data: unknown, skipArrays: boolean): Sim {
  const o = obj(data);
  check(o.version === SAVE_VERSION);
  const saved = list(obj, 1, MAX_PLAYERS)(o.players);
  const sim = new Sim(0, saved.length);
  const owner = int(0, saved.length - 1), credit = { by: maybe(int(-1, saved.length - 1)), keg: maybe(bool) };
  const old = o.levels === undefined;
  saved.forEach((p, i) => { sim.players[i] = player(p, sim.players[i]!, old ? 2 : 0, int(1, MOST.waves)(o.wave) - (o.phase === 'wave' ? 1 : 0), saved.length); });
  check(old || o.levels === MAX_ABILITY_TIER);
  if (old) for (const p of sim.players) for (const a of p.abilities) a.tier = Math.min(MAX_ABILITY_TIER, a.tier + 2);

  sim.rng.state = int(0, 0xffffffff)(o.rng);
  sim.phase = id({ wave: 0, cleared: 0, shop: 0, goal: 0, over: 0 } satisfies Record<Phase, 0>)(o.phase);
  sim.wave = int(1, MOST.waves)(o.wave);
  sim.tick = int(0)(o.tick);
  sim.time = num(o.time);
  sim.god = bool(o.god);
  // Older saves do not have it
  sim.friendlyFire = o.friendlyFire === undefined ? false : bool(o.friendlyFire);
  // Older saves are from before there was a choice
  sim.difficulty = o.difficulty === undefined ? 'medium' : oneOf(DIFFICULTIES)(o.difficulty);
  // Older saves are from when a run had one field
  sim.fields = o.fields === undefined ? 'same' : oneOf(FIELD_CHOICES)(o.fields);
  // Older saves are from when there was only the yard
  sim.theme = o.theme === undefined ? 'yard' : oneOf(THEME_CHOICES)(o.theme);
  sim.tour = o.tour === undefined ? 0 : int(0, LARGEST_SEED)(o.tour);
  sim.arena = arena(saved.length)(o.arena);
  // Older saves are from before there was a goal: whoever is past it goes on
  sim.endless = o.endless === undefined ? !sim.arena && (sim.wave > GOAL || (sim.wave === GOAL && sim.phase === 'shop')) : bool(o.endless);
  sim.toSpawn = int(0, MOST.spawn)(o.toSpawn);
  // Older saves are from before items could change a wave, or not in every way yet
  sim.omen = o.omen === undefined ? { ...NO_OMEN } : shape<Omen>(Object.fromEntries((Object.keys(NO_OMEN) as OmenId[]).map((k) => [k, (v: unknown) => (v === undefined ? 0 : int(OMEN_LEAST[k], OMEN_MOST[k])(v))])) as Shape<Omen>)(o.omen);
  sim.guests = o.guests === undefined ? 0 : int(0, OMEN_MOST.bosses)(o.guests);
  sim.events = [];

  const pos = onField, moving = (most: number) => ({ ...flying, px: flying.x, py: flying.y, vx: range(-most, most), vy: range(-most, most) }), radius = range(0, MOST.radius);
  sim.internals = {
    nextId: int(1)(o.nextId), nextShot: int(1)(o.nextShot), nextCoin: int(1)(o.nextCoin), nextUnit: int(1)(o.nextUnit ?? 1),
    spawnTotal: int(0, MOST.spawn)(o.spawnTotal), spawnAcc: num(o.spawnAcc), bossPending: int(0, bossesOf(sim.wave).length)(typeof o.bossPending === 'boolean' ? Number(o.bossPending) : o.bossPending), phaseT: num(o.phaseT),
    fuses: list(shape<Fuse>({ ...flying, t: num, r: radius, damage: num, owner: int(-1, saved.length - 1), hurts: bool, acid: bool, kind: maybe(oneOf(BARREL_KINDS)), ...credit }), 0, LONGEST.fuses)(o.fuses),
  };
  sim.shots = list(shape<EnemyShot>({ ...moving(MOST.speed), id: int(1), life: num, damage: num }), 0, LONGEST.shots)(o.shots);
  sim.grenades = list(shape<Grenade>({ ...moving(MOST.speed), t: num, power: num, owner, mode: maybe(int(0, 2)) }), 0, LONGEST.grenades)(o.grenades);
  // Older saves have turrets instead, which only lasted for seconds
  sim.units = list(shape<Unit>({ ...pos, px: pos.x, py: pos.y, id: int(1), kind: unitKind, owner, face: num, hp: num, max: num, life: num, cd: num, power: num, state: maybe(num), aim: maybe(num), mended: maybe(num) }), 0, LONGEST.units)(o.units ?? []);
  sim.rail = sim.railBefore = o.rail === undefined ? 0 : num(o.rail);
  check(sim.rail >= 0 && sim.rail < MOST.rail);
  sim.clods = list(shape<Clod>({ ...pos, fx: pos.x, fy: pos.y, t: num, damage: num }), 0, LONGEST.clods)(o.clods ?? []);
  sim.trails = list(shape<Trail>({ a: num, w: num }), 0, LONGEST.trails)(o.trails ?? []);
  sim.zones = list(shape<Zone>({ ...flying, kind: zoneKind, owner, r: radius, life: num, power: num, n: maybe(int(0, 255)), px: maybe(flying.x), py: maybe(flying.y) }), 0, LONGEST.zones)(o.zones ?? []);
  sim.due = list(shape<Due>({ t: num, of: oneOf(SOURCES), tier: int(1, 31), kind: int(0, 255), by: owner, z: int(-saved.length), ...flying, dmg: num, n: range(-255, 255) }), 0, LONGEST.due)(o.due ?? []);
  sim.corpses = list(shape<Corpse>({ ...pos, type: int(0, ZOMBIES.length - 1), age: num }), 0, LONGEST.corpses)(o.corpses ?? []);
  // Older saves only know the red ones, and no loot runner
  sim.barrels = list(shape<Barrel>({ ...pos, hp: num, kind: maybe(oneOf(BARREL_KINDS)), ...credit }), 0, LONGEST.barrels)(o.barrels);
  sim.loot = o.loot === undefined ? 0 : num(o.loot);
  // Older saves are from before there were crates: the next wave brings some
  sim.crates = list(shape<Crate>({ ...pos, hp: num, kind: oneOf(CRATE_KINDS), life: maybe(num) }), 0, LONGEST.crates)(o.crates ?? []);
  sim.finds = list(shape<Find>({ ...pos, kind: oneOf(FIND_KINDS), life: num, good: maybe(bool) }), 0, LONGEST.finds)(o.finds ?? []);
  sim.arrivals = list(shape<Arrival>({ kind: oneOf(CRATE_KINDS), wait: num }), 0, LONGEST.arrivals)(o.arrivals ?? []);
  // Older saves are from before the supply drop and the generator
  const none = <T>(item: Check<T>): Check<T | null> => (v) => (v === undefined || v === null ? null : item(v));
  sim.drop = none(shape<Drop>({ ...pos, t: num }))(o.drop);
  sim.generator = none(shape<Generator>({ ...pos, state: oneOf(GENERATOR_STATES), t: num, by: int(-1, saved.length - 1), face: num, cd: num }))(o.generator);
  sim.told = o.told === undefined ? false : bool(o.told);
  sim.coins = list(shape<Coin>({ ...moving(MOST.coinSpeed), id: int(1), value: num, age: num, pull: bool, out: maybe(num) }), 0, LONGEST.coins)(o.coins);
  // Older saves are from when bosses left only coins
  sim.trophies = list(shape<Trophy>(pos), 0, LONGEST.trophies)(o.trophies ?? []);
  sim.claim = o.claim === undefined ? 0 : num(o.claim);

  const map = obj(o.map);
  if (map.field === undefined) {
    // Older saves have a list of what stands there. It says which tiles are taken
    const prop = shape<Prop>({ c: int(0, COLS - 1), r: int(0, ROWS - 1), w: int(1, COLS), h: int(1, ROWS), variant: int(0, 3) });
    check(sim.map.rebuild(list(prop, 0, COLS * ROWS)(map.props), list(shape<Lamp>(pos), 0, LONGEST.lamps)(map.lamps)));
  } else {
    sim.map.lay(shape<Field>({ theme: oneOf(THEME_IDS), seed: int(0, LARGEST_SEED) })(map.field));
    check(sim.map.setTipped(map.tipped === undefined ? 0 : int(0, 2 ** 32 - 1)(map.tipped)));
  }
  sim.map.setBlocked(walls(sim.units));
  if (skipArrays) return sim;

  sim.map.dist.set(list(num, COLS * ROWS, COLS * ROWS)(map.dist));

  // Flat arrays: every one has to hold the same number of entries
  const fill = (names: readonly (typeof ZOMBIE_ARRAYS | typeof BULLET_ARRAYS)[number][], source: unknown, max: number): number => {
    const from = obj(source), n = list(num, 0, max)(from[names[0]!]).length;
    for (const k of names) if (k !== 'bsource' && !(LATER.has(k) && from[k] === undefined)) sim[k].set(list(num, n, n)(from[k]));
    return n;
  };
  sim.zn = fill(ZOMBIE_ARRAYS, o.zombies, MAX_ZOMBIES);
  sim.bn = fill(BULLET_ARRAYS, o.bullets, MAX_BULLETS);
  // Only for the statistics, older saves do not have it
  sim.bsource.set(list((v) => Math.min(SOURCES.length - 1, int(0)(v)), sim.bn, sim.bn)(obj(o.bullets).bsource ?? Array(sim.bn).fill(0)));
  sim.bulletHits.set(list(num, sim.bn * 4, sim.bn * 4)(o.bulletHits));
  check(sound(sim, sim.zn, sim.bn));
  sim.buildHash();
  return sim;
}

/** What the computer players of a game have in mind, and whoever plays for people who are away, for one that goes on somewhere else. null: none of them thinks like that */
export function loadMinds(data: unknown, sim: Sim): Minds | null {
  // Nothing they wait for is far away
  const until = range(-LARGEST, sim.time + 60), slot = (v: unknown) => int(0, 1)(v) as 0 | 1, point = { x: num, y: num };
  const enemy = shape<Enemy>({
    ...flying, vx: num, vy: num, r: range(0, MOST.radius), d: num, type: int(-1, ZOMBIES.length - 1), charge: (v) => (v === null ? null : num(v)), player: bool,
    way: maybe(bool), comes: maybe(bool), blast: maybe(num), swings: maybe(num), stuck: maybe(bool),
  });
  const plan = shape<Plan>({ at: until, seen: until, mx: num, my: num, target: (v) => (v === null ? null : enemy(v)), error: num, slot, press: int(0, BTN_ALL), hidden: bool });
  const mind = shape<Mind>({
    rng: int(0, 0xffffffff), next: until, queue: list(plan, 0, 50), plan: (v) => (v === null ? null : plan(v)), heading: shape(point), throwUntil: until,
    clue: (v) => (v === null ? null : shape({ ...point, until })(v)), side: shape({ sign: int(-1, 1), until }), felt: num,
  });
  try {
    return list((v) => { const [pid, own] = list((x) => x, 2, 2)(v); return [int(0, sim.players.length - 1)(pid), mind(own)] as Minds[number]; }, 0, sim.players.length)(data);
  } catch { return null; }
}

/** Whether the game can work with what stands in the flat arrays */
export function sound(sim: Sim, zn: number, bn: number): boolean {
  const all = (a: ArrayLike<number>, n: number, min: number, max: number) => { for (let i = 0; i < n; i++) if (!(a[i]! >= min && a[i]! <= max)) return false; return true; };
  const last = sim.players.length - 1, source = [0, SOURCES.length - 1] as const, speed = [-MOST.speed, MOST.speed] as const, { outside } = MOST;
  const within: Partial<Record<(typeof ZOMBIE_ARRAYS | typeof BULLET_ARRAYS)[number], readonly [number, number]>> = {
    zx: [0, WORLD_W], zy: [0, WORLD_H], zkx: speed, zky: speed, zspd: speed, ztype: [0, ZOMBIES.length - 1], zlos: [0, LOOTER_PLACES - 1], zbown: [0, last], zbsrc: source, zmarkby: [0, last], zmarkof: source, zflyby: [0, last],
    zflytier: [0, MAX_ABILITY_TIER], zprey: [0, last + 1],
    bx: [-outside, WORLD_W + outside], by: [-outside, WORLD_H + outside], bvx: speed, bvy: speed, bblast: [0, MOST.radius], bowner: [0, last], bsource: source, blevel: [0, 31],
  };
  const fine = (names: typeof ZOMBIE_ARRAYS | typeof BULLET_ARRAYS, n: number) => names.every((k) => all(sim[k], n, ...(within[k] ?? [-LARGEST, LARGEST] as const)));
  // Every wall on the way counts as a detour. Among those a bullet has hit negative ones are players
  return all(sim.map.dist, COLS * ROWS, -1, COLS * ROWS * (BREACH + 1)) && fine(ZOMBIE_ARRAYS, zn) && fine(BULLET_ARRAYS, bn) && all(sim.bulletHits, bn * 4, -sim.players.length, LARGEST);
}
