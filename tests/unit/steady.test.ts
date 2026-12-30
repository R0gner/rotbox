/**
 * Nothing in the picture goes back and forth, jumps, flickers, or is suddenly there or gone. Screens show 60, 75, 144 or 165 pictures per
 * second and the rules know 60, so whatever is taken from a step and not blended comes in jumps. What is looked at: tools/check/adapter.ts,
 * what is fine and what is known: tools/check/fine.ts. The same from the command line, with numbers: npm run look
 */
import { check, textOf } from 'couchgames-check/check';
import { expect, test, vi } from 'vitest';
import subject from '../../tools/check/adapter';

vi.mock('pixi.js', () => import('../../tools/check/pixi'));

test('nothing looks wrong at any picture rate', async () => {
  const report = await check(subject);
  expect(report.findings.length, textOf(report, subject)).toBe(0);
}, 90_000);
