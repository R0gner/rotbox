/** Bat, sledgehammer, chainsaw, ram, shockwave, dash and grenade. The rules are in src/sim/levels/heavy.ts. */
import { ZONES } from '../../sim/content';
import { opposes } from '../../sim/lab';
import { BALL, BAT, COOKED, CRACK, DASHED, FAULT, GRENADE, HOMER, HUG, MELON, METEORS, RAMMED, SAW, SHOCK, SLEDGE, SMALL, WALTZ, heat, racing, slips, waltzing, windup } from '../../sim/levels/heavy';
import type { FormEvent, Grenade, Player, Sim } from '../../sim/sim';
import type { Forked } from '../../sim/rung';
import type { Unit } from '../../sim/units';
import { effect, type Effect } from '../../voices';
import { circle, rr, shade, type Ctx } from '../draw';
import { figure, partAngle, type Part } from '../figure';
import { memory } from '../memory';
import type { Renderer } from '../renderer';
import type { LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LINE = 'rgba(8,8,12,.85)';
const SUN = 0xffeeb0, LAVA = 0xff7a2a, RED = 0xff3a34, STEAM = 0xe8f4ff, HORN = 0xffd070, WAVE = 0x7ad0ff, AMBER = 0xffb84a, GHOST = 0x6ab8ff, GOLD = 0xffd45a, DUST = 0xa8997f;

const slotOf = (p: Player, id: string): 0 | 1 => (p.weapons[0].id === id ? 0 : 1);
const quake = (r: Renderer, sim: Sim, e: FormEvent, n: number) => { const p = sim.players[e.player]; r.shake = Math.min(14, r.shake + (p && r.isOwn(p) ? n : n / 2)); };
/** Small sparks into a direction. They never cover who stands there. */
function sparks(r: Renderer, x: number, y: number, a: number, wide: number, n: number, fast: number, tint: number, size = 0.34): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-wide, wide), v = rnd(fast * 0.35, fast); r.emit({ x, y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rnd(0.14, 0.34), size: rnd(size * 0.5, size), tint, glow: true, drag: 5 }); }
}
function dust(r: Renderer, x: number, y: number, n: number, far: number, tint = DUST, alpha = 0.4): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.smoke, x: x + Math.cos(a) * far * 0.3, y: y + Math.sin(a) * far * 0.3, vx: Math.cos(a) * far * 2, vy: Math.sin(a) * far * 2, life: rnd(0.3, 0.6), size: 0.32, grow: 1, alpha, tint }); }
}
function stones(r: Renderer, x: number, y: number, n: number, fast: number, tint = 0x6a6258): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(fast * 0.3, fast); r.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.25, 0.5), size: rnd(0.3, 0.7), tint, drag: 4.5 }); }
}
/** A thin circle that grows to a radius */
const ring = (r: Renderer, x: number, y: number, to: number, tint: number, life = 0.32, alpha = 0.7, from = 0.2) => r.emit({ tex: r.atlas.ring, x, y, life, size: (to / 45) * from, grow: ((to / 45) * (1 - from)) / life, tint, glow: true, drag: 0, alpha });
/** A line of light from one place to another */
function streak(r: Renderer, x: number, y: number, a: number, long: number, tint: number, life = 0.2, wide = 1): void {
  for (let i = 0; i < 4; i++) r.emit({ tex: r.atlas.cut, x: x + Math.cos(a) * long * ((i + 0.5) / 4), y: y + Math.sin(a) * long * ((i + 0.5) / 4), rot: a, life, size: wide * Math.max(0.5, long / 150), tint, glow: true, alpha: 0.7 });
}
type Weapon = readonly (LevelLook & Forked<Omit<LevelLook, 'art'>>)[];
function path(g: Ctx, points: readonly (readonly [number, number])[], fill: string, line = LINE, width = 1.3): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath(); g.fillStyle = fill; g.fill();
  if (width) { g.lineWidth = width; g.strokeStyle = line; g.stroke(); }
}

// ── Bat ──────────────────────────────────────────────────────────

function club(g: Ctx, wood: string | CanvasGradient, edge = '#1a1009', thick = 1): void {
  g.beginPath(); g.moveTo(0, -1.9); g.lineTo(18, -2.8 * thick); g.lineTo(42, -4.8 * thick); g.quadraticCurveTo(50, 0, 42, 4.8 * thick); g.lineTo(18, 2.8 * thick); g.lineTo(0, 1.9); g.closePath();
  g.fillStyle = wood; g.fill(); g.lineWidth = 1.5; g.strokeStyle = edge; g.stroke();
}
/** Ready for the special swing of this level: a glint that runs up the bat, and a bow ahead */
function twitch(r: Renderer, p: Player, x: number, y: number, tint: number, level: 3 | 4): void {
  if (!windup(p, slotOf(p, 'bat'), level)) return;
  const run = (r.time * 2) % 1, a = p.face + 0.9 + 0.12 * Math.sin(r.time * 30), d = 22 + run * 26;
  r.glow.put(r.atlas.glow, x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0.26, 0.26, tint, 0.9 * Math.sin(run * Math.PI));
  r.hud.moveTo(x + Math.cos(p.face - 0.5) * (30 + level * 4), y + Math.sin(p.face - 0.5) * (30 + level * 4)).arc(x, y, 30 + level * 4, p.face - 0.5, p.face + 0.5).stroke({ width: 3, color: tint, alpha: 0.75 });
}
/** Wood on bone: a few splinters of light at everybody it met */
function crack(r: Renderer, p: Player, marks: readonly { x: number; y: number }[], tint: number, big: boolean): void {
  for (const m of marks.slice(0, 8)) {
    for (let i = 0; i < 6; i++) { const a = p.face + (i / 6) * Math.PI * 2 + rnd(-0.2, 0.2); r.emit({ tex: r.atlas.cut, x: m.x + Math.cos(a) * 14, y: m.y + Math.sin(a) * 14, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, rot: a, life: big ? 0.2 : 0.12, size: big ? 0.4 : 0.24, tint, glow: true, drag: 9 }); }
    if (big) ring(r, m.x, m.y, 40, tint, 0.2);
  }
}
/** Each jump of the ball is a note higher than the one before */
const NOTES = [523, 659, 784, 988, 1175] as const;
const homer = (loud: number): Effect => effect('heavy', 0.6, (s) => {
  s.crack(0.6, 1500, 0, 0.014); s.knock([310, 640, 1290, 2100], 0.2, 1.3);
  s.driven(3, 0.9, (d) => { d.thump(170, 52, 0.25, 1.2); d.burst(0.09, 0.8, 'lowpass', 2200, 240, 0.8); });
}, { room: 'far', trim: loud });
const bat: Weapon = [
  {},
  {
    // White tape on the grip, a dark band and a dent
    art: (g) => { club(g, '#b9773a', '#1a1009', 1.08); rr(g, -2, -2.8, 15, 5.6, 1.5, '#e9e4d6'); for (const x of [2, 6, 10]) rr(g, x, -2.6, 1.2, 5.2, 0, '#9c9484', '', 0); rr(g, 24, -3.7, 3, 7.4, 0.6, '#5d2f18', '', 0); circle(g, 38, 2.2, 2, '#7a4420'); },
    // The black ball that everybody knows
    gear: (g) => { circle(g, 19, 0, 4.8, '#1b1d26', 1.1); circle(g, 19, 0, 2.3, '#ffffff', 0); circle(g, 19, -0.8, 0.7, '#1b1d26', 0); circle(g, 19, 0.8, 0.8, '#1b1d26', 0); },
    strike(r, p, marks) { crack(r, p, marks, 0xffe0a0, false); },
    forms: { [BAT.clash](r, e) { sparks(r, e.x, e.y, e.a, 0.9, 5, 260, 0xffe0a0); dust(r, e.x, e.y, 2, 24); } },
    formSounds: { [BAT.clash]: effect('strike', 0.24, (s) => { s.knock([230, 480, 910], 0.1, 0.9); s.thump(150, 70, 0.1, 0.7); s.squelch(0.1, 0.2, 700, 0.02); }, { gate: 60, trim: -3 }) },
    or: {
      // Two teeth it has kept
      gear: (g) => { for (const s of [-1, 1]) path(g, [[15, s * 2], [14.5, s * 7.4], [16.6, s * 9.6], [18.6, s * 8], [20.6, s * 9.6], [22.7, s * 7.4], [22, s * 2]], '#ffffff', '#4a5568', 1.1); },
      forms: {
        // A tooth flies off, and two small stars
        [BAT.tooth](r, e) {
          for (let i = 0; i < 2; i++) { const a = e.a + rnd(-0.9, 0.9), v = rnd(130, 260); r.emit({ tex: r.atlas.extra.tooth!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, vr: rnd(-14, 14), life: rnd(0.45, 0.7), size: rnd(0.8, 1.05), drag: 3 }); }
          sparks(r, e.x, e.y, e.a, 1.2, 4, 220, 0xffffff, 0.3);
        },
      },
      // Something small and hard lands on the ground, twice
      formSounds: { [BAT.tooth]: effect('strike', 0.4, (s) => { s.crack(0.3, 2600, 0, 0.004); s.knock([1450, 2900], 0.05, 0.6, 0.02); s.knock([1720, 3400], 0.04, 0.35, 0.16); }, { gate: 70, trim: -3 }) },
    },
  },
  {
    // Nails all around the end
    art: (g) => { for (const [x, s] of [[27, -1], [33, 1], [38, -1], [43, 1], [31, -1], [45, -1], [29, 1], [38, 1]] as const) path(g, [[x - 1.5, s * 3], [x + 0.5, s * 10.5], [x + 1.6, s * 3]], '#dfe6ee', LINE, 1); club(g, '#8f5128', '#1a1009', 1.15); rr(g, -2, -2.8, 14, 5.6, 1.5, '#c8342c'); for (const x of [30, 36, 42]) circle(g, x, (x % 4) - 1, 1.3, '#dfe6ee', 0.7); },
    // A ball with red stitches that has stayed in it
    gear: (g) => { circle(g, 45, 0, 5.8, '#fdfaf0', 1.2); g.strokeStyle = '#d8332a'; g.lineWidth = 1.1; for (const s of [-1, 1]) { g.beginPath(); g.arc(45 + s * 6.4, 0, 4.6, s < 0 ? -0.8 : Math.PI - 0.8, s < 0 ? 0.8 : Math.PI + 0.8); g.stroke(); } },
    frame(r, _sim, p, _v, x, y) { twitch(r, p, x, y, 0xffb060, 3); },
    special: { [HOMER]: { strike(r, p, marks) { crack(r, p, marks, 0xffb060, true); r.shake = Math.min(10, r.shake + 4); } } },
    forms: { [BAT.fly](r, e) { streak(r, e.x, e.y, e.a, 200, 0xffb060, 0.3); dust(r, e.x, e.y, 5, 40); } },
    // Whoever flies away whistles, higher and higher
    formSounds: { [BAT.fly]: effect('skill', 0.75, (s) => { s.tone('sine', 520, 1900, 0.62, 0.35, 0.05, { attack: 0.08 }); s.tone('sine', 530, 1950, 0.6, 0.12, 0.06, { attack: 0.1, fm: [0.01, 3] }); s.burst(0.5, 0.12, 'bandpass', 900, 2600, 2, 0.05, 0.1); }, { trim: -3, gate: 200 }) },
    modes: { [HOMER]: { swing: effect('swing', 0.36, (s) => { s.burst(0.32, 0.7, 'bandpass', 220, 1300, 1.4, 0, 0.1); }, { trim: 3 }), strike: homer(1) } },
    or: {
      // Arrows ahead, one behind the other
      gear: (g) => { for (const x of [27, 33.5, 40]) path(g, [[x, -5.6], [x + 5, 0], [x, 5.6], [x + 3.4, 5.6], [x + 8.4, 0], [x + 3.4, -5.6]], '#ff9a2e', '#4a1f08', 0.9); },
      forms: {
        // The more it has hit, the more lines run around whoever swings
        [BAT.rush](r, e) {
          const n = Math.min(5, e.n + 1);
          for (let i = 0; i < n; i++) { const a = e.a + (i / n) * Math.PI * 2, x = e.x + Math.cos(a) * 25, y = e.y + Math.sin(a) * 25; r.emit({ tex: r.atlas.cut, x, y, vx: -Math.sin(a) * 210, vy: Math.cos(a) * 210, rot: a + Math.PI / 2, life: 0.18, size: 0.42, tint: 0xffa03a, glow: true, drag: 4 }); }
        },
      },
      // The next one is already on its way
      formSounds: { [BAT.rush]: effect('swing', 0.24, (s) => { s.burst(0.17, 0.4, 'bandpass', 700, 2900, 1.6, 0, 0.06); s.tone('triangle', 420, 880, 0.14, 0.18, 0.01, { attack: 0.03 }); }, { gate: 90, trim: -4 }) },
    },
  },
  {
    // White and glowing, with wings on its knob
    art: (g) => {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) path(g, [[-3 + i * 2.4, s * 2], [-11 + i * 2, s * (12 - i * 2.4)], [2 + i * 2.2, s * 3]], i % 2 ? '#ffffff' : '#ffe9a0', '#7a5a14', 0.9);
      club(g, shade(g, 60, '#ffffff', '#fff0b4'), '#8a6a1c', 1.2); rr(g, -2, -2.8, 13, 5.6, 1.5, '#ffc83c'); rr(g, 24, -3.8, 2.4, 7.6, 0.6, '#ffc83c', '', 0); rr(g, 28, -4.2, 1.6, 8.4, 0.6, '#ffc83c', '', 0);
    },
    trail: { tint: SUN, alpha: 0.95 },
    frame(r, _sim, p, _v, x, y) { twitch(r, p, x, y, SUN, 4); },
    strike(r, p, marks) { crack(r, p, marks, SUN, false); },
    special: { [BALL]: { strike(r, p, marks) { crack(r, p, marks, SUN, true); r.shake = Math.min(12, r.shake + 6); } } },
    forms: Object.fromEntries(NOTES.map((_, i) => [BAT.ball + 1 + i, (r: Renderer, e: FormEvent) => {
      const long = e.n * 2, size = 0.26 + 0.05 * i, tx = e.x + Math.cos(e.a) * long, ty = e.y + Math.sin(e.a) * long;
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, vx: Math.cos(e.a) * long * 10, vy: Math.sin(e.a) * long * 10, life: 0.1, size: size * 2, tint: SUN, glow: true, drag: 0 });
      r.emit({ tex: r.atlas.dot, x: e.x, y: e.y, vx: Math.cos(e.a) * long * 10, vy: Math.sin(e.a) * long * 10, life: 0.1, size: 1.3 + 0.15 * i, tint: 0xffffff, drag: 0 });
      streak(r, e.x, e.y, e.a, long, SUN, 0.24, 0.8);
      ring(r, tx, ty, 26 + i * 7, SUN, 0.26);
      r.light(tx, ty, 160 + 30 * i, SUN, 0.2);
    }])),
    formSounds: Object.fromEntries(NOTES.map((f, i) => [BAT.ball + 1 + i, effect('skill', 0.5, (s) => { s.crack(0.25, 2200); s.knock([f / 2, f, f * 2], 0.12, 0.5); s.ring(f, 0.45, 0.22, 0, [1, 2, 3.01]); }, { trim: -4 + i * 0.6 })])),
    modes: {
      // The horn of a stadium, very short
      [BALL]: { strike: effect('heavy', 0.75, (s) => {
        s.crack(0.6, 1700, 0, 0.014); s.knock([310, 640, 1290, 2100], 0.2, 1.1); s.driven(3, 0.8, (d) => d.thump(170, 52, 0.25, 1.2));
        s.driven(2.4, 0.5, (d) => { for (const f of [233, 294, 349]) d.tone('sawtooth', f, f, 0.55, 0.28, 0.08, { attack: 0.03 }); });
      }, { room: 'far', trim: 2 }) },
    },
  },
];

// ── Sledgehammer ─────────────────────────────────────────────────

const shaft = (g: Ctx, wood: string, tape: string) => { rr(g, -4, -2, 62, 4, 1.5, wood); rr(g, -4, -2.6, 12, 5.2, 1.5, tape); };
/** A crack in the ground for as long as it trips somebody */
interface Split { x: number; y: number; a: number; since: number }
const cracks = memory<Split[]>(), splitsOf = (r: Renderer): Split[] => cracks(r).get(0) ?? [];
function gash(r: Renderer, x: number, y: number, a: number): void {
  cracks(r).set(0, [...splitsOf(r).filter((c) => r.time - c.since <= CRACK.seconds), { x, y, a, since: r.time }]);
  for (let i = 0; i < 6; i++) { const d = (i / 6) * CRACK.long; dust(r, x + Math.cos(a) * d, y + Math.sin(a) * d, 1, 20); }
  stones(r, x + Math.cos(a) * 60, y + Math.sin(a) * 60, 6, 170);
}
const gashes = memory<number>();
/** Once a frame, however many carry a hammer */
function drawSplits(r: Renderer): void {
  if (gashes(r).get(0) === r.time) return;
  gashes(r).set(0, r.time);
  for (const c of splitsOf(r)) {
    const k = r.time - c.since, fade = Math.min(1, (CRACK.seconds - k) * 2.5), grow = Math.min(1, k * 9 + 0.2);
    if (k < 0 || fade <= 0) continue;
    const mid = (CRACK.long / 2) * grow;
    r.shadows.put(r.atlas.extra.groundCrack!, c.x + Math.cos(c.a) * mid, c.y + Math.sin(c.a) * mid, c.a, grow, 1, 0xffffff, fade);
  }
}
const pound = (r: Renderer, p: Player, x: number, y: number, tint: number, n: number) => {
  const m = { x: x + Math.cos(p.face) * 88, y: y + Math.sin(p.face) * 88 };
  dust(r, m.x, m.y, 7, 46); stones(r, m.x, m.y, 7, 240); sparks(r, m.x, m.y, 0, 3.14, n, 300, tint);
};
const sledge: Weapon = [
  {},
  {
    // A head with four edges, made to split stone
    art: (g) => shaft(g, '#6f4526', '#d8a53a'),
    extra: 'headWedge',
    // The board that stands in front of every hole in the road
    gear: (g) => { rr(g, 9, -5, 13, 10, 1.4, '#ffc83c', '#2a2006', 1.1); for (const x of [10.6, 14.8, 19]) path(g, [[x, 4.4], [x + 2.6, -4.4], [x + 4.6, -4.4], [x + 2, 4.4]].map(([a, b]) => [Math.min(21.4, a!), b!] as const), '#23252e', '', 0); },
    strike(r, p, _m, hits, x, y) { pound(r, p, x, y, 0xffd9a0, hits ? 5 : 2); },
    frame(r) { drawSplits(r); },
    forms: { [SLEDGE.crack](r, e) { gash(r, e.x, e.y, e.a); } },
    formSounds: { [SLEDGE.crack]: effect('strike', 0.5, (s) => { s.crack(0.5, 900, 0.03, 0.02); s.grains(12, 0.34, 0.3, 350, 1500, 0.03, 3); s.burst(0.3, 0.3, 'bandpass', 700, 220, 1.4, 0.03, 0.03); }, { trim: -4, gate: 80 }) },
    or: {
      // A ball on its tee, and the flag of the hole
      gear: (g) => { path(g, [[13, 2], [16, 2], [15, 7], [14, 7]], '#ff5a3c', LINE, 0.8); circle(g, 14.5, -5.4, 4.4, '#ffffff', 1.1); for (const [x, y] of [[13.4, -6.6], [15.8, -6.2], [14.4, -4]] as const) circle(g, x, y, 0.7, '#a8b4c4', 0); },
      bullet(r, b) {
        // A lump of the road, rolling, with a streak of light and dust behind it
        r.glow.put(r.atlas.bullet, b.x - Math.cos(b.a) * 18, b.y - Math.sin(b.a) * 18, b.a, 2.6, 2.4, 0xffc070, 0.75 * (1 - b.k * 0.5));
        r.things.put(r.atlas.extra.rock!, b.x, b.y, b.a + b.k * 14, 1, 1);
        if (b.i % 2 === 0) r.emit({ tex: r.atlas.smoke, x: b.x - Math.cos(b.a) * 12, y: b.y - Math.sin(b.a) * 12, life: 0.3, size: 0.2, grow: 0.8, tint: DUST, alpha: 0.35 });
      },
      // Where it breaks out of the ground
      forms: { [SLEDGE.tee](r, e) { stones(r, e.x, e.y, 5, 200); dust(r, e.x, e.y, 3, 26); } },
      // A dry knock, and off it goes
      sounds: { swing: effect('swing', 0.6, (s) => { s.burst(0.24, 0.6, 'bandpass', 180, 900, 1.2, 0, 0.09); s.knock([620, 1240, 2300], 0.09, 1.1, 0.1); s.burst(0.36, 0.3, 'bandpass', 1500, 500, 1.6, 0.13, 0.03); }, { trim: 1 }) },
    },
  },
  {
    // Heavier, and hot at both faces
    art: (g) => { shaft(g, '#3d3f4c', '#20222c'); for (const x of [14, 26, 38]) rr(g, x, -2.6, 2.4, 5.2, 0.6, '#8a93a6', '', 0); },
    extra: 'headAnvil',
    trail: { tint: 0xffb070, alpha: 0.7 },
    // The jaws of a nutcracker, and the nut
    gear: (g) => { for (const s of [-1, 1]) path(g, [[24, s * 2.4], [25, s * 8.6], [30, s * 10.4], [36, s * 7.4], [36.5, s * 5], [31, s * 6.4], [28, s * 2.4]], '#dfe6ee', '#1c2632', 1.1); circle(g, 33.4, 0, 4, '#b9773a', 1.1); g.strokeStyle = '#5d2f18'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(30, 0); g.lineTo(37, 0); g.stroke(); },
    forms: {
      // Both jaws close on the one it is for, and the shell flies
      [SLEDGE.nut](r, e) {
        for (const s of [-1, 1]) r.emit({ tex: r.atlas.slash, x: e.x - Math.sin(e.a) * s * 26, y: e.y + Math.cos(e.a) * s * 26, vx: Math.sin(e.a) * s * 150, vy: -Math.cos(e.a) * s * 150, rot: e.a, life: 0.16, size: 0.42, tint: 0xffe0b0, glow: true, drag: 3 });
        ring(r, e.x, e.y, 34, 0xffa040, 0.18); stones(r, e.x, e.y, 6, 330, 0xb9773a); sparks(r, e.x, e.y, e.a, 1.5, 8, 420, 0xffc060, 0.42);
      },
    },
    // A shell that gives way
    formSounds: { [SLEDGE.nut]: effect('strike', 0.45, (s) => { s.crack(0.7, 1900, 0, 0.012); s.knock([420, 980, 1830], 0.07, 1); s.grains(9, 0.2, 0.5, 900, 3200, 0.02, 3); s.thump(150, 60, 0.14, 0.8); }, { room: 'near', trim: 0, gate: 90 }) },
    or: {
      // A slice of melon
      gear: (g) => { g.beginPath(); g.arc(30, 3, 8.6, 0, Math.PI); g.closePath(); g.fillStyle = '#3fae4a'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#0f3316'; g.stroke(); g.beginPath(); g.arc(30, 3, 6.4, 0, Math.PI); g.closePath(); g.fillStyle = '#ff4a50'; g.fill(); for (const [x, y] of [[27, 5], [30, 7], [33, 5]] as const) circle(g, x, y, 0.8, '#23252e', 0); },
      forms: {
        // Red all around, as far as it reaches
        [SLEDGE.splat](r, e) {
          ring(r, e.x, e.y, MELON.r, 0xff5a50, 0.18, 0.22);
          for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + rnd(-0.2, 0.2), v = rnd(180, 420); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.25, 0.45), size: rnd(0.5, 1.1), tint: i % 3 ? 0xe23a3a : 0x8f1414, drag: 4.5, stain: i % 4 === 0 }); }
          r.blood(e.x, e.y, rnd(0, 6.28), 3, 260, 0xa01212);
        },
      },
      // Wet, wide and quite soft
      formSounds: { [SLEDGE.splat]: effect('strike', 0.5, (s) => { s.thump(120, 46, 0.2, 1); s.squelch(0.3, 0.9, 520, 0.01); s.grains(10, 0.28, 0.4, 300, 1300, 0.05, 2.5); }, { gate: 60, trim: -1 }) },
    },
  },
  {
    // A lump of glowing rock on a chain
    art: (g) => { rr(g, -4, -2, 40, 4, 1.5, '#2b2630'); rr(g, -4, -2.6, 11, 5.2, 1.5, '#a3321c'); for (let x = 37; x < 56; x += 6) { g.beginPath(); g.ellipse(x + 1.5, 0, 4, 2.2, 0, 0, 7); g.lineWidth = 1.8; g.strokeStyle = '#a9b1bf'; g.stroke(); } },
    extra: 'headMeteor',
    trail: { tint: LAVA, alpha: 1 },
    frame(r, _sim, p, v, x, y) {
      const k = heat(p, slotOf(p, 'sledge')), q = v.extra.position, c = Math.cos(p.face), s = Math.sin(p.face), hx = x + q.x * c - q.y * s, hy = y + q.x * s + q.y * c;
      if (!v.extra.visible || !k) return;
      r.glow.put(r.atlas.glow, hx, hy, 0, 0.35 + 0.35 * k, 0.35 + 0.35 * k, LAVA, 0.35 + 0.45 * k);
      if (k >= 1) {
        if (Math.random() < 0.4) r.emit({ x: hx, y: hy, vx: rnd(-40, 40), vy: rnd(-90, -30), life: 0.35, size: 0.35, tint: 0xffc060, glow: true });
        r.hud.circle(x + c * METEORS.ahead, y + s * METEORS.ahead, 14).stroke({ width: 2.5, color: LAVA, alpha: 0.7 });
      }
    },
    forms: {
      [SLEDGE.shadow](r, e) {
        // Its shadow gets wider while it comes down
        r.emit({ tex: r.atlas.shadow, x: e.x, y: e.y, life: METEORS.delay, size: 0.5, grow: 5, alpha: 0.9, drag: 0 });
        r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: METEORS.delay, size: METEORS.r / 45, tint: LAVA, glow: true, alpha: 0.6, drag: 0 });
        const from = 420, v = from / METEORS.delay;
        r.emit({ tex: r.atlas.extra.headMeteor!, x: e.x + 130, y: e.y - from, vx: -130 / METEORS.delay, vy: v, vr: 7, life: METEORS.delay, size: 2.2, drag: 0 });
        r.emit({ tex: r.atlas.glow, x: e.x + 130, y: e.y - from, vx: -130 / METEORS.delay, vy: v, life: METEORS.delay, size: 1, tint: LAVA, glow: true, drag: 0 });
      },
      [SLEDGE.impact](r, e, sim) {
        ring(r, e.x, e.y, METEORS.r, LAVA, 0.25); dust(r, e.x, e.y, 12, 70); stones(r, e.x, e.y, 14, 380, 0x3c3038); sparks(r, e.x, e.y, 0, 3.14, 18, 420, 0xffa040, 0.55);
        r.stamp(r.atlas.crack, e.x, e.y, rnd(0, 6), 1.1, 0x1a0c06, 0.6); r.light(e.x, e.y, 420, LAVA, 0.35); quake(r, sim, e, 7);
      },
    },
    formSounds: {
      [SLEDGE.shadow]: effect('skill', 0.45, (s) => { s.burst(0.4, 0.6, 'bandpass', 2200, 320, 1.2, 0, 0.2); s.growl(170, 80, 0.4, 0.35, [420, 900], 0, 0.15); }, { trim: 0 }),
      [SLEDGE.impact]: effect('blast', 1.1, (s) => { s.crack(0.6, 1100); s.driven(4, 0.9, (d) => { d.thump(120, 34, 0.6, 1.3, 0, 0.12); d.burst(0.4, 1, 'lowpass', 1500, 110, 0.8); }); s.grains(14, 0.7, 0.16, 400, 1600, 0.15); }, { room: 'far', deep: true, trim: -2 }),
    },
  },
];

// ── Chainsaw ─────────────────────────────────────────────────────

/** Teeth in turn above and below, the body the same on both sides. See dress() of the renderer. */
function sawBlade(g: Ctx, bar: string, tooth: string, body: string, light: string, long: number, high: number): void {
  for (let i = 0; i * 5 + 16 < long; i++) { const x = 16 + i * 5, s = i % 2 ? 1 : -1; path(g, [[x - 2.6, s * 4], [x + 1.4, s * (4 + high)], [x + 2.8, s * 4]], tooth, LINE, 1); path(g, [[x - 0.2, -s * 4], [x + 2.4, -s * (4 + high * 0.45)], [x + 3.4, -s * 4]], tooth, LINE, 0.8); }
  path(g, [[long - 2, -4], [long + high, 0], [long - 2, 4]], tooth);
  rr(g, 12, -4.6, long - 12, 9.2, 4, bar); rr(g, 18, -1.2, long - 28, 2.4, 1, '#59626e', '', 0);
  rr(g, -8, -2.2, 9, 4.4, 2, '#2a2e35'); rr(g, -4, -7.5, 20, 15, 3.5, body); rr(g, 0, -3, 10, 6, 1.5, light, '', 0); rr(g, 7.2, -9, 3.6, 18, 1.8, '#2a2e35');
}
const motor = (f: number, wet: number): Effect => effect('strike', 0.24, (s) => {
  s.driven(7, 0.7, (d) => { d.tone('sawtooth', f, f * 0.82, 0.22, 0.9, 0, { attack: 0.02, fm: [0.5, 0.8] }); d.burst(0.2, 0.7, 'bandpass', 430, 280, 1, 0, 0.02); });
  s.grains(7, 0.16, 0.5, 450, 1900, 0, 2.5, 0.03); s.squelch(0.16, wet, 700, 0.03);
}, { gate: 95, trim: -5, variants: 4 });
/** Pipes that glow as long as it runs faster, with smoke, and three lights behind whoever holds it */
function exhaust(r: Renderer, p: Player, x: number, y: number, dt: number): void {
  const a = p.face + 0.75, q = { x: x + Math.cos(a) * 21, y: y + Math.sin(a) * 21 };
  r.glow.put(r.atlas.glow, q.x, q.y, 0, 0.45, 0.45, 0xffb050, 0.8);
  if (Math.random() < dt * 34) r.emit({ tex: r.atlas.smoke, x: q.x, y: q.y, vx: Math.cos(p.face + 2.4) * 90, vy: Math.sin(p.face + 2.4) * 90, life: 0.45, size: 0.16, grow: 0.7, tint: 0x55505a, alpha: 0.45 });
  for (let i = 0; i < 3; i++) { const b = p.face + Math.PI - 0.36 + i * 0.36; r.hud.circle(x + Math.cos(b) * 35, y + Math.sin(b) * 35, 3.2).fill({ color: 0xff8a30, alpha: 0.95 }); }
}
const chips = (r: Renderer, p: Player, m: { x: number; y: number }) => { r.blood(m.x, m.y, p.face + Math.PI / 2, 2, 200, 0xa01212); sparks(r, m.x, m.y, p.face - 1.6, 0.5, 2, 260, 0xffc060); };
const chainsaw: Weapon = [
  {},
  {
    // Teeth like those of a shark
    art: (g) => { sawBlade(g, '#9aa4b2', '#f2f4f8', '#c8542a', '#ffb070', 54, 5); path(g, [[30, -4], [40, -4], [37, 1], [33, 0]], '#8d1414', '', 0); },
    // A collar with studs
    gear: (g) => { rr(g, 13, -8.6, 4.6, 17.2, 1.4, '#d8332a', '#3a0f0c', 1); for (const y of [-6, -2, 2, 6]) circle(g, 15.3, y, 1.25, '#f4f7fb', 0.6); for (const s of [-1, 1]) path(g, [[13.4, s * 8.4], [15.3, s * 13], [17.2, s * 8.4]], '#f4f7fb', LINE, 0.9); },
    // It has them by the leg: two rows of teeth around whoever is held
    strike(r, p, marks) { for (const m of marks.slice(0, 3)) { chips(r, p, m); if (Math.random() < 0.3) for (const s of [-1, 1]) r.emit({ tex: r.atlas.slash, x: m.x, y: m.y + s * 16, rot: s * Math.PI / 2, vy: -s * 60, life: 0.14, size: 0.3, tint: 0xffffff, glow: true, alpha: 0.8 }); } },
    sounds: { strike: motor(82, 0.6) },
    or: {
      // The neck: a yellow bar with brown spots that goes on and on
      gear: (g) => { rr(g, 50, -3.8, 34, 7.6, 3.4, '#ffcf4a', '#5a3a10', 1.2); for (const [x, y, d] of [[56, -1, 1.7], [62, 1.2, 1.9], [68, -1, 1.7], [74, 1, 1.8], [79.5, -0.6, 1.4]] as const) circle(g, x, y, d, '#9a5a20', 0); for (const x of [55, 63, 71, 79]) for (const s of [-1, 1]) path(g, [[x - 1.8, s * 3.6], [x + 0.8, s * 7.4], [x + 2.4, s * 3.6]], '#f2f4f8', LINE, 0.8); },
      strike(r, p, marks, _hits, x, y) {
        for (const m of marks.slice(0, 4)) chips(r, p, m);
        // Light runs out to the tip
        const d = rnd(60, 108); r.emit({ tex: r.atlas.cut, x: x + Math.cos(p.face) * d, y: y + Math.sin(p.face) * d, rot: p.face, vx: Math.cos(p.face) * 160, vy: Math.sin(p.face) * 160, life: 0.1, size: 0.5, tint: 0xffe08a, glow: true, alpha: 0.7 });
      },
      // Longer, so it hums deeper
      sounds: { strike: motor(64, 0.4) },
    },
  },
  {
    // Black, with a red line around it and two pipes
    art: (g) => { for (const s of [-1, 1]) { rr(g, -7, s * 9 - 1.6, 17, 3.2, 1.4, '#b9c1cc'); circle(g, -7, s * 9, 2, '#ff8a30', 0.8); } sawBlade(g, '#6d7686', '#e8edf4', '#23252e', '#ff3a2c', 57, 5.5); rr(g, 14, -0.9, 38, 1.8, 0.9, '#ff3a2c', '', 0); },
    // A dial with its needle in the red
    gear: (g) => { circle(g, 5, -12.4, 4.6, '#f4f7fb', 1.2); g.beginPath(); g.moveTo(5, -12.4); g.arc(5, -12.4, 3.9, -0.7, 0.9); g.closePath(); g.fillStyle = '#ff3a2c'; g.fill(); g.beginPath(); g.moveTo(5, -12.4); g.lineTo(8.4, -11.6); g.lineWidth = 1.1; g.strokeStyle = '#1b1d26'; g.stroke(); },
    frame(r, _sim, p, _v, x, y, dt) { if (racing(p, slotOf(p, 'chainsaw'))) exhaust(r, p, x, y, dt); },
    forms: { [SAW.rev](r, e) { const a = e.a + 0.75; sparks(r, e.x + Math.cos(a) * 21, e.y + Math.sin(a) * 21, e.a + 2.4, 0.5, 14, 300, 0xff8a30); } },
    // It climbs into the next gear
    formSounds: { [SAW.rev]: effect('skill', 0.5, (s) => { s.driven(5, 0.7, (d) => { d.tone('sawtooth', 110, 260, 0.45, 0.8, 0, { attack: 0.03, fm: [0.5, 0.5] }); d.burst(0.35, 0.3, 'bandpass', 900, 2200, 1.4, 0.04, 0.05); }); }, { trim: -3, gate: 150 }) },
    sounds: { strike: motor(104, 0.45) },
    or: {
      // Two paws that pull everybody close
      gear: (g) => { for (const s of [-1, 1]) { g.save(); g.translate(20, s * 11); rr(g, -8, -4, 13, 8, 3.8, '#8a5528', '#2e1908', 1.1); for (const y of [-2.4, 0.2, 2.8]) path(g, [[4, y - 1.2], [8.4, y], [4, y + 1.2]], '#fff4dc', LINE, 0.7); g.restore(); } },
      strike(r, p, marks, _hits, x, y) {
        for (const m of marks.slice(0, 3)) {
          chips(r, p, m);
          // The closer, the more flies
          const k = 1 - (Math.hypot(m.x - x, m.y - y) - HUG.near) / 40;
          if (k > 0.2) { r.blood(m.x, m.y, p.face + rnd(-1, 1), 3, 300, 0xc01818); r.emit({ tex: r.atlas.ring, x: m.x, y: m.y, life: 0.14, size: 0.55, grow: -2.4, tint: 0xff6a5a, glow: true, alpha: 0.5 * Math.min(1, k) }); }
        }
      },
      // The motor is right up against somebody
      sounds: { strike: motor(74, 0.95) },
    },
  },
  {
    // One blade on each side, as red as what they do
    art: (g) => { for (const s of [-1, 1]) { g.save(); g.translate(0, s * 7.2); for (let x = 16; x < 58; x += 6) path(g, [[x - 2.4, s * 2.6], [x + 2, s * 7.4], [x + 3, s * 2.6]], '#ffe0d8', '#4a0a0c', 0.9); path(g, [[54, -3], [64, 0], [54, 3]], '#ffe0d8', '#4a0a0c', 0.9); rr(g, 12, -3, 46, 6, 3, '#d8262c', '#4a0a0c', 1.2); rr(g, 18, -0.8, 34, 1.6, 0.8, '#ffb0a0', '', 0); g.restore(); } rr(g, -8, -2.2, 9, 4.4, 2, '#2a2e35'); rr(g, -4, -11, 21, 22, 4, '#1d1a24'); rr(g, 0, -4, 11, 8, 2, '#ff3a34', '', 0); rr(g, 8, -13, 3.4, 26, 1.7, '#d8c89a'); },
    trail: { tint: RED },
    frame(r, _sim, p, _v, x, y) {
      const slot = slotOf(p, 'chainsaw');
      if (!waltzing(p, slot)) return;
      // A disc of two blades. One still sees who is in it.
      const a = r.time * 24;
      for (const s of [0, Math.PI]) {
        for (let i = 0; i < 4; i++) { const b = a + s - i * 0.28, d = 52; r.glow.put(r.atlas.cut, x + Math.cos(b) * d, y + Math.sin(b) * d, b, 1.5, 1.2, i ? RED : 0xffd0c8, 0.75 - i * 0.18); }
        r.things.put(r.atlas.extra.waltzBlade!, x + Math.cos(a + s) * 48, y + Math.sin(a + s) * 48, a + s, 1, 1);
      }
      r.glow.put(r.atlas.ring, x, y, 0, 86 / 45, 86 / 45, RED, 0.22);
    },
    forms: { [SAW.waltz](r, e, sim) { ring(r, e.x, e.y, 95, RED, 0.3); dust(r, e.x, e.y, 8, 60); quake(r, sim, e, 4); } },
    formSounds: { [SAW.waltz]: effect('special', 1.1, (s) => { s.driven(5, 0.7, (d) => { d.tone('sawtooth', 130, 236, 1, 0.6, 0, { attack: 0.08, fm: [0.5, 0.5] }); d.tone('sawtooth', 138, 251, 1, 0.6, 0, { attack: 0.08, fm: [0.5, 0.4] }); }); for (let i = 0; i < 4; i++) s.burst(0.2, 0.4, 'bandpass', 500, 1700, 1.6, i * 0.24, 0.08); }, { trim: 0, room: 'near' }) },
    modes: { [WALTZ]: { swing: effect('flame', 0.24, (s) => { s.driven(5, 0.7, (d) => { d.tone('sawtooth', 196, 190, 0.21, 0.6, 0, { attack: 0.03, fm: [0.5, 0.35] }); d.tone('sawtooth', 208, 202, 0.21, 0.5, 0, { attack: 0.03 }); }); }, { gate: 80, trim: 3, variants: 3 }), strike: motor(128, 0.5) } },
    sounds: { strike: motor(116, 0.5) },
  },
];

// ── Ram ──────────────────────────────────────────────────────────

/** Somebody runs right now, in front of them */
const running = (p: Player) => p.ram > 0 && p.abilities[0].id === 'ram';
function plough(r: Renderer, p: Player, x: number, y: number, name: string, tint: number, alpha: number): void {
  const cx = Math.cos(p.dashA), cy = Math.sin(p.dashA);
  r.things.put(r.atlas.extra[name]!, x + cx * 27, y + cy * 27, p.dashA, 1, 1, 0xffffff, alpha);
  if (tint) r.glow.put(r.atlas.extra[name]!, x + cx * 27, y + cy * 27, p.dashA, 1.06, 1.06, tint, 0.4);
  // What it scrapes off the ground
  for (const s of [-1, 1]) if (Math.random() < 0.6) r.emit({ x: x + cx * 28 - cy * 22 * s, y: y + cy * 28 + cx * 22 * s, vx: -cx * 60 - cy * 120 * s, vy: -cy * 60 + cx * 120 * s, life: 0.3, size: rnd(0.3, 0.6), tint: 0x8a7a62, drag: 4 });
}
const boom = (r: Renderer, x: number, y: number, to: number, tint: number) => { ring(r, x, y, to, tint, 0.28); dust(r, x, y, 14, 80); stones(r, x, y, 14, 380); sparks(r, x, y, 0, 3.14, 12, 420, tint, 0.5); r.light(x, y, 460, tint, 0.3); };
const ram: readonly LevelLook[] = [
  {},
  {
    frame(r, _sim, p, _v, x, y) { if (running(p)) plough(r, p, x, y, 'ploughIron', 0, 1); },
    forms: { [RAMMED.heap](r, e) { dust(r, e.x, e.y, 5 + e.n, 50); stones(r, e.x, e.y, 5, 160); } },
    formSounds: { [RAMMED.heap]: effect('heavy', 0.6, (s) => { for (let i = 0; i < 4; i++) { s.thump(150 - i * 14, 62, 0.14, 0.8 - i * 0.12, i * 0.075); s.squelch(0.1, 0.25, 620, i * 0.075); } s.burst(0.35, 0.3, 'bandpass', 700, 260, 1, 0.05, 0.03); }, { trim: -4, room: 'near' }) },
  },
  {
    frame(r, _sim, p, _v, x, y) { if (running(p)) plough(r, p, x, y, 'ploughWreck', 0, 1); },
    forms: { [RAMMED.quake](r, e, sim) { boom(r, e.x, e.y, 120, 0xffe0b0); r.stamp(r.atlas.crack, e.x, e.y, rnd(0, 6), 1.3, 0x000000, 0.55); quake(r, sim, e, 9); } },
    formSounds: { [RAMMED.quake]: effect('blast', 1, (s) => { s.crack(0.5, 1000); s.driven(4, 0.9, (d) => { d.thump(115, 36, 0.5, 1.4, 0, 0.1); d.burst(0.3, 1, 'lowpass', 1300, 120, 0.8); }); for (let i = 0; i < 5; i++) s.knock([190 + i * 40, 430 + i * 60], 0.12, 0.5, 0.14 + i * 0.09); s.grains(12, 0.6, 0.2, 350, 1500, 0.16); }, { room: 'far', deep: true, trim: -2 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) {
      if (!running(p)) return;
      plough(r, p, x, y, 'ploughWreck', p.stock[0] ? 0xff8a30 : 0, 1);
      // The turn is still there: an arrow of light at the heels
      if (!p.stock[0]) r.hud.moveTo(x, y).arc(x, y, 34, p.dashA + 2.2, p.dashA + 4.1).lineTo(x, y).fill({ color: 0xff8a30, alpha: 0.25 });
    },
    forms: { [RAMMED.gear](r, e) { sparks(r, e.x, e.y, e.a + Math.PI, 0.7, 16, 420, 0xffa040, 0.45); ring(r, e.x, e.y, 46, 0xffa040, 0.2); dust(r, e.x, e.y, 5, 40); } },
    // Brakes, and off again
    formSounds: { [RAMMED.gear]: effect('skill', 0.5, (s) => { s.tone('sawtooth', 1750, 1320, 0.2, 0.14, 0, { attack: 0.02, fm: [0.07, 2] }); s.burst(0.2, 0.4, 'bandpass', 2600, 1700, 3, 0, 0.03); s.thump(150, 60, 0.18, 1, 0.2); s.growl(110, 190, 0.28, 0.4, [500, 1100], 0.2, 0.05); }, { trim: -2 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) {
      if (!running(p)) return;
      const cx = Math.cos(p.dashA), cy = Math.sin(p.dashA);
      plough(r, p, x, y, 'ploughWreck', HORN, 1);
      for (const s of [-1, 1]) r.glow.put(r.atlas.extra.horn!, x + cx * 34 - cy * 19 * s, y + cy * 34 + cx * 19 * s, p.dashA, 1.1, 1.1 * s, HORN, 0.95);
      // Like a locomotive
      if (Math.random() < 0.7) r.emit({ tex: r.atlas.smoke, x: x - cx * 14, y: y - cy * 14 - 8, vx: rnd(-20, 20), vy: rnd(-50, -20), life: rnd(0.5, 0.9), size: 0.4, grow: 1, tint: STEAM, alpha: 0.4, drag: 2 });
      r.lights.put(r.atlas.glow, x + cx * 60, y + cy * 60, 0, 2, 2, HORN, 0.5);
    },
    used(r, e) { dust(r, e.x, e.y, 14, 70, STEAM); ring(r, e.x, e.y, 70, HORN, 0.25); r.shake = Math.min(14, r.shake + 5); },
    forms: { [RAMMED.boom](r, e, sim) { boom(r, e.x, e.y, 130, HORN); dust(r, e.x, e.y, 8, 90, STEAM); r.stamp(r.atlas.crack, e.x, e.y, rnd(0, 6), 1.4, 0x000000, 0.55); quake(r, sim, e, 9); } },
    formSounds: { [RAMMED.boom]: effect('blast', 1.1, (s) => { s.crack(0.6, 1200); s.driven(4, 0.9, (d) => { d.thump(130, 36, 0.55, 1.4, 0, 0.1); d.burst(0.35, 1.1, 'lowpass', 1800, 130, 0.8); }); s.burst(0.8, 0.35, 'highpass', 2600, 1500, 0.7, 0.15, 0.1); }, { room: 'far', deep: true, trim: -1 }) },
    // A steam whistle, two notes and a lot of air
    sounds: { used: effect('special', 1.2, (s) => { for (const f of [587, 740, 880]) s.tone('triangle', f * 0.96, f, 0.8, 0.26, 0, { attack: 0.06, fm: [0.01, 2] }); s.burst(0.85, 0.35, 'bandpass', 2400, 3000, 1, 0, 0.05); for (let i = 0; i < 6; i++) { s.thump(125, 56, 0.12, 0.7, 0.05 + i * 0.17); s.burst(0.08, 0.3, 'bandpass', 900, 500, 1, 0.05 + i * 0.17); } }, { room: 'far', trim: 1 }) },
  },
];

// ── Shockwave ────────────────────────────────────────────────────

/** A crack that tears open from here on */
function tear(r: Renderer, x: number, y: number, a: number, long: number, tint: number): void {
  const n = Math.round(long / 75);
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * long, q = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
    r.stamp(r.atlas.extra.groundCrack!, q.x, q.y, a + rnd(-0.12, 0.12), 0.6, 0xffffff, 0.8);
    r.emit({ tex: r.atlas.extra.groundCrack!, ...q, rot: a, life: 0.4, size: 0.62, tint, glow: true, drag: 0, alpha: 0.8 });
    stones(r, q.x, q.y, 3, 170); dust(r, q.x, q.y, 1, 26);
  }
}
const shockwave: readonly LevelLook[] = [
  {},
  {
    forms: { [SHOCK.after](r, e, sim) { ring(r, e.x, e.y, 170, 0x4a9ae0, 0.4, 0.8); dust(r, e.x, e.y, 6, 60); r.light(e.x, e.y, 420, WAVE, 0.25); quake(r, sim, e, 4); } },
    formSounds: { [SHOCK.after]: effect('special', 1, (s) => { s.driven(3, 0.9, (d) => { d.thump(85, 30, 0.7, 1.1, 0, 0.16); d.burst(0.3, 0.8, 'lowpass', 900, 90, 0.8); }); s.grains(8, 0.5, 0.12, 300, 1100, 0.1); }, { room: 'far', deep: true, trim: -2 }) },
  },
  {
    used(r, e) { stones(r, e.x, e.y, 20, 420, 0x8a8478); ring(r, e.x, e.y, 80, 0xffffff, 0.2); ring(r, e.x, e.y, 210, WAVE, 0.36, 0.9); dust(r, e.x, e.y, 10, 70); r.light(e.x, e.y, 700, 0x6ac0ff, 0.35); r.shake = Math.min(14, r.shake + 9); },
    forms: { [SHOCK.fall](r, e) { dust(r, e.x, e.y, 4, 34); stones(r, e.x, e.y, 4, 160); ring(r, e.x, e.y, 42, 0xd8eeff, 0.18); } },
    formSounds: { [SHOCK.fall]: effect('strike', 0.4, (s) => { s.driven(2, 0.8, (d) => d.thump(145, 72, 0.3, 1.3, 0, 0.05)); s.knock([165, 262, 370], 0.2, 0.6); }, { gate: 50, trim: 0, room: 'near' }) },
  },
  {
    forms: { [SHOCK.fault](r, e, sim) { tear(r, e.x, e.y, e.a, FAULT.long, WAVE); if (!e.n) quake(r, sim, e, 4); } },
    formSounds: { [SHOCK.fault]: effect('special', 0.9, (s) => { s.crack(0.6, 800, 0, 0.02); s.grains(26, 0.65, 0.4, 260, 1300, 0.02, 3); s.driven(3, 0.6, (d) => d.burst(0.6, 0.8, 'bandpass', 420, 130, 1.2, 0, 0.05)); }, { room: 'far', gate: 200, trim: -3 }) },
  },
  {
    used(r, e) { stones(r, e.x, e.y, 24, 460, 0x9a7a4a); ring(r, e.x, e.y, 90, 0xffffff, 0.2); ring(r, e.x, e.y, 250, AMBER, 0.38, 0.95); dust(r, e.x, e.y, 14, 80); r.light(e.x, e.y, 760, AMBER, 0.4); r.shake = Math.min(14, r.shake + 11); },
    forms: {
      [SHOCK.after](r, e, sim) { ring(r, e.x, e.y, 200, AMBER, 0.4, 0.8); dust(r, e.x, e.y, 6, 60); quake(r, sim, e, 4); },
      [SHOCK.fault](r, e, sim) { tear(r, e.x, e.y, e.a, FAULT.long, AMBER); if (!e.n) quake(r, sim, e, 4); },
      [SHOCK.broken](r, e) { r.stamp(r.atlas.crack, e.x, e.y, rnd(0, 6), 2.6, 0x000000, 0.5); },
      [SHOCK.step](r, e) { ring(r, e.x, e.y, 88, AMBER, 0.24, 0.55); stones(r, e.x, e.y, 5, 200, 0x9a7a4a); dust(r, e.x, e.y, 2, 34); },
    },
    formSounds: {
      [SHOCK.broken]: effect('special', 1.2, (s) => { s.driven(3, 0.8, (d) => { d.growl(62, 40, 1.1, 0.8, [140, 320], 0, 0.1); d.burst(1, 0.5, 'lowpass', 500, 120, 0.8, 0, 0.1); }); s.grains(18, 0.9, 0.3, 250, 1100, 0.1, 3); }, { room: 'far', deep: true, trim: -3 }),
      [SHOCK.step]: effect('strike', 0.45, (s) => { s.driven(3, 0.9, (d) => { d.thump(98, 38, 0.36, 1.2, 0, 0.08); d.burst(0.16, 0.5, 'lowpass', 700, 120, 0.8); }); s.grains(4, 0.25, 0.14, 350, 1200, 0.05); }, { gate: 90, trim: -2, deep: true }),
    },
  },
];
/** Slabs that stand up around the middle, more upright the longer it lasts still */
function rubble(r: Renderer, z: { x: number; y: number; r: number; life: number }): void {
  const fade = Math.min(1, z.life * 1.6), up = Math.min(1, (ZONES.rubble.life - z.life) * 5 + 0.2);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.399 + z.x, d = z.r * (0.24 + 0.72 * ((i * 7) % 16) / 16), x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d;
    r.shadows.put(r.atlas.shadow, x + 4, y + 5, 0, 0.45, 0.35, 0xffffff, fade * 0.8);
    r.shadows.put(r.atlas.extra.slab!, x, y - 3 * up, a + 0.6, 0.7 + ((i * 5) % 7) * 0.06, up, 0xffffff, fade);
  }
  r.glow.put(r.atlas.ring, z.x, z.y, 0, z.r / 45, z.r / 45, AMBER, 0.28 * fade);
}

// ── Dash ─────────────────────────────────────────────────────────

/** Streaks along the weapon for as long as the attack is a fast one */
function streaks(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  if (!slips(p)) return;
  for (let i = 0; i < 3; i++) { const run = (r.time * 5 + i / 3) % 1, s = (i - 1) * 8, d = 14 + run * 40, c = Math.cos(p.face), q = Math.sin(p.face); r.glow.put(r.atlas.bullet, x + c * d - q * s, y + q * d + c * s, p.face, 0.7, 0.8, tint, 0.8 * Math.sin(run * Math.PI)); }
}
/** A second shadow at the feet: the next one is free */
function waiting(r: Renderer, p: Player, x: number, y: number, tint: number): void {
  if (!p.stock[0] || p.abilityCd[0] > 0) return;
  const beat = 0.75 + 0.25 * Math.sin(r.time * 9), bx = x - Math.cos(p.face) * 15, by = y - Math.sin(p.face) * 15;
  r.shadows.put(r.atlas.shadow, bx, by, 0, 1, 1, 0xffffff, 0.9);
  r.hud.circle(bx, by, 21).stroke({ width: 2.5, color: tint, alpha: 0.8 * beat });
}
const figures = new Map<string, Part[]>();
/** What stays behind: its owner as a blue outline */
function image(r: Renderer, u: Unit, x: number, y: number, sim: Sim): void {
  const p = sim.players[u.owner]!, { id: w, tier } = p.weapons[p.active], { id: other, tier: second } = p.weapons[p.active ? 0 : 1], key = `${p.char} ${w} ${tier} ${other} ${second}`;
  const c = Math.cos(u.face), s = Math.sin(u.face), fade = Math.min(1, u.life * 4), tint = opposes(p) ? 0xff8a8a : GHOST;
  let parts = figures.get(key);
  if (!parts) figures.set(key, (parts = figure(r.atlas, p.char, w, other, [tier, second])));
  for (const q of parts) {
    const at = [x + c * q.x - s * q.y, y + s * q.x + c * q.y] as const, a = u.face + partAngle(q, r.time);
    r.fxBatch.put(q.tex, ...at, a, q.sx, q.sy, 0x3a6ac0, 0.55 * fade, q.ax);
    r.glow.put(q.tex, ...at, a, q.sx * 1.04, q.sy * 1.04, tint, 0.55 * fade, q.ax);
  }
  r.hud.circle(x, y, 22).stroke({ width: 2.5, color: tint, alpha: 0.8 * fade });
}
const dash: readonly LevelLook[] = [
  {},
  {
    frame(r, _sim, p, _v, x, y) { streaks(r, p, x, y, 0xd8ecff); },
    forms: { [DASHED.slip](r, e) { streak(r, e.x, e.y, e.a, 90, 0xd8ecff, 0.18, 0.7); } },
    formSounds: { [DASHED.slip]: effect('skill', 0.4, (s) => { s.burst(0.22, 0.6, 'bandpass', 700, 4200, 2, 0, 0.12); s.crack(0.7, 3000, 0.21, 0.01); s.burst(0.05, 0.4, 'highpass', 3000, 5000, 0.8, 0.21); }, { trim: -4 }) },
  },
  {
    forms: { [DASHED.bump](r, e) { dust(r, e.x, e.y, 3, 34); sparks(r, e.x, e.y, e.a, 0.6, 4, 260, 0xffe8c0); } },
    formSounds: { [DASHED.bump]: effect('strike', 0.22, (s) => { s.thump(165, 74, 0.13, 1.1); s.burst(0.06, 0.4, 'lowpass', 1000, 240, 0.8); }, { gate: 35, trim: -3 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) { streaks(r, p, x, y, 0xffe08a); waiting(r, p, x, y, 0xffe08a); },
    forms: { [DASHED.encore](r, e) { ring(r, e.x, e.y, 40, 0xffe08a, 0.24); sparks(r, e.x, e.y, 0, 3.14, 7, 200, 0xffe08a); } },
    // Two fingers
    formSounds: { [DASHED.encore]: effect('alarm', 0.3, (s) => { s.crack(0.9, 2400, 0, 0.008); s.knock([1250, 2300], 0.05, 0.9); s.ring(1568, 0.24, 0.12, 0.03, [1, 2]); }, { trim: -3 }) },
  },
  {
    frame(r, _sim, p, _v, x, y) { streaks(r, p, x, y, GHOST); waiting(r, p, x, y, GHOST); },
    units: { image },
    bullet(r, b) { r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 1.1, 1.8, GHOST, 0.9, 1); r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 0.8, 0.9, 0xffffff, 0.7, 1); },
    forms: { [DASHED.echo](r, e) {
      const q = { x: e.x + Math.cos(e.a) * 26, y: e.y + Math.sin(e.a) * 26 };
      if (!e.n) { sparks(r, q.x, q.y, e.a, 0.4, 4, 260, GHOST); return; }
      r.emit({ tex: r.atlas.slash, x: e.x + Math.cos(e.a) * 34, y: e.y + Math.sin(e.a) * 34, rot: e.a, life: 0.18, size: 1.1, grow: 1.5, tint: GHOST, glow: true, alpha: 0.8 });
    } },
    // The same again, as if it came through a wall
    formSounds: { [DASHED.echo]: effect('gun', 0.32, (s) => { s.burst(0.2, 0.8, 'lowpass', 900, 200, 0.8, 0, 0.004); s.thump(190, 84, 0.14, 0.7); s.tone('sine', 660, 440, 0.28, 0.14, 0, { attack: 0.02 }); }, { gate: 60, trim: -5, room: 'far' }) },
  },
];

// ── Grenade ──────────────────────────────────────────────────────

const egg = (g: Ctx, inner: string, outer: string) => { circle(g, 0, 0, 6.6, shade(g, 8, inner, outer), 1.4); rr(g, 3, -2, 6, 4, 1, '#c8d0da', undefined, 1); };
const thrown = (name: string, tint: number) => (r: Renderer, g: Grenade, x: number, y: number) => {
  const size = g.mode === SMALL ? 0.95 : g.mode === COOKED ? 1.55 : 1.3;
  r.things.put(r.atlas.extra[name]!, x, y, r.time * (g.mode === COOKED ? 22 : 14), size, size);
  if (g.mode === COOKED) r.emit({ x, y, vx: rnd(-50, 50), vy: rnd(-50, 50), life: 0.22, size: 0.4, tint: 0xffc060, glow: true });
  r.glow.put(r.atlas.glow, x, y, 0, 0.24, 0.24, tint, r.time % 0.16 < 0.08 ? 0.9 : 0.15);
};
/** The fuse in the hand: a ring that closes, white once it is cooked */
function fuse(r: Renderer, p: Player, x: number, y: number): void {
  if (p.windup <= 0 || p.abilities[1].id !== 'grenade') return;
  const k = Math.min(1, p.windup / 0.7), a = p.face - 0.8, q = { x: x + Math.cos(a) * 24, y: y + Math.sin(a) * 24 };
  r.hud.moveTo(q.x, q.y - 9).arc(q.x, q.y, 9, -Math.PI / 2, -Math.PI / 2 + k * 6.28).stroke({ width: 3, color: k >= 1 ? 0xffffff : 0xff8a30, alpha: 0.95 });
  if (Math.random() < 0.5) r.emit({ x: q.x, y: q.y, vx: rnd(-60, 60), vy: rnd(-90, -20), life: 0.2, size: 0.35, tint: 0xffc060, glow: true });
}
const pin = (more: (s: Parameters<Effect['paint']>[0]) => void, len = 0.45): Effect => effect('skill', len, (s) => { s.click(2700, 0.4); s.ring(3000, 0.14, 0.08, 0.005); s.burst(0.24, 0.45, 'bandpass', 350, 1150, 1.3, 0.08, 0.08); more(s); }, { trim: -4 });
const grenade: readonly LevelLook[] = [
  {},
  {
    thrown: thrown('bombPine', 0xffa040),
    bullet(r, b) { r.fxBatch.put(r.atlas.extra.splinter!, b.x, b.y, r.time * 30 + b.i, 1, 1); r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 0.5, 0.7, 0xffc070, 0.6 * (1 - b.k), 1); },
    forms: { [GRENADE.splinters](r, e) { sparks(r, e.x, e.y, 0, 3.14, 10, 420, 0xffc070); } },
    formSounds: { [GRENADE.splinters]: effect('strike', 0.5, (s) => { for (let i = 0; i < 9; i++) { s.click(1900 + i * 210, 0.4, 0.05 + i * 0.04); s.ring(2400 + i * 170, 0.08, 0.05, 0.05 + i * 0.04, [1, 2.76]); } }, { trim: -3, gate: 80 }) },
  },
  {
    thrown: thrown('bombCooked', 0xff5a20),
    frame(r, _sim, p, _v, x, y) { fuse(r, p, x, y); },
    // Its clock ticks while it flies
    sounds: { used: pin((s) => { for (let i = 0; i < 4; i++) s.click(1900 - (i % 2) * 500, 0.7, 0.12 + i * 0.075); }) },
  },
  {
    thrown: thrown('bombBelt', 0x9adf50),
    frame(r, _sim, p, _v, x, y) {
      fuse(r, p, x, y);
      // One is still in the pocket
      if (p.after[1] > 0 && p.abilities[1].id === 'grenade') { const a = p.face + 2.4; r.things.put(r.atlas.extra.bombBelt!, x + Math.cos(a) * 24, y + Math.sin(a) * 24 - 2 * Math.abs(Math.sin(r.time * 12)), a, 0.9, 0.9); }
    },
    forms: { [GRENADE.second](r, e) { sparks(r, e.x + Math.cos(e.a) * 18, e.y + Math.sin(e.a) * 18, e.a, 0.5, 5, 240, 0xc8f080); } },
    formSounds: { [GRENADE.second]: pin((s) => { s.click(3300, 0.5, 0.05); s.ring(3600, 0.12, 0.08, 0.055); }, 0.36) },
  },
  {
    thrown(r, g, x, y) {
      thrown('bombHoly', GOLD)(r, g, x, y);
      if (g.t > 0 || g.mode === SMALL) return;
      // It hovers in its own light
      const k = Math.min(1, -g.t);
      r.glow.put(r.atlas.glow, x, y, 0, 0.6 + 0.5 * k, 0.6 + 0.5 * k, GOLD, 0.55);
      for (let i = 0; i < 4; i++) r.glow.put(r.atlas.cut, x + Math.cos(i * 1.571 + r.time) * 18, y + Math.sin(i * 1.571 + r.time) * 18, i * 1.571 + r.time, 0.5, 0.6, 0xfff0c0, 0.7);
      r.lights.put(r.atlas.glow, x, y, 0, 2.4, 2.4, GOLD, 0.6);
    },
    forms: Object.fromEntries([1, 2, 3].map((n) => [GRENADE.ring + n, (r: Renderer, e: FormEvent) => {
      // From the outside in, each one narrower
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.32, size: (190 - 34 * n) / 45, grow: -8, tint: n > 2 ? 0xffffff : GOLD, glow: true, drag: 0, alpha: 0.85 });
      r.light(e.x, e.y, 300 + 60 * n, GOLD, 0.25);
    }])),
    // Three bells, each higher
    formSounds: Object.fromEntries([659, 831, 988].map((f, i) => [GRENADE.ring + 1 + i, effect('special', 1, (s) => { s.crack(0.15, 2600); s.ring(f, 0.9, 0.34, 0, [1, 2, 2.4, 3.01, 4.2]); s.ring(f / 2, 0.8, 0.18, 0, [1, 2]); }, { room: 'far', trim: -4 })])),
  },
];

const wedge = (g: Ctx, fill: string, edge: string) => { path(g, [[-8, -20], [2, -23], [13, -9], [15, 0], [13, 9], [2, 23], [-8, 20], [-3, 0]], fill); g.beginPath(); g.moveTo(2, -20); g.quadraticCurveTo(17, 0, 2, 20); g.lineWidth = 2.6; g.strokeStyle = edge; g.stroke(); };
export const heavy: LevelLooks = {
  weapons: { bat, sledge, chainsaw },
  abilities: { ram, shockwave, dash, grenade },
  zones: { rubble },
  textures: {
    tooth: [14, 16, (g) => path(g, [[-5, -5], [0, -3.6], [5, -5], [5.4, 0], [3.4, 6], [1, 1.6], [-1, 1.6], [-3.4, 6], [-5.4, 0]], '#ffffff', '#3a4658', 1.2)],
    rock: [26, 26, (g) => { path(g, [[-10, -4], [-4, -10], [6, -9], [11, -1], [7, 9], [-3, 10], [-10, 5]], '#8d8478'); path(g, [[-6, -4], [-2, -7], [4, -6], [1, -1]], '#c4bbab', '', 0); }],
    headWedge: [24, 32, (g) => { path(g, [[-7, -14], [7, -14], [9, -8], [4, 0], [9, 8], [7, 14], [-7, 14], [-9, 8], [-4, 0], [-9, -8]], '#7e8a99'); path(g, [[-4, -12], [5, -12], [6, -8], [-5, -8]], '#c9d3de', '', 0); rr(g, -4, -3, 8, 6, 1, '#4a525e', undefined, 0.9); }],
    headAnvil: [26, 36, (g) => { rr(g, -9.5, -15, 19, 30, 3, '#3a3f4d'); for (const s of [-1, 1]) { rr(g, -9.5, s * 12.5 - 3.5, 19, 7, 2.4, '#ff8a30'); rr(g, -7, s * 13 - 1.4, 14, 2.8, 1, '#ffe0a0', '', 0); } rr(g, -5, -7, 6, 14, 1, '#6a7284', '', 0); }],
    headMeteor: [34, 34, (g) => { path(g, [[-13, -5], [-7, -13], [3, -14], [12, -8], [14, 2], [8, 12], [-3, 14], [-12, 8]], '#3a2a30'); g.lineWidth = 2.6; g.strokeStyle = '#ff7a2a'; g.beginPath(); g.moveTo(-8, -7); g.lineTo(-2, -2); g.lineTo(3, -9); g.moveTo(-2, -2); g.lineTo(-4, 8); g.moveTo(-2, -2); g.lineTo(8, 3); g.lineTo(6, 9); g.stroke(); circle(g, -2, -2, 2.8, '#ffe080'); }],
    groundCrack: [148, 26, (g) => {
      const up: [number, number][] = [], down: [number, number][] = [];
      for (let i = 0; i <= 12; i++) { const x = -70 + i * 11.6, m = Math.sin(i * 2.3) * 4.2, w = i % 12 ? 2.2 + 2.6 * Math.abs(Math.sin(i * 1.7)) * (1 - i / 14) : 0.3; up.push([x, m - w]); down.unshift([x, m + w]); }
      path(g, [...up, ...down], '#0e0a08', 'rgba(90,78,60,.7)', 1.6);
      g.strokeStyle = '#0e0a08'; g.lineWidth = 1.8; g.beginPath(); for (const [x, y] of [[-40, -10], [-12, 11], [20, -11], [42, 9]] as const) { g.moveTo(x - 9, y * 0.1); g.lineTo(x, y); } g.stroke();
    }],
    waltzBlade: [66, 20, (g) => { for (let x = -26; x < 24; x += 7) for (const s of [-1, 1]) path(g, [[x - 3, s * 4], [x + 2, s * 8.6], [x + 4, s * 4]], '#ffe0d8', '#4a0a0c', 0.9); rr(g, -30, -4.4, 60, 8.8, 4, '#d8262c', '#4a0a0c', 1.2); rr(g, -24, -1, 48, 2, 1, '#ffb0a0', '', 0); }],
    ploughIron: [38, 52, (g) => wedge(g, '#8792a2', '#dfe7f0')],
    ploughWreck: [38, 52, (g) => { wedge(g, '#4a5160', '#ffb040'); for (const y of [-13, 0, 13]) circle(g, 5 - Math.abs(y) * 0.25, y, 2.4, '#ffb040', 0.9); }],
    // A horn that bends forward
    horn: [40, 30, (g) => { g.beginPath(); g.moveTo(-17, -9); g.quadraticCurveTo(4, 16, 18, -2); g.quadraticCurveTo(4, 4, -7, -12); g.closePath(); g.fillStyle = '#fff'; g.fill(); }],
    slab: [44, 28, (g) => { path(g, [[-19, -6], [-6, -12], [13, -9], [19, 3], [7, 11], [-13, 9]], '#4c453c'); path(g, [[-15, -7], [-5, -11], [11, -8], [15, -2], [-8, -1]], '#8a7c66', '', 0); }],
    bombPine: [20, 18, (g) => { egg(g, '#a8a050', '#4c4a1c'); g.strokeStyle = 'rgba(20,18,6,.8)'; g.lineWidth = 1; g.beginPath(); for (const d of [-3, 0, 3]) { g.moveTo(d, -6); g.lineTo(d, 6); g.moveTo(-6, d); g.lineTo(6, d); } g.stroke(); }],
    bombCooked: [20, 18, (g) => { egg(g, '#ffb060', '#8a2a14'); circle(g, -1, 0, 3, '#fff0c0', 1); rr(g, -1.5, -2.4, 1, 2.6, 0, '#201008', '', 0); }],
    bombBelt: [20, 18, (g) => { egg(g, '#a8e060', '#2f6a30'); rr(g, -2, -6.4, 3.4, 12.8, 0.8, '#5a3a22', undefined, 0.9); }],
    bombHoly: [22, 22, (g) => { circle(g, 0, 0, 7.6, shade(g, 9, '#fff4b0', '#d8921c'), 1.4); rr(g, -1.3, -5.4, 2.6, 10.8, 0.6, '#ffffff', '#8a5a10', 0.7); rr(g, -4.4, -2.6, 8.8, 2.6, 0.6, '#ffffff', '#8a5a10', 0.7); rr(g, 6, -2, 4, 4, 1, '#fff0b0', undefined, 0.9); }],
    splinter: [12, 10, (g) => path(g, [[-5, -1], [1, -4], [5, 1], [-1, 3.4]], '#d8dde4', LINE, 0.9)],
  },
};
