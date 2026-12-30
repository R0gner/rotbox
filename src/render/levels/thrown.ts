/** Shuriken, kunai, axe and fuma from level II on. The rules are in src/sim/levels/thrown.ts. */
import { AXE, BANG, DANDELION, DRAWS, FERRIS, FLOP, FUMA, GIANT, GONE1, GONE2, KUNAI, LINES, MOON, ROLLING, SAWS, SHURIKEN, WIDE, moonAt } from '../../sim/levels/thrown';
import { beatOf } from '../../sim/levels/toolbox';
import { tierIn } from '../../sim/rung';
import type { FormEvent } from '../../sim/sim';
import type { Zone } from '../../sim/units';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { poly, spin, star } from '../looks/ninja';
import type { Renderer } from '../renderer';
import { tierOf } from '.';
import { seam } from './blades';
import type { Forked } from '../../sim/rung';
import type { Flying, LevelLook, LevelLooks } from './types';

type Weapon = readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[];

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const RED = 0xff5a6a, GOLD = 0xffd35a, BLUE = 0x7cc4ff, YELLOW = 0xffe640, ICE = 0xa8ecff, EMBER = 0xff7a3a, WHITE = 0xffffff;

// ── Pictures, each around the middle, pointing right ─────────────

const stars: readonly ((g: Ctx) => void)[] = [
  (g) => { star(g, 4, 11, 3.4, '#dfe7f1', 2); poly(g, [[-2, 2], [-9, 7], [-7, 9], [-11, 11], [-4, 10], [0, 4]], '#e0344a', 0.8); g.lineWidth = 1.8; g.strokeStyle = '#e0344a'; g.beginPath(); g.arc(0, 0, 3.2, 0, 7); g.stroke(); },
  (g) => { star(g, 6, 11.5, 4.6, '#ffcf52', 1.8); star(g, 6, 6.5, 2.6, '#fff1b4', 1.2); },
  (g) => { star(g, 8, 11.8, 5, '#1d2f66', 2); star(g, 4, 11.4, 2.4, '#a9dcff', 1.2); circle(g, 0, 0, 2, '#ffffff', 0); },
];
function kunai(g: Ctx, steel: string, wrap: string, wide: number): void {
  g.strokeStyle = steel; g.lineWidth = 1.8; g.beginPath(); g.arc(-10.5, 0, 2.6, 0, 7); g.stroke();
  rr(g, -8, -1.7, 9.5, 3.4, 1, wrap, '#14181d', 0.9); poly(g, [[1, -1.8], [4.5, -wide], [14, 0], [4.5, wide], [1, 1.8]], steel, 1);
}
/** A sheet of paper with a sign on it that hangs from the grip */
const sheet = (g: Ctx, paper: string, ink: string) => { poly(g, [[-13, 2.4], [-5, 1.6], [-4, 6.4], [-13.4, 7]], paper, 0.8); g.strokeStyle = ink; g.lineWidth = 1.1; g.beginPath(); g.moveTo(-11.4, 4.6); g.lineTo(-6, 4); g.moveTo(-9.6, 3); g.lineTo(-9, 6); g.stroke(); };
const kunais: readonly ((g: Ctx) => void)[] = [
  (g) => { kunai(g, '#e4ebf4', '#3f5f8a', 3.4); for (const s of [-1, 1]) poly(g, [[5, s * 3], [1.4, s * 6.4], [3, s * 2.4]], '#9fb0c4', 0.8); },
  (g) => { sheet(g, '#fff4d8', '#d02838'); kunai(g, '#d5deea', '#d02838', 4.6); },
  (g) => { sheet(g, '#ffe640', '#7a3a00'); kunai(g, '#fff6b8', '#2c2c34', 4); for (const s of [-1, 1]) poly(g, [[2, s * 1.8], [3.4, s * 6.4], [10.5, s * 6.2], [5.4, s * 4]], '#ffd21e', 0.9); },
];
function axe(g: Ctx, handle: string, head: string, edge: string, k = 1): void {
  g.save(); g.scale(k, k);
  rr(g, -12, -2, 22, 4, 1.4, handle, '#14181d', 1); poly(g, [[2, -2], [0, -11], [7, -13.4], [13.5, -8], [13, -1], [7, -2]], head); poly(g, [[3, 2], [6, 8.5], [11.5, 2]], head, 1);
  g.beginPath(); g.moveTo(0.6, -11); g.lineTo(7, -13); g.lineTo(13, -7.8); g.lineTo(12.6, -2); g.lineWidth = 2; g.strokeStyle = edge; g.stroke(); g.restore();
}
const axes: readonly ((g: Ctx) => void)[] = [
  (g) => { axe(g, '#a8703a', '#d4dce6', '#ffffff'); for (const x of [-8, -5]) rr(g, x, -2.4, 1.6, 4.8, 0.4, '#f0d8a0', '', 0); },
  (g) => { axe(g, '#3a2020', '#8f3a34', '#ff9a4a'); g.strokeStyle = '#ffcf7a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(5, -10); g.lineTo(7, -7); g.lineTo(5.5, -4.5); g.stroke(); },
  (g) => { axe(g, '#2b3550', '#6fa8c8', '#dcfaff'); poly(g, [[6, -13], [10, -16], [10.5, -11]], '#dcfaff', 0.8); circle(g, 5.5, 0, 2, '#dcfaff', 0.8); },
];
function wheel(g: Ctx, k: number, arms: string, light: string, ring: string, bend: number): void {
  star(g, 4, 25.5 * k, 7.6 * k, arms, 4.6 * k);
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * 1.571); poly(g, [[5 * k, -1.6 * k], [20 * k, bend * k], [5 * k, 2 * k]], light, 0.6); g.restore(); }
  g.strokeStyle = ring; g.lineWidth = 2.4 * k; g.beginPath(); g.arc(0, 0, 6.4 * k, 0, 7); g.stroke();
}
const wheels: readonly ((g: Ctx, k: number) => void)[] = [
  (g, k) => { wheel(g, k, '#8fa4bd', '#f4f9ff', '#5fa8f0', 0); g.lineWidth = 1.6 * k; g.strokeStyle = '#5fa8f0'; g.beginPath(); g.arc(0, 0, 14 * k, 0, 7); g.stroke(); },
  (g, k) => { wheel(g, k, '#2f8f96', '#b8fff2', '#ffffff', 4); for (let i = 0; i < 4; i++) circle(g, Math.cos(i * 1.571 + 0.8) * 9.5 * k, Math.sin(i * 1.571 + 0.8) * 9.5 * k, 2 * k, '#b8fff2', 0.6); },
  (g, k) => { wheel(g, k, '#0c0c14', '#2c2c40', '#ffffff', 0); g.save(); g.lineWidth = 1.4 * k; g.strokeStyle = '#ffffff'; for (let i = 0; i < 4; i++) { g.rotate(1.571); g.beginPath(); g.moveTo(24 * k, 0); g.lineTo(7 * k, -4 * k); g.stroke(); } g.restore(); },
];
const inHand = (draw: (g: Ctx) => void, x: number, k = 1) => (g: Ctx): void => { g.save(); g.translate(x, 0); g.scale(k, k); draw(g); g.restore(); };

// ── In the air ───────────────────────────────────────────────────

/** What has been thrown: its picture, a streak and a shine */
function flies(r: Renderer, b: Flying, name: string, rot: number, tint: number, streak: number, size = 1): void {
  const fade = Math.min(1, (1 - b.k) * 6), tex = r.atlas.extra[name]!;
  r.shadows.put(r.atlas.shadow, b.x + 5, b.y + 8, 0, 0.25 * size, 0.25 * size, 0xffffff, fade);
  r.glow.put(r.atlas.bullet, b.x, b.y, b.a, streak, 1.6 * size, tint, 0.7 * fade, 1, 0.5);
  r.fxBatch.put(tex, b.x, b.y, rot, size, size, WHITE, fade);
  r.glow.put(tex, b.x, b.y, rot, size, size, tint, 0.25 * fade);
}
const throws = (name: string, turn: number, tint: number, streak: number) => (r: Renderer, b: Flying): void => flies(r, b, name, turn ? spin(r, b.x, b.y, turn) : b.a, tint, streak);
const ringOut = (r: Renderer, x: number, y: number, tint: number, size: number, life = 0.25) => r.emit({ tex: r.atlas.ring, x, y, life, size: size * 0.3, grow: (size * 0.7) / life, tint, glow: true, alpha: 0.7, drag: 0 });
function sparks(r: Renderer, x: number, y: number, n: number, v: number, tint: number): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), s = rnd(v * 0.4, v); r.emit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.12, 0.28), size: rnd(0.2, 0.45), tint, glow: true, drag: 4 }); }
}
/** A star on its way home, in a bow. far: how far it has to go */
const homeward = (name: string, tint: number) => (r: Renderer, e: FormEvent): void => {
  const far = e.n * 4, life = Math.max(0.05, far / 900), bend = 1.2;
  // Out to the side and back in: two halves of a bow
  r.emit({ tex: r.atlas.extra[name]!, x: e.x, y: e.y, vx: Math.cos(e.a) * 900, vy: Math.sin(e.a) * 900, vr: 30, life, size: 1, drag: 0 });
  for (let i = 1; i < 7; i++) { const k = i / 7, off = Math.sin(k * Math.PI) * far * 0.05 * bend; r.emit({ x: e.x + Math.cos(e.a) * far * k - Math.sin(e.a) * off, y: e.y + Math.sin(e.a) * far * k + Math.cos(e.a) * off, life: 0.1 + k * life, size: 0.3, tint, glow: true, drag: 0 }); }
};
const bangs = (tint: number) => (r: Renderer, e: FormEvent): void => {
  ringOut(r, e.x, e.y, tint, BANG.r / 57); r.light(e.x, e.y, 200, tint, 0.16);
  for (let i = 0; i < 9; i++) { const a = rnd(0, 6.28), v = rnd(90, 260); r.emit({ tex: r.atlas.extra.sheet!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rnd(-12, 12), life: rnd(0.25, 0.5), size: rnd(0.5, 0.9), tint: i % 3 ? 0xfff0d0 : 0xff6a5a, drag: 4 }); }
  sparks(r, e.x, e.y, 8, 340, 0xffd35a);
};
const pinned = (tint: number) => (r: Renderer, e: FormEvent): void => { for (const s of [-1, 1]) r.emit({ tex: r.atlas.extra.kunai2!, x: e.x + s * 6, y: e.y - 4, rot: Math.PI / 2 + s * 0.35, life: 0.8, size: 0.85, drag: 0 }); ringOut(r, e.x, e.y, tint, 0.45); };
const ground = (r: Renderer, z: Zone, name: string, tint: number, tilt: number): void => {
  const fade = Math.min(1, z.life * 1.5), glint = Math.max(0, Math.sin(r.time * 4 + z.x)) ** 6;
  r.things.put(r.atlas.shadow, z.x + 2, z.y + 3, 0, 0.28, 0.2, WHITE, fade);
  r.things.put(r.atlas.extra[name]!, z.x, z.y, tilt, 0.95, 0.95, WHITE, fade);
  r.glow.put(r.atlas.glow, z.x, z.y, 0, 0.35, 0.35, tint, (0.25 + 0.6 * glint) * fade);
};

const swish = (from: number, to: number, bell: number, trim = -6) => effect('gun', 0.26, (s) => { s.burst(0.13, 0.5, 'bandpass', from, to, 2, 0, 0.03); s.ring(bell, 0.24, 0.09, 0.01, [1, 1.5, 2.76]); }, { trim });
const shurikens: Weapon = [
  {},
  {
    art: inHand(stars[0]!, 9, 1.05), bullet: throws('star2', 30, RED, 1),
    // A red bow that leads back
    gear: (g) => { g.beginPath(); g.arc(9, 0, 14.4, 0.7, 3.6); g.lineWidth = 3.2; g.strokeStyle = '#4a0f1c'; g.stroke(); g.lineWidth = 1.8; g.strokeStyle = '#ff5a6a'; g.stroke(); poly(g, [[-9, -5], [-1.4, -9.6], [-0.6, -1.6]], '#ff5a6a', 0.9); },
    or: {
      // The bumpers of a pinball machine
      gear: (g) => { for (const [x, y, c] of [[-3, -10, '#ff5ad0'], [9, -15, '#5ae0ff'], [21, -10, '#ffe04a']] as const) { circle(g, x, y, 3.6, c, 1.1); circle(g, x, y, 1.5, '#ffffff', 0); } },
      bullet: throws('star2', 34, 0xff8ae0, 1.4),
      sounds: { shot: swish(2400, 5200, 2349) },
    },
    forms: { [SHURIKEN.back]: homeward('star2', RED) },
    formSounds: { [SHURIKEN.back]: effect('load', 0.24, (s) => { s.burst(0.1, 0.3, 'bandpass', 3400, 1500, 2, 0, 0.05); s.knock([900, 1500], 0.05, 0.7, 0.1); s.ring(2100, 0.12, 0.08, 0.1); }, { trim: 1, gate: 60 }) },
  },
  {
    art: inHand(stars[1]!, 9, 1.05), bullet: throws('star3', 26, GOLD, 1.2),
    sounds: { shot: swish(2100, 4800, 2790) },
    // A smaller one comes after it
    gear: (g) => { g.save(); g.translate(21, 10); star(g, 4, 7.4, 2.8, '#ffcf52', 0); circle(g, 0, 0, 1.4, '#5a3a08', 0); g.restore(); },
    or: {
      // Teeth all around
      gear: (g) => { for (let i = 0; i < 10; i++) { g.save(); g.translate(9, 0); g.rotate(i * 0.628); poly(g, [[7.6, -2.2], [13.8, 1], [7.6, 2.4]], '#e8eef6', 0.7); g.restore(); } circle(g, 9, 0, 3, '#ff8a2e', 0.9); },
      special: { [SAWS]: { bullet(r, b) { r.glow.put(r.atlas.ring, b.x, b.y, 0, 0.3, 0.3, 0xffb060, 0.7); } } },
      forms: { [SHURIKEN.saw](r, e) { sparks(r, e.x, e.y, 5, 230, 0xffb060); r.emit({ tex: r.atlas.extra.star3!, x: e.x, y: e.y, vr: 40, life: 0.14, size: 1, drag: 0 }); } },
      formSounds: { [SHURIKEN.saw]: effect('strike', 0.16, (s) => { s.driven(3, 0.5, (d) => { d.tone('sawtooth', 620, 480, 0.12, 0.4, 0, { attack: 0.005 }); }); s.grains(4, 0.1, 0.3, 2600, 5600, 0.02, 3); }, { trim: -7, gate: 90 }) },
    },
    forms: { [SHURIKEN.loose](r, e) { ringOut(r, e.x, e.y, GOLD, 0.35, 0.18); sparks(r, e.x, e.y, 4, 160, GOLD); } },
    formSounds: { [SHURIKEN.loose]: effect('skill', 0.5, (s) => { s.ring(1568, 0.42, 0.2, 0, [1, 2.76]); s.ring(2093, 0.36, 0.12, 0.05, [1, 2.76]); s.burst(0.12, 0.3, 'bandpass', 1600, 4200, 2, 0.02, 0.03); }, { trim: -5, gate: 90 }) },
  },
  {
    art: inHand(stars[2]!, 9, 1.1), bullet: throws('star4', 22, BLUE, 1.5),
    frame(r, sim, p, v, x, y) {
      // Fits together as soon as there are two places and it is due: stars gather around the hand
      if (!v.weapon.visible) return;
      const drawn = beatOf(p, p.active, 4);
      for (let i = 0; i < drawn; i++) { const a = p.face - 0.6 + i * 0.3; r.glow.put(r.atlas.glow, x + Math.cos(a) * 32, y + Math.sin(a) * 32, 0, 0.16, 0.16, BLUE, 0.95); }
      if (drawn < LINES.every - 1 || !r.isOwn(p)) return;
      const signs = sim.zones.filter((z) => z.kind === 'sign' && z.owner === p.id);
      signs.forEach((z, i) => { const to = signs[i + 1] ?? (signs.length > 2 ? signs[0] : undefined); if (to) r.hud.moveTo(z.x, z.y).lineTo(to.x, to.y).stroke({ width: 1.5, color: BLUE, alpha: 0.3 }); });
    },
    forms: {
      [SHURIKEN.line](r, e) { seam(r, e.x, e.y, e.a, e.n * 4, WHITE, 0.34); seam(r, e.x, e.y, e.a, e.n * 4, BLUE, 0.5); r.emit({ tex: r.atlas.extra.star4!, x: e.x, y: e.y, vr: 6, life: 0.5, size: 1.3, tint: BLUE, glow: true, drag: 0 }); },
    },
    modes: { [DRAWS]: { shot: swish(2600, 5400, 3136) } },
    formSounds: { [SHURIKEN.line]: effect('special', 0.8, (s, n) => { const f = 587 * [1, 1.25, 1.5][n % 3]!; s.tone('triangle', f, f, 0.65, 0.3, 0, { attack: 0.003 }); s.tone('sine', f * 2, f * 2, 0.4, 0.12, 0, { attack: 0.003 }); s.crack(0.15, 2600); }, { trim: -7, room: 'far', gate: 40 }) },
  },
];

const kunaiLevels: Weapon = [
  {},
  {
    art: inHand(kunais[0]!, 10, 1.1), bullet: throws('kunai2', 0, 0xa8c8ff, 1.1),
    // The head of a tack
    gear: (g) => { circle(g, 1, 0, 5.4, '#ff4a4a', 1.2); circle(g, -0.6, -1.8, 1.6, '#ffc0b8', 0); },
    or: {
      // A coin, and the hand is full again
      gear: (g) => { circle(g, 1, 0, 5.6, '#ffcf3c', 1.2); circle(g, 1, 0, 3.6, '#ffe88a', 0.7); rr(g, 0.2, -2.2, 1.6, 4.4, 0.4, '#a86a08', '', 0); },
      forms: { [KUNAI.refund](r, e) { for (const s of [-1, 0, 1]) { const a = e.a + s * 0.5; r.emit({ tex: r.atlas.extra.kunai2!, x: e.x + Math.cos(a) * 58, y: e.y + Math.sin(a) * 58, vx: -Math.cos(a) * 240, vy: -Math.sin(a) * 240, rot: a, life: 0.18, size: 0.9, drag: 0 }); } ringOut(r, e.x, e.y, GOLD, 0.5, 0.2); } },
      formSounds: { [KUNAI.refund]: effect('load', 0.34, (s) => { s.ring(1760, 0.24, 0.2, 0, [1, 2.76]); s.ring(2349, 0.28, 0.2, 0.07, [1, 2.76]); s.knock([700, 1200], 0.05, 0.6, 0.02); }, { trim: -2, gate: 120 }) },
    },
    forms: { [KUNAI.pin]: pinned(0xa8c8ff) },
    formSounds: { [KUNAI.pin]: effect('strike', 0.3, (s) => { for (const at of [0]) { s.thump(190, 80, 0.09, 0.9, at); s.knock([420, 760], 0.05, 0.6, at); } }, { trim: -3, gate: 80 }) },
  },
  {
    art: inHand(kunais[1]!, 10, 1.1), bullet: throws('kunai3', 0, 0xffb0a0, 1.1),
    // A fuse that burns
    gear: (g) => { g.beginPath(); g.moveTo(14, -3); g.quadraticCurveTo(12, -11, 19, -11.6); g.lineWidth = 2.6; g.strokeStyle = '#3a2412'; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#e8d0a0'; g.stroke(); g.save(); g.translate(20.6, -11.6); star(g, 6, 5, 2.2, '#ffd23c', 0); g.restore(); },
    or: {
      // A small coffin
      gear: (g) => { poly(g, [[10, -3], [13.4, -6.4], [23, -3.6], [23, 3.6], [13.4, 6.4], [10, 3]], '#5a3520', 1.1); g.beginPath(); g.moveTo(12.6, 0); g.lineTo(20.6, 0); g.moveTo(15.4, -2.6); g.lineTo(15.4, 2.6); g.lineWidth = 1.4; g.strokeStyle = '#ffe0a0'; g.stroke(); },
      forms: { [KUNAI.nail](r, e) { seam(r, e.x - Math.cos(e.a) * 34, e.y - Math.sin(e.a) * 34, e.a, 68, 0xd8b0ff, 0.16, 1.2); sparks(r, e.x, e.y, 3, 170, 0xd8b0ff); } },
      formSounds: { [KUNAI.nail]: effect('strike', 0.24, (s) => { s.knock([320, 560], 0.1, 1); s.thump(150, 64, 0.12, 1); s.crack(0.25, 1800); }, { trim: -4, gate: 90 }) },
    },
    forms: { [KUNAI.bang]: bangs(0xff8a50) },
    formSounds: { [KUNAI.bang]: effect('strike', 0.42, (s) => { s.grains(6, 0.1, 0.3, 2200, 5200, 0.03, 3); s.driven(2, 0.7, (d) => { d.thump(210, 70, 0.16, 1.1, 0.04); d.burst(0.13, 0.7, 'lowpass', 2600, 300, 0.8, 0.04); }); }, { trim: 1, gate: 60, room: 'near' }) },
  },
  {
    art: inHand(kunais[2]!, 10, 1.15), bullet(r, b) { flies(r, b, 'kunai4', b.a, YELLOW, 1.5); if (Math.random() < 0.25) seam(r, b.x, b.y, rnd(0, 6.28), 18, YELLOW, 0.08); },
    forms: { [KUNAI.seeds](r, e) { ringOut(r, e.x, e.y, YELLOW, 1.1, 0.22); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, life: 0.4, size: 0.3, tint: WHITE, glow: true, drag: 3 }); } } },
    modes: { [DANDELION]: { shot: swish(1500, 4600, 1568, -3) } },
    formSounds: { [KUNAI.seeds]: effect('special', 0.42, (s) => { for (let i = 0; i < 5; i++) s.burst(0.09, 0.45, 'bandpass', 1500 + i * 420, 4200, 1.8, i * 0.022, 0.02); s.ring(2093, 0.3, 0.1, 0.04, [1, 1.5]); }, { trim: -5, room: 'near' }) },
  },
];

const heave = (deep: number, trim: number) => effect('gun', 0.55, (s) => { s.burst(0.22, 0.35, 'lowpass', 700, 250, 0.9, 0, 0.09); for (let i = 0; i < 3; i++) s.burst(0.17, 0.6 - i * 0.15, 'bandpass', deep, deep * 3, 1.8, 0.06 + i * 0.13, 0.05); s.thump(deep * 0.45, deep * 0.22, 0.16, 0.6); }, { trim });
/** The fewer are left, the more it burns */
const embers = (size: number) => (r: Renderer, b: Flying): void => { r.glow.put(r.atlas.glow, b.x, b.y, 0, size * 1.4, size * 1.4, EMBER, 0.6); if (Math.random() < 0.4) r.emit({ x: b.x, y: b.y, life: 0.25, size, tint: EMBER, glow: true }); };
const axeLevels: Weapon = [
  {},
  {
    art: inHand(axes[0]!, 13, 1.05), bullet: throws('axe2', 17, 0xffe0a8, 1),
    // A painted egg
    gear: (g) => { g.save(); g.translate(5, 0); g.beginPath(); g.moveTo(6, 0); g.bezierCurveTo(6, -6, -6, -6.6, -6.4, 0); g.bezierCurveTo(-6, 6.6, 6, 6, 6, 0); g.closePath(); g.fillStyle = '#ff8ac4'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#4a1838'; g.stroke(); for (const x of [-3, 0, 3]) rr(g, x - 0.6, -3.4, 1.2, 6.8, 0.4, '#fff6a0', '', 0); g.restore(); },
    or: {
      // Wheels on its handle, and dust behind it as long as it rolls
      gear: (g) => { for (const s of [-1, 1]) { circle(g, 5, s * 5.6, 4.2, '#2b2f3a', 1); circle(g, 5, s * 5.6, 2, '#6fd0ff', 0.7); } },
      special: { [ROLLING]: { bullet(r, b) { r.glow.put(r.atlas.ring, b.x, b.y, 0, 0.36, 0.36, 0x9fdcff, 0.6); if (Math.random() < 0.5) r.dust(b.x, b.y); } } },
      forms: { [AXE.roll](r, e) { for (let i = 0; i < 4; i++) r.dust(e.x, e.y); ringOut(r, e.x, e.y, 0x9fdcff, 0.35, 0.18); } },
      formSounds: { [AXE.roll]: effect('strike', 0.4, (s) => { for (let i = 0; i < 4; i++) { s.thump(150 - i * 12, 62, 0.07, 0.7 - i * 0.12, i * 0.08); s.knock([260, 420], 0.04, 0.4, i * 0.08); } }, { trim: -3, gate: 80 }) },
    },
    forms: { [AXE.taken](r, e) { r.emit({ tex: r.atlas.extra.axe2!, x: e.x, y: e.y, vy: -70, vr: 9, life: 0.22, size: 1, drag: 1 }); ringOut(r, e.x, e.y, 0xffe0a8, 0.35, 0.2); for (let i = 0; i < 4; i++) r.dust(e.x, e.y); } },
    formSounds: { [AXE.taken]: effect('load', 0.3, (s) => { s.knock([240, 460, 700], 0.16, 1); s.ring(980, 0.18, 0.1, 0.02); }, { trim: 3 }) },
  },
  {
    art: inHand(axes[1]!, 13, 1.1),
    bullet(r, b) { flies(r, b, 'axe3', spin(r, b.x, b.y, 18), EMBER, 1); },
    special: { [GONE1]: { bullet: embers(0.35) }, [GONE2]: { bullet: embers(0.5) } },
    // The emptier the hand, the more it glows
    frame(r, _sim, p, v, x, y) {
      const gone = Math.max(0, 3 - p.ammo[p.active]);
      if (!gone || !v.weapon.visible) return;
      for (const s of [-1, 1]) { const a = p.face + s * 0.75; r.glow.put(r.atlas.glow, x + Math.cos(a) * 17, y + Math.sin(a) * 17, 0, 0.18 + gone * 0.13, 0.18 + gone * 0.13, EMBER, 0.6 + 0.3 * Math.sin(r.time * 9)); }
    },
    // A patch where the pocket has a hole
    gear: (g) => { rr(g, 13, -11, 9.6, 8.6, 1.6, '#3f6fb0', '#101c30', 1.1); g.setLineDash([1.6, 1.4]); g.strokeStyle = '#ffe08a'; g.lineWidth = 0.9; g.strokeRect(14.4, -9.6, 6.8, 5.8); g.setLineDash([]); },
    or: {
      // Drops of water, and a splash of them
      gear: (g) => { for (const [x, y, k] of [[15, -7, 1], [21, -3.4, 0.8], [20.6, -10.6, 0.7]] as const) { g.beginPath(); g.moveTo(x, y - 5 * k); g.quadraticCurveTo(x + 5 * k, y + 1.6 * k, x, y + 3 * k); g.quadraticCurveTo(x - 5 * k, y + 1.6 * k, x, y - 5 * k); g.closePath(); g.fillStyle = '#6fd8ff'; g.fill(); g.lineWidth = 0.9; g.strokeStyle = '#0f3a58'; g.stroke(); } },
      forms: { [AXE.flop](r, e) { ringOut(r, e.x, e.y, 0x7adcff, FLOP.r / 57, 0.26); ringOut(r, e.x, e.y, WHITE, FLOP.r / 90, 0.2); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28 + rnd(-0.15, 0.15), v = rnd(200, 330); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.25, 0.4), size: rnd(0.35, 0.6), tint: 0x8ce4ff, drag: 4 }); } } },
      formSounds: { [AXE.flop]: effect('strike', 0.42, (s) => { s.thump(130, 48, 0.2, 1.2); s.burst(0.24, 0.8, 'lowpass', 3400, 500, 0.8, 0.01, 0.01); s.grains(8, 0.24, 0.3, 1200, 3600, 0.08, 3); }, { trim: 0, gate: 80, room: 'near' }) },
    },
    modes: { [GONE1]: { shot: heave(290, -3) }, [GONE2]: { shot: heave(230, -1) } },
  },
  {
    art: inHand(axes[2]!, 13, 1.15),
    bullet(r, b) {
      if (!(b.mode & GIANT)) { flies(r, b, 'axe4', spin(r, b.x, b.y, 18), ICE, 1.1); return; }
      const rot = r.time * 15;
      r.shadows.put(r.atlas.shadow, b.x + 10, b.y + 16, 0, 1, 1, WHITE, 0.8);
      r.fxBatch.put(r.atlas.extra.axeGiant!, b.x, b.y, rot, 1, 1, WHITE, 0.92);
      r.glow.put(r.atlas.extra.axeGiant!, b.x, b.y, rot - 0.3, 1, 1, ICE, 0.3);
      r.lights.put(r.atlas.glow, b.x, b.y, 0, 2.4, 2.4, ICE, 0.5);
      // It leaves a furrow with ice at its edges
      if (Math.random() < 0.5) r.stamp(r.atlas.extra.seam!, b.x, b.y, b.a + rnd(-0.1, 0.1), 0.2, 0x20180f, 0.45);
      r.emit({ x: b.x + rnd(-22, 22), y: b.y + rnd(-22, 22), life: 0.4, size: 0.35, tint: ICE, glow: true, drag: 2 });
    },
    modes: { [GIANT]: { shot: effect('special', 1.1, (s) => { s.tone('sawtooth', 98, 110, 0.95, 0.35, 0, { attack: 0.08, fm: [0.5, 0.4] }); s.tone('sawtooth', 147, 165, 0.9, 0.2, 0.03, { attack: 0.1 }); s.burst(0.7, 0.4, 'bandpass', 260, 620, 1.2, 0, 0.12); s.thump(120, 44, 0.3, 1); }, { room: 'far', trim: -1 }) } },
  },
];

/** The big wheel: turning, and as a thin shine all around */
const rolls = (name: string, tint: number, turn: number) => (r: Renderer, b: Flying): void => {
  const rot = spin(r, b.x, b.y, turn), tex = r.atlas.extra[name]!, k = b.mode & WIDE ? FERRIS.girth / 20 : 1;
  r.shadows.put(r.atlas.shadow, b.x + 6 * k, b.y + 10 * k, 0, 0.6 * k, 0.6 * k, WHITE, 0.8);
  r.fxBatch.put(tex, b.x, b.y, rot, k, k, WHITE, 0.92);
  r.glow.put(tex, b.x, b.y, rot - 0.45, k, k, tint, 0.3);
  r.glow.put(r.atlas.ring, b.x, b.y, 0, 0.52 * k, 0.52 * k, tint, 0.4);
};
const hovers = (tint: number) => (r: Renderer, e: FormEvent): void => { ringOut(r, e.x, e.y, tint, 0.9, 0.22); for (let i = 0; i < 3; i++) seam(r, e.x, e.y, rnd(0, 6.28), 44, tint, 0.1); };
const hum = (low: number) => effect('skill', 0.34, (s) => { s.tone('triangle', low, low * 1.02, 0.3, 0.35, 0, { attack: 0.04, fm: [0.1, 0.5] }); for (let i = 0; i < 3; i++) s.burst(0.08, 0.35, 'bandpass', 900, 2200, 2.2, i * 0.08, 0.03); }, { trim: -6, gate: 120 });
const fumas: Weapon = [
  {},
  {
    art: inHand((g) => wheels[0]!(g, 0.6), 14), bullet: rolls('fuma2', 0x8cc4ff, 21),
    // The knob of a blender
    gear: (g) => { circle(g, 14, 0, 5.4, '#ff6a4a', 1.2); circle(g, 14, 0, 2.6, '#ffe0d0', 0.7); rr(g, 13.4, -5, 1.4, 4, 0.4, '#ffffff', '', 0); },
    or: {
      // A string wound around the middle
      gear: (g) => { g.beginPath(); g.moveTo(-6, 0); g.quadraticCurveTo(2, 7, 11, 1); g.lineWidth = 2.8; g.strokeStyle = '#4a0f1c'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#ffffff'; g.stroke(); circle(g, 14, 0, 5, '#e8344a', 1.2); circle(g, 14, 0, 2.2, '#ffffff', 0); },
      forms: { [FUMA.caught](r, e) { ringOut(r, e.x, e.y, 0xff8a9a, 0.45, 0.18); sparks(r, e.x, e.y, 5, 190, WHITE); } },
      formSounds: { [FUMA.caught]: effect('load', 0.22, (s) => { s.knock([480, 760], 0.08, 1); s.burst(0.06, 0.4, 'bandpass', 2200, 1100, 1.5); s.ring(990, 0.16, 0.12, 0.01); }, { trim: 0, gate: 60 }) },
    },
    forms: { [FUMA.cut]: hovers(0x8cc4ff) }, formSounds: { [FUMA.cut]: hum(220) },
  },
  {
    art: inHand((g) => wheels[1]!(g, 0.62), 14), bullet(r, b) { rolls('fuma3', 0x6ff0e0, 23)(r, b); r.emit({ x: b.x, y: b.y, life: 0.45, size: 0.4, tint: 0x4fd8cc, glow: true, alpha: 0.6, drag: 0 }); },
    // A leash with a tag
    gear: (g) => { g.beginPath(); g.moveTo(-8, 8); g.quadraticCurveTo(-2, 16, 6, 10); g.lineWidth = 3; g.strokeStyle = '#3a1810'; g.stroke(); g.lineWidth = 1.6; g.strokeStyle = '#ff8a3a'; g.stroke(); circle(g, 8, 9.4, 3.4, '#ffd23c', 1); },
    or: {
      // A cabin on every arm
      gear: (g) => { ['#ff5a6a', '#ffd23c', '#5ae08a', '#6fb8ff'].forEach((c, i) => { const a = i * 1.571 + 0.785; circle(g, 14 + Math.cos(a) * 11, Math.sin(a) * 11, 3.4, c, 1.1); }); },
      special: { [WIDE]: { bullet(r, b) { for (let i = 0; i < 4; i++) { const a = r.time * 9 + i * 1.571, far = FERRIS.girth; r.glow.put(r.atlas.glow, b.x + Math.cos(a) * far, b.y + Math.sin(a) * far, 0, 0.32, 0.32, [0xff5a6a, 0xffd23c, 0x5ae08a, 0x6fb8ff][i]!, 0.8); } } } },
      sounds: { shot: effect('gun', 0.95, (s) => { for (let i = 0; i < 5; i++) s.burst(0.2, 0.55 - i * 0.06, 'bandpass', 420, 1300, 1.6, i * 0.16, 0.07); s.thump(92, 46, 0.2, 0.6); }, { trim: -3 }) },
    },
    sounds: { shot: effect('gun', 0.8, (s) => { for (let i = 0; i < 7; i++) s.burst(0.13, 0.5 - i * 0.045, 'bandpass', 800, 2700, 2.2, i * 0.095, 0.05); s.tone('triangle', 247, 370, 0.7, 0.14, 0, { attack: 0.1, fm: [0.04, 0.6] }); }, { trim: -3, room: 'near' }) },
  },
  {
    art: inHand((g) => wheels[2]!(g, 0.64), 14), bullet: rolls('fuma4', 0xffffff, 19),
    // Two hums that beat against each other
    sounds: { shot: effect('gun', 0.8, (s) => { for (const f of [165, 171]) s.tone('triangle', f, f - 3, 0.7, 0.3, 0, { attack: 0.03 }); for (let i = 0; i < 5; i++) s.burst(0.13, 0.45 - i * 0.06, 'bandpass', 600, 2200, 2, i * 0.11, 0.05); }, { trim: -2 }) },
    // Its shadow goes around whoever has thrown it
    frame(r, sim, p, _v, x, y) {
      const at = moonAt(sim, p);
      if (!at) return;
      const mx = at.x - p.x + x, my = at.y - p.y + y, a = r.time * MOON.turn;
      r.fxBatch.put(r.atlas.extra.fuma4!, mx, my, r.time * 16, 0.8, 0.8, 0x8080a0, 0.6);
      r.glow.put(r.atlas.ring, mx, my, 0, 0.42, 0.42, 0xd8d8ff, 0.5);
      r.hud.moveTo(x + Math.cos(a - 1) * MOON.away, y + Math.sin(a - 1) * MOON.away).arc(x, y, MOON.away, a - 1, a).stroke({ width: 2, color: 0xd8d8ff, alpha: 0.25 });
    },
  },
];

const pictures = (name: string, w: number, h: number, all: readonly ((g: Ctx) => void)[]) => Object.fromEntries(all.map((draw, i) => [`${name}${i + 2}`, [w, h, draw] as [number, number, (g: Ctx) => void]]));
export const thrown: LevelLooks = {
  textures: {
    ...pictures('star', 26, 26, stars), ...pictures('kunai', 32, 18, kunais), ...pictures('axe', 34, 34, axes),
    ...pictures('fuma', 56, 56, wheels.map((draw) => (g: Ctx) => draw(g, 1))),
    axeGiant: [84, 84, (g) => { g.translate(-3, 6); axe(g, '#2b3550', '#5f98bc', '#e4fcff', 2.6); for (const [x, y] of [[8, -32], [20, -27], [32, -14]] as const) poly(g, [[x - 4, y], [x + 3, y - 7], [x + 5, y + 3]], '#dcfaff', 1); }],
    sheet: [12, 16, (g) => { rr(g, -4.5, -6.5, 9, 13, 0.8, '#fff', '#5a3a20', 0.8); g.strokeStyle = '#c02030'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-2.4, -3.4); g.lineTo(2.4, -3.4); g.moveTo(0, -5); g.lineTo(0, 4.6); g.moveTo(-2.4, 1); g.lineTo(2.4, 2.4); g.stroke(); }],
  },
  weapons: { shuriken: shurikens, kunai: kunaiLevels, axe: axeLevels, fuma: fumas },
  zones: {
    star: (r, z, sim) => ground(r, z, `star${Math.max(3, tierIn(tierOf(sim.players[z.owner], 'shuriken')))}`, GOLD, z.x),
    axe: (r, z, sim) => ground(r, z, `axe${Math.max(2, tierIn(tierOf(sim.players[z.owner], 'axe')))}`, 0xffe0a8, 1.9 + (z.life > 6.6 ? Math.sin(r.time * 60) * 0.12 : 0)),
    // Where a star has hit: a point of a picture that is not drawn yet
    sign(r, z) { const fade = Math.min(1, z.life); r.glow.put(r.atlas.glow, z.x, z.y, 0, 0.26, 0.26, BLUE, 0.9 * fade); r.glow.put(r.atlas.ring, z.x, z.y, 0, 0.14, 0.14, WHITE, 0.6 * fade); },
  },
};
