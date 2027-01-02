import { describe, expect, it } from 'vitest';
import { addUnit } from '../../src/sim/units';
import { botInput, botShop } from '../../src/sim/bot';
import { BASE_STATS, ZOMBIES } from '../../src/sim/content';
import { WORLD_W } from '../../src/sim/map';
import { BULLET_ARRAYS, SAVE_VERSION, ZOMBIE_ARRAYS, loadSim, saveSim } from '../../src/sim/save';
import { Sim } from '../../src/sim/sim';

function advance(s: Sim, ticks: number): void {
  for (let t = 0; t < ticks && s.phase !== 'over'; t++) {
    s.events = [];
    if (s.phase === 'shop') s.players.forEach((p) => botShop(s, p.id));
    else s.step(s.players.map((p) => botInput(s, p.id)));
  }
}
const json = (s: Sim) => JSON.parse(JSON.stringify(saveSim(s)));
function restore(s: Sim): Sim {
  const r = loadSim(json(s));
  expect(r).not.toBeNull();
  return r!;
}

/** Several waves of bot play, then everything that can be in flight at once. god keeps the bots alive. */
function busy(): Sim {
  const s = new Sim(8, 2);
  s.god = true;
  for (let t = 0; t < 60000 && s.wave < 4; t++) advance(s, 1);
  advance(s, 300);
  expect(s.phase).toBe('wave');
  const [a, b] = s.players as [Sim['players'][0], Sim['players'][0]];
  a.weapons[0] = { id: 'rifle', tier: 2 };
  a.weapons[1] = { id: 'machete', tier: 1 };
  a.abilities = [{ id: 'dash', tier: 1 }, { id: 'turret', tier: 1 }];
  b.weapons[0] = { id: 'launcher', tier: 1 };
  for (let i = 0; i < 300; i++) s.spawnZombie(i % 6, a.x + 200 + (i % 20) * 9, a.y - 150 + Math.floor(i / 20) * 20, i % 7 ? 0 : 0.5);
  a.abilityCd = [0, 0];
  b.abilities[1] = { id: 'grenade', tier: 1 };
  b.abilityCd = [0, 0];
  a.buttons = b.buttons = 0;
  s.step([{ mx: 1, my: 0, buttons: 1 | 8 }, { mx: -1, my: 0, buttons: 1 | 8 }]);
  // The turret stays, but it does not shoot all the time
  for (let t = 0; t < 600 && !(s.bn && s.grenades.length && s.units.length && s.coins.length && s.barrels.length && s.shots.length); t++) advance(s, 1);
  s.throwGrenade(b, b.x, b.y, 0.5, 1);
  addUnit(s, a, 'turret', a.x, a.y, 1);
  // A barrel about to go off leaves a fuse behind
  s.barrels[0]!.hp = 0;
  for (const p of s.players) { p.weaponCd = [0, 0]; p.buttons = 0; p.dash = 0; p.swap = 0; p.active = 0; p.ammo = [4, 4]; p.reload = 0; }
  s.events = [];
  // Towards the middle: whoever stands at the edge would only hit the wall
  s.step(s.players.map((p) => ({ mx: p.x < WORLD_W / 2 ? 1 : -1, my: 0, buttons: 1 })));
  const counts = { zombies: s.zn, bullets: s.bn, grenades: s.grenades.length, units: s.units.length, coins: s.coins.length, barrels: s.barrels.length, shots: s.shots.length, fuses: s.internals.fuses.length };
  for (const [name, n] of Object.entries(counts)) expect(n, name).toBeGreaterThan(0);
  return s;
}

describe('Saved runs', () => {
  describe('continue exactly like the original', () => {
    // One long wave with both of them, in parts so that none takes long. Each part goes on where the one before has stopped, and alone it plays what comes before as well.
    const PART = 5000, PARTS = 6;
    let both: [Sim, Sim] | null = null, steps = 0;
    const same = ([a, b]: [Sim, Sim]) => expect(json(b)).toEqual(json(a));
    function until(end: number): [Sim, Sim] {
      if (!both) { const a = busy(); both = [a, restore(a)]; same(both); }
      for (; steps < end && both[0].phase !== 'shop'; steps++) for (const s of both) advance(s, 1);
      return both;
    }
    it('with everything in flight', () => { for (let n = 1; n <= 4; n++) same(until(n * 250)); });
    it.each(Array.from({ length: PARTS }, (_, i) => i + 1))('later in the wave, part %i', (part) => same(until(part * PART)));
    it('and across a shop', () => {
      const pair = until(40_000);
      expect(pair[0].phase).toBe('shop');
      for (const s of pair) advance(s, 600);
      same(pair);
    });
  });

  it('restore the shop with the same offers', () => {
    const a = new Sim(3, 2);
    a.god = true;
    for (let t = 0; t < 30000 && a.phase !== 'shop'; t++) advance(a, 1);
    a.players.forEach((p) => { p.money = 500; });
    a.buy(0, 1);
    a.setReady(1, true);
    const b = restore(a);
    expect(b.phase).toBe('shop');
    expect(b.players.map((p) => p.offers)).toEqual(a.players.map((p) => p.offers));
    expect(b.players[1]!.ready).toBe(true);
    expect(b.reroll(0)).toBe(a.reroll(0));
    expect(b.players[0]!.offers).toEqual(a.players[0]!.offers);
    a.setReady(0, true);
    b.setReady(0, true);
    advance(a, 300);
    advance(b, 300);
    expect(b.wave).toBe(2);
    expect(json(b)).toEqual(json(a));
  });

  it('keep what is locked, and take first aid out of the offers of older versions', () => {
    const s = new Sim(3, 1), p = s.players[0]!;
    s.openShop();
    const before = structuredClone(p.offers);
    expect(s.lock(0, 2, true)).toBe(true);
    const data = json(s);
    data.players[0].offers.unshift({ kind: 'medkit', price: 9, sold: false });
    const r = loadSim(data)!, q = r.players[0]!;
    expect(q.offers).toEqual(p.offers);
    expect(q.offers.map((o) => !!o.locked)).toEqual(before.map((_, i) => i === 2));
    q.money = 1e4;
    expect(r.reroll(0)).toBe(true);
    expect(q.offers[2]).toEqual({ ...before[2], locked: q.offers[2]!.locked });
    data.players[0].offers[3].locked = 'yes';
    expect(loadSim(data)).toBeNull();
  });

  it('give players the defaults for fields an older version did not save', () => {
    const s = new Sim(1, 1);
    s.players[0]!.money = 42;
    const data = json(s);
    delete data.players[0].rage;
    delete data.players[0].medkits;
    delete data.players[0].items;
    delete data.players[0].stats.luck;
    data.players[0].somethingNewer = 1;
    const p = loadSim(data)!.players[0]!;
    expect(p).toMatchObject({ money: 42, rage: 0, medkits: 0, items: {} });
    expect(p.stats.luck).toBe(BASE_STATS.luck);
    expect(p).not.toHaveProperty('somethingNewer');
  });

  it('from before abilities had a fixed place keep what fits and fill up the rest', () => {
    const old = (char: string, abilities: [string, number][]) => {
      const data = json(new Sim(1, 1));
      Object.assign(data.players[0], { char, abilities: abilities.map(([id, tier]) => ({ id, tier })) });
      return loadSim(data)!.players[0]!.abilities.map((a) => `${a.id}${a.tier}`);
    };
    expect(old('tank', [['shockwave', 2], ['grenade', 1]])).toEqual(['ram1', 'shockwave2']);
    expect(old('engineer', [['turret', 1], ['mine', 3]])).toEqual(['springplate1', 'mine3']);
    // The teleporter became the spring plate, at the same level
    expect(old('engineer', [['blink', 4], ['turret', 2]])).toEqual(['springplate4', 'turret2']);
    // The dive roll of the gunner became bullet time
    expect(old('gunner', [['roll', 4], ['storm', 2]])).toEqual(['bullettime4', 'storm2']);
    expect(old('survivor', [['grenade', 2], ['dash', 3]])).toEqual(['dash3', 'grenade2']);
    expect(old('acrobat', [['roll', 2], ['dash', 1]])).toEqual(['roll2', 'grenade1']);
    expect(old('survivor', [['dash', 2], ['turret', 3]])).toEqual(['dash2', 'turret3']);
  });

  it('from when abilities had three levels are not weaker afterwards', () => {
    const data = json(new Sim(1, 1));
    data.players[0].abilities = [{ id: 'dash', tier: 1 }, { id: 'grenade', tier: 3 }];
    expect(loadSim(data)!.players[0]!.abilities.map((a) => a.tier)).toEqual([1, 3]);
    delete data.levels;
    expect(loadSim(data)!.players[0]!.abilities.map((a) => a.tier)).toEqual([3, 5]);
  });

  it('are rejected when malformed, unknown or from another version', () => {
    const s = busy(), good = json(s);
    expect(loadSim(good)).not.toBeNull();
    for (const data of [null, undefined, 0, 'x', [], {}]) expect(loadSim(data)).toBeNull();
    const broken: ((d: any) => unknown)[] = [
      (d) => (d.version = SAVE_VERSION + 1),
      (d) => (d.version = SAVE_VERSION - 1),
      (d) => (d.players = []),
      (d) => (d.players[0] = null),
      (d) => (d.players[0].x = null), // what JSON makes of NaN
      (d) => (d.players[1].id = 0),
      (d) => (d.players[0].weapons[0].id = 'raygun'),
      (d) => (d.players[0].weapons[0].id = 'toString'),
      (d) => (d.players[0].abilities[1].id = 'fly'),
      (d) => (d.players[0].items = { cake: 1 }),
      (d) => (d.players[0].offers = [{ kind: 'item', id: 'cake', rarity: 0, price: 1, sold: false }]),
      (d) => (d.players[0].offers = [{ kind: 'pet', price: 1, sold: false }]),
      (d) => (d.zombies.ztype[0] = ZOMBIES.length),
      (d) => d.zombies.zx.pop(),
      (d) => delete d.zombies.zwalk,
      (d) => d.bulletHits.pop(),
      (d) => (d.grenades[0].owner = 4),
      (d) => (d.units[0].owner = -1),
      (d) => (d.coins[0] = 1),
      (d) => d.map.dist.pop(),
      (d) => (d.map = { props: 'none', lamps: [], dist: d.map.dist }),
      (d) => (d.map.field.theme = 'toString'),
      (d) => (d.map.field.seed = 2 ** 32),
      (d) => (d.map.field.seed = -1),
      (d) => (d.map.field.seed = 1.5),
      (d) => (d.fields = 'sometimes'),
      (d) => (d.theme = 'constructor'),
      (d) => (d.tour = 2 ** 32),
      (d) => (d.phase = 'menu'),
      (d) => delete d.rng,
      (d) => delete d.fuses,
    ];
    for (const damage of broken) {
      const data = JSON.parse(JSON.stringify(good));
      damage(data);
      expect(loadSim(data), String(damage)).toBeNull();
    }
    // Every top-level value is checked
    for (const key of Object.keys(good)) expect(loadSim({ ...good, [key]: 'x' }), key).toBeNull();
  });

  // If this fails, Sim has a new field: save and load it in save.ts, or list it here as not part of the state.
  it('know every field of the simulation', () => {
    const saved = [
      'rng', 'map', 'players', 'phase', 'wave', 'tick', 'time', 'god', 'friendlyFire', 'difficulty', 'fields', 'theme', 'tour', 'endless', 'arena', 'toSpawn', 'spawnTotal', 'spawnAcc', 'bossPending', 'omen', 'guests', 'phaseT',
      'nextId', 'nextShot', 'nextCoin', 'nextUnit', 'zn', 'bn', ...ZOMBIE_ARRAYS, ...BULLET_ARRAYS, 'blast', 'shots', 'grenades', 'units', 'zones', 'clods', 'rail', 'trails', 'due', 'corpses', 'barrels', 'coins', 'fuses', 'crates', 'finds', 'arrivals', 'loot', 'trophies', 'claim', 'drop', 'generator', 'told',
    ];
    // Pending events, the online flag, the lab, how players and trains were before the last step (only for the picture), the collision grid that every step and every load rebuilds, and how far the zombie being moved is pushed
    const ignored = ['events', 'dealt', 'replica', 'lab', 'before', 'railBefore', 'cellStart', 'cellItems', 'zcell', 'pushX', 'pushY', 'zslow', 'zmire'];
    expect(Object.keys(new Sim(1, 1)).sort()).toEqual([...saved, ...ignored].sort());
    // restState is only looked at when a run begins, and laid counts for whoever paints it. flowFor only says when dist may stay as it is. A loaded run begins without it and works dist out again, with the same result.
    expect(Object.keys(new Sim(1, 1).map).sort()).toEqual(['solid', 'props', 'lamps', 'exits', 'tips', 'tipped', 'wet', 'tracks', 'creek', 'low', 'dist', 'queue', 'ox', 'oy', 'blocked', 'walls', 'flowFor', 'field', 'restState', 'laid'].sort());
  });
});
