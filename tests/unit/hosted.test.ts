import { describe, expect, it } from 'vitest';
import { Claim, LARGEST, MOST_TOKENS, Tokens } from '../../server/hosted';
import { MOST_OWN, Owners } from '../../server/limits';
import { IDLE_SECONDS, Room, type Link } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { botInput } from '../../src/sim/bot';

const link: Link = { backlog: 0, send: () => {} };
function played(zombies = 40): Room {
  const room = new Room('TEST', () => 42);
  room.join(link, 't1', 2);
  room.join(link, 't2', 1);
  room.message(room.members[0]!, { t: 'start' });
  const sim = room.sim!;
  sim.god = true;
  for (let i = 0; i < zombies; i++) sim.spawnZombie(i % 5, 100 + (i % 40) * 50, 100 + (Math.floor(i / 40) % 28) * 50, 0);
  for (let i = 0; i < 60; i++) sim.step(sim.players.map((p) => botInput(sim, p.id)));
  return room;
}

describe('A room that a page computes', () => {
  it('counts as playing for 15 minutes after the page has said so, whatever time it is there', () => {
    const claim = new Claim(), most = IDLE_SECONDS * 1000;
    expect(claim.counts(0)).toBe(false);
    claim.say(true, 1000);
    expect([claim.counts(1000), claim.counts(1000 + most), claim.counts(1001 + most)]).toEqual([true, true, false]);
    claim.say(true, 2000 + most);
    claim.say(false, 2001 + most);
    expect(claim.counts(2001 + most)).toBe(false);
  });

  it('remembers only the last ones who were there', () => {
    const tokens = new Tokens();
    tokens.add('first'); tokens.add('second');
    for (let i = 0; i < MOST_TOKENS - 2; i++) tokens.add(`t${i}`);
    tokens.add('first'); tokens.add('new');
    expect(['first', 'second', 't0', 'new'].map((t) => tokens.has(t))).toEqual([true, false, true, true]);
  });

  it('belongs to an address like every other room, also when it goes on somewhere else', () => {
    const one = () => ({ connected: true, emptyFor: 0 }), rooms = new Map(), hosted = new Map(), owners = new Owners(rooms, hosted);
    const first = one();
    hosted.set('A', first); owners.add('a', first);
    for (let i = 1; i < MOST_OWN; i++) { const r = one(); rooms.set(`R${i}`, r); owners.add('a', r); }
    expect([owners.room('a'), owners.room('b')]).toEqual([false, true]);
    const moved = one();
    hosted.delete('A'); rooms.set('A', moved); owners.pass(first, moved);
    expect(owners.room('a')).toBe(false);
    moved.connected = false;
    expect([owners.room('a'), rooms.has('A')]).toEqual([true, false]);
  });

  it('has a state that fits into a message, even with far more zombies than there ever are', () => {
    expect(encodeCheckpoint(played(400)).byteLength).toBeLessThan(LARGEST.host / 4);
    expect(encodeCheckpoint(played(1100)).byteLength).toBeLessThan(LARGEST.host / 2);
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
    ['no members', (h) => { h.members = null; }], ['too many', (h) => { h.members = Array(5).fill(h.members[0]); }], ['twice the same one', (h) => { h.members[1].token = 't1'; }],
    ['no token', (h) => { h.members[0].token = 5; }], ['a seat for two', (h) => { h.members[1].own = [0]; }], ['a seat that there is not', (h) => { h.members[1].own = [3]; }], ['seats that are none', (h) => { h.members[1].own = 'abc'; }],
    ['no numbers', (h) => { h.frame = 'x'; }], ['numbers below zero', (h) => { h.shopTicks = -5; }], ['somebody who never was away', (h) => { h.members[0].idle = null; }],
    ['a pause of nobody', (h) => { h.pause = { memberIdx: 9, pid: 0, left: null, open: 0 }; }], ['a pause without an end', (h) => { h.pause = { memberIdx: 0, pid: 0, left: 'x', open: 0 }; }],
    ['endless waves', (h) => { h.sim.toSpawn = 1e12; }], ['another version', (h) => { h.sim.version = 99; }], ['no players', (h) => { h.sim.players = []; }], ['chars that are none', (h) => { h.chars = 7; }],
  ];
  it.each(odd)('is refused as a whole otherwise: %s', (_, change) => { expect(decodeCheckpoint(changed(change), seed)).toBeNull(); });

  it('is refused if it is cut off or if anything in the lists of zombies is no number', () => {
    for (const size of [0, 4, 5, 200, good.length - 1]) expect(decodeCheckpoint(good.slice(0, size), seed), `${size}`).toBeNull();
    const size = new DataView(good.buffer).getUint32(1, true), first = 5 + size + 4 + 48 * 32 * 3, bad = good.slice();
    new DataView(bad.buffer).setFloat32(first, NaN, true); // the place of the first zombie
    expect(decodeCheckpoint(bad, seed)).toBeNull();
    const wall = good.slice();
    wall[5 + size + 4] = 7;
    expect(decodeCheckpoint(wall, seed)).toBeNull();
  });
});
