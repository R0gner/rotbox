/** The supermarket: a grey chequered floor with aisles of shelves, freezers, tills in front and a grey store room at the back. Its rules are in src/sim/fields/supermarket.ts. */
import type { Prop } from '../../sim/fields/types';
import { COLS, ROWS, TILE, WORLD_H, WORLD_W, type GameMap } from '../../sim/map';
import type { Rng } from '../../sim/rng';
import { Pen, edge, lit, px, shade, standing, within, type Ctx, type Paints } from './tools';

const GOODS = ['#c9473a', '#e0a92e', '#3c86ab', '#5d9a4c', '#d8d3c4', '#a3568c', '#d9743a'];
/** The same lying on the floor: duller than a coin, and without ink around it */
const SPILT = ['#7d4a42', '#7c6a4a', '#4c6878', '#56704f', '#8f8b7e', '#6c5064', '#845a42'];

function* ground(g: Ctx, map: GameMap, rng: Rng): Generator<void> {
  const p = new Pen(g, rng), anyX = () => rng.range(0, WORLD_W), anyY = () => rng.range(0, WORLD_H);
  const wall = map.props.find((t) => t.kind === 'wall')?.c ?? COLS, stored = (c: number): boolean => (wall > COLS / 2 ? c >= wall : c <= wall);
  // Dark and rather cool, so that coins and bullets stand out in the light: npm run field -- --contrast
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * TILE, y = r * TILE, v = rng.range(-3, 3), tile = (c + r) % 2 ? [120, 120, 118] : [105, 105, 105];
      p.rect(x, y, TILE, TILE, `rgb(${(stored(c) ? [78, 80, 90] : tile).map((k) => Math.round(k + v)).join()})`);
      if (stored(c)) continue;
      p.rect(x, y, TILE, 1.5, 'rgba(60,50,40,.3)'); p.rect(x, y, 1.5, TILE, 'rgba(60,50,40,.3)');
    }
    yield;
  }
  // Stripes along the wide aisle in the middle, and yellow lines in the store room
  const shop = wall > COLS / 2 ? [0, wall * TILE] : [(wall + 1) * TILE, (COLS - wall - 1) * TILE], store = wall > COLS / 2 ? wall + 1 : 0;
  for (const y of [13.25 * TILE, 18.75 * TILE - 8]) p.rect(shop[0]!, y, shop[1]!, 8, 'rgba(158,58,50,.5)');
  for (const r of [2, 9, 23, 30]) for (let x = store * TILE + 30; x < (wall > COLS / 2 ? WORLD_W : wall * TILE) - 30; x += 40) p.rect(x, r * TILE - 3, 24, 5, 'rgba(206,172,80,.45)');
  // Mats in front of the tills
  for (const t of map.props) if (t.kind === 'till') { const [x, y, w] = px(t); p.box(x + 10, y + TILE + 16, w - 20, 56, 4, 'rgba(70,88,104,.5)', 0); }
  yield;
  for (let i = 0; i < 60; i++) { p.stain(anyX(), anyY(), rng.range(40, 130), '52,38,28', rng.range(0.1, 0.26)); if (i % 10 === 9) yield; }
  for (let i = 0; i < 5000; i++) { p.rect(anyX(), anyY(), rng.range(1, 3), rng.range(1, 3), i % 2 ? 'rgba(50,40,30,.16)' : 'rgba(255,255,255,.08)'); if (i % 600 === 599) yield; }
  // Paper, and what ran out of a bottle
  for (let i = 0; i < 50; i++) scrap(p, anyX(), anyY(), rng.range(5, 8), rng.pick(['rgba(214,208,192,.6)', 'rgba(190,182,160,.6)', 'rgba(140,78,64,.5)', 'rgba(74,108,130,.5)']));
  for (let i = 0; i < 8; i++) { const x = anyX(), y = anyY(), c = rng.pick(['rgba(226,224,214,.3)', 'rgba(110,52,38,.3)']); for (let k = 0; k < 7; k++) p.round(x + rng.range(-26, 26), y + rng.range(-16, 16), rng.range(8, 20), c, 0, 0.7); }
  yield;
  within(g, () => { for (const t of map.props) if (!t.tips) shade(p, t); });
  edge(p, 100, '#a8a294', '#7d3a34');
}
/** Something small that lies there as it fell */
function scrap(p: Pen, x: number, y: number, s: number, fill: string): void {
  p.g.save(); p.g.translate(x, y); p.g.rotate(p.rng.range(0, 6)); p.box(-s, -s * 0.7, s * 2, s * 1.4, 2, fill, 0); p.g.restore();
}
/** A box with a front of its own: the top is so much higher than the tiles it stands on */
function block(p: Pen, x: number, y: number, w: number, h: number, top: string, front: string, high: number, r = 2): void { p.box(x + 1, y + 6, w - 2, h - 2, r, front); p.box(x + 1, y - high, w - 2, h - 2, r, top); }

/** Goods along both sides of a shelf in this box */
function goods(p: Pen, x: number, y: number, w: number, h: number): void {
  const { rng } = p, across = w > h, long = across ? w : h, deep = (across ? h : w) / 2;
  for (const side of [0, 1]) for (let at = 0; at < long - 6;) {
    const color = rng.pick(GOODS), many = rng.int(3, 6), size = rng.pick([10, 12, 14]);
    for (let k = 0; k < many && at < long - 6; k++, at += size) {
      if (rng.next() < 0.14) continue;
      const s = Math.min(size, long - at) - 1.5;
      if (across) p.box(x + at, y + side * deep + 1, s, deep - 3, 1.5, color, 1); else p.box(x + side * deep + 1, y + at, deep - 3, s, 1.5, color, 1);
    }
  }
}
function shelf(p: Pen, t: Prop): void {
  const [x, y, w, h] = px(t);
  shade(p, t);
  block(p, x, y, w, h, '#d9d5c8', '#5a5650', 12);
  goods(p, x + 5, y - 7, w - 10, h - 12);
  if (w > h) { p.box(x + 3, y + h / 2 - 11, w - 6, 5, 1, '#efece2', 1); for (let i = 0; i < w - 14; i += 12) p.rect(x + 6 + i, y + h - 11, 9, 11, GOODS[(t.variant + i) % 7]!); }
  else { p.box(x + w / 2 - 2.5, y - 9, 5, h - 6, 1, '#efece2', 1); p.box(x + 5, y + h - 11, w - 10, 13, 1, ['#b8352c', '#2f6f93', '#3f7d3c', '#a8722a'][t.variant]!, 1.4); }
  lit(p.g, x + 2, y - 11, w - 4, h - 4);
}
/** On its side, with its back up and what was in it on the floor where it fell. It is in the same place, and low. */
function fallen(p: Pen, t: Prop, side: number): void {
  const [x, y, w, h] = px(t), { g, rng } = p, wide = w > h, to = side === 1 ? -1 : 1, long = Math.max(w, h);
  for (let i = 0; i < long / 9; i++) {
    const at = rng.range(-10, long + 10), far = TILE / 2 + to * (TILE / 2 + 56 * rng.next() ** 2);
    scrap(p, x + (wide ? at : far), y + (wide ? far : at), rng.range(3.5, 6.5), rng.pick(SPILT));
  }
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((rng.next() < 0.5 ? 1 : -1) * 4 / long);
  const a = w / 2 - 3, b = h / 2 - 3;
  p.rect(-a + 8, -b + 8, a * 2 + 4, b * 2 + 4, 'rgba(0,0,0,.3)');
  p.box(-a, -b + 5, a * 2, b * 2, 3, '#4b4742'); p.box(-a, -b - 1, a * 2, b * 2, 3, '#a8a395');
  // Boards, seen through the open side
  for (let i = 8; i < long - 30; i += 46) { const l = Math.min(38, long - 18 - i); if (wide) p.box(-a + i, -b + 6, l, b * 2 - 15, 1, '#67625a', 1.2); else p.box(-a + 7, -b + i - 1, a * 2 - 14, l, 1, '#67625a', 1.2); }
  for (let i = 0; i < long / 30; i++) { const at = rng.range(-long / 2 + 16, long / 2 - 16), off = rng.range(-9, 9), s = rng.range(8, 12); p.box((wide ? at : off) - s / 2, (wide ? off : at) - s / 2, s, s * 0.8, 1.5, rng.pick(GOODS), 1.2); }
  lit(g, -a, -b - 1, a * 2, b * 2);
  g.restore();
}

const DRAW: Record<string, (p: Pen, t: Prop) => void> = {
  freezer(p, t) {
    const [x, y, w, h] = px(t), across = w > h, long = across ? w : h;
    block(p, x + 2, y, w - 4, h, '#d3dadd', '#75848c', 2, 5);
    for (let i = 7; i < long - 20; i += 46) {
      const l = Math.min(42, long - i - 8), [bx, by, bw, bh] = across ? [x + i, y + 5, l, h - 16] : [x + 8, y + i - 1, w - 16, l];
      p.box(bx, by, bw, bh, 3, '#4f9dbd', 1.4); p.rect(bx + 4, by + 4, bw * 0.36, bh - 8, ['#dff3f8', '#e9a04a', '#9ec96a'][(t.variant + i) % 3]!); p.rect(bx + bw * 0.5, by + 5, bw * 0.34, bh - 12, ['#c9473a', '#dff3f8', '#e0d36a'][(t.variant + i) % 3]!);
      p.shape([[bx + 3, by + bh - 4], [bx + bw * 0.5, by + 3], [bx + bw * 0.72, by + 3], [bx + bw * 0.25, by + bh - 4]], 'rgba(255,255,255,.3)', 0);
    }
  },
  till(p, t) {
    const [x, y, w, h] = px(t);
    block(p, x, y + 2, w, h - 4, '#c9c4b6', '#55514b', 3, 4); p.box(x + 8, y + 6, w - 62, h - 22, 2, '#26282c', 1.4);
    for (let i = 0; i < 6; i++) p.rect(x + 14 + i * 14, y + 7, 1.6, h - 24, 'rgba(255,255,255,.14)');
    for (let i = 0; i < 3; i++) p.box(x + 16 + i * 24, y + 11 + (i % 2) * 7, 12, 10, 1.5, GOODS[(t.variant + i) % 7]!, 1.2);
    p.box(x + w - 46, y - 6, 28, 24, 3, '#3d4d5c'); p.box(x + w - 42, y - 3, 20, 13, 1, '#8fd0c8', 1); p.box(x + w - 14, y - 16, 6, 40, 2, '#8c8f94', 1.4); p.round(x + w - 11, y - 18, 8, t.variant ? '#57b04a' : '#c9473a', 1.8);
  },
  offer(p, t) {
    const [x, y, w, h] = px(t);
    if (t.variant % 2) {
      // A pyramid of tins
      const c = GOODS[t.variant * 2]!;
      p.box(x + 4, y + 10, 92, 38, 3, '#55514b');
      for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) { const tx = x + 14 + row * 7 + i * 14.4, ty = y + 34 - row * 13; p.box(tx - 6.5, ty - 9, 13, 16, 2, c, 1.3); p.rect(tx - 5.5, ty - 4, 11, 5, '#efe9d8'); p.round(tx, ty - 9, 6, '#c9ccd0', 1.1, 0.5); }
      return;
    }
    block(p, x, y, w, h, '#8a5d32', '#4f331c', 2, 3);
    for (const [i, c] of ['#d8402f', '#e89a2a', '#7fae3a', '#e6cf45'].entries()) {
      const bw = (w - 10) / 4 - 3, bx = x + 6 + i * (bw + 3);
      p.box(bx, y + 4, bw, h - 16, 2, '#5c3c20', 1.2);
      for (let k = 0; k < 9; k++) p.round(bx + 4.5 + ((k % 3) * (bw - 9)) / 2, y + 9 + Math.floor(k / 3) * 9, 4.6, c, 1.1);
    }
  },
  wall(p, t) {
    const [x, y, w, h] = px(t);
    block(p, x + 4, y, w - 8, h, '#8d8a84', '#4a4844', 14);
    p.rect(x + 9, y - 9, w - 18, h - 12, 'rgba(255,255,255,.08)'); p.rect(x + 7, y + h - 13, w - 14, 7, '#9e3f36');
    lit(p.g, x + 6, y - 13, w - 12, h - 4);
  },
  pallet(p, t) {
    const [x, y, w, h] = px(t), { rng } = p;
    // Cartons on a pallet, higher in the back
    p.box(x + 2, y + 6, w - 4, h - 4, 2, '#4f3a24'); for (let i = 6; i < w - 12; i += 16) p.rect(x + i, y + h - 7, 11, 8, '#8a6a42');
    for (let r = 0; r < t.h * 2; r++) for (let c = 0; c < t.w * 2; c++) {
      const bx = x + 4 + c * ((w - 8) / (t.w * 2)), bw = (w - 8) / (t.w * 2) - 1, by = y - 12 + r * ((h - 4) / (t.h * 2)), bh = (h - 4) / (t.h * 2);
      p.box(bx, by, bw, bh + 6, 2, rng.pick(['#a8814f', '#b58d59', '#977245']), 1.6); p.rect(bx + bw / 2 - 2, by + 1, 4, bh + 3, 'rgba(226,206,160,.45)');
    }
    lit(p.g, x + 4, y - 12, w - 8, h);
  },
};

export const supermarket: Paints = {
  ground, props: standing(DRAW), plan: { ground: '#565859', tall: '#e2b866', low: '#9fc0cc' },
  tip: (p, t, side) => (side ? fallen(p, t, side) : shelf(p, t)),
};
