/**
 * Nothing in the picture goes back and forth, jumps, flickers, or is suddenly there or gone. Screens show 60, 75, 144 or 165 pictures per
 * second and the rules know 60, so whatever is taken from a step and not blended comes in jumps. What is looked at: tools/check/adapter.ts,
 * what is fine: tools/check/fine.ts. The same from the command line, with numbers: npm run look
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { check, textOf, type Report } from 'couchgames-check/check';
import { expect, test, vi } from 'vitest';
import subject from '../../tools/check/adapter';
import { EXCEPTIONS } from '../../tools/check/fine';

vi.mock('pixi.js', () => import('../../tools/check/pixi'));

/** Otherwise the same game looks different on a busy machine, or after another one, and nothing in here could be relied on */
test('a picture only knows the time of the game, and nothing of another picture', () => {
  const root = join(import.meta.dirname, '../../src/render'), found: string[] = [];
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))) {
    for (const [n, line] of readFileSync(join(root, file), 'utf8').split('\n').entries()) {
      // How long the next field may be painted in one picture, see tools/check/adapter.ts
      if (/\b(performance|Date)\.now\(/.test(line) && file !== 'ground.ts') found.push(`${file}:${n + 1} reads the clock, take r.time`);
      if (/^(const|let) .*new Map<number\b/.test(line)) found.push(`${file}:${n + 1} is shared by all renderers, take memory()`);
    }
  }
  expect(found).toEqual([]);
});

/** With its number in front, so that the report of each play says which ones it has needed */
const numbered = EXCEPTIONS.map((e, i) => ({ ...e, reason: `${i}: ${e.reason}` })), plays = Object.keys(subject.plays), kinds = new Set<string>();
const watched: typeof subject = {
  ...subject, exceptions: numbered,
  async begin(start) {
    const play = await subject.begin(start), { picture } = play;
    return { ...play, picture: picture && ((seconds: number) => { const moment = picture.call(play, seconds); for (const t of moment.things) kinds.add(t.kind); return moment; }) };
  },
};
const reports = new Map<string, Promise<Report>>();
/** Each is played once */
const report = (play: string): Promise<Report> => {
  const there = reports.get(play) ?? check(watched, { plays: [play] });
  reports.set(play, there);
  return there;
};

// The longest takes 12 seconds here and 20 on GitHub, where a machine may be a lot slower
test.each(plays)('nothing looks wrong at any picture rate: %s', async (play) => {
  const seen = await report(play);
  expect(seen.findings.length, textOf(seen, watched)).toBe(0);
}, 75_000);

// Only all plays together show this. They are over by now, unless this test runs alone.
test('every row of fine.ts is still needed, and every kind of thing is seen somewhere', async () => {
  const used = new Set<number>();
  for (const play of plays) for (const { reason } of (await report(play)).excepted) used.add(parseInt(reason, 10));
  expect(numbered.filter((_, i) => !used.has(i)).map(({ rule, kind, id, on, reason }) => `${rule} of ${kind ?? id} at ${on}, ${reason}`)).toEqual([]);
  expect(Object.keys(subject.kinds).filter((k) => !kinds.has(k) && !subject.kinds[k]!.rare)).toEqual([]);
}, 300_000);
