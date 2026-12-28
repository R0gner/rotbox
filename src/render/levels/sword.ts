/** Sword: Whirlwind or Heartseeker, Crescent Moon or Iron Guard, Dawnbringer. The rules are in src/sim/levels/sword.ts. */
import { ZONES, weapon } from '../../sim/content';
import { PLAYER_RADIUS } from '../../sim/sim';
import { LUNGE, SWORD, THRUST, WHIRL } from '../../sim/levels/sword';
import { PLATE } from '../../synth';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { restPose, strike } from '../melee';
import type { Renderer } from '../renderer';
import type { LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const STEEL = 0xa8dcff, OATH = 0x7fd0ff, EMBER = 0xff9a5a, DAWN = 0xffd45a;

/** A straight blade from the guard to its tip. half: how wide it is */
function blade(g: Ctx, half: number, tip: number, fill: string, line = 'rgba(8,8,12,.85)'): void {
  g.beginPath(); g.moveTo(7, -half); g.lineTo(tip - 9, -half * 0.8); g.lineTo(tip, 0); g.lineTo(tip - 9, half * 0.8); g.lineTo(7, half); g.closePath();
  g.fillStyle = fill; g.fill(); g.lineWidth = 1.4; g.strokeStyle = line; g.stroke();
}
function hilt(g: Ctx, grip: string, metal: string, guard: number): void {
  rr(g, -6, -1.7, 11, 3.4, 1.2, grip); circle(g, -7, 0, 2.6, metal, 0.9); rr(g, 4, -guard, 3.6, guard * 2, 1.2, metal);
}

/** Once around the own axis with an outstretched arm. The blade is always as far ahead of the body as it was at the start. */
const around = (turn: number, far: number) => ({ x: Math.cos(turn) * far, y: Math.sin(turn) * far });
const REST = restPose('sword');
const WHIRLING = strike(REST, { end: 0.5, lands: 0.05, trail: [0.012, 0.19], turn: -1, spin: -1 }, [
  [0.014, { x: 18, y: 18, a: 1.3, len: 1, lift: 0.2, twist: 0.45, lean: 3 }],
  [0.05, { ...around(-0.1, 26), a: -0.2, len: 1.04, lift: 0.25, twist: -0.9, lean: 5, step: 9 }],
  [0.09, { ...around(-1.7, 25), a: -2, len: 1.04, lift: 0.25, twist: -2.7, lean: 0, step: -4 }],
  [0.135, { ...around(-3.4, 25), a: -3.8, len: 1.04, lift: 0.25, twist: -4.4, lean: -3, step: 6 }],
  [0.19, { ...around(-5.2, 25), a: -5.55, len: 1.02, lift: 0.2, twist: -6, lean: 2, step: 10 }],
  [0.27, { x: 20, y: 16, a: -5.95, len: 0.98, lift: 0.15, twist: -6.3, lean: 5, step: 8 }],
  [0.38, { x: 15, y: 15, a: -5.9, len: 0.95, twist: -6.2, lean: 2, step: 3 }],
]);

/** Straight ahead with the whole body behind it, and slowly back */
const THRUSTING = strike(REST, { end: 0.46, lands: 0.05, trail: [0.012, 0.1] }, [
  [0.014, { x: 6, y: 13, a: 0.12, len: 0.95, lift: 0.1, twist: 0.6, lean: -4, step: -4 }],
  [0.05, { x: 40, y: 3, a: 0, len: 1.12, lift: 0.15, twist: -0.45, lean: 11, step: 14 }],
  [0.13, { x: 37, y: 4, a: 0.02, len: 1.1, lift: 0.15, twist: -0.4, lean: 10, step: 13 }],
  [0.3, { x: 20, y: 12, a: 0.25, len: 1, lift: 0.1, twist: 0.1, lean: 4, step: 6 }],
]);

/** The third cut is next: light runs along the edge */
function ready(r: Renderer, face: number, x: number, y: number, tint: number): void {
  const run = (r.time * 2.2) % 1, d = 30 + run * 40, a = face + 0.3;
  r.glow.put(r.atlas.glow, x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0.24, 0.24, tint, 0.9 * Math.sin(run * Math.PI));
}
/** Dust that a full turn sweeps up all around */
function sweep(r: Renderer, x: number, y: number, far: number, tint: number): void {
  r.emit({ tex: r.atlas.ring, x, y, life: 0.22, size: far / 90, grow: 2.6, tint, glow: true, alpha: 0.55 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rnd(-0.2, 0.2);
    r.emit({ tex: r.atlas.smoke, x: x + Math.cos(a) * far * 0.8, y: y + Math.sin(a) * far * 0.8, vx: Math.cos(a + 1.2) * 110, vy: Math.sin(a + 1.2) * 110, life: rnd(0.25, 0.45), size: 0.3, grow: 1, alpha: 0.35, tint: 0xb8b0a4 });
  }
}
/** Sparks along the way of the blade, on everybody it met */
function cuts(r: Renderer, x: number, y: number, marks: readonly { x: number; y: number }[], tint: number, sparks: number, size: number): void {
  for (const m of marks) {
    const a = Math.atan2(m.y - y, m.x - x) - Math.PI / 2;
    r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: a + rnd(-0.12, 0.12), life: 0.15, size, grow: 1.6, tint: 0xffffff, glow: true });
    for (let i = 0; i < sparks; i++) { const d = a + rnd(-0.35, 0.35), v = rnd(150, 380); r.emit({ x: m.x, y: m.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rnd(0.1, 0.24), size: rnd(0.2, 0.42), tint, glow: true, drag: 5 }); }
  }
}

export const sword: LevelLooks = {
  textures: {
    // The front of a cut that goes on by itself, points to the right
    crescent: [40, 72, (g) => {
      for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(-26, 0, 40 - i * 1.3, -0.95 + i * 0.05, 0.95 - i * 0.05); g.lineWidth = 2.2; g.strokeStyle = `rgba(255,255,255,${0.75 * (1 - i / 12) ** 1.4})`; g.stroke(); }
    }],
    // The sword of light that falls from the sky, seen on its way down
    dawnSword: [120, 40, (g) => {
      rr(g, -52, -2, 14, 4, 2, '#fff', '', 0); rr(g, -39, -12, 5, 24, 2, '#fff', '', 0);
      g.beginPath(); g.moveTo(-34, -6); g.lineTo(38, -4.5); g.lineTo(54, 0); g.lineTo(38, 4.5); g.lineTo(-34, 6); g.closePath(); g.fillStyle = 'rgba(255,255,255,.92)'; g.fill();
    }],
    // A ring of runes around a sun with eight rays, lies on the ground
    dawnSeal: [168, 168, (g) => {
      g.strokeStyle = '#fff'; g.lineWidth = 2.4;
      for (const r of [80, 62]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      for (let i = 0; i < 16; i++) {
        g.save(); g.rotate((i / 16) * Math.PI * 2); g.translate(71, 0); g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(-5, -3); g.lineTo(5, i % 2 ? 3 : -3); g.moveTo(-5, 3); g.lineTo(i % 3 ? 5 : 0, i % 2 ? -3 : 3); g.stroke(); g.restore();
      }
      for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * Math.PI * 2); g.beginPath(); g.moveTo(16, -5); g.lineTo(i % 2 ? 42 : 58, 0); g.lineTo(16, 5); g.closePath(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill(); g.restore(); }
      g.beginPath(); g.arc(0, 0, 13, 0, 7); g.stroke();
    }],
  },
  weapons: {
    sword: [
      {},
      {
        // Blue steel with a hook on both sides of the guard, made for turning
        art: (g) => {
          hilt(g, '#25405f', '#c9d6e6', 8); circle(g, 5.8, -8, 2, '#c9d6e6', 0.9); circle(g, 5.8, 8, 2, '#c9d6e6', 0.9);
          blade(g, 3.7, 65, '#b9d8f2'); rr(g, 9, -1.8, 38, 1, 0.5, '#6b90b5', '', 0); rr(g, 9, 0.8, 38, 1, 0.5, '#6b90b5', '', 0);
        },
        // The hooks of the guard, that keep the hand in place during a turn
        gear: (g) => { for (const s of [-1, 1]) { circle(g, 5.8, s * 8.6, 2.4, '#8fd6ff', 1); circle(g, 5.8, s * 8.6, 0.9, '#25405f', 0); } },
        trail: { tint: 0xcfeaff },
        moves: { [WHIRL]: WHIRLING },
        frame(r, _sim, p, v, x, y) { if (p.beat[p.active] === 2 && v.weapon.visible) ready(r, p.face, x, y, STEEL); },
        strike(r, _p, marks, _hits, x, y, mode) {
          cuts(r, x, y, marks, STEEL, mode & WHIRL ? 7 : 4, mode & WHIRL ? 0.85 : 0.62);
          if (mode & WHIRL) sweep(r, x, y, 82, STEEL);
        },
        modes: {
          // The blade goes all the way around: a long whoosh that comes back once
          [WHIRL]: {
            swing: effect('swing', 0.6, (s) => { s.burst(0.24, 0.6, 'bandpass', 420, 2100, 1.4, 0, 0.06); s.burst(0.3, 0.55, 'bandpass', 2300, 480, 1.5, 0.15, 0.08); s.ring(1180, 0.45, 0.05, 0.04); }, { trim: 4 }),
            strike: effect('strike', 0.5, (s) => { s.driven(2.6, 0.8, (d) => { d.thump(160, 58, 0.18, 1.2); d.thump(190, 70, 0.15, 0.8, 0.07); }); s.burst(0.05, 0.6, 'bandpass', 2700, 900, 0.8); s.squelch(0.22, 0.5, 700, 0.02); s.ring(940, 0.42, 0.12, 0.01); }, { room: 'near', trim: 2 }),
          },
        },
        or: {
          // A long, slender point
          gear: (g) => { g.beginPath(); g.moveTo(54, -2.6); g.lineTo(80, 0); g.lineTo(54, 2.6); g.lineTo(58, 0); g.closePath(); g.fillStyle = '#ffd0a0'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#5a2410'; g.stroke(); },
          moves: { [LUNGE]: THRUSTING },
          frame(r, _sim, p, v, x, y) { if (p.beat[p.active] === 2 && v.weapon.visible) ready(r, p.face, x, y, EMBER); },
          special: {
            // A needle of light as far as the thrust reaches, and a star where it goes in
            [LUNGE]: { strike(r, p, marks, _hits, x, y) {
              const c = Math.cos(p.face), s = Math.sin(p.face), far = weapon('sword').range! * THRUST.range + PLAYER_RADIUS;
              for (const [k, size] of [[0.5, 1.5], [0.78, 1.1]] as const) r.emit({ tex: r.atlas.cut, x: x + c * far * k, y: y + s * far * k, rot: p.face, life: 0.14, size, grow: 1.4, tint: k < 0.6 ? 0xffffff : EMBER, glow: true });
              const m = [...marks].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
              if (!m) return;
              r.light(m.x, m.y, 240, EMBER, 0.12);
              r.emit({ tex: r.atlas.ring, x: m.x, y: m.y, life: 0.18, size: 0.15, grow: 3, tint: EMBER, glow: true });
              for (const turn of [-0.9, 0.9]) r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: p.face + turn, life: 0.16, size: 0.8, grow: 1, tint: 0xffe0c0, glow: true });
              r.shake = Math.min(9, r.shake + 2.5);
            } },
          },
          modes: {
            [LUNGE]: {
              // A short, sharp hiss straight ahead
              swing: effect('swing', 0.42, (s) => { s.burst(0.16, 0.7, 'bandpass', 900, 4200, 1.6, 0, 0.02); s.tone('sine', 900, 2400, 0.16, 0.08, 0, { attack: 0.01 }); s.ring(1760, 0.3, 0.05, 0.05); }, { trim: 3 }),
              strike: effect('strike', 0.45, (s) => { s.driven(3, 0.85, (d) => { d.thump(210, 60, 0.18, 1.3); d.burst(0.06, 0.8, 'bandpass', 3200, 1100, 0.9); }); s.squelch(0.26, 0.6, 620, 0.015); s.ring(1420, 0.4, 0.1, 0.008); }, { room: 'near', trim: 2 }),
            },
          },
        },
      },
      {
        // An oath is cut into the blade, and it glows blue
        art: (g) => {
          hilt(g, '#1c2c52', '#7fb9ff', 9); rr(g, 4.6, -2, 2.4, 4, 1, '#eaf6ff', '', 0);
          blade(g, 4.6, 67, '#e8f5ff', '#1f4f8f');
          g.strokeStyle = '#2f8bff'; g.lineWidth = 1.5; g.lineJoin = 'round';
          for (let i = 0; i < 5; i++) { const x = 13 + i * 8; g.beginPath(); g.moveTo(x, -1.9); g.lineTo(x + 2.5, 1.9); g.lineTo(x + 5, i % 2 ? -1.9 : 0.4); g.stroke(); }
        },
        // The oath: one rune that shines through
        gear: (g) => { g.beginPath(); g.moveTo(20, 0); g.lineTo(27, -3); g.lineTo(34, 0); g.lineTo(27, 3); g.closePath(); g.fillStyle = '#8fe4ff'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = '#1259c0'; g.stroke(); },
        trail: { tint: 0x8fd6ff, alpha: 1 },
        // The crescent: an arc of light that gets wider and thinner on its way
        bullet(r, b) {
          const fade = Math.min(1, (1 - b.k) * 2.2), wide = 0.75 + 0.35 * b.k;
          r.glow.put(r.atlas.extra.crescent!, b.x, b.y, b.a, 0.9, wide, OATH, 0.95 * fade);
          r.glow.put(r.atlas.extra.crescent!, b.x - Math.cos(b.a) * 9, b.y - Math.sin(b.a) * 9, b.a, 0.8, wide * 0.85, 0xffffff, 0.35 * fade);
          if (b.i % 2 === 0) r.lights.put(r.atlas.glow, b.x, b.y, 0, 1.6, 1.6, OATH, 0.4 * fade);
        },
        sounds: {
          // The cut, and what flies on sings
          swing: effect('swing', 0.55, (s) => { s.burst(0.25, 0.6, 'bandpass', 560, 2300, 1.5, 0, 0.08); s.tone('sine', 1320, 1980, 0.4, 0.07, 0.05, { attack: 0.06 }); s.tone('sine', 1985, 2650, 0.35, 0.035, 0.07, { attack: 0.06 }); }, { trim: 2 }),
        },
        or: {
          // Two prongs that catch whatever comes
          gear: (g) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(3, s * 7); g.quadraticCurveTo(6, s * 13.5, 20, s * 10.5); g.quadraticCurveTo(11, s * 9.5, 8, s * 6); g.closePath(); g.fillStyle = '#ffe9a8'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#4a2f10'; g.stroke(); } },
          forms: {
            // Steel on teeth: a cross of white light that bursts, and the attack is over
            [SWORD.parry](r, e) {
              r.light(e.x, e.y, 220, 0xfff2c8, 0.1);
              for (const turn of [0.8, -0.8]) r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + turn, life: 0.18, size: 0.95, grow: 1.2, tint: 0xffffff, glow: true });
              r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.2, size: 0.2, grow: 2.6, tint: 0xffe9a8, glow: true });
              for (let i = 0; i < 7; i++) { const a = e.a + Math.PI + rnd(-1.1, 1.1), v = rnd(160, 380); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.12, 0.28), size: rnd(0.2, 0.4), tint: 0xffe08a, glow: true, drag: 5 }); }
            },
          },
          sounds: {
            // Heavier and shorter than an ordinary cut
            swing: effect('swing', 0.36, (s) => { s.burst(0.2, 0.7, 'bandpass', 480, 1900, 1.4, 0, 0.05); s.thump(140, 70, 0.1, 0.4, 0.02); }, { trim: 2 }),
          },
          formSounds: {
            // Blade against blade, high and clear
            [SWORD.parry]: effect('strike', 0.55, (s) => { s.crack(0.3, 4200, 0, 0.003); s.ring(2090, 0.5, 0.16, 0.002, PLATE); s.ring(3150, 0.36, 0.08, 0.002); s.knock([820, 1730], 0.05, 0.4); }, { room: 'near' }),
          },
        },
      },
      {
        // White gold: a broad blade with the sun in its guard
        art: (g) => {
          hilt(g, '#7b2430', '#ffce4a', 11);
          for (const s of [-1, 1]) { g.beginPath(); g.moveTo(5, s * 9); g.quadraticCurveTo(14, s * 11, 17, s * 6.5); g.lineTo(9, s * 6); g.closePath(); g.fillStyle = '#ffce4a'; g.fill(); g.lineWidth = 1; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke(); }
          blade(g, 5.8, 70, '#fff6d6', '#9a6410'); rr(g, 10, -1.5, 44, 3, 1.4, '#ffb52e', '', 0); circle(g, 6, 0, 3.6, '#ff7a2a', 1);
        },
        trail: { tint: 0xffe08a, to: 69 },
        frame(r, _sim, p, v, x, y) {
          if (!v.weapon.visible) return;
          // Motes of light rise from the blade
          if (Math.random() < 0.12) { const d = rnd(30, 66), a = p.face + 0.35; r.emit({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vy: -30, life: 0.5, size: 0.22, tint: DAWN, glow: true, drag: 1 }); }
        },
        bullet(r, b) {
          const fade = Math.min(1, (1 - b.k) * 2.2), wide = 0.8 + 0.4 * b.k;
          r.glow.put(r.atlas.extra.crescent!, b.x, b.y, b.a, 1, wide, DAWN, fade);
          r.glow.put(r.atlas.extra.crescent!, b.x - Math.cos(b.a) * 9, b.y - Math.sin(b.a) * 9, b.a, 0.8, wide * 0.85, 0xffffff, 0.4 * fade);
          if (b.i % 2 === 0) r.lights.put(r.atlas.glow, b.x, b.y, 0, 1.8, 1.8, DAWN, 0.45 * fade);
        },
        strike(r, _p, marks, _hits, x, y, mode) {
          cuts(r, x, y, marks, DAWN, mode & WHIRL ? 7 : 5, mode & WHIRL ? 0.9 : 0.7);
          if (mode & WHIRL) sweep(r, x, y, 86, DAWN);
        },
        forms: {
          // The great sword comes down: its picture gets smaller while it falls, then the ground lights up
          [SWORD.dawn](r, e, sim) {
            const A = r.atlas, { x, y } = e;
            r.light(x, y, 620, DAWN, 0.4);
            r.emit({ tex: A.extra.dawnSword!, x, y: y - 46, vy: 420, rot: Math.PI / 2, life: 0.2, size: 1.7, grow: -4, tint: 0xfff0b8, glow: true, drag: 9 });
            r.emit({ tex: A.cut, x, y: y - 60, rot: Math.PI / 2, life: 0.28, size: 2.2, grow: -2, tint: DAWN, glow: true, alpha: 0.8 });
            r.emit({ tex: A.ring, x, y, life: 0.34, size: 0.25, grow: 5.2, tint: DAWN, glow: true, alpha: 0.9, drag: 0 });
            r.emit({ tex: A.glow, x, y, life: 0.22, size: 1.7, tint: 0xffe6a0, glow: true });
            r.stamp(A.crack, x, y, rnd(0, 6), 0.75, 0x2a1a00, 0.5);
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * Math.PI * 2, v = rnd(140, 330);
              r.emit({ tex: A.cut, x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, life: rnd(0.2, 0.34), size: 0.35, tint: 0xfff2c0, glow: true, drag: 5 });
            }
            r.shake = Math.min(12, r.shake + (sim.players[e.player] && r.isOwn(sim.players[e.player]!) ? 7 : 3));
          },
        },
        formSounds: {
          // A choir of steel from above, then the blow
          [SWORD.dawn]: effect('special', 1.5, (s) => {
            s.burst(0.12, 0.35, 'bandpass', 3800, 900, 1.2, 0, 0.03);
            s.driven(3, 0.85, (d) => { d.thump(150, 42, 0.36, 1.4, 0.08, 0.09); d.burst(0.18, 0.7, 'lowpass', 1800, 200, 0.8, 0.08); });
            for (const [f, vol] of [[523.3, 0.17], [784, 0.12], [1046.5, 0.08]] as const) s.tone('sine', f, f, 1.2, vol, 0.08, { attack: 0.02 });
            s.ring(660, 1.1, 0.12, 0.08, PLATE);
          }, { room: 'far', trim: -2 }),
        },
      },
    ],
  },
  zones: {
    // Hallowed ground: the seal turns slowly and lies under everybody's feet
    hallow(r, z) {
      const fade = Math.min(1, z.life * 1.5) * (0.8 + 0.2 * Math.sin(r.time * 4)), size = z.r / 80;
      r.glow.put(r.atlas.extra.dawnSeal!, z.x, z.y, r.time * 0.35, size, size, DAWN, 0.42 * fade);
      r.glow.put(r.atlas.glow, z.x, z.y, 0, z.r / 42, z.r / 42, 0xffb63a, 0.16 * fade);
      r.lights.put(r.atlas.glow, z.x, z.y, 0, z.r / 26, z.r / 26, 0xffdc90, 0.5 * fade);
      if (Math.random() < 0.2) { const a = rnd(0, 6.28), d = rnd(0, ZONES.hallow.radius); r.emit({ x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d, vy: -46, life: 0.7, size: 0.24, tint: DAWN, glow: true, drag: 0.5 }); }
    },
  },
};
