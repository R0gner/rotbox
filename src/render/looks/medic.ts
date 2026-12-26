import { effect } from '../../voices';
import { DEFIB, REVIVE, rescuer, reviveSeconds, rushRadius, rushSeconds } from '../../sim/content';
import { fallen, patient } from '../../sim/kits/medic';
import { DOSE } from '../../sim/levels/support';
import type { Player } from '../../sim/sim';
import { t } from '../../i18n';
import { ARM, circle, eyes, face, rr, type Ctx } from '../draw';
import type { Renderer } from '../renderer';
import { addBolt, charge } from '../shock';
import { beat, drawPulses, pulse, worn } from '../rush';
import { drawPack } from '../firstaid';
import type { Look } from './types';

const HEAL = 0x5dff9a, SPARK = 0x9fe4ff, ALARM = 0xff4a3a, RED = '#d8222e', LIMP = 0x8a8f9a;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function cross(g: Ctx, x: number, y: number, r: number, fill = RED): void {
  rr(g, x - r, y - r * 0.36, r * 2, r * 0.72, 0.6, fill, '', 0);
  rr(g, x - r * 0.36, y - r, r * 0.72, r * 2, 0.6, fill, '', 0);
}
/** A helmet with a cross on top, and the satchel that hangs at the back */
function head(g: Ctx): void {
  rr(g, -20, -8, 9, 16, 2.5, '#f2f4f7');
  cross(g, -15.5, 0, 3.4);
  face(g);
  eyes(g);
  circle(g, -1.5, 0, 8.6, '#f4f6f9', 1.5);
  cross(g, -1.5, 0, 5);
}

/** The arm of somebody on the ground, stretched out and a little bent. side: 1 = right, -1 = left */
function stretched(r: Renderer, x: number, y: number, face: number, side: number, shoulder: number): void {
  const A = r.atlas, upper = face + side * 1.15, fore = face + side * 0.45, ax = 4 / (ARM + 8);
  const sx = x - Math.sin(face) * shoulder * side, sy = y + Math.cos(face) * shoulder * side;
  const ex = sx + Math.cos(upper) * ARM, ey = sy + Math.sin(upper) * ARM;
  r.things.put(A.arm, sx, sy, upper, 1, 1, LIMP, 1, ax);
  r.things.put(A.arm, ex, ey, fore, 1, 1, LIMP, 1, ax);
  r.things.put(A.hand, ex + Math.cos(fore) * ARM, ey + Math.sin(fore) * ARM, 0, 1, 1, 0x9aa0aa);
}

/** Jagged sparks between two places */
function arc(r: Renderer, x0: number, y0: number, x1: number, y1: number, alpha: number): void {
  r.hud.moveTo(x0, y0);
  for (let i = 1; i < 5; i++) r.hud.lineTo(x0 + ((x1 - x0) * i) / 5 + rand(-6, 6), y0 + ((y1 - y0) * i) / 5 + rand(-6, 6));
  r.hud.lineTo(x1, y1).stroke({ width: 2, color: SPARK, alpha });
}

/** The pads are slammed together: a flash in front and sparks where the bolt goes */
function slam(r: Renderer, e: { x: number; y: number }, p: Player): void {
  const A = r.atlas, x = e.x + Math.cos(p.face) * 20, y = e.y + Math.sin(p.face) * 20;
  if (r.isOwn(p)) r.shake = Math.min(12, r.shake + 4);
  r.light(x, y, 700, SPARK, 0.3);
  r.emit({ tex: A.glow, x, y, life: 0.12, size: 0.85, tint: SPARK, glow: true });
  r.emit({ tex: A.ring, x, y, life: 0.16, size: 0.15, grow: 4, tint: SPARK, glow: true });
  for (let i = 0; i < 22; i++) { const a = p.face + rand(-DEFIB.angle, DEFIB.angle), v = rand(200, 800); r.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.12, 0.28), size: rand(0.25, 0.5), tint: SPARK, glow: true, drag: 5 }); }
}

export const medic: Look = {
  character: { build: [13, 14, 0], head },
  weapons: {
    // Never in the hand, only in pictures: two pads with their grips, joined by a cable, and a spark between them
    defib: (g) => {
      g.beginPath(); g.moveTo(-3, 0); g.bezierCurveTo(4, 14, 40, 14, 49, 0); g.lineWidth = 2.4; g.strokeStyle = '#2b2f36'; g.stroke();
      for (const [x, way] of [[8, 1], [40, -1]] as const) {
        rr(g, x - 13 * way - 5, -3, 14, 6, 2.5, '#e8a02c');
        rr(g, x - 6, -11, 12, 22, 3, '#d8222e');
        rr(g, x + 5 * way - 2.5, -10, 5, 20, 1.6, '#dfe6f0');
      }
      g.beginPath(); g.moveTo(17, -2); g.lineTo(22, 3); g.lineTo(25, -5); g.lineTo(31, 2);
      g.lineWidth = 3.4; g.strokeStyle = '#2f7fb0'; g.stroke(); g.lineWidth = 1.6; g.strokeStyle = '#dff6ff'; g.stroke();
    },
  },
  textures: {
    rushHeart: [18, 18, (g) => {
      g.beginPath(); g.moveTo(0, 7); g.bezierCurveTo(-13, -2, -5, -11, 0, -4); g.bezierCurveTo(5, -11, 13, -2, 0, 7); g.closePath();
      g.fillStyle = '#ff5f96'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(8,8,12,.85)'; g.stroke();
      circle(g, -2.8, -3, 1.5, '#ffd6e4');
    }],
    medicPack: [32, 28, (g) => {
      rr(g, -4, -11.5, 8, 5, 2, '#5a616d');
      rr(g, -12, -8, 24, 17, 3.5, '#f4f6f9');
      cross(g, 0, 0.5, 5.6);
    }],
  },
  abilities: {
    medpack(r, e) { for (let i = 0; i < 4; i++) r.dust(e.x, e.y); },
    adrenaline(r, _e, p) { pulse(r, { by: p.id, radius: rushRadius(p.abilities[1].tier) }); },
  },
  sounds: {
    // A bag drops, its buckle clicks
    medpack: effect('skill', 0.4, (s) => {
      s.burst(0.1, 0.6, 'lowpass', 900, 220, 0.8); s.thump(160, 90, 0.09, 0.5); s.click(2100, 0.25, 0.07);
      for (const [i, f] of [523, 698].entries()) s.tone('sine', f, f, 0.24, 0.22, 0.08 + i * 0.07, { attack: 0.005, fm: [3.93, 0.25] });
    }, { trim: -4 }),
    // The heart kicks in: three beats, each quicker and harder, and a breath that rises over them
    adrenaline: effect('special', 0.95, (s) => {
      for (const [i, at] of [0, 0.26, 0.45].entries()) { s.thump(125 + i * 12, 58, 0.2, 0.75 + i * 0.15, at, 0.06); s.thump(105 + i * 12, 55, 0.15, 0.5 + i * 0.1, at + 0.1, 0.05); }
      s.burst(0.7, 0.32, 'bandpass', 420, 2600, 1.1, 0.05, 0.5);
      for (const [i, f] of [294, 440, 587].entries()) s.tone('triangle', f, f * 1.01, 0.36, 0.16, 0.42 + i * 0.05, { attack: 0.02, fm: [2, 0.7] });
    }, { room: 'near' }),
  },
  weaponSounds: {
    // The charge whines up for a moment, then all of it at once, and the crackle of the bolt running on
    defib: { shot: effect('special', 0.75, (s) => {
      s.tone('sine', 900, 2300, 0.09, 0.12, 0, { attack: 0.05 });
      s.driven(5, 0.6, (d) => { d.tone('sawtooth', 110, 58, 0.26, 0.6, 0.08, { fm: [7.3, 3] }); d.burst(0.12, 0.6, 'bandpass', 3600, 1300, 0.8, 0.08); });
      s.thump(150, 62, 0.26, 1.1, 0.085); s.grains(9, 0.35, 0.3, 1700, 4200, 0.16, 3, 0.012);
    }, { room: 'near', trim: -3 }) },
  },
  zones: {
    medpack: drawPack,
  },
  events(r, sim, e) {
    const A = r.atlas;
    switch (e.t) {
      case 'tool': if (e.weapon === 'defib') slam(r, e, sim.players[e.player]!); return;
      case 'surge': pulse(r, { by: e.by, to: e.player }); return;
      case 'spared': {
        const p = sim.players[e.player]!;
        beat(r, p.x, p.y);
        r.shake = Math.min(18, r.shake + (r.isOwn(p) ? 9 : 4));
        r.label(t.hud.spared, p.x, p.y - 58, 0xffb3d0, 26);
        return;
      }
      case 'bolt': addBolt(r, e); charge(sim, e, r.time); return;
      case 'healed': {
        const p = sim.players[e.player]!;
        r.label(`+${Math.round(e.hp)}`, p.x, p.y - 12, HEAL, 22);
        for (let i = 0; i < 8; i++) r.emit({ tex: A.glow, x: p.x + rand(-14, 14), y: p.y + rand(-10, 10), vy: rand(-80, -30), life: rand(0.4, 0.7), size: rand(0.12, 0.25), tint: HEAL, glow: true });
        return;
      }
      case 'revived': {
        const p = sim.players[e.player]!;
        r.label(t.hud.revived, p.x, p.y - 26, HEAL, 24);
        r.light(p.x, p.y, 700, HEAL, 0.6);
        r.emit({ tex: A.ring, x: p.x, y: p.y, life: 0.5, size: 0.3, grow: 4, tint: HEAL, glow: true });
        for (let i = 0; i < 18; i++) r.emit({ tex: A.glow, x: p.x + rand(-18, 18), y: p.y + rand(-14, 14), vy: rand(-170, -50), life: rand(0.5, 1), size: rand(0.12, 0.3), tint: HEAL, glow: true });
      }
    }
  },
  every(r, sim, p, _v, x, y, dt) {
    // What was too much of a pack: a white rim that gets thinner as it fades
    if (p.dose > 0.5) r.hud.circle(x, y, 21).stroke({ width: 1.5 + 3.5 * (p.dose / DOSE.most), color: 0xffffff, alpha: 0.75 });
    drawPulses(r, sim, p, x, y, dt);
    if (p.rush > 0 && (p.vanish <= 0 || r.isOwn(p))) worn(r, p, x, y, Math.min(1, p.rush / rushSeconds(p.rushTier, !!sim.arena)), dt);
  },
  frame(r, sim, p, _v, x, y) {
    if (!rescuer(p)) return;
    const A = r.atlas, down = fallen(sim, p), own = r.isOwn(p), chosen = p.mend > 0 ? patient(sim, p) : null;
    // One medic is enough to draw those who are down
    const first = sim.players.find((o) => o.alive && o.char === 'medic' && rescuer(o) && o.team === p.team) === p;
    for (const o of down) {
      if (first) {
        const { body, head: top, shoulder } = A.characters[o.char];
        for (const side of [1, -1]) stretched(r, o.x, o.y, o.face, side, shoulder);
        r.things.put(body, o.x, o.y, o.face, 1, 1, LIMP);
        r.things.put(top, o.x + Math.cos(o.face) * 4, o.y + Math.sin(o.face) * 4, o.face + 0.7, 1, 1, 0x9aa0aa);
        r.glow.put(A.glow, o.x, o.y, 0, 0.9, 0.9, ALARM, 0.18 + 0.12 * Math.sin(r.time * 4));
        r.lights.put(A.glow, o.x, o.y, 0, 3, 3, 0xffc0b0, 0.6);
      }
      if (!own) continue;
      const d = Math.hypot(o.x - x, o.y - y), a = Math.atan2(o.y - y, o.x - x);
      // From inside this circle they can be revived, green once that works right now
      if (d < 260) r.hud.circle(o.x, o.y, REVIVE.reach).stroke({ width: 2, color: d <= REVIVE.reach && p.mendCd <= 0 ? HEAL : ALARM, alpha: 0.55 });
      if (d <= 150) continue;
      const at = (l: number, off: number) => [x + Math.cos(a) * 44 + Math.cos(a + off) * l, y + Math.sin(a) * 44 + Math.sin(a + off) * l] as const;
      r.hud.poly([...at(9, 0), ...at(8, 2.4), ...at(8, -2.4)]).fill({ color: ALARM, alpha: 0.9 });
    }
    if (!chosen) return;
    const done = Math.min(0.9999, p.mend / reviveSeconds(rescuer(p))), from = -Math.PI / 2;
    r.hud.circle(chosen.x, chosen.y, 26).stroke({ width: 6, color: 0x000000, alpha: 0.5 });
    r.hud.moveTo(chosen.x, chosen.y - 26).arc(chosen.x, chosen.y, 26, from, from + Math.PI * 2 * done).stroke({ width: 5, color: HEAL, alpha: 0.95 });
    // A jolt every now and then
    if (r.time % 0.8 < 0.14) {
      arc(r, x + Math.cos(p.face) * 14, y + Math.sin(p.face) * 14, chosen.x, chosen.y, 0.95);
      r.glow.put(A.glow, chosen.x, chosen.y, 0, 0.8, 0.8, SPARK, 0.8);
    }
  },
};
