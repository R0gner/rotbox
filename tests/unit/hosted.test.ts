import { describe, expect, it } from 'vitest';
import { Room, type Link } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { botInput } from '../../src/sim/bot';
import { saveSim } from '../../src/sim/save';

const link: Link = { backlog: 0, send: () => {} };
function played(zombies = 40): Room {
  const room = new Room(() => 42);
  room.join(link, 't1', 2);
  room.join(link, 't2', 1);
  room.message(room.members[0]!, { t: 'start' });
  const sim = room.sim!;
  sim.god = true;
  for (let i = 0; i < zombies; i++) sim.spawnZombie(i % 5, 100 + (i % 40) * 50, 100 + (Math.floor(i / 40) % 28) * 50, 0);
  for (let i = 0; i < 60; i++) sim.step(sim.players.map((p) => botInput(sim, p.id)));
  return room;
}

describe('The state of a room', () => {
  // The line of the page that computes has to carry it more than three times a second
  it.each([[300, 100], [700, 150], [1100, 200]])('with %i zombies has at most %i KB', (zombies, most) => {
    expect(encodeCheckpoint(played(zombies)).byteLength).toBeLessThan(most * 1000);
  });

  it('goes on somewhere else exactly where it was', () => {
    const a = played(200), b = decodeCheckpoint(encodeCheckpoint(a), () => 1)!, words = (r: Room) => JSON.parse(JSON.stringify(saveSim(r.sim!))) as object, same = () => expect(words(b)).toEqual(words(a));
    const step = () => { const inputs = a.sim!.players.map((p) => botInput(a.sim!, p.id)); for (const { sim } of [a, b]) sim!.step(inputs); };
    expect([...b.sim!.map.solid]).toEqual([...a.sim!.map.solid]);
    // The places of the step before are not in it, one step later there are new ones
    for (let i = 0; i < 300; i++) { step(); if (i % 50 === 0) same(); }
    same();
  });
});

describe('The state from a page', () => {
  const good = encodeCheckpoint(played());
  const seed = () => 1;
  /** With another description of the room, everything after it stays */
  function changed(change: (header: any) => void): Uint8Array {
    const view = new DataView(good.buffer), size = view.getUint32(1, true), header = JSON.parse(new TextDecoder().decode(good.subarray(5, 5 + size)));
    change(header);
    const meta = new TextEncoder().encode(JSON.stringify(header)), out = new Uint8Array(5 + meta.length + good.length - 5 - size);
    out[0] = good[0]!;
    new DataView(out.buffer).setUint32(1, meta.length, true);
    out.set(meta, 5);
    out.set(good.subarray(5 + size), 5 + meta.length);
    return out;
  }

  it('is taken if it makes sense, with clean names and without anybody from the lobby of Couchgames', () => {
    const room = decodeCheckpoint(changed((h) => { h.members[0].profiles = [{ name: '  A\n b ', device: 'x' }]; h.members[0].people = ['x', 'y']; h.chars = ['nobody', 'medic']; }), seed)!;
    expect(room.members.map((m) => [m.token, m.own, m.people])).toEqual([['t1', [0, 1], []], ['t2', [2], []]]);
    expect(room.members[0]!.profiles).toEqual([{ name: 'A b', device: null }, { name: '', device: null }]);
    for (const m of room.members) expect(room.resume(link, m.token)).toBe(m);
    for (let i = 0; i < 120; i++) room.tick();
    expect(room.sim!.zn).toBeGreaterThan(0);
  });

  const odd: [string, (h: any) => void][] = [
    ['no members', (h) => { h.members = null; }], ['too many', (h) => { h.members = Array.from({ length: 7 }, (_, i) => ({ ...h.members[0], token: `x${i}`, own: [] })); }], ['twice the same one', (h) => { h.members[1].token = 't1'; }],
    ['no token', (h) => { h.members[0].token = 5; }], ['a seat for two', (h) => { h.members[1].own = [0]; }], ['a seat that there is not', (h) => { h.members[1].own = [3]; }], ['seats that are none', (h) => { h.members[1].own = 'abc'; }],
    ['no numbers', (h) => { h.frame = 'x'; }], ['numbers below zero', (h) => { h.shopTicks = -5; }], ['somebody who never was away', (h) => { h.members[0].idle = null; }],
    ['a pause of nobody', (h) => { h.pause = { memberIdx: 9, pid: 0, left: null, open: 0 }; }], ['a pause without an end', (h) => { h.pause = { memberIdx: 0, pid: 0, left: 'x', open: 0 }; }],
    ['endless waves', (h) => { h.sim.toSpawn = 1e12; }], ['another version', (h) => { h.sim.version = 99; }], ['no players', (h) => { h.sim.players = []; }], ['chars that are none', (h) => { h.chars = 7; }],
    ['no time without anybody', (h) => { h.unused = -1; }], ['somebody silent since never', (h) => { h.members[0].silent = 'x'; }], ['computer players without a mind', (h) => { h.bots = null; }], ['a mind of nobody', (h) => { h.bots = [[9, {}]]; }], ['an empty mind', (h) => { h.bots = [[0, {}]]; }],
    ['broken guests', (h) => { h.guests = { keys: [['a', 'k']], list: { revision: 'x', host: 'a', people: [] } }; }],
    ['guests without member people', (h) => { h.guests = { keys: [['a', 'k']], list: { revision: 1, host: 'a', people: ['a'] } }; }],
  ];
  it.each(odd)('is refused as a whole otherwise: %s', (_, change) => { expect(decodeCheckpoint(changed(change), seed)).toBeNull(); });

  it('is refused if it is cut off or if anything in the lists of zombies is no number', () => {
    for (const size of [0, 4, 5, 200, good.length - 1, good.length - 2000]) expect(decodeCheckpoint(good.slice(0, size), seed), `${size}`).toBeNull();
    const size = new DataView(good.buffer).getUint32(1, true), first = 5 + size + 4, dist = 1 + 48 * 32 * 2, bad = good.slice();
    expect([good[first], good[first + dist]]).toEqual([0, 0]); // both lists are written in full
    new DataView(bad.buffer).setFloat32(first + dist + 1, NaN, true); // the place of the first zombie
    expect(decodeCheckpoint(bad, seed)).toBeNull();
    const way = good.slice();
    way[first] = 7;
    expect(decodeCheckpoint(way, seed)).toBeNull();
    const more = new Uint8Array(good.length + 1);
    more.set(good);
    expect(decodeCheckpoint(more, seed)).toBeNull();
  });
});
