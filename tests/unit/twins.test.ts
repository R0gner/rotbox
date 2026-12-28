/**
 * A room goes on somewhere else, and one that stayed does the same. Whatever is not in the state would begin anew there.
 * All weapons are of level I: some of the later levels have something on its way for a moment that saves do without, see src/sim/levels/.
 */
import { describe, expect, it } from 'vitest';
import { SILENT, type Room } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { saveSim } from '../../src/sim/save';
import { go, room, seed } from './rooms';

const twin = (r: Room) => { const other = decodeCheckpoint(encodeCheckpoint(r), seed)!; for (const m of [...other.members]) other.resume(SILENT, m.token); return other; };
const words = (r: Room) => JSON.parse(JSON.stringify([saveSim(r.sim!), r.saveHeader(true)])) as unknown;
/** What everybody sees of it */
const seen = (r: Room) => r.sim!.players.map((p) => [p.x, p.y, p.face, p.hp, p.money]);

describe('computer players go on as they were', () => {
  for (const [mode, wave] of [['waves', 1], ['waves', 8], ['waves', 16], ['arena', 1]] as const) for (let s = 0; s < 8; s++) it(`${mode}, wave ${wave}, room ${s}`, () => {
    const r = room(s, wave, mode, true);
    go(r, 300 + s * 37);
    const other = twin(r);
    // Whatever is missing shows within a few steps
    for (let k = 0; k < 6; k++) {
      go(r, 30); go(other, 30);
      expect(seen(other), `after ${(k + 1) / 2} s`).toEqual(seen(r));
    }
    expect(words(other)).toEqual(words(r));
  });
});
