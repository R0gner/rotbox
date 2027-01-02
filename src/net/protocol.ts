/**
 * Wire format shared by the browser and the game server.
 * Rare messages (lobby, shop, inventories) are JSON text frames. Inputs and snapshots are compact binary frames.
 */
import type { BotSkill } from '../sim/bot';
import type { Arena } from '../sim/arena';
import { ABILITIES, ARENA, BOT_SKILLS, DIFFICULTIES, type Difficulty, ITEMS, MAX_PLAYERS, WEAPONS, Z_BROOD, Z_EGG, Z_DIGGER, Z_LOOTER, isBoss, type ItemId, toCharacter, weapon, type AbilityId, type CharacterId, type WeaponId } from '../sim/content';
import { rising, type Corpse } from '../sim/corpses';
import { BARREL_KINDS, type BarrelKind } from '../sim/barrels';
import { BROOD_DEEDS, furious } from '../sim/bosses/brood';
import { DIGGER_DEEDS, type Clod } from '../sim/bosses/digger';
import type { Trophy } from '../sim/spoils';
import { CRATE_KINDS, FIND_KINDS, type Crate, type Find } from '../sim/crates';
import { GENERATOR_NEWS, GENERATOR_STATES, type Generator } from '../sim/generator';
import type { Drop } from '../sim/supply';
import type { Place } from '../sim/learning';
import { SOURCE, SOURCES, roundTally } from '../sim/tally';
import { UNIT_KINDS, ZONE_KINDS, type Unit, type Zone } from '../sim/units';
import type { HitKind } from '../sim/dealt';
import type { Coin } from '../sim/coins';
import { FIELD_CHOICES, THEME_CHOICES, THEME_IDS, type Field, type FieldChoice } from '../sim/fields';
import { BTN_ALL, MODES, type BlockKind, type GameEvent, type GameSetup, type Mode, type Phase, type Player, type PlayerInput, type Sim } from '../sim/sim';

/** In the shop the server sends a snapshot every n simulation ticks: 60 / 3 = 20 per second. In a fight it is up to every one of them, see Pace. */
export const SNAPSHOT_TICKS = 3;
export { MAX_PLAYERS };

/** A computer player as people have set it up */
export interface BotChoice { char: CharacterId; skill: BotSkill }
/** What can be chosen before a game, on one screen and in the online lobby */
export interface MatchSettings extends Pick<GameSetup, 'friendlyFire' | 'mode' | 'rounds' | 'difficulty' | 'fields' | 'theme'> {
  /** In the order of their seats, after the people. Whoever finds no seat waits until people leave: the last ones first. */
  bots: BotChoice[];
}
export const DEFAULT_SETTINGS: MatchSettings = { mode: 'waves', rounds: ARENA.usual, difficulty: 'medium', friendlyFire: false, fields: 'boss', theme: 'mixed', bots: [] };

const record = (v: unknown) => (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
function readBot(v: unknown): BotChoice {
  const { char, skill } = record(v);
  return { char: toCharacter(char), skill: typeof skill === 'string' && Object.hasOwn(BOT_SKILLS, skill) ? (skill as BotSkill) : 'normal' };
}
/** Settings from outside, a client or the browser storage: whatever is not valid gets its default. */
export function readSettings(v: unknown): MatchSettings {
  const { mode, rounds, friendlyFire, difficulty, fields, theme, bots, skill } = record(v);
  // Older versions only stored how many bots there are, with one skill for all of them
  const count = typeof bots === 'number' && bots < MAX_PLAYERS ? bots : 0;
  const all: unknown[] = Array.isArray(bots) ? bots.slice(0, MAX_PLAYERS - 1) : Array.from({ length: count }, () => ({ skill }));
  return { mode: MODES.find((m) => m === mode) ?? 'waves', rounds: ARENA.rounds.find((n) => n === rounds) ?? ARENA.usual, difficulty: DIFFICULTIES.find((d) => d === difficulty) ?? 'medium', friendlyFire: friendlyFire === true, fields: FIELD_CHOICES.find((f) => f === fields) ?? DEFAULT_SETTINGS.fields, theme: THEME_CHOICES.find((c) => c === theme) ?? DEFAULT_SETTINGS.theme, bots: all.map(readBot) };
}

export const NAME_LENGTH = 12;
/** Names come from other people: only visible characters, short, on one line. Empty means no name. Not safe as HTML. */
export const cleanName = (s: unknown): string =>
  typeof s !== 'string' ? '' : [...s.slice(0, 200).normalize('NFC').replace(/\s+/gu, ' ').replace(/\p{C}/gu, '').trim()].slice(0, NAME_LENGTH).join('').trim();

/** What somebody plays with */
export const DEVICE_KINDS = ['keyboard', 'pad', 'touch'] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];
/** What the others see of a player */
export interface Profile { name: string; device: DeviceKind | null; /** Only of people from the lobby of Couchgames, like #2463d6 */ color?: string }
export function cleanProfile(p: unknown): Profile {
  const { name, device, color } = (typeof p === 'object' && p ? p : {}) as Record<string, unknown>;
  return { name: cleanName(name), device: DEVICE_KINDS.find((k) => k === device) ?? null, ...(typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? { color } : {}) };
}

/** Somebody the lobby of Couchgames has sent. key: secret, whoever has it gets this place, also from another device. */
export interface Guest { id: string; key: string; char: CharacterId; profile: Profile }
/** Who is in the group of the lobby, as one device knows it. The highest revision is right. host: decides for all */
export interface GuestList { revision: number; host: string; people: string[] }
export interface Visit { visit: string; seats: Guest[]; group: GuestList; /** Of this device. They count if it is the first one, or that of the host. */ settings: MatchSettings }

const isText = (v: unknown, most: number, least = 1): v is string => typeof v === 'string' && v.length >= least && v.length <= most;
function readGuest(v: unknown): Guest | null {
  const { id, key, char, profile } = record(v);
  return isText(id, 80) && isText(key, 200) ? { id, key, char: toCharacter(char), profile: cleanProfile(profile) } : null;
}
/** From outside. null: no page of ours says that. */
export function readVisit(v: unknown): Visit | null {
  const { visit, seats, group, settings } = record(v), { revision, host, people } = record(group);
  if (!isText(visit, 200, 8) || !Array.isArray(seats) || !seats.length || seats.length > MAX_PLAYERS) return null;
  const all = seats.map(readGuest).filter((g) => g !== null);
  if (all.length < seats.length || new Set(all.map((g) => g.id)).size < all.length) return null;
  if (!Number.isSafeInteger(revision) || !isText(host, 80, 0) || !Array.isArray(people) || people.length > 50 || !people.every((id) => isText(id, 80))) return null;
  return { visit, seats: all, group: { revision: revision as number, host, people: people as string[] }, settings: readSettings(settings) };
}

/** Only with the lobby of Couchgames: taken: somebody else has this place, moved: the same people play on another page now */
const ERRORS = ['notFound', 'full', 'version', 'busy', 'unreachable', 'lost', 'closed', 'taken', 'moved', 'refused', 'idle'] as const;
export type ErrorCode = (typeof ERRORS)[number];
/** What a game says when it lets nobody in. In words that this page does not know: refused */
export const reasonOf = (words: unknown): ErrorCode => ERRORS.find((e) => e === words) ?? 'refused';

/** Statistics for the shop. They are finished by then, and only the players at the receiving screen get their own. */
export type Statistics = Pick<Player, 'last' | 'total'>;
export const statistics = (p: Player): Statistics => ({ last: roundTally(p.last), total: roundTally(p.total) });

/** Player data that changes rarely. Sent as JSON only when it differs from the last version. */
export type SlowState = Pick<Player, 'char' | 'weapons' | 'used' | 'aside' | 'abilities' | 'stats' | 'items' | 'fresh' | 'grown' | 'offers' | 'rerolls' | 'medkits' | 'ready' | 'kills' | 'damage' | 'cpu'> & Partial<Statistics>;
/** Experience in whole numbers: it grows with every hit and every use, and what is needed for a level is a whole number as well */
const learnt = <T extends Player['weapons'] | Player['abilities']>(all: T) => all.map((w) => (w.xp === undefined ? w : { ...w, xp: Math.floor(w.xp) })) as T;
export function slowState(p: Player, withScore: boolean): SlowState {
  return {
    char: p.char, weapons: learnt(p.weapons), used: withScore ? p.used : [0, 0, 0, 0], aside: p.aside && { ...p.aside, weapons: learnt(p.aside.weapons) }, abilities: learnt(p.abilities), stats: p.stats, items: p.items, fresh: p.fresh, grown: p.grown, offers: p.offers, rerolls: p.rerolls, medkits: p.medkits, ready: p.ready, cpu: p.cpu,
    kills: withScore ? p.kills : 0, damage: withScore ? Math.round(p.damage) : 0,
  };
}

/** bot: a computer player, or in the lobby a seat one will take. A person can still have it. */
export type Seat = 'here' | 'remote' | 'away' | 'bot' | 'empty';
/** A lobby seat that a person can still take */
export const isOpen = (s: Seat): boolean => s === 'empty' || s === 'bot';

/** What a device says about itself when it comes in, one entry for every player there */
export interface Party { players: number; chars?: CharacterId[]; profiles?: Profile[] }

export type ClientMessage =
  /** Out of the lobby of Couchgames, whenever something about the group has changed. The browser sends it by itself. */
  | ({ t: 'visit' } & Visit)
  /** The same, but nobody sits at this screen any more */
  | { t: 'aside' }
  | { t: 'add'; char?: CharacterId; profile?: Profile }
  | { t: 'profile'; pid: number; profile: Profile }
  | { t: 'drop'; pid: number }
  | { t: 'char'; pid: number; char: CharacterId }
  | { t: 'settings'; settings: MatchSettings }
  | { t: 'start' }
  /** Only the host, at the goal: the run goes on without an end */
  | { t: 'goOn' }
  /** The run is over, everybody goes back to the lobby. After a defeat anybody may do it, before that only the host. pid: who wants it */
  | { t: 'lobby'; pid: number }
  | { t: 'buy'; pid: number; index: number; slot: 0 | 1 }
  | { t: 'lock'; pid: number; index: number; on: boolean }
  | { t: 'heal'; pid: number }
  /** The next level of something this player carries. rung: which of its two forms, where there are two */
  | { t: 'level'; pid: number; place: Place; rung?: number }
  | { t: 'reroll'; pid: number }
  /** In the lobby: this player has chosen. In the shop: they have bought what they want. */
  | { t: 'ready'; pid: number; on: boolean }
  /** In the lobby: what this player plays with is gone or asleep, so nobody waits for them. The browser sends it by itself. */
  | { t: 'gone'; pid: number; on: boolean }
  /** This player has opened or closed their menu */
  | { t: 'pause'; pid: number; on: boolean }
  /** This player ends the pause of somebody else, which has to be open for a while */
  | { t: 'continue'; pid: number };

/** continued: only for whoever had paused the game, pid is who ended that. others: pid has led everybody back to the lobby, to choose other characters */
export type NoticeKind = 'joined' | 'left' | 'dropped' | 'returned' | 'continued' | 'others';

export type ServerMessage =
  /** Before everything that a device needs when it has come in, or when somebody else computes the game. asked: see Snapshot. back: it was away until now */
  | { t: 'here'; asked: number; back: boolean }
  /** seats, chars, profiles and people by player id. people: who it is for the lobby of Couchgames, only in a room of a visit. own lists the player ids that belong to the receiver in the order of its devices */
  | { t: 'seats'; seats: Seat[]; chars: CharacterId[]; profiles: Profile[]; own: number[]; people?: (string | null)[]; running: boolean; settings: MatchSettings; host: boolean; /** Player ids, in the lobby only: see `ready` and `gone` above */ ready: number[]; gone: number[] }
  /** match: another one for every run, the same for everybody in it. run: the same in short, see Snapshot */
  | { t: 'run'; match: string; run: number; seed: number; count: number; mode: Mode; rounds: number; difficulty: Difficulty; friendlyFire: boolean; fields: FieldChoice; field: Field; coins: Pick<Coin, 'id' | 'x' | 'y' | 'value'>[] }
  | { t: 'player'; pid: number; s: SlowState }
  | { t: 'notice'; kind: NoticeKind; pid: number }
  | { t: 'error'; code: ErrorCode };

// ── Binary helpers ─────────────────────────────────────────────────

const POS = 25; // world units are sent in steps of 1/25
const TAU = Math.PI * 2;

export class Writer {
  private buf = new Uint8Array(32768);
  private view = new DataView(this.buf.buffer);
  pos = 0;
  private need(n: number): void {
    if (this.pos + n <= this.buf.length) return;
    const next = new Uint8Array(this.buf.length * 2);
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(next.buffer);
  }
  u8(v: number): void { this.need(1); this.view.setUint8(this.pos, v); this.pos += 1; }
  i8(v: number): void { this.need(1); this.view.setInt8(this.pos, v); this.pos += 1; }
  u16(v: number): void { this.need(2); this.view.setUint16(this.pos, v, true); this.pos += 2; }
  u32(v: number): void { this.need(4); this.view.setUint32(this.pos, v, true); this.pos += 4; }
  f32(v: number): void { this.need(4); this.view.setFloat32(this.pos, v, true); this.pos += 4; }
  coord(v: number): void { this.u16(Math.min(65535, Math.max(0, Math.round(v * POS)))); }
  angle(a: number): void { this.u16(Math.round((((a % TAU) + TAU) % TAU) / TAU * 65535)); }
  /** Overwrites a count that was only known later */
  patch16(at: number, v: number): void { this.view.setUint16(at, v, true); }
  bytes(): Uint8Array<ArrayBuffer> { return this.buf.slice(0, this.pos); }
}

export class Reader {
  private view: DataView;
  pos = 0;
  constructor(data: Uint8Array | ArrayBuffer) {
    this.view = data instanceof ArrayBuffer ? new DataView(data) : new DataView(data.buffer, data.byteOffset, data.byteLength);
  }
  get left(): number { return this.view.byteLength - this.pos; }
  u8(): number { return this.view.getUint8(this.pos++); }
  i8(): number { return this.view.getInt8(this.pos++); }
  u16(): number { const v = this.view.getUint16(this.pos, true); this.pos += 2; return v; }
  u32(): number { const v = this.view.getUint32(this.pos, true); this.pos += 4; return v; }
  f32(): number { const v = this.view.getFloat32(this.pos, true); this.pos += 4; return v; }
  coord(): number { return this.u16() / POS; }
  angle(): number { const a = (this.u16() / 65535) * TAU; return a > Math.PI ? a - TAU : a; }
}

// ── Inputs ─────────────────────────────────────────────────────────

/** Bits above the buttons of an input: an aim direction follows */
const AIM = 32;

const q = (v: number) => Math.round(Math.min(1, Math.max(-1, v)) * 127);

/** Rounds an input exactly like the wire does, so that prediction and server calculate the same thing. */
export function quantizeInput(i: PlayerInput): PlayerInput {
  const out: PlayerInput = { mx: q(i.mx) / 127, my: q(i.my) / 127, buttons: i.buttons & BTN_ALL };
  if (i.ax !== undefined && i.ay !== undefined) { out.ax = q(i.ax) / 127; out.ay = q(i.ay) / 127; }
  return out;
}

/** seen: the frame of the newest snapshot here, of which the last eight bits are sent. So the server knows how far behind the line is. */
export function encodeInput(seq: number, inputs: readonly PlayerInput[], seen = 0): Uint8Array<ArrayBuffer> {
  const w = new Writer();
  w.u32(seq);
  w.u8(inputs.length);
  for (const i of inputs) {
    const aim = i.ax !== undefined && i.ay !== undefined;
    w.i8(q(i.mx)); w.i8(q(i.my));
    w.u8((i.buttons & BTN_ALL) | (aim ? AIM : 0));
    if (aim) { w.i8(q(i.ax!)); w.i8(q(i.ay!)); }
  }
  w.u8(seen & 255);
  return w.bytes();
}

/** Returns null for malformed data. */
export function decodeInput(data: Uint8Array): { seq: number; inputs: PlayerInput[]; seen: number } | null {
  try {
    const r = new Reader(data), seq = r.u32(), n = r.u8(), inputs: PlayerInput[] = [];
    if (n > MAX_PLAYERS) return null;
    for (let k = 0; k < n; k++) {
      const mx = r.i8() / 127, my = r.i8() / 127, b = r.u8(), i: PlayerInput = { mx, my, buttons: b & BTN_ALL };
      if (b & AIM) { i.ax = r.i8() / 127; i.ay = r.i8() / 127; }
      inputs.push(i);
    }
    return { seq, inputs, seen: r.u8() };
  } catch {
    return null;
  }
}

// ── Events ─────────────────────────────────────────────────────────

const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];
/** 'hit' and 'spark' are missing on purpose: clients create them themselves. */
const EVENTS = ['shot', 'swing', 'kill', 'explosion', 'spit', 'splash', 'hurt', 'down', 'drop', 'coin', 'dash', 'bolt', 'ability', 'windup', 'spawn', 'wave', 'cleared', 'shop', 'buy', 'over', 'reload', 'insert', 'reloaded', 'dry', 'fury', 'dodge', 'saved', 'appear', 'broken', 'leech', 'ignite', 'block', 'drawn', 'chip', 'revived', 'healed', 'frag', 'touchdown', 'tool', 'surge', 'spared', 'bet', 'form', 'dealt', 'crate', 'reel', 'prize', 'spent', 'barrel', 'looter', 'gathered', 'goal', 'supply', 'generator', 'trophy', 'award', 'claim', 'brood', 'grave', 'topple', 'train', 'catches'] as const;


function writeEvent(w: Writer, e: GameEvent): boolean {
  const type = (EVENTS as readonly string[]).indexOf(e.t);
  if (type < 0) return false;
  w.u8(type);
  switch (e.t) {
    case 'shot': w.coord(e.x); w.coord(e.y); w.angle(e.a); w.u8(WEAPON_IDS.indexOf(e.weapon)); w.i8(e.player); w.u8(e.mode ?? 0); if (weapon(e.weapon).draw) w.u8(Math.round((e.draw ?? 1) * 255)); break;
    case 'swing': w.u8(e.player); w.u8(WEAPON_IDS.indexOf(e.weapon)); w.u8(Math.min(255, e.hits)); w.u8(e.mode ?? 0); break;
    case 'form': w.u8(SOURCE[e.of]); w.u8(e.tier | (e.seen ? 128 : 0)); w.u8(e.kind); w.coord(e.x); w.coord(e.y); w.angle(e.a); w.u8(e.n); w.i8(e.player); break;
    case 'dealt': w.u8(e.player); w.coord(e.x); w.coord(e.y); w.u16(Math.min(65535, e.dmg)); w.u8(e.how); break;
    case 'kill': w.u16(e.id ?? 0); w.coord(e.x); w.coord(e.y); w.angle(e.a); w.u8(e.type); w.u16(Math.min(65535, e.force)); break;
    case 'train': w.u8(e.what === 'comes' ? 0 : 1); w.coord(e.x); w.coord(e.y); break;
    case 'topple': w.u8(e.n); w.coord(e.x); w.coord(e.y); break;
    case 'explosion': w.coord(e.x); w.coord(e.y); w.u16(e.r); w.u8(e.acid ? 1 : 0); break;
    case 'spit': case 'splash': case 'chip': case 'trophy': w.coord(e.x); w.coord(e.y); break;
    case 'tool': w.u8(e.player); w.u8(WEAPON_IDS.indexOf(e.weapon)); w.coord(e.x); w.coord(e.y); break;
    case 'barrel': w.u8(BARREL_KINDS.indexOf(e.kind)); w.coord(e.x); w.coord(e.y); w.u16(e.r); break;
    case 'supply': case 'looter': w.coord(e.x); w.coord(e.y); w.u8(e.gone ? 1 : 0); break;
    case 'generator': w.coord(e.x); w.coord(e.y); w.u8(GENERATOR_NEWS.indexOf(e.how)); break;
    case 'leech': w.u8(e.player); w.coord(e.x); w.coord(e.y); break;
    case 'hurt': w.u8(e.player); w.u16(Math.min(65535, Math.round(e.dmg))); break;
    case 'down': case 'dash': case 'dodge': case 'saved': case 'appear': case 'drawn': case 'revived': case 'touchdown': case 'spared': case 'reel': case 'spent': w.u8(e.player); break;
    case 'crate': w.u8(CRATE_KINDS.indexOf(e.kind) | (e.open ? 128 : 0)); w.coord(e.x); w.coord(e.y); break;
    case 'award': w.u8(e.player); w.u8(ITEM_IDS.indexOf(e.id)); w.coord(e.x); w.coord(e.y); break;
    case 'surge': w.u8(e.player); w.u8(e.by); break;
    case 'catches': w.coord(e.x); w.coord(e.y); w.coord(e.tx); w.coord(e.ty); break;
    case 'bolt': w.coord(e.x); w.coord(e.y); w.coord(e.tx); w.coord(e.ty); w.u8(e.n); break;
    case 'healed': w.u8(e.player); w.u8(Math.min(255, Math.round(e.hp))); break;
    case 'reload': case 'insert': case 'reloaded': case 'dry': case 'prize': w.u8(e.player); w.u8(WEAPON_IDS.indexOf(e.weapon)); break;
    case 'drop': w.u32(e.id); w.coord(e.x); w.coord(e.y); w.f32(e.vx); w.f32(e.vy); w.f32(e.value); break;
    case 'coin': w.u32(e.id); w.coord(e.x); w.coord(e.y); w.f32(e.value); break;
    case 'ability': w.u8(e.player); w.u8(ABILITY_IDS.indexOf(e.id)); w.coord(e.x); w.coord(e.y); w.u8(Math.round(e.strength * 255)); break;
    case 'windup': w.coord(e.x); w.coord(e.y); w.u8(e.r); break;
    case 'ignite': w.coord(e.x); w.coord(e.y); w.u8(e.r); w.u8(e.big ? 1 : 0); break;
    case 'spawn': w.coord(e.x); w.coord(e.y); w.u8(e.type); break;
    case 'block': w.u8(e.player); w.u8(e.how); break;
    case 'broken': w.u8(UNIT_KINDS.indexOf(e.kind)); w.coord(e.x); w.coord(e.y); break;
    case 'wave': w.u16(e.n); w.u8(e.bosses.length); for (const b of e.bosses) w.u8(b); break;
    case 'brood': w.u8(BROOD_DEEDS.indexOf(e.what)); w.coord(e.x); w.coord(e.y); break;
    case 'grave': w.u8(DIGGER_DEEDS.indexOf(e.what)); w.coord(e.x); w.coord(e.y); w.angle(e.a); break;
    case 'cleared': w.u16(e.n); w.f32(e.lost); break;
    case 'gathered': w.u8(e.player); w.f32(e.hp); break;
    case 'bet': w.u8(e.player); w.u8(ITEM_IDS.indexOf(e.id)); w.u8(e.won ? 1 : 0); break;
    case 'buy': w.u8(e.player); w.u8(e.ok ? 1 : 0); break;
    case 'frag': w.u8(e.player); w.i8(e.by); w.u16(e.gold); break;
  }
  return true;
}

function readEvent(r: Reader): GameEvent {
  const t = EVENTS[r.u8()];
  switch (t) {
    case 'shot': {
      const shot = { t, x: r.coord(), y: r.coord(), a: r.angle(), weapon: WEAPON_IDS[r.u8()]!, player: r.i8() }, mode = r.u8();
      // Bows also say how far they were drawn
      const draw = weapon(shot.weapon).draw ? r.u8() : 255;
      return { ...shot, ...(mode && { mode }), ...(draw < 255 && { draw: draw / 255 }) };
    }
    case 'swing': {
      const swing = { t, player: r.u8(), weapon: WEAPON_IDS[r.u8()]!, hits: r.u8() }, mode = r.u8();
      return mode ? { ...swing, mode } : swing;
    }
    case 'form': {
      const of = SOURCES[r.u8()]!, tier = r.u8();
      return { t, of, tier: tier & 127, kind: r.u8(), x: r.coord(), y: r.coord(), a: r.angle(), n: r.u8(), player: r.i8(), seen: tier > 127 };
    }
    case 'dealt': return { t, player: r.u8(), x: r.coord(), y: r.coord(), dmg: r.u16(), how: r.u8() as HitKind };
    case 'kill': return { t, id: r.u16(), x: r.coord(), y: r.coord(), a: r.angle(), type: r.u8(), force: r.u16() };
    case 'train': return { t, what: r.u8() ? 'passes' : 'comes', x: r.coord(), y: r.coord() };
    case 'topple': return { t, n: r.u8(), x: r.coord(), y: r.coord() };
    case 'explosion': return { t, x: r.coord(), y: r.coord(), r: r.u16(), acid: r.u8() === 1 };
    case 'spit': case 'splash': case 'chip': case 'trophy': return { t, x: r.coord(), y: r.coord() };
    case 'tool': return { t, player: r.u8(), weapon: WEAPON_IDS[r.u8()]!, x: r.coord(), y: r.coord() };
    case 'leech': return { t, player: r.u8(), x: r.coord(), y: r.coord() };
    case 'hurt': return { t, player: r.u8(), dmg: r.u16() };
    case 'down': case 'dash': case 'dodge': case 'saved': case 'appear': case 'drawn': case 'revived': case 'touchdown': case 'spared': case 'reel': case 'spent': return { t, player: r.u8() };
    case 'crate': { const kind = r.u8(); return { t, kind: CRATE_KINDS[kind & 127]!, x: r.coord(), y: r.coord(), open: kind > 127 }; }
    case 'barrel': return { t, kind: BARREL_KINDS[r.u8()]!, x: r.coord(), y: r.coord(), r: r.u16() };
    case 'generator': return { t, x: r.coord(), y: r.coord(), how: GENERATOR_NEWS[r.u8()]! };
    case 'supply': case 'looter': return { t, x: r.coord(), y: r.coord(), gone: r.u8() === 1 };
    case 'award': return { t, player: r.u8(), id: ITEM_IDS[r.u8()]!, x: r.coord(), y: r.coord() };
    case 'surge': return { t, player: r.u8(), by: r.u8() };
    case 'catches': return { t, x: r.coord(), y: r.coord(), tx: r.coord(), ty: r.coord() };
    case 'bolt': return { t, x: r.coord(), y: r.coord(), tx: r.coord(), ty: r.coord(), n: r.u8() };
    case 'healed': return { t, player: r.u8(), hp: r.u8() };
    case 'reload': case 'insert': case 'reloaded': case 'dry': case 'prize': return { t, player: r.u8(), weapon: WEAPON_IDS[r.u8()]! };
    case 'drop': return { t, id: r.u32(), x: r.coord(), y: r.coord(), vx: r.f32(), vy: r.f32(), value: r.f32() };
    case 'coin': return { t, id: r.u32(), x: r.coord(), y: r.coord(), value: r.f32() };
    case 'ability': return { t, player: r.u8(), id: ABILITY_IDS[r.u8()]!, x: r.coord(), y: r.coord(), strength: r.u8() / 255 };
    case 'windup': return { t, x: r.coord(), y: r.coord(), r: r.u8() };
    case 'ignite': return { t, x: r.coord(), y: r.coord(), r: r.u8(), big: r.u8() === 1 };
    case 'spawn': return { t, x: r.coord(), y: r.coord(), type: r.u8() };
    case 'block': return { t, player: r.u8(), how: r.u8() as BlockKind };
    case 'broken': return { t, kind: UNIT_KINDS[r.u8()]!, x: r.coord(), y: r.coord() };
    case 'wave': return { t, n: r.u16(), bosses: Array.from({ length: r.u8() }, () => r.u8()) };
    case 'brood': return { t, what: BROOD_DEEDS[r.u8()]!, x: r.coord(), y: r.coord() };
    case 'grave': return { t, what: DIGGER_DEEDS[r.u8()]!, x: r.coord(), y: r.coord(), a: r.angle() };
    case 'cleared': return { t, n: r.u16(), lost: r.f32() };
    case 'gathered': return { t, player: r.u8(), hp: r.f32() };
    case 'bet': return { t, player: r.u8(), id: ITEM_IDS[r.u8()]!, won: r.u8() === 1 };
    case 'shop': case 'goal': case 'over': case 'fury': case 'claim': return { t };
    case 'buy': return { t, player: r.u8(), ok: r.u8() === 1 };
    case 'frag': return { t, player: r.u8(), by: r.i8(), gold: r.u16() };
    default: throw new Error('Unknown event');
  }
}

// ── Snapshots ──────────────────────────────────────────────────────

const PHASES: readonly Phase[] = ['wave', 'cleared', 'shop', 'goal', 'over'];
const FAST = ['x', 'y', 'kx', 'ky', 'face', 'hp', 'dash', 'dashA', 'roll', 'windup', 'rage', 'ram', 'vanish', 'ambush', 'reel', 'guard', 'form', 'fly', 'flyOf', 'spotX', 'spotY', 'charge', 'souls', 'mend', 'mendCd', 'rush', 'rushTier', 'lifeline', 'dose', 'invuln', 'using', 'swap', 'reload', 'reload2', 'storm', 'slowmo', 'raise', 'worn', 'stun', 'slow', 'follow', 'spring', 'backX', 'backY', 'burn', 'money'] as const;

/** Bits above the buttons of a player in a snapshot */
const ALIVE = 32, GONE = 64, MOVING = 128;

/** Everything needed to continue calculating a player's movement exactly where the server is */
export interface FastState extends Record<(typeof FAST)[number], number> {
  weaponCd: [number, number];
  abilityCd: [number, number];
  ammo: [number, number];
  beat: [number, number];
  stock: [number, number];
  after: [number, number];
  /** The wire and the ring of a Livewire: nearly always nothing, so they only travel when there is something */
  sling: number; side: number; slingT: number; hubX: number; hubY: number; spare: number; markX: number; markY: number;
  hum: number; humT: number;
  buttons: number;
  alive: boolean;
  gone: boolean;
  moving: boolean;
  bot: boolean;
  active: 0 | 1;
}

/** What clients know about the arena */
export type Standings = Omit<Arena, 'hits'>;

/** by: player id of whoever has paused the game. countdown: 0 while their menu is open, then 3, 2, 1. wait: seconds until anybody else may continue, 0 in the countdown */
export interface Pause { by: number; countdown: number; wait: number }
/** Instead of a player id: the game runs */
const RUNNING = 255;

export interface Snapshot {
  /** Server time in ticks. Keeps running in the shop. */
  frame: number;
  /** The last run has the number before it, modulo 256. A snapshot may overtake the message about a new run, or come after it. */
  run: number;
  /** Last own input the server has used */
  ack: number;
  phase: Phase;
  wave: number;
  endless: boolean;
  remaining: number;
  time: number;
  /** Seconds left in the shop, or to decide at the goal */
  shopLeft: number;
  /** In every one of them, so that nobody can be on another field for longer than a moment */
  field: Field;
  /** See GameMap.tipped */
  tipped: number;
  /** See Sim.rail */
  rail: number;
  pause: Pause | null;
  /** Pause messages of the receiver that have been dealt with, modulo 256 */
  asked: number;
  players: FastState[];
  /** null: a run against zombies */
  arena: Standings | null;
  zn: number;
  zid: Uint16Array; zx: Float32Array; zy: Float32Array; zrot: Float32Array;
  /** What kind each of them is, see ENEMIES */
  zkind: Uint8Array;
  /** type | state << 3 | stunned << 5 | flash << 6 | burning << 7. The type is RARE for those that need more than three bits, they stand in a list of their own */
  zflags: Uint8Array;
  /** What the Gravedigger does and how long that still takes: more than two bits can say */
  digging: Map<number, { state: number; t: number; mad?: boolean; reach?: number }>;
  /** walk phase | rise << 2, below 32 while it rises, see above() */
  zanim: Uint8Array;
  index: Map<number, number>;
  boss: Map<number, number>;
  /** Ids of the elite zombies among them */
  elite: Set<number>;
  /** Ids of those that are wet with fuel */
  wet: Set<number>;
  /** Ids of those that burn in pitch */
  mired: Set<number>;
  shots: { x: number; y: number; vx: number; vy: number }[];
  barrels: { x: number; y: number; kind: BarrelKind }[];
  crates: Omit<Crate, 'hp'>[];
  finds: Find[];
  drop: Drop | null;
  generator: Generator | null;
  trophies: Trophy[];
  /** Seconds left to collect after a wave with a boss, 0: it is not that time */
  claim: number;
  units: Unit[];
  zones: Zone[];
  clods: Clod[];
  /** The dead that the receiver's own players could raise */
  corpses: Corpse[];
  events: GameEvent[];
}

export interface SnapshotInfo {
  frame: number;
  run?: number;
  ack: number;
  shopLeft: number;
  pause: Pause | null;
  asked: number;
  /** Only zombies and effects inside this area are sent */
  area: { l: number; r: number; t: number; b: number };
  bots: ReadonlySet<number>;
  events: readonly GameEvent[];
  own: ReadonlySet<number>;
}

/** Sent wherever they happen: coins must always arrive, and the others are worth a walk or loud. Everything else that is out of sight does not matter. */
const AFAR: ReadonlySet<GameEvent['t']> = new Set<GameEvent['t']>(['drop', 'coin', 'explosion', 'barrel', 'crate', 'looter', 'supply', 'trophy', 'award', 'brood', 'grave', 'topple', 'train']);
/** Corpses this far out of reach are sent as well, because the prediction is ahead */
const CORPSE_SLACK = 40;

/** From this type on the three bits for it are not enough */
const RARE = 7;

const PREDICTED = new Set(['shot', 'swing', 'dash', 'appear', 'ability', 'reload', 'insert', 'reloaded', 'dry', 'drawn', 'touchdown', 'tool']);

/** Six bits: how far a zombie still has to rise, and once it stands, from 32 on, its marks, whether it is chilled, in the air, and thrown there by a spring plate */
const above = (sim: Sim, i: number): number =>
  sim.zrise[i]! > 0 ? Math.min(31, Math.ceil(sim.zrise[i]! * 30)) : 32 | Math.min(3, sim.zmark[i]!) | (sim.zchill[i]! > 0 ? 4 : 0) | (sim.zair[i]! > 0 ? 8 : 0) | (sim.zfly[i]! > 0 ? 16 : 0);

export function encodeSnapshot(w: Writer, sim: Sim, info: SnapshotInfo): Uint8Array<ArrayBuffer> {
  const { l, r, t, b } = info.area, inside = (x: number, y: number) => x > l && x < r && y > t && y < b;
  w.pos = 0;
  w.u32(info.frame); w.u8(info.run ?? 0); w.u32(info.ack);
  w.u8(PHASES.indexOf(sim.phase)); w.u16(sim.wave); w.u8(sim.endless ? 1 : 0); w.u16(Math.min(65535, sim.remaining)); w.f32(sim.time); w.u8(info.shopLeft);
  const { theme, seed } = sim.map.field!;
  w.u8(THEME_IDS.indexOf(theme)); w.u32(seed); w.u32(sim.map.tipped); w.f32(sim.rail);
  w.u8(info.pause ? info.pause.by : RUNNING); w.u8(info.pause ? info.pause.countdown : 0); w.u8(info.pause ? info.pause.wait : 0); w.u8(info.asked);

  w.u8(sim.players.length);
  for (const p of sim.players) {
    for (const k of FAST) w.f32(p[k]);
    w.f32(p.weaponCd[0]); w.f32(p.weaponCd[1]); w.f32(p.abilityCd[0]); w.f32(p.abilityCd[1]);
    w.u16(p.ammo[0]); w.u16(p.ammo[1]); w.u16(p.beat[0]); w.u16(p.beat[1]); w.u8(p.stock[0]); w.u8(p.stock[1]); w.f32(p.after[0]); w.f32(p.after[1]);
    w.u8(p.buttons | (p.alive ? ALIVE : 0) | (p.gone ? GONE : 0) | (p.moving ? MOVING : 0));
    w.u8((info.bots.has(p.id) ? 1 : 0) | (p.active ? 2 : 0) | (p.hum ? 4 : 0) | (p.sling << 3) | (p.side > 0 ? 32 : 0) | (p.spare ? 64 : 0) | (p.markX ? 128 : 0));
    if (p.sling) { w.f32(p.slingT); w.coord(p.hubX); w.coord(p.hubY); }
    if (p.markX) { w.coord(p.markX); w.coord(p.markY); }
    if (p.hum) { w.u8(Math.round(p.hum * 100)); w.f32(p.humT); }
  }
  const { arena } = sim;
  w.u8(arena ? arena.rounds : 0);
  if (arena) {
    w.i8(arena.winner); w.f32(arena.t); w.coord(arena.x); w.coord(arena.y);
    for (const p of sim.players) w.u8(arena.wins[p.id] ?? 0);
  }

  const at = w.pos, bosses: number[] = [], elites: number[] = [], rare: number[] = [], wet: number[] = [], sticky: number[] = [];
  let n = 0;
  w.u16(0);
  for (let i = 0; i < sim.zn; i++) {
    // Bosses, the loot runner and eggs have a mark at the edge of the picture, wherever they are
    const type = sim.ztype[i]!, boss = isBoss(type);
    if (!boss && type !== Z_LOOTER && type !== Z_EGG && !inside(sim.zx[i]!, sim.zy[i]!)) continue;
    n++;
    w.u16(sim.zid[i]! & 0xffff); w.coord(sim.zx[i]!); w.coord(sim.zy[i]!);
    w.u8(Math.round((((sim.zrot[i]! % TAU) + TAU) % TAU) / TAU * 256) & 255);
    w.u8(Math.min(RARE, type) | ((sim.zstate[i]! & 3) << 3) | (sim.zstun[i]! > 0 ? 32 : 0) | (sim.zflash[i]! > 0 ? 64 : 0) | (sim.zburn[i]! > 0 ? 128 : 0));
    w.u8(((sim.zwalk[i]! | 0) & 3) | (above(sim, i) << 2));
    if (boss) bosses.push(i);
    if (type >= RARE) rare.push(i);
    if (sim.zelite[i]) elites.push(i);
    if (sim.zwet[i]! > 0) wet.push(i);
    if (sim.zburn[i]! > 0) sticky.push(sim.zmire[i]!);
  }
  w.patch16(at, n);
  w.u8(bosses.length);
  for (const i of bosses) { w.u16(sim.zid[i]! & 0xffff); w.u16(Math.round(Math.max(0, sim.zhp[i]! / sim.zmax[i]!) * 65535)); }

  w.u16(rare.length);
  for (const i of rare) { w.u16(sim.zid[i]! & 0xffff); w.u8(sim.ztype[i]!); if (sim.ztype[i] === Z_EGG) w.u8(Math.ceil(Math.max(0, sim.zhp[i]! / sim.zmax[i]!) * 255)); if (sim.ztype[i] === Z_BROOD) { const mad = furious(sim, i); w.u8(sim.zstate[i]! | (mad ? 128 : 0)); w.u8(Math.min(255, Math.round(Math.max(0, sim.zt[i]!) * 36))); w.u8(mad ? Math.min(255, Math.round(sim.znext[i]! / 2)) : 0); } if (sim.ztype[i] === Z_DIGGER) { w.u8(sim.zstate[i]!); w.u8(Math.min(255, Math.round(Math.max(0, sim.zt[i]!) * 36))); } }
  for (const some of [elites, wet]) {
    w.u16(some.length);
    for (const i of some) w.u16(sim.zid[i]! & 0xffff);
  }
  // One bit for each that burns, in the order they came. Nearly always nobody has pitch.
  const pitched = sticky.includes(1);
  w.u8(pitched ? 1 : 0);
  if (pitched) for (let i = 0; i < sticky.length; i += 8) w.u8(sticky.slice(i, i + 8).reduce((bits, on, k) => bits | (on << k), 0));

  const shots = sim.shots.filter((s) => inside(s.x, s.y)).slice(0, 255);
  w.u8(shots.length);
  for (const s of shots) { w.coord(s.x); w.coord(s.y); w.f32(s.vx); w.f32(s.vy); }
  w.u8(Math.min(255, sim.barrels.length));
  for (const o of sim.barrels.slice(0, 255)) { w.u8(BARREL_KINDS.indexOf(o.kind ?? 'fire')); w.coord(o.x); w.coord(o.y); }
  w.u8(sim.crates.length);
  for (const o of sim.crates) { w.u8(CRATE_KINDS.indexOf(o.kind)); w.coord(o.x); w.coord(o.y); w.u8(Math.min(255, Math.ceil((o.life ?? 0) * 10))); }
  w.u8(sim.finds.length);
  for (const o of sim.finds) { w.u8(FIND_KINDS.indexOf(o.kind)); w.coord(o.x); w.coord(o.y); w.u8(Math.min(255, Math.ceil(o.life * 10))); }
  const { drop, generator } = sim;
  w.u8((drop ? 1 : 0) | (generator ? 2 : 0));
  if (drop) { w.coord(drop.x); w.coord(drop.y); w.u8(Math.min(255, Math.ceil(drop.t * 40))); }
  if (generator) { w.u8(GENERATOR_STATES.indexOf(generator.state)); w.coord(generator.x); w.coord(generator.y); w.u8(Math.min(255, Math.ceil(generator.t * 15))); w.i8(generator.by); w.angle(generator.face); }
  w.u8(Math.ceil(sim.claim * 10)); w.u8(sim.trophies.length);
  for (const o of sim.trophies) { w.coord(o.x); w.coord(o.y); }
  w.u16(sim.units.length);
  for (const o of sim.units) { w.u8(UNIT_KINDS.indexOf(o.kind)); w.u16(o.id & 0xffff); w.u8(o.owner); w.coord(o.x); w.coord(o.y); w.angle(o.face); w.u8(Math.ceil((Math.max(0, o.hp) / o.max) * 255)); w.u8(Math.min(255, Math.ceil(Math.max(0, o.life) * 10))); w.u8(o.state ?? 0); }
  w.u8(sim.clods.length);
  for (const c of sim.clods) { w.coord(c.x); w.coord(c.y); w.coord(c.fx); w.coord(c.fy); w.u8(Math.min(255, Math.round(Math.max(0, c.t) * 100))); }
  w.u16(sim.zones.length);
  for (const o of sim.zones) { w.u8(ZONE_KINDS.indexOf(o.kind)); w.u8(o.owner); w.coord(o.x); w.coord(o.y); w.coord(o.r); w.u8(Math.min(255, Math.ceil(o.life * 10))); w.u8(o.n ?? 0); }

  const corpses = [...new Set(sim.players.flatMap((p) => (info.own.has(p.id) && p.alive ? rising(sim, p, CORPSE_SLACK) : [])))];
  w.u8(corpses.length);
  for (const c of corpses) { w.u8(c.type); w.coord(c.x); w.coord(c.y); w.u8(Math.min(255, Math.round(c.age * 20))); }

  const evAt = w.pos;
  let ev = 0;
  w.u16(0);
  for (const e of info.events) {
    // Own actions were already shown by the prediction
    if (PREDICTED.has(e.t) && info.own.has((e as { player: number }).player)) continue;
    if (e.t === 'form' && e.seen && info.own.has(e.player)) continue;
    if (e.t === 'buy' && !info.own.has(e.player)) continue;
    if ('x' in e && !AFAR.has(e.t) && !inside(e.x, e.y)) continue;
    if (writeEvent(w, e)) ev++;
  }
  w.patch16(evAt, ev);
  return w.bytes();
}

export function decodeSnapshot(data: ArrayBuffer | Uint8Array): Snapshot {
  const r = new Reader(data);
  const frame = r.u32(), run = r.u8(), ack = r.u32(), phase = PHASES[r.u8()]!, wave = r.u16(), endless = r.u8() === 1, remaining = r.u16(), time = r.f32(), shopLeft = r.u8();
  const field: Field = { theme: THEME_IDS[r.u8()]!, seed: r.u32() }, tipped = r.u32(), rail = r.f32();
  const by = r.u8(), countdown = r.u8(), wait = r.u8(), asked = r.u8();
  const players: FastState[] = [];
  for (let n = r.u8(); n > 0; n--) {
    const f = {} as FastState;
    for (const k of FAST) f[k] = r.f32();
    f.weaponCd = [r.f32(), r.f32()];
    f.abilityCd = [r.f32(), r.f32()];
    f.ammo = [r.u16(), r.u16()];
    f.beat = [r.u16(), r.u16()];
    f.stock = [r.u8(), r.u8()];
    f.after = [r.f32(), r.f32()];
    const b = r.u8(), c = r.u8();
    f.buttons = b & BTN_ALL; f.alive = !!(b & ALIVE); f.gone = !!(b & GONE); f.moving = !!(b & MOVING);
    f.bot = !!(c & 1); f.active = c & 2 ? 1 : 0;
    f.sling = (c >> 3) & 3; f.side = f.sling ? (c & 32 ? 1 : -1) : 0; f.spare = c & 64 ? 1 : 0;
    f.slingT = f.sling ? r.f32() : 0; f.hubX = f.sling ? r.coord() : 0; f.hubY = f.sling ? r.coord() : 0;
    f.markX = c & 128 ? r.coord() : 0; f.markY = c & 128 ? r.coord() : 0;
    f.hum = c & 4 ? r.u8() / 100 : 0; f.humT = f.hum ? r.f32() : 0;
    players.push(f);
  }
  const rounds = r.u8();
  const arena = rounds ? { rounds, winner: r.i8(), t: r.f32(), x: r.coord(), y: r.coord(), wins: players.map(() => r.u8()) } : null;
  const zn = r.u16();
  const s: Snapshot = {
    frame, run, ack, phase, wave, endless, remaining, time, shopLeft, field, tipped, rail, pause: by === RUNNING ? null : { by, countdown, wait }, asked, players, arena, zn,
    zid: new Uint16Array(zn), zx: new Float32Array(zn), zy: new Float32Array(zn), zrot: new Float32Array(zn), zkind: new Uint8Array(zn), zflags: new Uint8Array(zn), zanim: new Uint8Array(zn),
    index: new Map(), boss: new Map(), digging: new Map(), elite: new Set(), wet: new Set(), mired: new Set(), shots: [], barrels: [], crates: [], finds: [], drop: null, generator: null, trophies: [], claim: 0, units: [], zones: [], clods: [], corpses: [], events: [],
  };
  for (let i = 0; i < zn; i++) {
    s.index.set((s.zid[i] = r.u16()), i);
    s.zx[i] = r.coord(); s.zy[i] = r.coord();
    s.zrot[i] = (r.u8() / 256) * TAU;
    s.zflags[i] = r.u8(); s.zanim[i] = r.u8();
    s.zkind[i] = s.zflags[i]! & RARE;
  }
  for (let n = r.u8(); n > 0; n--) { const id = r.u16(); s.boss.set(id, r.u16() / 65535); }
  for (let n = r.u16(); n > 0; n--) {
    const id = r.u16(), kind = r.u8();
    s.zkind[s.index.get(id)!] = kind;
    if (kind === Z_EGG) s.boss.set(id, r.u8() / 255);
    if (kind === Z_BROOD) { const state = r.u8(); s.digging.set(id, { state: state & 127, t: r.u8() / 36, mad: state > 127, reach: r.u8() * 2 }); }
    if (kind === Z_DIGGER) s.digging.set(id, { state: r.u8(), t: r.u8() / 36 });
  }
  for (let n = r.u16(); n > 0; n--) s.elite.add(r.u16());
  for (let n = r.u16(); n > 0; n--) s.wet.add(r.u16());
  if (r.u8()) { let n = 0, bits = 0; for (let i = 0; i < zn; i++) if (s.zflags[i]! & 128) { if (n % 8 === 0) bits = r.u8(); if (bits & (1 << (n++ & 7))) s.mired.add(s.zid[i]!); } }
  for (let n = r.u8(); n > 0; n--) s.shots.push({ x: r.coord(), y: r.coord(), vx: r.f32(), vy: r.f32() });
  for (let n = r.u8(); n > 0; n--) s.barrels.push({ kind: BARREL_KINDS[r.u8()]!, x: r.coord(), y: r.coord() });
  for (let n = r.u8(); n > 0; n--) {
    const crate = { kind: CRATE_KINDS[r.u8()]!, x: r.coord(), y: r.coord() }, life = r.u8() / 10;
    s.crates.push(life ? { ...crate, life } : crate);
  }
  for (let n = r.u8(); n > 0; n--) s.finds.push({ kind: FIND_KINDS[r.u8()]!, x: r.coord(), y: r.coord(), life: r.u8() / 10 });
  const special = r.u8();
  if (special & 1) s.drop = { x: r.coord(), y: r.coord(), t: r.u8() / 40 };
  if (special & 2) s.generator = { state: GENERATOR_STATES[r.u8()]!, x: r.coord(), y: r.coord(), t: r.u8() / 15, by: r.i8(), face: r.angle(), cd: 0 };
  s.claim = r.u8() / 10;
  for (let n = r.u8(); n > 0; n--) s.trophies.push({ x: r.coord(), y: r.coord() });
  // Health arrives as a share. Whatever only the server needs stays at a neutral value.
  for (let n = r.u16(); n > 0; n--) {
    const kind = UNIT_KINDS[r.u8()]!, id = r.u16(), owner = r.u8(), x = r.coord(), y = r.coord();
    s.units.push({ kind, id, owner, x, y, px: x, py: y, face: r.angle(), hp: r.u8() / 255, max: 1, life: r.u8() / 10, cd: 0, power: 1, state: r.u8() });
  }
  for (let n = r.u8(); n > 0; n--) s.clods.push({ x: r.coord(), y: r.coord(), fx: r.coord(), fy: r.coord(), t: r.u8() / 100, damage: 0 });
  for (let n = r.u16(); n > 0; n--) s.zones.push({ kind: ZONE_KINDS[r.u8()]!, owner: r.u8(), x: r.coord(), y: r.coord(), r: r.coord(), life: r.u8() / 10, power: 1, n: r.u8() });
  for (let n = r.u8(); n > 0; n--) s.corpses.push({ type: r.u8(), x: r.coord(), y: r.coord(), age: r.u8() / 20 });
  for (let n = r.u16(); n > 0; n--) s.events.push(readEvent(r));
  return s;
}
