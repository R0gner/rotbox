import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { CLONE, WEAPONS, Z_BOSS, capacity, type AbilityId, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { BULK, CHOP, HORIZON, KATANA, KING, LEAP, LOPPED, MACHETE, PAPER, PATH, PETAL, PETALS, QUICK, REAR, SOLO } from '../../../src/sim/levels/blades';
import { BORROW, CLONED, SMOKE, STEPS, VANISHED, steps } from '../../../src/sim/levels/shadows';
import { DASHED } from '../../../src/sim/levels/heavy';
import { AXE, COFFIN, DANDELION, DANDY, DRAWS, FERRIS, FLOP, FUMA, GIANT, HOVER, KUNAI, LINES, MOON, PIN, PINBALL, POCKETS, RAGNAROK, ROLL, SAW, SHURIKEN, moonAt } from '../../../src/sim/levels/thrown';
import { beatOf, setBeat } from '../../../src/sim/levels/toolbox';
import { climber } from '../../../src/sim/rung';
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
  if (give.weapon) { p.weapons = [{ id: give.weapon[0], ...climber(give.weapon[1]) }, { id: 'machete', tier: 1 }]; sim.fillWeapons(p); }
  if (give.ability) p.abilities[give.ability[0] === 'clone' ? 1 : 0] = { id: give.ability[0], tier: give.ability[1] };
  return { sim, p, q, run };
}

/** The four ways that lead to a level IV */
const WAYS = [4, 12, 20, 28];
/** One attack after the other at whoever stays there. What each took, and its mode */
function row(s: Scene, id: number, times: number, after = 40): { took: number; mode: number }[] {
  const i = at(s, id), x = s.sim.zx[i]!, y = s.sim.zy[i]!;
  return Array.from({ length: times }, () => {
    s.sim.zx[i] = s.sim.zpx[i] = x; s.sim.zy[i] = s.sim.zpy[i] = y; s.sim.zkx[i] = s.sim.zky[i] = 0;
    s.p.weaponCd[0] = 0; s.sim.fillWeapons(s.p);
    const before = lost(s, id);
    s.run(1, FIRE); s.run(after);
    return { took: lost(s, id) - before, mode: modes(s).at(-1)! };
  });
}
const flying = (s: Scene) => Array.from({ length: s.sim.bn }, (_, i) => i).filter((i) => s.sim.bowner[i] === 0);
/** Every so many attacks one is special, whatever was chosen before */
const everyWay = (id: WeaponId, n: number, bit: number) => {
  for (const rung of WAYS) {
    const s = holds(id, rung), z = s.dummy(960, 700);
    expect(row(s, z, n * 2).map((a) => (a.mode & bit) > 0), `${id} ${rung}`).toEqual(Array.from({ length: n * 2 }, (_, k) => (k + 1) % n === 0));
  }
};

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
  it('II Trailblazer: every cut that hits makes faster, a pause ends it', () => {
    const s = chase(2, 6), pace = (o: Scene) => { go(o, 20); const { x } = o.p; go(o, 10); return o.p.x - x; };
    expect(beatOf(s.p, 0, 2)).toBe(PATH.most);
    // 0.8 seconds without a cut are longer than this
    const fast = pace(s);
    s.run(120);
    expect(beatOf(s.p, 0, 2)).toBe(0);
    expect(fast / pace(s)).toBeCloseTo(1 + PATH.faster * PATH.most, 1);
  });
  it('II Trailblazer: cutting air does not count', () => {
    const s = holds('machete', 2);
    go(s, 90, FIRE);
    expect(beatOf(s.p, 0, 2)).toBe(0);
  });
  it('II Quality Time: harder as long as there is only one', () => {
    const cut = (rung: number, many: number) => { const s = holds('machete', rung), id = s.dummy(945, 700); for (let n = 1; n < many; n++) s.dummy(945, 700 + n * 6); once(s, 5); return { took: lost(s, id), seen: s.forms(MACHETE.solo).length }; };
    expect(cut(10, 1).took / cut(10, 2).took).toBeCloseTo(SOLO.damage, 2);
    expect([cut(10, 1).seen, cut(10, 2).seen, cut(2, 1).seen]).toEqual([1, 0, 0]);
  });
  it('III Disarming: whoever is cut bites weaker from then on', () => {
    const s = holds('machete', 3), cut = s.dummy(940, 700), whole = s.dummy(1200, 700);
    once(s, 40); once(s, 40);
    expect(s.forms(MACHETE.lop)).toHaveLength(1);
    expect([s.sim.zlop[at(s, whole)], s.sim.zlop[at(s, cut)]]).toEqual([0, 1]);
    const bite = (id: number) => {
      s.sim.god = false;
      s.p.stats.maxHp = s.p.hp = 1e4; s.p.stats.regen = s.p.stats.armor = s.p.stats.dodge = 0; s.p.invuln = 0;
      for (const other of [whole, cut]) { const i = at(s, other); s.sim.zstun[i] = other === id ? 0 : 1e6; s.sim.zx[i] = s.sim.zpx[i] = other === id ? s.p.x + 12 : 3000; s.sim.zy[i] = s.sim.zpy[i] = s.p.y; }
      s.run(3);
      return 1e4 - s.p.hp;
    };
    const hard = bite(whole);
    expect(hard).toBeGreaterThan(0);
    expect(bite(cut) / hard).toBeCloseTo(LOPPED, 1);
  });
  it('III Bulk Discount: the more of them, the harder everybody is hit, up to a limit', () => {
    const cut = (many: number) => { const s = holds('machete', 19), id = s.dummy(945, 700); for (let n = 1; n < many; n++) s.dummy(945, 700 + (n % 2 ? n : -n) * 2); once(s, 5); return lost(s, id); };
    const one = cut(1);
    expect(cut(3) / one).toBeCloseTo(1 + 2 * BULK.each, 2);
    expect(cut(12) / one).toBeCloseTo(1 + BULK.most, 2);
  });
  it('IV Jungle King: every third cut leaps ahead and cuts all around, but nobody who stands is moved', () => {
    everyWay('machete', KING.every, LEAP);
    for (const rung of WAYS) {
      const s = holds('machete', rung);
      setBeat(s.p, 0, 4, KING.every - 1);
      const side = s.dummy(910, 745);
      once(s, 20);
      expect(lost(s, side), `${rung} all around`).toBeGreaterThan(0);
      expect(s.p.x).toBeCloseTo(900, 0);
      const way = (beat: number) => { const w = holds('machete', rung); go(w, 5); setBeat(w.p, 0, 4, beat); const { x } = w.p; go(w, 1, FIRE); go(w, 15); return w.p.x - x; };
      expect(way(KING.every - 1) - way(0), `${rung} ahead`).toBeGreaterThan(20);
    }
  });
});

describe('Katana', () => {
  it('II Paper Cut: it hurts once more, a little later', () => {
    const s = holds('katana', 2), id = s.dummy(960, 700);
    s.run(1, FIRE);
    const first = lost(s, id);
    s.run(Math.round(PAPER.after * 60) - 5);
    expect(lost(s, id)).toBe(first);
    s.run(10);
    expect(s.forms(KATANA.open)).toHaveLength(1);
    expect(lost(s, id) / first).toBeCloseTo(1 + PAPER.damage, 1);
  });
  it('II Chop-Chop: after a cut the next one comes at once, then there is a pause', () => {
    const waits = (rung: number) => {
      const s = holds('katana', rung), when: number[] = [];
      for (let n = 0; n < 200 && when.length < 5; n++) { const had = modes(s).length; s.run(1, FIRE); if (modes(s).length > had) when.push(n); }
      return { gaps: when.slice(1).map((n, i) => n - when[i]!), modes: modes(s) };
    };
    const { gaps, modes: seen } = waits(10), usual = waits(1).gaps[0]!;
    expect(seen.map((m) => m & QUICK)).toEqual([0, QUICK, 0, QUICK, 0]);
    expect(gaps[0]! / usual).toBeCloseTo(CHOP.next, 1);
    expect(Math.abs(gaps[1]! - usual)).toBeLessThanOrEqual(1);
  });
  it('III Horizon: every fourth cut reaches much further, and nobody is moved', () => {
    for (const rung of [3, 11]) {
      const s = holds('katana', rung), far = s.dummy(900 + WEAPONS.katana.range! * 2, 700), took = row(s, far, HORIZON.every * 2);
      expect(took.map((a) => a.took > 0), `${rung}`).toEqual([false, false, false, true, false, false, false, true]);
      expect(s.forms(KATANA.far)).toHaveLength(2);
      expect(s.p.x).toBeCloseTo(900, 0);
    }
  });
  it('III Rear View: those behind are cut as well, a little weaker', () => {
    for (const rung of [19, 27]) {
      const s = holds('katana', rung), front = s.dummy(950, 700), back = s.dummy(850, 700);
      s.run(2, FIRE);
      expect(lost(s, back) / lost(s, front), `${rung}`).toBeCloseTo(REAR.damage, 1);
    }
    const plain = holds('katana', 3), back = plain.dummy(850, 700);
    plain.run(2, FIRE);
    expect(lost(plain, back)).toBe(0);
  });
  it('IV Thousand Petals: every fifth cut is followed by petals all around', () => {
    everyWay('katana', PETALS.every, PETAL);
    for (const rung of WAYS) {
      const s = holds('katana', rung), side = s.dummy(900, 700 + PETALS.r - 25);
      setBeat(s.p, 0, 4, PETALS.every - 1);
      s.run(1, FIRE);
      expect(lost(s, side)).toBe(0);
      s.run(Math.round(PETALS.after * 60) + 2);
      expect(s.forms(KATANA.petals)).toHaveLength(1);
      expect(lost(s, side)).toBeGreaterThan(0);
    }
  });
});

describe('Shuriken', () => {
  it('II Boomerang: a star that hits somebody comes back into the hand', () => {
    const left = (rung: number) => {
      const s = holds('shuriken', rung);
      s.sim.god = false;
      s.dummy(980, 700);
      const full = s.p.ammo[0];
      s.run(1, FIRE);
      expect(s.p.ammo[0]).toBe(full - 1);
      s.run(60);
      return [s.p.ammo[0] - full, s.forms(SHURIKEN.back).length];
    };
    expect(left(2)).toEqual([0, 1]);
    expect(left(10)).toEqual([-1, 0]);
  });
  it('II Pinball: one star hits several of them', () => {
    const hits = (rung: number) => { const s = holds('shuriken', rung), ids = [970, 1010, 1050, 1090, 1130].map((x) => s.dummy(x, 700)); once(s, 50); return ids.filter((id) => lost(s, id) > 0).length; };
    expect(hits(10)).toBeGreaterThan(hits(2));
    expect(hits(10)).toBeGreaterThanOrEqual(PINBALL.passes);
  });
  it('III Stragglers: a star that lies there joins the next throw', () => {
    for (const rung of [3, 11]) {
      const s = holds('shuriken', rung);
      once(s, 80);
      const [star] = zones(s, 'star');
      expect(star, `${rung}`).toBeDefined();
      star!.x = 1000; star!.y = 740;
      const id = s.dummy(1100, 700);
      s.run(1, FIRE);
      expect(s.forms(SHURIKEN.loose)).toHaveLength(1);
      expect(zones(s, 'star')).toHaveLength(0);
      s.run(40);
      const alone = holds('shuriken', rung), same = alone.dummy(1100, 700);
      once(alone, 40);
      expect(lost(s, id)).toBeGreaterThan(lost(alone, same) * 1.3);
    }
  });
  it('III Circular Saw: it saws on in the first one it hits, and only there', () => {
    for (const rung of [19, 27]) {
      const s = holds('shuriken', rung), id = s.dummy(980, 700);
      s.dummy(1030, 700);
      while (!lost(s, id)) s.run(1, FIRE);
      const first = lost(s, id);
      s.run(Math.round(SAW.pause * SAW.times * 60) + 4);
      expect(s.forms(SHURIKEN.saw), `${rung}`).toHaveLength(SAW.times);
      expect(lost(s, id) / first).toBeCloseTo(1 + SAW.times * SAW.damage, 1);
    }
  });
  it('IV Constellation: the fifth throw draws lines between the places, and waits until there are two', () => {
    for (const rung of WAYS) {
      const s = holds('shuriken', rung), aside = s.dummy(1000, 760);
      for (let n = 0; n < 6; n++) once(s, 25);
      expect(modes(s).some((m) => m & DRAWS), `${rung}`).toBe(false);
      s.sim.zones = [];
      s.sim.fillWeapons(s.p); s.p.weaponCd[0] = 0;
      expect(beatOf(s.p, 0, 4)).toBe(LINES.every);
      for (const y of [700, 830]) s.sim.zones.push({ ...{ id: y, kind: 'sign', owner: 0, x: 1000, y, r: 8, life: 3 } } as never);
      const before = lost(s, aside);
      s.run(1, FIRE);
      expect(modes(s).at(-1)! & DRAWS).toBe(DRAWS);
      expect(s.forms(SHURIKEN.line)).toHaveLength(1);
      expect(lost(s, aside)).toBeGreaterThan(before);
      expect(zones(s, 'sign')).toHaveLength(0);
    }
  });
});

describe('Kunai', () => {
  it('II Thumbtack: every hit holds for a moment, a boss for much less', () => {
    const held = (rung: number, type = 0) => { const s = holds('kunai', rung), id = s.dummy(980, 700, 1e6, type), i = at(s, id); s.sim.zstun[i] = 0; s.sim.zspd[i] = 0; while (!lost(s, id)) s.run(1, FIRE); return s.sim.zstun[i]!; };
    expect(held(2)).toBeCloseTo(PIN.seconds, 1);
    expect(held(2, Z_BOSS)).toBeLessThan(PIN.seconds / 2);
    expect(held(10)).toBe(0);
  });
  it('II Money Back: whoever kills has a full hand again', () => {
    const s = holds('kunai', 10);
    s.sim.god = false;
    s.dummy(980, 700, 1);
    const full = s.p.ammo[0];
    s.run(1, FIRE);
    expect(s.p.ammo[0]).toBeLessThan(full);
    s.run(20);
    expect(s.p.ammo[0]).toBe(full);
    expect(s.forms(KUNAI.refund).length).toBeGreaterThan(0);
  });
  it('III Firecracker: the third one in the same body goes off, and hurts others as well', () => {
    for (const rung of [3, 11]) {
      const s = holds('kunai', rung), near = (s.dummy(980, 700), s.dummy(1000, 755));
      while (!s.forms(KUNAI.bang).length && s.sim.tick < 900) s.run(1, FIRE);
      expect(s.forms(KUNAI.bang), `${rung}`).toHaveLength(1);
      expect(lost(s, near)).toBeGreaterThan(0);
    }
  });
  it('III Coffin Nail: the less health is left, the harder', () => {
    for (const rung of [19, 27]) {
      const took = (share: number) => { const s = holds('kunai', rung), id = s.dummy(980, 700), i = at(s, id); s.sim.zhp[i] = 1e6 * share; while (s.hp(id) === 1e6 * share) s.run(1, FIRE); s.run(5); return { took: 1e6 * share - s.hp(id), seen: s.forms(KUNAI.nail).length > 0 }; };
      expect(took(0.1).took / took(1).took, `${rung}`).toBeCloseTo(1 + COFFIN.most * 0.9, 1);
      expect([took(0.1).seen, took(1).seen]).toEqual([true, false]);
    }
  });
  it('IV Dandelion: every fourth throw flies to all sides', () => {
    everyWay('kunai', DANDY.every, DANDELION);
    for (const rung of WAYS) {
      const s = holds('kunai', rung), back = s.dummy(780, 700), sides = Array.from({ length: 5 }, (_, n) => { const a = ((n + 2.5) / (DANDY.seeds + 1)) * Math.PI * 2; return s.dummy(900 + Math.cos(a) * 60, 700 + Math.sin(a) * 60); });
      setBeat(s.p, 0, 4, DANDY.every - 1);
      s.run(1, FIRE);
      expect(flying(s).length, `${rung}`).toBe(DANDY.seeds + WEAPONS.kunai.pellets!);
      s.run(30);
      expect([back, ...sides].some((id) => lost(s, id) > 0)).toBe(true);
    }
  });
});

describe('Axe', () => {
  const thrown = (rung: number) => { const s = holds('axe', rung); s.sim.god = false; s.run(1, FIRE); s.run(70); return s; };
  it('II Egg Hunt: axes stay in the ground, and walking over them picks them up', () => {
    const s = thrown(2), full = capacity('axe', 2), [axe] = zones(s, 'axe');
    expect(axe).toBeDefined();
    s.p.ammo[0] = full - 1; s.p.reload = 0;
    s.p.x = s.p.px = axe!.x; s.p.y = s.p.py = axe!.y;
    s.run(1);
    expect(s.p.ammo[0]).toBe(full);
    expect(zones(s, 'axe')).toHaveLength(0);
    expect(s.forms(AXE.taken)).toHaveLength(1);
    expect(zones(thrown(10), 'axe')).toHaveLength(0);
  });
  it('II Egg Hunt: with a full hand they stay where they are', () => {
    const s = thrown(2), [axe] = zones(s, 'axe');
    s.p.ammo[0] = capacity('axe', 2);
    s.p.x = s.p.px = axe!.x; s.p.y = s.p.py = axe!.y;
    s.run(1);
    expect(zones(s, 'axe')).toHaveLength(1);
  });
  it('II Cartwheel: where it ends it rolls on and hits those who are further away', () => {
    const far = (rung: number) => { const s = holds('axe', rung), id = s.dummy(900 + WEAPONS.axe.range! + ROLL.range * 0.6, 700); once(s, 90); return [lost(s, id) > 0, s.forms(AXE.roll).length]; };
    expect(far(10)).toEqual([true, 1]);
    expect(far(2)).toEqual([false, 0]);
  });
  it('III Empty Pockets: the fewer are left, the harder they hit', () => {
    for (const rung of [3, 11]) {
      const s = holds('axe', rung), id = s.dummy(980, 700), dealt: number[] = [];
      s.sim.god = false;
      while (dealt.length < 3 && s.sim.tick < 900) { const before = lost(s, id), n = modes(s).length; s.run(1, FIRE); if (modes(s).length > n) { s.run(24); dealt.push(lost(s, id) - before); } }
      expect(dealt[1]! / dealt[0]!, `${rung}`).toBeCloseTo(1 + POCKETS, 1);
      expect(dealt[2]! / dealt[0]!, `${rung}`).toBeCloseTo(1 + POCKETS * 2, 1);
    }
  });
  it('III Belly Flop: where it ends everybody around gets something', () => {
    for (const rung of [19, 27]) {
      const s = holds('axe', rung), end = 900 + WEAPONS.axe.range! + (rung === 27 ? ROLL.range : 0), aside = s.dummy(end, 700 + FLOP.r * 0.7);
      once(s, 90);
      expect(s.forms(AXE.flop), `${rung}`).toHaveLength(1);
      expect(lost(s, aside)).toBeGreaterThan(0);
    }
  });
  it('IV Ragnarok: every third one is a giant that goes through a row', () => {
    everyWay('axe', RAGNAROK.every, GIANT);
    for (const rung of WAYS) {
      const s = holds('axe', rung), line = [980, 1030, 1080, 1130].map((x) => s.dummy(x, 700 + RAGNAROK.bulk));
      setBeat(s.p, 0, 4, RAGNAROK.every - 1);
      once(s, 75);
      expect(line.map((id) => lost(s, id) > 0), `${rung}`).toEqual([true, true, true, true]);
    }
  });
});

describe('Fuma', () => {
  const out = (s: Scene) => { const [i] = flying(s); return i === undefined ? null : { x: s.sim.bx[i]!, y: s.sim.by[i]! }; };
  const until = (s: Scene, kind: number) => { while (!s.forms(kind).length && s.sim.tick < 300) s.run(1); };
  it('II Blender: it stands at the farthest point for a while and cuts three times', () => {
    const s = holds('fuma', 2);
    s.run(1, FIRE);
    until(s, FUMA.cut);
    const there = out(s)!, id = s.dummy(there.x + 30, there.y);
    s.run(20);
    expect(out(s)!.x).toBeCloseTo(there.x, 0);
    expect(lost(s, id)).toBeGreaterThan(0);
    s.run(120);
    expect(s.forms(FUMA.cut)).toHaveLength(HOVER.ticks / HOVER.every);
    expect(out(s)).toBeNull();
  });
  it('II Yo-Yo: once it is caught it can fly again at once', () => {
    const throws = (rung: number) => { const s = holds('fuma', rung); s.run(240, FIRE); return modes(s).length; };
    expect(throws(10)).toBeGreaterThan(throws(1));
    const s = holds('fuma', 10);
    s.run(1, FIRE);
    until(s, FUMA.caught);
    expect(s.forms(FUMA.caught)).toHaveLength(1);
    expect(s.p.weaponCd[0]).toBeLessThanOrEqual(0);
  });
  it('III Walkies: it follows the steps of whoever has thrown it', () => {
    const y = (tier: number) => { const s = holds('fuma', tier); s.run(1, FIRE); go(s, 25, 0, 0, 1); return out(s)!.y; };
    for (const [before, after] of [[2, 3], [10, 11]] as const) {
      expect(Math.abs(y(before) - 700)).toBeLessThan(5);
      expect(y(after), `${after}`).toBeGreaterThan(760);
    }
  });
  it('III Ferris Wheel: far bigger, so it also hits those further to the side', () => {
    const beside = (rung: number) => { const s = holds('fuma', rung), id = s.dummy(1050, 700 + FERRIS.girth + 8); once(s, 30); return lost(s, id) > 0; };
    expect([2, 10, 19, 27].map(beside)).toEqual([false, false, true, true]);
  });
  it('IV Black Moon: a shadow circles its owner as long as it flies', () => {
    for (const rung of WAYS) {
      const s = holds('fuma', rung), id = s.dummy(900, 700 + MOON.away);
      expect(moonAt(s.sim, s.p)).toBeNull();
      s.run(1, FIRE); s.run(10);
      expect(moonAt(s.sim, s.p), `${rung}`).not.toBeNull();
      s.run(60);
      expect(lost(s, id)).toBeGreaterThan(0);
      for (let n = 0; n < 300 && out(s); n++) s.run(1);
      expect(moonAt(s.sim, s.p)).toBeNull();
    }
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
      for (const rung of WAYS) {
        const s = holds(weapon, rung, 'ninja', [ability, 5]), id = s.dummy(950, 700);
        s.sim.replica = true;
        for (const buttons of [FIRE, ability === 'vanish' ? BTN_ABILITY1 : BTN_ABILITY2, 0, BTN_PRIMARY]) s.run(40, buttons);
        expect([weapon, lost(s, id), s.sim.zones.length, s.sim.due.length, s.sim.units.length]).toEqual([weapon, 0, 0, 0, 0]);
      }
    }
  });
});
