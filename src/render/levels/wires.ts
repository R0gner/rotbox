/** Mono-Wire, Twin Mono-Wire and Heavy Mono-Wire. The rules are in src/sim/levels/wires.ts, how a crack is drawn in looks/wires.ts. */
import { weaponOf } from '../../sim/content';
import { BEAM, BOOM, ENCORE, HANDS, LINE, LONG, MONO, TIP, TWIN, TYING, clear, next, reachOf } from '../../sim/levels/wires';
import { SOURCE } from '../../sim/tally';
import type { Player, Sim } from '../../sim/sim';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { patch } from '../fire';
import { CORE, GLOW, HEAT, beam, coil, crack, cuts, glowing, grip, handAt, line, type Lash } from '../looks/wires';
import { ZOMBIES } from '../../sim/content';
import type { PlayerView, Renderer } from '../renderer';
import type { LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const MONOWIRE: Lash = { strands: [[0, 2], [-1, 0.9], [1, 0.9]], bend: 0.34 };
const TWINWIRE: Lash = { strands: [[-0.5, 2], [0.5, 2], [-1, 0.8], [1, 0.8]], bend: 0.3 };
const LONGWIRE: Lash = { strands: [[0, 3.2], [-1, 0.9], [1, 0.9]], bend: 0.22 };

type Frame = NonNullable<LevelLook['frame']>;
const lashes = (l: Lash): Frame => (r, sim, p, v, x, y) => crack(r, sim, p, v, x, y, l);
const struck = (size: number, tint?: number): NonNullable<LevelLook['strike']> => (r, _p, marks, _hits, x, y) => cuts(r, x, y, marks, size, tint);

/** The next crack is a special one: sparks jump at the grip */
function charged(r: Renderer, p: Player, v: PlayerView, x: number, y: number, id: 'monowire' | 'twinwire' | 'longwire'): void {
  if (!v.weapon.visible || !next(p, p.active, id)) return;
  const h = handAt(p, v, x, y);
  r.glow.put(r.atlas.glow, h.x, h.y, 0, 0.36, 0.36, HEAT, 0.55 + 0.3 * Math.sin(r.time * 23));
  if (Math.random() < 0.2) { const a = rnd(0, 6.28); r.emit({ x: h.x, y: h.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.16, size: 0.2, tint: CORE, glow: true, drag: 4 }); }
}

/** Those tied together by this player. Clients only know that somebody is marked. */
function bound(sim: Sim, p: Player): number[] {
  const all: number[] = [];
  for (let i = 0; i < sim.zn && all.length < 12; i++) if (sim.zmark[i]! > 0 && (sim.replica || (sim.zmarkof[i] === SOURCE.twinwire && sim.zmarkby[i] === p.id))) all.push(i);
  return all;
}
const ties: Frame = (r, sim, p, v, x, y) => {
  crack(r, sim, p, v, x, y, TWINWIRE);
  embers(r, sim, p, v, x, y, 0);
  charged(r, p, v, x, y, 'twinwire');
  const all = bound(sim, p);
  for (let n = 1; n < all.length; n++) {
    const a = all[n - 1]!, b = all[n]!, at = (i: number) => [sim.zpx[i]! + (sim.zx[i]! - sim.zpx[i]!) * r.part, sim.zpy[i]! + (sim.zy[i]! - sim.zpy[i]!) * r.part] as const, [ax, ay] = at(a), [bx, by] = at(b);
    if (Math.hypot(bx - ax, by - ay) < 320) line(r, ax, ay, bx, by, 1.1, 0.5 + 0.12 * Math.sin(r.time * 19 + n));
  }
};
/** Hands off: the air around whoever holds it glows, as far as it burns */
const embers: Frame = (r, _sim, p, _v, x, y) => {
  if (p.vanish > 0) return;
  r.glow.put(r.atlas.ring, x, y, 0, HANDS.r / 57, HANDS.r / 57, GLOW, 0.16 + 0.05 * Math.sin(r.time * 6));
  if (Math.random() < 0.25) { const a = rnd(0, 6.28), d = HANDS.r * rnd(0.85, 1); r.emit({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.sin(a) * 50, vy: Math.cos(a) * 50 - 20, life: 0.4, size: 0.22, tint: HEAT, glow: true, drag: 1 }); }
};

/** What the twin wires and the heavy one look like in the hand, with more on it from level to level */
const fork = (body: string, band: string, metal: string, more: (g: Ctx) => void) => (g: Ctx): void => {
  grip(g, 9, 10, body, band);
  for (const s of [-1, 1]) { rr(g, 11, s * 5 - 1.6, 8, 3.2, 1.2, metal); glowing(g, (c) => { c.moveTo(19, s * 5); c.bezierCurveTo(26, s * 13, 33, s * 1, 42, s * 9); }, 1.4); }
  rr(g, 9, -6.5, 4, 13, 1.5, metal);
  more(g);
};
const drum = (body: string, band: string, metal: string, loops: number, more: (g: Ctx) => void) => (g: Ctx): void => {
  grip(g, 14, 15, body, band, 3.4); rr(g, 1, -8, 12, 16, 3, metal); circle(g, 7, 0, 4, '#ff8a2a', 1.2);
  glowing(g, coil(23, loops, 6), 2); glowing(g, (c) => { c.moveTo(38, 3); c.bezierCurveTo(46, 12, 52, -6, 62, 3); }, 1.9);
  more(g);
};

export const wires: LevelLooks = {
  weapons: {
    monowire: [
      { frame: lashes(MONOWIRE), strike: struck(0.42) },
      {
        art: (g) => { grip(g, 9, 11, '#20384a', '#4f86a3'); glowing(g, coil(18, 3, 4.6)); glowing(g, (c) => { c.moveTo(30, 2); c.quadraticCurveTo(37, 8, 44, 3); }, 1.3); },
        // A bead of white heat at its end
        gear: (g) => { circle(g, 45, 3, 5.4, 'rgba(255,120,20,.45)', 0); circle(g, 45, 3, 3.1, '#fff6e0', 1); },
        frame(r, sim, p, v, x, y) {
          const { t } = v.motion;
          if (t > 0.2 || p.vanish > 0) return;
          const reach = reachOf(p, weaponOf(p.weapons[p.active])), far = clear(sim, x, y, p.face, reach), fade = 1 - t / 0.2;
          if (far < reach * (1 - TIP.share)) return;
          r.glow.put(r.atlas.glow, x + Math.cos(p.face) * far, y + Math.sin(p.face) * far, 0, 0.62, 0.62, 0xffe2b0, fade);
        },
        // The tip sings before it bites
        sounds: { swing: effect('swing', 0.34, (s) => { s.burst(0.08, 0.5, 'bandpass', 1600, 8600, 2.2, 0, 0.05); s.crack(0.55, 5600, 0.058, 0.014); s.ring(2350, 0.14, 0.12, 0.062); s.grains(7, 0.09, 0.3, 4600, 9000, 0.064, 5, 0.014); }, { trim: 2, room: 'near' }) },
        or: {
          // A weight that draws on the ground
          gear: (g) => { g.beginPath(); g.moveTo(41, 3); g.lineTo(47, -3); g.lineTo(53, 3); g.lineTo(47, 9); g.closePath(); g.fillStyle = '#ffb45a'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = '#43200a'; g.stroke(); },
          forms: {
            // Glows on the ground for as long as it burns. Nothing at once: it runs out from its middle to both ends.
            [MONO.line](r, e, sim) {
              const pieces = Math.max(5, Math.round((e.n * LINE.arc) / 24));
              for (let n = 0; n < pieces; n++) {
                const a = e.a + ((n + 0.5) / pieces - 0.5) * LINE.arc, x = e.x + Math.cos(a) * e.n, y = e.y + Math.sin(a) * e.n;
                if (!sim.map.lineOfSight(e.x, e.y, x, y)) continue;
                r.emit({ tex: r.atlas.cut, x, y, rot: a + Math.PI / 2, life: LINE.lasts, size: 0.62, tint: GLOW, glow: true, alpha: 0.85 });
                r.emit({ tex: r.atlas.cut, x, y, rot: a + Math.PI / 2, life: LINE.lasts * 0.8, size: 0.4, tint: CORE, glow: true, alpha: 0.7 });
              }
            },
          },
          formSounds: { [MONO.line]: effect('flame', 0.4, (s) => { s.burst(0.34, 0.3, 'bandpass', 4200, 1400, 1.2, 0.05, 0.03); s.grains(6, 0.25, 0.2, 1800, 4200, 0.06, 4, 0.02); }) },
        },
      },
      {
        art: (g) => { grip(g, 10, 12, '#3b2148', '#9a5cc0'); rr(g, 1, -5, 7, 10, 2, '#7b8698'); glowing(g, coil(19, 3, 5), 1.7); glowing(g, (c) => { c.moveTo(32, 2); c.quadraticCurveTo(38, 9, 45, 3); }, 1.5); },
        // A hook that brings it back
        gear: (g) => { g.beginPath(); g.arc(4, -8, 4.2, 0.4, 4.4); g.lineWidth = 3.4; g.strokeStyle = '#2a1408'; g.stroke(); g.lineWidth = 1.8; g.strokeStyle = '#ffc46a'; g.stroke(); },
        frame(r, _sim, p, v, x, y) { charged(r, p, v, x, y, 'monowire'); },
        special: { [ENCORE]: { strike(r, _p, marks) { for (const m of marks) r.emit({ tex: r.atlas.ring, x: m.x, y: m.y, life: 0.22, size: 0.12, grow: 1.6, tint: HEAT, glow: true }); } } },
        modes: { [ENCORE]: { swing: effect('swing', 0.44, (s) => { for (const at of [0, 0.12]) { s.burst(0.075, 0.5, 'bandpass', at ? 7000 : 1400, at ? 2400 : 7200, 1.8, at, 0.04); s.crack(0.5, at ? 5400 : 4200, at + 0.055, 0.016); } s.grains(8, 0.1, 0.3, 3800, 8200, 0.18, 5, 0.014); }, { trim: 2, room: 'near' }) } },
        or: {
          // A cuff
          gear: (g) => { circle(g, 4, -9, 4.6, '#b9c4d2', 1.2); circle(g, 4, -9, 2.3, '#3b2148', 1); rr(g, 2.6, -5.4, 2.8, 3, 0.8, '#ff9a3c', '', 0); },
          forms: { [MONO.tied](r, e) { for (const k of [1, 0.75]) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y + 3, life: 0.26, size: (e.n / 30) * k, grow: -0.5 * k, tint: HEAT, glow: true, drag: 0 }); } },
          // Two loops around whoever cannot walk, for as long as that is so
          frame(r, sim, p) {
            for (let i = 0; i < sim.zn; i++) {
              if (!(sim.zmark[i]! > 0) || !(sim.zstun[i]! > 0) || (!sim.replica && (sim.zmarkof[i] !== SOURCE.monowire || sim.zmarkby[i] !== p.id))) continue;
              const size = ZOMBIES[sim.ztype[i]!]!.radius / 50;
              for (const k of [1, 0.78]) r.glow.put(r.atlas.ring, sim.zx[i]!, sim.zy[i]! + 3, r.time * 2 * k, size * k, size * k * 0.8, k < 1 ? CORE : HEAT, 0.75);
            }
          },
          formSounds: { [MONO.tied]: effect('strike', 0.3, (s) => { s.burst(0.12, 0.4, 'bandpass', 2600, 900, 2.4); s.click(1900, 0.5, 0.09); s.ring(1240, 0.2, 0.08, 0.09); }, { gate: 60 }) },
        },
      },
      {
        art: (g) => { grip(g, 10, 13, '#5a1410', '#ffb52e', 3.3); rr(g, 0, -6, 9, 12, 2.4, '#ffce4a'); circle(g, 4.5, 0, 3, '#fff6e0', 1); glowing(g, coil(20, 3, 5.4), 2); glowing(g, (c) => { c.moveTo(33, 2); c.quadraticCurveTo(39, 9, 46, 3); }, 1.8); },
        forms: {
          // All of its fire at once, and then only smoke
          [MONO.burnout](r, e) {
            const k = e.n / 14;
            r.light(e.x, e.y, 130 * k, 0xffe2b0, 0.1);
            r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.12, size: 0.7 * k, tint: 0xfff0d0, glow: true });
            r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.2, size: 0.16 * k, grow: 2 * k, tint: HEAT, glow: true });
            for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28), f = rnd(80, 220) * k; r.emit({ tex: r.atlas.extra.pyroFlame!, x: e.x, y: e.y, vx: Math.cos(a) * f, vy: Math.sin(a) * f - 30, life: rnd(0.16, 0.3), size: 0.5 * k, grow: -1.2, tint: 0xffffff, glow: true, drag: 5 }); }
            r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y - 6, vy: -45, life: 0.6, size: 0.35 * k, grow: 0.8, alpha: 0.45, tint: 0x3a3430 });
          },
        },
        formSounds: { [MONO.burnout]: effect('flame', 0.42, (s) => { s.driven(2, 0.7, (d) => { d.burst(0.14, 0.8, 'lowpass', 2600, 300, 0.8, 0, 0.01); d.thump(170, 60, 0.14, 0.9); }); s.burst(0.28, 0.25, 'highpass', 5200, 2600, 0.8, 0.06, 0.02); }, { gate: 50, room: 'near' }) },
      },
    ],
    twinwire: [
      { frame: lashes(TWINWIRE), strike: struck(0.46) },
      {
        art: fork('#4a2a12', '#c0702a', '#e0a860', (g) => { for (const s of [-1, 1]) circle(g, 42, s * 9, 2.6, '#ffd08a', 1); }),
        strike(r, _p, marks, _hits, x, y) {
          cuts(r, x, y, marks, 0.5);
          // Sparks that look for the next one
          for (const m of marks) for (let i = 0; i < 2; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.extra.pyroFlame!, x: m.x, y: m.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: 0.24, size: 0.34, grow: -0.9, tint: 0xffffff, glow: true, drag: 3 }); }
        },
        sounds: { strike: effect('strike', 0.5, (s) => { s.burst(0.44, 0.42, 'highpass', 5000, 2600, 0.8, 0.03, 0.02); s.grains(16, 0.4, 0.3, 1600, 5400, 0.04, 4, 0.022); s.burst(0.2, 0.35, 'lowpass', 900, 200, 0.8, 0.03, 0.03); }, { trim: 1 }) },
      },
      {
        art: fork('#1d2f4a', '#5f8fd0', '#b9cfe8', (g) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-2, s * 3); g.lineTo(3, s * 8); g.lineTo(7, s * 3); g.closePath(); g.fillStyle = '#ff9a3c'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#14181d'; g.stroke(); } }),
        frame(r, sim, p, v, x, y, dt) { crack(r, sim, p, v, x, y, TWINWIRE); embers(r, sim, p, v, x, y, dt); },
        sounds: { swing: effect('swing', 0.42, (s) => { for (const at of [0, 0.04]) { s.burst(0.09, 0.44, 'bandpass', 800 + at * 9000, 5200, 1.6, at, 0.05); s.crack(0.44, 3000 + at * 20000, at + 0.06, 0.017); } s.burst(0.28, 0.16, 'lowpass', 700, 260, 0.8, 0.05, 0.05); s.grains(8, 0.14, 0.28, 2800, 7200, 0.09, 5, 0.016); }, { trim: 2, room: 'near' }) },
      },
      {
        art: fork('#5a1410', '#ffb52e', '#ffce4a', (g) => { glowing(g, (c) => { c.moveTo(42, -9); c.quadraticCurveTo(50, 0, 42, 9); }, 1.4); circle(g, 4, 0, 3, '#fff6e0', 1); }),
        frame: ties,
        forms: {
          [TWIN.tie](r, e) { for (const s of [0, 1]) r.emit({ x: e.x + Math.cos(e.a) * e.n * 2 * s, y: e.y + Math.sin(e.a) * e.n * 2 * s, tex: r.atlas.ring, life: 0.2, size: 0.24, grow: -0.6, tint: HEAT, glow: true }); },
          // The wire goes off like a fuse
          [TWIN.snap](r, e) {
            const long = e.n * 2, c = Math.cos(e.a), s = Math.sin(e.a);
            r.emit({ tex: r.atlas.cut, x: e.x + c * e.n, y: e.y + s * e.n, rot: e.a, life: 0.2, size: Math.max(0.3, long / 80), tint: 0xffe2b0, glow: true });
            for (let i = 0; i < 4; i++) r.emit({ x: e.x + c * long * rnd(0.2, 1), y: e.y + s * long * rnd(0.2, 1), vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.25, size: 0.28, tint: HEAT, glow: true, drag: 4 });
            r.emit({ tex: r.atlas.glow, x: e.x + c * long, y: e.y + s * long, life: 0.12, size: 0.5, tint: 0xffc070, glow: true });
          },
        },
        modes: { [TYING]: { swing: effect('swing', 0.56, (s) => { for (const at of [0, 0.04]) { s.burst(0.09, 0.44, 'bandpass', 800 + at * 9000, 5200, 1.6, at, 0.05); s.crack(0.44, 3000 + at * 20000, at + 0.06, 0.017); } [0.1, 0.16, 0.22].forEach((at, i) => s.ring(900 + i * 240, 0.3, 0.12, at)); s.grains(10, 0.2, 0.28, 2800, 7200, 0.1, 5, 0.016); }, { trim: 2, room: 'near' }) } },
        formSounds: {
          [TWIN.tie]: effect('strike', 0.2, (s) => { s.click(2200, 0.35); s.ring(1560, 0.16, 0.07, 0.01); }, { gate: 70 }),
          [TWIN.snap]: effect('strike', 0.34, (s) => { s.crack(0.4, 3000, 0, 0.014); s.ring(720, 0.28, 0.12, 0.005); s.burst(0.18, 0.3, 'highpass', 4800, 2400, 0.8, 0.02, 0.01); }, { gate: 60 }),
        },
      },
    ],
    longwire: [
      { frame: lashes(LONGWIRE), strike: struck(0.7) },
      {
        art: drum('#26303e', '#6f8fb0', '#a8b8cc', 3, (g) => { circle(g, 62, 3, 4.4, '#e8f2ff', 1.3); }),
        forms: {
          // The end of the wire is faster than sound: a white ring that is gone at once
          [LONG.boom](r, e) {
            r.light(e.x, e.y, 300, 0xfff0d8, 0.12);
            r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.2, size: 0.2, grow: (BOOM.r / 57 - 0.2) / 0.2, tint: 0xffffff, glow: true, alpha: 0.9, drag: 0 });
            r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.09, size: 0.9, tint: 0xfff0d8, glow: true });
            for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + rnd(-0.2, 0.2); r.emit({ tex: r.atlas.smoke, x: e.x + Math.cos(a) * 24, y: e.y + Math.sin(a) * 24, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, life: rnd(0.2, 0.36), size: 0.3, grow: 0.9, alpha: 0.35, tint: 0xc8c0b4, drag: 4 }); }
            r.shake = Math.min(9, r.shake + 1.6);
          },
        },
        formSounds: { [LONG.boom]: effect('strike', 0.6, (s) => { s.driven(4, 0.9, (d) => { d.thump(190, 44, 0.22, 1.4, 0.09); d.burst(0.1, 0.9, 'lowpass', 3800, 300, 0.8, 0.09); }); s.burst(0.34, 0.16, 'bandpass', 1400, 400, 0.7, 0.12); }, { room: 'far', trim: 1 }) },
      },
      {
        art: drum('#3a2410', '#d08a3a', '#c8843c', 3, (g) => { circle(g, 62, 3, 4.4, '#ffe0a8', 1.3); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(3, s * 8); g.quadraticCurveTo(7, s * 16, 11, s * 8); g.closePath(); g.fillStyle = '#ff6a1a'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#2a1408'; g.stroke(); } }),
        forms: { [LONG.fire](r, e) { r.light(e.x, e.y, 180, HEAT, 0.2); for (let i = 0; i < 6; i++) { const a = rnd(0, 6.28), f = rnd(50, 150); r.emit({ tex: r.atlas.extra.pyroFlame!, x: e.x, y: e.y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, life: rnd(0.2, 0.36), size: 0.6, grow: -1.2, tint: 0xffffff, glow: true, drag: 5 }); } } },
        formSounds: { [LONG.fire]: effect('flame', 0.5, (s) => { s.burst(0.4, 0.5, 'lowpass', 1500, 300, 0.8, 0, 0.05); s.grains(8, 0.3, 0.24, 900, 3000, 0.08, 4, 0.025); }, { gate: 60 }) },
      },
      {
        art: drum('#5a1410', '#ffb52e', '#ffce4a', 4, (g) => { circle(g, 7, 0, 5.4, '#fff6e0', 1.3); circle(g, 64, 3, 4.8, '#fff6e0', 1.2); }),
        frame(r, sim, p, v, x, y) { crack(r, sim, p, v, x, y, LONGWIRE); beam(r, sim, p, v, x, y, BEAM.lasts); charged(r, p, v, x, y, 'longwire'); },
        modes: { 16: { swing: effect('swing', 1.25, (s) => { s.burst(0.13, 0.6, 'bandpass', 500, 5600, 1.5, 0, 0.1); s.driven(3, 0.7, (d) => { d.crack(0.9, 2400, 0.1, 0.02); d.thump(240, 80, 0.1, 0.7, 0.1); }); s.tone('sawtooth', 118, 104, 1.05, 0.14, 0.12, { attack: 0.05 }); s.burst(1.05, 0.2, 'bandpass', 3800, 3000, 2, 0.12, 0.06); s.grains(36, 1, 0.26, 2600, 7600, 0.14, 5, 0.018); }, { trim: 2, room: 'far' }) } },
      },
    ],
  },
  zones: { campfire: patch },
};
