import type { AbilityId, WeaponId } from '../../sim/content';
import type { Forked } from '../../sim/rung';

export interface LevelText {
  /** The form has a name of its own. Left out: the one of the level before. */
  name?: string;
  /** What is new at this level, in one sentence. It is also read in the arena, so it speaks of opponents and not of zombies. */
  what: string;
  /** If it is something else there */
  arena?: string;
  /** Level IV of a weapon with two forms, if it is something else for whoever took the first or the second one at II. `what` is about both then, for the catalogue. */
  ways?: readonly [string, string];
  /** For the sound lab: what is heard, by `mode<n>` for a special shot or strike and `form<n>` for an event of the level */
  sounds?: Record<string, string>;
}
/** One entry per level like in src/sim/levels. Level I has the texts of the weapon or ability itself, the first entry is empty or only names sounds. `or`: the second form of level II or III. */
export type LevelTexts = Partial<Record<WeaponId | AbilityId, readonly [Pick<LevelText, 'sounds'>, ...(LevelText & Forked<LevelText>)[]]>>;
