import type { AbilityId, WeaponId } from '../../sim/content';
import type { Forked } from '../../sim/rung';

/** Nothing on the page of a choice is longer than this, in no language */
export const LINE_MOST = 45;
/** The same for everything that is said at a glance outside of a choice: an item with both halves, what an ability does */
export const GLANCE_MOST = 60;

export interface LevelText {
  /** The form has a name of its own. Left out: the one of the level before. */
  name?: string;
  /** What is new at this level in one line, for a choice that is made at a glance: one thing, no numbers, LINE_MOST characters at most */
  line?: string;
  /** If it is something else in the arena */
  lineArena?: string;
  /** The same in a sentence or two, for the details. It is also read in the arena, so it speaks of opponents and not of zombies. */
  what: string;
  /** If it is something else there */
  arena?: string;
  /** For the sound lab: what is heard, by `mode<n>` for a special shot or strike and `form<n>` for an event of the level */
  sounds?: Record<string, string>;
}
/** One entry per level like in src/sim/levels. Level I has the texts of the weapon or ability itself, the first entry is empty or only names sounds. `or`: the second form of level II or III. */
export type LevelTexts = Partial<Record<WeaponId | AbilityId, readonly [Pick<LevelText, 'sounds'>, ...(LevelText & Forked<LevelText>)[]]>>;
