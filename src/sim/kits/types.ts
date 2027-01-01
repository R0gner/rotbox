import type { AbilityId, UnitKind, WeaponDef, WeaponId } from '../content';
import type { Unit } from '../units';
import type { Player, PlayerInput, Sim } from '../sim';

/** Somebody a blade is about to hit. factor: of a stab from behind */
export interface Target { x: number; y: number; face: number; r: number; factor: number }

/** What a tool does, see tools.ts. Both also run as prediction. A tool may have one of the two or both. */
export interface Tool {
  /** The button went down, and there is something left or the cooldown is over. False: nothing to do here, then it costs nothing. */
  tap?: (sim: Sim, p: Player, tier: number) => boolean;
  /**
   * Every tick, held or not, ready or not: for what takes a while. True: this is what the button does at the moment, so
   * there is no tap. It keeps its progress and a cooldown of its own in the player. It also runs while p.mend > 0.
   */
  hold?: (sim: Sim, p: Player, tier: number, held: boolean) => boolean;
}

/**
 * What makes a character special beyond numbers. Each has its own file next to this one.
 * Abilities belong to whoever has bought them. The hooks belong to the character.
 *
 * abilities, step and attack also run as prediction in the browser: there sim.replica is true, and they must not
 * change anything but their own player. addUnit, addZone and hurtZombie take care of that themselves.
 */
export interface Kit {
  /** Runs when the key is pressed and the ability is ready. The cooldown and the event are done by the caller. */
  abilities: Partial<Record<AbilityId, (sim: Sim, p: Player, tier: number, power: number) => void>>;
  /** The fixed tool on a weapon key. Belongs to whoever has it. */
  tools?: Partial<Record<WeaponId, Tool>>;
  /** Whether an ability has anything to do right now. Without that a press does nothing and costs nothing. Runs as prediction too. */
  usable?: Partial<Record<AbilityId, (sim: Sim, p: Player) => boolean>>;
  /**
   * The key of an ability is pressed, ready or not. True if the press did something of its own, then the ability is
   * not used. walk: where the feet want to go. Runs as prediction too, and belongs to whoever has the ability.
   */
  recasts?: Partial<Record<AbilityId, (sim: Sim, p: Player, walk: number) => boolean>>;
  /** A unit of this kind is destroyed or its time is up. Server and local games only, belongs to the kind. */
  ends?: Partial<Record<UnitKind, (sim: Sim, u: Unit) => void>>;
  /** A swing of the character is about to hit a zombie or an enemy with this damage. Returns the factor on it. */
  melee?: (sim: Sim, p: Player, def: WeaponDef, target: Target, damage: number) => number;
  /** Every tick while alive, before the weapons. pressed: buttons that went down just now */
  step?: (sim: Sim, p: Player, input: PlayerInput, pressed: number) => void;
  /**
   * While p.form > 0 and this is the utility in use: instead of walking, attacking and the special. It moves the player
   * itself and runs the timer down. Like abilities it belongs to whoever has bought the ability.
   */
  forms?: Partial<Record<AbilityId, (sim: Sim, p: Player, mx: number, my: number) => void>>;
  /** Factor on the attack rate. Only from the player: also part of the prediction. */
  haste?: (p: Player) => number;
  /** Factor on how far a mono-wire reaches, see reachOf() in levels/wires.ts. Only from the player: also part of the prediction. */
  stretch?: (p: Player) => number;
  /** Factor on the walking speed. Part of the prediction. */
  speed?: (sim: Sim, p: Player) => number;
  /** Buttons a computer player holds besides the attack. face: where it is looking */
  bot?: (sim: Sim, p: Player, face: number) => number;
  /** A computer player stands still for now */
  stands?: (sim: Sim, p: Player) => boolean;
  /** A computer player goes for zombies this close with the blade, and does not wait until they are about to bite */
  bite?: number;
  /** Both weapons at once, one button each, each with its own reload (reload and reload2 of the player) */
  akimbo?: boolean;
  /** An ability has just been used, whichever it was */
  used?: (sim: Sim, p: Player, id: AbilityId, tier: number) => void;
  /** Every tick for every living player, whoever they are: for abilities that last. Also part of the prediction. */
  lasting?: (sim: Sim, p: Player) => void;
  /** At the beginning of every wave */
  wave?: (sim: Sim, p: Player) => void;
  /** A zombie was killed at this place. worth: of how many usual ones, whatever counts per kill has to use it */
  kill?: (sim: Sim, p: Player, x: number, y: number, worth: number) => void;
  /** A zombie died, whoever killed it. Only the server and local games run this. */
  reap?: (sim: Sim, p: Player, x: number, y: number, worth: number) => void;
  /** Like step, but for whoever has the ability, for what goes on after it was used */
  steps?: Partial<Record<AbilityId, NonNullable<Kit['step']>>>;
  /** Damage of an own attack. burning: whoever it hits is on fire. Returns what it does, e.g. more against some */
  deal?: (p: Player, damage: number, burning: boolean) => number;
  /** Explosions and fire do not hurt. The number is the share of barrels and bloaters that still gets through. */
  fireproof?: number;
  /** Damage about to be taken from this direction. Returns what is left of it, 0 = nothing happened. by: player, -1 = zombie */
  hurt?: (sim: Sim, p: Player, damage: number, fromX: number, fromY: number, by: number) => number;
}
