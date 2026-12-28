/** Not a test: a room and its clients without a network, for the tests of the netcode and for measuring it. */
import { Room, type Link, type Member } from '../../server/room';
import { NetGame, type SocketHandlers, type TransportKind } from '../../src/net/client';
import type { ClientMessage } from '../../src/net/protocol';
import { Line, row, type LineShape } from '../../src/net/shared/line';
import { TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';

export const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };

/** Server and clients in simulated time with latency and jitter. Messages stay in order like on a real WebSocket. */
export class World {
  ms = 0;
  room = new Room('TEST', () => 4242);
  private queue: { at: number; n: number; fn: () => void }[] = [];
  private n = 0;
  /** Of all lines together */
  readonly random: () => number;
  /** more: hiccups. seed: another row of delays */
  constructor(readonly ping: number, readonly jitter = 0, private readonly more: Omit<LineShape, 'ping' | 'jitter'> = {}, seed = 7) { this.random = row(seed); }
  /** lan-peer: another page in the same network computes the room */
  transport: TransportKind = 'server';
  at(ms: number, fn: () => void): void { this.queue.push({ at: ms, n: this.n++, fn }); }
  line(): Line { return new Line({ ping: this.ping, jitter: this.jitter, ...this.more }, this.random); }

  client(input: (c: Client) => PlayerInput[] = (c) => c.net.own.map(() => idle)): Client {
    const c = new Client(this, input);
    this.clients.push(c);
    return c;
  }
  clients: Client[] = [];
  run(seconds: number, each: () => void = () => {}): void {
    for (let i = 0; i < seconds * 60; i++) {
      this.ms += 1000 / 60;
      for (;;) {
        this.queue.sort((a, b) => a.at - b.at || a.n - b.n);
        if (!this.queue.length || this.queue[0]!.at > this.ms) break;
        this.queue.shift()!.fn();
      }
      this.room.tick();
      for (const c of this.clients) c.frame();
      each();
    }
  }
}

export class Client {
  net: NetGame;
  events: GameEvent[] = [];
  log: string[] = [];
  member: Member | null = null;
  frozen = false;
  /** Draws only every other step, like a phone at 30 pictures per second */
  slow = false;
  private odd = false;
  silent = false;
  opened = 0;
  live = 0;
  delays: number[] = [];
  private handlers: SocketHandlers | null = null;
  online = true;
  alpha = 0;
  constructor(readonly w: World, private readonly input: (c: Client) => PlayerInput[]) {
    this.net = new NetGame((h) => this.connect(h), 'test', {
      seats: () => {}, run: () => this.log.push('run'), lobby: () => this.log.push('lobby'), notice: (k, p) => this.log.push(`${k} ${p}`), status: (s) => this.log.push(s), end: (c) => this.log.push(`end ${c}`),
    }, () => this.w.ms, (fn, ms) => { this.delays.push(ms); this.w.at(this.w.ms + ms, fn); });
  }
  private connect(h: SocketHandlers) {
    const w = this.w;
    let open = true;
    const up = w.line(), down = w.line();
    this.opened++;
    this.live++;
    const shut = () => { if (!open) return; open = false; this.live--; };
    const link: Link = { fast: w.transport === 'lan-peer', backlog: 0, send: (d) => { w.at(down.arrival(w.ms), () => { if (open && !this.silent) h.message(typeof d === 'string' ? d : d.slice().buffer); }); } };
    if (!this.online) { w.at(w.ms + 1, () => { if (!open) return; shut(); h.close(); }); return { send: () => {}, close: shut }; }
    this.handlers = { ...h, close: () => { shut(); h.close(); } };
    w.at(w.ms, () => { if (open) h.open(); });
    return {
      transport: w.transport,
      close: shut,
      send: (d: string | Uint8Array<ArrayBuffer>) => {
        w.at(up.arrival(w.ms), () => {
          if (this.silent) return;
          if (typeof d !== 'string') { if (this.member) w.room.input(this.member, d); return; }
          const m = JSON.parse(d) as ClientMessage;
          switch (m.t) {
            case 'create': case 'join': {
              const r = w.room.join(link, `token${w.clients.indexOf(this)}`, m.players, m.chars, m.profiles);
              if (r === 'full') link.send(JSON.stringify({ t: 'error', code: 'full' })); else this.member = r;
              break;
            }
            case 'resume':
              this.member = w.room.resume(link, m.token);
              if (!this.member) link.send(JSON.stringify({ t: 'error', code: 'lost' }));
              break;
            default: if (this.member) w.room.message(this.member, m);
          }
        });
      },
    };
  }
  /** noticed = false: the server still takes the old connection for a good one */
  cut(back = true, noticed = true): void { this.online = back; if (this.member && noticed) this.w.room.disconnect(this.member); this.member = null; this.handlers?.close(); }
  frame(): void {
    if (this.frozen) return;
    if (this.slow && (this.odd = !this.odd)) return;
    this.alpha = this.net.update(this.slow ? TICK * 2 : TICK, () => this.input(this));
    this.events.push(...this.net.takeEvents());
  }
  get me() { return this.net.sim!.players[this.net.own[0]!]!; }
}
