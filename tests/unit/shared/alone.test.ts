import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const FOLDER = join(import.meta.dirname, '../../../src/net/shared');

it('src/net/shared knows nothing about the game, so it can move somewhere else as it is', () => {
  const files = readdirSync(FOLDER);
  expect(files).toEqual(['inputs.ts', 'line.ts', 'pace.ts', 'playout.ts', 'quantile.ts', 'roundtrip.ts']);
  const outside = files.flatMap((f) => [...readFileSync(join(FOLDER, f), 'utf8').matchAll(/(?:\bfrom|\bimport|\bimport\(|\brequire\()\s*['"]([^'"]+)['"]/g)].map((m) => `${f}: ${m[1]}`)).filter((l) => !/: \.\/[\w-]+$/.test(l));
  expect(outside).toEqual([]);
});
