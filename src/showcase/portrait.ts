/**
 * Pictures for the showcase, painted from the same atlas as the game: a character with their weapon, turning and
 * walking, and weapons on their own.
 */
import type { Texture } from 'pixi.js';
import { S, type Atlas } from '../render/atlas';
import { WEAPON_ANCHOR } from '../render/draw';
import { extraAt, extraTexture, figure, hasHead, partAngle, type Extra, type Part } from '../render/figure';
import { gearOf, weaponPicture } from '../render/levels';
import { gunPose } from '../render/melee';
import { CHARACTERS, type CharacterId, type WeaponId } from '../sim/content';

type Ctx = CanvasRenderingContext2D;
const source = (t: Texture) => t.source.resource as HTMLCanvasElement;

const tints = new WeakMap<Texture, { color: string; canvas: HTMLCanvasElement }>();
/** Body and arms are drawn bright in the atlas and get the player's colour here, like the tint of a sprite */
function tinted(t: Texture, color: string): HTMLCanvasElement {
  const known = tints.get(t);
  if (known?.color === color) return known.canvas;
  const f = t.frame, c = document.createElement('canvas');
  c.width = f.width; c.height = f.height;
  const g = c.getContext('2d')!, copy = () => g.drawImage(source(t), f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
  copy();
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = color;
  g.fillRect(0, 0, f.width, f.height);
  g.globalCompositeOperation = 'destination-in';
  copy();
  tints.set(t, { color, canvas: c });
  return c;
}

/** Sizes a canvas to what it covers on screen and clears it, with the origin in the middle */
function prepare(canvas: HTMLCanvasElement, world: number): Ctx {
  const px = Math.round(canvas.clientWidth * devicePixelRatio) || 1, py = Math.round(canvas.clientHeight * devicePixelRatio) || 1;
  if (canvas.width !== px || canvas.height !== py) { canvas.width = px; canvas.height = py; }
  const g = canvas.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, px, py);
  const k = Math.min(px, py) / world;
  g.setTransform(k, 0, 0, k, px / 2, py / 2);
  return g;
}

/** The part of a weapon's frame that has something in it, so that short and long ones are both centred and large */
const boxes = new WeakMap<Texture, [number, number, number, number]>();
function box(t: Texture): [number, number, number, number] {
  let b = boxes.get(t);
  if (b) return b;
  const f = t.frame, c = document.createElement('canvas');
  c.width = f.width; c.height = f.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(source(t), f.x, f.y, f.width, f.height, 0, 0, f.width, f.height);
  const data = g.getImageData(0, 0, f.width, f.height).data;
  let l = f.width, r = 0, top = f.height, bottom = 0;
  for (let y = 0; y < f.height; y++)
    for (let x = 0; x < f.width; x++) {
      if (data[(y * f.width + x) * 4 + 3]! < 24) continue;
      l = Math.min(l, x); r = Math.max(r, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
  b = r > l ? [f.x + l, f.y + top, r - l, bottom - top] : [f.x, f.y, f.width, f.height];
  boxes.set(t, b);
  return b;
}

/** What each character consists of with the weapons they start with. It never changes. */
const figures = new Map<CharacterId, Portrait>();
/** x, y: the middle of the figure including weapons. size: the circle around it that nothing leaves while it turns */
interface Portrait { parts: Part[]; x: number; y: number; size: number }

function portrait(parts: Part[]): Portrait {
  const corners = parts.flatMap((q) => {
    const f = q.tex.frame, [x, y, w, h] = box(q.tex), c = Math.cos(q.rot), s = Math.sin(q.rot);
    return [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => {
      const u = ((px! - f.x - f.width * q.ax) / S) * q.sx, v = ((py! - f.y - f.height / 2) / S) * q.sy;
      return [q.x + u * c - v * s, q.y + u * s + v * c] as const;
    });
  });
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
  return { parts, x, y, size: 2 * Math.max(...corners.map((p) => Math.hypot(p[0] - x, p[1] - y))) };
}

/** time in seconds: the figure turns slowly and walks on the spot */
export function paintCharacter(canvas: HTMLCanvasElement, atlas: Atlas, id: CharacterId, color: string, time: number): void {
  const swing = Math.sin(time * 9) * 6, [first, second] = CHARACTERS[id].weapons;
  let whole = figures.get(id);
  if (!whole) figures.set(id, (whole = portrait(figure(atlas, id, first, second))));
  const g = prepare(canvas, Math.max(86, whole.size + 4));
  g.rotate(time * 0.7 - 0.6);
  g.translate(-whole.x, -whole.y);
  for (const q of whole.parts) {
    const f = q.tex.frame, w = f.width / S, h = f.height / S;
    g.save();
    g.translate(q.tex === atlas.foot ? Math.sign(-q.y) * swing - 1 : q.x, q.y);
    g.rotate(partAngle(q, time));
    g.scale(q.sx, q.sy);
    if (q.tinted) g.drawImage(tinted(q.tex, color), -w * q.ax, -h / 2, w, h);
    else g.drawImage(source(q.tex), f.x, f.y, f.width, f.height, -w * q.ax, -h / 2, w, h);
    g.restore();
  }
}

export function paintWeapon(canvas: HTMLCanvasElement, atlas: Atlas, id: WeaponId, time: number, tier = 1): void {
  const g = prepare(canvas, 100), t = weaponPicture(atlas, id, tier), pictures: [Texture, x: number, ax: number][] = [[t, 0, WEAPON_ANCHOR], ...gearOf(atlas, id, tier).map((g): [Texture, number, number] => [g, 0, WEAPON_ANCHOR])];
  // Heads are pictures of their own
  if (hasHead(id)) {
    const e: Extra = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, ax: 0.5 };
    extraAt(id, { ...gunPose(), x: 0, y: 0, a: 0 }, e);
    pictures.push([extraTexture(atlas, id, tier)!, e.x, e.ax]);
  }
  // Where each one lies, with the grip at 0, and what all of them cover
  const placed = pictures.map(([tex, at, ax]) => {
    const f = tex.frame, [x, y, w, h] = box(tex);
    return { tex, x, y, w, h, left: at + (x - f.x - f.width * ax) / S, top: (y - f.y - f.height / 2) / S };
  });
  const left = Math.min(...placed.map((q) => q.left)), right = Math.max(...placed.map((q) => q.left + q.w / S));
  const top = Math.min(...placed.map((q) => q.top)), bottom = Math.max(...placed.map((q) => q.top + q.h / S)), w = right - left, h = bottom - top;
  // The room has to hold it while it is tilted
  const room = 100 * Math.max(1, canvas.width / canvas.height), k = Math.min((room * 0.9) / (w * 0.9 + h * 0.45), 92 / (w * 0.45 + h * 0.9));
  g.rotate(-0.35 + Math.sin(time * 1.6) * 0.12);
  g.scale(k, k);
  g.translate(-(left + right) / 2, -(top + bottom) / 2);
  for (const q of placed) g.drawImage(source(q.tex), q.x, q.y, q.w, q.h, q.left, q.top, q.w / S, q.h / S);
}

/**
 * The player as the game shows them right now, enlarged: cut out of the game's canvas. Has to be called in the same
 * frame right after the renderer, the browser does not keep the picture any longer.
 */
export function paintCloseUp(canvas: HTMLCanvasElement, game: HTMLCanvasElement, at: { x: number; y: number }): void {
  const g = canvas.getContext('2d')!;
  const px = Math.round(canvas.clientWidth * devicePixelRatio) || 1, py = Math.round(canvas.clientHeight * devicePixelRatio) || 1;
  if (canvas.width !== px || canvas.height !== py) { canvas.width = px; canvas.height = py; }
  // 130 units of the world around the player, the camera shows about 740 from top to bottom
  const ratio = game.width / game.clientWidth, side = ((130 * innerHeight) / 740) * ratio, wide = side * (px / py);
  g.drawImage(game, at.x * ratio - wide / 2, at.y * ratio - side / 2, wide, side, 0, 0, px, py);
}
