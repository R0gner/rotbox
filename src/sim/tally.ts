/** Statistics for the shop. Only ever written by the simulation, nothing in the game depends on them but bets, see judge() in omens.ts. */
import { ABILITIES, WEAPONS, type AbilityId, type WeaponId } from './content';

/** Everything damage can come from. barrel: those of the arena, bloater: zombies that burst, generator: its tower */
export type Source = WeaponId | AbilityId | 'thorns' | 'barrel' | 'bloater' | 'generator';
export const SOURCES: readonly Source[] = [...(Object.keys(WEAPONS) as WeaponId[]), ...(Object.keys(ABILITIES) as AbilityId[]), 'thorns', 'barrel', 'bloater', 'generator'];
/** Place in SOURCES, so that a bullet can carry its source as a number */
export const SOURCE = Object.fromEntries(SOURCES.map((s, i) => [s, i])) as Record<Source, number>;

export interface SourceTally {
  /** Without overkill */
  damage: number;
  kills: number;
  /** Shots, swings, or how often an ability was used */
  uses: number;
  /** Bullets and swings, and how many of them hit a zombie */
  tries: number;
  hits: number;
}
const NOTHING: SourceTally = { damage: 0, kills: 0, uses: 0, tries: 0, hits: 0 };

const ZERO = {
  /** Seconds of the wave, and how many of them the player was alive */
  time: 0, alive: 0,
  crits: 0, biggest: 0,
  /** Health lost, hits that hurt, hits avoided */
  taken: 0, hurt: 0, dodged: 0, downs: 0,
  /** 1 = there was a moment with less than STEADY of the full health. Only a bet asks for it. */
  weak: 0,
  /** Health that came back, by where it came from */
  lifesteal: 0, regen: 0, medkit: 0, gathered: 0,
  coins: 0,
  /** Friends brought back in the middle of a wave */
  revived: 0,
};
type Numbers = typeof ZERO;
export interface Tally extends Numbers { by: Partial<Record<Source, SourceTally>> }

export const newTally = (): Tally => ({ ...ZERO, by: {} });

/** The numbers of one source, created when it is used for the first time */
export const from = (t: Tally, source: number): SourceTally => (t.by[SOURCES[source]!] ??= { ...NOTHING });

/** A hit that did damage. killed: it was the last one */
export function countHit(t: Tally, source: number, dealt: number, crit: boolean, killed: boolean): void {
  const row = from(t, source);
  row.damage += dealt;
  if (killed) row.kills++;
  if (crit) t.crits++;
  if (dealt > t.biggest) t.biggest = dealt;
}

const numbers = Object.keys(ZERO) as (keyof Numbers)[], columns = Object.keys(NOTHING) as (keyof SourceTally)[];

export function addTally(sum: Tally, t: Tally): void {
  for (const k of numbers) sum[k] = k === 'biggest' ? Math.max(sum[k], t[k]) : sum[k] + t[k];
  for (const [id, row] of Object.entries(t.by) as [Source, SourceTally][]) {
    const to = from(sum, SOURCE[id]);
    for (const k of columns) to[k] += row[k];
  }
}

/** A copy with short numbers for the wire */
export function roundTally(t: Tally): Tally {
  const round = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 10) / 10])) as T;
  const { by, ...rest } = t;
  return { ...round(rest), by: Object.fromEntries(Object.entries(by).map(([id, row]) => [id, round(row)])) };
}

/** From a saved run. Whatever is missing or unknown counts as nothing, statistics are no reason to lose a run. */
export function readTally(v: unknown): Tally {
  const o = record(v), by = record(o.by);
  const t: Tally = { ...fill(ZERO, o), by: {} };
  for (const id of SOURCES) if (Object.hasOwn(by, id)) t.by[id] = fill(NOTHING, record(by[id]));
  return t;
}
const record = (v: unknown) => (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
const fill = <T extends object>(zero: T, o: Record<string, unknown>) =>
  Object.fromEntries(Object.keys(zero).map((k) => [k, typeof o[k] === 'number' && Number.isFinite(o[k]) ? o[k] : 0])) as T;
