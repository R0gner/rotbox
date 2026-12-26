/**
 * What bosses have around them: a bar with their name and health, a mark at the edge of the picture, and how the Brood Mother, her eggs
 * and her young look. Rules in src/sim/bosses/. The Box itself is drawn in atlas.ts.
 */
import type { Graphics } from 'pixi.js';
import { t } from '../../i18n';
import { ripeness } from '../../sim/bosses/brood';
import { BROOD, Z_BROOD, Z_EGG, Z_HATCHLING, ZOMBIES, isBoss } from '../../sim/content';
import type { Sim } from '../../sim/sim';
import { oval } from '../creatures';
import { circle, rr, shade } from '../draw';
import { rand, type Renderer } from '../renderer';
import type { Look } from './types';

/** Eggs and everything that glows in the Brood Mother. No other mark has this colour. */
export const TEAL = 0x45e6cf;
const RIPE = 0xff5a3a, SKIN = 0xe0a3a8;

/** Between two colours, k: 0..1 */
function mixed(a: number, b: number, k: number): number {
  const part = (shift: number) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return part(16) | part(8) | part(0);
}
/** An egg turns from teal to red as it ripens */
export const eggColor = (sim: Sim, i: number): number => mixed(TEAL, RIPE, ripeness(sim, i) ** 1.5);

/** What an egg looks like while it ripens: it glows, turns red and shakes, and the ring around it closes */
export function drawEgg(r: Renderer, sim: Sim, i: number, x: number, y: number): void {
  const A = r.atlas, rise = sim.zrise[i]!, up = rise > 0 ? Math.max(0.2, 1 - rise / 0.6) : 1, k = rise > 0 ? 0 : ripeness(sim, i), color = eggColor(sim, i), id = sim.zid[i]!;
  const shake = k > 0.55 ? Math.sin(r.time * (18 + 26 * k)) * (k - 0.45) * 0.3 : 0, beat = 0.5 + 0.5 * Math.sin(r.time * (3 + 9 * k) + id), hit = sim.zflash[i]! > 0;
  r.shadows.put(A.shadow, x + 4, y + 9, 0, 0.8 * up);
  r.things.put(A.extra.broodEgg!, x, y, shake, up * (1 + 0.05 * beat + (hit ? 0.12 : 0)), up * (1 + 0.05 * (1 - beat) + (hit ? 0.12 : 0)), hit ? 0xff9a90 : mixed(0xffffff, 0xff9a80, k));
  r.glow.put(A.glow, x, y, 0, 0.9, 0.9, color, (0.22 + 0.25 * beat * (0.5 + k)) * up);
  // Seen from afar like a crate, but lower
  r.glow.put(A.glow, x, y - 34, 0, 0.22, 1.7, color, 0.26 + 0.12 * beat);
  r.lights.put(A.glow, x, y, 0, 4.6, 4.6, color, 0.8);
  if (rise > 0) return;
  const top = -Math.PI / 2;
  r.hud.circle(x, y, 27).stroke({ width: 4, color: 0x000000, alpha: 0.4 }).moveTo(x, y - 27).arc(x, y, 27, top, top + Math.PI * 2 * Math.min(0.9999, k)).stroke({ width: 4, color, alpha: 0.95 });
}

/** The circle that her scream will reach, for as long as she takes a breath */
export function drawMother(r: Renderer, sim: Sim, i: number, x: number, y: number): void {
  r.lights.put(r.atlas.glow, x, y, 0, 6.5, 6.5, TEAL, 0.5);
  if (sim.zstate[i] !== 1) return;
  const { radius } = BROOD.scream, beat = 0.5 + 0.5 * Math.sin(r.time * 26);
  r.hud.circle(x, y, radius).fill({ color: RIPE, alpha: 0.08 + 0.06 * beat }).stroke({ width: 3.5, color: RIPE, alpha: 0.55 + 0.4 * beat });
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

export interface BossMark { at: { x: number; y: number }; kind: 'boss' | 'brood' | 'egg'; color?: number }
/** Bosses and eggs, wherever they are */
export function bossMarks(sim: Sim): BossMark[] {
  const all: BossMark[] = [];
  for (let i = 0; i < sim.zn; i++) {
    const type = sim.ztype[i]!, at = { x: sim.zx[i]!, y: sim.zy[i]! };
    if (type === Z_EGG && sim.zhp[i]! > 0) all.push({ at, kind: 'egg', color: eggColor(sim, i) });
    if (isBoss(type) && sim.zrise[i]! <= 0) all.push({ at, kind: type === Z_BROOD ? 'brood' : 'boss' });
  }
  // Bosses on top of eggs
  return all.sort((a, b) => Number(b.kind === 'egg') - Number(a.kind === 'egg'));
}
const EYES = 0x14151c;
export const BOSS_SIGNS: Record<BossMark['kind'], (g: Graphics, x: number, y: number, color: number) => void> = {
  // The head like a crate
  boss: (g, x, y, color) => { g.roundRect(x - 8, y - 8, 16, 16, 2.5).fill(color).rect(x - 5.5, y - 3.5, 4, 3.4).rect(x + 1.5, y - 3.5, 4, 3.4).rect(x - 5, y + 3, 10, 2).fill(EYES); },
  // The head in front of the bag
  brood: (g, x, y, color) => { g.circle(x, y + 2, 8).rect(x - 4, y - 9.5, 8, 7).fill(color).ellipse(x - 3, y + 1.5, 2, 2.6).ellipse(x + 3, y + 1.5, 2, 2.6).ellipse(x, y + 6, 2.4, 1.8).fill(EYES); },
  egg: (g, x, y, color) => { g.ellipse(x, y + 1, 6, 7.8).fill(color); },
};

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
    eggShell: [14, 12, (g) => { g.beginPath(); g.moveTo(-6, 3); g.lineTo(-3, -4); g.lineTo(2, -4.5); g.lineTo(6, 2); g.lineTo(2, 1); g.lineTo(-1, 4.5); g.closePath(); g.fillStyle = '#a9f2e2'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = '#123c3a'; g.stroke(); }],
  },
  events(r, _sim, e) {
    if (e.t === 'kill' && (e.type === Z_EGG || e.type === Z_HATCHLING)) { if (e.type === Z_EGG) shells(r, e.x, e.y, 12); return; }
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
        shells(r, e.x, e.y, 9);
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
    }
  },
};

function shells(r: Renderer, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), v = rand(70, 260);
    r.emit({ tex: r.atlas.extra.eggShell!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-12, 12), life: rand(0.35, 0.7), size: rand(0.6, 1.1), drag: 4, stain: i % 3 === 0 });
  }
  r.blood(x, y, 0, 8, 160, TEAL);
}
