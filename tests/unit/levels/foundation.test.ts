/** What the levels of all weapons and abilities rely on: numbers that add up, the way online and into saves, the same game for the same seed. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot, type SnapshotInfo } from '../../../src/net/protocol';
import { levels as de } from '../../../src/i18n/levels/de';
import { levels as en } from '../../../src/i18n/levels/en';
import { LEVELS, looksOf } from '../../../src/render/levels';
import { Bots } from '../../../src/sim/bot';
import { WEAPONS, levelPower, weaponAt, type WeaponId } from '../../../src/sim/content';
import { hasForms, rulesOf } from '../../../src/sim/levels';
import { chain, chill, mark, splash, toss } from '../../../src/sim/levels/toolbox';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Sim } from '../../../src/sim/sim';
import { PACKAGES, every } from './check';
import { FIRE, scene } from './scene';

describe('The packages', () => {
  it('cover everything there is exactly once', () => {
    expect(Object.values(PACKAGES).flat().sort()).toEqual([...every].sort());
  });
  it('have no texts or looks for something that does not exist', () => {
    for (const all of [en, de, LEVELS]) expect(Object.keys(all).filter((id) => !every.includes(id as never))).toEqual([]);
  });
});

describe('A level', () => {
  it('has everything of the level before that it does not change', () => {
    expect(rulesOf('rifle', 3).attack).toBe(rulesOf('rifle', 2).attack);
    expect(rulesOf('rifle', 1).attack).toBeUndefined();
    expect(looksOf('machete', 3).frame).toBe(looksOf('machete', 2).frame);
    expect(looksOf('sword', 4).moves).toEqual(looksOf('sword', 2).moves);
    expect(weaponAt('sword', 4).girth).toBe(weaponAt('sword', 3).girth);
  });
  it('is never weaker in its numbers, but with two forms, where more bullets may be weaker ones: see forms.test.ts', () => {
    for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((x) => !hasForms(x))) for (let n = 2; n <= 4; n++) expect(levelPower(id, n), `${id} ${n}`).toBeGreaterThan(levelPower(id, n - 1));
  });
  it('changes nothing about the weapons themselves', () => {
    const before = JSON.stringify(WEAPONS.sword), s = scene('knight', { weapon: ['sword', 4] }), def = JSON.stringify(weaponAt('sword', 4));
    s.run(300, FIRE);
    expect(JSON.stringify(WEAPONS.sword)).toBe(before);
    expect(JSON.stringify(weaponAt('sword', 4))).toBe(def);
  });
});

describe('The toolbox', () => {
  const at = (sim: Sim, id: number) => Array.from(sim.zid.subarray(0, sim.zn)).indexOf(id);
  it('does nothing on clients', () => {
    const { sim, dummy, hp } = scene('engineer', {}), id = dummy(1000, 700), i = at(sim, id);
    sim.replica = true;
    toss(sim, i, 1); chill(sim, i, 1); mark(sim, i, 0, 'pistol', 1);
    splash(sim, { of: 'pistol', by: 0, x: 1000, y: 700, r: 80, dmg: 50 });
    chain(sim, { of: 'pistol', by: 0, x: 950, y: 700, range: 100, jump: 100, most: 3, fade: 1, dmg: 50 });
    expect([sim.zair[i], sim.zchill[i], sim.zmark[i], hp(id)]).toEqual([0, 0, 0, 1e6]);
  });
  it('keeps what is wrong with a zombie when another one dies', () => {
    const { sim, dummy, run } = scene('engineer', {});
    dummy(1100, 700, 1);
    const id = dummy(1000, 700);
    run(1);
    chill(sim, at(sim, id), 5); mark(sim, at(sim, id), 0, 'pistol', 5); mark(sim, at(sim, id), 0, 'pistol', 5);
    splash(sim, { of: 'pistol', by: 0, x: 1100, y: 700, r: 30, dmg: 50 });
    run(2);
    const i = at(sim, id);
    expect(i).toBe(1);
    expect(sim.zchill[i]).toBeGreaterThan(4.5);
    expect(sim.zmark[i]).toBe(2);
  });
  it('hits only so many, and a chain nobody twice', () => {
    const { sim, dummy, run } = scene('engineer', {});
    for (let n = 0; n < 20; n++) dummy(1000 + n, 700);
    run(1);
    expect(splash(sim, { of: 'pistol', by: 0, x: 1000, y: 700, r: 80, dmg: 1, most: 5 })).toBe(5);
    sim.events = [];
    chain(sim, { of: 'pistol', by: 0, x: 950, y: 700, range: 100, jump: 100, most: 8, fade: 1, dmg: 1 });
    expect(sim.events.filter((e) => e.t === 'bolt')).toHaveLength(8);
    expect(new Set(sim.events.flatMap((e) => (e.t === 'hit' ? [e.x] : []))).size).toBe(8);
  });
});

describe('Online', () => {
  const INFO: SnapshotInfo = { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set([1]), events: [], area: { l: 0, r: 2000, t: 0, b: 2000 } };
  it('others see marks, chill and who is in the air, for no byte more', () => {
    const { sim, dummy } = scene('engineer', {});
    const plain = dummy(950, 700), cold = dummy(1000, 700), marked = dummy(1050, 700), high = dummy(1100, 700);
    const w = new Writer(), size = () => encodeSnapshot(w, sim, INFO).byteLength, before = size(), i = (id: number) => Array.from(sim.zid.subarray(0, sim.zn)).indexOf(id);
    chill(sim, i(cold), 2);
    for (let n = 0; n < 5; n++) mark(sim, i(marked), 0, 'pistol', 2);
    toss(sim, i(high), 0.5);
    expect(size()).toBe(before);
    const snap = decodeSnapshot(encodeSnapshot(w, sim, INFO)), code = (id: number) => snap.zanim[Array.from(snap.zid).indexOf(id)]! >> 2;
    expect([plain, cold, marked, high].map(code)).toEqual([32, 32 + 4, 32 + 3, 32 + 8]);
  });
  it('form events and special shots arrive as they were sent', () => {
    const { sim } = scene('gunner', {}), at = { x: 900, y: 650 };
    const events = [
      { t: 'form' as const, of: 'turret' as const, tier: 5, kind: 2, ...at, a: 1.5, n: 7, player: -1, seen: false },
      { t: 'shot' as const, ...at, a: 0, weapon: 'pistol' as const, player: 0, mode: 1 },
      { t: 'shot' as const, ...at, a: 0, weapon: 'bow' as const, player: 0, draw: 0.5 },
      { t: 'swing' as const, player: 0, weapon: 'sword' as const, hits: 3, mode: 1 },
    ];
    const back = decodeSnapshot(encodeSnapshot(new Writer(), sim, { ...INFO, events })).events;
    expect(back[0]).toMatchObject({ t: 'form', of: 'turret', tier: 5, kind: 2, n: 7, player: -1 });
    expect((back[0] as { a: number }).a).toBeCloseTo(1.5, 1);
    expect(back[1]).toMatchObject({ t: 'shot', weapon: 'pistol', mode: 1 });
    expect((back[2] as { draw: number }).draw).toBeCloseTo(0.5, 1);
    expect(back[2]).not.toHaveProperty('mode', 1);
    expect(back[3]).toMatchObject({ t: 'swing', hits: 3, mode: 1 });
  });
});

describe('Saves and seeds', () => {
  const fight = (seed: number) => {
    const sim = new Sim(seed, 3, { characters: ['engineer', 'knight', 'gunner'] }), bots = new Bots(seed);
    sim.wave = 6;
    sim.players.forEach((p) => { p.cpu = 'hard'; });
    sim.god = true;
    sim.players[0]!.weapons = [{ id: 'pistol', tier: 4 }, { id: 'bat', tier: 1 }]; sim.players[0]!.abilities[1] = { id: 'turret', tier: 5 };
    sim.players[1]!.weapons[0] = { id: 'sword', tier: 4 };
    sim.players[2]!.weapons = [{ id: 'pistol', tier: 3 }, { id: 'pistol', tier: 2 }];
    sim.players.forEach((p) => sim.fillWeapons(p));
    sim.startWave();
    const go = (s: Sim, ticks: number) => { for (let n = 0; n < ticks; n++) { s.events = []; s.step(bots.drive(s, s.players.map(() => ({ mx: 0, my: 0, buttons: 0 })))); } };
    return { sim, go };
  };
  const state = (sim: Sim) => JSON.stringify(saveSim(sim)), plain = (sim: Sim) => JSON.parse(state(sim)) as unknown;
  it('the same seed gives the same fight, with every pilot in it', () => {
    const a = fight(11), b = fight(11);
    a.go(a.sim, 900); b.go(b.sim, 900);
    expect(state(a.sim)).toBe(state(b.sim));
    expect(state(a.sim)).toContain('"turret"');
  }, 60_000);
  it('a save goes on exactly like the original, marks and rows of cuts included', () => {
    const { sim, go } = fight(12);
    go(sim, 500);
    const back = loadSim(JSON.parse(state(sim)))!, idle = sim.players.map(() => ({ mx: 0, my: 0, buttons: FIRE }));
    expect(plain(back)).toEqual(plain(sim));
    for (let n = 0; n < 300; n++) { sim.step(idle); back.step(idle); }
    expect(plain(back)).toEqual(plain(sim));
  }, 60_000);
  it('older saves without any of it load', () => {
    const { sim, go } = fight(13);
    go(sim, 200);
    const old = JSON.parse(state(sim)) as { zombies: Record<string, unknown>; bullets: Record<string, unknown>; players: Record<string, unknown>[] };
    for (const k of ['zair', 'zchill', 'zmark', 'zmarkt', 'zmarkby', 'zmarkof']) delete old.zombies[k];
    for (const k of ['blevel', 'bmode', 'bcount']) delete old.bullets[k];
    for (const p of old.players) delete p.beat;
    const back = loadSim(old)!;
    expect(back).not.toBeNull();
    expect(back.players[1]!.beat).toEqual([0, 0]);
    go(back, 120);
  }, 60_000);
});
