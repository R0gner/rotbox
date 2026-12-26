/** How the levels of weapons and abilities look and sound. Everything about one level stands in one place in the files next to this one. */
import type { AbilityId, WeaponId } from '../../sim/content';
import type { Source } from '../../sim/tally';
import type { Texture } from 'pixi.js';
import type { Atlas } from '../atlas';
import { blades } from './blades';
import { blood } from './blood';
import { bullettime } from './bullettime';
import { fire } from './fire';
import { guns } from './guns';
import { heavy } from './heavy';
import { hunt } from './hunt';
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

export const LEVEL_LOOKS: readonly LevelLooks[] = [pistol, sword, turret, guns, heavy, shields, blades, thrown, shadows, fire, undead, blood, hunt, support, springplate, bullettime];
export const LEVEL_ZONES: NonNullable<LevelLooks['zones']> = Object.assign({}, ...LEVEL_LOOKS.map((l) => l.zones)) as NonNullable<LevelLooks['zones']>;
/** Every level of every weapon and ability that has some, as they are written down */
export const LEVELS = Object.assign({}, ...LEVEL_LOOKS.map((l) => ({ ...l.weapons, ...l.abilities }))) as Partial<Record<string, readonly LevelLook[]>>;

const TABLES = ['trail', 'moves', 'units', 'forms', 'sounds', 'modes', 'formSounds'] as const;
const NONE: LevelLook = {};
const known = new Map<string, LevelLook[]>();
/** The look of a level, with everything it has from the levels before */
export function looksOf(id: Source | WeaponId | AbilityId, tier: number): LevelLook {
  const levels = LEVELS[id];
  if (!levels) return NONE;
  const all = known.get(id) ?? known.set(id, []).get(id)!;
  return (all[tier] ??= levels.slice(0, tier).reduce<LevelLook>((had, l) => ({ ...had, ...l, ...Object.fromEntries(TABLES.map((k) => [k, { ...had[k], ...l[k] }])) }), {}));
}

interface Carried { readonly id: string; readonly tier: number }
export interface Holder { readonly weapons?: readonly Carried[]; readonly abilities?: readonly Carried[] }
/** The level somebody has of a weapon or an ability. Level I for whatever nobody holds, like the shots of a tower. */
export const tierOf = (p: Holder | undefined, id: string): number => (p?.weapons?.find((w) => w.id === id) ?? p?.abilities?.find((a) => a.id === id))?.tier ?? 1;

/** A weapon as it looks at a level: the picture of that level or of the last one before it that has its own */
export function weaponPicture(atlas: Atlas, id: WeaponId, tier: number): Texture {
  const forms = atlas.forms[id];
  for (let n = forms ? tier : 0; n > 0; n--) if (forms![n]) return forms![n]!;
  return atlas.weapons[id];
}
