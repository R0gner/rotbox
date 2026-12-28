/**
 * Client side of an online game. Keeps a replica of the simulation that the renderer can draw like a local game:
 * - own players are predicted immediately and corrected as soon as the server answers
 * - everything else is shown slightly in the past, interpolated between two snapshots
 */
import { type CharacterId } from '../sim/content';
import { enrage } from '../sim/bosses/brood';
import { leaps } from '../sim/levels/blades';
import { calms, paceAt } from '../sim/levels/bullettime';
import { gather } from '../sim/omens';
import { Sim, TICK, angleDiff, type GameEvent, type PlayerInput } from '../sim/sim';
import {
  DEFAULT_SETTINGS, decodeSnapshot, encodeInput, quantizeInput,
  type ClientMessage, type ErrorCode, type FastState, type MatchSettings, type NoticeKind, type Pause, type Profile, type Seat, type ServerMessage, type Snapshot,
} from './protocol';

export type TransportKind = 'server' | 'lan-host' | 'lan-peer' | 'relay';

export interface Socket {
  send(data: string | Uint8Array<ArrayBuffer>): void;
  close(): void;
  readonly transport?: TransportKind;
}
export interface SocketHandlers {
  open(): void;
  message(data: string | ArrayBuffer): void;
  close(): void;
}
export type Connect = (h: SocketHandlers) => Socket;

export interface NetCallbacks {
  /** Code and own seats are known, or somebody came or went */
  seats(): void;
  /** A new run starts or we entered a running one */
  run(sim: Sim, seed: number): void;
  /** The run is over and everybody is back in the lobby. Comes after seats(). lost: the server has begun anew and knows nothing about it any more */
  lobby(lost: boolean): void;
  notice(kind: NoticeKind, pid: number): void;
  /** stalled: no snapshots are arriving. full: there is no place or no room yet, it goes on trying. Only in a visit. */
  status(s: 'connected' | 'stalled' | 'reconnecting' | 'full'): void;
  /** The session is over for us */
  end(code: ErrorCode): void;
}

const RETRY_MS = 1000;
const MAX_RETRY_MS = 5000;
const GIVE_UP_MS = 85_000;
/** Without a snapshot for this long, stop predicting the own player ahead of the server */
export const PREDICT_MS = 500;
/** Without a snapshot for this long in a running game, say so and freeze the picture */
export const STALL_MS = 1500;
/** Without a snapshot for this long, give up the silent connection and make a new one */
export const DROP_MS = 6000;
/** A reconnect attempt that gets no answer within this time is given up and tried again */
export const CONNECT_MS = 5000;
/** Combat feedback events shown immediately on snapshot arrival instead of waiting behind the interpolation clock. */
const EARLY_EVENTS: ReadonlySet<GameEvent['t']> = new Set(['kill', 'explosion', 'dealt', 'hurt', 'down', 'frag']);
/** In a visit nobody types a code again, so it goes on trying as long as the page is open. After these it would not help. */
const FINAL: ReadonlySet<ErrorCode> = new Set(['version', 'taken', 'moved']);
/** What a visit says about itself right now. null: nobody sits at this screen. */
export type Hello = () => ClientMessage | null;

export class NetGame {
  code = '';
  seats: Seat[] = [];
  /** Character per seat */
  chars: CharacterId[] = [];
  /** Name and device of every player id */
  profiles: Profile[] = [];
  own: number[] = [];
  /** Who it is for the lobby of Couchgames, by player id. Empty in a game with a code. */
  people: readonly (string | null)[] = [];
  /** Which run it is, for its result */
  match = '';
  /** Settings of the room. Only the host may change them. */
  settings: MatchSettings = DEFAULT_SETTINGS;
  host = false;
  bots = new Set<number>();
  running = false;
  sim: Sim | null = null;
  shopLeft = 0;
  /** The pause as it is on screen, null while the game runs. by: player id of whoever paused. countdown: 0 while their menu is open, then 3, 2, 1. wait: seconds until others may continue */
  pause: Pause | null = null;
  /** Round trip time in seconds, smoothed */
  rtt = 0.05;
  /** Size of the last corrections in world units, for the debug display and tests */
  correction = 0;
  received = 0;

  private token = '';
  private socket: Socket | null = null;
  /** Only in a visit */
  private hello: Hello | null = null;
  private opened = false;
  private openedAt = 0;
  private trying = false;
  private retryId = 0;
  private attempt = 0;
  private ended = false;
  private lostAt = 0;
  private heard = 0;
  private stalled = false;
  private hidden = false;
  private sawOffline = false;
  private buffer: Snapshot[] = [];
  /** Server time that is currently shown, in seconds */
  private play = 0;
  private arrived = 0;
  private late = 0;
  /** Observed interval between snapshots, in seconds */
  private step = 3 * TICK;
  /** Zombies whose kill event was already shown before the interpolation clock caught up */
  private deadZids = new Map<number, number>();
  private early = new WeakSet<Snapshot>();
  private measuredRtt = false;

  get transport(): TransportKind {
    return this.socket?.transport ?? 'server';
  }
  /** Goes on in the next run: inputs of the last one may still be on their way, and the server only takes higher numbers */
  private seq = 0;
  private pending: { seq: number; inputs: PlayerInput[]; at: number }[] = [];
  private acc = 0;
  private started = false;
  private ownSet: ReadonlySet<number> = new Set();
  /** Our player with an open menu */
  private menu: number | null = null;
  /** Pause messages sent on this connection. Every snapshot says how many of them the server has dealt with. */
  private asked = 0;
  /** Connected again, but without a snapshot so far */
  private back = false;

  constructor(
    private readonly connect: Connect, private readonly build: string, private readonly cb: NetCallbacks,
    private readonly now: () => number = () => performance.now(), private readonly later: (fn: () => void, ms: number) => void = (fn, ms) => { setTimeout(fn, ms); },
  ) {}

  create(players: number, chars?: CharacterId[], profiles?: Profile[]): void {
    this.open({ t: 'create', players, chars, profiles, build: this.build });
  }
  join(code: string, players: number, chars?: CharacterId[], profiles?: Profile[]): void {
    this.open({ t: 'join', code, players, chars, profiles, build: this.build });
  }
  /** Out of the lobby of Couchgames. The places come back with what hello says, however long it takes and from whatever page. */
  visit(hello: Hello): void {
    this.hello = hello;
    this.tell();
  }
  /** Something about the people at this screen or their group has changed */
  tell(): void {
    if (this.ended || !this.hello) return;
    const message = this.hello();
    if (!message) { this.cancelRetry(); this.hangUp(); return; }
    if (!this.socket) { this.open(message); return; }
    if (this.opened) this.send(message);
  }
  private hangUp(): void {
    const { socket } = this;
    this.socket = null;
    this.opened = false;
    socket?.close();
  }
  private cancelRetry(): void {
    this.retryId++;
    this.trying = false;
  }
  private nextRetryMs(): number {
    return Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** Math.min(4, this.attempt++));
  }
  /** Another try in a moment. Only one is on its way at a time. */
  private again(): void {
    if (this.trying || this.ended) return;
    this.trying = true;
    const id = ++this.retryId;
    this.later(() => {
      if (this.ended || id !== this.retryId) return;
      this.trying = false;
      this.reconnect();
    }, this.nextRetryMs());
  }
  private reconnect(): void {
    if (this.ended) return;
    if (this.hello) { this.tell(); return; }
    if (!this.token) return;
    if (this.now() - this.lostAt > GIVE_UP_MS) { this.finish('lost'); return; }
    this.open({ t: 'resume', token: this.token, build: this.build });
  }
  private lost(): void {
    this.lostAt ||= this.now();
    this.pending = [];
    this.again();
  }
  /** Gives up the current connection and reconnects. immediate: try at once instead of waiting. */
  private drop(immediate: boolean): void {
    this.hangUp();
    this.cancelRetry();
    this.pending = [];
    const wasLost = !!this.lostAt;
    this.stalled = false;
    this.lostAt ||= this.now();
    if (!wasLost) this.cb.status('reconnecting');
    if (!this.hello && this.now() - this.lostAt > GIVE_UP_MS) { this.finish('lost'); return; }
    if (immediate) { this.attempt = 0; this.reconnect(); return; }
    this.again();
  }
  /** Checks whether snapshots have stopped arriving or a reconnect attempt is stuck */
  watch(): void {
    if (this.ended || this.hidden) return;
    const now = this.now();
    if (this.lostAt) {
      if (!this.hello && now - this.lostAt > GIVE_UP_MS) { this.finish('lost'); return; }
      if (this.socket && now - this.openedAt >= CONNECT_MS) this.drop(false);
      return;
    }
    if (!this.sim || !this.online) return;
    const quiet = now - this.heard;
    if (quiet >= DROP_MS) { this.drop(true); return; }
    if (quiet >= STALL_MS && !this.stalled) { this.stalled = true; this.cb.status('stalled'); }
  }
  /** A tab in the background gets no frames or snapshots and must not count as lost */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    if (!hidden) this.woke();
  }
  /** Back from the background or sleep: the first snapshot is always late */
  woke(): void {
    if (this.ended || this.hidden) return;
    if (!this.stalled && !this.lostAt) this.heard = this.now();
    if (this.lostAt && !this.socket && this.trying) this.drop(true);
  }
  /** The browser noticed that the network went away or came back */
  setOnline(on: boolean): void {
    if (this.ended) return;
    if (!on) { this.sawOffline = true; return; }
    const needed = !!this.lostAt || this.stalled || this.sawOffline;
    this.sawOffline = false;
    if (!needed) return;
    if (this.hello && !this.hello()) return;
    if (!this.hello && !this.token) return;
    this.drop(true);
  }
  /** No fresh state from the server: the picture stands still */
  get frozen(): boolean {
    return this.stalled || !!this.lostAt;
  }
  private refused(code: ErrorCode): void {
    if (!this.hello || FINAL.has(code)) { this.finish(code); return; }
    const full = code === 'full' || code === 'busy';
    // Somebody else comes to this screen, but whoever leaves for them is still there. The others here just go on.
    if (full && this.online) { this.again(); return; }
    this.hangUp();
    this.lost();
    this.cb.status(full ? 'full' : 'reconnecting');
  }

  /** Lobby only. Shown right away, the server confirms it with the next list of seats. */
  choose(pid: number, char: CharacterId): void {
    this.chars[pid] = char;
    this.send({ t: 'char', pid, char });
  }
  /** Tells the server that this player opened their menu, null when it is closed. Safe to call repeatedly. */
  setMenu(pid: number | null): void {
    const was = this.menu;
    if (pid === was) return;
    this.menu = pid;
    // Offline nobody would hear it, snapshot() sorts that out after coming back
    if (this.online) this.ask(pid ?? was!, pid !== null);
  }
  private ask(pid: number, on: boolean): void {
    this.asked = (this.asked + 1) & 255;
    this.send({ t: 'pause', pid, on });
  }
  /** Our menu is open although the game is running again, so it is time to close it */
  get menuOver(): boolean {
    // Snapshots from before the server's answer to our last request say nothing about this menu
    return this.menu !== null && !this.pause && this.online && this.started && this.buffer[0]?.asked === this.asked;
  }
  private get online(): boolean {
    return !!this.socket && !!this.token && !this.lostAt;
  }
  send(msg: ClientMessage): void {
    this.socket?.send(JSON.stringify(msg));
  }
  leave(): void {
    this.ended = true;
    this.cancelRetry();
    this.send({ t: 'leave' });
    this.hangUp();
  }

  private open(hello: ClientMessage): void {
    this.hangUp();
    this.cancelRetry();
    let opened = this.opened = false;
    this.openedAt = this.now();
    const socket: Socket = this.connect({
      open: () => {
        if (this.ended || socket !== this.socket) { socket.close(); return; }
        this.opened = true;
        opened = true;
        const msg = this.hello ? this.hello() : hello;
        if (msg) socket.send(JSON.stringify(msg)); else this.hangUp();
      },
      message: (d) => {
        if (this.ended || socket !== this.socket) return;
        if (typeof d === 'string') this.text(JSON.parse(d) as ServerMessage); else this.snapshot(d);
      },
      close: () => {
        if (this.ended || socket !== this.socket) return;
        this.socket = null;
        this.opened = false;
        this.stalled = false;
        if (this.hello) { if (!this.lostAt) this.cb.status('reconnecting'); this.lost(); return; }
        if (!this.token) { this.finish(opened ? 'lost' : 'unreachable'); return; }
        if (!this.lostAt) { this.lostAt = this.now(); this.pending = []; this.cb.status('reconnecting'); }
        if (this.now() - this.lostAt > GIVE_UP_MS) { this.finish('lost'); return; }
        this.again();
      },
    });
    this.socket = socket;
  }

  private finish(code: ErrorCode): void {
    if (this.ended) return;
    this.ended = true;
    this.cancelRetry();
    this.hangUp();
    this.cb.end(code);
  }

  private text(m: ServerMessage): void {
    switch (m.t) {
      case 'room':
        this.code = m.code;
        this.token = m.token;
        this.attempt = 0;
        this.heard = this.now();
        this.sawOffline = false;
        if (this.lostAt || this.stalled) { this.lostAt = 0; this.stalled = false; this.asked = 0; this.back = true; this.buffer = []; this.pending = []; this.cb.status('connected'); }
        break;
      case 'seats':
        // What was sent for other people here says nothing about these
        if (m.own.join() !== this.own.join()) this.pending = [];
        this.seats = m.seats;
        this.chars = m.chars;
        this.profiles = m.profiles;
        this.own = m.own;
        this.people = m.people ?? [];
        this.ownSet = new Set(m.own);
        this.running = m.running;
        this.settings = m.settings;
        this.host = m.host;
        if (!m.running && this.sim) { const lost = this.back; this.reopen(); this.cb.seats(); this.cb.lobby(lost); } else this.cb.seats();
        break;
      case 'run': {
        const sim = new Sim(m.seed, m.count, { mode: m.mode, rounds: m.rounds, friendlyFire: m.friendlyFire });
        sim.replica = true;
        sim.events = [];
        sim.barrels = [];
        sim.crates = [];
        sim.finds = [];
        sim.arrivals = [];
        sim.drop = null;
        sim.generator = null;
        sim.coins = m.coins.map((c) => ({ ...c, px: c.x, py: c.y, vx: 0, vy: 0, age: 1, pull: false }));
        this.sim = sim;
        this.match = m.match;
        this.running = true;
        this.buffer = [];
        this.pending = [];
        this.deadZids.clear();
        this.step = 3 * TICK;
        this.measuredRtt = false;
        this.play = 0;
        this.acc = 0;
        this.started = false;
        this.heard = this.now();
        this.cb.run(sim, m.seed);
        break;
      }
      case 'player': {
        this.grow(m.pid + 1);
        Object.assign(this.sim!.players[m.pid]!, m.s);
        break;
      }
      case 'notice': this.cb.notice(m.kind, m.pid); break;
      case 'error': this.refused(m.code); break;
    }
  }

  /** Nothing of the last run is left. An open menu is closed for the server as well, before the next run can begin. */
  private reopen(): void {
    this.setMenu(null);
    this.sim = null;
    this.buffer = [];
    this.pending = [];
    this.deadZids.clear();
    this.step = 3 * TICK;
    this.events = [];
    this.bots = new Set();
    this.pause = null;
    this.shopLeft = 0;
    this.started = this.back = false;
    if (this.stalled) { this.stalled = false; this.cb.status('connected'); }
  }

  private grow(count: number): void {
    const sim = this.sim!;
    while (sim.players.length < count) sim.addPlayer(sim.players.length);
  }

  private snapshot(data: ArrayBuffer): void {
    const sim = this.sim;
    if (!sim) return;
    this.received += data.byteLength;
    const ms = this.now(), now = ms / 1000, s = decodeSnapshot(data), prev = this.buffer.at(-1);
    if (prev && s.frame <= prev.frame) return;
    this.heard = ms;
    this.sawOffline = false;
    if (this.stalled) { this.stalled = false; this.cb.status('connected'); }
    this.grow(s.players.length);
    if (this.back) {
      this.back = false;
      // Our pause is about to end because the connection was gone, but the menu is still open.
      // If somebody else has continued instead, the server refuses.
      if (this.menu !== null && s.pause?.countdown && this.own.includes(s.pause.by)) this.ask(this.menu, true);
    }
    if (!prev) this.play = s.frame * TICK - this.delay;
    // How irregular do snapshots arrive? The shakier the line, the further we stay in the past.
    // Not measured in a pause, because the shots on screen would move with it.
    if (prev && !s.pause && !this.pause) {
      const span = (s.frame - prev.frame) * TICK;
      if (span > 0 && span < 0.25) this.step += (span - this.step) * 0.25;
      const decay = this.transport === 'lan-peer' ? 0.94 : 0.985;
      this.late = Math.max(this.late * decay, Math.min(0.2, now - this.arrived - span));
    }
    this.arrived = now;
    this.buffer.push(s);
    // Show combat feedback right away instead of holding it behind the interpolation buffer
    if (this.started && this.transport !== 'lan-host' && this.buffer.length <= 15) {
      this.early.add(s);
      for (const e of s.events) {
        if (!EARLY_EVENTS.has(e.t)) continue;
        this.events.push(e);
        if (e.t === 'kill' && e.id) this.deadZids.set(e.id, s.frame);
      }
    }
    // The tab was in the background: skip old states, but keep the coins right
    while (this.buffer.length > 30) this.dispatch(this.buffer.shift()!, true);
    this.reconcile(s, sim);
  }

  private get delay(): number {
    if (this.transport === 'lan-host') return 0;
    if (this.transport === 'lan-peer') return Math.max(0.016, this.step * 1.15) + this.late;
    return Math.max(0.025, this.step * 1.8) + this.late;
  }

  /** Takes over the server's state for own players and replays the inputs it has not seen yet. */
  private reconcile(s: Snapshot, sim: Sim): void {
    const done = this.pending.findIndex((p) => p.seq === s.ack);
    if (done >= 0) {
      if (!s.pause && !this.pause) {
        const sample = Math.min(1, this.now() / 1000 - this.pending[done]!.at);
        this.rtt = this.measuredRtt ? this.rtt + (sample - this.rtt) * 0.15 : sample;
        this.measuredRtt = true;
      }
      this.pending.splice(0, done + 1);
    } else this.pending = this.pending.filter((p) => p.seq > s.ack);
    // The screen still shows the pause: update() comes back here as soon as it is over
    if (this.pause && !s.pause) return;
    this.own.forEach((pid, i) => {
      const p = sim.players[pid], f = s.players[pid];
      if (!p || !f) return;
      const x = p.x, y = p.y, wasAlive = p.alive, bot = f.bot;
      applyFast(p, f);
      p.px = p.x; p.py = p.y;
      if (!f.alive) return;
      // In a pause the server drops what it has not used yet
      if (!bot && !s.pause && (s.phase === 'wave' || s.phase === 'cleared')) for (const q of this.pending) sim.predict(pid, q.inputs[i] ?? { mx: 0, my: 0, buttons: 0 }, true);
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
      this.correction += (d - this.correction) * 0.05;
      // Small differences are smoothed out, big ones (respawn, rejoin) jump
      if (wasAlive && d < 140) { p.ex += dx; p.ey += dy; } else { p.ex = 0; p.ey = 0; }
    });
  }

  /** Advances the game by one frame. read is called once per simulation step. Returns the fraction of the next step for drawing. */
  update(dt: number, read: () => PlayerInput[]): number {
    this.watch();
    const sim = this.sim, newest = this.buffer.at(-1);
    if (!sim || !newest) return 1;
    if (this.frozen) return this.acc / TICK;
    // Follow the server clock gently, jump only when far off
    const target = newest.frame * TICK + (this.now() / 1000 - this.arrived) - this.delay;
    this.play += dt;
    const off = target - this.play;
    this.play += Math.abs(off) > 0.3 ? off : off * Math.min(1, dt * 4);
    const reached = Math.min(this.play, newest.frame * TICK);

    if (!this.started) { this.started = true; this.dispatch(this.buffer[0]!, true); }
    while (this.buffer.length > 1 && this.buffer[1]!.frame * TICK <= reached) { this.buffer.shift(); this.dispatch(this.buffer[0]!, false); }

    // The way from the last paused to the first running snapshot already belongs to the game
    const resumed = this.pause !== null;
    this.pause = this.buffer[1] && !this.buffer[1].pause ? null : this.buffer[0]!.pause;
    if (resumed && !this.pause) this.reconcile(newest, sim);
    if (this.pause) {
      // Not even the fraction for drawing changes, otherwise everything would tremble. Only own players still settle.
      this.settle(sim, dt / TICK);
      this.show(sim, reached);
      return this.acc / TICK;
    }

    this.acc = Math.min(this.acc + dt, TICK * 5);
    while (this.acc >= TICK) {
      this.acc -= TICK;
      if (sim.phase === 'wave' || sim.phase === 'cleared') {
        // The pause has not reached the screen yet, or snapshots have stopped coming: do not keep running ahead without the server
        const quiet = this.now() - this.heard;
        const inputs = newest.pause || (!this.hidden && quiet >= PREDICT_MS) ? [] : read().map(quantizeInput);
        if (inputs.length === this.own.length && !this.lostAt) {
          this.seq++;
          this.socket?.send(encodeInput(this.seq, inputs));
          this.pending.push({ seq: this.seq, inputs, at: this.now() / 1000 });
          if (this.pending.length > 120) this.pending.shift();
          this.own.forEach((pid, i) => { if (!this.bots.has(pid)) sim.predict(pid, inputs[i]!, false); });
        }
        sim.stepReplica(this.ownSet);
      }
      this.settle(sim, 1);
    }
    this.show(sim, reached);
    return this.acc / TICK;
  }

  /** Lets the corrections of own players fade away */
  private settle(sim: Sim, steps: number): void {
    const k = 0.86 ** steps;
    for (const pid of this.own) { const p = sim.players[pid]; if (p) { p.ex *= k; p.ey *= k; } }
  }

  private events: GameEvent[] = [];
  /** Game events for sound, effects and menus since the last call */
  takeEvents(): GameEvent[] {
    const out = this.events;
    if (this.sim) { out.push(...this.sim.events); this.sim.events = []; }
    this.events = [];
    return out;
  }

  /** The moment a snapshot becomes visible */
  private dispatch(s: Snapshot, silent: boolean): void {
    const sim = this.sim!;
    const already = this.early.has(s);
    for (const e of s.events) {
      if (silent) { if (e.t === 'drop' || e.t === 'coin') sim.replayEvent(e); continue; }
      if (already && EARLY_EVENTS.has(e.t)) continue;
      const known = e.t !== 'coin' || sim.coins.some((c) => c.id === e.id);
      sim.replayEvent(e);
      if (known) this.events.push(e);
    }
    if (sim.phase !== s.phase && (s.phase === 'shop' || s.phase === 'goal' || s.phase === 'over')) {
      sim.bn = 0; sim.grenades = []; sim.coins = []; }
    if (sim.phase !== s.phase || sim.wave !== s.wave) this.pending = [];
    sim.phase = s.phase;
    sim.claim = s.claim;
    sim.wave = s.wave;
    sim.endless = s.endless;
    sim.time = s.time;
    // The server counts the bosses, here it is only about what everybody sees
    sim.omen = gather(sim);
    this.shopLeft = s.shopLeft;
    this.bots = new Set(s.players.flatMap((p, i) => (p.bot ? [i] : [])));
  }

  /** Writes the interpolated state into the replica. */
  private show(sim: Sim, time: number): void {
    const a = this.buffer[0]!, b = this.buffer[1], span = b ? (b.frame - a.frame) * TICK : 1;
    const f = b ? Math.min(1, Math.max(0, (time - a.frame * TICK) / span)) : 0;
    const mix = (x: number, y: number) => x + (y - x) * f;
    // Game time since a. Shorter than the real one if a pause lies in between.
    const since = b ? (b.time - a.time) * f : 0;

    if (sim.arena && a.arena) Object.assign(sim.arena, a.arena, { t: a.arena.t + since });
    for (const [id, frame] of this.deadZids) if (a.frame >= frame) this.deadZids.delete(id);
    // Only nearby zombies are known, the counter needs all of them
    sim.toSpawn = 0;
    let out = 0;
    for (let i = 0; i < a.zn; i++) {
      const id = a.zid[i]!;
      if (this.deadZids.has(id)) continue;
      const j = b?.index.get(id), fl = a.zflags[i]!, an = a.zanim[i]!;
      let x = a.zx[i]!, y = a.zy[i]!, rot = a.zrot[i]!;
      if (b && j !== undefined) { x = mix(x, b.zx[j]!); y = mix(y, b.zy[j]!); rot += angleDiff(b.zrot[j]!, rot) * f; }
      sim.zx[out] = sim.zpx[out] = x; sim.zy[out] = sim.zpy[out] = y; sim.zrot[out] = rot; sim.zid[out] = id;
      sim.ztype[out] = a.zkind[i]!; sim.zstate[out] = (fl >> 3) & 3; sim.zstun[out] = fl & 32 ? 1 : 0; sim.zflash[out] = fl & 64 ? 1 : 0; sim.zburn[out] = fl & 128 ? 1 : 0;
      const digs = a.digging.get(id);
      if (digs) { sim.zstate[out] = digs.state; sim.zt[out] = Math.max(0, digs.t - since); }
      // The place where she comes down stays where it is while she flies towards it
      if (digs?.mad !== undefined) { enrage(sim, out, digs.mad); sim.znext[out] = mix(digs.reach ?? 0, b?.digging.get(id)?.reach ?? digs.reach ?? 0); }
      sim.zwalk[out] = an & 3; const up = an >> 2, stands = up >= 32;
      sim.zrise[out] = stands ? 0 : Math.max(0, up / 30 - since);
      sim.zmark[out] = stands ? up & 3 : 0; sim.zchill[out] = stands && up & 4 ? 1 : 0; sim.zair[out] = stands && up & 8 ? 1 : 0; sim.zfly[out] = stands && up & 16 ? 1 : 0;
      sim.zelite[out] = a.elite.has(id) ? 1 : 0;
      sim.zwet[out] = a.wet.has(id) ? 1 : 0;
      sim.zmax[out] = 1; sim.zhp[out] = Math.max(0.001, a.boss.get(id) ?? 1);
      out++;
    }
    sim.zn = out;
    sim.toSpawn = Math.max(0, a.remaining - sim.remaining);
    // A teleport is a jump, however short it was: nobody must be shown sliding there
    const jumped = new Set(b?.events.flatMap((e) => ((e.t === 'ability' && (e.id === 'blink' || (e.id === 'clone' && e.strength > 0))) || leaps(e) ? [e.player] : [])));
    a.players.forEach((p, i) => {
      if (this.ownSet.has(i) && !p.bot) return;
      const q = sim.players[i]!, n = b?.players[i];      applyFast(q, p);
      // Keeps the tumble of others smooth between two snapshots
      if (n && n.roll <= p.roll) q.roll = mix(p.roll, n.roll);
      if (n && n.form <= p.form) q.form = mix(p.form, n.form);
      if (n && p.fly > 0 && n.fly <= p.fly) q.fly = mix(p.fly, Math.max(0, n.fly));
      if (n && n.alive && !jumped.has(i) && Math.hypot(n.x - p.x, n.y - p.y) < 200) { q.x = mix(p.x, n.x); q.y = mix(p.y, n.y); q.face = p.face + angleDiff(n.face, p.face) * f; }
      q.px = q.x; q.py = q.y; q.ex = 0; q.ey = 0;
    });
    // Acid flies in a straight line, so it can be shown where it will be when our own input reaches the server.
    // That makes dodging feel right in spite of the delay.
    const lead = since + Math.min(0.35, this.delay + this.rtt);
    const calm = calms(sim);
    sim.shots = a.shots
      .map((s) => { const ahead = lead * paceAt(calm, s.x, s.y, sim.fury), x = s.x + s.vx * ahead, y = s.y + s.vy * ahead; return { id: 0, x, y, px: x, py: y, vx: s.vx, vy: s.vy, life: 1, damage: 0 }; })
      .filter((s) => !sim.map.isSolid(s.x, s.y));
    sim.barrels = a.barrels.map((o) => ({ ...o, hp: 1 }));
    sim.crates = a.crates.map((o) => ({ ...o, hp: 1 }));
    sim.finds = a.finds;
    sim.drop = a.drop && { ...a.drop, t: Math.max(0, a.drop.t - since) };
    const g = a.generator, n = b?.generator;
    sim.generator = g && n && n.state === g.state ? { ...g, t: mix(g.t, n.t), face: g.face + angleDiff(n.face, g.face) * f } : g;
    sim.trophies = a.trophies;
    const later = new Map(b?.units.map((u) => [u.id, u]));
    sim.units = a.units.map((u) => {
      const n = later.get(u.id), x = n ? mix(u.x, n.x) : u.x, y = n ? mix(u.y, n.y) : u.y;
      return { ...u, x, y, px: x, py: y, face: n ? u.face + angleDiff(n.face, u.face) * f : u.face };
    });
    sim.zones = a.zones;
    sim.clods = a.clods.map((c) => ({ ...c, t: Math.max(0, c.t - since) }));
    // Those of the newest state: whether the key does anything is predicted
    sim.corpses = this.buffer.at(-1)!.corpses;
  }
}

function applyFast(p: Sim['players'][number], f: FastState): void {
  p.x = f.x; p.y = f.y; p.kx = f.kx; p.ky = f.ky; p.face = f.face; p.hp = f.hp; p.dash = f.dash; p.dashA = f.dashA; p.roll = f.roll; p.windup = f.windup; p.rage = f.rage; p.ram = f.ram; p.vanish = f.vanish; p.ambush = f.ambush; p.reel = f.reel; p.guard = f.guard; p.form = f.form; p.fly = f.fly; p.flyOf = f.flyOf; p.spotX = f.spotX; p.spotY = f.spotY; p.charge = f.charge; p.souls = f.souls; p.mend = f.mend; p.mendCd = f.mendCd; p.rush = f.rush; p.rushTier = f.rushTier; p.lifeline = f.lifeline; p.dose = f.dose; p.invuln = f.invuln;
  p.using = f.using; p.swap = f.swap; p.reload = f.reload; p.reload2 = f.reload2; p.storm = f.storm; p.slowmo = f.slowmo; p.raise = f.raise; p.worn = f.worn; p.stun = f.stun; p.slow = f.slow; p.follow = f.follow; p.spring = f.spring; p.backX = f.backX; p.backY = f.backY; p.burn = f.burn; p.money = f.money; p.buttons = f.buttons; p.alive = f.alive; p.gone = f.gone; p.moving = f.moving; p.active = f.active;
  p.ammo = [...f.ammo]; p.beat = [...f.beat]; p.stock = [...f.stock]; p.after = [...f.after]; p.weaponCd = [...f.weaponCd]; p.abilityCd = [...f.abilityCd];
}

/** Real WebSocket connection. lag adds artificial delay in milliseconds for testing. */
export function webSocketConnect(url: string, lag = 0): Connect {
  const wait = lag > 0 ? (fn: () => void) => { setTimeout(fn, lag / 2); } : (fn: () => void) => fn();
  return (h) => {
    let closed = false;
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (!closed) h.open(); };
    ws.onmessage = (e) => wait(() => { if (!closed) h.message(e.data as string | ArrayBuffer); });
    ws.onclose = () => { if (!closed) h.close(); };
    return { send: (d) => wait(() => { if (!closed && ws.readyState === WebSocket.OPEN) ws.send(d); }), close: () => { closed = true; ws.close(); } };
  };
}
