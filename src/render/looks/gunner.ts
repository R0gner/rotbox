import { effect } from '../../voices';
import { rungOf } from '../../sim/rung';
import { FEEDS, STORM, weapon } from '../../sim/content';
import { reloadOf } from '../../sim/sim';
import { ownArms } from '../../sim/crates';
import { angleDiff } from '../../sim/sim';
import { stormAngle } from '../../sim/kits/gunner';
import { S, circle, eyes, face, rr, shade, type Ctx } from '../draw';
import { LAYER } from '../figure';
import { kicked } from '../kick';
import { weaponPicture } from '../levels';
import type { PlayerView } from '../renderer';
import type { Look } from './types';

/** Seen from above: a wide brim is what nobody else has */
function hat(g: Ctx): void {
  // Two belts of cartridges crossed over the back
  for (const s of [-1, 1]) {
    g.save(); g.rotate(s * 0.62); rr(g, -13, -2.6, 9, 5.2, 1.5, '#3a2415', undefined, 1); g.restore();
    for (let i = 0; i < 4; i++) rr(g, -15 + i * 1.3, s * (3 + i * 3.2) - 1.3, 3.4, 2.6, 0.8, '#f2c25a', undefined, 0.8);
  }
  face(g); eyes(g);
  g.beginPath(); g.ellipse(-1, 0, 12.5, 14.5, 0, 0, 7); g.fillStyle = shade(g, 17, '#e2b777', '#8d5a2e'); g.fill(); g.lineWidth = 1.7; g.strokeStyle = 'rgba(8,8,12,.9)'; g.stroke();
  // The front of the brim, turned up a little
  g.beginPath(); g.ellipse(-1, 0, 10.5, 12.5, 0, -0.9, 0.9); g.lineWidth = 2; g.strokeStyle = '#ffdca0'; g.stroke();
  g.beginPath(); g.ellipse(-2, 0, 7.6, 8.4, 0, 0, 7); g.fillStyle = '#c8372f'; g.fill();
  g.beginPath(); g.ellipse(-2, 0, 5.8, 6.6, 0, 0, 7); g.fillStyle = shade(g, 9, '#c98f52', '#7a4a24'); g.fill();
  rr(g, -6, -1.1, 8, 2.2, 1.1, '#3f2410', '', 0);
  circle(g, 3.6, 0, 1.6, '#ffe28a', 0.8);
}

/** How quickly the arms go out to both sides and back again, per second */
const SPREADS = 25;
/** How quickly the turn of a storm takes over from another one that still goes on, per second: it may look the other way, and the arms are stretched out */
const TAKES_OVER = 10;
/** A hand on the grip of its gun, wherever that is */
function hold(v: PlayerView, slot: 0 | 1): void {
  const q = slot ? v.off : v.weapon;
  v.hands[slot * 2] = q.x + Math.cos(q.rotation); v.hands[slot * 2 + 1] = q.y + Math.sin(q.rotation);
}

export const gunner: Look = {
  character: { build: [14, 15, 0], head: hat },
  // A gun in each hand, all the time. The first is in the right one.
  frame(r, _sim, p, v, x, y, dt) {
    const storming = p.storm > 0, spin = storming ? stormAngle(p) : 0, { weapons } = ownArms(p);
    // With more time than in the last picture a new one has begun
    const again = storming && v.storms > 0 && p.storm > v.storms;
    // One out of a crate needs both hands. The storm goes with the own guns all the same.
    if (storming !== v.storms > 0) {
      // A storm always ends where its angle is 0
      v.whirl = storming ? angleDiff(v.spread ? v.spun : v.face, spin) : angleDiff(0, v.face);
      v.winds = SPREADS;
      if (p.aside) v.grip.of = 'other';
    }
    if (again) { v.whirl = angleDiff(v.spun, spin); v.winds = TAKES_OVER; }
    v.storms = p.storm;
    v.whirl *= Math.exp(-dt * v.winds);
    const rest = (storming ? 1 - v.spread : v.spread) * Math.exp(-dt * SPREADS);
    v.spread = storming ? 1 - rest : rest > 0.01 ? rest : 0;
    // From where they looked into the turn while the arms go out, and back while they come in
    if (storming || v.spread) v.spun = v.root.rotation = (storming ? spin : v.face) + v.whirl;
    if (p.aside && !storming) return;
    v.off.visible = v.weapon.visible;
    v.off.zIndex = LAYER.weapon;
    v.body.rotation = 0;
    if (storming) {
      // A turning halo of smoke and fire marks the ground it holds
      r.glow.put(r.atlas.ring, x, y, 0, 0.8, 0.8, 0xffb030, 0.3 + 0.15 * Math.sin(r.time * 30));
      r.glow.put(r.atlas.glow, x, y, 0, 0.7, 0.7, 0xff9020, 0.2);
      for (const turn of [0, Math.PI]) r.glow.put(r.atlas.slash, x, y, spin + turn - 0.7, 1, 1, 0xffd27a, 0.45);
    }
    for (const slot of [0, 1] as const) {
      const sprite = slot ? v.off : v.weapon, side = slot ? -1 : 1, w = weapons[slot], gun = weapon(w.id), texture = weaponPicture(r.atlas, w.id, rungOf(w));
      if (sprite.texture !== texture) sprite.texture = texture;
      // Held out and drawn large, so that both are seen from far above
      sprite.scale.set(1.3 / S);
      const reload = reloadOf(p, slot);
      const kick = 4 * kicked(v, slot, p.weaponCd[slot], (storming ? gun.cooldown * STORM.rate : gun.cooldown) * 0.55, dt);
      let ahead = 17 - kick, out = side * 12, turn = side * 0.05;
      if (reload > 0 && gun.feed && !storming) {
        // Lowered and turned out to its side, while the other hand goes on shooting
        const done = Math.min(1, Math.max(0, 1 - reload / gun.reload!)), single = FEEDS[gun.feed].single;
        const push = single ? Math.sin(done * Math.PI) : 0, deep = single ? 1 : Math.min(1, done * 6, (1 - done) * 6);
        ahead = 16 - 4 * deep - 3 * push; out = side * (12 + 8 * deep); turn = side * (0.3 + 1.1 * deep + (single ? 0 : done * deep * Math.PI * 2));
      }
      // In a storm the arms are stretched out to both sides of the turn: from where they were, within a tenth of a second
      const wide = v.spread, close = 1 - wide;
      sprite.position.set((15 - kick) * side * wide + ahead * close, out * close); sprite.rotation = (slot ? -Math.PI : 0) * wide + turn * close;
      hold(v, slot);
    }
  },
  abilities: {
    storm(r, e) {
      const A = r.atlas;
      r.shake = Math.min(18, r.shake + 6);
      r.light(e.x, e.y, 620, 0xffc060, 0.5);
      for (const [size, grow] of [[0.3, 7], [0.2, 4]] as const) r.emit({ tex: A.ring, x: e.x, y: e.y, life: 0.4, size, grow, tint: 0xffd060, glow: true });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        r.emit({ tex: A.shell, x: e.x, y: e.y, vx: Math.cos(a) * 210, vy: Math.sin(a) * 210, rot: a, vr: 16, life: 0.55, drag: 5, stain: true });
      }
    },
    // Fresh rounds slapped into both guns: brass flies off, and the clock stops
    bullettime(r, e) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        r.emit({ tex: r.atlas.shell, x: e.x, y: e.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, rot: a, vr: 7, life: 0.9, size: 1.2, drag: 3, stain: true });
      }
      r.emit({ tex: r.atlas.ring, x: e.x, y: e.y, life: 0.4, size: 0.3, grow: 6, tint: 0x9fcaff, glow: true });
    },
  },
  sounds: {
    // Everything runs down like a record that somebody holds
    bullettime: effect('skill', 0.9, (s) => {
      s.tone('sine', 640, 120, 0.8, 0.5, 0, { attack: 0.01 });
      s.tone('triangle', 330, 82, 0.8, 0.3, 0.02);
      s.burst(0.7, 0.2, 'lowpass', 2600, 240, 0.8, 0, 0.05);
      for (const t of [0.03, 0.12]) s.knock([520, 1250], 0.05, 0.4, t);
    }, { room: 'near' }),
    // The cylinders spin up, then it lets loose
    storm: effect('special', 1.1, (s) => {
      for (let i = 0; i < 10; i++) s.click(1100 + i * 130, 0.25 + i * 0.03, i * (0.052 - i * 0.0026));
      s.tone('sawtooth', 90, 290, 0.38, 0.1, 0, { attack: 0.2 });
      s.crack(0.5, 1800, 0.32);
      s.driven(3.5, 0.9, (d) => { d.burst(0.2, 1, 'lowpass', 3200, 200, 0.8, 0.32); d.thump(165, 62, 0.24, 1.1, 0.32); });
      s.burst(0.6, 0.12, 'lowpass', 900, 200, 0.7, 0.36, 0.04);
    }, { room: 'far', trim: 1 }),
  },
};
