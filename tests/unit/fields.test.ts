/** A field is a theme and a seed: what every field has to be, and what happens when a run goes on to another one. docs/fields.md */
import { describe, expect, it } from 'vitest';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { Bots } from '../../src/sim/bot';
import { UNITS, ZOMBIES, type CharacterId } from '../../src/sim/content';
import { THEME_IDS, buildField } from '../../src/sim/fields';
import { inspect, isGood } from '../../src/sim/fields/check';
import { startOf } from '../../src/sim/fields/move';
import { COLS, GameMap, ROWS, TILE } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, abilityStock, type GameSetup, type Player } from '../../src/sim/sim';
import { addUnit, addZone } from '../../src/sim/units';
import { go, room } from './rooms';
import { World } from './world';

const SEEDS = 1000;
/** So that somebody notices when the yards of all runs become others */
const digest = (v: unknown): number => [...JSON.stringify(v)].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7);
const run = (characters: CharacterId[], fields: GameSetup['fields'] = 'new', seed = 7): Sim => new Sim(seed, characters.length, { characters, fields });
/** From the middle of a wave into the shop */
function toShop(s: Sim): void { s.toSpawn = 0; s.zn = 0; s.openShop(); }
const clear = (s: Sim, at: { x: number; y: number }, r: number): boolean => { s.map.collide(at.x, at.y, r); return Math.hypot(s.map.ox - at.x, s.map.oy - at.y) < 1e-6; };

describe.each(THEME_IDS)('The theme %s', (theme) => {
  it('makes only good fields, and the same one out of the same seed', () => {
    for (let i = 0; i < SEEDS; i++) {
      const seed = i < SEEDS / 2 ? i : 0xffffffff - i * 7919, site = buildField({ theme, seed });
      expect(inspect(site.solid), `seed ${seed}`).toMatchObject({ cut: 0, ends: 0, start: true });
      expect(isGood(site.solid), `seed ${seed}`).toBe(true);
      // Out of tries it would be empty
      expect(site.props.length, `seed ${seed}`).toBeGreaterThan(5);
      const taken = new Uint8Array(COLS * ROWS);
      for (const { c, r, w, h } of site.props) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) { expect(taken[y * COLS + x]).toBe(0); taken[y * COLS + x] = 1; }
      expect(taken).toEqual(site.solid);
      if (i % 50 === 0) expect(buildField({ theme, seed }).props).toEqual(site.props);
    }
  });
});

it('an empty field, the last resort, is a good one, and a field that is not is found', () => {
  const solid = new Uint8Array(COLS * ROWS), put = (c: number, r: number, v = 1) => { solid[r * COLS + c] = v; };
  expect(isGood(solid)).toBe(true);
  // A corner nobody gets to, and then with one way in
  put(1, 0); put(0, 1);
  expect(inspect(solid)).toMatchObject({ cut: 1, ends: 1 });
  put(1, 0, 0);
  expect(inspect(solid)).toMatchObject({ cut: 0, ends: 1 });
  put(0, 1, 0); put(COLS / 2 - 1, ROWS / 2);
  expect(inspect(solid).start).toBe(false);
});

it('the yard of a seed is the one it has always been', () => {
  const { props, lamps } = new GameMap({ theme: 'yard', seed: 7 });
  expect([props.length, digest(props), digest(lamps)]).toMatchInlineSnapshot(`
    [
      26,
      1852399638,
      2087055877,
    ]
  `);
});

describe('After a wave', () => {
  it('there is another field, or the same one for the whole run, and the arena keeps its own', () => {
    const [moves, stays] = [run(['survivor']), run(['survivor'], 'same')], first = structuredClone(moves.map.field);
    for (const s of [moves, stays]) toShop(s);
    expect(stays.map.field).toEqual(first);
    expect(moves.map.field).not.toEqual(first);
    const second = structuredClone(moves.map.field);
    moves.players[0]!.ready = false; moves.setReady(0, true);
    expect([moves.phase, moves.map.field]).toEqual(['wave', second]);
    const arena = new Sim(7, 2, { mode: 'arena', fields: 'new' });
    arena.openShop();
    expect(arena.map.field).toEqual(first);
  });

  it('everybody stands in the middle, nothing is left of the old field, and companions have come along', () => {
    const everybody: CharacterId[] = ['hunter', 'builder', 'necromancer', 'engineer', 'livewire', 'medic'];
    for (let seed = 1; seed <= 40; seed++) {
      const s = run(everybody, 'new', seed);
      s.god = true;
      for (const [i, p] of s.players.entries()) { p.x = 60 + i * 400; p.y = 60; addUnit(s, p, 'turret', p.x, p.y + 60, 1); addUnit(s, p, 'risenWalker', p.x, p.y, 1); addZone(s, p, 'spikes', p.x, p.y, 1); }
      for (let t = 0; t < 30; t++) s.step([]);
      toShop(s);
      expect([s.zones, s.barrels, s.corpses, s.shots, s.due, s.internals.fuses, s.coins]).toEqual([[], [], [], [], [], [], []]);
      expect(s.units.map((u) => u.kind)).toEqual(['dog']);
      for (const u of s.units) { expect(clear(s, u, UNITS[u.kind].radius)).toBe(true); expect(Math.hypot(u.x - s.players[0]!.x, u.y - s.players[0]!.y)).toBeLessThan(80); }
      s.players.forEach((p, i) => { expect({ x: p.x, y: p.y }).toMatchObject({ x: startOf(i, 6).x, y: startOf(i, 6).y }); expect(clear(s, p, 15)).toBe(true); });
      for (const p of s.players) s.setReady(p.id, true);
      expect(s.phase).toBe('wave');
      expect(s.barrels.length).toBeGreaterThan(0);
      for (const b of s.barrels) expect(s.map.isSolid(b.x, b.y)).toBe(false);
      // The zombies know the way there before anybody takes a step
      expect(s.map.dist[Math.floor(s.players[0]!.y / TILE) * COLS + Math.floor(s.players[0]!.x / TILE)]).toBe(0);
    }
  });

  it('whoever has built something places it anew at once, with nothing to wait for, and learns nothing by it', () => {
    for (const [char, id] of [['engineer', 'turret'], ['livewire', 'pylon'], ['builder', 'wall']] as const) {
      const s = run([char]), p = s.players[0] as Player, slot = p.abilities.findIndex((a) => a.id === id) as 0 | 1, usual = abilityStock(p, slot);
      expect(slot, char).toBeGreaterThanOrEqual(0);
      for (let n = 0; n < 3; n++) addUnit(s, p, id, p.x + 200 + n * 60, p.y, 1);
      toShop(s);
      expect(s.units).toEqual([]);
      // It survives a reload in the shop
      const b = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
      for (const sim of [s, b]) {
        const q = sim.players[0]!;
        sim.setReady(0, true);
        sim.map.solid.fill(0); sim.barrels = []; sim.toSpawn = 0; sim.spawnZombie(0, 60, 60, 0);
        expect(abilityStock(q, slot), char).toBe(usual + 3);
        const xp = q.abilities[slot].xp;
        let placed = 0;
        for (let t = 0; t < 400 && placed < 3; t++) {
          const before = abilityStock(q, slot);
          sim.step([{ mx: 1, my: 0, buttons: t % 20 < 4 ? (slot ? 8 : 4) : 0 }]);
          if (abilityStock(q, slot) < before) placed++;
        }
        expect([placed, abilityStock(q, slot)], char).toEqual([3, usual]);
        expect(q.abilities[slot].xp, char).toBe(xp);
      }
    }
  });

  it('with the same field for the run everything stays where it was', () => {
    const s = run(['engineer'], 'same'), p = s.players[0]!;
    addUnit(s, p, 'turret', p.x + 100, p.y, 1);
    p.stock = [3, 3];
    toShop(s); s.setReady(0, true);
    expect([s.units.length, p.abilityCd]).toEqual([1, [0, 0]]);
  });

  it('computer players get on with it, and nobody ever stands in something', () => {
    const s = run(['survivor', 'builder', 'hunter', 'livewire'], 'new', 11), bots = new Bots(11), fields = new Set<number>();
    for (const p of s.players) p.cpu = 'hard';
    s.god = true;
    for (let t = 0; t < 40_000 && s.wave < 6; t++) {
      if (s.phase === 'shop') { fields.add(s.map.field!.seed); bots.shop(s); }
      s.step(bots.drive(s, []));
      s.events = [];
      if (t % 20 || s.phase !== 'wave') continue;
      for (const p of s.players) expect(s.map.isSolid(p.x, p.y)).toBe(false);
      for (let i = 0; i < s.zn; i++) expect(s.map.isSolid(s.zx[i]!, s.zy[i]!), ZOMBIES[s.ztype[i]!]!.hp.toString()).toBe(false);
    }
    expect([s.wave, fields.size]).toEqual([6, 5]);
  });
});

describe('Saved', () => {
  const json = (s: Sim) => JSON.parse(JSON.stringify(saveSim(s)));
  it('it is a theme and a seed, and goes on exactly as before', () => {
    const a = run(['survivor', 'builder']);
    toShop(a);
    expect(Object.keys(json(a).map).sort()).toEqual(['dist', 'field']);
    const b = loadSim(json(a))!;
    for (const s of [a, b]) for (const p of s.players) s.setReady(p.id, true);
    for (const s of [a, b]) for (let t = 0; t < 300; t++) s.step([{ mx: 1, my: 0.3, buttons: 1 }, { mx: -1, my: 0, buttons: 1 }]);
    for (const s of [a, b]) toShop(s);
    expect(json(b)).toEqual(json(a));
  });

  /** As it was written before a field was a theme and a seed */
  function old(s: Sim) { const o = json(s); delete o.fields; o.map = { props: structuredClone(s.map.props), lamps: structuredClone(s.map.lamps), solid: Array.from(s.map.solid), dist: o.map.dist }; return o; }
  it('an old one keeps its list and goes on playing', () => {
    const a = run(['survivor'], 'same', 5), b = loadSim(JSON.parse(JSON.stringify(old(a))))!;
    expect([b.map.field, b.fields, b.map.props, b.map.lamps, [...b.map.solid]]).toEqual([null, 'same', a.map.props, a.map.lamps, [...a.map.solid]]);
    for (const s of [a, b]) { toShop(s); s.setReady(0, true); for (let t = 0; t < 200; t++) s.step([{ mx: 1, my: 0, buttons: 1 }]); }
    expect(old(b)).toEqual(old(a));
    // And once more, still without a seed
    const c = loadSim(json(b))!;
    expect([c.map.field, c.map.props]).toEqual([null, a.map.props]);
    // Mostly the seed of its run is the one of its field
    expect([c.map.recognise({ theme: 'yard', seed: 6 }), c.map.field]).toEqual([false, null]);
    expect([c.map.recognise({ theme: 'yard', seed: 5 }), c.map.field]).toEqual([true, { theme: 'yard', seed: 5 }]);
  });

  it('a room goes on somewhere else with the field it is on', () => {
    const r = room(3, 2);
    r.sim!.fields = 'new';
    toShop(r.sim!);
    const b = decodeCheckpoint(encodeCheckpoint(r), () => 1)!;
    expect([b.sim!.fields, b.sim!.map.field, b.sim!.map.props]).toEqual(['new', r.sim!.map.field, r.sim!.map.props]);
    go(b, 30);
  });
});

describe('Online', () => {
  it('everybody is on the field of the server: whoever plays, whoever was away while it changed, and whoever comes later', () => {
    const w = new World(40, 5), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.3); b.net.join('TEST', 1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!, same = (...all: typeof a[]) => { for (const c of all) expect([c.net.sim!.map.field, c.net.sim!.map.props, [...c.net.sim!.map.solid]]).toEqual([s.map.field, s.map.props, [...s.map.solid]]); };
    s.god = true;
    same(a, b);
    const first = s.map.field;
    b.cut(false);
    toShop(s); w.run(1);
    expect(s.map.field).not.toEqual(first);
    same(a);
    b.online = true; w.run(6);
    same(a, b);
    const c = w.client(); c.net.join('TEST', 1); w.run(1);
    same(a, b, c);
    for (const p of s.players) s.setReady(p.id, true);
    w.run(1);
    expect(s.phase).toBe('wave');
    // Nobody is set back by something that only one side knows
    for (const x of [a, b, c]) for (const pid of x.net.own) expect(Math.hypot(x.net.sim!.players[pid]!.x - s.players[pid]!.x, x.net.sim!.players[pid]!.y - s.players[pid]!.y)).toBeLessThan(60);
  });
});
