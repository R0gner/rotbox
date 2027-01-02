/** All game content and balancing in one place: weapons, abilities, items, zombies, waves. Names live in src/i18n. */

import { formAt, formsIn, rungOf, tierIn, wayTo, type Climber, type Forked } from './rung';

/** So many can play together, bots included. Saves, the protocol, the lobby and every page that is shared between players go by it. */
export const MAX_PLAYERS = 6;

export interface Stats {
  maxHp: number;
  /** Health points per second */
  regen: number;
  armor: number;
  speed: number;
  /** Percentages, 10 = +10 % */
  damage: number;
  ranged: number;
  melee: number;
  /** For everything that burns, whatever has lit it. A hit grows with ranged or melee, burning with this. */
  fire: number;
  attackSpeed: number;
  crit: number;
  cooldown: number;
  lifesteal: number;
  pickup: number;
  greed: number;
  luck: number;
  knock: number;
  pierce: number;
  /** Above 0: no weapon ever runs empty, nobody has to reload */
  endless: number;
  // Passive effects. Characters start with one of them, some items bring more.
  /** Chance to avoid a hit, see DODGE_MAX */
  dodge: number;
  /** Whoever bites gets hurt: share of THORNS.damage */
  thorns: number;
  /** Extra damage for a moment after the utility */
  ambush: number;
  /** Share of the full cooldown of both abilities that every kill takes off */
  recharge: number;
  /** Chance that a kill puts some rounds back into the gun in hand */
  refund: number;
  /** So many deadly hits per wave are survived */
  secondWind: number;
  /** Percent slower that whoever burns with a fire of this player walks, see MIRE_MOST */
  mire: number;
  /** So many more zombies catch fire from one that burns, see LEAP_MOST */
  leap: number;
  // What items with a price of their own change
  /** Percent of the usual maximum health on top. Already counted into maxHp, see addMods */
  bulk: number;
  /** Percent more damage from every hit */
  taken: number;
  /** Percent on the price of rerolling, see REROLL_LEAST */
  reroll: number;
}

export const BASE_STATS: Stats = {
  maxHp: 100, regen: 0, armor: 0, speed: 0, damage: 0, ranged: 0, melee: 0, fire: 0, attackSpeed: 0,
  crit: 5, cooldown: 0, lifesteal: 0, pickup: 0, greed: 0, luck: 0, knock: 0, pierce: 0, endless: 0,
  dodge: 0, thorns: 0, ambush: 0, recharge: 0, refund: 0, secondWind: 0, mire: 0, leap: 0, bulk: 0, taken: 0, reroll: 0,
};

export const STAT_PERCENT = new Set<keyof Stats>([
  'speed', 'damage', 'ranged', 'melee', 'fire', 'attackSpeed', 'crit', 'cooldown', 'lifesteal', 'pickup', 'greed', 'knock',
  'dodge', 'thorns', 'ambush', 'recharge', 'refund', 'mire', 'bulk', 'taken', 'reroll',
]);
/** The less, the better */
export const STAT_LESS = new Set<keyof Stats>(['taken', 'reroll']);
export const isGood = (k: keyof Stats, v: number): boolean => (STAT_LESS.has(k) ? v < 0 : v > 0);
/** Rerolling never gets cheaper than this, in percent */
export const REROLL_LEAST = -70;
/** What other offers cost: base + perWave * w, and so much more for every further look in the same shop */
export const REROLL = { base: 3, perWave: 0.4, more: 0.6 };
export const rerollFactor = (percent: number) => 1 + Math.max(REROLL_LEAST, percent) / 100;
/** Nor does a hit ever hurt less than this because of it */
const TAKEN_LEAST = -80;
/** Times the damage of every hit */
export const takenFactor = (percent: number) => 1 + Math.max(TAKEN_LEAST, percent) / 100;
/** Adds the values of an item, with the limits that everybody has. times: -1 takes them away again. Percent of the health come on top of all other health. */
export function addMods(stats: Stats, mods: Partial<Stats>, times = 1): void {
  const plain = stats.bulk ? Math.round(stats.maxHp / (1 + stats.bulk / 100)) : stats.maxHp;
  for (const [k, v] of Object.entries(mods) as [keyof Stats, number][]) if (k !== 'maxHp') stats[k] += v * times;
  stats.maxHp = Math.max(10, (plain + (mods.maxHp ?? 0) * times) * (1 + stats.bulk / 100));
}

/** Percentages that are a difference to the normal value: 15 means 115 % of it. All others are chances and shares. */
export const STAT_FACTOR = new Set<keyof Stats>(['speed', 'damage', 'ranged', 'melee', 'fire', 'attackSpeed', 'cooldown', 'pickup', 'greed', 'knock', 'taken', 'reroll']);

/** Nobody slows those who burn by more than this, in percent, or makes a fire jump to more zombies at a time */
export const MIRE_MOST = 30;
export const LEAP_MOST = 6;
/** Nobody dodges more often than this, in percent */
export const DODGE_MAX = 50;
/** What 100 % thorns do to every zombie this close to a player who gets hurt. The damage grows with their health. */
export const THORNS = { damage: 14, radius: 60 };
/** Seconds of extra damage after the utility. After vanishing they start when the player shows up again. */
export const AMBUSH_SECONDS = 1.5;
/** Share of a full gun that a refund puts back, at least one round */
export const REFUND = 0.1;
/** What is left after a hit that should have been deadly */
export const SECOND_WIND = { health: 0.3, invuln: 1.5 };

// What stats do. The simulation and the explanations in the shop share these.
/** Share of a hit that gets through the armor */
export const armorFactor = (armor: number) => (armor >= 0 ? 15 / (15 + armor) : 1 - armor / 15);
/** What is always left of the normal value, however much is taken away */
const LEAST = { damage: 0.1, attackSpeed: 0.2, luck: 0.2, cooldown: 0.5 };
export const damageBoost = (percent: number) => Math.max(LEAST.damage, 1 + percent / 100);
export const attackRate = (percent: number) => Math.max(LEAST.attackSpeed, 1 + percent / 100);
const lowest = (share: number) => ({ min: Math.round((share - 1) * 100) });
/** Beyond these values more or less of a stat changes nothing */
export const STAT_LIMITS: Partial<Record<keyof Stats, { min?: number; max?: number }>> = {
  damage: lowest(LEAST.damage), ranged: lowest(LEAST.damage), melee: lowest(LEAST.damage), fire: lowest(LEAST.damage), attackSpeed: lowest(LEAST.attackSpeed), luck: lowest(LEAST.luck), cooldown: lowest(LEAST.cooldown),
  crit: { min: 0, max: 100 }, dodge: { min: 0, max: DODGE_MAX }, refund: { min: 0, max: 100 },
  taken: { min: TAKEN_LEAST }, reroll: { min: REROLL_LEAST },
  lifesteal: { min: 0 }, thorns: { min: 0 }, ambush: { min: 0 }, recharge: { min: 0 }, secondWind: { min: 0 }, mire: { min: 0, max: MIRE_MOST }, leap: { min: 0, max: LEAP_MOST },
};
/** No weapon attacks faster than this, in seconds */
export const MIN_COOLDOWN = 0.03;
/** How often each rarity is offered in the shop after a wave */
export const rarityWeights = (wave: number, luckPercent: number): [number, number, number, number] => {
  const luck = Math.max(LEAST.luck, 1 + luckPercent / 100);
  return [10, (1.5 + wave * 0.7) * luck, (wave - 1) * 0.42 * luck, Math.max(0, wave - 4) * 0.16 * luck];
};
/** Share of the full health a first aid kit restores */
export const MEDKIT_HEAL = 0.35;
/** Its price in the first shop, and how much more every further one costs in the same shop */
export const MEDKIT = { price: 9, more: 0.6 };

/** Stats that are either there or not, so they are shown without a number */
export const STAT_FLAG = new Set<keyof Stats>(['endless']);

export type Rarity = 0 | 1 | 2 | 3;

/**
 * What a ranged weapon is fed with. single: rounds go in one after the other and each one counts at once,
 * otherwise the whole supply is changed in one go. Wording and units are in src/i18n, sounds in src/audio.ts.
 */
export const FEEDS = {
  magazine: { single: false },
  shells: { single: true },
  rounds: { single: true },
  grenades: { single: true },
  tank: { single: false },
  belt: { single: false },
  // Picked up again one after the other
  blades: { single: true },
  bottles: { single: true },
  // Comes back bit by bit
  mana: { single: true },
  // Put together by hand, one after the other and whatever else is in the hand
  traps: { single: true },
} as const satisfies Record<string, { single: boolean }>;
export type Feed = keyof typeof FEEDS;

/** What characters may carry depends on this, see `slots` in CHARACTERS */
/** crate: only out of weapon crates, so it is in nobody's slots */
export const CATEGORIES = ['gun', 'fire', 'bow', 'magic', 'thrown', 'blade', 'heavy', 'wire', 'shield', 'tool', 'crate'] as const;
export type Category = (typeof CATEGORIES)[number];
export interface WeaponDef {
  cat: Category;
  /** shield: does not attack, holding its button blocks. tool: belongs to one character and does something of its own, see tools.ts */
  kind: 'ranged' | 'melee' | 'shield' | 'tool';
  rarity: Rarity;
  price: number;
  damage: number;
  /** Seconds between two attacks */
  cooldown: number;
  knock: number;
  /** Its weight: speed factor while the weapon is in use, never above 1. The heavier, the slower. */
  move: number;
  /** How far a shot flies until it is gone, for bows at a full draw. For melee weapons how far a swing reaches. */
  range?: number;
  /** Speed at which a shot pushes the shooter back from where they aim, see RECOIL */
  recoil?: number;
  // Ranged
  feed?: Feed;
  /** Shots until it is empty. Reserve ammunition is unlimited. */
  capacity?: number;
  /** Seconds for one step of reloading: a whole magazine, tank or belt, or a single round */
  reload?: number;
  /** Only for the display: what a full tank holds */
  litres?: number;
  pellets?: number;
  spread?: number;
  speed?: number;
  pierce?: number;
  blast?: number;
  /** Bows: seconds of holding the button for a full draw, the shot goes off on release */
  draw?: number;
  /** Angle between the pellets, which then fly as a fan */
  fan?: number;
  /** Distance between the pellets, which then fly one behind the other */
  behind?: number;
  flame?: boolean;
  /** Its bullets turn towards zombies ahead of them, in rad/s */
  seek?: number;
  /** A hit turns the shot towards another zombie this close, as long as it can pierce */
  ricochet?: number;
  /** At the end of its range it comes back to the thrower and hits everything on the way again */
  returns?: boolean;
  // Shield
  /** Damage it takes before it breaks for a while, more with every tier. arc is how much of the front it covers. */
  block?: number;
  /** Whoever bites into it gets hurt: damage of the weapon */
  spikes?: boolean;
  // Melee
  arc?: number;
  /** Mono-wires: seconds from the right side of the funnel to the left one. The way back takes as long, and both of them hit, see levels/wires.ts */
  sweep?: number;
  /** Every hit is a critical one. Only levels set this, for single swings. */
  sure?: boolean;
  /** Drags zombies towards the attacker instead of knocking them away */
  pull?: number;
  // Fire weapons, see sim/burn.ts
  /** Thrown in an arc: flies over everything and comes down at the target */
  lob?: boolean;
  /** How wide the projectile is, when that is more than a bullet */
  girth?: number;
  /** Hits only when it gets to somebody, not again while it passes through: for wide shots that are in many at once */
  enters?: true;
  /** Fire it leaves on the ground along the way, and where it ends. With `burst` it sets everything around on fire there instead of exploding. */
  trail?: ZoneKind;
  burst?: ZoneKind;
  /** Different values from tier II on, for weapons that have no levels of their own in src/sim/levels yet. */
  tiers?: readonly Partial<Pick<WeaponDef, 'cooldown' | 'knock' | 'range' | 'reload'>>[];
}

export const WEAPONS = {
  pistol: { cat: 'gun', kind: 'ranged', rarity: 0, price: 9, damage: 11, cooldown: 0.25, knock: 70, move: 0.95, recoil: 24, pellets: 1, spread: 0.03, speed: 900, range: 340, pierce: 0, feed: 'magazine', capacity: 12, reload: 1.3 },
  smg: { cat: 'gun', kind: 'ranged', rarity: 0, price: 14, damage: 6, cooldown: 0.085, knock: 35, move: 0.88, recoil: 18, pellets: 1, spread: 0.13, speed: 880, range: 400, pierce: 0, feed: 'magazine', capacity: 30, reload: 1.9 },
  shotgun: { cat: 'gun', kind: 'ranged', rarity: 1, price: 19, damage: 9, cooldown: 0.72, knock: 190, move: 0.85, recoil: 300, pellets: 8, spread: 0.3, speed: 820, range: 290, pierce: 0, feed: 'shells', capacity: 6, reload: 0.43 },
  rifle: { cat: 'gun', kind: 'ranged', rarity: 1, price: 21, damage: 42, cooldown: 0.6, knock: 160, move: 0.85, recoil: 240, pellets: 1, spread: 0.01, speed: 1250, range: 1000, pierce: 4, feed: 'rounds', capacity: 5, reload: 0.46 },
  flamer: { cat: 'fire', kind: 'ranged', rarity: 2, price: 31, damage: 4.2, cooldown: 0.045, knock: 12, move: 0.75, pellets: 1, spread: 0.24, speed: 430, range: 140, pierce: 99, flame: true, feed: 'tank', capacity: 100, litres: 10, reload: 2.8 },
  launcher: { cat: 'gun', kind: 'ranged', rarity: 2, price: 34, damage: 46, cooldown: 0.9, knock: 300, move: 0.8, recoil: 340, pellets: 1, spread: 0.03, speed: 560, range: 480, pierce: 0, blast: 92, feed: 'grenades', capacity: 4, reload: 0.75 },
  minigun: { cat: 'gun', kind: 'ranged', rarity: 3, price: 50, damage: 9, cooldown: 0.045, knock: 45, move: 0.55, recoil: 40, pellets: 1, spread: 0.15, speed: 980, range: 560, pierce: 1, feed: 'belt', capacity: 150, reload: 4.2 },

  bat: { cat: 'heavy', kind: 'melee', rarity: 0, price: 7, damage: 22, cooldown: 0.8, knock: 0, move: 0.65, range: 64, arc: 1.9,
    tiers: [{ cooldown: 0.68, knock: 120 }, { cooldown: 0.56, knock: 240 }, { cooldown: 0.45, knock: 360 }] },
  machete: { cat: 'blade', kind: 'melee', rarity: 0, price: 13, damage: 19, cooldown: 0.23, knock: 90, move: 0.9, range: 60, arc: 1.6 },
  sledge: { cat: 'heavy', kind: 'melee', rarity: 1, price: 22, damage: 85, cooldown: 0.9, knock: 620, move: 0.4, range: 84, arc: 2.7 },
  chainsaw: { cat: 'heavy', kind: 'melee', rarity: 2, price: 32, damage: 9, cooldown: 0.07, knock: 30, move: 0.6, range: 66, arc: 1.0 },
  katana: { cat: 'blade', kind: 'melee', rarity: 3, price: 47, damage: 62, cooldown: 0.34, knock: 120, move: 0.85, range: 92, arc: 2.5 },
  // Knight
  sword: { cat: 'blade', kind: 'melee', rarity: 1, price: 20, damage: 40, cooldown: 0.5, knock: 170, move: 0.75, range: 80, arc: 2.2 },
  // Shields: damage counts for the bash and for spikes, knock pushes biters back
  buckler: { cat: 'shield', kind: 'shield', rarity: 0, price: 11, damage: 6, cooldown: 0.5, knock: 260, move: 0.82, block: 60, arc: 2.0 },
  kite: { cat: 'shield', kind: 'shield', rarity: 1, price: 21, damage: 10, cooldown: 0.6, knock: 320, move: 0.72, block: 115, arc: 2.6 },
  spiked: { cat: 'shield', kind: 'shield', rarity: 2, price: 31, damage: 16, cooldown: 0.6, knock: 200, move: 0.76, block: 100, arc: 2.2, spikes: true },
  tower: { cat: 'shield', kind: 'shield', rarity: 3, price: 46, damage: 14, cooldown: 0.8, knock: 480, move: 0.56, block: 230, arc: 3.4 },
  // Ninja
  shuriken: { cat: 'thrown', kind: 'ranged', rarity: 0, price: 11, damage: 11, cooldown: 0.28, knock: 40, move: 1, pellets: 1, spread: 0.04, speed: 760, range: 360, pierce: 1, ricochet: 230, feed: 'blades', capacity: 8, reload: 0.28 },
  kunai: { cat: 'thrown', kind: 'ranged', rarity: 2, price: 30, damage: 16, cooldown: 0.42, knock: 60, move: 1, pellets: 3, spread: 0.16, speed: 820, range: 420, pierce: 1, feed: 'blades', capacity: 6, reload: 0.4 },
  axe: { cat: 'thrown', kind: 'ranged', rarity: 1, price: 20, damage: 62, cooldown: 0.85, knock: 430, move: 0.95, pellets: 1, spread: 0.02, speed: 640, range: 340, pierce: 0, feed: 'blades', capacity: 3, reload: 0.75 },
  fuma: { cat: 'thrown', kind: 'ranged', rarity: 3, price: 48, damage: 36, cooldown: 1.25, knock: 70, move: 0.95, pellets: 1, spread: 0.01, speed: 640, range: 350, pierce: 99, returns: true },
  // Builder
  hammer: { cat: 'heavy', kind: 'melee', rarity: 0, price: 11, damage: 28, cooldown: 0.5, knock: 160, move: 0.8, range: 62, arc: 1.8 },
  // Necromancer
  wand: { cat: 'magic', kind: 'ranged', rarity: 0, price: 10, damage: 14, cooldown: 0.38, knock: 40, move: 0.95, pellets: 1, spread: 0.03, speed: 520, range: 380, pierce: 0, seek: 1.8, feed: 'mana', capacity: 12, reload: 0.2 },
  skullstaff: { cat: 'magic', kind: 'ranged', rarity: 2, price: 32, damage: 34, cooldown: 0.65, knock: 80, move: 0.9, pellets: 1, spread: 0.02, speed: 480, range: 460, pierce: 3, seek: 1.4, feed: 'mana', capacity: 8, reload: 0.34 },
  soulstorm: { cat: 'magic', kind: 'ranged', rarity: 3, price: 49, damage: 16, cooldown: 0.42, knock: 30, move: 0.92, pellets: 4, spread: 0.5, speed: 430, range: 500, pierce: 0, seek: 6, feed: 'mana', capacity: 10, reload: 0.3 },
  // Hunter
  bow: { cat: 'bow', kind: 'ranged', rarity: 0, price: 11, damage: 60, cooldown: 0.25, draw: 0.65, knock: 170, move: 0.72, pellets: 1, spread: 0.01, speed: 1150, range: 760, pierce: 3 },
  crossbow: { cat: 'bow', kind: 'ranged', rarity: 2, price: 31, damage: 90, cooldown: 1.15, knock: 260, move: 0.8, pellets: 1, spread: 0.01, speed: 1200, range: 950, pierce: 4 },
  tribow: { cat: 'bow', kind: 'ranged', rarity: 3, price: 49, damage: 50, cooldown: 0.3, draw: 0.8, knock: 140, move: 0.7, pellets: 3, fan: 0.14, spread: 0.01, speed: 1100, range: 760, pierce: 2 },
  // Pyromaniac
  torch: { cat: 'fire', kind: 'melee', rarity: 0, price: 10, damage: 16, cooldown: 0.36, knock: 60, move: 0.9, range: 62, arc: 1.7 },
  flaregun: { cat: 'fire', kind: 'ranged', rarity: 1, price: 19, damage: 26, cooldown: 0.6, knock: 60, move: 0.95, recoil: 28, pellets: 1, spread: 0.03, speed: 700, range: 420, pierce: 0, blast: 60, burst: 'embers', feed: 'rounds', capacity: 5, reload: 0.5 },
  sprayer: { cat: 'fire', kind: 'ranged', rarity: 0, price: 11, damage: 2.6, cooldown: 0.06, knock: 8, move: 0.88, pellets: 1, spread: 0.24, speed: 390, range: 115, pierce: 99, flame: true, feed: 'tank', capacity: 70, litres: 5, reload: 2 },
  molotov: { cat: 'thrown', kind: 'ranged', rarity: 1, price: 20, damage: 30, cooldown: 1.1, knock: 40, move: 1, pellets: 1, spread: 0.04, speed: 440, range: 330, pierce: 0, blast: 68, lob: true, burst: 'oil', feed: 'bottles', capacity: 3, reload: 0.95 },
  dragon: { cat: 'fire', kind: 'ranged', rarity: 3, price: 53, damage: 46, cooldown: 0.75, knock: 90, move: 0.75, recoil: 280, pellets: 1, spread: 0.03, speed: 430, range: 340, pierce: 99, girth: 11, enters: true, trail: 'napalm', burst: 'napalm', feed: 'tank', capacity: 12, litres: 12, reload: 2.8 },
  // Vampire
  claws: { cat: 'blade', kind: 'melee', rarity: 0, price: 11, damage: 12, cooldown: 0.17, knock: 30, move: 0.9, range: 52, arc: 1.7 },
  scythe: { cat: 'blade', kind: 'melee', rarity: 2, price: 31, damage: 34, cooldown: 0.6, knock: 0, move: 0.7, range: 90, arc: 3.6, pull: 330 },
  // Mono-wires: a funnel from the hand, and everybody in it is hit at the same moment. Most of what they do is the burning, see BURN and levels/wires.ts
  monowire: { cat: 'wire', kind: 'melee', rarity: 0, price: 12, damage: 7, cooldown: 0.5, knock: 10, move: 0.9, range: 130, arc: 0.87, sweep: 0.13 },
  twinwire: { cat: 'wire', kind: 'melee', rarity: 1, price: 21, damage: 14, cooldown: 0.55, knock: 10, move: 0.85, range: 105, arc: 1.92, sweep: 0.14 },
  longwire: { cat: 'wire', kind: 'melee', rarity: 3, price: 48, damage: 64, cooldown: 1.05, knock: 20, move: 0.75, range: 245, arc: 0.44, sweep: 0.17 },
  // Tools. With a feed they have a supply and cooldown is the pause between two uses, without one cooldown is the wait.
  // Builder: what a trap does is in ZONES.spikes and trapPower, reload is the time until one more is ready
  trap: { cat: 'tool', kind: 'tool', rarity: 0, price: 15, damage: 0, cooldown: 0.45, knock: 0, move: 1, feed: 'traps', capacity: 3, reload: 9, tiers: [{ reload: 7.5 }, { reload: 6 }, { reload: 5 }] },
  // Medic: what the shock does is in DEFIB, cooldown is the time until the next one. Reviving has its own, see REVIVE.
  defib: { cat: 'tool', kind: 'tool', rarity: 1, price: 19, damage: 0, cooldown: 6.5, knock: 90, move: 1, tiers: [{ cooldown: 5.6 }, { cooldown: 4.8 }, { cooldown: 4 }] },
  // Out of weapon crates, see PRIZES and crates.ts. Damage is that of the first wave, cratePower comes on top. Never reloaded: capacity is all there is.
  vulcan: { cat: 'crate', kind: 'ranged', rarity: 3, price: 0, damage: 10, cooldown: 0.035, knock: 50, move: 0.75, recoil: 30, pellets: 1, spread: 0.12, speed: 1050, range: 640, pierce: 2, feed: 'belt', capacity: 200 },
  bazooka: { cat: 'crate', kind: 'ranged', rarity: 3, price: 0, damage: 120, cooldown: 0.75, knock: 300, move: 0.85, recoil: 320, pellets: 1, spread: 0.01, speed: 640, range: 720, pierce: 0, blast: 150, feed: 'grenades', capacity: 8 },
  railgun: { cat: 'crate', kind: 'ranged', rarity: 3, price: 0, damage: 160, cooldown: 0.7, knock: 260, move: 0.85, recoil: 260, pellets: 1, spread: 0, speed: 2400, range: 1500, pierce: 99, girth: 14, enters: true, feed: 'rounds', capacity: 8 },
  firehose: { cat: 'crate', kind: 'ranged', rarity: 3, price: 0, damage: 7, cooldown: 0.04, knock: 16, move: 0.8, pellets: 1, spread: 0.2, speed: 620, range: 300, pierce: 99, flame: true, feed: 'tank', capacity: 200, litres: 20 },
  tesla: { cat: 'crate', kind: 'ranged', rarity: 2, price: 0, damage: 24, cooldown: 0.28, knock: 20, move: 0.95, pellets: 1, spread: 0.02, speed: 1500, range: 420, pierce: 0, feed: 'magazine', capacity: 26 },
  buzzsaw: { cat: 'crate', kind: 'ranged', rarity: 2, price: 0, damage: 32, cooldown: 0.42, knock: 60, move: 0.9, recoil: 60, pellets: 1, spread: 0.02, speed: 620, range: 560, pierce: 6, ricochet: 260, girth: 13, feed: 'rounds', capacity: 14 },
  blunderbuss: { cat: 'crate', kind: 'ranged', rarity: 2, price: 0, damage: 11, cooldown: 0.8, knock: 520, move: 0.85, recoil: 420, pellets: 14, spread: 0.42, speed: 780, range: 300, pierce: 0, feed: 'shells', capacity: 8 },
  waterpistol: { cat: 'crate', kind: 'ranged', rarity: 0, price: 0, damage: 2, cooldown: 0.12, knock: 150, move: 1, pellets: 1, spread: 0.06, speed: 560, range: 330, pierce: 0, feed: 'tank', capacity: 40, litres: 1 },
  chicken: { cat: 'crate', kind: 'melee', rarity: 0, price: 0, damage: 6, cooldown: 0.34, knock: 420, move: 0.95, range: 64, arc: 1.9, capacity: 14 },
} as const satisfies Record<string, WeaponDef>;
export type WeaponId = keyof typeof WEAPONS;
/** What is left of a bow's values after a mere tap, a full draw gives all of them */
export const BOW = { damage: 0.25, speed: 0.55, knock: 0.3, life: 0.6 };
/** A weapon as it shoots with this much of a draw, 0..1. Weapons that are not drawn stay as they are. */
export function drawnAt(def: WeaponDef, charge: number): WeaponDef {
  if (!def.draw) return def;
  const part = (tap: number, c: number) => tap + (1 - tap) * c;
  return {
    ...def, damage: def.damage * part(BOW.damage, charge ** 1.5), speed: def.speed! * part(BOW.speed, charge), range: def.range! * part(BOW.speed, charge) * part(BOW.life, charge),
    knock: def.knock * part(BOW.knock, charge), pierce: Math.floor(def.pierce! * charge + 1e-6),
  };
}
/** What is left of the speed of a flame after every tick */
export const FLAME_DRAG = 0.975;
/** Seconds a shot takes for its range, and altogether. What returns gets enough time for the way back. */
export const wayOut = (def: WeaponDef) => def.range! / def.speed!;
export function flight(def: WeaponDef): number {
  if (def.returns) return wayOut(def) * 3;
  return def.flame ? Math.log(1 - wayOut(def) * 60 * (1 - FLAME_DRAG)) / Math.log(FLAME_DRAG) / 60 : wayOut(def);
}
export const weapon = (id: WeaponId): WeaponDef => WEAPONS[id];
/** What a level may change about a weapon. Its slot, price and kind of ammunition stay. */
export type LevelStats = Partial<Omit<WeaponDef, 'cat' | 'kind' | 'rarity' | 'price' | 'feed' | 'litres' | 'tiers'>>;
/** The numbers of one level, see src/sim/levels. power: instead of weaponTierFactor */
/** plain: factor on the damage when an ability fires the weapon, which leaves out all rules of its level. The same as power if left out. */
/** Several numbers for power or plain: one for every way that leads to this level, in the order first first, second first, first second, second second. */
export interface LevelNumbers { stats?: LevelStats; power?: number | readonly number[]; plain?: number | readonly number[] }
let levelsOf: ((id: WeaponId) => readonly (LevelNumbers & Forked<LevelNumbers>)[]) | null = null;
/** src/sim/levels hands its numbers over here, because this file must not import anything of the simulation */
export const setLevels = (read: NonNullable<typeof levelsOf>): void => { levelsOf = read; };
const merged = new Map<WeaponId, WeaponDef[]>();
/** The numbers up to a rung (see rung.ts). A second form has those of the first one that it does not change. */
const numbersOf = (id: WeaponId, rung: number): readonly LevelNumbers[] => {
  if (!levelsOf) throw new Error('The levels are missing: import src/sim/levels first');
  const all = levelsOf(id), way = wayTo<LevelNumbers>(all, rung);
  return way.flatMap((l, i) => (l === all[i] ? [l] : [all[i]!, l]));
};
/** Of several numbers the one for the way that leads there: at level III only the form of level II counts */
const onWay = (n: number | readonly number[] | undefined, rung: number): number | undefined => (typeof n === 'object' ? n[n.length > 2 ? formsIn(rung) : formAt(rung, 2)] : n);
const powers = new Map<WeaponId, number[]>();
/**
 * Values of a weapon at a tier, starting at 1, or at a rung, see rung.ts: those in WEAPONS, changed by every level up to this one.
 * Damage is scaled separately by levelPower. Always the same object, so copy it before changing anything.
 */
export function weaponAt(id: WeaponId, tier: number): WeaponDef {
  const known = merged.get(id) ?? merged.set(id, []).get(id)!;
  return (known[tier] ??= Object.assign({ ...weapon(id), ...weapon(id).tiers?.[tierIn(tier) - 2] }, ...numbersOf(id, tier).map((l) => l.stats)) as WeaponDef);
}
/** Factor on the damage of a weapon at a tier */
export function levelPower(id: WeaponId, tier: number): number {
  const known = powers.get(id) ?? powers.set(id, []).get(id)!;
  return (known[tier] ??= numbersOf(id, tier).reduce((n, l) => onWay(l.power, tier) ?? n, weaponTierFactor(tierIn(tier))));
}
/** The same for what an ability fires, see LevelNumbers */
export const plainPower = (id: WeaponId, tier: number): number => numbersOf(id, tier).reduce((n, l) => onWay(l.plain, tier) ?? n, 0) || levelPower(id, tier);
/** A weapon somebody carries. Its forms are chosen with src/sim/forms.ts. */
export interface Held extends Climber { id: WeaponId }
export const weaponOf = (w: Readonly<Held>): WeaponDef => weaponAt(w.id, rungOf(w));
/** Shots of a full weapon, 0 for melee weapons, which never run empty. Out of a crate they do: so many blows and it is worn out. */
export const capacity = (id: WeaponId, tier = 1) => (tier === 1 ? weapon(id) : weaponAt(id, tier)).capacity ?? 0;
/** A weapon with this share of its shots or less is almost empty */
export const LOW_AMMO = 0.25;
/** What that many shots are in the unit of the display: litres for a tank, otherwise rounds */
export const supplyAmount = (def: WeaponDef, shots: number) => (def.litres ? (shots * def.litres) / def.capacity! : shots);
export const MAX_WEAPON_TIER = 4;
export const weaponTierFactor = (tier: number) => 1 + 0.35 * (tier - 1);

/** Every player has one of each: the utility gets them out of trouble, the special does the damage. */
export type AbilityKind = 'utility' | 'special';
export interface AbilityDef {
  kind: AbilityKind;
  rarity: Rarity;
  price: number;
  cooldown: number;
}
export const ABILITIES = {
  dash: { kind: 'utility', rarity: 0, price: 13, cooldown: 2.6 },
  roll: { kind: 'utility', rarity: 0, price: 13, cooldown: 2 },
  ram: { kind: 'utility', rarity: 1, price: 19, cooldown: 5 },
  blink: { kind: 'utility', rarity: 2, price: 26, cooldown: 6 },
  vanish: { kind: 'utility', rarity: 2, price: 27, cooldown: 9 },
  bash: { kind: 'utility', rarity: 1, price: 19, cooldown: 5.5 },
  hop: { kind: 'utility', rarity: 1, price: 18, cooldown: 3.2 },
  wraith: { kind: 'utility', rarity: 2, price: 26, cooldown: 9 },
  leap: { kind: 'utility', rarity: 1, price: 19, cooldown: 5 },
  firedash: { kind: 'utility', rarity: 1, price: 20, cooldown: 4 },
  bats: { kind: 'utility', rarity: 2, price: 27, cooldown: 8 },
  grenade: { kind: 'special', rarity: 0, price: 14, cooldown: 7 },
  knives: { kind: 'special', rarity: 1, price: 19, cooldown: 6 },
  shockwave: { kind: 'special', rarity: 1, price: 20, cooldown: 9 },
  mine: { kind: 'special', rarity: 1, price: 18, cooldown: 8 },
  rage: { kind: 'special', rarity: 2, price: 28, cooldown: 16 },
  storm: { kind: 'special', rarity: 2, price: 28, cooldown: 18 },
  turret: { kind: 'special', rarity: 2, price: 31, cooldown: 20 },
  taunt: { kind: 'special', rarity: 1, price: 20, cooldown: 12 },
  clone: { kind: 'special', rarity: 2, price: 27, cooldown: 12 },
  // cooldown: until one more piece is ready, see stockOf
  wall: { kind: 'special', rarity: 1, price: 19, cooldown: 2.5 },
  raise: { kind: 'special', rarity: 2, price: 29, cooldown: 10 },
  sic: { kind: 'special', rarity: 1, price: 20, cooldown: 7 },
  inferno: { kind: 'special', rarity: 2, price: 29, cooldown: 12 },
  bloodnova: { kind: 'special', rarity: 2, price: 28, cooldown: 10 },
  medpack: { kind: 'utility', rarity: 1, price: 19, cooldown: 10 },
  adrenaline: { kind: 'special', rarity: 2, price: 29, cooldown: 22 },
  springplate: { kind: 'utility', rarity: 2, price: 26, cooldown: 7 },
  // Counts from its end, see levels/bullettime.ts
  bullettime: { kind: 'utility', rarity: 2, price: 27, cooldown: 9 },
  // Counts from the end of the last swing, see kits/livewire.ts
  swing: { kind: 'utility', rarity: 2, price: 26, cooldown: 4 },
  // cooldown: until one more pole is ready, see stockOf
  pylon: { kind: 'special', rarity: 2, price: 28, cooldown: 5.5 },
} as const satisfies Record<string, AbilityDef>;
export type AbilityId = keyof typeof ABILITIES;
/** Place of an ability: 0 = utility, 1 = special */
export const abilitySlot = (id: AbilityId): 0 | 1 => (ABILITIES[id].kind === 'utility' ? 0 : 1);
/** Abilities start out feeble on purpose and get strong over a run. Level III is the measure: the numbers of an ability are those of level III. */
export const MAX_ABILITY_TIER = 5;
const POWER = [0.4, 0.7, 1, 1.45, 1.9], WAIT = [1.5, 1.25, 1, 0.85, 0.7], EARLY = [0.55, 0.8];
const nth = (list: readonly number[], tier: number) => list[Math.min(list.length, Math.max(1, tier)) - 1]!;
/** Damage and toughness compared with level III */
export const abilityPower = (tier: number) => nth(POWER, tier);
/** Times, distances and sizes: at is that of level III, per what every level after it adds. Before that it is only a part of it. */
export const byTier = (at: number, per: number, tier: number) =>
  // In hundredths, like times travel to the clients: otherwise their prediction ends on another tick
  Math.round(100 * (tier < 3 ? at * nth(EARLY, tier) : at + per * (tier - 3))) / 100;
/** What the stat cooldown does to every wait */
export const cooldownFactor = (cdr: number) => 100 / (100 + Math.max(STAT_LIMITS.cooldown!.min!, cdr));
const recharge = (seconds: number, tier: number, cdr: number) => seconds * nth(WAIT, tier) * cooldownFactor(cdr);
export const abilityCooldown = (id: AbilityId, tier: number, cdr: number) => recharge(ABILITIES[id].cooldown, tier, cdr);
/** How many uses an ability can save up. Each comes back after one cooldown, one at a time. */
export const stockOf = (id: AbilityId, tier: number): number => STOCKS[id]?.(tier) ?? 1;
const STOCKS: Partial<Record<AbilityId, (tier: number) => number>> = {
  wall: (tier) => Math.round(byTier(WALL.stock, WALL.stockPerTier, tier)),
  pylon: () => RING.stock,
};
/** What the levels II, III and IV of an own weapon cost, compared with the price in WEAPONS */
export const UPGRADE = [1.15, 1.5, 1.85];
export const upgradePrice = (tier: number) => nth(UPGRADE, tier);
/**
 * Experience of weapons and abilities, see learning.ts. wave: what one brings at most, base + perWave * w. enough: the share that is needed for
 * that, for a weapon of what falls to one player, for an ability of the wave, which it has to spend recharging. needs: experience for the levels
 * I to IV of a weapon, abilities: for I to V of an ability, both counted from the first wave on. More lies between two of them than a wave
 * brings, so nobody gets two levels out of one. usual: share of all that usual use brings. block: what a hit that a shield has stopped counts
 * for, as a share of the wave, and as much again for the damage of a bite.
 */
export const LEARN = { wave: { base: 10, perWave: 0.15 }, enough: 0.3, needs: [0, 24, 68, 135], abilities: [0, 19, 50, 90, 140], usual: 0.9, block: 0.05, bite: 5 };
/**
 * Abilities that learn by what comes of them instead of by being used, because using them again costs nothing: seconds in which they were good
 * for something, each of them worth so many seconds of recharging. See kits/livewire.ts.
 */
export const WORK: Partial<Record<AbilityId, number>> = { swing: 2.4, pylon: 1 };
/** Experience in a wave for all of the work of one player */
export const learnPay = (w: number) => LEARN.wave.base + LEARN.wave.perWave * w;
/** After which waves new weapons come at the levels I, II and III, and what they cost then compared with the price in WEAPONS */
export const ARRIVAL = { from: [0, 7, 13], price: [1, 1.35, 1.75] };
/**
 * What the levels II to V of an ability cost. share: of its price in ABILITIES, which grows with the waves like every other price.
 * fixed: so many coins instead, the same for every ability and in every wave. The last two levels are dear at first and come closer
 * with every wave, so there is something left to save for. The arena is short and only knows shares.
 */
export const LEVELS = { share: [0.95, 1.25, 1.55, 1.85], fixed: [0, 0, 75, 240] };
/** What the next level of an ability costs in this wave */
export const abilityLevelPrice = (id: AbilityId, tier: number, w: number, arena: boolean): number =>
  (!arena && nth(LEVELS.fixed, tier)) || ABILITIES[id].price * priceScale(w) * nth(LEVELS.share, tier);

/**
 * The dive roll: a tumble in the walking direction, then getting back on the feet. Nobody attacks during either.
 * The times are chosen so that no phase ends right on a tick: the server and the prediction, which gets the rest
 * time rounded from the wire, then count the same ticks.
 */
export const ROLL = {
  /** Units per second while tumbling */
  speed: 620,
  /** Seconds of the tumble at tier I, and what every further tier adds */
  tumble: 0.33,
  tumblePerTier: 0.03,
  /** Seconds of getting up afterwards, and the speed factor meanwhile */
  recovery: 0.125,
  recoverySpeed: 0.4,
  /** Seconds of invulnerability from the start, shorter than the tumble */
  invuln: 0.24,
  invulnPerTier: 0.04,
};
/** Seconds, and what every further tier adds */
export const DASH = { seconds: 0.17, perTier: 0.03 };
export const RAGE = { seconds: 5, perTier: 1.5 };
/** Leaping back. spread: how much wider the caltrops lie with every further tier */
export const LEAP = { dash: 0.22, perTier: 0.03, spread: 0.15 };
export const SHOCKWAVE = { radius: 210, perTier: 20, stun: 0.9 };
export const rollTumble = (tier: number) => byTier(ROLL.tumble, ROLL.tumblePerTier, tier);

/**
 * Two guns at once (the gunner): firing both spreads more and slows down more. hand: how far a gun sits beside the
 * middle. recoil: what is left of the stronger kick, two of them do not add up.
 */
export const AKIMBO = { spread: 1.5, move: 0.92, recoil: 0.6, hand: 9 };
/**
 * Bullet storm: both guns turn all around and need no ammunition, their owner cannot walk. rate: share of the usual
 * time between two shots. turn: radians per second. damage: share of hits that gets through meanwhile. power: damage of a
 * bullet compared with a usual shot, level by level: more at the start than other abilities, where the guns are weak too.
 */
export const STORM = { seconds: 3.5, perTier: 0.75, rate: 0.45, turn: 13, damage: 0.25, power: [0.75, 1.03, 1.16, 1.4, 1.52] };
/** Damage of a bullet of the storm at a level */
export const stormPower = (tier: number, arena = false) => (arena ? abilityPower(tier) * ARENA.storm.power : nth(STORM.power, tier));
/** Share of hits that gets through to somebody in a storm or in the middle of a ram */
export const stormTaken = (arena: boolean) => (arena ? ARENA.storm.damage : STORM.damage);
/** A run straight ahead that knocks over everything in the way. Only stormTaken() of the damage gets through meanwhile. */
export const RAM = { speed: 560, seconds: 0.4, perTier: 0.06, damage: 26, knock: 520, stun: 0.6, reach: 24 };
/** A jump to another place, without touching what is in between. It ends earlier rather than inside an obstacle. */
export const BLINK = { distance: 270, perTier: 45, invuln: 0.25 };
/** Invisible: zombies lose track of the player, who cannot attack meanwhile. Pressing the key again ends it early. */
export const VANISH = { seconds: 3, perTier: 0.6, speed: 1.2 };
/** Zombies within reach of the one they bite. From so much closer than their reach on they slow down, over so many pixels, to this share of their own speed. */
export const HEEL = { from: 3, over: 8, least: 0.1 };
/** Zombies that see nobody. speed: share of their own. seconds until each picks another way. last: how many of them go where somebody was seen last. */
export const SEARCH = { speed: 0.6, seconds: 1.1, last: 0.4 };
/** Whoever was blind in the night sees again so far outside of it, not at its very edge: otherwise they go in and out with every step */
export const DAWNS = 30;
/** A spitter keeps its distance: closer than `near` it backs off until it has got to `back`, and closer than `far` it stands and spits */
export const SPITTER = { near: 210, back: 235, far: 300 };
/** The wall of the builder: one piece per press, snapped to the tiles of the map */
export const WALL = {
  /** Pieces that can be saved up, and what every level adds */
  stock: 5,
  stockPerTier: 1,
  /** Seconds until one piece stands, by level. They are built one after the other. */
  seconds: [4.5, 3.5, 2.7, 2.1, 1.6],
  /** Share of its health a building site begins with, the rest comes as it grows */
  begun: 0.15,
};
export const buildSeconds = (tier: number) => nth(WALL.seconds, tier);
/** How far a building site is, 0..1. state: the level it is built with, 0 in saves from before that counted */
export const builtShare = (u: { life: number; state?: number }) => Math.min(1, Math.max(0, 1 - u.life / buildSeconds(u.state || 3)));
/**
 * There is no limit to what somebody builds, but everything of its kind that still stands slows down how fast the next one
 * recharges: by this share of the usual time each. With 4 turrets that is twice as long, with 8 three times.
 */
export const CROWDING = { turret: 0.25, springplate: 0.25, mine: 0.25, wall: 0.05, trap: 0.1 };
/** What a spike trap does and lasts, compared with ZONES.spikes, by the tier of the weapon */
export const TRAP_POWER = [0.9, 1.05, 1.2, 1.3];
export const trapPower = (tier: number) => nth(TRAP_POWER, tierIn(tier)) * (tierIn(tier) > 1 ? levelPower('trap', tier) : 1);
/**
 * The hop of the builder: a leap over their own walls and over zombies, not over trucks. extra: it goes this much further
 * where it would otherwise come down on something. least: a shorter one is not worth it and does not begin.
 */
export const HOP = { speed: 360, distance: 200, perTier: 30, extra: 65, least: 24, invuln: 0.15 };
export const hopDistance = (tier: number) => byTier(HOP.distance, HOP.perTier, tier);
/**
 * A player who walks onto a spring plate of the tinkerer flies like in a hop, but wherever they were walking. step: this close
 * to its middle. left: this far away from where they came down, or from a plate they have just put under their own feet, before
 * a plate throws them again, and rest: so many seconds later. What a plate does to zombies is in src/sim/levels/springplate.ts.
 */
export const SPRING = { speed: 480, distance: 240, extra: 65, least: 60, invuln: 0.15, step: 17, left: 26, rest: 0.8, foe: { distance: 130, rest: 2 } };
/**
 * The mason: structures within this range repair this share of their health per second.
 */
export const MASON = { range: 120, perSecond: 0.015 };
/**
 * The ring around a pole of the Livewire, in which friends attack and reload faster, and the circle on which the Livewire swings: the same one.
 * half: half of how wide it is. rate: how much faster, by level. duel: share of that in the arena. poles: how many may stand, in the arena
 * so many less. A level has one more, see mostPoles() in levels/livewire.ts.
 */
export const RING = { radius: 150, half: 30, rate: [0.25, 0.27, 0.3, 0.32, 0.35], duel: 0.5, poles: 5, fewer: 2, stock: 3, ahead: 46 };
export const ringRate = (tier: number, arena = false): number => Math.round(100 * nth(RING.rate, tier) * (arena ? RING.duel : 1)) / 100;
/**
 * The swing of the Livewire. reach: how far away a pole can be, cone: how far off the aim, near: one this close is taken wherever somebody looks.
 * pull: speed on the way to the ring, and the shortest and the longest time for it. speed and seconds: around the pole, by level. room: so much
 * of the circle (rad) has to be free. taken: share of a bite that gets through meanwhile. late: so long after coming down a press still
 * catches the next pole. keep: the marked pole stays unless another one is so much better (rad), and it may be so much further away.
 * turns: where they set a pole themselves it turns their way by this (rad), the first one with room counts.
 * off: how far somebody who lets go flies on, by level, and how much further where there is no place to come down.
 */
export const SWING = {
  reach: 420, cone: 0.6, near: 215, pull: 1350, least: 0.1, most: 0.22, speed: 420, seconds: [2.5, 2.7, 2.9, 3.1, 3.3], room: 1.2, taken: 0.35, late: 0.2,
  off: [95, 95, 170, 180, 190], extra: 65, keep: { angle: 0.12, far: 1.05 }, turns: [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.5],
};
export const swingSeconds = (tier: number): number => nth(SWING.seconds, tier);
export const swingOff = (tier: number): number => nth(SWING.off, tier);
/** Seconds of a whole round */
export const ROUND = (Math.PI * 2 * RING.radius) / SWING.speed;
/** The momentum of the Livewire: wires reach so much further while swinging and for so many seconds afterwards */
export const MOMENTUM = { reach: 1.25, seconds: 1 };
/** A fan of throwing knives */
export const KNIVES = { count: 7, spread: 0.15, damage: 24, speed: 760, life: 0.45, pierce: 1, knock: 60 };

/** The grenade flies further the longer its key is held. A tap drops it close by. */
export const THROW = {
  /** Seconds of holding for the longest throw */
  full: 0.7,
  /** Starting speed after a tap and after holding long enough, in units per second */
  min: 240,
  max: 1000,
  /** Seconds until it explodes, and what is left of the speed after every tick */
  fuse: 0.75,
  drag: 0.975,
};
/** strength: 0 = tap, 1 = held long enough */
export const throwSpeed = (strength: number) => THROW.min + (THROW.max - THROW.min) * strength;
/** How far a grenade gets without walls in the way */
export const throwDistance = (strength: number) => {
  const ticks = Math.round(THROW.fuse * 60);
  return ((throwSpeed(strength) / 60) * (1 - THROW.drag ** ticks)) / (1 - THROW.drag);
};
/** The strength that gets a grenade as close as possible to a distance */
export const throwStrength = (distance: number) => {
  const near = throwDistance(0);
  return Math.min(1, Math.max(0, (distance - near) / (throwDistance(1) - near)));
};
export const grenadeRadius = (power: number) => (power < 1 ? 85 + 50 * power : 125 + 10 * power);
/** Whom bullets that seek turn to: this close, and at most this far off their way (rad) */
export const SEEK = { range: 170, cone: 0.9 };
/** Passive of the necromancer: a soul for every zombie that dies this close. Raise Dead spends them, each makes the raised this much stronger. */
export const SOULS = { max: 6, range: 380, power: 0.1 };
/** A ghost that nothing can hurt and that cannot attack. The raised this close get back a share of their health per second, but altogether never more than `most` of it: it buys them time, not eternity. */
export const WRAITH = { seconds: 2.2, perTier: 0.5, speed: 1.35, healRange: 170, heal: 0.25, most: 0.5 };
/**
 * Raise Dead: whatever died a moment ago close by gets up again where it fell, as what it was, see RISEN. By level: how far
 * away and how many seconds ago it may have died, how many can stand at once, and
 * for how many seconds full health lasts: it runs down by itself, and every hit makes that quicker.
 */
export const RAISE = {
  /** Seconds to climb out of the ground */
  rise: 0.7,
  /** Share of the range of its weapon from which a raised spitter shoots */
  aimed: 0.7,
  /** The dead that are remembered altogether, the oldest are forgotten first */
  remember: 96,
  reach: [130, 160, 190, 225, 260],
  window: [4, 5, 6, 8, 10],
  most: [2, 4, 6, 9, 12],
  seconds: [6, 7.5, 9, 11, 13],
};
export const raiseReach = (tier: number) => nth(RAISE.reach, tier);
export const raiseWindow = (tier: number) => nth(RAISE.window, tier);
export const raiseMost = (tier: number) => nth(RAISE.most, tier);
export const raiseSeconds = (tier: number) => nth(RAISE.seconds, tier);
export const wraithSeconds = (tier: number) => byTier(WRAITH.seconds, WRAITH.perTier, tier);
/** Walking as a wraith. Player.form is also the timer of other forms, so the utility tells them apart. */
export const ghost = (p: { form: number; abilities: readonly { id: AbilityId }[] }): boolean => p.form > 0 && p.abilities[0]!.id === 'wraith';

/** In the air of a hop or of a spring plate: nothing reaches them, and they cannot attack */
export const hopping = (p: { form: number; fly?: number; abilities: readonly { id: AbilityId }[] }): boolean => p.fly! > 0 || (p.form > 0 && p.abilities[0]!.id === 'hop');

/** What items change about a wave, for everybody in it. Everything adds up over all players, between OMEN_LEAST and OMEN_MOST, see omens.ts */
export interface Omen {
  /** Percent more zombies, and how much faster they walk, how much more they endure and how much harder they bite */
  count: number;
  speed: number;
  health: number;
  damage: number;
  /** Percent faster that they show up */
  rush: number;
  /** Percent of them that are elite, see ELITE, and percent that are runners whatever the wave */
  elites: number;
  runners: number;
  /** So many times The Box comes on top */
  bosses: number;
  /** 1: only lamps and torches give light */
  dark: number;
  /** Steps towards many weak zombies, below 0 towards few tough ones, see SHIFT */
  shift: number;
}
export type OmenId = keyof Omen;
export const NO_OMEN: Readonly<Omen> = { count: 0, speed: 0, health: 0, damage: 0, rush: 0, elites: 0, runners: 0, bosses: 0, dark: 0, shift: 0 };
/** No wave gets worse than this. The shop does not offer what would go beyond it. */
export const OMEN_MOST: Readonly<Omen> = { count: 150, speed: 30, health: 80, damage: 60, rush: 200, elites: 50, runners: 60, bosses: 2, dark: 1, shift: 3 };
export const OMEN_LEAST: Readonly<Omen> = { ...NO_OMEN, shift: -3 };
/**
 * Every step of Omen.shift means so many times the zombies, and as many times less of what one of them is: health, coins and whatever
 * its death gives. So the wave as a whole stays what it was, and a step back undoes a step forward exactly. Bosses and the loot runner come apart from the others and stay as they are.
 * bite: exponent of the same for their bites. Not all of a crowd gets to bite at once, so with 1 many would be the easier wave, and with
 * 0 by far the harder one. In between, three steps are about as bad for the average character in both directions.
 */
export const SHIFT = { step: 1.25, bite: 0.6 };
export const crowdOf = (omen: Readonly<Omen>): number => SHIFT.step ** omen.shift;
/** What one zombie of this kind counts for, compared with a usual one */
export const shareOf = (omen: Readonly<Omen>, type: number): number => (isCommon(type) ? SHIFT.step ** -omen.shift : 1);
/** The same for how hard it bites */
export const biteOf = (omen: Readonly<Omen>, type: number): number => shareOf(omen, type) ** SHIFT.bite;
/** An elite zombie compared with a usual one of its kind */
export const ELITE = { health: 2.5, damage: 1.4, coins: 3 };
/** Share of its health that a Box has who was invited, in the first waves less of it (`first`, one entry for every five waves), and how many seconds later the zombies get furious for all of that */
export const GUEST = { health: 0.7, first: [0.22, 0.4, 0.55, 0.75], seconds: 40, perCount: 25 };
/** What a bet can be about. unhurt: not a single hit. fast: over so many seconds after the last zombie should have appeared. standing: nobody in the team fell, or somebody alone never had less than STEADY. survived: the buyer did not */
export const FEATS = ['survived', 'unhurt', 'fast', 'standing'] as const;
export type Feat = (typeof FEATS)[number];
export const FAST_SECONDS = 14;
/** Alone, whoever falls has lost anyway, so there it is about this share of the full health */
export const STEADY = 0.25;
/** Seconds that a wave may take for a bet on its speed */
export const fastLimit = (w: number) => waveSpawnSeconds(w) + FAST_SECONDS;
/** So many offers the shop has, without the one with a catch. First aid is no offer, see Sim.heal(), and neither are levels, see learning.ts */
export const OFFERS = 5;
/** The first one is a new weapon and all others are items, but the second one is a weapon as well with this chance */
export const SECOND_ARM = 0.35;
/** Chance that the shop has something that changes the waves, on top of the usual offers. So it never takes the place of anything else. */
export const ODD_OFFER = 0.6;

export interface ItemDef {
  rarity: Rarity;
  price: number;
  /** For good */
  mods: Partial<Stats>;
  /** Only in the next wave */
  next?: Partial<Stats>;
  /** What it does to the next wave, and to every wave from now on */
  nextWave?: Partial<Omen>;
  everyWave?: Partial<Omen>;
  /** For good, again for every wave its owner survives */
  grows?: Partial<Stats>;
  /** A bet on the next wave, and what it brings. Coins grow with the prices. */
  wins?: { when: Feat; mods?: Partial<Stats>; coins?: number };
  /** Paid out right away, grow with the prices */
  coins?: number;
}
export const ITEMS = {
  steak: { rarity: 0, price: 9, mods: { maxHp: 12 } },
  boots: { rarity: 0, price: 9, mods: { speed: 5 } },
  scope: { rarity: 0, price: 10, mods: { ranged: 12 } },
  gloves: { rarity: 0, price: 10, mods: { melee: 14 } },
  coffee: { rarity: 0, price: 10, mods: { attackSpeed: 9, regen: -0.1 } },
  magnet: { rarity: 0, price: 6, mods: { pickup: 45 } },
  plate: { rarity: 0, price: 10, mods: { armor: 2, speed: -2 } },
  plaster: { rarity: 0, price: 11, mods: { regen: 0.4 } },
  clover: { rarity: 0, price: 9, mods: { luck: 14 } },
  dice: { rarity: 1, price: 15, mods: { crit: 8 } },
  watch: { rarity: 1, price: 16, mods: { cooldown: 18 } },
  leech: { rarity: 1, price: 18, mods: { lifesteal: 2 } },
  piggy: { rarity: 1, price: 16, mods: { greed: 12 } },
  gunpowder: { rarity: 1, price: 18, mods: { damage: 13 } },
  spring: { rarity: 1, price: 12, mods: { knock: 40, melee: 8 } },
  vest: { rarity: 1, price: 19, mods: { armor: 4, maxHp: 10 } },
  apbullets: { rarity: 2, price: 28, mods: { pierce: 1, ranged: 10 } },
  energy: { rarity: 2, price: 27, mods: { attackSpeed: 18, speed: 6, maxHp: -8 } },
  heart: { rarity: 2, price: 29, mods: { maxHp: 35, regen: 0.4 } },
  berserk: { rarity: 2, price: 29, mods: { melee: 45, lifesteal: 2, ranged: -20 } },
  sniper: { rarity: 2, price: 29, mods: { ranged: 40, crit: 6, melee: -20 } },
  glass: { rarity: 3, price: 40, mods: { damage: 50, maxHp: -30 } },
  exo: { rarity: 3, price: 47, mods: { armor: 8, speed: 10, damage: 15 } },
  brain: { rarity: 3, price: 44, mods: { cooldown: 60, luck: 20, attackSpeed: 12 } },
  cactus: { rarity: 1, price: 16, mods: { thorns: 60 } },
  feather: { rarity: 1, price: 17, mods: { dodge: 6 } },
  pouch: { rarity: 1, price: 17, mods: { refund: 10 } },
  mask: { rarity: 2, price: 26, mods: { ambush: 40 } },
  battery: { rarity: 2, price: 28, mods: { recharge: 2 } },
  phoenix: { rarity: 3, price: 59, mods: { secondWind: 1 } },
  supply: { rarity: 3, price: 73, mods: { endless: 1 } },
  // For whoever carries something that burns. Nobody else gets them offered, see kindles() in benefit.ts
  matches: { rarity: 0, price: 12, mods: { fire: 25 } },
  pitch: { rarity: 1, price: 16, mods: { mire: 15 } },
  bellows: { rarity: 1, price: 17, mods: { leap: 1 } },
  chili: { rarity: 2, price: 32, mods: { fire: 105 } },
  // Those with a catch. More zombies also mean more coins for everybody, that is part of the price.
  bell: { rarity: 0, price: 10, mods: {}, next: { attackSpeed: 60 }, nextWave: { count: 50 } },
  socks: { rarity: 0, price: 7, mods: { speed: 7 }, nextWave: { runners: 35 } },
  iou: { rarity: 0, price: 0, mods: { greed: -10 }, coins: 27 },
  card: { rarity: 0, price: 9, mods: { reroll: -35, luck: -12 } },
  serum: { rarity: 0, price: 6, mods: { maxHp: -4 }, next: { damage: 80 } },
  target: { rarity: 1, price: 19, mods: { bulk: 50, taken: 20 } },
  fuse: { rarity: 1, price: 11, mods: { crit: 12 }, nextWave: { dark: 1 } },
  megaphone: { rarity: 1, price: 15, mods: { greed: 7 }, everyWave: { count: 15 } },
  slip: { rarity: 1, price: 10, mods: {}, wins: { when: 'unhurt', coins: 36 } },
  timer: { rarity: 1, price: 11, mods: {}, wins: { when: 'fast', mods: { attackSpeed: 14 } } },
  oath: { rarity: 1, price: 12, mods: {}, next: { taken: 40 }, wins: { when: 'standing', mods: { maxHp: 20 } } },
  tooth: { rarity: 2, price: 20, mods: {}, next: { greed: 60 }, nextWave: { elites: 20 } },
  mushroom: { rarity: 2, price: 21, mods: { taken: 8 }, grows: { damage: 7 } },
  metronome: { rarity: 2, price: 23, mods: { attackSpeed: 32 }, everyWave: { speed: 4 } },
  soup: { rarity: 1, price: 10, mods: { cooldown: 10 }, everyWave: { shift: 1 } },
  gym: { rarity: 1, price: 10, mods: { crit: 5 }, everyWave: { shift: -1 } },
  hourglass: { rarity: 2, price: 22, mods: { cooldown: 45 }, nextWave: { rush: 100 } },
  invite: { rarity: 3, price: 31, mods: { damage: 32 }, nextWave: { bosses: 1 } },
  crown: { rarity: 3, price: 38, mods: { damage: 40, attackSpeed: 25 }, everyWave: { health: 10, damage: 6 } },
  pandora: { rarity: 3, price: 32, mods: {}, nextWave: { count: 40, speed: 12, elites: 10 }, wins: { when: 'survived', mods: { maxHp: 20, damage: 20, luck: 25 } } },
} as const satisfies Record<string, ItemDef>;
export type ItemId = keyof typeof ITEMS;
export const item = (id: ItemId): ItemDef => ITEMS[id];
/** Coins that an item pays out, in the shop after this wave or for a bet on it */
export const payout = (amount: number, w: number): number => Math.round(amount * priceScale(w));

// ── Allies, structures and effects on the ground ─────────────────
export interface UnitDef {
  /** At wave 1. Grows with the damage of the zombies, so that a structure lasts equally long in every wave. */
  hp: number;
  radius: number;
  /** Lies on the ground: everybody walks and shoots over it, and nobody bites it */
  flat?: true;
  /** Solid, but players walk through */
  yields?: true;
  /** Nobody walks through it */
  solid: boolean;
  /** Bullets stop there and damage it, those of friends as well */
  cover: boolean;
  /** Half the side of a square that fills a tile: zombies neither see nor path through it, see map.blocked */
  block?: number;
  /** Zombies go for it like for a player */
  bait: boolean;
  /** Seconds, 0 = until it is destroyed */
  life: number;
  /** A building site: what stands there when its life is over */
  becomes?: 'wall';
  /** How many of them one player can have. A new one replaces the oldest. What is built has no limit, see CROWDING. */
  limit: number;
  /** For those that fight: walking speed, damage, seconds between attacks and how far they reach */
  speed?: number;
  damage?: number;
  cooldown?: number;
  range?: number;
  /** Shoots what this weapon shoots instead of biting, with its own damage */
  shoots?: WeaponId;
  /** Its health runs down by itself, see RAISE. When it is gone, so is the unit. Not taken along into the next wave. */
  drains?: true;
  /** Bursts at its end, and as soon as it gets to an enemy: radius, the damage is the one above */
  bursts?: number;
  /** Counts for the statistics as this */
  source: AbilityId | 'flaregun';
}
/** Zombies do so many times their damage to a wall, finished or not: only few of them get at it at once */
export const GNAW = 1.6;
export const UNITS = {
  // Everybody's shots hit it, also those of its owner and of other turrets, and zombies go for it
  turret: { hp: 110, radius: 14, solid: true, cover: true, bait: true, life: 0, limit: Infinity, damage: 5, cooldown: 0.3, range: 340, source: 'turret' },
  // A pole of the Livewire. Nobody goes for it, and whoever walks past bites it. How many: see RING
  pylon: { hp: 130, radius: 9, solid: false, cover: false, bait: false, life: 0, limit: Infinity, source: 'pylon' },
  // What is left of its health is how many it can still throw, see src/sim/levels/springplate.ts
  springplate: { hp: 60, radius: 18, flat: true, solid: false, cover: false, bait: false, life: 0, limit: Infinity, source: 'springplate' },
  wall: { hp: 400, radius: 25, block: 25, solid: true, cover: true, bait: false, life: 0, limit: Infinity, source: 'wall' },
  // A piece of the walls a castle grows, see src/sim/levels/shields.ts. Shots of friends go over it
  rampart: { hp: 150, radius: 15, solid: true, cover: false, bait: false, life: 6, limit: 4, source: 'wall' },
  // A piece of the load of a crane, see levels/support.ts
  bricks: { hp: 160, radius: 25, block: 25, solid: true, cover: true, bait: false, life: 4, limit: 2, source: 'hop' },
  // Zombies and players still walk through and shots fly over it, whoever fires them. One at a time, see finish. life: see WALL.seconds
  site: { hp: 400, radius: 25, solid: false, cover: false, bait: false, life: 4.5, becomes: 'wall', limit: Infinity, source: 'wall' },
  // More than one only at the last level, see levels/shadows.ts
  decoy: { hp: 90, radius: 14, solid: false, cover: false, bait: true, life: 5, limit: 3, source: 'clone' },
  // What a dash leaves behind at its last level, see src/sim/levels/heavy.ts
  image: { hp: 60, radius: 14, solid: false, cover: false, bait: true, life: 1.7, limit: 1, source: 'dash' },
  // A shadow clone whose place has been swapped as often as its level allows
  double: { hp: 90, radius: 14, solid: false, cover: false, bait: true, life: 5, limit: 1, source: 'clone' },
  // The two that come along at level IV, and what a leap leaves among the caltrops, see src/sim/levels/hunt.ts
  packdog: { hp: 80, radius: 11, solid: false, cover: false, bait: false, life: 0, limit: 2, speed: 270, damage: 9, cooldown: 0.55, range: 240, source: 'sic' },
  meat: { hp: 60, radius: 9, solid: false, cover: false, bait: true, life: 2.2, limit: 1, source: 'leap' },
  dog: { hp: 80, radius: 11, solid: false, cover: false, bait: false, life: 0, limit: 1, speed: 270, damage: 9, cooldown: 0.55, range: 240, source: 'sic' },
  // A flare that burns on the ground and makes everybody look, and whoever died in an inferno. See src/sim/levels/fire.ts
  flare: { hp: 60, radius: 10, flat: true, solid: false, cover: false, bait: true, life: 1.5, limit: 2, source: 'flaregun' },
  ash: { hp: 34, radius: 14, solid: true, yields: true, cover: false, bait: false, life: 3, limit: 6, source: 'inferno' },
  // The raised dead. RAISE says how many there are and how fast their health runs down
  risenWalker: { hp: 42, radius: 13, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 12, speed: 125, damage: 10, cooldown: 0.6, range: 420, source: 'raise' },
  risenRunner: { hp: 28, radius: 12, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 12, speed: 215, damage: 7, cooldown: 0.35, range: 420, source: 'raise' },
  risenSpitter: { hp: 30, radius: 13, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 12, speed: 105, damage: 15, cooldown: 1, range: 420, shoots: 'wand', source: 'raise' },
  risenBloater: { hp: 55, radius: 18, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 12, speed: 100, damage: 38, cooldown: 0, range: 420, bursts: 95, source: 'raise' },
  risenBrute: { hp: 170, radius: 22, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 12, speed: 80, damage: 42, cooldown: 1.1, range: 420, source: 'raise' },
  // What is left of a boss
  colossus: { hp: 320, radius: 20, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 1, speed: 105, damage: 45, cooldown: 0.9, range: 420, source: 'raise' },
  // Six of them in one body, see HYDRA in src/sim/levels/undead.ts. Every head bites for itself
  hydra: { hp: 260, radius: 26, solid: false, cover: false, bait: true, life: 0, drains: true, limit: 1, speed: 110, damage: 11, cooldown: 0.5, range: 420, source: 'raise' },
} as const satisfies Record<string, UnitDef>;
export type UnitKind = keyof typeof UNITS;
/** What a dead zombie comes back as, by its type */
export const RISEN: readonly UnitKind[] = ['risenWalker', 'risenRunner', 'risenSpitter', 'risenBloater', 'risenBrute', 'colossus', 'risenRunner', 'colossus', 'risenRunner', 'risenRunner', 'colossus'];
/** What the dog is up to. The renderer poses it after this, so it is part of the snapshot. */
export const DOG_STATE = { run: 0, leap: 1, hold: 2, hurt: 3, bite: 4, sit: 5 } as const;
/** The hunter's dog. Its bites, speed and health are in UNITS. */
export const DOG = {
  /** Seconds until a dead one comes back during a wave */
  back: 12,
  /** How far from its owner it goes after zombies, and when it stops following and sits down */
  guard: 240,
  heel: 55,
  /** Below the first share of its health it comes back to its owner, and goes again above the second */
  hurt: 0.35,
  healed: 0.8,
  /** Share of its health per second while coming back, and while nothing is going on */
  nurse: 0.18,
  rest: 0.03,
  /** Fetch!: flight to the target, then holding it down. All damage is multiplied by the power of the tier. */
  range: 480,
  leapSpeed: 1100,
  leapMax: 0.6,
  pounce: 60,
  splash: 24,
  splashRadius: 65,
  hold: 2.2,
  holdPerPower: 1.2,
  bite: 22,
  biteEvery: 0.25,
  /** Share of its health per second it wins back while holding, so that the pack does not tear it off at once */
  grit: 0.2,
  /** Share of the hold for which the big ones are stunned */
  bruteStun: 0.5,
  bossStun: 0.25,
};
export const unit = (kind: UnitKind): UnitDef => UNITS[kind];

export interface ZoneDef {
  radius: number;
  life: number;
  /** Per second to every zombie in it, grows with their health */
  damage: number;
  /** Zombies in it walk this much slower, 0..1 */
  slow: number;
  source: AbilityId | 'flaregun' | 'molotov' | 'dragon' | 'torch' | 'trap' | 'sword' | 'wand' | 'skullstaff' | 'shuriken' | 'axe' | 'crossbow' | 'tribow' | 'hammer' | 'defib' | 'longwire';
  /** It moves with its owner, and every zombie in it goes for them */
  lure?: boolean;
  /** Extra armor of the owner while it lasts */
  armor?: number;
  /** Friends in it walk this much faster, 0..1 */
  hastens?: number;
  /** Fire: instead of biting it sets alight, so that overlapping patches do not add up. damage is then what the burning does. */
  burns?: boolean;
  /** Whoever stands in it takes this much more from everybody, 0..1 */
  exposes?: number;
  /** A ring that runs outwards this fast and hits whatever it passes once */
  grow?: number;
  /** Health for the first hurt friend who steps on it, which uses it up. Per point of ability power. */
  heals?: number;
  /** Seconds of its life that every bite takes off: it also wears out by being used. Better upgrades wear less. */
  wear?: number;
  /** Time does nothing to it, only wear, and it is still there in the next wave */
  stays?: boolean;
}
export const ZONES = {
  fire: { radius: 46, life: 3, damage: 12, slow: 0, source: 'inferno', burns: true },
  // Left behind by the fire dash
  trail: { radius: 30, life: 2.6, damage: 11, slow: 0, source: 'firedash', burns: true },
  // Where a flare, a bottle or a ball of the dragon cannon came down
  embers: { radius: 46, life: 2.4, damage: 9, slow: 0, source: 'flaregun', burns: true },
  oil: { radius: 68, life: 4, damage: 13, slow: 0.25, source: 'molotov', burns: true },
  napalm: { radius: 38, life: 2, damage: 18, slow: 0, source: 'dragon', burns: true },
  // What only the levels of fire weapons leave behind, see levels/fire.ts: drops of pitch, the light of a flare, tar,
  // the smoke of a dash, and the sun over a pyromaniac
  pitch: { radius: 18, life: 2, damage: 7, slow: 0, source: 'torch', burns: true },
  flarelight: { radius: 120, life: 3, damage: 0, slow: 0, source: 'flaregun', exposes: 0.15 },
  tar: { radius: 130, life: 6, damage: 0, slow: 0.85, source: 'molotov' },
  smoke: { radius: 36, life: 3.2, damage: 0, slow: 0.35, source: 'firedash' },
  sun: { radius: 240, life: 5, damage: 0, slow: 0, source: 'inferno' },
  // The ring of the inferno. damage: once to whatever it passes, per point of ability power
  nova: { radius: 24, life: 0.55, damage: 30, slow: 0, source: 'inferno', grow: 420 },
  // The way of a siege ram, and the banner of a king's challenge
  lane: { radius: 44, life: 4, damage: 0, slow: 0, source: 'bash', hastens: 0.3 },
  banner: { radius: 170, life: 5, damage: 0, slow: 0, source: 'taunt' },
  spikes: { radius: 55, life: 25, damage: 14, slow: 0.5, wear: 0.08, stays: true, source: 'trap' },
  caltrops: { radius: 55, life: 5, damage: 8, slow: 0.6, source: 'leap' },
  // Where the great sword of a Dawnbringer came down, see levels/sword.ts
  hallow: { radius: 80, life: 3, damage: 0, slow: 0.35, source: 'sword' },
  // Where the bolt of a raised spitter burst, a bolt of the Bone Conductor, and the grasping hands of a Skull Staff, see levels/undead.ts
  bile: { radius: 40, life: 2, damage: 3, slow: 0.25, source: 'raise' },
  note: { radius: 10, life: 7, damage: 0, slow: 0, source: 'wand' },
  grave: { radius: 78, life: 3.5, damage: 0, slow: 0.5, source: 'skullstaff' },
  // Where somebody has burned to death at the end of a Heavy Mono-Wire, see levels/wires.ts
  campfire: { radius: 38, life: 2.5, damage: 9, slow: 0, source: 'longwire', burns: true },
  // The ring of a Livewire who has swung all the way around, see levels/livewire.ts
  blaze: { radius: 150, life: 3, damage: 0, slow: 0, source: 'swing' },
  // The pool of a blood nova from level III on, see levels/undead.ts
  redtide: { radius: 105, life: 5, damage: 0, slow: 0.25, source: 'bloodnova' },
  // A star that waits for the next throw, where one has hit somebody, and an axe in the ground, see levels/thrown.ts
  star: { radius: 130, life: 6, damage: 0, slow: 0, source: 'shuriken' },
  sign: { radius: 8, life: 3, damage: 0, slow: 0, source: 'shuriken' },
  axe: { radius: 12, life: 7, damage: 0, slow: 0, source: 'axe' },
  // Whoever stands in it sees nobody, see levels/shadows.ts
  night: { radius: 220, life: 3.6, damage: 0, slow: 0, source: 'vanish' },
  // What a bullet storm leaves on the ground from level II on, see levels/guns.ts
  brass: { radius: 150, life: 6, damage: 0, slow: 0, source: 'storm' },
  // Where the wire of a crossbow is nailed, and where the arrows of a triple bow are about to come down, see levels/hunt.ts
  wire: { radius: 12, life: 3, damage: 0, slow: 0, source: 'crossbow' },
  rain: { radius: 140, life: 1.6, damage: 0, slow: 0, source: 'tribow' },
  // The ground a tank has broken, see levels/heavy.ts
  rubble: { radius: 230, life: 4, damage: 0, slow: 0.2, source: 'shockwave' },
  challenge: { radius: 340, life: 5, damage: 0, slow: 0, source: 'taunt', lure: true, armor: 4 },
  // A nail and a plank of the hammer, the heart of a Lazarus Machine and the tent of a pack, see levels/support.ts
  nail: { radius: 9, life: 14, damage: 0, slow: 0, source: 'hammer' },
  plank: { radius: 20, life: 15, damage: 0, slow: 0, source: 'hammer' },
  heart: { radius: 110, life: 5, damage: 0, slow: 0, source: 'defib' },
  tent: { radius: 90, life: 8, damage: 0, slow: 0, source: 'medpack' },
  medpack: { radius: 26, life: 20, damage: 0, slow: 0, source: 'medpack', heals: 30 },
} as const satisfies Record<string, ZoneDef>;
export type ZoneKind = keyof typeof ZONES;

/** Holding the button of a shield raises it, see src/sim/kits/knight.ts */
export const SHIELD = {
  /** A hit this soon after raising costs nothing and strikes back */
  perfect: 0.15,
  /** Lowered for less than this and raised again: no perfect block, so tapping does not pay */
  retap: 0.4,
  /** Seconds after lowering until it refills, and from empty to full */
  pause: 1,
  refill: 3,
  /**
   * Against zombies, not in the arena. wear: share of its full strength that every blocked hit costs on top of the damage, so that many
   * small ones are what breaks it. Up to wave `from` nothing, from `full` on all of it, as with fire. most: a single hit never costs more than this share, however hard it is. rest: seconds without
   * being hit until it refills.
   */
  wear: 0.15,
  from: 5,
  full: 10,
  most: 0.5,
  rest: 2.5,
  /** Seconds it is gone after breaking, and the share it comes back with */
  broken: 4,
  back: 0.35,
  /** Speed at which the other weapon gets ready while the shield is up */
  cadence: 0.65,
  /** Stun of a biter after a perfect block */
  stun: 1.2,
  /** Damage and speed of acid thrown back, the damage grows with the health of the zombies */
  acid: 30,
  acidSpeed: 560,
};
/** A short rush behind the shield */
export const BASH = { seconds: 0.18, perTier: 0.025, damage: 16, knock: 640, stun: 0.9, stunPerTier: 0.18, width: 30, arc: 3.4 };
/** How much bigger and longer the challenge gets with every tier, the rest is ZONES.challenge. mends: share of the shield that comes back with it, in the arena all of it */
export const TAUNT = { radiusPerTier: 40, secondsPerTier: 1, mends: 0.2 };
/** Shadow clone: how it bursts at its end, damage and stun grow with the tier. invuln: after swapping places with it */
export const CLONE = { radius: 130, damage: 45, stun: 1.1, knock: 430, invuln: 0.25 };
/**
 * Ninja: blade hits from behind (up to angle off the direction the zombie looks), on a zombie this close to a shadow
 * clone, or out of vanishing do this many times the damage.
 */
export const BACKSTAB = { factor: 2.5, angle: 1.2, busy: 60 };
/** Whoever attacks faster than usual also swings faster, up to this. A mono-wire turns that much sooner too, so its second hit lands when it is seen. */
export const SWEEP_RATE = 2.2;

/**
 * Zombies hit by these keep burning. seconds, and damage per second at wave 1 (grows with their health).
 * Whoever touches a burning one catches fire as well, but only `spread` times down the line, so it does not run away.
 */
export const BURN: Partial<Record<WeaponId | AbilityId, { seconds: number; dps: number }>> = {
  sprayer: { seconds: 2, dps: 5 },
  flamer: { seconds: 2.5, dps: 9 },
  torch: { seconds: 3, dps: 7 },
  flaregun: { seconds: 3.5, dps: 9 },
  molotov: { seconds: 3, dps: 9 },
  dragon: { seconds: 3.5, dps: 14 },
  inferno: { seconds: 3, dps: 12 },
  monowire: { seconds: 3, dps: 17.5 },
  twinwire: { seconds: 3, dps: 41 },
  longwire: { seconds: 4.5, dps: 162 },
  firehose: { seconds: 3, dps: 14 },
  firedash: { seconds: 2.5, dps: 10 },
  swing: { seconds: 2.5, dps: 8 },
  pylon: { seconds: 2.5, dps: 8 },
};
/**
 * How much of what these do is burning and not the hit, by level: only that part grows with fire damage. Measured in waves of the computer
 * players, a level at the time it usually comes. To be measured again when the numbers of a fire weapon change. What is missing here but
 * sets alight on some level has its share in KINDLED.
 */
export const BURNS: Partial<Record<WeaponId | AbilityId, readonly number[]>> = {
  sprayer: [0.17, 0.25, 0.32, 0.5], flamer: [0.1, 0.2, 0.35, 0.5], torch: [0.16, 0.25, 0.26, 0.48], flaregun: [0.2, 0.45, 0.6, 0.78],
  molotov: [0.45, 0.6, 0.67, 0.75], dragon: [0.45, 0.35, 0.38, 0.65], monowire: [0.56, 0.69, 0.74, 0.65], twinwire: [0.48, 0.71, 0.68, 0.82],
  longwire: [0.12, 0.22, 0.35, 0.83], inferno: [0.25, 0.21, 0.18, 0.3, 0.25], firedash: [1, 0.95, 0.9, 0.95, 0.82], swing: [0, 1, 0.55, 0.26, 0.55], pylon: [1, 1, 1, 1, 1],
};
export const KINDLED = 0.24;
/** An item for fire damage is offered from this much more damage per coin on, as a share of everything its buyer does, and pitch and sparks from this share of burning on. Gunpowder gives 0.007 per coin. */
export const WARMS = { damage: 0.006, rest: 0.35 };
export const FIRE = {
  /** So many burning patches of one player lie on the ground at most, the oldest one goes out. One on top of another of its kind only feeds it: share of the radius. */
  patches: 32,
  /** Seconds that the oldest one takes to go out */
  out: 0.3,
  same: 0.4,
  /** Whoever is wet with fuel burns so many times as long */
  wet: 2,
  spread: 2,
  /** Gap between two bodies that is still close enough to catch fire, and seconds between two tries */
  reach: 5,
  /** As far a spark flies, see leap in Stats */
  leap: 70,
  every: 0.4,
  /** How much of the fire is left in whoever caught it from somebody else */
  passed: 0.75,
  /** The fire dash, and what every further tier adds to it and to the life of its trail */
  dash: 0.21,
  dashPerTier: 0.035,
  trailPerTier: 0.6,
  /** What every further tier adds to the reach of the inferno, in seconds of running */
  novaPerTier: 0.09,
  /** The fireproof do this much more damage to burning zombies, and take this share of a barrel or bloater */
  bonus: 1.3,
  proof: 0.3,
  /**
   * The longer a zombie burns, the less any fire does to it, no matter whose it is: good against many, not against one that lasts.
   * after: seconds of burning that change nothing. Every further one takes `each` off, down to `least`. most: it never counts more seconds
   * than this. cool: seconds it forgets in every second without flames. from, full: up to the first wave nothing of this counts, so that
   * the first boss is no harder for beginners, from the second one on all of it.
   */
  char: { after: 0.5, each: 0.4, least: 0.15, most: 6, cool: 1, from: 5, full: 10 },
};
/** 0 up to the wave `from`, 1 from `full` on: beginners meet the first boss without it */
export const phasedIn = ({ from, full }: { from: number; full: number }, w: number): number => Math.min(1, Math.max(0, w - from) / (full - from));
/** Share of the damage of fire that still counts for a zombie that has burned for so many seconds */
export const charred = (seconds: number, w: number): number => {
  const { after, each, least } = FIRE.char;
  return 1 - phasedIn(FIRE.char, w) * Math.min(1 - least, each * Math.max(0, seconds - after));
};

// ── Characters ─────────────────────────────────────────────────────
/** What a character can do all the time, without a button. The effects are stats, so items can add to them. */
export const PASSIVES = {
  haggler: { mods: { greed: 12 } },
  nimble: { mods: { dodge: 15 } },
  spikes: { mods: { thorns: 100 } },
  overcharge: { mods: { recharge: 4 } },
  ambusher: { mods: { ambush: 100 } },
  // Those without mods are played out in src/sim/kits/
  bulwark: { mods: { armor: 2 } },
  akimbo: { mods: { refund: 20 } },
  mason: { mods: {} },
  souls: { mods: {} },
  companion: { mods: {} },
  fireproof: { mods: {} },
  thirst: { mods: { lifesteal: 2.2 } },
  bedside: { mods: { regen: 0.4 } },
  momentum: { mods: {} },
} as const satisfies Record<string, { mods: Partial<Stats> }>;
export type PassiveId = keyof typeof PASSIVES;

export interface CharacterDef {
  /** Differences to BASE_STATS */
  stats: Partial<Stats>;
  /** What the primary and secondary button start with */
  weapons: readonly [WeaponId, WeaponId];
  /** What the shop offers for the primary and for the secondary weapon. ['tool']: the tool from weapons stays there, see tools.ts */
  slots: readonly [readonly Category[], readonly Category[]];
  /** Utility and special */
  abilities: readonly [AbilityId, AbilityId];
  passive: PassiveId;
  /** Share of the usual effect that the first aid kit of the shop has, 1 if left out */
  medkit?: number;
}
export const CHARACTERS = {
  survivor: { stats: {}, weapons: ['pistol', 'bat'], slots: [['gun', 'blade', 'heavy', 'wire', 'fire', 'thrown', 'bow'], ['gun', 'blade', 'heavy', 'wire', 'fire', 'thrown', 'bow']], abilities: ['dash', 'grenade'], passive: 'haggler' },
  acrobat: { stats: { speed: 14, maxHp: -15, knock: -25 }, weapons: ['pistol', 'machete'], slots: [['gun', 'thrown'], ['blade', 'wire', 'thrown']], abilities: ['roll', 'grenade'], passive: 'nimble' },
  tank: { stats: { maxHp: 85, armor: 4, speed: -14, melee: 15, ranged: -20 }, weapons: ['sledge', 'bat'], slots: [['heavy'], ['heavy', 'fire']], abilities: ['ram', 'shockwave'], passive: 'spikes' },
  gunner: { stats: { ranged: 15, maxHp: 15, melee: -35 }, weapons: ['smg', 'pistol'], slots: [['gun'], ['gun']], abilities: ['bullettime', 'storm'], passive: 'akimbo' },
  engineer: { stats: { cooldown: 40, damage: 20, maxHp: 30, melee: -35 }, weapons: ['pistol', 'bat'], slots: [['gun'], ['heavy', 'gun']], abilities: ['springplate', 'turret'], passive: 'overcharge' },
  ninja: { stats: { speed: 8, melee: 20, maxHp: -25, ranged: -15 }, weapons: ['machete', 'shuriken'], slots: [['blade'], ['thrown', 'wire']], abilities: ['vanish', 'clone'], passive: 'ambusher' },
  knight: { stats: { maxHp: 20, speed: -10 }, weapons: ['sword', 'buckler'], slots: [['blade'], ['shield']], abilities: ['bash', 'taunt'], passive: 'bulwark' },
  builder: { stats: { maxHp: 20, melee: 25, ranged: -15 }, weapons: ['hammer', 'trap'], slots: [['heavy', 'gun'], ['tool']], abilities: ['hop', 'wall'], passive: 'mason' },
  necromancer: { stats: { maxHp: -25, cooldown: 15 }, weapons: ['wand', 'machete'], slots: [['magic'], ['blade']], abilities: ['wraith', 'raise'], passive: 'souls' },
  hunter: { stats: { maxHp: -25, speed: 4 }, weapons: ['bow', 'machete'], slots: [['bow'], ['blade', 'thrown']], abilities: ['leap', 'sic'], passive: 'companion' },
  pyro: { stats: { maxHp: -25, damage: 4 }, weapons: ['sprayer', 'torch'], slots: [['fire'], ['fire', 'wire', 'thrown']], abilities: ['firedash', 'inferno'], passive: 'fireproof' },
  vampire: { stats: { speed: 6, maxHp: -10 }, weapons: ['claws', 'wand'], slots: [['blade'], ['magic']], abilities: ['bats', 'bloodnova'], passive: 'thirst', medkit: 0.3 },
  medic: { stats: { damage: -4, speed: 4, maxHp: 30 }, weapons: ['pistol', 'defib'], slots: [['gun'], ['tool']], abilities: ['medpack', 'adrenaline'], passive: 'bedside' },
  livewire: { stats: { speed: 6, maxHp: -5 }, weapons: ['monowire', 'shuriken'], slots: [['wire'], ['wire', 'thrown']], abilities: ['swing', 'pylon'], passive: 'momentum' },
} as const satisfies Record<string, CharacterDef>;
export type CharacterId = keyof typeof CHARACTERS;
/** Share of the maximum health that the first aid kit of the shop restores for this character */
export const medkitShare = (char: CharacterId): number => MEDKIT_HEAL * ((CHARACTERS[char] as CharacterDef).medkit ?? 1);

/** First aid packs land this far in front. self: share that whoever dropped it gets. full: with more of their health than this, nobody picks one up. worth: with less, computer players use one, which costs nothing and is ready again soon. */
export const PACK = { throw: 60, self: 0.5, full: 0.95, worth: 0.88 };
/** From level II on it finds whoever needs it, so none is wasted any more and there is less in it. The tent of level V is shared by everybody in it. */
export const packShare = (tier: number): number => nth([1, 0.9, 0.75, 0.55, 1], tier);
/**
 * Reviving a fallen friend: the medic stands still within reach until it is done. Bites hurt as always, but do not
 * break it off. Letting go does, then it begins from the start.
 * By tier of the defibrillator: seconds it takes, share of their health the friend comes back with, and cooldown until the
 * next one. The shock has its own.
 */
export const REVIVE = { seconds: [3.75, 3, 2.3, 1.75], reach: 46, health: [0.2, 0.3, 0.42, 0.55], invuln: 1.5, cooldown: [22, 18, 14, 10.5] };
export const reviveSeconds = (tier: number) => nth(REVIVE.seconds, tierIn(tier));
export const reviveHealth = (tier: number) => nth(REVIVE.health, tierIn(tier));
export const reviveCooldown = (tier: number, cdr: number) => nth(REVIVE.cooldown, tierIn(tier)) * cooldownFactor(cdr);
/**
 * The defibrillator tapped: a bolt at the first one in front (up to angle off the aim) or else at the closest around,
 * which goes on to the closest one within jump, until it has hit as many as targets says. By tier: reach of the first
 * jump, targets, damage to each and the seconds they are stunned.
 */
export const DEFIB = { angle: 0.7, jump: 110, reach: [200, 215, 230, 245], targets: [4, 5, 6, 8], damage: [20, 28, 37, 42], stun: [0.45, 0.6, 0.8, 1] };
/** What it does in a wave, before what makes somebody stronger */
export const shockOf = (tier: number) => ({
  reach: nth(DEFIB.reach, tierIn(tier)), targets: nth(DEFIB.targets, tierIn(tier)),
  damage: nth(DEFIB.damage, tierIn(tier)) * (tierIn(tier) > 1 ? levelPower('defib', tier) : 1), stun: nth(DEFIB.stun, tierIn(tier)),
});
export const shockDamage = (tier: number, w: number): number => shockOf(tier).damage * gearScale(w);
/** The tier of the defibrillator somebody has, 0: none, so they cannot bring back the fallen */
export const rescuer = (p: { weapons: readonly { id: WeaponId; tier: number }[] }): number => p.weapons.find((w) => w.id === 'defib')?.tier ?? 0;
/**
 * Adrenaline for the medic and every friend within radius: they walk (speed), attack and reload (attack) faster by these shares.
 * rest: seconds after it has worn off during which nobody can get it again, whoever has it to give. So it is never always on
 * and several medics do not add up. lifeline: by level, the health somebody goes on with after a killing blow, 0: it is deadly.
 */
export const ADRENALINE = {
  seconds: 6, perTier: 0.5, radius: 200, radiusPerTier: 40, speed: 0.3, speedPerTier: 0.025, attack: 0.5, attackPerTier: 0.05,
  rest: 8, lifeline: [0, 0, 0, 0.15, 0.25], invuln: 1,
};
export const rushSeconds = (tier: number, arena = false) => arena ? ARENA.rush : byTier(ADRENALINE.seconds, ADRENALINE.perTier, tier);
export const rushRadius = (tier: number) => byTier(ADRENALINE.radius, ADRENALINE.radiusPerTier, tier);
export const lifelineHealth = (tier: number) => nth(ADRENALINE.lifeline, tier);
/** Part of the prediction: how many times as fast somebody walks, and attacks and reloads, with adrenaline in their blood */
/** hum: what the ring of a pole adds, see RING. The stronger one counts */
interface Rushed { rush: number; rushTier: number; hum?: number }
export const rushPace = (p: Rushed): number => (p.rush > 0 ? 1 + byTier(ADRENALINE.speed, ADRENALINE.speedPerTier, p.rushTier) : 1);
export const rushRate = (p: Rushed): number => 1 + Math.max(p.hum ?? 0, p.rush > 0 ? byTier(ADRENALINE.attack, ADRENALINE.attackPerTier, p.rushTier) : 0);
/** Friends this close to the medic get back so much health per second */
export const BEDSIDE = { range: 150, heal: 1 };

/** The vampire. Health per second lost in a wave and healed by a kill this close, and what an empty health bar would add. */
export const THIRST = { drain: 0.8, killHeal: 1.8, killReach: 130, speed: 0.25, attack: 0.35, damage: 0.3 };
/** Bat form: seconds at tier I and per further tier, units per second, seconds before it can be ended again */
export const BATS = { seconds: 1.1, perTier: 0.2, speed: 340, minimum: 0.15 };
export const batSeconds = (tier: number): number => byTier(BATS.seconds, BATS.perTier, tier);
/** How much health is missing: 0 = none, 1 = all of it. The vampire is faster and stronger with it. */
export const bloodlust = (p: { hp: number; stats: Stats }): number => Math.min(1, Math.max(0, 1 - p.hp / p.stats.maxHp));
/** Blood nova. cost: share of the current health. heal: share of the maximum health per victim, up to `victims` of them. */
export const NOVA = { radius: 160, perTier: 18, damage: 26, pull: 460, cost: 0.15, heal: 0.04, victims: 8, victimsPerTier: 2 };
export const DEFAULT_CHARACTER: CharacterId = 'survivor';
/** Anything from outside, a browser or a message, becomes a character */
export const toCharacter = (v: unknown): CharacterId =>
  (typeof v === 'string' && Object.hasOwn(CHARACTERS, v) ? (v as CharacterId) : DEFAULT_CHARACTER);
/** The shop only has weapons that fit into one of the two places of the character. A tool only fits whoever starts with it. */
export const fits = (char: CharacterId, slot: 0 | 1, id: WeaponId): boolean =>
  (CHARACTERS[char].slots[slot] as readonly Category[]).includes(weapon(id).cat) && (weapon(id).kind !== 'tool' || CHARACTERS[char].weapons[slot] === id);
export function characterStats(id: CharacterId): Stats {
  const stats = { ...BASE_STATS };
  for (const mods of [CHARACTERS[id].stats, PASSIVES[CHARACTERS[id].passive].mods])
    for (const [k, v] of Object.entries(mods) as [keyof Stats, number][]) stats[k] += v;
  return stats;
}

// ── Zombies ────────────────────────────────────────────────────────
export const Z_WALKER = 0, Z_RUNNER = 1, Z_SPITTER = 2, Z_BLOATER = 3, Z_BRUTE = 4, Z_BOSS = 5, Z_LOOTER = 6, Z_BROOD = 7, Z_EGG = 8, Z_HATCHLING = 9, Z_DIGGER = 10;
/** The kinds by name, in the same order */
export const ENEMIES = ['walker', 'runner', 'spitter', 'bloater', 'brute', 'boss', 'looter', 'brood', 'egg', 'hatchling', 'digger'] as const;
export type EnemyId = (typeof ENEMIES)[number];
/** Z_BOSS is only The Box. What goes for every boss asks this. */
export const isBoss = (type: number): boolean => type === Z_BOSS || type === Z_BROOD || type === Z_DIGGER;
/** Heavy ones: hard to push, to stop and to carry */
export const isBig = (type: number): boolean => type === Z_BRUTE || isBoss(type);
/** The usual crowd, which items change and can make elite */
export const isCommon = (type: number): boolean => type <= Z_BRUTE;
/** Too heavy, or stuck to the ground */
export const isHeavy = (type: number): boolean => isBig(type) || type === Z_LOOTER || type === Z_EGG;
/** Can be thrown, carried and taken over: neither a boss nor an egg, and the loot runner is too quick */
export const isLoose = (type: number): boolean => type === Z_BRUTE || !isHeavy(type);
export interface ZombieDef {
  hp: number;
  speed: number;
  /** Share by which some are faster or slower than that */
  vary: number;
  /** So much faster they get over the waves at most, as a share */
  haste: number;
  damage: number;
  radius: number;
  coins: number;
  /** Share of knockback that gets through */
  push: number;
  /** First wave and spawn weight */
  from: number;
  weight: number;
}
export const ZOMBIES: readonly ZombieDef[] = [
  { hp: 16, speed: 74, vary: 0.15, haste: 0.3, damage: 5, radius: 14, coins: 1, push: 1, from: 1, weight: 10 }, // walker
  // Nobody can simply run away from it: faster than every character without items for that, also while it zigzags
  { hp: 8, speed: 275, vary: 0.04, haste: 0, damage: 2.5, radius: 12, coins: 1, push: 1.1, from: 2, weight: 1.7 }, // runner
  { hp: 20, speed: 72, vary: 0.15, haste: 0.3, damage: 5, radius: 14, coins: 2, push: 1, from: 7, weight: 1 }, // spitter
  { hp: 48, speed: 60, vary: 0.15, haste: 0.3, damage: 10, radius: 19, coins: 2, push: 0.7, from: 4, weight: 0.8 }, // bloater
  { hp: 190, speed: 56, vary: 0.15, haste: 0.3, damage: 13, radius: 25, coins: 6, push: 0.25, from: 9, weight: 0.4 }, // brute
  { hp: 1500, speed: 66, vary: 0.15, haste: 0.3, damage: 13, radius: 44, coins: 45, push: 0.04, from: 99, weight: 0 }, // boss, "The Box"
  // Bites nobody and comes by itself, see LOOTER. Its coins are in the sack.
  { hp: 70, speed: 165, vary: 0, haste: 0, damage: 0, radius: 14, coins: 0, push: 0.5, from: 99, weight: 0 }, // loot runner
  // The Brood Mother and what comes from her, see BROOD. Only she has coins, so that nobody gets rich by waiting.
  // Less health than The Box: she keeps away. An egg that she lays has a share of hers instead, see BROOD.
  { hp: 850, speed: 58, vary: 0.05, haste: 0.3, damage: 11, radius: 46, coins: 45, push: 0.04, from: 99, weight: 0 }, // brood mother
  { hp: 60, speed: 0, vary: 0, haste: 0, damage: 0, radius: 17, coins: 0, push: 0, from: 99, weight: 0 }, // egg
  { hp: 7, speed: 230, vary: 0.08, haste: 0, damage: 3.2, radius: 9, coins: 0, push: 1.2, from: 99, weight: 0 }, // hatchling
  // It bites nobody, damage is what the shovel does: everything it does is announced, see GRAVE
  { hp: 800, speed: 72, vary: 0.05, haste: 0.3, damage: 20, radius: 40, coins: 45, push: 0.04, from: 99, weight: 0 }, // gravedigger
];

/**
 * The Brood Mother keeps away and lays eggs all over the map, once. They stay and hatch again and again: destroy them first, which takes
 * a while, or go straight to her and live with what comes out. Without eggs she comes after everybody herself. Rules in bosses/brood.ts.
 */
export const BROOD = {
  /** She stays between these distances from the closest player, and this share closer when the wave has become furious */
  near: 300, far: 450, furious: 0.85,
  /** So far she stays away from the border, where nobody could get around her */
  edge: 300,
  /** Seconds until her first egg and within which she lays all of them, how many, and so many more for every further player */
  first: 2.5, laying: 8, eggs: 5, eggsPerPlayer: 2,
  /** With so many hatchlings alive the eggs wait, and for every further player */
  young: 15, youngPerPlayer: 6,
  /** Seconds from one brood to the next, and how many come out. health: share of what their mother has. away, within: how far from the closest player it is laid. apart: from the next egg. */
  egg: { seconds: 6, brood: 4, health: 0.2, away: 200, within: 780, apart: 230 },
  /** Whoever is within `near` makes her scream: after `windup` seconds it throws back everybody within `radius`. rest: seconds until the next one */
  scream: { near: 150, windup: 0.9, radius: 215, push: 900, damage: 5, rest: 5 },
  /** Computer players take the time for an egg while all eggs together have less health than she has left times this: 0 = straight to her, 999 = eggs first */
  worth: 1,
  /** Furious, without any eggs: seconds until she has got there, px per second, seconds between two blows, and how often it is a scream when somebody is close */
  mad: { seconds: 1.3, speed: 165, wait: 1.3, screams: 0.4 },
  /** She jumps at somebody who is within `reach`: announced for `windup` seconds, in the air for `seconds`, damage as a share of hers, units the share of their health that allies lose, rest: seconds that she lies there */
  pounce: { reach: 400, windup: 0.9, seconds: 0.35, radius: 105, damage: 1.2, push: 650, units: 0.35, rest: 1.2 },
  /** Times the damage of her and her brood in the first wave that is hers alone, and so much more for every further player. With other bosses: TOGETHER */
  fierce: { base: 2.1, perPlayer: 0.9 },
};

/**
 * The Gravedigger comes from below: watch the ground, and hit it while it is stuck. Whoever keeps away gets earth thrown at them. Rules in bosses/digger.ts. damage is a share of what
 * stands in ZOMBIES, units the share of their health that allies and what was built lose, windup how long it is announced.
 */
export const GRAVE = {
  /** Seconds until it digs in for the first time, that this takes, and that it walks around after it was stuck: somewhere between these */
  first: 2.5, dig: 0.7, walk: { least: 3.8, most: 6.2 },
  /** Nobody is expected to be quicker than this, px per second */
  runs: 260,
  /** Whoever walks in a bend is expected to keep doing so: at most so many rad per second, blend: how quickly it notices, sudden: more than this is a new direction */
  bend: { most: 2.2, blend: 0.05, sudden: 12 },
  /** The mound: px per second, how fast it turns in rad/s, how close to somebody the ground cracks, seconds until it does anyway, ticks between two rumbles. lead: so many seconds ahead of somebody it goes */
  under: { speed: 255, turn: 3.2, near: 34, most: 7, rumble: 9, lead: 0.8 },
  /** Where it breaks out */
  up: { windup: 0.95, radius: 118, damage: 1.35, push: 820, units: 0.5 },
  /** Up to so many `times` in a row, with this chance each, and with the other one below half of its health. seconds: that it can be seen in between, most: until the ground cracks again, longer: so much longer it is stuck after each of them */
  again: { times: 3, chance: 0.4, hurt: 0.7, seconds: 0.5, most: 1.3, longer: 0.5 },
  /** In its own hole. taken: times the damage */
  stuck: { seconds: 3, taken: 1.5 },
  /** The shovel: whoever is within `near` gets it, in an arc of so many rad. rest: seconds between two */
  blow: { near: 118, windup: 0.7, reach: 138, arc: 2.1, rest: 0.9, damage: 1, push: 520, units: 0.35 },
  /** A shovelful for somebody who is between `from` and `to` px away: seconds in the air, windup: that it stands still for it, rest: until the next one */
  toss: { from: 190, to: 700, seconds: 1.05, windup: 0.6, radius: 72, damage: 0.8, push: 300, units: 0.2, rest: 1.1 },
  /** Every so many blows it wakes up to `most` of the dead within reach, with a share of their health, nobody closer than `room` to a player. after: seconds until it digs in then */
  raise: { every: 3, most: 5, reach: 460, health: 0.6, room: 70, after: 1.2 },
};

/**
 * How many zombies a wave has: base + perWave * w + square * w².
 * For every further player there are perPlayer times as many on top, and the boss has bossPerPlayer times its health on top.
 */
export const WAVE = { base: 13, perWave: 2.7, square: 0.28, perPlayer: 1.5, bossPerPlayer: 1.2 };
/** What all of them together are worth, in coins of a walker. Apart from their number, so that bigger waves make nobody richer. */
export const PURSE = { base: 17, perWave: 1.5, square: 0.06 };
/** Seconds within which they appear: base + perWave * w, at most so many */
export const PACE = { base: 13, perWave: 1.2, most: 38 };
/** A run is won with this wave, whoever wants to goes on without an end */
export const GOAL = 20;
export const BOSS_EVERY = 5;
export const isBossWave = (w: number) => w % BOSS_EVERY === 0;
/** Which bosses come up to the goal, one after the other. After that they take turns. */
const BOSSES: Readonly<Record<number, readonly number[]>> = { 5: [Z_BOSS], 10: [Z_BROOD], 15: [Z_DIGGER], 20: [Z_BROOD, Z_DIGGER, Z_BOSS] };
const TURNS = [Z_BOSS, Z_BROOD, Z_DIGGER] as const;
export const bossesOf = (w: number): readonly number[] => (w > 0 && isBossWave(w) ? BOSSES[w] ?? [TURNS[(w / BOSS_EVERY) % TURNS.length]!] : []);
/** Seconds until the first one comes, and from one to the next */
export const BOSS_ENTRY = { first: 4, next: 15 };
/**
 * In the supermarket, when something explodes beside a shelf. blast: the smallest radius that does it, near: so close, in px. reach: how far it
 * comes down, and what that does to zombies there: damage in wave 1, seconds on the ground, and how far they are pushed
 */
export const SHELF = { blast: 80, near: 60, reach: 78, damage: 45, stun: 1.4, knock: 160 };
/** In the forest: so much slower is everybody who walks in the creek, people, zombies and companions */
export const WADE = 0.35;
/**
 * In the underground. first, every: seconds into the wave until the first train is announced, and from one to the next. warn: so long it is
 * announced. speed: px per second, cars: how many, car: how long one is. damage: in wave 1, boss and player: share of their health. push, throws: how far
 */
export const TRAIN = { first: 12, every: 22, warn: 3, speed: 1500, cars: 3, car: 480, damage: 400, boss: 0.1, player: 0.4, push: 700, throws: 420 };
/** In the graveyard: share of a wave that climbs out of the open graves */
export const CLIMB = 0.35;
/** No single blow of a boss, no charge of a brute, no bite of what hatches and no explosion takes more than this share of somebody's full health, whatever the wave */
export const MOST_BLOW = { boss: 0.35, brute: 0.4, hatchling: 0.2, blast: 0.4 };
export const mostBlow = (type: number): number => (isBoss(type) ? MOST_BLOW.boss : ({ [Z_BRUTE]: MOST_BLOW.brute, [Z_HATCHLING]: MOST_BLOW.hatchling }[type] ?? 9));
/** A wave with several of them: the health of all together compared with the boss before, their coins together compared with those of one, and times the damage of each and of what hatches: that one for 1, 2, 3 and 4 players, and for more like for 4, measured so that the goal is about as hard for every team */
export const TOGETHER = { health: 1.35, coins: 1.5, damage: 5, hatchling: [7, 5, 3.2, 3.8] };
/** The first wave in which this kind comes, whoever brings it along */
export const firstWave = (type: number): number => {
  const boss = type === Z_EGG || type === Z_HATCHLING ? Z_BROOD : type;
  return isBoss(boss) ? Number(Object.keys(BOSSES).find((w) => BOSSES[Number(w)]!.includes(boss))) : ZOMBIES[type]!.from;
};
/**
 * A new kind is met gently: in its first wave only a few come, one at a time, and the whole wave is smaller.
 * After that it needs some waves to become as common as its weight says.
 */
export const DEBUT = {
  /** Size of the wave compared to a usual one, with a new kind and with the first bosses */
  size: 0.65, bossSize: [0.6, 0.65, 0.75, 0.6],
  /** Share of the new kind in its first wave, and at least so many */
  share: 0.14, least: 3,
  /** Share of its weight in the waves after that, then all of it */
  ramp: [0.4, 0.7],
  /** Share of the health that the first bosses have, all later ones have all of it. The Gravedigger has more: it is often stuck. */
  boss: [0.22, 0.4, 1.5],
};
/** The kind that is new in this wave, 0 = none: walkers are there from the start */
export const newKind = (w: number): number => Math.max(0, ZOMBIES.findIndex((z) => z.from === w && z.from > 1));
/** Entry for the boss of this wave in a list for the first bosses, 1 for later ones and without a boss */
const bossShare = (list: readonly number[], w: number): number => (isBossWave(w) ? (list[w / BOSS_EVERY - 1] ?? 1) : 1);
const stamina = (w: number): number => bossesOf(w).reduce((n, type) => n + ZOMBIES[type]!.hp * toughness(type, w), 0);
/** Share of its health that a boss of this wave has */
export const bossHealth = (w: number): number => (bossesOf(w).length > 1 ? (TOGETHER.health * bossHealth(w - BOSS_EVERY) * stamina(w - BOSS_EVERY)) / stamina(w) : bossShare(DEBUT.boss, w));
/** Times the usual damage that a boss of this wave and whoever comes with it does */
export const bossDamage = (w: number, type: number, players = 1): number => {
  if (bossesOf(w).length < 2) return w === firstWave(type) && (type === Z_BROOD || type === Z_HATCHLING) ? BROOD.fierce.base + BROOD.fierce.perPlayer * (players - 1) : 1;
  return isBoss(type) ? TOGETHER.damage : type === Z_HATCHLING ? TOGETHER.hatchling[Math.min(players, TOGETHER.hatchling.length) - 1]! : 1;
};
/** Share of its coins that a boss of this wave has */
export const bossCoins = (w: number): number => { const n = bossesOf(w).length; return n > 1 ? TOGETHER.coins / n : 1; };
/** The same for one that comes out of turn */
export const guestHealth = (w: number): number => (GUEST.first[Math.ceil(w / BOSS_EVERY) - 1] ?? 1) * GUEST.health;

const curve = ({ base, perWave, square }: { base: number; perWave: number; square: number }, w: number) => base + perWave * w + square * w * w;
const usualCount = (w: number) => curve(WAVE, w);
const debutSize = (w: number): number => (newKind(w) ? DEBUT.size : bossShare(DEBUT.bossSize, w));
/** So many times the zombies of a single player */
const teamSize = (players: number): number => 1 + WAVE.perPlayer * Math.max(0, players - 1);
export const waveCount = (w: number, players: number) =>
  Math.round(usualCount(w) * debutSize(w) * teamSize(players));
/**
 * What a coin is worth in this wave. Every coin counts for everybody in the team and a team meets more zombies, so without this
 * everybody in it would be much richer than somebody alone. A wave that is small because of a new kind pays like a usual one.
 */
export const coinShare = (players: number, w: number): number => curve(PURSE, w) / usualCount(w) / (newKind(w) ? DEBUT.size : 1) / teamSize(players);
/**
 * Coins, see coins.ts. reach: how far they fly to somebody. fly: how fast, in units a second, and how much quicker with every second until `most`.
 * home: the same for those that come by themselves at the end of a wave. arrives: this close somebody has them. rest: share of what still lies there at the end of a wave that comes by itself. fade: seconds until the others are out
 */
export const COINS = {
  reach: 74, rest: 0.5, fade: 0.7, arrives: 20,
  fly: { start: 380, gain: 900, most: 1100 }, home: { start: 980, gain: 2400, most: 2600 },
  /** Share of the full health that all coins of a usual wave give back together. Nobody gets all of them. */
  heal: 0.4,
};
/** What a usual wave drops: every kind as often as it comes, and the bosses */
export const usualLoot = (w: number, players: number): number => {
  const weights = ZOMBIES.map((_, kind) => spawnWeight(kind, w)), all = weights.reduce((n, x) => n + x, 0), mean = weights.reduce((n, x, kind) => n + x * ZOMBIES[kind]!.coins, 0) / all;
  const kind = newKind(w), each = kind ? mean + (ZOMBIES[kind]!.coins - mean) * DEBUT.share : mean;
  return (waveCount(w, players) * each + bossesOf(w).reduce((n, type) => n + ZOMBIES[type]!.coins, 0) * bossCoins(w)) * coinShare(players, w);
};
/** Share of the full health that coins of this value give back. The team shares the value of one wave, so for each of them a coin does more. */
export const coinHeal = (value: number, w: number, players: number): number => (COINS.heal * players * value) / usualLoot(w, players);
/** How often a kind comes in a wave compared to the others. The new one is not drawn, see newcomer. */
export const spawnWeight = (kind: number, w: number): number => {
  const { from, weight } = ZOMBIES[kind]!;
  if (from === 1) return weight;
  return w <= from ? 0 : weight * (DEBUT.ramp[w - from - 1] ?? 1);
};
/** The new kind when it is its turn as zombie n of the wave, spread evenly over all of them, otherwise 0 */
export const newcomer = (w: number, n: number, total: number): number => {
  const share = Math.max(DEBUT.share, DEBUT.least / total), turn = (at: number) => Math.floor(at * share + 0.5);
  return turn(n) > turn(n - 1) ? newKind(w) : 0;
};
/** The ring of acid at the end of every charge of The Box */
export const BOSS_RING = { shots: 14, speed: 210, damage: 5 };
export const waveSpawnSeconds = (w: number) => Math.min(PACE.most, PACE.base + PACE.perWave * w);
/** Walking sideways or backwards is this much slower, otherwise shooting on the run would be too strong. In between it depends on the angle to the aim. */
export const STRAFE_SLOW = 0.3;
/** The kick of a gun fades within these seconds. Firing faster makes every kick weaker, so that together they push the same. */
export const RECOIL = {
  seconds: 0.12,
  /** A recoil from here on also pushes somebody who stands still */
  heavy: 35,
  /** A kick never makes anybody faster than this share of their usual walking speed: running away while firing must not pay */
  most: 0.85,
};
/** Automatic aiming of scripted test players and the help for those who play by touch, see AutoAim. It is sluggish on purpose. */
export const AUTO_AIM = {
  range: 560,
  /** Crates this close count like zombies, all others only when there is no zombie */
  crate: 130,
  /** Seconds until it reacts to a new target */
  delay: 0.2,
  /** Turning speed in rad/s */
  turn: 3.6,
};

/**
 * What a hit does between players of different sides, in the arena and against the opponents of the lab, beyond the damage:
 * shares of what a zombie would get. Players do not get to be held for long.
 */
export const DUEL = {
  /** Longest stun in seconds, the share of the usual one, and for how long nobody can be stunned again afterwards */
  stunMost: 0.8,
  stun: 0.6,
  steady: 2,
  slow: 0.7,
  /** A challenge cannot tell anybody where to go, so it holds on to them instead */
  challenge: 0.2,
  knock: 0.8,
  /** Shots that turn towards their target follow a player only this well, so that stepping aside helps */
  seek: 0.3,
  /** Seconds between two bites of fire, spikes and caltrops */
  bite: 0.5,
  /** Seconds that nobody can be hit again after a ram has thrown them over */
  thrown: 0.25,
  /** A blade from behind, against players instead of BACKSTAB.factor */
  stab: 1.5,
  /** Fetch! holds a player for so many seconds at most, and stuns with the leap */
  hold: 1.4,
  pounce: 0.5,
  /** Share of a hit that thorns give back per 100 of the stat, to whoever stands this close */
  thorns: 0.15,
  thornsReach: 120,
};

/** The arena: everybody against everybody over a number of rounds, see arena.ts */
export const ARENA = {
  /** Rounds to choose from */
  rounds: [3, 5, 7, 10],
  usual: 7,
  /** Seconds before a round begins, without damage after that, and from the decision to the shop */
  countdown: 3,
  shelter: 1.5,
  ending: 2.6,
  /** Share of the usual damage, so that a fight is more than one burst. Shrinks a bit every round, because weapons grow faster than health. */
  damage: 0.56,
  tougher: 0.05,
  /** What was measured in matches of bots, each against each: some characters are made for a crowd, others are better at duels */
  power: { hunter: 0.72, knight: 0.99, gunner: 0.6, tank: 0.7, medic: 0.67, survivor: 1, engineer: 1.1, ninja: 1.78, vampire: 1.56, necromancer: 1.36, builder: 1.17, pyro: 1.42, acrobat: 1.08, livewire: 0.87 } as Partial<Record<CharacterId, number>>,
  /** On top of that with four players, half of it with three: most of the time somebody else gets shot at, and there is always a third one around */
  crowd: { hunter: 1.12, knight: 1.52, gunner: 0.95, tank: 0.84, medic: 1.01, survivor: 0.89, ninja: 0.77, necromancer: 0.92, builder: 1.17, pyro: 1.45, acrobat: 0.93 } as Partial<Record<CharacterId, number>>,
  /** Further share for what was made for crowds or never misses */
  share: { sic: 0.22, turret: 0.8, storm: 0.6 } as Partial<Record<string, number>>,
  /** Bullet storm: power of a bullet as a share of abilityPower, which makes up for how fast it fires, and share of hits that gets through. STORM is for crowds. */
  storm: { power: 0.75, damage: 0.5 },
  /** Metal gets hot: every point of armour adds this share to the damage of fire instead of taking some away, up to most in all */
  heat: { armor: 0.3, most: 2 },
  /** What burns besides the weapons of the category fire */
  hot: ['inferno', 'firedash', 'molotov', 'swing', 'pylon'] as readonly string[],
  /** The ring closes: seconds until it starts, and until nothing is left of it. Whoever is outside loses so much health per second, more with every second it is closing. */
  ring: { calm: 20, closing: 40, damage: 5, growth: 0.35 },
  /** Gold: for everybody after a round, for every kill, for winning the round, and for every won round somebody is behind the leader. Winning a round with a kill never brings less than being behind. */
  gold: { round: 29, kill: 12, win: 5, behind: 8, behindMost: 2 },
  /** All of it grows by this share of the first round with every further one */
  goldGrowth: 0.2,
  /** Whoever falls to the ring or a barrel counts for the player who hit them last, if that was no longer ago */
  credit: 5,
  /** Adrenaline: seconds it lasts on every level. The rest of a fight between two is not much longer. */
  rush: 3,
  /** Stun of the defibrillator before DUEL.stun, on every level: a better one hurts more instead */
  shock: 0.45,
  /** What is left after a killing blow that adrenaline has blocked, and the seconds without damage then: another moment, not another fight */
  lifeline: { health: 0.08, invuln: 0.35 },
  /** A player counts like so many zombies for what a kill gives: recharging, refilling, healing */
  prey: 8,
  /** Share of the thirst of a vampire, who has nobody to bite most of the time */
  thirst: 0.25,
  /** Nobody has died here before, so Raise Dead finds old graves: [type of zombie, how many] by level */
  graves: [[[0, 2]], [[0, 2], [1, 1]], [[0, 3], [1, 1]], [[0, 3], [1, 1], [2, 1]], [[0, 3], [2, 2], [4, 1]]] as readonly (readonly (readonly [number, number])[])[],
  /** Items that do nothing here */
  without: ['magnet', 'bell', 'socks', 'fuse', 'megaphone', 'slip', 'timer', 'oath', 'tooth', 'mushroom', 'metronome', 'hourglass', 'invite', 'crown', 'pandora', 'soup', 'gym'] as readonly string[],
  /** Computer players aim this much worse than at zombies: one of them alone should not decide a round for somebody who plays now and then */
  aim: { easy: 1.7, normal: 1.4, hard: 1 },
  /** How far computer players see and hear */
  sight: 750,
  hearing: 650,
};
/** Times the damage of fire that somebody with this much armour takes in the arena */
export const heated = (armor: number): number => Math.min(ARENA.heat.most, 1 + ARENA.heat.armor * Math.max(0, armor));
/** Share of the damage of a character that gets through to others in the arena. ARENA.share is on top of that. */
export const arenaShare = (char: CharacterId, players: number, round: number): number =>
  (ARENA.damage * (ARENA.power[char] ?? 1) * (ARENA.crowd[char] ?? 1) ** ((players - 2) / 2)) / (1 + ARENA.tougher * (round - 1));
/** Gold of a round grows, because the prices do */
export const arenaGold = (base: number, round: number) => Math.round(base * (1 + ARENA.goldGrowth * (round - 1)));

/** Share of the damage that players deal to each other when friendly fire is on */
export const FRIENDLY_FIRE = 0.35;
/** Push of a hit by a player, far less than the 230 of a zombie */
export const FRIENDLY_KNOCK = 40;

export interface BotLimits {
  /** Seconds between two decisions */
  think: number;
  /** Seconds until a decision is carried out */
  reaction: number;
  /** Turning speed in rad/s */
  turn: number;
  /** Largest aiming error in rad */
  error: number;
  /** Distance it tries to keep from zombies */
  keep: number;
  /** 0 = does not see acid and charges coming, 1 = dodges them */
  dodge: number;
  /** How well it aims ahead of moving targets, 0..1 */
  lead: number;
  /** Randomness in the choice of where to walk */
  clumsy: number;
  /** Chance to use an ability when the moment is right */
  abilities: number;
}
/** Limits of the computer players. They are meant to play like people, so even the best one reacts late. */
export const BOT_SKILLS = {
  easy: { think: 0.35, reaction: 0.38, turn: 3.8, error: 0.2, keep: 100, dodge: 0, lead: 0, clumsy: 0.7, abilities: 0.3 },
  normal: { think: 0.22, reaction: 0.25, turn: 5.5, error: 0.11, keep: 120, dodge: 0.4, lead: 0.5, clumsy: 0.5, abilities: 0.7 },
  hard: { think: 0.11, reaction: 0.18, turn: 8.5, error: 0.04, keep: 170, dodge: 0.6, lead: 0.9, clumsy: 0, abilities: 1 },
} as const satisfies Record<string, BotLimits>;
/** What the levels II to V of an ability are worth to a good computer player, see ITEM_WORTH in bot.ts */
export const BOT_LEVELS = [30, 30, 60, 110];
/** So many times as good a new weapon has to be for a computer player, because level and experience of the old one are lost. With 0 the dearer one always wins, as it was before levels by use. */
export const BOT_SWAP = { worth: 1.1 };

/**
 * What the players buy adds up and multiplies: without this, a run that got past the first ten waves could not be lost any more.
 * After wave `from`, health and damage of the zombies and the prices grow by this much more, times the square of the waves since.
 */
export const LATE = { from: 10, hp: 0.4, damage: 0.033, price: 0.008 };
/** What every wave adds, from the first one on. Three or four new things after every wave and the presents of the bosses are the reason for hp. damage makes up for armor and for the health that coins give back, duel is the same for every round in the arena, where there are none. */
export const GROWTH = { hp: 0.18, damage: 0.05, duel: 0.01, price: 0.065 };
/** How much of the growing health of the zombies others keep up with, as an exponent: 0 = always the same, 1 = all of it. gear: see gearScale, boss: see toughness */
export const KEEPS = { gear: 0.5, boss: 0.8 };
/** Coins for surviving a wave: base + perWave * w */
export const BONUS = { base: 24, perWave: 3 };
/** How hard a run is. Chosen for the whole group before it, and the same until it is over. In the arena there is none. */
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export interface Rules {
  /** Times the zombies of a wave, how quickly they appear, what they endure and how hard they bite */
  count: number; pace: number; health: number; damage: number;
  /** The same on top for the first wave, less and less until it is over with wave `until` */
  early: { until: number; count: number; pace: number; damage: number };
  /** Percent of the usual zombies that are elite whatever anybody carries: from this wave on, so many more with every wave, at most */
  elites: { from: number; base: number; perWave: number; most: number };
  /** Times what a wave is worth in coins, and share of what still lies there at its end that comes by itself, see COINS */
  coins: number; rest: number;
  /** Online: seconds until the shop closes by itself */
  shop: number;
  /** Every boss can do one more thing, see TRICKS */
  trick: boolean;
}
const NOTHING_EARLY = { until: 1, count: 1, pace: 1, damage: 1 }, NO_ELITES = { from: Infinity, base: 0, perWave: 0, most: 0 };
/** What nobody has chosen anything for: the arena and the laboratory */
export const PLAIN: Rules = { count: 1, pace: 1, health: 1, damage: 1, early: NOTHING_EARLY, elites: NO_ELITES, coins: 1, rest: COINS.rest, shop: 60, trick: false };
/** easy: time to understand the shop. medium: the numbers above, with a beginning that is a little harder. hard: more at once, elites by themselves, bosses with a trick, fewer coins. */
export const RULES: Readonly<Record<Difficulty, Rules>> = {
  easy: { ...PLAIN, count: 0.85, pace: 0.85, health: 0.8, damage: 0.7, coins: 1.15, rest: 0.75, shop: 120 },
  medium: { ...PLAIN, early: { until: 8, count: 1.2, pace: 1.25, damage: 1.25 } },
  hard: { ...PLAIN, count: 1.2, pace: 1.15, health: 1.1, damage: 1.1, early: { until: 8, count: 1.2, pace: 1.25, damage: 1.25 }, elites: { from: 4, base: 6, perWave: 1, most: 20 }, coins: 0.9, rest: 0.25, trick: true },
};
/** What is left of the harder beginning in this wave: 1 in the first one, 0 from `until` on */
const beginning = ({ until }: Rules['early'], w: number): number => Math.max(0, Math.min(1, (until - w) / Math.max(1, until - 1)));
export const early = (r: Rules, what: 'count' | 'pace' | 'damage', w: number): number => r[what] * (1 + (r.early[what] - 1) * beginning(r.early, w));
export const elitesOf = ({ elites: { from, base, perWave, most } }: Rules, w: number): number => (w < from ? 0 : Math.min(most, base + perWave * (w - from)));
/**
 * What the bosses can do on top when it is hard. All of it is announced like the rest of what they do.
 * box: charges a second time at once, after so many seconds. brood: jumps a second time when she has lain there for so long.
 * grave: where it breaks out it throws earth all around, so many loads, so far, damage as a share of its own.
 */
export const TRICKS = { box: { windup: 0.5 }, brood: { rest: 0.35 }, grave: { loads: 5, away: 215, damage: 0.6 } };

const late = (w: number) => Math.max(0, w - LATE.from) ** 2;
export const zombieHpScale = (w: number) => 1 + GROWTH.hp * (w - 1) + LATE.hp * late(w);
/** Share of lifesteal that a wave leaves: the damage of the players grows with the health of the zombies, so without this it would soon heal more than any wave can bite away */
export const leechShare = (w: number) => 1 / zombieHpScale(w);
/**
 * What allies, fire, shields and abilities do in a wave compared with the first one. They keep up with the zombies by themselves, but only
 * halfway: what the player buys makes them stronger on top, and whoever has nothing but guns has to buy all of it.
 * What nobody can make stronger, like barrels, thorns and weapons out of crates, keeps up completely.
 */
export const gearScale = (w: number) => zombieHpScale(w) ** KEEPS.gear;
/** The same for the zombies themselves by kind. The boss is one alone and has more health with every player already: with all of it nobody would get it down before the others are furious. */
export const toughness = (type: number, w: number) => zombieHpScale(w) ** (isBoss(type) ? KEEPS.boss : 1);
/** What weapons out of crates do in a wave compared with the first one: as much more as the zombies endure. Nothing else makes them better or worse. */
export const cratePower = zombieHpScale;
/** In these waves the last levels of the abilities are still missing, see LEVELS: until everybody has had time for them, all zombies do this share less damage */
export const LULL = { from: 8, to: 20, damage: 0.14 };
const lull = (w: number) => (w >= LULL.from && w <= LULL.to ? 1 - LULL.damage : 1);
export const zombieDamageScale = (w: number, arena = false) => (arena ? 1 + GROWTH.duel * (w - 1) + LATE.damage * late(w) : lull(w) * (1 + GROWTH.damage * (w - 1) + LATE.damage * late(w)));
/** What every boss leaves besides its coins, and the time to pick it all up, see spoils.ts */
export const SPOILS = {
  /** Seconds after a wave with a boss until the rest of the coins is divided. Over earlier when nothing lies there any more. */
  seconds: 10,
  /** How close somebody has to come to the present, apart from their own size */
  reach: 20,
  /** Chance of the rarest kind instead of the one below: in wave 5, for every wave after it, and at most. Luck multiplies it like in the shop. */
  rarest: { base: 0.15, perWave: 0.02, most: 0.6 },
} as const;
/** The chance that a present for somebody with so much luck is of the rarest kind */
export const rarestChance = (w: number, luckPercent: number): number =>
  Math.min(SPOILS.rarest.most, (SPOILS.rarest.base + SPOILS.rarest.perWave * Math.max(0, w - BOSS_EVERY)) * Math.max(LEAST.luck, 1 + luckPercent / 100));
/** Weapon crates and medical crates, see crates.ts */
export const CRATES = {
  /** A few shots of any weapon, also in late waves */
  health: 24,
  /** Somebody this close to its middle touches it */
  body: 28,
  /** At least this far from everybody when they come, as long as there is such a place */
  away: 450,
  /** Seconds after the start of a wave until the first weapon crate comes. From this wave on there is a second one, at that share of the time in which zombies appear. */
  first: 2,
  second: { from: 3, at: 0.55 },
  /** Share of that time as well, somewhere in between. Chance that it comes, and how much of the health of the worst off comes on top if it is all missing. */
  medical: { at: [0.3, 0.8], chance: 0.35, perHurt: 0.5 },
  /** What is in there: percent for every class. share of the luck that counts, and how many percent it can move at most */
  odds: { great: 35, fine: 40, rubbish: 25 },
  luck: { share: 0.3, most: 15 },
  /** How close somebody has to come to pick something up, apart from their own size */
  reach: 16,
  /** Seconds until the weapon is known, and after the last shot until the own weapons are back */
  reel: 0.6,
  pause: 0.13,
  prizeLife: 90,
  /** Hearts: how many, how far around, for how long, and the share of the full health that one gives back */
  hearts: 3,
  scatter: 26,
  heartLife: 10,
  heal: 0.12,
} as const;
/** The supply drop, see supply.ts. It comes instead of the second weapon crate, from this wave on with this chance. */
export const SUPPLY = {
  from: 4, chance: 1 / 3,
  /** At least this far from everybody, as long as there is such a place */
  away: 750,
  /** Seconds from the smoke until the crate is there, until it is gone again, and how many of those it blinks */
  fall: 5, life: 20, blink: 5,
  /** A bit sturdier than the others */
  health: 40,
  /** Damage to zombies this close, more in later waves. A boss loses this share of its health instead. */
  radius: 80, damage: 120, boss: 0.08,
  /** Zombies up to here are pushed away, how hard, and how hard it pushes players who stand below */
  push: 150, knock: 480, shove: 320,
} as const;
/** The generator and its tower, see generator.ts. It stands there instead of so many barrels, from this wave on. */
export const GENERATOR = {
  /** Of the waves without a supply drop every second one, so about every third of all */
  from: 6, chance: 0.5, barrels: 2,
  /** Tiles from the border, how far from everybody at the start of the wave, and room around it without barrels and buildings */
  edge: 6, away: 400, room: 120,
  /** How far the tower stands beside it */
  apart: 50,
  /** Stand this close for so many seconds, then it runs that long. An interruption is only told after so many seconds. */
  reach: 85, start: 3, seconds: 15, heard: 0.5,
  /** What there is to do is said to the first one who comes this close */
  hint: 170,
  /** The guns: as strong as two good turrets, and stronger in later waves like weapons out of crates */
  damage: 6.5, every: 0.12, range: 420, speed: 950, spread: 0.05, knock: 45, pierce: 1, muzzle: 26, wait: 0.5,
} as const;
/** What a weapon crate can hold. Every weapon of a class is as likely as the others. */
export const PRIZES = {
  great: ['vulcan', 'bazooka', 'railgun', 'firehose'],
  fine: ['tesla', 'buzzsaw', 'blunderbuss'],
  rubbish: ['waterpistol', 'chicken'],
} as const satisfies Record<string, readonly WeaponId[]>;
export type PrizeClass = keyof typeof PRIZES;
export const PRIZE_CLASSES = Object.keys(PRIZES) as PrizeClass[];
export const isPrize = (id: WeaponId): boolean => weapon(id).cat === 'crate';
/** How lucky somebody is to get this one */
export const classOf = (id: WeaponId): PrizeClass => PRIZE_CLASSES.find((c) => (PRIZES[c] as readonly WeaponId[]).includes(id)) ?? 'fine';
/** Lightning of the tesla gun: how many it jumps on to, how far, and what is left of the damage each time */
export const TESLA = { most: 5, jump: 160, fade: 0.85, stun: 0.15 };
/** Seconds that the water of the water pistol slows a zombie down */
export const SOAKED = 1.6;
/** Whoever only runs away does not get to stay: when a wave takes too long, the zombies become faster than any player. */
export const FURY = {
  /** Seconds after the last zombie should have appeared until they start to speed up, how much longer per wave and with a boss */
  after: 45,
  perWave: 1,
  boss: 45,
  /** Seconds from then until they are at full speed */
  rise: 45,
  speed: 270,
  /** So many times as fast they recover from being stunned: with enough cooldown, a ram and a shockwave would otherwise hold them until the end of time */
  recover: 8,
  /** Whoever cannot be killed must not go on forever: so many minutes later every further one adds this share of their usual damage */
  wrath: { after: 3, perMinute: 1 },
};
/** Seconds after the start of a wave when that begins */
export const furyStart = (w: number) => waveSpawnSeconds(w) + FURY.after + FURY.perWave * w + (isBossWave(w) ? FURY.boss + BOSS_ENTRY.next * (bossesOf(w).length - 1) : 0);
/** 0 = calm, 1 = full speed */
export const waveFury = (w: number, seconds: number) => Math.min(1, Math.max(0, seconds - furyStart(w)) / FURY.rise);
/** Times the usual damage of the zombies in a wave that does not end */
export const waveWrath = (w: number, seconds: number) => 1 + FURY.wrath.perMinute * Math.max(0, (seconds - furyStart(w) - FURY.rise) / 60 - FURY.wrath.after);
export const waveBonus = (w: number) => BONUS.base + BONUS.perWave * w;
/** What all zombies of a wave are worth to one player */
export const pursePay = (w: number) => curve(PURSE, w);
/** Everything a usual wave pays, the coins of its zombies and the bonus */
const wavePay = (w: number) => curve(PURSE, w) + waveBonus(w);
/** Share of that for the waves somebody has missed */
const LATECOMER = 0.85;

/** Barrels at the start of a wave: base, one more every so many waves, at most so many more. Shares of them that are cold and electric. tries: looking for places for all of them. */
export const BARRELS = { base: 4, more: 4, every: 3, ice: 0.25, volt: 0.25, tries: 1000 };
/** The cold one: how far, how long zombies cannot move (the big ones less, see daze) and are slower afterwards. player: as a stun of the arena, with its limit */
export const ICE = { radius: 150, seconds: 2, after: 1.5, player: 1.2 };
/** The electric one: how far the first bolt goes and the others, how many it hits, and what is left of the damage every time. player: damage to those, who stand in its way */
export const VOLT = { range: 190, jump: 170, most: 9, fade: 0.93, damage: 50, stun: 0.5, player: 12 };

/**
 * The loot runner. at: when it comes, as shares of the time in which zombies appear. away: at least this far from everybody.
 * purse: what is in the sack, as a share of everything the wave pays, and byHits: how much of that falls out before its death.
 * fear: it does not care about anybody further away than that, so that it crosses their view instead of staying out of it.
 * It turns around for somebody within scare, and looks for that every so many ticks.
 */
export const LOOTER = {
  from: 3, chance: 0.4, at: [0.2, 0.6], away: 400, seconds: 15, perPlayer: 0.6,
  purse: 0.2, coins: 20, byHits: 0.5, fear: 420, scare: 200, look: 20, arrived: 90,
} as const;
/** Like every coin it counts for the whole team, so it does not depend on how many they are */
export const lootPurse = (w: number): number => LOOTER.purse * wavePay(w);
/** What somebody has who comes later: about what the others could have spent until then */
export const latecomerPurse = (waves: number): number => {
  let earned = 0;
  for (let w = 1; w <= waves; w++) earned += wavePay(w);
  return Math.floor(earned * LATECOMER);
};
export const priceScale = (w: number) => 1 + GROWTH.price * (w - 1) + LATE.price * late(w);
