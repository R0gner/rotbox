/**
 * Trials for #225, way B: asking about balance with less work. Not the tool for it, see tools/strategies/waves.ts.
 *   npx vite build --ssr tools/strategies/trial.ts --outDir dist-trial --logLevel error && node dist-trial/server.mjs --way undying --runs 20
 *   --way undying        whole runs that go on when everybody has fallen: all of them stand up again, and it counts as a defeat
 *   --way single         only --span waves from each situation in the folder --from, --times times with other chance
 *   --way skip --table a.jsonl,b.jsonl  each wave of --only by itself. The ones before are not played: what they bring comes from runs of --way undying.
 *   --save 4,9 --to dir  keeps the situations in the shop after these waves
 *   --until, --team, --chars, --skills, --difficulty, --runs, --skip, --first, --set as in waves.ts, one skill only
 */
import { gzipSync, gunzipSync } from 'node:zlib';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Bots, type BotSkill } from '../../src/sim/bot';
import { BOT_SKILLS, CHARACTERS, DIFFICULTIES, bossesOf, isBossWave, rarestChance, waveBonus, type CharacterId } from '../../src/sim/content';
import { earns, lesson, xpOf } from '../../src/sim/learning';
import { Rng } from '../../src/sim/rng';
import { presents } from '../../src/sim/spoils';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type Player } from '../../src/sim/sim';
import { applyChanges, arg, listed, simulation } from './options';

const number = (name: string, fallback: number) => Number(arg(name, String(fallback)));
const UNTIL = number('until', 30), TEAM = number('team', 4), RUNS = number('runs', 10), SKIP = number('skip', 0), FIRST = number('first', 1000), SPAN = number('span', 1), TIMES = number('times', 1);
const skill = (listed('skills', Object.keys(BOT_SKILLS) as BotSkill[])[0] ?? 'normal'), difficulty = DIFFICULTIES.find((d) => d === arg('difficulty', 'medium'))!;
const cast = listed('chars', Object.keys(CHARACTERS) as CharacterId[]), SAVE = arg('save', '').split(',').filter(Boolean).map(Number), TO = arg('to', ''), FROM = arg('from', '');
const ONLY = arg('only', '').split(',').filter(Boolean);

interface Wave { w: number; lost: number[]; downs: number; defeats: number; /** health lost until the first defeat */ before: number; s: number; coins: number; tiers: number[]; money: number; ms: number; got?: Got[] }
/** What a wave has left somebody with: coins picked up without the bonus and without greed, health when the shop opens, and how much they have used each of their four things */
interface Got { c: CharacterId; pick: number; hp: number; used: number[] }

/** Plays until the wave after `until` begins, or until somebody would have lost without `undying` */
function go(sim: Sim, bots: Bots, until: number, undying: boolean, shopped: (sim: Sim, bots: Bots) => void): { waves: Wave[]; end: number } {
  const waves: Wave[] = [];
  let purse: number[] = [];
  let now: Wave | null = null, end = 0, cpu = process.cpuUsage().user;
  const begin = () => { purse = sim.players.map((p) => p.money); cpu = process.cpuUsage().user; now = { w: sim.wave, lost: [], downs: 0, defeats: 0, before: 0, s: 0, coins: 0, tiers: sim.players.flatMap((p) => p.weapons.map((x) => x.tier)), money: sim.players.reduce((n, p) => n + p.money, 0), ms: 0 }; };
  const close = (last: boolean) => {
    if (!now) return;
    // Whoever has lost has closed the round already
    const open = last && sim.phase !== 'over';
    now.lost = sim.players.map((p) => +((open ? p.round : p.last).taken / p.stats.maxHp).toFixed(3));
    if (!now.defeats) now.before = now.lost.reduce((a, b) => a + b, 0);
    now.coins = sim.players.reduce((n, p) => n + (open ? p.round : p.last).coins, 0);
    if (!last) now.got = sim.players.map((p, i) => ({ c: p.char, pick: Math.round((p.money - purse[i]!) / (1 + p.stats.greed / 100) - waveBonus(sim.wave)), hp: +(p.hp / p.stats.maxHp).toFixed(2), used: p.used.map((u) => +u.toFixed(3)) }));
    now.ms = Math.round((process.cpuUsage().user - cpu) / 1000);
    now.s = +now.s.toFixed(1);
    waves.push(now);
    now = null;
  };
  const hurt = sim.hurtPlayer.bind(sim);
  sim.hurtPlayer = (p: Player, ...rest) => {
    const was = p.alive, real = hurt(p, ...rest);
    if (was && !p.alive && now) now.downs++;
    if (!was || p.alive || sim.players.some((o) => o.alive) || !now) return real;
    if (!now.defeats++) now.before = +sim.players.reduce((n, o) => n + o.round.taken / o.stats.maxHp, 0).toFixed(3);
    end ||= sim.wave;
    if (undying) for (const o of sim.players) { o.alive = true; o.hp = o.stats.maxHp; o.invuln = 2; }
    return real;
  };
  if (sim.phase === 'wave') begin();
  while (sim.phase !== 'over') {
    if (sim.phase === 'shop') {
      close(false);
      shopped(sim, bots);
      if (sim.wave >= until) break;
      bots.shop(sim);
      sim.events = [];
      begin();
      continue;
    }
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    sim.events = [];
    if (sim.phase === 'wave' && now && (now as Wave).s > 1200) { end ||= sim.wave; break; }
    if (sim.phase === 'wave') now!.s += TICK;
  }
  close(true);
  return { waves, end: end || until + 1 };
}

/** Waves that nobody plays: everybody gets what somebody with the same character got in that wave in an earlier run. What they buy with it is up to this version. */
function skip(sim: Sim, bots: Bots, waves: number, table: Map<string, Got[]>, seed: number): void {
  while (sim.wave <= waves) {
    const luck = new Rng(Math.imul(seed ^ (sim.wave * 7907), 0x9e3779b1));
    for (const p of sim.players) {
      const got = luck.pick(table.get(`${sim.wave} ${p.char}`)!);
      p.money += Math.round(got.pick * (1 + p.stats.greed / 100));
      p.hp = got.hp * p.stats.maxHp;
      [...p.weapons, ...p.abilities].forEach((w, i) => { if (got.used[i]! > 0) (w as { xp?: number }).xp = xpOf(w) + earns(w, sim.wave, lesson(got.used[i]!)); });
    }
    if (isBossWave(sim.wave)) for (const _ of bossesOf(sim.wave)) {
      const p = luck.pick(sim.players), rarest = luck.next() < rarestChance(sim.wave, p.stats.luck), all = presents(p, rarest ? 3 : 2);
      sim.giveItem(p, luck.pick(all.length ? all : presents(p, rarest ? 2 : 3)));
    }
    sim.toSpawn = 0;
    sim.openShop();
    bots.shop(sim);
    sim.events = [];
  }
}
/** From runs of --way undying */
function recorded(files: string[]): Map<string, Got[]> {
  const table = new Map<string, Got[]>();
  for (const f of files) for (const line of readFileSync(f, 'utf8').split('\n').filter(Boolean)) for (const w of (JSON.parse(line) as { waves: Wave[] }).waves) for (const g of w.got ?? []) {
    const key = `${w.w} ${g.c}`;
    table.set(key, [...(table.get(key) ?? []), g]);
  }
  return table;
}
const company = (i: number) => Array.from({ length: TEAM }, (_, s) => cast[(i + s * (1 + Math.floor(i / cast.length))) % cast.length]!);

function single(): void {
  const files = readdirSync(FROM).filter((f) => f.endsWith('.gz') && (!ONLY.length || ONLY.includes(f.split('-')[0]!))).sort();
  for (let t = SKIP; t < SKIP + TIMES; t++) for (const f of files) {
    const { sim: saved, minds } = JSON.parse(gunzipSync(readFileSync(`${FROM}/${f}`)).toString()), sim = loadSim(saved);
    if (!sim) throw new Error(`${f} cannot be loaded`);
    const seed = FIRST + t * 7919;
    sim.rng.state = Math.imul(seed, 0x9e3779b1) >>> 0;
    const bots = new Bots(seed).remember(sim, minds.map(([pid, mind]: [number, object]) => [pid, { ...mind, rng: Math.imul(seed + pid, 0x85ebca6b) >>> 0 }]));
    const { waves, end } = go(sim, bots, sim.wave + SPAN, false, () => {});
    console.log(JSON.stringify({ f, t, chars: sim.players.map((p) => p.char), end, waves }));
  }
}
function skipped(): void {
  // Every wave of --only by itself, after as many skipped ones as it takes
  const table = recorded(arg('table', '').split(','));
  for (let i = SKIP; i < SKIP + RUNS; i++) for (const wave of ONLY.map(Number)) {
    const seed = FIRST + i * 7919, chars = company(i), sim = new Sim(seed, TEAM, { characters: chars, difficulty, fields: 'same', theme: 'yard' }), bots = new Bots(seed);
    for (const p of sim.players) p.cpu = skill;
    const cpu = process.cpuUsage().user;
    skip(sim, bots, wave - 1, table, seed);
    const paper = Math.round((process.cpuUsage().user - cpu) / 1000), items = sim.players.map((p) => Object.values(p.items).reduce((a, b) => a + b, 0));
    // The same chance for whoever plays this wave, whatever the shops took
    sim.rng.state = Math.imul(seed ^ wave, 0x85ebca6b) >>> 0;
    const { waves, end } = go(sim, new Bots(seed), wave - 1 + SPAN, false, () => {});
    console.log(JSON.stringify({ seed, chars, from: wave, end, paper, items, waves: waves.map(({ got: _, ...w }) => w) }));
  }
}
function whole(undying: boolean): void {
  for (let i = SKIP; i < SKIP + RUNS; i++) {
    const seed = FIRST + i * 7919, chars = company(i);
    const sim = new Sim(seed, TEAM, { characters: chars, difficulty, fields: 'same', theme: 'yard' }), bots = new Bots(seed);
    for (const p of sim.players) p.cpu = skill;
    const { waves, end } = go(sim, bots, UNTIL, undying, (s, b) => {
      if (TO && SAVE.includes(s.wave)) writeFileSync(`${TO}/${String(s.wave).padStart(2, '0')}-${i}.gz`, gzipSync(JSON.stringify({ sim: saveSim(s), minds: b.minds })));
    });
    console.log(JSON.stringify({ seed, chars, end, waves }));
  }
}

applyChanges();
await simulation();
if (TO) mkdirSync(TO, { recursive: true });
const ways: Record<string, () => void> = { undying: () => whole(true), whole: () => whole(false), single, skip: skipped };
const way = ways[arg('way', 'undying')];
if (!way) throw new Error(`--way is one of ${Object.keys(ways).join(', ')}`);
way();
