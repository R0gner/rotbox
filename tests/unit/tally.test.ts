import { describe, expect, it } from 'vitest';
import { botInput, botShop } from '../../src/sim/bot';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, Sim, type PlayerInput } from '../../src/sim/sim';
import { addTally, newTally, readTally, roundTally, type Source, type Tally } from '../../src/sim/tally';

/* eslint-disable @typescript-eslint/no-explicit-any */
const idle: PlayerInput = { mx: 0, my: 0, buttons: 0 };
/** An empty arena in the middle of a wave, the player looks to the right */
function arena(players = 1): Sim {
  const s = new Sim(3, players);
  s.map.solid.fill(0);
  s.barrels = [];
  s.toSpawn = 500;
  (s as any).spawnStep = () => {};
  for (const p of s.players) { p.face = 0; p.buttons = 0; p.stats.crit = 0; }
  return s;
}
const run = (s: Sim, ticks: number, buttons = 0) => { for (let i = 0; i < ticks; i++) s.step(s.players.map((p) => (p.id ? idle : { ...idle, buttons }))); };
const zombie = (s: Sim, dx: number, dy = 0, hp = 1e5) => { const p = s.players[0]!; s.spawnZombie(4, p.x + dx, p.y + dy, 0); const i = s.zn - 1; s.zhp[i] = s.zmax[i] = hp; s.zspd[i] = 0; s.zcd[i] = 1e6; };
const damage = (t: Tally) => Object.values(t.by).reduce((n, r) => n + r.damage, 0);

describe('Statistics', () => {
  it('count shots, hits and damage per weapon', () => {
    const s = arena(), p = s.players[0]!;
    zombie(s, 150);
    run(s, 60, BTN_PRIMARY);
    const hit = { ...p.round.by.pistol! };
    expect(hit.uses).toBeGreaterThan(2);
    expect(hit.hits).toBeGreaterThan(0);
    expect(hit.damage).toBeCloseTo(p.damage, 6);
    run(s, 60);
    p.face = Math.PI; // the other way there is nobody
    run(s, 60, BTN_PRIMARY);
    expect(p.round.by.pistol!.tries).toBeGreaterThan(hit.tries);
    run(s, 60);
    expect(p.round.by.pistol!.hits).toBeLessThan(p.round.by.pistol!.tries);
  });

  it('a bullet through several zombies is one hit, a shell counts every pellet', () => {
    const s = arena(), p = s.players[0]!;
    p.weapons[0] = { id: 'rifle', tier: 1 };
    s.fillWeapons(p);
    for (const x of [120, 200, 280]) zombie(s, x);
    run(s, 2, BTN_PRIMARY);
    run(s, 50);
    expect(p.round.by.rifle).toMatchObject({ uses: 1, tries: 1, hits: 1 });
    p.weapons[0] = { id: 'shotgun', tier: 1 };
    s.fillWeapons(p);
    run(s, 1, BTN_PRIMARY);
    expect(p.round.by.shotgun).toMatchObject({ uses: 1, tries: 8 });
  });

  it('know every source: knives, ram, turret, grenade, thorns and the powder keg', () => {
    const s = arena(), p = s.players[0]!;
    const use = (utility: any, special: any, button: number) => {
      p.abilities = [{ id: utility, tier: 3 }, { id: special, tier: 3 }];
      p.abilityCd = [0, 0];
      s.zn = 0;
      p.face = 0;
      run(s, 1);
      zombie(s, 90);
      run(s, 1, button);
      run(s, 90);
    };
    const got = (id: Source) => p.round.by[id]?.damage ?? 0;
    use('dash', 'knives', BTN_ABILITY2);
    use('ram', 'knives', BTN_ABILITY1);
    use('dash', 'turret', BTN_ABILITY2);
    s.units = [];
    use('dash', 'grenade', BTN_ABILITY2);
    for (const id of ['knives', 'ram', 'turret', 'grenade'] as const) expect(got(id), id).toBeGreaterThan(0);

    // Nobody owns the explosion of a keg, so it never counted for the score. The statistics know who set it up.
    const score = p.damage;
    use('dash', 'mine', BTN_ABILITY2);
    s.barrels[0]!.hp = 0;
    run(s, 30);
    expect(got('mine')).toBeGreaterThan(0);
    expect(p.damage).toBe(score);

    p.stats.thorns = 100;
    p.invuln = 0;
    s.zn = 0;
    zombie(s, 30);
    run(s, 3);
    expect(got('thorns')).toBeGreaterThan(0);
    expect(p.round.hurt).toBeGreaterThan(0);
  });

  it('health, coins and time', () => {
    const s = arena(), p = s.players[0]!;
    p.hp = 50;
    p.stats.regen = 6;
    run(s, 60);
    expect(p.round.regen).toBeCloseTo(6, 1);
    expect(p.round.time).toBeCloseTo(1, 1);
    p.stats.regen = 0;
    p.stats.lifesteal = 50;
    const before = p.hp;
    zombie(s, 150);
    run(s, 40, BTN_PRIMARY);
    expect(p.round.lifesteal).toBeCloseTo(p.hp - before, 6);
    (s as any).hurtPlayer(p, 20, 0, 0);
    expect(p.round.taken).toBeCloseTo(20, 5);
    const money = p.money;
    (s as any).openShop();
    expect(p.last.coins).toBeCloseTo(p.money - money, 5);
    expect(p.last.taken).toBeCloseTo(20, 5);
    expect(p.round).toEqual(newTally());
    p.money = 999;
    p.hp = 10;
    s.heal(0);
    expect(p.last.medkit).toBeCloseTo(35, 5);
  });

  it('the last wave and the whole run belong together', () => {
    const s = new Sim(7, 2), sum = [newTally(), newTally()];
    s.god = true;
    for (let t = 0, wave = 0; t < 40000 && s.wave < 4; t++) {
      s.events = [];
      if (s.phase !== 'shop') { s.step(s.players.map((p) => botInput(s, p.id))); continue; }
      if (wave !== s.wave) { wave = s.wave; s.players.forEach((p, i) => { addTally(sum[i]!, p.last); expect(damage(p.last)).toBeGreaterThan(0); }); }
      s.players.forEach((p) => { p.hp = p.stats.maxHp; botShop(s, p.id); });
    }
    expect(s.wave).toBe(4);
    s.players.forEach((p, i) => {
      expect(p.total).toEqual(sum[i]);
      // Everything on the score is in the statistics
      expect(damage(p.total) + damage(p.round)).toBeGreaterThanOrEqual(p.damage - 0.01);
      const kills = Object.values(p.total.by).reduce((n, r) => n + r.kills, 0) + Object.values(p.round.by).reduce((n, r) => n + r.kills, 0);
      expect(kills).toBeGreaterThanOrEqual(p.kills);
    });
  });

  it('a prediction on a client counts nothing', () => {
    const s = arena(), p = s.players[0]!;
    s.replica = true;
    p.hp = 50;
    p.stats.regen = 5;
    zombie(s, 100);
    for (let i = 0; i < 40; i++) { s.predict(0, { ...idle, buttons: BTN_PRIMARY | BTN_ABILITY2 }, i % 2 === 0); s.stepReplica(new Set([0])); }
    expect(p.round).toEqual(newTally());
  });

  it('survive saving, and saves from before start at zero', () => {
    const s = arena();
    zombie(s, 150);
    run(s, 30, BTN_PRIMARY);
    (s as any).openShop();
    const data = JSON.parse(JSON.stringify(saveSim(s)));
    expect(loadSim(data)!.players[0]!.last).toEqual(s.players[0]!.last);
    for (const k of ['round', 'last', 'total']) delete data.players[0][k];
    delete data.bullets.bsource;
    const old = loadSim(data)!;
    expect(old.players[0]!.last).toEqual(newTally());
    // Something a later version does not know is no reason to lose the run
    expect(readTally({ taken: 'much', coins: 5, by: { laser: { damage: 3 }, pistol: { damage: 4 } } })).toEqual({ ...newTally(), coins: 5, by: { pistol: { damage: 4, kills: 0, uses: 0, tries: 0, hits: 0 } } });
    expect(roundTally({ ...newTally(), taken: 1.2345 }).taken).toBe(1.2);
  });
});
