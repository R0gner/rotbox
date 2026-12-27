/**
 * Measures how far simple strategies get. Usage, from the root of the repository:
 *   npx vite build --ssr tools/strategies/bench.ts --outDir dist-bench --logLevel error && node dist-bench/server.mjs --seeds 40 --only stand-and-spin
 * --first 1000 is the first seed, --char ninja plays every strategy with that character instead of its own.
 * --set FURY.after=60 tries out other numbers from content.ts without changing the file.
 * All strategies play the same arenas. The bench enforces human limits, so a strategy cannot win through perfect reactions.
 */
import { drawNext } from '../../src/sim/forms';
import { AutoAim } from '../../src/sim/autoaim';
import { botInput, botShop } from '../../src/sim/bot';
import { CHARACTERS, DEFAULT_CHARACTER, type CharacterId } from '../../src/sim/content';
import { canLevel } from '../../src/sim/learning';
import { BTN_ABILITY1, BTN_ABILITY2, Sim, TICK, type PlayerInput } from '../../src/sim/sim';
import { applyChanges, arg, simulation } from './options';
import type { Decision, Strategy } from './types';

/** Ticks between two decisions, 0.15 s */
const DECIDE = 9;
/** Ticks until a decision takes effect, 0.2 s like the reaction of a person */
const REACT = 12;
const MAX_WAVE = 25;
const MAX_WAVE_SECONDS = 420;
const TAPS = BTN_ABILITY1 | BTN_ABILITY2;
const EIGHTH = Math.PI / 4;

export interface Run { wave: number; kills: number; minutes: number; end: 'dead' | 'stalled' | 'won'; build: string }

export function play(strategy: Strategy, seed: number, char: CharacterId = strategy.char ?? DEFAULT_CHARACTER): Run {
  const sim = new Sim(seed, 1, { characters: [char] }), p = sim.players[0]!, mind = strategy.create(), aimer = new AutoAim();
  sim.endless = true;
  const idle: Decision = { mx: 0, my: 0, buttons: 0 };
  const queue: { at: number; d: Decision }[] = [];
  let now = idle, fresh = false, waveStart = 0, wave = 1, spin = 0;
  let end: Run['end'] = 'dead';
  while (sim.phase !== 'over') {
    if (sim.phase === 'shop') {
      // The next levels of the own gear are no offers. These players are from before that, so all of them buy what they can
      for (const place of [0, 1, 2, 3] as const) if (canLevel(sim, sim.players[0]!, place)) sim.levelUp(0, place, place < 2 ? drawNext(sim.players[0]!.weapons[place as 0 | 1], sim.rng) : undefined);
      mind.shop(sim);
      if ((sim.phase as string) === 'shop') sim.setReady(0, true);
      queue.length = 0;
      now = idle;
      continue;
    }
    if (sim.wave !== wave) { wave = sim.wave; waveStart = sim.time; }
    if (sim.wave > MAX_WAVE) { end = 'won'; break; }
    if (sim.time - waveStart > MAX_WAVE_SECONDS) { end = 'stalled'; break; }
    if (sim.tick % DECIDE === 0) queue.push({ at: sim.tick + REACT, d: mind.decide(sim) });
    if (queue.length && queue[0]!.at <= sim.tick) { now = queue.shift()!.d; fresh = true; }
    // Abilities are tapped: pressed for one tick per decision
    const input: PlayerInput = { mx: now.mx, my: now.my, buttons: fresh ? now.buttons : now.buttons & ~TAPS };
    fresh = false;
    let aim: number | undefined;
    if (now.spin) aim = spin += now.spin * TICK;
    if (!now.spin && now.aim !== undefined) aim = spin = Math.round(now.aim / EIGHTH) * EIGHTH;
    if (aim !== undefined) { input.ax = Math.cos(aim); input.ay = Math.sin(aim); }
    sim.step([strategy.autoAim ? aimer.apply(sim, 0, input, aim !== undefined) : input]);
    sim.events = [];
  }
  const gear = [...p.weapons, ...p.abilities].map((g) => `${g.id}${g.tier}`).join(' ');
  return { wave: sim.wave, kills: p.kills, minutes: sim.time / 60, end, build: gear };
}

/** The computer player of the game, without the human limits, for comparison */
function playGameBot(seed: number, char: CharacterId = DEFAULT_CHARACTER): Run {
  const sim = new Sim(seed, 1, { characters: [char] }), p = sim.players[0]!;
  sim.endless = true;
  while (sim.phase !== 'over' && sim.wave <= MAX_WAVE) {
    if (sim.phase === 'shop') botShop(sim, 0);
    else sim.step([botInput(sim, 0)]);
    sim.events = [];
  }
  return { wave: sim.wave, kills: p.kills, minutes: sim.time / 60, end: sim.phase === 'over' ? 'dead' : 'won', build: '' };
}

const modules = import.meta.glob<{ default: Strategy[] }>('./players/*.ts', { eager: true });
const strategies = Object.values(modules).flatMap((m) => m.default);
const seeds = Number(arg('seeds', '40')), first = Number(arg('first', '1000')), only = arg('only', '').split(',').filter(Boolean);
const wish = arg('char', '');
if (wish && !Object.hasOwn(CHARACTERS, wish)) throw new Error(`No such character: ${wish}`);
const char = wish ? (wish as CharacterId) : undefined;

function report(name: string, runs: Run[]): void {
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ name, runs })); return; }
  const w = runs.map((r) => r.wave).sort((a, b) => a - b), at = (q: number) => w[Math.min(w.length - 1, Math.floor(q * w.length))]!;
  const past = (n: number) => `${Math.round((100 * w.filter((x) => x > n).length) / w.length)}%`;
  const mean = (f: (r: Run) => number) => runs.reduce((s, r) => s + f(r), 0) / runs.length;
  const best = runs.reduce((a, b) => (b.wave > a.wave ? b : a));
  console.log([name.padEnd(28), `mean ${mean((r) => r.wave).toFixed(1)}`, `median ${at(0.5)}`, `p90 ${at(0.9)}`, `max ${w.at(-1)}`, `past 5: ${past(5)}`, `past 10: ${past(10)}`,
    `kills ${mean((r) => r.kills).toFixed(0)}`, `min ${mean((r) => r.minutes).toFixed(1)}`, `stalled ${runs.filter((r) => r.end === 'stalled').length}`, `best: ${best.build}`].join('  '));
}

applyChanges();
await simulation();
const range = Array.from({ length: seeds }, (_, i) => first + i * 7919);
if (!only.length || only.includes('game-bot')) report('game-bot', range.map((seed) => playGameBot(seed, char)));
for (const s of strategies) if (!only.length || only.includes(s.name)) report(s.name, range.map((seed) => play(s, seed, char)));
