/** A choice has to be understood at a glance: the limits of "A choice at a glance" in docs/levels.md, for every weapon with two forms. */
import { describe, expect, it, vi } from 'vitest';
import { de } from '../../../src/i18n/de';
import { en } from '../../../src/i18n/en';
import { LINE_MOST, type LevelText } from '../../../src/i18n/levels/types';
import { WEAPONS, isPrize, type WeaponId } from '../../../src/sim/content';
import { formsOf, nextForms } from '../../../src/sim/forms';
import { entryOf, hasForms } from '../../../src/sim/levels';
import { PURPOSES } from '../../../src/sim/levels/types';
import { PreviewScene, purposeOf } from '../../../src/sim/preview';
import { climber, tierIn, wayTo } from '../../../src/sim/rung';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { PURPOSE_SIGNS } = await import('../../../src/levelwords');

const forked = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id) && hasForms(id));
/** The five entries that somebody writes: both forms of II and III, and IV */
const FORMS = [2, 10, 3, 19, 4];
const languages = { en, de };

describe('What a level is for', () => {
  it('has a word and a sign of its own, in every language', () => {
    for (const { purposes } of Object.values(languages)) {
      const words = PURPOSES.map((p) => purposes[p]);
      expect(new Set(words).size).toBe(PURPOSES.length);
      for (const w of words) expect(w.length, w).toBeLessThanOrEqual(12);
    }
    expect(new Set(PURPOSES.map((p) => PURPOSE_SIGNS[p])).size).toBe(PURPOSES.length);
  });
  for (const id of forked) it(`${id}: is said for every form, and the two of a choice are never for the same`, () => {
    for (const rung of FORMS) expect(PURPOSES, `${id} ${rung}`).toContain(purposeOf(id, rung));
    for (const from of [1, 2, 10]) {
      const [a, b] = nextForms({ id, ...climber(from) });
      expect(purposeOf(id, a!), `${id} ${a} or ${b}`).not.toBe(purposeOf(id, b!));
    }
  });
});

describe('What a card says', () => {
  for (const id of forked) for (const [lang, t] of Object.entries(languages)) it(`${id} ${lang}: one line of ${LINE_MOST} characters at most, without numbers`, () => {
    const names = FORMS.map((rung) => {
      const { name, line, lineArena } = wayTo<Partial<LevelText>>(t.levels[id]!, rung)[tierIn(rung) - 1]!, at = `${id} ${rung} ${lang}`;
      expect(name?.length, `${at}: the name fits onto a button`).toBeLessThanOrEqual(20);
      expect(line, at).toBeTruthy();
      for (const l of [line!, ...(lineArena ? [lineArena] : [])]) {
        expect(l.length, `${at}: ${l}`).toBeLessThanOrEqual(LINE_MOST);
        expect(l, at).toMatch(/^[^\d%]+\.$/);
        expect(l.match(/[.!?;]/g), `${at}: one sentence, one thing`).toHaveLength(1);
      }
      expect(lineArena ?? line, `${at} is read in the arena as well`).not.toMatch(/zombie|walker|schlurfer/i);
      return name;
    });
    expect(new Set(names).size, 'no name twice').toBe(FORMS.length);
  });
});

describe('The small picture', () => {
  it('of a shield has a knight who blocks and strikes back', () => {
    for (const id of ['buckler', 'kite', 'spiked', 'tower'] as const) {
      const s = new PreviewScene(id, 2);
      for (let round = 0; round < 2; round++) {
        const seen = new Set<string>();
        while (s.tick()) for (const e of s.sim.events) seen.add(e.t);
        expect([...seen], id).toEqual(expect.arrayContaining(['block', 'swing', 'hit']));
      }
    }
  });
  for (const id of forked) it(`${id}: every way hits somebody and shows what is special about it, every time`, () => {
    for (const rung of [2, 3, 4].flatMap((tier) => formsOf(id, tier))) {
      const s = new PreviewScene(id, rung), at = `${id} ${rung}`, { seconds } = s.scene;
      expect(seconds, `${at}: longer, and nobody waits for it`).toBeLessThanOrEqual(3.5);
      for (let round = 0; round < 2; round++) {
        let hits = 0, told = 0;
        while (s.tick()) { hits += s.sim.events.filter((e) => e.t === 'hit').length; if (s.telling) told++; }
        expect(hits, at).toBeGreaterThan(0);
        expect(told, `${at}: the moment for a picture that does not move`).toBe(1);
      }
      const { left, right } = s.frame;
      expect(right - left, `${at}: too far away to see anything`).toBeLessThanOrEqual(480);
    }
    expect(entryOf(id, 2)).toBeTruthy();
  });
});
