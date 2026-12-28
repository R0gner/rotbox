/**
 * Coordination messages between browsers and the signaling/fallback server for LAN-hosted rooms.
 * Kept separate from the core game protocol so Room and NetGame remain transport-agnostic.
 */
import type { SavedRoom } from '../../server/room';
import type { ErrorCode } from './protocol';

export type SignalToServer =
  | { t: 'signal'; peer: number; data: unknown }
  | { t: 'fallback' }
  | { t: 'relay'; peer?: number; text?: string; bin?: string }
  | { t: 'checkpoint'; data: SavedRoom; yielded?: boolean }
  | { t: 'peer-kick'; peer: number; code: ErrorCode };

export type SignalToClient =
  | { t: 'host'; code: string; token: string; players: number; chars?: unknown[]; profiles?: unknown[]; pauseSeconds?: number; restored?: SavedRoom; restoredBin?: string }
  | { t: 'use-peer'; code: string; peer: number; token: string }
  | { t: 'peer-join'; peer: number; players: number; token: string; chars?: unknown[]; profiles?: unknown[] }
  | { t: 'peer-resume'; peer: number; token: string }
  | { t: 'peer-fallback'; peer: number }
  | { t: 'peer-leave'; peer: number }
  | { t: 'signal'; peer: number; data: unknown }
  | { t: 'relay'; peer?: number; text?: string; bin?: string }
  | { t: 'yield-host'; toServer?: boolean }
  | { t: 'use-server' }
  | { t: 'host-changed' };

/** Encodes binary frames into base64 for the rare WebSocket relay fallback path. */
export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return btoa(s);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== 'undefined') {
    const b = Buffer.from(b64, 'base64');
    const out = new Uint8Array(new ArrayBuffer(b.length));
    out.set(b);
    return out;
  }
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
