import { describe, expect, it } from 'vitest';
import { slowState } from '../../src/net/protocol';
import { WORK, ABILITIES, ARRIVAL, CHARACTERS, LEARN, MAX_ABILITY_TIER, MAX_WEAPON_TIER, WEAPONS, waveSpawnSeconds, abilityCooldown, abilitySlot, isPrize, learnPay, priceScale, pursePay, upgradePrice, weapon, type AbilityId, type CharacterId, type WeaponId } from '../../src/sim/content';
import { arrivalTier, earns, gearAt, learntTier, lesson, levelPrice, parried, practise, progress, standing, train, usualXp, xpOf } from '../../src/sim/learning';
import { hasForms } from '../../src/sim/levels';
import { loadSim, saveSim } from '../../src/sim/save';
import { SOURCE } from '../../src/sim/tally';
import { BTN_ABILITY1, BTN_ABILITY2, Sim, type Mode, type SimOptions } from '../../src/sim/sim';

function game(char: CharacterId = 'survivor', options: Partial<SimOptions> = {}, players = 1): Sim {
  const s = new Sim(3, players, { characters: Array.from({ length: players }, () => char), ...options });
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  return s;
}
/** Hurts a zombie of its own with this source, as much as it has */
function kill(s: Sim, source: number, owner = 0, share = 1): void {
  s.spawnZombie(0, 100, 100, 0);
  const i = s.zn - 1;
  s.hurtZombie(i, s.zhp[i]! * share, 0, 0, owner, false, false, source);
}
const shop = (s: Sim, money = 1e6): Sim => { s.openShop(); for (const p of s.players) p.money = money; return s; };

describe('A weapon learns by being used', () => {
  it('only the one that hurt, and nobody else', () => {
    const s = game('survivor', {}, 2), [p, q] = s.players;
    p!.weapons = [{ id: 'pistol', tier: 1 }, { id: 'bat', tier: 1 }];
    kill(s, SOURCE.pistol);
    expect(xpOf(p!.weapons[0])).toBeGreaterThan(0);
    expect([xpOf(p!.weapons[1]), ...q!.weapons.map(xpOf)]).toEqual([0, 0, 0]);
    // Neither do abilities, nor a weapon that has been put away
    const { xp } = p!.weapons[0];
    kill(s, SOURCE.grenade); kill(s, SOURCE.smg);
    expect(p!.weapons.map((w) => w.xp)).toEqual([xp, undefined]);
  });

  it('by the health it takes away, not by how often it hits', () => {
    const one = game(), many = game();
    for (const s of [one, many]) s.players[0]!.weapons = [{ id: 'pistol', tier: 1 }, { id: 'bat', tier: 1 }];
    kill(one, SOURCE.pistol);
    many.spawnZombie(0, 100, 100, 0);
    const i = many.zn - 1, part = many.zmax[i]! / 4;
    for (let n = 0; n < 4; n++) many.hurtZombie(i, part, 0, 0, 0, false, false, SOURCE.pistol);
    expect(xpOf(many.players[0]!.weapons[0])).toBeCloseTo(xpOf(one.players[0]!.weapons[0]), 5);
  });

  it('no more in a wave than the wave has, however much of the work it does', () => {
    const s = game(), p = s.players[0]!, id = p.weapons[0].id;
    for (let n = 0; n < 50; n++) practise(s, p, SOURCE[id], 0.1);
    expect(xpOf(p.weapons[0])).toBeCloseTo(learnPay(s.wave));
    expect(lesson(LEARN.enough)).toBe(1);
    // Half of what is enough brings more than half: so two weapons can be learnt at the same time
    expect(lesson(LEARN.enough / 2)).toBeGreaterThan(0.6);
    // The next wave has something new to teach
    const before = xpOf(p.weapons[0]);
    shop(s); s.startWave();
    expect(p.used).toEqual([0, 0, 0, 0]);
    practise(s, p, SOURCE[id], 1);
    expect(xpOf(p.weapons[0])).toBeCloseTo(before + learnPay(s.wave));
  });

  it('as much with four as alone, for the same part of the own share', () => {
    const xp = [1, 4].map((n) => {
      const s = game('survivor', {}, n), p = s.players[0]!;
      const part = 0.1 * pursePay(1) / (s.coinsOf((kill(s, SOURCE.grenade), 0)) || 1) / n;
      for (let k = 0; k < Math.round(part); k++) kill(s, SOURCE[p.weapons[0].id]);
      return xpOf(p.weapons[0]);
    });
    expect(xp[1]! / xp[0]!).toBeGreaterThan(0.75);
    expect(xp[1]! / xp[0]!).toBeLessThan(1.33);
  });

  it('a shield by what it keeps away, a tool and a weapon out of a crate not at all', () => {
    const knight = game('knight'), k = knight.players[0]!;
    parried(knight, k, SOURCE.buckler, 5);
    expect(xpOf(k.weapons[1])).toBeGreaterThan(0);
    const medic = game('medic'), m = medic.players[0]!;
    practise(medic, m, SOURCE.defib, 1);
    expect(m.weapons.find((w) => w.id === 'defib')).toEqual({ id: 'defib', tier: 1 });
    const s = game(), p = s.players[0]!, own = p.weapons;
    p.aside = { weapons: own, ammo: [0, 0], reload: 0, reload2: 0, weaponCd: [0, 0], beat: [0, 0], active: 0 };
    p.weapons = [{ id: 'vulcan', tier: 1 }, { id: 'vulcan', tier: 1 }];
    practise(s, p, SOURCE.vulcan, 1);
    expect([...own, ...p.weapons].every((w) => w.xp === undefined)).toBe(true);
    // What the own ones still do while they are away counts for them
    practise(s, p, SOURCE[own[0].id], 1);
    expect(xpOf(own[0])).toBeGreaterThan(0);
  });

  it('nothing in the arena', () => {
    const s = game('survivor', { mode: 'arena' satisfies Mode, rounds: 5 }, 2), p = s.players[0]!;
    practise(s, p, SOURCE[p.weapons[0].id], 1);
    expect(p.weapons[0].xp).toBeUndefined();
    expect(standing(s, gearAt(p, 0))).toBe('open');
  });
});

describe('An ability learns by being used', () => {
  const use = (s: Sim, slot: 0 | 1, times = 1) => { for (let n = 0; n < times; n++) train(s, s.players[0]!, slot); };
  it('once per use, whether it does damage or not, and never while it recharges', () => {
    for (const [char, slot, button] of [['survivor', 0, BTN_ABILITY1], ['medic', 0, BTN_ABILITY1], ['tank', 1, BTN_ABILITY2]] as const) {
      const s = game(char, {}, 2), p = s.players[0]!, press = (buttons: number) => s.step([{ mx: 1, my: 0, buttons }, { mx: 0, my: 0, buttons: 0 }]);
      s.toSpawn = 5;
      press(0); press(button);
      const { xp } = p.abilities[slot];
      expect(xp, char).toBeGreaterThan(0);
      press(0); press(button); press(0);
      expect(p.abilities[slot].xp, char).toBe(xp);
      expect([p.abilities[slot ? 0 : 1].xp, ...s.players[1]!.abilities.map((a) => a.xp)], char).toEqual([undefined, undefined, undefined]);
    }
  });

  it('by the part of the wave it recharges for: all there is with a third of what would be possible, and no more', () => {
    // Those in WORK learn by what comes of them, see kits/livewire.test.ts
    for (const id of (Object.keys(ABILITIES) as AbilityId[]).filter((a) => WORK[a] === undefined)) for (const wave of [1, 6, 14, 30]) for (const cooldown of [0, 80]) {
      const s = game(), p = s.players[0]!, slot = abilitySlot(id);
      s.wave = wave;
      p.stats.cooldown = cooldown;
      p.abilities[slot] = { id, tier: 1, xp: 1e4 };
      const possible = waveSpawnSeconds(wave) / abilityCooldown(id, 1, cooldown);
      use(s, slot, Math.max(1, Math.ceil(possible / 3)));
      expect(p.abilities[slot].xp! - 1e4, `${id} in wave ${wave}`).toBeCloseTo(learnPay(wave), 5);
      use(s, slot, 20);
      expect(p.abilities[slot].xp! - 1e4, `${id} in wave ${wave}`).toBeCloseTo(learnPay(wave), 5);
    }
  });

  it('never two levels out of one wave, however far behind it is, and level V about wave 14', () => {
    for (let wave = 1; wave <= 30; wave++) for (let tier = 1; tier < MAX_ABILITY_TIER - 1; tier++) {
      const s = game(), p = s.players[0]!;
      s.wave = wave;
      p.abilities[0] = { id: 'dash', tier, xp: LEARN.abilities[tier]! - 0.01 };
      use(s, 0, 50);
      expect(learntTier(p.abilities[0]), `level ${tier} in wave ${wave}`).toBe(tier + 1);
    }
    const s = game(), p = s.players[0]!, after: number[] = [];
    for (let wave = 1; wave <= 20; wave++) {
      s.wave = wave;
      p.used = [0, 0, 0, 0];
      const before = learntTier(p.abilities[0]);
      // Once or twice in the first waves, later more often, never as often as possible
      use(s, 0, Math.ceil(waveSpawnSeconds(wave) / 3 / 3.9));
      if (learntTier(p.abilities[0]) > before) after.push(wave);
    }
    expect(after).toEqual([2, 5, 9, 13]);
  });

  it('twice as much after waves in which nobody needed it, until it has caught up', () => {
    const fresh = { id: 'medpack', tier: 1 } as const;
    expect(earns(fresh, 1, 1)).toBe(learnPay(1));
    expect(earns(fresh, 8, 1)).toBe(2 * learnPay(8));
    expect(earns({ ...fresh, xp: usualXp(7) - 3 }, 8, 1)).toBeCloseTo(learnPay(8) + 3);
    expect(earns({ ...fresh, xp: usualXp(7) }, 8, 1)).toBe(learnPay(8));
    // Weapons do not: whoever carries one uses it
    expect(earns({ id: 'pistol', tier: 1 }, 8, 1)).toBe(learnPay(8));
  });

  it('not after the last zombie, not in the arena and not in the prediction', () => {
    const cleared = game(), arena = game('survivor', { mode: 'arena' satisfies Mode, rounds: 5 }, 2), far = game();
    cleared.phase = 'cleared';
    far.replica = true;
    for (const s of [cleared, arena, far]) { use(s, 0); expect([s.players[0]!.abilities[0].xp, s.players[0]!.used]).toEqual([undefined, [0, 0, 0, 0]]); }
    expect(standing(arena, gearAt(arena.players[0]!, 2))).toBe('open');
  });

  it('and the next level can be bought once that is enough, one at a time', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[]) for (const place of [2, 3] as const) {
      const s = shop(game(char)), p = s.players[0]!, a = p.abilities[place - 2]!;
      expect([standing(s, gearAt(p, place)), s.levelUp(0, place), a.tier], char).toEqual(['locked', false, 1]);
      a.xp = LEARN.abilities[1]!;
      p.money = levelPrice(s, gearAt(p, place));
      expect([s.levelUp(0, place), a.tier, p.money, progress(a)], char).toEqual([true, 2, 0, 0]);
      p.money = 1e6;
      expect([standing(s, gearAt(p, place)), s.levelUp(0, place)], char).toEqual(['locked', false]);
    }
  });
});

describe('The next level of a weapon', () => {
  it('can be bought once it has been used enough, in this shop or any later one, and costs what it says', () => {
    const s = shop(game()), p = s.players[0]!;
    expect([standing(s, gearAt(p, 0)), s.levelUp(0, 0, 2), p.weapons[0].tier]).toEqual(['locked', false, 1]);
    p.weapons[0].xp = LEARN.needs[1]! - 0.1;
    expect(s.levelUp(0, 0, 2)).toBe(false);
    p.weapons[0].xp = LEARN.needs[1]!;
    s.startWave(); s.openShop();
    const price = levelPrice(s, gearAt(p, 0));
    expect(price).toBe(Math.round(weapon(p.weapons[0].id).price * priceScale(s.wave) * upgradePrice(1)));
    p.money = price - 1;
    expect(s.levelUp(0, 0, 2)).toBe(false);
    p.money = price;
    expect([s.levelUp(0, 0, 2), p.weapons[0].tier, p.money]).toEqual([true, 2, 0]);
  });

  it('nothing learnt while saving up is lost, and two at once are possible', () => {
    const s = shop(game()), p = s.players[0]!, w = p.weapons[0];
    w.xp = LEARN.needs[2]! + 1;
    expect([learntTier(w), progress(w)]).toEqual([3, 1]);
    expect([s.levelUp(0, 0, 2), s.levelUp(0, 0, 3), s.levelUp(0, 0), w.tier]).toEqual([true, true, false, 3]);
    expect(progress(w)).toBeCloseTo(1 / (LEARN.needs[3]! - LEARN.needs[2]!));
    w.xp = 1e4;
    expect([s.levelUp(0, 0), w.tier, s.levelUp(0, 0), standing(s, gearAt(p, 0))]).toEqual([true, MAX_WEAPON_TIER, false, 'perfect']);
  });

  it('with two forms one has to be chosen, and only one that can come next', () => {
    const s = shop(game()), p = s.players[0]!, w = p.weapons[0];
    w.xp = 1e4;
    const { money } = p, no = [undefined, 1, 3, 4, 9, 11, 18, 26, 0.5, NaN, -6, '10', null];
    for (const rung of no) expect(s.levelUp(0, 0, rung as number), String(rung)).toBe(false);
    expect([p.money, w]).toEqual([money, { id: 'pistol', tier: 1, xp: 1e4 }]);
    expect([s.levelUp(0, 0, 10), w]).toEqual([true, { id: 'pistol', tier: 2, forms: 1, xp: 1e4 }]);
    // The way of the other form is closed from here on
    expect([s.levelUp(0, 0, 3), s.levelUp(0, 0, 19), s.levelUp(0, 0, 27), w.tier]).toEqual([false, false, true, 3]);
    expect([s.levelUp(0, 0, 4), s.levelUp(0, 0), w]).toEqual([false, true, { id: 'pistol', tier: 4, forms: 3, xp: 1e4 }]);
  });

  // As long as there is a weapon that has one form per level
  const single = (Object.keys(WEAPONS) as WeaponId[]).find((id) => !isPrize(id) && !hasForms(id));
  it.runIf(single)('with one form nothing has to be said, and nothing wrong can be', () => {
    const s = shop(game()), p = s.players[0]!;
    p.weapons[1] = { id: single!, tier: 1, xp: 1e4 };
    expect([s.levelUp(0, 1, 10), s.levelUp(0, 1), s.levelUp(0, 1, 3), p.weapons[1].tier]).toEqual([false, true, true, 3]);
  });

  it('is only for whoever is still shopping, and only for places there are', () => {
    const s = shop(game('survivor', {}, 2)), p = s.players[0]!;
    p.weapons[0].xp = 1e4;
    s.setReady(0, true);
    expect(s.levelUp(0, 0, 2)).toBe(false);
    s.setReady(0, false);
    for (const place of [-1, 4, 0.5, '0']) expect(s.levelUp(0, place as 0, 2), String(place)).toBe(false);
    expect(s.levelUp(7, 0, 2)).toBe(false);
    s.startWave();
    expect(s.levelUp(0, 0, 2)).toBe(false);
  });
});

describe('A new weapon', () => {
  it('comes at a level that fits the wave, costs more for it, and has the experience of that level', () => {
    for (const [n, from] of ARRIVAL.from.entries()) {
      expect(arrivalTier(Math.max(1, from))).toBe(n + 1);
      let sum = 0, all = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const s = new Sim(seed, 1), p = s.players[0]!;
        s.wave = Math.max(1, from);
        shop(s);
        for (const o of p.offers) if (o.kind === 'weapon') {
          expect(o.tier).toBe(n + 1);
          sum += o.price / (weapon(o.id).price * priceScale(s.wave)); all++;
        }
      }
      expect(all).toBeGreaterThanOrEqual(30);
      expect(sum / all).toBeCloseTo(ARRIVAL.price[n]!, 1);
    }
    expect(xpOf({ id: 'shotgun', tier: 3 })).toBe(LEARN.needs[2]);
    expect(progress({ id: 'shotgun', tier: 3 })).toBe(0);
  });

  it('comes with a form of its own from level II on, drawn by chance, which it keeps when it is bought', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      const s = new Sim(seed, 1), p = s.players[0]!;
      s.wave = ARRIVAL.from[2]!;
      shop(s);
      const k = p.offers.findIndex((o) => o.kind === 'weapon' && ['pistol', 'sword', 'bow', 'wand'].includes(o.id)), o = p.offers[k];
      if (o?.kind !== 'weapon') continue;
      seen.add(`${o.forms ?? 0}`);
      const twin = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
      expect(twin.players[0]!.offers[k]).toEqual(o);
      p.money = 1e6;
      if (s.buy(0, k, 0)) expect([p.weapons[0].id, p.weapons[0].tier, p.weapons[0].forms]).toEqual([o.id, o.tier, o.forms]);
    }
    expect([...seen].sort()).toEqual(['0', '1', '2', '3']);
  });

  it('takes the place of the old one, whose level and experience are gone', () => {
    const s = shop(game()), p = s.players[0]!;
    p.weapons = [{ id: 'pistol', tier: 3, xp: 80 }, { id: 'bat', tier: 1, xp: 5 }];
    p.used = [0.4, 0.1, 0.2, 0.3];
    p.offers = [{ kind: 'weapon', id: 'shotgun', tier: 2, rarity: 1, price: 5, sold: false }];
    expect(s.buy(0, 0, 0)).toBe(true);
    expect([p.weapons, p.used]).toEqual([[{ id: 'shotgun', tier: 2 }, { id: 'bat', tier: 1, xp: 5 }], [0, 0.1, 0.2, 0.3]]);
  });
});

describe('Experience and everybody else', () => {
  it('latecomers and runs from before there was any get what usual use would have brought', () => {
    const s = shop(game());
    s.wave = 9;
    const late = s.addPlayer(1);
    expect([...late.weapons, ...late.abilities].map(xpOf)).toEqual(Array(4).fill(usualXp(9)));
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    delete data.players[0].used;
    for (const w of data.players[0].weapons) delete w.xp;
    data.players[0].offers = [
      { kind: 'ability', id: 'dash', rarity: 1, price: 20, sold: false }, { kind: 'item', id: 'vest', rarity: 0, price: 9, sold: false },
      { kind: 'weapon', id: data.players[0].weapons[0].id, rarity: 0, price: 20, sold: false }, { kind: 'weapon', id: 'shotgun', rarity: 1, price: 30, sold: false, locked: { level: 0 } },
    ];
    const p = loadSim(data)!.players[0]!;
    expect(p.weapons.map(xpOf)).toEqual([usualXp(9), usualXp(9)]);
    expect(p.offers.map((o) => [o.id, o.kind === 'weapon' && o.tier, o.locked])).toEqual([['shotgun', 1, true], ['vest', false, undefined]]);
  });

  it('a run from before abilities had any keeps their levels, and the experience of its weapons', () => {
    const s = shop(game());
    s.wave = 9;
    s.players[0]!.weapons[0].xp = 33;
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    data.players[0].used = [0.2, 0.1];
    data.players[0].abilities = [{ id: 'dash', tier: 5 }, { id: 'grenade', tier: 2 }];
    const p = loadSim(data)!.players[0]!;
    expect([p.used, p.weapons[0].xp]).toEqual([[0.2, 0.1, 0, 0], 33]);
    expect(p.abilities).toEqual([{ id: 'dash', tier: 5, xp: usualXp(9) }, { id: 'grenade', tier: 2, xp: usualXp(9) }]);
    expect(learntTier(p.abilities[1])).toBeGreaterThan(2);
    for (const wrong of [-1, 1e9, 'x', null]) for (const what of ['weapons', 'abilities'] as const) {
      const bad = JSON.parse(JSON.stringify(saveSim(s)));
      bad.players[0][what][0].xp = wrong;
      expect(loadSim(bad), `${what} ${wrong}`).toBeNull();
    }
  });

  it('is saved, and sent to the clients in whole points', () => {
    const s = game(), p = s.players[0]!;
    p.weapons[0].xp = 12.7;
    p.abilities[1].xp = 3.4;
    p.used = [0.25, 0, 0, 0.5];
    expect(loadSim(JSON.parse(JSON.stringify(saveSim(s))))!.players[0]).toMatchObject({ weapons: p.weapons, abilities: p.abilities, used: [0.25, 0, 0, 0.5] });
    expect(slowState(p, false)).toMatchObject({ weapons: [{ id: p.weapons[0].id, tier: 1, xp: 12 }, p.weapons[1]], abilities: [p.abilities[0], { ...p.abilities[1], xp: 3 }], used: [0, 0, 0, 0] });
    expect(slowState(p, true).used).toEqual([0.25, 0, 0, 0.5]);
  });
});
