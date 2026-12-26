import { describe, expect, it } from 'vitest';
import { ARENA, MAX_WEAPON_TIER, OFFERS, upgradePrice, type ItemId } from '../../src/sim/content';
import { isOdd } from '../../src/sim/omens';
import { Sim, type Mode, type Offer } from '../../src/sim/sim';
import { extra, usual } from './usual';

function shop(seed = 1, mode: Mode = 'waves', players = 1): Sim {
  const s = new Sim(seed, players, { mode, rounds: ARENA.rounds.at(-1) ?? 5 });
  s.openShop();
  for (const p of s.players) p.money = 1e6;
  return s;
}
const ids = (all: readonly Offer[]) => all.map((o) => o.id);
/** An offer as it was, without the lock */
const plain = ({ locked: _, ...o }: Offer) => o;
const weaponAt = (s: Sim, index: number, id: 'katana' | 'pistol' | 'shotgun', price = 100): Offer => (s.players[0]!.offers[index] = { kind: 'weapon', id, rarity: 0, price, sold: false });

describe('A locked offer', () => {
  it('stays in its place at the same price when the others are rerolled, and in the next shop', () => {
    for (const mode of ['waves', 'arena'] as const) for (let seed = 1; seed <= 20; seed++) {
      const s = shop(seed, mode, 2), p = s.players[0]!, at = seed % OFFERS, before = structuredClone(p.offers);
      expect(s.lock(0, at, true)).toBe(true);
      expect(s.reroll(0)).toBe(true);
      expect(plain(p.offers[at]!)).toEqual(before[at]);
      expect(ids(p.offers)).not.toEqual(ids(before));
      s.wave += 3;
      s.openShop();
      expect(plain(p.offers[at]!)).toEqual(before[at]);
      expect(p.offers[at]!.locked).toBeTruthy();
      // Nobody else has it
      expect(s.players[1]!.offers.some((o) => o.locked)).toBe(false);
      expect(s.lock(0, at, false)).toBe(true);
      expect(p.offers[at]).toEqual(before[at]);
    }
  });

  it('never comes a second time, and there are always as many as usual', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = shop(seed), p = s.players[0]!;
      for (let n = 0; n < 12; n++) {
        for (const i of p.offers.keys()) s.lock(0, i, (seed * 7 + n * 3 + i) % 3 === 0);
        const kept = p.offers.map((o) => (o.locked ? o.id : null));
        expect(s.reroll(0)).toBe(true);
        expect(new Set(ids(p.offers)).size, `${seed} ${n}`).toBe(p.offers.length);
        expect(usual(p)).toHaveLength(OFFERS);
        expect(extra(p).length).toBeLessThanOrEqual(1);
        expect(p.offers.filter((o) => o.kind === 'ability')).toHaveLength(1);
        kept.forEach((id, i) => { if (id) expect(p.offers[i]!.id).toBe(id); });
      }
    }
  });

  it('with a catch keeps its place as well, and no second one comes', () => {
    let seen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = shop(seed), p = s.players[0]!, [odd] = extra(p);
      if (!odd) continue;
      seen++;
      const at = p.offers.indexOf(odd);
      s.lock(0, at, true);
      for (let n = 0; n < 10; n++) { s.reroll(0); expect(extra(p)).toEqual([odd]); expect(p.offers.indexOf(odd)).toBe(at); }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('everything locked: nothing to reroll and nothing to pay, until one is free again', () => {
    const s = shop(2), p = s.players[0]!;
    for (const i of p.offers.keys()) expect(s.lock(0, i, true)).toBe(true);
    const before = structuredClone(p.offers), { money } = p;
    expect([s.allLocked(p), s.reroll(0), p.money, p.rerolls]).toEqual([true, false, money, 0]);
    s.openShop();
    expect(p.offers).toEqual(before);
    s.lock(0, 1, false);
    expect([s.allLocked(p), s.reroll(0)]).toEqual([false, true]);
    expect(p.offers.filter((_, i) => i !== 1)).toEqual(before.filter((_, i) => i !== 1));
  });

  it('is free again when it has been bought, and when it does not help any more', () => {
    const s = shop(3), p = s.players[0]!;
    p.offers[0] = { kind: 'item', id: 'vest' satisfies ItemId, rarity: 1, price: 5, sold: false };
    s.lock(0, 0, true);
    expect(s.buy(0, 0)).toBe(true);
    expect([p.offers[0]!.sold, p.offers[0]!.locked]).toEqual([true, undefined]);
    expect(s.lock(0, 0, true)).toBe(false);
    weaponAt(s, 1, 'pistol');
    expect(s.lock(0, 1, true)).toBe(true);
    p.weapons[0] = { id: 'pistol', tier: MAX_WEAPON_TIER };
    s.openShop();
    expect(p.offers.some((o) => o.locked || o.id === 'pistol')).toBe(false);
    expect(usual(p)).toHaveLength(OFFERS);
  });

  it('for another level than before costs what that level costs', () => {
    const s = shop(4), p = s.players[0]!;
    p.weapons = [{ id: 'pistol', tier: 1 }, { id: 'bat', tier: 1 }];
    weaponAt(s, 1, 'pistol');
    s.lock(0, 1, true);
    p.weapons[0].tier = 3;
    s.wave++; s.openShop();
    const price = Math.round(100 * upgradePrice(3) / upgradePrice(1));
    expect(p.offers[1]).toMatchObject({ id: 'pistol', price, locked: { level: 3 } });
    s.reroll(0);
    expect(p.offers[1]!.price).toBe(price);
    // The weapon makes way for another one: it is a new one again, and says so at once
    p.money = 1e6;
    weaponAt(s, 2, 'shotgun', 10);
    expect(s.buy(0, 2, 0)).toBe(true);
    expect(p.offers[1]).toMatchObject({ price: Math.round(price / upgradePrice(3)), locked: { level: 0 } });
  });

  it('is only for whoever is still shopping', () => {
    const s = shop(5, 'waves', 2), p = s.players[0]!;
    s.setReady(0, true);
    expect(s.lock(0, 0, true)).toBe(false);
    s.setReady(0, false);
    expect([s.lock(0, 99, true), s.lock(7, 0, true), s.lock(0, -1, true)]).toEqual([false, false, false]);
    expect(s.lock(0, 0, true)).toBe(true);
    s.startWave();
    expect(s.lock(0, 1, true)).toBe(false);
    // It is not forgotten while the wave lasts
    expect(p.offers[0]!.locked).toBeTruthy();
    expect(p.offers.every((o) => o.kind !== 'item' || !isOdd(o.id) || o === p.offers.at(-1))).toBe(true);
  });
});
