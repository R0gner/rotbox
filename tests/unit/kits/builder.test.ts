import { describe, expect, it } from 'vitest';
import { ABILITIES, HOP, MASON, MAX_ABILITY_TIER, CROWDING, UNITS, WALL, ZOMBIES, ZONES, Z_BOSS, Z_BRUTE, Z_WALKER, abilityCooldown, buildSeconds, capacity, hopDistance, hopping, stockOf, weapon, weaponAt } from '../../../src/sim/content';
import { TILE, WORLD_H, WORLD_W, wallSpot } from '../../../src/sim/map';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY2, BTN_ABILITY1, BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, PLAYER_RADIUS, Sim, abilityStock } from '../../../src/sim/sim';
import { SOURCE } from '../../../src/sim/tally';
import { addUnit, addZone, barring, pushOut, reaches } from '../../../src/sim/units';

const IDLE = { mx: 0, my: 0, buttons: 0 };

/** An empty field with the builder in the middle of a tile, in a wave in which nothing spawns */
function arena(): Sim {
  const s = new Sim(3, 1, { characters: ['builder'] }), p = s.players[0]!;
  for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.map.solid.fill(0);
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  p.x = p.px = 925; p.y = p.py = 725; p.face = 0;
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  return s;
}
const run = (s: Sim, ticks: number, input = IDLE) => { for (let i = 0; i < ticks; i++) s.step([input]); };
/** Taps the special while looking this way, and nothing else */
function tap(s: Sim, face: number): void {
  const look = { ...IDLE, ax: Math.cos(face), ay: Math.sin(face) };
  s.players[0]!.buttons = 0;
  run(s, 1, { ...look, buttons: BTN_ABILITY2 });
  run(s, 1, look);
}
/** Builds a piece while looking this way, and waits until it stands */
function build(s: Sim, face: number): void {
  const p = s.players[0]!;
  p.abilityCd = [0, 0];
  p.buttons = 0;
  s.step([{ ...IDLE, ax: Math.cos(face), ay: Math.sin(face), buttons: BTN_ABILITY2 }]);
  s.step([{ ...IDLE, ax: Math.cos(face), ay: Math.sin(face) }]);
  run(s, Math.ceil(buildSeconds(p.abilities[1].tier) * 60) + 5);
}
const fortify = (s: Sim) => { for (const face of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) build(s, face); };
const sites = (s: Sim) => s.units.filter((u) => u.kind === 'site');
const walls = (s: Sim) => s.units.filter((u) => u.kind === 'wall');
/** Index of the only zombie that is not the one far away */
const only = (s: Sim) => s.zn - 1;

describe('building', () => {
  it('only shows the wall while the key is held, and builds where the builder looks when letting go', () => {
    const s = arena(), p = s.players[0]!;
    p.buttons = 0;
    run(s, 30, { ...IDLE, ax: 1, ay: 0, buttons: BTN_ABILITY2 });
    expect([walls(s).length, p.abilityCd[1], p.windup > 0]).toEqual([0, 0, true]);
    run(s, 1, { ...IDLE, ax: 0, ay: 1 });
    expect(sites(s).map((u) => [u.x, u.y])).toEqual([[925, 775]]);
    expect([p.abilityCd[1] > 0, p.windup]).toEqual([true, 0]);
  });
  it('any other button calls it off, which costs nothing and does nothing else', () => {
    for (const other of [BTN_PRIMARY, BTN_SECONDARY, BTN_RELOAD]) {
      const s = arena(), p = s.players[0]!;
      p.buttons = 0;
      run(s, 10, { ...IDLE, buttons: BTN_ABILITY2 });
      run(s, 1, { ...IDLE, buttons: BTN_ABILITY2 | other });
      run(s, 30, { ...IDLE, buttons: BTN_ABILITY2 | other });
      expect(p.strike > 0 || p.weaponCd[0] > 0, 'attacks').toBe(false);
      run(s, 5);
      expect([sites(s).length, s.zones.length, p.windup, ...p.abilityCd, p.ammo[1]]).toEqual([0, 0, 0, 0, 0, capacity('trap')]);
      build(s, 0);
      expect(walls(s).length).toBe(1);
    }
  });
  it('after calling it off with the attack button, the next press attacks', () => {
    const s = arena(), p = s.players[0]!;
    p.buttons = 0;
    run(s, 10, { ...IDLE, buttons: BTN_ABILITY2 });
    run(s, 20, { ...IDLE, buttons: BTN_ABILITY2 | BTN_PRIMARY });
    run(s, 20, { ...IDLE, buttons: BTN_PRIMARY });
    expect([p.weaponCd[0] > 0, sites(s).length]).toEqual([false, 0]);
    run(s, 1);
    run(s, 2, { ...IDLE, buttons: BTN_PRIMARY });
    expect(p.weaponCd[0]).toBeGreaterThan(0);
  });
  it('hopping while the preview is open hops and calls it off for free', () => {
    const s = arena(), p = s.players[0]!;
    p.buttons = 0;
    run(s, 10, { ...IDLE, buttons: BTN_ABILITY2 });
    run(s, 1, { ...IDLE, buttons: BTN_ABILITY2 | BTN_ABILITY1 });
    expect([hopping(p), p.windup > 0]).toEqual([true, false]);
    run(s, 90, { ...IDLE, buttons: BTN_ABILITY2 });
    run(s, 5);
    expect([sites(s).length, p.abilityCd[1], p.x > 1000]).toEqual([0, 0, true]);
  });
  it('leaves a running reload alone until something is built', () => {
    const s = arena(), p = s.players[0]!;
    p.weapons[0] = { id: 'pistol', tier: 1 };
    Object.assign(p, { active: 0, ammo: [0, 3], reload: 1, buttons: 0 });
    run(s, 5, { ...IDLE, buttons: BTN_ABILITY2 });
    run(s, 1, { ...IDLE, buttons: BTN_ABILITY2 | BTN_RELOAD });
    expect([p.windup > 0, p.reload > 0.8]).toEqual([false, true]);
    build(s, 0);
    expect(walls(s).length).toBe(1);
  });
  it('a button that goes down in the same moment does its own thing and does not call it off', () => {
    const s = arena(), p = s.players[0]!;
    p.buttons = 0;
    run(s, 1, { ...IDLE, buttons: BTN_ABILITY2 | BTN_SECONDARY });
    run(s, 1);
    expect([sites(s).length, s.zones.length]).toEqual([1, 1]);
  });
  it('attacking that began before does not call it off', () => {
    const s = arena();
    s.players[0]!.buttons = 0;
    run(s, 5, { ...IDLE, buttons: BTN_PRIMARY });
    run(s, 10, { ...IDLE, buttons: BTN_PRIMARY | BTN_ABILITY2 });
    run(s, 1, { ...IDLE, buttons: BTN_PRIMARY });
    expect(sites(s).length).toBe(1);
  });
  it('puts one piece onto the tile in front, corners too', () => {
    const s = arena();
    for (const face of [0.2, Math.PI / 4, Math.PI / 2, -Math.PI * 0.75]) build(s, face);
    expect(walls(s).map((u) => [u.x, u.y])).toEqual([[975, 725], [975, 775], [925, 775], [875, 675]]);
    build(s, 0); // taken
    expect([walls(s).length, s.players[0]!.abilityCd[1]]).toEqual([4, 0]);
  });
  it('four pieces make a closed room around the builder', () => {
    const s = arena(), p = s.players[0]!;
    fortify(s);
    expect(walls(s).length).toBe(4);
    const room = { x: p.x, y: p.y };
    for (const [mx, my] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]] as const) {
      run(s, 60, { mx, my, buttons: 0 });
      expect(Math.abs(p.x - room.x)).toBeLessThan(TILE / 2);
      expect(Math.abs(p.y - room.y)).toBeLessThan(TILE / 2);
    }
  });
  it('has a stock of pieces that comes back one at a time, larger with every level', () => {
    const s = arena(), p = s.players[0]!, most = stockOf('wall', 3), each = abilityCooldown('wall', 3, p.stats.cooldown);
    for (let n = 0; n < 8; n++) tap(s, (n * Math.PI) / 4);
    expect([sites(s).length, abilityStock(p, 1)]).toEqual([most, 0]);
    const slower = 1 + most * CROWDING.wall;
    run(s, Math.ceil(each * 60 * slower));
    expect(abilityStock(p, 1)).toBe(1);
    run(s, Math.ceil(each * 60 * slower));
    expect(abilityStock(p, 1)).toBe(2);
    run(s, Math.ceil(each * 60 * most * slower));
    expect(abilityStock(p, 1)).toBe(most);
    expect([1, 2, 3, 4, 5].map((n) => stockOf('wall', n))).toEqual([3, 4, 5, 6, 7]);
  });
  it('never builds into solid things, barrels or players', () => {
    const s = arena(), p = s.players[0]!;
    s.map.solid[14 * 48 + 19] = 1; // the tile right of the builder
    s.barrels = [{ x: 925, y: 775, hp: 12 }];
    build(s, 0);
    build(s, Math.PI / 2);
    expect(s.units.length).toBe(0);
    for (const x of [926, 949, 951, 974]) expect(wallSpot(x, p.y, 0, PLAYER_RADIUS).x - TILE / 2).toBeGreaterThanOrEqual(x + PLAYER_RADIUS);
  });
  it('shoves a zombie out of the way instead of building it in', () => {
    const s = arena();
    s.spawnZombie(Z_WALKER, 975, 725, 0);
    s.zstun[only(s)] = 1e9;
    build(s, 0);
    const i = only(s);
    for (const u of walls(s)) expect(reaches(u, s.zx[i]!, s.zy[i]!, 12)).toBe(false);
    expect(s.zx[i]!).toBeGreaterThan(1000);
  });
  it('does not wedge a zombie between the block and a truck', () => {
    const s = arena();
    s.map.solid[14 * 48 + 20] = 1; // the tile behind the building site
    s.spawnZombie(Z_WALKER, 975, 725, 0);
    s.zstun[only(s)] = 1e9;
    build(s, 0);
    const i = only(s), x = s.zx[i]!, y = s.zy[i]!;
    expect([walls(s).length, s.map.isSolid(x, y), s.map.isBlocked(x, y)]).toEqual([1, false, false]);
    expect(Math.abs(y - 725)).toBeGreaterThan(TILE / 2);
  });
  it('goes up piece by piece, and is open until then', () => {
    const s = arena();
    for (const face of [0, Math.PI / 2, Math.PI]) tap(s, face);
    const each = buildSeconds(3), count = (seconds: number) => { run(s, Math.round(seconds * 60)); return walls(s).length; };
    expect([count(each - 0.2), count(0.3), count(each), count(each)]).toEqual([0, 1, 2, 3]);
  });
  it('takes several seconds at first, less with every level', () => {
    for (let tier = 1; tier <= MAX_ABILITY_TIER; tier++) {
      const s = arena(), p = s.players[0]!;
      p.abilities[1].tier = tier;
      tap(s, 0);
      let ticks = 0;
      while (!walls(s).length && ticks < 600) { run(s, 1); ticks++; }
      expect(ticks / 60, String(tier)).toBeCloseTo(WALL.seconds[tier - 1]!, 1);
      if (tier > 1) expect(buildSeconds(tier)).toBeLessThan(buildSeconds(tier - 1));
    }
    expect(buildSeconds(1)).toBeGreaterThan(4);
  });
  it('a site has little health that grows with it, and keeps the damage it takes', () => {
    const grow = (damage: number) => {
      const s = arena(), p = s.players[0]!, seen: number[] = [];
      tap(s, 0);
      p.x = p.px = 400; // too far away to repair
      for (let part = 0; part < 4; part++) {
        const u = s.units[0]!;
        seen.push(u.hp / u.max);
        if (part === 1) u.hp -= damage;
        run(s, Math.ceil((buildSeconds(3) * 60) / 4));
      }
      run(s, 10);
      return [seen, walls(s)[0]!.max - walls(s)[0]!.hp] as const;
    };
    const [seen, missing] = grow(0);
    expect(seen[0]).toBeLessThan(0.2);
    for (let n = 1; n < 4; n++) expect(seen[n]).toBeGreaterThan(seen[n - 1]! + 0.15);
    expect(missing).toBeCloseTo(0, 0);
    expect(grow(40)[1]).toBeGreaterThan(30);
  });
  it('shots of both sides fly over a site, and zombies tear it down', () => {
    const s = arena(), p = s.players[0]!;
    p.abilities[1].tier = 1;
    tap(s, 0);
    const u = sites(s)[0]!, hp = u.hp;
    s.spawnBullet(p.x + 16, p.y, 0, 900, 1, 40, 0, 3, 0, 0, false, false, 0);
    s.shots.push({ id: 1, x: 1040, y: 725, px: 1040, py: 725, vx: -300, vy: 0, life: 2, damage: 30 });
    run(s, 12);
    expect(s.bx[0]!).toBeGreaterThan(1040);
    expect(u.hp).toBeGreaterThanOrEqual(hp);
    run(s, 20);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
    // A crowd gets it down before it is finished
    for (let n = 0; n < 12; n++) s.spawnZombie(Z_WALKER, 985 + (n % 4) * 14, 710 + n * 4, 0);
    s.god = true;
    run(s, 180);
    expect(s.units).not.toContain(u);
  });
  it('waits for whoever stands in it without holding up the next, and goes on in the next wave', () => {
    const s = arena(), p = s.players[0]!;
    tap(s, 0);
    tap(s, Math.PI / 2);
    p.x = p.px = 975;
    run(s, Math.ceil(buildSeconds(3) * 120) + 20);
    expect([sites(s).length, walls(s).length]).toEqual([1, 1]);
    s.startWave();
    expect(sites(s).length).toBe(1);
    p.x = p.px = 875;
    run(s, 2);
    expect(walls(s).length).toBe(2);
  });
  it('has no limit, but the more there is, the longer the next piece takes', () => {
    const s = arena(), p = s.players[0]!;
    for (let n = 0; n < 60; n++) addUnit(s, p, 'wall', 225 + (n % 20) * 50, 1225 + Math.floor(n / 20) * 50, 1);
    const before = walls(s).map((u) => u.id);
    build(s, 0);
    expect(walls(s).map((u) => u.id).slice(0, 60)).toEqual(before);
    expect(walls(s).length).toBe(61);
    p.abilityCd[1] = 2;
    run(s, 60);
    expect(p.abilityCd[1]).toBeCloseTo(2 - 1 / (1 + 61 * CROWDING.wall));
  });
});

describe('zombies and walls', () => {
  it('break through to a builder who is walled in completely', () => {
    const s = arena(), p = s.players[0]!;
    fortify(s);
    for (let n = 0; n < 6; n++) s.spawnZombie(Z_WALKER, 600 + n * 25, 725, 0);
    s.spawnZombie(Z_BRUTE, 1300, 900, 0);
    s.spawnZombie(Z_BOSS, 900, 300, 0); // the boss fits through the path finding too
    const before = walls(s).length;
    let ticks = 0;
    while (p.hp === p.stats.maxHp && ticks < 60 * 90) { s.step([IDLE]); ticks++; }
    expect(walls(s).length).toBeLessThan(before);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
  });
  it('one walker alone gets through, sooner or later', () => {
    const s = arena(), p = s.players[0]!;
    fortify(s);
    s.spawnZombie(Z_WALKER, 600, 725, 0);
    let ticks = 0;
    while (p.hp === p.stats.maxHp && ticks < 60 * 200) { s.step([IDLE]); ticks++; }
    expect(p.hp).toBeLessThan(p.stats.maxHp);
    // A single one still needs a good while
    expect(ticks).toBeGreaterThan(60 * 20);
  });
  it('walk around a short wall instead of biting it', () => {
    const s = arena(), p = s.players[0]!;
    build(s, 0);
    s.spawnZombie(Z_WALKER, 1100, 725, 0);
    let ticks = 0;
    while (p.hp === p.stats.maxHp && ticks < 60 * 12) { s.step([IDLE]); ticks++; }
    expect(p.hp).toBeLessThan(p.stats.maxHp);
    expect(walls(s).every((u) => u.hp > u.max * 0.95)).toBe(true);
  });
  it('break through when the way around is long', () => {
    const s = arena(), p = s.players[0]!;
    for (let r = 2; r < 27; r++) addUnit(s, p, 'wall', 1025, r * 50 + 25, 0.1);
    s.spawnZombie(Z_WALKER, 1200, 725, 0);
    let ticks = 0;
    while (walls(s).length === 25 && ticks < 60 * 60) { s.step([IDLE]); ticks++; }
    expect(walls(s).length).toBe(24);
  });
  it('stop flames, thrown bottles, grenades and boomerangs as well', () => {
    for (const kind of ['flamer', 'molotov', 'fuma', 'grenade'] as const) {
      const s = arena(), p = s.players[0]!;
      build(s, 0);
      if (kind === 'grenade') s.grenades.push({ id: 1, x: p.x, y: p.y, px: p.x, py: p.y, vx: 700, vy: 0, t: 1, owner: 0, power: 1 });
      else {
        const def = weapon(kind);
        s.volley(p, { ...def, spread: 0, pellets: 1, fan: 0 }, 0, 10, 0, p.x + 16, p.y, SOURCE[kind]);
      }
      let far = 0;
      for (let t = 0; t < 55; t++) { s.step([IDLE]); far = Math.max(far, ...s.grenades.map((g) => g.x), ...s.bx.subarray(0, s.bn)); }
      expect(far, kind).toBeGreaterThan(p.x + 10);
      expect(far, kind).toBeLessThan(965);
    }
  });
  it('stop a boomerang whose thrower is dead for good', () => {
    const s = arena(), p = s.players[0]!, wall = addUnit(s, p, 'wall', 1025, 725, 1)!;
    s.players.push({ ...s.newPlayer(1, 300, 300, 0, 'ninja'), alive: false });
    p.x = p.px = 400; // too far away to repair it
    run(s, 1);
    s.volley(s.players[1]!, { ...weapon('fuma'), spread: 0 }, 0, 10, 0, 940, 725, SOURCE.fuma);
    let far = 0;
    for (let t = 0; t < 120; t++) { s.step([IDLE]); far = Math.max(far, ...s.bx.subarray(0, s.bn)); }
    expect(wall.hp).toBeLessThan(wall.max);
    expect([s.bn, far < 1025]).toEqual([0, true]);
  });
  it('stop bullets on the screen of an online client, too', () => {
    const s = arena();
    addUnit(s, s.players[0]!, 'wall', 1025, 725, 1);
    s.replica = true;
    s.spawnBullet(940, 725, 0, 900, 1, 40, 0, 3, 0, 0, false, false, 0);
    for (let t = 0; t < 20; t++) s.stepReplica(new Set([0]));
    expect(s.bn).toBe(0);
  });
  it('let nobody get stuck inside who ended a jump there, next to an obstacle', () => {
    const s = arena(), p = s.players[0]!;
    s.map.solid[14 * 48 + 18] = 1; // the tile left of the wall
    for (const y of [675, 725, 775]) addUnit(s, p, 'wall', 975, y, 1);
    p.x = p.px = 960;
    run(s, 2);
    expect(p.x).toBeGreaterThanOrEqual(1000 + PLAYER_RADIUS);
  });
  it('nobody hits over them, the swing goes into the wall', () => {
    const s = arena(), p = s.players[0]!, wall = addUnit(s, p, 'wall', 975, 725, 1)!;
    run(s, 1);
    s.spawnZombie(Z_WALKER, 1014, 725, 0);
    const i = only(s), hp = s.zhp[i]!;
    s.zstun[i] = 1e9;
    p.x = p.px = 932;
    run(s, 40, { ...IDLE, ax: 1, ay: 0, buttons: BTN_PRIMARY });
    expect(s.zhp[i]).toBe(hp);
    expect(p.hp).toBe(p.stats.maxHp);
    expect(wall.hp).toBeLessThan(wall.max - 20);
    s.units = [];
    run(s, 60, { ...IDLE, ax: 1, ay: 0, buttons: BTN_PRIMARY });
    expect(s.zhp[i]).toBeLessThan(hp);
  });
  it('a few zombies tear down an early wall within seconds', () => {
    const s = arena(), p = s.players[0]!;
    p.abilities[1].tier = 1;
    fortify(s);
    for (let n = 0; n < 6; n++) s.spawnZombie(Z_WALKER, 600 + n * 25, 725, 0);
    let ticks = 0;
    while (walls(s).length === 4 && ticks < 60 * 60) { s.step([IDLE]); ticks++; }
    expect(ticks / 60).toBeLessThan(18);
  });
  it('cannot see through walls', () => {
    const s = arena(), p = s.players[0]!;
    build(s, 0);
    run(s, 1);
    expect(s.map.lineOfSight(p.x, p.y, 1100, p.y)).toBe(false);
    expect(s.map.lineOfSight(p.x, p.y, 700, p.y)).toBe(true);
    s.units = [];
    run(s, 1);
    expect(s.map.lineOfSight(p.x, p.y, 1100, p.y)).toBe(true);
  });
  it('stop acid and bullets, those of the builder too', () => {
    const s = arena(), p = s.players[0]!;
    build(s, 0);
    const wall = walls(s).find((u) => u.y === 725)!, hp = wall.hp;
    s.shots.push({ id: 1, x: 1040, y: 725, px: 1040, py: 725, vx: -300, vy: 0, life: 2, damage: 30 });
    s.spawnBullet(p.x + 16, p.y, 0, 900, 1, 40, 0, 3, 0, 0, false, false, 0);
    run(s, 30);
    expect(s.shots.length).toBe(0);
    expect(s.bn).toBe(0);
    expect(wall.hp).toBeLessThan(hp - 40); // less what the mason has repaired meanwhile
    expect(p.hp).toBe(p.stats.maxHp);
  });
});

describe('the mason', () => {
  it('repairs own structures close by, slowly', () => {
    const s = arena(), p = s.players[0]!;
    const near = addUnit(s, p, 'wall', 1025, 725, 1)!, far = addUnit(s, p, 'wall', 1425, 725, 1)!;
    near.hp = far.hp = 100;
    run(s, 600);
    expect(near.hp).toBeCloseTo(100 + near.max * MASON.perSecond * 10, 0);
    expect(far.hp).toBe(100);
  });
  it('does not repair what a zombie is biting', () => {
    const s = arena(), p = s.players[0]!, wall = addUnit(s, p, 'wall', 975, 725, 1)!;
    s.spawnZombie(Z_WALKER, 1014, 725, 0);
    s.zstun[only(s)] = 1e9;
    wall.hp = 100;
    run(s, 120);
    expect(wall.hp).toBeLessThanOrEqual(100);
  });
});

describe('spike trap', () => {
  it('time alone does nothing to it, and it stays for the next wave', () => {
    const s = arena(), p = s.players[0]!;
    addZone(s, p, 'spikes', 1200, 725, 1);
    run(s, 60 * 60);
    s.startWave();
    expect(s.zones.map((z) => z.life)).toEqual([ZONES.spikes.life]);
  });
  it('one on top of another renews it, and there is no end to how many', () => {
    const s = arena(), p = s.players[0]!;
    const lay = () => { p.weaponCd = [0, 0]; p.ammo[1] = 3; p.buttons = 0; run(s, 1, { ...IDLE, buttons: BTN_SECONDARY }); };
    lay();
    s.zones[0]!.life = 3;
    lay();
    expect(s.zones.map((z) => z.life)).toEqual([ZONES.spikes.life]);
    for (let n = 1; n < 12; n++) { p.x = p.px = 325 + n * 110; p.y = p.py = 325; lay(); }
    expect(s.zones.length).toBe(12);
  });
  it('has a supply that fills up one at a time, whatever the builder does, faster with every level', () => {
    for (const tier of [1, 2, 3, 4]) {
      const s = arena(), p = s.players[0]!, most = capacity('trap');
      p.weapons[1].tier = tier;
      for (let n = 0; n < most + 1; n++) {
        p.x = p.px = 325 + n * 110;
        p.buttons = 0;
        run(s, 1, { ...IDLE, buttons: BTN_SECONDARY });
        run(s, 30);
      }
      expect([s.zones.length, p.ammo[1]]).toEqual([most, 0]);
      const each = weaponAt('trap', tier).reload!;
      let ticks = 0;
      while (p.ammo[1] < most && ticks < 6000) { run(s, 1, { ...IDLE, buttons: BTN_PRIMARY }); ticks++; }
      // The first one began when the first trap was laid
      const slower = 1 + most * CROWDING.trap;
      expect(ticks / 60).toBeGreaterThan(each * most * slower - (most + 1) * 0.55 * slower);
      expect(ticks / 60).toBeLessThan(each * most * slower);
    }
  });
  it('is one per press, also while holding', () => {
    const s = arena(), p = s.players[0]!;
    p.buttons = 0;
    run(s, 100, { ...IDLE, mx: 1, buttons: BTN_SECONDARY });
    expect(s.zones.length).toBe(1);
  });
  it('can be upgraded in the shop, but nothing else takes its place', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const s = new Sim(seed, 1, { characters: ['builder'] }), p = s.players[0]!;
      s.wave = 12;
      (s as unknown as { openShop: () => void }).openShop();
      p.money = 1e6;
      expect([s.levelUp(0, 1, 2), p.weapons[1].tier]).toEqual([true, 2]);
      for (const [n, o] of p.offers.entries()) if (o.kind === 'weapon') {
        seen.add(weapon(o.id).cat);
        for (const slot of [0, 1] as const) s.buy(0, n, slot);
        expect(p.weapons[1].id).toBe('trap');
        expect(weapon(p.weapons[0].id).kind).not.toBe('tool');
      }
    }
    expect([...seen].sort()).toEqual(['gun', 'heavy']);
  });
  it('wears out by being walked over, less when upgraded', () => {
    const life = (power: number) => {
      const s = arena(), p = s.players[0]!;
      addZone(s, p, 'spikes', 1200, 725, power);
      for (let n = 0; n < 4; n++) { s.spawnZombie(Z_BRUTE, 1200, 725, 0); s.zstun[only(s)] = 1e9; }
      run(s, 120);
      return s.zones[0]!.life;
    };
    expect(life(1)).toBeLessThan(ZONES.spikes.life - 3);
    expect(life(1.9)).toBeGreaterThan(life(1));
  });
});

it('furious zombies tear walls down fast', () => {
  const s = arena(), p = s.players[0]!, wall = addUnit(s, p, 'wall', 975, 725, 1)!;
  s.spawnZombie(Z_WALKER, 1014, 725, 0);
  const pinned = (ticks: number) => {
    for (let t = 0; t < ticks; t++) { s.zx[only(s)] = 1014; s.zy[only(s)] = 725; run(s, 1); }
  };
  s.god = true;
  pinned(60 * 5);
  expect(s.units).toContain(wall);
  pinned(60 * 300);
  expect(s.units).not.toContain(wall);
});

it('walls survive a save and the next wave', () => {
  const s = arena();
  fortify(s);
  const again = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
  expect(again.units).toEqual(s.units);
  expect(again.map.blocked).toEqual(s.map.blocked);
  s.startWave();
  expect(walls(s).length).toBe(4);
});

describe('the hop', () => {
  const AIR = 120;
  /** Taps the utility while walking this way, or while looking there and standing still, and waits for the landing */
  function hop(s: Sim, a: number, walking = true): { ticks: number; hopped: boolean } {
    const p = s.players[0]!, way = { ax: Math.cos(a), ay: Math.sin(a), ...(walking ? { mx: Math.cos(a), my: Math.sin(a) } : { mx: 0, my: 0 }) };
    p.buttons = 0;
    s.step([{ ...way, buttons: BTN_ABILITY1 }]);
    const hopped = hopping(p);
    let ticks = 0;
    while (hopping(p) && ticks < AIR) { s.step([IDLE]); ticks++; }
    return { ticks, hopped };
  }
  const stuck = (s: Sim) => { const p = s.players[0]!, out = pushOut(barring(s, p), s.map, p.x, p.y, PLAYER_RADIUS - 0.2); return out.x !== p.x || out.y !== p.y; };

  it('level I clears one piece from right in front of it, from everywhere and at every angle', () => {
    let tried = 0, over = 0;
    for (let n = 0; n < 360; n++) {
      const s = arena(), p = s.players[0]!, face = (n * Math.PI) / 180;
      p.abilities[0].tier = p.abilities[1].tier = 1;
      // Anywhere on the tile, and then as close to the piece as walking gets
      p.x = p.px = 925 + ((n * 7) % 23) - 11; p.y = p.py = 725 + ((n * 13) % 23) - 11;
      build(s, face);
      const wall = walls(s)[0]!;
      const to = Math.atan2(wall.y - p.y, wall.x - p.x);
      run(s, 40, { mx: Math.cos(to), my: Math.sin(to), buttons: 0 });
      const from = { x: p.x, y: p.y };
      // At a corner the builder slides along the piece, so the way over it is looked at again
      expect(hop(s, Math.atan2(wall.y - p.y, wall.x - p.x), n % 2 === 0).hopped).toBe(true);
      tried++;
      // On the other side: the piece is between the two places
      if ((wall.x - from.x) * (wall.x - p.x) + (wall.y - from.y) * (wall.y - p.y) < 0) over++;
      expect(stuck(s), String(n)).toBe(false);
    }
    expect([tried, over]).toEqual([360, 360]);
  });
  it('goes over a site, a crowd and out of a closed room', () => {
    const s = arena(), p = s.players[0]!;
    tap(s, 0);
    hop(s, 0);
    expect(p.x).toBeGreaterThan(1000);
    expect(sites(s).length).toBe(1);
    const t = arena(), q = t.players[0]!;
    fortify(t);
    for (let n = 0; n < 12; n++) t.spawnZombie(Z_WALKER, 1015 + (n % 3) * 15, 700 + n * 5, 0);
    q.abilities[0].tier = 3;
    hop(t, 0);
    expect(q.x).toBeGreaterThan(1015);
    expect(q.hp).toBe(q.stats.maxHp);
  });
  it('gets further with every level, and is ready again sooner', () => {
    const far = [1, 2, 3, 4, 5].map((tier) => {
      const s = arena(), p = s.players[0]!, x = p.x;
      p.abilities[0].tier = tier;
      hop(s, 0);
      expect(p.x - x, String(tier)).toBeGreaterThan(hopDistance(tier) - HOP.speed / 60 - 1);
      expect(p.x - x).toBeLessThan(hopDistance(tier) + HOP.speed / 60 + 1);
      return p.x - x;
    });
    for (let n = 1; n < 5; n++) expect(far[n]).toBeGreaterThan(far[n - 1]! + 20);
    expect(ABILITIES.hop.cooldown).toBeGreaterThan(0);
  });
  it('nobody is bitten or attacks in the air', () => {
    const s = arena(), p = s.players[0]!;
    for (let n = 0; n < 20; n++) s.spawnZombie(Z_WALKER, 940 + n * 10, 725, 0);
    p.buttons = 0;
    s.step([{ mx: 1, my: 0, buttons: BTN_ABILITY1 }]);
    while (hopping(p)) {
      s.step([{ mx: 0, my: 0, buttons: BTN_PRIMARY | BTN_SECONDARY }]);
      if (hopping(p)) expect([p.hp, p.strike > 0, s.zones.length]).toEqual([p.stats.maxHp, false, 0]);
    }
  });
  it('never crosses trucks or the border, and costs nothing where it cannot start', () => {
    const s = arena(), p = s.players[0]!;
    for (let r = 0; r < 28; r++) s.map.solid[r * 48 + 19] = 1; // a line of containers right of the builder
    p.x = p.px = 950 - PLAYER_RADIUS;
    expect(hop(s, 0).hopped).toBe(false);
    expect(p.abilityCd[0]).toBe(0);
    p.x = p.px = 900;
    hop(s, 0.4);
    expect(p.x).toBeLessThanOrEqual(950 - PLAYER_RADIUS + 0.1);
  });
  it('on a real map it never ends in something solid or outside, whatever is built around it', () => {
    let hops = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Sim(seed, 1, { characters: ['builder'] }), p = s.players[0]!;
      s.startWave(); s.toSpawn = 0; s.spawnZombie(0, 1e5, 1e5, 0); s.zstun[0] = 1e9; s.god = true;
      for (let n = 0; n < 120; n++) {
        const a = (n * 2.399) % (Math.PI * 2);
        for (const x of p.abilities) x.tier = 1 + (n % 5);
        p.abilityCd = [0, 0];
        if (n % 3 === 0) { tap(s, a); for (const u of sites(s)) u.life = Math.min(u.life, 0.02); run(s, 3); }
        run(s, 14, { mx: Math.cos(a), my: Math.sin(a), buttons: 0 });
        const before = { x: p.x, y: p.y }, { hopped } = hop(s, a + (n % 5) * 0.2);
        if (hopped) hops++;
        else expect([p.abilityCd[0], Math.hypot(p.x - before.x, p.y - before.y) < 8]).toEqual([0, true]);
        expect(stuck(s), `${seed} ${n}`).toBe(false);
        expect(p.x >= PLAYER_RADIUS && p.y >= PLAYER_RADIUS && p.x <= WORLD_W - PLAYER_RADIUS && p.y <= WORLD_H - PLAYER_RADIUS).toBe(true);
      }
    }
    expect(hops).toBeGreaterThan(900);
  });
  it('is predicted to the same place', () => {
    const make = () => { const s = arena(), p = s.players[0]!; p.abilities[0].tier = 1; addUnit(s, p, 'wall', 975, 725, 1); run(s, 1); p.buttons = 0; return s; };
    const server = make(), client = make();
    client.replica = true;
    for (let i = 0; i < 60; i++) {
      const input = { mx: 1, my: 0.2, buttons: i ? 0 : BTN_ABILITY1 };
      server.step([input]);
      client.predict(0, input, false);
      const [a, b] = [server.players[0]!, client.players[0]!];
      expect([b.x, b.y, b.form].map((v) => Math.round(v * 1000))).toEqual([a.x, a.y, a.form].map((v) => Math.round(v * 1000)));
    }
    expect(server.players[0]!.x).toBeGreaterThan(1000);
  });
});

it('a run from before the traps were a tool goes on', () => {
  const s = arena();
  s.zx[0] = s.zy[0] = 100; // the one that keeps the wave going is outside, where no saved run has any
  const old = JSON.parse(JSON.stringify(saveSim(s)));
  Object.assign(old.players[0], { weapons: [{ id: 'hammer', tier: 1 }, { id: 'rifle', tier: 3 }], abilities: [{ id: 'wall', tier: 4 }, { id: 'trap', tier: 2 }], ammo: [0, 5] });
  const p = loadSim(old)!.players[0]!;
  expect([p.weapons, p.abilities]).toEqual([[{ id: 'rifle', tier: 3 }, { id: 'trap', tier: 2 }], [{ id: 'hop', tier: 1 }, { id: 'wall', tier: 4 }]]);
  expect(p.ammo).toEqual([capacity('rifle'), capacity('trap')]);
  old.players[0].weapons[0].id = 'nonsense';
  expect(loadSim(old)).toBeNull();
});
