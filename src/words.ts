/** The texts of a mode: in the arena everything is about opponents, and some things work differently there. No DOM in here. */
import { t } from './i18n';
import type { Messages } from './i18n/en';

const known = new Map<Messages, Messages>();
const over = <T extends object>(all: T, own: { [K in keyof T]?: Partial<T[K]> }): T =>
  Object.fromEntries(Object.entries(all).map(([id, x]) => [id, { ...x, ...own[id as keyof T] }])) as T;

function inArena(all: Messages): Messages {
  const w = all.arena.words;
  return {
    ...all, weapons: over(all.weapons, w.weapons), abilities: over(all.abilities, w.abilities), characters: over(all.characters, w.characters), passives: over(all.passives, w.passives),
    itemDescs: { ...all.itemDescs, ...w.itemDescs }, stats: { ...all.stats, ...w.stats }, effects: { ...all.effects, ...w.effects }, tally: { ...all.tally, ...w.tally }, omens: { ...all.omens, ...w.omens },
    glance: { ...all.glance, stats: { ...all.glance.stats, ...w.glance.stats }, when: { ...all.glance.when, ...w.glance.when } },
    catalogue: { ...all.catalogue, traits: { ...all.catalogue.traits, ...w.traits } },
  };
}

/** What these bosses are called, every name once */
export const bossNames = (types: readonly number[]): string => [...new Set(types)].map((type) => t.enemies[type]!).reduce((all, next, i, { length }) => t.hud.bossAnd(all, next, i === length - 1));

/** All texts in the current language, as they are true in the arena or against zombies */
export function words(arena: boolean): Messages {
  if (!arena) return t;
  if (!known.has(t)) known.set(t, inArena(t));
  return known.get(t)!;
}
