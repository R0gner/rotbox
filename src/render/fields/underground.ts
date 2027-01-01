/** The underground: dark tiles, pillars, stairs and kiosks, and two tracks behind barriers. Its rules are in src/sim/fields/underground.ts, the trains in src/render/trains.ts. */
import { DECK, TRACK_ROWS, type Prop } from '../../sim/fields/types';
import { COLS, TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';
import { Pen, edge, lit, px, shade, standing, within, type Ctx, type Paints } from './tools';

const HALF = TILE / 2, INK = 'rgba(8,8,10,.9)', TEAL = '#2e8c96', YELLOW = '#b08d2a';
/** In the window of a kiosk and of a machine: dim, nothing of it looks like something to pick up */
const GOODS = ['#a8473a', '#4b7f95', '#6f8f4a', '#b98a46', '#8a5a86'] as const;

function* ground(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  const p = new Pen(g, rng), anyX = () => rng.range(0, WORLD_W), anyY = () => rng.range(0, WORLD_H);
  for (let y = 0; y < WORLD_H; y += HALF) {
    for (let x = 0; x < WORLD_W; x += HALF) { const v = 82 + rng.range(-4, 4); p.rect(x, y, HALF, HALF, `rgb(${v | 0},${(v + 3) | 0},${(v + 4) | 0})`); p.rect(x, y, HALF, 1, 'rgba(0,0,0,.28)'); p.rect(x, y, 1, HALF, 'rgba(0,0,0,.28)'); }
    if (y % 100 === 75) yield;
  }
  for (let i = 0; i < 70; i++) { p.stain(anyX(), anyY(), rng.range(40, 140), '8,10,14', rng.range(0.15, 0.38)); if (i % 10 === 9) yield; }
  for (const top of map.tracks) yield* track(p, map, top * TILE);
  // Tickets and newspapers that somebody has dropped
  for (let i = 0; i < 46; i++) {
    const x = anyX(), y = anyY();
    if (map.wet[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)]) continue;
    g.save(); g.translate(x, y); g.rotate(rng.range(0, 6)); p.rect(-7, -4, 14, 9, rng.pick(['#76766f', '#6c6b62', '#5d7074'])); p.rect(-5, -2, 10, 1, 'rgba(0,0,0,.4)'); p.rect(-5, 1, 7, 1, 'rgba(0,0,0,.4)'); g.restore();
  }
  yield;
  within(g, () => { for (const t of map.props) shade(p, t); });
  edge(p, 50, '#1c5d66', '#6d7472');
}

/** One track from wall to wall: gravel, sleepers and rails, the edges of both platforms, and slabs where one gets across */
function* track(p: Pen, map: GameMap, y: number): Generator<void> {
  const { rng } = p, h = TRACK_ROWS * TILE, row = Math.round(y / TILE);
  // A line of colour shows the way along it
  for (const ly of [y - 92, y + h + 84]) p.rect(0, ly, WORLD_W, 8, 'rgba(46,140,150,.38)');
  p.rect(0, y, WORLD_W, h, '#26252a');
  for (let i = 0; i < 2600; i++) { p.round(rng.range(0, WORLD_W), rng.range(y + 4, y + h - 4), rng.range(1.5, 4), rng.pick(['#38353a', '#423d3f', '#1b1a1e'])); if (i % 400 === 399) yield; }
  for (let x = 6; x < WORLD_W; x += 34) p.rect(x, y + 24, 13, h - 46, '#45382f');
  for (const ry of [y + 42, y + h - 50]) { p.rect(0, ry - 2, WORLD_W, 11, 'rgba(0,0,0,.55)'); p.rect(0, ry, WORLD_W, 6, '#6c7079'); p.rect(0, ry + 1, WORLD_W, 2, '#979ca6'); }
  // The platform ends here: its front at the far side, and a yellow line along both
  p.rect(0, y - 2, WORLD_W, 14, '#141417'); p.rect(0, y + 12, WORLD_W, 9, 'rgba(0,0,0,.35)');
  for (const [ey, d] of [[y - 14, 12], [y + h + 2, -3]] as const) { p.rect(0, ey, WORLD_W, 12, YELLOW); for (let x = 0; x < WORLD_W; x += 12) p.round(x + 6, ey + 6, 2, 'rgba(50,36,0,.5)'); p.rect(0, ey + d, WORLD_W, 3, INK); }
  yield;
  const deck = (c: number): boolean => map.wet[row * COLS + c] === DECK;
  for (let c = 0; c < COLS; c++) {
    if (!deck(c)) continue;
    const x = c * TILE;
    for (let r = 0; r < TRACK_ROWS * 2; r++) { p.rect(x, y + r * HALF, TILE, HALF, rng.pick(['#5d5f61', '#585a5c', '#626466'])); p.rect(x, y + r * HALF, TILE, 1.5, 'rgba(0,0,0,.4)'); }
    for (const ry of [y + 42, y + h - 50]) { p.rect(x, ry - 3, TILE, 12, '#2c2c30'); p.rect(x, ry, TILE, 5, '#7b808a'); }
    for (const [side, sx] of [[-1, x], [1, x + TILE - 7]] as const) if (!deck(c + side)) for (let k = 0; k * 15 < h; k++) p.rect(sx, y + k * 15, 7, 9, YELLOW);
  }
  yield;
}

const DRAW: Record<string, (p: Pen, t: Prop) => void> = {
  barrier(p, t) {
    const [x, y, w] = px(t);
    p.box(x + 1, y + 19, w - 2, 22, 2, '#2f353b'); p.box(x + 1, y + 8, w - 2, 14, 2, '#8c969e');
    for (let i = 0; i < t.w; i++) { p.box(x + i * 50 + 6, y + 24, 38, 12, 1, '#4b7883', 1.2); p.rect(x + i * 50 + 10, y + 26, 12, 8, 'rgba(255,255,255,.2)'); }
    for (const ex of [x + 1, x + w - 11]) { p.box(ex, y + 4, 10, 38, 2, YELLOW, 1.6); for (const d of [12, 24]) p.rect(ex + 2, y + d, 6, 5, '#222'); }
  },
  pillar(p, t) {
    const [x, y] = px(t);
    p.box(x + 3, y + 8, 44, 48, 5, '#35494b'); p.box(x + 3, y - 20, 44, 48, 5, '#93a6a5'); p.box(x + 9, y - 14, 32, 34, 3, '#aebfbc', 1.4);
    for (let i = 0; i < 4; i++) p.rect(x + 4, y + 33 + i * 6, 42, 1.3, 'rgba(0,0,0,.35)');
    p.box(x + 4, y + 36, 42, 9, 0, TEAL, 1); lit(p.g, x + 4, y - 18, 42, 46);
  },
  stairs(p, t) {
    const [x, y, w, h] = px(t), up = t.variant % 2 > 0, steps = 12, each = (w - 32) / steps, middle = x + w / 2;
    p.box(x + 1, y + 8, w - 2, h - 4, 3, '#23282d'); p.box(x + 1, y - 10, w - 2, h + 4, 3, '#77878c'); p.box(x + 14, y + 4, w - 28, h - 24, 1, '#16181c', 1.6);
    for (let i = 0; i < steps; i++) { const v = 22 + (up ? i : steps - 1 - i) * 13; p.rect(x + 16 + i * each, y + 6, each - 1.5, h - 28, `rgb(${v},${v},${v + 3})`); p.rect(x + 16 + i * each, y + 6, 2, h - 28, 'rgba(176,141,42,.5)'); }
    // A blue sign with somebody who goes up the steps
    p.box(middle - 26, y - 20, 52, 21, 3, '#1f5f8e'); p.g.strokeStyle = '#dfe8ec'; p.g.lineWidth = 2.6; p.g.lineJoin = 'miter'; p.g.beginPath();
    for (const [n, [dx, dy]] of [[-17, -4], [-9, -4], [-9, -8], [-1, -8], [-1, -12], [7, -12], [7, -16], [16, -16]].entries()) p.g[n ? 'lineTo' : 'moveTo'](middle + dx! * (up ? 1 : -1), y + dy! + 1);
    p.g.stroke();
  },
  kiosk(p, t) {
    const [x, y, w, h] = px(t), stripe = (w - 6) / 8;
    p.box(x + 1, y + 8, w - 2, h - 2, 4, '#3d241e'); p.box(x + 1, y - 18, w - 2, h - 2, 4, '#8f4836');
    for (let i = 0; i < 8; i++) p.rect(x + 3 + i * stripe, y + h - 42, stripe, 20, i % 2 ? '#b9b3a3' : '#99372d');
    p.g.lineWidth = 1.8; p.g.strokeStyle = INK; p.g.strokeRect(x + 2, y + h - 43, w - 4, 21);
    p.box(x + 14, y + h - 20, w - 28, 22, 2, '#c9a765', 1.6);
    for (let i = 0; i < 6; i++) p.box(x + 20 + i * 19, y + h - 15, 12, 15, 1, GOODS[(t.variant + i) % GOODS.length]!, 1);
    p.box(x + 30, y - 8, 40, 24, 2, '#666c70', 1.6); lit(p.g, x + 2, y - 17, w - 4, h - 4);
  },
  bench(p, t) {
    const [x, y, w] = px(t);
    for (const dx of [10, w - 18]) p.box(x + dx, y + 26, 8, 16, 1, '#23262a', 1.4);
    p.box(x + 3, y + 6, w - 6, 12, 3, '#74502f'); p.box(x + 3, y + 20, w - 6, 15, 3, '#94683d'); p.rect(x + 6, y + 26, w - 12, 1.6, 'rgba(0,0,0,.35)');
  },
  machine(p, t) {
    const [x, y, w, h] = px(t);
    p.box(x + 5, y + 8, w - 10, h - 2, 3, '#33151a'); p.box(x + 5, y - 6, w - 10, h - 2, 3, '#7a2c33'); p.box(x + 12, y + 16, w - 44, 32, 2, '#7fb0bd', 1.5);
    for (let i = 0; i < 8; i++) p.rect(x + 16 + (i % 4) * 12, y + 20 + Math.floor(i / 4) * 13, 8, 10, GOODS[(t.variant + i) % GOODS.length]!);
    p.box(x + w - 27, y + 18, 15, 26, 1, '#23262a', 1.2);
  },
};

export const underground: Paints = { ground, props: standing(DRAW), plan: { ground: '#3c4043', tall: '#a9bcbb', low: '#7e8a92', wet: '#1c1b1f' } };
