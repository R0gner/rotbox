/**
 * Measures how far computer players get and what happens in every wave, over all characters. Usage, from the root of the repository:
 *   npx vite build --ssr tools/strategies/waves.ts --outDir dist-waves --logLevel error && node dist-waves/server.mjs --runs 100
 * That is for a few runs. Many of them: npm run measure -- --runs 800, with the same options, shares them between machines of GitHub.
 * Options:
 *   --skills normal      only these bots: easy, normal, hard
 *   --difficulty hard    easy, medium (without it) or hard
 *   --team 2             so many bots play together, 1 to 6
 *   --runs 100           runs per skill, --first 1000 is the first seed. The characters take turns.
 *   --chars tank,hunter  only these characters take turns
 *   --field new          a new field after every wave, after every boss (boss), or the same one for the run (without it)
 *   --theme graveyard    everything in this theme, or mixed. yard without it
 *   --set LATE.hp=0.02   try out other numbers from content.ts without changing the file
 *   --with bell          the first player of every run is offered this item in every second shop on top (--every 2) and buys it when
 *                        there is enough money, at most --most 99 times. Several of them, matches,pitch, take turns. For items with a catch, which computer players leave alone.
 *   --until 30           runs end when this wave is survived, 40 otherwise. Teams are compared sooner with 30, one player is not, see the README.
 *   --waves              a line for every wave as well
 *   --json               one line per run, for further calculations
 *   --part 2/8           only every eighth run, beginning with the second
 *   --skip 100           the first 100 runs of each skill are there already
 *   --processes 4        so many processes play, and each takes the next run from one list
 *   --from a.jsonl       plays nothing, reports what --json has said with the same options, all parts together
 *   --against b.jsonl    the same runs of another version, which are reported as well, with the difference
 *   --need               says only how many runs it takes, judged by these two, until the difference is off by no more than --within 0.5 waves
 */
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Bots, type BotSkill } from '../../src/sim/bot';
import { BOT_SKILLS, CHARACTERS, DIFFICULTIES, ENEMIES, ITEMS, ZOMBIES, WEAPONS, TRAIN, item, priceScale, type CharacterId, type ItemId, type WeaponId } from '../../src/sim/content';
import { FIELD_CHOICES, THEME_CHOICES } from '../../src/sim/fields';
import { trainAt } from '../../src/sim/fields/trains';
import { onTheWay } from '../../src/sim/coins';
import { formsAt } from '../../src/sim/forms';
import { PLACES, gearAt, learntTier, levelPrice, standing } from '../../src/sim/learning';
import { formAt, rungOf, tierIn } from '../../src/sim/rung';
import { Sim, TICK, type Player } from '../../src/sim/sim';
import { BLIND, defeats, enough, error, mean } from './compare';
import { applyChanges, arg, listed, simulation } from './options';

const MAX_WAVE = Number(arg('until', '40'));
const DIFFICULTY = DIFFICULTIES.find((d) => d === arg('difficulty', 'medium')) ?? (() => { throw new Error(`--difficulty is one of ${DIFFICULTIES.join(', ')}`); })();
const FIELD = FIELD_CHOICES.find((f) => f === arg('field', 'same')) ?? (() => { throw new Error(`--field is one of ${FIELD_CHOICES.join(', ')}`); })();
const THEME = THEME_CHOICES.find((f) => f === arg('theme', 'yard')) ?? (() => { throw new Error(`--theme is one of ${THEME_CHOICES.join(', ')}`); })();
/** A wave that takes this long will never end, the run stops there */
const MAX_WAVE_SECONDS = 1200;
/** From here on a wave is a late one */
const LATE_WAVE = 20;
/** Nobody is close when no zombie is within this distance, about half the screen */
const CLOSE = 500;

/** What somebody could do in a shop */
interface Till {
  money: number;
  /** Offers that can be paid one after the other, cheapest first, once one first aid kit is paid. The same with nothing but the coins of this wave. */
  can: number;
  fresh: number;
  /** Offers that cost no more than the money, and how many there are */
  within: number;
  offers: number;
  price: number;
  /** What really happened: spent on healing, spent on anything else, things bought, looks at other offers */
  healing: number;
  spent: number;
  bought: number;
  /** Of these the levels of the own gear, which are no offers. can, within and offers count those that can be bought as well. */
  levels?: number;
  rerolls: number;
}

interface Round {
  wave: number;
  seconds: number;
  /** Seconds without anybody close, and the longest stretch of them */
  quiet: number;
  gap: number;
  /** Share of the full health lost, per player */
  lost: number;
  coins: number;
  /** Value of the coins that were picked up while the wave was on, that still lay there at its end, and of those the ones that fell in the last two seconds */
  picked: number;
  lying: number;
  late: number;
  /** Value that was lost at the end, and the share of the full health that coins gave back, per player */
  gone: number;
  gathered: number;
  medkit: number;
  /** The shop after the wave, one entry per player */
  shop?: Till[];
  /** Damage by what did it, acid and explosions are 'other' */
  by: Record<string, number>;
  kinds: number[];
  /** How far everybody walked, per player */
  walked: number;
  /** Crates that came, that were opened, weapons taken out of them and hearts picked up, of everybody together */
  weaponCrates: number;
  medicalCrates: number;
  opened: number;
  taken: number;
  hearts: number;
  /** How far the closest player was from every weapon crate that was opened, and when it came. Summed up, divide by openedFar. */
  openedAt: number;
  landedAt: number;
  openedFar: number;
  /** Loot runners that came and were caught, and special barrels that went off */
  looters: number;
  caught: number;
  barrels: number;
  /** Supply drops that landed and were opened, generators there were and that were started. Older versions do not know them. */
  drops?: number;
  dropsOpened?: number;
  generators?: number;
  started?: number;
  /** Presents that bosses left, and those that were picked up */
  presents: number;
  awards: number;
  /** Eggs of the Brood Mother that were laid, and that hatched */
  eggs?: number;
  hatched?: number;
  /** Eggs that somebody destroyed while she was alive, and the seconds that she lived */
  broken?: number;
  mother?: number;
  /** Whether she got furious */
  mad?: number;
  /** Seconds that the Gravedigger lived, how often it broke out, hit with the shovel and how many loads of earth landed, and how many players each of these hurt */
  digger?: number;
  deeds?: Partial<Record<Deed, [number, number]>>;
  /** The hardest single hit as a share of the full health, and how many fell within two seconds after they had been as good as unhurt */
  hardest?: number;
  sudden?: number;
  /** On a field with tracks: how many trains passed, how many zombies they killed of all that died, whom of the players they hit and brought down */
  trains?: { passed: number; kills: number; of: number; hits: number; downs: number };
  /** Everybody by themselves, one entry per player */
  each?: Mate[];
}
type Deed = 'up' | 'blow' | 'thud';
/** What somebody went into a wave with, and what became of them */
interface Mate {
  /** Levels of both abilities and of both weapons, and which weapons */
  abilities: number[];
  tiers: number[];
  /** The level that the experience of each weapon is enough for, and that of each ability */
  learnt?: number[];
  skills?: number[];
  weapons: string[];
  /** The rung of each weapon, see src/sim/rung.ts: its level, and which of two forms it has */
  rungs?: number[];
  maxHp: number;
  armor: number;
  /** Seconds in which nothing could hurt them, and seconds in the middle of a ram. Older versions do not know them. */
  safe?: number;
  rammed?: number;
  /** Damage they did by its source, what brought them down the first time, and whether that was within two seconds */
  dealt: Record<string, number>;
  fell?: string;
  sudden?: boolean;
}
interface Run { skill: BotSkill; seed: number; chars: CharacterId[]; wave: number; minutes: number; rounds: Round[]; killer: string; bought: number; won: number; downs: number }

const cast = listed('chars', Object.keys(CHARACTERS) as CharacterId[]);

/** The kind that stands next to a hurt player, where the hit came from */
function culprit(sim: Sim, x: number, y: number): string {
  if (sim.clods.some((c) => c.x === x && c.y === y)) return 'digger';
  for (let i = 0; i < sim.zn; i++) if (sim.zx[i] === x && sim.zy[i] === y) return ENEMIES[sim.ztype[i]!]!;
  return 'other';
}

function play(chars: CharacterId[], skill: BotSkill, seed: number): Run {
  const sim = new Sim(seed, chars.length, { characters: chars, difficulty: DIFFICULTY, fields: FIELD, theme: THEME }), bots = new Bots(seed), rounds: Round[] = [];
  for (const p of sim.players) p.cpu = skill;
  let now!: Round, still = 0, killer = '', bought = 0, won = 0;
  const landed = new Map<string, number>(), closest = (x: number, y: number) => Math.min(...sim.players.filter((p) => p.alive).map((p) => Math.hypot(p.x - x, p.y - y)), 2900);
  const KINDS = ENEMIES as readonly string[], LOOTER = KINDS.indexOf('looter'), BROOD = KINDS.indexOf('brood'), DIGGER = KINDS.indexOf('digger'), EGG = KINDS.indexOf('egg');
  const lives = (type: number) => { for (let i = 0; i < sim.zn; i++) if (sim.ztype[i] === type && sim.zhp[i]! > 0) return true; return false; };
  const motherly = () => lives(BROOD), deed = (what: Deed) => ((now.deeds ??= {})[what] ??= [0, 0]);
  const begin = () => { now = { wave: sim.wave, seconds: 0, quiet: 0, gap: 0, lost: 0, coins: 0, picked: 0, lying: 0, late: 0, gone: 0, gathered: 0, medkit: 0, shop: [], by: {}, kinds: ZOMBIES.map(() => 0), walked: 0, weaponCrates: 0, medicalCrates: 0, opened: 0, taken: 0, hearts: 0, openedAt: 0, landedAt: 0, openedFar: 0, looters: 0, caught: 0, barrels: 0, presents: 0, awards: 0, drops: 0, dropsOpened: 0, generators: 0, started: 0, each: sim.players.map((p) => ({ abilities: p.abilities.map((a) => a.tier), tiers: p.weapons.map((x) => x.tier), learnt: p.weapons.map(learntTier), skills: p.abilities.map(learntTier), weapons: p.weapons.map((x) => x.id), rungs: p.weapons.map(rungOf), maxHp: Math.round(p.stats.maxHp), armor: Math.round(p.stats.armor), safe: 0, rammed: 0, dealt: {} })) }; landed.clear(); still = 0; rounds.push(now); if (sim.map.tracks.length) now.trains = { passed: 0, kills: 0, of: 0, hits: 0, downs: 0 }; };
  const hurt = sim.hurtPlayer.bind(sim);
  const unhurt = chars.map(() => 0);
  sim.hurtPlayer = (p: Player, dmg, x, y, by, how) => {
    const hp = p.hp, train = how?.push === TRAIN.throws && how.most === TRAIN.player, who = train ? 'train' : culprit(sim, x, y), was = p.alive;
    if (hp >= p.stats.maxHp * 0.95) unhurt[p.id] = sim.time;
    const real = hurt(p, dmg, x, y, by, how);
    if (p.hp < hp) now.by[who] = (now.by[who] ?? 0) + (hp - p.hp) / p.stats.maxHp / chars.length;
    if (train && now.trains) { now.trains.hits++; if (was && !p.alive) now.trains.downs++; }
    if (who === 'digger' && p.hp < hp) {
      const at = sim.zx.indexOf(x), state = sim.ztype[at] === DIGGER && sim.zy[at] === y ? sim.zstate[at]! : -1;
      deed(state < 0 ? 'thud' : state ? 'up' : 'blow')[1]++;
    }
    now.hardest = Math.max(now.hardest ?? 0, real / p.stats.maxHp);
    if (!p.alive) killer = who;
    const sudden = was && !p.alive && sim.time - unhurt[p.id]! <= 2, mate = now.each![p.id]!;
    if (sudden) now.sudden = (now.sudden ?? 0) + 1;
    if (was && !p.alive && !mate.fell) { mate.fell = who; mate.sudden = sudden; }
    return real;
  };
  const buy = sim.buy.bind(sim), reroll = sim.reroll.bind(sim), heal = sim.heal.bind(sim);
  sim.buy = (pid, index, slot) => {
    const o = sim.players[pid]!.offers[index], price = o?.price ?? 0, ok = buy(pid, index, slot), t = now.shop?.[pid];
    if (!ok || !o || !t) return ok;
    t.spent += price;
    t.bought++;
    return ok;
  };
  const level = sim.levelUp.bind(sim);
  sim.levelUp = (pid, place, rung) => {
    const price = levelPrice(sim, gearAt(sim.players[pid]!, place)), ok = level(pid, place, rung), t = now.shop?.[pid];
    if (!ok || !t) return ok;
    t.spent += price;
    t.bought++;
    t.levels = (t.levels ?? 0) + 1;
    return ok;
  };
  sim.heal = (pid) => {
    const price = sim.medkitPrice(sim.players[pid]!), ok = heal(pid), t = now.shop?.[pid];
    if (ok && t) t.healing += price;
    return ok;
  };
  sim.reroll = (pid) => {
    const ok = reroll(pid), t = now.shop?.[pid];
    if (ok && t) t.rerolls++;
    return ok;
  };
  const book = () => sim.players.forEach((p, i) => { now.each![i]!.dealt = Object.fromEntries(Object.entries(sim.phase === 'shop' ? p.last.by : p.round.by).map(([k, t]) => [k, Math.round(t.damage)] as const).filter(([, d]) => d > 0)); });
  begin();
  while (sim.phase !== 'over' && sim.wave <= MAX_WAVE) {
    if (sim.phase === 'shop') {
      now.lost = sim.players.reduce((n, p) => n + p.last.taken / p.stats.maxHp, 0) / chars.length;
      now.gathered = sim.players.reduce((n, p) => n + p.last.gathered / p.stats.maxHp, 0) / chars.length;
      now.coins = sim.players.reduce((n, p) => n + p.last.coins, 0) / chars.length;
      now.medkit = sim.medkitPrice(sim.players[0]!);
      if (extra.length && sim.wave % EVERY === 1 % EVERY && bought < MOST && buyExtra(sim, extra[bought % extra.length]!)) bought++;
      now.shop = sim.players.map((p) => till(sim, p));
      book();
      bots.shop(sim);
      begin();
      continue;
    }
    const from = sim.players.map((p) => [p.x, p.y] as const), fighting = sim.phase === 'wave' || sim.claim > 0;
    sim.step(bots.drive(sim, sim.players.map(() => ({ mx: 0, my: 0, buttons: 0 }))));
    const { trains } = now, train = trains && trainAt(sim.map, sim.rail);
    for (const e of trains ? sim.events : []) {
      if (e.t === 'train' && e.what === 'passes') trains!.passed++;
      if (e.t !== 'kill') continue;
      trains!.of++;
      // Whoever dies where it is right now
      if (train && !train.wait && e.y > train.top && e.y < train.bottom && e.x > Math.min(train.front, train.back) - 30 && e.x < Math.max(train.front, train.back) + 30) trains!.kills++;
    }
    for (const e of sim.events) if (e.t === 'spawn') now.kinds[e.type]!++;
    if (sim.wave % 5 === 0 && motherly()) now.mother = (now.mother ?? 0) + TICK;
    if (sim.wave % 5 === 0 && lives(DIGGER)) now.digger = (now.digger ?? 0) + TICK;
    for (const e of sim.events) {
      if (e.t === 'crate' && (e.open || e.kind !== 'supply')) now[e.open ? 'opened' : e.kind === 'weapon' ? 'weaponCrates' : 'medicalCrates']++;
      if (e.t === 'crate' && e.kind === 'supply') now[e.open ? 'dropsOpened' : 'drops']!++;
      if (e.t === 'generator' && e.how === 'starts') now.started!++;
      if (e.t === 'crate' && e.kind === 'weapon') {
        const at = `${Math.round(e.x)},${Math.round(e.y)}`;
        if (!e.open) landed.set(at, closest(e.x, e.y));
        if (e.open) { now.openedAt += closest(e.x, e.y); now.landedAt += landed.get(at) ?? 0; now.openedFar++; }
      }
      if (e.t === 'looter' && !e.gone) now.looters++;
      if (e.t === 'kill' && e.type === LOOTER) now.caught++;
      if (e.t === 'barrel') now.barrels++;
      if (e.t === 'trophy') now.presents++;
      if (e.t === 'award') now.awards++;
      if (e.t === 'brood' && e.what === 'lay') now.eggs = (now.eggs ?? 0) + 1;
      if (e.t === 'brood' && e.what === 'hatch') now.hatched = (now.hatched ?? 0) + 1;
      if (e.t === 'grave' && (e.what === 'up' || e.what === 'blow' || e.what === 'thud')) deed(e.what)[0]++;
      if (e.t === 'brood' && e.what === 'rage') now.mad = 1;
      if (e.t === 'kill' && e.type === EGG && motherly()) now.broken = (now.broken ?? 0) + 1;
      if (e.t === 'prize') now.taken++;
      if (e.t === 'healed') now.hearts++;
      if (e.t === 'coin' && fighting) now.picked += e.value;
    }
    if (sim.events.some((e) => e.t === 'cleared')) {
      now.gone = sim.events.reduce((n, e) => n + (e.t === 'cleared' ? e.lost : 0), 0);
      now.lying = now.gone + onTheWay(sim);
      for (const c of sim.coins) if (c.age < 2) now.late += c.value;
    }
    won += sim.events.filter((e) => e.t === 'bet' && e.won).length;
    sim.events = [];
    if (sim.phase !== 'wave') continue;
    now.seconds += TICK;
    if (sim.generator) now.generators = 1;
    sim.players.forEach((p, i) => { if (p.alive) now.walked += Math.hypot(p.x - from[i]![0], p.y - from[i]![1]) / chars.length; });
    for (const p of sim.players) {
      if (!p.alive) continue;
      const mate = now.each![p.id]!;
      if (p.invuln > 0) mate.safe! += TICK;
      if (p.ram > 0) mate.rammed! += TICK;
    }
    still = close(sim) ? 0 : still + TICK;
    if (still > 0) now.quiet += TICK;
    now.gap = Math.max(now.gap, still);
    if (now.seconds > MAX_WAVE_SECONDS) { killer = 'nobody, stalled'; break; }
  }
  book();
  return { skill, seed, chars, wave: sim.wave, minutes: sim.time / 60, rounds, killer, bought, won, downs: sim.players.reduce((n, p) => n + p.total.downs, 0) };
}

function till(sim: Sim, p: Player): Till {
  const levels = PLACES.map((n) => gearAt(p, n)).filter((g) => standing(sim, g) === 'open').map((g) => levelPrice(sim, g));
  const prices = [...p.offers.map((o) => o.price), ...levels].sort((a, b) => a - b);
  const pay = (money: number) => {
    let left = money - sim.medkitPrice(p), n = 0;
    for (const price of prices) if ((left -= price) >= 0) n++;
    return n;
  };
  return { money: p.money, can: pay(p.money), fresh: pay(p.last.coins), within: prices.filter((x) => x <= p.money).length, offers: prices.length, price: mean(prices), healing: 0, spent: 0, bought: 0, rerolls: 0 };
}

/** A shop does not always have what is to be measured */
function buyExtra(sim: Sim, id: ItemId): boolean {
  const p = sim.players[0]!, d = item(id);
  p.offers.push({ kind: 'item', id, rarity: d.rarity, price: Math.round(d.price * priceScale(sim.wave)), sold: false });
  const ok = sim.buy(0, p.offers.length - 1);
  p.offers.pop();
  return ok;
}

function close(sim: Sim): boolean {
  for (let i = 0; i < sim.zn; i++) if (sim.players.some((p) => p.alive && Math.hypot(sim.zx[i]! - p.x, sim.zy[i]! - p.y) < CLOSE)) return true;
  return false;
}

const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** The shop of a wave in one line */
function counter(all: Till[]): string {
  // Another version may not have counted that
  if (!all.length) return 'shop: unknown';
  const of = (f: (t: Till) => number, digits = 1) => mean(all.map(f)).toFixed(digits);
  return `shop: money ${of((t) => t.money, 0)} (median ${middle(all.map((t) => t.money))}), healing ${of((t) => t.healing, 0)}, can pay ${of((t) => t.can)} (median ${middle(all.map((t) => t.can))}), ${(100 * mean(all.map((t) => t.within / t.offers))).toFixed(0)}% of the offers within the money, mean price ${of((t) => t.price, 0)}, bought ${of((t) => t.bought)} (levels ${of((t) => t.levels ?? 0)}), rerolled ${of((t) => t.rerolls)}`;
}

function report(skill: string, runs: Run[]): void {
  const w = runs.map((r) => r.wave).sort((a, b) => a - b), n = w.length, m = mean(w);
  const reach = (wave: number) => `${Math.round((100 * w.filter((x) => x >= wave).length) / n)}%`;
  const killers = [...new Set(runs.map((r) => r.killer))].map((k) => [k, runs.filter((r) => r.killer === k).length] as const).sort((a, b) => b[1] - a[1]);
  console.log([`team ${runs[0]!.chars.length} ${skill.padEnd(7)}`, `n ${n}`, `mean ${m.toFixed(1)} ±${error(w).toFixed(1)}`, `median ${w[n >> 1]}`, `p25 ${w[n >> 2]}`, `p75 ${w[Math.floor(n * 0.75)]}`, `max ${w[n - 1]}`,
    `reach 5: ${reach(5)}`, `10: ${reach(10)}`, `15: ${reach(15)}`, `20: ${reach(20)}`, `30: ${reach(30)}`, `survive 20: ${reach(21)}`, `stopped after ${MAX_WAVE}: ${runs.filter((r) => r.wave > MAX_WAVE).length} (${reach(MAX_WAVE + 1)})`, `${mean(runs.map((r) => r.minutes)).toFixed(0)} min`, `killed by ${killers.map(([k, c]) => `${k} ${c}`).join(', ')}`].join('  '));
  console.log(`  per character: ${cast.map((c) => [c, runs.filter((r) => r.chars.includes(c)).map((r) => r.wave)] as const).filter(([, x]) => x.length).sort((a, b) => mean(b[1]) - mean(a[1])).map(([c, x]) => `${c} ${around(x).replace('+', '')}`).join(', ')}`);
  const rounds = runs.flatMap((r) => r.rounds.filter((x) => x.wave < r.wave));
  console.log(`  per wave survived: walked ${mean(rounds.map((r) => r.walked)).toFixed(0)}, ${mean(rounds.map((r) => r.seconds)).toFixed(0)} s, crates ${mean(rounds.map((r) => r.weaponCrates)).toFixed(1)} with weapons and ${mean(rounds.map((r) => r.medicalCrates)).toFixed(1)} medical, opened ${mean(rounds.map((r) => r.opened)).toFixed(1)}, weapons taken ${mean(rounds.map((r) => r.taken)).toFixed(1)}, hearts or packs ${mean(rounds.map((r) => r.hearts)).toFixed(1)}`);
  const sum = (of: (r: Round) => number) => rounds.reduce((all, r) => all + of(r), 0), far = sum((r) => r.openedFar) || 1;
  console.log(`  weapon crates: closest player ${(sum((r) => r.landedAt) / far).toFixed(0)} away when it came, ${(sum((r) => r.openedAt) / far).toFixed(0)} when it was opened; loot runners ${mean(rounds.map((r) => r.looters)).toFixed(2)} per wave, caught ${(sum((r) => r.caught) / (sum((r) => r.looters) || 1) * 100).toFixed(0)}%, special barrels ${mean(rounds.map((r) => r.barrels)).toFixed(1)}, presents of bosses picked up ${sum((r) => r.awards)} of ${sum((r) => r.presents)}`);
  const share = (a: number, b: number) => `${((100 * a) / (b || 1)).toFixed(0)}%`, all = rounds.length;
  console.log(`  supply drops in ${share(sum((r) => r.drops ?? 0), all)} of the waves, opened ${share(sum((r) => r.dropsOpened ?? 0), sum((r) => r.drops ?? 0))}; generators in ${share(sum((r) => r.generators ?? 0), all)}, started ${share(sum((r) => r.started ?? 0), sum((r) => r.generators ?? 0))}`);
  lengths(runs);
  railway(runs);
  forms(runs);
  if (!process.argv.includes('--waves')) return;
  levels(runs);
  for (let wave = 1; wave <= w[n - 1]!; wave++) {
    // Only waves that were survived
    const all = runs.flatMap((r) => r.rounds.filter((x) => x.wave === wave && x.wave < r.wave)), died = runs.filter((r) => r.wave === wave).length;
    if (!all.length) continue;
    const col = (f: (r: Round) => number, digits = 0) => mean(all.map(f)).toFixed(digits);
    // Those as well in which it ended
    const everyone = runs.flatMap((r) => r.rounds.filter((x) => x.wave === wave)), ends = runs.filter((r) => r.wave === wave).map((r) => r.rounds[r.rounds.length - 1]!.seconds);
    const hits = everyone.map((r) => 100 * (r.hardest ?? 0)).sort((a, b) => a - b);
    const falls = `hardest hit ${hits[hits.length >> 1]!.toFixed(0)}% (one in twenty ${hits[Math.floor(hits.length * 0.95)]!.toFixed(0)}%), fell within 2 s ${everyone.reduce((all, r) => all + (r.sudden ?? 0), 0)}${ends.length ? `, first end after ${Math.min(...ends).toFixed(0)} s` : ''}`;
    const by = [...ENEMIES.filter((k) => k !== 'looter' && k !== 'egg'), 'other', ...(all.some((r) => r.trains) ? ['train'] : [])].map((k) => `${k} ${col((r) => 100 * (r.by[k] ?? 0))}`).join(' ');
    console.log(`  wave ${String(wave).padStart(2)}  died ${died}/${died + all.length}  ${col((r) => r.seconds)} s, quiet ${col((r) => r.quiet)} s, longest ${col((r) => r.gap, 1)} s  lost ${col((r) => 100 * r.lost)}% (${by})  ${falls}  coins ${col((r) => r.coins)}  ${counter(all.flatMap((r) => r.shop ?? []))}, first aid costs ${col((r) => r.medkit)}  kinds ${ZOMBIES.map((_, k) => col((r) => r.kinds[k] ?? 0, 1)).join(' ')}${all.some((r) => r.eggs) ? `  eggs hatched ${col((r) => r.hatched ?? 0, 1)} of ${col((r) => r.eggs ?? 0, 1)}, destroyed ${col((r) => r.broken ?? 0, 1)}, she lived ${col((r) => r.mother ?? 0)} s and got furious in ${col((r) => 100 * (r.mad ?? 0))}%` : ''}${all.some((r) => r.digger) ? `  the Gravedigger lived ${col((r) => r.digger ?? 0)} s, ${(['up', 'blow', 'thud'] as const).map((d) => `${d} ${col((r) => r.deeds?.[d]?.[0] ?? 0, 1)} hurt ${col((r) => r.deeds?.[d]?.[1] ?? 0, 1)}`).join(', ')}` : ''}`);
  }
}

/** Waves that go on for long, those in which a run ended as well, and how much of a late one each character could not be hurt in */
function lengths(runs: Run[]): void {
  const all = runs.flatMap((r) => r.rounds.map((x) => ({ ...x, chars: r.chars }))), late = all.filter((x) => x.wave >= LATE_WAVE), over = (minutes: number) => all.filter((x) => x.seconds > minutes * 60).length;
  console.log(`  long waves: ${over(5)} over 5 minutes, ${over(10)} over 10, of ${all.length} (${late.length} from wave ${LATE_WAVE} on), the longest ${(Math.max(...all.map((x) => x.seconds)) / 60).toFixed(1)} minutes`);
  const shares = (c: CharacterId, of: (m: Mate) => number | undefined) => late.flatMap((x) => x.chars.flatMap((who, i) => { const s = who === c && x.seconds > 0 ? of(x.each![i]!) : undefined; return s === undefined ? [] : [(100 * s) / x.seconds]; }));
  const said = cast.flatMap((c) => { const safe = shares(c, (m) => m.safe), ram = shares(c, (m) => m.rammed); return safe.length ? [`${c} ${mean(safe).toFixed(0)}%${mean(ram) ? ` (in a ram ${mean(ram).toFixed(0)}%)` : ''}`] : []; });
  if (said.length) console.log(`  nothing could hurt them from wave ${LATE_WAVE} on: ${said.join(', ')} of a wave`);
}

/** What the trains did, in the waves in which a run ended as well */
function railway(runs: Run[]): void {
  const all = runs.flatMap((r) => r.rounds.flatMap((x) => (x.trains ? [{ ...x.trains, wave: x.wave }] : [])));
  if (!all.length) return;
  const say = (name: string, of: typeof all): void => {
    const sum = (f: (t: (typeof all)[number]) => number) => of.reduce((n, t) => n + f(t), 0), passed = sum((t) => t.passed) || 1;
    if (of.length) console.log(`  trains, ${name}: ${(passed / of.length).toFixed(1)} per wave, each killed ${(sum((t) => t.kills) / passed).toFixed(1)} zombies, ${((100 * sum((t) => t.kills)) / (sum((t) => t.of) || 1)).toFixed(0)}% of all that died; each hit ${(sum((t) => t.hits) / passed).toFixed(3)} players, ${sum((t) => t.hits)} altogether, and brought down ${sum((t) => t.downs)}`);
  };
  say('all waves', all);
  for (const [from, to] of [[1, 10], [11, 20], [21, 30], [31, 40]] as const) say(`wave ${from} to ${to}`, all.filter((t) => t.wave >= from && t.wave <= to));
  const downs = runs.reduce((n, r) => n + r.downs, 0);
  console.log(`  players went down ${downs} times, ${((100 * all.reduce((n, t) => n + t.downs, 0)) / (downs || 1)).toFixed(1)}% of them through a train`);
}

/** How good the gear is that everybody goes into a wave with: of the weapon with the higher level, of the other one, and of the abilities. In brackets what the experience is enough for. */
function levels(runs: Run[]): void {
  const mates = (wave: number) => runs.flatMap((r) => r.rounds.filter((x) => x.wave === wave).flatMap((x) => x.each ?? []));
  for (const wave of [2, 4, 6, 8, 10, 12, 14, 16, 18, 20]) {
    const all = mates(wave);
    if (!all.length) continue;
    const of = (f: (m: Mate) => number) => mean(all.map(f)).toFixed(1), high = (l: number[] = [0]) => Math.max(...l), low = (l: number[] = [0]) => Math.min(...l);
    console.log(`  levels before wave ${String(wave).padStart(2)}: better weapon ${of((m) => high(m.tiers))} (${of((m) => high(m.learnt))}), other ${of((m) => low(m.tiers))} (${of((m) => low(m.learnt))}), abilities ${of((m) => mean(m.abilities))}${all[0]!.skills ? ` (${of((m) => mean(m.skills!))})` : ''}`);
  }
}

/**
 * Weapons with two forms at a level: how many had which, and how far they came. Computer players choose by chance, so both forms meet the same
 * kind of runs, and any real difference comes from the form. Counted from the first wave with it, whatever becomes of the weapon later.
 */
function forms(runs: Run[]): void {
  for (const id of Object.keys(WEAPONS) as WeaponId[]) for (const level of [2, 3] as const) {
    if (formsAt(id, level).length < 2) continue;
    const taken: { wave: number; more: number }[][] = [[], []];
    for (const r of runs) for (let pid = 0; pid < r.chars.length; pid++) {
      for (const { wave, each } of r.rounds) {
        const mate = each?.[pid], at = mate?.weapons.indexOf(id) ?? -1, rung = mate?.rungs?.[at] ?? 0;
        if (tierIn(rung) < level) continue;
        taken[formAt(rung, level)]!.push({ wave, more: r.wave - wave });
        break;
      }
    }
    const all = taken[0]!.length + taken[1]!.length;
    if (all) console.log(`  ${id} ${'I'.repeat(level)}: ${taken.map((t, n) => `form ${'AB'[n]} ${t.length} times (${((100 * t.length) / all).toFixed(0)}%), first in wave ${mean(t.map((x) => x.wave)).toFixed(1)}, came to wave ${mean(t.map((x) => x.wave + x.more)).toFixed(1)}, ${around(t.map((x) => x.more))} waves with it`).join('; ')}`);
  }
}

/** a ±b */
function around(list: number[]): string {
  const m = mean(list);
  return `${m < 0 ? '' : '+'}${m.toFixed(1)} ±${error(list).toFixed(1)}`;
}
/** Both have played the same seeds, so every run is compared with its twin */
function difference(ours: Run[], theirs: Run[]): void {
  const by = ours.map((r, i) => r.wave - theirs[i]!.wave), count = (of: (d: number) => boolean) => by.filter(of).length;
  console.log(`difference  ${around(by)} waves, further in ${count((d) => d > 0)}, less far in ${count((d) => d < 0)}, equally far in ${count((d) => !d)} of ${by.length} runs`);
  const d = defeats(ours, theirs, MAX_WAVE);
  console.log(`  defeats x${d.ratio.toFixed(2)} (${d.low.toFixed(2)} to ${d.high.toFixed(2)}), ${Math.abs(d.clear).toFixed(1)} errors from none`);
  const stopped = [ours, theirs].map((l) => l.filter((r) => r.wave > MAX_WAVE).length / l.length);
  if (Math.max(...stopped) > BLIND) console.log(`  CAREFUL: ${stopped.map((s) => `${Math.round(100 * s)}%`).join(' and ')} were stopped after wave ${MAX_WAVE}. What they would have done after it is not in here, so the difference in waves looks smaller than it is. The defeats do not.`);
  console.log(`  per character: ${cast.map((c) => [c, by.filter((_, i) => ours[i]!.chars.includes(c))] as const).filter(([, d]) => d.length).map(([c, d]) => `${c} ${around(d)}`).join(', ')}`);
}
/** What --json has said, in the order in which it is played here */
function read(file: string, skill: BotSkill): Run[] {
  const all = new Map(readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Run).filter((r) => r.skill === skill).map((r) => [r.seed, r]));
  // There may be more of them, from a longer measurement
  return Array.from({ length: runs }, (_, i) => all.get(first + i * 7919) ?? (() => { throw new Error(`Run ${i + 1} of ${runs} with ${skill} bots is not in ${file}`); })());
}

applyChanges();
const extra = arg('with', '').split(',').filter((id): id is ItemId => Object.hasOwn(ITEMS, id)), EVERY = Number(arg('every', '2')), MOST = Number(arg('most', '99'));
const runs = Number(arg('runs', '48')), first = Number(arg('first', '1000')), team = Number(arg('team', '1'));
const [part, parts] = arg('part', '1/1').split('/').map(Number) as [number, number], from = arg('from', ''), against = arg('against', '');
const skip = Number(arg('skip', '0')), processes = Number(arg('processes', '1')), skills = listed('skills', Object.keys(BOT_SKILLS) as BotSkill[]);

/** Different neighbours every time around, so that not the same characters always play together. Nothing of it depends on how many runs there are. */
const one = (skill: BotSkill, i: number) => play(Array.from({ length: team }, (_, s) => cast[(i + s * (1 + Math.floor(i / cast.length))) % cast.length]!), skill, first + i * 7919);
type Turn = [skill: BotSkill, i: number];
const turns = (): Turn[] => skills.flatMap((skill) => Array.from({ length: Math.max(0, runs - skip) }, (_, n): Turn => [skill, skip + n])).filter((_, n) => n % parts === part - 1);

/** Gives the next run to whoever is free, until the list is empty. What a run is made of is its seed, so it does not matter who plays it. */
async function handOut(list: Turn[]): Promise<Run[]> {
  const left = [...list], done: Run[] = [];
  await Promise.all(Array.from({ length: Math.min(processes, left.length) }, () => new Promise<void>((over, failed) => {
    const player = fork(process.argv[1]!, [...process.argv.slice(2), '--worker'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    player.on('message', (run: Run | 'ready') => {
      if (run !== 'ready') done.push(run);
      const next = left.shift();
      if (next) player.send(next); else player.disconnect();
    });
    player.on('error', failed).on('exit', (code, signal) => (code === 0 ? over() : failed(new Error(`A process that plays ended with ${code ?? signal}`))));
  })));
  const at = (r: Run) => list.findIndex(([skill, i]) => skill === r.skill && first + i * 7919 === r.seed);
  return done.sort((a, b) => at(a) - at(b));
}

if (process.argv.includes('--need')) {
  const need = skills.map((skill) => { const ours = read(from, skill), theirs = read(against, skill); return enough(ours.map((r, i) => r.wave - theirs[i]!.wave), Number(arg('within', '0.5'))); });
  console.log(Math.max(...need));
  process.exit();
}
if (process.argv.includes('--worker')) {
  await simulation();
  process.on('message', ([skill, i]: Turn) => process.send!(one(skill, i)));
  // Nobody is there any more who has something to play
  process.on('disconnect', () => process.exit());
  process.send!('ready');
  await new Promise(() => {});
}
if (!from && processes < 2) await simulation();
const played = from ? [] : processes > 1 ? await handOut(turns()) : turns().map(([skill, i]) => one(skill, i));
for (const skill of skills) {
  const all = from ? read(from, skill) : played.filter((r) => r.skill === skill);
  if (process.argv.includes('--json')) { for (const r of all) console.log(JSON.stringify(r)); continue; }
  if (!all.length) continue;
  report(skill, all);
  if (!against) continue;
  const others = read(against, skill);
  console.log('against');
  report(skill, others);
  difference(all, others);
}
