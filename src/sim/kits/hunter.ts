/** Hunter: see CHARACTERS in content.ts */
import { halt } from '../bosses/digger';
import type { Kit } from './types';
import { byTier, LEAP, DOG, DOG_STATE, DUEL, UNITS, ZOMBIES, Z_BOSS, Z_BROOD, Z_BRUTE, Z_DIGGER, isBig, gearScale, WADE } from '../content';
import { TICK, angleDiff, visible, type Player, type Sim } from '../sim';
import { SOURCE } from '../tally';
import { rulesOf } from '../levels';
import { DOGGY, HEADS, airTime, gather, hamstring, toFetch } from '../levels/hunt';
import { daze, show, splash } from '../levels/toolbox';
import { SLACK, addUnit, addZone, type Unit } from '../units';

export const hunter: Kit = {
  abilities: {
    // Away from where the player is aiming. It only depends on the player, so the prediction agrees.
    leap(sim, p, tier, power) {
      p.dash = airTime(tier);
      p.dashA = p.face + Math.PI;
      p.invuln = Math.max(p.invuln, p.dash + 0.1);
      const zone = addZone(sim, p, 'caltrops', p.x, p.y, power);
      if (zone) zone.r *= byTier(1, LEAP.spread, tier);
    },
    sic(sim, p, _tier, power) {
      if (sim.replica) return;
      const slot = p.abilities.findIndex((a) => a.id === 'sic'), target = aimedAt(sim, p);
      // Nobody there: the dog stays, and the whistle is soon ready again
      if (target === null) { p.abilityCd[slot as 0 | 1] = 0.5; return; }
      let dog = dogOf(sim, p);
      if (!dog) {
        dog = addUnit(sim, p, 'dog', p.x, p.y, power)!;
        dog.hp = dog.max * 0.5;
      }
      dog.power = power;
      dog.aim = target;
      dog.state = DOG_STATE.leap;
      dog.life = DOG.leapMax;
    },
  },
  wave(sim, p) {
    if (sim.replica) return;
    const dog = dogOf(sim, p);
    if (!dog) { addUnit(sim, p, 'dog', p.x - 46, p.y + 30, 1); return; }
    dog.hp = dog.max;
    dog.state = DOG_STATE.run;
    dog.power = 1;
    dog.x = dog.px = p.x - 46;
    dog.y = dog.py = p.y + 30;
  },
  // p.guard: seconds until a dead dog is back
  step(sim, p) {
    if (sim.replica || sim.phase !== 'wave') return;
    if (dogOf(sim, p)) { p.guard = DOG.back; return; }
    p.guard -= TICK;
    if (p.guard <= 0) addUnit(sim, p, 'dog', p.x - 46, p.y + 30, 1);
  },
};

const dogOf = (sim: Sim, p: Player) => sim.units.find((u) => u.owner === p.id && u.kind === 'dog');

/** A zombie by its id, or -(player + 1) for an opponent of the lab */
interface Prey { x: number; y: number; r: number; i: number }
function prey(sim: Sim, aim: number): Prey | null {
  if (aim < 0) {
    const o = sim.players[-aim - 1];
    return o && visible(o) ? { x: o.x, y: o.y, r: 14, i: aim } : null;
  }
  for (let i = 0; i < sim.zn; i++) if (sim.zid[i] === aim && sim.zhp[i]! > 0) return { x: sim.zx[i]!, y: sim.zy[i]!, r: ZOMBIES[sim.ztype[i]!]!.radius, i };
  return null;
}
const opponents = (sim: Sim, p: Player) => sim.players.filter((o) => visible(o) && o.team !== p.team);

/** Whoever is closest to the line of aim, otherwise close to where it points. null: nobody */
function aimedAt(sim: Sim, p: Player): number | null {
  let best = 1e9, found: number | null = null;
  const tx = p.x + Math.cos(p.face) * 220, ty = p.y + Math.sin(p.face) * 220;
  const consider = (x: number, y: number, r: number, id: number) => {
    const d = Math.hypot(x - p.x, y - p.y), off = Math.abs(angleDiff(Math.atan2(y - p.y, x - p.x), p.face));
    if (d > DOG.range || !sim.map.lineOfSight(p.x, p.y, x, y)) return;
    // Along the aim beats everything else. The big ones are easier to mean.
    const near = Math.hypot(x - tx, y - ty);
    const score = off < 0.3 + r / Math.max(60, d) ? off * 400 + d * 0.3 - r * 3 : near < 200 ? 1000 + near : 1e9;
    if (score < best) { best = score; found = id; }
  };
  sim.forNear(p.x, p.y, DOG.range, (i) => consider(sim.zx[i]!, sim.zy[i]!, ZOMBIES[sim.ztype[i]!]!.radius, sim.zid[i]!));
  for (const o of opponents(sim, p)) consider(o.x, o.y, 14, -(o.id + 1));
  return found;
}

function bite(sim: Sim, u: Unit, t: Prey, damage: number, knock: number): void {
  const p = sim.players[u.owner]!, a = Math.atan2(t.y - u.y, t.x - u.x);
  if (t.i < 0) { sim.strike(sim.players[-t.i - 1]!, u.owner, damage * u.power, u.x, u.y, { source: SOURCE.sic, stun: damage === DOG.pounce ? DUEL.pounce / DUEL.stun : 0 }); return; }
  sim.hurtZombie(t.i, sim.damageOf(p, damage * u.power * gearScale(sim.wave), 'other'), Math.cos(a) * knock, Math.sin(a) * knock, u.owner, false, false, SOURCE.sic);
  hamstring(sim, p, t.i);
}

/** Runs towards a place, around obstacles as far as the zombies know the way, and over what is low */
function go(sim: Sim, u: Unit, x: number, y: number, speed: number): void {
  let tx = x, ty = y;
  if (Math.hypot(x - u.x, y - u.y) > 120 && !sim.map.lineOfSight(u.x, u.y, x, y)) { sim.map.steer(u.x, u.y); tx = sim.map.ox; ty = sim.map.oy; }
  const d = Math.hypot(tx - u.x, ty - u.y);
  if (d < 1) return;
  const step = Math.min(d, speed * TICK * (sim.map.wades(u.x, u.y) ? 1 - WADE : 1));
  u.face = Math.atan2(ty - u.y, tx - u.x);
  sim.map.collide(u.x + ((tx - u.x) / d) * step, u.y + ((ty - u.y) / d) * step, UNITS.dog.radius, true);
  u.x = sim.map.ox;
  u.y = sim.map.oy;
}

/** Up to its owner and no further: quicker than they are, it would take a step and wait for one in turn. False: it is there already */
function follow(sim: Sim, u: Unit, p: Player, away: number, heel: number, speed: number): boolean {
  if (away <= heel + SLACK) return false;
  go(sim, u, p.x, p.y, Math.min(speed, (away - heel) / TICK));
  return true;
}

/** A dog that only came for one whistle leaves again */
function done(sim: Sim, u: Unit): void {
  u.state = DOG_STATE.run;
  u.power = 1;
  u.cd = 0.3;
  if (u.kind === 'packdog' || sim.players[u.owner]!.char !== 'hunter') u.hp = 0;
}

function leaping(sim: Sim, u: Unit): void {
  const t = prey(sim, u.aim ?? 0);
  u.life -= TICK;
  if (!t || u.life <= 0) { done(sim, u); return; }
  const d = Math.hypot(t.x - u.x, t.y - u.y), reach = t.r + UNITS.dog.radius;
  u.face = Math.atan2(t.y - u.y, t.x - u.x);
  const step = Math.min(Math.max(0, d - reach), DOG.leapSpeed * TICK);
  sim.map.collide(u.x + Math.cos(u.face) * step, u.y + Math.sin(u.face) * step, UNITS.dog.radius, true);
  u.x = sim.map.ox;
  u.y = sim.map.oy;
  if (d - step > reach + 6) return;
  u.state = DOG_STATE.hold;
  u.life = DOG.hold + DOG.holdPerPower * (u.power - 1);
  u.cd = DOG.biteEvery;
  // The pounce knocks those around it back
  sim.forNear(t.x, t.y, DOG.splashRadius, (i) => {
    if (i === t.i) return;
    bite(sim, u, { x: sim.zx[i]!, y: sim.zy[i]!, r: 14, i }, DOG.splash, 320);
  });
  bite(sim, u, t, DOG.pounce, 0);
}

/** Share of the hold during which this kind cannot move */
const STUN: Partial<Record<number, number>> = { [Z_BRUTE]: DOG.bruteStun, [Z_BOSS]: DOG.bossStun, [Z_BROOD]: DOG.bossStun, [Z_DIGGER]: DOG.bossStun };

/** The other heads of a Cerberus take whoever stands next to the first one, or all bite that one. They breathe fire at a fourth. */
function others(sim: Sim, u: Unit, t: Prey, biting: boolean): boolean {
  const p = sim.players[u.owner]!, more = (rulesOf('sic', p.abilities.find((a) => a.id === 'sic')?.tier ?? 1).heads ?? 1) - 1;
  if (more < 1 || u.kind !== 'dog') return false;
  const near: { i: number; d: number }[] = [];
  if (t.i >= 0) sim.forNear(u.x, u.y, HEADS.r, (i, d) => { if (i !== t.i && sim.zhp[i]! > 0 && sim.zrise[i]! <= 0) near.push({ i, d }); });
  near.sort((a, b) => a.d - b.d);
  for (let n = 0; n < more; n++) {
    const i = near[n]?.i;
    if (i !== undefined && !isBig(sim.ztype[i]!)) daze(sim, i, 0.1);
    if (biting) bite(sim, u, i === undefined ? t : { x: sim.zx[i]!, y: sim.zy[i]!, r: 14, i }, DOG.bite * HEADS.share, 0);
  }
  const { range, half, damage, burn, most } = HEADS.breath, at = near[more];
  if (!biting || !at) return true;
  const a = Math.atan2(sim.zy[at.i]! - u.y, sim.zx[at.i]! - u.x), strength = u.power * gearScale(sim.wave);
  show(sim, 'sic', 5, DOGGY.breath, { x: u.x, y: u.y, a, player: u.owner });
  splash(sim, { of: 'sic', by: u.owner, x: u.x, y: u.y, r: range, cone: [a, half], most, flame: true, dmg: sim.damageOf(p, damage * strength, 'other'), burn: [burn[0], sim.damageOf(p, burn[1] * strength, 'other')] });
  return true;
}

function holding(sim: Sim, u: Unit): void {
  const t = prey(sim, u.aim ?? 0);
  u.life -= TICK;
  if (!t || u.life <= 0) { done(sim, u); return; }
  u.face = Math.atan2(t.y - u.y, t.x - u.x);
  u.x = t.x - Math.cos(u.face) * (t.r + 4);
  u.y = t.y - Math.sin(u.face) * (t.r + 4);
  u.hp = Math.min(u.max, u.hp + u.max * DOG.grit * TICK);
  const total = DOG.hold + DOG.holdPerPower * (u.power - 1);
  if (t.i < 0 && total - u.life > DUEL.hold) { done(sim, u); return; }
  if (t.i >= 0 && total - u.life < total * (STUN[sim.ztype[t.i]!] ?? 1)) {
    sim.zstun[t.i] = Math.max(sim.zstun[t.i]!, 0.1);
    halt(sim, t.i);
  }
  const three = others(sim, u, t, u.cd <= 0);
  if (u.cd > 0) return;
  u.cd = DOG.biteEvery;
  bite(sim, u, t, DOG.bite * (three ? HEADS.first : 1), 0);
}

/** Closest zombie to the dog among those close to its owner */
function quarry(sim: Sim, u: Unit, p: Player): Prey | null {
  let best = 1e9, found: Prey | null = null;
  const consider = (x: number, y: number, r: number, i: number) => {
    const d = Math.hypot(x - u.x, y - u.y);
    if (d < best && sim.map.lineOfSight(u.x, u.y, x, y)) { best = d; found = { x, y, r, i }; }
  };
  sim.forNear(p.x, p.y, DOG.guard, (i) => { if (sim.zrise[i]! <= 0) consider(sim.zx[i]!, sim.zy[i]!, ZOMBIES[sim.ztype[i]!]!.radius, i); });
  for (const o of opponents(sim, p)) if (Math.hypot(o.x - p.x, o.y - p.y) <= DOG.guard) consider(o.x, o.y, 14, -(o.id + 1));
  return found;
}

/** Every tick for every dog, see units.ts */
export function actDog(sim: Sim, u: Unit): void {
  if (u.hp <= 0) return; // dead is dead, no nursing back
  gather(sim, sim.players[u.owner]!, u.x, u.y);
  if (u.state === DOG_STATE.leap) { leaping(sim, u); return; }
  if (u.state === DOG_STATE.hold) { holding(sim, u); return; }
  const p = sim.players[u.owner]!, d = UNITS.dog, away = Math.hypot(p.x - u.x, p.y - u.y);
  if (away > 700) { u.x = u.px = p.x; u.y = u.py = p.y; }
  if (u.hp < u.max * DOG.hurt) u.state = DOG_STATE.hurt;
  if (u.state === DOG_STATE.hurt) {
    follow(sim, u, p, away, DOG.heel * 0.6, d.speed);
    u.hp = Math.min(u.max, u.hp + u.max * DOG.nurse * TICK);
    if (u.hp >= u.max * DOG.healed) u.state = DOG_STATE.run;
    return;
  }
  // The open mouth of a bite shows for a moment
  if (u.state === DOG_STATE.bite && (u.life -= TICK) <= 0) u.state = DOG_STATE.run;
  const t = quarry(sim, u, p);
  if (!t) {
    u.hp = Math.min(u.max, u.hp + u.max * DOG.rest * TICK);
    const coin = toFetch(sim, p, u.x, u.y);
    if (coin) { u.state = DOG_STATE.run; go(sim, u, coin.x, coin.y, d.speed); return; }
    // Never underneath its owner
    if (away < 30) { go(sim, u, u.x * 2 - p.x + 0.5, u.y * 2 - p.y + 0.5, d.speed * 0.5); u.state = DOG_STATE.run; return; }
    if (follow(sim, u, p, away, DOG.heel, away > 140 ? d.speed : d.speed * 0.8)) { u.state = DOG_STATE.run; return; }
    u.state = p.moving ? DOG_STATE.run : DOG_STATE.sit;
    return;
  }
  if (u.state === DOG_STATE.sit) u.state = DOG_STATE.run;
  const gap = Math.hypot(t.x - u.x, t.y - u.y), reach = d.radius + t.r;
  if (gap > reach + SLACK) go(sim, u, t.x, t.y, Math.min(d.speed, (gap - reach) / TICK));
  else u.face = Math.atan2(t.y - u.y, t.x - u.x);
  if (u.cd > 0 || gap > reach + 8) return;
  u.cd = d.cooldown;
  u.state = DOG_STATE.bite;
  u.life = 0.15;
  bite(sim, u, t, d.damage, 60);
}
