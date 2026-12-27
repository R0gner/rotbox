/** Pistol: Last Word or Elbow Room, Tapper or Fan Fire, The Judge. The rules are in src/sim/levels/pistol.ts. */
import { ELBOW, FAN, LAST, PISTOL, VERDICT } from '../../sim/levels/pistol';
import { effect } from '../../voices';
import { circle, rr } from '../draw';
import type { Renderer } from '../renderer';
import type { Flying, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const BRASS = 0xffc24a, RED = 0xff5a3c, IVORY = 0xfff1c4, PADDED = 0xcfe4ff, HOT = 0xff8a3a;

/** Muzzle flash with rays in the direction of the shot. big: 1 = the last word of the pistol */
function flash(r: Renderer, x: number, y: number, a: number, tint: number, big: number): void {
  r.light(x, y, 260 + 260 * big, tint, 0.07 + 0.06 * big);
  r.emit({ tex: r.atlas.glow, x, y, life: 0.06 + 0.04 * big, size: 0.42 + 0.7 * big, tint, glow: true });
  for (const [turn, size] of [[0, 1], [0.5, 0.55], [-0.5, 0.55]] as const)
    r.emit({ tex: r.atlas.cut, x: x + Math.cos(a + turn) * 18 * size, y: y + Math.sin(a + turn) * 18 * size, rot: a + turn, life: 0.07 + 0.04 * big, size: (0.35 + 0.55 * big) * size, tint, glow: true });
  r.emit({ tex: r.atlas.smoke, x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: 0.4 + 0.2 * big, size: 0.3 + 0.2 * big, grow: 1.2, alpha: 0.3, tint: 0xb8bcc4 });
}
function shell(r: Renderer, x: number, y: number, a: number): void {
  const s = a + Math.PI / 2 + rnd(-0.4, 0.4);
  r.emit({ tex: r.atlas.shell, x: x - Math.cos(a) * 22, y: y - Math.sin(a) * 22, vx: Math.cos(s) * rnd(90, 170), vy: Math.sin(s) * rnd(90, 170), vr: rnd(-20, 20), life: 0.42, drag: 5, stain: true });
}
/** A streak with a bright core. The last round is thicker and leaves embers. */
function streak(r: Renderer, b: Flying, tint: number, size: number): void {
  const last = (b.mode & (LAST | VERDICT)) > 0, w = size * (last ? 2.1 : 1), fade = Math.min(1, (1 - b.k) * 5);
  r.glow.put(r.atlas.bullet, b.x, b.y, b.a, w * 1.1, w * 1.2, last ? tint : 0xffe9b8, fade, 0.8);
  if (!last) return;
  r.glow.put(r.atlas.bullet, b.x, b.y, b.a, w * 0.6, w * 0.5, 0xffffff, fade, 0.8);
  r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.4, 0.4, tint, 0.7 * fade);
  if (Math.random() < 0.5) r.emit({ x: b.x, y: b.y, vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.12, 0.25), size: 0.25, tint, glow: true });
}

/** The same bang with a floor under it and a brass bell behind */
const LAST_WORD = effect('heavy', 0.75, (s) => {
  s.crack(0.7, 1700, 0, 0.012);
  s.driven(4, 0.85, (d) => { d.burst(0.22, 1.3, 'lowpass', 3800, 260, 0.8); d.thump(190, 58, 0.24, 1.3, 0, 0.07); });
  s.ring(1240, 0.55, 0.12, 0.02); s.ring(1865, 0.4, 0.05, 0.02);
  s.click(2600, 0.16, 0.12);
}, { room: 'far', trim: -2 });

export const pistol: LevelLooks = {
  weapons: {
    pistol: [
      {},
      {
        // Brass slide with a window, through which the last round glows
        art: (g) => { rr(g, -1, -2.9, 18, 5.8, 1.3, '#c08a2e'); rr(g, 1, -1.5, 13, 2.4, 0.6, '#ffd980', '', 0); rr(g, 16, -1.6, 4, 3.2, 0.7, '#4a515d'); rr(g, 5, -1, 4.5, 2, 0.5, '#5a2d10', '', 0); },
        // A ring of brass around the barrel
        gear: (g) => { rr(g, 11, -3.7, 3, 7.4, 1.1, '#ffc24a', '#5a2d10', 0.9); },
        shot(r, e) {
          const last = (e.mode & LAST) > 0;
          flash(r, e.x, e.y, e.a, last ? BRASS : 0xffd58a, last ? 1 : 0);
          shell(r, e.x, e.y, e.a);
          r.shake = Math.min(9, r.shake + (last ? 4 : 0.7));
        },
        bullet: (r, b) => streak(r, b, BRASS, 1),
        // One round left: whoever holds it sees it coming
        frame(r, _sim, p, v, x, y) {
          if (p.ammo[p.active] !== 1 || p.reload > 0 || !v.weapon.visible) return;
          const beat = 0.7 + 0.3 * Math.sin(r.time * 14), d = 34;
          r.glow.put(r.atlas.glow, x + Math.cos(p.face) * d, y + Math.sin(p.face) * d, 0, 0.26 * beat, 0.26 * beat, BRASS, 0.9);
        },
        modes: {
          [LAST]: { shot: LAST_WORD },
        },
        or: {
          // Two padded bumpers, one on each side
          gear: (g) => { for (const y of [-6.6, 3.6]) { rr(g, 5, y, 9, 3, 1.4, '#dbe9ff', '#26324a', 0.9); rr(g, 8.6, y + 0.4, 1.4, 2.2, 0.4, '#5f86c4', '', 0); } },
          forms: {
            // Everybody close by is pushed away: a ring as far as it reaches, and dust that is blown off the ground
            [PISTOL.shove](r, e) {
              r.light(e.x, e.y, 200, PADDED, 0.1);
              r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.2, size: 0.4, grow: (ELBOW.r / 57 - 0.4) / 0.2, tint: PADDED, glow: true });
              const n = r.lowEffects ? 6 : 12, turn = rnd(0, 1);
              for (let i = 0; i < n; i++) {
                const a = turn + (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
                r.emit({ tex: r.atlas.smoke, x: e.x + c * 26, y: e.y + s * 26, vx: c * 330, vy: s * 330, life: 0.34, size: 0.26, grow: 0.9, alpha: 0.4, tint: 0xd6d2c8, drag: 6 });
                if (i % 2) r.emit({ tex: r.atlas.cut, x: e.x + c * 34, y: e.y + s * 34, vx: c * 300, vy: s * 300, rot: a, life: 0.16, size: 0.42, tint: PADDED, glow: true, drag: 5 });
              }
            },
          },
          formSounds: {
            // A shoulder into a mattress, and the air that has to go somewhere
            [PISTOL.shove]: effect('strike', 0.42, (s) => { s.thump(150, 52, 0.2, 1.3, 0, 0.05); s.burst(0.26, 0.8, 'lowpass', 1500, 260, 0.8, 0.01, 0.03); s.knock([170, 330], 0.09, 0.5, 0.008); }, { room: 'near' }),
          },
        },
      },
      {
        // Dark and slender, a red sight on top and a brake at the muzzle
        art: (g) => { rr(g, -1, -2.8, 19, 5.6, 1.2, '#2c3340'); rr(g, 1, -2, 14, 1.4, 0.5, '#5d6a80', '', 0); rr(g, 18, -2.5, 7, 5, 1, '#8b2a22'); rr(g, 20, -2.5, 1, 5, 0, '#1a0f0e', '', 0); rr(g, 22.4, -2.5, 1, 5, 0, '#1a0f0e', '', 0); circle(g, 4, 0, 1.7, '#ff5a3c', 0.8); },
        // The red sight goes along
        gear: (g) => circle(g, 4, 0, 1.9, '#ff5a3c', 0.8),
        bullet: (r, b) => streak(r, b, RED, 1.05),
        forms: {
          // The third tap on the same spot: it cracks open like glass
          [PISTOL.crack](r, e) {
            r.light(e.x, e.y, 260, RED, 0.12);
            r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.09, size: 0.6, tint: 0xffd8c8, glow: true });
            r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.22, size: 0.2, grow: 3.4, tint: RED, glow: true });
            const turn = rnd(0, 1);
            for (let i = 0; i < 5; i++) {
              const a = turn + (i / 5) * Math.PI * 2;
              r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(a) * 20, y: e.y + Math.sin(a) * 20, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, rot: a, life: 0.17, size: 0.45, grow: -0.6, tint: 0xffa08a, glow: true, drag: 7 });
            }
          },
        },
        sounds: {
          // Two dry clacks in one, a machine that knows what it does
          shot: effect('gun', 0.3, (s) => {
            s.crack(0.45, 2700, 0, 0.006);
            s.driven(3, 0.75, (d) => { d.burst(0.1, 1.1, 'lowpass', 4600, 620, 0.9); d.thump(275, 118, 0.1, 1.1); });
            s.knock([1900, 3100], 0.03, 0.22, 0.045);
          }, { room: 'near', gate: 28 }),
        },
        formSounds: {
          [PISTOL.crack]: effect('strike', 0.42, (s) => { s.crack(0.35, 3400, 0, 0.004); s.burst(0.09, 0.5, 'highpass', 3200, 5200, 0.7, 0.004); s.ring(2350, 0.3, 0.1, 0.006); s.ring(3140, 0.22, 0.06, 0.03); s.thump(210, 90, 0.1, 0.6); }, { room: 'near' }),
        },
        or: {
          // Two short barrels more, splayed like fingers
          gear: (g) => { for (const side of [-1, 1]) { g.save(); g.translate(14, side * 3.4); g.rotate(side * 0.3); rr(g, 0, -1.5, 9, 3, 0.9, '#ff9a4a', '#3a1c10', 0.9); rr(g, 6.6, -1.5, 1.4, 3, 0.3, '#8b3a1a', '', 0); g.restore(); } },
          special: {
            [FAN]: {
              shot(r, e) { for (const side of [-1, 1]) r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a + side * 0.6) * 14, y: e.y + Math.sin(e.a + side * 0.6) * 14, rot: e.a + side * 0.6, life: 0.08, size: 0.5, tint: HOT, glow: true }); },
              bullet: (r, b) => r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 0.8, 1.5, HOT, 0.6 * Math.min(1, (1 - b.k) * 5), 0.8),
            },
          },
          modes: {
            // Three cracks so close together that they tear
            [FAN]: { shot: effect('gun', 0.26, (s) => {
              for (const [i, at] of [0, 0.016, 0.034].entries()) s.crack(0.4 - i * 0.07, 3100 + i * 350, at, 0.005);
              s.driven(3, 0.7, (d) => { d.burst(0.08, 1, 'lowpass', 4200, 700, 0.9); d.thump(250, 120, 0.08, 0.9); });
              s.click(2900, 0.2, 0.06);
            }, { room: 'near', gate: 28 }) },
            [FAN | LAST]: { shot: LAST_WORD },
          },
        },
      },
      {
        // A long nickel revolver: ivory grip, a fat cylinder, a rib along the barrel
        art: (g) => {
          rr(g, -8, -2.6, 10, 5.2, 2.4, '#f1e4c4'); circle(g, -5.5, 0, 1, '#b8862b');
          rr(g, 12, -2.6, 25, 5.2, 1, '#cfd8e4'); rr(g, 12, -0.8, 24, 1.6, 0.4, '#8c99aa', '', 0); rr(g, 34, -3.3, 4, 6.6, 0.8, '#e8c25a');
          rr(g, 1, -5.2, 12, 10.4, 2.6, '#aebaca'); for (const y of [-3.3, -0.7, 1.9]) rr(g, 3, y, 8, 1.4, 0.7, '#5b6675', '', 0);
        },
        shot(r, e) {
          const last = (e.mode & VERDICT) > 0;
          flash(r, e.x, e.y, e.a, last ? 0xfff0b0 : IVORY, last ? 1.5 : 0.7);
          // The smoke of black powder rolls out to both sides
          for (const s of [-1, 1]) r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y, vx: Math.cos(e.a + s * 1.2) * 90, vy: Math.sin(e.a + s * 1.2) * 90, life: 0.6, size: 0.4, grow: 1.1, alpha: 0.35, tint: 0xd8d2c4, drag: 5 });
          if (last) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.25, size: 0.2, grow: 5, tint: BRASS, glow: true });
          r.shake = Math.min(12, r.shake + (last ? 8 : 3.2));
        },
        bullet: (r, b) => streak(r, b, 0xffd45a, 1.45),
        forms: {
          // The sentence is passed on: a golden thread from the dead to the next one
          [PISTOL.pass](r, e) {
            r.light(e.x, e.y, 240, BRASS, 0.12);
            r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.1, size: 0.55, tint: BRASS, glow: true });
            for (let i = 1; i <= 5; i++) r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * i * 24, y: e.y + Math.sin(e.a) * i * 24, rot: e.a, life: 0.1 + i * 0.035, size: 0.5, tint: 0xffe08a, glow: true, alpha: 0.9 });
          },
        },
        sounds: {
          shot: effect('heavy', 0.85, (s) => {
            s.crack(0.85, 2100, 0, 0.01);
            s.driven(4.5, 0.85, (d) => { d.burst(0.24, 1.4, 'lowpass', 4400, 240, 0.75); d.thump(185, 60, 0.24, 1.4, 0, 0.07); });
            s.burst(0.5, 0.13, 'lowpass', 1000, 180, 0.7, 0.05, 0.02);
            s.click(1700, 0.2, 0.3); s.click(2300, 0.14, 0.34);
          }, { room: 'far' }),
          // The cylinder swings out, spins and locks
          reload: effect('load', 0.7, (s) => { s.click(1500, 0.4); s.knock([620, 1480], 0.05, 0.4, 0.03); for (let i = 0; i < 6; i++) s.click(2500 - i * 110, 0.16, 0.18 + i * 0.05 + i * i * 0.004); }, { room: 'near' }),
          reloaded: effect('load', 0.35, (s) => { s.knock([480, 1150, 2300], 0.06, 0.6); s.click(1900, 0.45, 0.02); s.ring(1650, 0.2, 0.05, 0.03); }, { room: 'near' }),
        },
        modes: {
          // The gavel: the bang, a second blow of wood right after it, and a low bell
          [VERDICT]: { shot: effect('heavy', 1.4, (s) => {
            s.crack(1, 1700, 0, 0.014);
            s.driven(5, 0.9, (d) => { d.burst(0.34, 1.5, 'lowpass', 4000, 180, 0.7); d.thump(160, 44, 0.36, 1.5, 0, 0.09); });
            s.knock([190, 410, 720], 0.14, 0.7, 0.13);
            s.ring(415, 1.1, 0.16, 0.02); s.ring(622, 0.9, 0.09, 0.02);
          }, { room: 'far', trim: 1 }) },
        },
        formSounds: { [PISTOL.pass]: effect('strike', 0.4, (s) => { s.tone('sine', 2900, 1500, 0.18, 0.2, 0, { attack: 0.002 }); s.burst(0.12, 0.3, 'bandpass', 4200, 1900, 1.6); s.ring(1980, 0.3, 0.07); }, { room: 'near' }) },
      },
    ],
  },
};
