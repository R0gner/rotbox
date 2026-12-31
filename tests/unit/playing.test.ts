import { mkdtempSync, rmSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { GRACE_SECONDS, IDLE_SECONDS, LOBBY_SECONDS, Room, type Link, type Member } from '../../server/room';
import { encodeInput } from '../../src/net/protocol';
import { BTN_PRIMARY, type PlayerInput } from '../../src/sim/sim';

import { visitor } from './visitor';

/** A new version may only go online while no room is playing */
describe('Room.playing', () => {
  const link = (): Link => ({ backlog: 0, send: () => {} });
  const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
  const wait = (room: Room, seconds: number) => { for (let i = 0; i < seconds * 60; i++) room.tick(); };
  const open = (): [Room, Member] => { const room = new Room(() => 1); return [room, room.join(link(), 'a', 1) as Member]; };
  /** Too long ago to count, without calculating all of it */
  const forget = (m: Member) => { m.idle = IDLE_SECONDS * 60 + 1; };
  let seq = 0;
  const sender = (room: Room, m: Member) => (input: Partial<PlayerInput> = {}) => room.input(m, encodeInput(++seq, [{ ...idle, ...input }]));

  it('a lobby counts until nobody has done anything in it for 15 minutes', () => {
    const [room, m] = open();
    wait(room, IDLE_SECONDS);
    expect(room.playing).toBe(true);
    wait(room, 1);
    expect(room.playing).toBe(false);
    room.message(m, { t: 'char', pid: 0, char: 'medic' });
    expect(room.playing).toBe(true);
  });

  it('nobody in the room: nobody is playing', () => {
    expect(new Room(() => 1).playing).toBe(false);
    const [room, m] = open();
    room.leave(m);
    expect(room.playing).toBe(false);
  });

  it('moving and pressing count, what a forgotten page sends does not', () => {
    const [room, m] = open(), send = sender(room, m);
    room.message(m, { t: 'start' });
    const counts = (does: () => void) => { forget(m); does(); return room.playing; };
    expect(counts(() => send())).toBe(false);
    expect(counts(() => send({ ax: 1, ay: 0 }))).toBe(false);
    expect(counts(() => room.message(m, { t: 'pause', pid: 0, on: true }))).toBe(false);
    expect(counts(() => send({ mx: 1 }))).toBe(true);
    expect(counts(() => send({ mx: 1 }))).toBe(false); // something lies on the key
    expect(counts(() => send({ mx: 1, buttons: BTN_PRIMARY }))).toBe(true);
    expect(counts(() => send())).toBe(true); // let go
    for (const msg of [{ t: 'lock', pid: 0, index: 0, on: true }, { t: 'heal', pid: 0 }] as const) expect(counts(() => room.message(m, msg)), msg.t).toBe(true);
    expect(counts(() => room.message(m, { t: 'ready', pid: 0, on: true }))).toBe(true);
  });

  it('coming back by itself is nothing that somebody does', () => {
    const [room, m] = open(), send = sender(room, m);
    room.message(m, { t: 'start' });
    send({ mx: 1 });
    forget(m);
    room.disconnect(m);
    expect(room.resume(link(), 'a')).toBe(m);
    send({ mx: 1 });
    expect(room.playing).toBe(false);
  });

  it('a game waits for whoever has lost the connection', () => {
    const [room, m] = open();
    room.message(m, { t: 'start' });
    sender(room, m)({ mx: 1 });
    room.disconnect(m);
    wait(room, GRACE_SECONDS * 2); // nobody is there, so the time stands still
    expect([room.members, room.playing]).toEqual([[m], true]);
  });

  it('a page that nobody has touched for long does not count when it is gone, but the game waits for it', () => {
    const [room, m] = open();
    room.message(m, { t: 'start' });
    sender(room, m)({ mx: 1 });
    forget(m);
    room.disconnect(m);
    expect(room.playing).toBe(false);
    expect(room.resume(link(), 'a')).toBe(m);
  });

  it('a pause of 14 minutes still counts', () => {
    const [room, a] = open(), b = room.join(link(), 'b', 1) as Member;
    room.message(a, { t: 'start' });
    for (const m of [a, b]) sender(room, m)({ mx: 1 });
    room.message(a, { t: 'pause', pid: 0, on: true });
    wait(room, 14 * 60);
    expect([room.playing, room.sim!.phase]).toEqual([true, 'wave']);
  });

  it('in the lobby a place waits as well: the page may only be loading again', () => {
    const [room, a] = open(), b = room.join(link(), 'b', 1) as Member;
    room.disconnect(b);
    wait(room, LOBBY_SECONDS - 1);
    // A friend with the code takes a place of their own
    const c = room.join(link(), 'c', 1) as Member;
    expect([c.own, room.resume(link(), 'b')?.own]).toEqual([[2], [1]]);
    room.disconnect(b);
    wait(room, LOBBY_SECONDS + 1);
    expect(room.members).toEqual([a, c]);
  });

  it('whoever is away from the lobby when it starts is not in the run, and a full lobby gives their place away', () => {
    const [room, a] = open();
    room.disconnect(a);
    const b = room.join(link(), 'b', 3) as Member;
    room.message(b, { t: 'start' });
    expect([room.members, b.own, room.sim!.players.length]).toEqual([[b], [0, 1, 2], 3]);
    const [full, c] = open();
    full.disconnect(c);
    expect((full.join(link(), 'd', 6) as Member).own).toEqual([0, 1, 2, 3, 4, 5]);
    expect(full.resume(link(), 'a')).toBeNull();
  });

  it('one active person is enough, one who is away counts until a bot has taken over for good', () => {
    const [room, a] = open(), b = room.join(link(), 'b', 1) as Member;
    room.message(a, { t: 'start' });
    room.sim!.god = true;
    forget(a);
    expect(room.playing).toBe(true);
    room.disconnect(b);
    wait(room, GRACE_SECONDS - 1);
    expect(room.playing).toBe(true);
    wait(room, 2);
    expect([room.members, room.playing]).toEqual([[a], false]);
  });

  it('bots alone do not count', () => {
    const [room, m] = open();
    room.message(m, { t: 'settings', settings: { mode: 'waves', rounds: 3, friendlyFire: false, difficulty: 'medium', bots: [{ char: 'medic', skill: 'normal' }] } });
    room.message(m, { t: 'start' });
    expect(room.sim!.players).toHaveLength(2);
    forget(m);
    expect(room.playing).toBe(false);
  });
});

describe('/healthz', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rotbox-')), socket = join(folder, 's');
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  const health = () => new Promise<{ ok: boolean; playing: number; rooms: number; connections: number }>((done, failed) => {
    get({ socketPath: socket, path: '/healthz' }, (r) => { let s = ''; r.on('data', (d) => { s += d; }).on('end', () => done(JSON.parse(s))); }).on('error', failed);
  });

  it('says how many games are being played, not only who is connected', async () => {
    vi.stubEnv('SOCKET', socket);
    await import('../../server/index');
    await vi.waitFor(async () => expect(await health()).toMatchObject({ ok: true, playing: 0, connections: 0 }));
    const page = visitor(socket, { create: true });
    await vi.waitFor(async () => expect(await health()).toMatchObject({ playing: 1, rooms: 1, connections: 1 }));
    page.leave();
    await vi.waitFor(async () => expect(await health()).toMatchObject({ playing: 0, rooms: 0, connections: 0 }));
  });
});
