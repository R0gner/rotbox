/**
 * Crates, what comes out of them, and the weapons that nobody can buy. Rules in src/sim/crates.ts, art of the figures who hold them
 * in render/figure.ts. Both kinds of crate and the question mark can be seen from far away: a light, a beam and a mark at the edge.
 */
import { effect } from '../../voices';
import { t } from '../../i18n';
import { CRATES, PRIZES, SUPPLY, PRIZE_CLASSES, classOf, type PrizeClass, type WeaponId } from '../../sim/content';
import type { CrateKind, Find } from '../../sim/crates';
import type { Sim } from '../../sim/sim';
import { circle, rr, shade, type Ctx } from '../draw';
import { rand, type Renderer } from '../renderer';
import { runners } from './field';
import { FLARE } from './supply';
import { POWER } from './generator';
import { VIOLET } from './spoils';
import { BONE, BOSS_SIGNS, TEAL, bossMarks, type BossMark } from './bosses';
import type { Look } from './types';
import type { Graphics } from 'pixi.js';

export const GOLD = 0xffc53a, ROSE = 0xff5f7a;
export const CRATE_COLORS: Record<CrateKind, number> = { weapon: GOLD, medical: ROSE, supply: FLARE };
const TEXTURES: Record<CrateKind, string> = { weapon: 'crateWeapon', medical: 'crateMedical', supply: 'crateSupply' };
const BOARDS: Record<CrateKind, number> = { weapon: 0x7d8a4e, medical: 0xe8e4dc, supply: 0xd0702c };
/** What has a mark at the edge of the picture */
export type MarkKind = CrateKind | 'sack' | 'present' | 'generator' | BossMark['kind'];
export const MARK_COLORS: Record<MarkKind, number> = { ...CRATE_COLORS, sack: 0x9be86a, present: VIOLET, generator: POWER, egg: TEAL, brokenEgg: TEAL, brood: 0xff7a70, digger: BONE, boss: 0xff5a4a };
/** The name over the head tells at once how lucky it was */
const LUCK: Record<PrizeClass, number> = { great: 0xffd23a, fine: 0x9fd8ff, rubbish: 0xc9b8c4 };
const ALL: readonly WeaponId[] = PRIZE_CLASSES.flatMap((c) => PRIZES[c]);
/** Pictures per second on the reel */
const REEL = 15;

function stroke(g: Ctx, width: number, color: string): void { g.lineWidth = width; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.stroke(); }

/** A question mark, drawn. s: half its height */
function question(g: Ctx, s: number, color: string, edge: string): void {
  for (const [w, c] of [[s * 0.85, edge], [s * 0.42, color]] as const) {
    g.beginPath(); g.arc(0, -s * 0.42, s * 0.46, Math.PI, Math.PI * 2.32); g.quadraticCurveTo(0, s * 0.08, 0, s * 0.32); stroke(g, w, c);
    g.beginPath(); g.moveTo(0, s * 0.86); g.lineTo(0, s * 0.87); stroke(g, w * 1.12, c);
  }
}
function cross(g: Ctx, s: number, color: string): void { rr(g, -s, -s * 0.36, s * 2, s * 0.72, 1, color, '', 0); rr(g, -s * 0.36, -s, s * 0.72, s * 2, 1, color, '', 0); }
function heart(g: Ctx, s: number): void {
  g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(-s * 1.7, -s * 0.2, -s * 0.9, -s * 1.25, 0, -s * 0.42); g.bezierCurveTo(s * 0.9, -s * 1.25, s * 1.7, -s * 0.2, 0, s); g.closePath();
}

/** Planks with corners of steel */
function box(g: Ctx, light: string, dark: string, steel: string): void {
  rr(g, -17, -15, 34, 30, 3, shade(g, 26, light, dark), undefined, 2);
  g.beginPath(); for (const y of [-7.5, 0, 7.5]) { g.moveTo(-15, y); g.lineTo(15, y); } g.lineWidth = 1.2; g.strokeStyle = 'rgba(0,0,0,.38)'; g.stroke();
  for (const x of [-1, 1]) for (const y of [-1, 1]) { rr(g, x * 13 - 4.5, y * 11.5 - 4, 9, 8, 1.6, steel, undefined, 1.3); circle(g, x * 13, y * 11.5, 1.2, '#1c2026'); }
}

/** Barrel of a gun with rings around it */
function barrel(g: Ctx, x: number, len: number, w: number, color: string, rings: readonly number[] = []): void {
  rr(g, x, -w / 2, len, w, 1.2, color);
  for (const r of rings) rr(g, r, -w / 2 - 1.2, 3, w + 2.4, 0.8, '#c9d2de', undefined, 1);
}
/** A cone of fire and smoke out of a barrel */
function blast(r: Renderer, e: { x: number; y: number; a: number }, n: number, speed: number, tint: number): void {
  for (let i = 0; i < n; i++) {
    const a = e.a + rand(-0.4, 0.4), v = speed * rand(0.3, 1);
    r.emit({ tex: i % 2 ? r.atlas.smoke : r.atlas.glow, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.12, 0.45), size: rand(0.25, 0.6), grow: 0.9, tint: i % 2 ? 0xb4b0a8 : tint, alpha: i % 2 ? 0.4 : 1, glow: i % 2 === 0, drag: 5 });
  }
}
const flash = (r: Renderer, e: { x: number; y: number }, size: number, tint: number, light: number): void => {
  r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.08, size, tint, glow: true });
  r.light(e.x, e.y, light, tint, 0.09);
};
const jolt = (r: Renderer, by: number, most: number) => { r.shake = Math.min(most, r.shake + by); };
/** Something the air is left with, only while time passes */
const often = (r: Renderer, perSecond: number) => Math.random() < r.passed * perSecond;

export const crates: Look = {
  textures: {
    crateWeapon: [44, 40, (g) => { box(g, '#7d8a4e', '#3f4a2a', '#8f9aa8'); circle(g, 0, 0, 10, '#23281a', 1.4); question(g, 7.6, '#ffd23a', 'rgba(0,0,0,0)'); }],
    crateMedical: [44, 40, (g) => { box(g, '#f4f1ea', '#b9b4ac', '#d8566a'); circle(g, 0, 0, 10, '#fff', 1.4); cross(g, 7, '#e0304a'); }],
    findPrize: [36, 40, (g) => question(g, 14, '#ffd23a', '#2a1d08')],
    findHeart: [26, 26, (g) => {
      heart(g, 9); g.fillStyle = shade(g, 13, '#ff7d92', '#c81f3c'); g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#2a0810'; g.stroke();
      g.beginPath(); g.ellipse(-4, -4, 2.4, 1.6, -0.7, 0, 7); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill();
    }],
    crateBoard: [6, 12, (g) => rr(g, -2, -5, 4, 10, 1, '#fff', undefined, 1)],
    reel: [92, 40, (g) => { rr(g, -44, -18, 88, 36, 7, 'rgba(16,17,24,.92)', '#ffd23a', 2.4); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 42, -6); g.lineTo(s * 34, 0); g.lineTo(s * 42, 6); g.closePath(); g.fillStyle = '#ffd23a'; g.fill(); } }],
    rocket: [36, 18, (g) => {
      g.beginPath(); g.moveTo(-9, -7); g.lineTo(-3, -2); g.lineTo(-3, 2); g.lineTo(-9, 7); g.lineTo(-12, 7); g.lineTo(-10, 0); g.lineTo(-12, -7); g.closePath(); g.fillStyle = '#c23527'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#17181c'; g.stroke();
      rr(g, -9, -3.2, 17, 6.4, 2, '#b9c2a0', undefined, 1.3);
      g.beginPath(); g.moveTo(7, -3.8); g.quadraticCurveTo(16, -2.6, 16, 0); g.quadraticCurveTo(16, 2.6, 7, 3.8); g.closePath(); g.fillStyle = '#e2452f'; g.fill(); g.stroke();
    }],
    sawblade: [34, 34, (g) => {
      g.beginPath();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a + 0.42) * 10.5, Math.sin(a + 0.42) * 10.5); }
      g.closePath(); g.fillStyle = shade(g, 17, '#f2f6fb', '#8a96a6'); g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#14181d'; g.stroke();
      circle(g, 0, 0, 5.2, '#c23527', 1.2); circle(g, 0, 0, 1.8, '#14181d');
    }],
  },
  weapons: {
    // Six barrels and a drum, bigger than everything there is in the shop
    vulcan: (g) => {
      circle(g, 2, 8, 7, shade(g, 11, '#ffcf4a', '#9c6512'), 1.5);
      rr(g, -11, -8, 26, 16, 4, '#4a4f3a'); rr(g, -8, -5, 12, 3, 1, '#7c8560', '', 0);
      for (const y of [-7, -3.7, -0.4, 2.9]) rr(g, 14, y, 44, 3.4, 1, '#a4afbd', undefined, 1.1);
      for (const x of [24, 40, 54]) rr(g, x, -8.6, 4.5, 16.8, 1.2, '#3d434d');
    },
    bazooka: (g) => {
      g.beginPath(); g.moveTo(-11, -9); g.lineTo(-3, -5.5); g.lineTo(-3, 5.5); g.lineTo(-11, 9); g.closePath(); g.fillStyle = '#39432a'; g.fill(); stroke(g, 1.6, '#0c0d10');
      rr(g, -5, -6, 46, 12, 2.5, shade(g, 34, '#7d9050', '#4b5a30'));
      for (const x of [6, 28]) rr(g, x, -7, 4, 14, 1, '#d7a53a', undefined, 1.1);
      rr(g, 12, -10.5, 9, 5, 1.5, '#2b3038');
      rr(g, 40, -8, 5, 16, 1.5, '#39432a');
      g.beginPath(); g.moveTo(44, -5); g.quadraticCurveTo(57, -4, 58, 0); g.quadraticCurveTo(57, 4, 44, 5); g.closePath(); g.fillStyle = '#e2452f'; g.fill(); stroke(g, 1.4, '#0c0d10');
    },
    // Two rails with light between them
    railgun: (g) => {
      rr(g, -12, -5, 22, 10, 3, '#e6ebf2'); rr(g, -8, -2, 12, 4, 1, '#3a4252', '', 0);
      rr(g, 8, -2, 56, 4, 1, '#8b5cff', '', 0); rr(g, 8, -0.9, 56, 1.8, 0.8, '#e8dcff', '', 0);
      for (const s of [-1, 1]) rr(g, 8, s * 4.6 - 2.2, 58, 4.4, 1.2, '#4b5468');
      for (const x of [16, 30, 44, 58]) rr(g, x, -7.6, 4, 15.2, 1.2, '#c9d2de', undefined, 1.1);
    },
    // A red tank and a nozzle like a trumpet
    firehose: (g) => {
      for (const s of [-1, 1]) { rr(g, -12, s * 6 - 5, 22, 10, 5, shade(g, 20, '#ff6a48', '#96201a')); rr(g, -4, s * 6 - 5, 3, 10, 0.8, '#ffd34a', '', 0); }
      barrel(g, 8, 28, 7, '#59616d', [14, 24]);
      g.beginPath(); g.moveTo(35, -4); g.lineTo(52, -11); g.lineTo(52, 11); g.lineTo(35, 4); g.closePath(); g.fillStyle = shade(g, 56, '#ffd34a', '#a8640f'); g.fill(); stroke(g, 1.6, '#0c0d10');
      circle(g, 52, 0, 4, '#ff7a1a');
    },
    // A coil with a ball
    tesla: (g) => {
      rr(g, -9, -5, 20, 10, 3, '#3a4a63'); circle(g, -1, 0, 3, '#7ff0ff', 1);
      barrel(g, 10, 24, 5, '#8d5a2a');
      for (let x = 12; x < 33; x += 4) rr(g, x, -6 + (x - 12) * 0.12, 2.8, 12 - (x - 12) * 0.24, 1.2, '#f09a3c', undefined, 0.9);
      circle(g, 40, 0, 7, shade(g, 10, '#f2fdff', '#4fb4e8'), 1.6);
    },
    buzzsaw: (g) => {
      rr(g, -10, -4.5, 24, 9, 2.5, '#e09a28'); rr(g, -7, -2, 10, 4, 1, '#5a3a12', '', 0);
      for (const s of [-1, 1]) rr(g, 12, s * 7 - 2, 24, 4, 1.4, '#4a525e');
      g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.lineTo(30 + Math.cos(a) * 12, Math.sin(a) * 12); g.lineTo(30 + Math.cos(a + 0.45) * 8.5, Math.sin(a + 0.45) * 8.5); }
      g.closePath(); g.fillStyle = '#dde5ee'; g.fill(); stroke(g, 1.4, '#14181d'); circle(g, 30, 0, 3.4, '#c23527', 1);
    },
    // Short, fat and with a mouth like a bell
    blunderbuss: (g) => {
      rr(g, -12, -3.6, 20, 7.2, 3, '#7a4522'); rr(g, 4, -4.6, 12, 9.2, 2, '#d7a53a');
      barrel(g, 14, 14, 8, '#b98a3a');
      g.beginPath(); g.moveTo(26, -4.5); g.quadraticCurveTo(36, -5, 44, -14); g.lineTo(44, 14); g.quadraticCurveTo(36, 5, 26, 4.5); g.closePath(); g.fillStyle = shade(g, 48, '#ffdf8a', '#97691c'); g.fill(); stroke(g, 1.6, '#0c0d10');
      g.beginPath(); g.ellipse(43, 0, 2.6, 11.5, 0, 0, 7); g.fillStyle = '#1a120a'; g.fill();
    },
    waterpistol: (g) => {
      rr(g, -2, -4, 20, 8, 3, '#2fd46a'); circle(g, 5, 0, 4.4, '#58c8ff', 1.2); circle(g, 4, -1.4, 1.3, '#fff');
      rr(g, 17, -2.2, 9, 4.4, 1.4, '#ff8a1f'); circle(g, 27, 0, 2.6, '#ff4f9a', 1);
    },
    // Held by the feet
    chicken: (g) => {
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-6, s * 3.5); g.lineTo(8, s * 2.4); stroke(g, 3.4, '#0c0d10'); g.beginPath(); g.moveTo(-6, s * 3.5); g.lineTo(8, s * 2.4); stroke(g, 1.8, '#ff9d2a'); }
      g.beginPath(); g.ellipse(18, 0, 12, 7.6, 0, 0, 7); g.fillStyle = shade(g, 26, '#fff0a0', '#e8b93a'); g.fill(); stroke(g, 1.6, '#0c0d10');
      rr(g, 26, -3, 13, 6, 3, '#f6d562'); circle(g, 40, 0, 5, '#fbe07a', 1.5);
      for (const y of [-3.6, 0, 3.6]) circle(g, 38 - Math.abs(y) * 0.3, y, 1.9, '#e2303a');
      g.beginPath(); g.moveTo(43.5, -2.4); g.lineTo(50, 0); g.lineTo(43.5, 2.4); g.closePath(); g.fillStyle = '#ff8a1f'; g.fill(); stroke(g, 1.1, '#0c0d10');
      for (const s of [-1, 1]) { circle(g, 42, s * 3, 1.9, '#fff', 0.8); circle(g, 42.6, s * 3, 0.8, '#000'); }
    },
  },
  shots: {
    vulcan(r, e) {
      flash(r, e, rand(0.5, 0.85), 0xffc040, 330);
      const s = e.a + Math.PI / 2 + rand(-0.5, 0.5);
      r.emit({ tex: r.atlas.shell, x: e.x - Math.cos(e.a) * 34, y: e.y - Math.sin(e.a) * 34, vx: Math.cos(s) * rand(120, 240), vy: Math.sin(s) * rand(120, 240), vr: rand(-20, 20), life: 0.45, size: 1.2, drag: 5, stain: true });
      jolt(r, 0.6, 6);
    },
    // The fire comes out at the back as well
    bazooka(r, e) {
      flash(r, e, 1.3, 0xffa040, 620);
      blast(r, { x: e.x - Math.cos(e.a) * 62, y: e.y - Math.sin(e.a) * 62, a: e.a + Math.PI }, 14, 420, 0xff9030);
      jolt(r, 6, 12);
    },
    railgun(r, e) {
      flash(r, e, 1.5, 0xb48aff, 760);
      for (const [size, grow] of [[0.1, 3.4], [0.05, 2]] as const) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.24, size, grow, tint: 0xb48aff, glow: true });
      jolt(r, 7, 13);
    },
    firehose(r, e) {
      if (Math.random() < 0.35) r.light(e.x, e.y, 420, 0xff8a30, 0.12);
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, vx: Math.cos(e.a) * 260, vy: Math.sin(e.a) * 260, life: 0.16, size: rand(0.5, 0.9), tint: 0xffd070, glow: true });
      jolt(r, 0.35, 3);
    },
    tesla(r, e) { flash(r, e, 0.8, 0x7fdcff, 380); jolt(r, 0.8, 4); },
    buzzsaw(r, e) {
      flash(r, e, 0.4, 0xffd27a, 200);
      for (let i = 0; i < 5; i++) { const a = e.a + rand(-0.6, 0.6); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, life: 0.18, size: 0.35, tint: 0xffd27a, glow: true }); }
      jolt(r, 1.4, 6);
    },
    blunderbuss(r, e) { flash(r, e, 1.5, 0xffc060, 640); blast(r, e, 22, 460, 0xffb050); jolt(r, 7, 13); },
    waterpistol(r, e) {
      for (let i = 0; i < 2; i++) { const a = e.a + rand(-0.5, 0.5); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.2, size: 0.4, tint: 0x8fdcff, drag: 4 }); }
    },
  },
  bullets: {
    vulcan: (r, x, y, a) => { r.glow.put(r.atlas.bullet, x, y, a, 1.5, 1.6, 0xffb43a, 0.95, 0.8); },
    bazooka(r, x, y, a) {
      r.fxBatch.put(r.atlas.extra.rocket!, x, y, a, 1.15);
      const bx = x - Math.cos(a) * 14, by = y - Math.sin(a) * 14;
      r.glow.put(r.atlas.glow, bx, by, 0, 0.55, 0.55, 0xffa030, 0.95);
      r.lights.put(r.atlas.glow, x, y, 0, 3, 3, 0xff9a40, 0.6);
      if (often(r, 70)) r.emit({ tex: r.atlas.smoke, x: bx, y: by, vx: rand(-14, 14), vy: rand(-14, 14), life: rand(0.4, 0.7), size: 0.35, grow: 0.8, alpha: 0.5, tint: 0xc8c6c0 });
    },
    // So fast that only its line stays
    railgun(r, x, y, a) {
      r.glow.put(r.atlas.bullet, x, y, a, 4, 3.4, 0xe8dcff, 1, 0.9);
      r.lights.put(r.atlas.glow, x, y, 0, 3.4, 3.4, 0xa070ff, 0.7);
      if (r.passed) for (const [size, tint, life] of [[1.6, 0x9a5cff, 0.42], [1.1, 0xf2eaff, 0.22]] as const) r.emit({ tex: r.atlas.bullet, x: x - Math.cos(a) * 26, y: y - Math.sin(a) * 26, rot: a, life, size, tint, glow: true });
    },
    tesla(r, x, y) { r.glow.put(r.atlas.glow, x, y, 0, 0.28, 0.28, 0x9fe8ff, 0.9); },
    buzzsaw(r, x, y, a) {
      r.fxBatch.put(r.atlas.extra.sawblade!, x, y, r.time * 34, 1.05);
      r.glow.put(r.atlas.bullet, x, y, a, 1, 2.4, 0xcfe4ff, 0.35, 1);
      if (often(r, 25)) r.emit({ x, y, vx: rand(-90, 90), vy: rand(-90, 90), life: 0.15, size: 0.3, tint: 0xffd27a, glow: true });
    },
    blunderbuss: (r, x, y, a, k) => {
      r.fxBatch.put(r.atlas.dot, x, y, 0, 0.9, 0.9, 0x5c564c);
      r.glow.put(r.atlas.bullet, x, y, a, 0.7, 1.2, 0xffb060, 0.7 * (1 - k), 1);
    },
    waterpistol(r, x, y, a, k) {
      r.fxBatch.put(r.atlas.bullet, x, y, a, 0.6, 2.2, 0x58c0ff, 0.9 * Math.min(1, (1 - k) * 4), 0.8);
      r.fxBatch.put(r.atlas.dot, x, y, 0, 0.62, 0.62, 0xd2f2ff);
    },
  },
  strikes: {
    // It loses feathers, not that it matters
    chicken(r, _p, marks, hits, x, y) {
      for (const m of hits ? marks : [{ x, y }]) {
        for (let i = 0; i < (hits ? 5 : 1); i++) r.emit({ tex: r.atlas.feather, x: m.x, y: m.y, vx: rand(-140, 140), vy: rand(-160, 40), rot: rand(0, 6), vr: rand(-5, 5), life: rand(0.5, 1), size: rand(0.6, 1), drag: 3, tint: i % 2 ? 0xffe27a : 0xfff6d8 });
        if (hits) r.emit({ tex: r.atlas.ring, x: m.x, y: m.y, life: 0.14, size: 0.1, grow: 2.4, tint: 0xffe27a, glow: true });
      }
    },
  },
  events(r, sim, e) {
    switch (e.t) {
      case 'crate': {
        const tint = CRATE_COLORS[e.kind], A = r.atlas;
        r.light(e.x, e.y, 460, tint, 0.4);
        r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.45, size: 0.2, grow: e.open ? 2.6 : 4, tint, glow: true });
        if (!e.open) { r.puff(e.x, e.y); break; }
        for (let i = 0; i < 14; i++) {
          const a = rand(0, 6.28), v = rand(90, 300);
          r.emit({ tex: A.extra.crateBoard!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-14, 14), life: rand(0.35, 0.65), size: rand(0.8, 1.4), tint: BOARDS[e.kind], drag: 4, stain: Math.random() < 0.4 });
        }
        break;
      }
      case 'prize': {
        const p = sim.players[e.player];
        if (!p) break;
        r.label(t.weapons[e.weapon].name, p.x, p.y - 30, LUCK[classOf(e.weapon)], 27, 0.5);
        r.emit({ tex: r.atlas.ring, x: p.x, y: p.y, life: 0.35, size: 0.2, grow: 3, tint: LUCK[classOf(e.weapon)], glow: true });
        break;
      }
      case 'spent': {
        const p = sim.players[e.player];
        if (p) for (let i = 0; i < 5; i++) r.dust(p.x, p.y);
        break;
      }
    }
  },
  // The reel over the head runs through everything that could be in there
  every(r, _sim, p, _v, x, y) {
    if (p.reel <= 0 || !p.alive) return;
    const at = (CRATES.reel - p.reel) * REEL, step = Math.floor(at), id = ALL[(step * 4 + p.id) % ALL.length]!, slide = (at - step - 0.5) * 7;
    r.fxBatch.put(r.atlas.extra.reel!, x, y - 58, 0, 1);
    r.fxBatch.put(r.atlas.weapons[id], x - 2, y - 58 + slide, 0, 0.92);
    r.lights.put(r.atlas.glow, x, y - 58, 0, 2, 2, 0xffffff, 0.8);
  },
  weaponSounds: {
    // A buzz with a howl on top, not single shots
    vulcan: { shot: effect('rapid', 0.17, (s) => {
      s.driven(5, 0.8, (d) => { d.burst(0.1, 1.2, 'lowpass', 2600, 400, 0.9); d.thump(150, 78, 0.08, 1, 0, 0.03); });
      s.tone('sawtooth', 620, 600, 0.15, 0.05, 0, { attack: 0.02 });
      s.click(2600, 0.2, 0.02);
    }, { room: 'near', gate: 45, trim: 1 }) },
    bazooka: { shot: effect('heavy', 1, (s) => {
      s.driven(3, 0.9, (d) => { d.thump(210, 58, 0.22, 1, 0, 0.08); d.burst(0.12, 0.8, 'lowpass', 2200, 300, 0.8); });
      s.burst(0.85, 0.5, 'bandpass', 900, 2600, 0.7, 0.03, 0.05);
      s.burst(0.6, 0.25, 'lowpass', 700, 240, 0.8, 0.08, 0.05);
    }, { room: 'far', trim: 1 }) },
    // It is over before anybody hears it: a crack, then the air sings
    railgun: { shot: effect('heavy', 0.95, (s) => {
      s.crack(1, 3400, 0, 0.01);
      s.driven(4, 0.7, (d) => { d.thump(320, 60, 0.2, 1.2, 0, 0.05); d.burst(0.1, 0.9, 'bandpass', 5200, 900, 0.7); });
      s.tone('sawtooth', 2100, 190, 0.38, 0.12, 0.005);
      s.tone('sine', 1480, 1390, 0.8, 0.1, 0.02, { fm: [2.4, 1.6] });
    }, { room: 'far', trim: 1.5 }) },
    firehose: { shot: effect('flame', 0.5, (s) => {
      s.driven(2.6, 0.9, (d) => { d.burst(0.48, 1, 'lowpass', 380, 210, 0.9, 0, 0.12); d.burst(0.4, 0.5, 'bandpass', 1050, 600, 0.6, 0.02, 0.1); });
    }, { gate: 95, trim: 5, room: 'near' }) },
    tesla: { shot: effect('gun', 0.32, (s) => {
      s.crack(0.6, 4200);
      s.driven(5, 0.5, (d) => { d.tone('sawtooth', 118, 96, 0.22, 0.8); d.burst(0.18, 0.7, 'bandpass', 3800, 1500, 1.2); });
      s.grains(9, 0.2, 0.5, 2600, 6200, 0.02);
    }, { room: 'near' }) },
    // The spring lets go and the blade sings
    buzzsaw: { shot: effect('gun', 0.5, (s) => {
      s.knock([260, 610], 0.07, 0.7);
      s.click(1700, 0.5);
      s.ring(1900, 0.42, 0.24, 0.015);
      s.burst(0.34, 0.3, 'bandpass', 2600, 4600, 2, 0.02, 0.04);
    }, { room: 'near' }) },
    blunderbuss: { shot: effect('heavy', 1.1, (s) => {
      s.crack(0.7, 1100, 0, 0.03);
      s.driven(5.5, 0.95, (d) => { d.burst(0.42, 1.5, 'lowpass', 2700, 150, 0.7); d.thump(130, 50, 0.32, 1.2, 0, 0.09); });
      s.grains(14, 0.25, 0.4, 900, 3200, 0.03);
      s.burst(0.9, 0.18, 'lowpass', 620, 130, 0.7, 0.05);
    }, { room: 'far', trim: 2 }) },
    waterpistol: { shot: effect('swing', 0.2, (s) => {
      s.burst(0.13, 0.5, 'bandpass', 1500, 4200, 3, 0, 0.03);
      s.tone('sine', 520, 1250, 0.07, 0.25);
    }, { trim: 4 }) },
    chicken: {
      swing: effect('swing', 0.2, (s) => s.burst(0.17, 0.6, 'bandpass', 700, 1900, 1.4, 0, 0.06)),
      // Everybody knows this squeak
      strike: effect('strike', 0.44, (s, n) => {
        const f = 760 + n * 90;
        s.squelch(0.07, 0.3, 900);
        s.driven(2, 0.6, (d) => { d.tone('sawtooth', f, f * 1.65, 0.13, 0.6, 0.01, { attack: 0.02 }); d.tone('sawtooth', f * 1.6, f * 0.8, 0.25, 0.55, 0.14, { attack: 0.02 }); });
        s.burst(0.3, 0.15, 'bandpass', 2400, 1300, 2, 0.05, 0.05);
      }),
    },
  },
};

/** Seconds in which a crate appears on the field */
const LANDS = 0.2;
/** Seconds in which a find blinks before it is gone */
export const FIND_BLINKS = 3;
/** How much of something is there that goes by itself after so many seconds: it fades at the end */
const stays = (seconds: number): number => Math.min(1, seconds / 0.2);
/** Crates and what they left, every frame. Their light is there in the darkest wave. */
export function drawCrates(r: Renderer, sim: Sim): void {
  const A = r.atlas, pulse = 0.5 + 0.5 * Math.sin(r.time * 3.2);
  // Light that stands above it, to be seen over a crowd
  const beam = (x: number, y: number, tint: number, high: number, there: number) => {
    r.glow.put(A.glow, x, y - 46 * high, 0, 0.22, 2.1 * high, tint, (0.38 + 0.14 * pulse) * there);
    r.glow.put(A.glow, x, y, 0, 0.85, 0.85, tint, (0.22 + 0.1 * pulse) * there);
    r.lights.put(A.glow, x, y, 0, 5, 5, tint, 0.75 * there);
  };
  const { crates: since } = r, now = new Set(sim.crates.map((c) => `${c.x} ${c.y}`));
  for (const at of since.keys()) if (!now.has(at)) since.delete(at);
  for (const c of sim.crates) {
    const at = `${c.x} ${c.y}`;
    if (!since.has(at)) since.set(at, r.time);
    // It grows out of a glow instead of being there all at once, but for the one that has just come down. Before it goes it blinks.
    const up = c.kind === 'supply' ? 1 : Math.min(1, (r.time - since.get(at)!) / LANDS), size = 1.2 * up;
    const tint = CRATE_COLORS[c.kind], blink = c.life && c.life < SUPPLY.blink && (r.time * 5) % 1 < 0.4 ? 0.3 : 1, there = stays(c.life ?? Infinity);
    r.shadows.put(A.shadow, c.x + 6, c.y + 8, 0, (c.kind === 'supply' ? 1.2 : 0.85) * up * there);
    r.things.put(A.extra[TEXTURES[c.kind]]!, c.x, c.y, 0, size, size, 0xffffff, blink * up * there);
    const ring = (r.time * 0.6) % 1;
    r.glow.put(A.ring, c.x, c.y, 0, 0.35 + ring * 0.5, 0.35 + ring * 0.5, tint, 0.55 * (1 - ring) * there);
    beam(c.x, c.y, tint, 1, there);
  }
  for (const f of sim.finds) {
    // Before it goes it blinks
    const there = stays(f.life), blink = (f.life < FIND_BLINKS && (r.time * 6) % 1 < 0.4 ? 0.25 : 1) * there, up = Math.sin(r.time * 4 + f.x) * 3;
    r.shadows.put(A.shadow, f.x + 2, f.y + 8, 0, 0.32 * there);
    if (f.kind === 'heart') {
      r.fxBatch.put(A.extra.findHeart!, f.x, f.y + up, 0, 1 + 0.12 * pulse, 1 + 0.12 * pulse, 0xffffff, blink);
      r.glow.put(A.glow, f.x, f.y, 0, 0.4, 0.4, ROSE, 0.4 * blink);
      r.lights.put(A.glow, f.x, f.y, 0, 1.8, 1.8, 0xffb0bc, 0.7 * there);
      continue;
    }
    r.fxBatch.put(A.extra.findPrize!, f.x, f.y + up, Math.sin(r.time * 2.5) * 0.14, 1.05, 1.05, 0xffffff, blink);
    beam(f.x, f.y, GOLD, 0.8, there);
  }
}

/** What deserves a mark at the edge of the picture as long as it is out of sight. Hearts are gone too soon. */
export function marked(sim: Sim): { at: { x: number; y: number }; kind: MarkKind; color?: number }[] {
  const { drop, generator: g } = sim;
  return [...bossMarks(sim), ...sim.trophies.map((at) => ({ at, kind: 'present' as const })), ...(drop ? [{ at: drop, kind: 'supply' as const }] : []), ...(g && g.state !== 'out' ? [{ at: g, kind: 'generator' as const }] : []), ...runners(sim).map((at) => ({ at, kind: 'sack' as const })), ...sim.crates.map((c) => ({ at: c, kind: c.kind })), ...sim.finds.filter((f: Find) => f.kind === 'prize').map((f) => ({ at: f, kind: 'weapon' as const }))];
}

/** What is in there, on the mark at the edge */
export function drawSign(g: Graphics, kind: MarkKind, x: number, y: number, color = MARK_COLORS[kind]): void {
  if (kind === 'egg' || kind === 'brokenEgg' || kind === 'brood' || kind === 'digger' || kind === 'boss') { BOSS_SIGNS[kind](g, x, y, color); return; }
  if (kind === 'sack') { g.circle(x, y + 2.4, 6.2).poly([x - 4.6, y - 8.4, x + 4.6, y - 8.4, x + 1.8, y - 3, x - 1.8, y - 3]).fill(color); return; }
  if (kind === 'present') {
    g.rect(x - 8, y - 4.6, 7, 3.8).rect(x + 1, y - 4.6, 7, 3.8).rect(x - 6.8, y + 0.8, 5.8, 7.6).rect(x + 1, y + 0.8, 5.8, 7.6).ellipse(x - 3.6, y - 7.2, 3.4, 1.9).ellipse(x + 3.6, y - 7.2, 3.4, 1.9).fill(color);
    return;
  }
  if (kind === 'medical') { g.rect(x - 8, y - 2.8, 16, 5.6).rect(x - 2.8, y - 8, 5.6, 16).fill(color); return; }
  if (kind === 'generator') { g.poly([x + 2.2, y - 9.5, x - 6, y + 1.5, x - 0.8, y + 1.5, x - 2.2, y + 9.5, x + 6, y - 2, x + 0.8, y - 2]).fill(color); return; }
  // A box on a parachute
  if (kind === 'supply') { g.moveTo(x - 8, y - 1).arc(x, y - 1, 8, Math.PI, Math.PI * 2).closePath().fill(color).moveTo(x - 7, y - 1).lineTo(x, y + 6).lineTo(x + 7, y - 1).stroke({ width: 1.4, color }).rect(x - 3.4, y + 3.4, 6.8, 5.6).fill(color); return; }
  g.moveTo(x - 4.2, y - 3.6).arc(x, y - 3.6, 4.2, Math.PI, Math.PI * 2.3).quadraticCurveTo(x, y, x, y + 2.8).stroke({ width: 3.2, color, cap: 'round', join: 'round' }).circle(x, y + 7.4, 2).fill(color);
}
