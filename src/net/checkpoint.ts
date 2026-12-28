/**
 * Hybrid binary checkpoint format for LAN host failover.
 * Small structured metadata (room, players, shop, coins, units) is UTF-8 JSON;
 * large flat typed arrays (zombies, bullets, bulletHits, map.solid, map.dist) are copied as raw bytes
 * with zero Array.from() boxing and zero server-side JSON parsing while the host is alive.
 */
import { PAUSE_SECONDS, Room, type SavedRoom } from '../../server/room';
import { BULLET_ARRAYS, ZOMBIE_ARRAYS, loadSimHeader, saveSimHeader } from '../sim/save';
import { MAX_BULLETS, MAX_ZOMBIES, type Sim } from '../sim/sim';
import { walls } from '../sim/units';

const VERSION = 1;
const FLAG_YIELDED = 1;
const FLAG_PLAYING = 2;
const FLAG_HAS_SIM = 4;

const textEnc = new TextEncoder();
const textDec = new TextDecoder();

export interface CheckpointFlags {
  yielded: boolean;
  playing: boolean;
  hasSim: boolean;
}

/** O(1) flag read for the signaling server without decoding the checkpoint payload. */
export function readCheckpointFlags(buf: Uint8Array): CheckpointFlags | null {
  if (buf.byteLength < 5 || (buf[0]! >> 3) !== VERSION) return null;
  const f = buf[0]!;
  return { yielded: !!(f & FLAG_YIELDED), playing: !!(f & FLAG_PLAYING), hasSim: !!(f & FLAG_HAS_SIM) };
}

function byteView(arr: ArrayBufferView, elements: number): Uint8Array {
  const bpe = 'BYTES_PER_ELEMENT' in arr ? (arr as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT : 1;
  return new Uint8Array(arr.buffer, arr.byteOffset, elements * bpe);
}

/** Encodes a Room into a compact binary frame: [flags u8][metaLen u32][UTF-8 JSON meta][raw typed arrays]. */
export function encodeCheckpoint(room: Room, yielded = false): Uint8Array<ArrayBuffer> {
  const sim = room.sim;
  const header = room.saveHeader(sim ? saveSimHeader(sim) : null);
  const meta = textEnc.encode(JSON.stringify(header));
  const flags = (VERSION << 3) | (yielded ? FLAG_YIELDED : 0) | (room.playing ? FLAG_PLAYING : 0) | (sim ? FLAG_HAS_SIM : 0);

  if (!sim) {
    const out = new Uint8Array(new ArrayBuffer(5 + meta.byteLength));
    out[0] = flags;
    new DataView(out.buffer).setUint32(1, meta.byteLength, true);
    out.set(meta, 5);
    return out;
  }

  const zn = sim.zn, bn = sim.bn;
  const chunks: Uint8Array[] = [
    byteView(sim.map.solid, sim.map.solid.length),
    byteView(sim.map.dist, sim.map.dist.length),
    ...ZOMBIE_ARRAYS.map((k) => byteView(sim[k], zn)),
    ...BULLET_ARRAYS.map((k) => byteView(sim[k], bn)),
    byteView(sim.bulletHits, bn * 4),
  ];
  let rawBytes = 4; // zn (u16) + bn (u16)
  for (const c of chunks) rawBytes += c.byteLength;

  const out = new Uint8Array(new ArrayBuffer(5 + meta.byteLength + rawBytes));
  const view = new DataView(out.buffer);
  out[0] = flags;
  view.setUint32(1, meta.byteLength, true);
  out.set(meta, 5);

  let pos = 5 + meta.byteLength;
  view.setUint16(pos, zn, true); pos += 2;
  view.setUint16(pos, bn, true); pos += 2;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

/** Decodes a binary checkpoint back into a ready-to-tick Room. Returns null on malformed data. */
export function decodeCheckpoint(buf: Uint8Array, makeSeed: () => number, pauseSeconds = PAUSE_SECONDS, dropToken?: string): Room | null {
  const flags = readCheckpointFlags(buf);
  if (!flags) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const metaLen = view.getUint32(1, true);
  if (5 + metaLen > buf.byteLength) return null;

  let header: SavedRoom;
  try { header = JSON.parse(textDec.decode(buf.subarray(5, 5 + metaLen))) as SavedRoom; } catch { return null; }

  let sim: Sim | null = null;
  if (flags.hasSim) {
    let pos = 5 + metaLen;
    if (pos + 4 > buf.byteLength) return null;
    const zn = view.getUint16(pos, true); pos += 2;
    const bn = view.getUint16(pos, true); pos += 2;
    if (zn > MAX_ZOMBIES || bn > MAX_BULLETS) return null;
    sim = loadSimHeader(header.sim);
    if (!sim) return null;

    const copyInto = (arr: ArrayBufferView, elements: number): boolean => {
      const dst = byteView(arr, elements);
      if (pos + dst.byteLength > buf.byteLength) return false;
      dst.set(buf.subarray(pos, pos + dst.byteLength));
      pos += dst.byteLength;
      return true;
    };

    if (!copyInto(sim.map.solid, sim.map.solid.length)) return null;
    if (!copyInto(sim.map.dist, sim.map.dist.length)) return null;
    sim.map.setBlocked(walls(sim.units));
    for (const k of ZOMBIE_ARRAYS) if (!copyInto(sim[k], zn)) return null;
    for (const k of BULLET_ARRAYS) if (!copyInto(sim[k], bn)) return null;
    if (!copyInto(sim.bulletHits, bn * 4)) return null;
    sim.zn = zn;
    sim.bn = bn;
  }

  return Room.restoreWithSim(header, sim, makeSeed, pauseSeconds, dropToken);
}
