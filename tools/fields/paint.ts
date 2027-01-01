/**
 * Drafts for issue #209: how each theme is painted, once into two textures like src/render/ground.ts does it today: the ground with all
 * shadows, and what stands on it. The same ink, the same height of the camera (a top, and a front of about 14 units below it), the same light.
 */
import { BORDER } from '../../src/render/ground';
import { COLS, ROWS, TILE, WORLD_H, WORLD_W } from '../../src/sim/map';
import { Rng } from '../../src/sim/rng';
import { FORD, PATH, STORE, TRACK, WATER, type Plan, type Theme, type Thing } from './plan';

type Ctx = CanvasRenderingContext2D;
const INK = 'rgba(8,8,10,.9)';
type Points = readonly (readonly [number, number])[];

class Pen {
  constructor(readonly g: Ctx, readonly rng: Rng) {}
  box(x: number, y: number, w: number, h: number, r: number, fill: string, lw = 2): void {
    const { g } = this;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
    if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
  }
  lit(x: number, y: number, w: number, h: number, much = 1): void {
    const { g } = this, gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, `rgba(255,255,255,${0.2 * much})`); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.28 * much})`);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  rect(x: number, y: number, w: number, h: number, fill: string): void { this.g.fillStyle = fill; this.g.fillRect(x, y, w, h); }
  round(x: number, y: number, r: number, fill: string, lw = 0, flat = 1): void {
    const { g } = this;
    g.beginPath(); g.ellipse(x, y, r, r * flat, 0, 0, 7); g.fillStyle = fill; g.fill();
    if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
  }
  shape(points: Points, fill: string, lw = 2): void {
    const { g } = this;
    g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill();
    if (lw) { g.lineWidth = lw; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); }
  }
  /** A line with ink around it */
  limb(points: Points, width: number, color: string): void {
    const { g } = this;
    g.lineCap = g.lineJoin = 'round';
    for (const [w, c] of [[width + 4, INK], [width, color]] as const) { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
  }
  /** Something with a top and a front */
  block(x: number, y: number, w: number, h: number, top: string, front: string, up = 8, r = 3): void {
    this.box(x + 1, y + 8, w - 2, h - 2, r, front); this.box(x + 1, y - up, w - 2, h - 2, r, top);
  }
  grain(count: number, dark: string, light: string, most = 3): void {
    for (let i = 0; i < count; i++) { const s = this.rng.range(1, most); this.rect(this.rng.range(0, WORLD_W), this.rng.range(0, WORLD_H), s, s, this.rng.next() < 0.5 ? dark : light); }
  }
  stain(x: number, y: number, r: number, rgb: string, much: number): void {
    const { g } = this, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${much})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  stains(count: number, rgb: string, much: number, most = 110): void {
    for (let i = 0; i < count; i++) this.stain(this.rng.range(0, WORLD_W), this.rng.range(0, WORLD_H), this.rng.range(30, most), rgb, this.rng.range(much * 0.4, much));
  }
  tufts(count: number, colors: readonly string[], tall = 7): void {
    const { g, rng } = this;
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H);
      g.strokeStyle = rng.pick(colors); g.lineWidth = rng.range(1.2, 2.2); g.beginPath();
      for (const d of [-3, 0, 3]) { g.moveTo(x + d * 0.5, y); g.lineTo(x + d * 1.3, y - rng.range(tall * 0.5, tall)); }
      g.stroke();
    }
  }
}

const TAU = Math.PI * 2;
const px = (t: Thing): [number, number, number, number] => [t.c * TILE, t.r * TILE, t.w * TILE, t.h * TILE];
const each = (plan: Plan, what: number, f: (x: number, y: number, c: number, r: number) => void): void => plan.flat.forEach((v, i) => { if (v === what) f((i % COLS) * TILE, Math.floor(i / COLS) * TILE, i % COLS, Math.floor(i / COLS)); });

// ── The ground ─────────────────────────────────────────────────────

const GROUND: Record<Theme, (p: Pen, plan: Plan) => void> = {
  graveyard(p, plan) {
    const { rng } = p;
    p.rect(0, 0, WORLD_W, WORLD_H, '#466059');
    p.stains(90, '30,38,52', 0.45, 170); p.stains(50, '120,140,140', 0.16, 150);
    p.tufts(5200, ['rgba(30,48,48,.75)', 'rgba(108,142,128,.5)', 'rgba(70,100,92,.8)']);
    // Gravel with a soft edge
    each(plan, PATH, (x, y) => { for (let i = 0; i < 20; i++) p.round(x + rng.range(-3, 53), y + rng.range(-3, 53), rng.range(7, 15), '#8b8592'); });
    each(plan, PATH, (x, y) => { for (let i = 0; i < 34; i++) p.round(x + rng.range(-4, 54), y + rng.range(-4, 54), rng.range(1.2, 3.2), rng.pick(['rgba(40,38,52,.35)', 'rgba(214,206,220,.35)', 'rgba(110,104,120,.8)'])); });
    // A round place in the middle
    const [mx, my] = [WORLD_W / 2, WORLD_H / 2];
    for (const [r, color] of [[165, '#6d6876'], [150, '#98919f'], [62, '#6d6876'], [52, '#98919f']] as const) p.round(mx, my, r, color, 2);
    p.g.strokeStyle = 'rgba(30,28,40,.5)'; p.g.lineWidth = 2;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; p.g.beginPath(); p.g.moveTo(mx + Math.cos(a) * 62, my + Math.sin(a) * 62); p.g.lineTo(mx + Math.cos(a) * 150, my + Math.sin(a) * 150); p.g.stroke(); }
    // A mound in front of every stone that has no open grave
    const open = new Set(plan.things.filter((t) => t.kind === 'grave').map((t) => `${t.c},${t.r - 1}`));
    for (const t of plan.things) if (t.kind === 'stone' && !open.has(`${t.c},${t.r}`)) {
      const [x, y] = px(t);
      p.box(x + 8, y + 42, 34, 50, 9, '#57504f', 1.4); p.box(x + 12, y + 45, 26, 42, 8, '#675e5a', 0);
      for (let i = 0; i < 9; i++) p.round(x + rng.range(13, 37), y + rng.range(50, 86), rng.range(1.5, 3), rng.pick(['#4a4344', '#7c7069']));
      if (t.v % 4 === 0) for (let i = 0; i < 4; i++) { const fx = x + rng.range(16, 34), fy = y + rng.range(52, 66); p.round(fx, fy, 3.6, rng.pick(['#d9546a', '#e8e2ea', '#e0b04a']), 1); }
    }
    // Leaves
    for (let i = 0; i < 420; i++) { const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H); p.g.fillStyle = rng.pick(['#9a6a3c', '#7d4a34', '#a98544']); p.g.beginPath(); p.g.ellipse(x, y, 4, 2, rng.range(0, 3), 0, 7); p.g.fill(); }
  },

  supermarket(p, plan) {
    const { rng } = p, side = TILE;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const store = plan.flat[r * COLS + c] === STORE, v = rng.range(-4, 4), base = store ? [116, 112, 108] : (c + r) % 2 ? [232, 210, 162] : [200, 178, 134];
      p.rect(c * side, r * side, side, side, `rgb(${base.map((k) => Math.round(k + v)).join()})`);
      if (!store) { p.rect(c * side, r * side, side, 1.5, 'rgba(60,50,40,.35)'); p.rect(c * side, r * side, 1.5, side, 'rgba(60,50,40,.35)'); p.rect(c * side + 4, r * side + 4, 16, 2, 'rgba(255,255,255,.14)'); }
    }
    // The way along the middle, and lines on the floor of the store room
    for (const y of [13.5 * TILE, 18.5 * TILE - 8]) { p.rect(0, y, WORLD_W, 8, 'rgba(178,52,44,.55)'); }
    each(plan, STORE, (x, y, c, r) => { p.rect(x, y, TILE, TILE, '#77736f'); if (r % 5 === 0) for (let i = 0; i < 2; i++) p.rect(x + i * 25, y, 14, 5, 'rgba(226,190,88,.6)'); void c; });
    // Mats in front of the tills
    for (const t of plan.things) if (t.kind === 'till') { const [x, y, w] = px(t); p.box(x + 10, y + TILE + 14, w - 20, 60, 4, 'rgba(70,92,112,.5)', 0); }
    p.grain(9000, 'rgba(50,40,30,.16)', 'rgba(255,255,255,.1)'); p.stains(40, '60,44,30', 0.24, 90);
    // Paper, tins and what ran out of a bottle
    for (let i = 0; i < 110; i++) {
      const x = rng.range(20, WORLD_W - 20), y = rng.range(20, WORLD_H - 20);
      p.g.save(); p.g.translate(x, y); p.g.rotate(rng.range(0, 6)); p.box(-6, -4, 12, 8, 1, rng.pick(['#e9e4d6', '#d9d2be', '#c7523f', '#3f7fa8', '#e0b03e']), 1); p.g.restore();
    }
    for (let i = 0; i < 9; i++) { const x = rng.range(100, WORLD_W - 100), y = rng.range(100, WORLD_H - 100), c = rng.pick(['rgba(240,240,236,.5)', 'rgba(150,60,40,.4)']); for (let k = 0; k < 7; k++) p.round(x + rng.range(-26, 26), y + rng.range(-16, 16), rng.range(8, 20), c, 0, 0.7); }
  },

  underground(p, plan) {
    const { rng, g } = p, half = TILE / 2;
    for (let y = 0; y < WORLD_H; y += half) for (let x = 0; x < WORLD_W; x += half) { const v = 124 + rng.range(-7, 7); p.rect(x, y, half, half, `rgb(${(v + 6) | 0},${(v + 6) | 0},${(v - 8) | 0})`); p.rect(x, y, half, 1, 'rgba(0,0,0,.3)'); p.rect(x, y, 1, half, 'rgba(0,0,0,.3)'); }
    // A line of colour through the station
    for (const y of [5 * TILE, 26 * TILE]) { p.rect(0, y, WORLD_W, 10, 'rgba(46,140,150,.5)'); }
    const rows = [...new Set([...plan.flat.keys()].filter((i) => plan.flat[i] === TRACK).map((i) => Math.floor(i / COLS)))].sort((a, b) => a - b), tops = rows.filter((r) => !rows.includes(r - 1));
    for (const r of tops) {
      const y = r * TILE, h = 3 * TILE;
      p.rect(0, y, WORLD_W, h, '#1d1c20');
      for (let i = 0; i < 2600; i++) p.round(rng.range(0, WORLD_W), rng.range(y + 4, y + h - 4), rng.range(1.5, 4), rng.pick(['#302d31', '#3b3638', '#141316']));
      for (let x = 6; x < WORLD_W; x += 34) { p.box(x, y + 26, 13, h - 50, 2, '#4a3a2e', 1.4); }
      for (const ry of [y + 44, y + h - 54]) { p.rect(0, ry - 2, WORLD_W, 12, 'rgba(0,0,0,.6)'); p.rect(0, ry, WORLD_W, 7, '#8b8f98'); p.rect(0, ry + 1, WORLD_W, 2, '#d3d8e0'); }
      // The edge of the platform, with its front at the far side
      p.rect(0, y - 2, WORLD_W, 16, '#121215');
      for (const [ey, d] of [[y - 16, 1], [y + h + 2, -1]] as const) { p.rect(0, ey, WORLD_W, 14, '#d0a62c'); for (let x = 0; x < WORLD_W; x += 12) p.round(x + 6, ey + 7, 2.2, 'rgba(70,50,0,.55)'); p.rect(0, ey + (d > 0 ? 14 : -3), WORLD_W, 3, INK); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y + 14, WORLD_W, 9);
    }
    // Planks where one gets across
    each(plan, FORD, (x, y, c, r) => {
      for (let i = 0; i < 2; i++) { p.box(x + 1, y + i * 25 + 1, TILE - 2, 23, 2, rng.pick(['#8d8a86', '#827f7c', '#979490']), 1.4); }
      if (plan.flat[r * COLS + c - 1] !== FORD) for (let i = 0; i < 4; i++) p.rect(x, y + i * 12.5, 7, 7, '#d0a62c');
      if (plan.flat[r * COLS + c + 1] !== FORD) for (let i = 0; i < 4; i++) p.rect(x + TILE - 7, y + i * 12.5, 7, 7, '#d0a62c');
    });
    p.grain(9000, 'rgba(0,0,0,.18)', 'rgba(255,255,255,.07)'); p.stains(60, '8,8,12', 0.4, 120);
    for (let i = 0; i < 60; i++) { p.g.save(); p.g.translate(rng.range(0, WORLD_W), rng.range(0, WORLD_H)); p.g.rotate(rng.range(0, 6)); p.box(-8, -5, 16, 10, 1, rng.pick(['#b9b6ac', '#cfc9b8']), 0.8); p.rect(-6, -2, 11, 1, 'rgba(0,0,0,.4)'); p.g.restore(); }
  },

  forest(p, plan) {
    const { rng, g } = p;
    p.rect(0, 0, WORLD_W, WORLD_H, '#85794a');
    p.stains(60, '60,44,22', 0.4, 190); p.stains(90, '84,112,44', 0.5, 200);
    // Moss under and around the trees
    for (const t of plan.things) if (t.kind === 'tree') for (let i = 0; i < 16; i++) p.round(t.c * TILE + 25 + rng.range(-85, 85), t.r * TILE + 25 + rng.range(-75, 85), rng.range(12, 30), rng.pick(['rgba(70,88,40,.35)', 'rgba(56,76,36,.35)', 'rgba(92,104,48,.25)']));
    for (let i = 0; i < 9000; i++) { const x = rng.range(0, WORLD_W), y = rng.range(0, WORLD_H), a = rng.range(0, 3); g.strokeStyle = rng.pick(['rgba(50,36,20,.55)', 'rgba(170,132,74,.5)', 'rgba(140,84,40,.5)']); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); }
    // The creek in one sweep: its bank, the water, the light on it
    const line: [number, number][] = [];
    for (let r = 0; r < ROWS; r++) { const wet = Array.from({ length: COLS }, (_, c) => c).filter((c) => plan.flat[r * COLS + c]! >= WATER); line.push([((wet[0]! + wet[wet.length - 1]! + 1) / 2) * TILE, (r + 0.5) * TILE]); }
    const soft = line.map(([, y], r) => [[-2, -1, 0, 1, 2].reduce((sum, d) => sum + line[Math.min(ROWS - 1, Math.max(0, r + d))]![0], 0) / 5, y] as const);
    const stream = (width: number, color: string, shift = 0): void => {
      g.beginPath(); g.moveTo(soft[0]![0] + shift, -60);
      soft.forEach(([x, y], i) => { const n = soft[i + 1] ?? [x, y + 90]; g.quadraticCurveTo(x + shift, y, (x + n[0]!) / 2 + shift, (y + n[1]!) / 2); });
      g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = color; g.stroke();
    };
    for (const [w, color] of [[226, INK], [222, '#a58d58'], [196, '#22404e'], [188, '#2f6f8e'], [150, '#3a84a4'], [90, '#4794b2']] as const) stream(w, color);
    for (let i = 0; i < 230; i++) { const [cx, cy] = rng.pick(soft), wx = cx + rng.range(-84, 66), wy = cy + rng.range(-25, 25); g.strokeStyle = 'rgba(200,236,244,.55)'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 8, wy + 5, wx + 18, wy); g.stroke(); }
    soft.forEach(([cx, cy], r) => {
      if (!Array.from({ length: COLS }, (_, c) => plan.flat[r * COLS + c]).includes(FORD)) return;
      for (const dy of [-13, 12]) for (let k = 0; k < 8; k++) { const sx = cx - 91 + k * 26 + rng.range(-4, 4), sy = cy + dy + rng.range(-3, 3), q = rng.range(9, 13); p.round(sx, sy + 3, q, '#4d4a44', 2, 0.85); p.round(sx, sy, q - 1, rng.pick(['#bdb5a0', '#a8a08d', '#cbc3ae']), 0, 0.8); }
    });
    for (let i = 0; i < 260; i++) { const x = rng.range(20, WORLD_W - 20), y = rng.range(20, WORLD_H - 20); if ((plan.flat[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)] ?? 0) >= WATER) continue; if (i % 3) { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.5; g.strokeStyle = k % 2 ? '#6d8a3c' : '#577530'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 12, x + Math.cos(a) * 17, y + Math.sin(a) * 10); g.stroke(); } } else { p.round(x, y + 3, 2.2, '#e6dcc2', 1); p.round(x, y, 4.6, rng.pick(['#c8432f', '#b98a4a']), 1.2, 0.7); } }
  },
};

// ── What stands on it ──────────────────────────────────────────────

const GOODS = ['#c9473a', '#e0a92e', '#3c86ab', '#5d9a4c', '#d8d3c4', '#a3568c', '#d9743a'];

/** Goods along both sides of a shelf that lies or stands in this box */
function goods(p: Pen, x: number, y: number, w: number, h: number, seed: number): void {
  const rng = new Rng(seed * 31 + 7), across = w > h, long = across ? w : h, deep = (across ? h : w) / 2;
  for (const side of [0, 1]) for (let at = 0; at < long - 6;) {
    const color = rng.pick(GOODS), many = rng.int(2, 5), size = rng.pick([9, 11, 13]);
    for (let k = 0; k < many && at < long - 6; k++, at += size) {
      if (rng.next() < 0.14) continue;
      const s = Math.min(size, long - at) - 1.5;
      if (across) p.box(x + at, y + side * deep + 1, s, deep - 3, 1.5, color, 1); else p.box(x + side * deep + 1, y + at, deep - 3, s, 1.5, color, 1);
    }
  }
}

const TREES = [['#2f5530', '#3f6d38', '#58883f'], ['#3b5a26', '#50762f', '#6c9238'], ['#26493a', '#336049', '#467a55']] as const;

const DRAW: Record<string, (p: Pen, t: Thing) => void> = {
  // ── Graveyard
  stone(p, t) {
    const [x, y] = px(t), c = ['#a8a9b4', '#93959f', '#b4afa8'][t.v % 3]!, dark = '#54555f';
    switch (t.v % 5) {
      case 0: case 1: // Round
        for (const [dy, color] of [[8, dark], [0, c]] as const) { p.g.beginPath(); p.g.roundRect(x + 9, y + 4 + dy, 32, 30, [15, 15, 3, 3]); p.g.fillStyle = color; p.g.fill(); p.g.lineWidth = 2; p.g.strokeStyle = INK; p.g.stroke(); }
        p.rect(x + 17, y + 15, 16, 2.4, 'rgba(0,0,0,.4)'); p.rect(x + 19, y + 21, 12, 2.4, 'rgba(0,0,0,.4)'); break;
      case 2: // Cross
        p.box(x + 12, y + 34, 26, 11, 3, dark); p.box(x + 19, y + 2, 12, 38, 2, c); p.box(x + 9, y + 11, 32, 11, 2, c); p.rect(x + 20.2, y + 9, 9.6, 15, c); break;
      case 3: // Slab with a broken corner
        p.shape([[x + 9, y + 18], [x + 18, y + 9], [x + 26, y + 14], [x + 41, y + 8], [x + 41, y + 43], [x + 9, y + 43]], dark); p.shape([[x + 9, y + 12], [x + 18, y + 3], [x + 26, y + 9], [x + 41, y + 2], [x + 41, y + 35], [x + 9, y + 35]], c);
        p.rect(x + 16, y + 20, 18, 2.4, 'rgba(0,0,0,.4)'); break;
      default: // Obelisk
        p.box(x + 9, y + 24, 32, 20, 3, dark); p.box(x + 9, y + 18, 32, 18, 3, c); p.shape([[x + 17, y + 28], [x + 19, y - 8], [x + 25, y - 15], [x + 31, y - 8], [x + 33, y + 28]], '#c4c3cc');
    }
    p.lit(x + 10, y + 5, 30, 28, 0.7);
    if (t.v % 3 === 0) for (let i = 0; i < 5; i++) p.round(x + 12 + i * 5, y + 41 + (i % 2) * 2, 4, '#4d6a4a');
  },
  grave(p, t) {
    const [x, y] = px(t);
    for (let i = 0; i < 9; i++) p.round(x + 46 + (i % 2) * 5, y + i * 5 + 4, 8, i % 2 ? '#6b5a4b' : '#7b6857', 1.4);
    p.box(x + 5, y - 2, 38, 52, 5, '#4b3d35'); p.box(x + 9, y + 6, 30, 42, 3, '#0c0a10', 0); p.rect(x + 9, y + 6, 30, 8, '#2c2322');
    for (const [dx, dy] of [[17, 38], [30, 34]] as const) { p.limb([[x + dx, y + dy + 8], [x + dx + 1, y + dy - 4]], 4, '#a3bd78'); }
  },
  fence(p, t) {
    const [x, y, w] = px(t);
    for (const fy of [y + 14, y + 32]) p.limb([[x + 3, fy], [x + w - 3, fy]], 2.5, '#3c3f4c');
    for (let i = 0; i <= 12; i++) { const fx = x + 4 + i * ((w - 8) / 12); if ((t.v + i) % 9 === 0) continue; p.limb([[fx, y + 42], [fx, y + 4]], 2, '#4b4f5e'); p.shape([[fx - 4, y + 5], [fx, y - 5], [fx + 4, y + 5]], '#5c6072', 1.4); }
  },
  deadtree(p, t) {
    const x = t.c * TILE + 25, y = t.r * TILE + 25, rng = new Rng(t.v + 3), bark = '#6a5750';
    p.round(x, y + 10, 20, '#3e322f', 2, 0.8);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + rng.range(-0.3, 0.3), l = rng.range(40, 58), bx = x + Math.cos(a) * l * 0.55, by = y - 8 + Math.sin(a) * l * 0.5;
      for (const d of [-0.5, 0.45]) p.limb([[bx, by], [bx + Math.cos(a + d) * l * 0.45, by + Math.sin(a + d) * l * 0.4]], 3, bark);
      p.limb([[x, y - 4], [bx, by]], 7, bark);
    }
    p.round(x, y - 4, 13, '#7d675d', 2); p.round(x - 3, y - 7, 5, '#937b6f');
  },
  crypt(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x, y, w, h, '#8b8b98', '#4c4c58', 20, 2);
    // A roof of slate with a ridge, and a door in the front
    p.box(x - 5, y - 30, w + 10, h - 12, 3, '#4f5468'); p.rect(x - 4, y - 30 + (h - 12) / 2, w + 8, (h - 12) / 2 - 1, 'rgba(0,0,0,.25)');
    for (let r = 0; r < 7; r++) for (let i = 0; i < 11; i++) p.rect(x - 2 + i * ((w + 4) / 11) + (r % 2) * 8, y - 26 + r * ((h - 22) / 7), 1.6, (h - 22) / 7, 'rgba(0,0,0,.3)');
    for (let r = 1; r < 7; r++) p.rect(x - 4, y - 29 + r * ((h - 16) / 7), w + 8, 1.6, 'rgba(0,0,0,.35)');
    p.box(x - 5, y - 30 + (h - 12) / 2 - 5, w + 10, 9, 2, '#6c7188');
    p.box(x + w / 2 - 18, y + h - 38, 36, 42, 4, '#2a2830'); p.box(x + w / 2 - 14, y + h - 32, 13, 34, 1, '#5f6f5c', 1.4); p.box(x + w / 2 + 1, y + h - 32, 13, 34, 1, '#5f6f5c', 1.4);
    for (const s of [14, w - 26]) p.box(x + s, y + h - 42, 12, 46, 2, '#a7a7b4');
    p.g.save(); p.g.translate(x + w / 2, y + 6); p.box(-4, -18, 8, 32, 1, '#c9c8d2'); p.box(-13, -10, 26, 8, 1, '#c9c8d2'); p.rect(-3, -12, 6, 12, '#c9c8d2'); p.g.restore();
    p.lit(x - 4, y - 29, w + 8, h - 14);
  },
  // ── Supermarket
  shelf(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x, y, w, h, '#d9d5c8', '#5a5650', 12, 2);
    goods(p, x + 5, y - 7, w - 10, h - 12, t.v);
    if (w > h) p.box(x + 3, y + h / 2 - 11, w - 6, 5, 1, '#efece2', 1); else p.box(x + w / 2 - 2.5, y - 9, 5, h - 6, 1, '#efece2', 1);
    // The front of the shelf shows its goods as well
    if (w > h) for (let i = 0; i < w - 14; i += 12) p.rect(x + 6 + i, y + h - 11, 9, 11, GOODS[(t.v + i) % 7]!); else p.box(x + 5, y + h - 11, w - 10, 13, 1, ['#b8352c', '#2f6f93', '#3f7d3c'][t.v % 3]!, 1.4);
    p.lit(x + 2, y - 11, w - 4, h - 4, 0.6);
  },
  fallen(p, t) {
    const [x, y, w, h] = px(t), rng = new Rng(t.v);
    p.g.save(); p.g.translate(x + w / 2, y + h / 2); p.g.rotate(w > h ? 0.035 : -0.035);
    const [hw, hh] = [w / 2 - 8, h / 2 - 12];
    p.box(-hw, -hh + 10, hw * 2, hh * 2, 3, '#4b4742'); p.box(-hw, -hh, hw * 2, hh * 2, 3, '#bdb8a9');
    const long = Math.max(hw, hh) * 2;
    for (let i = 12; i < long - 8; i += 46) { if (w > h) p.box(-hw + i, -hh + 5, 38, hh * 2 - 10, 1, '#7c776c', 1.2); else p.box(-hw + 5, -hh + i, hw * 2 - 10, 38, 1, '#7c776c', 1.2); }
    p.lit(-hw, -hh, hw * 2, hh * 2); p.g.restore();
    for (let i = 0; i < 70; i++) { const s = rng.range(6, 12); p.g.save(); p.g.translate(x + rng.range(-16, w + 16), y + (w > h ? rng.pick([rng.range(-12, 12), rng.range(h - 18, h + 22)]) : rng.range(-10, h + 16))); if (w <= h) p.g.translate(rng.pick([-4, 4]) * rng.range(0, 3), 0); p.g.rotate(rng.range(0, 6)); p.box(-s / 2, -s / 2, s, s * 0.8, 1.5, rng.pick(GOODS), 1.2); p.g.restore(); }
  },
  freezer(p, t) {
    const [x, y, w, h] = px(t), across = w > h, long = across ? w : h;
    p.block(x + 2, y, w - 4, h, '#e6ecee', '#7f8f98', 2, 5);
    for (let i = 7; i < long - 20; i += 46) {
      const l = Math.min(42, long - i - 8), [bx, by, bw, bh] = across ? [x + i, y + 5, l, h - 16] : [x + 8, y + i - 1, w - 16, l];
      p.box(bx, by, bw, bh, 3, '#4f9dbd', 1.4); p.rect(bx + 4, by + 4, bw * 0.36, bh - 8, ['#dff3f8', '#e9a04a', '#9ec96a'][(t.v + i) % 3]!); p.rect(bx + bw * 0.5, by + 5, bw * 0.34, bh - 12, ['#c9473a', '#dff3f8', '#e0d36a'][(t.v + i) % 3]!);
      p.shape([[bx + 3, by + bh - 4], [bx + bw * 0.5, by + 3], [bx + bw * 0.72, by + 3], [bx + bw * 0.25, by + bh - 4]], 'rgba(255,255,255,.3)', 0);
    }
  },
  till(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x, y + 2, w, h - 4, '#c9c4b6', '#55514b', 3, 4); p.box(x + 8, y + 6, w - 62, h - 22, 2, '#26282c', 1.4);
    for (let i = 0; i < 6; i++) p.rect(x + 14 + i * 14, y + 7, 1.6, h - 24, 'rgba(255,255,255,.14)');
    for (let i = 0; i < 3; i++) p.box(x + 16 + i * 24, y + 11 + (i % 2) * 7, 12, 10, 1.5, GOODS[(t.v + i) % 7]!, 1.2);
    p.box(x + w - 46, y - 6, 28, 24, 3, '#3d4d5c'); p.box(x + w - 42, y - 3, 20, 13, 1, '#8fd0c8', 1); p.box(x + w - 14, y - 16, 6, 40, 2, '#8c8f94', 1.4); p.round(x + w - 11, y - 18, 8, t.v % 3 ? '#57b04a' : '#c9473a', 1.8);
  },
  fruit(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x, y, w, h, '#8a5d32', '#4f331c', 2, 3);
    ['#d8402f', '#e89a2a', '#7fae3a', '#e6cf45'].forEach((c, i) => { const bx = x + 6 + i * ((w - 10) / 4), bw = (w - 10) / 4 - 3; p.box(bx, y + 4, bw, h - 16, 2, '#5c3c20', 1.2); for (let k = 0; k < 9; k++) p.round(bx + 4.5 + (k % 3) * (bw - 9) / 2, y + 9 + Math.floor(k / 3) * 9, 4.6, GOODS.includes(c) ? c : c, 1.1); });
  },
  tins(p, t) {
    const [x, y] = px(t), c = GOODS[t.v % 7]!;
    p.box(x + 4, y + 10, 92, 38, 3, '#55514b');
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) { const tx = x + 14 + row * 7 + i * 14.4, ty = y + 34 - row * 13; p.box(tx - 6.5, ty - 9, 13, 16, 2, c, 1.3); p.rect(tx - 5.5, ty - 4, 11, 5, '#efe9d8'); p.round(tx, ty - 9, 6, '#c9ccd0', 1.1, 0.5); }
  },
  wall(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x, y, w, h, '#b9b3a4', '#5c574e', 20, 1); p.box(x + 8, y - 13, w - 16, h - 16, 1, '#cfc9ba', 1.2); p.lit(x + 2, y - 19, w - 4, h - 4, 0.7);
    for (let i = 0; i < 4; i++) p.rect(x + 3 + i * 12, y + h - 12, 6, 16, '#d0a62c');
  },
  pallet(p, t) {
    const [x, y, w, h] = px(t);
    for (let i = 0; i < Math.ceil(w / 17); i++) p.box(x + 2 + i * 17, y + 10, 14, h - 6, 1, '#6e4c2b', 1.4);
    for (let c = 0; c < t.w; c++) for (let r = 0; r < t.h; r++) { const k = (t.v + c * 3 + r) % 3, bx = x + c * 50, by = y + r * 50 - 10 - (k === 0 ? 8 : 0); p.box(bx + 3, by + 14, 44, 40, 2, '#6f5233'); p.box(bx + 3, by + 2, 44, 42, 2, ['#c29661', '#b58654', '#cfa674'][k]!); p.rect(bx + 21, by + 3, 8, 40, 'rgba(240,226,190,.55)'); p.lit(bx + 4, by + 3, 42, 40); }
  },
  // ── Underground
  barrier(p, t) {
    const [x, y, w] = px(t);
    p.box(x + 1, y + 19, w - 2, 22, 2, '#3b4148'); p.box(x + 1, y + 8, w - 2, 14, 2, '#aab4bc');
    for (let i = 0; i < t.w; i++) { p.box(x + i * 50 + 6, y + 24, 38, 12, 1, '#5f9aa6', 1.2); p.rect(x + i * 50 + 10, y + 26, 12, 8, 'rgba(255,255,255,.3)'); }
    for (const ex of [x + 1, x + w - 11]) { p.box(ex, y + 4, 10, 38, 2, '#d0a62c', 1.6); p.rect(ex + 2, y + 12, 6, 5, '#222'); p.rect(ex + 2, y + 24, 6, 5, '#222'); }
  },
  pillar(p, t) {
    const [x, y] = px(t);
    p.block(x + 2, y, 46, 50, '#a9bcbb', '#3d5254', 20, 5); p.box(x + 9, y - 14, 32, 34, 3, '#c6d6d3', 1.4);
    for (let i = 0; i < 4; i++) p.rect(x + 4, y + 33 + i * 6, 42, 1.3, 'rgba(0,0,0,.35)'); p.box(x + 4, y + 36, 42, 9, 0, '#2e8c96', 1); p.lit(x + 4, y - 18, 42, 46);
  },
  stairs(p, t) {
    const [x, y, w, h] = px(t), flip = t.v % 2;
    p.box(x + 1, y + 8, w - 2, h - 4, 3, '#2b3036'); p.box(x + 1, y - 10, w - 2, h + 4, 3, '#8fa0a5');
    p.box(x + 14, y + 4, w - 28, h - 24, 1, '#16181c', 1.6);
    const steps = 12, sw = (w - 32) / steps;
    for (let i = 0; i < steps; i++) { const k = flip ? i : steps - 1 - i, v = 24 + k * 19; p.rect(x + 16 + i * sw, y + 6, sw - 1.5, h - 28, `rgb(${v},${v},${v})`); p.rect(x + 16 + i * sw, y + 6, 2, h - 28, 'rgba(208,166,44,.55)'); }
    p.box(x + w / 2 - 34, y - 20, 68, 20, 3, '#1f5f8e'); p.g.fillStyle = '#fff'; p.g.font = '700 14px Gabarito, sans-serif'; p.g.textAlign = 'center'; p.g.textBaseline = 'middle'; p.g.fillText('U', x + w / 2 - 20, y - 9); p.shape([[x + w / 2 + 2, y - 7], [x + w / 2 + 11, y - 16], [x + w / 2 + 20, y - 7]], '#fff', 0);
  },
  kiosk(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x, y, w, h, '#b5563c', '#4a2a22', 18, 4);
    for (let i = 0; i < 8; i++) p.rect(x + 3 + i * ((w - 6) / 8), y + h - 42, (w - 6) / 8, 20, i % 2 ? '#e9e2d0' : '#c23f33'); p.box(x + 2, y + h - 43, w - 4, 21, 2, 'rgba(0,0,0,0)', 1.8);
    p.box(x + 14, y + h - 20, w - 28, 22, 2, '#ffd98a', 1.6); for (let i = 0; i < 6; i++) p.box(x + 20 + i * 19, y + h - 15, 12, 15, 1, GOODS[(t.v + i) % 7]!, 1);
    p.box(x + 30, y - 8, 40, 24, 2, '#7a8084', 1.6); p.lit(x + 2, y - 17, w - 4, h - 4);
  },
  bench(p, t) {
    const [x, y, w] = px(t);
    for (const dx of [10, w - 18]) p.box(x + dx, y + 26, 8, 16, 1, '#23262a', 1.4);
    p.box(x + 3, y + 6, w - 6, 12, 3, '#8d5d34'); p.box(x + 3, y + 20, w - 6, 15, 3, '#b27a44'); p.rect(x + 6, y + 26, w - 12, 1.6, 'rgba(0,0,0,.35)');
  },
  machine(p, t) {
    const [x, y, w, h] = px(t);
    p.block(x + 4, y, w - 8, h, '#8c2f35', '#3a1518', 6, 3); p.box(x + 12, y + 16, w - 44, 32, 2, '#9fd8e6', 1.5); for (let i = 0; i < 8; i++) p.rect(x + 16 + (i % 4) * 12, y + 20 + Math.floor(i / 4) * 13, 8, 10, GOODS[(t.v + i) % 7]!); p.box(x + w - 27, y + 18, 15, 26, 1, '#23262a', 1.2);
  },
  // ── Forest
  tree(p, t) {
    const rng = new Rng(t.v * 13 + 5), x = t.c * TILE + 25 + rng.range(-4, 4), y = t.r * TILE + 18 + rng.range(-4, 2), c = TREES[t.v % 7 < 4 ? 0 : t.v % 7 < 6 ? 1 : 2]!;
    p.limb([[x, y + 34], [x, y + 20]], 11, '#5b4028');
    const crown = (r: number, n: number, deep: number, cx: number, cy: number, color: string, lw: number): void => {
      p.g.beginPath();
      for (let k = 0; k <= n; k++) { const a = (k / n) * TAU, b = ((k - 0.5) / n) * TAU, q = r * (1 + deep), ox = cx + Math.cos(b) * q * 1.12, oy = cy + Math.sin(b) * q * 1.12; if (k) p.g.quadraticCurveTo(ox, oy, cx + Math.cos(a) * r, cy + Math.sin(a) * r); else p.g.moveTo(cx + r, cy); }
      p.g.fillStyle = color; p.g.fill(); if (lw) { p.g.lineWidth = lw; p.g.lineJoin = 'round'; p.g.strokeStyle = INK; p.g.stroke(); }
    };
    if (t.v % 7 >= 6) { for (const [r, k] of [[40, 0], [29, 1], [17, 2]] as const) { const pts: [number, number][] = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU + k, q = i % 2 ? r * 0.72 : r; return [x + Math.cos(a) * q, y - k * 6 + Math.sin(a) * q]; }); p.shape(pts, c[k]!, k ? 1.4 : 2.2); } return; }
    crown(36 + rng.range(0, 5), 9, 0.14, x, y, c[0], 2.4); crown(26, 8, 0.16, x - 4, y - 6, c[1], 0); crown(13, 6, 0.2, x - 9, y - 12, c[2], 0);
    for (let i = 0; i < 7; i++) p.round(x + rng.range(-24, 24), y + rng.range(-22, 22), rng.range(2, 4), rng.pick([c[2], c[0]]));
  },
  hut(p, t) {
    const [x, y, w, h] = px(t);
    p.box(x + 1, y + 8, w - 2, h - 2, 2, '#4a3220'); for (let i = 0; i < 3; i++) p.box(x + 1, y + h - 30 + i * 12, w - 2, 12, 5, i % 2 ? '#7d5836' : '#8d6640', 1.4);
    p.box(x + w / 2 - 15, y + h - 32, 30, 38, 2, '#3b2617'); p.round(x + w / 2 + 8, y + h - 12, 2.4, '#e0b04a');
    const top = y - 26, rh = h - 6;
    p.box(x - 7, top, w + 14, rh, 3, '#7a3f2c');
    for (let r = 0; r < 8; r++) { p.rect(x - 6, top + 2 + r * (rh / 8), w + 12, 2, 'rgba(0,0,0,.35)'); for (let i = 0; i < 12; i++) p.rect(x - 4 + i * ((w + 8) / 12) + (r % 2) * 7, top + 3 + r * (rh / 8), 1.6, rh / 8 - 2, 'rgba(0,0,0,.28)'); }
    p.rect(x - 6, top + rh / 2, w + 12, rh / 2 - 2, 'rgba(0,0,0,.22)'); p.box(x - 7, top + rh / 2 - 5, w + 14, 9, 2, '#99543b'); p.box(x + w - 44, top + 8, 22, 24, 2, '#8a8378'); p.box(x + w - 39, top + 12, 12, 12, 1, '#1a1715', 1.2);
    p.lit(x - 6, top, w + 12, rh, 0.8);
  },
  log(p, t) {
    const [x, y, w, h] = px(t), across = w > h, a: [number, number] = across ? [x + 18, y + 24] : [x + 25, y + 16], b: [number, number] = across ? [x + w - 18, y + 24] : [x + 25, y + h - 18];
    p.limb([[a[0], a[1] + 7], [b[0], b[1] + 7]], 28, '#3f2b1a'); p.limb([a, b], 28, '#7a5632'); p.g.globalAlpha = 0.5; for (const d of [-6, 3]) { p.g.beginPath(); p.g.moveTo(a[0] + (across ? 0 : d), a[1] + (across ? d : 0)); p.g.lineTo(b[0] + (across ? 0 : d), b[1] + (across ? d : 0)); p.g.lineWidth = 2; p.g.strokeStyle = '#3f2b1a'; p.g.stroke(); } p.g.globalAlpha = 1;
    p.round(b[0], b[1], 12, '#d2ab74', 1.6); p.round(b[0], b[1], 7, '#b98d55'); p.round(b[0], b[1], 3, '#8f673a'); for (let i = 0; i < 5; i++) p.round(a[0] + (across ? i * 12 : -8), a[1] + (across ? -9 : i * 12), 6, '#6f8a3e');
  },
  rock(p, t) {
    const [x, y, w, h] = px(t), rng = new Rng(t.v), n = 9, ring = (k: number, dy: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, q = k * (0.88 + ((t.v * (i + 3)) % 13) / 80); return [x + w / 2 + Math.cos(a) * (w / 2) * q, y + h / 2 + dy + Math.sin(a) * (h / 2) * q]; });
    p.shape(ring(0.98, 7), '#45423e'); p.shape(ring(0.96, -2), '#8c877c'); p.shape(ring(0.6, -8), '#a8a294', 0); for (let i = 0; i < 6; i++) p.round(x + w / 2 + rng.range(-w / 3, w / 3), y + 14 + rng.range(-3, 6), 5, '#6f8a3e');
  },
};

/** What is around the field instead of the striped fence */
const EDGE: Record<Theme, readonly [out: string, a: string, b: string, step: number]> = {
  graveyard: ['#1c2129', '#4b4f5e', '#1a1c24', 12], supermarket: ['#4a443b', '#b9b3a4', '#8d3a33', 100], underground: ['#111316', '#2e8c96', '#d3d8d4', 50], forest: ['#1f2a17', '#5b4028', '#3a2a1a', 25],
};

function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** Flat things have no shadow, and low ones a short one */
function shadow(p: Pen, t: Thing): void {
  if (t.kind === 'grave') return;
  const [x, y, w, h] = px(t), d = t.low ? 13 : 28;
  if (t.kind === 'tree') { p.round(x + 25 + 22, y + 25 + 24, 42, 'rgba(0,0,0,.32)', 0, 0.9); return; }
  if (t.kind === 'deadtree') { p.g.strokeStyle = 'rgba(0,0,0,.3)'; p.g.lineWidth = 9; p.g.lineCap = 'round'; for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; p.g.beginPath(); p.g.moveTo(x + 42, y + 44); p.g.lineTo(x + 42 + Math.cos(a) * 46, y + 44 + Math.sin(a) * 38); p.g.stroke(); } return; }
  const i = t.kind === 'stone' ? 9 : 0;
  p.shape([[x + i, y + h], [x + i + d, y + h + d], [x + w - i + d, y + h + d], [x + w - i + d, y + d], [x + w - i, y], [x + w - i, y + h]], 'rgba(0,0,0,.32)', 0);
}

export function paintGround(plan: Plan): HTMLCanvasElement {
  const [c, g] = canvas(WORLD_W + BORDER * 2, WORLD_H + BORDER * 2), p = new Pen(g, new Rng(plan.seed ^ 0x5eed)), [out, a, b, step] = EDGE[plan.theme];
  p.rect(0, 0, c.width, c.height, out);
  g.translate(BORDER, BORDER);
  g.save(); g.beginPath(); g.rect(0, 0, WORLD_W, WORLD_H); g.clip();
  GROUND[plan.theme](p, plan);
  plan.things.forEach((t) => shadow(p, t));
  g.restore();
  p.rect(-14, -14, WORLD_W + 28, 14, INK); p.rect(-14, 0, 14, WORLD_H, INK); p.rect(WORLD_W, 0, 14, WORLD_H, INK); p.rect(-14, WORLD_H, WORLD_W + 28, 14, INK);
  for (let i = 0; i * step < WORLD_W; i++) for (const y of [-11, WORLD_H + 2]) p.rect(i * step, y, step, 9, i % 2 ? a : b);
  for (let i = 0; i * step < WORLD_H; i++) for (const x of [-11, WORLD_W + 2]) p.rect(x, i * step, 9, step, i % 2 ? a : b);
  return c;
}

export function paintThings(plan: Plan): HTMLCanvasElement {
  const [c, g] = canvas(WORLD_W, WORLD_H + 20), p = new Pen(g, new Rng(plan.seed ^ 0xb0c5));
  // Whatever stands further down is in front
  for (const t of [...plan.things].sort((a, b) => a.r + a.h - b.r - b.h)) DRAW[t.kind]!(p, t);
  return c;
}

/** The train comes from the left: in front of everything that stands there, with its light ahead */
export function paintTrain(plan: Plan, c: HTMLCanvasElement, nose: number): { x: number; y: number } {
  const first = Math.floor([...plan.flat.keys()].filter((i) => plan.flat[i] === TRACK && i % COLS === 0)[0]! / COLS), g = c.getContext('2d')!, p = new Pen(g, new Rng(1)), y = first * TILE + 6, h = 3 * TILE - 22;
  for (let x = nose; x > -600; x -= 520) {
    const l = x - 508;
    p.box(l, y + 16, 508, h, 14, '#3b1014'); p.box(l, y - 14, 508, h, 14, '#c03a34'); p.rect(l + 2, y + 30, 504, 12, '#eee6d4'); p.rect(l + 2, y + h - 60, 504, 12, '#eee6d4');
    for (let i = 0; i < 4; i++) { p.box(l + 40 + i * 118, y + 4, 74, h - 40, 6, '#8f2a27', 1.6); p.box(l + 52 + i * 118, y + 16, 50, h - 64, 3, '#5c6167', 1.4); for (let k = 0; k < 4; k++) p.rect(l + 57 + i * 118 + k * 11, y + 20, 4, h - 72, '#2c3034'); }
    for (let i = 0; i < 7; i++) p.box(l + 22 + i * 68, y + h - 12, 50, 18, 3, '#ffe3a0', 1.5);
    p.lit(l + 2, y - 13, 504, h - 2, 0.9);
  }
  p.box(nose - 34, y - 6, 26, h - 16, 6, '#1d2a33'); p.shape([[nose - 30, y + h - 28], [nose - 30, y + 20], [nose - 18, y], [nose - 12, y], [nose - 12, y + 24]], 'rgba(190,225,240,.35)', 0);
  for (const ly of [y + 8, y + h - 30]) p.round(nose - 3, ly, 8, '#fff6cf', 2);
  const gr = g.createLinearGradient(nose, 0, nose + 620, 0); gr.addColorStop(0, 'rgba(255,240,180,.55)'); gr.addColorStop(1, 'rgba(255,240,180,0)');
  p.g.fillStyle = gr; p.g.beginPath(); p.g.moveTo(nose + 4, y + 4); p.g.lineTo(nose + 620, y - 30); p.g.lineTo(nose + 620, y + h + 24); p.g.lineTo(nose + 4, y + h - 24); p.g.fill();
  return { x: nose, y: y + h / 2 - 12 };
}
