import type { PlayerView } from './renderer';

/** A gun that fires again within so many seconds stays back until then: it has hardly any time in between that could be seen */
const HOLDS = 0.07;
/**
 * How far a gun is thrown back that has just fired, 0 to 1: at once, and softly to the front again. One that fires all the time stays back
 * instead of trembling. slot: which of the two that somebody holds, wait: seconds until it can fire again, whole: how long that is at first
 */
export function kicked(v: PlayerView, slot: 0 | 1, wait: number, whole: number, dt: number): number {
  const shot = v.shot[slot];
  // The next round is in there: it has fired
  if (wait > shot.wait) shot.holds = wait < HOLDS ? HOLDS : 0; else shot.holds -= dt;
  shot.wait = wait;
  const fired = wait > whole || shot.holds > 0, was = v.kick[slot], now = was + ((fired ? 1 : 0) - was) * (1 - Math.exp(-dt * (fired ? 90 : 16)));
  v.kick[slot] = now;
  return now;
}
