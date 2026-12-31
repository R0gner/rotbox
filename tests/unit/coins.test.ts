/** Coins: what they heal and whom, what is left of them at the end of a wave, and that clients only watch. */
import { describe, expect, it } from 'vitest';
import { COINS, coinHeal, zombieDamageScale, type CharacterId } from '../../src/sim/content';
import { divide, onTheWay, stepCoins } from '../../src/sim/coins';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type GameEvent } from '../../src/sim/sim';

const still = { mx: 0, my: 0, buttons: 0 };
/** A wave in which nobody comes, everybody hurt, and nobody close to anybody */
function calm(characters: CharacterId[] = ['survivor'], wave = 3) {
  const s = new Sim(1, characters.length, { characters });
  s.wave = wave; s.arrivals = []; s.loot = 0; s.barrels = []; s.toSpawn = 1; s.zn = 0;
  s.internals = { ...s.internals, bossPending: 0 };
  (s as unknown as { spawnStep: () => void }).spawnStep = () => {};
  s.players.forEach((p, i) => { s.map.collide(500 + i * 600, 700, 14); p.x = s.map.ox; p.y = s.map.oy; p.hp = p.stats.maxHp * 0.3; p.stats.regen = p.stats.greed = 0; });
  s.events = [];
  return s;
}
const put = (s: Sim, value: number, x: number, y: number, id = s.coins.length + 1) => s.coins.push({ id, x, y, px: x, py: y, vx: 0, vy: 0, value, age: 1, pull: false });
const share = (s: Sim, i = 0) => s.players[i]!.hp / s.players[i]!.stats.maxHp;
const far = (s: Sim, n: number) => { for (let i = 0; i < n; i++) put(s, 1 + i, 2300, 200 + i * 40); };
function step(s: Sim, ticks: number): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) { s.step(s.players.map(() => still)); all.push(...s.events); s.events = []; }
  return all;
}
/** The last zombie is gone */
const finish = (s: Sim) => { s.toSpawn = 0; return step(s, 1); };

describe('Coins heal', () => {
  it('whoever picks them up while the wave is on, the money counts for everybody', () => {
    const s = calm(['survivor', 'tank']), [p, q] = s.players as [Sim['players'][0], Sim['players'][0]], money = [p.money, q.money];
    put(s, 4, p.x + 30, p.y);
    const events = step(s, 30);
    expect(share(s)).toBeCloseTo(0.3 + coinHeal(4, 3, 2), 5);
    expect(share(s, 1)).toBeCloseTo(0.3, 5);
    expect([p.money - money[0]!, q.money - money[1]!]).toEqual([4, 4]);
    expect(events.filter((e) => e.t === 'gathered')).toEqual([{ t: 'gathered', player: 0, hp: expect.closeTo(p.stats.maxHp * coinHeal(4, 3, 2), 5) }]);
    expect(p.round.gathered).toBeCloseTo(p.stats.maxHp * coinHeal(4, 3, 2), 5);
    expect(q.round.gathered).toBe(0);
  });

  it('nobody beyond full health, and then nothing is said about it', () => {
    const s = calm(), p = s.players[0]!;
    p.hp = p.stats.maxHp - 0.01;
    put(s, 50, p.x + 30, p.y);
    step(s, 30);
    expect(p.hp).toBe(p.stats.maxHp);
    put(s, 50, p.x + 30, p.y);
    expect(step(s, 30).some((e) => e.t === 'gathered')).toBe(false);
  });

  it('the same share for the big and the small', () => {
    const [tank, ninja] = (['tank', 'ninja'] as const).map((c) => { const s = calm([c]); put(s, 5, s.players[0]!.x + 30, s.players[0]!.y); step(s, 30); return share(s); });
    expect(tank).toBeCloseTo(ninja!, 5);
  });

  it('early and late, alone and together: everything a wave drops gives back about the same', () => {
    for (const wave of [2, 3, 8, 14, 25, 33]) for (const players of [1, 2, 4]) {
      let all = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const s = new Sim(seed, players);
        s.wave = wave - 1; s.startWave(); s.god = true; s.loot = 0;
        // Nobody picks anything up, whatever comes is gone at once
        for (const p of s.players) p.stats.pickup = -100;
        for (let t = 0; t < 60 * 240 && s.phase === 'wave'; t++) {
          s.coins = s.coins.filter((c) => { all += coinHeal(c.value, wave, players) / players / 6; return false; });
          for (let i = 0; i < s.zn; i++) s.hurtZombie(i, 1e9, 1, 0, 0, false, false, 0);
          s.step(s.players.map(() => still));
        }
      }
      expect(all, `wave ${wave}, ${players} players`).toBeGreaterThan(COINS.heal * 0.85);
      expect(all, `wave ${wave}, ${players} players`).toBeLessThan(COINS.heal * 1.15);
    }
  });
});

describe('On its way to somebody', () => {
  /** How far a coin is from somebody who runs away or towards it, step by step until it is there. speed: units a second */
  function way(age: number, speed: number, set: (s: Sim) => void = () => {}): number[] {
    const s = calm(), p = s.players[0]!, all: number[] = [];
    p.x = p.px = 900; p.py = p.y;
    put(s, 1, p.x - 70, p.y);
    Object.assign(s.coins[0]!, { age, pull: true });
    set(s);
    for (let n = 0; n < 200 && s.coins.length; n++) {
      p.px = p.x; p.x += speed * TICK;
      stepCoins(s);
      const c = s.coins[0];
      if (c) all.push(Math.hypot(p.x - c.x, p.y - c.y));
    }
    expect(s.coins, `age ${age}, speed ${speed}`).toEqual([]);
    return all;
  }

  it('comes closer with every step and never flies past, however old it is and however quick they are', () => {
    // Somebody who only walks, a quick one, and in a dash
    for (const age of [1, 10, 60, 300]) for (const speed of [0, 150, 300, 900, -150, -300, -900]) {
      const d = way(age, speed);
      for (let n = 1; n < d.length; n++) expect(d[n]!, `age ${age}, speed ${speed}, step ${n}`).toBeLessThan(d[n - 1]!);
      expect(d.length * TICK, `age ${age}, speed ${speed}`).toBeLessThan(0.4);
    }
  });

  it('old and new ones fly alike, slowly enough to be seen', () => {
    expect(way(300, 0)).toEqual(way(1, 0));
    expect(way(300, 0).length * TICK).toBeGreaterThan(0.07);
  });

  it('on the page of a guest and out of an old save as well', () => {
    for (const age of [1, 60]) {
      const guest = way(age, 300, (s) => { s.replica = true; });
      for (let n = 1; n < guest.length; n++) expect(guest[n]!).toBeLessThan(guest[n - 1]!);
      // It was saved while it flew past
      const old = way(age, 0, (s) => { Object.assign(s.coins[0]!, { pull: true, vx: -5780, vy: 0 }); });
      for (let n = 1; n < old.length; n++) expect(old[n]!).toBeLessThan(old[n - 1]!);
    }
  });
});

describe('The end of a wave', () => {
  it('whatever comes by itself comes straight, from the other end of the map in time for the shop', () => {
    for (const age of [1, 60]) {
      const s = calm(), p = s.players[0]!;
      far(s, 6);
      for (const c of s.coins) c.age = age;
      finish(s);
      const away = () => new Map(s.coins.filter((c) => c.out === undefined).map((c) => [c.id, Math.hypot(p.x - c.x, p.y - c.y)]));
      let before = away(), n = 0;
      for (; before.size && n < 200; n++) {
        step(s, 1);
        const now = away();
        for (const [id, d] of now) expect(d).toBeLessThan(before.get(id)!);
        before = now;
      }
      expect(n * TICK).toBeLessThan(1.5);
    }
  });

  it('half of the value comes, half is gone, and nobody is healed by it', () => {
    const s = calm(), p = s.players[0]!, money = p.money;
    far(s, 9);
    expect(finish(s)).toContainEqual({ t: 'cleared', n: 3, lost: 22.5 });
    expect(s.coins.filter((c) => c.out !== undefined).length).toBe(5);
    expect(onTheWay(s)).toBeCloseTo(22.5, 5);
    const hp = p.hp, events = step(s, 100);
    expect(s.coins).toEqual([]);
    expect(p.money - money).toBeCloseTo(22.5, 5);
    expect(p.hp).toBe(hp);
    expect(events.filter((e) => e.t === 'coin').length).toBe(4);
  });

  it('a single coin comes with half its value, none is no matter', () => {
    for (const id of [1, 2]) {
      const s = calm();
      put(s, 6, 2300, 300, id);
      expect(divide(s)).toBe(3);
      expect(s.coins).toMatchObject([{ value: 3, pull: true }]);
    }
    expect(divide(calm())).toBe(0);
  });

  it('what is already flying to somebody is not touched', () => {
    const s = calm();
    put(s, 6, 2300, 300);
    s.coins[0]!.pull = true;
    expect([divide(s), onTheWay(s)]).toEqual([0, 6]);
  });

  it('what is on its way when the shop opens is paid, what went out is not', () => {
    const s = calm(), p = s.players[0]!, money = p.money;
    far(s, 4);
    divide(s);
    s.openShop();
    const coins = p.last.coins || p.round.coins;
    expect(s.coins).toEqual([]);
    expect(p.money - money).toBeGreaterThanOrEqual(5);
    expect(coins).toBeGreaterThanOrEqual(5);
  });

  it('survives being saved in the middle', () => {
    const s = calm();
    far(s, 6);
    finish(s);
    step(s, 5);
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))));
    expect(copy!.coins).toEqual(s.coins);
    step(s, 60); step(copy!, 60);
    expect(copy!.players[0]!.money).toBe(s.players[0]!.money);
  });
});

describe('The arena', () => {
  it('has no coins on the ground, and does not get harder with the waves', () => {
    expect([zombieDamageScale(1, true), zombieDamageScale(1)]).toEqual([1, 1]);
    expect(zombieDamageScale(9, true)).toBeCloseTo(1.08);
    expect(zombieDamageScale(9)).toBeGreaterThan(1.2);
  });
});

describe('Online', () => {
  it('everybody hears who was healed and what was lost', () => {
    const events: GameEvent[] = [{ t: 'gathered', player: 0, hp: 2.5 }, { t: 'cleared', n: 7, lost: 12.5 }];
    const info = { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set<number>(), own: new Set<number>(), area: { l: 0, r: 9999, t: 0, b: 9999 }, events };
    expect(decodeSnapshot(encodeSnapshot(new Writer(), calm(), info).slice()).events).toEqual(events);
  });

  it('a client moves the coins, but neither pays nor heals', () => {
    const s = calm(), p = s.players[0]!, before = [p.money, p.hp];
    s.replica = true;
    put(s, 9, p.x + 30, p.y);
    far(s, 4);
    for (let i = 0; i < 30; i++) s.stepReplica(new Set([0]));
    expect(s.events.filter((e) => e.t === 'coin').length).toBe(1);
    expect(s.events.some((e) => e.t === 'gathered')).toBe(false);
    s.phase = 'cleared';
    for (let i = 0; i < 100; i++) s.stepReplica(new Set([0]));
    expect(s.coins).toEqual([]);
    expect([p.money, p.hp]).toEqual(before);
  });
});
