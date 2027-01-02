/** Raise Dead, Wand, Skull Staff and Soul Storm at every level. The rules are in src/sim/levels/undead.ts. */
import { RISEN, UNITS, type UnitKind } from '../../sim/content';
import { BEARERS, DREAD, EYE, EYE_OF, FORK, FUSED, GRAVE_SHOT, HOUND, HYDRA, JOINED, LICH, MANY, NOTE, OPENS, PLAYS, RAISED, SKULL, STORM, STRAY, UNDERTOW, WAND, WATCH, WISP, again, climbing, limbs, shoulders, waiting } from '../../sim/levels/undead';
import type { FormEvent, Player, Sim } from '../../sim/sim';
import { SOURCE } from '../../sim/tally';
import type { Unit } from '../../sim/units';
import type { Synth } from '../../synth';
import { effect, type Effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { bolt, bone, raisedUnit, shape, skull, wisp } from '../looks/necromancer';
import { memory } from '../memory';
import type { Renderer } from '../renderer';
import type { Flying, LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
type Units = NonNullable<LevelLook['units']>;
const SOUL = 0x5dffa0, PALE = 0xd8ffe8, DARK = '#17140f';
/** One colour for each last form: the baton, the lich, the eye, the king */
const NIGHT = 0x96a2ff, LILAC = 0xc77dff, YELLOW = 0xe2ff5a, GOLD = 0xffd873;

function ring(r: Renderer, x: number, y: number, tint: number, size: number, grow: number, life = 0.25): void {
  r.emit({ tex: r.atlas.ring, x, y, life, size, grow, tint, glow: true, drag: 0 });
}
function sparks(r: Renderer, x: number, y: number, tint: number, n: number, v: number): void {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), s = rnd(0.3, 1) * v; r.emit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.18, 0.42), size: rnd(0.25, 0.5), tint, glow: true, drag: 4 }); }
}
/** Light that flies from one place to another and gets there. far: how far it is */
function drawn(r: Renderer, x: number, y: number, a: number, far: number, tint: number, size = 0.3, life = 0.3): void {
  const v = far / life;
  for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.glow, x: x - Math.cos(a) * i * 7, y: y - Math.sin(a) * i * 7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, size: size * (1 - i * 0.25), tint: i ? tint : PALE, glow: true, drag: 0 });
}
/** Two rows of teeth that snap shut */
function jaws(r: Renderer, x: number, y: number, a: number, tint: number, size: number): void {
  for (const s of [-1, 1]) r.emit({ tex: r.atlas.extra.jaw!, x: x - Math.sin(a) * s * 15 * size, y: y + Math.cos(a) * s * 15 * size, vx: Math.sin(a) * s * 88 * size, vy: -Math.cos(a) * s * 88 * size, rot: a + (s < 0 ? 0 : Math.PI), life: 0.3, size, tint, drag: 5 });
  ring(r, x, y, tint === 0xffffff ? SOUL : tint, 0.2, 2.4 * size, 0.26);
  r.emit({ tex: r.atlas.glow, x, y, life: 0.22, size: 0.55 * size, tint: tint === 0xffffff ? SOUL : tint, glow: true });
}

// ── Raise Dead ─────────────────────────────────────────────────────

/** What they were glows in their eyes: walker, runner, spitter, bloater, brute, boss */
const EYES = [PALE, 0xffe23a, 0xc6ff3a, 0xff9a3a, 0xff4a3a, 0xffffff];
/** The heads of a hydra have just bitten, by its owner: when */
const snapped = memory<number>();

function shroud(r: Renderer, u: Unit, x: number, y: number): void {
  // Threads of light from shoulder to shoulder show whom the others help to carry
  for (const o of shoulders(r.lowEffects ? [] : units, u)) {
    if (o.id < u.id) continue;
    const a = Math.atan2(o.y - y, o.x - x), d = Math.hypot(o.x - x, o.y - y);
    r.glow.put(r.atlas.cut, x + Math.cos(a) * d * 0.5, y + Math.sin(a) * d * 0.5, a, d / 78, 1.3, SOUL, 0.5 * (1 - d / BEARERS.near) + 0.2);
  }
}
/** Of the frame that is being drawn, so that nobody has to be passed around */
let units: readonly Unit[] = [];
/** One of the raised at a level: cloth from II on, eyes from III, cracks on the second life from IV */
const body = (level: number) => (r: Renderer, u: Unit, x: number, y: number, sim: Sim): void => {
  units = sim.units;
  const size = UNITS[u.kind].radius / 13, deep = climbing(u), second = level > 3 && again(u);
  if (!deep) shroud(r, u, x, y);
  const v = Math.hypot(u.x - u.px, u.y - u.py) * 60;
  if (v > 330) for (let i = 1; i < 4; i++) r.glow.put(r.atlas.glow, x - Math.cos(u.face) * i * 13, y - Math.sin(u.face) * i * 13, 0, 0.5 * size, 0.34 * size, EYES[RISEN.indexOf(u.kind)]!, 0.5 - i * 0.12);
  raisedUnit(r, u, x, y, level > 2 ? EYES[RISEN.indexOf(u.kind)]! : PALE, second ? 0xe8f4ff : undefined);
  if (deep) return;
  // Not over the face, so that one still sees what it is
  const sway = u.x !== u.px || u.y !== u.py ? Math.sin(r.time * 9 + u.id) * 0.12 : 0;
  r.zombies.put(r.atlas.extra[level > 4 ? 'pallGold' : 'pall']!, x - Math.cos(u.face) * 5 * size, y - Math.sin(u.face) * 5 * size, u.face + sway, size, size, 0xffffff, second ? 0.55 : 0.95);
  if (second && Math.random() < 0.12) r.emit({ tex: r.atlas.smoke, x: x + rnd(-10, 10), y: y + 8, vy: -34, life: 0.5, size: 0.2, grow: 0.3, tint: 0xd8cfb8, alpha: 0.5 });
};
const NECK = 4;
/** A heap of ribs and six necks that sway, each with its own head */
function hydra(r: Renderer, u: Unit, x: number, y: number): void {
  const A = r.atlas, up = r.helpers.up(u, 1 - climbing(u)), bitten = Math.max(0, 1 - (r.time - (snapped(r).get(u.owner) ?? -9)) / 0.28), weak = u.hp / u.max < 0.15 && r.time % 0.25 < 0.1 ? 0.5 : 1;
  if (up < 1) r.things.put(A.extra.grave!, x, y, u.id, 2 * Math.min(1, up * 3));
  r.glow.put(A.glow, x, y, 0, 1.1, 1.1, GOLD, 0.14 * weak);
  r.zombies.put(A.extra.hydraBody!, x, y, u.face, up, up, 0xffffff, weak);
  for (let h = 0; h < HYDRA.heads; h++) {
    const side = h - (HYDRA.heads - 1) / 2, lunge = h % 2 === Math.floor(r.time * 4) % 2 ? bitten : bitten * 0.4;
    const base = u.face + side * 0.6, sway = Math.sin(r.time * 2.6 + h * 1.9) * 0.2, long = (34 + 5 * Math.sin(r.time * 3.1 + h * 2.3) + 22 * lunge) * up;
    let hx = x, hy = y;
    for (let k = 1; k <= NECK; k++) {
      const d = 20 * up + (long * k) / NECK, a = base + (sway * k) / NECK;
      hx = x + Math.cos(a) * d; hy = y + Math.sin(a) * d;
      if (k < NECK) r.zombies.put(A.extra.vertebra!, hx, hy, a, (0.95 - k * 0.05) * up, (0.95 - k * 0.05) * up, 0xd8cdb0, weak);
    }
    const to = base + sway - side * 0.16;
    r.zombies.put(A.extra.hydraHead!, hx, hy, to, up, up, 0xffffff, weak);
    for (const s of [-1, 1]) r.glow.put(A.glow, hx + Math.cos(to) * 4 - Math.sin(to) * s * 3.4, hy + Math.sin(to) * 4 + Math.cos(to) * s * 3.4, 0, 0.09, 0.09, GOLD, weak);
  }
  r.lights.put(A.glow, x, y, 0, 3.4, 3.4, GOLD, 0.14);
}
const army = (level: number): Units => Object.fromEntries([...RISEN.map((kind) => [kind, body(level)]), ...(level > 4 ? [['hydra', hydra]] : [])]) as Partial<Record<UnitKind, never>>;

/** They can become one: gold runs from each of the six to the middle */
function gathering(r: Renderer, sim: Sim, p: Player): void {
  if (!r.isOwn(p)) return;
  const six = limbs(sim, p);
  if (!six.length) return;
  const x = six.reduce((n, u) => n + u.x, 0) / six.length, y = six.reduce((n, u) => n + u.y, 0) / six.length, beat = 0.6 + 0.4 * Math.sin(r.time * 5);
  for (const u of six) {
    const k = (r.time * 0.9 + u.id * 0.17) % 1;
    r.glow.put(r.atlas.ring, u.x, u.y, 0, 0.42, 0.42, GOLD, 0.55 * beat);
    r.glow.put(r.atlas.glow, u.x + (x - u.x) * k, u.y + (y - u.y) * k, 0, 0.17, 0.17, GOLD, 0.7 * (1 - k));
  }
}
/** The groan of the raised. low: how deep, voices: how many join in */
const groan = (s: Synth, low: number, voices: readonly number[]) => {
  s.driven(2.5, 0.7, (d) => { for (const [i, f] of voices.entries()) d.growl(low * f, low * f * 1.5, 1, 0.8 / voices.length, [290 * f, 640, 1200], i * 0.05, 0.3); });
};

// ── Wand ───────────────────────────────────────────────────────────

/** The curse is as strong as it gets */
function cursed(r: Renderer, e: FormEvent): void {
  r.light(e.x, e.y, 200, LILAC, 0.2);
  r.emit({ tex: r.atlas.extra.hex!, x: e.x, y: e.y, vr: 9, life: 0.35, size: 2.2, grow: -3.6, tint: LILAC, glow: true, drag: 0 });
  sparks(r, e.x, e.y, LILAC, 6, 130);
}
/** A sign turns on the ground below whoever is cursed. It grows with every hit. */
function signs(r: Renderer, sim: Sim, p: Player): void {
  for (let i = 0; i < sim.zn; i++) {
    const n = Math.min(3, sim.zmark[i]!);
    if (!n || (!sim.replica && (sim.zmarkof[i] !== SOURCE.wand || sim.zmarkby[i] !== p.id))) continue;
    r.things.put(r.atlas.extra.hex!, sim.zx[i]!, sim.zy[i]!, r.time * (0.6 + n * 0.5), 0.55 + 0.32 * n + 0.05 * Math.sin(r.time * 6), undefined, LILAC, 0.5 + 0.15 * n);
  }
}
/** A bolt that gets bigger and paler on its way, with a ring for each third of it */
function grown(r: Renderer, b: Flying, tint: number, size: number): void {
  bolt(r, b.x, b.y, b.a, size * (1 + b.k * 0.9), tint);
  for (let k = 1; k <= b.k * 4; k++) r.glow.put(r.atlas.cut, b.x - Math.cos(b.a) * k * 9, b.y - Math.sin(b.a) * k * 9, b.a + Math.PI / 2, 0.36 - k * 0.05, 2.4, PALE, 0.8);
}
const FROST = 0xc4dcff, TONGUE = 0xff7a9a;
/** One half of a bolt, thin and quick, that wriggles on its way */
function tongue(r: Renderer, b: Flying): void {
  const fade = Math.min(1, (1 - b.k) * 4), wave = 0.35 * Math.sin(r.time * 38 + b.i * 2);
  bolt(r, b.x, b.y, b.a, 0.5, TONGUE);
  r.glow.put(r.atlas.cut, b.x - Math.cos(b.a) * 11, b.y - Math.sin(b.a) * 11, b.a + wave, 0.5, 1.4, TONGUE, 0.9 * fade);
}
const flash = (tint: number, size: number): NonNullable<LevelLook['shot']> => (r, e) => {
  r.light(e.x, e.y, 150 * size, tint, 0.08);
  r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.12, size: 0.5 * size, tint, glow: true });
  ring(r, e.x, e.y, PALE, 0.08 * size, 1.5 * size, 0.16);
};
/** Glassy and hollow like the first wand, by so much higher or lower */
const glass = (s: Synth, f: number, len = 0.24) => { s.tone('sine', 640 * f, 330 * f, len, 0.5, 0, { drop: 0.1, fm: [2.76, 1.3] }); s.thump(220, 100, 0.08, 0.4); s.burst(0.16, 0.2, 'bandpass', 2300 * f, 800 * f, 1.8, 0, 0.012); };
/** A minor chord with a ninth, one after the other */
const TUNE = [440, 523.3, 659.3, 880, 987.8] as const;
const tune = Object.fromEntries(TUNE.map((f, k) => [WAND.note + k, effect('strike', 0.6, (s) => {
  s.tone('triangle', f, f, 0.5, 0.34, 0, { attack: 0.004, fm: [2, 0.7] }); s.tone('sine', f * 2, f * 2, 0.3, 0.12, 0, { attack: 0.004 }); s.knock([f * 1.5, f * 3.1], 0.04, 0.2);
}, { room: 'far', trim: -2 })])) as Record<number, Effect>;
const played = Object.fromEntries(TUNE.map((_, k) => [WAND.note + k, (r: Renderer, e: FormEvent) => {
  r.light(e.x, e.y, 170, NIGHT, 0.14);
  ring(r, e.x, e.y, NIGHT, 0.12, 2.6, 0.22);
  sparks(r, e.x, e.y, NIGHT, 4, 110);
}])) as NonNullable<LevelLook['forms']>;

// ── Skull Staff ────────────────────────────────────────────────────

/** A skull in the air. Its jaw opens and shuts. */
function flyingSkull(r: Renderer, b: Flying, tint: number, size: number): void {
  const back = (d: number) => [b.x - Math.cos(b.a) * d * size, b.y - Math.sin(b.a) * d * size] as const;
  for (let k = r.lowEffects ? 2 : 4; k > 0; k--) r.glow.put(r.atlas.glow, ...back(6 + k * 7), 0, (0.5 - k * 0.07) * size, undefined, tint, 0.55 - k * 0.1);
  r.lights.put(r.atlas.glow, b.x, b.y, 0, 1.8 * size, undefined, tint, 0.45);
  const open = 0.5 + 0.5 * Math.sin(r.time * 26 + b.i);
  r.fxBatch.put(r.atlas.extra.chin!, b.x + Math.cos(b.a) * open * 3 * size, b.y + Math.sin(b.a) * open * 3 * size, b.a, size * 1.25, size * (1.05 + open * 0.3), 0xffffff);
  r.fxBatch.put(r.atlas.extra.cranium!, b.x, b.y, b.a, size * 1.25);
  for (const s of [-1, 1]) r.glow.put(r.atlas.glow, b.x + Math.cos(b.a) * 4 * size - Math.sin(b.a) * s * 2.9 * size, b.y + Math.sin(b.a) * 4 * size + Math.cos(b.a) * s * 2.9 * size, 0, 0.09 * size, 0.09 * size, tint, 1);
}
/** A crown of skulls that turns around whoever holds the staff */
const crown: NonNullable<LevelLook['frame']> = (r, _sim, p, v, x, y) => {
  const n = Math.min(LICH.most, p.beat[p.active]);
  if (!v.weapon.visible) return;
  for (let k = 0; k < n; k++) {
    const a = r.time * 1.5 + (k / n) * Math.PI * 2, d = 47 + 2 * Math.sin(r.time * 4 + k), cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d;
    r.glow.put(r.atlas.glow, cx, cy, 0, 0.3, 0.3, LILAC, 0.6);
    r.fxBatch.put(r.atlas.extra.cranium!, cx, cy, a, 1);
    r.glow.put(r.atlas.dot, cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 0, 0.4, 0.4, LILAC, 1);
  }
  if (n === LICH.most) r.glow.put(r.atlas.ring, x, y, 0, 0.84, 0.84, LILAC, 0.25 + 0.1 * Math.sin(r.time * 5));
};
const howl = (s: Synth, f: number) => {
  s.driven(2.2, 0.8, (d) => { d.tone('sine', 300 * f, 98 * f, 0.42, 0.8, 0, { drop: 0.16, fm: [1.41, 1.6] }); d.thump(190, 72, 0.2, 0.7); });
  s.burst(0.4, 0.2, 'bandpass', 850 * f, 300 * f, 2, 0.02, 0.04);
};
/** Teeth on teeth, n times */
const clack = (s: Synth, n: number, from: number, apart: number, vol: number, f = 1) => { for (let i = 0; i < n; i++) s.knock([880 * f, 1760 * f, 2900 * f], 0.028, vol, from + i * apart); };

// ── Soul Storm ─────────────────────────────────────────────────────

/** Souls that have found nobody go round, against the way of the ones of the necromancer and further out */
const swarm: NonNullable<LevelLook['frame']> = (r, _sim, p, v, x, y) => {
  const n = Math.min(UNDERTOW.most, waiting(p.beat[p.active])), tails = r.lowEffects ? 1 : 3;
  if (!v.weapon.visible) return;
  for (let k = 0; k < n; k++) {
    const a = -r.time * 2.1 + (k / n) * Math.PI * 2, d = 57 + 5 * Math.sin(r.time * 3 + k * 1.7);
    for (let t = tails - 1; t >= 0; t--) wisp(r, x + Math.cos(a + t * 0.12) * d, y + Math.sin(a + t * 0.12) * d, 1 - t * 0.25, 0.9 - t * 0.25, 0x7dffd0);
  }
};
const snake = (r: Renderer, b: Flying, tint: number, size: number) => {
  const w = Math.sin(r.time * 18 + b.a * 9) * 2.5;
  bolt(r, b.x + Math.cos(b.a + 1.57) * w, b.y + Math.sin(b.a + 1.57) * w, b.a, size, tint);
};
/** Arms of a whirl that lie on the ground, and an eye in the middle that looks where it goes */
function eye(r: Renderer, b: Flying): void {
  const A = r.atlas, up = Math.min(1, b.k * 8, (1 - b.k) * 7), arms = r.lowEffects ? 3 : 5, dots = r.lowEffects ? 5 : 8;
  r.things.put(A.extra.eyePit!, b.x, b.y, -r.time * 2, up * 1.15, up * 1.15, 0xffffff, 0.75 * up);
  for (let i = 0; i < arms; i++) for (let k = 1; k <= dots; k++) {
    const d = (EYE_OF.r * 0.86 * k) / dots, a = r.time * 4 + (i / arms) * Math.PI * 2 + k * 0.34;
    r.glow.put(A.cut, b.x + Math.cos(a) * d * up, b.y + Math.sin(a) * d * up, a + 1.3, 0.24 + 0.05 * k, 2.6, SOUL, 0.42 * up * (1.1 - k / dots));
  }
  const blink = r.time % 1.7 < 0.1 ? 0.2 : 1;
  r.fxBatch.put(A.extra.eyeBall!, b.x, b.y, b.a, up, up * blink);
  r.glow.put(A.glow, b.x, b.y, 0, 0.75 * up, 0.75 * up, YELLOW, 0.45);
  r.lights.put(A.glow, b.x, b.y, 0, 4.5 * up, 4.5 * up, SOUL, 0.5);
}
const choir = (s: Synth, n: number, f: number) => {
  for (let i = 0; i < n; i++) s.tone('sine', (370 + i * 97) * f, (520 + i * 61) * f, 0.45, 0.72 / n, i * 0.022, { attack: 0.03, fm: [1.41, 0.9] });
  s.burst(0.5, 0.35, 'bandpass', 600 * f, 1900 * f, 2.2, 0, 0.09); s.thump(170, 82, 0.13, 0.5);
};

/** The staff itself, for all levels of the soul storm. fork: colour of the horns, orb: outer and inner colour */
function stormStaff(g: Ctx, wood: string, fork: string, orb: readonly [string, string], more: number): void {
  rr(g, -10, -1.9, 38, 3.8, 1.5, wood);
  for (const s of [-1, 1]) {
    shape(g, [25, s * 2, 33, s * 12, 50, s * 7, 38, s * 7.5, 32, s * 2], fork, DARK, 1.1);
    if (more) shape(g, [20, s * 2, 20, s * (8 + more * 2), 32, s * (13 + more), 26, s * 5], fork, DARK, 1.1);
  }
  circle(g, 36, 0, 7, orb[0], 1.2); circle(g, 36, 0, 3.4, orb[1]);
}

export const undead: LevelLooks = {
  textures: {
    // A strip of black cloth over the shoulders, for the king with a hem of gold
    pall: [30, 34, (g) => pall(g, '#5b4a78')],
    pallGold: [30, 34, (g) => { pall(g, '#d9a93c'); circle(g, 0, 0, 2.4, '#ffd873', 1); }],
    hydraBody: [80, 72, (g) => {
      // A dark hollow with ribs across it, legs like a spider's and a heart of gold
      for (const t of [-1, 1]) for (const [x, to] of [[-20, -32], [-4, -8], [10, 20]] as const) bone(g, x, t * 15, to, t * 30, 5);
      bone(g, -20, 0, -36, 0, 5);
      g.beginPath(); g.ellipse(-3, 0, 25, 20, 0, 0, 7); g.fillStyle = '#231a14'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0c0907'; g.stroke();
      g.lineCap = 'round';
      for (const [c, w] of [[DARK, 6], ['#b9ae8e', 3.6]] as const) { g.strokeStyle = c; g.lineWidth = w; for (const [x, h] of [[-19, 13], [-9, 18], [2, 18], [13, 13]] as const) { g.beginPath(); g.moveTo(x - 3, -h); g.quadraticCurveTo(x + 6, 0, x - 3, h); g.stroke(); } }
      circle(g, -4, 0, 7, '#c37a22', 1.4); circle(g, -4, 0, 3.6, '#ffe9a8');
    }],
    vertebra: [16, 16, (g) => { bone(g, 0, -4, 0, 4, 3); circle(g, 0, 0, 3.6, '#efe8d3', 1.1); }],
    hydraHead: [36, 30, (g) => {
      for (const s of [-1, 1]) shape(g, [-6, s * 5, -15, s * 12, -1, s * 9], '#cfb27a', DARK, 1.2);
      shape(g, [4, -6, 15, -3.5, 15, 3.5, 4, 6], '#e3dcc4', DARK, 1.2); skull(g, -1, 0, 8);
      for (const y of [-2, 0, 2]) { g.beginPath(); g.moveTo(10, y); g.lineTo(15, y); g.lineWidth = 0.9; g.strokeStyle = DARK; g.stroke(); }
    }],
    jaw: [26, 14, (g) => { rr(g, -11, -5, 22, 5, 2, '#efe8d3', DARK, 1.2); for (let i = 0; i < 5; i++) shape(g, [-10 + i * 4.4, 0, -6 + i * 4.4, 0, -8 + i * 4.4, 5.5], '#ffffff', DARK, 0.9); }],
    // A ring with a seven-pointed star in it
    hex: [44, 44, (g) => {
      g.strokeStyle = '#fff'; g.lineJoin = 'round';
      for (const [d, w] of [[19.5, 1.8], [15.5, 0.9]] as const) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, d, 0, 7); g.stroke(); }
      g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i < 7; i++) { const a = ((i * 3) / 7) * Math.PI * 2; g.lineTo(Math.cos(a) * 15.5, Math.sin(a) * 15.5); }
      g.closePath(); g.stroke();
    }],
    // A quaver whose head is a small skull
    quaver: [26, 34, (g) => {
      for (const [c, w] of [[DARK, 4.4], ['#eef0ff', 2.2]] as const) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(3, 8); g.lineTo(3, -12); g.quadraticCurveTo(4, -5, 10, -3); g.stroke(); }
      g.save(); g.translate(-1, 9); g.rotate(1.2); skull(g, 0, 0, 5); g.restore();
    }],
    cranium: [18, 18, (g) => { circle(g, -1, 0, 5.8, '#f4eedc', 1.3); for (const s of [-1, 1]) circle(g, 2, s * 2.4, 1.7, '#12201a'); }],
    chin: [20, 14, (g) => { rr(g, 0, -4, 7.5, 8, 2, '#d8cfb4', DARK, 1.1); for (const y of [-1.6, 1.6]) { g.beginPath(); g.moveTo(3.5, y); g.lineTo(7.4, y); g.lineWidth = 0.9; g.strokeStyle = DARK; g.stroke(); } }],
    // A face that is nothing but a mouth
    wail: [30, 40, (g) => { g.beginPath(); g.ellipse(0, 0, 11, 16, 0, 0, 7); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 4.4, -5, 2.2, 3.4, 0, 0, 7); g.fill(); } g.beginPath(); g.ellipse(0, 6, 3.4, 6, 0, 0, 7); g.fill(); }],
    eyePit: [96, 96, (g) => { const d = g.createRadialGradient(0, 0, 4, 0, 0, 46); d.addColorStop(0, 'rgba(4,20,14,.95)'); d.addColorStop(0.55, 'rgba(8,46,32,.6)'); d.addColorStop(1, 'rgba(10,60,40,0)'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fill(); }],
    eyeBall: [44, 34, (g) => {
      g.beginPath(); g.moveTo(-19, 0); g.quadraticCurveTo(0, -19, 19, 0); g.quadraticCurveTo(0, 19, -19, 0); g.closePath(); g.fillStyle = '#eaffb0'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0a1a12'; g.stroke();
      circle(g, 2, 0, 7.4, '#4fbf3a', 1.4); g.beginPath(); g.ellipse(3, 0, 2.2, 6.4, 0, 0, 7); g.fillStyle = '#06120c'; g.fill(); circle(g, 5, -3, 1.5, '#ffffff');
    }],
    // A pale skeletal hand reaching up out of a grave patch
    graveHand: [26, 30, (g) => {
      for (const [x, y] of [[-7, -11], [-2.5, -13], [2.5, -13], [7, -10]] as const) bone(g, x * 0.5, 4, x, y, 2.4);
      bone(g, -6, 6, -10, -2, 2.2);
      rr(g, -6, 1, 12, 8, 3, '#d8cfb4', DARK, 1.1);
    }],
  },
  zones: {
    // It bubbles, and lies below everybody
    bile(r, z) {
      const fade = Math.min(1, z.life * 1.6), A = r.atlas;
      r.things.put(A.extra.eyePit!, z.x, z.y, z.x, z.r / 40, z.r / 46, 0xb8ff9a, 0.8 * fade);
      for (let i = 0; i < 4; i++) { const k = (r.time * 0.9 + i * 0.27 + z.x * 0.01) % 1, a = i * 2.4 + z.y; r.things.put(A.ring, z.x + Math.cos(a) * z.r * 0.55, z.y + Math.sin(a) * z.r * 0.5, 0, 0.12 * k + 0.02, undefined, 0x9dff8a, 0.7 * (1 - k) * fade); }
    },
    grave(r, z) {
      const fade = Math.min(1, z.life * 1.8), A = r.atlas;
      r.things.put(A.extra.eyePit!, z.x, z.y, z.x * 0.3, z.r / 42, z.r / 42, 0x70a8c8, 0.82 * fade);
      r.things.put(A.ring, z.x, z.y, 0, z.r / 50, undefined, 0x9ad6f0, 0.55 * fade);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.256 + (z.x % 3), d = z.r * (0.28 + (i % 2) * 0.32), sway = Math.sin(r.time * 4.5 + i * 1.7) * 0.24;
        r.things.put(A.extra.graveHand!, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, sway, 0.88, 0.88, 0xd8f0ff, 0.9 * fade);
      }
    },
    note(r, z) {
      const fade = Math.min(1, z.life * 2), bob = Math.sin(r.time * 3 + z.x) * 3;
      r.shadows.put(r.atlas.shadow, z.x + 1, z.y + 9, 0, 0.28, 0.16, 0xffffff, fade);
      r.glow.put(r.atlas.glow, z.x, z.y + bob, 0, 0.42, 0.42, NIGHT, 0.5 * fade);
      r.things.put(r.atlas.extra.quaver!, z.x, z.y - 3 + bob, Math.sin(r.time * 2 + z.y) * 0.14, 0.95, 0.95, 0xffffff, fade);
    },
  },
  abilities: {
    raise: [
      {},
      {
        units: army(2),
        sounds: {
          // Steps in time, and the groan comes from several throats
          used: effect('special', 1.4, (s) => { groan(s, 56, [1, 1.26]); for (let i = 0; i < 4; i++) { s.thump(92, 44, 0.12, 0.8, 0.2 + i * 0.26); s.grains(3, 0.05, 0.3, 600, 1700, 0.2 + i * 0.26, 7, 0.035); } }, { room: 'far', trim: -1 }),
        },
      },
      {
        units: army(3),
        forms: {
          [RAISED.leap](r, e) { ring(r, e.x, e.y, EYES[1]!, 0.15, 2.2, 0.2); for (let i = 0; i < 3; i++) r.dust(e.x, e.y); },
          [RAISED.charge](r, e) { ring(r, e.x, e.y, EYES[4]!, 0.3, 3.6, 0.24); for (let i = 0; i < 6; i++) r.dust(e.x, e.y); },
        },
        sounds: {
          used: effect('special', 1.4, (s) => { groan(s, 52, [1, 1.5, 2.1]); s.growl(190, 310, 0.4, 0.3, [700, 1500, 2600], 0.35, 0.05); s.squelch(0.3, 0.3, 520, 0.6); s.grains(14, 0.75, 0.35, 750, 2300, 0.14, 8, 0.035); }, { room: 'far', trim: -1 }),
        },
        formSounds: {
          [RAISED.leap]: effect('strike', 0.4, (s) => { s.growl(240, 420, 0.28, 0.6, [800, 1700, 2900], 0, 0.02); s.burst(0.22, 0.3, 'bandpass', 700, 2200, 1.4, 0.02, 0.06); }, { trim: -6, gate: 130 }),
          [RAISED.charge]: effect('heavy', 0.7, (s) => { s.driven(3, 0.8, (d) => d.growl(62, 104, 0.55, 1, [260, 580, 1000], 0, 0.06)); for (let i = 0; i < 4; i++) s.thump(120, 52, 0.09, 0.6, 0.12 + i * 0.11); }, { trim: -5, gate: 160 }),
        },
      },
      {
        units: army(4),
        forms: {
          // Dust and splinters run back to where they came from
          [RAISED.again](r, e) {
            ring(r, e.x, e.y, 0xe8f4ff, 0.95, -2.6, 0.3);
            for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; r.emit({ tex: r.atlas.gib[2]!, x: e.x + Math.cos(a) * 40, y: e.y + Math.sin(a) * 40, vx: -Math.cos(a) * 125, vy: -Math.sin(a) * 125, rot: a, vr: 9, life: 0.32, size: 0.9, drag: 0 }); }
          },
        },
        sounds: {
          used: effect('special', 1.5, (s) => { groan(s, 48, [1, 1.33, 2]); s.grains(24, 0.9, 0.42, 700, 2600, 0.1, 8, 0.04); s.tone('sine', 110, 330, 0.9, 0.16, 0.3, { attack: 0.5, fm: [2.01, 0.6] }); }, { room: 'far', trim: -1 }),
        },
        formSounds: {
          // A heap of bones, played backwards: it ends with the click of the last one
          [RAISED.again]: effect('strike', 0.55, (s) => { for (let i = 0; i < 7; i++) s.knock([330 + i * 60, 780 + i * 90], 0.05, 0.12 + i * 0.06, 0.02 + 0.32 * Math.sqrt(i / 7)); s.burst(0.34, 0.3, 'lowpass', 180, 900, 0.8, 0, 0.3); s.knock([620, 1500], 0.07, 0.7, 0.36); }, { trim: -3, gate: 90 }),
        },
      },
      {
        units: army(5),
        frame: gathering,
        forms: {
          [RAISED.gather](r, e) { drawn(r, e.x, e.y, e.a, e.n * 2, GOLD, 0.5, 0.35); sparks(r, e.x, e.y, GOLD, 5, 120); },
          [RAISED.merge](r, e) {
            r.shake = Math.min(14, r.shake + 7);
            r.light(e.x, e.y, 460, GOLD, 0.6);
            r.stamp(r.atlas.crater, e.x, e.y, rnd(0, 6.28), 1.3, 0x14110c, 0.7);
            ring(r, e.x, e.y, GOLD, 0.3, 7, 0.4);
            for (let i = 0; i < 12; i++) r.dust(e.x, e.y);
          },
          [RAISED.heads](r, e) {
            snapped(r).set(e.player, r.time);
            for (let i = 0; i < Math.min(3, e.n); i++) { const a = e.a + (i - 1) * 0.55; jaws(r, e.x + Math.cos(a) * 74, e.y + Math.sin(a) * 74, a, 0xfff0c8, 0.55); }
          },
        },
        sounds: {
          used: effect('special', 1.7, (s) => { groan(s, 44, [1, 1.5, 2, 3]); s.thump(78, 34, 0.5, 1); s.grains(20, 0.9, 0.36, 700, 2300, 0.14, 8, 0.035); for (const f of [146.8, 220, 293.7, 440]) s.tone('triangle', f, f, 1.2, 0.09, 0.3, { attack: 0.2 }); }, { room: 'far' }),
        },
        formSounds: {
          // All voices in one, and the ground gives way
          [RAISED.merge]: effect('special', 1.6, (s) => {
            s.driven(3.4, 0.85, (d) => { for (const [i, f] of [1, 1.19, 1.5, 1.78, 2.24, 3].entries()) d.growl(58 * f, 74 * f, 1.2, 0.22, [320 * f, 760, 1500], i * 0.05, 0.12); });
            s.thump(100, 30, 0.6, 1.2, 0, 0.12); s.grains(26, 0.7, 0.4, 500, 2100, 0, 8, 0.045);
          }, { room: 'far', deep: true, trim: 1 }),
          [RAISED.heads]: effect('strike', 0.32, (s) => { clack(s, 5, 0, 0.026, 0.6, 0.62); s.growl(96, 150, 0.22, 0.45, [340, 900, 1700], 0, 0.02); }, { trim: -4, gate: 150 }),
        },
      },
    ],
  },
  weapons: {
    wand: [
      {},
      {
        // Ribbons around the bone, and an ear for the dead at its end
        art: (g) => { for (const s of [-1, 1]) shape(g, [3, s * 1, 0, s * 8, 7, s * 5, 8, s * 1], '#3f7d63', DARK, 1); bone(g, -4, 0, 18, 0, 3.4); for (const x of [2, 7, 12]) rr(g, x, -2.6, 2.2, 5.2, 0.8, '#54d99a', DARK, 0.8); for (const s of [-1, 1]) { bone(g, 17, 0, 25, s * 6, 2.4); bone(g, 25, s * 6, 29, s * 3, 1.8); } circle(g, 24, 0, 4, '#5dffa0', 1); circle(g, 24, 0, 1.8, '#e8fff0'); },
        // A ribbon that flutters where it hears something
        gear: (g) => { rr(g, 14, -3.4, 3.4, 6.8, 1, '#54d99a', DARK, 0.9); for (const s of [-1, 1]) shape(g, [15, s * 3, 7, s * 10, 11, s * 10.5, 17, s * 3], '#54d99a', DARK, 0.9); },
        shot: flash(SOUL, 0.9),
        bullet: (r, b) => grown(r, b, SOUL, 0.7),
        // The same glass with breath around it
        sounds: { shot: effect('gun', 0.42, (s) => { glass(s, 0.94, 0.28); s.burst(0.34, 0.3, 'bandpass', 1300, 3100, 3.2, 0.02, 0.1); s.burst(0.24, 0.18, 'bandpass', 2600, 1500, 5, 0.1, 0.05); }, { trim: -4 }) },
        or: {
          // A small skull that screams
          gear: (g) => { skull(g, 16.5, 0, 5.2); circle(g, 20.2, 0, 1.7, '#12201a', 0); },
          special: {
            [DREAD]: {
              shot: flash(FROST, 1.5),
              // A pale face rides on it, with its hair streaming
              bullet(r, b) {
                r.glow.put(r.atlas.glow, b.x, b.y, 0, 0.5, 0.5, FROST, 0.6);
                r.fxBatch.put(r.atlas.extra.cranium!, b.x, b.y, b.a, 1.15 + 0.12 * Math.sin(r.time * 24));
                for (const s of [-0.5, 0, 0.5]) r.glow.put(r.atlas.cut, b.x - Math.cos(b.a + s) * 19, b.y - Math.sin(b.a + s) * 19, b.a + s, 0.5, 1, FROST, 0.8);
              },
            },
          },
          forms: {
            // It looks them in the eye: a ring that closes, and lines that stand on end all around
            [WAND.dread](r, e) {
              r.light(e.x, e.y, 230, FROST, 0.2); ring(r, e.x, e.y, FROST, 0.9, -3, 0.24);
              r.emit({ tex: r.atlas.extra.cranium!, x: e.x, y: e.y - 12, vy: -46, life: 0.42, size: 1.5, grow: 1.4, alpha: 0.85, tint: 0xe4f0ff, drag: 2 });
              for (let i = 0; i < 6; i++) { const a = e.a + (i / 6) * Math.PI * 2; r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(a) * 26, y: e.y + Math.sin(a) * 26, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, rot: a, life: 0.22, size: 0.42, tint: FROST, glow: true }); }
            },
          },
          sounds: { shot: effect('gun', 0.4, (s) => { glass(s, 0.88, 0.26); s.tone('sine', 196, 165, 0.3, 0.14, 0.01, { attack: 0.03 }); }, { trim: -4 }) },
          modes: { [DREAD]: { shot: effect('gun', 0.7, (s) => { glass(s, 0.7, 0.3); s.tone('sine', 520, 980, 0.5, 0.26, 0.02, { attack: 0.12, fm: [1.01, 2.2] }); s.burst(0.4, 0.3, 'bandpass', 1100, 2500, 5, 0.04, 0.14); }, { room: 'near', trim: -1 }) } },
          // A scream that runs away as well
          formSounds: { [WAND.dread]: effect('strike', 0.6, (s) => { s.tone('sawtooth', 1250, 560, 0.42, 0.16, 0, { attack: 0.02, fm: [1.02, 1.8] }); s.tone('sine', 1680, 700, 0.45, 0.16, 0.01, { attack: 0.03, fm: [0.5, 1.5] }); s.burst(0.36, 0.3, 'bandpass', 2600, 1000, 4, 0, 0.05); }, { room: 'near', gate: 120 }) },
        },
      },
      {
        // Black bone, a violet eye between three claws
        art: (g) => { bone(g, -4, 0, 16, 0, 3.6); rr(g, -3, -2.8, 9, 5.6, 1.4, '#4a2d72', DARK, 1); for (const s of [-1, 1]) shape(g, [14, s * 1.4, 19, s * 9, 33, s * 6, 24, s * 5, 20, s * 1.4], '#2b1d3d', DARK, 1); circle(g, 25, 0, 4.8, '#c77dff', 1.2); g.beginPath(); g.ellipse(25, 0, 1.3, 3.8, 0, 0, 7); g.fillStyle = '#1a0c2c'; g.fill(); },
        // The violet eye looks along
        gear: (g) => { circle(g, 25, 0, 3.4, '#c77dff', 1.1); shape(g, [25, -2.3, 25.9, 0, 25, 2.3, 24.1, 0], '#1a0c2c', '', 0); },
        shot: flash(LILAC, 1.1),
        bullet(r, b) {
          grown(r, b, LILAC, 0.8);
          r.glow.put(r.atlas.extra.hex!, b.x, b.y, r.time * 9, 0.5, 0.5, LILAC, 0.8);
        },
        frame: signs,
        forms: {
          [WAND.curse]: cursed,
        },
        // Darker, and something in it that breathes
        sounds: { shot: effect('gun', 0.42, (s) => { glass(s, 0.78, 0.28); s.growl(150, 118, 0.22, 0.24, [420, 1050, 2300], 0, 0.04); }, { trim: -4 }) },
        formSounds: {
          [WAND.curse]: effect('strike', 0.5, (s) => { for (const f of [311, 370, 466]) s.tone('triangle', f, f * 0.94, 0.42, 0.2, 0, { attack: 0.01, fm: [2.4, 0.8] }); s.burst(0.2, 0.3, 'bandpass', 900, 2600, 2); }, { room: 'near', trim: -2 }),
        },
        or: {
          // A split tongue flicks out at the tip
          gear: (g) => { shape(g, [27, -1.6, 34, -1.4, 41, -6, 37.4, 0, 41, 6, 34, 1.4, 27, 1.6], '#ff6a8a', DARK, 1); },
          shot: flash(SOUL, 1),
          bullet(r, b) { if (b.mode & FORK) tongue(r, b); else grown(r, b, SOUL, 0.8); },
          forms: {
            [WAND.fork](r, e) { for (const s of [-0.75, 0.75]) r.emit({ tex: r.atlas.cut, x: e.x + Math.cos(e.a + s) * 14, y: e.y + Math.sin(e.a + s) * 14, rot: e.a + s, life: 0.16, size: 0.62, tint: TONGUE, glow: true }); ring(r, e.x, e.y, TONGUE, 0.1, 1.8, 0.15); },
          },
          sounds: { shot: effect('gun', 0.36, (s) => { glass(s, 1.06, 0.2); s.burst(0.24, 0.32, 'highpass', 3600, 5600, 1, 0.01, 0.03); }, { trim: -4 }) },
          // Two hisses, one to each side
          formSounds: { [WAND.fork]: effect('hit', 0.26, (s) => { for (const [i, f] of [4200, 5400].entries()) s.burst(0.11, 0.5, 'bandpass', f, f * 0.6, 2.5, i * 0.05, 0.01); s.tone('sine', 760, 1280, 0.1, 0.16, 0, { attack: 0.004 }); }, { trim: 0, gate: 90 }) },
        },
      },
      {
        // A conductor's baton: a slim white stick out of a pommel of bone, with a spark at its tip
        art: (g) => { shape(g, [-9, -3.4, 0, -4.6, 7, -2, 7, 2, 0, 4.6, -9, 3.4], '#2a2f5c', DARK, 1.2); circle(g, -7, 0, 4, '#f4eedc', 1.2); rr(g, 6, -2.7, 3, 5.4, 1, '#96a2ff', DARK, 0.9); shape(g, [9, -1.9, 44, -0.8, 44, 0.8, 9, 1.9], '#ffffff', DARK, 1); circle(g, 45, 0, 2.6, '#96a2ff', 1); circle(g, 45, 0, 1.1, '#ffffff'); },
        shot(r, e) { flash(NIGHT, e.mode & PLAYS ? 1.7 : 1)(r, e); if (e.mode & PLAYS) ring(r, e.x, e.y, NIGHT, 0.2, 5, 0.3); },
        bullet(r, b) {
          if (b.mode & FORK) { tongue(r, b); return; }
          if (b.mode & NOTE) { r.glow.put(r.atlas.bullet, b.x, b.y, b.a, 1.1, 2.4, NIGHT, 0.8, 1); r.fxBatch.put(r.atlas.extra.quaver!, b.x, b.y, Math.sin(r.time * 20 + b.i) * 0.3, 0.8); r.lights.put(r.atlas.glow, b.x, b.y, 0, 1.2, 1.2, NIGHT, 0.4); return; }
          grown(r, b, b.mode & PLAYS ? LILAC : NIGHT, b.mode & PLAYS ? 1.2 : 0.85);
          if (b.mode & PLAYS) r.glow.put(r.atlas.extra.hex!, b.x, b.y, r.time * 9, 0.75, 0.75, LILAC, 0.9);
        },
        forms: played,
        sounds: { shot: effect('gun', 0.45, (s) => { s.tone('triangle', 880, 659.3, 0.36, 0.4, 0, { drop: 0.05, fm: [2, 0.9] }); s.tone('sine', 1760, 1318.6, 0.2, 0.12); s.thump(230, 110, 0.07, 0.35); s.burst(0.1, 0.2, 'bandpass', 2400, 5200, 2, 0, 0.03); }, { room: 'near', trim: -4 }) },
        modes: { [PLAYS]: { shot: effect('heavy', 0.95, (s) => { for (const f of [220, 330, 523.3, 659.3]) s.tone('triangle', f, f, 0.85, 0.22, 0, { attack: 0.008, fm: [2, 0.8] }); s.thump(150, 60, 0.2, 0.8); s.burst(0.22, 0.3, 'bandpass', 900, 4200, 1.6, 0, 0.12); }, { room: 'far', trim: -3 }) } },
        formSounds: tune,
      },
    ],
    skullstaff: [
      {},
      {
        // The jaw hangs open, a chain rattles below it
        art: (g) => { rr(g, -10, -1.8, 37, 3.6, 1.4, '#5a4030'); for (const x of [-2, 6, 14]) rr(g, x, -2.6, 3, 5.2, 1, '#c9a24a', DARK, 0.9); shape(g, [30, -6, 43, -4, 43, 4, 30, 6, 35, 0], '#d8cfb4', DARK, 1.2); for (const y of [-2.4, 0, 2.4]) shape(g, [38, y - 1, 38, y + 1, 34, y], '#ffffff', DARK, 0.6); skull(g, 28, 0, 7.4); for (const s of [-1, 1]) circle(g, 31.3, s * 3, 1.7, '#5dffa0'); },
        // Rattling brass jaw-clasp on the lower shaft
        gear: (g) => { for (const x of [12, 17]) rr(g, x, -3.4, 2.8, 6.8, 0.9, '#c9a24a', DARK, 0.8); },
        shot: flash(SOUL, 1.4),
        bullet: (r, b) => flyingSkull(r, b, SOUL, b.mode & (JOINED | WATCH) ? 0.78 : 1.15),
        forms: { [SKULL.bite]: (r, e) => jaws(r, e.x, e.y, e.a, 0xffffff, 1.25) },
        sounds: { shot: effect('gun', 0.65, (s) => { howl(s, 1); clack(s, 6, 0.05, 0.055, 0.34); }, { room: 'near' }) },
        formSounds: { [SKULL.bite]: effect('strike', 0.2, (s) => { clack(s, 2, 0, 0.045, 0.8); s.squelch(0.1, 0.3, 480, 0.04); }, { trim: -3, gate: 70 }) },
        or: {
          // Amber hunter's collar and sniffing fangs on the mid-shaft
          gear: (g) => { rr(g, 11, -4.4, 4.4, 8.8, 1.2, '#f0a830', DARK, 0.9); for (const s of [-1, 1]) shape(g, [14, s * 4, 22, s * 7.5, 19, s * 3], '#fff2c2', DARK, 0.8); },
          special: {
            [HOUND]: {
              shot: flash(0xffb848, 1.5),
              bullet(r, b) {
                const cx = Math.cos(b.a), cy = Math.sin(b.a);
                r.glow.put(r.atlas.cut, b.x - cx * 22, b.y - cy * 22, b.a, 1.2, 1.4, 0xffb848, 0.85);
                r.glow.put(r.atlas.glow, b.x + cx * 8, b.y + cy * 8, 0, 0.3, 0.3, 0xffe498, 0.85);
              },
            },
          },
          forms: {
            [SKULL.hound](r, e) {
              ring(r, e.x, e.y, 0xffb848, 0.2, 2.8, 0.24);
              sparks(r, e.x, e.y, 0xffe498, 5, 140);
            },
          },
          modes: { [HOUND]: { shot: effect('gun', 0.62, (s) => { howl(s, 1.22); s.burst(0.32, 0.3, 'bandpass', 1400, 3200, 2.4, 0.02, 0.08); }, { room: 'near' }) } },
        },
      },
      {
        // Three heads on one staff, the small ones to the sides
        art: (g) => { rr(g, -10, -2, 38, 4, 1.4, '#3a2c44'); for (const s of [-1, 1]) { bone(g, 16, 0, 22, s * 9, 2.6); g.save(); g.translate(23, s * 10.5); g.rotate(s * 0.35); skull(g, 0, 0, 4.7); circle(g, 2.1, 1.9, 1.1, '#5dffa0'); circle(g, 2.1, -1.9, 1.1, '#5dffa0'); g.restore(); } skull(g, 32, 0, 7.4); for (const s of [-1, 1]) circle(g, 35.3, s * 3, 1.7, '#5dffa0'); },
        // Small side skulls near the grip
        gear: (g) => { for (const s of [-1, 1]) { skull(g, 3, s * 7.6, 3.6); circle(g, 4.6, s * 7.6, 1, '#5dffa0'); } },
        forms: {
          [SKULL.join](r, e) { r.light(e.x, e.y, 170, SOUL, 0.18); ring(r, e.x, e.y, SOUL, 0.6, -2, 0.22); sparks(r, e.x, e.y, SOUL, 6, 150); r.emit({ tex: r.atlas.extra.cranium!, x: e.x, y: e.y, vy: -70, vr: 9, life: 0.25, size: 1.4, drag: 3 }); },
        },
        sounds: { shot: effect('gun', 0.75, (s) => { howl(s, 0.92); for (const [i, f] of [1, 1.25, 0.8].entries()) clack(s, 4, 0.04 + i * 0.02, 0.07, 0.24, f); }, { room: 'near' }) },
        formSounds: { [SKULL.join]: effect('strike', 0.42, (s) => { s.knock([420, 1010], 0.06, 0.6); s.tone('sine', 260, 620, 0.3, 0.4, 0.03, { attack: 0.05, fm: [1.41, 1] }); clack(s, 3, 0.16, 0.05, 0.4, 1.25); }, { trim: -2, gate: 70 }) },
        or: {
          // Pale grasping bone fingers around the shaft collar
          gear: (g) => { for (const s of [-1, 1]) { bone(g, 2, s * 3, 6, s * 9.5, 2.2); bone(g, 6, s * 9.5, 11, s * 8.5, 1.8); } },
          special: {
            [GRAVE_SHOT]: {
              bullet(r, b) { r.glow.put(r.atlas.ring, b.x, b.y, 0, 0.36, 0.36, 0x9ad6f0, 0.7); },
            },
          },
          forms: {
            [SKULL.grave](r, e) {
              r.light(e.x, e.y, 210, 0x9ad6f0, 0.22);
              ring(r, e.x, e.y, 0x9ad6f0, 0.2, 3.8, 0.26);
              for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; r.emit({ tex: r.atlas.extra.graveHand!, x: e.x + Math.cos(a) * 28, y: e.y + Math.sin(a) * 28, vy: -18, life: 0.36, size: 0.9, tint: 0xd8f0ff, drag: 3 }); }
            },
          },
          formSounds: {
            [SKULL.grave]: effect('strike', 0.5, (s) => { s.thump(120, 48, 0.16, 0.7); s.grains(14, 0.32, 0.42, 600, 1900, 0.02, 7, 0.03); clack(s, 3, 0.06, 0.05, 0.45, 0.75); }, { trim: -3, gate: 110 }),
          },
        },
      },
      {
        // The skull of a king with horns and a crown on a staff of violet iron
        art: (g) => {
          rr(g, -10, -2.2, 40, 4.4, 1.6, '#392457'); for (const x of [0, 9]) rr(g, x, -3, 3, 6, 1, '#c77dff', DARK, 0.9);
          for (const s of [-1, 1]) shape(g, [28, s * 6, 22, s * 14, 36, s * 15.5, 49, s * 9, 37, s * 11, 34, s * 6], '#5b3a86', DARK, 1.2);
          skull(g, 33, 0, 8.6); for (const s of [-1, 1]) circle(g, 37, s * 3.5, 2.1, '#c77dff');
          for (const y of [-5.5, 0, 5.5]) shape(g, [23, y - 2.6, 31, y - 2, 31, y + 2, 23, y + 2.6, 17, y], '#ffd24a', DARK, 1);
        },
        shot: (r, e) => { flash(LILAC, e.mode & MANY ? 2.2 : 1.5)(r, e); },
        bullet: (r, b) => flyingSkull(r, b, LILAC, b.mode & (JOINED | WATCH) ? 0.82 : 1.3),
        frame: crown,
        forms: {
          [SKULL.join](r, e) { ring(r, e.x, e.y, LILAC, 0.6, -2, 0.22); sparks(r, e.x, e.y, LILAC, 6, 150); },
          [SKULL.home]: (r, e) => drawn(r, e.x, e.y, e.a, e.n * 3, LILAC, 0.36, 0.32),
          [SKULL.send](r, e) { r.shake = Math.min(9, r.shake + e.n * 0.6); r.light(e.x, e.y, 340, LILAC, 0.25); ring(r, e.x, e.y, LILAC, 0.8, 3.4, 0.24); sparks(r, e.x, e.y, LILAC, 3 + e.n, 220); },
          [SKULL.snap]: (r, e) => jaws(r, e.x, e.y, e.a, 0xe6c4ff, 0.95),
        },
        sounds: { shot: effect('gun', 0.85, (s) => { howl(s, 0.74); s.tone('sine', 110, 82, 0.6, 0.4, 0, { attack: 0.02, fm: [1.5, 0.8] }); clack(s, 5, 0.05, 0.06, 0.26, 0.8); }, { room: 'far' }) },
        modes: {
          // A choir that has waited for its turn
          [MANY]: { shot: effect('heavy', 1.2, (s) => { howl(s, 0.74); for (const f of [110, 164.8, 220, 261.6, 329.6]) s.tone('sine', f, f * 0.97, 0.95, 0.17, 0.02, { attack: 0.09, fm: [1.005, 1.4] }); clack(s, 9, 0.04, 0.042, 0.3); }, { room: 'far', trim: -1 }) },
        },
        formSounds: {
          [SKULL.home]: effect('skill', 0.5, (s) => { s.tone('sine', 165, 330, 0.42, 0.4, 0, { attack: 0.16, fm: [1.005, 1.2] }); clack(s, 1, 0.3, 0, 0.5); }, { trim: -5, gate: 120 }),
          [SKULL.snap]: effect('strike', 0.24, (s) => { clack(s, 3, 0, 0.035, 0.8, 0.8); s.thump(180, 80, 0.08, 0.5); }, { trim: -3, gate: 90 }),
        },
      },
    ],
    soulstorm: [
      {},
      {
        art: (g) => { stormStaff(g, '#22314a', '#e6dcc3', ['#2fd0a8', '#e8fff8'], 0); for (const [x, y] of [[14, -4], [19, 4], [8, 4]] as const) { circle(g, x, y, 2.6, '#7dffd0', 0.9); circle(g, x, y, 1.1, '#ffffff'); } },
        // Circling teal soul beads on the mid-shaft
        gear: (g) => { for (const [x, y] of [[12, -5.5], [16, 5.5]] as const) { circle(g, x, y, 2.5, '#7dffd0', 0.9); circle(g, x, y, 1, '#ffffff'); } },
        shot: flash(0x7dffd0, 1.6),
        bullet: (r, b) => snake(r, b, b.mode & STRAY ? 0x7dffd0 : SOUL, b.mode & STRAY ? 0.85 : 1),
        frame: swarm,
        forms: {
          [STORM.home]: (r, e) => drawn(r, e.x, e.y, e.a, Math.max(0, e.n * 3 - 50), 0x7dffd0, 0.24, 0.42),
          [STORM.loose](r, e) { ring(r, e.x, e.y, 0x7dffd0, 0.1, 1.8, 0.15); },
        },
        sounds: { shot: effect('gun', 0.75, (s) => { choir(s, 4, 0.92); s.burst(0.5, 0.25, 'bandpass', 1900, 500, 2.4, 0.18, 0.2); }, { room: 'near', trim: -1, gate: 28 }) },
        formSounds: {
          [STORM.home]: effect('hit', 0.5, (s) => { s.burst(0.42, 0.5, 'bandpass', 1400, 520, 3, 0, 0.16); s.tone('sine', 520, 370, 0.4, 0.3, 0, { attack: 0.14, fm: [1.41, 0.5] }); }, { trim: 3, gate: 130 }),
          [STORM.loose]: effect('rapid', 0.32, (s) => { s.tone('sine', 420, 700, 0.26, 0.5, 0, { attack: 0.02, fm: [1.41, 0.9] }); s.burst(0.2, 0.3, 'bandpass', 900, 2300, 2.4, 0, 0.03); }, { trim: -2, gate: 60 }),
        },
        or: {
          // Pointed lantern prongs narrowing the stream
          gear: (g) => { for (const s of [-1, 1]) shape(g, [14, s * 2.5, 24, s * 6.5, 31, s * 3.5, 22, s * 2], '#8ef0ff', DARK, 0.8); },
          special: {
            [WISP]: {
              shot: flash(0x98f6ff, 1.5),
              bullet(r, b) {
                const cx = Math.cos(b.a), cy = Math.sin(b.a);
                r.glow.put(r.atlas.cut, b.x - cx * 24, b.y - cy * 24, b.a, 1.3, 0.9, 0x98f6ff, 0.85);
              },
            },
          },
          forms: {
            [STORM.wisp](r, e) {
              ring(r, e.x, e.y, 0x98f6ff, 0.16, 2.4, 0.24);
              sparks(r, e.x, e.y, 0x98f6ff, 4, 130);
            },
          },
          modes: { [WISP]: { shot: effect('gun', 0.58, (s) => { choir(s, 3, 1.24); s.burst(0.32, 0.28, 'bandpass', 1800, 3800, 3, 0, 0.06); }, { room: 'near', trim: -2, gate: 28 }) } },
        },
      },
      {
        // The orb has a mouth, wide open
        art: (g) => { stormStaff(g, '#2a2036', '#cbbf9e', ['#37e58a', '#d8ffe8'], 1); g.beginPath(); g.ellipse(37, 0, 2.4, 4, 0, 0, 7); g.fillStyle = '#06120c'; g.fill(); for (const s of [-1, 1]) circle(g, 32.6, s * 2.8, 1.1, '#06120c'); skull(g, 11, 0, 4); },
        // Small screaming skull medallion near the grip
        gear: (g) => { skull(g, 4, 0, 4); circle(g, 6.2, 0, 1.2, '#06120c', 0); },
        forms: {
          // Rings of sound, one behind the other
          [STORM.scream](r, e) {
            r.light(e.x, e.y, 260, PALE, 0.25);
            for (let i = 0; i < 3; i++) ring(r, e.x, e.y, i ? SOUL : PALE, 0.15 + i * 0.12, 5 - i * 1.1, 0.3 + i * 0.09);
            r.emit({ tex: r.atlas.extra.wail!, x: e.x, y: e.y - 14, vy: -46, life: 0.55, size: 0.9, grow: 0.7, tint: PALE, glow: true, drag: 1 });
          },
        },
        sounds: { shot: effect('gun', 0.75, (s) => { choir(s, 5, 0.82); s.growl(170, 250, 0.4, 0.14, [600, 1300, 2600], 0, 0.1); }, { room: 'near', trim: -1, gate: 28 }) },
        // Shrill, but far away
        formSounds: { [STORM.scream]: effect('strike', 0.8, (s) => { for (const f of [740, 784, 1109]) s.tone('sine', f, f * 1.28, 0.62, 0.2, 0, { drop: 0.14, attack: 0.05, fm: [1.41, 1.5] }); s.burst(0.55, 0.3, 'bandpass', 1700, 2700, 3, 0, 0.08); }, { room: 'far', trim: -3, gate: 200 }) },
        or: {
          // Heavy violet devourer ring around the grip
          gear: (g) => { circle(g, 4, 0, 5.2, '#b064ff', 1.1); circle(g, 4, 0, 2.3, '#1a0c2c', 0); },
          special: {
            [FUSED]: {
              shot: flash(0xc77dff, 2.1),
              bullet(r, b) {
                if (b.mode & (EYE | STRAY)) return;
                const cx = Math.cos(b.a), cy = Math.sin(b.a);
                r.glow.put(r.atlas.glow, b.x, b.y, 0, 1.05, 1.05, 0xb064ff, 0.7);
                r.glow.put(r.atlas.bullet, b.x - cx * 12, b.y - cy * 12, b.a, 2.4, 3.6, 0x5dffa0, 0.85, 1);
                r.fxBatch.put(r.atlas.extra.wail!, b.x, b.y, b.a + Math.PI / 2, 0.78, 0.78, 0xe8d8ff, 0.9);
              },
            },
          },
          forms: {
            [STORM.slam](r, e) {
              r.light(e.x, e.y, 260, 0xc77dff, 0.3);
              ring(r, e.x, e.y, 0xc77dff, 0.25, 4.4, 0.3);
              ring(r, e.x, e.y, SOUL, 0.15, 2.8, 0.24);
              r.emit({ tex: r.atlas.extra.wail!, x: e.x, y: e.y - 6, vx: Math.cos(e.a) * 35, vy: Math.sin(e.a) * 35, life: 0.34, size: 1.15, grow: 0.6, tint: 0xe8d8ff, glow: true, drag: 2 });
              sparks(r, e.x, e.y, 0xc77dff, 8, 190);
            },
          },
          modes: {
            [FUSED]: {
              shot: effect('heavy', 0.75, (s) => {
                choir(s, 4, 0.62);
                s.thump(150, 52, 0.24, 1);
                s.tone('triangle', 220, 110, 0.38, 0.35, 0, { drop: 0.06, fm: [1.5, 1.1] });
              }, { room: 'near', trim: -1, gate: 40 }),
            },
          },
        },
      },
      {
        // Four horns around an eye that looks ahead
        art: (g) => { stormStaff(g, '#123327', '#1f6b4c', ['#0f4a35', '#0f4a35'], 2.4); g.beginPath(); g.moveTo(27, 0); g.quadraticCurveTo(37, -9.5, 47, 0); g.quadraticCurveTo(37, 9.5, 27, 0); g.closePath(); g.fillStyle = '#e2ff5a'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = DARK; g.stroke(); g.beginPath(); g.ellipse(38, 0, 1.9, 4.4, 0, 0, 7); g.fillStyle = '#06120c'; g.fill(); for (const x of [0, 8]) rr(g, x, -2.8, 2.6, 5.6, 0.9, '#e2ff5a', DARK, 0.8); },
        shot(r, e) { flash(e.mode & OPENS ? YELLOW : SOUL, e.mode & OPENS ? 1.9 : 1.5)(r, e); },
        bullet(r, b) {
          if (b.mode & EYE) { eye(r, b); return; }
          snake(r, b, b.mode & STRAY ? YELLOW : SOUL, b.mode & STRAY ? 0.8 : 1.05);
        },
        forms: { [STORM.eye](r, e) { r.shake = Math.min(9, r.shake + 4); r.light(e.x, e.y, 420, YELLOW, 0.35); ring(r, e.x, e.y, YELLOW, 1.6, -4.4, 0.32); sparks(r, e.x, e.y, YELLOW, 10, 200); } },
        sounds: { shot: effect('gun', 0.85, (s) => { choir(s, 6, 0.72); s.burst(0.7, 0.4, 'bandpass', 320, 900, 1.2, 0, 0.3); }, { room: 'far', trim: -1, gate: 28 }) },
        // Wind that grows as long as the eye is open
        formSounds: { [STORM.eye]: effect('special', 2.9, (s) => { s.thump(120, 40, 0.4, 0.9); for (const [f, at] of [[260, 0], [420, 0.3], [700, 0.7]] as const) s.burst(2.7 - at, 0.42, 'bandpass', f, f * 2.1, 2.2, at, 1.5 - at); s.tone('sine', 98, 147, 2.6, 0.26, 0, { attack: 0.9, fm: [1.005, 1.6] }); s.ring(880, 0.9, 0.1, 0.02); }, { room: 'far', trim: -4, variants: 1 }) },
      },
    ],
  },
};

function pall(g: Ctx, hem: string): void {
  shape(g, [-2, -13, 3, -8, 1, 0, 3, 8, -2, 13, -10, 13, -8, 8, -14, 5, -9, 0, -14, -5, -8, -8, -10, -13], '#2a2038', '#08060c', 1.2);
  g.beginPath(); g.moveTo(-1.5, -11.5); g.quadraticCurveTo(1.5, 0, -1.5, 11.5); g.lineWidth = 1.7; g.strokeStyle = hem; g.stroke();
}
