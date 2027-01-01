/** The Livewire: a dark coat with one glowing seam, poles with a ring of light around them, and the wire they swing on. The rules are in src/sim/kits/livewire.ts. */
import { RING, SWING, swingSeconds } from '../../sim/content';
import { SLING, holdsOn, inRing } from '../../sim/kits/livewire';
import { joined } from '../../sim/levels/livewire';
import type { Player, Sim } from '../../sim/sim';
import type { Unit } from '../../sim/units';
import { effect } from '../../voices';
import { eyes, face, rr, type Ctx } from '../draw';
import type { Renderer } from '../renderer';
import type { Look } from './types';
import { CORE, GLOW, HEAT } from './wires';

/** The colour of everything of the Livewire that is not hot */
export const SIGNAL = 0x3fd8ee, PALE = 0xdcfbff;
const SEAM = '#45e0f2', COAT = '#262b3a', COATED = '#3b4358';
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Goggles, hair tied back, and a high collar with the seam in it */
function head(g: Ctx): void {
  // Collar and seam down the back
  rr(g, -13, -11, 9, 22, 4, COATED, undefined, 1.3);
  rr(g, -14, -0.9, 9, 1.8, 0.9, SEAM, '', 0);
  face(g, '#934681');
  rr(g, -13, -2.6, 8, 5.2, 2.4, '#b45a9e', undefined, 1);
  rr(g, -9, -1.6, 2.4, 3.2, 0.8, SEAM, '', 0);
  // One long visor instead of two eyes
  eyes(g);
  rr(g, 2.6, -7.4, 5, 14.8, 2.2, '#161a24', undefined, 1.2);
  rr(g, 4.4, -5.8, 1.9, 11.6, 0.9, SEAM, '', 0);
}

/** How close somebody is to the ring: 1 = in it, 0 = nobody is near */
const interest = (sim: Sim, u: Unit, team: number): number =>
  sim.players.reduce((most, p) => (p.alive && p.team === team ? Math.max(most, 1 - Math.max(0, Math.abs(Math.hypot(p.x - u.x, p.y - u.y) - RING.radius) - RING.half) / 170) : most), 0);

const DASHES = 20;
/** Dashes that turn slowly, a faint band as wide as it works, and a bright piece where somebody is in it */
export function drawRing(r: Renderer, u: Unit, x: number, y: number, sim: Sim, tint = SIGNAL): void {
  const team = sim.players[u.owner]?.team ?? 0, near = interest(sim, u, team), a0 = r.time * 0.14 + u.id, step = (Math.PI * 2) / DASHES, R = RING.radius;
  for (let n = 0; n < DASHES; n++) { const a = a0 + n * step; r.hud.moveTo(x + Math.cos(a) * R, y + Math.sin(a) * R).arc(x, y, R, a, a + step * 0.55); }
  r.hud.stroke({ width: 1.6 + near, color: tint, alpha: 0.16 + 0.34 * near });
  if (near > 0.5 && !r.lowEffects) r.hud.circle(x, y, R).stroke({ width: RING.half * 2, color: tint, alpha: 0.055 * (near * 2 - 1) });
  for (const p of sim.players) {
    if (!p.alive || p.team !== team || !inRing(u, p.x, p.y)) continue;
    const a = Math.atan2(p.y - y, p.x - x), far = 0.2;
    for (const off of [-RING.half, RING.half]) r.hud.moveTo(x + Math.cos(a - far) * (R + off), y + Math.sin(a - far) * (R + off)).arc(x, y, R + off, a - far, a + far);
    r.hud.stroke({ width: 2.4, color: PALE, alpha: 0.7 });
  }
}
/** A slim pole with a lamp, from above and a bit from the front. cap: the texture on top */
export function drawPole(r: Renderer, u: Unit, x: number, y: number, sim: Sim, cap: string, tint = SIGNAL): void {
  const A = r.atlas, left = u.hp / u.max, flicker = left < 0.4 && r.time % 0.5 < 0.12 ? 0.3 : 1;
  drawRing(r, u, x, y, sim, tint);
  r.shadows.put(A.shadow, x + 4, y + 6, 0, 0.55, 0.55, 0xffffff, 1);
  r.things.put(A.extra[cap]!, x, y - 8, 0, 1, 1, left < 0.4 ? 0xb0a0a0 : 0xffffff);
  r.glow.put(A.glow, x, y - 24, 0, 0.3, 0.3, tint, (0.6 + 0.12 * Math.sin(r.time * 3 + u.id)) * flicker);
  r.lights.put(A.glow, x, y, 0, 2.6, 2.6, tint, 0.4 * flicker);
}
/** The pole with a base that has n feet, a band and a lamp on top */
export const poleArt = (g: Ctx, band: string, lamp: string, more?: (g: Ctx) => void): void => {
  rr(g, -9, 12, 18, 8, 3, '#39414f');
  rr(g, -12, 16, 24, 5, 2, '#566074');
  rr(g, -3.4, -18, 6.8, 34, 2, '#8a97ab');
  rr(g, 0.6, -17, 2, 32, 0.8, '#5d687c', '', 0);
  for (const y of [-6, 4]) rr(g, -4.6, y, 9.2, 4, 1.4, band);
  more?.(g);
  rr(g, -5.6, -23, 11.2, 8, 3, '#2b3140');
  rr(g, -3.4, -21, 6.8, 3.6, 1.6, lamp, '', 0);
};

/** A taut wire between two places, hot or not. bow: how far its middle hangs to the side */
export function drawWire(r: Renderer, x0: number, y0: number, x1: number, y1: number, hot: boolean, bow = 0, alpha = 1): void {
  const d = Math.hypot(x1 - x0, y1 - y0) || 1, mx = (x0 + x1) / 2 - ((y1 - y0) / d) * bow, my = (y0 + y1) / 2 + ((x1 - x0) / d) * bow;
  for (const [width, color, a] of hot ? [[9, GLOW, 0.28], [4, HEAT, 0.9], [1.6, CORE, 1]] as const : [[7, SIGNAL, 0.22], [2.6, SIGNAL, 0.9], [1.1, PALE, 1]] as const)
    r.hud.moveTo(x0, y0).quadraticCurveTo(mx, my, x1, y1).stroke({ width, color, alpha: a * alpha, cap: 'round' });
}

/**
 * The pole the next press takes, for everybody at this screen in their own colour: a thin line to it, and three short marks around it.
 * Those of each player are a little further out, so that two who mean the same one both see theirs.
 */
function mark(r: Renderer, p: Player, x: number, y: number): void {
  if (!p.markX || !r.isOwn(p)) return;
  const tint = r.colorOf(p), far = Math.hypot(p.markX - x, p.markY - y) || 1, cx = (p.markX - x) / far, cy = (p.markY - y) / far, R = 21 + p.id * 3.5;
  if (far > 60) r.hud.moveTo(x + cx * 30, y + cy * 30).lineTo(p.markX - cx * (R + 4), p.markY - cy * (R + 4)).stroke({ width: 1.6, color: tint, alpha: 0.38, cap: 'round' });
  for (let n = 0; n < 3; n++) { const a = r.time * 0.9 + (n * Math.PI * 2) / 3; r.hud.moveTo(p.markX + Math.cos(a) * R, p.markY + Math.sin(a) * R).arc(p.markX, p.markY, R, a, a + 1.15); }
  r.hud.stroke({ width: 2.6, color: tint, alpha: 0.85, cap: 'round' });
  r.glow.put(r.atlas.glow, p.markX, p.markY - 24, 0, 0.42, 0.42, tint, 0.5);
}
/** How much is left of a swing: a ring around the lamp of its pole that runs out */
function left(r: Renderer, p: Player): void {
  const part = p.sling === SLING.pull ? 1 : Math.max(0, p.slingT / swingSeconds(p.abilities[0].tier)), x = p.hubX, y = p.hubY - 20, from = -Math.PI / 2;
  if (part > 0.01) r.hud.moveTo(x, y - 13).arc(x, y, 13, from, from + Math.PI * 1.999 * Math.min(1, part)).stroke({ width: 3, color: r.colorOf(p), alpha: 0.9 });
}
/** A pole that is there for this swing only: it has no ring. It comes up while the wire pulls and folds up once they have let go. */
function sparePole(r: Renderer, p: Player): void {
  const since = SWING.most - p.slingT, size = p.sling === SLING.pull ? Math.min(1, 0.35 + since * 6) : p.sling === SLING.off ? Math.min(1, p.slingT * 6) : 1;
  r.shadows.put(r.atlas.shadow, p.hubX + 4, p.hubY + 6, 0, 0.55 * size, 0.55 * size, 0xffffff, 1);
  r.things.put(r.atlas.extra.pole1!, p.hubX, p.hubY - 8 * size, 0, size, size, 0xb8c4d4);
  r.glow.put(r.atlas.glow, p.hubX, p.hubY - 24 * size, 0, 0.22 * size, 0.22 * size, SIGNAL, 0.5);
}

/** How far the coat is to the side of everybody who wears one (rad) */
const hangs = new WeakMap<object, number>();

export const livewire: Look = {
  character: { build: [12.5, 13, 0], head },
  textures: {
    // Half of the coat, narrow where it hangs on the right. The seam glows along its edge
    coatTail: [34, 16, (g) => {
      g.beginPath(); g.moveTo(15, -4); g.lineTo(-13, -6.5); g.lineTo(-15, 5.5); g.lineTo(15, 4); g.closePath();
      g.fillStyle = COAT; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke();
      rr(g, -13, 2.4, 26, 1.7, 0.8, SEAM, '', 0);
    }],
    pole1: [30, 52, (g) => poleArt(g, '#39414f', SEAM)],
  },
  units: { pylon: (r, u, x, y, sim) => drawPole(r, u, x, y, sim, 'pole1') },
  broken: {
    pylon(r, e) {
      r.light(e.x, e.y, 260, SIGNAL, 0.2);
      for (let i = 0; i < 10; i++) r.emit({ x: e.x, y: e.y, vx: rand(-200, 200), vy: rand(-200, 200), life: rand(0.12, 0.3), size: rand(0.25, 0.4), tint: i % 2 ? SIGNAL : PALE, glow: true });
      for (let i = 0; i < 3; i++) r.dust(e.x, e.y);
    },
  },
  abilities: {
    swing(r, e, p) {
      for (let i = 0; i < 6; i++) r.emit({ x: e.x, y: e.y, vx: Math.cos(p.face) * rand(80, 260) + rand(-60, 60), vy: Math.sin(p.face) * rand(80, 260) + rand(-60, 60), life: rand(0.1, 0.22), size: 0.3, tint: PALE, glow: true });
    },
    pylon(r, _e, p) {
      const x = p.backX, y = p.backY;
      // It says at once how far the ring is
      r.emit({ tex: r.atlas.ring, x, y, life: 0.3, size: 0.4, grow: RING.radius / 6, drag: 0, tint: SIGNAL, alpha: 0.7, glow: true });
      for (let i = 0; i < 5; i++) r.dust(x, y + 8);
    },
  },
  sounds: {
    // The reel lets go, the wire sings and bites into the pole
    swing: effect('skill', 0.5, (s) => {
      s.click(2600, 0.3, 0); s.burst(0.16, 0.35, 'bandpass', 1400, 5200, 1.4, 0, 0.04);
      s.ring(1180, 0.34, 0.16, 0.08); s.tone('triangle', 300, 920, 0.3, 0.22, 0.08, { attack: 0.02, fm: [2.01, 1.1] });
      s.thump(180, 90, 0.08, 0.5, 0.08);
    }, { trim: -2 }),
    // Rammed into the ground, and the lamp comes on
    pylon: effect('special', 0.75, (s) => {
      s.driven(2.2, 0.8, (d) => d.thump(190, 60, 0.18, 1)); s.knock([330, 890, 1730], 0.12, 0.5, 0.01);
      for (const [i, f] of [330, 495].entries()) s.tone('triangle', f, f, 0.5, 0.15, 0.12 + i * 0.07, { attack: 0.03, fm: [3.01, 0.5] });
    }, { room: 'near', trim: -2 }),
  },
  every(r, _sim, p, _v, x, y) {
    mark(r, p, x, y);
    if (p.spare) sparePole(r, p);
    // In the ring something flickers along their hands
    if (p.hum > 0) r.glow.put(r.atlas.glow, x, y, 0, 0.62, 0.62, SIGNAL, 0.16 + 0.05 * Math.sin(r.time * 17 + p.id));
    if (!holdsOn(p)) return;
    left(r, p);
    const a = Math.atan2(p.hubY - y, p.hubX - x), pulled = p.sling === SLING.pull, hx = x + Math.cos(a) * 15, hy = y + Math.sin(a) * 15;
    drawWire(r, hx, hy, p.hubX, p.hubY - 20, p.abilities[0].tier > 1, pulled ? 130 * p.slingT * (p.id % 2 ? 1 : -1) : Math.sin(r.time * 38) * 1.2);
    r.glow.put(r.atlas.glow, hx, hy, 0, 0.2, 0.2, PALE, 0.8);
  },
  frame(r, _sim, p, v, x, y, dt) {
    if (!v.root.visible) return;
    const own = r.isOwn(p), { alpha } = v.root;
    // The coat follows the way they move, far out on the wire
    const vx = p.x - p.px, vy = p.y - p.py, speed = Math.min(1, Math.hypot(vx, vy) / 6);
    const back = p.face + Math.PI, flow = speed > 0.15 ? Math.atan2(-vy, -vx) : back, to = Math.atan2(Math.sin(flow - back), Math.cos(flow - back)) * 0.5 * speed;
    // Cloth takes a moment, also where a wire turns them around at once
    const before = hangs.get(v) ?? to, off = before + (to - before) * Math.min(1, dt * 12);
    hangs.set(v, off);
    for (const side of [-1, 1]) {
      const a = p.face + off + side * (0.3 + 0.12 * speed) + Math.sin(r.time * (3 + 6 * speed) + side * 1.3) * 0.07;
      r.things.put(r.atlas.extra.coatTail!, x - Math.cos(p.face) * 3, y - Math.sin(p.face) * 3, a, 1 + 0.18 * speed, side, 0xffffff, alpha, 1, 0.5);
    }
    if (own || alpha > 0.9) r.glow.put(r.atlas.glow, x - Math.cos(p.face) * 9, y - Math.sin(p.face) * 9, 0, 0.2, 0.2, SIGNAL, 0.35 * alpha);
  },
};

/** Electric Fence: every pair of joined poles once, from the one that comes first */
export function drawJoints(r: Renderer, u: Unit, sim: Sim): void {
  for (const [a, b] of joined(sim)) if (a === u) drawWire(r, a.x, a.y - 20, b.x, b.y - 20, true, Math.sin(r.time * 30 + u.id), 0.75);
}
