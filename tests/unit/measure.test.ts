import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script, node runs it as it is
import { short, tail } from '../../scripts/github.mjs';
// @ts-expect-error a plain script, node runs it as it is
import { LIMIT, PROCESSES, fits, key, minutes, share } from '../../scripts/plan-measure.mjs';

const ROOT = join(import.meta.dirname, '../..');
interface Job { sha: string; key: string; first: number; of: number }

describe('Measuring on GitHub', () => {
  it('the simulation is made of nothing outside of its folder, otherwise old results would be taken for new ones', () => {
    const SIM = join(ROOT, 'src/sim');
    for (const file of readdirSync(SIM, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')))
      for (const [, from] of readFileSync(join(SIM, file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g))
        expect(relative(SIM, join(SIM, dirname(file), from!)).startsWith('..') || !from!.startsWith('.'), `${file} imports ${from}`).toBe(false);
  });

  it('knows the same options in another order, and the same for a longer report', () => {
    expect(key(['a'], '--runs 800 --team 2')).toBe(key(['a'], '--team 2 --waves --runs 800'));
    expect(key(['a'], '--runs 800 --team 2')).not.toBe(key(['a'], '--runs 800 --team 3'));
    expect(key(['a'], '--set A.x=-1')).not.toBe(key(['a'], '--set A.x=1'));
    expect(key(['a'], '--runs 800')).not.toBe(key(['b'], '--runs 800'));
  });

  it('takes nothing that a command line would understand', () => {
    for (const good of ['', '--runs 800 --team 2 --chars tank,ninja', '--set LATE.hp=0.02,CHARACTERS.tank.stats.maxHp=-1 --waves']) expect(fits(good), good).toBe(true);
    for (const bad of ['--runs 1; ls', '--runs $(ls)', '--runs `ls`', '--set *', '--runs 1\nls', '--part 1/2', '--from /etc/passwd']) expect(fits(bad), bad).toBe(false);
  });

  it('plays every part once, on at most 8 machines', () => {
    for (const sides of [1, 2]) for (const runs of [1, 10, 100, 2000]) {
      const jobs = share(['x', 'y'].slice(0, sides).map((s) => ({ sha: s, key: s })), `--runs ${runs}`) as Job[];
      expect(jobs.length).toBeLessThanOrEqual(8);
      for (const side of ['x', 'y'].slice(0, sides)) {
        const own = jobs.filter((j) => j.sha === side), of = own[0]!.of;
        expect(own.flatMap((j) => Array.from({ length: PROCESSES }, (_, i) => j.first + i))).toEqual(Array.from({ length: of }, (_, i) => i + 1));
      }
    }
    expect(share([], '--runs 100')).toEqual([]);
  });

  it('say before they start whether GitHub would stop them', () => {
    // All three have been played on 2027-01-01: the first one was stopped after two hours, the others took 89 and 27 minutes
    expect(minutes('--runs 560 --team 4 --skills normal,hard', 2)).toBeGreaterThan(LIMIT);
    for (const [options, took] of [['--runs 400 --team 4 --skills hard', 89], ['--runs 800 --chars livewire', 27]] as const) {
      expect(minutes(options, 2)).toBeGreaterThanOrEqual(took);
      expect(minutes(options, 2)).toBeLessThan(LIMIT);
    }
    expect(minutes('--runs 560 --team 4 --skills normal', 2)).toBeLessThan(LIMIT);
  });
});

it('what has failed is said in a few lines', () => {
  expect(short('\x1b[31mError\x1b[0m: no\n\n\nExpected: 1', 1)).toBe('  Error: no\n  ...');
  expect(tail('2026-12-26T10:00:00.0000000Z one\n2026-12-26T10:00:00.0000000Z two\n2026-12-26T10:00:00.0000000Z ##[error]Process completed with exit code 1.\n2026-12-26T10:00:00.0000000Z clean up', 1)).toBe('  two');
});
