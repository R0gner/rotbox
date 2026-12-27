/** An empty field for testing rules: one player in the middle who looks to the right, and zombies that neither move nor bite. */
import { climber } from '../../../src/sim/rung';
import type { AbilityId, CharacterId, WeaponId } from '../../../src/sim/content';
import { abilitySlot } from '../../../src/sim/content';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, type FormEvent, type GameEvent, type Player, type PlayerInput } from '../../../src/sim/sim';

/** The number behind a weapon may be a rung, see src/sim/rung.ts */
export interface Scene { sim: Sim; p: Player; events: GameEvent[]; run: (ticks: number, buttons?: number) => GameEvent[]; dummy: (x: number, y: number, hp?: number, type?: number) => number; hp: (id: number) => number; forms: (kind: number) => FormEvent[] }
export function scene(char: CharacterId, give: { weapon?: [WeaponId, number]; ability?: [AbilityId, number] }, seed = 5): Scene {
  const sim = new Sim(seed, 1, { characters: [char] }), p = sim.players[0]!, events: GameEvent[] = [];
  sim.map.solid.fill(0);
  sim.startWave();
  sim.toSpawn = 0;
  sim.barrels = [];
  sim.god = true;
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  p.stats.crit = 0;
  if (give.weapon) { p.weapons = [{ id: give.weapon[0], ...climber(give.weapon[1]) }, { id: 'machete', tier: 1 }]; sim.fillWeapons(p); }
  if (give.ability) p.abilities[abilitySlot(give.ability[0])] = { id: give.ability[0], tier: give.ability[1] };
  const dummy = (x: number, y: number, hp = 1e6, type = 0) => {
    sim.spawnZombie(type, x, y, 0);
    const i = sim.zn - 1;
    sim.zstun[i] = 1e6;
    sim.zhp[i] = sim.zmax[i] = hp;
    sim.zrise[i] = 0;
    return sim.zid[i]!;
  };
  // Far away, so that the wave does not end
  dummy(1e5, 1e5);
  const run = (ticks: number, buttons = 0) => {
    const from = events.length, input: PlayerInput = { mx: 0, my: 0, ax: 1, ay: 0, buttons };
    for (let n = 0; n < ticks; n++) { sim.events = []; sim.step([input]); events.push(...sim.events); }
    return events.slice(from);
  };
  const hp = (id: number) => { for (let i = 0; i < sim.zn; i++) if (sim.zid[i] === id) return sim.zhp[i]!; return 0; };
  return { sim, p, events, run, dummy, hp, forms: (kind) => events.filter((e): e is FormEvent => e.t === 'form' && e.kind === kind) };
}
export const FIRE = BTN_PRIMARY;
export const useOf = (id: AbilityId) => (abilitySlot(id) ? BTN_ABILITY2 : BTN_ABILITY1);
