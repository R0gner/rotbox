/** Pyromaniac: gas mask with amber lenses and a red fuel tank on the back. Fire is drawn in render/fire.ts. */
import { effect } from '../../voices';
import { S, circle, rr, shade, type Ctx } from '../draw';
import { rand } from '../renderer';
import { tongue } from '../fire';
import type { Player } from '../../sim/sim';
import type { Look } from './types';

function head(g: Ctx): void {
  // Two tanks with a brass valve between them, and the hose to the front
  for (const s of [-1, 1]) {
    rr(g, -21, s * 6.5 - 5.5, 15, 11, 5.5, shade(g, 24, '#ff5a3c', '#8c1a10'), undefined, 1.7);
    rr(g, -17, s * 6.5 - 5.5, 3, 11, 1, '#ffd34a', '', 0);
  }
  rr(g, -9, -3, 5, 6, 1.5, '#d7a53a', undefined, 1.2);
  g.beginPath(); g.moveTo(-12, 11); g.quadraticCurveTo(0, 19, 13, 8); g.strokeStyle = '#17151a'; g.lineWidth = 3; g.stroke();
  circle(g, 0, 0, 10, shade(g, 13, '#6a5340', '#2a1d14'), 1.7);
  rr(g, -7, -1.6, 10, 3.2, 1.4, '#1a120c', '', 0);
  rr(g, 2, -8, 8, 16, 4, '#20232a', undefined, 1.5);
  for (const s of [-1, 1]) {
    circle(g, 5.5, s * 4.3, 3.9, '#c9ced8', 1.2);
    circle(g, 5.7, s * 4.3, 2.7, '#ffae1f');
    circle(g, 6.5, s * 4.3 - 0.9, 0.9, '#fff5c8');
  }
  rr(g, 9, -3.2, 6.5, 6.4, 2, '#8b94a3', undefined, 1.3);
  for (const y of [-1.4, 1.4]) circle(g, 14, y, 0.8, '#1c2028');
}

/** Where a point of the weapon is in the world, a: how far along it */
function along(p: Player, x: number, y: number, rot: number, wx: number, wy: number, a: number): [number, number] {
  const lx = wx + Math.cos(rot) * a, ly = wy + Math.sin(rot) * a, c = Math.cos(p.face), s = Math.sin(p.face);
  return [x + lx * c - ly * s, y + lx * s + ly * c];
}

/** How far out the fire of a weapon sits, and how big it is. Melee and others have none. */
const FLAME_AT: Partial<Record<string, [number, number]>> = { torch: [34, 0.62], sprayer: [27, 0.2], flamer: [34, 0.25], molotov: [21, 0.32], dragon: [37, 0.34], flaregun: [18, 0.16] };

export const pyro: Look = {
  character: { build: [14, 15, 0], head },
  weapons: {
    torch: (g) => {
      rr(g, -5, -1.9, 31, 3.8, 1.5, '#7a4c28');
      rr(g, 23, -4.4, 10, 8.8, 3, '#2a2024');
      for (const x of [25, 29]) rr(g, x, -4.4, 1.6, 8.8, 0.5, '#c9702a', '', 0);
      circle(g, 33, 0, 3.8, '#ffb52e');
    },
    sprayer: (g) => {
      circle(g, 6, 5.5, 4.8, shade(g, 9, '#ff6a48', '#96201a'), 1.3);
      rr(g, -4, -3, 17, 6, 2.5, '#4d5560');
      rr(g, 12, -1.7, 12, 3.4, 1, '#c9ced8');
      rr(g, 22, -3, 4, 6, 1.5, '#d7a53a');
    },
    flaregun: (g) => { rr(g, -3, -2.5, 8, 5, 2, '#2c303a'); rr(g, 2, -4, 13, 8, 2.5, '#ff6a2a'); rr(g, 13, -5, 6, 10, 2, '#4d5560'); circle(g, 19, 0, 2, '#ff2a1a'); },
    molotov: (g) => { rr(g, 0, -4.5, 12, 9, 3, '#4f9a5a'); rr(g, 11, -2.2, 7, 4.4, 1, '#77bd80'); rr(g, 16, -2.8, 5, 5.6, 2, '#e8dcc0', undefined, 1); },
    dragon: (g) => {
      circle(g, 3, 7, 5.5, '#8c1a10', 1.3);
      rr(g, -7, -5, 30, 10, 3, shade(g, 24, '#f0c455', '#93621a'));
      for (const x of [-1, 8, 17]) rr(g, x, -6.2, 3.5, 12.4, 1, '#5a3a12');
      g.beginPath(); g.moveTo(23, -4); g.lineTo(36, -8.5); g.lineTo(31, -1.5); g.lineTo(31, 1.5); g.lineTo(36, 8.5); g.lineTo(23, 4); g.closePath();
      g.fillStyle = '#c98f2a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0c0a08'; g.stroke();
      for (const s of [-1, 1]) circle(g, 26, s * 2.8, 1.3, '#ff3a1a');
    },
  },
  textures: {
    // Bright core, orange body, red tip. Drawn additively, the base at 78% of the height.
    pyroFlame: [30, 44, (g) => {
      const drop = (w: number, h: number, fill: string) => {
        g.beginPath();
        g.moveTo(0, -h);
        g.bezierCurveTo(w * 0.25, -h * 0.55, w, -h * 0.25, w, 0);
        g.bezierCurveTo(w, w * 1.05, -w, w * 1.05, -w, 0);
        g.bezierCurveTo(-w, -h * 0.35, -w * 0.1, -h * 0.45, 0, -h);
        g.fillStyle = fill; g.fill();
      };
      g.translate(0, 11);
      drop(11, 32, 'rgba(225,50,8,.55)');
      drop(8, 24, 'rgba(255,125,12,.8)');
      drop(5, 15, 'rgba(255,205,50,.95)');
      drop(2.6, 7, '#fff4c0');
    }],
    // The blackened ground under a fire
    pyroScorch: [72, 72, (g) => {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, d = i ? 16 : 0, x = Math.cos(a) * d, y = Math.sin(a) * d, gr = g.createRadialGradient(x, y, 0, x, y, 17);
        gr.addColorStop(0, 'rgba(18,8,4,.6)'); gr.addColorStop(1, 'rgba(18,8,4,0)');
        g.fillStyle = gr; g.fillRect(x - 17, y - 17, 34, 34);
      }
    }],
    // Pitch: black, thick, with a shine and threads that it pulls
    pyroPitch: [60, 50, (g) => {
      g.fillStyle = '#0b0708';
      g.beginPath(); g.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2); g.fill();
      for (const [a, d, s] of [[0.3, 20, 5], [1.3, 13, 6], [2.5, 21, 4.5], [3.7, 18, 6], [5, 14, 5]] as const) {
        const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.75;
        g.lineWidth = s; g.strokeStyle = '#0b0708'; g.lineCap = 'round'; g.beginPath(); g.moveTo(x * 0.4, y * 0.4); g.lineTo(x, y); g.stroke();
        g.beginPath(); g.arc(x, y, s * 0.75, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(150,120,140,.28)'; g.beginPath(); g.ellipse(-7, -5, 6, 1.8, -0.4, 0, Math.PI * 2); g.fill();
    }],
    pyroBottle: [30, 16, (g) => { rr(g, -12, -5.5, 16, 11, 4, '#5fb46c'); rr(g, 3, -2.8, 7, 5.6, 1.5, '#8bd495'); rr(g, 9, -3.4, 5, 6.8, 2, '#efe2c4', undefined, 1.1); rr(g, -9, -4, 9, 2.5, 1, 'rgba(255,255,255,.55)', '', 0); }],
  },
  abilities: {
    firedash(r, e) {
      const A = r.atlas;
      r.light(e.x, e.y, 520, 0xff8a30, 0.35);
      r.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.2, size: 1.3, tint: 0xffb040, glow: true });
      r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.25, size: 0.15, grow: 3, tint: 0xff6a10, glow: true });
      for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), v = rand(60, 220); r.emit({ tex: A.extra.pyroFlame!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.45), size: rand(0.6, 1), grow: -1.3, glow: true, drag: 6 }); }
    },
    inferno(r, e) {
      const A = r.atlas;
      r.shake = Math.min(20, r.shake + 11);
      r.light(e.x, e.y, 1100, 0xff7a20, 0.55);
      r.stamp(A.crater, e.x, e.y, rand(0, 6), 2.2, 0x000000, 0.7);
      r.emit({ tex: A.glow, x: e.x, y: e.y, life: 0.3, size: 3.6, tint: 0xffc860, glow: true });
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.28, v = rand(260, 560); r.emit({ tex: A.glow, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.55), size: rand(0.2, 0.45), tint: 0xff9a30, glow: true, drag: 3.5 }); }
    },
  },
  sounds: {
    firedash: effect('skill', 0.9, (s) => {
      s.driven(2.5, 0.8, (d) => { d.burst(0.5, 0.9, 'bandpass', 330, 1500, 0.7, 0, 0.09); d.thump(140, 72, 0.16, 0.6); });
      s.burst(0.75, 0.25, 'lowpass', 1300, 250, 0.8, 0.12, 0.08); s.grains(9, 0.6, 0.22, 1100, 3400, 0.12, 3, 0.014);
    }, { trim: 2 }),
    // It takes a breath, then everything burns
    inferno: effect('blast', 1.7, (s) => {
      s.driven(3.5, 0.9, (d) => { d.thump(150, 42, 0.7, 1.1, 0, 0.14); d.burst(1, 1, 'lowpass', 260, 1900, 0.8, 0, 0.12); });
      s.burst(1.4, 0.3, 'lowpass', 1400, 180, 0.7, 0.2, 0.15); s.grains(18, 1.2, 0.2, 1000, 3600, 0.2, 3, 0.016);
    }, { room: 'far', deep: true, trim: -1 }),
  },
  strikes: {
    // Whoever is hit goes up in flames, embers fly on in the direction of the blow
    torch(r, p, marks) {
      for (const m of marks) {
        r.light(m.x, m.y, 200, 0xff8a30, 0.16);
        r.emit({ tex: r.atlas.glow, x: m.x, y: m.y, life: 0.12, size: 0.5, tint: 0xffa040, glow: true });
        const a = Math.atan2(m.y - p.y, m.x - p.x) + 0.9;
        for (let i = 0; i < 4; i++) { const d = a + rand(-0.8, 0.8), v = rand(60, 200); r.emit({ tex: r.atlas.extra.pyroFlame!, x: m.x, y: m.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rand(0.18, 0.34), size: rand(0.45, 0.8), grow: -1.5, glow: true, drag: 5 }); }
        for (let i = 0; i < 5; i++) { const d = a + rand(-0.6, 0.6), v = rand(120, 320); r.emit({ x: m.x, y: m.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, life: rand(0.25, 0.5), size: rand(0.18, 0.32), tint: 0xffb040, glow: true, drag: 3 }); }
      }
    },
  },
  shots: {
    flaregun(r, e) {
      r.light(e.x, e.y, 420, 0xff4a2a, 0.12);
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.09, size: 0.7, tint: 0xff6a3a, glow: true });
      for (let i = 0; i < 3; i++) r.emit({ tex: r.atlas.smoke, x: e.x, y: e.y, vx: Math.cos(e.a) * rand(30, 110) + rand(-20, 20), vy: Math.sin(e.a) * rand(30, 110) + rand(-20, 20), life: rand(0.4, 0.7), size: 0.35, grow: 1.1, alpha: 0.4, tint: 0xc8a8a0 });
    },
    molotov(r, e) { for (let i = 0; i < 3; i++) r.dust(e.x - Math.cos(e.a) * 14, e.y - Math.sin(e.a) * 14); },
    dragon(r, e) {
      r.light(e.x, e.y, 620, 0xff8a30, 0.16);
      r.shake = Math.min(12, r.shake + 4);
      r.emit({ tex: r.atlas.glow, x: e.x, y: e.y, life: 0.12, size: 1.2, tint: 0xffc060, glow: true });
      for (let i = 0; i < 8; i++) { const a = e.a + rand(-0.6, 0.6), v = rand(80, 300); r.emit({ tex: r.atlas.extra.pyroFlame!, x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.15, 0.35), size: rand(0.4, 0.8), grow: -1, glow: true, drag: 5 }); }
    },
  },
  weaponSounds: {
    // Half the pressure of a big flamer: higher, thinner, it hisses
    sprayer: { shot: effect('flame', 0.36, (s) => {
      s.burst(0.34, 0.6, 'bandpass', 850, 600, 0.8, 0, 0.1); s.burst(0.28, 0.16, 'highpass', 3200, 2600, 0.7, 0, 0.08); s.grains(2, 0.22, 0.2, 1300, 3000, 0.05);
    }, { gate: 90, variants: 5 }) },
    torch: {
      swing: effect('swing', 0.4, (s) => { s.burst(0.34, 0.6, 'lowpass', 420, 1100, 0.9, 0, 0.11); s.grains(5, 0.28, 0.18, 1300, 3400, 0.05, 3, 0.012); }, { trim: 2 }),
      strike: effect('strike', 0.42, (s) => {
        s.knock([250, 560], 0.09, 0.5); s.driven(2, 0.75, (d) => { d.thump(180, 80, 0.12, 0.8); d.burst(0.3, 0.6, 'lowpass', 500, 1500, 0.8, 0.01, 0.05); });
        s.burst(0.3, 0.16, 'bandpass', 3400, 2500, 0.9, 0.04, 0.03); s.grains(6, 0.3, 0.25, 1200, 3300, 0.05, 3, 0.014);
      }),
    },
    // A cardboard cartridge pops, the flare hisses away
    flaregun: { shot: effect('gun', 0.6, (s) => {
      s.driven(2.5, 0.85, (d) => { d.thump(300, 92, 0.13, 1, 0, 0.06); d.burst(0.05, 0.6, 'lowpass', 2400, 350, 0.8); });
      s.knock([390, 850], 0.07, 0.4); s.burst(0.55, 0.2, 'bandpass', 2300, 3600, 0.8, 0.02, 0.06);
    }, { room: 'near' }) },
    // A heavy bottle turns over in the air
    molotov: { shot: effect('gun', 0.42, (s) => { for (let i = 0; i < 2; i++) s.burst(0.2, 0.55 - i * 0.2, 'bandpass', 340, 1050, 1.3, i * 0.15, 0.07); s.ring(1350, 0.12, 0.07, 0, [1, 2.32]); s.grains(4, 0.3, 0.12, 1200, 2800, 0.06, 3, 0.014); }, { trim: -7 }) },
    // It coughs, it roars
    dragon: { shot: effect('heavy', 0.95, (s) => {
      s.driven(4, 0.9, (d) => { d.thump(170, 64, 0.28, 1, 0, 0.09); d.burst(0.55, 0.9, 'lowpass', 2400, 260, 0.8, 0, 0.015); d.growl(92, 64, 0.5, 0.5, [360, 820], 0, 0.03); });
      s.burst(0.8, 0.2, 'bandpass', 900, 420, 0.6, 0.08, 0.1); s.grains(8, 0.6, 0.16, 1000, 3200, 0.12, 3, 0.015);
    }, { room: 'near' }) },
  },
  bullets: {
    flaregun(r, x, y, a) {
      const A = r.atlas;
      r.glow.put(A.bullet, x, y, a, 1.6, 2.6, 0xff5a3a, 0.9, 0.9);
      r.glow.put(A.glow, x, y, 0, 0.6, 0.6, 0xff2a10, 0.9);
      r.glow.put(A.glow, x, y, 0, 0.18, 0.18, 0xfff2d0, 1);
      r.lights.put(A.glow, x, y, 0, 3.6, 3.6, 0xff4a30, 0.85);
      r.emit({ tex: A.smoke, x, y, vx: rand(-14, 14), vy: rand(-14, 14), life: 0.5, size: 0.22, grow: 0.9, alpha: 0.4, tint: 0xd89a94 });
      r.emit({ x, y, vx: rand(-90, 90), vy: rand(-90, 90), life: 0.2, size: 0.22, tint: 0xffa060, glow: true });
    },
    molotov(r, x, y, _a, k) {
      const A = r.atlas, h = Math.sin(Math.PI * Math.min(1, k)) * 46, spin = r.time * 13;
      r.shadows.put(A.shadow, x, y + 3, 0, 0.34 - h / 300);
      r.fxBatch.put(A.extra.pyroBottle!, x, y - h, spin, 1 + h / 110);
      const fx = x + Math.cos(spin) * 12, fy = y - h + Math.sin(spin) * 12;
      tongue(r, fx, fy, 0.6, 3, 1);
      r.glow.put(A.glow, fx, fy, 0, 0.35, 0.35, 0xff8a20, 0.8);
      r.lights.put(A.glow, x, y, 0, 2.6, 2.6, 0xff8a30, 0.6);
      r.emit({ x: fx, y: fy, life: 0.22, size: 0.28, tint: 0xff9a30, glow: true });
    },
    dragon(r, x, y, a) {
      const A = r.atlas, cx = Math.cos(a), cy = Math.sin(a);
      r.glow.put(A.glow, x, y, 0, 0.85, 0.85, 0xff4a08, 0.9);
      r.glow.put(A.glow, x, y, 0, 0.36, 0.36, 0xffe080, 1);
      // A tail of flames behind the ball
      for (let i = 0; i < 4; i++) r.glow.put(A.extra.pyroFlame!, x - cx * i * 8, y - cy * i * 8, a - Math.PI / 2 + Math.sin(r.time * 30 + i) * 0.3, 1.15 - i * 0.18, 1.25 - i * 0.14, 0xffffff, 0.95 - i * 0.18, 0.5, 0.6);
      r.lights.put(A.glow, x, y, 0, 4.6, 4.6, 0xff9a40, 0.9);
      r.emit({ x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-60, 60), vy: rand(-60, 60), life: 0.35, size: 0.35, tint: 0xffa030, glow: true });
    },
  },
  frame(r, _sim, p, v, x, y, dt) {
    const A = r.atlas, id = p.weapons[p.active].id, rot = v.weapon.rotation, { x: wx, y: wy } = v.weapon.position, long = v.weapon.scale.x * S, at = FLAME_AT[id];
    if (at && v.weapon.visible) {
      const [tx, ty] = along(p, x, y, rot, wx, wy, at[0] * long);
      tongue(r, tx, ty, at[1], p.id * 7, 1);
      r.glow.put(A.glow, tx, ty, 0, at[1] * 0.8, at[1] * 0.8, 0xff7a18, 0.75);
      if (id === 'torch') {
        r.lights.put(A.glow, tx, ty, 0, 3.6, 3.6, 0xff9a40, 0.7);
        // The swing draws fire through the air
        if (p.swing > 0 && dt > 0) for (let i = 0; i < 3; i++) {
          const [sx, sy] = along(p, x, y, rot, wx, wy, rand(20, 46) * long);
          r.emit({ tex: A.extra.pyroFlame!, x: sx, y: sy, vy: -30, life: rand(0.18, 0.3), size: rand(0.5, 0.85), grow: -1.6, glow: true });
        }
      }
    }
    // Pressure gauges on the tanks
    const c = Math.cos(p.face), s = Math.sin(p.face);
    r.glow.put(A.glow, x - c * 14, y - s * 14, 0, 0.2, 0.2, 0xff6a20, 0.35 + 0.2 * Math.sin(r.time * 5 + p.id));
  },
  // Whoever has the fire dash is wrapped in fire while dashing
  every(r, _sim, p, _v, x, y) {
    if (p.dash <= 0 || p.abilities[0].id !== 'firedash') return;
    r.glow.put(r.atlas.glow, x, y, 0, 1.15, 1.15, 0xff5a0a, 0.75);
    r.lights.put(r.atlas.glow, x, y, 0, 6, 6, 0xff8a30, 0.9);
    for (let i = 0; i < 5; i++) tongue(r, x - Math.cos(p.dashA) * i * 9 + Math.sin(i * 2.6) * 9, y - Math.sin(p.dashA) * i * 9 + 10, 1.15 - i * 0.12, i * 5, 0.95);
  },
};
