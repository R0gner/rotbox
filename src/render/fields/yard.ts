/** The yard: concrete and grass with a road across it, wooden crates, wrecks, containers and bunkers. Its rules are in src/sim/fields/yard.ts. */
import { TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';
import { box, fence, lit, shadows, type Ctx, type Paints } from './tools';

function* ground(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  // Concrete slabs
  const slab = TILE * 4;
  for (let y = 0; y < WORLD_H; y += slab)
    for (let x = 0; x < WORLD_W; x += slab) {
      const v = 84 + rng.range(-7, 7);
      g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      g.fillRect(x, y, slab, slab);
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.fillRect(x, y, slab, 2); g.fillRect(x, y, 2, slab);
      g.fillStyle = 'rgba(255,255,255,.05)';
      g.fillRect(x + 2, y + 2, slab, 1.5); g.fillRect(x + 2, y + 2, 1.5, slab);
    }
  yield;
  // Road across the middle
  const ry = WORLD_H / 2 - 130;
  g.fillStyle = '#3f4349'; g.fillRect(0, ry, WORLD_W, 260);
  g.fillStyle = 'rgba(220,220,215,.35)';
  g.fillRect(0, ry + 8, WORLD_W, 4); g.fillRect(0, ry + 248, WORLD_W, 4);
  g.fillStyle = 'rgba(226,190,88,.5)';
  for (let x = 20; x < WORLD_W; x += 110) if (rng.next() > 0.12) g.fillRect(x, ry + 127, 58, 6);
  // Crosswalks
  for (const zx of [WORLD_W * 0.25, WORLD_W * 0.75]) {
    g.fillStyle = 'rgba(220,220,215,.28)';
    for (let i = 0; i < 9; i++) g.fillRect(zx - 45, ry + 18 + i * 25.5, 90, 13);
  }
  // Patches of grass
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0, WORLD_W), y = rng.next() < 0.5 ? rng.range(0, ry - 90) : rng.range(ry + 350, WORLD_H), r = rng.range(40, 120);
    for (let n = 0; n < 260; n++) {
      const a = rng.range(0, 6.28), d = Math.sqrt(rng.next()) * r;
      g.fillStyle = `rgba(${rng.int(48, 78)},${rng.int(74, 104)},${rng.int(40, 56)},.5)`;
      g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, rng.range(2, 7), rng.range(2, 6));
    }
    yield;
  }
  // Grain, stains, cracks
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = rng.next() < 0.5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.055)';
    const s = rng.range(1, 3);
    g.fillRect(rng.range(0, WORLD_W), rng.range(0, WORLD_H), s, s);
    if (i % 2000 === 1999) yield;
  }
  for (let i = 0; i < 46; i++) {
    const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H), r = rng.range(20, 90);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(12,12,14,${rng.range(0.1, 0.3)})`); gr.addColorStop(1, 'rgba(12,12,14,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  yield;
  g.strokeStyle = 'rgba(0,0,0,.4)';
  for (let i = 0; i < 54; i++) {
    let x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H), a = rng.range(0, 6.28);
    g.lineWidth = rng.range(0.8, 2);
    g.beginPath(); g.moveTo(x, y);
    for (let n = 0; n < 9; n++) { a += rng.range(-0.7, 0.7); x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); }
    g.stroke();
  }
  yield;
  shadows(g, map.props);
  fence(g);
}

const CAR = ['#8b2f2c', '#2f5a7a', '#c3bca8', '#4d6b45'], BOX = ['#2e6e74', '#a5562a', '#7c2f38', '#4a5a86'];

function* props(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  for (const p of map.props) {
    const x = p.c * TILE, y = p.r * TILE, w = p.w * TILE, h = p.h * TILE, area = p.w * p.h;
    switch (area) {
      case 1:
        // Wooden crate with a visible front
        box(g, x + 1, y + 6, w - 2, h - 3, 3, '#5b3c22');
        box(g, x + 1, y - 6, w - 2, h - 5, 3, '#a87643');
        g.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 1; i < 4; i++) g.fillRect(x + 4, y - 6 + i * 11, w - 8, 1.6);
        g.lineWidth = 6; g.strokeStyle = '#8a5d32'; g.strokeRect(x + 6, y - 1, w - 12, h - 15);
        g.beginPath(); g.moveTo(x + 8, y + 1); g.lineTo(x + w - 8, y + h - 18); g.stroke();
        lit(g, x + 2, y - 5, w - 4, h - 7);
        break;
      case 2:
        // Car wreck
        g.save(); g.translate(x + w / 2, y + h / 2); if (p.h > p.w) g.rotate(Math.PI / 2); if (rng.next() < 0.5) g.scale(-1, 1);
        for (const [a, b] of [[-32, -24], [20, -24], [-32, 17], [20, 17]] as const) box(g, a, b, 16, 8, 2, '#121315', 0);
        box(g, -48, -21, 96, 42, 11, CAR[p.variant]!);
        box(g, -24, -17, 46, 34, 7, '#1c2329'); box(g, -14, -15, 27, 30, 5, CAR[p.variant]!, 1);
        g.fillStyle = 'rgba(170,205,225,.3)'; g.fillRect(15, -13, 5, 26);
        for (const s of [-1, 1]) { box(g, 41, s * 14 - 4, 6, 8, 2, '#d8d2b0', 1); box(g, -47, s * 14 - 4, 4, 8, 1, '#7a1e1a', 1); }
        g.fillStyle = 'rgba(90,46,20,.5)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(rng.range(-42, 42), rng.range(-18, 18), rng.range(2, 8), rng.range(2, 5), 1, 0, 7); g.fill(); }
        lit(g, -48, -21, 96, 42); g.restore();
        break;
      case 3: {
        // Container
        const col = BOX[p.variant]!;
        box(g, x + 1, y + 8, w - 2, h - 2, 2, '#15191c'); box(g, x + 1, y - 8, w - 2, h - 2, 2, col);
        g.fillStyle = 'rgba(0,0,0,.24)';
        if (p.w > p.h) for (let i = 8; i < w - 6; i += 10) g.fillRect(x + i, y - 5, 4, h - 8); else for (let i = 4; i < h - 8; i += 10) g.fillRect(x + 5, y - 6 + i, w - 10, 4);
        lit(g, x + 2, y - 7, w - 4, h - 4);
        break;
      }
      default:
        // Concrete bunker with sandbags
        box(g, x + 1, y + 8, w - 2, h - 2, 6, '#33363a'); box(g, x + 1, y - 8, w - 2, h - 2, 6, '#7d8287');
        box(g, x + 16, y + 8, w - 32, h - 34, 4, '#5c6166', 1.5); lit(g, x + 2, y - 7, w - 4, h - 4);
        for (let i = 0; i < 5; i++) box(g, x + 4 + i * 19, y + h - 16, 18, 11, 5, i % 2 ? '#a8966c' : '#97855d', 1.4);
    }
    yield;
  }
}

export const yard: Paints = { ground, props, plan: { ground: '#4a5058', tall: '#d9a35c', low: '#98a0a8' } };
