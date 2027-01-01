/** Rotbox game server: couchgames-sdk/net keeps the rooms, their codes and limits, and decides who computes. Here are the settings and the health page. */
import { randomInt } from 'node:crypto';
import { rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { maxPayload, serve } from 'couchgames-sdk/net/server';
import { WebSocketServer } from 'ws';
import { Load, rules } from '../src/net/rules';
import { PAUSE_SECONDS } from './room';

declare const __BUILD__: string;

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
/** Path of a Unix socket to use instead of a port. The server then needs no network at all. */
const SOCKET = process.env.SOCKET ?? '';
/** Comma separated list of allowed page origins. Empty allows all, meant for development. */
const ORIGINS = (process.env.ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
/** Optional comma-separated self-hosted STUN URLs (e.g. stun:host:3478) advertised to clients for cross-subnet WebRTC. */
const STUN = (process.env.STUN ?? '').split(',').map((s) => s.trim()).filter(Boolean);
/** Tests shorten it */
const PAUSE = Math.min(255, Number(process.env.PAUSE_SECONDS) || PAUSE_SECONDS);

const load = new Load(), started = Date.now();
const serving = serve(rules({ seed: () => randomInt(2 ** 31), now: () => performance.now(), load, near: false, pauseSeconds: PAUSE }), {
  build: __BUILD__, rooms: Number(process.env.MAX_ROOMS) || 20, origins: ORIGINS,
  ...(STUN.length ? { iceServers: [{ urls: STUN }] } : {}),
});

const http = createServer((req, res) => {
  if (req.url !== '/healthz') { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  // The home server only starts a new version while playing is 0
  res.end(JSON.stringify({ ok: true, build: __BUILD__, ...serving.health(), tickMs: Number(load.ms.toFixed(2)), uptime: Math.round((Date.now() - started) / 1000) }));
});
new WebSocketServer({ server: http, path: '/ws', maxPayload, perMessageDeflate: false }).on('connection', serving.connect);

function stop(): void {
  serving.stop();
  setTimeout(() => process.exit(0), 200);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

const ready = () => console.log(`Rotbox server ${__BUILD__} listening on ${SOCKET || `${HOST}:${PORT}`}`);
if (SOCKET) {
  rmSync(SOCKET, { force: true }); // left over from the last run
  http.listen(SOCKET, ready);
} else http.listen(PORT, HOST, ready);
