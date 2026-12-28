/** Bow, crossbow, triple bow, leap, the dog and the dive roll. See docs/levels.md. */
import { DOG, DUEL, LEAP, ROLL, WEAPONS, ZONES, ZOMBIES, Z_LOOTER, abilityPower, byTier, isHeavy, levelPower, unit, type AbilityId, type WeaponId } from '../content';
import { foes } from '../duel';
import { PLAYER_RADIUS, TICK, angleDiff, tumbling, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, addZone, type Zone } from '../units';
import { formAt, rungOf, tierIn } from '../rung';
import { CHILL, MOST, SHAKEN } from './limits';
import { beatOf, chain, chill, daze, mark, radiusOf, setBeat, shatter, shoot, show, splash, unmark } from './toolbox';
import { rulesOf } from '.';
import type { AbilityLevels, WeaponLevels } from './types';

const tierOf = (p: Player, id: AbilityId): number => p.abilities.find((a) => a.id === id)?.tier ?? 0;
const rulesFor = (p: Player, id: AbilityId) => rulesOf(id, tierOf(p, id));
const placeOf = (sim: Sim, id: number): number => sim.zid.subarray(0, sim.zn).indexOf(id);
const flown = (sim: Sim, b: number): number => sim.bmax[b]! - sim.blife[b]!;
/** Share of the way from a to b at which c is, in units, and how far beside it */
const along = (x: number, y: number, cx: number, cy: number, tx: number, ty: number) => ({ on: (tx - x) * cx + (ty - y) * cy, off: (tx - x) * cy - (ty - y) * cx });

// ── Bow ───────────────────────────────────────────────────────────

/** Bits of the mode: let go at the right moment, an arrow that bursts and one of its splinters, a shot that calls the stag, and the stag */
export const PERFECT = 1, WHOLE = 4, SPLINTER = 8, HUNT = 16, STAG = 32;
export const BOW_FORM = { third: 1, stag: 2, burst: 3 } as const;
/** II, Hawkeye: how long after the full draw it is perfect, and how much harder it hits */
export const SWEET = { ticks: 17, damage: 1.5 };
/** III, Third Strike: seconds until the ones before are forgotten, and how much harder the third one in the same body hits. duel: nobody is marked in the arena, there every arrow hits so much harder */
export const THIRD = { arrows: 3, seconds: 20, damage: 3, duel: 1.5 };
/** III, Shatterstar: how many splinters all around, how far and how fast they fly, and the share of the damage */
export const SHARDS = { n: 5, range: 135, speed: 620, share: 0.3 };
/** IV: every so many full draws the stag runs along the way of the arrow. half: how wide it is */
export const DEER = { every: 3, speed: 560, range: 430, half: 34, share: 0.24, push: 460, stun: 0.5, duel: 0.5 };

/** Ticks since the bow is drawn all the way, and whether it is the moment to let go */
export const sweet = (p: Player, slot: 0 | 1): boolean => { const n = beatOf(p, slot, 2); return n > 0 && n <= SWEET.ticks && !formAt(rungOf(p.weapons[slot]), 2); };
/** Draws it without getting slower */
export const runs = (p: Player, slot: 0 | 1): boolean => { const rung = rungOf(p.weapons[slot]); return p.charge > 0 && tierIn(rung) >= 2 && !!formAt(rung, 2); };
const AROUND = Array.from({ length: SHARDS.n }, (_, i) => ((i + 0.5) / SHARDS.n) * Math.PI * 2);
/** Two arrows stay in somebody, the third one hits as hard as three */
function third(sim: Sim, b: number, z: number): number {
  const by = sim.bowner[b]!;
  if (sim.bmode[b]! & STAG || mark(sim, z, by, 'bow', THIRD.seconds) < THIRD.arrows) return 1;
  unmark(sim, z);
  show(sim, 'bow', sim.blevel[b]!, BOW_FORM.third, { x: sim.zx[z]!, y: sim.zy[z]!, n: THIRD.arrows, player: by });
  return THIRD.damage;
}
/** Everybody it runs over in this tick is thrown aside, each of them once */
function trample(sim: Sim, b: number): void {
  const x = sim.bx[b]!, y = sim.by[b]!, v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!), cx = sim.bvx[b]! / v, cy = sim.bvy[b]! / v, by = sim.bowner[b]!, step = v * TICK;
  const aside = (off: number) => Math.atan2(cy, cx) - (Math.sign(off) || 1) * 1.25;
  sim.forNear(x, y, DEER.half + step + 30, (z) => {
    const { on, off } = along(x, y, cx, cy, sim.zx[z]!, sim.zy[z]!);
    if (sim.bpierce[b]! < 0 || sim.zhp[z]! <= 0 || on < 0 || on >= step || Math.abs(off) > DEER.half + radiusOf(sim, z) * 0.5) return;
    sim.bpierce[b]!--;
    const a = aside(off);
    daze(sim, z, DEER.stun);
    sim.hurtZombie(z, sim.bdmg[b]!, Math.cos(a) * DEER.push, Math.sin(a) * DEER.push, by, false, false, SOURCE.bow);
  });
  if (sim.replica) return;
  for (const o of sim.players) {
    const { on, off } = along(x, y, cx, cy, o.x, o.y);
    if (o.alive && foes(o, sim.players[by]!) && on >= 0 && on < step && Math.abs(off) < DEER.half + PLAYER_RADIUS) sim.strike(o, by, sim.bdmg[b]! * DEER.duel, x, y, { source: SOURCE.bow, knock: DEER.push, stun: DEER.stun });
  }
}

const bow: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'moment', facts: { often: 'moment', window: SWEET.ticks, hit: SWEET.damage },
      power: 1.14,
      carried(_sim, p, slot) { setBeat(p, slot, 2, p.active === slot && p.charge >= 1 ? beatOf(p, slot, 2) + 1 : 0); },
      attack(s) { if (s.p.charge >= 1 && sweet(s.p, s.slot)) s.mode |= PERFECT; },
      shape(s) { if (s.mode & PERFECT) s.boost *= SWEET.damage; },
      or: { purpose: 'move', facts: { move: 1 }, power: 1.4, brisk: runs },
    },
    {
      purpose: 'one', preview: { seconds: 3.4 }, facts: { same: THIRD.arrows, hit: THIRD.damage, lasts: THIRD.seconds }, duel: { same: null, often: 1, hit: THIRD.duel, lasts: null },
      power: [0.9, 1.22],
      wounds: third,
      shape(s) { if (s.sim.arena) s.boost *= THIRD.duel; },
      or: {
        purpose: 'many', facts: { often: 1, extra: [SHARDS.n, SHARDS.share], reach: SHARDS.range },
        power: [0.97, 1.23],
        attack(s) { s.mode |= WHOLE; },
        ends(sim, b) {
          if (!(sim.bmode[b]! & WHOLE)) return;
          show(sim, 'bow', sim.blevel[b]!, BOW_FORM.burst, { x: sim.bx[b]!, y: sim.by[b]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
          shatter(sim, b, { of: 'bow', angles: AROUND, speed: SHARDS.speed, range: SHARDS.range, share: SHARDS.share, mode: SPLINTER, knock: 60 });
        },
        // Nothing whole is left of it
        dry: (sim, b) => (sim.bmode[b]! & (WHOLE | SPLINTER)) > 0,
      },
    },
    {
      purpose: 'many', preview: { after: 1 },
      facts: { draws: DEER.every, extra: [1, DEER.share], reach: DEER.range, targets: MOST, stun: DEER.stun, bosses: DEER.stun * SHAKEN.boss }, duel: { extra: [1, DEER.share * DEER.duel], targets: null },
      power: [1.36, 1.54, 1.17, 1.48],
      attack(s) {
        if (s.p.charge < 1) return;
        const n = (beatOf(s.p, s.slot, 4) + 1) % DEER.every;
        setBeat(s.p, s.slot, 4, n);
        if (!n) s.mode |= HUNT;
      },
      fly(sim, b) {
        const mode = sim.bmode[b]!, tier = sim.blevel[b]!;
        if (mode & STAG) { trample(sim, b); return; }
        if (!(mode & HUNT) || flown(sim, b) > TICK * 1.5) return;
        const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!);
        shoot(sim, { of: 'bow', tier, by: sim.bowner[b]!, x: sim.bx[b]!, y: sim.by[b]!, a, speed: DEER.speed, range: DEER.range, dmg: (sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1)) * DEER.share, pierce: MOST - 1, mode: STAG });
        show(sim, 'bow', tier, BOW_FORM.stag, { x: sim.bx[b]!, y: sim.by[b]!, a, player: sim.bowner[b]! });
      },
      clears: (sim, b) => (sim.bmode[b]! & STAG) > 0,
    },
  ],
};

// ── Crossbow ──────────────────────────────────────────────────────

/** Bits of the mode: carrying somebody (II A), quick crank (II B), tripwire (III A), first strike (III B), and the giant ballista bolt (IV) */
export const CARGO = 1, CRANK = 2, WIRED = 4, FIRST = 8, HUGE = 16;
export const BOLT = { nailed: 1, trip: 2, burst: 3, strung: 4, first: 5 } as const;
/** II A: how long both of them hang there, and what it does to each on top, as a share of the bolt */
export const NAIL = { seconds: 1.2, share: 0.25 };
/** II B: how many times as fast it winds up and fires */
export const SPEEDY = { rate: 1.35 };
/** III A: how long the wire holds, how long it may get and how many it trips. again: who has just fallen gets over it unharmed for so long */
export const WIRE = { long: 1000, trips: 12, seconds: 0.7, up: 0.11, again: 1.5, every: 3 };
/** III B: whoever is still unhurt takes twice as much, and half as much extra in the arena */
export const OPENING = { damage: 2, duelExtra: 0.5 };
/** IV: half the width of the bolt, how many hang on it at most, and the blast at the end of its way */
export const HAUL = { half: 20, most: 6, behind: 46, blast: 85, share: 0.35 };
/** Players who were still unhurt right before a First Strike bolt checked for hits this tick */
const freshFoes = new WeakMap<Sim, number>();

function nail(sim: Sim, p: Player, x: number, y: number, whom: readonly number[], tier: number, extra: number): void {
  if (sim.replica) return;
  show(sim, 'crossbow', tier, BOLT.nailed, { x, y, a: Math.atan2(y - p.y, x - p.x), n: whom.length, player: p.id });
  for (const z of whom) {
    sim.zkx[z] = sim.zky[z] = 0;
    daze(sim, z, NAIL.seconds);
    if (extra) sim.hurtZombie(z, extra, 0, 0, p.id, false, false, SOURCE.crossbow);
  }
}
function string(sim: Sim, p: Player, x: number, y: number, tier: number): void {
  if (sim.replica) return;
  const fresh = sim.zones.find((z) => z.kind === 'wire' && z.owner === p.id && z.life > ZONES.wire.life - 0.15);
  if (fresh) { fresh.x = x; fresh.y = y; fresh.life = ZONES.wire.life; fresh.power = WIRE.trips; return; }
  sim.zones = sim.zones.filter((z) => z.kind !== 'wire' || z.owner !== p.id);
  addZone(sim, p, 'wire', x, y, WIRE.trips);
  show(sim, 'crossbow', tier, BOLT.strung, { x, y, player: p.id });
}
/** From the anchor to its owner, wherever they go. Whoever is in its way falls. */
function wire(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || (sim.tick + p.id) % WIRE.every) return;
  const w = sim.zones.find((z) => z.kind === 'wire' && z.owner === p.id);
  if (!w) return;
  const rung = rungOf(p.weapons[slot]), dx = w.x - p.x, dy = w.y - p.y, long = Math.hypot(dx, dy), cx = dx / (long || 1), cy = dy / (long || 1);
  if (long > WIRE.long) { w.life = 0; return; }
  const under = (x: number, y: number, r: number) => { const { on, off } = along(p.x, p.y, cx, cy, x, y); return on > 24 && on < long - 24 && Math.abs(off) < r; };
  const fall = (x: number, y: number) => { w.power--; show(sim, 'crossbow', rung, BOLT.trip, { x, y, a: Math.atan2(cy, cx), player: p.id }); if (w.power <= 0) w.life = 0; };
  sim.forNear(p.x + dx / 2, p.y + dy / 2, long / 2 + 20, (z) => {
    if (w.power <= 0 || sim.zchill[z]! > 0 || sim.zstun[z]! > WIRE.up || sim.zrise[z]! > 0 || sim.zair[z]! > 0 || !under(sim.zx[z]!, sim.zy[z]!, radiusOf(sim, z) * 0.6)) return;
    // Getting up again they limp for a moment, and that also keeps them from falling over it for ever
    if (sim.zstun[z]! > 0) { chill(sim, z, WIRE.again); return; }
    daze(sim, z, WIRE.seconds);
    fall(sim.zx[z]!, sim.zy[z]!);
  });
  for (const o of sim.players) {
    if (w.power <= 0 || !o.alive || !foes(o, p) || !under(o.x, o.y, PLAYER_RADIUS)) continue;
    sim.strike(o, p.id, 1, p.x, p.y, { source: SOURCE.crossbow, stun: WIRE.seconds });
    fall(o.x, o.y);
    w.power = w.life = 0;
  }
}
/** Pulls somebody along with the bolt */
function drag(sim: Sim, b: number, z: number): void {
  sim.map.collide(sim.bx[b]!, sim.by[b]!, Math.min(18, radiusOf(sim, z)));
  sim.zx[z] = sim.map.ox; sim.zy[z] = sim.map.oy;
  sim.zkx[z] = sim.zky[z] = 0;
  daze(sim, z, 0.1);
}
/** The bolt of the ballista takes everybody with it. Whoever is too heavy, a crate and a barrel end its way. Runs on clients as well, where it only moves the bolt. */
function haul(sim: Sim, b: number): void {
  const x = sim.bx[b]!, y = sim.by[b]!, v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!), cx = sim.bvx[b]! / v, cy = sim.bvy[b]! / v, step = v * TICK, far = flown(sim, b) * v, by = sim.bowner[b]!;
  let stop = false;
  sim.forNear(x, y, HAUL.behind + step + 30, (z) => {
    if (sim.zhp[z]! <= 0 || sim.zrise[z]! > 0) return;
    const r = radiusOf(sim, z), heavy = isHeavy(sim.ztype[z]!) && sim.ztype[z] !== Z_LOOTER, { on, off } = along(x, y, cx, cy, sim.zx[z]!, sim.zy[z]!);
    if (Math.abs(off) > HAUL.half + r) return;
    if (on < r * 0.6) {
      // Already hanging on it
      if (sim.replica || heavy || on < -Math.min(HAUL.behind, far)) return;
      sim.map.collide(sim.zx[z]! + cx * step, sim.zy[z]! + cy * step, Math.min(18, r));
      sim.zx[z] = sim.map.ox; sim.zy[z] = sim.map.oy;
      sim.zkx[z] = sim.zky[z] = 0;
      daze(sim, z, 0.12);
      return;
    }
    if (stop || on >= step + r * 0.6) return;
    sim.bcount[b]!++;
    const fresh = (sim.bmode[b]! & FIRST) > 0 && sim.zhp[z] === sim.zmax[z];
    if (fresh) show(sim, 'crossbow', sim.blevel[b]!, BOLT.first, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(cy, cx), player: by });
    sim.hurtZombie(z, sim.bdmg[b]! * (fresh ? OPENING.damage : 1), cx, cy, by, sim.bcrit[b] === 1, false, SOURCE.crossbow);
    if (heavy || sim.bcount[b]! >= HAUL.most) { stop = true; return; }
    if (sim.replica || sim.zhp[z]! <= 0) return;
    // Behind the tip, one after the other
    const back = 10 + (sim.bcount[b]! % 4) * 9, side = ((sim.bcount[b]! % 3) - 1) * 9;
    sim.map.collide(x + cx * (step - back) - cy * side, y + cy * (step - back) + cx * side, Math.min(18, r));
    sim.zx[z] = sim.map.ox; sim.zy[z] = sim.map.oy;
    sim.zkx[z] = sim.zky[z] = 0;
    daze(sim, z, 0.12);
  });
  const ahead = (o: { x: number; y: number }, r: number) => { const { on, off } = along(x, y, cx, cy, o.x, o.y); return on > 0 && on < step + r && Math.abs(off) < HAUL.half + r; };
  if (sim.crates.some((c) => c.hp > 0 && ahead(c, 14)) || sim.barrels.some((c) => c.hp > 0 && ahead(c, 14))) stop = true;
  for (const u of sim.units) if (!unit(u.kind).flat && sim.players[u.owner]?.team !== sim.players[by]?.team && ahead(u, unit(u.kind).radius)) stop = true;
  for (const o of sim.players) if (o.alive && foes(o, sim.players[by]!) && o.dash <= 0 && o.fly <= 0 && ahead(o, PLAYER_RADIUS)) {
    const fresh = (sim.bmode[b]! & FIRST) > 0 && o.hp >= o.stats.maxHp;
    if (fresh) show(sim, 'crossbow', sim.blevel[b]!, BOLT.first, { x: o.x, y: o.y, a: Math.atan2(cy, cx), player: by });
    if (!sim.replica) sim.strike(o, by, sim.bdmg[b]! * (fresh ? 1 + OPENING.duelExtra : 1), x, y, { source: SOURCE.crossbow, crit: sim.bcrit[b] === 1, knock: sim.bknock[b]! });
    stop = true;
  }
  // Not quite nothing: it still goes to where it hit, and its end is up to stops()
  if (stop) sim.blife[b] = TICK * 0.5;
}
function burst(sim: Sim, b: number): void {
  const p = sim.players[sim.bowner[b]!];
  if (sim.replica || !p) return;
  const tier = sim.blevel[b]!, x = sim.bx[b]!, y = sim.by[b]!, dmg = (sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1)) * HAUL.share;
  show(sim, 'crossbow', tier, BOLT.burst, { x, y, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: p.id });
  sim.explode(x, y, HAUL.blast, dmg, p.id, false, SOURCE.crossbow);
  const left: number[] = [];
  sim.forNear(x, y, HAUL.blast * 0.7, (z) => { if (sim.zhp[z]! > 0 && left.length < MOST) left.push(z); });
  nail(sim, p, x, y, left, tier, 0);
  if (sim.bmode[b]! & WIRED) string(sim, p, x, y, tier);
}

const crossbow: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'safe', preview: { who: 'row', far: 95, sturdy: 2 },
      facts: { often: 1, extra: [1, NAIL.share], stun: NAIL.seconds, bosses: 'none' }, duel: { often: null, extra: null, stun: null },
      power: 1.28,
      hit(sim, b, z, dead) {
        const p = sim.players[sim.bowner[b]!], mode = sim.bmode[b]!;
        if (!p || mode & HUGE || sim.bcount[b]! >= 2) return false;
        const heavy = isHeavy(sim.ztype[z]!);
        if (mode & CARGO) {
          const first = placeOf(sim, sim.lastMet(b, 1));
          sim.bmode[b] = mode & ~CARGO;
          sim.bcount[b] = 2;
          nail(sim, p, sim.zx[z]!, sim.zy[z]!, [first, z].filter((i) => i >= 0 && sim.zhp[i]! > 0), sim.blevel[b]!, (sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1)) * NAIL.share);
          return false;
        }
        if (dead || heavy) return false;
        sim.bmode[b] = mode | CARGO;
        sim.bcount[b] = 1;
        sim.zkx[z] = sim.zky[z] = 0;
        // Nailed to something is the least it wants, so it does not run out of strength on the way
        sim.bpierce[b] = Math.max(1, sim.bpierce[b]!);
        return false;
      },
      fly(sim, b) {
        if (sim.replica || sim.bmode[b]! & HUGE || !(sim.bmode[b]! & CARGO)) return;
        const z = placeOf(sim, sim.lastMet(b));
        if (z < 0 || sim.zhp[z]! <= 0) { sim.bmode[b]! &= ~CARGO; sim.bcount[b] = 2; return; }
        drag(sim, b, z);
      },
      stops(sim, b, why) {
        const p = sim.players[sim.bowner[b]!], z = !(sim.bmode[b]! & HUGE) && sim.bmode[b]! & CARGO && !sim.replica ? placeOf(sim, sim.lastMet(b)) : -1;
        if (!p || z < 0 || why !== 'wall') return false;
        sim.bmode[b]! &= ~CARGO;
        sim.bcount[b] = 2;
        nail(sim, p, sim.zx[z]!, sim.zy[z]!, [z], sim.blevel[b]!, (sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1)) * NAIL.share);
        return false;
      },
      or: {
        purpose: 'speed', facts: { rate: SPEEDY.rate },
        power: 0.9,
        rate: () => SPEEDY.rate,
        attack(s) { s.mode |= CRANK; },
      },
    },
    {
      purpose: 'many',
      facts: { often: 1, reach: WIRE.long, targets: WIRE.trips, stun: WIRE.seconds, lasts: ZONES.wire.life, bosses: WIRE.seconds * SHAKEN.boss }, duel: { targets: 1 },
      power: [1.56, 1.05],
      attack(s) { s.mode |= WIRED; },
      hit(sim, b, z) {
        const p = sim.players[sim.bowner[b]!];
        if (p && !(sim.bmode[b]! & HUGE)) string(sim, p, sim.zx[z]!, sim.zy[z]!, sim.blevel[b]!);
        return false;
      },
      meets(sim, b, o) {
        const p = sim.players[sim.bowner[b]!];
        if (p && !(sim.bmode[b]! & HUGE)) string(sim, p, o.x, o.y, sim.blevel[b]!);
      },
      stops(sim, b, why) {
        const p = sim.players[sim.bowner[b]!];
        if (p && why === 'wall' && !(sim.bmode[b]! & HUGE)) string(sim, p, sim.bx[b]!, sim.by[b]!, sim.blevel[b]!);
        return false;
      },
      carried: wire,
      or: {
        purpose: 'one',
        facts: { hit: OPENING.damage }, duel: { hit: 1 + OPENING.duelExtra },
        power: [1.38, 0.9],
        attack(s) { s.mode |= FIRST; },
        fly(sim, b) {
          if (sim.replica || !sim.arena || !(sim.bmode[b]! & FIRST)) return;
          let mask = 0;
          for (const o of sim.players) if (o.hp >= o.stats.maxHp) mask |= 1 << o.id;
          freshFoes.set(sim, mask);
        },
        wounds(sim, b, z) {
          if (!(sim.bmode[b]! & FIRST) || sim.zhp[z] !== sim.zmax[z]) return 1;
          show(sim, 'crossbow', sim.blevel[b]!, BOLT.first, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
          return OPENING.damage;
        },
        meets(sim, b, o) {
          const mask = freshFoes.get(sim) ?? 0;
          if (sim.replica || !(sim.bmode[b]! & FIRST) || !(mask & (1 << o.id))) return;
          freshFoes.set(sim, mask & ~(1 << o.id));
          show(sim, 'crossbow', sim.blevel[b]!, BOLT.first, { x: o.x, y: o.y, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
          sim.strike(o, sim.bowner[b]!, sim.bdmg[b]! * OPENING.duelExtra, sim.bx[b]!, sim.by[b]!, { source: SOURCE.crossbow, crit: sim.bcrit[b] === 1, knock: 0 });
        },
      },
    },
    {
      purpose: 'many', preview: { who: 'big' },
      facts: { often: 1, extra: [1, HAUL.share], radius: HAUL.blast, targets: HAUL.most, stun: NAIL.seconds, bosses: NAIL.seconds * SHAKEN.boss }, duel: { targets: null, stun: null },
      // It takes a while to wind it up again
      stats: { cooldown: 1.8 }, power: [1.6, 1.25, 1.88, 1.12],
      shape(s) { s.mode |= HUGE; },
      fly(sim, b) { haul(sim, b); },
      clears: () => true, takes: true,
      stops(sim, b) { burst(sim, b); return false; },
      hit: null,
    },
  ],
};

// ── Triple bow ────────────────────────────────────────────────────

/** Bits of the mode: crossfire arc (II A), spark arrows (II B), frost arrows (III A), piercing arrows (III B), and rain of heaven (IV) */
export const CROSS = 1, SPARK = 2, FROST = 4, PIERCE = 8, SKY_RAIN = 16;
/** II A: where the three meet. min, each and most: distances there are. other: with nobody in sight */
export const MEET = { min: 80, each: 40, most: 19, cone: 0.3, other: 320, reach: 0.8 };
export const FAN = 0.24;
export const HEAVEN = { frost: 1, rain: 2, arc: 3, pierce: 4 } as const;
/** II B: how far a spark jumps on hit, how many times per arrow, and its share of the damage */
export const ARC = { range: 130, most: 1, arcs: 2, share: 0.55 };
/** III A: how long frost arrows slow whoever they hit */
export const CHILL_HIT = { seconds: 2.5 };
/** III B: piercing arrows fly further and go through whole rows */
export const SKEWER = { range: 1050, pierce: 6 };
/** IV: frost, fire and spark of the falling rain arrows */
export const MIX = { chill: 1.5, burn: 2, burnShare: 0.12, spark: 0.2 };
/** IV: when the first of the arrows comes down, how far apart they are, and what one of them does */
export const RAIN = { arrows: 9, after: 0.8, apart: 0.05, r: 34, spread: 112, share: 0.1, most: 3, duel: 0.4 };
/** Where arrow n of a rain comes down, from the middle */
export const drop = (n: number): { x: number; y: number } => { const d = Math.sqrt((n + 0.3) / RAIN.arrows) * RAIN.spread, a = n * 2.4; return { x: Math.cos(a) * d, y: Math.sin(a) * d }; };

/** Which of the distances, for a shot that flies as far as range */
export function meet(sim: Sim, p: Player, range: number): number {
  const reach = range * MEET.reach;
  let best = 1e9, far = Math.min(MEET.other, reach);
  const consider = (x: number, y: number) => {
    const d = Math.hypot(x - p.x, y - p.y), off = Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)), score = off * 600 + d * 0.3;
    if (d <= reach && off < MEET.cone && score < best && sim.map.lineOfSight(p.x, p.y, x, y)) { best = score; far = d; }
  };
  sim.forNear(p.x, p.y, reach, (z) => { if (!(sim.zrise[z]! > 0)) consider(sim.zx[z]!, sim.zy[z]!); });
  for (const o of sim.players) if (o.alive && foes(o, p)) consider(o.x, o.y);
  return Math.max(0, Math.min(MEET.most, Math.round((far - MEET.min) / MEET.each)));
}
/** The outer two fly in an arc that ends on the way of the middle one, and straight on from there */
function bend(sim: Sim, b: number): void {
  if (!(sim.bmode[b]! & CROSS)) return;
  if (!sim.bcount[b]) {
    const p = sim.players[sim.bowner[b]!], slot: 0 | 1 = p ? (p.weapons[p.active].id === 'tribow' ? p.active : (1 - p.active) as 0 | 1) : 0;
    const n = p ? beatOf(p, slot, 2) : 0, off = angleDiff(Math.atan2(sim.bvy[b]!, sim.bvx[b]!), p?.face ?? 0);
    const side = off < -FAN * 0.4 ? 0 : off > FAN * 0.4 ? 2 : 1;
    sim.bcount[b] = 1 + n * 3 + side;
  }
  const code = sim.bcount[b]! - 1, side = code % 3;
  if (side === 1) return;
  const v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!), far = MEET.min + Math.floor(code / 3) * MEET.each;
  if ((flown(sim, b) - TICK) * v >= (far * FAN) / Math.sin(FAN)) return;
  const by = ((side ? -1 : 1) * 2 * v * TICK * Math.sin(FAN)) / far, cos = Math.cos(by), sin = Math.sin(by), x = sim.bvx[b]!, y = sim.bvy[b]!;
  sim.bvx[b] = x * cos - y * sin;
  sim.bvy[b] = x * sin + y * cos;
}
/** Every arrow of a rain at its own moment */
function pour(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica) return;
  const rung = rungOf(p.weapons[slot]);
  for (const z of sim.zones) if (z.kind === 'rain' && z.owner === p.id) fall(sim, p, z, rung);
}
function fall(sim: Sim, p: Player, z: Zone, rung: number): void {
  const n = (life(z) - RAIN.after) / RAIN.apart, i = Math.floor(n + 1e-6);
  if (i < 0 || i >= RAIN.arrows || (n - i) * RAIN.apart >= TICK - 1e-6) return;
  const at = drop(i), x = z.x + at.x, y = z.y + at.y, kind = i % 3;
  splash(sim, {
    of: 'tribow', by: p.id, x, y, r: RAIN.r, most: RAIN.most, fade: 0.3, duel: RAIN.duel, dmg: sim.damageOf(p, WEAPONS.tribow.damage * levelPower('tribow', rung) * RAIN.share, 'ranged'),
    ...(kind === 0 && { chill: MIX.chill }), ...(kind === 1 && { burn: [MIX.burn, sim.damageOf(p, WEAPONS.tribow.damage * RAIN.share * MIX.burnShare, 'ranged')] as const }), ...(kind === 2 && { stun: MIX.spark }),
  });
}
/** Seconds since the shot that called it */
export const life = (z: { life: number }): number => RAIN_LIFE - z.life;
const RAIN_LIFE = 1.6;

const tribow: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'one',
      facts: { often: 1, reach: WEAPONS.tribow.range! * MEET.reach },
      stats: { fan: FAN }, power: 1.35,
      attack(s) { s.mode |= CROSS; setBeat(s.p, s.slot, 2, meet(s.sim, s.p, s.def.range!)); },
      fly: bend,
      or: {
        purpose: 'many',
        facts: { often: 1, extra: [ARC.arcs, ARC.share], reach: ARC.range }, duel: { often: null, extra: null, reach: null },
        power: 1.1,
        attack(s) { s.mode |= SPARK; },
        hit(sim, b, z) {
          if (!(sim.bmode[b]! & SPARK) || sim.bcount[b]! >= ARC.arcs) return false;
          const dmg = (sim.bdmg[b]! / (sim.bcrit[b] ? 2 : 1)) * ARC.share;
          if (chain(sim, { of: 'tribow', by: sim.bowner[b]!, x: sim.zx[z]!, y: sim.zy[z]!, range: ARC.range, jump: ARC.range, most: ARC.most, fade: 1, dmg, skip: sim.zid[z]! })) {
            sim.bcount[b]!++;
            show(sim, 'tribow', sim.blevel[b]!, HEAVEN.arc, { x: sim.zx[z]!, y: sim.zy[z]!, player: sim.bowner[b]! });
          }
          return false;
        },
      },
    },
    {
      purpose: 'safe', preview: { who: 'crowd' },
      facts: { often: 1, slow: CHILL, lasts: CHILL_HIT.seconds }, duel: { often: null, slow: null, lasts: null },
      power: [1.65, 1.88],
      attack(s) { s.mode |= FROST; },
      hit(sim, b, z, dead) {
        if (dead || !(sim.bmode[b]! & FROST)) return false;
        const fresh = !(sim.zchill[z]! > 0);
        chill(sim, z, CHILL_HIT.seconds);
        if (fresh) show(sim, 'tribow', sim.blevel[b]!, HEAVEN.frost, { x: sim.zx[z]!, y: sim.zy[z]!, player: sim.bowner[b]! });
        return false;
      },
      or: {
        purpose: 'reach',
        facts: { targets: SKEWER.pierce }, duel: { targets: null },
        stats: { pierce: SKEWER.pierce, range: SKEWER.range },
        power: [1.36, 1.18],
        attack(s) { s.mode |= PIERCE; },
        hit(sim, b, z) {
          if (!(sim.bmode[b]! & PIERCE)) return false;
          show(sim, 'tribow', sim.blevel[b]!, HEAVEN.pierce, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
          return false;
        },
      },
    },
    {
      purpose: 'many', preview: { who: 'crowd', seconds: 2.6 },
      facts: { draws: 1, wait: RAIN.after, extra: [RAIN.arrows, RAIN.share], radius: RAIN.spread, targets: RAIN.most }, duel: { extra: [RAIN.arrows, RAIN.share * RAIN.duel], targets: null },
      power: [2.08, 2.15, 1.46, 1.5],
      attack(s) {
        if (s.p.charge < 1) return;
        s.mode |= SKY_RAIN;
        const n = meet(s.sim, s.p, s.def.range!), far = Math.min(MEET.min + n * MEET.each, s.def.range!);
        const x = s.p.x + Math.cos(s.p.face) * far, y = s.p.y + Math.sin(s.p.face) * far;
        addZone(s.sim, s.p, 'rain', x, y, 1);
        show(s.sim, 'tribow', s.tier, HEAVEN.rain, { x, y, player: s.p.id });
      },
      carried: pour,
    },
  ],
};

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = { bow, crossbow, tribow };

// ── Leap ──────────────────────────────────────────────────────────

export const LEAPT = { arrow: 1, bait: 2 } as const;
/** II: how long somebody still limps who has been on the caltrops */
const BARBS = { seconds: 2, every: 6 };
/** III and V: what is loosed in the air, and how far it looks for somebody. cone: only close to the aim */
const PARTING = { damage: 8, speed: 1050, range: 620, pierce: 2, knock: 160, look: 460, cone: 0.45, duel: 0.6 };
/** IV: the bait keeps them on the caltrops, so those do less by themselves */
const BAIT = { caltrops: 0.7 };
/** V: how many arrows, and how much slower and longer the leap is. It ends at the same place. */
export const OWL = { arrows: 5, slow: 0.5 };
/** How fast somebody leaps compared with a dash */
export const glides = (p: Player): number => (p.abilities[0].id === 'leap' ? rulesFor(p, 'leap').glide ?? 1 : 1);
export const airTime = (tier: number): number => byTier(LEAP.dash, LEAP.perTier, tier) / (rulesOf('leap', tier).glide ?? 1);

function barbs(sim: Sim, p: Player): void {
  if (sim.replica || sim.tick % BARBS.every) return;
  for (const c of sim.zones) if (c.kind === 'caltrops' && c.owner === p.id) sim.forNear(c.x, c.y, c.r, (z) => { if (!(sim.zair[z]! > 0)) chill(sim, z, BARBS.seconds); });
}
function loose(sim: Sim, p: Player, tier: number): void {
  let best = 1e9, a = p.face;
  const consider = (x: number, y: number) => {
    const d = Math.hypot(x - p.x, y - p.y), to = Math.atan2(y - p.y, x - p.x), off = Math.abs(angleDiff(to, p.face)), score = tier >= 5 ? off * 300 + d * 0.3 : d;
    if (d > PARTING.look || (tier >= 5 && off > PARTING.cone) || score >= best || !sim.map.lineOfSight(p.x, p.y, x, y)) return;
    best = score; a = to;
  };
  sim.forNear(p.x, p.y, PARTING.look, (z) => { if (!(sim.zrise[z]! > 0)) consider(sim.zx[z]!, sim.zy[z]!); });
  for (const o of sim.players) if (o.alive && foes(o, p)) consider(o.x, o.y);
  arrow(sim, p.id, tier, p.x, p.y, a, sim.damageOf(p, PARTING.damage * abilityPower(tier) * (sim.arena ? PARTING.duel : 1), 'ranged'));
  show(sim, 'leap', tier, LEAPT.arrow, { x: p.x, y: p.y, a, player: p.id, seen: true });
}
const arrow = (sim: Sim, by: number, tier: number, x: number, y: number, a: number, dmg: number) =>
  shoot(sim, { of: 'leap', tier, by, x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 20, a, speed: PARTING.speed, range: PARTING.range, dmg, knock: PARTING.knock, pierce: PARTING.pierce });
/** Spread evenly over the time in the air. Runs before the leap goes on, so p.dash is what was left a tick ago. */
function parting(sim: Sim, p: Player, slot: 0 | 1): void {
  barbs(sim, p);
  if (p.dash <= 0) return;
  const { tier } = p.abilities[slot], whole = airTime(tier), n = rulesOf('leap', tier).arrows ?? 0;
  for (let i = 0; i < n; i++) { const at = whole * (1 - (i + 0.5) / n); if (p.dash > at && p.dash - TICK <= at) loose(sim, p, tier); }
}

// ── The dog ───────────────────────────────────────────────────────
// What it does with all of this is in kits/hunter.ts

export const DOGGY = { fetch: 1, limp: 2, howl: 3, breath: 4 } as const;
/** II: how far from its owner it looks for coins, and how close it has to get */
export const FETCH = { far: 320, near: 26 };
/** III: how fast whoever it has bitten still is, the big ones and all others */
const LIMP = { big: 0.8, small: 0.6 };
/** IV: how many come along, how strong they are, and how far from the prey they look for their own */
const PACK = { dogs: 2, power: 0.17, r: 170 };
/** V: how many it holds besides the first, what the bites of the first and of the other heads are worth, and its breath */
export const HEADS = { more: 2, r: 90, first: 0.6, share: 0.27, breath: { range: 130, half: 0.5, damage: 6, burn: [2, 4] as const, most: 6 } };

/** Everybody the dog has bitten walks slower from now on */
export function hamstring(sim: Sim, p: Player, z: number): void {
  if (sim.replica || !rulesFor(p, 'sic').hamstrings || sim.zhp[z]! <= 0) return;
  const type = sim.ztype[z]!, most = ZOMBIES[type]!.speed * (isHeavy(type) ? LIMP.big : LIMP.small);
  if (sim.zspd[z]! <= most) return;
  sim.zspd[z] = most;
  show(sim, 'sic', 3, DOGGY.limp, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
}
/** The closest coin that nobody gets yet, close to its owner. null: nothing to fetch */
export function toFetch(sim: Sim, p: Player, x: number, y: number): { x: number; y: number } | null {
  if (!rulesFor(p, 'sic').fetches) return null;
  let best = 1e9, found: { x: number; y: number } | null = null;
  for (const c of sim.coins) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (c.pull || c.out !== undefined || c.age < 0.4 || d >= best || Math.hypot(c.x - p.x, c.y - p.y) > FETCH.far || !sim.map.lineOfSight(x, y, c.x, c.y)) continue;
    best = d; found = c;
  }
  return found;
}
/** Every coin the dog runs over flies off, to whoever is closest: mostly its owner */
export function gather(sim: Sim, p: Player, x: number, y: number): void {
  const tier = tierOf(p, 'sic');
  if (!rulesFor(p, 'sic').fetches) return;
  let n = 0;
  for (const c of sim.coins) if (!c.pull && c.out === undefined && c.age >= 0.4 && Math.hypot(c.x - x, c.y - y) < FETCH.near) { c.pull = true; n++; }
  if (n) show(sim, 'sic', tier, DOGGY.fetch, { x, y, n, player: p.id });
}
/** The others of the pack leap at whoever is next to the prey */
function pack(sim: Sim, p: Player, tier: number, power: number): void {
  const dog = sim.units.find((u) => u.owner === p.id && u.kind === 'dog');
  if (sim.replica || !dog || dog.state !== 1) return;
  const at = placeOf(sim, dog.aim ?? 0), prey: { id: number; d: number }[] = [];
  // An opponent has a number below zero, and nobody next to them
  if (at < 0 && !((dog.aim ?? 0) < 0)) return;
  if (at >= 0) sim.forNear(sim.zx[at]!, sim.zy[at]!, PACK.r, (z, d) => { if (z !== at && sim.zhp[z]! > 0 && !(sim.zrise[z]! > 0)) prey.push({ id: sim.zid[z]!, d }); });
  prey.sort((a, b) => a.d - b.d);
  for (let i = 0; i < PACK.dogs; i++) {
    const a = p.face + (i ? 1 : -1) * 0.9, u = addUnit(sim, p, 'packdog', p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 30, power * PACK.power);
    // With nobody else there they help with the first one
    if (u) { u.aim = prey[i]?.id ?? dog.aim; u.state = 1; u.life = DOG.leapMax; }
  }
  show(sim, 'sic', tier, DOGGY.howl, { x: p.x, y: p.y, player: p.id });
}

// ── Dive roll ─────────────────────────────────────────────────────

export const ROLLED = { run: 1, graze: 2, pin: 3, bounce: 4 } as const;
/** II: faster on the feet for a moment */
export const RUN = { seconds: 1, faster: 1.15 };
/** III: how long the sure hit waits, and how close something has to come to miss */
export const SHARP = { seconds: 2.5, near: 12 };
/** IV: whoever is rolled into. duel: share of the damage in the arena */
const PINBALL = { reach: 14, damage: 2.5, stun: 0.45, knock: 380, duel: 0.5 };
/**
 * V: a second press while it is shown rolls on to the next one. seconds: how long it can be pressed, near and far: how far away the
 * next one is, safe: how long nothing hurts after a bounce, rest: how long the next roll has to wait after a bounce, cone: how far from the way of the feet, more: how much harder every bounce hits, away: how far off an opponent in the arena
 */
export const BOUNCE = { most: 4, seconds: 0.8, safe: 0.24, rest: 0.4, near: 40, far: 230, cone: 1.9, more: 0.3, away: 190 };

/** Factor on the speed of whoever has just rolled */
export const sprint = (p: Player): number => (p.abilities[0].id === 'roll' && p.after[0] > 0 && p.roll <= 0 ? RUN.faster : 1);
/** Where a second press leads, null if it does nothing. Everybody sees it, see src/render/levels/hunt.ts */
export const nextPin = (p: Player): { x: number; y: number } | null => (p.abilities[0].id === 'roll' && p.spring > 0 && p.stock[0] > 0 && (p.backX || p.backY) ? { x: p.backX, y: p.backY } : null);

/** The next one ahead: where the feet go, otherwise where the roll went */
function choose(sim: Sim, p: Player): void {
  if (sim.arena || p.spring <= 0) return;
  let best = 1e9;
  p.backX = p.backY = 0;
  sim.forNear(p.x, p.y, BOUNCE.far, (z, d) => {
    if (d < BOUNCE.near || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0 || sim.zstun[z]! > 0) return;
    const off = Math.abs(angleDiff(Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), p.dashA)), score = d + off * 110;
    if (off > BOUNCE.cone || score >= best || !sim.map.lineOfSight(p.x, p.y, sim.zx[z]!, sim.zy[z]!)) return;
    best = score; p.backX = sim.zx[z]!; p.backY = sim.zy[z]!;
  });
}
function bounce(sim: Sim, p: Player, tier: number): boolean {
  const to = nextPin(p);
  if (!to) return false;
  const d = Math.hypot(to.x - p.x, to.y - p.y);
  p.dashA = Math.atan2(to.y - p.y, to.x - p.x);
  // Whole ticks, so that it ends there
  p.roll = Math.max(2, Math.round(d / ROLL.speed / TICK)) * TICK + ROLL.recovery;
  p.invuln = Math.max(p.invuln, p.roll - ROLL.recovery + BOUNCE.safe);
  p.spring = p.backX = p.backY = 0;
  p.stock[0]--;
  // A pause after the last bounce, otherwise one ball would follow the other for ever, and nobody could ever hit it
  p.abilityCd[0] = Math.max(p.abilityCd[0], p.roll + BOUNCE.rest);
  show(sim, 'roll', tier, ROLLED.bounce, { x: p.x, y: p.y, a: p.dashA, n: BOUNCE.most - p.stock[0], player: p.id, seen: true });
  return true;
}
/** Teeth and acid that would have hit */
function graze(sim: Sim, p: Player, tier: number): void {
  if (sim.replica || p.follow > 0) return;
  let close = sim.shots.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < PLAYER_RADIUS + SHARP.near) || sim.players.some((o) => foes(o, p) && o.alive && o.swing > 0 && Math.hypot(o.x - p.x, o.y - p.y) < 90);
  if (!close) sim.forNear(p.x, p.y, 60, (z, d) => { if (!(sim.zstun[z]! > 0) && !(sim.zrise[z]! > 0) && d < radiusOf(sim, z) + PLAYER_RADIUS + SHARP.near) close = true; });
  if (!close) return;
  p.follow = SHARP.seconds;
  show(sim, 'roll', tier, ROLLED.graze, { x: p.x, y: p.y, a: p.face, player: p.id });
}
function bowl(sim: Sim, p: Player, tier: number): void {
  const again = BOUNCE.most - p.stock[0], dmg = sim.damageOf(p, PINBALL.damage * abilityPower(tier) * (tier >= 5 ? 1 + BOUNCE.more * again : 1), 'melee');
  let hits = 0;
  const open = () => { if (tier >= 5 && p.stock[0] > 0) p.spring = BOUNCE.seconds; };
  sim.forNear(p.x, p.y, PLAYER_RADIUS + PINBALL.reach + 8, (z, d) => {
    if (hits >= MOST || sim.zstun[z]! > 0 || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0 || d > PLAYER_RADIUS + PINBALL.reach + radiusOf(sim, z) * 0.5) return;
    hits++;
    open();
    if (sim.replica) return;
    const to = p.dashA + (Math.sign(angleDiff(Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), p.dashA)) || 1) * 0.8;
    daze(sim, z, PINBALL.stun);
    show(sim, 'roll', tier, ROLLED.pin, { x: sim.zx[z]!, y: sim.zy[z]!, a: to, n: again, player: p.id });
    sim.hurtZombie(z, dmg, Math.cos(to) * PINBALL.knock, Math.sin(to) * PINBALL.knock, p.id, false, false, SOURCE.roll);
  });
  for (const o of sim.players) {
    if (!foes(o, p) || !o.alive || o.invuln > 0 || Math.hypot(o.x - p.x, o.y - p.y) > PLAYER_RADIUS * 2 + PINBALL.reach) continue;
    // Off them and away
    if (tier >= 5 && p.stock[0] > 0) {
      const a = Math.atan2(p.y - o.y, p.x - o.x);
      p.stock[0] = 1; p.spring = BOUNCE.seconds;
      sim.map.collide(p.x + Math.cos(a) * BOUNCE.away, p.y + Math.sin(a) * BOUNCE.away, PLAYER_RADIUS);
      p.backX = sim.map.ox; p.backY = sim.map.oy;
    }
    if (sim.replica) continue;
    sim.strike(o, p.id, dmg * PINBALL.duel, p.x, p.y, { source: SOURCE.roll, knock: PINBALL.knock, stun: PINBALL.stun });
    o.invuln = Math.max(o.invuln, DUEL.thrown);
  }
}
/** Runs before the player moves, also as prediction. What is set here is part of the snapshot. */
function tumble(sim: Sim, p: Player, slot: 0 | 1): void {
  const { tier } = p.abilities[slot];
  p.after[0] = Math.max(0, p.after[0] - TICK);
  p.follow = Math.max(0, p.follow - TICK);
  if (p.spring > 0 && (p.spring = Math.max(0, p.spring - TICK)) === 0) p.backX = p.backY = 0;
  if (tumbling(p)) {
    if (tier >= 3) graze(sim, p, tier);
    if (rulesOf('roll', tier).bowls) bowl(sim, p, tier);
  }
  if (tier >= 5) choose(sim, p);
  if (p.roll <= 0 || tumbling(p)) return;
  // On the feet at once
  p.roll = 0;
  p.after[0] = RUN.seconds;
  show(sim, 'roll', tier, ROLLED.run, { x: p.x, y: p.y, a: p.dashA, player: p.id, seen: true });
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  leap: {
    levels: [
      {},
      { carried: barbs },
      { carried: parting, arrows: 1 },
      {
        used(sim, p, tier) {
          const u = addUnit(sim, p, 'meat', p.x, p.y, 1), c = sim.zones.filter((z) => z.kind === 'caltrops' && z.owner === p.id).pop();
          if (c) c.power *= BAIT.caltrops;
          if (u) show(sim, 'leap', tier, LEAPT.bait, { x: p.x, y: p.y, player: p.id });
        },
      },
      { glide: OWL.slow, arrows: OWL.arrows },
    ],
    replay(sim, e) { if (e.kind === LEAPT.arrow) arrow(sim, e.player, e.tier, e.x, e.y, e.a, 0); },
  },
  sic: {
    levels: [
      {},
      { fetches: true },
      { hamstrings: true },
      { used: pack },
      { used: null, heads: HEADS.more + 1 },
    ],
    replay(sim, e) { if (e.kind === DOGGY.fetch) for (const c of sim.coins) if (Math.hypot(c.x - e.x, c.y - e.y) < FETCH.near + 6) c.pull = true; },
  },
  roll: {
    levels: [
      {},
      { carried: tumble },
      { rides(s) { s.def.sure = true; s.p.follow = 0; } },
      { bowls: true },
      { used(_sim, p) { p.stock[0] = BOUNCE.most; p.spring = p.backX = p.backY = 0; }, recast: bounce },
    ],
  },
};
