/** Submachine gun, shotgun, rifle, grenade launcher, minigun and bullet storm at every level. The rules are in src/sim/levels/guns.ts. */
import { STORM, byTier, type WeaponId } from '../../sim/content';
import {
  BACK, BEAM, BELT, BLAST, BOUNCED, BRASS, CLAP, DOUBLE, GRENADE, HOLE, HORNET, HOT, LANCE, OPEN, PIERCED, PIT, RIFLE, SEAM, SEAM_UNIT, SLAM, SMALL, SMG, STEADY, STILL, STRAY, TEMPEST, WHIRL,
  bracing, stacked, warmth,
} from '../../sim/levels/guns';
import { STORMING } from '../../sim/levels/types';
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
const BRASSY = 0xffc24a, EMBER = 0xff8a3a, SPOT = 0xff4a4a;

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

const rattle = (pitch: number, double: boolean, buzz = 0) => effect('rapid', 0.24 + buzz * 0.08, (s) => {
  for (const at of double ? [0, 0.036] : [0]) {
    s.crack(0.3, 2600 * pitch, at);
    s.driven(2.5, 0.75, (d) => { d.burst(0.085, 1.1, 'lowpass', 4200 * pitch, 650, 0.9, at); d.thump(300 * pitch, 125 * pitch, 0.09, 1.2, at, 0.03); });
  }
  s.knock([1350 * pitch, 2300 * pitch], 0.03, 0.2, 0.028);
  if (buzz) s.tone('sawtooth', 190, 250, 0.26, 0.16, 0.02, { attack: 0.03, fm: [0.21, 0.3] });
}, { room: 'near', gate: 28 });

const TRACER = 0xffe9b8;
const smgBullet = (tint: number, long: number) => (r: Renderer, b: Flying): void => {
  if (b.mode === HORNET) {
    // A little curved trail, black stripes on yellow, and wings one hardly sees
    const wing = 0.75 + 0.25 * Math.sin(r.time * 90 + b.i);
    r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.3, 0.3, AMBER, 0.6);
    r.fxBatch.put(r.atlas.extra.hornet!, b.x, b.y, b.a, 1.15, 1.15 * wing);
    if (Math.random() < 0.45) r.emit({ x: b.x, y: b.y, life: 0.2, size: 0.28, tint: AMBER, glow: true, drag: 0 });
    return;
  }
  const steady = b.mode & STEADY;
  streak(r, b, b.mode & DOUBLE ? 0xffc870 : tint, long * (steady ? 1.35 : 1), steady ? 0.95 : 1.1);
};
/** Rounds that come out two at a time: two lights beside the muzzle, as long as there are some */
function twins(r: Renderer, p: Player, x: number, y: number): void {
  const left = stacked(p, p.active);
  if (!left || p.reload > 0) return;
  const m = ahead(p, x, y, 34), size = 0.12 + 0.012 * left;
  for (const s of [-1, 1]) r.glow.put(r.atlas.glow, m.x - Math.sin(p.face) * s * 5, m.y + Math.cos(p.face) * s * 5, 0, size, size, BRASSY, 0.95);
}
const smg: readonly LevelLook[] = [
  {},
  {
    // A folding stock of wire and a longer jacket with holes
    art: (g) => { rr(g, -13, -2.6, 11, 1.7, 0.6, '#8b95a4'); rr(g, -13, 1, 11, 1.7, 0.6, '#8b95a4'); rr(g, -14, -3, 2.2, 6, 0.8, '#a9b3c2'); rr(g, -3, -3, 19, 6, 1.5, '#3b414b'); rr(g, 14, -2.4, 13, 4.8, 1, '#5b6472'); for (const x of [16.5, 20, 23.5]) circle(g, x, 0, 0.9, '#1a1e24', 0); rr(g, 5, 2, 4, 8, 1, '#2a2e35'); },
    bullet: smgBullet(TRACER, 1),
    shot(r, e) { flash(r, e, 0xffd58a, e.mode & STEADY && e.mode < HORNET ? 0.02 : 0.12); shake(r, 0.6); },
    modes: { [STEADY]: { shot: rattle(1.22, false) } },
  },
  {
    // Two magazines taped together
    art: (g) => { rr(g, -13, -2.6, 11, 1.7, 0.6, '#8b95a4'); rr(g, -13, 1, 11, 1.7, 0.6, '#8b95a4'); rr(g, -14, -3, 2.2, 6, 0.8, '#a9b3c2'); rr(g, -3, -3.2, 19, 6.4, 1.5, '#4a4438'); rr(g, 14, -2.6, 13, 5.2, 1, '#6b6354'); for (const x of [16.5, 20, 23.5]) circle(g, x, 0, 0.9, '#1a1e24', 0); rr(g, 3, 1.5, 4, 10, 1, '#2a2e35'); rr(g, 8, 1.5, 4, 10, 1, '#d6a03a'); rr(g, 2.4, 5.4, 10.2, 2.6, 0.6, '#c9c2b0', '', 0); },
    bullet: smgBullet(TRACER, 1),
    shot(r, e) { const two = !!(e.mode & DOUBLE); flash(r, e, two ? BRASSY : 0xffd58a, two ? 0.4 : 0.1, two ? 2 : 1); shake(r, two ? 1 : 0.6); },
    frame(r, _sim, p, _v, x, y) { twins(r, p, x, y); },
    sounds: { reloaded: effect('load', 0.4, (s) => { s.knock([620, 1500], 0.05, 0.5); s.click(2100, 0.4, 0.02); s.knock([700, 1700], 0.05, 0.55, 0.13); s.click(2500, 0.45, 0.15); }, { room: 'near' }) },
    modes: { [DOUBLE]: { shot: rattle(0.95, true) }, [DOUBLE | STEADY]: { shot: rattle(1.18, true) } },
  },
  {
    // Yellow and black, with a round drum like the nest of a wasp
    art: (g) => { rr(g, -13, -2.6, 11, 1.7, 0.6, '#2a2620'); rr(g, -13, 1, 11, 1.7, 0.6, '#2a2620'); rr(g, -14, -3, 2.2, 6, 0.8, '#e8c020'); rr(g, -3, -3.6, 21, 7.2, 1.8, '#f0c81e'); for (const x of [1, 6.5, 12]) rr(g, x, -3.4, 2.6, 6.8, 0.4, '#1d1a14', '', 0); rr(g, 17, -2.6, 13, 5.2, 1, '#2a2620'); rr(g, 28, -3.2, 3, 6.4, 0.8, '#f0c81e'); circle(g, 8, 7.4, 6.2, '#2a2620'); circle(g, 8, 7.4, 3.6, '#f0c81e', 0.8); circle(g, 8, 7.4, 1.2, '#1d1a14', 0); },
    bullet: smgBullet(0xffe88a, 1.05),
    shot(r, e) { const two = !!(e.mode & DOUBLE), out = e.mode === HORNET; flash(r, e, out || two ? AMBER : 0xffe08a, out ? 0.6 : two ? 0.4 : 0.1, two ? 2 : 1); if (out) ring(r, e.x, e.y, AMBER, 0.1, 2.4, 0.2); shake(r, out ? 1.4 : 0.7); },
    forms: { [SMG.sting](r, e) { ring(r, e.x, e.y, AMBER, 0.08, 2, 0.16); sparks(r, e.x, e.y, AMBER, 4, 130); } },
    sounds: { shot: rattle(0.9, false) },
    modes: { [HORNET]: { shot: rattle(1.05, false, 2) } },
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
  if (b.mode === STRAY) {
    streak(r, b, STEEL, 0.9, 1.2, true);
    if (Math.random() < 0.3) r.emit({ x: b.x, y: b.y, vx: rnd(-50, 50), vy: rnd(-50, 50), life: 0.14, size: 0.22, tint: STEEL, glow: true });
    return;
  }
  const slam = b.mode === SLAM ? 1.6 : 1;
  streak(r, b, slam > 1 ? 0xff8a5a : tint, size * slam * 0.85, size * slam * 1.15, slam > 1);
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
const shotgun: readonly LevelLook[] = [
  {},
  {
    // An open chamber with a red shell in it
    art: (g) => { rr(g, -9, -3.4, 15, 6.8, 2, '#7a4a28'); rr(g, 5, -3, 27, 6, 1, '#4d545f'); rr(g, 5, -0.4, 27, 0.9, 0, '#2a3038', '', 0); rr(g, 14, -3.9, 10, 7.8, 1.5, '#8f5a31'); rr(g, 5.4, -1.9, 7, 3.8, 1, '#d8332a'); rr(g, 5.4, -1.9, 1.8, 3.8, 0.4, '#f0c25a', '', 0); },
    bullet: pellet(TRACER, 1),
    shot(r, e) { if (e.mode === SLAM) { slammed(r, e, 0xff9a5a); return; } flash(r, e, 0xffd58a, 0.55); smoke(r, e.x, e.y, e.a, 70, 0.3); shake(r, 2.6); },
    // The heavy one is in the chamber
    frame(r, _sim, p, _v, x, y) {
      if (p.beat[p.active] !== 2 || p.reload > 0) return;
      const m = ahead(p, x, y, 24), beat = 0.75 + 0.25 * Math.sin(r.time * 8);
      r.glow.put(r.atlas.glow, m.x, m.y, 0, 0.3 * beat, 0.3 * beat, 0xff4a30, 0.9);
    },
    modes: { [SLAM]: { shot: boom(0.86, true) } },
  },
  {
    // A battering head of steel around the muzzle
    art: (g) => { rr(g, -9, -3.4, 15, 6.8, 2, '#3a3f47'); rr(g, 5, -3.2, 27, 6.4, 1, '#59616d'); rr(g, 5, -0.4, 27, 0.9, 0, '#2a3038', '', 0); rr(g, 13, -4.2, 10, 8.4, 1.5, '#2c3138'); rr(g, 5.4, -1.9, 6, 3.8, 1, '#d8332a'); rr(g, 29, -5, 6, 10, 1.2, '#c79a3a'); for (const y of [-3.4, -0.6, 2.2]) rr(g, 34, y, 3, 1.6, 0.3, '#e8d9a8', undefined, 0.8); },
    forms: {
      // Dust where the body meets something
      [BLAST.wall](r, e) {
        for (let i = 0; i < 5; i++) { const a = e.a + Math.PI + rnd(-1.4, 1.4); r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y, vx: Math.cos(a) * rnd(40, 120), vy: Math.sin(a) * rnd(40, 120), life: rnd(0.3, 0.5), size: rnd(0.18, 0.34), grow: 0.8, tint: 0xb3a48c, alpha: 0.55 }); }
        r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + Math.PI / 2, life: 0.14, size: 0.6, tint: 0xfff0d0, glow: true });
      },
    },
    formSounds: { [BLAST.wall]: effect('strike', 0.34, (s) => { s.thump(130, 48, 0.2, 1.1); s.knock([120, 260, 410], 0.09, 0.6, 0.01); s.burst(0.16, 0.25, 'lowpass', 1500, 300, 0.8, 0.02); }, { room: 'near', gate: 60 }) },
  },
  {
    // Four short barrels of blue steel
    art: (g) => { rr(g, -10, -4, 14, 8, 2.4, '#263142'); rr(g, 3, -7, 9, 14, 2, '#35465e'); for (const y of [-6.6, -3, 0.6, 4.2]) { rr(g, 11, y, 19, 2.9, 0.8, '#5f86b8', undefined, 1); rr(g, 12, y + 0.5, 16, 0.8, 0.3, '#a9d2ff', '', 0); } rr(g, 27, -7.6, 4, 15.2, 1, '#8fc4ff'); circle(g, 7, 0, 2.2, '#bfe6ff', 0.9); },
    bullet: pellet(0xbfe0ff, 1.1),
    shot(r, e) {
      if (e.mode === SLAM) slammed(r, e, STEEL);
      else { flash(r, e, 0xa8d4ff, 0.75, 2); fan(r, e, STEEL, 0.28, 120); smoke(r, e.x, e.y, e.a, 90, 0.35); shake(r, 3.4); }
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
  if (b.mode === SEAM) return;
  if (b.mode !== BEAM) { streak(r, b, tint, 1.7, 1.25, true); return; }
  r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 5.5, 3, WHITE, 1, 0.8);
  r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.9, 0.9, WHITE, 0.8);
};
const NOTES = [0, 4, 7, 12];
const rifle: readonly LevelLook[] = [
  {},
  {
    // A fat scope whose lens glints red
    art: (g) => { rr(g, -11, -3.2, 19, 6.4, 2, '#5f3d22'); rr(g, 7, -1.9, 35, 3.8, 0.8, '#4b525d'); rr(g, 40, -2.6, 4, 5.2, 0.8, '#2a2f37'); rr(g, 1, -5.6, 17, 5, 2, '#22262c'); circle(g, 17, -3.1, 2.3, '#ff5a4a', 0.9); circle(g, 17.4, -3.7, 0.8, '#ffd8d0', 0); },
    bullet: rifleBullet(0xffe0c0),
    forms: { [RIFLE.spot](r, e) { bracket(r, e.x, e.y, SPOT); r.light(e.x, e.y, 130, SPOT, 0.12); } },
    formSounds: { [RIFLE.spot]: effect('strike', 0.24, (s) => { s.click(2400, 0.5); s.tone('sine', 1760, 1760, 0.12, 0.16, 0.035, { attack: 0.004 }); }, { room: 'near' }) },
  },
  {
    // Copper coils along the barrel
    art: (g) => { rr(g, -12, -3.4, 20, 6.8, 2, '#3b2c22'); rr(g, 7, -2.2, 39, 4.4, 0.8, '#59616d'); for (const x of [20, 25.5, 31, 36.5]) rr(g, x, -3.4, 3, 6.8, 0.8, '#d98442'); rr(g, 44, -3, 4, 6, 0.8, '#e8b06a'); rr(g, 1, -6, 16, 5, 2, '#22262c'); circle(g, 16, -3.5, 2.3, '#ff5a4a', 0.9); },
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
  },
  {
    // A lance: longer than its owner is tall, white steel with a red band
    art: (g) => { rr(g, -16, -3.6, 24, 7.2, 2.4, '#dfe7ef'); rr(g, -16, -3.6, 5, 7.2, 1.6, '#8a2430'); rr(g, 7, -2.6, 42, 5.2, 0.8, '#c2ccd8'); rr(g, 7, -0.5, 42, 1, 0, '#6e7a88', '', 0); rr(g, 24, -3.6, 5, 7.2, 0.8, '#b8303c'); g.beginPath(); g.moveTo(48, -5); g.lineTo(64, 0); g.lineTo(48, 5); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#12151a'; g.stroke(); rr(g, 0, -6.6, 15, 4.8, 2, '#2a2f37'); circle(g, 14, -4.2, 2.2, '#ff5a4a', 0.9); },
    bullet: rifleBullet(WHITE),
    shot(r, e) {
      if (e.mode !== BEAM) { flash(r, e, 0xe8f4ff, 0.7); smoke(r, e.x, e.y, e.a, 70, 0.3); shake(r, 3); return; }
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
  if (b.mode === SMALL) {
    const up = Math.sin(b.k * Math.PI) * 14;
    r.shadows.put(A.shadow, b.x + 2, b.y + 4, 0, 0.3, 0.2);
    r.fxBatch.put(A.extra.bomblet!, b.x, b.y - up, r.time * 14, 1);
    r.glow.put(A.glow, b.x, b.y - up, 0, 0.18, 0.18, EMBER, 0.5 + 0.5 * Math.sin(r.time * 50));
    return;
  }
  if (b.mode === OPEN) {
    // A dark ball, and rings that close in on it
    const wide = PIT.range / 32;
    r.things.put(A.extra.pit!, b.x, b.y, r.time * 3, 0.75 + b.k * 0.5);
    for (const at of [0, 0.5]) { const k = (b.k * 2 + at) % 1; r.glow.put(A.ring, b.x, b.y, 0, wide * (1 - k), wide * (1 - k), VIOLET, 0.4 * k); }
    r.glow.put(A.glow, b.x, b.y, 0, 0.7 + b.k, 0.7 + b.k, VIOLET, 0.4);
    if (Math.random() < 0.6) { const a = rnd(0, 6.28), d = rnd(80, PIT.range); r.emit({ tex: A.cut, x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 4, vy: -Math.sin(a) * d * 4, rot: a, life: 0.2, size: 0.3, tint: VIOLET, glow: true, drag: 0 }); }
    return;
  }
  // The second time it hops over the ground
  const hop = b.mode === BOUNCED ? Math.sin(b.k * Math.PI) * 18 : 0, hole = b.mode === HOLE;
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
const launcher: readonly LevelLook[] = [
  {},
  {
    art: (g) => tube(g, '#4d5a3a', '#66774c', '#8ce04a'),
    bullet: grenade,
    shot(r, e) { cough(r, e, 0xffc67a, 0); },
    forms: { [GRENADE.bounce](r, e) { ring(r, e.x, e.y, 0x9dff6a, 0.08, 2, 0.18); for (let i = 0; i < 4; i++) { const a = rnd(0, 6.28); smoke(r, e.x, e.y, a, 60, 0.16, 0.3); } } },
    formSounds: { [GRENADE.bounce]: effect('strike', 0.3, (s) => { s.knock([310, 640, 1120], 0.12, 0.9); s.click(1600, 0.35, 0.004); s.knock([350, 720], 0.07, 0.3, 0.11); }, { room: 'near' }) },
  },
  {
    // Four small ones wait on the side of the tube
    art: (g) => { tube(g, '#53503a', '#7d7348', '#8ce04a'); for (const x of [-4, 1, 6, 11]) circle(g, x, -6.6, 2.6, '#ff8a2a', 1); },
    shot(r, e) { cough(r, e, 0xffb45a, 0.15); },
    sounds: { shot: effect('heavy', 0.6, (s) => {
      s.driven(2.2, 0.9, (d) => { d.thump(300, 66, 0.26, 1.1, 0, 0.1); d.burst(0.05, 0.5, 'lowpass', 1500, 300, 0.8); });
      s.knock([195, 400, 700], 0.16, 0.42);
      s.burst(0.35, 0.2, 'bandpass', 700, 1500, 0.8, 0.02, 0.03);
      for (let i = 0; i < 4; i++) s.click(1500 + i * 220, 0.22, 0.1 + i * 0.03);
    }, { room: 'near' }) },
  },
  {
    // A wide violet mouth
    art: (g) => { rr(g, -9, -5, 27, 10, 2.4, '#3a3148'); rr(g, 3, -6.6, 12, 13.2, 3.2, '#55456e'); for (const y of [-4, -0.7, 2.6]) rr(g, 5, y, 8, 1.6, 0.6, '#231b30', '', 0); g.beginPath(); g.moveTo(17, -5); g.lineTo(34, -9.5); g.lineTo(34, 9.5); g.lineTo(17, 5); g.closePath(); g.fillStyle = '#8a5ad0'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#12101a'; g.stroke(); rr(g, 31, -9.8, 4, 19.6, 1.6, '#c9a2ff'); rr(g, 33, -6.4, 2.4, 12.8, 1, '#120a1c', '', 0); },
    shot(r, e) { cough(r, e, e.mode === HOLE ? VIOLET : 0xffb45a, e.mode === HOLE ? 0.6 : 0.2); if (e.mode === HOLE) ring(r, e.x, e.y, VIOLET, 0.3, -1, 0.25); },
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
const lead = (cold: number, hot: number) => (r: Renderer, b: Flying): void => {
  if (b.mode !== HOT) { streak(r, b, cold, 1, 1.1); return; }
  streak(r, b, hot, 1.45, 1.3);
  if (b.i % 3 === 0) r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.2, 0.2, hot, 0.5);
};
/** From grey to red, and shimmering air once they are hot */
function glowing(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  const k = warmth(p, p.active);
  if (k < 0.2) return;
  for (const d of [30, 40, 50]) { const m = ahead(p, x, y, d); r.glow.put(r.atlas.glow, m.x, m.y, 0, 0.28, 0.2, tint, 0.55 * k * k); }
  if (k >= 1 && Math.random() < 0.08) { const m = ahead(p, x, y, 44); smoke(r, m.x, m.y, -Math.PI / 2, 40, 0.16, 0.5); }
}
const minigun: readonly LevelLook[] = [
  {},
  {
    art: (g) => mini(g, '#434a55', '#8994a3', '#59616d', '#d0563a'),
    bullet: lead(TRACER, EMBER),
    shot(r, e) { flash(r, e, e.mode === HOT ? EMBER : 0xffd58a, e.mode === HOT ? 0.25 : 0.1); shake(r, 0.7); },
    frame(r, _sim, p, _v, x, y) { glowing(r, p, x, y, 0xff5a2a); },
    modes: { [HOT]: { shot: volley(1.06, 0.06) } },
  },
  {
    // An armoured shield on both sides of the barrels
    art: (g) => { mini(g, '#39424f', '#8994a3', '#c79a3a', '#e0653a'); rr(g, 7, -13, 4, 9, 1.4, '#6f7d90'); rr(g, 7, 4, 4, 9, 1.4, '#6f7d90'); },
    forms: { [BELT.ping](r, e) { r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.1, size: 0.4, tint: 0xfff0b0, glow: true }); ring(r, e.x, e.y, BRASSY, 0.08, 2.4, 0.18); sparks(r, e.x, e.y, 0xd8ff8a, 6, 190); } },
    formSounds: { [BELT.ping]: effect('strike', 0.36, (s) => { s.ring(2640, 0.3, 0.3); s.click(3400, 0.4); s.squelch(0.12, 0.25, 800, 0.02); }, { room: 'near' }) },
  },
  {
    // Six white barrels around a turbine
    art: (g) => { rr(g, -11, -7.4, 20, 14.8, 4, '#e4edf2'); circle(g, -1, 0, 5.4, '#2f7f88'); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; rr(g, -1 + Math.cos(a) * 2.9 - 0.8, Math.sin(a) * 2.9 - 0.8, 1.6, 1.6, 0.4, '#a8fff2', '', 0); } for (const y of [-7.4, -4.9, -2.4, 0.1, 2.6, 5.1]) rr(g, 9, y, 33, 2.2, 0.8, '#f4f8fa', undefined, 0.9); rr(g, 16, -8, 3.4, 16, 1, '#3fb5b0'); rr(g, 37, -8, 4, 16, 1, '#3fb5b0'); },
    bullet: lead(0xe0fff8, 0xffa860),
    shot(r, e) { flash(r, e, e.mode === HOT ? 0xffc890 : 0xe8fff8, e.mode === HOT ? 0.3 : 0.12); shake(r, 0.8); },
    frame(r, _sim, p, _v, x, y) {
      glowing(r, p, x, y, 0xff9a5a);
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
    modes: { [HOT]: { shot: volley(1.12, 0.06, 0.08) } },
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
  weapons: { smg, shotgun, rifle, launcher, minigun } satisfies Partial<Record<WeaponId, readonly LevelLook[]>>,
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
