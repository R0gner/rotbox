import { describe, expect, it } from 'vitest';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, PLAYER_RADIUS, Sim, TICK, type Player, type PlayerInput } from '../../../src/sim/sim';
import { MOMENTUM, RING, ROUND, SWING, UNITS, WEAPONS, Z_BOSS, ringRate, rushRate, stockOf, swingSeconds } from '../../../src/sim/content';
import { SLING, aimed } from '../../../src/sim/kits/livewire';
import { mostPoles } from '../../../src/sim/levels/livewire';
import { reachOf } from '../../../src/sim/levels/wires';
import { loadSim, saveSim } from '../../../src/sim/save';
import { addUnit, hurtUnit, type Unit } from '../../../src/sim/units';
import { scene } from '../levels/scene';

type Hands = { mx?: number; my?: number; a?: number; buttons?: number };
const input = ({ mx = 0, my = 0, a = 0, buttons = 0 }: Hands): PlayerInput => ({ mx, my, ax: Math.cos(a), ay: Math.sin(a), buttons });
const mast = (sim: Sim, p: Player, x: number, y: number, tier = 1): Unit => { const u = addUnit(sim, p, 'pylon', x, y, 1)!; u.state = tier; return u; };
const far = (p: { x: number; y: number }, u: { x: number; y: number }) => Math.hypot(p.x - u.x, p.y - u.y);

/** The Livewire in the middle of an empty field, looking to the right, where poles are */
function wired(poles: [number, number][] = [[1200, 700]], tier = 1) {
  const s = scene('livewire', { ability: ['swing', tier] }), { sim, p } = s;
  sim.arrivals = [];
  const masts = poles.map(([x, y]) => mast(sim, p, x, y));
  /** Plays on and says how far each step went */
  const go = (ticks: number, hands: Hands = {}) => Array.from({ length: ticks }, () => { const { x, y } = p; sim.events = []; sim.step([input(hands)]); s.events.push(...sim.events); return Math.hypot(p.x - x, p.y - y); });
  const until = (sling: number, hands: Hands = {}, most = 300) => { let n = 0; while (p.sling !== sling && n++ < most) go(1, hands); return n; };
  go(2);
  return { ...s, masts, go, until };
}

describe('The pole', () => {
  it('stands in front of the Livewire, in nobody\'s way, and its stock refills', () => {
    const { sim, p, go } = wired([]);
    expect(stockOf('pylon', 1)).toBe(3);
    for (let n = 0; n < 4; n++) { go(1, { buttons: BTN_ABILITY2 }); go(1); }
    expect(sim.units.length).toBe(3);
    expect(sim.units[0]!.x).toBeCloseTo(900 + RING.ahead, 1);
    go(60, { mx: 1 });
    expect(p.x).toBeGreaterThan(1050);
  });
  it('five may stand, a sixth from level IV on, and the one too many takes down the oldest', () => {
    for (const [tier, most] of [[1, 5], [3, 5], [4, 6], [5, 6]] as const) {
      const { sim, p, go } = wired([]);
      p.abilities[1].tier = tier;
      const ids: number[] = [];
      for (let n = 0; n <= most; n++) { p.abilityCd[1] = 0; p.x = 500 + n * 150; go(1, { buttons: BTN_ABILITY2 }); go(1); ids.push(Math.max(...sim.units.map((u) => u.id))); }
      expect(mostPoles(tier)).toBe(most);
      expect(sim.units.map((u) => u.id).sort((a, b) => a - b)).toEqual(ids.slice(1));
    }
  });
  it('zombies do not go for it, and a boss knocks it over', () => {
    expect(UNITS.pylon.bait).toBe(false);
    const { sim, masts, dummy, go } = wired();
    dummy(1210, 700);
    go(30);
    expect(sim.units).toContain(masts[0]);
    dummy(1200, 690, 1e6, Z_BOSS);
    go(30);
    expect(sim.units).toEqual([]);
  });
});

describe('The ring', () => {
  it('is a ring and not a disc', () => {
    const { p, go } = wired([[900, 700]]), at = (d: number) => { p.hum = p.humT = 0; p.x = 900 + d; go(2); return rushRate(p); };
    expect([0, 60, 110].map(at)).toEqual([1, 1, 1]);
    expect([125, 150, 175].map(at)).toEqual([1.25, 1.25, 1.25]);
    expect([190, 300].map(at)).toEqual([1, 1]);
  });
  it('helps friends, does not add up, and the stronger of it and adrenaline counts', () => {
    const s = new Sim(3, 2, { characters: ['livewire', 'gunner'] }), [p, mate] = s.players as [Player, Player];
    s.map.solid.fill(0); s.startWave(); s.toSpawn = 0; s.barrels = [];
    Object.assign(p, { x: 900, y: 300 }); Object.assign(mate, { x: 900, y: 700 });
    mast(s, p, 750, 700); mast(s, p, 1050, 700); mast(s, p, 900, 850, 5);
    s.step([input({}), input({})]);
    expect(mate.hum).toBe(ringRate(5));
    expect(p.hum).toBe(0);
    mate.rush = 3; mate.rushTier = 5;
    const alone = { rush: 3, rushTier: 5 };
    expect(rushRate(mate)).toBe(Math.max(rushRate(alone), 1 + ringRate(5)));
  });
  it('somebody in it really hits more often', () => {
    const swings = (d: number) => { const s = wired([[900, 700]]); s.p.x = 900 + d; s.go(600, { buttons: BTN_PRIMARY }); return s.events.filter((e) => e.t === 'swing').length; };
    const out = swings(40), on = swings(150);
    expect(on / out).toBeGreaterThan(1.18);
    expect(on / out).toBeLessThan(1.32);
  });
});

describe('The swing', () => {
  it('pulls onto the ring, and its radius is that of the ring', () => {
    const { p, masts, go, until } = wired();
    go(1, { buttons: BTN_ABILITY1 });
    expect(p.sling).toBe(SLING.pull);
    const ticks = until(SLING.round, { my: 1 });
    expect(ticks * TICK).toBeLessThanOrEqual(SWING.most + TICK);
    for (let n = 0; n < 60; n++) { go(1, { my: 1 }); expect(far(p, masts[0]!)).toBeCloseTo(RING.radius, 1); expect(p.hum).toBe(ringRate(1)); }
  });
  it('goes the way that is pressed, both ways around, from wherever one comes', () => {
    for (const from of [0, 1, 2, 3, 4, 5].map((n) => (n * Math.PI) / 3)) for (const way of [1, -1]) {
      const { p, masts, go, until } = wired(), u = masts[0]!;
      p.x = u.x + Math.cos(from) * 260; p.y = u.y + Math.sin(from) * 260;
      const mx = -Math.sin(from) * way, my = Math.cos(from) * way, a = from + Math.PI;
      go(1, { a, buttons: BTN_ABILITY1 });
      until(SLING.round, { a, mx, my });
      const { x, y } = p;
      go(3, { a, mx, my });
      expect((p.x - x) * mx + (p.y - y) * my).toBeGreaterThan(10);
      expect(p.side).toBe(way);
      // It counts once per pole, afterwards the stick does not turn it around
      go(20, { a, mx: -mx, my: -my });
      expect(p.side).toBe(way);
    }
  });
  it('without a direction it hangs there for a moment only, then the eyes decide', () => {
    for (const [a, side] of [[-0.5, 1], [0.5, -1]] as const) {
      const { p, go, until } = wired();
      go(1, { a, buttons: BTN_ABILITY1 });
      expect(p.sling).toBe(SLING.pull);
      until(SLING.round, { a });
      let n = 0;
      while (!p.side && n++ < 99) go(1, { a });
      expect(n * TICK).toBeGreaterThan(SWING.hang - 0.05);
      expect(n * TICK).toBeLessThan(SWING.hang + 0.05);
      expect(p.side).toBe(side);
    }
  });
  it('is at full speed at once and never jumps', () => {
    const { p, go, until } = wired(), steps = [...go(1, { buttons: BTN_ABILITY1 })];
    while (p.sling === SLING.pull) steps.push(...go(1, { my: -1 }));
    const pulled = steps.length;
    steps.push(...go(40, { my: -1 }));
    for (const d of steps.slice(pulled)) expect(d).toBeCloseTo(SWING.speed * TICK, 0);
    expect(Math.max(...steps)).toBeLessThan(1500 * TICK);
    until(SLING.off, { my: -1 });
    for (const d of go(5)) expect(d).toBeCloseTo(SWING.speed * TICK, 0);
  });
  it('lasts a bit more than one round, flies on a little and only then recharges', () => {
    expect(swingSeconds(1) / ROUND).toBeGreaterThan(1);
    expect(swingSeconds(1) / ROUND).toBeLessThan(1.3);
    const { p, go, until } = wired();
    go(1, { buttons: BTN_ABILITY1 });
    until(SLING.round, { my: 1 });
    const full = p.abilityCd[0], n = until(SLING.off, { my: 1 });
    expect(n * TICK).toBeCloseTo(swingSeconds(1), 1);
    expect(p.abilityCd[0]).toBeCloseTo(full, 1);
    const { x, y } = p;
    until(SLING.none);
    expect(Math.hypot(p.x - x, p.y - y)).toBeGreaterThan(70);
    go(60);
    expect(p.abilityCd[0]).toBeCloseTo(full - 1, 1);
  });
  it('goes from pole to pole without a stop, as often as there are poles', () => {
    const { p, masts, go, until } = wired([[1200, 700], [1500, 700], [1350, 950]]);
    go(1, { buttons: BTN_ABILITY1 });
    until(SLING.round, { my: -1 });
    go(20, { my: -1 });
    const on = (u: Unit) => {
      const a = Math.atan2(u.y - p.y, u.x - p.x), steps = go(1, { a, buttons: BTN_ABILITY1 });
      expect([p.hubX, p.hubY]).toEqual([u.x, u.y]);
      while (p.sling === SLING.pull) steps.push(...go(1, { a }));
      steps.push(...go(10, { a }));
      // Never standing still, whoever flies on has a direction already
      for (const d of steps) expect(d).toBeGreaterThan(SWING.speed * TICK * 0.8);
      expect(p.side).not.toBe(0);
    };
    on(masts[1]!); on(masts[2]!);
    // All three have had their turn: pressing lets go
    go(1, { a: Math.atan2(700 - p.y, 1200 - p.x), buttons: BTN_ABILITY1 });
    expect(p.sling).toBe(SLING.off);
  });
  it('on to the next pole from wherever in the round one presses, without a jump', () => {
    const late: number[] = [];
    for (let wait = 1; wait < 130; wait += 8) {
      const { p, masts, go, until } = wired([[1200, 700], [1580, 700]]);
      go(1, { buttons: BTN_ABILITY1 });
      until(SLING.round, { mx: 1 });
      go(wait, { mx: 1 });
      const steps = go(1, { mx: 1, buttons: BTN_ABILITY1 });
      if (p.hubX !== masts[1]!.x) late.push(wait);
      while (p.sling === SLING.pull) steps.push(...go(1, { mx: 1 }));
      expect(Math.max(...steps)).toBeLessThan(40);
    }
    expect(late).toEqual([]);
  });
  it('pressing with nothing else to aim at lets go', () => {
    const { p, go, until } = wired();
    go(1, { buttons: BTN_ABILITY1 }); until(SLING.round, { my: 1 }); go(10); go(1, { buttons: BTN_ABILITY1 });
    expect(p.sling).toBe(SLING.off);
  });
  it('without a pole in reach or in the aim nothing happens and nothing is lost', () => {
    for (const [x, y] of [[1400, 700], [900, 1050]] as [number, number][]) {
      const { sim, p, go } = wired([[x, y]]);
      expect(aimed(sim, p)).toBeNull();
      go(1, { buttons: BTN_ABILITY1 });
      expect([p.sling, p.abilityCd[0], p.x]).toEqual([0, 0, 900]);
    }
  });
  it('whoever attacks goes on attacking', () => {
    const { p, go, until, events } = wired();
    go(1, { buttons: BTN_ABILITY1 }); until(SLING.round, { my: 1 });
    const before = events.filter((e) => e.t === 'swing').length;
    go(100, { my: 1, buttons: BTN_PRIMARY });
    expect(p.sling).toBe(SLING.round);
    expect(events.filter((e) => e.t === 'swing').length).toBeGreaterThan(before + 1);
  });
  it('nothing hurts while the wire pulls, less than usual afterwards', () => {
    const { sim, p, go, until } = wired(), loss = () => { const { hp } = p; p.invuln = 0; sim.god = false; sim.hurtPlayer(p, 10); sim.god = true; const d = hp - p.hp; p.hp = hp; return d; };
    const usual = loss();
    p.invuln = 0;
    go(1, { buttons: BTN_ABILITY1 }); go(1);
    expect(p.invuln).toBeGreaterThan(0);
    until(SLING.round, { my: 1 }); go(30, { my: 1 });
    expect(p.invuln).toBeLessThanOrEqual(0);
    expect(loss() / usual).toBeCloseTo(SWING.taken, 1);
  });
  it('ends when the pole falls', () => {
    const { sim, p, masts, go, until } = wired();
    go(1, { buttons: BTN_ABILITY1 }); until(SLING.round, { my: 1 }); go(10, { my: 1 });
    hurtUnit(sim, masts[0]!, 1e6); go(2);
    expect(p.sling).toBe(SLING.off);
  });
  it('never ends or swings inside a wall', () => {
    let swung = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const sim = new Sim(seed, 1, { characters: ['livewire'] }), p = sim.players[0]!;
      sim.startWave(); sim.toSpawn = 0; sim.arrivals = []; sim.god = true; sim.barrels = [];
      sim.spawnZombie(0, 1e5, 1e5, 0); sim.zstun[0] = 1e9;
      for (let n = 0; n < 12; n++) { sim.map.collide(sim.rng.range(60, 2300), sim.rng.range(60, 1500), 12); if (sim.units.length < 6) mast(sim, p, sim.map.ox, sim.map.oy); }
      for (let n = 0; n < 600; n++) {
        if (n % 90 === 0) { p.abilityCd[0] = 0; const u = sim.units[n % sim.units.length]!; if (!p.sling) { sim.map.collide(u.x + sim.rng.range(-300, 300), u.y + sim.rng.range(-300, 300), PLAYER_RADIUS); sim.map.collide(sim.map.ox, sim.map.oy, PLAYER_RADIUS); p.x = sim.map.ox; p.y = sim.map.oy; } }
        const u = sim.units[Math.floor(n / 30) % sim.units.length]!;
        const was = sim.map.isSolid(p.x, p.y);
        sim.step([input({ a: Math.atan2(u.y - p.y, u.x - p.x), mx: Math.cos(n / 50), my: Math.sin(n / 50), buttons: n % 15 === 0 ? BTN_ABILITY1 : 0 })]);
        if (p.sling) swung++;
        if (!was) expect(sim.map.isSolid(p.x, p.y), `seed ${seed}, step ${n}`).toBe(false);
      }
    }
    expect(swung).toBeGreaterThan(2000);
  });
});

describe('Around it', () => {
  it('momentum: wires reach a quarter further while swinging and for a second afterwards', () => {
    const { p, go, until } = wired(), wire = () => reachOf(p, WEAPONS.monowire) - PLAYER_RADIUS, usual = wire();
    go(1, { buttons: BTN_ABILITY1 }); until(SLING.round, { my: 1 });
    expect(wire()).toBeCloseTo(usual * MOMENTUM.reach);
    until(SLING.off, { my: 1 }); until(SLING.none); go(50);
    expect(wire()).toBeCloseTo(usual * MOMENTUM.reach);
    go(20);
    expect(wire()).toBeCloseTo(usual);
  });
  it('circles without anybody there teach nothing, with zombies close by they do', () => {
    const learnt = (near: boolean) => {
      const { p, dummy, go, until } = wired();
      if (near) for (let n = 0; n < 6; n++) dummy(1200 + Math.cos(n) * 150, 700 + Math.sin(n) * 150);
      const before = p.abilities[0].xp ?? 0;
      go(1, { buttons: BTN_ABILITY1 }); until(SLING.round, { my: 1 }); go(120, { my: 1, buttons: BTN_PRIMARY });
      return (p.abilities[0].xp ?? 0) - before;
    };
    expect(learnt(false)).toBe(0);
    expect(learnt(true)).toBeGreaterThan(0);
  });
  it('a saved game goes on in the middle of a swing exactly the same', () => {
    const { sim, p, go, until } = wired([[1200, 700], [1500, 700]]);
    go(1, { buttons: BTN_ABILITY1 }); until(SLING.round, { my: 1 }); go(17, { my: 1 });
    const other = loadSim(saveSim(sim))!, q = other.players[0]!;
    expect(other).toBeTruthy();
    for (let n = 0; n < 200; n++) { const i = input({ my: 1, buttons: n === 40 ? BTN_ABILITY1 : 0 }); sim.step([i]); other.step([i]); expect([q.x, q.y, q.sling, q.side]).toEqual([p.x, p.y, p.sling, p.side]); }
  });
});
