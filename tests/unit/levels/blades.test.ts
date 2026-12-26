import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { CLONE, capacity, type AbilityId, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { KATANA, LEAP, MACHETE, PATH, SHEATH, drawnTo } from '../../../src/sim/levels/blades';
import { BORROW, CLONED, SMOKE, STEPS, VANISHED, steps } from '../../../src/sim/levels/shadows';
import { DASHED } from '../../../src/sim/levels/heavy';
import { AXE, DRAWS, FUMA, GIANT, KUNAI, SEAL, SHURIKEN, moonAt } from '../../../src/sim/levels/thrown';
import { STORMING } from '../../../src/sim/levels/types';
import { WORLD_H, WORLD_W } from '../../../src/sim/map';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_PRIMARY, BTN_SECONDARY, Sim, type Player, type PlayerInput } from '../../../src/sim/sim';
import { SOURCE } from '../../../src/sim/tally';
import { addUnit } from '../../../src/sim/units';
import { checkLevels } from './check';
import { FIRE, scene, type Scene } from './scene';

checkLevels('blades');

const at = (s: Scene, id: number) => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
const lost = (s: Scene, id: number) => 1e6 - s.hp(id);
const zones = (s: Scene, kind: string) => s.sim.zones.filter((z) => z.kind === kind);
/** Like run, but walking. mx 1 is where the player looks. */
function go(s: Scene, ticks: number, buttons = 0, mx = 1, my = 0): void {
  for (let n = 0; n < ticks; n++) { s.sim.events = []; s.sim.step([{ mx, my, ax: 1, ay: 0, buttons }]); s.events.push(...s.sim.events); }
}
const modes = (s: Scene) => s.events.flatMap((e) => (e.t === 'swing' || (e.t === 'shot' && e.player === 0) ? [e.mode ?? 0] : []));
/** One attack, and time until everything it began is over */
const once = (s: Scene, after = 60) => { s.run(1, FIRE); s.run(after); };
function holds(id: WeaponId, tier: number, char: CharacterId = 'ninja', ability?: [AbilityId, number]): Scene {
  const s = scene(char, { weapon: [id, tier], ability });
  s.run(1);
  return s;
}
const snapshot = (sim: Sim) => decodeSnapshot(encodeSnapshot(new Writer(), sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: sim.events, own: new Set() }));

/** Two opponents next to each other. The first one looks at the other. */
function duel(give: { weapon?: [WeaponId, number]; ability?: [AbilityId, number] }, distance = 100) {
  const sim = new Sim(11, 2, { mode: 'arena', rounds: 3, characters: ['ninja', 'survivor'] }), [p, q] = sim.players as [Player, Player];
  const idle: PlayerInput = { mx: 0, my: 0, ax: 1, ay: 0, buttons: 0 };
  const run = (ticks: number, buttons = 0) => { for (let n = 0; n < ticks; n++) { sim.events = []; sim.step([{ ...idle, buttons }, idle]); } };
  run(6);
  sim.map.solid.fill(0);
  sim.barrels = []; sim.units = []; sim.crates = [];
  p.x = p.px = WORLD_W / 2; q.x = q.px = WORLD_W / 2 + distance; p.y = p.py = q.y = q.py = WORLD_H / 2;
  for (const o of [p, q]) { o.invuln = 0; o.stats.crit = 0; o.stats.maxHp = o.hp = 1000; o.stats.regen = 0; }
  if (give.weapon) { p.weapons = [{ id: give.weapon[0], tier: give.weapon[1] }, { id: 'machete', tier: 1 }]; sim.fillWeapons(p); }
  if (give.ability) p.abilities[give.ability[0] === 'clone' ? 1 : 0] = { id: give.ability[0], tier: give.ability[1] };
  return { sim, p, q, run };
}

describe('Machete', () => {
  /** In front of somebody who walks on and on, so that every cut hits */
  const chase = (tier: number, cuts: number, mx = 1) => {
    const s = holds('machete', tier), id = s.dummy(945, 700);
    for (let n = 0; n < 60 * 8 && modes(s).length < cuts; n++) {
      const i = at(s, id);
      s.sim.zx[i] = s.sim.zpx[i] = s.p.x + 40; s.sim.zy[i] = s.sim.zpy[i] = s.p.y;
      go(s, 1, FIRE, mx);
    }
    return s;
  };
  it('II: cuts that hit while walking ahead make faster, a pause ends it', () => {
    const s = chase(2, 6), pace = (o: Scene) => { go(o, 20); const { x } = o.p; go(o, 10); return o.p.x - x; };
    expect(s.p.beat[0]).toBe(PATH.most);
    // 0.8 seconds without a cut are longer than this
    const fast = pace(s);
    s.run(120);
    expect(s.p.beat[0]).toBe(0);
    expect(fast / pace(s)).toBeCloseTo(1 + PATH.faster * PATH.most, 1);
  });
  it('II: neither walking backwards nor cutting air counts', () => {
    expect(chase(2, 5, -1).p.beat[0]).toBe(0);
    const s = holds('machete', 2);
    go(s, 90, FIRE);
    expect(s.p.beat[0]).toBe(0);
  });
  it('III: whoever has less than half left loses an arm and bites half as hard, once', () => {
    const s = holds('machete', 3), whole = s.dummy(940, 680), weak = s.dummy(940, 710);
    s.sim.zhp[at(s, weak)] = 4e5;
    once(s, 40); once(s, 40);
    expect(s.forms(MACHETE.lop)).toHaveLength(1);
    expect([s.sim.zlop[at(s, whole)], s.sim.zlop[at(s, weak)]]).toEqual([0, 1]);
    const bite = (id: number) => {
      s.sim.god = false;
      s.p.stats.maxHp = s.p.hp = 1e4; s.p.stats.regen = s.p.stats.armor = 0; s.p.invuln = 0;
      for (const other of [whole, weak]) s.sim.zstun[at(s, other)] = other === id ? 0 : 1e6;
      const i = at(s, id);
      s.sim.zx[i] = s.sim.zpx[i] = s.p.x + 12; s.sim.zy[i] = s.sim.zpy[i] = s.p.y;
      s.run(3);
      return 1e4 - s.p.hp;
    };
    const hard = bite(whole);
    s.sim.zx[at(s, whole)] = s.sim.zpx[at(s, whole)] = 3000;
    expect(hard).toBeGreaterThan(0);
    expect(bite(weak) / hard).toBeCloseTo(0.5, 1);
  });
  it('IV: at full speed every cut leaps ahead, but nobody who stands is moved', () => {
    const s = chase(4, 8);
    expect(modes(s).slice(0, 4)).toEqual([0, 0, 0, 0]);
    expect(modes(s).slice(5)).toEqual([LEAP, LEAP, LEAP]);
    s.p.kx = s.p.ky = 0;
    s.p.weaponCd[0] = 0;
    s.p.beat[0] = PATH.most;
    const x = s.p.x;
    once(s, 20);
    expect(modes(s).at(-1)).toBe(0);
    expect(s.p.x).toBeCloseTo(x, 0);
  });
});

describe('Katana', () => {
  it('II: a second cut opens half a second later, and holds whoever has it', () => {
    const s = holds('katana', 2), id = s.dummy(960, 700);
    s.sim.zstun[at(s, id)] = 0; s.sim.zspd[at(s, id)] = 0;
    s.run(1, FIRE);
    const first = lost(s, id);
    expect(s.sim.zstun[at(s, id)]).toBeGreaterThan(0.3);
    s.run(20);
    expect(lost(s, id)).toBe(first);
    s.run(15);
    expect(s.forms(KATANA.open)).toHaveLength(1);
    expect(lost(s, id)).toBeCloseTo(first * 1.55, -1);
  });
  it('II: the same one gets no other one for a while', () => {
    const s = holds('katana', 2);
    s.dummy(960, 700);
    s.run(90, FIRE);
    expect(modes(s).length).toBeGreaterThan(2);
    expect(s.forms(KATANA.open)).toHaveLength(1);
  });
  it('III: after a rest the next cut comes out of the sheath, much further', () => {
    const s = holds('katana', 3), far = s.dummy(1100, 700);
    s.run(100);
    expect(s.p.beat[0]).toBe(1);
    s.run(1, FIRE);
    expect(lost(s, far)).toBeGreaterThan(0);
    expect(s.forms(KATANA.draw)).toHaveLength(1);
    // Standing still means staying there
    expect(s.p.x).toBeCloseTo(900, 0);
    const hasty = holds('katana', 3), same = hasty.dummy(1100, 700);
    once(hasty, 40);
    expect(lost(hasty, same)).toBe(0);
  });
  it('III: whoever walks ahead goes along, never into a wall', () => {
    const ready = () => { const s = holds('katana', 3); s.run(100); return s; }, s = ready();
    go(s, 1);
    const from = s.p.x;
    go(s, 1, FIRE);
    expect(s.p.x - from).toBeGreaterThan(SHEATH.way - 20);
    const walled = ready(), solid = walled.sim.map.isSolid.bind(walled.sim.map);
    walled.sim.map.isSolid = (x, y) => x > 1000 || solid(x, y);
    go(walled, 1, FIRE);
    expect(walled.p.x).toBeLessThan(1000);
    // Sideways is no way ahead
    const aside = ready();
    go(aside, 1, FIRE, 0, 1);
    expect(aside.p.x).toBeCloseTo(900, 0);
    expect(drawnTo(aside)).toBeNull();
  });
  it('IV: everybody a drawn cut touches is cut again, harder the more they are', () => {
    const after = (many: number) => {
      const s = holds('katana', 4), ids = Array.from({ length: many }, (_, n) => s.dummy(960 + n * 25, 700));
      s.run(70);
      s.run(1, FIRE);
      const before = lost(s, ids[0]!);
      s.run(70);
      return { s, more: lost(s, ids[0]!) / before };
    };
    const one = after(1), six = after(6);
    expect(one.s.forms(KATANA.petals)).toHaveLength(0);
    expect(six.s.forms(KATANA.petals)).toHaveLength(6);
    expect(six.more).toBeGreaterThan(one.more + 0.3);
  });
});

describe('Shuriken', () => {
  it('II: a star that hits two comes back into the hand', () => {
    const s = holds('shuriken', 2);
    s.sim.god = false;
    s.dummy(980, 700); s.dummy(1030, 700);
    const full = s.p.ammo[0];
    s.run(1, FIRE);
    expect(s.p.ammo[0]).toBe(full - 1);
    s.run(40);
    expect(s.forms(SHURIKEN.back).length).toBeGreaterThan(0);
    expect(s.p.ammo[0]).toBe(full);
    expect(full).toBeLessThanOrEqual(capacity('shuriken', 2));
  });
  it('III: a star that found nobody lies there and joins the next throw', () => {
    const s = holds('shuriken', 3);
    once(s, 80);
    const [star] = zones(s, 'star');
    expect(star).toBeDefined();
    star!.x = 1000; star!.y = 740;
    const id = s.dummy(1100, 700);
    s.run(1, FIRE);
    expect(s.forms(SHURIKEN.loose)).toHaveLength(1);
    expect(zones(s, 'star')).toHaveLength(0);
    s.run(40);
    const alone = holds('shuriken', 3), same = alone.dummy(1100, 700);
    once(alone, 40);
    expect(lost(s, id)).toBeGreaterThan(lost(alone, same) * 1.3);
  });
  it('IV: the fifth throw draws lines between the places, and waits until there are two', () => {
    const s = holds('shuriken', 4), aside = s.dummy(1000, 760);
    for (let n = 0; n < 6; n++) once(s, 25);
    expect(modes(s)).not.toContain(DRAWS);
    s.sim.zones = [];
    const p = s.p;
    p.beat[0] = 5;
    for (const y of [700, 830]) s.sim.zones.push({ ...{ id: y, kind: 'sign', owner: 0, x: 1000, y, r: 8, life: 3 } } as never);
    const before = lost(s, aside);
    s.run(1, FIRE);
    expect(modes(s).at(-1)).toBe(DRAWS);
    expect(s.forms(SHURIKEN.line)).toHaveLength(1);
    expect(lost(s, aside)).toBeGreaterThan(before);
    expect(zones(s, 'sign')).toHaveLength(0);
  });
});

describe('Kunai', () => {
  /** So far away that not all three of a throw hit */
  const FAR = 1180;
  it('II: two of them hold whoever they hit', () => {
    const s = holds('kunai', 2), id = s.dummy(980, 700), i = at(s, id);
    s.sim.zspd[i] = 0; s.sim.zstun[i] = 0;
    s.sim.zrot[i] = Math.PI;
    while (!s.forms(KUNAI.pin).length && s.sim.tick < 600) s.run(1, FIRE);
    expect(s.forms(KUNAI.pin)).toHaveLength(1);
    expect(s.sim.zstun[i]).toBeGreaterThan(0.6);
  });
  it('III: the third seal sets them off, and hurts others as well', () => {
    const s = holds('kunai', 3), near = (s.dummy(980, 700), s.dummy(1010, 745));
    while (!s.forms(KUNAI.seal).length && s.sim.tick < 900) s.run(1, FIRE);
    expect(s.forms(KUNAI.seal)[0]!.n).toBe(SEAL.hits);
    expect(lost(s, near)).toBeGreaterThan(0);
  });
  it('III: a blade sets them off at once', () => {
    const s = holds('kunai', 3), id = s.dummy(FAR, 700), i = at(s, id);
    once(s, 40);
    expect(s.sim.zmark[i]).toBeGreaterThan(0);
    expect(s.forms(KUNAI.seal)).toHaveLength(0);
    s.sim.zx[i] = s.sim.zpx[i] = 940;
    s.run(30, BTN_SECONDARY);
    expect(s.forms(KUNAI.seal)).toHaveLength(1);
    expect(s.sim.zmark[i]).toBe(0);
  });
  /** One with seals, then vanishing */
  const flash = (face: number) => {
    const s = holds('kunai', 4, 'ninja', ['vanish', 1]), id = s.dummy(FAR, 700), i = at(s, id);
    s.sim.zrot[i] = Math.PI;
    once(s, 40);
    expect(s.sim.zmark[i]).toBeGreaterThan(0);
    s.sim.events = [];
    s.sim.step([{ mx: 0, my: 0, ax: Math.cos(face), ay: Math.sin(face), buttons: BTN_ABILITY1 }]);
    s.events.push(...s.sim.events);
    return s;
  };
  it('IV: vanishing while looking at a sealed one ends behind them, and every seal goes off', () => {
    const s = flash(0);
    expect(s.p.x).toBeGreaterThan(FAR + 10);
    expect(s.forms(KUNAI.leap)).toHaveLength(1);
    s.run(20);
    expect(s.forms(KUNAI.seal)).toHaveLength(1);
  });
  it('IV: whoever looks away stays, the seals go off all the same', () => {
    const s = flash(Math.PI);
    expect(s.p.x).toBeCloseTo(900, -1);
    s.run(20);
    expect([s.forms(KUNAI.leap).length, s.forms(KUNAI.seal).length]).toEqual([0, 1]);
  });
  it('arena: two hold an opponent, three go off, and the leap has to rest', () => {
    const d = duel({ weapon: ['kunai', 4], ability: ['vanish', 1] }, 120), events: string[] = [];
    let held = 0;
    for (let n = 0; n < 200; n++) { d.p.vanish = 0; d.run(1, FIRE); held = Math.max(held, d.q.stun); for (const e of d.sim.events) if (e.t === 'form') events.push(`${e.of}${e.kind}`); }
    expect(held).toBeGreaterThan(0);
    expect(events).toContain(`kunai${KUNAI.pin}`);
    expect(events).toContain(`kunai${KUNAI.seal}`);
  });
  it('arena: the leap only goes a short way, and has to rest', () => {
    const leap = (distance: number, before = 0) => {
      const d = duel({ weapon: ['kunai', 4], ability: ['vanish', 1] }, distance), put = () => d.sim.due.push({ t: 5, of: 'kunai', tier: 4, kind: 21, by: 0, z: -2, x: 0, y: 0, dmg: 0, n: 0 });
      let leaps = 0;
      for (let n = 0; n <= before; n++) {
        d.p.x = d.p.px = d.q.x - distance; d.p.y = d.p.py = d.q.y; d.p.vanish = 0; d.p.abilityCd = [0, 0];
        put();
        d.run(1);
        d.run(1, BTN_ABILITY1);
        leaps += d.sim.events.filter((e) => e.t === 'form' && e.of === 'kunai' && e.kind === KUNAI.leap).length;
      }
      return leaps;
    };
    expect([leap(250), leap(380), leap(250, 1)]).toEqual([1, 0, 1]);
  });
});

describe('Axe', () => {
  it('II: axes stay in the ground, and walking over them picks them up', () => {
    const s = holds('axe', 2);
    s.sim.god = false;
    const full = s.p.ammo[0];
    s.run(1, FIRE);
    s.run(50);
    const [axe] = zones(s, 'axe');
    expect(axe).toBeDefined();
    s.p.ammo[0] = full - 1; s.p.reload = 0;
    s.p.x = s.p.px = axe!.x; s.p.y = s.p.py = axe!.y;
    s.run(1);
    expect(s.p.ammo[0]).toBe(full);
    expect(zones(s, 'axe')).toHaveLength(0);
    expect(s.forms(AXE.taken)).toHaveLength(1);
  });
  it('II: with a full hand they stay where they are', () => {
    const s = holds('axe', 2);
    s.run(1, FIRE); s.run(50);
    const [axe] = zones(s, 'axe');
    s.p.ammo[0] = capacity('axe', 2);
    s.p.x = s.p.px = axe!.x; s.p.y = s.p.py = axe!.y;
    s.run(1);
    expect(zones(s, 'axe')).toHaveLength(1);
  });
  it('III: the fewer are left, the harder they hit', () => {
    const s = holds('axe', 3), id = s.dummy(980, 700), dealt: number[] = [];
    s.sim.god = false;
    while (dealt.length < 3 && s.sim.tick < 900) { const before = lost(s, id), n = modes(s).length; s.run(1, FIRE); if (modes(s).length > n) { s.run(24); dealt.push(lost(s, id) - before); } }
    expect(dealt[1]! / dealt[0]!).toBeCloseTo(1.15, 1);
    expect(dealt[2]! / dealt[0]!).toBeCloseTo(1.3, 1);
  });
  it('IV: the last one rolls through a row, and all of them come home', () => {
    const s = holds('axe', 4), row = [980, 1030, 1080].map((x) => s.dummy(x, 700));
    s.sim.god = false;
    while (!modes(s).includes(GIANT) && s.sim.tick < 900) s.run(1, FIRE);
    expect(modes(s)).toEqual([0, 1, GIANT]);
    const before = lost(s, row[2]!);
    s.run(75);
    expect(lost(s, row[2]!)).toBeGreaterThan(before);
    expect(s.forms(AXE.home).length).toBeGreaterThan(1);
    s.run(40);
    expect(s.p.ammo[0]).toBe(capacity('axe', 4));
    expect(zones(s, 'axe')).toHaveLength(0);
  });
});

describe('Fuma', () => {
  const out = (s: Scene) => { for (let i = 0; i < s.sim.bn; i++) if (s.sim.bowner[i] === 0) return { x: s.sim.bx[i]!, y: s.sim.by[i]! }; return null; };
  const until = (s: Scene, kind: number) => { while (!s.forms(kind).length && s.sim.tick < 300) s.run(1); };
  it('II: it stands at the farthest point for a while and cuts three times', () => {
    const s = holds('fuma', 2);
    s.run(1, FIRE);
    until(s, FUMA.cut);
    const there = out(s)!, id = s.dummy(there.x + 30, there.y);
    s.run(20);
    expect(out(s)!.x).toBeCloseTo(there.x, 0);
    expect(lost(s, id)).toBeGreaterThan(0);
    s.run(120);
    expect(s.forms(FUMA.cut)).toHaveLength(3);
    expect(out(s)).toBeNull();
  });
  it('III: it follows the steps of whoever has thrown it', () => {
    const y = (tier: number) => { const s = holds('fuma', tier); s.run(1, FIRE); go(s, 25, 0, 0, 1); return out(s)!.y; };
    expect(Math.abs(y(2) - 700)).toBeLessThan(5);
    expect(y(3)).toBeGreaterThan(760);
  });
  it('IV: a shadow circles its owner until it is caught, which cuts all around', () => {
    const s = holds('fuma', 4), id = s.dummy(900, 700 + 70);
    expect(moonAt(s.sim, s.p)).toBeNull();
    s.run(1, FIRE);
    s.run(10);
    expect(moonAt(s.sim, s.p)).not.toBeNull();
    s.run(60);
    const before = lost(s, id);
    expect(before).toBeGreaterThan(0);
    until(s, FUMA.caught);
    expect(s.forms(FUMA.caught)).toHaveLength(1);
    expect(moonAt(s.sim, s.p)).toBeNull();
    expect(lost(s, id)).toBeGreaterThan(before);
  });
});

describe('Vanish', () => {
  const hides = (tier: number) => { const s = holds('machete', 1, 'ninja', ['vanish', tier]); return s; };
  it('II: whoever stands there is stunned, but not hurt', () => {
    const s = hides(2), near = s.dummy(960, 700), far = s.dummy(900 + SMOKE.r + 60, 700);
    for (const id of [near, far]) { s.sim.zstun[at(s, id)] = 0; s.sim.zspd[at(s, id)] = 0; }
    s.run(1, BTN_ABILITY1);
    expect(s.sim.zstun[at(s, near)]).toBeGreaterThan(0.6);
    expect(s.sim.zstun[at(s, far)]).toBe(0);
    expect(lost(s, near)).toBe(0);
  });
  it('III: the first blow also falls on the three it has walked past', () => {
    const s = hides(3), ids = [920, 1000, 1080, 1160].map((x) => s.dummy(x, 725)), target = s.dummy(1290, 700);
    s.run(1, BTN_ABILITY1);
    while (s.p.x < 1245) go(s, 1);
    expect(steps(s.p)).toBe(STEPS.most);
    s.run(1, BTN_ABILITY1);
    s.run(1, FIRE);
    expect(ids.map((id) => lost(s, id) > 0)).toEqual([true, true, true, false]);
    expect(lost(s, target)).toBeGreaterThan(0);
    expect(s.forms(VANISHED.slash)).toHaveLength(3);
    expect(steps(s.p)).toBe(0);
  });
  it('IV: a kill out of hiding hides again, twice at most, and striking ends it', () => {
    const s = hides(4);
    s.run(1, BTN_ABILITY1); s.run(2);
    s.run(1, BTN_ABILITY1);
    let again = 0;
    for (let n = 0; n < 4; n++) {
      s.dummy(940, 700, 1);
      s.p.weaponCd[0] = 0;
      s.run(1, FIRE);
      if (s.p.vanish > 0) again++;
      s.run(1);
      s.p.weaponCd[0] = 1;
      s.run(1, FIRE);
      expect(s.p.vanish).toBeLessThanOrEqual(0);
      s.run(1);
    }
    expect(again).toBe(BORROW.most);
  });
  it('V: whoever stands in the night sees nobody, and blades hit them as from behind', () => {
    const s = hides(5), id = s.dummy(1000, 700), i = at(s, id);
    s.run(1, BTN_ABILITY1); s.run(1);
    s.run(1, BTN_ABILITY1);
    expect(zones(s, 'night')).toHaveLength(1);
    s.p.ambush = 0;
    s.sim.god = false; s.p.invuln = 0;
    s.sim.zstun[i] = 0; s.sim.zrot[i] = Math.PI;
    s.sim.zx[i] = s.sim.zpx[i] = 915;
    const hp = s.p.hp;
    s.run(30);
    expect(s.p.hp).toBeGreaterThanOrEqual(hp);
    s.sim.zstun[i] = 1e6; s.sim.zx[i] = s.sim.zpx[i] = 940; s.sim.zy[i] = s.sim.zpy[i] = 700; s.sim.zrot[i] = Math.PI;
    s.events.length = 0;
    s.run(1, FIRE);
    expect(s.events.some((e) => e.t === 'stab')).toBe(true);
    s.sim.zones = [];
    s.run(60);
    s.sim.zrot[i] = Math.PI;
    s.events.length = 0;
    s.run(1, FIRE);
    expect(s.events.some((e) => e.t === 'stab')).toBe(false);
  });
});

describe('Clone', () => {
  const cloned = (tier: number, weapon: WeaponId = 'machete') => { const s = holds(weapon, 1, 'ninja', ['clone', tier]); s.run(1, BTN_ABILITY2); s.run(1); return s; };
  const clones = (s: Scene) => s.sim.units.filter((u) => u.kind === 'decoy' || u.kind === 'double');
  it('II: it strikes along, wherever its owner is, with blades and with thrown ones', () => {
    for (const weapon of ['machete', 'shuriken'] as const) {
      const hurt = (tier: number) => {
        const s = cloned(tier, weapon), id = s.dummy(900, 660);
        s.p.x = s.p.px = 1500;
        for (let n = 0; n < 3; n++) once(s, 25);
        return lost(s, id);
      };
      expect(hurt(1), weapon).toBe(0);
      expect(hurt(2), weapon).toBeGreaterThan(0);
    }
  });
  it('III: stars fly out of the burst, further than it reaches', () => {
    const hurt = (tier: number) => {
      const s = cloned(tier), id = s.dummy(900 + CLONE.radius + 60, 700);
      s.p.x = s.p.px = 1700;
      clones(s)[0]!.life = 0.01;
      s.run(40);
      return [lost(s, id) > 0, s.forms(CLONED.gift).length];
    };
    expect(hurt(2)).toEqual([false, 0]);
    expect(hurt(3)).toEqual([true, 1]);
  });
  it('IV: places can be swapped twice', () => {
    const swaps = (tier: number) => {
      const s = cloned(tier);
      let n = 0;
      s.p.x = s.p.px = 1200;
      for (let i = 0; i < 4; i++) { const { x } = s.p; s.run(1, BTN_ABILITY2); s.run(3); if (Math.abs(s.p.x - x) > 200) n++; }
      return n;
    };
    expect([swaps(3), swaps(4)]).toEqual([1, 2]);
  });
  it('V: three of them, and the swap goes to the one closest to where one looks', () => {
    const s = cloned(5);
    expect(clones(s)).toHaveLength(3);
    const [a, b, c] = clones(s);
    Object.assign(a!, { x: 600, y: 700 }); Object.assign(b!, { x: 1200, y: 720 }); Object.assign(c!, { x: 900, y: 1000 });
    s.run(1, BTN_ABILITY2);
    expect([s.p.x, s.p.y].map(Math.round)).toEqual([1200, 720]);
  });
  it('V: a new cast takes the place of all three', () => {
    const s = cloned(5), old = clones(s);
    // Swapped as often as it goes
    for (const u of old) u.kind = 'double';
    s.p.abilityCd = [0, 0];
    s.run(1, BTN_ABILITY2);
    expect(clones(s)).toHaveLength(3);
    expect(clones(s).some((u) => old.includes(u))).toBe(false);
  });
  it('arena: only one', () => {
    const d = duel({ ability: ['clone', 5] }, 400);
    d.run(1, BTN_ABILITY2);
    expect(d.sim.units.filter((u) => u.kind === 'decoy')).toHaveLength(1);
  });
});

describe('Everywhere', () => {
  it('neither a clone nor an image repeats what a bullet storm fires', () => {
    for (const [id, kind, tier, echo] of [['clone', 'decoy', 2, CLONED.echo], ['dash', 'image', 5, DASHED.echo]] as const) {
      const fired = (storm: boolean) => {
        const s = scene('gunner', { weapon: ['smg', 1] });
        s.p.abilities = [{ id, tier }, { id: 'storm', tier: 5 }];
        s.dummy(1000, 700);
        const u = addUnit(s.sim, s.p, kind, 900, 700, 1)!;
        u.state = tier;
        s.run(1);
        u.cd = 0; s.p.follow = 1;
        s.sim.events = [];
        const before = s.sim.bn;
        s.sim.attack(s.p, 0, storm ? { angle: 0, source: SOURCE.storm, level: 5, mode: STORMING } : {});
        // A clone fires a bullet of its own, an image shows that it does
        return [s.sim.bn - before, s.sim.events.some((e) => e.t === 'form' && e.of === id && e.kind === echo)];
      };
      expect(fired(true), id).toEqual([1, false]);
      expect(fired(false), id).toEqual([2, id === 'dash']);
    }
  });
  it('saves keep what is put off and who has lost an arm', () => {
    const s = holds('katana', 2), id = s.dummy(960, 700);
    s.run(1, FIRE);
    s.sim.zlop[at(s, id)] = 1;
    const loaded = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!;
    expect(loaded.due).toEqual(s.sim.due);
    expect(loaded.due).toHaveLength(1);
    expect(loaded.zlop[Array.from(loaded.zid.subarray(0, loaded.zn)).indexOf(id)]).toBe(1);
  });
  it('clients get what lies around, the state of a clone and what the hand counts', () => {
    const s = holds('shuriken', 3, 'ninja', ['clone', 5]);
    once(s, 80);
    s.run(1, BTN_ABILITY2);
    s.p.beat[0] = 3;
    const there = snapshot(s.sim);
    expect(there.zones.map((z) => z.kind)).toContain('star');
    expect(there.units.filter((u) => u.kind === 'decoy').map((u) => (u.state ?? 0) & 7)).toEqual([5, 5, 5]);
    expect(there.players[0]!.beat[0]).toBeCloseTo(3);
  });
  it('a client predicts, but hurts nobody, puts nothing down and puts nothing off', () => {
    for (const [weapon, ability] of [['machete', 'vanish'], ['katana', 'vanish'], ['shuriken', 'clone'], ['kunai', 'vanish'], ['axe', 'clone'], ['fuma', 'clone']] as const) {
      const s = holds(weapon, 4, 'ninja', [ability, 5]), id = s.dummy(950, 700);
      s.sim.replica = true;
      for (const buttons of [FIRE, ability === 'vanish' ? BTN_ABILITY1 : BTN_ABILITY2, 0, BTN_PRIMARY]) s.run(40, buttons);
      expect([weapon, lost(s, id), s.sim.zones.length, s.sim.due.length, s.sim.units.length]).toEqual([weapon, 0, 0, 0, 0]);
    }
  });
});
