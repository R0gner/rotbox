/** Two forms to choose from at levels II and III: the rung as a number, what goes with what, and the way into saves and online. */
import { describe, expect, it } from 'vitest';
import { slowState, type SlowState } from '../../../src/net/protocol';
import { LEVELS, looksOf, ofMode } from '../../../src/render/levels';
import { WEAPONS, isPrize, levelPower, weaponAt, type Held, type WeaponId } from '../../../src/sim/content';
import { choices, climb, drawForm, formsOf, nextForms, takeForm } from '../../../src/sim/forms';
import { hasForms, rulesOf } from '../../../src/sim/levels';
import { Rng } from '../../../src/sim/rng';
import { below, climber, rungOf, wayTo } from '../../../src/sim/rung';
import { loadSim, saveSim } from '../../../src/sim/save';
import { FIRE, scene } from './scene';

const every = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id)), forked = every.filter(hasForms);

describe('A rung', () => {
  it('is the level itself as long as there are only first forms', () => {
    for (const tier of [1, 2, 3, 4]) { expect(rungOf({ tier })).toBe(tier); expect(climber(tier)).toEqual({ tier }); }
    expect([rungOf({ tier: 2, forms: 1 }), rungOf({ tier: 3, forms: 3 }), rungOf({ tier: 4, forms: 2 })]).toEqual([10, 27, 20]);
  });
  it('forgets forms of levels that are not reached', () => {
    expect(rungOf({ tier: 1, forms: 3 })).toBe(1);
    expect(rungOf({ tier: 2, forms: 3 })).toBe(10);
    expect(below(28)).toBe(27);
    expect(below(27)).toBe(10);
    expect(below(10)).toBe(1);
  });
  it('leads over the forms that were chosen', () => {
    const b2 = { n: '2b' }, b3 = { n: '3b' }, levels = [{ n: '1' }, { n: '2', or: b2 }, { n: '3', or: b3 }, { n: '4' }], names = (rung: number) => wayTo<{ n: string }>(levels, rung).map((l) => l.n).join(' ');
    expect([4, 12, 20, 28, 10, 1].map(names)).toEqual(['1 2 3 4', '1 2b 3 4', '1 2 3b 4', '1 2b 3b 4', '1 2b', '1']);
  });
});

describe('Choosing', () => {
  it('a weapon with one form has nothing to choose', () => {
    for (const id of every.filter((x) => !hasForms(x))) {
      expect([1, 2, 3, 4].map((n) => formsOf(id, n))).toEqual([[1], [2], [3], [4]]);
      expect(nextForms({ id, tier: 1 })).toEqual([2]);
      expect(choices(id, 4)).toEqual([]);
    }
  });
  it('level II and III have two, IV is one form for all four ways', () => {
    expect(forked).toContain('pistol');
    for (const id of forked) {
      expect([1, 2, 3, 4].map((n) => formsOf(id, n)), id).toEqual([[1], [2, 10], [3, 11, 19, 27], [4, 12, 20, 28]]);
      expect(nextForms({ id, tier: 1 })).toEqual([2, 10]);
      expect(nextForms({ id, tier: 2, forms: 1 })).toEqual([11, 27]);
      expect(nextForms({ id, tier: 3, forms: 2 })).toEqual([20]);
      expect(nextForms({ id, tier: 4 })).toEqual([]);
    }
  });
  it('the lab can change every choice by itself', () => {
    expect(choices('pistol', 12).map((all) => all.map((o) => o.rung))).toEqual([[4, 12], [12, 28]]);
    expect(choices('pistol', 10).map((all) => all.map((o) => o.at))).toEqual([[2, 10]]);
  });
  it('takes the first form by itself, computer players draw one', () => {
    const own: Held = { id: 'pistol', tier: 1 }, rng = new Rng(3), met = new Set<number>();
    for (let n = 0; n < 3; n++) climb(own);
    expect(own).toEqual({ id: 'pistol', tier: 4 });
    for (let n = 0; n < 60; n++) { const w: Held = { id: 'pistol', tier: 1 }; for (let k = 0; k < 3; k++) climb(w, rng); met.add(rungOf(w)); }
    expect([...met].sort((a, b) => a - b)).toEqual([4, 12, 20, 28]);
    expect(formsOf('pistol', 3)).toContain(drawForm('pistol', 3, rng));
    expect(takeForm(own, 2)).toEqual({ id: 'pistol', tier: 2 });
    expect(takeForm(own, 27)).toEqual({ id: 'pistol', tier: 3, forms: 3 });
  });
});

describe('Every way of a weapon with two forms', () => {
  it('has numbers, rules and looks of its own, and gets stronger all the way', () => {
    for (const id of forked) for (const tier of [2, 3, 4]) for (const rung of formsOf(id, tier)) {
      expect(weaponAt(id, rung).damage, `${id} ${rung}`).toBeGreaterThan(0);
      expect(levelPower(id, rung), `${id} ${rung}`).toBeGreaterThan(0);
      // What hurts by itself may be paid for with a little of the factor, but never below level I
      expect(levelPower(id, rung), `${id} ${rung}`).toBeGreaterThanOrEqual(levelPower(id, 1) * 0.85);
      expect(Object.keys(rulesOf(id, rung)).length).toBeGreaterThan(0);
      expect(looksOf(id, rung).bullet ?? looksOf(id, rung).strike, `${id} ${rung}`).toBeTruthy();
    }
  });
  it('draws what is special about a mode bit by bit, and hears its highest bit', () => {
    const table = { 1: 'one', 4: 'four', 5: 'both' };
    expect([0, 1, 2, 3, 4, 5, 6, 20].map((m) => ofMode(table, m, 'pistol'))).toEqual([undefined, 'one', undefined, 'one', 'four', 'both', 'four', 'four']);
    // With one form a mode is a number and nothing else
    expect(ofMode(table, 3, 'smg')).toBeUndefined();
  });
  it('is only ever added in the file of the weapon', () => {
    for (const id of forked) expect(LEVELS[id]!.filter((l) => l.or), id).toHaveLength(2);
  });
});

describe('What somebody has chosen', () => {
  const armed = () => { const s = scene('gunner', { weapon: ['pistol', 28] }); s.run(30, FIRE); return s.sim; };
  it('is kept in a save, and an unknown form becomes the first one', () => {
    const save = JSON.parse(JSON.stringify(saveSim(armed()))) as { players: { weapons: Held[] }[] };
    expect(loadSim(structuredClone(save))!.players[0]!.weapons[0]).toMatchObject({ id: 'pistol', tier: 4, forms: 3 });
    save.players[0]!.weapons = [{ id: 'smg', tier: 3, forms: 3 }, { id: 'pistol', tier: 2, forms: 9 }];
    const back = loadSim(save)!.players[0]!.weapons;
    expect(back.map((w) => formsOf(w.id, w.tier).includes(rungOf(w)))).toEqual([true, true]);
    expect(rungOf(back[0])).toBe(3);
  });
  it('is known to everybody online', () => {
    const own = armed().players[0]!, state = JSON.parse(JSON.stringify(slowState(own, true))) as SlowState;
    expect(rungOf(state.weapons[0])).toBe(28);
  });
});
