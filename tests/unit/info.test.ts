import { beforeAll, describe, expect, it, vi } from 'vitest';
import { de } from '../../src/i18n/de';
import { en } from '../../src/i18n/en';
import { place, type Box } from '../../src/infobox';
import { ABILITIES, BASE_STATS, CHARACTERS, ITEMS, PASSIVES, WEAPONS, ZOMBIES, type ItemId, type Stats } from '../../src/sim/content';
import { SCENES } from '../../src/sim/scenes';
import { Sim } from '../../src/sim/sim';
import { statRow } from '../../src/statinfo';

vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });

let info: typeof import('../../src/info'), setLang: typeof import('../../src/i18n').setLang;
beforeAll(async () => {
  info = await import('../../src/info');
  ({ setLang } = await import('../../src/i18n'));
});
const ref = (...a: Parameters<typeof info.about>) => /"(.*)"/.exec(info.about(...a))![1]!;

describe('Info box', () => {
  for (const [lang, t] of [['en', en], ['de', de]] as const) it(`explains everything there is (${lang})`, () => {
    setLang(lang);
    const all: [Parameters<typeof info.about>[0], object, (id: string) => string][] = [
      ['weapon', WEAPONS, (id) => t.weapons[id as keyof typeof WEAPONS].desc], ['ability', ABILITIES, (id) => t.abilities[id as keyof typeof ABILITIES].desc],
      ['character', CHARACTERS, (id) => t.characters[id as keyof typeof CHARACTERS].plus[0]!], ['passive', PASSIVES, (id) => t.passives[id as keyof typeof PASSIVES].desc],
      ['item', ITEMS, (id) => t.itemDescs[id as ItemId]], ['enemy', ZOMBIES, (id) => t.enemyDescs[Number(id)]!], ['stat', BASE_STATS, (id) => t.stats[id as keyof Stats]],
      ['note', t.info.notes, (id) => t.info.notes[id as keyof typeof t.info.notes]], ['scene', SCENES, () => t.info.scene],
    ];
    const owner = { gear: { ...info.starter('gunner'), items: { steak: 2, supply: 1 } as Partial<Record<ItemId, number>> }, wave: 3 };
    for (const [kind, ids, says] of all) for (const id of Object.keys(ids)) for (const pid of [undefined, 0]) {
      const html = info.describe(ref(kind, id, pid), () => owner);
      expect(html, `${kind} ${id}`).toContain(says(id));
      expect(html, `${kind} ${id}`).not.toMatch(/undefined|NaN|Infinity|null/);
    }
  });

  it('a shift between many and few zombies always comes with both numbers, before buying and in the notice', async () => {
    const { itemEffects, notice } = await import('../../src/omentext');
    const sim = new Sim(1, 2), [one, two] = sim.players as [Sim['players'][0], Sim['players'][0]];
    const says = [['en', '25% more zombies with 20% less health each', '36% fewer zombies with 56% more health each'], ['de', '25 % mehr Zombies mit je 20 % weniger Leben', '36 % weniger Zombies mit je 56 % mehr Leben']] as const;
    for (const [lang, soup, gyms] of says) {
      setLang(lang);
      // Neither good nor bad news
      expect(itemEffects('soup').at(-1)).toContain(`<span>${soup}</span>`);
      one.items = { gym: 2 };
      two.items = {};
      expect(notice(sim)).toContain(gyms);
      two.items = { soup: 2 };
      expect(notice(sim)).toBe('');
    }
    setLang('en');
  });

  it('uses the values, the level and the key of whoever has the thing', () => {
    setLang('en');
    const gear = info.starter('builder');
    gear.stats.ranged = 100;
    gear.weapons[1] = { id: 'pistol', tier: 1 };
    gear.abilities[1].tier = 3;
    const say = (...a: Parameters<typeof info.about>) => info.describe(ref(...a), () => ({ gear, labels: ['K1', 'K2', 'K3', 'K4'], wave: 1 }));
    expect(say('ability', 'wall', 0)).toMatch(/Level 3 of 5.*<kbd>K4<.*Pieces saved up<\/dt><dd>5</s);
    expect(say('weapon', 'pistol', 0)).toMatch(/Level 1 of 4.*<kbd>K2<.*Range<\/dt><dd>\d/s);
    expect(say('weapon', 'pistol', 0)).toContain(`<dd>${WEAPONS.pistol.damage * 2}</dd>`);
    expect(say('weapon', 'pistol', 0, 2)).toContain('Level 2 of 4');
    // Not in anybody's hands
    expect(say('weapon', 'smg', 0)).not.toContain('<kbd>');
    expect(say('weapon', 'pistol')).toContain(`<dd>${WEAPONS.pistol.damage}</dd>`);
  });

  it('says where a stat comes from', () => {
    setLang('en');
    const gear = { ...info.starter('acrobat'), items: { steak: 2 } };
    expect(info.describe(ref('stat', 'maxHp', 0), () => ({ gear, wave: 1 }))).toMatch(new RegExp(`Everybody</dt><dd>${BASE_STATS.maxHp}<.*Acrobat</dt><dd>-30<.*Old Steak ×2</span></dt><dd>\\+${ITEMS.steak.mods.maxHp * 2}<`, 's'));
  });

  it('says the same numbers as the table of all stats', () => {
    setLang('en');
    const gear = { ...info.starter('knight'), items: { boots: 2, supply: 1, feather: 9 } as Partial<Record<ItemId, number>> };
    for (const [id, n] of Object.entries(gear.items) as [ItemId, number][]) for (const [k, v] of Object.entries(ITEMS[id].mods) as [keyof Stats, number][]) gear.stats[k] += v * n;
    const say = (k: keyof Stats) => info.describe(ref('stat', k, 0), () => ({ gear, wave: 1 })).replace(/<img[^>]*>/g, '');
    expect(say('speed')).toMatch(/Everybody<\/dt><dd>100%<.*Knight<\/dt><dd>-10%<.*Running Shoes ×2<\/span><\/dt><dd>\+10%<.*Total<\/dt><dd><b>100%</s);
    expect(info.statTotal('speed', gear.stats.speed)).toBe('100%');
    expect(say('dodge')).toMatch(/\+54%<.*Total<\/dt><dd><b><small>max\.<\/small> 50%</s);
    expect(say('endless')).toMatch(/never run empty.*Total<\/dt><dd><b><svg/s);
    expect(info.describe(ref('stat', 'endless', 0), () => ({ gear: info.starter('knight'), wave: 1 }))).toContain('have to be reloaded');
  });

  it('the total health has its percent in it, and what ends with the wave says so', () => {
    setLang('en');
    const s = new Sim(3, 1), p = s.players[0]!, box = (k: keyof Stats) => info.describe(ref('stat', k, 0), () => ({ gear: p, wave: s.wave })).replace(/<img[^>]*>/g, '');
    for (const id of ['target', 'steak', 'oath', 'bell', 'timer'] as const) s.giveItem(p, id);
    expect(statRow('maxHp', p)).toMatchObject({ base: 100, total: 168 });
    expect(p.stats.maxHp).toBe(168);
    expect(box('maxHp')).toMatch(/Bullseye<\/span><\/dt><dd>\+50%<.*Total<\/dt><dd><b>168</s);
    expect(statRow('taken', p)).toMatchObject({ base: 0, change: 60, total: 60 });
    expect(box('taken')).toMatch(/Everybody<\/dt><dd>100%<.*Bullseye<\/span><\/dt><dd>\+20%<.*Blood Oath<\/span> <i class="brief">for one wave<\/i><\/dt><dd>\+40%<.*<b>160%/s);
    s.openShop();
    expect(box('taken')).not.toContain('for one wave');
    // What a bet has won stays
    expect(box('maxHp')).toMatch(/Blood Oath<\/span><\/dt><dd>\+20</);
  });

  it('stays inside of the window and off what it is about, wherever that is', () => {
    const size = { width: 320, height: 210 };
    for (const view of [{ width: 1920, height: 1080 }, { width: 1280, height: 640 }, { width: 700, height: 400 }, { width: 340, height: 300 }])
      for (let x = 0; x < view.width - 60; x += 35) for (let y = 0; y < view.height - 30; y += 25) for (const panel of [undefined, { left: 0, top: 0, right: 400, bottom: view.height }]) {
        if (panel && x + 60 > panel.right) continue;
        const anchor: Box = { left: x, top: y, right: x + 60, bottom: y + 30 }, p = place(anchor, size, view, panel), height = p.height ?? size.height;
        const where = JSON.stringify({ view, anchor, p });
        expect(p.left >= 0 && p.top >= 0 && p.left + size.width <= view.width && p.top + height <= view.height, where).toBe(true);
        expect(p.left >= anchor.right || p.left + size.width <= anchor.left || p.top >= anchor.bottom || p.top + height <= anchor.top, where).toBe(true);
      }
  });
});
