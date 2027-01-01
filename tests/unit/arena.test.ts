import { describe, expect, it } from 'vitest';
import { COUNTDOWN_SECONDS, FORFEIT_SECONDS, PAUSE_SECONDS, Room, type Link } from '../../server/room';
import { en } from '../../src/i18n/en';
import { DEFAULT_SETTINGS, decodeSnapshot, encodeInput, readSettings, type Snapshot } from '../../src/net/protocol';
import { arenaStep, forfeit, isDecided, isExtra, leaders, ringRadius, sideOf, standing } from '../../src/sim/arena';
import { Bots } from '../../src/sim/bot';
import { ARENA, CHARACTERS, DUEL, abilitySlot, arenaGold, arenaShare, armorFactor, heated, type AbilityId, type CharacterId } from '../../src/sim/content';
import { daze } from '../../src/sim/duel';
import { WORLD_H, WORLD_W } from '../../src/sim/map';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, TICK, type Player, type PlayerInput } from '../../src/sim/sim';
import { SOURCE } from '../../src/sim/tally';
import { addUnit } from '../../src/sim/units';
import { shareOf } from '../../src/statinfo';

const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
const arena = (characters: CharacterId[], rounds = 3, seed = 11) => new Sim(seed, characters.length, { mode: 'arena', rounds, characters });
const steps = (s: Sim, seconds: number, inputs: PlayerInput[] = []) => { for (let i = 0; i < seconds / TICK; i++) s.step(s.players.map((_, k) => inputs[k] ?? idle)); };
/** Everybody but this one goes down, then the shop opens */
function win(s: Sim, pid: number | null): void {
  for (const p of s.players) if (p.id !== pid) forfeit(s, p);
  steps(s, ARENA.ending + 0.1);
}
const allReady = (s: Sim) => s.players.forEach((p) => s.setReady(p.id, true));

/** Two players next to each other in the clear middle of the arena, nobody protected any more */
function duel(a: CharacterId, b: CharacterId = 'survivor', distance = 60, tier = 1): [Sim, Player, Player] {
  const s = arena([a, b]), [p, q] = s.players as [Player, Player];
  steps(s, 0.1);
  s.map.solid.fill(0);
  s.barrels = [];
  s.units = [];
  s.corpses = [];
  Object.assign(p, { x: WORLD_W / 2, y: WORLD_H / 2, face: 0, invuln: 0 });
  Object.assign(q, { x: WORLD_W / 2 + distance, y: WORLD_H / 2, face: 0, invuln: 0 });
  for (const o of [p, q]) { o.px = o.x; o.py = o.y; }
  p.abilities[0].tier = p.abilities[1].tier = tier;
  return [s, p, q];
}

describe('Rounds of the arena', () => {
  it('begin with everybody far apart, healthy and protected for a moment, without zombies', () => {
    for (const n of [2, 3, 4]) for (let seed = 1; seed < 12; seed++) {
      const s = new Sim(seed, n, { mode: 'arena', rounds: 3 });
      expect([s.toSpawn, s.zn, s.bossPending, s.phase]).toEqual([0, 0, 0, 'wave']);
      expect(new Set(s.players.map((p) => p.team)).size).toBe(n);
      for (const p of s.players) {
        expect(s.map.isSolid(p.x, p.y)).toBe(false);
        expect(p.invuln).toBe(ARENA.shelter);
        for (const o of s.players) if (o !== p) expect(Math.hypot(o.x - p.x, o.y - p.y)).toBeGreaterThan(600);
      }
    }
  });

  it('end when one is left, who gets the round, and the shop opens', () => {
    const s = arena(['survivor', 'tank', 'ninja']);
    steps(s, 1);
    forfeit(s, s.players[0]!);
    s.step([]);
    expect(s.phase).toBe('wave');
    forfeit(s, s.players[2]!);
    s.step([]);
    expect(s.phase).toBe('cleared');
    expect(s.arena).toMatchObject({ winner: 1, wins: [0, 1, 0] });
    steps(s, ARENA.ending + 0.1);
    expect(s.phase).toBe('shop');
    expect(s.players.every((p) => p.alive && p.hp === p.stats.maxHp && p.offers.every((o) => o.kind !== 'medkit'))).toBe(true);
    allReady(s);
    expect([s.wave, s.phase, s.players.every((p) => p.alive)]).toEqual([2, 'wave', true]);
  });

  it('nobody gets a round in which all fall at once', () => {
    const s = arena(['survivor', 'tank']);
    win(s, null);
    expect(s.arena).toMatchObject({ winner: -1, wins: [0, 0] });
    expect(s.phase).toBe('shop');
  });

  it('all are played, then the most wins decide', () => {
    const s = arena(['survivor', 'tank']);
    for (const winner of [1, 1, 0]) {
      expect(s.phase).toBe('wave');
      win(s, winner);
      if (s.phase === 'shop') allReady(s);
    }
    expect([s.phase, s.wave]).toEqual(['over', 3]);
    expect(leaders(s).map((p) => p.id)).toEqual([1]);
    expect(standing(s).map((p) => p.id)).toEqual([1, 0]);
  });

  it('a tie is settled by further rounds between everybody', () => {
    const s = arena(['survivor', 'tank', 'ninja']);
    for (const winner of [0, 1, 2]) { win(s, winner); expect(s.phase).toBe('shop'); allReady(s); }
    expect([s.wave, isExtra(s.arena!, s.wave), s.headcount, s.players.every((p) => p.alive)]).toEqual([4, true, 3, true]);
    win(s, null); // still a tie
    expect(s.phase).toBe('shop');
    allReady(s);
    win(s, 2);
    expect(s.phase).toBe('over');
    expect(leaders(s)[0]!.id).toBe(2);
  });

  it('the ring forces a decision, and also hurts those who dodge everything', () => {
    const s = arena(['survivor', 'acrobat']);
    s.players[1]!.stats.dodge = 100;
    expect(ringRadius(s.arena!)).toBeGreaterThan(1000);
    steps(s, ARENA.ring.calm - 0.5);
    expect(s.players.every((p) => p.hp === p.stats.maxHp)).toBe(true);
    for (let t = 0; t < 90 && s.phase === 'wave'; t++) steps(s, 1);
    expect(s.phase).not.toBe('wave');
    expect(s.players.every((p) => p.kills === 0)).toBe(true);
  });
});

describe('Gold of the arena', () => {
  const values = (s: Sim) => s.players.map((p) => Math.floor(p.money));

  it('everybody gets some, a kill clearly more, the winner a bonus', () => {
    const [s, p, q] = duel('tank', 'knight');
    s.strike(q, p.id, 9999, p.x, p.y);
    expect(p.kills).toBe(1);
    expect(p.money).toBe(ARENA.gold.kill);
    steps(s, ARENA.ending + 0.1);
    const { round, kill, win: bonus, behind } = ARENA.gold;
    expect(values(s)).toEqual([round + kill + bonus, round + behind]);
    expect(kill).toBeGreaterThan(behind);
  });

  it('grows with the rounds, and whoever is behind gets a bit more, but never more than for a won round', () => {
    expect(arenaGold(ARENA.gold.kill, 5)).toBeGreaterThan(ARENA.gold.kill * 1.5);
    const { kill, win: bonus, behind, behindMost } = ARENA.gold;
    expect(kill + bonus).toBeGreaterThanOrEqual(behind * behindMost);
  });

  it('a kill by the ring counts for whoever hit last, but not for long', () => {
    for (const [wait, kills] of [[1, 1], [ARENA.credit + 1, 0]] as const) {
      const [s, p, q] = duel('tank', 'knight', 400);
      s.strike(q, p.id, 10, p.x, p.y);
      steps(s, wait);
      s.hurtPlayer(q, 9999, q.x, q.y, -1, { seeping: true });
      expect(p.kills).toBe(kills);
      expect(s.events.find((e) => e.t === 'frag')).toMatchObject({ player: 1, by: kills ? 0 : -1 });
    }
  });
});

describe('Coming and going', () => {
  it('whoever leaves loses the round, and the last one left has won the match', () => {
    const s = arena(['survivor', 'tank', 'ninja']);
    s.removePlayer(0);
    s.step([]);
    expect(s.phase).toBe('wave');
    s.removePlayer(1);
    steps(s, ARENA.ending + 0.1);
    expect([s.phase, isDecided(s)]).toEqual(['over', true]);
    expect(leaders(s).map((p) => p.id)).toEqual([2]);
  });
  it('also in the shop', () => {
    const s = arena(['survivor', 'tank']);
    win(s, 0);
    s.removePlayer(0);
    expect(s.phase).toBe('over');
    expect(leaders(s).map((p) => p.id)).toEqual([1]);
  });
  it('newcomers watch until the next round and have a side of their own and some gold', () => {
    const s = arena(['survivor', 'tank']);
    win(s, 0); allReady(s);
    const p = s.addPlayer(2, 'ninja');
    expect(p).toMatchObject({ alive: false, team: sideOf(2) });
    expect(p.money).toBeGreaterThan(0);
    win(s, 0);
    allReady(s);
    expect(p.alive).toBe(true);
  });
});

describe('Matches of bots', () => {
  function match(seed: number, until: (s: Sim) => boolean = () => false): Sim {
    const s = new Sim(seed, 3, { mode: 'arena', rounds: 3, characters: ['hunter', 'necromancer', 'pyro'] }), bots = new Bots(seed);
    s.players.forEach((p) => { p.cpu = 'normal'; });
    return play(s, bots, until);
  }
  function play(s: Sim, bots: Bots, until: (s: Sim) => boolean = () => false): Sim {
    for (let t = 0; t < 60 * 900 && s.phase !== 'over' && !until(s); t++) {
      if (s.phase === 'shop') bots.shop(s);
      s.step(s.phase === 'shop' ? [] : bots.drive(s, []));
      s.events = [];
    }
    return s;
  }
  const json = (s: Sim) => JSON.parse(JSON.stringify(saveSim(s)));

  it('reach an end and are the same for the same seed', () => {
    const a = match(5), b = match(5);
    expect(a.phase).toBe('over');
    expect(leaders(a)).toHaveLength(1);
    expect(json(b)).toEqual(json(a));
  });

  it('go on exactly the same after saving in the middle of a round', () => {
    const a = match(8, (s) => s.wave === 2 && s.phase === 'wave' && s.arena!.t > 9), b = loadSim(json(a));
    expect(b).not.toBeNull();
    expect(json(b!)).toEqual(json(a));
    play(a, new Bots(1)); play(b!, new Bots(1));
    expect(json(b!)).toEqual(json(a));
  });

  it('broken arenas are refused, and runs from before there was one still load', () => {
    const good = json(match(8, (s) => s.wave === 2));
    for (const damage of [(d: any) => d.arena.wins.pop(), (d: any) => (d.arena.winner = 9), (d: any) => (d.arena.hits = 1), (d: any) => (d.arena.rounds = 0)]) {
      const data = JSON.parse(JSON.stringify(good));
      damage(data);
      expect(loadSim(data)).toBeNull();
    }
    const old = json(new Sim(3, 2));
    delete old.arena;
    for (const p of old.players) for (const k of ['stun', 'slow', 'burn', 'burnDps', 'burnBy', 'burnSource']) delete p[k];
    expect(loadSim(old)?.arena).toBeNull();
  });

  it('they do not see anybody behind a wall or vanished', () => {
    const [s, p, q] = duel('ninja', 'survivor', 200), bots = new Bots(3);
    q.cpu = 'hard'; q.face = Math.PI;
    const fires = (seconds: number) => { let n = 0; for (let i = 0; i < seconds / TICK; i++) { p.x = WORLD_W / 2; p.y = WORLD_H / 2; q.x = p.x + 200; q.y = p.y; q.invuln = p.invuln = 9; if (bots.drive(s, [idle, idle])[1]!.buttons & (BTN_PRIMARY | BTN_SECONDARY)) n++; s.step([idle, idle]); } return n; };
    p.vanish = 99;
    expect(fires(1.5)).toBe(0);
    p.vanish = 0;
    expect(fires(1.5)).toBeGreaterThan(0);
    s.map.solid.fill(0);
    const c = Math.floor((p.x + 100) / 50);
    for (let r = 0; r < 32; r++) s.map.solid[r * 48 + c] = 1;
    fires(1); // what was seen before takes a moment to be forgotten
    expect(fires(1.5)).toBe(0);
  });
});

/** What every ability does to a player of another side. press: which key, wait: seconds until it has happened */
const press: Record<string, { by: CharacterId; distance?: number; wait?: number; check: (s: Sim, p: Player, q: Player, before: { x: number; hp: number }) => void }> = {
  dash: { by: 'survivor', check: (_, p) => expect(p.invuln).toBeGreaterThan(0) },
  roll: { by: 'acrobat', check: (_, p) => expect(p.invuln).toBeGreaterThan(0) },
  bullettime: { by: 'gunner', check: (_, p, q) => { expect(p.slowmo).toBeGreaterThan(0); expect(q.slow).toBeGreaterThan(0); expect(q.slow).toBeLessThan(0.3); expect(p.slow).toBe(0); } },
  springplate: { by: 'engineer', wait: 0.1, check: (s, _, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.x).toBeGreaterThan(b.x + 20); expect(s.units.some((u) => u.kind === 'springplate')).toBe(true); } },
  vanish: { by: 'ninja', check: (_, p) => expect(p.vanish).toBeGreaterThan(0) },
  wraith: { by: 'necromancer', check: (_, p) => expect(p.form).toBeGreaterThan(0) },
  bats: { by: 'vampire', check: (_, p) => expect(p.form).toBeGreaterThan(0) },
  ram: { by: 'tank', wait: 0.4, check: (_, __, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.stun).not.toBe(0); } },
  bash: { by: 'knight', wait: 0.4, check: (_, __, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.stun).not.toBe(0); } },
  wall: { by: 'builder', distance: 300, wait: 0.2, check: (s) => expect(s.units.some((u) => u.kind === 'site' || u.kind === 'wall')).toBe(true) },
  leap: { by: 'hunter', distance: 30, wait: 0.4, check: (_, __, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.slow).toBeGreaterThan(0.3); } },
  firedash: { by: 'pyro', distance: 40, wait: 1.2, check: (_, __, q, b) => { expect(q.burn).toBeGreaterThan(0); expect(q.hp).toBeLessThan(b.hp); } },
  medpack: { by: 'medic', wait: 0.6, check: (s, p) => expect(p.hp > p.stats.maxHp * 0.5 || s.zones.some((z) => z.kind === 'medpack')).toBe(true) },
  grenade: { by: 'survivor', distance: 130, wait: 1.6, check: (_, __, q, b) => expect(q.hp).toBeLessThan(b.hp) },
  shockwave: { by: 'tank', wait: 0.2, check: (_, __, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.stun).not.toBe(0); expect(q.x).toBeGreaterThan(b.x + 20); } },
  storm: { by: 'gunner', distance: 120, wait: 1.5, check: (_, __, q, b) => expect(q.hp).toBeLessThan(b.hp) },
  turret: { by: 'engineer', distance: 200, wait: 2, check: (_, __, q, b) => expect(q.hp).toBeLessThan(b.hp) },
  clone: { by: 'ninja', wait: 6, check: (_, __, q, b) => expect(q.hp).toBeLessThan(b.hp) },
  taunt: { by: 'knight', distance: 200, wait: 0.3, check: (_, p, q) => { expect(q.slow).toBeCloseTo(DUEL.challenge, 5); expect(p.slow).toBe(0); } },
  hop: { by: 'builder', distance: 60, wait: 0.6, check: (_, p, q, b) => { expect(p.x).toBeGreaterThan(b.x); expect(q.hp).toBe(b.hp); } },
  raise: { by: 'necromancer', distance: 150, wait: 6, check: (_, __, q, b) => expect(q.hp).toBeLessThan(b.hp) },
  sic: { by: 'hunter', distance: 200, wait: 1.6, check: (_, __, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.stun).not.toBe(0); } },
  inferno: { by: 'pyro', distance: 100, wait: 0.6, check: (_, __, q, b) => expect(q.hp).toBeLessThan(b.hp) },
  bloodnova: { by: 'vampire', distance: 90, wait: 0.2, check: (_, __, q, b) => { expect(q.hp).toBeLessThan(b.hp); expect(q.x).toBeLessThan(b.x); } },
  pylon: { by: 'livewire', distance: 200, wait: 0.3, check: (s, p, q) => { expect(s.units.filter((u) => u.kind === 'pylon' && u.owner === p.id)).toHaveLength(1); expect(q.hum).toBe(0); } },
  swing: { by: 'livewire', distance: 200, check: (s, p) => { expect(p.sling).toBe(1); expect(s.units).toHaveLength(1); } },
  adrenaline: { by: 'medic', check: (s, p, q) => { expect(p.rush).toBeGreaterThan(0); expect(q.rush).toBe(0); expect(s.events.some((e) => e.t === 'surge')).toBe(false); } },
};
describe('Abilities against another player', () => {
  it('are all covered', () => {
    const own = Object.values(CHARACTERS).flatMap((c) => [...c.abilities]) as AbilityId[];
    expect(Object.keys(press).sort()).toEqual([...new Set(own)].sort());
  });
  for (const [id, { by, distance = 60, wait = 0.05, check }] of Object.entries(press))
    it(`${id} of the ${by}`, () => {
      const [s, p, q] = duel(by, 'tank', distance);
      const slot = p.abilities.findIndex((a) => a.id === id), button = slot ? BTN_ABILITY2 : BTN_ABILITY1;
      q.stats.armor = q.stats.dodge = q.stats.thorns = 0;
      steps(s, 2 * TICK);
      if (id === 'swing') addUnit(s, p, 'pylon', p.x + 300, p.y, 1)!.state = 1;
      if (id === 'medpack') p.hp = p.stats.maxHp * 0.5;
      const before = { x: q.x, hp: q.hp };
      const away = ['firedash'].includes(id) ? { mx: 1, my: 0 } : ['dash', 'ram', 'roll'].includes(id) ? { mx: 1, my: 0 } : { mx: 0, my: 0 };
      s.step([{ ...away, buttons: button }, idle]);
      steps(s, 0.03, [{ ...away, buttons: button }]);
      steps(s, wait, [idle]);
      check(s, p, q, before);
      expect(s.players[1]!.alive || q.hp <= 0).toBe(true);
    });
});

it('A spike trap hurts and slows down an opponent, but not whoever laid it', () => {
  const [s, p, q] = duel('builder', 'tank', 50);
  q.stats.armor = q.stats.dodge = q.stats.thorns = 0;
  steps(s, 2 * TICK);
  steps(s, 0.03, [{ mx: 0, my: 0, buttons: BTN_SECONDARY }]);
  const hp = q.hp;
  steps(s, 1);
  expect([q.hp < hp, q.slow > 0.2, p.slow]).toEqual([true, true, 0]);
});

describe('Defibrillator in the arena', () => {
  /** A medic, one opponent in front of them and one behind that one, out of reach for the first bolt */
  function three(): [Sim, Player, Player, Player] {
    const s = arena(['medic', 'tank', 'tank']), [p, q, o] = s.players as [Player, Player, Player];
    steps(s, 0.1);
    s.map.solid.fill(0);
    s.barrels = []; s.units = [];
    [p, q, o].forEach((e, i) => Object.assign(e, { x: WORLD_W / 2 + [0, 80, 170][i]!, y: WORLD_H / 2, face: 0, invuln: 0 }));
    for (const e of s.players) { e.px = e.x; e.py = e.y; e.stats.dodge = e.stats.thorns = 0; }
    return [s, p, q, o];
  }
  const shock = (s: Sim) => { s.events = []; s.step([{ mx: 0, my: 0, buttons: BTN_SECONDARY }, idle, idle]); return s.events.filter((e) => e.t === 'bolt').length; };
  const block = (s: Sim, x: number) => { for (let r = 0; r < 32; r++) s.map.solid[r * 48 + Math.floor(x / 50)] = 1; };

  it('hits, stuns and jumps on without friendly fire, and counts in the statistics', () => {
    const [s, p, q, o] = three();
    expect(s.friendlyFire).toBe(false);
    expect(shock(s)).toBe(2);
    for (const e of [q, o]) { expect(e.hp).toBeLessThan(e.stats.maxHp); expect(e.stun).toBeGreaterThan(0); expect(e.stun).toBeLessThanOrEqual(DUEL.stunMost); expect(e.kx).toBeGreaterThan(0); }
    expect(p.round.by.defib!.damage).toBeCloseTo(q.stats.maxHp - q.hp + o.stats.maxHp - o.hp, 3);
    expect(p.hp).toBe(p.stats.maxHp);
  });
  it('is stopped by walls, at the start and between two', () => {
    const [s, , q, o] = three();
    block(s, o.x - 40);
    expect(shock(s)).toBe(1);
    expect([q.hp < q.stats.maxHp, o.hp]).toEqual([true, o.stats.maxHp]);
    const [s2] = three();
    block(s2, WORLD_W / 2 + 30);
    s2.players[0]!.x = s2.players[0]!.px = WORLD_W / 2 - 40;
    expect(shock(s2)).toBe(0);
  });
  it('does not find somebody vanished', () => {
    const [s, , q, o] = three();
    q.vanish = o.vanish = 9;
    expect(shock(s)).toBe(0);
  });
  it('revives nobody', () => {
    const [s, p, q] = three();
    q.x = q.px = p.x + 30;
    forfeit(s, q);
    steps(s, 4, [{ mx: 0, my: 0, buttons: BTN_SECONDARY }]);
    expect([q.alive, p.mend, p.round.revived]).toEqual([false, 0, 0]);
  });
  it('never stuns somebody for good, however often it is pressed', () => {
    const [s, p, q, o] = three();
    p.weapons[1].tier = 4;
    p.stats.cooldown = 100;
    o.x = o.px = WORLD_W / 2 + 900;
    let stunned = 0, longest = 0, now = 0;
    for (let i = 0; i < 30 * 60; i++) {
      q.hp = q.stats.maxHp;
      Object.assign(q, { x: p.x + 80, y: p.y, invuln: 0 });
      s.step([{ mx: 0, my: 0, buttons: i % 6 ? 0 : BTN_SECONDARY }, idle, idle]);
      now = q.stun > 0 ? now + 1 : 0;
      stunned += q.stun > 0 ? 1 : 0;
      longest = Math.max(longest, now);
    }
    expect(longest * TICK).toBeLessThanOrEqual(DUEL.stunMost + 0.05);
    expect(stunned / 1800).toBeGreaterThan(0.05);
    expect(stunned / 1800).toBeLessThan(0.3);
  });
  it('bots use it on somebody they see, not on somebody who has just been stunned', () => {
    const presses = (stun: number) => {
      const [s, p, q, o] = three(), bots = new Bots(4);
      p.cpu = 'hard'; o.x = 100;
      let n = 0;
      for (let i = 0; i < 60; i++) { q.stun = stun; q.hp = q.stats.maxHp; p.abilityCd = [0, 0]; if (bots.drive(s, [idle, idle, idle])[0]!.buttons & BTN_SECONDARY) n++; s.step([idle, idle, idle]); }
      return n;
    };
    expect(presses(0)).toBeGreaterThan(0);
    expect(presses(-1)).toBe(0);
  });
});

describe('Hits between players', () => {
  it('get hot armour burning: it helps against everything but fire, and that hurts more', () => {
    const hurt = (source: 'sprayer' | 'inferno' | 'bow' | 'pistol', armor: number) => { const [s, p, q] = duel('survivor', 'knight', 60); q.stats.armor = armor; s.strike(q, p.id, 40, p.x, p.y, { source: SOURCE[source] }); return q.stats.maxHp - q.hp; };
    const plain = hurt('pistol', 0);
    for (const fire of ['sprayer', 'inferno'] as const) {
      expect(hurt(fire, 0)).toBeCloseTo(plain, 5);
      for (const armor of [2, 6, 40]) expect(hurt(fire, armor)).toBeCloseTo(plain * heated(armor), 5);
    }
    expect(hurt('bow', 6)).toBeCloseTo(plain * armorFactor(6), 5);
    expect(hurt('bow', 6)).toBeCloseTo(hurt('pistol', 6), 5);
  });
  it('are put out by whoever dashes, rolls, rams or leaps, as the texts say', () => {
    for (const id of ['dash', 'roll', 'ram', 'bash', 'leap', 'hop'] as const) {
      const [s, , q] = duel('pyro', 'survivor', 300);
      Object.assign(q, { burn: 3, burnDps: 1, burnBy: 0, burnSource: SOURCE.torch });
      q.abilities[abilitySlot(id)] = { id, tier: 1 };
      steps(s, 0.1);
      expect(q.burn, id).toBeGreaterThan(2);
      steps(s, 0.1, [idle, { mx: 1, my: 0, ax: 1, ay: 0, buttons: abilitySlot(id) ? BTN_ABILITY2 : BTN_ABILITY1 }]);
      expect(q.burn, id).toBe(0);
      expect(en.arena.words.abilities[id]!.desc).toContain('the flames on you');
    }
  });
  it('do as much damage as the info box says, with any number of players', () => {
    for (const n of [2, 3, 4]) {
      const s = arena(['knight', 'survivor', 'gunner', 'ninja'].slice(0, n) as CharacterId[]), [p, q] = s.players as [Player, Player];
      steps(s, 0.1);
      Object.assign(q, { invuln: 0 });
      s.strike(q, p.id, 40, p.x, p.y, { source: SOURCE.sword });
      expect(q.stats.maxHp - q.hp).toBeCloseTo(40 * shareOf(s, p)!, 5);
      expect(shareOf(s, p)).toBeCloseTo(arenaShare('knight', 2, 1) * ARENA.crowd.knight! ** ((n - 2) / 2), 5);
    }
    expect(shareOf(new Sim(1, 1), new Sim(1, 1).players[0]!)).toBeUndefined();
  });
  it('stun only briefly, and not again and again', () => {
    const [s, , q] = duel('tank');
    daze(q, 5);
    const x = q.x, walk = [idle, { mx: 1, my: 0, buttons: 0 }];
    steps(s, 0.4, walk);
    expect(q.x).toBe(x);
    steps(s, 0.6, walk);
    expect(q.x).toBeGreaterThan(x);
    daze(q, 5);
    expect(q.stun).toBeLessThan(0);
    steps(s, 2.5, walk);
    daze(q, 5);
    expect(q.stun).toBeGreaterThan(0);
  });
  it('set on fire, count as damage and heal with lifesteal', () => {
    const [s, p, q] = duel('pyro', 'tank', 50);
    p.stats.lifesteal = 20; p.hp = 40; q.stats.thorns = 0; p.active = 1;
    steps(s, 1, [{ mx: 0, my: 0, ax: 1, ay: 0, buttons: BTN_SECONDARY }]);
    expect(q.burn).toBeGreaterThan(0);
    expect(p.damage).toBeCloseTo(q.stats.maxHp - q.hp, 3);
    expect(p.hp).toBeGreaterThan(40);
    expect(p.round.by.torch!.damage).toBeGreaterThan(0);
  });
  it('fire does nothing to a pyromaniac', () => {
    const [s, , q] = duel('pyro', 'pyro', 50);
    steps(s, 1, [{ mx: 0, my: 0, ax: 1, ay: 0, buttons: BTN_SECONDARY }]);
    expect(q.burn).toBe(0);
  });
  it('a stab from behind does more', () => {
    const hurt = (face: number) => {
      const [s, p, q] = duel('ninja', 'tank', 45);
      q.face = face; q.stats.thorns = 0; p.stats.crit = 0; p.active = 0;
      s.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons: BTN_PRIMARY }, idle]);
      return q.stats.maxHp - q.hp;
    };
    expect(hurt(0)).toBeGreaterThan(hurt(Math.PI) * 1.3);
  });
  it('a shield blocks them from the front', () => {
    const [s, p, q] = duel('tank', 'knight', 60);
    q.face = Math.PI;
    steps(s, 0.4, [idle, { mx: 0, my: 0, ax: -1, ay: 0, buttons: BTN_SECONDARY }]);
    const { hp } = q;
    s.strike(q, p.id, 20, p.x, p.y);
    expect(q.hp).toBe(hp);
  });
  it('units go for everybody but their owner', () => {
    const [s, p, q] = duel('engineer', 'tank', 180);
    addUnit(s, p, 'turret', p.x, p.y + 30, 1);
    steps(s, 2);
    expect(q.hp).toBeLessThan(q.stats.maxHp);
    expect(p.hp).toBe(p.stats.maxHp);
  });
  it('a dead owner does not stop anything: burning goes on without errors', () => {
    const [s, p, q] = duel('pyro', 'tank', 50);
    q.burn = 3; q.burnDps = 5; q.burnBy = p.id;
    forfeit(s, p);
    expect(() => steps(s, 1)).not.toThrow();
    arenaStep(s);
  });
});

describe('Arena online', () => {
  class Fake implements Link {
    backlog = 0;
    texts: any[] = [];
    last: Snapshot | null = null;
    seen: Snapshot[] = [];
    send(d: string | Uint8Array<ArrayBuffer>): void {
      if (typeof d === 'string') this.texts.push(JSON.parse(d)); else this.seen.push((this.last = decodeSnapshot(d.slice())));
    }
  }
  function host(settings = {}) {
    const room = new Room(() => 77), a = new Fake(), m = room.join(a, 'a', 1, ['tank']) as Exclude<ReturnType<Room['join']>, 'full'>;
    room.message(m, { t: 'settings', settings: { ...DEFAULT_SETTINGS, mode: 'arena', rounds: 3, ...settings } });
    return { room, a, m };
  }
  /** Ticks with inputs from these members */
  function tick(room: Room, seconds: number, ...present: { m: any; seq: { n: number } }[]): void {
    for (let i = 0; i < seconds * 60; i++) {
      for (const { m, seq } of present) if (m.link) room.input(m, encodeInput(++seq.n, m.own.map(() => idle)).slice());
      room.tick();
    }
  }

  it('settings are checked and those of older versions mean zombies', () => {
    expect(readSettings({ mode: 'arena', rounds: 5 })).toMatchObject({ mode: 'arena', rounds: 5 });
    expect(readSettings({ mode: 'chess', rounds: 4000 })).toMatchObject({ mode: 'waves', rounds: ARENA.usual });
    expect(readSettings({ friendlyFire: true, bots: 2 })).toMatchObject({ mode: 'waves', rounds: ARENA.usual, friendlyFire: true });
  });

  it('does not start with one player, but with a bot', () => {
    const { room, m } = host();
    room.message(m, { t: 'start' });
    expect(room.sim).toBeNull();
    room.message(m, { t: 'settings', settings: { ...DEFAULT_SETTINGS, mode: 'arena', rounds: 3, bots: [{ char: 'ninja', skill: 'easy' }] } });
    room.message(m, { t: 'start' });
    expect(room.sim?.arena?.rounds).toBe(3);
  });

  it('counts down before each round, and snapshots tell the standing', () => {
    const { room, a, m } = host(), b = new Fake(), n = room.join(b, 'b', 1, ['ninja']) as typeof m;
    room.message(m, { t: 'start' });
    expect(b.texts.find((x) => x.t === 'run')).toMatchObject({ mode: 'arena', rounds: 3, count: 2 });
    const present = [{ m, seq: { n: 0 } }, { m: n, seq: { n: 0 } }];
    tick(room, 1, ...present);
    expect(b.last!.pause).toMatchObject({ countdown: 3 });
    expect(room.sim!.arena!.t).toBe(0);
    tick(room, 2.5, ...present);
    expect(b.last!.pause).toBeNull();
    expect(b.last!.arena).toMatchObject({ rounds: 3, winner: -1, wins: [0, 0] });
    forfeit(room.sim!, room.sim!.players[0]!);
    tick(room, 0.5, ...present);
    expect(b.last!.arena).toMatchObject({ winner: 1, wins: [0, 1] });
    expect(a.seen.flatMap((s) => s.events).find((e) => e.t === 'frag')).toMatchObject({ player: 0, by: -1 });
    tick(room, ARENA.ending, ...present);
    room.message(m, { t: 'ready', pid: 0, on: true }); room.message(n, { t: 'ready', pid: 1, on: true });
    tick(room, 1, ...present);
    expect([room.sim!.wave, b.last!.pause?.countdown]).toEqual([2, 3]);
  });

  it('a pause holds the countdown, the clock and the ring, and after a minute somebody else can end it', () => {
    const { room, m } = host(), b = new Fake(), n = room.join(b, 'b', 1, ['ninja']) as typeof m, present = [{ m, seq: { n: 0 } }, { m: n, seq: { n: 0 } }];
    room.message(m, { t: 'start' });
    const s = room.sim!, still = () => [s.arena!.t, s.time, s.players.map((p) => p.hp)];
    // In the countdown of the round
    tick(room, 1, ...present);
    room.message(m, { t: 'pause', pid: 0, on: true });
    tick(room, 10, ...present);
    expect([s.arena!.t, b.last!.pause]).toEqual([0, { by: 0, countdown: 0, wait: PAUSE_SECONDS - 10 }]);
    room.message(m, { t: 'pause', pid: 0, on: false });
    tick(room, 3.2, ...present);
    expect(b.last!.pause).toBeNull();
    // While the ring closes, with somebody outside of it
    s.arena!.t = ARENA.ring.calm + 35;
    Object.assign(s.players[0]!, { x: 100, y: 100, invuln: 0 }); Object.assign(s.arena!, { x: 1500, y: 900 });
    tick(room, 1, ...present);
    expect(s.players[0]!.hp).toBeLessThan(s.players[0]!.stats.maxHp);
    room.message(m, { t: 'pause', pid: 0, on: true });
    const before = still();
    tick(room, PAUSE_SECONDS - 1, ...present);
    room.message(n, { t: 'continue', pid: 1 });
    tick(room, 0.5, ...present);
    expect(b.last!.pause).toMatchObject({ by: 0, countdown: 0 });
    tick(room, 1, ...present);
    room.message(n, { t: 'continue', pid: 1 });
    tick(room, COUNTDOWN_SECONDS - 0.2, ...present);
    expect([b.last!.pause?.countdown, still()]).toEqual([1, before]);
    tick(room, 1, ...present);
    expect(b.last!.pause).toBeNull();
    expect([s.arena!.t > (before[0] as number), s.players.every((p) => p.alive)]).toEqual([true, true]);
  });

  it('whoever loses the connection is out after a moment without a bot, and plays the next round after coming back', () => {
    const { room, m } = host(), b = new Fake(), c = new Fake(), n = room.join(b, 'b', 1, ['ninja']) as typeof m, o = room.join(c, 'c', 1, ['medic']) as typeof m;
    room.message(m, { t: 'start' });
    const present = [{ m, seq: { n: 0 } }, { m: n, seq: { n: 0 } }, { m: o, seq: { n: 0 } }];
    tick(room, 4, ...present);
    room.disconnect(n);
    tick(room, FORFEIT_SECONDS - 1, ...present);
    const p = room.sim!.players[1]!;
    expect([p.alive, p.x]).toEqual([true, p.px]);
    tick(room, 2, ...present);
    expect([p.alive, p.gone, room.sim!.phase]).toEqual([false, false, 'wave']);
    room.resume(new Fake(), 'b');
    tick(room, 1, ...present.slice(0, 1), present[2]!);
    expect(p.alive).toBe(false);
    forfeit(room.sim!, room.sim!.players[2]!);
    tick(room, ARENA.ending + 0.5, ...present);
    for (const [who, pid] of [[m, 0], [n, 1], [o, 2]] as const) room.message(who, { t: 'ready', pid, on: true });
    expect([room.sim!.wave, p.alive]).toEqual([2, true]);
    room.leave(n); room.leave(o);
    tick(room, ARENA.countdown + ARENA.ending + 1, present[0]!);
    expect(room.sim!.phase).toBe('over');
  });
});
