import { effect } from '../../voices';
import { RISEN, SOULS, UNITS, ghost, raiseReach, raiseWindow, wraithSeconds } from '../../sim/content';
import { rising } from '../../sim/corpses';
import { climbing } from '../../sim/levels/undead';
import { abilityWait, type Player, type Sim } from '../../sim/sim';
import type { Unit } from '../../sim/units';
import { circle, rr, shade, type Ctx } from '../draw';
import type { PlayerView, Renderer } from '../renderer';
import type { Look } from './types';

const SOUL = 0x5dffa0, PALE = 0xd8ffe8;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Closed shape through the points, x and y in turn */
export function shape(g: Ctx, points: number[], fill: string | CanvasGradient, line = '#0a0710', lw = 1.5): void {
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.lineWidth = lw; g.strokeStyle = line; g.stroke();
}
export function bone(g: Ctx, x0: number, y0: number, x1: number, y1: number, w = 2.6): void {
  g.lineCap = 'round';
  for (const [c, lw] of [['#17140f', w + 1.8], ['#efe8d3', w]] as const) {
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
}
export function skull(g: Ctx, x: number, y: number, r: number): void {
  circle(g, x, y, r, '#f4eedc', 1.3);
  rr(g, x + r * 0.5, y - r * 0.55, r * 0.8, r * 1.1, r * 0.25, '#e3dcc4', '#17140f', 1);
  for (const s of [-1, 1]) circle(g, x + r * 0.45, y + s * r * 0.4, r * 0.27, '#12201a');
}
function colossusArt(g: Ctx): void {
  for (const s of [-1, 1]) {
    bone(g, -7, s * 8, -15, s * 11, 5); bone(g, 0, s * 17, 11, s * 20, 5.5); bone(g, 11, s * 20, 21, s * 13, 4.5);
    for (const d of [-4, 0, 4]) bone(g, 21, s * 13, 27, s * 13 + d, 2);
    shape(g, [-6, s * 13, 4, s * 15, -9, s * 25, -3, s * 18], '#cfc6a8');
  }
  bone(g, -15, 0, 4, 0, 6);
  for (const x of [-9, -2, 5]) bone(g, x, -12, x, 12, 3.8);
  bone(g, 2, -17, 2, 17, 5);
  circle(g, -2, 0, 4.5, '#37e58a', 1);
  for (const s of [-1, 1]) shape(g, [4, s * 6, 9, s * 8, 19, s * 15, 12, s * 4], '#b9ae8c');
  skull(g, 7, 0, 9.5);
}

/** Orbiting and incoming souls of one necromancer. Only for the display. */
interface Souls { had: number; fly: { x: number; y: number; t: number; bend: number }[] }
const souls = new WeakMap<Player, Souls>();
const soulsOf = (p: Player) => souls.get(p) ?? souls.set(p, { had: p.souls, fly: [] }).get(p)!;
/** Players shown as a ghost at the moment, with the colour to give back */
const ghosts = new WeakMap<Player, number>();
/** Everything in the colour of the player */
const sleeves = (v: PlayerView) => [v.body, ...v.arms.flatMap(([upper, fore]) => [upper, fore])];

export function wisp(r: Renderer, x: number, y: number, size: number, alpha: number, tint = SOUL): void {
  r.glow.put(r.atlas.glow, x, y, 0, size * 0.3, size * 0.3, tint, 0.85 * alpha);
  r.glow.put(r.atlas.dot, x, y, 0, size * 0.62, size * 0.62, PALE, alpha);
}

function orbit(r: Renderer, p: Player, x: number, y: number, dt: number): void {
  const s = soulsOf(p);
  s.had = p.souls;
  // Weak zombies leave only a part of a soul
  const whole = Math.floor(p.souls + 1e-3);
  for (let k = 0; k < whole; k++) {
    const a = r.time * 2.4 + (k / whole) * Math.PI * 2, far = 33 + Math.sin(r.time * 4 + k * 2) * 2.5;
    for (let tail = 2; tail >= 0; tail--) wisp(r, x + Math.cos(a - tail * 0.17) * far, y + Math.sin(a - tail * 0.17) * far, 0.8 - tail * 0.2, 1 - tail * 0.3);
  }
  // A full set burns brighter
  if (p.souls >= SOULS.max) r.glow.put(r.atlas.ring, x, y, 0, 0.55, 0.55, SOUL, 0.3 + 0.15 * Math.sin(r.time * 6));
  s.fly = s.fly.filter((f) => (f.t += dt / 0.45) < 1);
  for (const f of s.fly) {
    const k = f.t * f.t, arc = Math.sin(f.t * Math.PI) * f.bend, a = Math.atan2(y - f.y, x - f.x) + Math.PI / 2;
    const at = { x: f.x + (x - f.x) * k + Math.cos(a) * arc, y: f.y + (y - f.y) * k + Math.sin(a) * arc };
    wisp(r, at.x, at.y, 1.5, 1);
    if (dt > 0) r.emit({ tex: r.atlas.glow, x: at.x, y: at.y, life: 0.25, size: 0.13, tint: SOUL, glow: true, alpha: 0.8 });
  }
}

/** Three ragged ends of the robe that sway behind, and green eyes in the dark */
function robe(r: Renderer, p: Player, x: number, y: number, speed: number, tint: number, alpha: number): void {
  const pace = p.moving ? 11 : 2.6, sway = p.moving ? 0.28 : 0.09;
  for (const [n, side] of [-1, 1, 0].entries()) {
    const a = p.face + side * 0.55 + Math.sin(r.time * pace + n * 2.1) * sway;
    const len = (side ? 1.15 : 1.35) * (1 + 0.2 * speed) + Math.sin(r.time * pace * 1.3 + n) * 0.07;
    r.things.put(r.atlas.extra.necroTail!, x - Math.cos(p.face) * 4, y - Math.sin(p.face) * 4, a, len, 1, tint, alpha, 1, 0.5);
  }
  const cx = Math.cos(p.face), cy = Math.sin(p.face);
  for (const s of [-1, 1]) r.glow.put(r.atlas.glow, x + cx * 6 - cy * s * 3.2, y + cy * 6 + cx * s * 3.2, 0, 0.11, 0.11, SOUL, alpha);
}

function burst(r: Renderer, x: number, y: number, n: number, speed: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), v = rand(0.4, 1) * speed;
    r.emit({ tex: r.atlas.glow, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.3, 0.7), size: rand(0.12, 0.3), tint: i % 3 ? SOUL : PALE, glow: true, drag: 5 });
  }
}

/** Zombies in the colour of soul fire, the boss as a heap of bones */
const RAISED = 0x74ffb4, COLOSSUS = 5;
const bodyOf = (r: Renderer, type: number, step: number) => (type === COLOSSUS ? r.atlas.extra.colossus! : r.atlas.zombies[type]![step & 3]!);

/** eyes and tint: how its level changes it */
export function raisedUnit(r: Renderer, u: Unit, x: number, y: number, eyes = PALE, light = RAISED): void {
  const type = RISEN.indexOf(u.kind), bones = type === COLOSSUS, size = UNITS[u.kind].radius / 13, A = r.atlas, tint = bones ? 0xffffff : light, deep = climbing(u);
  if (deep) {
    // A hole in the ground, green light from below, and the body turns its way up
    const k = 1 - deep, up = 0.3 + 0.7 * k;
    r.things.put(A.extra.grave!, x, y, u.id, size * Math.min(1, k * 3));
    r.glow.put(A.glow, x, y, 0, size * (1 - k * 0.6), size * (1 - k * 0.6), SOUL, 0.7);
    r.zombies.put(bodyOf(r, type, 0), x + rand(-1.5, 1.5), y + rand(-1.5, 1.5), u.face + (1 - k) * 2.2, up, up, tint, Math.min(1, k * 2.5));
    if (Math.random() < 0.5) r.emit({ x: x + rand(-12, 12) * size, y: y + rand(-12, 12) * size, vx: rand(-70, 70), vy: rand(-110, 20), life: rand(0.25, 0.5), size: rand(0.4, 0.9), tint: 0x6b5236 });
    return;
  }
  const walking = u.x !== u.px || u.y !== u.py, rot = u.face + (walking ? Math.sin(r.time * 11 + u.id * 2) * 0.1 : 0);
  // Flickers shortly before it crumbles
  const alpha = u.hp / u.max < 0.15 && r.time % 0.25 < 0.1 ? 0.4 : 1, body = bodyOf(r, type, walking ? Math.floor(r.time * 9 + u.id) : 0);
  r.glow.put(A.ring, x, y, 0, 0.32 * size, 0.32 * size, SOUL, 0.28 * alpha);
  r.zombies.put(body, x, y, rot, 1, 1, tint, alpha);
  // The same once more as light: it burns from the inside
  if (!bones) r.glow.put(body, x, y, rot, 1.04, 1.04, SOUL, (0.13 + 0.05 * Math.sin(r.time * 7 + u.id)) * alpha);
  const cx = Math.cos(rot), cy = Math.sin(rot), ahead = bones ? 11.5 : 7 * size, apart = bones ? 3.8 : 3.4 * size;
  for (const s of [-1, 1]) r.glow.put(A.glow, x + cx * ahead - cy * s * apart, y + cy * ahead + cx * s * apart, 0, 0.08 * size, 0.08 * size, eyes, 0.9 * alpha);
  if (Math.random() < 0.12) r.emit({ tex: A.glow, x: x + rand(-9, 9) * size, y: y + rand(-9, 9) * size, vy: rand(-55, -25), life: rand(0.3, 0.6), size: rand(0.1, 0.2), tint: SOUL, glow: true, drag: 1 });
  r.lights.put(A.glow, x, y, 0, 1.6 * size, 1.6 * size, SOUL, 0.35);
}

/** What the key would bring back glows faintly where it fell, only for whoever can do it */
function restless(r: Renderer, sim: Sim, p: Player): void {
  if (!r.isOwn(p)) return;
  const { tier } = p.abilities[1], ready = abilityWait(p, 1) <= 0 ? 1 : 0.35;
  for (const c of rising(sim, p)) {
    const left = Math.min(1, (raiseWindow(tier) - c.age) * 1.5, c.age * 4), beat = 0.8 + 0.2 * Math.sin(r.time * 4 + c.x), size = UNITS[RISEN[c.type]!].radius / 13;
    r.glow.put(bodyOf(r, c.type, 1), c.x, c.y, c.x + c.y, 1, 1, SOUL, 0.42 * left * beat * ready);
    r.glow.put(r.atlas.glow, c.x, c.y, 0, 0.55 * size, 0.55 * size, SOUL, 0.3 * left * beat * ready);
  }
}

/** Bones fly apart and stay lying */
function collapse(r: Renderer, x: number, y: number, size: number): void {
  for (let i = 0; i < 9 * size; i++) {
    const a = rand(0, 6.28), v = rand(40, 190) * Math.sqrt(size);
    r.emit({ tex: i ? r.atlas.gib[2]! : r.atlas.extra.skullbit!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rand(-12, 12), life: rand(0.35, 0.7), size: rand(0.8, 1.2) * Math.sqrt(size), drag: 5, stain: true });
  }
  r.emit({ tex: r.atlas.glow, x, y, vy: -55, life: 0.6, size: 0.45 * size, tint: SOUL, glow: true, drag: 1 });
  for (let i = 0; i < 4; i++) r.dust(x, y);
}

/** A green bolt with a tail of embers */
export function bolt(r: Renderer, x: number, y: number, a: number, size: number, tint = SOUL): void {
  r.glow.put(r.atlas.bullet, x, y, a, size, size * 2.2, tint, 0.85, 1, 0.5);
  wisp(r, x, y, size * 1.6, 1, tint);
  r.lights.put(r.atlas.glow, x, y, 0, 1.3 * size, 1.3 * size, tint, 0.45);
  if (Math.random() < 0.3) r.emit({ tex: r.atlas.glow, x: x + rand(-3, 3), y: y + rand(-3, 3), life: rand(0.18, 0.35), size: 0.11 * size, tint, glow: true });
}

function flash(r: Renderer, e: { x: number; y: number }, size: number): void {
  r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.12, size: 0.6 * size, tint: SOUL, glow: true });
  r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.16, size: 0.08 * size, grow: 1.5 * size, tint: PALE, glow: true });
}

export const necromancer: Look = {
  // A hunched hood with a long tip, nothing but darkness and two green eyes inside
  character: { build: [13, 15, 0], head: (g) => {
    shape(g, [-17, -13, -8, -15, 3, -12, 6, 0, 3, 12, -8, 15, -17, 13, -13, 7, -19, 3, -13, -1, -19, -6, -13, -9], shade(g, 22, '#3b2a55', '#170f24'));
    g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(-9, -12, 1, -11); g.quadraticCurveTo(11, -8, 11, 0); g.quadraticCurveTo(11, 8, 1, 11); g.quadraticCurveTo(-9, 12, -20, 0); g.closePath();
    g.fillStyle = shade(g, 17, '#6b4a94', '#2b1c42'); g.fill(); g.lineWidth = 1.7; g.strokeStyle = '#0a0710'; g.stroke();
    g.beginPath(); g.moveTo(-17, 0); g.lineTo(-3, 0); g.lineWidth = 1.2; g.strokeStyle = 'rgba(190,150,235,.5)'; g.stroke();
    g.beginPath(); g.ellipse(4.5, 0, 5.6, 7, 0, 0, 7); g.fillStyle = '#06040a'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#9b76c9'; g.stroke();
    for (const s of [-1, 1]) { circle(g, 6.4, s * 3.1, 2.1, '#3dff8e'); circle(g, 6.8, s * 3.1, 1, '#e8fff0'); }
  } },
  weapons: {
    wand: (g) => { bone(g, -3, 0, 17, 0, 3); for (const s of [-1, 1]) bone(g, 16, 0, 22, s * 4, 2); circle(g, 22, 0, 3.6, '#5dffa0', 1); },
    skullstaff: (g) => { rr(g, -10, -1.7, 36, 3.4, 1.4, '#4a3425'); skull(g, 29, 0, 6.5); for (const s of [-1, 1]) circle(g, 32, s * 2.6, 1.4, '#5dffa0'); },
    soulstorm: (g) => {
      rr(g, -10, -1.8, 38, 3.6, 1.5, '#1d1526');
      for (const s of [-1, 1]) shape(g, [25, s * 2, 34, s * 11, 49, s * 6, 37, s * 7, 32, s * 2], '#e6dcc3', '#17140f', 1.1);
      circle(g, 35, 0, 6.5, '#37e58a', 1.2); circle(g, 35, 0, 3, '#e8fff0'); skull(g, 12, 0, 3.6);
    },
  },
  textures: {
    colossus: [64, 60, (g) => { g.translate(-3, 0); colossusArt(g); }],
    skullbit: [16, 16, (g) => skull(g, -1, 0, 5)],
    grave: [44, 44, (g) => {
      for (let i = 0; i < 11; i++) { const a = i * 0.571, d = 13 + (i % 3) * 2; circle(g, Math.cos(a) * d, Math.sin(a) * d, 4 + (i % 2) * 1.6, i % 2 ? '#4a3723' : '#5d462c', 1); }
      circle(g, 0, 0, 11, '#140e09', 1.4);
    }],
    // Narrow where it hangs on the right, torn at the free end
    necroTail: [28, 14, (g) => shape(g, [13, -3.5, 4, -6.3, -13, -6, -8, -2, -13, 0.5, -7, 2.5, -12, 6.3, 4, 6.3, 13, 3.5], '#3d2860', '#8a68b8', 1.4)],
  },
  units: Object.fromEntries(RISEN.map((kind) => [kind, (r: Renderer, u: Unit, x: number, y: number) => raisedUnit(r, u, x, y)])),
  broken: Object.fromEntries(RISEN.map((kind) => {
    const size = UNITS[kind].radius / 13;
    return [kind, (r: Renderer, e: { x: number; y: number }) => { collapse(r, e.x, e.y, size); if (size > 1.5) r.shake = Math.min(14, r.shake + 3); }];
  })),
  abilities: {
    raise: (r, e, p) => {
      const reach = raiseReach(p.abilities[1].tier) / 57; // the ring is that wide at size 1
      r.shake = Math.min(14, r.shake + 5);
      r.light(e.x, e.y, 460, SOUL, 0.7);
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.45, size: 0.2, grow: (reach - 0.2) / 0.45, tint: SOUL, glow: true });
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.35, size: 2, tint: SOUL, glow: true, alpha: 0.7 });
      burst(r, e.x, e.y, 22, 420);
    },
    wraith: (r, e) => {
      r.light(e.x, e.y, 340, SOUL, 0.4);
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: 0.9, grow: -2.4, tint: SOUL, glow: true });
      for (let i = 0; i < 10; i++) r.emit({ tex: r.atlas.smoke, x: e.x + rand(-10, 10), y: e.y + rand(-10, 10), vx: rand(-80, 80), vy: rand(-80, 80), life: rand(0.4, 0.8), size: 0.6, grow: 1, alpha: 0.6, tint: 0x3fae74 });
    },
  },
  sounds: {
    // A deep groan from the ground, bones rattling, a cold chord above
    raise: effect('special', 1.35, (s) => {
      s.driven(2.5, 0.7, (d) => d.growl(58, 92, 1, 0.8, [290, 640, 1200], 0, 0.3));
      s.grains(14, 0.75, 0.4, 750, 2300, 0.14, 8, 0.035); s.burst(0.7, 0.35, 'lowpass', 220, 600, 1, 0, 0.3);
      for (const f of [220, 261.6, 329.6]) s.tone('sine', f, f * 1.02, 1.1, 0.09, 0.12, { attack: 0.25, fm: [2.01, 0.6] });
    }, { room: 'far', trim: -1, variants: 2 }),
    wraith: effect('skill', 1, (s) => {
      s.burst(0.85, 0.5, 'bandpass', 350, 1300, 3.5, 0, 0.3); s.burst(0.6, 0.25, 'bandpass', 1500, 600, 4, 0.15, 0.15);
      for (const f of [587, 594]) s.tone('sine', f, f / 3, 0.85, 0.16, 0, { attack: 0.08, fm: [1.41, 0.35] });
    }, { room: 'far' }),
  },
  shots: { wand: (r, e) => flash(r, e, 0.8), skullstaff: (r, e) => flash(r, e, 1.3), soulstorm: (r, e) => flash(r, e, 1.6) },
  weaponSounds: {
    // Glassy and hollow, a small push behind it
    wand: { shot: effect('gun', 0.34, (s) => { s.tone('sine', 640, 330, 0.24, 0.5, 0, { drop: 0.1, fm: [2.76, 1.3] }); s.thump(220, 100, 0.08, 0.4); s.burst(0.16, 0.2, 'bandpass', 2300, 800, 1.8, 0, 0.012); }, { trim: -4 }) },
    skullstaff: { shot: effect('gun', 0.6, (s) => {
      s.driven(2.2, 0.8, (d) => { d.tone('sine', 300, 98, 0.42, 0.8, 0, { drop: 0.16, fm: [1.41, 1.6] }); d.thump(190, 72, 0.2, 0.7); });
      s.grains(4, 0.12, 0.25, 800, 2000, 0.01, 7, 0.035); s.burst(0.4, 0.2, 'bandpass', 850, 300, 2, 0.02, 0.04);
    }, { room: 'near' }) },
    // Four souls at once, none quite in tune with the others
    soulstorm: { shot: effect('gun', 0.65, (s) => {
      for (let i = 0; i < 4; i++) s.tone('sine', 370 + i * 97, 520 + i * 61, 0.45, 0.18, i * 0.022, { attack: 0.03, fm: [1.41, 0.9] });
      s.burst(0.5, 0.35, 'bandpass', 600, 1900, 2.2, 0, 0.09); s.thump(170, 82, 0.13, 0.5);
    }, { room: 'near', trim: -1, gate: 28 }) },
  },
  bullets: {
    wand: (r, x, y, a) => bolt(r, x, y, a, 0.8),
    raise: (r, x, y, a) => bolt(r, x, y, a, 0.8), // a raised spitter
    skullstaff: (r, x, y, a) => { bolt(r, x, y, a, 1.35); r.fxBatch.put(r.atlas.extra.skullbit!, x, y, a, 1.15, 1.15, 0xbfffd8); },
    soulstorm: (r, x, y, a) => bolt(r, x + Math.cos(a + 1.57) * Math.sin(r.time * 18 + a * 9) * 2.5, y + Math.sin(a + 1.57) * Math.sin(r.time * 18 + a * 9) * 2.5, a, 1),
  },
  frame: (r, _sim, p, _v, x, y, dt) => {
    robe(r, p, x, y, p.moving ? 1 : 0, ghost(p) ? SOUL : 0xffffff, ghost(p) ? 0.45 : 1);
    orbit(r, p, x, y, dt);
  },
  kill: (_r, e, p) => {
    if (p.char !== 'necromancer' || Math.hypot(p.x - e.x, p.y - e.y) > SOULS.range) return;
    const s = soulsOf(p);
    if (s.had < SOULS.max && s.fly.length < 12) s.fly.push({ x: e.x, y: e.y, t: 0, bend: rand(-45, 45) });
  },
  // Half transparent and green as a wraith, with a ring that shrinks as the time runs out
  every: (r, sim, p, v, x, y, dt) => {
    restless(r, sim, p);
    const was = ghosts.get(p);
    if (!ghost(p)) {
      if (was === undefined) return;
      ghosts.delete(p);
      v.head.tint = 0xffffff;
      for (const s of sleeves(v)) s.tint = was;
      for (const [, , hand] of v.arms) hand.tint = 0xffffff;
      for (const f of v.feet) f.visible = true;
      burst(r, x, y, 14, 260);
      return;
    }
    if (was === undefined) ghosts.set(p, Number(v.body.tint));
    v.head.tint = 0x9dffc8;
    for (const s of sleeves(v)) s.tint = SOUL;
    for (const [, , hand] of v.arms) hand.tint = 0x9dffc8;
    for (const f of v.feet) f.visible = false;
    v.root.alpha = 0.5;
    const left = p.form / wraithSeconds(p.abilities[0].tier), a0 = -Math.PI / 2;
    r.glow.put(r.atlas.glow, x, y, 0, 1 + 0.08 * Math.sin(r.time * 9), 1, SOUL, 0.2);
    r.hud.moveTo(x + Math.cos(a0) * 20, y + Math.sin(a0) * 20).arc(x, y, 20, a0, a0 + Math.PI * 2 * Math.min(0.9999, left)).stroke({ width: 2.5, color: SOUL, alpha: 0.9 });
    if (dt > 0 && p.moving) r.emit({ tex: r.atlas.smoke, x: x + rand(-9, 9), y: y + rand(-9, 9), life: rand(0.35, 0.6), size: 0.55, grow: 0.8, alpha: 0.4, tint: 0x3fae74 });
  },
};
