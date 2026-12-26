import { describe, expect, it } from 'vitest';
import { PACK, WEAPONS, Z_WALKER, ZONES, abilityPower, packShare, reviveCooldown, reviveHealth, reviveSeconds, shockOf } from '../../../src/sim/content';
import { Bots } from '../../../src/sim/bot';
import { openLab } from '../../../src/sim/lab';
import { playScene } from '../../../src/sim/scenes';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { addUnit, walls } from '../../../src/sim/units';
import { BTN_ABILITY1, BTN_PRIMARY, BTN_SECONDARY, Sim, type PlayerInput } from '../../../src/sim/sim';

const IDLE: PlayerInput = { mx: 0, my: 0, buttons: 0 }, HOLD: PlayerInput = { mx: 0, my: 0, buttons: BTN_SECONDARY };
/** A medic and a friend who is down right next to them, in a wave in which nothing spawns */
function arena(tier = 3): Sim {
  const s = new Sim(3, 2, { characters: ['medic', 'tank'] }), [p, o] = s.players as [Sim['players'][0], Sim['players'][0]];
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  s.map.solid.fill(0);
  p.weapons[1].tier = Math.min(4, tier);
  p.abilities[0].tier = tier;
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  o.x = o.px = 930; o.y = o.py = 700; o.alive = false; o.hp = 0;
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  s.step([IDLE, IDLE]);
  return s;
}
const run = (s: Sim, seconds: number, input = IDLE) => { for (let i = 0; i < Math.round(seconds * 60); i++) s.step([input, IDLE]); };
const zombie = (s: Sim, x: number, y = 700) => { s.spawnZombie(Z_WALKER, x, y, 0); const i = s.zn - 1; s.zrise[i] = 0; s.zstun[i] = 1e9; s.zhp[i] = 1e6; return i; };
const events = (s: Sim, t: string) => s.events.filter((e) => e.t === t).length;

describe('reviving', () => {
  it('takes its time standing still, then the friend is back in the wave', () => {
    const s = arena(), [p, o] = s.players;
    run(s, reviveSeconds(3) - 0.1, { mx: 1, my: 0, buttons: BTN_SECONDARY | BTN_PRIMARY });
    expect([o!.alive, p!.x, s.bn, p!.ammo[0]]).toEqual([false, 900, 0, 12]);
    run(s, 0.2, HOLD);
    expect([o!.alive, s.phase, p!.mend]).toEqual([true, 'wave', 0]);
    expect(o!.hp / o!.stats.maxHp).toBeCloseTo(reviveHealth(3), 2);
    expect([p!.mendCd > 5, p!.weaponCd[1] <= 0]).toEqual([true, true]);
    expect([events(s, 'revived'), p!.round.revived]).toEqual([1, 1]);
  });
  it('gets faster and stronger with every level', () => {
    for (let n = 2; n <= 4; n++) {
      expect(reviveCooldown(n, 0)).toBeLessThan(reviveCooldown(n - 1, 0));
      expect(reviveSeconds(n)).toBeLessThan(reviveSeconds(n - 1));
      expect(reviveHealth(n)).toBeGreaterThan(reviveHealth(n - 1));
    }
    expect(reviveSeconds(1)).toBeLessThan(4);
    expect(reviveHealth(1)).toBeLessThanOrEqual(0.2);
  });
  it('letting go starts all over', () => {
    const s = arena(), [p, o] = s.players;
    run(s, reviveSeconds(3) - 0.5, HOLD);
    run(s, 0.1);
    expect(p!.mend).toBe(0);
    run(s, 1, HOLD);
    expect(o!.alive).toBe(false);
  });
  it('goes on while being bitten, and no bite pushes the medic away', () => {
    const s = arena(), [p, o] = s.players;
    p!.hp = p!.stats.maxHp = 1000;
    for (const x of [870, 880, 890]) s.zstun[zombie(s, x)] = 0;
    run(s, reviveSeconds(3) - 0.1, HOLD);
    expect([events(s, 'hurt') > 2, p!.hp < 1000, p!.x, p!.y]).toEqual([true, true, 900, 700]);
    run(s, 0.2, HOLD);
    expect(o!.alive).toBe(true);
  });
  it('ends when the medic goes down or the friend leaves', () => {
    for (const end of [(s: Sim) => s.hurtPlayer(s.players[0]!, 1e4, 0, 0), (s: Sim) => { s.players[1]!.gone = true; }]) {
      const s = arena();
      run(s, 1, HOLD);
      expect(s.players[0]!.mend).toBeGreaterThan(0.9);
      end(s);
      run(s, 0.1, HOLD);
      expect([s.players[0]!.mend, s.players[1]!.alive]).toEqual([0, false]);
    }
  });
  it('and the shock recharge separately', () => {
    const s = arena(), [p, o] = s.players;
    p!.weaponCd[1] = WEAPONS.defib.cooldown;
    run(s, reviveSeconds(3) + 0.1, HOLD);
    expect(o!.alive, 'after a shock').toBe(true);
    // The next friend has to wait, so the key gives a shock meanwhile
    Object.assign(o!, { alive: false, hp: 0 });
    p!.weaponCd[1] = 0;
    run(s, 0.1);
    run(s, 1 / 60, HOLD);
    expect([p!.mend, p!.weaponCd[1] > 4, events(s, 'tool')]).toEqual([0, true, 1]);
    // Holding on is enough, it begins as soon as it can
    run(s, reviveCooldown(3, 0) + reviveSeconds(3), HOLD);
    expect(o!.alive).toBe(true);
    s.startWave();
    expect(p!.mendCd).toBe(0);
  });
  it('is never replaced by the shock when it is ready', () => {
    const s = arena(), near = zombie(s, 960);
    run(s, 1, HOLD);
    expect([s.zhp[near], s.players[0]!.weaponCd[1] <= 0]).toEqual([1e6, true]);
  });
  it('old saves load without its cooldown', () => {
    const data = JSON.parse(JSON.stringify(saveSim(arena())));
    delete data.players[0].mendCd;
    expect(loadSim(data)!.players[0]!.mendCd).toBe(0);
  });
  it('is not for opponents or for those who have left', () => {
    for (const change of [{ team: 1 }, { gone: true }]) {
      const s = arena();
      Object.assign(s.players[1]!, change);
      run(s, 0.1, HOLD);
      expect(s.players[0]!.mend).toBe(0);
    }
  });
  it('reaches the clients: progress, the pack on the ground and what happened', () => {
    const s = arena();
    run(s, 1, { ...HOLD, buttons: BTN_ABILITY1 | BTN_SECONDARY });
    s.players[0]!.mendCd = 3.5;
    s.events = [{ t: 'bolt', x: 900, y: 700, tx: 960, ty: 710, n: 2 }, { t: 'revived', player: 1 }, { t: 'healed', player: 1, hp: 30 }];
    const got = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, area: { l: 0, r: 4000, t: 0, b: 4000 }, bots: new Set(), events: s.events, own: new Set() }));
    expect(got.players[0]!.mend).toBeCloseTo(s.players[0]!.mend, 4);
    expect(got.players[0]!.mendCd).toBe(3.5);
    expect(got.zones.map((z) => z.kind)).toEqual(['medpack']);
    expect(got.events).toEqual(s.events);
  });
  it('goes on after loading, and a client never revives by itself', () => {
    const s = arena();
    run(s, 2, HOLD);
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    expect(copy.players[0]!.mend).toBe(s.players[0]!.mend);
    copy.replica = true;
    for (let i = 0; i < 600; i++) copy.predict(0, HOLD, false);
    expect(copy.players[1]!.alive).toBe(false);
  });
});

describe('the shock', () => {
  /** With nobody down. Everybody stands still and has a lot of health. */
  function crowd(tier: number, places: [number, number][]): { s: Sim; ids: number[] } {
    const s = arena(tier);
    Object.assign(s.players[1]!, { alive: true, hp: 100, x: 300, px: 300 });
    const ids = places.map(([x, y]) => zombie(s, x, y));
    for (const i of ids) s.zstun[i] = 0;
    return { s, ids };
  }
  const shock = (s: Sim) => { run(s, 1 / 60, HOLD); return s.events.flatMap((e) => (e.t === 'bolt' ? [e] : [])); };
  const struck = (s: Sim, ids: number[]) => ids.map((i) => s.zhp[i]! < 1e6);

  it('hits whoever is in front, then jumps on and stuns everybody it hits', () => {
    const { s, ids } = crowd(3, [[1040, 700], [1120, 730], [1200, 700], [1500, 700], [860, 700]]);
    const bolts = shock(s);
    expect(struck(s, ids)).toEqual([true, true, true, false, true]);
    expect(ids.slice(0, 3).every((i) => s.zstun[i]! > shockOf(3).stun - 0.05)).toBe(true);
    expect(bolts[0]).toMatchObject({ x: 900, y: 700, n: 0 });
    expect(bolts[0]!.tx).toBeCloseTo(1040, -1);
    expect(bolts.map((e) => e.n)).toEqual([0, 1, 2, 3]);
  });
  it('goes to the closest one around with nobody in front', () => {
    const { s, ids } = crowd(3, [[780, 700], [900, 860]]);
    expect(shock(s)[0]!.tx).toBeCloseTo(780, -1);
    expect(struck(s, ids)[0]).toBe(true);
  });
  it('hits more, harder and stuns longer with every level', () => {
    const at = (tier: number) => {
      const { s, ids } = crowd(tier, Array.from({ length: 30 }, (_, n) => [960 + (n % 6) * 32, 620 + Math.floor(n / 6) * 32]));
      const n = shock(s).length;
      return { n, damage: 1e6 - Math.min(...ids.map((i) => s.zhp[i]!)), stun: Math.max(...ids.map((i) => s.zstun[i]!)) };
    };
    const all = [1, 2, 3, 4].map(at);
    expect(all.map((a) => a.n)).toEqual([1, 2, 3, 4].map((n) => shockOf(n).targets));
    for (let n = 1; n < 4; n++) for (const k of ['n', 'damage', 'stun'] as const) expect(all[n]![k], `${k} ${n + 1}`).toBeGreaterThan(all[n - 1]![k]);
  });
  it('at tier I a shock and one shot are enough for walkers of the first wave', () => {
    const { s, ids } = crowd(1, [[950, 700], [980, 700], [1010, 700]]), shot = WEAPONS.pistol.damage;
    for (const i of ids) s.zhp[i] = 22;
    shock(s);
    for (const i of ids) expect(s.zhp[i]! - shot).toBeLessThanOrEqual(0);
  });
  it('is ready again soon, and a press during the wait does nothing', () => {
    const { s, ids } = crowd(1, [[960, 700]]);
    s.zstun[ids[0]!] = 1e9;
    for (let n = 0; n < 5; n++) { run(s, 0.1, HOLD); run(s, 0.1); }
    expect(events(s, 'tool')).toBe(1);
    run(s, WEAPONS.defib.cooldown);
    run(s, 0.1, HOLD);
    expect(events(s, 'tool')).toBe(2);
  });
  it('comes on top of shooting, the pistol stays in the hand', () => {
    const { s } = crowd(1, [[960, 700]]), p = s.players[0]!;
    run(s, 0.1, { ...IDLE, buttons: BTN_PRIMARY });
    run(s, 0.4, { ...IDLE, buttons: BTN_PRIMARY | BTN_SECONDARY });
    expect([p.active, events(s, 'tool'), events(s, 'shot') > 1]).toEqual([0, 1, true]);
  });
  it('does not go through walls that were built', () => {
    const { s, ids } = crowd(3, [[1000, 700], [1000, 740]]);
    for (const y of [580, 620, 660, 700, 740, 780, 820]) addUnit(s, s.players[1]!, 'wall', 950, y, 1);
    s.map.setBlocked(walls(s.units));
    expect(s.map.walled(900, 700, 1000, 700)).toBe(true);
    expect([shock(s).length, ...struck(s, ids)]).toEqual([0, false, false]);
  });
  it('hurts friends only with friendly fire, opponents always', () => {
    for (const [change, friendlyFire, hurt] of [[{}, false, false], [{}, true, true], [{ team: 1 }, false, true]] as const) {
      const { s } = crowd(3, []), o = s.players[1]!;
      s.friendlyFire = friendlyFire;
      Object.assign(o, { x: 960, px: 960, invuln: 0, hp: 100 }, change);
      shock(s);
      expect(o.hp < 99).toBe(hurt);
    }
  });
  it('a client waits for the server to say who was hit', () => {
    const { s, ids } = crowd(3, [[960, 700]]);
    s.replica = true;
    s.predict(0, HOLD, false);
    expect([s.players[0]!.weaponCd[1] > 0, events(s, 'bolt'), ...struck(s, ids)]).toEqual([true, 0, false]);
  });
});

describe('first aid', () => {
  it('heals the first hurt friend who steps on it, others leave it', () => {
    const s = arena(), [p, o] = s.players;
    Object.assign(o!, { alive: true, hp: o!.stats.maxHp, x: 960, px: 960 });
    run(s, 1 / 60, { ...IDLE, buttons: BTN_ABILITY1 });
    expect(s.zones).toMatchObject([{ kind: 'medpack', x: 900 + PACK.throw }]);
    run(s, 0.5);
    expect(s.zones).toHaveLength(1);
    o!.hp = 50;
    run(s, 1 / 60);
    expect(o!.hp).toBeGreaterThanOrEqual(50 + ZONES.medpack.heals * packShare(3));
    expect([s.zones.length, p!.hp]).toEqual([0, p!.stats.maxHp]);
  });
  it('gives the medic half, and little at first', () => {
    const got = (tier: number) => {
      const s = arena(tier), p = s.players[0]!;
      p.hp = 20; p.stats.regen = 0;
      run(s, 1 / 60, { ...IDLE, buttons: BTN_ABILITY1 });
      p.x = 960;
      // From level II on it is thrown, and to nobody else than the medic here
      run(s, 0.25);
      return p.hp - 20;
    };
    for (const tier of [1, 3, 4]) expect(got(tier)).toBeCloseTo(ZONES.medpack.heals * abilityPower(tier) * packShare(tier) * PACK.self, 1);
  });
  it('friends close by slowly heal', () => {
    const s = arena(), o = s.players[1]!;
    Object.assign(o, { alive: true, hp: 50 });
    run(s, 2);
    expect(o.hp).toBeGreaterThan(51.5);
    o.x = 1300; o.hp = 50;
    run(s, 2);
    expect(o.hp).toBeLessThan(50.5);
  });
});

describe('computer players', () => {
  it('walk over to a fallen friend and bring them back', () => {
    const s = arena(), [p, o] = s.players;
    p!.cpu = 'hard';
    p!.x = p!.px = 600;
    s.zx[0] = 2000; s.zy[0] = 200;
    const bots = new Bots(4);
    for (let t = 0; t < 60 * 25 && !o!.alive; t++) s.step(bots.drive(s, [IDLE, IDLE]));
    expect(o!.alive).toBe(true);
  });
  it('get to a friend between zombies, however much room they like to keep', () => {
    let saved = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = arena(), [p, o] = s.players;
      p!.cpu = 'hard';
      p!.x = p!.px = 600;
      for (const a of [1, 3, 5]) zombie(s, o!.x + Math.cos((a * Math.PI) / 3) * 100, o!.y + Math.sin((a * Math.PI) / 3) * 100);
      const bots = new Bots(seed);
      for (let t = 0; t < 60 * 15 && !o!.alive; t++) s.step(bots.drive(s, [IDLE, IDLE]));
      if (o!.alive) saved++;
    }
    expect(saved).toBeGreaterThan(5);
  });
  it('shock a group, but revive first when somebody lies next to them', () => {
    for (const down of [false, true]) {
      const s = arena(), [p, o] = s.players;
      p!.cpu = 'hard';
      if (!down) Object.assign(o!, { alive: true, hp: 100, x: 300, px: 300 });
      for (const y of [640, 680, 720, 760]) s.zstun[zombie(s, 1010, y)] = 1e9;
      const bots = new Bots(3), done = () => (p!.mend > 0 ? 'revive' : events(s, 'tool') ? 'shock' : '');
      for (let t = 0; t < 180 && !done(); t++) s.step(bots.drive(s, [IDLE, IDLE]));
      expect(done()).toBe(down ? 'revive' : 'shock');
    }
  });
  it('the rescue scene of the lab has somebody to revive', () => {
    const s = new Sim(1, 1, { characters: ['medic'] });
    openLab(s);
    playScene(s, 0, 'rescue');
    const o = s.players.find((q) => q.cpu)!;
    expect([o.alive, o.team]).toEqual([false, 0]);
    for (let i = 0; i < 300; i++) s.step([IDLE]);
    expect(o.alive).toBe(false);
    playScene(s, 0, 'rescue');
    expect(s.players.filter((q) => !q.gone)).toHaveLength(2);
    playScene(s, 0, 'crowd');
    expect(s.players.filter((q) => !q.gone)).toHaveLength(1);
  });
});
