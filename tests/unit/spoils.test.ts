/** The prize of a boss: the present it leaves, who gets what out of it, and the time to collect everything. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot, slowState } from '../../src/net/protocol';
import { helps } from '../../src/sim/benefit';
import { Bots } from '../../src/sim/bot';
import { CHARACTERS, SPOILS, Z_BOSS, item, rarestChance, type CharacterId } from '../../src/sim/content';
import { onTheWay } from '../../src/sim/coins';
import { openLab } from '../../src/sim/lab';
import { isOdd } from '../../src/sim/omens';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, TICK, type GameEvent, type PlayerInput } from '../../src/sim/sim';
import { presents } from '../../src/sim/spoils';

const still: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const SECOND = Math.round(1 / TICK), ALL = Object.keys(CHARACTERS) as CharacterId[];

/** A wave without anybody in it: all players stand together, far away from the place where things are put */
function empty(wave = 5, players = 1, seed = 3): Sim {
  const s = new Sim(seed, players);
  s.map.solid.fill(0);
  s.wave = wave - 1;
  s.startWave();
  Object.assign(s, { barrels: [], arrivals: [], loot: 0, toSpawn: 0, guests: 0 });
  s.internals = { ...s.internals, bossPending: false };
  for (const p of s.players) { p.x = p.px = 600 + p.id * 40; p.y = p.py = 600; p.stats.regen = 0; }
  s.events = [];
  return s;
}
const FAR = { x: 2200, y: 1200 };
function step(s: Sim, ticks = 1): GameEvent[] {
  const all: GameEvent[] = [];
  for (let n = 0; n < ticks; n++) { s.events = []; s.step(s.players.map(() => still)); all.push(...s.events); }
  return all;
}
const coin = (s: Sim, id: number, x: number, y: number, value = 5) => s.coins.push({ id, x, y, px: x, py: y, vx: 0, vy: 0, value, age: 1, pull: false });
function killBoss(s: Sim, x = FAR.x, y = FAR.y): void {
  s.spawnZombie(Z_BOSS, x, y, 0);
  s.hurtZombie(s.zn - 1, 1e9, 1, 0, 0, false, false, 0);
}
const walkTo = (s: Sim, o: { x: number; y: number }, pid = 0) => { const p = s.players[pid]!; p.x = p.px = o.x; p.y = p.py = o.y; };
const count = (s: Sim) => s.players.map((p) => Object.values(p.items).reduce((a, b) => a + b, 0));

describe('The time to collect', () => {
  it('comes after every fifth wave and after one with an invited boss, all others end as always', () => {
    for (const [wave, bosses, long] of [[4, 0, false], [5, 0, true], [6, 0, false], [6, 1, true], [10, 0, true]] as const) {
      const s = empty(wave);
      s.omen = { ...s.omen, bosses };
      coin(s, 1, FAR.x, FAR.y); coin(s, 2, FAR.x, FAR.y);
      const first = step(s), text = `wave ${wave}, ${bosses} invited`;
      expect([s.phase, s.claim > 0], text).toEqual(['cleared', long]);
      expect(first.some((e) => e.t === 'cleared'), text).toBe(!long);
      let ticks = 0;
      while (s.phase === 'cleared' && ticks < 3000) { step(s); ticks++; }
      expect(ticks * TICK, text).toBeCloseTo(2.2 + (long ? SPOILS.seconds : 0), 1);
    }
  });

  it('divides the coins only when it is over', () => {
    const s = empty();
    for (const id of [1, 2, 3, 4]) coin(s, id, FAR.x + id * 20, FAR.y);
    expect(step(s)).toContainEqual({ t: 'claim' });
    step(s, (SPOILS.seconds - 0.2) * SECOND);
    expect(s.coins.map((c) => [c.value, c.pull, c.out])).toEqual(Array(4).fill([5, false, undefined]));
    expect(step(s, 0.4 * SECOND)).toContainEqual({ t: 'cleared', n: 5, lost: 10 });
    expect(onTheWay(s)).toBeCloseTo(10);
  });

  it('coins heal and are pulled from as far as in the wave', () => {
    const s = empty(), p = s.players[0]!;
    p.hp = 40;
    coin(s, 1, p.x + 60, p.y); coin(s, 2, p.x + 160, p.y);
    const events = step(s, SECOND);
    expect(events.filter((e) => e.t === 'coin').length).toBe(1);
    expect(events.some((e) => e.t === 'gathered')).toBe(true);
    expect(p.hp).toBeGreaterThan(40);
    expect(s.coins).toMatchObject([{ id: 2, pull: false }]);
  });

  it('is over early when nothing lies there, and does not begin if nothing does', () => {
    const s = empty(), p = s.players[0]!;
    coin(s, 1, p.x + 60, p.y);
    s.trophies = [{ ...FAR }];
    step(s, SECOND);
    expect([s.coins.length, s.claim > 0], 'the present is still there').toEqual([0, true]);
    walkTo(s, FAR);
    const events = step(s, 2);
    expect(events.map((e) => e.t)).toEqual(expect.arrayContaining(['award', 'cleared']));
    expect([s.claim, s.phase]).toEqual([0, 'cleared']);
    step(s, 2.1 * SECOND);
    expect(s.phase).toBe('cleared');
    step(s, 0.2 * SECOND);
    expect(s.phase).toBe('shop');

    const none = empty();
    expect(step(none).map((e) => e.t)).toEqual(['cleared']);
    expect(none.claim).toBe(0);
  });

  it('nobody can be hurt in it: not by fire, puddles, shots or barrels', () => {
    const s = empty(5, 2), [p, q] = s.players as [Sim['players'][0], Sim['players'][0]];
    s.friendlyFire = true;
    s.trophies = [{ ...FAR }];
    step(s);
    expect(s.claim).toBeGreaterThan(0);
    const hp = [p.hp, q.hp];
    Object.assign(p, { burn: 5, burnDps: 20, burnBy: 1, burnSource: 0 });
    s.shots.push({ id: 1, x: p.x - 40, y: p.y, px: p.x - 40, py: p.y, vx: 200, vy: 0, life: 2, damage: 30 });
    s.zones.push({ kind: 'fire', x: p.x, y: p.y, owner: 1, r: 80, life: 3, power: 1 });
    s.barrels = [{ x: p.x + 30, y: p.y + 30, hp: 0.1 }];
    s.internals.fuses.push({ x: p.x, y: p.y, t: 0.1, r: 120, damage: 500, owner: 1, hurts: true, acid: false }, { x: p.x, y: p.y, t: 0.1, r: 120, damage: 500, owner: -1, hurts: true, acid: true });
    const events = step(s, 3 * SECOND);
    expect(events.filter((e) => e.t === 'explosion').length).toBeGreaterThanOrEqual(2);
    expect(events.filter((e) => e.t === 'hurt')).toEqual([]);
    expect([p.hp, q.hp]).toEqual(hp);
  });
});

describe('The present of a boss', () => {
  it('lies where any boss died, never in the arena or in the lab', () => {
    const s = empty(7);
    s.spawnZombie(0, 900, 900, 0);
    s.hurtZombie(s.zn - 1, 1e9, 1, 0, 0, false, false, 0);
    expect(s.trophies).toEqual([]);
    killBoss(s); killBoss(s, 1500, 700);
    expect(s.trophies).toEqual([FAR, { x: 1500, y: 700 }]);
    expect(s.events.filter((e) => e.t === 'trophy').length).toBe(2);

    const arena = new Sim(1, 2, { mode: 'arena', rounds: 3 }), lab = new Sim(1, 1);
    openLab(lab);
    for (const o of [arena, lab]) { killBoss(o, 700, 700); expect(o.trophies).toEqual([]); }
  });

  it('is never inside a wall, whether it was always there or somebody has built it', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = new Sim(seed, 1);
      s.map.setBlocked([{ x: 1220, y: 740 }, { x: 1260, y: 740 }, { x: 1300, y: 740 }]);
      for (let x = 30; x < 2300; x += 70) for (let y = 30; y < 1300; y += 70) {
        s.trophies = [];
        killBoss(s, x, y);
        s.zn = 0; s.coins = [];
        const at = s.trophies[0]!;
        expect(s.map.isSolid(at.x, at.y) || s.map.isBlocked(at.x, at.y), `${x} ${y}`).toBe(false);
      }
    }
  });

  it('can be taken in the wave already and is lost when the time is up', () => {
    const s = empty();
    s.toSpawn = 1;
    s.trophies = [{ ...FAR }];
    walkTo(s, { x: FAR.x + SPOILS.reach + 20, y: FAR.y });
    step(s);
    expect(s.trophies.length).toBe(1);
    walkTo(s, { x: FAR.x + SPOILS.reach, y: FAR.y });
    expect(step(s).some((e) => e.t === 'award')).toBe(true);
    expect([s.trophies, count(s)]).toEqual([[], [1]]);

    const late = empty();
    late.trophies = [{ ...FAR }];
    step(late, (SPOILS.seconds + 0.1) * SECOND);
    expect([late.trophies, late.claim, count(late)]).toEqual([[], 0, [0]]);
    walkTo(late, FAR);
    expect(step(late, 10).some((e) => e.t === 'award')).toBe(false);
  });

  it('goes to any player who is still in the run, also to the fallen, whoever picks it up', () => {
    const got = [0, 0, 0, 0];
    for (let seed = 1; seed <= 300; seed++) {
      const s = empty(5, 4, seed);
      s.trophies = [{ ...FAR }];
      walkTo(s, FAR);
      s.players[1]!.alive = false; s.players[1]!.hp = 0;
      Object.assign(s.players[2]!, { gone: true, alive: false, hp: 0 });
      const e = step(s).find((o) => o.t === 'award')!;
      if (e.t !== 'award') continue;
      got[e.player]!++;
      expect(s.players[e.player]!.items).toEqual({ [e.id]: 1 });
      expect([s.players[1]!.alive, s.players[1]!.hp]).toEqual([false, 0]);
    }
    expect(got[2]).toBe(0);
    for (const pid of [0, 1, 3]) expect(got[pid]).toBeGreaterThan(70);
  });

  it('works at once', () => {
    const s = empty(), p = s.players[0]!, before = JSON.stringify(p.stats);
    s.trophies = [{ x: p.x, y: p.y }];
    step(s);
    expect(JSON.stringify(p.stats)).not.toBe(before);
  });

  it('holds one of the two rarest kinds, without a catch and of use to that player', () => {
    for (const char of ALL) {
      const p = new Sim(1, 1, { characters: [char] }).players[0]!;
      for (const rarity of [2, 3] as const) {
        const ids = presents(p, rarity);
        expect(ids.length, `${char} ${rarity}`).toBeGreaterThan(1);
        for (const id of ids) expect([item(id).rarity, isOdd(id), helps(p, { kind: 'item', id, rarity, price: 0, sold: false })]).toEqual([rarity, false, true]);
      }
    }
  });

  it('never takes from the weapons in the hands to give to others', () => {
    const p = new Sim(1, 1).players[0]!;
    p.weapons = [{ id: 'pistol', tier: 1 }, { id: 'smg', tier: 1 }];
    expect(presents(p, 2)).toContain('sniper');
    expect(presents(p, 2)).not.toContain('berserk');
    p.weapons = [{ id: 'bat', tier: 1 }, { id: 'machete', tier: 1 }];
    expect(presents(p, 2)).toContain('berserk');
    expect(presents(p, 2)).not.toContain('sniper');
  });

  it('is rather of the rarest kind in later waves and with luck', () => {
    expect(rarestChance(5, 0)).toBeCloseTo(SPOILS.rarest.base);
    expect(rarestChance(20, 0)).toBeGreaterThan(rarestChance(5, 0));
    expect(rarestChance(5, 50)).toBeGreaterThan(rarestChance(5, 0));
    expect(rarestChance(99, 500)).toBe(SPOILS.rarest.most);
    let rarest = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const s = empty(10, 1, seed);
      s.trophies = [{ x: s.players[0]!.x, y: s.players[0]!.y }];
      for (const e of step(s)) if (e.t === 'award') rarest += Number(item(e.id).rarity === 3);
    }
    expect(rarest / 400).toBeGreaterThan(rarestChance(10, 0) - 0.07);
    expect(rarest / 400).toBeLessThan(rarestChance(10, 0) + 0.07);
  });
});

describe('Saved and online', () => {
  it('is there again after loading and goes on in the same way', () => {
    const s = empty();
    coin(s, 1, FAR.x, FAR.y); s.trophies = [{ ...FAR }];
    step(s, 3 * SECOND);
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s))))!;
    expect([copy.claim, copy.trophies, copy.phase]).toEqual([s.claim, s.trophies, 'cleared']);
    for (const o of [s, copy]) { walkTo(o, FAR); step(o, 5); }
    expect(copy.players[0]!.items).toEqual(s.players[0]!.items);
    expect(count(copy)).toEqual([1]);
  });

  it('does not stop a save from before', () => {
    const data = JSON.parse(JSON.stringify(saveSim(empty())));
    delete data.trophies; delete data.claim;
    const s = loadSim(data)!;
    expect([s.trophies, s.claim]).toEqual([[], 0]);
  });

  it('clients know what lies there, how long it takes and who got what', () => {
    const s = empty(5, 2);
    s.trophies = [{ x: 320, y: 480 }, { ...FAR }];
    step(s, SECOND);
    const events: GameEvent[] = [{ t: 'claim' }, { t: 'trophy', x: 320, y: 480 }, { t: 'award', player: 1, id: 'exo', x: 320, y: 480 }];
    // Out of sight: everybody hears of it all the same
    const info = { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set<number>(), own: new Set<number>(), area: { l: 0, r: 10, t: 0, b: 10 }, events };
    const d = decodeSnapshot(encodeSnapshot(new Writer(), s, info).slice());
    expect([d.phase, d.trophies, d.events]).toEqual(['cleared', s.trophies, events]);
    expect(Math.abs(d.claim - s.claim)).toBeLessThan(0.11);
    // The item is part of what clients get about a player
    s.giveItem(s.players[1]!, 'exo');
    expect(slowState(s.players[1]!).items).toEqual({ exo: 1 });
  });

  it('a client does not divide the coins before the time is up', () => {
    const s = empty();
    s.replica = true; s.phase = 'cleared'; s.claim = 4;
    coin(s, 1, FAR.x, FAR.y); coin(s, 2, FAR.x, FAR.y);
    for (let n = 0; n < 60; n++) s.stepReplica(new Set([0]));
    expect(s.coins.map((c) => c.pull)).toEqual([false, false]);
    s.claim = 0;
    s.stepReplica(new Set([0]));
    expect(s.coins.filter((c) => c.out !== undefined).length).toBe(1);
  });
});

describe('Computer players', () => {
  it('get the present and the coins, around whatever is in the way', () => {
    let taken = 0, left = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = new Sim(seed, 2), bots = new Bots(seed);
      s.wave = 4; s.startWave();
      Object.assign(s, { barrels: [], arrivals: [], loot: 0, toSpawn: 0 });
      s.internals = { ...s.internals, bossPending: false };
      for (const p of s.players) p.cpu = 'normal';
      const { x, y } = s.players[0]!;
      killBoss(s, x + 650, y - 380);
      for (let n = 0; n < (SPOILS.seconds + 1) * SECOND && (s.phase === 'wave' || s.claim > 0); n++) {
        s.events = [];
        s.step(bots.drive(s, [still, still]));
        taken += s.events.filter((e) => e.t === 'award').length;
        for (const e of s.events) if (e.t === 'cleared') left += e.lost;
      }
    }
    expect(taken).toBeGreaterThanOrEqual(9);
    expect(left).toBeLessThan(60);
  });
});
