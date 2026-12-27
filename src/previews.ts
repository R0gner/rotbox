/**
 * The small moving pictures of the forms: the real weapon with its real rules and looks, see src/sim/preview.ts for what happens in them.
 * A menu only needs `<canvas data-show="sword 3">`, everything else is done in here.
 *
 * They must not cost anybody their frame rate: however many there are, at most one is drawn per frame, and next to each other only one
 * moves. The others hold the moment that says most. All of them share the graphics card and the canvas of the field.
 */
import type { Renderer } from './render/renderer';
import type { WeaponId } from './sim/content';
import { PreviewScene } from './sim/preview';
import { TICK } from './sim/sim';

/** Milliseconds between two pictures of the same scene */
const EVERY = 30;
/** Steps of the game per frame until a picture that does not move is ready */
const HURRY = 6;
/** A frame that hangs is not made up for */
const MOST_STEPS = 6;
/** Scenes that are kept, so that nobody waits again who goes back and forth */
const KEPT = 12;

interface Reel {
  scene: PreviewScene; view: Renderer;
  /** What has been drawn last, and where */
  canvas: HTMLCanvasElement | null; size: string; drawn: number;
  /** Time that has passed and was not played yet */
  owed: number;
  moves: boolean;
  /** The moment that says most is on the canvas */
  told: boolean;
  used: number;
}

export class Previews {
  private readonly reels = new Map<string, Reel>();
  private readonly spare: Renderer[] = [];
  private before = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  constructor(private readonly field: Renderer) {}

  /** Once per frame, right before the field is drawn. within: where to look for them, null as long as there are none. */
  update(within: ParentNode | null, now: number): void {
    const dt = Math.min(100, now - this.before);
    this.before = now;
    if (!within) { if (this.reels.size) this.forget(0); return; }
    const all = [...within.querySelectorAll<HTMLCanvasElement>('canvas[data-show]')];
    if (!all.length) return;
    const reels = all.map((canvas) => this.reelOf(canvas, now));
    const moving = new Set(this.calm.matches ? [] : this.groups(all).map((n) => reels[n]!));
    let next: Reel | null = null;
    for (const r of new Set(reels)) {
      const moves = moving.has(r);
      // Whoever stops goes on to the next good moment and stays there
      if (moves !== r.moves) Object.assign(r, { moves, told: false, owed: 0 });
      if (moves) r.owed += dt;
      const rests = moves ? now - r.drawn < EVERY : r.told && r.size === sizeOf(r.canvas!);
      if (rests) continue;
      if (!next || r.drawn < next.drawn) next = r;
    }
    if (next) this.draw(next, now);
    if (this.reels.size > KEPT) this.forget(KEPT);
  }

  /** Which one moves of those that belong together: the selected one, and before anybody has pointed at one they take turns */
  private groups(all: readonly HTMLCanvasElement[]): number[] {
    const by = new Map<Element | null, number[]>();
    all.forEach((c, n) => { const group = c.closest('[data-shows]'); by.set(group, [...(by.get(group) ?? []), n]); });
    return [...by.values()].map((ns) => ns.find((n) => all[n]!.closest('.on')) ?? ns[this.turnOf(ns.map((n) => all[n]!))]!);
  }
  private readonly turns = new WeakMap<HTMLCanvasElement, number>();
  private turnOf(cards: readonly HTMLCanvasElement[]): number { return (this.turns.get(cards[0]!) ?? 0) % cards.length; }

  private reelOf(canvas: HTMLCanvasElement, now: number): Reel {
    const show = canvas.dataset.show!, key = `${canvas.closest<HTMLElement>('[data-p]')?.dataset.p ?? ''} ${show}`;
    let r = this.reels.get(key);
    if (!r) {
      const [id, rung] = show.split(' ') as [WeaponId, string], view = this.spare.pop() ?? this.field.small();
      this.reels.set(key, (r = { scene: new PreviewScene(id, Number(rung)), view, canvas, size: '', drawn: 0, owed: 0, moves: false, told: false, used: now }));
      view.reset(r.scene.sim, 0);
    }
    // The menu has put a new one in its place
    if (r.canvas !== canvas) Object.assign(r, { canvas, size: '', told: r.told && r.moves });
    r.used = now;
    return r;
  }
  private forget(most: number): void {
    const old = [...this.reels].filter(([, r]) => !most || r.used < this.before).sort(([, a], [, b]) => a.used - b.used);
    for (const [key, r] of old.slice(0, this.reels.size - most)) { this.reels.delete(key); r.view.reset(r.scene.sim, 0); this.spare.push(r.view); }
  }

  private draw(r: Reel, now: number): void {
    const { scene, view } = r, steps = r.moves ? Math.min(MOST_STEPS, Math.floor(r.owed / 1000 / TICK)) : HURRY;
    if (r.moves) r.owed = Math.min(r.owed - steps * TICK * 1000, 50);
    for (let n = 0; n < steps && !r.told; n++) {
      if (!scene.tick()) { view.reset(scene.sim, 0); this.nextTurn(r); }
      view.lowEffects = this.field.lowEffects;
      view.handle(scene.sim.events, scene.sim);
      // Effects go on with every step, only the last one is drawn
      if (n < steps - 1) this.play(r, false);
      if (!r.moves && scene.telling) r.told = true;
    }
    this.play(r, true);
    r.drawn = now;
  }
  /** One round is over, now the other one moves */
  private nextTurn(r: Reel): void {
    const group = r.canvas?.closest('[data-shows]'), first = group?.querySelector<HTMLCanvasElement>('canvas[data-show]');
    if (r.moves && first && !group!.querySelector('.on')) this.turns.set(first, (this.turns.get(first) ?? 0) + 1);
  }

  private play(r: Reel, paints: boolean): void {
    const { scene, view } = r, canvas = r.canvas!, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const { left, right, y } = scene.frame, zoom = w / (right - left);
    Object.assign(view.shown, { x: (left + right) / 2, y, zoom, w, h });
    view.render(scene.sim, 1, TICK, paints);
    if (!paints) return;
    const game = this.field.app.canvas, ratio = this.field.app.renderer.resolution, px = Math.round(w * ratio), py = Math.round(h * ratio), g = canvas.getContext('2d')!;
    if (canvas.width !== px || canvas.height !== py) { canvas.width = px; canvas.height = py; }
    r.size = sizeOf(canvas);
    g.drawImage(game, 0, 0, px, py, 0, 0, px, py);
  }
}
const sizeOf = (c: HTMLCanvasElement): string => `${c.clientWidth} ${c.clientHeight}`;
