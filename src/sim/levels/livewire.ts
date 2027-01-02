/** Swing: Hot Line, Grand Exit, Wrecking Ball, Ring of Fire. Pole: Afterglow, Electric Fence, Half a Dozen, Timber. How both work is in src/sim/kits/livewire.ts. See docs/levels.md. */
import { BURN, RING, ROUND, abilityPower, gearScale, isBoss, type AbilityId, type WeaponId } from '../content';
import { heat, ignite } from '../burn';
import { foes, scald } from '../duel';
import { PLAYER_RADIUS, TICK, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addZone, hurtUnit, type Unit } from '../units';
import { rulesOf, unitLevel } from '.';
import { LIVE, POLE, daze, radiusOf, show, splash } from './toolbox';
import type { AbilityLevels } from './types';
import { hypot } from '../hypot';

/** Seconds the ring stays on somebody */
export const LINGER = 1;
/** Hot Line and Electric Fence: half of how wide the wire is, and ticks between two looks at who touches it */
const HOT = { half: 8, every: 4 };
/** The crack at the end of a swing */
export const EXIT = { r: 120, damage: 24, knock: 260 };
/** Whoever is in the way of the swing: how close, damage, for how long they lie, and how hard it throws them */
export const BALL = { r: 34, damage: 16, stun: 0.5, knock: 420 };
/** The crack of a pole that falls */
export const TIMBER = { r: 175, damage: 34, knock: 300 };
/** Two rings touch if the poles are no further apart */
export const SPAN = 2 * (RING.radius + RING.half);

const fire = (sim: Sim, p: Player, id: 'swing' | 'pylon', tier: number, duel = false) => heat(p, id as WeaponId) * abilityPower(tier) * (duel ? 1 : gearScale(sim.wave));
const strength = (sim: Sim, p: Player, tier: number, damage: number) => sim.damageOf(p, damage * abilityPower(tier) * gearScale(sim.wave), 'other');
function light(sim: Sim, z: number, p: Player, id: 'swing' | 'pylon', tier: number): void { ignite(sim, z, BURN[id]!.seconds, fire(sim, p, id, tier), p.id, SOURCE[id], 1); }

/** Everybody who touches the wire between two places catches fire */
function singe(sim: Sim, p: Player, id: 'swing' | 'pylon', tier: number, a: { x: number; y: number }, b: { x: number; y: number }): void {
  const dx = b.x - a.x, dy = b.y - a.y, far = hypot(dx, dy) || 1, cx = dx / far, cy = dy / far;
  const on = (x: number, y: number, r: number) => { const along = (x - a.x) * cx + (y - a.y) * cy; return along > 0 && along < far && Math.abs((x - a.x) * cy - (y - a.y) * cx) < HOT.half + r; };
  sim.forNear(a.x + dx / 2, a.y + dy / 2, far / 2, (z) => { if (on(sim.zx[z]!, sim.zy[z]!, radiusOf(sim, z) * 0.7)) light(sim, z, p, id, tier); });
  for (const o of sim.players) if (o.alive && foes(o, p) && on(o.x, o.y, PLAYER_RADIUS)) scald(o, p, SOURCE[id], BURN[id]!.seconds, fire(sim, p, id, tier, true));
}

function hotLine(sim: Sim, p: Player, tier: number): void {
  if (!sim.replica && sim.tick % HOT.every === 0) singe(sim, p, 'swing', tier, { x: p.hubX, y: p.hubY }, p);
}
function ball(sim: Sim, p: Player, tier: number): void {
  if (sim.replica) return;
  const dmg = strength(sim, p, tier, BALL.damage);
  sim.forNear(p.x, p.y, BALL.r, (z) => {
    // Whoever lies there has had their share
    if (sim.zstun[z]! > 0 || sim.zhp[z]! <= 0 || isBoss(sim.ztype[z]!)) return;
    const a = Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x);
    daze(sim, z, BALL.stun);
    show(sim, 'swing', tier, LIVE.ball, { x: sim.zx[z]!, y: sim.zy[z]!, a, player: p.id });
    sim.hurtZombie(z, dmg, Math.cos(a) * BALL.knock, Math.sin(a) * BALL.knock, p.id, false, false, SOURCE.swing);
  });
  for (const o of sim.players) if (o.alive && foes(o, p) && o.stun === 0 && hypot(o.x - p.x, o.y - p.y) < BALL.r) sim.strike(o, p.id, sim.damageOf(p, BALL.damage * abilityPower(tier), 'other'), p.x, p.y, { source: SOURCE.swing, knock: BALL.knock, stun: BALL.stun });
}
function ablaze(sim: Sim, p: Player, tier: number, seconds: number): void {
  if (Math.abs(seconds - ROUND) >= TICK / 2) return;
  show(sim, 'swing', tier, LIVE.blaze, { x: p.hubX, y: p.hubY, player: p.id, seen: true });
  addZone(sim, p, 'blaze', p.hubX, p.hubY, abilityPower(tier));
}

/** How many poles may stand at a level */
export const mostPoles = (tier: number, arena = false): number => (rulesOf('pylon', tier).stands ?? RING.poles) - (arena ? RING.fewer : 0);
/** The poles joined to each other: pairs of the same owner whose rings touch, each once */
export function joined(sim: Sim): [Unit, Unit][] {
  const all = sim.units.filter((u) => u.kind === 'pylon' && unitLevel(sim, u, 'pylon') >= 3);
  return all.flatMap((u, n) => all.slice(n + 1).filter((o) => o.owner === u.owner && hypot(o.x - u.x, o.y - u.y) <= SPAN).map((o): [Unit, Unit] => [u, o]));
}
/** Bosses walk right over it */
function stands(sim: Sim, u: Unit): void {
  sim.forNear(u.x, u.y, 12, (z) => { if (isBoss(sim.ztype[z]!)) hurtUnit(sim, u, u.max); });
}
function fence(sim: Sim, u: Unit): void {
  stands(sim, u);
  if (sim.tick % HOT.every) return;
  const p = sim.players[u.owner]!;
  for (const [a, b] of joined(sim)) if (a === u) singe(sim, p, 'pylon', unitLevel(sim, u, 'pylon'), a, b);
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  swing: {
    levels: [
      {},
      { swings: hotLine },
      {
        landed(sim, p) {
          const { tier } = p.abilities[0], { x, y } = p;
          show(sim, 'swing', tier, LIVE.crack, { x, y, player: p.id, seen: true });
          splash(sim, { of: 'swing', by: p.id, x, y, r: EXIT.r, dmg: strength(sim, p, tier, EXIT.damage), knock: EXIT.knock, burn: [BURN.swing!.seconds, fire(sim, p, 'swing', tier)] });
        },
      },
      { swings(sim, p, tier) { hotLine(sim, p, tier); ball(sim, p, tier); } },
      {
        swings(sim, p, tier, seconds) { hotLine(sim, p, tier); ball(sim, p, tier); ablaze(sim, p, tier, seconds); },
        lies(sim, z, tier) {
          if ((sim.tick & 7) !== 0) return true;
          const p = sim.players[z.owner]!, on = (x: number, y: number, r: number) => Math.abs(hypot(x - z.x, y - z.y) - RING.radius) < RING.half * 0.6 + r;
          sim.forNear(z.x, z.y, RING.radius + RING.half, (i) => { if (on(sim.zx[i]!, sim.zy[i]!, radiusOf(sim, i) * 0.6)) light(sim, i, p, 'swing', tier); });
          for (const o of sim.players) if (o.alive && foes(o, p) && on(o.x, o.y, PLAYER_RADIUS)) scald(o, p, SOURCE.swing, BURN.swing!.seconds, fire(sim, p, 'swing', tier, true));
          return true;
        },
      },
    ],
  },
  pylon: {
    levels: [
      { act: stands },
      { lingers: LINGER },
      { act: fence },
      { stands: RING.poles + 1 },
      {
        falls(sim, u) {
          const tier = unitLevel(sim, u, 'pylon'), p = sim.players[u.owner]!, { x, y } = u;
          show(sim, 'pylon', tier, POLE.whip, { x, y, player: p.id });
          splash(sim, { of: 'pylon', by: p.id, x, y, r: TIMBER.r, dmg: strength(sim, p, tier, TIMBER.damage), knock: TIMBER.knock, burn: [BURN.pylon!.seconds, fire(sim, p, 'pylon', tier)] });
        },
      },
    ],
  },
};
