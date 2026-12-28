/** The server as it runs online: the built file as a process of its own. */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { guarded } from '../../server/guard';
import { LARGEST } from '../../server/hosted';
import { Room } from '../../server/room';
import { encodeCheckpoint } from '../../src/net/checkpoint';
import type { ServerMessage } from '../../src/net/protocol';

const folder = mkdtempSync(join(tmpdir(), 'rotbox-')), at = join(folder, 's.sock');
let child: ChildProcess, said = '', build = '';
const sleep = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });
const until = async (check: () => unknown, seconds = 10): Promise<void> => {
  for (let i = 0; i < seconds * 50 && !(await check()); i++) await sleep(20);
  expect(!!(await check())).toBe(true);
};
interface Health { build: string; playing: number; rooms: number }
const health = () => new Promise<Health | null>((done) => {
  get({ socketPath: at, path: '/healthz' }, (res) => {
    let body = '';
    res.on('data', (d) => { body += String(d); }).on('end', () => done(JSON.parse(body) as Health));
  }).on('error', () => done(null));
});

const open = async () => (await health())!.rooms;

beforeAll(async () => {
  await promisify(execFile)('npx', ['vite', 'build', '--ssr', 'server/index.ts', '--logLevel', 'error', '--outDir', folder]);
  child = spawn(process.execPath, [join(folder, 'server.mjs')], { env: { SOCKET: at }, stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr!.on('data', (d) => { said += String(d); });
  await until(async () => { build = (await health())?.build ?? ''; return build; });
}, 90_000);
afterAll(() => { child?.kill(); rmSync(folder, { recursive: true, force: true }); });

/** A connection. Every one comes from an address of its own, unless it says otherwise. */
let addresses = 0;
async function connect(address = `198.51.100.${++addresses}`) {
  const got: ServerMessage[] = [], ws = new WebSocket(`ws+unix:${at}:/ws`, { headers: { 'x-forwarded-for': address } });
  const c = { ws, got, snapshots: 0, closed: 0, say: (m: unknown) => ws.send(JSON.stringify(m)), has: (t: string) => got.some((m) => m.t === t) };
  ws.on('message', (data, binary) => { if (binary) c.snapshots++; else got.push(JSON.parse(String(data)) as ServerMessage); });
  ws.on('close', (code) => { c.closed = code; });
  ws.on('error', () => undefined);
  await until(() => c.closed || ws.readyState === WebSocket.OPEN);
  return c;
}

const leave = (c: Awaited<ReturnType<typeof connect>>) => { c.say({ t: 'leave' }); c.ws.close(); };

const ODD: unknown[] = [null, true, -1, 1e308, 1.5, '', 'x', [], [[]], {}, { toString: 1, valueOf: 1 }, { toString: null }, [{ toString: 1, valueOf: 1 }], { length: 3 }, { name: { toString: 1, valueOf: 1 }, device: [] }, { mode: {}, rounds: [], bots: [null, 1, { char: {}, skill: [] }] }];
const FIELDS = {
  create: ['players', 'chars', 'profiles', 'build'], join: ['code', 'players', 'chars', 'profiles', 'build'], resume: ['token', 'build'],
  add: ['char', 'profile'], profile: ['pid', 'profile'], char: ['pid', 'char'], settings: ['settings'], drop: ['pid'], start: [], goOn: [], lobby: ['pid'],
  visit: ['visit', 'build', 'seats', 'group', 'settings'],
  buy: ['pid', 'index', 'slot'], lock: ['pid', 'index', 'on'], heal: ['pid'], reroll: ['pid'], ready: ['pid', 'on'], pause: ['pid', 'on'], continue: ['pid'],
};

test('whatever is in a message, the server and the games of others go on', async () => {
  const other = await connect();
  other.say({ t: 'create', players: 1, build });
  await until(() => other.has('room'));
  other.say({ t: 'start' });
  await until(() => other.snapshots > 0);

  // First without a room, each on a connection of its own, then everything inside of one
  const sent: Record<string, unknown>[] = [];
  for (const [t, fields] of Object.entries(FIELDS)) for (const f of fields) for (const v of ODD) sent.push({ t, build, code: 'AAAA', token: 'x', players: 1, pid: 0, index: 0, [f]: v });
  const entering = sent.filter((m) => ['create', 'join', 'resume', 'visit'].includes(String(m.t)));
  for (const m of entering) {
    const c = await connect();
    c.say(m);
    // A visit that makes no sense gets no answer at all
    if (m.t === 'visit') await sleep(5); else await until(() => c.got.length > 0 || c.closed);
    c.say({ t: 'leave' });
    c.ws.close();
  }
  const inside = await connect();
  inside.say({ t: 'create', players: 2, build });
  await until(() => inside.has('room'));
  for (const running of [false, true]) {
    if (running) { inside.say({ t: 'start' }); await until(() => inside.snapshots > 0); }
    for (const m of [...ODD, ...ODD.map((t) => ({ t })), ...sent.filter((x) => !entering.includes(x))]) { inside.say(m); await sleep(8); }
    for (const bytes of [[], [1], [1, 0, 0, 0, 200], Array.from({ length: 2000 }, () => 255)]) inside.ws.send(new Uint8Array(bytes));
  }
  const before = other.snapshots;
  await until(() => other.snapshots > before + 5);
  expect([child.exitCode, other.closed, inside.closed, said]).toEqual([null, 0, 0, '']);
  [other, inside].forEach(leave);
  await until(async () => (await open()) === 0);
}, 60_000);

type Device = Awaited<ReturnType<typeof connect>>;
const errors = (c: Device) => c.got.flatMap((m) => (m.t === 'error' ? [m.code] : []));
const code = (c: Device) => c.got.flatMap((m) => (m.t === 'room' ? [m.code] : []))[0]!;

test('wrong codes count for the address, whatever connection they come from', async () => {
  const before = await open(), other = await connect(), home = '203.0.113.1';
  other.say({ t: 'create', players: 1, build });
  await until(() => other.has('room'));
  const letters = 'ABCDEFGHJK'.split('').filter((l) => !code(other).includes(l)), codes = letters.flatMap((a) => letters.map((b) => `${a}${b}${a}${b}`)).slice(0, 30);
  // The same one again and again is one
  for (const list of [Array<string>(20).fill(codes[0]!), codes.slice(1, 11), codes.slice(11, 21), codes.slice(21, 29)]) {
    const c = await connect(home);
    for (const x of list) c.say({ t: 'join', code: x, players: 1, build });
    await until(() => errors(c).length === list.length);
    expect(new Set(errors(c))).toEqual(new Set(['notFound']));
    c.ws.close();
  }
  const right = await connect(home), late = await connect(home), neighbour = await connect('203.0.113.2');
  right.say({ t: 'join', code: code(other), players: 1, build });
  await until(() => right.has('room'));
  late.say({ t: 'join', code: codes[29], players: 1, build });
  await until(() => late.got.length === 1);
  for (const c of [late, neighbour]) c.say({ t: 'join', code: code(other), players: 1, build });
  await until(() => errors(late).length === 2 && neighbour.has('room'));
  expect(errors(late)).toEqual(['notFound', 'busy']);
  [other, right, late, neighbour].forEach(leave);
  await until(async () => (await open()) === before);
}, 30_000);

test('one address has five rooms, and one is gone once the last one has left it', async () => {
  const before = await open(), home = '2001:db8:1:2::', all = await Promise.all(Array.from({ length: 6 }, (_, i) => connect(`${home}${i + 1}`))), other = await connect();
  for (const c of [...all, other]) { c.say({ t: 'create', players: 1, build }); await until(() => c.got.length > 0); }
  expect([...all, other].map((c) => errors(c).join())).toEqual(['', '', '', '', '', 'busy', '']);
  all[0]!.say({ t: 'start' });
  await until(() => all[0]!.snapshots > 0);
  leave(all[0]!);
  await until(async () => (await open()) === before + 5, 3);
  all[5]!.say({ t: 'create', players: 1, build });
  await until(() => all[5]!.has('room'));
  [...all, other].forEach(leave);
  await until(async () => (await open()) === before, 3);
  // A lost connection is no leaving: the code still works
  const host = await connect(), guest = await connect();
  host.say({ t: 'create', players: 1, build });
  await until(() => host.has('room'));
  host.ws.terminate();
  await sleep(500);
  guest.say({ t: 'join', code: code(host), players: 1, build });
  await until(() => guest.has('room'));
  leave(guest);
}, 30_000);

test('a visit out of the lobby opens a room with the same limits, without a code, and does not hold up a new version', async () => {
  const before = await open(), { playing } = (await health())!, home = '203.0.113.77', secret = (i: number) => `a-long-random-visit-${i}`;
  const visit = (i: number, id: string) => ({ t: 'visit', build, visit: secret(i), seats: [{ id, key: `key-${id}`, char: 'medic', profile: { name: id, device: 'touch' } }], group: { revision: 1, host: 'a', people: ['a', 'b'] }, settings: {} });
  const all = await Promise.all(Array.from({ length: 6 }, () => connect(home))), friend = await connect(), old = await connect();
  for (const [i, c] of all.entries()) { c.say(visit(i, 'a')); await until(() => c.got.length > 0); }
  expect(all.map((c) => errors(c).join())).toEqual(['', '', '', '', '', 'busy']);
  // From anywhere: the visit counts, not the address
  friend.say(visit(0, 'b'));
  await until(() => friend.got.some((m) => m.t === 'seats' && m.people?.join() === 'a,b,,'));
  expect([await open(), code(friend), (await health())!.playing]).toEqual([before + 5, '', playing]);
  old.say({ ...visit(0, 'b'), build: 'older' });
  await until(() => errors(old).length > 0);
  expect(errors(old)).toEqual(['version']);
  // Nobody comes in with a code, not even with the visit instead of one
  for (const c of ['', secret(0), `visit ${secret(0)}`]) old.say({ t: 'join', code: c, players: 1, build });
  await until(() => errors(old).length === 4);
  expect(errors(old).slice(1)).toEqual(['notFound', 'notFound', 'notFound']);
  friend.say({ t: 'start' });
  await until(async () => (await health())!.playing === playing + 1);
  [...all, friend, old].forEach(leave);
  await until(async () => (await open()) === before, 3);
}, 30_000);

/** A page that computes the room itself, without the page */
const hosting = async (address?: string) => { const c = await connect(address); c.say({ t: 'create', players: 1, build, hostScore: 100 }); await until(() => c.got.length > 0); return c; };
const told = (c: Device) => c.got.find((m) => (m.t as string) === 'host') as unknown as { code: string; token: string };
const state = ({ code: name, token }: { code: string; token: string }, change: (room: Room) => void = () => undefined) => { const room = new Room(name, () => 5); room.join({ backlog: 0, send: () => undefined }, token, 1); room.message(room.members[0]!, { t: 'start' }); change(room); return encodeCheckpoint(room); };

test('rooms that a page computes have the same limits, and whoever was in one comes back into it only while it is there', async () => {
  const home = '203.0.113.90', { playing } = (await health())!, all = [];
  for (let i = 0; i < 6; i++) all.push(await hosting(home));
  expect(all.map((c) => errors(c).join())).toEqual(['', '', '', '', '', 'busy']);
  expect((await health())!.playing).toBe(playing + 5);
  for (const c of all.slice(1)) c.ws.close();
  await until(async () => (await health())!.playing === playing + 1);
  // The page is gone, and the room goes on at the server
  const [host] = all as [Device], before = await open();
  host.ws.send(state(told(host)));
  await until(async () => (await health())!.playing === playing + 1);
  await sleep(100);
  host.ws.terminate();
  await until(async () => (await open()) === before + 1);
  const back = await connect(home);
  back.say({ t: 'resume', token: told(host).token, build });
  await until(() => back.snapshots > 0);
  leave(back);
  await until(async () => (await open()) === before);
  const late = await connect(home);
  late.say({ t: 'resume', token: told(host).token, build });
  await until(() => errors(late).length > 0);
  expect(errors(late)).toEqual(['lost']);
  late.ws.close();
}, 30_000);

test('a state of another room or one that makes no sense is not gone on with', async () => {
  const before = await open(), log = said;
  for (const bytes of [(c: Device) => state({ ...told(c), code: 'ZZZZ' }), () => new Uint8Array([12, 255, 255, 255, 255, 1]), (c: Device) => state(told(c)).slice(0, 900)]) {
    const c = await hosting(), friend = await connect();
    friend.say({ t: 'join', code: told(c).code, players: 1, build });
    await until(() => friend.got.length > 0);
    c.ws.send(bytes(c));
    await sleep(50);
    c.ws.terminate();
    await until(() => errors(friend).length > 0);
    expect(errors(friend)).toEqual(['closed']);
    friend.ws.close();
  }
  expect([await open(), said]).toEqual([before, log]);
}, 30_000);

test('only whoever computes a room may send much at once', async () => {
  const c = await connect(), host = await hosting(), guest = await connect();
  c.ws.send('x'.repeat(LARGEST.none + 1));
  guest.say({ t: 'join', code: told(host).code, players: 1, build });
  await until(() => guest.got.length > 0);
  guest.ws.send('x'.repeat(LARGEST.peer + 1));
  await until(() => c.closed && guest.closed);
  host.ws.send(new Uint8Array(LARGEST.host));
  await sleep(100);
  expect([c.closed, guest.closed, host.closed]).toEqual([1009, 1009, 0]);
  host.ws.send(new Uint8Array(LARGEST.host + 1));
  await until(() => host.closed);
  // This much is not even read. The line is cut at once, so the reason may not arrive any more.
  expect([1006, 1009]).toContain(host.closed);
}, 30_000);

test('an error ends the connection it belongs to, with one line in the log', () => {
  const lines: string[] = [];
  let ended = 0;
  guarded(() => undefined, () => { ended++; }, (l) => lines.push(l));
  expect([ended, lines]).toEqual([0, []]);
  guarded(() => { throw new Error('first\nsecond'); }, () => { ended++; }, (l) => lines.push(l));
  expect([ended, lines.length]).toEqual([1, 1]);
  expect(lines[0]).toMatch(/^connection ended: Error: first second [^\n]*$/);
});
