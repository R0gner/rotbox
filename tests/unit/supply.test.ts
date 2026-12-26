/** The supply drop: when it comes and instead of what, whom it hits, what is in it, and that it is gone after a while. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { Bots } from '../../src/sim/bot';
import { CRATES, SUPPLY, Z_BOSS, classOf } from '../../src/sim/content';
import { planCrates, prizeOdds, stepCrates } from '../../src/sim/crates';
import { openLab } from '../../src/sim/lab';
import { COLS, ROWS, TILE } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_PRIMARY, Sim, TICK, type GameEvent } from '../../src/sim/sim';
import { posts } from '../../src/sim/generator';
import { addUnit } from '../../src/sim/units';
import { scene } from './levels/scene';

const SECOND = Math.round(1 / TICK);
const none = { mx: 0, my: 0, buttons: 0 };
/** A field on which nothing comes by itself, in wave 6 */
function quiet() {
  const s = scene('survivor', {});
  s.sim.wave = 6; s.sim.arrivals = []; s.sim.generator = null;
  s.run(1);
  s.events.length = 0;
  return s;
}
const landed = (e: GameEvent) => e.t === 'crate' && e.kind === 'supply' && !e.open;

describe('A supply drop', () => {
  it('comes in every third wave from wave 4 on, instead of the second weapon crate', () => {
    for (const wave of [3, 4, 12]) {
      let drops = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const s = new Sim(seed, 1);
        s.wave = wave;
        planCrates(s);
        const kinds = s.arrivals.map((a) => a.kind).filter((k) => k !== 'medical');
        expect(kinds).toHaveLength(2);
        expect(kinds[0]).toBe('weapon');
        drops += Number(kinds[1] === 'supply');
      }
      if (wave < SUPPLY.from) expect(drops).toBe(0);
      else expect(Math.abs(drops / 300 - SUPPLY.chance), `wave ${wave}`).toBeLessThan(0.08);
    }
  });

  it('does not come in the arena or in the lab', () => {
    const arena = new Sim(1, 2, { mode: 'arena', rounds: 3 }), lab = new Sim(1, 1);
    openLab(lab);
    for (const s of [arena, lab]) { s.wave = 9; planCrates(s); expect(s.arrivals).toEqual([]); }
  });

  it('is announced by smoke far away in an open place, and lands there five seconds later', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = new Sim(seed, 4);
      s.wave = 9;
      s.arrivals = [{ kind: 'supply', wait: 0 }];
      s.events = [];
      stepCrates(s);
      const { x, y } = s.drop!, c = Math.floor(x / TILE), r = Math.floor(y / TILE);
      expect(s.events).toEqual([{ t: 'supply', x, y, gone: false }]);
      for (const p of s.players) expect(Math.hypot(p.x - x, p.y - y)).toBeGreaterThan(400);
      for (let j = r - 1; j <= r + 1; j++) for (let i = c - 1; i <= c + 1; i++) expect(i >= 0 && j >= 0 && i < COLS && j < ROWS && !s.map.solid[j * COLS + i]).toBe(true);
      for (const o of [...s.barrels, ...posts(s)]) expect(Math.hypot(o.x - x, o.y - y)).toBeGreaterThan(50);
      let ticks = 0;
      while (s.drop && ticks < 1000) { stepCrates(s); ticks++; }
      expect(ticks * TICK).toBeCloseTo(SUPPLY.fall, 1);
      expect(s.crates).toMatchObject([{ x, y, kind: 'supply' }]);
    }
  });

  it('crushes zombies, takes a share of a boss and pushes the others away', () => {
    const { sim, run, dummy, hp } = quiet();
    const below = dummy(500, 300, 100), boss = dummy(540, 300, 1e4, Z_BOSS), beside = dummy(500 + SUPPLY.push - 5, 300, 100), far = dummy(900, 300, 100);
    const at = (id: number) => { for (let i = 0; i < sim.zn; i++) if (sim.zid[i] === id) return sim.zx[i]!; return NaN; };
    sim.drop = { x: 500, y: 300, t: TICK };
    run(20);
    expect(hp(below)).toBeLessThanOrEqual(0);
    expect(hp(boss)).toBeCloseTo(1e4 * (1 - SUPPLY.boss), 0);
    expect([hp(beside), hp(far)]).toEqual([100, 100]);
    expect(at(beside)).toBeGreaterThan(500 + SUPPLY.push + 5);
    expect(at(far)).toBe(900);
  });

  it('hurts no player and leaves nobody below it, not even next to a wall', () => {
    for (const [dx, dy, wall] of [[0, 0, false], [10, -4, false], [30, 0, true]] as const) {
      const { sim, p, run } = quiet(), x = 20.5 * TILE, y = 14.5 * TILE;
      sim.god = false;
      if (wall) for (let r = 0; r < ROWS; r++) sim.map.solid[r * COLS + 22] = 1;
      p.x = p.px = x + dx; p.y = p.py = y + dy;
      const before = p.hp;
      sim.drop = { x, y, t: TICK };
      run(30);
      expect(p.hp).toBe(before);
      expect(Math.hypot(p.x - x, p.y - y)).toBeGreaterThanOrEqual(CRATES.body - 0.5);
      expect(sim.map.isSolid(p.x, p.y)).toBe(false);
      // And they get away
      const from = { x: p.x, y: p.y };
      for (let n = 0; n < SECOND; n++) sim.step([{ ...none, mx: 0, my: 1 }]);
      expect(p.y - from.y).toBeGreaterThan(100);
    }
  });

  it('crushes what was built there', () => {
    const { sim, p, run } = quiet();
    addUnit(sim, p, 'wall', 510, 300, 1);
    sim.drop = { x: 500, y: 300, t: TICK };
    run(3);
    expect(sim.units).toEqual([]);
  });

  it('is shot open like a crate: no rubbish, and a heart for everybody in the run', () => {
    const { sim, p, run } = quiet();
    sim.crates = [{ x: p.x + 160, y: p.y, hp: SUPPLY.health, kind: 'supply', life: 20 }];
    run(4 * SECOND, BTN_PRIMARY);
    expect(sim.crates).toEqual([]);
    expect(sim.finds.map((f) => f.kind).sort()).toEqual(['heart', 'prize']);
    for (const luck of [0, 40]) {
      const odds = prizeOdds(luck, true), usual = prizeOdds(luck);
      expect(odds.rubbish).toBe(0);
      expect(odds.great + odds.fine).toBeCloseTo(100);
      expect(odds.great / odds.fine).toBeCloseTo(usual.great / usual.fine);
    }
    for (let seed = 1; seed <= 60; seed++) {
      const s = scene('survivor', {}, seed);
      s.sim.finds = [{ x: s.p.x, y: s.p.y, kind: 'prize', life: 5, good: true }];
      s.run(2 * SECOND);
      expect(classOf(s.p.weapons[0].id)).not.toBe('rubbish');
    }
    const four = new Sim(3, 4);
    four.crates = [{ x: 500, y: 300, hp: 0, kind: 'supply', life: 9 }];
    stepCrates(four);
    expect(four.finds.filter((f) => f.kind === 'heart')).toHaveLength(4);
  });

  it('is gone 20 seconds after landing, and with the end of the wave', () => {
    const { sim, run, events } = quiet();
    sim.drop = { x: 300, y: 300, t: TICK };
    run(Math.round(19.8 * SECOND));
    expect(events.filter(landed)).toHaveLength(1);
    expect(sim.crates).toHaveLength(1);
    run(Math.round(0.4 * SECOND));
    expect(sim.crates).toEqual([]);
    expect(events.filter((e) => e.t === 'supply')).toMatchObject([{ gone: true }]);
    sim.drop = { x: 300, y: 300, t: 3 };
    sim.openShop();
    expect(sim.drop).toBeNull();
  });

  it('is there again after loading, and arrives online', () => {
    const { sim } = quiet(), area = { l: 0, r: 100, t: 0, b: 100 };
    sim.drop = { x: 1200, y: 640, t: 3.2 };
    sim.crates = [{ x: 200, y: 240, hp: 30, kind: 'supply', life: 7.5 }, { x: 700, y: 300, hp: 24, kind: 'weapon' }];
    sim.finds = [{ x: 400, y: 400, kind: 'prize', life: 5, good: true }];
    const again = loadSim(JSON.parse(JSON.stringify(saveSim(sim))))!;
    expect([again.drop, again.crates, again.finds]).toEqual([sim.drop, sim.crates, sim.finds]);
    sim.events = [{ t: 'supply', x: 1200, y: 640, gone: false }, { t: 'crate', kind: 'supply', x: 1200, y: 640, open: false }];
    const d = decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set(), area, events: sim.events }));
    expect(d.drop!.t).toBeCloseTo(3.2, 1);
    expect(Math.hypot(d.drop!.x - 1200, d.drop!.y - 640)).toBeLessThan(1);
    expect(d.crates.map((c) => [c.kind, c.life])).toEqual([['supply', 7.5], ['weapon', undefined]]);
    expect(d.events.map((e) => e.t), 'heard from everywhere').toEqual(['supply', 'crate']);
  });

  it('draws computer players, who wait beside the smoke and open it', () => {
    let taken = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { sim, p } = quiet(), bots = new Bots(seed);
      p.cpu = 'normal';
      sim.drop = { x: p.x + 500, y: p.y - 200, t: 5 };
      let below = false;
      for (let n = 0; n < 20 * SECOND && !p.aside; n++) {
        sim.step(bots.drive(sim, [none]));
        if (sim.drop) below ||= Math.hypot(p.x - sim.drop.x, p.y - sim.drop.y) < SUPPLY.radius;
      }
      expect(below).toBe(false);
      taken += Number(!!p.aside);
    }
    expect(taken).toBeGreaterThanOrEqual(5);
  });
});
