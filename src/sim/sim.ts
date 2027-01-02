/**
 * Rotbox game logic. Knows neither browser nor graphics: the same seed and the same inputs always produce
 * the same run. That is why it also runs in tests and on the online server.
 */
import { Rng } from './rng';
import { themeAt, type FieldChoice, type ThemeChoice, type ThemeId } from './fields';
import { moveOn, startOf } from './fields/move';
import { topple } from './fields/shelves';
import { stepTrains } from './fields/trains';
import { COLS, GameMap, ROWS, TILE, WORLD_H, WORLD_W } from './map';
import {
  PLAIN, RULES, TRICKS, early, elitesOf, type Difficulty, type Rules, byTier, charred, ARRIVAL, SECOND_ARM, pursePay, SEARCH, DASH, RAGE, AKIMBO, STRAFE_SLOW, RECOIL, CHARACTERS, DEFAULT_CHARACTER, FEEDS, FRIENDLY_FIRE, FRIENDLY_KNOCK, ITEMS, NO_OMEN, ELITE, GUEST, ODD_OFFER, addMods, guestHealth, item, payout, REROLL, toughness, latecomerPurse, leechShare, rerollFactor, takenFactor, type Omen, ROLL, stormTaken, WEAPONS, ZOMBIES, Z_BLOATER, Z_BOSS, Z_BRUTE, Z_LOOTER, OFFERS, GENERATOR,
  BROOD, GRAVE, Z_BROOD, Z_DIGGER, Z_EGG, Z_RUNNER, Z_SPITTER, abilityCooldown, abilityPower, capacity, characterStats, bossCoins, bossDamage, bossesOf, isBossWave, MOST_BLOW, mostBlow, BOSS_ENTRY, CLIMB, isBoss, isCommon, newcomer, priceScale, spawnWeight, waveBonus, waveCount, waveSpawnSeconds,
  AMBUSH_SECONDS, ARENA, HEEL, BACKSTAB, DUEL, BLINK, BOSS_RING, SEEK, STEADY, WAVE, SWING, WRAITH, bossHealth, coinShare, biteOf, crowdOf, shareOf, fits, ghost, hopping, unit, type UnitKind, DODGE_MAX, FURY, KNIVES, RAM, REFUND, SECOND_WIND, THORNS, THROW, VANISH, WADE, FLAME_DRAG, flight, wayOut, stockOf, furyStart, waveFury, waveWrath, rollTumble, throwSpeed, weapon, weaponAt, weaponOf, type Held, levelPower, drawnAt, zombieDamageScale, zombieHpScale, GOAL,
  ADRENALINE, rushPace, rushRate, medkitShare, MEDKIT, MIN_COOLDOWN, armorFactor, attackRate, damageBoost, rarityWeights, plainPower,
  cratePower, isPrize, BARRELS, type AbilityId, type CharacterId, type ItemId, type Rarity, type Stats, type WeaponDef, type WeaponId, DAWNS, SPITTER,
} from './content';
import type { BotSkill } from './bot';
import { labDuel, labHit, labStep, opposes, type Lab } from './lab';
import { arenaStep, enterArena, felled, openArena, roundGold, startRound, type Arena } from './arena';
import { foes, hit, stunned, type Blow } from './duel';
import { SOURCE, SOURCES, addTally, countHit, from, newTally, type Source, type Tally } from './tally';
import { helps, kindles } from './benefit';
import { drawForm, nextForms, takeForm } from './forms';
import { climber, rungOf } from './rung';
import { PLACES, arrivalTier, canLevel, gearAt, levelPrice, practise, train, usualXp, type Arm, type Place, type Skill } from './learning';
import { divide, onTheWay, stepCoins, type Coin } from './coins';
import { gather, isOdd, judge, settle, tooMuch } from './omens';
import { FORMS, KITS, KIT_ABILITIES, KIT_LASTING, KIT_RECASTS, KIT_STEPS, KIT_USABLE } from './kits';
import { plan } from './kits/builder';
import { SLING, stepSling, swinging } from './kits/livewire';
import { spare } from './kits/medic';
import { fadeDose, hearten } from './levels/support';
import { bury, stepCorpses, type Corpse } from './corpses';
import { noteHit, stepDealt, type Dealt, type HitKind } from './dealt';
import { baits, barring, challenges, crowding, hurtUnit, pushOut, reaches, refitUnits, solids, stepUnits, stepZones, walls, lurer, zoneArmor, type Unit, type Zone } from './units';
import { drawBarrel, goesOff, type BarrelKind } from './barrels';
import { flee, looters, planLooter, spill, stepLooter } from './looter';
import { crackle, furious, hatching, orphan, rampage, tend, type BroodDeed } from './bosses/brood';
import { buried, exposed, rooted, stalk, stepClods, type Clod, type DiggerDeed, type Trail } from './bosses/digger';
import { endCrates, ownArms, planCrates, stepCrates, type Arrival, type Aside, type Crate, type CrateKind, type Find } from './crates';
import { barrelsBeside, interrupt, planGenerator, posts, stepGenerator, type GENERATOR_NEWS, type Generator } from './generator';
import type { Drop } from './supply';
import { beginClaim, endClaim, leaveTrophy, stepClaim, stepTrophies, type Trophy } from './spoils';
import { hastenTools, isTool, stepTools } from './tools';
import { burstShot, isFire, lobLife, shotDef, shotTrail, stepBurn, struck } from './burn';
import { stepFlight } from './flight';
import { mourn, replayOf, rulesOf, stepCarried } from './levels';
import { calms, lightFeet, paceAt } from './levels/bullettime';
import { spotted } from './levels/guns';
import { glides, sprint } from './levels/hunt';
import { COOKED, COOKED_FUSE, COOKED_SPEED, pinOf, toothless } from './levels/heavy';
import { inTheAir } from './levels/springplate';
import { rallied, sheltered } from './levels/shields';
import { LOPPED } from './levels/blades';
import { CHILL, stepDue, stepStatus } from './levels/toolbox';
import { STORMING, type Due, type Strike } from './levels/types';
import { hypot } from './hypot';

export const TICK = 1 / 60;
/** In `zlos`: somebody in the dark, who sees nobody, and somebody who sees the prey over something low. Otherwise 1 is a clear line to the prey, 0 none. */
const UNSEEN = 2, OVER = 3;
export const MAX_ZOMBIES = 2600;
export const MAX_BULLETS = 1600;
export const PLAYER_RADIUS = 14;
export const BTN_PRIMARY = 1, BTN_SECONDARY = 2, BTN_ABILITY1 = 4, BTN_ABILITY2 = 8, BTN_RELOAD = 16;
/** Every button of a PlayerInput */
export const BTN_ALL = 31;

export interface PlayerInput {
  /** Moving direction, length 0..1 */
  mx: number;
  my: number;
  /** Facing direction where it differs from the moving direction. Without it players face where they walk. */
  ax?: number;
  ay?: number;
  buttons: number;
}

/** waves: together against zombies. arena: everybody against everybody, see arena.ts */
export const MODES = ['waves', 'arena'] as const;
export type Mode = (typeof MODES)[number];

/** What is chosen when a run is started */
export interface GameSetup {
  /** Players hurt each other, see FRIENDLY_FIRE */
  friendlyFire: boolean;
  mode: Mode;
  /** How many the arena has */
  rounds: number;
  difficulty: Difficulty;
  /** Whether every wave has a field of its own. The arena keeps one for all rounds. */
  fields: FieldChoice;
  /** mixed: one after the other. The arena is always in the yard, its places to begin are looked for there. */
  theme: ThemeChoice;
}

/** locked: stays when the others are rerolled, and for the next shop */
interface Priced { rarity: Rarity; price: number; sold: boolean; locked?: true }
/** Only what somebody does not have yet: levels of the own gear are bought apart from the offers, see learning.ts. tier: the level the weapon comes at */
export type Offer = Priced & (
  | { kind: 'item'; id: ItemId }
  | ({ kind: 'weapon' } & Held));

/** Choices made before a run starts. Everything left out keeps its default. */
export interface GameSetup {
  /** By player id */
  characters: readonly CharacterId[];
}

export interface Player {
  id: number;
  char: CharacterId;
  x: number; y: number;
  px: number; py: number;
  kx: number; ky: number;
  moving: boolean;
  face: number;
  hp: number;
  alive: boolean;
  invuln: number;
  weapons: [Arm, Arm];
  /** What has been done in this wave with each weapon and each ability, in the order of PLACES, see learning.ts */
  used: [number, number, number, number];
  /** The own weapons while one out of a crate is in both hands, see crates.ts. Seconds until somebody knows what they have found, and what it will be: only the server knows. */
  aside: Aside | null;
  reel: number;
  prize: WeaponId | null;
  weaponCd: [number, number];
  /** Weapon used last, shown in the hands */
  active: 0 | 1;
  swap: number;
  /** Shots left per weapon slot, 0 for melee weapons */
  ammo: [number, number];
  /** Seconds left of the current reload step of the weapon in hand, 0 = not reloading. With two guns at once: of the first. */
  reload: number;
  /** The same for the second gun of somebody who fires both at once, see reloadOf */
  reload2: number;
  /** Seconds left of a bullet storm */
  storm: number;
  /** Seconds left of a bullet time, below 0 of the rest after it, see levels/bullettime.ts */
  slowmo: number;
  /** Shield: above 0 for so many seconds raised, otherwise counting up to the refill, see kits/knight.ts */
  raise: number;
  /** Shield: seconds without being hit until it refills, see SHIELD.rest */
  worn: number;
  using: number;
  swing: number;
  swingDir: number;
  abilities: [Skill, Skill];
  abilityCd: [number, number];
  dash: number;
  /** Direction of the current dash or dive roll */
  dashA: number;
  /** Rest of the current dive roll in seconds, tumble and getting up */
  roll: number;
  /** Seconds the key of a grenade or a wall has been held, 0 = nothing is being aimed, see heldSlot. Below 0: just called off, the attack buttons count again once they are let go */
  windup: number;
  rage: number;
  /** Seconds left of a ram, of being invisible, and of the extra damage after a utility */
  ram: number;
  vanish: number;
  ambush: number;
  /** Deadly hits survived in this wave */
  winds: number;
  /** Strength left of the shield, seconds left of another form (wraith, bats, in the air of a hop), strength of a drawn bow 0..1, souls collected */
  guard: number;
  form: number;
  /**
   * Thrown by a spring plate, see flight.ts: seconds left in the air, below 0 until a plate does it again. The owner of the plate
   * times 8 plus its level. And the place that has to be left first, 0 and 0 = none.
   */
  fly: number;
  flyOf: number;
  spotX: number;
  spotY: number;
  charge: number;
  /** On the wire, see kits/livewire.ts: what is going on (SLING), which way around, the seconds left of it, and the pole */
  sling: number;
  side: number;
  slingT: number;
  hubX: number;
  hubY: number;
  /** 1 = the pole is there for this swing only. And the pole that the next press takes, 0 and 0 = none */
  spare: number;
  markX: number;
  markY: number;
  /** How much faster they attack in the ring of a pole, and for how long that stays */
  hum: number;
  humT: number;
  souls: number;
  /** Counters for the levels of the two weapons, 0..255: cuts in a row, heat, whatever its rules in src/sim/levels do with it. Part of the prediction. */
  beat: [number, number];
  /** The same for the two abilities, until the end of the wave: 0..255, and seconds something goes on after they were used */
  stock: [number, number];
  after: [number, number];
  /** Seconds a fallen friend has been worked on, 0 = nobody is being revived */
  mend: number;
  /** Seconds until this player can revive somebody again */
  mendCd: number;
  /** Seconds of adrenaline left, below 0: until it works on this player again. The level it came with, and 1 while it still blocks a killing blow */
  rush: number;
  rushTier: number;
  lifeline: number;
  /** A shield of first aid that was more than needed, in health. It fades by itself. */
  dose: number;
  /** What players of other sides have done to them, see duel.ts. stun: seconds left, below 0 until it can happen again. slow: share of the speed that is missing on this ground, below 0 on the lane of a siege ram */
  stun: number;
  slow: number;
  /** After a bash: seconds in which the next swing is a special one, those in which it can still be answered, and where it began. See kits/knight.ts */
  follow: number;
  spring: number;
  backX: number;
  backY: number;
  /** Seconds left of burning, damage per second, by whom and with what */
  burn: number;
  burnDps: number;
  burnBy: number;
  burnSource: number;
  buttons: number;
  stats: Stats;
  items: Partial<Record<ItemId, number>>;
  /** Those of them that are about the next wave, or the one in progress: gone or decided when it is over. See omens.ts */
  fresh: Partial<Record<ItemId, number>>;
  /** How many times an item has grown, or a bet was won */
  grown: Partial<Record<ItemId, number>>;
  money: number;
  offers: Offer[];
  rerolls: number;
  medkits: number;
  ready: boolean;
  kills: number;
  damage: number;
  /** Statistics of the wave in progress, of the last finished one and of all finished ones */
  round: Tally;
  last: Tally;
  total: Tally;
  /** Left the online game. The slot stays so that player ids never change during a run. */
  gone: boolean;
  /** 0 = the players, 1 = computer opponents in the lab. In the arena everybody has a side of their own, see sideOf */
  team: number;
  /** Set for a computer player. Not set while a bot only takes over for a disconnected person. */
  cpu: BotSkill | null;
  /** Drawing offset, smooths corrections from the server */
  ex: number;
  ey: number;
}

export interface Before { face: number; air: number; dash: number; roll: number; reload: number; reload2: number; storm: number }
export interface EnemyShot { id: number; x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; damage: number }
export interface Grenade { x: number; y: number; px: number; py: number; vx: number; vy: number; t: number; power: number; owner: number; mode?: number }
/** Only for the statistics. by: who set up the powder keg, or hit the barrel last. keg: made by an ability */
interface Credit { by?: number; keg?: boolean }
export interface Barrel extends Credit { x: number; y: number; hp: number; kind?: BarrelKind }
export interface Fuse extends Credit { x: number; y: number; t: number; r: number; damage: number; owner: number; hurts: boolean; acid: boolean; kind?: BarrelKind }

export interface SimInternals {
  nextId: number; nextShot: number; nextCoin: number; nextUnit: number;
  spawnTotal: number; spawnAcc: number; bossPending: number; phaseT: number;
  fuses: Fuse[];
}

/**
 * Something that belongs to one level of a weapon or an ability. of and tier say whose, kind and n mean whatever its rules
 * and its look in src/sim/levels and src/render/levels agree on (both 0..255). player: -1 = nobody. seen: the prediction of the
 * player shows it as well, so the server does not send it back to them. Made by show() in levels/toolbox.ts.
 */
export interface FormEvent { t: 'form'; of: Source; tier: number; kind: number; x: number; y: number; a: number; n: number; player: number; seen: boolean }

/** See the block event */
export type BlockKind = 0 | 1 | 2 | 3;
export type GameEvent =
  | FormEvent
  /** draw: how far a bow was drawn, 0..1. mode: what is special about it, see Strike in levels/types.ts */
  | { t: 'shot'; x: number; y: number; a: number; weapon: WeaponId; player: number; draw?: number; mode?: number }
  /** A bow is drawn all the way */
  | { t: 'drawn'; player: number }
  /** An arrow stays where it came down. Clients create this themselves. */
  | { t: 'landed'; x: number; y: number; a: number }
  | { t: 'swing'; player: number; weapon: WeaponId; hits: number; mode?: number }
  | { t: 'hit'; x: number; y: number; a: number; dmg: number; crit: boolean; flame: boolean; /** An egg: there is a shell, and no blood */ shell?: boolean }
  /** What a player did to a zombie, see dealt.ts */
  | { t: 'dealt'; player: number; x: number; y: number; dmg: number; how: HitKind }
  | { t: 'kill'; id?: number; x: number; y: number; a: number; type: number; force: number }
  | { t: 'explosion'; x: number; y: number; r: number; acid: boolean }
  /** A train is announced, and comes in */
  | { t: 'train'; what: 'comes' | 'passes'; x: number; y: number }
  /** A shelf falls over. n: which one of GameMap.tips, x and y: its middle */
  | { t: 'topple'; n: number; x: number; y: number }
  | { t: 'spark'; x: number; y: number; a: number }
  | { t: 'spit'; x: number; y: number }
  | { t: 'splash'; x: number; y: number }
  | { t: 'hurt'; player: number; dmg: number }
  | { t: 'down'; player: number }
  /** In the arena: who did it, -1 = the ring or a barrel, and what they got for it */
  | { t: 'frag'; player: number; by: number; gold: number }
  | { t: 'drop'; id: number; x: number; y: number; vx: number; vy: number; value: number }
  | { t: 'coin'; id: number; x: number; y: number; value: number }
  | { t: 'dash'; player: number }
  /** Blood flows from this place to the player, who is healed by it */
  | { t: 'leech'; player: number; x: number; y: number }
  /** Something of a player was destroyed or is over */
  | { t: 'broken'; kind: UnitKind; x: number; y: number }
  /** A structure was repaired with a hit */
  /** A shield took a hit. how: 0 = blocked, 1 = perfectly, 2 = it broke. 3 = a broken one is back */
  | { t: 'block'; player: number; how: BlockKind }
  /** A blade from behind. Clients work this out themselves, like 'hit'. */
  | { t: 'stab'; x: number; y: number; a: number; dmg: number }
  /** A hit was avoided, a deadly one was survived, an invisible player shows up again */
  | { t: 'dodge' | 'saved' | 'appear'; player: number }
  /** Back on the ground after a hop */
  | { t: 'touchdown'; player: number }
  /** A tool was used by tapping it */
  | { t: 'tool'; player: number; weapon: WeaponId; x: number; y: number }
  /** A fallen player is back in the middle of a wave */
  | { t: 'revived'; player: number }
  /** Adrenaline reaches a friend of the medic who gave it. It has just blocked a killing blow. */
  | { t: 'surge'; player: number; by: number }
  | { t: 'spared'; player: number }
  /** A spark flies from one that burns to one that catches fire from it */
  | { t: 'catches'; x: number; y: number; tx: number; ty: number }
  /** Lightning jumps from here to there. n: how many jumps came before it */
  | { t: 'bolt'; x: number; y: number; tx: number; ty: number; n: number }
  /** Somebody picked up a first aid pack */
  | { t: 'healed'; player: number; hp: number }
  /** Coins that this player has just picked up have healed them */
  | { t: 'gathered'; player: number; hp: number }
  /** The wave takes too long, the zombies speed up */
  | { t: 'chip'; x: number; y: number }
  | { t: 'fury' }
  /** Reloading starts, a single round went in, the weapon is full, the trigger of an empty one was pulled */
  | { t: 'reload' | 'insert' | 'reloaded' | 'dry'; player: number; weapon: WeaponId }
  /** A crate comes down, or is broken open */
  | { t: 'crate'; kind: CrateKind; x: number; y: number; open: boolean }
  /** Somebody has picked up a weapon and does not know yet which. The own weapons are back. */
  | { t: 'reel' | 'spent'; player: number }
  /** That is the one */
  | { t: 'prize'; player: number; weapon: WeaponId }
  /** One of the special barrels goes off */
  | { t: 'barrel'; kind: BarrelKind; x: number; y: number; r: number }
  /** The loot runner comes, or is gone with what is left in its sack */
  | { t: 'looter'; x: number; y: number; gone: boolean }
  /** Smoke goes up where a supply drop will come down, or nobody has opened it and it is gone. In between it is a 'crate'. */
  | { t: 'supply'; x: number; y: number; gone: boolean }
  | { t: 'generator'; x: number; y: number; how: (typeof GENERATOR_NEWS)[number] }
  /** A boss leaves a present. Somebody has picked it up, and this player gets this item. The time to collect begins. See spoils.ts */
  | { t: 'trophy'; x: number; y: number }
  | { t: 'award'; player: number; id: ItemId; x: number; y: number }
  | { t: 'claim' }
  /** strength: how far a grenade was thrown, 0..1 */
  | { t: 'ability'; player: number; id: AbilityId; x: number; y: number; strength: number }
  | { t: 'windup'; x: number; y: number; r: number }
  /** Something burst into flames */
  | { t: 'ignite'; x: number; y: number; r: number; big: boolean }
  | { t: 'spawn'; x: number; y: number; type: number }
  /** What the Brood Mother does, see bosses/brood.ts. breath: she is about to scream */
  | { t: 'brood'; what: BroodDeed; x: number; y: number }
  | { t: 'grave'; what: DiggerDeed; x: number; y: number; a: number }
  | { t: 'wave'; n: number; bosses: readonly number[] }
  /** lost: value of the coins that nobody gets any more */
  | { t: 'cleared'; n: number; lost: number }
  /** A bet on the wave is decided */
  | { t: 'bet'; player: number; id: ItemId; won: boolean }
  | { t: 'shop' }
  /** The last wave of the usual run is survived */
  | { t: 'goal' }
  | { t: 'buy'; player: number; ok: boolean }
  | { t: 'over' };

/** goal: every wave of the usual run is survived, and somebody has to decide whether it goes on */
export type Phase = 'wave' | 'cleared' | 'shop' | 'goal' | 'over';

/** How fast the bullets of each source turn towards zombies, by place in SOURCES */
let seeking: number[] | null = null;
const seekOf = (source: number) => (seeking ??= SOURCES.map((s) => (WEAPONS as Partial<Record<string, WeaponDef>>)[s]?.seek ?? 0))[source]!;

const HC = 40; // tile size of the collision grid
const HCOLS = Math.ceil(WORLD_W / HC), HROWS = Math.ceil(WORLD_H / HC);
/** Kinds that do more than walk to somebody and bite, see ownWay() */
const OWN_WAYS = ZOMBIES.map((_, type) => [Z_RUNNER, Z_SPITTER, Z_BROOD, Z_DIGGER, Z_BRUTE, Z_BOSS].includes(type));
const MAX_RADIUS = Math.max(...ZOMBIES.map((z) => z.radius));

export class Sim {
  readonly rng: Rng;
  readonly map: GameMap;
  readonly players: Player[] = [];
  phase: Phase = 'wave';
  wave = 0;
  tick = 0;
  time = 0;
  events: GameEvent[] = [];
  /** Only for the stress test and the demo */
  god = false;
  friendlyFire: boolean;
  difficulty: Difficulty;
  fields: FieldChoice;
  theme: ThemeChoice;
  /** The seed of the run. It says which theme comes when, see themeAt() */
  tour: number;
  /** The goal is behind them, or there never was one: nothing stops the run any more */
  endless = false;
  /** Set in the lab: no waves, shop or game over, see lab.ts */
  lab: Lab | null = null;
  /** Set when players fight each other over a number of rounds, see arena.ts */
  arena: Arena | null = null;
  /**
   * What the picture needs of the step before to blend between two of them, one for each player: where they looked, and the seconds a hop,
   * a dash, a roll, loading and a bullet storm had left. No rule reads it, and it is neither sent nor saved. null: there was none, e.g. for somebody else online, who is blended already.
   */
  readonly before: (Before | null)[] = [];
  /**
   * Set on online clients. The server decides everything there; the local copy only predicts its own players
   * and animates bullets, grenades and coins. Nothing takes damage and nobody gets paid.
   */
  replica = false;

  // Zombies as flat arrays: fast, and easy to move to WASM later
  zn = 0;
  readonly zx = new Float32Array(MAX_ZOMBIES);
  readonly zy = new Float32Array(MAX_ZOMBIES);
  readonly zpx = new Float32Array(MAX_ZOMBIES);
  readonly zpy = new Float32Array(MAX_ZOMBIES);
  readonly zkx = new Float32Array(MAX_ZOMBIES);
  readonly zky = new Float32Array(MAX_ZOMBIES);
  readonly zhp = new Float32Array(MAX_ZOMBIES);
  readonly zmax = new Float32Array(MAX_ZOMBIES);
  readonly zrot = new Float32Array(MAX_ZOMBIES);
  readonly zspd = new Float32Array(MAX_ZOMBIES);
  readonly zcd = new Float32Array(MAX_ZOMBIES);
  readonly zflash = new Float32Array(MAX_ZOMBIES);
  readonly zstun = new Float32Array(MAX_ZOMBIES);
  /** > 0: still rising from the ground */
  readonly zrise = new Float32Array(MAX_ZOMBIES);
  /** 0 walking, 1 winding up, 2 charging */
  readonly zstate = new Uint8Array(MAX_ZOMBIES);
  readonly zt = new Float32Array(MAX_ZOMBIES);
  readonly ztype = new Uint8Array(MAX_ZOMBIES);
  readonly zlos = new Uint8Array(MAX_ZOMBIES);
  readonly zid = new Int32Array(MAX_ZOMBIES);
  readonly zwalk = new Float32Array(MAX_ZOMBIES);
  // Burning, see burn.ts: seconds left, damage per second, who gets the numbers for what, and how often it may still spread
  readonly zburn = new Float32Array(MAX_ZOMBIES);
  readonly zbdps = new Float32Array(MAX_ZOMBIES);
  readonly zbown = new Uint8Array(MAX_ZOMBIES);
  readonly zbsrc = new Uint8Array(MAX_ZOMBIES);
  readonly zbgen = new Uint8Array(MAX_ZOMBIES);
  /** Seconds it has burned for, see FIRE.char */
  readonly zchar = new Float32Array(MAX_ZOMBIES);
  /** 1: tougher than the others and worth more, see ELITE */
  readonly zelite = new Uint8Array(MAX_ZOMBIES);
  /** Seconds until a boss does what only it does: the next egg. For a furious Brood Mother how far she is going to jump. Only the server knows. */
  readonly znext = new Float32Array(MAX_ZOMBIES);
  /** How often the Gravedigger has hit and how many eggs the Brood Mother has laid, and who was woken by it: 1 = worth nothing. See bosses/digger.ts. */
  readonly zblows = new Uint8Array(MAX_ZOMBIES);
  readonly zraised = new Uint8Array(MAX_ZOMBIES);
  /** How often the Gravedigger has come up in this round, and whom it is after */
  readonly zdives = new Uint8Array(MAX_ZOMBIES);
  readonly zprey = new Uint8Array(MAX_ZOMBIES);
  /** Has lost an arm to a machete and bites half as hard */
  readonly zlop = new Uint8Array(MAX_ZOMBIES);
  // What levels do to them, see levels/toolbox.ts: seconds in the air and of being chilled, marks (how many, seconds left, from whom and with what)
  readonly zair = new Float32Array(MAX_ZOMBIES);
  readonly zchill = new Float32Array(MAX_ZOMBIES);
  /** Seconds it still runs away from everybody. Only the server knows. */
  readonly zfear = new Float32Array(MAX_ZOMBIES);
  readonly zmark = new Uint8Array(MAX_ZOMBIES);
  readonly zmarkt = new Float32Array(MAX_ZOMBIES);
  readonly zmarkby = new Uint8Array(MAX_ZOMBIES);
  readonly zmarkof = new Uint8Array(MAX_ZOMBIES);
  // Thrown by a spring plate, see hurl() in there: seconds left in the air, by whom, and the level of the plate
  readonly zfly = new Float32Array(MAX_ZOMBIES);
  readonly zflyby = new Uint8Array(MAX_ZOMBIES);
  readonly zflytier = new Uint8Array(MAX_ZOMBIES);
  /** How much slower a zombie is on the ground it stands on. Worked out again in every tick, so nobody has to copy it. */
  readonly zslow = new Float32Array(MAX_ZOMBIES);
  /** So much more it takes because it stands in the light of a flare */
  readonly zlit = new Float32Array(MAX_ZOMBIES);
  /** Seconds it stays wet with fuel: it burns twice as long then */
  readonly zwet = new Float32Array(MAX_ZOMBIES);
  /** 1 = burns in pitch that slows it. Only for the picture, found out anew in every step. */
  readonly zmire = new Uint8Array(MAX_ZOMBIES);
  private nextId = 1;
  private nextShot = 1;
  private nextCoin = 1;
  private nextUnit = 1;

  bn = 0;
  readonly bx = new Float32Array(MAX_BULLETS);
  readonly by = new Float32Array(MAX_BULLETS);
  readonly bpx = new Float32Array(MAX_BULLETS);
  readonly bpy = new Float32Array(MAX_BULLETS);
  readonly bvx = new Float32Array(MAX_BULLETS);
  readonly bvy = new Float32Array(MAX_BULLETS);
  readonly blife = new Float32Array(MAX_BULLETS);
  readonly bmax = new Float32Array(MAX_BULLETS);
  readonly bdmg = new Float32Array(MAX_BULLETS);
  readonly bknock = new Float32Array(MAX_BULLETS);
  readonly bpierce = new Int16Array(MAX_BULLETS);
  readonly bblast = new Float32Array(MAX_BULLETS);
  readonly bowner = new Int8Array(MAX_BULLETS);
  readonly bcrit = new Uint8Array(MAX_BULLETS);
  readonly bflame = new Uint8Array(MAX_BULLETS);
  /** What fired it, only for the statistics, see SOURCES in tally.ts */
  readonly bsource = new Uint8Array(MAX_BULLETS);
  /** The level of the weapon it came from, what is special about it (Strike.mode), and a counter for the rules of the level */
  readonly blevel = new Uint8Array(MAX_BULLETS);
  readonly bmode = new Uint8Array(MAX_BULLETS);
  readonly bcount = new Uint8Array(MAX_BULLETS);
  private readonly blast = new Int32Array(MAX_BULLETS * 4); // zombies hit last, per bullet

  shots: EnemyShot[] = [];
  grenades: Grenade[] = [];
  units: Unit[] = [];
  zones: Zone[] = [];
  /** What a Gravedigger has thrown and what is still in the air */
  clods: Clod[] = [];
  /** Seconds since the wave has begun, on a field with tracks: where the trains are, see fields/trains.ts */
  rail = 0;
  /** The same one step ago, for the picture between them */
  railBefore = 0;
  /** How everybody walks, as long as there is a Gravedigger */
  trails: Trail[] = [];
  /** Where zombies died a moment ago, see corpses.ts. On clients only what their own players could raise. */
  corpses: Corpse[] = [];
  /** What levels have put off for a moment, see later() in levels/toolbox.ts */
  due: Due[] = [];
  barrels: Barrel[] = [];
  /** See crates.ts. arrivals: those still to come, clients do not know them */
  crates: Crate[] = [];
  finds: Find[] = [];
  arrivals: Arrival[] = [];
  /** Seconds until the loot runner comes, 0: none. Clients do not know it. */
  loot = 0;
  /** See supply.ts and generator.ts. told: somebody has been near a generator in this run */
  drop: Drop | null = null;
  generator: Generator | null = null;
  told = false;
  coins: Coin[] = [];
  /** What bosses have left, and the seconds left to collect it and the coins after their wave, see spoils.ts */
  trophies: Trophy[] = [];
  claim = 0;
  fuses: Fuse[] = [];
  /** Damage that is about to be shown, see dealt.ts */
  readonly dealt = new Map<number, Dealt>();

  toSpawn = 0;
  private spawnTotal = 0;
  private spawnAcc = 0;
  /** Bosses of this wave still to come, the last ones of bossesOf() */
  private bossPending = 0;
  private phaseT = 0;
  /** What items have done to this wave, see omens.ts */
  omen: Omen = { ...NO_OMEN };
  /** Bosses still to come because somebody has invited them */
  guests = 0;

  private readonly cellStart = new Int32Array(HCOLS * HROWS + 1);
  private readonly cellItems = new Int32Array(MAX_ZOMBIES);
  private readonly zcell = new Int32Array(MAX_ZOMBIES);
  /** What crowd() says, without an object for every zombie */
  private pushX = 0;
  private pushY = 0;

  constructor(seed: number, playerCount: number, setup: Partial<GameSetup> = {}) {
    this.friendlyFire = setup.friendlyFire ?? false;
    this.difficulty = setup.difficulty ?? 'medium';
    this.fields = setup.fields ?? 'same';
    this.rng = new Rng(seed);
    this.theme = setup.mode === 'arena' ? 'yard' : setup.theme ?? 'yard';
    this.tour = seed >>> 0;
    this.map = new GameMap({ theme: this.themeOf(1), seed });
    // The run goes on with the row of chance where its first field has left it: that is how the same seed has always been the same run
    this.rng.state = this.map.restState;
    for (let i = 0; i < playerCount; i++) {
      const { x, y, face } = startOf(i, playerCount);
      this.players.push(this.newPlayer(i, x, y, face, setup.characters?.[i]));
    }
    if (setup.mode === 'arena') openArena(this, setup.rounds ?? ARENA.usual);
    this.startWave();
  }

  // ── Saved runs (save.ts) ───────────────────────────────────────

  /** State nobody else needs. The arrays are the live ones, not copies. */
  get internals(): SimInternals {
    const { nextId, nextShot, nextCoin, nextUnit, spawnTotal, spawnAcc, bossPending, phaseT, fuses } = this;
    return { nextId, nextShot, nextCoin, nextUnit, spawnTotal, spawnAcc, bossPending, phaseT, fuses };
  }
  set internals(v: SimInternals) {
    ({ nextId: this.nextId, nextShot: this.nextShot, nextCoin: this.nextCoin, nextUnit: this.nextUnit, spawnTotal: this.spawnTotal,
      spawnAcc: this.spawnAcc, bossPending: this.bossPending, phaseT: this.phaseT, fuses: this.fuses } = v);
  }
  newUnitId(): number {
    return this.nextUnit++;
  }
  /** Zombies each bullet hit last, four per bullet */
  get bulletHits(): Int32Array {
    return this.blast;
  }

  // ── Flow ───────────────────────────────────────────────────────

  newPlayer(id: number, x: number, y: number, face: number, char: CharacterId = DEFAULT_CHARACTER): Player {
    const { weapons: [w1, w2], abilities: [a1, a2] } = CHARACTERS[char], stats = characterStats(char);
    return {
      id, char, x, y, px: x, py: y, kx: 0, ky: 0, moving: false, face, hp: stats.maxHp, alive: true, invuln: 0,
      weapons: [{ id: w1, tier: 1 }, { id: w2, tier: 1 }], used: [0, 0, 0, 0], aside: null, reel: 0, prize: null, weaponCd: [0, 0], active: 0, swap: 0, using: 0,
      ammo: [capacity(w1), capacity(w2)], reload: 0, reload2: 0, storm: 0, slowmo: 0, raise: 0, worn: 0,
      swing: 0, swingDir: 1, abilities: [{ id: a1, tier: 1 }, { id: a2, tier: 1 }], abilityCd: [0, 0],
      dash: 0, dashA: 0, roll: 0, windup: 0, rage: 0, ram: 0, vanish: 0, ambush: 0, winds: 0, guard: 0, form: 0, fly: 0, flyOf: 0, spotX: 0, spotY: 0, charge: 0, sling: 0, side: 0, slingT: 0, hubX: 0, hubY: 0, spare: 0, markX: 0, markY: 0, hum: 0, humT: 0, souls: 0, beat: [0, 0], stock: [0, 0], after: [0, 0], mend: 0, mendCd: 0, rush: 0, rushTier: 0, lifeline: 0, dose: 0, stun: 0, slow: 0, follow: 0, spring: 0, backX: 0, backY: 0, burn: 0, burnDps: 0, burnBy: 0, burnSource: 0, buttons: BTN_ALL, stats, items: {}, fresh: {}, grown: {}, money: 0, offers: [], rerolls: 0, medkits: 0,
      ready: false, kills: 0, damage: 0, round: newTally(), last: newTally(), total: newTally(), gone: false, team: 0, cpu: null, ex: 0, ey: 0,
    };
  }

  /** Players who are still part of the run, without the opponents of the lab */
  get headcount(): number {
    return this.players.reduce((n, p) => n + (p.gone || opposes(p) ? 0 : 1), 0);
  }

  /** Adds a player during a run, either in a new slot or in one that was left. */
  addPlayer(pid: number, char?: CharacterId): Player {
    const mate = this.players.find((p) => p.alive);
    const p = this.newPlayer(pid, mate?.x ?? WORLD_W / 2, mate?.y ?? WORLD_H / 2, 0, char);
    // Latecomers get a good part of what the others could have earned so far
    const waves = this.wave - (this.phase === 'shop' || this.phase === 'goal' ? 0 : 1);
    p.money = latecomerPurse(waves);
    p.invuln = 2.5;
    // And what they carry is not behind for good
    if (!this.arena) for (const w of [...p.weapons, ...p.abilities]) w.xp = usualXp(waves);
    this.players[pid] = p;
    if (this.arena) enterArena(this, p);
    if (this.phase === 'shop' && !this.replica) this.rollOffers(p);
    if (this.phase === 'over') { p.alive = false; p.hp = 0; }
    return p;
  }

  removePlayer(pid: number): void {
    const p = this.players[pid];
    if (!p) return;
    p.gone = true;
    p.alive = false;
    p.hp = 0;
    // The last one in the arena has won and does not have to go shopping first
    if (this.arena && this.phase === 'shop' && this.headcount < 2) { this.finish(); return; }
    this.startIfReady();
  }

  startWave(): void {
    this.wave++;
    this.phase = 'wave';
    this.omen = gather(this);
    this.toSpawn = this.spawnTotal = this.arena ? 0 : Math.round(waveCount(this.wave, this.headcount) * early(this.rules, 'count', this.wave) * (1 + this.omen.count / 100) * crowdOf(this.omen));
    this.guests = this.omen.bosses;
    this.spawnAcc = 0;
    this.phaseT = 0;
    this.bossPending = this.arena ? 0 : bossesOf(this.wave).length;
    if (this.arena) startRound(this);
    this.shots = [];
    this.corpses = [];
    this.due = [];
    planCrates(this);
    planLooter(this);
    refitUnits(this);
    this.map.setBlocked(walls(this.units));
    // Whatever fell over stands again
    this.map.setTipped(0);
    this.rail = this.railBefore = 0;
    for (const p of this.players) {
      p.ready = false;
      // What stood on the last field can be placed at once: a wait below zero is uses on top, see moveOn()
      p.abilityCd = this.movesAfter(this.wave - 1) ? [this.givenBack(p, 0), this.givenBack(p, 1)] : [0, 0];
      p.weaponCd = [0, 0];
      p.used = [0, 0, 0, 0];
      p.stock = [0, 0];
      p.after = [0, 0];
      this.fillWeapons(p);
      p.rage = p.storm = p.slowmo = 0;
      p.roll = 0;
      p.windup = 0;
      p.ram = p.vanish = p.ambush = p.winds = p.form = p.fly = p.sling = p.hum = p.humT = p.charge = p.mend = p.mendCd = p.rush = p.lifeline = p.dose = 0;
      // The buy button from the shop must not shoot or throw right away
      p.buttons = BTN_ALL;
    }
    planGenerator(this);
    // A few explosive barrels as a tactical element. On a field without places for them there are fewer
    for (let tries = 0; tries < BARRELS.tries && this.barrels.length < barrelsBeside(this); tries++) {
      const c = this.rng.int(2, COLS - 3), r = this.rng.int(2, ROWS - 3), x = (c + 0.5) * TILE, y = (r + 0.5) * TILE;
      if (this.map.solid[r * COLS + c] || this.map.blocked[r * COLS + c] || this.players.some((p) => hypot(p.x - x, p.y - y) < 170) || posts(this).some((o) => hypot(o.x - x, o.y - y) < GENERATOR.room)) continue;
      this.barrels.push({ x, y, hp: 12, kind: drawBarrel(this) });
    }
    for (const p of this.players) if (!p.gone) KITS[p.char]?.wave?.(this, p);
    this.events.push({ t: 'wave', n: this.wave, bosses: [...(this.bossPending ? bossesOf(this.wave) : []), ...Array<number>(this.guests).fill(Z_BOSS)] });
  }

  private givenBack(p: Player, slot: 0 | 1): number {
    const { id, tier } = p.abilities[slot], n = p.stock[slot];
    return n && this.wave > 1 ? -n * abilityCooldown(id, tier, p.stats.cooldown) : 0;
  }

  /** Every weapon full and no reload running. One out of a crate stays as it is. */
  fillWeapons(p: Player): void {
    const own = ownArms(p), [a, b] = own.weapons;
    own.ammo = [capacity(a.id, rungOf(a)), capacity(b.id, rungOf(b))];
    own.reload = own.reload2 = 0;
  }

  /** What the chosen difficulty means */
  get rules(): Rules { return this.arena || this.lab ? PLAIN : RULES[this.difficulty]; }

  /** How furious the zombies have become because the wave takes too long, 0..1 */
  get fury(): number {
    return this.phase === 'wave' ? waveFury(this.wave, this.phaseT - this.patience) : 0;
  }
  /** Seconds longer than usual until they are, because items have made the wave bigger */
  private get patience(): number {
    return (this.omen.bosses ? GUEST.seconds : 0) + (GUEST.perCount * this.omen.count) / 100;
  }

  /** Enemies left in this wave. The loot runner does not have to be caught. */
  get remaining(): number {
    return this.toSpawn + this.zn - looters(this) + this.bossPending + this.guests;
  }

  step(inputs: readonly PlayerInput[]): void {
    if (this.phase === 'shop' || this.phase === 'goal' || this.phase === 'over') return;
    this.tick++;
    this.time += TICK;
    this.railBefore = this.rail;
    this.zpx.set(this.zx.subarray(0, this.zn));
    this.zpy.set(this.zy.subarray(0, this.zn));
    this.buildHash();
    for (const p of this.players) if (p.alive) this.stepPlayer(p, inputs[p.id] ?? { mx: 0, my: 0, buttons: 0 });
    this.map.setBlocked(walls(this.units));
    const seen = [...this.players.filter(visible), ...baits(this)];
    if (this.tick % 8 === 1 && seen.length) this.map.updateFlow(seen);
    stepZones(this);
    stepBurn(this);
    stepStatus(this);
    stepDue(this);
    this.stepZombies();
    this.stepBullets();
    this.stepShots();
    this.stepGrenades();
    stepUnits(this);
    this.stepFuses();
    stepClods(this);
    stepTrains(this);
    stepCoins(this);
    for (const p of this.players) if (p.hp < p.stats.maxHp * STEADY) p.round.weak = 1;
    this.removeDead();
    stepDealt(this);
    stepCorpses(this);
    if (this.lab) { labStep(this); return; }
    if (this.arena) { arenaStep(this); return; }
    stepCrates(this);
    stepLooter(this);
    stepGenerator(this);
    stepTrophies(this);

    switch (this.phase) {
      case 'wave':
        this.clock();
        this.spawnStep();
        if (this.remaining === 0 && this.fuses.length === 0) {
          this.phase = 'cleared';
          this.shots = [];
          if (!beginClaim(this)) this.wrapUp();
        }
        break;
      case 'cleared':
        if (this.claim > 0) {
          if (stepClaim(this)) this.wrapUp();
          break;
        }
        this.phaseT -= TICK;
        if (this.phaseT <= 0) this.openShop();
        break;
    }
    if (!this.players.some((p) => p.alive)) this.finish();
  }

  /** Nobody can pick anything up any more, the shop is about to open */
  private wrapUp(): void {
    this.phaseT = 2.2;
    this.events.push({ t: 'cleared', n: this.wave, lost: divide(this) });
  }

  /** The run is over */
  finish(): void {
    this.phase = 'over';
    for (const p of this.players) closeRound(p);
    this.events.push({ t: 'over' });
  }

  clock(): void {
    for (const p of this.players) {
      p.round.time += TICK;
      if (p.alive) p.round.alive += TICK;
    }
  }

  // ── Players ──────────────────────────────────────────────────────

  private stepPlayer(p: Player, inp: PlayerInput): void {
    if (stunned(p)) inp = STILL;
    // Both buttons fire the one weapon out of a crate
    if (p.aside && inp.buttons & BOTH) inp = { ...inp, buttons: (inp.buttons & ~BOTH) | BTN_PRIMARY };
    p.px = p.x;
    p.py = p.y;
    const was = this.before[p.id] ??= { face: 0, air: 0, dash: 0, roll: 0, reload: 0, reload2: 0, storm: 0 };
    was.face = p.face; was.air = airTime(p); was.dash = p.dash; was.roll = p.roll; was.reload = p.reload; was.reload2 = p.reload2; was.storm = p.storm;
    let { mx, my } = inp;
    const len = hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    p.moving = len > 0.05;
    const ax = inp.ax ?? mx, ay = inp.ay ?? my;
    if (hypot(ax, ay) > AIMS && turns(p)) p.face = Math.atan2(ay, ax);
    const walk = p.moving ? Math.atan2(my, mx) : p.face;
    if (!moving(p) && p.sling !== SLING.off) p.dashA = walk; // a dash, roll or ram follows the feet, not the eyes

    const s = p.stats, rage = p.rage > 0 ? 1 : 0;
    let pressed = inp.buttons & ~p.buttons;
    p.invuln -= TICK; p.using -= TICK; p.swing -= TICK; p.rage -= TICK; p.swap -= TICK;
    p.ambush = Math.max(0, p.ambush - TICK);
    this.stepUtility(p, pressed, walk);
    p.weaponCd[0] -= TICK; p.weaponCd[1] -= TICK;
    for (const n of [0, 1] as const) if (p.abilityCd[n] > 0) p.abilityCd[n] = Math.max(0, p.abilityCd[n] - TICK / crowding(this, p, p.abilities[n].id));
    const hp = p.hp;
    p.hp = Math.min(s.maxHp, p.hp + s.regen * TICK);
    if (!this.replica && p.hp > hp) p.round.regen += p.hp - hp;
    if (p.hp <= 0) p.hp = 1; // negative regeneration does not kill

    KITS[p.char]?.step?.(this, p, inp, pressed);
    for (const a of p.abilities) KIT_STEPS[a.id]?.(this, p, inp, pressed);
    stepCarried(this, p);
    fadeDose(p);
    if (stepFlight(this, p, inp, walk)) {
      stepTools(this, p, 0, 0);
      for (const lasting of KIT_LASTING) lasting(this, p);
      return;
    }
    // In another form there is no walking, attacking or special
    const form = p.form > 0 ? FORMS[p.abilities[0].id] : undefined;
    if (form) {
      // What is pressed in the air of a hop counts on landing, if it is still held then
      p.buttons = hopping(p) ? inp.buttons & (p.buttons | BTN_ABILITY1) : inp.buttons;
      stepTools(this, p, 0, 0);
      form(this, p, mx, my);
      for (const lasting of KIT_LASTING) lasting(this, p);
      return;
    }
    // Doing anything cancels a reload, walking and aiming do not count
    if (p.windup > 0 && this.stepAiming(p, inp.buttons, pressed)) pressed = 0;
    if (pressed & BTN_ABILITY2 && this.startAbility(p, 1, walk)) stopReload(p);
    for (const lasting of KIT_LASTING) lasting(this, p);
    // The button that has called something off does not attack as well
    if (p.windup < 0 && !(inp.buttons & BOTH)) p.windup = 0;
    const attack = p.windup < 0 ? inp.buttons & ~BOTH : inp.buttons;
    if (p.windup < 0) pressed &= ~BOTH;
    stepTools(this, p, p.mend > 0 || canFire(p) ? attack : 0, pressed);

    const both = akimbo(p);
    if (both) this.fireBoth(p, attack, pressed, rage);
    else this.fireOne(p, attack, pressed, rage);
    p.buttons = inp.buttons;
    if (stepSling(this, p)) { this.askReload(p, both, pressed); return; }

    let sp = 208 * (1 + s.speed / 100) * (1 + 0.3 * rage) * (p.vanish > 0 ? VANISH.speed : 1) * (ghost(p) ? WRAITH.speed : 1) * rushPace(p) * sprint(p);
    sp *= KITS[p.char]?.speed?.(this, p) ?? 1;
    sp *= rulesOf(p.weapons[p.active].id, rungOf(p.weapons[p.active])).stride?.(p, p.active) ?? 1;
    sp *= 1 - p.slow;
    if (this.map.wades(p.x, p.y)) sp *= 1 - WADE;
    const usual = sp, light = lightFeet(p);
    if (p.using > 0 && !light) sp *= handling(p, attack);
    // The square of the sine up to 90 degrees, all of it beyond: half at 45, next to nothing for small corrections of the aim
    if (!light) sp *= 1 - STRAFE_SLOW * (1 - Math.max(0, Math.cos(walk - p.face)) ** 2);
    // A storm is fired and a friend revived standing firm: no walking, and nothing pushes
    if (p.storm > 0 || p.mend > 0) sp = p.kx = p.ky = 0;
    let vx = mx * sp, vy = my * sp;
    const kick = recoil(p, attack, rage);
    if (kick > 0) {
      vx -= Math.cos(p.face) * kick;
      vy -= Math.sin(p.face) * kick;
      const less = Math.min(1, Math.max(sp, usual * RECOIL.most) / hypot(vx, vy));
      vx *= less; vy *= less;
    }
    const leaps = p.dash > 0 || tumbling(p);
    if (p.dash > 0) {
      p.dash -= TICK;
      vx = Math.cos(p.dashA) * 820 * glides(p);
      vy = Math.sin(p.dashA) * 820 * glides(p);
    }
    if (p.ram > 0) rulesOf(p.abilities[0].id, p.abilities[0].tier).rams?.(this, p, p.abilities[0].tier);
    if (p.ram > 0) {
      p.ram = Math.max(0, p.ram - TICK);
      vx = Math.cos(p.dashA) * RAM.speed;
      vy = Math.sin(p.dashA) * RAM.speed;
    }
    // A dive roll goes over barrels like a dash, but getting up does not
    const airborne = p.dash > 0 || tumbling(p) || ghost(p);
    if (tumbling(p)) {
      vx = Math.cos(p.dashA) * ROLL.speed;
      vy = Math.sin(p.dashA) * ROLL.speed;
    }
    if (p.roll > 0 && !tumbling(p)) {
      vx *= ROLL.recoverySpeed;
      vy *= ROLL.recoverySpeed;
    }
    p.roll = Math.max(0, p.roll - TICK);
    const f = Math.exp(-9 * TICK);
    p.kx *= f; p.ky *= f;
    let nx = p.x + (vx + p.kx) * TICK, ny = p.y + (vy + p.ky) * TICK;
    if (!airborne) for (const list of [this.barrels, this.crates, posts(this)]) for (const b of list) {
      const dx = nx - b.x, dy = ny - b.y, d = hypot(dx, dy);
      if (d < 28 && d > 0.01) { nx = b.x + (dx / d) * 28; ny = b.y + (dy / d) * 28; }
    }
    if (!airborne) ({ x: nx, y: ny } = pushOut(barring(this, p), this.map, nx, ny, PLAYER_RADIUS, true));
    this.map.collide(nx, ny, PLAYER_RADIUS, leaps);
    const far = hypot(this.map.ox - p.x, this.map.oy - p.y);
    p.x = this.map.ox;
    p.y = this.map.oy;
    if (leaps && this.map.low && far > 1) this.clearLow(p);

    this.askReload(p, both, pressed);
  }
  /** A dash and a roll go over what is low, and last until there is ground under the feet again */
  private clearLow(p: Player): void {
    const { map } = this;
    map.collide(p.x, p.y, PLAYER_RADIUS);
    if (map.ox === p.x && map.oy === p.y) return;
    if (p.dash <= TICK && !tumbling(p)) p.dash = TICK;
    p.invuln = Math.max(p.invuln, TICK * 2);
  }
  private askReload(p: Player, both: boolean, pressed: number): void {
    for (const slot of both ? ([0, 1] as const) : [p.active]) this.startReload(p, supply(p, slot), !!(pressed & BTN_RELOAD), slot);
  }

  /** The utility key uses the ability. While invisible it means showing up again, which also happens when the time is over. */
  private stepUtility(p: Player, pressed: number, walk: number): void {
    if (p.vanish > 0 && ((p.vanish -= TICK) <= 0 || pressed & BTN_ABILITY1 || rulesOf(p.abilities[0].id, p.abilities[0].tier).lapses?.(p, pressed))) { this.appear(p); return; }
    if (pressed & BTN_ABILITY1 && this.startAbility(p, 0, walk)) stopReload(p);
  }

  /** Only one weapon at a time, the one pressed last wins. */
  private fireOne(p: Player, buttons: number, pressed: number, rage: number): void {
    // Tools are never in the hand. Only the lab hands out two of them.
    if (isTool(p, p.active)) p.active = p.active ? 0 : 1;
    if (isTool(p, p.active)) return;
    const slot = wantedSlot(p, buttons, pressed);
    // With a melee weapon in hand, the reload button takes out the gun
    const other = p.active ? 0 : 1;
    if (slot < 0 && pressed & BTN_RELOAD && !moving(p) && !capacity(p.weapons[p.active].id) && !isTool(p, other) && p.ammo[other] < capacity(p.weapons[other].id, rungOf(p.weapons[other]))) { p.active = other; p.swap = 0.1; }
    const trigger = slot >= 0 && canFire(p);
    if (trigger && slot !== p.active) { if (weapon(p.weapons[p.active].id).draw) p.charge = 0; p.active = slot as 0 | 1; p.swap = 0.1; stopReload(p); }
    const size = supply(p, p.active);
    const pulled = !!(pressed & (p.active ? BTN_SECONDARY : BTN_PRIMARY));
    // Pulling the trigger cancels the reload as long as there is something to fire. One that is merely held does not:
    // reloading while firing would be impossible, and single rounds would be fired the moment they are in.
    if (trigger && pulled && p.ammo[p.active] > 0) stopReload(p);
    this.stepReload(p, size, p.active);
    const draw = weaponOf(p.weapons[p.active]).draw;
    if (draw) { this.stepDraw(p, buttons, pressed, draw / (attackRate(p.stats.attackSpeed) * (1 + 0.4 * rage) * rushRate(p))); return; }
    if (trigger) this.pullTrigger(p, p.active, size, pulled, rage);
  }

  /** Both guns, each on its own button with its own cooldown, ammunition and reload */
  private fireBoth(p: Player, buttons: number, pressed: number, rage: number): void {
    p.active = 0;
    const free = canFire(p), widen = (buttons & BOTH) === BOTH ? AKIMBO.spread : 1;
    for (const slot of [0, 1] as const) {
      if (isTool(p, slot)) continue;
      const button = slot ? BTN_SECONDARY : BTN_PRIMARY, trigger = free && !!(buttons & button), pulled = !!(pressed & button), size = supply(p, slot);
      if (trigger && pulled && p.ammo[slot] > 0) p[timerOf(p, slot)] = 0;
      this.stepReload(p, size, slot);
      // The first gun sits in the right hand, the second in the left
      if (trigger) this.pullTrigger(p, slot, size, pulled, rage, { side: slot ? -AKIMBO.hand : AKIMBO.hand, widen });
    }
  }

  private pullTrigger(p: Player, slot: 0 | 1, size: number, pulled: boolean, rage: number, aim?: Aim): void {
    const w = p.weapons[slot];
    if (size && p.ammo[slot] <= 0) {
      if (pulled) this.events.push({ t: 'dry', player: p.id, weapon: w.id });
      return;
    }
    if (p.swap > 0 || (size && p[timerOf(p, slot)] > 0)) return;
    // Carry over the remainder so fast weapons reach their real rate
    // A hair of slack, so that the rounded numbers of a snapshot fire, and kick, in the same tick
    if (p.weaponCd[slot] <= 1e-4) {
      p.weaponCd[slot] = Math.max(p.weaponCd[slot], -TICK) + cooldownOf(p, slot, rage);
      this.attack(p, slot, aim);
      if (size) p.ammo[slot]--;
    }
    p.using = Math.max(p.using, 0.12);
  }

  /** Bows: holding the button draws, letting go shoots. p.charge: 0 = not drawing, 1 = all the way. */
  private stepDraw(p: Player, buttons: number, pressed: number, seconds: number): void {
    if (moving(p) || p.vanish > 0 || ghost(p)) { p.charge = 0; return; }
    const button = p.active ? BTN_SECONDARY : BTN_PRIMARY, held = !!(buttons & button);
    const ready = p.swap <= 0 && p.weaponCd[p.active] <= 0;
    if (held) {
      // A tap before the next arrow is on the string is not lost: it flies as soon as that is the case
      if (!p.charge && !(pressed & button) && !ready) return;
      const before = p.charge;
      p.charge = Math.min(1, Math.max(0.001, p.charge) + (ready ? TICK / seconds : 0));
      if (p.charge >= 1 && before < 1) this.events.push({ t: 'drawn', player: p.id });
      p.using = 0.12;
      return;
    }
    if (!p.charge || !ready) return;
    const w = p.weapons[p.active];
    p.weaponCd[p.active] = Math.max(MIN_COOLDOWN, weaponOf(w).cooldown / (attackRate(p.stats.attackSpeed) * rushRate(p)));
    this.attack(p);
    p.charge = 0;
    p.using = 0.12;
  }

  /** Runs a reload. Nothing counts before the end of a step. */
  private stepReload(p: Player, size: number, slot: 0 | 1): void {
    const timer = timerOf(p, slot);
    if (p[timer] <= 0) return;
    if (!size) { p[timer] = 0; return; }
    p[timer] -= TICK * rushRate(p);
    // Almost half a tick of slack, so that the rounded numbers of a snapshot end in the same tick. Not exactly half: adrenaline
    // takes away one and a half at a time, and what is left would then be right on the edge
    if (p[timer] > TICK * 0.47) return;
    const { id } = p.weapons[slot], def = weaponOf(p.weapons[slot]), had = p.ammo[slot];
    p.ammo[slot] = FEEDS[def.feed!].single ? p.ammo[slot] + 1 : size;
    const full = p.ammo[slot] >= size;
    p[timer] = full ? 0 : def.reload!;
    this.events.push({ t: full ? 'reloaded' : 'insert', player: p.id, weapon: id });
    rulesOf(id, rungOf(p.weapons[slot])).loaded?.(this, p, slot, full, had);
  }

  /** An empty weapon is reloaded by itself, as soon as nothing else is going on. asked = by the reload button. */
  private startReload(p: Player, size: number, asked: boolean, slot: 0 | 1): void {
    const timer = timerOf(p, slot);
    if (p.aside || p[timer] > 0 || moving(p) || p.windup > 0 || p.ammo[slot] >= size || (p.ammo[slot] > 0 && !asked)) return;
    const id = p.weapons[slot].id;
    p[timer] = weaponOf(p.weapons[slot]).reload!;
    this.events.push({ t: 'reload', player: p.id, weapon: id });
    rulesOf(id, rungOf(p.weapons[slot])).reloads?.(this, p, slot, p.ammo[slot]);
  }

  /** fire: burning alone, a hit that lights somebody is as strong as its weapon. crate: a weapon out of a crate is as strong in everybody's hands */
  damageOf(p: Player, base: number, kind: 'ranged' | 'melee' | 'fire' | 'other' | 'crate'): number {
    const s = p.stats;
    if (kind === 'crate') return base * (p.ambush > 0 ? 1 + s.ambush / 100 : 1) * cratePower(this.wave);
    const k = kind === 'other' ? 0 : s[kind];
    return base * (p.ambush > 0 ? 1 + s.ambush / 100 : 1) * rallied(this, p) * damageBoost(s.damage) * damageBoost(k);
  }

  attack(p: Player, slot: 0 | 1 = p.active, { gun = p.weapons[slot], angle, side = 0, widen = 1, boost = 1, source: from, level = rungOf(gun), mode: how = 0 }: Aim = {}): void {
    const w = gun, rung = rungOf(w), base = drawnAt(weaponOf(w), p.charge), s = p.stats;
    if (base.kind === 'shield' || base.kind === 'tool') return; // see kits/knight.ts and tools.ts
    const helper = rulesOf(p.abilities[0].id, p.abilities[0].tier), strike: Strike = { sim: this, p, slot, id: w.id, tier: rung, def: { ...base, ...(widen !== 1 && { spread: base.spread! * widen }) }, boost, power: from === undefined ? levelPower(w.id, rung) : plainPower(w.id, rung), mode: how, left: capacity(w.id) && (s.endless <= 0 || p.aside) ? p.ammo[slot] : 0 };
    // What a level does with the weapon belongs to the weapon in the hand, not to an ability that fires it
    const rules = from === undefined ? rulesOf(w.id, rung) : {}, { def } = strike;
    if (def.kind === 'melee' && p.follow > 0) helper.follows?.(strike);
    rules.attack?.(strike);
    rules.shape?.(strike);
    if (from === undefined && p.follow > 0) helper.rides?.(strike);
    const { mode } = strike, dmg = this.damageOf(p, def.damage * strike.boost * strike.power, isPrize(w.id) ? 'crate' : base.kind), source = from ?? SOURCE[w.id];
    const knock = def.knock * (isPrize(w.id) ? 1 : 1 + s.knock / 100);
    if (def.kind === 'melee') {
      p.swing = p.using = Math.min(0.18, def.cooldown); // a single tap also slows for the whole swing
      p.swingDir = -p.swingDir;
      // A wire hits once on the way there and once on the way back, each with half of it. Everything else counts per strike, so only the first time
      const { cut, turns } = rules, share = turns ? 0.5 : 1, hits = this.sweep(p, def, dmg * share, knock * share, source, cut ? (z) => cut(strike, z) : undefined);
      this.countUse(p, source, 1, hits ? 1 : 0);
      this.events.push({ t: 'swing', player: p.id, weapon: w.id, hits, ...(mode && { mode }) });
      rules.swung?.(strike, hits);
      turns?.(strike, dmg * share);
      if (from === undefined) this.echo(strike, dmg);
      return;
    }
    const aim = angle ?? this.assist(p, def.range!);
    // Muzzle: in front of the body, or of the hand that holds the gun
    const to = angle ?? p.face, cx = Math.cos(to), cy = Math.sin(to), mx = p.x - cy * side, my = p.y + cx * side;
    this.countUse(p, source);
    this.volley(p, def, aim, dmg, knock, mx + cx * 22, my + cy * 22, source, level, mode);
    this.events.push({ t: 'shot', x: mx + cx * 30, y: my + cy * 30, a: aim, weapon: w.id, player: p.id, ...(def.draw && { draw: p.charge }), ...(mode && { mode }) });
    if (from === undefined) this.echo(strike, dmg);
  }

  /** What the abilities of whoever has just attacked do with it */
  private echo(s: Strike, dmg: number): void {
    if (!this.replica) for (const a of s.p.abilities) rulesOf(a.id, a.tier).strikes?.(s, dmg);
  }

  /** Statistics only. The prediction on a client repeats steps, so only the server counts. */
  countUse(p: Player, source: number, tries = 0, hits = 0): void {
    if (this.replica) return;
    const row = from(p.round, source);
    row.uses++;
    row.tries += tries;
    row.hits += hits;
  }

  /** Melee hit in an arc in front of the player. Returns the number of zombies hit. */
  sweep(p: Player, def: WeaponDef, dmg: number, knock: number, source: number, cut?: (z: number) => number): number {
    // At least 1, so that blood flies the right way even without knockback
    // A wire is no blade that is swung around: trucks stop it like walls do
    const range = def.range! + PLAYER_RADIUS, half = def.arc! / 2, wire = def.cat === 'wire', luck = critOf(p, def), push = def.pull ? -def.pull : Math.max(1, knock);
    const kept = (x: number, y: number) => (wire ? !this.map.lineOfSight(p.x, p.y, x, y) : this.map.walled(p.x, p.y, x, y));
    let hits = 0;
    this.forNear(p.x, p.y, range, (i, d) => {
      const a = Math.atan2(this.zy[i]! - p.y, this.zx[i]! - p.x);
      // A swing always hits right next to the body
      if ((d > 34 && Math.abs(angleDiff(a, p.face)) > half) || kept(this.zx[i]!, this.zy[i]!)) return;
      const crit = this.rng.next() * 100 < luck;
      const target = { x: this.zx[i]!, y: this.zy[i]!, face: this.zrot[i]!, r: ZOMBIES[this.ztype[i]!]!.radius, factor: BACKSTAB.factor };
      const full = dmg * (crit ? 2 : 1) * (KITS[p.char]?.melee?.(this, p, def, target, dmg * (crit ? 2 : 1)) ?? 1) * (cut?.(i) ?? 1);
      this.hurtZombie(i, full, Math.cos(a) * push, Math.sin(a) * push, p.id, crit, false, source);
      hits++;
    });
    if (this.replica) return hits;
    for (const o of this.players) {
      const d = hypot(o.x - p.x, o.y - p.y), a = Math.atan2(o.y - p.y, o.x - p.x);
      if (!o.alive || !this.harm(p.id, o) || d > range + PLAYER_RADIUS || (d > 34 && Math.abs(angleDiff(a, p.face)) > half) || kept(o.x, o.y)) continue;
      const crit = this.rng.next() * 100 < luck;
      const full = dmg * (crit ? 2 : 1), factor = foes(o, p) ? KITS[p.char]?.melee?.(this, p, def, { x: o.x, y: o.y, face: o.face, r: PLAYER_RADIUS, factor: DUEL.stab }, full) ?? 1 : 1;
      this.strike(o, p.id, full * factor, p.x, p.y, { source, crit, knock: push });
      hits++;
    }
    const swept = (b: { x: number; y: number }) => hypot(b.x - p.x, b.y - p.y) < range + 12 && Math.abs(angleDiff(Math.atan2(b.y - p.y, b.x - p.x), p.face)) < half && !(wire && kept(b.x, b.y));
    for (const b of this.barrels) if (swept(b)) hitBarrel(b, dmg, p.id);
    for (const c of this.crates) if (swept(c)) c.hp -= dmg;
    for (const u of this.units) {
      const block = unit(u.kind).block ?? 0;
      // The closest spot of it, just outside
      const dx = Math.max(-block, Math.min(block, p.x - u.x)), dy = Math.max(-block, Math.min(block, p.y - u.y)), x = u.x + dx * 1.04, y = u.y + dy * 1.04;
      const d = hypot(x - p.x, y - p.y), reach = range + (block ? 0 : unit(u.kind).radius);
      if (d >= reach || (d > 34 && Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) >= half) || kept(x, y)) continue;
      // Walls take hits from everybody, whoever built them. Other units only from enemies, or with friendly fire on.
      if (!block && this.players[u.owner]?.team === p.team && !(this.friendlyFire && unit(u.kind).cover)) continue;
      if (!block || this.players[u.owner]?.team !== p.team || !rulesOf(p.weapons[p.active].id, rungOf(p.weapons[p.active])).gentle) hurtUnit(this, u, dmg);
      if (block) this.events.push({ t: 'chip', x, y });
    }
    // Good timing pays off: melee swats acid balls away
    this.shots = this.shots.filter((e) => {
      if (hypot(e.x - p.x, e.y - p.y) > range + 14 || Math.abs(angleDiff(Math.atan2(e.y - p.y, e.x - p.x), p.face)) > half + 0.2) return true;
      this.events.push({ t: 'splash', x: e.x, y: e.y });
      return false;
    });
    return hits;
  }

  volley(p: Player, def: WeaponDef, aim: number, dmg: number, knock: number, x: number, y: number, source: number, level = 1, mode = 0): void {
    const { apiece } = rulesOf(SOURCES[source]!, level), luck = critOf(p, def), more = def.flame || def.blast || def.cat === 'crate' ? 0 : p.stats.pierce;
    for (let n = 0; n < def.pellets!; n++) {
      const crit = this.rng.next() * 100 < luck;
      const back = (def.behind ?? 0) * n;
      this.spawnBullet(x - Math.cos(aim) * back, y - Math.sin(aim) * back, aim + (n - (def.pellets! - 1) / 2) * (def.fan ?? 0) + this.rng.range(-1, 1) * def.spread!, def.speed! * this.rng.range(0.95, 1.05), def.lob ? lobLife(this, p, aim, def) : flight(def), dmg * (crit ? 2 : 1), knock,
        def.pierce! + more, def.blast ?? 0, p.id, crit, !!def.flame, source, level, apiece ? mode + n : mode);
    }
  }

  /** Slight aim assist (8° at most) so keyboard players with 8 directions can keep up. */
  private assist(p: Player, range: number): number {
    let best = 0.14, aim = p.face;
    const reach = Math.min(range, 520);
    const consider = (x: number, y: number, d: number) => {
      const a = Math.atan2(y - p.y, x - p.x), off = Math.abs(angleDiff(a, p.face)) + d * 0.00008;
      if (off < best && this.map.lineOfSight(p.x, p.y, x, y)) { best = off; aim = a; }
    };
    this.forNear(p.x, p.y, reach, (i, d) => consider(this.zx[i]!, this.zy[i]!, d));
    for (const o of this.players) {
      const d = hypot(o.x - p.x, o.y - p.y);
      // In the arena everybody aims for themselves
      if (visible(o) && foes(o, p) && !this.arena && d <= reach) consider(o.x, o.y, d);
    }
    // Zombies come first
    if (best === 0.14) for (const c of this.crates) {
      const d = hypot(c.x - p.x, c.y - p.y);
      if (d <= reach) consider(c.x, c.y, d);
    }
    return aim;
  }

  spawnBullet(x: number, y: number, a: number, speed: number, life: number, dmg: number, knock: number, pierce: number, blast: number, owner: number, crit: boolean, flame: boolean, source: number, level = 1, mode = 0): void {
    if (this.bn >= MAX_BULLETS) return;
    const i = this.bn++;
    this.bx[i] = this.bpx[i] = x; this.by[i] = this.bpy[i] = y;
    this.bvx[i] = Math.cos(a) * speed; this.bvy[i] = Math.sin(a) * speed;
    this.blife[i] = this.bmax[i] = life; this.bdmg[i] = dmg; this.bknock[i] = knock; this.bpierce[i] = pierce;
    this.bblast[i] = blast; this.bowner[i] = owner; this.bcrit[i] = crit ? 1 : 0; this.bflame[i] = flame ? 1 : 0;
    this.bsource[i] = source; this.blevel[i] = level; this.bmode[i] = mode; this.bcount[i] = 0;
    if (!this.replica) from(this.players[owner]!.round, source).tries++;
    this.blast.fill(0, i * 4, i * 4 + 4);
  }

  /** A grenade is only prepared here and thrown when the key is released, everything else happens at once. */
  private startAbility(p: Player, slot: 0 | 1, walk: number): boolean {
    if (p.fly > 0) return false;
    // A second press that does something of its own, also while it recharges
    const { id, tier } = p.abilities[slot];
    if (KIT_RECASTS[id]?.(this, p, walk) || rulesOf(id, tier).recast?.(this, p, tier, walk)) return false;
    if (!HELD.has(id)) return this.useAbility(p, slot);
    if (abilityWait(p, slot) > 0 || p.roll > 0 || p.ram > 0 || p.vanish > 0 || ghost(p) || p.windup > 0) return false;
    p.windup = TICK;
    // A wall that is only being shown can still be called off, so a reload goes on until it is built
    return id !== 'wall';
  }

  /**
   * The key is held: a grenade gains distance, a wall shows where it would go. Letting go does it, a throw waits until a
   * dive roll is over. True if another button has just called a wall off, which is all that press does.
   */
  private stepAiming(p: Player, buttons: number, pressed: number): boolean {
    const slot = heldSlot(p), key = slot ? BTN_ABILITY2 : BTN_ABILITY1;
    if (slot < 0) { p.windup = 0; return false; }
    if (!(buttons & key)) {
      // Nothing can be built here: that costs nothing either
      if (p.abilities[slot]!.id === 'wall' && !plan(this, p).ok) { p.windup = 0; return false; }
      if (this.useAbility(p, slot as 0 | 1)) { p.windup = 0; stopReload(p); }
      return false;
    }
    // Buttons that went down together with the key do not call it off
    if (p.abilities[slot]!.id === 'wall' && pressed & ~key && !(pressed & key)) { p.windup = -1; return true; }
    p.windup = Math.min(THROW.full + TICK, p.windup + TICK);
    return false;
  }

  /** One use of an ability: it recharges, counts and teaches */
  spend(p: Player, slot: 0 | 1): void {
    const { id, tier } = p.abilities[slot], again = p.abilityCd[slot] < -1e-6;
    p.abilityCd[slot] += abilityCooldown(id, tier, p.stats.cooldown);
    this.countUse(p, SOURCE[id]);
    // Placing something anew teaches nothing: it was learnt when it was built
    if (!again) train(this, p, slot);
  }

  /** False while the ability is still recharging or another move is going on */
  private useAbility(p: Player, slot: 0 | 1): boolean {
    const { id, tier } = p.abilities[slot], pow = abilityPower(tier);
    // Nothing else during a dive roll or a ram or while invisible, and no other utility out of a dash
    if (abilityWait(p, slot) > 0 || p.roll > 0 || p.ram > 0 || p.vanish > 0 || ghost(p) || (id !== 'dash' && !slot && p.dash > 0)) return false;
    if (KIT_USABLE[id]?.(this, p) === false) return false;
    this.spend(p, slot);
    const cx = Math.cos(p.face), cy = Math.sin(p.face), { x, y } = p, rules = rulesOf(id, tier);
    if (!slot && p.stats.ambush > 0) p.ambush = AMBUSH_SECONDS;
    if (rules.use) rules.use(this, p, tier, pow);
    else switch (id) {
      case 'dash':
        p.dash = byTier(DASH.seconds, DASH.perTier, tier);
        p.invuln = Math.max(p.invuln, p.dash + 0.12);
        this.events.push({ t: 'dash', player: p.id });
        break;
      case 'roll':
        p.roll = rollTumble(tier) + ROLL.recovery;
        p.invuln = Math.max(p.invuln, byTier(ROLL.invuln, ROLL.invulnPerTier, tier));
        break;
      case 'ram':
        p.ram = byTier(RAM.seconds, RAM.perTier, tier);
        break;
      case 'blink':
        this.blink(p, byTier(BLINK.distance, BLINK.perTier, tier));
        p.invuln = Math.max(p.invuln, BLINK.invuln);
        break;
      case 'vanish':
        p.vanish = byTier(VANISH.seconds, VANISH.perTier, tier);
        p.ambush = 0; // starts when the player shows up again
        break;
      case 'knives':
        this.throwKnives(p, p.x, p.y, pow);
        break;
      case 'grenade':
        this.throwGrenade(p, p.x, p.y, windupStrength(p), pow);
        break;
      case 'mine': {
        if (this.replica) break;
        this.map.collide(p.x + cx * 38, p.y + cy * 38, 14);
        this.barrels.push({ x: this.map.ox, y: this.map.oy, hp: 12, by: p.id, keg: true });
        break;
      }
      case 'rage':
        p.rage = byTier(RAGE.seconds, RAGE.perTier, tier);
        break;
      default:
        KIT_ABILITIES[id]?.(this, p, tier, pow);
    }
    KITS[p.char]?.used?.(this, p, id, tier);
    rules.used?.(this, p, tier, pow);
    // Where it began: a jump ends somewhere else
    this.events.push({ t: 'ability', player: p.id, id, x, y, strength: id === 'grenade' ? windupStrength(p) : 0 });
    return true;
  }

  /** As far as possible in the walking direction, but never into an obstacle */
  private blink(p: Player, distance: number): void {
    const cx = Math.cos(p.dashA), cy = Math.sin(p.dashA);
    let d = distance;
    while (d > 0 && this.map.isSolid(p.x + cx * d, p.y + cy * d)) d -= 10;
    this.map.collide(p.x + cx * Math.max(0, d), p.y + cy * Math.max(0, d), PLAYER_RADIUS);
    p.x = p.px = this.map.ox;
    p.y = p.py = this.map.oy;
  }

  /** The end of being invisible */
  private appear(p: Player): void {
    p.vanish = 0;
    if (p.stats.ambush > 0) p.ambush = AMBUSH_SECONDS;
    this.events.push({ t: 'appear', player: p.id });
  }

  private throwKnives(p: Player, x: number, y: number, power: number): void {
    const dmg = this.damageOf(p, KNIVES.damage * power, 'melee');
    for (let n = 0; n < KNIVES.count; n++)
      this.spawnBullet(x + Math.cos(p.face) * 18, y + Math.sin(p.face) * 18, p.face + (n - (KNIVES.count - 1) / 2) * KNIVES.spread, KNIVES.speed, KNIVES.life, dmg, KNIVES.knock, KNIVES.pierce, 0, p.id, false, false, SOURCE.knives);
  }

  /** mode: what is special about it, see GRENADE in levels/heavy.ts */
  throwGrenade(p: Player, x: number, y: number, strength: number, power: number, a = p.face, mode = pinOf(p, strength)): void {
    const v = throwSpeed(strength) * (mode === COOKED ? COOKED_SPEED : 1);
    this.grenades.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: mode === COOKED ? COOKED_FUSE : THROW.fuse, power, owner: p.id, ...(mode && { mode }) });
  }

  /** Damage factor of an attack by player `by` against p: 0 = it cannot hurt them. */
  harm(by: number, p: Player): number {
    const o = this.players[by];
    if (!o || o === p) return 0;
    if (o.team !== p.team) return 1;
    return this.friendlyFire && !o.team ? FRIENDLY_FIRE : 0;
  }

  /** A hit by another player. Does nothing if that player cannot hurt this one. */
  strike(p: Player, by: number, dmg: number, fx: number, fy: number, blow: Blow = {}): void {
    const factor = this.harm(by, p), o = this.players[by];
    if (!factor || !o || this.replica) return;
    if (foes(p, o)) hit(this, p, o, dmg, fx, fy, blow);
    else this.hurtPlayer(p, dmg * factor, fx, fy, by);
  }

  /**
   * by: the attacking player, -1 for everything else. Hits by players respect the invulnerability but give none:
   * otherwise fast weapons would lose most of their damage, and friends could shield each other from zombies.
   * push: how hard it throws them back. most: never more than this share of the full health. seeping: burning and the like, nothing to dodge or block. Returns the damage.
   */
  hurtPlayer(p: Player, dmg: number, fx: number, fy: number, by = -1, { push = by < 0 ? 230 : FRIENDLY_KNOCK, seeping = false, most = 9 }: { push?: number; seeping?: boolean; most?: number } = {}): number {
    // The invulnerability switch of the lab does not protect its opponents
    if (!p.alive || p.invuln > 0 || (this.god && !opposes(p)) || this.phase !== 'wave') return 0;
    if (!seeping && p.stats.dodge > 0 && this.rng.next() * 100 < Math.min(DODGE_MAX, p.stats.dodge)) {
      if (by < 0) p.invuln = 0.38;
      p.round.dodged++;
      this.events.push({ t: 'dodge', player: p.id });
      return 0;
    }
    if (!seeping && p.abilities.some((a) => rulesOf(a.id, a.tier).wards?.(this, p))) {
      if (by < 0) p.invuln = 0.38;
      return 0;
    }
    const rest = (seeping ? undefined : KITS[p.char]?.hurt?.(this, p, dmg, fx, fy, by)) ?? dmg;
    if (rest <= 0) return 0;
    let real = Math.max(1, rest * armorFactor(p.stats.armor + zoneArmor(this, p)) * (p.storm > 0 || p.ram > 0 ? stormTaken(!!this.arena) : 1) * (seeping ? 1 : (swinging(p) ? SWING.taken : 1) * takenFactor(p.stats.taken) * sheltered(this, p)));
    real = Math.min(real, most * p.stats.maxHp);
    const kept = Math.min(p.dose, real);
    p.dose -= kept;
    real -= kept;
    if (this.lab && by >= 0) labDuel(this, p, by, Math.min(real, p.hp));
    p.round.taken += Math.min(real, p.hp);
    p.round.hurt++;
    p.hp -= real;
    if (by < 0 && !seeping) p.invuln = 0.38;
    const d = hypot(p.x - fx, p.y - fy) || 1;
    // Nothing pushes a ram aside. A small push of a friend does not cancel a big one
    if (!seeping && p.ram <= 0 && (by < 0 || hypot(p.kx, p.ky) <= Math.abs(push))) {
      p.kx = ((p.x - fx) / d) * push;
      p.ky = ((p.y - fy) / d) * push;
    }
    this.events.push({ t: 'hurt', player: p.id, dmg: real });
    interrupt(this, p);
    if (by < 0 && !seeping && p.stats.thorns > 0)
      this.forNear(p.x, p.y, THORNS.radius, (i) => {
        const away = Math.atan2(this.zy[i]! - p.y, this.zx[i]! - p.x);
        this.hurtZombie(i, (THORNS.damage * zombieHpScale(this.wave) * p.stats.thorns) / 100, Math.cos(away) * 60, Math.sin(away) * 60, p.id, false, false, SOURCE.thorns);
      });
    // Before the second wind: that one lasts for the whole wave
    if (p.hp <= 0 && (spare(this, p) || hearten(this, p))) return real;
    if (p.hp <= 0 && p.winds < p.stats.secondWind) {
      p.winds++;
      p.hp = p.stats.maxHp * SECOND_WIND.health;
      p.invuln = SECOND_WIND.invuln;
      this.events.push({ t: 'saved', player: p.id });
      return real;
    }
    if (p.hp <= 0) {
      p.hp = 0;
      p.alive = false;
      p.round.downs++;
      p.ram = p.vanish = p.ambush = p.form = p.fly = p.sling = p.hum = p.humT = p.charge = p.storm = p.slowmo = p.mend = p.rush = p.lifeline = p.spring = p.follow = p.dose = 0;
      p.roll = 0;
      p.windup = 0;
      p.stock = [0, 0];
      p.after = [0, 0];
      this.events.push({ t: 'down', player: p.id });
      if (this.arena) felled(this, p, by);
    }
    return real;
  }

  // ── Zombies ──────────────────────────────────────────────────────

  /** Who is near whom. Every step does it, and whoever has just loaded a game: computer players look around before the first step. */
  buildHash(): void {
    const { cellStart, cellItems, zcell, zx, zy, zn } = this;
    cellStart.fill(0);
    for (let i = 0; i < zn; i++) {
      const c = Math.min(HROWS - 1, Math.max(0, (zy[i]! / HC) | 0)) * HCOLS + Math.min(HCOLS - 1, Math.max(0, (zx[i]! / HC) | 0));
      zcell[i] = c;
      cellStart[c]!++;
    }
    // From how many to where each cell ends
    let end = 0;
    for (let c = 0; c <= HCOLS * HROWS; c++) {
      end += cellStart[c]!;
      cellStart[c] = end;
    }
    // Insert backwards, what is left in cellStart is where each cell starts
    for (let i = zn - 1; i >= 0; i--) {
      const at = --cellStart[zcell[i]!]!;
      cellItems[at] = i;
    }
  }

  /** Calls fn for every living zombie whose edge lies within the radius. */
  forNear(x: number, y: number, r: number, fn: (i: number, d: number) => void): void {
    const R = r + MAX_RADIUS, far = R * R * 1.0001;
    const c0 = Math.max(0, ((x - R) / HC) | 0), c1 = Math.min(HCOLS - 1, ((x + R) / HC) | 0);
    const r0 = Math.max(0, ((y - R) / HC) | 0), r1 = Math.min(HROWS - 1, ((y + R) / HC) | 0);
    const { cellStart, cellItems, zx, zy, zhp, zrise, ztype } = this;
    for (let cy = r0; cy <= r1; cy++) {
      // The cells of a row lie one after the other
      for (let k = cellStart[cy * HCOLS + c0]!, e = cellStart[cy * HCOLS + c1 + 1]!; k < e; k++) {
        const i = cellItems[k]!, dx = zx[i]! - x, dy = zy[i]! - y;
        // Most of a cell is out of reach, and the distance takes a root
        if (dx * dx + dy * dy > far || zhp[i]! <= 0 || zrise[i]! > 0) continue;
        const d = hypot(dx, dy);
        if (d <= r + ZOMBIES[ztype[i]!]!.radius) fn(i, d);
      }
    }
  }

  /** health: share of the usual health */
  spawnZombie(type: number, x: number, y: number, rise = 0.8, health = 1): void {
    if (this.zn >= MAX_ZOMBIES) return;
    const d = ZOMBIES[type]!, i = this.zn++;
    this.zx[i] = this.zpx[i] = x; this.zy[i] = this.zpy[i] = y;
    this.zkx[i] = this.zky[i] = 0;
    const { omen, rules } = this, elites = omen.elites + elitesOf(rules, this.wave), elite = isCommon(type) && elites > 0 && this.rng.next() * 100 < elites;
    this.zelite[i] = elite ? 1 : 0;
    const hp = d.hp * health * rules.health * (elite ? ELITE.health : 1) * (1 + omen.health / 100) * shareOf(omen, type) * toughness(type, this.wave) * (isBoss(type) ? 1 + WAVE.bossPerPlayer * (this.headcount - 1) : 1);
    this.zhp[i] = this.zmax[i] = hp;
    this.zspd[i] = d.speed * this.rng.range(1 - d.vary, 1 + d.vary) * (1 + Math.min(d.haste, this.wave * 0.01)) * (1 + (type === Z_LOOTER ? 0 : omen.speed) / 100);
    const facing = this.rng.range(-3, 3);
    // An egg would look half ripe otherwise, see ripeness()
    this.zrot[i] = type === Z_EGG ? 0 : facing;
    this.zcd[i] = this.rng.range(0.5, 2);
    this.zflash[i] = 0; this.zstun[i] = 0; this.zrise[i] = rise; this.zstate[i] = 0; this.zt[i] = 0;
    this.ztype[i] = type; this.zlos[i] = 0; this.zid[i] = this.nextId++; this.zwalk[i] = this.rng.next() * 4;
    this.zair[i] = this.zchill[i] = this.zfear[i] = this.zmark[i] = this.zmarkt[i] = this.zfly[i] = this.zwet[i] = this.zmire[i] = this.zlop[i] = 0;
    this.znext[i] = type === Z_BROOD ? BROOD.first : type === Z_DIGGER ? GRAVE.first : 0;
    this.zblows[i] = this.zraised[i] = this.zdives[i] = this.zprey[i] = 0;
    this.zburn[i] = this.zbdps[i] = this.zbown[i] = this.zbsrc[i] = this.zbgen[i] = this.zchar[i] = 0;
    if (rise > 0) this.events.push({ t: 'spawn', x, y, type });
  }

  private spawnPoint(minDist: number): { x: number; y: number } | null {
    for (let t = 0; t < 14; t++) {
      // Mostly from the edge, sometimes right out of the ground
      let x = this.rng.range(40, WORLD_W - 40), y = this.rng.range(40, WORLD_H - 40);
      if (this.rng.next() < 0.7) {
        if (this.rng.next() < WORLD_W / (WORLD_W + WORLD_H)) y = this.rng.next() < 0.5 ? this.rng.range(30, 110) : WORLD_H - this.rng.range(30, 110);
        else x = this.rng.next() < 0.5 ? this.rng.range(30, 110) : WORLD_W - this.rng.range(30, 110);
      }
      if (this.map.isSolid(x, y)) continue;
      if (this.players.some((p) => p.alive && hypot(p.x - x, p.y - y) < minDist)) continue;
      return { x, y };
    }
    return null;
  }

  /** Out of an open grave, if the field has any. Not where somebody stands close to it. */
  private climbPoint(minDist: number): { x: number; y: number } | null {
    const { exits } = this.map;
    if (!exits.length || this.rng.next() >= CLIMB) return null;
    const at = this.rng.pick(exits);
    return this.players.some((p) => p.alive && hypot(p.x - at.x, p.y - at.y) < minDist) ? null : { x: at.x, y: at.y };
  }

  private rollType(): number {
    const fresh = newcomer(this.wave, this.spawnTotal - this.toSpawn, this.spawnTotal);
    if (fresh) return fresh;
    if (this.omen.runners > 0 && this.rng.next() * 100 < this.omen.runners) return Z_RUNNER;
    const weights = ZOMBIES.map((_, i) => spawnWeight(i, this.wave));
    let r = this.rng.next() * weights.reduce((sum, x) => sum + x, 0);
    // A kind that does not come yet has no weight and is never drawn
    return Math.max(0, weights.findIndex((x) => x > 0 && (r -= x) <= 0));
  }

  private spawnStep(): void {
    const fury = furyStart(this.wave) + this.patience, calm = this.phaseT < fury;
    this.phaseT += TICK;
    if (calm && this.phaseT >= fury) this.events.push({ t: 'fury' });
    const bosses = bossesOf(this.wave), turn = bosses.length - this.bossPending;
    if (this.bossPending > 0 && this.phaseT > BOSS_ENTRY.first + BOSS_ENTRY.next * turn) {
      const at = this.spawnPoint(380);
      if (at) { this.bossPending--; this.spawnZombie(bosses[turn]!, at.x, at.y, 1.6, bossHealth(this.wave)); }
    }
    // Those who were invited come later, one after the other
    if (this.guests > 0 && this.phaseT > 6 + 8 * (this.omen.bosses - this.guests)) {
      const at = this.spawnPoint(380);
      if (at) { this.guests--; this.spawnZombie(Z_BOSS, at.x, at.y, 1.6, guestHealth(this.wave)); }
    }
    if (this.toSpawn <= 0) return;
    // Waves ebb and flow; an empty field gets reinforcements faster
    const base = (this.spawnTotal / waveSpawnSeconds(this.wave)) * early(this.rules, 'pace', this.wave) * (1 + this.omen.rush / 100);
    const surge = 1 + 0.7 * Math.sin(this.phaseT * 0.55 - 1);
    this.spawnAcc += TICK * base * surge * (this.zn < 6 * crowdOf(this.omen) ? 2.5 : 1);
    // Never more at once than fit on the field, even if there is no place for any of them
    for (let tries = 0; tries < MAX_ZOMBIES && this.spawnAcc >= 1 && this.toSpawn > 0 && this.zn < 2000; tries++) {
      this.spawnAcc--;
      const at = this.climbPoint(300) ?? this.spawnPoint(300);
      if (!at) continue;
      this.spawnZombie(this.rollType(), at.x, at.y);
      this.toSpawn--;
    }
  }

  /** Every zombie makes up its mind anew after a moment: some check where somebody was seen last, the others go anywhere. */
  private searchWay(i: number, x: number, y: number): number {
    const id = this.zid[i]!, turn = Math.floor(this.time / SEARCH.seconds + id * 0.37);
    const chance = (salt: number) => (Math.imul(Math.imul(id + 1, 73856093) ^ Math.imul(turn + salt, 19349663), 0x9e3779b1) >>> 0) / 2 ** 32;
    if (chance(0) < SEARCH.last) {
      this.map.steer(x, y);
      const dx = this.map.ox - x, dy = this.map.oy - y;
      if (hypot(dx, dy) > TILE * 0.75) return Math.atan2(dy, dx);
    }
    return chance(7919) * Math.PI * 2;
  }

  /**
   * Where somebody goes who wants to get away from this one and from every other player within reach, the closer the more. Between two of them
   * it goes sideways or stands: away from the closest alone it would turn around in every step.
   */
  private backsOff(x: number, y: number, from: { x: number; y: number }, reach: number): { x: number; y: number; stands: boolean } {
    let ax = 0, ay = 0, all = 0;
    const add = (o: { x: number; y: number }) => { const dx = x - o.x, dy = y - o.y, d = hypot(dx, dy) || 1, w = 1 / (d * d); ax += (dx / d) * w; ay += (dy / d) * w; all += w; };
    add(from);
    for (const p of this.players) if (p !== from && visible(p) && hypot(p.x - x, p.y - y) < reach) add(p);
    // At full speed as soon as one side is clearly better, and bit by bit slower where all of them are as bad
    const way = hypot(ax, ay) / all, pace = Math.min(1, way * 4) / (way || 1) / all;
    return { x: ax * pace, y: ay * pace, stands: way < 0.04 };
  }

  /** What only some kinds do on their way to somebody: go is where the others would walk, and how fast. scale: times the damage that stands in ZOMBIES */
  private ownWay(i: number, foe: Player | Unit, far: number, go: { dx: number; dy: number; sp: number }, pace: number, scale: number, dared: boolean): typeof go {
    const { zrot, zcd, zstate, zt, zlos, fury } = this, type = this.ztype[i]!, def = ZOMBIES[type]!, x = this.zx[i]!, y = this.zy[i]!;
    let { dx, dy, sp } = go;
    switch (type) {
      case Z_RUNNER: {
        if (zlos[i] !== 1 || far <= 70) break;
        // Runners zigzag
        const w = Math.sin(this.time * 5 + this.zid[i]!) * 0.7, nx = dx - dy * w, ny = dy + dx * w, l = hypot(nx, ny);
        dx = nx / l; dy = ny / l;
        break;
      }
      case Z_SPITTER: {
        if (!zlos[i]) break;
        // The more furious, the closer they come: otherwise the last one could keep away from short weapons forever
        const shy = 1 - fury;
        // Backs off for a while, not for one step whenever somebody is an inch too close
        const near = far < (zt[i]! > 0 ? SPITTER.back : SPITTER.near) * shy;
        zt[i] = near ? 1 : 0;
        if (near) { const away = this.backsOff(x, y, foe, SPITTER.back * shy); dx = away.x; dy = away.y; sp *= away.stands ? 0 : 0.8; }
        if (!near && far < SPITTER.far * shy) sp = 0;
        if (zcd[i]! <= 0 && far < 460) {
          zcd[i] = this.rng.range(2, 3);
          this.spit(x, y, Math.atan2(foe.y - y, foe.x - x), 255, def.damage * scale);
        }
        if (sp === 0) zrot[i] = Math.atan2(foe.y - y, foe.x - x);
        break;
      }
      case Z_BROOD: {
        const to = tend(this, i, foe, { x: dx, y: dy }, pace, dared, scale);
        dx = to.x; dy = to.y; sp *= to.pace;
        break;
      }
      case Z_DIGGER: sp *= stalk(this, i, foe, far, pace, def.damage * scale); break;
      case Z_BRUTE: case Z_BOSS:
        if (zstate[i] === 0 && zlos[i] === 1 && zcd[i]! <= 0 && far < 380) {
          zstate[i] = 1;
          zt[i] = type === Z_BOSS ? 0.75 : 0.6;
          zrot[i] = Math.atan2(foe.y - y, foe.x - x);
          this.events.push({ t: 'windup', x, y, r: def.radius });
        }
        if (zstate[i]! > 0) {
          zt[i]! -= TICK * pace;
          dx = Math.cos(zrot[i]!); dy = Math.sin(zrot[i]!);
          sp = zstate[i] === 1 ? 0 : 470 * pace;
          if (zt[i]! <= 0) {
            if (zstate[i] === 1) { zstate[i] = 2; zt[i] = type === Z_BOSS ? 0.7 : 0.5; }
            else {
              // Its trick: once more at once, at whoever is there now
              if (type === Z_BOSS && this.rules.trick && !this.zblows[i]) {
                this.zblows[i] = 1;
                zstate[i] = 1; zt[i] = TRICKS.box.windup;
                zrot[i] = Math.atan2(foe.y - y, foe.x - x);
                this.events.push({ t: 'windup', x, y, r: def.radius });
                break;
              }
              zstate[i] = 0;
              zcd[i] = this.rng.range(2.5, 4);
              if (type === Z_BOSS) {
                this.zblows[i] = 0;
                // The boss ends every charge with a ring of acid that leaves gaps
                const off = this.rng.next() * 6;
                for (let n = 0; n < BOSS_RING.shots; n++) this.spit(x, y, off + (n / BOSS_RING.shots) * Math.PI * 2, BOSS_RING.speed, BOSS_RING.damage * scale);
              }
            }
          }
        }
        break;
    }
    return { dx, dy, sp };
  }

  /** Zombies push each other apart: how far this one goes, in pushX and pushY */
  private crowd(i: number, x: number, y: number, radius: number): void {
    const { zx, zy, zhp, zfly, ztype, cellStart, cellItems } = this, widest = (radius + MAX_RADIUS) ** 2;
    const cell = this.zcell[i]!, cc = cell % HCOLS, cr = (cell / HCOLS) | 0, c0 = cc > 0 ? cc - 1 : 0, c1 = Math.min(cc + 1, HCOLS - 1), r1 = Math.min(cr + 1, HROWS - 1);
    let ox = 0, oy = 0;
    for (let r = cr > 0 ? cr - 1 : 0; r <= r1; r++)
      // The cells of a row lie one after the other
      for (let k = cellStart[r * HCOLS + c0]!, e = cellStart[r * HCOLS + c1 + 1]!; k < e; k++) {
        const j = cellItems[k]!, dx = x - zx[j]!, dy = y - zy[j]!, d2 = dx * dx + dy * dy;
        // Most of a cell is out of reach
        if (d2 >= widest || d2 < 1e-4 || j === i || zhp[j]! <= 0 || zfly[j]! > 0) continue;
        const rj = ZOMBIES[ztype[j]!]!.radius, min = (radius + rj) * 0.92;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2), push = ((min - d) / d) * (rj / (rj + radius)) * 0.5;
        ox += dx * push; oy += dy * push;
      }
    if (ox * ox + oy * oy > 24.9) {
      const ol = hypot(ox, oy);
      if (ol > 5) { ox *= 5 / ol; oy *= 5 / ol; }
    }
    this.pushX = ox; this.pushY = oy;
  }

  /** One loop for all of them, so what only some do and what has a loop of its own is in functions of its own: whatever is rare in here makes it slow for everybody */
  private stepZombies(): void {
    const { zx, zy, zkx, zky, zrot, zcd, zstun, zrise, zstate, ztype, zlos, zhp, zfly, zflash, zelite, zslow, zchill, zfear, zspd, zwalk, zn, map, players } = this;
    const usualDamage = zombieDamageScale(this.wave) * early(this.rules, 'damage', this.wave) * (1 + this.omen.damage / 100) * (this.arena || this.lab ? 1 : waveWrath(this.wave, this.phaseT - this.patience));
    const kf = Math.exp(-7 * TICK), bites = ZOMBIES.map((_, type) => biteOf(this.omen, type) * bossDamage(this.wave, type, this.headcount));
    const nights = this.arena ? [] : this.zones.filter((z) => z.kind === 'night');
    const lures = baits(this), dares = challenges(this), frozen = this.lab?.frozen, { fury } = this, calm = calms(this);
    let { units } = this, built = units.length, solid = solids(units);
    for (let i = 0; i < zn; i++) {
      if (zhp[i]! <= 0) continue;
      // Both end at zero: what goes on counting for nothing takes room in the state of a room
      if (zflash[i] !== 0) zflash[i] = Math.max(0, zflash[i]! - TICK);
      const below = buried(this, i);
      if (zrise[i]! > 0 && !below) { zrise[i] = Math.max(0, zrise[i]! - TICK); continue; }
      const flying = zfly[i]! > 0;
      if (frozen && !flying) { zkx[i] = zky[i] = 0; if (!below) zstate[i] = 0; continue; }
      const type = ztype[i]!, def = ZOMBIES[type]!, dmgScale = usualDamage * (zelite[i] ? ELITE.damage : 1) * bites[type]!;
      let x = zx[i]!, y = zy[i]!;
      const runs = type === Z_LOOTER, was = zlos[i] === UNSEEN && !runs, edge = was ? DAWNS : 0, blind = nights.length > 0 && nights.some((n) => hypot(n.x - x, n.y - y) < n.r + edge);
      if (!runs && blind !== was) zlos[i] = blind ? UNSEEN : 0;
      let tp: Player | Unit | null = null, td = 1e9;
      for (const p of players) {
        if (runs || blind || !visible(p)) continue;
        const dx = p.x - x, dy = p.y - y;
        // Farther than the one before, without a root
        if (dx * dx + dy * dy > td * td * 1.0001) continue;
        const d = hypot(dx, dy);
        if (d < td) { td = d; tp = p; }
      }
      if (!runs && !blind) for (const u of lures) {
        const d = hypot(u.x - x, u.y - y);
        if (d < td) { td = d; tp = u; }
      }
      // A challenge beats everything closer by
      const challenger = runs || blind ? null : lurer(this, dares, x, y);
      if (challenger) { tp = challenger; td = hypot(challenger.x - x, challenger.y - y); }
      // Slower time: walking, winding up, charging and biting
      const pace = calm.length ? paceAt(calm, x, y, fury, type) : 1;
      let vx = 0, vy = 0;
      const dazed = zstun[i]! > 0;
      if (type === Z_EGG) { hatching(this, i, pace); continue; }
      if (type === Z_BROOD && rampage(this, i, pace, def.damage * dmgScale)) continue;
      if (type === Z_DIGGER && rooted(this, i, tp, !!challenger, pace, def.damage * dmgScale)) continue;
      if (runs) {
        const to = flee(this, i, pace, Math.max(zslow[i]!, zchill[i]! > 0 ? CHILL : 0));
        if (!to) continue;
        vx = to.x; vy = to.y;
        if (vx || vy) zrot[i]! += angleDiff(Math.atan2(vy, vx), zrot[i]!) * 0.2;
        zwalk[i]! += hypot(vx, vy) * TICK * 0.075;
      }
      if (dazed) zstun[i]! -= TICK * (1 + (FURY.recover - 1) * fury);
      if (tp && !dazed) {
        if ((this.tick + i) % 10 === 0) zlos[i] = td >= 700 || !map.lineOfSight(x, y, tp.x, tp.y) ? 0 : map.way(x, y, tp.x, tp.y) ? 1 : OVER;
        let sp = zspd[i]!, tx = tp.x, ty = tp.y;
        sp += Math.max(0, FURY.speed - sp) * fury;
        sp *= 1 - Math.max(zslow[i]!, zchill[i]! > 0 ? CHILL : 0, 1 - pace);
        if (!zlos[i] || zlos[i] === OVER) { map.steer(x, y); tx = map.ox; ty = map.oy; }
        let dx = tx - x, dy = ty - y;
        const d = hypot(dx, dy) || 1;
        dx /= d; dy /= d;
        zcd[i]! -= TICK * pace;

        if (OWN_WAYS[type]) ({ dx, dy, sp } = this.ownWay(i, tp, td, { dx, dy, sp }, pace, dmgScale, challenger !== null));
        const afraid = zfear[i]! > 0;
        if (afraid) { dx = -dx; dy = -dy; }
        vx = dx * sp; vy = dy * sp;
        if (sp > 0 && zstate[i] === 0) zrot[i]! += angleDiff(Math.atan2(vy, vx), zrot[i]!) * 0.16;
        zwalk[i]! += sp * TICK * 0.075;

        const reach = def.radius + PLAYER_RADIUS + 1;
        // Units are bitten in stepUnits
        if (td < reach && !afraid && type !== Z_DIGGER && !furious(this, i) && 'char' in tp && !toothless(this, i)) this.hurtPlayer(tp, def.damage * dmgScale * pace * (zstate[i] === 2 ? 1.5 : 1) * (this.zlop[i] ? LOPPED : 1), x, y, -1, { most: mostBlow(type) });
        // Slower and slower the closer they are, so that they keep up with whoever walks away instead of standing and running in turns
        if (td < reach - HEEL.from && !afraid && zstate[i] !== 2) { const pull = Math.max(HEEL.least, 1 - (reach - HEEL.from - td) / HEEL.over); vx *= pull; vy *= pull; }
      }
      // Nobody to be seen: they look around for whoever was just there
      if (!tp && !runs && zstun[i]! <= 0) {
        const a = this.searchWay(i, x, y), sp = zspd[i]! * SEARCH.speed * (1 - Math.max(zslow[i]!, 1 - pace));
        zstate[i] = 0;
        zrot[i]! += angleDiff(a, zrot[i]!) * 0.08;
        vx = Math.cos(zrot[i]!) * sp; vy = Math.sin(zrot[i]!) * sp;
        zwalk[i]! += sp * TICK * 0.075;
      }
      // Over everybody and over what was built, only trucks and the border are in the way
      if (flying) {
        map.collide(x + zkx[i]! * TICK, y + zky[i]! * TICK, Math.min(22, def.radius));
        zx[i] = map.ox; zy[i] = map.oy;
        continue;
      }
      zkx[i]! *= kf; zky[i]! *= kf;
      x += (vx + zkx[i]!) * TICK;
      y += (vy + zky[i]!) * TICK;

      this.crowd(i, x, y, def.radius);
      x += this.pushX; y += this.pushY;
      // A bite may have been the end of one, or the beginning
      if (this.units !== units || units.length !== built) { ({ units } = this); built = units.length; solid = solids(units); }
      if (solid.length) ({ x, y } = pushOut(solid, map, x, y, def.radius));
      map.collide(x, y, Math.min(22, def.radius));
      zx[i] = map.ox;
      zy[i] = map.oy;
    }
  }

  private spit(x: number, y: number, a: number, speed: number, damage: number): void {
    this.shots.push({ id: this.nextShot++, x, y, px: x, py: y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 2.6, damage });
    this.events.push({ t: 'spit', x, y });
  }

  /** source and credit only matter for the statistics. credit: who gets the numbers, also where the attack has no owner */
  hurtZombie(i: number, dmg: number, kx: number, ky: number, owner: number, crit: boolean, flame: boolean, source: number, credit = owner): void {
    if (this.zhp[i]! <= 0 || buried(this, i)) return;
    const egg = this.ztype[i] === Z_EGG;
    if (this.replica) {
      // Blood right away; whether it really hurt is up to the server
      this.events.push({ t: 'hit', x: this.zx[i]!, y: this.zy[i]!, a: Math.atan2(ky, kx), dmg, crit, flame, ...(egg && { shell: true }) });
      return;
    }
    const def = ZOMBIES[this.ztype[i]!]!;
    const p = this.players[owner];
    if (this.zfly[i]! > 0) dmg *= inTheAir(this, i, source);
    dmg *= spotted(this, i) * exposed(this, i);
    if (p) dmg = KITS[p.char]?.deal?.(p, dmg, this.zburn[i]! > 0) ?? dmg;
    dmg *= 1 + this.zlit[i]!;
    if (flame || isFire(source)) dmg *= charred(this.zchar[i]!, this.wave);
    struck(this, i, owner, source);
    const dealt = Math.min(dmg, this.zhp[i]!);
    if (p) {
      p.damage += dealt;
      const hp = p.hp;
      if (p.alive && p.stats.lifesteal > 0 && source !== SOURCE.bats) p.hp = Math.min(p.stats.maxHp, p.hp + (dealt * p.stats.lifesteal * (this.arena ? 1 : leechShare(this.wave))) / 100);
      p.round.lifesteal += p.hp - hp;
    }
    if (p) practise(this, p, source, (dealt / this.zmax[i]!) * this.coinsOf(i) * this.headcount / pursePay(this.wave));
    const round = this.players[credit]?.round;
    if (round) countHit(round, source, dealt, crit, dealt >= this.zhp[i]!);
    const before = this.zhp[i]!;
    this.zhp[i]! -= dmg;
    if (this.ztype[i] === Z_LOOTER) spill(this, i, before);
    // The numbers of the lab are about the players, not about their opponents
    if (this.lab && !(p && opposes(p))) labHit(this, i, dealt);
    // Nobody is pushed off their way through the air
    if (!(this.zfly[i]! > 0)) { this.zkx[i]! += kx * def.push; this.zky[i]! += ky * def.push; }
    this.zflash[i] = 0.09;
    const x = this.zx[i]!, y = this.zy[i]!, a = Math.atan2(ky, kx);
    // A stab is reported right before its hit
    const plain = crit ? 1 : 0;
    noteHit(this, i, credit, dmg, flame ? 3 : this.events.at(-1)?.t === 'stab' ? 2 : plain);
    this.events.push({ t: 'hit', x, y, a, dmg, crit, flame, ...(egg && { shell: true }) });
    if (egg) crackle(this, i, before);
    if (this.zhp[i]! > 0) return;
    // Nobody gets anything for an egg but the peace
    if (egg) { this.events.push({ t: 'kill', id: this.zid[i]! & 0xffff, x, y, a, type: Z_EGG, force: hypot(kx, ky) }); return; }
    const worth = shareOf(this.omen, this.ztype[i]!);
    if (p) { p.kills++; this.reward(p, worth); if (p.alive) KITS[p.char]?.kill?.(this, p, x, y, worth); }
    for (const o of this.players) if (o.alive) KITS[o.char]?.reap?.(this, o, x, y, worth);
    mourn(this, i, owner);
    this.events.push({ t: 'kill', id: this.zid[i]! & 0xffff, x, y, a, type: this.ztype[i]!, force: hypot(kx, ky) });
    if (!this.zraised[i]) bury(this, x, y, this.ztype[i]!);
    if (this.ztype[i] === Z_BLOATER) this.fuses.push({ x, y, t: 0.4, r: 95, damage: 34 * zombieHpScale(this.wave) * 0.7 * worth, owner, hurts: true, acid: true, by: credit });
    if (isBoss(this.ztype[i]!)) { leaveTrophy(this, x, y); orphan(this, i); }
    if (!def.coins || this.zraised[i]) return;
    const n = def.coins > 10 ? 15 : 1, value = this.coinsOf(i);
    for (let c = 0; c < n; c++) this.dropCoin(x, y, value / n);
  }

  /** What a zombie is worth in coins, 0 for those that somebody has called */
  private coinsOf(i: number): number {
    const type = this.ztype[i]!;
    return this.zraised[i] ? 0 : ZOMBIES[type]!.coins * coinShare(this.headcount, this.wave) * (this.rules.coins / early(this.rules, 'count', this.wave)) * (this.zelite[i] ? ELITE.coins : 1) * shareOf(this.omen, type) * (isBoss(type) ? bossCoins(this.wave) : 1);
  }

  /** Passive effects of a kill. worth: of how many zombies */
  reward(p: Player, worth = 1): void {
    // Nothing goes back into a weapon out of a crate, and there is no reaching the own ones
    // With two guns in hand the emptier one is refilled
    const share = (n: 0 | 1) => p.ammo[n] / (capacity(p.weapons[n].id, rungOf(p.weapons[n])) || 1);
    const s = p.stats, slot = akimbo(p) && share(1) < share(0) ? 1 : p.active, size = capacity(p.weapons[slot].id, rungOf(p.weapons[slot]));
    if (s.recharge > 0) p.abilities.forEach((a, n) => { if (p.abilityCd[n]! > 0) p.abilityCd[n as 0 | 1] = Math.max(0, p.abilityCd[n]! - (abilityCooldown(a.id, a.tier, s.cooldown) * s.recharge * worth) / 100 / crowding(this, p, a.id)); });
    if (s.recharge > 0) hastenTools(p, (s.recharge * worth) / 100);
    if (!p.aside && s.refund > 0 && p.ammo[slot] < size && this.rng.next() * 100 < s.refund * worth) p.ammo[slot] = Math.min(size, p.ammo[slot] + Math.max(1, Math.round(size * REFUND)));
  }

  dropCoin(x: number, y: number, value: number): void {
    if (this.coins.length > 700) { this.coins[this.coins.length - 1]!.value += value; return; }
    const a = this.rng.next() * 6.28, s = this.rng.range(40, 150), id = this.nextCoin++, vx = Math.cos(a) * s, vy = Math.sin(a) * s;
    this.coins.push({ id, x, y, px: x, py: y, vx, vy, value, age: 0, pull: false });
    this.events.push({ t: 'drop', id, x, y, vx, vy, value });
  }

  private removeDead(): void {
    for (let i = this.zn - 1; i >= 0; i--) {
      if (this.zhp[i]! > 0) continue;
      const l = --this.zn;
      if (l === i) continue;
      for (const a of [this.zx, this.zy, this.zpx, this.zpy, this.zkx, this.zky, this.zhp, this.zmax, this.zrot, this.zspd, this.zcd,
        this.zflash, this.zstun, this.zrise, this.zstate, this.zt, this.ztype, this.zlos, this.zid, this.zwalk, this.zburn, this.zbdps, this.zbown, this.zbsrc, this.zbgen, this.zchar,
        this.zair, this.zchill, this.zfear, this.zmark, this.zmarkt, this.zmarkby, this.zmarkof, this.zfly, this.zflyby, this.zflytier, this.zelite, this.zwet, this.zmire, this.zlit, this.zlop, this.znext, this.zblows, this.zraised, this.zdives, this.zprey]) a[i] = a[l]!;
    }
  }

  // ── Projectiles and explosions ────────────────────────────────────

  private stepBullets(): void {
    for (let i = this.bn - 1; i >= 0; i--) {
      this.bpx[i] = this.bx[i]!; this.bpy[i] = this.by[i]!;
      this.blife[i]! -= TICK;
      let gone = this.blife[i]! <= 0, why: 'spent' | 'wall' | 'hit' = gone ? 'spent' : 'hit';
      const flame = this.bflame[i] === 1, blast = this.bblast[i]!;
      const def = shotDef(this.bsource[i]!, this.blevel[i]!), rules = rulesOf(SOURCES[this.bsource[i]!]!, this.blevel[i]!);
      const boomerang = !!def?.returns, bulk = rules.bulk?.(this.bmode[i]!) ?? 0, once = boomerang || bulk > 0;
      const hitR = flame ? 7 + 16 * (1 - this.blife[i]! / this.bmax[i]!) : boomerang ? def.girth ?? 20 : bulk || (def?.girth ?? 5);
      const back = boomerang && this.bmax[i]! - this.blife[i]! >= wayOut(def);
      const thrower = this.players[this.bowner[i]!];
      if (back && thrower?.alive) {
        const dx = thrower.x - this.bx[i]!, dy = thrower.y - this.by[i]!, d = hypot(dx, dy);
        // Caught
        if (d < 24) gone = true;
        else { this.bvx[i] = (dx / d) * def.speed! * 1.25; this.bvy[i] = (dy / d) * def.speed! * 1.25; }
      }
      let bounced = false;
      rules.fly?.(this, i);
      if (flame) { this.bvx[i]! *= FLAME_DRAG; this.bvy[i]! *= FLAME_DRAG; }
      const seek = seekOf(this.bsource[i]!);
      if (seek) this.home(i, seek * TICK);
      const a = Math.atan2(this.bvy[i]!, this.bvx[i]!);
      for (let step = 0; step < 2 && !gone; step++) {
        const x = (this.bx[i]! += this.bvx[i]! * TICK * 0.5), y = (this.by[i]! += this.bvy[i]! * TICK * 0.5);
        // On the way back it gets through everything
        if (this.map.stops(x, y) && !(back && thrower?.alive)) {
          // Off a wall on the way out: turn around early
          if (boomerang && !back) { this.blife[i] = this.bmax[i]! - wayOut(def); break; }
          gone = true; why = 'wall';
          if (!flame && !blast) this.events.push({ t: 'spark', x, y, a });
          if (this.isArrow(i)) this.events.push({ t: 'landed', x: x - Math.cos(a) * 8, y: y - Math.sin(a) * 8, a });
          break;
        }
        // Walls that somebody built stop everything, too
        const wall = !(back && thrower?.alive) && this.map.isBlocked(x, y) ? this.units.find((u) => unit(u.kind).block && reaches(u, x, y, 1)) : undefined;
        if (wall) {
          hurtUnit(this, wall, this.bdmg[i]!);
          if (boomerang && !back) { this.blife[i] = this.bmax[i]! - wayOut(def); break; }
          gone = true; why = 'wall';
          if (!flame && !blast) this.events.push({ t: 'spark', x, y, a });
          if (this.isArrow(i)) this.events.push({ t: 'landed', x: x - Math.cos(a) * 8, y: y - Math.sin(a) * 8, a });
          break;
        }
        if (def?.lob || rules.clears?.(this, i)) continue;
        // What flies out and back stops nowhere, and hits once on entering. What is wide does, too: a bullet remembers only the last four.
        const px = x - this.bvx[i]! * TICK * 0.5, py = y - this.bvy[i]! * TICK * 0.5, first = this.bmax[i]! - this.blife[i]! < TICK * 1.5 && !step;
        const entered = (tx: number, ty: number, r: number) => !(once || def?.enters) || first || hypot(px - tx, py - ty) > r;
        for (const b of this.barrels)
          if (b.hp > 0 && hypot(b.x - x, b.y - y) < 14 + hitR && entered(b.x, b.y, 14 + hitR)) { if (!this.replica) hitBarrel(b, this.bdmg[i]!, this.bowner[i]!); if (!flame && !once) gone = true; }
        for (const c of this.crates)
          if (c.hp > 0 && hypot(c.x - x, c.y - y) < 14 + hitR && entered(c.x, c.y, 14 + hitR)) { if (!this.replica) c.hp -= this.bdmg[i]!; if (!flame && !once) gone = true; }
        for (const u of this.units) {
          // Flames lick at it and go on
          if (unit(u.kind).block || unit(u.kind).becomes || !this.shootable(u, this.bowner[i]!) || !reaches(u, x, y, 4) || !entered(u.x, u.y, unit(u.kind).radius + 4)) continue;
          hurtUnit(this, u, this.bdmg[i]! * (flame ? 0.3 : 1));
          if (!flame && !boomerang) gone = true;
        }
        if (gone) break;
        if (this.bulletStrike(i, x, y, hitR, blast > 0)) { gone = true; break; }
        this.forNear(x, y, hitR, (z) => {
          if (gone || bounced || this.zhp[z]! <= 0 || !entered(step ? this.zx[z]! : this.zpx[z]!, step ? this.zy[z]! : this.zpy[z]!, hitR + ZOMBIES[this.ztype[z]!]!.radius)) return;
          const fresh = !this.hasHit(i);
          if (!this.firstContact(i, this.zid[z]!) && !once) return;
          if (blast) { gone = true; return; }
          if (fresh) this.countBulletHit(i);
          const dmg = this.bdmg[i]! * (this.replica ? 1 : rules.wounds?.(this, i, z) ?? 1);
          this.hurtZombie(z, dmg, Math.cos(a) * this.bknock[i]!, Math.sin(a) * this.bknock[i]!, this.bowner[i]!, this.bcrit[i] === 1, flame, this.bsource[i]!);
          if (!this.replica && rules.hit?.(this, i, z, this.zhp[z]! <= 0)) { bounced = true; return; }
          if (--this.bpierce[i]! < 0) { gone = true; return; }
          if (def?.ricochet) bounced = this.ricochet(i, x, y, def.ricochet);
        });
      }
      if (!gone) { if (def?.trail) shotTrail(this, i, def); continue; }
      if (rules.stops?.(this, i, why)) continue;
      if (this.blife[i]! <= 0 && this.isArrow(i)) this.events.push({ t: 'landed', x: this.bx[i]!, y: this.by[i]!, a });
      if (this.goOff(i, blast, def)) this.countBulletHit(i);
      rules.ends?.(this, i);
      const l = --this.bn;
      if (l !== i) {
        for (const arr of [this.bx, this.by, this.bpx, this.bpy, this.bvx, this.bvy, this.blife, this.bmax, this.bdmg, this.bknock,
          this.bpierce, this.bblast, this.bowner, this.bcrit, this.bflame, this.bsource, this.blevel, this.bmode, this.bcount]) arr[i] = arr[l]!;
        this.blast.copyWithin(i * 4, l * 4, l * 4 + 4);
      }
    }
  }

  /** What bullet i does where its way ends, if it is one that bursts or explodes. True if it hurt a zombie. */
  private goOff(i: number, blast: number, def: WeaponDef | undefined): boolean {
    if (def?.burst) return burstShot(this, i, def);
    return !!blast && this.explode(this.bx[i]!, this.by[i]!, blast, this.bdmg[i]!, this.bowner[i]!, false, this.bsource[i]!);
  }

  /** Whether bullet i does something where its way ends whatever happens on it: it goes off, comes down or sticks in the ground. For the picture: the others are just gone. */
  lands(i: number): boolean {
    const def = shotDef(this.bsource[i]!, this.blevel[i]!);
    return this.bblast[i]! > 0 || !!def && (!!def.burst || !!def.lob || def.cat === 'bow');
  }

  private isArrow(i: number): boolean {
    const rules = rulesOf(SOURCES[this.bsource[i]!]!, this.blevel[i]!);
    return (WEAPONS as Partial<Record<string, WeaponDef>>)[SOURCES[this.bsource[i]!]!]?.cat === 'bow' && !rules.clears?.(this, i) && !rules.dry?.(this, i);
  }

  /** Turns bullet i by at most `turn` towards the zombie or enemy that is closest to its way. Also how clients replay it. */
  private home(i: number, turn: number): void {
    const x = this.bx[i]!, y = this.by[i]!, vx = this.bvx[i]!, vy = this.bvy[i]!, a = Math.atan2(vy, vx);
    let best: number = SEEK.cone, off = 0, most = turn;
    const consider = (tx: number, ty: number, d: number, limit: number) => {
      const to = angleDiff(Math.atan2(ty - y, tx - x), a), score = Math.abs(to) + d * 0.002;
      if (Math.abs(to) < SEEK.cone && score < best) { best = score; off = to; most = limit; }
    };
    this.forNear(x, y, SEEK.range, (z, d) => {
      if (this.zhp[z]! <= 0 || this.zrise[z]! > 0 || this.blast.subarray(i * 4, i * 4 + 4).includes(this.zid[z]!)) return;
      consider(this.zx[z]!, this.zy[z]!, d, turn);
    });
    const owner = this.players[this.bowner[i]!]!;
    for (const o of this.players) {
      const d = hypot(o.x - x, o.y - y);
      if (visible(o) && foes(o, owner) && d <= SEEK.range + PLAYER_RADIUS) consider(o.x, o.y, d, turn * DUEL.seek);
    }
    if (!off) return;
    const by = Math.max(-most, Math.min(most, off)), cos = Math.cos(by), sin = Math.sin(by);
    this.bvx[i] = vx * cos - vy * sin;
    this.bvy[i] = vx * sin + vy * cos;
  }

  /** Turns bullet i towards the closest zombie it has not met yet. False if there is none. */
  ricochet(i: number, x: number, y: number, range: number): boolean {
    const o = i * 4;
    let best = -1, near = range;
    this.forNear(x, y, range, (z, d) => {
      const id = this.zid[z]!;
      if (d >= near || this.blast[o] === id || this.blast[o + 1] === id || this.blast[o + 2] === id || this.blast[o + 3] === id || !this.map.lineOfSight(x, y, this.zx[z]!, this.zy[z]!)) return;
      best = z; near = d;
    });
    if (best < 0) return false;
    const a = Math.atan2(this.zy[best]! - y, this.zx[best]! - x), v = hypot(this.bvx[i]!, this.bvy[i]!);
    this.bvx[i] = Math.cos(a) * v; this.bvy[i] = Math.sin(a) * v;
    this.blife[i] = Math.max(this.blife[i]!, (near + 20) / v);
    return true;
  }

  /** Cover stops everybody's bullets, other units only those of an enemy */
  private shootable(u: Unit, by: number): boolean {
    return unit(u.kind).cover || this.players[by]?.team !== this.players[u.owner]?.team;
  }

  /** Bullet i has just met this one: the id of a zombie, or -(player + 1) */
  metBy(i: number, id: number): boolean {
    for (let k = i * 4; k < i * 4 + 4; k++) if (this.blast[k] === id) return true;
    return false;
  }
  /** Bullet i has already met a zombie */
  hasHit(i: number): boolean {
    for (let k = i * 4; k < i * 4 + 4; k++) if (this.blast[k]! > 0) return true;
    return false;
  }
  private countBulletHit(i: number): void {
    if (!this.replica) from(this.players[this.bowner[i]!]!.round, this.bsource[i]!).hits++;
  }

  /** Bullet i may hit everybody once more */
  forget(i: number): void { this.blast.fill(0, i * 4, i * 4 + 4); }

  /** Id of whoever bullet i has met last, or of the one before. Players count as -(id + 1), 0 = nobody. */
  lastMet(i: number, before = 0): number { return this.blast[i * 4 + before]!; }
  /** Bullet i has had this zombie already */
  meet(i: number, id: number): void { this.firstContact(i, id); }

  /** Remembers who bullet i has hit, so that it hits everybody only once. Players count as -(id + 1). */
  private firstContact(i: number, id: number): boolean {
    const o = i * 4;
    if (this.blast[o] === id || this.blast[o + 1] === id || this.blast[o + 2] === id || this.blast[o + 3] === id) return false;
    this.blast.copyWithin(o + 1, o, o + 3);
    this.blast[o] = id;
    return true;
  }

  /** A bullet against other players: friendly fire and the opponents of the lab. True if it is used up. */
  private bulletStrike(i: number, x: number, y: number, r: number, explosive: boolean): boolean {
    const owner = this.bowner[i]!;
    for (const p of this.players) {
      if (!p.alive || p.dash > 0 || hopping(p) || !this.harm(owner, p) || hypot(p.x - x, p.y - y) >= PLAYER_RADIUS + r || !this.firstContact(i, -(p.id + 1))) continue;
      if (explosive) return true;
      if (this.bflame[i] && KITS[p.char]?.fireproof !== undefined) continue;
      this.strike(p, owner, this.bdmg[i]!, x - this.bvx[i]! * 0.1, y - this.bvy[i]! * 0.1, { source: this.bsource[i]!, crit: this.bcrit[i] === 1, knock: this.bknock[i]! });
      if (foes(p, this.players[owner]!)) this.countBulletHit(i);
      if (foes(p, this.players[owner]!)) rulesOf(SOURCES[this.bsource[i]!]!, this.blevel[i]!).meets?.(this, i, p);
      if (--this.bpierce[i]! < 0) return true;
    }
    return false;
  }

  /** True if it hurt a zombie */
  explode(x: number, y: number, r: number, dmg: number, owner: number, hurts: boolean, source: number, acid = false, credit = owner): boolean {
    if (this.replica) return false;
    this.events.push({ t: 'explosion', x, y, r, acid });
    if (this.map.tips.length) topple(this, x, y, r, owner, credit);
    let hit = false;
    this.forNear(x, y, r, (i, d) => {
      hit = true;
      const a = Math.atan2(this.zy[i]! - y, this.zx[i]! - x), f = 1 - 0.5 * Math.min(1, d / r);
      this.hurtZombie(i, dmg * f, Math.cos(a) * 520 * f, Math.sin(a) * 520 * f, owner, false, false, source, credit);
    });
    for (const b of this.barrels) if (hypot(b.x - x, b.y - y) < r + 10) hitBarrel(b, b.hp, credit);
    for (const c of this.crates) if (hypot(c.x - x, c.y - y) < r + 10) c.hp = 0;
    // Barrels and bloaters tear at everything, grenades only at cover and at the units of an enemy
    for (const u of this.units) if (hypot(u.x - x, u.y - y) < r + unit(u.kind).radius && (hurts || this.shootable(u, owner))) hurtUnit(this, u, dmg);
    for (const p of this.players) {
      const d = hypot(p.x - x, p.y - y);
      if (d >= r + 4) continue;
      // Barrels and bloaters hurt everybody alike, grenades and rockets only those their owner can hurt
      const proof = KITS[p.char]?.fireproof;
      const f = 1 - 0.5 * Math.min(1, d / r);
      if (hurts && this.arena && this.players[credit] && credit !== p.id) this.arena.hits[p.id] = { by: credit, at: this.arena.t };
      if (hurts) { this.hurtPlayer(p, 16 * zombieDamageScale(this.wave, !!this.arena) * (acid ? biteOf(this.omen, Z_BLOATER) : 1) * (proof ?? 1), x, y, -1, { most: MOST_BLOW.blast }); continue; }
      if (proof === undefined) this.strike(p, owner, dmg * f, x, y, { source, knock: 520 * f });
    }
    return hit;
  }

  private stepFuses(): void {
    this.barrels = this.barrels.filter((b) => {
      if (b.hp > 0) return true;
      this.fuses.push({ x: b.x, y: b.y, t: 0.09, r: 135, damage: 60 * zombieHpScale(this.wave), owner: -1, hurts: true, acid: false, by: b.by, keg: b.keg, kind: b.kind });
      return false;
    });
    const due: Fuse[] = [];
    this.fuses = this.fuses.filter((f) => {
      f.t -= TICK;
      if (f.t > 0) return true;
      due.push(f);
      return false;
    });
    for (const f of due) if (!goesOff(this, f)) this.explode(f.x, f.y, f.r, f.damage, f.owner, f.hurts, f.acid ? SOURCE.bloater : f.keg ? SOURCE.mine : SOURCE.barrel, f.acid, f.by);
  }

  private stepShots(): void {
    const calm = calms(this), { fury } = this;
    this.shots = this.shots.filter((s) => {
      s.px = s.x; s.py = s.y;
      const dt = TICK * (calm.length ? paceAt(calm, s.x, s.y, fury) : 1);
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.life -= dt;
      let gone = s.life <= 0 || this.map.stops(s.x, s.y);
      for (const p of this.players)
        if (!gone && p.alive && hypot(p.x - s.x, p.y - s.y) < PLAYER_RADIUS + 7) {
          // Passes through a dash and through the invulnerable start of a dive roll
          if (p.dash > 0 || hopping(p) || (p.roll > 0 && p.invuln > 0)) continue;
          this.hurtPlayer(p, s.damage, s.x - s.vx * 0.1, s.y - s.vy * 0.1);
          gone = true;
        }
      for (const u of this.units) if (!gone && unit(u.kind).solid && reaches(u, s.x, s.y, 7)) { hurtUnit(this, u, s.damage); gone = true; }
      if (gone) this.events.push({ t: 'splash', x: s.x, y: s.y });
      return !gone;
    });
  }

  private stepGrenades(): void {
    this.grenades = this.grenades.filter((g) => {
      g.px = g.x; g.py = g.y;
      g.t -= TICK;
      const nx = g.x + g.vx * TICK, ny = g.y + g.vy * TICK;
      const stops = (x: number, y: number) => this.map.stops(x, y) || this.map.isBlocked(x, y);
      if (stops(nx, g.y)) g.vx *= -0.5; else g.x = nx;
      if (stops(g.x, ny)) g.vy *= -0.5; else g.y = ny;
      g.vx *= THROW.drag; g.vy *= THROW.drag;
      if (g.t > 1e-6) return true;
      const tier = this.players[g.owner]!.abilities.find((a) => a.id === 'grenade')?.tier ?? 1;
      return rulesOf('grenade', tier).bursts!(this, g, tier);
    });
  }

  // ── Shop ─────────────────────────────────────────────────────────

  openShop(): void {
    const left = onTheWay(this);
    this.coins = [];
    this.bn = 0;
    this.grenades = [];
    this.phase = 'shop';
    endClaim(this);
    endCrates(this);
    const feats = judge(this);
    for (const p of this.players) {
      if (p.gone) continue;
      const before = p.money;
      p.money = Math.floor(p.money + (this.arena ? roundGold(this, p) : left + waveBonus(this.wave)) * (1 + p.stats.greed / 100));
      p.round.coins += p.money - before;
      settle(this, p, feats[p.id]!);
      closeRound(p);
      // The fallen return with half their health
      if (!p.alive) { p.alive = true; p.hp = p.stats.maxHp * 0.5; p.invuln = 1; }
      if (this.arena) p.hp = p.stats.maxHp;
      p.rerolls = 0;
      p.medkits = 0;
      p.ready = false;
    }
    if (this.isLast) {
      this.endless = true;
      this.phase = 'goal';
      this.events.push({ t: 'goal' });
      return;
    }
    this.fillShop();
  }
  /** Only when everybody's items of the last wave are gone */
  private fillShop(): void {
    this.phase = 'shop';
    if (this.movesAfter(this.wave)) moveOn(this);
    for (const p of this.players) if (!p.gone) this.rollOffers(p);
    this.events.push({ t: 'shop' });
  }

  /** Whether the wave after this one is on another field */
  movesAfter(wave: number): boolean {
    if (this.arena || this.lab) return false;
    return this.fields === 'new' || (this.fields === 'boss' && isBossWave(wave));
  }

  themeOf(wave: number): ThemeId { return this.theme === 'mixed' ? themeAt(this.tour, wave, this.fields) : this.theme; }

  /** The goal comes after this wave. Computer players among themselves have none. */
  get isLast(): boolean {
    return this.wave === GOAL && !this.endless && !this.arena && !this.lab && this.players.some((p) => !p.gone && !p.cpu);
  }
  /** On from the goal without an end, first into the shop */
  goOn(): void {
    if (this.phase === 'goal') this.fillShop();
  }
  /** The run ends at the goal. Nobody has fallen, so there is no event, and the round is closed already. */
  stop(): void {
    if (this.phase === 'goal') this.phase = 'over';
  }

  medkitPrice(p: Player): number {
    return Math.round(MEDKIT.price * priceScale(this.wave) * (1 + MEDKIT.more * p.medkits));
  }
  rerollPrice(p: Player): number {
    return Math.round((REROLL.base + REROLL.perWave * this.wave) * (1 + REROLL.more * p.rerolls) * rerollFactor(p.stats.reroll));
  }

  /** New offers for all places but those that are locked: weapons first, then items */
  private rollOffers(p: Player): void {
    this.settleLocks(p);
    const places: (Offer | undefined)[] = p.offers.map((o) => (o.locked ? o : undefined)), kept = places.filter((o) => o !== undefined);
    const odd = kept.some((o) => o.kind === 'item' && isOdd(o.id)), weights = rarityWeights(this.wave, p.stats.luck), used = new Set<string>(kept.map((o) => o.id));
    // With a locked one with a catch there is a place more
    const all = OFFERS + (odd ? 1 : 0), second = this.rng.next() < SECOND_ARM;
    for (let n = 0; n < all; n++) places[n] ??= (n === 0 || (n === 1 && second) ? this.newWeapon(p, weights, used) : undefined) ?? this.newItem(p, weights, used);
    p.offers = places.filter((o) => o !== undefined);
    if (!odd) this.oddOffer(p, weights);
  }
  /** Around the price it should have in this wave */
  private priced(price: number): number { return Math.round(price * priceScale(this.wave) * this.rng.range(0.92, 1.08)); }
  private rarity(weights: readonly number[]): Rarity {
    let roll = this.rng.next() * weights.reduce((a, b) => a + b, 0), rarity = 0;
    while (rarity < 3 && (roll -= weights[rarity]!) > 0) rarity++;
    return rarity as Rarity;
  }
  /** One of these, as rare as it is drawn. Not every rarity has something for everybody, then another one is drawn. */
  private pickRare<T extends string>(all: readonly T[], rarityOf: (id: T) => Rarity, weights: readonly number[]): T | undefined {
    for (let tries = 0; tries < 40 && all.length; tries++) {
      const rarity = this.rarity(weights), some = all.filter((id) => rarityOf(id) === rarity);
      if (some.length) return this.rng.pick(some);
    }
    return all.length ? this.rng.pick(all) : undefined;
  }
  private newWeapon(p: Player, weights: readonly number[], used: Set<string>): Offer | undefined {
    const all = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !used.has(id) && helps(p, { kind: 'weapon', id }) && !(this.arena && ARENA.without.includes(id)));
    const id = this.pickRare(all, (w) => weapon(w).rarity, weights), tier = arrivalTier(this.wave);
    if (!id) return undefined;
    used.add(id);
    return { kind: 'weapon', id, ...climber(drawForm(id, tier, this.rng)), rarity: weapon(id).rarity, price: this.priced(weapon(id).price * ARRIVAL.price[tier - 1]!), sold: false };
  }
  private newItem(p: Player, weights: readonly number[], used: Set<string>): Offer | undefined {
    const all = (Object.keys(ITEMS) as ItemId[]).filter((id) => !used.has(id) && !isOdd(id) && !(this.arena && ARENA.without.includes(id))
      // A second endless supply would do nothing
      && !(p.stats.endless > 0 && 'endless' in item(id).mods)
      && kindles(p, id));
    const id = this.pickRare(all, (i) => item(i).rarity, weights);
    if (!id) return undefined;
    used.add(id);
    return { kind: 'item', id, rarity: item(id).rarity, price: this.priced(item(id).price), sold: false };
  }

  /** A locked offer that does not help any more gives its place back */
  private settleLocks(p: Player): void {
    for (const o of p.offers) if (o.locked && (o.sold || !helps(p, o))) delete o.locked;
  }

  /** Keeps an offer for later, or lets it go again */
  lock(pid: number, index: number, on: boolean): boolean {
    const p = this.players[pid], o = p?.offers[index];
    if (this.phase !== 'shop' || !p || !o || p.ready || o.sold || !helps(p, o)) return false;
    if (!on) delete o.locked;
    else o.locked = true;
    return true;
  }
  /** Nothing would be different: every offer is locked */
  allLocked(p: Player): boolean { return p.offers.length > 0 && p.offers.every((o) => o.locked); }

  /** Now and then something with a catch comes on top, see omens.ts */
  private oddOffer(p: Player, weights: readonly number[]): void {
    if (this.rng.next() >= ODD_OFFER) return;
    const rarity = this.rarity(weights), ids = (Object.keys(ITEMS) as ItemId[]).filter((id) => isOdd(id) && item(id).rarity === rarity && !(this.arena && ARENA.without.includes(id)) && !tooMuch(this, id));
    if (!ids.length) return;
    const id = this.rng.pick(ids);
    p.offers.push({ kind: 'item', id, rarity, price: this.priced(item(id).price), sold: false });
  }

  /** Buys an offer. slot picks the place for weapons: what was there is gone, with its level and its experience. */
  buy(pid: number, index: number, slot: 0 | 1 = 0): boolean {
    const p = this.players[pid], o = p?.offers[index];
    const ok = this.phase === 'shop' && !!p && !!o && !p.ready && !o.sold && p.money >= o.price && helps(p, o) && !(o.kind === 'item' && tooMuch(this, o.id)) && this.apply(p, o, slot);
    if (ok) {
      p!.money -= o!.price;
      o!.sold = true;
      this.settleLocks(p!);
    }
    this.events.push({ t: 'buy', player: pid, ok });
    return ok;
  }

  /** Buys the next level of something somebody carries. rung: which one, where a weapon has two forms to choose from. Without it that is refused, because it stays. */
  levelUp(pid: number, place: Place, rung?: number): boolean {
    const p = this.players[pid], able = this.phase === 'shop' && !!p && PLACES.includes(place) && !p.ready && canLevel(this, p, place);
    const all = able && place < 2 ? nextForms(p.weapons[place as 0 | 1]) : [], next = rung ?? (all.length === 1 ? all[0]! : -1), ok = able && (place > 1 || all.includes(next));
    if (ok) {
      p!.money -= levelPrice(this, gearAt(p!, place));
      if (place < 2) { takeForm(p!.weapons[place as 0 | 1], next); this.fillWeapons(p!); }
      else p!.abilities[(place - 2) as 0 | 1].tier++;
    }
    this.events.push({ t: 'buy', player: pid, ok });
    return ok;
  }

  /** Buys first aid, as often as there is money for it. Every round in the arena begins with full health, so there is none. */
  heal(pid: number): boolean {
    const p = this.players[pid];
    const ok = this.phase === 'shop' && !this.arena && !!p && !p.ready && p.hp < p.stats.maxHp && p.money >= this.medkitPrice(p);
    if (ok) {
      p!.money -= this.medkitPrice(p!);
      p!.medkits++;
      const hp = p!.hp;
      p!.hp = Math.min(p!.stats.maxHp, hp + p!.stats.maxHp * medkitShare(p!.char));
      // The wave is over, but this is where the player looks at its numbers
      p!.last.medkit += p!.hp - hp;
      p!.total.medkit += p!.hp - hp;
    }
    this.events.push({ t: 'buy', player: pid, ok });
    return ok;
  }

  private apply(p: Player, o: Offer, slot: 0 | 1): boolean {
    if (o.kind === 'item') { this.giveItem(p, o.id); p.money += payout(item(o.id).coins ?? 0, this.wave); return true; }
    const at = fits(p.char, slot, o.id) ? slot : slot ? 0 : 1;
    p.weapons[at] = { id: o.id, ...climber(rungOf(o)) };
    p.used[at] = 0;
    this.fillWeapons(p);
    return true;
  }

  giveItem(p: Player, id: ItemId): void {
    p.items[id] = (p.items[id] ?? 0) + 1;
    const d = item(id);
    if (d.next || d.nextWave || d.wins) p.fresh[id] = (p.fresh[id] ?? 0) + 1;
    this.change(p, d.mods);
    if (d.next) this.change(p, d.next);
    // There are no waves in the lab, so it works at once
    if (this.lab) this.omen = gather(this);
  }

  /** More or less of some stats. Health that is new is there at once. */
  change(p: Player, mods: Partial<Stats>, times = 1): void {
    const before = p.stats.maxHp;
    addMods(p.stats, mods, times);
    if (p.stats.maxHp !== before) p.hp = Math.min(p.stats.maxHp, Math.max(1, p.hp + Math.max(0, p.stats.maxHp - before)));
  }

  reroll(pid: number): boolean {
    const p = this.players[pid];
    const ok = this.phase === 'shop' && !!p && !p.ready && !this.allLocked(p) && p.money >= this.rerollPrice(p);
    if (ok) {
      p!.money -= this.rerollPrice(p!);
      p!.rerolls++;
      this.rollOffers(p!);
    }
    this.events.push({ t: 'buy', player: pid, ok });
    return ok;
  }

  setReady(pid: number, ready: boolean): void {
    const p = this.players[pid];
    if (this.phase !== 'shop' || !p) return;
    p.ready = ready;
    this.startIfReady();
  }

  private startIfReady(): void {
    if (this.phase === 'shop' && this.headcount > 0 && this.players.every((p) => p.ready || p.gone)) this.startWave();
  }

  // ── Online client ────────────────────────────────────────────────

  /** Applies one input to an own player. With replay = true only the movement state changes, without effects. */
  predict(pid: number, input: PlayerInput, replay: boolean): void {
    const p = this.players[pid]!;
    if (!p.alive) return;
    const { swing, swingDir } = p, ev = this.events.length, bullets = this.bn, grenades = this.grenades.length;
    this.stepPlayer(p, input);
    if (!replay) return;
    p.swing = swing;
    p.swingDir = swingDir;
    this.events.length = ev;
    this.bn = bullets;
    this.grenades.length = grenades;
  }

  /** Moves everything that is only decoration on a client. */
  stepReplica(own: ReadonlySet<number>): void {
    this.tick++;
    this.time += TICK;
    this.buildHash();
    this.map.setBlocked(walls(this.units));
    for (const p of this.players) if (!own.has(p.id)) p.swing -= TICK;
    this.stepBullets();
    this.stepGrenades();
    stepCoins(this);
  }

  /** The attack of somebody else, as far as it shows */
  private shown(p: Player, w: Held, mode = 0, draw = 1): Strike {
    const strike: Strike = { sim: this, p, slot: p.weapons[1].id === w.id ? 1 : 0, id: w.id, tier: rungOf(w), def: { ...drawnAt(weaponOf(w), draw) }, boost: 1, power: 1, mode, left: 0 };
    rulesOf(w.id, rungOf(w)).shape?.(strike);
    if (p.follow > 0) rulesOf(p.abilities[0].id, p.abilities[0].tier).rides?.(strike);
    return strike;
  }

  /** Shows an action the server reported for somebody else's player or a turret. */
  replayEvent(e: GameEvent): void {
    switch (e.t) {
      case 'shot': {
        // Towers and the raised shoot what level I does
        const p = this.players[e.player] ?? this.players[0]!;
        if (e.mode === STORMING) {
          const { id, tier } = p.abilities[1], def = weaponAt(e.weapon, 1);
          this.volley(p, def, e.a, 0, def.knock, e.x, e.y, SOURCE.storm, id === 'storm' ? tier : 1, e.mode);
          break;
        }
        const own = this.players[e.player]?.weapons.find((w) => w.id === e.weapon) ?? { id: e.weapon, tier: 1 }, lvl = rungOf(own), { def } = this.shown(p, own, e.mode, e.draw);
        this.volley(p, def, e.a, def.damage * levelPower(e.weapon, lvl), def.knock, e.x, e.y, SOURCE[e.weapon], lvl, e.mode);
        break;
      }
      case 'swing': {
        const p = this.players[e.player]!, own = p.weapons.find((w) => w.id === e.weapon) ?? { id: e.weapon, tier: 1 }, strike = this.shown(p, own, e.mode), { def } = strike;
        p.swing = Math.min(0.18, def.cooldown);
        p.swingDir = -p.swingDir;
        const rules = rulesOf(e.weapon, rungOf(own));
        if (e.hits) this.sweep(p, def, def.damage * (rules.turns ? 0.5 : 1), def.knock, SOURCE[e.weapon]);
        rules.swung?.(strike, e.hits);
        break;
      }
      case 'ability': {
        const p = this.players[e.player]!;
        if (e.id === 'grenade') this.throwGrenade(p, e.x, e.y, e.strength, 1);
        if (e.id === 'knives') this.throwKnives(p, e.x, e.y, 1);
        break;
      }
      case 'form': replayOf(e.of)?.(this, e); break;
      case 'drop': this.coins.push({ id: e.id, x: e.x, y: e.y, px: e.x, py: e.y, vx: e.vx, vy: e.vy, value: e.value, age: 0, pull: false }); break;
      case 'coin': {
        const i = this.coins.findIndex((c) => c.id === e.id);
        if (i >= 0) this.coins.splice(i, 1);
        break;
      }
    }
  }
}

/** The numbers of the wave are complete: they become the last round and part of the run. */
function closeRound(p: Player): void {
  addTally(p.total, p.round);
  p.last = p.round;
  p.round = newTally();
}

function hitBarrel(b: Barrel, dmg: number, by: number): void {
  b.hp -= dmg;
  if (!b.keg) b.by = by;
}

/** What a stunned player does */
const STILL: PlayerInput = { mx: 0, my: 0, buttons: 0 };

/** Seconds until an ability can be used, not counting what crowding() adds. abilityCd counts until everything it can save up is back. */
export function abilityWait(p: Player, slot: 0 | 1): number {
  const { id, tier } = p.abilities[slot];
  const wait = p.abilityCd[slot] - (stockOf(id, tier) - 1) * abilityCooldown(id, tier, p.stats.cooldown);
  // Nobody gets adrenaline twice in a row, so its key has to wait as well
  const calm = id !== 'adrenaline' ? 0 : p.rush > 0 ? p.rush + ADRENALINE.rest : -p.rush;
  return Math.max(calm, wait) > 1e-6 ? Math.max(calm, wait) : 0;
}
/** How many uses are ready */
export function abilityStock(p: Player, slot: 0 | 1): number {
  const { id, tier } = p.abilities[slot];
  return Math.max(0, stockOf(id, tier) - Math.ceil(p.abilityCd[slot] / abilityCooldown(id, tier, p.stats.cooldown) - 1e-6));
}
/** Abilities that wait for their key to be let go */
const HELD: ReadonlySet<AbilityId> = new Set<AbilityId>(['grenade', 'wall']);
/** Place of the ability that is being aimed while p.windup > 0, -1 for none */
export function heldSlot(p: Player): number {
  const down = p.abilities.findIndex((a, n) => HELD.has(a.id) && p.buttons & (n ? BTN_ABILITY2 : BTN_ABILITY1));
  return down >= 0 ? down : p.abilities.findIndex((a) => HELD.has(a.id));
}
/** Strength of the throw being prepared, 0 for a tap. The first tick is the press itself. */
export const windupStrength = (p: Player): number => Math.min(1, Math.max(0, p.windup - TICK) / THROW.full);

/** The buttons whose place holds a shield or a tool: they do that instead of attacking */
const otherButtons = (p: Player): number => {
  const other = (slot: 0 | 1) => ['shield', 'tool'].includes(weapon(p.weapons[slot].id).kind);
  return (other(0) ? BTN_PRIMARY : 0) | (other(1) ? BTN_SECONDARY : 0);
};

/** In the middle of a dash, dive roll, ram or hop: no attacks, no reloading */
export const moving = (p: Player): boolean => p.dash > 0 || p.roll > 0 || p.ram > 0 || hopping(p);
export const canFire = (p: Player): boolean => !moving(p) && p.vanish <= 0 && p.storm <= 0 && p.mend <= 0 && !ghost(p);
/** The weapon whose button counts: the one pressed last, then the one in hand. -1 if none is held. */
function wantedSlot(p: Player, all: number, fresh: number): 0 | 1 | -1 {
  // A shield or a tool never takes the place of the weapon in hand
  const others = otherButtons(p), buttons = all & ~others, pressed = fresh & ~others;
  if (pressed & BTN_PRIMARY) return 0;
  if (pressed & BTN_SECONDARY) return 1;
  if (buttons & (p.active ? BTN_SECONDARY : BTN_PRIMARY)) return p.active;
  if (buttons & BTN_PRIMARY) return 0;
  return buttons & BTN_SECONDARY ? 1 : -1;
}
/** Zombies and computer opponents can see this player */
export const visible = (p: Player): boolean => p.alive && p.vanish <= 0;

/** Fires both weapons at once */
export const akimbo = (p: Player): boolean => !p.aside && !!KITS[p.char]?.akimbo;
/** Each slot refills for itself: with two guns at once, and with tools, which do so all the time */
const apart = (p: Player): boolean => akimbo(p) || isTool(p, 0) || isTool(p, 1);
/** Where the reload of a weapon slot is kept */
export const timerOf = (p: Player, slot: 0 | 1): 'reload' | 'reload2' => (slot && apart(p) ? 'reload2' : 'reload');
/** Seconds left of the reload step of a weapon, 0 = not reloading */
export const reloadOf = (p: Player, slot: 0 | 1): number => (apart(p) || slot === p.active ? p[timerOf(p, slot)] : 0);
/** Breaks off reloading. Tools go on refilling whatever their owner does. */
function stopReload(p: Player): void {
  for (const slot of [0, 1] as const) if (!isTool(p, slot)) p[timerOf(p, slot)] = 0;
}
/** Shots a slot holds when full, 0 where there is nothing to reload: melee, a weapon that never runs empty, or tools, which do that themselves */
const supply = (p: Player, slot: 0 | 1): number => ((p.stats.endless > 0 && !p.aside) || isTool(p, slot) ? 0 : capacity(p.weapons[slot].id, rungOf(p.weapons[slot])));
const BOTH = BTN_PRIMARY | BTN_SECONDARY;
/** How much what is being used slows down */
function handling(p: Player, buttons: number): number {
  const held = akimbo(p) ? buttons & BOTH : 0, move = (n: 0 | 1) => (rulesOf(p.weapons[n].id, rungOf(p.weapons[n])).brisk?.(p, n) ? 1 : weaponOf(p.weapons[n]).move);
  if (held === BOTH) return move(0) * move(1) * AKIMBO.move;
  return move(held === BTN_SECONDARY ? 1 : p.active);
}

/** Seconds between two attacks with the weapon in this slot */
const cooldownOf = (p: Player, slot: 0 | 1, rage: number): number => {
  const w = p.weapons[slot];
  const own = isPrize(w.id) ? 1 : attackRate(p.stats.attackSpeed) * (KITS[p.char]?.haste?.(p) ?? 1);
  return Math.max(MIN_COOLDOWN, weaponOf(w).cooldown / (own * (rulesOf(w.id, rungOf(w)).rate?.(p, slot) ?? 1) * (1 + 0.4 * rage) * rushRate(p)));
};
/** Percent of critical hits. Those out of crates do not know who holds them. */
const critOf = (p: Player, def: WeaponDef): number => def.sure ? 100 : def.cat === 'crate' ? 0 : p.stats.crit;
/** How fast the guns push their owner backwards right now. Read off the running cooldowns, so there is nothing to save or send. */
function recoil(p: Player, buttons: number, rage: number): number {
  if (p.using <= 0 || !canFire(p)) return 0;
  const kick = (slot: 0 | 1) => {
    const { recoil: push = 0, cooldown } = weaponOf(p.weapons[slot]);
    if (!push || (!p.moving && push < RECOIL.heavy)) return 0;
    const cd = cooldownOf(p, slot, rage), left = 1 - (cd - p.weaponCd[slot]) / RECOIL.seconds;
    return push * Math.min(1, cd / cooldown) * Math.min(1, Math.max(0, left));
  };
  return Math.max(kick(0), kick(1)) * (akimbo(p) && (buttons & BOTH) === BOTH ? AKIMBO.recoil : 1);
}

/** How an attack differs from the usual one out of the hand: another gun, a fixed direction, the other hand, ... */
export interface Aim { gun?: Held; angle?: number; side?: number; widen?: number; boost?: number; source?: number; level?: number; mode?: number }

/** In the air part of a dive roll, before getting up */
export const tumbling = (p: Player): boolean => p.roll > ROLL.recovery;
/** Whoever pushes a stick less than that aims nowhere */
export const AIMS = 0.2;
/** They look where they aim, right away */
export const turns = (p: Player): boolean => (p.dash <= 0 || glides(p) < 1) && p.ram <= 0 && !tumbling(p);
/** Seconds that somebody who hops stays in the air */
export const airTime = (p: Player): number => (hopping(p) ? Math.max(p.fly, p.form) : 0);

export function angleDiff(a: number, b: number): number {
  const d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d < -Math.PI) return d + Math.PI * 2;
  return d;
}
