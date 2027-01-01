import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Offer, Player } from '../../src/sim/sim';
import type { Wanted } from '../../src/measure';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const i18n = await import('../../src/i18n'), { currentLang, nextLang } = i18n;
let { t } = i18n;
const { fightKnown, fightsFor, weaponFight } = await import('../../src/measure');
const { fightsOf, healPage, lockable, needsSlot, offerLine, offerPage, target } = await import('../../src/offers');
const { choosePage, gearPanel, mustChoose, owned, ownPage, refuses, swapPage, tile, wavesLeft } = await import('../../src/gear');
const { gearAt, levelPrice } = await import('../../src/sim/learning');
const { statTotal } = await import('../../src/info');
const { cooldownText } = await import('../../src/values');
const { BASE_STATS, CHARACTERS, LEARN, DEFAULT_CHARACTER, ITEMS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, fits, isPrize, item } = await import('../../src/sim/content');
const { glanceOf } = await import('../../src/omentext');
const { climber } = await import('../../src/sim/rung'), { nextForms } = await import('../../src/sim/forms');
const { Sim } = await import('../../src/sim/sim');
type WeaponId = keyof typeof WEAPONS;
type ItemId = keyof typeof ITEMS;

/** Without the pictures, but something stands for each */
const text = (html: string) => html.replace(/<(img|svg)[^>]*>/g, '*').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** Every value of a table: what it is, now, then */
const values = (html: string) => [...html.matchAll(/<div class="pair"><span>(.*?)<\/span><span>(.*?)<\/span><b class="\w*">(.*?)<\/b><b class="(\w*)">(.*?)<\/b>/g)].map(([, label, now, next, mood, by]) => ({ label: text(label!), now: text(now!), next: text(next!), mood, by: text(by!) }));
/** The labels of a line. The words in front of them do not count. */
const chips = (html: string) => [...html.matchAll(/<i class="(pos|neg|goes|form|dim|)">(.*?)<\/i>/g)].map((m) => m[2]!);

function shop(char: keyof typeof CHARACTERS = DEFAULT_CHARACTER) {
  const sim = new Sim(1, 1, { characters: [char] });
  sim.openShop();
  sim.players[0]!.money = 1e6;
  return { sim, p: sim.players[0]! };
}
const weaponOffer = (id: WeaponId, tier = 1): Offer => ({ kind: 'weapon', id, tier, rarity: 0, price: 10, sold: false });
const itemOffer = (id: ItemId): Offer => ({ kind: 'item', id, rarity: item(id).rarity, price: 10, sold: false });
function buy(sim: InstanceType<typeof Sim>, p: Player, o: Offer, slot: 0 | 1 = 0): Offer {
  p.offers = [o];
  sim.buy(p.id, 0, slot);
  expect(p.offers[0]!.sold, JSON.stringify(o)).toBe(true);
  return p.offers[0]!;
}
const CHARS = Object.keys(CHARACTERS) as (keyof typeof CHARACTERS)[];
const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
const WEAPON_IDS = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id));
/** Somebody who may carry it */
const carrier = (id: WeaponId) => CHARS.find((c) => fits(c, 0, id) || fits(c, 1, id))!;
const languages = (check: () => void) => { for (let n = 0; n < 2; n++) { check(); nextLang(); ({ t } = i18n); } };
afterEach(() => { while (currentLang() !== 'en') nextLang(); ({ t } = i18n); });

describe('An offer in the shop', () => {
  it('an item says what it does in full and in single words, and both have the catch', () => {
    const { sim, p } = shop();
    languages(() => {
      for (const id of ITEM_IDS) {
        const html = offerLine(sim, itemOffer(id), p, 0, false), full = html.match(/<p class="glance full.*?<\/p>/)![0], brief = html.match(/<p class="glance words.*?<\/p>/)![0];
        const caught = glanceOf(id, t, 1, true).bad;
        expect(text(full), id).toContain(glanceOf(id, t, 1, true).good[0]!.text);
        for (const { text: words, mood } of caught) expect(full, id).toContain(`<i class="${mood}">`), expect(text(full), id).toContain(words);
        expect(/class="(neg|both)"/.test(brief), id).toBe(caught.length > 0);
      }
    });
  });

  it('a weapon says its class, what it would replace and in words whether it is better, an item how many there are already', () => {
    languages(() => {
      for (const id of WEAPON_IDS) {
        const { sim, p } = shop(carrier(id)), o = weaponOffer(id, 2);
        if (p.weapons.some((w) => w.id === id)) continue;
        for (const w of fightsOf(o, p, null)) weaponFight(...w);
        const html = offerLine(sim, o, p, 0, false), [better, ...more] = chips(html), goes = more.pop(), old = p.weapons[target(o as Offer & { kind: 'weapon' }, p)];
        expect(goes, id).toBe(t.shop.instead(`${t.weapons[old.id].name} I`));
        expect(text(html), id).toContain(t.shop.classes[WEAPONS[id].cat]);
        // The numbers are in the details
        expect(better, id).toMatch(/^[^\d%…]+$/);
        expect(text(more.join()), id).not.toMatch(/[\d%]/);
      }
      const { sim, p } = shop(), line = () => text(offerLine(sim, itemOffer('scope'), p, 0, false));
      expect(line()).toContain(t.shop.first);
      p.items.scope = 3;
      expect(line()).toContain(t.shop.have('3'));
    });
  });

  it('shows the stats that an item really leads to', () => {
    for (const id of ITEM_IDS) {
      const { sim, p } = shop(), o = itemOffer(id), shown = values(offerPage(sim, o, p, null, false)), names = new Map((Object.keys(BASE_STATS) as (keyof typeof BASE_STATS)[]).map((k) => [t.stats[k], k]));
      const keys = shown.map((v) => names.get(v.label.replace(`${t.omens.next} `, '').replace(/\* ?/, ''))!), before = keys.map((k) => statTotal(k, p.stats[k]));
      expect(keys.every(Boolean), `${id}: ${shown.map((v) => v.label)}`).toBe(true);
      p.offers = [o];
      sim.buy(p.id, 0, 0);
      if (!p.offers[0]!.sold) continue; // of no use to this one
      keys.forEach((k, i) => {
        expect(shown[i]!.now, `${id} ${k}`).toBe(text(before[i]!) || '–');
        expect(shown[i]!.next, `${id} ${k}`).toBe(text(statTotal(k, p.stats[k])) || '–');
      });
    }
  });

  describe('shows the values that a new weapon really has, and keeps its level when it is sold', () => {
    const check = (sim: InstanceType<typeof Sim>, p: Player, o: Offer, what: string) => {
      for (const w of fightsOf(o, p, 0)) weaponFight(...w);
      const before = offerPage(sim, o, p, 0, false), next = new Map(values(before.split('</section>')[0]!).map((v) => [v.label, v.next]));
      const title = before.match(/<div><strong class="price">.*?<\/strong><b>(.*?)<\/b>/)![1];
      const after = offerPage(sim, buy(sim, p, o), p, 0, false);
      expect(after.match(/<div><strong class="price">.*?<\/strong><b>(.*?)<\/b>/)![1], what).toBe(title);
      expect(after, what).toContain(t.shop.sold);
      const own = values(after.split('</section>')[0]!);
      expect(own.length, what).toBeGreaterThan(0);
      // What was measured in a fight stands there in place of what is on paper
      for (const v of own) if (next.has(v.label)) expect(next.get(v.label), `${what}: ${v.label}`).toBe(v.next);
    };
    it.each(WEAPON_IDS)('%s', (id) => {
      const slot = fits(carrier(id), 0, id) ? 0 : 1;
      for (let n = 1; n <= MAX_WEAPON_TIER; n++) {
        const { sim, p } = shop(carrier(id));
        // Nobody can buy what they carry
        for (const w of p.weapons) if (w.id === id) w.id = 'vulcan';
        check(sim, p, weaponOffer(id, n), `${id} ${n}`);
      }
    });
  });

  it('asks which weapon goes only where there are two, and says before anybody has chosen which one it would be', () => {
    for (const char of CHARS) for (const id of WEAPON_IDS) {
      const { sim, p } = shop(char), o = weaponOffer(id) as Offer & { kind: 'weapon' }, both = fits(char, 0, id) && fits(char, 1, id);
      if ((!fits(char, 0, id) && !fits(char, 1, id)) || p.weapons.some((w) => w.id === id)) continue;
      const at = target(o, p), html = swapPage(sim, o, p, null), what = `${char} ${id}`;
      expect(fits(char, at, id), what).toBe(true);
      expect(needsSlot(o, p), what).toBe(both);
      expect(html.match(/data-slot/g)?.length ?? 0, what).toBe(both ? 2 : 0);
      if (both) expect(html, what).toContain(`data-slot="${at}" class="on"`);
      expect(target(o, p, 1), what).toBe(fits(char, 1, id) ? 1 : 0);
    }
    // The one of its kind, and of two the lower level
    const { p } = shop(), to = (a: WeaponId, b: WeaponId, tiers: [number, number], id: WeaponId) => { p.weapons = [{ id: a, tier: tiers[0] }, { id: b, tier: tiers[1] }]; return target(weaponOffer(id) as Offer & { kind: 'weapon' }, p); };
    expect([to('pistol', 'bat', [1, 3], 'katana'), to('bat', 'pistol', [1, 1], 'smg'), to('pistol', 'smg', [2, 1], 'shotgun'), to('pistol', 'smg', [1, 1], 'katana')]).toEqual([1, 1, 1, 0]);
  });

  it('the question before a swap says what is lost and what is won, with a table that says what its columns are', () => {
    languages(() => {
      const { sim, p } = shop(), o = weaponOffer('katana', 2) as Offer & { kind: 'weapon' };
      p.weapons = [{ id: 'pistol', tier: 2, xp: LEARN.needs[1]! + (LEARN.needs[2]! - LEARN.needs[1]!) / 2 }, { id: 'bat', tier: 1 }];
      for (const slot of [0, 1] as const) for (const w of fightsOf(o, p, slot)) weaponFight(...w);
      const html = swapPage(sim, o, p, 0), H = t.shop.heads;
      expect(text(html)).toContain(`${H.value} ${H.now} ${H.next} ${H.by}`);
      expect(html.match(/<u /g)!.length).toBe(2 * values(html).length);
      expect(text(html)).toContain(t.shop.swap.progress(`${t.weapons.pistol.name} II (${t.levels.pistol![1]!.name})`, currentLang() === 'de' ? '50 %' : '50%', 'III').replace(/\u00a0/g, ' '));
      expect(text(html)).toContain(t.levels.katana![1]!.line);
      // Nothing learnt yet: only the weapon itself is lost
      expect(text(swapPage(sim, o, p, 1))).toContain(`${t.shop.swap.lose} ${t.weapons.bat.name} I ${t.shop.swap.gain}`);
    });
  });

  it('has the same lines before and after the fights were tried out, and then the measured numbers', () => {
    const { sim, p } = shop(), id = 'sledge', o = weaponOffer(id) as Offer & { kind: 'weapon' };
    p.weapons = [{ id: 'pistol', tier: 1 }, { id: 'bat', tier: 1 }];
    p.stats.damage += 3; // nobody has asked for these before
    const wait = values(swapPage(sim, o, p, 0));
    expect(wait.map((v) => v.now)).toEqual(['…', '…', '…', '…']);
    for (const w of fightsOf(o, p, 0)) weaponFight(...w);
    const done = values(swapPage(sim, o, p, 0));
    expect(done.map((v) => v.label)).toEqual(wait.map((v) => v.label));
    expect(done[0]!.next).toBe(Math.round(weaponFight(id, 1, p.stats).single).toString());
    expect(offerPage(sim, o, p, 0, false)).not.toContain('…');
  });

  it('has a page for everything in both languages, without anything left open', () => {
    const { sim, p } = shop();
    languages(() => {
      for (const o of [...ITEM_IDS.map(itemOffer)]) for (const sold of [false, true]) {
        const html = offerLine(sim, { ...o, sold }, p, 0, false) + offerPage(sim, { ...o, sold }, p, 0, false);
        expect(html, JSON.stringify(o)).not.toMatch(/undefined|NaN|Infinity|\[object/);
      }
    });
  });
});

describe('What cannot be paid', () => {
  it('says how many coins are missing, in front of the price', () => {
    const { sim, p } = shop(), o = itemOffer('vest'), line = () => offerLine(sim, o, p, 0, false);
    for (const [money, missing] of [[10, 0], [9.9, 1], [3, 7], [0, 10]] as const) {
      p.money = money;
      expect(line().includes(' poor'), `${money} coins`).toBe(missing > 0);
      expect(text(line()).includes(t.shop.short(String(missing))), `${money} coins`).toBe(missing > 0);
    }
  });
  it('is not said of what is sold', () => {
    const { sim, p } = shop();
    p.money = 0;
    expect(offerLine(sim, { ...itemOffer('vest'), sold: true }, p, 0, false)).not.toContain('poor');
  });
});

describe('What stands next to the offers', () => {
  it('first aid says what it does, or that nothing is missing', () => {
    const { sim, p } = shop();
    p.hp = p.stats.maxHp;
    expect(text(healPage(sim, p))).toContain(t.shop.fullHealth);
    p.hp = 20;
    expect(values(healPage(sim, p))[0]).toEqual({ label: t.shop.medkit.tag, now: '20', next: '55', mood: 'pos', by: '+35' });
    expect(healPage(sim, p)).toContain(t.shop.medkit.desc);
  });
  it('a line has a lock where it can be locked, and shows a locked one to whoever waits', () => {
    const { sim, p } = shop(), o = itemOffer('vest'), line = () => offerLine(sim, o, p, 3, false);
    expect(line()).toContain(`data-lock="3" data-pad="lock" aria-label="${t.shop.lock}"`);
    o.locked = true;
    expect(line()).toContain(t.shop.unlock);
    expect(line()).toMatch(/class="row entry offer r\d [^"]*locked"/);
    p.ready = true;
    expect(lockable(p, o)).toBe(false);
    expect(line()).toContain('<span class="lock on"><svg');
    p.ready = false;
    expect(lockable(p, { ...o, sold: true })).toBe(false);
  });
});

describe('The own gear', () => {
  it('says how much sooner the next level of an ability comes back', () => {
    const { sim, p } = shop(), cooldown = (tier: number) => text(cooldownText('rage', tier));
    p.abilities[1] = { id: 'rage', tier: 1 };
    expect(values(ownPage(sim, p, 3, false))).toContainEqual(expect.objectContaining({ label: t.shop.cooldownName, now: cooldown(1), next: cooldown(2) }));
  });
  const learnt = (sim: InstanceType<typeof Sim>, xp: number, tier = 1) => { const p = sim.players[0]!; p.weapons = [{ id: 'pistol', tier, xp }, { id: 'bat', tier: 1 }]; return p; };
  it('says how far a weapon has come, what the next level brings by its name, and what it costs once it is unlocked', () => {
    languages(() => {
      const { sim } = shop(), G = t.shop.gear, form = t.levels.pistol![1]!, other = form.or!, first = () => text(gearPanel(sim, p, null, null)[1]!);
      const p = learnt(sim, LEARN.needs[1]! / 2);
      p.used = [LEARN.enough, 0, 0, 0];
      expect(wavesLeft(sim, p, 0)).toBe(2);
      expect(wavesLeft(sim, p, 1)).toBeNull();
      expect(first()).toContain(text(G.onTheWay(currentLang() === 'de' ? '50 %' : '50%', 'II', 2)));
      expect(first()).toContain(`${G.level('II')}: ${form.name} * ${t.purposes.one} ${form.line} ${G.level('II')}: ${other.name} * ${t.purposes.safe} ${other.line}`);
      expect(refuses(sim, p, gearAt(p, 0))).toBe(G.locked);
      p.weapons[0].xp = LEARN.needs[1]!;
      // One price for both, next to the level it is for
      expect(first()).toContain(`II ${levelPrice(sim, gearAt(p, 0))}*`);
      expect(first()).toContain(`${G.unlocked('II')} ${form.name} * ${t.purposes.one} ${form.line} ${other.name} * ${t.purposes.safe} ${other.line}`);
      expect(refuses(sim, p, gearAt(p, 0))).toBe('');
      p.money = 1;
      expect(refuses(sim, p, gearAt(p, 0))).toBe(t.shop.poor);
      expect(text(gearPanel(sim, p, null, 0)[1]!)).toContain(t.shop.poor);
      p.weapons[0].tier = MAX_WEAPON_TIER;
      expect(first()).toContain(G.perfect);
      expect(first()).not.toContain(form.line!);
    });
  });

  it('says the same about an ability, with the same bar', () => {
    const { sim, p } = shop(), G = t.shop.gear, line = () => gearPanel(sim, p, null, null)[3]!;
    p.used = [0, 0, LEARN.enough, 0];
    p.abilities[0].xp = LEARN.abilities[1]! / 2;
    expect(wavesLeft(sim, p, 2)).toBe(1);
    expect(text(line())).toContain(text(G.onTheWay('50%', 'II', 1)));
    expect(line()).toContain('class="learn"');
    expect(line()).not.toContain('class="price cost"');
    expect([refuses(sim, p, gearAt(p, 2)), text(ownPage(sim, p, 2, false)).includes(G.learning)]).toEqual([G.locked, true]);
    p.abilities[0].xp = LEARN.abilities[1]!;
    expect(text(line())).toContain(G.unlocked('II'));
    expect(line()).not.toContain('class="learn"');
    expect(refuses(sim, p, gearAt(p, 2))).toBe('');
  });

  it('marks the weapon that would make way, and only that one', () => {
    const { sim, p } = shop(), panel = gearPanel(sim, p, 1, null);
    expect(panel.map((x) => /class="entry held[^"]* goes"/.test(x))).toEqual([false, false, true, false, false, false]);
    expect(text(panel[2]!)).toContain(t.shop.gear.goes);
  });

  it('has a page about everything', () => {
    languages(() => {
      const { sim, p } = shop();
      p.items = { scope: 3, vest: 1 };
      expect(owned(p)).toHaveLength(7);
      for (const at of owned(p).keys()) {
        const html = ownPage(sim, p, at, false);
        expect(html, String(at)).not.toMatch(/undefined|NaN|\[object/);
        expect(html, String(at)).toContain('<p>');
      }
      expect(text(ownPage(sim, p, 5, false))).toContain(t.shop.have('3'));
    });
  });

  // One for each, together they need half a minute on a slow machine
  it.each(CHARS)('has a page with the values that the next level really has: %s', (char) => {
    for (const at of [0, 1, 2, 3] as const) {
      const { sim, p } = shop(char), page = () => values(ownPage(sim, p, at, false));
      const most = at < 2 ? MAX_WEAPON_TIER : MAX_ABILITY_TIER, g = at < 2 ? p.weapons[at as 0 | 1] : p.abilities[(at - 2) as 0 | 1];
      for (let tier = 1; tier < most - 1; tier++) {
        if (tier === 1) g.tier = 1;
        if (at < 2) for (const n of [tier, tier + 1, tier + 2]) if (WEAPONS[p.weapons[at as 0 | 1].id].kind === 'ranged' || WEAPONS[p.weapons[at as 0 | 1].id].kind === 'melee') weaponFight(p.weapons[at as 0 | 1].id, n, p.stats);
        // With two forms the numbers of the second one come last, in a table of their own
        const forms = at < 2 ? nextForms(p.weapons[at as 0 | 1]).length : 1, tables = ownPage(sim, p, at, false).split('</section>')[0]!.split('<div class="pairs">').slice(1);
        const then = new Map((tables.length < forms ? [] : values(tables.at(-1)!)).map((v) => [v.label, v.next]));
        Object.assign(g, at < 2 ? climber(nextForms(p.weapons[at as 0 | 1]).at(-1)!) : { tier: tier + 1 });
        for (const v of page()) if (then.has(v.label)) expect(v.now || v.next, `${char} ${g.id} ${tier}: ${v.label}`).toBe(then.get(v.label));
      }
    }
  });

  it('has room for two things that the next level can be, at the same price', () => {
    const { sim } = shop(), p = learnt(sim, LEARN.needs[1]!), step = (name: string) => ({ rung: 2, picture: '<img>', name, line: `${name} does this.`, price: 20 }), two = [step('One'), step('Two')];
    const small = tile(sim, p, 0, false, false, two);
    expect(small.match(/class="new"/g)).toHaveLength(2);
    expect(small.match(/class="price cost"/g)).toHaveLength(1);
    expect(text(small)).toContain('One does this.');
  });

  it('asks which of two forms at a glance: a name, a word, a picture and a line each, and everything else only for the details', () => {
    languages(() => {
      const { sim } = shop(), p = learnt(sim, 1e4), S = t.shop.swap, form = t.levels.pistol![1]!;
      expect(mustChoose(sim, gearAt(p, 0))).toBe(true);
      const page = choosePage(sim, p, 0, false), all = choosePage(sim, p, 0, true), sides = page.split('data-slot=').slice(1).map(text);
      expect(sides).toHaveLength(2);
      expect(page).not.toContain('class="on"');
      expect(text(page)).toContain(S.stays);
      for (const [n, { name, line, what }] of [form, form.or!].entries()) {
        const word = t.purposes[n ? 'safe' : 'one'];
        expect(sides[n]!.replace(/^.*?> | <button.*$/g, '')).toBe(`${name} * ${word} ${line}`);
        expect(page).toContain(`data-show="pistol ${n ? 10 : 2}"`);
        const long = all.split('data-slot=')[n + 1]!;
        expect(text(long)).toContain(`${name} * ${word} ${what}`);
        expect(long).toContain('class="pair"');
        expect(long).not.toContain('<canvas');
      }
      // Also without the coins for it, but not before it is unlocked, and not where there is only one
      p.money = 0;
      expect(mustChoose(sim, gearAt(p, 0))).toBe(true);
      p.weapons[0].xp = 0;
      expect(mustChoose(sim, gearAt(p, 0))).toBe(false);
      p.weapons[0] = { id: 'pistol', tier: 3, forms: 1, xp: 1e4 };
      expect(mustChoose(sim, gearAt(p, 0))).toBe(false);
      // The way that was chosen stands in the panel and on the page
      for (const html of [gearPanel(sim, p, null, null)[1]!, ownPage(sim, p, 0, false)]) expect(text(html)).toContain(`${form.or!.name} · ${t.levels.pistol![2]!.name}`);
    });
  });

  it('a weapon in the shop says which form it has', () => {
    const { sim, p } = shop(), said = (forms: number) => { const o = { ...weaponOffer('pistol', 2), forms } as Offer; return text(offerLine(sim, o, p)); };
    expect(said(0)).toContain('Last Word');
    expect(said(1)).toContain('Elbow Room');
    expect(said(1)).not.toContain('Last Word');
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
