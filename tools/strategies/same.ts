/**
 * Plays with computer players and says a digest of everything that has happened: state and events. `npm run same` compares it with
 * origin/main, for whoever makes the simulation quicker without changing it.
 * Usage: node <out>/server.mjs --part 1/4 --ticks 5000
 */
import { createHash } from 'node:crypto';
import { Bots, type BotSkill } from '../../src/sim/bot';
import { CHARACTERS, type CharacterId } from '../../src/sim/content';
import { saveSim } from '../../src/sim/save';
import { Sim } from '../../src/sim/sim';
import { arg, simulation } from './options';

const cast = Object.keys(CHARACTERS) as CharacterId[], skills: BotSkill[] = ['hard', 'normal', 'hard', 'easy'];
interface Case { name: string; chars: CharacterId[]; skill: BotSkill; seed: number; wave: number; mode: 'waves' | 'arena' }
/** Every character alone and with others, from the first wave and from late ones that begin with a full purse, and some duels */
const cases: Case[] = cast.flatMap((_, i) => [1, 2, 3, 4].map((team) => {
  const chars = Array.from({ length: team }, (_, k) => cast[(i + k * 3) % cast.length]!), wave = [1, 14, 22, 8][(i + team) % 4]!, seed = 500 + i * 101 + team * 7919;
  const mode = team > 1 && (i + team) % 7 === 0 ? 'arena' : 'waves';
  return { name: `${mode} ${chars.join('+')} seed ${seed}${mode === 'waves' ? ` from wave ${wave}` : ''}`, chars, skill: skills[(i + team) % 4]!, seed, wave, mode };
}));

function digest({ chars, skill, seed, wave, mode }: Case, ticks: number): string {
  const sim = new Sim(seed, chars.length, { characters: chars, mode }), bots = new Bots(seed), hash = createHash('sha256');
  for (const p of sim.players) p.cpu = skill;
  if (mode === 'waves' && wave > 1) {
    sim.wave = wave - 1;
    // What bots have by then, about
    for (const p of sim.players) p.money = 260 * wave;
    sim.openShop();
  }
  for (let t = 0; t < ticks && sim.phase !== 'over'; t++) {
    if (sim.phase === 'shop') bots.shop(sim);
    if (sim.phase === 'goal') sim.goOn();
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    hash.update(JSON.stringify(sim.events));
    sim.events = [];
    if (t % 250 === 0) hash.update(JSON.stringify(saveSim(sim)));
  }
  hash.update(JSON.stringify(saveSim(sim)));
  return `${hash.digest('hex').slice(0, 24)}  ends in wave ${sim.wave} after ${sim.tick} ticks`;
}

await simulation();
const [part, parts] = arg('part', '1/1').split('/').map(Number) as [number, number], ticks = Number(arg('ticks', '5000'));
cases.forEach((c, i) => { if (i % parts === part - 1) console.log(`${c.name}: ${digest(c, ticks)}`); });
