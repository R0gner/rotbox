/** The first aid pack on the ground, for the medic and for the levels of the pack. The picture is in looks/medic.ts. */
import type { Zone } from '../sim/units';
import type { Renderer } from './renderer';

const HEAL = 0x5dff9a;

export function drawPack(r: Renderer, z: Zone): void {
  const A = r.atlas, left = Math.min(1, z.life / 3), beat = 0.5 + 0.5 * Math.sin(r.time * 4);
  r.shadows.put(A.shadow, z.x + 3, z.y + 5, 0, 0.6);
  r.things.put(A.extra.medicPack!, z.x, z.y, 0, 1, 1, 0xffffff, z.life > 3 || r.time % 0.3 < 0.2 ? 1 : 0.45);
  r.glow.put(A.glow, z.x, z.y, 0, 0.6 + 0.1 * beat, undefined, HEAL, 0.25 * left);
  r.lights.put(A.glow, z.x, z.y, 0, 2.4, 2.4, 0xb8ffd0, 0.6 * left);
}
