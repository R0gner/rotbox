import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import {
  ABILITIES, AMBUSH_SECONDS, BLINK, CHARACTERS, ITEMS, LEVELS, priceScale, MAX_ABILITY_TIER, MAX_WEAPON_TIER, SECOND_WIND, VANISH, Z_BRUTE, Z_RUNNER, Z_WALKER, abilityCooldown, abilitySlot, isGood, weapon, type AbilityId, type CharacterId, type Stats,
} from '../../src/sim/content';
import { addItem, addOpponent, giveAbility, openLab } from '../../src/sim/lab';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';
import { usual } from './usual';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const UTILITY: PlayerInput = { mx: 1, my: 0, buttons: BTN_ABILITY1 }, SPECIAL: PlayerInput = { ...idle, buttons: BTN_ABILITY2 };

function run(s: Sim, ticks: number, input: PlayerInput = idle): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < ticks; t++) {
    s.events = [];
    s.step(s.players.map((p) => (p.id ? idle : input)));
    events.push(...s.events);
  }
  return events;
}
/** One player in the middle of the empty lab, looking to the right */
function arena(char: CharacterId, ability?: AbilityId): Sim {
  const s = new Sim(1, 1, { characters: [char] });
  openLab(s);
  for (const a of s.players[0]!.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.map.solid.fill(0);
  s.players[0]!.face = 0;
  if (ability) giveAbility(s, 0, ability, 3);
  run(s, 1);
  return s;
}
const bite = (s: Sim, dmg = 10) => {
  const p = s.players[0]!;
  p.invuln = 0;
  (s as unknown as { hurtPlayer(q: typeof p, d: number, x: number, y: number): void }).hurtPlayer(p, dmg, p.x - 1, p.y);
};

describe('Utility and special', () => {
  it('every character starts with one of each', () => {
    for (const [id, c] of Object.entries(CHARACTERS)) expect(c.abilities.map((a) => ABILITIES[a].kind), id).toEqual(['utility', 'special']);
  });

  const shop = (char: CharacterId, id: AbilityId) => {
    const s = new Sim(1, 1, { characters: [char] }), p = s.players[0]!;
    s.phase = 'shop';
    p.money = 999;
    p.offers = [{ kind: 'ability', id, rarity: 2, price: 5, sold: false }];
    return { s, p };
  };

  it('both belong to the character: others cannot be bought, the own ones get better up to the last level', () => {
    for (const id of ['springplate', 'turret'] as const) {
      const { s, p } = shop('survivor', id);
      expect(s.buy(0, 0)).toBe(false);
      expect([p.abilities.map((a) => a.id), p.money]).toEqual([['dash', 'grenade'], 999]);
      expect(abilitySlot(id)).toBe(id === 'springplate' ? 0 : 1);
    }
    for (const [slot, id] of (['dash', 'grenade'] as const).entries()) {
      const { s, p } = shop('survivor', id);
      for (let tier = 2; tier <= MAX_ABILITY_TIER; tier++) {
        p.offers[0]!.sold = false;
        expect(s.buy(0, 0)).toBe(true);
        expect(p.abilities[slot]).toEqual({ id, tier });
      }
      p.offers[0]!.sold = false;
      expect(s.buy(0, 0)).toBe(false);
    }
  });

  it('the last two levels have a price of their own that never grows, so they come closer with every wave', () => {
    const offered = (wave: number, tier: number, rounds = 0) => {
      const s = new Sim(5, rounds ? 2 : 1, { characters: ['survivor', 'tank'], ...(rounds && { mode: 'arena' as const, rounds }) }), p = s.players[0]!;
      for (const a of p.abilities) a.tier = tier;
      s.wave = wave;
      s.openShop();
      return p.offers.find((o) => o.kind === 'ability')!;
    };
    const near = (price: number, usual: number) => { expect(price).toBeGreaterThanOrEqual(Math.floor(usual * 0.92)); expect(price).toBeLessThanOrEqual(Math.ceil(usual * 1.08)); };
    for (const wave of [5, 12, 19]) {
      near(offered(wave, 3).price, LEVELS.fixed[2]!);
      near(offered(wave, 4).price, LEVELS.fixed[3]!);
      // Those before cost a share of the ability and grow like everything else
      const o = offered(wave, 2);
      near(o.price, ABILITIES[o.id as AbilityId].price * priceScale(wave) * LEVELS.share[1]!);
    }
    // The arena is over before anything could come closer
    const o = offered(3, 4, 5);
    near(o.price, ABILITIES[o.id as AbilityId].price * priceScale(3) * LEVELS.share[3]!);
  });

  it('every visit to the shop offers the next level of one of the two, or of the tool, until all are perfect', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[]) {
      const s = new Sim(5, 1, { characters: [char] }), p = s.players[0]!, seen = new Set<string>(), tool = p.weapons.find((w) => weapon(w.id).kind === 'tool');
      s.wave = 8;
      s.openShop();
      const offered = () => p.offers.flatMap((o) => (o.kind === 'ability' || (o.kind === 'weapon' && o.id === tool?.id) ? [o.id as string] : []));
      for (let i = 0; i < 60; i++) { p.money = 1e9; s.reroll(0); expect(offered().length, char).toBe(1); seen.add(offered()[0]!); expect(usual(p), char).toHaveLength(5); }
      expect([...seen].sort(), char).toEqual([...CHARACTERS[char].abilities, ...(tool ? [tool.id] : [])].sort());
      for (const a of p.abilities) a.tier = MAX_ABILITY_TIER;
      if (tool) tool.tier = MAX_WEAPON_TIER;
      s.reroll(0);
      expect([offered(), usual(p).length], char).toEqual([[], 5]);
    }
  });

});

describe('Teleporter', () => {
  it('jumps at once, over whatever is in between, without a streak', () => {
    const s = arena('engineer', 'blink'), p = s.players[0]!, x = p.x;
    run(s, 1, UTILITY);
    expect(p.x - x).toBeGreaterThan(BLINK.distance - 5);
    expect(Math.abs(p.x - p.px)).toBeLessThan(10);
  });

  it('never ends inside an obstacle or outside the arena', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = new Sim(seed, 1, { characters: ['engineer'] }), p = s.players[0]!;
      p.abilities[0] = { id: 'blink', tier: 1 };
      for (let n = 0; n < 40; n++) {
        const a = seed + n * 1.7;
        p.abilityCd = [0, 0];
        p.buttons = 0;
        s.god = true;
        s.step([{ mx: Math.cos(a), my: Math.sin(a), buttons: BTN_ABILITY1 }]);
        expect(s.map.isSolid(p.x, p.y), `seed ${seed} jump ${n}`).toBe(false);
      }
    }
  });
});

describe('Vanish', () => {
  it('zombies lose track of the player and find them again', () => {
    const s = arena('ninja'), p = s.players[0]!;
    s.spawnZombie(Z_RUNNER, p.x - 200, p.y, 0);
    run(s, 1, { ...UTILITY, mx: 0 });
    const x = s.zx[0]!;
    run(s, 60);
    // It looks around, but no longer comes running: that would be 158 units
    expect(Math.abs(s.zx[0]! - x)).toBeLessThan(110);
    expect(p.hp).toBe(p.stats.maxHp);
    run(s, VANISH.seconds * 60);
    expect(p.vanish).toBe(0);
    run(s, 180);
    expect(Math.hypot(s.zx[0]! - p.x, s.zy[0]! - p.y)).toBeLessThan(60);
  });

  it('neither weapons nor specials work meanwhile, pressing again ends it', () => {
    const s = arena('ninja'), p = s.players[0]!;
    s.spawnZombie(Z_BRUTE, p.x + 60, p.y, 0);
    s.lab!.frozen = true;
    run(s, 1, UTILITY);
    run(s, 40, { ...idle, buttons: BTN_PRIMARY | BTN_ABILITY2 });
    expect([s.lab!.damage, p.abilityCd[1]]).toEqual([0, 0]);
    run(s, 1);
    expect(run(s, 1, { ...idle, buttons: BTN_ABILITY1 }).some((e) => e.t === 'appear')).toBe(true);
    expect(p.vanish).toBe(0);
    run(s, 20, { ...idle, buttons: BTN_PRIMARY });
    expect(s.lab!.damage).toBeGreaterThan(0);
  });

  it('nobody around to see: others are still hunted, a lone vanished player stops nothing else', () => {
    const s = new Sim(1, 2, { characters: ['ninja', 'survivor'] });
    openLab(s);
    s.map.solid.fill(0);
    run(s, 1);
    const [a, b] = s.players;
    Object.assign(a!, { x: 1000, y: 800 });
    Object.assign(b!, { x: 1500, y: 800 });
    s.spawnZombie(Z_WALKER, 1100, 800, 0);
    run(s, 1, { ...idle, buttons: BTN_ABILITY1 });
    run(s, 60);
    expect(s.zx[0]).toBeGreaterThan(1130);
  });

  it('computer opponents do not see it either', () => {
    const s = arena('ninja'), foe = addOpponent(s, 'hard')!;
    foe.invuln = 0;
    run(s, 1, { ...UTILITY, mx: 0 });
    expect(s.players[0]!.vanish).toBeGreaterThan(0);
  });
});

describe('Ram and knives', () => {
  it('the ram runs ahead, hits everybody in the way once and takes no damage', () => {
    const s = arena('tank'), p = s.players[0]!, x = p.x;
    // From level III on somebody big is where it ends, see tests/unit/levels/heavy.test.ts
    p.abilities[0].tier = 2;
    for (const d of [60, 90, 120]) s.spawnZombie(Z_BRUTE, p.x + d, p.y + 4, 0);
    const hits = run(s, 40, UTILITY).filter((e) => e.t === 'hit');
    expect(hits).toHaveLength(3);
    expect(p.x).toBeGreaterThan(x + 150);
    expect(p.hp).toBe(p.stats.maxHp);
  });

  it('knives fly in a fan', () => {
    const s = arena('ninja');
    s.players[0]!.abilities[1] = { id: 'knives', tier: 1 };
    run(s, 1, SPECIAL);
    expect(s.bn).toBe(7);
    expect(new Set([...s.bvy.subarray(0, 7)].map((v) => Math.sign(Math.round(v))))).toEqual(new Set([-1, 0, 1]));
  });
});

describe('Passive effects', () => {
  it('nimble avoids about its share of the hits', () => {
    const s = arena('acrobat'), p = s.players[0]!;
    let avoided = 0;
    for (let n = 0; n < 2000; n++) { p.hp = p.stats.maxHp; bite(s, 1); if (p.hp === p.stats.maxHp) avoided++; }
    expect(avoided / 2000).toBeGreaterThan(0.12);
    expect(avoided / 2000).toBeLessThan(0.18);
  });

  it('spikes hurt whoever stands close', () => {
    const s = arena('tank'), p = s.players[0]!;
    s.spawnZombie(Z_WALKER, p.x + 30, p.y, 0);
    run(s, 1);
    const hp = s.zhp[0]!;
    bite(s);
    expect(s.zhp[0]).toBeLessThan(hp);
  });

  it('overcharge shortens both waits with every kill', () => {
    const s = arena('engineer'), p = s.players[0]!;
    s.spawnZombie(Z_WALKER, p.x + 100, p.y, 0);
    p.abilityCd = [4, 4];
    s.zhp[0] = 1;
    for (let n = 0; n < 60 && s.zn; n++) run(s, 1, { ...idle, buttons: BTN_PRIMARY });
    expect(p.kills).toBe(1);
    const gained = p.abilityCd[1] - p.abilityCd[0];
    expect(gained).toBeCloseTo((abilityCooldown('springplate', 3, p.stats.cooldown) - abilityCooldown('turret', 3, p.stats.cooldown)) * p.stats.recharge / 100, 3);
  });

  it('kills of the gunner bring rounds back, never more than fit', () => {
    const s = arena('gunner'), p = s.players[0]!;
    for (let n = 0; n < 200; n++) { p.ammo[0] = 5; (s as unknown as { reward(q: typeof p): void }).reward(p); expect([5, 8]).toContain(p.ammo[0]); }
    p.ammo[0] = 30;
    for (let n = 0; n < 50; n++) (s as unknown as { reward(q: typeof p): void }).reward(p);
    expect(p.ammo[0]).toBe(30);
  });

  it('an ambush starts after showing up again and does not last', () => {
    const s = arena('ninja'), p = s.players[0]!;
    run(s, 1, UTILITY);
    expect(p.ambush).toBe(0);
    run(s, 1);
    run(s, 1, UTILITY);
    expect(p.ambush).toBeCloseTo(AMBUSH_SECONDS, 1);
    run(s, Math.ceil(AMBUSH_SECONDS / TICK) + 1);
    expect(p.ambush).toBe(0);
  });

  it('the phoenix feather saves once per wave', () => {
    const s = arena('survivor'), p = s.players[0]!;
    addItem(s, 0, 'phoenix');
    bite(s, 9999);
    expect([p.alive, p.hp, s.events.some((e) => e.t === 'saved')]).toEqual([true, p.stats.maxHp * SECOND_WIND.health, true]);
    bite(s, 9999);
    expect(p.alive).toBe(false);
    s.startWave();
    expect(p.winds).toBe(0);
  });

  it('every item still does something', () => {
    for (const [id, d] of Object.entries(ITEMS)) expect([d.mods, d.next, d.grows, d.wins?.mods].some((m) => (Object.entries(m ?? {}) as [keyof Stats, number][]).some(([k, v]) => isGood(k, v))) || !!(d.coins || d.wins?.coins), id).toBe(true);
  });
});

it('the new states and events survive the wire', () => {
  const s = new Sim(1, 1);
  Object.assign(s.players[0]!, { ram: 0.25, vanish: 2.5, ambush: 0.5 });
  const events: GameEvent[] = [{ t: 'dodge', player: 0 }, { t: 'saved', player: 0 }, { t: 'appear', player: 0 }];
  const snap = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, bots: new Set(), own: new Set(), events, area: { l: 0, r: 9e3, t: 0, b: 9e3 } }).slice());
  expect(snap.players[0]).toMatchObject({ ram: 0.25, vanish: 2.5, ambush: 0.5 });
  expect(snap.events).toEqual(events);
});
