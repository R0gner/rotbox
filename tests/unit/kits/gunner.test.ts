import { describe, expect, it } from 'vitest';
import { decodeSnapshot, encodeSnapshot, Writer } from '../../../src/net/protocol';
import { botInput } from '../../../src/sim/bot';
import { AKIMBO, ARENA, CHARACTERS, MAX_ABILITY_TIER, STORM, Z_BRUTE, abilityPower, weapon, type AbilityId, type CharacterId } from '../../../src/sim/content';
import { CRESCENDO } from '../../../src/sim/levels/guns';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, Sim, TICK, reloadOf, type Player, type PlayerInput } from '../../../src/sim/sim';

const BOTH = BTN_PRIMARY | BTN_SECONDARY;
const press = (buttons: number, mx = 0): PlayerInput => ({ mx, my: 0, buttons });
function arena(char: CharacterId = 'gunner'): Sim {
  const s = new Sim(3, 1, { characters: [char] }), p = s.players[0]!;
  for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.startWave();
  s.toSpawn = 0;
  s.map.solid.fill(0);
  s.barrels = [];
  s.arrivals = [];
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  run(s, 1); // release the buttons held at the start of the wave
  return s;
}
function run(s: Sim, n: number, input = press(0)): void {
  for (let t = 0; t < n; t++) s.step([input]);
}
const me = (s: Sim): Player => s.players[0]!;
const shots = (s: Sim) => s.events.flatMap((e) => (e.t === 'shot' ? [e] : []));
const fired = (s: Sim, id: string) => shots(s).filter((e) => e.weapon === id).length;

describe('two guns at once', () => {
  it('only the gunner has it', () => {
    const s = arena('survivor');
    me(s).weapons = [{ id: 'smg', tier: 1 }, { id: 'pistol', tier: 1 }];
    s.fillWeapons(me(s));
    run(s, 30, press(BOTH));
    expect(new Set(shots(s).map((e) => e.weapon)).size).toBe(1);
  });

  it('both buttons fire both, each at its own rate and from its own hand', () => {
    const s = arena(), p = me(s);
    run(s, 60, press(BOTH));
    expect(fired(s, 'smg')).toBeGreaterThan(9);
    expect(fired(s, 'pistol')).toBeGreaterThanOrEqual(4);
    expect(p.ammo).toEqual([30 - fired(s, 'smg'), 12 - fired(s, 'pistol')]);
    const side = (id: string) => shots(s).find((e) => e.weapon === id)!.y - p.y;
    expect([side('smg'), side('pistol')]).toEqual([AKIMBO.hand, -AKIMBO.hand]);
  });

  it('one button fires only that one', () => {
    for (const [button, id, ammo] of [[BTN_PRIMARY, 'smg', 1], [BTN_SECONDARY, 'pistol', 0]] as const) {
      const s = arena(), p = me(s);
      run(s, 40, press(button));
      expect(new Set(shots(s).map((e) => e.weapon))).toEqual(new Set([id]));
      expect(p.ammo[ammo]).toBe(ammo ? 12 : 30);
    }
  });

  it('one reloads while the other goes on firing', () => {
    const s = arena(), p = me(s);
    p.ammo[1] = 1;
    run(s, 2, press(BOTH));
    expect([p.ammo[1], reloadOf(p, 1) > 0, reloadOf(p, 0)]).toEqual([0, true, 0]);
    s.events = [];
    run(s, 40, press(BOTH));
    expect([fired(s, 'pistol'), fired(s, 'smg') > 5]).toEqual([0, true]);
    run(s, Math.ceil(weapon('pistol').reload! / TICK), press(BOTH));
    expect(fired(s, 'pistol')).toBeGreaterThan(0);
  });

  it('both reload together, each as long as its gun takes', () => {
    const s = arena(), p = me(s);
    p.ammo = [3, 3];
    run(s, 1, press(BTN_RELOAD));
    expect([p.reload, p.reload2]).toEqual([weapon('smg').reload, weapon('pistol').reload]);
    run(s, Math.round(weapon('pistol').reload! / TICK));
    expect([p.ammo[1], p.ammo[0], p.reload > 0]).toEqual([12, 3, true]);
    run(s, 40);
    expect(p.ammo).toEqual([30, 12]);
  });

  it('pulling one trigger only cancels the reload of that gun', () => {
    const s = arena(), p = me(s);
    p.ammo = [3, 3];
    run(s, 1, press(BTN_RELOAD));
    run(s, 1);
    run(s, 1, press(BTN_PRIMARY));
    expect([p.reload, p.reload2 > 0]).toEqual([0, true]);
  });

  it('slows down and spreads more than one', () => {
    const walk = (buttons: number) => {
      const s = arena(), p = me(s);
      run(s, 30, press(buttons, 1));
      return p.x - 900;
    };
    expect(walk(BOTH)).toBeLessThan(walk(BTN_PRIMARY) - 5);
    const spread = (buttons: number) => {
      const s = arena();
      let widest = 0;
      for (let t = 0; t < 200; t++) {
        run(s, 1, press(buttons));
        for (const e of shots(s)) if (e.weapon === 'smg') widest = Math.max(widest, Math.abs(e.a));
      }
      return widest;
    };
    // The event carries the aim, the bullets the scatter
    const scatter = (buttons: number) => {
      const s = arena();
      let widest = 0;
      for (let t = 0; t < 100; t++) {
        run(s, 1, press(buttons));
        for (let i = 0; i < s.bn; i++) widest = Math.max(widest, Math.abs(Math.atan2(s.bvy[i]!, s.bvx[i]!)));
      }
      return widest;
    };
    expect(spread(BOTH)).toBe(0);
    expect(scatter(BOTH)).toBeGreaterThan(weapon('smg').spread!);
    expect(scatter(BTN_PRIMARY)).toBeLessThanOrEqual(weapon('smg').spread! + 1e-6);
  });

  it('a kill puts rounds into the emptier gun', () => {
    const s = arena(), p = me(s);
    p.stats.refund = 100;
    p.ammo = [30, 2];
    s.spawnZombie(0, p.x + 300, p.y + 300, 0);
    s.hurtZombie(s.zn - 1, 1e9, 0, 0, 0, false, false, 0);
    expect(p.ammo).toEqual([30, 3]);
  });

  it('bullet time loads both at once and ends their reloads', () => {
    const s = arena(), p = me(s);
    expect(CHARACTERS.gunner.abilities[0]).toBe('bullettime');
    p.ammo = [0, 3]; p.reload = 1;
    run(s, 1, press(BTN_ABILITY1));
    expect([p.ammo, p.reload, p.slowmo > 2]).toEqual([[30, 12], 0, true]);
  });
});

describe('bullet storm', () => {
  const storm = (char: CharacterId = 'gunner', tier = 3) => {
    const s = arena(char), p = me(s);
    p.abilities[1] = { id: 'storm' satisfies AbilityId, tier };
    run(s, 1, press(BTN_ABILITY2));
    return s;
  };

  it('is what the gunner starts with', () => {
    expect(CHARACTERS.gunner.abilities[1]).toBe('storm');
  });

  it('fires all around with both guns and no ammunition, standing firm', () => {
    const s = storm(), p = me(s), x = p.x;
    const angles = new Set<number>();
    for (let t = 0; t < 90; t++) {
      run(s, 1, press(0, 1));
      for (const e of shots(s)) angles.add(Math.floor((e.a / (Math.PI * 2)) * 8) & 7);
    }
    expect(angles.size).toBe(8);
    expect([fired(s, 'smg') > 20, fired(s, 'pistol') > 5, p.ammo, p.x]).toEqual([true, true, [30, 12], x]);
  });

  it('lets a quarter of the damage through and ends, longer with upgrades', () => {
    const s = storm(), p = me(s), hp = p.hp;
    p.invuln = 0;
    s.hurtPlayer(p, 20, 0, 0);
    expect(hp - p.hp).toBeCloseTo(20 * STORM.damage);
    run(s, Math.ceil(STORM.seconds / TICK) + 2, press(0, 1));
    expect([p.storm, p.x > 900]).toEqual([0, true]);
    expect(me(storm('gunner', 5)).storm).toBeGreaterThan(STORM.seconds + 1);
  });

  it('does more than shooting already at the first level, and grows with every level', () => {
    const { power, rate } = STORM;
    expect(power).toHaveLength(MAX_ABILITY_TIER);
    power.forEach((x, i) => expect(x, `level ${i + 1}`).toBeGreaterThan(power[i - 1] ?? 0));
    expect(power[0]! / rate).toBeGreaterThan(1.5);
  });

  it('stays out of the arena with that: there it hurts and protects as before', () => {
    // From level III on a round is worth less there, because it fires faster and faster.
    // Damage of one bullet of the pistol, whose own level is the same in both
    const bullet = (arena: boolean, tier: number) => {
      const s = storm('gunner', tier), p = me(s);
      if (arena) s.arena = { rounds: 3, wins: [0], winner: -1, t: 0, x: p.x, y: p.y, hits: [null] };
      p.invuln = 0;
      const n = s.bn, taken = s.hurtPlayer(p, 20, 0, 0);
      p.weaponCd = [0, 0];
      p.stats.crit = 0;
      run(s, 1);
      expect(s.bn).toBeGreaterThan(n);
      return { damage: s.bdmg[s.bn - 1]!, taken };
    };
    for (const tier of [1, 3, 5]) {
      const waves = bullet(false, tier), arena = bullet(true, tier);
      expect(arena.damage / waves.damage).toBeCloseTo((abilityPower(tier) * ARENA.storm.power * (tier > 2 ? CRESCENDO.duel : 1)) / STORM.power[tier - 1]!);
      expect([waves.taken, arena.taken]).toEqual([expect.closeTo(20 * STORM.damage), expect.closeTo(20 * ARENA.storm.damage)]);
    }
  });

  it('also works for somebody with one gun or none', () => {
    for (const char of ['survivor', 'knight'] as const) {
      const s = storm(char);
      s.spawnZombie(Z_BRUTE, me(s).x + 90, me(s).y, 0);
      s.zstun[s.zn - 1] = 1e9;
      const before = s.zhp[s.zn - 1]!;
      run(s, 120);
      expect(s.zhp[s.zn - 1]!, char).toBeLessThan(before);
    }
  });
});

describe('the rest of the game knows about it', () => {
  it('saves and sends the second reload and the storm', () => {
    const s = arena(), p = me(s);
    p.ammo = [3, 3];
    run(s, 1, press(BTN_RELOAD));
    p.storm = 1.5; p.slowmo = -1.25;
    const b = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    expect([b.players[0]!.reload2, b.players[0]!.storm, b.players[0]!.slowmo]).toEqual([p.reload2, 1.5, -1.25]);
    const info = { frame: 1, ack: 0, shopLeft: 0, bots: new Set<number>(), own: new Set<number>(), events: [], area: { l: 0, r: 9e3, t: 0, b: 9e3 } };
    const f = decodeSnapshot(encodeSnapshot(new Writer(), s, info)).players[0]!;
    expect(f.reload2).toBeCloseTo(p.reload2, 5);
    expect([f.storm, f.slowmo]).toEqual([1.5, -1.25]);
    const old = JSON.parse(JSON.stringify(saveSim(s)));
    delete old.players[0].reload2;
    delete old.players[0].storm;
    delete old.players[0].slowmo;
    expect(loadSim(old)!.players[0]).toMatchObject({ reload2: 0, storm: 0, slowmo: 0 });
  });

  it('the prediction fires, reloads and storms like the server', () => {
    const s = arena(), b = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    b.replica = true;
    me(b).buttons = me(s).buttons;
    for (let t = 0; t < 600; t++) {
      // Both triggers, one let go now and then, a reload, bullet time as often as it can be, and a storm
      const buttons = (t % 90 < 70 ? BTN_PRIMARY : 0) | (t % 40 < 30 ? BTN_SECONDARY : 0) | (t === 200 ? BTN_RELOAD : 0) | (t % 50 === 10 ? BTN_ABILITY1 : 0) | (t === 320 ? BTN_ABILITY2 : 0);
      s.step([press(buttons, 1)]);
      b.predict(0, press(buttons, 1), false);
      const of = (p: Player) => [p.x, p.y, p.ammo, p.reload, p.reload2, p.storm, p.slowmo, p.abilityCd, p.weaponCd];
      expect(of(me(b)), String(t)).toEqual(of(me(s)));
    }
  });

  it('the computer player fires both guns and keeps them loaded', () => {
    const s = arena(), p = me(s);
    s.spawnZombie(Z_BRUTE, p.x + 200, p.y, 0);
    expect(botInput(s, 0).buttons & BOTH).toBe(BOTH);
    const calm = arena();
    me(calm).ammo = [5, 3];
    for (let t = 0; t < 300; t++) calm.step([botInput(calm, 0)]);
    expect(me(calm).ammo).toEqual([30, 12]);
  });
});
