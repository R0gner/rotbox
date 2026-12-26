import { describe, expect, it } from 'vitest';
import { BACKSTAB, CLONE, WEAPONS, type WeaponId } from '../../../src/sim/content';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, type PlayerInput } from '../../../src/sim/sim';

const IDLE = { mx: 0, my: 0, buttons: 0 };
const press = (buttons: number): PlayerInput => ({ ...IDLE, buttons });

/** A ninja in a wave in which nothing spawns, far from everything solid, looking right */
function arena(): Sim {
  const s = new Sim(3, 1, { characters: ['ninja'] }), p = s.players[0]!;
  for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.startWave();
  s.toSpawn = 0;
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  p.stats.crit = 0;
  s.map.isSolid = () => false;
  // Every button counts as held until it has been let go once
  s.step([IDLE]);
  return s;
}
/** A zombie that holds still and survives, looking in this direction */
function dummy(s: Sim, dx: number, dy: number, look = Math.PI): number {
  const i = s.zn;
  s.spawnZombie(0, s.players[0]!.x + dx, s.players[0]!.y + dy, 0);
  s.zhp[i] = 10000; s.zstun[i] = 1e9; s.zrot[i] = look;
  return i;
}
const run = (s: Sim, ticks: number, input: PlayerInput = IDLE) => { for (let i = 0; i < ticks; i++) s.step([input]); };
const taken = (s: Sim, i: number) => 10000 - s.zhp[i]!;
function arm(s: Sim, id: WeaponId): void {
  s.players[0]!.weapons[1] = { id, tier: 1 };
}

describe('backstab', () => {
  const cut = (look: number, before?: (s: Sim) => void) => {
    const s = arena(), z = dummy(s, 40, 0, look);
    before?.(s);
    s.step([press(BTN_PRIMARY)]);
    return { dmg: taken(s, z), stabbed: s.events.some((e) => e.t === 'stab') };
  };
  it('a blade from behind does much more', () => {
    const front = cut(Math.PI), back = cut(0);
    expect(front.stabbed).toBe(false);
    expect(back.stabbed).toBe(true);
    expect(back.dmg).toBeCloseTo(front.dmg * BACKSTAB.factor, 2);
  });
  it('also on a zombie that is busy with the clone', () => {
    const busy = cut(Math.PI, (s) => { s.units.push({ id: 1, kind: 'decoy', owner: 0, x: 965, y: 700, px: 965, py: 700, face: 0, hp: 90, max: 90, life: 5, cd: 0, power: 1 }); });
    expect(busy.stabbed).toBe(true);
  });
  it('and out of vanishing', () => {
    const s = arena(), p = s.players[0]!, z = dummy(s, 40, 0);
    s.step([press(BTN_ABILITY1)]);
    expect(p.vanish).toBeGreaterThan(0);
    run(s, 2);
    s.step([press(BTN_ABILITY1)]);
    s.step([press(BTN_PRIMARY)]);
    // Twice for the ambush, times the backstab
    expect(taken(s, z)).toBeGreaterThan(WEAPONS.machete.damage * 2 * BACKSTAB.factor);
  });
});

describe('shadow clone', () => {
  it('bursts at its end, hurting and stunning', () => {
    const s = arena(), p = s.players[0]!;
    s.step([press(BTN_ABILITY2)]);
    p.x = p.px = 1400;
    const z = dummy(s, -500 + CLONE.radius - 20, 0);
    s.zstun[z] = 0;
    s.zspd[z] = 0;
    s.units[0]!.life = 0.01;
    run(s, 2);
    expect(s.units.length).toBe(0);
    expect(taken(s, z)).toBeGreaterThan(0);
    expect(s.zstun[z]).toBeGreaterThan(0.5);
  });
  it('bursts when it is killed', () => {
    const s = arena(), z = dummy(s, 90, 0);
    s.step([press(BTN_ABILITY2)]);
    s.units[0]!.hp = 0;
    run(s, 1);
    expect(taken(s, z)).toBeGreaterThan(0);
  });
  it('a second press swaps places, once', () => {
    const s = arena(), p = s.players[0]!;
    s.step([press(BTN_ABILITY2)]);
    run(s, 30, { ...IDLE, mx: 1 });
    const there = p.x;
    s.step([press(BTN_ABILITY2)]);
    expect(p.x).toBeCloseTo(900, 0);
    expect(s.units[0]!.x).toBeCloseTo(there, 0);
    run(s, 2);
    s.step([press(BTN_ABILITY2)]);
    expect(p.x).toBeCloseTo(900, 0);
    expect(s.units.length).toBe(1);
  });
  it('the prediction gets the same place and leaves the clone alone', () => {
    const s = arena(), p = s.players[0]!;
    s.units.push({ id: 1, kind: 'decoy', owner: 0, x: 700, y: 700, px: 700, py: 700, face: 0, hp: 90, max: 90, life: 3, cd: 0, power: 1 });
    s.replica = true;
    // Replayed again and again from the state of the server
    for (let n = 0; n < 2; n++) {
      p.x = 900; p.y = 700; p.buttons = 0;
      s.predict(0, press(BTN_ABILITY2), n > 0);
      expect([p.x, p.y]).toEqual([700, 700]);
      expect([s.units[0]!.x, s.units[0]!.kind]).toEqual([700, 'decoy']);
    }
  });
});

describe('thrown weapons', () => {
  // Held just long enough for one throw: taking the weapon out takes a moment
  const throwAt = (s: Sim, ticks: number) => { run(s, 9, press(BTN_SECONDARY)); run(s, ticks); };
  it('a shuriken bounces to a second zombie', () => {
    const s = arena();
    const a = dummy(s, 200, 0), b = dummy(s, 260, 120);
    throwAt(s, 40);
    expect(taken(s, a)).toBeGreaterThan(0);
    expect(taken(s, b)).toBeGreaterThan(0);
  });
  it('the giant shuriken goes through a crowd, comes back and is caught', () => {
    const s = arena();
    arm(s, 'fuma');
    const row = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => dummy(s, 120 + n * 14, (n % 3) * 6 - 6));
    for (const i of row) s.zmax[i] = 10000;
    throwAt(s, 90);
    expect(s.bn).toBe(0);
    // Once on the way out, once on the way back
    const each = taken(s, row[0]!);
    for (const i of row) expect(taken(s, i)).toBeCloseTo(each, 1);
    const single = WEAPONS.fuma.damage * (1 + s.players[0]!.stats.ranged / 100);
    expect(each).toBeCloseTo(single * 2, 0);
  });
  it('the axe is one heavy hit and needs no ammunition', () => {
    const s = arena(), p = s.players[0]!;
    arm(s, 'axe');
    const a = dummy(s, 120, 0), b = dummy(s, 150, 0);
    throwAt(s, 30);
    expect(taken(s, a)).toBeGreaterThan(40);
    expect(taken(s, b)).toBe(0);
    expect([p.reload, s.events.some((e) => e.t === 'reload' || e.t === 'dry')]).toEqual([0, false]);
  });
});

describe('zombies that see nobody', () => {
  /** A ring of zombies around the ninja, who has just vanished */
  const vanished = () => {
    const s = arena(), p = s.players[0]!;
    s.startWave();
    s.toSpawn = s.loot = 0;
    s.map.solid.fill(0);
    for (let n = 0; n < 24; n++) s.spawnZombie(0, p.x + Math.cos(n) * 220, p.y + Math.sin(n) * 220, 0);
    for (let i = 0; i < s.zn; i++) s.zstun[i] = 0;
    for (let t = 0; t < 10; t++) s.step([IDLE]);
    p.vanish = 1e9;
    return s;
  };
  it('walk around in all directions looking for them, slower than when hunting, and do not bite', () => {
    const s = vanished(), p = s.players[0]!, from = Array.from({ length: s.zn }, (_, i) => [s.zx[i]!, s.zy[i]!, s.zspd[i]!] as const);
    for (let t = 0; t < 60; t++) s.step([IDLE]);
    const way = from.map(([x, y, v], i) => ({ d: Math.hypot(s.zx[i]! - x, s.zy[i]! - y) / v, a: Math.atan2(s.zy[i]! - y, s.zx[i]! - x) }));
    expect(way.filter((w) => w.d > 0.15).length).toBeGreaterThan(s.zn * 0.8);
    expect(Math.max(...way.map((w) => w.d))).toBeLessThan(0.8);
    expect(new Set(way.map((w) => Math.floor(((w.a + Math.PI) / (Math.PI * 2)) * 4) & 3)).size).toBe(4);
    for (let t = 0; t < 600; t++) s.step([IDLE]);
    expect(p.hp).toBe(p.stats.maxHp);
  });
  it('are the same for the same seed, and hunt again once somebody shows up', () => {
    const a = vanished(), b = vanished();
    for (let t = 0; t < 200; t++) { a.step([IDLE]); b.step([IDLE]); }
    expect([...a.zx.subarray(0, a.zn)]).toEqual([...b.zx.subarray(0, b.zn)]);
    a.players[0]!.vanish = 0;
    a.god = true;
    for (let t = 0; t < 600; t++) a.step([IDLE]);
    const p = a.players[0]!, near = Array.from({ length: a.zn }, (_, i) => Math.hypot(a.zx[i]! - p.x, a.zy[i]! - p.y));
    expect(near.filter((d) => d < 150).length).toBe(a.zn);
  });
});
