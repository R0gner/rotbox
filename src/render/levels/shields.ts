/** What the knight has besides the sword: buckler, kite, spiked and tower shield, bash and taunt. The rules are in src/sim/levels/shields.ts. */
import { ZOMBIES, ZONES } from '../../sim/content';
import { thrown } from '../../sim/kits/shield';
import { BUCKLER, HELD, KITE, QUILL, RUSH, SIEGE, SPIKED, TAUNTED, TOWER, bristling, challengers, charged, courage, falls, growing, planted, quick, spare, throwable, tuned, wayBack } from '../../sim/levels/shields';
import type { Forked } from '../../sim/rung';
import type { FormEvent, Player, Sim } from '../../sim/sim';
import type { Unit } from '../../sim/units';
import { PLATE } from '../../synth';
import { effect } from '../../voices';
import { circle, plate, rr, type Ctx } from '../draw';
import { memory } from '../memory';
import type { Renderer } from '../renderer';
import type { LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LINE = 'rgba(8,8,12,.9)';
const SILVER = 0xc8f4ff, SKY = 0x7fb4ff, LION = 0xffa63a, IRON = 0xff3a2c, STONE = 0xb9c4dc, RAM = 0x9fd4ff, KING = 0xc08aff, GOLD = 0xffd45a;

/** Where the raised shield is */
const front = (p: Player, x: number, y: number, far = 27) => ({ x: x + Math.cos(p.face) * far, y: y + Math.sin(p.face) * far });
const own = (r: Renderer, sim: Sim, e: FormEvent) => { const p = sim.players[e.player]; return !!p && r.isOwn(p); };
const shake = (r: Renderer, sim: Sim, e: FormEvent, n: number) => { r.shake = Math.min(12, r.shake + (own(r, sim, e) ? n : n / 2)); };

function spray(r: Renderer, x: number, y: number, a: number, wide: number, n: number, fast: number, tint: number, size = 0.3, alpha = 1): void {
  for (let i = 0; i < n; i++) {
    const d = a + rnd(-wide, wide), v = rnd(fast * 0.35, fast);
    r.emit({ tex: r.atlas.glow, x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rnd(0.14, 0.34), size: rnd(size * 0.5, size), tint, glow: true, drag: 5, alpha });
  }
}
const ring = (r: Renderer, x: number, y: number, tint: number, size: number, grow: number, life = 0.35, alpha = 0.9) => r.emit({ tex: r.atlas.ring, x, y, life, size, grow, tint, glow: true, drag: 0, alpha });
function dust(r: Renderer, x: number, y: number, n: number, far: number): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.smoke, x: x + Math.cos(a) * far * 0.3, y: y + Math.sin(a) * far * 0.3, vx: Math.cos(a) * far * 2, vy: Math.sin(a) * far * 2, life: rnd(0.3, 0.6), size: 0.35, grow: 1, alpha: 0.45, tint: 0xb8ad9c }); }
}
function path(g: Ctx, points: readonly (readonly [number, number])[], fill: string, line = LINE, width = 1.3): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath(); g.fillStyle = fill; g.fill();
  if (width) { g.lineWidth = width; g.strokeStyle = line; g.stroke(); }
}
const spikes = (g: Ctx, at: readonly number[], from: number, to: number, half: number, fill: string) => { for (const y of at) path(g, [[from, y - half], [to, y * 1.12], [from, y + half]], fill); };

// ── What goes on for a while ─────────────────────────────────────

interface Leg { x: number; y: number; a: number; far: number; since: number; back: boolean }
const legs = memory<Leg>();
const LEG = 0.12;
/** The disc on its way, or back to its owner */
function drawDisc(r: Renderer, p: Player, x: number, y: number): void {
  const l = legs(r).get(p.id), k = l ? (r.time - l.since) / LEG : 2;
  if (!l || k > 1.6 || k < 0) { legs(r).delete(p.id); return; }
  if (l.back && k >= 1) { legs(r).delete(p.id); return; }
  const q = Math.min(1, k), tx = l.back ? x : l.x + Math.cos(l.a) * l.far, ty = l.back ? y : l.y + Math.sin(l.a) * l.far, dx = l.x + (tx - l.x) * q, dy = l.y + (ty - l.y) * q;
  r.things.put(r.atlas.extra.disc!, dx, dy, r.time * 26, 1, 1);
  r.glow.put(r.atlas.ring, dx, dy, 0, 0.42, 0.42, SILVER, 0.9);
  r.hud.moveTo(l.x, l.y).lineTo(dx, dy).stroke({ width: 5, color: SILVER, alpha: 0.35 });
}
interface Shut { x: number; y: number; size: number; since: number; a: number }
const shut = memory<Shut>();
interface Duel { id: number; until: number }
const duels = memory<Duel>();
/** Whoever stands closest to a place: a zombie, or -(player + 1) */
function who(sim: Sim, x: number, y: number): number {
  let best = 1e9, id = 0;
  for (let i = 0; i < sim.zn; i++) { const d = Math.hypot(sim.zx[i]! - x, sim.zy[i]! - y); if (d < best) { best = d; id = sim.zid[i]!; } }
  for (const o of sim.players) { const d = Math.hypot(o.x - x, o.y - y); if (o.alive && d < best) { best = d; id = -(o.id + 1); } }
  return id;
}
function drawDuel(r: Renderer, sim: Sim, p: Player): void {
  const d = duels(r).get(p.id);
  if (!d) return;
  const i = d.id < 0 ? -1 : sim.zid.subarray(0, sim.zn).indexOf(d.id), o = d.id < 0 ? sim.players[-d.id - 1] : undefined;
  if (r.time > d.until || (i < 0 && !o?.alive)) { duels(r).delete(p.id); return; }
  const x = o ? o.x : sim.zx[i]!, y = o ? o.y : sim.zy[i]!, size = o ? 14 : ZOMBIES[sim.ztype[i]!]!.radius, up = y - size - 30 - 3 * Math.sin(r.time * 6);
  r.glow.put(r.atlas.ring, x, y, 0, size / 28, size / 28, GOLD, 0.75);
  r.glow.put(r.atlas.glow, x, up, 0, 0.7, 0.7, GOLD, 0.4);
  r.fxBatch.put(r.atlas.extra.gauntlet!, x, up, 0, 1.1, 1.1);
}

/** A piece of the wall of a castle. It comes out of the ground, and sinks at its end. */
export function rampart(r: Renderer, u: Unit, x: number, y: number): void {
  const k = Math.min(1, u.life * 3, (r.time - (born(r).get(u.id) ?? (born(r).size > 60 && born(r).clear(), born(r).set(u.id, r.time), r.time))) * 6 + 0.15);
  r.things.put(r.atlas.extra.rampart!, x, y - 5 * k, u.face, 0.55 + 0.45 * k, 0.55 + 0.45 * k, u.hp / u.max < 0.4 ? 0xd8a090 : 0xffffff);
}
const born = memory<number>();

// ── Sounds ───────────────────────────────────────────────────────

/** A level of a weapon with two forms */
type Look = LevelLook & Forked<Omit<LevelLook, 'art'>>;
const buckler: readonly Look[] = [
  {},
  {
    // Polished: a rim of brass as bright as a mirror
    art: (g) => { plate(g, 11, 6.5, '#6d3a1c', '#ffe08a'); circle(g, 5.5, 0, 4, '#ffe9a8', 1.2); circle(g, 6.2, -1, 1.5, '#ffffff'); for (const y of [-7, 7]) circle(g, 2.4, y, 1.4, '#ffe08a', 0.7); },
    // A wing on the upper edge: this hand is quick
    gear: (g) => { for (const d of [0, 3.4]) path(g, [[0 - d, -8 - d * 0.5], [-9 - d, -13 - d * 0.7], [-3 - d, -7 - d * 0.3]], '#fff3c4', '#5a3410', 1.1); },
    frame(r, _sim, p, _v, x, y) {
      if (!quick(p)) return;
      // Light runs along the arm that is about to strike
      const run = (r.time * 3) % 1, d = 24 + run * 34, a = p.face + 0.35;
      r.glow.put(r.atlas.glow, x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0.3, 0.3, 0xfff0c0, Math.sin(run * Math.PI));
      r.hud.circle(x, y, 20).stroke({ width: 2.5, color: 0xffe9a8, alpha: 0.75 });
    },
    forms: { [BUCKLER.quick](r, e) { const q = { x: e.x + Math.cos(e.a) * 24, y: e.y + Math.sin(e.a) * 24 }; r.emit({ tex: r.atlas.cut, ...q, rot: e.a + Math.PI / 2, life: 0.2, size: 0.9, grow: 1.5, tint: 0xfff0c0, glow: true }); spray(r, q.x, q.y, e.a, 0.8, 8, 300, 0xffe9a8); } },
    formSounds: { [BUCKLER.quick]: effect('skill', 0.6, (s) => { s.ring(1568, 0.5, 0.2, 0.03, [1, 2.01, 3.02]); s.ring(2093, 0.4, 0.12, 0.09); s.burst(0.12, 0.18, 'bandpass', 1800, 4200, 2, 0.03, 0.03); }, { trim: -4, gate: 60 }) },
    or: {
      // A strap of studs right around the rim
      gear: (g) => { for (const [x, y] of [[-1.5, -10.5], [2.6, -6], [4.4, 0], [2.6, 6], [-1.5, 10.5]] as const) circle(g, x, y, 2.1, '#9fe0ff', 1); },
      // Plates go round and round the knight: there is no way in
      frame(r, _sim, p, v, x, y) {
        // It covers all sides, but it is still a small one
        v.off.scale.y = v.off.scale.x;
        if (p.raise <= 0) return;
        for (let i = 0; i < 5; i++) { const a = r.time * 2.4 + (i / 5) * Math.PI * 2; r.glow.put(r.atlas.extra.platelet!, x + Math.cos(a) * 30, y + Math.sin(a) * 30, a, 0.85, 0.85, 0x9fe0ff, 0.75); }
      },
      forms: { [BUCKLER.round](r, e) { const q = { x: e.x + Math.cos(e.a) * 28, y: e.y + Math.sin(e.a) * 28 }; r.emit({ tex: r.atlas.extra.platelet!, ...q, rot: e.a, life: 0.3, size: 1.5, grow: 1, tint: 0xcdf0ff, glow: true }); spray(r, q.x, q.y, e.a, 1, 9, 280, 0x9fe0ff); } },
      // A blow on a small plate, further away than those in front
      formSounds: { [BUCKLER.round]: effect('skill', 0.4, (s) => { s.knock([520, 1180, 2100], 0.08, 0.7); s.ring(740, 0.35, 0.16, 0.004, PLATE); s.ring(1110, 0.25, 0.08, 0.06, PLATE); }, { trim: -4, gate: 80 }) },
    },
  },
  {
    // Ground sharp all around, with three grips cut into it
    art: (g) => { path(g, [[-1, -13], [5, -10], [10, -4], [11, 0], [10, 4], [5, 10], [-1, 13], [2, 0]], '#dfe9f2'); plate(g, 9.5, 5.5, '#2d6f86', '#e9fbff'); for (const y of [-5, 0, 5]) circle(g, 4, y, 1.5, '#0d2530'); },
    // Two teeth of the disc stand out at the lower edge
    gear: (g) => { path(g, [[2, 7], [12, 10], [4, 12]], '#ffffff', '#134558', 1.1); path(g, [[-2, 10], [5, 17], [-5, 13]], '#ffffff', '#134558', 1.1); },
    frame(r, _sim, p, _v, x, y) {
      drawDisc(r, p, x, y);
      // Letting go throws it now: a bow of light as wide as it looks for somebody
      if (throwable(p)) r.hud.moveTo(x + Math.cos(p.face - 0.8) * 50, y + Math.sin(p.face - 0.8) * 50).arc(x, y, 50, p.face - 0.8, p.face + 0.8).stroke({ width: 4, color: 0xffffff, alpha: 0.85 });
    },
    forms: {
      [BUCKLER.leg](r, e) { legs(r).set(e.player, { x: e.x, y: e.y, a: e.a, far: e.n * 2, since: r.time, back: false }); spray(r, e.x, e.y, e.a, 0.5, 6, 320, SILVER); },
      [BUCKLER.back](r, e) { legs(r).set(e.player, { x: e.x, y: e.y, a: e.a, far: e.n * 2, since: r.time, back: true }); spray(r, e.x, e.y, e.a, 1.4, 7, 260, SILVER); },
    },
    formSounds: {
      // A disc that hums on its way, and the hand that takes it
      [BUCKLER.leg]: effect('skill', 0.36, (s) => { s.tone('sawtooth', 190, 260, 0.24, 0.12, 0, { attack: 0.02, fm: [0.12, 1.5] }); s.burst(0.2, 0.35, 'bandpass', 900, 2600, 2, 0, 0.04); s.ring(1320, 0.25, 0.08, 0.1); }, { trim: -3, gate: 50 }),
      [BUCKLER.back]: effect('skill', 0.4, (s) => { s.burst(0.14, 0.35, 'bandpass', 2400, 800, 2, 0, 0.05); s.knock([330, 720], 0.09, 0.7, 0.11); s.ring(880, 0.25, 0.08, 0.11, PLATE); }, { trim: -4 }),
    },
    or: {
      // A fist of iron in the middle
      gear: (g) => { rr(g, 5, -5, 10, 10, 2.4, '#ffb04a', '#4a2008', 1.3); for (const y of [-1.8, 1.8]) { g.beginPath(); g.moveTo(9, y); g.lineTo(15, y); g.lineWidth = 1.1; g.strokeStyle = '#4a2008'; g.stroke(); } },
      forms: {
        // Straight out from the shield: a wedge of light, and a star where it lands
        [BUCKLER.punch](r, e, sim) {
          const c = Math.cos(e.a), s = Math.sin(e.a), q = { x: e.x + c * 46, y: e.y + s * 46 };
          r.emit({ tex: r.atlas.cut, x: e.x + c * 34, y: e.y + s * 34, vx: c * 320, vy: s * 320, rot: e.a, life: 0.16, size: 1.5, tint: 0xffc070, glow: true, drag: 6 });
          for (const turn of [0, 0.8, -0.8, 1.57]) r.emit({ tex: r.atlas.cut, ...q, rot: e.a + turn, life: 0.2, size: 1, grow: 1.6, tint: turn ? 0xffb050 : 0xffffff, glow: true });
          spray(r, q.x, q.y, e.a, 0.6, 12, 460, 0xffb050, 0.4); r.light(q.x, q.y, 260, 0xffb050, 0.15); shake(r, sim, e, 5);
        },
      },
      // Iron on a jaw
      formSounds: { [BUCKLER.punch]: effect('strike', 0.5, (s) => { s.driven(3, 0.9, (d) => { d.thump(190, 48, 0.24, 1.5); d.burst(0.07, 0.8, 'bandpass', 2400, 700, 0.9); }); s.knock([240, 610], 0.12, 0.9); s.ring(520, 0.3, 0.12, 0.01, PLATE); }, { room: 'near', trim: 1 }) },
    },
  },
  {
    // A mirror in a frame of silver
    art: (g) => { plate(g, 13, 8, '#f4feff', '#7ad7f0'); g.beginPath(); g.moveTo(3, -9); g.quadraticCurveTo(9, 0, 3, 9); g.lineWidth = 1.6; g.strokeStyle = '#7ad7f0'; g.stroke(); path(g, [[2, -6], [5, -7], [7, 1], [5, 3]], '#ffffff', '', 0); circle(g, 9.5, 0, 2.8, '#2f9fc4', 1); },
    frame(r, _sim, p, _v, x, y) {
      if (thrown(p) || p.guard < 0) return;
      // Its rings come back one after the other until it can sound again
      const q = front(p, x, y, p.raise > 0 ? 34 : 24), k = tuned(p) * 3;
      for (let n = 0; n < Math.floor(k + 0.01); n++) { const s = 0.24 + n * 0.13 + 0.02 * Math.sin(r.time * 5 + n); r.glow.put(r.atlas.ring, q.x, q.y, 0, s, s, SILVER, k >= 2.99 ? 0.95 : 0.4); }
    },
    forms: {
      // Thin circles, so that whoever stands there stays visible
      [BUCKLER.ring](r, e, sim) {
        for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3 + i * 0.07, size: 0.3 + i * 0.16, grow: 5.4 + i * 0.4, tint: SILVER, glow: true, alpha: 0.6, drag: 0 });
        r.light(e.x, e.y, 320, SILVER, 0.2); spray(r, e.x, e.y, 0, 3.14, 10, 380, SILVER, 0.25, 0.8); shake(r, sim, e, 4);
      },
    },
    // A chord of three notes that takes a while to fade
    formSounds: { [BUCKLER.ring]: effect('special', 1.1, (s) => { s.crack(0.25, 2400); s.thump(170, 70, 0.14, 0.7); for (const f of [784, 988, 1175]) s.ring(f, 0.95, 0.2, 0, [1, 2, 3.01]); }, { room: 'far', trim: -4, gate: 70 }) },
  },
];

/** A soft circle around whoever holds it up: in here everything hurts less, and the holder least of all */
function shelter(r: Renderer, p: Player, x: number, y: number): void {
  if (p.raise <= 0) return;
  const up = Math.min(1, p.raise * 5);
  r.hud.circle(x, y, 150).stroke({ width: 2, color: SKY, alpha: 0.25 * up });
  r.hud.circle(x, y, 24).fill({ color: SKY, alpha: 0.16 * up }).stroke({ width: 3, color: SKY, alpha: 0.7 * up });
}
/** The feet of the planted shield, seen from above */
function rooted(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  const k = planted(p);
  if (p.raise <= 0 || !k) return;
  for (const s of [-1, 0, 1]) {
    const a = p.face + s * 0.55, q = { x: x + Math.cos(a) * 36, y: y + Math.sin(a) * 36 };
    r.hud.moveTo(q.x, q.y).lineTo(q.x + Math.cos(a) * 13 * k, q.y + Math.sin(a) * 13 * k).stroke({ width: k >= 1 ? 6 : 3, color: k >= 1 ? tint : 0xb8c2d2, alpha: 0.9 });
  }
}
const pennant = (g: Ctx, cloth: string, edge: string) => { path(g, [[-1, 9], [-14, 6], [-10, 10.5], [-15, 15], [-1, 14]], cloth, edge, 1.2); };
const kite: readonly Look[] = [
  {},
  {
    art: (g) => { plate(g, 14.5, 7.5, '#2f5fd0', '#e8f1ff'); path(g, [[2, -9], [6, -5], [6.5, 0], [6, 5], [2, 9], [3.5, 0]], '#e8f1ff', '', 0); },
    // Cloth that hangs over whoever is behind it
    gear: (g) => { pennant(g, '#cfe2ff', '#2f5fd0'); },
    frame(r, _sim, p, _v, x, y) { shelter(r, p, x, y); },
    forms: { [KITE.unfurl](r, e) { for (const s of [-1, 1]) r.emit({ tex: r.atlas.extra.flag!, x: e.x + Math.cos(e.a + s * 0.9) * 26, y: e.y + Math.sin(e.a + s * 0.9) * 26, vx: -Math.cos(e.a) * 60, vy: -Math.sin(e.a) * 60, rot: e.a, life: 0.34, size: 0.9, drag: 3 }); } },
    // The cloth cracks in the wind while it goes up
    formSounds: { [KITE.unfurl]: effect('swing', 0.4, (s) => { s.burst(0.3, 0.4, 'bandpass', 420, 1000, 1.2, 0, 0.1); s.burst(0.06, 0.4, 'highpass', 1600, 2600, 0.8, 0.22); }, { trim: -2, gate: 300 }) },
    or: {
      // Two feathers at the back: it weighs nothing
      gear: (g) => { for (const y of [8, 12]) path(g, [[0, y - 2], [-15, y + 2], [-12, y - 2.5]], '#b8ffd8', '#0f5a3a', 1.1); },
      frame(r, sim, p, _v, x, y) {
        if (p.raise <= 0 || !p.moving || sim.tick % 4 || r.lowEffects) return;
        const back = Math.atan2(p.py - p.y, p.px - p.x);
        r.emit({ tex: r.atlas.cut, x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: Math.cos(back) * 120, vy: Math.sin(back) * 120, rot: back, life: 0.24, size: 0.6, tint: 0xa8ffd0, glow: true, alpha: 0.7 });
      },
      forms: { [KITE.brisk](r, e) { ring(r, e.x, e.y, 0xa8ffd0, 0.2, 2.6, 0.22, 0.7); } },
      // A gust instead of the weight of a door
      formSounds: { [KITE.brisk]: effect('swing', 0.36, (s) => { s.burst(0.24, 0.35, 'bandpass', 700, 2600, 1.4, 0, 0.07); s.tone('sine', 660, 990, 0.18, 0.07, 0.02, { attack: 0.03 }); }, { trim: -3, gate: 300 }) },
    },
  },
  {
    art: (g) => { plate(g, 14.5, 8, '#1f3f93', '#c9d6e6'); for (const y of [-7, 0, 7]) circle(g, 4, y, 1.8, '#c9d6e6', 0.8); },
    // Feet of steel
    gear: (g) => { spikes(g, [-13, 13], 0, 15, 2.6, '#dfe6f0'); path(g, [[5, -3], [17, 0], [5, 3]], '#dfe6f0'); },
    frame(r, _sim, p, _v, x, y) { rooted(r, p, x, y, SKY); },
    forms: { [KITE.plant](r, e) { const q = { x: e.x + Math.cos(e.a) * 34, y: e.y + Math.sin(e.a) * 34 }; dust(r, q.x, q.y, 9, 40); ring(r, q.x, q.y, SKY, 0.2, 2.4); r.stamp(r.atlas.crack, q.x, q.y, e.a, 0.32, 0x1a1408, 0.5); } },
    formSounds: { [KITE.plant]: effect('special', 0.6, (s) => { s.driven(2.4, 0.9, (d) => { d.thump(120, 44, 0.26, 1.3); d.burst(0.1, 0.6, 'lowpass', 1100, 160, 0.8); }); s.ring(330, 0.3, 0.1, 0.01, PLATE); s.grains(7, 0.3, 0.2, 500, 1800, 0.05, 4); }, { room: 'near', trim: -3 }) },
    or: {
      // A bolt of brass across the front
      gear: (g) => { path(g, [[3, -11], [10, -3], [6.5, -1.5], [11, 9], [3, 1.5], [6.5, 0]], '#fff07a', '#5a4200', 1.1); },
      forms: {
        // A front of pressure as wide as it hits
        [KITE.thunder](r, e, sim) {
          for (const s of [-0.7, -0.35, 0, 0.35, 0.7]) { const a = e.a + s, c = Math.cos(a), d = Math.sin(a); r.emit({ tex: r.atlas.cut, x: e.x + c * 48, y: e.y + d * 48, vx: c * 420, vy: d * 420, rot: a + Math.PI / 2, life: 0.2, size: 0.95, grow: 2, tint: s ? 0xffe860 : 0xffffff, glow: true, drag: 5, alpha: 0.8 }); }
          dust(r, e.x + Math.cos(e.a) * 60, e.y + Math.sin(e.a) * 60, 4, 40); r.light(e.x, e.y, 260, 0xffe860, 0.14); shake(r, sim, e, 3);
        },
      },
      // A clap that rolls away
      formSounds: { [KITE.thunder]: effect('skill', 0.7, (s) => { s.crack(0.35, 1700); s.driven(2.6, 0.8, (d) => d.thump(130, 38, 0.32, 1.2)); s.burst(0.45, 0.3, 'lowpass', 700, 120, 0.8, 0.04, 0.05); }, { room: 'near', trim: -4, gate: 90 }) },
    },
  },
  {
    // The head of a lion, its mane all around
    art: (g) => {
      for (const y of [-14, -9.5, -4.5, 4.5, 9.5, 14]) path(g, [[-2, y - 3], [13 - Math.abs(y) * 0.45, y * 1.12], [-2, y + 3]], '#c8641c');
      plate(g, 12.5, 9, '#ffc040', '#fff0b8'); path(g, [[8, -4], [15, 0], [8, 4]], '#ffe08a'); for (const y of [-5.5, 5.5]) circle(g, 6, y, 1.8, '#5a1c08');
    },
    frame(r, _sim, p, _v, x, y) {
      const k = courage(p), q = front(p, x, y, 32);
      if (p.raise <= 0 || !k) return;
      // Its eyes fill, and a bow shows how far they are
      for (const s of [-1, 1]) r.glow.put(r.atlas.glow, q.x - Math.sin(p.face) * 7 * s, q.y + Math.cos(p.face) * 7 * s, 0, 0.2 + 0.35 * k, 0.2 + 0.35 * k, k > 0.6 ? 0xff5a20 : LION, 1);
      r.hud.moveTo(x + Math.cos(p.face - k) * 50, y + Math.sin(p.face - k) * 50).arc(x, y, 50, p.face - k, p.face + k).stroke({ width: 5, color: LION, alpha: 0.9 });
    },
    forms: {
      [KITE.lion](r, e, sim) {
        const k = e.n / 100, cx = Math.cos(e.a), cy = Math.sin(e.a), size = 0.9 + 0.7 * k;
        // It never stands on its head: the picture is turned over for the left half
        r.emit({ tex: r.atlas.extra[cx < 0 ? 'lionLeft' : 'lion']!, x: e.x + cx * 40, y: e.y + cy * 40, vx: cx * 640, vy: cy * 640, rot: cx < 0 ? e.a + Math.PI : e.a, life: 0.38, size, grow: 0.7, tint: 0xffd890, glow: true, drag: 1.4 });
        r.emit({ tex: r.atlas.glow, x: e.x + cx * 40, y: e.y + cy * 40, vx: cx * 640, vy: cy * 640, life: 0.36, size: 2.4 * size, tint: LION, glow: true, drag: 1.4, alpha: 0.6 });
        for (const s of [-0.42, 0.42]) r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a + s) * 120, y: e.y + Math.sin(e.a + s) * 120, vx: cx * 160, vy: cy * 160, rot: e.a + s, life: 0.3, size: 1.5, tint: LION, glow: true, alpha: 0.6 });
        spray(r, e.x + cx * 40, e.y + cy * 40, e.a, 0.42, 16, 640, LION, 0.5);
        r.light(e.x + cx * 120, e.y + cy * 120, 620, LION, 0.4);
        shake(r, sim, e, 4 + 5 * k);
      },
    },
    formSounds: { [KITE.lion]: effect('special', 1.3, (s) => { s.driven(3, 0.9, (d) => { d.growl(96, 62, 0.95, 0.9, [520, 980, 2300], 0.02, 0.09); d.growl(141, 88, 0.8, 0.5, [430, 1150], 0.05, 0.1); d.thump(130, 40, 0.3, 0.9); }); s.burst(0.7, 0.25, 'bandpass', 900, 380, 1.2, 0.08, 0.1); }, { room: 'far', trim: -2 }) },
  },
];

/** What sticks in somebody */
const sticking = (r: Renderer, e: FormEvent) => { spray(r, e.x, e.y, e.a, 0.9, 2, 190, 0xffd0b0, 0.16, 0.6); r.emit({ tex: r.atlas.extra.quill!, x: e.x, y: e.y, vx: Math.cos(e.a) * 30, vy: Math.sin(e.a) * 30, rot: e.a + Math.PI + rnd(-0.5, 0.5), life: 0.5, size: 0.8, drag: 8 }); };
/** The more have bitten, or the longer it is held, the further the spikes stand out. k: 0..1 */
function grown(r: Renderer, p: Player, x: number, y: number, k: number, tint: number, most: number): void {
  if (k <= 0 || p.guard < 0) return;
  const a0 = p.raise > 0 ? p.face : p.face - 1.68, far = p.raise > 0 ? 34 : 19;
  for (let n = 0; n < most; n++) { const a = a0 + (n / Math.max(1, most - 1) - 0.5) * (most > 3 ? 1.5 : 0.5); r.things.put(r.atlas.extra.quill!, x + Math.cos(a) * (far + 6 * k), y + Math.sin(a) * (far + 6 * k), a, 0.4 + 0.8 * k, 0.8, k >= 0.99 && r.time % 0.3 < 0.15 ? tint : 0xffffff); }
}
const spiked: readonly Look[] = [
  {},
  {
    art: (g) => { for (const y of [-11, -4, 4, 11]) path(g, [[4, y - 2.4], [16, y], [4, y + 2.4]], '#f2f6fc'); plate(g, 14, 6, '#58607a', '#ff7a4a'); },
    // Hooks that do not come out again
    gear: (g) => { for (const y of [-11, 11]) path(g, [[10, y - 1], [9, y - 4.5], [20, y], [9, y + 4.5], [10, y + 1]], '#ff9a6a', '#4a1408', 1.1); },
    forms: { [SPIKED.barb]: sticking },
    formSounds: { [SPIKED.barb]: effect('strike', 0.18, (s) => { s.crack(0.4, 3200); s.knock([1400, 2600], 0.04, 0.5); s.squelch(0.09, 0.4, 1100, 0.01); }, { gate: 90, trim: -4 }) },
    or: {
      // A second plate, riveted onto the first
      gear: (g) => { rr(g, 2, -8, 5, 16, 1.6, '#b8c8d8', '#1c2836', 1.2); for (const y of [-5, 0, 5]) circle(g, 4.6, y, 1.1, '#1c2836', 0); },
      forms: {
        // Teeth break off and fly back
        [SPIKED.shell](r, e) { const q = { x: e.x + Math.cos(e.a) * 32, y: e.y + Math.sin(e.a) * 32 }; r.emit({ tex: r.atlas.ring, ...q, life: 0.18, size: 0.2, grow: 2.2, tint: 0xcfe4f4, glow: true, alpha: 0.8 }); for (let i = 0; i < 4; i++) { const a = e.a + rnd(-0.9, 0.9), v = rnd(120, 260); r.emit({ tex: r.atlas.gib[i % 3]!, ...q, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rnd(-14, 14), life: rnd(0.25, 0.4), size: 0.3, tint: 0xfff8e8, drag: 4 }); } },
      },
      // Something hard on something harder
      formSounds: { [SPIKED.shell]: effect('skill', 0.3, (s) => { s.knock([180, 420, 990], 0.1, 0.9); s.grains(4, 0.14, 0.25, 1800, 3600, 0.02, 6); }, { trim: -5, gate: 110 }) },
    },
  },
  {
    // Quills instead of spikes, dark with pale tips
    art: (g) => { for (const y of [-14, -10.5, -7, -3.5, 0, 3.5, 7, 10.5, 14]) { path(g, [[2, y - 1.6], [20 - Math.abs(y) * 0.35, y * 1.1], [2, y + 1.6]], '#2a2230'); path(g, [[13 - Math.abs(y) * 0.3, y * 1.07 - 0.9], [20 - Math.abs(y) * 0.35, y * 1.1], [13 - Math.abs(y) * 0.3, y * 1.07 + 0.9]], '#fff3dc', '', 0); } plate(g, 13.5, 6, '#7a4a2c', '#ffb070'); },
    // A bundle of quills on the back, ready to go
    gear: (g) => { for (const y of [-5, 0, 5]) path(g, [[-2, y - 1.4], [-13, y * 1.6], [-2, y + 1.4]], '#fff3dc', '#3a2c38', 1); },
    frame(r, _sim, p, _v, x, y) { grown(r, p, x, y, bristling(p), 0xff9a50, 7); },
    bullet(r, b) { if (b.mode === QUILL) { r.things.put(r.atlas.extra.quill!, b.x, b.y, b.a, 1.15, 1.15); r.glow.put(r.atlas.bullet, b.x - Math.cos(b.a) * 8, b.y - Math.sin(b.a) * 8, b.a, 0.8, 0.7, 0xffb070, 0.3 * (1 - b.k)); } },
    forms: { [SPIKED.quills](r, e, sim) { const q = { x: e.x + Math.cos(e.a) * 28, y: e.y + Math.sin(e.a) * 28 }; spray(r, q.x, q.y, e.a, 0.9, 7, 420, 0xffc890, 0.2, 0.6); shake(r, sim, e, 3); } },
    // A crossbow, many times
    formSounds: { [SPIKED.quills]: effect('special', 0.6, (s) => { for (let i = 0; i < 6; i++) { s.knock([420 + i * 40, 950 + i * 70], 0.06, 0.6, i * 0.028); s.burst(0.08, 0.35, 'bandpass', 2800, 1200, 1.6, i * 0.028 + 0.006); } s.thump(150, 60, 0.12, 0.7); }, { trim: -2 }) },
    or: {
      // One long spike in the middle
      gear: (g) => { path(g, [[4, -3.2], [24, 0], [4, 3.2]], '#ffd23a', '#5a2a00', 1.2); },
      frame(r, _sim, p, _v, x, y) {
        const k = p.raise > 0 ? charged(p) : 0;
        grown(r, p, x, y, k, 0xffe060, 3);
        // It fills up from its middle, and is steady once it is full
        if (k) r.hud.moveTo(x + Math.cos(p.face - k * 0.7) * 50, y + Math.sin(p.face - k * 0.7) * 50).arc(x, y, 50, p.face - k * 0.7, p.face + k * 0.7).stroke({ width: k >= 1 ? 6 : 3, color: 0xffd23a, alpha: 0.9 });
      },
      forms: {
        [SPIKED.jab](r, e, sim) {
          const k = e.n / 100, c = Math.cos(e.a), s = Math.sin(e.a);
          for (const d of [-0.16, 0, 0.16]) r.emit({ tex: r.atlas.extra.quill!, x: e.x + Math.cos(e.a + d) * 34, y: e.y + Math.sin(e.a + d) * 34, vx: Math.cos(e.a + d) * 260, vy: Math.sin(e.a + d) * 260, rot: e.a + d, life: 0.18, size: 1.2 + k, tint: 0xffe9a0, drag: 6 });
          r.emit({ tex: r.atlas.cut, x: e.x + c * 48, y: e.y + s * 48, rot: e.a, life: 0.2, size: 0.8 + k, grow: 1.4, tint: 0xffd23a, glow: true });
          spray(r, e.x + c * 48, e.y + s * 48, e.a, 0.5, 4 + Math.round(8 * k), 420, 0xffd23a); shake(r, sim, e, 1 + 4 * k);
        },
      },
      // A spring lets go
      formSounds: { [SPIKED.jab]: effect('strike', 0.45, (s) => { s.crack(0.5, 2600); s.driven(2.4, 0.8, (d) => d.thump(240, 70, 0.16, 1.2)); s.tone('sine', 1500, 420, 0.2, 0.1); s.squelch(0.2, 0.6, 800, 0.015); }, { trim: -1, gate: 80 }) },
    },
  },
  {
    // Two halves of black iron, and it glows red where they meet
    art: (g) => {
      for (const s of [-1, 1]) { path(g, [[-1, s * 1.4], [10, s * 1.4], [9, s * 8], [3, s * 15], [-2, s * 15]], '#2c2a38'); for (const y of [4.5, 9, 13]) path(g, [[8 - y * 0.35, s * (y - 1.8)], [18 - y * 0.35, s * y], [8 - y * 0.35, s * (y + 1.8)]], '#ff5a40'); rr(g, 1, s * 7 - 1, 7, 2, 0.8, '#8a8698', '', 0); }
      rr(g, -1, -1.3, 11, 2.6, 1, '#ff3a2c', '', 0); rr(g, 0, -0.5, 9, 1, 0.4, '#ffd0b0', '', 0);
    },
    frame(r, _sim, p) {
      const m = shut(r).get(p.id), k = m ? r.time - m.since : 9;
      if (!m || k > HELD + 0.3) { shut(r).delete(p.id); return; }
      // The halves meet, and stay shut around whoever is in there
      const gap = 26 * Math.max(0, 1 - k / 0.12), size = (m.size + 17) / 26, beat = 0.6 + 0.3 * Math.sin(r.time * 12);
      for (const s of [-1, 1]) r.things.put(r.atlas.extra.maidenHalf!, m.x - Math.sin(m.a) * gap * s, m.y + Math.cos(m.a) * gap * s, m.a, size, size * s, 0xffffff, 0.9);
      r.glow.put(r.atlas.glow, m.x, m.y, m.a, 1.1 * size, 0.35 * size, IRON, beat);
      r.glow.put(r.atlas.ring, m.x, m.y, 0, 95 / 45, 95 / 45, IRON, 0.22 * beat);
    },
    forms: {
      [SPIKED.shut](r, e, sim) { shut(r).set(e.player, { x: e.x, y: e.y, size: e.n, since: r.time, a: e.a }); r.light(e.x, e.y, 420, IRON, 0.3); spray(r, e.x, e.y, 0, 3.14, 14, 320, IRON, 0.4); shake(r, sim, e, 6); },
      [SPIKED.open](r, e) { shut(r).delete(e.player); ring(r, e.x, e.y, IRON, 0.3, 3.2); for (const s of [-1, 1]) r.emit({ tex: r.atlas.extra.maidenHalf!, x: e.x, y: e.y, vy: s * 170, vr: s * 5, rot: s < 0 ? Math.PI : 0, life: 0.4, size: 0.9, alpha: 0.7 }); },
    },
    formSounds: {
      [SPIKED.shut]: effect('special', 1.2, (s) => { s.burst(0.12, 0.3, 'bandpass', 700, 1500, 3, 0, 0.08); s.driven(3, 0.9, (d) => { d.thump(125, 40, 0.36, 1.4, 0.1); d.burst(0.14, 0.8, 'lowpass', 2200, 180, 0.8, 0.1); }); s.ring(233, 1, 0.22, 0.1, PLATE); s.knock([360, 820], 0.12, 0.6, 0.19); }, { room: 'far', trim: -2 }),
      [SPIKED.open]: effect('skill', 0.6, (s) => { s.growl(210, 330, 0.35, 0.18, [900, 1900], 0, 0.08); s.knock([300, 680], 0.1, 0.6, 0.3); s.ring(311, 0.3, 0.1, 0.3, PLATE); }, { trim: -5 }),
    },
  },
];

/** Stones that come up where the walls are going to stand */
function foundations(r: Renderer, p: Player, x: number, y: number): void {
  const k = growing(p);
  if (p.raise <= 0 || k <= 0.08 || k >= 1) return;
  for (const s of [-1, 1]) for (const at of [36, 66]) {
    const a = p.face + (s * Math.PI) / 2, q = { x: x + Math.cos(a) * at, y: y + Math.sin(a) * at };
    r.hud.circle(q.x, q.y, 15).stroke({ width: 2, color: STONE, alpha: 0.35 }).moveTo(q.x, q.y - 15).arc(q.x, q.y, 15, -Math.PI / 2, -Math.PI / 2 + k * 6.28).stroke({ width: 4, color: STONE, alpha: 0.9 });
  }
}
/** The slit and the light that falls through it */
function slit(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  if (p.raise <= 0) return;
  const q = front(p, x, y, 64);
  r.glow.put(r.atlas.glow, q.x, q.y, p.face, 1.5, 0.22, tint, 0.55);
}
const tower: readonly Look[] = [
  {},
  {
    art: (g) => { plate(g, 15.5, 8.5, '#7f8ea8', '#f2f6fc'); rr(g, 3, -12, 3, 24, 1, '#3b4a66', '', 0); },
    // A slit across the middle, and light in it
    gear: (g) => { rr(g, 1, -4.5, 9, 9, 1.4, '#141a28', LINE, 1); rr(g, 2, -2.2, 9, 4.4, 1, '#ffe9a0', '', 0); },
    frame(r, _sim, p, _v, x, y) { slit(r, p, x, y, 0xffe9a0); },
    // Every strike flashes through it
    forms: { [TOWER.strike](r, e) { const c = Math.cos(e.a), s = Math.sin(e.a); r.emit({ tex: r.atlas.cut, x: e.x + c * 52, y: e.y + s * 52, rot: e.a, vx: c * 300, vy: s * 300, life: 0.18, size: 1.2, tint: 0xffe9a0, glow: true, drag: 5 }); ring(r, e.x + c * 34, e.y + s * 34, 0xffe9a0, 0.14, 2, 0.18, 0.7); } },
    formSounds: { [TOWER.strike]: effect('skill', 0.26, (s) => { s.burst(0.1, 0.35, 'bandpass', 1400, 3400, 3, 0, 0.02); s.ring(990, 0.2, 0.1, 0.02, PLATE); }, { trim: -8, gate: 120 }) },
    or: {
      // The other one, folded on the back
      gear: (g) => { rr(g, -8, -10, 4.4, 20, 1.6, '#ffb46a', '#4a2408', 1.2); circle(g, -5.8, 0, 1.6, '#4a2408', 0); },
      frame(r, _sim, p, _v, x, y) {
        // It hangs on the back as long as there is one, and grows back there
        const k = spare(p), q = front(p, x, y, -17);
        r.things.put(r.atlas.extra.spare!, q.x, q.y, p.face, 0.9, 0.25 + 0.75 * k, 0xffffff, k >= 1 ? 1 : 0.45);
      },
      forms: { [TOWER.spare](r, e, sim) { const q = { x: e.x + Math.cos(e.a) * 26, y: e.y + Math.sin(e.a) * 26 }; r.emit({ tex: r.atlas.extra.spare!, x: e.x, y: e.y, vx: Math.cos(e.a) * 130, vy: Math.sin(e.a) * 130, rot: e.a, life: 0.35, size: 1.3, grow: 1, drag: 3 }); ring(r, q.x, q.y, 0xffb46a, 0.3, 4); r.light(e.x, e.y, 340, 0xffb46a, 0.25); shake(r, sim, e, 4); } },
      // One is thrown away, the next one snaps into place
      formSounds: { [TOWER.spare]: effect('special', 0.8, (s) => { s.burst(0.16, 0.35, 'bandpass', 600, 2200, 1.8, 0, 0.05); s.knock([260, 640, 1300], 0.12, 1, 0.16); s.thump(140, 60, 0.18, 1, 0.16); s.ring(587, 0.6, 0.18, 0.18, PLATE); s.ring(880, 0.5, 0.1, 0.22, PLATE); }, { room: 'near', trim: -2 }) },
    },
  },
  {
    // A gate: planks and iron bands
    art: (g) => {
      plate(g, 16, 9, '#8a5630', '#d9b98a'); for (const y of [-10, -5, 5, 10]) { g.beginPath(); g.moveTo(1, y); g.lineTo(8 - Math.abs(y) * 0.2, y); g.lineWidth = 1; g.strokeStyle = '#4c2c16'; g.stroke(); }
      rr(g, 2, -13, 2.6, 26, 0.8, '#59627b', LINE, 0.8); rr(g, 6.4, -9, 2.4, 18, 0.8, '#59627b', LINE, 0.8);
    },
    // A chain on both sides
    gear: (g) => { for (const s of [-1, 1]) for (const d of [0, 4, 8]) circle(g, -2 - d, s * (13 - d * 0.4), 1.8, '#dfe6f4', 1); },
    // Letting go drops it now: this is where
    frame(r, _sim, p, _v, x, y) {
      if (!falls(p)) return;
      const c = Math.cos(p.face), s = Math.sin(p.face), at = (d: number, w: number): [number, number] => [x + c * d - s * w, y + s * d + c * w];
      r.hud.moveTo(...at(44, -50)).lineTo(...at(118, -50)).lineTo(...at(118, 50)).lineTo(...at(44, 50)).stroke({ width: 2.5, color: 0xffc890, alpha: 0.6 });
    },
    forms: {
      [TOWER.bridge](r, e, sim) {
        const cx = Math.cos(e.a), cy = Math.sin(e.a);
        r.emit({ tex: r.atlas.extra.gate!, x: e.x + cx * 60, y: e.y + cy * 60, rot: e.a, life: 0.75, size: 0.92, grow: 0.12, drag: 0 });
        for (const d of [30, 75, 118]) dust(r, e.x + cx * d, e.y + cy * d, 6, 55);
        r.stamp(r.atlas.crack, e.x + cx * 80, e.y + cy * 80, e.a, 0.7, 0x1a1408, 0.5);
        shake(r, sim, e, 7);
      },
    },
    // Chains, then the crash
    formSounds: { [TOWER.bridge]: effect('special', 1.1, (s) => { s.grains(9, 0.16, 0.5, 1500, 3400, 0, 8); s.driven(3.2, 0.95, (d) => { d.thump(110, 36, 0.4, 1.5, 0.13); d.burst(0.22, 0.9, 'lowpass', 1700, 140, 0.8, 0.13); }); s.knock([170, 390, 820], 0.24, 0.9, 0.13); s.grains(8, 0.4, 0.2, 400, 1500, 0.24, 4); }, { room: 'near', trim: -2 }) },
    or: {
      // The blade of a plough at the bottom
      gear: (g) => { path(g, [[2, -15], [19, 0], [2, 15], [8, 0]], '#ffd23a', '#4a3200', 1.3); },
      forms: {
        // Snow, or whatever lies there, to both sides
        [TOWER.plough](r, e) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = e.a + s * rnd(0.8, 1.5), v = rnd(70, 170); r.emit({ tex: r.atlas.smoke, x: e.x + Math.cos(e.a) * 34, y: e.y + Math.sin(e.a) * 34, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.3, 0.5), size: 0.35, grow: 1.1, alpha: 0.5, tint: 0xd8cdb8, drag: 3 }); } r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * 40, y: e.y + Math.sin(e.a) * 40, vx: Math.cos(e.a) * 110, vy: Math.sin(e.a) * 110, rot: e.a + Math.PI / 2, life: 0.28, size: 1.1, tint: 0xffd23a, glow: true, alpha: 0.6 }); },
      },
      // Steel over gravel
      formSounds: { [TOWER.plough]: effect('skill', 0.5, (s) => { s.burst(0.4, 0.4, 'lowpass', 900, 380, 0.9, 0, 0.1); s.grains(8, 0.35, 0.18, 400, 1600, 0, 4); }, { trim: -7, gate: 200 }) },
    },
  },
  {
    // Battlements of pale stone with a blue heart
    art: (g) => { for (const y of [-14, -7, 0, 7, 14]) rr(g, 5 - Math.abs(y) * 0.2, y - 2.4, 8, 4.8, 0.8, '#d3dae8', LINE, 1.2); plate(g, 16.5, 7, '#98a4bc', '#ffffff'); path(g, [[1.5, -5], [7, -4], [9, 0], [7, 4], [1.5, 5]], '#2f5fd0'); circle(g, 5, 0, 1.9, '#fff0a6'); },
    frame(r, _sim, p, _v, x, y) { foundations(r, p, x, y); },
    forms: {
      [TOWER.rise](r, e, sim) {
        for (const s of [-1, 1]) for (const at of [36, 66]) { const a = e.a + (s * Math.PI) / 2; dust(r, e.x + Math.cos(a) * at, e.y + Math.sin(a) * at, 6, 34); }
        ring(r, e.x, e.y, STONE, 0.4, 3.6); r.light(e.x, e.y, 420, 0xcfe0ff, 0.35); shake(r, sim, e, 6);
      },
    },
    // Stone on stone, and a horn
    formSounds: { [TOWER.rise]: effect('special', 1.4, (s) => { s.driven(2.6, 0.8, (d) => { d.burst(0.5, 0.7, 'lowpass', 420, 180, 1.2, 0, 0.08); d.thump(95, 40, 0.3, 1.1, 0.34); }); s.knock([210, 470], 0.14, 0.7, 0.36); for (const f of [196, 294]) s.tone('sine', f * 0.98, f, 0.8, 0.26, 0.42, { drop: 0.06, attack: 0.05, fm: [1, 2.2] }); }, { room: 'far', trim: -3 }) },
  },
];

// ── Bash and taunt ───────────────────────────────────────────────

/** Until the special strike is over: the blade glows, and a bow runs out */
function armed(r: Renderer, p: Player, x: number, y: number): void {
  if (p.follow <= 0) return;
  for (const d of [30, 44, 58]) r.glow.put(r.atlas.glow, x + Math.cos(p.face + 0.3) * d, y + Math.sin(p.face + 0.3) * d, 0, 0.36, 0.36, 0xfff0c0, 0.75);
  r.hud.moveTo(x, y - 31).arc(x, y, 31, -Math.PI / 2, -Math.PI / 2 + Math.min(0.999, p.follow) * 6.28).stroke({ width: 3, color: 0xfff0c0, alpha: 0.85 });
}
/** Where a second press leads: a ring where it began and the way there */
function trace(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  const to = wayBack(p);
  if (!to || Math.hypot(to.x - x, to.y - y) < 30) return;
  const own = r.isOwn(p) ? 1 : 0.35, size = 16 + 14 * p.spring, dx = x - to.x, dy = y - to.y, d = Math.hypot(dx, dy);
  for (let k = 22; k < d - 20; k += 16) r.hud.circle(to.x + (dx / d) * k, to.y + (dy / d) * k, 2.6).fill({ color: tint, alpha: 0.75 * own });
  r.hud.circle(to.x, to.y, 16).stroke({ width: 3, color: tint, alpha: 0.9 * own }).circle(to.x, to.y, size).stroke({ width: 2, color: 0xffffff, alpha: 0.7 * own });
}
const bash: readonly LevelLook[] = [
  {},
  {
    frame(r, _sim, p, _v, x, y) { armed(r, p, x, y); },
    forms: { [RUSH.ready](r, e) { r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.24, size: 0.7, grow: 3.6, tint: 0xfff0c0, glow: true }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(a) * 60, y: e.y + Math.sin(a) * 60, rot: a + Math.PI / 2, life: 0.2, size: 0.8, tint: 0xfff0c0, glow: true }); } } },
    // A roll on a drum, and the blow it has announced
    formSounds: { [RUSH.ready]: effect('special', 0.6, (s) => { for (let i = 0; i < 5; i++) { s.thump(210, 120, 0.06, 0.4 + i * 0.09, i * 0.032); s.burst(0.03, 0.2, 'bandpass', 1900, 1200, 1, i * 0.032); } s.driven(2.4, 0.8, (d) => d.thump(170, 52, 0.24, 1.3, 0.17)); }, { trim: -2 }) },
  },
  {
    forms: { [RUSH.fall](r, e) { r.emit({ tex: r.atlas.extra.domino!, x: e.x, y: e.y, vx: Math.cos(e.a) * 90, vy: Math.sin(e.a) * 90, rot: e.a, life: 0.24 + e.n * 0.05, size: 0.9, grow: 0.7, tint: 0xffe0a8, glow: true, alpha: 0.8 }); dust(r, e.x, e.y, 3, 24); } },
    // One after the other, like the stones
    formSounds: { [RUSH.fall]: effect('strike', 0.36, (s) => { for (let i = 0; i < 3; i++) { s.knock([330 - i * 45, 760 - i * 90], 0.08, 0.7, i * 0.07); s.thump(150 - i * 18, 64, 0.1, 0.6, i * 0.07); } }, { gate: 140, trim: -3 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) { armed(r, p, x, y); trace(r, p, x, y, 0x8ff0c8); },
    forms: {
      [RUSH.back](r, e) {
        const cx = Math.cos(e.a), cy = Math.sin(e.a);
        for (let i = 0; i < 9; i++) { const d = (i / 8) * e.n, s = i % 2 ? 9 : -9; r.emit({ tex: r.atlas.ring, x: e.x + cx * d - cy * s, y: e.y + cy * d + cx * s, life: 0.2 + i * 0.03, size: 0.32, grow: 0.8, tint: 0x8ff0c8, glow: true }); }
        r.light(e.x, e.y, 300, 0x8ff0c8, 0.25);
      },
      [RUSH.full](r, e) { const q = { x: e.x + Math.cos(e.a) * 24, y: e.y + Math.sin(e.a) * 24 }; ring(r, q.x, q.y, 0x9fd4ff, 0.7, -1.5, 0.3); spray(r, q.x, q.y, e.a, 1.5, 10, 220, 0xbfe4ff); },
    },
    formSounds: {
      [RUSH.back]: effect('skill', 0.5, (s) => { s.tone('triangle', 150, 620, 0.26, 0.4, 0, { attack: 0.01, fm: [0.5, 1.6] }); s.tone('sine', 300, 1180, 0.24, 0.16, 0.02); s.burst(0.25, 0.35, 'bandpass', 500, 2300, 1.4, 0, 0.05); }, { trim: -2 }),
      [RUSH.full]: effect('skill', 0.55, (s) => { s.knock([420, 900], 0.08, 0.7); s.ring(660, 0.45, 0.2, 0.02, PLATE); s.ring(990, 0.4, 0.12, 0.09, PLATE); }, { trim: -3 }),
    },
  },
  {
    frame(r, _sim, p, _v, x, y) {
      armed(r, p, x, y); trace(r, p, x, y, RAM);
      // The horns are there while the rush lasts
      if (p.dash > 0 && p.spring > 1) r.glow.put(r.atlas.extra.ram!, x + Math.cos(p.face) * 46, y + Math.sin(p.face) * 46, p.face, 0.9, 0.9, RAM, 0.9);
    },
    forms: {
      [RUSH.gate](r, e, sim) {
        const cx = Math.cos(e.a), cy = Math.sin(e.a), way = SIEGE.long;
        r.emit({ tex: r.atlas.extra.ram!, x: e.x + cx * 40, y: e.y + cy * 40, vx: cx * way * 3, vy: cy * way * 3, rot: e.a, life: 0.34, size: 1.35, grow: 0.5, tint: 0xd8f0ff, glow: true, drag: 1.2 });
        r.emit({ tex: r.atlas.glow, x: e.x + cx * 40, y: e.y + cy * 40, vx: cx * way * 3, vy: cy * way * 3, life: 0.32, size: 2.6, tint: RAM, glow: true, drag: 1.2, alpha: 0.6 });
        for (const s of [-SIEGE.half, SIEGE.half]) r.emit({ tex: r.atlas.cut, x: e.x + cx * way * 0.55 - cy * s, y: e.y + cy * way * 0.55 + cx * s, rot: e.a, life: 0.32, size: 2.4, tint: RAM, glow: true, alpha: 0.7 });
        for (let i = 0; i < 8; i++) r.emit({ tex: r.atlas.gib[i % 3]!, x: e.x + cx * way * 0.9, y: e.y + cy * way * 0.9, vx: cx * 160 + rnd(-200, 200), vy: cy * 160 + rnd(-200, 200), vr: rnd(-14, 14), life: rnd(0.3, 0.6), size: 0.6, tint: 0x9a6a3c, drag: 4 });
        r.light(e.x + cx * 100, e.y + cy * 100, 600, RAM, 0.35);
        shake(r, sim, e, 9);
      },
    },
    formSounds: { [RUSH.gate]: effect('special', 1.3, (s) => { s.burst(0.2, 0.4, 'bandpass', 300, 1200, 1, 0, 0.1); s.driven(3.6, 0.95, (d) => { d.thump(120, 34, 0.45, 1.6, 0.1); d.burst(0.3, 1, 'lowpass', 2600, 140, 0.8, 0.1); }); s.knock([190, 430, 900], 0.28, 0.9, 0.11); s.grains(16, 0.6, 0.35, 350, 2200, 0.18, 5, 0.04); }, { room: 'far', trim: -1 }) },
  },
];

/** Plates that hang in the air around the knight, one for every two who have come */
function plates(r: Renderer, sim: Sim, p: Player, x: number, y: number, tint: number): void {
  const z = sim.zones.find((o) => o.kind === 'challenge' && o.owner === p.id);
  if (!z) return;
  const n = Math.ceil(Math.min(10, challengers(sim, p, z.r)) / 2), fade = Math.min(1, z.life * 2);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r.time * 1.3; r.things.put(r.atlas.extra.platelet!, x + Math.cos(a) * 33, y + Math.sin(a) * 33, a, 1, 1, tint, fade); }
}
const taunt: readonly LevelLook[] = [
  {},
  {
    forms: { [TAUNTED.bicker](r, e) { for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.extra.temper!, x: e.x + rnd(-8, 8), y: e.y - 16 + rnd(-6, 6), vx: rnd(-50, 50), vy: rnd(-90, -40), vr: 8, life: 0.45, size: rnd(0.6, 1), tint: i ? 0xffe27a : 0xff6a40, glow: true }); } },
    formSounds: { [TAUNTED.bicker]: effect('strike', 0.24, (s) => { s.growl(190, 130, 0.16, 0.4, [700, 1500], 0, 0.01); s.squelch(0.1, 0.5, 900, 0.05); }, { gate: 260, trim: -6 }) },
    // The horn, and somebody laughs
    sounds: { used: effect('special', 1.4, (s) => { for (const [f, at, len] of [[165, 0, 0.26], [247, 0.23, 0.6]] as const) for (const d of [0.995, 1.006]) s.tone('sine', f * d * 0.97, f * d, len, 0.36, at, { drop: 0.06, attack: 0.05, fm: [1, 2.6] }); for (let i = 0; i < 5; i++) s.growl(185 - i * 9, 150 - i * 8, 0.1, 0.6 - i * 0.07, [760, 1180, 2500], 0.62 + i * 0.13, 0.015); }, { room: 'far', trim: -1 }) },
  },
  {
    frame(r, sim, p) { drawDuel(r, sim, p); },
    forms: {
      [TAUNTED.duel](r, e, sim) { duels(r).set(e.player, { id: who(sim, e.x, e.y), until: r.time + e.n / 10 }); ring(r, e.x, e.y, GOLD, 1, -2.2, 0.35); r.emit({ tex: r.atlas.extra.gauntlet!, x: e.x, y: e.y - 60, vy: 90, vr: 5, life: 0.35, size: 1.7, grow: -1.4, drag: 1 }); },
      [TAUNTED.won](r, e) { duels(r).delete(e.player); ring(r, e.x, e.y, GOLD, 0.3, 4.2, 0.45); spray(r, e.x, e.y, 0, 3.14, 20, 380, GOLD, 0.45); r.light(e.x, e.y, 460, GOLD, 0.4); },
    },
    formSounds: {
      // One trumpet, and three when it is won
      [TAUNTED.duel]: effect('special', 0.9, (s) => { for (const [f, at] of [[392, 0.16], [523, 0.32]] as const) { s.tone('sawtooth', f * 0.985, f, 0.3, 0.16, at, { drop: 0.04, attack: 0.02 }); s.tone('sine', f, f, 0.34, 0.24, at, { attack: 0.02, fm: [1, 1.8] }); } }, { room: 'far', trim: -4 }),
      [TAUNTED.won]: effect('special', 1.1, (s) => { for (const [f, at] of [[523, 0], [659, 0.12], [784, 0.24]] as const) s.tone('sine', f, f, 0.6, 0.26, at, { attack: 0.02, fm: [1, 1.8] }); s.ring(1046, 0.7, 0.14, 0.24, PLATE); }, { room: 'far', trim: -3 }),
    },
  },
  {
    frame(r, sim, p, _v, x, y) { drawDuel(r, sim, p); plates(r, sim, p, x, y, 0xffffff); },
    // Plate after plate falls into place under the horn
    sounds: { used: effect('special', 1.4, (s) => { for (const [f, at, len] of [[147, 0, 0.3], [220, 0.26, 0.9]] as const) for (const d of [0.995, 1.006]) s.tone('sine', f * d * 0.97, f * d, len, 0.36, at, { drop: 0.06, attack: 0.05, fm: [1, 2.6] }); for (let i = 0; i < 6; i++) { s.knock([480 + i * 40, 1100 + i * 70], 0.07, 0.6, 0.3 + i * 0.1); s.ring(620 + i * 60, 0.25, 0.09, 0.3 + i * 0.1, PLATE); } }, { room: 'far', trim: -1 }) },
  },
  {
    frame(r, sim, p, _v, x, y) { drawDuel(r, sim, p); plates(r, sim, p, x, y, 0xffe0a0); },
    forms: {
      [TAUNTED.banner](r, e, sim) { ring(r, e.x, e.y, KING, 0.4, 9, 0.5); ring(r, e.x, e.y, GOLD, 0.3, 7, 0.4); r.light(e.x, e.y, 800, KING, 0.5); dust(r, e.x, e.y, 10, 50); shake(r, sim, e, 6); },
    },
    formSounds: { [TAUNTED.banner]: effect('special', 1.7, (s) => { s.driven(2, 0.7, (d) => d.thump(110, 40, 0.35, 1.3)); for (const [f, at] of [[196, 0.05], [294, 0.05], [392, 0.22], [494, 0.4], [587, 0.4]] as const) { s.tone('sawtooth', f * 0.985, f, 1.1 - at, 0.08, at, { drop: 0.05, attack: 0.04 }); s.tone('sine', f, f, 1.2 - at, 0.18, at, { attack: 0.04, fm: [1, 2] }); } }, { room: 'far', trim: -2 }) },
  },
];

// ── Pictures ─────────────────────────────────────────────────────

/** A lion in a leap, white, looks to the right */
function lion(g: Ctx): void {
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(-58, -4); g.quadraticCurveTo(-30, -22, 4, -18); g.quadraticCurveTo(20, -16, 22, 4); g.quadraticCurveTo(10, 18, -14, 12); g.quadraticCurveTo(-34, 14, -48, 26); g.lineTo(-62, 24); g.quadraticCurveTo(-52, 12, -58, -4); g.closePath(); g.fill();
  // The forelegs reach out, the tail flies behind
  for (const [x, y] of [[62, 24], [50, 32]] as const) { g.beginPath(); g.moveTo(8, 0); g.quadraticCurveTo(30, 20, x, y - 4); g.lineTo(x + 2, y + 4); g.quadraticCurveTo(24, 28, 2, 12); g.closePath(); g.fill(); }
  g.beginPath(); g.moveTo(-54, -4); g.quadraticCurveTo(-74, -10, -70, -28); g.lineWidth = 5; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.stroke();
  // The mane has points all around
  g.globalAlpha = 0.7; g.beginPath();
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, d = i % 2 ? 19 : 30; g.lineTo(26 + Math.cos(a) * d, -12 + Math.sin(a) * d); }
  g.closePath(); g.fill(); g.globalAlpha = 1;
  g.beginPath(); g.moveTo(18, -26); g.lineTo(38, -26); g.lineTo(54, -13); g.lineTo(38, -9); g.lineTo(50, 0); g.lineTo(34, 5); g.lineTo(18, -2); g.closePath(); g.fill();
  g.globalCompositeOperation = 'destination-out'; circle(g, 34, -18, 2.8, '#000'); g.globalCompositeOperation = 'source-over';
}

export const shields: LevelLooks = {
  textures: {
    disc: [34, 34, (g) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; path(g, [[Math.cos(a) * 12, Math.sin(a) * 12], [Math.cos(a + 0.25) * 16, Math.sin(a + 0.25) * 16], [Math.cos(a + 0.5) * 12, Math.sin(a + 0.5) * 12]], '#f4feff'); } circle(g, 0, 0, 12.5, '#dff4fb', 1.6); circle(g, 0, 0, 8, '#4a9db8', 1); circle(g, 0, 0, 3, '#f4feff', 1); }],
    flag: [28, 14, (g) => { path(g, [[12, -5], [-12, -4], [-6, 0], [-12, 4], [12, 5]], '#e8f1ff', '#2f5fd0', 1.6); }],
    lion: [160, 88, lion],
    lionLeft: [160, 88, (g) => { g.scale(-1, 1); lion(g); }],
    quill: [22, 8, (g) => { path(g, [[-10, -1.6], [10, 0], [-10, 1.6]], '#3a2c38'); path(g, [[2, -0.9], [10, 0], [2, 0.9]], '#fff3dc', '', 0); }],
    // One half of the iron maiden, seen from above, the flat side in the middle
    maidenHalf: [64, 34, (g) => { g.translate(0, 0); g.beginPath(); g.moveTo(-26, 1); g.quadraticCurveTo(-24, 15, 0, 15); g.quadraticCurveTo(24, 15, 26, 1); g.lineTo(20, 1); g.quadraticCurveTo(16, 8, 0, 8); g.quadraticCurveTo(-16, 8, -20, 1); g.closePath(); g.fillStyle = '#5a5470'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#1a1620'; g.stroke(); for (const x of [-13, 0, 13]) path(g, [[x - 2.4, 8], [x, 1], [x + 2.4, 8]], '#ff5a40', LINE, 0.8); for (const x of [-18, 0, 18]) circle(g, x, 11.5, 1.4, '#9a94a8'); }],
    gate: [122, 104, (g) => {
      for (let i = 0; i < 7; i++) rr(g, -56, -49 + i * 14, 112, 13.4, 2, i % 2 ? '#8a5630' : '#986238', LINE, 1.2);
      for (const x of [-42, 0, 42]) { rr(g, x - 4, -50, 8, 100, 1.5, '#59627b', LINE, 1.2); for (let i = 0; i < 7; i++) circle(g, x, -42 + i * 14, 1.7, '#c9d2de'); }
    }],
    // The shield behind the shield, seen from above
    spare: [16, 40, (g) => { rr(g, -4, -15, 7, 30, 2.4, '#ffb46a', LINE, 1.6); rr(g, -2, -11, 3, 22, 1, '#ffdcb0', '', 0); }],
    rampart: [40, 40, (g) => {
      rr(g, -16, -15, 32, 30, 3, '#5c6680', LINE, 1.6); rr(g, -14, -15, 28, 25, 2, '#a9b4cb', '', 0);
      for (const [x, y] of [[-14, -14], [4, -14], [-14, 1], [4, 1]] as const) { rr(g, x, y, 10, 9, 1.4, '#dbe2f0', LINE, 1.1); }
    }],
    // The head of a ram from above, with its horns, looks to the right
    ram: [76, 84, (g) => {
      g.strokeStyle = '#fff'; g.lineCap = 'round';
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(4, s * 10); g.bezierCurveTo(-4, s * 34, -34, s * 36, -30, s * 16); g.bezierCurveTo(-26, s * 6, -10, s * 14, -14, s * 24); g.lineWidth = 8; g.stroke(); }
      path(g, [[-10, -12], [10, -12], [32, -7], [36, 0], [32, 7], [10, 12], [-10, 12]], '#fff', '', 0);
    }],
    domino: [34, 34, (g) => { path(g, [[-8, -14], [2, -14], [13, 0], [2, 14], [-8, 14], [2, 0]], '#fff', '', 0); }],
    temper: [16, 16, (g) => { const at: [number, number][] = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28, d = i % 2 ? 2.8 : 7; at.push([Math.cos(a) * d, Math.sin(a) * d]); } path(g, at, '#fff', '', 0); }],
    // A glove of steel, its fist up
    gauntlet: [26, 30, (g) => { path(g, [[-9, 13], [-7, 3], [7, 3], [9, 13]], '#d9a62e'); rr(g, -8, -11, 16, 15, 4, '#dfe6f0', LINE, 1.4); for (const x of [-4, 0, 4]) { g.beginPath(); g.moveTo(x, -11); g.lineTo(x, -3); g.lineWidth = 1.2; g.strokeStyle = '#59627b'; g.stroke(); } rr(g, -9.5, -4, 8, 5, 2, '#c9d2de', LINE, 1); }],
    platelet: [16, 24, (g) => { path(g, [[-4, -10], [4, -8], [6, 0], [4, 8], [-4, 10], [-1, 0]], '#d5deea'); rr(g, -1, -5, 2.4, 10, 1, '#ffffff', '', 0); }],
    kingBanner: [60, 128, (g) => {
      rr(g, -2.5, -58, 5, 118, 2, '#7a4a2c', LINE, 1.4); rr(g, -24, -56, 48, 5, 2, '#d9a62e', LINE, 1.4); circle(g, 0, -59, 4.5, '#ffd45a', 1.4);
      path(g, [[-20, -51], [20, -51], [20, 4], [10, -6], [0, 8], [-10, -6], [-20, 4]], '#6a35b8', LINE, 1.6); path(g, [[-20, -51], [-13, -51], [-13, -1], [-20, 4]], '#8a55d8', '', 0);
      path(g, [[-11, -18], [-12, -34], [-5, -27], [0, -38], [5, -27], [12, -34], [11, -18]], '#ffd45a', LINE, 1.2);
    }],
  },
  weapons: { buckler, kite, spiked, tower },
  abilities: { bash, taunt },
  zones: {
    // The way the ram has cleared, a pale strip on the ground
    lane(r, z) {
      const fade = Math.min(1, z.life) * 0.5, size = z.r / 42;
      r.glow.put(r.atlas.glow, z.x, z.y, 0, size, size, RAM, 0.42 * fade);
      if (Math.random() < 0.06) r.emit({ x: z.x + rnd(-30, 30), y: z.y + rnd(-30, 30), vy: -40, life: 0.5, size: 0.2, tint: RAM, glow: true });
    },
    banner(r, z) {
      const fade = Math.min(1, z.life * 2), k = z.r / ZONES.banner.radius, sway = 0.03 * Math.sin(r.time * 2.4);
      r.hud.circle(z.x, z.y, z.r).stroke({ width: 3, color: KING, alpha: 0.4 * fade });
      r.glow.put(r.atlas.glow, z.x, z.y, 0, 5 * k, 5 * k, KING, 0.12 * fade);
      r.shadows.put(r.atlas.shadow, z.x + 5, z.y + 5, 0, 0.6);
      r.things.put(r.atlas.extra.kingBanner!, z.x, z.y - 50, sway, 1, 1, 0xffffff, fade);
    },
  },
};
