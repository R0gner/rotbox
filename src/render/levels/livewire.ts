/** Swing: Hot Line, Grand Exit, Wrecking Ball, Ring of Fire. Pole: Afterglow, Electric Fence, Half a Dozen, Timber. The rules are in src/sim/levels/livewire.ts. */
import { RING } from '../../sim/content';
import { SLING } from '../../sim/kits/livewire';
import { EXIT, LINGER, TIMBER } from '../../sim/levels/livewire';
import { LIVE, POLE } from '../../sim/levels/toolbox';
import type { Sim } from '../../sim/sim';
import type { Unit } from '../../sim/units';
import type { Synth } from '../../synth';
import { effect, type Effect } from '../../voices';
import { circle, rr } from '../draw';
import { PALE, SIGNAL, drawJoints, drawPole, poleArt } from '../looks/livewire';
import { CORE, GLOW, HEAT } from '../looks/wires';
import type { Renderer } from '../renderer';
import type { LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type Forms = NonNullable<LevelLook['forms']>;

function sparks(r: Renderer, x: number, y: number, n: number, v: number, tint: number): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), s = rnd(0.4, 1) * v; r.emit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.12, 0.3), size: rnd(0.25, 0.45), tint, glow: true }); }
}
/** A wire that lashes around once: an open ring that gets wider, and sparks along it */
function lash(r: Renderer, x: number, y: number, far: number): void {
  r.light(x, y, far * 2.4, HEAT, 0.25);
  r.emit({ tex: r.atlas.ring, x, y, life: 0.24, size: 0.3, grow: far / 7, drag: 0, tint: HEAT, glow: true });
  r.emit({ tex: r.atlas.ring, x, y, life: 0.3, size: 0.2, grow: far / 9, drag: 0, tint: GLOW, alpha: 0.7, glow: true });
  const n = r.lowEffects ? 10 : 24;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; r.emit({ tex: r.atlas.bullet, x: x + Math.cos(a) * far * 0.45, y: y + Math.sin(a) * far * 0.45, vx: Math.cos(a + 0.9) * far * 2.4, vy: Math.sin(a + 0.9) * far * 2.4, rot: a + 0.9, life: rnd(0.14, 0.24), size: 0.9, tint: i % 3 ? HEAT : CORE, glow: true }); }
}

const plain = (tint: number): Forms => ({
  [LIVE.shot](r, e) { sparks(r, e.x, e.y - 20, 7, 150, tint); },
  [LIVE.off](r, e) { for (let i = 0; i < 5; i++) { const a = e.a + Math.PI + rnd(-0.4, 0.4), v = rnd(60, 190); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25, size: 0.35, tint, glow: true }); } },
  [LIVE.bounce](r, e) { sparks(r, e.x, e.y, 9, 190, 0xffe0a0); for (let i = 0; i < 3; i++) r.dust(e.x, e.y); },
});
const crack: Forms = { [LIVE.crack](r, e) { r.shake = Math.min(10, r.shake + 3); lash(r, e.x, e.y, EXIT.r); } };
const hit: Forms = { [LIVE.ball](r, e) { sparks(r, e.x, e.y, 5, 210, CORE); r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.14, size: 0.25, grow: 4, tint: PALE, glow: true }); } };

/** Somebody the ring of a level has just let go of: a thin rim that goes out with the second they have left */
const lingering: LevelLook['frame'] = (r, sim, p) => {
  if (r.time === seen.get(r)) return;
  seen.set(r, r.time);
  for (const o of sim.players) {
    if (!o.alive || o.team !== p.team || o.hum <= 0 || o.humT > LINGER - 0.03) continue;
    const from = -Math.PI / 2;
    r.hud.moveTo(o.x, o.y - 25).arc(o.x, o.y, 25, from, from + Math.PI * 2 * Math.min(0.999, o.humT / LINGER)).stroke({ width: 2.2, color: SIGNAL, alpha: 0.75 });
  }
};
const seen = new WeakMap<Renderer, number>();
/** Who is as fast as a wrecking ball has wind in front */
const rushing: LevelLook['frame'] = (r, _sim, p, _v, x, y, dt) => {
  if (p.sling !== SLING.round || !p.side) return;
  const a = Math.atan2(p.y - p.hubY, p.x - p.hubX) + (p.side * Math.PI) / 2;
  r.hud.moveTo(x + Math.cos(a - 1) * 27, y + Math.sin(a - 1) * 27).arc(x, y, 27, a - 1, a + 1).stroke({ width: 3, color: CORE, alpha: 0.65, cap: 'round' });
  if (Math.random() < dt * 40) r.emit({ x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: -Math.cos(a) * 90, vy: -Math.sin(a) * 90, life: 0.25, size: 0.35, tint: HEAT, glow: true });
};

const pole = (cap: string, tint: number, wires = false) => (r: Renderer, u: Unit, x: number, y: number, sim: Sim): void => { drawPole(r, u, x, y, sim, cap, tint); if (wires) drawJoints(r, u, sim); };

const on: Effect = effect('skill', 0.34, (s) => { s.burst(0.1, 0.25, 'bandpass', 1800, 5600, 1.4, 0, 0.02); s.ring(1480, 0.24, 0.14, 0.04); s.tone('triangle', 420, 1180, 0.2, 0.2, 0.03, { attack: 0.01, fm: [2.01, 1] }); }, { trim: -4 });
const off: Effect = effect('skill', 0.3, (s) => { s.click(1900, 0.25, 0); s.tone('triangle', 760, 240, 0.24, 0.2, 0, { fm: [2.01, 1] }); s.burst(0.2, 0.22, 'bandpass', 2600, 700, 1, 0.01); }, { trim: -6 });
/** Rammed into the ground, and what a level adds to it */
const planted = (f: number, more: (s: Synth) => void): Effect => effect('special', 0.9, (s) => {
  s.driven(2.2, 0.8, (d) => d.thump(190, 60, 0.18, 1)); s.knock([330, 890, 1730], 0.12, 0.5, 0.01);
  s.tone('triangle', f, f, 0.45, 0.14, 0.12, { attack: 0.03, fm: [3.01, 0.5] });
  more(s);
}, { room: 'near', trim: -2 });
const thud: Effect = effect('strike', 0.25, (s) => { s.thump(150, 62, 0.12, 0.8); s.knock([290, 720], 0.07, 0.4, 0.01); }, { trim: -5 });

export const livewire: LevelLooks = {
  textures: {
    // Afterglow: three bands that are lit
    pole2: [30, 52, (g) => poleArt(g, '#45e0f2', '#eaffff', (c) => { rr(c, -4.6, 9, 9.2, 3, 1.2, '#45e0f2'); })],
    // Electric Fence: a drum with hot wire
    pole3: [34, 52, (g) => poleArt(g, '#39414f', '#ffb060', (c) => { rr(c, -9, -12, 18, 11, 3, '#2b3140'); for (const x of [-6, -1.6, 2.8]) rr(c, x, -11, 3, 9, 1, '#ff8a2a', '', 0); })],
    // Half a Dozen: slim and light, with two arms
    pole4: [40, 54, (g) => poleArt(g, '#c9d2de', '#eaffff', (c) => { for (const s of [-1, 1]) { rr(c, s > 0 ? 3 : -15, -11, 12, 4, 1.6, '#c9d2de'); circle(c, s * 14, -9, 3.2, '#ff8a2a', 1); } })],
    // Timber: a notch at the bottom, and a coil that only waits for it
    pole5: [40, 56, (g) => poleArt(g, '#ffc23a', '#ffe9a8', (c) => {
      for (const y of [-12, -5]) { c.beginPath(); c.ellipse(0, y, 12, 4, -0.12, 0, Math.PI * 2); c.lineWidth = 5; c.strokeStyle = '#14161b'; c.stroke(); c.lineWidth = 2.6; c.strokeStyle = '#ff8a2a'; c.stroke(); }
      c.beginPath(); c.moveTo(4.5, 5); c.lineTo(-1.5, 9); c.lineTo(4.5, 12); c.closePath(); c.fillStyle = '#14161b'; c.fill();
    })],
  },
  abilities: {
    swing: [
      { forms: plain(SIGNAL), formSounds: { [LIVE.shot]: on, [LIVE.off]: off, [LIVE.bounce]: thud } },
      {
        forms: plain(HEAT),
        sounds: { used: effect('skill', 0.55, (s) => { s.click(2600, 0.3, 0); s.burst(0.16, 0.35, 'bandpass', 1400, 5200, 1.4, 0, 0.04); s.ring(980, 0.34, 0.16, 0.08); s.driven(2.2, 0.35, (d) => d.tone('sawtooth', 210, 560, 0.34, 0.3, 0.08, { attack: 0.02 })); s.grains(8, 0.35, 0.14, 2200, 5200, 0.12); }, { trim: -2 }) },
      },
      {
        forms: { ...plain(HEAT), ...crack },
        formSounds: { [LIVE.crack]: effect('heavy', 0.7, (s) => { s.crack(0.7, 3200); s.driven(3, 0.7, (d) => d.thump(170, 52, 0.24, 1)); s.burst(0.35, 0.5, 'bandpass', 3600, 600, 0.9, 0.01); s.grains(12, 0.5, 0.18, 1800, 5200, 0.05); }, { room: 'near' }) },
      },
      {
        forms: { ...plain(HEAT), ...crack, ...hit }, frame: rushing,
        formSounds: { [LIVE.ball]: effect('strike', 0.28, (s) => { s.driven(2.6, 0.7, (d) => d.thump(165, 58, 0.14, 1)); s.knock([260, 610, 1400], 0.08, 0.5); }, { gate: 80, trim: -2 }) },
      },
      {
        forms: {
          ...plain(HEAT), ...crack, ...hit,
          [LIVE.blaze](r, e) {
            r.light(e.x, e.y, 520, HEAT, 0.4);
            for (let i = 0; i < (r.lowEffects ? 12 : 30); i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.glow, x: e.x + Math.cos(a) * RING.radius, y: e.y + Math.sin(a) * RING.radius, vy: rnd(-120, -40), life: rnd(0.25, 0.5), size: rnd(0.2, 0.4), tint: i % 3 ? HEAT : CORE, glow: true }); }
          },
        },
        formSounds: { [LIVE.blaze]: effect('special', 1.1, (s) => { s.burst(0.9, 0.6, 'bandpass', 380, 2400, 0.8, 0, 0.12); s.driven(2, 0.5, (d) => d.thump(120, 46, 0.4, 0.9, 0.05, 0.1)); s.grains(18, 0.9, 0.2, 900, 3600, 0.15); }, { room: 'near', trim: -1 }) },
      },
    ],
    pylon: [
      {},
      { units: { pylon: pole('pole2', SIGNAL) }, frame: lingering, sounds: { used: planted(660, (s) => { s.tone('sine', 660, 655, 0.66, 0.12, 0.2, { attack: 0.1, fm: [2, 0.3] }); }) } },
      {
        units: { pylon: pole('pole3', SIGNAL, true) },
        sounds: { used: effect('special', 0.8, (s) => { s.driven(2.2, 0.8, (d) => d.thump(190, 60, 0.18, 1)); s.knock([330, 890, 1730], 0.12, 0.5, 0.01); s.driven(2, 0.3, (d) => d.tone('sawtooth', 120, 240, 0.5, 0.3, 0.1, { attack: 0.06 })); s.grains(10, 0.5, 0.16, 2000, 5200, 0.14); }, { room: 'near', trim: -2 }) },
      },
      { units: { pylon: pole('pole4', SIGNAL, true) }, sounds: { used: planted(495, (s) => { s.ring(990, 0.5, 0.12, 0.12); s.click(2400, 0.2, 0.16); s.click(2900, 0.2, 0.22); }) } },
      {
        units: { pylon: pole('pole5', SIGNAL, true) },
        forms: { [POLE.whip](r, e) { r.shake = Math.min(14, r.shake + 5); lash(r, e.x, e.y, TIMBER.r); } },
        formSounds: { [POLE.whip]: effect('heavy', 1, (s) => { s.burst(0.2, 0.3, 'bandpass', 500, 1800, 1, 0, 0.05); s.crack(0.8, 2600, 0.1); s.driven(3, 0.8, (d) => d.thump(150, 42, 0.4, 1, 0.1)); s.knock([220, 530, 1250], 0.14, 0.5, 0.16); }, { room: 'near', gate: 120 }) },
      },
    ],
  },
  zones: {
    blaze(r, z) {
      const A = r.atlas, fade = Math.min(1, z.life * 2), n = r.lowEffects ? 16 : 30;
      r.hud.circle(z.x, z.y, RING.radius).stroke({ width: 13, color: GLOW, alpha: 0.2 * fade });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.sin(i * 7.1) * 0.06, lick = 0.5 + 0.5 * Math.sin(r.time * (5 + (i % 4)) + i * 2.3);
        r.glow.put(A.glow, z.x + Math.cos(a) * RING.radius, z.y + Math.sin(a) * RING.radius - 5 * lick, 0, 0.26, 0.3 + 0.16 * lick, i % 3 ? HEAT : GLOW, 0.5 * fade);
      }
      r.lights.put(A.glow, z.x, z.y, 0, 9, 9, HEAT, 0.3 * fade);
    },
  },
};
