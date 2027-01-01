/** The plan of a field, small enough for the head of the shop: what is tall is light, what one shoots over is dim, and the light place in the middle is where people begin. */
import { COLS, LOW, ROWS, type GameMap } from './sim/map';
import { WATER } from './sim/fields/types';
import { LOOKS } from './render/fields';

const SCALE = 3;
let made: { map: GameMap; laid: number; url: string } | null = null;
/** Painted once per field */
export function planOf(map: GameMap): string {
  if (made?.map === map && made.laid === map.laid) return made.url;
  const c = document.createElement('canvas'), g = c.getContext('2d')!, inks = LOOKS[map.field?.theme ?? 'yard'].plan;
  c.width = COLS * SCALE; c.height = ROWS * SCALE;
  g.fillStyle = inks.ground; g.fillRect(0, 0, c.width, c.height);
  if (inks.wet) { g.fillStyle = inks.wet; map.wet.forEach((v, i) => { if (v === WATER) g.fillRect((i % COLS) * SCALE, Math.floor(i / COLS) * SCALE, SCALE, SCALE); }); }
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(c.width / 2, c.height / 2, 7, 0, 7); g.fill();
  map.solid.forEach((v, i) => { if (v) { g.fillStyle = v === LOW ? inks.low : inks.tall; g.fillRect((i % COLS) * SCALE, Math.floor(i / COLS) * SCALE, SCALE, SCALE); } });
  made = { map, laid: map.laid, url: c.toDataURL() };
  return made.url;
}
