import { ARENA, CHARACTERS, byTier, MEDKIT_HEAL, lifelineHealth, medkitShare, PACK, raiseMost, rescuer, rushRadius, shockOf,
  BLINK, DOG, BOT_LEVELS, BOT_SKILLS, BOT_SWAP, FEEDS, ZONES, RAM, RING, SWING, swingSeconds, REVIVE, ROLL, rollTumble, THROW, WEAPONS, ZOMBIES, Z_BLOATER, Z_BROOD, Z_DIGGER, Z_EGG, Z_RUNNER, BROOD, GRAVE, isBig, isBoss, capacity, throwDistance, throwStrength, weapon, weaponAt, weaponOf, levelPower,
  type AbilityId, type BotLimits, type CharacterDef, type ItemId, type WeaponDef, type WeaponId,
  BURN, BURNS, classOf, item, fits, GENERATOR, SUPPLY,
} from './content';
import { drawNext } from './forms';
import { ablaze, burning, helps, isFiery } from './benefit';
import { rungOf, tierIn } from './rung';
import type { CrateKind, Find } from './crates';
import { towerOf } from './generator';
import { beyondRing, ringRadius } from './arena';
import { foes } from './duel';
import { PLACES, canLevel, gearAt, levelPrice, type Arm, type Place } from './learning';
import { isOdd } from './omens';
import { KITS } from './kits';
import { planHop, underfoot } from './kits/builder';
import { isTool, toolReady, toolSlot } from './tools';
import { isClone } from './kits/ninja';
import { SLING, holdsOn, inRing, poles } from './kits/livewire';
import { fallen, dares } from './kits/medic';
import { rising } from './corpses';
import { MOODS, furious, landing as comesDown } from './bosses/brood';
import { DIGS, buried, stuck } from './bosses/digger';
import { isLooter } from './looter';
import { COLS, ROWS, WORLD_H, WORLD_W } from './map';
import { Rng } from './rng';
import { canJumpAgain } from './levels/support';
import { risky, trainAt } from './fields/trains';
import { nextPin } from './levels/hunt';
import { limbs } from './levels/undead';
import { opens, reaches } from './units';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, PLAYER_RADIUS, TICK, abilityWait, akimbo, angleDiff, reloadOf, visible, type Offer, type Player, type PlayerInput, type Sim } from './sim';

/** Simple computer player for tests and balancing. Nobody should have to look at it: it can only shoot where it walks, so it turns around several times a second. */
export function botInput(sim: Sim, pid: number): PlayerInput {
  const p = sim.players[pid]!;
  if (!p.alive) return { mx: 0, my: 0, buttons: 0 };
  let near = 1e9, nx = 0, ny = 0, fx = 0, fy = 0, crowd = 0;
  for (let i = 0; i < sim.zn; i++) {
    if (isLooter(sim, i)) continue;
    const dx = sim.zx[i]! - p.x, dy = sim.zy[i]! - p.y, d = Math.hypot(dx, dy) || 1;
    if (sim.zrise[i]! <= 0 && d < near) { near = d; nx = dx / d; ny = dy / d; }
    if (d < 230) { const w = (230 - d) / 230; fx -= (dx / d) * w * w; fy -= (dy / d) * w * w; if (d < 130) crowd++; }
  }
  for (const s of sim.shots) {
    const dx = s.x - p.x, dy = s.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d < 120) { fx += (-s.vy / 255) * 0.8; fy += (s.vx / 255) * 0.8; }
  }
  // Away from the walls, back to the middle
  fx += ((WORLD_W / 2 - p.x) / WORLD_W) * 0.9;
  fy += ((WORLD_H / 2 - p.y) / WORLD_H) * 0.9;

  // Nobody close: there may be something to fetch. Walking there with the finger on the trigger also opens it.
  const loot = near > 240 ? booty(sim, p) : null, watch = loot ? null : post(sim, p, near);

  let buttons = 0;
  const ranged = p.weapons.findIndex((w) => weapon(w.id).kind === 'ranged'), melee = p.weapons.findIndex((w) => weapon(w.id).kind === 'melee');
  const size = ranged >= 0 ? supplyOf(p, ranged as 0 | 1) : 0, left = p.ammo[ranged] ?? 0, empty = size > 0 && left <= 0;
  // Up close the melee weapon, also a little earlier when the gun is empty
  const slot = melee >= 0 && near < (empty ? 90 : 75) ? melee : ranged >= 0 ? ranged : melee;
  const trigger = slot === 1 ? BTN_SECONDARY : BTN_PRIMARY;
  const refill = (): number => {
    const press = sim.tick % 6 === 0 ? BTN_RELOAD : 0;
    // Two guns: one button reloads whatever is not full
    if (akimbo(p) && ([0, 1] as const).some((n) => p.ammo[n] < supplyOf(p, n))) return press;
    // An empty gun only has to be taken into the hand
    if (empty && p.active !== ranged) return trigger;
    return p.active === ranged && left < size ? press : 0;
  };
  // Moving direction is shooting direction: alternate between dodging and turning around
  // While the gun is being reloaded, keep walking away instead of turning back towards the enemies
  const flee = (near < 170 && sim.tick % 36 < 22) || (near < 200 && slot === ranged && (empty || p.reload > 0));
  // Running away with a melee weapon: a swing would hit nobody, only slow down
  const swing = flee && slot === melee ? 0 : trigger;
  // Nobody around: reload
  buttons |= near < 480 || (loot && Math.hypot(loot.x - p.x, loot.y - p.y) < 260) ? (akimbo(p) ? BTN_PRIMARY | BTN_SECONDARY : swing) : refill();
  // Single rounds: enemies are coming, let go once so that the next pull fires what is already in
  const feed = weapon(p.weapons[p.active].id).feed;
  if (near < 200 && p.reload > 0 && p.ammo[p.active] > 0 && feed && FEEDS[feed].single) buttons &= ~(p.buttons & trigger);
  const go = loot && !flee ? { x: loot.x - p.x, y: loot.y - p.y } : watch?.pull === POST.pull ? stayAt(watch, p) : flee || near > 1e8 ? { x: fx, y: fy } : { x: nx, y: ny }, { x: mx, y: my } = go;
  // A bow shoots on release
  if (drawnEnough(p, slot === 1 ? 1 : 0, near)) buttons &= ~trigger;
  if (sim.tick % 6 === 0) {
    p.abilities.forEach((_, i) => {
      // The utility gets away, the special is for crowds
      const escape = !i;
      // Pressing again would end being invisible
      if (escape && p.vanish > 0) return;
      if ((escape && flee && near < 60) || (!escape && !flee && crowd >= 3)) buttons |= i ? BTN_ABILITY2 : BTN_ABILITY1;
    });
  }
  if (sim.tick % 12 === 0) buttons |= toolKey({ sim, p, crowd, target: null });
  if (holdsOn(p)) buttons |= BTN_ABILITY1;
  const l = Math.hypot(mx, my) || 1;
  return { mx: mx / l, my: my / l, buttons };
}

/** Below this share of the health a bot buys first aid. For whom it does little, only in need: otherwise all the money goes there. */
const medkitBelow = (p: Player, usual: number) => (medkitShare(p.char) < MEDKIT_HEAL / 2 ? usual / 2 : usual);

/** Computer players take one of two forms by chance */
const raiseIt = (sim: Sim, pid: number, at: Place): boolean => sim.levelUp(pid, at, at < 2 ? drawNext(sim.players[pid]!.weapons[at as 0 | 1], sim.rng) : undefined);
export function botShop(sim: Sim, pid: number): void {
  const p = sim.players[pid]!;
  // One level of an ability or of the tool, so that something is left for everything else. The others have to wait until nothing else is wanted.
  const skill = () => cheapest(sim, p, PLACES.filter((n) => n > 1 || isTool(p, n as 0 | 1)));
  const armed = () => cheapest(sim, p, ([0, 1] as const).filter((n) => !isTool(p, n) && !idle(p, n)));
  let trained = false;
  for (let guard = 0; guard < 40; guard++) {
    if (p.hp < p.stats.maxHp * medkitBelow(p, 0.7) && sim.heal(pid)) continue;
    const first = trained ? undefined : skill();
    trained = true;
    const wanted = (o: Offer) => !o.sold && helps(p, o) && !refuses(o) && o.price <= p.money && (o.kind !== 'weapon' || better(p, o));
    const arm = p.offers.findIndex((o) => o.kind === 'weapon' && wanted(o)), other = p.offers.findIndex(wanted), own = armed();
    if (first !== undefined && raiseIt(sim, pid, first)) continue;
    // A better weapon comes before a level of the one it takes the place of
    if (arm >= 0 && sim.buy(pid, arm, replaced(p, p.offers[arm]!.id as WeaponId))) continue;
    if (own !== undefined && raiseIt(sim, pid, own)) continue;
    if (other >= 0 && sim.buy(pid, other)) continue;
    const more = skill();
    if (more !== undefined && raiseIt(sim, pid, more)) continue;
    if (p.money > sim.rerollPrice(p) * 6 && sim.reroll(pid)) continue;
    break;
  }
  sim.setReady(pid, true);
}
/** The cheapest level among these that can be bought right now */
function cheapest(sim: Sim, p: Player, places: readonly Place[]): Place | undefined {
  const price = (n: Place) => levelPrice(sim, gearAt(p, n));
  return places.filter((n) => canLevel(sim, p, n)).sort((a, b) => price(a) - price(b))[0];
}

// ── Computer players with skill levels ─────────────────────────────
// They play under human limits (BOT_SKILLS): they decide a few times per second, react late, turn at a limited
// speed and miss. They only read the simulation and have their own random numbers, never sim.rng.

export type BotSkill = keyof typeof BOT_SKILLS;

/** A computer player. Better behaviour plugs in by implementing this and handing a factory to Bots. */
export interface Bot {
  /** Call once per simulation step */
  input(sim: Sim): PlayerInput;
  /** Buys and gets ready */
  shop(sim: Sim): void;
  /** Everything it has in mind, to go on somewhere else exactly like here. Without it a bot begins anew there. */
  mind?: Mind;
}
/** Numbers and plain objects only. Checked by loadMinds() in save.ts */
export interface Mind {
  rng: number;
  next: number;
  queue: Plan[];
  plan: Plan | null;
  heading: Point;
  throwUntil: number;
  clue: (Point & { until: number }) | null;
  side: { sign: number; until: number };
  felt: number;
}
/** By player id, only those that have thought already */
export type Minds = [pid: number, mind: Mind][];
export type BotFactory = (pid: number, skill: BotSkill, seed: number) => Bot;

export const createBot: BotFactory = (pid, skill, seed) => new SkillBot(pid, skill, new Rng(seed ^ Math.imul(pid + 1, 0x9e3779b1)));

/** The computer players of one run, created as they are needed. */
export class Bots {
  private readonly all = new Map<number, { skill: BotSkill; bot: Bot }>();
  constructor(private readonly seed: number, private readonly make: BotFactory = createBot) {}

  private of(sim: Sim, pid: number): Bot {
    const skill = sim.players[pid]!.cpu ?? 'normal';
    let known = this.all.get(pid);
    if (known?.skill !== skill) this.all.set(pid, (known = { skill, bot: this.make(pid, skill, this.seed) }));
    return known.bot;
  }
  /** Parts of it still point into the running bots, so turn it into JSON right away */
  get minds(): Minds { return [...this.all].flatMap(([pid, { bot: { mind } }]): Minds => (mind ? [[pid, mind]] : [])); }
  remember(sim: Sim, minds: Minds): this {
    for (const [pid, mind] of minds) this.of(sim, pid).mind = mind;
    return this;
  }
  /** Plays for somebody who is no computer player: people who are away */
  play(sim: Sim, pid: number): PlayerInput { return this.of(sim, pid).input(sim); }
  /** They are back. What it had in mind is old by the time they leave again. */
  forget(pid: number): void { this.all.delete(pid); }
  /** Fills in the inputs of all computer players */
  drive(sim: Sim, inputs: PlayerInput[]): PlayerInput[] {
    // The switch of the lab that freezes enemies stops them too
    for (const p of sim.players) if (p.cpu && !p.gone) inputs[p.id] = sim.lab?.frozen ? { mx: 0, my: 0, buttons: 0 } : this.of(sim, p.id).input(sim);
    return inputs;
  }
  shop(sim: Sim): void {
    for (const p of sim.players) if (sim.phase === 'shop' && p.cpu && !p.gone && !p.ready) this.of(sim, p.id).shop(sim);
  }
}

/** Something to shoot at: a zombie, or a player of the other team */
export interface Enemy {
  x: number; y: number;
  vx: number; vy: number;
  r: number;
  /** Distance to the bot */
  d: number;
  type: number;
  /** Winding up or charging towards this direction */
  charge: number | null;
  player: boolean;
  /** Nobody is there, it is only a place to go to */
  way?: boolean;
  /** That step is around something low, towards somebody in sight */
  prey?: boolean;
  /** A zombie on its way to this bot */
  comes?: boolean;
  /** Something is about to happen this far around it */
  blast?: number;
  /** Only in this direction */
  swings?: number;
  /** The Gravedigger in its hole: the moment to hit it */
  stuck?: boolean;
}

/** What the bot has decided, carried out after its reaction time */
export interface Plan {
  at: number;
  /** When the target was seen */
  seen: number;
  mx: number;
  my: number;
  target: Enemy | null;
  error: number;
  slot: 0 | 1;
  /** Ability buttons to press once */
  press: number;
  /** Decided while invisible, when the utility key means showing up again */
  hidden: boolean;
}

interface Scene {
  sim: Sim;
  p: Player;
  /** The weapon at hand */
  slot: 0 | 1;
  target: Enemy | null;
  /** Distance to the nearest enemy */
  near: number;
  /** Enemies within 170, 300 and around the target */
  crowd: number;
  around: number;
  cluster: number;
  /** Something is about to hit */
  danger: boolean;
  boss: boolean;
  /** Share of the health that is left */
  health: number;
  /** The gun cannot shoot right now */
  dry: boolean;
}

/** Drawn as far as it is worth: all the way, with somebody close only a little */
const drawnEnough = (p: Player, slot: 0 | 1, dist: number) => !!weapon(p.weapons[slot].id).draw && p.active === slot && p.charge >= (dist < 110 ? 0.3 : 1);

/** Around a pole for so long that going on to the next one makes sense */
const swung = (p: Player) => p.sling === SLING.round && p.slingT < swingSeconds(p.abilities[0].tier) - 0.6;

/** When tapping a tool makes sense, once it is ready. Holding one is up to Kit.bot, like everything else that is held. */
const TOOLS: Partial<Record<WeaponId, (s: Pick<Scene, 'sim' | 'p' | 'crowd' | 'target'>) => boolean>> = {
  // Where it will be walked over, under a bot that is being followed, and where no good one lies already.
  // With a full supply already when somebody comes, because no further one is made until then.
  trap(s) {
    const old = underfoot(s.sim, s.p), foe = s.target;
    if (old && old.life > ZONES.spikes.life * 0.4) return false;
    if (!s.sim.arena && foe && foe.d < 330 && s.p.ammo[toolSlot(s.p)!] >= capacity('trap')) return true;
    return s.crowd >= 2 || (!!foe && foe.d < 200 && (foe.player || isBig(foe.type)));
  },
  // Often: as soon as the bolt has a few to jump to, or somebody gets too close. Reviving is up to Kit.bot.
  defib({ sim, p, crowd, target }) {
    const { reach } = shockOf(rescuer(p));
    if (target?.player) {
      // A stun is wasted on somebody who has just had one
      const o = sim.players.find((q) => q.x === target.x && q.y === target.y);
      return target.d < reach && (!o || (o.invuln <= 0 && o.stun >= 0));
    }
    if (crowd >= 2 || (!!target && target.d < reach && (isBig(target.type)))) return true;
    let n = 0;
    sim.forNear(p.x, p.y, reach, () => { n++; });
    return n >= 3;
  },
};
/** The button of the own tool if it should be used now, otherwise 0 */
function toolKey(s: Parameters<NonNullable<(typeof TOOLS)[WeaponId]>>[0]): number {
  const slot = toolSlot(s.p);
  if (slot === undefined || !toolReady(s.p, slot) || !TOOLS[s.p.weapons[slot].id]?.(s)) return 0;
  return slot ? BTN_SECONDARY : BTN_PRIMARY;
}
/** Own walls and building sites around a place */
const built = ({ sim, p }: Scene, r: number) => sim.units.filter((u) => u.owner === p.id && (u.kind === 'wall' || u.kind === 'site') && Math.hypot(u.x - p.x, u.y - p.y) < r);

const escape = (s: Scene) => s.danger || s.near < 45;
/** Enough going on for adrenaline: around the medic, or around a friend it would reach */
function heated({ sim, p, crowd, around, boss, near, danger, health }: Scene): boolean {
  if (around >= 7 || crowd >= 4 || (boss && near < 400) || (danger && crowd >= 3)) return true;
  // From level IV on it is a second life for whoever is about to need one
  const { tier } = p.abilities[1], life = lifelineHealth(tier) > 0;
  if (life && health < 0.35 && crowd >= 1) return true;
  return mates(sim, p).some((o) => {
    if (Math.hypot(o.x - p.x, o.y - p.y) > rushRadius(tier) || o.rush !== 0) return false;
    let n = 0;
    sim.forNear(o.x, o.y, 170, () => { n++; });
    return n >= 4 || (life && n >= 1 && o.hp < o.stats.maxHp * 0.35);
  });
}
/** Flame Tower, the only one that is worth nothing at a distance */
const flames = (s: Scene) => s.p.abilities[1].tier === 2;
/** When a bot thinks an ability is worth it */
const USE: Record<AbilityId, (s: Scene) => boolean> = {
  dash: escape,
  // It is ready again soon, and it takes a moment until the feet are off the ground: before they are here
  roll: (s) => s.danger || s.near < 85 || s.crowd >= 4,
  blink: (s) => escape(s) || s.crowd >= 5 || (s.crowd >= 3 && (s.dry || s.health < 0.5)),
  // It throws them off, and stays where the next ones come through
  springplate: (s) => escape(s) || s.crowd >= 4 || (s.crowd >= 2 && (s.dry || s.health < 0.5)),
  // Out of a ring, or while a storm keeps the gunner where they are
  bullettime: (s) => s.danger || s.crowd >= 4 || (s.p.storm > 1 && s.crowd >= 2) || (s.crowd >= 2 && (s.dry || s.near < 45 || s.health < 0.5)),
  vanish: (s) => s.danger || s.crowd >= 5 || (s.crowd >= 2 && (s.near < 45 || s.dry || s.health < 0.5)),
  ram: (s) => escape(s) || s.crowd >= 3,
  // They spread, so only up close several of them hit. Best together with the bonus of an ambush.
  knives: (s) => !!s.target && s.target.d < 230 && (s.cluster >= 3 || s.crowd >= 3 || isBig(s.target.type) || s.target.player || (s.p.ambush > 0 && s.cluster >= 2)),
  grenade: (s) => !!s.target && s.target.d > 90 && s.target.d < throwDistance(1) + 60 && (s.cluster >= 4 || isBoss(s.target.type) || s.target.player) && !friendNear(s.sim, s.p, s.target.x, s.target.y, 170),
  shockwave: (s) => s.crowd >= 4 || (s.crowd >= 2 && s.p.hp < s.p.stats.maxHp * 0.4),
  mine: (s) => s.crowd >= 3,
  rage: (s) => s.around >= 7 || (s.boss && s.near < 400),
  // Stands still and fires all around: when they come from everywhere
  storm: (s) => s.around >= 8 || s.crowd >= 4 || (s.boss && s.near < 300),
  // The one with the flames reaches nobody who is not close already
  turret: (s) => (flames(s) ? s.crowd >= 3 || (s.boss && s.near < 200) : s.around >= 5 || s.boss),
  // It goes where the bot looks: into whoever stands in front
  bash: (s) => !!s.target && s.target.d < 150 && (s.crowd >= 2 || s.danger || isBig(s.target.type) || s.target.player),
  // Before they are here, because it takes a while. Never more than a few around, so that there is always a way out.
  wall: (s) => !s.boss && s.near > 90 && s.around >= 2 && built(s, 1e9).every((u) => u.kind === 'wall') && built(s, 140).length < 3,
  hop: (s) => escape(s) || s.crowd >= 4 || (s.crowd >= 2 && s.health < 0.5),
  wraith: escape,
  // It jumps away from where the bot aims, so there has to be somebody in front
  leap: (s) => escape(s) && !!s.target && s.target.d < 130,
  firedash: (s) => escape(s) || s.crowd >= 4,
  bats: escape,
  // Also to get zombies off a friend, or to get the shield back
  taunt: (s) => s.around >= 5 || (s.around >= 3 && s.p.guard < 10) || mates(s.sim, s.p).some((o) => {
    if (Math.hypot(o.x - s.p.x, o.y - s.p.y) > 320) return false;
    let n = 0;
    s.sim.forNear(o.x, o.y, 90, () => n++);
    return n >= 3;
  }),
  clone: (s) => s.crowd >= 3 || (s.danger && s.crowd >= 1),
  // Worth it with enough of the dead around, earlier when it gets tight
  raise: (s) => { const n = rising(s.sim, s.p).length; return n > 0 && s.around >= 2 && (n >= Math.min(4, raiseMost(s.p.abilities[1].tier)) || s.crowd >= 3 || s.boss || s.health < 0.5); },
  sic: (s) => !!s.target && s.target.d < DOG.range - 40,
  inferno: (s) => s.crowd >= 3 || (s.boss && s.near < 200),
  // It costs health: worth it with a crowd, earlier when the health is missing
  bloodnova: (s) => s.crowd >= 4 || (s.crowd >= 3 && s.health < 0.65),
  // It costs nothing and is ready again soon, so not only in need
  medpack: (s) => s.health < PACK.worth || mates(s.sim, s.p).some((o) => o.hp < o.stats.maxHp * PACK.worth && Math.hypot(o.x - s.p.x, o.y - s.p.y) < 160),
  adrenaline: heated,
  // Out of a crowd and into a ring, with somebody there to hit from it
  swing: (s) => escape(s) || s.crowd >= 2 || (!!s.target && s.target.d < 330 && s.p.hum <= 0),
  // Where the fight is, and far enough from the last one that there is a way between them
  pylon: (s) => (s.around >= 2 || s.boss || (!!s.target && s.target.player && s.target.d < 400)) && !poles(s.sim, s.p.team).some((u) => Math.hypot(u.x - s.p.x, u.y - s.p.y) < RING.radius * 1.3),
};

/** Too far away for the weapon at hand, but a dash would get there */
const closing = (s: Scene) => { const w = s.p.weapons[s.slot]; return s.target!.d < 360 && s.target!.d > 90 && s.target!.d > weapon(w.id).range! + 25; };
const facing = (reach: number) => (s: Scene) => s.target!.d < reach;
/** The same against a single player in the arena, where there never is a crowd. The others stay as they are. */
const DUELS: Partial<Record<AbilityId, (s: Scene) => boolean>> = {
  dash: (s) => (s.danger && s.health < 0.8) || closing(s) || s.p.burn > 0.5,
  roll: (s) => s.danger || s.p.burn > 0.5,
  // Mostly to load the guns
  bullettime: (s) => (s.dry && s.p.stats.endless <= 0) || (s.danger && s.target!.d < 170),
  blink: (s) => s.danger && (s.health < 0.6 || s.dry),
  springplate: (s) => s.target!.d < 110 || (s.danger && s.health < 0.5),
  vanish: (s) => s.target!.d < 420 && (s.danger || s.target!.d > 130),
  ram: facing(210),
  shockwave: facing(140),
  storm: facing(270),
  turret: (s) => s.target!.d < (flames(s) ? 190 : 420),
  wall: (s) => s.danger && s.health < 0.7 && s.target!.d > 160,
  wraith: (s) => s.danger && s.health < 0.55,
  leap: (s) => s.danger && s.target!.d < 170,
  firedash: closing,
  bats: (s) => (s.danger && s.health < 0.4) || closing(s),
  taunt: facing(280),
  clone: facing(260),
  hop: (s) => s.danger && (s.health < 0.7 || s.target!.d < 90),
  raise: (s) => s.target!.d < 380 && rising(s.sim, s.p).length > 0,
  inferno: facing(190),
  bloodnova: (s) => s.target!.d < 150 && s.health < 0.9,
  // As soon as the shooting begins
  adrenaline: facing(330),
};

/** Abilities whose key also does something while they recharge: when a bot thinks that is worth it */
const RECAST: Partial<Record<AbilityId, (s: Scene) => boolean>> = {
  // Swap places with the clone to get out of a bite, if there is less going on over there
  clone: (s) => {
    const u = s.sim.units.find((o) => o.owner === s.p.id && o.kind === 'decoy');
    if (!u || (!s.danger && s.near >= 40)) return false;
    let there = 0;
    s.sim.forNear(u.x, u.y, 90, () => { there++; });
    return there === 0;
  },
  // The second half of the way in another direction, if there are still some over there. Where to is up to WAYS.
  ram: (s) => s.p.ram > 0 && s.p.ram < 0.3 && s.crowd >= 2,
  // Out of the air once more, if it is as bad further on
  hop: (s) => canJumpAgain(s.p) && s.p.form < 0.15 && s.crowd >= 2,
  // On to the next one, as long as there is health for it
  roll: (s) => !!nextPin(s.p) && (s.health > 0.6 || s.danger),
  // The second one after the first
  grenade: (s) => s.p.after[s.p.abilities[0].id === 'grenade' ? 0 : 1] > 0.05,
  // On to the next pole when this one is nearly over, or when there are too many around it: that lets go, and in the air it presses again
  swing: (s) => swung(s.p) && !!s.p.markX && (s.p.slingT < 0.7 || s.danger || s.near < 40) && s.around > 0,
  raise: (s) => limbs(s.sim, s.p).length > 0 && (s.crowd >= 2 || s.around >= 4 || s.boss),
};
/** How crowded a place is: 0 = nobody within reach */
const pressure = (seen: readonly Enemy[], x: number, y: number) => seen.reduce((sum, e) => sum + Math.max(0, 1 - Math.max(0, Math.hypot(e.x - x, e.y - y) - e.r) / 220) ** 2, 0);
/** The same for the end of a leap: a place at the border is a trap */
const landing = (seen: readonly Enemy[], x: number, y: number) => pressure(seen, x, y) + (Math.min(x, y, WORLD_W - x, WORLD_H - y) < 130 ? 1 : 0);

/** The direction with the lowest cost, null if none is worth it */
function bestWay(rng: Rng, noise: number, limit: number, cost: (dx: number, dy: number) => number): Way | null {
  let best = limit, way: Way | null = null;
  for (let k = 0; k < 16; k++) {
    const x = Math.cos((k / 16) * Math.PI * 2), y = Math.sin((k / 16) * Math.PI * 2), c = cost(x, y) + rng.next() * noise;
    if (c < best) { best = c; way = { x, y }; }
  }
  return way;
}
type Way = { x: number; y: number };
/** Utilities follow the feet. For these the way of an ordinary step is not good enough, so the bot looks for a better one. */
const WAYS: Partial<Record<AbilityId, (sim: Sim, p: Player, seen: readonly Enemy[], rng: Rng, noise: number) => Way | null>> = {
  // To the emptiest place, and only if that is much better than here
  blink(sim, p, seen, rng, noise) {
    const far = byTier(BLINK.distance, BLINK.perTier, p.abilities[0].tier);
    return bestWay(rng, noise, pressure(seen, p.x, p.y) * 0.6, (dx, dy) => {
      let d = far;
      while (d > 0 && sim.map.isSolid(p.x + dx * d, p.y + dy * d)) d -= 10;
      return landing(seen, p.x + dx * d, p.y + dy * d);
    });
  },
  // Always to the emptiest place at its end, an ordinary step would often lead from one crowd into the next
  roll(sim, p, seen, rng, noise) {
    const far = ROLL.speed * rollTumble(p.abilities[0].tier);
    return bestWay(rng, noise, 1e9, (dx, dy) => {
      let d = 0;
      while (d < far && !sim.map.stops(p.x + dx * (d + 20), p.y + dy * (d + 20))) d += 20;
      return landing(seen, p.x + dx * d, p.y + dy * d) + (1 - Math.min(1, d / far)) * 3;
    });
  },
  // To the pole with the most room around its ring, among those the wire can take from here
  swing(sim, p, seen, rng, noise) {
    let best = 1e9, way: Way | null = null;
    for (const u of poles(sim, p.team)) {
      const d = Math.hypot(u.x - p.x, u.y - p.y), x = (u.x - p.x) / (d || 1), y = (u.y - p.y) / (d || 1);
      const span = p.sling ? Math.hypot(u.x - p.hubX, u.y - p.hubY) : d;
      if (span > SWING.reach || span < 1) continue;
      const c = pressure(seen, u.x - x * RING.radius, u.y - y * RING.radius) + pressure(seen, u.x, u.y) * 0.3 + rng.next() * noise;
      if (c < best) { best = c; way = { x, y }; }
    }
    // None there: they set one themselves, and the swing goes on in the direction of their feet
    return way ?? (p.sling ? null : bestWay(rng, noise, 1e9, (dx, dy) => landing(seen, p.x + dx * RING.radius * 1.5, p.y + dy * RING.radius * 1.5)));
  },
  // To the emptiest place it reaches. Whoever stays behind a wall has to go around it and counts for less.
  hop(sim, p, seen, rng, noise) {
    return bestWay(rng, noise, pressure(seen, p.x, p.y) * 0.8, (dx, dy) => {
      const to = planHop(sim, p, Math.atan2(dy, dx));
      if (!to) return 1e9;
      const free = seen.filter((e) => !sim.map.walled(to.x, to.y, e.x, e.y));
      return landing(free, to.x, to.y) + (pressure(seen, to.x, to.y) - pressure(free, to.x, to.y)) * 0.4;
    });
  },
  // Out of the crowd, over as many as possible
  ram(sim, p, seen, rng, noise) {
    const far = RAM.speed * byTier(RAM.seconds, RAM.perTier, p.abilities[0].tier);
    return bestWay(rng, noise, 1e9, (dx, dy) => {
      let d = 0;
      while (d < far && !sim.map.isSolid(p.x + dx * (d + 20), p.y + dy * (d + 20))) d += 20;
      const hits = seen.filter((e) => {
        const along = (e.x - p.x) * dx + (e.y - p.y) * dy, side = Math.abs((e.x - p.x) * dy - (e.y - p.y) * dx);
        return along > 0 && along < d + RAM.reach && side < RAM.reach + e.r;
      }).length;
      // Whoever was knocked over does not wait at the end
      return landing(seen, p.x + dx * d, p.y + dy * d) - hits * 0.5 + (1 - d / far) * 3;
    });
  },
};

/**
 * Where it is worth going when there is time: whatever lies open already, hearts only for the hurt, then the closest crate.
 * Whoever still has something out of a crate does not swap it for a riddle.
 */
function booty(sim: Sim, p: Player): Loot | null {
  const present = closest(sim.trophies, p, 1e9);
  if (sim.claim > 0) {
    // No zombies left: the closest computer player gets the present, everybody else coins. Then all of them do.
    const closer = (o: Player) => o !== p && o.alive && !!o.cpu && Math.hypot(o.x - present!.x, o.y - present!.y) < Math.hypot(p.x - present!.x, p.y - present!.y);
    const coin = closest(sim.coins, p, 1e9);
    if (present && (!coin || !sim.players.some(closer))) return { ...present, kind: 'present' };
    return coin && { x: coin.x, y: coin.y, kind: 'coin' };
  }
  if (present) return { ...present, kind: 'present' };
  if (!sim.crates.length && !sim.finds.length && !sim.drop) return null;
  const health = p.hp / p.stats.maxHp, armed = p.reel > 0 || (!!p.aside && p.ammo[0] > capacity(p.weapons[0].id) * 0.2);
  const wants: Record<CrateKind, boolean> = { weapon: !armed, medical: health < 0.8 || mates(sim, p).some((o) => o.hp < o.stats.maxHp * 0.6), supply: !armed || health < 0.8 };
  const lies = closest(sim.finds.filter((f) => (f.kind === 'heart' ? health < 0.9 : !armed)), p, 1e9);
  if (lies) return lies;
  const crate = closest(sim.crates.filter((c) => wants[c.kind] && (!c.life || Math.hypot(c.x - p.x, c.y - p.y) < c.life * 150)), p, 1e9);
  // Towards the smoke, but not right below it
  const smoke = sim.drop && wants.supply ? closest([sim.drop], p, 1e9) : null;
  if (smoke && (!crate || Math.hypot(smoke.x - p.x, smoke.y - p.y) < Math.hypot(crate.x - p.x, crate.y - p.y))) return Math.hypot(smoke.x - p.x, smoke.y - p.y) > SUPPLY.push ? { ...smoke, kind: 'supply' } : null;
  return crate && { ...crate, shut: true };
}
/** A place to be: within room of at, pull: how much it draws */
interface Post { at: Point; room: number; pull: number }
/** The generator: started when there are still enough zombies to shoot at and it is not too dangerous, and a place to stay at once it runs. near: the closest zombie */
function post(sim: Sim, p: Player, near: number): Post | null {
  const g = sim.generator;
  if (!g || g.state === 'out' || p.team || sim.arena) return null;
  const d = Math.hypot(g.x - p.x, g.y - p.y);
  if (g.state === 'on') return d < POST.far ? { at: towerOf(g), room: POST.guard, pull: POST.stay } : null;
  const begun = g.t > 0 && g.by === p.id;
  if (d > POST.far || sim.remaining < POST.least || p.hp < p.stats.maxHp * POST.health || near < (begun ? POST.brave : POST.calm)) return null;
  // One is enough
  if (g.t > 0 && !begun) return { at: g, room: POST.guard, pull: POST.stay };
  return { at: g, room: GENERATOR.reach * 0.75, pull: POST.pull };
}
/** Straight there, and then without a step */
const stayAt = ({ at, room }: Post, p: Point): Point => (Math.hypot(at.x - p.x, at.y - p.y) > room ? { x: at.x - p.x, y: at.y - p.y } : { x: 0, y: 0 });
/** Rubbish out of a crate: away with it, whether it hits somebody or not */
const useless = (p: Player): boolean => !!p.aside && classOf(p.weapons[0].id) === 'rubbish';
/** shut: a crate that has to be shot open first */
interface Loot { x: number; y: number; kind: Find['kind'] | CrateKind | 'present' | 'coin'; shut?: true }

/** Shots a weapon slot holds when full, 0 if it cannot run empty */
const supplyOf = (p: Player, slot: 0 | 1) => (p.stats.endless > 0 && !p.aside ? 0 : capacity(p.weapons[slot].id, rungOf(p.weapons[slot])));
const isEmpty = (p: Player, slot: 0 | 1) => supplyOf(p, slot) > 0 && p.ammo[slot] <= 0;
/** Nothing to fire with right now. With two guns at once only if that is true of both. */
const unready = (p: Player, slot: 0 | 1) => (akimbo(p) ? ([0, 1] as const) : [slot]).every((n) => isEmpty(p, n) || reloadOf(p, n) > 0);
/** Enemies this close are shot at with what is in, even in the middle of a reload */
const INTERRUPT = 150;

/** The other living players of the same team */
const mates = (sim: Sim, p: Player) => sim.players.filter((o) => o !== p && o.alive && o.team === p.team);
const friendNear = (sim: Sim, p: Player, x: number, y: number, r: number) => sim.friendlyFire && mates(sim, p).some((o) => Math.hypot(o.x - x, o.y - y) < r);

/** A teammate stands in the line of fire */
function blocked(sim: Sim, p: Player, a: number, reach: number, spread: number): boolean {
  const cx = Math.cos(a), cy = Math.sin(a);
  return sim.friendlyFire && mates(sim, p).some((o) => {
    const dx = o.x - p.x, dy = o.y - p.y, along = dx * cx + dy * cy;
    return along > 0 && along < reach && Math.abs(dx * cy - dy * cx) < 24 + along * spread;
  });
}

class SkillBot implements Bot {
  private readonly limits: BotLimits;
  private next = 0;
  private queue: Plan[] = [];
  private plan: Plan | null = null;
  private heading = { x: 0, y: 0 };
  /** Holds the grenade key until then */
  private throwUntil = 0;
  // Only in the arena: where it thinks somebody is, the way there, the side it steps to, and its health at the last look
  private clue: { x: number; y: number; until: number } | null = null;
  private readonly flow = new Int16Array(COLS * ROWS);
  private side = { sign: 1, until: 0 };
  private felt = 0;
  /** Where the Gravedigger is on its way below. open: it comes up there in a moment. */
  private ground: { x: number; y: number; open: boolean; r: number }[] = [];

  constructor(private readonly pid: number, private readonly skill: BotSkill, private readonly rng: Rng) {
    this.limits = BOT_SKILLS[skill];
  }

  /** ground and flow are worked out again whenever it decides something */
  get mind(): Mind {
    const { rng, next, queue, plan, heading, throwUntil, clue, side, felt } = this;
    return { rng: rng.state, next, queue, plan, heading, throwUntil, clue, side, felt };
  }
  set mind({ rng, ...rest }: Mind) {
    this.rng.state = rng;
    Object.assign(this, rest);
  }

  input(sim: Sim): PlayerInput {
    const p = sim.players[this.pid];
    if (!p?.alive) {
      this.queue = [];
      this.plan = null;
      return { mx: 0, my: 0, buttons: 0 };
    }
    const now = sim.time, l = this.limits;
    if (now >= this.next) {
      this.next = now + l.think * this.rng.range(0.8, 1.2);
      this.queue.push(this.decide(sim, p));
    }
    let press = 0;
    while (this.queue.length && this.queue[0]!.at <= now) {
      this.plan = this.queue.shift()!;
      // Decided before vanishing or showing up again: the keys mean something else by now
      press |= this.plan.hidden === p.vanish > 0 ? this.plan.press : this.plan.press & ~(BTN_ABILITY1 | BTN_ABILITY2);
    }
    const plan = this.plan, grenade = p.abilities.findIndex((a) => a.id === 'grenade'), throwing = grenade < 0 ? 0 : grenade ? BTN_ABILITY2 : BTN_ABILITY1;
    if (press & throwing && now >= this.throwUntil) this.throwUntil = now + throwStrength(plan?.target?.d ?? 0) * THROW.full;
    if (now < this.throwUntil && p.vanish <= 0) press |= throwing;
    if (!plan) return { mx: 0, my: 0, buttons: 0 };

    const t = plan.target, w = p.weapons[plan.slot], def = weaponOf(w);
    let want = plan.mx || plan.my ? Math.atan2(plan.my, plan.mx) : p.face, dist = 1e9;
    if (t) {
      // Where the target was seen, carried forward as well as this bot manages to
      const age = (now - plan.seen) * l.lead, flight = def.speed ? (t.d / def.speed) * l.lead : 0;
      let x = t.x + t.vx * (age + flight) - p.x, y = t.y + t.vy * (age + flight) - p.y;
      if (t.comes) {
        // It follows, and it stops when it is here: carried on through the bot, a runner at its heels would never be hit
        const d = Math.hypot(t.x - p.x, t.y - p.y), left = d - Math.min(Math.hypot(t.vx, t.vy) * (age + flight), Math.max(0, d - t.r - PLAYER_RADIUS));
        x = ((t.x - p.x) / (d || 1)) * left;
        y = ((t.y - p.y) / (d || 1)) * left;
      }
      want = Math.atan2(y, x) + plan.error;
      dist = Math.hypot(x, y) - t.r;
    }
    const turn = l.turn * TICK, face = p.face + Math.max(-turn, Math.min(turn, angleDiff(want, p.face)));
    let buttons = press;
    const reach = def.kind === 'melee' ? def.range! + 20 : def.range! * 0.95;
    const lined = Math.abs(angleDiff(want, face)) < (def.kind === 'melee' ? Math.min(0.8, def.arc! / 2) : 0.25 + (def.spread ?? 0));
    if (useless(p) && p.vanish <= 0) buttons |= BTN_PRIMARY;
    // With two guns at once both fire, each as far as it reaches
    for (const slot of akimbo(p) ? ([0, 1] as const) : [plan.slot]) {
      const gun = p.weapons[slot], d = weaponOf(gun), far = slot === plan.slot ? reach : d.range! * 0.95;
      // Own rockets never hurt whoever fires them. With one out of a crate there is nothing else to fall back on.
      const unsafe = d.kind === 'melee' ? blocked(sim, p, face, far, (d.arc ?? 0) / 2) : blocked(sim, p, face, far, d.spread ?? 0)
        || (!!d.blast && !!t && ((dist < d.blast && !p.aside) || friendNear(sim, p, t.x, t.y, d.blast + 30)));
      // Pulling the trigger would cancel the reload: only worth it when somebody is close
      const busy = reloadOf(p, slot) > 0 && (p.ammo[slot] <= 0 || dist > INTERRUPT);
      const button = slot ? BTN_SECONDARY : BTN_PRIMARY;
      // Single rounds: the other button stays down, so this one has to be let go once to fire what is already in
      const again = akimbo(p) && reloadOf(p, slot) > 0 && !!d.feed && FEEDS[d.feed].single && !!(p.buttons & button);
      if (t && p.vanish <= 0 && dist < far && lined && !unsafe && !busy && !again && !isEmpty(p, slot)) buttons |= button;
      // A bow shoots on release: hold on until it is drawn far enough and there is something in the line
      if (d.draw && p.active === slot && p.charge > 0) {
        const loose = !t || (lined && !unsafe && drawnEnough(p, slot, dist));
        buttons = loose ? buttons & ~button : buttons | button;
      }
    }
    const holds = KITS[p.char]?.bot?.(sim, p, face) ?? 0;
    buttons |= holds;
    // On the wire the button is down, so pressing it is letting go. What was decided before they were on it does not count.
    if (press & holds && swung(p)) buttons &= ~BTN_ABILITY1;
    const still = KITS[p.char]?.stands?.(sim, p);
    return { mx: still ? 0 : plan.mx, my: still ? 0 : plan.my, ax: Math.cos(face), ay: Math.sin(face), buttons };
  }

  /** Looks around and makes up its mind */
  private decide(sim: Sim, p: Player): Plan {
    const l = this.limits, seen: Enemy[] = [], eggs: Nest[] = [];
    let thief: Enemy | null = null, mother = 1e9;
    this.ground = sim.clods.map((c) => ({ x: c.x, y: c.y, open: true, r: GRAVE.toss.radius }));
    for (let i = 0; i < sim.zn; i++) {
      if (sim.zhp[i]! > 0 && buried(sim, i)) this.ground.push({ x: sim.zx[i]!, y: sim.zy[i]!, open: sim.zstate[i] === DIGS.crack, r: GRAVE.up.radius });
      const falls = sim.zhp[i]! > 0 ? comesDown(sim, i) : null;
      if (falls) this.ground.push({ ...falls, open: true, r: BROOD.pounce.radius });
      if (sim.zhp[i]! <= 0 || sim.zrise[i]! > 0) continue;
      const x = sim.zx[i]!, y = sim.zy[i]!, d = Math.hypot(x - p.x, y - p.y), type = sim.ztype[i]!;
      if (type === Z_EGG) { eggs.push({ x, y, d, hp: sim.zhp[i]!, left: sim.zhp[i]! / sim.zmax[i]! }); continue; }
      if (type === Z_BROOD) mother = Math.min(mother, sim.zhp[i]!);
      if (d > (isLooter(sim, i) ? LOOT.chase : 700)) continue;
      // A runner zigzags: whoever led every turn of it would miss, on the whole it comes straight on
      const home = Math.atan2(p.y - y, p.x - x), towards = Math.abs(angleDiff(home, sim.zrot[i]!)) < 0.8, rot = type === Z_RUNNER && towards ? home : sim.zrot[i]!;
      const sp = sim.zstun[i]! > 0 || sim.lab?.frozen ? 0 : furious(sim, i) ? BROOD.mad.speed : sim.zspd[i]!;
      if (isLooter(sim, i)) {
        // Harms nobody: something to fetch, not something to keep away from
        if (!thief || d < thief.d) thief = { x, y, d, type, r: ZOMBIES[type]!.radius, vx: Math.cos(rot) * sp, vy: Math.sin(rot) * sp, charge: null, player: false };
        continue;
      }
      seen.push({ x, y, d, type, r: ZOMBIES[type]!.radius, vx: Math.cos(rot) * sp, vy: Math.sin(rot) * sp, charge: sim.zstate[i] && type !== Z_BROOD && type !== Z_DIGGER ? rot : null, player: false, comes: towards && !sim.zstate[i], ...(type === Z_BROOD && sim.zstate[i] === MOODS.breath && { blast: BROOD.scream.radius }), ...(type === Z_DIGGER && sim.zstate[i] === DIGS.blow && { blast: GRAVE.blow.reach, swings: sim.zrot[i]! }), ...(stuck(sim, i) && { stuck: true }) });
    }
    for (const o of sim.players) {
      if (!visible(o) || o.team === p.team || (sim.arena && !notices(sim, p, o))) continue;
      const vx = (o.x - o.px) / TICK, vy = (o.y - o.py) / TICK;
      seen.push({ x: o.x, y: o.y, d: Math.hypot(o.x - p.x, o.y - p.y), type: -1, r: 14, vx, vy, charge: null, player: true });
    }
    // A clone looks just like whoever left it there
    if (sim.arena) for (const u of sim.units)
      if ((isClone(u.kind) || u.kind === 'image') && u.owner !== p.id && notices(sim, p, u)) seen.push({ x: u.x, y: u.y, d: Math.hypot(u.x - p.x, u.y - p.y), type: -1, r: 14, vx: 0, vy: 0, charge: null, player: true });
    seen.sort((a, b) => a.d - b.d);
    // Opponents of the lab hunt the players and only care about zombies that get close
    // Her death is the end of all eggs: the Brood Mother comes before everybody who is not close, and so does whoever is stuck in the ground
    const worth = (e: Enemy) => (e.type === Z_BROOD || e.stuck ? Math.min(e.d, e.stuck ? DUG.stuck : EGG.mother) : e.d) + (p.team && !e.player && e.d > 140 ? 2000 : 0);
    let target: Enemy | null = null;
    for (const e of seen) {
      if ((target && worth(e) >= worth(target)) || !sim.map.lineOfSight(p.x, p.y, e.x, e.y)) continue;
      target = e;
    }
    // Nothing in sight: walk towards the nearest one anyway
    const goal = sim.arena ? this.search(sim, p, target) : (target && this.around(sim, p, target)) ?? seen.find((e) => e.player) ?? (sim.fury > 0 ? this.leftover(sim, p) : seen[0]) ?? null;

    const slot = this.pickSlot(p, target);
    const threats = seen.filter((e) => e.d < 330).slice(0, 40);
    const near = seen[0]?.d ?? 1e9;
    // An egg costs time in which all of them go on hatching, and saves its broods for as long as their mother lives: worth it while she has more left than all of them together
    const pays = (e: Nest) => e.hp * eggs.length < mother * BROOD.worth;
    // Only when nothing presses, and not away from a friend who needs help
    const calm = !sim.arena && (sim.claim > 0 || (near > LOOT.calm && !(rescuer(p) && fallen(sim, p).length))), begun = !sim.claim && !!sim.generator && sim.generator.state === 'idle' && sim.generator.t > 0 && sim.generator.by === p.id, egg = eggs.length && !begun ? this.nextEgg(sim, p, slot, eggs, near, pays) : null, loot = egg || (calm && !begun) ? egg ?? thief ?? booty(sim, p) : null, place = loot ? null : post(sim, p, near);
    // Nobody to shoot at: the crate, as soon as it is close enough
    const crate = !thief && loot && 'shut' in loot && loot.shut && (!target || target.d > LOOT.far) && Math.hypot(loot.x - p.x, loot.y - p.y) < LOOT.far && sim.map.lineOfSight(p.x, p.y, loot.x, loot.y)
      ? { x: loot.x, y: loot.y, d: Math.hypot(loot.x - p.x, loot.y - p.y), type: -1, r: 14, vx: 0, vy: 0, charge: null, player: false } : null;
    const prey: Enemy | null = calm && thief && (!target || target.d > LOOT.far) && sim.map.lineOfSight(p.x, p.y, thief.x, thief.y) ? thief : (this.shell(sim, p, slot, eggs, target, pays) ?? this.trigger(sim, p, slot, seen) ?? (crate || null));
    if (p.vanish > 0) return this.hide(sim, p, target, threats, slot, near);
    let move: Way & { danger: boolean } = this.walk(sim, p, useless(p) && !goal?.way ? null : prey ?? goal, threats, slot, useless(p), loot && this.route(sim, p, loot), place);
    const hit = !!sim.arena && p.hp < this.felt - p.stats.maxHp * 0.06;
    this.felt = p.hp;
    const scene: Scene = {
      sim, p, slot, target, near, danger: move.danger || hit,
      crowd: threats.filter((e) => e.d < 170).length, around: threats.length,
      cluster: target ? seen.filter((e) => Math.hypot(e.x - target.x, e.y - target.y) < 110).length : 0,
      boss: threats.some((e) => isBoss(e.type)),
      health: p.hp / p.stats.maxHp, dry: unready(p, slot),
    };
    let press = 0;
    p.abilities.forEach((a, i) => {
      const use = (sim.arena && target && DUELS[a.id]) || USE[a.id];
      const wanted = abilityWait(p, i as 0 | 1) > l.reaction ? RECAST[a.id]?.(scene) : use(scene);
      if (!wanted || this.rng.next() >= l.abilities) return;
      const search = WAYS[a.id], way = search?.(sim, p, seen, this.rng, l.clumsy);
      if (search && !way) return;
      if (way) move = { ...move, ...way };
      press |= i ? BTN_ABILITY2 : BTN_ABILITY1;
    });
    const tool = toolKey(scene);
    if (tool && this.rng.next() < l.abilities) press |= tool;
    // The button of two guns reloads both and stops both, so only when there is time
    const reload = akimbo(p) ? near > 400 && ([0, 1] as const).some((n) => this.wantsReload(p, n, near)) : this.wantsReload(p, slot, near);
    if (reload) press |= BTN_RELOAD;
    return { at: sim.time + l.reaction, seen: sim.time, mx: move.x, my: move.y, target: prey ?? (goal?.prey ? target : goal?.way ? null : goal), error: this.rng.range(-l.error, l.error) * (sim.arena ? ARENA.aim[this.skill] : 1), slot, press, hidden: false };
  }

  /** In the arena: whoever is in sight, otherwise the way to where somebody was seen or heard, otherwise somewhere else */
  private search(sim: Sim, p: Player, target: Enemy | null): Enemy {
    const now = sim.time, arena = sim.arena!, rng = this.rng;
    if (target) {
      this.clue = { x: target.x + target.vx * 0.4, y: target.y + target.vy * 0.4, until: now + 5 };
      return target;
    }
    const heard = closest(sim.players.filter((o) => foes(o, p) && visible(o) && o.using > 0), p, ARENA.hearing);
    if (heard) this.clue = { x: heard.x + rng.range(-90, 90), y: heard.y + rng.range(-90, 90), until: now + 4 };
    const lost = !this.clue || now > this.clue.until || Math.hypot(this.clue.x - p.x, this.clue.y - p.y) < 60 || beyondRing(arena, this.clue.x, this.clue.y) > -60;
    if (lost) {
      const a = rng.range(0, Math.PI * 2), d = Math.min(700, ringRadius(arena)) * rng.range(0, 0.8);
      const inside = (v: number, size: number) => Math.min(size - 130, Math.max(130, v));
      sim.map.collide(inside(arena.x + Math.cos(a) * d, WORLD_W), inside(arena.y + Math.sin(a) * d, WORLD_H), 20);
      this.clue = { x: sim.map.ox, y: sim.map.oy, until: now + 9 };
    }
    return this.route(sim, p, this.clue!);
  }

  /** The wave takes too long: the closest zombie, however far away. It may hang on something and never come by itself. */
  private leftover(sim: Sim, p: Player): Enemy | null {
    const last = closest(Array.from({ length: sim.zn }, (_, i) => ({ x: sim.zx[i]!, y: sim.zy[i]!, runs: isLooter(sim, i) })).filter((z) => !z.runs), p, 1e9);
    return last && this.route(sim, p, last);
  }

  /** How far away an egg can be hit from */
  private span(p: Player, slot: 0 | 1): number {
    const def = weaponOf(p.weapons[slot]);
    return def.kind === 'melee' ? def.range! + ZOMBIES[Z_EGG]!.radius : def.range! * 0.8;
  }

  /** The egg that is worth the walk, with nobody at the heels. pays: whether it is worth the time. */
  private nextEgg(sim: Sim, p: Player, slot: 0 | 1, eggs: readonly Nest[], near: number, pays: (e: Nest) => boolean): Nest | null {
    if (near < EGG.calm) return null;
    // Somebody else on this side is closer already
    const next = closest(eggs.filter((e) => pays(e) && !mates(sim, p).some((o) => Math.hypot(o.x - e.x, o.y - e.y) < e.d - 40)), p, EGG.far);
    return next && next.d < this.span(p, slot) && sim.map.lineOfSight(p.x, p.y, next.x, next.y) ? null : next;
  }

  /** An egg to shoot at or to hit: with nobody else close, and with their mother in sight only when it is worth the time. The most broken one first. */
  private shell(sim: Sim, p: Player, slot: 0 | 1, eggs: readonly Nest[], target: Enemy | null, pays: (e: Nest) => boolean): Enemy | null {
    const reach = this.span(p, slot), hers = target?.type === Z_BROOD, price = (e: Nest) => e.d + e.left * EGG.whole;
    if (target && !hers && target.d < EGG.free) return null;
    let best: Nest | null = null;
    for (const e of eggs) {
      if (e.d > reach || (hers && !pays(e)) || (best && price(best) <= price(e)) || !sim.map.lineOfSight(p.x, p.y, e.x, e.y)) continue;
      best = e;
    }
    return best && { x: best.x, y: best.y, d: best.d, type: Z_EGG, r: ZOMBIES[Z_EGG]!.radius, vx: 0, vy: 0, charge: null, player: false };
  }

  /** A barrel with a crowd around it, and neither this bot nor a friend. Not in the arena, where everybody else is one alone. */
  private trigger(sim: Sim, p: Player, slot: 0 | 1, seen: readonly Enemy[]): Enemy | null {
    const def = weaponOf(p.weapons[slot]);
    if (sim.arena || def.kind !== 'ranged' || seen.length < CROWDED.least) return null;
    for (const { x, y } of sim.barrels) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < CROWDED.safe || d > def.range! * 0.9 || friendNear(sim, p, x, y, CROWDED.safe)) continue;
      if (seen.filter((e) => Math.hypot(e.x - x, e.y - y) < CROWDED.within).length < CROWDED.least || !sim.map.lineOfSight(p.x, p.y, x, y)) continue;
      return { x, y, d, type: -1, r: 14, vx: 0, vy: 0, charge: null, player: false };
    }
    return null;
  }

  /** The next step on the way to a place that is out of sight */
  private route(sim: Sim, p: Player, { x, y }: Point): Enemy {
    if (!sim.map.way(p.x, p.y, x, y)) {
      sim.map.updateFlow([{ x, y }], this.flow);
      sim.map.steer(p.x, p.y, this.flow);
      x = sim.map.ox; y = sim.map.oy;
    }
    return { x, y, d: Math.hypot(x - p.x, y - p.y), type: -1, r: 0, vx: 0, vy: 0, charge: null, player: false, way: true };
  }

  /** A blade has to get there: around something low, as long as its prey is out of reach, and no more eagerly than straight on. Guns shoot over it. */
  private around(sim: Sim, p: Player, target: Enemy): Enemy {
    const def = weaponOf(p.weapons[this.pickSlot(p, target)]);
    return !sim.map.low || def.kind !== 'melee' || target.d - target.r < def.range! || sim.map.way(p.x, p.y, target.x, target.y) ? target : { ...this.route(sim, p, target), prey: true };
  }

  /** Steps to one side for a while, then to the other */
  private weave(sim: Sim): number {
    if (sim.time > this.side.until) this.side = { sign: this.rng.next() < 0.5 ? -1 : 1, until: sim.time + this.rng.range(0.5, 1.5) };
    return this.side.sign * this.limits.dodge * 1.6;
  }

  /** Invisible: get away and reload. With enough health, walk up to somebody instead and strike with the bonus. */
  private hide(sim: Sim, p: Player, target: Enemy | null, threats: readonly Enemy[], slot: 0 | 1, near: number): Plan {
    const l = this.limits, gun = ([0, 1] as const).find((i) => supplyOf(p, i) > 0);
    const loaded = gun === undefined || (reloadOf(p, gun) <= 0 && p.ammo[gun] >= supplyOf(p, gun) * 0.6);
    const strike = loaded && !!target && p.stats.ambush > 0 && p.hp > p.stats.maxHp * 0.5 && threats.filter((e) => Math.hypot(e.x - target.x, e.y - target.y) < 150).length <= 5;
    const move = this.walk(sim, p, strike ? target : null, threats, slot, !strike);
    // In reach, or far enough away to simply go on shooting
    const appear = loaded && !!target && (strike ? target.d - target.r < 110 : near > 260);
    let press = appear ? BTN_ABILITY1 : 0;
    if (gun !== undefined && reloadOf(p, gun) <= 0 && p.ammo[gun] < supplyOf(p, gun)) press |= BTN_RELOAD;
    return { at: sim.time + l.reaction, seen: sim.time, mx: move.x, my: move.y, target, error: this.rng.range(-l.error, l.error), slot, press, hidden: true };
  }

  /** An empty gun always, a used one as soon as there is time for it. The button also takes the gun into the hand. */
  private wantsReload(p: Player, slot: 0 | 1, near: number): boolean {
    const size = supplyOf(p, slot), left = p.ammo[slot];
    if (p.aside || !size || left >= size || reloadOf(p, slot) > 0) return false;
    return left <= 0 || near > 450 || (left < size * 0.35 && near > 260);
  }

  /** Which of the two weapons fits the situation */
  private pickSlot(p: Player, target: Enemy | null): 0 | 1 {
    if (p.aside) return 0;
    if (toolSlot(p) !== undefined) return isTool(p, 0) ? 1 : 0;
    const slot = (kind: 'ranged' | 'melee') => p.weapons.findIndex((w) => weapon(w.id).kind === kind);
    const ranged = slot('ranged'), melee = slot('melee');
    if (melee < 0) return isEmpty(p, 0) && !isEmpty(p, 1) ? 1 : 0; // two guns: one is ready while the other is empty
    // A wire next to a blade: for those the blade does not get to, as long as the wire does
    const wire = p.weapons.findIndex((w) => weapon(w.id).cat === 'wire');
    if (ranged < 0 && wire < 0) return melee as 0 | 1;
    if (ranged < 0) {
      const blade = wire ? 0 : 1, close = !!target && target.type !== Z_BLOATER && target.d - target.r < weaponOf(p.weapons[blade]).range!;
      return close ? blade : (wire as 0 | 1);
    }
    const r = p.weapons[ranged as 0 | 1], m = p.weapons[melee as 0 | 1];
    // Melee only when it is about to be bitten anyway. Never a swing at a bloater, which explodes.
    const big = !!target && isBig(target.type), bite = target?.player ? 75 : (!big && KITS[p.char]?.bite) || (weapon(m.id).cat === 'wire' ? weaponOf(m).range! * LASH : 45);
    const close = !!target && target.d - target.r < bite && target.type !== Z_BLOATER && (isEmpty(p, ranged as 0 | 1) || might(p, m.id, rungOf(m)) >= might(p, r.id, rungOf(r)));
    return (close ? melee : ranged) as 0 | 1;
  }

  /** Tries out directions and takes the one that looks best in a moment from now. away: more room than usual. */
  private walk(sim: Sim, p: Player, goal: Enemy | null, threats: readonly Enemy[], slot: 0 | 1, away = false, loot: Enemy | null = null, place: Post | null = null): Way & { danger: boolean } {
    const l = this.limits, w = p.weapons[slot], def = weaponOf(w), ahead = 0.35, map = sim.map;
    // Nobody gets far with a sledgehammer in hands
    const speed = 208 * (1 + p.stats.speed / 100) * (sim.arena ? 1 : def.move);
    // A blade is best used from as far away as it reaches, people in the arena move too much for that
    const blade = def.kind !== 'melee' ? 0 : sim.arena ? 30 : Math.max(30, def.range! * (def.cat === 'wire' ? LASH : 0.65));
    const prefer = def.kind === 'melee' ? (goal?.r ?? 14) + blade : Math.min(def.range! * 0.7, l.keep + 130);
    // Without a loaded gun, more room
    const keep = l.keep + (def.kind === 'ranged' && unready(p, slot) ? 50 : 0) + (away ? 100 : 0);
    // Coins heal: with nothing pressing, the hurt go and get them, and so does whoever carries a magnet
    const calm = !p.team && !threats.some((e) => e.d < LOOT.calm);
    const greed = calm ? COIN.calm + COIN.hurt * (1 - p.hp / p.stats.maxHp) + COIN.magnet * Math.min(1, p.stats.pickup / 45) : 0;
    const coin = p.team || sim.claim > 0 ? null : closest(sim.coins, p, greed ? COIN.far : COIN.near);
    const leader = p.team || p.cpu === null ? null : closest(sim.players.filter((o) => o !== p && o.alive && !o.team && !o.cpu), p, 1e9);
    // A first aid pack for the hurt, and whoever a medic can bring back
    // A tent takes its time, so they stay in it until they are well
    const share = p.hp / p.stats.maxHp, aid = share < PACK.full ? closest(sim.zones.filter((z) => ((z.kind === 'medpack' && share < PACK.worth) || z.kind === 'tent') && sim.players[z.owner]!.team === p.team), p, 400) : null;
    const down = rescuer(p) && p.mendCd < 3 ? closest(fallen(sim, p).filter((o) => dares(sim, p, o)), p, 1e9) : null;
    const gates = sim.units.filter((u) => opens(sim, u, p));
    // With somebody to shoot at, rather from the ring of a pole
    const masts = goal && (!goal.way || goal.prey) && !away ? poles(sim, p.team).filter((u) => Math.hypot(u.x - p.x, u.y - p.y) < RING.radius * 2) : [];
    const { arena } = sim, weave = arena && goal?.player ? this.weave(sim) : 0;
    const stands = place && Math.hypot(place.at.x - p.x, place.at.y - p.y) <= place.room, there = place && !stands ? this.route(sim, p, place.at) : null;
    // Everybody hears it coming, at every skill
    const train = trainAt(map, sim.rail);
    let best = -1e9, bx = 0, by = 0, danger = false;
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * Math.PI * 2, dx = k < 16 ? Math.cos(a) : 0, dy = k < 16 ? Math.sin(a) : 0;
      const x = p.x + dx * speed * ahead, y = p.y + dy * speed * ahead;
      let score = (dx * this.heading.x + dy * this.heading.y) * 0.2 + this.rng.next() * l.clumsy;
      // Walls and the border of the arena: corners are deadly
      if (map.isSolid(x, y) || map.isSolid(p.x + dx * 35, p.y + dy * 35) || (map.isBlocked(p.x + dx * 35, p.y + dy * 35) && !gates.some((u) => reaches(u, p.x + dx * 35, p.y + dy * 35, 1)))) score -= 8;
      const edge = Math.min(x, y, WORLD_W - x, WORLD_H - y);
      if (edge < 220 && sim.claim <= 0) score -= ((220 - edge) / 220) ** 2 * 6;
      const rail = risky(map, train, x, y);
      if (rail) { score -= rail * 9; if (k === 16) danger = true; }
      for (const e of threats) {
        // Stuck in the ground it hurts nobody
        if (e.stuck) continue;
        const d = Math.hypot(x - e.x - e.vx * ahead, y - e.y - e.vy * ahead) - e.r, bold = !away && (e.player || def.kind === 'melee') ? Math.max(35, blade * 0.85) : keep;
        // Running away from whoever is faster only means being bitten in the back: stand and shoot
        const room = !e.player && Math.hypot(e.vx, e.vy) > speed ? Math.min(bold, SWIFT_ROOM) : bold;
        if (d < room) score -= ((room - d) / room) ** 2 * (isBig(e.type) ? 7 : e.type === Z_BLOATER ? 5 : 3);
        if (e.blast && l.dodge) score -= l.dodge * 6 * (e.swings === undefined || Math.abs(angleDiff(Math.atan2(y - e.y, x - e.x), e.swings)) < GRAVE.blow.arc / 2 + 0.3 ? 1 : 0.2) * Math.max(0, 1.25 - Math.hypot(x - e.x, y - e.y) / (e.blast + PLAYER_RADIUS));
        // A charge comes in a straight line: step aside
        if (e.charge === null || !l.dodge) continue;
        const cx = Math.cos(e.charge), cy = Math.sin(e.charge), along = (x - e.x) * cx + (y - e.y) * cy, side = Math.abs((x - e.x) * cy - (y - e.y) * cx);
        if (along > 0 && side < e.r + 45) score -= l.dodge * 8 * (1 - side / (e.r + 45));
      }
      if (l.dodge) for (const s of sim.shots) {
        const rx = s.x - p.x, ry = s.y - p.y, vx = s.vx - dx * speed, vy = s.vy - dy * speed;
        const at = Math.max(0, Math.min(0.8, -(rx * vx + ry * vy) / (vx * vx + vy * vy || 1)));
        if (Math.hypot(rx + vx * at, ry + vy * at) >= 30) continue;
        score -= l.dodge * 7 * (1 - at);
        if (k === 16 && at < 0.3) danger = true;
      }
      // What is about to explode can be seen by everybody
      if (l.dodge && !arena) for (const f of sim.fuses) {
        const inside = 1 - (Math.hypot(f.x - x, f.y - y) - 14) / f.r;
        if (inside > 0) score -= l.dodge * 8 * (0.5 + inside);
      }
      // Away from the mound, and out of the circle as soon as the ground cracks
      if (l.dodge) for (const h of this.ground) score -= l.dodge * (h.open ? 12 : 4) * Math.max(0, 1 - Math.hypot(h.x - x, h.y - y) / (h.open ? h.r + DUG.room : DUG.mound));
      if (sim.drop) score -= Math.max(0, 1 - Math.hypot(sim.drop.x - x, sim.drop.y - y) / SUPPLY.push) * 6;
      if (loot) score += towards(p, loot, dx, dy) * LOOT.pull;
      if (there) score += towards(p, there, dx, dy) * place!.pull;
      if (stands && Math.hypot(place.at.x - x, place.at.y - y) > place.room) score -= place.pull;
      if (goal?.way) score += towards(p, goal, dx, dy) * (goal.prey ? DETOUR : 2);
      if (goal && !goal.way) score -= Math.min(3, Math.abs(Math.hypot(goal.x - x, goal.y - y) - prefer) / 180);
      if (arena) score -= Math.max(0, beyondRing(arena, x, y) + 70) / 25;
      if (weave) score += weave * towards(p, { x: p.x - (goal!.y - p.y), y: p.y + (goal!.x - p.x) }, dx, dy);
      if (coin) score += towards(p, coin, dx, dy) * (COIN.pull + greed);
      if (masts.some((u) => inRing(u, x, y))) score += 0.9;
      if (aid) score += towards(p, aid, dx, dy) * 1.5;
      // Stronger than the wish to keep away from zombies, otherwise a careful medic never gets there
      if (down && Math.hypot(down.x - p.x, down.y - p.y) > REVIVE.reach * 0.6) score += towards(p, down, dx, dy) * 4;
      if (leader && Math.hypot(leader.x - p.x, leader.y - p.y) > 380) score += towards(p, leader, dx, dy) * 1.2;
      // With nothing to do, drift to the middle
      if (!goal) score += towards(p, { x: WORLD_W / 2, y: WORLD_H / 2 }, dx, dy) * 0.3;
      if (score > best) { best = score; bx = dx; by = dy; }
    }
    if (l.dodge && threats.some((e) => (e.charge !== null && e.d < 200) || (e.blast && e.d < e.blast))) danger = true;
    this.heading = { x: bx, y: by };
    return { x: bx, y: by, danger };
  }

  shop(sim: Sim): void {
    SHOP[this.skill](sim, this.pid, this.rng);
  }
}

/** Crates and what is in them: worth it with nobody this close, shot at from this far, and how much they pull. chase: how far away a loot runner may be */
const LOOT = { calm: 170, far: 330, pull: 2, chase: 1000 };
/** The Gravedigger. mound: they keep so far away from it, room: so much further than the cracks reach, stuck: then it counts as at most this far away */
const DUG = { mound: 190, room: 45, stuck: 120 };
/** An egg of the Brood Mother. left: share of its health */
interface Nest extends Point { d: number; hp: number; left: number }
/** Eggs: worth a walk with nobody this close and not further away than `far`, and hit with the closest zombie further away than `free`. mother: the Brood Mother counts as at most this far away. A whole one counts as `whole` further away than one that is nearly broken. */
const EGG = { calm: 120, far: 750, mother: 200, free: 190, whole: 250 };
/** The generator: worth it from this far, with so many zombies left, this healthy and nobody closer than calm. Once begun they stay until somebody is as close as brave. Then they stay around the tower. */
const POST = { far: 900, least: 12, health: 0.4, calm: 170, brave: 95, pull: 2.6, guard: 170, stay: 1.2 };
/** Coins: how far away they are noticed, more so with nobody close and a reason to want them, and how much they pull. On top of that the health that is missing, and a magnet. */
const COIN = { near: 450, far: 700, pull: 0.7, calm: 0.3, hurt: 1.6, magnet: 0.5 };
/** How much the way around something low pulls. Straight on it is as much: a step brings somebody 73 closer, and every 180 count as one. */
const DETOUR = 0.4;
/** When a barrel is worth a shot: so many zombies this close to it, and everybody else at least this far away */
const CROWDED = { least: 5, within: 110, safe: 200 };
/** Room that is kept to zombies nobody can run away from */
const SWIFT_ROOM = 45;

/** In the arena computer players see no further and no better than people: not through walls, and not beyond their screen */
const notices = (sim: Sim, p: Player, o: Point): boolean => Math.hypot(o.x - p.x, o.y - p.y) < ARENA.sight && sim.map.lineOfSight(p.x, p.y, o.x, o.y);

type Point = { x: number; y: number };
function closest<T extends Point>(list: readonly T[], p: Point, range: number): T | null {
  let best: T | null = null, d = range;
  for (const o of list) {
    const dist = Math.hypot(o.x - p.x, o.y - p.y);
    if (dist < d) { d = dist; best = o; }
  }
  return best;
}
/** How much walking in direction dx, dy brings p closer to o, -1..1 */
function towards(p: Point, o: Point, dx: number, dy: number): number {
  const d = Math.hypot(o.x - p.x, o.y - p.y);
  return d < 1 ? 0 : ((o.x - p.x) * dx + (o.y - p.y) * dy) / d;
}

/**
 * Rough worth of a weapon: damage per second, with a bonus for hitting several. Both forms of a level count the same: what the
 * second one does is not in these numbers, and whoever went by them would give it away for the next best weapon.
 */
function power(id: WeaponId, rung: number): number {
  const tier = tierIn(rung), d = weaponAt(id, tier), dps = (d.damage * levelPower(id, tier) * (d.pellets ?? 1)) / (d.cooldown + (d.draw ?? 0));
  if (d.kind === 'shield') return d.block! * levelPower(id, tier);
  if (d.kind === 'tool') return 1;
  if (d.cat === 'wire') return (dps + BURN[id]!.dps * levelPower(id, tier)) * (1 + d.arc! / 3) * (d.range! / BLADE);
  if (d.kind === 'melee') return dps * (1 + d.arc! / 3);
  return dps * (1 + 0.2 * Math.min(4, d.pierce!)) * (d.blast ? 2 : 1) * (d.range! < 250 ? 0.75 : 1);
}

/** Reach of an ordinary blade, to compare that of a wire with, and the share of its own reach from which on a wire is taken instead of the gun */
const BLADE = 64, LASH = 0.5;

/** The same in the hands of this player */
function might(p: Player, id: WeaponId, tier: number): number {
  const { kind } = weapon(id), own = kind === 'melee' ? p.stats.melee : p.stats.ranged, part = BURNS[id]?.[tier - 1] ?? 0;
  return power(id, tier) * (1 + (own * (1 - part) + p.stats.fire * part) / 100);
}

/** Next to a tool there is only one weapon. Then a blade counts for less, because it can never keep anybody away. */
const alone = (id: WeaponId) => (weapon(id).kind === 'melee' ? 0.45 : 1);
/** A wire instead of something to throw or to shoot with: it has to make up for the distance that is gone */
const disarms = (own: WeaponId, o: WeaponId): boolean => weapon(o).cat === 'wire' && weapon(own).kind === 'ranged';
/** How many times as good a new weapon is as the one it would replace */
const gain = (p: Player, own: Arm, o: Arm): number =>
  toolSlot(p) === undefined ? (power(o.id, rungOf(o)) * (disarms(own.id, o.id) ? alone(o.id) : 1)) / power(own.id, rungOf(own)) : (might(p, o.id, rungOf(o)) * alone(o.id)) / (might(p, own.id, rungOf(own)) * alone(own.id));

/** Two blades and nothing to shoot with: only the first one is ever used, see pickSlot */
const idle = (p: Player, slot: number) => slot === 1 && p.weapons.every((w) => weapon(w.id).kind === 'melee') && weapon(p.weapons[1].id).cat !== 'wire';

/** Whoever is fast by nature lives from it, and gives none of it away for a heavy gun */
const swift = (p: Player): boolean => ((CHARACTERS[p.char] as CharacterDef).stats.speed ?? 0) >= 10;
const HEAVY = 0.85;

/** A better weapon than the one it takes the place of. Whoever has only one does not trade a good one for a mere expensive one. */
function better(p: Player, o: Arm): boolean {
  const cur = p.weapons[replaced(p, o.id)];
  if (!rivals(p, cur.id, o.id)) return false;
  if (swift(p) && weapon(o.id).move < HEAVY) return false;
  return toolSlot(p) === undefined
    ? gain(p, cur, o) > BOT_SWAP.worth && weapon(cur.id).price < weapon(o.id).price
    : gain(p, cur, o) > Math.max(1, BOT_SWAP.worth);
}

/** What the items are worth to a good player, who mainly shoots */
const ITEM_WORTH: Record<ItemId, number> = {
  steak: 14, boots: 16, scope: 26, gloves: 3, coffee: 24, magnet: 5, plate: 14, plaster: 20, clover: 6, dice: 28, watch: 18, leech: 40, piggy: 18,
  gunpowder: 40, spring: 6, vest: 34, apbullets: 70, energy: 46, heart: 70, berserk: 0, sniper: 80, glass: 45, exo: 110, brain: 70, supply: 110,
  cactus: 12, feather: 24, pouch: 22, mask: 8, battery: 24, phoenix: 90,
  // For somebody who does nearly everything with fire, see worth()
  matches: 38, pitch: 22, bellows: 20, chili: 80,
  // What makes the waves harder is up to people, and so are bets, see refuses
  bell: 0, socks: 0, iou: 0, card: 0, serum: 0, target: 36, fuse: 0, megaphone: 0, slip: 0, timer: 0, oath: 0, tooth: 0, mushroom: 0, metronome: 0, hourglass: 0, invite: 0, crown: 0, pandora: 0, soup: 0, gym: 0,
};
/** Of the items with a catch, computer players only take what they get along with and nobody else has to suffer for */
const refuses = (o: Offer): boolean => o.kind === 'item' && isOdd(o.id) && !ITEM_WORTH[o.id];

/** How much a kind of weapon matters. A blade does when there is nothing to shoot with. */
function weaponShare(p: Player, kind: WeaponDef['kind']): number {
  if (kind === 'tool') return 70;
  const main = kind === 'ranged' || (kind === 'melee' && !p.weapons.some((w) => weapon(w.id).kind === 'ranged'));
  return main ? 110 : 20;
}

const healWorth = (p: Player): number => Math.max(0, medkitBelow(p, 0.75) - p.hp / p.stats.maxHp) * 400 * (medkitShare(p.char) / MEDKIT_HEAL);
function worth(p: Player, o: Offer): number {
  if (o.kind === 'item') {
    if (!isFiery(o.id)) return ITEM_WORTH[o.id];
    // Pitch slows whoever burns, however weak the fire is
    return ITEM_WORTH[o.id] * Math.min(1, 'mire' in item(o.id).mods ? burning(p).length / 2 : ablaze(p) * 2);
  }
  const share = weaponShare(p, WEAPONS[o.id].kind), cur = akimbo(p) ? p.weapons[replaced(p, o.id)] : p.weapons.find((w) => rivals(p, w.id, o.id));
  return cur ? Math.min(1.5, gain(p, cur, o) - BOT_SWAP.worth) * share : 0;
}
/** The same for the next level of something somebody carries */
function levelWorth(p: Player, n: Place): number {
  const g = gearAt(p, n);
  if (g.kind === 'ability') return BOT_LEVELS[g.tier - 1] ?? 0;
  return idle(p, n) ? 0 : weaponShare(p, weapon(g.id).kind) * 0.45;
}

/** A new weapon would take the place of this one. Whoever has a tool has only one place left for everything else. */
const rivals = (p: Player, own: WeaponId, other: WeaponId): boolean =>
  (weapon(other).cat === 'wire' ? p.weapons[replaced(p, other)].id === own : weapon(own).kind === weapon(other).kind) || (weapon(own).kind !== 'tool' && weapon(other).kind !== 'tool' && p.weapons.some((w) => weapon(w.id).kind === 'tool'));

/** Puts a weapon where the weapon of the same kind is */
function slotFor(p: Player, o: Offer): 0 | 1 {
  return o.kind === 'weapon' ? replaced(p, o.id) : 0;
}

/** The slot a new weapon goes to: that of its kind. Of two guns at once the cheaper one. */
function replaced(p: Player, id: WeaponId): 0 | 1 {
  if (akimbo(p)) return weapon(p.weapons[1].id).price < weapon(p.weapons[0].id).price ? 1 : 0;
  // A wire only fits where the character has room for it. Where that is both, it takes the place of the blade.
  if (weapon(id).cat === 'wire') {
    const free = ([0, 1] as const).filter((n) => fits(p.char, n, id));
    return free.find((n) => weapon(p.weapons[n].id).kind === 'melee') ?? free.at(-1) ?? 1;
  }
  const i = p.weapons.findIndex((w) => rivals(p, w.id, id));
  return i < 0 ? 1 : (i as 0 | 1);
}

const SHOP: Record<BotSkill, (sim: Sim, pid: number, rng: Rng) => void> = {
  // Buys something it likes the look of, and forgets the rest of its money
  easy(sim, pid, rng) {
    const p = sim.players[pid]!;
    if (p.hp < p.stats.maxHp * 0.4) sim.heal(pid);
    for (let n = rng.int(1, 2); n > 0; n--) {
      const can = [
        ...p.offers.flatMap((o, i) => (!o.sold && !refuses(o) && helps(p, o) && o.price <= p.money ? [() => sim.buy(pid, i, slotFor(p, o))] : [])),
        ...PLACES.filter((at) => canLevel(sim, p, at)).map((at) => () => raiseIt(sim, pid, at)),
      ];
      if (!can.length) break;
      rng.pick(can)();
    }
    sim.setReady(pid, true);
  },
  normal: (sim, pid) => botShop(sim, pid),
  // The most worth for the money first, and another look at the shelves when rich
  hard(sim, pid) {
    const p = sim.players[pid]!;
    for (let guard = 0; guard < 30; guard++) {
      const price = sim.medkitPrice(p), aid = sim.arena || price > p.money ? 0 : healWorth(p) / Math.max(1, price);
      let best: (() => boolean) | null = null, value = Math.max(0.35, aid);
      const weigh = (v: number, buy: () => boolean) => { if (v > value) { value = v; best = buy; } };
      p.offers.forEach((o, i) => { if (!o.sold && helps(p, o) && o.price <= p.money) weigh(worth(p, o) / Math.max(1, o.price), () => sim.buy(pid, i, slotFor(p, o))); });
      for (const at of PLACES) if (canLevel(sim, p, at)) weigh(levelWorth(p, at) / levelPrice(sim, gearAt(p, at)), () => raiseIt(sim, pid, at));
      if (best) { if ((best as () => boolean)()) continue; break; }
      if (aid > 0.35 && sim.heal(pid)) continue;
      if (p.money > sim.rerollPrice(p) * 5 && sim.reroll(pid)) continue;
      break;
    }
    sim.setReady(pid, true);
  },
};
