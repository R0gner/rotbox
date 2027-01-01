/**
 * A whole room as bytes, so that it can go on somewhere else: the words (room, players, shop, units) are JSON, the long
 * lists of numbers (zombies, bullets, coins, the map) are copied as they are.
 * Whoever writes it and whoever reads it are always of the same build, the SDK lets nobody else in. So it has no version and may change.
 */
import type { Known } from 'couchgames-sdk/net';
import { Guests, MOST_KNOWN, type SavedGuests } from '../../server/guests';
import { Room, type SavedRoom } from '../../server/room';
import { BULLET_ARRAYS, LONGEST, ZOMBIE_ARRAYS, loadMinds, loadSimHeader, saveSimHeader, sound } from '../sim/save';
import { toCharacter } from '../sim/content';
import type { Minds } from '../sim/bot';
import { MAX_BULLETS, MAX_ZOMBIES, type Sim } from '../sim/sim';
import { MAX_PLAYERS, cleanProfile, readSettings } from './protocol';

const textEnc = new TextEncoder();
const textDec = new TextDecoder();

type Numbers = Float64Array | Float32Array | Int32Array | Int16Array | Uint8Array | Int8Array;
const bytesOf = (a: Numbers, n: number) => new Uint8Array(a.buffer, a.byteOffset, n * a.BYTES_PER_ELEMENT);

/** Where they were a step ago is only for the pictures in between, and the next step sets it */
const BEFORE = { zpx: 'zx', zpy: 'zy', bpx: 'bx', bpy: 'by' } as const;
const kept = <K extends string>(names: readonly K[]) => names.filter((k): k is Exclude<K, keyof typeof BEFORE> => !(k in BEFORE));
const ZOMBIE_LISTS = kept(ZOMBIE_ARRAYS), BULLET_LISTS = kept(BULLET_ARRAYS);

/** How a list is written: all of it, or one bit for each entry and only those that are not zero. Most zombies do not burn, fly or carry a mark */
const ALL = 0, SOME = 1;
const bitsFor = (n: number) => Math.ceil(n / 8);

/** Bytes that differ from zero, not values: -0 has to come back as -0 */
function write(out: Uint8Array, pos: number, from: Numbers, n: number): number {
  const size = from.BYTES_PER_ELEMENT, bytes = bytesOf(from, n), bits = bitsFor(n), used: number[] = [];
  for (let i = 0; i < n; i++) for (let b = 0; b < size; b++) if (bytes[i * size + b]) { used.push(i); break; }
  if (bits + used.length * size >= n * size) {
    out[pos++] = ALL;
    out.set(bytes, pos);
    return pos + n * size;
  }
  out[pos++] = SOME;
  out.fill(0, pos, pos + bits);
  for (const i of used) out[pos + (i >> 3)]! |= 1 << (i & 7);
  pos += bits;
  for (const i of used) { out.set(bytes.subarray(i * size, (i + 1) * size), pos); pos += size; }
  return pos;
}

/** Returns where it goes on, or -1 if there is not enough. The list is all zeros before */
function read(from: Uint8Array, pos: number, to: Numbers, n: number): number {
  const size = to.BYTES_PER_ELEMENT, bytes = bytesOf(to, n), how = from[pos++];
  if (how === ALL) {
    if (pos + n * size > from.length) return -1;
    bytes.set(from.subarray(pos, pos + n * size));
    return pos + n * size;
  }
  const bits = pos;
  pos += bitsFor(n);
  if (how !== SOME || pos > from.length) return -1;
  for (let i = 0; i < n; i++) {
    if (!(from[bits + (i >> 3)]! & (1 << (i & 7)))) continue;
    if (pos + size > from.length) return -1;
    bytes.set(from.subarray(pos, pos + size), i * size);
    pos += size;
  }
  return pos;
}

/** Everything of a game that is not in the words, in the order in which it is written */
const lists = (sim: Sim, zn: number, bn: number): [Numbers, number][] => [
  [sim.map.dist, sim.map.dist.length], ...ZOMBIE_LISTS.map((k): [Numbers, number] => [sim[k], zn]), ...BULLET_LISTS.map((k): [Numbers, number] => [sim[k], bn]), [sim.bulletHits, bn * 4],
];

type Raw = Record<string, unknown>;
/**
 * Lists of things that there can be hundreds of. In words one coin has 220 bytes, in rows of numbers about 40. numbers: what
 * every one of them has, to the last digit, or a room that has moved plays another game. usual: what nearly all of them are, so it is only
 * said of the others. before: where it was a step ago, which is only for the pictures in between. Whatever else one of them has is
 * said in words, so a new field works without being named here.
 */
interface Table { numbers: readonly string[]; whole: readonly string[]; usual: Raw; before?: Readonly<Record<string, string>>; most: number }
const TABLES: Record<string, Table> = {
  coins: { numbers: ['x', 'y', 'vx', 'vy', 'value', 'age'], whole: ['id'], usual: { pull: false }, before: { px: 'x', py: 'y' }, most: LONGEST.coins },
  shots: { numbers: ['x', 'y', 'px', 'py', 'vx', 'vy', 'life', 'damage'], whole: ['id'], usual: {}, most: LONGEST.shots },
  fuses: { numbers: ['x', 'y', 't', 'r', 'damage'], whole: ['owner'], usual: { hurts: true, acid: true }, most: LONGEST.fuses },
  corpses: { numbers: ['x', 'y', 'age'], whole: ['type'], usual: {}, most: LONGEST.corpses },
};
/** n of them, and by their place what is different about one. Stands in the words instead of the list */
interface Rest { n: number; but: Record<string, Raw> }
function restOf(list: readonly Raw[], { numbers, whole, usual, before = {} }: Table): Rest {
  const but: Rest['but'] = {}, known = new Set([...numbers, ...whole, ...Object.keys(before)]);
  list.forEach((one, i) => {
    const odd = Object.entries(one).filter(([k, v]) => !known.has(k) && v !== undefined && v !== usual[k]);
    if (odd.length) but[i] = Object.fromEntries(odd);
  });
  return { n: list.length, but };
}
const columns = (n: number, { numbers, whole }: Table): [string, Float64Array | Int32Array][] => [
  ...numbers.map((k): [string, Float64Array] => [k, new Float64Array(n)]), ...whole.map((k): [string, Int32Array] => [k, new Int32Array(n)]),
];

/** [has a game u8][length u32][JSON], then with a game [zombies u16][bullets u16][tables][lists] */
export function encodeCheckpoint(room: Room): Uint8Array<ArrayBuffer> {
  const { sim } = room, words: Raw | null = sim && { ...saveSimHeader(sim) }, all: [Numbers, number][] = [];
  if (sim && words) {
    for (const [name, table] of Object.entries(TABLES)) {
      const list = words[name] as Raw[];
      words[name] = restOf(list, table);
      for (const [k, column] of columns(list.length, table)) { list.forEach((one, i) => { column[i] = one[k] as number; }); all.push([column, list.length]); }
    }
    all.push(...lists(sim, sim.zn, sim.bn));
  }
  const meta = textEnc.encode(JSON.stringify(room.saveHeader(words)));
  const out = new Uint8Array(new ArrayBuffer(all.reduce((sum, [a, n]) => sum + 1 + n * a.BYTES_PER_ELEMENT, 9 + meta.length))), view = new DataView(out.buffer);
  out[0] = sim ? 1 : 0;
  view.setUint32(1, meta.length, true);
  out.set(meta, 5);
  let pos = 5 + meta.length;
  if (!sim) return out.slice(0, pos);
  view.setUint16(pos, sim.zn, true);
  view.setUint16(pos + 2, sim.bn, true);
  pos += 4;
  for (const [a, n] of all) pos = write(out, pos, a, n);
  return out.slice(0, pos);
}

const record = (v: unknown): Raw => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Raw) : {});
const whole = (v: unknown, least = 0, most = 0xffffffff): v is number => Number.isInteger(v) && (v as number) >= least && (v as number) <= most;
const isText = (v: unknown, most: number, least = 1): v is string => typeof v === 'string' && v.length >= least && v.length <= most;
function readGuests(v: unknown): SavedGuests | null {
  const { keys, list } = record(v), { revision, host, people } = record(list);
  if (!Array.isArray(keys) || keys.length > MOST_KNOWN) return null;
  const pairs: [string, string][] = [], seen = new Set<string>();
  for (const item of keys) {
    if (!Array.isArray(item) || item.length !== 2 || !isText(item[0], 80) || !isText(item[1], 200) || seen.has(item[0])) return null;
    seen.add(item[0]);
    pairs.push([item[0], item[1]]);
  }
  if (!Number.isSafeInteger(revision) || (revision as number) < -1 || !isText(host, 80, 0) || !Array.isArray(people) || people.length > 50 || !people.every((id) => isText(id, 80))) return null;
  return { keys: pairs, list: { revision: revision as number, host, people: people as string[] } };
}
/** Everything about the room apart from the game, which loadSimHeader() reads. It comes from a page, so nothing in it is taken as it is. null: no room looks like that */
export function readRoom(v: unknown): SavedRoom | null {
  const { seed, match, run, frame, pauseSeconds, shopTicks, counted, unused, chars, settings, settled, ready, gone, pause, barred, guests: rawGuests, members, bots, sim } = record(v);
  if (typeof match !== 'string' || match.length > 64) return null;
  if (!whole(seed) || !whole(run, 0, 255) || !whole(pauseSeconds, 0, 255) || !whole(frame) || !whole(shopTicks) || !whole(counted) || !whole(unused)) return null;
  if (!Array.isArray(chars) || chars.length > MAX_PLAYERS || !Array.isArray(members) || members.length > MAX_PLAYERS) return null;
  const guests = rawGuests === null || rawGuests === undefined ? null : readGuests(rawGuests);
  if (rawGuests !== null && rawGuests !== undefined && !guests) return null;
  const game = record(sim), count = sim ? (Array.isArray(game.players) ? game.players.length : 0) : MAX_PLAYERS;
  const people = members.map(record), tokens = new Set(people.map((m) => m.token)), seats = people.flatMap((m) => (Array.isArray(m.own) ? (m.own as unknown[]) : [null]));
  if (tokens.size < people.length || new Set(seats).size < seats.length || !seats.every((pid) => whole(pid, 0, count - 1))) return null;
  if (!people.every((m) => typeof m.token === 'string' && m.token && m.token.length <= 64 && whole(m.awayFor) && whole(m.silent) && whole(m.idle) && whole(m.asked, 0, 255) && whole(record(m.known).page) && whole(record(m.known).n))) return null;
  const ids = new Set<string>();
  if (guests) {
    for (const m of people) {
      if (!Array.isArray(m.people) || m.people.length !== (m.own as number[]).length || !m.people.every((id) => isText(id, 80) && !ids.has(id))) return null;
      for (const id of m.people) ids.add(id as string);
    }
  }
  // Each of them sits there, and is named once
  const named = (v: unknown): v is number[] => Array.isArray(v) && new Set(v).size === v.length && v.every((pid) => seats.includes(pid));
  if (!named(ready) || !named(gone)) return null;
  const p = record(pause), b = record(barred), index = (n: unknown) => whole(n, -1, people.length - 1), pid = (n: unknown) => whole(n, 0, MAX_PLAYERS - 1);
  if (pause && !(index(p.memberIdx) && pid(p.pid) && (p.left === null || whole(p.left)) && whole(p.open))) return null;
  if (barred && !(index(b.memberIdx) && pid(b.pid) && pid(b.by) && whole(b.left))) return null;
  return {
    seed, match, run, frame, pauseSeconds, shopTicks, counted, unused, chars: Array.from(chars, toCharacter), settings: readSettings(settings), settled: settled === true, ready, gone,
    pause: pause ? (p as unknown as SavedRoom['pause']) : null, barred: barred ? (b as unknown as SavedRoom['barred']) : null, guests,
    members: people.map((m) => ({
      token: m.token as string, there: m.there === true, own: m.own as number[], profiles: (m.own as number[]).map((_, i) => cleanProfile(Array.isArray(m.profiles) ? m.profiles[i] : null)),
      people: guests ? (m.people as string[]) : [],
      awayFor: m.awayFor as number, silent: m.silent as number, idle: m.idle as number, asked: m.asked as number, known: m.known as Known,
    })),
    // Looked at once there is a game, see loadMinds()
    bots: bots as Minds, sim: sim ?? null,
  };
}

/** null: it is no room, or makes no sense */
export function decodeCheckpoint(buf: Uint8Array, makeSeed: () => number): Room | null {
  if (buf.byteLength < 5 || buf[0]! > 1) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const metaLen = view.getUint32(1, true);
  if (5 + metaLen > buf.byteLength) return null;

  let header: SavedRoom | null;
  try { header = readRoom(JSON.parse(textDec.decode(buf.subarray(5, 5 + metaLen)))); } catch { return null; }
  if (!header || !!header.sim !== !!buf[0]) return null;

  let sim: Sim | null = null;
  if (header.sim) {
    let pos = 5 + metaLen;
    if (pos + 4 > buf.byteLength) return null;
    const zn = view.getUint16(pos, true); pos += 2;
    const bn = view.getUint16(pos, true); pos += 2;
    if (zn > MAX_ZOMBIES || bn > MAX_BULLETS) return null;
    const words = { ...record(header.sim) };
    for (const [name, table] of Object.entries(TABLES)) {
      const { n, but } = record(words[name]), odd = record(but);
      if (!whole(n, 0, table.most)) return null;
      const list = Array.from({ length: n }, (_, i): Raw => ({ ...table.usual, ...record(odd[i]) }));
      for (const [k, column] of columns(n, table)) {
        pos = read(buf, pos, column, n);
        if (pos < 0) return null;
        list.forEach((one, i) => { one[k] = column[i]; });
      }
      for (const [k, now] of Object.entries(table.before ?? {})) for (const one of list) one[k] = one[now];
      words[name] = list;
    }
    sim = loadSimHeader(words);
    // From before a field was a theme and a seed: everybody has made theirs out of the seed of the run
    if (!sim?.map.recognise({ theme: 'yard', seed: header.seed })) return null;

    for (const [a, n] of lists(sim, zn, bn)) {
      a.fill(0);
      pos = read(buf, pos, a, n);
      if (pos < 0) return null;
    }
    if (pos !== buf.length || !sound(sim, zn, bn)) return null;
    sim.zpx.set(sim.zx); sim.zpy.set(sim.zy);
    sim.bpx.set(sim.bx); sim.bpy.set(sim.by);
    sim.zn = zn;
    sim.bn = bn;
    sim.buildHash();
    const minds = loadMinds(header.bots, sim);
    if (!minds) return null;
    header.bots = minds;
  }

  return Room.restore(header, sim, makeSeed, header.guests ? Guests.restore(header.guests) : null);
}
