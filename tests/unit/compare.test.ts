import { describe, expect, it, vi } from 'vitest';
import type { Held } from '../../src/compare';
import { weaponFight } from '../../src/measure';
import { BASE_STATS, WEAPONS, isPrize, type WeaponId } from '../../src/sim/content';

vi.stubGlobal('location', { search: '?lang=en' });
const { itemSummary, rowHtml, weaponRows, weaponVerdict } = await import('../../src/compare');

const held = (id: WeaponId, tier = 1): Held => ({ id, tier });
const verdict = (a: WeaponId, b: WeaponId, left: WeaponId, through?: number) => weaponVerdict(held(a), held(b), held(left), BASE_STATS, through);

describe('Is a weapon worth it', () => {
  it('counts reloading, spread and how many are hit', () => {
    const f = (id: WeaponId) => weaponFight(id, 1, BASE_STATS);
    // On paper the shotgun does more than twice as much as the pistol
    expect(f('shotgun').single / f('pistol').single).toBeLessThan(1.4);
    expect(f('rifle').crowd).toBeGreaterThan(f('rifle').single * 3);
    expect(f('sledge').crowd).toBeGreaterThan(f('sledge').single * 5);
    for (const id of Object.keys(WEAPONS) as WeaponId[]) {
      if (WEAPONS[id].kind === 'shield' || WEAPONS[id].kind === 'tool' || isPrize(id)) continue;
      expect(f(id).single, id).toBeGreaterThan(5);
      expect(f(id).crowd, id).toBeGreaterThan(f(id).single * 0.8);
    }
  });

  it('takes the own stats into account', () => {
    const more = weaponFight('rifle', 1, { ...BASE_STATS, damage: BASE_STATS.damage + 50 }), crit = weaponFight('rifle', 1, { ...BASE_STATS, crit: BASE_STATS.crit + 50 });
    expect(more.single).toBeGreaterThan(weaponFight('rifle', 1, BASE_STATS).single * 1.2);
    expect(crit.single).toBeGreaterThan(weaponFight('rifle', 1, BASE_STATS).single * 1.3);
  });

  it('says it in one sentence', () => {
    expect(verdict('pistol', 'sledge', 'bat')).toEqual({ text: 'Much more damage, but nothing left for long range, slower while attacking', mood: 'mixed' });
    expect(verdict('bat', 'sledge', 'pistol').text).toBe('Much more damage, more range, but slower while attacking');
    expect(verdict('sledge', 'bat', 'pistol').text).toBe('Much less damage, less range, but faster while attacking');
    expect(verdict('machete', 'katana', 'pistol')).toMatchObject({ mood: 'pos' });
    expect(weaponVerdict(held('pistol'), held('pistol', 2), held('bat'), BASE_STATS).mood).toBe('pos');
    expect(verdict('smg', 'smg', 'bat')).toEqual({ text: 'About the same damage', mood: 'mixed' });
  });

  const fighting = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => WEAPONS[id].kind !== 'shield' && WEAPONS[id].kind !== 'tool' && !isPrize(id));
  it.each(fighting)('sees what a level does when somebody dies, and never calls one worse: %s', (id) => {
    for (const tier of [1, 2, 3]) {
      expect(weaponVerdict(held(id, tier), held(id, tier + 1), held('bat'), BASE_STATS).mood, `${id} ${tier + 1}`).not.toBe('neg');
    }
  });

  it('compares with the weapon in the hand, not with walking', () => {
    const [, , , move] = weaponRows(held('sledge'), held('bat'), BASE_STATS);
    expect(move).toMatchObject({ now: '40%', next: '65%' });
    expect(move!.ratio).toBeGreaterThan(1);
  });

  it('knows no crowds in the arena', () => {
    expect(weaponRows(held('pistol'), held('shotgun'), BASE_STATS, 0.5)).toHaveLength(3);
  });

  it('sums up what an item does', () => {
    const p = { stats: { ...BASE_STATS }, weapons: [held('pistol'), held('bat')] as [Held, Held] };
    expect(itemSummary('vest', p)).toContain('Toughness');
    // Good for one weapon and bad for the other
    expect(itemSummary('berserk', p)).toMatch(/neg">Pistol&nbsp;-\d+%.*pos">Baseball Bat&nbsp;\+\d+%/);
    expect(rowHtml({ label: '', now: '1', next: '33', ratio: 33 })).toContain('×33');
  });

  it('tries out a form the way it is meant: a stab and two bullets in a row are for one, and nobody stays stunned for ever', () => {
    const single = (id: WeaponId, rung: number) => weaponFight(id, rung, BASE_STATS).single;
    expect(single('sword', 10)).toBeGreaterThan(single('sword', 2) * 1.2);
    expect(single('pistol', 3)).toBeGreaterThan(single('pistol', 19) * 1.1);
    // Parry
    expect(single('sword', 27)).toBeGreaterThan(single('sword', 10));
    expect(single('bow', 10)).toBeGreaterThan(single('bow', 1) * 1.3);
  });
});
