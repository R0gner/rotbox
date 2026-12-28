/** Machete and katana. The rules are in src/sim/levels/blades.ts. */
import { HORIZON, KATANA, LEAP, MACHETE, PATH, PETAL, PETALS, QUICK } from '../../sim/levels/blades';
import { beatOf } from '../../sim/levels/toolbox';
import { weapon } from '../../sim/content';
import type { FormEvent, Player, Sim } from '../../sim/sim';
import { effect } from '../../voices';
import { GRIP, WEAPON_H, WEAPON_W, circle, rr, type Ctx } from '../draw';
import type { Renderer } from '../renderer';
import type { LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const DARK = '#14181d', GREEN = 0x7be05a, PALE = 0xe4f4ff, GOLD = 0xffd884, PINK = 0xffa8cc;

function shape(g: Ctx, points: readonly (readonly [number, number])[], fill: string, line = DARK, lw = 1.3): void {
  g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = fill; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = line; g.lineJoin = 'round'; g.stroke(); }
}
/** A long thin cut from one place to another */
export function seam(r: Renderer, x: number, y: number, a: number, far: number, tint: number, life: number, wide = 1): void {
  r.emit({ tex: r.atlas.extra.seam!, x: x + (Math.cos(a) * far) / 2, y: y + (Math.sin(a) * far) / 2, rot: a, life, size: far / 200, tint, glow: true, drag: 0, grow: wide - 1 });
}
function leaves(r: Renderer, x: number, y: number, a: number, n: number, tint: number, glow = false): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-0.8, 0.8), v = rnd(70, 210); r.emit({ tex: r.atlas.extra.leaf!, x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, rot: rnd(0, 6), vr: rnd(-9, 9), life: rnd(0.3, 0.6), size: rnd(0.6, 1), tint, glow, alpha: 0.85, drag: 3 }); }
}
const cuts = (tint: number, foliage: number, glow = false) => (r: Renderer, _p: Player, marks: readonly { x: number; y: number }[], _hits: number, x: number, y: number): void => {
  for (const m of marks.slice(0, 6)) {
    const a = Math.atan2(m.y - y, m.x - x);
    r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: a - Math.PI / 2 + rnd(-0.3, 0.3), life: 0.13, size: 0.5, grow: 1.4, tint: 0xffffff, glow: true });
    leaves(r, m.x, m.y, a, foliage, tint, glow);
  }
};
/** How fast the path has become: leaves around the feet, one for every cut that counts */
const wind = (tint: number) => (r: Renderer, _sim: Sim, p: Player, _v: unknown, x: number, y: number): void => {
  const n = beatOf(p, p.active, 2);
  for (let i = 0; i < n; i++) {
    const a = r.time * 5 + (i / PATH.most) * Math.PI * 2;
    r.fxBatch.put(r.atlas.extra.leaf!, x + Math.cos(a) * 25, y + Math.sin(a) * 25, a + 1.9, 1, 1, tint, n >= PATH.most ? 1 : 0.65);
  }
};

function katanaArt(g: Ctx, wrap: string, guard: string, steel: string, edge: string): void {
  rr(g, -5, -2.1, 16, 4.2, 1.6, wrap); for (let i = 0; i < 4; i++) rr(g, -3 + i * 3.3, -2.1, 1, 4.2, 0.3, guard, '', 0);
  rr(g, 10, -5, 3.2, 10, 1.2, guard, DARK, 1);
  g.beginPath(); g.moveTo(13, -2.1); g.quadraticCurveTo(46, -5.2, 76, 2.4); g.quadraticCurveTo(44, 0.8, 13, 2.3); g.closePath(); g.fillStyle = steel; g.fill(); g.lineWidth = 1.1; g.strokeStyle = DARK; g.stroke();
  g.beginPath(); g.moveTo(14, 0.7); g.quadraticCurveTo(45, -1.4, 72, 2); g.lineWidth = 1.2; g.strokeStyle = edge; g.stroke();
}
/** The sheath at the hip, over the blade, in the same curve as the usual one */
const sheath = (body: string, band: string, bloom = '') => (g: Ctx): void => {
  g.beginPath(); g.moveTo(13, -3.7); g.quadraticCurveTo(46, -6.7, 79, 0.5); g.lineTo(78, 5); g.quadraticCurveTo(44, 2.5, 13, 3.7); g.closePath();
  g.fillStyle = body; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke();
  for (const x of [13, 27, 70]) rr(g, x, x > 60 ? -2.6 : -4.4, 3.4, 7.6, 1, band, undefined, 0.9);
  if (bloom) for (const [x, y] of [[38, -2.6], [50, -1.6], [61, 0.4]] as const) circle(g, x, y, 1.9, bloom, 0.5);
};
const inSheath = (draw: (g: Ctx) => void): [number, number, (g: Ctx) => void] => [WEAPON_W, WEAPON_H, (g) => { g.translate(GRIP - WEAPON_W / 2, 0); draw(g); }];

/** The next cut reaches far: light at the guard, and for its owner a thin line to where it ends */
const reaches = (tint: number) => (r: Renderer, _sim: Sim, p: Player, v: { weapon: { visible: boolean } }, x: number, y: number): void => {
  if (beatOf(p, p.active, 3) < HORIZON.every - 1 || !v.weapon.visible) return;
  const beat = 0.75 + 0.25 * Math.sin(r.time * 7), a = p.face + 0.5, c = Math.cos(p.face), s = Math.sin(p.face), far = weapon('katana').range! * HORIZON.range;
  r.glow.put(r.atlas.glow, x + Math.cos(a) * 24, y + Math.sin(a) * 24, 0, 0.5 * beat, 0.5 * beat, tint, 0.9);
  if (r.isOwn(p)) r.hud.moveTo(x + c * 40, y + s * 40).lineTo(x + c * far, y + s * far).stroke({ width: 2, color: tint, alpha: 0.3 });
};
function petal(r: Renderer, x: number, y: number, n: number, far: number): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), d = rnd(0, far); r.emit({ tex: r.atlas.extra.petal!, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: rnd(-25, 25), vy: rnd(10, 45), rot: a, vr: rnd(-3, 3), life: rnd(0.45, 0.8), size: rnd(0.7, 1.1), tint: i % 3 ? PINK : 0xffffff, alpha: 0.9, drag: 1 }); }
}
/** One long line to the horizon */
const horizon = (r: Renderer, e: FormEvent): void => {
  const far = weapon('katana').range! * HORIZON.range + 14;
  seam(r, e.x, e.y, e.a, far, 0xffffff, 0.2);
  for (const s of [-1, 1]) seam(r, e.x - Math.sin(e.a) * s * 9, e.y + Math.cos(e.a) * s * 9, e.a, far * 0.9, GOLD, 0.3);
};
/** A bow of steel behind the back */
const backwards = (r: Renderer, e: FormEvent): void => {
  for (let i = -2; i <= 2; i++) { const a = e.a + i * 0.42, far = 66 - Math.abs(i) * 5; r.emit({ tex: r.atlas.extra.seam!, x: e.x + Math.cos(a) * far, y: e.y + Math.sin(a) * far, rot: a + Math.PI / 2, life: 0.16 + (i + 2) * 0.015, size: 0.2, tint: i ? 0x9fd4ff : 0xffffff, glow: true, drag: 0 }); }
};
/** The cut that opens late, and the two halves of the line drifting apart */
const opening = (tint: number) => (r: Renderer, e: { x: number; y: number; a: number }): void => {
  for (const s of [-1, 1]) r.emit({ tex: r.atlas.extra.seam!, x: e.x, y: e.y, vx: Math.cos(e.a) * 34 * s, vy: Math.sin(e.a) * 34 * s, rot: e.a + Math.PI / 2, life: 0.22, size: 0.27, tint: s < 0 ? 0xffffff : tint, glow: true, drag: 2 });
  for (let i = 0; i < 4; i++) { const a = e.a + rnd(-0.4, 0.4), v = rnd(110, 260); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.15, 0.3), size: rnd(0.3, 0.6), tint: 0xc01020, stain: !i }); }
};

function heart(g: Ctx, x: number, y: number, k: number): void {
  g.beginPath(); g.moveTo(x, y + 6 * k); g.bezierCurveTo(x - 10 * k, y, x - 6 * k, y - 8 * k, x, y - 3 * k); g.bezierCurveTo(x + 6 * k, y - 8 * k, x + 10 * k, y, x, y + 6 * k); g.closePath();
  g.fillStyle = '#ff4a68'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#4a0f1c'; g.stroke();
}

export const blades: LevelLooks = {
  textures: {
    heart: [18, 16, (g) => heart(g, 0, 0, 0.9)],
    sheath2: inSheath(sheath('#dfe6ef', '#7f93ad')), sheath3: inSheath(sheath('#8f1a2a', '#ffcf5a')), sheath4: inSheath(sheath('#2f1734', '#ffb8d6', '#ff8fc0')),
    arm: [26, 12, (g) => { rr(g, -11, -3, 15, 6, 2.6, '#6f8f58', DARK, 1.1); circle(g, 6, 0, 4, '#86a868', 1.1); circle(g, -11, 0, 2.6, '#a51c1c', 0.6); }],
    seam: [200, 7, (g) => { g.beginPath(); g.moveTo(-99, 0); g.quadraticCurveTo(0, -4.4, 99, 0); g.quadraticCurveTo(0, 4.4, -99, 0); g.fillStyle = '#fff'; g.fill(); }],
    leaf: [14, 8, (g) => { g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(0, -5, 6, 0); g.quadraticCurveTo(0, 5, -6, 0); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 0.7; g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.moveTo(-6, 0); g.lineTo(5, 0); g.stroke(); }],
    petal: [12, 10, (g) => { g.beginPath(); g.moveTo(-5, 0); g.quadraticCurveTo(-1, -5.5, 5, -2); g.lineTo(3, 0); g.lineTo(5, 2); g.quadraticCurveTo(-1, 5.5, -5, 0); g.fillStyle = '#fff'; g.fill(); }],
  },
  weapons: {
    machete: [
      {},
      {
        // A green cord around the grip that hangs down, and a wider blade
        art: (g) => { shape(g, [[-3, 2], [-12, 5], [-9, 7], [-15, 11], [-6, 8], [0, 3]], '#4fae3c', '#1c3d16', 0.9); rr(g, -3, -2.6, 13, 5.2, 1.6, '#3c8a30'); for (let i = 0; i < 3; i++) rr(g, i * 3.2, -2.6, 1.1, 5.2, 0.3, '#a4e07a', '', 0); shape(g, [[10, -3], [38, -5.6], [48, -1.5], [44, 4.4], [10, 3]], '#c6d2dd'); rr(g, 14, 0.8, 26, 1, 0.5, '#7f8d9c', '', 0); },
        trail: { tint: 0xc8f0b0, to: 48 },
        frame: wind(0x6fc24e),
        strike: cuts(0x5fae44, 2),
        sounds: { swing: effect('swing', 0.28, (s) => { s.burst(0.15, 0.6, 'bandpass', 1300, 3300, 1.6, 0, 0.03); s.grains(5, 0.14, 0.25, 2400, 5200, 0.05, 3); }, { trim: 1 }) },
        // Two fresh leaves
        gear: (g) => { for (const s of [-1, 1]) { g.save(); g.translate(17, s * 4); g.rotate(s * 0.9); g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(4, -5, 11, 0); g.quadraticCurveTo(4, 5, -2, 0); g.fillStyle = '#6fe04a'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#1c3d16'; g.stroke(); g.restore(); } },
        or: {
          // A heart, and hearts that rise where only two meet
          gear: (g) => heart(g, 18, 0, 1.15),
          forms: { [MACHETE.solo](r, e) { r.emit({ tex: r.atlas.extra.heart!, x: e.x + rnd(-6, 6), y: e.y - 8, vy: -70, vx: rnd(-14, 14), life: 0.5, size: 1, drag: 2 }); seam(r, e.x - Math.cos(e.a + 0.5) * 26, e.y - Math.sin(e.a + 0.5) * 26, e.a + 0.5, 52, 0xff8aa0, 0.14); } },
          formSounds: { [MACHETE.solo]: effect('strike', 0.24, (s) => { s.squelch(0.16, 0.6, 500); s.thump(120, 60, 0.1, 0.9); s.thump(110, 55, 0.1, 0.6, 0.11); }, { trim: -4, gate: 110 }) },
        },
      },
      {
        // Teeth along the back, notched and stained
        art: (g) => { rr(g, -4, -2.8, 14, 5.6, 1.6, '#5a2a1c'); for (let i = 0; i < 3; i++) rr(g, -1 + i * 3.2, -2.8, 1.1, 5.6, 0.3, '#d8a070', '', 0); shape(g, [[10, -3.4], [15, -8.6], [18, -4.2], [23, -9.4], [26, -4.8], [31, -10], [34, -5.4], [39, -10.2], [43, -5.6], [53, -1], [48, 5.4], [10, 3.4]], '#b4bfca'); shape(g, [[30, 4.2], [49, 4.8], [53, -1], [44, 2.2]], '#a32a2a', '', 0); },
        trail: { tint: 0xffc0a8, to: 53 },
        strike: cuts(0x8a2020, 2),
        forms: {
          // The arm flies off in a bow and stays on the ground
          [MACHETE.lop](r, e) {
            r.emit({ tex: r.atlas.extra.arm!, x: e.x, y: e.y, vx: Math.cos(e.a + 0.5) * 260, vy: Math.sin(e.a + 0.5) * 260, rot: e.a, vr: 14, life: 0.7, size: 1, drag: 3.4 });
            r.stamp(r.atlas.extra.arm!, e.x + Math.cos(e.a + 0.5) * 68, e.y + Math.sin(e.a + 0.5) * 68, e.a + 2, 1, 0x9a9a9a, 0.85);
            for (let i = 0; i < 8; i++) { const a = e.a + rnd(-0.6, 0.9), v = rnd(100, 300); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.2, 0.4), size: rnd(0.4, 0.9), tint: 0xb01018, stain: i < 3 }); }
          },
        },
        formSounds: { [MACHETE.lop]: effect('strike', 0.4, (s) => { s.squelch(0.2, 0.9, 620); s.crack(0.5, 1500); s.thump(170, 70, 0.14, 0.8, 0.01); s.squelch(0.14, 0.4, 420, 0.16); }, { trim: -2, gate: 160 }) },
        // Somebody's hand still holds on
        gear: (g) => { rr(g, 32, -3, 9, 6, 2, '#6f8f58', DARK, 1); circle(g, 42, 0, 4.6, '#9cc47c', 1.1); for (const y of [-2.6, 0, 2.6]) rr(g, 43.4, y - 1, 5, 2, 1, '#9cc47c', DARK, 0.7); },
        or: {
          // A price tag
          gear: (g) => { shape(g, [[31, 0], [35, -5.4], [49, -5.4], [49, 5.4], [35, 5.4]], '#ffd23c', '#4a3208', 1.1); circle(g, 35, 0, 1.2, '#4a3208', 0); circle(g, 40, -2.2, 1.5, '#d42a3a', 0); circle(g, 45, 2.2, 1.5, '#d42a3a', 0); g.beginPath(); g.moveTo(45.4, -3.4); g.lineTo(39.6, 3.4); g.lineWidth = 1.2; g.strokeStyle = '#d42a3a'; g.stroke(); },
          forms: { [MACHETE.bulk](r, e) { for (let i = 0; i < Math.min(3, e.n); i++) seam(r, e.x - Math.cos(e.a + i * 0.7) * 20, e.y - Math.sin(e.a + i * 0.7) * 20, e.a + i * 0.7, 40, 0xffd23c, 0.12 + i * 0.03, 0.8); } },
          formSounds: { [MACHETE.bulk]: effect('strike', 0.26, (s, n) => { for (let i = 0; i < 3; i++) s.squelch(0.1, 0.5, 560 + (n % 3) * 60, i * 0.035); s.ring(1320, 0.18, 0.07, 0.02); }, { trim: -5, gate: 110 }) },
        },
      },
      {
        // Black like obsidian, only the edge is green light
        art: (g) => { rr(g, -4, -2.8, 14, 5.6, 1.6, '#18241a'); shape(g, [[-4, 0], [-10, -5], [-8, 0], [-10, 5]], '#63d84a'); shape(g, [[10, -4], [16, -10], [19, -5], [32, -8.5], [48, -7.5], [60, -1.5], [52, 6.4], [10, 4]], '#141a18', '#2b3b2c'); shape(g, [[12, 3.2], [51, 5.4], [59, -1.4], [47, 1.6], [13, 1.2]], '#8dff5c', '', 0); circle(g, 12, -0.6, 2, '#d8ff9a', 0.8); },
        trail: { tint: 0x8dff5c, to: 60, alpha: 1 },
        strike: cuts(GREEN, 2, true),
        special: { [LEAP]: { strike(r, p, _marks, _hits, x, y) { r.emit({ tex: r.atlas.ring, x, y, life: 0.2, size: 0.3, grow: 5, tint: GREEN, glow: true, alpha: 0.5 }); leaves(r, x, y, p.face, 6, GREEN, true); leaves(r, x, y, p.face + Math.PI, 3, GREEN, true); } } },
        modes: { [LEAP]: { swing: effect('swing', 0.36, (s) => { s.thump(150, 66, 0.16, 1.4); s.knock([190, 310], 0.1, 0.8, 0.01); s.burst(0.18, 0.5, 'bandpass', 800, 3000, 1.4, 0, 0.05); }, { trim: 6 }) } },
      },
    ],
    katana: [
      {},
      {
        // White wrapping and a polished blade
        extra: 'sheath2', art: (g) => katanaArt(g, '#e9edf4', '#7f93ad', '#fbfdff', '#8cc8f0'),
        trail: { tint: 0xf2fbff, keep: 0.1 },
        // Snippets of paper
        strike(r, _p, marks) { for (const m of marks.slice(0, 5)) for (let i = 0; i < 2; i++) r.emit({ tex: r.atlas.extra.petal!, x: m.x, y: m.y, vx: rnd(-80, 80), vy: rnd(-90, 30), rot: rnd(0, 6), vr: rnd(-8, 8), life: rnd(0.3, 0.55), size: rnd(0.5, 0.8), tint: 0xffffff, drag: 3 }); },
        forms: { [KATANA.open]: opening(PALE) },
        // Nothing for a moment, then it opens
        formSounds: { [KATANA.open]: effect('strike', 0.3, (s) => { s.burst(0.05, 0.6, 'highpass', 3400, 5200, 0.9); s.ring(2300, 0.22, 0.08, 0.005, [1, 2.76]); s.squelch(0.12, 0.35, 800, 0.02); }, { trim: -5, gate: 70 }) },
        // A sheet of paper with a cut in it
        gear: (g) => { shape(g, [[17, -6.6], [30, -7.4], [31, 5.4], [18, 6.2]], '#ffffff', '#5a6472', 1); g.beginPath(); g.moveTo(20, 3); g.lineTo(28.4, -4); g.lineWidth = 1.6; g.strokeStyle = '#e02a3a'; g.stroke(); },
        or: {
          // Two arrows ahead, and the second cut crosses the first
          gear: (g) => { for (const x of [17, 24]) shape(g, [[x, -6], [x + 5, 0], [x, 6], [x + 3.6, 6], [x + 8.6, 0], [x + 3.6, -6]], '#ff9a2e', '#4a1f08', 0.9); },
          special: { [QUICK]: { strike(r, p, marks, _hits, x, y) { for (const m of marks.slice(0, 5)) { const a = Math.atan2(m.y - y, m.x - x) - 0.8; seam(r, m.x - Math.cos(a) * 24, m.y - Math.sin(a) * 24, a, 48, 0xffb868, 0.15); } if (!marks.length) seam(r, x + Math.cos(p.face) * 34, y + Math.sin(p.face) * 34, p.face, 50, 0xffb868, 0.12, 0.7); } } },
          modes: { [QUICK]: { swing: effect('swing', 0.24, (s) => { s.burst(0.1, 0.6, 'bandpass', 2600, 6200, 1.7, 0, 0.01); s.ring(2600, 0.16, 0.08, 0.01, [1, 2.76]); }, { trim: 0 }) } },
        },
      },
      {
        // Red lacquer and a guard of gold
        extra: 'sheath3', art: (g) => { katanaArt(g, '#a81f30', '#ffcf5a', '#f3f7fc', '#ffcf5a'); shape(g, [[-5, 0], [-13, 4], [-10, 6], [-16, 10], [-7, 8], [-3, 2]], '#ffcf5a', '#5a3208', 0.8); },
        trail: { tint: 0xffe8b8, keep: 0.13 },
        frame: reaches(GOLD),
        // The sun on the horizon
        gear: (g) => { g.beginPath(); g.arc(53, 1.6, 6.8, Math.PI, 0); g.closePath(); g.fillStyle = '#ff9a2e'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#4a1f08'; g.stroke(); rr(g, 42, 1, 22, 2.4, 1, '#ffe08a', '#4a1f08', 0.8); },
        forms: { [KATANA.far]: horizon },
        or: {
          // The mirror of a car
          gear: (g) => { rr(g, 44, -7, 19, 11, 4, '#2b2f3a', DARK, 1); rr(g, 46, -5, 15, 7, 2.6, '#a9e0ff', '', 0); g.beginPath(); g.moveTo(49, 1); g.lineTo(53, -4); g.lineWidth = 1.3; g.strokeStyle = '#ffffff'; g.stroke(); },
          forms: { [KATANA.behind]: backwards },
          formSounds: { [KATANA.behind]: effect('swing', 0.24, (s) => { s.burst(0.14, 0.4, 'bandpass', 4200, 1600, 1.6, 0.03, 0.03); s.ring(1480, 0.14, 0.05, 0.04); }, { trim: -6, gate: 90 }) },
        },
        formSounds: { [KATANA.far]: effect('special', 0.6, (s) => { s.crack(0.35, 3000); s.burst(0.24, 0.7, 'bandpass', 5200, 900, 1.3, 0.02, 0.01); s.ring(1760, 0.5, 0.14, 0.02, [1, 2.76, 5.4]); s.thump(200, 70, 0.14, 0.5, 0.05); }, { trim: -3, room: 'near' }) },
      },
      {
        // Blossoms run along the blade
        extra: 'sheath4', art: (g) => { katanaArt(g, '#5c2350', '#ffb8d6', '#fff2f8', '#ff6fae'); for (const [x, y, k] of [[20, -5.4, 2.6], [31, 3.4, 2], [44, -6, 2.3], [58, 3.6, 1.8]] as const) { for (let i = 0; i < 5; i++) circle(g, x + Math.cos(i * 1.257) * k, y + Math.sin(i * 1.257) * k, k * 0.72, '#ff8fc0', 0.4); circle(g, x, y, k * 0.5, '#fff3a8', 0); } },
        trail: { tint: 0xffc4e0, alpha: 1, keep: 0.15 },
        special: { [PETAL]: { strike(r, _p, _marks, _hits, x, y) { petal(r, x, y, 10, PETALS.r); } } },
        modes: { [PETAL]: { swing: effect('swing', 0.42, (s) => { s.burst(0.16, 0.5, 'bandpass', 1800, 5200, 1.5, 0, 0.03); s.tone('sine', 1175, 1568, 0.34, 0.12, 0.02, { attack: 0.03 }); }, { trim: -1 }) } },
        forms: {
          [KATANA.petals](r, e) {
            r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: 0.6, grow: 6, tint: PINK, glow: true, alpha: 0.5, drag: 0 });
            for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28 + rnd(-0.2, 0.2), d = rnd(40, PETALS.r); r.emit({ tex: r.atlas.extra.seam!, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, rot: rnd(0, 6.28), life: 0.16 + (i % 5) * 0.03, size: 0.24, tint: i % 2 ? PINK : 0xffffff, glow: true, drag: 0 }); }
            petal(r, e.x, e.y, 12, PETALS.r);
          },
        },
        formSounds: { [KATANA.petals]: effect('strike', 0.75, (s) => { s.tone('sine', 880, 1175, 0.5, 0.16, 0, { attack: 0.05, fm: [0.01, 3] }); for (let i = 0; i < 5; i++) s.burst(0.05, 0.4, 'highpass', 3000 + i * 300, 5600, 0.9, 0.04 + i * 0.045); }, { trim: -3, gate: 120, room: 'near' }) },
      },
    ],
  },
};
