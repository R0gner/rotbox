import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { describe, expect, it } from 'vitest';
import { Bots, type BotSkill } from '../../src/sim/bot';
import { BOT_SKILLS, Z_RUNNER, Z_WALKER, furyStart, type CharacterId, type WeaponId } from '../../src/sim/content';
import { addOpponent, openLab, setFrozen } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, TICK, angleDiff, type Offer, type PlayerInput } from '../../src/sim/sim';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const SKILLS = Object.keys(BOT_SKILLS) as BotSkill[];

function advance(s: Sim, bots: Bots, ticks: number): void {
  for (let t = 0; t < ticks && s.phase !== 'over'; t++) {
    s.events = [];
    if (s.phase === 'shop') bots.shop(s);
    else s.step(bots.drive(s, s.players.map(() => idle)));
  }
}
function game(seed: number, skills: BotSkill[], friendlyFire = false): Sim {
  const s = new Sim(seed, skills.length, { friendlyFire });
  s.players.forEach((p, i) => { p.cpu = skills[i]!; });
  return s;
}

describe('Computer players', () => {
  it('play the same for the same seed', () => {
    const play = () => {
      const s = game(11, ['easy', 'normal', 'hard'], true);
      advance(s, new Bots(11), 4000);
      return saveSim(s);
    };
    expect(JSON.stringify(play())).toBe(JSON.stringify(play()));
  });

  it('as a Vampire go for the blood, and do not spend all their money on first aid', () => {
    const s = new Sim(1, 1, { characters: ['vampire'] }), p = s.players[0]!, bots = new Bots(1);
    p.cpu = 'normal';
    s.map.solid.fill(0);
    s.barrels = [];
    s.toSpawn = 0;
    s.spawnZombie(Z_WALKER, p.x + 180, p.y, 0);
    advance(s, bots, 90);
    expect(p.active).toBe(0);
    s.openShop();
    Object.assign(p, { hp: p.stats.maxHp * 0.6, money: 40, offers: [] });
    bots.shop(s);
    expect(p.last.medkit).toBe(0);
  });

  it('buy first aid when they are hurt, whatever their skill, and none in the arena', () => {
    for (const skill of ['easy', 'normal', 'hard'] as const) for (const mode of ['waves', 'arena'] as const) {
      const s = new Sim(3, 2, { mode }), p = s.players[0]!;
      p.cpu = skill;
      s.openShop();
      Object.assign(p, { hp: p.stats.maxHp * 0.3, money: 12, offers: [] });
      new Bots(3).shop(s);
      expect(p.last.medkit > 0, `${skill} ${mode}`).toBe(mode === 'waves');
    }
  });

  it('get rid of a runner at their heels instead of aiming past it', () => {
    let bitten = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Sim(seed, 1, { characters: ['survivor'] }), p = s.players[0]!, bots = new Bots(seed);
      p.cpu = 'hard';
      p.weapons = [{ id: 'pistol', tier: 1 }, { id: 'smg', tier: 1 }];
      p.stats.maxHp = p.hp = 1000;
      s.map.solid.fill(0);
      s.barrels = [];
      s.toSpawn = 0;
      s.spawnZombie(Z_RUNNER, p.x + 24, p.y, 0);
      s.zrise[0] = 0;
      s.zmax[0] = s.zhp[0] = 60;
      for (let t = 0; t < 600 && s.zn; t++) { s.events = []; s.step(bots.drive(s, [idle]).map((i) => ({ ...i, buttons: i.buttons & (BTN_PRIMARY | BTN_SECONDARY) }))); bitten++; }
    }
    // Ticks until it is dead, on average
    expect(bitten / 12).toBeLessThan(200);
  });

  it('only buy weapons that are better than the one they give away', () => {
    const buys = (char: CharacterId, own: WeaponId, tier: number, id: WeaponId) => {
      const s = new Sim(1, 1, { characters: [char] }), p = s.players[0]!;
      p.cpu = 'normal';
      p.weapons[0] = { ...p.weapons[0], id: own, tier };
      s.openShop();
      p.money = 100;
      p.offers = [{ ...p.offers[0]!, kind: 'weapon', id, tier: 1, price: 30, sold: false } as Offer];
      new Bots(1).shop(s);
      return p.weapons[0].id === id;
    };
    // The bat in the other hand of the Bulldozer is cheaper still, but the sledgehammer would be gone
    expect(buys('tank', 'sledge', 1, 'hammer')).toBe(false);
    // Whoever has a tool has no other gun left for those who get close
    expect(buys('medic', 'rifle', 3, 'launcher')).toBe(false);
    expect(buys('medic', 'pistol', 1, 'rifle')).toBe(true);
    expect(buys('builder', 'hammer', 1, 'smg')).toBe(true);
  });

  it('take a wire instead of a blade, but keep what they can throw', () => {
    const buys = (char: CharacterId, second: WeaponId) => {
      const s = new Sim(1, 1, { characters: [char] }), p = s.players[0]!;
      p.cpu = 'normal';
      p.weapons[1] = { id: second, tier: 1 };
      s.openShop();
      p.money = 100;
      p.offers = [{ kind: 'weapon', id: 'twinwire', tier: 1, rarity: 1, price: 30, sold: false }];
      new Bots(1).shop(s);
      return p.weapons[1].id === 'twinwire';
    };
    expect([buys('survivor', 'bat'), buys('acrobat', 'machete'), buys('ninja', 'kunai')]).toEqual([true, true, false]);
  });

  it('as an Acrobat keep their speed instead of buying a heavy gun, others take it', () => {
    const buys = (char: CharacterId, id: WeaponId) => {
      const s = new Sim(3, 1, { characters: [char] }), p = s.players[0]!;
      p.cpu = 'normal';
      s.openShop();
      p.money = 100; // enough for a level of an ability as well
      p.offers = [{ kind: 'weapon', id, tier: 1, rarity: 2, price: 60, sold: false }];
      new Bots(1).shop(s);
      return p.weapons.some((w) => w.id === id);
    };
    expect([buys('acrobat', 'launcher'), buys('acrobat', 'minigun'), buys('acrobat', 'kunai'), buys('survivor', 'launcher')]).toEqual([false, false, true, true]);
  });

  it('go and get the last zombies when a wave takes too long', () => {
    const s = game(1, ['normal']), p = s.players[0]!, bots = new Bots(1);
    s.map.solid.fill(0);
    s.barrels = [];
    s.toSpawn = 0;
    s.internals = { ...s.internals, phaseT: furyStart(1) + 1 };
    Object.assign(p, { x: 300, y: 600 });
    s.spawnZombie(Z_WALKER, 1800, 600, 0);
    for (let t = 0; t < 300 && s.zn; t++) { s.zstun[0] = 1; advance(s, bots, 1); }
    expect(p.x).toBeGreaterThan(900);
  });

  it('do not use the random numbers of the run to think', () => {
    const s = game(3, ['easy', 'hard']), bots = new Bots(3);
    advance(s, bots, 300);
    const before = s.rng.state;
    for (let t = 0; t < 100; t++) bots.drive(s, []);
    expect(s.rng.state).toBe(before);
  });

  it('turn no faster than their skill allows', () => {
    for (const skill of SKILLS) {
      const s = game(5, [skill]), bots = new Bots(5);
      s.god = true;
      let face = s.players[0]!.face;
      for (let t = 0; t < 1500 && s.phase === 'wave'; t++) {
        advance(s, bots, 1);
        expect(Math.abs(angleDiff(s.players[0]!.face, face))).toBeLessThanOrEqual(BOT_SKILLS[skill].turn * TICK + 1e-6);
        face = s.players[0]!.face;
      }
    }
  });

  it('buy and get ready in the shop', () => {
    const s = game(9, ['easy', 'normal', 'hard']), bots = new Bots(9);
    (s as unknown as { openShop(): void }).openShop();
    for (const p of s.players) p.money = 200;
    bots.shop(s);
    expect([s.phase, s.wave]).toEqual(['wave', 2]);
    for (const p of s.players) expect(p.money, p.cpu!).toBeLessThan(200);
  });

  it('hold their fire while a friend is in the way', () => {
    const shots = (friendlyFire: boolean) => {
      const s = game(1, ['hard', 'hard'], friendlyFire), bots = new Bots(1);
      s.map.solid.fill(0);
      s.barrels = [];
      s.toSpawn = 0;
      s.spawnZombie(4, 1300, 800, 0);
      s.zstun[0] = 1e9;
      const [a, b] = s.players as [Sim['players'][0], Sim['players'][0]];
      let n = 0;
      for (let t = 0; t < 90; t++) {
        Object.assign(a, { x: 1000, y: 800 });
        Object.assign(b, { x: 1100, y: 800 });
        s.events = [];
        s.step([bots.drive(s, [])[0]!, idle]);
        n += s.events.filter((e) => e.t === 'shot' && e.player === 0).length;
      }
      return n;
    };
    expect(shots(false)).toBeGreaterThan(0);
    expect(shots(true)).toBe(0);
  });

  it('are kept in saved runs, old saves load without them', () => {
    const s = game(2, ['hard', 'easy'], true);
    s.players[0]!.cpu = null;
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    const back = loadSim(data)!;
    expect([back.friendlyFire, back.players.map((p) => p.cpu)]).toEqual([true, [null, 'easy']]);
    delete data.friendlyFire;
    for (const p of data.players) { delete p.cpu; delete p.team; }
    const old = loadSim(data)!;
    expect([old.friendlyFire, old.players.map((p) => [p.cpu, p.team])]).toEqual([false, [[null, 0], [null, 0]]]);
    data.players[1].cpu = 'godlike';
    expect(loadSim(data)).toBeNull();
  });

  it('as opponents hunt the player, and stand still when frozen', () => {
    const s = new Sim(1, 1);
    openLab(s);
    const bots = new Bots(1), foe = addOpponent(s, 'hard')!, me = s.players[0]!;
    setFrozen(s, true);
    const x = foe.x;
    advance(s, bots, 60);
    expect(foe.x).toBe(x);
    setFrozen(s, false);
    advance(s, bots, 600);
    expect(s.lab!.duel[1] > 0 || me.hp < me.stats.maxHp).toBe(true);
  });

  /** A hard bot in the middle of an empty arena with a ring of walkers around it */
  function surrounded(char: CharacterId, count = 10, radius = 70): Sim {
    const s = new Sim(4, 1, { characters: [char] }), p = s.players[0]!;
    p.cpu = 'hard';
    p.abilities[0].tier = 3;
    s.map.solid.fill(0);
    s.barrels = [];
    s.toSpawn = 0;
    for (let n = 0; n < count; n++) s.spawnZombie(Z_WALKER, p.x + Math.cos((n / count) * 6.28) * radius, p.y + Math.sin((n / count) * 6.28) * radius, 0);
    return s;
  }
  const around = (s: Sim, r = 150) => { const p = s.players[0]!; let n = 0; for (let i = 0; i < s.zn; i++) if (Math.hypot(s.zx[i]! - p.x, s.zy[i]! - p.y) < r) n++; return n; };
  /** Steps until the bot has used its utility */
  function untilUtility(s: Sim, bots: Bots): void {
    const p = s.players[0]!;
    for (let t = 0; t < 120 && p.abilityCd[0] <= 0; t++) advance(s, bots, 1);
    expect(p.abilityCd[0], 'used its utility').toBeGreaterThan(0);
  }

  it('teleport out of a crowd to a place with fewer zombies', () => {
    const s = surrounded('engineer');
    s.players[0]!.abilities[0] = { id: 'blink', tier: 3 };
    // More of them on one side
    for (let n = 0; n < 12; n++) s.spawnZombie(Z_WALKER, s.players[0]!.x + 260, s.players[0]!.y - 90 + n * 15, 0);
    expect(around(s)).toBe(10);
    untilUtility(s, new Bots(4));
    expect(around(s)).toBeLessThan(3);
  });

  it('roll before anybody is close enough to bite, to the side where nobody is', () => {
    const s = surrounded('acrobat'), p = s.players[0]!;
    // All of them on the right, an arm's length further away than teeth reach
    for (let i = 0; i < s.zn; i++) { s.zx[i] = p.x + 80 + i * 6; s.zy[i] = p.y + (i % 2 ? 1 : -1) * i * 9; }
    untilUtility(s, new Bots(4));
    expect(p.hp).toBe(p.stats.maxHp);
    expect(Math.cos(p.dashA)).toBeLessThan(0);
  });

  it('ram through the crowd around them', () => {
    const s = surrounded('tank'), bots = new Bots(4);
    untilUtility(s, bots);
    advance(s, bots, 30);
    expect(s.players[0]!.ram).toBe(0);
    expect(around(s)).toBeLessThan(5);
  });

  it('vanish in trouble, then neither shoot nor throw, reload and show up again', () => {
    const s = surrounded('ninja'), p = s.players[0]!, bots = new Bots(4), gun = 1;
    p.weapons[gun] = { id: 'pistol', tier: 1 };
    s.fillWeapons(p);
    p.ammo[gun as 0 | 1] = 0;
    untilUtility(s, bots);
    expect(p.vanish).toBeGreaterThan(0);
    const attack = BTN_PRIMARY | BTN_SECONDARY | BTN_ABILITY2;
    let ticks = 0;
    for (; p.vanish > 0 && ticks < 300; ticks++) {
      s.events = [];
      const [input] = bots.drive(s, []);
      expect(input!.buttons & attack).toBe(0);
      s.step([input!]);
    }
    expect(ticks).toBeGreaterThan(30);
    expect(p.ammo[gun as 0 | 1]).toBeGreaterThan(0);
  });

  describe('get further the more skilled they are', () => {
    // Capped, so that this stays quick: the bosses and what comes between them tell them apart
    const CAP = 32, SEEDS = 20, PARTS = 4;
    interface Game { skill: BotSkill; seed: number; cap: number }
    const name = ({ skill, seed }: Game) => `${skill} ${seed}`;
    const games = SKILLS.flatMap((skill) => Array.from({ length: SEEDS }, (_, i): Game => ({ skill, seed: i + 1, cap: CAP })));
    const waves = new Map<string, number>();
    let play: Promise<void>[] | null = null;
    // Sixty games are most of the time of all tests, so several threads share them. Each test waits for some, otherwise one would have to wait for all.
    const begin = (): Promise<void>[] => {
      const left = [...games], done = new Map<string, () => void>(), failed: ((e: Error) => void)[] = [];
      const all = games.map((g) => new Promise<void>((good, bad) => { done.set(name(g), good); failed.push(bad); }));
      // Whoever does not wait for it yet hears about it later
      for (const one of all) one.catch(() => undefined);
      const fail = (e: Error) => { for (const f of failed) f(e); };
      for (let i = Math.min(6, availableParallelism(), Number(process.env.ROTBOX_WORKERS ?? 6)); i > 0; i--) {
        const worker = new Worker(new URL('player.mjs', import.meta.url));
        worker.on('error', fail);
        worker.on('exit', (code) => { if (code) fail(new Error(`a thread has ended (${code})`)); });
        worker.on('message', (result: (Game & { wave: number }) | null) => {
          if (result) { waves.set(name(result), result.wave); done.get(name(result))!(); }
          worker.postMessage(left.shift() ?? null);
        });
      }
      return all;
    };
    const played = (from: number, to: number) => Promise.all((play ??= begin()).slice(from, to));

    for (const [k, skill] of SKILLS.entries()) for (let part = 0; part < PARTS; part++) it(`${skill}, part ${part + 1}`, async () => {
      const each = SEEDS / PARTS, from = k * SEEDS + part * each;
      await played(from, from + each);
      for (const g of games.slice(from, from + each)) expect(waves.get(name(g)), name(g)).toBeGreaterThan(0);
    }, 240_000);
    it('on average over all games', async () => {
      await played(0, games.length);
      const [easy, normal, hard] = SKILLS.map((skill) => games.filter((g) => g.skill === skill).reduce((sum, g) => sum + waves.get(name(g))!, 0) / SEEDS) as [number, number, number];
      expect(normal).toBeGreaterThan(easy + 1);
      expect(hard).toBeGreaterThan(normal + 1);
    }, 240_000);
  });
});
