/** The trains on a field with tracks, and the light that announces them. When and where they come is in src/sim/fields/trains.ts. */
import { Container, Sprite, Texture } from 'pixi.js';
import { TRAIN } from '../sim/content';
import { trainAt } from '../sim/fields/trains';
import { TRACK_ROWS } from '../sim/fields/types';
import { TILE, WORLD_W, type GameMap } from '../sim/map';
import { Rng } from '../sim/rng';
import type { Sim } from '../sim/sim';
import { Pen, lit } from './fields/tools';
import type { Renderer } from './renderer';

/** How far its roof is above the tracks, and how much room it leaves beside it */
const UP = 20, SIDE = 9, LONG = TRAIN.cars * TRAIN.car, WIDE = TRACK_ROWS * TILE;
/** A lamp on both platforms every so many px. They pulse so often per second, calm enough for everybody. */
const LAMPS = { every: 300, pulses: 1.5, far: 24 };
const WARM = 0xffe2a8, ALARM = 0xff4a2a;

/** Red cars with white stripes, seen from above and a little from the front. Both ends are the same, so it can go either way. */
function picture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = LONG; c.height = WIDE + UP;
  const p = new Pen(c.getContext('2d')!, new Rng(1)), high = WIDE - SIDE * 2;
  for (let n = 0; n < TRAIN.cars; n++) {
    const x = n * TRAIN.car + 4, w = TRAIN.car - 8, y = SIDE;
    if (n) { p.box(x - 14, y + 34, 20, high - 50, 2, '#1d1f23'); for (let k = 0; k < 3; k++) p.rect(x - 11 + k * 5, y + 36, 2, high - 54, '#3b3f46'); }
    // Its side with the windows, then the roof
    p.box(x, y + UP, w, high, 12, '#8e2320', 2.5); p.rect(x + 8, y + high + 2, w - 16, 5, '#d9d6cc');
    for (let k = 0; k < 9; k++) p.rect(x + 20 + k * 49, y + high - 9, 36, 9, '#ffdf9a');
    p.box(x, y, w, high - 12, 12, '#b8302b', 2.5); p.rect(x + 3, y + 14, w - 6, 9, '#e6e2d6'); p.rect(x + 3, y + high - 34, w - 6, 9, '#e6e2d6');
    p.box(x + 34, y + 36, w - 68, high - 84, 6, '#9d2824', 1.6);
    for (let k = 0; k < 2; k++) { const ax = x + 80 + k * 210; p.box(ax, y + 42, 100, high - 96, 4, '#7d8388', 1.8); for (let i = 0; i < 8; i++) p.rect(ax + 9 + i * 11, y + 47, 5, high - 106, '#4b5055'); }
    lit(p.g, x + 2, y + 2, w - 4, high - 16);
  }
  // The windscreens of the drivers
  for (const x of [10, LONG - 30]) { p.box(x, SIDE + 26, 20, high - 64, 5, '#1b2a33', 2); p.rect(x + 4, SIDE + 31, 4, high - 78, 'rgba(190,225,240,.5)'); }
  return c;
}

export class Trains {
  readonly view = new Container();
  private sprite: Sprite | null = null;

  /** Another field. paints: false without a graphics card, then only its lights are worked out */
  lay(map: GameMap, paints: boolean): void {
    if (this.sprite && !map.tracks.length) { this.sprite.destroy({ texture: true, textureSource: true }); this.sprite = null; }
    if (!this.sprite && paints && map.tracks.length) this.view.addChild(this.sprite = new Sprite(Texture.from(picture())));
    this.view.visible = false;
  }
  /** rail: between the last two steps, like everything that moves */
  show(r: Renderer, sim: Sim, rail: number): void {
    const t = trainAt(sim.map, rail), glow = r.atlas.glow, there = !!t && t.wait <= 0;
    this.view.visible = there;
    if (!t) return;
    const middle = (t.top + t.bottom) / 2, left = Math.min(t.front, t.back), right = left + LONG, near = 1 - t.wait / TRAIN.warn, gone = t.to > 0 ? WORLD_W - t.back : t.front + LONG;
    /** It fades out while the last car leaves */
    const last = Math.max(0, Math.min(1, gone / 400));
    // Whoever does not see the end of the track sees the lamps along it, and how its light comes closer on the rails
    const pulse = 0.5 - 0.5 * Math.cos(rail * LAMPS.pulses * Math.PI * 2), on = Math.min(1, near * 8) * last;
    for (let x = LAMPS.every / 2; x < WORLD_W; x += LAMPS.every) for (const y of [t.top - LAMPS.far, t.bottom + LAMPS.far]) {
      r.glow.put(glow, x, y, 0, 0.55, 0.55, ALARM, (0.25 + 0.75 * pulse) * on);
      r.lights.put(glow, x, y, 0, 2.6, 2.6, ALARM, (0.15 + 0.6 * pulse) * on);
    }
    const reach = there ? 900 : near * near * WORLD_W;
    for (let k = 0; k < 8; k++) {
      const d = ((k + 0.5) / 8) * reach, x = t.front + t.to * d;
      if (x < -200 || x > WORLD_W + 200) continue;
      r.lights.put(glow, x, middle, 0, Math.max(2, reach / 190), 3.4, WARM, 0.55 * (1 - k / 9) * on);
      r.glow.put(glow, x, middle, 0, Math.max(1.4, reach / 260), 1.5, WARM, 0.16 * (1 - k / 9) * on);
    }
    if (!there) return;
    this.sprite?.position.set(left, t.top - UP);
    for (const y of [t.top + 38, t.bottom - 52]) { r.glow.put(glow, t.front - t.to * 4, y, 0, 0.9, 0.9, 0xfff4d0, 0.95); r.glow.put(glow, t.back + t.to * 4, y, 0, 0.55, 0.55, 0xff2a18, 0.9); }
    // Out of its windows
    for (let x = left + 90; x < right; x += 180) r.lights.put(glow, x, middle + 20, 0, 4.2, 4, WARM, 0.5);
  }
}
