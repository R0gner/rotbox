/** Not a test: the rooms of couchgames-sdk/net and their pages without a network, for the tests of the netcode and for measuring it. */
import { Line, Session, row, type DirectEvents, type DirectWire, type LineShape, type Net, type Wire, type WireEvents } from 'couchgames-sdk/net';
import { CODE_ALPHABET, Rooms, type Connection, type Line as Way } from 'couchgames-sdk/net/server';
import type { Member, Room } from '../../server/room';
import { NetGame, type Connect } from '../../src/net/client';
import { Load, rules, type OnlineGame } from '../../src/net/rules';
import { TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';

export const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
export const CODE = 'TEST';
/** Two pages in one network, in ms there and back */
const NEAR = 3;

const place = (near: boolean, seed: () => number) => ({ seed, now: () => 0, load: new Load(), near });
/** The game is somewhere inside of whoever computes it */
const gameIn = (where: unknown): OnlineGame | null => (where as { runner: { game: OnlineGame } | null } | null | undefined)?.runner?.game ?? null;

/** One direction of a line that also takes only so many bytes in a millisecond: whatever is sent behind a state waits for it */
class Pipe {
  /** When it has sent everything that it was given */
  private free = 0;
  constructor(private readonly w: World, private readonly line: Line) {}
  arrival(data: string | Uint8Array): number { this.free = Math.max(this.free, this.w.ms) + data.length / this.w.rate; return this.line.arrival(this.free); }
  get backlog(): number { return this.w.rate === Infinity ? 0 : Math.max(0, this.free - this.w.ms) * this.w.rate; }
}

/** Server and clients in simulated time with latency and jitter. Messages stay in order like on a real WebSocket. */
export class World {
  ms = 0;
  rooms: Rooms;
  private queue: { at: number; n: number; fn: () => void }[] = [];
  private n = 0;
  /** Of all lines together */
  readonly random: () => number;
  /** The first room has the code that is easy to remember */
  private readonly letters = Array.from(CODE, (c) => (CODE_ALPHABET.indexOf(c) + 0.5) / CODE_ALPHABET.length);
  /** This share of what is quick gets lost between two pages */
  loss = 0;
  /** Bytes in a millisecond between every device and the server, in each direction. 1000 are 8 Mbit/s */
  rate = Infinity;
  private last: Room | null = null;
  /** Between two pages, by the number of the call */
  private readonly calls: ((other: DirectEnd) => void)[] = [];
  /** more: hiccups. seed: another row of delays. start: what every run begins with */
  constructor(readonly ping: number, readonly jitter = 0, private readonly more: Omit<LineShape, 'ping' | 'jitter'> = {}, seed = 7, private readonly start = 4242) {
    this.random = row(seed);
    this.rooms = this.server();
  }
  private server(): Rooms { return new Rooms(this.rules(false), { build: 'test', random: () => this.letters.shift() ?? this.random() }); }
  /** A new version of the server: it knows nothing any more */
  restart(): void { this.rooms = this.server(); for (const c of this.clients) c.cut(true, false); }
  rules(near: boolean) { return rules(place(near, () => this.start)); }
  /** As it is computed right now, wherever that is. Between two of them it is the one before. */
  get room(): Room {
    const page = this.clients.find((c) => gameIn(c.session));
    this.last = (page ? gameIn(page.session) : gameIn(this.rooms.find(CODE)))?.room ?? this.last;
    return this.last!;
  }
  at(ms: number, fn: () => void): void { this.queue.push({ at: ms, n: this.n++, fn }); }
  line(): Line { return new Line({ ping: this.ping, jitter: this.jitter, ...this.more }, this.random); }
  /** Between two pages: a quarter of whatever shakes the way to the server. With all of it no page would ever compute. */
  near(): Line { return new Line({ ping: NEAR, jitter: this.jitter / 4, stall: (this.more.stall ?? 0) / 4, every: this.more.every }, this.random); }

  client(input: (c: Client) => PlayerInput[] = (c) => c.net.own.map(() => idle), score = 0): Client {
    const c = new Client(this, input, score);
    this.clients.push(c);
    return c;
  }
  clients: Client[] = [];
  run(seconds: number, each: () => void = () => {}): void {
    for (let i = 0; i < seconds * 60; i++) {
      const next = this.ms + 1000 / 60;
      for (;;) {
        this.queue.sort((a, b) => a.at - b.at || a.n - b.n);
        if (!this.queue.length || this.queue[0]!.at > next) break;
        const first = this.queue.shift()!;
        // Messages arrive between two steps
        this.ms = Math.max(this.ms, first.at);
        first.fn();
      }
      this.ms = next;
      this.rooms.turn(this.ms);
      for (const c of this.clients) c.frame();
      each();
    }
  }
  /** Until somebody else computes. Returns the seconds that it took. */
  until(done: () => boolean, most = 30): number {
    for (let i = 0; i < most * 60; i++) { if (done()) return i / 60; this.run(1 / 60); }
    throw new Error('it never happened');
  }

  /** A line between two pages. The one that calls says its number over the server, as a browser says what it needs to be found. */
  direct(events: DirectEvents, calls: boolean): DirectWire {
    const end = new DirectEnd(this, events);
    if (calls) this.at(this.ms, () => events.signal({ type: 'offer', call: this.calls.push((other) => { end.meet(other); other.meet(end); }) - 1 }));
    return {
      send: (data, quick) => end.send(data, quick),
      signal: (data) => { this.calls[(data as { call: number }).call]?.(end); },
      close: () => end.close(),
      backlog: 0,
    };
  }
}
class DirectEnd {
  private other: DirectEnd | null = null;
  private readonly way: Line;
  constructor(private readonly w: World, private readonly events: DirectEvents) { this.way = w.near(); }
  meet(other: DirectEnd): void { this.other = other; this.w.at(this.w.ms + NEAR, () => { if (this.other) this.events.open(); }); }
  send(data: string | Uint8Array<ArrayBuffer>, quick: boolean): void {
    const { other, w } = this;
    if (!other || (quick && w.random() < w.loss)) return;
    w.at(this.way.arrival(w.ms), () => { if (other.other) other.events.message(typeof data === 'string' ? data : data.slice()); });
  }
  close(): void { const { other } = this; this.other = null; if (other?.other) { other.other = null; this.w.at(this.w.ms + NEAR, () => other.events.closed()); } }
}

export class Client {
  net: NetGame;
  events: GameEvent[] = [];
  log: string[] = [];
  session: Session | null = null;
  frozen = false;
  /** Draws only every other step, like a phone at 30 pictures per second */
  slow = false;
  private odd = false;
  silent = false;
  /** Lines to the server so far */
  opened = 0;
  /** What the server sends waits for so many bytes */
  backlog = 0;
  online = true;
  alpha = 0;
  private steps = 0;
  private line: { events: WireEvents; at: Connection } | null = null;
  /** score: how well it could compute for others, 0: not at all */
  constructor(readonly w: World, private readonly input: (c: Client) => PlayerInput[], private readonly score: number) {
    this.net = new NetGame(this.connect, {
      seats: () => {}, run: () => this.log.push('run'), lobby: () => this.log.push('lobby'), notice: (k, p) => this.log.push(`${k} ${p}`), status: (s) => this.log.push(s), end: (c) => this.log.push(`end ${c}`),
    }, () => this.w.ms);
  }
  /** In the room, as long as somebody computes it */
  get member(): Member | null { return this.w.room.members.find((m) => m.token === String(this.session?.place)) ?? null; }

  private readonly connect: Connect = (into, hello, events) => {
    const { w } = this, direct = this.score ? (e: DirectEvents, calls: boolean) => w.direct(e, calls) : null;
    const s = this.session = new Session({ now: () => w.ms, server: (e) => this.dial(e), direct }, { build: 'test', into, hello, rules: w.rules(true), score: this.score }, events);
    const net: Net = {
      get status() { return s.status; }, get computes() { return s.computes; }, get relayed() { return s.relayed; }, get way() { return s.way; }, get code() { return s.code; }, get token() { return s.token; }, get place() { return s.place; },
      get reachable() { return s.reachable; }, get directAllowed() { return s.directAllowed; },
      send: (data, how) => s.send(data, how === 'quick'), allowDirect: (on) => s.allowDirect(on), leave: () => s.leave(),
    };
    s.turn();
    return net;
  };
  private dial(events: WireEvents): Wire {
    const { w } = this, up = new Pipe(w, w.line()), down = new Pipe(w, w.line()), client = this;
    let open = true;
    this.opened++;
    if (!this.online) { w.at(w.ms + 1, () => { if (open) events.closed(); }); return { send: () => undefined, close: () => { open = false; }, backlog: 0 }; }
    const way: Way = {
      send: (d) => { w.at(down.arrival(d), () => { if (open && !this.silent) events.message(typeof d === 'string' ? d : d.slice()); }); },
      close: () => { w.at(down.arrival(''), () => { if (open) { open = false; events.closed(); } }); },
      get backlog() { return client.backlog + down.backlog; },
    };
    const at = w.rooms.connect(way, '', w.ms);
    this.line = { at, events: { ...events, closed: () => { if (open) { open = false; events.closed(); } } } };
    w.at(w.ms, () => { if (open) events.open(); });
    return {
      get backlog() { return up.backlog; },
      send: (d) => { w.at(up.arrival(d), () => { if (!this.silent) at.message(typeof d === 'string' ? d : d.slice(), w.ms); }); },
      close: () => { if (!open) return; open = false; if (!this.silent) w.at(up.arrival(''), () => at.closed(w.ms)); },
    };
  }
  /** noticed = false: the server still takes the old connection for a good one */
  cut(back = true, noticed = true): void {
    this.online = back;
    if (noticed) this.line?.at.closed(this.w.ms);
    this.line?.events.closed();
  }
  frame(): void {
    this.steps++;
    // In the background a page gets hardly any time
    if (this.frozen) { if (this.steps % 60 === 0) this.session?.turn(); return; }
    this.session?.turn();
    if (this.slow && (this.odd = !this.odd)) return;
    this.alpha = this.net.update(this.slow ? TICK * 2 : TICK, () => this.input(this));
    this.events.push(...this.net.takeEvents());
  }
  get me() { return this.net.sim!.players[this.net.own[0]!]!; }
}
