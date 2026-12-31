import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot, slowState } from '../../src/net/protocol';
import { helps } from '../../src/sim/benefit';
import { botInput, botShop } from '../../src/sim/bot';
import {
  ARENA, BASE_STATS, CHARACTERS, DEFAULT_CHARACTER, ELITE, FEATS, ITEMS, NO_OMEN, OMEN_LEAST, OMEN_MOST, SHIFT, SOULS, REROLL_LEAST, Z_BLOATER, Z_BOSS, Z_LOOTER, Z_RUNNER, Z_WALKER, abilityCooldown, addMods, biteOf, characterStats, crowdOf, fastLimit, isGood, item, payout, rerollFactor, shareOf,
  RULES, early, unit, waveCount, waveSpawnSeconds, type CharacterId, type ItemId, type Stats,
} from '../../src/sim/content';
import { KITS } from '../../src/sim/kits';
import { addItem, openLab, removeItem, spawnGroup } from '../../src/sim/lab';
import { blame, gather, isOdd, isOmen, tooMuch } from '../../src/sim/omens';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';
import { extra } from './usual';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
/** Before the omens: medium has a few more in the first waves */
const many = (wave: number, players: number): number => waveCount(wave, players) * early(RULES.medium, 'count', wave);
const ODD = (Object.keys(ITEMS) as ItemId[]).filter(isOdd);

/** In the shop after this wave, everybody with plenty of coins */
function shop(players = 1, wave = 3, seed = 1): Sim {
  const s = new Sim(seed, players);
  s.wave = wave;
  s.openShop();
  for (const p of s.players) p.money = 1e5;
  s.events = [];
  return s;
}
/** Buys it like anybody would, whatever the shop happens to offer */
function buy(s: Sim, id: ItemId, pid = 0, price = 10): boolean {
  const p = s.players[pid]!;
  p.offers.push({ kind: 'item', id, rarity: 0, price, sold: false });
  const ok = s.buy(pid, p.offers.length - 1);
  p.offers.pop();
  return ok;
}
function next(s: Sim): Sim {
  for (const p of s.players) s.setReady(p.id, true);
  s.step(s.players.map(() => idle));
  expect(s.phase).toBe('wave');
  return s;
}
/** The wave is over, whatever is left of it */
function finish(s: Sim): GameEvent[] {
  s.events = [];
  s.openShop();
  return s.events;
}
const hurt = (s: Sim, pid: number, dmg: number) => {
  const p = s.players[pid]!;
  p.invuln = 0;
  (s as unknown as { hurtPlayer(q: typeof p, d: number, x: number, y: number): void }).hurtPlayer(p, dmg, p.x - 1, p.y);
};
const wire = (s: Sim, events: GameEvent[] = []) => decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, bots: new Set(), own: new Set(), events, area: { l: 0, r: 9e3, t: 0, b: 9e3 } }).slice());

describe('Items with a catch', () => {
  it('all have something good about them and a price', () => {
    expect(ODD.length).toBe(20);
    for (const id of ODD) {
      const d = item(id), stats = [d.mods, d.next, d.grows, d.wins?.mods].flatMap((m) => Object.entries(m ?? {}) as [keyof Stats, number][]);
      expect(!!d.coins || !!d.wins?.coins || stats.some(([k, v]) => isGood(k, v)), `${id} is good for something`).toBe(true);
      expect(isOmen(id) || !!d.wins || stats.some(([k, v]) => !isGood(k, v)), `${id} has a price`).toBe(true);
    }
  });

  it('come on top of the usual offers and never instead of one', () => {
    let some = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { offers } = shop(1, 6, seed).players[0]!, odd = extra({ offers });
      expect(offers.length - odd.length).toBe(5);
      expect(odd.length).toBeLessThanOrEqual(1);
      if (odd.length) expect(offers.at(-1)).toBe(odd[0]);
      some += odd.length;
    }
    expect(some).toBeGreaterThan(80);
    expect(some).toBeLessThan(160);
  });

  it('only what makes sense there is offered in the arena', () => {
    expect(ODD.filter((id) => !ARENA.without.includes(id)).sort()).toEqual(['card', 'iou', 'serum', 'target']);
    for (const id of ODD) if (isOmen(id) || item(id).wins || item(id).grows) expect(ARENA.without, id).toContain(id);
  });
});

describe('What they do to a wave', () => {
  it('the bell: half as many zombies again and much faster shots, in the next wave only', () => {
    const s = shop(), p = s.players[0]!;
    expect(buy(s, 'bell')).toBe(true);
    expect(p.stats.attackSpeed).toBe(BASE_STATS.attackSpeed + item('bell').next!.attackSpeed!);
    expect(blame(s)).toEqual([{ what: 'count', n: 50, who: [0] }]);
    next(s);
    expect(s.spawnTotal).toBe(Math.round(many(4, 1) * 1.5));
    finish(s);
    expect([p.stats.attackSpeed, p.items, p.fresh, blame(s)]).toEqual([BASE_STATS.attackSpeed, {}, {}, []]);
    next(s);
    expect([s.spawnTotal, s.omen]).toEqual([Math.round(many(5, 1)), NO_OMEN]);
  });

  it('the megaphone: more of them in every wave from now on', () => {
    const s = shop(), { greed } = s.players[0]!.stats;
    buy(s, 'megaphone');
    for (const wave of [4, 5, 6]) {
      next(s);
      expect(s.spawnTotal).toBe(Math.round(many(wave, 1) * 1.15));
      finish(s);
    }
    expect(s.players[0]!.stats.greed).toBe(greed + item('megaphone').mods.greed!);
  });

  it('health, damage and speed of all zombies', () => {
    const health = (omen: Partial<typeof NO_OMEN>) => {
      const s = new Sim(3, 1);
      s.omen = { ...NO_OMEN, ...omen };
      s.spawnZombie(Z_WALKER, 500, 500);
      return [s.zmax[s.zn - 1]!, s.zspd[s.zn - 1]!] as const;
    };
    const [hp, speed] = health({});
    expect(health({ health: 24 })[0] / hp).toBeCloseTo(1.24, 3);
    expect(health({ speed: 12 })[1] / speed).toBeCloseTo(1.12, 3);
    const s = shop();
    buy(s, 'crown');
    next(s);
    expect({ ...NO_OMEN, ...item('crown').everyWave }).toEqual(s.omen);
  });

  it('elite zombies endure more and are worth more', () => {
    const s = shop();
    buy(s, 'tooth');
    next(s);
    s.zn = 0;
    for (let i = 0; i < 400; i++) s.spawnZombie(Z_WALKER, 500, 500);
    const elite = [...s.zelite.subarray(0, s.zn)].map(Boolean), n = elite.filter(Boolean).length;
    expect(n / 400).toBeGreaterThan(0.17);
    expect(n / 400).toBeLessThan(0.33);
    expect(s.zmax[elite.indexOf(true)]! / s.zmax[elite.indexOf(false)]!).toBeCloseTo(ELITE.health, 3);
    // Whoever is moved to a free place in the arrays stays what it was
    const id = s.zid[s.zn - 1]!, was = s.zelite[s.zn - 1];
    s.zhp[elite.findIndex((e) => !!e !== !!was)] = 0;
    s.step([idle]);
    expect(s.zelite[s.zid.indexOf(id)]).toBe(was);
  });

  it('smelly socks bring runners even into waves without any', () => {
    const s = shop(1, 1);
    buy(s, 'socks');
    next(s);
    const roll = (s as unknown as { rollType(): number }).rollType.bind(s), n = Array.from({ length: 500 }, roll).filter((k) => k === Z_RUNNER).length;
    expect(n).toBeGreaterThan(130);
    expect(n).toBeLessThan(300);
  });

  it('an invitation brings The Box into a wave without one, and it has to be beaten', () => {
    const s = shop();
    buy(s, 'invite');
    next(s);
    expect(s.guests).toBe(1);
    s.god = true;
    s.toSpawn = 0;
    s.zn = 0;
    for (let t = 0; t < 15 / TICK && s.guests; t++) s.step([idle]);
    expect([s.guests, [...s.ztype.subarray(0, s.zn)].filter((k) => k === Z_BOSS).length, s.phase]).toEqual([0, 1, 'wave']);
  });

  it('the hourglass brings all of them in half the time', () => {
    const left = (id?: ItemId) => {
      const s = shop(1, 8);
      if (id) buy(s, id);
      next(s);
      s.god = true;
      const all = s.toSpawn;
      for (let t = 0; t < (waveSpawnSeconds(9) * 0.12) / TICK; t++) { s.zn = 0; s.step([idle]); }
      return all - s.toSpawn;
    };
    expect(left('hourglass') / left()).toBeGreaterThan(1.6);
  });

  it('a blown fuse makes one wave dark, and only one', () => {
    const s = shop();
    expect(buy(s, 'fuse')).toBe(true);
    expect(buy(s, 'fuse')).toBe(false);
    next(s);
    expect(s.omen.dark).toBe(1);
    finish(s);
    expect(gather(s).dark).toBe(0);
    expect(s.players[0]!.items.fuse).toBe(1); // what it is good for stays
  });
});

describe('Many weak ones or few tough ones', () => {
  const omen = (shift: number) => ({ ...NO_OMEN, shift });
  /** In a wave with so many of the two, killing one zombie of a kind next to the first player */
  function kill(shift: number, char: CharacterId, before: (s: Sim) => void = () => {}, type: number = Z_WALKER): Sim {
    const s = new Sim(5, 1, { characters: [char] }), p = s.players[0]!;
    s.omen = omen(shift);
    s.zn = 0;
    before(s);
    s.spawnZombie(type, p.x + 40, p.y);
    s.hurtZombie(s.zn - 1, 1e6, 0, 0, 0, false, false, 0);
    return s;
  }

  it('one more of either: both numbers move against each other, up to a limit', () => {
    for (const [id, sign] of [['soup', 1], ['gym', -1]] as const) {
      const s = shop(1, 11);
      for (let n = 1; n <= 3; n++) { expect(buy(s, id)).toBe(true); expect(gather(s)).toEqual(omen(sign * n)); }
      expect([tooMuch(s, id), buy(s, id), gather(s)]).toEqual([true, false, omen(sign * 3)]);
      next(s);
      expect(s.spawnTotal).toBe(Math.round(waveCount(12, 1) * SHIFT.step ** (sign * 3)));
      finish(s);
      expect(gather(s)).toEqual(omen(sign * 3)); // for good
    }
    expect([OMEN_LEAST.shift, OMEN_MOST.shift]).toEqual([-3, 3]);
  });

  it('one of each cancels out exactly, whoever carries them, and nobody is to blame', () => {
    for (const other of [0, 1]) {
      const s = shop(2, 7), plain = next(shop(2, 7));
      buy(s, 'soup', 0);
      buy(s, 'gym', other);
      expect([gather(s), blame(s)]).toEqual([NO_OMEN, []]);
      next(s);
      expect([s.omen, s.spawnTotal]).toEqual([NO_OMEN, plain.spawnTotal]);
      for (const x of [s, plain]) { x.zn = 0; x.rng.state = 9; x.spawnZombie(Z_WALKER, 500, 500); }
      expect(s.zmax[0]).toBe(plain.zmax[0]);
    }
  });

  it('at the limit the other one is still for sale, and only whoever pulls that way is named', () => {
    const s = shop(2);
    for (let n = 0; n < 3; n++) buy(s, 'soup', 0);
    expect([tooMuch(s, 'soup'), tooMuch(s, 'gym'), buy(s, 'gym', 1)]).toEqual([true, false, true]);
    expect(blame(s)).toEqual([{ what: 'shift', n: 2, who: [0] }]);
  });

  it('health and coins of the whole wave stay the same', () => {
    for (let shift = -3; shift <= 3; shift++) {
      const s = kill(shift, 'survivor'), plain = kill(0, 'survivor'), k = crowdOf(s.omen);
      expect(s.zmax[0]! * k / plain.zmax[0]!, `${shift}`).toBeCloseTo(1, 4);
      expect(s.coins.reduce((n, c) => n + c.value, 0) * k).toBeCloseTo(plain.coins.reduce((n, c) => n + c.value, 0));
    }
  });

  it('a boss and the loot runner stay what they are', () => {
    for (const shift of [-3, 3]) for (const type of [Z_BOSS, Z_LOOTER]) {
      const s = kill(shift, 'survivor', undefined, type), plain = kill(0, 'survivor', undefined, type);
      expect(s.zmax[0]).toBe(plain.zmax[0]);
      expect(s.coins.map((c) => c.value)).toEqual(plain.coins.map((c) => c.value));
    }
  });

  it('what a kill gives counts for the whole wave as well: recharging, blood, souls, the blast of a bloater', () => {
    const cooled = (n: number) => 20 - kill(n, 'engineer', (s) => { s.players[0]!.abilityCd = [20, 20]; }).players[0]!.abilityCd[1];
    const healed = (n: number) => kill(n, 'vampire', (s) => { s.players[0]!.hp = 20; }).players[0]!.hp - 20;
    const souls = (n: number) => kill(n, 'necromancer').players[0]!.souls;
    const blast = (n: number) => kill(n, 'survivor', undefined, Z_BLOATER).fuses[0]!.damage;
    const e = characterStats('engineer');
    expect(cooled(0)).toBeCloseTo((abilityCooldown('turret', 1, e.cooldown) * e.recharge) / 100);
    const bite = (n: number) => biteOf({ ...NO_OMEN, shift: n }, Z_WALKER);
    expect([bite(3) < 1, bite(-3) > 1, bite(3) > 0.512, biteOf(omen(3), Z_BOSS)]).toEqual([true, true, true, 1]);
    for (const gain of [cooled, healed, souls, blast]) for (const n of [-3, -1, 1, 3]) expect(gain(n) * SHIFT.step ** n).toBeCloseTo(gain(0), 4);
    const full = kill(-3, 'necromancer', (s) => { s.players[0]!.souls = SOULS.max - 0.5; });
    expect(full.players[0]!.souls).toBe(SOULS.max);
  });

  it('whatever gets up again is as tough as it was', () => {
    const raised = (n: number) => {
      const s = kill(n, 'necromancer'), p = s.players[0]!;
      p.souls = 0;
      KITS.necromancer!.abilities.raise!(s, p, 1, 1);
      return s.units.find((u) => unit(u.kind).source === 'raise')!.max;
    };
    for (const n of [-2, 2]) expect(raised(n) * SHIFT.step ** n).toBeCloseTo(raised(0), 4);
  });

  it('a save in between continues the same, one without the number loads as before', () => {
    const s = shop();
    buy(s, 'gym');
    next(s);
    const o = JSON.parse(JSON.stringify(saveSim(s))) as { omen: Partial<typeof NO_OMEN> };
    expect(loadSim(o)!.omen).toEqual(omen(-1));
    delete o.omen.shift;
    expect(loadSim(o)!.omen).toEqual(NO_OMEN);
  });

  it('in the lab a group is as big as it would be in a wave, bosses are not', () => {
    const s = new Sim(1, 1);
    openLab(s);
    addItem(s, 0, 'soup');
    for (const [type, n] of [[Z_WALKER, 25], [Z_BOSS, 2]] as const) { const before = s.zn; spawnGroup(s, 0, type, type === Z_BOSS ? 2 : 20); expect(s.zn - before).toBe(n); }
    expect(shareOf(s.omen, Z_WALKER)).toBeCloseTo(0.8);
  });
});

describe('Several players', () => {
  it('add up, everybody gets the zombies, only the buyer what is good about it, and everybody knows who it was', () => {
    const s = shop(3);
    buy(s, 'bell', 0);
    buy(s, 'megaphone', 2);
    expect(gather(s).count).toBe(65);
    expect(blame(s)).toEqual([{ what: 'count', n: 65, who: [0, 2] }]);
    expect(s.players.map((p) => p.stats.attackSpeed - BASE_STATS.attackSpeed)).toEqual([item('bell').next!.attackSpeed, 0, 0]);
    next(s);
    expect(s.spawnTotal).toBe(Math.round(many(4, 3) * 1.65));
  });

  it('there is a limit, and what would go beyond it is neither offered nor sold', () => {
    const s = shop(4, 9);
    for (const pid of [0, 1, 2]) expect(buy(s, 'bell', pid)).toBe(true);
    expect(gather(s).count).toBe(OMEN_MOST.count);
    const money = s.players[3]!.money;
    for (const id of ['bell', 'megaphone', 'pandora'] as const) { expect(tooMuch(s, id), id).toBe(true); expect(buy(s, id, 3), id).toBe(false); }
    expect(s.players[3]!.money).toBe(money);
    for (let i = 0; i < 300; i++) { s.players[3]!.money = 1e6; s.reroll(3); for (const o of extra(s.players[3]!)) expect(tooMuch(s, o.id as ItemId)).toBe(false); }
    // Even if it got there some other way
    for (const p of s.players) p.items.megaphone = 50;
    for (const p of s.players) p.items.crown = 50;
    const all = gather(s);
    for (const k of Object.keys(OMEN_MOST) as (keyof typeof OMEN_MOST)[]) expect(all[k], k).toBeLessThanOrEqual(OMEN_MOST[k]);
  });

  it('whoever has left takes the zombies along', () => {
    const s = shop(2);
    buy(s, 'megaphone', 1);
    s.players[1]!.gone = true;
    expect([gather(s).count, blame(s)]).toEqual([0, []]);
  });
});

describe('For good, growing, and bets', () => {
  it('the bullseye: half as much health again and a fifth more damage, in any order with other items', () => {
    const s = shop(), p = s.players[0]!, plain = p.stats.maxHp;
    buy(s, 'target');
    expect(p.stats.maxHp).toBeCloseTo(plain * 1.5);
    next(s);
    p.hp = p.stats.maxHp;
    p.stats.armor = 0;
    hurt(s, 0, 50);
    expect(p.stats.maxHp - p.hp).toBeCloseTo(60);
    const a = { ...characterStats(DEFAULT_CHARACTER) }, b = { ...a };
    addMods(a, { bulk: 50 }); addMods(a, { maxHp: 30 });
    addMods(b, { maxHp: 30 }); addMods(b, { bulk: 50 });
    expect(a).toEqual(b);
    addMods(a, { bulk: 50 }, -1); addMods(a, { maxHp: 30 }, -1);
    expect(a).toEqual(characterStats(DEFAULT_CHARACTER));
  });

  it('the mushroom grows with every wave its owner survives', () => {
    const s = shop(2), [p, q] = s.players as [Sim['players'][0], Sim['players'][0]], { damage } = p.stats, grows = item('mushroom').grows!.damage!;
    buy(s, 'mushroom', 0);
    buy(s, 'mushroom', 1);
    next(s);
    q.round.downs = 1;
    finish(s);
    expect([p.stats.damage - damage, q.stats.damage - damage]).toEqual([grows, 0]);
    next(s); finish(s);
    expect([p.stats.damage - damage, q.stats.damage - damage]).toEqual([2 * grows, grows]);
    expect(p.grown.mushroom).toBe(2);
  });

  it('coins: now, for less later, and only up to a point', () => {
    const s = shop(), p = s.players[0]!, before = p.money;
    expect(buy(s, 'iou', 0, 0)).toBe(true);
    expect(p.money - before).toBe(payout(item('iou').coins!, 3));
    for (let i = 0; i < 20; i++) buy(s, 'iou', 0, 0);
    expect(p.stats.greed).toBeGreaterThanOrEqual(-60);
    expect(helps(p, { kind: 'item', id: 'iou', rarity: 0, price: 0, sold: false })).toBe(false);
  });

  it('the loyalty card makes rerolling cheaper, but never free', () => {
    const s = shop(1, 12), p = s.players[0]!, before = s.rerollPrice(p);
    buy(s, 'card');
    expect(s.rerollPrice(p)).toBeLessThan(before * 0.7);
    expect(rerollFactor(-500)).toBe(1 + REROLL_LEAST / 100);
  });

  const bets: [ItemId, (s: Sim) => void][] = [
    ['slip', (s) => hurt(s, 0, 5)],
    ['timer', (s) => { s.players[0]!.round.time = fastLimit(s.wave) + 1; }],
    ['oath', (s) => { s.players[1]!.round.downs = 1; }],
    ['pandora', (s) => { s.players[0]!.round.downs = 1; }],
  ];
  it.each(bets)('%s: pays when won, is gone when lost, and says so', (id, spoil) => {
    const { mods, coins } = item(id).wins!, plain = next(shop(2)), purse = plain.players[0]!.money;
    finish(plain);
    const usual = plain.players[0]!.money - purse;
    for (const lose of [false, true]) {
      const s = shop(2), p = s.players[0]!, { ...before } = p.stats;
      expect(buy(s, id)).toBe(true);
      next(s);
      if (lose) spoil(s);
      const { money } = p, events = finish(s);
      expect(events.filter((e) => e.t === 'bet')).toEqual([{ t: 'bet', player: 0, id, won: !lose }]);
      for (const [k, v] of Object.entries(mods ?? {}) as [keyof Stats, number][]) expect(p.stats[k] - before[k], k).toBeCloseTo(lose ? 0 : v);
      if (coins) expect(p.money - money - usual).toBe(lose ? 0 : payout(coins, 4));
      expect(p.fresh).toEqual({});
      expect(p.items[id] ?? 0).toBe(lose || !mods ? 0 : 1);
      expect(p.stats.taken).toBe(before.taken); // the price of the oath is only for the wave
      expect(next(s).omen).toEqual(NO_OMEN);
    }
  });
  it('the oath: alone it is about a quarter of the health, in a team about nobody going down', () => {
    for (const players of [1, 2]) for (const share of [0.3, 0.2]) {
      const s = shop(players), p = s.players[0]!;
      buy(s, 'oath');
      next(s);
      s.arrivals = []; s.toSpawn = 1; s.zn = 0;
      p.stats.regen = 0;
      p.hp = p.stats.maxHp * share;
      s.step([]);
      // Healed in time does not help any more
      p.hp = p.stats.maxHp;
      s.step([]);
      expect(p.round.weak).toBe(share < 0.25 ? 1 : 0);
      expect(finish(s).filter((e) => e.t === 'bet')).toEqual([{ t: 'bet', player: 0, id: 'oath', won: players > 1 || share > 0.25 }]);
    }
  });
  it('there is a bet about everything that can be', () => expect(new Set(bets.map(([id]) => item(id).wins!.when))).toEqual(new Set(FEATS)));
});

describe('Everything around it', () => {
  /** In a wave that several items have changed, with elite zombies in it */
  function strange(): Sim {
    const s = shop(2, 7);
    for (const id of ['bell', 'mushroom', 'slip', 'invite'] as const) buy(s, id, 0);
    for (const id of ['tooth', 'megaphone', 'target'] as const) buy(s, id, 1);
    next(s);
    s.god = true;
    for (let t = 0; t < 400; t++) s.step(s.players.map((p) => botInput(s, p.id)));
    expect([...s.zelite.subarray(0, s.zn)].some(Boolean)).toBe(true);
    return s;
  }
  const json = (s: Sim) => JSON.parse(JSON.stringify(saveSim(s)));

  it('a saved run continues exactly the same, in the wave and in the shop', () => {
    const a = strange(), b = loadSim(json(a))!;
    expect(json(b)).toEqual(json(a));
    for (const s of [a, b]) for (let t = 0; t < 600; t++) s.step(s.players.map((p) => botInput(s, p.id)));
    expect(json(b)).toEqual(json(a));
    for (const s of [a, b]) finish(s);
    expect(json(b)).toEqual(json(a));
  });

  it('a save from before there were such items still loads', () => {
    const o = json(shop(2, 7)) as Record<string, unknown> & { players: (Record<string, unknown> & { stats: Record<string, unknown> })[]; zombies?: Record<string, unknown> };
    delete o['omen'];
    delete o['guests'];
    delete o['zelite'];
    if (o.zombies) delete o.zombies['zelite'];
    for (const p of o.players) { delete p['fresh']; delete p['grown']; for (const k of ['bulk', 'taken', 'reroll']) delete p.stats[k]; }
    const s = loadSim(o)!;
    expect(s).not.toBeNull();
    expect([s.omen, s.guests, s.players[0]!.fresh, s.players[0]!.grown, s.players[0]!.stats.bulk]).toEqual([NO_OMEN, 0, {}, {}, 0]);
    expect(next(s).phase).toBe('wave');
  });

  it('is on the wire: who is elite, what everybody carries, how a bet ends', () => {
    const s = strange(), events: GameEvent[] = ODD.filter((id) => item(id).wins).map((id, i) => ({ t: 'bet', player: 1, id, won: i % 2 === 0 }));
    const snap = wire(s, events), elite = Array.from({ length: s.zn }, (_, i) => i).filter((i) => s.zelite[i]).map((i) => s.zid[i]! & 0xffff);
    expect([...snap.elite].sort()).toEqual(elite.sort());
    expect(snap.events).toEqual(events);
    // Clients work out what is going on from what the players carry
    const client = new Sim(1, 2);
    s.players.forEach((p, i) => Object.assign(client.players[i]!, JSON.parse(JSON.stringify(slowState(p)))));
    expect(blame(client)).toEqual(blame(s));
    expect(gather(client)).toEqual(s.omen);
  });

  it('the same seed gives the same strange wave', () => expect(json(strange())).toEqual(json(strange())));

  it('computer players never make a wave harder for the others', () => {
    for (const skill of ['easy', 'normal', 'hard'] as const) for (let seed = 1; seed <= 25; seed++) {
      const s = shop(2, 10, seed), p = s.players[1]!;
      p.cpu = skill;
      for (const id of ODD) p.offers.push({ kind: 'item', id, rarity: 0, price: 1, sold: false });
      for (let i = 0; i < 80 && !p.ready; i++) { p.money = Math.max(p.money, 2000); botShop(s, 1); }
      expect(gather(s), `${skill} ${seed}`).toEqual(NO_OMEN);
      expect(Object.keys(p.fresh)).toEqual([]);
    }
  });

  it('in the lab they work at once', () => {
    const s = new Sim(1, 1);
    openLab(s);
    addItem(s, 0, 'bell');
    expect(s.players[0]!.stats.attackSpeed).toBe(characterStats(s.players[0]!.char).attackSpeed + item('bell').next!.attackSpeed!);
    const before = s.zn;
    spawnGroup(s, 0, Z_WALKER, 10);
    expect(s.zn - before).toBe(15);
    removeItem(s, 0, 'bell');
    expect([s.players[0]!.stats.attackSpeed, s.omen]).toEqual([characterStats(s.players[0]!.char).attackSpeed, NO_OMEN]);
  });

  it('every character starts without any of it', () => {
    for (const c of Object.keys(CHARACTERS) as (keyof typeof CHARACTERS)[]) expect([characterStats(c).bulk, characterStats(c).taken, characterStats(c).reroll], c).toEqual([0, 0, 0]);
  });
});
