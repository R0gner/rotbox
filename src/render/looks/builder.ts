import { vary } from '../../synth';
import { effect } from '../../voices';
import { TILE, wallSpot } from '../../sim/map';
import { WALL, builtShare, unit, ZONES, type ZoneDef } from '../../sim/content';
import { plan } from '../../sim/kits/builder';
import { PLAYER_RADIUS, heldSlot } from '../../sim/sim';
import { circle, eyes, face, rr, shade, type Ctx } from '../draw';
import { memory } from '../memory';
import type { Renderer } from '../renderer';
import type { Look } from './types';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const OUTLINE = '#1c130e';

const BRICK_COLORS = ['#b8623f', '#a9543a', '#c06d46', '#9e4e37'], BRICK_TINTS = [0xc86c46, 0xb95d40, 0xd0784e, 0xae563c];
/** The bricks of a block, row after row from the far edge: x, y and width */
const BRICKS = [0, 1, 2, 3].flatMap((row) => {
  const cuts = row % 2 ? [-23.5, -12, 11, 23.5] : [-23.5, 0, 23.5];
  return cuts.slice(1).map((to, i) => ({ row, i, x: cuts[i]! + 0.8, y: -23 + row * 11.6, w: to - cuts[i]! - 1.6 }));
});

/** An empty building site: a bed of mortar in a frame of boards, with posts at the corners */
function site(g: Ctx): void {
  rr(g, -25, -25, 50, 50, 2, '#3b332c', '#c98f4a', 3);
  rr(g, -22, -22, 44, 44, 1, '#8b8175', '', 0);
  g.strokeStyle = 'rgba(50,40,32,.55)'; g.lineWidth = 1.4;
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-21, i * 9); g.lineTo(21, i * 9); g.stroke(); }
  for (const cx of [-22.5, 22.5]) for (const cy of [-22.5, 22.5]) { rr(g, cx - 3.5, cy - 3.5, 7, 7, 1.5, '#ffb020', OUTLINE, 1.2); rr(g, cx - 3, cy - 1, 6, 2, 0, OUTLINE, '', 0); }
}
/** Length of the brick in the texture. It is stretched and coloured for every place. */
const LAID = 22;

/**
 * One block of wall from above, filling its tile so that neighbours join into a line. stage 0 = whole,
 * 1 = cracked, 2 = bricks missing, 3 = about to fall.
 */
function block(g: Ctx, stage: number): void {
  rr(g, -25, -25, 50, 50, 3, '#5a5048', OUTLINE, 1.6);
  // Which bricks are gone in the later stages
  const gone = stage < 2 ? [] : stage === 2 ? ['0:1', '3:0'] : ['0:1', '3:0', '1:1', '2:2', '3:1', '0:0'];
  for (const { row, i, x, y, w } of BRICKS) {
    if (gone.includes(`${row}:${i}`)) { rr(g, x, y, w, 10, 2, '#2b221d', '', 0); rr(g, x + 2, y + 5, w * 0.4, 3.5, 1, '#6f4434', '', 0); continue; }
    rr(g, x, y, w, 10, 1.6, BRICK_COLORS[(row * 3 + i) % 4]!, OUTLINE, 0.8);
    rr(g, x + 1, y + 1, w - 2, 2.4, 1, 'rgba(255,214,170,.28)', '', 0);
  }
  if (!stage) return;
  g.strokeStyle = '#120b08'; g.lineCap = 'round';
  const crack = (width: number, ...points: number[]) => {
    g.lineWidth = width; g.beginPath(); g.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
    g.stroke();
  };
  crack(2, -24, -8, -12, -3, -8, 5, 1, 9, 4, 18);
  if (stage > 1) { crack(2.4, 24, -16, 13, -9, 10, 2, -2, 6); crack(1.6, 1, 9, 12, 14, 16, 24); }
  if (stage > 2) { crack(3, -3, -25, 1, -13, -6, -6, -3, 2); crack(2.4, -25, 14, -15, 11, -7, 19, -9, 25); g.fillStyle = 'rgba(20,10,6,.28)'; g.fillRect(-24, -24, 48, 48); }
}

/** 0 to 3 by the health that is left */
export const stageOf = (left: number) => (left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3);

/** Bits of brick and mortar dust */
export function debris(r: Renderer, x: number, y: number, bricks: number, speed: number): void {
  const A = r.atlas;
  for (let i = 0; i < bricks; i++) {
    const a = rnd(0, 7), v = rnd(0.3, 1) * speed;
    r.emit({ tex: A.extra.brick!, x: x + rnd(-14, 14), y: y + rnd(-14, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: rnd(0, 7), vr: rnd(-9, 9), life: rnd(0.45, 0.9), size: rnd(0.6, 1.2), drag: 5 });
  }
  for (let i = 0; i < bricks / 2; i++) r.emit({ tex: A.smoke, x: x + rnd(-18, 18), y: y + rnd(-18, 18), vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.4, 0.8), size: rnd(0.5, 0.9), grow: 1, tint: 0xb8a08a, alpha: 0.6 });
}

/** A round spike trap: chains on the ground, every spike that has been used up is broken off */
export function spikes(r: Renderer, z: { x: number; y: number; r: number; life: number }): void {
  const A = r.atlas, d: ZoneDef = ZONES.spikes, fade = Math.min(1, z.life * 2), count = 19;
  const whole = Math.ceil((z.life / d.life) * count);
  r.shadows.put(A.extra.trapPlate!, z.x, z.y, z.x % 6, z.r / 55, z.r / 55, 0xffffff, fade * 0.95);
  for (let i = 0; i < count; i++) {
    // The middle one and two rings
    const ring = i === 0 ? 0 : i < 7 ? 1 : 2, n = ring === 1 ? 6 : 12, a = ((i - (ring === 1 ? 1 : 7)) / n) * Math.PI * 2 + z.x;
    const dist = ring * z.r * 0.4;
    r.things.put(i < whole ? A.extra.spike! : A.extra.stub!, z.x + Math.cos(a) * dist, z.y + Math.sin(a) * dist, 0, 1.25, 1.25, 0xffffff, fade);
  }
  if (Math.random() < 0.06) r.glow.put(A.glow, z.x + rnd(-z.r, z.r) * 0.6, z.y + rnd(-z.r, z.r) * 0.6, 0, 0.18, 0.18, 0xffffff, 0.9 * fade);
}

/** Building sites seen in the last frames by their number, for the moment one of them is finished */
const sites = memory<true>();

/** Dust in a circle and a thump of the camera: somebody heavy comes down */
export function landing(r: Renderer, x: number, y: number): void {
  const A = r.atlas;
  r.emit({ tex: A.ring, x, y: y + 6, life: 0.24, size: 0.35, grow: 4, tint: 0xd8c4a4, alpha: 0.8 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd(-0.15, 0.15), v = rnd(90, 190);
    r.emit({ tex: A.smoke, x: x + Math.cos(a) * 24, y: y + 6 + Math.sin(a) * 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, vr: rnd(-2, 2), life: rnd(0.3, 0.55), size: rnd(0.16, 0.3), grow: 0.9, drag: 4, tint: i % 3 ? 0xb8a58a : 0xe0d4c0, alpha: 0.55 });
  }
  r.shake = Math.min(12, r.shake + 2.5);
}

export const builder: Look = {
  // Orange vest with reflecting stripes and a white hard hat
  character: { build: [16, 16, 0], head: (g) => {
    for (const s of [-1, 1]) {
      rr(g, -9, s * 11 - 5, 16, 10, 3.5, '#ff7a1a', OUTLINE, 1.2);
      rr(g, -3, s * 11 - 4.4, 3, 8.8, 0.8, '#e8f4ff', '', 0);
    }
    rr(g, -12, -9, 7, 18, 2.5, '#ff7a1a', OUTLINE, 1.2); rr(g, -10, -8, 2.6, 16, 0.8, '#e8f4ff', '', 0);
    face(g); eyes(g);
    // Brim to the front, a ridge along the middle
    rr(g, 0, -9.4, 10, 18.8, 6, '#dfe3e8', OUTLINE, 1.3);
    circle(g, -0.8, 0, 9.4, shade(g, 13, '#ffffff', '#b9c2cc'), 1.5);
    rr(g, -9.4, -2, 17, 4, 2, '#ffffff', 'rgba(40,50,60,.5)', 0.8);
    circle(g, 5.5, 0, 1.8, '#ff7a1a', 0.7);
  } },
  weapons: {
    // Claw hammer with a long handle
    hammer: (g) => {
      rr(g, -4, -2, 40, 4, 1.6, '#b9824a'); rr(g, -4, -2.4, 13, 4.8, 1.6, '#2b2f36');
      g.beginPath(); g.moveTo(34, 4); g.quadraticCurveTo(34, 12, 27, 14); g.quadraticCurveTo(39, 15, 41, 4); g.closePath();
      g.fillStyle = '#8d98a8'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUTLINE; g.stroke();
      rr(g, 33, -6, 8, 11, 1.4, '#8d98a8'); rr(g, 32, -11.5, 10, 6, 1.2, '#c3ccd8');
    },
    // Never in the hand, only in pictures: a plate with a row of spikes
    trap: (g) => {
      rr(g, -4, 5, 62, 8, 3, '#6b4a34', OUTLINE, 1.4);
      for (const [x, h] of [[4, 14], [16, 17], [28, 21], [40, 17], [52, 14]] as const) {
        g.beginPath(); g.moveTo(x - 6, 6); g.lineTo(x, 6 - h); g.lineTo(x + 6, 6); g.closePath(); g.fillStyle = '#dfe6f0'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = OUTLINE; g.stroke();
        g.beginPath(); g.moveTo(x, 6 - h); g.lineTo(x + 6, 6); g.lineTo(x + 1, 6); g.closePath(); g.fillStyle = '#8d98a8'; g.fill();
      }
    },
  },
  textures: {
    wall0: [52, 52, (g) => block(g, 0)],
    wall1: [52, 52, (g) => block(g, 1)],
    wall2: [52, 52, (g) => block(g, 2)],
    wall3: [52, 52, (g) => block(g, 3)],
    site: [54, 54, site],
    laid: [26, 16, (g) => { rr(g, -LAID / 2 + 1, -4, LAID, 10, 1.6, 'rgba(0,0,0,.35)', '', 0); rr(g, -LAID / 2, -5.5, LAID, 10, 1.6, '#ffffff', OUTLINE, 0.9); rr(g, -LAID / 2 + 1, 1.5, LAID - 2, 2.2, 1, 'rgba(60,20,10,.25)', '', 0); }],
    wallShadow: [52, 52, (g) => rr(g, -25, -25, 50, 50, 5, 'rgba(0,0,0,.4)', '', 0)],
    brick: [14, 10, (g) => rr(g, -5.5, -3, 11, 6, 1, '#b05a3c', OUTLINE, 1)],
    spike: [16, 16, (g) => {
      circle(g, 0, 1, 5.5, '#3a3430');
      g.beginPath(); g.moveTo(-4, 3); g.lineTo(0, -7); g.lineTo(4, 3); g.closePath(); g.fillStyle = '#dfe6f0'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#14181d'; g.stroke();
      g.beginPath(); g.moveTo(0, -7); g.lineTo(4, 3); g.lineTo(0, 3); g.closePath(); g.fillStyle = '#8d98a8'; g.fill();
    }],
    stub: [16, 16, (g) => { circle(g, 0, 1, 4.6, '#3a3430'); g.beginPath(); g.moveTo(-3, 2); g.lineTo(-1, -1); g.lineTo(1, 1); g.lineTo(3, -0.5); g.lineTo(3, 2); g.closePath(); g.fillStyle = '#7d6a5a'; g.fill(); }],
    trapPlate: [116, 116, (g) => {
      circle(g, 0, 0, 54, 'rgba(70,48,30,.5)');
      g.strokeStyle = '#a89c8c'; g.lineWidth = 3.5; g.setLineDash([7, 4]); g.beginPath(); g.arc(0, 0, 53, 0, 7); g.stroke();
      g.setLineDash([]); g.strokeStyle = 'rgba(30,20,12,.6)'; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * 1.047) * 52, Math.sin(i * 1.047) * 52); g.stroke(); }
    }],
  },
  strikes: {
    // A clang: sparks in a star and a small ring, no blood on the blade
    hammer(r, _p, marks) {
      for (const m of marks) {
        r.emit({ tex: r.atlas.ring, x: m.x, y: m.y, life: 0.14, size: 0.1, grow: 2.6, tint: 0xffd9a0, glow: true });
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + rnd(-0.3, 0.3), v = rnd(140, 260); r.emit({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.12, 0.24), size: rnd(0.25, 0.45), tint: i % 2 ? 0xffb347 : 0xfff1c4, glow: true, drag: 6 }); }
      }
    },
  },
  units: {
    // Brick by brick, from the near edge to the far one, with a bar that shows how far it is
    site(r, u, x, y) {
      const A = r.atlas, k = builtShare(u), half = TILE / 2, laid = Math.min(BRICKS.length, Math.floor(k * (BRICKS.length + 0.5)));
      // Less health than its progress would give it: somebody has been at it
      const hurt = u.hp / u.max < (WALL.begun + (1 - WALL.begun) * k) * 0.75;
      sites(r).set(u.id, true);
      r.shadows.put(A.extra.wallShadow!, x + 5 * k, y + 7 * k, 0, 1, 1, 0xffffff, 0.35 + 0.5 * k);
      r.things.put(A.extra.site!, x, y, 0, 1, 1, hurt ? 0xffa090 : 0xffffff);
      const put = (n: number, up: number, alpha: number) => {
        const { row, i, x: bx, y: by, w } = BRICKS[BRICKS.length - 1 - n]!;
        r.things.put(A.extra.laid!, x + bx + w / 2, y + by + 5 - up, 0, (w / LAID) * (1 + up / 40), 1 + up / 40, hurt ? 0xff7a5a : BRICK_TINTS[(row * 3 + i) % 4]!, alpha);
      };
      for (let n = 0; n < laid; n++) put(n, 0, 1);
      const next = BRICKS[BRICKS.length - 1 - laid];
      // The brick that is just being laid comes down from above
      if (k > 0.01 && next) {
        const at = (k * (BRICKS.length + 0.5)) % 1;
        put(laid, (1 - at) ** 2 * 16, Math.min(1, at * 4));
        if (Math.random() < 0.18) r.emit({ tex: A.smoke, x: x + next.x + rnd(0, next.w), y: y + next.y + 8, vx: rnd(-22, 22), vy: rnd(-22, 4), life: 0.45, size: 0.16, grow: 0.6, tint: 0xd8c8b0, alpha: 0.6 });
      }
      r.hud.rect(x - 21, y - half - 11, 42, 8).fill({ color: 0x120c08, alpha: 0.85 });
      if (k > 0) r.hud.rect(x - 19, y - half - 9, 38 * k, 4).fill(hurt ? 0xff5a3a : 0xffc040);
    },
    wall(r, u, x, y) {
      const A = r.atlas, stage = stageOf(u.hp / u.max), half = unit(u.kind).block!;
      if (sites(r).delete(u.id)) {
        debris(r, x, y, 8, 120);
        r.emit({ tex: A.ring, x, y, life: 0.3, size: 0.5, grow: 5, tint: 0xffd890, glow: true });
        r.shake = Math.min(12, r.shake + 1.5);
      }
      r.shadows.put(A.extra.wallShadow!, x + 6, y + 8, 0, 1, 1, 0xffffff, 0.9);
      // Cracks look different on every tile
      const flip = (Math.floor(x / TILE) + Math.floor(y / TILE) * 3) % 2 ? -1 : 1;
      r.things.put(A.extra[`wall${stage}`]!, x, y, 0, flip, 1);
      if (stage === 3 && Math.random() < 0.05) r.emit({ tex: A.extra.brick!, x: x + rnd(-half, half), y: y + rnd(-half, half), vx: rnd(-20, 20), vy: rnd(5, 45), vr: rnd(-6, 6), life: 0.5, size: 0.45 });
    },
  },
  broken: {
    wall(r, e) {
      debris(r, e.x, e.y, 16, 260);
      r.stamp(r.atlas.extra.brick!, e.x - 9, e.y + 5, 0.6, 1.1, 0x8a6a5a, 0.8);
      r.stamp(r.atlas.extra.brick!, e.x + 11, e.y - 7, 2.2, 0.9, 0x8a6a5a, 0.8);
      r.stamp(r.atlas.extra.brick!, e.x + 3, e.y + 14, 4, 0.8, 0x8a6a5a, 0.8);
      r.shake = Math.min(14, r.shake + 4);
    },
  },
  brokenSounds: {
    // A heap of bricks coming down
    wall: effect('special', 1.1, (s) => {
      s.driven(2.5, 0.85, (d) => { d.burst(0.4, 0.9, 'lowpass', 1500, 110, 0.8); d.thump(135, 52, 0.3, 0.9); });
      for (let i = 0; i < 7; i++) s.knock([260 - i * 12, 610, 1250], 0.08, 0.5 - i * 0.05, 0.05 + i * 0.085 * vary(0.2));
      s.grains(12, 0.8, 0.14, 500, 2200, 0.1);
    }, { room: 'near', gate: 60, trim: -2 }),
  },
  zones: { spikes },
  abilities: {
    wall(r, _, p) {
      const s = wallSpot(p.x, p.y, p.face, PLAYER_RADIUS);
      debris(r, s.x, s.y, 5, 130);
      r.shake = Math.min(12, r.shake + 2);
    },
    hop(r, e, p) {
      for (let i = 0; i < 8; i++) r.emit({ tex: r.atlas.smoke, x: e.x + rnd(-8, 8), y: e.y + rnd(0, 10), vx: -Math.cos(p.dashA) * rnd(30, 120) + rnd(-30, 30), vy: -Math.sin(p.dashA) * rnd(30, 120) + rnd(-30, 30), life: rnd(0.25, 0.45), size: rnd(0.25, 0.45), grow: 0.9, tint: 0xc8b698, alpha: 0.7 });
    },
  },
  events(r, sim, e) {
    if (e.t === 'touchdown') { const p = sim.players[e.player]; if (p) landing(r, p.x, p.y); }
    if (e.t !== 'tool' || e.weapon !== 'trap') return;
    const A = r.atlas;
    r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.3, size: 0.4, grow: 6, tint: 0xdfe6f0, glow: true });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; r.emit({ x: e.x + Math.cos(a) * 25, y: e.y + Math.sin(a) * 25, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, life: 0.22, size: 0.45, tint: 0xdfe6f0, glow: true }); }
  },
  weaponSounds: {
    // A spring is pulled tight, teeth of metal lock
    trap: { shot: effect('skill', 0.55, (s) => {
      s.tone('triangle', 180, 620, 0.1, 0.3, 0, { attack: 0.01, fm: [2.1, 0.8] }); s.click(1700, 0.8, 0.1); s.crack(0.25, 2400, 0.1);
      s.ring(980, 0.42, 0.24, 0.1); s.ring(1310, 0.3, 0.12, 0.115); s.thump(170, 90, 0.1, 0.5, 0.1);
    }) },
    // A carpenter's hammer: a short bright tock on something soft
    hammer: {
      swing: effect('swing', 0.2, (s) => s.burst(0.19, 0.5, 'bandpass', 380, 1250, 1.6, 0, 0.07)),
      strike: effect('strike', 0.28, (s) => {
        s.knock([690, 1480, 2350], 0.06, 0.5); s.ring(1320, 0.14, 0.09);
        s.driven(2.2, 0.75, (d) => { d.thump(200, 74, 0.13, 1); d.burst(0.05, 0.5, 'lowpass', 1600, 260, 0.8); });
        s.squelch(0.14, 0.35, 720, 0.025);
      }, { room: 'near' }),
    },
  },
  sounds: {
    // A heavy stone set down
    wall: effect('skill', 0.34, (s) => { s.thump(160, 68, 0.16, 0.9); s.knock([240, 580, 1200], 0.09, 0.6); s.burst(0.2, 0.2, 'bandpass', 900, 500, 0.8, 0.02, 0.02); s.knock([310, 720], 0.05, 0.3, 0.09); }, { trim: -2 }),
    // Rope and leather, a push off the ground and cloth in the wind. The landing is an event of its own.
    hop: effect('skill', 0.42, (s) => {
      s.thump(150, 80, 0.1, 0.6); s.burst(0.07, 0.4, 'lowpass', 900, 200, 0.8);
      s.burst(0.34, 0.42, 'bandpass', 320, 1500, 1, 0.03, 0.14); s.tone('triangle', 170, 330, 0.16, 0.16, 0.01, { attack: 0.03 });
    }, { trim: -1 }),
  },
  // Where the wall goes when the key is let go. Red: something is in the way there.
  every(r, sim, p) {
    if (p.windup <= 0 || p.abilities[heldSlot(p)]?.id !== 'wall') return;
    const s = plan(sim, p), color = s.ok ? 0x7dffa0 : 0xff5a4a;
    r.fxBatch.put(r.atlas.extra.wall1!, s.x, s.y, 0, 1, 1, color, 0.45 + 0.1 * Math.sin(r.time * 7));
    r.hud.rect(s.x - TILE / 2 + 1, s.y - TILE / 2 + 1, TILE - 2, TILE - 2).stroke({ width: 2, color, alpha: 0.9 });
    if (s.ok) return;
    // Crossed out, because red alone is hard to see on bricks
    const c = 11;
    r.hud.moveTo(s.x - c, s.y - c).lineTo(s.x + c, s.y + c).moveTo(s.x + c, s.y - c).lineTo(s.x - c, s.y + c).stroke({ width: 5, color, alpha: 0.95 });
  },
  // Sparkles on what is just repairing itself close by
  frame(r, sim, p) {
    if (Math.random() > 0.12) return;
    const near = sim.units.filter((u) => u.owner === p.id && u.hp < u.max && unit(u.kind).solid && Math.hypot(u.x - p.x, u.y - p.y) < 120);
    const u = near[Math.floor(Math.random() * near.length)];
    if (u) r.emit({ x: u.x + rnd(-18, 18), y: u.y + rnd(-18, 18), vx: 0, vy: -28, life: 0.55, size: 0.38, tint: 0x8dff9a, glow: true, drag: 0 });
  },
};
