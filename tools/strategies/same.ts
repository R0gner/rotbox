/**
 * Plays with computer players and says digests of everything that has happened: state and events. `npm run same` compares them with
 * origin/main, for whoever makes the simulation quicker without changing it, and asks `subject` for the step of the first difference.
 * Usage: node <out>/server.mjs --part 1/4 --ticks 5000
 */
import type { Subject } from 'couchgames-check/check';
import { createHash } from 'node:crypto';
import { Bots, type BotSkill } from '../../src/sim/bot';
import { CHARACTERS, type CharacterId } from '../../src/sim/content';
import { saveSim } from '../../src/sim/save';
import { Sim, type GameEvent } from '../../src/sim/sim';
import { arg, simulation } from './options';

const cast = Object.keys(CHARACTERS) as CharacterId[], skills: BotSkill[] = ['hard', 'normal', 'hard', 'easy'];
interface Case { name: string; chars: CharacterId[]; skill: BotSkill; seed: number; wave: number; mode: 'waves' | 'arena' }
/** So many steps are one digest */
export const BLOCK = 250;
/** Every character alone and with others, from the first wave and from late ones that begin with a full purse, and some duels */
export const cases: Case[] = cast.flatMap((_, i) => [1, 2, 3, 4].map((team) => {
  const chars = Array.from({ length: team }, (_, k) => cast[(i + k * 3) % cast.length]!), wave = [1, 14, 22, 8][(i + team) % 4]!, seed = 500 + i * 101 + team * 7919;
  const mode = team > 1 && (i + team) % 7 === 0 ? 'arena' : 'waves';
  return { name: `${mode} ${chars.join('+')} seed ${seed}${mode === 'waves' ? ` from wave ${wave}` : ''}`, chars, skill: skills[(i + team) % 4]!, seed, wave, mode };
}));

/** One game. step: what has happened in it, null: it is over */
function begin({ chars, skill, seed, wave, mode }: Case): { sim: Sim; step(): GameEvent[] | null } {
  const sim = new Sim(seed, chars.length, { characters: chars, mode }), bots = new Bots(seed);
  for (const p of sim.players) p.cpu = skill;
  if (mode === 'waves' && wave > 1) {
    sim.wave = wave - 1;
    // What bots have by then, about
    for (const p of sim.players) p.money = 260 * wave;
    sim.openShop();
  }
  return { sim, step() {
    if (sim.phase === 'over') return null;
    if (sim.phase === 'shop') bots.shop(sim);
    if (sim.phase === 'goal') sim.goOn();
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    const { events } = sim;
    sim.events = [];
    return events;
  } };
}

/** All of it, and the field as it stands there, however a version saves it. Whether a run changes its field is a setting and no state. */
function stateOf(sim: Sim) {
  const { fields: _, theme: _1, tour: _2, ...state } = saveSim(sim) as ReturnType<typeof saveSim> & { fields?: unknown; theme?: unknown; tour?: unknown }, { props, lamps, solid, dist } = sim.map;
  return { ...state, map: { props, lamps, solid: Array.from(solid), dist: Array.from(dist) } };
}

/** One digest for every block of steps, with all events in it and the state at its end */
function digest(c: Case, ticks: number): string {
  const { sim, step } = begin(c), blocks: string[] = [];
  for (let t = 0, over = false; t < ticks && !over;) {
    const hash = createHash('sha256');
    do {
      const events = step();
      over = !events;
      hash.update(JSON.stringify(events));
      t++;
    } while (t % BLOCK && t < ticks && !over);
    hash.update(JSON.stringify(stateOf(sim)));
    blocks.push(hash.digest('hex').slice(0, 12));
  }
  return JSON.stringify({ name: c.name, blocks, end: `ends in wave ${sim.wave} after ${sim.tick} ticks` });
}

/** The same games for `compare` of couchgames-sdk/check. setup: which one, and from which step on somebody looks: that is what takes time. */
export const subject: Subject<never> = {
  name: 'rotbox', step: 1000 / 60, plays: {}, kinds: {},
  begin({ setup }) {
    const { game, from } = setup as { game: number; from: number }, { sim, step } = begin(cases[game]!);
    let steps = 0, events: GameEvent[] | null = [];
    return { step() { events = step(); steps++; }, state: () => (steps < from ? {} : { ...stateOf(sim), events }) };
  },
};

const [part, parts] = arg('part', '0/0').split('/').map(Number) as [number, number];
if (parts) {
  await simulation();
  const ticks = Number(arg('ticks', '5000'));
  cases.forEach((c, i) => { if (i % parts === part - 1) console.log(digest(c, ticks)); });
}
