/** Bullet time: Light Feet, Cut, Freeze Frame, High Noon. The rules are in src/sim/levels/bullettime.ts. */
import { TIME, calmRadius, calmSeconds } from '../../sim/levels/bullettime';
import { effect } from '../../voices';
import { S } from '../draw';
import type { LevelLook, LevelLooks } from './types';

type Frame = NonNullable<LevelLook['frame']>;
const SKY = 0x9fcaff, NOON = 0x43e0c4, CREAM = 0xfff0c8;
const TICKS = 60;

/**
 * The dial on the ground around the gunner, as wide as it reaches. Its marks go out one after the other, like the seconds
 * that are left, so that friends see how long it still lasts. more: what a level adds.
 */
const dial = (tint: number, more?: (...a: [...Parameters<Frame>, far: number, left: number, fade: number]) => void): Frame => (r, sim, p, v, x, y, dt) => {
  if (p.slowmo <= 0) return;
  const whole = calmSeconds(p.abilities[0].tier, !!sim.arena), open = Math.min(1, (whole - p.slowmo + 0.02) / 0.16), fade = Math.min(1, p.slowmo * 5);
  const far = calmRadius(p.abilities[0].tier) * (1 - (1 - open) ** 2), left = p.slowmo / whole, step = r.lowEffects ? 5 : 1;
  r.things.put(r.atlas.extra.calmDisc!, x, y, 0, far / 60, far / 60, tint, 0.13 * fade);
  for (let i = 0; i < TICKS; i += step) {
    const a = -Math.PI / 2 + (i / TICKS) * Math.PI * 2, lit = i / TICKS < left, long = i % 5 === 0 ? 1.7 : 1;
    r.things.put(r.atlas.extra.calmTick!, x + Math.cos(a) * (far - 5 * long), y + Math.sin(a) * (far - 5 * long), a, long, lit ? 1.25 : 0.7, lit ? tint : 0x55606e, (lit ? 0.9 : 0.45) * fade);
  }
  more?.(r, sim, p, v, x, y, dt, far, left, fade);
};
/** Pictures of the gunner that stay behind */
const echoes: Frame = (r, _sim, p, v, x, y, dt) => {
  if (p.slowmo <= 0 || !p.moving || p.storm > 0 || Math.random() > dt * 16) return;
  r.emit({ tex: v.body.texture, x, y, rot: p.face, life: 0.32, size: 1 / S, tint: SKY, alpha: 0.4, drag: 0 });
};
const both = (...all: Frame[]): Frame => (...a) => { for (const f of all) f(...a); };

export const bullettime: LevelLooks = {
  textures: {
    calmDisc: [124, 124, (g) => { g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fillStyle = '#fff'; g.fill(); }],
    calmTick: [14, 6, (g) => { g.beginPath(); g.roundRect(-5, -1.5, 10, 3, 1.5); g.fillStyle = '#fff'; g.fill(); }],
    calmHand: [104, 10, (g) => { g.beginPath(); g.moveTo(0, -3); g.lineTo(42, -1.5); g.lineTo(49, 0); g.lineTo(42, 1.5); g.lineTo(0, 3); g.closePath(); g.fillStyle = '#fff'; g.fill(); }],
    // A corner of a picture frame
    calmCorner: [40, 40, (g) => { g.beginPath(); g.moveTo(-15, 13); g.lineTo(13, 13); g.lineTo(13, -15); g.lineWidth = 5; g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = '#fff'; g.stroke(); }],
  },
  abilities: {
    bullettime: [
      { frame: dial(SKY) },
      {
        frame: both(dial(SKY), echoes),
        // The same, and two soft steps
        sounds: { used: effect('skill', 1, (s) => { s.tone('sine', 640, 120, 0.8, 0.5, 0, { attack: 0.01 }); s.tone('triangle', 330, 82, 0.8, 0.3, 0.02); s.burst(0.7, 0.2, 'lowpass', 2600, 240, 0.8, 0, 0.05); for (const t of [0.34, 0.52]) { s.thump(150, 80, 0.06, 0.35, t); s.burst(0.07, 0.25, 'highpass', 3200, 1800, 0.8, t); } }, { room: 'near' }) },
      },
      {
        forms: {
          // Out of the middle, and whatever was in the air falls
          [TIME.cut](r, e) {
            const far = calmRadius(e.tier), n = r.lowEffects ? 10 : 20;
            r.shake = Math.min(10, r.shake + 3);
            r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.26, size: 0.3, grow: far / 15, drag: 0, tint: 0xffffff, glow: true });
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2;
              r.emit({ tex: r.atlas.bullet, x: e.x + Math.cos(a) * 30, y: e.y + Math.sin(a) * 30, vx: Math.cos(a) * far * 3.4, vy: Math.sin(a) * far * 3.4, rot: a, life: 0.24, size: 1, drag: 0, tint: SKY, glow: true });
            }
          },
        },
        // The clapper of a film set
        formSounds: { [TIME.cut]: effect('strike', 0.4, (s) => { s.crack(0.8, 1900); s.knock([420, 980, 1700], 0.07, 0.8); s.knock([300, 720], 0.12, 0.4, 0.02); s.burst(0.2, 0.25, 'bandpass', 1500, 500, 0.8, 0.02); }, { room: 'near' }) },
      },
      {
        forms: {
          // A photograph: four corners around everybody who is in it
          [TIME.still](r, e) {
            const far = calmRadius(e.tier) * 0.78;
            r.light(e.x, e.y, far * 2, 0xffffff, 0.22);
            for (let i = 0; i < 4; i++) {
              const a = i * Math.PI / 2 + Math.PI / 4;
              r.emit({ tex: r.atlas.extra.calmCorner!, x: e.x + Math.cos(a) * far * 1.28, y: e.y + Math.sin(a) * far * 1.28, vx: -Math.cos(a) * far * 0.9, vy: -Math.sin(a) * far * 0.9, rot: a - Math.PI / 4, life: 0.7, size: 1.9, drag: 5, tint: 0xf4f8ff });
            }
          },
        },
        // Shutter, and the film is wound on
        formSounds: { [TIME.still]: effect('skill', 0.7, (s) => { s.click(2600, 0.8); s.knock([900, 2100], 0.04, 0.7); s.burst(0.05, 0.6, 'highpass', 4200, 2200, 0.8, 0.05); s.knock([700, 1500], 0.05, 0.6, 0.09); for (let i = 0; i < 9; i++) s.click(1500 + i * 60, 0.25, 0.22 + i * 0.035); }, { room: 'near' }) },
      },
      {
        frame: both(dial(NOON, (r, _sim, _p, _v, x, y, _dt, far, left, fade) => {
          // Both hands go to twelve, the short one from the left
          for (const [turn, long, wide] of [[1, 0.86, 1.5], [0.25, 0.56, 2.2]] as const) r.things.put(r.atlas.extra.calmHand!, x, y, -Math.PI / 2 - left * turn * Math.PI * 2, (far * long) / 49, wide, CREAM, 0.5 * fade);
          for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; r.things.put(r.atlas.extra.calmTick!, x + Math.cos(a) * (far - 13), y + Math.sin(a) * (far - 13), a, 2.6, 2.6, CREAM, 0.9 * fade); }
        }), echoes),
        forms: {
          [TIME.noon](r, e) {
            const far = calmRadius(e.tier), n = r.lowEffects ? 12 : 24;
            r.shake = Math.min(14, r.shake + 7);
            r.light(e.x, e.y, far * 2.2, CREAM, 0.3);
            for (const [size, tint] of [[1, NOON], [0.7, CREAM]] as const) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.4, size: 0.4, grow: (far / 24) * size, drag: 0, tint, glow: true });
            // Rays of the sun, every third one long
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2, v = far * (i % 3 ? 2 : 3.2);
              r.emit({ tex: r.atlas.bullet, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, life: 0.4, size: i % 3 ? 1.2 : 2, drag: 2, tint: i % 3 ? CREAM : NOON, glow: true });
            }
          },
        },
        sounds: { used: effect('special', 1.4, (s) => { s.tone('sine', 640, 98, 0.9, 0.5, 0, { attack: 0.01 }); s.tone('triangle', 330, 62, 1, 0.35, 0.02); s.burst(0.9, 0.2, 'lowpass', 2600, 200, 0.8, 0, 0.05); for (let i = 0; i < 4; i++) { s.click(i % 2 ? 1250 : 1700, 0.8, 0.3 + i * 0.26); s.knock([i % 2 ? 620 : 840], 0.05, 0.4, 0.3 + i * 0.26); } }, { room: 'near', trim: -1 }) },
        // The bell of the church at the end of the street
        formSounds: { [TIME.noon]: effect('heavy', 2, (s) => { s.driven(2.5, 0.6, (d) => d.thump(170, 52, 0.3, 1)); s.crack(0.4, 2100); for (const [f, vol, len] of [[196, 0.6, 1.9], [392, 0.4, 1.5], [466, 0.35, 1.3], [588, 0.25, 1], [784, 0.2, 0.8]] as const) s.tone('sine', f, f * 0.997, len, vol, 0.01, { attack: 0.002 }); }, { room: 'far' }) },
      },
    ],
  },
};
