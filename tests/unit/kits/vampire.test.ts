import { describe, expect, it } from 'vitest';
import { helps } from '../../../src/sim/benefit';
import { BATS, MEDKIT_HEAL, NOVA, THIRST, batSeconds, medkitShare } from '../../../src/sim/content';
import { openLab, spawnGroup } from '../../../src/sim/lab';
import { TILE } from '../../../src/sim/map';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, TICK } from '../../../src/sim/sim';

const IDLE = { mx: 0, my: 0, buttons: 0 };
const press = (buttons: number, mx = 0) => ({ mx, my: 0, buttons });

/** A wave in which nothing spawns, with nothing solid anywhere */
function arena(): Sim {
  const s = new Sim(3, 1, { characters: ['vampire'] }), p = s.players[0]!;
  for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  s.map.solid.fill(0);
  p.x = p.px = 900; p.y = p.py = 700;
  s.spawnZombie(0, 100, 100, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  p.buttons = 0; // the start of a wave counts every button as held
  return s;
}
const run = (s: Sim, ticks: number, input = IDLE) => { for (let i = 0; i < ticks; i++) s.step([input]); };
/** A zombie that stands still */
function dummy(s: Sim, x: number, y: number, hp = 1e6): number {
  s.spawnZombie(0, x, y, 0);
  const i = s.zn - 1;
  s.zhp[i] = hp; s.zstun[i] = 1e9;
  return i;
}

describe('thirst', () => {
  it('drains in a wave, but never the last point', () => {
    const s = arena(), p = s.players[0]!;
    run(s, 120);
    expect(p.hp).toBeCloseTo(p.stats.maxHp - 2 * THIRST.drain, 3);
    p.hp = 1.01;
    run(s, 600);
    expect([p.hp, p.alive]).toEqual([1, true]);
  });
  it('waits in the lab until there is something to bite', () => {
    const s = new Sim(3, 1, { characters: ['vampire'] });
    openLab(s);
    s.startWave();
    const p = s.players[0]!;
    run(s, 120);
    expect(p.hp).toBe(p.stats.maxHp);
    spawnGroup(s, 0, 0, 1);
    run(s, 60);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
  });
  it('changes nothing on a client', () => {
    const s = arena(), p = s.players[0]!;
    s.replica = true;
    run(s, 60);
    expect(p.hp).toBe(p.stats.maxHp);
  });
  it('heals by a close kill, not by a far one', () => {
    const s = arena(), p = s.players[0]!;
    p.hp = 40;
    s.hurtZombie(dummy(s, p.x + 60, p.y, 1), 5, 0, 0, 0, false, false, 0);
    expect(p.hp).toBeGreaterThan(40 + THIRST.killHeal - 0.01);
    expect(s.events.some((e) => e.t === 'leech')).toBe(true);
    const near = p.hp;
    s.hurtZombie(dummy(s, p.x + 400, p.y, 1), 5, 0, 0, 0, false, false, 0);
    expect(p.hp - near).toBeLessThan(0.2); // only the lifesteal
  });
  it('makes faster and stronger the less is left', () => {
    const walked = (hp: number) => {
      const s = arena(), p = s.players[0]!;
      p.hp = hp;
      const x = p.x;
      run(s, 30, press(0, 1));
      const way = p.x - x, i = dummy(s, p.x + 300, p.y);
      p.hp = hp;
      s.hurtZombie(i, 1000, 0, 0, 0, false, false, 0);
      return { way, damage: 1e6 - s.zhp[i]! };
    };
    expect(walked(10).way).toBeGreaterThan(walked(100).way * 1.15);
    expect(walked(10).damage).toBeGreaterThan(walked(100).damage * 1.2);
  });
  it('gets little out of a first aid kit, which still counts as a use', () => {
    const s = arena(), p = s.players[0]!;
    s.phase = 'shop';
    p.money = 100; p.hp = 50;
    expect(s.heal(0)).toBe(true);
    expect(p.hp).toBeCloseTo(50 + p.stats.maxHp * medkitShare('vampire'));
    expect(medkitShare('vampire')).toBeLessThan(MEDKIT_HEAL / 2);
  });
});

describe('bat form', () => {
  it('lasts its time, is safe and does not attack', () => {
    const s = arena(), p = s.players[0]!, z = dummy(s, p.x + 40, p.y);
    s.step([press(BTN_ABILITY1)]);
    expect(p.form).toBeGreaterThan(1);
    s.step([press(BTN_PRIMARY | BTN_ABILITY2)]);
    s.hurtPlayer(p, 50, p.x + 10, p.y);
    expect([s.zhp[z], p.abilityCd[1], p.hp > p.stats.maxHp - 1]).toEqual([1e6, 0, true]);
    run(s, Math.ceil(batSeconds(3) / TICK));
    expect(p.form).toBe(0);
  });
  it('ends early when pressed again', () => {
    const s = arena(), p = s.players[0]!;
    s.step([press(BTN_ABILITY1)]);
    run(s, Math.ceil(BATS.minimum / TICK) + 1);
    run(s, 2, press(BTN_ABILITY1));
    expect(p.form).toBe(0);
  });
  it('flies over obstacles and never lands inside one', () => {
    for (let ticks = 0; ticks < 60; ticks += 7) {
      const s = arena(), p = s.players[0]!;
      // A wide block right in the way
      for (let r = 12; r < 16; r++) for (let c = 20; c < 24; c++) s.map.solid[r * 48 + c] = 1;
      p.x = p.px = 20 * TILE - 20; p.y = p.py = 14 * TILE + 3;
      s.step([press(BTN_ABILITY1, 1)]);
      run(s, ticks, press(0, 1));
      run(s, 1, press(BTN_ABILITY1));
      run(s, 90);
      expect(p.form).toBe(0);
      expect(s.map.isSolid(p.x, p.y)).toBe(false);
      const { x, y } = p;
      s.map.collide(x, y, 14);
      expect(Math.hypot(s.map.ox - x, s.map.oy - y)).toBeLessThan(0.05);
    }
  });
  it('predicts the same flight', () => {
    const fly = (replica: boolean) => {
      const s = arena(), p = s.players[0]!;
      s.replica = replica;
      s.step([press(BTN_ABILITY1, 1)]);
      run(s, 40, press(0, 1));
      return [p.x, p.y, p.form];
    };
    expect(fly(true)).toEqual(fly(false));
  });
});

describe('blood nova', () => {
  it('costs health, drags them closer and heals per victim', () => {
    const s = arena(), p = s.players[0]!;
    p.hp = 60;
    s.step([press(BTN_ABILITY2)]);
    expect(p.hp).toBeCloseTo(60 * (1 - NOVA.cost), 0); // nobody there: only the price
    run(s, 1);
    p.hp = 60; p.abilityCd = [0, 0];
    const z = [0, 1, 2, 3, 4].map((n) => dummy(s, p.x + Math.cos(n) * 110, p.y + Math.sin(n) * 110));
    s.step([press(BTN_ABILITY2)]);
    expect(p.hp).toBeGreaterThan(65);
    run(s, 10);
    for (const i of z) expect(Math.hypot(s.zx[i]! - p.x, s.zy[i]! - p.y)).toBeLessThan(100);
  });
  it('never kills the one who uses it', () => {
    const s = arena(), p = s.players[0]!;
    p.hp = 1;
    s.step([press(BTN_ABILITY2)]);
    expect(p.alive).toBe(true);
    expect(p.hp).toBeGreaterThan(0);
  });
});

describe('scythe', () => {
  it('sweeps wide and pulls in', () => {
    const s = arena(), p = s.players[0]!;
    p.weapons[0] = { id: 'scythe', tier: 1 };
    p.face = 0;
    const side = dummy(s, p.x + 10, p.y + 80);
    s.step([press(BTN_PRIMARY)]);
    run(s, 20);
    expect(s.zhp[side]).toBeLessThan(1e6);
    expect(Math.hypot(s.zx[side]! - p.x, s.zy[side]! - p.y)).toBeLessThan(60);
  });
});
