import type { AbilityId, UnitKind, WeaponId, ZoneKind } from '../../sim/content';
import type { BlockKind, GameEvent, Player, Sim } from '../../sim/sim';
import type { Unit, Zone } from '../../sim/units';
import type { Effect } from '../../voices';
import type { CharacterArt, Ctx } from '../draw';
import type { PlayerView, Renderer } from '../renderer';

/** shot: ranged weapons. swing: through the air. strike: on top of it when somebody is hit. */
export interface WeaponSound { shot?: Effect; swing?: Effect; strike?: Effect }

/** How a character and everything that came with it looks and sounds. Each has its own file next to this one. */
export interface Look {
  character?: CharacterArt;
  /** Grip at x=0, pointing right, at most 86 long and 34 wide */
  weapons?: Partial<Record<WeaponId, (g: Ctx) => void>>;
  /** Further graphics as [width, height, draw], origin in the middle. Found at atlas.extra[name], so the names have to be unique. */
  textures?: Record<string, [number, number, (g: Ctx) => void]>;
  units?: Partial<Record<UnitKind, (r: Renderer, u: Unit, x: number, y: number, sim: Sim) => void>>;
  /** Instead of the usual dust when a unit of this kind is gone */
  broken?: Partial<Record<UnitKind, (r: Renderer, e: { x: number; y: number }) => void>>;
  brokenSounds?: Partial<Record<UnitKind, Effect>>;
  /** Instead of the usual drawing of something on the ground, every frame */
  zones?: Partial<Record<ZoneKind, (r: Renderer, z: Zone, sim: Sim) => void>>;
  /** A shield of this character took a hit, how: see the block event */
  blocked?: (r: Renderer, p: Player, how: BlockKind) => void;
  /** Effects at the moment an ability is used */
  /** strength: that of the event, above 0 also marks a second press that did something of its own (see Kit.recasts) */
  abilities?: Partial<Record<AbilityId, (r: Renderer, e: { x: number; y: number; strength?: number }, p: Player) => void>>;
  sounds?: Partial<Record<AbilityId, Effect>>;
  /** Instead of muzzle flash, smoke and shell. a: direction */
  shots?: Partial<Record<WeaponId, (r: Renderer, e: { x: number; y: number; a: number }) => void>>;
  weaponSounds?: Partial<Record<WeaponId, WeaponSound>>;
  /** How what a weapon or ability shoots looks in the air, instead of a glowing line */
  bullets?: Partial<Record<WeaponId | AbilityId, (r: Renderer, x: number, y: number, a: number, k: number) => void>>;
  /** A melee strike arrives: the mark it leaves. marks: up to four places it has hit, hits: how many it were in all, x and y: the player */
  strikes?: Partial<Record<WeaponId, (r: Renderer, p: Player, marks: readonly { x: number; y: number }[], hits: number, x: number, y: number) => void>>;
  /** Every event of the simulation */
  events?: (r: Renderer, sim: Sim, e: GameEvent) => void;
  /** A zombie died, for every living player with this character */
  kill?: (r: Renderer, e: { x: number; y: number }, p: Player) => void;
  /** Like frame, but for every player, for abilities that others may have as well */
  every?: NonNullable<Look['frame']>;
  /** Every frame after the usual pose, for every player with this character. v.off is a second weapon, hidden unless this shows it. The arms follow body and v.hands afterwards. */
  frame?: (r: Renderer, sim: Sim, p: Player, v: PlayerView, x: number, y: number, dt: number) => void;
}
