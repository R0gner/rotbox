/**
 * What bosses have around them: a bar with their name and health, a mark at the edge of the picture, and how the Brood Mother, her eggs
 * and the Gravedigger look. Rules in src/sim/bosses/. The Box itself is drawn in atlas.ts.
 */
import type { Graphics } from 'pixi.js';
import { t } from '../../i18n';
import { MOODS, cracks, furious, landing, ripeness } from '../../sim/bosses/brood';
import { BROOD, GRAVE, Z_BROOD, Z_DIGGER, Z_EGG, Z_HATCHLING, ZOMBIES, isBoss } from '../../sim/content';
import { DIGS, buried, progress, type DiggerDeed } from '../../sim/bosses/digger';
import type { Sim } from '../../sim/sim';
import { oval } from '../creatures';
import { circle, rr, shade, type Ctx } from '../draw';
import { memory } from '../memory';
import { rand, type Renderer } from '../renderer';
import type { Look } from './types';

/** Eggs and everything that glows in the Brood Mother. No other mark has this colour. */
export const TEAL = 0x45e6cf;
/** The Gravedigger: old bone */
export const BONE = 0xe6cfa0;
const WEAK = 0xffe04a, EARTH = 0x9a6b42;
const RIPE = 0xff5a3a, SKIN = 0xe0a3a8;

/** Between two colours, k: 0..1 */
function mixed(a: number, b: number, k: number): number {
  const part = (shift: number) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return part(16) | part(8) | part(0);
}
/** An egg turns from teal to red as it ripens */
export const eggColor = (sim: Sim, i: number): number => mixed(TEAL, RIPE, ripeness(sim, i) ** 1.5);

const wholeness = (sim: Sim, i: number): number => Math.max(0, Math.min(1, sim.zhp[i]! / sim.zmax[i]!));
/** What an egg looks like while it ripens: it glows, turns red and shakes, and the ring around it closes. The more it has taken, the more cracks it has. */
export function drawEgg(r: Renderer, sim: Sim, i: number, x: number, y: number): void {
  const A = r.atlas, rise = sim.zrise[i]!, up = rise > 0 ? Math.max(0.2, 1 - rise / 0.6) : 1, k = rise > 0 ? 0 : ripeness(sim, i), color = eggColor(sim, i), id = sim.zid[i]!;
  const shake = k > 0.55 ? Math.sin(r.time * (18 + 26 * k)) * (k - 0.45) * 0.3 : 0, beat = 0.5 + 0.5 * Math.sin(r.time * (3 + 9 * k) + id), hit = sim.zflash[i]! > 0;
  r.shadows.put(A.shadow, x + 4, y + 9, 0, 0.8 * up);
  const wide = up * (1 + 0.05 * beat + (hit ? 0.07 : 0)), high = up * (1 + 0.05 * (1 - beat) + (hit ? 0.07 : 0)), left = wholeness(sim, i), broken = cracks(left);
  r.things.put(A.extra.broodEgg!, x, y, shake, wide, high, hit ? 0xff9a90 : mixed(0xffffff, 0xff9a80, k));
  if (broken) r.things.put(A.extra[`eggCracks${broken}`]!, x, y, shake, wide, high);
  r.glow.put(A.glow, x, y, 0, 0.9, 0.9, color, (0.22 + 0.25 * beat * (0.5 + k)) * up);
  // Seen from afar like a crate, but lower
  r.glow.put(A.glow, x, y - 34, 0, 0.22, 1.7, color, 0.26 + 0.12 * beat);
  r.lights.put(A.glow, x, y, 0, 4.6, 4.6, color, 0.8);
  if (rise > 0) return;
  const top = -Math.PI / 2;
  r.hud.circle(x, y, 27).stroke({ width: 4, color: 0x000000, alpha: 0.4 }).moveTo(x, y - 27).arc(x, y, 27, top, top + Math.PI * 2 * Math.min(0.9999, k)).stroke({ width: 4, color, alpha: 0.95 });
  if (left < 1) r.hud.rect(x - 21, y + 34, 42, 7).fill({ color: 0x000000, alpha: 0.7 }).rect(x - 19.5, y + 35.5, 39 * left, 4).fill(broken > 2 ? RIPE : TEAL);
}

/** How high she is above the ground while she jumps */
export const hop = (sim: Sim, i: number): number => (sim.ztype[i] === Z_BROOD && sim.zstate[i] === MOODS.leap ? Math.sin(Math.PI * Math.min(1, sim.zt[i]! / BROOD.pounce.seconds)) * 60 : 0);

/** The circle that her scream will reach, for as long as she takes a breath, and the one where she comes down. Furious she glows red instead of teal, and steams. */
export function drawMother(r: Renderer, sim: Sim, i: number, x: number, y: number): void {
  const mad = furious(sim, i), beat = 0.5 + 0.5 * Math.sin(r.time * 26), state = sim.zstate[i]!, at = landing(sim, i);
  r.lights.put(r.atlas.glow, x, y, 0, 6.5, 6.5, mad ? RIPE : TEAL, mad ? 0.8 : 0.5);
  if (mad) {
    r.glow.put(r.atlas.glow, x, y, 0, 2.6 + 0.3 * beat, 2.6 + 0.3 * beat, RIPE, 0.3 + 0.2 * beat);
    if (Math.random() < 0.3) r.emit({ tex: r.atlas.glow, x: x + rand(-26, 26), y: y + rand(-30, 10), vy: rand(-90, -40), life: rand(0.4, 0.8), size: rand(0.25, 0.5), grow: 0.6, tint: 0xff8a70, glow: true, alpha: 0.35 });
  }
  if (at) {
    const { radius, windup } = BROOD.pounce, k = state === MOODS.leap ? 1 : Math.min(1, Math.max(0, 1 - sim.zt[i]! / windup));
    r.hud.circle(at.x, at.y, radius).fill({ color: RIPE, alpha: 0.09 + 0.06 * beat }).stroke({ width: 4, color: RIPE, alpha: 0.6 + 0.4 * beat }).circle(at.x, at.y, radius * k).stroke({ width: 3, color: RIPE, alpha: 0.75 });
  }
  if (state !== MOODS.breath) return;
  const { radius } = BROOD.scream;
  r.hud.circle(x, y, radius).fill({ color: RIPE, alpha: 0.08 + 0.06 * beat }).stroke({ width: 3.5, color: RIPE, alpha: 0.55 + 0.4 * beat });
}

/** Where the shovel was the last time it hit, so that it swings through and comes back */
const struck = memory<{ x: number; y: number; at: number }>();
/** Below the ground there is only earth to be seen. True if that is all. */
export function drawDigger(r: Renderer, sim: Sim, i: number, x: number, y: number): boolean {
  const A = r.atlas, state = sim.zstate[i]!, k = progress(sim, i), beat = 0.5 + 0.5 * Math.sin(r.time * 22), rot = sim.zrot[i]!, g = r.hud;
  if (buried(sim, i)) {
    const wobble = Math.sin(r.time * 17), open = state === DIGS.crack;
    if (open) {
      const { radius } = GRAVE.up, size = 0.35 + 0.65 * Math.min(1, k * 1.6);
      r.things.put(A.extra.graveCracks!, x, y, 0, (radius / 118) * size, (radius / 118) * size);
      r.glow.put(A.glow, x, y, 0, 3 * size, 3 * size, 0xff7a2a, 0.25 + 0.3 * k);
      g.circle(x, y, radius).fill({ color: RIPE, alpha: 0.09 + 0.06 * beat }).stroke({ width: 4, color: RIPE, alpha: 0.6 + 0.4 * beat });
      // It fills up until it breaks
      g.circle(x, y, radius * k).stroke({ width: 3, color: RIPE, alpha: 0.75 });
    }
    r.shadows.put(A.shadow, x + 4, y + 8, 0, 2.4);
    r.things.put(A.extra.graveMound!, x + (open ? wobble * 2.5 : 0), y, rot, 1 + 0.05 * wobble, 1 - 0.05 * wobble);
    r.lights.put(A.glow, x, y, 0, 5, 5, BONE, 0.7);
    return true;
  }
  if (sim.zrise[i]! > 0) return false;
  const last = struck(r).get(0) ?? { x: 0, y: 0, at: -9 }, since = r.time - last.at, fresh = since < 0.4 && Math.hypot(last.x - x, last.y - y) < 60, half = GRAVE.blow.arc / 2;
  if (state === DIGS.stuck || state === DIGS.burst) r.things.put(A.extra.graveHole!, x, y, 0, 1, 1);
  if (state === DIGS.stuck) {
    const top = -Math.PI / 2;
    g.circle(x, y, 62).stroke({ width: 6, color: 0x000000, alpha: 0.4 }).moveTo(x, y - 62).arc(x, y, 62, top, top + Math.PI * 2 * Math.max(0.0001, 1 - k)).stroke({ width: 5, color: WEAK, alpha: 0.75 + 0.25 * beat });
    r.lights.put(A.glow, x, y, 0, 7, 7, WEAK, 0.8);
    for (let n = 0; n < 4; n++) { const a = r.time * 4 + (n / 4) * Math.PI * 2; r.glow.put(A.glow, x + Math.cos(a) * 36, y - 30 + Math.sin(a) * 11, 0, 0.32, 0.32, WEAK, 0.95); }
  }
  if (state === DIGS.blow) {
    const { reach } = GRAVE.blow, from = rot - half, to = rot + half;
    g.moveTo(x, y).arc(x, y, reach, from, to).lineTo(x, y).fill({ color: RIPE, alpha: 0.1 + 0.08 * beat }).stroke({ width: 3.5, color: RIPE, alpha: 0.55 + 0.4 * beat });
    g.moveTo(x, y).arc(x, y, reach * k, from, to).lineTo(x, y).fill({ color: RIPE, alpha: 0.14 });
  }
  const swung = half * (1 - (since / 0.4) ** 2), lifted = state === DIGS.blow ? -half * Math.min(1, k * 1.4) : fresh ? swung : 0;
  const carried = state === DIGS.stuck || state === DIGS.burst ? 2.2 : state === DIGS.toss ? 1.1 - 2.4 * k : state === DIGS.dig ? 0.5 + 0.5 * Math.sin(r.time * 18) : lifted - (state === DIGS.blow || fresh ? 0 : 0.55), a = rot + carried;
  r.things.put(A.extra.graveShovel!, x + Math.cos(a) * 66, y + Math.sin(a) * 66, a, 1, 1);
  return false;
}
/** What it has thrown: the circle fills up until it lands, and the load is on its way */
export function drawClods(r: Renderer, sim: Sim): void {
  const { radius, seconds } = GRAVE.toss, beat = 0.5 + 0.5 * Math.sin(r.time * 22);
  for (const c of sim.clods) {
    const k = Math.min(1, Math.max(0, 1 - c.t / seconds)), way = Math.max(0, (k - 0.25) / 0.75), x = c.fx + (c.x - c.fx) * way, y = c.fy + (c.y - c.fy) * way, up = Math.sin(way * Math.PI) * 90;
    r.hud.circle(c.x, c.y, radius).fill({ color: RIPE, alpha: 0.09 + 0.06 * beat }).stroke({ width: 3.5, color: RIPE, alpha: 0.6 + 0.4 * beat }).circle(c.x, c.y, radius * k).stroke({ width: 3, color: RIPE, alpha: 0.75 });
    if (!way) continue;
    r.shadows.put(r.atlas.shadow, x, y + 6, 0, 0.9);
    r.fxBatch.put(r.atlas.extra.graveStone!, x, y - up, r.time * 7, 1.1, 1.1);
    for (let n = 0; n < 5; n++) { const a = n * 1.26 + r.time * 5; r.fxBatch.put(r.atlas.extra.graveClod!, x + Math.cos(a) * 21, y - up + Math.sin(a) * 17, a, 1.3, 1.3); }
  }
}
/** A sack of clods goes up from here. up: how fast. */
function clods(r: Renderer, x: number, y: number, n: number, speed: number, spread = 12): void {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), v = rand(0.3, 1) * speed;
    r.emit({ tex: r.atlas.extra.graveClod!, x: x + Math.cos(a) * rand(0, spread), y: y + Math.sin(a) * rand(0, spread), vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-9, 9), life: rand(0.35, 0.8), size: rand(0.5, 1.3), drag: 3.5, stain: i % 4 === 0 });
  }
}
/** A ragged round patch */
function patch(g: Ctx, rx: number, ry: number, n: number, fill: string | CanvasGradient, line = ''): void {
  g.beginPath();
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 0.86 + ((i * 37) % 11) / 70 + (i % 2) * 0.07; g.lineTo(Math.cos(a) * rx * k, Math.sin(a) * ry * k); }
  g.closePath(); g.fillStyle = fill; g.fill();
  if (line) { g.lineWidth = 2.2; g.lineJoin = 'round'; g.strokeStyle = line; g.stroke(); }
}

/** Name and health above every boss. name: writes a text there. */
export function drawBossBars(sim: Sim, g: Graphics, name: (n: number, text: string, x: number, y: number) => void): void {
  let n = 0;
  for (let i = 0; i < sim.zn; i++) {
    const type = sim.ztype[i]!;
    if (!isBoss(type) || sim.zrise[i]! > 0) continue;
    const x = sim.zx[i]!, y = sim.zy[i]! - ZOMBIES[type]!.radius - 20, f = Math.max(0, sim.zhp[i]! / sim.zmax[i]!);
    g.rect(x - 52, y, 104, 9).fill({ color: 0x000000, alpha: 0.7 }).rect(x - 50, y + 2, 100 * f, 5).fill(0xe03a2a);
    name(n++, t.enemies[type]!, x, y - 9);
  }
}

export interface BossMark { at: { x: number; y: number }; kind: 'boss' | 'brood' | 'digger' | 'egg' | 'brokenEgg'; color?: number }
const SIGNS: Partial<Record<number, BossMark['kind']>> = { [Z_BROOD]: 'brood', [Z_DIGGER]: 'digger' };
const isEgg = ({ kind }: BossMark): boolean => kind === 'egg' || kind === 'brokenEgg';
/** Bosses and eggs, wherever they are */
export function bossMarks(sim: Sim): BossMark[] {
  const all: BossMark[] = [];
  for (let i = 0; i < sim.zn; i++) {
    const type = sim.ztype[i]!, at = { x: sim.zx[i]!, y: sim.zy[i]! };
    if (type === Z_EGG && sim.zhp[i]! > 0) all.push({ at, kind: cracks(wholeness(sim, i)) > 1 ? 'brokenEgg' : 'egg', color: eggColor(sim, i) });
    // Also the mound: whoever is below has to be seen coming
    if (isBoss(type) && (sim.zrise[i]! <= 0 || buried(sim, i))) all.push({ at, kind: SIGNS[type] ?? 'boss' });
  }
  // Bosses on top of eggs
  return all.sort((a, b) => Number(isEgg(b)) - Number(isEgg(a)));
}
const EYES = 0x14151c;
export const BOSS_SIGNS: Record<BossMark['kind'], (g: Graphics, x: number, y: number, color: number) => void> = {
  // The head like a crate
  boss: (g, x, y, color) => { g.roundRect(x - 8, y - 8, 16, 16, 2.5).fill(color).rect(x - 5.5, y - 3.5, 4, 3.4).rect(x + 1.5, y - 3.5, 4, 3.4).rect(x - 5, y + 3, 10, 2).fill(EYES); },
  // The head in front of the bag
  brood: (g, x, y, color) => { g.circle(x, y + 2, 8).rect(x - 4, y - 9.5, 8, 7).fill(color).ellipse(x - 3, y + 1.5, 2, 2.6).ellipse(x + 3, y + 1.5, 2, 2.6).ellipse(x, y + 6, 2.4, 1.8).fill(EYES); },
  // The hat above the eyes
  digger: (g, x, y, color) => { g.roundRect(x - 6, y - 1, 12, 10, 2.5).fill(color).ellipse(x, y - 1.5, 11, 3).roundRect(x - 6, y - 9.5, 12, 8, 3).fill(color).rect(x - 6, y - 4.6, 12, 1.8).rect(x - 4, y + 3, 2.8, 2.8).rect(x + 1.2, y + 3, 2.8, 2.8).fill(EYES); },
  egg: (g, x, y, color) => { g.ellipse(x, y + 1, 6, 7.8).fill(color); },
  brokenEgg: (g, x, y, color) => { g.ellipse(x, y + 1, 6, 7.8).fill(color).moveTo(x - 6.4, y - 1).lineTo(x - 2.6, y + 2.6).lineTo(x + 0.4, y - 2).lineTo(x + 3, y + 2.4).lineTo(x + 6.4, y - 0.6).stroke({ width: 2.4, color: EYES }); },
};

type Line = readonly (readonly [number, number])[];
const FIRST: readonly Line[] = [[[2, -18], [-2, -12], [3, -7], [-1, -2]], [[3, -7], [8, -5]]];
const SECOND: readonly Line[] = [[[-14, 3], [-8, 1], [-5, 6], [0, 3], [4, 8], [14, 6]], [[-5, 6], [-7, 13]]];
const THIRD: readonly Line[] = [[[-1, -2], [0, 3]], [[4, 8], [2, 13], [5, 18]], [[8, -5], [13, -4]], [[-2, -12], [-9, -9]]];
/** Dark lines with a pale edge, as wide as they have to be to be seen on a small screen */
function cleft(g: Ctx, lines: readonly Line[]): void {
  g.lineJoin = g.lineCap = 'round';
  for (const [w, c, off] of [[3.4, 'rgba(230,255,248,.75)', 0.9], [2.6, '#0b2526', 0]] as const) for (const line of lines) {
    g.beginPath();
    for (const [x, y] of line) g.lineTo(x + off, y + off);
    g.lineWidth = w; g.strokeStyle = c; g.stroke();
  }
}

export const bosses: Look = {
  textures: {
    broodEgg: [40, 48, (g) => {
      g.beginPath(); g.moveTo(0, -19); g.bezierCurveTo(11, -19, 16, -2, 15, 5); g.bezierCurveTo(14, 15, 7, 19, 0, 19); g.bezierCurveTo(-7, 19, -14, 15, -15, 5); g.bezierCurveTo(-16, -2, -11, -19, 0, -19); g.closePath();
      g.fillStyle = shade(g, 24, '#d6fff4', '#2f9c8c'); g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(8,8,12,.88)'; g.stroke();
      // Somebody is in there
      g.save(); g.clip();
      rr(g, -6.5, -3, 13, 13, 3.5, 'rgba(20,70,72,.5)', '', 0);
      for (const s of [-1, 1]) circle(g, s * 3, 3, 1.7, 'rgba(230,255,248,.9)');
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(206,70,96,.75)';
      for (const [a, b, c, d] of [[-15, -4, -6, -8], [-14, 9, -7, 13], [14, -5, 7, -11], [15, 8, 8, 14]] as const) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a * 0.6, b + 3, c, d); g.stroke(); }
      g.restore();
      oval(g, -5.5, -11, 3, 4.6, 0.5, 'rgba(255,255,255,.85)');
    }],
    // On top of the egg, from the first crack to a shell that hardly holds together
    eggCracks1: [40, 48, (g) => cleft(g, FIRST)],
    eggCracks2: [40, 48, (g) => cleft(g, [...FIRST, ...SECOND])],
    eggCracks3: [40, 48, (g) => { cleft(g, [...FIRST, ...SECOND, ...THIRD]); for (const hole of [[[-8, -4], [-2, -8], [1, -2], [-4, 2]], [[4, 5], [10, 2], [11, 8], [6, 11]]] as const) { g.beginPath(); for (const [x, y] of hole) g.lineTo(x, y); g.closePath(); g.fillStyle = '#0b2526'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#e6fff8'; g.stroke(); } }],
    graveMound: [104, 96, (g) => {
      patch(g, 45, 40, 22, shade(g, 50, '#a87a4c', '#4e3420'), 'rgba(8,8,12,.85)');
      patch(g, 29, 25, 17, '#8a5f39');
      g.save(); g.translate(5, -4); patch(g, 16, 13, 13, '#b98a58'); g.restore();
      for (const [x, y, s] of [[-26, -13, 6], [-14, 24, 7], [22, 17, 6.5], [27, -13, 5], [-2, -28, 5.5], [-33, 9, 4.5]] as const) { g.save(); g.translate(x, y); patch(g, s, s * 0.85, 7, '#6e4a2c', 'rgba(8,8,12,.6)'); g.restore(); }
      // A cross that it takes along
      g.save(); g.translate(-7, 3); g.rotate(-0.35); rr(g, -4, -15, 8, 30, 2, '#d9ccb0', 'rgba(8,8,12,.9)', 2); rr(g, -12, -9, 24, 7, 2, '#d9ccb0', 'rgba(8,8,12,.9)', 2); rr(g, -3, -8, 6, 5, 0, '#d9ccb0', '', 0); g.restore();
    }],
    graveCracks: [244, 244, (g) => {
      for (const [w, c] of [[9, 'rgba(12,8,6,.92)'], [3, 'rgba(255,134,50,.95)']] as const) for (let n = 0; n < 11; n++) {
        const a = (n / 11) * Math.PI * 2, far = 88 + ((n * 47) % 30);
        g.beginPath(); g.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
        for (let s = 1; s <= 5; s++) { const b = a + (((n * 13 + s * 29) % 9) - 4) * 0.045, d = 20 + ((far - 20) * s) / 5; g.lineTo(Math.cos(b) * d, Math.sin(b) * d); }
        g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = c; g.stroke();
      }
    }],
    graveHole: [150, 144, (g) => {
      patch(g, 70, 66, 26, shade(g, 70, '#8f6740', '#4a3220'), 'rgba(8,8,12,.7)'); patch(g, 52, 48, 19, '#1b120c');
      for (const [x, y, s] of [[-58, -20, 9], [54, -28, 10], [40, 46, 9], [-42, 44, 11], [4, -61, 8]] as const) { g.save(); g.translate(x, y); patch(g, s, s * 0.85, 8, '#a87a4c', 'rgba(8,8,12,.7)'); g.restore(); }
    }],
    graveShovel: [136, 40, (g) => {
      rr(g, -62, -3.6, 92, 7.2, 3, '#8d5f36'); rr(g, -58, -2.4, 84, 2, 1, 'rgba(255,225,170,.4)', '', 0); rr(g, -65, -11, 8, 22, 3.5, '#6e4527');
      g.beginPath(); g.moveTo(24, -15); g.lineTo(44, -15); g.quadraticCurveTo(62, -9, 65, 0); g.quadraticCurveTo(62, 9, 44, 15); g.lineTo(24, 15); g.closePath();
      g.fillStyle = shade(g, 22, '#dbe4ec', '#6b7683'); g.fill(); g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,8,12,.9)'; g.stroke();
      rr(g, 18, -5, 24, 10, 4, '#8b96a3'); oval(g, 50, 5, 7, 4, 0.2, 'rgba(110,72,42,.85)');
    }],
    graveStone: [30, 34, (g) => { g.beginPath(); g.moveTo(-10, 14); g.lineTo(-10, -4); g.quadraticCurveTo(-10, -14, 0, -14); g.quadraticCurveTo(10, -14, 10, -4); g.lineTo(10, 14); g.closePath(); g.fillStyle = shade(g, 16, '#c9c3b6', '#6f6a62'); g.fill(); g.lineWidth = 2.2; g.strokeStyle = 'rgba(8,8,12,.9)'; g.stroke(); rr(g, -1.5, -9, 3, 12, 0, '#5b564f', '', 0); rr(g, -5, -6, 10, 3, 0, '#5b564f', '', 0); }],
    graveClod: [16, 14, (g) => { patch(g, 6.5, 5.5, 8, '#8a5f39', 'rgba(8,8,12,.7)'); }],
    eggShell: [14, 12, (g) => { g.beginPath(); g.moveTo(-6, 3); g.lineTo(-3, -4); g.lineTo(2, -4.5); g.lineTo(6, 2); g.lineTo(2, 1); g.lineTo(-1, 4.5); g.closePath(); g.fillStyle = '#a9f2e2'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = '#123c3a'; g.stroke(); }],
  },
  events(r, _sim, e) {
    if (e.t === 'kill' && (e.type === Z_EGG || e.type === Z_HATCHLING)) { if (e.type === Z_EGG) shells(r, e.x, e.y, 12); return; }
    if (e.t === 'grave') { GRAVE_FX[e.what](r, e); return; }
    if (e.t !== 'brood') return;
    const A = r.atlas;
    switch (e.what) {
      case 'lay':
        r.light(e.x, e.y, 520, TEAL, 0.6);
        r.puff(e.x, e.y);
        r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.6, size: 0.2, grow: 3.4, tint: TEAL, glow: true });
        break;
      case 'hatch':
        r.light(e.x, e.y, 460, RIPE, 0.35);
        r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.3, size: 0.2, grow: 4, tint: RIPE, glow: true });
        shells(r, e.x, e.y, 5);
        break;
      case 'crack':
        chips(r, e.x, e.y, 9);
        r.light(e.x, e.y, 320, TEAL, 0.25);
        break;
      // Air is drawn in from all around
      case 'breath':
        for (let i = 0; i < 22; i++) {
          const a = rand(0, 6.28), d = rand(130, BROOD.scream.radius), v = d / 0.55;
          r.emit({ tex: A.bullet, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: -Math.cos(a) * v, vy: -Math.sin(a) * v, rot: a, life: rand(0.35, 0.6), size: rand(0.8, 1.4), tint: SKIN, glow: true, alpha: 0.7, drag: 0.4 });
        }
        break;
      case 'scream':
        r.shake = Math.min(20, r.shake + 11);
        r.light(e.x, e.y, 900, 0xffc8c0, 0.35);
        for (const [size, grow] of [[0.4, 13], [0.3, 10], [0.2, 7]] as const) r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.32, size, grow, tint: 0xffd6cc, glow: true, alpha: 0.9 });
        break;
      // It goes all over the field, but it hurts nobody: red rings that are far bigger than those of a scream
      case 'rage':
        r.shake = Math.min(20, r.shake + 9);
        r.light(e.x, e.y, 1200, RIPE, 0.9);
        for (const [size, grow] of [[0.5, 16], [0.3, 11], [0.2, 7], [0.1, 4]] as const) r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.9, size, grow, tint: RIPE, glow: true, alpha: 0.7 });
        for (let n = 0; n < 9; n++) r.puff(e.x + Math.cos(n * 0.7) * 44, e.y + Math.sin(n * 0.7) * 44);
        break;
      case 'crouch': r.puff(e.x - 14, e.y + 20); r.puff(e.x + 14, e.y + 20); break;
      case 'land':
        r.shake = Math.min(22, r.shake + 12);
        r.light(e.x, e.y, 700, 0xffb0a0, 0.35);
        for (let n = 0; n < 10; n++) r.puff(e.x + Math.cos(n * 0.63) * 62, e.y + Math.sin(n * 0.63) * 62);
        r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.32, size: 0.4, grow: 7.5, tint: SKIN, glow: true });
        break;
    }
  },
};

type Dug = { x: number; y: number; a: number };
const GRAVE_FX: Record<DiggerDeed, (r: Renderer, e: Dug) => void> = {
  dig: (r, e) => { clods(r, e.x, e.y, 24, 330, 30); r.puff(e.x, e.y); r.puff(e.x - 24, e.y + 10); r.shake = Math.min(20, r.shake + 4); },
  rumble: (r, e) => { clods(r, e.x, e.y, 5, 170, 30); r.puff(e.x - Math.cos(e.a) * 26, e.y - Math.sin(e.a) * 26); },
  crack: (r, e) => { clods(r, e.x, e.y, 14, 240, 60); r.shake = Math.min(20, r.shake + 6); r.light(e.x, e.y, 520, 0xff8a3a, 0.5); },
  up: (r, e) => {
    r.shake = Math.min(24, r.shake + 15);
    r.light(e.x, e.y, 800, 0xffb070, 0.35);
    clods(r, e.x, e.y, 60, 640, 50);
    for (let n = 0; n < 8; n++) r.puff(e.x + Math.cos(n) * 60, e.y + Math.sin(n) * 60);
    r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.32, size: 0.4, grow: 8, tint: EARTH, glow: true });
  },
  swing: () => {},
  toss: (r, e) => { clods(r, e.x, e.y, 14, 260, 24); r.puff(e.x, e.y); },
  thud: (r, e) => { clods(r, e.x, e.y, 18, 330, 30); r.puff(e.x, e.y); r.shake = Math.min(20, r.shake + 4); r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.25, size: 0.3, grow: 5, tint: EARTH, glow: true }); },
  blow: (r, e) => {
    struck(r).set(0, { x: e.x, y: e.y, at: r.time });
    r.shake = Math.min(20, r.shake + 5);
    for (let n = 0; n < 16; n++) {
      const a = e.a + (n / 15 - 0.5) * GRAVE.blow.arc, d = GRAVE.blow.reach * rand(0.7, 0.98);
      r.emit({ tex: r.atlas.bullet, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: -Math.sin(a) * 180, vy: Math.cos(a) * 180, rot: a + Math.PI / 2, life: rand(0.14, 0.3), size: rand(1.2, 2.2), tint: 0xe6edf4, glow: true, drag: 3 });
    }
  },
  raise: (r, e) => { r.light(e.x, e.y, 900, BONE, 0.7); r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.7, size: 0.4, grow: 12, tint: BONE, glow: true, alpha: 0.8 }); },
};

/** Bits of shell that fly off with a hit */
export function chips(r: Renderer, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), v = rand(90, 240);
    r.emit({ tex: r.atlas.extra.eggShell!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-12, 12), life: rand(0.25, 0.5), size: rand(0.4, 0.8), drag: 4 });
  }
}
function shells(r: Renderer, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), v = rand(70, 260);
    r.emit({ tex: r.atlas.extra.eggShell!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-12, 12), life: rand(0.35, 0.7), size: rand(0.6, 1.1), drag: 4, stain: i % 3 === 0 });
  }
  r.blood(x, y, 0, 8, 160, TEAL);
}
