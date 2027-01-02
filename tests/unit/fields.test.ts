/** A field is a theme and a seed: what every field has to be, and what happens when a run goes on to another one. docs/fields.md */
import { describe, expect, it } from 'vitest';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { DEFAULT_SETTINGS } from '../../src/net/protocol';
import { Bots } from '../../src/sim/bot';
import { BOSS_EVERY, UNITS, ZOMBIES, hopping, Z_BROOD, Z_DIGGER, Z_EGG, Z_LOOTER, Z_SPITTER, TRAIN, WADE, Z_BOSS, type CharacterId } from '../../src/sim/content';
import { THEME_IDS, buildField, themeAt } from '../../src/sim/fields';
import { trainAt } from '../../src/sim/fields/trains';
import { DECK, FORD, WATER } from '../../src/sim/fields/types';
import { inspect, isGood, narrow } from '../../src/sim/fields/check';
import { startOf } from '../../src/sim/fields/move';
import { COLS, GameMap, LOW, MOST_TIPS, ROWS, TALL, TILE } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_ABILITY1, PLAYER_RADIUS, Sim, TICK, abilityStock, type GameSetup, type Player } from '../../src/sim/sim';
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
      // The largest boss gets everywhere. The yard is from before that was a rule
      if (theme !== 'yard') expect(narrow(site.solid), `seed ${seed}`).toBe(0);
      // Whoever climbs out of the ground stands in the open
      for (const { x, y } of site.exits) expect(site.solid[Math.floor(y / TILE) * COLS + Math.floor(x / TILE)], `seed ${seed}`).toBe(0);
      expect(site.props.filter((t) => t.tips).length, `seed ${seed}`).toBeLessThanOrEqual(MOST_TIPS);
      // Out of tries it would be empty
      expect(site.props.length, `seed ${seed}`).toBeGreaterThan(5);
      const taken = new Uint8Array(COLS * ROWS);
      for (const { c, r, w, h, low } of site.props) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) { expect(taken[y * COLS + x]).toBe(0); taken[y * COLS + x] = low ? LOW : TALL; }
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

it('the field of a seed is the one it has always been', () => {
  const sums = THEME_IDS.map((theme) => { const { props, lamps, exits } = new GameMap({ theme, seed: 7 }); return [theme, props.length, digest(props), digest(lamps), digest(exits)].join(' '); });
  expect(sums).toMatchInlineSnapshot(`
    [
      "yard 26 1852399638 2087055877 9641",
      "graveyard 99 -1132142614 1147975134 47317191",
      "supermarket 30 734212303 768236928 9641",
      "forest 104 216710243 -908368612 9641",
      "underground 54 487740773 -215437945 9641",
    ]
  `);
});

describe('Something low', () => {
  /** An empty field with a row of stones, or of something tall, across the way between these two places */
  const from = { x: 1000, y: 800 }, to = { x: 1300, y: 800 };
  function across(what: number, char: CharacterId = 'survivor'): Sim {
    const s = run([char], 'same');
    s.map.solid.fill(0); for (let r = 12; r < 20; r++) s.map.solid[r * COLS + 23] = what;
    s.map.low = what === LOW; s.barrels = []; s.toSpawn = 0; s.loot = 0; s.arrivals = [];
    Object.assign(s.players[0]!, { ...from, px: from.x, py: from.y });
    return s;
  }
  const act = (s: Sim, n: number, input: object = {}) => { for (let t = 0; t < n; t++) s.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons: 0, ...input }]); };

  it('is seen over and shot over, and nobody walks through it', () => {
    for (const [what, over] of [[LOW, true], [TALL, false]] as const) {
      const s = across(what), p = s.players[0]!;
      expect([s.map.lineOfSight(from.x, from.y, to.x, to.y), s.map.way(from.x, from.y, to.x, to.y)]).toEqual([over, false]);
      s.spawnZombie(0, to.x, to.y, 0); s.zstun[0] = 9;
      act(s, 60, { buttons: 1 });
      expect(s.zhp[0]! < s.zmax[0]!, String(what)).toBe(over);
      s.zn = 0;
      act(s, 120, { mx: 1 });
      expect(p.x).toBeLessThan(23 * TILE - 10);
    }
  });
  it('is no cover from acid', () => {
    for (const [what, hit] of [[LOW, true], [TALL, false]] as const) {
      const s = across(what), p = s.players[0]!, hp = p.hp;
      s.spawnZombie(0, 60, 60, 99); p.invuln = 0;
      s.shots.push({ id: 1, ...to, px: to.x, py: to.y, vx: -400, vy: 0, life: 2, damage: 5 });
      act(s, 60);
      expect(p.hp < hp, String(what)).toBe(hit);
    }
  });
  it('zombies walk around it, whatever they are, and so do bots with a blade, while the dog and the raised dead get over it', () => {
    for (const [type] of ZOMBIES.entries()) {
      // These have ways of their own
      if ([Z_EGG, Z_LOOTER, Z_DIGGER, Z_BROOD].includes(type)) continue;
      const s = across(LOW);
      s.god = true;
      s.spawnZombie(type, to.x - 60, to.y, 0);
      for (let t = 0; t < 900 && s.zx[0]! > 23 * TILE; t++) act(s, 1);
      // Who spits does not have to come
      if (type !== Z_SPITTER) expect(s.zx[0]!, `type ${type}`).toBeLessThan(23 * TILE);
    }
    const s = across(LOW, 'knight'), bots = new Bots(3);
    s.players[0]!.cpu = 'hard'; s.god = true;
    s.spawnZombie(0, to.x, to.y, 0); s.zhp[0] = s.zmax[0] = 1e6; s.zspd[0] = 0;
    for (let t = 0; t < 900 && s.players[0]!.x < 24 * TILE; t++) s.step(bots.drive(s, []));
    expect(s.players[0]!.x).toBeGreaterThan(24 * TILE);
    for (const char of ['hunter', 'necromancer'] as const) {
      const w = across(LOW, char), p = w.players[0]!;
      w.god = true; p.x = p.px = 1090;
      if (char === 'necromancer') addUnit(w, p, 'risenWalker', p.x + 30, p.y, 1)!.life = 30;
      const u = w.units[0]!;
      w.spawnZombie(0, to.x - 75, to.y, 0); w.zhp[0] = w.zmax[0] = 1e6; w.zspd[0] = 0;
      let most = 0;
      for (let t = 0; t < 240; t++) { act(w, 1); most = Math.max(most, u.x); }
      // It stands on the stones
      expect(most, char).toBeGreaterThan(23 * TILE + 15);
    }
  });
  it('whoever is in the air gets over it, and comes down where one can stand', () => {
    for (const [what, over] of [[LOW, true], [TALL, false]] as const) {
      // A hop across the row
      const hop = across(what, 'builder'), p = hop.players[0]!;
      hop.god = true; p.x = p.px = 1110; p.moving = true;
      act(hop, 2); act(hop, 1, { mx: 1, buttons: BTN_ABILITY1 }); act(hop, 90);
      expect(p.x > 24 * TILE, `hop ${what}`).toBe(over);
      expect(clear(hop, p, PLAYER_RADIUS - 0.1)).toBe(true);
      // So do a dash and a roll, from wherever they begin, and they last until there is ground again
      for (const char of ['survivor', 'pyro', 'acrobat'] as const) for (let from = 960; from < 1136; from += 11) {
        const run = across(what, char), o = run.players[0]!;
        run.god = true; o.x = o.px = from; act(run, 2); act(run, 1, { mx: 1, buttons: BTN_ABILITY1 });
        let t = 0;
        while ((o.dash > 0 || o.roll > 0) && t++ < 60) act(run, 1);
        expect(t).toBeLessThan(60);
        act(run, 1);
        expect(clear(run, o, PLAYER_RADIUS - 0.1)).toBe(true);
        if (from > 1120) expect(o.x > 24 * TILE, `${char} ${what}`).toBe(over);
      }
      // The wire goes around a pole that stands right beside the row
      const swing = across(what, 'livewire'), w = swing.players[0]!, seen = new Set<boolean>();
      swing.god = true; swing.spawnZombie(0, 60, 60, 99); addUnit(swing, w, 'pylon', 1110, 800, 1);
      act(swing, 2); act(swing, 1, { mx: 1, buttons: BTN_ABILITY1 });
      for (let t = 0; t < 900 && (w.sling || t < 2); t++) { act(swing, 1, { my: 1, buttons: t < 150 ? BTN_ABILITY1 : 0 }); seen.add(swing.map.isSolid(w.x, w.y)); }
      expect(seen.has(true), `swing ${what}`).toBe(over);
      expect(w.sling).toBe(0);
      expect(clear(swing, w, PLAYER_RADIUS - 0.1)).toBe(true);
    }
  });
});

describe('One theme after the other', () => {
  it('two or three waves each, never the same twice in a row, and the same for everybody', () => {
    const firsts = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const all = Array.from({ length: 30 }, (_, n) => themeAt(seed * 7919, n + 1, 'new')), parts: number[] = [];
      firsts.add(all[0]!);
      all.forEach((id, n) => { if (id === all[n - 1]) parts[parts.length - 1]!++; else parts.push(1); });
      for (const n of parts.slice(0, -1)) expect([2, 3]).toContain(n);
      expect(new Set(all).size).toBe(THEME_IDS.length);
      expect(all).toEqual(Array.from({ length: 30 }, (_, n) => themeAt(seed * 7919, n + 1, 'new')));
    }
    expect(firsts.size).toBe(THEME_IDS.length);
  });
  it('a run goes through them, also after loading, and with one field it stays in one', () => {
    let a = new Sim(5, 1, { fields: 'new', theme: 'mixed' });
    const same = new Sim(5, 1, { theme: 'mixed' }), met: string[] = [];
    for (let n = 1; n <= 12; n++) {
      expect(a.map.field!.theme).toBe(themeAt(5, n, 'new'));
      met.push(a.map.field!.theme);
      a = loadSim(JSON.parse(JSON.stringify(saveSim(a))))!;
      for (const s of [a, same]) { toShop(s); if (s.phase === 'goal') s.goOn(); s.setReady(0, true); }
      expect(same.map.field!.theme).toBe(themeAt(5, 1, 'same'));
    }
    expect(new Set(met).size).toBe(THEME_IDS.length);
    expect(new Sim(5, 2, { mode: 'arena', theme: 'graveyard' }).map.field!.theme).toBe('yard');
  });
  it('a run that is saved goes on in the themes it always had', () => {
    const initials = (seed: number) => Array.from({ length: 25 }, (_, n) => themeAt(seed, n + 1, 'new')[0]).join('');
    expect([5, 4242, 0xffffffff].map(initials)).toEqual(['yyysssuuggfffggguuufffsss', 'gggfffuuyysssuuufffsssggg', 'uuufffggsssyyyuuyyyfffggg']);
  });
  it('with a new field after every boss it is five waves each, all of them before one comes again, and never the same twice in a row', () => {
    const firsts = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const all = Array.from({ length: 100 }, (_, n) => themeAt(seed * 7919, n + 1, 'boss')), blocks = all.filter((_, n) => n % BOSS_EVERY === 0);
      all.forEach((id, n) => expect(id).toBe(blocks[Math.floor(n / BOSS_EVERY)]));
      for (let n = 0; n < blocks.length; n += THEME_IDS.length) expect(new Set(blocks.slice(n, n + THEME_IDS.length)).size).toBe(THEME_IDS.length);
      blocks.forEach((id, n) => expect(id).not.toBe(blocks[n - 1]));
      firsts.add(all[0]!);
    }
    expect(firsts.size).toBe(THEME_IDS.length);
  });
  it('some of a wave climb out of the graves, and never next to somebody', () => {
    const s = new Sim(3, 1, { theme: 'graveyard' }), p = s.players[0]!;
    s.god = true;
    let out = 0, all = 0;
    for (let n = 0; n < 1500; n++) {
      const had = s.zn; s.step([]);
      for (let i = had; i < s.zn; i++) { all++; if (s.map.exits.some((e) => e.x === s.zpx[i] && e.y === s.zpy[i])) { out++; expect(Math.hypot(s.zx[i]! - p.x, s.zy[i]! - p.y)).toBeGreaterThan(280); } }
    }
    expect(out / all).toBeGreaterThan(0.1);
    expect(out / all).toBeLessThan(0.6);
  });
});

describe('A shelf', () => {
  const store = (setup: GameSetup = {}): Sim => { const s = new Sim(3, 1, { theme: 'supermarket', fields: 'same', ...setup }); s.toSpawn = 0; s.barrels = []; s.arrivals = []; return s; };
  /** The first one that stands along the aisles, and places on both sides of it */
  function beside(s: Sim) {
    const n = s.map.tips.findIndex((t) => t.w > t.h), t = s.map.tips[n]!, x = (t.c + t.w / 2) * TILE;
    return { n, x, above: t.r * TILE - 40, below: (t.r + t.h) * TILE + 40, over: () => s.map.lineOfSight(x, t.r * TILE - 40, x, (t.r + t.h) * TILE + 40), through: () => s.map.way(x, t.r * TILE - 40, x, (t.r + t.h) * TILE + 40) };
  }
  it('falls away from an explosion, buries the zombies there, and from then on one shoots over it', () => {
    const s = store(), at = beside(s), p = s.players[0]!, hp = p.hp;
    Object.assign(p, { x: at.x, y: at.below });
    s.spawnZombie(0, at.x + 90, at.below, 0); s.spawnZombie(0, at.x + 90, at.below + 120, 0);
    expect([at.over(), at.through(), s.map.low]).toEqual([false, false, s.map.props.some((t) => t.low)]);
    s.events = [];
    // Something small does nothing, and neither does something far away
    s.explode(at.x, at.above, 60, 1, 0, false, 0); s.explode(at.x, at.above - 60, 130, 1, 0, false, 0);
    expect(s.map.tipped).toBe(0);
    s.explode(at.x, at.above, 130, 0, 0, false, 0);
    expect([s.map.side(at.n), at.over(), at.through(), s.map.low]).toEqual([2, true, false, true]);
    expect(s.events.filter((e) => e.t === 'topple')).toEqual([{ t: 'topple', n: at.n, x: at.x, y: at.above + 65 }]);
    expect([s.zhp[0]! < s.zmax[0]!, s.zstun[0]! > 0, s.zhp[1], s.zstun[1], p.hp]).toEqual([true, true, s.zmax[1], 0, hp]);
    // It lies there, whatever explodes next to it
    s.explode(at.x, at.below, 130, 0, 0, false, 0);
    expect(s.map.side(at.n)).toBe(2);
  });
  it('lies there after loading and in a room that goes on somewhere else, and stands again in the next wave', () => {
    const s = store(), at = beside(s);
    s.explode(at.x, at.below, 130, 0, 0, false, 0);
    const saved = JSON.parse(JSON.stringify(saveSim(s))), b = loadSim(saved)!;
    expect([b.map.side(at.n), [...b.map.solid]]).toEqual([1, [...s.map.solid]]);
    // What cannot be: on both sides at once, one there is not, and no number at all
    for (const tipped of [3, 2 ** 31, -1, 'x', 0.5]) { saved.map.tipped = tipped; expect(loadSim(saved), String(tipped)).toBeNull(); }
    for (const x of [s, b]) { toShop(x); x.setReady(0, true); for (let t = 0; t < 200; t++) x.step([]); }
    expect([s.phase, s.map.tipped, [...b.map.solid]]).toEqual(['wave', 0, [...s.map.solid]]);
    expect([...s.map.solid]).toEqual([...buildField(s.map.field!).solid]);
  });
  it('lies on the same side for everybody online', () => {
    const w = new World(40, 5), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.3); b.net.join('TEST', 1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!;
    s.god = true; s.map.lay({ theme: 'supermarket', seed: 3 }); w.run(0.5);
    const at = beside(s), sides = () => [a, b].map((c) => [c.net.sim!.map.tipped, c.net.sim!.map.solid.every((v, i) => v === s.map.solid[i])]);
    expect(sides()).toEqual([[0, true], [0, true]]);
    s.explode(at.x, at.above, 130, 0, 0, false, 0); w.run(0.5);
    expect(s.map.tipped).toBeGreaterThan(0);
    expect(sides()).toEqual([[s.map.tipped, true], [s.map.tipped, true]]);
  });
});

describe('Whoever gets into something', () => {
  it.each(THEME_IDS)('comes out of it again, however large it is: %s', (theme) => {
    for (let seed = 0; seed < 20; seed++) {
      const map = new GameMap({ theme, seed });
      for (const p of map.props) for (let y = 7; y < p.h * TILE; y += 12) for (let x = 7; x < p.w * TILE; x += 12) {
        map.collide(p.c * TILE + x, p.r * TILE + y, 13);
        expect(map.isSolid(map.ox, map.oy), `seed ${seed} ${p.kind} ${p.c},${p.r} at ${x},${y}`).toBe(false);
      }
    }
  });
});

describe('The creek', () => {
  it('slows down people, zombies and the dog, and its fords nobody', () => {
    const s = new Sim(1, 1, { theme: 'forest', fields: 'same', characters: ['hunter'] }), p = s.players[0]!, { wet } = s.map;
    const at = (what: number, c = 0) => { const i = wet.findIndex((v, n) => v === what && wet[n + 1] === what && Math.floor(n / COLS) > 2); return { x: ((i % COLS) + 1 + c) * TILE, y: (Math.floor(i / COLS) + 0.5) * TILE }; };
    /** How far they walk in a moment, from here upstream */
    const walks = (from: { x: number; y: number }, dash = 0): number => {
      s.map.solid.fill(0); s.zn = 0; s.toSpawn = 0; s.barrels = []; s.arrivals = [];
      Object.assign(p, { ...from, px: from.x, py: from.y, kx: 0, ky: 0, dash, dashA: 0 });
      for (let t = 0; t < 5; t++) s.step([{ mx: 1, my: 0, buttons: 0 }]);
      return p.x - from.x;
    };
    const dry = { x: 1200, y: 800 }, land = walks(dry);
    expect(walks(at(WATER)) / land).toBeCloseTo(1 - WADE, 2);
    expect(walks(at(FORD)) / land).toBeCloseTo(1, 2);
    expect(walks(at(WATER), 1)).toBeCloseTo(walks(dry, 1), 3);
    const zombie = (from: { x: number; y: number }): number => { walks(from); Object.assign(p, { x: from.x + 400, y: from.y }); s.god = true; s.spawnZombie(0, from.x, from.y, 0); const x = s.zx[0]!; for (let t = 0; t < 5; t++) s.step([]); return s.zx[0]! - x; };
    const spot = at(WATER, 0), quick = zombie({ x: 900, y: spot.y });
    expect(zombie(spot) / quick).toBeLessThan(0.8);
    expect(zombie(spot)).toBeGreaterThan(0);
  });
  it('is nowhere else, and there is a ford near everybody', () => {
    for (const theme of THEME_IDS) expect(buildField({ theme, seed: 5 }).wet.includes(WATER)).toBe(theme === 'forest');
    for (let seed = 0; seed < 100; seed++) { const { wet } = buildField({ theme: 'forest', seed }); expect(new Set(Array.from({ length: ROWS }, (_, r) => r).filter((r) => wet.subarray(r * COLS, (r + 1) * COLS).includes(FORD))).size).toBe(9); }
  });
});

describe('A train', () => {
  const station = (): Sim => { const s = new Sim(3, 1, { theme: 'underground', fields: 'same' }); s.toSpawn = 0; s.barrels = []; s.arrivals = []; s.zn = 0; return s; };
  /** A wave that goes on, with one zombie far away from the tracks */
  const keep = (s: Sim): void => { s.spawnZombie(0, 1200, 60, 0); s.zstun[0] = 999; };
  it('is announced in time, passes, and takes along whoever is there, a boss only a little of its health', () => {
    const s = station(), p = s.players[0]!;
    keep(s);
    s.rail = TRAIN.first;
    const t = trainAt(s.map, s.rail)!, y = (t.top + t.bottom) / 2;
    expect([t.wait, s.map.tracks.length]).toEqual([TRAIN.warn, 2]);
    const c = Array.from({ length: COLS }, (_, i) => i).find((i) => s.map.wet[Math.floor(y / TILE) * COLS + i] === DECK && i > 12)!, x = (c + 1) * TILE;
    s.spawnZombie(0, x, y, 0); s.spawnZombie(Z_BOSS, x + 60, y, 0); s.spawnZombie(0, x, t.bottom + 90, 0);
    for (const i of [1, 2, 3]) s.zstun[i] = 999;
    const [zombie, boss, beside] = [1, 2, 3].map((i) => s.zid[i]!), hp = (id: number): number => { const i = s.zid.indexOf(id); return i >= 0 && i < s.zn ? s.zhp[i]! / s.zmax[i]! : 0; };
    Object.assign(p, { x, y, px: x, py: y });
    const full = p.hp, seen: string[] = [];
    for (let n = 0; n < (TRAIN.warn - 0.1) * 60; n++) { s.step([]); Object.assign(p, { x, y }); p.invuln = 0; p.hp = full; }
    expect([hp(zombie!), hp(boss!), hp(beside!)]).toEqual([1, 1, 1]);
    s.events = [];
    for (let n = 0; n < 60 * 5; n++) { s.step([]); seen.push(...s.events.flatMap((e) => (e.t === 'train' ? [e.what] : []))); s.events = []; }
    expect([hp(zombie!), hp(beside!), seen]).toEqual([0, 1, ['passes']]);
    expect(hp(boss!)).toBeCloseTo(1 - TRAIN.boss, 1);
    // Once, and not again by the rest of it
    expect(p.hp / p.stats.maxHp).toBeCloseTo(1 - TRAIN.player, 1);
  });
  it('comes on both tracks in turn, on no other field, and is the same after loading and for everybody online', () => {
    const s = station(), tops = new Set<number>();
    for (let rail = 0; rail < 200; rail += 0.5) { const t = trainAt(s.map, rail); if (t) tops.add(t.top); }
    expect(tops.size).toBe(2);
    for (const theme of THEME_IDS) if (theme !== 'underground') expect(trainAt(new GameMap({ theme, seed: 3 }), 20)).toBeNull();
    keep(s); for (let n = 0; n < 100; n++) s.step([]);
    const saved = JSON.parse(JSON.stringify(saveSim(s)));
    expect(loadSim(saved)!.rail).toBe(s.rail);
    for (const rail of [-1, 'x', 1e9]) expect(loadSim({ ...saved, rail }), String(rail)).toBeNull();
    const w = new World(40, 5), a = w.client();
    a.net.create(1); w.run(0.3); a.net.send({ t: 'start' }); w.run(1);
    const o = w.room.sim!; o.god = true; o.map.lay({ theme: 'underground', seed: 3 }); w.run(1);
    expect(o.rail).toBeGreaterThan(0.5);
    expect(Math.abs(a.net.sim!.rail - o.rail)).toBeLessThan(0.2);
    // Between two snapshots as well: it is so quick that it would be seen to jump
    const shown: number[] = [];
    w.run(2, () => shown.push(a.net.sim!.rail));
    for (const [i, rail] of shown.entries()) if (i) { expect(rail - shown[i - 1]!).toBeGreaterThan(TICK * 0.5); expect(rail - shown[i - 1]!).toBeLessThan(TICK * 1.7); }
  });
  it('is announced to somebody as well who joins while the lamps are on already', () => {
    const w = new World(200, 5), a = w.client();
    a.net.create(1); w.run(0.5); a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!; s.god = true; s.map.lay({ theme: 'underground', seed: 3 }); s.rail = TRAIN.first - 0.1; w.run(0.6);
    const b = w.client(); b.net.join('TEST', 1);
    w.until(() => !!b.net.sim?.rail, 1.5);
    const there = trainAt(s.map, s.rail)!, seen = trainAt(b.net.sim!.map, b.net.sim!.rail)!;
    expect(there.wait).toBeGreaterThan(0);
    expect([seen.top, seen.to, seen.wait > 0, b.net.takeEvents().some((e) => e.t === 'train' && e.what === 'comes')]).toEqual([there.top, there.to, true, false]);
    expect(seen.wait - there.wait).toBeLessThan(0.5);
  });
  describe('hardly ever hits a computer player', () => {
    const s = new Sim(5, 4, { theme: 'underground', fields: 'same' }), bots = new Bots(5);
    for (const p of s.players) p.cpu = 'normal';
    s.god = true;
    let there = 0, trains = 0, n = 0;
    // One game in parts, each goes on where the one before has stopped
    const until = (seconds: number) => { for (; n < 60 * seconds; n++) {
      s.toSpawn = Math.max(s.toSpawn, 5); s.step(bots.drive(s, []));
      for (const e of s.events) if (e.t === 'train' && e.what === 'passes') trains++;
      s.events = [];
      const t = trainAt(s.map, s.rail);
      if (t && !t.wait) for (const p of s.players) if (p.y > t.top && p.y < t.bottom && Math.abs(p.x - t.front) < TRAIN.speed / 120) there++;
    } };
    it.each([50, 100])('the first %i seconds', (seconds) => { until(seconds); expect(trains).toBeGreaterThan(0); });
    it('on average over 150 seconds', () => {
      until(150);
      expect(trains).toBeGreaterThan(4);
      expect(there / (trains * 4)).toBeLessThan(0.15);
    });
  });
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

  /** 25 waves, past the goal. again: loaded in every wave and in every shop */
  function blocks(again: boolean): string[] {
    let s = new Sim(5, 1, { fields: 'boss', theme: 'mixed', characters: ['engineer'] });
    const met: string[] = [], load = () => { if (again) s = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!; };
    for (let n = 1; n <= 25; n++) {
      load();
      const { theme, seed } = s.map.field!;
      expect([s.wave, s.phase, theme]).toEqual([n, 'wave', themeAt(5, n, 'boss')]);
      met.push(`${theme} ${seed}`);
      toShop(s);
      if (s.phase === 'goal') { load(); s.goOn(); }
      load();
      // The next one lies there as soon as the shop is open
      if (n % BOSS_EVERY) expect(s.map.field).toEqual({ theme, seed }); else expect(s.map.field!.seed).not.toBe(seed);
      s.setReady(0, true);
    }
    return met;
  }
  it('with a new one after every boss it is the same for five waves, theme and seed, also when loaded in the middle', () => {
    const met = blocks(false);
    expect(met.map((f, n) => met.indexOf(f) === n)).toEqual(met.map((_, n) => n % BOSS_EVERY === 0));
    expect(blocks(true)).toEqual(met);
  });

  it('between two waves on the same one nobody is moved and nothing is given back, after a boss it is', () => {
    const s = run(['engineer'], 'boss'), stays = run(['engineer'], 'same'), p = s.players[0]!;
    for (const x of [s, stays]) { const q = x.players[0]!; q.x = q.px = 300; addUnit(x, q, 'turret', q.x + 100, q.y, 1); q.stock = [3, 3]; toShop(x); }
    expect({ ...saveSim(s), fields: null }).toEqual({ ...saveSim(stays), fields: null });
    expect([p.x, s.units.length]).toEqual([300, 1]);
    s.setReady(0, true);
    expect([s.wave, s.units.length, p.abilityCd]).toEqual([2, 1, [0, 0]]);
    s.wave = BOSS_EVERY;
    toShop(s);
    expect([p.x, s.units.length]).toEqual([startOf(0, 1).x, 0]);
    s.setReady(0, true);
    expect([s.wave, p.abilityCd.some((t) => t < 0)]).toEqual([BOSS_EVERY + 1, true]);
  });

  it('with the same field for the run everything stays where it was', () => {
    const s = run(['engineer'], 'same'), p = s.players[0]!;
    addUnit(s, p, 'turret', p.x + 100, p.y, 1);
    p.stock = [3, 3];
    toShop(s); s.setReady(0, true);
    expect([s.units.length, p.abilityCd]).toEqual([1, [0, 0]]);
  });

  describe('computer players get on with it, and nobody ever stands in something', () => {
    const LAST = 6;
    const s = new Sim(11, 4, { characters: ['survivor', 'builder', 'hunter', 'livewire'], fields: 'new', theme: 'mixed' }), bots = new Bots(11), fields = new Set<number>();
    for (const p of s.players) p.cpu = 'hard';
    s.god = true;
    let t = 0;
    // One game in parts, each goes on where the one before has stopped
    const until = (wave: number) => { for (; t < 40_000 && s.wave < wave; t++) {
      if (s.phase === 'shop') { fields.add(s.map.field!.seed); bots.shop(s); }
      s.step(bots.drive(s, []));
      s.events = [];
      if (t % 20 || s.phase !== 'wave') continue;
      // In the air, in a dash and in a roll somebody may be over a stone
      for (const p of s.players) if (!p.sling && !hopping(p) && p.dash <= 0 && !p.roll) expect(s.map.isSolid(p.x, p.y)).toBe(false);
      for (let i = 0; i < s.zn; i++) expect(s.map.isSolid(s.zx[i]!, s.zy[i]!), ZOMBIES[s.ztype[i]!]!.hp.toString()).toBe(false);
    } };
    // Every wave is on another field
    it.each(Array.from({ length: LAST - 1 }, (_, i) => i + 1))('in wave %i', (wave) => { until(wave + 1); expect([s.wave, fields.size]).toEqual([wave + 1, wave]); });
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
  it('a room plays on the map its host has chosen, a new one of the same kind each time, and a guest cannot change it', () => {
    const w = new World(40), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.3); b.net.join('TEST', 1); w.run(0.3);
    a.net.send({ t: 'settings', settings: { ...DEFAULT_SETTINGS, theme: 'forest', fields: 'new' } });
    b.net.send({ t: 'settings', settings: { ...DEFAULT_SETTINGS, theme: 'yard' } }); w.run(0.3);
    expect(b.net.settings.theme).toBe('forest');
    a.net.send({ t: 'start' }); w.run(1);
    const s = w.room.sim!, seeds = new Set<number>();
    s.god = true;
    for (let n = 1; n <= 4; n++) {
      expect([s.wave, s.map.field!.theme, b.net.sim!.map.field]).toEqual([n, 'forest', s.map.field]);
      seeds.add(s.map.field!.seed);
      toShop(s);
      for (const p of s.players) s.setReady(p.id, true);
      w.run(1);
    }
    expect(seeds.size).toBe(4);
  });
  it('everybody is on the field of the server: whoever plays, whoever was away while it changed, and whoever comes later', () => {
    const w = new World(40, 5), a = w.client(), b = w.client();
    a.net.create(1); w.run(0.3); b.net.join('TEST', 1); w.run(0.3); a.net.send({ t: 'settings', settings: { ...DEFAULT_SETTINGS, fields: 'new' } }); a.net.send({ t: 'start' }); w.run(1);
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
