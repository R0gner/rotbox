/** The game behind the menus. The page and tools/check/adapter.ts both play it from here, so what is looked at is what people see. */
import { botShop, type Bots } from './bot';
import type { PlayerInput, Sim } from './sim';

export const DEMO = { players: 2, wave: 3 };

/** Nobody can die, it never ends, and there is some life in it from the start */
export function startDemo(sim: Sim): void {
  sim.god = sim.endless = true;
  while (sim.wave < DEMO.wave) sim.startWave();
}
/** One step. Its players are no computer players for the rules: everybody is in the picture and the camera follows all of them. */
export function stepDemo(sim: Sim, bots: Bots): void {
  const { phase, crates, finds, generator } = sim;
  sim.step(sim.players.map((p): PlayerInput => bots.play(sim, p.id)));
  // Nobody sees a shop there
  if (sim.phase === 'shop') for (const p of sim.players) botShop(sim, p.id);
  // Nor does anything go away or come behind it: what lies or stands there after a wave is still there in the next one
  if (phase !== 'wave') Object.assign(sim, { crates, finds, generator });
}
