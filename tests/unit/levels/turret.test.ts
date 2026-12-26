import { describe, expect, it } from 'vitest';
import { abilityPower, gearScale, type CharacterId } from '../../../src/sim/content';
import { KITS } from '../../../src/sim/kits';
import { unitLevel } from '../../../src/sim/levels';
import { BLAZING, FLAMES, TURRET } from '../../../src/sim/levels/turret';
import { loadSim, saveSim } from '../../../src/sim/save';
import { hurtUnit } from '../../../src/sim/units';
import { checkLevels } from './check';
import { scene, useOf } from './scene';

checkLevels('turret');

/** A tower of this level right next to the player */
function tower(tier: number) {
  const s = scene('engineer', { ability: ['turret', tier] });
  s.run(2); s.run(2, useOf('turret')); s.run(2);
  return { ...s, u: s.sim.units[0]! };
}

describe('The turret', () => {
  it('stands there at the level it was built with, and says so', () => {
    for (const tier of [1, 2, 3, 4, 5]) {
      const { sim, u, forms } = tower(tier);
      expect(unitLevel(sim, u, 'turret')).toBe(tier);
      expect(forms(TURRET.build)[0]).toMatchObject({ of: 'turret', tier });
    }
  });
  it('II: burns whoever is close, and nobody beyond its flames', () => {
    const { u, run, dummy, hp, sim } = tower(2), near = dummy(u.x + 90, u.y), far = dummy(u.x + FLAMES.range + 60, u.y);
    run(90);
    expect(u.state! & BLAZING).toBeTruthy();
    expect(hp(near)).toBeLessThan(1e6);
    expect(sim.zburn[1]).toBeGreaterThan(0);
    expect(hp(far)).toBe(1e6);
  });
  it('III: a rocket goes into the crowd and hurts all of it, but not its own towers', () => {
    const { u, run, dummy, hp, forms, events } = tower(3), crowd = [[0, 0], [30, 20], [-20, 30], [20, -30]].map(([x, y]) => dummy(u.x + 260 + x!, u.y + y!)), health = u.hp;
    run(240);
    expect(forms(TURRET.rocket).length).toBeGreaterThan(0);
    expect(events.some((e) => e.t === 'explosion')).toBe(true);
    for (const id of crowd) expect(hp(id)).toBeLessThan(1e6);
    expect(u.hp).toBe(health);
  });
  it('IV: lightning jumps on and stuns, and once more when the tower falls', () => {
    const { u, run, dummy, hp, sim, events, forms } = tower(4), row = [120, 220, 320].map((x) => dummy(u.x + x, u.y));
    run(120);
    expect(forms(TURRET.charge).length).toBeGreaterThan(0);
    expect(events.filter((e) => e.t === 'bolt').length).toBeGreaterThanOrEqual(3);
    for (const id of row) expect(hp(id)).toBeLessThan(1e6);
    const zaps = forms(TURRET.zap).length;
    u.cd = 9;
    hurtUnit(sim, u, 1e9);
    run(2);
    expect(sim.units).toHaveLength(0);
    expect(forms(TURRET.zap).length).toBe(zaps + 1);
  });
  it('V: does everything at once', () => {
    const { u, run, dummy, forms, sim } = tower(5);
    dummy(u.x + 300, u.y);
    run(300);
    expect(forms(TURRET.gun).length).toBeGreaterThan(5);
    expect(forms(TURRET.rocket).length).toBeGreaterThanOrEqual(3);
    dummy(u.x + 30, u.y);
    run(120);
    expect(u.state! & BLAZING).toBeTruthy();
    expect(forms(TURRET.zap).length).toBeGreaterThan(0);
    expect(sim.units).toHaveLength(1);
  });
  it('and the plates and the defibrillator of the medic keep up with the waves, like every ability that hurts', () => {
    const dealt = (char: CharacterId, id: 'turret' | 'springplate' | 'defib', wave: number): number => {
      const s = scene(char, id === 'defib' ? {} : { ability: [id, 1] }), p = s.sim.players[0]!;
      s.sim.wave = wave;
      const who = s.dummy(p.x + 34 + (id === 'springplate' ? 0 : 90), p.y);
      s.run(2);
      if (id === 'defib') KITS.medic!.tools!.defib!.tap!(s.sim, p, 1);
      else { s.run(2, useOf(id)); s.run(150); }
      return 1e6 - s.hp(who);
    };
    for (const [char, id] of [['engineer', 'turret'], ['engineer', 'springplate'], ['medic', 'defib']] as const) {
      const first = dealt(char, id, 1);
      expect(first, id).toBeGreaterThan(0);
      expect(dealt(char, id, 15) / first / gearScale(15), id).toBeCloseTo(1, 0);
    }
  });
  it('gets the new level at the start of the next wave if it is still standing', () => {
    const { sim, p, u, run } = tower(2);
    p.abilities[1] = { id: 'turret', tier: 4 };
    run(1);
    expect(unitLevel(sim, u, 'turret')).toBe(2);
    sim.startWave();
    expect(unitLevel(sim, sim.units[0]!, 'turret')).toBe(4);
    expect(sim.units[0]!.power).toBe(abilityPower(4));
  });
  it('of an old save has the level of its owner', () => {
    const { sim } = tower(3), old = JSON.parse(JSON.stringify(saveSim(sim))) as { units: { state?: number }[] };
    delete old.units[0]!.state;
    const back = loadSim(old)!;
    expect(unitLevel(back, back.units[0]!, 'turret')).toBe(3);
  });
});
