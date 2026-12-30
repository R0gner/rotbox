import type { PlayerView } from './renderer';

/**
 * How far a gun is thrown back that has just fired, 0 to 1: at once, and softly to the front again. One that fires all the time stays back
 * instead of trembling. slot: which of the two that somebody holds
 */
export function kicked(v: PlayerView, slot: 0 | 1, fired: boolean, dt: number): number {
  const was = v.kick[slot], now = was + ((fired ? 1 : 0) - was) * (1 - Math.exp(-dt * (fired ? 90 : 16)));
  v.kick[slot] = now;
  return now;
}
