/** How the levels of weapons and abilities look and sound. Everything about one level stands in one place in the files next to this one. */
import type { AbilityId, WeaponId } from '../../sim/content';
import { formAt, rungOf, tierIn, wayTo, type Forked } from '../../sim/rung';
import type { Source } from '../../sim/tally';
import type { Texture } from 'pixi.js';
import { hasForms } from '../../sim/levels';
import type { Atlas } from '../atlas';
import { blades } from './blades';
import { blood } from './blood';
import { bullettime } from './bullettime';
import { fire } from './fire';
import { guns } from './guns';
import { heavy } from './heavy';
import { hunt } from './hunt';
import { livewire } from './livewire';
import { pistol } from './pistol';
import { shadows } from './shadows';
import { shields } from './shields';
import { springplate } from './springplate';
import { support } from './support';
import { sword } from './sword';
import { thrown } from './thrown';
import { turret } from './turret';
import type { LevelLook, LevelLooks } from './types';
import { undead } from './undead';
import { wires } from './wires';

export const LEVEL_LOOKS: readonly LevelLooks[] = [pistol, sword, turret, guns, heavy, shields, blades, thrown, shadows, fire, undead, blood, hunt, support, springplate, bullettime, wires, livewire];
export const LEVEL_ZONES: NonNullable<LevelLooks['zones']> = Object.assign({}, ...LEVEL_LOOKS.map((l) => l.zones)) as NonNullable<LevelLooks['zones']>;
/** Every level of every weapon and ability that has some, as they are written down */
export const LEVELS = Object.assign({}, ...LEVEL_LOOKS.map((l) => ({ ...l.weapons, ...l.abilities }))) as Partial<Record<string, readonly (LevelLook & Forked<LevelLook>)[]>>;

const TABLES = ['trail', 'moves', 'units', 'forms', 'sounds', 'modes', 'formSounds', 'special'] as const;
/** What a second form takes over from the first one */
const DRESS = ['art', 'extra', 'shot', 'bullet', 'strike', 'trail', 'sounds'] as const;
const NONE: LevelLook = {};
const known = new Map<string, LevelLook[]>();
/** All that a mode adds, one bit after the other */
function* bitsOf<T>(table: Record<number, T>, mode: number): Generator<T> {
  for (let bit = 1; bit <= mode; bit <<= 1) if (mode & bit && table[bit]) yield table[bit];
}
/** The whole look of a weapon with two forms: what the level draws, and on top of it what is special about this one shot */
function forked(levels: readonly (LevelLook & Forked<LevelLook>)[], rung: number): LevelLook {
  const way = wayTo<LevelLook>(levels, rung).map((l, i) => (l === levels[i] ? l : { ...Object.fromEntries(DRESS.filter((k) => k in levels[i]!).map((k) => [k, levels[i]![k]])), ...l }));
  const all = merge(way), frames = way.flatMap((l) => l.frame ?? []), table = all.special ?? {}, { shot, bullet, strike } = all;
  return {
    ...all,
    frame: frames.length ? (...of) => { for (const f of frames) f(...of); } : null,
    ...(shot && { shot: (r, e) => { shot(r, e); if (e.mode) for (const s of bitsOf(table, e.mode)) s.shot?.(r, e); } }),
    ...(bullet && { bullet: (r, b) => { bullet(r, b); if (b.mode) for (const s of bitsOf(table, b.mode)) s.bullet?.(r, b); } }),
    ...(strike && { strike: (r, p, marks, hits, x, y, mode) => { strike(r, p, marks, hits, x, y, mode); if (mode) for (const s of bitsOf(table, mode)) s.strike?.(r, p, marks, hits, x, y, mode); } }),
  };
}
const merge = (way: readonly LevelLook[]): LevelLook => way.reduce<LevelLook>((had, l) => ({ ...had, ...l, ...Object.fromEntries(TABLES.map((k) => [k, { ...had[k], ...l[k] }])) }), {});
/** The entry of a mode, or with two forms that of its highest bit that has one */
export function ofMode<T>(table: Record<number, T> | undefined, mode: number, id: string): T | undefined {
  if (!table || table[mode] || !mode || !hasForms(id)) return table?.[mode];
  for (let bit = 32; bit; bit >>= 1) if (mode & bit && table[bit]) return table[bit];
  return undefined;
}
/** The look of a level or a rung (see src/sim/rung.ts), with everything it has from the levels before */
export function looksOf(id: Source | WeaponId | AbilityId, tier: number): LevelLook {
  const levels = LEVELS[id];
  if (!levels) return NONE;
  const all = known.get(id) ?? known.set(id, []).get(id)!;
  return (all[tier] ??= levels.some((l) => l.or) ? forked(levels, tier) : merge(levels.slice(0, tier)));
}

interface Carried { readonly id: string; readonly tier: number; readonly forms?: number }
export interface Holder { readonly weapons?: readonly Carried[]; readonly abilities?: readonly Carried[] }
/** The level somebody has of a weapon or an ability, of a weapon with two forms the rung. Level I for whatever nobody holds, like the shots of a tower. */
export const tierOf = (p: Holder | undefined, id: string): number => rungOf(p?.weapons?.find((w) => w.id === id) ?? p?.abilities?.find((a) => a.id === id) ?? { tier: 1 });

/** A weapon as it looks at a level: the picture of that level or of the last one before it that has its own */
export function weaponPicture(atlas: Atlas, id: WeaponId, tier: number): Texture {
  const forms = atlas.forms[id];
  for (let n = forms ? tierIn(tier) : 0; n > 0; n--) if (forms![n]) return forms![n]!;
  return atlas.weapons[id];
}
/** The small things that the forms of a weapon have put onto it, each drawn in the same place as the weapon */
export function gearOf(atlas: Atlas, id: WeaponId, rung: number): readonly Texture[] {
  const all = atlas.gear[id];
  return all ? ([2, 3] as const).flatMap((level) => (level <= tierIn(rung) && all[level + 4 * formAt(rung, level)]) || []) : [];
}
