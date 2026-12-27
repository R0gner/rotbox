import { byTier, BASH, SHIELD, ZOMBIES, type WeaponId } from '../../sim/content';
import { rungOf } from '../../sim/rung';
import { LOW_GUARD, bashing, raised, shieldOf, thrown } from '../../sim/kits/shield';
import type { BlockKind, Player } from '../../sim/sim';
import { PLATE } from '../../synth';
import { effect, type Effect } from '../../voices';
import { t } from '../../i18n';
import { looksOf, weaponPicture } from '../levels';
import { rampart } from '../levels/shields';
import { S, circle, plate, rr, shade, type Ctx } from '../draw';
import { LAYER } from '../figure';
import { createGuard, stepGuard, type Guard } from '../guard';
import type { Renderer } from '../renderer';
import type { Look } from './types';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const STEEL = 0x9fd4ff, GOLD = 0xffd45a;

/** Where the shield of each player is. Only for the display. */
const guards = new WeakMap<Player, Guard>();
const guardOf = (p: Player): Guard => guards.get(p) ?? guards.set(p, createGuard()).get(p)!;

function helmet(g: Ctx): void {
  circle(g, 1, 0, 10.5, shade(g, 14, '#eef3fa', '#636d7e'), 1.8);
  rr(g, 5.5, -7.5, 3, 15, 1.2, '#10131b', '', 0); // visor slit
  rr(g, 8, -1.4, 4, 2.8, 1, '#c9d2de', undefined, 0.9);
  // A red crest from the brow far down the back
  g.beginPath();
  g.moveTo(6, -2.2);
  g.quadraticCurveTo(-6, -7, -19, -5.5);
  g.quadraticCurveTo(-14, -2, -21, 0);
  g.quadraticCurveTo(-14, 2, -19, 5.5);
  g.quadraticCurveTo(-6, 7, 6, 2.2);
  g.closePath();
  g.fillStyle = '#e0362c'; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(8,8,12,.9)'; g.stroke();
  rr(g, -12, -0.8, 15, 1.6, 0.8, '#ff8a6a', '', 0);
}

/** Burst of sparks on the side the shield is on */
function sparks(r: Renderer, x: number, y: number, a: number, n: number, tint: number): void {
  for (let i = 0; i < n; i++) {
    const d = a + rand(-1.1, 1.1), v = rand(90, 340);
    r.emit({ tex: r.atlas.glow, x: x + Math.cos(a) * 24, y: y + Math.sin(a) * 24, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rand(0.12, 0.3), size: rand(0.14, 0.34), tint, glow: true, drag: 6 });
  }
}

export const knight: Look = {
  character: { build: [17, 18, 0], head: helmet },
  weapons: {
    // A long straight blade with a groove, it reaches as far as it hits
    sword: (g) => {
      rr(g, -6, -1.6, 10, 3.2, 1.2, '#5b3a22'); circle(g, -7, 0, 2.3, '#d7b04a', 0.9); rr(g, 4, -7, 3.4, 14, 1, '#d7b04a');
      g.beginPath(); g.moveTo(7, -2.9); g.lineTo(56, -2.2); g.lineTo(64, 0); g.lineTo(56, 2.2); g.lineTo(7, 2.9); g.closePath();
      g.fillStyle = '#dbe4ef'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke();
      rr(g, 9, -0.6, 40, 1.2, 0.5, '#8d9bb0', '', 0);
    },
    buckler: (g) => { plate(g, 10, 6, '#96602f', '#c9d2de'); circle(g, 5, 0, 3.2, '#dfe6f0', 1.2); },
    kite: (g) => { plate(g, 13.5, 7, '#2f5fd0', '#ffd45a'); rr(g, 3.5, -2, 4, 4, 1, '#ffd45a', '', 0); rr(g, 1.5, -7, 3, 14, 1, '#ffd45a', '', 0); },
    spiked: (g) => {
      for (const y of [-9, -3, 3, 9]) { g.beginPath(); g.moveTo(4, y - 2.6); g.lineTo(16, y); g.lineTo(4, y + 2.6); g.closePath(); g.fillStyle = '#eef3fa'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#08080c'; g.stroke(); }
      plate(g, 13, 6, '#7c8598', '#e0483c');
    },
    tower: (g) => { plate(g, 14, 8, '#a9b6cb', '#f2f6fc'); rr(g, 4, -10, 3.4, 20, 1, '#c33a35', '', 0); rr(g, 2.5, -1.7, 7, 3.4, 1, '#c33a35', '', 0); },
  },

  frame(r, sim, p, v, x, y, dt) {
    const shield = shieldOf(p);
    if (!shield) return;
    const guard = guardOf(p), broken = p.guard < 0, up = raised(p);
    stepGuard(guard, shield.id, { raised: up, bashing: bashing(p), broken }, dt);
    // The left hand belongs to the shield. While that is broken, it goes back to where the weapon has it.
    v.hands[2] += (guard.hx - v.hands[2]) * guard.held;
    v.hands[3] += (guard.hy - v.hands[3]) * guard.held;
    v.body.rotation += guard.twist;
    v.body.position.x += guard.lean;
    v.head.position.x += guard.lean * 0.8;
    // No claws on a hand that holds a shield
    if (p.weapons[p.active].id === 'claws') { v.extra.visible = false; v.arms[1][2].visible = true; }
    const arc = shield.def.arc!;
    if (guard.held > 0) {
      v.off.texture = weaponPicture(r.atlas, shield.id, rungOf(shield));
      v.off.visible = v.head.visible && !thrown(p);
      // On top of everything, so that it is always seen
      v.off.zIndex = LAYER.shield;
      v.off.position.set(guard.x, guard.y);
      v.off.rotation = guard.a;
      v.off.scale.set(guard.size / S, (guard.size * (1 + (arc - 2) * 0.25 * guard.up)) / S);
    }
    looksOf(shield.id, rungOf(shield)).frame?.(r, sim, p, v, x, y, dt);
    const g = r.hud;
    const see = p.vanish > 0 ? 0.25 : 1;
    if (broken) {
      // The pieces of the ring come back one by one until the shield is there again
      const done = 1 + p.guard / SHIELD.broken;
      for (let i = 0; i < 6; i++) {
        const a = p.face - arc / 2 + (i / 6) * arc;
        g.moveTo(x + Math.cos(a) * 34, y + Math.sin(a) * 34).arc(x, y, 34, a, a + arc / 6 - 0.12).stroke({ width: 3, color: i < done * 6 ? 0x9aa3b2 : 0x55303a, alpha: 0.75 * see });
      }
      return;
    }
    const share = Math.min(1, p.guard / shield.max), color = share < LOW_GUARD ? 0xff6a40 : STEEL;
    if (!up && share >= 0.999) return;
    // What is left: a bow at the front that gets shorter from both ends
    const span = up ? arc : 1.6, radius = 41, from = p.face - span / 2;
    g.moveTo(x + Math.cos(from) * radius, y + Math.sin(from) * radius).arc(x, y, radius, from, from + span).stroke({ width: 5, color: 0x000000, alpha: (up ? 0.45 : 0.25) * see });
    const half = (span * share) / 2, a0 = p.face - half;
    if (share > 0) g.moveTo(x + Math.cos(a0) * radius, y + Math.sin(a0) * radius).arc(x, y, radius, a0, p.face + half).stroke({ width: up ? 4 : 2.5, color, alpha: (up ? 1 : 0.6) * see });
    // Grey outside of it while it cannot refill yet: whoever wants it back has to get away first
    if (!up && p.worn > 0) g.moveTo(x + Math.cos(from) * (radius + 5), y + Math.sin(from) * (radius + 5)).arc(x, y, radius + 5, from, from + span * Math.min(1, p.worn / SHIELD.rest)).stroke({ width: 1.5, color: 0x9aa3b2, alpha: 0.8 * see });
    // Bright while a hit would be blocked perfectly
    if (p.raise > 0 && p.raise <= SHIELD.perfect) r.glow.put(r.atlas.glow, x + Math.cos(p.face) * 20, y + Math.sin(p.face) * 20, 0, 0.8, 0.8, 0xffffff, 0.8 * see);
    if (p.dash > 0 && p.abilities[0].id === 'bash')
      for (const d of [28, 44]) r.glow.put(r.atlas.ring, x + Math.cos(p.face) * d, y + Math.sin(p.face) * d, p.face, 0.3, 0.75, 0xe8f4ff, d < 40 ? 0.8 : 0.4);
  },

  strikes: {
    // Steel through armour: one heavy cut and a spray of sparks along the way of the blade
    sword(r, p, marks) {
      for (const m of marks) {
        const a = Math.atan2(m.y - p.y, m.x - p.x) - Math.PI / 2;
        r.emit({ tex: r.atlas.cut, x: m.x, y: m.y, rot: a + rand(-0.12, 0.12), life: 0.14, size: 0.62, grow: 1.6, tint: 0xfff0c8, glow: true });
        for (let i = 0; i < 5; i++) { const d = a + rand(-0.35, 0.35), v = rand(150, 380); r.emit({ x: m.x, y: m.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rand(0.1, 0.22), size: rand(0.2, 0.4), tint: GOLD, glow: true, drag: 5 }); }
      }
    },
  },

  blocked(r, p, how) {
    guardOf(p).hit = 0;
    const id = shieldOf(p)?.id as WeaponId | undefined;
    if (how === 0) {
      sparks(r, p.x, p.y, p.face, 7, id === 'spiked' ? 0xff7a5a : 0xffe2a0);
      r.shake = Math.min(9, r.shake + 2);
      return;
    }
    if (how === 1) {
      sparks(r, p.x, p.y, p.face, 18, 0xffffff);
      r.emit({ tex: r.atlas.ring, x: p.x + Math.cos(p.face) * 24, y: p.y + Math.sin(p.face) * 24, life: 0.25, size: 0.25, grow: 6, tint: 0xffffff, glow: true });
      r.light(p.x, p.y, 420, 0xcfe8ff, 0.25);
      r.label(t.hud.perfect, p.x, p.y - 20, 0xffffff, 19);
      r.shake = Math.min(12, r.shake + 4);
      return;
    }
    if (how === 3) {
      // The pieces fly back to the arm and close with a flash
      for (let i = 0; i < 12; i++) { const a = p.face + rand(-1.2, 1.2), d = rand(50, 80); r.emit({ tex: r.atlas.glow, x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 3, vy: -Math.sin(a) * d * 3, life: 0.2, size: rand(0.16, 0.3), tint: STEEL, glow: true, drag: 0 }); }
      r.emit({ tex: r.atlas.ring, x: p.x + Math.cos(p.face) * 20, y: p.y + Math.sin(p.face) * 20, life: 0.3, size: 0.25, grow: 4, tint: STEEL, glow: true });
      r.light(p.x, p.y, 320, 0xbfdcff, 0.2);
      r.label(t.hud.shieldBack, p.x, p.y - 24, STEEL, 17);
      return;
    }
    for (let i = 0; i < 22; i++) {
      const a = rand(0, 6.28), v = rand(70, 300);
      r.emit({ tex: r.atlas.gib[i % 3]!, x: p.x + Math.cos(p.face) * 18, y: p.y + Math.sin(p.face) * 18, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rand(-18, 18), life: rand(0.4, 0.8), size: rand(0.45, 0.8), tint: i % 3 ? 0xb8c2d2 : 0x8a5a30, drag: 4, stain: true });
    }
    r.emit({ tex: r.atlas.ring, x: p.x, y: p.y, life: 0.35, size: 0.4, grow: 5, tint: 0xff6a40, glow: true });
    r.light(p.x, p.y, 500, 0xff8a50, 0.3);
    r.label(t.hud.shieldBroken, p.x, p.y - 24, 0xff8a60, 20);
    r.shake = Math.min(18, r.shake + 9);
  },

  units: { rampart },
  zones: {
    // The challenge: a red banner on the ground around the knight, and a mark over everybody who took it up
    challenge(r, z, sim) {
      const p = sim.players[z.owner]!, fade = Math.min(1, z.life * 2), beat = 0.5 + 0.5 * Math.sin(r.time * 9);
      r.glow.put(r.atlas.ring, p.x, p.y, 0, 0.72 + beat * 0.12, 0.72 + beat * 0.12, GOLD, 0.85 * fade);
      r.glow.put(r.atlas.glow, p.x, p.y, 0, 1.3, 1.3, 0xff4a20, (0.25 + 0.15 * beat) * fade);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 + r.time * 0.35;
        r.glow.put(r.atlas.dot, p.x + Math.cos(a) * z.r, p.y + Math.sin(a) * z.r, a, 1.3, 0.7, 0xff5a30, 0.45 * fade);
      }
      let marks = 0;
      for (let i = 0; i < sim.zn && marks < 90; i++) {
        if (sim.zrise[i]! > 0 || Math.hypot(sim.zx[i]! - p.x, sim.zy[i]! - p.y) > z.r) continue;
        const top = sim.zy[i]! - ZOMBIES[sim.ztype[i]!]!.radius - 9 - beat * 3;
        marks++;
        r.glow.put(r.atlas.glow, sim.zx[i]!, top, 0, 0.13, 0.3, 0xff3a20, fade);
        r.glow.put(r.atlas.glow, sim.zx[i]!, top + 9, 0, 0.14, 0.14, 0xff3a20, fade);
      }
    },
  },

  abilities: {
    bash(r, e, p) {
      const cx = Math.cos(p.face), cy = Math.sin(p.face), reach = byTier(BASH.seconds, BASH.perTier, p.abilities[0].tier) * 820;
      for (let i = 0; i < 14; i++) r.emit({ tex: r.atlas.smoke, x: e.x + rand(-10, 10) + cx * rand(0, reach), y: e.y + rand(-10, 10) + cy * rand(0, reach), vx: -cy * rand(-90, 90), vy: cx * rand(-90, 90), life: rand(0.3, 0.55), size: rand(0.45, 0.7), grow: 1, alpha: 0.55, tint: 0xcfd6e2 });
      r.emit({ tex: r.atlas.ring, x: e.x + cx * reach, y: e.y + cy * reach, life: 0.28, size: 0.5, grow: 5, tint: 0xdcecff, glow: true });
      sparks(r, e.x + cx * reach * 0.7, e.y + cy * reach * 0.7, p.face, 14, 0xfff0c0);
      r.light(e.x, e.y, 360, 0xbfdcff, 0.2);
      r.shake = Math.min(14, r.shake + 6);
    },
    taunt(r, e) {
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.55, size: 0.4, grow: 11, tint: 0xff5a30, glow: true, drag: 0 });
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.4, size: 0.3, grow: 9, tint: GOLD, glow: true, drag: 0 });
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.3, size: 2, tint: GOLD, glow: true });
      r.light(e.x, e.y, 800, 0xffa040, 0.5);
      r.shake = Math.min(16, r.shake + 7);
    },
  },

  weaponSounds: {
    // Broad and heavy: it needs longer than a machete, and a clang stays
    sword: {
      swing: effect('swing', 0.34, (s) => { s.burst(0.27, 0.6, 'bandpass', 520, 1900, 1.5, 0, 0.1); s.ring(1500, 0.28, 0.035, 0.05); }, { trim: 1 }),
      strike: effect('strike', 0.4, (s) => {
        s.burst(0.04, 0.6, 'bandpass', 2900, 1100, 0.8);
        s.driven(2, 0.7, (d) => d.thump(175, 72, 0.14, 1, 0.004));
        s.squelch(0.17, 0.5, 800, 0.012); s.ring(1180, 0.36, 0.09);
      }, { room: 'near' }),
    },
  },
  sounds: {
    // Boots, then the dull boom and clang of the impact
    bash: effect('special', 0.6, (s) => {
      s.burst(0.12, 0.25, 'bandpass', 400, 1100, 1, 0, 0.05);
      s.driven(2.8, 0.85, (d) => { d.thump(165, 66, 0.2, 1.1, 0.07); d.burst(0.08, 0.8, 'lowpass', 1700, 220, 0.8, 0.07); });
      s.ring(440, 0.45, 0.16, 0.07, PLATE); s.knock([310, 690], 0.09, 0.4, 0.07);
    }, { trim: -2, room: 'near' }),
    // A war horn: two long notes, the second higher
    taunt: effect('special', 1.35, (s) => {
      for (const [f, at, len] of [[147, 0, 0.32], [220, 0.28, 0.95]] as const) {
        for (const d of [0.995, 1.006]) s.tone('sine', f * d * 0.97, f * d, len, 0.4, at, { drop: 0.06, attack: 0.05, fm: [1, 2.6] });
        s.tone('triangle', f / 2, f / 2, len, 0.2, at, { attack: 0.05 });
      }
      s.burst(0.7, 0.05, 'bandpass', 700, 900, 1.5, 0.28, 0.08);
    }, { room: 'far', trim: -1, variants: 2 }),
  },
};

/** By how the block event went */
export const BLOCK_SOUNDS: Record<BlockKind, Effect> = {
  // Teeth and fists on wood with iron fittings
  0: effect('strike', 0.26, (s) => { s.knock([290, 610, 1250], 0.12, 1.1); s.thump(170, 90, 0.09, 0.4); s.ring(620, 0.2, 0.09, 0, PLATE); }, { gate: 90, trim: -3 }),
  // Exactly in time: it rings out clean
  1: effect('special', 0.95, (s) => { s.crack(0.35, 2600); s.thump(190, 80, 0.12, 0.7); s.ring(1175, 0.85, 0.3, 0, [1, 1.5, 2.76, 4.1]); s.ring(784, 0.6, 0.14, 0.004, [1, 2]); }, { gate: 90, room: 'far', trim: -3 }),
  // It splits, and the pieces fall
  2: effect('special', 0.95, (s) => {
    s.driven(3.5, 0.85, (d) => { d.burst(0.16, 1, 'lowpass', 3600, 200, 0.8); d.thump(180, 58, 0.26, 1); });
    s.knock([205, 460, 990], 0.2, 0.7); s.ring(350, 0.55, 0.14, 0.01, PLATE);
    s.grains(10, 0.55, 0.32, 500, 2600, 0.07, 6, 0.04);
  }, { gate: 90, room: 'near' }),
  // The pieces click into place, and it rings
  3: effect('special', 0.6, (s) => {
    for (const [at, f] of [[0, 330], [0.07, 440], [0.14, 590]] as const) s.knock([f, f * 2.1], 0.06, 0.5, at);
    s.ring(660, 0.42, 0.2, 0.15, PLATE); s.thump(150, 95, 0.09, 0.45, 0.14);
  }, { gate: 90, trim: -2 }),
};
