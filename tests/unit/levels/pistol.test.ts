import { describe, expect, it } from 'vitest';
import { capacity, weaponAt } from '../../../src/sim/content';
import { DOUBLE, FAN, FANNED, FINAL, LAST, PISTOL, SHOVE, TWICE, VERDICT } from '../../../src/sim/levels/pistol';
import { BTN_RELOAD, type GameEvent } from '../../../src/sim/sim';
import { checkLevels } from './check';
import { FIRE, scene } from './scene';

checkLevels('pistol');

const modes = (events: readonly GameEvent[]) => events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []));

describe('The pistol', () => {
  it('II: only the last round of a magazine hits harder', () => {
    const s = scene('gunner', { weapon: ['pistol', 2] }), size = capacity('pistol', 2);
    s.p.stats.endless = 0;
    const shots = modes(s.run(60 * 6, FIRE)).slice(0, size);
    expect(shots).toEqual([...Array(size - 1).fill(0), LAST]);
  });
  it('II: whoever never reloads has it after as many shots', () => {
    const s = scene('gunner', { weapon: ['pistol', 2] }), size = capacity('pistol', 2);
    s.p.stats.endless = 1;
    const shots = modes(s.run(60 * 12, FIRE));
    expect(shots.indexOf(LAST)).toBe(size - 1);
    expect(shots.indexOf(LAST, size)).toBe(2 * size - 1);
  });
  it('II: it hits several times as hard as the others, and no more of them', () => {
    const s = scene('engineer', { weapon: ['pistol', 2] }), row = [0, 1].map((n) => s.dummy(960 + n * 45, 700)), took = () => { const had = row.map(s.hp); s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(30); return row.map((id, n) => had[n]! - s.hp(id)); };
    const plain = took();
    s.p.ammo[0] = 1;
    const last = took();
    expect(plain[0]).toBeGreaterThan(0);
    expect(last[0]! / plain[0]!).toBeCloseTo(FINAL.damage, 1);
    expect(last[1]! > 0).toBe(plain[1]! > 0);
  });
  it('III: every shot is two bullets in a row, and both hit the same one', () => {
    const s = scene('engineer', { weapon: ['pistol', 3] });
    s.run(1, FIRE);
    expect(s.sim.bn).toBe(2);
    expect(Math.abs(s.sim.bx[0]! - s.sim.bx[1]!)).toBeCloseTo(TWICE.behind, 0);
    expect(Math.atan2(s.sim.bvy[0]!, s.sim.bvx[0]!)).toBeCloseTo(Math.atan2(s.sim.bvy[1]!, s.sim.bvx[1]!), 1);
    s.run(120);
    s.dummy(1000, 700);
    s.events.length = 0;
    s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(30);
    expect(modes(s.events)).toEqual([DOUBLE]);
    expect(s.events.filter((e) => e.t === 'hit')).toHaveLength(2);
  });
  it('IV: The Judge is another gun, and passes the bullet on when somebody dies', () => {
    const { capacity: size, damage, cooldown } = weaponAt('pistol', 4), first = weaponAt('pistol', 1);
    expect(size).toBe(6);
    expect(cooldown).toBeGreaterThan(first.cooldown);
    expect(damage).toBe(first.damage);
    const s = scene('engineer', { weapon: ['pistol', 4] });
    s.dummy(980, 700, 1);
    // Off the line, so only a bullet that turns gets there
    const other = s.dummy(1040, 800);
    s.run(1, FIRE); s.run(40);
    expect(s.forms(PISTOL.pass)).toHaveLength(1);
    expect(s.hp(other)).toBeLessThan(1e6);
  });
  it('IV: the last of six passes the bullet on up to three times, whatever came before', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = scene('engineer', { weapon: ['pistol', rung] });
      s.p.stats.endless = 0; s.p.ammo[0] = 1;
      for (let n = 0; n < 5; n++) s.dummy(980 + n * 60, n % 2 ? 730 : 700, 1);
      s.run(1, FIRE); s.run(60);
      expect(modes(s.events)[0]! & VERDICT, `${rung}`).toBe(VERDICT);
      expect(s.forms(PISTOL.pass).length, `${rung}`).toBeGreaterThanOrEqual(3);
      expect(s.forms(PISTOL.pass)[0]!.tier).toBe(rung);
    }
  });
  it('II B: reloading pushes everybody close by away', () => {
    const s = scene('engineer', { weapon: ['pistol', 10] }), size = capacity('pistol', 10), near = s.dummy(900, 750), far = s.dummy(900, 700 + SHOVE.r + 60);
    s.p.stats.endless = 0;
    const y = (id: number) => s.sim.zy[Array.from(s.sim.zid.subarray(0, s.sim.zn)).indexOf(id)]!;
    s.p.ammo[0] = size - 1; s.run(1); s.run(20, BTN_RELOAD);
    expect(s.forms(PISTOL.shove)).toHaveLength(1);
    expect(y(near)).toBeGreaterThan(765);
    expect(s.hp(near)).toBeLessThan(1e6);
    expect(s.hp(far)).toBe(1e6);
    // The last round is nothing special on this way
    s.run(300, FIRE);
    expect(new Set(modes(s.events))).toEqual(new Set([0]));
  });
  it('II B: whoever never reloads does it after as many shots', () => {
    const s = scene('engineer', { weapon: ['pistol', 10] }), size = capacity('pistol', 10);
    s.p.stats.endless = 1;
    s.run(60 * 12, FIRE);
    expect(s.forms(PISTOL.shove)).toHaveLength(Math.floor(modes(s.events).length / size));
  });
  it('III B: every shot is a fan, also for whoever never reloads', () => {
    for (const endless of [0, 1]) {
      const s = scene('engineer', { weapon: ['pistol', 27] });
      s.p.stats.endless = endless;
      s.run(1, FIRE);
      expect(s.sim.bn).toBe(FANNED.pellets);
      expect(new Set(s.sim.bvy.subarray(0, 3)).size).toBe(3);
      s.run(200, FIRE);
      expect(new Set(modes(s.events))).toEqual(new Set([FAN]));
    }
  });
  it('III: what was chosen at II stays', () => {
    const word = scene('engineer', { weapon: ['pistol', 19] }), room = scene('engineer', { weapon: ['pistol', 11] });
    for (const s of [word, room]) { s.p.stats.endless = 0; s.run(60 * 5, FIRE); }
    expect(modes(word.events).slice(0, capacity('pistol', 19))).toEqual([...Array(capacity('pistol', 19) - 1).fill(FAN), FAN | LAST]);
    expect(room.forms(PISTOL.shove)).toHaveLength(1);
  });
  it('does nothing special at level I', () => {
    const s = scene('engineer', { weapon: ['pistol', 1] });
    s.dummy(1000, 700);
    expect(new Set(modes(s.run(60 * 8, FIRE)))).toEqual(new Set([0]));
    expect(s.events.some((e) => e.t === 'form')).toBe(false);
  });
});
