/**
 * Submachine gun, shotgun, rifle, grenade launcher, minigun and the bullet storm. See docs/levels.md.
 *
 * What a gun counts stands in p.beat of its slot, which clients know and predict:
 *   smg      bits 0 to 3 rounds in a row, 4 to 7 rounds that come out two at a time, 8 to 11 rounds until the next hornet
 *   shotgun  0, 1 = being loaded from empty, 2 = the first shell is the slam
 *   rifle    ticks its owner has been standing still
 *   launcher grenades since the last implosion
 *   minigun  rounds without a pause
 * Everything that is still to happen (bomblets, the implosion, the seam, still rounds) is a bullet with a mode of its own,
 * so there is nothing else to save.
 */
import { STORM, WEAPONS, Z_BOSS, ZOMBIES, byTier, type AbilityId, type WeaponId } from '../content';
import { ignite } from '../burn';
import { SOURCE } from '../tally';
import { PLAYER_RADIUS, TICK, akimbo, angleDiff, type Player, type Sim } from '../sim';
import { addZone } from '../units';
import { rulesOf } from '.';
import { MOST, daze, mark, radiusOf, shoot, show, splash } from './toolbox';
import { STORMING, type AbilityLevels, type WeaponLevels } from './types';

/** A gun counts as let go after so many seconds without a shot */
const PAUSE = 0.18;
const paused = (p: Player, slot: 0 | 1): boolean => p.weaponCd[slot] < -PAUSE;
const damageOf = (sim: Sim, p: Player, base: number): number => sim.damageOf(p, base, 'ranged');

// ── Submachine gun ────────────────────────────────────────────────

/** Modes: steady and double are bits that go together, a hornet is alone */
export const STEADY = 1, DOUBLE = 2, HORNET = 4;
/** II: so many rounds in a row and only this share of the spread is left */
export const STITCH = { rounds: 10, spread: 0.33 };
/** III: at most so many rounds come out two at a time. Whoever never reloads gets the last two of every ten. */
export const STACK = { most: 10, fan: 0.055, endless: 8 };
/** IV: every so many rounds. stings: how often it stings, every seconds at most, and what each of them does */
export const SWARM = { every: 10, stings: 3, again: 0.3, damage: 1.5, speed: 430, seconds: 2, range: 230, turn: 11 };
const heat = (beat: number) => beat & 15, doubles = (beat: number) => (beat >> 4) & 15, tenth = (beat: number) => (beat >> 8) & 15;
const packed = (h: number, d: number, n: number) => h | (d << 4) | (n << 8);
/** Rounds that still come out two at a time */
export const stacked = (p: Player, slot: 0 | 1): number => doubles(p.beat[slot]);
/** 0 to 1: how steady it is right now */
export const steadiness = (p: Player, slot: 0 | 1): number => Math.min(1, heat(p.beat[slot]) / STITCH.rounds);

/** Towards the closest one, in circles as long as it may not sting */
function buzz(sim: Sim, b: number): void {
  if (sim.bmode[b] !== HORNET) return;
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
      power: 1.27, plain: 1.35,
      carried(_, p, slot) { if (paused(p, slot)) p.beat[slot] &= ~15; },
      attack(s) {
        const { p, slot } = s, b = p.beat[slot];
        if (heat(b) >= STITCH.rounds) s.mode |= STEADY;
        p.beat[slot] = packed(Math.min(STITCH.rounds, heat(b) + 1), doubles(b), tenth(b));
      },
      shape(s) { if (s.mode & STEADY && s.mode < HORNET) s.def.spread! *= STITCH.spread; },
    },
    {
      power: 1.5, plain: 1.7,
      loaded(_, p, slot, full, had) { if (full) p.beat[slot] = packed(0, Math.min(STACK.most, had), tenth(p.beat[slot])); },
      attack(s) { stitch(s.p, s.slot, s, false); },
      shape(s) {
        if (s.mode >= HORNET) return;
        if (s.mode & STEADY) s.def.spread! *= STITCH.spread;
        if (s.mode & DOUBLE) { s.def.pellets = 2; s.def.fan = STACK.fan; }
      },
    },
    {
      power: 1.55, plain: 2.05,
      attack(s) { stitch(s.p, s.slot, s, true); },
      shape(s) {
        if (s.mode === HORNET) {
          // It goes through as many as it stings, also on clients, which do not know whom it hits
          Object.assign(s.def, { speed: SWARM.speed, range: SWARM.speed * SWARM.seconds, pierce: SWARM.stings, knock: 0, spread: 0.5 });
          s.boost *= SWARM.damage;
          return;
        }
        if (s.mode & STEADY) s.def.spread! *= STITCH.spread;
        if (s.mode & DOUBLE) { s.def.pellets = 2; s.def.fan = STACK.fan; }
      },
      fly: buzz,
      hit(sim, b, z) {
        if (sim.bmode[b] !== HORNET) return false;
        if (++sim.bcount[b]! >= SWARM.stings) sim.blife[b] = 0;
        show(sim, 'smg', 4, SMG.sting, { x: sim.zx[z]!, y: sim.zy[z]!, player: sim.bowner[b]! });
        return true;
      },
    },
  ],
};
export const SMG = { sting: 1 } as const;
/** What the next round of a level III or IV is */
function stitch(p: Player, slot: 0 | 1, s: { mode: number; left: number }, hornets: boolean): void {
  const b = p.beat[slot], n = (tenth(b) + 1) % SWARM.every;
  let left = doubles(b);
  if (heat(b) >= STITCH.rounds) s.mode |= STEADY;
  if (left > 0 || (!s.left && n >= STACK.endless)) { s.mode |= DOUBLE; left = Math.max(0, left - 1); }
  if (hornets && n === 0) s.mode = HORNET;
  p.beat[slot] = packed(Math.min(STITCH.rounds, heat(b) + 1), left, n);
}

// ── Shotgun ───────────────────────────────────────────────────────

/** Modes: both barrels at once, and a pellet that was thrown on by somebody who burst */
export const SLAM = 1, STRAY = 2;
export const BLAST = { wall: 1, thunder: 2 } as const;
/** II: damage of the first shell, how far it throws its owner back, and every how many shells it comes for whoever never reloads */
const FIRST = { damage: 2, duel: 1.5, kick: 330, every: 6 };
/** III: how far ahead there has to be something, seconds on the ground, and the damage as so many pellets */
const BREACH = { reach: 34, seconds: 0.8, damage: 0.9 };
/** IV: so many pellets of one shot, how far apart they may be, and what flies on: how many, how far, share of the damage */
export const CLAP = { pellets: 5, apart: 90, on: 6, fan: 0.26, range: 260, share: 1 };

/** Is there something right behind zombie z, in the direction a? */
function stands(sim: Sim, z: number, a: number): boolean {
  const r = radiusOf(sim, z), d = r + BREACH.reach, cx = Math.cos(a), cy = Math.sin(a), x = sim.zx[z]! + cx * d, y = sim.zy[z]! + cy * d;
  if (sim.map.isSolid(x, y) || sim.map.isBlocked(x, y)) return true;
  if (sim.barrels.some((b) => b.hp > 0 && Math.hypot(b.x - x, b.y - y) < 14 + r)) return true;
  let met = false;
  sim.forNear(x, y, 4, (o) => { if (o !== z && sim.zhp[o]! > 0) met = true; });
  return met;
}
/** Thrown against something: the push hurts, and it lies there. Whoever lies there already does not fall again. */
function breach(sim: Sim, b: number, z: number): void {
  const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!);
  if (sim.zstun[z]! > 0 || !stands(sim, z, a)) return;
  daze(sim, z, BREACH.seconds);
  show(sim, 'shotgun', 3, BLAST.wall, { x: sim.zx[z]! + Math.cos(a) * radiusOf(sim, z), y: sim.zy[z]! + Math.sin(a) * radiusOf(sim, z), a, player: sim.bowner[b]! });
  sim.hurtZombie(z, sim.bdmg[b]! * BREACH.damage, 1, 0, sim.bowner[b]!, false, false, sim.bsource[b]!);
}
/** All pellets of one shot are about to hit z: they do it at once, and as many fly on out of it */
function clap(sim: Sim, b: number, z: number): boolean {
  const x = sim.zx[z]!, y = sim.zy[z]!, by = sim.bowner[b]!, r = radiusOf(sim, z) + 5, rest: number[] = [];
  for (let i = 0; i < sim.bn; i++) {
    if (i === b || sim.bowner[i] !== by || sim.bsource[i] !== SOURCE.shotgun || sim.blevel[i] !== sim.blevel[b] || sim.bmode[i] === STRAY || sim.blife[i]! <= 0) continue;
    const dx = x - sim.bx[i]!, dy = y - sim.by[i]!, v = Math.hypot(sim.bvx[i]!, sim.bvy[i]!), cx = sim.bvx[i]! / v, cy = sim.bvy[i]! / v, along = dx * cx + dy * cy;
    if (along > -r && along < CLAP.apart && Math.abs(dx * cy - dy * cx) < r) rest.push(i);
  }
  if (rest.length + 1 < CLAP.pellets) return false;
  let sum = 0, vx = sim.bvx[b]!, vy = sim.bvy[b]!;
  for (const i of rest) { sum += sim.bdmg[i]!; vx += sim.bvx[i]!; vy += sim.bvy[i]!; sim.blife[i] = 0; sim.bdmg[i] = 0; }
  const a = Math.atan2(vy, vx), knock = sim.bknock[b]! * rest.length, dmg = sim.bdmg[b]! * CLAP.share;
  sim.hurtZombie(z, sum, Math.cos(a) * knock, Math.sin(a) * knock, by, false, false, SOURCE.shotgun);
  show(sim, 'shotgun', 4, BLAST.thunder, { x, y, a, player: by });
  onward(sim, x, y, a, by, dmg, sim.zid[z]!);
  return true;
}
function onward(sim: Sim, x: number, y: number, a: number, by: number, dmg: number, from = 0): void {
  for (let n = 0; n < CLAP.on; n++) {
    shoot(sim, { of: 'shotgun', tier: 4, by, x, y, a: a + (n - (CLAP.on - 1) / 2) * CLAP.fan, speed: WEAPONS.shotgun.speed, range: CLAP.range, dmg, knock: 90, mode: STRAY });
    if (from) sim.meet(sim.bn - 1, from);
  }
}

const shotgun: WeaponLevels = {
  levels: [
    {},
    {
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
        if (!slam) return;
        s.mode = SLAM;
        p.kx -= Math.cos(p.face) * FIRST.kick; p.ky -= Math.sin(p.face) * FIRST.kick;
      },
      shape(s) { if (s.mode === SLAM) { s.boost *= s.sim.arena ? FIRST.duel : FIRST.damage; s.def.knock *= 1.5; } },
    },
    { power: 1.55, plain: 1.7, hit(sim, b, z, dead) { if (!dead) breach(sim, b, z); return false; } },
    {
      power: 1.95, plain: 2.05,
      hit(sim, b, z, dead) {
        if (sim.bmode[b] === STRAY) return false;
        if (!clap(sim, b, z) && !dead) breach(sim, b, z);
        return false;
      },
    },
  ],
  replay(sim, e) { if (e.kind === BLAST.thunder) onward(sim, e.x, e.y, e.a, Math.max(0, e.player), 0); },
};

// ── Rifle ─────────────────────────────────────────────────────────

export const BEAM = 1, SEAM = 2;
/** 1 to 4: goes through one more. Then the mark, the seam that is left behind and its tearing open. */
export const PIERCED = 4;
export const RIFLE = { spot: 5, seam: 6, tear: 7 } as const;
/** II: seconds a mark lasts, and what everybody does more to whoever has it */
const SPOT = { seconds: 4, more: 0.2 };
/** III: every body on the way adds so much, at most so many times */
const OVER = { more: 0.25, most: 4 };
/** IV: seconds of standing still, the beam, and the seam: when it opens, how wide it is and its share of the damage */
export const LANCE = { seconds: 0.7, damage: 1.25, speed: 2600, range: 1500, pierce: MOST - 1, wait: 0.5, width: 26, share: 0.45 };
/** Form events only have small numbers for a length */
export const SEAM_UNIT = 8;

/** Factor on whatever hurts zombie z */
export const spotted = (sim: Sim, z: number): number => (sim.zmarkt[z]! > 0 && sim.zmarkof[z] === SOURCE.rifle ? 1 + SPOT.more : 1);
export const braced = (p: Player, slot: 0 | 1): boolean => p.beat[slot] * TICK >= LANCE.seconds - 1e-6;
/** 0 to 1: how far somebody is with that */
export const bracing = (p: Player, slot: 0 | 1): number => Math.min(1, (p.beat[slot] * TICK) / LANCE.seconds);

function pierced(sim: Sim, b: number, z: number, dead: boolean): void {
  const n = ++sim.bcount[b]!, by = sim.bowner[b]!, at = { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: by };
  if (n === 1 && !dead) {
    const had = sim.zmarkt[z]! > 0 && sim.zmarkof[z] === SOURCE.rifle;
    if (had) sim.zmark[z] = 0;
    mark(sim, z, by, 'rifle', SPOT.seconds);
    if (!had) show(sim, 'rifle', 2, RIFLE.spot, at);
  }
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
    { power: 1.25, plain: 1.35, hit(sim, b, z, dead) { pierced(sim, b, z, dead); return false; } },
    {
      power: 1.3, plain: 1.7,
      hit(sim, b, z, dead) {
        pierced(sim, b, z, dead);
        const n = sim.bcount[b]!;
        if (n > OVER.most) return false;
        sim.bdmg[b]! *= 1 + OVER.more;
        if (n > 1) show(sim, 'rifle', 3, n - 1, { x: sim.zx[z]!, y: sim.zy[z]!, a: Math.atan2(sim.bvy[b]!, sim.bvx[b]!), player: sim.bowner[b]! });
        return false;
      },
    },
    {
      power: 1.55, plain: 2.05, stats: { range: 1100 },
      carried(_, p, slot) {
        const held = (p.active === slot || akimbo(p)) && !p.moving && p.storm <= 0;
        p.beat[slot] = held ? Math.min(Math.round(LANCE.seconds / TICK), p.beat[slot] + 1) : 0;
      },
      attack(s) {
        if (braced(s.p, s.slot)) s.mode = BEAM;
        s.p.beat[s.slot] = 0;
      },
      shape(s) {
        if (s.mode !== BEAM) return;
        s.boost *= LANCE.damage;
        Object.assign(s.def, { speed: LANCE.speed, range: LANCE.range, pierce: LANCE.pierce, spread: 0 });
      },
      clears: (sim, b) => sim.bmode[b] === SEAM,
      // Where the beam ends, its way stays behind. The seam waits at the muzzle and turns as the beam flew.
      ends(sim, b) {
        const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), by = sim.bowner[b]!;
        if (sim.replica || sim.arena) return;
        if (sim.bmode[b] === SEAM) {
          const x = sim.bx[b]!, y = sim.by[b]!, long = sim.bknock[b]!;
          show(sim, 'rifle', 4, RIFLE.tear, { x, y, a, n: Math.round(long / SEAM_UNIT), player: by });
          tear(sim, x, y, a, long, sim.bdmg[b]!, by);
          return;
        }
        if (sim.bmode[b] !== BEAM) return;
        const v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!), long = Math.min(LANCE.range, v * (sim.bmax[b]! - Math.max(0, sim.blife[b]!))), x = sim.bx[b]! - Math.cos(a) * long, y = sim.by[b]! - Math.sin(a) * long;
        show(sim, 'rifle', 4, RIFLE.seam, { x, y, a, n: Math.round(long / SEAM_UNIT), player: by });
        const plain = sim.bdmg[b]! / (1 + OVER.more) ** Math.min(OVER.most, sim.bcount[b]!);
        sim.spawnBullet(x, y, a, 0.01, LANCE.wait, plain * LANCE.share, long, 0, 0, by, false, false, SOURCE.rifle, 4, SEAM);
      },
    },
  ],
};

// ── Grenade launcher ──────────────────────────────────────────────

/** Modes of a grenade: it has bounced, it is one of the small ones, it will pull everybody together, it is doing that */
export const BOUNCED = 1, SMALL = 2, HOLE = 4, OPEN = 5;
export const GRENADE = { bounce: 1, open: 2 } as const;
/** II: how far it goes on, and how fast */
const HOP = { range: 150, speed: 0.8 };
/** III: how many, how long and how fast they fly, their share of the damage and how wide they burst */
export const POPS = { most: 4, seconds: 0.4, speed: 190, share: 0.2, blast: 52 };
/** IV: every so many. Seconds and reach of the pull, how hard, and the blast after it */
export const PIT = { every: 4, seconds: 0.6, range: 170, pull: 38, most: 24, damage: 1, blast: 1.2 };

/** Off the wall, or on along the ground */
function bounce(sim: Sim, b: number, why: 'spent' | 'wall' | 'hit'): boolean {
  if (sim.bmode[b] !== 0 || why === 'hit') return false;
  const x = sim.bpx[b]!, y = sim.bpy[b]!, vx = sim.bvx[b]!, vy = sim.bvy[b]!, stopped = (tx: number, ty: number) => sim.map.isSolid(tx, ty) || sim.map.isBlocked(tx, ty);
  if (why === 'wall') {
    const flat = stopped(sim.bx[b]!, y), high = stopped(x, sim.by[b]!);
    if (flat || !high) sim.bvx[b] = -vx;
    if (high || !flat) sim.bvy[b] = -vy;
    sim.bx[b] = x; sim.by[b] = y;
  }
  sim.bvx[b]! *= HOP.speed; sim.bvy[b]! *= HOP.speed;
  sim.bmode[b] = BOUNCED;
  sim.blife[b] = sim.bmax[b] = HOP.range / Math.hypot(sim.bvx[b]!, sim.bvy[b]!);
  show(sim, 'launcher', 2, GRENADE.bounce, { x: sim.bx[b]!, y: sim.by[b]!, player: sim.bowner[b]! });
  return true;
}
/** The small ones: they fly over everybody and go off where they come down */
function scatter(sim: Sim, b: number): void {
  const m = sim.bmode[b]!;
  if (m === SMALL || m === OPEN) return;
  const x = sim.bpx[b]!, y = sim.bpy[b]!, a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!) + Math.PI / 4;
  pops(sim, x, y, a, sim.bowner[b]!, sim.bdmg[b]! * POPS.share, sim.blevel[b]!);
}
function pops(sim: Sim, x: number, y: number, a: number, by: number, dmg: number, level: number): void {
  for (let n = 0; n < POPS.most; n++) sim.spawnBullet(x, y, a + (n * Math.PI * 2) / POPS.most, POPS.speed, POPS.seconds, dmg, 0, 0, POPS.blast, by, false, false, SOURCE.launcher, level, SMALL);
}

const launcher: WeaponLevels = {
  levels: [
    {},
    { power: 1.3, plain: 1.35, stops: bounce },
    { power: 1.31, plain: 1.7, ends: scatter, clears: (sim, b) => sim.bmode[b] === SMALL },
    {
      power: 1.34, plain: 2.05,
      attack(s) {
        const n = s.p.beat[s.slot] + 1;
        if (n >= PIT.every) s.mode = HOLE;
        s.p.beat[s.slot] = n >= PIT.every ? 0 : n;
      },
      shape(s) { if (s.mode === HOLE) { s.boost *= PIT.damage; s.def.speed! *= 0.85; } },
      stops(sim, b, why) {
        if (sim.bmode[b] !== HOLE) return sim.bmode[b] === OPEN ? false : bounce(sim, b, why);
        if (why === 'wall') { sim.bx[b] = sim.bpx[b]!; sim.by[b] = sim.bpy[b]!; }
        sim.bmode[b] = OPEN;
        // The way it flew stays in it, too slow to get anywhere
        const v = Math.hypot(sim.bvx[b]!, sim.bvy[b]!) * 100;
        sim.bvx[b]! /= v; sim.bvy[b]! /= v;
        sim.blife[b] = sim.bmax[b] = PIT.seconds;
        sim.bblast[b]! *= PIT.blast;
        show(sim, 'launcher', 4, GRENADE.open, { x: sim.bx[b]!, y: sim.by[b]!, player: sim.bowner[b]! });
        return true;
      },
      clears: (sim, b) => sim.bmode[b] === SMALL || sim.bmode[b] === OPEN,
      fly(sim, b) {
        if (sim.replica || sim.bmode[b] !== OPEN) return;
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

export const HOT = 1;
export const BELT = { ping: 1, whirl: 2 } as const;
/** II: rounds until the barrels glow, about 1.5 s. The fire: seconds, and damage per second as so many rounds */
export const WARM = { rounds: 33, seconds: 1, damage: 2 };
/** III: acid this far away and this much to the side is shot out of the air */
const SHIELD = { range: 260, half: 0.6 };
/** IV: every so many rounds, how far, and the damage as so many rounds */
export const WHIRL = { every: 50, r: 110, damage: 4, knock: 160 };

const warmUp = (s: { p: Player; slot: 0 | 1; mode: number }): number => {
  const n = Math.min(60000, s.p.beat[s.slot] + 1);
  s.p.beat[s.slot] = n;
  if (n > WARM.rounds) s.mode = HOT;
  return n;
};
/** 0 to 1: how hot the barrels are */
export const warmth = (p: Player, slot: 0 | 1): number => Math.min(1, p.beat[slot] / WARM.rounds);
function guard(sim: Sim, p: Player): void {
  if (sim.replica || !sim.shots.length) return;
  const n = sim.shots.findIndex((o) => Math.hypot(o.x - p.x, o.y - p.y) < SHIELD.range && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), p.face)) < SHIELD.half);
  if (n < 0) return;
  const { x, y } = sim.shots[n]!;
  sim.shots.splice(n, 1);
  sim.events.push({ t: 'splash', x, y });
  show(sim, 'minigun', 3, BELT.ping, { x, y, player: p.id });
}

const minigun: WeaponLevels = {
  levels: [
    {},
    {
      power: 1.32, plain: 1.35,
      carried(_, p, slot) { if (paused(p, slot)) p.beat[slot] = 0; },
      attack(s) { warmUp(s); },
      hit(sim, b, z, dead) {
        if (!dead && sim.bmode[b] === HOT) ignite(sim, z, WARM.seconds, sim.bdmg[b]! * WARM.damage, sim.bowner[b]!, SOURCE.minigun, 0);
        return false;
      },
    },
    { power: 1.66, plain: 1.7, attack(s) { warmUp(s); guard(s.sim, s.p); } },
    {
      power: 1.95, plain: 2.05,
      attack(s) {
        const { sim, p } = s, n = warmUp(s);
        guard(sim, p);
        if (n % WHIRL.every) return;
        show(sim, 'minigun', 4, BELT.whirl, { x: p.x, y: p.y, player: p.id });
        splash(sim, { of: 'minigun', by: p.id, x: p.x, y: p.y, r: WHIRL.r, dmg: damageOf(sim, p, s.def.damage * s.power * WHIRL.damage), knock: WHIRL.knock, fade: 0.2, duel: 0.5 });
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
export const BRASS = { after: 3, every: 2.2, seconds: 0.35 };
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
  const brass = sim.zones.find((z) => z.kind === 'brass' && z.owner === p.id), every = Math.round(BRASS.every / TICK);
  if (!brass) return;
  let shown = 0;
  sim.forNear(brass.x, brass.y, brass.r, (z) => {
    if ((sim.tick + sim.zid[z]! * 7) % every || sim.zstun[z]! > 0 || sim.zair[z]! > 0 || sim.zrise[z]! > 0) return;
    daze(sim, z, BRASS.seconds);
    if (sim.ztype[z] !== Z_BOSS && shown++ < 2) show(sim, 'storm', 2, TEMPEST.trip, { x: sim.zx[z]!, y: sim.zy[z]!, player: p.id });
  });
}

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  storm: {
    levels: [
      {},
      {
        used(sim, p, tier) {
          if (sim.replica) return;
          sim.zones = sim.zones.filter((z) => z.kind !== 'brass' || z.owner !== p.id);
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
