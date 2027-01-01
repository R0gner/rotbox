/** The forest: leaves and moss, trees in groups, huts, logs and rocks, and a creek with stepping stones. Its rules are in src/sim/fields/forest.ts. */
import { FORD, type Prop } from '../../sim/fields/types';
import { COLS, ROWS, TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';
import { Pen, edge, lit, px, shade, standing, within, type Ctx, type Paints } from './tools';

const TAU = Math.PI * 2, INK = 'rgba(8,8,10,.9)';
const MOSS = '#6f8a3e';
/** Dark, middle and light of a crown, by variant. The last one is a fir */
const TREES = [['#2f5530', '#3f6d38', '#58883f'], ['#2f5530', '#47733a', '#628f42'], ['#3b5a26', '#50762f', '#6c9238'], ['#26493a', '#336049', '#467a55']] as const;
/** From the outside in: the bank, its wet edge, and the water, which gets lighter */
const CREEK = [[226, INK], [222, '#7d6c48'], [196, '#1d3743'], [188, '#28596f'], [150, '#2f6a80'], [90, '#38758c']] as const;

function* ground(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  const p = new Pen(g, rng), anyX = () => rng.range(0, WORLD_W), anyY = () => rng.range(0, WORLD_H), wet = (x: number, y: number): boolean => map.wet[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)]! > 0;
  p.rect(0, 0, WORLD_W, WORLD_H, '#5f5a3c');
  for (let i = 0; i < 140; i++) { if (i < 60) p.stain(anyX(), anyY(), rng.range(60, 190), '44,34,20', rng.range(0.2, 0.42)); else p.stain(anyX(), anyY(), rng.range(60, 200), '74,98,46', rng.range(0.2, 0.45)); if (i % 10 === 9) yield; }
  // Moss under and around the trees
  for (const [n, t] of map.props.entries()) {
    if (t.kind !== 'tree') continue;
    for (let i = 0; i < 12; i++) p.round(t.c * TILE + 25 + rng.range(-85, 85), t.r * TILE + 25 + rng.range(-75, 85), rng.range(12, 30), rng.pick(['rgba(60,78,38,.3)', 'rgba(48,68,34,.3)', 'rgba(78,92,46,.22)']));
    if (n % 20 === 19) yield;
  }
  // Needles and leaves, calm: nothing of it is as light as a coin
  for (let i = 0; i < 6000; i++) {
    const x = anyX(), y = anyY(), a = rng.range(0, 3);
    g.strokeStyle = rng.pick(['rgba(40,30,18,.5)', 'rgba(122,98,62,.4)', 'rgba(104,68,38,.4)']); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke();
    if (i % 500 === 499) yield;
  }
  yield* creek(p, map);
  for (let i = 0; i < 220; i++) {
    const x = rng.range(20, WORLD_W - 20), y = rng.range(20, WORLD_H - 20);
    if (wet(x, y)) continue;
    if (i % 4) for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.5; g.strokeStyle = k % 2 ? '#5d7838' : '#4b672c'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 12, x + Math.cos(a) * 17, y + Math.sin(a) * 10); g.stroke(); }
    else { p.round(x, y + 3, 2, '#b3aa92', 1); p.round(x, y, 4.2, rng.pick(['#9a3c2e', '#8a6a42']), 1.2, 0.7); }
    if (i % 40 === 39) yield;
  }
  within(g, () => { for (const t of map.props) if (t.kind === 'tree') p.round(t.c * TILE + 47, t.r * TILE + 49, 42, 'rgba(0,0,0,.3)', 0, 0.9); else shade(p, t); });
  edge(p, 25, '#5b4028', '#3a2a1a');
}

/** In one sweep along the middle of its tiles, and as wide as they are */
function* creek(p: Pen, map: GameMap): Generator<void> {
  const { g, rng } = p, row = (r: number): number[] => [...map.wet.subarray(r * COLS, (r + 1) * COLS)], middle = Array.from({ length: ROWS }, (_, r) => { const all = row(r); return (all.findIndex(Boolean) + all.filter(Boolean).length / 2) * TILE; });
  const line = middle.map((_, r) => [[-1, 0, 1].reduce((sum, d) => sum + middle[Math.min(ROWS - 1, Math.max(0, r + d))]!, 0) / 3, (r + 0.5) * TILE] as const);
  g.save(); g.beginPath(); g.rect(0, 0, WORLD_W, WORLD_H); g.clip();
  for (const [width, color] of CREEK) {
    g.beginPath(); g.moveTo(line[0]![0], -60);
    line.forEach(([x, y], i) => { const n = line[i + 1] ?? [x, y + 90]; g.quadraticCurveTo(x, y, (x + n[0]!) / 2, (y + n[1]!) / 2); });
    g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = color; g.stroke();
  }
  yield;
  g.strokeStyle = 'rgba(170,208,218,.35)'; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 200; i++) { const [cx, cy] = rng.pick(line), x = cx + rng.range(-84, 66), y = cy + rng.range(-25, 25); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8, y + 5, x + 18, y); g.stroke(); }
  // Stepping stones, flat and without ink: one walks over them
  for (const [r, [cx, cy]] of line.entries()) {
    if (!row(r).includes(FORD)) continue;
    for (const dy of [-13, 12]) for (let k = 0; k < 8; k++) { const x = cx - 91 + k * 26 + rng.range(-4, 4), y = cy + dy + rng.range(-3, 3), q = rng.range(10, 13); p.round(x, y + 3, q, 'rgba(24,30,34,.7)', 0, 0.85); p.round(x, y, q, rng.pick(['#7f7b70', '#747066', '#8a8578']), 0, 0.8); }
  }
  g.restore();
  yield;
}

const DRAW: Record<string, (p: Pen, t: Prop) => void> = {
  tree(p, t) {
    const { g, rng } = p, x = t.c * TILE + 25 + rng.range(-4, 4), y = t.r * TILE + 18 + rng.range(-4, 2), [dark, middle, light] = TREES[t.variant]!;
    p.limb([[x, y + 34], [x, y + 20]], 11, '#5b4028');
    if (t.variant === 3) {
      for (const [k, r] of [40, 29, 17].entries()) p.shape(Array.from({ length: 22 }, (_, i): [number, number] => { const a = (i / 22) * TAU + k, q = i % 2 ? r * 0.72 : r; return [x + Math.cos(a) * q, y - k * 6 + Math.sin(a) * q]; }), TREES[3][k as 0 | 1 | 2], k ? 1.4 : 2.2);
      return;
    }
    const crown = (r: number, n: number, deep: number, cx: number, cy: number, color: string, ink: boolean): void => {
      g.beginPath(); g.moveTo(cx + r, cy);
      for (let k = 1; k <= n; k++) { const a = (k / n) * TAU, b = ((k - 0.5) / n) * TAU, q = r * (1 + deep) * 1.12; g.quadraticCurveTo(cx + Math.cos(b) * q, cy + Math.sin(b) * q, cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.fillStyle = color; g.fill();
      if (ink) { g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); }
    };
    crown(36 + rng.range(0, 5), 9, 0.14, x, y, dark, true); crown(26, 8, 0.16, x - 4, y - 6, middle, false); crown(13, 6, 0.2, x - 9, y - 12, light, false);
    for (let i = 0; i < 7; i++) p.round(x + rng.range(-24, 24), y + rng.range(-22, 22), rng.range(2, 4), rng.pick([light, dark]));
  },
  hut(p, t) {
    const [x, y, w, h] = px(t), top = y - 26, high = h - 6;
    p.box(x + 1, y + 8, w - 2, h - 2, 2, '#4a3220');
    for (let i = 0; i < 3; i++) p.box(x + 1, y + h - 30 + i * 12, w - 2, 12, 5, i % 2 ? '#7d5836' : '#8d6640', 1.4);
    p.box(x + w / 2 - 15, y + h - 32, 30, 38, 2, '#3b2617'); p.round(x + w / 2 + 8, y + h - 12, 2.4, '#a8863e');
    // A roof of shingles with a ridge and a chimney
    p.box(x - 7, top, w + 14, high, 3, '#7a3f2c');
    for (let r = 0; r < 8; r++) { p.rect(x - 6, top + 2 + r * (high / 8), w + 12, 2, 'rgba(0,0,0,.35)'); for (let i = 0; i < 12; i++) p.rect(x - 4 + i * ((w + 8) / 12) + (r % 2) * 7, top + 3 + r * (high / 8), 1.6, high / 8 - 2, 'rgba(0,0,0,.28)'); }
    p.rect(x - 6, top + high / 2, w + 12, high / 2 - 2, 'rgba(0,0,0,.22)'); p.box(x - 7, top + high / 2 - 5, w + 14, 9, 2, '#99543b'); p.box(x + w - 44, top + 8, 22, 24, 2, '#8a8378'); p.box(x + w - 39, top + 12, 12, 12, 1, '#1a1715', 1.2);
    lit(p.g, x - 6, top, w + 12, high);
  },
  log(p, t) {
    const [x, y, w, h] = px(t), wide = w > h, a = wide ? [x + 18, y + 24] as const : [x + 25, y + 16] as const, b = wide ? [x + w - 18, y + 24] as const : [x + 25, y + h - 18] as const;
    p.limb([[a[0], a[1] + 7], [b[0], b[1] + 7]], 28, '#3f2b1a'); p.limb([a, b], 28, '#7a5632');
    for (const d of [-6, 3]) if (wide) p.rect(a[0], a[1] + d, b[0] - a[0], 2, 'rgba(63,43,26,.5)'); else p.rect(a[0] + d, a[1], 2, b[1] - a[1], 'rgba(63,43,26,.5)');
    p.round(b[0], b[1], 12, '#d2ab74', 1.6); p.round(b[0], b[1], 7, '#b98d55'); p.round(b[0], b[1], 3, '#8f673a');
    for (let i = 0; i < 5; i++) p.round(a[0] + (wide ? i * 12 : -8), a[1] + (wide ? -9 : i * 12), 6, MOSS);
  },
  rock(p, t) {
    const [x, y, w, h] = px(t), { rng } = p, rough = Array.from({ length: 9 }, () => rng.range(0.88, 1));
    const ring = (k: number, dy: number): [number, number][] => rough.map((q, i) => { const a = (i / 9) * TAU; return [x + w / 2 + Math.cos(a) * (w / 2) * q * k, y + h / 2 + dy + Math.sin(a) * (h / 2) * q * k]; });
    p.shape(ring(1, 7), '#45423e'); p.shape(ring(0.98, -2), '#8c877c'); p.shape(ring(0.62, -8), '#a8a294', 0);
    for (let i = 0; i < 6; i++) p.round(x + w / 2 + rng.range(-w / 3, w / 3), y + 14 + rng.range(-3, 6), 5, MOSS);
  },
};

export const forest: Paints = { ground, props: standing(DRAW), plan: { ground: '#4a4a35', tall: '#7fa758', low: '#a89a7c', wet: '#3f8aa5' } };
