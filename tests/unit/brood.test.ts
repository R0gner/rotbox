/** Several bosses, and the Brood Mother: which one comes when, her distance, the eggs, the young and the scream. */
import { describe, expect, it } from 'vitest';
import { NetGame } from '../../src/net/client';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { AutoAim } from '../../src/sim/autoaim';
import { Bots } from '../../src/sim/bot';
import { ripeness } from '../../src/sim/bosses/brood';
import {
  BROOD, ENEMIES, GOAL, RISEN, SUPPLY, WAVE, WEAPONS, ZOMBIES, Z_BOSS, Z_BROOD, Z_BRUTE, Z_DIGGER, Z_EGG, Z_HATCHLING, Z_LOOTER, Z_WALKER, bossesOf, firstWave, isBoss, isBossWave, isCommon, isLoose,
  levelPower, toughness, usualLoot, zombieHpScale,
} from '../../src/sim/content';
import { openLab, spawnGroup } from '../../src/sim/lab';
import { hurl } from '../../src/sim/levels/toolbox';
import { WORLD_H, WORLD_W } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { standing } from '../../src/sim/crates';
import { stepSupply } from '../../src/sim/supply';
import { PLAYER_RADIUS, Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';

const still: PlayerInput = { mx: 0, my: 0, buttons: 0 }, SECOND = Math.round(1 / TICK);

/** Wave 10 without anybody in it yet. walls: with everything that usually stands around */
function empty(players = 1, seed = 3, walls = false): Sim {
  const s = new Sim(seed, players);
  if (!walls) s.map.solid.fill(0);
  s.wave = 9;
  s.startWave();
  Object.assign(s, { barrels: [], arrivals: [], loot: 0, toSpawn: 1, guests: 0, spawnStep: () => {} });
  s.internals = { ...s.internals, bossPending: 0 };
  for (const p of s.players) { p.x = p.px = 600 + p.id * 40; p.y = p.py = 800; p.stats.regen = 0; }
  s.events = [];
  return s;
}
function step(s: Sim, ticks = 1, input: () => PlayerInput = () => still): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < ticks; n++) { s.events = []; s.step(s.players.map(input)); all.push(...s.events); }
  return all;
}
const of = (s: Sim, type: number): number[] => Array.from({ length: s.zn }, (_, i) => i).filter((i) => s.ztype[i] === type && s.zhp[i]! > 0);
const put = (s: Sim, type: number, x: number, y: number): number => { s.spawnZombie(type, x, y, 0); return s.zn - 1; };
const deeds = (events: readonly GameEvent[]) => events.flatMap((e) => (e.t === 'brood' ? [e.what] : []));

describe('Bosses', () => {
  it('come every five waves, each in its own, and take turns after the goal', () => {
    for (let w = 0; w <= 60; w++) expect(bossesOf(w).length > 0, `wave ${w}`).toBe(w > 0 && isBossWave(w));
    expect([5, 10].map((w) => bossesOf(w))).toEqual([[Z_BOSS], [Z_BROOD]]);
    const later = [1, 2, 3, 4, 5, 6].map((n) => bossesOf(GOAL + n * 5)[0]!);
    expect(new Set(later).size).toBe(ENEMIES.filter((_, i) => isBoss(i)).length);
    later.forEach((b, n) => { if (n) expect(b).not.toBe(later[n - 1]); });
    expect([firstWave(Z_BOSS), firstWave(Z_BROOD), firstWave(Z_EGG), firstWave(Z_HATCHLING), firstWave(Z_BRUTE)]).toEqual([5, 10, 10, 10, 9]);
  });

  it('are announced by their kind, come into the wave and leave a present and their coins', () => {
    for (const [wave, type] of [[5, Z_BOSS], [10, Z_BROOD]] as const) {
      const s = new Sim(4, 1);
      s.wave = wave - 1; s.events = [];
      s.startWave();
      expect(s.events.find((e) => e.t === 'wave')).toEqual({ t: 'wave', n: wave, bosses: [type] });
      s.toSpawn = 0; s.god = true; s.loot = 0;
      expect(s.remaining).toBe(1);
      step(s, 5 * SECOND);
      expect(of(s, type)).toHaveLength(1);
      s.events = []; s.coins = [];
      s.hurtZombie(of(s, type)[0]!, 1e9, 1, 0, 0, false, false, 0);
      expect(s.trophies).toHaveLength(1);
      expect(s.coins).toHaveLength(15);
    }
    expect(ZOMBIES[Z_BROOD]!.coins).toBe(ZOMBIES[Z_BOSS]!.coins);
    expect(usualLoot(10, 1)).toBeGreaterThan(0);
  });

  it('lose a share of their health to a supply drop, whichever they are', () => {
    for (const type of [Z_BOSS, Z_BROOD]) {
      const s = empty(), i = put(s, type, 1200, 700), hp = (s.zhp[i] = s.zmax[i] = 1e4);
      s.drop = { x: 1200, y: 700, t: TICK / 2 };
      stepSupply(s);
      expect(s.zhp[i], ENEMIES[type]).toBeCloseTo(hp * (1 - SUPPLY.boss), 0);
    }
  });

  it('an invited one is The Box, next to whoever comes anyway', () => {
    const s = new Sim(4, 1);
    s.wave = 9; s.events = []; s.players[0]!.fresh = { invite: 1 }; s.players[0]!.items = { invite: 1 };
    s.startWave();
    const e = s.events.find((x) => x.t === 'wave');
    expect(e).toMatchObject({ bosses: [Z_BROOD, ...Array<number>(s.guests).fill(Z_BOSS)] });
  });

  it('are neither thrown nor common, and everything that dies can be raised', () => {
    expect(ENEMIES.map((_, i) => i).filter(isCommon)).toEqual([0, 1, 2, 3, 4]);
    expect(ENEMIES.map((_, i) => i).filter((i) => !isLoose(i))).toEqual([Z_BOSS, Z_LOOTER, Z_BROOD, Z_EGG, Z_DIGGER]);
    expect(RISEN).toHaveLength(ZOMBIES.length);
    const s = empty();
    for (const type of [Z_BROOD, Z_EGG]) expect(hurl(s, put(s, type, 1500, 800), 100, 0, 0.5, 0, 1)).toBe(false);
  });

  it('have more health with more players', () => {
    const [one, three] = [1, 3].map((n) => { const s = empty(n); return s.zmax[put(s, Z_BROOD, 1500, 800)]!; });
    expect(three! / one!).toBeCloseTo(1 + 2 * WAVE.bossPerPlayer);
  });

  it('become tougher like The Box, what hatches like every other zombie', () => {
    const grown = (type: number) => toughness(type, 25) / toughness(type, 10);
    expect(grown(Z_BROOD)).toBe(grown(Z_BOSS));
    for (const type of [Z_EGG, Z_HATCHLING]) expect(grown(type)).toBe(grown(Z_WALKER));
  });
});

describe('The Brood Mother', () => {
  it('keeps her distance, comes closer when she is furious, and is never pushed into a corner', () => {
    const s = empty();
    s.god = true;
    const id = put(s, Z_BROOD, 1000, 800), p = s.players[0]!;
    step(s, 30 * SECOND);
    const away = Math.hypot(s.zx[id]! - p.x, s.zy[id]! - p.y);
    expect(away).toBeGreaterThan(BROOD.near - 60);
    expect(away).toBeLessThan(BROOD.far + 60);
    s.internals = { ...s.internals, phaseT: 1e4 };
    step(s, 20 * SECOND);
    expect(Math.hypot(s.zx[id]! - p.x, s.zy[id]! - p.y)).toBeLessThan(BROOD.near * 0.5);

    for (let seed = 1; seed <= 12; seed++) {
      const c = empty(1, seed, true), q = c.players[0]!;
      c.god = true;
      c.map.collide(seed % 2 ? 300 : WORLD_W - 300, seed % 3 ? 300 : WORLD_H - 300, 46);
      const b = put(c, Z_BROOD, c.map.ox, c.map.oy);
      // Somebody follows her all the time
      for (let n = 0; n < 40; n++) {
        q.x = c.zx[b]! + (c.zx[b]! < WORLD_W / 2 ? 200 : -200); q.y = c.zy[b]!;
        step(c, SECOND / 2);
        expect(Math.min(c.zx[b]!, WORLD_W - c.zx[b]!, c.zy[b]!, WORLD_H - c.zy[b]!), `seed ${seed}`).toBeGreaterThan(110);
      }
    }
  });

  it('lays eggs in the open, spread out, not on top of anybody, and never too many', () => {
    for (const players of [1, 3]) {
      const s = empty(players, 7, true), most = BROOD.most + BROOD.mostPerPlayer * (players - 1);
      s.god = true;
      put(s, Z_BROOD, 1200, 800);
      for (let t = 0; t < 40; t++) {
        const before = new Set(of(s, Z_EGG).map((i) => s.zid[i]!)), all = step(s, SECOND / 2);
        expect(deeds(all).filter((d) => d === 'lay').length).toBeLessThanOrEqual(BROOD.clutch + BROOD.clutchPerPlayer * (players - 1));
        const eggs = of(s, Z_EGG);
        expect(eggs.length).toBeLessThanOrEqual(most);
        for (const i of eggs) {
          expect(s.map.isSolid(s.zx[i]!, s.zy[i]!)).toBe(false);
          if (!before.has(s.zid[i]!)) expect(Math.min(...s.players.map((p) => Math.hypot(p.x - s.zx[i]!, p.y - s.zy[i]!)))).toBeGreaterThan(BROOD.egg.away - 5);
          for (const j of eggs) if (i !== j) expect(Math.hypot(s.zx[i]! - s.zx[j]!, s.zy[i]! - s.zy[j]!)).toBeGreaterThan(BROOD.egg.apart - 5);
        }
      }
    }
  });

  it('lays none on what stands on the field', () => {
    const s = empty(1, 5, true), things: { x: number; y: number }[] = [];
    // Everything but a few places is taken
    for (let x = 100; x < WORLD_W; x += 100) for (let y = 100; y < WORLD_H; y += 100) if ((x / 100 + y / 100) % 9) things.push({ x, y });
    s.crates = things.map((at) => ({ ...at, hp: 50, kind: 'weapon' }));
    s.generator = { x: 900, y: 900, state: 'idle', t: 0, by: -1, face: 0, cd: 0 };
    s.drop = { x: 1000, y: 500, t: 99 };
    put(s, Z_BROOD, 1000, 800);
    let laid = 0;
    for (let n = 0; n < 30 * SECOND; n++) for (const e of step(s)) {
      if (e.t !== 'brood' || e.what !== 'lay') continue;
      laid++;
      expect(ripeness(s, s.zn - 1)).toBe(0);
      for (const o of standing(s)) expect(Math.hypot(o.x - e.x, o.y - e.y)).toBeGreaterThanOrEqual(60);
    }
    expect(laid).toBeGreaterThan(3);
  });

  it('an egg ripens and hatches in time, and what comes out is worth nothing', () => {
    const s = empty();
    put(s, Z_EGG, 1500, 800);
    step(s, Math.round(BROOD.egg.seconds * SECOND * 0.5));
    expect(ripeness(s, 0)).toBeCloseTo(0.5, 1);
    expect(s.zx[0]).toBe(1500);
    expect(deeds(step(s, Math.round(BROOD.egg.seconds * SECOND * 0.5) + 2))).toEqual(['hatch']);
    expect(of(s, Z_EGG)).toHaveLength(0);
    expect(of(s, Z_HATCHLING)).toHaveLength(BROOD.egg.brood);
    while (s.zn) { s.hurtZombie(0, 1e9, 1, 0, 0, false, false, 0); step(s); }
    expect(s.coins).toHaveLength(0);
  });

  it('an egg is crushed by whoever walks over it, and shot with a few hits of a usual weapon', () => {
    const s = empty(), p = s.players[0]!, kills = p.kills;
    put(s, Z_EGG, p.x + ZOMBIES[Z_EGG]!.radius + PLAYER_RADIUS - 2, p.y);
    expect(step(s).filter((e) => e.t === 'kill')).toMatchObject([{ type: Z_EGG }]);
    expect([s.zn, s.coins.length, p.kills]).toEqual([0, 0, kills]);
    // Whoever is down does not crush anything
    const t = empty(2), q = t.players[0]!;
    q.alive = false;
    put(t, Z_EGG, q.x, q.y + 30);
    t.players[1]!.x = 1500;
    step(t);
    expect(of(t, Z_EGG)).toHaveLength(1);
    // By wave 10 a weapon has two or three levels, and a damage item or two
    const egg = ZOMBIES[Z_EGG]!.hp * zombieHpScale(10);
    for (const id of ['smg', 'rifle', 'bat', 'machete'] as const) {
      const hits = egg / (WEAPONS[id].damage * levelPower(id, 3) * 1.3);
      expect(hits, id).toBeLessThan(id === 'smg' ? 9 : 5);
    }
  });

  it('takes her eggs with her, unless there is another one', () => {
    const s = empty();
    s.god = true;
    const first = put(s, Z_BROOD, 1500, 800);
    put(s, Z_BROOD, 1700, 400);
    put(s, Z_EGG, 1200, 300); put(s, Z_EGG, 1200, 1200);
    s.hurtZombie(first, 1e9, 1, 0, 0, false, false, 0);
    expect(of(s, Z_EGG)).toHaveLength(2);
    s.hurtZombie(of(s, Z_BROOD)[0]!, 1e9, 1, 0, 0, false, false, 0);
    expect(of(s, Z_EGG)).toHaveLength(0);
  });

  it('screams at whoever comes close: announced, not deadly, with a rest after it, and it can be avoided', () => {
    const near = (away: boolean) => {
      const s = empty(), p = s.players[0]!, b = put(s, Z_BROOD, p.x + 100, p.y), all: { e: GameEvent; at: number }[] = [];
      s.zcd[b] = 0; s.znext[b] = 1e9;
      for (let n = 0; n < 3 * SECOND; n++) for (const e of step(s, 1, () => (away && s.zstate[b] ? { mx: -1, my: 0, buttons: 0 } : still))) all.push({ e, at: n * TICK });
      return { s, p, all, when: (what: string) => all.filter(({ e }) => e.t === 'brood' && e.what === what).map((x) => x.at) };
    };
    const hit = near(false);
    expect(hit.when('breath')).toHaveLength(1);
    expect(hit.when('scream')).toHaveLength(1);
    expect(hit.when('scream')[0]! - hit.when('breath')[0]!).toBeGreaterThan(0.6);
    expect(hit.p.x).toBeLessThan(600 - 70);
    expect(hit.p.hp).toBeGreaterThan(hit.p.stats.maxHp * 0.5);
    expect(near(true).p.hp).toBe(hit.p.stats.maxHp);
  });

  it('stands still while she is stunned, and frozen eggs wait', () => {
    const s = empty(), b = put(s, Z_BROOD, 700, 800), e = put(s, Z_EGG, 1500, 800);
    s.zstun[b] = s.zstun[e] = 1.5;
    expect(deeds(step(s, SECOND))).toEqual([]);
    expect([s.zx[b], ripeness(s, e)]).toEqual([700, 0]);
  });

  it('can be brought into the lab, where eggs hatch as well', () => {
    const s = new Sim(1, 1);
    openLab(s, 1);
    s.god = true;
    spawnGroup(s, 0, Z_BROOD, 1);
    expect(deeds(step(s, 12 * SECOND))).toEqual(expect.arrayContaining(['lay', 'hatch']));
  });

  it('is the same after saving and loading, and old saves with a boss still work', () => {
    const s = empty(), b = put(s, Z_BROOD, 1200, 800);
    step(s, 5 * SECOND);
    expect(of(s, Z_EGG).length).toBeGreaterThan(0);
    const saved = JSON.parse(JSON.stringify(saveSim(s))) as Record<string, unknown>, copy = loadSim(saved)!;
    Object.assign(copy, { spawnStep: () => {} });
    expect(copy.znext[b]).toBe(s.znext[b]);
    step(s, 6 * SECOND); step(copy, 6 * SECOND);
    expect([copy.zn, [...copy.zx.subarray(0, copy.zn)]]).toEqual([s.zn, [...s.zx.subarray(0, s.zn)]]);
    for (const [old, now] of [[true, 1], [false, 0]] as const) expect(loadSim({ ...saved, bossPending: old })!.internals.bossPending).toBe(now);
  });
});

describe('Online and helpers', () => {
  it('sends every kind, how ripe an egg is, and both also from out of sight', () => {
    const s = empty(), kinds = ENEMIES.map((_, i) => i);
    for (const type of kinds) put(s, type, 700 + type * 60, 800);
    const far = [put(s, Z_BROOD, 2000, 200), put(s, Z_EGG, 2200, 300), put(s, Z_WALKER, 2200, 400)];
    s.zrot[far[1]!] = 3;
    s.zhp[far[0]!]! *= 0.25;
    s.events = [{ t: 'brood', what: 'hatch', x: 2200, y: 300 }, { t: 'wave', n: 20, bosses: [Z_BOSS, Z_BROOD] }];
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 1500, t: 0, b: 1500 }, bots: new Set(), events: s.events, own: new Set([0]) }));
    expect([...d.zkind]).toEqual([...kinds, Z_BROOD, Z_EGG]);
    expect(d.zrot[kinds.length + 1]).toBeCloseTo(3, 1);
    expect(d.boss.get(s.zid[far[0]!]!)).toBeCloseTo(0.25);
    expect(d.events).toEqual([{ t: 'brood', what: 'hatch', x: 2200, y: 300 }, { t: 'wave', n: 20, bosses: [Z_BOSS, Z_BROOD] }]);
    expect(NetGame).toBeDefined();
  });

  it('the help for aiming takes an egg only when nobody else is there', () => {
    const face = (walker: boolean) => {
      const s = empty(), p = s.players[0]!, aim = new AutoAim();
      put(s, Z_EGG, p.x, p.y + 200);
      if (walker) put(s, Z_WALKER, p.x, p.y - 300);
      let out = still;
      for (let n = 0; n < 60; n++) { out = aim.apply(s, 0, still, false); p.face = Math.atan2(out.ay ?? 0, out.ax ?? 1); }
      return Math.sign(out.ay ?? 0);
    };
    expect([face(false), face(true)]).toEqual([1, -1]);
  });

  it('computer players take care of eggs and get out of the way of a scream', () => {
    let hatched = 0, laid = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const s = empty(1, seed, true), bots = new Bots(seed);
      s.players[0]!.cpu = 'hard'; s.god = true;
      const b = put(s, Z_BROOD, 1300, 800);
      s.zhp[b] = s.zmax[b] = 1e9;
      for (let n = 0; n < 40 * SECOND; n++) { s.events = []; s.step(bots.drive(s, [still])); const d = deeds(s.events); laid += d.filter((x) => x === 'lay').length; hatched += d.filter((x) => x === 'hatch').length; }
    }
    expect(laid).toBeGreaterThan(50);
    // Nobody gets to all of them in time, but to one of every clutch
    expect((laid - hatched) / (laid / BROOD.clutch)).toBeGreaterThan(1);
  });
});
