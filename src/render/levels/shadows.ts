/** Vanish and clone from level II on. The rules are in src/sim/levels/shadows.ts. */
import { ZONES } from '../../sim/content';
import { CLONED, SMOKE, SWAPPED, VANISHED, steps } from '../../sim/levels/shadows';
import type { Sim } from '../../sim/sim';
import type { Unit } from '../../sim/units';
import { effect } from '../../voices';
import { circle } from '../draw';
import { clone, spin } from '../looks/ninja';
import type { Renderer } from '../renderer';
import { seam } from './blades';
import type { LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const VIOLET = 0xa890ff, NIGHT = 0x7c8cff, RED = 0xff3050;

/** The twin, with what its level adds. It has to look like its owner, so all of this lies around it and not on it. */
const twin = (thread: boolean, eyes: boolean) => (r: Renderer, u: Unit, x: number, y: number, sim: Sim): void => {
  const p = sim.players[u.owner]!, beat = 0.5 + 0.5 * Math.sin(r.time * 5 + u.id);
  r.things.put(r.atlas.shadow, x, y, 0, 0.95, 0.95, 0x000000, 0.55 + 0.25 * beat);
  clone(r, u, x, y, sim);
  if (eyes) for (const s of [-1, 1]) r.glow.put(r.atlas.glow, x + Math.cos(u.face + s * 0.4) * 9, y + Math.sin(u.face + s * 0.4) * 9, 0, 0.13, 0.13, RED, 0.95);
  // As long as places can be swapped, a thread runs between both. Two of them mean twice.
  if (!thread || u.kind !== 'decoy' || !p.alive || !r.isOwn(p)) return;
  for (const s of (u.state ?? 0) & SWAPPED ? [0] : [-3, 3]) r.hud.moveTo(p.ex + p.x, p.ey + p.y + s).lineTo(x, y + s).stroke({ width: 1.3, color: VIOLET, alpha: 0.3 + 0.15 * beat });
};
const units = (thread: boolean, eyes: boolean) => ({ decoy: twin(thread, eyes), double: twin(thread, eyes) });

export const shadows: LevelLooks = {
  textures: {
    // A round piece of night with stars in it
    nightfall: [150, 150, (g) => {
      const dark = g.createRadialGradient(0, 0, 20, 0, 0, 74);
      dark.addColorStop(0, 'rgba(10,12,40,.62)'); dark.addColorStop(0.85, 'rgba(8,8,32,.5)'); dark.addColorStop(1, 'rgba(8,8,32,0)');
      g.fillStyle = dark; g.beginPath(); g.arc(0, 0, 74, 0, 7); g.fill();
      for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 11 * Math.sqrt(i * 1.35); circle(g, Math.cos(a) * d, Math.sin(a) * d, i % 4 ? 0.6 : 1.1, 'rgba(225,232,255,.9)', 0); }
    }],
  },
  abilities: {
    vanish: [
      {},
      {
        forms: {
          // Purple smoke that covers everybody it brings down
          [VANISHED.smoke](r, e) {
            r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: 0.4, grow: SMOKE.r / 24, tint: VIOLET, glow: true, alpha: 0.6, drag: 0 });
            for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28, d = rnd(10, SMOKE.r * 0.7); r.emit({ tex: r.atlas.smoke, x: e.x + Math.cos(a) * d * 0.4, y: e.y + Math.sin(a) * d * 0.4, vx: Math.cos(a) * d * 2.2, vy: Math.sin(a) * d * 2.2, life: rnd(0.5, 0.9), size: rnd(0.5, 0.8), grow: 1, tint: i % 2 ? 0x7d5cc0 : 0x4a3a80, alpha: 0.45, drag: 3 }); }
          },
        },
        formSounds: { [VANISHED.smoke]: effect('skill', 0.6, (s) => { s.thump(160, 60, 0.16, 1); s.burst(0.5, 0.7, 'lowpass', 1500, 180, 0.8, 0.01, 0.02); }, { trim: 1, room: 'near' }) },
      },
      {
        // One small blade over the owner for everybody who is marked
        frame(r, _sim, p, _v, x, y) { const n = steps(p); if (r.isOwn(p)) for (let i = 0; i < n; i++) r.hud.moveTo(x + (i - (n - 1) / 2) * 11, y - 44).lineTo(x + (i - (n - 1) / 2) * 11, y - 32).stroke({ width: 3, color: RED, alpha: 0.95 }); },
        forms: {
          [VANISHED.step](r, e) { r.emit({ tex: r.atlas.extra.ninjaCut!, x: e.x, y: e.y - 22, vy: -14, rot: Math.PI / 2, life: 0.6, size: 0.4, tint: RED, glow: true, drag: 0 }); },
          [VANISHED.slash](r, e) { for (const s of [-0.7, 0.7]) seam(r, e.x - Math.cos(e.a + s) * 30, e.y - Math.sin(e.a + s) * 30, e.a + s, 60, s < 0 ? 0xffffff : RED, 0.24); },
        },
        formSounds: {
          [VANISHED.step]: effect('skill', 0.4, (s) => { s.thump(88, 48, 0.12, 1.3); s.thump(80, 44, 0.12, 0.9, 0.16); }, { trim: 0 }),
          [VANISHED.slash]: effect('strike', 0.35, (s) => { s.burst(0.12, 0.6, 'bandpass', 3600, 1100, 1.4); s.ring(1500, 0.25, 0.1, 0.01, [1, 2.76]); s.squelch(0.14, 0.4, 700, 0.03); }, { trim: 1, gate: 50 }),
        },
      },
      {
        forms: { [VANISHED.borrow](r, e) { r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: 1.1, grow: -3.2, tint: NIGHT, glow: true, drag: 0 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; r.emit({ tex: r.atlas.smoke, x: e.x + Math.cos(a) * 46, y: e.y + Math.sin(a) * 46, vx: -Math.cos(a) * 170, vy: -Math.sin(a) * 170, life: 0.3, size: 0.4, tint: 0x20204a, alpha: 0.6, drag: 1 }); } } },
        // A breath backwards
        formSounds: { [VANISHED.borrow]: effect('skill', 0.45, (s) => { s.burst(0.36, 0.7, 'bandpass', 500, 2600, 1, 0, 0.3); s.tone('sine', 220, 520, 0.34, 0.18, 0, { attack: 0.28 }); }, { trim: 0 }) },
      },
      {
        forms: { [VANISHED.night](r, e) { r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.5, size: 0.5, grow: 7, tint: NIGHT, glow: true, alpha: 0.7, drag: 0 }); } },
        // Crickets, and everything else far away
        formSounds: { [VANISHED.night]: effect('special', 1.9, (s) => { s.burst(1.5, 0.35, 'lowpass', 420, 160, 0.7, 0, 0.25); for (let i = 0; i < 3; i++) for (let n = 0; n < 4; n++) s.tone('sine', 4100, 4150, 0.035, 0.09, 0.25 + i * 0.5 + n * 0.055, { attack: 0.01 }); s.tone('sine', 110, 98, 1.5, 0.25, 0, { attack: 0.3 }); }, { trim: -5, room: 'far' }) },
      },
    ],
    clone: [
      {},
      {
        units: units(false, false),
        forms: {
          // The same cut once more, dark and thin
          [CLONED.echo](r, e) { const far = Math.max(40, e.n * 0.8); for (const [s, tint] of [[-0.35, 0x6a5ad0], [0, VIOLET], [0.35, 0x6a5ad0]] as const) seam(r, e.x + Math.cos(e.a + s) * 16, e.y + Math.sin(e.a + s) * 16, e.a + s, far * 0.8, tint, 0.14); },
        },
        formSounds: { [CLONED.echo]: effect('swing', 0.3, (s) => { s.burst(0.16, 0.5, 'bandpass', 700, 2100, 1.8, 0, 0.05); s.burst(0.14, 0.2, 'bandpass', 700, 1700, 2, 0.1, 0.05); }, { trim: 0, gate: 70 }) },
      },
      {
        bullet(r, b) { const fade = Math.min(1, (1 - b.k) * 5); r.fxBatch.put(r.atlas.extra.ninjaStar!, b.x, b.y, spin(r, b.x, b.y, 28), 0.95, 0.95, 0xd8ccff, fade); r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 0.9, 1.4, VIOLET, 0.7 * fade, 1, 0.5); },
        forms: { [CLONED.gift](r, e) { for (let i = 0; i < e.n; i++) seam(r, e.x, e.y, e.a + (i / e.n) * 6.283, 70, VIOLET, 0.16); } },
        formSounds: { [CLONED.gift]: effect('strike', 0.4, (s) => { s.grains(7, 0.12, 0.4, 1800, 4800, 0.03, 3); for (let i = 0; i < 4; i++) s.ring(1700 + i * 340, 0.2, 0.07, i * 0.02, [1, 2.76]); s.burst(0.16, 0.4, 'bandpass', 1500, 4600, 1.6, 0.02, 0.02); }, { trim: 1 }) },
      },
      {
        units: units(true, false),
        sounds: { used: effect('skill', 0.6, (s) => { s.thump(190, 90, 0.1, 0.5); for (const at of [0, 0.17]) s.burst(0.2, 0.5, 'bandpass', 500, 1500, 1.2, at, 0.09); for (let i = 0; i < 2; i++) s.tone('sine', 494 * 1.335 ** i, 494 * 1.335 ** i, 0.3, 0.2, 0.05 + i * 0.12, { attack: 0.006, fm: [3.93, 0.5] }); }, { trim: -2, again: effect('skill', 0.36, (s) => { s.burst(0.13, 0.5, 'bandpass', 600, 3000, 2, 0, 0.1); s.burst(0.16, 0.4, 'bandpass', 2700, 500, 1.6, 0.13); s.thump(380, 110, 0.13, 0.6, 0.12); s.tone('sine', 370, 1110, 0.13, 0.2, 0, { attack: 0.05, fm: [1.41, 0.8] }); }) }) },
      },
      {
        units: units(true, true),
        used(r, e, p) {
          if (e.strength) { r.jump(e, p); r.puff(e.x, e.y); r.puff(p.x, p.y); return; }
          r.puff(e.x, e.y); r.light(e.x, e.y, 380, RED, 0.3);
          for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3 + i * 0.1, size: 0.2, grow: 3 + i, tint: i ? VIOLET : RED, glow: true, alpha: 0.7, drag: 0 });
        },
        // Three voices whisper
        sounds: { used: effect('skill', 0.8, (s) => { s.thump(150, 70, 0.14, 0.7); for (let i = 0; i < 3; i++) { s.burst(0.24, 0.5, 'bandpass', 1400 + i * 700, 2300 + i * 500, 3, 0.03 + i * 0.13, 0.07); s.tone('sine', 330 * 1.189 ** i, 330 * 1.189 ** i, 0.4, 0.16, 0.03 + i * 0.13, { attack: 0.02, fm: [3.93, 0.6] }); } }, { trim: -1, room: 'near', again: effect('skill', 0.36, (s) => { s.burst(0.13, 0.5, 'bandpass', 600, 3000, 2, 0, 0.1); s.burst(0.16, 0.4, 'bandpass', 2700, 500, 1.6, 0.13); s.thump(330, 90, 0.13, 0.7, 0.12); s.tone('sine', 262, 990, 0.13, 0.2, 0, { attack: 0.05, fm: [1.41, 0.8] }); }) }) },
      },
    ],
  },
  zones: {
    night(r, z) {
      const fade = Math.min(1, z.life * 2, (ZONES.night.life - z.life) * 5), k = (z.r / 74) * 1.04;
      r.things.put(r.atlas.extra.nightfall!, z.x, z.y, r.time * 0.05, k, k, 0xffffff, fade);
      r.hud.circle(z.x, z.y, z.r).stroke({ width: 2, color: NIGHT, alpha: 0.35 * fade });
    },
  },
};
