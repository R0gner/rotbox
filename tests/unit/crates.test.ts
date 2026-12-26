/** Crates: when they come, what is in them, and that the own weapons come back exactly as they were, whatever happens in between. */
import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot, slowState } from '../../src/net/protocol';
import { Bots } from '../../src/sim/bot';
import { CHARACTERS, CRATES, PRIZES, PRIZE_CLASSES, WEAPONS, capacity, classOf, cratePower, isPrize, weapon, type CharacterId, type WeaponId } from '../../src/sim/content';
import { lend, ownArms, planCrates, prizeOdds, stepCrates, takeBack, type Crate, type Find } from '../../src/sim/crates';
import { giveWeapon, openLab, refill } from '../../src/sim/lab';
import { loadSim, saveSim } from '../../src/sim/save';
import { BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, Sim, TICK, type Player, type PlayerInput } from '../../src/sim/sim';
import { scene } from './levels/scene';

const ALL = PRIZE_CLASSES.flatMap((c) => PRIZES[c] as readonly WeaponId[]);
const SECOND = Math.round(1 / TICK);
const input = (buttons = 0): PlayerInput => ({ mx: 0, my: 0, ax: 1, ay: 0, buttons });
/** Everything about the own weapons, as somebody could notice it */
const arms = (p: Player) => { const { weapons, ammo, reload, reload2, weaponCd, beat, active } = ownArms(p); return JSON.stringify([weapons, ammo, reload, reload2, weaponCd, beat, active]); };
/** A field on which nothing comes by itself */
function quiet(char: CharacterId = 'survivor') {
  const s = scene(char, {});
  s.sim.arrivals = [];
  s.run(1);
  return s;
}
const crateAt = (x: number, y: number, kind: Crate['kind'] = 'weapon'): Crate => ({ x, y, hp: CRATES.health, kind });
const findAt = (x: number, y: number, kind: Find['kind'] = 'prize'): Find => ({ x, y, kind, life: 5 });

describe('Crates', () => {
  it('come once in a wave, from the third one on twice, and never close to anybody', () => {
    for (const [wave, most] of [[1, 1], [2, 1], [3, 2], [9, 2]] as const) for (let seed = 1; seed <= 8; seed++) {
      const s = new Sim(seed, 4);
      s.wave = wave;
      planCrates(s);
      let weapons = 0;
      for (let n = 0; n < 120 * SECOND; n++) {
        s.events = [];
        stepCrates(s);
        for (const e of s.events) if (e.t === 'crate') {
          if (e.kind !== 'medical') weapons++;
          for (const p of s.players) expect(Math.hypot(p.x - e.x, p.y - e.y)).toBeGreaterThan(200);
        }
      }
      expect(weapons, `wave ${wave}`).toBe(most);
    }
  });

  it('bring hearts in about every second wave, and rather when somebody is hurt', () => {
    const share = (health: number) => {
      let came = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const s = new Sim(seed, 2);
        s.players[1]!.hp *= health;
        for (let n = 0; n < 60 * SECOND; n++) stepCrates(s);
        came += Number(s.crates.some((c) => c.kind === 'medical'));
      }
      return came / 200;
    };
    expect(share(1)).toBeGreaterThan(0.25);
    expect(share(1)).toBeLessThan(0.5);
    expect(share(0.1)).toBeGreaterThan(share(1) + 0.25);
  });

  it('do not come in the arena or in the lab', () => {
    const arena = new Sim(1, 2, { mode: 'arena', rounds: 3 }), lab = new Sim(1, 1);
    openLab(lab);
    for (const s of [arena, lab]) { planCrates(s); expect(s.arrivals).toEqual([]); }
  });

  it('are in the way, break after a few shots and leave a question mark', () => {
    const { sim, p, run } = quiet();
    sim.crates = [crateAt(p.x + 60, p.y)];
    for (let n = 0; n < SECOND; n++) sim.step([{ ...input(), mx: 1 }]);
    expect(p.x).toBeLessThan(sim.crates[0]!.x - 20);
    // From a distance, otherwise it would be taken at once
    p.x = p.px = sim.crates[0]!.x - 160;
    run(2 * SECOND, BTN_PRIMARY);
    expect(sim.crates).toEqual([]);
    expect(sim.finds.map((f) => f.kind)).toEqual(['prize']);
  });

  it('break under a blade as well', () => {
    const { sim, p, run } = quiet('ninja');
    p.weapons[0] = { id: 'machete', tier: 1 };
    sim.crates = [crateAt(p.x + 42, p.y)];
    run(3 * SECOND, BTN_PRIMARY);
    expect(sim.crates).toEqual([]);
  });

  it('are gone when the wave is over, with everything that lies around', () => {
    const { sim, p } = quiet();
    const before = arms(p);
    sim.crates = [crateAt(100, 100)]; sim.finds = [findAt(300, 300)];
    lend(sim, p, 'railgun');
    sim.openShop();
    expect([sim.crates, sim.finds, sim.arrivals, p.aside, arms(p)]).toEqual([[], [], [], null, before]);
  });
});

describe('Hearts', () => {
  it('heal only whoever takes them, a little each, and stay for those who need them', () => {
    const { sim, p, run, events } = quiet(), full = p.stats.maxHp;
    sim.finds = [findAt(p.x, p.y, 'heart')];
    run(5);
    expect(sim.finds, 'nobody is hurt').toHaveLength(1);
    p.hp = full / 2;
    run(1);
    expect(sim.finds).toEqual([]);
    expect(p.hp / full).toBeCloseTo(0.5 + CRATES.heal, 2);
    expect(events.filter((e) => e.t === 'healed')).toHaveLength(1);
  });

  it('are three, and disappear after ten seconds', () => {
    const { sim, run } = quiet();
    sim.crates = [{ ...crateAt(300, 300, 'medical'), hp: 0 }];
    run(1);
    expect(sim.finds.map((f) => f.kind)).toEqual(['heart', 'heart', 'heart']);
    run(Math.round(9.8 * SECOND));
    expect(sim.finds).toHaveLength(3);
    run(Math.round(0.4 * SECOND));
    expect(sim.finds).toEqual([]);
  });
});

describe('The draw', () => {
  it('is about as often great, fine and rubbish as planned, and luck helps a little', () => {
    const { great, fine, rubbish } = prizeOdds(0);
    expect([great, fine, rubbish]).toEqual([35, 40, 25]);
    for (const luck of [-200, -10, 0, 30, 500]) {
      const odds = prizeOdds(luck);
      expect(odds.great + odds.fine + odds.rubbish).toBeCloseTo(100);
      expect(Math.min(...Object.values(odds))).toBeGreaterThan(5);
    }
    expect(prizeOdds(30).great).toBeGreaterThan(great);
    const count = { great: 0, fine: 0, rubbish: 0 }, { sim, p } = quiet();
    for (let n = 0; n < 1500; n++) {
      sim.finds = [findAt(p.x, p.y)];
      p.reel = 0;
      stepCrates(sim);
      count[classOf(p.prize!)]++;
      p.reel = 0; p.prize = null;
      sim.events = [];
    }
    for (const c of PRIZE_CLASSES) expect(Math.abs((count[c] / 1500) * 100 - prizeOdds(p.stats.luck)[c]), c).toBeLessThan(5);
  });

  it('shows only after a moment what it is', () => {
    const { sim, p, run, events } = quiet();
    sim.finds = [findAt(p.x, p.y)];
    run(2);
    expect([p.aside, p.reel > 0, events.some((e) => e.t === 'reel'), events.some((e) => e.t === 'prize')]).toEqual([null, true, true, false]);
    run(Math.ceil(CRATES.reel * SECOND));
    expect(p.weapons.map((w) => isPrize(w.id))).toEqual([true, true]);
    expect(events.filter((e) => e.t === 'prize')).toHaveLength(1);
  });

  it('is the only way to get one: neither characters nor shops have them', () => {
    for (const c of Object.values(CHARACTERS)) expect([...c.weapons.filter((w) => isPrize(w)), ...c.slots.flat().filter((s) => (s as string) === 'crate')]).toEqual([]);
    for (let seed = 1; seed <= 25; seed++) {
      const s = new Sim(seed, 4);
      s.wave = seed;
      s.openShop();
      for (const p of s.players) for (const o of p.offers) if (o.kind === 'weapon') expect(isPrize(o.id)).toBe(false);
    }
    expect(ALL.toSorted()).toEqual((Object.keys(WEAPONS) as WeaponId[]).filter(isPrize).toSorted());
  });
});

describe('A weapon out of a crate', () => {
  it('fires with both buttons, never reloads, and then the own weapons are back as they were', () => {
    for (const id of ALL) for (const button of [BTN_PRIMARY, BTN_SECONDARY]) {
      const { sim, p, run, events } = quiet();
      p.ammo[0] = 7;
      const before = arms(p);
      lend(sim, p, id);
      expect(p.ammo[0], id).toBe(capacity(id));
      run(5, BTN_RELOAD);
      let last = 0, ticks = 0;
      for (; p.aside && ticks < 40 * SECOND; ticks++) { last = p.ammo[0]; run(1, button); }
      expect([last, p.aside], `${id} is used up`).toEqual([0, null]);
      expect(events.some((e) => e.t === 'reload' || e.t === 'dry'), id).toBe(false);
      expect(events.filter((e) => e.t === 'spent'), id).toHaveLength(1);
      expect(arms(p), id).toBe(before);
      // Rubbish does not get in the way for long
      if (classOf(id) === 'rubbish') expect(ticks * TICK, id).toBeLessThan(7);
    }
  });

  it('comes in place of a fixed tool as well, and gives it back', () => {
    for (const char of ['builder', 'medic', 'necromancer', 'gunner'] as const) {
      const { sim, p, run } = quiet(char), before = arms(p);
      lend(sim, p, 'waterpistol');
      for (let n = 0; p.aside && n < 20 * SECOND; n++) run(1, BTN_PRIMARY | BTN_SECONDARY);
      expect(arms(p), char).toBe(before);
    }
  });

  it('is as strong in the hands of everybody, and stronger in later waves', () => {
    const hit = (char: CharacterId, id: WeaponId, wave = 1, ranged = 0) => {
      const { sim, p, run, dummy, hp } = quiet(char), z = dummy(p.x + 60, p.y, 1e6, 4);
      Object.assign(p.stats, { ranged, melee: ranged, damage: ranged, attackSpeed: ranged });
      sim.wave = wave;
      lend(sim, p, id);
      run(Math.round(0.6 * SECOND), BTN_PRIMARY);
      return 1e6 - hp(z);
    };
    for (const id of ['railgun', 'buzzsaw', 'chicken'] as const) {
      const usual = hit('survivor', id);
      expect(usual, id).toBeGreaterThan(0);
      expect([hit('knight', id), hit('gunner', id), hit('vampire', id, 1, 80)].map((d) => Math.round(d)), id).toEqual([usual, usual, usual].map((d) => Math.round(d)));
      expect(hit('survivor', id, 12) / usual, id).toBeCloseTo(cratePower(12) / cratePower(1), 1);
    }
  });

  it('goes away with whoever holds it, and another one replaces it', () => {
    const { sim, p, run } = quiet(), before = arms(p);
    lend(sim, p, 'vulcan');
    lend(sim, p, 'tesla');
    expect([p.weapons[0].id, p.ammo[0]]).toEqual(['tesla', capacity('tesla')]);
    sim.god = false;
    p.hp = 0.1; p.stats.secondWind = 0;
    sim.hurtPlayer(p, 1e4, 0, 0);
    run(1);
    expect([p.alive, p.aside, arms(p)]).toEqual([false, null, before]);
  });

  it('is there again after loading, together with crates and what lies around', () => {
    const { sim, p } = quiet(), before = arms(p);
    sim.crates = [crateAt(200, 200, 'medical')]; sim.finds = [findAt(400, 400)]; sim.arrivals = [{ kind: 'weapon', wait: 3 }];
    lend(sim, p, 'bazooka');
    p.ammo[0] = 3;
    const again = loadSim(JSON.parse(JSON.stringify(saveSim(sim))))!, q = again.players[0]!;
    expect([q.weapons[0].id, q.ammo[0], arms(q)]).toEqual(['bazooka', 3, before]);
    expect([again.crates, again.finds, again.arrivals]).toEqual([sim.crates, sim.finds, sim.arrivals]);
    takeBack(again, q);
    expect([q.aside, arms(q)]).toEqual([null, before]);
  });

  it('does not stop a save from before there were crates', () => {
    const data = JSON.parse(JSON.stringify(saveSim(quiet().sim)));
    for (const k of ['crates', 'finds', 'arrivals']) delete data[k];
    for (const k of ['aside', 'reel', 'prize']) delete data.players[0][k];
    const s = loadSim(data)!;
    expect([s.crates, s.finds, s.arrivals, s.players[0]!.aside, s.players[0]!.reel, s.players[0]!.prize]).toEqual([[], [], [], null, 0, null]);
  });

  it('stays full with unlimited ammunition in the lab, until something else is chosen', () => {
    const s = new Sim(1, 1), p = s.players[0]!;
    openLab(s);
    const before = JSON.stringify(p.weapons);
    giveWeapon(s, 0, 1, 'blunderbuss', 3);
    expect(p.weapons.map((w) => [w.id, w.tier])).toEqual([['blunderbuss', 1], ['blunderbuss', 1]]);
    p.ammo[0] = 2;
    refill(s, 0);
    expect(p.ammo[0]).toBe(capacity('blunderbuss'));
    s.lab!.unlimited = true;
    for (let n = 0; n < 10 * SECOND; n++) s.step([input(BTN_PRIMARY)]);
    expect(p.weapons[0].id).toBe('blunderbuss');
    giveWeapon(s, 0, 0, 'pistol', 1);
    expect([p.aside, p.weapons[0].id, JSON.stringify(p.weapons[1])]).toEqual([null, 'pistol', JSON.stringify(JSON.parse(before)[1])]);
  });
});

describe('Online', () => {
  it('crates, question marks and hearts arrive, and so does what happens to them', () => {
    const { sim, p } = quiet(), area = { l: -9e3, r: 9e3, t: -9e3, b: 9e3 };
    sim.crates = [crateAt(200, 240), crateAt(700, 300, 'medical')]; sim.finds = [findAt(400, 420), findAt(500, 520, 'heart')];
    p.reel = 0.4;
    sim.events = [{ t: 'crate', kind: 'medical', x: 700, y: 300, open: true }, { t: 'reel', player: 0 }, { t: 'prize', player: 0, weapon: 'tesla' }, { t: 'spent', player: 0 }];
    const d = decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 1, shopLeft: 0, pause: null, asked: 0, bots: new Set(), own: new Set(), area, events: sim.events }));
    const place = (o: { x: number; y: number; kind: string }) => [Math.round(o.x), Math.round(o.y), o.kind];
    expect(d.crates.map(place)).toEqual(sim.crates.map(place));
    expect(d.finds.map(place)).toEqual(sim.finds.map(place));
    expect(d.players[0]!.reel).toBeCloseTo(0.4, 1);
    expect(d.events.map((e) => e.t)).toEqual(['crate', 'reel', 'prize', 'spent']);
    expect(d.events[2]).toMatchObject({ player: 0, weapon: 'tesla' });
  });

  it('the prediction fires a weapon out of a crate like the server', () => {
    for (const id of ['vulcan', 'bazooka', 'tesla', 'chicken'] as const) for (const char of ['survivor', 'gunner', 'builder'] as const) {
      const a = quiet(char), b = quiet(char);
      for (const s of [a, b]) lend(s.sim, s.p, id);
      b.sim.replica = true;
      for (let t = 0; t < 90; t++) {
        const press = { ...input((t % 30 < 20 ? BTN_PRIMARY : 0) | (t % 50 > 35 ? BTN_SECONDARY : 0)), mx: 1 };
        a.sim.step([press]);
        b.sim.predict(0, press, false);
        if (!a.p.aside) break;
        const of = (p: Player) => [p.x, p.y, p.ammo[0], p.weaponCd, p.active, p.weapons[0].id].map((v) => (typeof v === 'number' ? v.toFixed(4) : v));
        expect(of(b.p), `${id} ${char} ${t}`).toEqual(of(a.p));
      }
      // What was set aside belongs to the slow part of the state
      expect(slowState(a.p).aside).toEqual(a.p.aside);
    }
  });
});

describe('Computer players', () => {
  it('fetch what is in a crate when nothing presses them', () => {
    let taken = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { sim, p } = quiet(), bots = new Bots(seed);
      p.cpu = 'normal';
      sim.crates = [crateAt(p.x + 420, p.y - 260)];
      for (let n = 0; n < 15 * SECOND && !p.aside; n++) sim.step(bots.drive(sim, [input()]));
      taken += Number(!!p.aside);
    }
    expect(taken).toBeGreaterThanOrEqual(5);
  });

  it('take hearts only when they are hurt', () => {
    const left = (health: number) => {
      const { sim, p } = quiet(), bots = new Bots(2);
      p.cpu = 'normal';
      p.hp = p.stats.maxHp * health;
      sim.finds = [{ ...findAt(p.x + 200, p.y, 'heart'), life: 60 }];
      for (let n = 0; n < 6 * SECOND; n++) sim.step(bots.drive(sim, [input()]));
      return sim.finds.length;
    };
    expect([left(0.4), left(1)]).toEqual([0, 1]);
  });
});

it('every weapon out of a crate has a value of its own and nothing that only the shop needs', () => {
  for (const id of ALL) expect([weapon(id).cat, weapon(id).price, weapon(id).reload], id).toEqual(['crate', 0, undefined]);
});
