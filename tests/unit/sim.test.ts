import { describe, expect, it } from 'vitest';
import { quantizeInput } from '../../src/net/protocol';
import { AutoAim } from '../../src/sim/autoaim';
import { botInput, botShop } from '../../src/sim/bot';
import { BURN, ITEMS, OFFERS, STRAFE_SLOW, WEAPONS, Z_BOSS, Z_WALKER, coinShare, RULES, early, waveCount, weaponAt, type WeaponDef, type WeaponId } from '../../src/sim/content';
import { COLS, GameMap, ROWS, TILE } from '../../src/sim/map';
import { Rng } from '../../src/sim/rng';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, PLAYER_RADIUS, Sim, type PlayerInput } from '../../src/sim/sim';
import { usual } from './usual';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };

/** Empty arena without reinforcements, so single rules can be checked. */
function lab(players = 1): Sim {
  const s = new Sim(1, players);
  for (const p of s.players) for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.map.solid.fill(0);
  s.barrels = [];
  s.toSpawn = 1e6;
  (s as unknown as { spawnStep: () => void }).spawnStep = () => {};
  s.step([idle, idle, idle, idle]); // release the buttons held at the start of the wave
  s.events = [];
  return s;
}

/** Until everybody is dead, this many ticks are over or this wave begins. look: once a second */
function play(seed: number, players: number, maxTicks: number, cap = Infinity, look?: (s: Sim) => void): Sim {
  const s = new Sim(seed, players);
  for (let t = 0; t < maxTicks && s.phase !== 'over' && s.wave < cap; t++) {
    s.events = [];
    if (t % 60 === 0) look?.(s);
    if (s.phase === 'shop') s.players.forEach((p) => botShop(s, p.id));
    else s.step(s.players.map((p) => botInput(s, p.id)));
  }
  return s;
}

describe('Controls and combat', () => {
  it('shots of others fly as far on an online client as the level of their weapon allows', () => {
    const s = lab(2);
    s.replica = true;
    for (const tier of [1, 4]) {
      s.bn = 0;
      s.players[1]!.weapons[0] = { id: 'pistol', tier };
      s.replayEvent({ t: 'shot', x: 300, y: 725, a: 0, weapon: 'pistol', player: 1 });
      expect(s.blife[0]! * weaponAt('pistol', tier).speed!).toBeCloseTo(weaponAt('pistol', tier).range!, 1);
    }
  });
  it('shoots in the moving direction', () => {
    const s = lab(), p = s.players[0]!;
    s.step([{ mx: 0, my: -1, buttons: BTN_PRIMARY }]);
    expect(p.face).toBeCloseTo(-Math.PI / 2);
    expect(s.bn).toBe(1);
    expect(s.bvy[0]!).toBeLessThan(-500);
    expect(Math.abs(s.bvx[0]!)).toBeLessThan(80);
  });

  it('keeps facing the same way when standing still', () => {
    const s = lab(), p = s.players[0]!;
    s.step([{ mx: -1, my: 0, buttons: 0 }]);
    s.step([idle]);
    expect(Math.abs(p.face)).toBeCloseTo(Math.PI);
  });

  it('the pistol kills a walker and pays every player', () => {
    const s = lab(2), p = s.players[0]!, share = coinShare(2, s.wave) / early(RULES.medium, 'count', s.wave);
    s.spawnZombie(Z_WALKER, p.x + 150, p.y, 0);
    for (let i = 0; i < 200; i++) s.step([{ mx: i < 60 ? 0.3 : 1, my: 0, buttons: BTN_PRIMARY }, idle]);
    expect(p.kills).toBe(1);
    expect(s.players.map((q) => q.money)).toEqual([expect.closeTo(1.12 * share), expect.closeTo(1.12 * share)]); // with the passive of the all-rounder
  });

  it('melee hits in front, not behind', () => {
    const s = lab(), p = s.players[0]!;
    s.spawnZombie(Z_WALKER, p.x + 60, p.y, 0);
    s.spawnZombie(Z_WALKER, p.x - 60, p.y, 0);
    const front = s.zhp[0]!, back = s.zhp[1]!;
    s.step([{ mx: 0.3, my: 0, buttons: 0 }]);
    s.step([{ mx: 0.3, my: 0, buttons: BTN_SECONDARY }]);
    for (let i = 0; i < 8; i++) s.step([{ mx: 0, my: 0, buttons: BTN_SECONDARY }]);
    expect(p.active).toBe(1);
    const hp = [...s.zhp.subarray(0, s.zn)];
    expect(hp).toContain(back);
    expect(hp.filter((h) => h === front).length).toBe(1);
  });

  it('walks backwards while shooting forwards, but slower', () => {
    const walk = (aim: Partial<PlayerInput>) => {
      const s = lab(), p = s.players[0]!, x = p.x;
      for (let i = 0; i < 30; i++) s.step([{ mx: -1, my: 0, ...aim, buttons: BTN_PRIMARY }]);
      return { way: x - p.x, face: p.face, bullet: s.bvx[0]! };
    };
    const back = walk({ ax: 1, ay: 0 }), ahead = walk({});
    expect(back.face).toBeCloseTo(0);
    expect(back.bullet).toBeGreaterThan(500);
    // A little more than the 0.7 of walking backwards: the recoil helps there and brakes ahead
    expect(back.way / ahead.way).toBeGreaterThan(0.7);
    expect(back.way / ahead.way).toBeLessThan(0.8);
  });

  /** Way of half a second in an empty arena. Degrees clockwise from up, null does not aim. */
  const wayOf = (mx: number, my: number, aim: number | null, over: (i: PlayerInput) => PlayerInput = (i) => i, prepare?: (s: Sim) => void) => {
    const s = lab(), p = s.players[0]!, a = ((aim ?? 0) * Math.PI) / 180;
    prepare?.(s);
    const { x, y } = p, input = over({ mx, my, buttons: 0, ...(aim === null ? {} : { ax: Math.sin(a), ay: -Math.cos(a) }) });
    for (let i = 0; i < 30; i++) s.step([input]);
    return Math.hypot(p.x - x, p.y - y);
  };

  it('is only at full speed towards the aim, sideways is as slow as backwards', () => {
    const full = wayOf(0, -1, null);
    expect(full).toBeCloseTo(104);
    for (const [angle, slow] of [[0, 0], [45, 0.5], [90, 1], [135, 1], [180, 1]] as const) {
      expect(wayOf(0, -1, angle) / full, `${angle} right`).toBeCloseTo(1 - STRAFE_SLOW * slow);
      expect(wayOf(0, -1, -angle) / full, `${angle} left`).toBeCloseTo(1 - STRAFE_SLOW * slow);
    }
    // Small corrections of the aim cost next to nothing, and it never gets faster on the way to the side
    expect(wayOf(0, -1, 10) / full).toBeGreaterThan(0.99);
    for (let angle = 0; angle < 180; angle += 5) expect(wayOf(0, -1, angle + 5), `${angle}`).toBeLessThanOrEqual(wayOf(0, -1, angle) + 1e-9);
  });

  it('two keys at once are not faster than one, neither offline nor online', () => {
    for (const over of [(i: PlayerInput) => i, quantizeInput]) {
      const full = wayOf(0, -1, null, over);
      for (const [mx, my] of [[-1, 0], [-1, -1], [1, -1], [1, 1], [-Math.SQRT1_2, -Math.SQRT1_2]] as const) expect(wayOf(mx, my, null, over), `${mx} ${my}`).toBeCloseTo(full);
      // The angle to the aim is all that counts: both keys straight towards it, or away from it
      expect(wayOf(-1, -1, -45, over)).toBeCloseTo(full);
      expect(wayOf(-1, -1, 180, over)).toBeCloseTo(wayOf(0, -1, 180, over));
      // Along a wall only the part that does not go into it is left
      const wall = (s: Sim) => {
        const p = s.players[0]!, row = Math.floor(p.y / TILE);
        for (let c = 0; c < COLS; c++) s.map.solid[(row - 1) * COLS + c] = 1;
        p.y = row * TILE + PLAYER_RADIUS;
      };
      expect(wayOf(-1, 0, null, over, wall)).toBeCloseTo(full);
      for (const mx of [-1, 1]) expect(wayOf(mx, -1, null, over, wall) / full).toBeLessThan(0.8);
    }
  });

  it('a dash follows the feet, not the eyes', () => {
    const s = lab(), p = s.players[0]!, x = p.x;
    for (let i = 0; i < 10; i++) s.step([{ mx: -1, my: 0, ax: 1, ay: 0, buttons: BTN_ABILITY1 }]);
    expect(p.x - x).toBeLessThan(-100);
  });

  it('automatic aiming turns to the nearest zombie, late and slowly', () => {
    const s = lab(), p = s.players[0]!, auto = new AutoAim();
    const run = (ticks: number, input = idle) => { for (let i = 0; i < ticks; i++) s.step([auto.apply(s, 0, input, input.ax !== undefined)]); };
    s.god = true;
    p.face = 0;
    s.spawnZombie(Z_WALKER, p.x - 300, p.y + 20, 0);
    s.spawnZombie(Z_WALKER, p.x + 520, p.y, 0);
    run(10);
    expect(p.face).toBeCloseTo(0);
    run(30);
    expect(Math.cos(p.face)).toBeGreaterThan(-0.9);
    run(40);
    expect(Math.cos(p.face)).toBeLessThan(-0.95);
    // Aiming by hand wins right away
    run(1, { ...idle, ax: 0, ay: -1 });
    expect(p.face).toBeCloseTo(-Math.PI / 2);
  });

  it('automatic aiming without a target faces where you walk', () => {
    const s = lab();
    s.step([new AutoAim().apply(s, 0, { mx: 0, my: 1, buttons: 0 }, false)]);
    expect(s.players[0]!.face).toBeCloseTo(Math.PI / 2);
    // The diagonal that the keyboard holds for a moment has to survive
    const held: PlayerInput = { mx: 1, my: 0, ax: 1, ay: -1, buttons: 0 };
    expect(new AutoAim().apply(s, 0, held, false)).toEqual(held);
  });

  it('the baseball bat is slow and does not push until it is upgraded', () => {
    const swing = (tier: number) => {
      const s = lab(), p = s.players[0]!;
      s.god = true;
      p.weapons[1] = { id: 'bat', tier };
      s.spawnZombie(Z_BOSS, p.x + 60, p.y, 0);
      s.step([{ mx: 0.21, my: 0, buttons: 0 }]);
      let swings = 0, push = 0;
      for (let i = 0; i < 180; i++) {
        s.events = [];
        s.step([{ mx: 0, my: 0, buttons: BTN_SECONDARY }]);
        swings += s.events.filter((e) => e.t === 'swing').length;
        push = Math.max(push, Math.hypot(s.zkx[0]!, s.zky[0]!));
      }
      return { swings, push };
    };
    const one = swing(1), four = swing(4);
    expect(one.swings).toBeLessThanOrEqual(4);
    expect(one.push).toBeLessThan(2);
    expect(four.swings).toBeGreaterThan(one.swings);
    expect(four.push).toBeGreaterThan(one.push * 5);
  });

  it('dash makes invulnerable and has a cooldown', () => {
    const s = lab(), p = s.players[0]!, x = p.x;
    s.spawnZombie(Z_WALKER, p.x + 40, p.y, 0);
    s.step([{ mx: 1, my: 0, buttons: BTN_ABILITY1 }]);
    for (let i = 0; i < 9; i++) s.step([{ mx: 1, my: 0, buttons: 0 }]);
    expect(p.x - x).toBeGreaterThan(100);
    expect(p.hp).toBe(100);
    expect(p.abilityCd[0]).toBeGreaterThan(2);
  });

  it('a grenade hits several zombies', () => {
    const s = lab(), p = s.players[0]!;
    for (let i = 0; i < 6; i++) s.spawnZombie(Z_WALKER, p.x + 260 + (i % 3) * 30, p.y + (i > 2 ? 25 : -25), 0);
    s.step([{ mx: 0.21, my: 0, buttons: BTN_ABILITY2 }]);
    for (let i = 0; i < 60; i++) s.step([idle]);
    expect(p.kills).toBeGreaterThanOrEqual(4);
  });

  it('zombies hurt players, who are then briefly invulnerable', () => {
    const s = lab(), p = s.players[0]!;
    for (let i = 0; i < 5; i++) s.spawnZombie(Z_WALKER, p.x + 20, p.y + i, 0);
    s.step([idle]);
    expect(p.hp).toBeLessThan(100);
    const hp = p.hp;
    for (let i = 0; i < 10; i++) s.step([idle]);
    expect(p.hp).toBe(hp);
  });
});

describe('Shop', () => {
  function shop(money: number): Sim {
    const s = lab();
    (s as unknown as { openShop: () => void }).openShop();
    s.players[0]!.money = money;
    return s;
  }

  it('offers five things, without first aid', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = new Sim(seed, 1);
      (s as unknown as { openShop: () => void }).openShop();
      expect(usual(s.players[0]!)).toHaveLength(OFFERS);
    }
  });

  it('sells health and gets more expensive', () => {
    const s = shop(500), p = s.players[0]!;
    p.hp = 20;
    const price = s.medkitPrice(p);
    expect(s.heal(0)).toBe(true);
    expect([p.hp, p.money]).toEqual([55, 500 - price]);
    expect(s.medkitPrice(p)).toBeGreaterThan(price);
    p.money = 1;
    expect(s.heal(0)).toBe(false);
    p.money = 500; p.ready = true;
    expect(s.heal(0)).toBe(false);
    p.ready = false; p.hp = 100;
    expect([s.heal(0), p.money]).toEqual([false, 500]);
  });

  it('items change stats, nothing works without money', () => {
    const s = shop(0), p = s.players[0]!;
    p.offers[1] = { kind: 'item', id: 'scope', rarity: 0, price: 10, sold: false };
    expect(s.buy(0, 1)).toBe(false);
    p.money = 10;
    expect(s.buy(0, 1)).toBe(true);
    expect(p.stats.ranged).toBe(ITEMS.scope.mods.ranged);
    expect(p.money).toBe(0);
    expect(s.buy(0, 1)).toBe(false);
  });

  it('a weapon goes into the chosen slot at its level, and the one that was there is gone with its experience', () => {
    const s = shop(1000), p = s.players[0]!;
    p.weapons[1].xp = 20;
    p.offers[1] = { kind: 'weapon', id: 'shotgun', tier: 2, rarity: 1, price: 10, sold: false };
    p.offers[2] = { kind: 'weapon', id: 'pistol', tier: 1, rarity: 0, price: 10, sold: false };
    expect(s.buy(0, 1, 1)).toBe(true);
    // Nobody carries the same one twice
    expect(s.buy(0, 2, 1)).toBe(false);
    expect(p.weapons).toEqual([{ id: 'pistol', tier: 1 }, { id: 'shotgun', tier: 2 }]);
  });

  it('starts only when everyone is ready', () => {
    const s = lab(2);
    (s as unknown as { openShop: () => void }).openShop();
    s.setReady(0, true);
    expect(s.phase).toBe('shop');
    s.setReady(1, true);
    expect(s.phase).toBe('wave');
    expect(s.wave).toBe(2);
  });
});

describe('Joining and leaving', () => {
  it('a latecomer appears next to a living teammate and gets catch-up money', () => {
    const s = lab(1);
    s.wave = 5;
    const p = s.addPlayer(1);
    expect(Math.hypot(p.x - s.players[0]!.x, p.y - s.players[0]!.y)).toBeLessThan(1);
    expect(p.money).toBeGreaterThan(50);
    expect(s.headcount).toBe(2);
  });

  it('nobody has to wait in the shop for a player who left', () => {
    const s = lab(2);
    (s as unknown as { openShop: () => void }).openShop();
    s.setReady(0, true);
    s.removePlayer(1);
    expect(s.phase).toBe('wave');
    expect(s.players[1]!.alive).toBe(false);
  });
});

describe('Arena', () => {
  it('every free tile is reachable', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const m = new GameMap(new Rng(seed));
      expect(m.props.length).toBeGreaterThan(12);
      m.updateFlow([{ x: (COLS / 2) * TILE, y: (ROWS / 2) * TILE }]);
      m.solid.forEach((solid, i) => { if (!solid) expect(m.dist[i]).toBeGreaterThanOrEqual(0); });
    }
  });
});

describe('Whole runs', () => {
  it('the same seed gives exactly the same run', () => {
    const a = play(7, 2, 9000), b = play(7, 2, 9000);
    expect([a.tick, a.wave, a.zn, a.players[0]!.x, a.players[1]!.damage]).toEqual([b.tick, b.wave, b.zn, b.players[0]!.x, b.players[1]!.damage]);
    expect(play(8, 2, 9000).players[0]!.damage).not.toBe(a.players[0]!.damage);
  });

  it('waves grow and weapons have sensible values', () => {
    // Waves with something new are smaller, everything in between grows
    for (let w = 1; w < 30; w++) expect(waveCount(w + 5, 1)).toBeGreaterThan(waveCount(w, 1));
    // Nearly everything a wire does is its fire
    for (const [id, w] of (Object.entries(WEAPONS) as [WeaponId, WeaponDef][]).filter(([id, d]) => d.damage > 0 && d.kind !== 'shield' && id !== 'waterpistol' && id !== 'chicken')) expect((w.damage * (w.pellets ?? 1) + (w.cat === 'wire' ? BURN[id]!.dps * BURN[id]!.seconds : 0)) / w.cooldown).toBeGreaterThan(25);
  });

  it('the bot survives several waves and nobody leaves the arena', () => {
    const waves: number[] = [];
    for (let seed = 1; seed <= 6; seed++) {
      // Up to the wave after the first boss. Everybody is looked at once a second, not only at the end.
      const outside: string[] = [], inside = (v: number, most: number) => v >= 0 && v <= most;
      const s = play(seed, 1, 60 * 60 * 12, 6, (s) => {
        for (let i = 0; i < s.zn; i++) if (!inside(s.zx[i]!, COLS * TILE) || !inside(s.zy[i]!, ROWS * TILE)) outside.push(`${s.time}: ${s.zx[i]} ${s.zy[i]}`);
      });
      expect(outside).toEqual([]);
      waves.push(s.wave);
    }
    console.log('Waves reached by the bot:', waves.join(', '));
    expect(Math.max(...waves)).toBeGreaterThanOrEqual(4);
  });

  it('2,000 zombies fit easily into a 60 Hz tick', () => {
    const s = lab(4);
    s.god = true;
    for (let i = 0; i < 2000; i++) s.spawnZombie(i % 5, 60 + (i % 60) * 38, 60 + Math.floor(i / 60) * 42, 0);
    // Only the time that this thread was really working, others may be using the machine as well
    const spent = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
    const n = 300, t0 = spent();
    for (let i = 0; i < n; i++) { s.events = []; s.step(s.players.map(() => idle)); }
    const ms = (spent() - t0) / n;
    console.log(`Simulation with 2,000 zombies: ${ms.toFixed(2)} ms per tick`);
    expect(ms).toBeLessThan(12);
  }, 30_000);
});
