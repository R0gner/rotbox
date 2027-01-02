/** Flamethrower, torch, flare gun, sprayer, molotov, dragon cannon, fire dash and inferno. The rules are in src/sim/levels/fire.ts. */
import { ZONES } from '../../sim/content';
import { ANCIENT, BIRD, BLUE, BREW, CARAMEL, CRATE, DASH, DRAGON, EATER, FLAMER, FLARE, JET, LAST, PIT, SHELL, SPRAY, SUN, TAR, TORCH, WALL, WHEEL, WYRM, plumes, pressure, swingsLeft } from '../../sim/levels/fire';
import { beatOf } from '../../sim/levels/toolbox';
import type { Forked } from '../../sim/rung';
import type { FormEvent, Player, Sim } from '../../sim/sim';
import type { Unit, Zone } from '../../sim/units';
import { effect, type Effect } from '../../voices';
import { circle, rr, shade, type Ctx } from '../draw';
import { flying, patch, tongue } from '../fire';
import { restPose, strike } from '../melee';
import { memory } from '../memory';
import type { Renderer } from '../renderer';
import type { Flying, LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LINE = 'rgba(8,8,12,.85)';
const ORANGE = 0xff8a30, SKY = 0x5ab8ff, FEATHER = 0xffc040, SIGNAL = 0xff4a3a, OLIVE = 0xc8e070, GOLD = 0xffd45a, WHITE = 0xfff4d8, ASH = 0xa8a4a0, DAWN = 0xffd890;

type Looks = readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[];
const slotOf = (p: Player, id: string): 0 | 1 => (p.weapons[0].id === id ? 0 : 1);
const quake = (r: Renderer, sim: Sim, e: FormEvent, n: number) => { const p = sim.players[e.player]; r.shake = Math.min(14, r.shake + (p && r.isOwn(p) ? n : n / 2)); };
function path(g: Ctx, points: readonly (readonly [number, number])[], fill: string, line = LINE, width = 1.3): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath(); g.fillStyle = fill; g.fill();
  if (width) { g.lineWidth = width; g.strokeStyle = line; g.stroke(); }
}
/** A thin circle that grows to a radius */
const ring = (r: Renderer, x: number, y: number, to: number, tint: number, life = 0.3, alpha = 0.6, from = 0.2) => r.emit({ tex: r.atlas.ring, x, y, life, size: (to / 45) * from, grow: ((to / 45) * (1 - from)) / life, tint, glow: true, drag: 0, alpha });
/** Embers: small, and gone at once */
function embers(r: Renderer, x: number, y: number, a: number, wide: number, n: number, fast: number, tint = 0xffb040): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-wide, wide), v = rnd(fast * 0.3, fast); r.emit({ x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rnd(0.16, 0.4), size: rnd(0.16, 0.34), tint, glow: true, drag: 4 }); }
}
/** Flames that fly apart */
function flames(r: Renderer, x: number, y: number, a: number, wide: number, n: number, fast: number, size: number, tint = 0xffffff): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-wide, wide), v = rnd(fast * 0.3, fast); r.emit({ tex: r.atlas.extra.pyroFlame!, x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rnd(0.16, 0.36), size: rnd(size * 0.6, size), grow: -size * 1.6, tint, glow: true, drag: 5 }); }
}
function smoke(r: Renderer, x: number, y: number, n: number, far: number, tint: number, alpha = 0.35, size = 0.35): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.smoke, x, y, vx: Math.cos(a) * far * 2, vy: Math.sin(a) * far * 2, life: rnd(0.35, 0.7), size, grow: 0.9, alpha, tint }); }
}
/** A point beside its owner, a: compared with where they look */
const beside = (p: Player, x: number, y: number, a: number, d: number): [number, number] => [x + Math.cos(p.face + a) * d, y + Math.sin(p.face + a) * d];
/** The roar of a flamethrower. It is made of many short ones, so it has to begin and end softly. */
const roar = (low: number, high: number, trim: number, more?: Effect['paint']): Effect => effect('flame', 0.4, (s, v) => {
  s.burst(0.38, 0.7, 'lowpass', low, low * 0.7, 0.8, 0, 0.1); s.burst(0.34, 0.24, 'bandpass', high, high * 0.8, 0.8, 0, 0.1); more?.(s, v);
}, { gate: 90, variants: 5, trim });
const boom = (f: number, len: number, trim: number, gate = 60): Effect => effect('strike', len, (s) => {
  s.driven(3, 0.9, (d) => { d.thump(f, f * 0.36, len * 0.6, 1.2, 0, 0.08); d.burst(len * 0.45, 0.9, 'lowpass', 1500, 160, 0.8); }); s.grains(5, len * 0.6, 0.18, 700, 2400, 0.05);
}, { gate, trim, room: 'near' });

// ── Flamethrower ─────────────────────────────────────────────────

const BLUES = [0xe0f4ff, 0x4aa8ff, 0x2a50d0] as const;
/** size: how wide the flames are. Long and thin ones have a bright line in the middle. */
const flame = (size: number) => (r: Renderer, b: Flying): void => {
  if (b.mode & WALL) {
    // A piece of the wall, low and wide, so that one sees who stands behind it
    const fade = Math.min(1, (1 - b.k) * 4);
    r.things.put(r.atlas.glow, b.x, b.y, 0, 0.75, 0.75, 0xff5208, 0.6 * fade);
    for (const n of [-1, 1]) tongue(r, b.x - Math.sin(b.a) * 8 * n, b.y + Math.cos(b.a) * 8 * n + 8, 0.95, b.i * 3 + n, 0.85 * fade);
    if (b.i % 2 === 0) r.lights.put(r.atlas.glow, b.x, b.y, 0, 3.6, 3.6, ORANGE, 0.6 * fade);
    if (Math.random() < 0.12) r.emit({ x: b.x, y: b.y, vy: rnd(-90, -40), life: 0.4, size: 0.28, tint: 0xffb040, glow: true });
    return;
  }
  const blue = !!(b.mode & BLUE);
  flying(r, b.x, b.y, b.k, b.i, blue ? BLUES : undefined, size * (blue ? 0.78 : 1));
  if ((blue || size < 1) && b.k < 0.7) r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 0.9, 0.9, blue ? 0xbfe6ff : 0xffe0a0, 0.55 * (1 - b.k), 0.7);
};
/** A small flame that is painted onto a weapon, its tip up */
const flick = (g: Ctx, x: number, y: number, k: number, fill: string, core: string) => {
  for (const [n, c] of [[k, fill], [k * 0.5, core]] as const) { g.beginPath(); g.moveTo(x, y - n * 2.1); g.quadraticCurveTo(x + n * 1.7, y + n * 0.2, x, y + n); g.quadraticCurveTo(x - n * 1.7, y + n * 0.2, x, y - n * 2.1); g.fillStyle = c; g.fill(); if (n === k) { g.lineWidth = 0.9; g.strokeStyle = LINE; g.stroke(); } }
};
const hose = (g: Ctx, tank: string, dark: string, barrel: string) => { circle(g, 2, 6.5, 6, shade(g, 14, tank, dark), 1.4); rr(g, -6, -4, 24, 8, 2.5, dark); rr(g, 16, -2.4, 18, 4.8, 1.2, barrel); };
const flamer: Looks = [
  {},
  {
    // A black shroud with holes that glow
    art: (g) => { hose(g, '#e0672a', '#6e2614', '#454c57'); rr(g, 17, -4.4, 17, 8.8, 2, '#23262e'); for (const x of [20, 25, 30]) circle(g, x, 0, 1.5, '#ffb04a'); rr(g, 33, -3.4, 4, 6.8, 1, '#8b94a3'); },
    forms: { [FLAMER.flare](r, e) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.16, size: 0.7, tint: 0xffa040, glow: true, alpha: 0.7 }); ring(r, e.x, e.y, 66, ORANGE, 0.22, 0.5); flames(r, e.x, e.y, 0, 3.14, 6, 260, 0.7); } },
    bullet: flame(1),
    // Two flames that have caught each other
    gear: (g) => { flick(g, 16, -5.5, 3, '#ff5a1e', '#ffe28a'); flick(g, 22, -6, 3.6, '#ff8a22', '#fff0b0'); },
    // It draws a breath first
    formSounds: { [FLAMER.flare]: effect('strike', 0.42, (s) => { s.burst(0.13, 0.5, 'bandpass', 300, 1700, 1.2, 0, 0.1); s.driven(2, 0.8, (d) => { d.thump(140, 56, 0.22, 1, 0.11, 0.07); d.burst(0.24, 0.8, 'lowpass', 1400, 240, 0.8, 0.11, 0.02); }); }, { gate: 160, trim: -4, variants: 3 }) },
    or: {
      // The point of a lance
      gear: (g) => { rr(g, 32, -1.8, 9, 3.6, 0.8, '#c8d4e2'); path(g, [[40, -5], [45, -1.6], [58, 0], [45, 1.6], [40, 5], [42, 0]], '#f4f8fc'); },
      bullet: flame(0.58),
      sounds: { shot: roar(900, 2700, 0) },
    },
  },
  {
    art: (g) => { hose(g, '#8fc8ff', '#24406e', '#c8d4e2'); for (const x of [18, 23, 28]) rr(g, x, -4, 2.6, 8, 1, '#3f8ae0', undefined, 0.9); path(g, [[33, -3.4], [41, -1.4], [41, 1.4], [33, 3.4]], '#e8f4ff'); circle(g, 41, 0, 1.6, '#5ab8ff'); },
    gear: (g) => { rr(g, -4.5, 5, 13, 3.4, 1, '#2f8cff', LINE, 0.9); flick(g, 2, 3.5, 3.4, '#3f9aff', '#e8f6ff'); },
    frame(r, _sim, p, _v, x, y) {
      if (!beatOf(p, slotOf(p, 'flamer'), 3) || p.using <= 0) return;
      const [mx, my] = beside(p, x, y, 0, 44);
      r.glow.put(r.atlas.glow, mx, my, 0, 0.4, 0.4, SKY, 0.85); r.glow.put(r.atlas.bullet, mx, my, p.face, 1.4, 1.2, 0xffffff, 0.7, 0.2);
    },
    // Under pressure: more hiss, less roar
    modes: { [BLUE]: { shot: effect('flame', 0.38, (s) => { s.burst(0.36, 0.55, 'bandpass', 2100, 2500, 1.4, 0, 0.09); s.burst(0.34, 0.3, 'lowpass', 520, 420, 0.9, 0, 0.1); s.tone('sawtooth', 208, 206, 0.34, 0.1, 0, { attack: 0.1 }); }, { gate: 90, variants: 5, trim: 1 }) } },
    or: {
      // A piece of a brick wall
      gear: (g) => { rr(g, -3, 1.5, 12, 10, 0.8, '#e8d8c4', LINE, 1); for (const [x, y, w] of [[-2, 2.4, 6], [5, 2.4, 3], [-2, 5.6, 2.6], [1.6, 5.6, 6.4], [-2, 8.8, 6], [5, 8.8, 3]] as const) rr(g, x, y, w, 2.2, 0.3, '#c8442a', '', 0); },
      frame(r, _sim, p, _v, x, y) {
        // Waves that run ahead and push
        if (p.using <= 0) return;
        for (const n of [0, 0.5]) { const k = (r.time * 2.6 + n) % 1, [wx, wy] = beside(p, x, y, 0, 50 + 85 * k); r.glow.put(r.atlas.cut, wx, wy, p.face + Math.PI / 2, 0.7 + 1.1 * k, 1.3, 0xffd8a0, 0.6 * (1 - k)); }
      },
      sounds: { shot: roar(330, 760, 2, (s) => s.thump(86, 58, 0.24, 0.5, 0.03, 0.05)) },
    },
  },
  {
    // A tank with ribs, and a mouth in front
    art: (g) => {
      circle(g, 2, 7, 8, shade(g, 18, '#ff6a3a', '#5a0f12'), 1.4); rr(g, -8, -5, 27, 10, 4, '#4a1416');
      for (const x of [-5, 0, 5, 10]) { g.beginPath(); g.moveTo(x, -6.4); g.quadraticCurveTo(x + 4.6, 0, x, 6.4); g.lineWidth = 2.2; g.strokeStyle = '#f0e2c4'; g.stroke(); }
      rr(g, 18, -3, 14, 6, 2, '#6e1c18'); path(g, [[29, -4], [44, -9], [38, -2], [38, 2], [44, 9], [29, 4]], '#a82a1c'); for (const s of [-1, 1]) { path(g, [[36, s * 5.4], [39.6, s * 2.4], [40, s * 6.6]], '#fff4dc', LINE, 0.7); circle(g, 30, s * 3, 1.2, '#ffe060'); }
    },
    frame(r, _sim, p, _v, x, y) {
      // The tank on the back breathes, faster while it burns
      const k = 0.5 + 0.5 * Math.sin(r.time * (p.using > 0 ? 9 : 2.4)), [bx, by] = beside(p, x, y, Math.PI, 15);
      for (let i = -1; i < 2; i++) { const [q, w] = beside(p, bx, by, Math.PI / 2, i * (5 + 2 * k)); r.glow.put(r.atlas.cut, q, w, p.face, 0.32 + 0.16 * k, 0.5, 0xff6a30, 0.45 + 0.4 * k); }
    },
    forms: { [FLAMER.wall](r, e, sim) { flames(r, e.x + Math.cos(e.a) * 30, e.y + Math.sin(e.a) * 30, e.a, 1.1, 14, 420, 1); r.light(e.x, e.y, 520, ORANGE, 0.35); quake(r, sim, e, 5); } },
    formSounds: { [FLAMER.wall]: effect('special', 1.5, (s) => { s.burst(0.32, 0.4, 'bandpass', 260, 1300, 1.2, 0, 0.26); s.driven(3, 0.9, (d) => { d.growl(88, 52, 0.95, 0.8, [300, 720], 0.3, 0.08); d.burst(1.05, 0.9, 'lowpass', 1500, 260, 0.8, 0.3, 0.06); }); s.grains(12, 0.9, 0.18, 900, 3000, 0.4); }, { room: 'far', deep: true, trim: 0 }) },
    sounds: { shot: roar(480, 1500, 1, (s) => s.growl(92, 84, 0.34, 0.35, [330, 760], 0, 0.1)) },
  },
];

// ── Torch ────────────────────────────────────────────────────────

const stick = (g: Ctx, wood: string, long = 30) => rr(g, -5, -2, long, 4, 1.5, wood);
/** Birds of fire on their way around somebody. since: when it rose */
const birds = memory<{ a: number; since: number }>();
function soar(r: Renderer, p: Player, x: number, y: number): void {
  const b = birds(r).get(p.id), k = b ? (r.time - b.since) / BIRD.lasts : 2;
  if (!b || k > 1 || k < 0) { birds(r).delete(p.id); return; }
  const a = b.a + k * Math.PI * 2, bx = x + Math.cos(a) * BIRD.r, by = y + Math.sin(a) * BIRD.r, way = a + Math.PI / 2, beat = 0.75 + 0.35 * Math.sin(r.time * 22);
  r.glow.put(r.atlas.glow, bx, by, 0, 0.8, 0.8, 0xff7a18, 0.55);
  r.glow.put(r.atlas.extra.fireBird!, bx, by, way, 1.15, 1.15 * beat, 0xffffff, 1);
  r.lights.put(r.atlas.glow, bx, by, 0, 4.4, 4.4, ORANGE, 0.8);
  flames(r, bx, by, way + Math.PI, 0.6, 2, 90, 0.6);
}
/** Once around with an outstretched arm */
const WHEELING = strike(restPose('torch'), { end: 0.35, lands: 0.05, trail: [0.012, 0.19], turn: -1, spin: -1 }, [
  [0.014, { x: 18, y: 16, a: 1.2, len: 1, lift: 0.2, twist: 0.45, lean: 3 }],
  [0.05, { x: 26, y: -3, a: -0.2, len: 1.04, lift: 0.25, twist: -0.9, lean: 5, step: 9 }],
  [0.09, { x: -3, y: -25, a: -2, len: 1.04, lift: 0.25, twist: -2.7, lean: 0, step: -4 }],
  [0.135, { x: -24, y: 6, a: -3.8, len: 1.04, lift: 0.25, twist: -4.4, lean: -3, step: 6 }],
  [0.19, { x: 12, y: 22, a: -5.55, len: 1.02, lift: 0.2, twist: -6, lean: 2, step: 10 }],
  [0.26, { x: 16, y: 16, a: -6, len: 0.95, lift: 0.15, twist: -6.3, lean: 3, step: 5 }],
]);
/** Whoever it hits: embers that fly on in the direction of the swing */
const sparks: NonNullable<LevelLook['strike']> = (r, p, marks) => { for (const m of marks.slice(0, 5)) { embers(r, m.x, m.y, Math.atan2(m.y - p.y, m.x - p.x), 0.8, 4, 260); flames(r, m.x, m.y, p.face, 0.8, 1, 160, 0.6); } };
const torch: Looks = [
  {},
  {
    // It drips
    art: (g) => { stick(g, '#6a4024'); rr(g, 21, -5.4, 13, 10.8, 4, '#17120f'); for (const [x, y] of [[24, 7], [30, -7], [33, 5.6]] as const) circle(g, x, y, 2.1, '#17120f', 0.8); circle(g, 33, 0, 4.4, '#ff9a24'); circle(g, 34, 0, 2.2, '#ffe28a'); },
    forms: { [TORCH.drop](r, e) { embers(r, e.x, e.y, 0, 3.14, 4, 110); } },
    strike: sparks,
    // Drops that hang down
    gear: (g) => { for (const [x, y] of [[19, 5], [24, 8.6], [15, 7.6]] as const) { circle(g, x, y, 2.4, '#ff8a22', 1); circle(g, x, y - 0.4, 1, '#ffe28a', 0); } },
    formSounds: { [TORCH.drop]: effect('hit', 0.3, (s) => { s.thump(330, 170, 0.05, 0.5); s.burst(0.24, 0.6, 'highpass', 2600, 3600, 0.8, 0.03, 0.02); }, { gate: 200, trim: 3, variants: 3 }) },
    or: {
      // Red-hot iron at the end
      gear: (g) => { rr(g, 32, -1.4, 8, 2.8, 0.6, '#5a616c'); g.beginPath(); g.moveTo(41, -7); g.lineTo(48, 7); g.moveTo(48, -7); g.lineTo(41, 7); g.lineWidth = 4.6; g.strokeStyle = LINE; g.stroke(); g.lineWidth = 2.8; g.strokeStyle = '#ff5a2a'; g.stroke(); },
      forms: { [TORCH.brand](r, e) {
        for (const turn of [-0.6, 0.6]) r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + Math.PI / 2 + turn, life: 0.26, size: 0.62, tint: 0xff6a2a, glow: true, drag: 0 });
        r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y - 6, vy: -50, life: 0.45, size: 0.26, grow: 0.7, alpha: 0.4, tint: 0xb0a8a0 });
      } },
      // It sizzles
      formSounds: { [TORCH.brand]: effect('strike', 0.42, (s) => { s.thump(190, 80, 0.1, 0.9); s.burst(0.36, 0.55, 'highpass', 4200, 2200, 0.8, 0.02, 0.01); s.grains(8, 0.3, 0.2, 2600, 5200, 0.04); }, { gate: 110, trim: -3, variants: 3 }) },
    },
  },
  {
    // Brass, with a flame at both ends of a ring
    art: (g) => { stick(g, '#7e1f1c', 28); for (const x of [0, 7, 14]) rr(g, x, -2.6, 2.6, 5.2, 0.6, '#f0b63c', undefined, 0.9); rr(g, 21, -6.4, 6, 12.8, 2.4, '#d08a26'); for (const s of [-1, 1]) { circle(g, 30, s * 5.4, 3.8, '#ff7a1e', 1); circle(g, 31, s * 5.4, 1.9, '#ffe28a'); } circle(g, 34, 0, 4, '#ffb52e', 1); },
    frame(r, _sim, p, _v, x, y) {
      // The cheeks are full: the next swing is the breath
      if (swingsLeft(p, slotOf(p, 'torch'))) return;
      const [mx, my] = beside(p, x, y, 0, 15), k = 0.8 + 0.2 * Math.sin(r.time * 16);
      r.glow.put(r.atlas.glow, mx, my, 0, 0.42 * k, 0.42 * k, 0xffa030, 0.95); r.glow.put(r.atlas.glow, mx, my, 0, 0.16, 0.16, 0xfff0c0, 1);
    },
    forms: { [TORCH.breath](r, e) {
      const x = e.x + Math.cos(e.a) * 18, y = e.y + Math.sin(e.a) * 18;
      for (let i = 0; i < 16; i++) { const d = e.a + rnd(-0.42, 0.42), v = rnd(240, 640); r.emit({ tex: r.atlas.glow, x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rnd(0.2, 0.34), size: 0.14, grow: 1.3, tint: i % 3 ? 0xff7a20 : 0xffd070, glow: true, alpha: 0.6, drag: 3.6 }); }
      flames(r, x, y, e.a, 0.4, 7, 560, 0.85); r.light(x, y, 340, ORANGE, 0.22);
    } },
    formSounds: { [TORCH.breath]: effect('skill', 0.62, (s) => { s.burst(0.1, 0.3, 'bandpass', 1500, 800, 2, 0, 0.05); s.driven(2, 0.9, (d) => { d.burst(0.48, 1, 'bandpass', 700, 1500, 0.8, 0.07, 0.06); d.thump(130, 70, 0.22, 0.6, 0.07); }); s.grains(6, 0.4, 0.2, 1200, 3200, 0.12); }, { trim: 2 }) },
    modes: { [EATER]: { swing: effect('swing', 0.4, (s) => { s.burst(0.34, 0.7, 'lowpass', 500, 1400, 0.9, 0, 0.1); s.burst(0.2, 0.3, 'bandpass', 900, 2200, 1.4, 0.05, 0.08); }, { trim: 3 }) } },
    // The bottle one drinks from first
    gear: (g) => { rr(g, -2, 2.6, 11, 6, 2.6, '#8fd0ff', LINE, 1); rr(g, 8, 4, 4, 3.2, 0.8, '#d8a45a', LINE, 0.9); rr(g, 0, 4, 6, 1.4, 0.6, '#ffffff', '', 0); },
    or: {
      // A small wheel with spokes
      gear: (g) => { circle(g, 4, 0, 6.6, '#ffb52e', 1.1); circle(g, 4, 0, 4.4, '#5a1a10', 0); g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * 5, d = Math.sin(a) * 5; g.moveTo(4 - c, -d); g.lineTo(4 + c, d); } g.lineWidth = 1.5; g.strokeStyle = '#ffe28a'; g.stroke(); },
      moves: { [WHEEL]: WHEELING },
      modes: { [WHEEL]: { swing: effect('swing', 0.46, (s) => { s.burst(0.24, 0.7, 'bandpass', 380, 1500, 1.1, 0, 0.06); s.burst(0.26, 0.6, 'bandpass', 1500, 420, 1.1, 0.14, 0.07); s.grains(6, 0.34, 0.16, 1400, 3600, 0.05); }, { trim: 2 }) } },
    },
  },
  {
    // A feather that burns
    art: (g) => {
      stick(g, '#f0c04a', 24); rr(g, 10, -3, 3, 6, 0.8, '#a8321c'); rr(g, 17, -3.6, 4, 7.2, 1, '#a8321c');
      for (const [w, long, fill] of [[10, 34, '#d8321c'], [7.4, 29, '#ff8a22'], [4.2, 22, '#ffd650']] as const) { g.beginPath(); g.moveTo(19, 0); g.quadraticCurveTo(28, -w * 1.5, 19 + long, -w * 0.5); g.quadraticCurveTo(19 + long * 0.75, w * 1.2, 19, 0); g.fillStyle = fill; g.fill(); if (w === 10) { g.lineWidth = 1.4; g.strokeStyle = LINE; g.stroke(); } }
      g.beginPath(); g.moveTo(17, 0); g.lineTo(48, -3); g.lineWidth = 1.4; g.strokeStyle = '#fff6d8'; g.stroke();
    },
    trail: { tint: FEATHER, alpha: 0.9 },
    frame(r, _sim, p, _v, x, y) {
      const n = plumes(p, slotOf(p, 'torch'));
      // One small feather for every swing, until there are enough to fly
      for (let i = 0; i < n; i++) { const [fx, fy] = beside(p, x, y, Math.PI - 1.08 + i * 0.36, 32); r.glow.put(r.atlas.extra.pyroFlame!, fx, fy, p.face - Math.PI / 2 - 1.08 + i * 0.36, 0.34, 0.42, 0xffffff, 1); }
      soar(r, p, x, y);
    },
    forms: { [TORCH.bird](r, e, sim) { birds(r).set(e.player, { a: e.a, since: r.time }); ring(r, e.x, e.y, BIRD.r, FEATHER, 0.35, 0.7); flames(r, e.x, e.y, e.a, 0.7, 9, 380, 0.9); r.light(e.x, e.y, 460, ORANGE, 0.35); quake(r, sim, e, 3); } },
    // A cry, and wings all the way around
    formSounds: { [TORCH.bird]: effect('special', 1.6, (s) => {
      s.tone('sawtooth', 1150, 1720, 0.16, 0.2, 0, { attack: 0.03, fm: [0.05, 2] }); s.tone('sawtooth', 1720, 880, 0.42, 0.22, 0.15, { attack: 0.02, fm: [0.06, 2.2] });
      for (let i = 0; i < 6; i++) s.burst(0.17, 0.6, 'bandpass', 380, 900, 1.1, 0.24 + i * 0.21, 0.07);
      s.burst(1.2, 0.3, 'lowpass', 700, 420, 0.8, 0.2, 0.2);
    }, { room: 'far', trim: -1 }) },
  },
];

// ── Flare gun ────────────────────────────────────────────────────

const pistol = (g: Ctx, body: string, barrel: string, mouth: string) => { rr(g, -4, -2.8, 10, 5.6, 2, '#2c303a'); rr(g, 2, -4.4, 15, 8.8, 2.6, body); rr(g, 15, -5.6, 8, 11.2, 2.2, barrel); circle(g, 23, 0, 2.4, mouth); };
/** A star that stands over the ground and flickers */
function star(r: Renderer, u: Unit, x: number, y: number): void {
  const k = 0.75 + 0.25 * Math.sin(r.time * 41 + u.id) * Math.sin(r.time * 23), fade = Math.min(1, u.life * 4), up = y - 20;
  r.shadows.put(r.atlas.shadow, x, y + 2, 0, 0.3, 0.3, 0xffffff, fade);
  r.glow.put(r.atlas.glow, x, up, 0, 0.55 * k, 0.55 * k, SIGNAL, 0.8 * fade); r.glow.put(r.atlas.glow, x, up, 0, 0.2, 0.2, 0xffffff, fade);
  for (let i = 0; i < 4; i++) r.glow.put(r.atlas.cut, x, up, i * 0.785 + r.time * 0.6, (i % 2 ? 0.5 : 0.95) * k, 0.5, 0xffb0a0, 0.75 * fade);
  r.lights.put(r.atlas.glow, x, y, 0, 4.4 * k, 4.4 * k, SIGNAL, 0.75 * fade);
  if (Math.random() < 0.25) r.emit({ x, y: up, vx: rnd(-40, 40), vy: rnd(20, 90), life: 0.35, size: 0.24, tint: 0xff8a70, glow: true });
}
/** Its light on the ground: only the edge is strong, whoever stands in it stays as visible as before */
function lit(tint: number): (r: Renderer, z: Zone) => void {
  return (r, z) => {
    const fade = Math.min(1, z.life * 2), k = 1 + 0.02 * Math.sin(r.time * 17 + z.x);
    r.things.put(r.atlas.glow, z.x, z.y, 0, z.r / 34, z.r / 34, tint, 0.2 * fade);
    r.glow.put(r.atlas.ring, z.x, z.y, 0, (z.r / 45) * k, (z.r / 45) * k, tint, 0.4 * fade);
    r.lights.put(r.atlas.glow, z.x, z.y, 0, z.r / 20, z.r / 20, tint, 0.7 * fade);
  };
}
const flaregun: Looks = [
  {},
  {
    // A whistle on top
    art: (g) => { pistol(g, '#ff7a2a', '#ffd34a', '#ff3a1a'); rr(g, 4, -7.4, 9, 3.6, 1.4, '#e8edf4'); circle(g, 6.6, -5.6, 1, '#2c303a'); rr(g, 6, 2, 8, 1.6, 0.6, '#fff0c0', '', 0); },
    units: { flare: star },
    // A moth sits on it
    gear: (g) => { for (const k of [-1, 1]) path(g, [[2, -6], [2 + k * 9, -13], [2 + k * 8, -6.4], [2 + k * 5, -3.4]], '#e8dcc0', LINE, 0.9); for (const k of [-1, 1]) circle(g, 2 + k * 5.6, -8.6, 1.2, '#a8542a', 0); rr(g, 0.8, -10, 2.4, 7.4, 1.2, '#6e5a44', LINE, 0.7); },
    forms: { [FLARE.signal](r, e) { ring(r, e.x, e.y, 90, SIGNAL, 0.35, 0.5); } },
    formSounds: { [FLARE.signal]: effect('skill', 1, (s) => { s.tone('sine', 1500, 2250, 0.5, 0.34, 0, { attack: 0.05, fm: [0.04, 5] }); s.tone('sine', 2250, 1750, 0.42, 0.24, 0.5, { fm: [0.05, 5] }); s.burst(0.9, 0.14, 'highpass', 2800, 3400, 0.8, 0.04, 0.08); }, { trim: -4 }) },
    or: {
      // A sparkler in the barrel
      gear: (g) => { rr(g, 22, -0.9, 14, 1.8, 0.6, '#aeb6c2', LINE, 0.8); g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * 0.785, c = Math.cos(a) * 6.5, d = Math.sin(a) * 6.5; g.moveTo(37 - c, -d); g.lineTo(37 + c, d); } g.lineWidth = 1.5; g.strokeStyle = '#ffd34a'; g.stroke(); circle(g, 37, 0, 2.4, '#fff6d0', 0.7); },
      forms: { [FLARE.spark](r, e) {
        r.emit({ tex: r.atlas.glow, x: e.x, y: e.y - 6, life: 0.12, size: 0.5, tint: 0xffe0a0, glow: true, alpha: 0.9 });
        for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(a) * 12, y: e.y - 6 + Math.sin(a) * 12, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, rot: a, life: 0.18, size: 0.34, tint: 0xffe8a0, glow: true, drag: 4 }); }
      } },
      formSounds: { [FLARE.spark]: effect('strike', 0.24, (s) => { s.grains(9, 0.18, 0.4, 3200, 6800, 0, 3); s.burst(0.16, 0.35, 'highpass', 5200, 3600, 0.9); }, { gate: 70, trim: -5, variants: 4 }) },
    },
  },
  {
    // A lens in front
    art: (g) => { pistol(g, '#f2f4f8', '#d8322a', '#ffffff'); rr(g, 5, -4.4, 4, 8.8, 0.6, '#d8322a', '', 0); g.beginPath(); g.ellipse(24, 0, 2.6, 7.4, 0, 0, 7); g.fillStyle = '#ffd8c8'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = LINE; g.stroke(); },
    forms: { [FLARE.light](r, e) { r.light(e.x, e.y, 420, SIGNAL, 0.4); } },
    // A spotlight below the barrel
    gear: (g) => { path(g, [[9, 4.6], [21, 3], [21, 13], [9, 10.4]], '#3a4250', LINE, 1); g.beginPath(); g.ellipse(21, 8, 2.2, 5, 0, 0, 7); g.fillStyle = '#fff4b8'; g.fill(); g.lineWidth = 0.9; g.strokeStyle = LINE; g.stroke(); },
    or: {
      // Three more rounds, each in another colour
      gear: (g) => { [['#ff4a6a', 5], ['#ffd34a', 9], ['#4ad0ff', 13]].forEach(([c, x]) => { rr(g, Number(x) - 1.7, 4, 3.4, 8.6, 1.5, String(c), LINE, 0.8); rr(g, Number(x) - 1.7, 10.4, 3.4, 2.2, 0.4, '#e8c46a', '', 0); }); },
      shot(r, e) {
        r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.09, size: 0.5, tint: 0xffd090, glow: true }); r.light(e.x, e.y, 260, ORANGE, 0.1);
        for (let i = 0; i < 6; i++) { const a = e.a + rnd(-0.6, 0.6), v = rnd(120, 340); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.25, 0.45), size: 0.3, tint: [0xff4a6a, 0xffd34a, 0x4ad0ff][i % 3]!, glow: true, drag: 4 }); }
      },
      // A rocket that goes off with a whistle
      sounds: { shot: effect('gun', 0.5, (s, v) => { s.crack(0.6, 1500); s.thump(210, 80, 0.14, 0.9); s.tone('sine', 1500 + v * 120, 2700 + v * 120, 0.26, 0.2, 0.03, { attack: 0.02, fm: [0.03, 8] }); s.grains(5, 0.2, 0.2, 2400, 5200, 0.24); }, { trim: 0, variants: 3 }) },
    },
    // A fuse that burns down
    formSounds: { [FLARE.light]: effect('strike', 1.4, (s) => { s.crack(0.4, 2400); s.burst(1.3, 0.4, 'bandpass', 3000, 2300, 1.6, 0.03, 0.06); s.grains(22, 1.2, 0.3, 1800, 4200, 0.05); s.thump(180, 80, 0.18, 0.6); }, { trim: -6 }) },
  },
  {
    // Olive, with an antenna
    art: (g) => { rr(g, -8, -9.6, 26, 1.6, 0.6, '#2a2e26', undefined, 0.8); circle(g, 18.5, -8.8, 1.7, '#ff4a3a', 0.8); pistol(g, '#6f7d3e', '#3c4524', '#ff5a3a'); rr(g, 4, -2, 7, 4, 1, '#c8e070'); for (const x of [17, 20]) rr(g, x, -5.6, 1.2, 11.2, 0, '#c8e070', '', 0); },
    frame(r, _sim, p, _v, x, y) { if (r.time % 1 < 0.16) { const [ax, ay] = beside(p, x, y, -0.5, 26); r.glow.put(r.atlas.glow, ax, ay, 0, 0.24, 0.24, SIGNAL, 0.95); } },
    forms: {
      [FLARE.call](r, e) { smoke(r, e.x, e.y, 8, 50, 0xd84a3a, 0.4, 0.4); ring(r, e.x, e.y, 62, OLIVE, 0.4, 0.8, 1.4); },
      [FLARE.shadow](r, e) {
        // Its shadow gets wider, then it is there
        r.emit({ tex: r.atlas.shadow, x: e.x, y: e.y, life: SHELL, size: 0.3, grow: 2.6, alpha: 0.9, drag: 0 });
        r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: SHELL, size: 1.2, grow: -1.6, tint: SIGNAL, glow: true, alpha: 0.8, drag: 0 });
        r.emit({ tex: r.atlas.extra.shell155!, x: e.x + 60, y: e.y - 520, vx: -60 / SHELL, vy: 520 / SHELL, rot: 1.68, life: SHELL, size: 1.2, drag: 0 });
      },
      [FLARE.impact](r, e, sim) {
        r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.14, size: 0.95, tint: 0xffe0a0, glow: true }); ring(r, e.x, e.y, 66, ORANGE, 0.22); flames(r, e.x, e.y, 0, 3.14, 6, 300, 0.8); smoke(r, e.x, e.y, 4, 40, 0x4a443c);
        r.stamp(r.atlas.crater, e.x, e.y, rnd(0, 6), 0.7, 0x000000, 0.5); r.light(e.x, e.y, 360, ORANGE, 0.25); quake(r, sim, e, 3);
      },
    },
    formSounds: {
      [FLARE.call]: effect('alarm', 0.5, (s) => { s.click(2600, 0.5); s.burst(0.34, 0.35, 'bandpass', 1900, 1700, 3, 0.02, 0.01); for (const at of [0.08, 0.2, 0.26]) s.tone('square', 980, 980, 0.05, 0.14, at); s.click(2100, 0.5, 0.4); }, { trim: -5 }),
      [FLARE.shadow]: effect('skill', SHELL + 0.05, (s) => { s.tone('sine', 2100, 620, SHELL, 0.3, 0, { attack: 0.15 }); s.burst(SHELL, 0.2, 'bandpass', 2600, 900, 3, 0, 0.2); }, { trim: -7, gate: 120 }),
      [FLARE.impact]: effect('blast', 0.9, (s) => { s.crack(0.5, 1300); s.driven(4, 0.9, (d) => { d.thump(125, 38, 0.42, 1.3, 0, 0.1); d.burst(0.3, 1, 'lowpass', 1700, 130, 0.8); }); s.grains(9, 0.5, 0.16, 500, 1800, 0.12); }, { room: 'far', deep: true, trim: -5, gate: 90 }),
    },
  },
];

// ── Sprayer ──────────────────────────────────────────────────────

const can = (g: Ctx, tank: string, dark: string) => { circle(g, 5, 6.5, 6, shade(g, 13, tank, dark), 1.4); rr(g, -5, -3.4, 19, 6.8, 2.6, '#4d5560'); rr(g, 13, -2, 13, 4, 1, '#c9ced8'); };
/** How much pressure there is: a dial whose needle trembles once it is full */
function gauge(r: Renderer, p: Player, x: number, y: number): void {
  const k = pressure(p, slotOf(p, 'sprayer'));
  if (!k) return;
  const [cx, cy] = beside(p, x, y, 2.2, 30), full = k >= 1, needle = Math.PI * (1 + k) + (full ? 0.12 * Math.sin(r.time * 60) : 0);
  r.hud.circle(cx, cy, 8).fill({ color: 0x14171c, alpha: 0.8 }).stroke({ width: 1.5, color: full ? 0xff5a3a : 0xc9ced8, alpha: 0.95 });
  r.hud.moveTo(cx, cy).lineTo(cx + Math.cos(needle) * 6.5, cy + Math.sin(needle) * 6.5).stroke({ width: 2, color: full ? 0xffd34a : 0xffffff, alpha: 0.95 });
}
/** The bright line in the middle of a jet, on top of its flames */
const jet = (r: Renderer, b: Flying): void => r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 1.6, 1.5, 0xf4ffb0, 0.8 * (1 - b.k * 0.7), 0.8);
/** A drop of what is in the can flies along with some of the flames */
const spray = (tints: readonly [number, number, number], drop: number, size: number) => (r: Renderer, b: Flying): void => {
  flying(r, b.x, b.y, b.k, b.i, tints, size);
  if (b.i % 3 === 0) r.fxBatch.put(r.atlas.dot, b.x, b.y, 0, 0.7, 0.7, drop, 0.8 * (1 - b.k));
};
const snout = (g: Ctx, x: number, y: number, a: number) => { g.save(); g.translate(x, y); g.rotate(a); path(g, [[-4, -4.4], [1, -7], [3, -4], [11, -3], [11, 3], [3, 4], [1, 7], [-4, 4.4]], '#3a2024'); path(g, [[7, -2.6], [9, 0], [7, 2.6], [11, 2.6], [11, -2.6]], '#ff8a2a', '', 0); for (const s of [-1, 1]) circle(g, 3, s * 1.9, 0.9, '#ffd34a'); g.restore(); };
const sprayer: Looks = [
  {},
  {
    // Something green that sticks
    art: (g) => { can(g, '#a8e04a', '#35591a'); rr(g, 24, -3.6, 5, 7.2, 1.6, '#7ec030'); for (const [x, y] of [[29, 3.4], [15, 4.2], [20, -3.6]] as const) circle(g, x, y, 1.9, '#a8e04a', 0.7); },
    bullet: spray([0xf0ff9a, 0xff9a20, 0xb84010], 0x5a8a20, 0.9),
    // A candle that burns for a long time
    gear: (g) => { rr(g, -5, -11, 4.4, 8, 1, '#fff0d0', LINE, 0.9); flick(g, -2.8, -12.6, 2.3, '#ffb52e', '#fff6d0'); },
    sounds: { shot: effect('flame', 0.4, (s) => { s.burst(0.34, 0.5, 'bandpass', 760, 540, 0.8, 0, 0.1); s.squelch(0.24, 0.5, 420, 0.04); s.squelch(0.16, 0.35, 640, 0.18); }, { gate: 110, variants: 5, trim: 0 }) },
    or: {
      // Caramel runs down the nozzle
      gear: (g) => { path(g, [[11, -4.4], [25, -4.2], [27, 0], [25, 4], [22, 9], [20, 4.4], [17, 11], [14.6, 4.4], [11, 4]], '#d8862a', '#5a2c0c', 1); rr(g, 13, -2.8, 9, 1.8, 0.9, '#ffd890', '', 0); },
      bullet: spray([0xffe0a0, 0xe89030, 0xa05018], 0xc87820, 0.9),
      forms: { [SPRAY.caramel](r, e) {
        // A puddle around the feet for as long as they are stuck
        r.emit({ tex: r.atlas.extra.caramelPuddle!, x: e.x, y: e.y + 4, life: CARAMEL.seconds, size: 1, tint: 0xffffff, alpha: 0.95, drag: 0 });
        for (let i = 0; i < 5; i++) { const a = i * 1.257 + rnd(-0.3, 0.3); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: 0.32, size: 0.9, tint: 0xf0a840, drag: 5 }); }
      } },
      // Thick and slow
      formSounds: { [SPRAY.caramel]: effect('strike', 0.4, (s) => { s.squelch(0.3, 0.9, 300, 0); s.squelch(0.2, 0.5, 210, 0.12); }, { gate: 200, trim: -3, variants: 3 }) },
    },
  },
  {
    art: (g) => { can(g, '#ff9a4a', '#8a2c14'); rr(g, 24, -3, 6, 6, 1.2, '#d7a53a'); rr(g, 15, -2.6, 2.4, 5.2, 0.4, '#d7a53a', undefined, 0.8); circle(g, 5, -6, 5, '#f4f6fa', 1.4); g.beginPath(); g.moveTo(5, -6); g.lineTo(8, -8.6); g.lineWidth = 1.4; g.strokeStyle = '#d8261c'; g.stroke(); },
    special: { [JET]: { bullet: jet, shot(r, e) { embers(r, e.x, e.y, e.a, 0.2, 2, 420, 0xfff0a0); r.light(e.x, e.y, 260, ORANGE, 0.1); } } },
    shot() { /* Only the jet shows something at the nozzle */ },
    frame(r, _sim, p, _v, x, y) { gauge(r, p, x, y); },
    // A dial
    gear: (g) => { circle(g, 6, 8, 5, '#f4f6fa', 1.2); g.beginPath(); g.moveTo(6, 8); g.lineTo(9.4, 5.4); g.lineWidth = 1.5; g.strokeStyle = '#d8261c'; g.stroke(); },
    // The valve is open
    modes: { [JET]: { shot: effect('flame', 0.34, (s) => { s.burst(0.32, 0.8, 'highpass', 1700, 2300, 0.9, 0, 0.05); s.tone('sine', 1320, 1380, 0.3, 0.12, 0, { attack: 0.06 }); s.burst(0.3, 0.4, 'lowpass', 640, 480, 0.8, 0, 0.06); }, { gate: 85, variants: 5, trim: 4 }) } },
    or: {
      // The rose of a watering can
      gear: (g) => { path(g, [[24, -2], [32, -8.6], [35, -8.6], [35, 8.6], [32, 8.6], [24, 2]], '#58b86a', LINE, 1.1); for (const y of [-5.6, 0, 5.6]) circle(g, 33.6, y, 1.2, '#173a20', 0); },
      bullet(r, b) { flying(r, b.x, b.y, b.k, b.i, [0xfff0a0, 0xff9a20, 0xb84010], 0.66); },
      sounds: { shot: effect('flame', 0.42, (s) => { for (let i = 0; i < 3; i++) s.burst(0.3, 0.3, 'bandpass', 900 + i * 700, 700 + i * 600, 1, i * 0.03, 0.08); s.burst(0.36, 0.3, 'lowpass', 420, 360, 0.8, 0, 0.1); }, { gate: 100, variants: 5, trim: 1 }) },
    },
  },
  {
    // Three heads on one neck
    art: (g) => { circle(g, 2, 0, 7.6, shade(g, 14, '#ff7a3a', '#5a1210'), 1.4); rr(g, 6, -3.4, 13, 6.8, 2.6, '#4a1a1c'); snout(g, 20, 8, 0.32); snout(g, 20, -8, -0.32); snout(g, 23, 0, 0); },
    bullet(r, b) {
      flying(r, b.x, b.y, b.k, b.i, [0xffb060, 0xff4a20, 0x8a1810], b.mode & JET ? 0.6 : 0.72);
      // Small eyes in front
      if (b.i % 5 === 0) for (const s of [-1, 1]) r.glow.put(r.atlas.dot, b.x - Math.sin(b.a) * 3 * s, b.y + Math.cos(b.a) * 3 * s, 0, 0.4, 0.4, 0xffe060, 0.9 * (1 - b.k));
    },
    sounds: { shot: effect('flame', 0.42, (s, v) => { for (let i = 0; i < 3; i++) s.growl(118 + i * 23 + v * 4, 92 + i * 19, 0.3, 0.55, [420 + i * 130, 1050 + i * 220], i * 0.035, 0.06); s.burst(0.36, 0.4, 'bandpass', 900, 620, 0.8, 0, 0.1); }, { gate: 95, variants: 5, trim: 2 }) },
  },
];

// ── Molotov ──────────────────────────────────────────────────────

/** Oil, tar, and a whole crate */
const DRINKS = { oil: { tex: 'pyroBottle', tint: 0xff8a20, size: 1 }, tar: { tex: 'brewTar', tint: 0x9a6ad0, size: 1.05 }, crate: { tex: 'brewCrate', tint: 0xffb040, size: 1.15 } } as const;
const inside = (mode: number) => (mode & CRATE ? DRINKS.crate : mode & TAR ? DRINKS.tar : DRINKS.oil);
const jug = (g: Ctx, glass: string, light: string, rag: string) => { rr(g, -2, -6, 15, 12, 4.5, glass); rr(g, 0, -4, 9, 3, 1.2, light, '', 0); rr(g, 12, -2.6, 7, 5.2, 1, glass); rr(g, 18, -3.2, 5, 6.4, 2, rag, undefined, 1); };
/** A bottle turns over in the air. What is in it shows. */
function bottle(r: Renderer, b: Flying): void {
  const { tex, tint, size } = inside(b.mode), h = Math.sin(Math.PI * Math.min(1, b.k)) * 46, spin = r.time * (b.mode & CRATE ? 7 : 13), y = b.y - h, fx = b.x + Math.cos(spin) * 12, fy = y + Math.sin(spin) * 12;
  r.shadows.put(r.atlas.shadow, b.x, b.y + 3, 0, (b.mode & CRATE ? 0.5 : 0.34) - h / 300);
  r.fxBatch.put(r.atlas.extra[tex]!, b.x, y, spin, (1 + h / 110) * size);
  tongue(r, fx, fy, 0.6, 3, 1);
  r.glow.put(r.atlas.glow, fx, fy, 0, 0.35, 0.35, tint, 0.8); r.lights.put(r.atlas.glow, b.x, b.y, 0, 2.6, 2.6, tint, 0.6);
  r.emit({ x: fx, y: fy, life: 0.22, size: 0.28, tint, glow: true });
}
/** If the next one is special, it hangs at the belt */
const served = (level: 3 | 4, every: number, { tex, tint }: (typeof DRINKS)[keyof typeof DRINKS]): NonNullable<LevelLook['frame']> => (r, _sim, p, _v, x, y) => {
  if (beatOf(p, slotOf(p, 'molotov'), level) < every - 1) return;
  const [bx, by] = beside(p, x, y, level === 3 ? 2.3 : -2.3, 24);
  r.fxBatch.put(r.atlas.extra[tex]!, bx, by, p.face + 1.2, 0.7);
  r.glow.put(r.atlas.glow, bx, by, 0, 0.26, 0.26, tint, 0.5);
};
const shards = (r: Renderer, x: number, y: number, tint: number, n: number) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); r.emit({ x, y, vx: Math.cos(a) * rnd(110, 260), vy: Math.sin(a) * rnd(110, 260), life: 0.32, size: 0.3, tint, glow: true }); } };
const glass = (s: Parameters<Effect['paint']>[0], f: number, at = 0) => { s.click(f, 0.6, at); for (let i = 0; i < 4; i++) s.ring(f * (1 + i * 0.31), 0.12, 0.09, at + i * 0.022, [1, 2.7]); };
const molotov: Looks = [
  {},
  {
    art: (g) => { jug(g, '#8a5a2a', '#d8a45a', '#e8dcc0'); rr(g, 2, -6, 5, 12, 0.6, '#f0e2c0', undefined, 0.8); circle(g, 4.5, 0, 1.6, '#c8341c'); },
    bullet: bottle,
    // A measuring stripe: this much is in it
    gear: (g) => { rr(g, -3, -8.4, 17, 3, 1, '#f0e2c0', LINE, 0.9); for (const x of [0, 4, 8, 12]) rr(g, x - 0.5, -8.2, 1, 2.2, 0, '#c8341c', '', 0); },
    forms: { [BREW.family](r, e) { ring(r, e.x, e.y, e.n, ORANGE, 0.4, 0.6, 0.6); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; r.emit({ tex: r.atlas.extra.pyroFlame!, x: e.x + Math.cos(a) * e.n * 0.4, y: e.y + Math.sin(a) * e.n * 0.4, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170 - 20, life: 0.35, size: 0.9, grow: -1.5, glow: true }); } } },
    formSounds: { [BREW.family]: effect('strike', 0.8, (s) => { s.driven(2, 0.9, (d) => { d.thump(74, 46, 0.6, 1.3, 0, 0.2); d.burst(0.6, 0.9, 'lowpass', 260, 900, 0.8, 0, 0.2); }); }, { trim: -1, room: 'near' }) },
    or: {
      // The seam of a football
      gear: (g) => { rr(g, -1, -1, 12, 2, 0.8, '#ffffff', '', 0); for (const x of [1, 4, 7, 9.6]) rr(g, x - 0.7, -3.2, 1.5, 6.4, 0.6, '#ffffff', LINE, 0.5); },
      bullet(r, b) { const h = Math.sin(Math.PI * Math.min(1, b.k)) * 46; r.glow.put(r.atlas.cut, b.x - Math.cos(b.a) * 26, b.y - h - Math.sin(b.a) * 26, b.a, 1.5, 1.1, 0xffd8a0, 0.55); bottle(r, b); },
      // A long, tight throw
      sounds: { shot: effect('gun', 0.5, (s) => { s.burst(0.4, 0.75, 'bandpass', 500, 2400, 1.4, 0, 0.06); s.tone('sine', 420, 880, 0.34, 0.12, 0.03, { attack: 0.08 }); s.thump(140, 90, 0.08, 0.6); }, { trim: -2 }) },
    },
  },
  {
    // Black glass with a light label
    art: (g) => { jug(g, '#2a2233', '#7a6a94', '#e8dcc0'); rr(g, 2, -6, 6, 12, 0.6, '#c8b8e0', undefined, 0.8); circle(g, 5, 0, 2, '#1a1420', 0); },
    frame: served(3, PIT.every, DRINKS.tar),
    // Tar runs down the neck
    gear: (g) => { path(g, [[11, -3.6], [19, -3.6], [19, 4], [17.4, 9], [15.8, 4], [14, 11], [12.4, 4], [11, 4]], '#17121c', '#6a5a80', 0.9); },
    forms: { [BREW.tar](r, e) { for (let i = 0; i < 12; i++) { const a = rnd(0, 6.28), v = rnd(60, 230); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.25, 0.45), size: rnd(0.5, 1.1), tint: 0x14101a, drag: 5 }); } shards(r, e.x, e.y, 0xb8a0e0, 4); } },
    // Dull and thick
    formSounds: { [BREW.tar]: effect('strike', 0.6, (s) => { glass(s, 1100); s.squelch(0.45, 1.1, 240, 0.03); s.squelch(0.3, 0.7, 170, 0.16); s.thump(110, 60, 0.2, 0.8); }, { trim: -1 }) },
    or: {
      // A plaster
      gear: (g) => { g.save(); g.translate(14, 0); g.rotate(0.6); for (const t of [0, Math.PI / 2]) { g.save(); g.rotate(t); rr(g, -6.5, -2.1, 13, 4.2, 2, '#f0c49a', LINE, 0.8); g.restore(); } rr(g, -2, -2, 4, 4, 0.8, '#fff0dc', '', 0); g.restore(); },
      forms: { [BREW.head](r, e, sim) {
        // Stars around the head
        r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.12, size: 0.7, tint: 0xffe0a0, glow: true });
        for (let i = 0; i < 6; i++) { const a = i * 1.047; r.emit({ tex: r.atlas.extra.ninjaStar!, x: e.x + Math.cos(a) * 14, y: e.y - 14 + Math.sin(a) * 7, vx: -Math.sin(a) * 60, vy: Math.cos(a) * 30 - 24, vr: 9, life: 0.6, size: 0.42, tint: 0xffe060, drag: 1 }); }
        quake(r, sim, e, 2);
      } },
      formSounds: { [BREW.head]: effect('strike', 0.5, (s) => { glass(s, 2100); s.knock([240, 390], 0.16, 1.1, 0); s.thump(180, 70, 0.14, 1); s.ring(980, 0.4, 0.1, 0.06, [1, 1.5]); }, { trim: -2, gate: 110 }) },
    },
  },
  {
    // Last orders: a crate full
    art: (g) => { rr(g, -4, -10, 25, 20, 2, '#a8703a'); for (const y of [-6, 0, 6]) { rr(g, -1, y - 2.4, 14, 4.8, 2, y ? '#4f9a5a' : '#c8542a', undefined, 1); rr(g, 12, y - 1.3, 6, 2.6, 0.8, '#e8dcc0', undefined, 0.8); } rr(g, 4, -10, 3, 20, 0.4, '#6e4420', undefined, 0.9); circle(g, 20, 0, 3, '#ff9a24'); },
    frame: served(4, LAST.every, DRINKS.crate),
    forms: { [BREW.crate](r, e, sim) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.13, size: 0.75, tint: 0xffc060, glow: true, alpha: 0.8 }); ring(r, e.x, e.y, 64, ORANGE, 0.2, 0.55); flames(r, e.x, e.y, 0, 3.14, 5, 280, 0.75); shards(r, e.x, e.y, 0xbfe8c0, 3); quake(r, sim, e, 2); } },
    formSounds: { [BREW.crate]: effect('strike', 0.55, (s, v) => { glass(s, 1700 + v * 260); s.driven(3, 0.9, (d) => { d.thump(135 + v * 8, 50, 0.26, 1.1, 0.01, 0.08); d.burst(0.3, 0.9, 'lowpass', 1500, 220, 0.8, 0.01); }); }, { gate: 60, trim: 0, variants: 4, room: 'near' }) },
  },
];

// ── Dragon cannon ────────────────────────────────────────────────

const maw = (g: Ctx, body: string, dark: string, trim: string, eye: string) => { circle(g, 2, 7.5, 6, dark, 1.4); rr(g, -8, -5.4, 32, 10.8, 3.4, shade(g, 26, body, dark)); for (const x of [-2, 7, 16]) rr(g, x, -6.6, 3.4, 13.2, 1, trim); path(g, [[22, -4.4], [38, -10], [32, -1.8], [32, 1.8], [38, 10], [22, 4.4]], body); for (const s of [-1, 1]) { path(g, [[31, s * 6.2], [33, s * 2.8], [35.4, s * 7]], '#fff4dc', LINE, 0.7); circle(g, 26, s * 3, 1.4, eye); } };
/** Two balls that circle around each other */
function pair(tints: readonly [number, number]): (r: Renderer, b: Flying) => void {
  return (r, b) => {
    if (b.mode & ANCIENT) return;
    const turn = r.time * 15 + b.i, cx = Math.cos(b.a), cy = Math.sin(b.a);
    for (const n of [0, 1]) {
      const at = (back: number) => Math.sin(turn - back * 0.45 + n * Math.PI) * 13;
      for (let k = 3; k >= 0; k--) r.glow.put(r.atlas.glow, b.x - cx * k * 9 - cy * at(k), b.y - cy * k * 9 + cx * at(k), 0, 0.5 - k * 0.1, 0.5 - k * 0.1, tints[n]!, 0.8 - k * 0.18);
      r.glow.put(r.atlas.glow, b.x - cy * at(0), b.y + cx * at(0), 0, 0.2, 0.2, 0xfff0c0, 1);
    }
    r.lights.put(r.atlas.glow, b.x, b.y, 0, 4.4, 4.4, ORANGE, 0.85);
  };
}
/** The dragon itself: a head, and a body of what it leaves behind for a moment */
function wyrm(r: Renderer, b: Flying): void {
  const wave = Math.sin(r.time * 13) * 7, x = b.x - Math.sin(b.a) * wave, y = b.y + Math.cos(b.a) * wave;
  r.emit({ tex: r.atlas.extra.wyrmBack!, x: x - Math.cos(b.a) * 12, y: y - Math.sin(b.a) * 12, rot: b.a, life: 0.42, size: 1.05, grow: -2.1, tint: 0xffffff, glow: true, drag: 0, alpha: 0.85 });
  r.glow.put(r.atlas.glow, x, y, 0, 0.8, 0.8, 0xff5a10, 0.55);
  r.glow.put(r.atlas.extra.wyrmHead!, x, y, b.a, 1.15, 1.15, 0xffffff, 1);
  r.lights.put(r.atlas.glow, b.x, b.y, 0, 6, 6, ORANGE, 0.95);
  if (Math.random() < 0.4) r.emit({ x, y, vx: rnd(-60, 60), vy: rnd(-60, 60), life: 0.4, size: 0.3, tint: 0xffc060, glow: true });
}
const twins = pair([0xff5a10, 0xffb030]);
/** One small ball, white-hot */
function coal(r: Renderer, b: Flying): void {
  if (b.mode & ANCIENT) return;
  for (let k = 4; k >= 0; k--) r.glow.put(r.atlas.glow, b.x - Math.cos(b.a) * k * 9, b.y - Math.sin(b.a) * k * 9, 0, 0.62 - k * 0.1, 0.62 - k * 0.1, k ? 0xff4010 : 0xff9a30, 0.85 - k * 0.16);
  r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.3, 0.3, 0xffffff, 1);
  r.lights.put(r.atlas.glow, b.x, b.y, 0, 4.4, 4.4, ORANGE, 0.85);
}
const dragon: Looks = [
  {},
  {
    // Still green, with two mouths
    art: (g) => { maw(g, '#58b86a', '#1f5234', '#d8f0a0', '#ffd34a'); for (const s of [-1, 1]) rr(g, 24, s * 2.4 - 1.3, 9, 2.6, 1, '#ff9a2a', undefined, 0.8); },
    bullet: twins,
    // Big lips and more teeth
    gear: (g) => { for (const k of [-1, 1]) { path(g, [[30, k * 5], [46, k * 14], [41, k * 5.4], [35, k * 3]], '#e8402a', LINE, 1.1); path(g, [[37, k * 6.4], [40.5, k * 3.4], [42, k * 8.6]], '#fffbe8', LINE, 0.6); } },
    sounds: { shot: effect('heavy', 0.95, (s) => { for (const [at, f] of [[0, 172], [0.09, 205]] as const) s.driven(4, 0.7, (d) => { d.thump(f, 64, 0.24, 0.9, at, 0.09); d.burst(0.45, 0.8, 'lowpass', 2500, 280, 0.8, at, 0.015); d.growl(f * 0.6, f * 0.42, 0.42, 0.5, [400, 960], at, 0.03); }); s.grains(7, 0.5, 0.16, 1000, 3200, 0.14); }, { room: 'near' }) },
    or: {
      // A heart that glows through the scales
      gear: (g) => { g.beginPath(); g.moveTo(1, 0); g.bezierCurveTo(4, -8, 13, -6, 13, 0); g.bezierCurveTo(13, 6, 4, 8, 1, 0); g.fillStyle = '#ff3a1a'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#fff0b0'; g.stroke(); flick(g, 9, 1, 2.2, '#ffd34a', '#fffbe0'); },
      bullet: coal,
      forms: { [DRAGON.heart](r, e) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.18, size: 1, tint: 0xffa040, glow: true, alpha: 0.9 }); flames(r, e.x, e.y, 0, 3.14, 6, 260, 0.9); embers(r, e.x, e.y, 0, 3.14, 4, 260); } },
      formSounds: { [DRAGON.heart]: effect('strike', 0.6, (s) => { s.driven(3, 0.9, (d) => { d.thump(150, 52, 0.3, 1.2); d.burst(0.34, 0.8, 'bandpass', 500, 1500, 0.8, 0.02, 0.04); }); s.growl(120, 70, 0.3, 0.4, [380, 820], 0.08, 0.06); }, { gate: 110, trim: -3 }) },
    },
  },
  {
    // Gold on gold
    art: (g) => { maw(g, '#ffd75a', '#a8641a', '#fff0b0', '#e0301c'); for (const [x, y] of [[-3, 11], [2, 13], [7, 11]] as const) { circle(g, x, y, 3, '#ffd75a', 1.1); circle(g, x, y, 1.3, '#fff4c0'); } },
    // Coins below the belly
    gear: (g) => { for (const [x, y] of [[-4, 12], [1, 14.4], [6, 12]] as const) { circle(g, x, y, 3.4, '#ffd75a', 1.1); circle(g, x, y, 1.5, '#fff4c0', 0); } },
    forms: { [DRAGON.coin](r, e) {
      // It rolls to its owner
      const far = e.n * 3, life = 0.42;
      r.emit({ tex: r.atlas.extra.hotCoin!, x: e.x, y: e.y, vx: (Math.cos(e.a) * far) / life, vy: (Math.sin(e.a) * far) / life, vr: 18, life, size: 1.1, drag: 0 });
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, vx: (Math.cos(e.a) * far) / life, vy: (Math.sin(e.a) * far) / life, life, size: 0.4, tint: GOLD, glow: true, drag: 0, alpha: 0.8 });
    } },
    formSounds: { [DRAGON.coin]: effect('load', 0.55, (s) => { s.ring(1240, 0.4, 0.2, 0, [1, 2.1, 3.3]); s.ring(1660, 0.35, 0.14, 0.08, [1, 2.1]); s.squelch(0.3, 0.3, 380, 0.05); }, { gate: 120, trim: 4 }) },
    or: {
      // Two blue footprints
      gear: (g) => { for (const [x, y] of [[-3, 10.6], [6, 13.6]] as const) { g.beginPath(); g.ellipse(x, y, 4, 2.3, 0, 0, 7); g.fillStyle = '#8fd8ff'; g.fill(); g.lineWidth = 0.9; g.strokeStyle = '#1c4a6e'; g.stroke(); for (const k of [-1.7, 0, 1.7]) circle(g, x + 4.8, y + k, 0.9, '#c8efff', 0.4); } },
      forms: { [DRAGON.flee](r, e) {
        // Drops of sweat
        for (const k of [-1, 0, 1]) r.emit({ x: e.x + k * 9, y: e.y - 16, vx: k * 70, vy: -80 + Math.abs(k) * 25, life: 0.45, size: 0.6, tint: 0x9adcff, glow: true, drag: 2 });
      } },
      formSounds: { [DRAGON.flee]: effect('hit', 0.36, (s, v) => { s.tone('triangle', 620 + v * 90, 1180 + v * 90, 0.2, 0.3, 0, { attack: 0.02, fm: [0.08, 14] }); s.burst(0.14, 0.2, 'bandpass', 900, 1900, 1.2, 0.02, 0.03); }, { gate: 160, trim: -5, variants: 3 }) },
    },
  },
  {
    // Black, with horns and an ember in every joint
    art: (g) => { maw(g, '#4a3a5a', '#16101c', '#ff6a2a', '#ffe060'); for (const s of [-1, 1]) path(g, [[24, s * 5], [14, s * 15], [19, s * 6]], '#f0e2c4'); },
    special: { [ANCIENT]: { bullet: wyrm } },
    frame(r, _sim, p, _v, x, y) {
      // Its eyes open the closer it comes
      const k = (beatOf(p, slotOf(p, 'dragon'), 4) + 1) / WYRM.every;
      for (const s of [-1, 1]) { const [ex, ey] = beside(p, x, y, s * 0.12, 46); r.glow.put(r.atlas.glow, ex, ey, 0, 0.1 + 0.16 * k, 0.1 + 0.16 * k, k >= 1 ? 0xffe060 : 0xff5a20, 0.4 + 0.6 * k); }
      if (k >= 1 && Math.random() < 0.3) { const [mx, my] = beside(p, x, y, 0, 48); r.emit({ tex: r.atlas.smoke, x: mx, y: my, vx: rnd(-20, 20), vy: -50, life: 0.5, size: 0.2, grow: 0.7, alpha: 0.4, tint: 0x6a5a6a }); }
    },
    forms: { [DRAGON.ancient](r, e, sim) { flames(r, e.x + Math.cos(e.a) * 40, e.y + Math.sin(e.a) * 40, e.a, 0.8, 14, 460, 1.1); r.light(e.x, e.y, 760, ORANGE, 0.4); quake(r, sim, e, 7); } },
    formSounds: { [DRAGON.ancient]: effect('special', 2, (s) => {
      s.driven(5, 0.9, (d) => { d.growl(74, 46, 1.35, 1, [260, 640], 0, 0.12); d.growl(112, 62, 1.1, 0.7, [420, 980], 0.08, 0.12); d.burst(1.2, 0.6, 'lowpass', 1500, 260, 0.8, 0.05, 0.1); });
      for (let i = 0; i < 4; i++) s.burst(0.28, 0.5, 'bandpass', 180, 460, 1, 0.55 + i * 0.34, 0.12);
    }, { room: 'far', deep: true, trim: 2 }) },
  },
];

// ── Fire dash ────────────────────────────────────────────────────

const mine = (p: Player) => p.abilities[0].id === 'firedash';
/** Flames at the feet for as long as they burn */
function feet(tint: number): NonNullable<LevelLook['frame']> {
  return (r, _sim, p, _v, x, y) => {
    if (!mine(p) || p.after[0] <= 0 || p.dash > 0) return;
    const k = Math.min(1, p.after[0] * 2);
    for (const s of [-1, 1]) { const [fx, fy] = beside(p, x, y, s * 1.9, 14); tongue(r, fx, fy + 6, 0.55 * k, s * 5 + p.id, 0.85); }
    r.glow.put(r.atlas.glow, x, y, 0, 0.6 * k, 0.6 * k, tint, 0.35);
  };
}
const launch = (r: Renderer, e: { x: number; y: number }, tint: number) => { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.16, size: 1.1, tint: 0xffd080, glow: true }); ring(r, e.x, e.y, 88, tint, 0.26, 0.8); flames(r, e.x, e.y, 0, 3.14, 10, 380, 0.95); r.stamp(r.atlas.extra.blackStar!, e.x, e.y, rnd(0, 6), 1, 0xffffff, 0.75); r.light(e.x, e.y, 560, tint, 0.35); };
const rocket = (more: Effect['paint'], trim = 0): Effect => effect('skill', 0.95, (s, v) => {
  s.driven(3.5, 0.9, (d) => { d.thump(135, 48, 0.3, 1.2, 0, 0.1); d.burst(0.24, 1, 'lowpass', 1900, 200, 0.8); d.burst(0.6, 0.7, 'bandpass', 420, 1700, 0.7, 0.05, 0.08); }); s.grains(8, 0.55, 0.2, 1100, 3300, 0.14); more(s, v);
}, { trim: 2 + trim });
const firedash: readonly LevelLook[] = [
  {},
  { used(r, e) { launch(r, e, ORANGE); }, sounds: { used: rocket(() => {}) } },
  {
    frame: feet(0xff7a18),
    forms: { [DASH.loop](r, e, sim) {
      // The inside glows up, from the edge to the middle
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.35, size: e.n / 34, tint: 0xff8a20, glow: true, alpha: 0.5 });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; r.emit({ tex: r.atlas.extra.pyroFlame!, x: e.x + Math.cos(a) * e.n * 0.8, y: e.y + Math.sin(a) * e.n * 0.8, vx: -Math.cos(a) * e.n * 2, vy: -Math.sin(a) * e.n * 2 - 30, life: 0.36, size: 1, grow: -1.4, glow: true }); }
      r.light(e.x, e.y, e.n * 4, ORANGE, 0.4); quake(r, sim, e, 4);
    } },
    formSounds: { [DASH.loop]: effect('special', 1, (s) => { s.driven(2.5, 0.9, (d) => { d.thump(82, 40, 0.7, 1.2, 0.05, 0.18); d.burst(0.85, 1, 'lowpass', 240, 1200, 0.8, 0, 0.3); }); s.grains(12, 0.6, 0.2, 900, 2800, 0.25); }, { room: 'near', trim: -1 }) },
  },
  {
    used(r, e) { launch(r, e, ORANGE); smoke(r, e.x, e.y, 7, 50, 0x9a9ca4, 0.4, 0.45); },
    forms: { [DASH.smoke](r, e) { smoke(r, e.x, e.y, 4, 36, 0xb0b4bc, 0.35); } },
    // Water on hot stones
    formSounds: { [DASH.smoke]: effect('skill', 1.1, (s) => { s.burst(1, 0.6, 'highpass', 3400, 1700, 0.7, 0, 0.08); s.burst(0.9, 0.35, 'bandpass', 900, 420, 0.8, 0.08, 0.15); s.grains(10, 0.6, 0.2, 1500, 3800, 0.02); }, { trim: -5 }) },
  },
  {
    used(r, e) { launch(r, e, WHITE); smoke(r, e.x, e.y, 7, 50, 0x9a9ca4, 0.4, 0.45); },
    frame(r, sim, p, v, x, y, dt) {
      feet(WHITE)(r, sim, p, v, x, y, dt);
      if (!mine(p) || p.dash <= 0) return;
      // A white head in front of the flames
      const cx = Math.cos(p.dashA), cy = Math.sin(p.dashA);
      r.glow.put(r.atlas.glow, x + cx * 12, y + cy * 12, 0, 0.75, 0.75, WHITE, 0.95);
      for (let i = 0; i < 3; i++) r.glow.put(r.atlas.cut, x + cx * (14 - i * 16), y + cy * (14 - i * 16), p.dashA, 1.5 - i * 0.3, 1.8 - i * 0.4, 0xffffff, 0.8 - i * 0.2);
      embers(r, x, y, p.dashA + Math.PI, 0.7, 3, 260, 0xfff0c0);
    },
    forms: { [DASH.blast](r, e, sim) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.13, size: 0.7, tint: WHITE, glow: true, alpha: 0.85 }); ring(r, e.x, e.y, 58, WHITE, 0.2, 0.6); flames(r, e.x, e.y, 0, 3.14, 5, 280, 0.8); r.light(e.x, e.y, 260, 0xffc080, 0.16); quake(r, sim, e, 2); } },
    formSounds: { [DASH.blast]: boom(150, 0.5, 0, 45) },
    sounds: { used: rocket((s) => { s.burst(0.6, 0.3, 'highpass', 2600, 4200, 0.8, 0.2, 0.1); s.tone('sine', 700, 1900, 0.55, 0.14, 0.05, { attack: 0.1 }); }, 1) },
  },
];

// ── Inferno ──────────────────────────────────────────────────────

/** Whoever has turned to ash: grey, a little crooked, less and less of them */
function statue(r: Renderer, u: Unit, x: number, y: number): void {
  const fade = Math.min(1, u.life * 3), old = 1 - Math.min(1, u.life / 3);
  r.zombies.put(r.atlas.extra.ashMan!, x, y, u.face, 1, 1, 0xffffff, fade);
  if (u.life > 2.4) r.glow.put(r.atlas.extra.ashCracks!, x, y, u.face, 1, 1, 0xff7a20, (u.life - 2.4) * 1.6);
  if (Math.random() < 0.05 + old * 0.12) r.emit({ x: x + rnd(-9, 9), y: y + rnd(-9, 9), vx: rnd(-14, 14), vy: rnd(8, 30), life: 0.6, size: rnd(0.25, 0.5), tint: ASH, drag: 1 });
}
/** The sun high over its owner, with rays that turn slowly. The one who stands under it stays free. */
function daylight(r: Renderer, z: Zone): void {
  const up = Math.min(1, (ZONES.sun.life - z.life) * 2 + 0.1), fade = Math.min(1, z.life * 2.5), y = z.y - 30 - 34 * up, k = 1 + 0.04 * Math.sin(r.time * 6);
  r.glow.put(r.atlas.ring, z.x, z.y, 0, z.r / 45, z.r / 45, DAWN, 0.13 * fade);
  for (let i = 0; i < 10; i++) { const a = i * 0.628 + r.time * 0.35; r.glow.put(r.atlas.cut, z.x + Math.cos(a) * 25, y + Math.sin(a) * 25, a, i % 2 ? 0.62 : 0.95, 0.6, 0xffc850, 0.75 * fade * up); }
  r.glow.put(r.atlas.glow, z.x, y, 0, 0.8 * k * up, 0.8 * k * up, 0xffa030, 0.75 * fade); r.glow.put(r.atlas.extra.sunDisc!, z.x, y, r.time * 0.2, up * k, up * k, 0xffffff, fade);
  r.lights.put(r.atlas.glow, z.x, z.y, 0, z.r / 16, z.r / 16, DAWN, 0.8 * fade);
}
const flash = (r: Renderer, x: number, y: number, tint: number, big: number) => { r.light(x, y, 1100, tint, 0.5); r.stamp(r.atlas.crater, x, y, rnd(0, 6), 2.2, 0x000000, 0.7); r.emit({ tex: r.atlas.glow, x, y, life: 0.26, size: big, tint, glow: true, alpha: 0.9 }); r.shake = Math.min(20, r.shake + 11); embers(r, x, y, 0, 3.14, 22, 560, 0xffa040); };
const inferno: readonly LevelLook[] = [
  {},
  {
    forms: { [SUN.kindled](r, e) { for (let i = 0; i < e.n * 2; i++) { const a = rnd(0, 6.28); flames(r, e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 60, a, 0.2, 1, 520, 1.1); } ring(r, e.x, e.y, 120 + e.n * 14, 0xffd070, 0.3, 0.7); } },
    // Dry wood
    formSounds: { [SUN.kindled]: effect('skill', 0.9, (s) => { for (let i = 0; i < 9; i++) s.crack(0.5 - i * 0.03, 900 + ((i * 7) % 5) * 330, 0.02 + i * 0.07, 0.012); s.grains(20, 0.7, 0.3, 800, 2900, 0.03); s.burst(0.8, 0.35, 'lowpass', 350, 1300, 0.8, 0, 0.25); }, { trim: 0 }) },
  },
  {
    forms: { [SUN.back](r, e) {
      const far = e.n * 2;
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.42, size: far / 45, grow: -(far / 45) * 2.2, tint: 0xffa040, glow: true, drag: 0, alpha: 0.8 });
      for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.28, d = far * rnd(0.75, 1); r.emit({ tex: r.atlas.extra.pyroFlame!, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vx: -Math.cos(a - 0.5) * d * 2.1, vy: -Math.sin(a - 0.5) * d * 2.1, life: 0.42, size: 0.95, grow: -1.1, glow: true, drag: 0 }); }
    } },
    formSounds: { [SUN.back]: effect('special', 0.75, (s) => { s.burst(0.62, 0.9, 'bandpass', 280, 1900, 1.1, 0, 0.5); s.tone('sine', 90, 210, 0.6, 0.4, 0, { attack: 0.4 }); s.thump(105, 45, 0.16, 1, 0.55); }, { room: 'far', trim: -1 }) },
  },
  {
    units: { ash: statue },
    forms: { [SUN.ash](r, e) { smoke(r, e.x, e.y, 4, 26, 0x6a6664, 0.45); } },
    formSounds: { [SUN.ash]: effect('strike', 0.6, (s) => { s.grains(24, 0.5, 0.5, 350, 1500, 0, 2.5, 0.02); s.burst(0.45, 0.4, 'lowpass', 900, 260, 0.8, 0, 0.03); }, { gate: 90, trim: -4 }) },
  },
  {
    used(r, e) { flash(r, e.x, e.y, DAWN, 3.8); ring(r, e.x, e.y, 200, WHITE, 0.4, 0.8); },
    forms: {
      [SUN.rise](r, e) { ring(r, e.x, e.y, ZONES.sun.radius, DAWN, 0.7, 0.5); },
      [SUN.ray](r, e, sim) {
        const p = sim.players[e.player];
        if (!p) return;
        const x = p.x, y = p.y - 60, a = Math.atan2(e.y - y, e.x - x), far = Math.hypot(e.x - x, e.y - y);
        for (let i = 0; i < 4; i++) r.emit({ tex: r.atlas.cut, x: x + Math.cos(a) * far * ((i + 0.5) / 4), y: y + Math.sin(a) * far * ((i + 0.5) / 4), rot: a, life: 0.16, size: Math.max(0.5, far / 150), tint: DAWN, glow: true, alpha: 0.65 });
        r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.14, size: 0.4, tint: WHITE, glow: true }); embers(r, e.x, e.y, a, 0.7, 3, 200, 0xffd880);
      },
    },
    formSounds: {
      // A deep, warm chord that rises
      [SUN.rise]: effect('special', 2.4, (s) => { for (const [f, v] of [[98, 0.4], [147, 0.3], [196, 0.26], [247, 0.2], [294, 0.16]] as const) { s.tone('triangle', f, f, 2.2, v, 0.02, { attack: 0.5 }); s.tone('sine', f * 2.003, f * 2.003, 1.9, v * 0.35, 0.1, { attack: 0.7 }); } }, { room: 'far', deep: true, trim: -1 }),
      [SUN.ray]: effect('strike', 0.32, (s) => { s.ring(1175, 0.28, 0.24, 0, [1, 1.5, 2]); s.burst(0.2, 0.4, 'bandpass', 2600, 1300, 1.4, 0, 0.01); }, { gate: 110, trim: -8, variants: 3 }),
    },
  },
];

// ── On the ground ────────────────────────────────────────────────

/** Black and shiny, lower than everybody who stands in it */
function pool(r: Renderer, z: Zone): void {
  const fade = Math.min(1, z.life * 1.5), seed = z.x * 0.07 + z.y * 0.03;
  r.things.put(r.atlas.extra.tarPool!, z.x, z.y, seed, z.r / 66, z.r / 66, 0xffffff, 0.92 * fade);
  for (let i = 0; i < 3; i++) { const k = (r.time * 0.45 + i / 3 + seed) % 1, a = seed + i * 2.4, d = z.r * 0.45; r.things.put(r.atlas.ring, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, 0, 0.05 + 0.13 * k, 0.05 + 0.13 * k, 0x8a7a9a, 0.7 * (1 - k) * fade); }
}
/** Low and grey, under the zombies, so that they and the acid stay visible */
function haze(r: Renderer, z: Zone): void {
  const fade = Math.min(1, z.life) * Math.min(1, (ZONES.smoke.life - z.life) * 4 + 0.2), seed = z.x + z.y;
  for (let i = 0; i < (r.lowEffects ? 1 : 3); i++) { const a = seed + i * 2.1 + r.time * 0.25, d = z.r * 0.55; r.things.put(r.atlas.smoke, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, a, z.r / 19, z.r / 19, 0xc4c8d4, 0.75 * fade); }
}

const cap = (g: Ctx, glassy: string, light: string) => { rr(g, -12, -5.5, 16, 11, 4, glassy); rr(g, 3, -2.8, 7, 5.6, 1.5, glassy); rr(g, 9, -3.4, 5, 6.8, 2, '#efe2c4', undefined, 1.1); rr(g, -9, -4, 9, 2.5, 1, light, '', 0); };
export const fire: LevelLooks = {
  weapons: { flamer, torch, flaregun, sprayer, molotov, dragon },
  abilities: { firedash, inferno },
  zones: { pitch: patch, flarelight: lit(SIGNAL), tar: pool, smoke: haze, sun: daylight },
  textures: {
    brewTar: [30, 16, (g) => cap(g, '#241d2c', 'rgba(180,150,220,.6)')],
    brewCrate: [36, 28, (g) => { rr(g, -15, -11, 28, 22, 2, '#a8703a'); for (const y of [-6.5, 0, 6.5]) rr(g, -11, y - 2.4, 17, 4.8, 2, y ? '#4f9a5a' : '#c8542a', undefined, 1); rr(g, -4, -11, 3, 22, 0.4, '#6e4420', undefined, 0.9); circle(g, 13, 0, 3, '#ffb030', 0.8); }],
    caramelPuddle: [56, 44, (g) => {
      g.beginPath(); for (let i = 0; i <= 30; i++) { const a = (i / 30) * 6.283, d = 1 + 0.16 * Math.sin(a * 5) + 0.08 * Math.sin(a * 3 + 1); g.lineTo(Math.cos(a) * 21 * d, Math.sin(a) * 15 * d); } g.closePath();
      g.fillStyle = 'rgba(224,142,40,.92)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(96,46,8,.95)'; g.stroke();
      g.beginPath(); g.ellipse(-9, -7, 7, 2.6, -0.3, 0, 7); g.fillStyle = 'rgba(255,236,170,.85)'; g.fill();
    }],
    // Seen from above, wings spread
    fireBird: [72, 78, (g) => {
      for (const s of [-1, 1]) for (const [k, fill] of [[1, '#d83a14'], [0.78, '#ff8a22'], [0.5, '#ffd860']] as const) { g.beginPath(); g.moveTo(10 * k, 0); g.quadraticCurveTo(16 * k, s * 22 * k, -4 * k, s * 36 * k); g.quadraticCurveTo(-2 * k, s * 24 * k, -14 * k, s * 24 * k); g.quadraticCurveTo(-6 * k, s * 14 * k, -16 * k, s * 10 * k); g.lineTo(-6 * k, 0); g.fillStyle = fill; g.fill(); }
      for (const y of [-5, 0, 5]) path(g, [[-6, y * 0.4], [-32, y * 1.6], [-20, y * 0.2]], y ? '#ff8a22' : '#ffd860', '', 0);
      path(g, [[-10, -4], [16, -4], [26, 0], [16, 4], [-10, 4]], '#ffe890', '', 0); circle(g, 18, 0, 4.4, '#fff6d0');
    }],
    shell155: [34, 14, (g) => { path(g, [[-14, -4], [4, -4.6], [14, 0], [4, 4.6], [-14, 4]], '#6f7d3e'); rr(g, -8, -4.3, 3, 8.6, 0, '#ffd34a', '', 0); }],
    blackStar: [96, 96, (g) => { g.fillStyle = 'rgba(10,6,4,.8)'; g.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, d = i % 2 ? 14 : 32 + ((i * 7) % 12); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fill(); }],
    hotCoin: [16, 16, (g) => { circle(g, 0, 0, 6, shade(g, 7, '#fff4b0', '#ff9a24'), 1.1); rr(g, -1.4, -3, 2.8, 6, 0.8, '#c8641a', '', 0); }],
    wyrmHead: [64, 44, (g) => {
      for (const s of [-1, 1]) { path(g, [[-8, s * 7], [-28, s * 18], [-14, s * 5]], '#ffd860', '', 0); path(g, [[4, s * 5], [22, s * 13], [28, s * 6], [14, s * 2]], '#ff7a1c', '', 0); }
      path(g, [[-20, -8], [2, -10], [18, -5], [26, 0], [18, 5], [2, 10], [-20, 8]], '#e8480f', '', 0); path(g, [[-14, -4], [4, -5], [18, 0], [4, 5], [-14, 4]], '#ffb030', '', 0);
      for (const s of [-1, 1]) circle(g, 5, s * 5, 2.4, '#fffbe0');
    }],
    wyrmBack: [36, 40, (g) => { for (const s of [-1, 1]) path(g, [[4, s * 6], [-14, s * 17], [-8, s * 4]], '#ffb030', '', 0); g.beginPath(); g.ellipse(0, 0, 14, 9.5, 0, 0, 7); g.fillStyle = '#d83c0c'; g.fill(); g.beginPath(); g.ellipse(1, 0, 9, 5, 0, 0, 7); g.fillStyle = '#ff9a28'; g.fill(); }],
    ashMan: [44, 44, (g) => { rr(g, 2, -15, 17, 7, 3.4, '#77736f'); rr(g, 0, 9, 14, 7, 3.4, '#6a6663'); g.beginPath(); g.ellipse(-2, 0, 9, 14, 0, 0, 7); g.fillStyle = '#827e79'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = LINE; g.stroke(); circle(g, 1, 0, 8, shade(g, 10, '#b4b0aa', '#726e6a'), 1.5); circle(g, 5, -3, 1.6, '#3c3836'); circle(g, 5, 3, 1.6, '#3c3836'); g.strokeStyle = '#4c4845'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-9, -8); g.lineTo(-3, -4); g.lineTo(-6, 2); g.lineTo(-1, 8); g.stroke(); }],
    ashCracks: [44, 44, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-9, -8); g.lineTo(-3, -4); g.lineTo(-6, 2); g.lineTo(-1, 8); g.moveTo(-3, -4); g.lineTo(4, -6); g.moveTo(-6, 2); g.lineTo(3, 3); g.moveTo(6, -12); g.lineTo(14, -11); g.stroke(); }],
    sunDisc: [40, 40, (g) => { circle(g, 0, 0, 14, shade(g, 15, '#fffbe6', '#ffb83a')); g.globalAlpha = 0.5; circle(g, -3, -2, 5, '#ffffff'); }],
    tarPool: [148, 148, (g) => {
      g.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.283, d = 60 + 5 * Math.sin(a * 5) + 4 * Math.sin(a * 3 + 1); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath();
      g.fillStyle = 'rgba(14,11,18,.92)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(70,58,84,.9)'; g.stroke();
      for (const [x, y, w] of [[-24, -26, 18], [22, 12, 13], [-10, 30, 10]] as const) { g.beginPath(); g.ellipse(x, y, w, w * 0.4, -0.5, 0, 7); g.fillStyle = 'rgba(150,135,175,.34)'; g.fill(); }
    }],
  },
};
