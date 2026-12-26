import { describe, expect, it } from 'vitest';
import { CROWDING } from '../../../src/sim/content';
import { BTN_PRIMARY, Sim } from '../../../src/sim/sim';
import { addUnit, type Unit } from '../../../src/sim/units';

const IDLE = { mx: 0, my: 0, buttons: 0 };

/** An empty field without friendly fire, a turret 100 to the right of the first player, in a wave in which nothing spawns */
function field(): { s: Sim; gun: Unit } {
  const s = new Sim(3, 2, { characters: ['engineer', 'gunner'] }), [p, mate] = s.players;
  s.map.solid.fill(0);
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  p!.x = p!.px = 900; p!.y = p!.py = 700; p!.face = 0;
  mate!.x = mate!.px = 1100; mate!.y = mate!.py = 700; mate!.face = Math.PI;
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  return { s, gun: addUnit(s, p!, 'turret', 1000, 700, 1)! };
}
const run = (s: Sim, ticks: number, inputs = [IDLE, IDLE]) => { for (let i = 0; i < ticks; i++) s.step(inputs); };

describe('a turret', () => {
  for (const [who, shooter, ax] of [['its owner', 0, 1], ['a teammate', 1, -1]] as const)
    it(`can be shot to pieces by ${who}, also without friendly fire`, () => {
      const { s, gun } = field(), p = s.players[shooter]!;
      expect(s.friendlyFire).toBe(false);
      p.weapons = [{ id: 'smg', tier: 1 }, { id: 'pistol', tier: 1 }]; s.fillWeapons(p);
      const inputs = [IDLE, IDLE].map((idle, i) => (i === shooter ? { ...idle, ax, ay: 0, buttons: BTN_PRIMARY } : idle));
      run(s, 20, inputs);
      expect(gun.hp).toBeLessThan(gun.max);
      run(s, 600, inputs);
      expect(s.units).not.toContain(gun);
      expect(s.players[0]!.hp).toBe(s.players[0]!.stats.maxHp);
    });

  it('hits another turret that stands in its way, but never its own barrel', () => {
    const { s, gun } = field(), other = addUnit(s, s.players[0]!, 'turret', 1000, 800, 1)!;
    s.spawnZombie(4, 1000, 950, 0);
    s.zstun[s.zn - 1] = 1e9;
    s.zhp[s.zn - 1] = s.zmax[s.zn - 1] = 1e9;
    run(s, 60);
    expect(other.hp).toBeLessThan(other.max);
    expect(gun.hp).toBe(gun.max);
  });

  it('makes the next one take longer, also with kills, and no longer once it is gone', () => {
    const { s, gun } = field(), p = s.players[0]!, slower = 1 + CROWDING.turret;
    p.abilityCd[1] = 10;
    run(s, 60);
    expect(p.abilityCd[1]).toBeCloseTo(10 - 1 / slower);
    const one = (cd: number) => { p.abilityCd[1] = 10; s.reward(p); return cd - p.abilityCd[1]; }, crowded = one(10);
    s.units = s.units.filter((u) => u !== gun);
    expect(one(10)).toBeCloseTo(crowded * slower);
  });

  it('is what zombies go for when it is closest, until it breaks', () => {
    const { s, gun } = field();
    s.spawnZombie(0, 1000, 1000, 0);
    const z = s.zn - 1;
    s.zhp[z] = s.zmax[z] = 1e9;
    run(s, 60);
    expect(Math.abs(s.zx[z]! - 1000)).toBeLessThan(40); // straight at it, not at a player
    run(s, 2400);
    expect(s.units).not.toContain(gun);
  });

  it('is damaged by acid', () => {
    const { s, gun } = field();
    s.spit(1000, 850, -Math.PI / 2, 255, 10);
    run(s, 60);
    expect(gun.hp).toBeLessThan(gun.max);
  });
});
