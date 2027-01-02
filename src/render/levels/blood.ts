/** Claws, Scythe, Wraith Walk, Bat Form and Blood Nova at every level. The rules are in src/sim/levels/undead.ts. */
import { ghost } from '../../sim/content';
import { BAT, BLOOD, CLAWS, ELDER, FED, GHOST, HOOKED, LAST, MOON, PROWL, REAPED, REAPER, SCREAM, SHRED, THROWN, WARD, apart, chosen, clots, dueSouls, moon, roosting, sheaf } from '../../sim/levels/undead';
import type { FormEvent, Player, Sim } from '../../sim/sim';
import type { Synth } from '../../synth';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { shape, skull, wisp } from '../looks/necromancer';
import { bleed, burstOfBats, swarm } from '../looks/vampire';
import { memory } from '../memory';
import type { PlayerView, Renderer } from '../renderer';
import type { LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type Strikes = NonNullable<LevelLook['strike']>;
type Frame = NonNullable<LevelLook['frame']>;
const RED = 0xff2a40, FROST = 0xbfeaff, SOUL = 0x5dffa0, DARK = '#14060a';
/** One colour for each last form: the third claw, the thrown blade, the banshee, the court, the moon */
const CRIMSON = 0xff1238, ROSE = 0xff7ab0, ICE = 0xd6f0ff, DUSK = 0xa65cff, MOONLIGHT = 0xff5a2a;

function ring(r: Renderer, x: number, y: number, tint: number, size: number, grow: number, life = 0.25, alpha = 1): void {
  r.emit({ tex: r.atlas.ring, x, y, life, size, grow, tint, alpha, glow: true, drag: 0 });
}
/** Drops that burst out of a place */
function spill(r: Renderer, x: number, y: number, n: number, v: number, size = 1): void {
  for (let i = 0; i < (r.lowEffects ? n / 2 : n); i++) { const a = rnd(0, 6.28), s = rnd(0.3, 1) * v; r.emit({ tex: r.atlas.extra.vampireDrop!, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, rot: a, life: rnd(0.2, 0.42), size: rnd(0.6, 1.1) * size, drag: 4 }); }
}
/** Where the second picture of the weapon is, on the field */
function head(v: PlayerView): { x: number; y: number; a: number } {
  const a = v.root.rotation, c = Math.cos(a), s = Math.sin(a), { x, y } = v.extra.position;
  return { x: v.root.position.x + x * c - y * s, y: v.root.position.y + x * s + y * c, a: a + v.extra.rotation };
}
const owner = (sim: Sim, e: FormEvent): Player | undefined => sim.players[e.player];

// ── Claws ──────────────────────────────────────────────────────────

/** One hand with four nails. tip: the colour they end in */
function hand(g: Ctx, nail: string, tip: string, palm: string, long: number, thick: number): void {
  for (const [y, far] of [[-6, 0.84], [-2, 0.98], [2, 1], [6, 0.86]] as const) {
    const x = long * far, w = thick;
    g.beginPath(); g.moveTo(3, y * 0.6 - w); g.quadraticCurveTo(x * 0.6, y * 1.3 - w * 1.5, x, y * 0.95 - 2.5); g.quadraticCurveTo(x * 0.6, y * 1.3 + w * 0.8, 4, y * 0.6 + w); g.closePath();
    const c = g.createLinearGradient(4, 0, x, 0);
    c.addColorStop(0, nail); c.addColorStop(0.45, nail); c.addColorStop(0.85, tip);
    g.fillStyle = c; g.fill(); g.lineWidth = 0.9; g.strokeStyle = DARK; g.stroke();
  }
  circle(g, 2, 0, 4.6, palm, 1.2);
}
/** Four scratches across the way of the hand, and what runs out of them */
const scratches = (tint: number, drops: number): Strikes => (r, p, marks, _hits, _x, _y, mode) => {
  const deep = mode & FED ? 1.5 : 1;
  for (const m of marks) {
    const a = Math.atan2(m.y - p.y, m.x - p.x), across = a + Math.PI / 2 + rnd(-0.25, 0.25);
    for (let i = 0; i < 4; i++) {
      const d = (i - 1.5) * 5.5 * deep;
      r.emit({ tex: r.atlas.cut, x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, rot: across, life: 0.17 + i * 0.02, size: 0.36 * deep, grow: 0.5, tint: i % 2 ? tint : 0xffe4ea, glow: true, drag: 0 });
    }
    spill(r, m.x, m.y, drops * deep, 150, 0.8);
    if (mode & FED) ring(r, m.x, m.y, tint, 0.2, 2.4, 0.16);
  }
};
/** The deeper the wounds, the faster it drips onto the ground */
const drip: Frame = (r, sim, _p, _v, _x, _y, dt) => {
  let left = r.lowEffects ? 3 : 7;
  for (let i = 0; i < sim.zn && left && dt > 0; i++) {
    const n = sim.zmark[i]!;
    if (!n || Math.random() > n * 0.055) continue;
    left--;
    r.emit({ tex: r.atlas.extra.vampireDrop!, x: sim.zx[i]! + rnd(-7, 7), y: sim.zy[i]! + rnd(-4, 6), vy: 46, rot: Math.PI / 2, life: 0.3, size: rnd(0.7, 1) + n * 0.08, drag: 1 });
  }
};
/** Fed: the nails glow until the swings are used up */
const sated = (tint: number): Frame => (r, sim, p, v, x, y, dt) => {
  drip(r, sim, p, v, x, y, dt);
  const n = p.beat[p.active] & 3;
  if (!n || !v.weapon.visible) return;
  for (const s of [-1, 1]) r.glow.put(r.atlas.glow, x + Math.cos(p.face + s * 0.55) * 23, y + Math.sin(p.face + s * 0.55) * 23, 0, 0.3 + n * 0.07, undefined, tint, 0.4 + n * 0.1);
};
const rake = (s: Synth, f: number, wet: number) => {
  for (let i = 0; i < 3; i++) s.burst(0.05, 0.6, 'bandpass', (2500 - i * 350) * f, 1000 * f, 1.3, i * 0.024, 0.004);
  s.thump(205 * f, 95 * f, 0.08, 0.6); s.squelch(0.15 + wet * 0.08, 0.5 + wet * 0.2, 1050 * f, 0.03);
};

// ── Scythe ─────────────────────────────────────────────────────────

/** The origin sits on the end of the shaft, the point goes to the left */
function crescent(g: Ctx, steel: string, edge: string, wide: number, barbs = 0): void {
  g.beginPath(); g.moveTo(-5, 4); g.quadraticCurveTo(7 + wide, 2, 5 + wide, -8); g.quadraticCurveTo(1 + wide, -26, -19, -35); g.quadraticCurveTo(-7, -21, -6, -7); g.closePath();
  g.fillStyle = steel; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#1a1220'; g.stroke();
  for (let i = 0; i < barbs; i++) { const y = -8 - i * 8, x = 5 + wide - i * (3 + i * 1.6); shape(g, [x - 1, y + 3, x + 7, y - 4, x - 2, y - 4], steel, '#1a1220', 1.1); }
  g.beginPath(); g.moveTo(-18, -34); g.quadraticCurveTo(-7, -21, -6, -7); g.lineWidth = 1.9; g.strokeStyle = edge; g.stroke();
}
function shaft(g: Ctx, wood: string, band: string): void {
  rr(g, -9, -1.8, 86, 3.6, 1.5, wood);
  for (const x of [1, 20, 60]) rr(g, x, -2.5, 4.5, 5, 1.2, band, undefined, 0.9);
}
/** An ear of light on the blade for every head of the last swing, and a small flame for every soul */
const ears = (tint: number): Frame => (r, _sim, p, v, x, y) => {
  if (!v.weapon.visible) return;
  const beat = p.beat[p.active], n = sheaf(beat), souls = dueSouls(beat), at = head(v);
  for (let k = 0; k < n; k++) {
    // Along the back of the blade
    const d = 5 + k * 5.4, bx = 6 - (d * d) / 58, a = at.a, wave = Math.sin(r.time * 5 + k) * 0.15;
    r.glow.put(r.atlas.cut, at.x + Math.cos(a) * bx + Math.sin(a) * d, at.y + Math.sin(a) * bx - Math.cos(a) * d, a - 0.5 + wave, 0.14, 1.2, tint, 0.4);
  }
  if (n) r.glow.put(r.atlas.glow, at.x + Math.sin(at.a) * 16, at.y - Math.cos(at.a) * 16, 0, 0.36 + n * 0.03, undefined, tint, 0.035 * n);
  for (let k = 0; k < souls; k++) {
    const a = r.time * 1.3 + (k / LAST.souls) * Math.PI * 2;
    wisp(r, x + Math.cos(a) * 42, y + Math.sin(a) * 42, souls === LAST.souls ? 1.05 : 0.8, 0.9, tint);
  }
  if (souls === LAST.souls) r.glow.put(r.atlas.ring, x, y, 0, 0.8, 0.8, tint, 0.35 + 0.15 * Math.sin(r.time * 8));
};
const reaped = (tint: number): Strikes => (r, p, marks) => {
  for (const m of marks) {
    const a = Math.atan2(p.y - m.y, p.x - m.x);
    r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, rot: a + Math.PI / 2, life: 0.24, size: 0.9, grow: 0.6, tint, glow: true });
    for (let i = 0; i < 3; i++) { const d = a + rnd(-0.3, 0.3), v = rnd(180, 420); r.emit({ tex: r.atlas.extra.vampireDrop!, x: m.x, y: m.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, rot: d, life: rnd(0.16, 0.3), size: rnd(0.6, 1), drag: 4 }); }
  }
};
/** A thin skull over the one whose time is up, and what is left of them goes to the blade */
const death = (tint: number) => (r: Renderer, e: FormEvent) => {
  r.emit({ tex: r.atlas.extra.dueSkull!, x: e.x, y: e.y - 20, vy: -26, life: 0.6, size: 0.9, grow: 0.25, alpha: 0.95, drag: 1 });
  r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, vx: Math.cos(e.a) * e.n * 6, vy: Math.sin(e.a) * e.n * 6, life: 0.33, size: 0.35, tint, glow: true, drag: 0 });
};
/** Blades that go round their owner: by player, when they left and at what angle */
const thrown = memory<{ t: number; a: number }>();
const FLIGHT = (LAST.parts * LAST.ticks) / 60;
function moonBlade(r: Renderer, p: Player, x: number, y: number): void {
  const b = thrown(r).get(p.id), k = b ? (r.time - b.t) / FLIGHT : 2;
  if (!b || k < 0 || k > 1) { thrown(r).delete(p.id); return; }
  // Out of the hand and back into it
  const far = LAST.reach * 0.68 * Math.min(1, k * 6, (1 - k) * 6 + 0.1), n = r.lowEffects ? 4 : 8;
  for (let i = n; i > 0; i--) { const a = b.a + (k - i * 0.022) * Math.PI * 2; r.glow.put(r.atlas.extra.moonBlade!, x + Math.cos(a) * far, y + Math.sin(a) * far, a + r.time * 14 - i * 0.3, 1.5, undefined, ROSE, 0.34 * (1 - i / n)); }
  const a = b.a + k * Math.PI * 2, bx = x + Math.cos(a) * far, by = y + Math.sin(a) * far;
  r.fxBatch.put(r.atlas.extra.moonBlade!, bx, by, a + r.time * 14, 1.5);
  r.lights.put(r.atlas.glow, bx, by, 0, 3, 3, ROSE, 0.6);
  for (let i = 1; i < 4; i++) { const w = a - i * 0.3; wisp(r, x + Math.cos(w) * far, y + Math.sin(w) * far, 1.2 - i * 0.2, 0.9 - i * 0.2, ROSE); }
}
const sweepUp = (s: Synth, f: number) => { s.burst(0.42, 0.6, 'bandpass', 430 * f, 2300 * f, 1.8, 0, 0.17); s.ring(1720 * f, 0.4, 0.05, 0.09, [1, 1.51, 2.76]); s.growl(74 * f, 118 * f, 0.4, 0.32, [240, 520, 900], 0.02, 0.18); };
/** A church bell from far away */
const toll = (s: Synth, f: number, at = 0, vol = 1) => { for (const [k, v, len] of [[0.5, 0.2, 1.4], [1, 0.3, 1.1], [1.2, 0.14, 0.8], [1.5, 0.1, 0.7], [2.01, 0.12, 0.5]] as const) s.tone('sine', f * k, f * k * 0.998, len, v * vol, at, { attack: 0.004 }); s.knock([f * 2.7, f * 4.1], 0.04, 0.25 * vol, at); };

// ── Wraith Walk ────────────────────────────────────────────────────

const frost = (r: Renderer, e: FormEvent) => {
  for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.smoke, x: e.x + rnd(-6, 6), y: e.y - 8, vx: rnd(-20, 20), vy: rnd(-46, -20), life: rnd(0.4, 0.7), size: 0.18, grow: 0.7, alpha: 0.55, tint: FROST });
  for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.extra.flake!, x: e.x, y: e.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, rot: a, vr: 4, life: 0.45, size: rnd(0.5, 0.85), tint: FROST, glow: true, drag: 3 }); }
};
/** A soul torn out of the living: it stretches towards whoever takes it */
const torn = (tint: number) => (r: Renderer, e: FormEvent, sim: Sim) => {
  const p = owner(sim, e), dx = (p?.x ?? e.x) - e.x, dy = (p?.y ?? e.y) - e.y;
  r.emit({ tex: r.atlas.extra.wail!, x: e.x, y: e.y - 6, vx: dx * 1.6, vy: dy * 1.6 - 40, life: 0.5, size: 0.75, grow: -0.7, tint, glow: true, drag: 0 });
  ring(r, e.x, e.y, tint, 0.5, -1.4, 0.3);
};
/** Cold air behind the wraith, at the last level hair and rags that blow after it */
const cold = (rags: boolean): Frame => (r, _sim, p, _v, x, y, dt) => {
  if (!ghost(p) || dt <= 0) return;
  if (Math.random() < 0.35) r.emit({ tex: r.atlas.extra.flake!, x: x + rnd(-14, 14), y: y + rnd(-14, 14), vy: 14, vr: 3, life: 0.6, size: rnd(0.4, 0.7), tint: FROST, glow: true, alpha: 0.8 });
  if (!rags) return;
  const back = (p.moving ? p.dashA : p.face) + Math.PI;
  for (let i = -2; i < 3; i++) for (let k = 0; k < 4; k++) {
    const a = back + i * 0.3 + Math.sin(r.time * 7 + i * 2 - k * 0.8) * 0.12 * k, d = 13 + k * 10;
    r.glow.put(r.atlas.cut, x + Math.cos(a) * d, y + Math.sin(a) * d, a, 0.2, 2.6 - k * 0.5, ICE, 0.6 - k * 0.13);
  }
};
const taken = (r: Renderer, e: FormEvent) => {
  r.light(e.x, e.y, 240, SOUL, 0.35);
  ring(r, e.x, e.y, SOUL, 1.3, -4, 0.28);
  for (const s of [-1, 1]) r.emit({ tex: r.atlas.glow, x: e.x + s * 6, y: e.y - 6, vy: -20, life: 0.7, size: 0.26, tint: SOUL, glow: true, drag: 1 });
  for (let i = 0; i < 6; i++) r.emit({ tex: r.atlas.smoke, x: e.x + rnd(-10, 10), y: e.y + rnd(-10, 10), vy: -30, life: 0.5, size: 0.4, grow: 0.6, alpha: 0.5, tint: 0x3fae74 });
};
const glass = (s: Synth, at: number, vol: number) => { for (const [i, f] of [2637, 3136, 3951].entries()) s.tone('sine', f, f * 0.99, 0.5, 0.12 * vol, at + i * 0.05, { attack: 0.003, fm: [2.76, 0.4] }); };
const haunting = (s: Synth, f: number) => { s.burst(0.85, 0.5, 'bandpass', 350 * f, 1300 * f, 3.5, 0, 0.3); for (const k of [587, 594]) s.tone('sine', k * f, (k * f) / 3, 0.85, 0.16, 0, { attack: 0.08, fm: [1.41, 0.35] }); };

// ── Bat Form ───────────────────────────────────────────────────────

const nip = (tint: number) => (r: Renderer, e: FormEvent) => {
  for (const s of [-1, 1]) r.emit({ tex: r.atlas.cut, x: e.x + s * 3.5, y: e.y, rot: Math.PI / 2 + s * 0.12, life: 0.18, size: 0.28, tint, glow: true, drag: 0 });
  spill(r, e.x, e.y, 4, 130, 0.8);
};
/** Red eyes in the dark, in front of the swarm */
const redEyes = (r: Renderer, p: Player, x: number, y: number) => {
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + r.time * (i % 2 ? 2.2 : 1.7), far = i ? 27 + (i % 3) * 11 : 0, bx = x + Math.cos(a) * far, by = y + Math.sin(a) * far * 0.8, to = p.dashA;
    for (const s of [-1, 1]) r.glow.put(r.atlas.glow, bx + Math.cos(to) * 6 - Math.sin(to) * s * 2.4, by + Math.sin(to) * 6 + Math.cos(to) * s * 2.4, 0, 0.1, 0.1, RED, 1);
  }
};
const inFlight = (p: Player) => p.form > 0 && p.abilities[0].id === 'bats';
/** Who was in three places at once in the last frame, for the puffs where the others vanish */
const scattered = memory<number>();
const three: Frame = (r, _sim, p, _v, x, y) => {
  if (!inFlight(p)) {
    const d = scattered(r).get(p.id);
    if (d === undefined) return;
    scattered(r).delete(p.id);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) r.emit({ tex: r.atlas.smoke, x: x - Math.sin(p.dashA) * s * d + rnd(-14, 14), y: y + Math.cos(p.dashA) * s * d + rnd(-14, 14), life: 0.45, size: 0.6, grow: 1, alpha: 0.6, tint: 0x1c0c20 });
    return;
  }
  redEyes(r, p, x, y);
  const d = apart(p), at = chosen(p);
  scattered(r).set(p.id, d);
  for (const s of [-1, 1]) { const bx = x - Math.sin(p.dashA) * s * d, by = y + Math.cos(p.dashA) * s * d; swarm(r, p, bx, by); redEyes(r, p, bx, by); }
  // Where the key would lead
  if (r.isOwn(p)) r.things.put(r.atlas.ring, at.x - p.x + x, at.y - p.y + y, 0, 0.62 + 0.05 * Math.sin(r.time * 9), undefined, RED, 0.9);
};
/** The bats that stay. When one has just bitten it is away for a moment. */
const away = memory<number>();
const court = (tint: number, size: number): Frame => (r, sim, p, v, x, y, dt) => {
  three(r, sim, p, v, x, y, dt);
  const n = inFlight(p) || sim.phase !== 'wave' ? 0 : roosting(p), gone = r.time - (away(r).get(p.id) ?? -9) < 0.2;
  for (let k = gone ? 1 : 0; k < n; k++) {
    const a = r.time * 2.7 + (k / n) * Math.PI * 2, d = 48 + 5 * Math.sin(r.time * 3.4 + k * 2), bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d * 0.86, up = Math.sin(r.time * 28 + k * 2) > 0;
    r.shadows.put(r.atlas.shadow, bx + 8, by + 14, 0, 0.28, 0.28, 0xffffff, 0.6);
    r.glow.put(r.atlas.glow, bx, by, 0, 0.36 * size, undefined, tint, 0.4);
    r.fxBatch.put(r.atlas.extra[up ? 'vampireBatUp' : 'vampireBat']!, bx, by, a + Math.PI / 2, 0.86 * size);
  }
};
/** One of them darts at somebody */
const dart = (tint: number) => (r: Renderer, e: FormEvent) => {
  away(r).set(e.player, r.time);
  const far = e.n * 2, from = Math.max(0, far - 48), v = (far - from) / 0.16;
  r.emit({ tex: r.atlas.extra.vampireBat!, x: e.x - Math.cos(e.a) * (far - from), y: e.y - Math.sin(e.a) * (far - from), vx: Math.cos(e.a) * v, vy: Math.sin(e.a) * v, rot: e.a, life: 0.2, size: 1.05, drag: 0 });
  nip(tint)(r, e);
};
const wings = (s: Synth, n: number, apart2: number, f = 1) => { for (let i = 0; i < n; i++) s.burst(0.075, 0.55 - (i * 0.38) / n, 'bandpass', (480 + (i % 3) * 140) * f, 260 * f, 1.3, i * apart2, 0.018); };
const squeak = (s: Synth, f: number, at: number, vol = 0.06) => { s.tone('sine', f, f * 1.28, 0.05, vol, at, { attack: 0.008 }); s.tone('sine', f * 1.2, f * 0.86, 0.07, vol, at + 0.06, { attack: 0.01 }); };

// ── Blood Nova ─────────────────────────────────────────────────────

/** Hits that will do nothing circle as thick drops */
const drops: Frame = (r, _sim, p, _v, x, y) => {
  const n = clots(p);
  for (let k = 0; k < n; k++) {
    const a = r.time * 2.2 + (k / n) * Math.PI * 2, cx = x + Math.cos(a) * 40, cy = y + Math.sin(a) * 40;
    r.glow.put(r.atlas.glow, cx, cy, 0, 0.36, 0.36, RED, 0.5);
    r.fxBatch.put(r.atlas.extra.clot!, cx, cy, a + Math.PI / 2, 1.35);
  }
};
/** A red moon stands over the vampire: its light on the ground, and the moon in it */
const moonlit: Frame = (r, sim, p, v, x, y, dt) => {
  drops(r, sim, p, v, x, y, dt);
  const left = moon(p);
  if (left <= 0) return;
  const up = Math.min(1, left * 2, (MOON.seconds - left) * 3 + 0.05), beat = 0.5 + 0.5 * Math.sin(r.time * 7.5);
  r.things.put(r.atlas.extra.bloodMoon!, x, y, r.time * 0.05, 2.1 * up, undefined, 0xffffff, 0.24 * up);
  r.lights.put(r.atlas.glow, x, y, 0, 11 * up, 11 * up, MOONLIGHT, 0.1 + 0.03 * beat);
  r.glow.put(r.atlas.ring, x, y, 0, 0.62 + 0.06 * beat, undefined, MOONLIGHT, 0.4 * up);
};
const heart = (s: Synth, at: number, f = 1, vol = 1) => { s.thump(125 * f, 50 * f, 0.3, 0.9 * vol, at, 0.07); s.thump(105 * f, 44 * f, 0.26, 0.6 * vol, at + 0.17, 0.07); };
const drink = (s: Synth, f: number) => {
  s.burst(0.32, 0.45, 'bandpass', 220 * f, 1900 * f, 1.8, 0, 0.27); s.tone('sine', 70 * f, 190 * f, 0.3, 0.3, 0, { attack: 0.24, fm: [1.41, 1.5] });
  s.driven(3, 0.9, (d) => { d.thump(150 * f, 48 * f, 0.32, 1.2, 0.31, 0.08); d.burst(0.25, 1.1, 'lowpass', 2000, 200, 0.8, 0.31); }); s.squelch(0.3, 1, 650 * f, 0.33);
};

export const blood: LevelLooks = {
  textures: {
    // Four long cuts of blood, thickest in the middle
    bloodRake: [130, 124, (g) => {
      for (let i = 0; i < 4; i++) {
        const y = (i - 1.5) * 25, bend = (i - 1.5) * 9, x = i === 1 || i === 2 ? 58 : 48;
        for (const [c, w] of [['rgba(70,0,14,.9)', 7], ['#ff1a3c', 4.6], ['#ffd0d8', 1.4]] as const) { g.beginPath(); g.moveTo(-54, y * 0.5); g.quadraticCurveTo(0, y + bend - w, x, y + bend * 0.6); g.quadraticCurveTo(0, y + bend + w, -54, y * 0.5); g.closePath(); g.fillStyle = c; g.fill(); }
      }
    }],
    scytheEars: [48, 78, (g) => { crescent(g, '#eef0dc', '#d9b45a', 1); for (let i = 0; i < 4; i++) { g.save(); g.translate(3 - i * 2.6, -9 - i * 6); g.rotate(-0.9 - i * 0.12); rr(g, -1, -1.3, 6, 2.6, 1.3, '#ffe9a0', '#8a6a24', 0.7); g.restore(); } circle(g, 0, 0, 3.4, '#b08a3a', 1); }],
    scytheDue: [52, 78, (g) => { crescent(g, '#3b3a4a', '#e8f0ff', 2, 2); g.save(); g.translate(0, -1); g.rotate(-Math.PI / 2); skull(g, 0, 0, 6.4); g.restore(); }],
    scytheMoon: [56, 80, (g) => { const c = g.createLinearGradient(6, 4, -18, -34); c.addColorStop(0, '#8d1048'); c.addColorStop(0.5, '#ff5a92'); c.addColorStop(1, '#ffe2ec'); crescent(g, '#ff5a92', '#ffffff', 5, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = c; g.fillRect(-28, -38, 56, 46); g.globalCompositeOperation = 'source-over'; circle(g, 0, 0, 4.6, '#ffd0e0', 1.2); circle(g, 0, 0, 2, '#8d1048'); }],
    // A sickle moon, spins around its middle
    moonBlade: [64, 64, (g) => { g.beginPath(); g.arc(0, 0, 27, -2.2, 1.5); g.arc(-10, -4, 22.5, 1.25, -1.75, true); g.closePath(); g.fillStyle = '#ff8fb8'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#5c0a30'; g.stroke(); g.beginPath(); g.arc(0, 0, 24.5, -1.9, 1.2); g.lineWidth = 2; g.strokeStyle = '#fff0f6'; g.stroke(); }],
    dueSkull: [30, 32, (g) => { g.save(); g.rotate(Math.PI / 2); skull(g, -1, 0, 9); g.restore(); }],
    flake: [18, 18, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 1.5; for (let i = 0; i < 3; i++) { g.save(); g.rotate((i / 3) * Math.PI); g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.moveTo(4, -2.4); g.lineTo(6, 0); g.lineTo(4, 2.4); g.stroke(); g.restore(); } }],
    // A white face, all eyes and mouth, hair like smoke
    banshee: [180, 200, (g) => {
      g.lineCap = 'round';
      for (let i = 0; i < 13; i++) { const a = -Math.PI * (0.04 + (i / 12) * 0.92), x = Math.cos(a) * 44, y = -14 + Math.sin(a) * 52; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x * 1.7, y * 1.1 + 12, x * (1.55 + (i % 3) * 0.12), y * 0.7 + 62 + (i % 4) * 9); g.lineWidth = 5 - (i % 3); g.strokeStyle = `rgba(255,255,255,${0.32 + (i % 3) * 0.12})`; g.stroke(); }
      g.beginPath(); g.moveTo(0, -70); g.bezierCurveTo(52, -70, 54, -8, 36, 28); g.quadraticCurveTo(22, 78, 0, 80); g.quadraticCurveTo(-22, 78, -36, 28); g.bezierCurveTo(-54, -8, -52, -70, 0, -70); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill();
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 18, -18, 10, 16, s * 0.25, 0, 7); g.fill(); }
      g.beginPath(); g.ellipse(0, 40, 13, 28, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    }],
    clot: [16, 20, (g) => { g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(7, 0, 5.4, 4.4); g.arc(0, 3.4, 5.6, 0.2, Math.PI - 0.2); g.quadraticCurveTo(-7, 0, 0, -8); g.fillStyle = '#b00a22'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#2c0208'; g.stroke(); circle(g, -1.8, 2.6, 1.5, '#ffb0b8'); }],
    redPool: [120, 120, (g) => {
      g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, d = 53 + Math.sin(a * 5) * 3 + Math.sin(a * 3 + 1) * 3; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath();
      const c = g.createRadialGradient(0, 0, 6, 0, 0, 58); c.addColorStop(0, 'rgba(150,6,26,.85)'); c.addColorStop(0.8, 'rgba(110,2,18,.8)'); c.addColorStop(1, 'rgba(60,0,10,.75)'); g.fillStyle = c; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,60,84,.75)'; g.stroke();
    }],
    // A full moon with craters, as light on the ground
    bloodMoon: [240, 240, (g) => {
      const c = g.createRadialGradient(-14, -14, 20, 0, 0, 116); c.addColorStop(0, 'rgba(255,120,60,.6)'); c.addColorStop(0.86, 'rgba(220,44,20,.5)'); c.addColorStop(1, 'rgba(160,16,10,0)');
      g.beginPath(); g.arc(0, 0, 116, 0, 7); g.fillStyle = c; g.fill();
      for (const [x, y, d] of [[-42, -30, 22], [34, -46, 14], [48, 26, 26], [-24, 48, 17], [-70, 20, 11], [6, 84, 10]] as const) { g.beginPath(); g.arc(x, y, d, 0, 7); g.fillStyle = 'rgba(96,8,8,.42)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,150,96,.35)'; g.beginPath(); g.arc(x, y, d, 0.4, 2.4); g.stroke(); }
    }],
  },
  zones: {
    // Waves run outwards over it
    redtide(r, z) {
      const fade = Math.min(1, z.life * 1.6), size = z.r / 55;
      r.things.put(r.atlas.extra.redPool!, z.x, z.y, z.x, size, size, 0xffffff, 0.62 * fade);
      for (let i = 0; i < 3; i++) { const k = (r.time * 0.45 + i / 3) % 1; r.things.put(r.atlas.ring, z.x, z.y, z.x, (k * z.r) / 50, undefined, 0xff6a80, 0.5 * (1 - k) * fade); }
    },
  },
  weapons: {
    claws: [
      {},
      {
        // Notched nails, and what is on them does not come off any more
        art: (g) => { hand(g, '#f4eef8', '#d01830', '#e9e3ee', 27, 1.6); for (const y of [-7, -2.3, 2.3, 7]) circle(g, 13, y, 1, '#d01830'); },
        // Crimson blood beads on the wrist
        gear: (g) => { for (const y of [-3.4, 3.4]) circle(g, 0, y, 1.9, '#ff2a40', 0.8); },
        strike: scratches(0xff3a50, 3), frame: drip,
        forms: {
          [CLAWS.bleed](r, e) {
            ring(r, e.x, e.y, 0xff2a40, 0.16, 2.2, 0.28, 0.65);
            for (let i = 0; i < 4 + Math.min(4, e.n); i++) {
              const a = rnd(-2.6, -0.5), v = rnd(40, 120);
              r.emit({ tex: r.atlas.extra.vampireDrop!, x: e.x + rnd(-10, 10), y: e.y + rnd(-8, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v + 65, rot: Math.PI / 2, life: 0.34, size: rnd(0.9, 1.35), drag: 2 });
            }
          },
        },
        sounds: { strike: effect('strike', 0.3, (s) => rake(s, 0.95, 1), { trim: -2 }) },
        or: {
          // Pale gold feral bands on the wrist
          gear: (g) => { rr(g, -2.5, -5.2, 3.2, 10.4, 1, '#ffe082', DARK, 0.8); },
          frame(r, _sim, p, _v, x, y, dt) {
            if (p.using <= 0 || !p.moving || dt <= 0) return;
            const back = p.dashA + Math.PI;
            if (Math.random() < 0.65) r.emit({ tex: r.atlas.cut, x: x + Math.cos(back) * 14 + rnd(-8, 8), y: y + Math.sin(back) * 14 + rnd(-8, 8), vx: Math.cos(back) * 150, vy: Math.sin(back) * 150, rot: back, life: 0.2, size: 0.5, tint: 0xffe082, glow: true, drag: 2 });
          },
          special: {
            [PROWL]: {
              strike(r, p, marks) {
                for (const m of marks) r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: p.face, life: 0.18, size: 0.65, tint: 0xffe082, glow: true });
              },
            },
          },
          modes: { [PROWL]: { swing: effect('swing', 0.2, (s) => { s.burst(0.14, 0.5, 'bandpass', 1100, 3200, 2, 0, 0.02); s.thump(190, 90, 0.06, 0.45); }, { trim: -3 }) } },
        },
      },
      {
        // Dark nails, a mouth in the palm
        art: (g) => { hand(g, '#5b1626', '#ff3048', '#2a1018', 29, 2); g.beginPath(); g.ellipse(2.4, 0, 2.2, 3.4, 0, 0, 7); g.fillStyle = '#ff3048'; g.fill(); for (const y of [-1.8, 0, 1.8]) shape(g, [4.2, y - 0.8, 4.2, y + 0.8, 2, y], '#ffffff', DARK, 0.4); },
        // Fang-ring on the palm
        gear: (g) => { circle(g, 3.5, 0, 2.4, '#ff3048', 0.8); circle(g, 3.5, 0, 1, '#ffffff', 0); },
        frame: sated(RED),
        forms: {
          [CLAWS.gulp](r, e, sim) { const p = owner(sim, e); if (p) bleed(p, e.x, e.y, 7); ring(r, e.x, e.y, RED, 0.9, -2.8, 0.26); r.light(e.x, e.y, 170, RED, 0.2); },
        },
        modes: { [FED]: { swing: effect('swing', 0.22, (s) => { for (let i = 0; i < 3; i++) s.burst(0.11, 0.6, 'bandpass', 800 + i * 220, 2300, 1.8, i * 0.022, 0.03); }), strike: effect('strike', 0.36, (s) => { rake(s, 0.8, 1.4); s.driven(2.4, 0.7, (d) => d.thump(150, 56, 0.15, 1, 0.01)); }, { room: 'near' }) } },
        formSounds: { [CLAWS.gulp]: effect('strike', 0.42, (s) => { s.tone('sine', 190, 88, 0.13, 0.8, 0, { attack: 0.02 }); s.tone('sine', 150, 260, 0.12, 0.7, 0.15, { attack: 0.02 }); s.squelch(0.2, 0.5, 420, 0.02); }, { trim: -2, gate: 160 }) },
        or: {
          // Splayed outer spurs on the sides of the claws
          gear: (g) => { for (const s of [-1, 1]) shape(g, [6, s * 5, 16, s * 11, 11, s * 4], '#ff9ab0', DARK, 0.8); },
          special: {
            [SHRED]: {
              strike(r, p, _marks, hits) {
                if (!hits) return;
                for (const off of [-1.5, -0.75, 0, 0.75, 1.5]) r.emit({ tex: r.atlas.cut, x: p.x + Math.cos(p.face + off) * 48, y: p.y + Math.sin(p.face + off) * 48, rot: p.face + off + Math.PI / 2, life: 0.24, size: 1.05, tint: 0xff6a84, glow: true });
              },
            },
          },
          modes: { [SHRED]: { swing: effect('swing', 0.24, (s) => { for (let i = 0; i < 4; i++) s.burst(0.08, 0.5, 'bandpass', 2200 - i * 280, 900, 1.5, i * 0.018, 0.008); }, { trim: -2 }) } },
        },
      },
      {
        // Nails of blood, twice as thick, that never quite dry
        art: (g) => { hand(g, '#8a0018', '#ff5068', '#1a0408', 37, 2.7); for (const y of [-8, -2.6, 2.6, 8]) { g.beginPath(); g.moveTo(9, y); g.lineTo(24, y * 1.12); g.lineWidth = 1; g.strokeStyle = '#ffb0bc'; g.stroke(); } circle(g, 1.6, 0, 2.4, '#ff1238', 1); },
        trail: { to: 37, alpha: 1, tint: 0xff4a64 },
        strike: scratches(CRIMSON, 4), frame: sated(CRIMSON),
        forms: {
          // What lies on the ground runs together and becomes a hand
          [CLAWS.blood](r, e) {
            const cx = Math.cos(e.a), cy = Math.sin(e.a), mid = ELDER.reach * 0.58;
            r.emit({ tex: r.atlas.extra.bloodRake!, x: e.x + cx * (mid - 14), y: e.y + cy * (mid - 14), vx: cx * 130, vy: cy * 130, rot: e.a, life: 0.26, size: 0.85, grow: 1.1, drag: 0, alpha: 0.95 });
            r.emit({ tex: r.atlas.glow, x: e.x + cx * mid, y: e.y + cy * mid, life: 0.18, size: 1.5, tint: CRIMSON, glow: true, alpha: 0.4 });
            if (r.lowEffects) return;
            for (let i = 0; i < 4; i++) { const a = e.a + rnd(-0.8, 0.8), d = rnd(60, 130), x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d, to = Math.atan2(e.y + cy * mid - y, e.x + cx * mid - x); r.emit({ tex: r.atlas.extra.vampireDrop!, x, y, vx: Math.cos(to) * 170, vy: Math.sin(to) * 170, rot: to, life: 0.2, size: 1, drag: 0 }); }
          },
        },
        formSounds: { [CLAWS.blood]: effect('strike', 0.4, (s) => { for (let i = 0; i < 3; i++) s.burst(0.09, 0.5, 'bandpass', 1200 - i * 180, 480, 1.4, i * 0.034, 0.006); s.thump(102, 46, 0.16, 0.7); s.squelch(0.2, 0.5, 480, 0.03); }, { trim: -4, gate: 90 }) },
      },
    ],
    scythe: [
      {},
      {
        // Straw and brass
        art: (g) => shaft(g, '#7a5a2c', '#d9b45a'), extra: 'scytheEars',
        // Golden sheaf-band on the mid-shaft
        gear: (g) => { rr(g, 28, -3.2, 6, 6.4, 1.2, '#ffe9a0', DARK, 0.9); },
        strike: reaped(0xffe9a0), frame: ears(0xffe9a0),
        special: { [REAPED]: { strike: reaped(0xffd860) } },
        sounds: { swing: effect('swing', 0.55, (s) => sweepUp(s, 0.86), { trim: 2 }) },
        or: {
          // Pale straw wind-guard fins on the mid-shaft
          gear: (g) => { for (const s of [-1, 1]) shape(g, [26, s * 2, 34, s * 8, 40, s * 2], '#e8f4ff', DARK, 0.9); },
          special: {
            [WARD]: {
              strike(r, p, marks) {
                for (const m of marks) {
                  const a = Math.atan2(m.y - p.y, m.x - p.x);
                  r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, rot: a + Math.PI / 2, life: 0.22, size: 0.95, tint: 0xd8f4ff, glow: true });
                }
                ring(r, p.x + Math.cos(p.face) * 44, p.y + Math.sin(p.face) * 44, 0xd8f4ff, 0.4, 3.6, 0.22, 0.65);
              },
            },
          },
          modes: { [WARD]: { swing: effect('swing', 0.48, (s) => { s.burst(0.36, 0.65, 'bandpass', 950, 2600, 1.6, 0, 0.12); s.thump(150, 62, 0.14, 0.7); }, { trim: 1 }) } },
        },
      },
      {
        art: (g) => shaft(g, '#1f1d2a', '#8f98b0'), extra: 'scytheDue',
        // Pale death-bead near the grip
        gear: (g) => { circle(g, 10, 0, 3.2, '#dfe8ff', 1); circle(g, 10, 0, 1.3, '#1f1d2a', 0); },
        trail: { tint: 0xc8d4ff }, strike: reaped(0xdfe8ff), frame: ears(0xdfe8ff),
        forms: {
          [REAPER.due]: death(0xdfe8ff),
          [REAPER.bell]: (r, e) => ring(r, e.x, e.y, 0xaab8e0, 0.4, 3.4, 0.4, 0.35),
        },
        formSounds: { [REAPER.bell]: effect('strike', 1.4, (s) => toll(s, 392), { room: 'far', trim: -3, gate: 250 }) },
        or: {
          // Silver chain links wound near the grip
          gear: (g) => { for (const x of [6, 12]) rr(g, x, -3.6, 3.6, 7.2, 1.2, '#b8e8ff', DARK, 0.9); },
          special: {
            [HOOKED]: {
              strike(r, p, marks) {
                for (const m of marks) {
                  const a = Math.atan2(p.y - m.y, p.x - m.x);
                  r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, rot: a, life: 0.2, size: 0.85, tint: 0xb8e8ff, glow: true });
                }
              },
            },
          },
          forms: {
            [REAPER.hook](r, e) {
              const cx = Math.cos(e.a), cy = Math.sin(e.a), dist = Math.max(80, e.n * 2);
              for (let d = 48; d <= dist; d += 26) r.emit({ tex: r.atlas.cut, x: e.x + cx * d, y: e.y + cy * d, vx: -cx * 110, vy: -cy * 110, rot: e.a, life: 0.22, size: 0.55, tint: 0xb8e8ff, glow: true });
              r.emit({ tex: r.atlas.extra.moonBlade!, x: e.x + cx * dist, y: e.y + cy * dist, vx: -cx * 260, vy: -cy * 260, rot: e.a, life: 0.26, size: 0.95, tint: 0xb8e8ff, glow: true });
              ring(r, e.x + cx * dist, e.y + cy * dist, 0xb8e8ff, 0.2, 2.4, 0.22);
            },
          },
          formSounds: {
            [REAPER.hook]: effect('strike', 0.42, (s) => {
              s.burst(0.22, 0.45, 'bandpass', 1800, 750, 2.2, 0, 0.04);
              for (let i = 0; i < 4; i++) s.ring(1300 + i * 210, 0.08, 0.14, 0.03 + i * 0.035);
            }, { room: 'near', trim: -2, gate: 90 }),
          },
        },
      },
      {
        art: (g) => shaft(g, '#4a0f2c', '#ff7ab0'), extra: 'scytheMoon',
        trail: { tint: ROSE, alpha: 1 }, strike: reaped(ROSE),
        frame(r, sim, p, v, x, y, dt) { ears(ROSE)(r, sim, p, v, x, y, dt); moonBlade(r, p, x, y); },
        forms: {
          [REAPER.due]: death(ROSE),
          [REAPER.bell]: (r, e) => ring(r, e.x, e.y, ROSE, 0.4, 3.4, 0.4, 0.35),
          [REAPER.thrown](r, e) { thrown(r).set(e.player, { t: r.time, a: e.a }); r.shake = Math.min(9, r.shake + 4); r.light(e.x, e.y, 420, ROSE, 0.5); ring(r, e.x, e.y, ROSE, 0.6, 9, 0.35, 0.4); },
        },
        sounds: { swing: effect('swing', 0.6, (s) => { sweepUp(s, 0.74); s.tone('sine', 587, 880, 0.4, 0.07, 0.05, { attack: 0.15 }); }, { trim: 2 }) },
        modes: { [THROWN]: { swing: effect('heavy', 0.8, (s) => { sweepUp(s, 0.62); s.thump(120, 46, 0.24, 0.9); }, { room: 'near' }) } },
        // Wind that goes round once, and three strokes of the bell
        formSounds: { [REAPER.thrown]: effect('special', 1.9, (s) => { for (const [at, f] of [[0, 1], [0.23, 1.5], [0.46, 1]] as const) s.burst(0.34, 0.45, 'bandpass', 380 * f, 1250 * f, 2, at, 0.14); for (let i = 0; i < 3; i++) toll(s, 294, i * 0.26, 0.8); }, { room: 'far', trim: -1 }) },
      },
    ],
  },
  abilities: {
    wraith: [
      {},
      {
        frame: cold(false), forms: { [GHOST.cold]: frost },
        sounds: { used: effect('skill', 1.1, (s) => { haunting(s, 1); glass(s, 0.12, 0.8); }, { room: 'far' }) },
        formSounds: { [GHOST.cold]: effect('hit', 0.7, (s) => { glass(s, 0, 1.6); s.burst(0.22, 0.4, 'highpass', 5200, 3800, 0.8, 0, 0.03); }, { trim: 2, gate: 100 }) },
      },
      {
        forms: { [GHOST.soul]: torn(SOUL) },
        sounds: { used: effect('skill', 1.1, (s) => { haunting(s, 0.9); s.burst(0.7, 0.35, 'bandpass', 700, 1500, 4, 0.1, 0.35); s.burst(0.5, 0.25, 'bandpass', 1500, 520, 4, 0.5, 0.1); }, { room: 'far' }) },
        // Breathed out through an open mouth
        formSounds: { [GHOST.soul]: effect('skill', 0.7, (s) => { s.growl(300, 190, 0.55, 0.3, [620, 1150, 2500], 0, 0.14); s.burst(0.55, 0.45, 'bandpass', 1300, 600, 3, 0, 0.14); }, { room: 'near', trim: -4, gate: 160 }) },
      },
      {
        forms: { [GHOST.taken]: taken },
        sounds: { used: effect('skill', 1.2, (s) => { haunting(s, 0.8); haunting(s, 1.2); }, { room: 'far', trim: -2 }) },
        // Two voices in one throat
        formSounds: { [GHOST.taken]: effect('special', 1, (s) => { s.driven(2.4, 0.7, (d) => { d.growl(82, 126, 0.8, 0.7, [310, 760, 1500], 0, 0.1); d.growl(208, 156, 0.8, 0.5, [640, 1300, 2600], 0.06, 0.1); }); s.thump(130, 52, 0.2, 0.7); }, { room: 'far', trim: -2 }) },
      },
      {
        frame: cold(true),
        forms: {
          [GHOST.soul]: torn(ICE),
          // A face as big as the scream, thin enough to see everybody through it
          [GHOST.scream](r, e) {
            r.shake = Math.min(12, r.shake + 6);
            r.light(e.x, e.y, SCREAM.r * 2.4, ICE, 0.5);
            r.emit({ tex: r.atlas.extra.banshee!, x: e.x, y: e.y - 20, life: 0.75, size: 1.2, grow: 1.9, tint: ICE, glow: true, alpha: 0.5, drag: 0 });
            for (let i = 0; i < (r.lowEffects ? 1 : 3); i++) ring(r, e.x, e.y, ICE, 0.3 + i * 0.7, (SCREAM.r / 50 - 0.3) / 0.5, 0.42 + i * 0.05, 0.2);
          },
        },
        sounds: { used: effect('skill', 1.2, (s) => { haunting(s, 1.12); for (const f of [784, 831]) s.tone('sine', f, f * 1.12, 0.9, 0.1, 0.1, { attack: 0.3, fm: [1.005, 1] }); }, { room: 'far' }) },
        formSounds: { [GHOST.scream]: effect('special', 1.7, (s) => {
          s.driven(2, 0.7, (d) => { for (const [f, v] of [[1480, 0.3], [1568, 0.26], [1109, 0.2], [2217, 0.1]] as const) d.tone('sawtooth', f, f * 0.32, 1.45, v * 0.5, 0, { drop: 1.4, attack: 0.05, fm: [1.41, 0.5] }); });
          s.burst(1.3, 0.55, 'bandpass', 3000, 700, 1.6, 0, 0.06); s.thump(110, 40, 0.4, 0.8);
        }, { room: 'far', trim: -3 }) },
      },
    ],
    bats: [
      {},
      {
        frame(r, _sim, p, _v, x, y) { if (inFlight(p)) redEyes(r, p, x, y); },
        forms: { [BAT.bite]: nip(RED) },
        sounds: { used: effect('skill', 0.8, (s) => { wings(s, 11, 0.06); for (const [i, f] of [3000, 3500, 2700, 3900].entries()) squeak(s, f, 0.04 + i * 0.13, 0.055); s.thump(190, 85, 0.12, 0.4); }) },
        formSounds: { [BAT.bite]: effect('hit', 0.24, (s) => { squeak(s, 3300, 0, 0.16); s.squelch(0.12, 0.6, 900, 0.01); s.click(2100, 0.4); }, { trim: 1, gate: 60 }) },
      },
      {
        frame: three,
        used(r, e) { burstOfBats(r, e.x, e.y); ring(r, e.x, e.y, RED, 0.3, 5, 0.25); },
        sounds: { used: effect('skill', 0.95, (s) => { wings(s, 9, 0.066); wings(s, 8, 0.071, 1.35); wings(s, 8, 0.079, 0.72); squeak(s, 2900, 0.05, 0.05); squeak(s, 3700, 0.3, 0.05); s.thump(170, 74, 0.15, 0.5); }, { trim: -1 }) },
      },
      {
        frame: court(RED, 1), forms: { [BAT.roost]: dart(RED) },
        sounds: { used: effect('skill', 1, (s) => { wings(s, 12, 0.062, 0.85); wings(s, 8, 0.09, 1.3); for (const [i, f] of [2600, 3100, 2300].entries()) squeak(s, f, 0.08 + i * 0.2, 0.05); s.thump(160, 70, 0.15, 0.5); }, { trim: -1 }) },
        formSounds: { [BAT.roost]: effect('hit', 0.22, (s) => { squeak(s, 2700, 0, 0.16); s.burst(0.09, 0.5, 'bandpass', 620, 320, 1.3, 0, 0.02); s.squelch(0.1, 0.4, 800, 0.05); }, { trim: 0, gate: 110 }) },
      },
      {
        frame: court(DUSK, 1.22), forms: { [BAT.bite]: nip(DUSK), [BAT.roost]: dart(DUSK) },
        used(r, e) { burstOfBats(r, e.x, e.y); ring(r, e.x, e.y, DUSK, 0.3, 7, 0.3); r.light(e.x, e.y, 360, DUSK, 0.4); },
        // Many wings and a chord from an organ far below
        sounds: { used: effect('skill', 1.3, (s) => { for (const f of [0.6, 0.85, 1.3]) wings(s, 12, 0.07 + f * 0.01, f); for (const f of [110, 130.8, 164.8]) s.tone('triangle', f, f, 1.1, 0.16, 0.05, { attack: 0.18 }); squeak(s, 2500, 0.1, 0.05); }, { room: 'far', trim: -1 }) },
        formSounds: { [BAT.roost]: effect('hit', 0.26, (s) => { squeak(s, 2150, 0, 0.17); wings(s, 3, 0.05, 0.8); s.squelch(0.12, 0.5, 640, 0.06); }, { trim: 0, gate: 110 }) },
      },
    ],
    bloodnova: [
      {},
      {
        frame: drops,
        forms: {
          [BLOOD.clot](r, e) { ring(r, e.x, e.y, RED, 0.2, 2.4, 0.25); },
          [BLOOD.burst](r, e) { spill(r, e.x, e.y, 10, 260, 1.2); ring(r, e.x, e.y, RED, 0.6, 2, 0.2); },
        },
        sounds: { used: effect('special', 1.1, (s) => { drink(s, 1); heart(s, 0.54); s.tone('sine', 620, 1240, 0.09, 0.3, 0.8, { attack: 0.004 }); }, { room: 'far', trim: 1 }) },
        formSounds: {
          // Drops that fall into something full
          [BLOOD.clot]: effect('skill', 0.4, (s) => { for (const [i, f] of [520, 690].entries()) s.tone('sine', f, f * 2, 0.08, 0.5, i * 0.13, { attack: 0.004 }); }, { trim: -4 }),
          [BLOOD.burst]: effect('strike', 0.4, (s) => { s.squelch(0.25, 1, 520); s.thump(170, 70, 0.12, 0.8); s.tone('sine', 700, 260, 0.14, 0.4, 0.01); }, { room: 'near', trim: -1 }),
        },
      },
      {
        // A wave runs back to its middle and stays there
        used(r, e) { r.emit({ tex: r.atlas.extra.redPool!, x: e.x, y: e.y, life: 0.3, size: 0.3, grow: 5, alpha: 0.4, drag: 0 }); ring(r, e.x, e.y, 0xff6a80, 0.4, 13, 0.25, 0.45); r.light(e.x, e.y, 620, RED, 0.5); r.shake = Math.min(18, r.shake + 7); spill(r, e.x, e.y, 22, 520, 1.4); },
        sounds: { used: effect('special', 2.2, (s) => { drink(s, 0.92); heart(s, 0.54); for (const [at, len] of [[0.6, 1], [1.2, 0.95]] as const) s.burst(len, 0.42, 'bandpass', 420, 1500, 0.9, at, len * 0.45); }, { room: 'far', trim: 1 }) },
      },
      {
        forms: {
          [BLOOD.beat](r, e) { ring(r, e.x, e.y, RED, 4.6, -11, 0.4, 0.35); ring(r, e.x, e.y, 0xff8a9c, 3.2, -8, 0.36, 0.25); r.light(e.x, e.y, 480, RED, 0.3); r.shake = Math.min(12, r.shake + 4); },
          // From the vampire to a friend
          [BLOOD.thread](r, e) { const far = e.n * 2; for (let i = 0; i < 9; i++) { const k = i / 9, w = Math.sin(k * Math.PI * 3) * 9; r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * far * k - Math.sin(e.a) * w, y: e.y + Math.sin(e.a) * far * k + Math.cos(e.a) * w, rot: e.a, life: 0.65 - 0.3 * k, size: far / 640 + 0.12, tint: RED, glow: true, drag: 0 }); } ring(r, e.x, e.y, 0xff8a9c, 0.9, -1.6, 0.4); },
        },
        sounds: { used: effect('special', 1.4, (s) => { drink(s, 0.85); heart(s, 0.5); }, { room: 'far', trim: 1 }) },
        formSounds: {
          [BLOOD.beat]: effect('special', 0.8, (s) => { heart(s, 0, 1.25, 1.3); s.driven(2.6, 0.6, (d) => d.thump(140, 50, 0.25, 1)); s.burst(0.3, 0.3, 'bandpass', 1300, 300, 1.4, 0.02, 0.05); }, { room: 'near' }),
          [BLOOD.thread]: effect('skill', 0.7, (s) => { for (const f of [392, 523.3]) s.tone('sine', f, f * 1.01, 0.6, 0.22, 0, { attack: 0.1, fm: [1.005, 0.8] }); s.thump(110, 56, 0.16, 0.5, 0.05); }, { trim: -3, gate: 200 }),
        },
      },
      {
        frame: moonlit,
        forms: {
          [BLOOD.beat](r, e) { ring(r, e.x, e.y, MOONLIGHT, 5, -12, 0.4, 0.35); r.light(e.x, e.y, 480, MOONLIGHT, 0.3); r.shake = Math.min(12, r.shake + 4); },
          [BLOOD.moon](r, e) { ring(r, e.x, e.y, MOONLIGHT, 0.5, 11, 0.5, 0.4); r.light(e.x, e.y, 760, MOONLIGHT, 0.7); },
          // Thin and straight, out of the middle into the next one
          [BLOOD.lance](r, e) {
            const far = e.n * 2, x = e.x + Math.cos(e.a) * far, y = e.y + Math.sin(e.a) * far, mx = e.x + Math.cos(e.a) * far * 0.5, my = e.y + Math.sin(e.a) * far * 0.5;
            r.emit({ tex: r.atlas.cut, x: mx, y: my, rot: e.a, life: 0.16, size: far / 78, tint: MOONLIGHT, glow: true, drag: 0 });
            r.emit({ tex: r.atlas.glow, x, y, life: 0.14, size: 0.6, tint: MOONLIGHT, glow: true });
            spill(r, x, y, 4, 190);
          },
        },
        sounds: { used: effect('special', 1.6, (s) => { drink(s, 0.76); heart(s, 0.5, 0.85); }, { room: 'far', trim: 1 }) },
        formSounds: {
          // The bell, and a heart that goes on for as long as the moon stands
          [BLOOD.moon]: effect('special', 5.6, (s) => { toll(s, 196, 0, 1.6); for (let i = 0; i < 6; i++) heart(s, 0.75 + i * 0.8, 0.8, 0.6); s.tone('sine', 98, 98, 5.2, 0.12, 0, { attack: 1.2, fm: [1.005, 1.2] }); }, { room: 'far', trim: -3, variants: 1 }),
          [BLOOD.lance]: effect('hit', 0.24, (s) => { s.burst(0.12, 0.6, 'bandpass', 2600, 620, 1.6, 0, 0.004); s.thump(180, 76, 0.09, 0.6); s.squelch(0.1, 0.4, 720, 0.03); }, { trim: -1, gate: 70 }),
        },
      },
    ],
  },
};
