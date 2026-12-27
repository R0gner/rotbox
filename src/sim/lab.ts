/**
 * The lab: an open arena without waves, shop or game over, where every weapon can be tried against every enemy.
 * Only a Sim opened with openLab() is affected. Everything here changes the simulation from the outside.
 */
import type { BotSkill } from './bot';
import { ZOMBIES, Z_RUNNER, abilitySlot, capacity, characterStats, isCommon, isPrize, rescuer, shareOf, toughness, type AbilityId, type CharacterId, type ItemId, type WeaponId } from './content';
import { dig, rising } from './corpses';
import { COLS, ROWS, WORLD_H, WORLD_W } from './map';
import { climber } from './rung';
import { endCrates, lend, stepLoan, takeBack } from './crates';
import { gather } from './omens';
import { MAX_ZOMBIES, TICK, akimbo, timerOf, type Player, type Sim } from './sim';

/** The damage per second is averaged over this time */
export const DPS_SECONDS = 5;
export const MAX_LAB_WAVE = 30;
export const MAX_OPPONENTS = 3;
const REVIVE_SECONDS = 1.5;
/** With a medic around, long enough for them to get there and do it */
const MEDIC_SECONDS = 40;

export class Lab {
  /** Enemies stand still and do not attack */
  frozen = false;
  /** Killed enemies are replaced */
  endless = false;
  /** Nobody ever has to reload */
  unlimited = false;
  /** Damage dealt to enemies by anything, without overkill */
  damage = 0;
  kills = 0;
  /** Seconds from the first hit to the death of the last killed enemy */
  killTime: number | null = null;
  /** Damage per tick of the last seconds, as a ring */
  readonly recent = new Float64Array(Math.round(DPS_SECONDS * 60));
  /** [type of zombie, how many] that lie dead around the first player, as soon as there are none left to raise */
  graves: readonly (readonly [number, number])[] = [];
  /** Number of enemies per type that endless respawn keeps up */
  readonly want = ZOMBIES.map(() => 0);
  /** Time of the first hit by zombie id */
  readonly firstHit = new Map<number, number>();
  /** Seconds each player has been dead */
  readonly down: number[] = [];
  /** Kills of the duel: players against opponents */
  readonly duel: [number, number] = [0, 0];
  /** Damage the players have dealt to opponents */
  duelDamage = 0;
}

/** Turns a new game into the lab. Call it before the map is drawn. */
export function openLab(sim: Sim): void {
  sim.lab = new Lab();
  sim.toSpawn = 0;
  sim.barrels = [];
  sim.generator = null;
  endCrates(sim);
  sim.events = [];
  // Only four obstacles, so enemies reach the players
  sim.map.solid.fill(0);
  sim.map.props.length = 0;
  for (const c of [COLS / 2 - 12, COLS / 2 + 10])
    for (const r of [ROWS / 2 - 8, ROWS / 2 + 6]) {
      sim.map.props.push({ c, r, w: 2, h: 2, variant: 0 });
      for (let y = r; y < r + 2; y++) sim.map.solid.fill(1, y * COLS + c, y * COLS + c + 2);
    }
}

/** Runs once per tick instead of waves, shop and game over. */
export function labStep(sim: Sim): void {
  const lab = sim.lab!;
  for (const p of sim.players) {
    if (p.alive || p.gone) { lab.down[p.id] = 0; continue; }
    lab.down[p.id] = (lab.down[p.id] ?? 0) + TICK;
    const helped = sim.players.some((o) => o.alive && o.team === p.team && rescuer(o));
    if (lab.down[p.id]! < (helped ? MEDIC_SECONDS : REVIVE_SECONDS)) continue;
    p.alive = true;
    p.hp = p.stats.maxHp;
    p.invuln = REVIVE_SECONDS;
  }
  for (const p of sim.players) {
    if (lab.unlimited && !p.team) { sim.fillWeapons(p); if (p.aside) p.ammo[0] = capacity(p.weapons[0].id); }
    stepLoan(sim, p);
  }
  lab.recent[(sim.tick + 1) % lab.recent.length] = 0;
  digUp(sim);
  if (!lab.endless) return;
  const alive = sim.players.filter((p) => p.alive && !p.team);
  if (!alive.length) return;
  countTypes(sim).forEach((n, type) => {
    for (; n < lab.want[type]!; n++) place(sim, sim.rng.pick(alive), sim.rng.range(0, Math.PI * 2), sim.rng.range(240, 420), type);
  });
}

/** Fresh graves around the first player, as soon as there are none left */
function digUp(sim: Sim): void {
  const p = sim.players[0]!, all = sim.lab!.graves.flatMap(([type, amount]) => Array<number>(amount).fill(type));
  if (all.length && p.abilities[1].id === 'raise' && !rising(sim, p).length) dig(sim, p, all);
}

/** Called for every hit, after the health of the zombie was reduced. */
export function labHit(sim: Sim, i: number, dealt: number): void {
  const lab = sim.lab!, id = sim.zid[i]!, first = lab.firstHit.get(id) ?? sim.time;
  lab.damage += dealt;
  lab.recent[sim.tick % lab.recent.length]! += dealt;
  if (sim.zhp[i]! > 0) { lab.firstHit.set(id, first); return; }
  lab.firstHit.delete(id);
  lab.kills++;
  lab.killTime = sim.time - first;
}

/** Called for every hit of a player against another one, before the health is reduced. */
export function labDuel(sim: Sim, victim: Player, by: number, dealt: number): void {
  const lab = sim.lab!, side = sim.players[by]!.team;
  if (side === victim.team) return;
  if (victim.team) lab.duelDamage += dealt;
  if (dealt >= victim.hp) lab.duel[side]!++;
}

/** The side of the computer opponents of the lab, who are no part of the run */
export const OPPONENTS = 1;
export const opposes = (p: Player): boolean => p.team === OPPONENTS;
export const opponents = (sim: Sim): Player[] => sim.players.filter((p) => p.team && !p.gone);

/** A computer player that hunts the players. null if there are enough already. */
export function addOpponent(sim: Sim, skill: BotSkill): Player | null {
  if (opponents(sim).length >= MAX_OPPONENTS) return null;
  // The slot of a removed opponent is used again, so that ids stay the same as the places in the list
  const id = sim.players.find((p) => p.team && p.gone)?.id ?? sim.players.length;
  // Far from the first player, on the side with more room
  const near = sim.players[0]!, x = near.x < WORLD_W / 2 ? near.x + 380 : near.x - 380;
  const y = Math.min(WORLD_H - 60, Math.max(60, near.y + ((id % 3) - 1) * 130));
  sim.map.collide(x, y, 14);
  const p = Object.assign(sim.newPlayer(id, sim.map.ox, sim.map.oy, x < near.x ? 0 : Math.PI), { team: 1, cpu: skill, invuln: REVIVE_SECONDS });
  sim.players[id] = p;
  return p;
}

/** A computer player on the side of the first player, already down, for trying out a medic. Close enough for adrenaline to reach them once they stand. */
export function addPatient(sim: Sim): Player {
  const id = sim.players.find((p) => p.cpu && !p.team && p.gone)?.id ?? sim.players.length, near = sim.players[0]!;
  sim.map.collide(near.x + (near.x < WORLD_W / 2 ? 170 : -170), near.y, 14);
  const p = Object.assign(sim.newPlayer(id, sim.map.ox, sim.map.oy, 0), { cpu: 'normal' as const, alive: false, hp: 0 });
  sim.players[id] = p;
  return p;
}
export const patients = (sim: Sim): Player[] => sim.players.filter((p) => p.cpu && !p.team && !p.gone);

export function removeOpponent(sim: Sim, pid: number): void {
  const p = sim.players[pid];
  if (!p?.team) return;
  dropBelongings(sim, pid);
  sim.removePlayer(pid);
}

/** Allies, structures and effects on the ground of a player disappear without a sound */
function dropBelongings(sim: Sim, pid: number): void {
  sim.units = sim.units.filter((u) => u.owner !== pid);
  sim.zones = sim.zones.filter((z) => z.owner !== pid);
}

export const labDps = (lab: Lab): number => lab.recent.reduce((a, b) => a + b, 0) / DPS_SECONDS;

function countTypes(sim: Sim): number[] {
  const count = ZOMBIES.map(() => 0);
  for (let i = 0; i < sim.zn; i++) count[sim.ztype[i]!]!++;
  return count;
}

/** Puts a zombie at this angle and distance from a player, on the other side where that would leave the arena. */
function place(sim: Sim, p: Player, a: number, d: number, type: number): void {
  let dx = Math.cos(a) * d, dy = Math.sin(a) * d;
  if (p.x + dx < 40 || p.x + dx > WORLD_W - 40) dx = -dx;
  if (p.y + dy < 40 || p.y + dy > WORLD_H - 40) dy = -dy;
  sim.map.collide(p.x + dx, p.y + dy, ZOMBIES[type]!.radius);
  sim.spawnZombie(type, sim.map.ox, sim.map.oy);
}

/** A group of one type in rings around the player, the first one straight ahead. */
export function spawnGroup(sim: Sim, pid: number, type: number, amount: number): void {
  const p = sim.players[pid]!, perRing = 24;
  // Items that bring more of them or other kinds do so here as well, only the ones in shops have to wait for the next wave
  const n = Math.min(Math.round(amount * (1 + sim.omen.count / 100) / shareOf(sim.omen, type)), MAX_ZOMBIES - sim.zn);
  for (let k = 0; k < n; k++) {
    const ring = Math.floor(k / perRing), inRing = Math.min(perRing, n - ring * perRing);
    const kind = isCommon(type) && sim.omen.runners > 0 && sim.rng.next() * 100 < sim.omen.runners ? Z_RUNNER : type;
    place(sim, p, p.face + ((k % perRing) / inRing + ring / (2 * perRing)) * Math.PI * 2, 260 + ring * 55, kind);
    sim.lab!.want[kind]!++;
  }
}

export function clearEnemies(sim: Sim): void {
  const lab = sim.lab!;
  sim.zn = 0;
  sim.shots = [];
  sim.fuses = [];
  sim.corpses = [];
  lab.graves = [];
  lab.want.fill(0);
  lab.firstHit.clear();
}

export function setFrozen(sim: Sim, on: boolean): void {
  sim.lab!.frozen = on;
  if (on) sim.shots = [];
}

export function setEndless(sim: Sim, on: boolean): void {
  sim.lab!.endless = on;
  if (on) countTypes(sim).forEach((n, type) => { sim.lab!.want[type] = n; });
}

/** The wave scales health, damage and speed of enemies, also of those already there. */
export function setWave(sim: Sim, wave: number): void {
  const next = Math.min(MAX_LAB_WAVE, Math.max(1, wave)), pace = (w: number) => 1 + Math.min(0.3, w * 0.01);
  const speed = pace(next) / pace(sim.wave);
  for (let i = 0; i < sim.zn; i++) { const type = sim.ztype[i]!, hp = toughness(type, next) / toughness(type, sim.wave); sim.zhp[i]! *= hp; sim.zmax[i]! *= hp; sim.zspd[i]! *= speed; }
  sim.wave = next;
}

export function giveWeapon(sim: Sim, pid: number, slot: 0 | 1, id: WeaponId, tier: number): void {
  const p = sim.players[pid]!;
  // Whatever comes out of a crate is in both hands, and as soon as something else is chosen the own weapons are back
  if (isPrize(id)) { lend(sim, p, id); return; }
  takeBack(sim, p);
  p.weapons[slot] = { id, ...climber(tier) };
  p.weaponCd[slot] = p.beat[slot] = 0;
  p.ammo[slot] = capacity(id, tier);
  if (akimbo(p) || slot === p.active) p[timerOf(p, slot)] = 0;
}

export function giveAbility(sim: Sim, pid: number, id: AbilityId, tier: number): void {
  const p = sim.players[pid]!, slot = abilitySlot(id);
  p.abilities[slot] = { id, tier };
  p.abilityCd[slot] = 0;
}

export function addItem(sim: Sim, pid: number, id: ItemId): void {
  sim.giveItem(sim.players[pid]!, id);
}

/** Rebuilds the stats from the remaining items, because limits like the minimum health cannot be subtracted again. */
export function removeItem(sim: Sim, pid: number, id: ItemId): void {
  const p = sim.players[pid]!, hp = p.hp;
  if (!p.items[id]) return;
  p.items[id]!--;
  rebuildStats(sim, p);
  p.hp = Math.min(hp, p.stats.maxHp);
}

/** The character's stats plus all items */
function rebuildStats(sim: Sim, p: Player): void {
  const items = p.items;
  p.items = {};
  p.fresh = {};
  p.grown = {};
  p.stats = characterStats(p.char);
  for (const [item, count] of Object.entries(items) as [ItemId, number][])
    for (let n = 0; n < count; n++) sim.giveItem(p, item);
  sim.omen = gather(sim);
}

/** Another character with its own start weapons and abilities. Items and score stay, allies and effects on the ground go with the old one. */
export function setCharacter(sim: Sim, pid: number, char: CharacterId): void {
  const p = sim.players[pid]!, { items, kills, damage } = p;
  Object.assign(p, sim.newPlayer(pid, p.x, p.y, p.face, char), { items, kills, damage });
  rebuildStats(sim, p);
  p.hp = p.stats.maxHp;
  dropBelongings(sim, pid);
}

/** Full health and every weapon and ability ready */
export function refill(sim: Sim, pid: number): void {
  const p = sim.players[pid]!;
  p.alive = true;
  p.hp = p.stats.maxHp;
  p.weaponCd = [0, 0];
  p.abilityCd = [0, 0];
  p.mendCd = p.rush = p.lifeline = p.dose = 0;
  if (p.aside) p.ammo[0] = capacity(p.weapons[0].id);
  sim.fillWeapons(p);
}

/** Back to the start: players, enemies, switches and measurements. Players stay where they are. */
export function resetLab(sim: Sim): void {
  clearEnemies(sim);
  for (const p of opponents(sim)) removeOpponent(sim, p.id);
  setWave(sim, 1);
  sim.lab = new Lab();
  sim.god = false;
  sim.bn = 0;
  sim.grenades = [];
  sim.units = [];
  sim.zones = [];
  sim.barrels = [];
  sim.generator = null;
  sim.coins = [];
  endCrates(sim);
  for (const p of sim.players) if (!p.team) Object.assign(p, sim.newPlayer(p.id, p.x, p.y, p.face, p.char));
  sim.omen = gather(sim);
}
