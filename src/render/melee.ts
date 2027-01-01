/**
 * The melee animations: where weapon, hands and body of a player are at any moment of an attack. Only calculation,
 * without Pixi, DOM or a clock. The simulation knows nothing of this, and its hit is already done when an animation
 * starts. That is why every strike crosses its whole arc within the first tenth of a second. The feeling of winding
 * up comes from the rest pose and from the way back to it.
 *
 * Everything is in the frame of the player: x ahead, y to their right, angles clockwise.
 */
import { MIN_COOLDOWN, SWEEP_RATE, rushRate, WEAPONS, attackRate, isPrize, weaponAt, type WeaponId } from '../sim/content';
import { rulesOf } from '../sim/levels';
import { rungOf } from '../sim/rung';
import { PLAYER_RADIUS, type Player } from '../sim/sim';
import { KITS } from '../sim/kits';

export type MeleeId = 'bat' | 'machete' | 'sledge' | 'chainsaw' | 'katana' | 'sword' | 'hammer' | 'torch' | 'claws' | 'scythe' | 'chicken' | 'monowire' | 'twinwire' | 'longwire';
export const isMelee = (id: WeaponId): id is MeleeId => WEAPONS[id].kind === 'melee';

export interface Pose {
  /** The grip of the weapon, and where the weapon points */
  x: number; y: number; a: number;
  /** Visible share of its length: less than 1 when it points up or down */
  len: number;
  /** 0 = at the hip, 1 = above the head. From one half on, the weapon is drawn over the body. */
  lift: number;
  /** Torso: turn and shift */
  twist: number; lean: number; side: number;
  /** Where the hands hold the weapon, measured from the grip */
  right: number; left: number;
  /** 1 = the left hand is not at the weapon but at (fx, fy) */
  free: number; fx: number; fy: number;
  /** Where the claws in the left hand point */
  fa: number;
  /** How far the left foot is ahead of the right one */
  step: number;
}
const KEYS = ['x', 'y', 'a', 'len', 'lift', 'twist', 'lean', 'side', 'right', 'left', 'free', 'fx', 'fy', 'fa', 'step'] as const satisfies readonly (keyof Pose)[];

/** How a gun is held. The renderer moves it for recoil and reloading. */
export const gunPose = (): Pose => ({ x: 15, y: 0, a: 0, len: 1, lift: 0, twist: 0, lean: 0, side: 0, right: 0, left: 0, free: 0, fx: 0, fy: 0, fa: 0, step: 0 });
const pose = (p: Partial<Pose>): Pose => ({ ...gunPose(), ...p });

/** How long the weapon looks: things high up are closer to the camera. */
export const size = (p: Pick<Pose, 'lift'>): number => 1 + 0.2 * p.lift;

// ── Curves ─────────────────────────────────────────────────────────

/** A smooth curve through its points that never swings past them, so every overshoot is one somebody wanted. */
interface Curve { t: number[]; v: number[]; slope: number[] }

function curve(points: readonly (readonly [t: number, v: number])[]): Curve {
  const t = points.map((p) => p[0]), v = points.map((p) => p[1]), n = t.length;
  const rise = (i: number) => (v[i + 1]! - v[i]!) / (t[i + 1]! - t[i]!);
  // Off at full speed, because the hit does not wait, and to a gentle stop at the end
  const slope = t.map((_, i) => {
    if (i === 0) return rise(0);
    if (i === n - 1) return 0;
    const a = rise(i - 1), b = rise(i), h0 = t[i]! - t[i - 1]!, h1 = t[i + 1]! - t[i]!;
    return a * b <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
  });
  return { t, v, slope };
}

function at(c: Curve, t: number): number {
  const n = c.t.length;
  if (t <= 0) return c.v[0]!;
  if (t >= c.t[n - 1]!) return c.v[n - 1]!;
  let i = 0;
  while (t >= c.t[i + 1]!) i++;
  const h = c.t[i + 1]! - c.t[i]!, s = (t - c.t[i]!) / h, r = 1 - s;
  return r * r * ((1 + 2 * s) * c.v[i]! + s * h * c.slope[i]!) + s * s * ((3 - 2 * s) * c.v[i + 1]! - r * h * c.slope[i + 1]!);
}

/** One way to strike: from the rest pose through all key poses and back to it */
export interface Strike {
  curves: Record<keyof Pose, Curve>;
  /** Seconds until the rest pose is reached again */
  end: number;
  /** When the weapon arrives where the player aims */
  lands: number;
  /** While the weapon leaves a trail */
  trail: readonly [from: number, to: number];
  /** Done with what is in the left hand */
  left?: boolean;
}

/** turn: full turns the weapon has made at the end, so that it can go on round the back instead of returning the way it came. spin: the same for the whole body. from: where it begins if not in the rest pose. */
export function strike(rest: Readonly<Pose>, s: { end: number; lands: number; trail: readonly [number, number]; turn?: number; spin?: number; from?: Partial<Pose> }, keys: readonly (readonly [t: number, p: Partial<Pose>])[]): Strike {
  const last = { ...rest, a: rest.a + (s.turn ?? 0) * Math.PI * 2, twist: rest.twist + (s.spin ?? 0) * Math.PI * 2 };
  const curves = Object.fromEntries(KEYS.map((k) => [k, curve([
    [0, s.from?.[k] ?? rest[k]], ...keys.flatMap(([t, p]) => (p[k] === undefined ? [] : [[t, p[k]] as const])), [s.end, last[k]],
  ])])) as Record<keyof Pose, Curve>;
  return { curves, end: s.end, lands: s.lands, trail: s.trail };
}

// ── The weapons ────────────────────────────────────────────────────

/** Texture of a trail */
export type TrailLook = 'bat' | 'machete' | 'smear' | 'wave' | 'saw' | 'katana' | 'sword' | 'hammer' | 'torch' | 'claws' | 'scythe';

/** What a trail looks like. Levels change parts of it, see src/render/levels. */
export interface TrailStyle {
  look: TrailLook;
  /** Part of the weapon that leaves it, measured from the grip */
  from: number; to: number;
  /** Seconds it stays visible behind the weapon */
  keep: number;
  alpha: number;
  /** Colour, instead of the usual one of its look */
  tint?: number;
}
interface Move {
  rest: Pose;
  /** The attack interval in seconds this is made for. Shorter ones play it faster. */
  pace: number;
  /** Taken in turns while attacks follow each other closely */
  strikes: readonly Strike[];
  /** For attacks less than `under` seconds apart, which flow into each other without going back to the rest pose: from the right, and from the left where the one before may have ended */
  flow?: { under: number; strikes: readonly [Strike, Strike] };
  trail: TrailStyle;
}

/** Batter's stance: turned to the right, bat up behind the shoulder. A full swing round to the other shoulder, then over the head back. */
const BAT = pose({ x: 13, y: 12, a: 2.1, len: 0.76, lift: 0.8, twist: 0.5, lean: -2, side: 1, right: 7, left: 1.5 });
/** Held loosely to the right, the other hand in front as a guard. Short hacks from the elbow. */
const MACHETE = pose({ x: 13, y: 15, a: 1.05, len: 0.9, lift: 0.2, twist: 0.12, right: 3.5, free: 1, fx: 14, fy: -8 });
/** Shouldered. Comes straight over the head down on the ground, and has to be heaved up again. */
const SLEDGE = pose({ x: 17, y: 3, a: 2.72, len: 0.84, lift: 0.7, twist: 0.1, right: 17, left: 3 });
/** Sheathed at the left hip, the right hand waits at the hilt and the left one holds the scabbard. */
const KATANA = pose({ x: 13, y: -7, a: -2.72, len: 0.8, twist: -0.35, right: 6, free: 1, fx: 4, fy: -12 });
/** Low guard of a knight: hilt at the right hip, point ahead. The left arm belongs to the shield, without one it is a fist in front. */
const SWORD = pose({ x: 13, y: 14, a: 0.42, len: 0.94, lift: 0.1, twist: 0.12, free: 1, fx: 12, fy: -12 });
/** Drawn back over the right shoulder, ready for the next nail, which the left hand is holding. */
const HAMMER = pose({ x: 9, y: 18, a: 3.28, len: 0.62, lift: 0.9, twist: 0.3, lean: -1, right: 1, free: 1, fx: 17, fy: -6 });
/** Held up to see something. Waved across like at wolves, then the fire draws a loop above the hand. */
const TORCH = pose({ x: 21, y: 13, a: 0, len: 0.72, lift: 0.6, twist: -0.08, right: 1, free: 1, fx: 9, fy: -13 });
/** Both hands open in front, hunched. They strike in turns, each across to the other side. */
const CLAWS = pose({ x: 14, y: 14, a: -0.4, lean: 3, free: 1, fx: 14, fy: -14, fa: 0.4 });
/** Upright at the right side with the blade above the head. Reaps everything from the right to the left and drags it in. */
const SCYTHE = pose({ x: 13, y: 17, a: 0.4, len: 0.18, lift: 0.95, twist: 0.2, right: 16, left: -4, lean: -1 });

/** Dangles over to the left, head down */
const CHICKEN = pose({ x: 13, y: 5, a: -1.3, len: 0.95, lift: 0.3, twist: -0.1, right: 1, free: 1, fx: 12, fy: -14 });

/** The wires are part of the right arm: it hangs at the side, is held out ready, or is so heavy that it is carried low in front. What is seen of a strike is drawn by looks/wires.ts. */
const MONOWIRE = pose({ x: 15, y: 18, a: 0.3, twist: 0.2, side: 1, free: 1, fx: 15, fy: -10 });
const TWINWIRE = pose({ x: 20, y: 13, a: -0.1, lift: 0.1, twist: 0.1, lean: 1, free: 1, fx: 13, fy: -14 });
const LONGWIRE = pose({ x: 14, y: 20, a: 0.45, twist: 0.35, lean: -1, free: 1, fx: 17, fy: -4 });
/** A hand that is part of the arm, so there is no other one in that place */
export const grown = (id: WeaponId | null): boolean => id === 'claws' || (!!id && WEAPONS[id].cat === 'wire');
/** Where such a hand points: it goes on from the forearm, and bends at the wrist only so far */
export const wrist = (id: WeaponId, a: number, fore: number): number => { const off = Math.atan2(Math.sin(a - fore), Math.cos(a - fore)), most = id === 'longwire' ? 0.3 : 0.6; return fore + Math.max(-most, Math.min(most, off)); };
/** Nothing of a grip leaves a trail */
const NO_TRAIL: TrailStyle = { look: 'bat', from: 10, to: 30, keep: 0.05, alpha: 0 };

/** The strike of the other hand */
function mirrored(keys: readonly (readonly [number, Partial<Pose>])[]): (readonly [number, Partial<Pose>])[] {
  const flip = (v: number | undefined) => (v === undefined ? undefined : -v);
  return keys.map(([t, p]) => [t, Object.fromEntries(Object.entries({
    ...p, x: p.fx, y: flip(p.fy), a: flip(p.fa), fx: p.x, fy: flip(p.y), fa: flip(p.a), twist: flip(p.twist), side: flip(p.side), step: flip(p.step),
  }).filter(([, v]) => v !== undefined))] as const);
}
const RAKE: readonly (readonly [number, Partial<Pose>])[] = [
  [0.013, { x: 23, y: 22, a: 0.95, twist: 0.3, lean: 5, fx: 13, fy: -15, fa: 0.2 }],
  [0.034, { x: 38, y: 2, a: 0, twist: -0.4, lean: 10, fx: 6, fy: -17, fa: 0.5, step: 6 }],
  [0.052, { x: 25, y: -10, a: -1.05, twist: -0.6, lean: 7 }],
  [0.075, { x: 17, y: -11, a: -1.35, twist: -0.6, lean: 5, fx: 4, fy: -17, fa: 0.6 }],
  [0.12, { x: 13, y: 3, a: -0.9, twist: -0.25, lean: 4, step: 2 }],
];

/** The chicken on its way round, and where it is when the next round begins right away */
const BEHIND: Partial<Pose> = { x: 14, y: -9, a: -1.2, len: 0.95, lift: 0.4, twist: -0.4, lean: 1, step: 1 };
const ROUND: readonly (readonly [number, Partial<Pose>])[] = [
  [0.045, { x: 29, y: 1, a: 0, len: 1.04, lift: 0.1, twist: 0, lean: 8, step: 6 }],
  [0.075, { x: 21, y: 13, a: 1.05, len: 1, lift: 0.3, twist: 0.45, lean: 5 }],
  [0.13, { x: 9, y: 18, a: 2.3, len: 0.85, lift: 0.8, twist: 0.5, lean: 1 }],
  [0.22, { x: 5, y: 5, a: 3.9, len: 0.7, lift: 1, twist: 0.05, lean: -2, step: 2 }],
  [0.33, { ...BEHIND, a: -1.2 + Math.PI * 2 }],
];

const MOVES: Record<Exclude<MeleeId, 'chainsaw'>, Move> = {
  // Whirled around by its feet, once all the way round
  chicken: {
    rest: CHICKEN, pace: 0.34, trail: { look: 'bat', from: 14, to: 47, keep: 0.06, alpha: 0.5 },
    strikes: [strike(CHICKEN, { end: 0.32, lands: 0.045, trail: [0.004, 0.082], turn: 1 }, [
      [0.02, { x: 19, y: -9, a: -0.98, len: 1, lift: 0.3, twist: -0.4, lean: 4 }],
      [0.045, { x: 29, y: 1, a: 0, len: 1.04, lift: 0.1, twist: 0, lean: 8, step: 6 }],
      [0.075, { x: 21, y: 13, a: 1.05, len: 1, lift: 0.3, twist: 0.45, lean: 5 }],
      [0.13, { x: 9, y: 18, a: 2.3, len: 0.85, lift: 0.8, twist: 0.5, lean: 1 }],
      [0.22, { x: 5, y: 5, a: 3.9, len: 0.7, lift: 1, twist: 0.05, lean: -2, step: 2 }],
    ])],
    // Round and round without a stop in between
    flow: { under: 0.25, strikes: [
      strike(CHICKEN, { end: 0.52, lands: 0.045, trail: [0.004, 0.082], turn: 1 }, [[0.02, { x: 19, y: -9, a: -0.98, len: 1, lift: 0.3, twist: -0.4, lean: 4 }], ...ROUND]),
      strike(CHICKEN, { end: 0.52, lands: 0.045, trail: [0.004, 0.082], turn: 1, from: BEHIND }, ROUND),
    ] },
  },
  bat: {
    rest: BAT, pace: 0.8, trail: { look: 'bat', from: 16, to: 46, keep: 0.08, alpha: 0.6 },
    strikes: [strike(BAT, { end: 0.72, lands: 0.05, trail: [0.02, 0.092], turn: -1 }, [
      [0.028, { x: 20, y: 11, a: 1.02, len: 0.97, lift: 0.5, twist: 0.1, lean: 4 }],
      [0.05, { x: 27, y: 2, a: 0.03, len: 1, lift: 0.3, twist: -0.35, lean: 8, side: 0, step: 7 }],
      [0.075, { x: 24, y: -9, a: -0.98, len: 1, lift: 0.35, twist: -0.7, lean: 7 }],
      [0.12, { x: 13, y: -17, a: -1.95, len: 0.9, lift: 0.6, twist: -0.95, lean: 4, side: -2 }],
      [0.19, { x: 5, y: -16, a: -2.5, len: 0.72, lift: 0.85, twist: -1.05, lean: 2, step: 7 }],
      [0.28, { x: 4, y: -15, a: -2.65, len: 0.68, lift: 0.9, twist: -0.95, side: -1.5 }],
      [0.46, { x: 13, y: -2, a: -3.35, len: 0.56, lift: 1, twist: -0.2, lean: -1, step: 2 }],
      [0.62, { x: 15, y: 10, a: -4.05, len: 0.7, lift: 0.9, twist: 0.42, lean: -2 }],
    ])],
  },
  machete: {
    rest: MACHETE, pace: 0.23, trail: { look: 'machete', from: 20, to: 43, keep: 0.05, alpha: 0.75 },
    strikes: [
      strike(MACHETE, { end: 0.225, lands: 0.036, trail: [0.008, 0.066] }, [
        [0.016, { x: 21, y: 13, a: 0.86, len: 0.95, lift: 0.4, twist: 0.05, lean: 3 }],
        [0.036, { x: 28, y: 3, a: 0, len: 1.02, lift: 0.2, twist: -0.3, lean: 6, fx: 5, fy: -14, step: 6 }],
        [0.056, { x: 24, y: -7, a: -0.88, len: 1, twist: -0.55, lean: 5 }],
        [0.082, { x: 17, y: -9, a: -1.2, len: 0.8, lift: 0.4, twist: -0.5, fx: 2, fy: -14 }],
        [0.15, { x: 14, y: 5, a: 0.1, len: 0.5, lift: 1, twist: -0.1, lean: 1 }],
      ]),
      strike(MACHETE, { end: 0.225, lands: 0.052, trail: [0.026, 0.088] }, [
        [0.022, { x: 15, y: -7, a: -1.1, len: 0.6, lift: 0.8, twist: -0.4, lean: 1, fx: 6, fy: -14 }],
        [0.034, { x: 23, y: -7, a: -0.86, len: 0.95, lift: 0.4, twist: -0.35, lean: 4 }],
        [0.052, { x: 28, y: 2, a: 0, len: 1.02, lift: 0.2, twist: 0.05, lean: 6, step: 6 }],
        [0.072, { x: 24, y: 12, a: 0.88, len: 1, twist: 0.4, lean: 5 }],
        [0.105, { x: 15, y: 18, a: 1.5, len: 0.95, twist: 0.5, lean: 3, fx: 9, fy: -13 }],
      ]),
    ],
    flow: { under: 0.16, strikes: [
      strike(MACHETE, { end: 0.5, lands: 0.06, trail: [0.012, 0.15] }, [
        [0.06, { x: 22, y: 3, a: 0, len: 1.02, lift: 0.2, twist: -0.1, lean: 6, fx: 5, fy: -14, step: 6 }],
        [0.17, { x: 22, y: -8, a: -1.2, len: 1, twist: -0.5 }],
        [0.3, { x: 22, y: -8, a: -1.2, len: 1, lift: 0.2, twist: -0.5, lean: 6, fx: 5, fy: -14, step: 6 }],
      ]),
      strike(MACHETE, { end: 0.5, lands: 0.06, trail: [0.012, 0.15], from: { x: 22, y: -8, a: -1.2, len: 1, lift: 0.2, twist: -0.5, lean: 6, fx: 5, fy: -14, step: 6 } }, [
        [0.06, { x: 22, y: 3, a: 0, len: 1.02, lift: 0.2, twist: 0, lean: 6 }],
        [0.17, { x: 22, y: 14, a: 1.2, len: 1, twist: 0.35 }],
        [0.3, { x: 22, y: 14, a: 1.2, len: 1, lift: 0.2, twist: 0.35, lean: 6, fx: 5, fy: -14, step: 6 }],
      ]),
    ] },
  },
  sledge: {
    rest: SLEDGE, pace: 0.9, trail: { look: 'smear', from: 50, to: 68, keep: 0.05, alpha: 0.5 },
    strikes: [strike(SLEDGE, { end: 0.86, lands: 0.048, trail: [0, 0.048] }, [
      [0.016, { x: 9, y: -1, a: 2.35, len: 0.42, lift: 1, twist: 0.2, lean: 0, right: 15 }],
      [0.032, { x: 14, y: -5, a: 0.8, len: 0.34, lift: 1, twist: 0.05, lean: 5 }],
      [0.048, { x: 25, y: 0, a: 0, len: 1, lift: 0.1, twist: -0.12, lean: 11, right: 11, left: 2, step: 10 }],
      [0.075, { x: 23, y: 0, a: 0.05, len: 0.94, lift: 0.35, lean: 10 }],
      [0.115, { x: 25, y: 0, a: 0, len: 1, lift: 0.1, twist: -0.12, lean: 10.5 }],
      [0.25, { x: 24.5, y: 0, a: 0, len: 1, lift: 0.1, twist: -0.1, lean: 10, right: 11, left: 2, step: 10 }],
      [0.41, { x: 15, y: 1, a: 0.1, len: 0.92, lift: 0.25, twist: 0.05, lean: 2, right: 13 }],
      [0.53, { x: 10, y: -3, a: 0.3, len: 0.44, lift: 0.9, twist: 0.12, lean: -4, right: 21, left: 5, step: 3 }],
      [0.62, { x: 5, y: -7, a: 1.1, len: 0.22, lift: 1.1, twist: 0.15, lean: -4 }],
      [0.71, { x: 11, y: -1, a: 2.4, len: 0.5, lift: 1, twist: 0.2, lean: -1, right: 19 }],
      [0.79, { x: 17.5, y: 3, a: 2.8, len: 0.86, lift: 0.68, twist: 0.08, lean: 2, step: 0 }],
    ])],
  },
  katana: {
    rest: KATANA, pace: 0.34, trail: { look: 'katana', from: 22, to: 75, keep: 0.12, alpha: 1 },
    strikes: [strike(KATANA, { end: 0.52, lands: 0.046, trail: [0.027, 0.068], turn: 1 }, [
      [0.012, { x: 16, y: -9, a: -2.3, len: 0.92, lift: 0.2, twist: -0.4, lean: 3 }],
      [0.03, { x: 23, y: -8, a: -1.28, len: 1, twist: -0.2, lean: 8 }],
      [0.046, { x: 29, y: 2, a: 0, len: 1, lift: 0.15, twist: 0.25, lean: 10, side: 1, step: 10 }],
      [0.063, { x: 26, y: 16, a: 1.28, len: 1, twist: 0.6, lean: 8 }],
      [0.09, { x: 17, y: 23, a: 1.85, len: 0.98, twist: 0.75, lean: 7 }],
      [0.17, { x: 15, y: 24, a: 1.98, len: 0.97, lift: 0.15, twist: 0.78, lean: 7, side: 1.5, step: 10 }],
      [0.25, { x: 14, y: 20, a: 2.25, len: 0.85, lift: 0.6, twist: 0.6, lean: 5 }],
      [0.38, { x: 15, y: 3, a: 3.1, len: 0.6, lift: 1, twist: 0.05, lean: 1, step: 3 }],
      [0.47, { x: 15, y: -6, a: 3.45, len: 0.72, lift: 0.6, twist: -0.3 }],
    ])],
  },
  sword: {
    rest: SWORD, pace: 0.5, trail: { look: 'sword', from: 20, to: 64, keep: 0.07, alpha: 0.85 },
    // A wide cut out of a lunge. Then the blade goes up in front of the face like in a salute and sinks back into the guard.
    strikes: [strike(SWORD, { end: 0.48, lands: 0.046, trail: [0.018, 0.085] }, [
      [0.018, { x: 19, y: 17, a: 1.28, len: 1, lift: 0.15, twist: 0.4, lean: 5 }],
      [0.046, { x: 30, y: 3, a: 0, len: 1, lift: 0.1, twist: -0.25, lean: 11, fx: 5, fy: -15, step: 12 }],
      [0.066, { x: 26, y: -7, a: -1.12, len: 1, twist: -0.55, lean: 10 }],
      [0.09, { x: 20, y: -12, a: -1.5, len: 0.98, lift: 0.1, twist: -0.7, lean: 9 }],
      [0.18, { x: 18, y: -13, a: -1.62, len: 0.95, lift: 0.15, twist: -0.72, lean: 8, fx: 3, fy: -15, step: 11 }],
      [0.29, { x: 20, y: -1, a: -0.6, len: 0.36, lift: 0.95, twist: -0.15, lean: 2, fx: 8, fy: -14, step: 4 }],
      [0.35, { x: 19, y: 3, a: -0.1, len: 0.3, lift: 1, twist: 0, lean: 0 }],
    ])],
  },
  hammer: {
    rest: HAMMER, pace: 0.5, trail: { look: 'hammer', from: 24, to: 42, keep: 0.06, alpha: 0.75 },
    // Down and across, then it bounces and drives the nail in with two short taps.
    strikes: [strike(HAMMER, { end: 0.47, lands: 0.044, trail: [0.018, 0.078] }, [
      [0.018, { x: 20, y: 16, a: 1.05, len: 1, lift: 0.4, twist: 0.2, lean: 5 }],
      [0.044, { x: 34, y: 2, a: 0, len: 1, lift: 0.05, twist: -0.3, lean: 10, fx: 7, fy: -14, step: 7 }],
      [0.062, { x: 25, y: -7, a: -0.95, len: 1, twist: -0.5, lean: 8 }],
      [0.08, { x: 20, y: -9, a: -1.2, len: 0.96, lift: 0.15, twist: -0.5, lean: 7 }],
      [0.13, { x: 20, y: 3, a: -0.35, len: 0.6, lift: 0.8, twist: -0.1, lean: 5, fx: 20, fy: -5, step: 5 }],
      [0.175, { x: 24, y: 1, a: -0.12, len: 0.98, lift: 0.1, twist: -0.22, lean: 8, fx: 23, fy: -6 }],
      [0.225, { x: 20, y: 4, a: -0.3, len: 0.66, lift: 0.65, twist: -0.08, lean: 5 }],
      [0.265, { x: 24, y: 1, a: -0.12, len: 0.98, lift: 0.1, twist: -0.2, lean: 7, fx: 23, fy: -6, step: 5 }],
      [0.36, { x: 14, y: 12, a: 1.5, len: 0.42, lift: 1, twist: 0.12, lean: 1 }],
    ])],
  },
  torch: {
    rest: TORCH, pace: 0.36, trail: { look: 'torch', from: 16, to: 44, keep: 0.09, alpha: 0.9 },
    strikes: [strike(TORCH, { end: 0.35, lands: 0.042, trail: [0.018, 0.08], turn: 1 }, [
      [0.018, { x: 22, y: -8, a: -1.15, len: 1, lift: 0.3, twist: -0.4, lean: 4, fx: 4, fy: -15 }],
      [0.042, { x: 33, y: 1, a: 0, len: 1, lift: 0, twist: 0, lean: 8, step: 7 }],
      [0.062, { x: 25, y: 12, a: 1, len: 1, twist: 0.35, lean: 6 }],
      [0.085, { x: 18, y: 17, a: 1.3, len: 0.95, lift: 0.2, twist: 0.45, lean: 5 }],
      [0.15, { x: 13, y: 19, a: 2.3, len: 0.62, lift: 0.8, twist: 0.4, lean: 2, fx: 10, fy: -14, step: 4 }],
      [0.215, { x: 14, y: 16, a: 3.7, len: 0.42, lift: 1, twist: 0.2, lean: 0 }],
      [0.28, { x: 18, y: 14, a: 5.2, len: 0.52, lift: 0.9, twist: 0 }],
    ])],
  },
  claws: {
    rest: CLAWS, pace: 0.17, trail: { look: 'claws', from: 5, to: 27, keep: 0.055, alpha: 0.95 },
    strikes: [
      strike(CLAWS, { end: 0.165, lands: 0.034, trail: [0.008, 0.07] }, RAKE),
      { ...strike(CLAWS, { end: 0.165, lands: 0.034, trail: [0.008, 0.07] }, mirrored(RAKE)), left: true },
    ],
  },
  // From the right to the left and back again, with the thread behind it: the arm turns where the thread does, see `sweep` in WEAPONS
  monowire: {
    rest: MONOWIRE, pace: 0.5, trail: NO_TRAIL,
    strikes: [strike(MONOWIRE, { end: 0.47, lands: 0.055, trail: [0, 0.055] }, [
      [0.02, { x: 24, y: 19, a: 0.5, lift: 0.2, twist: 0.3, lean: 4, step: 3 }],
      [0.075, { x: 31, y: 5, a: -0.1, lift: 0.25, twist: -0.1, lean: 8, side: 0, fx: 8, fy: -14, step: 7 }],
      [0.13, { x: 25, y: -7, a: -0.8, lift: 0.3, twist: -0.4, lean: 6, fx: 5, fy: -16, step: 7 }],
      [0.19, { x: 31, y: 5, a: 0.1, lift: 0.25, twist: -0.05, lean: 8, step: 7 }],
      [0.26, { x: 23, y: 20, a: 0.7, lift: 0.2, twist: 0.35, lean: 5, fx: 11, fy: -12, step: 4 }],
    ])],
  },
  // Wider, out of the whole shoulder
  twinwire: {
    rest: TWINWIRE, pace: 0.55, trail: NO_TRAIL,
    strikes: [strike(TWINWIRE, { end: 0.52, lands: 0.055, trail: [0, 0.055] }, [
      [0.02, { x: 19, y: 23, a: 0.9, lift: 0.2, twist: 0.5, lean: 3, step: 3 }],
      [0.08, { x: 31, y: 5, a: -0.1, lift: 0.3, twist: -0.1, lean: 9, fx: 6, fy: -16, step: 8 }],
      [0.14, { x: 21, y: -11, a: -1.2, lift: 0.3, twist: -0.6, lean: 6, fx: 2, fy: -18, step: 8 }],
      [0.2, { x: 31, y: 5, a: 0.1, lift: 0.3, twist: 0, lean: 9, step: 8 }],
      [0.28, { x: 18, y: 24, a: 1.1, lift: 0.2, twist: 0.55, lean: 4, fx: 11, fy: -14, step: 4 }],
    ])],
  },
  // With the whole back: the arm is as heavy as it looks, and takes its time to come down again
  longwire: {
    rest: LONGWIRE, pace: 1.05, trail: NO_TRAIL,
    strikes: [strike(LONGWIRE, { end: 0.98, lands: 0.058, trail: [0, 0.058] }, [
      [0.025, { x: 25, y: 18, a: 0.35, lift: 0.3, twist: 0.4, lean: 5, step: 5 }],
      [0.09, { x: 32, y: 5, a: 0, lift: 0.3, twist: -0.1, lean: 11, fx: 19, fy: -5, step: 11 }],
      [0.17, { x: 29, y: -3, a: -0.35, lift: 0.3, twist: -0.4, lean: 11, fx: 15, fy: -11, step: 11 }],
      [0.26, { x: 32, y: 6, a: 0, lift: 0.3, twist: -0.05, lean: 11, step: 11 }],
      [0.34, { x: 27, y: 15, a: 0.35, lift: 0.25, twist: 0.3, lean: 9, fx: 18, fy: -5, step: 9 }],
      [0.6, { x: 19, y: 21, a: 0.6, lift: 0.1, twist: 0.45, lean: 3, step: 4 }],
    ])],
  },
  scythe: {
    rest: SCYTHE, pace: 0.6, trail: { look: 'scythe', from: 46, to: 81, keep: 0.08, alpha: 0.85 },
    strikes: [strike(SCYTHE, { end: 0.575, lands: 0.05, trail: [0.021, 0.088] }, [
      [0.021, { x: 10, y: 15, a: 2, len: 0.6, lift: 0.3, twist: 0.6, lean: 2, right: 22, left: 3 }],
      [0.05, { x: 24, y: 2, a: 0, len: 0.94, lift: 0.05, twist: -0.25, lean: 9, side: 0, right: 13, left: 2, step: 9 }],
      [0.08, { x: 9, y: -10, a: -2, len: 1, lift: 0, twist: -1, lean: 3, side: -2, right: 13 }],
      [0.12, { x: 2, y: -11, a: -2.2, len: 0.97, twist: -1.1, lean: -1, right: 12 }],
      [0.2, { x: 0, y: -10, a: -2.2, len: 0.95, lift: 0.1, twist: -1.1, lean: -4, right: 12, left: 2, step: 6 }],
      [0.33, { x: 5, y: -3, a: -1.45, len: 0.72, lift: 0.6, twist: -0.55, lean: -4 }],
      [0.46, { x: 13, y: 11, a: -0.2, len: 0.28, lift: 1, twist: 0.08, lean: -2, right: 15, left: -3, step: 0 }],
    ])],
  },
};

/** At the hip, idling. The chainsaw attacks without a break, so it has a second pose instead of a strike. */
const SAW = pose({ x: 11, y: 8, a: -0.5, len: 0.86, lift: 0.1, twist: 0.2, right: -4, left: 7 });
/** Pushed forward with stretched arms */
const SAWING = pose({ x: 23, y: 1, a: 0, len: 1, lift: 0.1, twist: -0.05, lean: 8, right: -4, left: 7, step: 7 });
/** Seconds until the saw is fully pushed forward, and until it is back at the hip */
const SAW_OUT = 0.07, SAW_BACK = 0.34;

export const restPose = (id: MeleeId): Readonly<Pose> => (id === 'chainsaw' ? SAW : MOVES[id].rest);

/** Seconds between two attacks of a player with this weapon, like in the simulation */
export function attackInterval(p: Player, id: WeaponId): number {
  const slot = p.weapons[1].id === id && p.weapons[0].id !== id ? 1 : 0, own = p.weapons[slot], tier = own.id === id ? rungOf(own) : 1;
  // Weapons out of crates are as fast in everybody's hands
  const fast = isPrize(id) ? 1 : attackRate(p.stats.attackSpeed) * (KITS[p.char]?.haste?.(p) ?? 1);
  return Math.max(MIN_COOLDOWN, weaponAt(id, tier).cooldown / (fast * (rulesOf(id, tier).rate?.(p, slot) ?? 1) * (p.rage > 0 ? 1.4 : 1) * rushRate(p)));
}

// ── The animation of one player ────────────────────────────────────

/**
 * How much faster than it is made for a blow is played at most, until its trail is over. What a quick attack has no time for is the way
 * back: the next blow begins on it. Wires are as fast as in the rules, which move the thread.
 */
const QUICKEST = 1.25;
/** And the way back at most so much quicker than the attack, to be there in time */
const BACK = 1.6;
/** Attacks up to this many intervals apart are a series */
const SERIES = 1.8;
/** Seconds for changing the weapon, like the pause before it can attack */
export const CHANGE = 0.1;
/** Seconds in which a strike leaves the pose behind that it started from */
export const CHAIN = 0.045;

export interface Motion {
  /** What is on the screen now */
  readonly pose: Pose;
  weapon: WeaponId | null;
  /** Seconds since the last attack, and how much faster than normal it is played */
  t: number;
  rate: number;
  /** Which of the strikes, or another one: one that only this level of the weapon has, or one that flows into the next */
  turn: number;
  own: Strike | null;
  /** What this level of the weapon changes about the trail */
  style: Partial<TrailStyle> | null;
  /** Chainsaw: seconds it goes on without another attack, how far it is pushed forward, and since when */
  hold: number;
  push: number;
  sawing: number;
  clock: number;
  /** Difference to the pose from which the current move started. It fades within `fade` seconds. */
  readonly gap: Pose;
  since: number;
  fade: number;
}

export const createMotion = (): Motion => ({
  pose: gunPose(), weapon: null, t: Infinity, rate: 1, turn: 0, own: null, style: null, hold: 0, push: 0, sawing: 0, clock: 0, gap: gunPose(), since: Infinity, fade: 1,
});

/** Back to the rest pose at once, for somebody who was not on the screen. */
export function resetMotion(m: Motion): void {
  m.weapon = null;
  m.t = m.since = Infinity;
  m.hold = m.push = m.sawing = 0;
}

const ease = (s: number) => s * s * (3 - 2 * s);
/** Share of the gap that is left */
const remains = (m: Motion, since: number) => (since >= m.fade ? 0 : 1 - ease(since / m.fade));

const strikeOf = (m: Motion, id: Exclude<MeleeId, 'chainsaw'>): Strike => m.own ?? MOVES[id].strikes[m.turn]!;

/** How much of a strike is over t seconds after the attack, in the time it is made for */
function spent(m: Motion, t: number): number {
  const id = m.weapon as MeleeId;
  if (t === Infinity || id === 'chainsaw' || m.rate <= QUICKEST || WEAPONS[id].cat === 'wire') return t * m.rate;
  const { trail: [, stop], end } = strikeOf(m, id), blow = stop / QUICKEST, back = Math.min(m.rate * BACK, Math.max(m.rate, (end - stop) / Math.max(0.01, end / m.rate - blow)));
  return t <= blow ? t * QUICKEST : stop + (t - blow) * back;
}
/** The same the other way round, for the trail: how long after the attack that is */
const after = (m: Motion, part: number): number => part / (m.weapon && WEAPONS[m.weapon].cat === 'wire' ? m.rate : Math.min(QUICKEST, m.rate));

/** Where the animation is without the gap */
function target(m: Motion, k: keyof Pose, t: number): number {
  if (m.weapon === 'chainsaw') return sawAt(m, k, 0);
  const s = strikeOf(m, m.weapon as Exclude<MeleeId, 'chainsaw'>);
  return at(s.curves[k], Math.min(spent(m, t), s.end));
}

/** ago: seconds before now, for the trail */
function sawAt(m: Motion, k: keyof Pose, ago: number): number {
  const s = ease(m.push), v = SAW[k] + (SAWING[k] - SAW[k]) * s, c = m.clock - ago, w = m.sawing - ago;
  // The motor shakes all the time, more under load. Sawing itself is a bite to both sides and back and forth.
  const shake = 0.35 + 0.75 * s;
  switch (k) {
    case 'x': return v + shake * 0.8 * Math.sin(c * 151) + s * 2.5 * Math.sin(w * 22);
    case 'y': return v + shake * 0.8 * Math.sin(c * 127 + 1) + s * 8 * Math.sin(w * 15);
    case 'a': return v + shake * 0.022 * Math.sin(c * 139 + 2) + s * 0.42 * Math.sin(w * 15);
    case 'twist': return v + s * 0.34 * Math.sin(w * 15);
    case 'lean': return v + s * 0.35 * Math.sin(c * 113) + s * 1.2 * Math.sin(w * 22);
    default: return v;
  }
}

/** A new move starts now, from wherever everything is on the screen. */
function leave(m: Motion, seconds: number, gun?: Readonly<Pose>): void {
  for (const k of KEYS) m.gap[k] = m.pose[k] - (gun ? gun[k] : target(m, k, m.t));
  // The short way round
  for (const k of ['a', 'twist'] as const) m.gap[k] -= Math.round(m.gap[k] / (Math.PI * 2)) * Math.PI * 2;
  m.since = 0;
  m.fade = seconds;
}

/** Another weapon in the hands. gun: how it is held if it is one */
function take(m: Motion, id: WeaponId, gun?: Readonly<Pose>): void {
  const before = m.weapon;
  m.weapon = id;
  m.t = Infinity;
  m.turn = 0;
  m.own = null;
  m.hold = m.push = m.sawing = 0;
  if (before === null) {
    m.since = Infinity;
    Object.assign(m.pose, gun ?? restPose(id as MeleeId));
    return;
  }
  if (isMelee(before) || !gun) leave(m, CHANGE, gun);
}

/** Attacks so quick after each other that nobody goes back to the rest pose in between */
export const flows = (id: WeaponId, interval: number): boolean => isMelee(id) && id !== 'chainsaw' && interval < (MOVES[id].flow?.under ?? 0);

/** The player attacks. interval: seconds until they can do it again. busy: the left hand holds something else, a shield. own: a strike that only this level of the weapon has */
export function attack(m: Motion, id: WeaponId, interval: number, busy = false, own: Strike | null = null): void {
  if (!isMelee(id)) return;
  if (m.weapon !== id) take(m, id);
  if (id === 'chainsaw') { m.hold = Math.max(0.12, interval * 1.6); return; }
  const { pace, strikes, flow } = MOVES[id];
  m.turn = m.t < interval * SERIES ? (m.turn + 1) % strikes.length : 0;
  if (busy && strikes[m.turn]!.left) m.turn = 0;
  // Nobody winds up when there is no time for it: from the side where the weapon is by now
  m.own = own ?? (flow && flows(id, interval) ? flow.strikes[m.pose.y < 0 ? 1 : 0] : null);
  m.rate = Math.min(SWEEP_RATE, Math.max(1, pace / interval));
  m.t = 0;
  leave(m, CHAIN);
}

/** Goes on by dt seconds, 0 changes nothing. gun: the pose for everything that is not a melee weapon. True in the moment a strike lands. */
export function advance(m: Motion, id: WeaponId, dt: number, gun: Readonly<Pose>): boolean {
  const melee = isMelee(id);
  if (m.weapon !== id) take(m, id, melee ? undefined : gun);
  const before = melee ? spent(m, m.t) : 0;
  m.t += dt; m.since += dt; m.clock += dt; m.hold -= dt;
  if (id === 'chainsaw') {
    m.push = Math.min(1, Math.max(0, m.push + (m.hold > 0 ? dt / SAW_OUT : -dt / SAW_BACK)));
    m.sawing = m.push > 0 ? m.sawing + dt : 0;
  }
  const w = remains(m, m.since);
  for (const k of KEYS) m.pose[k] = (melee ? target(m, k, m.t) : gun[k]) + (w ? m.gap[k] * w : 0);
  if (!melee || id === 'chainsaw') return false;
  const { lands } = strikeOf(m, id);
  return before < lands && spent(m, m.t) >= lands;
}

/** Position of the hands: right x, right y, left x, left y */
export function hands(p: Pose, out: number[]): void {
  const k = p.len * size(p), c = Math.cos(p.a) * k, s = Math.sin(p.a) * k;
  out[0] = p.x + c * p.right;
  out[1] = p.y + s * p.right;
  out[2] = (p.x + c * p.left) * (1 - p.free) + p.fx * p.free;
  out[3] = (p.y + s * p.left) * (1 - p.free) + p.fy * p.free;
}

// ── Trails ─────────────────────────────────────────────────────────

/** A trail is a ribbon with this many pieces. Each cut across it is an inner and an outer point, the newest cut comes first. */
export const PIECES = 24;
export interface Trail { look: TrailLook; alpha: number; points: Float32Array }
export const createTrail = (): Trail => ({ look: 'bat', alpha: 0, points: new Float32Array((PIECES + 1) * 4) });

/** Seconds the shock wave of the sledgehammer runs over the ground */
const WAVE = 0.16;
const reach = (id: MeleeId) => WEAPONS[id].range + PLAYER_RADIUS;

/** What the strike has swept over just now. It is calculated from the movement itself and needs no memory. alpha is 0 if there is nothing. */
export function trail(m: Motion, out: Trail): void {
  out.alpha = 0;
  const id = m.weapon;
  if (!id || !isMelee(id)) return;
  if (id === 'chainsaw') {
    // The bar leaves a blur behind while it bites
    const span = Math.min(m.sawing, 0.1);
    if (m.push > 0) ribbon(out, 'saw', 0.5 * ease(m.push), 14, 53, (k, i) => sawAt(m, k, span * i));
    return;
  }
  const move = MOVES[id], s = strikeOf(m, id), now = spent(m, m.t), pace = Math.min(QUICKEST, m.rate);
  if (id === 'sledge' && now >= s.lands) {
    // The hammer comes down in one place, the shock wave shows how far it hits
    const k = (now - s.lands) / WAVE, r = reach(id) * (0.6 + 0.4 * (1 - (1 - Math.min(1, k)) ** 4));
    if (k < 1) fan(out, 'wave', WEAPONS.sledge.arc / 2, r - 30, r, 0.9 * (1 - k * k));
    return;
  }
  const { look, from, to, keep, alpha } = { ...move.trail, ...m.style }, [start, stop] = s.trail;
  // At a high rate it stays as long as ever, otherwise nobody would see it
  const head = Math.min(now, stop), tail = Math.max(start, now - keep * pace);
  if (tail >= head) return;
  ribbon(out, look, alpha * Math.min(1, (stop - now) / (keep * pace) + 1), from, to, (part, i) => {
    const k = s.left ? OTHER[part] : part, t = after(m, head + (tail - head) * i);
    return target(m, k, t) + m.gap[k] * remains(m, m.since - (m.t - t));
  });
}

/** Where the claws of the left hand are found in a pose */
const OTHER = { x: 'fx', y: 'fy', a: 'fa', len: 'len', lift: 'lift' } as const;

/** Follows a part of the weapon. value: the pose, from i = 0 now to i = 1 at the end of the trail */
function ribbon(out: Trail, look: TrailLook, alpha: number, from: number, to: number, value: (k: 'x' | 'y' | 'a' | 'len' | 'lift', i: number) => number): void {
  out.look = look;
  out.alpha = alpha;
  for (let n = 0; n <= PIECES; n++) {
    const i = n / PIECES, x = value('x', i), y = value('y', i), a = value('a', i), l = value('len', i) * size({ lift: value('lift', i) }), c = Math.cos(a) * l, s = Math.sin(a) * l;
    out.points[n * 4] = x + c * from; out.points[n * 4 + 1] = y + s * from;
    out.points[n * 4 + 2] = x + c * to; out.points[n * 4 + 3] = y + s * to;
  }
}

/** A piece of a ring around the player */
function fan(out: Trail, look: TrailLook, half: number, inner: number, outer: number, alpha: number): void {
  out.look = look;
  out.alpha = alpha;
  for (let i = 0; i <= PIECES; i++) {
    const a = half * ((2 * i) / PIECES - 1), c = Math.cos(a), s = Math.sin(a);
    out.points[i * 4] = c * inner; out.points[i * 4 + 1] = s * inner;
    out.points[i * 4 + 2] = c * outer; out.points[i * 4 + 3] = s * outer;
  }
}
