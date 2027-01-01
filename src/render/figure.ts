/** How a person is put together: arms, hands and what belongs to a weapon. Only places, no sprites. */
import { CHARACTERS, PASSIVES, weapon, type CharacterId, type WeaponId } from '../sim/content';
import { tierIn } from '../sim/rung';
import type { Texture } from 'pixi.js';
import type { Atlas } from './atlas';
import { ARM, WEAPON_ANCHOR } from './draw';
import { createGuard, stepGuard } from './guard';
import { looksOf, gearOf, weaponPicture } from './levels';
import { grown, gunPose, hands, isMelee, restPose, size, wrist, type Pose } from './melee';

/** From bottom to top within a player. What is held above the head goes over everything. */
export const LAYER = { weapon: 1, extra: 2, back: 2.5, arm: 3, fore: 4, body: 5, hand: 6, claws: 6.5, head: 7, foreOver: 8, weaponOver: 9, extraOver: 10, handOver: 11, shield: 12 };

/** Where the elbow between shoulder (x, y) and hand (hx, hy) is. out: 1 = right, -1 = left, elbows point outwards */
export function elbow(x: number, y: number, hx: number, hy: number, out: number): readonly [number, number] {
  const dx = hx - x, dy = hy - y, d = Math.max(0.01, Math.hypot(dx, dy));
  // A hand close to the shoulder is raised, seen from above the arm gets shorter
  const len = Math.max(d / 2, Math.min(ARM, 5 + d * 0.3)), h = Math.sqrt(len * len - (d * d) / 4), near = Math.max(0, 1 - d / 9);
  const nx = (-dy / d) * out * (1 - near) - 0.5 * near, ny = (dx / d) * out * (1 - near) + out * near, n = h / Math.max(0.01, Math.hypot(nx, ny));
  return [x + dx / 2 + nx * n, y + dy / 2 + ny * n];
}

/** Both hands at a gun that is held in the middle, turned with the body */
export function gunHands(twist: number, out: number[]): void {
  const c = Math.cos(twist), s = Math.sin(twist);
  out[0] = 17 * c - 4.2 * s; out[1] = 17 * s + 4.2 * c; out[2] = 17 * c + 4.2 * s; out[3] = 17 * s - 4.2 * c;
}

/** Heads of weapons are pictures of their own: lifted, the handle looks short, but the head stays as thick as it is. This is how far they are from the grip. */
const HEAD: Partial<Record<WeaponId, number>> = { sledge: 61, scythe: 76 };
/** The head goes with the weapon, also above the body. A scabbard stays at the hip. */
export const hasHead = (id: WeaponId): boolean => id in HEAD;
export interface Extra { x: number; y: number; rot: number; sx: number; sy: number; ax: number }

export function extraTexture(atlas: Atlas, id: WeaponId, tier = 1): Texture | null {
  const own = looksOf(id, tier).extra;
  if (own) return atlas.extra[own]!;
  switch (id) {
    case 'sledge': return atlas.hammer;
    case 'scythe': return atlas.extra.scytheBlade!;
    case 'katana': return atlas.scabbard;
    case 'claws': return weaponPicture(atlas, 'claws', tier);
    default: return null;
  }
}

/** Where the second picture of a weapon goes */
export function extraAt(id: WeaponId, p: Readonly<Pose>, e: Extra): void {
  const k = size(p);
  if (id === 'katana') {
    // Fixed to the hip, where the blade is in the rest pose
    const r = restPose('katana'), turn = (p.twist - r.twist) * 0.6, c = Math.cos(turn), s = Math.sin(turn);
    e.x = p.lean + r.x * c - r.y * s; e.y = p.side + r.x * s + r.y * c; e.rot = r.a + turn; e.sx = r.len; e.sy = 1; e.ax = WEAPON_ANCHOR;
    return;
  }
  if (id === 'claws') {
    // The other hand, mirrored
    e.x = p.fx; e.y = p.fy; e.rot = p.fa; e.sx = k * p.len; e.sy = -k; e.ax = WEAPON_ANCHOR;
    return;
  }
  const far = (HEAD[id] ?? 0) * p.len * k;
  e.x = p.x + Math.cos(p.a) * far; e.y = p.y + Math.sin(p.a) * far; e.rot = p.a; e.sx = e.sy = k; e.ax = 0.5;
}

/**
 * One picture of a figure. tinted: in the colour of the player. sway: cloth that waves, as start, how far and how fast.
 */
export interface Part extends Extra { tex: Texture; tinted: boolean; sway?: readonly [start: number, far: number, pace: number] }
/** The angle of a part at a time in seconds */
export const partAngle = (q: Part, time: number): number => q.rot + (q.sway ? Math.sin(time * q.sway[2] + q.sway[0]) * q.sway[1] : 0);

/** Cloth that hangs from a character, as they stand there: layer, name in the atlas and place. The files in looks/ move it in the game. */
const CLOTH: Partial<Record<CharacterId, readonly (readonly [layer: number, name: string, place: Partial<Part>])[]>> = {
  vampire: [[LAYER.back, 'vampireCape', { x: 1, rot: Math.PI, sway: [0, 0.07, 3] }]],
  necromancer: [-1, 1, 0].map((side, n) => [-1, 'necroTail', { x: -4, rot: side * 0.55, sx: side ? 1.15 : 1.35, ax: 1, sway: [n * 2.1, 0.09, 2.6] }] as const),
  livewire: [-1, 1].map((side) => [-1, 'coatTail', { x: -3, rot: side * 0.32, sy: side, ax: 1, sway: [side * 1.3, 0.07, 3] }] as const),
  ninja: [-1, 1].map((side) => [LAYER.shield + 1, 'ninjaTail', { x: -7, rot: Math.PI + side * 0.38, sx: 0.8, ax: 0, sway: [side * 1.7, 0.16, 4] }] as const),
};

/**
 * Everything that is needed to draw somebody who just stands there, from bottom to top, for places without sprites
 * of players: the shadow clone, or a picture in a menu. other: the weapon in the other slot, which is only seen if it
 * is a shield or if the character shoots with both hands. tiers: the levels of both, or their rungs.
 */
export function figure(atlas: Atlas, char: CharacterId, id: WeaponId, other?: WeaponId, tiers: readonly [number, number] = [1, 1]): Part[] {
  const both = other !== undefined && PASSIVES[CHARACTERS[char].passive] === PASSIVES.akimbo;
  const shield = other !== undefined && weapon(other).kind === 'shield' ? other : null, bow = atlas.extra[`${id}rest${tierIn(tiers[0])}`] ?? atlas.extra[`${id}rest`];
  const p: Pose = { ...(isMelee(id) ? restPose(id) : gunPose()) }, art = atlas.characters[char], k = size(p), over = p.lift > 0.5;
  // With a gun in each hand the body faces straight ahead
  if (both) p.twist = 0;
  const parts: [layer: number, Part][] = [];
  const put = (layer: number, tex: Texture, x: number, y: number, rot = 0, more: Partial<Part> = {}) => { parts.push([layer, { tex, x, y, rot, sx: 1, sy: 1, ax: 0.5, tinted: false, ...more }]); };
  const h = [0, 0, 0, 0], c = Math.cos(p.twist), s = Math.sin(p.twist);
  if (isMelee(id)) hands(p, h);
  else gunHands(p.twist, h);

  put(0, atlas.foot, p.step - 1, -7);
  put(0, atlas.foot, -p.step * 0.5 - 1, 7);
  for (const [layer, name, place] of CLOTH[char] ?? []) put(layer, atlas.extra[name]!, p.lean, p.side, 0, { ...place, x: p.lean + (place.x ?? 0) });
  /** A weapon with the small things its forms have put onto it */
  const arm = (layer: number, of: WeaponId, rung: number, tex: Texture, x: number, y: number, rot: number, more: Partial<Part>) => { for (const one of [tex, ...gearOf(atlas, of, rung)]) put(layer, one, x, y, rot, more); };
  const shoulder = (out: number) => [p.lean - s * art.shoulder * out, p.side + c * art.shoulder * out] as const;
  const foreOf = () => { const [x, y] = shoulder(1), [ex, ey] = elbow(x, y, h[0]!, h[1]!, 1); return Math.atan2(h[1]! - ey, h[0]! - ex); };
  // What is in the hands, and with some weapons the hands go to it
  const hold = () => {
    if (both) {
      // As in looks/gunner.ts
      for (const [slot, gun] of [id, other].entries()) {
        const side = slot ? -1 : 1, rot = side * 0.05;
        arm(LAYER.weapon, gun, tiers[slot]!, weaponPicture(atlas, gun, tiers[slot]!), 17, side * 12, rot, { sx: 1.3, sy: 1.3, ax: WEAPON_ANCHOR });
        h[slot * 2] = 17 + Math.cos(rot); h[slot * 2 + 1] = side * 12 + Math.sin(rot);
      }
      return;
    }
    if (bow) {
      // As in looks/hunter.ts: the left hand holds the bow, the right one waits next to it
      const x = p.x + 2;
      arm(LAYER.weapon, id, tiers[0], bow, x, p.y, p.a, { ax: WEAPON_ANCHOR });
      h[0] = x - 1; h[1] = 7; h[2] = x + 13; h[3] = 0;
      return;
    }
    arm(grown(id) && !over ? LAYER.claws : over ? LAYER.weaponOver : LAYER.weapon, id, tiers[0], weaponPicture(atlas, id, tiers[0]), p.x, p.y, id !== 'claws' && grown(id) ? wrist(id, p.a, foreOf()) : p.a, { sx: k * p.len, sy: k, ax: WEAPON_ANCHOR });
  };
  hold();
  const second = extraTexture(atlas, id, tiers[0]);
  // No claws on a hand that holds a shield
  if (second && !(id === 'claws' && shield)) {
    const e: Extra = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, ax: 0.5 };
    extraAt(id, p, e);
    put(id === 'claws' ? LAYER.claws : over && hasHead(id) ? LAYER.extraOver : LAYER.extra, second, e.x, e.y, e.rot, e);
  }
  if (shield) {
    const g = createGuard();
    stepGuard(g, shield, { raised: false, bashing: false, broken: false }, 1);
    arm(LAYER.shield, shield, tiers[1], weaponPicture(atlas, shield, tiers[1]), g.x, g.y, g.a, { sx: g.size, sy: g.size, ax: WEAPON_ANCHOR });
    h[2] = g.hx; h[3] = g.hy;
  }
  put(LAYER.body, art.body, p.lean, p.side, p.twist, { tinted: true });
  put(LAYER.head, art.head, p.lean * 0.8, p.side * 0.8, isMelee(id) ? p.twist * 0.25 : 0);
  for (const side of [0, 1] as const) {
    const out = side ? -1 : 1, [x, y] = shoulder(out), hx = h[side * 2]!, hy = h[side * 2 + 1]!, [ex, ey] = elbow(x, y, hx, hy, out);
    put(LAYER.arm, atlas.arm, x, y, Math.atan2(ey - y, ex - x), { sx: Math.hypot(ex - x, ey - y) / ARM, ax: 4 / (ARM + 8), tinted: true });
    put(over ? LAYER.foreOver : LAYER.fore, atlas.arm, ex, ey, Math.atan2(hy - ey, hx - ex), { sx: Math.hypot(hx - ex, hy - ey) / ARM, ax: 4 / (ARM + 8), tinted: true });
    if (!grown(id) || (side && (shield || id !== 'claws'))) put(over ? LAYER.handOver : LAYER.hand, atlas.hand, hx, hy);
  }
  return parts.sort((a, b) => a[0] - b[0]).map(([, part]) => part);
}
