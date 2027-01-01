/**
 * A field is a theme and a seed. These two are all that is saved and sent, and everybody makes the same field out of them: the chance is
 * a row of its own that begins with the seed.
 */
import { Rng } from '../rng';
import { isGood } from './check';
import { Site, type Theme } from './types';
import { yard } from './yard';

/** The order is part of what is sent: a new one goes to the end */
const THEMES = { yard } satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as readonly ThemeId[];
export const LARGEST_SEED = 0xffffffff;
export interface Field { theme: ThemeId; seed: number }
export const sameField = (a: Field | null, b: Field): boolean => a?.theme === b.theme && a.seed === b.seed;

/** new: another field after every wave. same: one for the whole run */
export const FIELD_CHOICES = ['new', 'same'] as const;
export type FieldChoice = (typeof FIELD_CHOICES)[number];

/** So often a theme may begin again, with the same row of chance */
const TRIES = 40;
/** rng stands where the field has left it. Out of tries: an empty field, and that is always a good one. */
export function buildField({ theme, seed }: Field): Site {
  const rng = new Rng(seed);
  for (let tries = 0; tries < TRIES; tries++) {
    const site = new Site(rng);
    THEMES[theme].build(site);
    if (isGood(site.solid)) return site;
  }
  return new Site(rng);
}
