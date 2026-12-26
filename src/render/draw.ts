/** Drawing helpers for everything that ends up in the atlas. One unit is one unit of the world. */
export type Ctx = CanvasRenderingContext2D;

/** Texture pixels per world unit */
export const S = 2;
/** Size of a weapon's picture, and where its grip is */
export const WEAPON_W = 100, WEAPON_H = 34, GRIP = 14;
export const WEAPON_ANCHOR = GRIP / WEAPON_W;
/** Length of an upper arm and of a forearm */
export const ARM = 10.5;

export function rr(g: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line = 'rgba(8,8,12,.85)', lw = 1.6): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (lw > 0) { g.lineWidth = lw; g.strokeStyle = line; g.stroke(); }
}
export function circle(g: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient, lw = 0): void {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = fill;
  g.fill();
  if (lw) { g.lineWidth = lw; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke(); }
}
export function shade(g: Ctx, r: number, inner: string, outer: string): CanvasGradient {
  const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  return gr;
}

export interface CharacterArt {
  /** Half the shoulder width, depth of the torso and half the height of the pack, 0 for none */
  build: [half: number, depth: number, pack: number];
  /** Head gear and clothing on top of the body, not tinted */
  head: (g: Ctx) => void;
}

export function face(g: Ctx, hair = '#3a2618'): void {
  rr(g, -8.5, -8.5, 17, 17, 4, shade(g, 13, '#f6cda6', '#c98f63'));
  g.fillStyle = hair; g.beginPath(); g.roundRect(-7.8, -7.8, 9, 15.6, 3.4); g.fill();
}
export function eyes(g: Ctx): void {
  for (const s of [-1, 1]) circle(g, 5.6, s * 3.6, 1.25, '#1b120c');
}

/** A shield held up, seen from above: a bent plate across the front. h: half its width */
export function plate(g: Ctx, h: number, thick: number, face: string, rim: string): void {
  g.beginPath();
  g.moveTo(-1, -h);
  g.quadraticCurveTo(thick * 2.3, 0, -1, h);
  g.quadraticCurveTo(-thick * 0.5, 0, -1, -h);
  g.fillStyle = face; g.fill();
  g.lineWidth = 3.6; g.strokeStyle = 'rgba(8,8,12,.9)'; g.stroke();
  g.lineWidth = 1.6; g.strokeStyle = rim; g.stroke();
}
