import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
// @ts-expect-error a plain script, node runs it as it is
import { TABLE, affected } from '../e2e/affected.mjs';

const ROOT = join(import.meta.dirname, '../..');
const SPECS = readdirSync(join(ROOT, 'tests/e2e')).flatMap((f) => /^(.*)\.spec\.ts$/.exec(f)?.[1] ?? []);
const table = TABLE as [RegExp, string[]][];

it('the table for test:changed names every browser test, and none that is gone', () => {
  const named = new Set([...table.flatMap(([, specs]) => specs), 'smoke']);
  expect([...named].filter((s) => !SPECS.includes(s)), 'gone').toEqual([]);
  expect(SPECS.filter((s) => !named.has(s)), 'missing in tests/e2e/affected.mjs').toEqual([]);
});

it('no line of it is about files that are gone', () => {
  const files = ['src', 'server', 'tests', 'tools', 'docs', '.github'].flatMap((d) => readdirSync(join(ROOT, d), { recursive: true, encoding: 'utf8' }).map((f) => `${d}/${f}`));
  for (const [what] of table) expect(files.some((f) => what.test(f)), String(what)).toBe(true);
  expect(existsSync(join(ROOT, 'tests/e2e/tour.ts'))).toBe(true);
});

it('unknown files mean all browser tests, texts for people none', () => {
  expect(affected(['src/main.ts'], SPECS)).toEqual({ run: SPECS, unknown: ['src/main.ts'] });
  expect(affected(['README.md', 'src/brandnew.ts'], SPECS).run).toEqual(SPECS);
  expect(affected(['README.md', 'tests/unit/sim.test.ts'], SPECS).run).toEqual([]);
  expect(affected(['tests/e2e/ammo.spec.ts'], SPECS).run).toEqual(['ammo', 'smoke']);
});
