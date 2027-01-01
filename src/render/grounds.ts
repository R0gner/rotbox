import { ZONES, type ZoneDef } from '../sim/content';
import type { Zone } from '../sim/units';

/** Seconds in which one goes that is taken away by the rules, and how fast one goes on that is laid somewhere else, px per second: about as fast as what carries it */
const GOES = 0.12, CARRIED = 1000;
/** With less time than this left it has faded already */
const FADED = 0.05;
/** first: the one it was when it came into the picture, now: the one that it is in the rules. shown: what it looked like in the last picture */
interface Shown { first: Zone; now: Zone; shown: Zone; there: number; picture: number }
/** there: how much of it is left, 1 as long as it is in the rules. first: which one it is */
type Draw = (z: Zone, there: number, first: Zone) => void;

/**
 * What lies on the ground, in the picture. The rules take it away within one step: a new one takes its place, there are too many of them,
 * or somebody picks it up. Here that takes a moment. Burning ground is left out, it goes out by itself, see addZone().
 */
export class Grounds {
  private readonly all = new Map<string, Shown>();
  private picture = 0;
  clear(): void { this.all.clear(); }
  /** Those in the rules, and after them those that are gone there, for as long as something of them is left to see. dt: seconds since the last picture */
  draw(zones: readonly Zone[], dt: number, draw: Draw): void {
    this.picture++;
    for (const z of zones) {
      if ((ZONES[z.kind] as ZoneDef).burns) { draw(z, 1, z); continue; }
      const s = this.of(z, dt);
      draw(s.shown, 1, s.first);
    }
    for (const [key, s] of this.all) {
      if (s.picture === this.picture) continue;
      s.there -= dt / GOES;
      if (s.there <= 0 || s.shown.life < FADED) this.all.delete(key); else draw(s.shown, s.there, s.first);
    }
  }
  private of(z: Zone, dt: number): Shown {
    // By its place: online every snapshot has zones of its own
    let key = `${z.kind} ${z.owner} ${Math.round(z.x)} ${Math.round(z.y)}`;
    while (this.all.get(key)?.picture === this.picture) key += ' on top';
    const was = this.all.get(key) ?? this.moved(z, key);
    if (!was) { const s = { first: z, now: z, shown: { ...z }, there: 1, picture: this.picture }; this.all.set(key, s); return s; }
    const { x, y } = was.shown, dx = z.x - x, dy = z.y - y, d = Math.hypot(dx, dy), part = d > CARRIED * dt ? (CARRIED * dt) / d : 1;
    was.now = z; was.there = 1; was.picture = this.picture;
    Object.assign(was.shown, z, { x: x + dx * part, y: y + dy * part });
    return was;
  }
  /** The same one, which lies somewhere else now: a bolt has carried the end of its wire on */
  private moved(z: Zone, key: string): Shown | undefined {
    for (const [old, s] of this.all) if (s.now === z) { this.all.delete(old); this.all.set(key, s); return s; }
    return undefined;
  }
}
