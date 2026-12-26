import type { LevelNumbers, WeaponDef, WeaponId } from '../content';
import type { FormEvent, Player, Sim } from '../sim';
import type { Unit } from '../units';

/** Whom a unit is after. i: zombie, or -(player + 1). r: how wide it is */
export interface Prey { x: number; y: number; r: number; i: number }

// Stands here because this file loads nothing: the levels need it while the rest is still being loaded
/** Kind of the form event with which something stands there, new or at a new level. The same for everything that is built. */
export const BUILT = 3;

/** One pull of the trigger or one swing, before it happens. attack() decides on the mode, shape() changes def (a copy) and boost. */
export interface Strike {
  sim: Sim;
  p: Player;
  slot: 0 | 1;
  id: WeaponId;
  tier: number;
  def: WeaponDef;
  /** Factor on the damage, and levelPower of this level, which comes on top */
  boost: number;
  readonly power: number;
  /** What is special about this shot, 0 = nothing, at most 254. It travels to every client and stays with the bullets as sim.bmode. */
  mode: number;
  /** Rounds in the weapon, this one included. 0 if it never runs empty. */
  left: number;
}

/**
 * The rules of one weapon level. A level has everything that the one before it had, unless it sets something else, null
 * switches off. All of it also runs as prediction in the browser, where sim.replica is true: change nothing but the own
 * player and bullets then. hurtZombie, addZone and everything in toolbox.ts take care of that themselves.
 */
export interface WeaponRules {
  /** Before a shot or a swing: counts, and decides on the mode */
  attack?: ((s: Strike) => void) | null;
  /** Right after attack(), and on every client that shows somebody else's: what the mode does to def and boost. Only from mode, def and the level. */
  shape?: ((s: Strike) => void) | null;
  /** After a swing. hits: how many it hit */
  swung?: ((s: Strike, hits: number) => void) | null;
  /** The blade is about to hit zombie z. Returns a factor on the damage. */
  cut?: ((s: Strike, z: number) => number) | null;
  /** Bullet b has just hit zombie z, on the server or in a local game. dead: that was the end of it. True: the bullet flies on, whatever it can go through. */
  hit?: ((sim: Sim, b: number, z: number, dead: boolean) => boolean) | null;
  /** Bullet b flies, every tick */
  fly?: ((sim: Sim, b: number) => void) | null;
  /** The way of bullet b is over, before it is taken away */
  ends?: ((sim: Sim, b: number) => void) | null;
  /** A step of reloading is done. full: the last one */
  loaded?: ((sim: Sim, p: Player, slot: 0 | 1, full: boolean) => void) | null;
  /** Every tick for whoever carries it, in the hand or not */
  carried?: ((sim: Sim, p: Player, slot: 0 | 1) => void) | null;
  /** Somebody has just killed zombie z. by: who it was, -1 = nobody. Server and local games only. */
  reaped?: ((sim: Sim, p: Player, slot: 0 | 1, z: number, by: number) => void) | null;
}

/** The rules of one ability level, with the same defaults. Its projectiles are made with shoot() in toolbox.ts. */
export interface AbilityRules {
  /** Instead of what the ability does otherwise. The cooldown and the event are done by the caller. */
  use?: ((sim: Sim, p: Player, tier: number, power: number) => void) | null;
  /** Right after it was used */
  used?: ((sim: Sim, p: Player, tier: number, power: number) => void) | null;
  /** For those that last: it has run out by itself. Server and local games only. */
  over?: ((sim: Sim, p: Player, tier: number) => void) | null;
  /** For those that last: meanwhile shooting and walking sideways do not slow down */
  lightFeet?: boolean;
  /** Every tick for whoever has it */
  carried?: ((sim: Sim, p: Player, slot: 0 | 1) => void) | null;
  /** What a structure or ally of this level does every tick. Its level is unitLevel(sim, u). Server and local games only. */
  act?: ((sim: Sim, u: Unit) => void) | null;
  /** The way of one of its projectiles is over, see WeaponRules */
  ends?: WeaponRules['ends'];
  /** The key is pressed, ready or not. True if that did something of its own, see Kit.recasts. Runs as prediction too. */
  recast?: ((sim: Sim, p: Player, tier: number) => boolean) | null;
  /** Somebody has just killed a zombie, see WeaponRules */
  reaped?: WeaponRules['reaped'];
  /** A hit is about to hurt its owner. True: it does nothing. Server and local games only. */
  wards?: ((sim: Sim, p: Player) => boolean) | null;
  /** Bats: they have just flown on, from px and py. Server and local games only. */
  passes?: ((sim: Sim, p: Player, tier: number) => void) | null;
  /** Blood nova: so much of its health was more than its owner could take. radius: how far it reached. Server and local games only. */
  spills?: ((sim: Sim, p: Player, tier: number, rest: number, radius: number) => void) | null;
  /** Share of a bite that gets through to one of its allies */
  bears?: ((sim: Sim, u: Unit) => number) | null;
  /** One of the raised looks for somebody to bite, dist away. True: it does something else in this tick. */
  hunts?: ((sim: Sim, u: Unit, prey: Prey | null, dist: number) => boolean) | null;
  /** It should fall now. True: it stays. */
  rises?: ((sim: Sim, u: Unit) => boolean) | null;
  /** It was destroyed or its time is up. Server and local games only. */
  falls?: ((sim: Sim, u: Unit) => void) | null;
  /** An opponent has just been thrown by this spring plate */
  trodden?: ((sim: Sim, u: Unit) => void) | null;
  /** Zombie z, which was thrown with hurl(), comes down. by: the player whose doing it was. Server and local games only. */
  lands?: ((sim: Sim, z: number, by: number, tier: number) => void) | null;
  /** A player thrown by a spring plate of this level comes down. by: whose plate it was. Also part of the prediction. */
  touchdown?: ((sim: Sim, p: Player, by: number, tier: number) => void) | null;
}

/** Shows a `form` event of this weapon or ability on a client that did not calculate it, e.g. by letting its bullets fly */
type Replay = (sim: Sim, e: FormEvent) => void;

/** One entry per level, the first one is level I. Whatever is left out is as on the level before. */
export interface WeaponLevels { levels: readonly (LevelNumbers & WeaponRules)[]; replay?: Replay }
export interface AbilityLevels { levels: readonly AbilityRules[]; replay?: Replay }
