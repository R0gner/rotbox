import { describe, expect, it } from 'vitest';
import { capacity, weaponAt } from '../../../src/sim/content';
import { ELBOW, FAN, LAST, PISTOL, VERDICT } from '../../../src/sim/levels/pistol';
import { BTN_RELOAD, type GameEvent } from '../../../src/sim/sim';
import { checkLevels } from './check';
import { FIRE, scene } from './scene';

checkLevels('pistol');

const modes = (events: readonly GameEvent[]) => events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []));

describe('The pistol', () => {
  it('II: only the last round of a magazine is the last word', () => {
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
  it('II: it hurts more, and goes through three more', () => {
    const s = scene('engineer', { weapon: ['pistol', 2] }), row = [0, 1, 2, 3].map((n) => s.dummy(960 + n * 45, 700));
    s.run(30, FIRE);
    const one = 1e6 - s.hp(row[0]!);
    s.p.ammo[0] = 1; s.p.weaponCd[0] = 0;
    const before = row.map(s.hp);
    s.run(12, FIRE); s.run(30);
    const now = row.map(s.hp);
    expect(one).toBeGreaterThan(0);
    expect(row.map((_, n) => before[n]! > now[n]!)).toEqual([true, true, true, true]);
    expect(before[0]! - now[0]!).toBeGreaterThan(weaponAt('pistol', 2).damage * 3);
  });
  it('III: the third tap in a row cracks, and hurts the neighbour', () => {
    const s = scene('engineer', { weapon: ['pistol', 3] }), a = s.dummy(1000, 700), b = s.dummy(1010, 745);
    while (s.forms(PISTOL.crack).length === 0 && s.sim.tick < 2000) s.run(1, FIRE);
    expect(modes(s.events).length).toBeGreaterThanOrEqual(3);
    expect(modes(s.events).length).toBeLessThanOrEqual(5);
    expect(s.hp(a)).toBeLessThan(1e6);
    expect(s.hp(b)).toBeLessThan(1e6);
    expect(s.sim.zmark[1]).toBe(0);
  });
  it('III: the marks fade when nobody goes on', () => {
    const s = scene('engineer', { weapon: ['pistol', 3] });
    s.dummy(1000, 700);
    while (!s.sim.zmark[1] && s.sim.tick < 200) s.run(1, FIRE);
    expect(s.sim.zmark[1]).toBe(1);
    s.run(170);
    expect(s.sim.zmark[1]).toBe(0);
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
  it('II B: reloading pushes everybody close by away, but only after half a magazine', () => {
    const s = scene('engineer', { weapon: ['pistol', 10] }), size = capacity('pistol', 10), near = s.dummy(900, 750), far = s.dummy(900, 700 + ELBOW.r + 60);
    s.p.stats.endless = 0;
    const y = (id: number) => s.sim.zy[Array.from(s.sim.zid.subarray(0, s.sim.zn)).indexOf(id)]!;
    s.p.ammo[0] = size / 2 + 1; s.run(20, BTN_RELOAD); s.run(120);
    expect(s.forms(PISTOL.shove)).toHaveLength(0);
    s.p.ammo[0] = size / 2; s.run(20, BTN_RELOAD);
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
  it('III B: the second half of the magazine goes out twice as fast and in a fan', () => {
    for (const endless of [0, 1]) {
      const s = scene('engineer', { weapon: ['pistol', 27] }), size = capacity('pistol', 27), at: number[] = [], bullets: number[] = [];
      s.p.stats.endless = endless;
      while (at.length < size) { const had = s.sim.bn; if (s.run(1, FIRE).some((e) => e.t === 'shot')) { at.push(s.sim.tick); bullets.push(s.sim.bn - had); } }
      expect(modes(s.events).slice(0, size)).toEqual([...Array(size / 2).fill(0), ...Array(size / 2).fill(FAN)]);
      expect(bullets[0]).toBe(1);
      expect(bullets[size - 2]).toBeGreaterThan(1);
      expect(at[3]! - at[1]!).toBeGreaterThan((at[size - 1]! - at[size - 3]!) * 1.8);
    }
  });
  it('III: what was chosen at II stays', () => {
    const word = scene('engineer', { weapon: ['pistol', 19] }), room = scene('engineer', { weapon: ['pistol', 11] });
    for (const s of [word, room]) { s.p.stats.endless = 0; s.run(60 * 5, FIRE); }
    expect(modes(word.events)[capacity('pistol', 19) - 1]).toBe(FAN | LAST);
    expect(room.forms(PISTOL.shove)).toHaveLength(1);
  });
  it('does nothing special at level I', () => {
    const s = scene('engineer', { weapon: ['pistol', 1] });
    s.dummy(1000, 700);
    expect(new Set(modes(s.run(60 * 8, FIRE)))).toEqual(new Set([0]));
    expect(s.events.some((e) => e.t === 'form')).toBe(false);
  });
});
