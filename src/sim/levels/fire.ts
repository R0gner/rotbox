/** Flamethrower, torch, flare gun, sprayer, molotov, dragon cannon, fire dash and inferno. See docs/levels.md. */
import { DUEL, FIRE, ZONES, Z_BOSS, byTier, abilityPower, levelPower, weaponAt, zombieHpScale, type AbilityId, type WeaponId, type ZoneKind } from '../content';
import { sear } from '../burn';
import { foes } from '../duel';
import { scorch } from '../kits/pyro';
import { PLAYER_RADIUS, TICK, angleDiff, visible, type Player, type PlayerInput, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { addUnit, addZone, type Zone } from '../units';
import { later, runDue } from './heavy';
import { MOST, radiusOf, shoot, show, splash, type Splash } from './toolbox';
import type { AbilityLevels, Strike, WeaponLevels } from './types';

/** Kinds of the form events */
export const FLAMER = { flare: 1, wall: 2 } as const;
export const TORCH = { drop: 1, breath: 2, bird: 3 } as const;
export const FLARE = { signal: 1, light: 2, call: 3, shadow: 4, impact: 5 } as const;
export const BREW = { blend: 1, tar: 2, spirits: 3, crate: 4 } as const;
export const DRAGON = { coin: 1, ancient: 2 } as const;
export const DASH = { loop: 1, smoke: 2, blast: 3 } as const;
export const SUN = { kindled: 1, back: 2, ash: 3, rise: 4, ray: 5 } as const;

// ── What several of them need ────────────────────────────────────

/** What a hit of this weapon does at its level, or a share of it */
const worth = (sim: Sim, p: Player, id: WeaponId, tier: number, share = 1): number => {
  const def = weaponAt(id, tier);
  return sim.damageOf(p, def.damage * levelPower(id, tier) * share, def.kind === 'melee' ? 'melee' : 'ranged');
};
/** Like the ring of an inferno: grows with the health of the zombies */
const blaze = (sim: Sim, p: Player, damage: number, power: number): number => sim.damageOf(p, damage * power * zombieHpScale(sim.wave), 'other');
const slotOf = (p: Player, id: WeaponId): 0 | 1 => (p.weapons[0].id === id ? 0 : 1);
const ticks = (seconds: number) => Math.round(seconds / TICK);

/** A small explosion: like splash(), but barrels and crates go up as well */
function blast(sim: Sim, s: Splash): void {
  if (sim.replica) return;
  splash(sim, { flame: true, duel: 0.5, ...s });
  for (const b of sim.barrels) if (Math.hypot(b.x - s.x, b.y - s.y) < s.r) { b.hp -= s.dmg; if (!b.keg) b.by = s.by; }
  for (const c of sim.crates) if (Math.hypot(c.x - s.x, c.y - s.y) < s.r) c.hp -= s.dmg;
}
/** Bullet b turns towards whoever is worth it most: the closest one that it has not just hit. Clients do the same. */
function steer(sim: Sim, b: number, range: number, cone: number, turn: number, bonus?: (z: number) => number): void {
  const x = sim.bx[b]!, y = sim.by[b]!, vx = sim.bvx[b]!, vy = sim.bvy[b]!, a = Math.atan2(vy, vx);
  let best = 1e9, off = 0, most = turn;
  const consider = (tx: number, ty: number, d: number, extra: number, limit: number) => {
    const to = angleDiff(Math.atan2(ty - y, tx - x), a), score = d + Math.abs(to) * 60 - extra;
    if (Math.abs(to) < cone && score < best && sim.map.lineOfSight(x, y, tx, ty)) { best = score; off = to; most = limit; }
  };
  sim.forNear(x, y, range, (z, d) => { if (sim.zhp[z]! > 0 && !(sim.zrise[z]! > 0) && !sim.metBy(b, sim.zid[z]!)) consider(sim.zx[z]!, sim.zy[z]!, d, bonus?.(z) ?? 0, turn); });
  const owner = sim.players[sim.bowner[b]!]!;
  for (const o of sim.players) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (visible(o) && foes(o, owner) && d < range && !sim.metBy(b, -(o.id + 1))) consider(o.x, o.y, d, 0, turn * DUEL.seek);
  }
  const by = Math.max(-most, Math.min(most, off)), cos = Math.cos(by), sin = Math.sin(by);
  sim.bvx[b] = vx * cos - vy * sin;
  sim.bvy[b] = vx * sin + vy * cos;
}
/** Where bullet b came down, back out of the wall it may have flown into */
const spotOf = (sim: Sim, b: number) => (sim.map.isSolid(sim.bx[b]!, sim.by[b]!) ? { x: sim.bpx[b]!, y: sim.bpy[b]! } : { x: sim.bx[b]!, y: sim.by[b]! });
const ownZones = (sim: Sim, p: Player, ...kinds: ZoneKind[]): Zone[] => sim.zones.filter((z) => z.owner === p.id && kinds.includes(z.kind));
const near = (z: Zone, x: number, y: number) => Math.hypot(z.x - x, z.y - y);
const without = (sim: Sim, gone: readonly Zone[]) => { sim.zones = sim.zones.filter((z) => !gone.includes(z)); };

// ── Flamethrower ─────────────────────────────────────────────────

/** Modes: a hotter flame, and the pieces of the wall */
export const BLUE = 1, WALL = 2;
/** damage: share of what a second of the flames does */
const BACKDRAFT = { r: 66, every: 0.25, most: 6, damage: 0.8 };
/** after: seconds on the same one, gap: no longer than this without a hit. p.beat of its slot: ticks that it stays blue */
const HOT = { after: 1, gap: 0.2, stays: 0.7, range: 1.3, damage: 1.6 };
/** After as many shots without a pause as the tank holds */
const LUNG = { pause: 0.3, pieces: 7, gap: 27, ahead: 26, range: 250, speed: 300, damage: 9, knock: 130 };

const flared = new WeakMap<Player, number>();
/** Whoever dies in flames goes up in them */
function backdraft(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  if (by !== p.id || p.active !== slot || !(sim.zburn[z]! > 0) || sim.tick - (flared.get(p) ?? -99) < ticks(BACKDRAFT.every)) return;
  flared.set(p, sim.tick);
  const x = sim.zx[z]!, y = sim.zy[z]!, { tier } = p.weapons[slot];
  show(sim, 'flamer', tier, FLAMER.flare, { x, y, player: p.id });
  splash(sim, { of: 'flamer', by: p.id, x, y, r: BACKDRAFT.r, dmg: worth(sim, p, 'flamer', tier, BACKDRAFT.damage), most: BACKDRAFT.most, flame: true, duel: 0.5 });
}
const targets = new WeakMap<Player, { id: number; since: number; last: number }>();
function heatUp(sim: Sim, b: number, z: number): boolean {
  const p = sim.players[sim.bowner[b]!]!, t = targets.get(p), id = sim.zid[z]!, now = sim.tick;
  if (!t || now - t.last > ticks(HOT.gap)) { targets.set(p, { id, since: now, last: now }); return false; }
  if (t.id !== id) return false;
  t.last = now;
  if (now - t.since >= ticks(HOT.after)) p.beat[slotOf(p, 'flamer')] = ticks(HOT.stays);
  return false;
}
/** How many shots in a row. Only the server counts. */
const runs = new WeakMap<Player, { n: number; last: number }>();
function runOf(s: Strike): number {
  const { sim, p } = s;
  if (sim.replica) return 0;
  const r = runs.get(p), n = r && sim.tick - r.last <= ticks(LUNG.pause) ? r.n + 1 : 1;
  runs.set(p, { n, last: sim.tick });
  // Nobody of flesh and blood holds still for a whole second: against opponents steady fire is enough
  if (sim.arena && s.tier >= 3 && n * s.def.cooldown >= HOT.after) p.beat[s.slot] = ticks(HOT.stays);
  return n;
}
const burnBlue = (s: Strike) => { s.mode = s.p.beat[s.slot] > 0 ? BLUE : 0; };
function exhale(s: Strike): void {
  const { sim, p, tier } = s, most = weaponAt('flamer', tier).capacity!;
  if (runOf(s) < most) return;
  runs.delete(p);
  show(sim, 'flamer', tier, FLAMER.wall, { x: p.x, y: p.y, a: p.face, player: p.id });
  wall(sim, p.id, tier, p.x, p.y, p.face, worth(sim, p, 'flamer', tier, LUNG.damage * (sim.arena ? 0.5 : 1)));
}
/** Pieces of fire side by side that walk on together */
function wall(sim: Sim, by: number, tier: number, x: number, y: number, a: number, dmg: number): void {
  const cx = Math.cos(a), cy = Math.sin(a);
  for (let n = 0; n < LUNG.pieces; n++) {
    const side = (n - (LUNG.pieces - 1) / 2) * LUNG.gap, sx = x + cx * LUNG.ahead - cy * side, sy = y + cy * LUNG.ahead + cx * side;
    if (!sim.map.lineOfSight(x, y, sx, sy)) continue;
    shoot(sim, { of: 'flamer', tier, by, x: sx, y: sy, a, speed: LUNG.speed, range: LUNG.range, dmg, knock: LUNG.knock, pierce: 99, mode: WALL });
  }
}

// ── Torch ────────────────────────────────────────────────────────

/** Mode of a swing that ends with a breath of fire */
export const EATER = 1;
const PITCH = { every: 60 };
/** p.beat of its slot: swings since the last breath, and from PLUME on the burning ones that have died */
const BREATH = { every: 5, r: 138, half: 0.5, damage: 0.75, knock: 90 };
const PLUME = 8;
export const BIRD = { kills: 5, seconds: 4, r: 110, lasts: 1.5, reach: 32, damage: 1.5, rest: 2.5 };
export const swingsLeft = (beat: number): number => BREATH.every - 1 - (beat % PLUME);
export const plumes = (beat: number): number => beat >> 3;

const steps = new WeakMap<Player, { x: number; y: number; far: number }>();
function drip(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica || p.active !== slot) return;
  const w = steps.get(p) ?? steps.set(p, { x: p.x, y: p.y, far: 0 }).get(p)!;
  w.far += Math.min(20, Math.hypot(p.x - w.x, p.y - w.y));
  w.x = p.x; w.y = p.y;
  if (w.far < PITCH.every) return;
  w.far = 0;
  const { tier } = p.weapons[slot];
  addZone(sim, p, 'pitch', p.x, p.y, levelPower('torch', tier));
  show(sim, 'torch', tier, TORCH.drop, { x: p.x, y: p.y, player: p.id });
}
function inhale(s: Strike): void {
  const beat = s.p.beat[s.slot], n = (beat % PLUME) + 1;
  s.mode = n >= BREATH.every ? EATER : 0;
  s.p.beat[s.slot] = beat - (beat % PLUME) + (n % BREATH.every);
}
function breathe(s: Strike): void {
  const { sim, p } = s;
  if (s.mode !== EATER) return;
  show(sim, 'torch', s.tier, TORCH.breath, { x: p.x, y: p.y, a: p.face, player: p.id, seen: true });
  splash(sim, { of: 'torch', by: p.id, x: p.x, y: p.y, r: BREATH.r, cone: [p.face, BREATH.half], dmg: sim.damageOf(p, s.def.damage * s.boost * s.power * BREATH.damage, 'melee'), fade: 0.3, knock: BREATH.knock, flame: true, duel: 0.5 });
}
/** When the last few burning ones died, and the bird while it flies */
interface Nest { kills: number[]; from: number; a: number; met: Set<number> }
const nests = new WeakMap<Player, Nest>();
const nestOf = (p: Player): Nest => nests.get(p) ?? nests.set(p, { kills: [], from: -1e9, a: 0, met: new Set() }).get(p)!;
const flies = (sim: Sim, n: Nest) => sim.tick >= n.from && sim.tick - n.from <= ticks(BIRD.lasts);
function feather(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  const n = nestOf(p);
  if (by !== p.id || !(sim.zburn[z]! > 0) || sim.tick - n.from < ticks(BIRD.lasts + BIRD.rest) && sim.tick >= n.from) return;
  n.kills.push(sim.tick);
  if (n.kills.length < BIRD.kills || p.active !== slot) return;
  Object.assign(n, { kills: [], from: sim.tick, a: p.face, met: new Set() });
  show(sim, 'torch', p.weapons[slot].tier, TORCH.bird, { x: p.x, y: p.y, a: p.face, player: p.id });
}
function fly(sim: Sim, p: Player, slot: 0 | 1): void {
  if (sim.replica) return;
  const n = nestOf(p), beat = p.beat[slot];
  while (n.kills.length && sim.tick - n.kills[0]! > ticks(BIRD.seconds)) n.kills.shift();
  p.beat[slot] = (beat % PLUME) + Math.min(BIRD.kills, n.kills.length) * PLUME;
  if (!flies(sim, n)) return;
  const a = n.a + ((sim.tick - n.from) / ticks(BIRD.lasts)) * Math.PI * 2, x = p.x + Math.cos(a) * BIRD.r, y = p.y + Math.sin(a) * BIRD.r, dmg = worth(sim, p, 'torch', p.weapons[slot].tier, BIRD.damage);
  sim.forNear(x, y, BIRD.reach, (z) => {
    if (n.met.size >= MOST * 2 || n.met.has(sim.zid[z]!) || sim.zhp[z]! <= 0) return;
    n.met.add(sim.zid[z]!);
    sim.hurtZombie(z, dmg, Math.cos(a) * 160, Math.sin(a) * 160, p.id, false, true, SOURCE.torch);
  });
  for (const o of sim.players) {
    if (!o.alive || !foes(o, p) || n.met.has(-(o.id + 1)) || Math.hypot(o.x - x, o.y - y) > BIRD.reach + PLAYER_RADIUS) continue;
    n.met.add(-(o.id + 1));
    sim.strike(o, p.id, dmg * 0.5, x, y, { source: SOURCE.torch, knock: 160 });
  }
}

// ── Flare gun ────────────────────────────────────────────────────

const LIGHTS = 2;
/** apart: two flares this close to each other, no more than so many seconds after one another, count as a call */
const MISSION = { apart: 80, seconds: 3, shells: 5, first: 0.55, every: 0.24, warning: 0.45, wide: 62, r: 66, damage: 0.52, duel: 0.2, knock: 220 };

function signal(sim: Sim, b: number): void {
  if (sim.replica) return;
  const p = sim.players[sim.bowner[b]!]!, { x, y } = spotOf(sim, b), tier = sim.blevel[b]!, u = addUnit(sim, p, 'flare', x, y, 1);
  if (u) u.state = tier;
  show(sim, 'flaregun', tier, FLARE.signal, { x, y, player: p.id });
}
function illuminate(sim: Sim, b: number): void {
  signal(sim, b);
  if (sim.replica) return;
  const p = sim.players[sim.bowner[b]!]!, { x, y } = spotOf(sim, b), lights = ownZones(sim, p, 'flarelight');
  without(sim, lights.slice(0, Math.max(0, lights.length - LIGHTS + 1)));
  addZone(sim, p, 'flarelight', x, y, 1);
  show(sim, 'flaregun', sim.blevel[b]!, FLARE.light, { x, y, player: p.id });
}
const calls = new WeakMap<Player, { x: number; y: number; tick: number }[]>();
function call(sim: Sim, b: number): void {
  illuminate(sim, b);
  if (sim.replica) return;
  const p = sim.players[sim.bowner[b]!]!, at = spotOf(sim, b), tier = sim.blevel[b]!;
  const open = (calls.get(p) ?? []).filter((c) => sim.tick >= c.tick && sim.tick - c.tick < ticks(MISSION.seconds)), pair = open.find((c) => Math.hypot(c.x - at.x, c.y - at.y) < MISSION.apart);
  if (!pair) { calls.set(p, [...open.slice(-3), { ...at, tick: sim.tick }]); return; }
  calls.set(p, open.filter((c) => c !== pair));
  const x = (at.x + pair.x) / 2, y = (at.y + pair.y) / 2, dmg = worth(sim, p, 'flaregun', tier, MISSION.damage);
  show(sim, 'flaregun', tier, FLARE.call, { x, y, player: p.id });
  for (let n = 0; n < MISSION.shells; n++) {
    const a = n * 2.4 + sim.rng.range(0, 1), d = MISSION.wide * Math.sqrt(n / MISSION.shells), tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d, when = MISSION.first + n * MISSION.every;
    later(sim, p, when - MISSION.warning, () => show(sim, 'flaregun', tier, FLARE.shadow, { x: tx, y: ty, player: p.id }));
    later(sim, p, when, () => {
      show(sim, 'flaregun', tier, FLARE.impact, { x: tx, y: ty, player: p.id });
      blast(sim, { of: 'flaregun', by: p.id, x: tx, y: ty, r: MISSION.r, dmg, knock: MISSION.knock, duel: MISSION.duel });
    });
  }
}
export const SHELL = MISSION.warning;

// ── Sprayer ──────────────────────────────────────────────────────

/** Mode of a jet under pressure */
export const JET = 1;
const WET = 4;
/** p.beat of its slot: ticks without firing, up to full, and from open on the shots that are left of the jet */
const PRESSURE = { full: 60, open: 100, shots: 16, range: 2, speed: 1.75, damage: 1.45 };
/** damage: of each stream, more against a single opponent, whom two of them often miss */
const HOUND = { damage: 0.37, duel: 0.65, range: 95, cone: 1.2, turn: 0.32, every: 3, wet: 60 };
export const pressure = (beat: number): number => (beat >= PRESSURE.open ? (beat - PRESSURE.open) / PRESSURE.shots : beat / PRESSURE.full);

function pump(_sim: Sim, p: Player, slot: 0 | 1): void {
  if (p.using > 0 && p.active === slot) return;
  const beat = p.beat[slot];
  p.beat[slot] = beat >= PRESSURE.open ? 0 : Math.min(PRESSURE.full, beat + 1);
}
function release(s: Strike): void {
  const { p, slot } = s, beat = p.beat[slot] >= PRESSURE.full && p.beat[slot] < PRESSURE.open ? PRESSURE.open + PRESSURE.shots : p.beat[slot];
  s.mode = beat > PRESSURE.open ? JET : 0;
  p.beat[slot] = s.mode ? beat - 1 : 0;
}

// ── Molotov ──────────────────────────────────────────────────────

/** Modes: what is in the bottle. 0 is oil. */
export const TAR = 1, SPIRITS = 2, CRATE = 3;
const BLEND = { reach: 0.85, longer: 1.5, most: 112 };
const BAR = { r: 105, damage: 1, knock: 300 };
export const LAST = { bottles: 6, every: 0.13, gap: 44, r: 64, damage: 0.7, pool: 50, life: 3 };

const touches = (a: Zone, x: number, y: number, r: number) => Math.hypot(a.x - x, a.y - y) < (a.r + r) * BLEND.reach;
/** Bullet b has just left its own pool: that one, and the others it touches */
function poured(sim: Sim, b: number) {
  const p = sim.players[sim.bowner[b]!]!, at = spotOf(sim, b);
  const fresh = ownZones(sim, p, 'oil').sort((o, q) => near(o, at.x, at.y) - near(q, at.x, at.y))[0];
  return { p, ...at, tier: sim.blevel[b]!, fresh };
}
function blend(sim: Sim, b: number): void {
  if (sim.replica) return;
  const { p, x, y, tier, fresh } = poured(sim, b);
  if (!fresh) return;
  // Tar that waits takes the fire over
  if (light(sim, p, fresh.x, fresh.y, fresh.r)) { without(sim, [fresh]); return; }
  const others = ownZones(sim, p, 'oil').filter((z) => z !== fresh && touches(z, fresh.x, fresh.y, fresh.r));
  // One right on top of another has only fed it
  if (!others.length && near(fresh, x, y) < 1) return;
  const all = [fresh, ...others], area = all.reduce((n, z) => n + z.r * z.r, 0), mean = (k: 'x' | 'y') => all.reduce((n, z) => n + z[k] * z.r * z.r, 0) / area;
  const at = { x: mean('x'), y: mean('y') };
  without(sim, others);
  Object.assign(fresh, at, { r: Math.min(BLEND.most, others.length ? Math.sqrt(area) : Math.hypot(fresh.r, ZONES.oil.radius * 0.6)), life: ZONES.oil.life * BLEND.longer, power: Math.max(...all.map((z) => z.power)) });
  show(sim, 'molotov', tier, BREW.blend, { ...at, n: fresh.r, player: p.id });
}
/** Tar in reach begins to burn */
function light(sim: Sim, p: Player, x: number, y: number, r: number): boolean {
  const tar = ownZones(sim, p, 'tar').filter((z) => touches(z, x, y, r));
  for (const z of tar) { z.kind = 'burntar'; z.life = ZONES.burntar.life; }
  return tar.length > 0;
}
function mix(sim: Sim, b: number): void {
  if (sim.replica) return;
  const mode = sim.bmode[b]!;
  if (!mode) { blend(sim, b); return; }
  const { p, x, y, tier } = poured(sim, b), dmg = worth(sim, p, 'molotov', tier), power = levelPower('molotov', tier);
  if (mode === TAR) {
    const burning = ownZones(sim, p, 'oil', 'burntar').some((z) => touches(z, x, y, ZONES.tar.radius));
    addZone(sim, p, burning ? 'burntar' : 'tar', x, y, power);
    show(sim, 'molotov', tier, BREW.tar, { x, y, player: p.id });
    return;
  }
  if (mode === SPIRITS) {
    show(sim, 'molotov', tier, BREW.spirits, { x, y, player: p.id });
    blast(sim, { of: 'molotov', by: p.id, x, y, r: BAR.r, dmg: dmg * BAR.damage, knock: BAR.knock });
    light(sim, p, x, y, BAR.r);
    return;
  }
  const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!);
  for (let n = 0; n < LAST.bottles; n++) later(sim, p, n * LAST.every, () => {
    const d = n * LAST.gap, side = n ? (n % 2 ? 1 : -1) * 20 : 0, tx = x + Math.cos(a) * d - Math.sin(a) * side, ty = y + Math.sin(a) * d + Math.cos(a) * side;
    if (sim.map.walled(x, y, tx, ty)) return;
    show(sim, 'molotov', tier, BREW.crate, { x: tx, y: ty, n, player: p.id });
    blast(sim, { of: 'molotov', by: p.id, x: tx, y: ty, r: LAST.r, dmg: dmg * LAST.damage, knock: 120 });
    if (!light(sim, p, tx, ty, LAST.r)) { const z = addZone(sim, p, 'oil', tx, ty, power); if (z && near(z, tx, ty) < 1) { z.r = LAST.pool; z.life = LAST.life; } }
  });
}
const turns = (last: number) => (s: Strike) => {
  const n = s.p.beat[s.slot] % 3;
  s.mode = n === 2 ? last : n;
  s.p.beat[s.slot] = (n + 1) % 3;
};

// ── Dragon cannon ────────────────────────────────────────────────

/** Mode of the shot that is the dragon itself */
export const ANCIENT = 1;
const HOARD = { every: 0.3 };
export const WYRM = { every: 6, seconds: 2, speed: 340, range: 280, cone: 2.2, turn: 0.15, damage: 0.8 };
const paid = new WeakMap<Player, number>();
function hoard(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  const x = sim.zx[z]!, y = sim.zy[z]!, { tier } = p.weapons[slot];
  if (by !== p.id || p.aside || p.ammo[slot] >= weaponAt('dragon', tier).capacity! || Math.abs(sim.tick - (paid.get(p) ?? -99)) < ticks(HOARD.every) || !ownZones(sim, p, 'napalm').some((o) => near(o, x, y) < o.r + radiusOf(sim, z))) return;
  paid.set(p, sim.tick);
  p.ammo[slot]++;
  show(sim, 'dragon', tier, DRAGON.coin, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 3, player: p.id });
}

// ── Fire dash ────────────────────────────────────────────────────

/** power: factor on the damage of its trail by level, because more and more comes on top of it */
export const TRAIL_POWER = [1, 0.78, 0.63, 0.72, 0.75];
const BOOTS = { r: 88, damage: 4, knock: 240 };
/** Seconds that the feet go on burning. p.after of its slot counts them. */
const FEET = 1.8;
/** gap: how far apart the points are. A loop is closed as soon as a point comes this close to an old one. */
const LOOP = { gap: 22, close: 34, least: 7, area: 2600, damage: 20, most: 14, patch: 70 };
const SMOKE = 40;
const COMET = { turn: 7, wait: 0.2, every: 0.055, gap: 46, r: 58, damage: 6, knock: 120 };

/** The feet steer a comet. Part of the prediction. */
export function bend(p: Player, inp: PlayerInput): void {
  if (p.abilities[0].tier < 5 || Math.hypot(inp.mx, inp.my) < 0.05) return;
  const most = COMET.turn * TICK;
  p.dashA += Math.max(-most, Math.min(most, angleDiff(Math.atan2(inp.my, inp.mx), p.dashA)));
}
interface Point { x: number; y: number }
/** Where the feet have burnt since the last dash. smoke: where the last puff of it was. dashing: the dash itself is still going on */
interface Path { points: Point[]; smoke: Point | null; dashing: boolean }
const paths = new WeakMap<Player, Path>();
function start(sim: Sim, p: Player, tier: number, power: number): void {
  if (tier >= 3) p.after[0] = FEET;
  if (sim.replica) return;
  splash(sim, { of: 'firedash', by: p.id, x: p.x, y: p.y, r: BOOTS.r, dmg: blaze(sim, p, BOOTS.damage, power), knock: BOOTS.knock, flame: true, duel: 0.5 });
  paths.set(p, { points: [{ x: p.x, y: p.y }], smoke: null, dashing: true });
}
/** Even or odd: how often a line to the right crosses the edge */
const inside = (loop: readonly Point[], x: number, y: number): boolean => {
  let within = false;
  loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]!; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) within = !within; });
  return within;
};
function close(sim: Sim, p: Player, tier: number, loop: readonly Point[]): boolean {
  const area = Math.abs(loop.reduce((n, a, i) => { const b = loop[(i + 1) % loop.length]!; return n + a.x * b.y - b.x * a.y; }, 0)) / 2;
  if (area < LOOP.area) return false;
  const x = loop.reduce((n, q) => n + q.x, 0) / loop.length, y = loop.reduce((n, q) => n + q.y, 0) / loop.length, r = Math.max(...loop.map((q) => Math.hypot(q.x - x, q.y - y))), dmg = blaze(sim, p, LOOP.damage, abilityPower(tier));
  show(sim, 'firedash', tier, DASH.loop, { x, y, n: r, player: p.id });
  let hits = 0;
  sim.forNear(x, y, r, (z) => {
    if (hits >= LOOP.most || sim.zhp[z]! <= 0 || !inside(loop, sim.zx[z]!, sim.zy[z]!)) return;
    hits++;
    sim.hurtZombie(z, dmg, 0, 0, p.id, false, true, SOURCE.firedash);
  });
  for (const o of sim.players) if (o.alive && foes(o, p) && inside(loop, o.x, o.y)) sim.strike(o, p.id, dmg * 0.5, x, y, { source: SOURCE.firedash });
  const z = addZone(sim, p, 'trail', x, y, abilityPower(tier) * TRAIL_POWER[tier - 1]!);
  if (z) { z.r = Math.max(z.r, Math.min(LOOP.patch, r * 0.75)); z.life = byTier(ZONES.trail.life, FIRE.trailPerTier, tier); }
  return true;
}
function stepFeet(sim: Sim, p: Player, slot: 0 | 1): void {
  const dashing = p.dash > 0, { tier } = p.abilities[slot];
  if (!dashing && p.after[slot] > 0) p.after[slot] = Math.max(0, p.after[slot] - TICK);
  runDue(sim, p);
  const path = sim.replica ? undefined : paths.get(p);
  if (!path) return;
  if (path.dashing && !dashing) { path.dashing = false; if (tier >= 5) trailOff(sim, p, tier, path.points); }
  if (tier >= 4) swallow(sim, p);
  if (!dashing && p.after[slot] <= 0) { if (!ownZones(sim, p, 'smoke').length) paths.delete(p); return; }
  const last = path.points.at(-1)!;
  if (Math.hypot(p.x - last.x, p.y - last.y) < LOOP.gap) return;
  // The dash lays its own trail, see kits/pyro.ts
  if (!dashing) scorch(sim, p);
  const at = { x: p.x, y: p.y };
  if (tier >= 4 && (!path.smoke || Math.hypot(at.x - path.smoke.x, at.y - path.smoke.y) >= SMOKE)) {
    if (!path.smoke) show(sim, 'firedash', tier, DASH.smoke, { ...at, player: p.id });
    path.smoke = at;
    addZone(sim, p, 'smoke', at.x, at.y, 1);
  }
  path.points.push(at);
  const from = path.points.findIndex((q, i) => i <= path.points.length - 1 - LOOP.least && Math.hypot(q.x - at.x, q.y - at.y) < LOOP.close);
  if (from >= 0 && close(sim, p, tier, path.points.slice(from))) path.points = [at];
}
/** Acid does not get through the smoke */
function swallow(sim: Sim, p: Player): void {
  if (!sim.shots.length) return;
  const smoke = ownZones(sim, p, 'smoke');
  if (smoke.length) sim.shots = sim.shots.filter((s) => {
    if (!smoke.some((z) => near(z, s.x, s.y) < z.r)) return true;
    sim.events.push({ t: 'splash', x: s.x, y: s.y });
    return false;
  });
}
function trailOff(sim: Sim, p: Player, tier: number, points: readonly Point[]): void {
  const dmg = blaze(sim, p, COMET.damage, abilityPower(tier)), at: Point[] = [];
  for (const q of points) if (!at.length || Math.hypot(q.x - at.at(-1)!.x, q.y - at.at(-1)!.y) >= COMET.gap) at.push(q);
  at.forEach((q, n) => later(sim, p, COMET.wait + n * COMET.every, () => {
    show(sim, 'firedash', tier, DASH.blast, { ...q, n, player: p.id });
    blast(sim, { of: 'firedash', by: p.id, ...q, r: COMET.r, dmg, fade: 0.3, knock: COMET.knock });
  }));
}

// ── Inferno ──────────────────────────────────────────────────────

const KINDLE = { each: 0.05, most: 10, r: 320 };
const STORM = { pulses: 3, every: 0.14, pull: 300, near: 34, damage: 2.5, duel: 0.25 };
const ASHES = { seconds: 2.5 };
const RAYS = { every: 0.25, damage: 7, boss: 0.08, duel: 0.03 };

/** Where the last one went off, how far it got, and until when whoever dies there turns to ash */
const pyres = new WeakMap<Player, { x: number; y: number; r: number; until: number }>();
function kindle(sim: Sim, p: Player, tier: number, power: number): void {
  const nova = sim.replica ? undefined : ownZones(sim, p, 'nova').at(-1);
  if (!nova) return;
  let n = 0;
  sim.forNear(p.x, p.y, KINDLE.r, (z) => { if (n < KINDLE.most && sim.zburn[z]! > 0 && sim.zhp[z]! > 0) n++; });
  nova.life *= 1 + KINDLE.each * n;
  if (n) show(sim, 'inferno', tier, SUN.kindled, { x: p.x, y: p.y, n, player: p.id });
  const { x, y } = nova, wait = nova.life, r = nova.r + ZONES.nova.grow * wait;
  pyres.set(p, { x, y, r, until: sim.tick + ticks(wait + ASHES.seconds) });
  if (tier < 3) return;
  for (let k = 0; k < STORM.pulses; k++) later(sim, p, wait + k * STORM.every, () => {
    if (!k) show(sim, 'inferno', tier, SUN.back, { x, y, n: r / 2, player: p.id });
    suck(sim, p, x, y, r * (1 - k * 0.2), blaze(sim, p, STORM.damage, power));
  });
}
function suck(sim: Sim, p: Player, x: number, y: number, r: number, dmg: number): void {
  let n = 0;
  sim.forNear(x, y, r, (z, d) => {
    if (n >= MOST || d < STORM.near || sim.zhp[z]! <= 0 || sim.zfly[z]! > 0 || sim.map.walled(x, y, sim.zx[z]!, sim.zy[z]!)) return;
    n++;
    sear(sim, z, dmg, p.id, SOURCE.inferno);
    // As far as it is away, the heavy ones less
    const pull = (STORM.pull * Math.min(1, d / 120) * (radiusOf(sim, z) > 18 ? 0.35 : 1)) / d;
    sim.zkx[z] = (x - sim.zx[z]!) * pull; sim.zky[z] = (y - sim.zy[z]!) * pull;
  });
  for (const o of sim.players) {
    const d = Math.hypot(o.x - x, o.y - y);
    if (o.alive && foes(o, p) && d < r && d > STORM.near) sim.strike(o, p.id, dmg * STORM.duel, 2 * o.x - x, 2 * o.y - y, { source: SOURCE.inferno, knock: STORM.pull });
  }
}
function crumble(sim: Sim, p: Player, slot: 0 | 1, z: number, by: number): void {
  const at = pyres.get(p), x = sim.zx[z]!, y = sim.zy[z]!, { tier } = p.abilities[slot];
  if (by !== p.id || !at || sim.tick > at.until || Math.hypot(x - at.x, y - at.y) > at.r) return;
  const u = addUnit(sim, p, 'ash', x, y, 1);
  if (!u) return;
  u.state = tier; u.face = sim.zrot[z]!;
  show(sim, 'inferno', tier, SUN.ash, { x: u.x, y: u.y, player: p.id });
}
/** The sun goes where its owner goes, and burns whoever burns already */
function shine(sim: Sim, p: Player, slot: 0 | 1): void {
  runDue(sim, p);
  const sun = sim.replica ? undefined : ownZones(sim, p, 'sun')[0];
  if (!sun) return;
  sun.x = p.x; sun.y = p.y;
  if (sim.tick % ticks(RAYS.every)) return;
  let best: number = sun.r, z = -1, who: Player | null = null;
  sim.forNear(p.x, p.y, sun.r, (i, d) => { if (d < best && sim.zburn[i]! > 0 && sim.zhp[i]! > 0 && sim.map.lineOfSight(p.x, p.y, sim.zx[i]!, sim.zy[i]!)) { best = d; z = i; } });
  for (const o of sim.players) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (visible(o) && foes(o, p) && o.burn > 0 && d < best) { best = d; who = o; } }
  if (z < 0 && !who) return;
  const { tier } = p.abilities[slot], x = who ? who.x : sim.zx[z]!, y = who ? who.y : sim.zy[z]!, dmg = blaze(sim, p, RAYS.damage, abilityPower(tier));
  show(sim, 'inferno', tier, SUN.ray, { x, y, player: p.id });
  if (who) sim.strike(who, p.id, dmg * RAYS.duel, p.x, p.y, { source: SOURCE.inferno });
  else sear(sim, z, dmg * (sim.ztype[z] === Z_BOSS ? RAYS.boss : 1), p.id, SOURCE.inferno);
}

// ─────────────────────────────────────────────────────────────────

const cool = (_sim: Sim, p: Player, slot: 0 | 1) => { if (p.beat[slot] > 0) p.beat[slot]--; };
export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  flamer: {
    levels: [
      {},
      { power: 1.2, reaped: backdraft },
      {
        power: 1.35, hit: heatUp, carried: cool,
        attack(s) { runOf(s); burnBlue(s); },
        shape(s) { if (s.mode === BLUE) { s.def.range = s.def.range! * HOT.range; s.def.speed = s.def.speed! * HOT.range; s.def.spread = s.def.spread! * 0.6; s.boost *= HOT.damage; } },
      },
      { power: 1.55, attack(s) { exhale(s); burnBlue(s); } },
    ],
    replay(sim, e) { if (e.kind === FLAMER.wall) wall(sim, Math.max(0, e.player), e.tier, e.x, e.y, e.a, 0); },
  },
  torch: {
    levels: [
      {},
      { power: 1.3, carried: drip },
      { power: 1.4, attack: inhale, swung: breathe },
      { power: 1.75, reaped: feather, carried(sim, p, slot) { drip(sim, p, slot); fly(sim, p, slot); } },
    ],
  },
  flaregun: {
    levels: [
      {},
      { power: 1.2, ends: signal },
      { power: 1.4, ends: illuminate },
      { power: 1.43, ends: call, carried: runDue },
    ],
  },
  sprayer: {
    levels: [
      {},
      { power: 1.22, hit(sim, _b, z) { sim.zwet[z] = WET; return false; } },
      {
        power: 1.32, carried: pump, attack: release,
        shape(s) { if (s.mode === JET) { s.def.range = s.def.range! * PRESSURE.range; s.def.speed = s.def.speed! * PRESSURE.speed; s.def.spread = s.def.spread! * 0.35; s.boost *= PRESSURE.damage; } },
      },
      {
        stats: { pellets: 3, fan: 0.3, spread: 0.1 }, power: 1.34,
        shape(s) { if (s.mode === JET) { s.def.range = s.def.range! * PRESSURE.range; s.def.speed = s.def.speed! * PRESSURE.speed; s.def.fan = s.def.fan! * 0.4; s.boost *= PRESSURE.damage; } s.boost *= s.sim.arena ? HOUND.duel : HOUND.damage; },
        fly(sim, b) { if ((sim.tick + b) % HOUND.every === 0) steer(sim, b, HOUND.range, HOUND.cone, HOUND.turn, (z) => (sim.zwet[z]! > 0 ? HOUND.wet : 0)); },
      },
    ],
  },
  molotov: {
    levels: [
      {},
      { power: 1.3, ends: blend },
      { power: 1.7, attack: turns(SPIRITS), ends: mix, dry: (sim, b) => sim.bmode[b]! > 0 },
      { power: 2, attack: turns(CRATE), carried: runDue },
    ],
  },
  dragon: {
    levels: [
      {},
      { stats: { girth: 22, enters: true }, power: 1.2 },
      { power: 1.5, reaped: hoard },
      {
        power: 1.7,
        attack(s) {
          const n = (s.p.beat[s.slot] + 1) % WYRM.every;
          s.p.beat[s.slot] = n;
          s.mode = n ? 0 : ANCIENT;
          if (!n) show(s.sim, 'dragon', s.tier, DRAGON.ancient, { x: s.p.x, y: s.p.y, a: s.p.face, player: s.p.id, seen: true });
        },
        shape(s) { if (s.mode === ANCIENT) { s.def.speed = WYRM.speed; s.def.range = WYRM.speed * WYRM.seconds; if (!s.sim.arena) s.boost *= WYRM.damage; } },
        fly(sim, b) { if (sim.bmode[b] === ANCIENT && (sim.tick + b) % 2 === 0) steer(sim, b, WYRM.range, WYRM.cone, WYRM.turn); },
      },
    ],
  },
};

export const abilities: Partial<Record<AbilityId, AbilityLevels>> = {
  firedash: {
    levels: [
      {},
      { used: start },
      { carried: stepFeet },
      { carried: stepFeet },
      { carried: stepFeet },
    ],
  },
  inferno: {
    levels: [
      {},
      { used: kindle },
      { carried: runDue },
      { reaped: crumble },
      {
        used(sim, p, tier, power) {
          kindle(sim, p, tier, power);
          if (sim.replica) return;
          without(sim, ownZones(sim, p, 'sun'));
          addZone(sim, p, 'sun', p.x, p.y, power);
          show(sim, 'inferno', tier, SUN.rise, { x: p.x, y: p.y, player: p.id });
        },
        carried: shine,
      },
    ],
  },
};
