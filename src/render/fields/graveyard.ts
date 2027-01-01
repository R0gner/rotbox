/** The graveyard: wet grass and gravel, stones and open graves, iron fences, crypts and dead trees. Its rules are in src/sim/fields/graveyard.ts. */
import type { Prop } from '../../sim/fields/types';
import { COLS, TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';
import { Pen, lit, type Ctx, type Paints } from './tools';

const TAU = Math.PI * 2, CUT = 'rgba(0,0,0,.4)';
const px = (t: Prop): [number, number, number, number] => [t.c * TILE, t.r * TILE, t.w * TILE, t.h * TILE];
/** Half as wide as the gravel of the two avenues */
const AVENUE = TILE * 2;

function* ground(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  const p = new Pen(g, rng), anyX = () => rng.range(0, WORLD_W), anyY = () => rng.range(0, WORLD_H), mx = WORLD_W / 2, my = WORLD_H / 2;
  p.rect(0, 0, WORLD_W, WORLD_H, '#4f6a61');
  for (let i = 0; i < 130; i++) {
    if (i < 80) p.stain(anyX(), anyY(), rng.range(30, 170), '30,38,52', rng.range(0.16, 0.38)); else p.stain(anyX(), anyY(), rng.range(30, 150), '130,150,146', rng.range(0.07, 0.18));
    if (i % 10 === 9) yield;
  }
  g.lineCap = 'round';
  for (let i = 0; i < 4200; i++) {
    const x = anyX(), y = anyY();
    g.strokeStyle = rng.pick(['rgba(34,52,50,.6)', 'rgba(112,146,130,.45)', 'rgba(72,102,94,.8)']); g.lineWidth = rng.range(1.2, 2.2); g.beginPath();
    for (const d of [-3, 0, 3]) { g.moveTo(x + d * 0.5, y); g.lineTo(x + d * 1.3, y - rng.range(3.5, 7)); }
    g.stroke();
    if (i % 300 === 299) yield;
  }
  // Gravel with a soft edge
  const spots: [number, number][] = [];
  for (let x = 0; x < WORLD_W; x += TILE) for (let y = my - AVENUE; y < my + AVENUE; y += TILE) spots.push([x, y]);
  for (let y = 0; y < WORLD_H; y += TILE) for (let x = mx - AVENUE; x < mx + AVENUE; x += TILE) if (Math.abs(y + TILE / 2 - my) > AVENUE) spots.push([x, y]);
  // Calm and a little dark, so that coins and whoever is small stand out on it
  for (const [n, [x, y]] of spots.entries()) { p.rect(x, y, TILE, TILE, '#7a7682'); for (let i = 0; i < 20; i++) p.round(x + rng.range(0, 50), y + rng.range(0, 50), rng.range(3, 9), '#7a7682'); if (n % 20 === 19) yield; }
  for (const [n, [x, y]] of spots.entries()) { for (let i = 0; i < 9; i++) p.round(x + rng.range(-4, 54), y + rng.range(-4, 54), rng.range(1.2, 3.2), rng.pick(['rgba(40,38,52,.15)', 'rgba(214,206,220,.13)', 'rgba(110,104,120,.8)'])); if (n % 16 === 15) yield; }
  // A round place in the middle, where people begin
  for (const [r, color] of [[165, '#625e6b'], [150, '#87828e'], [62, '#625e6b'], [52, '#87828e']] as const) p.round(mx, my, r, color, 2);
  g.strokeStyle = 'rgba(30,28,40,.5)'; g.lineWidth = 2;
  for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; g.beginPath(); g.moveTo(mx + Math.cos(a) * 62, my + Math.sin(a) * 62); g.lineTo(mx + Math.cos(a) * 150, my + Math.sin(a) * 150); g.stroke(); }
  yield;
  // A mound in front of every stone, where nothing else is. It is flat and has no ink around it: one walks over it
  for (const [n, t] of map.props.entries()) {
    if (t.kind !== 'stone' || map.solid[(t.r + 1) * COLS + t.c]) continue;
    const [x, y] = px(t);
    p.box(x + 8, y + 42, 34, 48, 12, 'rgba(70,66,64,.75)', 0); p.box(x + 12, y + 45, 26, 41, 10, 'rgba(98,90,86,.75)', 0);
    for (let i = 0; i < 9; i++) p.round(x + rng.range(13, 37), y + rng.range(50, 86), rng.range(1.5, 3), rng.pick(['#4a4344', '#7c7069']));
    if (rng.next() < 0.25) for (let i = 0; i < 4; i++) p.round(x + rng.range(16, 34), y + rng.range(52, 66), 3.6, rng.pick(['#d9546a', '#e8e2ea', '#e0b04a']), 1);
    if (n % 12 === 11) yield;
  }
  for (let i = 0; i < 360; i++) { g.fillStyle = rng.pick(['#9a6a3c', '#7d4a34', '#a98544']); g.beginPath(); g.ellipse(anyX(), anyY(), 4, 2, rng.range(0, 3), 0, 7); g.fill(); }
  yield;
  g.save(); g.beginPath(); g.rect(0, 0, WORLD_W, WORLD_H); g.clip();
  for (const t of map.props) shadow(p, t);
  g.restore();
  // An iron fence on a low wall around all of it
  for (const [x, y, w, h] of [[-14, -14, WORLD_W + 28, 14], [-14, 0, 14, WORLD_H], [WORLD_W, 0, 14, WORLD_H], [-14, WORLD_H, WORLD_W + 28, 14]] as const) p.rect(x, y, w, h, 'rgba(8,8,10,.9)');
  for (let i = 0; i * 12 < WORLD_W; i++) for (const y of [-11, WORLD_H + 2]) p.rect(i * 12, y, 12, 9, i % 2 ? '#4b4f5e' : '#1a1c24');
  for (let i = 0; i * 12 < WORLD_H; i++) for (const x of [-11, WORLD_W + 2]) p.rect(x, i * 12, 9, 12, i % 2 ? '#4b4f5e' : '#1a1c24');
}

/** What is low has a short one */
function shadow(p: Pen, t: Prop): void {
  const [x, y, w, h] = px(t), { g } = p, dark = 'rgba(0,0,0,.32)', d = t.low ? 13 : 28, i = t.kind === 'stone' ? 9 : 0;
  switch (t.kind) {
    case 'grave': return;
    case 'tree':
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 9; g.lineCap = 'round';
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; g.beginPath(); g.moveTo(x + 42, y + 44); g.lineTo(x + 42 + Math.cos(a) * 46, y + 44 + Math.sin(a) * 38); g.stroke(); }
      return;
    case 'fence':
      // Only the bars throw one
      for (const [dx, dy] of [[9, 9], [13, 13]] as const) p.rect(t.h > 1 ? x + 22 + dx : x + dx, t.h > 1 ? y + dy : y + 28 + dy, t.h > 1 ? 4 : w, t.h > 1 ? h : 4, 'rgba(0,0,0,.25)');
      return;
    default: p.shape([[x + i, y + h], [x + i + d, y + h + d], [x + w - i + d, y + h + d], [x + w - i + d, y + d], [x + w - i, y], [x + w - i, y + h]], dark, 0);
  }
}

const DRAW: Record<string, (p: Pen, t: Prop) => void> = {
  stone(p, t) {
    const [x, y] = px(t), { rng } = p, c = rng.pick(['#a8a9b4', '#93959f', '#b4afa8']), dark = '#54555f';
    switch (t.variant) {
      case 0: // Round
        for (const [dy, color] of [[8, dark], [0, c]] as const) { p.g.beginPath(); p.g.roundRect(x + 9, y + 4 + dy, 32, 30, [15, 15, 3, 3]); p.g.fillStyle = color; p.g.fill(); p.g.lineWidth = 2; p.g.strokeStyle = 'rgba(8,8,10,.9)'; p.g.stroke(); }
        p.rect(x + 17, y + 15, 16, 2.4, CUT); p.rect(x + 19, y + 21, 12, 2.4, CUT); break;
      case 1: // Cross
        p.box(x + 12, y + 34, 26, 11, 3, dark); p.box(x + 19, y + 2, 12, 38, 2, c); p.box(x + 9, y + 11, 32, 11, 2, c); p.rect(x + 20.2, y + 9, 9.6, 15, c); break;
      case 2: // Slab with a broken corner
        p.shape([[x + 9, y + 18], [x + 18, y + 9], [x + 26, y + 14], [x + 41, y + 8], [x + 41, y + 43], [x + 9, y + 43]], dark); p.shape([[x + 9, y + 12], [x + 18, y + 3], [x + 26, y + 9], [x + 41, y + 2], [x + 41, y + 35], [x + 9, y + 35]], c);
        p.rect(x + 16, y + 20, 18, 2.4, CUT); break;
      default: // Obelisk
        p.box(x + 9, y + 24, 32, 20, 3, dark); p.box(x + 9, y + 18, 32, 18, 3, c); p.shape([[x + 17, y + 28], [x + 19, y - 8], [x + 25, y - 15], [x + 31, y - 8], [x + 33, y + 28]], '#c4c3cc');
    }
    lit(p.g, x + 10, y + 5, 30, 28);
    if (rng.next() < 0.33) for (let i = 0; i < 5; i++) p.round(x + 12 + i * 5, y + 41 + (i % 2) * 2, 4, '#4d6a4a');
  },
  grave(p, t) {
    const [x, y] = px(t);
    for (let i = 0; i < 9; i++) p.round(x + 46 + (i % 2) * 5, y + i * 5 + 4, 8, i % 2 ? '#6b5a4b' : '#7b6857', 1.4);
    p.box(x + 5, y - 2, 38, 52, 5, '#4b3d35'); p.box(x + 9, y + 6, 30, 42, 3, '#0c0a10', 0); p.rect(x + 9, y + 6, 30, 8, '#2c2322');
    // Somebody is on the way up
    if (t.variant < 2) for (const [dx, dy] of [[17, 38], [30, 34]] as const) p.limb([[x + dx, y + dy + 8], [x + dx + 1, y + dy - 4]], 4, '#a3bd78');
  },
  fence(p, t) {
    const [x, y, w, h] = px(t), gone = t.variant * 2 + 1;
    if (h > w) {
      p.limb([[x + 25, y - 4], [x + 25, y + h + 6]], 4, '#3c3f4c');
      for (let i = 0; i <= h / 16; i++) if (i % 9 !== gone) { const fy = y + i * 16 - 2; p.limb([[x + 25, fy + 10], [x + 25, fy - 4]], 2, '#4b4f5e'); p.shape([[x + 20, fy - 3], [x + 25, fy - 14], [x + 30, fy - 3]], '#6a6f83', 1.4); }
      return;
    }
    for (const fy of [y + 14, y + 32]) p.limb([[x + 3, fy], [x + w - 3, fy]], 2.5, '#3c3f4c');
    const bars = Math.round(w / 12);
    for (let i = 0; i <= bars; i++) { const fx = x + 4 + i * ((w - 8) / bars); if (i % 11 === gone) continue; p.limb([[fx, y + 42], [fx, y + 4]], 2, '#4b4f5e'); p.shape([[fx - 4, y + 5], [fx, y - 5], [fx + 4, y + 5]], '#6a6f83', 1.4); }
  },
  tree(p, t) {
    const { rng } = p, x = t.c * TILE + 25, y = t.r * TILE + 25, bark = '#6a5750';
    p.round(x, y + 10, 20, '#3e322f', 2, 0.8);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + rng.range(-0.3, 0.3), l = rng.range(38, 54), bx = x + Math.cos(a) * l * 0.55, by = y - 8 + Math.sin(a) * l * 0.5;
      for (const d of [-0.5, 0.45]) p.limb([[bx, by], [bx + Math.cos(a + d) * l * 0.45, by + Math.sin(a + d) * l * 0.4]], 3, bark);
      p.limb([[x, y - 4], [bx, by]], 7, bark);
    }
    p.round(x, y - 4, 13, '#7d675d', 2); p.round(x - 3, y - 7, 5, '#937b6f');
  },
  crypt(p, t) {
    const [x, y, w, h] = px(t), roof = h - 12;
    p.box(x + 1, y + 8, w - 2, h - 2, 2, '#4c4c58'); p.box(x + 1, y - 20, w - 2, h - 2, 2, '#8b8b98');
    // A roof of slate with a ridge, and a door in the front
    p.box(x - 5, y - 30, w + 10, roof, 3, '#4f5468'); p.rect(x - 4, y - 30 + roof / 2, w + 8, roof / 2 - 1, 'rgba(0,0,0,.25)');
    for (let r = 0; r < 7; r++) for (let i = 0; i < 11; i++) p.rect(x - 2 + i * ((w + 4) / 11) + (r % 2) * 8, y - 26 + r * ((h - 22) / 7), 1.6, (h - 22) / 7, 'rgba(0,0,0,.3)');
    for (let r = 1; r < 7; r++) p.rect(x - 4, y - 29 + r * ((h - 16) / 7), w + 8, 1.6, 'rgba(0,0,0,.35)');
    p.box(x - 5, y - 30 + roof / 2 - 5, w + 10, 9, 2, '#6c7188');
    p.box(x + w / 2 - 18, y + h - 38, 36, 42, 4, '#2a2830'); p.box(x + w / 2 - 14, y + h - 32, 13, 34, 1, '#5f6f5c', 1.4); p.box(x + w / 2 + 1, y + h - 32, 13, 34, 1, '#5f6f5c', 1.4);
    for (const s of [14, w - 26]) p.box(x + s, y + h - 42, 12, 46, 2, '#a7a7b4');
    const cx = x + w / 2, cy = y + 6;
    p.box(cx - 4, cy - 18, 8, 32, 1, '#c9c8d2'); p.box(cx - 13, cy - 10, 26, 8, 1, '#c9c8d2'); p.rect(cx - 3, cy - 12, 6, 12, '#c9c8d2');
    lit(p.g, x - 4, y - 29, w + 8, h - 14);
  },
};

function* props(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  const p = new Pen(g, rng);
  // Whatever stands further down is in front
  for (const [n, t] of [...map.props].sort((a, b) => a.r + a.h - b.r - b.h).entries()) { DRAW[t.kind!]!(p, t); if (n % 3 === 2) yield; }
}

export const graveyard: Paints = { ground, props, plan: { ground: '#39504a', tall: '#d7d5e2', low: '#8c95a0' } };
