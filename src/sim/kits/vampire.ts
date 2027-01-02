/**
 * Vampire: see CHARACTERS, THIRST, BATS and NOVA in content.ts. The thirst, the strength of the hurt and the heal of
 * a close kill belong to the character. Bat form and blood nova belong to whoever has bought them.
 */
import { byTier, ARENA, BATS, NOVA, THIRST, batSeconds, bloodlust } from '../content';
import { posts } from '../generator';
import { WORLD_H, WORLD_W } from '../map';
import { PLAYER_RADIUS, TICK, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { pushOut } from '../units';
import { rulesOf } from '../levels';
import { NOVAS, TIDE, chosen, inTide } from '../levels/undead';
import type { Kit } from './types';
import { hypot } from '../hypot';

/** Healing by blood counts as lifesteal in the statistics */
export function heal(p: Player, amount: number): void {
  const hp = p.hp;
  p.hp = Math.min(p.stats.maxHp, p.hp + amount);
  p.round.lifesteal += p.hp - hp;
}

/** In the lab the hunger waits until there is something to bite */
const prey = (sim: Sim, p: Player) => !sim.lab || sim.zn > 0 || sim.players.some((o) => o.alive && o.team !== p.team);

/** A place where one can stand */
function free(sim: Sim, x: number, y: number): boolean {
  if (x < PLAYER_RADIUS || y < PLAYER_RADIUS || x > WORLD_W - PLAYER_RADIUS || y > WORLD_H - PLAYER_RADIUS || sim.map.isSolid(x, y)) return false;
  sim.map.collide(x, y, PLAYER_RADIUS);
  if (hypot(sim.map.ox - x, sim.map.oy - y) > 0.01) return false;
  if ([...sim.barrels, ...sim.crates, ...posts(sim)].some((b) => hypot(b.x - x, b.y - y) < 27.9)) return false;
  const out = pushOut(sim.units, sim.map, x, y, PLAYER_RADIUS - 0.1);
  return out.x === x && out.y === y;
}

/** The closest free place, searched in growing circles, first in the direction of the flight */
function landing(sim: Sim, p: Player): { x: number; y: number } {
  for (let r = 3; r < 600; r += 3)
    for (let k = 0; k < 24; k++) {
      const a = p.dashA + ((k + 1) >> 1) * (k & 1 ? 1 : -1) * (Math.PI / 12), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (free(sim, x, y)) return { x, y };
    }
  return { x: p.x, y: p.y };
}

/** Over everything: no obstacle counts until the time is up. Over something solid the bats fly on to the closest free place. */
function fly(sim: Sim, p: Player, mx: number, my: number): void {
  p.form -= TICK;
  p.invuln = Math.max(p.invuln, TICK * 4);
  p.kx = p.ky = 0;
  const step = BATS.speed * TICK, over = p.form <= TICK / 2;
  const { tier } = p.abilities[0], rules = rulesOf('bats', tier);
  if (over && free(sim, p.x, p.y)) {
    p.form = 0;
    if (!sim.replica) rules.over?.(sim, p, tier);
    return;
  }
  if (over) {
    p.form = TICK;
    const to = landing(sim, p), d = hypot(to.x - p.x, to.y - p.y), k = d > step ? step / d : 1;
    p.x += (to.x - p.x) * k;
    p.y += (to.y - p.y) * k;
    return;
  }
  p.x = Math.min(WORLD_W - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, p.x + mx * step));
  p.y = Math.min(WORLD_H - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, p.y + my * step));
  if (!sim.replica) rules.passes?.(sim, p, tier);
}

export const novaRadius = (tier: number): number => byTier(NOVA.radius, NOVA.perTier, tier);
/** Everybody around loses blood and is pulled closer. Returns how many it were. */
export function suck(sim: Sim, p: Player, tier: number, power: number): number {
  const radius = novaRadius(tier), dmg = sim.damageOf(p, NOVA.damage * power, 'other');
  let victims = 0;
  const drain = (x: number, y: number) => {
    victims++;
    if (!sim.replica && victims <= 16) sim.events.push({ t: 'leech', player: p.id, x, y });
  };
  sim.forNear(p.x, p.y, radius, (i) => {
    if (sim.zhp[i]! <= 0) return;
    const a = Math.atan2(sim.zy[i]! - p.y, sim.zx[i]! - p.x);
    drain(sim.zx[i]!, sim.zy[i]!);
    sim.hurtZombie(i, dmg, -Math.cos(a) * NOVA.pull, -Math.sin(a) * NOVA.pull, p.id, false, false, SOURCE.bloodnova);
  });
  for (const o of sim.players) {
    if (sim.replica || !o.alive || o.team === p.team || hypot(o.x - p.x, o.y - p.y) > radius + PLAYER_RADIUS) continue;
    drain(o.x, o.y);
    sim.strike(o, p.id, dmg, p.x, p.y, { source: SOURCE.bloodnova, knock: -NOVA.pull });
  }
  return victims;
}
/** Their blood feeds the one in the middle. It costs some health first. */
function nova(sim: Sim, p: Player, tier: number, power: number): void {
  if (!sim.replica) p.hp -= p.hp * NOVA.cost;
  const victims = suck(sim, p, tier, power * NOVAS.first[tier - 1]!);
  if (sim.replica) return;
  const blood = Math.min(victims, Math.round(byTier(NOVA.victims, NOVA.victimsPerTier, tier))) * NOVA.heal * p.stats.maxHp, room = p.stats.maxHp - p.hp;
  heal(p, blood);
  if (blood > room) rulesOf('bloodnova', tier).spills?.(sim, p, tier, blood - room, novaRadius(tier));
}

export const vampire: Kit = {
  // Only blood from close by keeps the thirst away
  bite: 220,
  abilities: {
    bats(_sim, p, tier) {
      p.form = batSeconds(tier);
      p.invuln = Math.max(p.invuln, TICK * 4);
    },
    bloodnova: nova,
  },
  // Pressing the key again lands
  recasts: {
    bats(_sim, p) {
      if (p.form <= 0 || p.abilities[0].id !== 'bats') return false;
      if (p.form > batSeconds(p.abilities[0].tier) - BATS.minimum) return true;
      const at = chosen(p);
      p.x = Math.min(WORLD_W - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, at.x));
      p.y = Math.min(WORLD_H - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, at.y));
      p.form = TICK;
      return true;
    },
  },
  forms: { bats: fly },
  // The thirst never takes the last point of health
  step(sim, p) {
    if (sim.replica || sim.phase !== 'wave' || !prey(sim, p) || p.hp <= 1) return;
    p.hp = Math.max(1, p.hp - THIRST.drain * (sim.arena ? ARENA.thirst : 1) * TICK);
  },
  kill(sim, p, x, y, worth) {
    if (p.hp >= p.stats.maxHp || hypot(x - p.x, y - p.y) > THIRST.killReach) return;
    heal(p, THIRST.killHeal * worth);
    sim.events.push({ t: 'leech', player: p.id, x, y });
  },
  // The less is left, the faster and stronger
  speed: (_sim, p) => (1 + THIRST.speed * bloodlust(p)) * (inTide(p) ? TIDE.speed : 1),
  haste: (p) => 1 + THIRST.attack * bloodlust(p),
  deal: (p, damage) => damage * (1 + THIRST.damage * bloodlust(p)),
};
