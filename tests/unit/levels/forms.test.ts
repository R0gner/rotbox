/** Two forms to choose from at levels II and III: the rung as a number, what goes with what, and the way into saves and online. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot, slowState, type SlowState } from '../../../src/net/protocol';
import { LEVELS, looksOf, ofMode } from '../../../src/render/levels';
import { botShop } from '../../../src/sim/bot';
import { WEAPONS, isPrize, levelPower, weapon, weaponAt, type Held, type WeaponId } from '../../../src/sim/content';
import { choices, drawForm, drawNext, formsOf, nextForms, takeForm } from '../../../src/sim/forms';
import { hasForms, rulesOf } from '../../../src/sim/levels';
import { mark } from '../../../src/sim/levels/toolbox';
import type { WeaponRules } from '../../../src/sim/levels/types';
import { Rng } from '../../../src/sim/rng';
import { below, climber, rungOf, wayTo } from '../../../src/sim/rung';
import { Sim } from '../../../src/sim/sim';
import { loadSim, saveSim } from '../../../src/sim/save';
import { clashes } from './clash';
import { FIRE, scene } from './scene';

const every = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => !isPrize(id)), forked = every.filter(hasForms);
/** One that still has one form per level, as long as there is one */
const single = every.find((id) => !hasForms(id));

describe('A rung', () => {
  it('is the level itself as long as there are only first forms', () => {
    for (const tier of [1, 2, 3, 4]) { expect(rungOf({ tier })).toBe(tier); expect(climber(tier)).toEqual({ tier }); }
    expect([rungOf({ tier: 2, forms: 1 }), rungOf({ tier: 3, forms: 3 }), rungOf({ tier: 4, forms: 2 })]).toEqual([10, 27, 20]);
  });
  it('forgets forms of levels that are not reached', () => {
    expect(rungOf({ tier: 1, forms: 3 })).toBe(1);
    expect(rungOf({ tier: 2, forms: 3 })).toBe(10);
    expect(below(28)).toBe(27);
    expect(below(27)).toBe(10);
    expect(below(10)).toBe(1);
  });
  it('leads over the forms that were chosen', () => {
    const b2 = { n: '2b' }, b3 = { n: '3b' }, levels = [{ n: '1' }, { n: '2', or: b2 }, { n: '3', or: b3 }, { n: '4' }], names = (rung: number) => wayTo<{ n: string }>(levels, rung).map((l) => l.n).join(' ');
    expect([4, 12, 20, 28, 10, 1].map(names)).toEqual(['1 2 3 4', '1 2b 3 4', '1 2 3b 4', '1 2b 3b 4', '1 2b', '1']);
  });
});

describe('Choosing', () => {
  it('computer players give up a weapon with a second form for the same ones as with the first', () => {
    const owner = { sword: 'knight', bow: 'hunter', wand: 'necromancer', pistol: 'engineer' } as const;
    /** What they buy out of an offer of one weapon alone */
    const taken = (id: keyof typeof owner, rung: number): string[] => every.filter((other) => other !== id).filter((other) => {
      const { sim, p } = scene(owner[id], { weapon: [id, rung] });
      p.weapons[1] = new Sim(1, 1, { characters: [owner[id]] }).players[0]!.weapons[1];
      sim.openShop();
      p.money = 1;
      p.offers = [{ kind: 'weapon', id: other, tier: 3, rarity: 0, price: 1, sold: false }];
      botShop(sim, 0);
      return p.weapons.some((w) => w.id === other);
    });
    let some = 0;
    for (const id of Object.keys(owner) as (keyof typeof owner)[]) {
      const first = taken(id, 3);
      some += first.length;
      for (const rung of [11, 19, 27]) expect(taken(id, rung), `${id} ${rung}`).toEqual(first);
    }
    expect(some).toBeGreaterThan(0);
  });
  it('a weapon with one form has nothing to choose', () => {
    for (const id of every.filter((x) => !hasForms(x))) {
      expect([1, 2, 3, 4].map((n) => formsOf(id, n))).toEqual([[1], [2], [3], [4]]);
      expect(nextForms({ id, tier: 1 })).toEqual([2]);
      expect(choices(id, 4)).toEqual([]);
    }
  });
  it('level II and III have two, IV is one form for all four ways', () => {
    expect(forked).toContain('pistol');
    for (const id of forked) {
      expect([1, 2, 3, 4].map((n) => formsOf(id, n)), id).toEqual([[1], [2, 10], [3, 11, 19, 27], [4, 12, 20, 28]]);
      expect(nextForms({ id, tier: 1 })).toEqual([2, 10]);
      expect(nextForms({ id, tier: 2, forms: 1 })).toEqual([11, 27]);
      expect(nextForms({ id, tier: 3, forms: 2 })).toEqual([20]);
      expect(nextForms({ id, tier: 4 })).toEqual([]);
    }
  });
  it('the lab can change every choice by itself', () => {
    expect(choices('pistol', 12).map((all) => all.map((o) => o.rung))).toEqual([[4, 12], [12, 28]]);
    expect(choices('pistol', 10).map((all) => all.map((o) => o.at))).toEqual([[2, 10]]);
  });
  it('computer players draw one of two, and use up no chance where there is only one', () => {
    const rng = new Rng(3), met = new Set<number>();
    if (single) {
      const own: Held = { id: single, tier: 1 };
      for (let n = 0; n < 3; n++) takeForm(own, drawNext(own, rng)!);
      expect([own, drawNext(own, rng), rng.state]).toEqual([{ id: single, tier: 4 }, undefined, new Rng(3).state]);
    }
    for (let n = 0; n < 60; n++) { const w: Held = { id: 'pistol', tier: 1 }; for (let k = 0; k < 3; k++) takeForm(w, drawNext(w, rng)!); met.add(rungOf(w)); }
    expect([...met].sort((a, b) => a - b)).toEqual([4, 12, 20, 28]);
    expect(formsOf('pistol', 3)).toContain(drawForm('pistol', 3, rng));
    const it: Held = { id: 'pistol', tier: 1 };
    expect(takeForm(it, 27)).toEqual({ id: 'pistol', tier: 3, forms: 3 });
    expect(takeForm(it, 2)).toEqual({ id: 'pistol', tier: 2 });
  });
});

describe('Every way of a weapon with two forms', () => {
  it('has numbers, rules and looks of its own, and gets stronger all the way', () => {
    for (const id of forked) for (const tier of [2, 3, 4]) for (const rung of formsOf(id, tier)) {
      if (weapon(id).kind !== 'tool') expect(weaponAt(id, rung).damage, `${id} ${rung}`).toBeGreaterThan(0);
      expect(levelPower(id, rung), `${id} ${rung}`).toBeGreaterThan(0);
      // What hurts by itself may be paid for with a little of the factor, but never below level I
      expect(levelPower(id, rung), `${id} ${rung}`).toBeGreaterThanOrEqual(levelPower(id, 1) * 0.85);
      expect(Object.keys(rulesOf(id, rung)).length).toBeGreaterThan(0);
      // A shield or tool neither shoots nor strikes: it is seen by what goes on around it. A flare or a bottle is a unit
      const { bullet, strike, units, frame, forms } = looksOf(id, rung);
      expect(bullet ?? strike ?? units ?? (weapon(id).kind === 'shield' || weapon(id).kind === 'tool' ? frame ?? forms : null), `${id} ${rung}`).toBeTruthy();
    }
  });
  it('draws what is special about a mode bit by bit, and hears its highest bit', () => {
    const table = { 1: 'one', 4: 'four', 5: 'both' };
    expect([0, 1, 2, 3, 4, 5, 6, 20].map((m) => ofMode(table, m, 'pistol'))).toEqual([undefined, 'one', undefined, 'one', 'four', 'both', 'four', 'four']);
    // With one form a mode is a number and nothing else
    expect(ofMode(table, 3, 'firedash')).toBeUndefined();
  });
  it('is only ever added in the file of the weapon', () => {
    for (const id of forked) expect(LEVELS[id]!.filter((l) => l.or), id).toHaveLength(2);
  });
});

describe('The levels of one way', () => {
  for (const id of forked) it(`${id}: none of them touches what another one counts, sets or marks`, () => {
    const char = weapon(id).kind === 'shield' ? 'knight' : id === 'trap' ? 'builder' : id === 'defib' ? 'medic' : 'engineer';
    expect(formsOf(id, 4).flatMap((rung) => clashes(char, id, rung))).toEqual([]);
  });
  it('are caught if they do', () => {
    const counts: WeaponRules = { attack(s) { s.p.beat[s.slot] = (s.p.beat[s.slot] + 1) % 3; if (!s.p.beat[s.slot]) s.mode |= 1; } }, marks: WeaponRules = { hit(sim, _b, z) { mark(sim, z, 0, 'pistol', 2); return false; } };
    expect(clashes('engineer', 'pistol', 3, [{}, { ...counts, ...marks }, { ...counts, ...marks }], 10)).toEqual([
      'pistol 3: level 3 sets bits 1 of the mode, which are not its own', 'pistol 3: level 2 and level 3 both change bits 3 of beat', 'pistol 3: level 2 and level 3 both mark zombies',
    ]);
    // And the rules are as they were
    expect(clashes('engineer', 'pistol', 3)).toEqual([]);
  });
  it('are caught with a shield, which only does something when it is bitten', () => {
    const blocks: WeaponRules = { blocked(_sim, p, shield) { p.beat[shield.slot] = (p.beat[shield.slot] + 1) % 4; } };
    expect(clashes('knight', 'buckler', 3, [{}, blocks, {}], 10)).toEqual([]);
    expect(clashes('knight', 'buckler', 3, [{}, blocks, blocks], 10)).toEqual(['buckler 3: level 2 and level 3 both change bits 1 of beat']);
  });
});

describe('What somebody has chosen', () => {
  const armed = () => { const s = scene('gunner', { weapon: ['pistol', 28] }); s.run(30, FIRE); return s.sim; };
  it('is kept in a save, and an unknown form becomes the first one', () => {
    const save = JSON.parse(JSON.stringify(saveSim(armed()))) as { players: { weapons: Held[] }[] };
    expect(loadSim(structuredClone(save))!.players[0]!.weapons[0]).toMatchObject({ id: 'pistol', tier: 4, forms: 3 });
    save.players[0]!.weapons = [{ id: single ?? 'pistol', tier: 3, forms: single ? 3 : 0 }, { id: 'pistol', tier: 2, forms: 9 }];
    const back = loadSim(save)!.players[0]!.weapons;
    expect(back.map((w) => formsOf(w.id, w.tier).includes(rungOf(w)))).toEqual([true, true]);
    expect(rungOf(back[0])).toBe(3);
  });
  it('is known to everybody online', () => {
    const own = armed().players[0]!, state = JSON.parse(JSON.stringify(slowState(own, true))) as SlowState;
    expect(rungOf(state.weapons[0])).toBe(28);
  });
  it('goes through the encoder and back at the largest rung there is, with every bit of a mode', () => {
    const { sim } = scene('hunter', { weapon: ['bow', 28] }), at = { x: 900, y: 650, a: 1 }, all = 1 | 2 | 4 | 8 | 16 | 32;
    const events = [
      { t: 'form' as const, of: 'bow' as const, tier: 28, kind: 3, ...at, n: 7, player: 0, seen: true },
      { t: 'form' as const, of: 'wand' as const, tier: 28, kind: 5, ...at, n: 0, player: 0, seen: false },
      { t: 'shot' as const, ...at, weapon: 'bow' as const, player: 0, draw: 0.5, mode: all }, { t: 'shot' as const, ...at, weapon: 'bow' as const, player: 0, mode: all },
      { t: 'shot' as const, ...at, weapon: 'wand' as const, player: 0, mode: all }, { t: 'swing' as const, player: 0, weapon: 'sword' as const, hits: 3, mode: all },
    ];
    const back = decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set([1]), events, area: { l: 0, r: 2000, t: 0, b: 2000 } })).events;
    expect(back[0]).toMatchObject({ tier: 28, kind: 3, seen: true });
    expect(back[1]).toMatchObject({ tier: 28, kind: 5, seen: false });
    expect((back[2] as { draw: number }).draw).toBeCloseTo(0.5, 1);
    expect(back.slice(2).map((e) => (e as { mode?: number }).mode)).toEqual([all, all, all, all]);
  });
  it('is on the bullets of everybody who sees the shot, and on what a bullet breaks into', () => {
    const s = scene('hunter', { weapon: ['bow', 28] }), levels = new Set<number>();
    for (let n = 0; n < 200; n++) { s.run(1, s.p.charge < 1 ? FIRE : 0); for (let i = 0; i < s.sim.bn; i++) levels.add(s.sim.blevel[i]!); }
    expect([...levels]).toEqual([28]);
  });
});
