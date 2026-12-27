import { describe, expect, it } from 'vitest';
import { ADRENALINE, ARENA, MAX_ABILITY_TIER, Z_WALKER, abilityCooldown, lifelineHealth, rushPace, rushRadius, rushRate, rushSeconds, type CharacterId } from '../../../src/sim/content';
import { Bots } from '../../../src/sim/bot';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { BTN_ABILITY2, BTN_PRIMARY, Sim, TICK, abilityWait, type Player, type PlayerInput } from '../../../src/sim/sim';

const IDLE: PlayerInput = { mx: 0, my: 0, buttons: 0 }, PRESS: PlayerInput = { ...IDLE, buttons: BTN_ABILITY2 };
const LEVELS = [1, 2, 3, 4, 5];
/** Players in a row, 60 apart, in a wave in which nothing spawns */
function team(tier: number, characters: CharacterId[] = ['medic', 'tank'], mode: 'waves' | 'arena' = 'waves'): Sim {
  const s = new Sim(3, characters.length, { characters, mode });
  if (mode === 'waves') { s.startWave(); s.toSpawn = 0; }
  s.barrels = [];
  s.map.solid.fill(0);
  s.players.forEach((p, i) => { Object.assign(p, { x: 900 + i * 60, px: 900 + i * 60, y: 700, py: 700, face: 0, invuln: 0 }); p.stats.dodge = p.stats.regen = 0; p.abilities[1].tier = tier; });
  if (mode === 'waves') { s.spawnZombie(0, 1e5, 1e5, 0); s.zstun[0] = 1e9; }
  s.step([]);
  s.events = [];
  return s;
}
const run = (s: Sim, seconds: number, ...inputs: PlayerInput[]) => { for (let i = 0; i < Math.round(seconds / TICK); i++) s.step(inputs); };
const kill = (s: Sim, p: Player) => { p.invuln = 0; s.hurtPlayer(p, 1e4, p.x + 10, p.y); };
const count = (s: Sim, t: string) => s.events.filter((e) => e.t === t).length;

describe('adrenaline', () => {
  it('reaches the medic and living friends close by, nobody else', () => {
    const s = team(3, ['medic', 'tank', 'ninja', 'pyro']), [p, near, far, down] = s.players;
    far!.x = far!.px = p!.x + rushRadius(3) + 5;
    Object.assign(down!, { alive: false, hp: 0 });
    run(s, TICK, PRESS);
    expect(s.players.map((o) => o.rush > 0)).toEqual([true, true, false, false]);
    expect(s.events.filter((e) => e.t === 'surge')).toEqual([{ t: 'surge', player: near!.id, by: 0 }]);
  });
  it('gets better in everything with every level, and starts feeble', () => {
    const at = (rushTier: number) => [rushSeconds(rushTier), rushRadius(rushTier), rushPace({ rush: 1, rushTier }), rushRate({ rush: 1, rushTier }), -abilityCooldown('adrenaline', rushTier, 0)];
    for (const n of LEVELS.slice(1)) at(n).forEach((v, i) => expect(v, `${i} at ${n}`).toBeGreaterThan(at(n - 1)[i]!));
    expect(rushSeconds(1)).toBeLessThan(rushSeconds(5) / 2);
    expect(LEVELS.map((n) => lifelineHealth(n) > 0)).toEqual([false, false, false, true, true]);
  });
  it('walks, shoots and reloads faster as long as it lasts', () => {
    const went = (rush: boolean) => {
      const s = team(3), o = s.players[1]!;
      if (rush) run(s, TICK, PRESS);
      const start = o.x;
      run(s, 1, IDLE, { ...IDLE, mx: 1 });
      return o.x - start;
    };
    expect(went(true) / went(false)).toBeCloseTo(rushPace({ rush: 1, rushTier: 3 }), 2);
    const shots = (rush: boolean) => {
      const s = team(3), p = s.players[0]!;
      if (rush) run(s, TICK, PRESS);
      p.stats.endless = 1;
      s.events = [];
      run(s, 4, { ...IDLE, buttons: BTN_PRIMARY });
      return count(s, 'shot');
    };
    expect(shots(true) / shots(false)).toBeCloseTo(rushRate({ rush: 1, rushTier: 3 }), 1);
    const loading = (rush: boolean) => {
      const s = team(3), p = s.players[0]!;
      if (rush) run(s, TICK, PRESS);
      p.ammo[0] = 0;
      let n = 0;
      for (; p.ammo[0] === 0 && n < 300; n++) s.step([]);
      return n;
    };
    expect(loading(false) / loading(true)).toBeCloseTo(rushRate({ rush: 1, rushTier: 3 }), 1);
  });
  it('lasts exactly as long as it says, then nobody can have it again for a while', () => {
    const s = team(5, ['medic', 'medic']), [p, q] = s.players;
    run(s, TICK, PRESS);
    let on = 1;
    for (; q!.rush > 0 && on < 1000; on++) s.step([]);
    expect(on * TICK).toBeCloseTo(rushSeconds(5), 1);
    expect([p!.lifeline, q!.lifeline]).toEqual([0, 0]);
    // The other medic has not used theirs, but it has to wait as well
    expect(abilityWait(q!, 1)).toBeCloseTo(ADRENALINE.rest, 1);
    run(s, 1, IDLE, PRESS);
    expect([q!.rush < 0, q!.abilityCd[1]]).toEqual([true, 0]);
    run(s, ADRENALINE.rest, IDLE);
    run(s, TICK, IDLE, PRESS);
    expect([p!.rush > 0, q!.rush > 0]).toEqual([true, true]);
  });
  it('is never always on, however many medics there are and however fast they recharge', () => {
    const s = team(5, ['medic', 'medic', 'medic', 'medic']);
    let on = 0;
    for (let i = 0; i < 60 * 300; i++) {
      for (const p of s.players) p.abilityCd = [0, 0];
      s.step(s.players.map(() => (i % 2 ? PRESS : IDLE)));
      if (s.players[0]!.rush > 0) on++;
    }
    expect(on / 18000).toBeLessThan(0.5);
  });
  it('does not get stronger or longer from a second medic', () => {
    const s = team(3, ['medic', 'medic', 'tank']), o = s.players[2]!;
    run(s, TICK, PRESS);
    const rate = rushRate(o);
    run(s, 1);
    const left = o.rush;
    s.players[1]!.rush = 0;
    run(s, TICK, IDLE, PRESS);
    expect([rushRate(o), o.rush < left]).toEqual([rate, true]);
  });
  it('from level IV on it blocks one killing blow for each', () => {
    for (const tier of LEVELS) {
      const s = team(tier), blocks = lifelineHealth(tier) > 0;
      run(s, TICK, PRESS);
      for (const p of s.players) {
        kill(s, p);
        expect(p.alive, `level ${tier}`).toBe(blocks);
        if (blocks) expect(p.hp).toBeCloseTo(p.stats.maxHp * lifelineHealth(tier));
      }
      expect(count(s, 'spared')).toBe(blocks ? 2 : 0);
      if (!blocks) continue;
      expect(s.players[0]!.invuln).toBeCloseTo(ADRENALINE.invuln);
      for (const p of s.players) { kill(s, p); expect([p.alive, p.rush]).toEqual([false, 0]); }
    }
  });
  it('keeps the phoenix feather for later, and blocks nothing once it is over', () => {
    const s = team(5), p = s.players[0]!;
    p.stats.secondWind = 1;
    run(s, TICK, PRESS);
    kill(s, p);
    expect([p.winds, count(s, 'spared'), count(s, 'saved')]).toEqual([0, 1, 0]);
    kill(s, p);
    expect([p.alive, p.winds]).toEqual([true, 1]);
    const late = team(5);
    run(late, TICK, PRESS);
    run(late, rushSeconds(5));
    kill(late, late.players[0]!);
    expect(late.players[0]!.alive).toBe(false);
  });
  it('is gone in the next wave', () => {
    const s = team(5);
    run(s, TICK, PRESS);
    s.startWave();
    expect(s.players.map((p) => [p.rush, p.lifeline])).toEqual([[0, 0], [0, 0]]);
  });
  it('in the arena it is only for the medic, and the saved life is a short one', () => {
    const s = team(5, ['medic', 'medic', 'tank'], 'arena'), [p, q, o] = s.players;
    s.players.forEach((e) => { e.invuln = 0; });
    run(s, TICK, PRESS);
    expect([p!.rush, q!.rush, o!.rush]).toEqual([expect.closeTo(ARENA.rush, 1), 0, 0]);
    s.strike(p!, 2, 1e5, o!.x, o!.y);
    expect([p!.alive, p!.hp / p!.stats.maxHp]).toEqual([true, expect.closeTo(ARENA.lifeline.health)]);
    run(s, ARENA.lifeline.invuln + 0.1);
    s.strike(p!, 2, 1e5, o!.x, o!.y);
    expect(p!.alive).toBe(false);
  });
});

describe('adrenaline online and in saves', () => {
  const sent = (s: Sim) => decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, area: { l: 0, r: 4000, t: 0, b: 4000 }, bots: new Set(), events: s.events, own: new Set() }));

  it('reaches the clients', () => {
    const s = team(4);
    run(s, 0.5, PRESS);
    s.events = [{ t: 'surge', player: 1, by: 0 }, { t: 'spared', player: 1 }];
    const got = sent(s);
    expect(got.events).toEqual(s.events);
    got.players.forEach((f, i) => expect([f.rush, f.rushTier, f.lifeline]).toEqual([expect.closeTo(s.players[i]!.rush, 4), 4, 1]));
  });
  it('the prediction walks and shoots the same way as the server, from the press until after the end', () => {
    for (const tier of LEVELS) {
      const server = team(tier), client = team(tier);
      client.replica = true;
      const input = (i: number): PlayerInput => ({ mx: Math.cos(i / 70), my: Math.sin(i / 70), ax: 1, ay: 0, buttons: (i > 5 ? BTN_ABILITY2 : 0) | (i % 90 < 60 ? BTN_PRIMARY : 0) });
      for (let i = 0; i < 60 * 9; i++) {
        server.step([input(i)]);
        client.predict(0, input(i), false);
        const [a, b] = [server.players[0]!, client.players[0]!];
        expect(Math.hypot(a.x - b.x, a.y - b.y), `level ${tier}, tick ${i}`).toBeLessThan(0.02);
        expect(b.ammo, `level ${tier}, tick ${i}`).toEqual(a.ammo);
        // Every now and then a snapshot, rounded like on the wire
        if (i % 40 === 0) { const f = sent(server).players[0]!; Object.assign(b, { x: f.x, y: f.y, rush: f.rush, rushTier: f.rushTier, lifeline: f.lifeline, reload: f.reload, weaponCd: f.weaponCd }); }
      }
    }
  });
  it('a client gives it to nobody but its own player, and saves nobody', () => {
    const s = team(5);
    s.replica = true;
    s.predict(0, PRESS, false);
    expect([s.players[0]!.rush > 0, s.players[1]!.rush, count(s, 'surge')]).toEqual([true, 0, 0]);
  });
  it('is saved', () => {
    const s = team(4);
    run(s, 1, PRESS);
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    for (const i of [0, 1]) expect(copy.players[i]).toMatchObject({ rush: s.players[i]!.rush, rushTier: 4, lifeline: 1 });
  });
  it('in an older save the defibrillator was the special: it keeps its level, and adrenaline starts at level I', () => {
    const data = JSON.parse(JSON.stringify(saveSim(team(3, ['medic', 'tank']))));
    for (const p of data.players) { delete p.rush; delete p.rushTier; delete p.lifeline; }
    Object.assign(data.players[0], {
      weapons: [{ id: 'smg', tier: 3 }, { id: 'machete', tier: 2 }], abilities: [{ id: 'medpack', tier: 2 }, { id: 'defib', tier: 3 }],
      offers: [{ kind: 'ability', id: 'defib', rarity: 2, price: 60, sold: false }], mend: 1, mendCd: 5,
    });
    expect(loadSim(data)!.players[0]).toMatchObject({
      weapons: [{ id: 'smg', tier: 3 }, { id: 'defib', tier: 3 }], abilities: [{ id: 'medpack', tier: 2 }, { id: 'adrenaline', tier: 1 }], offers: [], rush: 0,
    });
    data.players[0].abilities[1].tier = 5;
    expect(loadSim(data)!.players[0]!.weapons[1]).toEqual({ id: 'defib', tier: 4 });
  });
  it('nonsense in a save is refused', () => {
    for (const bad of [{ rushTier: MAX_ABILITY_TIER + 1 }, { lifeline: 5 }, { rush: 'long' }]) {
      const data = JSON.parse(JSON.stringify(saveSim(team(3))));
      Object.assign(data.players[0], bad);
      expect(loadSim(data), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe('computer players and adrenaline', () => {
  /** How often a medic presses it within some seconds, with so many zombies around this player */
  function presses(zombies: number, around: 0 | 1, tier = 3, hp = 1): number {
    const s = team(tier), [p, o] = s.players, at = s.players[around]!;
    p!.cpu = 'hard';
    p!.hp = p!.stats.maxHp * hp;
    o!.x = o!.px = p!.x + 120;
    s.zx[0] = 100; s.zy[0] = 100;
    for (let i = 0; i < zombies; i++) { s.spawnZombie(Z_WALKER, at.x + Math.cos(i * 2) * 130, at.y + Math.sin(i * 2) * 130, 0); s.zstun[s.zn - 1] = 1e9; s.zhp[s.zn - 1] = 1e6; }
    const bots = new Bots(5);
    for (let i = 0; i < 120; i++) s.step(bots.drive(s, [IDLE, IDLE]));
    return s.events.filter((e) => e.t === 'ability' && e.id === 'adrenaline').length;
  }
  it('use it in a fight and for a friend in trouble, not when there is next to nothing going on', () => {
    expect(presses(0, 0)).toBe(0);
    expect(presses(1, 0)).toBe(0);
    expect(presses(9, 0)).toBe(1);
    expect(presses(5, 1)).toBe(1);
  });
  it('see a second life in it as soon as it is one', () => {
    expect(presses(1, 0, 3, 0.2)).toBe(0);
    expect(presses(1, 0, 4, 0.2)).toBe(1);
  });
});
