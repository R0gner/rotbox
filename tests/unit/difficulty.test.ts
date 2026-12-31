/** Easy, medium and hard: what each of them changes, and that a run keeps the one it began with. The numbers are RULES. */
import { describe, expect, it } from 'vitest';
import { readSettings } from '../../src/net/protocol';
import { enrage } from '../../src/sim/bosses/brood';
import { divide } from '../../src/sim/coins';
import {
  COINS, DIFFICULTIES, GRAVE, PLAIN, RULES, TRICKS, Z_BOSS, Z_BROOD, Z_DIGGER, Z_WALKER, coinShare, early, elitesOf, waveCount, zombieDamageScale, type Difficulty,
} from '../../src/sim/content';
import { openLab } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';

const still: PlayerInput = { mx: 0, my: 0, buttons: 0 };

/** This wave, with nobody in it yet and nobody to come */
function empty(difficulty: Difficulty, wave = 1, seed = 3): Sim {
  const s = new Sim(seed, 1, { difficulty });
  s.map.solid.fill(0);
  s.wave = wave - 1;
  s.startWave();
  Object.assign(s, { barrels: [], arrivals: [], loot: 0, toSpawn: 1, guests: 0, generator: null, spawnStep: () => {} });
  s.internals = { ...s.internals, bossPending: 0 };
  for (const p of s.players) { p.x = p.px = 900; p.y = p.py = 800; p.stats.regen = 0; }
  s.events = [];
  return s;
}
function play(s: Sim, seconds: number, input = still): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < seconds / TICK; n++) { s.events = []; s.step([input]); all.push(...s.events); }
  return all;
}

describe('Difficulty', () => {
  it('without a choice a run is medium', () => {
    expect(new Sim(1, 1).difficulty).toBe('medium');
    expect(readSettings({}).difficulty).toBe('medium');
    for (const wrong of ['toString', 'HARD', 3, null]) expect(readSettings({ difficulty: wrong }).difficulty).toBe('medium');
    for (const d of DIFFICULTIES) expect(readSettings({ difficulty: d }).difficulty).toBe(d);
  });

  it('medium only differs at the beginning, less with every wave', () => {
    for (const what of ['count', 'pace', 'damage'] as const) {
      const at = Array.from({ length: 12 }, (_, n) => early(RULES.medium, what, n + 1)), { until } = RULES.medium.early;
      expect(at[0]).toBeCloseTo(RULES.medium.early[what]);
      for (let n = 1; n < until; n++) expect(at[n]!).toBeLessThan(at[n - 1]!);
      expect(at.slice(until - 1).every((x) => x === 1)).toBe(true);
    }
    expect({ ...RULES.medium, early: PLAIN.early }).toEqual(PLAIN);
  });

  it('decides how many come', () => {
    for (const wave of [1, 4, 12]) {
      const [easy, medium, hard] = DIFFICULTIES.map((d) => empty(d, wave).spawnTotal) as [number, number, number];
      expect(easy).toBeLessThan(medium);
      expect(medium).toBeLessThan(hard);
      expect(medium).toBe(Math.round(waveCount(wave, 1) * early(RULES.medium, 'count', wave)));
    }
  });

  it('decides what a zombie endures and how hard it bites', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => {
      const s = empty(d, 12), p = s.players[0]!, hp = p.hp;
      // Not an elite one
      s.rng.next = () => 0.999;
      s.spawnZombie(Z_WALKER, p.x + 30, p.y, 0);
      const health = s.zmax[0]!;
      for (let n = 0; n < 3 / TICK && p.hp === hp; n++) s.step([still]);
      return { health, bite: hp - p.hp };
    }) as [{ health: number; bite: number }, { health: number; bite: number }, { health: number; bite: number }];
    expect(easy.health / medium.health).toBeCloseTo(RULES.easy.health, 2);
    expect(hard.health / medium.health).toBeCloseTo(RULES.hard.health, 2);
    expect(medium.bite).toBeGreaterThan(0);
    expect(easy.bite).toBeLessThan(medium.bite);
    expect(hard.bite).toBeGreaterThan(medium.bite);
    expect(zombieDamageScale(12)).toBeGreaterThan(1);
  });

  it('elites come by themselves only when it is hard, and more of them later on', () => {
    const { from, most } = RULES.hard.elites;
    const share = (d: Difficulty, wave: number) => {
      const s = empty(d, wave);
      for (let n = 0; n < 400; n++) { s.spawnZombie(Z_WALKER, 300, 300, 0); }
      return s.zelite.slice(0, s.zn).reduce((sum, e) => sum + e, 0) / s.zn;
    };
    expect([share('easy', 15), share('medium', 15), share('hard', from - 1)]).toEqual([0, 0, 0]);
    expect(share('hard', from)).toBeGreaterThan(0);
    expect(share('hard', 15)).toBeGreaterThan(share('hard', from));
    expect(elitesOf(RULES.hard, 80)).toBe(most);
  });

  it('a wave is worth as much as before, whatever the beginning adds: more when it is easy, less when it is hard', () => {
    const worth = (d: Difficulty, wave: number) => {
      const s = empty(d, wave);
      s.rng.next = () => 0.999;
      s.spawnZombie(Z_WALKER, 1100, 800, 0);
      const p = s.players[0]!;
      s.hurtZombie(0, 1e6, p.x, p.y, 0, p.id);
      s.step([still]);
      return (s.coins.reduce((sum, c) => sum + c.value, 0) + p.money) * s.spawnTotal / (coinShare(1, wave) * waveCount(wave, 1));
    };
    for (const wave of [1, 12]) {
      const usual = worth('medium', wave);
      expect(worth('easy', wave) / usual).toBeCloseTo(RULES.easy.coins, 0);
      expect(worth('easy', wave)).toBeGreaterThan(usual);
      expect(worth('hard', wave)).toBeLessThan(usual);
    }
  });

  it('what lies there at the end of a wave comes more or less by itself', () => {
    expect(RULES.medium.rest).toBe(COINS.rest);
    for (const d of DIFFICULTIES) {
      const s = empty(d);
      for (let n = 0; n < 20; n++) s.coins.push({ id: n, x: 2000, y: 1200, vx: 0, vy: 0, value: 1, age: 9 } as never);
      expect(divide(s) / 20, d).toBeCloseTo(1 - RULES[d].rest);
    }
  });

  it('The Box charges twice in a row when it is hard, and the second charge is announced as well', () => {
    const winds = (d: Difficulty) => {
      const s = empty(d, 5), at: number[] = [];
      s.god = true;
      s.spawnZombie(Z_BOSS, 1300, 800, 0);
      for (let n = 0; n < 20 / TICK; n++) { s.events = []; s.step([still]); if (s.events.some((e) => e.t === 'windup')) at.push(n * TICK); }
      return at.slice(1).map((t, n) => t - at[n]!);
    };
    const medium = winds('medium'), hard = winds('hard');
    expect(medium.length).toBeGreaterThan(1);
    // Every other pause is short, but never shorter than its announcement
    expect(Math.min(...hard)).toBeLessThan(Math.min(...medium) - 1);
    expect(Math.min(...hard)).toBeGreaterThan(TRICKS.box.windup);
    expect(Math.max(...hard)).toBeGreaterThan(Math.min(...medium) - 1);
  });

  it('the Brood Mother jumps twice in a row when it is hard, not more often', () => {
    const jumps = (d: Difficulty) => {
      const s = empty(d, 10), at: number[] = [];
      s.god = true;
      s.spawnZombie(Z_BROOD, 1300, 800, 0);
      enrage(s, 0, true);
      for (let n = 0; n < 30 / TICK; n++) { s.events = []; s.step([still]); if (s.events.some((e) => e.t === 'brood' && e.what === 'land')) at.push(n * TICK); }
      return at.slice(1).map((t, n) => t - at[n]!);
    };
    const medium = jumps('medium'), hard = jumps('hard'), quick = (gaps: number[]) => gaps.map((g) => g < Math.min(...medium) - 0.3);
    expect(medium.length).toBeGreaterThan(1);
    expect(quick(hard).filter(Boolean).length).toBeGreaterThan(1);
    quick(hard).forEach((q, n, all) => { if (q) expect(all[n + 1] ?? false).toBe(false); });
  });

  it('the Gravedigger throws earth all around where it breaks out when it is hard, and leaves time to get away', () => {
    const most = (d: Difficulty) => {
      const s = empty(d, 15);
      s.god = true;
      s.spawnZombie(Z_DIGGER, 1300, 800, 0);
      let clods = 0, soonest = Infinity;
      for (let n = 0; n < 40 / TICK; n++) {
        const before = s.clods.length;
        s.step([still]);
        if (s.clods.length >= before + TRICKS.grave.loads) { clods++; soonest = Math.min(soonest, ...s.clods.slice(before).map((c) => c.t)); }
      }
      return { clods, soonest };
    };
    expect(most('medium').clods).toBe(0);
    const hard = most('hard');
    expect(hard.clods).toBeGreaterThan(0);
    expect(hard.soonest).toBeGreaterThan(GRAVE.toss.seconds - 2 * TICK);
  });

  it('the arena and the laboratory know none', () => {
    expect(new Sim(1, 2, { mode: 'arena', difficulty: 'hard' }).rules).toBe(PLAIN);
    const lab = new Sim(1, 1, { difficulty: 'hard' });
    openLab(lab);
    expect(lab.rules).toBe(PLAIN);
  });

  it('a saved run knows its own, one from before is medium, and a wrong one is refused', () => {
    for (const difficulty of DIFFICULTIES) {
      const s = empty(difficulty, 5), data = JSON.parse(JSON.stringify(saveSim(s)));
      expect(loadSim(data)!.difficulty).toBe(difficulty);
      delete data.difficulty;
      expect(loadSim(data)!.difficulty).toBe('medium');
      for (const wrong of ['toString', 'impossible', 2, null, ['hard']]) expect(loadSim({ ...data, difficulty: wrong }), String(wrong)).toBeNull();
    }
  });
});
