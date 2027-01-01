/** What every theme paints with. How to add one: docs/fields.md */
import type { Prop } from '../../sim/fields/types';
import { TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';

export type Ctx = CanvasRenderingContext2D;
/** Paints a part of it and then says `yield`, every millisecond or so: the next field is painted bit by bit while the shop is open */
type Painter = (g: Ctx, map: GameMap, rng: Rng) => Generator<void>;
/** The plan in the head of the shop: what is tall is light, what one shoots over is dim */
export interface Inks { ground: string; tall: string; low: string }
/** ground: everything that is flat, shadows and the fence as well. props: what stands on it, people walk behind nothing of it */
export interface Paints { ground: Painter; props: Painter; plan: Inks }

export const box = (g: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 2): void => {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
  if (lw) { g.lineWidth = lw; g.strokeStyle = 'rgba(8,8,10,.9)'; g.stroke(); }
};
/** Light from the upper left */
export const lit = (g: Ctx, x: number, y: number, w: number, h: number): void => {
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, 'rgba(255,255,255,.2)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
};
/** Drop shadows of the obstacles */
export function shadows(g: Ctx, props: readonly Prop[]): void {
  g.fillStyle = 'rgba(0,0,0,.3)';
  for (const p of props) {
    const x = p.c * TILE, y = p.r * TILE, w = p.w * TILE, h = p.h * TILE, d = 26;
    g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + d, y + h + d); g.lineTo(x + w + d, y + h + d); g.lineTo(x + w + d, y + d); g.lineTo(x + w, y); g.lineTo(x + w, y + h); g.fill();
  }
}
const INK = 'rgba(8,8,10,.9)';
type Points = readonly (readonly [number, number])[];
/** Round strokes and shapes with ink around them, and what a ground is made of */
export class Pen {
  constructor(readonly g: Ctx, readonly rng: Rng) {}
  box(x: number, y: number, w: number, h: number, r: number, fill: string, lw = 2): void { box(this.g, x, y, w, h, r, fill, lw); }
  rect(x: number, y: number, w: number, h: number, fill: string): void { this.g.fillStyle = fill; this.g.fillRect(x, y, w, h); }
  round(x: number, y: number, r: number, fill: string, lw = 0, flat = 1): void {
    const { g } = this;
    g.beginPath(); g.ellipse(x, y, r, r * flat, 0, 0, 7); g.fillStyle = fill; g.fill();
    if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
  }
  shape(points: Points, fill: string, lw = 2): void {
    const { g } = this;
    this.line(points); g.closePath(); g.fillStyle = fill; g.fill();
    if (lw) { g.lineWidth = lw; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); }
  }
  /** A line with ink around it */
  limb(points: Points, width: number, color: string): void {
    const { g } = this;
    g.lineCap = g.lineJoin = 'round';
    for (const [w, c] of [[width + 4, INK], [width, color]] as const) { this.line(points); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  }
  /** rgb: three numbers with commas */
  stain(x: number, y: number, r: number, rgb: string, much: number): void {
    const { g } = this, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${much})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  private line(points: Points): void { this.g.beginPath(); points.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y))); }
}
/** All around the field */
export function fence(g: Ctx): void {
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-12, -12, WORLD_W + 24, 12); g.fillRect(-12, 0, 12, WORLD_H); g.fillRect(WORLD_W, 0, 12, WORLD_H); g.fillRect(-12, WORLD_H, WORLD_W + 24, 12);
  for (let i = 0; i * 25 < WORLD_W; i++) { g.fillStyle = i % 2 ? '#c9a233' : '#26272a'; g.fillRect(i * 25, -9, 25, 7); g.fillRect(i * 25, WORLD_H + 2, 25, 7); }
  for (let i = 0; i * 25 < WORLD_H; i++) { g.fillStyle = i % 2 ? '#c9a233' : '#26272a'; g.fillRect(-9, i * 25, 7, 25); g.fillRect(WORLD_W + 2, i * 25, 7, 25); }
}
