/** Several bosses, and the Brood Mother: which one comes when, her distance, the eggs, the young and the scream. */
import { describe, expect, it } from 'vitest';
import { NetGame } from '../../src/net/client';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { AutoAim } from '../../src/sim/autoaim';
import { Bots } from '../../src/sim/bot';
import { cracks, ripeness } from '../../src/sim/bosses/brood';
import {
  BROOD, CHARACTERS, ENEMIES, GOAL, RISEN, SUPPLY, WAVE, ZOMBIES, Z_BOSS, Z_BROOD, Z_BRUTE, Z_DIGGER, Z_EGG, Z_HATCHLING, Z_LOOTER, Z_WALKER, bossesOf, firstWave, isBoss, isBossWave, isCommon, isLoose,
  toughness, usualLoot, type CharacterId,
} from '../../src/sim/content';
import { openLab, spawnGroup } from '../../src/sim/lab';
import { hurl } from '../../src/sim/levels/toolbox';
import { WORLD_H, WORLD_W } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { standing } from '../../src/sim/crates';
import { stepSupply } from '../../src/sim/supply';
import { Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';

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

  it('lays a fixed number of eggs at the beginning, one after the other, in the open and spread out, and none after that', () => {
    for (const players of [1, 2, 4]) {
      const s = empty(players, 7, true), all = BROOD.eggs + BROOD.eggsPerPlayer * (players - 1), at: number[] = [];
      s.god = true;
      const mother = s.zid[put(s, Z_BROOD, 1200, 800)]!;
      s.zhp[0] = s.zmax[0] = 1e6;
      for (let n = 0; n < 12 * SECOND; n++) for (const e of step(s)) {
        if (e.t !== 'brood' || e.what !== 'lay') continue;
        at.push(n * TICK);
        const i = of(s, Z_EGG).at(-1)!;
        expect(s.map.isSolid(e.x, e.y)).toBe(false);
        expect(Math.min(...s.players.map((p) => Math.hypot(p.x - e.x, p.y - e.y)))).toBeGreaterThan(BROOD.egg.away - 5);
        for (const j of of(s, Z_EGG)) if (i !== j) expect(Math.hypot(e.x - s.zx[j]!, e.y - s.zy[j]!)).toBeGreaterThan(BROOD.egg.apart - 5);
      }
      expect(at).toHaveLength(all);
      expect(at.at(-1)).toBeLessThan(10.5);
      expect(new Set(at).size).toBe(all);
      expect(of(s, Z_EGG)).toHaveLength(all);
      // Destroyed is destroyed: she does not make up for it, and neither do the others
      for (const n of [all - 2, 0]) {
        while (of(s, Z_EGG).length > n) s.hurtZombie(of(s, Z_EGG)[0]!, 1e9, 1, 0, 0, false, false, 0);
        expect(deeds(step(s, 20 * SECOND))).not.toContain('lay');
        expect(of(s, Z_EGG)).toHaveLength(n);
      }
      expect([...s.zid.subarray(0, s.zn)]).toContain(mother);
    }
  });

  it('brings the eggs of somebody who joins later along', () => {
    const s = empty(2);
    s.god = true;
    s.players[1]!.gone = true;
    put(s, Z_BROOD, 1200, 800);
    step(s, 12 * SECOND);
    expect(of(s, Z_EGG)).toHaveLength(BROOD.eggs);
    s.players[1]!.gone = false;
    step(s, 12 * SECOND);
    expect(of(s, Z_EGG)).toHaveLength(BROOD.eggs + BROOD.eggsPerPlayer);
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

  it('an egg ripens, sends out a brood, stays and begins again, and what comes out is worth nothing', () => {
    const s = empty(), { seconds, brood } = BROOD.egg, half = Math.round(seconds * SECOND * 0.5);
    put(s, Z_EGG, 1500, 800);
    for (let n = 1; n <= 3; n++) {
      expect(deeds(step(s, half))).toEqual([]);
      expect(ripeness(s, 0)).toBeCloseTo(0.5, 1);
      expect(deeds(step(s, half + 1))).toEqual(['hatch']);
      expect(ripeness(s, 0)).toBeLessThan(0.05);
      expect([of(s, Z_EGG).length, s.zx[0]]).toEqual([1, 1500]);
      expect(of(s, Z_HATCHLING)).toHaveLength(brood);
      for (const i of of(s, Z_HATCHLING)) s.hurtZombie(i, 1e9, 1, 0, 0, false, false, 0);
      step(s);
    }
    s.hurtZombie(0, 1e9, 1, 0, 0, false, false, 0);
    expect(deeds(step(s, 2 * SECOND))).toEqual([]);
    expect([s.zn, s.coins.length]).toEqual([0, 0]);
  });

  it('never floods the field, alone and with four, in the first of her waves and late: with enough hatchlings alive the eggs wait', () => {
    for (const players of [1, 4]) for (const wave of [10, GOAL]) {
      const s = empty(players, 7), most = BROOD.young + BROOD.youngPerPlayer * (players - 1);
      s.wave = wave; s.god = true;
      const b = put(s, Z_BROOD, 1200, 800);
      s.zhp[b] = s.zmax[b] = 1e9;
      let peak = 0;
      for (let n = 0; n < 60; n++) { step(s, SECOND); peak = Math.max(peak, of(s, Z_HATCHLING).length); }
      expect(peak).toBeLessThanOrEqual(most);
      expect(peak).toBeGreaterThan(most - BROOD.egg.brood);
      // And they go on as soon as there is room again
      for (const i of of(s, Z_HATCHLING)) s.hurtZombie(i, 1e9, 1, 0, 0, false, false, 0);
      expect(deeds(step(s, Math.round((BROOD.egg.seconds + 1) * SECOND)))).toContain('hatch');
    }
  });

  it('nothing happens to an egg that somebody walks over', () => {
    const s = empty(), p = s.players[0]!;
    put(s, Z_EGG, p.x, p.y);
    const hp = s.zhp[0]!;
    expect(step(s, SECOND).filter((e) => e.t === 'kill' || e.t === 'hurt')).toEqual([]);
    expect([s.zn, s.zhp[0], p.hp]).toEqual([1, hp, p.stats.maxHp]);
  });

  it('an egg takes the same share of her health in every wave, however many players there are', () => {
    for (const wave of [10, GOAL, 35]) for (const players of [1, 3]) {
      const s = empty(players);
      s.wave = wave; s.god = true;
      const b = put(s, Z_BROOD, 1200, 800);
      step(s, 4 * SECOND);
      const alone = s.zmax[b]! / (1 + WAVE.bossPerPlayer * (players - 1)), egg = of(s, Z_EGG)[0]!;
      expect(s.zmax[egg]! / alone, `wave ${wave}`).toBeCloseTo(BROOD.egg.health);
      expect(s.zhp[egg]).toBe(s.zmax[egg]);
    }
  });

  it('shows how broken it is in three steps, and gives neither coins nor kills', () => {
    const s = empty(), p = s.players[0]!, kills = p.kills, seen: number[] = [];
    put(s, Z_EGG, 1500, 800);
    s.zhp[0] = s.zmax[0] = 100;
    const all: GameEvent[] = [];
    for (let n = 0; n < 10; n++) { s.events = []; s.hurtZombie(0, 10, 1, 0, 0, false, false, 0); all.push(...s.events); seen.push(cracks(s.zhp[0]! / 100)); }
    expect(seen).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 3]);
    expect(deeds(all)).toEqual(['crack', 'crack', 'crack']);
    expect(all.filter((e) => e.t === 'hit').every((e) => e.t === 'hit' && e.shell)).toBe(true);
    expect(all.filter((e) => e.t === 'kill')).toMatchObject([{ type: Z_EGG }]);
    expect([s.coins.length, p.kills]).toEqual([0, kills]);
  });

  it('every character can destroy an egg with what they start with', () => {
    for (const id of Object.keys(CHARACTERS) as CharacterId[]) {
      const s = new Sim(3, 1, { characters: [id] }), bots = new Bots(3), p = s.players[0]!;
      s.map.solid.fill(0);
      Object.assign(s, { barrels: [], arrivals: [], loot: 0, toSpawn: 1, spawnStep: () => {} });
      p.cpu = 'normal'; p.x = p.px = 900; p.y = p.py = 800;
      put(s, Z_EGG, 1200, 800);
      for (let n = 0; n < 40 * SECOND && of(s, Z_EGG).length; n++) { s.events = []; s.step(bots.drive(s, [still])); s.god = true; }
      expect(of(s, Z_EGG), id).toHaveLength(0);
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
    expect(of(s, Z_EGG).length).toBeLessThan(BROOD.eggs);
    const saved = JSON.parse(JSON.stringify(saveSim(s))) as Record<string, unknown>, copy = loadSim(saved)!;
    Object.assign(copy, { spawnStep: () => {} });
    expect([copy.znext[b], copy.zblows[b]]).toEqual([s.znext[b], s.zblows[b]]);
    step(s, 6 * SECOND); step(copy, 6 * SECOND);
    expect([copy.zn, [...copy.zx.subarray(0, copy.zn)]]).toEqual([s.zn, [...s.zx.subarray(0, s.zn)]]);
    for (const [old, now] of [[true, 1], [false, 0]] as const) expect(loadSim({ ...saved, bossPending: old })!.internals.bossPending).toBe(now);
  });
});

describe('Online and helpers', () => {
  it('sends every kind, how ripe and how broken an egg is, and both also from out of sight', () => {
    const s = empty(), kinds = ENEMIES.map((_, i) => i);
    for (const type of kinds) put(s, type, 700 + type * 60, 800);
    const far = [put(s, Z_BROOD, 2000, 200), put(s, Z_EGG, 2200, 300), put(s, Z_WALKER, 2200, 400)];
    s.zrot[far[1]!] = 3;
    s.zhp[far[0]!]! *= 0.25;
    s.zhp[far[1]!]! *= 0.4;
    s.events = [{ t: 'brood', what: 'hatch', x: 2200, y: 300 }, { t: 'brood', what: 'crack', x: 2200, y: 300 }, { t: 'wave', n: 20, bosses: [Z_BOSS, Z_BROOD] }];
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 1500, t: 0, b: 1500 }, bots: new Set(), events: s.events, own: new Set([0]) }));
    expect([...d.zkind]).toEqual([...kinds, Z_BROOD, Z_EGG]);
    expect(d.zrot[kinds.length + 1]).toBeCloseTo(3, 1);
    expect(d.boss.get(s.zid[far[0]!]!)).toBeCloseTo(0.25);
    expect(d.boss.get(s.zid[far[1]!]!)).toBeCloseTo(0.4);
    expect(d.events).toEqual([{ t: 'brood', what: 'hatch', x: 2200, y: 300 }, { t: 'brood', what: 'crack', x: 2200, y: 300 }, { t: 'wave', n: 20, bosses: [Z_BOSS, Z_BROOD] }]);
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

  it('computer players destroy eggs while their mother has more left than all of them, and go straight to her after that', () => {
    const play = (mother: number) => {
      let laid = 0, destroyed = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const s = empty(1, seed, true), bots = new Bots(seed);
        s.players[0]!.cpu = 'hard'; s.god = true;
        // About what somebody has in this wave
        s.players[0]!.weapons = [{ id: 'rifle', tier: 4 }, { id: 'smg', tier: 4 }];
        const b = put(s, Z_BROOD, 1300, 800);
        s.zhp[b] = mother;
        for (let n = 0; n < 45 * SECOND; n++) {
          s.events = []; s.step(bots.drive(s, [still]));
          // She does not get any weaker here
          if (s.ztype[b] === Z_BROOD) s.zhp[b] = mother;
          for (const e of s.events) { if (e.t === 'brood' && e.what === 'lay') laid++; if (e.t === 'kill' && e.type === Z_EGG) destroyed++; }
        }
      }
      return [laid, destroyed] as const;
    };
    const [laid, destroyed] = play(1e9);
    expect(laid).toBe(4 * BROOD.eggs);
    expect(destroyed).toBeGreaterThan(laid * 0.5);
    expect(play(200)[1]).toBeLessThan(destroyed / 2);
  });
});
