/**
 * Measures how far the computer players get with every character, alone. Usage, from the root of the repository:
 *   npx vite build --ssr tools/strategies/characters.ts --outDir dist-characters --logLevel error && node dist-characters/server.mjs --seeds 48
 * Options:
 *   --chars tank,ninja   only these characters
 *   --skills hard        only these bots: easy, normal, hard
 *   --seeds 48           runs per combination, --first 1000 is the first seed. All combinations play the same arenas.
 *   --set CHARACTERS.tank.stats.maxHp=40,ABILITIES.vanish.cooldown=14   try out other numbers from content.ts without changing the file
 *   --json               one line per combination with all runs, for further calculations
 * Judge on seeds that were not used for tuning.
 */
import { Bots, type BotSkill } from '../../src/sim/bot';
import * as content from '../../src/sim/content';
import { Sim } from '../../src/sim/sim';
import { applyChanges, arg, listed, simulation } from './options';

const MAX_WAVE = 25;
interface Run { seed: number; wave: number; kills: number; minutes: number; uses: [number, number]; gear: string }

function play(char: content.CharacterId, skill: BotSkill, seed: number): Run {
  const sim = new Sim(seed, 1, { characters: [char] }), p = sim.players[0]!, bots = new Bots(seed);
  p.cpu = skill;
  const uses: Run['uses'] = [0, 0];
  while (sim.phase !== 'over' && sim.wave <= MAX_WAVE) {
    if (sim.phase === 'shop') bots.shop(sim);
    else sim.step(bots.drive(sim, [{ mx: 0, my: 0, buttons: 0 }]));
    for (const e of sim.events) if (e.t === 'ability') uses[content.abilitySlot(e.id)]++;
    sim.events = [];
  }
  const items = Object.entries(p.items).map(([id, n]) => `${id}${n}`);
  return { seed, wave: sim.wave, kills: p.kills, minutes: sim.time / 60, uses, gear: [...[...p.weapons, ...p.abilities].map((g) => `${g.id}${g.tier}`), ...items].join(' ') };
}

function report(char: string, skill: string, runs: Run[]): void {
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ char, skill, runs })); return; }
  const w = runs.map((r) => r.wave).sort((a, b) => a - b), n = w.length;
  const mean = (f: (r: Run) => number) => runs.reduce((s, r) => s + f(r), 0) / n, m = mean((r) => r.wave);
  const error = Math.sqrt(runs.reduce((s, r) => s + (r.wave - m) ** 2, 0) / Math.max(1, n - 1) / n);
  const share = (over: number) => `${Math.round((100 * w.filter((x) => x > over).length) / n)}%`;
  console.log([char.padEnd(9), skill.padEnd(7), `n ${n}`, `mean ${m.toFixed(1)} ±${error.toFixed(1)}`, `median ${w[n >> 1]}`, `p90 ${w[Math.min(n - 1, Math.floor(0.9 * n))]}`, `past 10: ${share(10)}`, `won: ${share(MAX_WAVE)}`,
    `kills ${mean((r) => r.kills).toFixed(0)}`, `uses/min ${[0, 1].map((i) => (mean((r) => r.uses[i]!) / mean((r) => r.minutes)).toFixed(1)).join(' ')}`].join('  '));
}

applyChanges();
await simulation();
const seeds = Number(arg('seeds', '48')), first = Number(arg('first', '1000'));
for (const skill of listed('skills', Object.keys(content.BOT_SKILLS) as BotSkill[]))
  for (const char of listed('chars', Object.keys(content.CHARACTERS) as content.CharacterId[]))
    report(char, skill, Array.from({ length: seeds }, (_, i) => play(char, skill, first + i * 7919)));
