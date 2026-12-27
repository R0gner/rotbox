import { describe, expect, it } from 'vitest';
import { decodeSnapshot, encodeSnapshot, Writer } from '../../../src/net/protocol';
import { BOT_SKILLS, SHIELD, TAUNT, WEAPONS, ZONES, Z_SPITTER, Z_WALKER, type CharacterId } from '../../../src/sim/content';
import { createBot } from '../../../src/sim/bot';
import { guardState, shieldOf, shieldStrength } from '../../../src/sim/kits/shield';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim } from '../../../src/sim/sim';

const press = (buttons: number) => ({ mx: 0, my: 0, buttons });
/** A wave in which nothing spawns, far from everything solid, looking to the right */
function arena(players: CharacterId[] = ['knight']): Sim {
  const s = new Sim(3, players.length, { characters: players });
  for (const p of s.players) for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  s.map.solid.fill(0);
  for (const p of s.players) { p.x = p.px = 900; p.y = p.py = 700; p.face = 0; p.buttons = 0; p.stats.crit = 0; }
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  return s;
}
const run = (s: Sim, ticks: number, buttons = 0) => { for (let i = 0; i < ticks; i++) s.step(s.players.map((p) => press(p.id ? 0 : buttons))); };
const zombie = (s: Sim, dx: number, dy = 0, type = Z_WALKER) => { s.spawnZombie(type, s.players[0]!.x + dx, s.players[0]!.y + dy, 0); return s.zn - 1; };
const spit = (s: Sim, side = 1) => { const p = s.players[0]!; s.shots.push({ id: 900, x: p.x + side * 60, y: p.y, px: 0, py: 0, vx: -side * 255, vy: 0, life: 2, damage: 9 }); };
const hp = (s: Sim) => s.players[0]!.hp;
const events = (s: Sim) => s.events.filter((e) => e.t === 'block').map((e) => (e.t === 'block' ? e.how : -1));

describe('shield', () => {
  it('starts full, takes bites from the front and none from behind', () => {
    const s = arena(), p = s.players[0]!, full = shieldStrength('buckler', 1);
    expect(p.guard).toBe(full);
    run(s, 20, BTN_SECONDARY);
    const i = zombie(s, 28);
    s.zstun[i] = 0;
    run(s, 30, BTN_SECONDARY);
    expect(hp(s)).toBe(p.stats.maxHp);
    expect(p.guard).toBeLessThan(full);
    s.zhp[i] = 0;
    p.invuln = 0;
    zombie(s, -28);
    run(s, 5, BTN_SECONDARY);
    expect(hp(s)).toBeLessThan(p.stats.maxHp);
  });

  it('breaks, is gone for a while, comes back and refills only while lowered', () => {
    const s = arena(), p = s.players[0]!;
    run(s, 20, BTN_SECONDARY);
    p.guard = 1;
    spit(s);
    s.events = [];
    run(s, 20, BTN_SECONDARY);
    expect(p.guard).toBeLessThan(0);
    expect(events(s)).toEqual([2]);
    p.invuln = 0;
    spit(s);
    run(s, 20, BTN_SECONDARY);
    expect(hp(s)).toBeLessThan(p.stats.maxHp);
    run(s, SHIELD.broken * 60);
    const back = p.guard;
    expect(back).toBeGreaterThan(0);
    run(s, 60, BTN_SECONDARY);
    expect(p.guard).toBe(back);
    run(s, (SHIELD.pause + SHIELD.refill) * 60 + 5);
    expect(p.guard).toBe(shieldStrength('buckler', 1));
  });

  it('a perfect block costs nothing and throws acid back, tapping does not repeat it', () => {
    const s = arena(), p = s.players[0]!;
    zombie(s, 250, 0, Z_SPITTER);
    s.zstun[1] = 1e9;
    spit(s);
    s.shots[0]!.x = p.x + 24;
    s.events = [];
    run(s, 2, BTN_SECONDARY);
    expect(events(s)).toEqual([1]);
    expect(p.guard).toBe(shieldStrength('buckler', 1));
    expect(s.bn).toBe(1);
    run(s, 40, BTN_SECONDARY);
    expect(s.zhp[1]).toBeLessThanOrEqual(0);
    run(s, 2);
    p.invuln = 0;
    spit(s);
    s.shots[0]!.x = p.x + 24;
    s.events = [];
    run(s, 2, BTN_SECONDARY);
    expect(events(s)).toEqual([0]);
  });

  it('a spiked shield hurts whoever bites into it, a perfect block stuns', () => {
    const s = arena(), p = s.players[0]!;
    p.weapons[1] = { id: 'spiked', tier: 1 };
    p.guard = shieldOf(p)!.max;
    const i = zombie(s, 28);
    s.zstun[i] = 0;
    s.zrot[i] = Math.PI;
    run(s, 3, BTN_SECONDARY);
    expect(s.zstun[i] ?? 0).toBeGreaterThan(0.5);
    expect(s.zhp[i]).toBeLessThan(s.zmax[i]!);
    expect(hp(s)).toBe(p.stats.maxHp);
  });

  it('slows, lets the sword strike more slowly and never takes its place', () => {
    const swings = (buttons: number) => {
      const s = arena();
      let n = 0;
      for (let i = 0; i < 180; i++) { s.events = []; s.step([press(buttons)]); n += s.events.filter((e) => e.t === 'swing').length; expect(s.players[0]!.active).toBe(0); }
      return n;
    };
    const free = swings(BTN_PRIMARY), up = swings(BTN_PRIMARY | BTN_SECONDARY);
    expect(up).toBeGreaterThan(2);
    expect(up).toBeLessThan(free);
    const walk = (buttons: number) => { const s = arena(); for (let i = 0; i < 30; i++) s.step([{ mx: 1, my: 0, buttons }]); return s.players[0]!.x - 900; };
    expect(walk(BTN_SECONDARY)).toBeCloseTo(walk(0) * WEAPONS.buckler.move, 0);
  });

  it('a bought shield goes to the second place and more tiers block more', () => {
    const s = arena(), p = s.players[0]!;
    s.phase = 'shop';
    p.money = 999;
    p.offers = [{ kind: 'weapon', id: 'tower', tier: 1, rarity: 3, price: 1, sold: false }];
    expect(s.buy(0, 0, 0)).toBe(true);
    expect(p.weapons.map((w) => w.id)).toEqual(['sword', 'tower']);
    expect(shieldStrength('tower', 2)).toBeGreaterThan(shieldStrength('tower', 1));
    s.startWave();
    expect(p.guard).toBe(shieldStrength('tower', 1));
  });

  it('is saved and sent', () => {
    const s = arena(), p = s.players[0]!;
    run(s, 5, BTN_SECONDARY);
    p.guard = 12.5;
    p.worn = 1.5;
    expect(loadSim(JSON.parse(JSON.stringify(saveSim(s))))?.players[0]).toMatchObject({ guard: 12.5, worn: 1.5, raise: p.raise });
    s.events = [{ t: 'block', player: 0, how: 2 }];
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, area: { l: 0, r: 3000, t: 0, b: 3000 }, bots: new Set(), events: s.events, own: new Set() }));
    expect(snap?.players[0]).toMatchObject({ guard: 12.5, worn: 1.5 });
    expect(snap?.events).toEqual(s.events);
  });
});

describe('wear', () => {
  const hurt = (s: Sim, damage: number, side = 1) => { const p = s.players[0]!; p.invuln = 0; (s as unknown as { hurtPlayer(q: typeof p, d: number, x: number, y: number): void }).hurtPlayer(p, damage, p.x + side * 30, p.y); };
  /** Behind a raised shield, long enough for no perfect block */
  const behind = (wave: number) => { const s = arena(); s.wave = wave; run(s, 20, BTN_SECONDARY); return s; };

  it('many small bites break a shield that one big blow does not', () => {
    const s = behind(SHIELD.full), p = s.players[0]!, full = p.guard;
    hurt(s, 1e4);
    expect(p.guard).toBeCloseTo(full * (1 - SHIELD.most));
    p.guard = full;
    let n = 0;
    while (p.guard > 0 && n < 100) { hurt(s, 0.1); n++; }
    expect(n).toBe(Math.ceil(1 / (SHIELD.wear + 0.1 / full)));
    expect(events(s).at(-1)).toBe(2);
    expect(hp(s)).toBe(p.stats.maxHp);
  });
  it('is nothing in the first waves', () => {
    const s = behind(SHIELD.from), full = s.players[0]!.guard;
    hurt(s, 3);
    expect(s.players[0]!.guard).toBeCloseTo(full - 3);
  });
  it('hits that are not blocked count as well, also when it is lowered', () => {
    const s = arena(), p = s.players[0]!, full = p.guard;
    s.wave = SHIELD.full;
    hurt(s, 1, -1);
    expect(p.guard).toBeCloseTo(full * (1 - SHIELD.wear));
  });
  it('refills only after a break, and every hit starts it anew', () => {
    const s = arena(), p = s.players[0]!;
    p.guard = 20;
    hurt(s, 1, -1);
    run(s, SHIELD.rest * 60 - 10);
    hurt(s, 1, -1);
    const left = p.guard;
    run(s, SHIELD.rest * 60 - 10);
    expect(p.guard).toBe(left);
    run(s, 30);
    expect(p.guard).toBeGreaterThan(left);
  });
  it('says once when a broken one is back', () => {
    const s = arena(), p = s.players[0]!;
    p.guard = -0.5;
    s.events = [];
    run(s, 60);
    expect(events(s)).toEqual([3]);
    expect(p.guard).toBeGreaterThan(0);
  });
  it('the display knows what is left and how far it is on its way back', () => {
    const p = arena().players[0]!, max = shieldStrength('buckler', 1);
    expect(guardState(p)).toEqual({ left: max, max, back: 1 });
    p.guard = -SHIELD.broken / 4;
    expect(guardState(p)).toEqual({ left: 0, max, back: 0.75 });
  });
});

describe('bash', () => {
  it('knocks back and stuns everybody in the way and nothing hurts from the front', () => {
    for (const tier of [3, 5]) {
      const s = arena(), p = s.players[0]!;
      p.abilities[0].tier = tier;
      const near = zombie(s, 60), far = zombie(s, 160), aside = zombie(s, 60, 120);
      s.zstun[aside] = 0;
      for (const i of [near, far, aside]) s.zhp[i] = 1e5;
      run(s, 1, BTN_ABILITY1);
      expect(s.zstun[near]).toBeGreaterThan(0.5);
      expect(s.zstun[far]).toBeGreaterThan(0.5);
      expect(s.zstun[aside]).toBe(0);
      expect(s.zkx[near]).toBeGreaterThan(100);
      s.shots = [];
      (s as unknown as { hurtPlayer(q: typeof p, d: number, x: number, y: number): void }).hurtPlayer(p, 20, p.x + 30, p.y);
      expect(hp(s)).toBe(p.stats.maxHp);
      expect(p.guard).toBe(shieldStrength('buckler', 1));
      run(s, 20);
      expect(p.x - 900).toBeGreaterThan(100);
    }
  });
});

describe('challenge', () => {
  it('pulls zombies off a friend, adds armor, mends a part of the shield and ends', () => {
    const s = arena(['knight', 'gunner']), [p, mate] = s.players as [Sim['players'][0], Sim['players'][0]];
    mate.x = mate.px = p.x + 340;
    const i = zombie(s, 250);
    p.guard = -3;
    s.god = true;
    run(s, 1, BTN_ABILITY2);
    const full = shieldStrength('buckler', 1);
    expect(p.guard).toBeCloseTo(full * TAUNT.mends);
    p.guard = full;
    const x = s.zx[i]!;
    run(s, 20);
    expect(s.zx[i]).toBeLessThan(x); // the friend stands on the other side of it
    expect(mate.x - s.zx[i]!).toBeGreaterThan(90);
    s.god = false;
    p.invuln = 0;
    (s as unknown as { hurtPlayer(q: typeof p, d: number, x: number, y: number): void }).hurtPlayer(p, 25, p.x - 30, p.y);
    expect(p.stats.maxHp - p.hp).toBeCloseTo(25 * (15 / (15 + p.stats.armor + ZONES.challenge.armor)), 4);
    p.guard = -2;
    p.invuln = 0;
    const before = p.hp;
    (s as unknown as { hurtPlayer(q: typeof p, d: number, x: number, y: number): void }).hurtPlayer(p, 25, p.x - 30, p.y);
    expect(before - p.hp).toBeCloseTo(25 * (15 / (15 + p.stats.armor)), 4);
    run(s, 60 * 6);
    expect(s.zones).toEqual([]);
  });
});

describe('a knight played by the computer', () => {
  it('blocks, rushes, challenges and keeps fighting', () => {
    const s = new Sim(11, 1, { characters: ['knight'] }), p = s.players[0]!, bot = createBot(0, 'hard', 5);
    expect(BOT_SKILLS.hard.abilities).toBe(1);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 90 && s.phase === 'wave' || (s.phase === 'cleared'); i++) {
      s.events = [];
      s.step([bot.input(s)]);
      for (const e of s.events) seen.add(e.t === 'ability' ? e.id : e.t);
      if (s.phase === 'shop') break;
    }
    expect(p.kills).toBeGreaterThan(5);
    expect([...seen]).toContain('swing');
  });
});
