/** What the evening of Couchgames is told about a match that was played to its end, see "Results" in docs/platform.md of couchgames-gg/couchgames. */
import type { Result } from 'couchgames-sdk';
import { leaders } from './sim/arena';
import type { Sim } from './sim/sim';

/** For a round: whoever wins it, and somebody average */
const ROUND = 100, AVERAGE = 50;

/** match: an id of its own for every run. people: by player id who it is for the lobby, null for bots. null: not over, or it was stopped before the end. */
export function resultOf(sim: Sim, match: string, people: readonly (string | null)[]): Result | null {
  const here = sim.players.flatMap((p) => { const id = people[p.id]; return id && !p.gone ? [{ id, pid: p.id }] : []; });
  if (sim.lab || !here.length || (sim.phase !== 'over' && sim.phase !== 'goal')) return null;
  const { arena, wave } = sim;
  // At the goal everybody has won. Whether they go on after that changes nothing.
  if (!arena) return { match, together: true, rounds: wave, points: Object.fromEntries(here.map(({ id }) => [id, AVERAGE * wave])), winners: sim.phase === 'goal' ? here.map(({ id }) => id) : [] };
  const best = leaders(sim);
  if (wave < arena.rounds || best.length > 1) return null; // the others have gone
  // Whoever does not win a round shares what is left of the average, so it is the same for two and for six, whatever bots are among them
  const all = sim.players.filter((p) => !p.gone).length, other = all > 1 ? (AVERAGE * all - ROUND) / (all - 1) : 0;
  const points = here.map(({ id, pid }): [string, number] => { const won = arena.wins[pid] ?? 0; return [id, Math.round(ROUND * won + other * (wave - won))]; });
  return { match, together: false, rounds: wave, points: Object.fromEntries(points), winners: here.filter(({ pid }) => pid === best[0]!.id).map(({ id }) => id) };
}
