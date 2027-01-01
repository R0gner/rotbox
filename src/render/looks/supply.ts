/** The supply drop until it has landed: smoke, the shadow of the plane, and the crate that comes down. Rules in src/sim/supply.ts, the crate on the ground is in crates.ts. */
import { SUPPLY } from '../../sim/content';
import { TICK, type Sim } from '../../sim/sim';
import { circle, rr, shade, type Ctx } from '../draw';
import { rand, type Renderer } from '../renderer';
import type { Look } from './types';

export const FLARE = 0xff7a2a;
const SMOKE = 0xe0372a;
/** Seconds before it lands: the plane is right above, and the crate can be seen falling */
const ABOVE = 1.4, FALLING = 0.75;
const PLANE_SPEED = 900;

function plane(g: Ctx): void {
  g.fillStyle = '#000';
  g.beginPath(); g.ellipse(0, 0, 92, 11, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(26, 0); g.lineTo(2, -88); g.lineTo(-20, -88); g.lineTo(-14, 0); g.lineTo(-20, 88); g.lineTo(2, 88); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-70, 0); g.lineTo(-82, -32); g.lineTo(-94, -32); g.lineTo(-88, 0); g.lineTo(-94, 32); g.lineTo(-82, 32); g.closePath(); g.fill();
  for (const y of [-56, -30, 30, 56]) g.fillRect(-2, y - 5, 30, 10);
}

export const supply: Look = {
  textures: {
    crateSupply: [58, 52, (g) => {
      rr(g, -25, -21, 50, 42, 4, shade(g, 36, '#f08a3a', '#a8421a'), undefined, 2.2);
      for (const x of [-13, 13]) rr(g, x - 3, -21, 6, 42, 1, '#3a414c', undefined, 1.2);
      for (const x of [-1, 1]) for (const y of [-1, 1]) circle(g, x * 21, y * 17, 1.8, '#2a1408');
      // A star, white on dark, as on everything that comes by plane
      circle(g, 0, 0, 11.5, '#23281f', 1.4);
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? 3.8 : 9; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
      g.closePath(); g.fillStyle = '#fff4dc'; g.fill();
    }],
    planeShadow: [196, 184, plane],
  },
  events(r, _sim, e) {
    if (e.t === 'supply') { r.puff(e.x, e.y); r.light(e.x, e.y, 420, FLARE, 0.4); return; }
    if (e.t !== 'crate' || e.kind !== 'supply' || e.open) return;
    const A = r.atlas;
    r.shake = Math.min(14, r.shake + 7);
    r.stamp(A.crater, e.x, e.y, rand(0, 6), 1.1, 0x1a120c, 0.6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rand(-0.15, 0.15), v = rand(140, 330);
      r.emit({ tex: A.smoke, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.45, 0.9), size: rand(0.6, 1.1), grow: 0.9, drag: 4, alpha: 0.45, tint: 0xb9a88e });
    }
  },
};

/** Seconds until all of it is out of the plane */
const OPENS = 0.15;

/** Every frame while it is on its way */
export function drawSupply(r: Renderer, sim: Sim): void {
  const { drop } = sim, A = r.atlas;
  if (!drop) return;
  // Between two steps as well. Online it is the time of this very picture already.
  const { x, y } = drop, t = drop.t + (sim.replica ? 0 : (1 - r.part) * TICK), near = 1 - Math.min(1, t / SUPPLY.fall), beat = 0.7 + 0.3 * Math.sin(r.time * 11);
  // The burning end of the flare, bright in the darkest wave, and smoke that the wind carries off
  r.glow.put(A.glow, x, y, 0, 0.9, 0.9, SMOKE, 0.8 * beat);
  r.lights.put(A.glow, x, y, 0, 7, 7, 0xff5a3a, 0.85 * beat);
  if (Math.random() < r.passed * 22) r.emit({ tex: A.smoke, x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(20, 110), vy: rand(-190, -80), vr: rand(-1, 1), life: rand(1.6, 2.8), size: rand(0.35, 0.7), grow: 0.8, drag: 0.5, tint: Math.random() < 0.3 ? 0x9c2a24 : SMOKE, alpha: 0.42 });
  // Whoever stands in there will be pushed, whoever is dead already will be flat
  r.shadows.put(A.shadow, x, y, 0, 0.6 + 2.6 * near, 0.6 + 2.6 * near, 0xffffff, 0.3 + 0.7 * near);
  r.glow.put(A.ring, x, y, 0, SUPPLY.radius / 57, SUPPLY.radius / 57, FLARE, 0.35 + 0.35 * near * beat);
  const past = (ABOVE - t) * PLANE_SPEED;
  if (Math.abs(past) < 1900) r.fxBatch.put(A.extra.planeShadow!, x + past, y + 30, 0, 1.7, 1.7, 0xffffff, 0.42);
  if (t > FALLING) return;
  const high = t / FALLING;
  r.fxBatch.put(A.extra.crateSupply!, x, y - 420 * high * high, high * 0.7, 1.2 + 1.3 * high, undefined, 0xffffff, Math.min(1, (FALLING - t) / OPENS));
}
