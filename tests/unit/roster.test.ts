import { describe, expect, it } from 'vitest';
import { helps } from '../../src/sim/benefit';
import { CHARACTERS, ITEMS, UNITS, WEAPONS, fits, isPrize, type CharacterId, type ItemId, type WeaponId } from '../../src/sim/content';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim, type Offer } from '../../src/sim/sim';
import { addUnit, addZone } from '../../src/sim/units';

const IDLE = { mx: 0, my: 0, buttons: 0 };
const item = (id: ItemId): Offer => ({ kind: 'item', id, rarity: 0, price: 0, sold: false });

/** A wave in which nothing spawns, far from everything solid */
function arena(char: CharacterId): Sim {
  const s = new Sim(3, 1, { characters: [char] }), p = s.players[0]!;
  s.startWave();
  s.toSpawn = 0;
  p.x = p.px = 900; p.y = p.py = 700;
  s.spawnZombie(0, 2350, 1550, 0); // far away, keeps the wave going
  s.zstun[0] = 1e9;
  return s;
}
const run = (s: Sim, ticks: number) => { for (let i = 0; i < ticks; i++) s.step([IDLE]); };

describe('restrictions', () => {
  it('every character starts with weapons that fit', () => {
    for (const [id, c] of Object.entries(CHARACTERS) as [CharacterId, (typeof CHARACTERS)[CharacterId]][]) c.weapons.forEach((w, slot) => expect(fits(id, slot as 0 | 1, w), `${id} ${w}`).toBe(true));
  });
  it('the shop only offers what fits, and puts it where it fits', () => {
    for (const char of Object.keys(CHARACTERS) as CharacterId[]) {
      const s = new Sim(5, 1, { characters: [char] }), p = s.players[0]!;
      s.phase = 'shop';
      p.money = 1e6;
      for (let n = 0; n < 60; n++) {
        p.rerolls = 0;
        s.reroll(0);
        for (const [i, o] of p.offers.entries()) {
          if (o.kind !== 'weapon') continue;
          expect(fits(char, 0, o.id) || fits(char, 1, o.id), `${char} ${o.id}`).toBe(true);
          s.buy(0, i, (n % 2) as 0 | 1);
        }
        p.weapons.forEach((w, slot) => expect(fits(char, slot as 0 | 1, w.id), `${char} ${w.id}`).toBe(true));
      }
    }
  });
});

describe('offers without any use', () => {
  it('are refused and cost nothing', () => {
    const s = new Sim(5, 1, { characters: ['gunner'] }), p = s.players[0]!;
    s.phase = 'shop';
    p.money = 500;
    p.offers = [{ ...item('gloves'), price: 5 }];
    expect([s.heal(0), s.buy(0, 0), p.money]).toEqual([false, false, 500]);
    p.hp -= 1;
    expect(s.heal(0)).toBe(true);
  });
  it('one useful effect is enough', () => {
    const gunner = new Sim(1, 1, { characters: ['gunner'] }).players[0]!, knight = new Sim(1, 1, { characters: ['knight'] }).players[0]!;
    expect(helps(gunner, item('gloves'))).toBe(false); // only melee
    expect(helps(gunner, item('spring'))).toBe(true); // melee and knockback
    expect(helps(knight, item('scope'))).toBe(false); // only ranged
    expect(helps(knight, item('sniper'))).toBe(true); // ranged and critical hits
    expect(helps(knight, item('pouch'))).toBe(false); // ammunition
    expect(helps(knight, item('supply'))).toBe(false);
  });
  it('everything is of use to somebody', () => {
    const all = (Object.keys(CHARACTERS) as CharacterId[]).map((char) => new Sim(1, 1, { characters: [char] }).players[0]!);
    for (const id of Object.keys(ITEMS) as ItemId[]) expect(all.some((p) => helps(p, item(id))), id).toBe(true);
    // Those out of crates are never offered
    for (const id of (Object.keys(WEAPONS) as WeaponId[]).filter((w) => !isPrize(w))) expect(all.some((p) => helps({ ...p, weapons: [{ id: 'vulcan', tier: 1 }, { id: 'vulcan', tier: 1 }] }, { kind: 'weapon', id })), id).toBe(true);
  });
});

describe('units', () => {
  it('turrets stay, also into the next wave, and there can be any number of them', () => {
    const s = arena('engineer'), p = s.players[0]!;
    for (let n = 0; n < 12; n++) addUnit(s, p, 'turret', p.x + 80 + (n % 4) * 60, p.y + Math.floor(n / 4) * 60, 1);
    expect(s.units.length).toBe(12);
    const there = s.units.map((u) => u.id);
    run(s, 60 * 30);
    s.startWave();
    expect(s.units.map((u) => u.id)).toEqual(there);
  });
  it('zombies tear a wall down, bullets too, and nobody walks through', () => {
    const s = arena('builder'), p = s.players[0]!, wall = addUnit(s, p, 'wall', p.x + 60, p.y, 1)!;
    s.spawnZombie(0, wall.x + 30, wall.y, 0);
    for (let i = 0; i < 60; i++) s.step([{ mx: 1, my: 0, buttons: 0 }]);
    expect(p.x).toBeLessThan(wall.x - 30);
    const bitten = wall.hp;
    expect(bitten).toBeLessThan(wall.max);
    s.spawnBullet(p.x, p.y, 0, 900, 1, 50, 0, 0, 0, 0, false, false, 0);
    run(s, 10);
    expect(wall.hp).toBeLessThan(bitten - 45);
    wall.hp = 0.01;
    run(s, 5);
    expect(s.units.length).toBe(0);
  });
  it('spikes hurt and slow down', () => {
    const s = arena('builder'), p = s.players[0]!;
    addZone(s, p, 'spikes', p.x + 200, p.y, 1);
    s.spawnZombie(4, p.x + 200, p.y, 0);
    const i = s.zn - 1, hp = s.zhp[i]!;
    run(s, 20);
    expect(s.zslow[i]).toBe(0.5);
    expect(s.zhp[i]).toBeLessThan(hp);
  });
  it('are part of a save', () => {
    const s = arena('hunter'), p = s.players[0]!;
    addUnit(s, p, 'dog', p.x, p.y, 1);
    addZone(s, p, 'fire', p.x, p.y, 1);
    const again = loadSim(JSON.parse(JSON.stringify(saveSim(s))));
    expect(again?.units).toEqual(s.units);
    expect(again?.zones).toEqual(s.zones);
  });
  it('a save from before units still loads', () => {
    const old = JSON.parse(JSON.stringify(saveSim(arena('engineer')))) as Record<string, unknown>;
    delete old.units; delete old.zones; delete old.nextUnit;
    old.turrets = [{ x: 1, y: 1, face: 0, life: 3, cd: 0, power: 1, owner: 0 }];
    expect(loadSim(old)?.units).toEqual([]);
  });
});
