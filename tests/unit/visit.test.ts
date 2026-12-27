/** Rooms for a visit out of the lobby of Couchgames: places belong to people, whatever their devices do. */
import { describe, expect, it } from 'vitest';
import { problemsOfResult } from 'couchgames-sdk';
import { Guests } from '../../server/guests';
import { GRACE_SECONDS, Room, type Link, type Member } from '../../server/room';
import { PLAYER_CSS, paint, readable } from '../../src/colors';
import { NetGame, type SocketHandlers } from '../../src/net/client';
import { readVisit, type ClientMessage, type ServerMessage, type Visit } from '../../src/net/protocol';
import { resultOf } from '../../src/result';
import { Sim } from '../../src/sim/sim';

/* eslint-disable @typescript-eslint/no-explicit-any */
const settings = { mode: 'waves', rounds: 5, friendlyFire: false, bots: [] };
/** What a device says: who sits there, and the group as it knows it */
const hello = (seats: string, revision: number, people: string, more: object = {}): Visit =>
  readVisit({ visit: 'a-long-secret', seats: [...seats].map((id) => ({ id, key: `key of ${id}`, char: 'medic', profile: { name: id, device: 'pad', color: '#2366ff' } })), group: { revision, host: people[0] ?? '', people: [...people] }, settings, ...more })!;

class Device {
  got: ServerMessage[] = [];
  member: Member | null = null;
  error = '';
  readonly link: Link = { backlog: 0, send: (d) => { if (typeof d === 'string') this.got.push(JSON.parse(d) as ServerMessage); } };
  constructor(readonly room: Room, readonly token = Math.random().toString()) {}
  says(visit: Visit): this {
    const r = this.room.arrive(this.link, this.token, this.member, visit);
    if (typeof r === 'string') this.error = r; else { this.error = ''; this.member = r; }
    return this;
  }
  get seats() { return this.got.filter((m) => m.t === 'seats').at(-1)!; }
  /** The people of the room by player id, as this device sees them */
  get people() { return (this.seats.people ?? []).map((p) => p ?? '-').join(''); }
}
const open = () => new Room('', () => 7, 60, new Guests());
const wait = (room: Room, seconds: number) => { for (let i = 0; i < seconds * 60; i++) room.tick(); };

describe('A visit', () => {
  it('opens a room, and everybody has their place, name and colour', () => {
    const room = open(), a = new Device(room).says(hello('ab', 1, 'abc')), c = new Device(room).says(hello('c', 1, 'abc'));
    expect([a.people, a.seats.own, c.seats.own]).toEqual(['abc-', [0, 1], [2]]);
    expect(c.seats.profiles[1]).toEqual({ name: 'b', device: 'pad', color: '#2366ff' });
    expect([a.seats.host, c.seats.host]).toEqual([true, false]);
  });
  it('does not count as playing while it only stands open, whatever its pages say by themselves', () => {
    const room = open(), a = new Device(room).says(hello('a', 1, 'ab'));
    new Device(room).says(hello('b', 1, 'ab'));
    a.says(hello('a', 2, 'ab'));
    room.disconnect(a.member!);
    a.member = null;
    a.says(hello('a', 3, 'ab'));
    expect(room.playing).toBe(false);
    room.message(a.member!, { t: 'char', pid: a.member!.own[0]!, char: 'medic' });
    expect(room.playing).toBe(true);
  });
  it('a place belongs to the first key that came with the person', () => {
    const room = open(), a = new Device(room).says(hello('a', 1, 'ab')), thief = hello('a', 9, 'a');
    thief.seats[0]!.key = 'guessed';
    expect(new Device(room).says(thief).error).toBe('taken');
    expect(room.members).toEqual([a.member]);
  });
  it('one of two goes on at another device and takes the place along, in whatever order the devices say so', () => {
    for (const early of [true, false]) {
      const room = open(), laptop = new Device(room).says(hello('ab', 1, 'ab')), phone = new Device(room);
      room.message(laptop.member!, { t: 'start' });
      const p = room.sim!.players[1]!;
      if (early) laptop.says(hello('a', 2, 'ab'));
      phone.says(hello('b', 2, 'ab'));
      laptop.says(hello('a', 2, 'ab'));
      expect([laptop.member!.own, phone.member!.own, room.members.length]).toEqual([[0], [1], 2]);
      expect([room.sim!.players[1], p.gone]).toEqual([p, false]);
    }
  });
  it('the page is loaded again while the old line still seems to be fine: the old one is told, the place stays', () => {
    const room = open(), old = new Device(room).says(hello('a', 1, 'a')), again = new Device(room).says(hello('a', 1, 'a'));
    expect(old.got.at(-1)).toEqual({ t: 'error', code: 'moved' });
    expect(old.member!.link).toBeNull();
    expect([again.member!.own, room.members.length, room.playing]).toEqual([[0], 1, false]);
  });
  it('whoever leaves the group is out at once, whoever only loses the line has some time', () => {
    const room = open(), a = new Device(room).says(hello('a', 1, 'abc')), b = new Device(room).says(hello('b', 1, 'abc')), c = new Device(room).says(hello('c', 1, 'abc'));
    room.message(a.member!, { t: 'start' });
    room.disconnect(b.member!);
    room.disconnect(c.member!);
    a.says(hello('a', 2, 'ac'));
    expect([a.people, room.sim!.players.map((p) => p.gone)]).toEqual(['a-c-', [false, true, false]]);
    wait(room, GRACE_SECONDS - 1);
    expect(a.people).toBe('a-c-');
    wait(room, 2);
    expect(a.people).toBe('a---');
  });
  it('keeps the places of those who are away also before the start and into the run', () => {
    const room = open(), a = new Device(room).says(hello('a', 1, 'ab')), b = new Device(room).says(hello('b', 1, 'ab'));
    room.disconnect(b.member!);
    room.message(a.member!, { t: 'start' });
    expect([a.people, room.sim!.players.length]).toEqual(['ab--', 2]);
    expect(new Device(room).says(hello('b', 1, 'ab')).member!.own).toEqual([1]);
  });
  it('is full for the fifth, until the news arrives that somebody has left', () => {
    const room = open(), a = new Device(room).says(hello('ab', 1, 'abcd'));
    new Device(room).says(hello('cd', 1, 'abcd'));
    const e = new Device(room).says(hello('e', 3, 'abce'));
    expect(e.error).toBe('full');
    a.says(hello('ab', 3, 'abce'));
    expect(e.says(hello('e', 3, 'abce')).member!.own).toHaveLength(1);
    expect([...a.people].sort().join('')).toBe('abce');
  });
  it('an old list brings nobody back, and a stranger does not throw anybody out', () => {
    const room = open(), a = new Device(room).says(hello('a', 5, 'a'));
    expect(new Device(room).says(hello('b', 4, 'ab')).error).toBe('lost');
    new Device(room).says(hello('x', 99, 'x'));
    expect(a.people[0]).toBe('a');
  });
  it('the host of the lobby decides, the next one while they are gone, and their settings count until somebody changes them', () => {
    const room = open(), b = new Device(room).says(hello('b', 1, 'ab', { settings: { ...settings, rounds: 3 } }));
    expect([b.seats.host, b.seats.settings.rounds]).toEqual([true, 3]);
    const a = new Device(room).says(hello('a', 1, 'ab', { settings: { ...settings, mode: 'arena' } }));
    expect([a.seats.host, b.seats.host, b.seats.settings.mode]).toEqual([true, false, 'arena']);
    room.disconnect(a.member!);
    expect(b.seats.host).toBe(true);
    room.message(b.member!, { t: 'settings', settings: { ...b.seats.settings, mode: 'waves' } });
    a.member = null;
    expect(a.says(hello('a', 1, 'ab', { settings: { ...settings, mode: 'arena' } })).seats).toMatchObject({ host: true, settings: { mode: 'waves' } });
  });
  it('nobody gives themselves a second place or another name', () => {
    const room = open(), a = new Device(room).says(hello('a', 1, 'a'));
    for (const m of [{ t: 'add' }, { t: 'drop', pid: 0 }, { t: 'profile', pid: 0, profile: { name: 'x', device: null } }] as ClientMessage[]) room.message(a.member!, m);
    expect([a.people, a.seats.profiles[0]!.name]).toEqual(['a---', 'a']);
  });
  it('takes nothing that no page of ours says', () => {
    const good = hello('a', 1, 'a');
    for (const wrong of [{ visit: '' }, { visit: 'short' }, { seats: [] }, { seats: [good.seats[0], good.seats[0]] }, { seats: [{ id: 'a' }] }, { group: null }, { group: { revision: '1', host: 'a', people: [] } }, { group: { revision: 1, host: 'a', people: [{}] } }])
      expect(readVisit({ ...good, ...wrong }), JSON.stringify(wrong)).toBeNull();
    expect(readVisit({ ...good, seats: [{ ...good.seats[0], profile: { name: 'a', color: 'red;' } }] })!.seats[0]!.profile).toEqual({ name: 'a', device: null });
  });
});

describe('The page of a visit', () => {
  /** A line that the test holds in its hands */
  function page() {
    const lines: { h: SocketHandlers; sent: any[]; closed: boolean }[] = [], later: (() => void)[] = [], log: string[] = [];
    let who: string | null = 'a';
    const net = new NetGame((h) => { const l = { h, sent: [] as any[], closed: false }; lines.push(l); return { send: (d) => { l.sent.push(JSON.parse(String(d))); }, close: () => { l.closed = true; } }; }, 'b',
      { seats: () => {}, run: () => log.push('run'), lobby: (lost) => log.push(`lobby ${lost}`), notice: () => {}, status: (s) => log.push(s), end: (c) => log.push(`end ${c}`) }, () => 5000, (fn) => { later.push(fn); });
    net.visit(() => who && { t: 'visit', build: 'b', ...hello(who, 1, 'ab') });
    const say = (m: object) => lines.at(-1)!.h.message(JSON.stringify(m));
    return { net, lines, log, say, sits: (w: string | null) => { who = w; net.tell(); }, pass: () => { for (const fn of later.splice(0)) fn(); }, enter: () => { lines.at(-1)!.h.open(); say({ t: 'room', code: '', token: 't' }); } };
  }
  it('tries for as long as it is open, and says who it is each time', () => {
    const p = page();
    for (let i = 1; i < 200; i++) { p.lines.at(-1)!.h.close(); p.pass(); expect(p.lines).toHaveLength(i + 1); }
    p.enter();
    expect(p.lines.at(-1)!.sent[0]).toMatchObject({ t: 'visit', visit: 'a-long-secret' });
    expect(p.log).toEqual(['reconnecting', 'connected']);
  });
  it('waits for a place, but whoever is in already goes on', () => {
    const p = page();
    p.lines[0]!.h.open();
    p.say({ t: 'error', code: 'full' });
    expect([p.log.at(-1), p.lines[0]!.closed]).toEqual(['full', true]);
    p.pass();
    p.enter();
    p.say({ t: 'error', code: 'full' });
    expect(p.lines).toHaveLength(2);
    expect(p.lines[1]!.closed).toBe(false);
    p.pass();
    expect(p.lines[1]!.sent).toHaveLength(2);
  });
  it('hangs up while nobody sits there, and comes back with the next one', () => {
    const p = page();
    p.enter();
    p.sits(null);
    expect(p.lines[0]!.closed).toBe(true);
    p.sits('b');
    expect(p.lines).toHaveLength(2);
  });
  it('gives up when it would take a place away', () => {
    const p = page();
    p.enter();
    p.say({ t: 'error', code: 'moved' });
    p.pass();
    expect([p.log.at(-1), p.lines.length]).toEqual(['end moved', 1]);
  });
  it('replaces a silent line in a running visit and ignores moved on the old one', () => {
    let clock = 5000;
    const lines: { h: SocketHandlers; sent: any[]; closed: boolean }[] = [], later: (() => void)[] = [], log: string[] = [];
    const net = new NetGame((h) => { const l = { h, sent: [] as any[], closed: false }; lines.push(l); return { send: (d) => { l.sent.push(JSON.parse(String(d))); }, close: () => { l.closed = true; } }; }, 'b',
      { seats: () => {}, run: () => log.push('run'), lobby: () => {}, notice: () => {}, status: (s) => log.push(s), end: (c) => log.push(`end ${c}`) }, () => clock, (fn) => { later.push(fn); });
    net.visit(() => ({ t: 'visit', build: 'b', ...hello('a', 1, 'ab') }));
    lines[0]!.h.open();
    lines[0]!.h.message(JSON.stringify({ t: 'room', code: '', token: 't1' }));
    lines[0]!.h.message(JSON.stringify({ t: 'run', match: 'm', seed: 1, count: 1, mode: 'waves', rounds: 0, friendlyFire: false, coins: [] }));
    clock += 1600; net.watch();
    expect(log.at(-1)).toBe('stalled');
    // Coming back online replaces the silent socket at once
    net.setOnline(true);
    expect([lines.length, lines[0]!.closed, log.at(-1)]).toEqual([2, true, 'reconnecting']);
    // The server sends moved to the old socket when the new one takes the place: the page ignores it
    lines[0]!.h.message(JSON.stringify({ t: 'error', code: 'moved' }));
    lines[1]!.h.open();
    lines[1]!.h.message(JSON.stringify({ t: 'room', code: '', token: 't2' }));
    expect([log.at(-1), lines[1]!.sent[0].t]).toEqual(['connected', 'visit']);
    expect(log).not.toContain('end moved');
  });
});

describe('Results for the evening', () => {
  const over = (n: number, wave: number, setup: object = {}, phase = 'over') => Object.assign(new Sim(1, n, setup), { wave, phase });
  it('waves: the same points for all, and only the goal is won', () => {
    const lost = resultOf(over(3, 12), 'm', ['a', 'b', null, null]);
    expect(lost).toEqual({ match: 'm', together: true, rounds: 12, points: { a: 600, b: 600 }, winners: [] });
    const won = resultOf(over(2, 40, {}, 'goal'), 'm', ['a', 'b']);
    expect(won!.winners).toEqual(['a', 'b']);
    for (const r of [lost, won]) expect(problemsOfResult(r as any)).toEqual([]);
    expect(resultOf(over(2, 3, {}, 'wave'), 'm', ['a', 'b'])).toBeNull();
  });
  it.each([[2, [2, 1]], [3, [3, 1, 1]], [4, [3, 0, 1, 1]]])('arena with %i: somebody average has half of the points', (n, wins) => {
    const rounds = wins.reduce((a, b) => a + b), sim = over(n, rounds, { mode: 'arena', rounds: 3 }), ids = ['a', 'b', 'c', 'd'].slice(0, n);
    sim.arena!.wins = wins;
    const r = resultOf(sim, 'm', ids)!, sum = Object.values(r.points).reduce((x, y) => x + y);
    expect(problemsOfResult(r as any)).toEqual([]);
    expect(r).toMatchObject({ together: false, rounds, winners: ['a'] });
    expect(Math.abs(sum / n - 50 * rounds)).toBeLessThan(1);
  });
  it('arena: a bot can win, and what ended because the others left has no result', () => {
    const sim = over(3, 3, { mode: 'arena', rounds: 3 });
    sim.arena!.wins = [1, 0, 2];
    const r = resultOf(sim, 'm', ['a', 'b', null]);
    expect([r!.winners, problemsOfResult(r as any)]).toEqual([[], []]);
    sim.wave = 2;
    expect(resultOf(sim, 'm', ['a', 'b', null])).toBeNull();
  });
});

describe('Colours from the lobby', () => {
  const LOBBY = ['#e20018', '#2366ff', '#0e8441', '#232631', '#510096', '#d105ac', '#005c71', '#822a38'];
  it('can be read on a dark card and stay different', () => {
    const all = LOBBY.map(readable), bright = (c: string) => Math.max(...[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    expect(new Set(all).size).toBe(all.length);
    for (const c of all) expect(bright(c), c).toBeGreaterThan(140);
    expect(readable('#4aa8ff')).toBe('#4aa8ff');
    expect(readable('#000000')).toMatch(/^#[\da-f]{6}$/);
  });
  it('bots get one that nobody has', () => {
    for (const c of LOBBY) { paint([c]); expect(new Set(PLAYER_CSS).size, c).toBe(4); }
    paint([]);
    expect(PLAYER_CSS[0]).toBe('#4aa8ff');
  });
});
