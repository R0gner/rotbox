import type { AbilityId, UnitKind, WeaponId, ZoneKind } from '../../sim/content';
import type { FormEvent, Grenade, Player, Sim } from '../../sim/sim';
import type { Unit, Zone } from '../../sim/units';
import type { Forked } from '../../sim/rung';
import type { Effect } from '../../voices';
import type { Ctx } from '../draw';
import type { WeaponSound } from '../looks/types';
import type { Strike, TrailStyle } from '../melee';
import type { PlayerView, Renderer } from '../renderer';

/** What flies, to draw it. k: 0 = just fired, 1 = at the end of its way. mode: that of its shot, see src/sim/levels/types.ts. blast: it explodes */
export interface Flying { x: number; y: number; a: number; k: number; mode: number; i: number; blast?: boolean }
/** used: an ability */
export interface LevelSounds extends WeaponSound { reload?: Effect; insert?: Effect; reloaded?: Effect; used?: Effect }

/**
 * How one level of a weapon or an ability looks and sounds. Everything left out is as on the level before, and on level I
 * as in src/render/looks. null switches off what the level before had.
 */
export interface LevelLook {
  /** The weapon in the hand: grip at x=0, pointing right, at most 86 long and 34 wide */
  art?: (g: Ctx) => void;
  /** Only with two forms: the small thing this form puts onto the weapon, in the place of art and over it. It stays on all later levels. */
  gear?: (g: Ctx) => void;
  /**
   * Only with two forms, by the bits of Strike.mode: what is drawn on top of the shot, the bullet or the strike of that mode,
   * whatever the level draws there otherwise. When several bits are set, all of them are drawn.
   */
  special?: Record<number, Pick<LevelLook, 'shot' | 'bullet' | 'strike'>>;
  /** Name of a texture for the second picture of a weapon: head of a hammer, blade of a scythe, scabbard, claws */
  extra?: string;
  /** Instead of muzzle flash, smoke and shell */
  shot?: ((r: Renderer, e: { x: number; y: number; a: number; mode: number }) => void) | null;
  /** Instead of the usual drawing of what it shoots, every frame */
  bullet?: ((r: Renderer, b: Flying) => void) | null;
  /** A melee strike arrives, see Look.strikes */
  strike?: ((r: Renderer, p: Player, marks: readonly { x: number; y: number }[], hits: number, x: number, y: number, mode: number) => void) | null;
  /** Changes to the trail of a melee weapon */
  trail?: Partial<TrailStyle>;
  /** Strikes that move differently, by mode. Made with strike() of melee.ts. */
  moves?: Record<number, Strike>;
  /** Every frame, a weapon only while it is in the hand, a shield always */
  frame?: ((r: Renderer, sim: Sim, p: Player, v: PlayerView, x: number, y: number, dt: number) => void) | null;
  /** The moment an ability is used, see Look.abilities */
  used?: ((r: Renderer, e: { x: number; y: number; strength?: number }, p: Player) => void) | null;
  /** A grenade on its way, drawn every frame. y: how high it is, its shadow is there already */
  thrown?: (r: Renderer, g: Grenade, x: number, y: number) => void;
  /** What it has built or called */
  units?: Partial<Record<UnitKind, (r: Renderer, u: Unit, x: number, y: number, sim: Sim) => void>>;
  /** What its form events show, by kind */
  forms?: Record<number, (r: Renderer, e: FormEvent, sim: Sim) => void>;
  sounds?: LevelSounds;
  /** Sounds instead of those for shots and swings of a mode. With two forms the highest bit of the mode that has one is heard. */
  modes?: Record<number, WeaponSound>;
  /** What its form events sound like, by kind */
  formSounds?: Record<number, Effect>;
}

/**
 * Everything in one file next to this one. The first entry of a list is level I and mostly empty. `or` is the second form of
 * level II or III: it wears what the first one does (art, extra, shot, bullet, strike, trail and sounds) unless it says
 * otherwise, and has nothing else of it. What tells the two apart in the hand is gear, so there is no second art. The frames of all levels on the way are drawn one after the other.
 */
export interface LevelLooks {
  weapons?: Partial<Record<WeaponId, readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[]>>;
  abilities?: Partial<Record<AbilityId, readonly LevelLook[]>>;
  /** Further graphics, see Look.textures. The names have to be unique. */
  textures?: Record<string, [number, number, (g: Ctx) => void]>;
  /** Something on the ground that only levels have */
  zones?: Partial<Record<ZoneKind, (r: Renderer, z: Zone, sim: Sim) => void>>;
}
