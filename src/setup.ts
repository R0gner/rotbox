/** The choice before a game as this device keeps it */
import { DEFAULT_SETTINGS, readSettings, type MatchSettings } from './net/protocol';

/**
 * 1: from when a new field after every boss became the usual one. Before that a new one after every wave stood in every setup without
 * anybody having chosen it, so there it becomes the usual one. Whoever chooses it since then keeps it.
 */
const SINCE = 1;

export const forDevice = (s: MatchSettings): MatchSettings & { since: number } => ({ ...s, since: SINCE });

export function fromDevice(v: unknown): MatchSettings {
  const s = readSettings(v), { since } = (v ?? {}) as { since?: unknown };
  return s.fields === 'new' && since !== SINCE ? { ...s, fields: DEFAULT_SETTINGS.fields } : s;
}
