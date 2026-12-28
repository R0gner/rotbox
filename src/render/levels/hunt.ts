/** Bow, crossbow, triple bow, leap, the dog and the dive roll at every level. The rules are in src/sim/levels/hunt.ts. */
import { ZOMBIES, drawnAt, weapon } from '../../sim/content';
import {
  BOLT, BOUNCE, BOW_FORM, CARGO, CRANK, CROSS, DOGGY, FAN, FIRST, FROST, HAUL, HEADS, HEAVEN, HUGE, HUNT, LEAPT, MEET, PERFECT, PIERCE, RAIN, ROLLED, RUN, SHARDS, SHARP, SPARK, SPLINTER, STAG, WIRE, WIRED,
  airTime, drop, life, meet, nextPin, runs, sweet,
} from '../../sim/levels/hunt';
import { beatOf } from '../../sim/levels/toolbox';
import { tumbling, type FormEvent, type Player, type Sim } from '../../sim/sim';
import { SOURCE } from '../../sim/tally';
import type { Unit } from '../../sim/units';
import type { Synth } from '../../synth';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { arrow, bow as drawBow, dog, dogTextures, flying, shape, stagesOf, string, stroke, twang, type BowTrim, type Coat } from '../looks/hunter';
import type { Renderer } from '../renderer';
import type { Flying, LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type Frame = NonNullable<LevelLook['frame']>;
type At = { x: number; y: number; a: number };
/** One colour for each last form: the stag, the ballista, the rain, the owl, the hell hound, the cannonball */
const MOSS = 0xb8ffcf, COPPER = 0xffa257, SKY = 0xfff0b8, LILAC = 0xcdb8ff, HELL = 0xff5a20, STRIPE = 0xff5468, BREEZE = 0xc8f2ff, RESIN = 0xffc478;
const STRAW = 0xfff0c8, IRON = 0xbfd8ff, GHOST = 0x9fc4ff, OUT = 'rgba(8,8,12,.85)';
/** Frost, fire and spark, as the arrows of a triple bow lie on it */
const ELEMENTS = [0xa8e2ff, 0xff8030, 0xffe84a] as const, FEATHERS = ['#bfe8ff', '#ff7a2a', '#ffe23a'] as const, TIPPED = ['arrowFrost', 'arrowFire', 'arrowSpark'] as const;

function ring(r: Renderer, x: number, y: number, tint: number, size: number, grow: number, life = 0.25, alpha = 1): void {
  r.emit({ tex: r.atlas.ring, x, y, life, size, grow, tint, alpha, glow: true, drag: 0 });
}
function sparks(r: Renderer, x: number, y: number, tint: number, n: number, v: number, a = 0, wide = Math.PI): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-wide, wide), s = rnd(0.3, 1) * v; r.emit({ x, y, vx: Math.cos(d) * s, vy: Math.sin(d) * s, life: rnd(0.15, 0.38), size: rnd(0.22, 0.45), tint, glow: true, drag: 4 }); }
}
function dust(r: Renderer, x: number, y: number, a: number, wide: number, n: number, v: number): void {
  for (let i = 0; i < n; i++) { const d = a + rnd(-wide, wide), s = rnd(0.3, 1) * v; r.emit({ tex: r.atlas.smoke, x, y, vx: Math.cos(d) * s, vy: Math.sin(d) * s, life: rnd(0.25, 0.5), size: rnd(0.18, 0.36), grow: 0.9, alpha: 0.5, tint: 0xb8a888 }); }
}
const shake = (r: Renderer, by: number, most = 9) => { r.shake = Math.min(most, r.shake + by); };
/** A thin straight line, bright in the middle */
function thread(r: Renderer, x: number, y: number, tx: number, ty: number, tint: number, wide: number, alpha: number): void {
  const long = Math.hypot(tx - x, ty - y), a = Math.atan2(ty - y, tx - x);
  r.things.put(r.atlas.extra.wire!, (x + tx) / 2, (y + ty) / 2, a, long / 60, wide, 0x0a0c12, alpha * 0.7);
  r.glow.put(r.atlas.extra.wire!, (x + tx) / 2, (y + ty) / 2, a, long / 60, wide * 0.6, tint, alpha);
}

// ── Bow ───────────────────────────────────────────────────────────

const flight = (perfect: number) => (r: Renderer, b: Flying): void => {
  const A = r.atlas;
  if (b.mode & STAG) {
    const k = Math.min(1, b.k * 8, (1 - b.k) * 5), leap = Math.sin(r.time * 17 + b.i);
    r.glow.put(A.glow, b.x, b.y, 0, 0.95, 0.95, MOSS, 0.32 * k);
    r.fxBatch.put(A.extra.stag!, b.x, b.y, b.a, 1.15 + 0.08 * leap, 1.15 - 0.05 * leap, 0xffffff, 0.72 * k);
    r.glow.put(A.extra.stag!, b.x, b.y, b.a, 1.15 + 0.08 * leap, 1.15 - 0.05 * leap, MOSS, 0.6 * k);
    if (Math.random() < 0.5) r.emit({ tex: A.feather, x: b.x + rnd(-16, 16), y: b.y + rnd(-16, 16), vx: rnd(-40, 40), vy: rnd(-40, 40), rot: rnd(0, 6), vr: rnd(-9, 9), life: 0.4, size: 0.5, tint: MOSS, glow: true, alpha: 0.7 });
    return;
  }
  if (b.mode & SPLINTER) {
    r.fxBatch.put(A.extra.splinter!, b.x, b.y, b.a + r.time * 14, 0.95, 0.95, 0xe8b878);
    r.glow.put(A.bullet, b.x - Math.cos(b.a) * 6, b.y - Math.sin(b.a) * 6, b.a, 0.7, 0.6, RESIN, 0.6 * (1 - b.k));
    return;
  }
  flying('arrow', b.mode & PERFECT ? perfect : STRAW)(r, b.x, b.y, b.a);
  // On one long line of light
  if (b.mode & PERFECT) { r.glow.put(A.cut, b.x - Math.cos(b.a) * 40, b.y - Math.sin(b.a) * 40, b.a, 1.5, 1.6, perfect, 0.95); r.glow.put(A.glow, b.x + Math.cos(b.a) * 13, b.y + Math.sin(b.a) * 13, 0, 0.22, 0.22, 0xffffff, 0.9); }
};
/** The moment to let go: the tip flashes, and four thin rays run together there */
const moment = (tint: number): Frame => (r, _sim, p, _v, x, y) => {
  if (p.charge < 1 || !sweet(p, p.active)) return;
  const k = 1 - beatOf(p, p.active, 2) / 17, tx = x + Math.cos(p.face) * 44, ty = y + Math.sin(p.face) * 44;
  for (let i = 0; i < 2; i++) r.glow.put(r.atlas.cut, tx, ty, p.face + (i * Math.PI) / 2 + Math.PI / 4, 0.35 + 0.5 * k, 2, 0xffffff, 0.95);
  r.glow.put(r.atlas.glow, tx, ty, 0, 0.35 + 0.2 * k, 0.35 + 0.2 * k, tint, 1);
  if (r.isOwn(p)) r.hud.circle(tx, ty, 9 + 12 * k).stroke({ width: 2.4, color: 0xffffff, alpha: 0.95 });
};
/** Arrows stick in whoever has been hit. Clients only know how many marks somebody carries, not whose they are. */
function pins(r: Renderer, sim: Sim, p: Player): void {
  for (let i = 0; i < sim.zn; i++) {
    const n = Math.min(3, sim.zmark[i]!);
    if (!n || (!sim.replica && (sim.zmarkof[i] !== SOURCE.bow || sim.zmarkby[i] !== p.id))) continue;
    const size = ZOMBIES[sim.ztype[i]!]!.radius;
    for (let k = 0; k < n; k++) { const a = sim.zid[i]! * 1.7 + k * 2.3; r.fxBatch.put(r.atlas.extra.pin!, sim.zx[i]! + Math.cos(a) * size * 0.95, sim.zy[i]! + Math.sin(a) * size * 0.95, a, 0.95); }
  }
}
const torn = (r: Renderer, e: FormEvent): void => {
  for (let i = 0; i < e.n; i++) { const a = e.x * 0.1 + i * 2.3; r.emit({ tex: r.atlas.extra.pin!, x: e.x + Math.cos(a) * 14, y: e.y + Math.sin(a) * 14, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, rot: a, vr: rnd(-16, 16), life: 0.34, size: 1, drag: 4 }); }
  ring(r, e.x, e.y, 0xff6a5a, 0.12, 2.6, 0.18);
  sparks(r, e.x, e.y, 0xff5a4a, 3 + e.n * 2, 190);
};
/** The wind goes along with the feet while it is drawn */
const breeze: Frame = (r, _sim, p, _v, x, y) => {
  if (!runs(p, p.active) || !p.moving) return;
  if (Math.random() < 0.45) { const a = p.dashA + Math.PI, s = rnd(-15, 15); r.emit({ tex: r.atlas.cut, x: x + Math.cos(a) * 14 - Math.sin(a) * s, y: y + Math.sin(a) * 14 + Math.cos(a) * s, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, rot: a, life: 0.2, size: 0.42, tint: BREEZE, glow: true, alpha: 0.7, drag: 3 }); }
  const tx = x + Math.cos(p.face) * 44, ty = y + Math.sin(p.face) * 44;
  if (p.charge >= 1) r.glow.put(r.atlas.glow, tx, ty, 0, 0.3, 0.3, BREEZE, 0.8 + 0.2 * Math.sin(r.time * 20));
};
const thorns: BowTrim = { feathers: ['#d8483d'], grip: '#8a2a24', more: (g, belly, tipX, tip) => { for (const s of [-1, 1]) for (const [k, n] of [[0.35, 5], [0.62, 4.4]] as const) { const x = belly + 4 - k * (belly - tipX) * 0.6, y = s * tip * k; shape(g, [[x - 1, y - 2], [x + n, y + s * 1.5], [x - 1, y + 2]], '#d9dfe8', 0.9); } } };
const sighted: BowTrim = { grip: '#2c6fa8', more: (g, belly, tipX, tip) => { circle(g, belly + 3.4, -6.4, 2.6, '#a8f0ff', 1.1); for (const s of [-1, 1]) circle(g, tipX, s * tip, 3, '#a8f0ff', 0.9); } };
/** The limbs are antlers */
const antlers: BowTrim = {
  feathers: ['#b8ffcf'], grip: '#3d6b46',
  more: (g, belly, tipX, tip) => { for (const s of [-1, 1]) for (const [k, dx, dy] of [[0.3, 10, 3], [0.55, 11, 5], [0.8, 8, 7]] as const) { const x = belly + 4 - k * (belly - tipX) * 0.75, y = s * tip * k; stroke(g, 4.6, OUT, () => { g.moveTo(x, y); g.quadraticCurveTo(x + dx * 0.7, y, x + dx, y + s * dy); }); stroke(g, 2.6, '#f3ecd8', () => { g.moveTo(x, y); g.quadraticCurveTo(x + dx * 0.7, y, x + dx, y + s * dy); }); } },
};
const BOW_WOOD = ['#e8b858', '#7d4a2c', '#eadfc4'] as const;
const chime = (f: number, horn: boolean) => effect('gun', horn ? 1.3 : 0.75, (s) => {
  s.crack(0.35, 2400, 0, 0.007);
  s.tone('triangle', 230, 180, 0.34, 0.5, 0, { drop: 0.03, fm: [2.01, 0.9] });
  s.knock([410, 880], 0.08, 0.9); s.ring(f, 0.6, 0.3, 0.01); s.ring(f * 1.5, 0.45, 0.13, 0.03);
  s.burst(0.3, 0.35, 'bandpass', 3600, 1300, 1.2, 0.012, 0.03);
  // Far away, somebody blows for the hunt
  if (horn) for (const [k, at] of [[233, 0.16], [311, 0.42]] as const) { s.tone('sawtooth', k * 0.97, k, 0.6, 0.1, at, { drop: 0.05, attack: 0.07 }); s.tone('sine', k, k, 0.6, 0.16, at, { attack: 0.07 }); }
}, { gate: 40, trim: 1, room: horn ? 'far' : 'near' });

const bow: NonNullable<LevelLooks['weapons']>['bow'] = [
  {},
  {
    art: (g) => drawBow(g, -1, 14, BOW_WOOD[0], [], sighted),
    // A ring to aim through
    gear: (g) => { circle(g, 19.5, -7, 3, '#a8f0ff', 1.2); circle(g, 19.5, -7, 1.2, '#1c4a68', 0); },
    bullet: flight(0xa8f0ff),
    frame: moment(0xa8f0ff),
    modes: { [PERFECT]: { shot: chime(1568, false) } },
    or: {
      // Two feathers that stream back from the limbs
      gear: (g) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(17, s * 6); g.quadraticCurveTo(8, s * 15, -3, s * 13); g.quadraticCurveTo(6, s * 9, 13, s * 5); g.closePath(); g.fillStyle = '#c8f2ff'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = '#205068'; g.stroke(); } },
      frame: breeze,
      // Only air behind the string
      sounds: { shot: effect('gun', 0.5, (s) => { s.crack(0.3, 2600, 0, 0.006); s.tone('triangle', 290, 220, 0.26, 0.45, 0, { drop: 0.03, fm: [2.01, 0.8] }); s.burst(0.32, 0.4, 'bandpass', 900, 3600, 1.3, 0.01, 0.05); }, { gate: 40, room: 'near' }) },
    },
  },
  {
    art: (g) => drawBow(g, -1, 14, BOW_WOOD[1], [], thorns),
    // Thorns on the grip
    gear: (g) => { for (const s of [-1, 1]) shape(g, [[15, s * 2], [26, s * 5.4], [17, s * 6]], '#e04a3c', 1); },
    bullet: flight(0xff9a80),
    frame: (r, sim, p) => pins(r, sim, p),
    forms: { [BOW_FORM.third]: torn },
    formSounds: { [BOW_FORM.third]: effect('strike', 0.4, (s) => { for (let i = 0; i < 3; i++) { s.crack(0.4, 1900 - i * 260, i * 0.05, 0.006); s.squelch(0.08, 0.4, 900, i * 0.05 + 0.01); s.knock([520 + i * 90, 1180], 0.05, 0.4, i * 0.05); } }, { room: 'near', gate: 90 }) },
    or: {
      // The wood is split, and resin runs out of it
      gear: (g) => { for (const [x, y, a] of [[18, -3, -0.5], [20, 0, 0], [18, 3, 0.5]] as const) { g.save(); g.translate(x, y); g.rotate(a); shape(g, [[-3, -1.6], [10, 0], [-3, 1.6]], '#ffc478', 1); g.restore(); } },
      forms: {
        // It bursts: splinters fly by themselves, here are the crack and the dust of it
        [BOW_FORM.burst](r, e) {
          ring(r, e.x, e.y, RESIN, 0.15, SHARDS.range / 57 / 0.2, 0.2, 0.7); r.light(e.x, e.y, 180, RESIN, 0.1);
          dust(r, e.x, e.y, 0, Math.PI, 5, 130);
          for (let i = 0; i < 4; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.extra.splinter!, x: e.x, y: e.y, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, rot: a, vr: rnd(-20, 20), life: 0.3, size: 0.8, tint: 0xe8b878, drag: 4 }); }
        },
      },
      formSounds: {
        // Dry wood that gives way
        [BOW_FORM.burst]: effect('strike', 0.42, (s) => { s.crack(0.6, 1700, 0, 0.008); s.knock([330, 720, 1450], 0.1, 0.9); s.grains(10, 0.24, 0.45, 1300, 3600, 0.01, 6, 0.03); s.thump(190, 90, 0.08, 0.5); }, { room: 'near', gate: 70 }),
      },
    },
  },
  {
    art: (g) => drawBow(g, -1, 14, BOW_WOOD[2], [], antlers),
    bullet: flight(MOSS),
    forms: { [BOW_FORM.stag](r, e) { ring(r, e.x, e.y, MOSS, 0.2, 3.4, 0.28); r.light(e.x, e.y, 320, MOSS, 0.35); for (let i = 0; i < 6; i++) { const a = e.a + rnd(-1, 1); r.emit({ tex: r.atlas.feather, x: e.x, y: e.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, rot: a, vr: rnd(-9, 9), life: 0.45, size: 0.6, tint: MOSS, glow: true }); } } },
    modes: { [HUNT]: { shot: chime(1318, true) } },
    // Hooves, two and two
    formSounds: { [BOW_FORM.stag]: effect('skill', 0.9, (s) => { for (let i = 0; i < 6; i++) { const at = 0.05 + Math.floor(i / 2) * 0.2 + (i % 2) * 0.07; s.thump(150 - (i % 2) * 25, 62, 0.09, 0.8 - i * 0.08, at); s.knock([310, 640], 0.05, 0.3, at); } s.burst(0.8, 0.16, 'bandpass', 500, 1500, 1, 0, 0.3); }, { room: 'far', trim: -3, gate: 120 }) },
  },
];

// ── Crossbow ──────────────────────────────────────────────────────

const bolt = (r: Renderer, b: Flying): void => {
  const A = r.atlas, cx = Math.cos(b.a), cy = Math.sin(b.a);
  if (b.mode & HUGE) {
    r.shadows.put(A.shadow, b.x - cx * 20 + 5, b.y - cy * 20 + 9, b.a, 1.5, 0.45);
    r.fxBatch.put(A.extra.ballistaBolt!, b.x - cx * 26, b.y - cy * 26, b.a, 1.15);
    r.glow.put(A.bullet, b.x - cx * 74, b.y - cy * 74, b.a, 3.2, 3.4, COPPER, 0.5);
    for (const s of [-1, 1]) if (Math.random() < 0.7) r.emit({ tex: A.smoke, x: b.x - cy * s * HAUL.half, y: b.y + cx * s * HAUL.half, vx: -cy * s * 70, vy: cx * s * 70, life: 0.3, size: 0.2, grow: 0.9, alpha: 0.4, tint: 0xb8a888 });
    return;
  }
  r.things.put(A.extra.harpoon!, b.x, b.y, b.a);
  r.glow.put(A.bullet, b.x - cx * 16, b.y - cy * 16, b.a, b.mode & CARGO ? 2.6 : 1.8, 0.9, IRON, 0.5, 1);
};
/** The bolt sticks out of whom it holds, for as long as it does */
const nailed = (r: Renderer, e: FormEvent): void => {
  r.emit({ tex: r.atlas.extra.harpoon!, x: e.x, y: e.y, rot: e.a, life: 0.9, size: 1.1, drag: 0 });
  ring(r, e.x, e.y, IRON, 0.1, 2.4, 0.18);
  sparks(r, e.x, e.y, 0xe8f2ff, 7, 200, e.a, 0.9);
  shake(r, 1.6);
};
const twine = (s: Synth, f: number, at = 0) => { s.tone('triangle', f * 1.5, f, 0.3, 0.4, at, { drop: 0.04, fm: [3.02, 1.4] }); s.ring(f * 5.4, 0.24, 0.1, at); };
const chainUp = effect('strike', 0.55, (s) => { s.crack(0.5, 1500, 0, 0.01); s.thump(170, 62, 0.13, 1); s.knock([260, 540, 910], 0.12, 0.8, 0.005); for (let i = 0; i < 5; i++) s.ring(1500 + i * 190, 0.07, 0.16, 0.08 + i * 0.035); }, { room: 'near', gate: 60 });
const crankShot = effect('gun', 0.38, (s) => {
  s.crack(0.4, 1900); s.thump(235, 95, 0.11, 0.8);
  s.knock([380, 920, 1850], 0.08, 1); s.tone('triangle', 145, 115, 0.18, 0.32, 0, { drop: 0.03, fm: [2.01, 1.1] });
  // Ratchet ticks right behind the shot
  for (let i = 0; i < 3; i++) s.click(2200 + i * 280, 0.32, 0.07 + i * 0.038);
}, { gate: 40, trim: 1, room: 'near' });
const firstHit = effect('strike', 0.48, (s) => {
  s.crack(0.65, 2200, 0, 0.009);
  s.driven(3.2, 0.85, (d) => { d.thump(165, 56, 0.18, 1.2); d.burst(0.12, 0.75, 'lowpass', 2400, 320, 0.8); });
  s.ring(1568, 0.34, 0.24, 0.01); s.ring(2349, 0.24, 0.14, 0.025);
}, { room: 'near', gate: 60 });
const stockOf = (wood: string, steel: string, more: (g: Ctx) => void) => (g: Ctx): void => {
  rr(g, -8, -2.8, 28, 5.6, 1.8, wood);
  const limb = () => { g.moveTo(10, -13); g.quadraticCurveTo(24, -6, 22, 0); g.quadraticCurveTo(24, 6, 10, 13); };
  stroke(g, 5.8, OUT, limb); stroke(g, 3.6, steel, limb);
  stroke(g, 1.2, '#f2eede', () => { g.moveTo(10, -13); g.lineTo(4, 0); g.lineTo(10, 13); });
  more(g);
};
const crossbow: NonNullable<LevelLooks['weapons']>['crossbow'] = [
  {},
  {
    // A barbed bolt, and the rope for it on a drum
    art: stockOf('#5d3c22', '#a4b2c6', (g) => { arrow(g, 5, 31, 0, '#4a90e2', '#ffffff'); shape(g, [[25, -1], [19, -5], [22, 0]], '#e8eef6', 0.9); shape(g, [[25, 1], [19, 5], [22, 0]], '#e8eef6', 0.9); circle(g, -2, 5, 4.4, '#d9b77a'); circle(g, -2, 5, 1.6, '#6b4526', 0.8); }),
    // The rope drum on the lower side of the stock
    gear: (g) => { circle(g, -2, 5.4, 4.4, '#d9b77a'); circle(g, -2, 5.4, 1.6, '#6b4526', 0.8); },
    bullet: bolt,
    forms: { [BOLT.nailed]: nailed },
    formSounds: { [BOLT.nailed]: chainUp },
    or: {
      // A brass crank wheel on the upper side of the stock
      gear: (g) => { circle(g, -2, -5.6, 4.4, '#f0be52'); circle(g, -2, -5.6, 1.6, '#5c3c12', 0.8); rr(g, -6, -9.6, 7.6, 2.2, 0.9, '#ffe28a', '#3d280c', 0.8); },
      special: {
        [CRANK]: {
          shot(r, e) { sparks(r, e.x, e.y, 0xffd460, 4, 150, e.a + Math.PI, 0.8); r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * 14, y: e.y + Math.sin(e.a) * 14, rot: e.a, life: 0.1, size: 0.65, tint: 0xffe488, glow: true }); },
          bullet(r, b) {
            const cx = Math.cos(b.a), cy = Math.sin(b.a);
            r.glow.put(r.atlas.cut, b.x - cx * 24, b.y - cy * 24, b.a, 1.15, 1.3, 0xffd460, 0.85);
            r.glow.put(r.atlas.glow, b.x + cx * 10, b.y + cy * 10, 0, 0.2, 0.2, 0xfff0b0, 0.85);
          },
        },
      },
      modes: { [CRANK]: { shot: crankShot } },
    },
  },
  {
    // A reel of steel wire on either side
    art: stockOf('#3b424e', '#c9d4e2', (g) => { arrow(g, 5, 31, 0, '#7df0ff', '#ffffff'); for (const s of [-1, 1]) { circle(g, 13, s * 8.6, 4, '#8d99ab'); circle(g, 13, s * 8.6, 2.4, '#e4f6ff', 0.7); circle(g, 13, s * 8.6, 1, '#2a2f37', 0); } }),
    // Wire spools on the bow limbs
    gear: (g) => { for (const s of [-1, 1]) { circle(g, 13, s * 9, 3.8, '#8d99ab'); circle(g, 13, s * 9, 2.2, '#aef0ff', 0.7); } },
    special: {
      [WIRED]: {
        bullet(r, b) { r.glow.put(r.atlas.cut, b.x - Math.cos(b.a) * 26, b.y - Math.sin(b.a) * 26, b.a, 1.2, 0.9, 0x9ef4ff, 0.75); },
      },
    },
    forms: {
      [BOLT.strung](r, e) { ring(r, e.x, e.y, 0xe4f6ff, 0.35, -0.8, 0.25); },
      [BOLT.trip](r, e) { dust(r, e.x, e.y, 0, Math.PI, 4, 90); for (const s of [-1, 1]) r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, vx: Math.cos(e.a) * s * 260, vy: Math.sin(e.a) * s * 260, rot: e.a, life: 0.18, size: 0.7, tint: 0xe4f6ff, glow: true }); },
    },
    formSounds: {
      [BOLT.strung]: effect('skill', 0.45, (s) => { twine(s, 330); s.grains(8, 0.18, 0.3, 2400, 4200); }, { room: 'near', trim: -4, gate: 80 }),
      [BOLT.trip]: effect('strike', 0.45, (s) => { twine(s, 210); s.thump(130, 55, 0.14, 0.8, 0.09); s.burst(0.12, 0.25, 'lowpass', 900, 260, 0.8, 0.1); }, { room: 'near', gate: 110, trim: -2 }),
    },
    or: {
      // Gleaming gold-crimson broadhead on the nose for the opening strike
      gear: (g) => { shape(g, [[34, 0], [21, -5.6], [24, 0], [21, 5.6]], '#ffd460', 1.1); shape(g, [[31, 0], [23, -2.6], [25, 0], [23, 2.6]], '#ffffff', 0); },
      special: {
        [FIRST]: {
          bullet(r, b) {
            const cx = Math.cos(b.a), cy = Math.sin(b.a);
            r.glow.put(r.atlas.glow, b.x + cx * 12, b.y + cy * 12, 0, 0.34, 0.34, 0xffe066, 0.95);
            r.glow.put(r.atlas.cut, b.x - cx * 18, b.y - cy * 18, b.a, 1.4, 1.8, 0xff8a48, 0.85);
          },
        },
      },
      forms: {
        [BOLT.first](r, e) {
          ring(r, e.x, e.y, 0xffe066, 0.14, 4.4, 0.22); r.light(e.x, e.y, 260, 0xffc850, 0.16);
          for (const off of [-0.65, 0.65]) r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + off, life: 0.17, size: 1.1, tint: 0xffffff, glow: true });
          sparks(r, e.x, e.y, 0xffd050, 9, 260, e.a, 1.1);
        },
      },
      formSounds: { [BOLT.first]: firstHit },
    },
  },
  {
    // A wooden frame with ropes, as wide as the hands can hold
    art: (g) => {
      rr(g, -11, -4.4, 40, 8.8, 2, '#8a5a30'); rr(g, -11, -1.2, 40, 2.4, 0.6, '#5c381c', '', 0);
      const limb = () => { g.moveTo(8, -15); g.quadraticCurveTo(27, -10, 26, 0); g.quadraticCurveTo(27, 10, 8, 15); };
      stroke(g, 7.4, OUT, limb); stroke(g, 5, '#b9773a', limb);
      for (const s of [-1, 1]) { rr(g, 15, s * 9 - 3.4, 8, 6.8, 1.6, '#e2c48a'); rr(g, 17.6, s * 9 - 3.4, 1.2, 6.8, 0, '#8a6a3a', '', 0); }
      stroke(g, 2, '#f2eede', () => { g.moveTo(8, -15); g.lineTo(-3, 0); g.lineTo(8, 15); });
      rr(g, -3, -2.2, 44, 4.4, 1, '#c98a48'); shape(g, [[55, 0], [38, -6.4], [42, 0], [38, 6.4]], '#e8eef6', 1.3); for (const x of [6, 26]) rr(g, x, -3, 3, 6, 0.6, '#3b424e', '', 0);
    },
    bullet: bolt,
    shot(r, e) { twang(r, e); for (const s of [-1, 0, 1]) dust(r, e.x, e.y, e.a + s * 1.2, 0.4, 2, 150); r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a + Math.PI / 2, life: 0.12, size: 0.9, tint: COPPER, glow: true }); shake(r, 4.5, 10); },
    forms: {
      [BOLT.burst](r, e) {
        ring(r, e.x, e.y, COPPER, 0.3, 6, 0.26); r.light(e.x, e.y, 420, COPPER, 0.3);
        for (let i = 0; i < 11; i++) { const a = rnd(0, 6.28), v = rnd(120, 330); r.emit({ tex: r.atlas.gib[i % 3]!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rnd(-16, 16), life: rnd(0.3, 0.55), size: rnd(0.4, 0.8), tint: i % 3 ? 0xa8713c : 0xd8c49a, drag: 4 }); }
      },
    },
    sounds: { shot: effect('heavy', 1, (s) => {
      // The rope groans, then everything lets go
      s.growl(95, 130, 0.12, 0.35, [420, 900], 0, 0.06);
      s.crack(0.7, 1300, 0.07, 0.014);
      s.driven(3.6, 0.9, (d) => { d.thump(180, 52, 0.3, 1.4, 0.07, 0.07); d.burst(0.12, 0.8, 'lowpass', 2200, 260, 0.8, 0.07); });
      s.tone('triangle', 82, 64, 0.5, 0.5, 0.08, { drop: 0.05, fm: [2.01, 1.6] }); s.knock([170, 390, 760], 0.2, 0.9, 0.075);
      s.burst(0.5, 0.25, 'bandpass', 1400, 400, 1, 0.1, 0.05);
    }, { room: 'far', gate: 60 }) },
    formSounds: { [BOLT.burst]: effect('blast', 1, (s) => { s.driven(3.4, 0.9, (d) => { d.thump(120, 38, 0.42, 1.4, 0, 0.1); d.burst(0.3, 0.9, 'lowpass', 2400, 160, 0.8); }); s.knock([210, 470, 980], 0.16, 0.8, 0.01); s.grains(14, 0.5, 0.4, 500, 2400, 0.05, 5, 0.04); }, { room: 'far', gate: 80, trim: -2 }) },
  },
];

// ── Triple bow ────────────────────────────────────────────────────

const pace = (r: Renderer, b: Flying): void => {
  flying(b.mode & FROST ? 'arrowFrost' : 'arrow', b.mode & FROST ? ELEMENTS[0] : 0xffe070)(r, b.x, b.y, b.a);
};
/** The ways of the outer two, and a small ring where all three meet */
const ways = (tint: number): Frame => (r, sim, p, _v, x, y) => {
  if (p.charge <= 0 || !r.isOwn(p)) return;
  const full = p.charge >= 1, far = MEET.min + meet(sim, p, drawnAt(weapon('tribow'), p.charge).range!) * MEET.each, big = far / (2 * Math.sin(FAN)), cx = Math.cos(p.face), cy = Math.sin(p.face), n = Math.max(4, Math.round(far / 18));
  const at = (k: number, s: number) => { const t = FAN * (1 - 2 * k), on = big * (Math.sin(FAN) - Math.sin(t)), off = s * big * (Math.cos(t) - Math.cos(FAN)); return [x + cx * on - cy * off, y + cy * on + cx * off] as const; };
  for (const s of [-1, 1]) for (let i = Math.ceil((40 / far) * n); i < n; i++) { const [ax, ay] = at(i / n, s), [bx, by] = at((i + 0.45) / n, s); r.hud.moveTo(ax, ay).lineTo(bx, by); }
  r.hud.stroke({ width: full ? 2.6 : 1.8, color: full ? tint : 0xf4f1e6, alpha: full ? 0.8 : 0.45 });
  r.hud.circle(x + cx * far, y + cy * far, full ? 11 : 8).stroke({ width: 2.4, color: full ? tint : 0xf4f1e6, alpha: full ? 0.9 : 0.5 });
};
/** Straight outer aim lines when Crossfire was not chosen */
const straight = (tint: number): Frame => (r, _sim, p, _v, x, y) => {
  if (p.charge <= 0 || !r.isOwn(p)) return;
  const full = p.charge >= 1, def = drawnAt(weapon('tribow'), p.charge), reach = Math.min(330, def.range! * 0.5), off = weapon('tribow').fan!;
  for (const s of [-1, 1]) {
    const ax = Math.cos(p.face + s * off), ay = Math.sin(p.face + s * off);
    for (let d = 46; d < reach; d += 16) r.hud.moveTo(x + ax * d, y + ay * d).lineTo(x + ax * (d + 7), y + ay * (d + 7));
  }
  r.hud.stroke({ width: full ? 2.6 : 1.8, color: full ? tint : 0xf4f1e6, alpha: full ? 0.8 : 0.45 });
};
const frosted: BowTrim = { feathers: ['#bfe8ff', '#e4f8ff', '#bfe8ff'], grip: '#2c6fa8', more: (g, belly) => { for (const [i, y] of [-9, 0, 9].entries()) circle(g, belly + (y ? 2 : 3), y, 2.8, i === 1 ? '#ffffff' : '#9ee0ff', 1); } };
const crossed: BowTrim = { feathers: ['#5ad1c2', '#f4f1e6', '#5ad1c2'], grip: '#1f7a70', more: (g, belly) => { for (const s of [-1, 1]) stroke(g, 2, '#5ad1c2', () => { g.moveTo(belly + 2, s * 5); g.lineTo(belly + 5, s * 11); }); } };
/** Two wings that hold the string */
const winged: BowTrim = {
  feathers: FEATHERS, grip: '#c79a2a',
  more: (g, belly, tipX, tip) => { for (const s of [-1, 1]) for (const [k, long] of [[0.28, 9], [0.48, 11], [0.68, 11], [0.86, 9]] as const) { const x = belly + 3 - k * (belly - tipX) * 0.8, y = s * tip * k; shape(g, [[x - 2, y - s * 3], [x + long, y + s * 3], [x + long - 4, y + s * 5], [x - 2, y + s * 3]], '#ffffff', 1); } circle(g, belly + 1, 0, 3, '#ffd23a', 1); },
};
const TRI_WOOD = ['#ffd75a', '#6498d4', '#fff3cf'] as const;
const whistles = (f: number) => effect('gun', 0.6, (s) => {
  s.crack(0.25, 1800, 0, 0.008);
  s.tone('triangle', f * 1.25, f, 0.32, 0.5, 0, { drop: 0.03, fm: [2.01, 0.9] }); s.knock([f * 2.3, f * 4.9], 0.09, 0.9);
  // Three of them, and they end on the same note
  for (const [i, k] of [1900, 2350, 2850].entries()) s.tone('sine', k, 2350, 0.26, 0.09, 0.03 + i * 0.012, { attack: 0.03 });
}, { gate: 40, trim: -1 });
const sparkShot = effect('gun', 0.48, (s) => {
  s.crack(0.35, 2400, 0, 0.007); s.tone('triangle', 260, 210, 0.24, 0.45, 0, { drop: 0.03, fm: [2.01, 0.9] });
  s.click(3400, 0.35, 0.02); s.burst(0.18, 0.35, 'bandpass', 2400, 5200, 1.4, 0.015);
}, { gate: 40, trim: -1 });
const pierceShot = effect('gun', 0.52, (s) => {
  s.crack(0.4, 2800, 0, 0.007); s.tone('triangle', 290, 220, 0.28, 0.48, 0, { drop: 0.03, fm: [2.01, 0.8] });
  s.ring(2400, 0.32, 0.22, 0.01); s.burst(0.26, 0.35, 'bandpass', 4200, 1800, 1.4, 0.01, 0.02);
}, { gate: 40, trim: -1 });
const tribow: NonNullable<LevelLooks['weapons']>['tribow'] = [
  {},
  {
    art: (g) => { drawBow(g, -1, 14, TRI_WOOD[0], [], crossed); },
    // Teal sight prongs on the limbs
    gear: (g) => { for (const s of [-1, 1]) shape(g, [[15, s * 7], [24, s * 9.5], [16, s * 11]], '#5ad1c2', 1); },
    bullet: pace,
    special: {
      [CROSS]: {
        bullet(r, b) { r.glow.put(r.atlas.cut, b.x - Math.cos(b.a) * 18, b.y - Math.sin(b.a) * 18, b.a, 1.1, 1, 0x8df0e2, 0.7); },
      },
    },
    frame: ways(0x8df0e2),
    sounds: { shot: whistles(233) },
    or: {
      // Gold spark coils on the limbs
      gear: (g) => { for (const s of [-1, 1]) { circle(g, 16, s * 9.5, 3.2, '#ffe84a', 1); circle(g, 16, s * 9.5, 1.2, '#ff8a20', 0); } },
      special: {
        [SPARK]: {
          bullet(r, b) {
            r.glow.put(r.atlas.glow, b.x + Math.cos(b.a) * 10, b.y + Math.sin(b.a) * 10, 0, 0.24, 0.24, ELEMENTS[2], 0.9);
            if (Math.random() < 0.35) r.emit({ x: b.x, y: b.y, vx: rnd(-50, 50), vy: rnd(-50, 50), life: 0.18, size: 0.28, tint: ELEMENTS[2], glow: true });
          },
        },
      },
      frame: straight(ELEMENTS[2]),
      forms: { [HEAVEN.arc](r, e) { ring(r, e.x, e.y, ELEMENTS[2], 0.12, 2.8, 0.16); sparks(r, e.x, e.y, ELEMENTS[2], 5, 180); } },
      modes: { [SPARK]: { shot: sparkShot } },
      formSounds: { [HEAVEN.arc]: effect('strike', 0.28, (s) => { s.click(3300, 0.45); s.burst(0.14, 0.4, 'bandpass', 1800, 4800, 1.3, 0.01); s.ring(2200, 0.18, 0.18, 0.01); }, { room: 'near', gate: 70, trim: -3 }) },
    },
  },
  {
    art: (g) => drawBow(g, -1, 14, TRI_WOOD[1], [], frosted),
    // Ice crystal tips on the ends of the limbs
    gear: (g) => { for (const s of [-1, 1]) shape(g, [[8, s * 13], [16, s * 15], [10, s * 17], [4, s * 14]], '#a8e2ff', 0.9); circle(g, 18, 0, 2.6, '#d4f4ff', 0.9); },
    special: {
      [FROST]: {
        bullet(r, b) {
          r.glow.put(r.atlas.glow, b.x + Math.cos(b.a) * 12, b.y + Math.sin(b.a) * 12, 0, 0.26, 0.26, ELEMENTS[0], 0.9);
          if (Math.random() < 0.35) r.emit({ x: b.x, y: b.y, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.22, size: 0.3, tint: ELEMENTS[0], glow: true });
        },
      },
    },
    forms: { [HEAVEN.frost](r, e) { ring(r, e.x, e.y, ELEMENTS[0], 0.12, 3, 0.2); sparks(r, e.x, e.y, 0xd8f4ff, 5, 150); } },
    formSounds: { [HEAVEN.frost]: effect('strike', 0.34, (s) => { s.ring(2350, 0.26, 0.24); s.ring(3520, 0.18, 0.12, 0.02); s.burst(0.12, 0.3, 'highpass', 3200, 5600, 0.9, 0.01); }, { room: 'near', gate: 90, trim: -2 }) },
    or: {
      // Steel lance fins at the front of the grip
      gear: (g) => { for (const s of [-1, 1]) shape(g, [[17, s * 2], [29, s * 4.6], [19, s * 6]], '#e2f2ff', 1); },
      special: {
        [PIERCE]: {
          bullet(r, b) {
            const cx = Math.cos(b.a), cy = Math.sin(b.a);
            r.glow.put(r.atlas.cut, b.x - cx * 32, b.y - cy * 32, b.a, 1.55, 1.5, 0xd4f4ff, 0.9);
            r.glow.put(r.atlas.glow, b.x + cx * 13, b.y + cy * 13, 0, 0.22, 0.22, 0xffffff, 0.9);
          },
        },
      },
      forms: { [HEAVEN.pierce](r, e) { r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: e.a, life: 0.16, size: 0.95, tint: 0xd4f4ff, glow: true }); sparks(r, e.x, e.y, 0xd4f4ff, 4, 190, e.a, 0.5); } },
      modes: { [PIERCE]: { shot: pierceShot } },
      formSounds: { [HEAVEN.pierce]: effect('strike', 0.3, (s) => { s.crack(0.4, 2400, 0, 0.007); s.ring(2100, 0.2, 0.18); s.burst(0.12, 0.3, 'bandpass', 3400, 1400, 1.2, 0.01); }, { room: 'near', gate: 70, trim: -3 }) },
    },
  },
  {
    art: (g) => drawBow(g, -1, 14, TRI_WOOD[2], [], winged),
    forms: {
      // Straight up they go
      [HEAVEN.rain](r, e, sim) {
        const p = sim.players[e.player];
        if (p) for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.extra[TIPPED[i]!]!, x: p.x + (i - 1) * 9, y: p.y - 20, vx: (i - 1) * 24, vy: -820, rot: -Math.PI / 2, life: 0.32, size: 1, drag: 0 });
        ring(r, e.x, e.y, SKY, 1.2, -1.6, 0.4, 0.7);
      },
    },
    sounds: { shot: whistles(262) },
    // A second of nothing, then they come down
    formSounds: { [HEAVEN.rain]: effect('skill', 1.5, (s) => { s.tone('sine', 900, 2600, 0.3, 0.14, 0, { attack: 0.05 }); for (let i = 0; i < RAIN.arrows; i++) { const at = RAIN.after + i * RAIN.apart; s.tone('sine', 2500, 900, 0.09, 0.08, at - 0.08, { attack: 0.02 }); s.knock([260 + (i % 3) * 70, 620], 0.06, 0.6, at); s.thump(140, 66, 0.07, 0.6, at); } }, { room: 'far', trim: -1 }) },
  },
];
/** The shadow of every arrow, then the arrow itself, then it sticks in the ground for a moment */
function heaven(r: Renderer, z: { x: number; y: number; life: number }): void {
  const since = life(z) - RAIN.after;
  for (let n = 0; n < RAIN.arrows; n++) {
    const t = since - n * RAIN.apart, at = drop(n), x = z.x + at.x, y = z.y + at.y, tint = ELEMENTS[n % 3]!;
    if (t > 0.4) continue;
    if (t >= 0) {
      const k = 1 - t / 0.4;
      r.things.put(r.atlas.extra[TIPPED[n % 3]!]!, x, y - 9, Math.PI / 2 - 0.2, 1, 1, 0xffffff, Math.min(1, k * 2));
      r.glow.put(r.atlas.ring, x, y, 0, (RAIN.r / 57) * (1.25 - k * k * 0.9), undefined, tint, 0.8 * k * k);
      continue;
    }
    const near = Math.min(1, (t + RAIN.after) / RAIN.after);
    r.things.put(r.atlas.glow, x, y, 0, 0.6 - 0.25 * near, 0.45 - 0.2 * near, 0x000000, 0.2 + 0.55 * near);
    r.glow.put(r.atlas.ring, x, y, 0, RAIN.r / 57, undefined, tint, 0.06 + 0.16 * near);
    if (t > -0.16) r.fxBatch.put(r.atlas.extra[TIPPED[n % 3]!]!, x, y + t * 1300, Math.PI / 2, 1.15);
  }
}

// ── Leap ──────────────────────────────────────────────────────────

const loosed = (tint: number) => (r: Renderer, b: Flying): void => { flying('arrow', tint)(r, b.x, b.y, b.a); };
/** Whoever has stepped into the caltrops takes some along in their feet */
const spiked: Frame = (r, sim, p) => {
  const c = sim.zones.find((z) => z.kind === 'caltrops' && z.owner === p.id);
  if (!c) return;
  for (let i = 0; i < sim.zn; i++) {
    if (!(sim.zchill[i]! > 0) || Math.hypot(sim.zx[i]! - c.x, sim.zy[i]! - c.y) > 260) continue;
    const a = sim.zrot[i]!, step = Math.sin(sim.zwalk[i]! * 1.6) * 6;
    for (const s of [-1, 1]) r.things.put(r.atlas.extra.barb!, sim.zx[i]! + Math.cos(a) * s * step - Math.sin(a) * s * 8, sim.zy[i]! + Math.sin(a) * s * step + Math.cos(a) * s * 8, a + s, 1.1);
  }
};
function thrown(r: Renderer, e: At | { x: number; y: number }, tint: number): void {
  ring(r, e.x, e.y, tint, 0.35, 4.4, 0.26);
  for (let i = 0; i < 11; i++) { const a = rnd(0, 6.28), v = rnd(90, 300); r.emit({ tex: r.atlas.extra.barb!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: rnd(-18, 18), life: rnd(0.25, 0.4), size: 1, drag: 5 }); }
  dust(r, e.x, e.y, 0, Math.PI, 6, 130);
}
const jump = (s: Synth, clinks: number) => { s.thump(160, 85, 0.09, 0.5); s.burst(0.3, 0.6, 'bandpass', 450, 1700, 0.9, 0, 0.09); for (let i = 0; i < clinks; i++) s.ring(2100 + ((i * 370) % 1300), 0.1, 0.12, 0.13 + i * 0.035, [1, 2.41]); };
const leap: readonly LevelLook[] = [
  {},
  {
    used(r, e) { thrown(r, e, 0xffc48a); },
    frame: spiked,
    sounds: { used: effect('skill', 0.65, (s) => jump(s, 9), { trim: -2 }) },
  },
  {
    bullet: loosed(0xd8ffb0),
    forms: { [LEAPT.arrow](r, e) { twang(r, { x: e.x + Math.cos(e.a) * 18, y: e.y + Math.sin(e.a) * 18 - 12, a: e.a }); r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a) * 26, y: e.y + Math.sin(e.a) * 26, rot: e.a, life: 0.12, size: 0.6, tint: 0xd8ffb0, glow: true }); } },
    formSounds: { [LEAPT.arrow]: string(247, -4) },
  },
  {
    forms: { [LEAPT.bait](r, e) { for (let i = 0; i < 6; i++) { const a = rnd(0, 6.28); r.emit({ x: e.x, y: e.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.3, size: 0.45, tint: 0xb8323a, drag: 5 }); } ring(r, e.x, e.y, 0xff7a6a, 0.8, -1.2, 0.35, 0.8); } },
    units: {
      // A leg with the bone in it, and flies above. It gets smaller, but never blinks.
      meat(r: Renderer, u: Unit, x: number, y: number) {
        const left = Math.min(1, 0.55 + u.life * 0.3);
        r.things.put(r.atlas.extra.meat!, x, y, u.id * 1.3, 1.15 * left);
        r.glow.put(r.atlas.ring, x, y, 0, 0.34 + 0.05 * Math.sin(r.time * 6), undefined, 0xff8a7a, 0.4);
        for (let i = 0; i < 3; i++) { const a = r.time * (5 + i) + i * 2; r.fxBatch.put(r.atlas.dot, x + Math.cos(a) * 14, y - 10 + Math.sin(a * 1.7) * 9, 0, 0.26, 0.26, 0x14100c); }
      },
    },
    formSounds: { [LEAPT.bait]: effect('skill', 0.8, (s) => { s.squelch(0.16, 0.8, 620); s.thump(140, 70, 0.08, 0.5); s.tone('sawtooth', 215, 235, 0.5, 0.05, 0.14, { attack: 0.1, fm: [0.12, 0.3] }); s.tone('sawtooth', 262, 240, 0.4, 0.04, 0.24, { attack: 0.1, fm: [0.15, 0.3] }); }, { room: 'near', trim: -4 }) },
  },
  {
    bullet: loosed(LILAC),
    used(r, e) { thrown(r, e, LILAC); for (let i = 0; i < 10; i++) { const a = rnd(0, 6.28); r.emit({ tex: r.atlas.feather, x: e.x, y: e.y, vx: Math.cos(a) * rnd(40, 170), vy: Math.sin(a) * rnd(40, 170), rot: a, vr: rnd(-8, 8), life: rnd(0.4, 0.5), size: 0.8, tint: i % 2 ? 0xffffff : LILAC, glow: i % 2 === 0 }); } },
    // Wide wings that beat once and carry
    frame(r, sim, p, v, x, y, dt) {
      spiked(r, sim, p, v, x, y, dt);
      if (p.dash <= 0) return;
      const k = 1 - p.dash / airTime(p.abilities.find((a) => a.id === 'leap')?.tier ?? 5), open = Math.min(1, k * 7, (1 - k) * 7), beat = 1 + 0.16 * Math.sin(k * 11), high = 16 * Math.sin(k * Math.PI);
      for (const s of [-1, 1]) for (const [batch, tint, alpha] of [[r.fxBatch, 0xffffff, 0.75], [r.glow, LILAC, 0.55]] as const) batch.put(r.atlas.extra.owlWing!, x - Math.sin(p.face) * s * 9, y - high + Math.cos(p.face) * s * 9, p.face, 1.35, s * 1.35 * open * beat, tint, alpha, 0.5, 0.06);
      if (!r.isOwn(p)) return;
      for (let d = 46; d < 330; d += 18) r.hud.moveTo(x + Math.cos(p.face) * d, y + Math.sin(p.face) * d).lineTo(x + Math.cos(p.face) * (d + 8), y + Math.sin(p.face) * (d + 8));
      r.hud.stroke({ width: 2.4, color: LILAC, alpha: 0.8 });
    },
    sounds: { used: effect('skill', 0.95, (s) => { jump(s, 6); for (const at of [0.02, 0.24, 0.46]) s.burst(0.24, 0.5, 'bandpass', 300, 900, 0.9, at, 0.09); s.tone('sine', 420, 370, 0.3, 0.12, 0.4, { attack: 0.06, fm: [0.06, 0.2] }); }, { trim: -1 }) },
    formSounds: { [LEAPT.arrow]: string(294, -5) },
  },
];

// ── The dog ───────────────────────────────────────────────────────

const as = (coat: Coat) => ({ dog: (r: Renderer, u: Unit, x: number, y: number) => dog(r, u, x, y, coat) });
const bark = (s: Synth, f: number, at: number, v = 1.1) => { s.growl(f, f / 2, 0.13, v, [f * 2, f * 4, f * 7.6], at, 0.008); s.thump(f * 0.58, f * 0.3, 0.07, 0.3 * v, at); };
const sic: readonly LevelLook[] = [
  {},
  {
    // A red scarf, and a purse on it
    units: as({ neck: 'dogScarf' }),
    forms: { [DOGGY.fetch](r, e) { ring(r, e.x, e.y, 0xffd24a, 0.12, 1.8, 0.2); sparks(r, e.x, e.y, 0xffd24a, 5, 130); } },
    formSounds: { [DOGGY.fetch]: effect('skill', 0.4, (s) => { bark(s, 420, 0.05, 0.9); s.ring(2093, 0.16, 0.16); s.ring(2637, 0.2, 0.14, 0.06); }, { room: 'near', trim: -7, gate: 240 }) },
  },
  {
    // A collar with spikes, and a muzzle that has bitten somebody
    units: as({ neck: 'dogSpikes', maw: 'dogMaw' }),
    forms: { [DOGGY.limp](r, e) { for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28); r.emit({ x: e.x, y: e.y + 6, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.3, size: 0.45, tint: 0xb01826, drag: 5 }); } r.emit({ tex: r.atlas.cut, x: e.x, y: e.y + 6, rot: 0.5, life: 0.16, size: 0.6, tint: 0xff5a5a, glow: true }); } },
    formSounds: { [DOGGY.limp]: effect('strike', 0.32, (s) => { s.crack(0.5, 1200, 0, 0.01); s.knock([340, 700], 0.05, 0.8); s.growl(210, 130, 0.18, 0.5, [500, 1100], 0.02, 0.02); }, { room: 'near', gate: 160, trim: -3 }) },
  },
  {
    // A wolf, and two that are not quite there
    units: { ...as({ of: 'wolf', size: 1.1, neck: 'dogSpikes' }), packdog: (r, u, x, y) => dog(r, u, x, y, { of: 'wolf', ghost: GHOST }) },
    forms: { [DOGGY.howl](r, e) { for (const [size, grow] of [[0.2, 4.4], [0.05, 3]] as const) ring(r, e.x, e.y, GHOST, size, grow, 0.34, 0.8); } },
    formSounds: { [DOGGY.howl]: effect('special', 1.2, (s) => { for (const [f, at] of [[392, 0], [494, 0.1], [587, 0.2]] as const) s.tone('sine', f * 0.75, f, 0.75, 0.2, at, { drop: 0.2, attack: 0.1, fm: [1, 0.35] }); s.burst(0.8, 0.08, 'bandpass', 700, 1400, 1.4, 0.1, 0.3); }, { room: 'far', trim: -3 }) },
  },
  {
    // Black, three heads, and embers wherever it goes
    units: { dog(r, u, x, y) {
      r.glow.put(r.atlas.glow, x, y, 0, 0.7, 0.7, HELL, 0.28 + 0.06 * Math.sin(r.time * 7));
      dog(r, u, x, y, { of: 'hell', size: 1.24, heads: HEADS.more + 1, eyes: HELL });
      if (Math.random() < 0.18) r.emit({ x: x + rnd(-10, 10), y: y + rnd(-8, 8), vx: rnd(-14, 14), vy: -46, life: 0.45, size: 0.3, tint: HELL, glow: true, drag: 0 });
    } },
    forms: { [DOGGY.breath](r, e) {
      const { range, half } = HEADS.breath;
      for (let i = 0; i < 13; i++) { const a = e.a + rnd(-half, half) * 0.8, v = range * rnd(1.6, 3.4); r.emit({ tex: r.atlas.glow, x: e.x + Math.cos(a) * 14, y: e.y + Math.sin(a) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.2, 0.34), size: rnd(0.14, 0.26), grow: 0.9, tint: i % 3 ? HELL : 0xffc050, glow: true, alpha: 0.7, drag: 2 }); }
    } },
    sounds: { used: effect('special', 1.1, (s) => { s.tone('sine', 1400, 2050, 0.12, 0.2, 0, { attack: 0.02 }); for (const [f, at] of [[170, 0.16], [128, 0.3], [205, 0.42]] as const) bark(s, f, at, 1.3); s.driven(2.6, 0.5, (d) => d.growl(78, 62, 0.5, 0.8, [260, 620], 0.5, 0.06)); }, { room: 'far' }) },
    formSounds: { [DOGGY.breath]: effect('blast', 0.6, (s) => { s.burst(0.42, 0.8, 'lowpass', 1500, 320, 0.8, 0, 0.06); s.burst(0.3, 0.3, 'bandpass', 2400, 900, 0.9, 0.03, 0.05); s.growl(90, 70, 0.36, 0.5, [300, 700], 0, 0.04); }, { room: 'near', trim: -6, gate: 200 }) },
  },
];

// ── Dive roll ─────────────────────────────────────────────────────

const heels = (tint: number): Frame => (r, _sim, p, _v, x, y) => {
  const k = p.after[0] / RUN.seconds;
  if (k <= 0 || !p.moving || p.roll > 0) return;
  const a = p.dashA + Math.PI;
  for (const s of [-1, 1]) r.glow.put(r.atlas.cut, x + Math.cos(a) * 26 - Math.sin(a) * s * 9, y + Math.sin(a) * 26 + Math.cos(a) * s * 9, a, 0.42, 1, tint, 0.6 * k);
  if (Math.random() < 0.3) dust(r, x + Math.cos(a) * 12, y + Math.sin(a) * 12, a, 0.6, 1, 70);
};
/** Something just missed: the next hit is a sure one, a glint at what is in the hand says so and runs out */
const keen = (tint: number): Frame => (r, sim, p, v, x, y, dt) => {
  heels(tint)(r, sim, p, v, x, y, dt);
  if (p.follow <= 0 || tumbling(p)) return;
  const tx = x + Math.cos(p.face) * 42, ty = y + Math.sin(p.face) * 42, turn = r.time * 2.4, beat = 0.75 + 0.25 * Math.sin(r.time * 12);
  for (let i = 0; i < 2; i++) r.glow.put(r.atlas.cut, tx, ty, turn + (i * Math.PI) / 2, 0.42 * beat, 1.7, 0xffe27a, 0.95);
  r.glow.put(r.atlas.glow, tx, ty, 0, 0.22, 0.22, 0xffe27a, 0.9);
  if (r.isOwn(p)) r.hud.moveTo(x, y - 31).arc(x, y, 31, -Math.PI / 2, -Math.PI / 2 + Math.min(0.999, p.follow / SHARP.seconds) * 6.28).stroke({ width: 3, color: 0xffe27a, alpha: 0.85 });
};
/** Where a second press leads: dots on the way and a ring around the next one that closes as the time runs out */
function onward(r: Renderer, p: Player, x: number, y: number): void {
  const to = nextPin(p);
  if (!to) return;
  const own = r.isOwn(p) ? 1 : 0.35, dx = to.x - x, dy = to.y - y, d = Math.hypot(dx, dy), size = 20 + 16 * (p.spring / BOUNCE.seconds);
  for (let k = 30; k < d - 22; k += 15) r.hud.circle(x + (dx / d) * k, y + (dy / d) * k, 2.8);
  r.hud.fill({ color: STRIPE, alpha: 0.85 * own });
  r.hud.circle(to.x, to.y, 20).stroke({ width: 3.4, color: STRIPE, alpha: 0.95 * own }).circle(to.x, to.y, size).stroke({ width: 2, color: 0xffffff, alpha: 0.8 * own });
}
const over = (v: number) => effect('strike', 0.5, (s) => { for (const [i, f] of [520, 610, 470, 690].entries()) { s.knock([f, f * 2.2], 0.07, 0.8 * v, 0.02 + i * 0.045); s.click(1500 + i * 160, 0.25, 0.02 + i * 0.045); } s.thump(150, 62, 0.12, 0.9); }, { room: 'near', gate: 90, trim: -2 });
const roll: readonly LevelLook[] = [
  {},
  {
    frame: heels(0xd8ecff),
    forms: { [ROLLED.run](r, e) { dust(r, e.x, e.y, e.a + Math.PI, 0.8, 8, 190); r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, vx: -Math.cos(e.a) * 160, vy: -Math.sin(e.a) * 160, rot: e.a, life: 0.2, size: 0.9, tint: 0xd8ecff, glow: true }); } },
    formSounds: { [ROLLED.run]: effect('skill', 0.45, (s) => { for (let i = 0; i < 4; i++) { s.thump(185 - (i % 2) * 30, 90, 0.05, 0.6 - i * 0.1, i * 0.085); s.burst(0.05, 0.25, 'bandpass', 1700, 700, 1, i * 0.085); } }, { room: 'near', trim: -6 }) },
  },
  {
    frame: keen(0xd8ecff),
    forms: { [ROLLED.graze](r, e) { ring(r, e.x, e.y, 0xffe27a, 0.9, -1.4, 0.24); sparks(r, e.x, e.y, 0xffe27a, 6, 150); } },
    formSounds: { [ROLLED.graze]: effect('skill', 0.4, (s) => { s.burst(0.05, 0.5, 'highpass', 4200, 5600, 0.8); s.burst(0.05, 0.4, 'highpass', 4600, 6000, 0.8, 0.09); s.ring(1976, 0.26, 0.2, 0.1); }, { room: 'near', trim: -4, gate: 200 }) },
  },
  {
    forms: { [ROLLED.pin](r, e) {
      r.emit({ tex: r.atlas.extra.bowlingPin!, x: e.x, y: e.y, vx: Math.cos(e.a) * 260, vy: Math.sin(e.a) * 260, rot: e.a, vr: rnd(-18, 18), life: 0.42, size: 1.1, drag: 3 });
      ring(r, e.x, e.y, 0xffffff, 0.1, 2.2, 0.16);
      dust(r, e.x, e.y, e.a, 0.7, 3, 120);
    } },
    formSounds: { [ROLLED.pin]: over(1) },
  },
  {
    // A ball in red and white, and nothing of the acrobat to be seen inside
    frame(r, sim, p, v, x, y, dt) {
      keen(STRIPE)(r, sim, p, v, x, y, dt);
      onward(r, p, x, y);
      if (!tumbling(p)) return;
      const high = y - v.root.position.y, size = 1.1 + high / 60;
      v.root.visible = false;
      r.fxBatch.put(r.atlas.extra.cannonball!, x, y - high, p.dashA + r.time * 16, size);
      r.glow.put(r.atlas.bullet, x - Math.cos(p.dashA) * 26, y - high - Math.sin(p.dashA) * 26, p.dashA, 1.9, 5, STRIPE, 0.55);
    },
    used(r, e, p) { for (let i = 0; i < 6; i++) dust(r, e.x, e.y, p.dashA + Math.PI, 0.7, 2, 200); r.emit({ tex: r.atlas.cut, x: e.x, y: e.y, rot: p.dashA + Math.PI / 2, life: 0.14, size: 1, tint: 0xffc070, glow: true }); shake(r, 2.4); },
    forms: { [ROLLED.bounce](r, e) { ring(r, e.x, e.y, STRIPE, 0.25, 3.6, 0.22); for (let i = 0; i < 8; i++) { const a = e.a + Math.PI + rnd(-1, 1); r.emit({ tex: r.atlas.feather, x: e.x, y: e.y, vx: Math.cos(a) * rnd(60, 220), vy: Math.sin(a) * rnd(60, 220), rot: a, vr: rnd(-14, 14), life: 0.4, size: 0.55, tint: i % 2 ? STRIPE : 0xffffff }); } shake(r, 1.4 + e.n * 0.4); } },
    sounds: { used: effect('skill', 0.7, (s) => { s.crack(0.5, 1300, 0, 0.012); s.driven(3, 0.9, (d) => { d.thump(170, 48, 0.28, 1.3, 0, 0.07); d.burst(0.14, 0.7, 'lowpass', 1900, 240, 0.8); }); s.burst(0.35, 0.3, 'bandpass', 700, 1700, 1, 0.04, 0.05); }, { room: 'near', trim: -2 }) },
    formSounds: { [ROLLED.bounce]: effect('skill', 0.5, (s) => { s.tone('triangle', 190, 520, 0.2, 0.4, 0, { attack: 0.005, fm: [0.5, 1.4] }); s.thump(230, 110, 0.12, 1); s.knock([440, 930], 0.08, 0.6); s.burst(0.05, 0.35, 'bandpass', 2100, 1400, 1); }, { room: 'near', trim: -2 }) },
  },
];

const WOLF = { light: '#a9b6c8', shade: '#566379', coat: '#8492a8', dark: '#39435a', pale: '#e8eef8', collar: '#3f9a4a' }, PITCH = { light: '#4a4048', shade: '#17131a', coat: '#2a242c', dark: '#0e0b10', pale: '#6a4038', collar: '#b03a1c' };
const tinted = (feather: string, head: string): [number, number, (g: Ctx) => void] => [34, 12, (g) => arrow(g, -12, 13, 0, feather, head)];
export const hunt: LevelLooks = {
  weapons: { bow, crossbow, tribow },
  abilities: { leap, sic, roll },
  zones: {
    // From the nail to whoever has shot it, wherever they go
    wire(r, z, sim) {
      const p = sim.players[z.owner];
      if (!p) return;
      const x = (p.x + p.px) / 2 + p.ex, y = (p.y + p.py) / 2 + p.ey, d = Math.hypot(z.x - x, z.y - y) || 1, fade = Math.min(1, z.life * 4), glint = (r.time * 1.7) % 1;
      if (d > WIRE.long + 60) return;
      thread(r, x + ((z.x - x) / d) * 18, y + ((z.y - y) / d) * 18, z.x, z.y, 0xe4f6ff, 1, 0.85 * fade);
      r.glow.put(r.atlas.cut, x + (z.x - x) * glint, y + (z.y - y) * glint, Math.atan2(z.y - y, z.x - x), 0.6, 1.6, 0xffffff, 0.9 * fade);
      r.things.put(r.atlas.extra.harpoon!, z.x, z.y, Math.atan2(z.y - y, z.x - x), 1, 1, 0xffffff, fade);
    },
    rain(r, z) { heaven(r, z); },
  },
  textures: {
    ...stagesOf('bow', '2', BOW_WOOD[0], sighted), ...stagesOf('bow', '3', BOW_WOOD[1], thorns), ...stagesOf('bow', '4', BOW_WOOD[2], antlers),
    ...stagesOf('tribow', '2', TRI_WOOD[0], crossed), ...stagesOf('tribow', '3', TRI_WOOD[1], frosted), ...stagesOf('tribow', '4', TRI_WOOD[2], winged),
    ...dogTextures('wolf', WOLF), ...dogTextures('hell', PITCH),
    arrowFrost: tinted(FEATHERS[0], '#ffffff'), arrowFire: tinted(FEATHERS[1], '#ffd08a'), arrowSpark: tinted(FEATHERS[2], '#fff9c0'),
    // The end of an arrow that sticks out of somebody
    pin: [22, 12, (g) => { stroke(g, 3.6, OUT, () => { g.moveTo(-9, 0); g.lineTo(5, 0); }); stroke(g, 1.8, '#d9b77a', () => { g.moveTo(-9, 0); g.lineTo(5, 0); }); for (const s of [-1, 1]) shape(g, [[1, 0], [4, s * 4.2], [9, s * 4.2], [6, 0]], '#d8483d', 0.8); }],
    // From above: a long back, a neck stretched out, and the antlers wide on both sides
    stag: [84, 60, (g) => {
      const line = (w: number, path: () => void) => stroke(g, w, '#f4fff6', path);
      for (const s of [-1, 1]) { line(3.4, () => { g.moveTo(-20, s * 6); g.lineTo(-34, s * 13); }); line(3.4, () => { g.moveTo(6, s * 7); g.lineTo(18, s * 15); }); }
      g.beginPath(); g.moveTo(-28, 0); g.quadraticCurveTo(-24, -11, -8, -9); g.quadraticCurveTo(6, -11, 14, -5); g.lineTo(27, -3.6); g.quadraticCurveTo(38, 0, 27, 3.6); g.lineTo(14, 5); g.quadraticCurveTo(6, 11, -8, 9); g.quadraticCurveTo(-24, 11, -28, 0); g.closePath(); g.fillStyle = '#f4fff6'; g.fill();
      for (const s of [-1, 1]) { line(2.8, () => { g.moveTo(23, s * 3); g.quadraticCurveTo(16, s * 14, 28, s * 25); }); line(2.2, () => { g.moveTo(19.5, s * 12); g.lineTo(31, s * 12); }); line(2.2, () => { g.moveTo(21, s * 18); g.lineTo(34, s * 18); }); line(2.2, () => { g.moveTo(18, s * 14); g.lineTo(9, s * 22); }); }
    }],
    harpoon: [38, 16, (g) => { stroke(g, 5.4, OUT, () => { g.moveTo(-13, 0); g.lineTo(9, 0); }); stroke(g, 3, '#a4b2c6', () => { g.moveTo(-13, 0); g.lineTo(9, 0); }); shape(g, [[17, 0], [5, -6], [8, -1.4], [8, 1.4], [5, 6]], '#f2f7ff', 1.1); circle(g, -14, 0, 2.6, '#d9b77a', 1); }],
    ballistaBolt: [92, 24, (g) => { rr(g, -38, -3.4, 62, 6.8, 1.6, '#c98a48'); rr(g, -38, 0.6, 62, 2, 0.6, '#8a5a30', '', 0); for (const x of [-22, 2, 16]) rr(g, x, -4.2, 4, 8.4, 0.8, '#59616d', undefined, 0.9); shape(g, [[44, 0], [20, -9.4], [26, 0], [20, 9.4]], '#e8eef6', 1.6); for (const s of [-1, 1]) shape(g, [[-24, s * 2], [-34, s * 10], [-43, s * 10], [-38, s * 2]], '#b8482e', 1.2); }],
    wire: [64, 5, (g) => { g.fillStyle = '#fff'; g.fillRect(-32, -1.1, 64, 2.2); }],
    barb: [11, 11, (g) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28 + 0.4; shape(g, [[Math.cos(a) * 4.6, Math.sin(a) * 4.6], [Math.cos(a + 2) * 1.4, Math.sin(a + 2) * 1.4], [Math.cos(a - 2) * 1.4, Math.sin(a - 2) * 1.4]], '#e2e8f0', 0.8); } }],
    meat: [36, 24, (g) => { stroke(g, 7, OUT, () => { g.moveTo(-12, 0); g.lineTo(6, 0); }); stroke(g, 4.4, '#f4ecd8', () => { g.moveTo(-12, 0); g.lineTo(6, 0); }); for (const s of [-1, 1]) circle(g, -13, s * 2.6, 2.9, '#f4ecd8', 1); g.beginPath(); g.ellipse(5, 0, 10.5, 8.4, 0, 0, 7); g.fillStyle = '#b8323a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = OUT; g.stroke(); g.beginPath(); g.ellipse(6.4, -1.4, 6, 4.2, 0, 0, 7); g.fillStyle = '#e8737a'; g.fill(); circle(g, 7, -1.2, 1.9, '#f4ecd8', 0.7); }],
    // One wing, its shoulder at the upper edge
    owlWing: [58, 60, (g) => { for (const [x, y, w] of [[-23, 12, 6], [-20, 25, 6.4], [-13, 37, 6.6], [-3, 46, 6.6], [8, 50, 6]] as const) { g.beginPath(); g.moveTo(8 - w, -26); g.quadraticCurveTo(x - w, y * 0.4 - 26, x, y - 24); g.quadraticCurveTo(x + w * 1.6, y * 0.4 - 24, 12 + w * 0.6, -26); g.closePath(); g.fillStyle = 'rgba(240,234,255,.62)'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(); } }],
    dogScarf: [16, 24, (g) => { shape(g, [[2, -8], [-7, 0], [2, 8]], '#dc3a34', 1); rr(g, 0, -8.4, 4.4, 16.8, 2, '#f0564a', undefined, 1); circle(g, -2.2, 0, 2.3, '#ffd24a', 0.8); }],
    dogSpikes: [16, 24, (g) => { for (const y of [-7.4, -3.7, 0, 3.7, 7.4]) shape(g, [[1, y - 1.7], [5.4, y], [1, y + 1.7]], '#e8eef6', 0.7); rr(g, -2.4, -8, 4.6, 16, 1.8, '#3a2a2c', undefined, 1); }],
    dogMaw: [28, 24, (g) => { rr(g, 5.4, -3, 5, 6, 2, 'rgba(176,24,38,.85)', '', 0); for (const y of [-2.6, 1.6]) circle(g, 4.6, y, 1.2, 'rgba(176,24,38,.85)', 0); }],
    bowlingPin: [28, 14, (g) => { g.beginPath(); g.moveTo(-12, 0); g.quadraticCurveTo(-11, -6, -3, -5.6); g.quadraticCurveTo(3, -5, 5, -2); g.quadraticCurveTo(8, -4.4, 11, -2.6); g.quadraticCurveTo(13, 0, 11, 2.6); g.quadraticCurveTo(8, 4.4, 5, 2); g.quadraticCurveTo(3, 5, -3, 5.6); g.quadraticCurveTo(-11, 6, -12, 0); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = OUT; g.stroke(); rr(g, 3, -2.4, 1.8, 4.8, 0.4, '#dc3a34', '', 0); rr(g, 6, -3, 1.6, 6, 0.4, '#dc3a34', '', 0); }],
    cannonball: [42, 42, (g) => {
      g.save(); g.beginPath(); g.arc(0, 0, 17.5, 0, 7); g.clip(); g.fillStyle = '#fbf6ec'; g.fillRect(-20, -20, 40, 40);
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 20, (i / 4) * 6.283, ((i + 0.5) / 4) * 6.283); g.closePath(); g.fillStyle = '#e0343f'; g.fill(); }
      g.restore(); g.beginPath(); g.arc(0, 0, 17.5, 0, 7); g.lineWidth = 2.2; g.strokeStyle = OUT; g.stroke(); circle(g, 0, 0, 4.4, '#ffd24a', 1.2);
    }],
  },
};
