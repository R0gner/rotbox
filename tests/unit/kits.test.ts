import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import {
  ABILITIES, AMBUSH_SECONDS, BLINK, CHARACTERS, ITEMS, LEARN, LEVELS, priceScale, MAX_ABILITY_TIER, MAX_WEAPON_TIER, SECOND_WIND, VANISH, Z_BRUTE, Z_RUNNER, Z_WALKER, abilityCooldown, abilitySlot, isGood, weapon, type AbilityId, type CharacterId, type Stats,
} from '../../src/sim/content';
import { addItem, addOpponent, giveAbility, openLab } from '../../src/sim/lab';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';
import { gearAt, levelPrice } from '../../src/sim/learning';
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

  const shop = (char: CharacterId, wave = 8, rounds = 0) => {
    const s = new Sim(5, rounds ? 2 : 1, { characters: [char, 'tank'], ...(rounds && { mode: 'arena' as const, rounds }) }), p = s.players[0]!;
    s.wave = wave;
    s.openShop();
    p.money = 1e6;
    return { s, p };
  };

  it('both get better up to the last level in any shop with the experience for it, a tool without any', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[]) {
      const { s, p } = shop(char, 1);
      for (const place of [2, 3] as const) {
        expect(s.levelUp(0, place), char).toBe(false);
        p.abilities[place - 2]!.xp = LEARN.abilities.at(-1)!;
        for (let tier = 2; tier <= MAX_ABILITY_TIER; tier++) {
          const { money } = p, price = levelPrice(s, gearAt(p, place));
          expect(s.levelUp(0, place), char).toBe(true);
          expect([p.abilities[place - 2]!.tier, p.money], char).toEqual([tier, money - price]);
        }
        expect(s.levelUp(0, place), char).toBe(false);
      }
      for (const place of [0, 1] as const) if (weapon(p.weapons[place].id).kind === 'tool') {
        for (let tier = 2; tier <= MAX_WEAPON_TIER; tier++) expect(s.levelUp(0, place, tier), char).toBe(true);
        expect([p.weapons[place].tier, s.levelUp(0, place)], char).toEqual([MAX_WEAPON_TIER, false]);
      }
    }
  });

  it('the last two levels have a price of their own that never grows, so they come closer with every wave', () => {
    const price = (wave: number, tier: number, rounds = 0) => {
      const { s, p } = shop('survivor', wave, rounds);
      p.abilities[0].tier = tier;
      return [levelPrice(s, gearAt(p, 2)), ABILITIES[p.abilities[0].id].price] as const;
    };
    for (const wave of [5, 12, 19]) {
      expect(price(wave, 3)[0]).toBe(LEVELS.fixed[2]!);
      expect(price(wave, 4)[0]).toBe(LEVELS.fixed[3]!);
      // Those before cost a share of the ability and grow like everything else
      const [next, whole] = price(wave, 2);
      expect(next).toBe(Math.round(whole * priceScale(wave) * LEVELS.share[1]!));
    }
    // The arena is over before anything could come closer
    const [next, whole] = price(3, 4, 5);
    expect(next).toBe(Math.round(whole * priceScale(3) * LEVELS.share[3]!));
  });

  it('are never among the offers, and neither is what somebody carries', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[]) {
      const { s, p } = shop(char);
      for (let i = 0; i < 40; i++) {
        p.money = 1e9;
        s.reroll(0);
        expect(usual(p), char).toHaveLength(5);
        expect(p.offers.every((o) => (o.kind === 'weapon' ? p.weapons.every((w) => w.id !== o.id) : o.kind === 'item')), char).toBe(true);
      }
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
