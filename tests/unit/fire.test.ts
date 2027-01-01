/** Fire damage, fires that slow and fires that jump further: what they count for, and who gets them offered */
import { describe, expect, it, vi } from 'vitest';
import type { CharacterId, ItemId, WeaponId } from '../../src/sim/content';
import type { Player } from '../../src/sim/sim';
import { FIRE, scene, useOf, type Scene } from './levels/scene';

vi.stubGlobal('location', { search: '?lang=en' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { BURN, BURNS, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, MIRE_MOST, FIRE: SPREAD, ITEMS, LEAP_MOST, ZONES, isBoss, item } = await import('../../src/sim/content');
const { heat, ignite } = await import('../../src/sim/burn'), { burning, helps, isFiery, kindles, warmer } = await import('../../src/sim/benefit'), { presents } = await import('../../src/sim/spoils');
const { addZone } = await import('../../src/sim/units'), { SOURCE } = await import('../../src/sim/tally'), { loadSim, saveSim } = await import('../../src/sim/save'), { Sim } = await import('../../src/sim/sim');
const { Writer, decodeSnapshot, encodeSnapshot } = await import('../../src/net/protocol');
const { offerLine, offerPage } = await import('../../src/offers'), { weaponValues } = await import('../../src/values'), { t } = await import('../../src/i18n');

const FIERY = (Object.keys(ITEMS) as ItemId[]).filter(isFiery);
const index = (s: Scene, id: number): number => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
/** What lies in the hit, and what the fire does per second and for how long */
function struck(weapon: WeaponId, change: (p: Player) => void): { hit: number; dps: number; seconds: number } {
  const s = scene('survivor', { weapon: [weapon, 1] }), z = s.dummy(s.p.x + 60, s.p.y);
  s.p.stats.crit = 0;
  change(s.p);
  for (let n = 0; n < 60 && !(s.sim.zburn[index(s, z)]! > 0); n++) s.run(1, FIRE);
  return { hit: 1e6 - s.hp(z), dps: s.sim.zbdps[index(s, z)]!, seconds: s.sim.zburn[index(s, z)]! };
}

describe('A hit grows with ranged or melee, burning with fire', () => {
  for (const [id, own] of [['flamer', 'ranged'], ['sprayer', 'ranged'], ['torch', 'melee'], ['monowire', 'melee'], ['twinwire', 'melee'], ['longwire', 'melee']] as const) it(id, () => {
    const plain = struck(id, () => {}), fire = struck(id, (p) => { p.stats.fire += 50; }), kind = struck(id, (p) => { p.stats[own] += 50; }), both = struck(id, (p) => { p.stats.damage += 50; });
    // Counted down from a million, so the hits are not quite exact
    const grows = (by: typeof plain, hit: number, dps: number) => { expect(by.hit / plain.hit).toBeCloseTo(hit, 1); expect(by.dps / plain.dps).toBeCloseTo(dps, 3); };
    grows(fire, 1, 1.5);
    grows(kind, 1.5, 1);
    grows(both, 1.5, 1.5);
  });

  it('abilities and burning ground as well', () => {
    const s = scene('pyro', {}), { p, sim } = s, before = heat(p, 'inferno' as WeaponId);
    const lit = () => { const z = s.dummy(p.x + 200, p.y); addZone(sim, p, 'oil', p.x + 200, p.y, 1); s.run(9); const dps = sim.zbdps[index(s, z)]!; sim.zones = []; sim.zhp[index(s, z)] = 0; s.run(1); return dps; };
    const plain = lit();
    expect(plain).toBeGreaterThan(ZONES.oil.damage * 0.9);
    p.stats.fire += 100;
    expect(heat(p, 'inferno' as WeaponId)).toBeCloseTo(before * 2);
    expect(lit()).toBeCloseTo(plain * 2);
    expect(useOf('inferno')).toBeTruthy();
  });

  it('what comes out of a crate burns the same in all hands', () => {
    const s = scene('survivor', {}), { sim, p } = s, z = s.dummy(p.x + 300, p.y);
    Object.assign(p.stats, { fire: 300, mire: 30, leap: 4 });
    ignite(sim, index(s, z), 3, 10, p.id, SOURCE.firehose, 1);
    expect(sim.zburn[index(s, z)]).toBeCloseTo(3);
    s.run(1);
    expect(sim.zmire[index(s, z)]).toBe(0);
  });
});

describe('Slower, and further', () => {
  /** How much slower somebody in the fire of a player with so much pitch walks */
  const slowed = (mire: number, type = 0, more: (s: Scene, x: number, y: number) => void = () => {}): number => {
    const s = scene('survivor', {}), { sim, p } = s, z = s.dummy(p.x + 300, p.y, 1e6, type);
    p.stats.mire = mire;
    ignite(sim, index(s, z), 3, 5, p.id, SOURCE.flamer, 0);
    more(s, p.x + 300, p.y);
    s.run(1);
    expect(sim.zmire[index(s, z)]).toBe(mire && !isBoss(type) ? 1 : 0);
    return sim.zslow[index(s, z)]!;
  };

  it('whoever burns walks slower, with a limit, and a boss does not', () => {
    expect([slowed(0), slowed(15), slowed(30), slowed(1e6)].map((n) => Math.round(n * 100))).toEqual([0, 15, 30, MIRE_MOST]);
    expect(slowed(30, 5)).toBe(0);
  });

  it('of everything that slows the strongest counts', () => {
    const tar = (s: Scene, x: number, y: number) => { addZone(s.sim, s.p, 'tar', x, y, 1); };
    expect(slowed(15, 0, tar)).toBeCloseTo(Math.max(0.15, ZONES.tar.slow));
  });

  it('only as long as they burn', () => {
    const s = scene('survivor', {}), { sim, p } = s, z = s.dummy(p.x + 300, p.y);
    p.stats.mire = 15;
    ignite(sim, index(s, z), 0.5, 5, p.id, SOURCE.flamer, 0);
    s.run(40);
    expect([sim.zmire[index(s, z)], sim.zslow[index(s, z)]]).toEqual([0, 0]);
  });

  it('jumps to one more at a time, with a limit', () => {
    const caught = (leap: number): number => {
      const s = scene('survivor', {}), { sim, p } = s;
      p.stats.leap = leap;
      const middle = s.dummy(p.x + 300, p.y);
      for (let n = 0; n < 12; n++) s.dummy(p.x + 300 + Math.cos((n * Math.PI) / 6) * 26, p.y + Math.sin((n * Math.PI) / 6) * 26);
      ignite(sim, index(s, middle), 3, 5, p.id, SOURCE.flamer, 1);
      // Right before it tries, so that nobody has been pushed away yet
      while ((sim.tick + middle + 1) % Math.round(SPREAD.every * 60)) sim.tick++;
      for (let n = 0; n < 3; n++) { s.run(1); const lit = [...sim.zburn.subarray(0, sim.zn)].filter((b) => b > 0).length - 1; if (lit > 0) return lit; }
      return 0;
    };
    expect([caught(0), caught(1), caught(2), caught(1e6)]).toEqual([2, 3, 4, 2 + LEAP_MOST]);
  });

  it('everybody else sees who walks in pitch, and the sparks', () => {
    const s = scene('survivor', {}), { sim, p } = s, all = Array.from({ length: 20 }, (_, n) => s.dummy(p.x + 200 + n * 9, p.y));
    p.stats.mire = 15;
    for (const [n, z] of all.entries()) if (n % 3) ignite(sim, index(s, z), 3, 5, p.id, n % 2 ? SOURCE.flamer : SOURCE.firehose, 0);
    s.run(1);
    const spark = { t: 'catches', x: 10, y: 20, tx: 30, ty: 40 } as const;
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 0, shopLeft: 0, bots: new Set(), own: new Set(), events: [spark], area: { l: 0, r: 9e3, t: 0, b: 9e3 } }));
    expect([...snap.mired].sort((a, b) => a - b)).toEqual(all.filter((_, n) => n % 3 && n % 2));
    expect(snap.events).toEqual([spark]);
  });

  it('a saved game from before has what its character starts with', () => {
    const sim = new Sim(3, 1), data = JSON.parse(JSON.stringify(saveSim(sim)));
    for (const k of ['fire', 'mire', 'leap']) delete data.players[0].stats[k];
    const { stats } = loadSim(data).players[0]!;
    expect([stats.fire, stats.mire, stats.leap]).toEqual([0, 0, 0]);
  });
});

describe('The items', () => {
  const offered = (char: CharacterId, change: (p: Player) => void = () => {}): Map<string, number> => {
    const sim = new Sim(7, 1, { characters: [char] }), p = sim.players[0]!, all = new Map<string, number>();
    change(p);
    sim.openShop();
    p.money = 1e9;
    for (let n = 0; n < 1500; n++) { for (const o of p.offers) all.set(o.id, (all.get(o.id) ?? 0) + 1); sim.reroll(p.id); }
    return all;
  };

  it('are one of the first, two of the second and one of the third rarity, and each changes one thing', () => {
    expect(FIERY.map((id) => item(id).rarity).sort()).toEqual([0, 1, 1, 2]);
    for (const id of FIERY) expect(Object.values(item(id).mods).filter((n) => n > 0), id).toHaveLength(1);
  });

  /** Somebody who has done all their damage with one weapon of this level */
  const armed = (id: WeaponId, tier: number, change: (p: Player) => void = () => {}) => (p: Player): void => {
    p.weapons = [{ id, tier }];
    p.total.by[id] = { damage: 1e4, kills: 0, uses: 0, tries: 0, hits: 0 };
    change(p);
  };

  it('are offered only to those who carry something that burns, and no more often than anything else', () => {
    const gunner = offered('gunner');
    for (const id of FIERY) expect([id, gunner.get(id) ?? 0]).toEqual([id, 0]);
    const all = offered('pyro', armed('molotov', 4)), often = all.get('matches')! / all.get('boots')!;
    expect(often).toBeGreaterThan(0.8);
    expect(often).toBeLessThan(1.25);
  });

  it('are only offered to somebody for whom they are worth their price', () => {
    const of = (id: WeaponId, tier: number, item: ItemId, change?: (p: Player) => void) => { const p = new Sim(1, 1, { characters: ['pyro'] }).players[0]!; armed(id, tier, change)(p); return kindles(p, item); };
    expect([of('sprayer', 1, 'matches'), of('flamer', 1, 'matches'), of('torch', 1, 'matches'), of('flamer', 1, 'bellows'), of('flamer', 1, 'pitch'), of('sprayer', 1, 'chili')]).toEqual([false, false, false, false, false, false]);
    expect([of('flaregun', 2, 'matches'), of('sprayer', 2, 'chili'), of('flaregun', 2, 'pitch'), of('flaregun', 2, 'bellows')]).toEqual([true, true, true, true]);
    // With a lot of it already, a little more is not much any more
    expect([of('sprayer', 2, 'chili', (p) => { p.stats.fire = 600; }), of('molotov', 4, 'matches'), of('bat', 1, 'boots')]).toEqual([false, true, true]);
  });

  it('say how much more damage a thing does in all, and not only its fire', () => {
    const p = new Sim(1, 1, { characters: ['pyro'] }).players[0]!;
    armed('sprayer', 1)(p);
    const thing = burning(p).find((g) => g.id === 'sprayer')!, part = BURNS.sprayer![0]!;
    expect(warmer(p, thing, 15)).toBeCloseTo(part * 0.15);
    p.stats.fire = 100;
    // Twice the fire already: 15 more on a hit of 1 - part and a fire of 2 * part
    expect(warmer(p, thing, 15)).toBeCloseTo((part * 0.15) / (1 + part));
  });

  it('every thing that burns has its share for every level', () => {
    for (const id of Object.keys(BURN) as WeaponId[]) if (id !== 'firehose') expect([id, BURNS[id]?.length]).toEqual([id, Object.hasOwn(WEAPONS, id) ? MAX_WEAPON_TIER : MAX_ABILITY_TIER]);
    expect(Object.values(BURNS).flat().every((n) => n >= 0 && n <= 1)).toBe(true);
  });

  it('a boss does not leave them to anybody else either', () => {
    const of = (char: CharacterId) => presents(new Sim(1, 1, { characters: [char] }).players[0]!, 2);
    expect(of('pyro')).toContain('chili');
    expect(of('gunner')).not.toContain('chili');
    expect(of('survivor')).not.toContain('chili');
  });

  it('say which things of the buyer get better', () => {
    const sim = new Sim(1, 1, { characters: ['livewire'] }), p = sim.players[0]!, o = { kind: 'item', id: 'matches', rarity: 0, price: 10, sold: false } as const;
    sim.openShop();
    const things = burning(p);
    expect(things.length).toBeGreaterThan(1);
    expect(offerLine(sim, o, p, 0, false).match(/<i class="aids">(.*?)<\/i>/)![1]!.match(/<(img|svg)/g)).toHaveLength(2);
    expect(offerLine(sim, o, p, 0, false)).toMatch(/class="aids">.*\+\d+%/);
    expect(offerLine(sim, { ...o, id: 'pitch' }, p, 0, false)).not.toMatch(/class="aids">[^%]*%[^%]*<\/i>/);
    const page = offerPage(sim, o, p, null, false);
    for (const { id } of things) expect(page, id).toContain((t.weapons as Record<string, { name: string }>)[id]?.name ?? (t.abilities as Record<string, { name: string }>)[id]!.name);
    expect(offerLine(sim, { ...o, id: 'boots' }, p, 0, false)).not.toContain('aids');
  });

  it('are of no use to whoever can never set anything on fire, or has all there is of it', () => {
    const of = (char: CharacterId) => new Sim(1, 1, { characters: [char] }).players[0]!, pyro = of('pyro');
    expect(helps(of('gunner'), { kind: 'item', id: 'matches' })).toBe(false);
    for (const id of FIERY) expect(helps(pyro, { kind: 'item', id }), id).toBe(true);
    Object.assign(pyro.stats, { mire: MIRE_MOST, leap: LEAP_MOST });
    expect([helps(pyro, { kind: 'item', id: 'pitch' }), helps(pyro, { kind: 'item', id: 'bellows' })]).toEqual([false, false]);
  });

  it('show in the values of a weapon', () => {
    const { stats } = new Sim(1, 1).players[0]!, at = (label: string) => weaponValues('flamer', { ...stats, fire: 100 }).find((v) => v.label === label)!.at(1);
    expect(at(t.catalogue.values.burning)).toBe(String(BURN.flamer!.dps * 2));
  });
});
