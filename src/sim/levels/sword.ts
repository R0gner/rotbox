/** Sword: Whirling Blade or Lunge, Oathblade or Counter, Dawnbringer. See docs/levels.md. */
import { ZONES, type WeaponId } from '../content';
import { shieldOf } from '../kits/shield';
import { foes } from '../duel';
import { PLAYER_RADIUS, TICK, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addZone } from '../units';
import { daze, mark, marked, radiusOf, shoot, show, splash, unmark } from './toolbox';
import type { Strike, WeaponLevels } from './types';

/** Bits of Strike.mode: the third cut in a row goes all the way around, or it is a thrust */
export const WHIRL = 1, LUNGE = 2;
export const SWORD = { dawn: 1, parry: 2 } as const;

/** Cuts in a row, and seconds without one after the pause of the weapon that break the row */
const ROW = { cuts: 3, rest: 0.7 };
const SPIN = { arc: Math.PI * 2, knock: 2.4, damage: 1.18 };
/** The thrust: how narrow and how much further, and how much harder it is for the first one it meets */
export const THRUST = { arc: 0.6, range: 1.75, damage: 1, first: 2.2 };
/** Counter: how close somebody has to be to be about to bite, how many at once, how long they are stopped and open, and what the next cut does to them */
const PARRY = { reach: 16, most: 3, stun: 0.7, seconds: 2.5, open: 1.8, duel: 0.25 };
/** The crescent that flies ahead: share of the damage of the cut, how far and how fast, and where it begins */
const CRESCENT = { damage: 0.3, range: 170, speed: 640, from: 44 };
/** The great sword: how far ahead and how wide it comes down, share of the damage of a cut, seconds in the air, share for the arena */
const DAWN = { ahead: 88, r: 95, damage: 0.95, air: 0.55, knock: 60, duel: 0.6 };
/** Share of a full shield that comes back per second on hallowed ground */
const HALLOW = 0.12;

const damage = (s: Strike) => s.sim.damageOf(s.p, s.def.damage, 'melee') * s.boost;

function crescent(s: Strike): void {
  if (s.mode & WHIRL) return;
  const { sim, p } = s, cx = Math.cos(p.face), cy = Math.sin(p.face);
  shoot(sim, { of: 'sword', tier: s.tier, by: p.id, x: p.x + cx * CRESCENT.from, y: p.y + cy * CRESCENT.from, a: p.face, speed: CRESCENT.speed, range: CRESCENT.range, dmg: damage(s) * s.power * CRESCENT.damage, knock: 40, pierce: 99 });
}

function dawn(s: Strike): void {
  const { sim, p } = s, x = p.x + Math.cos(p.face) * DAWN.ahead, y = p.y + Math.sin(p.face) * DAWN.ahead;
  show(sim, 'sword', s.tier, SWORD.dawn, { x, y, a: p.face, player: p.id, seen: true });
  if (sim.replica) return;
  splash(sim, { of: 'sword', by: p.id, x, y, r: DAWN.r, dmg: (damage(s) / (s.mode & WHIRL ? SPIN.damage : THRUST.damage)) * s.power * DAWN.damage, fade: 0.3, knock: DAWN.knock, air: DAWN.air, duel: DAWN.duel });
  sim.zones = sim.zones.filter((z) => z.kind !== 'hallow' || z.owner !== p.id);
  addZone(sim, p, 'hallow', x, y, 1);
}

/** On hallowed ground the shield gets its strength back, also a raised one */
function hallowed(sim: Sim, p: Player): void {
  const shield = sim.replica || p.guard < 0 ? null : shieldOf(p);
  if (!shield || p.guard >= shield.max || !sim.zones.some((z) => z.kind === 'hallow' && z.owner === p.id && Math.hypot(z.x - p.x, z.y - p.y) < z.r + ZONES.hallow.radius * 0.2)) return;
  p.guard = Math.min(shield.max, p.guard + shield.max * HALLOW * TICK);
}

/** Both forms of level II make something of the third cut in a row */
const row = (third: number) => (s: Strike): void => {
  const { beat } = s.p;
  beat[s.slot] = (beat[s.slot] + 1) % ROW.cuts;
  if (!beat[s.slot]) s.mode |= third;
};
const breaks = (_sim: Sim, p: Player, slot: 0 | 1): void => { if (p.weaponCd[slot] < -ROW.rest) p.beat[slot] = 0; };

/** What a cut has to remember while it goes through everybody: whom the thrust meets first, and how many attacks it has broken off */
const minds = new WeakMap<Strike, { first: number; parried: number }>();
function mindOf(s: Strike): { first: number; parried: number } {
  let mind = minds.get(s);
  if (mind) return mind;
  minds.set(s, (mind = { first: -1, parried: 0 }));
  if (!(s.mode & LUNGE)) return mind;
  const { sim, p, def } = s;
  let near = Infinity;
  sim.forNear(p.x, p.y, def.range! + PLAYER_RADIUS, (z, d) => {
    const a = Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x) - p.face;
    if (d >= near || sim.zhp[z]! <= 0 || (d > 34 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > def.arc! / 2) || sim.map.walled(p.x, p.y, sim.zx[z]!, sim.zy[z]!)) return;
    near = d; mind!.first = z;
  });
  return mind;
}

/** A brute or a boss that winds up or charges, and everybody who is close enough to bite */
const attacks = (sim: Sim, p: Player, z: number): boolean =>
  sim.zstate[z]! > 0 || (sim.zstun[z]! <= 0 && Math.hypot(sim.zx[z]! - p.x, sim.zy[z]! - p.y) < radiusOf(sim, z) + PLAYER_RADIUS + PARRY.reach);

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  sword: {
    levels: [
      {},
      {
        power: 1.22,
        attack: row(WHIRL),
        shape(s) {
          if (!(s.mode & WHIRL)) return;
          s.def.arc = SPIN.arc;
          s.def.knock *= SPIN.knock;
          s.boost *= SPIN.damage;
        },
        carried: breaks,
        or: {
          power: 1.07,
          attack: row(LUNGE),
          shape(s) {
            if (!(s.mode & LUNGE)) return;
            s.def.arc = THRUST.arc;
            s.def.range! *= THRUST.range;
            s.boost *= THRUST.damage;
          },
          cut: (s, z) => (s.mode & LUNGE && mindOf(s).first === z ? THRUST.first : 1),
          carried: breaks,
        },
      },
      {
        power: [1.3, 1.1], stats: { girth: 24, enters: true }, swung: crescent,
        or: {
          power: [1.1, 0.95],
          cut(s, z) {
            const { sim, p } = s, mind = mindOf(s);
            if (marked(sim, z, p.id, 'sword')) { unmark(sim, z); return PARRY.open; }
            if (mind.parried >= PARRY.most || !attacks(sim, p, z)) return 1;
            mind.parried++;
            sim.zstate[z] = sim.replica ? sim.zstate[z]! : 0;
            daze(sim, z, PARRY.stun);
            mark(sim, z, p.id, 'sword', PARRY.seconds);
            show(sim, 'sword', s.tier, SWORD.parry, { x: sim.zx[z]!, y: sim.zy[z]!, a: p.face, player: p.id });
            return 1;
          },
          // The same against a player who is attacking right now
          swung(s) {
            const { sim, p } = s;
            if (sim.replica) return;
            for (const o of sim.players) {
              if (!o.alive || o.using <= 0 || !foes(o, p) || Math.hypot(o.x - p.x, o.y - p.y) > s.def.range! + PLAYER_RADIUS || sim.map.walled(p.x, p.y, o.x, o.y)) continue;
              sim.strike(o, p.id, damage(s) * s.power * PARRY.duel, p.x, p.y, { source: SOURCE.sword, stun: PARRY.stun / 2 });
              show(sim, 'sword', s.tier, SWORD.parry, { x: o.x, y: o.y, a: p.face, player: p.id });
            }
          },
        },
      },
      {
        power: [1.32, 1.2, 1.15, 0.98],
        swung(s) { if (s.mode & (WHIRL | LUNGE)) dawn(s); },
        carried: hallowed,
      },
    ],
  },
};
