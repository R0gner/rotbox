/** What stands on the field and can fall over (GameMap.tips): each has a picture of its own, and another one once it lies there. */
import { Container, Sprite, Texture } from 'pixi.js';
import { TILE, type GameMap } from '../sim/map';
import { SPILL } from './fields/tools';
import { tipPicture } from './ground';

/** Seconds until it lies there, and how far its top has come by then, in px */
const FALL = 0.16, LEAN = 34;
interface Tip { sprite: Sprite; x: number; y: number; stands: Texture; lies: Texture | null; side: number; t: number }

export class Tips {
  readonly view = new Container();
  private all: Tip[] = [];

  /** Another field. Without pictures nothing is drawn. */
  lay(map: GameMap, pictures: readonly Texture[]): void {
    for (const { sprite, stands, lies } of this.all) { sprite.destroy(); stands.destroy(true); lies?.destroy(true); }
    this.all = pictures.map((stands, n) => {
      const { c, r } = map.tips[n]!, sprite = new Sprite(stands);
      this.view.addChild(sprite);
      return { sprite, x: c * TILE - SPILL, y: r * TILE - SPILL, stands, lies: null, side: 0, t: FALL };
    });
    // Whoever comes later finds it lying there
    this.show(map, FALL);
  }
  show(map: GameMap, dt: number): void {
    for (const [n, tip] of this.all.entries()) {
      const side = map.side(n), { sprite } = tip;
      if (side !== tip.side) {
        tip.side = side; tip.t = 0;
        tip.lies?.destroy(true);
        tip.lies = side ? Texture.from(tipPicture(map, n, side)) : null;
      }
      tip.t = Math.min(FALL, tip.t + dt);
      const falls = side > 0 && tip.t < FALL, lean = falls ? (tip.t / FALL) ** 2 * LEAN * (side === 1 ? -1 : 1) : 0, { w, h } = map.tips[n]!;
      sprite.texture = side && !falls ? tip.lies! : tip.stands;
      sprite.position.set(tip.x + (w > h ? 0 : lean), tip.y + (w > h ? lean : 0));
    }
  }
}
