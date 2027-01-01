/** Hammer, trap, defibrillator, hop, wall, first aid pack and adrenaline from level II on. The rules are in src/sim/levels/support.ts. */
import { PACK, ZONES } from '../../sim/content';
import { levelIn } from '../../sim/levels';
import { DART, HAMMERED, HOPPED, JACKED, PACKED, PLANK, RUSHED, SHOCKED, TRAPPED, WALLED, beside, canJumpAgain, hasArcher, holdsOn, isLoose, isOpen, linkOf, sawAt } from '../../sim/levels/support';
import { BUILT } from '../../sim/levels/types';
import { TILE } from '../../sim/map';
import { formAt, tierIn } from '../../sim/rung';
import type { Sim } from '../../sim/sim';
import type { Unit, Zone } from '../../sim/units';
import { effect } from '../../voices';
import { circle, rr, type Ctx } from '../draw';
import { builder, debris, spikes } from '../looks/builder';
import { drawPack } from '../firstaid';
import type { Renderer } from '../renderer';
import type { LevelLook, LevelLooks } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LINE = '#1c130e', GOLD = 0xffd24a, STEEL = 0xdfe6f0, SPARK = 0x9fe4ff, WHITE = 0xffffff, HEAL = 0x5dff9a, PINK = 0xff5f96, YELLOW = 0xffe14a, DUST = 0xc8b698;

const ring = (r: Renderer, x: number, y: number, tint: number, far: number, life = 0.3, alpha = 0.8) => r.emit({ tex: r.atlas.ring, x, y, life, size: 0.25, grow: far / 24 / life, tint, glow: true, alpha, drag: 0 });
function sparks(r: Renderer, x: number, y: number, n: number, tint: number, speed: number, a = 0, spread = Math.PI): void {
  for (let i = 0; i < n; i++) { const b = a + rnd(-spread, spread), v = rnd(0.35, 1) * speed; r.emit({ x, y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, life: rnd(0.14, 0.32), size: rnd(0.25, 0.5), tint, glow: true, drag: 5 }); }
}
function smoke(r: Renderer, x: number, y: number, n: number, speed: number, tint = DUST, a = 0, spread = Math.PI): void {
  for (let i = 0; i < n; i++) { const b = a + rnd(-spread, spread), v = rnd(0.3, 1) * speed; r.emit({ tex: r.atlas.smoke, x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: Math.cos(b) * v, vy: Math.sin(b) * v, life: rnd(0.3, 0.55), size: rnd(0.2, 0.38), grow: 0.9, drag: 4, tint, alpha: 0.5 }); }
}
/** Jagged light between two places, for a moment */
function crackle(r: Renderer, x: number, y: number, a: number, far: number, tint: number): void {
  const n = Math.max(2, Math.round(far / 14));
  for (let i = 0; i <= n; i++) { const d = (far * i) / n, off = i % n ? rnd(-6, 6) : 0; r.emit({ tex: r.atlas.glow, x: x + Math.cos(a) * d - Math.sin(a) * off, y: y + Math.sin(a) * d + Math.cos(a) * off, life: 0.16, size: 0.2, tint, glow: true, drag: 0 }); }
}

// ── Hammer ───────────────────────────────────────────────────────

/** handle, grip, metal and its light side. wide: how much bigger the face is */
function claw(g: Ctx, handle: string, grip: string, metal: string, light: string, wide = 0): void {
  rr(g, -4, -2, 40, 4, 1.6, handle); rr(g, -4, -2.4, 13, 4.8, 1.6, grip);
  g.beginPath(); g.moveTo(34, 4); g.quadraticCurveTo(34, 12, 27, 14); g.quadraticCurveTo(39, 15, 41, 4); g.closePath();
  g.fillStyle = metal; g.fill(); g.lineWidth = 1.2; g.strokeStyle = LINE; g.stroke();
  rr(g, 33, -6, 8, 11, 1.4, metal); rr(g, 32 - wide, -11.5 - wide, 10 + wide * 2, 6 + wide, 1.2, light);
}

// ── Trap ─────────────────────────────────────────────────────────

const trapRung = (sim: Sim, z: Zone) => levelIn(sim.players[z.owner], 'trap') || 1;
function trap(r: Renderer, z: Zone, sim: Sim): void {
  const A = r.atlas, rung = trapRung(sim, z), tier = tierIn(rung), fade = Math.min(1, z.life * 2);
  // II A: coil under the spikes; II B: steel jaws around the rim
  if (tier > 1 && !formAt(rung, 2)) r.shadows.put(A.extra.trapCoil!, z.x, z.y, 0, isLoose(z) ? 1.25 : 0.9, isLoose(z) ? 1.25 : 0.9, isLoose(z) ? 0x8a8f9a : WHITE, fade);
  if (tier > 1 && formAt(rung, 2)) r.things.put(A.extra.trapJaws!, z.x, z.y, 0, isLoose(z) ? 0.82 : 1.08, isLoose(z) ? 0.82 : 1.08, isLoose(z) ? 0xb46a6a : WHITE, fade);
  if (tier > 2 && !formAt(rung, 3)) {
    const o = linkOf(sim, z);
    if (o && !(linkOf(sim, o) === z && sim.zones.indexOf(o) < sim.zones.indexOf(z))) wire(r, z, o, tier > 3, fade);
  }
  spikes(r, z);
  if (tier > 2 && formAt(rung, 3)) r.things.put(A.extra.trapDart!, z.x, z.y, r.time * 2.2, 0.9, 0.9, WHITE, fade);
  if (tier < 4) return;
  const at = sawAt(sim, z, r.part - 1);
  if (!at.to) r.hud.circle(z.x, z.y, z.r).stroke({ width: 3, color: 0x59627b, alpha: 0.7 * fade });
  r.shadows.put(A.shadow, at.x + 3, at.y + 5, 0, 1.1);
  r.things.put(A.extra.trapSaw!, at.x, at.y, r.time * 16, 1, 1, WHITE, fade);
  if (Math.random() < 0.2) sparks(r, at.x, at.y, 1, 0xffc060, 150);
}
function wire(r: Renderer, z: Zone, o: Zone, rail: boolean, fade: number): void {
  const a = Math.atan2(o.y - z.y, o.x - z.x), far = Math.hypot(o.x - z.x, o.y - z.y), cx = Math.cos(a), cy = Math.sin(a);
  if (rail) {
    for (let d = 14; d < far - 8; d += 20) r.shadows.put(r.atlas.extra.trapSleeper!, z.x + cx * d, z.y + cy * d, a, 1, 1, WHITE, fade);
    for (const s of [-5, 5]) r.hud.moveTo(z.x - cy * s, z.y + cx * s).lineTo(o.x - cy * s, o.y + cx * s).stroke({ width: 2.4, color: 0x8e9db0, alpha: 0.75 * fade });
    return;
  }
  // It trembles a little, so that one sees that it is alive
  const bend = Math.sin(r.time * 30 + z.x) * 3;
  r.hud.moveTo(z.x, z.y).quadraticCurveTo((z.x + o.x) / 2 - cy * bend, (z.y + o.y) / 2 + cx * bend, o.x, o.y).stroke({ width: 4.5, color: 0x2f7dff, alpha: 0.22 * fade });
  r.hud.moveTo(z.x, z.y).quadraticCurveTo((z.x + o.x) / 2 - cy * bend, (z.y + o.y) / 2 + cx * bend, o.x, o.y).stroke({ width: 1.8, color: STEEL, alpha: 0.9 * fade });
}

// ── Wall ─────────────────────────────────────────────────────────

const plain = builder.units!.wall!;
const wall = (tier: number) => (r: Renderer, u: Unit, x: number, y: number, sim: Sim): void => {
  const A = r.atlas;
  plain(r, u, x, y, sim);
  if (tier > 3) {
    const { door, turn } = hinges(sim, u);
    r.things.put(A.extra.gateFrame!, x, y, turn);
    // It swings out of the way of whoever walks through
    const a = turn + (isOpen(u) ? 1.35 : 0);
    r.things.put(A.extra.gateDoor!, x + Math.cos(turn) * -15 + Math.cos(a) * 15, y + Math.sin(turn) * -15 + Math.sin(a) * 15, a, 1, 1, door);
  }
  if (tier > 2) for (const [dx, dy] of [[1, 0], [0, 1]] as const) if (beside(sim, u, dx, dy)) r.things.put(A.extra.wallClamp!, x + (dx * TILE) / 2, y + (dy * TILE) / 2, dx ? 0 : Math.PI / 2);
  // Along the edges where nothing is joined
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (!beside(sim, u, dx, dy)) r.things.put(A.extra.wallBarbs!, x + dx * 23, y + dy * 23, dx ? Math.PI / 2 : 0);
  if (!hasArcher(u)) return;
  r.shadows.put(A.extra.wallShadow!, x + 9, y + 12, 0, 0.95, 0.95, WHITE, 0.8);
  r.things.put(A.extra.wallTower!, x, y - 7);
  r.things.put(A.extra.towerArcher!, x, y - 8, u.face);
  const wave = Math.sin(r.time * 5 + u.id);
  r.things.put(A.extra.towerFlag!, x + 17, y - 38, wave * 0.12, 1, 0.9 + 0.1 * wave);
};
/** Along the row it stands in */
function hinges(sim: Sim, u: Unit): { turn: number; door: number } {
  const upright = !!(beside(sim, u, 0, 1) || beside(sim, u, 0, -1)) && !(beside(sim, u, 1, 0) || beside(sim, u, -1, 0));
  return { turn: upright ? Math.PI / 2 : 0, door: u.hp / u.max < 0.4 ? 0xc89878 : WHITE };
}
/** It has got a new level at the start of a wave */
const renewed: NonNullable<LevelLook['forms']>[number] = (r, e) => { ring(r, e.x, e.y, 0xffd890, 44, 0.35); smoke(r, e.x, e.y, 5, 90); };
const steel = effect('strike', 0.35, (s) => { s.knock([310, 720, 1500], 0.07, 0.6); s.ring(980, 0.24, 0.14, 0.02); s.thump(150, 70, 0.1, 0.6); }, { trim: -4, gate: 120 });

// ── First aid pack ───────────────────────────────────────────────

function pack(r: Renderer, at: Zone, sim: Sim): void {
  // Between its last two steps, like everything that walks
  const { px = at.x, py = at.y } = at, z = { ...at, x: px + (at.x - px) * r.part, y: py + (at.y - py) * r.part };
  if (levelIn(sim.players[z.owner], 'medpack') > 3) {
    const step = Math.sin(r.time * 17), walks = sim.players.some((o) => o.alive && o.team === sim.players[z.owner]!.team && o.hp < o.stats.maxHp * PACK.full);
    for (const s of [-1, 1]) r.things.put(r.atlas.extra.packBoot!, z.x + s * 7, z.y + 13 + (walks ? s * step * 3 : 0), 0, 1.1);
  }
  drawPack(r, z);
}
function tent(r: Renderer, z: Zone): void {
  const A = r.atlas, age = ZONES.tent.life - z.life, up = Math.min(1, age * 5), fade = Math.min(1, z.life * 2), calm = 0.5 + 0.5 * Math.sin(r.time * 2.4);
  r.hud.circle(z.x, z.y, z.r * up).fill({ color: HEAL, alpha: 0.05 * fade }).circle(z.x, z.y, z.r * up).stroke({ width: 2.5, color: HEAL, alpha: (0.4 + 0.2 * calm) * fade });
  r.shadows.put(A.shadow, z.x + 5, z.y + 8, 0, 2.2 * up);
  r.things.put(A.extra.packTent!, z.x, z.y, 0, up, up * (1 + 0.015 * calm), WHITE, fade);
  r.lights.put(A.glow, z.x, z.y, 0, 4, 4, 0xd8ffe0, 0.6 * fade);
}

// ── Defibrillator ────────────────────────────────────────────────

function heart(r: Renderer, z: Zone, sim: Sim): void {
  const A = r.atlas, at = 1 - (((z.life + 0.5) % 1 + 1) % 1), thud = Math.exp(-at * 6) + 0.5 * Math.exp(-Math.abs(at - 0.25) * 16), fade = Math.min(1, z.life * 3), holds = holdsOn(sim, z), tint = holds ? 0xff86b0 : 0x9aa8c0;
  r.shadows.put(A.extra.lazarusHeart!, z.x, z.y, 0, 1.5 + 0.3 * thud, 1.5 + 0.3 * thud, tint, 0.85 * fade);
  r.glow.put(A.glow, z.x, z.y, 0, 1.5 + thud, undefined, tint, 0.22 * fade);
  // Inside this circle nobody falls, as long as the heart has not held anybody
  r.hud.circle(z.x, z.y, z.r).stroke({ width: holds ? 2.5 : 1.2, color: tint, alpha: (holds ? 0.55 : 0.25) * fade });
  if (at < 0.6) r.hud.circle(z.x, z.y, z.r * (at / 0.6)).stroke({ width: 3 * (1 - at), color: SPARK, alpha: 0.6 * (1 - at / 0.6) * fade });
}
const pushed: NonNullable<LevelLook['forms']>[number] = (r, e) => {
  ring(r, e.x, e.y, WHITE, e.n, 0.28, e.n > 100 ? 1 : 0.6);
  if (e.n > 100) { ring(r, e.x, e.y, SPARK, e.n * 0.8, 0.42); r.light(e.x, e.y, 600, SPARK, 0.35); r.shake = Math.min(12, r.shake + 5); sparks(r, e.x, e.y, 20, WHITE, 480); }
};

// ── Hop ──────────────────────────────────────────────────────────

const helmet = (tint: number): LevelLook['frame'] => (r, _sim, p, _v, x, y) => {
  if (p.form <= 0) return;
  r.glow.put(r.atlas.glow, x, y - 4, 0, 0.9, 0.9, tint, 0.5);
  r.hud.circle(x, y - 6, 17).stroke({ width: 2.5, color: tint, alpha: 0.75 });
  // A second one is still left: a small ring under the feet
  if (canJumpAgain(p) && r.isOwn(p)) r.hud.ellipse(x, y + 22, 13, 5).stroke({ width: 2.5, color: WHITE, alpha: 0.9 });
};

export const support: LevelLooks = {
  textures: {
    nailHead: [18, 18, (g) => { circle(g, 1, 1.5, 7, 'rgba(0,0,0,.4)'); circle(g, 0, 0, 6.2, '#b9c4d4', 1.3); circle(g, -1.6, -1.8, 2.4, '#ffffff'); }],
    hammerPlank: [48, 18, (g) => { rr(g, -21, -5.5, 42, 11, 1.6, '#e0a658', LINE, 1.5); g.strokeStyle = 'rgba(110,60,20,.6)'; g.lineWidth = 1.2; for (const y of [-2, 2]) { g.beginPath(); g.moveTo(-18, y); g.quadraticCurveTo(0, y + 1.6, 18, y - 0.6); g.stroke(); } for (const x of [-16, 16]) circle(g, x, 0, 1.4, '#59627b'); }],
    trapCoil: [76, 76, (g) => { for (const [r, c, w] of [[33, '#2f7147', 5], [33, '#8fdc6a', 2.4], [24, '#2f7147', 4], [24, '#8fdc6a', 2], [15, '#2f7147', 4], [15, '#8fdc6a', 2]] as const) { g.beginPath(); g.arc(0, 0, r, 0.4, 6); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } }],
    trapJaws: [76, 76, (g) => {
      for (const s of [-1, 1]) {
        g.beginPath(); g.arc(0, s * 6, 30, s > 0 ? 0.15 : Math.PI + 0.15, s > 0 ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
        g.strokeStyle = LINE; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#c8d2e0'; g.lineWidth = 4; g.stroke();
        for (let i = -2; i <= 2; i++) {
          const a = (s > 0 ? Math.PI / 2 : -Math.PI / 2) + i * 0.42, x = Math.cos(a) * 28, y = s * 6 + Math.sin(a) * 28;
          g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.lineTo(x * 0.65, y - s * 10); g.closePath();
          g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = LINE; g.stroke();
        }
      }
    }],
    trapDart: [32, 12, (g) => {
      rr(g, -13, -1.6, 20, 3.2, 1, '#b9c4d4', LINE, 0.9);
      g.beginPath(); g.moveTo(15, 0); g.lineTo(5, -4.5); g.lineTo(5, 4.5); g.closePath();
      g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.1; g.strokeStyle = LINE; g.stroke();
    }],
    trapSaw: [52, 52, (g) => {
      g.beginPath();
      for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2 + (i % 2 ? 0.1 : 0), d = i % 2 ? 18 : 24; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
      g.closePath(); g.fillStyle = '#c3ccd8'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = LINE; g.stroke();
      circle(g, 0, 0, 13, '#8d98a8', 1); circle(g, 0, 0, 6.5, '#dc4031', 1.2); circle(g, 0, 0, 2.2, '#1c130e');
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 15.5, 3.4, 4.6); g.stroke();
    }],
    trapSleeper: [12, 26, (g) => rr(g, -3.5, -11, 7, 22, 1.5, '#7a5230', LINE, 1)],
    wallBarbs: [52, 16, (g) => {
      for (const [c, w] of [['rgba(20,16,20,.8)', 3.4], ['#d3dde8', 1.7]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 48; i++) { const x = -24 + i, y = Math.sin(i * 0.52) * 4; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); g.beginPath(); for (let x = -20; x <= 20; x += 10) { g.moveTo(x - 3, -5); g.lineTo(x + 3, 5); g.moveTo(x + 3, -5); g.lineTo(x - 3, 5); } g.stroke(); }
    }],
    wallClamp: [28, 22, (g) => { rr(g, -11, -7, 22, 14, 2, '#4b5468', LINE, 1.4); rr(g, -10, -6, 20, 3, 1, '#77839a', '', 0); for (const x of [-7, 7]) circle(g, x, 1.5, 2.2, '#c3ccd8', 0.8); }],
    gateFrame: [52, 34, (g) => { rr(g, -20, -13, 40, 26, 2, '#221a16', LINE, 1.6); for (const x of [-20, 16]) rr(g, x, -14, 4.5, 28, 1, '#77839a', LINE, 1); }],
    gateDoor: [36, 18, (g) => { rr(g, -15.5, -6, 31, 12, 1.6, '#b9824a', LINE, 1.5); g.strokeStyle = 'rgba(80,44,18,.7)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-14, -2); g.lineTo(14, -2); g.moveTo(-14, 2); g.lineTo(14, 2); g.stroke(); for (const x of [-10, 8]) rr(g, x, -6, 3, 12, 0.5, '#4b5468', '', 0); circle(g, 12.5, 0, 1.7, '#ffd24a', 0.7); }],
    wallTower: [60, 60, (g) => {
      rr(g, -23, -23, 46, 46, 3, '#8f4632', LINE, 2); rr(g, -15, -15, 30, 30, 2, '#5b3a2c', LINE, 1.4);
      for (const [x, y] of [[-24, -24], [-6, -25], [12, -24], [-24, -6], [13, -6], [-24, 12], [-6, 13], [12, 12]] as const) { rr(g, x, y, 12, 12, 1.5, '#c86c46', LINE, 1.3); rr(g, x + 1.5, y + 1.5, 9, 2.6, 1, 'rgba(255,214,170,.4)', '', 0); }
    }],
    towerArcher: [40, 34, (g) => {
      rr(g, -9, -10, 14, 20, 5, '#3f7a3c', LINE, 1.3); circle(g, 0, 0, 7.4, '#5b9a48', 1.3); circle(g, 3, 0, 4.2, '#f0b787');
      g.strokeStyle = LINE; g.lineWidth = 3.6; g.beginPath(); g.arc(4, 0, 12, -1.15, 1.15); g.stroke(); g.strokeStyle = '#c9853f'; g.lineWidth = 1.9; g.beginPath(); g.arc(4, 0, 12, -1.15, 1.15); g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(9, -11); g.lineTo(5, 0); g.lineTo(9, 11); g.stroke(); rr(g, 4, -0.9, 14, 1.8, 0.5, '#e8e4d8', LINE, 0.6);
    }],
    towerFlag: [40, 44, (g) => { rr(g, -2, -18, 2.6, 38, 1, '#c9853f', LINE, 0.9); g.beginPath(); g.moveTo(1, -18); g.quadraticCurveTo(9, -14, 17, -12); g.lineTo(11, -8); g.lineTo(17, -3); g.quadraticCurveTo(9, -5, 1, -4); g.closePath(); g.fillStyle = '#4a90e2'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = LINE; g.stroke(); }],
    towerArrow: [30, 10, (g) => { rr(g, -11, -1, 20, 2, 0.5, '#e0a658', LINE, 0.7); g.beginPath(); g.moveTo(13, 0); g.lineTo(7, -3); g.lineTo(7, 3); g.closePath(); g.fillStyle = '#dfe6f0'; g.fill(); g.lineWidth = 0.8; g.strokeStyle = LINE; g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(-6, 0); g.lineTo(-13, s * 3.6); g.lineTo(-10, 0); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); } }],
    packBoot: [14, 12, (g) => { rr(g, -4, -4, 6, 7, 1.5, '#59627b', LINE, 1); rr(g, -4, -0.5, 9, 4.4, 2, '#4b5468', LINE, 1); }],
    packTent: [96, 92, (g) => {
      rr(g, -37, -34, 74, 68, 6, '#e8e4d8', LINE, 2.2);
      // Two sides of a roof, the lower one in the shade
      g.fillStyle = 'rgba(120,110,150,.32)'; g.beginPath(); g.roundRect(-36, 0, 72, 33, [0, 0, 5, 5]); g.fill();
      g.strokeStyle = 'rgba(90,84,110,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-37, 0); g.lineTo(37, 0); for (const x of [-19, 19]) { g.moveTo(x, -33); g.lineTo(x, 33); } g.stroke();
      rr(g, -15, -5.4, 30, 10.8, 1, '#d8222e', LINE, 1.4); rr(g, -5.4, -15, 10.8, 30, 1, '#d8222e', LINE, 1.4); rr(g, -14, -4.4, 28, 8.8, 0.5, '#d8222e', '', 0);
      for (const [x, y] of [[-41, -38], [41, -38], [-41, 38], [41, 38]] as const) { circle(g, x, y, 2.4, '#c9853f', 1); g.strokeStyle = 'rgba(30,20,14,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x * 0.88, y * 0.88); g.stroke(); }
    }],
    lazarusHeart: [48, 48, (g) => { g.beginPath(); g.moveTo(0, 19); g.bezierCurveTo(-34, -4, -14, -30, 0, -11); g.bezierCurveTo(14, -30, 34, -4, 0, 19); g.closePath(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); g.lineWidth = 2.6; g.strokeStyle = '#ffffff'; g.stroke(); g.lineWidth = 2.2; g.beginPath(); g.moveTo(-18, -3); g.lineTo(-8, -3); g.lineTo(-3, -11); g.lineTo(3, 7); g.lineTo(7, -3); g.lineTo(18, -3); g.stroke(); }],
    whiteHeart: [20, 20, (g) => { g.beginPath(); g.moveTo(0, 7.5); g.bezierCurveTo(-14, -2, -5, -12, 0, -4.4); g.bezierCurveTo(5, -12, 14, -2, 0, 7.5); g.closePath(); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.7; g.strokeStyle = 'rgba(200,30,92,.95)'; g.stroke(); }],
  },
  weapons: {
    hammer: [
      {},
      {
        art: (g) => { claw(g, '#b9824a', '#ee7a26', '#8d98a8', '#e8eef6'); for (const x of [15, 20, 25]) { rr(g, x, -4.2, 1.8, 8.4, 0.6, '#dfe6f0', LINE, 0.7); } },
        // Three strapped steel nails along the mid-shaft
        gear: (g) => { for (const x of [15, 20, 25]) rr(g, x, -4.2, 1.8, 8.4, 0.6, '#dfe6f0', LINE, 0.7); },
        forms: {
          [HAMMERED.nail](r, e) { ring(r, e.x, e.y, STEEL, 20, 0.2); sparks(r, e.x, e.y, 5, 0xfff1c4, 170); },
          [HAMMERED.held](r, e) { r.emit({ tex: r.atlas.extra.nailHead!, x: e.x, y: e.y, vy: -30, life: 0.45, size: 1.1, drag: 3 }); ring(r, e.x, e.y, WHITE, 26, 0.24); },
        },
        formSounds: {
          [HAMMERED.nail]: effect('strike', 0.25, (s) => { s.knock([920, 1980, 3300], 0.05, 0.8); s.ring(2300, 0.16, 0.12, 0.005); s.thump(210, 110, 0.06, 0.6); }, { trim: -3 }),
          [HAMMERED.held]: effect('strike', 0.3, (s) => { s.crack(0.4, 2600); s.ring(1500, 0.2, 0.12); s.squelch(0.14, 0.5, 620, 0.02); }, { trim: -3, gate: 80 }),
        },
        or: {
          // Weighted brass anvil collar right behind the head
          gear: (g) => { rr(g, 26, -5.2, 6, 10.4, 1.4, '#ff9c38', LINE, 0.9); },
          forms: {
            [HAMMERED.solo](r, e) {
              ring(r, e.x, e.y, 0xff9c38, 44, 0.28, 0.9);
              ring(r, e.x, e.y, WHITE, 24, 0.22, 0.95);
              sparks(r, e.x, e.y, 12, 0xffd24a, 280);
              r.light(e.x, e.y, 240, 0xff9c38, 0.25);
            },
          },
          formSounds: {
            [HAMMERED.solo]: effect('heavy', 0.38, (s) => { s.thump(150, 52, 0.18, 1.1); s.ring(740, 0.28, 0.22, 0.005, [1, 2.02, 3.1]); s.crack(0.45, 2200); }, { trim: -2, gate: 80, room: 'near' }),
          },
        },
      },
      {
        art: (g) => claw(g, '#8b4c2d', '#dc4031', '#4b5468', '#8e9db0', 1.6),
        // Crimson steel brace near the grip
        gear: (g) => { rr(g, 8, -3.8, 5, 7.6, 1.2, '#dc4031', LINE, 0.9); },
        forms: { [HAMMERED.through](r, e) {
          // Splinters and dust jump out on the other side
          for (let i = 0; i < (e.n ? 9 : 4); i++) { const a = e.a + rnd(-0.32, 0.32), v = rnd(180, 480); r.emit({ tex: e.n ? r.atlas.extra.brick! : r.atlas.dot, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: rnd(0, 7), vr: rnd(-10, 10), life: rnd(0.2, 0.4), size: rnd(0.4, 0.8), drag: 5, tint: e.n ? WHITE : 0xffd9a0 }); }
          smoke(r, e.x, e.y, e.n ? 7 : 3, 330, DUST, e.a, 0.35);
        } },
        formSounds: { [HAMMERED.through]: effect('strike', 0.4, (s) => { s.thump(130, 58, 0.2, 1.1); s.knock([210, 470, 890], 0.12, 0.7); s.burst(0.2, 0.4, 'lowpass', 1300, 240, 0.8, 0.02); }, { trim: -2, gate: 90, room: 'near' }) },
        or: {
          // Yellow-black pneumatic piston sleeve near the grip
          gear: (g) => { rr(g, 5, -4.4, 9, 8.8, 1.5, '#ffd24a', LINE, 0.9); rr(g, 8.5, -4.4, 2.2, 8.8, 0.4, '#1c130e', '', 0); },
          trail: { tint: YELLOW },
          forms: {
            [HAMMERED.jack](r, e) {
              ring(r, e.x, e.y, GOLD, 54, 0.28, 0.95);
              ring(r, e.x, e.y, YELLOW, 30, 0.22, 1);
              sparks(r, e.x, e.y, 12, YELLOW, 290, e.a, 1.0);
            },
          },
          modes: {
            [JACKED]: {
              swing: effect('swing', 0.22, (s) => {
                for (let i = 0; i < 3; i++) s.knock([520 + i * 160, 1400], 0.03, 0.65, i * 0.035);
                s.burst(0.14, 0.4, 'bandpass', 1800, 3400, 1.8, 0, 0.02);
              }, { trim: -3 }),
            },
          },
        },
      },
      {
        art: (g) => { claw(g, '#6b3c1e', '#2d3460', '#f8c03c', '#fff0a6', 2); rr(g, 13, -3.6, 13, 7.2, 3, '#9fe060', LINE, 1); circle(g, 20.5, 0, 2.3, '#f4ffd8', 0.6); },
        trail: { tint: GOLD },
        // The bubble of the level moves with every kill. In the middle there is a plank.
        frame(r, _sim, p, _v, x, y) {
          const slot = p.weapons.findIndex((w) => w.id === 'hammer') as 0 | 1, gold = p.stock[slot];
          if (gold) { r.glow.put(r.atlas.glow, x + Math.cos(p.face) * 26, y + Math.sin(p.face) * 26, 0, 0.7 + 0.08 * Math.sin(r.time * 8), undefined, GOLD, 0.7); if (Math.random() < 0.2) r.emit({ x: x + rnd(-14, 14) + Math.cos(p.face) * 24, y: y + rnd(-14, 14) + Math.sin(p.face) * 24, vy: -40, life: 0.4, size: 0.35, tint: GOLD, glow: true }); }
          if (!r.isOwn(p)) return;
          const k = Math.min(1, p.beat[slot] / PLANK.kills), bx = x - 13, by = y + 32;
          r.hud.roundRect(bx, by, 26, 7, 3.5).fill({ color: 0x3d6a28, alpha: 0.85 }).stroke({ width: 1.2, color: 0x120c08, alpha: 0.9 });
          r.hud.circle(bx + 4 + 18 * k, by + 3.5, 2.6).fill({ color: gold ? GOLD : 0xe8ffc0, alpha: 1 });
        },
        forms: {
          [HAMMERED.plank](r, e) { ring(r, e.x, e.y, GOLD, 34, 0.35); smoke(r, e.x, e.y, 4, 70); },
          [HAMMERED.repair](r, e) { ring(r, e.x, e.y, GOLD, 52, 0.4); r.light(e.x, e.y, 320, GOLD, 0.4); sparks(r, e.x, e.y, 12, GOLD, 220); },
          [HAMMERED.gold](r, e) {
            r.light(e.x, e.y, 600, GOLD, 0.3);
            r.shake = Math.min(14, r.shake + 6);
            for (let i = 1; i <= 7; i++) { const d = i * 25; r.emit({ tex: r.atlas.ring, x: e.x + Math.cos(e.a) * d, y: e.y + Math.sin(e.a) * d, life: 0.16 + i * 0.03, size: 0.3 + i * 0.1, grow: 2, tint: GOLD, glow: true, alpha: 0.75, drag: 0 }); }
            sparks(r, e.x + Math.cos(e.a) * 40, e.y + Math.sin(e.a) * 40, 22, 0xfff0a6, 700, e.a, 0.3);
          },
        },
        formSounds: {
          [HAMMERED.plank]: effect('skill', 0.35, (s) => { s.knock([330, 760, 1500], 0.1, 0.8); s.knock([350, 800], 0.08, 0.5, 0.11); }, { trim: -2 }),
          [HAMMERED.repair]: effect('skill', 0.6, (s) => { for (const [i, at] of [0, 0.09, 0.18].entries()) s.knock([700 + i * 90, 1500 + i * 190], 0.05, 0.6, at); s.ring(1180, 0.4, 0.2, 0.2); s.ring(1770, 0.35, 0.12, 0.22); }, { trim: -1 }),
          // A gong of brass
          [HAMMERED.gold]: effect('special', 1.5, (s) => { s.thump(120, 50, 0.3, 1.2); s.ring(196, 1.3, 0.55, 0, [1, 1.48, 2.02, 2.74, 3.9]); s.ring(294, 1, 0.24, 0.01, [1, 2.1, 3.3]); s.burst(0.3, 0.3, 'bandpass', 1600, 700, 0.9); }, { room: 'far', trim: -1 }),
        },
      },
    ],
    trap: [
      {},
      {
        gear: (g) => { for (const y of [13, 16.5]) { g.beginPath(); g.moveTo(6, y); g.lineTo(48, y); g.strokeStyle = '#63b043'; g.lineWidth = 2.4; g.stroke(); } },
        forms: {
          [TRAPPED.spring](r, e) { ring(r, e.x, e.y, 0x9dff70, 46, 0.24); for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.extra.trapCoil!, x: e.x, y: e.y - i * 9, vy: -90 - i * 50, life: 0.28, size: 0.55 - i * 0.08, drag: 4, tint: 0xd8ffc0 }); smoke(r, e.x, e.y, 5, 110); },
          [TRAPPED.thud](r, e) { ring(r, e.x, e.y, 0xd8c4a4, 50, 0.26); smoke(r, e.x, e.y, 9, 170); r.shake = Math.min(10, r.shake + 1.5); },
        },
        formSounds: {
          [TRAPPED.spring]: effect('skill', 0.5, (s) => { s.tone('triangle', 140, 760, 0.16, 0.6, 0, { fm: [2.03, 1.4] }); s.tone('sine', 430, 300, 0.34, 0.34, 0.05, { fm: [1.02, 2.6] }); s.crack(0.4, 2200); }, { trim: 0, gate: 60 }),
          [TRAPPED.thud]: effect('strike', 0.35, (s) => { s.thump(120, 48, 0.2, 1.2); s.burst(0.16, 0.5, 'lowpass', 900, 160, 0.8); s.squelch(0.12, 0.4, 560, 0.02); }, { trim: -2, gate: 80 }),
        },
        or: {
          gear: (g) => { for (const x of [-4, 54]) { rr(g, x, -4, 6, 12, 2, '#c8d2e0', LINE, 1.2); } },
          forms: {
            [TRAPPED.jaws](r, e) {
              ring(r, e.x, e.y, 0xff5a5a, 44, 0.28, 0.9);
              r.emit({ tex: r.atlas.extra.trapJaws!, x: e.x, y: e.y, life: 0.32, size: 1.15, grow: -0.6, tint: WHITE, drag: 0 });
              sparks(r, e.x, e.y, 10, 0xffd28a, 240);
            },
          },
          formSounds: {
            [TRAPPED.jaws]: effect('strike', 0.34, (s) => { s.knock([420, 1280, 2600], 0.05, 0.95); s.ring(1650, 0.22, 0.2, 0.01); s.thump(170, 62, 0.12, 0.9); }, { trim: -2, gate: 80 }),
          },
        },
      },
      {
        gear: (g) => { g.beginPath(); g.moveTo(2, -10); g.quadraticCurveTo(28, -16, 54, -10); g.strokeStyle = '#9fe4ff'; g.lineWidth = 2; g.stroke(); },
        forms: { [TRAPPED.wire](r, e) { for (let i = 0; i < 3; i++) { const d = rnd(-0.45, 0.45) * e.n; sparks(r, e.x + Math.cos(e.a) * d, e.y + Math.sin(e.a) * d, 2, SPARK, 160); } } },
        // The wire hums when somebody is in it
        formSounds: { [TRAPPED.wire]: effect('hit', 0.45, (s) => { s.tone('sawtooth', 98, 98, 0.4, 0.3, 0, { attack: 0.06, fm: [2.01, 1.2] }); s.tone('sine', 196, 193, 0.4, 0.4, 0, { attack: 0.05 }); s.grains(4, 0.3, 0.2, 2600, 5000, 0.03); }, { trim: 5, gate: 380 }) },
        or: {
          gear: (g) => { rr(g, 21, -18, 14, 7, 2, '#f8c03c', LINE, 1.2); },
          forms: {
            [TRAPPED.dart](r, e) {
              const far = e.n * 2, v = DART.speed, cx = Math.cos(e.a), cy = Math.sin(e.a);
              ring(r, e.x, e.y, GOLD, 36, 0.26, 0.85);
              for (let d = 16; d < far; d += 18) r.emit({ tex: r.atlas.glow, x: e.x + cx * d, y: e.y + cy * d, life: 0.24, size: 0.24, tint: GOLD, glow: true, drag: 0 });
              r.emit({ tex: r.atlas.extra.trapDart!, x: e.x + cx * 12, y: e.y + cy * 12, vx: cx * v, vy: cy * v, rot: e.a, life: Math.max(0.16, far / v), size: 1.5, drag: 0 });
              sparks(r, e.x + cx * 14, e.y + cy * 14, 6, 0xffe49a, 220, e.a, 0.45);
            },
          },
          formSounds: {
            [TRAPPED.dart]: effect('swing', 0.26, (s) => { s.crack(0.5, 2900); s.tone('triangle', 620, 260, 0.14, 0.45, 0, { fm: [2.4, 1.2] }); s.burst(0.14, 0.3, 'highpass', 2400, 4800, 1.4, 0.01, 0.02); }, { trim: -2, gate: 100 }),
          },
        },
      },
      {
        forms: { [TRAPPED.saw](r, e) { sparks(r, e.x, e.y, 5, 0xffc060, 300); r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y, vx: rnd(-60, 60), vy: rnd(-60, 60), life: 0.3, size: 0.28, tint: 0x8a2020, alpha: 0.5 }); } },
        formSounds: { [TRAPPED.saw]: effect('strike', 0.42, (s) => { s.driven(3, 0.5, (d) => { d.tone('sawtooth', 1150, 830, 0.36, 0.3, 0, { attack: 0.02, fm: [1.41, 1.8] }); d.burst(0.34, 0.6, 'bandpass', 3400, 2300, 1.6, 0, 0.02); }); s.squelch(0.16, 0.4, 620, 0.04); }, { trim: -4, gate: 200 }) },
      },
    ],
    defib: [
      {},
      {
        gear: (g) => { g.beginPath(); g.moveTo(15, -4); g.lineTo(24, -10); g.lineTo(24, -3); g.lineTo(33, -9); g.strokeStyle = '#ffe86a'; g.lineWidth = 2.2; g.stroke(); },
        forms: { [SHOCKED.spark](r, e) { crackle(r, e.x, e.y, e.a, e.n, 0xffe86a); sparks(r, e.x + Math.cos(e.a) * e.n, e.y + Math.sin(e.a) * e.n, 6, 0xffe86a, 240); } },
        formSounds: { [SHOCKED.spark]: effect('strike', 0.3, (s) => { s.grains(8, 0.2, 0.6, 2200, 5200, 0, 3, 0.012); s.tone('sawtooth', 160, 95, 0.12, 0.25, 0.01, { fm: [7.3, 2] }); }, { trim: -4, gate: 50 }) },
        or: {
          gear: (g) => { rr(g, 19, -12, 10, 10, 2, '#dc4031', LINE, 1.2); circle(g, 24, -7, 2.5, '#fff0a6'); },
          forms: {
            [SHOCKED.jolt](r, e) {
              ring(r, e.x, e.y, GOLD, 54, 0.3, 0.95);
              ring(r, e.x, e.y, WHITE, 30, 0.22, 1);
              r.light(e.x, e.y, 320, GOLD, 0.35);
              sparks(r, e.x, e.y, 14, 0xfff0a0, 320);
            },
          },
          formSounds: {
            [SHOCKED.jolt]: effect('heavy', 0.46, (s) => { s.driven(2.8, 0.8, (d) => { d.thump(150, 48, 0.2, 1.1); d.tone('sawtooth', 260, 90, 0.26, 0.45, 0, { fm: [5.4, 2.2] }); }); s.grains(10, 0.22, 0.5, 2400, 5600, 0.01, 4, 0.014); }, { room: 'near', trim: -2, gate: 90 }),
          },
        },
      },
      {
        gear: (g) => { g.beginPath(); g.arc(24, 2, 18, -0.5, 0.5); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke(); },
        forms: { [SHOCKED.ring]: pushed },
        // A heartbeat, then the shock
        formSounds: { [SHOCKED.ring]: effect('skill', 0.6, (s) => { s.thump(108, 54, 0.12, 1); s.driven(3, 0.5, (d) => { d.burst(0.2, 0.7, 'bandpass', 2600, 700, 0.8, 0.1); d.tone('sawtooth', 130, 60, 0.2, 0.4, 0.1, { fm: [5.1, 2] }); }); s.thump(170, 60, 0.2, 0.9, 0.1); }, { trim: -2, room: 'near', gate: 100 }) },
        or: {
          gear: (g) => { circle(g, 24, 11, 4.5, '#4a90e2', 1.2); circle(g, 24, 11, 2, '#effdff'); },
          forms: {
            [SHOCKED.pace](r, e) {
              ring(r, e.x, e.y, SPARK, 48, 0.26, 0.85);
              sparks(r, e.x, e.y, 8, 0x9fe4ff, 200);
            },
          },
          formSounds: {
            [SHOCKED.pace]: effect('skill', 0.36, (s) => { s.tone('sine', 440, 880, 0.18, 0.35, 0, { attack: 0.01 }); s.tone('sine', 660, 1180, 0.16, 0.25, 0.1, { attack: 0.01 }); }, { trim: -3, gate: 120 }),
          },
        },
      },
      {
        forms: {
          [SHOCKED.heart](r, e) { ring(r, e.x, e.y, 0xff86b0, 110, 0.4); r.light(e.x, e.y, 500, PINK, 0.4); },
          [SHOCKED.beat](r, e) { ring(r, e.x, e.y, SPARK, 120, 0.35, 0.6); },
          [SHOCKED.held](r, e) { ring(r, e.x, e.y, WHITE, 90, 0.4, 1); ring(r, e.x, e.y, PINK, 60, 0.55); r.light(e.x, e.y, 600, PINK, 0.5); for (let i = 0; i < 6; i++) r.emit({ tex: r.atlas.extra.rushHeart!, x: e.x + rnd(-20, 20), y: e.y + rnd(-14, 6), vy: rnd(-120, -60), life: rnd(0.6, 1), size: rnd(0.8, 1.2), drag: 1.5 }); },
        },
        formSounds: {
          [SHOCKED.heart]: effect('skill', 0.8, (s) => { s.tone('sine', 220, 440, 0.5, 0.4, 0, { attack: 0.2, fm: [2, 0.8] }); s.thump(120, 56, 0.2, 1, 0.3); }, { trim: -4, room: 'near' }),
          [SHOCKED.beat]: effect('skill', 0.5, (s) => { s.thump(98, 48, 0.17, 1.3); s.thump(88, 44, 0.15, 0.9, 0.19); s.grains(4, 0.16, 0.2, 2200, 4200, 0.02); }, { trim: -2, room: 'far' }),
          [SHOCKED.held]: effect('special', 1.1, (s) => { s.thump(110, 46, 0.3, 1.3); for (const [i, f] of [392, 523, 784].entries()) s.tone('sine', f, f, 0.7, 0.26, 0.08 + i * 0.07, { attack: 0.02, fm: [2, 0.6] }); }, { room: 'near' }),
        },
      },
    ],
  },
  abilities: {
    hop: [
      {},
      {
        frame: helmet(YELLOW),
        forms: { [HOPPED.bonk](r, e) { ring(r, e.x, e.y, YELLOW, 58, 0.24); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, life: 0.3, size: 0.25, tint: YELLOW, glow: true }); } r.shake = Math.min(12, r.shake + 2); } },
        formSounds: { [HOPPED.bonk]: effect('strike', 0.4, (s) => { s.knock([430, 980, 1650], 0.12, 1); s.thump(180, 70, 0.14, 0.9); s.ring(640, 0.3, 0.16, 0.01); }, { trim: 1 }) },
      },
      {
        forms: { [HOPPED.plank](r, e) { smoke(r, e.x, e.y, 9, 150); ring(r, e.x, e.y, 0xffd890, 36, 0.28); for (let i = 0; i < 4; i++) r.emit({ x: e.x + rnd(-18, 18), y: e.y + rnd(-18, 18), vy: -34, life: 0.5, size: 0.4, tint: 0x8dff9a, glow: true, drag: 0 }); } },
        formSounds: { [HOPPED.plank]: effect('skill', 0.5, (s) => { s.knock([190, 410, 780], 0.16, 0.9); s.tone('sine', 150, 260, 0.36, 0.4, 0.02, { fm: [1.02, 2.4] }); s.burst(0.24, 0.3, 'bandpass', 400, 1700, 1, 0.03, 0.1); }, { trim: 0 }) },
      },
      {
        forms: { [HOPPED.again](r, e) { ring(r, e.x, e.y + 10, WHITE, 40, 0.24); smoke(r, e.x, e.y + 8, 10, 170, 0xf0f4ff, e.a + Math.PI, 1.2); } },
        // As at the start, a fifth higher
        formSounds: { [HOPPED.again]: effect('skill', 0.42, (s) => { s.thump(225, 120, 0.1, 0.6); s.burst(0.07, 0.4, 'lowpass', 1350, 300, 0.8); s.burst(0.34, 0.42, 'bandpass', 480, 2250, 1, 0.03, 0.14); s.tone('triangle', 255, 495, 0.16, 0.2, 0.01, { attack: 0.03 }); }, { trim: 0 }) },
      },
      {
        frame(r, sim, p, v, x, y, dt) {
          helmet(YELLOW)!(r, sim, p, v, x, y, dt);
          if (p.form <= 0 || canJumpAgain(p) || p.stock[1] !== 2) return;
          // The load hangs over whoever comes down with it, its shadow is there first
          r.shadows.put(r.atlas.extra.wallShadow!, x, y + 6, 0, 1.3, 1.3, WHITE, 0.9);
          r.hud.moveTo(x, y - 90).lineTo(x, y - 58).stroke({ width: 2.5, color: 0x59627b, alpha: 0.9 });
          r.things.put(r.atlas.extra.wall0!, x, y - 38, 0.06 * Math.sin(r.time * 20), 0.72, 0.72);
        },
        units: { bricks(r, u, x, y, sim) { r.things.put(r.atlas.shadow, x, y, 0, 1.6, 1.6, 0x000000, 0.4); plain(r, u, x, y, sim); if (u.life < 1 && r.time % 0.25 < 0.12) r.glow.put(r.atlas.glow, x, y, 0, 1.1, 1.1, 0xffb070, 0.4); } },
        forms: { [HOPPED.load](r, e) { debris(r, e.x, e.y, 14, 300); ring(r, e.x, e.y, 0xffc080, 88, 0.34); smoke(r, e.x, e.y, 12, 260); r.shake = Math.min(16, r.shake + 8); } },
        formSounds: { [HOPPED.load]: effect('heavy', 1, (s) => { s.driven(2.6, 0.9, (d) => { d.thump(140, 42, 0.36, 1.3); d.burst(0.3, 0.8, 'lowpass', 1700, 130, 0.8); }); for (let i = 0; i < 5; i++) s.knock([280 - i * 14, 640, 1300], 0.08, 0.5 - i * 0.06, 0.08 + i * 0.09); s.grains(6, 0.3, 0.2, 900, 2600, 0.05); }, { room: 'near' }) },
      },
    ],
    wall: [
      {},
      {
        units: { wall: wall(2) },
        forms: { [BUILT]: renewed, [WALLED.barb](r, e) { const a = rnd(0, 6.28); sparks(r, e.x + Math.cos(a) * 26, e.y + Math.sin(a) * 26, 3, STEEL, 130, a, 0.8); } },
        formSounds: { [BUILT]: steel, [WALLED.barb]: effect('hit', 0.26, (s) => { s.grains(6, 0.18, 0.5, 2400, 5400, 0, 4, 0.02); s.burst(0.16, 0.3, 'bandpass', 3000, 4600, 3, 0.01, 0.03); }, { trim: 1, gate: 260 }) },
      },
      {
        units: { wall: wall(3) },
        forms: { [WALLED.clamp](r, e) { sparks(r, e.x, e.y, 4, 0xffc060, 140); } },
        // A beam settles
        formSounds: { [WALLED.clamp]: effect('hit', 0.6, (s) => { s.tone('triangle', 82, 70, 0.45, 0.6, 0, { attack: 0.05, fm: [3.1, 3] }); s.knock([160, 390], 0.14, 0.6, 0.1); }, { trim: 4, gate: 500 }) },
      },
      {
        units: { wall: wall(4) },
        forms: { [WALLED.hinge](r, e) { smoke(r, e.x, e.y, 3, 50); } },
        formSounds: { [WALLED.hinge]: effect('load', 0.5, (s) => { s.tone('sawtooth', 410, 640, 0.3, 0.16, 0, { attack: 0.05, fm: [1.51, 2.4] }); s.knock([240, 560], 0.1, 0.7, 0.28); }, { trim: 4, gate: 300 }) },
      },
      {
        units: { wall: wall(5) },
        forms: { [WALLED.bow](r, e) {
          const far = e.n * 2, v = 900, x = e.x + Math.cos(e.a) * 16, y = e.y - 8 + Math.sin(e.a) * 16;
          r.emit({ tex: r.atlas.extra.towerArrow!, x, y, vx: Math.cos(e.a) * v, vy: Math.sin(e.a) * v, rot: e.a, life: Math.max(0.03, (far - 16) / v), size: 1.1, drag: 0 });
        } },
        formSounds: { [WALLED.bow]: effect('swing', 0.4, (s) => { s.tone('triangle', 250, 176, 0.24, 0.6, 0, { fm: [2.02, 1.6] }); s.crack(0.35, 1900); s.burst(0.2, 0.3, 'bandpass', 1400, 3000, 1.6, 0.02, 0.04); }, { trim: 4, gate: 120 }) },
      },
    ],
    medpack: [
      {},
      {
        forms: { [PACKED.stick](r, e) {
          const far = e.n * 2, life = 0.18, a = far > 8 ? e.a : 0, v = far > 8 ? far / life : 0;
          r.emit({ tex: r.atlas.extra.medicPack!, x: e.x, y: e.y - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: 14, life, size: 1, drag: 0 });
          for (let i = 1; i < 8; i++) r.emit({ tex: r.atlas.glow, x: e.x + (Math.cos(a) * far * i) / 8, y: e.y + (Math.sin(a) * far * i) / 8 - Math.sin((i / 8) * Math.PI) * 26, life: 0.25 + i * 0.03, size: 0.22, tint: HEAL, glow: true, drag: 0 });
        } },
        formSounds: { [PACKED.stick]: effect('skill', 0.4, (s) => { s.burst(0.17, 0.5, 'bandpass', 600, 2100, 1.4, 0, 0.06); s.click(2400, 0.8, 0.18); s.click(1700, 0.7, 0.22); s.thump(220, 120, 0.07, 0.5, 0.18); }, { trim: 1 }) },
      },
      {
        forms: { [PACKED.dose](r, e) { ring(r, e.x, e.y, WHITE, 32, 0.35); r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.3, size: 1, tint: 0xd8fff0, glow: true, alpha: 0.6 }); } },
        formSounds: { [PACKED.dose]: effect('skill', 0.4, (s) => { s.tone('sine', 280, 940, 0.16, 0.6, 0, { attack: 0.02 }); s.tone('sine', 420, 1320, 0.14, 0.4, 0.11, { attack: 0.02 }); }, { trim: -2 }) },
      },
      {
        forms: { [PACKED.step](r, e) { r.dust(e.x, e.y + 12); } },
        formSounds: { [PACKED.step]: effect('load', 0.3, (s) => { for (const at of [0, 0.09, 0.18]) { s.thump(260, 150, 0.04, 0.6, at); s.click(1200, 0.25, at); } }, { trim: 1, gate: 200 }) },
      },
      {
        forms: {
          [PACKED.open](r, e) { ring(r, e.x, e.y, HEAL, 90, 0.4); smoke(r, e.x, e.y, 10, 190, 0xf0f4f0); r.light(e.x, e.y, 460, HEAL, 0.4); },
          [PACKED.breath](r, e) { ring(r, e.x, e.y, 0xb8c8ff, 90, 0.7, 0.5); for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28), d = rnd(40, 85); r.emit({ tex: r.atlas.ring, x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d, vy: -26, life: 0.9, size: 0.14, grow: 0.12, tint: 0xb8c8ff, glow: true, drag: 0 }); } },
        },
        formSounds: {
          // A zip, then cloth
          [PACKED.open]: effect('skill', 0.7, (s) => { s.grains(16, 0.3, 0.5, 1500, 5200, 0, 4, 0.015); s.burst(0.3, 0.5, 'bandpass', 900, 3800, 2, 0, 0.25); s.burst(0.24, 0.6, 'lowpass', 900, 200, 0.8, 0.32); s.thump(150, 80, 0.12, 0.6, 0.32); }, { trim: 0, room: 'near' }),
          [PACKED.breath]: effect('skill', 1.5, (s) => { s.burst(0.6, 0.5, 'bandpass', 380, 760, 1.2, 0, 0.4); s.burst(0.7, 0.45, 'bandpass', 640, 260, 1.2, 0.68, 0.1); s.tone('sine', 262, 262, 1.2, 0.14, 0, { attack: 0.4 }); s.tone('sine', 330, 330, 1.1, 0.1, 0.2, { attack: 0.4 }); }, { trim: -5 }),
        },
      },
    ],
    adrenaline: [
      {},
      {
        forms: { [RUSHED.needle](r, e) { crackle(r, e.x, e.y, e.a, e.n, YELLOW); ring(r, e.x + Math.cos(e.a) * e.n, e.y + Math.sin(e.a) * e.n, YELLOW, 34, 0.3); } },
        formSounds: { [RUSHED.needle]: effect('skill', 0.35, (s) => { s.click(2600, 0.9); s.burst(0.14, 0.4, 'bandpass', 2600, 5000, 2, 0.02, 0.02); s.tone('triangle', 440, 880, 0.18, 0.3, 0.03, { attack: 0.02 }); }, { trim: 0 }) },
      },
      {
        forms: { [RUSHED.breath](r, e) { ring(r, e.x, e.y, YELLOW, 70, 0.4); sparks(r, e.x, e.y, 18, YELLOW, 330); r.light(e.x, e.y, 360, YELLOW, 0.3); } },
        formSounds: { [RUSHED.breath]: effect('skill', 0.9, (s) => { s.burst(0.42, 0.7, 'bandpass', 420, 1900, 1.1, 0, 0.35); s.burst(0.4, 0.4, 'bandpass', 1300, 380, 1, 0.44, 0.05); s.tone('triangle', 587, 880, 0.2, 0.2, 0.4, { attack: 0.02 }); }, { trim: -1 }) },
      },
      {
        forms: { [RUSHED.back](r, e) { ring(r, e.x, e.y, WHITE, 150, 0.32, 1); ring(r, e.x, e.y, 0xffc0d8, 120, 0.5); r.light(e.x, e.y, 800, WHITE, 0.4); r.emit({ tex: r.atlas.extra.whiteHeart!, x: e.x, y: e.y - 20, vy: -50, life: 0.8, size: 2.4, drag: 2 }); sparks(r, e.x, e.y, 20, WHITE, 520); } },
        formSounds: { [RUSHED.back]: effect('special', 0.9, (s) => { s.driven(2, 0.9, (d) => { d.thump(120, 42, 0.34, 1.5); }); s.thump(104, 46, 0.24, 1, 0.22); s.burst(0.4, 0.5, 'bandpass', 700, 180, 0.9, 0.02); }, { room: 'near', trim: 0 }) },
      },
      {
        // The line of a monitor around everybody who is under its effect
        frame(r, sim, p, _v, x, y) {
          if (p.rush <= 0) return;
          const at = (r.time % 0.55) / 0.55, thud = Math.exp(-at * 7);
          for (const o of sim.players) if (o.alive && o.rush > 0 && o.team === p.team) { const ox = o === p ? x : o.x + o.ex, oy = o === p ? y : o.y + o.ey; r.hud.circle(ox, oy, 24 + 14 * at).stroke({ width: 3 * (1 - at) + 0.5, color: 0xff2a3a, alpha: 0.75 * (1 - at) }); r.glow.put(r.atlas.glow, ox, oy, 0, 0.8 + 0.3 * thud, undefined, 0xff2a3a, 0.28 * thud); }
          if (r.isOwn(p)) for (let i = 0; i < 5; i++) r.hud.rect(x - 14 + i * 6, y + 31, 4, 5).fill({ color: p.stock[1] >= (i + 1) * 5 ? 0xff2a3a : 0x3a1418, alpha: 0.9 });
        },
        forms: { [RUSHED.longer](r, e) { r.emit({ tex: r.atlas.extra.rushHeart!, x: e.x, y: e.y - 30, vy: -60, life: 0.6, size: 1.1, tint: 0xff6a6a, drag: 2 }); ring(r, e.x, e.y, 0xff2a3a, 50, 0.3); } },
        // A monitor, each time a little higher
        formSounds: { [RUSHED.longer]: effect('skill', 0.3, (s, n) => { s.tone('sine', 988 * (1 + n * 0.06), 988 * (1 + n * 0.06), 0.13, 0.6, 0, { attack: 0.004 }); s.tone('sine', 1976, 1976, 0.08, 0.15, 0, { attack: 0.004 }); }, { trim: -2, gate: 120 }) },
      },
    ],
  },
  zones: {
    spikes: trap,
    nail(r, z) { const fade = Math.min(1, z.life * 2); r.things.put(r.atlas.extra.nailHead!, z.x, z.y, 0, 1.25, 1.25, WHITE, fade); if (r.time % 1.4 < 0.12) r.glow.put(r.atlas.glow, z.x - 2, z.y - 2, 0, 0.35, 0.35, WHITE, 0.9 * fade); },
    plank(r, z) { const fade = z.life > 3 || r.time % 0.3 < 0.2 ? 1 : 0.45, k = 1 + 0.05 * Math.sin(r.time * 5); r.shadows.put(r.atlas.shadow, z.x + 3, z.y + 5, 0, 1, 0.6); r.things.put(r.atlas.extra.hammerPlank!, z.x, z.y, -0.4, k, k, WHITE, fade); r.glow.put(r.atlas.glow, z.x, z.y, 0, 0.8, undefined, GOLD, 0.35 * fade); r.hud.circle(z.x, z.y, z.r + 8).stroke({ width: 2, color: GOLD, alpha: 0.5 * fade }); },
    heart,
    tent,
    medpack: pack,
  },
};
