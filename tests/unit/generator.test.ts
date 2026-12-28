/** The generator: where it stands and instead of what, how it is started and interrupted, and what its tower does. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { barrelCount } from '../../src/sim/barrels';
import { Bots, botInput } from '../../src/sim/bot';
import { GENERATOR, cratePower } from '../../src/sim/content';
import { posts, towerOf, type Generator } from '../../src/sim/generator';
import { openLab } from '../../src/sim/lab';
import { COLS, ROWS, TILE, WORLD_H, WORLD_W } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type Player } from '../../src/sim/sim';
import { scene } from './levels/scene';

const SECOND = Math.round(1 / TICK);
const none = { mx: 0, my: 0, buttons: 0 };
const idle = (x: number, y: number): Generator => ({ x, y, state: 'idle', t: 0, by: -1, face: 0, cd: 0 });
/** Wave 6 with one next to the player, and nothing that comes by itself */
function quiet(at: [number, number] = [60, 0]) {
  const s = scene('survivor', {});
  s.sim.wave = 6; s.sim.arrivals = []; s.sim.drop = null;
  const g = s.sim.generator = idle(s.p.x + at[0], s.p.y + at[1]);
  return { ...s, g };
}
/** A wave at its beginning, as it follows on a shop */
function wave(seed: number, n: number, players = 1): Sim {
  const s = new Sim(seed, players);
  s.wave = n - 1;
  s.startWave();
  return s;
}
const news = (s: { events: { t: string }[] }) => s.events.flatMap((e) => (e.t === 'generator' ? [(e as unknown as { how: string }).how] : []));

describe('A generator', () => {
  it('stands there in every third wave from wave 6 on, never together with a supply drop, instead of two barrels', () => {
    for (const n of [5, 6, 14]) {
      let there = 0;
      for (let seed = 1; seed <= 240; seed++) {
        const s = wave(seed, n);
        expect(s.barrels.length).toBe(barrelCount(s.wave) - (s.generator ? GENERATOR.barrels : 0));
        if (!s.generator) continue;
        there++;
        expect(s.arrivals.some((a) => a.kind === 'supply')).toBe(false);
      }
      if (n < GENERATOR.from) expect(there).toBe(0);
      else expect(Math.abs(there / 240 - 1 / 3), `wave ${n}`).toBeLessThan(0.09);
    }
  });

  it('is in an open place away from the edge, from everybody and from barrels, also when those of the wave before are left', () => {
    let seen = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const s = wave(seed, 8, 2);
      for (let n = 9; n < 12; n++) {
        s.startWave();
        const g = s.generator;
        if (!g) continue;
        seen++;
        const x = (g.x + towerOf(g).x) / 2, c = Math.floor(x / TILE), r = Math.floor(g.y / TILE);
        expect(Math.min(x, g.y, WORLD_W - x, WORLD_H - g.y)).toBeGreaterThan(GENERATOR.edge * TILE);
        for (let j = r - 2; j <= r + 2; j++) for (let i = c - 2; i <= c + 2; i++) expect(s.map.solid[j * COLS + i]).toBe(0);
        for (const p of s.players) expect(Math.hypot(p.x - x, p.y - g.y)).toBeGreaterThan(300);
        for (const o of posts(s)) for (const b of s.barrels) expect(Math.hypot(b.x - o.x, b.y - o.y)).toBeGreaterThan(60);
        expect(s.barrels.length).toBe(barrelCount(n) - GENERATOR.barrels);
      }
    }
    expect(seen).toBeGreaterThan(30);
  });

  it('is not in the arena or in the lab', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const arena = new Sim(seed, 2, { mode: 'arena', rounds: 3 }), lab = new Sim(seed, 1);
      openLab(lab);
      for (const s of [arena, lab]) { s.wave = 9; s.startWave(); expect(s.generator).toBeNull(); }
    }
  });

  it('is in the way together with its tower, also for the prediction', () => {
    for (const replica of [false, true]) {
      const { sim, p, g } = quiet([100, 0]);
      sim.replica = replica;
      for (let n = 0; n < SECOND; n++) if (replica) sim.predict(0, { ...none, mx: 1 }, false); else sim.step([{ ...none, mx: 1 }]);
      expect(p.x).toBeLessThan(g.x - 20);
      p.x = p.px = towerOf(g).x + 60;
      for (let n = 0; n < SECOND; n++) if (replica) sim.predict(0, { ...none, mx: -1 }, false); else sim.step([{ ...none, mx: -1 }]);
      expect(p.x).toBeGreaterThan(towerOf(g).x + 20);
    }
  });

  it('starts after three seconds next to it, runs for fifteen, and is burnt out then', () => {
    const s = quiet(), { sim, g, run } = s;
    run(Math.round(2.9 * SECOND));
    expect(g.state).toBe('idle');
    run(Math.round(0.2 * SECOND));
    expect([g.state, g.by]).toEqual(['on', 0]);
    run(Math.round(14.7 * SECOND));
    expect(g.state).toBe('on');
    run(Math.round(0.4 * SECOND));
    expect(g.state).toBe('out');
    run(5 * SECOND);
    expect(g.state).toBe('out');
    expect(posts(sim)).toHaveLength(2);
    expect(news(s)).toEqual(['near', 'starts', 'out']);
  });

  it('counts everybody together once, and somebody else can go on', () => {
    const sim = new Sim(4, 2), [a, b] = sim.players as [Player, Player];
    sim.map.solid.fill(0); sim.startWave(); sim.god = true; sim.toSpawn = 5; sim.spawnAcc = -1e6; sim.barrels = []; sim.arrivals = [];
    const g = sim.generator = idle(900, 700), step = (seconds: number) => { for (let n = 0; n < seconds * SECOND; n++) sim.step([none, none]); };
    for (const p of [a, b]) { p.x = p.px = 840; p.y = p.py = 700 + p.id * 40; }
    step(2);
    expect(g.t).toBeCloseTo(2, 1);
    a.x = a.px = 200;
    step(0.5);
    expect(g.t).toBeCloseTo(2.5, 1);
    expect(g.by).toBe(1);
    step(0.6);
    expect([g.state, g.by]).toEqual(['on', 1]);
  });

  it('begins again when whoever starts it is hurt, and goes back when nobody is there', () => {
    const s = quiet(), { sim, p, g, run } = s;
    run(2 * SECOND);
    sim.god = false;
    sim.hurtPlayer(p, 1, 0, 0);
    expect(g.t).toBe(0);
    expect(sim.events.filter((e) => e.t === 'generator')).toMatchObject([{ how: 'stopped' }]);
    sim.god = true;
    run(2 * SECOND);
    p.x = p.px = 300;
    run(SECOND);
    expect(g.t).toBeCloseTo(1, 1);
    run(2 * SECOND);
    expect([g.t, g.by, g.state]).toEqual([0, -1, 'idle']);
    // Once it runs nothing stops it
    p.x = p.px = g.x - 60;
    run(4 * SECOND);
    sim.god = false;
    sim.hurtPlayer(p, 1, 0, 0);
    expect(g.state).toBe('on');
  });

  it('shoots whoever is close, stronger in later waves, and the kills count for whoever started it', () => {
    const dealt = (n: number) => {
      const { sim, g, run, dummy, hp } = quiet();
      sim.wave = n;
      const z = dummy(g.x, g.y - 200), far = dummy(g.x, g.y - 600);
      run(4 * SECOND);
      const from = hp(z);
      run(5 * SECOND);
      expect(hp(far)).toBe(1e6);
      return (from - hp(z)) / 5;
    };
    const dps = GENERATOR.damage / GENERATOR.every;
    expect(dealt(6) / cratePower(6) / dps).toBeGreaterThan(0.8);
    expect(dealt(20) / dealt(6)).toBeCloseTo(cratePower(20) / cratePower(6), 0);
    const { sim, p, g, run, dummy } = quiet();
    dummy(g.x, g.y - 200, 20);
    run(5 * SECOND);
    expect(p.round.by.generator).toMatchObject({ kills: 1 });
    expect(sim.units).toEqual([]);
  });

  it('says what to do once in a run', () => {
    const s = quiet([140, 0]);
    s.run(5);
    s.sim.generator = idle(s.p.x + 140, s.p.y);
    s.run(5);
    expect(news(s)).toEqual(['near']);
  });

  it('is there again after loading, older saves have none, and it arrives online', () => {
    const { sim, g } = quiet();
    Object.assign(g, { state: 'on', t: 9.4, by: 0, face: 1.2, cd: 0.05 });
    sim.told = true;
    sim.zx[0] = sim.zy[0] = 100; // the one that keeps the wave going is outside, where no saved run has any
    const data = JSON.parse(JSON.stringify(saveSim(sim))), again = loadSim(data)!;
    expect([again.generator, again.told]).toEqual([g, true]);
    expect(loadSim({ ...data, generator: { ...g, by: 7 } })).toBeNull();
    for (const k of ['drop', 'generator', 'told']) delete data[k];
    const old = loadSim(data)!;
    expect([old.drop, old.generator, old.told]).toEqual([null, null, false]);
    sim.events = [{ t: 'generator', x: g.x, y: g.y, how: 'starts' }];
    const d = decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set(), area: { l: -9e3, r: 9e3, t: -9e3, b: 9e3 }, events: sim.events }));
    expect(d.generator).toMatchObject({ state: 'on', by: 0 });
    expect(d.generator!.t).toBeCloseTo(9.4, 0);
    expect(d.generator!.face).toBeCloseTo(1.2, 1);
    expect(d.events).toMatchObject([{ t: 'generator', how: 'starts' }]);
  });

  it('is started by computer players while it is worth it, and they stay near its tower', () => {
    let started = 0, near = 0, ticks = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { sim, p, g } = quiet([420, -160]), bots = new Bots(seed);
      p.cpu = 'normal';
      sim.toSpawn = 60; sim.spawnAcc = -1e6;
      for (let n = 0; n < 14 * SECOND; n++) {
        sim.step(bots.drive(sim, [none]));
        if (g.state === 'on') { ticks++; near += Number(Math.hypot(p.x - g.x, p.y - g.y) < 320); }
      }
      started += Number(g.state !== 'idle');
    }
    expect(started).toBeGreaterThanOrEqual(5);
    expect(near / ticks).toBeGreaterThan(0.8);
    const { sim, g } = quiet([420, -160]);
    sim.toSpawn = 60; sim.spawnAcc = -1e6;
    for (let n = 0; n < 14 * SECOND; n++) sim.step([botInput(sim, 0)]);
    expect(g.state, 'the simple one').toBe('on');
    // With hardly anybody left nobody bothers
    const few = quiet([420, -160]), bots = new Bots(1);
    few.p.cpu = 'normal';
    few.sim.toSpawn = 3; few.sim.spawnAcc = -1e6;
    for (let n = 0; n < 10 * SECOND; n++) few.sim.step(bots.drive(few.sim, [none]));
    expect(few.g.state).toBe('idle');
  });
});
