/** Rotbox game server: rooms with a four-letter code over WebSocket, plus a health page. No database, no accounts. */
import { randomBytes, randomInt } from 'node:crypto';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { CODE_ALPHABET, CODE_LENGTH, MAX_PLAYERS, normalizeCode, readVisit, type ClientMessage, type ErrorCode } from '../src/net/protocol';
import { guarded } from './guard';
import { Guests } from './guests';
import { Owners, WrongCodes, household, limited } from './limits';
import { PAUSE_SECONDS, Room, type Link, type Member } from './room';

declare const __BUILD__: string;

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
/** Path of a Unix socket to use instead of a port. The server then needs no network at all. */
const SOCKET = process.env.SOCKET ?? '';
/** Comma separated list of allowed page origins. Empty allows all, meant for development. */
const ORIGINS = (process.env.ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 20;
/** Tests shorten it */
const PAUSE = Math.min(255, Number(process.env.PAUSE_SECONDS) || PAUSE_SECONDS);
const MAX_PER_ADDRESS = 12;
const MAX_CONNECTIONS = 150;

/** By code. A room of a visit stands under a name that nobody can type, because it has no code. */
const rooms = new Map<string, Room>();
const perAddress = new Map<string, number>();
const owners = new Owners(rooms), wrong = new WrongCodes();
const started = Date.now();
let load = 0;

const http = createServer((req, res) => {
  if (req.url !== '/healthz') { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  // The home server only starts a new version while playing is 0
  const playing = [...rooms.values()].filter((r) => r.playing).length;
  res.end(JSON.stringify({ ok: true, build: __BUILD__, playing, rooms: rooms.size, connections: wss.clients.size, tickMs: Number(load.toFixed(2)), uptime: Math.round((Date.now() - started) / 1000) }));
});

const wss = new WebSocketServer({
  server: http, path: '/ws', maxPayload: 4096, perMessageDeflate: false,
  verifyClient: ({ origin }: { origin: string }) => !ORIGINS.length || ORIGINS.includes(origin),
});

function newCode(): string {
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    if (!rooms.has(code)) return code;
  }
}

// Everything in a message comes from outside, whatever its type says
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const seats = (v: unknown): number => (typeof v === 'number' && v >= 1 ? Math.min(MAX_PLAYERS, Math.floor(v)) : 1);

const alive = new WeakSet<WebSocket>();

wss.on('connection', (ws, req) => {
  // Caddy replaces this header with the real address, clients cannot fake it there
  const address = household(String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0]!.trim()), owner = limited(address);
  const open = (perAddress.get(address) ?? 0) + 1;
  perAddress.set(address, open);

  const link: Link = { send: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); }, get backlog() { return ws.bufferedAmount; } };
  let room: Room | null = null, member: Member | null = null;
  /** The visit this page belongs to. One page, one visit. */
  let visiting = '';
  let budget = 300, refilled = Date.now();
  const fail = (code: ErrorCode) => link.send(JSON.stringify({ t: 'error', code }));

  ws.on('close', () => {
    const n = (perAddress.get(address) ?? 1) - 1;
    if (n > 0) perAddress.set(address, n); else perAddress.delete(address);
    // A resumed session may already be using a newer connection
    guarded(() => { if (room && member?.link === link) room.disconnect(member); }, () => undefined);
  });
  ws.on('error', () => ws.terminate());
  if (open > MAX_PER_ADDRESS || wss.clients.size > MAX_CONNECTIONS) { fail('busy'); ws.close(); return; }
  alive.add(ws);
  ws.on('pong', () => alive.add(ws));

  ws.on('message', (data, binary) => {
    if (ws.readyState === ws.OPEN) guarded(() => receive(data as Buffer, binary), () => ws.close(1011));
  });

  /** null: there is no room for another one */
  function openRoom(name: string, make: () => Room): Room | null {
    if (!owners.room(owner) || rooms.size >= MAX_ROOMS) return null;
    const made = make();
    rooms.set(name, made);
    owners.add(owner, made);
    return made;
  }
  const seed = () => randomInt(2 ** 31), token = () => randomBytes(16).toString('hex');

  /** The first device that brings a visit opens a room for it. Whoever has its long id belongs to the group. */
  function visit(msg: { build: unknown }): void {
    if (msg.build !== __BUILD__) { fail('version'); return; }
    const hello = readVisit(msg), name = `visit ${hello?.visit}`;
    if (!hello || (visiting ? visiting !== name : !!room)) return;
    visiting = name;
    const target = rooms.get(name) ?? openRoom(name, () => new Room('', seed, PAUSE, new Guests()));
    const arrived = target?.arrive(link, token(), member, hello) ?? 'busy';
    if (typeof arrived === 'string') { fail(arrived); return; }
    room = target;
    member = arrived;
  }

  function receive(bytes: Buffer, binary: boolean): void {
    // 60 inputs per second are normal, bursts after a hiccup are fine
    const now = Date.now();
    budget = Math.min(300, budget + (now - refilled) * 0.15);
    refilled = now;
    if (--budget < 0) { ws.close(1008, 'too many messages'); return; }

    if (member && member.link !== link) return; // late mail from before a reconnect
    if (binary) { if (room && member) room.input(member, bytes); return; }
    let msg: ClientMessage;
    try { msg = JSON.parse(bytes.toString()) as ClientMessage; } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'visit') { visit(msg); return; }
    if (msg.t === 'create' || msg.t === 'join' || msg.t === 'resume') {
      if (room || visiting) return;
      if (msg.build !== __BUILD__) { fail('version'); return; }
      if (msg.t === 'resume') {
        for (const r of rooms.values()) { member = r.resume(link, text(msg.token)); if (member) { room = r; return; } }
        fail('lost');
        return;
      }
      const count = seats(msg.players);
      let target: Room | null | undefined;
      if (msg.t === 'create') {
        const code = newCode();
        target = openRoom(code, () => new Room(code, seed, PAUSE));
        if (!target) { fail('busy'); return; }
      } else {
        if (wrong.tooMany(owner, now)) { fail('busy'); return; }
        const code = normalizeCode(text(msg.code));
        target = rooms.get(code);
        if (!target) { wrong.add(owner, code, now); fail('notFound'); return; }
      }
      const joined = target.join(link, token(), count, list(msg.chars), list(msg.profiles));
      if (joined === 'full') { fail('full'); return; }
      room = target;
      member = joined;
      return;
    }
    if (!room || !member) return;
    room.message(member, msg);
    if (msg.t === 'leave') { room = null; member = null; }
  }
});

// Drop dead connections, e.g. after a change of network
const heartbeat = setInterval(() => {
  wrong.tidy(Date.now());
  for (const ws of wss.clients) {
    if (!alive.has(ws)) { ws.terminate(); continue; }
    alive.delete(ws);
    ws.ping();
  }
}, 10_000);

const STEP = 1000 / 60;
let next = performance.now();
const loop = setInterval(() => {
  const now = performance.now();
  if (now - next > 250) next = now - STEP; // do not try to catch up after a long pause
  while (next <= now) {
    next += STEP;
    const t0 = performance.now();
    for (const [code, room] of rooms) {
      try { room.tick(); } catch (e) {
        console.error(`room ${room.code || 'of a visit'} crashed`, e); // the name of a visit is a secret
        for (const m of room.members) m.link?.send(JSON.stringify({ t: 'error', code: 'closed' }));
        rooms.delete(code);
        continue;
      }
      if (room.dead) rooms.delete(code);
    }
    load += (performance.now() - t0 - load) * 0.02;
  }
}, 4);

function stop(): void {
  clearInterval(loop);
  clearInterval(heartbeat);
  for (const ws of wss.clients) { ws.send(JSON.stringify({ t: 'error', code: 'closed' })); ws.close(1001); }
  setTimeout(() => process.exit(0), 200);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

const ready = () => console.log(`Rotbox server ${__BUILD__} listening on ${SOCKET || `${HOST}:${PORT}`}`);
if (SOCKET) {
  rmSync(SOCKET, { force: true }); // left over from the last run
  http.listen(SOCKET, ready);
} else http.listen(PORT, HOST, ready);
