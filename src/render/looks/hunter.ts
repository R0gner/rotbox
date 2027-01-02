import { DOG_STATE, drawnAt, weapon, type WeaponId } from '../../sim/content';
import { airTime } from '../../sim/levels/hunt';
import type { Player } from '../../sim/sim';
import type { Unit } from '../../sim/units';
import { effect, type Effect } from '../../voices';
import { GRIP, WEAPON_W, circle, eyes, face, rr, shade, type Ctx } from '../draw';
import { memory } from '../memory';
import type { PlayerView, Renderer } from '../renderer';
import type { Look } from './types';

const OUT = 'rgba(8,8,12,.85)';

export function shape(g: Ctx, points: readonly (readonly [number, number])[], fill: string | CanvasGradient, lw = 1.4): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (lw) { g.lineWidth = lw; g.lineJoin = 'round'; g.strokeStyle = OUT; g.stroke(); }
}
export function stroke(g: Ctx, width: number, color: string, path: () => void): void {
  g.beginPath();
  path();
  g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color; g.stroke();
}

/** Point at the right end */
export function arrow(g: Ctx, from: number, to: number, y = 0, feather = '#f4f1e6', head = '#e8eef6'): void {
  stroke(g, 3.6, OUT, () => { g.moveTo(from, y); g.lineTo(to - 4, y); });
  stroke(g, 1.8, '#d9b77a', () => { g.moveTo(from, y); g.lineTo(to - 4, y); });
  shape(g, [[to + 2, y], [to - 6, y - 3.6], [to - 4, y], [to - 6, y + 3.6]], head, 1);
  for (const s of [-1, 1]) shape(g, [[from + 7, y], [from + 3, y + s * 4], [from - 2, y + s * 4], [from + 1, y]], feather, 0.8);
}

/** What makes the bow of a level different. feathers: one color for each arrow of the fan. more: drawn on top, limbs from (tipX, -tip) over (belly, 0) to (tipX, tip) */
export interface BowTrim { feathers?: readonly string[]; grip?: string; more?: (g: Ctx, belly: number, tipX: number, tip: number) => void }
/** A bow held at x = 0, pulled 0..3 back. pull < 0: nothing on the string */
export function bow(g: Ctx, pull: number, span: number, wood: string, fan: readonly number[], trim: BowTrim = {}): void {
  const drawn = Math.max(0, pull), bend = drawn * 2.2, tipX = 2 - bend, tip = span - drawn * 0.8, nock = tipX - drawn * 3.4;
  const belly = 17 - drawn, limb = () => { g.moveTo(tipX, -tip); g.quadraticCurveTo(belly + 5 - bend * 0.3, -tip * 0.55, belly, 0); g.quadraticCurveTo(belly + 5 - bend * 0.3, tip * 0.55, tipX, tip); };
  stroke(g, 7, OUT, limb);
  stroke(g, 4.4, wood, limb);
  for (const s of [-1, 1]) circle(g, tipX, s * tip, 2.2, '#fff4d0', 0.9);
  stroke(g, 1.5, '#f2eede', () => { g.moveTo(tipX, -tip); g.lineTo(nock, 0); g.lineTo(tipX, tip); });
  if (pull >= 0) fan.forEach((a, i) => { g.save(); g.translate(nock, 0); g.rotate(a); arrow(g, 0, 33, 0, trim.feathers?.[i]); g.restore(); });
  rr(g, belly - 3, -3.8, 5.4, 7.6, 1.8, trim.grip ?? '#2f5d34', undefined, 1);
  trim.more?.(g, belly, tipX, tip);
}

/** The stages of a draw: how far the string is back. 'rest' has no arrow. */
const PULLS = [['rest', -1], ['0', 0], ['1', 1], ['2', 2], ['3', 3]] as const;
const BOWS: Partial<Record<WeaponId, { span: number; wood: string; fan: number[] }>> = {
  bow: { span: 21, wood: '#e0a04a', fan: [0] },
  tribow: { span: 23, wood: '#ffd75a', fan: [-0.3, 0, 0.3] },
};
/** Every stage of a draw. Same size and grip as the weapons in the atlas, whose textures they replace while drawing. level: '' or its number, see drawing() and figure.ts */
export const stagesOf = (id: 'bow' | 'tribow', level = '', wood = BOWS[id]!.wood, trim: BowTrim = {}): NonNullable<Look['textures']> => Object.fromEntries(
  PULLS.map(([name, n]) => [`${id}${name}${level}`, [WEAPON_W, 56, (g: Ctx) => { g.translate(GRIP - WEAPON_W / 2, 0); bow(g, n, BOWS[id]!.span, wood, BOWS[id]!.fan, trim); }]] as const));

/** Stage of a draw by its name in the atlas */
const stage = (charge: number) => (charge <= 0 ? 0 : charge >= 1 ? 3 : Math.min(2, Math.floor(charge * 3)));

/** The bowstring comes back, and a line shows where to and how far the arrow goes */
function drawing(id: WeaponId) {
  return (r: Renderer, p: Player, v: PlayerView, x: number, y: number): void => {
    // Full size whenever it is in the hand, unlike the atlas art. Stage 'rest': nothing on the string.
    const full = p.charge >= 1, { tier } = p.weapons[p.active], pic = `${id}${p.charge <= 0 ? 'rest' : stage(p.charge)}`;
    v.weapon.texture = r.atlas.extra[`${pic}${tier}`] ?? r.atlas.extra[pic]!;
    v.weapon.position.x += 2;
    v.lastWeapon = '';
    // The left hand holds the bow, the right one pulls the string or waits next to it
    const pull = stage(p.charge), { x: wx } = v.weapon.position;
    v.hands[2] = wx + 13 - pull; v.hands[3] = 0;
    v.hands[0] = p.charge > 0 ? wx + 2 - pull * 5.6 : wx - 1; v.hands[1] = p.charge > 0 ? 0.5 : 7;
    if (p.charge <= 0) return;
    // The shoulder goes back with the string, trembling at full draw
    v.body.rotation += 0.18 * p.charge * 3;
    if (full) v.weapon.position.y += Math.sin(r.time * 55) * 0.7;
    if (!r.isOwn(p)) return;
    const def = drawnAt(weapon(id), p.charge), reach = Math.min(330, def.range! * 0.5);
    const cx = Math.cos(p.face), cy = Math.sin(p.face), color = full ? 0xffe060 : 0xf4f1e6;
    // From level II on the outer arrows of three fly in an arc, see render/levels/hunt.ts
    for (const off of BOWS[id]!.fan.length > 1 && tier < 2 ? [-weapon(id).fan!, 0, weapon(id).fan!] : [0]) {
      const ax = Math.cos(p.face + off), ay = Math.sin(p.face + off);
      for (let d = 46; d < reach; d += 16) r.hud.moveTo(x + ax * d, y + ay * d).lineTo(x + ax * (d + 7), y + ay * (d + 7));
    }
    r.hud.stroke({ width: full ? 2.6 : 1.8, color, alpha: full ? 0.8 : 0.45 });
    // Gauge: an arc behind the player that closes as the bow is drawn
    const back = p.face + Math.PI, half = 0.85 * p.charge;
    r.hud.moveTo(x + Math.cos(back - 0.85) * 31, y + Math.sin(back - 0.85) * 31).arc(x, y, 31, back - 0.85, back + 0.85).stroke({ width: 5, color: 0x000000, alpha: 0.5 });
    r.hud.moveTo(x + Math.cos(back - half) * 31, y + Math.sin(back - half) * 31).arc(x, y, 31, back - half, back + half).stroke({ width: full ? 4.5 : 3, color });
    if (full) r.glow.put(r.atlas.glow, x + cx * 40, y + cy * 40, 0, 0.3, 0.3, 0xffe060, 0.7);
  };
}

const DRAWN: Partial<Record<WeaponId, ReturnType<typeof drawing>>> = { bow: drawing('bow'), tribow: drawing('tribow') };

/** An arrow in the air: the faster it is, the longer its streak */
export const flying = (tex: string, tint: number) => (r: Renderer, x: number, y: number, a: number): void => {
  r.things.put(r.atlas.extra[tex]!, x, y, a);
  r.glow.put(r.atlas.bullet, x - Math.cos(a) * 14, y - Math.sin(a) * 14, a, 1.6, 0.7, tint, 0.45, 1);
};

/** A few splinters off the string instead of muzzle flash and smoke */
export function twang(r: Renderer, e: { x: number; y: number; a: number }): void {
  for (let i = -1; i <= 1; i += 2)
    r.emit({ tex: r.atlas.bullet, x: e.x, y: e.y, vx: Math.cos(e.a + i * 1.2) * 130, vy: Math.sin(e.a + i * 1.2) * 130, rot: e.a + i * 1.2, life: 0.12, size: 0.6, tint: 0xf4f1e6, glow: true });
}
/** The string snaps back against the wood, the arrow is off. f: the more tension, the lower and heavier */
export const string = (f: number, trim: number): Effect => effect('gun', 0.42, (s) => {
  s.crack(0.25, 1800, 0, 0.008);
  s.tone('triangle', f * 1.25, f, 0.34, 0.55, 0, { drop: 0.03, fm: [2.01, 0.9] });
  s.knock([f * 2.3, f * 4.9], 0.09, 1); s.thump(180, 90, 0.07, 0.3);
  s.burst(0.24, 0.3, 'bandpass', 2600, 900, 1.2, 0.012, 0.03);
}, { gate: 40, trim });

// ── The dog ──────────────────────────────────────────────────────

/** Only for the animation: how far each dog has run. at: in the time of the picture, which stands still when the game does */
const gait = memory<{ x: number; y: number; phase: number; speed: number; at: number }>();

function step(r: Renderer, u: Unit, x: number, y: number): { phase: number; running: boolean } {
  const now = r.time, m = gait(r).get(u.id) ?? { x, y, phase: 0, speed: 0, at: now };
  const dist = Math.hypot(x - m.x, y - m.y), dt = Math.max(0.001, now - m.at);
  if (dist < 80) m.phase += dist * 0.2;
  m.speed += (Math.min(400, dist / dt) - m.speed) * Math.min(1, dt * 12);
  m.x = x; m.y = y; m.at = now;
  gait(r).set(u.id, m);
  return { phase: m.phase, running: m.speed > 30 };
}

/** How a dog looks at a level. of: what its textures begin with. ghost: seen through, in this color. heads: how many, eyes: their color. on: what it wears, by where it is */
export interface Coat { of?: string; size?: number; ghost?: number; heads?: number; eyes?: number; neck?: string; maw?: string }
export function dog(r: Renderer, u: Unit, x: number, y: number, coat: Coat = {}): void {
  const t = r.time + u.id, { phase, running } = step(r, u, x, y), { of = 'dog', heads = 1 } = coat, art = (part: string) => r.atlas.extra[of + part]!;
  const state = u.state ?? DOG_STATE.run, sit = state === DOG_STATE.sit && !running, leap = state === DOG_STATE.leap, hold = state === DOG_STATE.hold;
  const hurt = state === DOG_STATE.hurt, size = (leap ? 1.35 : 1.08) * (coat.size ?? 1), alpha = coat.ghost ? 0.5 : 1;
  // Shaking what it has in its mouth
  const face = u.face + (hold ? Math.sin(t * 30) * 0.28 : 0), cx = Math.cos(face), cy = Math.sin(face);
  const at = (ahead: number, side: number): [number, number] => [x + (cx * ahead - cy * side) * size, y + (cy * ahead + cx * side) * size];
  const tint = hurt ? 0xffb4a4 : coat.ghost ?? 0xffffff;

  // Legs
  const stride = leap ? 6 : running || hold ? 4.5 : 0;
  for (const [ahead, side, offset] of sit ? SITTING : LEGS) {
    const swing = leap ? (ahead > 0 ? stride : -stride) : Math.sin(phase + offset + (hold ? t * 22 : 0)) * stride;
    r.things.put(art('Leg'), ...at(ahead + swing, side), face, size, size, tint, alpha);
  }
  // Tail: it wags the more the less there is to do
  const wag = hurt ? 0.15 : sit ? 0.75 : running ? 0.35 : 0.55, rate = sit ? 9 : running ? 16 : 11;
  r.things.put(art('Tail'), ...at(sit ? -7 : -10, 0), face + Math.PI + Math.sin(t * rate) * wag, size, size, tint, alpha, 0.08, 0.5);
  r.things.put(art(sit ? 'Sit' : 'Body'), ...at(sit ? -2 : -1, 0), face, size * (leap ? 1.15 : 1), size, tint, alpha);
  if (coat.neck) r.things.put(r.atlas.extra[coat.neck]!, ...at(sit ? 0.5 : 3, 0), face, size * 1.2, size * 1.15, tint);
  // Head, looking around while sitting
  const look = sit ? Math.sin(t * 0.9) * 0.5 : 0, bob = running ? Math.sin(phase * 2) * 0.8 : 0;
  const open = hold || state === DOG_STATE.bite || leap;
  // The one in the middle last, on top of the others
  for (let n = heads; n-- > 0;) {
    const side = n ? (n % 2 ? 1 : -1) : 0, turned = face + look * (side ? -0.6 : 1) + side * (0.5 + 0.1 * Math.sin(t * 5 + n)), [hx, hy] = at((sit ? 8 : 11) + bob - Math.abs(side) * 2.5, side * 8);
    r.things.put(art(open ? 'Snap' : 'Head'), hx, hy, turned, size, size, tint, alpha);
    if (coat.maw) r.things.put(r.atlas.extra[coat.maw]!, hx, hy, turned, size, size, tint);
    if (coat.eyes) for (const s of [-1, 1]) r.glow.put(r.atlas.dot, hx + (Math.cos(turned) * 3.2 - Math.sin(turned) * s * 3) * size, hy + (Math.sin(turned) * 3.2 + Math.cos(turned) * s * 3) * size, 0, 0.42, 0.42, coat.eyes, 0.95);
  }
  if (coat.ghost) { r.glow.put(r.atlas.glow, x, y, 0, 0.45, 0.45, coat.ghost, 0.3); return; }
  // A green ring of its own, so that it is not lost among the zombies
  r.glow.put(r.atlas.ring, x, y, 0, 0.3, 0.3, 0x8dff7a, leap || hold ? 0.8 : 0.32);
  if (hold) r.glow.put(r.atlas.ring, ...at(22, 0), 0, 0.55 + 0.1 * Math.sin(t * 14), undefined, 0xff5a30, 0.75);
  if (leap) r.glow.put(r.atlas.bullet, ...at(-20, 0), face, 3, 2.4, 0xd8ffc8, 0.5, 1);
  if (hurt) r.glow.put(r.atlas.glow, x, y, 0, 0.4, 0.4, 0xff4030, 0.25 + 0.15 * Math.sin(t * 8));
}
/** ahead, side, step */
const LEGS: readonly (readonly [number, number, number])[] = [[6, -6, 0], [6, 6, Math.PI], [-9, -6, Math.PI], [-9, 6, 0]];
const SITTING: readonly (readonly [number, number, number])[] = [[9, -3.6, 0], [9, 3.6, 0], [-4, -8, 0], [-4, 8, 0]];

/** light and dark: of its back. coat: tail. dark: ears and saddle. pale: muzzle and paws */
interface Fur { light: string; shade: string; coat: string; dark: string; pale: string; collar: string }
const BROWN: Fur = { light: '#d8924a', shade: '#8e5220', coat: '#c47a34', dark: '#6a3c18', pale: '#f0d3a4', collar: '#3f9a4a' };
function dogHead(g: Ctx, open: boolean, fur: Fur): void {
  if (open) { shape(g, [[3, -4], [11, -5.5], [5, 0], [11, 5.5], [3, 4]], '#7a1c1c', 1); for (const s of [-1, 1]) shape(g, [[6, s * 3.6], [8, s * 4.4], [7.4, s * 2]], '#fff', 0); }
  circle(g, 0, 0, 6.4, shade(g, 9, fur.light, fur.shade), 1.5);
  if (!open) { rr(g, 2.5, -3, 8, 6, 2.6, fur.pale, undefined, 1.1); circle(g, 10, 0, 1.8, '#1b120c'); }
  for (const s of [-1, 1]) {
    circle(g, 3.2, s * 3, 1.25, '#1b120c');
    shape(g, [[-1, s * 4], [-6, s * 9.5], [-6.5, s * 3]], fur.dark, 1.1);
  }
}
/** Everything a dog consists of. of: what the names begin with */
export const dogTextures = (of: string, f: Fur): NonNullable<Look['textures']> => ({
  [`${of}Body`]: [32, 20, (g) => { rr(g, -13, -7, 25, 14, 7, shade(g, 16, f.light, f.shade)); rr(g, -8, -4, 9, 8, 4, f.dark, '', 0); rr(g, 6, -6.6, 3.6, 13.2, 1.6, f.collar, undefined, 1); }],
  [`${of}Sit`]: [32, 24, (g) => { circle(g, -5, 0, 9.5, shade(g, 14, f.light, f.shade), 1.6); rr(g, -4, -6, 14, 12, 6, f.coat); rr(g, 4, -6, 3.6, 12, 1.6, f.collar, undefined, 1); }],
  [`${of}Head`]: [28, 24, (g) => dogHead(g, false, f)],
  [`${of}Snap`]: [28, 24, (g) => dogHead(g, true, f)],
  [`${of}Tail`]: [18, 10, (g) => { stroke(g, 5.6, OUT, () => { g.moveTo(-6, 0); g.quadraticCurveTo(1, -2.5, 6, 0); }); stroke(g, 3.6, f.coat, () => { g.moveTo(-6, 0); g.quadraticCurveTo(1, -2.5, 6, 0); }); circle(g, 6, 0, 2, f.pale); }],
  [`${of}Leg`]: [12, 10, (g) => rr(g, -3.6, -2.6, 7.6, 5.2, 2.6, f.pale, undefined, 1.1)],
});

// ── The hunter ───────────────────────────────────────────────────

const HOOD = '#4f9a45', HOOD_DARK = '#23501f';
function hood(g: Ctx): void {
  // Quiver across the back with the fletchings sticking out
  g.save();
  g.translate(-9, 6); g.rotate(-0.55);
  rr(g, -9, -4.2, 17, 8.4, 3, '#8a5327');
  rr(g, -1, -4.2, 3, 8.4, 1, '#d7b04a', undefined, 0.7);
  for (const [y, c] of [[-3, '#f4f1e6'], [0.4, '#d8483d'], [3.4, '#f4f1e6']] as const) shape(g, [[-8, y - 1], [-14, y - 2.6], [-16, y], [-14, y + 2.6], [-8, y + 1]], c, 0.9);
  g.restore();
  face(g, '#5b3a22'); eyes(g);
  // Hood with a tip down the back, open towards the front
  g.beginPath();
  g.moveTo(5, -9.5); g.quadraticCurveTo(-9, -13, -11, -6); g.lineTo(-17, 0); g.lineTo(-11, 6); g.quadraticCurveTo(-9, 13, 5, 9.5);
  g.quadraticCurveTo(0, 0, 5, -9.5);
  g.fillStyle = shade(g, 15, HOOD, HOOD_DARK); g.fill();
  g.lineWidth = 1.6; g.strokeStyle = OUT; g.stroke();
  stroke(g, 1.3, '#8cc86a', () => { g.moveTo(5, -9); g.quadraticCurveTo(0.5, 0, 5, 9); });
  // Feather
  g.save();
  g.translate(-1, -6); g.rotate(-2.6);
  shape(g, [[0, 0], [6, -3.6], [16, -3], [20, 0], [14, 1.8], [6, 2]], '#e8473a', 1);
  stroke(g, 0.9, '#ffe9c0', () => { g.moveTo(0, 0); g.lineTo(17, -0.6); });
  g.restore();
}

/** What was only there for a moment: the wolves of the pack, and the bait */
const GONE = effect('body', 0.4, (s) => { s.burst(0.28, 0.4, 'bandpass', 900, 260, 1.4, 0, 0.06); s.squelch(0.12, 0.3, 700); s.tone('sine', 420, 230, 0.24, 0.12, 0.03, { attack: 0.05 }); }, { trim: -6, gate: 60 });

export const hunter: Look = {
  character: { build: [13, 14, 0], head: hood },
  weapons: {
    // The atlas gives weapons 30 units of height
    bow: (g) => bow(g, -1, 14, BOWS.bow!.wood, []),
    tribow: (g) => { bow(g, -1, 14, BOWS.tribow!.wood, []); for (const s of [-1, 1]) circle(g, 13, s * 8, 2.4, '#5ad1c2', 0.9); },
    crossbow: (g) => {
      rr(g, -8, -2.8, 28, 5.6, 1.8, '#6b4526');
      const limb = () => { g.moveTo(10, -13); g.quadraticCurveTo(24, -6, 22, 0); g.quadraticCurveTo(24, 6, 10, 13); };
      stroke(g, 5.4, OUT, limb); stroke(g, 3.2, '#8d99ab', limb);
      stroke(g, 1.2, '#f2eede', () => { g.moveTo(10, -13); g.lineTo(4, 0); g.lineTo(10, 13); });
      arrow(g, 5, 27);
    },
  },
  textures: {
    ...stagesOf('bow'),
    ...stagesOf('tribow'),
    arrow: [34, 12, (g) => arrow(g, -12, 13)],
    bolt: [34, 12, (g) => { stroke(g, 5, OUT, () => { g.moveTo(-9, 0); g.lineTo(8, 0); }); stroke(g, 2.8, '#8d99ab', () => { g.moveTo(-9, 0); g.lineTo(8, 0); }); shape(g, [[15, 0], [6, -4.6], [6, 4.6]], '#e8eef6', 1.1); for (const s of [-1, 1]) shape(g, [[-6, 0], [-12, s * 5], [-13, 0]], '#d8483d', 0.9); }],
    ...dogTextures('dog', BROWN),
  },
  units: { dog: (r, u, x, y) => dog(r, u, x, y) },
  // Drawing belongs to the weapon, so this is for everybody who holds a bow
  every(r, _sim, p, v, x, y) {
    DRAWN[p.weapons[p.active].id]?.(r, p, v, x, y);
  },
  // A yelp when the dog is gone
  broken: {
    dog(r, e) {
      r.puff(e.x, e.y);
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.5, size: 0.9, grow: -1.5, tint: 0x8dff7a, glow: true });
    },
    // Ghosts fade, and the bait is eaten up
    packdog(r, e) { r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.3, size: 0.2, grow: 2, tint: 0x9fc4ff, glow: true }); for (let i = 0; i < 5; i++) r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.4, size: 0.3, grow: 0.6, tint: 0x9fc4ff, alpha: 0.5 }); },
    meat(r, e) { for (let i = 0; i < 7; i++) r.emit({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, life: 0.3, size: 0.5, tint: i % 2 ? 0xb8323a : 0xf0e4cc, drag: 5 }); },
  },
  brokenSounds: {
    // It whimpers and runs off
    dog: effect('body', 0.6, (s) => {
      s.growl(620, 390, 0.17, 0.5, [900, 1900], 0, 0.03); s.growl(560, 270, 0.32, 0.45, [800, 1700], 0.2, 0.04);
    }, { trim: -4, gate: 60 }),
    packdog: GONE, meat: GONE,
  },
  bullets: { bow: flying('arrow', 0xfff0c8), tribow: flying('arrow', 0xffe070), crossbow: flying('bolt', 0xbfd8ff) },
  shots: { bow: twang, tribow: twang, crossbow: twang },
  weaponSounds: {
    bow: { shot: string(175, -2) },
    tribow: { shot: string(220, -1) },
    // No string to hear but a mechanism: steel limbs, a nut that lets go
    crossbow: { shot: effect('gun', 0.42, (s) => {
      s.crack(0.4, 1600); s.driven(2.5, 0.8, (d) => { d.thump(215, 84, 0.13, 0.8); d.burst(0.08, 1, 'lowpass', 2900, 400, 0.8); });
      s.knock([330, 790, 1650], 0.1, 1.1); s.tone('triangle', 122, 98, 0.24, 0.35, 0, { drop: 0.03, fm: [2.01, 1.2] });
      s.burst(0.26, 0.22, 'bandpass', 2400, 800, 1.2, 0.015, 0.03); s.click(1900, 0.25, 0.09);
    }, { gate: 40, trim: 1, room: 'near' }) },
  },
  abilities: {
    // The whistle goes out, chevrons run towards where it points
    sic(r, _e, p) {
      r.emit({ tex: r.atlas.ring, x: p.x, y: p.y, life: 0.3, size: 0.3, grow: 4, tint: 0x8dff7a, glow: true });
      for (let i = 0; i < 4; i++) {
        const d = 40 + i * 26;
        for (const s of [-1, 1])
          r.emit({ tex: r.atlas.bullet, x: p.x + Math.cos(p.face) * d - Math.sin(p.face) * s * 6, y: p.y + Math.sin(p.face) * d + Math.cos(p.face) * s * 6, rot: p.face - s * 0.7, vx: Math.cos(p.face) * 180, vy: Math.sin(p.face) * 180, life: 0.16 + i * 0.05, size: 1.1, tint: 0xb8ff9a, glow: true });
      }
    },
    // Dust and leaves where the jump began
    leap(r, e) {
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.28, size: 0.4, grow: 5, tint: 0xd8e8c0, glow: true });
      for (let i = 0; i < 8; i++) r.dust(e.x, e.y);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 150;
        r.emit({ tex: r.atlas.feather, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, vr: (Math.random() - 0.5) * 14, life: 0.5 + Math.random() * 0.4, size: 0.65, tint: i % 2 ? 0x7ac255 : 0x4f8a3a });
      }
    },
  },
  sounds: {
    // Two whistled notes and a bark, then another
    sic: effect('skill', 0.75, (s) => {
      s.tone('sine', 1400, 2050, 0.14, 0.3, 0, { attack: 0.02 }); s.tone('sine', 2050, 1650, 0.16, 0.28, 0.15, { attack: 0.02 });
      s.burst(0.3, 0.03, 'bandpass', 2000, 2000, 3, 0, 0.03);
      for (const at of [0.34, 0.52]) { s.growl(330, 165, 0.13, 1.1, [650, 1300, 2500], at, 0.008); s.thump(190, 100, 0.07, 0.3, at); }
    }),
    // Away with a push, and three small things land in the dirt
    leap: effect('skill', 0.5, (s) => {
      s.thump(160, 85, 0.09, 0.5); s.burst(0.3, 0.6, 'bandpass', 450, 1700, 0.9, 0, 0.09);
      for (let i = 0; i < 4; i++) s.ring(2300 + i * 210, 0.09, 0.09, 0.16 + i * 0.05, [1, 2.41]);
    }, { trim: -3 }),
  },
  // Up in the air: bigger, above its shadow
  frame(r, _sim, p, v) {
    if (p.dash <= 0 || p.abilities[0].id !== 'leap') return;
    const air = Math.sin(Math.min(1, p.dash / airTime(p.abilities[0].tier)) * Math.PI);
    v.root.scale.set(1 + 0.35 * air);
    v.root.y -= 16 * air;
    r.emit({ tex: r.atlas.smoke, x: v.root.x, y: v.root.y + 16 * air, life: 0.3, size: 0.3, grow: 0.8, alpha: 0.35, tint: 0xc8d8b8 });
  },
};
