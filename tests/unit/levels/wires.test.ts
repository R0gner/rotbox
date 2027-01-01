/** The mono-wires: what a funnel is, and what their levels do */
import { describe, expect, it } from 'vitest';
import { BURN, WEAPONS, weaponOf, type WeaponId } from '../../../src/sim/content';
import { KITS } from '../../../src/sim/kits';
import { BACK, BEAM, BOOM, HANDS, LEGS, LINE, LONG, MONO, RIDE, TIES, TWIN, reachOf } from '../../../src/sim/levels/wires';
import { loadSim, saveSim } from '../../../src/sim/save';
import { SOURCE, from } from '../../../src/sim/tally';
import { Sim } from '../../../src/sim/sim';
import { COLS, TILE } from '../../../src/sim/map';
import { checkLevels } from './check';
import { FIRE, scene, type Scene } from './scene';

checkLevels('wires');

const WIRES = ['monowire', 'twinwire', 'longwire'] as const satisfies WeaponId[];
const burning = (s: Scene, id: number): number => { for (let i = 0; i < s.sim.zn; i++) if (s.sim.zid[i] === id) return s.sim.zburn[i]!; return 0; };
const heat = (s: Scene, id: number): number => { for (let i = 0; i < s.sim.zn; i++) if (s.sim.zid[i] === id) return s.sim.zbdps[i]!; return 0; };
const index = (s: Scene, id: number): number => { for (let i = 0; i < s.sim.zn; i++) if (s.sim.zid[i] === id) return i; return -1; };
/** One between x = 950 and 1000, right in front of the player */
const wall = (sim: Sim): void => { for (const row of [12, 13, 14, 15]) sim.map.solid[row * COLS + 950 / TILE] = 1; };
/** Until the next strike, and that one's first step */
const crack = (s: Scene, times = 1): void => { for (let n = 0; n < times; n++) { s.run(1, FIRE); if (n < times - 1) while (s.p.weaponCd[0] > 0) s.run(1); } };
const ready = (s: Scene): void => { while (s.p.weaponCd[0] > 0) s.run(1); };
const at = (s: Scene, a: number, d: number, hp?: number) => s.dummy(s.p.x + Math.cos(a) * d, s.p.y + Math.sin(a) * d, hp);

describe('the funnel of a wire', () => {
  for (const id of WIRES) {
    it(`${id}: everybody in it is hit in the same step, however many they are`, () => {
      const s = scene('survivor', { weapon: [id, 1] }), { range, arc } = WEAPONS[id] as { range: number; arc: number };
      const inside = Array.from({ length: 60 }, (_, n) => at(s, ((n % 6) / 5 - 0.5) * arc * 0.9, 40 + (Math.floor(n / 6) / 9) * (range - 40)));
      const outside = [at(s, arc / 2 + 0.5, range * 0.7), at(s, -arc / 2 - 0.5, range * 0.7), at(s, Math.PI, 60), at(s, 0, range + 60)];
      crack(s);
      for (const z of inside) { expect(s.hp(z)).toBeLessThan(1e6); expect(burning(s, z)).toBeGreaterThan(BURN[id]!.seconds - 0.1); }
      for (const z of outside) { expect(s.hp(z)).toBe(1e6); expect(burning(s, z)).toBe(0); }
    });

    it(`${id}: trucks and walls keep it off`, () => {
      const s = scene('survivor', { weapon: [id, 1] }), { map } = s.sim, d = WEAPONS[id].range;
      const free = at(s, 0, 30), behind = at(s, 0, d);
      wall(s.sim);
      expect(map.lineOfSight(s.p.x, s.p.y, s.p.x + d, s.p.y)).toBe(false);
      crack(s);
      expect(s.hp(free)).toBeLessThan(1e6);
      expect(s.hp(behind)).toBe(1e6);
      expect(burning(s, behind)).toBe(0);
    });

    it(`${id}: reaches further with every level, and a kit can stretch it`, () => {
      const s = scene('survivor', { weapon: [id, 1] }), reach = [1, 2, 3, 4].map((tier) => reachOf(s.p, weaponOf({ id, tier })));
      expect(reach).toEqual(reach.toSorted((a, b) => a - b));
      expect(new Set(reach).size).toBe(4);
      const kits = KITS as Record<string, { stretch?: () => number }>, before = kits.survivor, far = at(s, 0, reach[0]! * 1.15);
      crack(s);
      expect(s.hp(far)).toBe(1e6);
      kits.survivor = { ...before, stretch: () => 1.25 };
      try { ready(s); crack(s); } finally { if (before) kits.survivor = before; else delete kits.survivor; }
      expect(s.hp(far)).toBeLessThan(1e6);
    });
  }

  it('a fifth of its damage is the hit, the rest burns', () => {
    for (const id of WIRES) {
      const { damage } = WEAPONS[id], { seconds, dps } = BURN[id]!;
      expect(damage / (damage + seconds * dps), id).toBeGreaterThan(0.08);
      expect(damage / (damage + seconds * dps), id).toBeLessThan(0.25);
    }
  });

  it('needs no reloading, and counts as melee: bonus for that makes the hit and the fire stronger', () => {
    const plain = scene('survivor', { weapon: ['monowire', 1] }), strong = scene('survivor', { weapon: ['monowire', 1] });
    strong.p.stats.melee += 50;
    const lost = [plain, strong].map((s) => { const z = at(s, 0, 80); crack(s); const hit = 1e6 - s.hp(z); s.run(60); return [hit, 1e6 - s.hp(z) - hit]; });
    expect(lost[1]![0]!).toBeGreaterThan(lost[0]![0]! * 1.2);
    expect(lost[1]![1]!).toBeGreaterThan(lost[0]![1]! * 1.2);
  });
});

describe('there and back', () => {
  /** What every step takes from it, without the burning */
  const hits = (s: Scene, z: number, steps: number): number[] => Array.from({ length: steps }, () => { const i = index(s, z); s.sim.zburn[i] = 0; const had = s.hp(z); s.run(1); return had - s.hp(z); });

  for (const id of WIRES) it(`${id}: hits twice, with half of the damage each, and the second time when it turns`, () => {
    const s = scene('survivor', { weapon: [id, 1] }), z = at(s, 0, 60), { damage, sweep } = WEAPONS[id];
    crack(s);
    expect(1e6 - s.hp(z)).toBeCloseTo(damage / 2, 3);
    const after = hits(s, z, 24), when = after.flatMap((d, n) => (d > 0 ? [n + 1] : []));
    expect(when).toHaveLength(1);
    expect(Math.abs(when[0]! - sweep * 60)).toBeLessThanOrEqual(1.5);
    expect(after[when[0]! - 1]).toBeCloseTo(damage / 2, 3);
    // One strike, however often it hits
    expect(s.events.filter((e) => e.t === 'swing')).toHaveLength(1);
    expect(from(s.p.round, SOURCE[id]).uses).toBe(1);
  });

  it('whoever strikes faster has a faster wire', () => {
    const turn = (speed: number): number => { const s = scene('survivor', { weapon: ['monowire', 1] }), z = at(s, 0, 60); s.p.stats.attackSpeed = speed; crack(s); return hits(s, z, 20).findIndex((d) => d > 0); };
    expect(turn(100)).toBeLessThan(turn(0));
  });

  it('what makes the first hit harder does so with the second one as well', () => {
    const s = scene('ninja', { weapon: ['monowire', 1] }), z = at(s, 0, 60);
    s.p.stats.ambush = 100; s.p.ambush = 0.05;
    crack(s);
    const first = 1e6 - s.hp(z);
    expect(Math.max(...hits(s, z, 12))).toBeCloseTo(first, 3);
    expect(first).toBeGreaterThan(WEAPONS.monowire.damage * 0.9);
  });

  it('does not hit again once its owner is down or has something else in the hand', () => {
    for (const end of [(s: Scene) => { s.p.alive = false; }, (s: Scene) => { s.p.active = 1; }]) {
      const s = scene('survivor', { weapon: ['monowire', 1] }), z = at(s, 0, 60);
      crack(s); end(s);
      expect(hits(s, z, 15).every((d) => d === 0)).toBe(true);
    }
  });

  it('on the other pages the second hit shows as well, and hurts nobody there', () => {
    const s = scene('survivor', { weapon: ['monowire', 1] }), z = at(s, 0, 60);
    crack(s); s.run(12);
    const back = s.forms(BACK)[0]!, before = s.hp(z);
    s.sim.replica = true; s.sim.events.length = 0;
    s.sim.replayEvent(back);
    expect(s.sim.events.filter((e) => e.t === 'hit')).toHaveLength(1);
    expect(s.hp(z)).toBe(before);
  });

  it('a game that is saved in the middle of a strike goes on with the second hit', () => {
    const s = scene('survivor', { weapon: ['monowire', 1] });
    at(s, 0, 60);
    crack(s); s.run(2);
    expect(s.sim.due).toHaveLength(1);
    const again = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!;
    expect(again.due).toEqual(s.sim.due);
  });
});

describe('Mono-Wire', () => {
  it('II: the tip burns hotter than the rest', () => {
    const s = scene('survivor', { weapon: ['monowire', 2] }), near = at(s, 0.2, 50), far = at(s, -0.1, 150);
    crack(s);
    expect(heat(s, far)).toBeGreaterThan(heat(s, near) * 1.4);
  });

  it('II B: the line lights whoever steps onto it, for a second', () => {
    const s = scene('survivor', { weapon: ['monowire', 2 | 8] }), r = reachOf(s.p, weaponOf(s.p.weapons[0])) * LINE.at;
    crack(s);
    expect(s.forms(MONO.line)).toHaveLength(1);
    // Beside the funnel of the strike itself
    const late = at(s, 0.7, r), beside = at(s, 0.7, r - 60);
    s.run(12);
    expect(burning(s, late)).toBeGreaterThan(0);
    expect(burning(s, beside)).toBe(0);
    s.run(70);
    const after = at(s, -0.7, r);
    s.run(20);
    expect(burning(s, after)).toBe(0);
  });

  it('III: every third strike hits everybody around, there and back', () => {
    const s = scene('survivor', { weapon: ['monowire', 3] }), around = [0, 1.2, 2.4, Math.PI, -2.4, -1.2].map((a) => at(s, a, 90));
    const struck = (): number[] => around.map((z) => 1e6 - s.hp(z));
    for (let n = 1; n < RIDE.every; n++) { ready(s); crack(s); s.run(12); expect(s.events.filter((e) => e.t === 'swing').at(-1)).not.toHaveProperty('mode'); }
    expect(struck().filter(Boolean)).toHaveLength(1);
    ready(s); s.events.length = 0; crack(s);
    expect(struck().every(Boolean)).toBe(true);
    expect(s.events.filter((e) => e.t === 'hit' && e.dmg > 0 && !e.flame)).toHaveLength(6);
    s.run(12);
    expect(s.forms(BACK).at(-1)).toMatchObject({ n: 4 });
  });

  it('III B: legs are tied for a moment, and then free for a while', () => {
    const s = scene('survivor', { weapon: ['monowire', 3 | 16] }), z = at(s, 0, 60);
    s.sim.zstun[index(s, z)] = 0;
    crack(s);
    expect(s.forms(MONO.tied)).toHaveLength(1);
    expect(s.sim.zstun[index(s, z)]!).toBeGreaterThan(LEGS.held * 0.8);
    ready(s); crack(s);
    expect(s.forms(MONO.tied)).toHaveLength(1);
  });

  it('IV: whoever burns already burns out at once, and the next strike lights them again', () => {
    const s = scene('survivor', { weapon: ['monowire', 4] }), z = at(s, 0, 60);
    crack(s);
    expect(burning(s, z)).toBeGreaterThan(0);
    ready(s); crack(s);
    expect(s.forms(MONO.burnout)).toHaveLength(1);
    expect(burning(s, z)).toBe(0);
    // Not even the way back lights them
    const before = s.hp(z);
    s.run(12);
    expect(s.hp(z)).toBeLessThan(before);
    expect(burning(s, z)).toBe(0);
    expect(s.forms(MONO.burnout)).toHaveLength(1);
    ready(s); crack(s);
    expect(burning(s, z)).toBeGreaterThan(0);
  });
});

describe('Twin Mono-Wire', () => {
  it('III: whoever comes too close catches fire, also from behind, but only while it is in the hand', () => {
    const s = scene('survivor', { weapon: ['twinwire', 3] }), behind = at(s, Math.PI, HANDS.r - 10), far = at(s, Math.PI, HANDS.r + 40);
    s.run(20);
    expect(burning(s, behind)).toBeGreaterThan(0);
    expect(burning(s, far)).toBe(0);
    s.p.active = 1;
    s.sim.zburn[index(s, behind)] = 0;
    s.run(20);
    expect(burning(s, behind)).toBe(0);
  });

  it('IV: when one of those tied together dies, all others are hurt', () => {
    const s = scene('survivor', { weapon: ['twinwire', 4] }), all = [-0.5, 0, 0.5].map((a) => at(s, a, 90));
    for (let n = 0; n < TIES.every; n++) { ready(s); crack(s); }
    expect(s.forms(TWIN.tie)).toHaveLength(2);
    const before = all.slice(1).map((z) => s.hp(z));
    s.sim.hurtZombie(index(s, all[0]!), 1e9, 0, 0, s.p.id, false, false, 0);
    expect(s.hp(all[0]!)).toBeLessThanOrEqual(0);
    all.slice(1).forEach((z, n) => expect(s.hp(z)).toBeLessThan(before[n]! - 20));
    expect(s.sim.events.filter((e) => e.t === 'form' && e.kind === TWIN.snap)).toHaveLength(2);
  });
});

describe('Heavy Mono-Wire', () => {
  it('II: the bang at its end stuns, also beside the wire', () => {
    const s = scene('survivor', { weapon: ['longwire', 2] }), reach = reachOf(s.p, weaponOf(s.p.weapons[0])), z = s.dummy(s.p.x + reach + 20, s.p.y + BOOM.r * 0.6);
    s.sim.zstun[index(s, z)] = 0;
    crack(s);
    expect(s.forms(LONG.boom)).toHaveLength(1);
    expect(s.hp(z)).toBeLessThan(1e6);
    expect(s.sim.zstun[index(s, z)]!).toBeGreaterThan(0);
  });

  it('III: whoever burns to death leaves a fire', () => {
    const s = scene('survivor', { weapon: ['longwire', 3] });
    at(s, 0, 200, 90);
    crack(s);
    for (let n = 0; n < 200 && !s.forms(LONG.fire).length; n++) s.run(1);
    expect(s.forms(LONG.fire)).toHaveLength(1);
    expect(s.sim.zones).toHaveLength(1);
  });

  it('IV: every fourth strike stays and turns with its owner', () => {
    const s = scene('survivor', { weapon: ['longwire', 4] });
    for (let n = 0; n < BEAM.every; n++) { ready(s); crack(s); }
    const above = at(s, -Math.PI / 2, 200);
    for (let n = 0; n < 50; n++) s.sim.step([{ mx: 0, my: 0, ax: 0, ay: -1, buttons: 0 }]);
    expect(s.hp(above)).toBeLessThan(1e6);
  });
});

it('in the arena a wire hits and burns whoever stands in the funnel, and nobody behind a wall', () => {
  for (const id of WIRES) for (const hidden of [false, true]) {
    const sim = new Sim(5, 2, { characters: ['survivor', 'tank'], mode: 'arena' }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]];
    sim.startWave();
    sim.map.solid.fill(0);
    sim.barrels = [];
    sim.countdown = 0;
    p.x = p.px = 900; o.x = o.px = 900 + WEAPONS[id].range + 5; p.y = p.py = o.y = o.py = 700;
    p.weapons[0] = { id, tier: 1 };
    p.active = 0;
    o.invuln = o.stats.dodge = o.stats.armor = o.stats.regen = 0;
    if (hidden) wall(sim);
    const { hp } = o;
    sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }, { mx: 0, my: 0, buttons: 0 }]);
    expect([o.burn > 0, o.hp < hp], `${id} ${hidden}`).toEqual([!hidden, !hidden]);
  }
});
