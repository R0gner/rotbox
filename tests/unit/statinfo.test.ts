import { describe, expect, it } from 'vitest';
import { de } from '../../src/i18n/de';
import { en } from '../../src/i18n/en';
import { BASE_STATS, CHARACTERS, DODGE_MAX, ITEMS, STAT_FACTOR, STAT_LIMITS, WEAPONS, ZOMBIES, Z_WALKER, abilityCooldown, attackRate, characterStats, damageBoost, rarityWeights, weapon, zombieDamageScale, type CharacterId, type ItemId, type Stats, type WeaponId } from '../../src/sim/content';
import { SWEET } from '../../src/sim/levels/hunt';
import { Sim } from '../../src/sim/sim';
import { STAT_GROUPS, explain, statLevel, statRow, statTable, statValue, statsWith, weaponPower } from '../../src/statinfo';

/* eslint-disable @typescript-eslint/no-explicit-any */
const say = (k: keyof Stats, value: number, wave = 1) => explain(en, k, { stats: { ...BASE_STATS, [k]: value }, abilities: [{ id: 'dash', tier: 3 }, { id: 'grenade', tier: 3 }] }, wave);

describe('The table of all stats', () => {
  it('has every stat exactly once, percent of the health only as part of it', () => {
    expect([...STAT_GROUPS.flat(), 'bulk'].sort()).toEqual(Object.keys(BASE_STATS).sort());
  });

  it('starts with what the character starts with, and the change leads to what the game counts with', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[]) {
      const s = new Sim(1, 1, { characters: [char] }), p = s.players[0]!;
      expect(p.char).toBe(char);
      expect(statTable(p).flat().every((r) => r.change === 0 && r.base === r.total)).toBe(true);
      for (const id of ['coffee', 'coffee', 'heart', 'exo', 'supply', 'berserk', 'piggy', 'target', 'card'] as ItemId[]) s.giveItem(p, id);
      for (const r of statTable(p).flat()) {
        expect(r.base, r.stat).toBeCloseTo(characterStats(char)[r.stat], 6);
        expect(r.base + r.change, r.stat).toBeCloseTo(p.stats[r.stat], 6);
        if (!r.limit) expect(r.total, r.stat).toBeCloseTo(p.stats[r.stat], 6);
      }
    }
  });

  it('shows factors as a share of the normal value, everything else as it is', () => {
    const s = new Sim(1, 1, { characters: ['knight'] }), p = s.players[0]!;
    for (const id of ['boots', 'energy', 'supply'] as ItemId[]) s.giveItem(p, id);
    const row = statRow('speed', p);
    expect(row).toMatchObject({ base: -10, change: 11, total: 1 });
    expect([statLevel(en, 'speed', row.base), statLevel(de, 'speed', row.total)]).toEqual(['90%', '101 %']);
    expect(statLevel(en, 'crit', 5)).toBe('5%');
    expect(statRow('endless', p)).toMatchObject({ base: 0, change: 1, total: 1 });
    for (const k of STAT_FACTOR) expect(BASE_STATS[k], k).toBe(0);
  });

  it('stops where the game does', () => {
    const p = { char: 'acrobat' as const, stats: { ...characterStats('acrobat'), dodge: 57, ranged: -140, crit: 100 } };
    expect(statRow('dodge', p)).toEqual({ stat: 'dodge', base: 15, change: 42, total: DODGE_MAX, limit: 'max' });
    expect(statRow('ranged', p)).toMatchObject({ change: -140, total: -90, limit: 'min' });
    expect(statRow('crit', p)).toMatchObject({ total: 100, limit: 'max' });
    // One more changes nothing at the limit, and one less does
    const least = (k: keyof Stats) => STAT_LIMITS[k]!.min!;
    for (const [k, f] of [['damage', damageBoost], ['attackSpeed', attackRate], ['luck', (v: number) => rarityWeights(9, v)[1]], ['cooldown', (v: number) => -abilityCooldown('dash', 3, v)]] as const) {
      expect(f(least(k) - 30), k).toBeCloseTo(f(least(k)), 9);
      expect(f(least(k) + 1), k).toBeGreaterThan(f(least(k)));
    }
  });
});

describe('Explained stats', () => {
  it('say what they do', () => {
    expect(say('armor', 4)).toBe('Hits do 21% less damage to you.');
    expect(say('armor', -3)).toBe('Hits do 20% more damage to you.');
    expect(say('armor', 0)).toBe('Hits do 0% less damage to you.');
    expect(say('ranged', 12)).toContain('12% more');
    expect(say('melee', -20)).toContain('20% less');
    expect(say('regen', 0.4)).toBe('You heal 24 health per minute.');
    expect(say('cooldown', 100)).toBe('Abilities recharge 100% faster. Waiting time: Dash 1.3 s, Grenade 3.5 s.');
    expect(say('cooldown', -80)).toContain('50% slower'); // there is a limit
    expect(say('dodge', 80)).toContain('50%');
    expect(statValue(en, 'crit', 5)).toBe('5%');
    expect(statValue(de, 'crit', 5)).toBe('5 %');
    expect(statValue(de, 'regen', 0.4)).toBe('0,4/s');
  });

  it('exist for every stat in every language, without holes', () => {
    for (const t of [en, de]) for (const k of Object.keys(BASE_STATS) as (keyof Stats)[]) for (const v of [-20, 0, 3]) {
      const text = explain(t, k, { stats: { ...BASE_STATS, maxHp: 90, [k]: k === 'maxHp' ? 50 : v }, abilities: [{ id: 'roll', tier: 2 }, { id: 'turret', tier: 3 }] }, 6);
      expect(text, k).toMatch(/\.$/);
      expect(text, k).not.toMatch(/undefined|NaN|Infinity|-\d/);
    }
  });

  it('match what the simulation does', () => {
    const s = new Sim(1, 1), p = s.players[0]!;
    p.stats.armor = 4;
    (s as any).hurtPlayer(p, 38, 0, 0);
    expect(p.hp).toBeCloseTo(100 - 38 * (15 / 19), 5);
    // As many bites as announced
    p.stats.armor = 0;
    s.wave = 2;
    const bites = Number(/\d+/.exec(explain(en, 'maxHp', p, 1))![0]);
    p.hp = 100;
    let n = 0;
    while (p.alive) { p.invuln = 0; (s as any).hurtPlayer(p, ZOMBIES[Z_WALKER]!.damage * zombieDamageScale(2), 0, 0); n++; }
    expect(n).toBe(bites);
  });

  it('an item changes the stats exactly like buying it', () => {
    for (const id of Object.keys(ITEMS) as ItemId[]) {
      const s = new Sim(1, 1), p = s.players[0]!, after = statsWith(p.stats, id);
      s.giveItem(p, id);
      expect(p.stats, id).toEqual(after);
    }
  });

  it('the damage of a weapon is the one a zombie takes', () => {
    for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !['shield', 'tool'].includes(WEAPONS[id].kind))) {
      const s = new Sim(1, 1), p = s.players[0]!;
      s.map.solid.fill(0);
      s.barrels = [];
      Object.assign(p.stats, { crit: 0, damage: 13, ranged: 24, melee: -20 });
      p.weapons[0] = { id, tier: 2 };
      s.fillWeapons(p);
      s.zn = 0;
      s.spawnZombie(4, p.x + 45, p.y, 0);
      s.zhp[0] = s.zmax[0] = 1e6;
      p.face = 0;
      p.buttons = 0;
      let first = 0;
      s.events = [];
      // A bow is drawn all the way first and shoots on release, a little too late for a perfect shot
      const drawTicks = (weapon(id).draw ?? 0) * 60 + (id === 'bow' ? SWEET.ticks : 0);
      for (let i = 0; i < 120 && !first; i++) { s.step([{ mx: 0, my: 0, buttons: drawTicks && i > drawTicks + 1 ? 0 : 1 }]); first = (s.events.find((e) => e.t === 'hit') as any)?.dmg ?? 0; }
      const { hit } = weaponPower(id, 2, p.stats);
      // Explosions lose strength with the distance
      if (weapon(id).blast) { expect(first).toBeGreaterThan(hit * 0.5); expect(first).toBeLessThanOrEqual(hit); } else {
        // The bolt of the wand has grown a little on its way
        // and a wire hits twice, there and back
        expect((first * (weapon(id).sweep ? 2 : 1)) / hit, id).toBeCloseTo(1, id === 'wand' ? 1 : 3);
      }
    }
  });
});
