/** The present a boss leaves: seen from afar, and what was in it when somebody has picked it up. Rules in src/sim/spoils.ts */
import { t } from '../../i18n';
import type { Sim } from '../../sim/sim';
import { circle, rr, shade } from '../draw';
import { rand, type Renderer } from '../renderer';
import type { Look } from './types';

/** Neither the gold of the coins and weapon crates nor the red of the medical ones */
export const VIOLET = 0xc98bff;
const GOLD = 0xffd75a;

export function drawTrophies(r: Renderer, sim: Sim): void {
  const A = r.atlas, pulse = 0.5 + 0.5 * Math.sin(r.time * 3.2);
  for (const { x, y } of sim.trophies) {
    const up = Math.sin(r.time * 3 + x) * 2.5, ring = (r.time * 0.7) % 1;
    r.shadows.put(A.shadow, x + 5, y + 9, 0, 0.8);
    r.fxBatch.put(A.extra.trophy!, x, y + up, Math.sin(r.time * 2.2) * 0.07, 1.15, 1.15);
    r.glow.put(A.ring, x, y, 0, 0.4 + ring * 0.9, 0.4 + ring * 0.9, VIOLET, 0.7 * (1 - ring));
    // Light that stands above it, higher than that of a crate
    r.glow.put(A.glow, x, y - 64, 0, 0.26, 3, VIOLET, 0.42 + 0.16 * pulse);
    r.glow.put(A.glow, x, y, 0, 1.1, 1.1, VIOLET, 0.24 + 0.12 * pulse);
    r.lights.put(A.glow, x, y, 0, 6.5, 6.5, VIOLET, 0.85);
    if (Math.random() < r.passed * 9) r.emit({ x: x + rand(-20, 20), y: y + rand(-16, 14), vy: rand(-55, -20), life: rand(0.5, 0.9), size: rand(0.25, 0.45), tint: Math.random() < 0.5 ? GOLD : VIOLET, glow: true });
  }
}

export const spoils: Look = {
  textures: {
    trophy: [46, 48, (g) => {
      rr(g, -16, -8, 32, 25, 3, shade(g, 30, '#a765e8', '#54258c'), undefined, 2);
      rr(g, -18.5, -13, 37, 9.5, 2.5, shade(g, 30, '#c58bfa', '#7436b4'), undefined, 2);
      rr(g, -3.8, -12.5, 7.6, 29, 0.8, '#ffd34a', undefined, 1.2);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(0, -13); g.bezierCurveTo(s * 4, -25, s * 17, -23, s * 13, -15.5); g.quadraticCurveTo(s * 9, -11.5, 0, -13); g.closePath();
        g.fillStyle = '#ffd34a'; g.fill(); g.lineWidth = 1.8; g.lineJoin = 'round'; g.strokeStyle = '#2a1408'; g.stroke();
      }
      circle(g, 0, -13.5, 3.4, '#fff0a8', 1.5);
    }],
  },
  events(r, sim, e) {
    if (e.t !== 'trophy' && e.t !== 'award') return;
    r.light(e.x, e.y, 620, VIOLET, 0.5);
    for (const grow of [5, 3]) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.5, size: 0.2, grow, tint: VIOLET, glow: true });
    if (e.t === 'trophy') return;
    for (let i = 0; i < 26; i++) {
      const a = rand(0, 6.28), v = rand(80, 330);
      r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.35, 0.8), size: rand(0.3, 0.6), tint: i % 2 ? GOLD : VIOLET, glow: true, drag: 4 });
    }
    // Over whoever gets it, not over whoever has picked it up
    const p = sim.players[e.player];
    if (p) r.label(t.items[e.id], p.x, p.y - 34, VIOLET, 26, 0.5);
  },
};
