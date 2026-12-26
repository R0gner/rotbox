/** The loot runner: when it comes, that it keeps running, what it loses, and that no wave waits for it. */
import { describe, expect, it } from 'vitest';
import { LOOTER, PURSE, Z_LOOTER, Z_WALKER, lootPurse, waveBonus } from '../../src/sim/content';
import { flee, looters, planLooter } from '../../src/sim/looter';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type GameEvent } from '../../src/sim/sim';

/** A wave in which nothing comes by itself, with a loot runner at this place */
function chase(seed: number, players = 1, wave = 5) {
  const s = new Sim(seed, players);
  s.wave = wave; s.god = true; s.arrivals = []; s.loot = 0; s.barrels = []; s.toSpawn = 1;
  s.internals = { ...s.internals, bossPending: false };
  (s as unknown as { spawnStep: () => void }).spawnStep = () => {};
  s.map.collide(1200, 240, 14);
  s.spawnZombie(Z_LOOTER, s.map.ox, s.map.oy, 0);
  s.events = [];
  return s;
}
const still = { mx: 0, my: 0, buttons: 0 };
const hit = (s: Sim, share: number) => s.hurtZombie(0, s.zmax[0]! * share, 1, 0, 0, false, false, 0);
const dropped = (s: Sim) => s.coins.reduce((n, c) => n + c.value, 0);

describe('Loot runner', () => {
  it('comes now and then, never before its wave, at most once, and neither in the arena nor close to anybody', () => {
    let came = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = new Sim(seed, 1);
      expect(s.loot).toBe(0);
      s.wave = 6;
      planLooter(s);
      came += Number(s.loot > 0);
    }
    expect(came / 200).toBeGreaterThan(LOOTER.chance - 0.12);
    expect(came / 200).toBeLessThan(LOOTER.chance + 0.12);
    const arena = new Sim(1, 2, { mode: 'arena', rounds: 3 });
    arena.wave = 9;
    for (let n = 0; n < 40; n++) { planLooter(arena); expect(arena.loot).toBe(0); }
    for (let seed = 1; seed <= 20; seed++) {
      const s = chase(seed, 4);
      s.zn = 0; s.loot = TICK;
      s.step([]);
      expect(looters(s)).toBe(1);
      for (const p of s.players) expect(Math.hypot(p.x - s.zx[0]!, p.y - s.zy[0]!)).toBeGreaterThan(LOOTER.away - 20);
    }
  });

  it('runs across the map without getting stuck, whatever stands around, and is gone in time', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const s = chase(seed, 1 + (seed % 4)), p = s.players[0]!;
      let way = 0, rest = 0, most = 0, t = 0;
      for (; s.zn && t < 30; t += TICK) {
        const x = s.zx[0]!, y = s.zy[0]!, d = Math.hypot(x - p.x, y - p.y) || 1;
        // Every second one is chased by somebody who walks straight at it
        s.step(seed % 2 ? [{ mx: (x - p.x) / d, my: (y - p.y) / d, buttons: 0 }] : [still]);
        if (!s.zn) break;
        const step = Math.hypot(s.zx[0]! - x, s.zy[0]! - y);
        way += step; rest = step < 0.5 ? rest + TICK : 0; most = Math.max(most, rest);
        expect(s.map.isSolid(s.zx[0]!, s.zy[0]!)).toBe(false);
      }
      expect(t, `seed ${seed}`).toBeCloseTo(LOOTER.seconds, 0);
      expect(way, `seed ${seed}`).toBeGreaterThan(1500);
      expect(most, `seed ${seed}`).toBeLessThan(0.5);
    }
  });

  it('harms nobody', () => {
    const s = chase(3), p = s.players[0]!;
    s.god = false;
    s.zx[0] = p.x + 5; s.zy[0] = p.y;
    for (let n = 0; n < 30; n++) s.step([still]);
    expect(p.hp).toBe(p.stats.maxHp);
  });

  it('loses coins with the hits and the rest with its death, never more than the sack holds', () => {
    const s = chase(4), purse = lootPurse(s.wave);
    hit(s, 0.25);
    expect(dropped(s)).toBeGreaterThan(0);
    hit(s, 0.5);
    expect(dropped(s)).toBeLessThanOrEqual(purse * LOOTER.byHits + 1e-6);
    hit(s, 5);
    expect(dropped(s)).toBeCloseTo(purse);
    const once = chase(4);
    hit(once, 5);
    expect(dropped(once)).toBeCloseTo(purse);
    const many = chase(4);
    for (let n = 0; n < 500 && many.zhp[0]! > 0; n++) hit(many, 0.01);
    expect(dropped(many)).toBeCloseTo(purse);
  });

  it('carries a fifth of what a wave pays, whatever the size of the team, and Greed counts as for every coin', () => {
    for (const w of [3, 10, 25]) expect(lootPurse(w) / (PURSE.base + PURSE.perWave * w + PURSE.square * w * w + waveBonus(w))).toBeCloseTo(LOOTER.purse);
    const earned = (greed: number) => {
      const s = chase(5), p = s.players[0]!, before = p.money;
      p.stats.greed = greed;
      hit(s, 5);
      for (const c of s.coins) { c.x = p.x; c.y = p.y; c.age = 1; }
      for (let n = 0; n < 60; n++) s.step([still]);
      return p.money - before;
    };
    expect(earned(0)).toBeCloseTo(lootPurse(5), 3);
    expect(earned(50)).toBeCloseTo(lootPurse(5) * 1.5, 3);
  });

  it('does not count as an enemy that is left, and no wave waits for it', () => {
    const s = chase(6);
    s.toSpawn = 0;
    expect(s.remaining).toBe(0);
    s.spawnZombie(Z_WALKER, 300, 300, 0);
    expect(s.remaining).toBe(1);
    s.step([still]);
    expect(s.phase).toBe('wave');
    s.hurtZombie(1, 1e9, 1, 0, 0, false, false, 0);
    for (let n = 0; n < 3; n++) s.step([still]);
    expect([s.phase, looters(s)]).toEqual(['cleared', 0]);
    expect(s.events.some((e) => e.t === 'looter' && e.gone)).toBe(true);
  });

  it('is held up by a stun, like everybody else', () => {
    const s = chase(7);
    s.step([still]);
    s.zstun[0] = 1;
    expect(flee(s, 0, 1, 0)).toEqual({ x: 0, y: 0 });
  });

  it('goes on in the same way after saving', () => {
    const s = chase(8);
    for (let n = 0; n < 200; n++) s.step([still]);
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    (copy as unknown as { spawnStep: () => void }).spawnStep = () => {};
    for (let n = 0; n < 200; n++) { s.step([still]); copy.step([still]); }
    expect(copy.zx[0]).toBeCloseTo(s.zx[0]!, 2);
    expect(copy.zy[0]).toBeCloseTo(s.zy[0]!, 2);
    expect(looters(copy)).toBe(1);
  });

  it('is known to every client, however far away, and does not count there either', () => {
    const s = chase(9), events: GameEvent[] = [{ t: 'looter', x: 2300, y: 1500, gone: true }, { t: 'crate', kind: 'weapon', x: 2000, y: 1500, open: false }];
    s.toSpawn = 4;
    s.spawnZombie(Z_WALKER, 2300, 1500, 0);
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set(), area: { l: 0, r: 10, t: 0, b: 10 }, events }));
    expect([d.zn, d.zflags[0]! & 7, d.remaining]).toEqual([1, Z_LOOTER, 5]);
    expect(d.events).toEqual(events);
  });
});
