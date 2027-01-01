import type { LevelNumbers, WeaponDef, WeaponId } from '../content';
import type { Forked } from '../rung';
import type { Shield } from '../kits/shield';
import type { FormEvent, Grenade, Player, Sim } from '../sim';
import type { Source } from '../tally';
import type { Unit, Zone } from '../units';

/** Whom a unit is after. i: zombie, or -(player + 1). r: how wide it is */
export interface Prey { x: number; y: number; r: number; i: number }

// Stands here because this file loads nothing: the levels need it while the rest is still being loaded
/** Kind of the form event with which something stands there, new or at a new level. The same for everything that is built. */
export const BUILT = 3;
/** Mode of what the bullet storm fires. On clients too it belongs to the storm then, and the level of the gun stays out of it. */
export const STORMING = 250;

/** One pull of the trigger or one swing, before it happens. attack() decides on the mode, shape() changes def (a copy) and boost. */
export interface Strike {
  sim: Sim;
  p: Player;
  slot: 0 | 1;
  id: WeaponId;
  /** Its rung, see src/sim/rung.ts: the level itself as long as the weapon has no second forms, otherwise tierIn(tier) is the level */
  tier: number;
  def: WeaponDef;
  /** Factor on the damage, and levelPower of this level, which comes on top */
  boost: number;
  readonly power: number;
  /**
   * What is special about this shot, 0 = nothing, at most 254. It travels to every client and stays with the bullets as sim.bmode.
   * With two forms it is a set of bits, because both levels may have something to say about the same shot: 1 and 2 belong to
   * level II, 4 and 8 to level III, 16 and 32 to level IV. Set them with |=, ask with &.
   */
  mode: number;
  /** Rounds in the weapon, this one included. 0 if it never runs empty. */
  left: number;
}

/** Something that happens a moment later, to somebody or somewhere. z: id of a zombie, or -(player + 1). kind and n are up to the level. */
export interface Due { t: number; of: Source; tier: number; kind: number; by: number; z: number; x: number; y: number; dmg: number; n: number }

/** Something a shield has just stopped. how: 0 = blocked, 1 = perfect, 2 = the shield broke. z: the zombie that bit, by: the player, -1 for nobody. a: where it came from */
export interface Blocked { how: 0 | 1 | 2; kept: number; z: number; by: number; a: number }

/**
 * What only shields have, all of it called by kits/knight.ts. What a shield counts stands in p.beat of its slot, which
 * clients know and predict.
 */
export interface ShieldRules {
  /** Server and local games only, like the hits that lead to it */
  blocked?: ((sim: Sim, p: Player, shield: Shield, hit: Blocked) => void) | null;
  /** The button was let go. Also part of the prediction. */
  lowered?: ((sim: Sim, p: Player, shield: Shield) => void) | null;
  /** Factor on how far whoever bites into it falls back */
  repels?: ((p: Player, shield: Shield) => number) | null;
  /** How fast the other hand strikes while it is raised, instead of SHIELD.cadence */
  cadence?: number;
  /** Share of a hit that still gets to o, who is on the side of p or p themselves */
  shelters?: ((sim: Sim, p: Player, o: Player) => number) | null;
  /** A computer player: 'stand' still behind it, or 'release' it now */
  advice?: ((sim: Sim, p: Player, shield: Shield) => 'stand' | 'release' | null) | null;
}

/** The rush of the knight, for the bash itself and for the shield in front of it. Also part of the prediction. */
export interface RushRules {
  /** It has just hit these zombies. dmg: what each of them took. strong: a brute, a boss or an opponent was among them */
  bashed?: ((sim: Sim, p: Player, hits: readonly number[], dmg: number, strong: boolean) => void) | null;
  /** It is over, the knight stands again, or whoever hopped is down. a: where it went. stopped: something was in the way */
  landed?: ((sim: Sim, p: Player, a: number, stopped: boolean) => void) | null;
}

/**
 * The rules of one weapon level. A level has everything that the one before it had, unless it sets something else, null
 * switches off. All of it also runs as prediction in the browser, where sim.replica is true: change nothing but the own
 * player and bullets then. hurtZombie, addZone and everything in toolbox.ts take care of that themselves.
 */
export interface WeaponRules extends ShieldRules, RushRules {
  /** Sets alight although it stands not in BURN, see burning() in benefit.ts */
  fiery?: boolean;
  /** Every pellet of a shot has a mode of its own: that of the shot plus its number */
  apiece?: boolean;
  /** Before a shot or a swing: counts, and decides on the mode */
  attack?: ((s: Strike) => void) | null;
  /** Right after attack(), and on every client that shows somebody else's: what the mode does to def and boost. Only from mode, def and the level. */
  shape?: ((s: Strike) => void) | null;
  /** After a swing. hits: how many it hit */
  swung?: ((s: Strike, hits: number) => void) | null;
  /** Hits a second time by itself a moment later: with this rule each of the two does half the damage, dmg. Server and local games only matter, see later(). */
  turns?: ((s: Strike, dmg: number) => void) | null;
  /** Only wires: the second hit leaves every fire as it is */
  cools?: boolean;
  /** The blade is about to hit zombie z. Returns a factor on the damage. */
  cut?: ((s: Strike, z: number) => number) | null;
  /** Bullet b is about to hurt zombie z, on the server or in a local game. Returns a factor on the damage. */
  wounds?: ((sim: Sim, b: number, z: number) => number) | null;
  /** Bullet b has just hit zombie z, on the server or in a local game. dead: that was the end of it. True: the bullet flies on, whatever it can go through. */
  hit?: ((sim: Sim, b: number, z: number, dead: boolean) => boolean) | null;
  /** Bullet b flies, every tick */
  fly?: ((sim: Sim, b: number) => void) | null;
  /** The way of bullet b is over: at its end, at a wall or because it hit something. True: it goes on nevertheless. Also on clients. */
  stops?: ((sim: Sim, b: number, why: 'spent' | 'wall' | 'hit') => boolean) | null;
  /** Bullet b is over everybody's head right now and hits nobody */
  clears?: ((sim: Sim, b: number) => boolean) | null;
  /** Whoever it hits is carried along by its bullet. Only for the measurement of the shop, which puts everybody else back into their place. */
  takes?: boolean;
  /** Bullet b leaves nothing where it comes down, although its weapon does: no pool (WeaponDef.burst) and no arrow */
  dry?: ((sim: Sim, b: number) => boolean) | null;
  /** The way of bullet b is over, before it is taken away */
  ends?: ((sim: Sim, b: number) => void) | null;
  /** How wide a bullet of this mode is, for those that roll through everybody. Whoever it touches is hit once. */
  bulk?: ((mode: number) => number) | null;
  /** Bullet b has just hit player o of another side, see hit */
  meets?: ((sim: Sim, b: number, o: Player) => void) | null;
  /** What later() of toolbox.ts has put off is due. Server and local games only. */
  due?: ((sim: Sim, d: Due) => void) | null;
  /** Factor on the walking speed while it is in the hand. Only from the player: also part of the prediction. */
  stride?: ((p: Player, slot: 0 | 1) => number) | null;
  /** A step of reloading is done. full: the last one. had: rounds in it before */
  loaded?: ((sim: Sim, p: Player, slot: 0 | 1, full: boolean, had: number) => void) | null;
  /** How many times as fast it attacks right now. Only from the player: also part of the prediction. */
  rate?: ((p: Player, slot: 0 | 1) => number) | null;
  /** Reloading has just begun, with so many rounds left. Also part of the prediction. */
  reloads?: ((sim: Sim, p: Player, slot: 0 | 1, left: number) => void) | null;
  /** Right now it does not slow down whoever fires it. Also part of the prediction. */
  brisk?: ((p: Player, slot: 0 | 1) => boolean) | null;
  /** Every tick for whoever carries it, in the hand or not */
  carried?: ((sim: Sim, p: Player, slot: 0 | 1) => void) | null;
  /** Somebody has just killed zombie z. by: who it was, -1 = nobody. Server and local games only. */
  reaped?: ((sim: Sim, p: Player, slot: 0 | 1, z: number, by: number) => void) | null;
  /** Something of it lies on the ground, every tick. tier: that of its owner now. True: it does nothing else. Server and local games only. */
  lies?: ((sim: Sim, z: Zone, tier: number) => boolean) | null;
  /** Its fire jumps a gap this wide from one zombie to the next, and to so many at a time, instead of FIRE.reach */
  catches?: { reach: number; most: number };
  /** Its blows do not hurt walls of the own side */
  gentle?: boolean;
  /** Defibrillator: the bolt has just hit these zombies, by their id, for so much damage each. Server and local games only. */
  shocks?: ((sim: Sim, p: Player, tier: number, ids: readonly number[], dmg: number) => void) | null;
  /** Defibrillator: o has just been brought back. Server and local games only. */
  revives?: ((sim: Sim, p: Player, o: Player, tier: number) => void) | null;
}

/** The rules of one ability level, with the same defaults. Its projectiles are made with shoot() in toolbox.ts. */
export interface AbilityRules extends RushRules {
  /** Instead of what the ability does otherwise. The cooldown and the event are done by the caller. */
  use?: ((sim: Sim, p: Player, tier: number, power: number) => void) | null;
  /** Right after it was used */
  used?: ((sim: Sim, p: Player, tier: number, power: number) => void) | null;
  /** For those that last: it has run out by itself. Server and local games only, that of adrenaline is also part of the prediction. */
  over?: ((sim: Sim, p: Player, tier: number) => void) | null;
  /** For those that last: meanwhile shooting and walking sideways do not slow down */
  lightFeet?: boolean;
  /** Bullet storm: how fast it fires compared with its beginning. spent: share of it that is over */
  pace?: ((spent: number) => number) | null;
  /** The first swing after it, as long as p.follow says, before the rules of the blade itself */
  follows?: ((s: Strike) => void) | null;
  /** Every shot and swing as long as p.follow says. Also on every client that shows somebody else's, so it changes nothing but def and boost there. */
  rides?: ((s: Strike) => void) | null;
  /** Every tick of a ram, before it moves on. It may end it with p.ram = 0. Also part of the prediction. */
  rams?: ((sim: Sim, p: Player, tier: number) => void) | null;
  /** The time of a grenade is up, and every tick from then on. True: it stays for now. On clients it is only decoration. */
  bursts?: ((sim: Sim, g: Grenade, tier: number) => boolean) | null;
  /** Grenades: held for the longest throw, one goes off the moment it arrives, and wider */
  cooks?: boolean;
  /** Leap: how fast it goes, compared with a dash. It takes as much longer. arrows: how many are loosed on the way */
  glide?: number;
  arrows?: number;
  /** Dive roll: whoever is in the way falls */
  bowls?: boolean;
  /** Dog: brings coins, whoever it has bitten limps, and how many it holds at once */
  fetches?: boolean;
  hamstrings?: boolean;
  heads?: number;
  /** Extra armour while its effect on the ground lasts */
  armour?: ((sim: Sim, p: Player) => number) | null;
  /** Every tick for whoever has it */
  carried?: ((sim: Sim, p: Player, slot: 0 | 1) => void) | null;
  /** What a structure or ally of this level does every tick. Its level is unitLevel(sim, u). Server and local games only. */
  act?: ((sim: Sim, u: Unit) => void) | null;
  /** What its projectiles do, see WeaponRules */
  hit?: WeaponRules['hit'];
  fly?: WeaponRules['fly'];
  stops?: WeaponRules['stops'];
  clears?: WeaponRules['clears'];
  ends?: WeaponRules['ends'];
  /** What later() of toolbox.ts has put off, see WeaponRules */
  due?: WeaponRules['due'];
  /** Its owner has just attacked with whatever is in the hand. dmg: of one hit. Server and local games only. */
  strikes?: ((s: Strike, dmg: number) => void) | null;
  /** Vanish: these buttons went down. True: its owner shows up now. Also part of the prediction. */
  lapses?: ((p: Player, pressed: number) => boolean) | null;
  /** The key is pressed, ready or not. True if that did something of its own, see Kit.recasts. walk: where the feet want to go. Runs as prediction too. */
  recast?: ((sim: Sim, p: Player, tier: number, walk: number) => boolean) | null;
  /** Somebody has just killed a zombie, see WeaponRules */
  reaped?: WeaponRules['reaped'];
  /** Something of it lies on the ground, see WeaponRules */
  lies?: WeaponRules['lies'];
  /** Walls: friends walk through them. Also part of the prediction. */
  gate?: boolean;
  /** Structures: factor on their health */
  sturdy?: number;
  /** First aid: so much of it was more than o could take. Server and local games only. */
  spare?: ((sim: Sim, o: Player, tier: number, rest: number) => void) | null;
  /** Adrenaline has just blocked a killing blow. Server and local games only. */
  spared?: ((sim: Sim, p: Player, tier: number) => void) | null;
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
  /** Swing: one tick around the pole, seconds since it began. Also part of the prediction. */
  swings?: ((sim: Sim, p: Player, tier: number, seconds: number) => void) | null;
  /** Poles: how many may stand */
  stands?: number;
  /** Poles: the ring stays on somebody for so many seconds after they have left it */
  lingers?: number;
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

/** What a form is for, in one word: against many, against one, reach, safety, speed, the right moment, freedom to move. The two of a choice never have the same. */
export const PURPOSES = ['many', 'one', 'reach', 'safe', 'speed', 'moment', 'move'] as const;
export type Purpose = (typeof PURPOSES)[number];

/** Who stands there in the small picture of a form: a crowd ahead, one big one, a row one behind the other, or some that come from all sides */
export type Extras = 'crowd' | 'big' | 'row' | 'around';
/**
 * What the small picture of a form shows, see src/sim/preview.ts. It plays the real weapon for about two seconds, and everything in here has
 * a default that goes with the purpose. So most forms say nothing at all.
 */
export interface Preview {
  who?: Extras;
  /** How far away the first of them is */
  far?: number;
  /** How long one round takes */
  seconds?: number;
  /** Attacks that have gone before, so that the special one comes soon. With a shield: hits it has blocked */
  after?: number;
  /** Rounds that are left in the magazine, or the strength that is left of a shield: 1, and the first bite breaks it */
  rounds?: number;
  /** Whoever holds it walks away from them all the time */
  walks?: boolean;
  /** They walk towards them instead */
  ahead?: boolean;
  /** Only shields: held 'up' all the time, 'taps' raises it right before a bite, 'lowers' holds it up and lets go again and again */
  guard?: 'up' | 'taps' | 'lowers';
  /** How many hits of this weapon a small one survives, instead of a share of its damage per second */
  sturdy?: number;
}

/** What it is, or what it was before and what it is now */
export type Change = number | readonly [before: number, after: number];
/**
 * What the details say about a form, see src/facts.ts. Always the constants that the rules use, never a number typed a second time. Whatever `stats`
 * and `power` change stands there by itself. Shares are of the damage of a normal attack of this level.
 */
export interface Facts {
  /**
   * Every so many attacks, or the occasion: the last round of a magazine, reloading, every second reload, the first shot after a full reload, a kill,
   * a hit, no hit, most of a shot in the same one, letting go at the right moment, walking, walking backwards,
   * standing still, somebody who burns already. With a shield: a perfect block, letting go of it, and the moment it breaks
   */
  often?: number | 'last' | 'reload' | 'second' | 'loaded' | 'kill' | 'hit' | 'miss' | 'full' | 'moment' | 'walking' | 'back' | 'still' | 'perfect' | 'letgo' | 'breaks' | 'burning';
  /** Every so many hits on the same one */
  same?: number;
  /** Every so many blocks */
  blocks?: number;
  /** Every so many kills */
  kills?: number;
  /** Every so many full draws */
  draws?: number;
  /** It begins after so many attacks in a row */
  after?: number;
  /** Seconds of waiting, standing still or winding up before it */
  wait?: number;
  /** Ticks in which it counts as the right moment */
  window?: number;
  /** Shots instead of one */
  shots?: number;
  /** Factor on how fast it attacks meanwhile. A shield: how fast the other hand is, compared with usual */
  rate?: Change;
  /** Share of the wait for the next attack that is left */
  next?: number;
  /** Factor on how far the shots stray */
  spread?: number;
  /** Damage of this attack, or of each of its shots */
  hit?: number;
  /** How many times it can hit */
  strikes?: number;
  /** What comes on top: so many hits, each with this share */
  extra?: readonly [times: number, share: number];
  /** Damage of something that is no share of an attack, as in WEAPONS: the level, the wave and the strength of whoever holds it come on top */
  deals?: number | readonly [times: number, damage: number];
  /** Fire: damage per second like that of `deals`, and for how many seconds */
  burns?: readonly [dps: number, seconds: number];
  /** More with every hit, that is at most, and at the end of the way */
  grows?: number;
  most?: number;
  far?: number;
  /** Whoever it hits takes so much more from everybody */
  weak?: number;
  /** Below this share of health */
  below?: number;
  /** How many times it goes on to somebody else, and with the last round */
  passes?: number;
  passesLast?: number;
  /** Angle of the swing */
  arc?: number;
  /** Factor on the range of the swing */
  range?: number;
  /** How far whatever it sends off gets */
  reach?: number;
  radius?: number;
  /** So many at most */
  targets?: number;
  /** Factor on how hard it pushes back */
  push?: number;
  /** Seconds */
  stun?: number;
  flees?: number;
  lasts?: number;
  slow?: number;
  /** Angle a shield blocks */
  guard?: number;
  /** Share of a hit that still gets to whoever holds the shield, and to friends. Before it was all of it, unless it says something else. */
  through?: Change;
  friends?: Change;
  /** Share of what a bite costs the shield, all of it before unless it says something else */
  wears?: Change;
  /** Share of the damage that is passed on to those around */
  shares?: number;
  /** A shield that is broken: seconds until it works again, and the share of a full one it comes back with. Then seconds until it is full */
  rest?: Change;
  strength?: Change;
  full?: Change;
  /** Share of a full shield per second */
  mends?: number;
  /** Speed while attacking or drawing */
  move?: number;
  /** Factor on that speed, as long as the occasion lasts */
  walk?: number;
  /** For whom not: 'none' = it does nothing to them, otherwise the seconds that are left of it */
  bosses?: number | 'none';
}
/** What of it is something else in the arena. null: not there */
export type DuelFacts = { [K in keyof Facts]?: Facts[K] | null };

/** One entry of a level: rules, numbers, what it is for, how its small picture is set up and what the details say */
export interface WeaponForm extends LevelNumbers, WeaponRules { purpose?: Purpose; preview?: Preview; facts?: Facts; duel?: DuelFacts }

/**
 * One entry per level, the first one is level I. Whatever is left out is as on the level before. `or` is the second form of
 * level II or III: it has the numbers of the first form that it does not change, but none of its hooks. With one `or` in the
 * list the hooks of all levels run one after the other instead of replacing each other, so every level says only what it adds.
 */
export interface WeaponLevels { levels: readonly (WeaponForm & Forked<WeaponForm>)[]; replay?: Replay }
export interface AbilityLevels { levels: readonly AbilityRules[]; replay?: Replay }
