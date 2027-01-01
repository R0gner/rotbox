import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Bots } from '../../src/sim/bot';
import { Sim } from '../../src/sim/sim';
import { defeats, enough, error, mean, strain, type Course } from '../../tools/strategies/compare';
// @ts-expect-error a plain script, node runs it as it is
import { short, tail } from '../../scripts/github.mjs';
// @ts-expect-error a plain script, node runs it as it is
import { FIRST, LIMIT, MACHINES, complete, fits, key, minutes, runsOf, share } from '../../scripts/plan-measure.mjs';

const ROOT = join(import.meta.dirname, '../..');
interface Job { sha: string; key: string; skip: number; runs: number; part: number; of: number }

describe('Measuring on GitHub', () => {
  it('the simulation is made of nothing outside of its folder, otherwise old results would be taken for new ones', () => {
    const SIM = join(ROOT, 'src/sim');
    for (const file of readdirSync(SIM, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')))
      for (const [, from] of readFileSync(join(SIM, file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g))
        expect(relative(SIM, join(SIM, dirname(file), from!)).startsWith('..') || !from!.startsWith('.'), `${file} imports ${from}`).toBe(false);
  });

  it('a run is the same whatever its process has played before, so that it does not matter who takes it', () => {
    const play = (seed: number): string => {
      const sim = new Sim(seed, 2, { characters: ['livewire', 'pyro'], difficulty: 'hard' }), bots = new Bots(seed);
      for (const p of sim.players) p.cpu = 'normal';
      for (let n = 0; n < 6000 && sim.phase !== 'over'; n++) {
        if (sim.phase === 'shop') bots.shop(sim);
        sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
      }
      return JSON.stringify([sim.wave, sim.time, sim.rng, sim.zn, [...sim.zx.slice(0, sim.zn)], sim.players.map((p) => [p.x, p.y, p.hp, p.money, p.total])]);
    };
    const [one, two] = [play(1000), play(8919)];
    expect(one).not.toBe(two);
    expect([play(8919), play(1000), play(1000)]).toEqual([two, one, one]);
  }, 60_000);

  it('knows the same runs in another order, for a longer report, and however many are asked for', () => {
    expect(key(['a'], '--difficulty hard --team 2')).toBe(key(['a'], '--team 2 --waves --runs 800 --within 0.5 --difficulty hard'));
    expect(key(['a'], '--runs 800 --team 2')).not.toBe(key(['a'], '--runs 800 --team 3'));
    expect(key(['a'], '--set A.x=-1')).not.toBe(key(['a'], '--set A.x=1'));
    expect(key(['a'], '--runs 800')).not.toBe(key(['b'], '--runs 800'));
    expect(key(['a'], '--first 1')).not.toBe(key(['a'], ''));
  });

  it('takes nothing that a command line would understand', () => {
    for (const good of ['', '--runs 800 --team 2 --chars tank,ninja', '--set LATE.hp=0.02,CHARACTERS.tank.stats.maxHp=-1 --waves']) expect(fits(good), good).toBe(true);
    for (const bad of ['--runs 1; ls', '--runs $(ls)', '--runs `ls`', '--set *', '--runs 1\nls', '--part 1/2', '--skip 4', '--processes 9', '--from /etc/passwd']) expect(fits(bad), bad).toBe(false);
  });

  it('plays every run that is missing once, and none that is there', () => {
    for (const sides of [1, 2]) for (const runs of [1, 10, 100, 2000]) for (const kept of [0, 7, 100]) {
      const options = '--skills normal,hard', jobs = share(['x', 'y'].slice(0, sides).map((s, i) => ({ sha: s, key: s, options, kept: i ? 0 : kept })), runs) as Job[];
      expect(jobs.length).toBeLessThanOrEqual(40);
      for (const [n, side] of ['x', 'y'].slice(0, sides).entries()) {
        // As waves.ts shares them
        const own = jobs.filter((j) => j.sha === side), list = (j: Job) => Array.from({ length: 2 * (j.runs - j.skip) }, (_, i) => i).filter((i) => i % j.of === j.part - 1);
        const all = own.flatMap(list);
        expect(new Set(all).size).toBe(all.length);
        expect(all.length).toBe(2 * Math.max(0, runs - (n ? 0 : kept)));
        expect(own.every((j) => list(j).length > 0)).toBe(true);
      }
    }
    expect(share([], 100)).toEqual([]);
  });

  it('counts what is there up to the first gap, in all skills', () => {
    const line = (skill: string, i: number) => JSON.stringify({ skill, seed: 1000 + i * 7919 });
    const options = '--skills normal,hard', both = [0, 1, 2].flatMap((i) => [line('normal', i), line('hard', i)]);
    expect(complete([...both, ''], options)).toBe(3);
    expect(complete([...both, line('normal', 3)], options)).toBe(3);
    expect(complete(both.filter((l) => l !== line('hard', 1)), options)).toBe(1);
    expect(complete([], options)).toBe(0);
    // Other seeds are other runs
    expect(complete(both, `${options} --first 5`)).toBe(0);
  });

  it('say before they start how long it takes, and whether GitHub would stop them', () => {
    // Played on 2027-01-01 on five machines: 312 and 128 minutes of all of them together
    expect(minutes('--runs 400 --team 4 --skills normal', 2).all * MACHINES).toBeGreaterThanOrEqual(290);
    expect(minutes('--runs 1600 --skills normal', 2).all * MACHINES).toBeGreaterThanOrEqual(128);
    for (const options of ['--runs 400 --team 4 --skills hard', '--runs 1600 --skills normal', '--runs 560 --team 4 --skills normal']) expect(minutes(options, 2).one).toBeLessThan(LIMIT);
    expect(minutes('--runs 9000 --team 4 --skills hard', 2).one).toBeGreaterThan(LIMIT);
    expect([runsOf(''), runsOf('--within 0.5'), runsOf('--within 0.5 --runs 300')]).toEqual([48, 800, 300]);
  });
});

describe('What a measurement says about two versions', () => {
  const until = 40;
  /** Somebody falls in every wave with this chance, and every wave costs about so much health */
  const runs = (n: number, falls: number, seed: number, costs = 0.3): Course[] => {
    let s = seed;
    const chance = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
    return Array.from({ length: n }, () => {
      const lost: number[] = [];
      while (lost.length < until && chance() > falls) lost.push(costs * (0.5 + chance()));
      return { wave: lost.length + 1, lost };
    });
  };

  it('finds that one side falls more often, although most are stopped', () => {
    const d = defeats(runs(400, 0.02, 1), runs(400, 0.01, 2), until);
    expect(d.ratio).toBeGreaterThan(1.5);
    expect(d.ratio).toBeLessThan(2.6);
    expect(d.clear).toBeLessThan(-4);
    const back = defeats(runs(400, 0.01, 2), runs(400, 0.02, 1), until);
    expect(back.clear).toBeCloseTo(-d.clear);
    expect(back.ratio).toBeCloseTo(1 / d.ratio);
  });
  it('finds nothing where nothing is, about as often as it says', () => {
    const clear = Array.from({ length: 300 }, (_, i) => defeats(runs(60, 0.02, 2 * i + 11), runs(60, 0.02, 2 * i + 100_012), until).clear);
    expect(Math.abs(mean(clear))).toBeLessThan(0.2);
    expect(clear.filter((c) => Math.abs(c) > 2).length / clear.length).toBeLessThan(0.09);
    expect(defeats([{ wave: 41, lost: [] }], [{ wave: 41, lost: [] }], until)).toEqual({ ratio: 1, low: 1, high: 1, clear: 0 });
  });
  it('a wave that nobody lived to see is worse than any that was survived', () => {
    const lost = Array.from({ length: 40 }, () => 0.3);
    expect(strain({ wave: 41, lost }, until)).toBeLessThan(strain({ wave: 30, lost: lost.slice(0, 29) }, until));
    expect(strain({ wave: 41, lost: lost.map(() => 0.4) }, until)).toBeGreaterThan(strain({ wave: 41, lost }, until));
  });
  it('goes on by how much the first runs scatter, and never by how large the difference is', () => {
    const first = Array.from({ length: FIRST as number }, (_, i) => (i % 2 ? 10 : -10)), n = enough(first, 0.5);
    expect(error(first) * Math.sqrt(first.length / n)).toBeLessThanOrEqual(0.5);
    expect(n).toBeLessThan(450);
    expect(enough(first.map((d) => d + 5), 0.5)).toBe(n);
    expect(enough(first, 50)).toBe(FIRST);
  });
});

it('what has failed is said in a few lines', () => {
  expect(short('\x1b[31mError\x1b[0m: no\n\n\nExpected: 1', 1)).toBe('  Error: no\n  ...');
  expect(tail('2026-12-26T10:00:00.0000000Z one\n2026-12-26T10:00:00.0000000Z two\n2026-12-26T10:00:00.0000000Z ##[error]Process completed with exit code 1.\n2026-12-26T10:00:00.0000000Z clean up', 1)).toBe('  two');
});
