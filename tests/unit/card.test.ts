import { beforeAll, describe, expect, it, vi } from 'vitest';
import { en as t } from '../../src/i18n/en';
import { CHARACTERS, arenaShare, type CharacterId } from '../../src/sim/content';

vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });

let detailPage: typeof import('../../src/card').detailPage, overviewPage: typeof import('../../src/card').overviewPage, starter: typeof import('../../src/info').starter, words: typeof import('../../src/words').words;
beforeAll(async () => {
  ({ detailPage, overviewPage } = await import('../../src/card'));
  ({ starter } = await import('../../src/info'));
  ({ words } = await import('../../src/words'));
  (await import('../../src/i18n')).setLang('en');
});

/** The text that is seen */
const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const IDS = Object.keys(CHARACTERS) as CharacterId[];
const labels = ['K1', 'K2', 'K3', 'K4'] as const;

describe('the card of a character', () => {
  it('names everything on both pages, in the words of the mode', () => {
    for (const id of IDS) for (const arena of [false, true]) {
      const c = CHARACTERS[id], said = words(arena), owner = { gear: starter(id), labels, wave: 0, through: arena ? arenaShare(id, 2, 1) : undefined };
      const names = [...c.weapons.map((w) => t.weapons[w].name), ...c.abilities.map((a) => t.abilities[a].name), said.passives[c.passive].name];
      const overview = plain(overviewPage(id, 0, arena)), details = plain(detailPage(id, 0, arena, owner));
      for (const s of [...names, said.characters[id].desc, ...said.characters[id].plus, ...said.characters[id].minus]) expect(overview, id).toContain(s);
      for (const s of [...names, ...c.weapons.map((w) => said.weapons[w].desc), ...c.abilities.flatMap((a) => [said.abilities[a].short, said.abilities[a].desc]), said.passives[c.passive].desc, ...labels]) expect(details, id).toContain(s);
      expect(overview + details, id).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
  it('compares the same three values of everybody, as a share of the highest', () => {
    const shares = IDS.map((id) => [...overviewPage(id, 0, false).matchAll(/--share:([\d.]+)/g)].map((m) => Number(m[1])));
    for (const all of shares) { expect(all).toHaveLength(3); for (const v of all) expect(v > 0 && v <= 1).toBe(true); }
    for (const i of [0, 1, 2]) expect(Math.max(...shares.map((all) => all[i]!))).toBe(1);
  });
  it('says in the details what differs from the normal values', () => {
    expect(plain(detailPage('ninja', 0, false, null))).toMatch(/Max health 75 .*Speed 108%/);
  });
});
