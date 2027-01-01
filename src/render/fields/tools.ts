/** What every theme paints with. How to add one: docs/fields.md */
import type { Prop } from '../../sim/fields/types';
import { TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';

export type Ctx = CanvasRenderingContext2D;
/** Paints a part of it and then says `yield`, every millisecond or so: the next field is painted bit by bit while the shop is open */
type Painter = (g: Ctx, map: GameMap, rng: Rng) => Generator<void>;
/** The plan in the head of the shop: what is tall is light, what one shoots over is dim */
export interface Inks { ground: string; tall: string; low: string; wet?: string }
/** ground: everything that is flat, shadows and the fence as well. props: what stands on it, people walk behind nothing of it */
export interface Paints {
  ground: Painter; props: Painter; plan: Inks;
  /** What falls over (Prop.tips) is in neither of them: it has a picture of its own with its shadow. side: 0 it stands, 1 it lies to the left or up, 2 to the right or down */
  tip?: (p: Pen, t: Prop, side: number) => void;
}
/** Around the picture of something that falls over there is so much room for what lies beside it */
export const SPILL = 100;
export const px = (t: Prop): [x: number, y: number, w: number, h: number] => [t.c * TILE, t.r * TILE, t.w * TILE, t.h * TILE];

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
/** The shadow of a block. What is low has a short one. inset: it is so much narrower than its tiles */
export function shade(p: Pen, t: Prop, inset = 0): void {
  const [left, y, width, h] = px(t), x = left + inset, w = width - inset * 2, d = t.low ? 13 : 28;
  p.shape([[x, y + h], [x + d, y + h + d], [x + w + d, y + h + d], [x + w + d, y + d], [x + w, y], [x + w, y + h]], 'rgba(0,0,0,.32)', 0);
}
/** Paints every obstacle by its kind. Whatever stands further down is in front. */
export const standing = (draw: Record<string, (p: Pen, t: Prop) => void>): Painter => function* (g, map, rng) {
  const p = new Pen(g, rng);
  for (const [n, t] of map.props.filter((q) => !q.tips).sort((a, b) => a.r + a.h - b.r - b.h).entries()) { draw[t.kind!]!(p, t); if (n % 3 === 2) yield; }
};
/** Shadows end where the field does */
export function within(g: Ctx, paint: () => void): void { g.save(); g.beginPath(); g.rect(0, 0, WORLD_W, WORLD_H); g.clip(); paint(); g.restore(); }
/** A low wall all around in two colours, which change every so many px */
export function edge(p: Pen, step: number, a: string, b: string): void {
  for (const [x, y, w, h] of [[-14, -14, WORLD_W + 28, 14], [-14, 0, 14, WORLD_H], [WORLD_W, 0, 14, WORLD_H], [-14, WORLD_H, WORLD_W + 28, 14]] as const) p.rect(x, y, w, h, INK);
  for (let i = 0; i * step < WORLD_W; i++) for (const y of [-11, WORLD_H + 2]) p.rect(i * step, y, step, 9, i % 2 ? a : b);
  for (let i = 0; i * step < WORLD_H; i++) for (const x of [-11, WORLD_W + 2]) p.rect(x, i * step, 9, step, i % 2 ? a : b);
}
/** The striped fence around the yard */
export function fence(g: Ctx): void {
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-12, -12, WORLD_W + 24, 12); g.fillRect(-12, 0, 12, WORLD_H); g.fillRect(WORLD_W, 0, 12, WORLD_H); g.fillRect(-12, WORLD_H, WORLD_W + 24, 12);
  for (let i = 0; i * 25 < WORLD_W; i++) { g.fillStyle = i % 2 ? '#c9a233' : '#26272a'; g.fillRect(i * 25, -9, 25, 7); g.fillRect(i * 25, WORLD_H + 2, 25, 7); }
  for (let i = 0; i * 25 < WORLD_H; i++) { g.fillStyle = i % 2 ? '#c9a233' : '#26272a'; g.fillRect(-9, i * 25, 7, 25); g.fillRect(WORLD_W + 2, i * 25, 7, 25); }
}
