import { flight, AMBUSH_SECONDS, CLONE, weaponOf } from '../../sim/content';
import { rungOf } from '../../sim/rung';
import { opposes } from '../../sim/lab';
import type { Sim } from '../../sim/sim';
import { effect } from '../../voices';
import type { Unit } from '../../sim/units';
import { S, circle, eyes, rr, shade, type Ctx } from '../draw';
import { figure, partAngle, type Part } from '../figure';
import type { Renderer } from '../renderer';
import type { Look } from './types';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const RED = '#e0344a', STEEL = '#d5deea', DARK = '#14181d';

export function poly(g: Ctx, points: [number, number][], fill: string, lw = 1.2): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = lw; g.strokeStyle = DARK; g.lineJoin = 'round'; g.stroke();
}
/** A throwing star with curved points around the origin */
export function star(g: Ctx, points: number, out: number, inner: number, fill: string, hole: number): void {
  g.beginPath();
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2, next = ((i + 1) / points) * Math.PI * 2, mid = a + Math.PI / points;
    g.lineTo(Math.cos(a) * out, Math.sin(a) * out);
    g.lineTo(Math.cos(mid - 0.25) * inner, Math.sin(mid - 0.25) * inner);
    g.quadraticCurveTo(Math.cos(mid + 0.1) * inner, Math.sin(mid + 0.1) * inner, Math.cos(next) * out, Math.sin(next) * out);
  }
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.lineWidth = 1.2; g.strokeStyle = DARK; g.lineJoin = 'round'; g.stroke();
  circle(g, 0, 0, hole, '#2b313d', 1);
}
function kunaiArt(g: Ctx): void {
  g.strokeStyle = STEEL; g.lineWidth = 1.8; g.beginPath(); g.arc(-10, 0, 2.6, 0, 7); g.stroke();
  rr(g, -7.5, -1.6, 9, 3.2, 1, '#2b2f3a', DARK, 0.9);
  for (let i = 0; i < 3; i++) rr(g, -6.5 + i * 3, -1.6, 1.2, 3.2, 0.3, RED, '', 0);
  poly(g, [[1, -1.8], [5, -4.4], [13.5, 0], [5, 4.4], [1, 1.8]], STEEL, 1);
}
function axeArt(g: Ctx): void {
  rr(g, -11, -1.9, 20, 3.8, 1.4, '#7a4a26', DARK, 1);
  poly(g, [[3, -2], [2, -11], [8, -12.5], [13, -7], [12, -1], [7, -2]], '#c3ccd9');
  poly(g, [[4, 2], [8, 6], [10, 2]], '#8d97a8', 1);
}
const fumaArt = (g: Ctx, k: number) => {
  star(g, 4, 25 * k, 7 * k, '#aeb9c9', 4.6 * k);
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * 1.571); poly(g, [[5 * k, -1.4 * k], [19 * k, -0.3 * k], [5 * k, 1.6 * k]], '#eef3fb', 0.6); g.restore(); }
  g.strokeStyle = RED; g.lineWidth = 2 * k; g.beginPath(); g.arc(0, 0, 6.2 * k, 0, 7); g.stroke();
};

/** The two long ends of the headband, waving behind. The clone gets the same ones from figure(), or it would be told apart at once. */
function tails(r: Renderer, x: number, y: number, face: number, moving: boolean, alpha: number): void {
  const back = face + Math.PI, bx = x + Math.cos(back) * 7, by = y + Math.sin(back) * 7;
  for (const s of [-1, 1]) {
    const wave = Math.sin(r.time * (moving ? 17 : 4) + s * 1.7) * (moving ? 0.28 : 0.16);
    r.fxBatch.put(r.atlas.extra.ninjaTail!, bx, by, back + s * (moving ? 0.16 : 0.38) + wave, moving ? 1.15 : 0.8, 1, 0xffffff, alpha, 0, 0.5);
  }
}

/** What a figure with this weapon in hand consists of. It never changes. */
const figures = new Map<string, Part[]>();

/** Draws the clone like the player themselves: standing with the weapon in hand, ring and arrow */
export function clone(r: Renderer, u: Unit, x: number, y: number, sim: Sim): void {
  const p = sim.players[u.owner]!, A = r.atlas, color = r.colorOf(p), { id: w } = p.weapons[p.active], { id: other } = p.weapons[p.active ? 0 : 1], tier = rungOf(p.weapons[p.active]), second = rungOf(p.weapons[p.active ? 0 : 1]), key = `${p.char} ${w} ${tier} ${other} ${second}`;
  const c = Math.cos(u.face), s = Math.sin(u.face), at = (fx: number, fy: number) => [x + c * fx - s * fy, y + s * fx + c * fy] as const;
  let parts = figures.get(key);
  if (!parts) figures.set(key, (parts = figure(A, p.char, w, other, [tier, second])));
  for (const q of parts) r.fxBatch.put(q.tex, ...at(q.x, q.y), u.face + partAngle(q, r.time), q.sx, q.sy, !q.tinted ? 0xffffff : opposes(p) ? 0x6a5670 : color, 1, q.ax);
  r.fxBatch.put(A.extra.ninjaRing!, x, y, 0, 1, 1, color, 0.95);
  const [ax, ay] = at(33, 0);
  r.fxBatch.put(A.extra.ninjaArrow!, ax, ay, u.face, 1, 1, color, 0.9);
}

/** Two crossing cuts where a blade went in from behind */
export function stabEffect(r: Renderer, e: { x: number; y: number; a: number }): void {
  for (const side of [-0.8, 0.8]) r.emit({ tex: r.atlas.extra.ninjaCut!, x: e.x, y: e.y, rot: e.a + side, life: 0.24, size: 1.15, grow: 1.2, tint: side < 0 ? 0xffffff : 0xff3050, glow: true, drag: 0 });
  r.light(e.x, e.y, 210, 0xff4060, 0.14);
  for (let i = 0; i < 9; i++) { const a = e.a + rand(-0.4, 0.4), v = rand(150, 380); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.18, 0.35), size: rand(0.4, 0.8), tint: 0xd01028, stain: i < 3 }); }
}

/** A blade leaving the hand: only a glint, no flash, no smoke, no shell */
const glint = (r: Renderer, e: { x: number; y: number; a: number }) => r.emit({ tex: r.atlas.extra.ninjaCut!, x: e.x, y: e.y, rot: e.a + Math.PI / 2, life: 0.09, size: 0.45, tint: 0xcfe0ff, glow: true, drag: 0 });

/** A star or blade in the air: spinning, with a faint streak behind. age: from 0 to 1, it fades at the end of its range */
function flying(r: Renderer, name: string, x: number, y: number, a: number, rot: number, streak: number, tint: number, age = 0): void {
  const fade = Math.min(1, (1 - age) * 6);
  r.shadows.put(r.atlas.shadow, x + 5, y + 8, 0, 0.25, 0.25, 0xffffff, fade);
  r.glow.put(r.atlas.bullet, x, y, a, streak, 1.4, tint, 0.55 * fade, 1, 0.5);
  r.fxBatch.put(r.atlas.extra[name]!, x, y, rot, 1, 1, 0xffffff, fade);
  r.glow.put(r.atlas.extra[name]!, x, y, rot, 1, 1, tint, 0.3 * fade);
}
/** Every bullet needs its own angle, or all stars turn in step */
export const spin = (r: Renderer, x: number, y: number, speed: number) => r.time * speed + (x + y) * 0.01;

/** A bang of smoke, and stars flying out of it */
const BURST_SOUND = effect('blast', 0.85, (s) => {
  s.crack(0.6, 1800);
  s.driven(3.5, 0.9, (d) => { d.burst(0.22, 0.9, 'lowpass', 3000, 160, 0.8); d.thump(170, 58, 0.24, 1); });
  s.burst(0.6, 0.18, 'lowpass', 1100, 200, 0.7, 0.05, 0.04);
  for (let i = 0; i < 5; i++) { s.burst(0.09, 0.16, 'bandpass', 2300 + i * 350, 4400, 2.4, 0.03 + i * 0.035, 0.02); s.ring(2100 + i * 260, 0.16, 0.035, 0.03 + i * 0.035, [1, 2.76]); }
}, { room: 'far', trim: -4, gate: 60 });

export const ninja: Look = {
  // Slim and dark: a sword across the back, a hood with a slit for the eyes and a red band
  character: {
    build: [11, 12, 0],
    head: (g) => {
      g.save(); g.rotate(0.72); rr(g, -18, -2.4, 29, 4.8, 1.8, '#232838', DARK, 1.2); rr(g, -25, -1.8, 8, 3.6, 1, STEEL, DARK, 1); rr(g, -18, -3.6, 2.6, 7.2, 1, '#d9a83a', DARK, 0.9); g.restore();
      circle(g, -0.5, 0, 10, shade(g, 13, '#424a68', '#10121b'), 1.8);
      rr(g, 2.8, -6.8, 5.2, 13.6, 2.4, '#f0c29a', DARK, 1.1); eyes(g);
      rr(g, -2.6, -9.8, 3.8, 19.6, 1.8, RED, DARK, 0.9);
      rr(g, -2.2, -3.2, 3, 6.4, 0.8, STEEL, DARK, 0.7);
      circle(g, -8, 0, 2.6, RED, 0.9);
    },
  },
  weapons: {
    shuriken: (g) => { g.save(); g.translate(8, 0); star(g, 4, 9, 2.8, STEEL, 1.6); g.restore(); },
    kunai: (g) => { g.save(); g.translate(9, 0); kunaiArt(g); g.restore(); },
    axe: (g) => { g.save(); g.translate(12, 0); axeArt(g); g.restore(); },
    fuma: (g) => { g.save(); g.translate(14, 0); fumaArt(g, 0.58); g.restore(); },
  },
  textures: {
    ninjaStar: [24, 24, (g) => star(g, 4, 10.5, 3.2, STEEL, 1.8)],
    ninjaKunai: [30, 14, kunaiArt],
    ninjaAxe: [30, 30, (g) => axeArt(g)],
    ninjaFuma: [56, 56, (g) => fumaArt(g, 1)],
    // Pointing right from its knot at the left edge
    ninjaTail: [22, 8, (g) => { g.translate(-11, 0); poly(g, [[0, -1.8], [13, -2.8], [21, -1], [17, 0.4], [21, 2.6], [12, 2], [0, 1.6]], RED, 0.9); }],
    ninjaRing: [58, 58, (g) => { for (const [lw, color] of [[4.4, 'rgba(0,0,0,.45)'], [3, '#fff']] as const) { g.lineWidth = lw; g.strokeStyle = color; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.stroke(); } }],
    ninjaArrow: [10, 12, (g) => { g.beginPath(); g.moveTo(4, 0); g.lineTo(-3, -5); g.lineTo(-3, 5); g.closePath(); g.fillStyle = '#fff'; g.fill(); }],
    ninjaCut: [60, 8, (g) => { g.beginPath(); g.moveTo(-28, 0); g.quadraticCurveTo(0, -3.6, 28, 0); g.quadraticCurveTo(0, 2, -28, 0); g.fillStyle = '#fff'; g.fill(); }],
  },
  units: { decoy: clone, double: clone },
  shots: { shuriken: glint, kunai: glint, axe: glint, fuma: glint },
  weaponSounds: {
    // A thin swish with a ring of steel
    shuriken: { shot: effect('gun', 0.22, (s) => { s.burst(0.13, 0.5, 'bandpass', 1900, 4600, 2, 0, 0.035); s.ring(2650, 0.2, 0.07, 0.01, [1, 1.51, 2.76]); }, { trim: -7 }) },
    kunai: { shot: effect('gun', 0.24, (s) => { for (let i = 0; i < 3; i++) s.burst(0.11, 0.42, 'bandpass', 1300 + i * 350, 3600, 2, i * 0.024, 0.03); s.ring(1900, 0.18, 0.06, 0.02, [1, 2.76]); s.thump(170, 90, 0.06, 0.2); }, { trim: -5 }) },
    // Heavy: three slow turns through the air
    axe: { shot: effect('gun', 0.52, (s) => { for (let i = 0; i < 3; i++) s.burst(0.17, 0.6 - i * 0.15, 'bandpass', 320, 950, 1.8, i * 0.14, 0.06); s.thump(150, 75, 0.12, 0.35); }, { trim: -4 }) },
    // As big as a cartwheel, it hums while it turns
    fuma: { shot: effect('gun', 0.85, (s) => { for (let i = 0; i < 8; i++) s.burst(0.13, 0.5 - i * 0.045, 'bandpass', 600, 2100, 2.2, i * 0.09, 0.05); s.tone('triangle', 196, 247, 0.75, 0.1, 0, { attack: 0.1, fm: [0.056, 0.05] }); s.ring(1450, 0.5, 0.05); }, { trim: -3, room: 'near' }) },
  },
  bullets: {
    shuriken: (r, x, y, a, age) => flying(r, 'ninjaStar', x, y, a, spin(r, x, y, 30), 0.8, 0xbcd4ff, age),
    kunai: (r, x, y, a, age) => flying(r, 'ninjaKunai', x, y, a, a, 1, 0xbcd4ff, age),
    axe: (r, x, y, a, age) => flying(r, 'ninjaAxe', x, y, a, spin(r, x, y, 17), 0.9, 0xffc890, age),
    fuma(r, x, y, a) {
      const rot = spin(r, x, y, 21);
      flying(r, 'ninjaFuma', x, y, a, rot, 1.5, 0xff7080);
      r.glow.put(r.atlas.extra.ninjaFuma!, x, y, rot - 0.45, 1, 1, 0xbcd4ff, 0.22);
      r.glow.put(r.atlas.ring, x, y, 0, 0.5, 0.5, 0xbcd4ff, 0.3);
    },
  },
  abilities: {
    // Black leaves whirl where somebody just stood
    vanish(r, e) {
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.28, size: 0.7, grow: -2, tint: 0xb9a8ff, glow: true });
      for (let i = 0; i < 14; i++) {
        const a = rand(0, 6.28), v = rand(70, 210);
        r.emit({ tex: r.atlas.feather, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-12, 12), life: rand(0.4, 0.8), size: rand(0.6, 1), tint: i % 3 ? 0x2a2440 : 0xe0344a, drag: 3.5 });
      }
    },
    clone(r, e, p) {
      // The swap: a flash at both places. A new clone: a ring of seals around it.
      if (e.strength) {
        r.jump(e, p);
        r.puff(e.x, e.y);
        r.puff(p.x, p.y);
        return;
      }
      r.puff(e.x, e.y);
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: 0.2, grow: 4, tint: 0xa890ff, glow: true });
      r.light(e.x, e.y, 320, 0x9a80ff, 0.3);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.28;
        r.emit({ tex: r.atlas.extra.ninjaCut!, x: e.x + Math.cos(a) * 30, y: e.y + Math.sin(a) * 30, rot: a, life: 0.35, size: 0.35, tint: 0xc8b8ff, glow: true, drag: 0 });
      }
    },
  },
  sounds: {
    vanish: effect('skill', 0.7, (s) => {
      s.thump(210, 85, 0.12, 0.6); s.burst(0.6, 0.6, 'lowpass', 2300, 220, 0.8, 0, 0.012); s.burst(0.4, 0.12, 'bandpass', 3600, 1500, 0.8, 0.03, 0.05);
      s.tone('sine', 520, 150, 0.45, 0.12, 0.02, { fm: [1.41, 0.8] });
    }, { room: 'near' }),
    clone: effect('skill', 0.5, (s) => {
      s.thump(190, 90, 0.1, 0.5); s.burst(0.35, 0.5, 'lowpass', 1700, 250, 0.8, 0, 0.012);
      for (let i = 0; i < 3; i++) s.tone('sine', 440 * 1.2 ** i, 440 * 1.2 ** i, 0.24, 0.18, 0.04 + i * 0.06, { attack: 0.006, fm: [3.93, 0.5] });
    }, {
      trim: -2,
      // The swap: there and here at the same moment
      again: effect('skill', 0.36, (s) => {
        s.burst(0.13, 0.5, 'bandpass', 700, 3300, 2, 0, 0.1); s.burst(0.16, 0.4, 'bandpass', 2900, 600, 1.6, 0.13);
        s.thump(380, 110, 0.13, 0.6, 0.12); s.tone('sine', 300, 900, 0.13, 0.2, 0, { attack: 0.05, fm: [1.41, 0.8] });
      }),
    }),
  },
  // As wide as it hurts
  broken: {
    decoy: burst,
    double: burst,
  },
  brokenSounds: { decoy: BURST_SOUND, double: BURST_SOUND },
  frame(r, sim, p, v, x, y) {
    const hidden = p.vanish > 0;
    tails(r, x, y, p.face, p.moving, v.root.alpha);
    // The giant shuriken is gone from the hand while it flies
    let away = false;
    if (p.weapons[p.active].id === 'fuma') for (let i = 0; i < sim.bn && !away; i++) away = sim.bowner[i] === p.id && sim.bmax[i] === Math.fround(flight(weaponOf(p.weapons[p.active])));
    if (away) v.weapon.visible = false;
    if (hidden && r.isOwn(p) && Math.random() < 0.2) r.emit({ tex: r.atlas.smoke, x: x + rand(-10, 10), y: y + rand(-10, 10), life: 0.5, size: 0.35, grow: 0.8, alpha: 0.3, tint: 0x6a5c9a });
    // Ready to strike: the blade flashes
    if (p.ambush > 0) {
      const fade = Math.min(1, (p.ambush / AMBUSH_SECONDS) * 2.5), long = v.weapon.scale.x * S * 28, turn = v.root.rotation, c = Math.cos(turn), s = Math.sin(turn);
      const wx = v.weapon.x + Math.cos(v.weapon.rotation) * long, wy = v.weapon.y + Math.sin(v.weapon.rotation) * long;
      r.glow.put(r.atlas.extra.ninjaCut!, x + wx * c - wy * s, y + wx * s + wy * c, turn + v.weapon.rotation, 0.7, 1.6, 0xffffff, fade * (0.6 + 0.4 * Math.sin(r.time * 22)));
    }
  },
};

function burst(r: Renderer, e: { x: number; y: number }): void {
  const k = CLONE.radius / 57;
  r.shake = Math.min(20, r.shake + 8);
  r.light(e.x, e.y, CLONE.radius * 5, 0x9a80ff, 0.35);
  r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: k * 0.3, grow: k * 2.8, tint: 0x9c7cff, glow: true, alpha: 0.85 });
  r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.16, size: 1.4, tint: 0xc8b8ff, glow: true, alpha: 0.7 });
  r.puff(e.x, e.y);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.28;
    r.emit({ tex: r.atlas.extra.ninjaStar!, x: e.x, y: e.y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, vr: 26, life: 0.34, size: 0.9, drag: 4 });
  }
}
