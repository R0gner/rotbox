/** Rotbox game server: rooms with a four-letter code over WebSocket, LAN host signaling/failover, and a health page. */
import { randomBytes, randomInt } from 'node:crypto';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { decodeCheckpoint, encodeCheckpoint, readCheckpointFlags } from '../src/net/checkpoint';
import { CODE_ALPHABET, CODE_LENGTH, MAX_PLAYERS, normalizeCode, readVisit, type ClientMessage, type ErrorCode } from '../src/net/protocol';
import { bytesToBase64, type SignalToClient, type SignalToServer } from '../src/net/signaling';
import { guarded } from './guard';
import { Guests } from './guests';
import { Claim, LARGEST, Tokens } from './hosted';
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
/** Lobby upgrade threshold: a joining device this much stronger takes over hosting before Start */
const UPGRADE_DELTA = 25;

interface HostedPeer {
  id: number;
  ws: WebSocket;
  token: string;
  players: number;
  chars: unknown[];
  profiles: unknown[];
  hostScore: number;
  fallback: boolean;
}

interface HostedRoom {
  code: string;
  hostWs: WebSocket;
  hostToken: string;
  hostScore: number;
  nextPeer: number;
  peers: Map<number, HostedPeer>;
  /** Opaque binary checkpoint stored without server-side parsing while the host is alive */
  checkpoint: Uint8Array | null;
  /** Of everybody who may come back */
  tokens: Tokens;
  playing: Claim;
  /** For Owners: without its host there is no such room */
  readonly connected: true;
  readonly emptyFor: 0;
  hasSim: boolean;
  yieldingTo: HostedPeer | null;
  yieldingToServer: boolean;
}

type ConnRole =
  | { kind: 'none' }
  | { kind: 'server'; room: Room; member: Member; link: Link; visiting: string }
  | { kind: 'host'; hr: HostedRoom }
  | { kind: 'peer'; hr: HostedRoom; peer: HostedPeer };

/** By code. A room of a visit stands under a name that nobody can type, because it has no code. */
const rooms = new Map<string, Room>();
const hosted = new Map<string, HostedRoom>();
const roles = new WeakMap<WebSocket, ConnRole>();
const perAddress = new Map<string, number>();
const owners = new Owners(rooms, hosted), wrong = new WrongCodes();
const started = Date.now();
let load = 0;

const sendJson = (ws: WebSocket, msg: SignalToClient | { t: 'error'; code: ErrorCode }): void => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
};

const http = createServer((req, res) => {
  if (req.url !== '/healthz') { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  // The home server only starts a new version while playing is 0
  const playing = [...rooms.values()].filter((r) => r.playing).length + [...hosted.values()].filter((h) => h.playing.counts(Date.now())).length;
  res.end(JSON.stringify({ ok: true, build: __BUILD__, playing, rooms: rooms.size, hosted: hosted.size, connections: wss.clients.size, tickMs: Number(load.toFixed(2)), uptime: Math.round((Date.now() - started) / 1000) }));
});

const wss = new WebSocketServer({
  server: http, path: '/ws', maxPayload: LARGEST.host, perMessageDeflate: false,
  verifyClient: ({ origin }: { origin: string }) => !ORIGINS.length || ORIGINS.includes(origin),
});

function newCode(): string {
  for (;;) {
    const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    if (!rooms.has(code) && !hosted.has(code)) return code;
  }
}

// Everything in a message comes from outside, whatever its type says
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const frame = (v: { text?: unknown; bin?: unknown }) => ({ ...(typeof v.text === 'string' && { text: v.text }), ...(typeof v.bin === 'string' && { bin: v.bin }) });
const seats = (v: unknown): number => (typeof v === 'number' && v >= 1 ? Math.min(MAX_PLAYERS, Math.floor(v)) : 1);
const seed = () => randomInt(2 ** 31);
const makeToken = () => randomBytes(16).toString('hex');

function restoreFromHosted(hr: HostedRoom, dropToken?: string): Room | null {
  const room = hr.checkpoint && decodeCheckpoint(hr.checkpoint, seed, PAUSE, dropToken);
  return room?.code === hr.code ? room : null;
}

/** Nobody can go on with it */
function closeHosted(hr: HostedRoom): void {
  hosted.delete(hr.code);
  for (const ws of [hr.hostWs, ...[...hr.peers.values()].map((p) => p.ws)]) { sendJson(ws, { t: 'error', code: 'closed' }); roles.set(ws, { kind: 'none' }); }
}

function bestHostPeer(hr: HostedRoom): HostedPeer | null {
  let winner: HostedPeer | null = null;
  for (const p of hr.peers.values()) {
    if (p.ws.readyState !== p.ws.OPEN || p.hostScore <= 0) continue;
    if (!winner || p.hostScore > winner.hostScore) winner = p;
  }
  return winner;
}

function wsLink(ws: WebSocket): Link {
  return { send: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); }, get backlog() { return ws.bufferedAmount; } };
}

function attachToServerRoom(ws: WebSocket, room: Room, token: string, players: number, chars: unknown[], profiles: unknown[]): void {
  if (ws.readyState !== ws.OPEN) return;
  sendJson(ws, { t: 'use-server' });
  const link = wsLink(ws);
  const resumed = room.resume(link, token);
  if (resumed) { roles.set(ws, { kind: 'server', room, member: resumed, link, visiting: '' }); return; }
  const joined = room.join(link, token, players, chars, profiles);
  if (joined === 'full') { sendJson(ws, { t: 'error', code: 'full' }); return; }
  roles.set(ws, { kind: 'server', room, member: joined, link, visiting: '' });
}

function moveHostedToServer(hr: HostedRoom, restored: Room, includeHost: boolean): void {
  hosted.delete(hr.code);
  if (!restored.sim && hr.peers.size === 0 && !includeHost) return;
  rooms.set(hr.code, restored);
  owners.pass(hr, restored);
  if (includeHost) attachToServerRoom(hr.hostWs, restored, hr.hostToken, 1, [], []);
  for (const p of hr.peers.values()) attachToServerRoom(p.ws, restored, p.token, p.players, p.chars, p.profiles);
}

function promotePeer(hr: HostedRoom, winner: HostedPeer, restored: Room, keepOldHostAsPeer: boolean): void {
  const oldHostWs = hr.hostWs, oldHostToken = hr.hostToken, oldHostScore = hr.hostScore;
  hr.peers.delete(winner.id);
  hr.hostWs = winner.ws;
  hr.hostToken = winner.token;
  hr.hostScore = winner.hostScore;
  hr.yieldingTo = null;
  hr.yieldingToServer = false;
  const bin = encodeCheckpoint(restored);
  hr.checkpoint = bin;
  hr.playing.say(restored.playing, Date.now());
  hr.hasSim = !!restored.sim;
  for (const m of restored.members) hr.tokens.add(m.token);
  roles.set(winner.ws, { kind: 'host', hr });

  if (keepOldHostAsPeer && oldHostWs.readyState === oldHostWs.OPEN) {
    const id = ++hr.nextPeer;
    const oldPeer: HostedPeer = { id, ws: oldHostWs, token: oldHostToken, players: 1, chars: [], profiles: [], hostScore: oldHostScore, fallback: false };
    hr.peers.set(id, oldPeer);
    roles.set(oldHostWs, { kind: 'peer', hr, peer: oldPeer });
  }

  sendJson(winner.ws, {
    t: 'host', code: hr.code, token: winner.token, players: winner.players,
    chars: winner.chars, profiles: winner.profiles, pauseSeconds: PAUSE, restoredBin: bytesToBase64(bin),
  });

  for (const [id, p] of [...hr.peers]) {
    if (p.ws.readyState !== p.ws.OPEN) { hr.peers.delete(id); continue; }
    p.fallback = false;
    sendJson(p.ws, { t: 'use-peer', code: hr.code, peer: p.id, token: p.token });
    const exists = restored.members.some((m) => m.token === p.token);
    if (exists) sendJson(winner.ws, { t: 'peer-resume', peer: p.id, token: p.token });
    else sendJson(winner.ws, { t: 'peer-join', peer: p.id, players: p.players, token: p.token, chars: p.chars, profiles: p.profiles });
  }
}

function handleYieldedHost(hr: HostedRoom): void {
  const restored = restoreFromHosted(hr);
  if (!restored) { closeHosted(hr); return; }
  if (hr.yieldingToServer) {
    moveHostedToServer(hr, restored, true);
    return;
  }
  const target = hr.yieldingTo && hr.yieldingTo.ws.readyState === hr.yieldingTo.ws.OPEN ? hr.yieldingTo : bestHostPeer(hr);
  if (target) {
    promotePeer(hr, target, restored, true);
    return;
  }
  moveHostedToServer(hr, restored, true);
}

function failoverHosted(hr: HostedRoom): void {
  if (hosted.get(hr.code) !== hr) return;
  const restored = restoreFromHosted(hr, hr.hostToken);
  if (!restored) { closeHosted(hr); return; }
  const winner = bestHostPeer(hr);
  if (winner) {
    promotePeer(hr, winner, restored, false);
    return;
  }
  moveHostedToServer(hr, restored, false);
}

function handleHostMsg(hr: HostedRoom, msg: ClientMessage | SignalToServer): void {
  switch (msg.t) {
    case 'signal': {
      const target = hr.peers.get(msg.peer);
      if (target) sendJson(target.ws, { t: 'signal', peer: msg.peer, data: msg.data });
      return;
    }
    case 'relay': {
      if (msg.peer === undefined) return;
      const target = hr.peers.get(msg.peer);
      if (target) sendJson(target.ws, { t: 'relay', ...frame(msg) });
      return;
    }
    case 'peer-kick': {
      const target = hr.peers.get(msg.peer);
      if (target) { hr.peers.delete(msg.peer); roles.set(target.ws, { kind: 'none' }); }
      return;
    }
  }
}

function handlePeerMsg(hr: HostedRoom, peer: HostedPeer, msg: ClientMessage | SignalToServer): void {
  switch (msg.t) {
    case 'signal': sendJson(hr.hostWs, { t: 'signal', peer: peer.id, data: msg.data }); return;
    case 'fallback': {
      peer.fallback = true;
      sendJson(hr.hostWs, { t: 'peer-fallback', peer: peer.id });
      // If every connected peer failed LAN WebRTC, move the room to the backend server to avoid double WAN hops
      const allFallback = hr.peers.size > 0 && [...hr.peers.values()].every((p) => p.fallback);
      if (allFallback && !hr.yieldingTo && !hr.yieldingToServer) {
        hr.yieldingToServer = true;
        sendJson(hr.hostWs, { t: 'yield-host', toServer: true });
      }
      return;
    }
    case 'relay': sendJson(hr.hostWs, { t: 'relay', peer: peer.id, ...frame(msg) }); return;
  }
}

const alive = new WeakSet<WebSocket>();

wss.on('connection', (ws, req) => {
  // Caddy replaces this header with the real address, clients cannot fake it there
  const address = household(String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0]!.trim()), owner = limited(address);
  const open = (perAddress.get(address) ?? 0) + 1;
  perAddress.set(address, open);

  const link: Link = { send: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); }, get backlog() { return ws.bufferedAmount; } };
  roles.set(ws, { kind: 'none' });
  let budget = 600, refilled = Date.now();
  const fail = (code: ErrorCode) => sendJson(ws, { t: 'error', code });

  ws.on('close', () => {
    const n = (perAddress.get(address) ?? 1) - 1;
    if (n > 0) perAddress.set(address, n); else perAddress.delete(address);
    const role = roles.get(ws) ?? { kind: 'none' };
    roles.set(ws, { kind: 'none' });
    guarded(() => {
      switch (role.kind) {
        case 'server':
          if (role.member.link === role.link) role.room.disconnect(role.member);
          return;
        case 'host':
          failoverHosted(role.hr);
          return;
        case 'peer':
          role.hr.peers.delete(role.peer.id);
          if (role.hr.yieldingTo === role.peer) role.hr.yieldingTo = null;
          sendJson(role.hr.hostWs, { t: 'peer-leave', peer: role.peer.id });
          return;
      }
    }, () => undefined);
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
    if (!owners.room(owner) || rooms.size + hosted.size >= MAX_ROOMS) return null;
    const made = make();
    rooms.set(name, made);
    owners.add(owner, made);
    return made;
  }

  /** The first device that brings a visit opens a room for it. Whoever has its long id belongs to the group. */
  function visit(msg: { build: unknown }): void {
    if (msg.build !== __BUILD__) { fail('version'); return; }
    const role = roles.get(ws) ?? { kind: 'none' };
    const hello = readVisit(msg), name = `visit ${hello?.visit}`;
    if (!hello) return;
    if (role.kind === 'host' || role.kind === 'peer') return;
    if (role.kind === 'server' && role.visiting !== name) return;
    const existingMember = role.kind === 'server' ? role.member : null;
    const target = rooms.get(name) ?? openRoom(name, () => new Room('', seed, PAUSE, new Guests()));
    const arrived = target?.arrive(link, makeToken(), existingMember, hello) ?? 'busy';
    if (typeof arrived === 'string') { fail(arrived); return; }
    roles.set(ws, { kind: 'server', room: target!, member: arrived, link, visiting: name });
  }

  function handleResume(token: string, hostScore: number): void {
    for (const r of rooms.values()) {
      const member = r.resume(link, token);
      if (member) { roles.set(ws, { kind: 'server', room: r, member, link, visiting: '' }); return; }
    }
    const hr = [...hosted.values()].find((h) => h.tokens.has(token));
    if (hr && hr.hostWs.readyState === hr.hostWs.OPEN) {
      const peerId = ++hr.nextPeer;
      const peer: HostedPeer = { id: peerId, ws, token, players: 1, chars: [], profiles: [], hostScore, fallback: false };
      hr.peers.set(peerId, peer);
      roles.set(ws, { kind: 'peer', hr, peer });
      sendJson(ws, { t: 'use-peer', code: hr.code, peer: peerId, token });
      sendJson(hr.hostWs, { t: 'peer-resume', peer: peerId, token });
      return;
    }
    fail('lost');
  }

  function handleCreate(msg: Extract<ClientMessage, { t: 'create' }>, hostScore: number): void {
    const count = seats(msg.players);
    const chars = list(msg.chars), profiles = list(msg.profiles);
    if (hostScore > 0) {
      if (!owners.room(owner) || rooms.size + hosted.size >= MAX_ROOMS) { fail('busy'); return; }
      const code = newCode(), token = makeToken();
      const hr: HostedRoom = {
        code, hostWs: ws, hostToken: token, hostScore, nextPeer: 0, peers: new Map(),
        checkpoint: null, tokens: new Tokens(), playing: new Claim(), connected: true, emptyFor: 0, hasSim: false, yieldingTo: null, yieldingToServer: false,
      };
      hosted.set(code, hr);
      owners.add(owner, hr);
      hr.tokens.add(token);
      hr.playing.say(true, Date.now());
      roles.set(ws, { kind: 'host', hr });
      sendJson(ws, { t: 'host', code, token, players: count, chars, profiles, pauseSeconds: PAUSE });
      return;
    }
    const code = newCode();
    const target = openRoom(code, () => new Room(code, seed, PAUSE));
    if (!target) { fail('busy'); return; }
    const joined = target.join(link, makeToken(), count, chars, profiles);
    if (joined === 'full') { fail('full'); return; }
    roles.set(ws, { kind: 'server', room: target, member: joined, link, visiting: '' });
  }

  function handleJoin(msg: Extract<ClientMessage, { t: 'join' }>, hostScore: number, now: number): void {
    if (wrong.tooMany(owner, now)) { fail('busy'); return; }
    const count = seats(msg.players);
    const chars = list(msg.chars), profiles = list(msg.profiles);
    const code = normalizeCode(text(msg.code));
    const serverRoom = rooms.get(code);
    if (serverRoom) {
      const joined = serverRoom.join(link, makeToken(), count, chars, profiles);
      if (joined === 'full') { fail('full'); return; }
      roles.set(ws, { kind: 'server', room: serverRoom, member: joined, link, visiting: '' });
      return;
    }
    const hr = hosted.get(code);
    if (!hr || hr.hostWs.readyState !== hr.hostWs.OPEN) { wrong.add(owner, code, now); fail('notFound'); return; }

    const peerId = ++hr.nextPeer, token = makeToken();
    hr.tokens.add(token);
    const peer: HostedPeer = { id: peerId, ws, token, players: count, chars, profiles, hostScore, fallback: false };
    hr.peers.set(peerId, peer);
    roles.set(ws, { kind: 'peer', hr, peer });

    // In the lobby, let a significantly stronger device take over as LAN host before Start
    if (!hr.hasSim && !hr.yieldingTo && !hr.yieldingToServer && hostScore > hr.hostScore + UPGRADE_DELTA) {
      hr.yieldingTo = peer;
      sendJson(hr.hostWs, { t: 'yield-host' });
      return;
    }
    sendJson(ws, { t: 'use-peer', code, peer: peerId, token });
    sendJson(hr.hostWs, { t: 'peer-join', peer: peerId, players: count, token, chars, profiles });
  }

  function receive(bytes: Buffer, binary: boolean): void {
    const role = roles.get(ws) ?? { kind: 'none' };
    const now = Date.now();
    const rate = role.kind === 'host' ? 0.45 : 0.18;
    budget = Math.min(600, budget + (now - refilled) * rate);
    refilled = now;
    if (--budget < 0) { ws.close(1008, 'too many messages'); return; }
    if (bytes.length > LARGEST[role.kind]) { ws.close(1009, 'too large'); return; }

    if (role.kind === 'server' && role.member.link !== role.link) return; // late mail from before a reconnect
    if (binary) {
      if (role.kind === 'server') { role.room.input(role.member, bytes); return; }
      if (role.kind === 'host') {
        const flags = readCheckpointFlags(bytes);
        if (!flags) return;
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        role.hr.checkpoint = copy;
        role.hr.playing.say(flags.playing, now);
        role.hr.hasSim = flags.hasSim;
        if (flags.yielded) handleYieldedHost(role.hr);
      }
      return;
    }
    let msg: ClientMessage | SignalToServer;
    try { msg = JSON.parse(bytes.toString()) as ClientMessage | SignalToServer; } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'visit') { visit(msg); return; }
    if (role.kind === 'host') { handleHostMsg(role.hr, msg); return; }
    if (role.kind === 'peer') { handlePeerMsg(role.hr, role.peer, msg); return; }
    if (role.kind === 'server') {
      if (msg.t === 'signal' || msg.t === 'fallback' || msg.t === 'relay' || msg.t === 'peer-kick') return;
      role.room.message(role.member, msg);
      if (msg.t === 'leave') roles.set(ws, { kind: 'none' });
      return;
    }

    if (msg.t !== 'create' && msg.t !== 'join' && msg.t !== 'resume') return;
    if (msg.build !== __BUILD__) { fail('version'); return; }
    const hostScore = Math.max(0, Math.min(1000, Number(msg.hostScore) || 0));
    switch (msg.t) {
      case 'resume': handleResume(text(msg.token), hostScore); return;
      case 'create': handleCreate(msg, hostScore); return;
      case 'join': handleJoin(msg, hostScore, now); return;
    }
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
      try { room.tick(load); } catch (e) {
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
