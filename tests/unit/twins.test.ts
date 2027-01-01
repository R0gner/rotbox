/**
 * A room goes on somewhere else, and one that stayed does the same. Whatever is not in the state would begin anew there.
 * All weapons are of level I: some of the later levels have something on its way for a moment that saves do without, see src/sim/levels/.
 */
import { describe, expect, it } from 'vitest';
import { SILENT, type Room } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { saveSim } from '../../src/sim/save';
import { angleDiff } from '../../src/sim/sim';
import { go, room, seed } from './rooms';

const twin = (r: Room) => { const other = decodeCheckpoint(encodeCheckpoint(r), seed)!; for (const m of [...other.members]) other.resume(SILENT, m.token); return other; };
/** The first one loses the line. Without anybody else the room would wait. */
const away = (r: Room) => { r.join(SILENT, 'b', 1, [], []); r.disconnect(r.members[0]!); };
/** The game, and what whoever plays has in mind */
const played = (r: Room) => JSON.parse(JSON.stringify([saveSim(r.sim!), r.saveHeader(true).bots])) as unknown;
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
  for (let s = 0; s < 4; s++) it(`and so does whoever plays for somebody who is away, room ${s}`, () => {
    const r = room(s, 4, 'waves', true);
    away(r);
    go(r, 300 + s * 37);
    const other = decodeCheckpoint(encodeCheckpoint(r), seed)!;
    go(r, 180); go(other, 180);
    expect(played(other)).toEqual(played(r));
  });
});

it('a wire that is on its way back hits in the room that has moved as well', () => {
  for (const id of ['monowire', 'twinwire', 'longwire'] as const) {
    const r = room(1, 6, 'waves', true), sim = r.sim!;
    for (const p of sim.players) { p.weapons[0] = { id, tier: 1, xp: 0 }; p.active = 0; }
    for (let k = 0; k < 3000 && !sim.due.some((d) => d.of === id); k++) go(r, 1);
    expect(sim.due.some((d) => d.of === id), id).toBe(true);
    const other = twin(r);
    go(r, 30); go(other, 30);
    expect(words(other), id).toEqual(words(r));
  }
});

/** Somebody has turned: at least so far in one direction, in radians */
const TURN = 1;
it('whoever plays for somebody who is away looks where they shoot, and does not turn around all the time', () => {
  for (let s = 0; s < 4; s++) {
    const r = room(s, 3, 'waves', true), p = r.sim!.players[0]!;
    away(r);
    let { face } = p, run = 0, turns = 0;
    const seconds = 20, from = { x: p.x, y: p.y };
    let far = 0;
    for (let k = 0; k < seconds * 60; k++) {
      go(r, 1);
      const d = angleDiff(p.face, face), before = Math.abs(run);
      ({ face } = p);
      run = Math.sign(d) === -Math.sign(run) ? d : run + d;
      if (before < TURN && Math.abs(run) >= TURN) turns++;
      far = Math.max(far, Math.hypot(p.x - from.x, p.y - from.y));
    }
    expect(turns / seconds, `room ${s}`).toBeLessThan(1.6);
    expect(far, `room ${s}: it walks`).toBeGreaterThan(100);
  }
});
