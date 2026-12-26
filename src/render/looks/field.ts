/**
 * Barrels and the loot runner. Rules in src/sim/barrels.ts and src/sim/looter.ts. What a barrel does can be told by its outline and
 * its sign alone, without the colour: round with a flame, six corners with a snowflake, square with a bolt.
 */
import { t } from '../../i18n';
import { ICE } from '../../sim/content';
import type { BarrelKind } from '../../sim/barrels';
import { isLooter } from '../../sim/looter';
import type { GameEvent, Sim } from '../../sim/sim';
import { circle, rr, shade, type Ctx } from '../draw';
import { rand, type Renderer } from '../renderer';
import type { Look } from './types';

const COLD = 0x9fe6ff, SPARK = 0xffe45a, COIN = 0xffd75a;

function shape(g: Ctx, points: readonly (readonly [number, number])[], fill: string | CanvasGradient, line = 'rgba(8,8,12,.85)', width = 2): void {
  g.beginPath();
  points.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath(); g.fillStyle = fill; g.fill();
  if (width) { g.lineWidth = width; g.lineJoin = 'round'; g.strokeStyle = line; g.stroke(); }
}
const corners = (r: number, n = 6): [number, number][] => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * Math.PI * 2) * r, Math.sin((k / n) * Math.PI * 2) * r]);
const BOLT = [[2.5, -9.5], [-6.5, 1.5], [-1, 1.5], [-2.5, 9.5], [6.5, -2], [1, -2]] as const;

function snowflake(g: Ctx, r: number, color: string, width: number): void {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6, x = Math.cos(a), y = Math.sin(a);
    g.moveTo(0, 0); g.lineTo(x * r, y * r);
    for (const s of [-1, 1]) { g.moveTo(x * r * 0.58, y * r * 0.58); g.lineTo(x * r * 0.58 + Math.cos(a + s * 0.95) * r * 0.36, y * r * 0.58 + Math.sin(a + s * 0.95) * r * 0.36); }
  }
  g.lineWidth = width; g.lineCap = 'round'; g.strokeStyle = color; g.stroke();
}

const TEXTURE: Record<BarrelKind, string> = { fire: '', ice: 'barrelIce', volt: 'barrelVolt' };

export function drawBarrels(r: Renderer, sim: Sim): void {
  const A = r.atlas;
  for (const { x, y, kind = 'fire' } of sim.barrels) {
    r.shadows.put(A.shadow, x + 6, y + 8, 0, 0.75);
    r.things.put(kind === 'fire' ? A.barrel : A.extra[TEXTURE[kind]]!, x, y);
    if (kind === 'ice') {
      r.glow.put(A.glow, x, y, 0, 0.7, 0.7, COLD, 0.2);
      if (Math.random() < r.passed * 2.5) r.emit({ tex: A.smoke, x: x + rand(-12, 12), y: y + rand(-12, 12), vx: rand(-9, 9), vy: rand(-14, 2), life: rand(0.9, 1.6), size: rand(0.25, 0.45), grow: 0.4, tint: 0xd8f4ff, alpha: 0.3 });
    }
    if (kind === 'volt') {
      const on = Math.sin(r.time * 31 + x) * Math.sin(r.time * 13 + y) > 0.55;
      r.glow.put(A.glow, x, y, 0, 0.7, 0.7, SPARK, on ? 0.5 : 0.14);
      if (on && Math.random() < r.passed * 14) r.emit({ x: x + rand(-13, 13), y: y + rand(-13, 13), vx: rand(-110, 110), vy: rand(-110, 110), life: 0.16, size: 0.35, tint: SPARK, glow: true });
    }
  }
}

/** Everything around the loot runner: a light to be found by, and coins that fall out of the sack as it runs */
export function drawLooter(r: Renderer, x: number, y: number, rot: number): void {
  const A = r.atlas, bx = x - Math.cos(rot) * 14, by = y - Math.sin(rot) * 14;
  r.lights.put(A.glow, x, y, 0, 4, 4, COIN, 0.7);
  r.glow.put(A.glow, bx, by, 0, 0.8, 0.8, COIN, 0.3 + 0.12 * Math.sin(r.time * 9));
  if (Math.random() < r.passed * 7) r.emit({ x: bx + rand(-8, 8), y: by + rand(-8, 8), vx: rand(-20, 20), vy: rand(-40, 5), life: rand(0.3, 0.6), size: rand(0.25, 0.45), tint: COIN, glow: true });
}
/** Where they are, for the marks at the edge of the picture */
export const runners = (sim: Sim): { x: number; y: number }[] => Array.from({ length: sim.zn }, (_, i) => i).filter((i) => isLooter(sim, i) && sim.zrise[i]! <= 0).map((i) => ({ x: sim.zx[i]!, y: sim.zy[i]! }));

function frost(r: Renderer, sim: Sim, e: Extract<GameEvent, { t: 'barrel' }>): void {
  const A = r.atlas, k = e.r / 100;
  r.light(e.x, e.y, e.r * 6, COLD, 0.5);
  r.shake = Math.min(18, r.shake + 5);
  r.stamp(A.crater, e.x, e.y, rand(0, 6), k * 1.5, 0xd4f3ff, 0.45);
  for (const grow of [6.5, 5.2]) r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.3, size: 0.3 * k, grow: grow * k, tint: COLD, glow: true, alpha: 0.9 });
  r.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.35, size: 3 * k, tint: 0xd8f6ff, glow: true, alpha: 0.7 });
  for (let i = 0; i < 22; i++) {
    const a = rand(0, 6.28), v = rand(120, 420) * k;
    r.emit({ tex: A.extra.iceShard!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-6, 6), life: rand(0.35, 0.75), size: rand(0.6, 1.3), drag: 4 });
  }
  for (let i = 0; i < 12; i++) {
    const a = rand(0, 6.28), d = rand(10, e.r * 0.8);
    r.emit({ tex: A.smoke, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: Math.cos(a) * 22, vy: Math.sin(a) * 22, vr: rand(-1, 1), life: rand(1, 1.8), size: rand(0.8, 1.4), grow: 0.5, tint: 0xd8f4ff, alpha: 0.32 });
  }
  for (const p of sim.players) if (p.alive && Math.hypot(p.x - e.x, p.y - e.y) < ICE.radius + 4) r.label(t.hud.frozen, p.x, p.y - 26, COLD, 22, 0.5);
}
function discharge(r: Renderer, e: Extract<GameEvent, { t: 'barrel' }>): void {
  const A = r.atlas;
  r.light(e.x, e.y, 900, 0xbfe4ff, 0.32);
  r.shake = Math.min(18, r.shake + 6);
  r.stamp(A.crater, e.x, e.y, rand(0, 6), 0.9, 0x101420, 0.7);
  r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.2, size: 0.3, grow: 6, tint: SPARK, glow: true });
  r.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.16, size: 2.4, tint: 0xe4f4ff, glow: true });
  for (let i = 0; i < 26; i++) {
    const a = rand(0, 6.28), v = rand(120, 480);
    r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.15, 0.4), size: rand(0.3, 0.6), tint: i % 2 ? SPARK : 0x9fe0ff, glow: true, drag: 4 });
  }
}

export const field: Look = {
  textures: {
    barrelIce: [40, 40, (g) => {
      shape(g, corners(15.5), shade(g, 17, '#f2fdff', '#6bb4dc'));
      shape(g, corners(11), '#2f78ac', undefined, 1.3);
      snowflake(g, 9.4, '#ffffff', 2.1);
    }],
    barrelVolt: [40, 40, (g) => {
      rr(g, -13.5, -13.5, 27, 27, 3, shade(g, 20, '#ffe05a', '#c88a12'), undefined, 2);
      rr(g, -9.5, -9.5, 19, 19, 2, '#23262e', undefined, 1.3);
      for (const x of [-1, 1]) for (const y of [-1, 1]) circle(g, x * 11.2, y * 11.2, 1.5, '#4a3508');
      shape(g, BOLT, '#ffe95e', '#1a1204', 1);
    }],
    iceShard: [16, 10, (g) => shape(g, [[-7, 0], [-1, -3.4], [7, 0], [-2, 3]], '#d9f6ff', '#4f9cc4', 1)],
    /** Ice around somebody who is frozen */
    iceBlock: [60, 60, (g) => {
      g.globalAlpha = 0.5;
      shape(g, [[-24, -8], [-13, -23], [8, -25], [24, -9], [21, 14], [5, 25], [-18, 20]], '#a9e6ff', '#f2fdff', 2);
      g.globalAlpha = 0.85;
      g.beginPath(); g.moveTo(-14, -14); g.lineTo(-4, -19); g.moveTo(-17, -5); g.lineTo(1, -17); g.moveTo(8, 17); g.lineTo(16, 8);
      g.lineWidth = 2; g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.stroke();
    }],
  },
  events(r, sim, e) {
    switch (e.t) {
      case 'barrel': if (e.kind === 'ice') frost(r, sim, e); else discharge(r, e); break;
      case 'looter': {
        const A = r.atlas;
        r.puff(e.x, e.y);
        r.light(e.x, e.y, 420, COIN, 0.4);
        r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.45, size: e.gone ? 0.9 : 0.2, grow: e.gone ? -1.8 : 4, tint: COIN, glow: true });
        if (e.gone) r.label(t.hud.escaped, e.x, e.y - 20, 0xd9cfa8, 20, 0.5);
        break;
      }
    }
  },
  every(r, sim, p, _v, x, y) {
    if (p.stun > 0 && !sim.arena && !sim.lab) r.fxBatch.put(r.atlas.extra.iceBlock!, x, y, 0, 1);
  },
};
