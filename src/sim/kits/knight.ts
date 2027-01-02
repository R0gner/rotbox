/** Knight: see CHARACTERS in content.ts */
import { halt } from '../bosses/digger';
import { byTier, BASH, SHIELD, TAUNT, ZOMBIES, ZONES, Z_BRUTE, isBig, isBoss, levelPower, gearScale, phasedIn } from '../content';
import { parried } from '../learning';
import { rulesOf } from '../levels';
import { BTN_ABILITY1, BTN_PRIMARY, BTN_SECONDARY, PLAYER_RADIUS, TICK, angleDiff, type Player, type Sim } from '../sim';
import { foes } from '../duel';
import { SOURCE, from } from '../tally';
import { addZone } from '../units';
import { bashing, shieldOf, thrown, type Shield } from './shield';
import type { Kit } from './types';
import { hypot } from '../hypot';

/*
 * The shield lives in three fields of the player, all saved and sent:
 *   guard   >= 0: strength left. < 0: broken, gone for that many seconds more
 *   worn    seconds without being hit until it refills
 *   raise   > 0: raised for that many seconds. <= 0: lowered, refills once it has counted up to 0. Below -SHIELD.pause it is away, see thrown()
 * What its level counts is in p.beat of its slot. The bash has three fields:
 *   spring  > SPRING: still rushing. Then the seconds in which something can come of it, see src/sim/levels/shields.ts
 *   backX, backY    where the rush began
 */
/** Seconds after a bash in which its levels still do something */
export const SPRING = 1;
const rules = (shield: Shield) => rulesOf(shield.id, shield.tier);
const bashRules = (p: Player) => (p.abilities[0].id === 'bash' ? rulesOf('bash', p.abilities[0].tier) : {});

const inFront = (p: Player, x: number, y: number, arc: number) => Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) <= arc / 2;

export const knight: Kit = {
  abilities: {
    bash(sim, p, tier, power) {
      p.dash = byTier(BASH.seconds, BASH.perTier, tier);
      p.dashA = p.face;
      p.spring = p.dash + SPRING;
      p.backX = p.x; p.backY = p.y;
      const shield = p.char === 'knight' && p.guard > 0 ? shieldOf(p) : null;
      // Behind a shield only the front is safe, without one the whole rush. Against zombies a broken one is no better than a whole one.
      if (!shield && (sim.arena || !shieldOf(p))) p.invuln = Math.max(p.invuln, p.dash + 0.08);
      ramThrough(sim, p, p.dash * 820 + 34, tier, power, shield);
    },
    taunt(sim, p, tier, power) {
      const shield = shieldOf(p);
      if (shield) p.guard = sim.arena ? shield.max : Math.min(shield.max, Math.max(0, p.guard) + shield.max * TAUNT.mends);
      if (sim.replica) return;
      sim.zones = sim.zones.filter((z) => z.kind !== 'challenge' || z.owner !== p.id);
      addZone(sim, p, 'challenge', p.x, p.y, power);
      const zone = sim.zones[sim.zones.length - 1]!;
      zone.r = byTier(ZONES.challenge.radius, TAUNT.radiusPerTier, tier);
      zone.life = byTier(ZONES.challenge.life, TAUNT.secondsPerTier, tier);
    },
  },

  wave(_sim, p) {
    p.guard = shieldOf(p)?.max ?? 0;
    p.raise = p.worn = p.spring = p.follow = 0;
    p.beat = [0, 0];
  },

  step(sim, p, input) {
    const shield = shieldOf(p);
    stepRush(sim, p, shield);
    p.worn = Math.max(0, p.worn - TICK);
    if (!shield) { p.raise = 0; return; }
    if (p.guard < 0) {
      p.raise = 0;
      p.guard += TICK;
      if (p.guard < -TICK / 2) return;
      p.guard = shield.max * SHIELD.back;
      if (!sim.replica) sim.events.push({ t: 'block', player: p.id, how: 3 });
      return;
    }
    const held = !!(input.buttons & (shield.slot ? BTN_SECONDARY : BTN_PRIMARY));
    if (held && !thrown(p) && p.guard > 0 && p.vanish <= 0 && p.roll <= 0 && p.ram <= 0) {
      if (p.raise > 0) p.raise = Math.min(9, p.raise + TICK);
      else p.raise = p.raise < SHIELD.retap - SHIELD.pause ? SHIELD.perfect + 2 * TICK : TICK;
      const other = shield.slot ? 0 : 1;
      if (p.weaponCd[other] > 0) p.weaponCd[other] += TICK * (1 - (rules(shield).cadence ?? SHIELD.cadence));
      return;
    }
    if (p.raise > 0) { p.raise = -SHIELD.pause; rules(shield).lowered?.(sim, p, shield); } else p.raise = Math.min(0, p.raise + TICK);
    const refill = p.raise >= -TICK / 2 && p.worn <= 0 ? (shield.max * TICK) / SHIELD.refill : 0;
    p.guard = Math.min(shield.max, p.guard + refill);
  },

  speed(_sim, p) {
    const shield = p.raise > 0 ? shieldOf(p) : null;
    return shield ? shield.def.move : 1;
  },

  hurt(sim, p, damage, fromX, fromY, by) {
    const horde = by < 0 && !sim.arena;
    const rush = bashing(p), shield = rush || p.raise > 0 ? shieldOf(p) : null;
    if (!shield || !inFront(p, fromX, fromY, rush ? BASH.arc : shield.def.arc!)) { if (horde && !rush) scrape(sim, p); return damage; }
    // Zombies bite in every tick: a blocked bite has to wait as long as one that hurts
    if (by < 0) p.invuln = Math.max(p.invuln, 0.38);
    const a = Math.atan2(fromY - p.y, fromX - p.x), biter = by < 0 ? zombieAt(sim, fromX, fromY) : -1;
    const stopped = (how: 0 | 1 | 2, kept: number) => { if (!sim.replica) rules(shield).blocked?.(sim, p, shield, { how, kept, z: biter, by, a }); };
    if (rush) { if (horde) scrape(sim, p); if (p.guard > 0) block(sim, p, shield, 0, 0); return 0; }
    if (p.raise <= SHIELD.perfect + TICK / 2) {
      perfect(sim, p, shield, a, biter, by < 0 && sim.shots.some((s) => Math.abs(s.x - s.vx * 0.1 - fromX) < 0.01 && Math.abs(s.y - s.vy * 0.1 - fromY) < 0.01));
      stopped(1, damage);
      return 0;
    }
    if (horde) p.worn = SHIELD.rest;
    const absorbed = Math.min(damage, p.guard);
    p.guard -= horde ? worn(sim, shield, damage) : damage;
    const broke = p.guard <= 0;
    if (broke) { p.guard = -SHIELD.broken; p.raise = 0; }
    block(sim, p, shield, broke ? 2 : 0, absorbed);
    if (biter >= 0) pushBack(sim, p, shield, biter, a);
    stopped(broke ? 2 : 0, absorbed);
    return 0;
  },

  bot(sim, p, face) {
    const shield = shieldOf(p);
    if (retreats(sim, p)) return BTN_ABILITY1;
    if (shield && rules(shield).advice?.(sim, p, shield) === 'release') return 0;
    if (!shield || p.guard <= 0 || (p.raise <= 0 && p.guard < shield.max * 0.25)) return 0;
    const button = shield.slot ? BTN_SECONDARY : BTN_PRIMARY;
    const covered = (x: number, y: number) => Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), face)) <= shield.def.arc! / 2;
    if (sim.shots.some((s) => hypot(s.x - p.x, s.y - p.y) < 130 && (p.x - s.x) * s.vx + (p.y - s.y) * s.vy > 0 && covered(s.x, s.y))) return button;
    // Between two swings, when something is about to bite or to charge
    const open = p.weaponCd[shield.slot ? 0 : 1] > 0.12 || p.hp < p.stats.maxHp * 0.5;
    let close = false;
    sim.forNear(p.x, p.y, 200, (i, d) => {
      if (close || sim.zstun[i]! > 0 || !covered(sim.zx[i]!, sim.zy[i]!)) return;
      close = sim.zstate[i]! > 0 || (open && d < PLAYER_RADIUS + ZOMBIES[sim.ztype[i]!]!.radius + 26);
    });
    return close ? button : 0;
  },
  stands(sim, p) {
    const shield = p.raise > 0 ? shieldOf(p) : null;
    return !!shield && rules(shield).advice?.(sim, p, shield) === 'stand';
  },
};

/** A computer player leaps back when the rush has ended among too many of them */
function retreats(sim: Sim, p: Player): boolean {
  if (p.spring <= 0 || p.spring > SPRING * 0.8 || p.buttons & BTN_ABILITY1 || !bashRules(p).recast) return false;
  let near = 0;
  sim.forNear(p.x, p.y, 90, () => { near++; });
  return near >= 4;
}

/** The rush has just ended, or it was a while ago */
function stepRush(sim: Sim, p: Player, shield: Shield | null): void {
  if (p.follow > 0) p.follow = Math.max(0, p.follow - TICK);
  if (p.spring <= SPRING) { p.spring = Math.max(0, p.spring - TICK); return; }
  if (p.dash > 0) return;
  p.spring = SPRING;
  const dx = p.x - p.backX, dy = p.y - p.backY, far = hypot(dx, dy), a = far > 8 ? Math.atan2(dy, dx) : p.face;
  const stopped = far < byTier(BASH.seconds, BASH.perTier, p.abilities[0].tier) * 820 * 0.8;
  for (const r of [bashRules(p), shield ? rules(shield) : {}]) r.landed?.(sim, p, a, stopped);
}

/** A hit that the shield has not stopped wears it down as well: lowering it saves nothing */
function scrape(sim: Sim, p: Player): void {
  const shield = shieldOf(p);
  p.worn = SHIELD.rest;
  if (!shield || p.guard < 0) return;
  p.guard -= worn(sim, shield, 0);
  if (p.guard > 0) return;
  p.guard = -SHIELD.broken; p.raise = 0;
  block(sim, p, shield, 2, 0);
}
/** What a hit of a zombie costs a shield */
const worn = (sim: Sim, { max }: Shield, damage: number): number => Math.min(damage + max * SHIELD.wear * phasedIn(SHIELD, sim.wave), max * SHIELD.most);

/** The zombie that stands exactly there, -1 if none does */
function zombieAt(sim: Sim, x: number, y: number): number {
  let found = -1;
  sim.forNear(x, y, 1, (i, d) => { if (d < 0.5) found = i; });
  return found;
}

/** The effect of a block and its numbers. how: 0 = blocked, 1 = perfect, 2 = the shield broke */
function block(sim: Sim, p: Player, shield: Shield, how: 0 | 1 | 2, absorbed: number): void {
  sim.events.push({ t: 'block', player: p.id, how });
  sim.countUse(p, SOURCE[shield.id]);
  parried(sim, p, SOURCE[shield.id], absorbed);
  // For shields "hits" holds the damage that was kept away
  from(p.round, SOURCE[shield.id]).hits += absorbed;
}

/** Costs nothing: acid flies back where it came from, a biter is stunned */
function perfect(sim: Sim, p: Player, shield: Shield, a: number, biter: number, acid: boolean): void {
  block(sim, p, shield, 1, 0);
  if (acid) sim.spawnBullet(p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, a, SHIELD.acidSpeed, 1, sim.damageOf(p, SHIELD.acid * levelPower(shield.id, shield.tier) * gearScale(sim.wave), 'melee'), 80, 1, 0, p.id, false, false, SOURCE[shield.id]);
  if (biter < 0) return;
  sim.zstun[biter] = Math.max(sim.zstun[biter]!, isBoss(sim.ztype[biter]!) ? SHIELD.stun / 3 : SHIELD.stun);
  halt(sim, biter);
  pushBack(sim, p, shield, biter, a);
}

function pushBack(sim: Sim, p: Player, shield: Shield, i: number, a: number): void {
  const knock = shield.def.knock * (1 + p.stats.knock / 100) * (rules(shield).repels?.(p, shield) ?? 1), x = Math.cos(a) * knock, y = Math.sin(a) * knock;
  if (shield.def.spikes) {
    sim.hurtZombie(i, sim.damageOf(p, shield.def.damage * levelPower(shield.id, shield.tier) * gearScale(sim.wave), 'melee'), x, y, p.id, false, false, SOURCE[shield.id]);
    return;
  }
  const push = ZOMBIES[sim.ztype[i]!]!.push;
  sim.zkx[i]! += x * push;
  sim.zky[i]! += y * push;
}

/** Everybody in the way of the rush is hit at once, pushed to the side and stunned */
function ramThrough(sim: Sim, p: Player, reach: number, tier: number, power: number, shield: Shield | null): void {
  const cx = Math.cos(p.face), cy = Math.sin(p.face);
  const dmg = sim.damageOf(p, BASH.damage * power + (shield ? shield.def.damage * levelPower(shield.id, shield.tier) : 0), 'melee');
  const knock = BASH.knock * (1 + p.stats.knock / 100), stun = byTier(BASH.stun, BASH.stunPerTier, tier);
  const inWay = (x: number, y: number, r: number) => {
    const along = (x - p.x) * cx + (y - p.y) * cy, side = Math.abs((x - p.x) * cy - (y - p.y) * cx);
    return along > -10 && along < reach + r && side < BASH.width + r && sim.map.lineOfSight(p.x, p.y, x, y);
  };
  const aside = (x: number, y: number) => p.face + (Math.sign(angleDiff(Math.atan2(y - p.y, x - p.x), p.face)) || 1) * 0.6;
  const hits: number[] = [];
  let strong = false;
  sim.forNear(p.x + (cx * reach) / 2, p.y + (cy * reach) / 2, reach / 2 + BASH.width, (i) => {
    const x = sim.zx[i]!, y = sim.zy[i]!, type = sim.ztype[i]!;
    if (!inWay(x, y, ZOMBIES[type]!.radius)) return;
    if (!sim.replica) {
      sim.zstun[i] = Math.max(sim.zstun[i]!, isBoss(type) ? stun / 3 : type === Z_BRUTE ? stun * 0.7 : stun);
      halt(sim, i);
    }
    hits.push(i);
    strong ||= isBig(type);
    const a = aside(x, y);
    sim.hurtZombie(i, dmg, Math.cos(a) * knock, Math.sin(a) * knock, p.id, false, false, SOURCE.bash);
  });
  for (const o of sim.players) if (o !== p && o.alive && inWay(o.x, o.y, PLAYER_RADIUS)) { strong ||= foes(o, p); sim.strike(o, p.id, dmg, p.x, p.y, { source: SOURCE.bash, knock, stun }); }
  for (const r of [bashRules(p), shield ? rules(shield) : {}]) r.bashed?.(sim, p, hits, dmg, strong);
}
