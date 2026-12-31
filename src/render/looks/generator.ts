/** The generator and its floodlight tower. Rules in src/sim/generator.ts. */
import { t } from '../../i18n';
import { GENERATOR } from '../../sim/content';
import { towerOf, type Generator } from '../../sim/generator';
import type { Sim } from '../../sim/sim';
import { circle, rr, shade, type Ctx } from '../draw';
import { rand, type Renderer } from '../renderer';
import { turnOn } from '../turns';
import type { Look } from './types';

export const POWER = 0x8fe04a;
const WARM = 0xfff0c0;
/** Dots of the ring that shows how far it is */
const DOTS = 44;
/** The light fails in the last seconds */
const FAILING = 2;

function machine(g: Ctx): void {
  rr(g, -26, -19, 52, 38, 5, shade(g, 34, '#f0c234', '#a86a10'), undefined, 2.2);
  // The motor behind a grille, and a box with a bolt
  rr(g, -21, -13, 22, 26, 3, '#2c323b', undefined, 1.4);
  for (const y of [-8, -3, 2, 7]) rr(g, -18, y, 16, 2.4, 1, '#77828f', '', 0);
  rr(g, 5, -13, 17, 26, 3, '#20242b', undefined, 1.4);
  g.beginPath(); for (const [n, [x, y]] of ([[15.5, -10], [8, 1.5], [13, 1.5], [11, 10], [19, -2.5], [14, -2.5]] as const).entries()) { if (n) g.lineTo(x, y); else g.moveTo(x, y); }
  g.closePath(); g.fillStyle = '#ffe45a'; g.fill();
  // The pipe
  circle(g, -22, -17, 5, '#596472', 1.4); circle(g, -22, -17, 2.2, '#101216');
}

export const generator: Look = {
  textures: {
    generator: [62, 50, machine],
    towerFoot: [54, 54, (g) => {
      for (const a of [0.785, 2.356, 3.927, 5.498]) { g.save(); g.rotate(a); rr(g, 4, -3.5, 20, 7, 2, '#77828f', undefined, 1.6); circle(g, 21, 0, 4, '#3a414c', 1.3); g.restore(); }
      circle(g, 0, 0, 12, '#454d59', 1.8);
    }],
    // Two lamps with two barrels between them, pointing right
    towerHead: [56, 52, (g) => {
      for (const y of [-4, 4]) rr(g, 2, y - 2.4, 24, 4.8, 1.2, '#9aa6b5', undefined, 1.3);
      rr(g, -11, -21, 16, 42, 4, shade(g, 24, '#5c6675', '#2b313a'), undefined, 2);
      for (const y of [-14, 14]) { rr(g, 0, y - 6.5, 10, 13, 3, '#3a414c', undefined, 1.5); rr(g, 7, y - 5.2, 4, 10.4, 1.8, '#fff3c4', '', 0); }
    }],
  },
  events(r, _sim, e) {
    if (e.t !== 'generator') return;
    const A = r.atlas, tower = towerOf(e);
    switch (e.how) {
      case 'near': r.label(t.hud.standHere, e.x, e.y - GENERATOR.reach - 6, 0xe6ffd0, 21, 0, 4); break;
      case 'stopped':
        for (let i = 0; i < 8; i++) r.emit({ x: e.x, y: e.y, vx: rand(-160, 160), vy: rand(-160, 160), life: 0.25, size: 0.4, tint: 0xffe45a, glow: true });
        break;
      case 'starts':
        r.light(tower.x, tower.y, 1100, WARM, 0.5);
        r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.5, size: 0.3, grow: 5, tint: POWER, glow: true });
        break;
      case 'out':
        for (let i = 0; i < 12; i++) r.emit({ tex: A.smoke, x: e.x + rand(-14, 14), y: e.y + rand(-10, 10), vx: rand(-20, 20), vy: rand(-70, -20), life: rand(0.9, 1.7), size: rand(0.4, 0.8), grow: 0.7, tint: 0x3a3a3e, alpha: 0.6 });
        break;
    }
  },
};

/** Where the head of the tower looks in the picture. It aims at its next prey at once, but a head needs a moment to get there. */
const heads = new WeakMap<Renderer, { x: number; y: number; face: number }>();
function headOf(r: Renderer, { x, y, face }: Generator): number {
  const was = heads.get(r), now = was && was.x === x && was.y === y ? turnOn(was.face, face, r.passed) : face;
  heads.set(r, { x, y, face: now });
  return now;
}

/** Every frame */
export function drawGenerator(r: Renderer, sim: Sim): void {
  const g = sim.generator, A = r.atlas;
  if (!g) return;
  const { x, y } = g, tower = towerOf(g), on = g.state === 'on', out = g.state === 'out', face = headOf(r, g), shiver = on ? rand(-0.9, 0.9) * Math.min(1, r.passed * 60) : 0, tint = out ? 0x77716c : 0xffffff;
  for (const o of [g, tower]) r.shadows.put(A.shadow, o.x + 6, o.y + 9, 0, 1.1);
  r.things.put(A.extra.generator!, x + shiver, y, 0, 1.05, 1.05, tint);
  r.things.put(A.extra.towerFoot!, tower.x, tower.y, 0, 1, 1, tint);
  r.things.put(A.extra.towerHead!, tower.x, tower.y, face, 1, 1, tint);
  if (out) {
    if (Math.random() < r.passed * 3) r.emit({ tex: A.smoke, x: x - 22, y: y - 17, vx: rand(4, 16), vy: rand(-40, -18), life: rand(0.9, 1.6), size: 0.25, grow: 0.5, tint: 0x4a4a50, alpha: 0.4 });
    return;
  }
  if (on) {
    const k = g.t < FAILING && Math.sin(r.time * 40) * Math.sin(r.time * 17) > 0.1 ? 0.35 : 1, ahead = (d: number) => [tower.x + Math.cos(face) * d, tower.y + Math.sin(face) * d] as const;
    r.lights.put(A.glow, tower.x, tower.y, 0, 15, 15, WARM, 0.85 * k);
    r.lights.put(A.glow, ...ahead(190), 0, 7, 7, WARM, 0.7 * k);
    r.glow.put(A.glow, ...ahead(16), 0, 1, 1, WARM, 0.75 * k);
    if (Math.random() < r.passed * 12) r.emit({ tex: A.smoke, x: x - 22, y: y - 17, vx: rand(-8, 12), vy: rand(-70, -35), life: rand(0.5, 0.9), size: 0.25, grow: 0.7, tint: 0x8a8a90, alpha: 0.45 });
  } else {
    const pulse = 0.5 + 0.5 * Math.sin(r.time * 3.2);
    r.glow.put(A.glow, x, y, 0, 0.9, 0.9, POWER, 0.16 + 0.12 * pulse);
    r.lights.put(A.glow, x, y, 0, 4.5, 4.5, POWER, 0.6);
  }
  // Where to stand, and how far it is. Running: how long it still will.
  const full = on ? g.t / GENERATOR.seconds : g.t / GENERATOR.start;
  for (let i = 0; i < DOTS; i++) {
    const a = (i / DOTS) * Math.PI * 2 - Math.PI / 2, lit = i / DOTS < full;
    r.glow.put(A.dot, x + Math.cos(a) * GENERATOR.reach, y + Math.sin(a) * GENERATOR.reach, 0, lit ? 0.95 : 0.45, lit ? 0.95 : 0.45, on ? WARM : POWER, lit ? 1 : 0.4);
  }
}
