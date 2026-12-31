import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { HOP, PACK, TRAP_POWER, UNITS, ZONES, abilityPower, hopDistance, packShare, rushSeconds, type AbilityId, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { DOSE, GOLDEN, HAMMERED, HOPPED, JACKED, PACKED, PLANK, RUSHED, SHOCKED, TRAPPED, WALLED, canJumpAgain, hasArcher, hearten, holdsOn, isLoose, isOpen, linkOf, sawAt } from '../../../src/sim/levels/support';
import { WORLD_H, WORLD_W } from '../../../src/sim/map';
import { loadSim, saveSim } from '../../../src/sim/save';
import { lend } from '../../../src/sim/crates';
import { levelIn } from '../../../src/sim/levels';
import { BTN_ABILITY1, BTN_ABILITY2, Sim, type Player, type PlayerInput } from '../../../src/sim/sim';
import { addUnit, addZone, type Unit } from '../../../src/sim/units';
import { checkLevels } from './check';
import { FIRE, scene, type Scene } from './scene';

checkLevels('support');

const IDLE: PlayerInput = { mx: 0, my: 0, ax: 1, ay: 0, buttons: 0 };
const at = (s: { sim: Sim }, id: number) => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
const lost = (s: Scene, id: number) => 1e6 - s.hp(id);
const zones = (s: { sim: Sim }, kind: string) => s.sim.zones.filter((z) => z.kind === kind);
const place = (s: { sim: Sim }, id: number) => ({ x: s.sim.zx[at(s, id)]!, y: s.sim.zy[at(s, id)]! });
/** A dummy that a bite of the trap does not kill, but which is not dazed: whoever is, is passed over by some rules */
const wake = (s: { sim: Sim }, id: number) => { s.sim.zstun[at(s, id)] = 0; };
const snapshot = (sim: Sim) => decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: sim.events, own: new Set() }));

function builder(give: { weapon?: [WeaponId, number]; hop?: number; wall?: number }): Scene {
  const s = scene('builder', { weapon: give.weapon });
  s.p.abilities = [{ id: 'hop', tier: give.hop ?? 1 }, { id: 'wall', tier: give.wall ?? 1 }];
  s.p.x = s.p.px = 925; s.p.y = s.p.py = 725;
  s.run(1);
  return s;
}
function wallAt(s: { sim: Sim; p: Player }, x: number, y: number, tier: number): Unit {
  const u = addUnit(s.sim, s.p, 'wall', x, y, 1)!;
  u.state = tier;
  return u;
}
const trapAt = (s: { sim: Sim; p: Player }, x: number, y: number, tier: number) => addZone(s.sim, s.p, 'spikes', x, y, TRAP_POWER[tier - 1]!)!;

/** A medic, and a friend to the right of them */
function pair(tier: { defib?: number; medpack?: number; adrenaline?: number }, far = 150, chars: [CharacterId, CharacterId] = ['medic', 'builder']) {
  const sim = new Sim(3, 2, { characters: chars }), [p, o] = sim.players as [Player, Player], events: Sim['events'] = [];
  sim.startWave();
  sim.toSpawn = 0;
  sim.barrels = [];
  sim.map.solid.fill(0);
  p.weapons[1].tier = tier.defib ?? 1;
  p.abilities = [{ id: 'medpack', tier: tier.medpack ?? 1 }, { id: 'adrenaline', tier: tier.adrenaline ?? 1 }];
  p.x = p.px = 900; p.y = p.py = o.y = o.py = 700; p.face = 0;
  o.x = o.px = 900 + far;
  p.stats.regen = o.stats.regen = 0;
  sim.spawnZombie(0, 1e5, 1e5, 0);
  sim.zstun[0] = 1e9;
  const run = (ticks: number, buttons = 0, other = IDLE) => { for (let n = 0; n < ticks; n++) { sim.events = []; sim.step([{ ...IDLE, buttons }, other]); events.push(...sim.events); } };
  run(1);
  const forms = (of: string, kind: number) => events.filter((e) => e.t === 'form' && e.of === of && e.kind === kind).length;
  return { sim, p, o, run, events, forms };
}
/** Two opponents next to each other. The first one looks at the other. */
function duel(char: CharacterId, setup: (p: Player) => void, distance = 60) {
  const sim = new Sim(11, 2, { mode: 'arena', rounds: 3, characters: [char, 'survivor'] }), [p, q] = sim.players as [Player, Player], events: Sim['events'] = [];
  const run = (ticks: number, buttons = 0) => { for (let n = 0; n < ticks; n++) { sim.events = []; sim.step([{ ...IDLE, buttons }, IDLE]); events.push(...sim.events); } };
  run(6);
  sim.map.solid.fill(0);
  sim.barrels = []; sim.units = []; sim.crates = [];
  p.x = p.px = WORLD_W / 2; q.x = q.px = WORLD_W / 2 + distance; p.y = p.py = q.y = q.py = WORLD_H / 2;
  for (const o of [p, q]) { o.invuln = 0; o.stats.crit = 0; o.stats.maxHp = o.hp = 1000; o.stats.regen = 0; }
  setup(p);
  sim.fillWeapons(p);
  return { sim, p, q, run, events };
}

describe('Hammer', () => {
  const hammer = (tier: number) => { const s = scene('builder', { weapon: ['hammer', tier] }); s.p.x = s.p.px = 925; s.p.y = s.p.py = 725; s.run(1); return s; };
  it('II: a blow into nothing leaves a nail, three at most, and never two in one place', () => {
    const s = hammer(2);
    for (let n = 0; n < 5; n++) { s.p.x = s.p.px = 925 + n * 60; s.run(1, FIRE); s.run(45); }
    expect(zones(s, 'nail').map((z) => Math.round(z.x))).toEqual([1091, 1151, 1211]);
    s.run(1, FIRE); s.run(45);
    expect(zones(s, 'nail')).toHaveLength(3);
  });
  it('II: a blow that hits leaves none, and level I never does', () => {
    const s = hammer(2);
    s.dummy(970, 725);
    s.run(1, FIRE); s.run(10);
    expect(zones(s, 'nail')).toHaveLength(0);
    const one = hammer(1);
    one.run(1, FIRE); one.run(10);
    expect(zones(one, 'nail')).toHaveLength(0);
  });
  it('II: the first one who steps on a nail is held, then it is gone', () => {
    const s = hammer(2);
    addZone(s.sim, s.p, 'nail', 1200, 725, 1);
    const id = s.dummy(1200, 725);
    wake(s, id);
    s.run(2);
    expect([zones(s, 'nail').length, s.forms(HAMMERED.held).length, lost(s, id) > 0]).toEqual([0, 1, true]);
    expect(s.sim.zstun[at(s, id)]).toBeGreaterThan(1);
  });
  it('II B: Dead Blow hits harder when only one enemy is struck, and not in a crowd', () => {
    const alone = hammer(10), id = alone.dummy(970, 725);
    alone.run(1, FIRE); alone.run(5);
    expect(alone.forms(HAMMERED.solo)).toHaveLength(1);
    const crowd = hammer(10), a = crowd.dummy(970, 710), b = crowd.dummy(970, 740);
    crowd.run(1, FIRE); crowd.run(5);
    expect(crowd.forms(HAMMERED.solo)).toHaveLength(0);
    expect(lost(alone, id)).toBeGreaterThan(lost(crowd, a) * 1.5);
    expect(lost(crowd, b)).toBeGreaterThan(0);
  });
  it('III: goes on behind an own wall without hurting it, and behind whoever is hit', () => {
    const s = hammer(3), u = wallAt(s, 975, 725, 1), id = s.dummy(1030, 725);
    s.run(1, FIRE); s.run(5);
    expect([lost(s, id) > 0, u.hp]).toEqual([true, u.max]);
    const open = hammer(3), near = open.dummy(975, 725), far = open.dummy(1040, 725);
    open.run(1, FIRE); open.run(5);
    expect(lost(open, far)).toBeGreaterThan(0);
    expect(lost(open, far)).toBeLessThan(lost(open, near) / 2);
  });
  it('III B: Jackhammer swings faster and marks the swing', () => {
    const fast = hammer(19), slow = hammer(3);
    fast.dummy(970, 725); slow.dummy(970, 725);
    fast.run(90, FIRE); slow.run(90, FIRE);
    const swings = (s: Scene) => s.events.filter((e) => e.t === 'swing');
    expect(swings(fast).length).toBeGreaterThan(swings(slow).length);
    expect(swings(fast).every((e) => ((e as { mode?: number }).mode ?? 0) & JACKED)).toBe(true);
  });
  it('IV: kills leave a plank, which mends a wall and makes the next blow golden, on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = hammer(rung), u = wallAt(s, 925, 825, 1);
      u.hp = u.max / 4;
      for (let n = 0; n < PLANK.kills; n++) { s.dummy(970, 725, 1); s.run(1, FIRE); s.run(45); }
      expect(s.forms(HAMMERED.plank), `rung ${rung}`).toHaveLength(1);
      s.p.x = s.p.px = 965;
      s.run(2);
      expect([zones(s, 'plank').length, s.p.stock[0]], `rung ${rung}`).toEqual([0, 1]);
      expect(u.hp).toBeGreaterThan(u.max / 2);
      const id = s.dummy(1130, 725), from = place(s, id).x;
      s.run(1, FIRE);
      expect(s.events.some((e) => e.t === 'swing' && ((e.mode ?? 0) & GOLDEN) !== 0), `rung ${rung}`).toBe(true);
      s.run(40);
      expect([place(s, id).x > from + 80, lost(s, id) > 0, s.p.stock[0]], `rung ${rung}`).toEqual([true, true, 0]);
    }
  });
  it('IV: kills of the team count at a wall only', () => {
    const s = hammer(4), kill = (x: number) => { const id = s.dummy(x, 725, 1); s.run(1); s.sim.hurtZombie(at(s, id), 5, 0, 0, 0, false, false); s.run(1); };
    s.p.active = 1;
    kill(1500);
    expect(s.p.beat[0]).toBe(0);
    wallAt(s, 1475, 775, 1);
    kill(1500);
    expect(s.p.beat[0]).toBe(1);
  });
  it('IV in the arena: every fifth hit makes the next blow golden, without a plank', () => {
    const d = duel('builder', (p) => { p.weapons = [{ id: 'hammer', tier: 4 }, { id: 'trap', tier: 1 }]; });
    for (let n = 0; n < 5; n++) { d.q.x = d.p.x + 50; d.q.y = d.p.y; d.q.invuln = 0; d.run(1, FIRE); d.run(45); }
    expect([d.p.stock[0], d.sim.zones.length]).toEqual([1, 0]);
  });
});

describe('Trap', () => {
  const field = (tier: number) => builder({ weapon: ['trap', tier] });
  it('II: throws the first one onto others, and is ready again after five seconds', () => {
    const s = field(2), z = trapAt(s, 1200, 725, 2), id = s.dummy(1200, 725), other = s.dummy(1310, 725);
    s.run(2);
    expect([isLoose(z), s.forms(TRAPPED.spring).length]).toEqual([true, 1]);
    s.run(35);
    expect(s.forms(TRAPPED.thud)).toHaveLength(1);
    expect(Math.abs(place(s, id).x - 1310)).toBeLessThan(30);
    expect(lost(s, other)).toBeGreaterThan(0);
    s.run(60 * 5);
    expect([isLoose(z), s.forms(TRAPPED.spring).length]).toEqual([false, 1]);
  });
  it('I: neither throws nor joins', () => {
    const s = field(1);
    trapAt(s, 1200, 725, 1); trapAt(s, 1350, 725, 1);
    const id = s.dummy(1275, 725);
    s.dummy(1200, 725);
    s.run(60);
    expect([s.forms(TRAPPED.spring).length, lost(s, id)]).toEqual([0, 0]);
  });
  it('II B: Wolf Trap snaps shut on the first enemy, holds it and resets after four seconds', () => {
    const s = field(10), z = trapAt(s, 1200, 725, 2), id = s.dummy(1200, 725);
    wake(s, id);
    s.run(2);
    expect([isLoose(z), s.forms(TRAPPED.jaws).length, lost(s, id) > 15]).toEqual([true, 1, true]);
    expect(s.sim.zstun[at(s, id)]).toBeGreaterThan(1.2);
    s.run(60 * 4);
    expect(isLoose(z)).toBe(false);
  });
  it('keep their level while their owner holds a gun out of a crate', () => {
    const s = field(2), z = trapAt(s, 1200, 725, 2);
    lend(s.sim, s.p, 'minigun');
    expect([s.p.weapons.some((w) => w.id === 'trap'), levelIn(s.p, 'trap')]).toEqual([false, 2]);
    s.dummy(1200, 725);
    s.run(2);
    expect(isLoose(z)).toBe(true);
  });

  it('III: a wire to the closest own trap nearby cuts and wears both', () => {
    const s = field(3), a = trapAt(s, 1200, 725, 3), b = trapAt(s, 1350, 725, 3), far = trapAt(s, 1600, 725, 3), id = s.dummy(1275, 725);
    s.run(60);
    expect([linkOf(s.sim, a), linkOf(s.sim, b), linkOf(s.sim, far)]).toEqual([b, a, null]);
    expect([lost(s, id) > 0, Math.min(a.life, b.life) < far.life]).toEqual([true, true]);
  });
  it('III B: Booby Trap shoots darts at nearby enemies from afar without laying a wire', () => {
    const s = field(19), a = trapAt(s, 1200, 725, 3), id = s.dummy(1340, 725);
    s.run(85);
    expect(s.forms(TRAPPED.dart).length).toBeGreaterThanOrEqual(1);
    expect(lost(s, id)).toBeGreaterThan(0);
    expect(a.life).toBeLessThan(ZONES.spikes.life);
  });
  it('IV: the saw runs along the wire on III A ways, and around the rim on III B ways or alone', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = field(rung), a = trapAt(s, 1200, 725, 4), b = trapAt(s, 1320, 725, 4), id = s.dummy(1220, 725);
      let least = 1e9, most = 0;
      for (let n = 0; n < 128; n++) { s.run(1); const { x } = sawAt(s.sim, a); least = Math.min(least, x); most = Math.max(most, x); }
      if (rung === 4 || rung === 12) expect([Math.round(least), Math.round(most)], `rung ${rung}`).toEqual([1200, 1320]);
      else expect(sawAt(s.sim, a).to, `rung ${rung}`).toBeNull();
      expect(lost(s, id), `rung ${rung}`).toBeGreaterThan(0);
      expect(b.life).toBeGreaterThan(0);
    }
    const solo = field(4), a = trapAt(solo, 1200, 725, 4);
    solo.run(5);
    const { x, y, to } = sawAt(solo.sim, a);
    expect([to, Math.round(Math.hypot(x - a.x, y - a.y))]).toEqual([null, Math.round(a.r)]);
  });
  it('the coil and the way of the saw are saved and travel to clients', () => {
    const s = field(4), z = trapAt(s, 1200, 725, 4);
    s.dummy(1200, 725);
    s.run(9);
    expect(isLoose(z)).toBe(true);
    expect(loadSim(saveSim(s.sim))!.zones[0]!.n).toBe(z.n);
    expect(snapshot(s.sim).zones[0]!.n).toBe(z.n);
  });
  it('in the arena it only holds the opponent', () => {
    const d = duel('builder', (p) => { p.weapons[1] = { id: 'trap', tier: 2 }; }, 200);
    addZone(d.sim, d.p, 'spikes', d.q.x, d.q.y, 1);
    const { x } = d.q;
    d.run(3);
    expect([d.q.stun > 0, Math.abs(d.q.x - x) < 5, d.q.hp < 1000]).toEqual([true, true, true]);
  });
});

describe('Defibrillator', () => {
  const medic = (tier: number) => { const s = scene('medic', {}); s.p.weapons = [{ id: 'pistol', tier: 1 }, { id: 'defib', tier }]; s.sim.fillWeapons(s.p); s.run(1); return s; };
  const shock = (s: Scene) => { s.sim.players[0]!.weaponCd = [0, 0]; s.run(1, 2); s.run(1); };
  it('II: whoever was shocked passes it on once to somebody who touches them', () => {
    const s = medic(2), ids = [0, 1, 2, 3, 4, 5].map((n) => s.dummy(1000 + n * 28, 700));
    const last = ids[5]!;
    wake(s, last);
    s.sim.zstun[at(s, last)] = 0;
    shock(s);
    expect(lost(s, last)).toBe(0);
    s.run(20);
    // Everybody but the last one is still stunned, so it is the one the spark goes to
    expect(lost(s, last)).toBeGreaterThan(0);
    expect(s.forms(SHOCKED.spark).length).toBeGreaterThan(0);
  });
  it('II B: Heartstopper jolts the first target for heavy bonus damage and stun', () => {
    const s = medic(10), base = medic(2), id = s.dummy(1000, 700), bid = base.dummy(1000, 700);
    wake(s, id);
    shock(s); shock(base);
    expect(s.forms(SHOCKED.jolt)).toHaveLength(1);
    expect(lost(s, id)).toBeGreaterThan(lost(base, bid) * 1.25);
    expect(s.sim.zstun[at(s, id)]).toBeGreaterThan(0.4);
  });
  it('III: every shock throws back whoever is close', () => {
    const s = medic(3), id = s.dummy(860, 700), before = place(s, id).x;
    s.dummy(1000, 700);
    shock(s); s.run(20);
    expect(s.forms(SHOCKED.ring)).toHaveLength(1);
    expect(place(s, id).x).toBeLessThan(before);
  });
  it('III B: Pacemaker recharges the shock noticeably faster', () => {
    const fast = medic(19), slow = medic(3);
    fast.dummy(1000, 700); slow.dummy(1000, 700);
    shock(fast); shock(slow);
    expect(fast.forms(SHOCKED.pace)).toHaveLength(1);
    expect(fast.p.weaponCd[1]).toBeLessThan(slow.p.weaponCd[1] - 0.5);
  });
  it('III: whoever is brought back stands in a ring of their own', () => {
    const d = pair({ defib: 3 }, 30);
    d.o.alive = false; d.o.hp = 0;
    d.run(60 * 5, 2);
    expect([d.o.alive, d.forms('defib', SHOCKED.ring) >= 1]).toEqual([true, true]);
  });
  it('IV: the shock leaves a heart that beats five times, on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = medic(rung);
      s.dummy(1000, 700);
      shock(s);
      expect(zones(s, 'heart'), `rung ${rung}`).toHaveLength(1);
      s.run(60 * 6);
      expect([zones(s, 'heart').length, s.forms(SHOCKED.beat).length], `rung ${rung}`).toEqual([0, 5]);
    }
  });
  it('IV: the heart leaves a friend 1 health, once every 30 seconds', () => {
    const d = pair({ defib: 4 }, 60);
    addZone(d.sim, d.p, 'heart', 900, 700, 1);
    d.o.hp = 5; d.o.invuln = 0;
    d.sim.hurtPlayer(d.o, 50, 0, 0);
    expect([d.o.alive, d.o.hp]).toEqual([true, 1]);
    expect([holdsOn(d.sim, d.sim.zones[0]!), hearten(d.sim, d.o)]).toEqual([false, false]);
    d.sim.zones = [];
    d.run(60 * 30 + 2);
    addZone(d.sim, d.p, 'heart', 900, 700, 1);
    expect(hearten(d.sim, d.o)).toBe(true);
  });
  it('IV in the arena: the heart holds nobody', () => {
    const d = duel('medic', (p) => { p.weapons[1] = { id: 'defib', tier: 4 }; });
    addZone(d.sim, d.p, 'heart', d.p.x, d.p.y, 1);
    expect(hearten(d.sim, d.p)).toBe(false);
  });
});

describe('Hop', () => {
  const hop = (s: Scene) => { s.p.abilityCd = [0, 0]; s.run(1, BTN_ABILITY1); };
  it('II: whoever is under the helmet is hurt and stunned, at level I nobody', () => {
    for (const tier of [1, 2]) {
      const s = builder({ hop: tier }), id = s.dummy(925 + hopDistance(tier), 725);
      hop(s); s.run(60);
      expect([tier, lost(s, id) > 0, s.forms(HOPPED.bonk).length]).toEqual([tier, tier > 1, tier - 1]);
    }
  });
  it('III: right from an own wall it goes further and mends it', () => {
    const go = (wall: boolean) => { const s = builder({ hop: 3 }), u = wall ? wallAt(s, 925, 775, 1) : null; if (u) u.hp = u.max / 2; hop(s); s.run(60); return { x: s.p.x - 925, u }; };
    const plain = go(false), from = go(true);
    expect(from.x / plain.x).toBeGreaterThan(1.3);
    expect(from.u!.hp / from.u!.max).toBeCloseTo(0.6, 2);
  });
  it('IV: once more in the air, and only once', () => {
    const s = builder({ hop: 4 });
    hop(s); s.run(5);
    expect([canJumpAgain(s.p), s.forms(HOPPED.again).length]).toEqual([true, 0]);
    s.sim.step([{ ...IDLE, my: 1, buttons: BTN_ABILITY1 }]);
    s.events.push(...s.sim.events);
    s.run(1); s.run(1, BTN_ABILITY1);
    expect([canJumpAgain(s.p), s.forms(HOPPED.again).length]).toEqual([false, 1]);
    s.run(60);
    // Down, not on to the right
    expect([s.p.x - 925 < HOP.distance / 2, s.p.y - 725 > HOP.distance / 2]).toEqual([true, true]);
    const three = builder({ hop: 3 });
    hop(three); three.run(5);
    expect(canJumpAgain(three.p)).toBe(false);
  });
  it('IV: a client predicts the second jump exactly', () => {
    const s = builder({ hop: 4 }), c = loadSim(saveSim(s.sim))!;
    c.replica = true;
    for (let n = 0; n < 60; n++) {
      const input = { ...IDLE, buttons: n === 0 || n === 8 ? BTN_ABILITY1 : 0 };
      s.sim.events = []; s.sim.step([input]);
      c.events = []; c.step([input]);
      expect([n, c.players[0]!.x, c.players[0]!.form]).toEqual([n, s.p.x, s.p.form]);
    }
  });
  it('V: the second one lands with bricks that stand for a while', () => {
    const s = builder({ hop: 5 }), bricks = () => s.sim.units.filter((u) => u.kind === 'bricks').length;
    hop(s); s.run(5); s.run(1, BTN_ABILITY1); s.run(50);
    expect([bricks(), s.forms(HOPPED.load).length]).toEqual([1, 1]);
    s.run(60 * UNITS.bricks.life + 5);
    expect(bricks()).toBe(0);
    // A single one brings none
    hop(s); s.run(60);
    expect([bricks(), s.forms(HOPPED.load).length]).toEqual([0, 1]);
  });
});

describe('Wall', () => {
  it('II: barbs hurt whoever is at it, down to half their health', () => {
    const s = builder({ wall: 2 });
    wallAt(s, 1225, 725, 2);
    const id = s.dummy(1187, 725, 100);
    wake(s, id);
    for (let n = 0; n < 60 * 30; n++) { const i = at(s, id); s.sim.zstun[i] = 0; s.sim.zx[i] = 1187; s.sim.zy[i] = 725; s.run(1); }
    expect(s.hp(id)).toBeCloseTo(50, 0);
    expect(s.forms(WALLED.barb).length).toBeGreaterThan(1);
  });
  it('III: joined pieces even out what they take, without anything coming or going', () => {
    const s = builder({ wall: 3 }), a = wallAt(s, 1225, 725, 3), b = wallAt(s, 1275, 725, 3), alone = wallAt(s, 1425, 725, 3);
    a.hp = a.max / 2; alone.hp = alone.max / 2;
    const sum = a.hp + b.hp;
    s.run(60 * 10);
    expect(a.hp / a.max).toBeCloseTo(0.75, 1);
    expect([Math.round(a.hp + b.hp - sum), alone.hp]).toEqual([0, alone.max / 2]);
  });
  it('III: a single piece holds less than at level II', () => {
    const health = (tier: number) => { const s = builder({ wall: tier }); s.run(1, BTN_ABILITY2); s.run(60 * 5); return s.sim.units[0]!.max / abilityPower(tier); };
    expect(health(3) / health(2)).toBeCloseTo(0.7, 2);
  });
  it('IV: friends walk through, and the door opens for them', () => {
    const s = builder({ wall: 4 }), u = wallAt(s, 975, 725, 4), walk = () => { for (let n = 0; n < 40; n++) { s.sim.events = []; s.sim.step([{ ...IDLE, mx: 1 }]); s.events.push(...s.sim.events); if (isOpen(u)) opened = true; } };
    let opened = false;
    walk();
    expect([s.p.x > 1010, opened, s.forms(WALLED.hinge).length]).toEqual([true, true, 1]);
    const three = builder({ wall: 3 });
    wallAt(three, 975, 725, 3);
    for (let n = 0; n < 40; n++) three.sim.step([{ ...IDLE, mx: 1 }]);
    expect(three.p.x).toBeLessThan(950);
  });
  it('IV in the arena: opponents do not get through', () => {
    const d = duel('builder', (p) => { p.abilities[1] = { id: 'wall', tier: 4 }; }, 400), u = addUnit(d.sim, d.p, 'wall', 975, 725, 1)!;
    u.state = 4;
    for (const o of [d.q, d.p]) { o.x = o.px = 925; o.y = o.py = 725; }
    d.p.x = d.p.px = 700;
    for (let n = 0; n < 40; n++) d.sim.step([IDLE, { ...IDLE, mx: 1 }]);
    expect(d.q.x).toBeLessThan(950);
  });
  it('V: four that are joined get one tower, which shoots', () => {
    const s = builder({ wall: 5 }), all = [1225, 1275, 1325].map((x) => wallAt(s, x, 725, 5)), id = s.dummy(1275, 900);
    s.run(60);
    expect([all.some(hasArcher), s.forms(WALLED.bow).length]).toEqual([false, 0]);
    all.push(wallAt(s, 1325, 775, 5));
    s.run(60 * 3);
    expect(all.filter(hasArcher)).toHaveLength(1);
    expect([s.forms(WALLED.bow).length >= 2, lost(s, id) > 0]).toEqual([true, true]);
    all[1]!.hp = 0;
    s.sim.units = s.sim.units.filter((u) => u !== all[1]);
    s.run(60);
    expect(s.sim.units.some(hasArcher)).toBe(false);
  });
});

describe('First aid pack', () => {
  const give = (d: ReturnType<typeof pair>) => { d.p.abilityCd = [0, 0]; d.run(1, BTN_ABILITY1); };
  it('II: flies to a hurt friend ahead', () => {
    const d = pair({ medpack: 2 });
    d.o.hp = 20;
    give(d); d.run(20);
    expect([d.o.hp > 30, d.forms('medpack', PACKED.stick), zones(d, 'medpack').length]).toEqual([true, 1, 0]);
  });
  it('II: to nobody behind, but to a medic below half', () => {
    const d = pair({ medpack: 2 }, -150);
    d.o.hp = 20; d.p.hp = 30;
    give(d); d.run(20);
    expect([Math.round(d.o.hp), Math.round(d.p.hp)]).toEqual([20, Math.round(30 + ZONES.medpack.heals * abilityPower(2) * packShare(2) * PACK.self)]);
    const well = pair({ medpack: 2 });
    give(well); well.run(20);
    expect(zones(well, 'medpack')).toHaveLength(1);
  });
  it('III: what is too much becomes a shield that takes hits and fades', () => {
    const d = pair({ medpack: 3 });
    d.o.hp = d.o.stats.maxHp * 0.94;
    give(d); d.run(15);
    const { dose, hp } = d.o;
    expect([dose > 5, dose <= DOSE.most, hp]).toEqual([true, true, d.o.stats.maxHp]);
    d.o.invuln = 0;
    d.sim.hurtPlayer(d.o, 4, 0, 0);
    expect([d.o.hp, d.o.dose < dose]).toEqual([hp, true]);
    expect(snapshot(d.sim).players[1]!.dose).toBeCloseTo(d.o.dose, 1);
    d.run(60 * 6);
    expect(d.o.dose).toBe(0);
  });
  it('IV: a pack on the ground runs to whoever is hurt the most', () => {
    const d = pair({ medpack: 4 }, 600);
    d.p.face = Math.PI;
    give(d);
    d.o.hp = 20;
    d.run(60 * 6);
    expect(d.o.hp).toBeGreaterThan(30);
  });
  it('V: a tent shares as much as a pack holds, puts out fire and lets zombies sleep', () => {
    const d = pair({ medpack: 5 }, 40);
    d.o.hp = 10; d.p.hp = 10; d.o.burn = 3;
    give(d); d.run(20);
    expect([zones(d, 'tent').length, d.o.burn]).toEqual([1, 0]);
    d.sim.spawnZombie(0, 940, 740, 0);
    const i = d.sim.zn - 1;
    d.sim.zrise[i] = 0;
    let slept = false;
    for (let n = 0; n < 60 * 9; n++) { d.o.invuln = d.p.invuln = 1; d.run(1); slept ||= d.sim.zstun[i]! > 0.5; }
    const all = ZONES.medpack.heals * abilityPower(5) * packShare(5);
    expect([zones(d, 'tent').length, slept]).toEqual([0, true]);
    expect(d.o.hp - 10).toBeGreaterThan(all * 0.4);
    // The medic does friends close by some good as well
    expect(d.o.hp - 10 + (d.p.hp - 10) / PACK.self).toBeLessThan(all + 10);
  });
});

describe('Adrenaline', () => {
  const medic = (tier: number) => { const s = scene('medic', { ability: ['adrenaline', tier] }); s.run(1); return s; };
  const inject = (d: { p: Player; run: (ticks: number, buttons?: number) => void }) => { d.p.abilityCd = [0, 0]; d.run(1, BTN_ABILITY2); };
  it('II: whoever the medic touches meanwhile gets half of it', () => {
    const d = pair({ adrenaline: 2 }, 600);
    inject(d);
    expect(d.o.rush).toBe(0);
    d.o.x = d.o.px = 940;
    d.run(2);
    expect(d.forms('adrenaline', RUSHED.needle)).toBe(1);
    expect(d.o.rush).toBeCloseTo(rushSeconds(2) / 2, 1);
  });
  it('II: lasts longer without friends', () => {
    const s = medic(2);
    inject(s);
    expect(s.p.rush).toBeCloseTo(rushSeconds(2) * 1.25, 1);
  });
  it('III: at the end the first ability of a friend and the defibrillator of the medic are ready', () => {
    const d = pair({ adrenaline: 3 }, 100);
    inject(d);
    d.run(60 * Math.floor(rushSeconds(3) - 1));
    d.p.weaponCd[1] = 3; d.o.abilityCd[0] = 9;
    d.run(90);
    expect([Math.max(0, d.p.weaponCd[1]), d.o.abilityCd[0], d.forms('adrenaline', RUSHED.breath)]).toEqual([0, 0, 2]);
  });
  it('IV: the second life throws back everybody around', () => {
    const s = medic(4), id = s.dummy(960, 700);
    inject(s);
    s.sim.god = false;
    Object.assign(s.p, { hp: 1, invuln: 0 });
    s.sim.hurtPlayer(s.p, 50, 0, 0);
    s.events.push(...s.sim.events);
    s.run(15);
    expect([s.p.alive, s.forms(RUSHED.back).length, place(s, id).x > 1000, lost(s, id) > 0]).toEqual([true, 1, true, true]);
  });
  it('V: kills make it longer for everybody, but not forever', () => {
    const s = medic(5);
    inject(s);
    const from = s.p.rush;
    for (let n = 0; n < 40; n++) { const id = s.dummy(1200, 700, 1); s.sim.hurtZombie(at(s, id), 5, 0, 0, 0, false, false); }
    expect(s.p.rush - from).toBeCloseTo(3, 1);
  });
});
