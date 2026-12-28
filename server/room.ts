/** One online session. The server owns the game state, so the run goes on no matter who disconnects. */
import { forfeit } from '../src/sim/arena';
import { Bots, botInput, botShop } from '../src/sim/bot';
import { ARENA, toCharacter, type CharacterId } from '../src/sim/content';
import { WORLD_H, WORLD_W } from '../src/sim/map';
import { loadSim, saveSim } from '../src/sim/save';
import { BTN_ALL, Sim, type GameEvent, type PlayerInput } from '../src/sim/sim';
import {
  DEFAULT_SETTINGS, MAX_PLAYERS, SNAPSHOT_TICKS, Writer, cleanProfile, decodeInput, encodeSnapshot, readSettings, slowState, statistics,
  type ClientMessage, type ErrorCode, type MatchSettings, type NoticeKind, type Profile, type Seat, type ServerMessage, type Visit,
} from '../src/net/protocol';
import { InputQueue, type InputKind } from '../src/net/shared/inputs';
import { Pace, type PaceLimits } from '../src/net/shared/pace';
import { Guests } from './guests';

/** A disconnected player's character is played by a bot for this long, then the slot becomes free. A room that nobody has played in waits as long for somebody to return. */
export const GRACE_SECONDS = 90;
/** A game that somebody has played in waits this long for somebody to return. */
export const EMPTY_SECONDS = 180;
/** Whoever has not done anything for this long has only forgotten to close the page. See Room.playing */
export const IDLE_SECONDS = 15 * 60;
/** So many events wait for a connection that does not keep up. After that it gets the whole state once it is free again. */
export const MOST_EVENTS = 2000;
export const SHOP_SECONDS = 60;
/** The host has so long to decide at the goal, then the run ends there */
export const GOAL_SECONDS = 60;
/** Computer players buy this long after the shop has opened */
const BOT_SHOP_SECONDS = 1.5;
/** From closing the menu until the game goes on */
export const COUNTDOWN_SECONDS = 3;
/** Whoever is not there any more loses the round after this time. Nobody plays for them in the arena. */
export const FORFEIT_SECONDS = 5;
/** A pause this old can be ended by anybody else in the room. At most 255, it is sent as one byte. */
export const PAUSE_SECONDS = 60;
/** For so long after such an end the same player cannot pause again, counted from the end of the countdown */
export const REPAUSE_SECONDS = 5;
const HZ = 60;
const NEUTRAL: PlayerInput = { mx: 0, my: 0, buttons: 0 };
/** Snapshots for one device: over the server so many bytes per second at most, which is 60 of them in the first waves and 30 in the late ones. ms: a step may take 16.7 */
const PACE: PaceLimits = { hz: HZ, bytes: 140_000, busy: [3, 5, 8], apart: 4 }, PACE_NEAR: PaceLimits = { ...PACE, bytes: 200_000 };
/** What everybody at one device does in one step */
const INPUTS: InputKind<PlayerInput[]> = {
  buttons: (all) => all.map((i) => i.buttons),
  press: (all, buttons) => all.map((i, n) => ({ ...i, buttons: buttons[n]! })),
  still: (all) => all.every((i) => !i.mx && !i.my),
};

/** What a room needs from a network connection. Tests use a fake one. */
export interface Link {
  send(data: string | Uint8Array<ArrayBuffer>, unreliable?: boolean): void;
  /** Bytes waiting to be sent. Slow connections skip snapshots instead of falling behind. */
  readonly backlog: number;
  /** Local or LAN link: may get more bytes */
  readonly fast?: boolean;
}

export interface SavedRoom {
  code: string;
  seed: number;
  match: string;
  frame: number;
  played: boolean;
  playing: boolean;
  shopTicks: number;
  counted: number;
  chars: CharacterId[];
  settings: MatchSettings;
  settled: boolean;
  pause: { memberIdx: number; pid: number; left: number | null; open: number } | null;
  barred: { memberIdx: number; pid: number; by: number; left: number } | null;
  members: { token: string; own: number[]; profiles: Profile[]; people: string[]; awayFor: number; idle: number }[];
  sim: unknown | null;
}

export interface Member {
  link: Link | null;
  readonly token: string;
  own: number[];
  /** In the order of own */
  profiles: Profile[];
  /** Who they are for the lobby of Couchgames, in the order of own. Empty in a room with a code. */
  people: string[];
  queue: InputQueue<PlayerInput[]>;
  pace: Pace;
  /** The frame of the newest snapshot that this device had when it sent its last input. null: it does not send any right now */
  seen: number | null;
  /** Ticks since the last input arrived */
  silent: number;
  awayFor: number;
  /** Ticks since the last thing this person did on purpose, while they are connected */
  idle: number;
  /** What their last input was holding, to notice when that changes */
  held: PlayerInput[];
  /** Pause messages on this connection, modulo 256. Tells the client which snapshots already contain the answer. */
  asked: number;
  sentSlow: string[];
  /** When that was looked at last, and what everybody had in their hands */
  slowAt: number;
  slowKey: string;
  /** Events waiting for the next snapshot */
  events: GameEvent[];
  /** Too many of them: none are collected any more, the whole state comes instead */
  behind: boolean;
}

const writer = new Writer();
/** In a visit the lobby decides who sits where, and what they are called */
const BY_LOBBY: ReadonlySet<unknown> = new Set(['add', 'drop', 'profile']);

/** Generates a v4 UUID without requiring a Secure Context (crypto.randomUUID is HTTPS/localhost-only in browsers). */
function makeUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The browser sends an input 60 times a second, whether anybody is there or not. The aim does not count: it changes by itself when others push the player around. */
const moved = (a: PlayerInput, b: PlayerInput): boolean => a.mx !== b.mx || a.my !== b.my || a.buttons !== b.buttons;

export class Room {
  readonly members: Member[] = [];
  sim: Sim | null = null;
  private seed = 0;
  private match = '';
  private frame = 0;
  /** Ticks since the last one was gone */
  emptyFor = 0;
  /** Somebody has done something in a run, not only started it */
  private played = false;
  /** Ticks in the shop, or at the goal */
  private shopTicks = 0;
  /** The round in the arena that has had its countdown */
  private counted = 0;
  /** Somebody has opened their menu. left: ticks until the game goes on, null while the menu is still open. open: ticks it has been open. member: null at the start of a round */
  private pause: { member: Member | null; pid: number; left: number | null; open: number } | null = null;
  /** Somebody else has ended the pause of this player. left: ticks until they may pause again */
  private barred: { member: Member; pid: number; by: number; left: number } | null = null;
  /** Chosen character by player id */
  private chars: CharacterId[] = [];
  private settings: MatchSettings = DEFAULT_SETTINGS;
  /** Those of the host, or somebody has changed them. Before that they are only what the first device brought along. */
  private settled = false;
  /** Plays the seats that are bots. Not to be confused with botInput, which takes over for people. */
  private bots = new Bots(0);

  /** guests: the room belongs to a visit from the lobby of Couchgames. It has no code then, and only people of the visit come in. */
  constructor(readonly code: string, private readonly makeSeed: () => number, private readonly pauseSeconds = PAUSE_SECONDS, private readonly guests: Guests | null = null) {}

  /** True when the room can be deleted */
  get dead(): boolean {
    return this.members.length === 0 || this.emptyFor > (this.played ? EMPTY_SECONDS : GRACE_SECONDS) * HZ;
  }

  get connected(): boolean {
    return this.members.some((m) => m.link);
  }

  /**
   * True while a new version of the server would take the game away from somebody: a person who has done something lately,
   * or one who had when they lost the connection and can still come back. Bots are no members. A run that has ended at the
   * goal because nobody has decided does not count, until somebody does something again.
   */
  get playing(): boolean {
    return !this.dead && this.members.some((m) => m.idle <= IDLE_SECONDS * HZ);
  }

  private taken(): Set<number> {
    return new Set(this.members.flatMap((m) => m.own));
  }

  /** Seats without a person, those of bots last */
  private freeSeats(): number[] {
    const taken = this.taken(), bot = (i: number) => Number(!!this.sim?.players[i]?.cpu);
    return Array.from({ length: MAX_PLAYERS }, (_, i) => i).filter((i) => !taken.has(i)).sort((a, b) => bot(a) - bot(b));
  }

  /** Who may change the settings: the host of the lobby or the creator, or whoever is next when they are gone */
  private get host(): Member | undefined {
    const there = this.members.filter((m) => m.link);
    return there.find((m) => this.guests && m.people.includes(this.guests.host)) ?? there[0];
  }

  private newMember(link: Link | null, token: string): Member {
    // A visit that only stands open does not count as playing: nobody has done anything for it
    return { link, token, own: [], profiles: [], people: [], queue: new InputQueue(INPUTS), pace: this.paceOf(link), seen: null, silent: 0, awayFor: 0, idle: this.guests ? IDLE_SECONDS * HZ + 1 : 0, held: [], asked: 0, sentSlow: [], slowAt: 0, slowKey: '', events: [], behind: false };
  }
  private paceOf(link: Link | null): Pace { return new Pace(link?.fast ? PACE_NEAR : PACE); }
  /** New people take part in a run that is going on */
  private enter(sim: Sim, pids: readonly number[]): void {
    // Player ids have to stay contiguous
    for (const pid of [...pids].sort((a, b) => a - b)) {
      while (sim.players.length < pid) sim.removePlayer(sim.addPlayer(sim.players.length).id);
      // A person who takes the place of a bot gets its character
      const bot = sim.players[pid];
      if (bot?.cpu) Object.assign(bot, { cpu: null, ready: false, buttons: BTN_ALL });
      else sim.addPlayer(pid, this.chars[pid]);
    }
  }

  /** chars and profiles come straight from the browser, one per new player */
  join(link: Link, token: string, count: number, chars?: unknown, profiles?: unknown): Member | 'full' {
    // Whoever comes back with the code gets the characters that bots are looking after (longest-away first)
    // In the lobby they keep their place while there are others: most likely they are sending the code to whoever comes now.
    const away = !this.sim && this.freeSeats().length >= count ? [] : this.members.filter((m) => !m.link).sort((a, b) => b.awayFor - a.awayFor);
    const vacant = away.reduce((n, m) => n + m.own.length, 0);
    if (count < 1 || vacant + this.freeSeats().length < count) return 'full';
    const own: number[] = [];
    let returned = 0;
    for (const m of away)
      while (m.own.length && own.length < count) { own.push(m.own.shift()!); m.profiles.shift(); returned++; }
    for (const m of away) if (!m.own.length) this.members.splice(this.members.indexOf(m), 1);
    // Seats just taken back are not in any member yet, so they would still count as free
    const fresh = this.freeSeats().filter((pid) => !own.includes(pid)).slice(0, count - own.length);
    own.push(...fresh);
    // Characters taken back from bots stay what they were, only the person is a new one
    const wanted: unknown[] = Array.isArray(chars) ? chars : [], people: unknown[] = Array.isArray(profiles) ? profiles : [];
    fresh.forEach((pid, i) => { this.chars[pid] = toCharacter(wanted[returned + i]); });
    const member: Member = { ...this.newMember(link, token), own, profiles: own.map((_, i) => cleanProfile(people[i])) };
    this.members.push(member);
    if (this.sim) this.enter(this.sim, fresh);
    this.send(member, { t: 'room', code: this.code, token });
    this.welcome(member);
    own.forEach((pid, i) => this.notice(i < returned ? 'returned' : 'joined', pid, member));
    return member;
  }

  /**
   * A device out of the lobby: for the first time, after its line broke, or because something about its people has changed.
   * old: who it was until now. Places belong to people and not to devices, so they come along wherever somebody goes on.
   */
  arrive(link: Link, token: string, old: Member | null, visit: Visit): Member | ErrorCode {
    const guests = this.guests!, sitting = this.members.flatMap((m) => m.people), admitted = guests.admit(visit, sitting);
    if (typeof admitted === 'string') return admitted;
    const { seats, news } = admitted, holder = (id: string) => this.members.find((m) => m.people.includes(id));
    // Whoever is not in the newest list has left, nobody waits for them
    if (news) for (const id of sitting) if (!guests.has(id)) this.vacate(holder(id)!, id);
    const fresh = seats.filter((s) => !holder(s.id));
    if (fresh.length > this.freeSeats().length) return 'full';
    const known = old && this.members.includes(old) ? old : null, member = known ?? this.newMember(link, token), first = !this.members.length;
    if (!known) this.members.push(member);
    // Somebody goes on at another device, which may not have said so yet
    for (const id of [...member.people]) if (!seats.some((s) => s.id === id)) this.setAside(member, id);
    const before = member.own.join(), pids = this.freeSeats(), back: number[] = [], joined: number[] = [];
    const own = seats.map((s) => {
      const from = holder(s.id);
      if (from) { if (!from.link) back.push(from.own[from.people.indexOf(s.id)]!); return this.take(from, s.id, member); }
      const pid = pids.shift()!;
      this.chars[pid] = s.char;
      joined.push(pid);
      return pid;
    });
    Object.assign(member, { own, people: seats.map((s) => s.id), profiles: seats.map((s) => s.profile) });
    if (own.join() !== before) this.forgetInputs(member);
    if (!this.settled && !this.sim && (first || member.people.includes(guests.host))) {
      this.settings = visit.settings;
      this.settled = member.people.includes(guests.host);
    }
    if (this.sim) this.enter(this.sim, joined);
    if (known) this.sendSeats(); else { this.send(member, { t: 'room', code: this.code, token }); this.welcome(member); }
    for (const pid of back) this.notice('returned', pid, member);
    for (const pid of joined) this.notice('joined', pid, member);
    return member;
  }
  /** Inputs belong to the people who sat there when they were sent */
  private forgetInputs(m: Member): void { m.queue.clear(); m.held = []; m.silent = 0; m.seen = null; }
  /** Takes somebody away from a device and returns their player id. A page without anybody is told why. */
  private take(from: Member, id: string, to: Member): number {
    const i = from.people.indexOf(id), pid = from.own[i]!;
    if (from === to) return pid;
    if (this.pause?.pid === pid) this.release(from);
    if (this.barred?.pid === pid) this.barred.member = to;
    to.idle = Math.min(to.idle, from.idle);
    for (const list of [from.people, from.own, from.profiles]) list.splice(i, 1);
    this.forgetInputs(from);
    if (from.own.length) return pid;
    this.members.splice(this.members.indexOf(from), 1);
    this.send(from, { t: 'error', code: 'moved' });
    from.link = null;
    return pid;
  }
  /** Nobody sits at a device for them right now, but they are still in the group: like a lost line */
  private setAside(m: Member, id: string): void {
    const there = this.newMember(null, ''), i = m.people.indexOf(id);
    there.profiles = [m.profiles[i]!];
    there.people = [id];
    // The device itself stays in the room, it is about to get other people
    this.members.push(there);
    if (this.pause?.pid === m.own[i]) this.release(m);
    there.own = m.own.splice(i, 1);
    m.people.splice(i, 1);
    m.profiles.splice(i, 1);
    there.idle = m.idle;
  }
  /** Somebody has left the group */
  private vacate(m: Member, id: string): void {
    if (m.own.length < 2) { this.leave(m); return; }
    const i = m.people.indexOf(id), pid = m.own[i]!;
    if (this.pause?.pid === pid) this.release(m);
    for (const list of [m.people, m.own, m.profiles]) list.splice(i, 1);
    this.forgetInputs(m);
    this.sim?.removePlayer(pid);
    for (const o of this.members) this.send(o, { t: 'notice', kind: 'left', pid });
    this.sendSeats();
  }

  resume(link: Link, token: string): Member | null {
    const m = this.members.find((x) => x.token === token);
    if (!m) return null;
    const was = m.link;
    m.link = link;
    m.queue.reset(); m.pace = this.paceOf(link); m.seen = null; m.silent = 0; m.awayFor = 0; m.asked = 0;
    // The menu may have been closed in the meantime. If not, the client asks again.
    this.release(m);
    this.send(m, { t: 'room', code: this.code, token });
    this.welcome(m);
    // The message may have got lost with the old connection
    if (this.barred?.member === m) this.send(m, { t: 'notice', kind: 'continued', pid: this.barred.by });
    if (!was) m.own.forEach((pid) => this.notice('returned', pid, m));
    return m;
  }

  private welcome(m: Member): void {
    m.sentSlow = [];
    m.events = [];
    m.behind = false;
    this.sendSeats();
    if (this.sim) this.sendRun(m);
  }

  /** The connection is gone, the character stays for a while. In the lobby only the last one keeps the place, and with it the room. In a visit everybody does. */
  disconnect(m: Member): void {
    if (!this.members.includes(m)) return;
    m.link = null;
    m.awayFor = 0;
    if (!this.guests && !this.sim && this.connected) { this.leave(m); return; }
    this.release(m);
    m.own.forEach((pid) => this.notice('dropped', pid, m));
    this.sendSeats();
  }

  leave(m: Member): void {
    const i = this.members.indexOf(m);
    if (i < 0) return;
    this.members.splice(i, 1);
    this.release(m);
    for (const pid of m.own) {
      this.sim?.removePlayer(pid);
      this.notice('left', pid, m);
    }
    this.sendSeats();
  }

  /** Whoever has paused the game closes the menu or is gone: the countdown starts. */
  private release(m: Member): void {
    if (this.pause?.member === m && this.pause.left === null) this.pause.left = COUNTDOWN_SECONDS * HZ;
  }

  /** Seconds until somebody else may end the open pause */
  private get pauseWait(): number {
    return this.pause?.left === null ? Math.max(0, Math.ceil(this.pauseSeconds - this.pause.open / HZ)) : 0;
  }

  /** Called when a player opens their menu, and again when they come back with an open one. */
  private hold(m: Member, pid: number): void {
    const old = this.pause;
    if (!this.sim || this.sim.phase === 'goal' || this.sim.phase === 'over' || (this.barred?.member === m && this.barred.pid === pid)) return;
    // A countdown belongs to nobody any more, an open menu to its owner
    if (old?.left === null && old.member !== m) return;
    this.pause = { member: m, pid, left: null, open: old?.member === m ? old.open : 0 };
  }

  /** Somebody else continues for the owner of the pause, who may have walked away. */
  private overrule(pid: number): void {
    const { pause } = this;
    if (!pause?.member || pause.left !== null || pid === pause.pid || this.pauseWait) return;
    this.release(pause.member);
    this.barred = { member: pause.member, pid: pause.pid, by: pid, left: (COUNTDOWN_SECONDS + REPAUSE_SECONDS) * HZ };
    this.send(pause.member, { t: 'notice', kind: 'continued', pid });
  }

  /** This person has done something on purpose */
  private active(m: Member): void {
    m.idle = 0;
    if (this.sim) this.played = true;
  }

  message(m: Member, msg: ClientMessage): void {
    if (this.guests && BY_LOBBY.has(msg.t)) return;
    // An open menu is reported by itself after a reconnect, everything else is somebody pressing something
    if (msg.t !== 'pause') this.active(m);
    const mine = (pid: unknown): pid is number => typeof pid === 'number' && m.own.includes(pid);
    switch (msg.t) {
      case 'add': {
        const free = this.freeSeats();
        if (this.sim || !free.length) return;
        m.own.push(free[0]!);
        m.profiles.push(cleanProfile(msg.profile));
        this.chars[free[0]!] = toCharacter(msg.char);
        this.sendSeats();
        break;
      }
      case 'drop':
        if (this.sim || !mine(msg.pid) || m.own.length < 2) return;
        m.profiles = m.profiles.filter((_, i) => m.own[i] !== msg.pid);
        m.own = m.own.filter((p) => p !== msg.pid);
        this.sendSeats();
        break;
      case 'profile':
        if (!mine(msg.pid)) return;
        m.profiles[m.own.indexOf(msg.pid)] = cleanProfile(msg.profile);
        this.sendSeats();
        break;
      case 'char':
        if (this.sim || !mine(msg.pid)) return;
        this.chars[msg.pid] = toCharacter(msg.char);
        this.sendSeats();
        break;
      case 'settings':
        if (m !== this.host || (this.sim && this.sim.phase !== 'over')) return;
        this.settings = readSettings(msg.settings);
        this.settled = true;
        this.sendSeats();
        break;
      case 'start':
        if (!this.sim || this.sim.phase === 'over' || (this.sim.phase === 'goal' && m === this.host)) this.start();
        break;
      case 'goOn':
        if (m !== this.host || this.sim?.phase !== 'goal') return;
        this.shopTicks = 0;
        this.sim.goOn();
        break;
      case 'lobby':
        if (!this.sim || !mine(msg.pid) || (this.sim.phase !== 'over' && m !== this.host)) return;
        this.reopen(this.sim);
        this.notice('others', msg.pid, m);
        break;
      case 'buy':
        if (!this.pause && mine(msg.pid) && Number.isInteger(msg.index)) this.sim?.buy(msg.pid, msg.index, msg.slot === 1 ? 1 : 0);
        break;
      case 'lock': if (!this.pause && mine(msg.pid) && Number.isInteger(msg.index)) this.sim?.lock(msg.pid, msg.index, !!msg.on); break;
      case 'heal': if (!this.pause && mine(msg.pid)) this.sim?.heal(msg.pid); break;
      case 'level': if (!this.pause && mine(msg.pid)) this.sim?.levelUp(msg.pid, msg.place, msg.rung); break;
      case 'reroll': if (!this.pause && mine(msg.pid)) this.sim?.reroll(msg.pid); break;
      case 'ready': if (!this.pause && mine(msg.pid)) this.sim?.setReady(msg.pid, !!msg.on); break;
      case 'pause':
        m.asked = (m.asked + 1) & 255; // refused ones count as well, they are answered
        if (!mine(msg.pid)) return;
        if (msg.on) { this.hold(m, msg.pid); return; }
        this.release(m);
        if (this.pause?.member === m) this.pause.open = 0; // closed on purpose: the next pause is a new one
        break;
      case 'continue': if (mine(msg.pid)) this.overrule(msg.pid); break;
      case 'leave': this.leave(m); break;
    }
  }

  input(m: Member, data: Uint8Array): void {
    const d = decodeInput(data);
    // In the lobby they are left over from the last run
    if (!this.sim || !d || d.inputs.length !== m.own.length || !m.queue.add(d.seq, d.inputs)) return;
    m.silent = 0;
    m.seen = this.frame - ((this.frame - d.seen) & 255);
    if (d.inputs.some((x, i) => moved(x, m.held[i] ?? NEUTRAL))) this.active(m);
    m.held = d.inputs;
  }

  /** Back to the lobby, with the same people, characters and settings. Whoever is not connected leaves, as always in a lobby, but not in a visit. */
  private reopen(sim: Sim): void {
    // Whoever has taken the place of a bot has played its character
    for (const m of this.members) for (const pid of m.own) this.chars[pid] = sim.players[pid]!.char;
    this.sim = null;
    this.pause = this.barred = null;
    this.dropAway();
    for (const m of this.members) { this.forgetInputs(m); m.events = []; m.behind = false; m.sentSlow = []; }
    this.sendSeats();
  }

  private dropAway(): void {
    if (!this.guests) for (const m of this.members.filter((x) => !x.link)) this.leave(m);
  }

  private start(): void {
    // Whoever is still away from the lobby is not in the run
    if (!this.sim) this.dropAway();
    // Nobody can fight alone. The lobby says so.
    if (this.settings.mode === 'arena' && this.taken().size + this.settings.bots.length < 2) return;
    // Close gaps so that player ids start at 0 again
    let next = 0;
    const chars: CharacterId[] = [];
    for (const m of this.members) m.own = m.own.map((pid) => { chars[next] = toCharacter(this.chars[pid]); return next++; });
    this.chars = chars;
    this.seed = this.makeSeed();
    this.match = makeUuid();
    const { mode, rounds, friendlyFire } = this.settings, bots = this.settings.bots.slice(0, MAX_PLAYERS - next);
    this.sim = new Sim(this.seed, next + bots.length, { characters: [...chars, ...bots.map((b) => b.char)], mode, rounds, friendlyFire });
    bots.forEach((b, i) => { this.sim!.players[next + i]!.cpu = b.skill; });
    this.bots = new Bots(this.seed);
    this.shopTicks = 0;
    this.counted = 0;
    this.pause = this.barred = null;
    for (const m of this.members) { m.queue.reset(); m.seen = null; m.sentSlow = []; m.events = []; m.behind = false; m.silent = 0; }
    this.sendSeats();
    for (const m of this.members) this.sendRun(m);
  }

  // ── Loop ─────────────────────────────────────────────────────────

  /** load: ms that all rooms of this server take for one step, on average */
  tick(load = 0): void {
    this.frame++;
    for (const m of this.members) if (m.link) m.idle++;
    if (!this.connected) { this.emptyFor++; return; } // nobody is watching: pause
    this.emptyFor = 0;
    for (const m of [...this.members]) if (!m.link && ++m.awayFor > GRACE_SECONDS * HZ) this.leave(m);
    const sim = this.sim;
    if (!sim) return;

    if (this.barred && --this.barred.left <= 0) this.barred = null;
    if (this.pause?.left === 0 || sim.phase === 'goal' || sim.phase === 'over') this.pause = null;
    if (sim.arena && sim.phase === 'wave' && this.counted !== sim.wave) {
      this.counted = sim.wave;
      this.pause ??= { member: null, pid: 0, left: ARENA.countdown * HZ, open: 0 };
    }
    this.advance(sim);

    const events = sim.events;
    sim.events = [];
    if (events.length) for (const m of this.members) if (m.link && !m.behind) this.collectEvents(m, events);
    // Nobody aims at anything in the shop
    const least = sim.phase === 'wave' || sim.phase === 'cleared' ? 1 : SNAPSHOT_TICKS;
    for (const m of this.members) {
      if (!m.link) continue;
      const age = m.seen === null ? null : this.frame - m.seen;
      if (m.pace.due(this.frame, load, { backlog: m.link.backlog, age }, least)) this.snapshot(m, sim);
    }
  }

  private collectEvents(m: Member, events: GameEvent[]): void {
    m.events.push(...events.filter((e) => e.t !== 'dealt' || m.own.includes(e.player)));
    if (m.events.length <= MOST_EVENTS) return;
    m.events = [];
    m.behind = true;
  }

  /** One tick of whatever is going on: a pause, a fight or the shop */
  private advance(sim: Sim): void {
    if (this.pause) {
      if (this.pause.left === null) this.pause.open++; else this.pause.left--;
      for (const m of this.members) this.discard(m);
      return;
    }
    if (sim.phase === 'wave' || sim.phase === 'cleared') {
      this.shopTicks = 0;
      const inputs: PlayerInput[] = sim.players.map(() => NEUTRAL);
      for (const m of this.members) this.collect(m, sim, inputs);
      sim.step(this.bots.drive(sim, inputs));
      return;
    }
    for (const m of this.members) { m.queue.clear(); m.seen = null; }
    if (sim.phase === 'shop') this.shop(sim);
    if (sim.phase === 'goal') this.goal(sim);
  }

  /** Inputs that arrive in a pause are used up, so that nobody walks or shoots with them later. Not sending any is no silence. */
  private discard(m: Member): void {
    m.queue.clear();
    m.seen = null;
    if (!this.isBot(m)) m.silent = 0;
  }

  /** Takes exactly one input per tick, so client and server calculate the same steps, see InputQueue. */
  private collect(m: Member, sim: Sim, inputs: PlayerInput[]): void {
    m.silent++;
    const now = m.queue.next();
    // Disconnected, or the browser tab is in the background: a bot keeps the character alive
    const bot = this.isBot(m);
    if (sim.arena && Math.max(m.silent, m.awayFor) > FORFEIT_SECONDS * HZ) for (const pid of m.own) forfeit(sim, sim.players[pid]!);
    m.own.forEach((pid, i) => { inputs[pid] = bot ? botInput(sim, pid) : m.silent > 20 ? NEUTRAL : now?.[i] ?? NEUTRAL; });
  }

  /** In the arena nobody plays for somebody else */
  private isBot(m: Member): boolean {
    if (this.sim?.arena) return false;
    return !m.link || m.silent > 3 * HZ;
  }

  /** Shopping for somebody who is not there. In the arena they keep their gold. */
  private standIn(sim: Sim, pid: number): void {
    if (sim.arena) sim.setReady(pid, true);
    else botShop(sim, pid);
  }

  private shop(sim: Sim): void {
    if (this.shopTicks === 0) for (const m of this.members) m.silent = 0;
    this.shopTicks++;
    for (const m of this.members) if (!m.link && this.shopTicks > HZ * 2) m.own.forEach((pid) => { if (sim.phase === 'shop' && !sim.players[pid]!.ready) this.standIn(sim, pid); });
    if (this.shopTicks > BOT_SHOP_SECONDS * HZ) this.bots.shop(sim);
    if (this.shopTicks > SHOP_SECONDS * HZ) for (const p of sim.players) if (sim.phase === 'shop') sim.setReady(p.id, true);
  }

  /** Waits for the host, but not forever */
  private goal(sim: Sim): void {
    if (++this.shopTicks <= GOAL_SECONDS * HZ) return;
    sim.stop();
    for (const m of this.members) m.idle = IDLE_SECONDS * HZ + 1;
  }
  /** Seconds left in the shop or at the goal */
  private get left(): number {
    const most = this.sim?.phase === 'shop' ? SHOP_SECONDS : this.sim?.phase === 'goal' ? GOAL_SECONDS : 0;
    return Math.max(0, Math.ceil(most - this.shopTicks / HZ));
  }

  // ── Sending ──────────────────────────────────────────────────────

  private send(m: Member, msg: ServerMessage): void {
    m.link?.send(JSON.stringify(msg));
  }

  private notice(kind: NoticeKind, pid: number, except: Member): void {
    for (const m of this.members) if (m !== except) this.send(m, { t: 'notice', kind, pid });
  }

  private sendSeats(): void {
    const count = Math.max(MAX_PLAYERS, this.sim?.players.length ?? 0), host = this.host;
    // Before the start: the seats the bots are going to take
    const free = this.freeSeats().slice(0, this.settings.bots.length);
    const bots = this.sim ? this.sim.players.filter((p) => p.cpu && !p.gone).map((p) => p.id) : free;
    const profiles = Array.from({ length: count }, () => cleanProfile(null));
    const people = this.guests && Array.from({ length: count }, (): string | null => null);
    for (const m of this.members) m.own.forEach((pid, i) => { profiles[pid] = m.profiles[i]!; if (people) people[pid] = m.people[i]!; });
    for (const m of this.members) {
      const seats: Seat[] = Array.from({ length: count }, (_, i) => (bots.includes(i) ? 'bot' : 'empty'));
      for (const o of this.members) for (const pid of o.own) seats[pid] = o === m ? 'here' : o.link ? 'remote' : 'away';
      const chars = seats.map((_, i) => toCharacter(this.sim?.players[i]?.char ?? this.settings.bots[free.indexOf(i)]?.char ?? this.chars[i]));
      this.send(m, { t: 'seats', seats, chars, profiles, own: m.own, ...(people ? { people } : {}), running: !!this.sim, settings: this.settings, host: m === host });
    }
  }

  private sendRun(m: Member): void {
    const sim = this.sim!;
    m.sentSlow = [];
    m.slowKey = '';
    this.send(m, { t: 'run', match: this.match, seed: this.seed, count: sim.players.length, mode: sim.arena ? 'arena' : 'waves', rounds: sim.arena?.rounds ?? 0, friendlyFire: sim.friendlyFire, coins: sim.coins.map(({ id, x, y, value }) => ({ id, x, y, value })) });
    this.sendSlow(m, sim);
  }

  /** Experience grows with every hit, so this is not looked at more than 20 times a second, unless somebody has something else in their hands */
  private sendSlow(m: Member, sim: Sim): void {
    const key = sim.phase + sim.players.map((p) => [...p.weapons, ...p.abilities].map((x) => x.id + x.tier).join() + !!p.aside).join();
    if (key === m.slowKey && this.frame - m.slowAt < SNAPSHOT_TICKS) return;
    m.slowKey = key;
    m.slowAt = this.frame;
    const score = sim.phase === 'shop' || sim.phase === 'goal' || sim.phase === 'over';
    for (const p of sim.players) {
      const s = { ...slowState(p, score), ...(score && m.own.includes(p.id) ? statistics(p) : {}) }, json = JSON.stringify(s);
      if (m.sentSlow[p.id] === json) continue;
      m.sentSlow[p.id] = json;
      this.send(m, { t: 'player', pid: p.id, s });
    }
  }

  private snapshot(m: Member, sim: Sim): void {
    if (!m.link) return;
    if (m.behind) { m.behind = false; this.sendRun(m); } else this.sendSlow(m, sim);
    const events = m.events;
    m.events = [];
    const bots = new Set(this.members.filter((x) => this.isBot(x)).flatMap((x) => x.own));
    const pause = this.pause && { by: this.pause.pid, countdown: this.pause.left === null ? 0 : Math.floor(this.pause.left / HZ) + 1, wait: this.pauseWait };
    const data = encodeSnapshot(writer, sim, {
      frame: this.frame, ack: m.queue.ack, pause, asked: m.asked, shopLeft: this.left,
      area: this.area(m, sim), bots, events, own: new Set(m.own),
    });
    m.pace.sent(this.frame, data.length);
    m.link.send(data, events.length === 0);
  }

  // ── Checkpointing (for LAN host failover) ────────────────────────

  saveHeader(simData: unknown | null): SavedRoom {
    const idxOf = (m: Member | null) => (m ? this.members.indexOf(m) : -1);
    return {
      code: this.code,
      seed: this.seed,
      match: this.match,
      frame: this.frame,
      played: this.played,
      playing: this.playing,
      shopTicks: this.shopTicks,
      counted: this.counted,
      chars: [...this.chars],
      settings: this.settings,
      settled: this.settled,
      pause: this.pause ? { memberIdx: idxOf(this.pause.member), pid: this.pause.pid, left: this.pause.left, open: this.pause.open } : null,
      barred: this.barred ? { memberIdx: idxOf(this.barred.member), pid: this.barred.pid, by: this.barred.by, left: this.barred.left } : null,
      members: this.members.map((m) => ({
        token: m.token, own: [...m.own], profiles: m.profiles, people: [...m.people], awayFor: m.awayFor, idle: m.idle,
      })),
      sim: simData,
    };
  }

  save(): SavedRoom {
    const raw = this.saveHeader(this.sim ? saveSim(this.sim) : null);
    return JSON.parse(JSON.stringify(raw)) as SavedRoom;
  }

  static restore(saved: SavedRoom, makeSeed: () => number, pauseSeconds = PAUSE_SECONDS, dropToken?: string): Room {
    return Room.restoreWithSim(saved, saved.sim ? loadSim(saved.sim) : null, makeSeed, pauseSeconds, dropToken);
  }

  static restoreWithSim(saved: SavedRoom, sim: Sim | null, makeSeed: () => number, pauseSeconds = PAUSE_SECONDS, dropToken?: string): Room {
    const room = new Room(saved.code, makeSeed, pauseSeconds);
    room.seed = saved.seed;
    room.match = saved.match;
    room.frame = saved.frame;
    room.played = saved.played;
    room.shopTicks = saved.shopTicks;
    room.counted = saved.counted;
    room.chars = [...saved.chars];
    room.settings = readSettings(saved.settings);
    room.settled = saved.settled;
    room.bots = new Bots(saved.seed);
    room.sim = sim;
    const mapIdx = new Map<number, Member>();
    saved.members.forEach((m, i) => {
      if (!room.sim && m.token === dropToken) return;
      const awayFor = m.token === dropToken ? Math.max(m.awayFor, 3 * HZ) : m.awayFor;
      const member: Member = {
        ...room.newMember(null, m.token),
        own: [...m.own], profiles: structuredClone(m.profiles), people: [...m.people], awayFor, idle: m.idle,
      };
      room.members.push(member);
      mapIdx.set(i, member);
    });
    if (saved.pause) {
      const owner = saved.pause.memberIdx >= 0 ? mapIdx.get(saved.pause.memberIdx) ?? null : null;
      const dropped = owner && owner.token === dropToken;
      room.pause = { member: owner, pid: saved.pause.pid, left: dropped && saved.pause.left === null ? COUNTDOWN_SECONDS * HZ : saved.pause.left, open: saved.pause.open };
    }
    if (saved.barred) {
      const target = mapIdx.get(saved.barred.memberIdx);
      if (target) room.barred = { member: target, pid: saved.barred.pid, by: saved.barred.by, left: saved.barred.left };
    }
    return room;
  }

  /** The part of the arena this member can see, plus some margin. Dead players watch the others. */
  private area(m: Member, sim: Sim): { l: number; r: number; t: number; b: number } {
    let watch = sim.players.filter((p) => p.alive && m.own.includes(p.id));
    if (!watch.length) watch = sim.players.filter((p) => p.alive);
    if (!watch.length) return { l: -1, t: -1, r: WORLD_W + 1, b: WORLD_H + 1 };
    const xs = watch.map((p) => p.x), ys = watch.map((p) => p.y);
    // The camera stops at the arena border and then shows more on the other side
    const l = Math.min(WORLD_W - 1700, Math.min(...xs) - 1000), r = Math.max(1700, Math.max(...xs) + 1000);
    const t = Math.min(WORLD_H - 1000, Math.min(...ys) - 620), b = Math.max(1000, Math.max(...ys) + 620);
    return { l, r, t, b };
  }
}
