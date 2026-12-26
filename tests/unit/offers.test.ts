import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Offer, Player } from '../../src/sim/sim';
import type { Wanted } from '../../src/measure';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { currentLang, nextLang, t } = await import('../../src/i18n');
const { fightKnown, fightsFor, weaponFight } = await import('../../src/measure');
const { fightsOf, needsSlot, offerBox, offerLine, offerPage, healBox, lockable, places, target } = await import('../../src/offers');
const { statTotal } = await import('../../src/info');
const { ABILITIES, BASE_STATS, CHARACTERS, DEFAULT_CHARACTER, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, abilitySlot, fits, isPrize, item } = await import('../../src/sim/content');
const { Sim } = await import('../../src/sim/sim');
type WeaponId = keyof typeof WEAPONS;
type AbilityId = keyof typeof ABILITIES;
type ItemId = keyof typeof ITEMS;

/** Without the pictures, but something stands for each */
const text = (html: string) => html.replace(/<(img|svg)[^>]*>/g, '*').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** Every value of a table: what it is, now, then */
const values = (html: string) => [...html.matchAll(/<div class="pair"[^>]*><span>(.*?)<\/span><span>(.*?)<\/span><b class="\w*">(.*?)<\/b><b class="(\w*)">(.*?)<\/b>/g)].map(([, label, now, next, mood, by]) => ({ label: text(label!), now: text(now!), next: text(next!), mood, by: text(by!) }));
/** The labels of a line. The words in front of them do not count. */
const chips = (html: string) => [...html.matchAll(/<i class="(pos|neg|news|dim|)">(.*?)<\/i>/g)].map((m) => m[2]!);

function shop(char: keyof typeof CHARACTERS = DEFAULT_CHARACTER) {
  const sim = new Sim(1, 1, { characters: [char] });
  sim.openShop();
  sim.players[0]!.money = 1e6;
  return { sim, p: sim.players[0]! };
}
const weaponOffer = (id: WeaponId): Offer => ({ kind: 'weapon', id, rarity: 0, price: 10, sold: false });
const abilityOffer = (id: AbilityId): Offer => ({ kind: 'ability', id, rarity: 0, price: 10, sold: false });
const itemOffer = (id: ItemId): Offer => ({ kind: 'item', id, rarity: item(id).rarity, price: 10, sold: false });
function buy(sim: InstanceType<typeof Sim>, p: Player, o: Offer, slot: 0 | 1 = 0): Offer {
  p.offers = [o];
  sim.buy(p.id, 0, slot);
  expect(p.offers[0]!.sold, JSON.stringify(o)).toBe(true);
  return p.offers[0]!;
}
const CHARS = Object.keys(CHARACTERS) as (keyof typeof CHARACTERS)[];
const ITEM_IDS = Object.keys(ITEMS) as ItemId[], ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];
const WEAPON_IDS = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id));
/** Somebody who may carry it */
const carrier = (id: WeaponId) => CHARS.find((c) => fits(c, 0, id) || fits(c, 1, id))!;
const languages = (check: () => void) => { for (let n = 0; n < 2; n++) { check(); nextLang(); } };
afterEach(() => { while (currentLang() !== 'en') nextLang(); });

describe('An offer in the shop', () => {
  it('has at most three labels and says how many more there are, in every language', () => {
    const { sim, p } = shop();
    languages(() => {
      for (const o of [...ITEM_IDS.map(itemOffer), ...ABILITY_IDS.map(abilityOffer), ...WEAPON_IDS.map(weaponOffer)]) {
        for (const w of fightsOf(o, p, 0)) if (o.kind === 'weapon') weaponFight(...w);
        const all = chips(offerLine(sim, o, p, 0, 0, false)), more = all.filter((c) => /^\+\d+ (more|weitere)$/.test(c));
        expect(all.length - more.length, JSON.stringify(o)).toBeLessThanOrEqual(3);
        expect(all.length, JSON.stringify(o)).toBeGreaterThan(0);
      }
    });
  });

  it('never hides the catch: every time and condition has a label', () => {
    const { sim, p } = shop();
    const line = offerLine(sim, itemOffer('pandora'), p, 0, 0, false);
    expect(line).toContain(t.shop.brief.next);
    expect(line).toContain(t.shop.brief.wins);
  });

  it('shows the stats that an item really leads to', () => {
    for (const id of ITEM_IDS) {
      const { sim, p } = shop(), o = itemOffer(id), page = offerPage(sim, o, p, 0, false), box = offerBox(sim, o, p, 0);
      const keys = [...page.matchAll(/data-info="stat:(\w+):/g)].map((m) => m[1] as keyof typeof BASE_STATS), shown = values(page);
      expect(shown.length, id).toBe(keys.length);
      const before = keys.map((k) => statTotal(k, p.stats[k]));
      p.offers = [o];
      sim.buy(p.id, 0, 0);
      if (!p.offers[0]!.sold) continue; // of no use to this one
      keys.forEach((k, i) => {
        expect(shown[i]!.now, `${id} ${k}`).toBe(text(before[i]!) || '–');
        expect(shown[i]!.next, `${id} ${k}`).toBe(text(statTotal(k, p.stats[k])) || '–');
      });
      expect(values(box).map((v) => v.next), id).toEqual(shown.map((v) => v.next));
    }
  });

  it('shows the values that the next level of a weapon and an ability really has, and keeps its level when it is sold', () => {
    const check = (sim: InstanceType<typeof Sim>, p: Player, o: Offer, what: string) => {
      for (const w of fightsOf(o, p, 0)) weaponFight(...w);
      const before = offerPage(sim, o, p, 0, false), next = new Map(values(before.split('</section>')[0]!).map((v) => [v.label, v.next]));
      const title = before.match(/<div><strong>.*?<\/strong><b>(.*?)<\/b>/)![1];
      const after = offerPage(sim, buy(sim, p, o), p, 0, false);
      expect(after.match(/<div><strong>.*?<\/strong><b>(.*?)<\/b>/)![1], what).toBe(title);
      expect(after, what).toContain(t.shop.sold);
      const own = values(after.split('</section>')[0]!);
      expect(own.length, what).toBeGreaterThan(0);
      // What was measured in a fight stands there in place of what is on paper
      for (const v of own) if (next.has(v.label)) expect(next.get(v.label), `${what}: ${v.label}`).toBe(v.next);
    };
    for (const id of ABILITY_IDS) {
      const { sim, p } = shop();
      p.abilities[abilitySlot(id)] = { id, tier: 1 };
      for (let n = 2; n <= MAX_ABILITY_TIER; n++) check(sim, p, abilityOffer(id), `${id} ${n}`);
    }
    for (const id of WEAPON_IDS) {
      const { sim, p } = shop(carrier(id)), slot = fits(p.char, 0, id) ? 0 : 1;
      p.weapons[slot] = { id, tier: 1 };
      for (let n = 2; n <= MAX_WEAPON_TIER; n++) check(sim, p, weaponOffer(id), `${id} ${n}`);
    }
  });

  it('asks which weapon a new one replaces only where there are two, and marks the only one otherwise', () => {
    for (const char of CHARS) for (const id of WEAPON_IDS) {
      const { sim, p } = shop(char), o = weaponOffer(id), both = fits(char, 0, id) && fits(char, 1, id);
      if (!fits(char, 0, id) && !fits(char, 1, id)) continue;
      const mine = p.weapons.some((w) => w.id === id), html = places(o, p, 0);
      expect(needsSlot(o, p), `${char} ${id}`).toBe(both && !mine);
      expect(html.match(/data-slot/g)?.length ?? 0, `${char} ${id}`).toBe(mine ? 0 : both ? 2 : 1);
      if (!mine) expect(html).toMatch(new RegExp(`data-slot="${target(o, p, 0)}" class="on"`));
      expect(sim.phase).toBe('shop');
    }
  });

  it('has the same lines before and after the fights were tried out, and then the measured numbers', () => {
    const { sim, p } = shop(), o = weaponOffer('sledge'), id = 'sledge';
    p.weapons = [{ id: 'pistol', tier: 1 }, { id: 'bat', tier: 1 }];
    p.stats.damage += 3; // nobody has asked for these before
    const wait = offerBox(sim, o, p, 0);
    expect(values(wait).map((v) => v.now)).toEqual(['…', '…', '…', '…']);
    for (const w of fightsOf(o, p, 0)) weaponFight(...w);
    const done = values(offerBox(sim, o, p, 0));
    expect(done.map((v) => v.label)).toEqual(values(wait).map((v) => v.label));
    expect(done[0]!.next).toBe(Math.round(weaponFight(id, 1, p.stats).single).toString());
    expect(offerPage(sim, o, p, 0, false)).not.toContain('…');
  });

  it('has a page for everything in both languages, without anything left open', () => {
    const { sim, p } = shop();
    languages(() => {
      for (const o of [...ITEM_IDS.map(itemOffer), ...ABILITY_IDS.map(abilityOffer)]) for (const sold of [false, true]) {
        const html = offerLine(sim, { ...o, sold }, p, 0, 0, false) + offerPage(sim, { ...o, sold }, p, 0, false) + offerBox(sim, { ...o, sold }, p, 0);
        expect(html, JSON.stringify(o)).not.toMatch(/undefined|NaN|Infinity|\[object/);
      }
    });
  });
});

describe('What stands next to the offers', () => {
  it('first aid says what it does, or that nothing is missing', () => {
    const { p } = shop();
    p.hp = p.stats.maxHp;
    expect(text(healBox(p))).toBe(t.shop.fullHealth);
    p.hp = 20;
    expect(values(healBox(p))).toEqual([{ label: t.shop.medkit.tag, now: '20', next: '55', mood: 'pos', by: '+35' }]);
    expect(healBox(p)).toContain(t.shop.medkit.desc);
  });
  it('a line has a lock where it can be locked, and shows a locked one to whoever waits', () => {
    const { sim, p } = shop(), o = itemOffer('vest'), line = () => offerLine(sim, o, p, 0, 3, false);
    expect(line()).toContain(`data-lock="3" data-pad="lock" aria-label="${t.shop.lock}"`);
    o.locked = { level: 0 };
    expect(line()).toContain(t.shop.unlock);
    expect(line()).toMatch(/class="row offer r\d [^"]*locked"/);
    p.ready = true;
    expect(lockable(p, o)).toBe(false);
    expect(line()).toContain('<span class="lock on"><svg');
    p.ready = false;
    expect(lockable(p, { ...o, sold: true })).toBe(false);
  });
});

describe('Fights in slices', () => {
  it('end with the same numbers as in one go, the most urgent first, and what is no longer wanted is dropped', () => {
    const stats = { ...BASE_STATS, damage: BASE_STATS.damage + 7 }, first: Wanted = ['pistol', 1, stats], second: Wanted = ['bat', 1, stats];
    let calls = 0;
    while (!fightKnown(...first)) { fightsFor([first, second], 1); calls++; }
    expect(calls).toBeGreaterThan(1);
    const sliced = weaponFight(...first);
    fightsFor([], 1);
    expect(fightKnown(...second)).toBe(false);
    while (!fightKnown(...second)) fightsFor([second], 50);
    // The same fight in one go, under another name: the stats are equal in all that counts in it
    const again = weaponFight('pistol', 1, { ...stats, luck: stats.luck + 1 });
    expect(again).toEqual(sliced);
  });
});
