/** What is read between two waves has to be understood at a glance: the lines of items, abilities and new weapons, next to levels/choice.test.ts for the choice between two forms. */
import { describe, expect, it, vi } from 'vitest';
import { de } from '../../src/i18n/de';
import { en, type Messages } from '../../src/i18n/en';
import { GLANCE_MOST, LINE_MOST, type LevelText } from '../../src/i18n/levels/types';
import { ABILITIES, ITEMS, WEAPONS, isGood, isPrize, item, type AbilityId, type ItemId, type Stats, type WeaponId } from '../../src/sim/content';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { glanceOf, glanceText } = await import('../../src/omentext');

const languages = { en, de }, both = Object.entries(languages);
const inArena = (t: Messages): Pick<Messages, 'glance'> => { const { glance } = t.arena.words; return { glance: { ...t.glance, stats: { ...t.glance.stats, ...glance.stats }, when: { ...t.glance.when, ...glance.when } } }; };
const ITEM_IDS = Object.keys(ITEMS) as ItemId[], ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];
/** Whether there is anything about it that somebody might not want. A bet is one because it can be lost. */
function hasCatch(id: ItemId): boolean {
  const { mods, next = {}, nextWave, everyWave, wins } = item(id);
  return !!(nextWave || everyWave || wins) || (Object.entries({ ...mods, ...next }) as [keyof Stats, number][]).some(([k, n]) => !isGood(k, n));
}

describe('An item at a glance', () => {
  for (const [lang, t] of both) it(`${lang}: one line of ${GLANCE_MOST} characters at most, and no number but coins`, () => {
    for (const id of ITEM_IDS) for (const said of [t, inArena(t)]) for (const alone of [true, false]) for (const wave of [1, 19]) {
      const line = glanceText(glanceOf(id, said, wave, alone));
      expect(line.length, `${id}: ${line}`).toBeLessThanOrEqual(GLANCE_MOST);
      expect(line.match(/\d+/g)?.length ?? 0, `${id}: ${line}`).toBe(item(id).coins || item(id).wins?.coins ? 1 : 0);
      expect(line, id).not.toMatch(/undefined|%/);
    }
  });
  it('says what is good about it, and the catch wherever there is one, each with a picture', () => {
    for (const [lang, t] of both) for (const id of ITEM_IDS) {
      const { good, bad } = glanceOf(id, t);
      expect(good.length, `${id} ${lang}`).toBeGreaterThan(0);
      expect(bad.length > 0, `${id} ${lang}`).toBe(hasCatch(id));
      for (const { sign, text } of [...good, ...bad]) { expect(sign, `${id} ${lang}`).toMatch(/^<(img|svg)/); expect(text, id).toMatch(/^[A-ZÄÖÜ0-9]/); }
    }
  });
  it('leaves nothing out, unless somebody has written the half in other words', () => {
    for (const [, t] of both) for (const id of ITEM_IDS) {
      const { mods, next = {}, nextWave = {}, everyWave = {}, grows = {}, wins, coins } = item(id), own = t.glance.items[id], { good, bad } = glanceOf(id, t);
      if (own) continue;
      expect(good.length + bad.length, id).toBe([mods, next, nextWave, everyWave, grows, wins?.mods ?? {}].reduce((n, x) => n + Object.keys(x).length, 0) + (wins ? 1 : 0) + (coins ? 1 : 0) + (wins?.coins ? 1 : 0));
    }
  });
});

describe('An ability at a glance', () => {
  for (const [lang, t] of both) it(`${lang}: what it does in ${GLANCE_MOST} characters, and what a level brings in ${LINE_MOST}`, () => {
    for (const id of ABILITY_IDS) {
      for (const short of [t.abilities[id].short, t.arena.words.abilities[id]?.short ?? t.abilities[id].short]) {
        expect(short.length, `${id}: ${short}`).toBeLessThanOrEqual(GLANCE_MOST);
        expect(short, id).toMatch(/^[^\d%.!?]+\.$/);
      }
      expect(t.arena.words.abilities[id]?.short ?? t.abilities[id].short, `${id} is read in the arena as well`).not.toMatch(/zombie/i);
      for (const [n, level] of (t.levels[id] ?? []).entries()) {
        const { line, lineArena, what } = level as Partial<LevelText>;
        if (!n || !what) continue;
        for (const l of [line, lineArena ?? line]) {
          expect(l, `${id} ${n + 1} has no line`).toBeTruthy();
          expect(l!.length, `${id} ${n + 1}: ${l}`).toBeLessThanOrEqual(LINE_MOST);
          expect(l, `${id} ${n + 1}: one sentence without numbers`).toMatch(/^[^\d%.!?;]+\.$/);
          expect(l, `${id} ${n + 1}`).not.toMatch(/zombie/i);
        }
      }
    }
  });
});

describe('A weapon that is new', () => {
  it(`says in ${GLANCE_MOST} characters what it is, in the question before it takes the place of another one`, () => {
    for (const [lang, t] of both) for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((w) => !isPrize(w) && WEAPONS[w].kind !== 'tool')) {
      const { short, desc } = { ...t.weapons[id], ...t.arena.words.weapons[id] };
      expect((short ?? desc).length, `${id} ${lang}: ${short ?? desc}`).toBeLessThanOrEqual(GLANCE_MOST);
    }
  });
});
