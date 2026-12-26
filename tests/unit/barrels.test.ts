/** Barrels that freeze or send lightning instead of exploding. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { BARREL_KINDS, barrelCount, type BarrelKind } from '../../src/sim/barrels';
import { BARRELS, DUEL, ICE, VOLT, Z_BOSS, Z_WALKER } from '../../src/sim/content';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type GameEvent } from '../../src/sim/sim';

const ticks = (seconds: number) => Math.round(seconds / TICK);
/** One player in an empty wave, a barrel far away and zombies at these distances to the right of it */
function field(kind: BarrelKind, at: readonly number[] = [], type = Z_WALKER) {
  const s = new Sim(3, 1);
  s.map.solid.fill(0);
  s.arrivals = []; s.loot = 0; s.toSpawn = 0;
  (s as unknown as { spawnStep: () => void }).spawnStep = () => {};
  const p = s.players[0]!;
  p.x = p.px = 300; p.y = p.py = 300;
  s.barrels = [{ x: 1200, y: 800, hp: 12, kind }];
  for (const d of at) s.spawnZombie(type, 1200 + d, 800, 0);
  for (let i = 0; i < s.zn; i++) s.zhp[i] = s.zmax[i] = 1e5;
  s.toSpawn = 1;
  const run = (n: number) => { for (let k = 0; k < n; k++) s.step([]); };
  const blow = () => { s.barrels[0]!.hp = 0; s.events = []; run(8); };
  return { s, p, run, blow };
}

describe('Barrels', () => {
  it('are as many as before, and about half of them are special', () => {
    const count: Record<BarrelKind, number> = { fire: 0, ice: 0, volt: 0 };
    for (let seed = 1; seed <= 150; seed++) {
      const s = new Sim(seed, 1);
      expect(s.barrels).toHaveLength(4);
      for (const b of s.barrels) count[b.kind!]++;
    }
    expect([1, 3, 12, 30].map(barrelCount)).toEqual([4, 5, 8, 8]);
    for (const kind of ['ice', 'volt'] as const) expect(count[kind] / 600).toBeCloseTo(BARRELS[kind], 1);
  });

  it('are all red in the arena', () => {
    const s = new Sim(4, 2, { mode: 'arena', rounds: 3 });
    expect(new Set(s.barrels.map((b) => b.kind ?? 'fire')).size).toBeLessThanOrEqual(1);
    expect(s.barrels.every((b) => (b.kind ?? 'fire') === 'fire')).toBe(true);
  });

  it('ice: everybody around cannot move for a moment and is slow afterwards, nobody is hurt', () => {
    const { s, run, blow } = field('ice', [60, ICE.radius + 60]);
    blow();
    expect(s.barrels).toHaveLength(0);
    expect([s.zhp[0], s.zhp[1]]).toEqual([1e5, 1e5]);
    const x = s.zx[0]!, far = s.zx[1]!;
    run(ticks(ICE.seconds * 0.7));
    expect(Math.abs(s.zx[0]! - x)).toBeLessThan(1);
    expect(Math.abs(s.zx[1]! - far)).toBeGreaterThan(30);
    run(ticks(ICE.seconds * 0.4));
    expect(s.zstun[0]).toBeLessThanOrEqual(0);
    expect(s.zchill[0]).toBeGreaterThan(0);
    run(ticks(ICE.after + 0.2));
    expect(s.zchill[0]).toBe(0);
  });

  it('ice: the Box shakes it off sooner', () => {
    const { s, blow } = field('ice', [90], Z_BOSS);
    blow();
    expect(s.zstun[0]).toBeGreaterThan(0);
    expect(s.zstun[0]).toBeLessThan(ICE.seconds * 0.35);
  });

  it('ice: players who are too close stand still as well, no longer than any stun', () => {
    const { s, p, blow, run } = field('ice');
    p.x = p.px = 1200; p.y = p.py = 880;
    blow();
    expect(p.hp).toBe(p.stats.maxHp);
    expect(p.stun).toBeGreaterThan(0);
    const { x } = p, go = [{ mx: 1, my: 0, buttons: 0 }];
    for (let k = 0; k < 10; k++) s.step(go);
    expect(p.x).toBe(x);
    run(ticks(DUEL.stunMost));
    for (let k = 0; k < 10; k++) s.step(go);
    expect(p.x).toBeGreaterThan(x + 10);
  });

  it('electric: jumps from one to the next, further than it reaches itself, and loses strength', () => {
    const { s, blow } = field('volt', [120, 260, 400, 540, 900]);
    blow();
    const lost = [0, 1, 2, 3, 4].map((i) => 1e5 - s.zhp[i]!);
    expect(lost[0]).toBeGreaterThan(VOLT.damage * 0.9);
    for (const i of [1, 2, 3]) { expect(lost[i]).toBeGreaterThan(0); expect(lost[i]).toBeLessThan(lost[i - 1]!); }
    expect(lost[4]).toBe(0);
    expect(s.events.filter((e) => e.t === 'bolt')).toHaveLength(4);
  });

  it('electric: hits a limited number, and players who stand in its way', () => {
    const { s, p, blow } = field('volt', Array.from({ length: 20 }, (_, i) => 60 + i * 30));
    blow();
    expect([...s.zhp.subarray(0, 20)].filter((hp) => hp < 1e5)).toHaveLength(VOLT.most);
    expect(p.hp).toBe(p.stats.maxHp);
    const near = field('volt');
    near.p.x = near.p.px = 1100; near.p.y = near.p.py = 800;
    near.blow();
    expect(near.p.hp).toBeLessThan(near.p.stats.maxHp);
  });

  it('kills with it count for whoever shot the barrel', () => {
    const { s, p, blow } = field('volt', [60]);
    s.zhp[0] = 1;
    s.barrels[0]!.by = 0;
    blow();
    expect(p.last.by.barrel?.kills ?? p.round.by.barrel?.kills).toBe(1);
  });

  it('are the same after saving, and those of older saves are red', () => {
    const { s } = field('ice');
    s.barrels.push({ x: 500, y: 900, hp: 12, kind: 'volt' });
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    expect(loadSim(data)!.barrels.map((b) => b.kind)).toEqual(['ice', 'volt']);
    for (const b of data.barrels) delete b.kind;
    delete data.loot;
    const old = loadSim(data)!;
    expect(old.barrels.map((b) => b.kind)).toEqual([undefined, undefined]);
    expect(old.loot).toBe(0);
    data.barrels[0].kind = 'jam';
    expect(loadSim(data)).toBeNull();
  });

  it('travel to clients with their kind, and so does what they do', () => {
    const { s } = field('fire'), area = { l: -9e3, r: 9e3, t: -9e3, b: 9e3 };
    s.barrels = BARREL_KINDS.map((kind, n) => ({ x: 400 + n * 100, y: 500, hp: 12, kind }));
    const events: GameEvent[] = [{ t: 'barrel', kind: 'volt', x: 500, y: 600, r: VOLT.range }];
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set(), area, events }));
    expect(d.barrels.map((b) => b.kind)).toEqual([...BARREL_KINDS]);
    expect(d.events).toEqual(events);
  });
});
