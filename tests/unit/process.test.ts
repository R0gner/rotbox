/** The server as it runs online: the built file as a process of its own. */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { roomOf } from '../../src/net/client';
import { visitor, type Visitor } from './visitor';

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

type Into = Parameters<typeof visitor>[1];
const enter = (into: Into = { create: true }, more: Parameters<typeof visitor>[2] = {}) => visitor(at, into, { build, ...more });
const has = (c: Visitor, t: string) => c.got.some((m) => m.t === t);
const errors = (c: Visitor) => c.got.flatMap((m) => (m.t === 'error' ? [m.code] : []));

const ODD: unknown[] = [null, true, -1, 1e308, 1.5, '', 'x', [], [[]], {}, { toString: 1, valueOf: 1 }, { toString: null }, [{ toString: 1, valueOf: 1 }], { length: 3 }, { name: { toString: 1, valueOf: 1 }, device: [] }, { mode: {}, rounds: [], bots: [null, 1, { char: {}, skill: [] }] }];
const FIELDS = {
  add: ['char', 'profile'], profile: ['pid', 'profile'], char: ['pid', 'char'], settings: ['settings'], drop: ['pid'], start: [], goOn: [], lobby: ['pid'],
  visit: ['visit', 'seats', 'group', 'settings'], aside: [],
  buy: ['pid', 'index', 'slot'], lock: ['pid', 'index', 'on'], heal: ['pid'], reroll: ['pid'], ready: ['pid', 'on'], pause: ['pid', 'on'], continue: ['pid'],
};

test('whatever is in a message, the server and the games of others go on', async () => {
  const other = enter();
  await until(() => has(other, 'here'));
  other.say({ t: 'start' });
  await until(() => other.snapshots > 0);

  // First what a device says when it comes, then everything inside of a room
  const hellos: unknown[] = [...ODD, ...['players', 'chars', 'profiles', 'visit', 'seats', 'group', 'settings'].flatMap((f) => ODD.map((v) => ({ players: 1, [f]: v })))];
  for (let i = 0; i < hellos.length; i += 10) {
    const some = hellos.slice(i, i + 10).map((hello) => enter({ create: true }, { hello }));
    await until(() => some.every((c) => c.got.length > 0 || c.ended));
    for (const c of some) c.leave();
  }
  const sent = Object.entries(FIELDS).flatMap(([t, fields]) => fields.flatMap((f) => ODD.map((v) => ({ t, pid: 0, index: 0, [f]: v }))));
  const inside = enter({ create: true }, { hello: { players: 2 } });
  await until(() => has(inside, 'here'));
  for (const running of [false, true]) {
    if (running) { inside.say({ t: 'start' }); await until(() => inside.snapshots > 0); }
    for (const m of [...ODD, ...ODD.map((t) => ({ t })), ...sent]) { inside.say(m); await sleep(8); }
    for (const bytes of [[], [1], [1, 0, 0, 0, 200], Array.from({ length: 2000 }, () => 255)]) inside.session.send(new Uint8Array(bytes), 'quick');
  }
  const before = other.snapshots;
  await until(() => other.snapshots > before + 5);
  expect([child.exitCode, other.ended, inside.ended, said]).toEqual([null, '', '', '']);
  for (const c of [other, inside]) c.leave();
  await until(async () => (await open()) === 0);
}, 60_000);

test('a lost line is no leaving: the place is kept, and comes back with everything', async () => {
  const before = await open(), host = enter(), guest = enter({ create: true });
  await until(() => has(host, 'here'));
  host.say({ t: 'start' });
  await until(() => host.snapshots > 0);
  const { code, token } = host.session;
  host.cut();
  await sleep(200);
  const again = enter({ token });
  await until(() => again.snapshots > 0);
  expect(again.got.filter((m) => m.t === 'here')).toEqual([{ t: 'here', asked: 0, back: true }]);
  expect(again.session.code).toBe(code);
  for (const c of [again, guest]) c.leave();
  await until(async () => (await open()) === before);
  const late = enter({ token });
  await until(() => late.ended);
  expect(late.ended).toBe('lost');
}, 30_000);

test('a visit out of the lobby opens a room without a code that anybody could type, and does not hold up a new version', async () => {
  const before = await open(), { playing } = (await health())!, secret = 'a-long-random-visit';
  const visit = (id: string) => ({ visit: secret, seats: [{ id, key: `key-${id}`, char: 'medic', profile: { name: id, device: 'touch' } }], group: { revision: 1, host: 'a', people: ['a', 'b'] }, settings: {} });
  const into = { name: roomOf(secret) }, a = enter(into, { hello: visit('a') });
  await until(() => has(a, 'seats'));
  const friend = enter(into, { hello: visit('b') });
  await until(() => friend.got.some((m) => m.t === 'seats' && m.people?.join() === 'a,b,,,,'));
  expect([await open(), (await health())!.playing, a.session.computes, a.session.code]).toEqual([before + 1, playing, 'server', '']);
  const old = enter(into, { hello: visit('b'), build: 'older' }), guess = enter({ code: secret.slice(0, 4) });
  await until(() => old.ended && guess.ended);
  expect([old.ended, guess.ended]).toEqual(['version', 'notFound']);
  // Somebody else with the same person
  const thief = enter(into, { hello: { ...visit('a'), seats: [{ ...visit('a').seats[0], key: 'guessed' }] } });
  await until(() => errors(thief).length > 0);
  expect(errors(thief)).toEqual(['taken']);
  friend.say({ t: 'start' });
  await until(async () => (await health())!.playing === playing + 1);
  for (const c of [a, friend, thief]) c.leave();
  await until(async () => (await open()) === before, 3);
}, 30_000);
