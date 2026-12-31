/**
 * What lies over the field lets it through. The blocks of the players and the bars of the bosses fade as soon as somebody who has to be
 * seen is behind them, and come back a little later than they went, so nothing flickers at their edge. Where they are on the page is
 * measured only after they have changed, never once per picture.
 */

/** Something on the field, in pixels of the window */
export interface Spot { x: number; y: number; r: number }
export interface Area { l: number; t: number; r: number; b: number }

/** It comes back once nobody has been behind it for so many milliseconds, and nobody is this many pixels close to it either */
export const BACK = 300, EDGE = 12;

const touches = (a: Area, { x, y, r }: Spot, more = 0) => x + r + more > a.l && x - r - more < a.r && y + r + more > a.t && y - r - more < a.b;

/** One thing that fades: at once when somebody gets behind it, and back only after a while */
export class Fade {
  private left = 0;
  get on(): boolean { return this.left > 0; }
  step(area: Area, spots: readonly Spot[], ms: number): boolean {
    if (spots.some((s) => touches(area, s, this.on ? EDGE : 0))) this.left = BACK;
    else this.left = Math.max(0, this.left - ms);
    return this.on;
  }
}

/** All children of these boxes. Whoever is faded has the class behind, see hud.css. */
export class Behind {
  private stale = true;
  private parts: { e: Element; area: Area; fade: Fade }[] = [];
  /** By box and place: a block that is written anew goes on where the one before was */
  private readonly fades = new Map<string, Fade>();
  private readonly sizes = new ResizeObserver(() => { this.stale = true; });

  constructor(private readonly boxes: readonly HTMLElement[]) {
    const seen = new MutationObserver(() => { this.stale = true; });
    for (const b of boxes) { seen.observe(b, { childList: true }); this.sizes.observe(b); }
    window.addEventListener('resize', () => { this.stale = true; });
  }

  private measure(): void {
    this.stale = false;
    const before = new Set(this.parts.map(({ e }) => e));
    this.parts = this.boxes.flatMap((box) => [...box.children].map((e, n) => {
      const id = `${box.id}${n}`, fade = this.fades.get(id) ?? new Fade(), { left: l, top: t, right: r, bottom: b } = e.getBoundingClientRect();
      this.fades.set(id, fade);
      // The first look of an observer comes by itself and measures once more
      if (!before.delete(e)) this.sizes.observe(e);
      return { e, area: { l, t, r, b }, fade };
    }));
    for (const e of before) this.sizes.unobserve(e);
  }

  /** Once per picture */
  update(spots: readonly Spot[], ms: number): void {
    if (this.stale) this.measure();
    for (const { e, area, fade } of this.parts) e.classList.toggle('behind', fade.step(area, spots, ms));
  }
}
