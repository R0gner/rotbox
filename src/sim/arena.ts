/**
 * The arena: everybody against everybody. Rounds take the place of waves, so `wave` counts them, and the phases mean the
 * same: 'wave' = fighting, 'cleared' = the round is decided, then the shop, 'over' = the match is. Numbers in ARENA in content.ts.
 * Only a Sim with `arena` set is affected. What a hit does to another player is in duel.ts.
 */
import { ARENA, arenaGold, raiseMost } from './content';
import { dig, rising } from './corpses';
import { WORLD_H, WORLD_W } from './map';
import { KITS } from './kits';
import { OPPONENTS } from './lab';
import { PLAYER_RADIUS, TICK, abilityWait, type Player, type Sim } from './sim';
import { hypot } from './hypot';

export interface Arena {
  /** How many are played. More only while nobody is ahead. */
  rounds: number;
  /** Rounds won, by player id */
  wins: number[];
  /** Who won the last round, -1: nobody */
  winner: number;
  /** Seconds since the round began, or since it was decided */
  t: number;
  /** Middle of the ring */
  x: number; y: number;
  /** By player id: who hurt them last, and when. Only the server needs it. */
  hits: ({ by: number; at: number } | null)[];
}

/** Everybody is on a side of their own. 0 are the players who fight zombies together, then come the opponents of the lab. */
export const sideOf = (pid: number): number => OPPONENTS + 1 + pid;

export function openArena(sim: Sim, rounds: number): void {
  sim.arena = { rounds, wins: sim.players.map(() => 0), winner: -1, t: 0, x: WORLD_W / 2, y: WORLD_H / 2, hits: sim.players.map(() => null) };
  for (const p of sim.players) p.team = sideOf(p.id);
}

/** Nobody has a lead after the last round: one more */
export const isExtra = (a: Arena, round: number): boolean => round > a.rounds;

/** Those who have won the most rounds, among whoever is still there */
export function leaders(sim: Sim): Player[] {
  const { wins } = sim.arena!, here = sim.players.filter((p) => !p.gone), most = Math.max(...here.map((p) => wins[p.id] ?? 0));
  return here.filter((p) => (wins[p.id] ?? 0) === most);
}
/** The final standing: rounds, then kills, then damage */
export const standing = (sim: Sim): Player[] =>
  sim.players.filter((p) => !p.gone).sort((a, b) => (sim.arena!.wins[b.id] ?? 0) - (sim.arena!.wins[a.id] ?? 0) || b.kills - a.kills || b.damage - a.damage);

/** Radius of the ring. It begins at the furthest corner, so that it moves from the first second on. */
export function ringRadius(a: Arena): number {
  const full = hypot(Math.max(a.x, WORLD_W - a.x), Math.max(a.y, WORLD_H - a.y));
  return full * Math.min(1, Math.max(0, 1 - (a.t - ARENA.ring.calm) / ARENA.ring.closing));
}
/** How far outside of it a place is, below 0: inside */
export const beyondRing = (a: Arena, x: number, y: number): number => hypot(x - a.x, y - a.y) - ringRadius(a);
export const ringCloses = (a: Arena): boolean => a.t >= ARENA.ring.calm;

// ── A round ────────────────────────────────────────────────────────

/** Everybody fresh at a place of their own. Called by startWave(), which does the rest. */
export function startRound(sim: Sim): void {
  const a = sim.arena!, here = sim.players.filter((p) => !p.gone), spots = startSpots(sim, here.length);
  Object.assign(a, { t: 0, winner: -1, hits: sim.players.map(() => null), x: sim.rng.range(0.3, 0.7) * WORLD_W, y: sim.rng.range(0.3, 0.7) * WORLD_H });
  Object.assign(sim, { units: [], zones: [], barrels: [], coins: [], grenades: [], fuses: [], bn: 0 });
  here.forEach((p, i) => {
    const { x, y } = spots[i]!;
    Object.assign(p, {
      x, y, px: x, py: y, kx: 0, ky: 0, face: Math.atan2(WORLD_H / 2 - y, WORLD_W / 2 - x), alive: true, hp: p.stats.maxHp,
      invuln: ARENA.shelter, dash: 0, using: 0, swing: 0, guard: 0, souls: 0, stun: 0, slow: 0, burn: 0,
    });
  });
}

/** Places on an oval, as far apart as it gets, turned so that as few as possible see each other */
function startSpots(sim: Sim, n: number): { x: number; y: number }[] {
  let best: { x: number; y: number }[] = [], score = -1e9;
  for (let tries = 0; tries < 24; tries++) {
    const turn = sim.rng.range(0, Math.PI * 2);
    const spots = Array.from({ length: n }, (_, i) => {
      const at = turn + (i / n) * Math.PI * 2;
      sim.map.collide(WORLD_W / 2 + Math.cos(at) * (WORLD_W / 2 - 170), WORLD_H / 2 + Math.sin(at) * (WORLD_H / 2 - 150), PLAYER_RADIUS + 6);
      return { x: sim.map.ox, y: sim.map.oy };
    });
    const pairs = spots.flatMap((s, i) => spots.slice(i + 1).map((o) => ({ far: hypot(o.x - s.x, o.y - s.y), seen: sim.map.lineOfSight(s.x, s.y, o.x, o.y) })));
    // Out of one obstacle may be into the next one
    const stuck = spots.filter((s) => sim.map.isSolid(s.x, s.y)).length;
    const value = Math.min(...pairs.map((q) => q.far)) - pairs.filter((q) => q.seen).length * 700 - stuck * 1e5;
    if (value > score) { score = value; best = spots; }
  }
  return best;
}

/** Runs once per tick instead of waves and game over. */
export function arenaStep(sim: Sim): void {
  const a = sim.arena!;
  a.t += TICK;
  if (sim.phase === 'cleared') {
    if (a.t < ARENA.ending) return;
    if (isDecided(sim)) sim.finish(); else sim.openShop();
    return;
  }
  sim.clock();
  squeeze(sim, a);
  openGraves(sim);
  const left = sim.players.filter((p) => p.alive);
  if (left.length > 1) return;
  // Two who fall in the same moment: nobody gets the round
  a.winner = left[0]?.id ?? -1;
  if (left[0]) a.wins[left[0].id] = (a.wins[left[0].id] ?? 0) + 1;
  a.t = 0;
  sim.phase = 'cleared';
  sim.events.push({ t: 'cleared', n: sim.wave, lost: 0 });
}

/** Whoever is left alone has won. Otherwise all rounds are played, and more as long as there is a tie. */
export const isDecided = (sim: Sim): boolean => sim.headcount < 2 || (sim.wave >= sim.arena!.rounds && leaders(sim).length === 1);

/** Outside of the ring it hurts, more and more */
function squeeze(sim: Sim, a: Arena): void {
  const { calm, damage, growth } = ARENA.ring, since = a.t - calm, every = Math.round(0.5 / TICK);
  if (since < 0 || sim.tick % every) return;
  const r = ringRadius(a);
  for (const p of sim.players)
    if (p.alive && hypot(p.x - a.x, p.y - a.y) > r) sim.hurtPlayer(p, (damage + growth * since) * every * TICK, p.x, p.y, -1, { seeping: true });
}

/** There is always somebody to raise, as soon as the ability is ready */
function openGraves(sim: Sim): void {
  for (const p of sim.players) {
    const { id, tier } = p.abilities[1];
    if (!p.alive || id !== 'raise' || abilityWait(p, 1) > 0 || rising(sim, p).length) continue;
    dig(sim, p, ARENA.graves[tier - 1]!.flatMap(([type, amount]) => Array<number>(amount).fill(type)).slice(0, raiseMost(tier)));
  }
}

/** Somebody who is not at their controls any more is out of this round, nobody plays for them */
export function forfeit(sim: Sim, p: Player): void {
  if (sim.phase !== 'wave' || !p.alive) return;
  p.alive = false;
  p.hp = 0;
  sim.events.push({ t: 'down', player: p.id });
  felled(sim, p, -1);
}

// ── Kills and gold ─────────────────────────────────────────────────

/** A player went down. by: who did it, -1: the ring or a barrel */
export function felled(sim: Sim, p: Player, by: number): void {
  const a = sim.arena!, last = a.hits[p.id], credited = by < 0 && last && a.t - last.at <= ARENA.credit ? last.by : by, k = sim.players[credited];
  const gold = k ? earn(k, arenaGold(ARENA.gold.kill, sim.wave)) : 0;
  if (k) {
    k.kills++;
    sim.reward(k, ARENA.prey);
    if (k.alive) KITS[k.char]?.kill?.(sim, k, p.x, p.y, 1);
  }
  for (const o of sim.players) if (o.alive) KITS[o.char]?.reap?.(sim, o, p.x, p.y, 1);
  sim.events.push({ t: 'frag', player: p.id, by: k ? credited : -1, gold: Math.round(gold) });
}

function earn(p: Player, amount: number): number {
  const gold = amount * (1 + p.stats.greed / 100);
  p.money += gold;
  p.round.coins += gold;
  return gold;
}

/** What a player gets when the round is over, without the kills: those were paid right away */
export function roundGold(sim: Sim, p: Player): number {
  const a = sim.arena!, { round, win, behind, behindMost } = ARENA.gold;
  const gap = Math.max(0, ...sim.players.map((o) => (o.gone ? 0 : a.wins[o.id] ?? 0))) - (a.wins[p.id] ?? 0);
  return arenaGold(round + (a.winner === p.id ? win : 0) + behind * Math.min(behindMost, gap), sim.wave);
}

/** Somebody has come during a match: they get about what the others had, and play from the next round on */
export function enterArena(sim: Sim, p: Player): void {
  p.team = sideOf(p.id);
  sim.arena!.wins[p.id] = 0;
  sim.arena!.hits[p.id] = null;
  const rounds = sim.wave - (sim.phase === 'shop' ? 0 : 1);
  p.money = 0;
  for (let r = 1; r <= rounds; r++) p.money += arenaGold(ARENA.gold.round + ARENA.gold.behind, r);
  if (sim.phase !== 'shop') Object.assign(p, { alive: false, hp: 0 });
}
