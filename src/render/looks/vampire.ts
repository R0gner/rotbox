/**
 * The vampire: black cape with red lining, pale face, red eyes. What flows to him is seen as drops of blood, the less
 * health he has the brighter he glows. Bat form is a swarm that flaps, blood nova a red wave that runs back into him.
 */
import { byTier, NOVA, ZOMBIES, batSeconds, bloodlust, weaponAt } from '../../sim/content';
import { tierOf } from '../levels';
import type { Player, Sim } from '../../sim/sim';
import { effect } from '../../voices';
import { S, circle, rr, shade, type Ctx } from '../draw';
import { LAYER } from '../figure';
import type { Renderer } from '../renderer';
import type { Look } from './types';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const BLOOD = 0xd01428, RED = 0xff1a2e;

function path(g: Ctx, points: readonly (readonly [number, number])[], fill: string, line = '', lw = 1.2): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = lw; g.strokeStyle = line; g.stroke(); }
}

/** Collar at the left, the hem with its points at the right. It is worn turned around, so the hem trails behind. */
function cape(g: Ctx): void {
  const outline = [[-19, -10], [-2, -18], [22, -23], [16, -13], [24, -7], [15, 0], [24, 7], [16, 13], [22, 23], [-2, 18], [-19, 10]] as const;
  path(g, outline, '#b0101f', '#14060a', 1.6);
  // Black on the outside, the red lining shows along the edges and the hem
  path(g, [[-19, -8], [-2, -14], [17, -17], [12, -10], [19, -5], [11, 0], [19, 5], [12, 10], [17, 17], [-2, 14], [-19, 8]], '#140f18');
  for (const s of [-1, 1]) path(g, [[-14, s * 4], [12, s * 9], [-4, s * 7]], '#2b2133');
}

function head(g: Ctx): void {
  // High collar, pointing back
  for (const s of [-1, 1]) path(g, [[2, s * 8], [-14, s * 14], [-9, s * 4]], '#c41426', '#14060a');
  rr(g, -8, -8, 16, 16, 5.5, shade(g, 12, '#f4f0f6', '#b9aec2'));
  // Slicked back, with a widow's peak
  path(g, [[5, -6.5], [1, -3], [6, 0], [1, 3], [5, 6.5], [-2, 8.4], [-9, 6], [-11, 0], [-9, -6], [-2, -8.4]], '#171219', '#08060a', 1);
  g.strokeStyle = '#5a4d6a'; g.lineWidth = 1;
  for (const y of [-4.5, 0, 4.5]) { g.beginPath(); g.moveTo(2, y * 0.6); g.quadraticCurveTo(-3, y, -9, y * 0.8); g.stroke(); }
  for (const s of [-1, 1]) circle(g, 5.6, s * 3.4, 1.7, '#ff1c2c');
}

/** One hand: a pale palm with four long nails. The other one is drawn mirrored. */
function claws(g: Ctx): void {
  for (const [y, long] of [[-6, 22], [-2, 26], [2, 26.5], [6, 23]] as const) {
    g.beginPath();
    g.moveTo(3, y * 0.6 - 1.5);
    g.quadraticCurveTo(long * 0.6, y * 1.25 - 2.2, long, y * 0.95 - 2.5);
    g.quadraticCurveTo(long * 0.6, y * 1.25 + 1.2, 4, y * 0.6 + 1.5);
    g.closePath();
    g.fillStyle = '#f4eef8'; g.fill();
    g.lineWidth = 0.9; g.strokeStyle = '#2a1826'; g.stroke();
  }
  circle(g, 2, 0, 4.4, '#e9e3ee', 1.2);
}

/** Only the shaft, the blade is a picture of its own */
function scythe(g: Ctx): void {
  rr(g, -9, -1.7, 86, 3.4, 1.5, '#4a2f22');
  for (const x of [1, 20]) rr(g, x, -2.3, 5, 4.6, 1.2, '#2a1a16', undefined, 0.9);
}
/** The origin sits on the end of the shaft, the point goes to the left of whoever holds it */
function scytheBlade(g: Ctx): void {
  g.beginPath();
  g.moveTo(-5, 4);
  g.quadraticCurveTo(7, 2, 5, -8);
  g.quadraticCurveTo(1, -26, -19, -35);
  g.quadraticCurveTo(-7, -21, -6, -7);
  g.closePath();
  g.fillStyle = '#d5dbe6'; g.fill();
  g.lineWidth = 1.4; g.strokeStyle = '#1a1220'; g.stroke();
  g.beginPath(); g.moveTo(-18, -34); g.quadraticCurveTo(-7, -21, -6, -7); g.lineWidth = 1.8; g.strokeStyle = '#c4182a'; g.stroke();
  circle(g, 0, 0, 3.2, '#8d1420', 1);
}

/** Seen from above, flying to the right: long pointed wings with a scalloped back edge. up: the middle of the beat */
function bat(g: Ctx, up: boolean): void {
  for (const s of [-1, 1]) {
    const at = (x: number, y: number): [number, number] => [up ? x + Math.max(0, y - 3) * 0.3 : x, s * (up ? y * 0.68 : y)];
    g.beginPath();
    g.moveTo(...at(2, 1.5));
    g.lineTo(...at(7, 9));
    g.quadraticCurveTo(...at(4, 14), ...at(-5, 18));
    g.quadraticCurveTo(...at(-1, 13), ...at(-7, 11.5));
    g.quadraticCurveTo(...at(-1, 9), ...at(-7, 6));
    g.quadraticCurveTo(...at(-2, 4), ...at(-4, 1.5));
    g.closePath();
    g.fillStyle = '#3a1830'; g.fill();
    g.lineWidth = 1.1; g.strokeStyle = '#ff4458'; g.stroke();
    // The bone along the front
    g.beginPath(); g.moveTo(...at(2, 1.5)); g.lineTo(...at(6, 9)); g.lineTo(...at(-4, 17)); g.lineWidth = 1.2; g.strokeStyle = '#0c060e'; g.stroke();
  }
  g.beginPath(); g.ellipse(-1, 0, 5.5, 2.6, 0, 0, 7); g.fillStyle = '#0c060e'; g.fill();
  circle(g, 4.5, 0, 3, '#0c060e');
  for (const s of [-1, 1]) { path(g, [[4, s * 1.2], [10, s * 4], [6, s * 0.4]], '#0c060e'); circle(g, 5.8, s * 1.3, 1, '#ff3040'); }
}

function drop(g: Ctx): void {
  g.beginPath();
  g.moveTo(-7, 0);
  g.quadraticCurveTo(-1, -3.4, 2, -3.4);
  g.arc(2, 0, 3.4, -Math.PI / 2, Math.PI / 2);
  g.quadraticCurveTo(-1, 3.4, -7, 0);
  g.fillStyle = '#e0182c'; g.fill();
  circle(g, 3, -1, 1, '#ffb0b8');
}

interface Drop { x: number; y: number; vx: number; vy: number; age: number }
/** By who is drinking */
const flows = new WeakMap<Player, Drop[]>();
const MAX_DROPS = 40;

export function bleed(p: Player, x: number, y: number, n: number): void {
  let list = flows.get(p);
  if (!list) flows.set(p, (list = []));
  for (let k = 0; k < n && list.length < MAX_DROPS; k++) {
    const a = rand(0, 6.28), v = rand(60, 200);
    list.push({ x: x + rand(-5, 5), y: y + rand(-5, 5), vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: rand(-0.05, 0) });
  }
}

/** Claws and scythe drink with every hit: drops from those just struck */
function sip(sim: Sim, p: Player, reach: number, arc: number): void {
  let left = 3;
  for (let i = 0; i < sim.zn && left > 0; i++) {
    const dx = sim.zx[i]! - p.x, dy = sim.zy[i]! - p.y, d = Math.hypot(dx, dy);
    if (d > reach + ZOMBIES[sim.ztype[i]!]!.radius + 14 || Math.cos(Math.atan2(dy, dx) - p.face) < Math.cos(Math.min(Math.PI, arc / 2 + 0.3))) continue;
    bleed(p, sim.zx[i]!, sim.zy[i]!, 1);
    left--;
  }
}

/** Where the drops are now. They burst out first and are then drawn to whoever drinks them. */
function flow(r: Renderer, p: Player, x: number, y: number, dt: number): void {
  const list = flows.get(p);
  if (!list) return;
  const tex = r.atlas.extra.vampireDrop!;
  let n = 0;
  for (const d of list) {
    d.age += dt;
    if (d.age > 1.4) continue;
    const dx = x - d.x, dy = y - d.y, far = Math.hypot(dx, dy) || 1;
    if (far < 14) {
      r.glow.put(r.atlas.glow, x, y, 0, 0.45, 0.45, RED, 0.6);
      continue;
    }
    const turn = 1 - Math.exp(-(3 + d.age * 22) * dt), speed = 220 + d.age * 900;
    d.vx += ((dx / far) * speed - d.vx) * turn;
    d.vy += ((dy / far) * speed - d.vy) * turn;
    const step = Math.min(1, far / (Math.hypot(d.vx, d.vy) * dt || 1));
    d.x += d.vx * dt * step; d.y += d.vy * dt * step;
    const a = Math.atan2(d.vy, d.vx);
    r.fxBatch.put(tex, d.x, d.y, a, 1.25);
    r.glow.put(r.atlas.glow, d.x, d.y, 0, 0.2, 0.2, RED, 0.55);
    list[n++] = d;
  }
  list.length = n;
}

/** Seven bats around the place the player is at, spreading out from it in the first moments */
export function swarm(r: Renderer, p: Player, x: number, y: number): void {
  const since = Math.max(0, batSeconds(p.abilities[0].tier) - p.form), spread = Math.min(1, 0.25 + since * 5);
  const heading = p.moving ? p.dashA : p.face, t = r.time;
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + t * (i % 2 ? 2.2 : 1.7), far = (i ? 25 + (i % 3) * 12 + Math.sin(t * 7 + i * 2) * 4 : 0) * spread;
    const bx = x + Math.cos(a) * far, by = y + Math.sin(a) * far * 0.8, beat = Math.sin(t * 30 + i * 1.9);
    const rot = heading + Math.sin(t * 9 + i * 3) * 0.35, size = i ? 0.95 + (i % 3) * 0.08 : 1.3;
    r.shadows.put(r.atlas.shadow, bx + 9, by + 16, 0, 0.3, 0.3, 0xffffff, 0.7);
    r.glow.put(r.atlas.glow, bx, by, 0, 0.3, 0.3, RED, 0.18);
    r.fxBatch.put(r.atlas.extra[beat > 0 ? 'vampireBatUp' : 'vampireBat']!, bx, by, rot, size, size * (0.85 + 0.15 * Math.abs(beat)));
  }
}

export function burstOfBats(r: Renderer, x: number, y: number): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + rand(-0.3, 0.3), v = rand(150, 320);
    r.emit({ tex: r.atlas.extra[i % 2 ? 'vampireBat' : 'vampireBatUp']!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, life: rand(0.3, 0.5), size: rand(0.6, 0.9), drag: 4 });
  }
  for (let i = 0; i < 7; i++) r.emit({ tex: r.atlas.smoke, x: x + rand(-12, 12), y: y + rand(-12, 12), life: 0.5, size: 0.7, grow: 1.2, alpha: 0.65, tint: 0x1c0c20 });
}

/** Who was in bat form in the last frame, for the puff at the landing */
const flying = new WeakSet<Player>();

export const vampire: Look = {
  character: { build: [13, 15, 0], head },
  weapons: { claws, scythe },
  textures: {
    vampireCape: [48, 48, cape],
    vampireBat: [30, 40, (g) => bat(g, false)],
    vampireBatUp: [30, 40, (g) => bat(g, true)],
    vampireDrop: [16, 10, drop],
    scytheBlade: [44, 76, scytheBlade],
  },
  abilities: {
    bats(r, e) {
      burstOfBats(r, e.x, e.y);
    },
    bloodnova(r, e, p) {
      const radius = byTier(NOVA.radius, NOVA.perTier, p?.abilities[1].tier ?? 1), size = radius / 48;
      // Out and straight back in
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.22, size: 0.4, grow: (size - 0.4) / 0.22, tint: 0xb00018, glow: true, alpha: 0.6, drag: 0 });
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.5, size, grow: -size / 0.5, tint: 0xc00c20, glow: true, alpha: 0.7, drag: 0 });
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.45, size: size * 1.2, grow: -size, tint: 0x900010, glow: true, alpha: 0.55, drag: 0 });
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * 6.28, far = radius * rand(0.55, 1), life = rand(0.28, 0.45);
        r.emit({ tex: r.atlas.extra.vampireDrop!, x: e.x + Math.cos(a) * far, y: e.y + Math.sin(a) * far, vx: (-Math.cos(a) * far) / life, vy: (-Math.sin(a) * far) / life, rot: a + Math.PI, life, size: rand(0.9, 1.6), drag: 0 });
      }
      r.light(e.x, e.y, radius * 4, 0xff2030, 0.5);
      r.shake = Math.min(18, r.shake + 7);
    },
  },
  strikes: {
    // Four scratches next to each other, across the way of the hand
    claws(r, p, marks) {
      for (const m of marks) {
        const a = Math.atan2(m.y - p.y, m.x - p.x), across = a + Math.PI / 2 + rand(-0.25, 0.25);
        for (let i = 0; i < 4; i++) {
          const d = (i - 1.5) * 5.5;
          r.emit({ tex: r.atlas.cut, x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, rot: across, life: 0.15 + i * 0.02, size: 0.34, grow: 0.5, tint: i % 2 ? 0xff5068 : 0xffe4ea, glow: true, drag: 0 });
        }
      }
    },
    // A deep cut, and everything flies towards the one who reaps
    scythe(r, p, marks) {
      for (const m of marks) {
        const a = Math.atan2(p.y - m.y, p.x - m.x), cx = Math.cos(a), cy = Math.sin(a);
        r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, vx: cx * 150, vy: cy * 150, rot: a + Math.PI / 2, life: 0.22, size: 0.8, grow: 0.6, tint: 0xff4058, glow: true });
        for (let i = 0; i < 4; i++) { const d = a + rand(-0.3, 0.3), v = rand(180, 420); r.emit({ tex: r.atlas.extra.vampireDrop!, x: m.x, y: m.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, rot: d, life: rand(0.16, 0.3), size: rand(0.6, 1), drag: 4 }); }
      }
    },
  },
  events(_r, sim, e) {
    if (e.t === 'leech') return bleed(sim.players[e.player]!, e.x, e.y, 2);
    if (e.t !== 'swing' || !e.hits) return;
    const p = sim.players[e.player];
    if (p?.char !== 'vampire' || p.hp >= p.stats.maxHp) return;
    const w = weaponAt(e.weapon, tierOf(p, e.weapon));
    sip(sim, p, w.range!, w.arc!);
  },
  // Also for those who only bought bat form or the nova
  every(r, _sim, p, v, x, y, dt) {
    flow(r, p, x, y, dt);
    if (p.form > 0 && p.abilities[0].id === 'bats') {
      flying.add(p);
      v.root.visible = false;
      swarm(r, p, x, y);
      return;
    }
    if (!flying.delete(p)) return;
    burstOfBats(r, x, y);
  },
  frame(r, _sim, p, v, x, y) {
    if (p.form > 0) return;
    // The cape hangs behind and sways, more while running
    v.off.texture = r.atlas.extra.vampireCape!;
    v.off.visible = true;
    const low = bloodlust(p), run = p.moving ? 1 : 0;
    v.off.zIndex = LAYER.back;
    // It hangs from the shoulders and goes along with them
    v.off.position.set(v.body.position.x + 1 - run * 3, v.body.position.y);
    v.off.rotation = Math.PI + v.body.rotation * 0.7 + Math.sin(r.time * (3 + run * 9 + low * 4) + p.id) * (0.07 + run * 0.14);
    v.off.scale.set((1 / S) * (1 + run * 0.14 + Math.sin(r.time * 13) * 0.05 * run), (1 / S) * (1 - run * 0.1));
    // Hunger: the less is left, the redder
    if (low < 0.12) return;
    const beat = 0.5 + 0.5 * Math.sin(r.time * (6 + 10 * low)), size = 0.85 + 0.55 * low + 0.1 * beat;
    r.glow.put(r.atlas.glow, x, y, 0, size, size, RED, Math.min(0.85, low * (0.65 + 0.3 * beat)));
    r.glow.put(r.atlas.eyes, x + Math.cos(p.face) * 7, y + Math.sin(p.face) * 7, p.face, 1.1, 1.1, RED, low);
    if (low > 0.45) r.glow.put(r.atlas.ring, x, y, 0, 0.6 + 0.08 * beat, 0.6 + 0.08 * beat, RED, (low - 0.45) * 1.4);
    if (low > 0.3 && p.moving && Math.random() < low * 0.6) r.emit({ tex: r.atlas.glow, x: x + rand(-8, 8), y: y + rand(-8, 8), life: 0.3, size: 0.3 * low + 0.1, tint: BLOOD, glow: true, alpha: 0.7 });
  },
  weaponSounds: {
    // Three fingers, one after the other, and cloth and skin tearing
    claws: {
      swing: effect('swing', 0.17, (s) => { for (let i = 0; i < 3; i++) s.burst(0.09, 0.45, 'bandpass', 1050 + i * 250, 2700, 1.8, i * 0.022, 0.03); }),
      strike: effect('strike', 0.24, (s) => {
        for (let i = 0; i < 3; i++) s.burst(0.05, 0.6, 'bandpass', 2500 - i * 350, 1000, 1.3, i * 0.024, 0.004);
        s.thump(205, 95, 0.08, 0.6); s.squelch(0.15, 0.6, 1050, 0.03);
      }, { trim: -2 }),
    },
    // A long arc that takes everything along
    scythe: {
      swing: effect('swing', 0.5, (s) => { s.burst(0.42, 0.6, 'bandpass', 430, 2300, 1.8, 0, 0.17); s.ring(1720, 0.4, 0.05, 0.09, [1, 1.51, 2.76]); }, { trim: 2 }),
      strike: effect('strike', 0.46, (s) => {
        s.burst(0.09, 0.6, 'bandpass', 3700, 1100, 0.9); s.ring(1420, 0.4, 0.08, 0, [1, 1.51, 2.76]);
        s.driven(2, 0.75, (d) => d.thump(155, 68, 0.18, 1, 0.01)); s.squelch(0.24, 0.65, 780, 0.03);
      }, { room: 'near' }),
    },
  },
  sounds: {
    // Leathery wings, quickly after one another, and two thin squeaks
    bats: effect('skill', 0.75, (s) => {
      for (let i = 0; i < 10; i++) s.burst(0.075, 0.6 - i * 0.045, 'bandpass', 480 + (i % 3) * 140, 260, 1.3, i * 0.06, 0.018);
      s.tone('sine', 3000, 3900, 0.06, 0.05, 0.05, { attack: 0.01 }); s.tone('sine', 3500, 2600, 0.08, 0.045, 0.21, { attack: 0.01 });
      s.thump(190, 85, 0.12, 0.4);
    }),
    // Sucked in from all sides, then a heartbeat
    bloodnova: effect('special', 1, (s) => {
      s.burst(0.32, 0.45, 'bandpass', 220, 1900, 1.8, 0, 0.27); s.tone('sine', 70, 190, 0.3, 0.3, 0, { attack: 0.24, fm: [1.41, 1.5] });
      s.driven(3, 0.9, (d) => { d.thump(150, 48, 0.32, 1.2, 0.31, 0.08); d.burst(0.25, 1.1, 'lowpass', 2000, 200, 0.8, 0.31); });
      s.squelch(0.3, 1, 650, 0.33); s.thump(125, 50, 0.3, 0.9, 0.54, 0.07);
    }, { room: 'far', trim: 1 }),
  },
};
