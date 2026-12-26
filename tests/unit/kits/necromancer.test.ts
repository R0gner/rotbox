import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import {
  MAX_ABILITY_TIER, RAISE, RISEN, SOULS, UNITS, WEAPONS, WRAITH, Z_BLOATER, Z_BOSS, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, abilityPower, raiseMost, raiseReach, raiseSeconds, raiseWindow, weapon, wraithSeconds, zombieDamageScale,
} from '../../../src/sim/content';
import { rising } from '../../../src/sim/corpses';
import { worth } from '../../../src/sim/levels/undead';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, type PlayerInput } from '../../../src/sim/sim';
import { SOURCE } from '../../../src/sim/tally';
import { addUnit } from '../../../src/sim/units';

const IDLE: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const press = (buttons: number): PlayerInput => ({ mx: 0, my: 0, buttons });

/** A wave in which nothing spawns, far from everything solid */
function arena(): Sim {
  const s = new Sim(3, 1, { characters: ['necromancer'] }), p = s.players[0]!;
  for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  s.step([IDLE]); // the keys count as held right after the start of a wave
  return s;
}
const run = (s: Sim, ticks: number, input = IDLE) => { for (let i = 0; i < ticks; i++) s.step([input]); };
const zombie = (s: Sim, x: number, y: number) => { s.spawnZombie(Z_WALKER, x, y, 0); const i = s.zn - 1; s.zstun[i] = 1e9; return i; };
const kill = (s: Sim, i: number, owner = 0) => s.hurtZombie(i, 1e6, 0, 0, owner, false, false, 0);
const risen = (s: Sim) => s.units.filter((u) => UNITS[u.kind].source === 'raise');

describe('souls', () => {
  it('every death nearby gives one, up to the limit, whoever killed it', () => {
    const s = arena(), p = s.players[0]!;
    kill(s, zombie(s, p.x + 100, p.y));
    kill(s, zombie(s, p.x + 100, p.y), -1);
    expect(p.souls).toBe(2);
    kill(s, zombie(s, p.x + SOULS.range + 50, p.y));
    expect(p.souls).toBe(2);
    for (let n = 0; n < 10; n++) kill(s, zombie(s, p.x + 90, p.y));
    expect(p.souls).toBe(SOULS.max);
  });
});

/** Kills one of each of these types next to the player */
const fell = (s: Sim, types: number[], d = 60) => {
  const p = s.players[0]!;
  types.forEach((type, k) => {
    s.spawnZombie(type, p.x + Math.cos(k) * d, p.y + Math.sin(k) * d, 0);
    kill(s, s.zn - 1);
  });
  s.step([IDLE]);
  p.souls = 0;
};
const rise = Math.round(RAISE.rise * 60);

describe('raise dead', () => {
  it('brings back what died close by a moment ago, where it fell and as what it was', () => {
    const s = arena(), p = s.players[0]!;
    fell(s, [Z_WALKER, Z_RUNNER, Z_SPITTER, Z_BRUTE, Z_BOSS]);
    const graves = s.corpses.map((c) => [RISEN[c.type], c.x, c.y]);
    expect(rising(s, p).map((c) => c.type)).toEqual([Z_BOSS, Z_BRUTE, Z_WALKER, Z_SPITTER, Z_RUNNER]);
    s.step([press(BTN_ABILITY2)]);
    expect(risen(s).map((u) => u.kind).sort()).toEqual(graves.map(([kind]) => kind).sort());
    for (const u of risen(s)) expect(graves.some(([kind, x, y]) => kind === u.kind && Math.hypot(u.x - (x as number), u.y - (y as number)) < 1), u.kind).toBe(true);
    expect(s.corpses).toEqual([]);
    expect(p.abilityCd[1]).toBeGreaterThan(0);
  });
  it('they climb out before they move, fight and crumble', () => {
    const s = arena(), p = s.players[0]!;
    fell(s, [Z_WALKER]);
    const i = zombie(s, p.x + 250, p.y), hp = s.zhp[i]!;
    s.step([press(BTN_ABILITY2)]);
    const { x, y } = risen(s)[0]!;
    run(s, rise - 2);
    expect([risen(s)[0]!.x, risen(s)[0]!.y]).toEqual([x, y]);
    run(s, 180);
    expect(s.zhp[i]).toBeLessThan(hp);
    run(s, Math.ceil(raiseSeconds(3) * 60) - 170);
    expect(risen(s)).toEqual([]);
    expect(s.corpses.length).toBe(1); // the zombie it killed: nobody gets up twice
  });
  it('costs nothing when nothing died nearby, or too long ago', () => {
    const s = arena(), p = s.players[0]!, nothing = () => {
      p.souls = 3;
      s.step([IDLE]);
      s.events = [];
      s.step([press(BTN_ABILITY2)]);
      expect([s.units.length, p.abilityCd[1], p.souls, s.events.length]).toEqual([0, 0, 3, 0]);
    };
    nothing();
    fell(s, [Z_WALKER], raiseReach(3) + 30);
    nothing();
    fell(s, [Z_WALKER]);
    run(s, Math.ceil(raiseWindow(3) * 60));
    nothing();
  });
  it('grows with every level, and there are never more than it allows', () => {
    for (let tier = 1; tier <= MAX_ABILITY_TIER; tier++) {
      const s = arena(), p = s.players[0]!;
      p.abilities[1].tier = tier;
      for (let n = 0; n < 2; n++) {
        fell(s, Array<number>(20).fill(Z_WALKER));
        p.abilityCd[1] = 0;
        s.step([press(BTN_ABILITY2)]);
        expect(risen(s).length).toBe(raiseMost(tier));
        expect(risen(s)[0]!.life).toBeCloseTo(raiseSeconds(tier), 1);
        expect(risen(s)[0]!.max).toBeCloseTo(UNITS.risenWalker.hp * worth(tier) * abilityPower(tier) * zombieDamageScale(s.wave));
      }
      if (tier === 1) continue;
      for (const at of [raiseReach, raiseWindow, raiseMost, raiseSeconds]) expect(at(tier)).toBeGreaterThan(at(tier - 1));
    }
    // Four of them in one game still fit into a snapshot
    expect(4 * raiseMost(MAX_ABILITY_TIER)).toBeLessThan(255 / 2);
  });
  it('spends the souls, which make them stronger', () => {
    const s = arena(), p = s.players[0]!;
    fell(s, [Z_WALKER]);
    p.souls = 5;
    s.step([press(BTN_ABILITY2)]);
    expect(risen(s)[0]!.max).toBeCloseTo(UNITS.risenWalker.hp * worth(3) * (1 + 5 * SOULS.power) * zombieDamageScale(s.wave));
    expect(p.souls).toBe(0);
  });
  it('a spitter shoots from afar, a bloater bursts', () => {
    const s = arena(), p = s.players[0]!;
    fell(s, [Z_SPITTER]);
    const i = zombie(s, p.x + 260, p.y), hp = s.zhp[i]!;
    s.step([press(BTN_ABILITY2)]);
    run(s, rise + 60);
    expect(s.zhp[i]).toBeLessThan(hp);
    expect(Math.hypot(risen(s)[0]!.x - s.zx[i]!, risen(s)[0]!.y - s.zy[i]!)).toBeGreaterThan(80);
    const t = arena(), q = t.players[0]!;
    fell(t, [Z_BLOATER]);
    run(t, 60);
    const { hp: before } = q; // the living one hurt when it burst
    for (let k = 0; k < 3; k++) zombie(t, q.x + 200, q.y + k * 20);
    t.step([press(BTN_ABILITY2)]);
    t.events = [];
    run(t, rise + 180);
    expect(t.events.filter((e) => e.t === 'explosion')).toHaveLength(1);
    expect(t.zn).toBe(1); // only the one that keeps the wave going
    expect([risen(t).length, q.hp]).toEqual([0, before]);
  });
  it('zombies go for them', () => {
    const s = arena(), p = s.players[0]!;
    fell(s, [Z_BRUTE]);
    s.step([press(BTN_ABILITY2)]);
    const u = risen(s)[0]!;
    s.spawnZombie(Z_WALKER, u.x + 20, u.y, 0);
    run(s, 30);
    expect(u.hp).toBeLessThan(u.max);
    expect(p.hp).toBe(p.stats.maxHp);
  });
  it('the dead are only remembered for somebody who can raise them, and not for ever', () => {
    const s = arena();
    for (let n = 0; n < RAISE.remember + 20; n++) kill(s, zombie(s, 900, 700));
    expect(s.corpses.length).toBe(RAISE.remember);
    s.startWave();
    expect(s.corpses).toEqual([]);
    const other = new Sim(3, 1);
    kill(other, zombie(other, 900, 700));
    expect(other.corpses).toEqual([]);
  });
  it('saves keep the dead and the raised, older ones bring their skeletons', () => {
    const s = arena();
    fell(s, [Z_WALKER, Z_BRUTE]);
    s.step([press(BTN_ABILITY2)]);
    fell(s, [Z_RUNNER]);
    const saved = JSON.parse(JSON.stringify(saveSim(s)));
    expect(loadSim(saved)).toMatchObject({ units: s.units, corpses: s.corpses });
    delete saved.corpses;
    for (const u of saved.units) { u.kind = 'skeleton'; u.life = 5; delete u.state; }
    const old = loadSim(saved)!;
    expect([old.units.map((u) => u.kind), old.corpses]).toEqual([['risenWalker', 'risenWalker'], []]);
    old.step([IDLE]);
    expect(old.units).toHaveLength(2);
    run(old, 60 * 5);
    expect(old.units).toEqual([]);
  });
  it('clients see the raised, and learn which of the dead they could raise themselves', () => {
    const s = arena(), info = { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set<number>(), events: [] };
    fell(s, [Z_RUNNER, Z_BRUTE]);
    const look = (own: number[]) => decodeSnapshot(encodeSnapshot(new Writer(), s, { ...info, own: new Set(own) }));
    expect(look([]).corpses).toEqual([]);
    const seen = look([0]).corpses;
    expect(seen.map((c) => c.type)).toEqual([Z_BRUTE, Z_RUNNER]);
    // The prediction comes to the same result
    const client = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    client.replica = true;
    client.corpses = seen;
    client.predict(0, press(BTN_ABILITY2), false);
    expect([client.players[0]!.abilityCd[1] > 0, client.units.length]).toEqual([true, 0]);
    s.step([press(BTN_ABILITY2)]);
    const after = look([0]);
    expect(after.corpses).toEqual([]);
    expect(after.units.map((u) => [u.kind, u.state])).toEqual(risen(s).map((u) => [u.kind, u.state]));
  });
});

describe('the health of the raised', () => {
  /** One raised at this level with nobody around, already out of the ground */
  const one = (tier: number, type = Z_WALKER) => {
    const s = arena(), p = s.players[0]!;
    s.arrivals = [];
    for (const a of p.abilities) a.tier = tier;
    fell(s, [type]);
    run(s, 60); // whatever burst has burst
    s.step([press(BTN_ABILITY2)]);
    run(s, rise);
    const u = risen(s)[0]!;
    u.state! |= 128; // no second life from level IV on: this is about the first one
    return { s, p, u };
  };
  /** Seconds until it is gone */
  const lasts = (s: Sim, each: () => void = () => {}, input: () => PlayerInput = () => IDLE) => {
    let n = 0;
    for (; risen(s).length && n < 60 * 120; n++) { each(); s.step([input()]); }
    return n / 60;
  };
  it('stays full while climbing out, then runs down evenly in the time of the level', () => {
    for (let tier = 1; tier <= MAX_ABILITY_TIER; tier++) {
      const { s, u } = one(tier);
      expect(u.hp / u.max).toBeGreaterThan(0.98);
      run(s, Math.round(raiseSeconds(tier) * 30));
      expect(u.hp / u.max).toBeCloseTo(0.5, 1);
      expect(Math.abs(lasts(s) - raiseSeconds(tier) / 2)).toBeLessThan(0.1);
    }
  });
  it('hits come on top', () => {
    const { s, u } = one(3);
    u.hp -= u.max / 2;
    expect(Math.abs(lasts(s) - raiseSeconds(3) / 2)).toBeLessThan(0.1);
  });
  it('running down is no hit: no events, nothing in the statistics', () => {
    const { s, p } = one(3), before = JSON.stringify(p.round.by), taken = p.round.taken;
    s.events = [];
    lasts(s);
    expect(s.events.map((e) => e.t)).toEqual(['broken']);
    expect([JSON.stringify(p.round.by), p.round.taken]).toEqual([before, taken]);
  });
  it('a bloater still bursts at the end', () => {
    const { s } = one(3, Z_BLOATER);
    s.events = [];
    lasts(s);
    expect(s.events.filter((e) => e.t === 'explosion')).toHaveLength(1);
  });
  it('wraith walks buy time, but not for ever, however often they come', () => {
    for (const tier of [1, MAX_ABILITY_TIER]) for (const ready of [false, true]) {
      const { s, p, u } = one(tier);
      let down = false;
      // ready: without any cooldown. Pressing during the walk would end it.
      const time = lasts(s, () => { if (ready) p.abilityCd[0] = 0; }, () => (down = !down && p.form <= 0) ? press(BTN_ABILITY1) : IDLE);
      expect(time, `level ${tier}`).toBeGreaterThan(raiseSeconds(tier) + 0.5);
      expect(time, `level ${tier}`).toBeLessThan(raiseSeconds(tier) * (1 + WRAITH.most) + 0.1);
      expect(u.mended).toBeLessThanOrEqual(u.max * WRAITH.most + 1e-6);
    }
  });
  it('online clients get it, and the next wave begins without them', () => {
    const { s, u } = one(3);
    run(s, 180);
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: [], own: new Set() }));
    expect(snap.units[0]!.hp / snap.units[0]!.max).toBeCloseTo(u.hp / u.max, 1);
    s.startWave();
    expect(s.units).toEqual([]);
  });
});

describe('wraith walk', () => {
  it('nothing hurts, nothing attacks, and it runs out', () => {
    const s = arena(), p = s.players[0]!;
    fell(s, [Z_WALKER]);
    s.step([press(BTN_ABILITY1)]);
    expect(p.form).toBeCloseTo(wraithSeconds(3) - 1 / 60, 5);
    s.hurtPlayer(p, 50, p.x + 10, p.y);
    run(s, 20, press(BTN_PRIMARY | BTN_ABILITY2));
    expect([p.hp, s.bn, s.units.length]).toEqual([p.stats.maxHp, 0, 0]);
    run(s, Math.ceil(wraithSeconds(3) * 60));
    expect(p.form).toBe(0);
    s.hurtPlayer(p, 10, p.x + 10, p.y);
    expect(p.hp).toBeLessThan(p.stats.maxHp);
  });
  it('is faster, ends early on a second press and heals the raised nearby', () => {
    const s = arena(), p = s.players[0]!, u = addUnit(s, p, 'risenWalker', p.x, p.y + 30, 1)!;
    u.life = raiseSeconds(3);
    u.hp = u.max * 0.2;
    s.step([press(BTN_ABILITY1)]);
    const x = p.x;
    run(s, 30, { mx: 1, my: 0, buttons: 0 });
    expect(p.x - x).toBeGreaterThan(208 * 0.5 * (WRAITH.speed - 0.1));
    expect(u.hp).toBeGreaterThan(u.max * 0.2);
    s.step([press(BTN_ABILITY1)]);
    expect(p.form).toBe(0);
    expect(p.invuln).toBeLessThanOrEqual(0.25);
    expect(p.abilityCd[0]).toBeGreaterThan(0);
  });
  it('lasts longer with higher tiers', () => expect(wraithSeconds(3)).toBeGreaterThan(wraithSeconds(1)));
  it('the form of another utility is not a wraith', () => {
    const s = arena(), p = s.players[0]!;
    p.abilities[0] = { id: 'dash', tier: 1 }; // not bats: nobody attacks as those
    p.form = 1;
    run(s, 5, press(BTN_PRIMARY));
    expect(s.bn).toBeGreaterThan(0);
  });
});

describe('magic', () => {
  it('runs on mana that comes back', () => {
    for (const id of ['wand', 'skullstaff', 'soulstorm'] as const) expect(weapon(id).feed, id).toBe('mana');
    expect(WEAPONS.soulstorm.rarity).toBe(3);
  });
  /** A bolt that would just miss a zombie to the side of its way */
  const miss = (source: 'wand' | 'pistol') => {
    const s = arena(), p = s.players[0]!, i = zombie(s, p.x + 200, p.y + 45), hp = s.zhp[i]!;
    p.weapons[0] = { id: source, tier: 1 };
    s.step([press(BTN_PRIMARY)]);
    s.bn = 0;
    s.spawnBullet(p.x, p.y, 0, 520, 0.95, 5, 0, 0, 0, 0, false, false, source === 'wand' ? SOURCE.wand : SOURCE.pistol);
    run(s, 40);
    return hp - s.zhp[i]!;
  };
  it('turns towards zombies, other bullets fly straight', () => {
    expect(miss('wand')).toBeGreaterThan(0);
    expect(miss('pistol')).toBe(0);
  });
  it('flies the same way for a client and after loading', () => {
    const s = arena(), p = s.players[0]!;
    zombie(s, p.x + 150, p.y + 40);
    s.spawnBullet(p.x, p.y, 0, 430, 1, 1, 0, 0, 0, 0, false, false, SOURCE.soulstorm);
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    copy.replica = true;
    for (let n = 0; n < 12; n++) { s.step([IDLE]); copy.stepReplica(new Set()); }
    expect(s.by[0]).toBeGreaterThan(p.y + 2);
    expect(copy.by[0]).toBeCloseTo(s.by[0]!, 2);
  });
});
