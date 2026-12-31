/** The last one has fallen: what flies hangs in the air for a moment, and a ring of light runs over the field. The coins and the way into the shop are in src/waveend.ts. */
import type { Renderer } from '../renderer';
import type { Look } from './types';

/** So long everything that flies around is slow, in seconds */
const BREATH = 0.28;
/** Where somebody was killed last, by picture */
const last = new WeakMap<Renderer, { x: number; y: number }>();

function ring(r: Renderer, large: boolean): void {
  const at = last.get(r);
  if (!at) return;
  const { atlas: A } = r, { x, y } = at;
  // After the time to collect it is no news any more
  last.delete(r);
  r.breath = BREATH;
  r.light(x, y, large ? 2600 : 1900, 0xffe2a8, large ? 1.1 : 0.8);
  r.emit({ tex: A.glow, x, y, life: 0.3, size: 2.2, grow: 5, tint: 0xfff0cc, glow: true, alpha: 0.7, drag: 0 });
  for (const [grow, alpha] of large ? [[34, 0.8], [23, 0.5], [14, 0.35]] as const : [[30, 0.7], [19, 0.35]] as const) r.emit({ tex: A.ring, x, y, life: 0.75, size: 0.4, grow, tint: 0xffe2a8, glow: true, alpha, drag: 0 });
}

export const waveend: Look = {
  events(r, sim, e) {
    switch (e.t) {
      case 'kill': last.set(r, { x: e.x, y: e.y }); break;
      case 'claim': ring(r, true); break;
      case 'cleared': if (!sim.arena) ring(r, sim.isLast); break;
      case 'wave': last.delete(r); break;
    }
  },
};
