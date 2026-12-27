import { describe, expect, it } from 'vitest';
import { BURN, FIRE, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { decodeSnapshot, encodeSnapshot, Writer } from '../../../src/net/protocol';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim } from '../../../src/sim/sim';
import { SOURCE } from '../../../src/sim/tally';
import { addZone } from '../../../src/sim/units';

const IDLE = { mx: 0, my: 0, buttons: 0 };

/** A wave in which nothing spawns, far from everything solid */
function arena(char: CharacterId = 'pyro'): Sim {
  const s = new Sim(3, 1, { characters: [char] }), p = s.players[0]!;
  for (const a of p.abilities) a.tier = 3; // as strong as its numbers in content.ts say
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  s.map.solid.fill(0);
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  zombie(s, 1e5, 1e5); // keeps the wave going
  run(s, 1); // buttons held at the start of a wave do not count
  return s;
}
/** A zombie that stands still and does not die of a few hits */
function zombie(s: Sim, x: number, y: number, hp = 1000, type = 0): number {
  s.spawnZombie(type, x, y, 0);
  const i = s.zn - 1;
  s.zstun[i] = 1e9; s.zhp[i] = s.zmax[i] = hp;
  return i;
}
const run = (s: Sim, ticks: number, input = IDLE) => { for (let i = 0; i < ticks; i++) s.step([input]); };
const use = (s: Sim, id: WeaponId) => { const p = s.players[0]!; p.weapons[0] = { id, tier: 1 }; s.fillWeapons(p); p.swap = 0; };

describe('burning', () => {
  it('goes on after the hit and ends', () => {
    const s = arena(), i = zombie(s, 960, 700);
    use(s, 'torch');
    run(s, 1, { ...IDLE, buttons: BTN_PRIMARY });
    const after = s.zhp[i]!;
    run(s, 60);
    expect(s.zhp[i]).toBeLessThan(after);
    run(s, 180);
    expect(s.zburn[i]).toBe(0);
  });
  it('is passed on by touch, but not without end', () => {
    const s = arena('survivor'), line = Array.from({ length: 8 }, (_, n) => zombie(s, 500 + n * 28, 400));
    s.hurtZombie(line[0]!, 1, 0, 0, 0, false, false, 0); // a pistol does not burn
    expect(s.zburn[line[0]!]).toBe(0);
    use(s, 'torch');
    s.players[0]!.x = 500; s.players[0]!.y = 440; s.players[0]!.face = -Math.PI / 2;
    const lit = new Set<number>();
    for (let t = 0; t < 900; t++) {
      if (t === 0) addZone(s, s.players[0]!, 'fire', 470, 400, 1)!.life = 0.1;
      run(s, 1);
      for (const i of line) if (s.zburn[i]! > 0) lit.add(i);
    }
    expect(lit.size).toBeGreaterThan(1);
    expect(lit.size).toBeLessThan(line.length);
    expect(line.every((i) => s.zburn[i] === 0)).toBe(true);
  });
  it('the pyro does more damage to whoever burns', () => {
    const s = arena(), i = zombie(s, 960, 700);
    s.zburn[i] = 1;
    s.hurtZombie(i, 100, 0, 0, 0, false, false, 0);
    expect(s.zhp[i]).toBeCloseTo(1000 - 100 * FIRE.bonus);
  });
  it('the longer a zombie burns, the less fire does to it, no matter whose or which', () => {
    const s = arena('survivor'), seconds = FIRE.char.most, taken = (source: number, flame: boolean, char: number) => {
      const i = zombie(s, 1200, 900);
      s.zchar[i] = char;
      s.hurtZombie(i, 100, 0, 0, 0, false, flame, source);
      return 1000 - s.zhp[i]!;
    };
    s.wave = FIRE.char.full;
    for (const id of ['torch', 'flaregun', 'molotov', 'inferno', 'firehose', 'firedash'] as const) {
      expect(taken(SOURCE[id], false, 0), id).toBeCloseTo(100);
      expect(taken(SOURCE[id], false, seconds), id).toBeCloseTo(100 * FIRE.char.least);
    }
    // The flame tower and the dog say so themselves
    expect(taken(SOURCE.turret, true, seconds)).toBeCloseTo(100 * FIRE.char.least);
    expect(taken(SOURCE.turret, false, seconds)).toBeCloseTo(100);
    expect(taken(SOURCE.pistol, false, seconds)).toBeCloseTo(100);
    s.wave = FIRE.char.from;
    expect(taken(SOURCE.inferno, true, seconds)).toBeCloseTo(100);
  });
  it('a zombie counts how long it has burned and forgets it without flames', () => {
    const s = arena(), i = zombie(s, 1200, 900);
    s.zburn[i] = 2;
    run(s, 60);
    expect(s.zchar[i]).toBeCloseTo(1);
    s.zburn[i] = 0;
    run(s, 30);
    expect(s.zchar[i]).toBeCloseTo(1 - 0.5 * FIRE.char.cool);
    run(s, 60);
    expect(s.zchar[i]).toBe(0);
  });
  it('is saved, and old saves load without it', () => {
    const s = arena(), i = zombie(s, 960, 700);
    s.zburn[i] = 2; s.zbdps[i] = 5;
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    expect(loadSim(data)!.zburn[i]).toBe(2);
    for (const k of ['zburn', 'zbdps', 'zbown', 'zbsrc', 'zbgen', 'zchar']) delete data.zombies[k];
    expect(loadSim(data)!.zburn[i]).toBe(0);
  });
  it('is sent to clients', () => {
    const s = arena(), i = zombie(s, 960, 700);
    s.zburn[i] = 2;
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s, { frame: 1, ack: 0, shopLeft: 0, area: { l: 0, r: 2000, t: 0, b: 2000 }, bots: new Set(), events: [{ t: 'ignite', x: 1, y: 2, r: 68, big: true }], own: new Set() }));
    expect(snap.zflags[0]! & 128).toBe(128);
    expect(snap.events[0]).toMatchObject({ t: 'ignite', r: 68, big: true });
  });
});

describe('weapons', () => {
  it('a flare sets the target and the ground on fire', () => {
    const s = arena(), i = zombie(s, 1050, 700);
    use(s, 'flaregun');
    run(s, 1, { ...IDLE, buttons: BTN_PRIMARY });
    run(s, 30);
    expect(s.zburn[i]).toBeGreaterThan(0);
    expect(s.zones.map((z) => z.kind)).toContain('embers');
  });
  it('a molotov flies over the first zombie in the way to the one it is aimed at, and leaves a puddle', () => {
    const s = arena(), side = zombie(s, 960, 760), i = zombie(s, 1100, 700);
    use(s, 'molotov');
    run(s, 1, { ...IDLE, buttons: BTN_PRIMARY });
    run(s, 60);
    const oil = s.zones.find((z) => z.kind === 'oil')!;
    expect(Math.abs(oil.x - 1100)).toBeLessThan(40);
    expect(s.zburn[i]).toBeGreaterThan(0);
    expect(s.zhp[side]).toBe(1000);
  });
  it('the dragon cannon leaves napalm along the way and at the end', () => {
    const s = arena();
    use(s, 'dragon');
    run(s, 1, { ...IDLE, buttons: BTN_PRIMARY });
    run(s, 60);
    expect(s.zones.filter((z) => z.kind === 'napalm').length).toBeGreaterThan(4);
  });
  it('every fire weapon and ability has its numbers', () => {
    for (const id of ['sprayer', 'flamer', 'torch', 'flaregun', 'molotov', 'dragon', 'inferno', 'firedash'] as const) expect(BURN[id]!.dps).toBeGreaterThan(0);
  });
});

describe('abilities', () => {
  it('the fire dash leaves a trail from start to end, longer with upgrades', () => {
    const reach = (tier: number) => {
      const s = arena(), p = s.players[0]!;
      p.abilities[0].tier = tier;
      run(s, 1, { mx: 1, my: 0, buttons: BTN_ABILITY1 });
      run(s, 30);
      const xs = s.zones.filter((z) => z.kind === 'trail').map((z) => z.x);
      expect(xs.length).toBeGreaterThan(4);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(reach(3)).toBeGreaterThan(130);
    expect(reach(5)).toBeGreaterThan(reach(3) + 30);
  });
  it('the fire dash leaves the same trail for whoever has it, also with a bow in hand', () => {
    const trail = (char: CharacterId) => {
      const s = arena(char), p = s.players[0]!;
      p.abilities[0] = { id: 'firedash', tier: 2 };
      run(s, 5, { mx: 0, my: 0, buttons: BTN_PRIMARY });
      run(s, 1, { mx: 1, my: 0, buttons: BTN_PRIMARY | BTN_ABILITY1 });
      run(s, 30);
      return s.zones.filter((z) => z.kind === 'trail').map((z) => Math.round(z.x - 900));
    };
    const own = trail('pyro');
    expect(own.length).toBeGreaterThan(4);
    for (const char of ['survivor', 'hunter', 'knight', 'gunner'] as const) expect(trail(char), char).toEqual(own);
  });
  it('drawing a bow or another dash leaves no fire', () => {
    const s = arena('hunter');
    run(s, 40, { ...IDLE, buttons: BTN_PRIMARY });
    run(s, 1, { ...IDLE, buttons: BTN_ABILITY1 });
    run(s, 30);
    expect(s.zones.filter((z) => z.kind === 'trail')).toEqual([]);
  });
  it('the inferno runs outwards and hits everything once, further with upgrades', () => {
    const cast = (tier: number) => {
      const s = arena(), p = s.players[0]!, near = zombie(s, 980, 700), far = zombie(s, 900, 910), out = zombie(s, 900, 405);
      p.abilities[1].tier = tier;
      run(s, 1, { ...IDLE, buttons: BTN_ABILITY2 });
      const early = s.zhp[far]!;
      run(s, 90);      expect(s.zburn[near]).toBeGreaterThan(0);
      return { early, far: s.zhp[far]!, out: s.zhp[out]! };
    };
    const one = cast(3), three = cast(5);
    expect(one.early).toBe(1000);
    expect(one.far).toBeLessThan(1000);
    expect(one.out).toBe(1000);
    expect(three.out).toBeLessThan(1000);
  });
});

describe('fireproof', () => {
  it('barrels and bloaters hurt less, own kind of explosions not at all', () => {
    const taken = (char: CharacterId, hurts: boolean) => {
      const s = arena(char), p = s.players[0]!, hp = p.hp;
      s.explode(p.x + 20, p.y, 100, 60, -1, hurts, 0);
      return hp - p.hp;
    };
    expect(taken('pyro', true)).toBeGreaterThan(0);
    expect(taken('pyro', true)).toBeLessThan(taken('survivor', true) / 2);
    expect(taken('pyro', false)).toBe(0);
  });
});
