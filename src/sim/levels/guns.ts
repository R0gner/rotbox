/**
 * Submachine gun, shotgun, rifle, grenade launcher, minigun and the bullet storm. See docs/levels.md.
 *
 * What a gun counts stands in p.beat of its slot, which clients know and predict. Of the submachine gun and the rifle every level
 * has bits of its own (beatOf), of the others only one level counts:
 *   smg      II rounds in a row. III 1 = the next reload takes its time, or where it points on its way to and fro. IV rounds until the next hornet
 *   shotgun  II 0, 1 = being loaded from empty, 2 = the first shell is the hard one
 *   rifle    III 1 = waited long enough. IV ticks its owner has been standing still, in all bits that are left
 *   launcher IV grenades since the last implosion
 *   minigun  IV rounds without a pause
 * Everything that is still to happen (bomblets, the implosion, the seam, still rounds) is a bullet with a mode of its own,
 * so there is nothing else to save.
 */
import { STORM, WEAPONS, ZOMBIES, damageBoost, isBoss, byTier, type AbilityId, type WeaponId } from '../content';
import { ignite } from '../burn';
import { daze as stagger, foes, scald } from '../duel';
import { formAt, rungOf, tierIn } from '../rung';
import { SOURCE } from '../tally';
import { PLAYER_RADIUS, TICK, akimbo, angleDiff, timerOf, type Player, type Sim } from '../sim';
import { addZone } from '../units';
import { rulesOf } from '.';
import { MOST, SHAKEN } from './limits';
import { beatOf, daze, mark, placeOf, radiusOf, setBeat, shoot, show, splash, toss } from './toolbox';
import { STORMING, type AbilityLevels, type WeaponLevels } from './types';

/** A gun counts as let go after so many seconds without a shot */
const PAUSE = 0.18;
const paused = (p: Player, slot: 0 | 1): boolean => p.weaponCd[slot] < -PAUSE;
/** What levels II and III show counts as theirs on every later level too, otherwise the small picture of IV would wait for it */
const own = (rung: number, level: 2 | 3): number => level | (rung & (level === 2 ? 8 : 24));
const damageOf = (sim: Sim, p: Player, base: number): number => sim.damageOf(p, base, 'ranged');

// ── Submachine gun ────────────────────────────────────────────────

/** Bits of Strike.mode: steady, fired while walking, to the left of the aim by a lot or a little (both: to the right), a hornet */
export const STEADY = 1, RUNNING = 2, LEFT = 4, NEAR = 8, HORNET = 16;
/** Kinds of its form events */
export const SMG = { sting: 1, flip: 2 } as const;
/** II: so many rounds in a row and only this share of the spread is left */
export const STITCH = { rounds: 10, spread: 0.33 };
/** II B: how many times as fast it fires while its owner walks */
export const JOG = { rate: 1.35 };
/** III: whoever never has to reload fires so many times as fast instead */
const FLIP = { endless: 1.12 };
/** III B: the places it points at one after the other, there and back, as mode and angle to the aim, and rounds for each */
export const SWEEP = { modes: [LEFT, NEAR, 0, LEFT | NEAR], angles: [-0.36, -0.12, 0.12, 0.36], rounds: 2 };
/** IV: every so many rounds. stings: how often it stings, every seconds at most, and what each of them does */
export const SWARM = { every: 10, stings: 3, again: 0.3, damage: 1.5, speed: 430, seconds: 2, range: 230, turn: 11 };
/** 0 to 1: how steady it is right now */
export const steadiness = (p: Player, slot: 0 | 1): number => Math.min(1, beatOf(p, slot, 2) / STITCH.rounds);
/** Share of the reload time that is left on average, for the values of the shop */
export const reloadShare = (id: WeaponId, rung: number): number => (id === 'smg' && tierIn(rung) > 2 && !formAt(rung, 3) ? 0.5 : 1);
/** The next reload takes no time */
export const flips = (p: Player, slot: 0 | 1): boolean => beatOf(p, slot, 3) === 0;
/** Which of the places it points at, there and back */
const place = (n: number): number => { const at = Math.floor(n / SWEEP.rounds), most = SWEEP.modes.length; return at < most ? at : 2 * most - 1 - at; };

/** Towards the closest one, in circles as long as it may not sting */
function buzz(sim: Sim, b: number): void {
  if (!(sim.bmode[b]! & HORNET)) return;
  const age = sim.bmax[b]! - sim.blife[b]!, every = Math.round(SWARM.again / TICK), tick = Math.round(age / TICK);
  if (tick % every === 0) sim.forget(b);
  const x = sim.bx[b]!, y = sim.by[b]!;
  let near = SWARM.range, tx = 0, ty = 0, found = false;
  sim.forNear(x, y, SWARM.range, (z, d) => {
    if (d >= near || sim.zhp[z]! <= 0 || sim.zrise[z]! > 0) return;
    near = d; tx = sim.zx[z]!; ty = sim.zy[z]!; found = true;
  });
  const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!);
  // Out of the line at first, then after somebody, and always a bit off
  const want = !found || tick < 6 ? (b % 2 ? 2.5 : -2.5) : Math.max(-SWARM.turn, Math.min(SWARM.turn, angleDiff(Math.atan2(ty - y, tx - x), a) / TICK)) + Math.sin(tick * 0.55) * 4;
  const to = a + want * TICK;
  sim.bvx[b] = Math.cos(to) * SWARM.speed; sim.bvy[b] = Math.sin(to) * SWARM.speed;
}

const smg: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'one', facts: { after: STITCH.rounds, spread: STITCH.spread },
      power: 1.27, plain: 1.35,
      carried(_, p, slot) { if (paused(p, slot)) setBeat(p, slot, 2, 0); },
      attack(s) {
        const n = beatOf(s.p, s.slot, 2);
        if (n >= STITCH.rounds) s.mode |= STEADY;
        setBeat(s.p, s.slot, 2, Math.min(STITCH.rounds, n + 1));
      },
      shape(s) { if (s.mode & STEADY) s.def.spread! *= STITCH.spread; },
      or: {
        purpose: 'move', facts: { often: 'walking', rate: JOG.rate },
        power: 1.1,
        attack(s) { if (s.p.moving) s.mode |= RUNNING; },
        rate: (p) => (p.moving ? JOG.rate : 1),
      },
    },
    {
      purpose: 'speed', preview: { rounds: 9 }, facts: { often: 'second' },
      power: [1.02, 0.92], plain: 1.7,
      // One magazine is turned around, then both are empty
      reloads(sim, p, slot) {
        if (!flips(p, slot)) return;
        p[timerOf(p, slot)] = TICK;
        show(sim, 'smg', own(rungOf(p.weapons[slot]), 3), SMG.flip, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
      },
      loaded(_, p, slot, full) { if (full) setBeat(p, slot, 3, flips(p, slot) ? 1 : 0); },
      rate: (p) => (p.stats.endless > 0 ? FLIP.endless : 1),
      or: {
        purpose: 'many', facts: { spread: 1 + Math.max(...SWEEP.angles) / WEAPONS.smg.spread! },
        power: [1.85, 1.75],
        attack(s) {
          const n = beatOf(s.p, s.slot, 3);
          s.mode |= SWEEP.modes[place(n)]!;
          setBeat(s.p, s.slot, 3, (n + 1) % (2 * SWEEP.rounds * SWEEP.modes.length));
        },
        // Right at the muzzle, also on clients: they know the aim and the mode
        fly(sim, b) {
          if (sim.bmode[b]! & HORNET || sim.bmax[b]! - sim.blife[b]! > TICK * 1.5) return;
          const off = SWEEP.angles[SWEEP.modes.indexOf(sim.bmode[b]! & (LEFT | NEAR))]!, cos = Math.cos(off), sin = Math.sin(off), x = sim.bvx[b]!, y = sim.bvy[b]!;
          sim.bvx[b] = x * cos - y * sin; sim.bvy[b] = x * sin + y * cos;
        },
      },
    },
    {
      purpose: 'one', preview: { after: 8 }, facts: { often: SWARM.every, hit: SWARM.damage, strikes: SWARM.stings, lasts: SWARM.seconds }, duel: { strikes: null, lasts: null },
      power: [1.2, 1.08, 1.95, 1.6], plain: 2.05,
      attack(s) {
        const n = (beatOf(s.p, s.slot, 4) + 1) % SWARM.every;
        if (n === 0) s.mode |= HORNET;
        setBeat(s.p, s.slot, 4, n);
      },
      shape(s) {
        if (!(s.mode & HORNET)) return;
        // It goes through as many as it stings, also on clients, which do not know whom it hits
        Object.assign(s.def, { speed: SWARM.speed, range: SWARM.speed * SWARM.seconds, pierce: SWARM.stings, knock: 0, spread: 0.5 });
        s.boost *= SWARM.damage;
      },
      fly: buzz,
      hit(sim, b, z) {
        if (!(sim.bmode[b]! & HORNET)) return false;
        if (++sim.bcount[b]! >= SWARM.stings) sim.blife[b] = 0;
        show(sim, 'smg', sim.blevel[b]!, SMG.sting, { x: sim.zx[z]!, y: sim.zy[z]!, player: sim.bowner[b]! });
        return true;
      },
    },
  ],
};

// ── Shotgun ───────────────────────────────────────────────────────

/** Bits of Strike.mode: the first shell, and a pellet that was thrown on by somebody who burst */
export const SLAM = 1, STRAY = 32;
export const BLAST = { fall: 1, thunder: 2 } as const;
/** II: damage of the first shell, and every how many shells it comes for whoever never reloads */
const FIRST = { damage: 2, duel: 1.5, every: 6 };
/** II B: how far the pellets fly apart */
export const SAWN = { spread: 0.5 };
/** III: seconds on the ground */
export const FELL = { seconds: 0.5 };
/** III B: how far it shoots */
const LONG = { range: 480 };
/** IV: so many pellets of one shot, wide: with a sawn-off barrel. How far apart they may be, and what flies on: how many, how far, share of the damage */
export const CLAP = { pellets: 5, wide: 3, apart: 90, on: 6, fan: 0.26, range: 260, share: 1 };

/** All pellets of one shot are about to hit z: they do it at once, and as many fly on out of it */
function clap(sim: Sim, b: number, z: number): boolean {
  const x = sim.zx[z]!, y = sim.zy[z]!, by = sim.bowner[b]!, r = radiusOf(sim, z) + 5, rest: number[] = [];
  for (let i = 0; i < sim.bn; i++) {
    if (i === b || sim.bowner[i] !== by || sim.bsource[i] !== SOURCE.shotgun || sim.blevel[i] !== sim.blevel[b] || sim.bmode[i]! & STRAY || sim.blife[i]! <= 0) continue;
    const dx = x - sim.bx[i]!, dy = y - sim.by[i]!, v = Math.hypot(sim.bvx[i]!, sim.bvy[i]!), cx = sim.bvx[i]! / v, cy = sim.bvy[i]! / v, along = dx * cx + dy * cy;
    if (along > -r && along < CLAP.apart && Math.abs(dx * cy - dy * cx) < r) rest.push(i);
  }
  if (rest.length + 1 < (formAt(sim.blevel[b]!, 2) ? CLAP.wide : CLAP.pellets)) return false;
  let sum = 0, vx = sim.bvx[b]!, vy = sim.bvy[b]!;
  for (const i of rest) { sum += sim.bdmg[i]!; vx += sim.bvx[i]!; vy += sim.bvy[i]!; sim.blife[i] = 0; sim.bdmg[i] = 0; }
  const a = Math.atan2(vy, vx), knock = sim.bknock[b]! * rest.length, dmg = sim.bdmg[b]! * CLAP.share;
  sim.hurtZombie(z, sum, Math.cos(a) * knock, Math.sin(a) * knock, by, false, false, SOURCE.shotgun);
  show(sim, 'shotgun', sim.blevel[b]!, BLAST.thunder, { x, y, a, player: by });
  onward(sim, x, y, a, by, dmg, sim.blevel[b]!, sim.zid[z]!);
  return true;
}
function onward(sim: Sim, x: number, y: number, a: number, by: number, dmg: number, tier: number, from = 0): void {
  for (let n = 0; n < CLAP.on; n++) {
    shoot(sim, { of: 'shotgun', tier, by, x, y, a: a + (n - (CLAP.on - 1) / 2) * CLAP.fan, speed: WEAPONS.shotgun.speed, range: CLAP.range, dmg, knock: 90, mode: STRAY });
    if (from) sim.meet(sim.bn - 1, from);
  }
}

const shotgun: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'one', preview: { rounds: 1, seconds: 3.4 }, facts: { often: 'loaded', hit: FIRST.damage }, duel: { hit: FIRST.duel },
      power: 1.33, plain: 1.35,
      loaded(_, p, slot, full, had) {
        if (had === 0) p.beat[slot] = 1;
        if (full && p.beat[slot] === 1) p.beat[slot] = 2;
      },
      attack(s) {
        const { p, slot } = s, b = p.beat[slot];
        // Whoever never reloads counts from 10 on
        const slam = s.left ? b === 2 : b >= 9 + FIRST.every;
        const next = b >= 10 ? b + 1 : 10;
        p.beat[slot] = s.left || slam ? 0 : next;
        if (slam) s.mode |= SLAM;
      },
      shape(s) { if (s.mode & SLAM) s.boost *= s.sim.arena ? FIRST.duel : FIRST.damage; },
      or: { purpose: 'many', facts: { shots: WEAPONS.shotgun.pellets }, stats: { spread: SAWN.spread }, preview: { far: 90 }, power: 1.75 },
    },
    {
      purpose: 'safe', preview: { who: 'crowd', far: 90 }, facts: { stun: FELL.seconds, bosses: FELL.seconds * SHAKEN.boss },
      power: [1.6, 1.9], plain: 1.7,
      // Whoever lies there already does not fall again
      hit(sim, b, z, dead) {
        if (dead || sim.bmode[b]! & STRAY || sim.zstun[z]! > 0) return false;
        daze(sim, z, FELL.seconds);
        show(sim, 'shotgun', own(sim.blevel[b]!, 3), BLAST.fall, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
        return false;
      },
      meets(_, __, o) { stagger(o, FELL.seconds); },
      or: { purpose: 'reach', facts: { shots: WEAPONS.shotgun.pellets }, stats: { range: LONG.range }, preview: { far: 220 }, power: [1.75, 2.15] },
    },
    {
      purpose: 'many', preview: { far: 70 }, facts: { often: 'full', extra: [CLAP.on, CLAP.share], reach: CLAP.range }, duel: { often: null, extra: null, reach: null },
      power: [2, 2.5, 2.15, 3.1], plain: 2.05,
      hit(sim, b, z) { if (!(sim.bmode[b]! & STRAY)) clap(sim, b, z); return false; },
    },
  ],
  replay(sim, e) { if (e.kind === BLAST.thunder) onward(sim, e.x, e.y, e.a, Math.max(0, e.player), 0, e.tier); },
};

// ── Rifle ─────────────────────────────────────────────────────────

/** Bits of Strike.mode: aimed, the beam, and what it leaves behind. SPENT only on the bullet: the next shot is sooner because of it already */
export const SPENT = 2, AIMED = 4, BEAM = 16, SEAM = 32;
/** 1 to 4: goes through one more. Then the mark, the seam that is left behind and its tearing open, and the next shot that comes sooner. */
export const PIERCED = 4;
export const RIFLE = { spot: 5, seam: 6, tear: 7, next: 8 } as const;
/** II: seconds a mark lasts, and what everybody does more to whoever has it */
const SPOT = { seconds: 4, more: 0.2 };
/** II B: the share of the wait that is left after a kill, or in the arena after a hit */
export const NEXT = { left: 0.4, duel: 0.7 };
/** III: every body on the way adds so much, at most so many times. duel: there is no row to go through in the arena, there every shot hits so much harder */
export const OVER = { more: 0.25, most: 4, duel: 1.25 };
/** III B: seconds it has been ready without a shot, and how much harder the next one hits then */
export const AIM = { wait: 0.5, damage: 2.1, duel: 1.5 };
/** IV: seconds of standing still, the beam, and the seam: when it opens, how wide it is and its share of the damage */
export const LANCE = { seconds: 0.7, damage: 1.25, speed: 2600, range: 1500, pierce: MOST - 1, wait: 0.5, width: 26, share: 0.45 };
/** Form events only have small numbers for a length */
export const SEAM_UNIT = 8;

/** Factor on whatever hurts zombie z */
export const spotted = (sim: Sim, z: number): number => (sim.zmarkt[z]! > 0 && sim.zmarkof[z] === SOURCE.rifle ? 1 + SPOT.more : 1);
/** Waited long enough for a shot that hits harder */
export const aimed = (p: Player, slot: 0 | 1): boolean => beatOf(p, slot, 3) === 1;
const FREE = 10, still = (p: Player, slot: 0 | 1): number => p.beat[slot] >> FREE;
const hold = (p: Player, slot: 0 | 1, ticks: number): void => { p.beat[slot] = (p.beat[slot] & ((1 << FREE) - 1)) | (ticks << FREE); };
export const braced = (p: Player, slot: 0 | 1): boolean => still(p, slot) * TICK >= LANCE.seconds - 1e-6;
/** 0 to 1: how far somebody is with that */
export const bracing = (p: Player, slot: 0 | 1): number => Math.min(1, (still(p, slot) * TICK) / LANCE.seconds);

/** The rifle that has just fired is ready again sooner */
function sooner(sim: Sim, b: number, left: number): void {
  const p = sim.players[sim.bowner[b]!]!, slots = ([0, 1] as const).filter((n) => p.weapons[n].id === 'rifle' && p.weaponCd[n] > 0);
  // One shot through three of them does it once
  if (!slots.length || sim.bmode[b]! & (SEAM | SPENT)) return;
  const slot = slots.reduce((n, m) => (p.weaponCd[m] > p.weaponCd[n] ? m : n));
  p.weaponCd[slot] *= left;
  sim.bmode[b]! |= SPENT;
  show(sim, 'rifle', own(sim.blevel[b]!, 2), RIFLE.next, { x: p.x, y: p.y, a: p.face, player: p.id });
}
/** Everybody along the line, the closest first */
function tear(sim: Sim, x: number, y: number, a: number, long: number, dmg: number, by: number): void {
  const cx = Math.cos(a), cy = Math.sin(a), line: [number, number][] = [];
  sim.forNear(x + (cx * long) / 2, y + (cy * long) / 2, long / 2 + LANCE.width, (z) => {
    const dx = sim.zx[z]! - x, dy = sim.zy[z]! - y, along = dx * cx + dy * cy;
    if (sim.zhp[z]! > 0 && along > 0 && along < long && Math.abs(dx * cy - dy * cx) < LANCE.width + radiusOf(sim, z) / 2) line.push([along, z]);
  });
  line.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  for (const [, z] of line.slice(0, MOST)) {
    const side = (sim.zx[z]! - x) * -cy + (sim.zy[z]! - y) * cx < 0 ? -1 : 1;
    sim.hurtZombie(z, dmg, -cy * side * 120, cx * side * 120, by, false, false, SOURCE.rifle);
  }
}

const rifle: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'one', facts: { weak: SPOT.more, lasts: SPOT.seconds }, duel: { weak: null, lasts: null },
      power: 1.25, plain: 1.35,
      // Only the first one on its way
      hit(sim, b, z, dead) {
        if (dead || sim.lastMet(b, 1)) return false;
        const had = sim.zmarkt[z]! > 0 && sim.zmarkof[z] === SOURCE.rifle, by = sim.bowner[b]!;
        if (had) sim.zmark[z] = 0;
        mark(sim, z, by, 'rifle', SPOT.seconds);
        if (!had) show(sim, 'rifle', own(sim.blevel[b]!, 2), RIFLE.spot, { x: sim.zx[z]!, y: sim.zy[z]!, player: by });
        return false;
      },
      or: {
        purpose: 'speed', facts: { often: 'kill', next: NEXT.left }, duel: { often: 'hit', next: NEXT.duel },
        power: 1.32,
        hit(sim, b, _, dead) { if (dead) sooner(sim, b, NEXT.left); return false; },
        meets(sim, b) { sooner(sim, b, NEXT.duel); },
      },
    },
    {
      purpose: 'reach', facts: { grows: OVER.more, most: (1 + OVER.more) ** OVER.most - 1 }, duel: { grows: null, most: null, hit: OVER.duel },
      power: [1.3, 1.25], plain: 1.7,
      shape(s) { if (s.sim.arena) s.boost *= OVER.duel; },
      hit(sim, b, z) {
        const n = ++sim.bcount[b]!;
        if (n > OVER.most) return false;
        sim.bdmg[b]! *= 1 + OVER.more;
        if (n > 1) show(sim, 'rifle', own(sim.blevel[b]!, 3), n - 1, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
        return false;
      },
      or: {
        // It reloads first, that is long enough
        purpose: 'moment', preview: { rounds: 1, seconds: 3.1 }, facts: { wait: AIM.wait, hit: AIM.damage }, duel: { hit: AIM.duel },
        power: [1.3, 1.25],
        // The cooldown runs on below zero
        carried(_, p, slot) { setBeat(p, slot, 3, p.weaponCd[slot] <= -AIM.wait ? 1 : 0); },
        attack(s) { if (aimed(s.p, s.slot)) s.mode |= AIMED; },
        shape(s) { if (s.mode & AIMED) s.boost *= s.sim.arena ? AIM.duel : AIM.damage; },
      },
    },
    {
      purpose: 'reach', preview: { rounds: 1, seconds: 3.3 },
      facts: { often: 'still', wait: LANCE.seconds, hit: LANCE.damage, extra: [1, LANCE.damage * LANCE.share], reach: LANCE.range, targets: LANCE.pierce + 1 }, duel: { extra: null, targets: null },
      power: [1.55, 1.65, 1.75, 1.65], plain: 2.05, stats: { range: 1100 },
      carried(_, p, slot) {
        const held = (p.active === slot || akimbo(p)) && !p.moving && p.storm <= 0;
        hold(p, slot, held ? Math.min(Math.round(LANCE.seconds / TICK), still(p, slot) + 1) : 0);
      },
      attack(s) {
        if (braced(s.p, s.slot)) s.mode |= BEAM;
        hold(s.p, s.slot, 0);
      },
      shape(s) {
        if (!(s.mode & BEAM)) return;
        s.boost *= LANCE.damage;
        Object.assign(s.def, { speed: LANCE.speed, range: LANCE.range, pierce: LANCE.pierce, spread: 0 });
      },
      clears: (sim, b) => !!(sim.bmode[b]! & SEAM),
      // Where the beam ends, its way stays behind. The seam waits at the muzzle and turns as the beam flew.
      ends(sim, b) {
        const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), by = sim.bowner[b]!;
        if (sim.replica || sim.arena) return;
        if (sim.bmode[b]! & SEAM) {
          const x = sim.bx[b]!, y = sim.by[b]!, long = sim.bknock[b]!;
          show(sim, 'rifle', sim.blevel[b]!, RIFLE.tear, { x, y, a, n: Math.round(long / SEAM_UNIT), player: by });
          tear(sim, x, y, a, long, sim.bdmg[b]!, by);
          return;
        }
        if (!(sim.bmode[b]! & BEAM)) return;
        const v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!), long = Math.min(LANCE.range, v * (sim.bmax[b]! - Math.max(0, sim.blife[b]!))), x = sim.bx[b]! - Math.cos(a) * long, y = sim.by[b]! - Math.sin(a) * long;
        show(sim, 'rifle', sim.blevel[b]!, RIFLE.seam, { x, y, a, n: Math.round(long / SEAM_UNIT), player: by });
        // What it has gained on its way does not count twice
        const plain = sim.bdmg[b]! / (1 + OVER.more) ** Math.min(OVER.most, sim.bcount[b]!);
        sim.spawnBullet(x, y, a, 0.01, LANCE.wait, plain * LANCE.share, long, 0, 0, by, false, false, SOURCE.rifle, sim.blevel[b]!, SEAM);
      },
    },
  ],
};

// ── Grenade launcher ──────────────────────────────────────────────

/** Bits of the mode of a grenade: it has bounced, it is one of the small ones, it will pull everybody together, it is doing that */
export const BOUNCED = 1, SMALL = 4, HOLE = 16, OPEN = 32;
export const GRENADE = { bounce: 1, open: 2, direct: 3, high: 4 } as const;
/** II: how far it flies until it touches the ground, how far it goes on from there or from a wall, and how fast */
export const HOP = { first: 300, range: 330, speed: 0.8 };
/** II B: what whoever it touches takes on top, compared with the explosion */
export const DIRECT = { more: 0.6, duel: 0.4 };
/** III: how many, how long and how fast they fly, their share of the damage and how wide they burst */
export const POPS = { most: 4, seconds: 0.4, speed: 190, share: 0.2, blast: 52 };
/** III B: seconds in the air */
export const HIGH = { seconds: 0.7 };
/** IV: every so many. Seconds and reach of the pull, how hard, and the blast after it */
export const PIT = { every: 4, seconds: 0.6, range: 170, pull: 38, most: 24, damage: 1, blast: 1.2 };

/** Off the wall, or on along the ground */
function bounce(sim: Sim, b: number, why: 'spent' | 'wall' | 'hit'): boolean {
  if (sim.bmode[b]! & (BOUNCED | SMALL | HOLE | OPEN) || why === 'hit') return false;
  const x = sim.bpx[b]!, y = sim.bpy[b]!, vx = sim.bvx[b]!, vy = sim.bvy[b]!, stopped = (tx: number, ty: number) => sim.map.isSolid(tx, ty) || sim.map.isBlocked(tx, ty);
  if (why === 'wall') {
    const flat = stopped(sim.bx[b]!, y), high = stopped(x, sim.by[b]!);
    if (flat || !high) sim.bvx[b] = -vx;
    if (high || !flat) sim.bvy[b] = -vy;
    sim.bx[b] = x; sim.by[b] = y;
  }
  sim.bvx[b]! *= HOP.speed; sim.bvy[b]! *= HOP.speed;
  sim.bmode[b]! |= BOUNCED;
  sim.blife[b] = sim.bmax[b] = HOP.range / Math.hypot(sim.bvx[b]!, sim.bvy[b]!);
  show(sim, 'launcher', own(sim.blevel[b]!, 2), GRENADE.bounce, { x: sim.bx[b]!, y: sim.by[b]!, player: sim.bowner[b]! });
  return true;
}
/** Whoever the grenade itself runs into, before it explodes */
function direct(sim: Sim, b: number): void {
  const id = sim.lastMet(b), z = id > 0 ? placeOf(sim, id) : -1, o = id < 0 ? sim.players[-id - 1] : undefined, by = sim.bowner[b]!, dmg = sim.bdmg[b]! * DIRECT.more;
  if (sim.replica || sim.bmode[b]! & (SMALL | OPEN) || (z < 0 && !o)) return;
  const x = o ? o.x : sim.zx[z]!, y = o ? o.y : sim.zy[z]!, a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!);
  show(sim, 'launcher', own(sim.blevel[b]!, 2), GRENADE.direct, { x, y, a, player: by });
  if (o) sim.strike(o, by, sim.bdmg[b]! * DIRECT.duel, sim.bx[b]!, sim.by[b]!, { source: SOURCE.launcher });
  else sim.hurtZombie(z, dmg, Math.cos(a), Math.sin(a), by, false, false, SOURCE.launcher);
}
/** The explosion lifts everybody off the ground, but nobody who is up there already */
function lift(sim: Sim, b: number): void {
  if (sim.replica) return;
  const x = sim.bx[b]!, y = sim.by[b]!, r = sim.bblast[b]!, p = sim.players[sim.bowner[b]!]!;
  let n = 0;
  sim.forNear(x, y, r, (z) => {
    if (n >= MOST || sim.zhp[z]! <= 0 || sim.zstun[z]! > 0) return;
    n++;
    toss(sim, z, HIGH.seconds);
  });
  for (const o of sim.players) if (o.alive && foes(o, p) && Math.hypot(o.x - x, o.y - y) < r) stagger(o, HIGH.seconds);
  show(sim, 'launcher', own(sim.blevel[b]!, 3), GRENADE.high, { x, y, n: Math.round(r), player: p.id });
}
/** The small ones: they fly over everybody and go off where they come down */
function scatter(sim: Sim, b: number): void {
  if (sim.bmode[b]! & (SMALL | OPEN)) return;
  const x = sim.bpx[b]!, y = sim.bpy[b]!, a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!) + Math.PI / 4;
  pops(sim, x, y, a, sim.bowner[b]!, sim.bdmg[b]! * POPS.share, sim.blevel[b]!);
}
function pops(sim: Sim, x: number, y: number, a: number, by: number, dmg: number, level: number): void {
  for (let n = 0; n < POPS.most; n++) sim.spawnBullet(x, y, a + (n * Math.PI * 2) / POPS.most, POPS.speed, POPS.seconds, dmg, 0, 0, POPS.blast, by, false, false, SOURCE.launcher, level, SMALL);
}

const launcher: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'reach', preview: { who: 'big', far: 380, seconds: 3 }, facts: { often: 'miss', passes: 1, reach: HOP.range },
      power: 1.3, plain: 1.35, stops: bounce,
      shape(s) { if (!(s.mode & HOLE)) s.def.range = HOP.first; },
      or: { purpose: 'one', facts: { extra: [1, DIRECT.more] }, duel: { extra: [1, DIRECT.duel] }, power: 0.92, stops(sim, b, why) { if (why === 'hit') direct(sim, b); return false; } },
    },
    {
      purpose: 'many', facts: { extra: [POPS.most, POPS.share], radius: POPS.blast },
      power: [1.31, 1], plain: 1.7, ends: scatter, clears: (sim, b) => !!(sim.bmode[b]! & SMALL),
      or: { purpose: 'safe', preview: { who: 'crowd' }, facts: { targets: MOST, stun: HIGH.seconds, bosses: HIGH.seconds * SHAKEN.boss }, duel: { targets: null }, power: [1.7, 1.02], ends: lift },
    },
    {
      purpose: 'many', preview: { after: 3, rounds: 1 },
      // In the arena it pulls nobody, but the explosion is wider
      facts: { often: PIT.every, radius: PIT.range, targets: PIT.most }, duel: { radius: WEAPONS.launcher.blast! * PIT.blast, targets: null },
      power: [1.34, 1.25, 1.65, 1.02], plain: 2.05,
      attack(s) {
        const n = s.p.beat[s.slot] + 1;
        if (n >= PIT.every) s.mode |= HOLE;
        s.p.beat[s.slot] = n >= PIT.every ? 0 : n;
      },
      shape(s) { if (s.mode & HOLE) { s.boost *= PIT.damage; s.def.speed! *= 0.85; } },
      stops(sim, b, why) {
        if (!(sim.bmode[b]! & HOLE) || sim.bmode[b]! & OPEN) return false;
        if (why === 'wall') { sim.bx[b] = sim.bpx[b]!; sim.by[b] = sim.bpy[b]!; }
        sim.bmode[b]! |= OPEN;
        // The way it flew stays in it, too slow to get anywhere
        const v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!) * 100;
        sim.bvx[b]! /= v; sim.bvy[b]! /= v;
        sim.blife[b] = sim.bmax[b] = PIT.seconds;
        sim.bblast[b]! *= PIT.blast;
        show(sim, 'launcher', sim.blevel[b]!, GRENADE.open, { x: sim.bx[b]!, y: sim.by[b]!, player: sim.bowner[b]! });
        return true;
      },
      clears: (sim, b) => !!(sim.bmode[b]! & OPEN),
      fly(sim, b) {
        if (sim.replica || !(sim.bmode[b]! & OPEN)) return;
        const x = sim.bx[b]!, y = sim.by[b]!;
        let left = PIT.most;
        sim.forNear(x, y, PIT.range, (z, d) => {
          if (d < 14 || left <= 0 || sim.zfly[z]! > 0 || sim.map.walled(x, y, sim.zx[z]!, sim.zy[z]!)) return;
          left--;
          const pull = (PIT.pull * ZOMBIES[sim.ztype[z]!]!.push) / d;
          sim.zkx[z]! += (x - sim.zx[z]!) * pull; sim.zky[z]! += (y - sim.zy[z]!) * pull;
        });
      },
    },
  ],
};

// ── Minigun ───────────────────────────────────────────────────────

/** Bits of Strike.mode: burning, fired while walking backwards, pushing, made for the big ones */
export const HOT = 1, BACKWARDS = 2, SHOVING = 4, HEAVY = 8;
export const BELT = { giant: 1, whirl: 2 } as const;
/** II: seconds of fire, and damage per second as so many rounds */
export const WARM = { seconds: 1, damage: 2, duel: 0.5 };
/** II B: how many times as fast somebody walks backwards while they fire, brisk: during a hurricane, which slows down nobody anyway, and what counts as backwards */
export const REVERSE = { stride: 1.8, brisk: 1.25, off: 1.9 };
/** III: how much harder every round pushes */
export const LEAD = { knock: 2.6 };
/** III B: for every unit that somebody is wider than a usual one, and at most so much. duel: against an opponent with the usual 100 health, each: for every 100 more */
export const GIANT = { more: 0.035, most: 0.8, usual: 14, duel: 0.25, each: 0.25 };
/** IV: every so many rounds, how far, and the damage as so many rounds */
export const WHIRL = { every: 50, r: 110, damage: 4, knock: 160, duel: 0.5 };
/** How much more somebody of this size takes */
export const giant = (radius: number): number => 1 + Math.min(GIANT.most, Math.max(0, radius - GIANT.usual) * GIANT.more);

/** dashA: where the feet go */
const backwards = (p: Player): boolean => p.moving && Math.abs(angleDiff(p.dashA, p.face)) > REVERSE.off;

/** What a bullet lights grows with fire instead of ranged */
const warm = (sim: Sim, b: number): number => { const s = sim.players[sim.bowner[b]!]!.stats; return (sim.bdmg[b]! * WARM.damage * damageBoost(s.fire)) / damageBoost(s.ranged); };

const minigun: WeaponLevels = {
  levels: [
    {},
    {
      purpose: 'many', facts: { extra: [1, WARM.damage * WARM.seconds], lasts: WARM.seconds }, duel: { extra: [1, WARM.damage * WARM.seconds * WARM.duel] },
      power: 1.25, plain: 1.35, fiery: true,
      attack(s) { s.mode |= HOT; },
      hit(sim, b, z, dead) {
        if (!dead) ignite(sim, z, WARM.seconds, warm(sim, b), sim.bowner[b]!, SOURCE.minigun, 0);
        return false;
      },
      meets(sim, b, o) { scald(o, sim.players[sim.bowner[b]!]!, SOURCE.minigun, WARM.seconds, warm(sim, b) * WARM.duel); },
      or: {
        purpose: 'move', facts: { often: 'back', walk: REVERSE.stride },
        power: 1.6,
        attack(s) { if (backwards(s.p)) s.mode |= BACKWARDS; },
        stride(p, slot) {
          if (p.using <= 0 || !backwards(p)) return 1;
          return p.weapons[slot].tier > 3 && p.beat[slot] >= WHIRL.every ? REVERSE.brisk : REVERSE.stride;
        },
      },
    },
    {
      purpose: 'safe', preview: { who: 'crowd', far: 100 }, facts: { push: LEAD.knock },
      power: [1.66, 2], plain: 1.7,
      attack(s) { s.mode |= SHOVING; },
      shape(s) { if (s.mode & SHOVING) s.def.knock *= LEAD.knock; },
      or: {
        purpose: 'one', facts: { most: GIANT.most },
        power: [1.18, 1.55],
        attack(s) { s.mode |= HEAVY; },
        wounds(sim, b, z) {
          const more = giant(radiusOf(sim, z));
          if (more > 1.2 && (b + sim.tick) % 5 === 0) show(sim, 'minigun', own(sim.blevel[b]!, 3), BELT.giant, { x: sim.bx[b]!, y: sim.by[b]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
          return more;
        },
        meets(sim, b, o) {
          const more = Math.min(GIANT.most, GIANT.duel + Math.max(0, o.stats.maxHp / 100 - 1) * GIANT.each);
          sim.strike(o, sim.bowner[b]!, sim.bdmg[b]! * more, sim.bx[b]!, sim.by[b]!, { source: SOURCE.minigun });
        },
      },
    },
    {
      purpose: 'many', preview: { who: 'around', after: 38 }, facts: { often: WHIRL.every, extra: [1, WHIRL.damage], radius: WHIRL.r, targets: MOST }, duel: { extra: [1, WHIRL.damage * WHIRL.duel], targets: null },
      power: [1.8, 2.15, 1.4, 1.7], plain: 2.05,
      carried(_, p, slot) { if (paused(p, slot)) p.beat[slot] = 0; },
      attack(s) {
        const { sim, p } = s, n = Math.min(60000, p.beat[s.slot] + 1);
        p.beat[s.slot] = n;
        if (n % WHIRL.every) return;
        show(sim, 'minigun', s.tier, BELT.whirl, { x: p.x, y: p.y, player: p.id });
        splash(sim, { of: 'minigun', by: p.id, x: p.x, y: p.y, r: WHIRL.r, dmg: damageOf(sim, p, s.def.damage * s.power * WHIRL.damage), knock: WHIRL.knock, fade: 0.2, duel: WHIRL.duel });
      },
      brisk: (p, slot) => p.beat[slot] >= WHIRL.every,
    },
  ],
};

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = { smg, shotgun, rifle, launcher, minigun };

// ── Bullet storm ──────────────────────────────────────────────────

/** Modes on top of STORMING: a missed round that waits in the air, and one that comes back */
export const STILL = 1, BACK = 2;
export const TEMPEST = { trip: 1, back: 2 } as const;
/** II: how long the brass stays after the storm, how often somebody in it trips and for how long */
export const BRASS = { goes: 0.6, after: 3, every: 2.2, seconds: 0.35 };
/** III: how much faster it is at the end, which STORM.power already counts. duel: share of the damage a round keeps for that against opponents */
export const CRESCENDO = { more: 0.4, duel: 0.84 };
/** IV: how hard every round drives sideways, and how close to the aim nobody is driven any more */
const HERD = { push: 95, enough: 0.35 };
/** V: at most so many rounds wait, seconds of silence after the storm, and what comes back: speed, share of the damage */
export const FINALE = { most: 60, silence: 0.4, speed: 1000, share: 0.3 };

const lasts = (tier: number): number => byTier(STORM.seconds, STORM.perTier, tier);
/** How fast the storm fires with so many seconds left, and what a round is worth */
export function crescendo(tier: number, left: number, arena = false): { pace: number; share: number } {
  const { pace } = rulesOf('storm', tier);
  return pace ? { pace: pace(Math.min(1, Math.max(0, 1 - left / lasts(tier)))), share: arena ? CRESCENDO.duel : 1 } : { pace: 1, share: 1 };
}

/** Whoever walks over the brass stumbles, everybody at a time of their own */
function stumble(sim: Sim, p: Player): void {
  if (sim.replica) return;
  const brass = sim.zones.filter((z) => z.kind === 'brass' && z.owner === p.id).at(-1), every = Math.round(BRASS.every / TICK);
  if (!brass) return;
  let shown = 0;
  sim.forNear(brass.x, brass.y, brass.r, (z) => {
    if ((sim.tick + sim.zid[z]! * 7) % every || sim.zstun[z]! > 0 || sim.zair[z]! > 0 || sim.zrise[z]! > 0) return;
    daze(sim, z, BRASS.seconds);
    if (!isBoss(sim.ztype[z]!) && shown++ < 2) show(sim, 'storm', 2, TEMPEST.trip, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
  });
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  storm: {
    levels: [
      {},
      {
        used(sim, p, tier) {
          if (sim.replica) return;
          // What lies there from before rolls away
          for (const z of sim.zones) if (z.kind === 'brass' && z.owner === p.id) z.life = Math.min(z.life, BRASS.goes);
          const brass = addZone(sim, p, 'brass', p.x, p.y, 1);
          if (brass) brass.life = lasts(tier) + BRASS.after;
        },
        carried: stumble,
      },
      { pace: (spent) => 1 + CRESCENDO.more * spent },
      {
        // Around the gunner, the short way to where they look, never across them
        hit(sim, b, z) {
          const p = sim.players[sim.bowner[b]!];
          if (!p) return false;
          const a = Math.atan2(sim.zy[z]! - p.y, sim.zx[z]! - p.x), off = angleDiff(p.face, a);
          if (Math.abs(off) < HERD.enough) return false;
          const push = HERD.push * ZOMBIES[sim.ztype[z]!]!.push * Math.sign(off);
          sim.zkx[z]! -= Math.sin(a) * push; sim.zky[z]! += Math.cos(a) * push;
          return false;
        },
      },
      {
        stops(sim, b, why) {
          const mode = sim.bmode[b]! - STORMING, by = sim.bowner[b]!, p = sim.players[by];
          if (why === 'hit' || sim.arena || !p || sim.bblast[b] || mode === BACK) return false;
          // The silence is over
          if (mode === STILL) {
            const dx = p.x - sim.bx[b]!, dy = p.y - sim.by[b]!, d = Math.max(1, Math.hypot(dx, dy));
            if (!p.alive) return false;
            sim.bmode[b] = STORMING + BACK;
            sim.bvx[b] = (dx / d) * FINALE.speed; sim.bvy[b] = (dy / d) * FINALE.speed;
            sim.blife[b] = sim.bmax[b] = Math.max(0.02, (d - PLAYER_RADIUS) / FINALE.speed);
            sim.bpierce[b] = Math.max(1, sim.bpierce[b]!);
            return true;
          }
          if (sim.hasHit(b) || p.storm <= 0) return false;
          let waiting = 0;
          for (let i = 0; i < sim.bn; i++) if (sim.bowner[i] === by && sim.bmode[i] === STORMING + STILL && sim.bsource[i] === SOURCE.storm) waiting++;
          if (waiting >= FINALE.most) return false;
          sim.bx[b] = sim.bpx[b]!; sim.by[b] = sim.bpy[b]!;
          const v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!) * 100;
          sim.bvx[b]! /= v; sim.bvy[b]! /= v;
          sim.bmode[b] = STORMING + STILL;
          sim.bdmg[b]! *= FINALE.share;
          sim.blife[b] = sim.bmax[b] = FINALE.silence;
          return true;
        },
        // As long as the storm goes on, no time passes for them
        fly(sim, b) {
          const p = sim.players[sim.bowner[b]!];
          if (sim.bmode[b] === STORMING + STILL && p && p.alive && p.storm > 0) sim.blife[b] = FINALE.silence;
        },
        clears: (sim, b) => sim.bmode[b] === STORMING + STILL,
        carried(sim, p) {
          stumble(sim, p);
          // The moment they turn around
          const slot = p.abilities[0].id === 'storm' ? 0 : 1;
          if (p.storm > 0) p.after[slot] = FINALE.silence;
          if (p.storm > 0 || p.after[slot] <= 0) return;
          p.after[slot] = Math.max(0, p.after[slot] - TICK);
          if (p.after[slot] === 0 && !sim.arena) show(sim, 'storm', 5, TEMPEST.back, { x: p.x, y: p.y, player: p.id });
        },
      },
    ],
  },
};
