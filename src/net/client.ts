/**
 * Client side of an online game. Keeps a replica of the simulation that the renderer can draw like a local game:
 * - own players are predicted immediately and corrected as soon as the server answers
 * - everything else is shown slightly in the past, interpolated between two snapshots
 */
import { Inputs, Playout, RoundTrip, type Net, type NetError, type OpenOptions, type SessionEvents } from 'couchgames-sdk/net';
import { type CharacterId } from '../sim/content';
import { enrage } from '../sim/bosses/brood';
import { calms, paceAt } from '../sim/levels/bullettime';
import { sameField } from '../sim/fields';
import { gather } from '../sim/omens';
import { Sim, TICK, angleDiff, type GameEvent, type PlayerInput } from '../sim/sim';
import {
  DEFAULT_SETTINGS, decodeSnapshot, encodeInput, quantizeInput, reasonOf,
  type ClientMessage, type ErrorCode, type FastState, type MatchSettings, type NoticeKind, type Party, type Pause, type Profile, type Seat, type ServerMessage, type Snapshot, type Visit,
} from './protocol';
import { Parts } from './parts';

/** Opens the connection of couchgames-sdk/net. hello: Party or Visit, see protocol.ts */
export type Connect = (into: OpenOptions['into'], hello: unknown, events: SessionEvents) => Net;

export interface NetCallbacks {
  /** Code and own seats are known, or somebody came or went */
  seats(): void;
  /** A new run starts or we entered a running one */
  run(sim: Sim): void;
  /** The run is over and everybody is back in the lobby. Comes after seats(). lost: we were away meanwhile */
  lobby(lost: boolean): void;
  notice(kind: NoticeKind, pid: number): void;
  /** stalled: no snapshots are arriving. full: there is no place or no room yet, it goes on trying. Only in a visit. */
  status(s: 'connected' | 'stalled' | 'reconnecting' | 'full'): void;
  /** The session is over for us */
  end(code: ErrorCode): void;
}

/** Between two tries to get a place in a visit, longer and longer */
const RETRY_MS = 1000, MAX_RETRY_MS = 5000;
const GIVE_UP_MS = 85_000;
/** Nobody has answered the first time */
export const UNREACHABLE_MS = 12_000;
/** The connection may be gone for so long before anything is said. Somebody else computes by then, if that was the reason. */
export const AWAY_MS = 1000;
/** A correction moves an own player on screen by so many units in a step at most, which is a little more than walking does */
const SETTLE = 5;
/** Without a snapshot for this long, stop predicting the own player ahead of the server */
export const PREDICT_MS = 500;
/** Without a snapshot for this long in a running game, say so and freeze the picture */
export const STALL_MS = 1500;
/** Combat feedback events shown immediately on snapshot arrival instead of waiting behind the interpolation clock. */
const EARLY_EVENTS: ReadonlySet<GameEvent['t']> = new Set(['kill', 'explosion', 'dealt', 'hurt', 'down', 'frag']);
/** In a visit nobody types a code again, so it goes on trying as long as the page is open. After these it would not help. */
const FINAL: ReadonlySet<ErrorCode> = new Set(['version', 'taken', 'moved']);
/** What the connection says when it is over, in our words */
const ENDED: Partial<Record<NetError, ErrorCode>> = { broken: 'closed', away: 'busy' };
/** The name of the room of a visit, for couchgames-sdk/net */
export const roomOf = (visit: string): string => `rotbox visit ${visit}`;
/** What a visit says about itself right now. null: nobody sits at this screen. */
export type Hello = () => Visit | null;

export class NetGame {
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
  /** In the lobby, by player id: who is ready, and for whom nobody waits */
  ready = new Set<number>();
  private gone = new Set<number>();
  bots = new Set<number>();
  running = false;
  sim: Sim | null = null;
  shopLeft = 0;
  /** The pause as it is on screen, null while the game runs. by: player id of whoever paused. countdown: 0 while their menu is open, then 3, 2, 1. wait: seconds until others may continue */
  pause: Pause | null = null;
  /** Size of the last corrections in world units, for the debug display and tests */
  correction = 0;
  received = 0;

  private net: Net | null = null;
  /** Where this page is or was, for whoever is loaded again */
  place: { code: string; token: string } | null = null;
  /** What it said when it came. Not in a visit. */
  private party: Party | null = null;
  /** Only in a visit */
  private hello: Hello | null = null;
  private openedAt = 0;
  /** When the next try begins, 0: none */
  private retryAt = 0;
  private attempt = 0;
  private ended = false;
  /** Whoever computes cannot be reached since then, 0: they can */
  private lostAt = 0;
  private told = false;
  private heard = 0;
  private stalled = false;
  private hidden = false;
  /** One for as long as the page is open */
  private readonly inputs = new Inputs();
  private readonly parts = new Parts();
  /** The number of the run, see Snapshot */
  private run = 0;
  /** Nothing was heard on this page before */
  private first = true;
  /** What is on screen comes from before a gap, or from somebody who does not compute any more. The next snapshot begins anew. */
  private fresh = false;
  private buffer: Snapshot[] = [];
  /** Which moment of the server is on screen */
  private clock = new Playout(3 * TICK);
  private readonly trip = new RoundTrip();
  /** Zombies whose kill event was already shown before the interpolation clock caught up */
  private deadZids = new Map<number, number>();
  private early = new WeakSet<Snapshot>();

  /** From an input until the server's answer to it is here, in seconds, smoothed */
  get rtt(): number { return this.trip.seconds; }
  get code(): string { return this.net?.code ?? ''; }
  /** For this page after it was loaded again */
  get token(): string { return this.net?.token ?? ''; }
  /** Who computes the game right now. It changes by itself. */
  get computes(): Net['computes'] { return this.net?.computes ?? 'server'; }
  /** There and back to whoever computes, in whole ms, as the line has it. null: not measured yet. */
  get way(): number | null { const ms = this.net?.way ?? null; return ms === null ? null : Math.round(ms); }
  /** Another page computes, but there is no direct line to it: everything goes over the server */
  get relayed(): boolean { return this.net?.relayed ?? false; }
  /** The switch in the menu. Off: everybody in the room plays over the server. */
  allowDirect(on: boolean): void { this.net?.allowDirect(on); }
  private get mine(): boolean { return this.computes === 'me'; }
  /** Goes on in the next run: inputs of the last one may still be on their way, and the server only takes higher numbers */
  private seq = 0;
  private pending: { seq: number; inputs: PlayerInput[]; at: number }[] = [];
  private acc = 0;
  private started = false;
  private ownSet: ReadonlySet<number> = new Set();
  /** Our player with an open menu */
  private menu: number | null = null;
  /** Pause messages sent. Every snapshot says how many of them have been dealt with. */
  private asked = 0;
  /** Back again, but without a snapshot so far */
  private back = false;

  constructor(private readonly connect: Connect, private readonly cb: NetCallbacks, private readonly now: () => number = () => performance.now()) {}

  create(players: number, chars?: CharacterId[], profiles?: Profile[]): void {
    this.open({ create: true }, this.party = { players, chars, profiles });
  }
  join(code: string, players: number, chars?: CharacterId[], profiles?: Profile[]): void {
    this.open({ code }, this.party = { players, chars, profiles });
  }
  /** Back to the place that this page had before it was loaded again, or at least into the same room */
  resume(token: string, code: string, players: number, chars?: CharacterId[], profiles?: Profile[]): void {
    this.party = { players, chars, profiles };
    this.place = { token, code };
    this.open({ token }, null);
  }
  /**
   * Its place is gone, most likely because the server has begun anew. Everybody who was in the room meets under the same code again.
   * One try: false if that was it already, or if there never was a code.
   */
  private reopened(): boolean {
    const { place, party } = this;
    if (!place?.code || !party) return false;
    this.place = null;
    this.net?.leave();
    this.parts.clear();
    this.first = this.back = true;
    this.asked = 0;
    this.lostAt = 0;
    this.open({ code: place.code, again: true }, { ...party, players: this.own.length || party.players, ...(this.own.length && { chars: this.own.map((pid) => this.chars[pid]!), profiles: this.own.map((pid) => this.profiles[pid]!) }) });
    return true;
  }
  /** Out of the lobby of Couchgames. The places come back with what hello says, however long it takes and from whatever page. */
  visit(hello: Hello): void {
    this.hello = hello;
    this.tell();
  }
  /** Something about the people at this screen or their group has changed */
  tell(): void {
    if (this.ended || !this.hello) return;
    this.retryAt = 0;
    const visit = this.hello();
    if (this.net) { this.send(visit ? { t: 'visit', ...visit } : { t: 'aside' }); return; }
    if (visit) this.open({ name: roomOf(visit.visit) }, visit);
  }
  /** Another try in a moment */
  private again(): void {
    this.retryAt = this.now() + Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** Math.min(4, this.attempt++));
  }

  private open(into: OpenOptions['into'], hello: unknown): void {
    this.openedAt = this.now();
    const ours = () => !this.ended && this.net === net;
    const net: Net = this.net = this.connect(into, hello, {
      message: (data, quick) => {
        if (!ours()) return;
        const whole = quick ? data : this.parts.add(data);
        if (whole === null) return;
        if (typeof whole === 'string') this.text(JSON.parse(whole) as ServerMessage); else this.snapshot(whole);
      },
      changed: () => { if (ours()) this.follow(net); },
      anew: () => { if (ours()) this.renew(); },
      ended: (why, words) => {
        if (!ours()) return;
        this.net = null;
        this.refused(why === 'refused' ? reasonOf(words) : ENDED[why] ?? (why as ErrorCode));
      },
    });
  }
  /** Something about the connection has changed */
  private follow({ status }: Net): void {
    if (status === 'away') this.lostAt ||= this.now();
    if (status !== 'on' || !this.lostAt) return;
    this.lostAt = 0;
    this.heard = this.now();
    if (this.told) this.cb.status('connected');
    this.told = false;
  }
  /** Somebody else computes from now on, and says everything again. What is on screen stays there until then. */
  private renew(): void {
    this.parts.clear();
    this.pending = [];
    this.heard = this.now();
    this.fresh = true;
  }
  /** Says so if the connection is gone or no snapshots arrive, and gives up some time */
  watch(): void {
    if (this.ended) return;
    const now = this.now();
    if (this.retryAt && now >= this.retryAt) this.tell();
    if (this.net?.status === 'connecting' && !this.hello && now - this.openedAt > UNREACHABLE_MS) { this.finish('unreachable'); return; }
    if (this.lostAt) {
      if (!this.hello && now - this.lostAt > GIVE_UP_MS) { this.finish('lost'); return; }
      if (!this.told && !this.hidden && now - this.lostAt >= AWAY_MS) { this.told = true; this.stalled = false; this.cb.status('reconnecting'); }
      return;
    }
    if (this.hidden || !this.sim || !this.online || this.stalled || now - this.heard < STALL_MS) return;
    this.stalled = true;
    this.cb.status('stalled');
  }
  /** A tab in the background gets no frames or snapshots and must not count as lost */
  setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    if (!hidden) this.woke();
  }
  /** Back from the background or sleep: the first snapshot is always late */
  woke(): void {
    if (this.hidden || this.told) return;
    if (this.lostAt) this.lostAt = this.now();
    if (!this.stalled) this.heard = this.now();
  }
  /** No fresh state: the picture stands still */
  get frozen(): boolean {
    return this.stalled || this.told;
  }
  private refused(code: ErrorCode): void {
    if (code === 'lost' && this.reopened()) return;
    if (!this.hello || FINAL.has(code)) { this.finish(code); return; }
    const full = code === 'full' || code === 'busy';
    this.again();
    // Somebody else comes to this screen, but whoever leaves for them is still there. The others here just go on.
    if (full && this.net && this.own.length) return;
    this.cb.status(full ? 'full' : 'reconnecting');
  }

  /** Lobby only. Shown right away, the server confirms it with the next list of seats. */
  choose(pid: number, char: CharacterId): void {
    this.chars[pid] = char;
    this.send({ t: 'char', pid, char });
  }
  /** Lobby only, and shown right away as well */
  setReady(pid: number, on: boolean): void {
    if (on) this.ready.add(pid); else this.ready.delete(pid);
    this.send({ t: 'ready', pid, on });
  }
  /** Whether what this player plays with is gone. Safe to call repeatedly. */
  setGone(pid: number, on: boolean): void {
    if (!this.online || this.running || this.gone.has(pid) === on) return;
    if (on) this.gone.add(pid); else this.gone.delete(pid);
    this.send({ t: 'gone', pid, on });
  }
  /** Whom the lobby waits for, by player id */
  get missing(): number[] { return this.seats.flatMap((s, pid) => ((s === 'here' || s === 'remote') && !this.ready.has(pid) && !this.gone.has(pid) ? [pid] : [])); }
  /** Tells the server that this player opened their menu, null when it is closed. Safe to call repeatedly. */
  setMenu(pid: number | null): void {
    const was = this.menu;
    if (pid === was) return;
    this.menu = pid;
    this.ask(pid ?? was!, pid !== null);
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
    return !!this.net && !this.first && !this.lostAt;
  }
  send(msg: ClientMessage): void {
    this.net?.send(JSON.stringify(msg));
  }
  leave(): void {
    this.ended = true;
    this.net?.leave();
    this.net = null;
  }
  private finish(code: ErrorCode): void {
    if (this.ended) return;
    this.leave();
    this.cb.end(code);
  }

  private text(m: ServerMessage): void {
    switch (m.t) {
      case 'here':
        this.attempt = this.retryAt = 0;
        this.place = { code: this.code, token: this.token };
        this.renew();
        this.back ||= m.back;
        // Another page may have left a menu open
        if (this.first) this.asked = m.asked;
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
        this.ready = new Set(m.ready);
        this.gone = new Set(m.gone);
        if (this.first && this.asked && this.own.length) this.ask(this.own[0]!, false);
        this.first = false;
        if (!m.running && this.sim) { const lost = this.back; this.reopen(); this.cb.seats(); this.cb.lobby(lost); } else this.cb.seats();
        break;
      case 'run': {
        const coins = m.coins.map((c) => ({ ...c, px: c.x, py: c.y, vx: 0, vy: 0, age: 1, pull: false }));
        // The same one goes on: whoever looks at it notices nothing
        if (this.sim && this.match === m.match) {
          const known = new Map(this.sim.coins.map((c) => [c.id, c]));
          this.sim.coins = coins.map((c) => known.get(c.id) ?? c);
          this.fresh = true;
          break;
        }
        const sim = new Sim(m.seed, m.count, { mode: m.mode, rounds: m.rounds, difficulty: m.difficulty, friendlyFire: m.friendlyFire, fields: m.fields });
        sim.map.lay(m.field);
        sim.replica = true;
        sim.events = [];
        sim.barrels = [];
        sim.crates = [];
        sim.finds = [];
        sim.arrivals = [];
        sim.drop = null;
        sim.generator = null;
        sim.coins = coins;
        this.sim = sim;
        this.match = m.match;
        this.run = m.run;
        this.running = true;
        this.buffer = [];
        this.pending = [];
        this.fresh = true;
        this.trip.again();
        this.acc = 0;
        this.heard = this.now();
        this.cb.run(sim);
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
    this.events = [];
    this.bots = new Set();
    this.pause = null;
    this.shopLeft = 0;
    this.started = this.back = false;
    if (this.stalled) { this.stalled = false; this.cb.status('connected'); }
  }
  /** Before the first snapshot of whoever computes now */
  private begin(): void {
    this.fresh = this.started = false;
    this.buffer = [];
    this.deadZids.clear();
    this.clock = new Playout(3 * TICK);
  }

  private grow(count: number): void {
    const sim = this.sim!;
    while (sim.players.length < count) sim.addPlayer(sim.players.length);
  }

  private snapshot(data: Uint8Array): void {
    const sim = this.sim;
    if (!sim) return;
    this.received += data.byteLength;
    const ms = this.now(), now = ms / 1000, s = decodeSnapshot(data);
    if (s.run !== this.run) return;
    if (this.fresh) this.begin();
    const prev = this.buffer.at(-1);
    if (prev && s.frame <= prev.frame) return;
    this.heard = ms;
    if (this.stalled) { this.stalled = false; this.cb.status('connected'); }
    this.grow(s.players.length);
    if (this.back) {
      this.back = false;
      // Our pause is about to end because the connection was gone, but the menu is still open.
      // If somebody else has continued instead, the server refuses.
      if (this.menu !== null && s.pause?.countdown && this.own.includes(s.pause.by)) this.ask(this.menu, true);
    }
    // The shakier the line, the further we stay in the past. Not measured in a pause, because the shots on screen would move with it.
    if (prev) this.clock.arrive(s.frame * TICK, now, !s.pause && !this.pause); else this.clock.start(s.frame * TICK, now);
    this.buffer.push(s);
    // Show combat feedback right away instead of holding it behind the interpolation buffer
    if (this.started && !this.mine && this.buffer.length <= 15) {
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

  /** So far in the past is what others do on screen, in seconds */
  private get delay(): number {
    return this.mine ? 0 : this.clock.delay;
  }

  /** Takes over the server's state for own players and replays the inputs it has not seen yet. */
  private reconcile(s: Snapshot, sim: Sim): void {
    const done = this.pending.find((p) => p.seq === s.ack);
    if (done && !s.pause && !this.pause) this.trip.add(done.at, this.now() / 1000);
    this.pending = this.pending.filter((p) => p.seq > s.ack);
    // The screen still shows the pause: update() comes back here as soon as it is over
    if (this.pause && !s.pause) return;
    this.own.forEach((pid, i) => {
      const p = sim.players[pid], f = s.players[pid];
      if (!p || !f) return;
      const x = p.x, y = p.y, wasAlive = p.alive, bot = f.bot;
      applyFast(p, f);
      p.px = p.x; p.py = p.y; sim.before[pid] = null;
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
    const latest = newest.frame * TICK, shown = this.clock.advance(dt, this.now() / 1000, !!(this.pause || newest.pause));
    const reached = this.mine ? latest : shown;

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
        if (inputs.length === this.own.length && !this.frozen) {
          this.seq++;
          this.net?.send(this.inputs.next(encodeInput(this.seq, inputs, newest.frame)), 'quick');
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
    for (const pid of this.own) {
      const p = sim.players[pid], off = p ? Math.hypot(p.ex, p.ey) : 0;
      if (!p || !off) continue;
      const k = Math.max(0.86 ** steps, 1 - (SETTLE * steps) / off);
      p.ex *= k; p.ey *= k;
    }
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
    // It changes while the shop opens, and a page that was away may have missed that
    if (!sameField(sim.map.field, s.field)) { sim.map.lay(s.field); this.pending = []; }
    sim.map.setTipped(s.tipped);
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

    // The train of a new wave does not come out of the last one
    sim.rail = sim.railBefore = b && b.rail > a.rail ? mix(a.rail, b.rail) : a.rail;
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
      sim.zmire[out] = a.mired.has(id) ? 1 : 0;
      sim.zmax[out] = 1; sim.zhp[out] = Math.max(0.001, a.boss.get(id) ?? 1);
      out++;
    }
    sim.zn = out;
    sim.toSpawn = Math.max(0, a.remaining - sim.remaining);
    // A teleport is a jump, however short it was: nobody must be shown sliding there
    const jumped = new Set(b?.events.flatMap((e) => (e.t === 'ability' && (e.id === 'blink' || (e.id === 'clone' && e.strength > 0)) ? [e.player] : [])));
    a.players.forEach((p, i) => {
      if (this.ownSet.has(i) && !p.bot) return;
      const q = sim.players[i]!, n = b?.players[i];      applyFast(q, p);
      // Keeps the tumble of others smooth between two snapshots, and the turning of their bullet storm
      if (n && n.roll <= p.roll) q.roll = mix(p.roll, n.roll);
      if (n && n.form <= p.form) q.form = mix(p.form, n.form);
      if (n && p.storm > 0 && n.storm <= p.storm) q.storm = mix(p.storm, Math.max(0, n.storm));
      if (n && p.fly > 0 && n.fly <= p.fly) q.fly = mix(p.fly, Math.max(0, n.fly));
      if (n && n.alive && !jumped.has(i) && Math.hypot(n.x - p.x, n.y - p.y) < 200) { q.x = mix(p.x, n.x); q.y = mix(p.y, n.y); q.face = p.face + angleDiff(n.face, p.face) * f; }
      q.px = q.x; q.py = q.y; q.ex = 0; q.ey = 0; sim.before[i] = null;
    });
    // Acid flies in a straight line, so it can be shown where it will be when our own input reaches the server.
    // That makes dodging feel right in spite of the delay.
    const lead = since + Math.min(0.35, this.delay + this.rtt);
    const calm = calms(sim);
    sim.shots = a.shots
      .map((s) => { const ahead = lead * paceAt(calm, s.x, s.y, sim.fury), x = s.x + s.vx * ahead, y = s.y + s.vy * ahead; return { id: 0, x, y, px: x, py: y, vx: s.vx, vy: s.vy, life: 1, damage: 0 }; })
      .filter((s) => !sim.map.stops(s.x, s.y));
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
  p.x = f.x; p.y = f.y; p.kx = f.kx; p.ky = f.ky; p.face = f.face; p.hp = f.hp; p.dash = f.dash; p.dashA = f.dashA; p.roll = f.roll; p.windup = f.windup; p.rage = f.rage; p.ram = f.ram; p.vanish = f.vanish; p.ambush = f.ambush; p.reel = f.reel; p.guard = f.guard; p.form = f.form; p.fly = f.fly; p.flyOf = f.flyOf; p.spotX = f.spotX; p.spotY = f.spotY; p.charge = f.charge; p.sling = f.sling; p.side = f.side; p.slingT = f.slingT; p.hubX = f.hubX; p.hubY = f.hubY; p.spare = f.spare; p.markX = f.markX; p.markY = f.markY; p.hum = f.hum; p.humT = f.humT; p.souls = f.souls; p.mend = f.mend; p.mendCd = f.mendCd; p.rush = f.rush; p.rushTier = f.rushTier; p.lifeline = f.lifeline; p.dose = f.dose; p.invuln = f.invuln;
  p.using = f.using; p.swap = f.swap; p.reload = f.reload; p.reload2 = f.reload2; p.storm = f.storm; p.slowmo = f.slowmo; p.raise = f.raise; p.worn = f.worn; p.stun = f.stun; p.slow = f.slow; p.follow = f.follow; p.spring = f.spring; p.backX = f.backX; p.backY = f.backY; p.burn = f.burn; p.money = f.money; p.buttons = f.buttons; p.alive = f.alive; p.gone = f.gone; p.moving = f.moving; p.active = f.active;
  p.ammo = [...f.ammo]; p.beat = [...f.beat]; p.stock = [...f.stock]; p.after = [...f.after]; p.weaponCd = [...f.weaponCd]; p.abilityCd = [...f.abilityCd];
}
