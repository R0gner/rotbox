/** The Gravedigger, and wave 20 with all three bosses. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { Bots } from '../../src/sim/bot';
import { DIGS, buried, halt, inArc, stuck, type DiggerDeed } from '../../src/sim/bosses/digger';
import {
  mostBlow,
  BOSS_ENTRY, GOAL, GRAVE, TOGETHER, ZOMBIES, Z_BOSS, Z_BROOD, Z_BRUTE, Z_DIGGER, Z_HATCHLING, Z_WALKER, bossCoins, bossHealth, bossesOf, furyStart, toughness, waveCount, waveSpawnSeconds,
} from '../../src/sim/content';
import { openLab, spawnGroup } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { PLAYER_RADIUS, Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';

const still: PlayerInput = { mx: 0, my: 0, buttons: 0 }, SECOND = Math.round(1 / TICK);

/** Wave 15 without anybody in it yet */
function empty(players = 1, seed = 3): Sim {
  const s = new Sim(seed, players);
  s.map.solid.fill(0);
  s.wave = 14;
  s.startWave();
  Object.assign(s, { barrels: [], arrivals: [], loot: 0, toSpawn: 1, guests: 0, generator: null, spawnStep: () => {} });
  s.internals = { ...s.internals, bossPending: 0 };
  for (const p of s.players) { p.x = p.px = 900 + p.id * 40; p.y = p.py = 800; p.stats.regen = 0; }
  s.events = [];
  return s;
}
function step(s: Sim, ticks = 1, input: () => PlayerInput = () => still): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < ticks; n++) { s.events = []; s.step(s.players.map(input)); all.push(...s.events); }
  return all;
}
const put = (s: Sim, type: number, x: number, y: number): number => { s.spawnZombie(type, x, y, 0); return s.zn - 1; };
const digger = (s: Sim, dx: number): number => put(s, Z_DIGGER, s.players[0]!.x + dx, 800);
const deeds = (all: readonly GameEvent[]): DiggerDeed[] => all.flatMap((e) => (e.t === 'grave' ? [e.what] : []));
/** Runs until this happens and returns the seconds */
function until(s: Sim, what: DiggerDeed, input: () => PlayerInput = () => still, most = 20): number {
  for (let n = 1; n <= most * SECOND; n++) if (deeds(step(s, 1, input)).includes(what)) return n * TICK;
  throw new Error(`${what} never happened`);
}

describe('The Gravedigger', () => {
  it('digs in, follows below the ground, breaks out where it was announced and is stuck', () => {
    const s = empty(), i = digger(s, 350), p = s.players[0]!;
    s.god = true;
    until(s, 'dig');
    until(s, 'crack');
    expect(buried(s, i)).toBe(true);
    expect(Math.hypot(s.zx[i]! - p.x, s.zy[i]! - p.y)).toBeLessThanOrEqual(GRAVE.under.near + 5);
    const at = [s.zx[i], s.zy[i]], wait = until(s, 'up');
    expect(wait).toBeGreaterThanOrEqual(0.8);
    expect([s.zx[i], s.zy[i]]).toEqual(at);
    expect(stuck(s, i)).toBe(true);
    const free = step(s, Math.round((GRAVE.stuck.seconds - 0.1) * SECOND));
    expect(deeds(free)).toEqual([]);
    expect([s.zx[i], s.zy[i]]).toEqual(at);
    step(s, SECOND / 5);
    expect(stuck(s, i)).toBe(false);
  });

  it('cannot be hurt below, neither by shots nor by explosions, and what burned goes out', () => {
    const s = empty(), i = digger(s, 350);
    s.god = true;
    s.zburn[i] = 60; s.zbdps[i] = 0; s.zstun[i] = 0;
    until(s, 'dig');
    until(s, 'rumble');
    expect(s.zburn[i]).toBe(0);
    const hp = s.zhp[i]!;
    s.hurtZombie(i, 100, 1, 0, 0, false, false, 0);
    s.explode(s.zx[i]!, s.zy[i]!, 200, 500, 0, false, 0);
    s.spawnBullet(s.zx[i]! - 30, s.zy[i]!, 0, 900, 0.3, 50, 0, 0, 0, 0, false, false, 0);
    step(s, 5);
    expect(s.zhp[i]).toBe(hp);
    until(s, 'up');
    const out = s.zhp[i]!;
    s.hurtZombie(i, 100, 1, 0, -1, false, false, 0);
    expect(out - s.zhp[i]!).toBeCloseTo(100 * GRAVE.stuck.taken, 1);
  });

  it('stuns and pushes neither free it nor keep it below', () => {
    const s = empty(), i = digger(s, 200);
    s.god = true;
    until(s, 'up');
    halt(s, i);
    expect(stuck(s, i)).toBe(true);
    s.zstun[i] = 1;
    step(s, Math.round(GRAVE.stuck.seconds * SECOND));
    expect(stuck(s, i)).toBe(true);
    step(s, Math.round(1.2 * SECOND));
    expect(stuck(s, i)).toBe(false);
    s.zstate[i] = DIGS.blow;
    halt(s, i);
    expect(s.zstate[i]).toBe(DIGS.walk);
  });

  it('hurts whoever stays in the circle, not whoever walks out of it, and nobody dies of it', () => {
    const stay = empty(), leave = empty();
    for (const s of [stay, leave]) { digger(s, 200); until(s, 'crack'); s.players[0]!.hp = s.players[0]!.stats.maxHp; }
    const full = stay.players[0]!.stats.maxHp;
    until(stay, 'up');
    expect(stay.players[0]!.hp).toBeLessThan(full);
    expect(stay.players[0]!.hp).toBeGreaterThan(full * 0.5);
    until(leave, 'up', () => ({ mx: -1, my: 0, buttons: 0 }));
    expect(leave.players[0]!.hp).toBe(full);
  });

  it('no single blow of a boss and no bite of a hatchling takes more than a share of the full health, however late the wave is', () => {
    for (const type of [Z_BOSS, Z_BROOD, Z_DIGGER, Z_HATCHLING]) {
      const s = empty(), p = s.players[0]!, i = put(s, type, p.x + 90, 800);
      s.wave = 60;
      let worst = 0;
      for (let n = 0; n < 20 * SECOND; n++) {
        p.hp = p.stats.maxHp; p.x = s.zx[i]! - (type === Z_HATCHLING ? 20 : 90); p.y = s.zy[i]!;
        for (let j = 0; j < s.zn; j++) if (s.ztype[j] !== type) s.zhp[j] = 0;
        step(s);
        worst = Math.max(worst, 1 - p.hp / p.stats.maxHp);
      }
      expect(worst, String(type)).toBeCloseTo(mostBlow(type));
    }
  });

  it('is a little quicker below than people walk', () => {
    const s = empty(), i = digger(s, 1200);
    s.god = true;
    until(s, 'dig');
    until(s, 'rumble');
    step(s, SECOND);
    const x = s.zx[i]!, px = s.players[0]!.x;
    step(s, SECOND);
    const mound = Math.abs(s.zx[i]! - x);
    step(s, SECOND, () => ({ mx: -1, my: 0, buttons: 0 }));
    const walked = Math.abs(s.players[0]!.x - px);
    expect(mound / walked).toBeGreaterThan(1);
    expect(mound / walked).toBeLessThan(1.35);
  });

  it('announces the shovel, hits only in its arc, and standing next to it hurts nobody', () => {
    const run = (dodge: boolean) => {
      const s = empty(), p = s.players[0]!, i = digger(s, 90);
      s.zcd[i] = 0; s.znext[i] = 1e9;
      until(s, 'swing');
      if (dodge) { p.x = p.px = s.zx[i]! + 90; expect(inArc(s, i, p.x, p.y, PLAYER_RADIUS)).toBe(false); }
      const wait = until(s, 'blow');
      return { hp: p.hp / p.stats.maxHp, wait };
    };
    const hit = run(false);
    expect(hit.wait).toBeGreaterThanOrEqual(0.6);
    expect(hit.hp).toBeLessThan(1);
    expect(hit.hp).toBeGreaterThan(0.5);
    expect(run(true).hp).toBe(1);
  });

  it('wakes up to five of the dead with every third blow: weaker, worth nothing, and only once', () => {
    const s = empty(), p = s.players[0]!, i = digger(s, 100);
    s.god = true; s.znext[i] = 1e9;
    for (let n = 0; n < 8; n++) s.hurtZombie(put(s, n ? Z_WALKER : Z_BRUTE, 1200, 600 + n * 50), 1e9, 1, 0, -1, false, false, 0);
    step(s);
    expect(s.corpses).toHaveLength(8);
    s.zblows[i] = GRAVE.raise.every - 2;
    until(s, 'blow', () => { p.x = p.px = s.zx[0]! - 90; p.y = p.py = s.zy[0]!; return still; });
    expect(s.zn).toBe(1);
    until(s, 'raise', () => { p.x = p.px = s.zx[0]! - 90; p.y = p.py = s.zy[0]!; return still; });
    expect(s.zn).toBe(1 + GRAVE.raise.most);
    expect(s.corpses).toHaveLength(8 - GRAVE.raise.most);
    s.coins = [];
    for (let n = 1; n < s.zn; n++) {
      expect(s.ztype[n]).toBe(Z_WALKER);
      expect(s.zmax[n]).toBeCloseTo(ZOMBIES[Z_WALKER]!.hp * toughness(Z_WALKER, 15) * GRAVE.raise.health, 1);
      s.hurtZombie(n, 1e9, 1, 0, 0, false, false, 0);
    }
    expect(s.coins).toHaveLength(0);
    expect(s.corpses).toHaveLength(8 - GRAVE.raise.most);
  });

  it('without a Gravedigger nobody remembers the dead', () => {
    const s = empty();
    s.hurtZombie(put(s, Z_WALKER, 1200, 600), 1e9, 1, 0, -1, false, false, 0);
    expect(s.corpses).toHaveLength(0);
  });

  it('comes up somewhere else when there is nobody to be found, and keeps still in a frozen lab', () => {
    const s = empty(), i = digger(s, 300), p = s.players[0]!;
    s.god = true;
    until(s, 'rumble');
    p.vanish = 1e9;
    until(s, 'up', () => still, GRAVE.under.most + 2);
    expect(stuck(s, i)).toBe(true);
    const lab = new Sim(1, 1);
    openLab(lab, 1);
    lab.god = true;
    spawnGroup(lab, 0, Z_DIGGER, 1);
    until(lab, 'rumble');
    lab.lab!.frozen = true;
    step(lab, SECOND);
    lab.lab!.frozen = false;
    until(lab, 'up');
  });

  it('is the same after saving and loading in the middle of it', () => {
    const s = empty();
    digger(s, 400);
    until(s, 'rumble');
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    Object.assign(copy, { spawnStep: () => {} });
    step(s, 6 * SECOND); step(copy, 6 * SECOND);
    expect([copy.zstate[0], copy.zx[0], copy.zhp[0], copy.players[0]!.hp]).toEqual([s.zstate[0], s.zx[0], s.zhp[0], s.players[0]!.hp]);
  });

  it('is sent with what it does and for how long, also from out of sight', () => {
    const s = empty(), i = digger(s, 1000), view = { l: 0, r: 1000, t: 0, b: 1500 };
    for (const [state, rise] of [[DIGS.walk, 0], [DIGS.blow, 0], [DIGS.dig, 0], [DIGS.under, 1e6], [DIGS.crack, 1e6], [DIGS.stuck, 0]] as const) {
      s.zstate[i] = state; s.zrise[i] = rise; s.zt[i] = 0.5;
      s.events = [{ t: 'grave', what: 'crack', x: 1900, y: 800, a: 0 }];
      const snap = decodeSnapshot(encode(s, view));
      expect(snap.digging.get(s.zid[i]!)).toEqual({ state, t: 0.5 });
      expect(snap.zflags[0]! & 32).toBe(0);
      expect(snap.events).toEqual([{ t: 'grave', what: 'crack', x: 1900, y: 800, a: 0 }]);
    }
  });

  it('computer players get out of the circle and hit it while it is stuck', () => {
    let hurt = 0, dealt = 0, open = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = empty(1, seed), bots = new Bots(seed), i = digger(s, 320), p = s.players[0]!;
      p.cpu = 'hard'; p.stats.maxHp = p.hp = 1e5; s.zhp[i] = s.zmax[i] = 1e6;
      for (let n = 0; n < 25 * SECOND; n++) {
        const hp = s.zhp[i]!, weak = stuck(s, i), before = p.hp;
        s.events = [];
        s.step(bots.drive(s, [still]));
        if (deeds(s.events).includes('up')) { open++; if (p.hp < before) hurt++; }
        if (weak) dealt += hp - s.zhp[i]!;
      }
    }
    expect(open).toBeGreaterThan(6);
    expect(hurt / open).toBeLessThan(0.4);
    expect(dealt).toBeGreaterThan(100);
  });
});

function encode(s: Sim, view: { l: number; t: number; r: number; b: number }) {
  return encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: view, bots: new Set(), events: s.events, own: new Set([0]) });
}

describe('All three in the last wave', () => {
  it('come one after the other, each with a present', () => {
    expect(bossesOf(GOAL)).toEqual([Z_BROOD, Z_DIGGER, Z_BOSS]);
    const s = new Sim(4, 1), came = new Map<number, number>();
    s.wave = GOAL - 1; s.startWave();
    s.toSpawn = 0; s.god = true; s.loot = 0; s.arrivals = [];
    expect(s.remaining).toBe(3);
    for (let n = 0; n < 40 * SECOND; n++) { step(s); for (let i = 0; i < s.zn; i++) if (!came.has(s.ztype[i]!)) came.set(s.ztype[i]!, n * TICK); }
    const at = bossesOf(GOAL).map((b) => came.get(b)!);
    expect(at[1]! - at[0]!).toBeCloseTo(BOSS_ENTRY.next, 0);
    expect(at[2]! - at[1]!).toBeCloseTo(BOSS_ENTRY.next, 0);
  });

  it('have the health and the coins they should have together, with fewer of the others and more time', () => {
    const all = (w: number) => bossesOf(w).reduce((n, b) => n + ZOMBIES[b]!.hp * toughness(b, w) * bossHealth(w), 0);
    expect(all(GOAL) / all(15)).toBeCloseTo(TOGETHER.health);
    expect(bossCoins(GOAL) * 3).toBeCloseTo(TOGETHER.coins);
    expect([5, 10, 15, 25].map(bossCoins)).toEqual([1, 1, 1, 1]);
    expect(waveCount(GOAL, 1) / waveCount(GOAL + 1, 1)).toBeLessThan(0.62);
    expect(furyStart(GOAL) - waveSpawnSeconds(GOAL)).toBeGreaterThan(furyStart(15) - waveSpawnSeconds(15) + 25);
  });
});
