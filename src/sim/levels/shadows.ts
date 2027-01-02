/** Vanish: Smoke Bomb, Footsteps, Borrowed Time, Night Falls. Clone: Shadow Boxing, Parting Gift, Two Places, Three Shadows. See docs/levels.md. */
import { BACKSTAB, CLONE, gearScale, type AbilityId } from '../content';
import { foes } from '../duel';
import { SOURCE, SOURCES } from '../tally';
import { BTN_PRIMARY, BTN_SECONDARY, visible, type Player, type Sim } from '../sim';
import { addZone, type Unit } from '../units';
import { mark, marked, shoot, show, splash } from './toolbox';
import type { AbilityLevels, Strike } from './types';
import { unitLevel } from '.';
import { hypot } from '../hypot';

/** Kinds of the form events */
export const VANISHED = { smoke: 1, step: 2, slash: 3, borrow: 4, night: 5 } as const;
export const CLONED = { echo: 1, gift: 2 } as const;

/** Whoever stands where somebody vanishes: how far, for how long */
export const SMOKE = { r: 115, stun: 0.8 };
/** Marks on the way: how close, how many, how long they last, how far the blow reaches, and its share of the damage */
export const STEPS = { near: 34, most: 3, seconds: 9, reach: 520, damage: 0.9 };
/** Hidden again after a kill: for how long, and how often each time */
export const BORROW = { seconds: 1, most: 2 };
/** In the arena the night is smaller */
const NIGHT_DUEL = 120;

/** p.stock of vanish: marks on the way in the lowest two bits, above them how often time was borrowed */
export const steps = (p: Player): number => (p.abilities[0].id === 'vanish' ? p.stock[0] & 3 : 0);
const borrowed = (p: Player): number => p.stock[0] >> 2;

/** At night every blade of this player hits whoever stands there as from behind */
export const atNight = (sim: Sim, p: Player, x: number, y: number): boolean =>
  sim.zones.some((z) => z.kind === 'night' && !foes(sim.players[z.owner]!, p) && hypot(z.x - x, z.y - y) < z.r);

function smoke(sim: Sim, p: Player, tier: number): void {
  p.stock[0] = 0;
  show(sim, 'vanish', tier, VANISHED.smoke, { x: p.x, y: p.y, player: p.id });
  splash(sim, { of: 'vanish', by: p.id, x: p.x, y: p.y, r: SMOKE.r, dmg: 0, stun: SMOKE.stun, duel: 0 });
}
/** Quietly past them */
function walkPast(sim: Sim, p: Player): void {
  if (sim.replica || p.vanish <= 0 || borrowed(p) || steps(p) >= STEPS.most) return;
  sim.forNear(p.x, p.y, STEPS.near, (z) => {
    if (steps(p) >= STEPS.most || marked(sim, z, p.id, 'vanish')) return;
    mark(sim, z, p.id, 'vanish', STEPS.seconds);
    p.stock[0]++;
    show(sim, 'vanish', p.abilities[0].tier, VANISHED.step, { x: sim.zx[z]!, y: sim.zy[z]!, n: steps(p), player: p.id });
  });
}
/** The first blow out of hiding also falls on everybody with a mark, whatever weapon it is */
function pounce(s: Strike, dmg: number): void {
  const { sim, p, def } = s;
  if (p.ambush <= 0 || !steps(p)) return;
  p.stock[0] &= ~3;
  sim.forNear(p.x, p.y, STEPS.reach, (z) => {
    if (!marked(sim, z, p.id, 'vanish')) return;
    sim.zmark[z] = sim.zmarkt[z] = 0;
    const x = sim.zx[z]!, y = sim.zy[z]!, a = Math.atan2(y - p.y, x - p.x), full = dmg * (def.pellets ?? 1) * BACKSTAB.factor * STEPS.damage;
    show(sim, 'vanish', p.abilities[0].tier, VANISHED.slash, { x, y, a, player: p.id });
    sim.events.push({ t: 'stab', x, y, a, dmg: full });
    sim.hurtZombie(z, full, Math.cos(a) * 60, Math.sin(a) * 60, p.id, false, false, SOURCE.vanish);
  });
}

/** Everybody this clone could strike */
function victim(sim: Sim, u: Unit, range: number): { x: number; y: number } | null {
  let best = range, found: { x: number; y: number } | null = null;
  const look = (x: number, y: number) => { const d = hypot(x - u.x, y - u.y); if (d < best && !sim.map.walled(u.x, u.y, x, y)) { best = d; found = { x, y }; } };
  sim.forNear(u.x, u.y, range, (z) => look(sim.zx[z]!, sim.zy[z]!));
  for (const o of sim.players) if (visible(o) && foes(o, sim.players[u.owner]!)) look(o.x, o.y);
  return found;
}
const shadows = (sim: Sim, p: Player): Unit[] => sim.units.filter((u) => u.owner === p.id && (u.kind === 'decoy' || u.kind === 'double'));
/** What the owner has in the hand strikes from there as well */
const box = (share: number) => (s: Strike, dmg: number): void => {
  const { sim, p, def } = s;
  for (const u of shadows(sim, p)) {
    const melee = def.kind === 'melee', reach = melee ? def.range! + 14 : Math.min(def.range!, 420), to = victim(sim, u, reach);
    if (!to) continue;
    u.face = Math.atan2(to.y - u.y, to.x - u.x);
    if (melee) {
      show(sim, 'clone', unitLevel(sim, u, 'clone'), CLONED.echo, { x: u.x, y: u.y, a: u.face, n: reach, player: p.id });
      splash(sim, { of: 'clone', by: p.id, x: u.x, y: u.y, r: reach, dmg: dmg * share, fade: 0, knock: def.knock * share, cone: [u.face, def.arc! / 2] });
      continue;
    }
    // One of them, however many the hand throws, and without what its level can do
    const x = u.x + Math.cos(u.face) * 20, y = u.y + Math.sin(u.face) * 20;
    sim.volley(p, { ...def, pellets: 1 }, u.face, dmg * share * (def.pellets ?? 1), def.knock * share, x, y, SOURCE[s.id]);
    sim.events.push({ t: 'shot', x, y, a: u.face, weapon: s.id, player: -1 });
  }
};

/** Stars that fly out of the bursting clone */
const GIFT = { stars: 6, each: 4, speed: 640, range: 270, damage: 0.45 };
const gift = (stars: number, share: number) => (sim: Sim, u: Unit): void => {
  const p = sim.players[u.owner]!, tier = unitLevel(sim, u, 'clone'), dmg = sim.damageOf(p, CLONE.damage * u.power * gearScale(sim.wave), 'other') * GIFT.damage * share;
  show(sim, 'clone', tier, CLONED.gift, { x: u.x, y: u.y, a: u.face, n: stars, player: u.owner });
  for (let n = 0; n < stars; n++) shoot(sim, { of: 'clone', tier, by: u.owner, x: u.x, y: u.y, a: u.face + (n / stars) * Math.PI * 2, speed: GIFT.speed, range: GIFT.range, dmg, knock: 60, pierce: 1 });
};
/** Bit of a clone's state, next to its level: its place has been swapped once already */
export const SWAPPED = 8;
/** Three of them: how far the others stand to the sides, and what each burst still does: together about as much as one */
export const THREE = { side: 74, burst: 0.34 };

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  vanish: {
    levels: [
      {},
      { used: smoke },
      { carried: walkPast, strikes: pounce },
      {
        reaped(sim, p, slot, _z, by) {
          if (slot || by !== p.id || p.ambush <= 0 || p.vanish > 0 || borrowed(p) >= BORROW.most) return;
          p.vanish = BORROW.seconds;
          p.stock[0] += 4;
          show(sim, 'vanish', p.abilities[0].tier, VANISHED.borrow, { x: p.x, y: p.y, player: p.id });
        },
        // Borrowed time does not have to be used up: striking again ends it
        lapses: (p, pressed) => borrowed(p) > 0 && !!(pressed & (BTN_PRIMARY | BTN_SECONDARY)),
      },
      {
        used(sim, p, tier) {
          smoke(sim, p, tier);
          show(sim, 'vanish', tier, VANISHED.night, { x: p.x, y: p.y, player: p.id });
          const z = addZone(sim, p, 'night', p.x, p.y, 1);
          if (z && sim.arena) z.r = NIGHT_DUEL;
        },
      },
    ],
  },
  clone: {
    levels: [
      {},
      { strikes: box(0.25) },
      { falls: gift(GIFT.stars, 1) },
      // The swaps are in kits/ninja.ts, with a second one from here on
      { strikes: box(0.28) },
      { strikes: (s, dmg) => box(s.sim.arena ? 0.25 : 0.2)(s, dmg), falls: gift(GIFT.each, 0.5) },
    ],
    replay(sim, e) {
      if (e.kind !== CLONED.gift) return;
      for (let n = 0; n < e.n; n++) sim.spawnBullet(e.x, e.y, e.a + (n / e.n) * Math.PI * 2, GIFT.speed, GIFT.range / GIFT.speed, 0, 0, 1, 0, Math.max(0, e.player), false, false, SOURCES.indexOf('clone'), e.tier, 0);
    },
  },
};
