/** Submachine gun, shotgun, rifle, grenade launcher, minigun and bullet storm at every level. The rules are in src/sim/levels/guns.ts. */
import { STORM, byTier } from '../../sim/content';
import {
  AIMED, BACK, BACKWARDS, BEAM, BELT, BLAST, BOUNCED, BRASS, CLAP, GRENADE, HEAVY, HOLE, HORNET, HOT, LANCE, LEFT, NEAR, OPEN, PIERCED, PIT, RIFLE, RUNNING, SEAM, SEAM_UNIT, SHOVING, SLAM, SMALL, SMG, STEADY, STILL, STRAY, SWEEP, TEMPEST, WHIRL,
  aimed, bracing, flips,
} from '../../sim/levels/guns';
import { STORMING } from '../../sim/levels/types';
import type { Forked } from '../../sim/rung';
import type { FormEvent, Player } from '../../sim/sim';
import type { Synth } from '../../synth';
import { effect } from '../../voices';
import { circle, rr } from '../draw';
import type { Renderer } from '../renderer';
import type { Flying, LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type At = { x: number; y: number; a: number; mode: number };
/** One colour for each last form: hornets, thunder, the lance, the pit, the turbine, the finale */
const AMBER = 0xffdf2e, STEEL = 0x6cbcff, WHITE = 0xf2fbff, VIOLET = 0xb566ff, TEAL = 0x7df5e6, CORAL = 0xff7a5a;
const CALM = 0x7dffb8, BRASSY = 0xffc24a, EMBER = 0xff8a3a, SPOT = 0xff4a4a;

function ring(r: Renderer, x: number, y: number, tint: number, size: number, grow: number, life = 0.25): void {
  r.emit({ tex: r.atlas.ring, x, y, life, size, grow, tint, glow: true, drag: 0 });
}
function sparks(r: Renderer, x: number, y: number, tint: number, n: number, v: number, a = 0, wide = Math.PI): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-wide, wide), s = rnd(0.3, 1) * v; r.emit({ x, y, vx: Math.cos(d) * s, vy: Math.sin(d) * s, life: rnd(0.15, 0.38), size: rnd(0.22, 0.45), tint, glow: true, drag: 4 }); }
}
function smoke(r: Renderer, x: number, y: number, a: number, v: number, size: number, life = 0.45): void {
  r.emit({ tex: r.atlas.smoke, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, size, grow: 1.2, alpha: 0.3, tint: 0xb8bcc4 });
}
/** Light at the muzzle, and a shell that jumps out. big: 0 to 1 */
function flash(r: Renderer, e: At, tint: number, big: number, shells = 1): void {
  r.light(e.x, e.y, 240 + 260 * big, tint, 0.07 + 0.03 * big);
  r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.055 + 0.03 * big, size: 0.4 + 0.5 * big, tint, glow: true });
  r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * 14, y: e.y + Math.sin(e.a) * 14, rot: e.a, life: 0.06 + 0.03 * big, size: 0.3 + 0.5 * big, tint, glow: true });
  for (let i = 0; i < shells; i++) {
    const s = e.a + Math.PI / 2 + rnd(-0.4, 0.4), v = rnd(90, 170);
    r.emit({ tex: r.atlas.shell, x: e.x - Math.cos(e.a) * 22, y: e.y - Math.sin(e.a) * 22, vx: Math.cos(s) * v, vy: Math.sin(s) * v, vr: rnd(-20, 20), life: 0.42, drag: 5, stain: true });
  }
}
const shake = (r: Renderer, by: number, most = 9) => { r.shake = Math.min(most, r.shake + by); };
/** A streak that fades at the end of its way */
function streak(r: Renderer, b: Flying, tint: number, long: number, wide: number, core = false): void {
  const fade = Math.min(1, (1 - b.k) * 5);
  r.glow.put(r.atlas.bullet, b.x, b.y, b.a, long, wide, tint, fade, 0.8);
  if (core) r.glow.put(r.atlas.bullet, b.x, b.y, b.a, long * 0.6, wide * 0.5, 0xffffff, fade, 0.8);
}
/** Somewhere along the barrel of what somebody holds */
const ahead = (p: Player, x: number, y: number, d: number) => ({ x: x + Math.cos(p.face) * d, y: y + Math.sin(p.face) * d });

// ── Submachine gun ────────────────────────────────────────────────

const rattle = (pitch: number, buzz = 0) => effect('rapid', 0.24 + buzz * 0.08, (s) => {
  s.crack(0.3, 2600 * pitch);
  s.driven(2.5, 0.75, (d) => { d.burst(0.085, 1.1, 'lowpass', 4200 * pitch, 650, 0.9); d.thump(300 * pitch, 125 * pitch, 0.09, 1.2, 0, 0.03); });
  s.knock([1350 * pitch, 2300 * pitch], 0.03, 0.2, 0.028);
  if (buzz) s.tone('sawtooth', 190, 250, 0.26, 0.16, 0.02, { attack: 0.03, fm: [0.21, 0.3] });
}, { room: 'near', gate: 28 });

const TRACER = 0xffe9b8;
const smgBullet = (tint: number, long: number) => (r: Renderer, b: Flying): void => {
  if (b.mode & HORNET) {
    // A little curved trail, black stripes on yellow, and wings one hardly sees
    const wing = 0.75 + 0.25 * Math.sin(r.time * 90 + b.i);
    r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.3, 0.3, AMBER, 0.6);
    r.fxBatch.put(r.atlas.extra.hornet!, b.x, b.y, b.a, 1.15, 1.15 * wing);
    if (Math.random() < 0.45) r.emit({ x: b.x, y: b.y, life: 0.2, size: 0.28, tint: AMBER, glow: true, drag: 0 });
    return;
  }
  const steady = b.mode & STEADY;
  streak(r, b, tint, long * (steady ? 1.35 : 1), steady ? 0.95 : 1.1);
};
const smg: readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[] = [
  {},
  {
    // A folding stock of wire and a longer jacket with holes
    art: (g) => { rr(g, -13, -2.6, 11, 1.7, 0.6, '#8b95a4'); rr(g, -13, 1, 11, 1.7, 0.6, '#8b95a4'); rr(g, -14, -3, 2.2, 6, 0.8, '#a9b3c2'); rr(g, -3, -3, 19, 6, 1.5, '#3b414b'); rr(g, 14, -2.4, 13, 4.8, 1, '#5b6472'); for (const x of [16.5, 20, 23.5]) circle(g, x, 0, 0.9, '#1a1e24', 0); rr(g, 5, 2, 4, 8, 1, '#2a2e35'); },
    bullet: smgBullet(TRACER, 1),
    // A grip for the second hand, with a level in it
    gear: (g) => { rr(g, 18, 2.2, 4, 7.4, 1.2, '#4d9bd8', '#10283c', 0.9); circle(g, 20, 5.2, 1.1, '#d6f0ff', 0); },
    shot(r, e) { flash(r, e, 0xffd58a, e.mode & STEADY ? 0.02 : 0.12); shake(r, 0.6); },
    modes: { [STEADY]: { shot: rattle(1.22) } },
    or: {
      // A strap that flutters behind
      gear: (g) => { g.beginPath(); g.moveTo(-4, 4); g.lineTo(-17, 8); g.lineTo(-13, 10.4); g.lineTo(-18, 14); g.lineTo(-2, 8.6); g.closePath(); g.fillStyle = '#ff6a4a'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#3a120c'; g.stroke(); },
      special: {
        // The feet kick up dust, and the rounds have an echo
        [RUNNING]: {
          shot(r, e) { if (Math.random() < 0.4) smoke(r, e.x - Math.cos(e.a) * 30, e.y - Math.sin(e.a) * 30 + 12, rnd(0, 6.28), 30, 0.16, 0.3); },
          bullet: (r, b) => r.glow.put(r.atlas.bullet, b.x - Math.cos(b.a) * 16, b.y - Math.sin(b.a) * 16, b.a, 0.7, 0.7, 0xff8a5a, 0.6, 0.8),
        },
      },
      modes: { [RUNNING]: { shot: rattle(1.1) } },
    },
  },
  {
    // Darker, with a wide jacket
    art: (g) => { rr(g, -13, -2.6, 11, 1.7, 0.6, '#8b95a4'); rr(g, -13, 1, 11, 1.7, 0.6, '#8b95a4'); rr(g, -14, -3, 2.2, 6, 0.8, '#a9b3c2'); rr(g, -3, -3.2, 19, 6.4, 1.5, '#4a4438'); rr(g, 14, -2.6, 13, 5.2, 1, '#6b6354'); for (const x of [16.5, 20, 23.5]) circle(g, x, 0, 0.9, '#1a1e24', 0); rr(g, 3, 1.5, 4, 10, 1, '#2a2e35'); },
    // Two magazines taped together, one of them upside down
    gear: (g) => { rr(g, 3, -11.5, 4, 10, 1, '#2a2e35'); rr(g, 8, -13, 4, 10, 1, '#d6a03a'); rr(g, 2.4, -8.6, 10.2, 2.8, 0.6, '#efe6cc', '', 0); },
    bullet: smgBullet(TRACER, 1),
    // The full one glints as long as it is there
    frame(r, _sim, p, _v, x, y) {
      if (!flips(p, p.active) || p.reload > 0) return;
      const m = ahead(p, x, y, 26), k = 0.7 + 0.3 * Math.sin(r.time * 7);
      r.glow.put(r.atlas.glow, m.x + Math.sin(p.face) * 9, m.y - Math.cos(p.face) * 9, 0, 0.2 * k, 0.2 * k, BRASSY, 0.85);
    },
    forms: {
      // It turns around in the hand: half a circle of brass
      [SMG.flip](r, e) {
        const x = e.x + Math.cos(e.a) * 26, y = e.y + Math.sin(e.a) * 26;
        r.light(x, y, 150, BRASSY, 0.1);
        for (const s of [0, Math.PI]) r.emit({ tex: r.atlas.slash, x, y, rot: e.a + s, vr: 22, life: 0.2, size: 0.34, tint: BRASSY, glow: true, drag: 0 });
        ring(r, x, y, BRASSY, 0.12, 3, 0.2);
      },
    },
    formSounds: { [SMG.flip]: effect('load', 0.3, (s) => { s.burst(0.09, 0.35, 'bandpass', 900, 2600, 1.4); s.knock([700, 1700], 0.05, 0.7, 0.08); s.click(2500, 0.5, 0.1); }, { room: 'near' }) },
    or: {
      // A rose like on a watering can
      gear: (g) => { g.beginPath(); g.moveTo(25, -2); g.lineTo(32, -7.5); g.lineTo(32, 7.5); g.lineTo(25, 2); g.closePath(); g.fillStyle = '#58b8a8'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#0f2c28'; g.stroke(); rr(g, 31, -8, 2.6, 16, 1, '#a8ece0', '#0f2c28', 0.8); },
      bullet: smgBullet(0xa8f0e0, 1),
      // It flashes where the round goes, not where one aims
      shot(r, e) {
        const a = e.a + (SWEEP.angles[SWEEP.modes.indexOf(e.mode & (LEFT | NEAR))] ?? 0);
        flash(r, { ...e, a }, 0xa8f0e0, 0.1);
        r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(a) * 24, y: e.y + Math.sin(a) * 24, rot: a, life: 0.09, size: 0.7, tint: 0xa8f0e0, glow: true });
        shake(r, 0.6);
      },
      modes: { [LEFT]: { shot: rattle(1.12) }, [NEAR]: { shot: rattle(1.03) } },
    },
  },
  {
    // Yellow and black, with a round drum like the nest of a wasp
    art: (g) => { rr(g, -13, -2.6, 11, 1.7, 0.6, '#2a2620'); rr(g, -13, 1, 11, 1.7, 0.6, '#2a2620'); rr(g, -14, -3, 2.2, 6, 0.8, '#e8c020'); rr(g, -3, -3.6, 21, 7.2, 1.8, '#f0c81e'); for (const x of [1, 6.5, 12]) rr(g, x, -3.4, 2.6, 6.8, 0.4, '#1d1a14', '', 0); rr(g, 17, -2.6, 13, 5.2, 1, '#2a2620'); rr(g, 28, -3.2, 3, 6.4, 0.8, '#f0c81e'); circle(g, 8, 7.4, 6.2, '#2a2620'); circle(g, 8, 7.4, 3.6, '#f0c81e', 0.8); circle(g, 8, 7.4, 1.2, '#1d1a14', 0); },
    bullet: smgBullet(0xffe88a, 1.05),
    shot(r, e) { const out = (e.mode & HORNET) > 0; flash(r, e, out ? AMBER : 0xffe08a, out ? 0.6 : 0.1); if (out) ring(r, e.x, e.y, AMBER, 0.1, 2.4, 0.2); shake(r, out ? 1.4 : 0.7); },
    forms: { [SMG.sting](r, e) { ring(r, e.x, e.y, AMBER, 0.08, 2, 0.16); sparks(r, e.x, e.y, AMBER, 4, 130); } },
    sounds: { shot: rattle(0.9) },
    modes: { [HORNET]: { shot: rattle(1.05, 2) } },
    formSounds: { [SMG.sting]: effect('strike', 0.24, (s) => { s.tone('sawtooth', 260, 420, 0.16, 0.22, 0, { attack: 0.01, fm: [0.18, 0.35] }); s.click(3600, 0.35, 0.1); s.burst(0.05, 0.3, 'highpass', 3800, 5200, 0.8, 0.1); }, { room: 'near', gate: 90 }) },
  },
];

// ── Shotgun ───────────────────────────────────────────────────────

/** The fan of a shot as rays on the ground */
function fan(r: Renderer, e: At, tint: number, wide: number, far: number, n = 5): void {
  for (let i = 0; i < n; i++) {
    const a = e.a + ((i / (n - 1)) * 2 - 1) * wide;
    r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(a) * 22, y: e.y + Math.sin(a) * 22, vx: Math.cos(a) * far * 4, vy: Math.sin(a) * far * 4, rot: a, life: 0.13, size: 0.55, grow: 1, tint, glow: true, drag: 5 });
  }
}
const pellet = (tint: number, size: number) => (r: Renderer, b: Flying): void => {
  if (b.mode & STRAY) {
    streak(r, b, STEEL, 0.9, 1.2, true);
    if (Math.random() < 0.3) r.emit({ x: b.x, y: b.y, vx: rnd(-50, 50), vy: rnd(-50, 50), life: 0.14, size: 0.22, tint: STEEL, glow: true });
    return;
  }
  streak(r, b, tint, size * 0.85, size * 1.15);
};
const boom = (deep: number, twice: boolean, thunder = false) => effect('heavy', thunder ? 1.2 : 0.9, (s) => {
  for (const at of twice ? [0, 0.022] : [0]) {
    s.crack(0.9, 1500 * deep, at, 0.02);
    s.driven(4.5, 0.85, (d) => { d.burst(0.32, 1.4, 'lowpass', 4200 * deep, 200, 0.7, at); d.thump(170 * deep, 60 * deep, 0.24, twice ? 1.3 : 1, at, 0.07); });
  }
  s.burst(0.12, 0.22, 'bandpass', 2600, 900, 0.6, 0.008);
  s.burst(thunder ? 1.05 : 0.7, 0.14, 'lowpass', 900, 130, 0.7, 0.04);
}, { room: 'far', trim: twice ? 1 : 0 });
const slammed = (r: Renderer, e: At, tint: number): void => { flash(r, e, tint, 1, 2); fan(r, e, tint, 0.34, 150, 7); for (const s of [-1, 0, 1]) smoke(r, e.x, e.y, e.a + s * 0.5, 130, 0.45, 0.6); shake(r, 5, 11); };
const shotgun: readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[] = [
  {},
  {
    // An open chamber with a red shell in it
    art: (g) => { rr(g, -9, -3.4, 15, 6.8, 2, '#7a4a28'); rr(g, 5, -3, 27, 6, 1, '#4d545f'); rr(g, 5, -0.4, 27, 0.9, 0, '#2a3038', '', 0); rr(g, 14, -3.9, 10, 7.8, 1.5, '#8f5a31'); rr(g, 5.4, -1.9, 7, 3.8, 1, '#d8332a'); rr(g, 5.4, -1.9, 1.8, 3.8, 0.4, '#f0c25a', '', 0); },
    bullet: pellet(TRACER, 1),
    shot(r, e) { flash(r, e, 0xffd58a, 0.55); smoke(r, e.x, e.y, e.a, 70, 0.3); shake(r, 2.6); },
    // Three red shells on the side
    gear: (g) => { for (const x of [-1, 3.6, 8.2]) { rr(g, x, 3.4, 3.6, 5.6, 0.8, '#d8332a', '#3a0f0c', 0.8); rr(g, x, 7.2, 3.6, 1.8, 0.4, '#f0c25a', '', 0); } },
    special: { [SLAM]: { shot(r, e) { slammed(r, e, 0xff9a5a); }, bullet: (r, b) => { if (!(b.mode & STRAY)) streak(r, b, 0xff8a5a, 1.36, 1.84, true); } } },
    // The heavy one is in the chamber
    frame(r, _sim, p, _v, x, y) {
      if (p.beat[p.active] !== 2 || p.reload > 0) return;
      const m = ahead(p, x, y, 24), beat = 0.75 + 0.25 * Math.sin(r.time * 8);
      r.glow.put(r.atlas.glow, m.x, m.y, 0, 0.3 * beat, 0.3 * beat, 0xff4a30, 0.9);
    },
    modes: { [SLAM]: { shot: boom(0.86, true) } },
    or: {
      // Cut off with a saw: a wide mouth with a ragged edge
      gear: (g) => { g.beginPath(); g.moveTo(24, -3.4); g.lineTo(32, -8.4); for (const [x, y] of [[29.6, -5], [33, -2.6], [30, 0], [33, 2.6], [29.6, 5], [32, 8.4]] as const) g.lineTo(x, y); g.lineTo(24, 3.4); g.closePath(); g.fillStyle = '#e8903a'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#3a1c08'; g.stroke(); },
      shot(r, e) { flash(r, e, 0xffc07a, 0.6); fan(r, e, 0xffb060, 0.6, 85, 7); for (const s of [-1, 1]) smoke(r, e.x, e.y, e.a + s * 0.7, 90, 0.32); shake(r, 2.8); },
      sounds: { shot: boom(1.2, false) },
    },
  },
  {
    art: (g) => { rr(g, -9, -3.4, 15, 6.8, 2, '#3a3f47'); rr(g, 5, -3.2, 27, 6.4, 1, '#59616d'); rr(g, 5, -0.4, 27, 0.9, 0, '#2a3038', '', 0); rr(g, 13, -4.2, 10, 8.4, 1.5, '#2c3138'); rr(g, 5.4, -1.9, 6, 3.8, 1, '#d8332a'); },
    // A boxing glove of steel under the barrel
    gear: (g) => { rr(g, 14, -9.4, 12, 6, 2.6, '#8fa3ba', '#1c2632', 0.9); for (const x of [17.4, 20.6]) rr(g, x, -9, 0.9, 3.4, 0.3, '#3c4a5c', '', 0); rr(g, 24, -8.6, 3.4, 4.4, 1.4, '#d8e6f6', '#1c2632', 0.8); },
    forms: {
      // The ground gives off dust where somebody goes down
      [BLAST.fall](r, e) {
        for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y, vx: Math.cos(a) * rnd(40, 120), vy: Math.sin(a) * rnd(40, 120), life: rnd(0.3, 0.5), size: rnd(0.18, 0.34), grow: 0.8, tint: 0xb3a48c, alpha: 0.55 }); }
        r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + Math.PI / 2, life: 0.14, size: 0.6, tint: 0xfff0d0, glow: true });
      },
    },
    formSounds: { [BLAST.fall]: effect('strike', 0.34, (s) => { s.thump(130, 48, 0.2, 1.1); s.knock([120, 260, 410], 0.09, 0.6, 0.01); s.burst(0.16, 0.25, 'lowpass', 1500, 300, 0.8, 0.02); }, { room: 'near', gate: 60 }) },
    or: {
      // A thin tube along the barrel that goes on ahead of it
      gear: (g) => { rr(g, 8, 3.2, 38, 2.8, 1, '#a8c4e0', '#1a2836', 0.9); for (const x of [14, 28]) rr(g, x, 2.6, 2.4, 4, 0.6, '#4a5e74', '', 0); rr(g, 44, 2.6, 3, 4, 0.8, '#e6f2ff', '#1a2836', 0.8); },
      bullet: (r, b) => { pellet(0xd8ecff, 1.1)(r, b); if (!(b.mode & STRAY)) r.glow.put(r.atlas.bullet, b.x - Math.cos(b.a) * 14, b.y - Math.sin(b.a) * 14, b.a, 1.5, 0.7, 0x9cc8f0, 0.5, 0.8); },
      shot(r, e) { flash(r, e, 0xd8ecff, 0.5); fan(r, e, 0xbcdcff, 0.14, 210, 3); smoke(r, e.x, e.y, e.a, 150, 0.3); shake(r, 2.8); },
      sounds: { shot: effect('heavy', 1, (s) => { s.crack(0.95, 2100, 0, 0.012); s.driven(4.2, 0.85, (d) => { d.burst(0.26, 1.3, 'lowpass', 4800, 240, 0.75); d.thump(185, 64, 0.22, 1.1, 0, 0.06); }); s.burst(0.85, 0.16, 'lowpass', 1300, 160, 0.7, 0.08, 0.03); }, { room: 'far' }) },
    },
  },
  {
    // Four short barrels of blue steel
    art: (g) => { rr(g, -10, -4, 14, 8, 2.4, '#263142'); rr(g, 3, -7, 9, 14, 2, '#35465e'); for (const y of [-6.6, -3, 0.6, 4.2]) { rr(g, 11, y, 19, 2.9, 0.8, '#5f86b8', undefined, 1); rr(g, 12, y + 0.5, 16, 0.8, 0.3, '#a9d2ff', '', 0); } rr(g, 27, -7.6, 4, 15.2, 1, '#8fc4ff'); circle(g, 7, 0, 2.2, '#bfe6ff', 0.9); },
    bullet: pellet(0xbfe0ff, 1.1),
    shot(r, e) {
      flash(r, e, 0xa8d4ff, 0.75, 2); fan(r, e, STEEL, 0.28, 120); smoke(r, e.x, e.y, e.a, 90, 0.35); shake(r, 3.4);
    },
    forms: {
      // The shot goes on out of the other side: a shockwave as wide as the fan
      [BLAST.thunder](r, e) {
        r.light(e.x, e.y, 420, STEEL, 0.14);
        r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.1, size: 0.9, tint: WHITE, glow: true });
        ring(r, e.x, e.y, STEEL, 0.2, 5, 0.22);
        for (let n = 0; n < CLAP.on; n++) {
          const a = e.a + (n - (CLAP.on - 1) / 2) * CLAP.fan;
          r.emit({ tex: r.atlas.slash, x: e.x, y: e.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, rot: a - 0.7, life: 0.2, size: 0.28, grow: 2.2, tint: STEEL, glow: true, alpha: 0.7 });
        }
        sparks(r, e.x, e.y, 0xd8f0ff, 9, 320, e.a, 0.9);
        shake(r, 3, 10);
      },
    },
    sounds: { shot: boom(0.92, false, true) },
    modes: { [SLAM]: { shot: boom(0.78, true, true) } },
    formSounds: { [BLAST.thunder]: effect('blast', 1.6, (s) => {
      s.crack(1, 2600, 0, 0.02);
      s.driven(5, 0.9, (d) => { d.burst(0.4, 1.3, 'lowpass', 5200, 160, 0.7); d.thump(120, 38, 0.45, 1.3, 0, 0.1); });
      for (const [at, v] of [[0.28, 0.4], [0.55, 0.28], [0.85, 0.18]] as const) s.burst(0.5, v, 'lowpass', 420, 90, 0.8, at, 0.08);
    }, { room: 'far', trim: -3, gate: 80 }) },
  },
];

// ── Rifle ─────────────────────────────────────────────────────────

/** Four thin corners around somebody */
function bracket(r: Renderer, x: number, y: number, tint: number): void {
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    r.emit({ tex: r.atlas.cut, x: x + Math.cos(a) * 40, y: y + Math.sin(a) * 40, vx: -Math.cos(a) * 90, vy: -Math.sin(a) * 90, rot: a + Math.PI / 2, life: 0.35, size: 0.4, tint, glow: true, drag: 4 });
  }
}
/** Light along the line of the beam. The pieces are as long as they have to be. */
function line(r: Renderer, e: FormEvent, tint: number, life: number, size: number, step = 58): void {
  const long = e.n * SEAM_UNIT;
  for (let d = step / 2; d < long; d += step) r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * d, y: e.y + Math.sin(e.a) * d, rot: e.a, life, size, tint, glow: true, drag: 0 });
}
const rifleBullet = (tint: number) => (r: Renderer, b: Flying): void => {
  if (b.mode & SEAM) return;
  if (!(b.mode & BEAM)) { streak(r, b, tint, 1.7, 1.25, true); return; }
  r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 5.5, 3, WHITE, 1, 0.8);
  r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.9, 0.9, WHITE, 0.8);
};
const NOTES = [0, 4, 7, 12];
const rifle: readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[] = [
  {},
  {
    // A fat scope whose lens glints red
    art: (g) => { rr(g, -11, -3.2, 19, 6.4, 2, '#5f3d22'); rr(g, 7, -1.9, 35, 3.8, 0.8, '#4b525d'); rr(g, 40, -2.6, 4, 5.2, 0.8, '#2a2f37'); rr(g, 1, -5.6, 17, 5, 2, '#22262c'); circle(g, 17, -3.1, 1.8, '#9cc8e0', 0.9); },
    // The red eye of the scope
    gear: (g) => { rr(g, 13.5, -8.4, 6, 6, 2.6, '#22262c', '#0c0e12', 0.8); circle(g, 16.6, -5.4, 2.4, '#ff4a3a', 0.8); circle(g, 17.2, -6.2, 0.8, '#ffd8d0', 0); },
    bullet: rifleBullet(0xffe0c0),
    forms: { [RIFLE.spot](r, e) { bracket(r, e.x, e.y, SPOT); r.light(e.x, e.y, 130, SPOT, 0.12); } },
    formSounds: { [RIFLE.spot]: effect('strike', 0.24, (s) => { s.click(2400, 0.5); s.tone('sine', 1760, 1760, 0.12, 0.16, 0.035, { attack: 0.004 }); }, { room: 'near' }) },
    or: {
      // A bolt with a long brass handle
      gear: (g) => { rr(g, 0, 2.2, 9, 2.6, 1, '#c8d2de', '#1c2430', 0.8); rr(g, 1, 3.4, 2.6, 7, 1, '#ffc24a', '#4a3208', 0.8); circle(g, 2.3, 11, 2.4, '#ffd980', 0.9); },
      forms: {
        // The bolt flies back and forth: a stroke along the gun, and a shell
        [RIFLE.next](r, e) {
          const x = e.x + Math.cos(e.a) * 24, y = e.y + Math.sin(e.a) * 24, side = e.a + Math.PI / 2;
          ring(r, x, y, BRASSY, 0.1, 3.4, 0.18);
          for (const s of [-1, 1]) r.emit({ tex: r.atlas.cut, x, y, vx: Math.cos(e.a) * 220 * s, vy: Math.sin(e.a) * 220 * s, rot: e.a, life: 0.14, size: 0.55, tint: BRASSY, glow: true, drag: 6 });
          r.emit({ tex: r.atlas.shell, x, y, vx: Math.cos(side) * 190, vy: Math.sin(side) * 190, vr: 22, life: 0.42, size: 1.2, drag: 5, stain: true });
        },
      },
      formSounds: { [RIFLE.next]: effect('load', 0.24, (s) => { s.click(2100, 0.55); s.knock([820, 1900], 0.045, 0.6, 0.035); s.click(2900, 0.5, 0.075); }, { room: 'near' }) },
    },
  },
  {
    art: (g) => { rr(g, -12, -3.4, 20, 6.8, 2, '#3b2c22'); rr(g, 7, -2.2, 39, 4.4, 0.8, '#59616d'); rr(g, 44, -3, 4, 6, 0.8, '#e8b06a'); rr(g, 1, -6, 16, 5, 2, '#22262c'); circle(g, 16, -3.5, 1.8, '#9cc8e0', 0.9); },
    // Copper coils along the barrel
    gear: (g) => { for (const x of [23, 28, 33, 38]) rr(g, x, -3.8, 3, 7.6, 0.8, '#d98442', '#3a1c08', 0.8); },
    bullet: rifleBullet(0xffc48a),
    forms: Object.fromEntries(Array.from({ length: PIERCED - 1 }, (_, i) => [i + 1, (r: Renderer, e: FormEvent) => {
      // Every body it comes out of leaves a wider ring across its way
      r.emit({ tex: r.atlas.slash, x: e.x, y: e.y, rot: e.a - 0.7, vx: Math.cos(e.a) * 160, vy: Math.sin(e.a) * 160, life: 0.16, size: 0.22 + 0.13 * i, grow: 1.4, tint: EMBER, glow: true });
      sparks(r, e.x, e.y, 0xffd8a0, 3 + i * 2, 220 + 60 * i, e.a, 0.4);
    }])),
    formSounds: Object.fromEntries(Array.from({ length: PIERCED - 1 }, (_, i) => {
      const f = 660 * 2 ** (NOTES[i + 1]! / 12);
      return [i + 1, effect('strike', 0.42, (s) => { s.ring(f, 0.36, 0.3); s.crack(0.25, f * 3, 0, 0.004); s.thump(f / 5, f / 9, 0.08, 0.5); }, { room: 'near', trim: -2 })];
    })),
    or: {
      // A ring to look through, far ahead on the barrel
      gear: (g) => { rr(g, 32, -4, 2.2, 3, 0.4, '#1c2430', '', 0); g.beginPath(); g.arc(33, -8, 4, 0, 7); g.lineWidth = 3; g.strokeStyle = '#0f2c22'; g.stroke(); g.lineWidth = 1.7; g.strokeStyle = '#7dffb8'; g.stroke(); circle(g, 33, -8, 1, '#eafff2', 0); },
      // It has settled: a dot at the muzzle, and a thin line ahead
      frame(r, _sim, p, v, x, y) {
        if (!aimed(p, p.active) || p.reload > 0 || !v.weapon.visible) return;
        const m = ahead(p, x, y, 50), k = 0.85 + 0.15 * Math.sin(r.time * 10);
        r.glow.put(r.atlas.glow, m.x, m.y, 0, 0.26 * k, 0.26 * k, CALM, 0.95);
        r.glow.put(r.atlas.cut, m.x + Math.cos(p.face) * 40, m.y + Math.sin(p.face) * 40, p.face, 1.3, 0.4, CALM, 0.5);
      },
      special: {
        [AIMED]: {
          shot(r, e) { ring(r, e.x, e.y, CALM, 0.12, 4, 0.2); r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * 40, y: e.y + Math.sin(e.a) * 40, rot: e.a, life: 0.14, size: 1.3, tint: CALM, glow: true }); shake(r, 2, 9); },
          bullet: (r, b) => { if (b.mode & SEAM) return; r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 3, 2.4, CALM, 0.8, 0.8); r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.45, 0.45, CALM, 0.7); },
        },
      },
      modes: { [AIMED]: { shot: effect('heavy', 1.2, (s) => { s.crack(1, 2500, 0, 0.01); s.driven(5, 0.88, (d) => { d.burst(0.3, 1.4, 'lowpass', 5600, 230, 0.75); d.thump(165, 48, 0.32, 1.5, 0, 0.08); }); s.ring(880, 0.8, 0.12, 0.03); }, { room: 'far', trim: 0.5 }) } },
    },
  },
  {
    // A lance: longer than its owner is tall, white steel with a red band
    art: (g) => { rr(g, -16, -3.6, 24, 7.2, 2.4, '#dfe7ef'); rr(g, -16, -3.6, 5, 7.2, 1.6, '#8a2430'); rr(g, 7, -2.6, 42, 5.2, 0.8, '#c2ccd8'); rr(g, 7, -0.5, 42, 1, 0, '#6e7a88', '', 0); rr(g, 24, -3.6, 5, 7.2, 0.8, '#b8303c'); g.beginPath(); g.moveTo(48, -5); g.lineTo(64, 0); g.lineTo(48, 5); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#12151a'; g.stroke(); rr(g, 0, -6.6, 15, 4.8, 2, '#2a2f37'); circle(g, 14, -4.2, 2.2, '#ff5a4a', 0.9); },
    bullet: rifleBullet(WHITE),
    shot(r, e) {
      if (!(e.mode & BEAM)) { flash(r, e, 0xe8f4ff, 0.7); smoke(r, e.x, e.y, e.a, 70, 0.3); shake(r, 3); return; }
      flash(r, e, WHITE, 1);
      ring(r, e.x, e.y, WHITE, 0.15, 5, 0.2);
      for (const s of [-1, 1]) smoke(r, e.x, e.y, e.a + s * 1.3, 170, 0.5, 0.5);
      shake(r, 6, 11);
    },
    // Standing still folds the legs out, and light gathers at the tip
    frame(r, _sim, p, v, x, y) {
      const k = bracing(p, p.active);
      if (k < 0.15 || p.reload > 0 || !v.weapon.visible) return;
      const leg = ahead(p, x, y, 40), tip = ahead(p, x, y, 66), done = k >= 1;
      for (const s of [-1, 1]) {
        const a = p.face + s * (0.25 + 0.75 * k);
        r.fxBatch.put(r.atlas.cut, leg.x + Math.cos(a) * 11, leg.y + Math.sin(a) * 11, a, 0.32, 1.5, 0xc2ccd8, 0.95);
      }
      const size = done ? 0.36 + 0.05 * Math.sin(r.time * 12) : 0.22 * k;
      r.glow.put(r.atlas.glow, tip.x, tip.y, 0, size, size, WHITE, 0.95);
      if (done) r.glow.put(r.atlas.cut, tip.x + Math.cos(p.face) * 44, tip.y + Math.sin(p.face) * 44, p.face, 1.2, 0.5, WHITE, 0.45);
    },
    forms: {
      // The way of the beam stays behind as a white seam in the ground, and tears open
      [RIFLE.seam](r, e) { line(r, e, WHITE, LANCE.wait, 1.2, 64); },
      [RIFLE.tear](r, e) {
        line(r, e, WHITE, 0.16, 1.15, 64);
        const long = Math.min(800, e.n * SEAM_UNIT), n = Math.round(long / 70);
        for (let i = 0; i < n; i++) {
          const d = (i + 0.5) * 70, s = i % 2 ? 1 : -1, a = e.a + (s * Math.PI) / 2;
          r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * d, y: e.y + Math.sin(e.a) * d, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, rot: a + 0.3, life: 0.2, size: 0.5, tint: 0xffc8c8, glow: true, drag: 5 });
        }
        shake(r, 2, 9);
      },
    },
    sounds: { shot: effect('heavy', 1.1, (s) => {
      s.crack(0.9, 3000, 0, 0.007);
      s.driven(4.4, 0.85, (d) => { d.burst(0.24, 1.3, 'lowpass', 5200, 280, 0.8, 0.006); d.thump(180, 58, 0.24, 1.4, 0.006, 0.06); });
      s.burst(0.8, 0.13, 'lowpass', 1200, 180, 0.7, 0.12, 0.03);
    }, { room: 'far' }) },
    modes: { [BEAM]: { shot: effect('heavy', 1.5, (s) => {
      // It takes a breath, then everything at once
      s.burst(0.05, 0.12, 'highpass', 6000, 2500, 0.8, 0, 0.04);
      s.crack(1, 3600, 0.05, 0.012);
      s.driven(5.5, 0.9, (d) => { d.burst(0.42, 1.5, 'lowpass', 7000, 220, 0.7, 0.05); d.thump(150, 40, 0.42, 1.5, 0.05, 0.09); });
      s.ring(1480, 1, 0.12, 0.07); s.ring(2217, 0.8, 0.07, 0.07);
      s.burst(1, 0.12, 'lowpass', 900, 120, 0.7, 0.2, 0.05);
    }, { room: 'far', trim: 1 }) } },
    formSounds: { [RIFLE.tear]: effect('skill', 0.6, (s) => { s.burst(0.34, 0.8, 'bandpass', 900, 5200, 1.8, 0, 0.03); s.grains(12, 0.3, 0.4, 1800, 5200); s.driven(3, 0.6, (d) => d.thump(210, 70, 0.2, 1, 0.02)); }, { room: 'far', trim: 1 }) },
  },
];

// ── Grenade launcher ──────────────────────────────────────────────

const grenade = (r: Renderer, b: Flying): void => {
  const A = r.atlas;
  if (b.mode & SMALL) {
    const up = Math.sin(b.k * Math.PI) * 14;
    r.shadows.put(A.shadow, b.x + 2, b.y + 4, 0, 0.3, 0.2);
    r.fxBatch.put(A.extra.bomblet!, b.x, b.y - up, r.time * 14, 1);
    r.glow.put(A.glow, b.x, b.y - up, 0, 0.18, 0.18, EMBER, 0.5 + 0.5 * Math.sin(r.time * 50));
    return;
  }
  if (b.mode & OPEN) {
    // A dark ball, and rings that close in on it
    const wide = PIT.range / 32;
    r.things.put(A.extra.pit!, b.x, b.y, r.time * 3, 0.75 + b.k * 0.5);
    for (const at of [0, 0.5]) { const k = (b.k * 2 + at) % 1; r.glow.put(A.ring, b.x, b.y, 0, wide * (1 - k), wide * (1 - k), VIOLET, 0.4 * k); }
    r.glow.put(A.glow, b.x, b.y, 0, 0.7 + b.k, 0.7 + b.k, VIOLET, 0.4);
    if (Math.random() < 0.6) { const a = rnd(0, 6.28), d = rnd(80, PIT.range); r.emit({ tex: A.cut, x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 4, vy: -Math.sin(a) * d * 4, rot: a, life: 0.2, size: 0.3, tint: VIOLET, glow: true, drag: 0 }); }
    return;
  }
  // The second time it hops over the ground
  const hop = b.mode & BOUNCED ? Math.sin(b.k * Math.PI) * 18 : 0, hole = (b.mode & HOLE) > 0;
  if (hop) r.shadows.put(A.shadow, b.x + 2, b.y + 5, 0, 0.5, 0.32);
  r.fxBatch.put(A.extra[hole ? 'holeGrenade' : 'bandGrenade']!, b.x, b.y - hop, r.time * (hop ? 26 : 18), 1 + hop / 60);
  r.glow.put(A.bullet, b.x, b.y - hop, b.a, hole ? 1.5 : 1, hole ? 2.1 : 1.5, hole ? VIOLET : hop ? 0x9dff6a : 0xffa040, 0.8, 1);
};
/** Out of a wide tube: a cough of light and a ring of smoke */
function cough(r: Renderer, e: At, tint: number, big: number): void {
  flash(r, e, tint, 0.4 + big, 0);
  for (const s of [-1, 0, 1]) smoke(r, e.x, e.y, e.a + s * 0.8, 90, 0.34 + 0.15 * big, 0.5);
  shake(r, 2.6 + big * 2);
}
const tube = (g: Parameters<NonNullable<LevelLook['art']>>[0], body: string, light: string, band: string) => { rr(g, -8, -4.8, 27, 9.6, 2, body); rr(g, 6, -5.6, 9, 11.2, 2.4, light); rr(g, 9.6, -5.6, 1.8, 11.2, 0, '#1a1f14', '', 0); rr(g, 17, -5.8, 14, 11.6, 2, light); rr(g, 20, -5.8, 3.6, 11.6, 0.4, band, '', 0); rr(g, 28, -3.8, 4, 7.6, 1, '#15180f'); };
const launcher: readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[] = [
  {},
  {
    art: (g) => tube(g, '#4d5a3a', '#66774c', '#a8b48a'),
    // Rubber bands in bright green
    gear: (g) => { for (const x of [4, 8.4, 12.8]) rr(g, x, -6.6, 2.6, 13.2, 1.1, '#8ce04a', '#1c3208', 0.8); },
    bullet: grenade,
    shot(r, e) { cough(r, e, 0xffc67a, 0); },
    forms: { [GRENADE.bounce](r, e) { ring(r, e.x, e.y, 0x9dff6a, 0.08, 2, 0.18); for (let i = 0; i < 4; i++) { const a = rnd(0, 6.28); smoke(r, e.x, e.y, a, 60, 0.16, 0.3); } } },
    formSounds: { [GRENADE.bounce]: effect('strike', 0.3, (s) => { s.knock([310, 640, 1120], 0.12, 0.9); s.click(1600, 0.35, 0.004); s.knock([350, 720], 0.07, 0.3, 0.11); }, { room: 'near' }) },
    or: {
      // A red sight on top, with a cross in it
      gear: (g) => { rr(g, 3, -12, 9, 6.4, 1.6, '#3a1412', '#120606', 0.8); circle(g, 7.5, -8.8, 2.6, '#ff4a3a', 0); rr(g, 7, -11.6, 1, 5.6, 0, '#ffe0d8', '', 0); rr(g, 4.7, -9.3, 5.6, 1, 0, '#ffe0d8', '', 0); },
      forms: {
        // A fist of light into the one it runs into
        [GRENADE.direct](r, e) {
          r.light(e.x, e.y, 240, SPOT, 0.14);
          r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.12, size: 0.8, tint: 0xffd0c0, glow: true });
          for (let i = 0; i < 4; i++) r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + Math.PI / 4 + (i * Math.PI) / 2, life: 0.22, size: 1.1, tint: SPOT, glow: true });
          sparks(r, e.x, e.y, 0xffb090, 8, 300, e.a, 0.7);
        },
      },
      formSounds: { [GRENADE.direct]: effect('strike', 0.42, (s) => { s.thump(210, 58, 0.18, 1.4); s.crack(0.6, 1500, 0, 0.01); s.knock([240, 520, 900], 0.1, 0.7, 0.006); }, { room: 'near', trim: 1 }) },
    },
  },
  {
    art: (g) => tube(g, '#53503a', '#7d7348', '#c8b070'),
    // Four small ones wait on the side of the tube
    gear: (g) => { for (const x of [-5, 0, 5, 10]) circle(g, x, 8.2, 2.6, '#ff8a2a', 1); },
    shot(r, e) { cough(r, e, 0xffb45a, 0.15); },
    sounds: { shot: effect('heavy', 0.6, (s) => {
      s.driven(2.2, 0.9, (d) => { d.thump(300, 66, 0.26, 1.1, 0, 0.1); d.burst(0.05, 0.5, 'lowpass', 1500, 300, 0.8); });
      s.knock([195, 400, 700], 0.16, 0.42);
      s.burst(0.35, 0.2, 'bandpass', 700, 1500, 0.8, 0.02, 0.03);
      for (let i = 0; i < 4; i++) s.click(1500 + i * 220, 0.22, 0.1 + i * 0.03);
    }, { room: 'near' }) },
    or: {
      // Two small wings at the back
      gear: (g) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-1, s * 4.6); g.lineTo(-13, s * 13); g.lineTo(-9, s * 8.4); g.lineTo(-15, s * 7.4); g.lineTo(-8, s * 4); g.closePath(); g.fillStyle = '#eef6ff'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#26324a'; g.stroke(); } },
      shot(r, e) { cough(r, e, 0xd8ecff, 0.1); },
      sounds: { shot: effect('heavy', 0.55, (s) => { s.driven(2.2, 0.9, (d) => { d.thump(260, 74, 0.24, 1.1, 0, 0.1); d.burst(0.05, 0.5, 'lowpass', 1700, 300, 0.8); }); s.burst(0.3, 0.22, 'bandpass', 500, 2200, 0.9, 0.02, 0.05); }, { room: 'near' }) },
      forms: {
        // Air shoots up from below: streaks that all go the same way, and a flat ring as wide as the explosion
        [GRENADE.high](r, e) {
          r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.28, size: 0.5, grow: (e.n / 57 - 0.5) / 0.28, tint: 0xd8ecff, glow: true, drag: 0 });
          const n = r.lowEffects ? 5 : 11;
          for (let i = 0; i < n; i++) { const x = e.x + rnd(-0.8, 0.8) * e.n, y = e.y + rnd(-0.5, 0.6) * e.n; r.emit({ tex: r.atlas.cut, x, y, vx: 0, vy: -rnd(180, 340), rot: -Math.PI / 2, life: rnd(0.25, 0.45), size: rnd(0.4, 0.7), tint: 0xd8ecff, glow: true, drag: 3 }); }
        },
      },
      formSounds: { [GRENADE.high]: effect('strike', 0.6, (s) => { s.burst(0.4, 0.6, 'bandpass', 300, 2400, 1.2, 0, 0.12); s.tone('sine', 190, 620, 0.32, 0.25, 0.02, { attack: 0.05 }); }, { room: 'near', gate: 80 }) },
    },
  },
  {
    // A wide violet mouth
    art: (g) => { rr(g, -9, -5, 27, 10, 2.4, '#3a3148'); rr(g, 3, -6.6, 12, 13.2, 3.2, '#55456e'); for (const y of [-4, -0.7, 2.6]) rr(g, 5, y, 8, 1.6, 0.6, '#231b30', '', 0); g.beginPath(); g.moveTo(17, -5); g.lineTo(34, -9.5); g.lineTo(34, 9.5); g.lineTo(17, 5); g.closePath(); g.fillStyle = '#8a5ad0'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#12101a'; g.stroke(); rr(g, 31, -9.8, 4, 19.6, 1.6, '#c9a2ff'); rr(g, 33, -6.4, 2.4, 12.8, 1, '#120a1c', '', 0); },
    shot(r, e) { const hole = (e.mode & HOLE) > 0; cough(r, e, hole ? VIOLET : 0xffb45a, hole ? 0.6 : 0.2); if (hole) ring(r, e.x, e.y, VIOLET, 0.3, -1, 0.25); },
    // The next one is the hole: its mouth glows
    frame(r, _sim, p, _v, x, y) {
      if (p.beat[p.active] !== PIT.every - 1 || p.reload > 0) return;
      const m = ahead(p, x, y, 48), k = (r.time * 1.6) % 1;
      r.glow.put(r.atlas.ring, m.x, m.y, 0, 0.42 * (1 - k), 0.42 * (1 - k), VIOLET, k);
      r.glow.put(r.atlas.glow, m.x, m.y, 0, 0.3, 0.3, VIOLET, 0.8);
    },
    forms: { [GRENADE.open](r, e) { r.light(e.x, e.y, 360, VIOLET, 0.5); sparks(r, e.x, e.y, VIOLET, 8, 160); } },
    modes: { [HOLE]: { shot: effect('heavy', 0.8, (s) => { s.driven(2.6, 0.9, (d) => { d.thump(210, 44, 0.4, 1.3, 0, 0.12); d.burst(0.08, 0.6, 'lowpass', 1200, 240, 0.8); }); s.tone('triangle', 520, 130, 0.5, 0.25, 0.02); s.knock([150, 330, 560], 0.2, 0.5); }, { room: 'far' }) } },
    formSounds: { [GRENADE.open]: effect('skill', 0.72, (s) => { s.tone('sawtooth', 60, 520, 0.58, 0.2, 0, { attack: 0.45 }); s.burst(0.6, 0.6, 'bandpass', 220, 2600, 1.6, 0, 0.52); s.tone('sine', 1400, 90, 0.08, 0.3, 0.6); }, { room: 'far', trim: 2 }) },
  },
];

// ── Minigun ───────────────────────────────────────────────────────

const mini = (g: Parameters<NonNullable<LevelLook['art']>>[0], box: string, barrel: string, ringed: string, hot: string) => { rr(g, -9, -6.4, 19, 12.8, 3, box); rr(g, -5, -3.4, 9, 6.8, 1.4, '#2a2f37', '', 0); for (const y of [-5.4, -2.8, -0.2, 2.4]) { rr(g, 9, y, 30, 2.4, 0.8, barrel, undefined, 1); rr(g, 27, y + 0.3, 11, 1.8, 0.5, hot, '', 0); } rr(g, 15, -6.6, 3, 13.2, 1, ringed); rr(g, 33, -6.6, 4, 13.2, 1, ringed); };
const volley = (rise: number, second: number, howl = 0) => effect('rapid', 0.2, (s) => {
  s.crack(0.5, 2200 * rise);
  s.driven(4, 0.8, (d) => { d.burst(0.09, 1.2, 'lowpass', 3600 * rise, 520, 0.9); d.thump(195 * rise, 96, 0.075, 0.9, 0, 0.03); });
  s.tone('sawtooth', 420 * rise, 410 * rise, 0.14, 0.035, 0, { attack: 0.02 });
  if (second) s.tone('sawtooth', 630 * rise, 655 * rise, 0.15, second, 0, { attack: 0.03 });
  if (howl) s.tone('triangle', 1250, 1320, 0.16, howl, 0, { attack: 0.04 });
}, { room: 'near', gate: 40, trim: 0.5 });
const lead = (tint: number, long: number) => (r: Renderer, b: Flying): void => streak(r, b, tint, long, 1.1);
/** Flames lick out between the barrels, and smoke comes off them */
function glowing(r: Renderer, p: Player, x: number, y: number): void {
  if (p.using <= 0 || p.reload > 0) return;
  for (const d of [30, 40, 50]) { const m = ahead(p, x, y, d); r.glow.put(r.atlas.glow, m.x, m.y, 0, 0.28, 0.2, 0xff5a2a, 0.5); }
  if (Math.random() < 0.08) { const m = ahead(p, x, y, 44); smoke(r, m.x, m.y, -Math.PI / 2, 40, 0.16, 0.5); }
}
const minigun: readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[] = [
  {},
  {
    art: (g) => mini(g, '#434a55', '#8994a3', '#59616d', '#59616d'),
    // The barrels glow at the front
    gear: (g) => { for (const y of [-5.2, -2.6, 0, 2.6]) rr(g, 25, y, 7, 2, 0.6, '#ff7a3a', '', 0); rr(g, 23, -6.8, 2.4, 13.6, 0.8, '#ffb04a', '#4a1c08', 0.8); },
    bullet: lead(TRACER, 1),
    shot(r, e) { flash(r, e, 0xffd58a, 0.1); shake(r, 0.7); },
    frame(r, _sim, p, _v, x, y) { glowing(r, p, x, y); },
    special: { [HOT]: { shot(r, e) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.07, size: 0.34, tint: EMBER, glow: true }); }, bullet(r, b) { r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 1.45, 1.5, EMBER, 0.8, 0.8); if (b.i % 3 === 0) r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.24, 0.24, EMBER, 0.6); } } },
    modes: { [HOT]: { shot: volley(1.06, 0.06) } },
    or: {
      // Two exhausts that point back
      gear: (g) => { for (const y of [-11, 7]) { rr(g, -14, y, 13, 4, 1.2, '#b8c4d2', '#1c2430', 0.9); rr(g, -15.6, y - 0.6, 3, 5.2, 0.8, '#5fd0ff', '#10283c', 0.8); } },
      special: {
        // Both of them blow the other way, and carry whoever holds it along
        [BACKWARDS]: { shot(r, e) { for (const s of [-1, 1]) { const x = e.x - Math.cos(e.a) * 44 - Math.sin(e.a) * 9 * s, y = e.y - Math.sin(e.a) * 44 + Math.cos(e.a) * 9 * s; r.emit({ tex: r.atlas.cut, x, y, vx: Math.cos(e.a) * 120, vy: Math.sin(e.a) * 120, rot: e.a, life: 0.16, size: 0.6, tint: 0x5fd0ff, glow: true, drag: 2 }); } if (Math.random() < 0.3) smoke(r, e.x - Math.cos(e.a) * 40, e.y - Math.sin(e.a) * 40, e.a, 70, 0.22, 0.35); } },
      },
      modes: { [BACKWARDS]: { shot: volley(0.94, 0.03, 0.03) } },
    },
  },
  {
    art: (g) => mini(g, '#39424f', '#8994a3', '#c79a3a', '#c79a3a'),
    // An armoured shield on both sides of the barrels
    gear: (g) => { for (const y of [-15, 5.4]) { rr(g, 12, y, 5, 9.6, 1.6, '#5f8ac0', '#14202e', 0.9); circle(g, 14.5, y + 4.8, 1.2, '#cfe4ff', 0); } },
    // Broad and blunt, with a bow wave
    special: { [SHOVING]: { bullet(r, b) { if (b.i % 2) r.glow.put(r.atlas.cut, b.x, b.y, b.a + Math.PI / 2, 0.42, 1, 0x9cc4ff, 0.75 * Math.min(1, (1 - b.k) * 5)); } } },
    modes: { [SHOVING]: { shot: volley(0.84, 0.02) } },
    or: {
      // A tusk of ivory beside the barrels
      gear: (g) => { g.beginPath(); g.moveTo(10, 7); g.quadraticCurveTo(26, 17, 43, 8.6); g.quadraticCurveTo(28, 11, 18, 5.4); g.closePath(); g.fillStyle = '#f4e8c8'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#4a3a1c'; g.stroke(); rr(g, 10, 5, 5, 5, 1.4, '#e0a83a', '#4a3208', 0.8); },
      special: { [HEAVY]: { bullet: (r, b) => r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 0.9, 2.1, 0xffe0a0, 0.8 * Math.min(1, (1 - b.k) * 5), 0.8) } },
      modes: { [HEAVY]: { shot: volley(0.74, 0.01) } },
      forms: {
        // Chips fly off whoever is big enough
        [BELT.giant](r, e) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.09, size: 0.5, tint: 0xffe0a0, glow: true }); sparks(r, e.x, e.y, 0xffe0a0, 5, 240, e.a + Math.PI, 0.9); },
      },
      formSounds: { [BELT.giant]: effect('strike', 0.24, (s) => { s.thump(170, 70, 0.12, 0.9); s.knock([330, 760], 0.05, 0.6, 0.004); }, { room: 'near', gate: 110 }) },
    },
  },
  {
    // Six white barrels around a turbine
    art: (g) => { rr(g, -11, -7.4, 20, 14.8, 4, '#e4edf2'); circle(g, -1, 0, 5.4, '#2f7f88'); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; rr(g, -1 + Math.cos(a) * 2.9 - 0.8, Math.sin(a) * 2.9 - 0.8, 1.6, 1.6, 0.4, '#a8fff2', '', 0); } for (const y of [-7.4, -4.9, -2.4, 0.1, 2.6, 5.1]) rr(g, 9, y, 33, 2.2, 0.8, '#f4f8fa', undefined, 0.9); rr(g, 16, -8, 3.4, 16, 1, '#3fb5b0'); rr(g, 37, -8, 4, 16, 1, '#3fb5b0'); },
    bullet: lead(0xe0fff8, 1.1),
    shot(r, e) { flash(r, e, 0xe8fff8, 0.14); shake(r, 0.8); },
    frame(r, _sim, p, _v, x, y) {
      const n = p.beat[p.active];
      if (!n) return;
      // It fills up towards the next whirl, and leaves a wake once its owner runs
      const k = (n % WHIRL.every) / WHIRL.every, m = ahead(p, x, y, 16);
      r.glow.put(r.atlas.slash, m.x, m.y, r.time * (8 + 22 * k), 0.24 + 0.16 * k, undefined, TEAL, 0.3 + 0.6 * k);
      if (n >= WHIRL.every && p.moving && Math.random() < 0.4) r.emit({ tex: r.atlas.cut, x: x + rnd(-12, 12), y: y + rnd(-12, 12), rot: Math.atan2(p.y - p.py, p.x - p.px), life: 0.2, size: 0.4, tint: TEAL, glow: true, alpha: 0.6 });
    },
    forms: {
      // The brass that lay around comes along
      [BELT.whirl](r, e) {
        r.light(e.x, e.y, 360, TEAL, 0.16);
        const turn = rnd(0, 6.28);
        for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.slash, x: e.x, y: e.y, rot: turn + (i * Math.PI * 2) / 3, vr: 14, life: 0.24, size: 0.5, grow: 3, tint: TEAL, glow: true, drag: 0, alpha: 0.5 });
        r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.24, size: 0.8, grow: 6, tint: TEAL, glow: true, drag: 0, alpha: 0.6 });
        for (let i = 0; i < 18; i++) {
          const a = turn + (i / 18) * Math.PI * 2, t = a + 1.1;
          r.emit({ tex: r.atlas.shell, x: e.x + Math.cos(a) * 34, y: e.y + Math.sin(a) * 34, vx: Math.cos(t) * 420, vy: Math.sin(t) * 420, rot: t, vr: 22, life: 0.4, size: 1.2, drag: 5, stain: i % 3 === 0 });
        }
        shake(r, 2, 8);
      },
    },
    sounds: { shot: volley(1.02, 0.03, 0.05) },
    modes: { [SHOVING]: { shot: volley(0.96, 0.04, 0.08) }, [HEAVY]: { shot: volley(0.86, 0.03, 0.08) } },
    formSounds: { [BELT.whirl]: effect('skill', 0.75, (s) => { s.tone('triangle', 900, 2300, 0.22, 0.25, 0, { attack: 0.12 }); s.burst(0.5, 0.8, 'bandpass', 700, 3000, 1.4, 0.14, 0.05); s.grains(16, 0.4, 0.5, 2400, 5600, 0.18); s.thump(150, 55, 0.24, 0.9, 0.16); }, { room: 'near', trim: 1 }) },
  },
];

// ── Bullet storm ──────────────────────────────────────────────────

/** 0 to 1: how far a storm is */
const spent = (p: Player): number => Math.min(1, Math.max(0, 1 - p.storm / byTier(STORM.seconds, STORM.perTier, p.abilities[1].tier)));
/** The flashes of both muzzles run together into a ring, closer and brighter towards the end */
function crown(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  if (p.storm <= 0) return;
  const k = spent(p), n = r.lowEffects ? 4 : 8, turn = p.storm * STORM.turn;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2, near = 1 - (i % (n / 2)) / (n / 2);
    r.glow.put(r.atlas.cut, x + Math.cos(a) * 46, y + Math.sin(a) * 46, a, 0.35 + 0.35 * k, 1.2, tint, near * (0.15 + 0.75 * k));
  }
}
/** Streaks on the ground run around the gunner from behind, both ways, to where they look */
function wedge(r: Renderer, p: Player, x: number, y: number): void {
  if (p.storm <= 0) return;
  for (const s of [-1, 1]) for (let n = 0; n < (r.lowEffects ? 2 : 5); n++) {
    const k = (r.time * 0.9 + n * 0.2) % 1, a = p.face + s * (2.9 - 2.55 * k), d = 104 + (n % 2) * 34;
    r.glow.put(r.atlas.cut, x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI / 2, 0.7, 1.5, 0xffa050, 0.75 * Math.sin(k * Math.PI));
  }
}
const spin = (s: Synth, until: number) => {
  for (let i = 0; i < 10; i++) s.click(1100 + i * 130, 0.25 + i * 0.03, i * (0.052 - i * 0.0026));
  s.tone('sawtooth', 90, until, 0.38, 0.1, 0, { attack: 0.2 });
  s.crack(0.5, 1800, 0.32);
  s.driven(3.5, 0.9, (d) => { d.burst(0.2, 1, 'lowpass', 3200, 200, 0.8, 0.32); d.thump(165, 62, 0.24, 1.1, 0.32); });
};
const storm: readonly LevelLook[] = [
  {},
  {
    forms: { [TEMPEST.trip](r, e) { for (let i = 0; i < 4; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.shell, x: e.x, y: e.y + 8, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, rot: a, vr: 18, life: 0.35, drag: 5 }); } smoke(r, e.x, e.y + 8, -1.6, 30, 0.2, 0.35); } },
    formSounds: { [TEMPEST.trip]: effect('strike', 0.4, (s) => { for (const [i, f] of [3100, 3900, 3400, 4600].entries()) s.ring(f, 0.16, 0.2, i * 0.05); s.thump(140, 60, 0.12, 0.6, 0.04); }, { room: 'near', gate: 160, trim: -3 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) { crown(r, p, x, y, 0xffd27a); },
    sounds: { used: effect('special', 1.3, (s) => { spin(s, 380); for (let i = 0; i < 4; i++) s.tone('sawtooth', 220 * 2 ** (i / 3), 230 * 2 ** (i / 3), 0.2, 0.09, 0.4 + i * 0.2, { attack: 0.04 }); s.burst(0.7, 0.14, 'lowpass', 700, 2400, 0.7, 0.4, 0.3); }, { room: 'far', trim: 1 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) { crown(r, p, x, y, 0xffb45a); wedge(r, p, x, y); },
    sounds: { used: effect('special', 1.5, (s) => { spin(s, 420); s.burst(1.1, 0.5, 'bandpass', 320, 1300, 1.8, 0.34, 0.6); s.burst(0.9, 0.3, 'bandpass', 1500, 500, 2.2, 0.5, 0.3); }, { room: 'far', trim: 1 }) },
  },
  {
    bullet(r, b) {
      const mode = b.mode - STORMING, A = r.atlas;
      if (b.blast) { r.fxBatch.put(A.grenade, b.x, b.y, r.time * 20, 1.1); r.glow.put(A.bullet, b.x, b.y, b.a, 1, 1.6, 0xffa040, 0.8, 1); return; }
      // It stands in the air, and trembles
      if (mode === STILL) {
        const t = 0.7 + 0.3 * Math.sin(r.time * 9 + b.i * 1.7);
        r.glow.put(A.bullet, b.x, b.y, b.a, 0.8, 1.8, CORAL, 0.95 * t);
        r.glow.put(A.dot, b.x, b.y, 0, 0.32, 0.32, 0xffffff, 0.8 * t);
        return;
      }
      if (mode === BACK) { streak(r, b, CORAL, 1.8, 1.4, true); return; }
      streak(r, b, TRACER, 1, 1.1);
    },
    frame(r, _sim, p, _v, x, y) {
      crown(r, p, x, y, CORAL); wedge(r, p, x, y);
      // Nothing moves for a moment: a ring closes around the gunner
      const left = p.after[1];
      if (p.storm <= 0 && left > 0) { const size = 1.2 + left * 14; r.glow.put(r.atlas.ring, x, y, 0, size, size, CORAL, 0.7); }
    },
    forms: { [TEMPEST.back](r, e) { ring(r, e.x, e.y, CORAL, 7, -14, 0.3); r.light(e.x, e.y, 460, CORAL, 0.3); shake(r, 5, 11); } },
    sounds: { used: effect('special', 1.7, (s) => { spin(s, 460); s.burst(1.1, 0.5, 'bandpass', 320, 1500, 1.8, 0.34, 0.6); for (const f of [220, 277, 330]) s.tone('sawtooth', f, f * 1.02, 1, 0.06, 0.5, { attack: 0.5 }); }, { room: 'far', trim: 1 }) },
    formSounds: { [TEMPEST.back]: effect('special', 1.1, (s) => { for (let i = 0; i < 9; i++) s.tone('sine', 3200 - i * 90, 1100, 0.16, 0.12, i * 0.018, { attack: 0.01 }); s.crack(0.9, 2200, 0.16, 0.02); s.driven(4.5, 0.9, (d) => { d.burst(0.4, 1.3, 'lowpass', 4600, 170, 0.7, 0.16); d.thump(150, 42, 0.4, 1.3, 0.16, 0.09); }); s.grains(14, 0.5, 0.35, 1800, 4800, 0.18); }, { room: 'far' }) },
  },
];

export const guns: LevelLooks = {
  weapons: { smg, shotgun, rifle, launcher, minigun },
  abilities: { storm },
  zones: {
    // Shells on the ground, always in the same places. They come one after the other and roll away at the end.
    brass(r, z) {
      const long = byTier(STORM.seconds, STORM.perTier, 2) + BRASS.after, fade = Math.min(1, z.life), n = r.lowEffects ? 16 : 40, here = Math.min(1, Math.max(0.25, (long - z.life) / 2));
      r.things.put(r.atlas.glow, z.x, z.y, 0, z.r / 34, z.r / 36, 0xc08a30, 0.12 * fade);
      for (let i = 0; i < n * here; i++) {
        const a = i * 2.39996, d = Math.sqrt((i + 0.5) / n) * z.r;
        r.things.put(r.atlas.shell, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, i * 1.7, 1, 1, i % 3 ? 0xffffff : 0xffe0a0, 0.95 * fade);
      }
    },
  },
  textures: {
    hornet: [26, 22, (g) => {
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(-1, s * 5.4, 3, 5, s * 0.5, 0, 7); g.fillStyle = 'rgba(225,245,255,.8)'; g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(20,20,16,.7)'; g.stroke(); }
      g.beginPath(); g.ellipse(0, 0, 8.5, 4.2, 0, 0, 7); g.fillStyle = '#ffd820'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#17140c'; g.stroke();
      for (const x of [-5, -1.6, 1.8]) rr(g, x, -3.6, 1.7, 7.2, 0.4, '#17140c', '', 0);
      circle(g, 6.6, 0, 2.6, '#17140c', 0); rr(g, -11.5, -0.6, 4, 1.2, 0.3, '#17140c', '', 0);
    }],
    bandGrenade: [22, 16, (g) => { rr(g, -8, -4.6, 13, 9.2, 3, '#5e6e42'); rr(g, 3, -3.6, 5, 7.2, 2.6, '#c9d2b0'); rr(g, -4, -4.4, 3.6, 8.8, 0.3, '#9dff5a', '', 0); }],
    holeGrenade: [26, 20, (g) => { rr(g, -10, -6, 15, 12, 4, '#4a3a66'); rr(g, 3, -4.8, 6.5, 9.6, 3, '#c9a2ff'); circle(g, -3, 0, 3.4, '#0c0712', 1); circle(g, -3, 0, 1.3, '#c98aff', 0); }],
    bomblet: [16, 16, (g) => { circle(g, 0, 0, 5.4, '#ff8a2a', 1.6); rr(g, -5, -1, 10, 2, 0.3, '#6e3410', '', 0); circle(g, -1.8, -2.4, 1.3, '#ffe0b0', 0); }],
    pit: [64, 64, (g) => {
      const f = g.createRadialGradient(0, 0, 4, 0, 0, 30); f.addColorStop(0, '#000000'); f.addColorStop(0.55, '#0a0412'); f.addColorStop(0.8, 'rgba(70,30,120,.75)'); f.addColorStop(1, 'rgba(70,30,120,0)');
      g.fillStyle = f; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(200,150,255,.8)'; for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; g.beginPath(); g.arc(0, 0, 20, a, a + 1.3); g.stroke(); }
    }],
  },
};
