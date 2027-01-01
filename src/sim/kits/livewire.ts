/**
 * Livewire: poles, the rings around them and the swing from one to the next. See CHARACTERS, RING and SWING in content.ts.
 *
 * The circle on which the Livewire swings is the middle of the ring in which everybody attacks faster. Where somebody on the wire is
 * comes from nothing but their own place, the middle of the circle, the direction and the seconds left, so the browser knows it as
 * well as the server: p.hubX, p.hubY, p.side, p.slingT, and in p.sling what is going on. They hold on for as long as the button is
 * down, which comes with the input. p.markX and p.markY are the pole the next press takes, 0 and 0 if there is none, and p.spare says
 * that the pole is there for this swing only.
 */
import { MOMENTUM, RING, SWING, abilityCooldown, abilityPower, ringRate, swingOff, swingSeconds } from '../content';
import { foreign, glide, planLeap } from '../flight';
import { train } from '../learning';
import { rulesOf, unitLevel } from '../levels';
import { mostPoles } from '../levels/livewire';
import { LIVE, show } from '../levels/toolbox';
import { BTN_ABILITY1, PLAYER_RADIUS, TICK, abilityStock, abilityWait, angleDiff, type Player, type Sim } from '../sim';
import { addUnit, pushOut, removeUnit, type Unit } from '../units';
import type { Kit } from './types';

/** Nothing, the wire pulls, around the pole, let go and flying on */
export const SLING = { none: 0, pull: 1, round: 2, off: 3 } as const;
export const swinging = (p: Player): boolean => p.sling > 0;
/** On the wire, as long as the button is down */
export const holdsOn = (p: Player): boolean => p.sling === SLING.pull || p.sling === SLING.round;

interface Spot { x: number; y: number }
/** Counted in steps of the clock, which does not come out even. Not a constant: this file is loaded before that of TICK. */
const over = (seconds: number): boolean => seconds <= TICK / 2;
/** Places travel in steps of 1/25, so this is as exact as the clients know them */
const exact = (v: number) => Math.round(v * 25) / 25;
const away = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** The poles that friends of somebody have put up */
export const poles = (sim: Sim, team: number): Unit[] => sim.units.filter((u) => u.kind === 'pylon' && sim.players[u.owner]?.team === team);
/** Those to swing on. In the browser also the one that was put up just now, which the server has not answered yet. */
function hubs(sim: Sim, p: Player): Spot[] {
  const all: Spot[] = poles(sim, p.team), fresh = { x: p.backX, y: p.backY };
  return sim.replica && p.abilities[1].id === 'pylon' && p.after[1] > 0 && !all.some((u) => away(u, fresh) < 1) ? [...all, fresh] : all;
}

/** Nothing solid is there. Like in a hop, the own walls and those of friends are no higher than the wire, and so is everything low. */
function clear(sim: Sim, others: readonly Unit[], x: number, y: number): boolean {
  const out = pushOut(others, sim.map, x, y, PLAYER_RADIUS);
  sim.map.collide(out.x, out.y, PLAYER_RADIUS, true);
  return Math.abs(sim.map.ox - x) < 0.01 && Math.abs(sim.map.oy - y) < 0.01;
}
const onRing = (hub: Spot, a: number): Spot => ({ x: hub.x + Math.cos(a) * RING.radius, y: hub.y + Math.sin(a) * RING.radius });

/** From pole to pole the way between the two counts: then it does not matter where in the round somebody presses */
const span = (p: Player, to: Spot): number => (swinging(p) ? Math.hypot(to.x - p.hubX, to.y - p.hubY) : away(p, to));

/** How far around the pole from this place on the way is free (rad), no further than it has to be */
function open(sim: Sim, hub: Spot, a: number, way: number, others: readonly Unit[]): number {
  let free = 0;
  while (free < SWING.room) { const s = onRing(hub, a + way * (free + 0.1)); if (!clear(sim, others, s.x, s.y)) break; free += 0.1; }
  return free;
}
/** Where on the ring around a pole the wire pulls somebody to (rad) */
const from = (p: Player, hub: Spot): number => (away(p, hub) > 1 ? Math.atan2(p.y - hub.y, p.x - hub.x) : p.face);

/** The wire can pull somebody straight onto the ring around this pole, and there is room to swing. more: how much further than usual it may be */
function reachable(sim: Sim, p: Player, hub: Spot, others: readonly Unit[], more = 1): boolean {
  if (span(p, hub) > SWING.reach * more) return false;
  const a = from(p, hub), to = onRing(hub, a), steps = Math.ceil(away(p, to) / 12);
  for (let n = 1; n <= steps; n++) if (!clear(sim, others, p.x + ((to.x - p.x) * n) / steps, p.y + ((to.y - p.y) * n) / steps)) return false;
  return open(sim, hub, a, 1, others) + open(sim, hub, a, -1, others) >= SWING.room;
}

/** Where somebody is going: where the feet want to (walk), in the air without them where the flight goes. null: standing still */
const heading = (p: Player, walk: number): number | null => (p.moving ? walk : p.sling === SLING.off ? p.dashA : null);

/**
 * The pole that a press would take: the one that fits best to where the feet go (walk) or the eyes look. Whoever stands close to one and
 * means none gets that. Not the one they are swinging around already. The one that is marked stays until another one fits clearly better.
 */
export function aimed(sim: Sim, p: Player, walk = p.dashA): Spot | null {
  const now = swinging(p), others = foreign(sim, p), way = heading(p, walk), { keep } = SWING;
  const all = hubs(sim, p).filter((u) => !now || Math.hypot(u.x - p.hubX, u.y - p.hubY) > 1).flatMap((u) => {
    const offFrom = (x: number, y: number) => { const a = Math.atan2(u.y - y, u.x - x); return Math.min(Math.abs(angleDiff(a, p.face)), way === null ? 9 : Math.abs(angleDiff(a, way))); };
    const off = now ? Math.min(offFrom(p.x, p.y), offFrom(p.hubX, p.hubY)) : offFrom(p.x, p.y), d = span(p, u);
    const marked = Math.hypot(u.x - p.markX, u.y - p.markY) < 1, less = marked ? keep.angle : 0;
    if (off < SWING.cone + less) return [{ u, marked, price: off + d / 900 - less }];
    return !now && d < SWING.near * (marked ? keep.far : 1) ? [{ u, marked, price: 2 + d / 500 - less }] : [];
  });
  const found = all.sort((a, b) => a.price - b.price).find((h) => reachable(sim, p, h.u, others, h.marked ? keep.far : 1));
  return found ? { x: found.u.x, y: found.u.y } : null;
}
/** There is a wire left for one more pole: as many of them as there are poles, then it has to recharge */
export const mayGoOn = (sim: Sim, p: Player): boolean => p.stock[0] < hubs(sim, p).length;
/** In the air, and for a moment after coming down: a press still belongs to this swing */
const flying = (p: Player): boolean => p.sling === SLING.off || (!p.sling && p.after[0] > MOMENTUM.seconds - SWING.late);

/** Which way around goes more towards this direction, 0 if it points at the pole or away from it */
function sideOf(p: Player, hub: Spot, a: number): number {
  const along = Math.sin(a - from(p, hub));
  return Math.abs(along) > 0.05 ? Math.sign(along) : 0;
}

/**
 * Without a pole in reach the Livewire sets one: beside them, so that they are on its ring already and the swing goes on in the
 * direction of their feet. Where that is no good it turns them a little, and where nothing is there is none.
 */
function ownPlace(sim: Sim, p: Player, walk: number): { hub: Spot; side: number } | null {
  const others = foreign(sim, p), first = Math.sign(angleDiff(p.face, walk)) || 1;
  for (const turn of SWING.turns) {
    const found = [first, -first].map((side) => {
      const a = walk + side * (Math.PI / 2 - turn), hub = { x: exact(p.x + Math.cos(a) * RING.radius), y: exact(p.y + Math.sin(a) * RING.radius) };
      return { hub, side, room: clear(sim, sim.units, hub.x, hub.y) ? open(sim, hub, from(p, hub), side, others) : 0 };
    }).find((h) => h.room >= SWING.room);
    if (found) return found;
  }
  return null;
}
/** One of the poles that are ready. In the air only as long as there is a wire left for it. */
const mayPlant = (sim: Sim, p: Player): boolean =>
  p.abilities[1].id === 'pylon' && abilityStock(p, 1) > 0 && (!flying(p) || p.stock[0] < Math.min(hubs(sim, p).length + 1, mostPoles(p.abilities[1].tier, !!sim.arena)));

/** A pole is put up, and the oldest one goes if there are too many */
function plant(sim: Sim, p: Player, x: number, y: number, tier: number, power: number): void {
  p.backX = x; p.backY = y; p.after[1] = 1;
  if (sim.replica) return;
  const own = sim.units.filter((u) => u.kind === 'pylon' && u.owner === p.id);
  if (own.length >= mostPoles(tier, !!sim.arena)) removeUnit(sim, own[0]!);
  const u = addUnit(sim, p, 'pylon', x, y, power);
  if (u) u.state = tier;
}

/** side 0: it follows from how they are moving, standing still from where they look */
function launch(sim: Sim, p: Player, hub: Spot, walk: number, side = 0): void {
  const a = from(p, hub), others = foreign(sim, p), way = p.sling ? p.dashA : heading(p, walk);
  side ||= (way === null ? 0 : sideOf(p, hub, way)) || sideOf(p, hub, p.face) || 1;
  // Not straight into a wall if the other way is free
  if (open(sim, hub, a, side, others) < 0.3) side = -side;
  p.side = side;
  p.hubX = exact(hub.x);
  p.hubY = exact(hub.y);
  p.sling = SLING.pull;
  p.slingT = Math.min(SWING.most, Math.max(SWING.least, Math.abs(away(p, hub) - RING.radius) / SWING.pull));
  p.spare = p.markX = p.markY = 0;
  p.stock[0]++;
  p.windup = p.charge = p.kx = p.ky = 0;
}
/** Around a pole they set themselves: one of those that are ready, or else one that is there for this swing only and has no ring */
function launchOwn(sim: Sim, p: Player, walk: number): boolean {
  const place = ownPlace(sim, p, heading(p, walk) ?? p.face);
  if (!place) return false;
  const { hub: { x, y }, side } = place, { tier } = p.abilities[1], ready = mayPlant(sim, p);
  if (ready) {
    sim.spend(p, 1);
    plant(sim, p, x, y, tier, abilityPower(tier));
    sim.events.push({ t: 'ability', player: p.id, id: 'pylon', x: p.x, y: p.y, strength: 0 });
  }
  launch(sim, p, { x, y }, walk, side);
  // Its wire is not one of those for the poles that stand
  if (!ready) { p.spare = 1; p.stock[0]--; }
  return true;
}

/** From one pole to the next. The first one of a swing has the sound of the ability itself. */
function goOn(sim: Sim, p: Player, walk: number): boolean {
  const hub = mayGoOn(sim, p) ? aimed(sim, p, walk) : null;
  if (hub) launch(sim, p, hub, walk);
  const gone = !!hub || (mayPlant(sim, p) && launchOwn(sim, p, walk));
  if (!gone) return false;
  show(sim, 'swing', p.abilities[0].tier, LIVE.shot, { x: p.hubX, y: p.hubY, player: p.id, seen: true });
  return true;
}

/** The wire lets go: a little further in the direction of the swing, to where one can stand. False if there is no such place */
function letGo(sim: Sim, p: Player): boolean {
  const { tier } = p.abilities[0], a = Math.atan2(p.y - p.hubY, p.x - p.hubX), ahead = p.sling === SLING.round ? a + (p.side * Math.PI) / 2 : p.dashA;
  for (const turn of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4]) {
    const way = planLeap(sim, p, ahead + turn, { speed: SWING.speed, distance: swingOff(tier), extra: SWING.extra, least: 0 });
    if (!way) continue;
    p.sling = SLING.off;
    p.slingT = (way.ticks + 0.5) * TICK;
    p.dashA = ahead + turn;
    show(sim, 'swing', tier, LIVE.off, { x: p.x, y: p.y, a: p.dashA, player: p.id, seen: true });
    return true;
  }
  return false;
}
function done(sim: Sim, p: Player): void {
  p.sling = p.slingT = p.side = p.spare = 0;
  sim.events.push({ t: 'touchdown', player: p.id });
  rulesOf('swing', p.abilities[0].tier).landed?.(sim, p, p.dashA, false);
}

function pull(sim: Sim, p: Player): void {
  const dx = p.x - p.hubX, dy = p.y - p.hubY, d = Math.hypot(dx, dy);
  p.invuln = Math.max(p.invuln, TICK * 3);
  // Bit by bit the pull becomes the swing, so nobody is thrown around a corner
  const bend = Math.max(0, 1 - p.slingT / SWING.most), a = (d > 1 ? Math.atan2(dy, dx) : p.face) + (p.side * bend * SWING.speed * TICK) / RING.radius;
  const r = d + (RING.radius - d) * Math.min(1, TICK / p.slingT), to = glideTo(sim, p, p.hubX + Math.cos(a) * r, p.hubY + Math.sin(a) * r);
  p.x = to.x; p.y = to.y;
  p.slingT -= TICK;
  if (!over(p.slingT)) return;
  p.sling = SLING.round;
  p.slingT = swingSeconds(p.abilities[0].tier);
}
/** There, or as close to it as trucks, the border and the walls of others allow */
function glideTo(sim: Sim, p: Player, x: number, y: number): Spot {
  const d = Math.hypot(x - p.x, y - p.y);
  return glide(sim, p.x, p.y, Math.atan2(y - p.y, x - p.x), d / TICK, foreign(sim, p));
}

function round(sim: Sim, p: Player): void {
  const { tier } = p.abilities[0], whole = swingSeconds(tier);
  p.slingT -= TICK;
  const others = foreign(sim, p), dx = p.x - p.hubX, dy = p.y - p.hubY, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), step = (SWING.speed * TICK) / RING.radius;
  // Something may have been in the way of the pull
  const r = d + Math.max(-12, Math.min(12, RING.radius - d)), at = (way: number) => ({ x: p.hubX + Math.cos(a + way * step) * r, y: p.hubY + Math.sin(a + way * step) * r });
  let to = at(p.side);
  if (!clear(sim, others, to.x, to.y)) {
    // Against something: back the other way
    p.side = -p.side;
    to = at(p.side);
    show(sim, 'swing', tier, LIVE.bounce, { x: p.x, y: p.y, a, player: p.id, seen: true });
    if (!clear(sim, others, to.x, to.y)) { if (!letGo(sim, p)) done(sim, p); return; }
  }
  p.x = to.x; p.y = to.y;
  rulesOf('swing', tier).swings?.(sim, p, tier, whole - p.slingT);
  if (!over(p.slingT)) return;
  // Without a place to come down it goes on for another half a second at most, then they climb down where they are
  if (!letGo(sim, p) && p.slingT < -0.5) done(sim, p);
}

/** One tick on the wire, instead of walking. False for everybody else. Part of the prediction. */
export function stepSling(sim: Sim, p: Player): boolean {
  if (!p.sling) return false;
  p.kx = p.ky = 0;
  const gone = !sim.replica && !p.spare && p.sling < SLING.off && !poles(sim, p.team).some((u) => Math.hypot(u.x - p.hubX, u.y - p.hubY) < 1);
  if ((gone || p.stun > 0) && p.sling < SLING.off && !letGo(sim, p)) { done(sim, p); return true; }
  // Not before they are on the ring: that is where somebody who has only tapped flies off. Without a place to come down they hold on.
  if (p.sling === SLING.round && !(p.buttons & BTN_ABILITY1)) letGo(sim, p);
  switch (p.sling) {
    case SLING.pull: pull(sim, p); break;
    case SLING.round: round(sim, p); break;
    default: {
      ({ x: p.x, y: p.y } = glide(sim, p.x, p.y, p.dashA, SWING.speed, foreign(sim, p)));
      p.slingT -= TICK;
      if (over(p.slingT)) done(sim, p);
    }
  }
  return true;
}

// ── The ring ───────────────────────────────────────────────────────

export const inRing = (u: Spot, x: number, y: number): boolean => Math.abs(Math.hypot(u.x - x, u.y - y) - RING.radius) <= RING.half;
/** The ring a player stands in, that of the best pole if there are several */
function ringOf(sim: Sim, p: Player): Unit | null {
  let best: Unit | null = null;
  for (const u of sim.units) {
    if (u.kind !== 'pylon' || sim.players[u.owner]?.team !== p.team || !inRing(u, p.x, p.y)) continue;
    if (!best || unitLevel(sim, u, 'pylon') > unitLevel(sim, best, 'pylon')) best = u;
  }
  return best;
}
/** So that the edge does not come and go with every step */
const EDGE = 0.1;

/** What an ability is good for: somebody is there to fight, or to get away from */
const pressed = (sim: Sim, p: Player, r: number): boolean => {
  let n = 0;
  sim.forNear(p.x, p.y, r, () => { n++; });
  return n > 0 || sim.players.some((o) => o.alive && o.team !== p.team && Math.hypot(o.x - p.x, o.y - p.y) < r);
};
const EVERY = 6;

export const livewire: Kit = {
  usable: { swing: (sim, p) => !p.sling && p.form <= 0 && (aimed(sim, p) ?? ownPlace(sim, p, p.dashA)) !== null },
  recasts: {
    // A press in the air catches the next pole
    swing: (sim, p, walk) => (flying(p) && goOn(sim, p, walk)) || swinging(p),
  },
  abilities: {
    swing(sim, p) {
      p.stock[0] = 0;
      const hub = aimed(sim, p);
      if (hub) launch(sim, p, hub, p.dashA); else launchOwn(sim, p, p.dashA);
    },
    pylon(sim, p, tier, power) {
      sim.map.collide(p.x + Math.cos(p.face) * RING.ahead, p.y + Math.sin(p.face) * RING.ahead, PLAYER_RADIUS);
      plant(sim, p, exact(sim.map.ox), exact(sim.map.oy), tier, power);
    },
  },
  ends: { pylon: (sim, u) => rulesOf('pylon', unitLevel(sim, u, 'pylon')).falls?.(sim, u) },
  steps: {
    swing(sim, p, { mx, my }) {
      const slot = 0, { tier } = p.abilities[slot];
      const ready = flying(p) || p.sling === SLING.round ? mayGoOn(sim, p) : !p.sling && p.form <= 0 && abilityWait(p, slot) <= 0;
      const hub = ready ? aimed(sim, p, p.moving ? Math.atan2(my, mx) : p.face) : null;
      p.markX = hub?.x ?? 0; p.markY = hub?.y ?? 0;
      if (!p.sling) { p.after[0] = Math.max(0, p.after[0] - TICK); return; }
      p.after[0] = MOMENTUM.seconds;
      // It recharges from the end of the last one on
      p.abilityCd[slot] = Math.max(p.abilityCd[slot], abilityCooldown('swing', tier, p.stats.cooldown));
      if (!sim.replica && sim.tick % EVERY === 0 && p.sling < SLING.off && pressed(sim, p, 150)) train(sim, p, slot, EVERY * TICK);
    },
    pylon(sim, p) {
      p.after[1] = Math.max(0, p.after[1] - TICK);
      if (sim.replica || sim.tick % EVERY) return;
      const own = sim.units.filter((u) => u.kind === 'pylon' && u.owner === p.id);
      // However many friends are in the rings: alone it is learnt as fast
      if (own.length && sim.players.some((o) => o.alive && o.team === p.team && o.using > 0 && own.some((u) => inRing(u, o.x, o.y)) && pressed(sim, o, 300))) train(sim, p, 1, EVERY * TICK);
    },
  },
  // They hold on, and in the air they catch the next pole as long as there is somebody to get away from
  bot: (sim, p) => (holdsOn(p) || (p.sling === SLING.off && p.markX && !(p.buttons & BTN_ABILITY1) && pressed(sim, p, 300)) ? BTN_ABILITY1 : 0),
  lasting(sim, p) {
    const u = ringOf(sim, p), tier = u ? unitLevel(sim, u, 'pylon') : 1, rate = u ? ringRate(tier, !!sim.arena) : 0;
    if (rate && rate >= p.hum) { p.hum = rate; p.humT = Math.max(EDGE, rulesOf('pylon', tier).lingers ?? 0); return; }
    if (!p.hum) return;
    p.humT -= TICK;
    if (over(p.humT)) p.hum = p.humT = 0;
  },
  stretch: (p) => (p.after[0] > 0 && p.abilities[0].id === 'swing' ? MOMENTUM.reach : 1),
};
