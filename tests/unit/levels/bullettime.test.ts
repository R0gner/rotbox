import { describe, expect, it } from 'vitest';
import { MAX_ABILITY_TIER, Z_BOSS, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, zombieHpScale } from '../../../src/sim/content';
import { CALM, TIME, calmRadius, calmSeconds } from '../../../src/sim/levels/bullettime';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, TICK, type Player, type PlayerInput } from '../../../src/sim/sim';
import { SOURCE } from '../../../src/sim/tally';
import { checkLevels } from './check';
import { scene, useOf } from './scene';

checkLevels('bullettime');

const TIERS = [1, 2, 3, 4, 5], idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const ticks = (seconds: number) => Math.round(seconds / TICK);
function gunner(tier: number) {
  const s = scene('gunner', { ability: ['bullettime', tier] });
  s.run(2);
  const at = (id: number) => Array.from(s.sim.zid.subarray(0, s.sim.zn)).indexOf(id);
  /** Somebody who can move */
  const awake = (x: number, y: number, type: number = Z_WALKER) => { const id = s.dummy(x, y, 1e6, type); s.sim.zstun[at(id)] = 0; return id; };
  return { ...s, at, awake, use: () => s.run(1, useOf('bullettime')) };
}
/** Two players on the same or on different sides, close to each other */
function two(mode: 'coop' | 'arena', tier: number, characters: ['gunner', 'gunner' | 'survivor'] = ['gunner', 'survivor']) {
  const s = new Sim(3, 2, { characters, ...(mode === 'arena' ? { mode } : {}) }), [p, q] = s.players as [Player, Player];
  if (mode === 'coop') s.startWave(); else for (let n = 0; n < 10; n++) s.step([idle, idle]);
  s.map.solid.fill(0); s.barrels = []; s.toSpawn = 0;
  if (mode === 'coop') { s.spawnZombie(0, 1e5, 1e5, 0); s.zstun[0] = 1e9; }
  Object.assign(p, { x: 900, y: 700, px: 900, py: 700, face: 0 });
  Object.assign(q, { x: 1000, y: 700, px: 1000, py: 700, face: Math.PI, invuln: 0 });
  q.stats.armor = q.stats.dodge = 0;
  for (const o of s.players) if (o.char === 'gunner') o.abilities[0] = { id: 'bullettime', tier };
  s.step([idle, idle]);
  return { s, p, q };
}

describe('Bullet time', () => {
  it('lasts longer and reaches further with every level, and loads both guns', () => {
    for (const tier of TIERS) {
      const { p, use, run } = gunner(tier);
      p.ammo = [0, 1];
      use();
      expect(p.ammo).toEqual([30, 12]);
      expect(p.slowmo).toBeCloseTo(calmSeconds(tier) - TICK, 5);
      run(ticks(calmSeconds(tier)));
      expect(p.slowmo).toBeLessThan(0);
      if (tier > 1) expect([calmSeconds(tier) > calmSeconds(tier - 1), calmRadius(tier) > calmRadius(tier - 1)]).toEqual([true, true]);
    }
  });
  it('slows everybody in the circle, the Box less, and nobody outside', () => {
    const way = (type: number, x: number, slow: boolean) => {
      const { sim, at, awake, use, run } = gunner(3), id = awake(900 + x, 700, type);
      run(12); if (slow) use(); else run(1);
      const from = sim.zx[at(id)]!, y = sim.zy[at(id)]!;
      run(20);
      return Math.hypot(sim.zx[at(id)]! - from, sim.zy[at(id)]! - y);
    };
    expect(way(Z_WALKER, 190, true) / way(Z_WALKER, 190, false)).toBeCloseTo(1 - CALM.slow, 1);
    expect(way(Z_BOSS, 200, true) / way(Z_BOSS, 200, false)).toBeCloseTo(1 - CALM.boss, 1);
    expect(way(Z_WALKER, 400, true)).toBeCloseTo(way(Z_WALKER, 400, false), 3);
  });
  it('slows acid in the air', () => {
    const flown = (slow: boolean) => {
      const { sim, use, run } = gunner(1);
      if (slow) use();
      sim.shots = [{ id: 1, x: 900, y: 600, px: 900, py: 600, vx: 200, vy: 0, life: 3, damage: 1 }];
      run(10);
      return sim.shots[0]!.x - 900;
    };
    expect(flown(true) / flown(false)).toBeCloseTo(1 - CALM.slow, 5);
  });
  it('gets out of a ring of zombies on foot, with far less health lost than without', () => {
    const escape = (tier: number) => {
      const { sim, p, awake } = gunner(Math.max(1, tier));
      sim.god = false; p.stats.maxHp = p.hp = 1000; p.stats.dodge = 0;
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; awake(900 + Math.cos(a) * 60, 700 + Math.sin(a) * 60, i % 4 ? Z_WALKER : Z_RUNNER); }
      for (let t = 0; t < 90; t++) { sim.step([{ mx: 1, my: 0, buttons: tier && t === 0 ? BTN_ABILITY1 : 0 }]); sim.events = []; }
      let near = 1e9;
      for (let i = 0; i < sim.zn; i++) near = Math.min(near, Math.hypot(sim.zx[i]! - p.x, sim.zy[i]! - p.y));
      return { lost: 1000 - p.hp, near };
    };
    const without = escape(0);
    for (const tier of TIERS) {
      const { lost, near } = escape(tier);
      expect(lost, `level ${tier}`).toBeLessThan(without.lost * 0.6);
      expect(near, `level ${tier}`).toBeGreaterThan(90);
    }
  });
  it('leaves stuns, burning and those in the air alone', () => {
    const after = (slow: boolean) => {
      const { sim, at, awake, use, run } = gunner(5), id = awake(1000, 700);
      const z = at(id);
      sim.zstun[z] = 1;
      if (slow) use(); else run(1);
      sim.zstun[z] = 0.5; sim.zfly[z] = sim.zair[z] = 0.4; sim.zkx[z] = 300;
      sim.zburn[z] = 2; sim.zbdps[z] = 10; sim.zbown[z] = 0; sim.zbsrc[z] = SOURCE.flamer;
      run(24);
      return [sim.zx[z], sim.zhp[z], sim.zstun[z], sim.zburn[z]].map((v) => Math.round(v! * 100));
    };
    expect(after(true)).toEqual(after(false));
  });
  it('does not hold back the fury of a wave, and helps less against it', () => {
    const furious = (slow: boolean) => {
      const { sim, at, awake, use, run } = gunner(3), id = awake(1090, 700);
      (sim as unknown as { phaseT: number }).phaseT = 1e4;
      run(12); if (slow) use(); else run(1);
      const from = sim.zx[at(id)]!, before = (sim as unknown as { phaseT: number }).phaseT;
      run(12);
      expect((sim as unknown as { phaseT: number }).phaseT - before).toBeCloseTo(12 * TICK, 4);
      expect(sim.fury).toBe(1);
      return from - sim.zx[at(id)]!;
    };
    expect(furious(true) / furious(false)).toBeCloseTo(1 - CALM.slow * (1 - CALM.fury), 1);
  });

  it('two gunners do not slow anybody twice', () => {
    const way = (users: number) => {
      const { s } = two('coop', 3, ['gunner', 'gunner']);
      s.god = true;
      s.spawnZombie(Z_WALKER, 950, 850, 0);
      const z = s.zn - 1;
      for (let t = 0; t < 12; t++) s.step([idle, idle]);
      s.step([0, 1].map((n) => ({ ...idle, buttons: n < users ? BTN_ABILITY1 : 0 })));
      expect(s.players.filter((p) => p.slowmo > 0)).toHaveLength(users);
      const x = s.zx[z]!, y = s.zy[z]!;
      for (let t = 0; t < 15; t++) s.step([idle, idle]);
      return Math.hypot(s.zx[z]! - x, s.zy[z]! - y);
    };
    expect(way(1)).toBeLessThan(way(0) * 0.6);
    expect(way(2)).toBeCloseTo(way(1), 5);
  });
  it('friends stay as fast as they are', () => {
    const { s, q } = two('coop', 5);
    s.step([{ ...idle, buttons: BTN_ABILITY1 }, idle]);
    const x = q.x;
    for (let t = 0; t < 30; t++) s.step([idle, { mx: 1, my: 0, buttons: 0 }]);
    expect(q.slow).toBe(0);
    expect(q.x - x).toBeGreaterThan(95);
  });

  it('is never the usual state: a rest after each one that nothing shortens, together with a storm as well', () => {
    for (const tier of TIERS) for (const items of [0, 200]) {
      const { sim, p } = gunner(tier);
      p.abilities[1] = { id: 'storm', tier };
      p.stats.cooldown = items;
      let slow = 0, safe = 0;
      const all = ticks(120);
      for (let t = 0; t < all; t++) {
        // Both as often as they can be, and with kills that make everything ready at once
        if (items) p.abilityCd = [0, p.abilityCd[1]];
        sim.step([{ mx: 0, my: 0, buttons: t % 2 ? BTN_ABILITY1 | BTN_ABILITY2 : 0 }]);
        sim.events = [];
        if (p.slowmo > 0) slow++;
        if (p.slowmo > 0 && p.storm > 0) safe++;
      }
      expect(slow / all, `level ${tier}, ${items}`).toBeLessThan(items ? calmSeconds(tier) / (calmSeconds(tier) + CALM.rest) + 0.03 : 0.33);
      expect(safe / all).toBeLessThan(0.45);
    }
  });
});

describe('Levels of bullet time', () => {
  it('II: neither shooting nor walking sideways slows down, on level I both do', () => {
    const walked = (tier: number, buttons: number) => {
      const { sim, p, use } = gunner(tier);
      use();
      const y = p.y;
      for (let t = 0; t < 30; t++) sim.step([{ mx: 0, my: 1, ax: 1, ay: 0, buttons }]);
      return p.y - y;
    };
    const guns = BTN_PRIMARY | BTN_SECONDARY;
    expect(walked(1, guns)).toBeLessThan(walked(2, guns) * 0.92);
    expect(walked(2, 0)).toBeCloseTo((208 * 30 * TICK), 0);
  });
  it('III: breaks off charges and drops acid', () => {
    const run = (tier: number) => {
      const s = gunner(tier), id = s.awake(1050, 700, Z_BRUTE);
      s.sim.zstate[s.at(id)] = 2; s.sim.zt[s.at(id)] = 0.5;
      s.sim.shots = [[950, 800], [900, 1100]].map(([x, y], n) => ({ id: n, x: x!, y: y!, px: x!, py: y!, vx: 1, vy: 0, life: 9, damage: 1 }));
      s.use();
      return [s.sim.zstate[s.at(id)], s.sim.shots.length, s.forms(TIME.cut).length];
    };
    expect(run(2)).toEqual([2, 2, 0]);
    expect(run(3)).toEqual([0, 1, 1]);
  });
  it('IV: whoever is in the circle at the end stands still', () => {
    const stunned = (tier: number) => {
      const s = gunner(tier), near = s.awake(1000, 700), far = s.awake(1600, 700);
      s.use(); s.run(ticks(calmSeconds(tier)) - 3);
      expect(s.sim.zstun[s.at(near)]).toBeLessThanOrEqual(0);
      s.run(4);
      return [s.sim.zstun[s.at(near)]! > 0.5, s.sim.zstun[s.at(far)]! > 0, s.forms(TIME.still).length];
    };
    expect(stunned(3)).toEqual([false, false, 0]);
    expect(stunned(4)).toEqual([true, false, 1]);
  });
  it('V: at the end everybody loses a quarter of what is missing once more, with a limit for the big ones', () => {
    const s = gunner(5), hurt = s.dummy(1000, 700, 100), whole = s.dummy(800, 700, 100), big = s.dummy(900, 800, 1e6);
    s.sim.zhp[s.at(hurt)] = 60; s.sim.zhp[s.at(big)] = 1e5;
    s.use(); s.run(ticks(calmSeconds(5)) + 1);
    expect([s.hp(hurt), s.hp(whole), s.hp(big)]).toEqual([50, 100, Math.fround(1e5 - 120 * zombieHpScale(s.sim.wave))]);
    expect([s.forms(TIME.noon).length, s.forms(TIME.still).length]).toEqual([1, 1]);
  });
  it('nothing happens at the end if the gunner has fallen', () => {
    const s = gunner(5);
    s.use();
    s.sim.god = false; s.p.stats.dodge = 0; s.p.invuln = 0; s.p.lifeline = 0; s.p.stats.secondWind = 0;
    s.sim.hurtPlayer(s.p, 1e6, 0, 0);
    expect([s.p.alive, s.p.slowmo]).toEqual([false, 0]);
    s.run(ticks(4));
    expect(s.forms(TIME.noon)).toEqual([]);
  });
  it('arena: a fifth slower for a moment, shots drop, and the wounds count half', () => {
    expect(MAX_ABILITY_TIER).toBe(5);
    const { s, p, q } = two('arena', 5);
    s.spawnBullet(970, 760, Math.PI, 10, 3, 1, 0, 0, 0, q.id, false, false, SOURCE.pistol);
    q.hp = q.stats.maxHp / 2;
    const hp = q.hp;
    s.step([{ ...idle, buttons: BTN_ABILITY1 }, idle]);
    expect(q.slow).toBeCloseTo(CALM.duel.slow);
    s.step([idle, idle]);
    expect(s.bn).toBe(0);
    let slow = 2;
    for (let t = 0; t < 60; t++) { s.step([idle, idle]); if (q.slow > 0) slow++; }
    expect(slow * TICK).toBeCloseTo(CALM.duel.seconds, 1);
    expect(p.slowmo).toBeLessThan(0);
    expect(hp - q.hp).toBeGreaterThan(0);
    expect(hp - q.hp).toBeLessThanOrEqual(hp / 8 + 1);
  });
});
