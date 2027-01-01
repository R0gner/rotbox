/** Ground and obstacles are painted once per field and then shown as a finished texture. */
import { Texture } from 'pixi.js';
import { COLS, ROWS, TILE, WORLD_H, WORLD_W, type GameMap } from '../sim/map';
import { Rng } from '../sim/rng';
import { LOOKS } from './fields';
import { Pen, SPILL, type Ctx } from './fields/tools';

export const BORDER = 90;

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** One thing that falls over, as it stands or as it lies. The picture begins SPILL to the upper left of it. */
export function tipPicture(map: GameMap, n: number, side: number): HTMLCanvasElement {
  const t = map.tips[n]!, [c, g] = canvas(t.w * TILE + SPILL * 2, t.h * TILE + SPILL * 2), { theme, seed } = map.field!;
  g.translate(SPILL - t.c * TILE, SPILL - t.r * TILE);
  // The same goods, whether it stands or lies
  LOOKS[theme].tip!(new Pen(g, new Rng(seed + n * 7919)), t, side);
  return c;
}

/** The pictures of one field. step() paints for so many ms and says whether they are finished. */
export class Painting {
  private readonly ground = canvas(WORLD_W + BORDER * 2, WORLD_H + BORDER * 2);
  private readonly props = canvas(COLS * TILE, ROWS * TILE + 20);
  private readonly tips: HTMLCanvasElement[] = [];
  private readonly work: Generator<void>;

  constructor(private readonly map: GameMap) { this.work = this.paint(); }

  private *paint(): Generator<void> {
    // The list of an old save does not say what the ground between it looks like
    const { theme, seed } = this.map.field ?? { theme: 'yard', seed: 0 }, look = LOOKS[theme], [c, g] = this.ground;
    g.fillStyle = '#23272b';
    g.fillRect(0, 0, c.width, c.height);
    g.translate(BORDER, BORDER);
    yield* look.ground(g, this.map, new Rng(seed ^ 0x5eed));
    yield;
    yield* look.props(this.props[1], this.map, new Rng(seed ^ 0xb0c5));
    for (const n of this.map.tips.keys()) { yield; this.tips.push(tipPicture(this.map, n, 0)); }
  }
  step(ms: number): boolean {
    const until = performance.now() + ms;
    do if (this.work.next().done) return true; while (performance.now() < until);
    return false;
  }
  textures(): { ground: Texture; props: Texture; tips: Texture[] } {
    return { ground: Texture.from(this.ground[0]), props: Texture.from(this.props[0]), tips: this.tips.map((c) => Texture.from(c)) };
  }
}
