import { describe, expect, it } from 'vitest';
import { IDLE_SECONDS, Room, type Link, type Member } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint, readRoom } from '../../src/net/checkpoint';
import type { ServerMessage } from '../../src/net/protocol';

/** Everybody chooses a character and says that they are ready, over the server. What the pages do with it is in tests/e2e: controller, lobby, visit and phone. */
describe('Ready in the lobby', () => {
  type Seats = Extract<ServerMessage, { t: 'seats' }>;
  class Wire implements Link {
    backlog = 0;
    seats!: Seats;
    send(d: string | Uint8Array<ArrayBuffer>): void { const m = typeof d === 'string' ? (JSON.parse(d) as ServerMessage) : null; if (m?.t === 'seats') this.seats = m; }
  }
  /** The host with two players, a guest with one */
  function open() {
    const room = new Room(() => 3), wires = [new Wire(), new Wire()] as const;
    const a = room.join(wires[0], 'a', 2) as Member, b = room.join(wires[1], 'b', 1) as Member;
    return { room, a, b, wires };
  }
  const ready = (room: Room, m: Member, pid: number, on = true) => room.message(m, { t: 'ready', pid, on });
  const start = (room: Room, m: Member) => { room.message(m, { t: 'start' }); return !!room.sim; };
  const wait = (room: Room, seconds: number) => { for (let i = 0; i < seconds * 60; i++) room.tick(); };

  it('everybody sees who is, and nobody speaks for somebody else', () => {
    const { room, a, b, wires } = open();
    ready(room, a, 1); ready(room, a, 2); ready(room, b, 2);
    expect(wires.map((w) => w.seats.ready)).toEqual([[1, 2], [1, 2]]);
    ready(room, b, 2, false);
    expect(wires[0].seats.ready).toEqual([1]);
  });

  it('whoever does not lead begins once all are ready, the host without waiting', () => {
    const { room, a, b } = open();
    ready(room, b, 2); ready(room, a, 0);
    expect(start(room, b)).toBe(false);
    ready(room, a, 1);
    expect(start(room, b)).toBe(true);
    const other = open();
    expect(start(other.room, other.a)).toBe(true);
  });

  it('a character that somebody is ready with stays, until they take it back', () => {
    const { room, b, wires } = open(), choose = () => { room.message(b, { t: 'char', pid: 2, char: 'tank' }); return wires[1].seats.chars[2]; };
    ready(room, b, 2);
    expect(choose()).toBe('survivor');
    ready(room, b, 2, false);
    expect(choose()).toBe('tank');
  });

  it('nobody waits for whoever has lost the line, or whose controller is gone', () => {
    const { room, a, b } = open();
    ready(room, a, 0); ready(room, b, 2);
    room.message(a, { t: 'gone', pid: 1, on: true });
    expect(start(room, b)).toBe(true);
    const other = open();
    ready(other.room, other.b, 2);
    other.room.disconnect(other.a);
    expect(start(other.room, other.b)).toBe(true);
  });

  it('belongs to the person: whoever sits down where somebody was ready is not, and what the host changes takes it from nobody', () => {
    const { room, a, b, wires } = open();
    ready(room, a, 0); ready(room, b, 2);
    room.message(a, { t: 'settings', settings: { ...wires[0].seats.settings, difficulty: 'hard' } });
    expect(wires[0].seats.ready).toEqual([0, 2]);
    room.leave(b);
    const c = new Wire();
    room.join(c, 'c', 1);
    expect([c.seats.own, c.seats.ready]).toEqual([[2], [0]]);
  });

  it('the place of somebody who is away comes without it', () => {
    const { room, b } = open(), c = new Wire();
    ready(room, b, 2);
    room.join(new Wire(), 'd', 3);
    room.disconnect(b);
    room.join(c, 'c', 1);
    expect([c.seats.own, c.seats.ready]).toEqual([[2], []]);
  });

  it('after a run everybody chooses again, and nobody is ready', () => {
    const { room, a, wires } = open();
    ready(room, a, 0);
    start(room, a);
    room.message(a, { t: 'lobby', pid: 0 });
    expect(wires[1].seats).toMatchObject({ running: false, ready: [] });
  });

  it('does not keep a room alive: only pressing it is doing something, a controller that is gone is not', () => {
    const { room, a, b } = open();
    ready(room, a, 0);
    wait(room, IDLE_SECONDS + 1);
    expect([room.playing, room.unused]).toEqual([false, (IDLE_SECONDS + 1) * 60]);
    room.message(b, { t: 'gone', pid: 2, on: true });
    expect([room.playing, room.unused > 0]).toEqual([false, true]);
    ready(room, b, 2);
    expect([room.playing, room.unused]).toEqual([true, 0]);
  });

  it('goes along when somebody else computes, and only for people who sit there', () => {
    const { room, a, b } = open();
    ready(room, b, 2);
    room.message(a, { t: 'gone', pid: 1, on: true });
    const again = decodeCheckpoint(encodeCheckpoint(room), () => 1)!, wire = new Wire();
    again.resume(wire, 'b');
    expect(wire.seats).toMatchObject({ ready: [2], gone: [1] });
    const saved = JSON.parse(JSON.stringify(room.saveHeader(null))) as Record<string, unknown>;
    expect(readRoom(saved)).not.toBeNull();
    for (const ready of [null, 2, [5], [2, 2], ['2'], Array(9999).fill(0)]) expect(readRoom({ ...saved, ready }), JSON.stringify(ready)?.slice(0, 20)).toBeNull();
    expect(readRoom({ ...saved, gone: [5] })).toBeNull();
  });
});
