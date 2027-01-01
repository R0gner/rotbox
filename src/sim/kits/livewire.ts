/**
 * Livewire: poles, the rings around them and the swing from one to the next. See CHARACTERS, RING and SWING in content.ts.
 *
 * The circle on which the Livewire swings is the middle of the ring in which everybody attacks faster. Where somebody on the wire is
 * comes from nothing but their own place, the middle of the circle, the direction and the seconds left, so the browser knows it as
 * well as the server: p.hubX, p.hubY, p.side, p.slingT, and in p.sling what is going on:
 */
import { MOMENTUM, RING, SWING, abilityCooldown, ringRate, swingOff, swingSeconds } from '../content';
import { foreign, glide, planLeap } from '../flight';
import { train } from '../learning';
import { rulesOf, unitLevel } from '../levels';
import { mostPoles } from '../levels/livewire';
import { LIVE, show } from '../levels/toolbox';
import { PLAYER_RADIUS, TICK, angleDiff, type Player, type Sim } from '../sim';
import { addUnit, pushOut, removeUnit, type Unit } from '../units';
import type { Kit } from './types';

/** Nothing, the wire pulls, around the pole (p.side 0: still hanging there without a direction), let go and flying on */
export const SLING = { none: 0, pull: 1, round: 2, off: 3 } as const;
export const swinging = (p: Player): boolean => p.sling > 0;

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

/** The wire can pull somebody straight onto the ring around this pole, and there is room to swing */
function reachable(sim: Sim, p: Player, hub: Spot, others: readonly Unit[]): boolean {
  const d = away(p, hub);
  if (span(p, hub) > SWING.reach) return false;
  const a = d > 1 ? Math.atan2(p.y - hub.y, p.x - hub.x) : p.face, to = onRing(hub, a), steps = Math.ceil(away(p, to) / 12);
  for (let n = 1; n <= steps; n++) if (!clear(sim, others, p.x + ((to.x - p.x) * n) / steps, p.y + ((to.y - p.y) * n) / steps)) return false;
  const open = (way: number) => { let free = 0; while (free < SWING.room) { const s = onRing(hub, a + way * (free + 0.1)); if (!clear(sim, others, s.x, s.y)) break; free += 0.1; } return free; };
  return open(1) + open(-1) >= SWING.room;
}

/**
 * The pole that a press would take: the one that fits best to where the feet go or the eyes look. Whoever stands close to one and means none
 * gets that. Not the one they are swinging around already.
 */
export function aimed(sim: Sim, p: Player): Spot | null {
  const now = swinging(p), others = foreign(sim, p);
  const all = hubs(sim, p).filter((u) => !now || Math.hypot(u.x - p.hubX, u.y - p.hubY) > 1).map((u) => {
    const offFrom = (x: number, y: number) => { const a = Math.atan2(u.y - y, u.x - x); return Math.min(Math.abs(angleDiff(a, p.face)), p.moving ? Math.abs(angleDiff(a, p.dashA)) : 9); };
    const off = now ? Math.min(offFrom(p.x, p.y), offFrom(p.hubX, p.hubY)) : offFrom(p.x, p.y), d = span(p, u);
    return { u, d, off, price: off + d / 2000 };
  });
  const meant = all.filter((h) => h.off < SWING.cone).sort((a, b) => a.price - b.price), close = now ? [] : all.filter((h) => h.off >= SWING.cone && h.d < SWING.near).sort((a, b) => a.d - b.d);
  const found = [...meant, ...close].find((h) => reachable(sim, p, h.u, others));
  return found ? { x: found.u.x, y: found.u.y } : null;
}
/** There is a wire left for one more pole: as many of them as there are poles, then it has to recharge */
export const mayGoOn = (sim: Sim, p: Player): boolean => p.stock[0] < hubs(sim, p).length;

/** Which way around goes more towards this direction, 0 if it points at the pole or away from it */
function sideOf(p: Player, x: number, y: number): number {
  const len = Math.hypot(x, y), a = Math.atan2(p.y - p.hubY, p.x - p.hubX), along = -Math.sin(a) * x + Math.cos(a) * y;
  return len > 0.3 && Math.abs(along) > len * 0.3 ? Math.sign(along) : 0;
}

function launch(p: Player, hub: Spot): void {
  const before = p.sling === SLING.round ? p.side : 0, a = Math.atan2(p.y - p.hubY, p.x - p.hubX);
  p.hubX = exact(hub.x);
  p.hubY = exact(hub.y);
  // From pole to pole it goes on in the direction they are flying already, unless they want the other one
  const r = Math.atan2(p.y - p.hubY, p.x - p.hubX), same = Math.cos(a - r);
  p.side = before * (same < 0 ? -1 : 1);
  p.sling = SLING.pull;
  p.slingT = Math.min(SWING.most, Math.max(SWING.least, Math.abs(away(p, hub) - RING.radius) / SWING.pull));
  p.stock[0]++;
  p.windup = p.charge = p.kx = p.ky = 0;
}

/** From one pole to the next. The first one of a swing has the sound of the ability itself. */
function goOn(sim: Sim, p: Player, hub: Spot): void {
  launch(p, hub);
  show(sim, 'swing', p.abilities[0].tier, LIVE.shot, { x: p.hubX, y: p.hubY, player: p.id, seen: true });
}

/** The wire lets go: a little further in the direction of the swing, to where one can stand. False if there is no such place */
function letGo(sim: Sim, p: Player): boolean {
  const { tier } = p.abilities[0], a = Math.atan2(p.y - p.hubY, p.x - p.hubX), ahead = p.sling === SLING.round && p.side ? a + (p.side * Math.PI) / 2 : p.moving ? p.dashA : a;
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
  p.sling = p.slingT = p.side = 0;
  sim.events.push({ t: 'touchdown', player: p.id });
  rulesOf('swing', p.abilities[0].tier).landed?.(sim, p, p.dashA, false);
}

function pull(sim: Sim, p: Player, mx: number, my: number): void {
  const dx = p.x - p.hubX, dy = p.y - p.hubY, d = Math.hypot(dx, dy);
  p.side = sideOf(p, mx, my) || p.side;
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

function round(sim: Sim, p: Player, mx: number, my: number): void {
  const { tier } = p.abilities[0], whole = swingSeconds(tier);
  p.slingT -= TICK;
  if (!p.side) {
    p.side = sideOf(p, mx, my);
    if (!p.side && whole - p.slingT >= SWING.hang) p.side = sideOf(p, Math.cos(p.face), Math.sin(p.face)) || 1;
    if (!p.side) return;
    p.slingT = whole - TICK;
  }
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
export function stepSling(sim: Sim, p: Player, mx: number, my: number): boolean {
  if (!p.sling) return false;
  p.kx = p.ky = 0;
  const gone = !sim.replica && p.sling < SLING.off && !poles(sim, p.team).some((u) => Math.hypot(u.x - p.hubX, u.y - p.hubY) < 1);
  if ((gone || p.stun > 0) && p.sling < SLING.off && !letGo(sim, p)) { done(sim, p); return true; }
  switch (p.sling) {
    case SLING.pull: pull(sim, p, mx, my); break;
    case SLING.round: round(sim, p, mx, my); break;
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
  usable: { swing: (sim, p) => !p.sling && p.form <= 0 && aimed(sim, p) !== null },
  recasts: {
    swing(sim, p) {
      if (!p.sling) return false;
      if (p.sling === SLING.round) { const hub = mayGoOn(sim, p) ? aimed(sim, p) : null; if (hub) goOn(sim, p, hub); else letGo(sim, p); }
      return true;
    },
  },
  abilities: {
    swing(sim, p) {
      p.stock[0] = 0;
      launch(p, aimed(sim, p)!);
    },
    pylon(sim, p, tier, power) {
      sim.map.collide(p.x + Math.cos(p.face) * RING.ahead, p.y + Math.sin(p.face) * RING.ahead, PLAYER_RADIUS);
      const x = exact(sim.map.ox), y = exact(sim.map.oy);
      p.backX = x; p.backY = y; p.after[1] = 1;
      if (sim.replica) return;
      const own = sim.units.filter((u) => u.kind === 'pylon' && u.owner === p.id);
      if (own.length >= mostPoles(tier, !!sim.arena)) removeUnit(sim, own[0]!);
      const u = addUnit(sim, p, 'pylon', x, y, power);
      if (u) u.state = tier;
    },
  },
  ends: { pylon: (sim, u) => rulesOf('pylon', unitLevel(sim, u, 'pylon')).falls?.(sim, u) },
  steps: {
    swing(sim, p) {
      const slot = 0, { tier } = p.abilities[slot];
      if (!p.sling) { p.after[0] = Math.max(0, p.after[0] - TICK); return; }
      p.after[0] = MOMENTUM.seconds;
      // It recharges from the end of the last one on
      p.abilityCd[slot] = Math.max(p.abilityCd[slot], abilityCooldown('swing', tier, p.stats.cooldown));
      if (!sim.replica && sim.tick % EVERY === 0 && p.sling < SLING.off && p.side && pressed(sim, p, 150)) train(sim, p, slot, EVERY * TICK);
    },
    pylon(sim, p) {
      p.after[1] = Math.max(0, p.after[1] - TICK);
      if (sim.replica || sim.tick % EVERY) return;
      const own = sim.units.filter((u) => u.kind === 'pylon' && u.owner === p.id);
      // However many friends are in the rings: alone it is learnt as fast
      if (own.length && sim.players.some((o) => o.alive && o.team === p.team && o.using > 0 && own.some((u) => inRing(u, o.x, o.y)) && pressed(sim, o, 300))) train(sim, p, 1, EVERY * TICK);
    },
  },
  lasting(sim, p) {
    const u = ringOf(sim, p), tier = u ? unitLevel(sim, u, 'pylon') : 1, rate = u ? ringRate(tier, !!sim.arena) : 0;
    if (rate && rate >= p.hum) { p.hum = rate; p.humT = Math.max(EDGE, rulesOf('pylon', tier).lingers ?? 0); return; }
    if (!p.hum) return;
    p.humT -= TICK;
    if (over(p.humT)) p.hum = p.humT = 0;
  },
  stretch: (p) => (p.after[0] > 0 && p.abilities[0].id === 'swing' ? MOMENTUM.reach : 1),
};
