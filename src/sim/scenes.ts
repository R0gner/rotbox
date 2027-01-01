/**
 * The "try it" scenes of the lab: one click sets up the enemies that show what something is good for.
 * Like everything in lab.ts they change the simulation from the outside.
 */
import type { BotSkill } from './bot';
import { UNITS, Z_BLOATER, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, abilitySlot, weapon, type AbilityId, type CharacterId, type WeaponId, CHARACTERS } from './content';
import { addOpponent, addPatient, clearEnemies, opponents, patients, refill, removeOpponent, setFrozen, spawnGroup } from './lab';
import type { Sim } from './sim';
import { addUnit } from './units';

export interface Scene {
  /** [type of zombie, how many] */
  spawn: readonly (readonly [number, number])[];
  /** A computer player that hunts the player */
  opponent?: BotSkill;
  /** A friend lies there and needs a medic */
  patient?: boolean;
  /** A friend, played by the computer, fights along */
  friend?: boolean;
  /** Like spawn, but they lie there dead, and new ones follow */
  graves?: readonly (readonly [number, number])[];
  /** Poles of a Livewire, as seen from the player */
  poles?: readonly (readonly [number, number])[];
  /** Enemies stand still and do not attack */
  frozen?: boolean;
}

export const SCENES = {
  crowd: { spawn: [[Z_WALKER, 36], [Z_RUNNER, 8], [Z_BLOATER, 3]] },
  spitters: { spawn: [[Z_SPITTER, 9], [Z_WALKER, 6]] },
  brute: { spawn: [[Z_BRUTE, 1]] },
  mixed: { spawn: [[Z_WALKER, 10], [Z_RUNNER, 5], [Z_SPITTER, 2], [Z_BRUTE, 1]] },
  targets: { spawn: [[Z_WALKER, 12]], frozen: true },
  rescue: { spawn: [[Z_WALKER, 9]], patient: true },
  graveyard: { spawn: [[Z_WALKER, 14], [Z_RUNNER, 4], [Z_BRUTE, 1]], graves: [[Z_WALKER, 4], [Z_RUNNER, 3], [Z_SPITTER, 2], [Z_BLOATER, 1], [Z_BRUTE, 1]] },
  together: { spawn: [[Z_WALKER, 22], [Z_RUNNER, 5], [Z_BRUTE, 1]], friend: true },
  poles: { spawn: [[Z_WALKER, 26], [Z_RUNNER, 5], [Z_BRUTE, 1]], poles: [[0, -170], [230, 60], [-230, 60]] },
  duel: { spawn: [], opponent: 'normal' },
} as const satisfies Record<string, Scene>;
export type SceneId = keyof typeof SCENES;

/** Clears the arena and puts the enemies of a scene there. Killed enemies come back. Weapons, items and invulnerability stay. */
export function playScene(sim: Sim, pid: number, id: SceneId): void {
  const scene: Scene = SCENES[id];
  clearEnemies(sim);
  for (const p of opponents(sim)) removeOpponent(sim, p.id);
  for (const p of patients(sim)) sim.removePlayer(p.id);
  sim.bn = 0;
  sim.grenades = [];
  sim.units = [];
  sim.zones = [];
  sim.coins = [];
  refill(sim, pid);
  for (const [type, amount] of scene.spawn) spawnGroup(sim, pid, type, amount);
  const p = sim.players[pid]!;
  for (const [x, y] of scene.poles ?? []) {
    sim.map.collide(p.x + x, p.y + y, UNITS.pylon.radius);
    const u = addUnit(sim, p, 'pylon', sim.map.ox, sim.map.oy, 1);
    if (u) u.state = p.abilities[1].id === 'pylon' ? p.abilities[1].tier : 1;
  }
  sim.lab!.graves = scene.graves ?? [];
  setFrozen(sim, !!scene.frozen);
  sim.lab!.endless = true;
  if (scene.opponent) addOpponent(sim, scene.opponent);
  if (scene.patient) addPatient(sim);
  if (scene.friend) { const o = addPatient(sim); Object.assign(o, { alive: true, hp: o.stats.maxHp }); }
}

/** What shows best what a weapon does */
export function weaponScene(id: WeaponId): SceneId {
  const d = weapon(id);
  if (d.kind === 'shield') return 'spitters';
  if (id === 'defib') return 'rescue';
  if (d.kind === 'tool') return 'crowd';
  if (d.blast || d.flame || d.trail || (d.arc ?? 0) >= 2 || (d.pellets ?? 1) > 2) return 'crowd';
  if ((d.pierce ?? 0) >= 2) return 'targets';
  if (d.damage >= 60) return 'brute';
  return 'mixed';
}

/** Abilities that show best in another scene than the rest of their kind. The shield of a bash is up during the rush and stops spit. */
const OWN_SCENES: Partial<Record<AbilityId, SceneId>> = { bash: 'spitters', raise: 'graveyard', adrenaline: 'together', swing: 'poles', pylon: 'poles' };

/** Utilities are for getting away, so something has to be after the player */
export function abilityScene(id: AbilityId): SceneId {
  return OWN_SCENES[id] ?? (abilitySlot(id) === 0 ? 'mixed' : 'crowd');
}

export function characterScene(id: CharacterId): SceneId {
  if (id === 'medic') return 'rescue';
  if (id === 'livewire') return 'poles';
  if (id === 'necromancer') return 'graveyard';
  return (CHARACTERS[id].slots[1] as readonly string[]).includes('shield') ? 'spitters' : 'mixed';
}
