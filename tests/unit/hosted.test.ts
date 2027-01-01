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
  it.each([[300, 50], [700, 75], [1100, 100], [2000, 150]])('with %i zombies has at most %i KB', (zombies, most) => {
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

describe('What lies and flies around', () => {
  const room = played(), sim = room.sim!, back = () => decodeCheckpoint(encodeCheckpoint(room), () => 1)!.sim!;
  const coin = { px: 400.25, py: 300.1, x: 400.25, y: 300.1, vx: 1 / 3, vy: -7e-9, value: 0.1, age: 2 / 3, pull: false };
  it('comes back to the last digit, with what only some of them have', () => {
    sim.coins = [{ ...coin, id: 5 }, { ...coin, id: 6, pull: true }, { ...coin, id: 2 ** 31 - 1, out: 0.7 }];
    sim.shots = [{ id: 9, x: 1 / 3, y: 2, px: 0.1, py: 2.5, vx: -1 / 7, vy: 0, life: 0.3, damage: 11.1 }];
    sim.corpses = [{ x: 100.1, y: 200.2, type: 3, age: 1 / 9 }];
    const plain = { x: 90.1, y: 91, t: 0.4, r: 95, damage: 1 / 3, owner: 0 };
    sim.internals = { ...sim.internals, fuses: [{ ...plain, hurts: true, acid: true, by: 1 }, { ...plain, owner: -1, hurts: false, acid: false, kind: 'ice', keg: true }] };
    const { coins, shots, corpses, internals } = back();
    expect(JSON.parse(JSON.stringify([coins, shots, corpses, internals.fuses]))).toEqual([sim.coins, sim.shots, sim.corpses, sim.internals.fuses]);
  });
  it('takes less than 55 bytes for a coin', () => {
    sim.coins = [];
    const none = encodeCheckpoint(room).length;
    sim.coins = Array.from({ length: 1000 }, (_, i) => ({ ...coin, id: i + 1, x: 100 + i / 7, y: 100 + i / 3, age: i / 11 }));
    expect((encodeCheckpoint(room).length - none) / 1000).toBeLessThan(55);
  });
  it('and a coin that lies still has no speed any more', () => {
    sim.coins = [{ ...coin, id: 1, x: 60, y: 60, vx: 300, vy: 0 }];
    for (const p of sim.players) { p.x = 2000; p.y = 1400; }
    for (let i = 0; i < 600; i++) { sim.players.forEach((p) => { p.x = 2000; p.y = 1400; }); sim.step(sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))); }
    expect(sim.coins.find((c) => c.id === 1)).toMatchObject({ vx: 0, vy: 0 });
  });
});

describe('The state from a page', () => {
  const room = played();
  room.sim!.coins = [{ id: 1, x: 400, y: 300, px: 400, py: 300, vx: 0, vy: 0, value: 1, age: 1, pull: false }];
  const good = encodeCheckpoint(room);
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
    ['more coins than there can be', (h) => { h.sim.coins.n = 1e9; }], ['more coins than are there', (h) => { h.sim.coins.n += 100; }], ['a number of coins that is none', (h) => { h.sim.coins.n = -1; }],
    ['coins that are words', (h) => { h.sim.coins = [{ id: 1 }]; }], ['no list of shots', (h) => { delete h.sim.shots; }], ['a coin that is half on its way', (h) => { h.sim.coins.but = { 0: { pull: 'x' } }; }],
    ['broken guests', (h) => { h.guests = { keys: [['a', 'k']], list: { revision: 'x', host: 'a', people: [] } }; }],
    ['guests without member people', (h) => { h.guests = { keys: [['a', 'k']], list: { revision: 1, host: 'a', people: ['a'] } }; }],
  ];
  it.each(odd)('is refused as a whole otherwise: %s', (_, change) => { expect(decodeCheckpoint(changed(change), seed)).toBeNull(); });

  it('is refused if it is cut off or if anything in the lists of zombies is no number', () => {
    for (const size of [0, 4, 5, 200, good.length - 1, good.length - 2000]) expect(decodeCheckpoint(good.slice(0, size), seed), `${size}`).toBeNull();
    // Without coins, shots, fuses and corpses the lists come right after the two numbers of how long they are, one byte for each column of a table
    const bare = played();
    Object.assign(bare.sim!, { coins: [], shots: [], corpses: [] });
    const { sim } = bare, plain = encodeCheckpoint(bare), size = new DataView(plain.buffer).getUint32(1, true), first = 5 + size + 4 + 26, dist = 1 + 48 * 32 * 2, bad = plain.slice();
    expect(sim!.internals.fuses).toEqual([]);
    expect(decodeCheckpoint(plain, seed)).not.toBeNull();
    expect([plain[first], plain[first + dist]]).toEqual([0, 0]); // both lists are written in full
    new DataView(bad.buffer).setFloat32(first + dist + 1, NaN, true); // the place of the first zombie
    expect(decodeCheckpoint(bad, seed)).toBeNull();
    const way = plain.slice();
    way[first] = 7;
    expect(decodeCheckpoint(way, seed)).toBeNull();
    const more = new Uint8Array(good.length + 1);
    more.set(good);
    expect(decodeCheckpoint(more, seed)).toBeNull();
  });
});
