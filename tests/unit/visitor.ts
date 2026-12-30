/** Not a test: a page of couchgames-sdk/net without a browser, at a server on a Unix socket. */
import { Session, type SessionOptions, type Wire, type WireEvents } from 'couchgames-sdk/net';
import { WebSocket } from 'ws';
import type { ServerMessage } from '../../src/net/protocol';

export interface Visitor {
  readonly session: Session;
  /** Everything that was words */
  readonly got: ServerMessage[];
  snapshots: number;
  /** Why it is over */
  ended: string;
  say(message: unknown): void;
  /** The line is gone, without a goodbye */
  cut(): void;
  leave(): void;
}

let addresses = 0;
/** Every one comes from an address of its own, unless it says otherwise */
export function visitor(socket: string, into: SessionOptions['into'], { hello = { players: 1 }, address = `198.51.100.${++addresses}`, build = __BUILD__ }: { hello?: unknown; address?: string; build?: string } = {}): Visitor {
  let line: WebSocket;
  const server = (events: WireEvents): Wire => {
    const ws = line = new WebSocket(`ws+unix:${socket}:/ws`, { headers: { 'x-forwarded-for': address } });
    ws.on('open', () => events.open());
    ws.on('message', (data: Buffer, binary) => events.message(binary ? new Uint8Array(data) : String(data)));
    ws.on('close', () => events.closed());
    ws.on('error', () => undefined);
    return { send: (d) => { if (ws.readyState === ws.OPEN) ws.send(d); }, close: () => ws.close(), get backlog() { return ws.bufferedAmount; } };
  };
  const it: Omit<Visitor, 'session'> = {
    got: [], snapshots: 0, ended: '',
    say: (message) => session.send(typeof message === 'string' ? message : JSON.stringify(message)),
    cut: () => { clearInterval(beat); line.terminate(); },
    leave: () => { session.leave(); clearInterval(beat); },
  };
  const session = new Session({ now: () => performance.now(), server, direct: null }, { build, into, hello }, {
    message: (data) => { if (typeof data === 'string') it.got.push(JSON.parse(data) as ServerMessage); else it.snapshots++; },
    ended: (why) => { it.ended = why; clearInterval(beat); },
  });
  const beat = setInterval(() => session.turn(), 5);
  session.turn();
  return Object.assign(it, { session });
}
