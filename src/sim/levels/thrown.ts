/** Shuriken: Return to Sender, Star Chart, Constellation. Kunai: Pinned, Paper Seals, Flying Thunder. Axe: Splitting Axe, Berserk, Ragnarok. Fuma: Hover, Dance, Black Moon. See docs/levels.md. */
import { capacity, levelPower, wayOut, weaponAt, type WeaponId, type ZoneKind } from '../content';
import { foes } from '../duel';
import { SOURCE, SOURCES } from '../tally';
import { PLAYER_RADIUS, TICK, angleDiff, timerOf, visible, type FormEvent, type Player, type Sim } from '../sim';
import { addZone, type Zone } from '../units';
import { THUNDER_LEAP } from './blades';
import { daze, later, mark, marked, placeOf, radiusOf, sever, shoot, show, splash, unmark } from './toolbox';
import type { Due, Strike, WeaponLevels } from './types';

/** Kinds of the form events */
export const SHURIKEN = { back: 1, loose: 2, line: 3 } as const;
export const KUNAI = { pin: 1, seal: 2, spark: 3, leap: THUNDER_LEAP } as const;
export const AXE = { taken: 1, home: 2, ring: 3 } as const;
export const FUMA = { cut: 1, moon: 2, caught: 3 } as const;
/** Strike.mode of the shuriken: one that draws the lines, and stars that have come loose */
export const DRAWS = 1, LOOSE = 2;
/** Strike.mode of the axe: 1 and 2 are the axes that are missing in the hand, then the giant one, and those that fly home */
export const GIANT = 3, HOMING = 4;
/** Kinds of what is due and never shown */
const ARRIVES = 20, MARK = 21, REST = 22, BLOW = 23;

/** After so many hits a star comes back, this fast */
const BACK = { hits: 2, speed: 900 };
/** Stars that lie there: at most so many, within reach of the hand and this close to the line of the throw, how many come along, share of the damage */
const CHART = { most: 8, reach: 340, aside: 120, along: 4, damage: 0.6, speed: 860, range: 420, cone: 0.3 };
/** Every so many throws, places at most, how far to the sides of a line, damage of a line, share in the arena */
export const LINES = { every: 5, places: 6, half: 12, damage: 0.5, duel: 0.4 };

/** Two of them hold somebody, for so long, and again only after a while */
const PIN = { hits: 2, seconds: 0.9, again: 2.5, duel: 0.5 };
/** Seals: how long they stick, so many go off by themselves, how far, damage of one, and more by a blade. duel: share in the arena */
export const SEAL = { seconds: 5, hits: 3, r: 70, damage: 0.45, blade: 1.6, duel: 0.5 };
/** All of them, one after the other: how far away, how many, seconds between them, and the one to come out behind: how far, how close to where one looks */
export const THUNDER = { reach: 640, most: 12, pause: 0.07, far: 420, cone: 0.6, duel: 300, rest: 6 };

/** Axes in the ground: at most so many, how close one has to come */
const STUCK = { most: 6, reach: 36 };
/** Every axe missing in the hand makes the next one so much harder */
const BERSERK = 0.15;
/** The giant axe: damage, speed, range, push and how wide it is. Then the others come home */
const RAGNAROK = { damage: 0.8, pierce: 3, speed: 430, range: 430, knock: 260, bulk: 32, home: 0.12, fast: 760 };

/** Ticks at the farthest point, a cut every so many of them, how far and how hard */
const HOVER = { ticks: 36, every: 12, r: 52, damage: 0.4, duel: 0.5 };
/** How much of the steps to the side of its owner it follows, in units per second */
const DANCE = { speed: 230 };
/** The shadow around the owner: how far away, how wide, turns, a cut every so many ticks. And both together when it is caught */
export const MOON = { away: 70, r: 30, turn: 6.5, every: 8, damage: 0.22, caught: 0.9, reach: 96, duel: 0.5 };

const shot = (sim: Sim, by: number, id: WeaponId, tier: number): number => sim.damageOf(sim.players[by]!, weaponAt(id, tier).damage * levelPower(id, tier), 'ranged');
const levelOf = (p: Player, id: WeaponId): number => p.weapons.find((w) => w.id === id)?.tier ?? 0;

/** One goes back into the hand, into the emptier one of two. False if there is no room. */
function regain(sim: Sim, p: Player, id: WeaponId): boolean {
  if (sim.replica || !p.alive || p.aside) return false;
  const [slot] = ([0, 1] as const).filter((n) => p.weapons[n].id === id && p.ammo[n] < capacity(id, p.weapons[n].tier)).sort((a, b) => p.ammo[a] - p.ammo[b]);
  if (slot === undefined) return false;
  p.ammo[slot]++;
  // The step that is running would bring one too many
  if (p.ammo[slot] >= capacity(id, p.weapons[slot].tier)) p[timerOf(p, slot)] = 0;
  return true;
}
/** Puts something where bullet b ends, a little back out of a wall. The oldest goes when there are too many. */
function lay(sim: Sim, kind: ZoneKind, by: number, x: number, y: number, most: number): void {
  if (sim.replica) return;
  const own = sim.zones.filter((z) => z.kind === kind && z.owner === by);
  if (own.length >= most) sim.zones.splice(sim.zones.indexOf(own[0]!), 1);
  addZone(sim, sim.players[by]!, kind, x, y, 1);
}
const spot = (sim: Sim, b: number) => (sim.map.isSolid(sim.bx[b]!, sim.by[b]!) ? { x: sim.bpx[b]!, y: sim.bpy[b]! } : { x: sim.bx[b]!, y: sim.by[b]! });
const ownZones = (sim: Sim, kind: ZoneKind, by: number): Zone[] => sim.zones.filter((z) => z.kind === kind && z.owner === by);
const take = (sim: Sim, gone: readonly Zone[]): void => { sim.zones = sim.zones.filter((z) => !gone.includes(z)); };

// ── Shuriken ─────────────────────────────────────────────────────

/** A star has hit somebody: the second time it turns around */
function comesBack(sim: Sim, b: number): void {
  if (sim.replica || sim.bmode[b] === LOOSE || ++sim.bcount[b]! !== BACK.hits) return;
  const by = sim.bowner[b]!, p = sim.players[by]!, x = sim.bx[b]!, y = sim.by[b]!, far = Math.hypot(p.x - x, p.y - y);
  sim.bpierce[b] = 0;
  show(sim, 'shuriken', sim.blevel[b]!, SHURIKEN.back, { x, y, a: Math.atan2(p.y - y, p.x - x), n: far / 4, player: by });
  later(sim, { t: far / BACK.speed, of: 'shuriken', tier: sim.blevel[b]!, kind: ARRIVES, by });
}
const sign = (sim: Sim, b: number, x: number, y: number) => lay(sim, 'sign', sim.bowner[b]!, x, y, LINES.places);

/** Where a throw goes: to the closest one along it, or as far as it flies */
function goal(s: Strike): { x: number; y: number } {
  const { sim, p } = s;
  let best = CHART.range, to = { x: p.x + Math.cos(p.face) * best, y: p.y + Math.sin(p.face) * best };
  const look = (x: number, y: number) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < best && Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) < CHART.cone && sim.map.lineOfSight(p.x, p.y, x, y)) { best = d; to = { x, y }; }
  };
  sim.forNear(p.x, p.y, best, (z) => look(sim.zx[z]!, sim.zy[z]!));
  for (const o of sim.players) if (visible(o) && foes(o, p)) look(o.x, o.y);
  return to;
}
/** Those that lie next to the way of this throw come along */
function chart(s: Strike): void {
  const { sim, p, tier } = s;
  if (sim.replica) return;
  const all = ownZones(sim, 'star', p.id);
  if (!all.length) return;
  const cx = Math.cos(p.face), cy = Math.sin(p.face), near = all.filter((z) => {
    const along = (z.x - p.x) * cx + (z.y - p.y) * cy;
    return along > -20 && along < CHART.reach && Math.abs((z.x - p.x) * cy - (z.y - p.y) * cx) < CHART.aside;
  }).slice(0, CHART.along);
  if (!near.length) return;
  const to = goal(s), dmg = shot(sim, p.id, 'shuriken', tier) * CHART.damage;
  for (const z of near) {
    const a = Math.atan2(to.y - z.y, to.x - z.x);
    show(sim, 'shuriken', tier, SHURIKEN.loose, { x: z.x, y: z.y, a, player: p.id });
    shoot(sim, { of: 'shuriken', tier, by: p.id, x: z.x, y: z.y, a, speed: CHART.speed, range: CHART.range, dmg, knock: 40, mode: LOOSE });
  }
  take(sim, near);
}
/** From place to place, and with three or more back to the first */
function constellation(s: Strike): void {
  const { sim, p, tier } = s, signs = ownZones(sim, 'sign', p.id);
  p.beat[s.slot] = Math.min(LINES.every, p.beat[s.slot] + 1);
  // It waits until there are two places
  if (p.beat[s.slot] < LINES.every || signs.length < 2) return;
  p.beat[s.slot] = 0;
  s.mode = DRAWS;
  if (sim.replica) return;
  const dmg = shot(sim, p.id, 'shuriken', tier) * LINES.damage, met = new Set<number>();
  for (let n = 0; n < signs.length - (signs.length > 2 ? 0 : 1); n++) {
    const from = signs[n]!, to = signs[(n + 1) % signs.length]!;
    show(sim, 'shuriken', tier, SHURIKEN.line, { x: from.x, y: from.y, a: Math.atan2(to.y - from.y, to.x - from.x), n: Math.hypot(to.x - from.x, to.y - from.y) / 4, player: p.id });
    // Whoever stands where two of them meet is cut twice, nobody more often
    const once = new Set<number>();
    sever(sim, { of: 'shuriken', by: p.id, x: from.x, y: from.y, tx: to.x, ty: to.y, half: LINES.half, dmg, duel: LINES.duel, met: once });
    for (const id of once) met.add(id);
    if (met.size >= 24) break;
  }
  take(sim, signs);
}

// ── Kunai ────────────────────────────────────────────────────────

/** Those that stick in an opponent. Zombies have marks for that. */
const stuck = (sim: Sim, o: Player, by: number): Due[] => sim.due.filter((d) => d.kind === MARK && d.z === -(o.id + 1) && d.by === by);

/** All seals on somebody go off. more: by a blade */
function goesOff(sim: Sim, at: { x: number; y: number }, n: number, by: number, more: number): void {
  const p = sim.players[by]!, tier = Math.max(3, levelOf(p, 'kunai'));
  show(sim, 'kunai', tier, KUNAI.seal, { ...at, n, player: by });
  splash(sim, { of: 'kunai', by, ...at, r: SEAL.r, dmg: shot(sim, by, 'kunai', tier) * SEAL.damage * n * more, fade: 0.3, knock: 90, duel: SEAL.duel });
}
/** A blade has just hit zombie z, whoever's it is: that sets off the seals on it */
export function prick(sim: Sim, p: Player, z: number): void {
  if (sim.replica || !(sim.zmarkt[z]! > 0) || sim.zmarkof[z] !== SOURCE.kunai) return;
  const o = sim.players[sim.zmarkby[z]!];
  if (!o || o.team !== p.team || levelOf(o, 'kunai') < 3) return;
  const n = Math.min(SEAL.hits, sim.zmark[z]!);
  unmark(sim, z);
  goesOff(sim, { x: sim.zx[z]!, y: sim.zy[z]! }, n, o.id, SEAL.blade);
}
function pin(sim: Sim, z: number, by: number, tier: number): void {
  daze(sim, z, PIN.seconds);
  show(sim, 'kunai', tier, KUNAI.pin, { x: sim.zx[z]!, y: sim.zy[z]!, player: by });
}
/** One sticks in an opponent */
function sticks(sim: Sim, b: number, o: Player): void {
  if (sim.replica) return;
  const by = sim.bowner[b]!, tier = sim.blevel[b]!, before = stuck(sim, o, by), n = before.length + 1, at = { x: o.x, y: o.y };
  if (n === PIN.hits) {
    show(sim, 'kunai', tier, KUNAI.pin, { ...at, player: by });
    sim.strike(o, by, 1, at.x, at.y, { source: SOURCE.kunai, stun: PIN.duel });
  }
  const full = n >= (tier > 2 ? SEAL.hits : PIN.hits + 1);
  if (full) sim.due = sim.due.filter((d) => !before.includes(d));
  if (full && tier > 2) goesOff(sim, at, SEAL.hits, by, 1);
  if (!full) later(sim, { t: tier > 2 ? SEAL.seconds : PIN.again, of: 'kunai', tier, kind: MARK, by, z: -(o.id + 1) });
}

interface Sealed { x: number; y: number; face: number; r: number; z: number }
function thunder(sim: Sim, p: Player): void {
  const tier = levelOf(p, 'kunai'), all: Sealed[] = [];
  sim.forNear(p.x, p.y, THUNDER.reach, (z) => { if (marked(sim, z, p.id, 'kunai')) all.push({ x: sim.zx[z]!, y: sim.zy[z]!, face: sim.zrot[z]!, r: radiusOf(sim, z), z: sim.zid[z]! }); });
  for (const o of sim.players) if (o.alive && stuck(sim, o, p.id).length) all.push({ x: o.x, y: o.y, face: o.face, r: PLAYER_RADIUS, z: -(o.id + 1) });
  const far = (s: Sealed) => Math.hypot(s.x - p.x, s.y - p.y);
  all.sort((a, b) => far(a) - far(b));
  const rests = sim.arena && sim.due.some((d) => d.kind === REST && d.by === p.id), reach = sim.arena ? THUNDER.duel : THUNDER.far;
  // Only out of vanishing, and only behind somebody one is looking at: whoever wants to get away looks away
  const to = p.vanish <= 0 || rests ? undefined : all.find((s) => far(s) < reach && Math.abs(angleDiff(Math.atan2(s.y - p.y, s.x - p.x), p.face)) < THUNDER.cone);
  if (to) {
    const { x, y } = p, back = to.r + PLAYER_RADIUS + 6;
    sim.map.collide(to.x - Math.cos(to.face) * back, to.y - Math.sin(to.face) * back, PLAYER_RADIUS);
    p.x = p.px = sim.map.ox; p.y = p.py = sim.map.oy;
    p.kx = p.ky = 0;
    show(sim, 'kunai', tier, KUNAI.leap, { x, y, a: Math.atan2(p.y - y, p.x - x), n: Math.hypot(p.x - x, p.y - y) / 2, player: p.id });
    if (sim.arena) later(sim, { t: THUNDER.rest, of: 'kunai', tier, kind: REST, by: p.id });
  }
  all.slice(0, THUNDER.most).forEach((s, i) => later(sim, { t: 0.1 + i * THUNDER.pause, of: 'kunai', tier, kind: BLOW, by: p.id, z: s.z }));
}
function blow(sim: Sim, d: Due): void {
  if (d.kind !== BLOW) return;
  const o = d.z < 0 ? sim.players[-d.z - 1] : undefined, z = d.z < 0 ? -1 : placeOf(sim, d.z);
  if (o?.alive) {
    const all = stuck(sim, o, d.by);
    sim.due = sim.due.filter((x) => !all.includes(x));
    if (all.length) goesOff(sim, { x: o.x, y: o.y }, all.length, d.by, SEAL.blade);
  }
  const n = z < 0 ? 0 : marked(sim, z, d.by, 'kunai');
  if (!n) return;
  unmark(sim, z);
  goesOff(sim, { x: sim.zx[z]!, y: sim.zy[z]! }, Math.min(SEAL.hits, n), d.by, SEAL.blade);
}

// ── Axe ──────────────────────────────────────────────────────────

/** Everything in the ground flies back into the hand, and through everybody on the way */
function home(sim: Sim, by: number, tier: number, more: readonly { x: number; y: number }[]): void {
  const p = sim.players[by]!, own = ownZones(sim, 'axe', by), dmg = shot(sim, by, 'axe', tier) * RAGNAROK.home;
  if (sim.replica || !p.alive) return;
  for (const { x, y } of [...own, ...more]) {
    const a = Math.atan2(p.y - y, p.x - x), far = Math.max(20, Math.hypot(p.x - x, p.y - y));
    show(sim, 'axe', tier, AXE.home, { x, y, a, n: far / 4, player: by });
    shoot(sim, { of: 'axe', tier, by, x, y, a, speed: RAGNAROK.fast, range: far, dmg, knock: 120, pierce: 99, mode: HOMING });
    later(sim, { t: far / RAGNAROK.fast, of: 'axe', tier, kind: ARRIVES, by });
  }
  take(sim, own);
}
function pickUp(sim: Sim, p: Player): void {
  if (sim.replica || !sim.zones.some((z) => z.kind === 'axe' && z.owner === p.id)) return;
  for (const z of ownZones(sim, 'axe', p.id)) {
    if (Math.hypot(z.x - p.x, z.y - p.y) > STUCK.reach || !regain(sim, p, 'axe')) continue;
    take(sim, [z]);
    show(sim, 'axe', levelOf(p, 'axe'), AXE.taken, { x: z.x, y: z.y, player: p.id });
  }
}
/** How many are gone from the hand. Whoever never runs out goes round. */
function missing(s: Strike): number {
  const { p, slot, def } = s, most = def.capacity! - 1;
  if (s.left) return Math.max(0, Math.min(most, def.capacity! - s.left));
  p.beat[slot] = (p.beat[slot] + 1) % def.capacity!;
  return (p.beat[slot] + most) % def.capacity!;
}
const angry = (mode: number): number => 1 + BERSERK * Math.min(2, mode);

// ── Fuma ─────────────────────────────────────────────────────────

/** Stands still at the farthest point before it turns around. dances: it goes along with the steps of its owner */
function hover(sim: Sim, b: number, dances: boolean): void {
  const tier = sim.blevel[b]!, out = sim.bmax[b]! - sim.blife[b]!, turns = wayOut(weaponAt('fuma', tier)) - TICK * 1.5, p = sim.players[sim.bowner[b]!];
  const stands = out >= turns && sim.bcount[b]! < HOVER.ticks;
  if (dances && p?.alive && p.moving && (stands || out < turns)) {
    const a = Math.atan2(sim.bvy[b]!, sim.bvx[b]!), step = DANCE.speed * TICK;
    // On its way only to the side of it, in its place wherever they go
    const side = stands ? 0 : Math.sin(p.dashA - a) * step;
    const dx = stands ? Math.cos(p.dashA) * step : -Math.sin(a) * side, dy = stands ? Math.sin(p.dashA) * step : Math.cos(a) * side;
    if (!sim.map.isSolid(sim.bx[b]! + dx, sim.by[b]! + dy)) { sim.bx[b]! += dx; sim.by[b]! += dy; }
  }
  if (!stands) return;
  sim.bvx[b] = sim.bvy[b] = 0;
  sim.blife[b]! += TICK;
  if (sim.bcount[b]!++ % HOVER.every || sim.replica) return;
  const at = { x: sim.bx[b]!, y: sim.by[b]! };
  show(sim, 'fuma', tier, FUMA.cut, { ...at, player: sim.bowner[b]! });
  splash(sim, { of: 'fuma', by: sim.bowner[b]!, ...at, r: HOVER.r, dmg: sim.bdmg[b]! * HOVER.damage, fade: 0.2, duel: HOVER.duel });
}
/** Where the shadow is, for whoever has one out there */
export function moonAt(sim: Sim, p: Player): { x: number; y: number } | null {
  if (levelOf(p, 'fuma') < 4) return null;
  let out = false;
  for (let i = 0; i < sim.bn && !out; i++) out = sim.bowner[i] === p.id && sim.bsource[i] === SOURCE.fuma && sim.blevel[i]! > 3;
  const a = sim.time * MOON.turn;
  return out ? { x: p.x + Math.cos(a) * MOON.away, y: p.y + Math.sin(a) * MOON.away } : null;
}
function moon(sim: Sim, p: Player): void {
  if (sim.replica || sim.tick % MOON.every) return;
  const at = moonAt(sim, p);
  if (at) splash(sim, { of: 'fuma', by: p.id, ...at, r: MOON.r, dmg: shot(sim, p.id, 'fuma', 4) * MOON.damage, fade: 0, knock: 40, duel: MOON.duel });
}
function caught(sim: Sim, b: number): void {
  const p = sim.players[sim.bowner[b]!]!, { x, y } = p;
  if (sim.replica || !p.alive || Math.hypot(sim.bx[b]! - x, sim.by[b]! - y) > 40) return;
  show(sim, 'fuma', sim.blevel[b]!, FUMA.caught, { x, y, player: p.id });
  splash(sim, { of: 'fuma', by: p.id, x, y, r: MOON.reach, dmg: sim.bdmg[b]! * MOON.caught, fade: 0.2, knock: 160, duel: MOON.duel });
}

/** On clients: a bullet that is only there to be seen */
const fly = (id: WeaponId, speed: number, tier: number, mode: number) => (sim: Sim, e: FormEvent): void =>
  sim.spawnBullet(e.x, e.y, e.a, speed, Math.max(0.05, e.n ? (e.n * 4) / speed : CHART.range / speed), 0, 0, e.n ? 99 : 0, 0, Math.max(0, e.player), false, false, SOURCES.indexOf(id), tier, mode);

export const weapons: Partial<Record<WeaponId, WeaponLevels>> = {
  shuriken: {
    levels: [
      {},
      {
        power: 1.25,
        hit(sim, b) { comesBack(sim, b); return false; },
        meets: comesBack,
        due(sim, d) { regain(sim, sim.players[d.by]!, 'shuriken'); },
      },
      {
        power: 1.45,
        attack: chart,
        ends(sim, b) {
          if (sim.bmode[b] === LOOSE || sim.bcount[b]! >= BACK.hits) return;
          const { x, y } = spot(sim, b);
          lay(sim, 'star', sim.bowner[b]!, x, y, CHART.most);
        },
      },
      {
        power: 1.46,
        attack(s) { chart(s); constellation(s); },
        hit(sim, b, z) { sign(sim, b, sim.zx[z]!, sim.zy[z]!); comesBack(sim, b); return false; },
        meets(sim, b, o) { sign(sim, b, o.x, o.y); comesBack(sim, b); },
      },
    ],
    replay(sim, e) { if (e.kind === SHURIKEN.loose) fly('shuriken', CHART.speed, e.tier, LOOSE)(sim, e); },
  },
  kunai: {
    levels: [
      {},
      {
        power: 1.3,
        hit(sim, b, z, dead) {
          const by = sim.bowner[b]!;
          // Whoever has been held gets away for a while
          if (!dead && marked(sim, z, by, 'kunai') < PIN.hits && mark(sim, z, by, 'kunai', PIN.again) === PIN.hits) pin(sim, z, by, sim.blevel[b]!);
          return false;
        },
        meets: sticks,
        // Those in an opponent only fall out
        due: blow,
      },
      {
        power: 1.35,
        hit(sim, b, z, dead) {
          const by = sim.bowner[b]!;
          if (dead) return false;
          const n = mark(sim, z, by, 'kunai', SEAL.seconds);
          if (n === PIN.hits) pin(sim, z, by, sim.blevel[b]!);
          if (n < SEAL.hits) return false;
          unmark(sim, z);
          goesOff(sim, { x: sim.zx[z]!, y: sim.zy[z]! }, SEAL.hits, by, 1);
          return false;
        },
      },
      { power: 1.45, dodged: thunder },
    ],
  },
  axe: {
    levels: [
      {},
      {
        power: 1.3,
        ends(sim, b) { const { x, y } = spot(sim, b); lay(sim, 'axe', sim.bowner[b]!, x, y, STUCK.most); },
        carried: pickUp,
      },
      {
        power: 1.4,
        attack(s) { s.mode = missing(s); },
        shape(s) { s.boost *= angry(s.mode); },
      },
      {
        stats: { reload: 0.4 }, power: 1.42,
        attack(s) { const n = missing(s); s.mode = n > 1 ? GIANT : n; },
        shape(s) {
          s.boost *= angry(s.mode);
          if (s.mode !== GIANT) return;
          Object.assign(s.def, { speed: RAGNAROK.speed, range: RAGNAROK.range, knock: RAGNAROK.knock, pierce: RAGNAROK.pierce });
          s.boost *= RAGNAROK.damage;
        },
        bulk: (mode) => (mode === GIANT ? RAGNAROK.bulk : mode === HOMING ? 14 : 0),
        ends(sim, b) {
          const { x, y } = spot(sim, b), by = sim.bowner[b]!, mode = sim.bmode[b]!;
          if (mode === GIANT) home(sim, by, sim.blevel[b]!, [{ x, y }]);
          if (mode < GIANT) lay(sim, 'axe', by, x, y, STUCK.most);
        },
        due(sim, d) { regain(sim, sim.players[d.by]!, 'axe'); },
      },
    ],
    replay(sim, e) { if (e.kind === AXE.home) fly('axe', RAGNAROK.fast, e.tier, HOMING)(sim, e); },
  },
  fuma: {
    levels: [
      {},
      { power: 1.2, fly: (sim, b) => hover(sim, b, false) },
      { power: 1.85, fly: (sim, b) => hover(sim, b, true) },
      { power: 1.9, carried: moon, ends: caught },
    ],
  },
};
