import { describe, expect, it } from 'vitest';
import { decodeSnapshot, encodeSnapshot, Writer } from '../../src/net/protocol';
import {
  BOSS_EVERY, DEBUT, FURY, GROWTH, LATE, LULL, ZOMBIES, Z_SPITTER, Z_WALKER, COINS, GOAL, TOGETHER, BROOD, Z_BROOD, Z_HATCHLING, Z_DIGGER, bossDamage, bossHealth, bossesOf, coinHeal, coinShare, toughness, latecomerPurse, waveBonus, furyStart, isBossWave, newKind, newcomer, priceScale, spawnWeight, waveCount, waveFury, waveWrath, zombieDamageScale, zombieHpScale,
  RULES, early,
} from '../../src/sim/content';
import { openLab } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK } from '../../src/sim/sim';

/** One walker far from the player, who runs from it for a number of seconds */
function chase(at: number, seconds: number): { gap: number; events: string[]; s: Sim } {
  const s = new Sim(1, 1), p = s.players[0]!;
  s.map.solid.fill(0);
  s.barrels = [];
  s.toSpawn = 0;
  s.internals = { ...s.internals, phaseT: at };
  Object.assign(p, { x: 700, y: 800 });
  s.spawnZombie(Z_WALKER, 300, 800, 0);
  const events: string[] = [];
  for (let t = 0; t < seconds / TICK; t++) {
    s.events = [];
    s.step([{ mx: 1, my: 0, buttons: 0 }]);
    events.push(...s.events.map((e) => e.t));
  }
  return { gap: p.x - s.zx[0]!, events, s };
}

describe('Long waves', () => {
  it('make spitters come closer instead of keeping their distance forever', () => {
    const near = (at: number) => {
      const { s } = chase(at, 0);
      s.god = true;
      s.zhp[0] = 0;
      s.spawnZombie(Z_SPITTER, s.players[0]!.x - 250, 800, 0);
      let least = 1e9;
      for (let t = 0; t < 4 / TICK; t++) { s.step([{ mx: 0, my: 0, buttons: 0 }]); least = Math.min(least, s.players[0]!.x - s.zx[0]!); }
      return least;
    };
    expect(near(0)).toBeGreaterThan(180);
    expect(near(furyStart(1) + FURY.rise)).toBeLessThan(60);
  });

  it('zombies cannot catch a running player at first, but do when the wave takes too long', () => {
    expect(chase(0, 3).gap).toBeGreaterThan(700);
    expect(chase(furyStart(1) + FURY.rise, 3).gap).toBeLessThan(400);
  });

  it('are announced once', () => {
    const { events, s } = chase(furyStart(1) - 1, 3);
    expect(events.filter((t) => t === 'fury')).toHaveLength(1);
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: [{ t: 'fury' }], own: new Set() }).slice());
    expect(snap.events).toEqual([{ t: 'fury' }]);
  });

  it('take longer with a boss, and never come in the lab', () => {
    expect(furyStart(5)).toBeGreaterThan(furyStart(6));
    // Whoever cannot be killed is hurt more and more, but only long after everybody else is done
    const end = furyStart(20) + FURY.rise + FURY.wrath.after * 60;
    expect([waveWrath(20, 0), waveWrath(20, end), waveWrath(20, end + 120)]).toEqual([1, 1, 1 + 2 * FURY.wrath.perMinute]);
    expect([waveFury(1, furyStart(1)), waveFury(1, furyStart(1) + FURY.rise / 2), waveFury(1, 9999)]).toEqual([0, 0.5, 1]);
    const s = new Sim(1, 1);
    openLab(s);
    for (let t = 0; t < (furyStart(1) + 5) / TICK; t++) { s.events = []; s.step([{ mx: 0, my: 0, buttons: 0 }]); expect(s.events.some((e) => e.t === 'fury')).toBe(false); }
  });
});

/** The kinds of a whole wave in the order they appear, boss included */
function appear(w: number, players = 1): { kinds: number[]; s: Sim } {
  const s = new Sim(3, players), kinds: number[] = [];
  s.god = true;
  s.wave = w - 1;
  s.startWave();
  // The loot runner does not belong to the wave
  s.loot = 0;
  for (let t = 0; t < 120 / TICK && s.remaining > s.zn; t++) {
    s.events = [];
    s.step(s.players.map(() => ({ mx: 0, my: 0, buttons: 0 })));
    kinds.push(...s.events.flatMap((e) => (e.t === 'spawn' ? [e.type] : [])));
  }
  return { kinds, s };
}
const debuts = ZOMBIES.flatMap((z, kind) => (z.from > 1 && z.weight > 0 ? [{ kind, from: z.from }] : []));

describe('New kinds', () => {
  it('come one at a time and never together with a boss', () => {
    const waves = debuts.map((d) => d.from);
    expect(new Set(waves).size).toBe(waves.length);
    for (const { kind, from } of debuts) {
      expect(isBossWave(from)).toBe(false);
      expect(newKind(from)).toBe(kind);
    }
    expect(newKind(1)).toBe(Z_WALKER);
  });

  it('are met in a smaller wave, and so is the first boss', () => {
    for (const w of [...debuts.map((d) => d.from), BOSS_EVERY]) {
      expect(waveCount(w, 1), `wave ${w}`).toBeLessThan(waveCount(w + 1, 1));
      // The wave before the first boss is small itself, because it has a new kind
      if (!newKind(w - 1)) expect(waveCount(w, 1), `wave ${w}`).toBeLessThan(waveCount(w - 1, 1));
    }
  });

  it('come in small numbers, spread over the whole wave', () => {
    for (const { kind, from } of debuts) for (const players of [1, 4]) {
      const { kinds } = appear(from, players), total = Math.round(waveCount(from, players) * early(RULES.medium, 'count', from)), at = kinds.flatMap((k, n) => (k === kind ? [n] : []));
      expect(kinds).toHaveLength(total);
      expect(at.length).toBeGreaterThanOrEqual(DEBUT.least);
      expect(at.length).toBeLessThanOrEqual(Math.max(DEBUT.least, Math.ceil(total * DEBUT.share)));
      for (let n = 1; n < at.length; n++) expect(at[n]! - at[n - 1]!).toBeGreaterThan(total / at.length - 2);
      expect(at.at(-1)! - at[0]!).toBeGreaterThan(total * 0.6);
    }
  });

  it('become as common as usual within three waves', () => {
    for (const { kind, from } of debuts) {
      const share = [1, 2, 3].map((n) => spawnWeight(kind, from + n) / ZOMBIES[kind]!.weight);
      [...DEBUT.ramp, 1].forEach((x, n) => expect(share[n]).toBeCloseTo(x));
      expect([spawnWeight(kind, from - 1), spawnWeight(kind, from)]).toEqual([0, 0]);
      expect(newcomer(from + 1, 3, 20)).toBe(0);
    }
  });

  it('a run saved in the middle of a bigger wave goes on with it', () => {
    const { s } = appear(4), old = JSON.parse(JSON.stringify(saveSim(s)));
    Object.assign(old, { spawnTotal: 56, toSpawn: 30 });
    const back = loadSim(old)!, before = back.zn;
    back.god = true;
    for (let t = 0; t < 60 / TICK && back.toSpawn > 0; t++) back.step([{ mx: 0, my: 0, buttons: 0 }]);
    expect([back.wave, back.toSpawn, back.zn]).toEqual([4, 0, before + 30]);
  });

  it('the first bosses have less health', () => {
    const boss = (w: number) => { const { s } = appear(w); const [type] = bossesOf(w); return s.zmax[s.ztype.indexOf(type!)]! / toughness(type!, w) / ZOMBIES[type!]!.hp; };
    expect(boss(5)).toBeCloseTo(DEBUT.boss[0]!);
    expect(boss(10)).toBeCloseTo(DEBUT.boss[1]!);
    expect(bossHealth(50)).toBe(1);
  });
});

describe('Teams', () => {
  it('meet more zombies, but nobody in them earns more than alone', () => {
    for (const w of [1, 8, 20]) for (const players of [2, 3, 4]) {
      expect(waveCount(w, players)).toBeGreaterThan(waveCount(w, players - 1));
      expect(waveCount(w, players) * coinShare(players, w) / waveCount(w, 1) / coinShare(1, w)).toBeCloseTo(1, 1);
    }
  });
});

describe('Money', () => {
  it('pays for a first aid kit and about three things after every wave, but not for everything', () => {
    for (let w = 1; w <= 22; w++) {
      // Nothing saved, a quarter of the coins left lying, no loot runner
      const income = 0.75 * COINS.heal / coinHeal(1, w, 1) + waveBonus(w), can: number[] = [];
      for (let seed = 1; seed <= 60; seed++) {
        const s = new Sim(seed * 7919 + w, 1), p = s.players[0]!;
        s.wave = w; s.endless = true;
        s.openShop();
        let left = income - s.medkitPrice(p), n = 0;
        for (const price of p.offers.filter((o) => o.price).map((o) => o.price).sort((x, y) => x - y)) if ((left -= price) >= 0) n++;
        can.push(n);
      }
      const mean = can.reduce((n, x) => n + x, 0) / can.length;
      expect(mean, `wave ${w}`).toBeGreaterThan(2.2);
      expect(mean, `wave ${w}`).toBeLessThan(4.5);
    }
  });

  it('is not less in a wave that is small because of a new kind', () => {
    for (let w = 2; w <= 9; w++) if (!isBossWave(w)) expect(1 / coinHeal(1, w, 1), `wave ${w}`).toBeGreaterThan(0.9 / coinHeal(1, w - 1, 1) * (isBossWave(w - 1) ? 0 : 1));
  });

  it('for latecomers is most of what a usual run has brought until then', () => {
    expect(latecomerPurse(0)).toBe(0);
    for (const waves of [1, 5, 12]) {
      let earned = 0;
      for (let w = 1; w <= waves; w++) earned += 0.75 * COINS.heal / coinHeal(1, w, 1) + waveBonus(w);
      expect(latecomerPurse(waves) / earned).toBeGreaterThan(0.7);
      expect(latecomerPurse(waves) / earned).toBeLessThan(1);
    }
  });
});

describe('Lifesteal', () => {
  it('gives as much for a zombie of a late wave as for the same one in the first', () => {
    for (const w of [1, 12, 20]) {
      const s = new Sim(3, 1), p = s.players[0]!;
      s.wave = w; p.hp = 10; p.stats.lifesteal = 10;
      s.spawnZombie(Z_WALKER, 100, 100);
      const id = s.zn - 1, hp = s.zhp[id]!;
      s.hurtZombie(id, hp, 0, 0, 0, false, false, 0);
      expect(p.hp - 10, `wave ${w}`).toBeCloseTo(ZOMBIES[Z_WALKER]!.hp / 10, 1);
    }
  });
});

describe('Late waves', () => {
  it('only get steeper after a while', () => {
    for (let w = 1; w <= LATE.from; w++) {
      expect(zombieHpScale(w)).toBeCloseTo(1 + GROWTH.hp * (w - 1));
      expect(zombieDamageScale(w)).toBeCloseTo((1 + GROWTH.damage * (w - 1)) * (w < LULL.from ? 1 : 1 - LULL.damage));
      expect(priceScale(w)).toBeCloseTo(1 + GROWTH.price * (w - 1));
    }
  });

  it('bite a little less until the last levels can be there, and still more with every wave', () => {
    for (let w = 11; w <= LULL.to + 5; w++) expect(zombieDamageScale(w), `wave ${w}`).toBeGreaterThan(zombieDamageScale(w - 1));
    expect(LULL.to).toBe(GOAL);
    // The arena has neither
    expect(zombieDamageScale(LULL.from, true)).toBeCloseTo(1 + GROWTH.duel * (LULL.from - 1));
  });

  it('do not let the income run away from the prices', () => {
    const worth = (w: number) => waveCount(w, 1) * coinShare(1, w) / priceScale(w);
    // Before, a wave paid for ten times as much in the end as the first shop
    for (let w = 10; w <= 30; w++) expect(worth(w) / worth(LATE.from), `wave ${w}`).toBeLessThan(2);
  });
});

describe('the Brood Mother on her own', () => {
  it('and her brood hit harder in their first wave with every further player, other bosses do not', () => {
    const { base, perPlayer } = BROOD.fierce;
    for (const type of [Z_BROOD, Z_HATCHLING]) { expect(bossDamage(10, type)).toBeCloseTo(base); expect(bossDamage(10, type, 3)).toBeCloseTo(base + 2 * perPlayer); }
    expect(bossDamage(35, Z_BROOD, 3)).toBe(1);
    expect(bossDamage(15, Z_DIGGER, 3)).toBe(1);
    expect(bossDamage(10, Z_WALKER, 3)).toBe(1);
  });
  it('at the goal what hatches bites a team less, and nobody else does', () => {
    expect(bossDamage(GOAL, Z_HATCHLING)).toBe(TOGETHER.hatchling[0]);
    for (const n of [2, 3, 4]) {
      expect(bossDamage(GOAL, Z_HATCHLING, n)).toBe(TOGETHER.hatchling[n - 1]);
      expect(bossDamage(GOAL, Z_HATCHLING, n)).toBeLessThan(TOGETHER.hatchling[0]!);
      expect(bossDamage(GOAL, Z_BROOD, n)).toBe(TOGETHER.damage);
    }
  });
});
