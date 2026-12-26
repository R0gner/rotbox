import { describe, expect, it } from 'vitest';
import { Bots } from '../../../src/sim/bot';
import { CROWDING, SPRING, UNITS, Z_BOSS, Z_BRUTE } from '../../../src/sim/content';
import { loadSim, saveSim } from '../../../src/sim/save';
import { plateRange, plateUses } from '../../../src/sim/levels/springplate';
import { BTN_ABILITY1, BTN_PRIMARY, Sim, TICK, type Player, type PlayerInput } from '../../../src/sim/sim';
import { addUnit, type Unit } from '../../../src/sim/units';
import { scene, useOf } from '../levels/scene';

const IDLE: PlayerInput = { mx: 0, my: 0, buttons: 0 }, RIGHT: PlayerInput = { mx: 1, my: 0, buttons: 0 };

/** The tinkerer has just put one down and looks to the right */
function placed(tier = 1) {
  const s = scene('engineer', { ability: ['springplate', tier] }), index = (id: number) => Array.from(s.sim.zid.subarray(0, s.sim.zn)).indexOf(id);
  s.sim.arrivals = []; // nothing in the way
  s.run(2); s.run(1, useOf('springplate'));
  return { ...s, u: s.sim.units[0]!, at: (id: number) => ({ x: s.sim.zx[index(id)]!, y: s.sim.zy[index(id)]!, fly: s.sim.zfly[index(id)]!, i: index(id) }) };
}
/** A plate with two on the same side next to it. Nothing spawns, and the wave goes on. */
function pair(second: 'gunner' | 'engineer' = 'gunner'): { s: Sim; p: Player; mate: Player; u: Unit } {
  const s = new Sim(3, 2, { characters: ['engineer', second] }), [p, mate] = s.players as [Player, Player];
  s.map.solid.fill(0);
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  s.spawnZombie(0, 1e5, 1e5, 0);
  s.zstun[0] = 1e9;
  Object.assign(p, { x: 900, y: 400, px: 900, py: 400, face: 0 });
  Object.assign(mate, { x: 850, y: 700, px: 850, py: 700, face: 0 });
  const u = addUnit(s, p, 'springplate', 900, 700, 1)!;
  u.state = 1;
  return { s, p, mate, u };
}
const run = (s: Sim, ticks: number, inputs = [IDLE, IDLE]) => { for (let i = 0; i < ticks; i++) s.step(inputs); };

describe('The spring plate', () => {
  it('throws everybody close by away, stays there, and leaves the tinkerer standing', () => {
    const s = scene('engineer', { ability: ['springplate', 1] }), ring = [0, 2, 4].map((a) => s.dummy(900 + Math.cos(a) * 60, 700 + Math.sin(a) * 60)), far = s.dummy(1100, 700);
    const d = (id: number) => { const i = Array.from(s.sim.zid).indexOf(id); return Math.hypot(s.sim.zx[i]! - 900, s.sim.zy[i]! - 700); };
    s.run(2); s.run(1, useOf('springplate')); s.run(60);
    for (const id of ring) expect(d(id)).toBeGreaterThan(150);
    expect(d(far)).toBeGreaterThan(185);
    expect(s.hp(ring[0]!)).toBeLessThan(1e6);
    expect([s.p.x, s.p.y]).toEqual([900, 700]);
    expect(s.sim.units.map((u) => u.kind)).toEqual(['springplate']);
  });
  it('there is no limit, but each one makes the next take longer', () => {
    const { sim, p, run: go } = placed(), first = sim.units[0]!.id;
    for (const x of [1000, 1100]) { p.abilityCd[0] = 0; p.x = x; go(2); go(1, useOf('springplate')); }
    expect(sim.units.map((u) => Math.round(u.x))).toEqual([900, 1000, 1100]);
    expect(sim.units[0]!.id).toBe(first);
    p.abilityCd[0] = 5;
    go(60);
    expect(p.abilityCd[0]).toBeCloseTo(5 - 1 / (1 + 3 * CROWDING.springplate));
  });
  it('throws who steps on it where the tinkerer was aiming, brutes less far, bosses not at all', () => {
    const land = (type: number) => {
      const { dummy, run: go, at, p } = placed();
      p.y = 1000;
      go(60);
      const id = dummy(900, 700, 1e6, type);
      go(90);
      return at(id).x - 900;
    };
    expect(land(0)).toBeGreaterThan(plateRange(1) * 0.8);
    expect(land(Z_BRUTE)).toBeGreaterThan(plateRange(1) * 0.3);
    expect(land(Z_BRUTE)).toBeLessThan(plateRange(1) * 0.65);
    expect(land(Z_BOSS)).toBeCloseTo(0, 0);
  });
  it('they fly over the others, and get up again after a moment', () => {
    const { dummy, run: go, at, p, sim } = placed();
    p.y = 1000;
    const between = dummy(1010, 700);
    go(60);
    const id = dummy(900, 700);
    sim.zstun[at(id).i] = 0;
    go(10);
    expect(at(id).fly).toBeGreaterThan(0);
    go(35);
    expect(at(id).x).toBeGreaterThan(1060);
    expect(at(between).x).toBeCloseTo(1010, 0);
    expect(sim.zstun[at(id).i]).toBeGreaterThan(0);
    go(60);
    expect(sim.zstun[at(id).i]).toBeLessThanOrEqual(0);
  });
  it('throws a few at once and then pauses', () => {
    const { dummy, run: go, at, p } = placed();
    p.y = 1000;
    go(60);
    const crowd = [0, 1, 2, 3, 4].map((n) => dummy(896 + n * 2, 700));
    go(2);
    expect(crowd.filter((id) => at(id).fly > 0)).toHaveLength(3);
    go(90);
    expect(crowd.filter((id) => at(id).x > 1000)).toHaveLength(5);
  });
  it('is worn out after so many throws', () => {
    const { dummy, run: go, u, p, sim } = placed();
    p.y = 1000;
    let n = 0;
    for (; sim.units.length && n < 40; n++) { dummy(900, 700); go(50); }
    expect(n).toBe(plateUses(1));
    expect(u.hp).toBeLessThanOrEqual(0);
  });
  it('nobody bites it or is held up by it', () => {
    const { s, u } = pair();
    s.spawnZombie(0, 930, 700, 0);
    u.cd = 1e9;
    let least = u.hp;
    for (let n = 0; n < 120; n++) { run(s, 1); least = Math.min(least, u.hp); }
    expect(least).toBeGreaterThanOrEqual(UNITS.springplate.hp);
  });
  it('comes back from a save, also with somebody in the air', () => {
    const { dummy, run: go, sim, p } = placed();
    p.y = 1000;
    go(60); dummy(900, 700); go(5);
    const back = loadSim(JSON.parse(JSON.stringify(saveSim(sim))))!;
    expect(back.units[0]).toMatchObject({ kind: 'springplate', state: sim.units[0]!.state });
    expect(Array.from(back.zfly.subarray(0, back.zn))).toEqual(Array.from(sim.zfly.subarray(0, sim.zn)));
  });
});

describe('Players on a spring plate', () => {
  it('fly where they walk, over the zombies and unhurt', () => {
    const { s, mate, u } = pair(), hp = mate.hp;
    for (let n = 0; n < 5; n++) s.spawnZombie(0, 990 + n * 10, 700, 0);
    let flew = 0;
    for (let n = 0; n < 60; n++) { run(s, 1, [IDLE, RIGHT]); if (mate.fly > 0) { flew++; expect(mate.invuln).toBeGreaterThan(0); } }
    expect(flew * TICK).toBeCloseTo(SPRING.distance / SPRING.speed, 1);
    expect(mate.x).toBeGreaterThan(1100);
    expect(mate.hp).toBe(hp);
    // Friends do not wear it down
    expect(u.hp).toBe(u.max);
  });
  it('fly over walls of a builder', () => {
    const { s, p, mate } = pair();
    addUnit(s, p, 'wall', 1025, 725, 1);
    run(s, 60, [IDLE, RIGHT]);
    expect(mate.x).toBeGreaterThan(1070);
  });
  it('can walk past it, and stand on it', () => {
    const { s, mate } = pair();
    mate.y = 700 - SPRING.step - 4;
    run(s, 40, [IDLE, RIGHT]);
    expect(mate.fly).toBe(0);
    mate.x = 900; mate.y = 700;
    run(s, 40);
    expect(mate.fly).toBe(0);
  });
  it('whoever put it down has to leave it once', () => {
    const { sim, p } = placed(), back = { ...RIGHT, mx: -1 };
    const go = (n: number, input: PlayerInput) => { let flew = false; for (let i = 0; i < n; i++) { sim.step([input]); flew ||= p.fly > 0; } return flew; };
    expect(go(20, RIGHT)).toBe(false);
    expect(p.x).toBeGreaterThan(900 + SPRING.left);
    expect(go(40, back)).toBe(true);
    expect(p.x).toBeLessThan(800);
  });
  it('are not thrown back at once', () => {
    const { s, mate, p } = pair();
    let throws = 0, before = 0;
    const other = addUnit(s, p, 'springplate', 1140, 700, 1)!;
    other.state = 1;
    for (let n = 0; n < 60; n++) { run(s, 1, [IDLE, RIGHT]); if (mate.fly > 0 && before <= 0) throws++; before = mate.fly; }
    expect(throws).toBe(1);
  });
  it('cannot shoot or use anything in the air', () => {
    const { s, mate } = pair('engineer');
    let shots = 0;
    for (let n = 0; n < 40; n++) {
      s.events = [];
      run(s, 1, [IDLE, { ...RIGHT, ax: 1, ay: 0, buttons: mate.fly > 0 ? BTN_PRIMARY | BTN_ABILITY1 : 0 }]);
      if (mate.fly > 0) shots += s.events.filter((e) => e.t === 'shot').length;
    }
    expect(shots).toBe(0);
  });
});

describe('Bots and the spring plate', () => {
  it('do not jump back and forth on their own', () => {
    for (const seed of [1, 2, 3]) {
      const s = new Sim(seed, 1, { characters: ['engineer'] }), p = s.players[0]!, bots = new Bots(seed);
      s.god = true;
      p.cpu = 'hard';
      s.startWave();
      let jumps = 0, before = 0, air = 0;
      const seconds = 40;
      for (let n = 0; n < seconds / TICK; n++) {
        s.step(bots.drive(s, [IDLE]));
        if (p.fly > 0) air++;
        if (p.fly > 0 && before <= 0) jumps++;
        before = p.fly;
      }
      expect(jumps, `seed ${seed}`).toBeLessThan(seconds / 4);
      expect(air * TICK, `seed ${seed}`).toBeLessThan(seconds * 0.15);
    }
  });
});
