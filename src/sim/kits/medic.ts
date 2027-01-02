/** Medic: see CHARACTERS in content.ts. The defibrillator is a tool, see tools.ts */
import { halt } from '../bosses/digger';
import {
  ADRENALINE, ARENA, BEDSIDE, DEFIB, MEDKIT_HEAL, PACK, REVIVE, ZOMBIES, ZONES, lifelineHealth, medkitShare, rescuer, reviveCooldown, reviveHealth, reviveSeconds, rushRadius, rushSeconds, shockDamage, shockOf, weapon,
} from '../content';
import { BTN_ALL, BTN_PRIMARY, BTN_SECONDARY, PLAYER_RADIUS, TICK, angleDiff, visible, type Player, type Sim } from '../sim';
import { rulesOf } from '../levels';
import { SOURCE } from '../tally';
import { addZone, type Zone } from '../units';
import type { Kit } from './types';
import { hypot } from '../hypot';

/** Those of the same team who are down and can be brought back */
export const fallen = (sim: Sim, p: Player): Player[] => sim.players.filter((o) => !o.alive && !o.gone && o.team === p.team);

/** The closest of them within reach */
export function patient(sim: Sim, p: Player): Player | null {
  const away = (o: Player) => hypot(o.x - p.x, o.y - p.y);
  return fallen(sim, p).filter((o) => away(o) <= REVIVE.reach).sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** Whether a computer player would live to see the end of it: the more zombies stand around the fallen, the more health it takes */
export function dares(sim: Sim, p: Player, o: Player): boolean {
  let there = 0;
  sim.forNear(o.x, o.y, 110, () => { there++; });
  return !there || p.hp > p.stats.maxHp * Math.min(0.9, 0.3 + 0.1 * there);
}

function revive(sim: Sim, p: Player, o: Player, tier: number): void {
  p.mend = 0;
  p.mendCd = reviveCooldown(tier, p.stats.cooldown);
  p.round.revived++;
  sim.countUse(p, SOURCE.defib);
  Object.assign(o, { alive: true, hp: o.stats.maxHp * reviveHealth(tier), invuln: REVIVE.invuln, px: o.x, py: o.y, kx: 0, ky: 0, dash: 0, mend: 0 });
  // What is held down at that moment must not shoot or throw right away
  o.buttons = BTN_ALL;
  sim.events.push({ t: 'revived', player: o.id });
  rulesOf('defib', tier).revives?.(sim, p, o, tier);
}

/** The first friend in need who stands on this pack */
export function needy(sim: Sim, z: Zone): Player | undefined {
  const { team } = sim.players[z.owner]!;
  return sim.players.find((q) => q.alive && q.team === team && q.hp < q.stats.maxHp * PACK.full && hypot(q.x - z.x, q.y - z.y) <= z.r + PLAYER_RADIUS);
}
/** What is in a pack goes to somebody. share: a part of it, which happens without a sign */
export function treat(sim: Sim, z: Zone, o: Player, share = 1): void {
  const { hp } = o, all = ZONES.medpack.heals * z.power * share * (o.id === z.owner ? PACK.self : 1) * (medkitShare(o.char) / MEDKIT_HEAL), { tier } = sim.players[z.owner]!.abilities[0];
  o.hp = Math.min(o.stats.maxHp, hp + all);
  o.round.medkit += o.hp - hp;
  if (share === 1) sim.events.push({ t: 'healed', player: o.id, hp: o.hp - hp });
  if (all > o.hp - hp) rulesOf('medpack', tier).spare?.(sim, o, tier, all - (o.hp - hp));
}
/** Whoever steps on a pack uses it up. Server and local games only. */
export function pickUp(sim: Sim, z: Zone): void {
  const o = needy(sim, z);
  if (!o) return;
  z.life = 0;
  treat(sim, z, o);
}

/** Somebody the lightning can hit. i: zombie, or below 0 the player with the id -i - 1. n: how many it has hit before */
interface Conductor { x: number; y: number; r: number; i: number; n: number }

/** Where the lightning goes: pairs of from and to, each new one is the closest to the last one that still has somebody near */
function lightning(sim: Sim, p: Player, reach: number, most: number): [Conductor, Conductor][] {
  const left: Conductor[] = [];
  for (let i = 0; i < sim.zn; i++) if (sim.zhp[i]! > 0 && sim.zrise[i]! <= 0) left.push({ x: sim.zx[i]!, y: sim.zy[i]!, r: ZOMBIES[sim.ztype[i]!]!.radius, i, n: 0 });
  // An opponent nobody can see is not found by the lightning either
  for (const o of sim.players) if ((o.team === p.team ? o.alive : visible(o)) && sim.harm(p.id, o)) left.push({ x: o.x, y: o.y, r: PLAYER_RADIUS, i: -o.id - 1, n: 0 });
  const next = (from: Conductor, range: number, front = false): Conductor | null => {
    let best = range, found: Conductor | null = null;
    for (const c of left) {
      const d = hypot(c.x - from.x, c.y - from.y) - c.r;
      if (d >= best || (front && Math.abs(angleDiff(Math.atan2(c.y - from.y, c.x - from.x), p.face)) > DEFIB.angle)) continue;
      if (!sim.map.lineOfSight(from.x, from.y, c.x, c.y) || sim.map.walled(from.x, from.y, c.x, c.y)) continue;
      best = d;
      found = c;
    }
    return found;
  };
  const start: Conductor = { x: p.x, y: p.y, r: PLAYER_RADIUS, i: 0, n: 0 }, struck = [start], jumps: [Conductor, Conductor][] = [];
  while (jumps.length < most) {
    let from = start, to = jumps.length ? null : (next(start, reach, true) ?? next(start, reach));
    for (let k = struck.length - 1; k >= 0 && !to; k--) to = next((from = struck[k]!), DEFIB.jump);
    if (!to) break;
    to.n = jumps.length;
    left.splice(left.indexOf(to), 1);
    struck.push(to);
    jumps.push([from, to]);
  }
  return jumps;
}

/** False for whoever has it already, or had it a moment ago: otherwise two medics could take turns forever */
export function rush(sim: Sim, o: Player, tier: number, share = 1): boolean {
  if (o.rush !== 0) return false;
  Object.assign(o, { rush: rushSeconds(tier, !!sim.arena) * share, rushTier: tier, lifeline: lifelineHealth(tier) > 0 ? 1 : 0 });
  return true;
}
/** Adrenaline blocks a killing blow. False if there is none, or if it has done so already. */
export function spare(sim: Sim, p: Player): boolean {
  if (p.rush <= 0 || p.lifeline <= 0) return false;
  const { health, invuln } = sim.arena ? ARENA.lifeline : { health: lifelineHealth(p.rushTier), invuln: ADRENALINE.invuln };
  p.lifeline = 0;
  p.hp = p.stats.maxHp * health;
  p.invuln = Math.max(p.invuln, invuln);
  sim.events.push({ t: 'spared', player: p.id });
  rulesOf('adrenaline', p.rushTier).spared?.(sim, p, p.rushTier);
  return true;
}

export const medic: Kit = {
  abilities: {
    adrenaline(sim, p, tier) {
      rush(sim, p, tier);
      if (sim.replica) return;
      for (const o of sim.players)
        if (o !== p && o.alive && o.team === p.team && hypot(o.x - p.x, o.y - p.y) <= rushRadius(tier) && rush(sim, o, tier)) sim.events.push({ t: 'surge', player: o.id, by: p.id });
    },
    medpack(sim, p, _tier, power) {
      if (sim.replica) return;
      sim.map.collide(p.x + Math.cos(p.face) * PACK.throw, p.y + Math.sin(p.face) * PACK.throw, PLAYER_RADIUS);
      addZone(sim, p, 'medpack', sim.map.ox, sim.map.oy, power);
    },
  },
  tools: {
    defib: {
      tap(sim, p, tier) {
        if (sim.replica) return true;
        const { reach, targets, stun } = shockOf(tier), damage = sim.damageOf(p, shockDamage(tier, sim.wave), 'other'), { knock } = weapon('defib'), ids: number[] = [];
        for (const [from, to] of lightning(sim, p, reach, targets)) {
          const a = Math.atan2(to.y - from.y, to.x - from.x);
          sim.events.push({ t: 'bolt', x: from.x, y: from.y, tx: to.x, ty: to.y, n: to.n });
          if (to.i < 0) { sim.strike(sim.players[-to.i - 1]!, p.id, damage, from.x, from.y, { source: SOURCE.defib, knock, stun: sim.arena ? ARENA.shock : stun }); continue; }
          sim.zstun[to.i] = Math.max(sim.zstun[to.i]!, stun);
          halt(sim, to.i);
          ids.push(sim.zid[to.i]!);
          sim.hurtZombie(to.i, damage, Math.cos(a) * knock, Math.sin(a) * knock, p.id, false, false, SOURCE.defib);
        }
        rulesOf('defib', tier).shocks?.(sim, p, tier, ids, damage);
        return true;
      },
      // Next to somebody who is down the button revives, as long as it is held
      hold(sim, p, tier, held) {
        p.mendCd = Math.max(0, p.mendCd - TICK);
        const o = held && p.mendCd <= 0 ? patient(sim, p) : null, full = reviveSeconds(tier);
        if (!o) { p.mend = 0; return false; }
        p.mend = Math.min(full, p.mend + TICK);
        if (!sim.replica && p.mend >= full - TICK / 2) revive(sim, p, o, tier);
        return true;
      },
    },
  },
  // Half a tick of slack, so that the rounded numbers of a snapshot end in the same tick
  lasting(sim, p) {
    if (p.rush === 0) return;
    if (p.rush < 0) { p.rush = p.rush > -TICK * 1.5 ? 0 : p.rush + TICK; return; }
    p.rush -= TICK;
    if (p.rush > TICK / 2) return;
    p.rush = -ADRENALINE.rest;
    p.lifeline = 0;
    rulesOf('adrenaline', p.rushTier).over?.(sim, p, p.rushTier);
  },
  step(sim, p) {
    if (sim.replica) return;
    for (const o of sim.players) {
      if (o === p || !o.alive || o.team !== p.team || hypot(o.x - p.x, o.y - p.y) > BEDSIDE.range) continue;
      const hp = o.hp;
      o.hp = Math.min(o.stats.maxHp, hp + BEDSIDE.heal * TICK);
      o.round.regen += o.hp - hp;
    }
  },
  // Better one down than two: gives up shortly before it is bitten to death itself, unless it is almost done
  bot(sim, p) {
    const tier = rescuer(p), o = tier && p.mendCd <= 0 ? patient(sim, p) : null;
    if (!o) return 0;
    const goes = p.mend > 0 ? p.hp > p.stats.maxHp * 0.2 || p.mend > reviveSeconds(tier) * 0.8 : dares(sim, p, o);
    return !goes ? 0 : p.weapons[1].id === 'defib' ? BTN_SECONDARY : BTN_PRIMARY;
  },
};
