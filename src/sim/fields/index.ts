/**
 * A field is a theme and a seed. These two are all that is saved and sent, and everybody makes the same field out of them: the chance is
 * a row of its own that begins with the seed.
 */
import { BOSS_EVERY } from '../content';
import { Rng } from '../rng';
import { isGood } from './check';
import { forest } from './forest';
import { graveyard } from './graveyard';
import { Site, type Theme } from './types';
import { supermarket } from './supermarket';
import { underground } from './underground';
import { yard } from './yard';

/** The order is part of what is sent: a new one goes to the end */
const THEMES = { yard, graveyard, supermarket, forest, underground } satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as readonly ThemeId[];
export const LARGEST_SEED = 0xffffffff;
export interface Field { theme: ThemeId; seed: number }
export const sameField = (a: Field | null, b: Field): boolean => a?.theme === b.theme && a.seed === b.seed;

/** boss: another field after every boss. new: after every wave. same: one for the whole run. In the order in which one switches through them. */
export const FIELD_CHOICES = ['boss', 'new', 'same'] as const;
export type FieldChoice = (typeof FIELD_CHOICES)[number];

/** mixed: one theme after the other */
export const THEME_CHOICES = ['mixed', ...THEME_IDS] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
/** So many waves in a row are in the same theme, at least and at most. With one field for the run only the first one counts. */
const STAY: Readonly<Record<FieldChoice, readonly [number, number]>> = { boss: [BOSS_EVERY, BOSS_EVERY], new: [2, 3], same: [2, 3] };
/**
 * The theme of a wave, out of the seed of the run: the same for everybody, and after loading. Every theme has its turn before
 * one comes again, and none comes twice in a row.
 */
export function themeAt(seed: number, wave: number, fields: FieldChoice): ThemeId {
  const rng = new Rng(seed ^ 0x7e3e5);
  let bag: ThemeId[] = [], now: ThemeId = 'yard';
  for (let until = 0; until < wave;) {
    if (!bag.length) {
      const left = [...THEME_IDS], before = now, first = until === 0;
      while (left.length) bag.push(left.splice(rng.int(0, left.length - 1), 1)[0]!);
      if (!first && bag[0] === before) bag = [...bag.slice(1), before];
    }
    now = bag.shift()!;
    until += rng.int(...STAY[fields]);
  }
  return now;
}

/** So often a theme may begin again, with the same row of chance */
const TRIES = 40;
/** rng stands where the field has left it. Out of tries: an empty field, and that is always a good one. */
export function buildField({ theme, seed }: Field): Site {
  const rng = new Rng(seed), made: Theme = THEMES[theme];
  for (let tries = 0; tries < TRIES; tries++) {
    const site = new Site(rng);
    made.build(site);
    if (isGood(site.solid, made.wide)) return site;
  }
  return new Site(rng);
}
