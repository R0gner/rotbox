import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { DOG_STATE, WEAPONS, ZOMBIES, Z_BOSS, Z_BRUTE, levelPower, type AbilityId, type WeaponId } from '../../../src/sim/content';
import { ARC, BOLT, BOUNCE, BOW_FORM, CARGO, CHILL_HIT, CRANK, CROSS, DOGGY, FIRST, FROST, HAUL, HEAVEN, HUGE, HUNT, LEAPT, OPENING, PERFECT, PIERCE, RAIN, ROLLED, RUN, SHARDS, SKEWER, SKY_RAIN, SPARK, SPEEDY, SPLINTER, STAG, SWEET, THIRD, WHOLE, WIRE, WIRED, airTime, nextPin } from '../../../src/sim/levels/hunt';
import { COLS, TILE } from '../../../src/sim/map';
import { PreviewScene } from '../../../src/sim/preview';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Sim, tumbling, type PlayerInput } from '../../../src/sim/sim';
import { checkLevels } from './check';
import { FIRE, scene, useOf, type Scene } from './scene';

/** No character has the knives any more */
checkLevels('hunt', ['knives']);

/** Without the dog, unless it is about it */
const armed = (id: WeaponId, tier: number, ability?: [AbilityId, number]): Scene => { const s = scene('hunter', { weapon: [id, tier], ...(ability && { ability }) }); s.run(1); if (!ability) s.sim.units = []; return s; };
const able = (id: AbilityId, tier: number): Scene => { const s = scene(id === 'roll' ? 'acrobat' : 'hunter', { ability: [id, tier] }); s.run(1); return s; };
const at = (s: Scene, id: number) => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
const lost = (s: Scene, id: number) => Math.max(0, 1e6 - s.hp(id));
const place = (s: Scene, id: number) => ({ x: s.sim.zx[at(s, id)]!, y: s.sim.zy[at(s, id)]! });
const stun = (s: Scene, id: number) => s.sim.zstun[at(s, id)]!;
/** On its feet, but it goes nowhere */
const awake = (s: Scene, x: number, y: number, type = 0) => { const id = s.dummy(x, y, 1e6, type), i = at(s, id); s.sim.zstun[i] = 0; s.sim.zspd[i] = 0.001; s.sim.zcd[i] = 1e6; return id; };
/** Draws the bow all the way, waits so long and lets go */
const loose = (s: Scene, late = 1) => { while (s.p.charge < 1) s.run(1, FIRE); s.run(late, FIRE); s.run(1); };
/** An arrow after hardly any drawing */
const quick = (s: Scene) => { s.run(14, FIRE); s.run(1); };
const modes = (s: Scene) => s.events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []));
const walk = (s: Scene, ticks: number, mx: number, my: number, buttons = 0, ax = 1, ay = 0) => {
  const input: PlayerInput = { mx, my, ax, ay, buttons };
  for (let n = 0; n < ticks; n++) { s.sim.events = []; s.sim.step([input]); s.events.push(...s.sim.events); }
};
const wall = (s: Scene, x: number) => { for (let row = 0; row < 40; row++) s.sim.map.solid[row * COLS + Math.floor(x / TILE)] = 1; };
function duel(char: 'hunter' | 'acrobat', give: { weapon?: [WeaponId, number]; ability?: [AbilityId, number] }, far = 40) {
  const s = scene(char, give), sim = new Sim(5, 2, { characters: [char, 'tank'], mode: 'arena' }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]];
  sim.startWave();
  sim.map.solid.fill(0);
  sim.barrels = [];
  p.weapons = s.p.weapons.map((w) => ({ ...w })) as typeof p.weapons; p.abilities = s.p.abilities.map((a) => ({ ...a })) as typeof p.abilities;
  sim.fillWeapons(p);
  p.x = p.px = 900; o.x = o.px = 900 + far; p.y = p.py = o.y = o.py = 700; p.face = 0;
  for (const q of [p, o]) { q.invuln = 0; q.stats.crit = q.stats.armor = q.stats.regen = q.stats.dodge = 0; q.stats.maxHp = q.hp = 1000; }
  const step = (ticks: number, buttons = 0, mx = 0) => { for (let n = 0; n < ticks; n++) sim.step([{ mx, my: 0, ax: 1, ay: 0, buttons }, { mx: 0, my: 0, ax: -1, ay: 0, buttons: 0 }]); };
  step(1);
  return { sim, p, o, step };
}

describe('Bow', () => {
  it('II: let go within a moment after the full draw it hits harder', () => {
    const shot = (tier: number, late: number) => { const s = armed('bow', tier), row = Array.from({ length: 10 }, (_, n) => s.dummy(1000 + n * 30, 700)); loose(s, late); s.run(50); return { mode: modes(s)[0], hit: row.filter((z) => lost(s, z) > 0).length, first: lost(s, row[0]!) }; };
    const plain = shot(1, 1), good = shot(2, 1), late = shot(2, SWEET.ticks + 2);
    expect([plain.mode, good.mode, late.mode]).toEqual([0, PERFECT, 0]);
    // One thing changes, not how many it goes through
    expect(good.hit).toBe(late.hit);
    expect(good.first / late.first).toBeCloseTo(SWEET.damage, 2);
  });
  it('II: a quick shot is never a perfect one', () => { const s = armed('bow', 2); quick(s); expect(modes(s)).toEqual([0]); });
  it('III: the third arrow in the same one hits three times as hard, quick ones as well', () => {
    const s = armed('bow', 3), id = s.dummy(1000, 700), hits: number[] = [];
    for (let n = 0; n < 6; n++) { const had = lost(s, id); quick(s); s.run(20); hits.push(lost(s, id) - had); }
    expect(hits.map((h) => Math.round(h / hits[0]!))).toEqual([1, 1, THIRD.damage, 1, 1, THIRD.damage]);
    expect(s.forms(BOW_FORM.third)).toHaveLength(2);
    expect(s.sim.zmark[at(s, id)]).toBe(0);
  });
  it('III: the dog has nothing to do with it', () => {
    const s = armed('bow', 3, ['sic', 1]), id = s.dummy(1000, 700);
    quick(s); s.run(20);
    s.run(1, useOf('sic')); s.run(60);
    expect(s.sim.zmark[at(s, id)]).toBe(1);
    expect(s.forms(BOW_FORM.third)).toEqual([]);
  });
  it('II B: drawing makes nobody slower, and the arrow is one like any other', () => {
    const way = (tier: number, buttons = FIRE) => { const s = armed('bow', tier), x = s.p.x; walk(s, 30, 1, 0, buttons); return s.p.x - x; };
    expect(way(10)).toBeCloseTo(way(10, 0), 0);
    expect(way(10)).toBeGreaterThan(way(2) * 1.2);
    const s = armed('bow', 10);
    walk(s, 60, 1, 0, FIRE); walk(s, 1, 1, 0);
    expect(modes(s)).toEqual([0]);
  });
  it('III B: every arrow bursts where its way ends, and splinters do not', () => {
    for (const shoot of [quick, loose]) {
      const s = armed('bow', 19);
      shoot(s);
      let most = 0;
      for (let n = 0; n < 90; n++) { s.run(1); most = Math.max(most, Array.from(s.sim.bmode.subarray(0, s.sim.bn)).filter((m) => m & SPLINTER).length); }
      expect(modes(s)[0]! & WHOLE).toBe(WHOLE);
      expect(s.forms(BOW_FORM.burst)).toHaveLength(1);
      // Nothing whole is left of it
      expect(s.events.filter((e) => e.t === 'landed')).toHaveLength(0);
      expect(most).toBe(SHARDS.n);
      expect(s.sim.bn).toBe(0);
    }
  });
  it('III B: no arrow stays in anybody', () => {
    const s = armed('bow', 19), id = s.dummy(1000, 700);
    for (let n = 0; n < 4; n++) { quick(s); s.run(20); }
    expect([s.forms(BOW_FORM.third).length, s.sim.zmark[at(s, id)]]).toEqual([0, 0]);
  });
  it('IV: every third full draw calls the stag on every way, without anybody looking for the right moment', () => {
    for (const rung of [4, 12, 20, 28]) {
    const s = armed('bow', rung);
    for (let n = 0; n < 6; n++) { loose(s, SWEET.ticks + 4); s.run(30); }
    expect(modes(s).map((m) => (m & HUNT) > 0)).toEqual([false, false, true, false, false, true]);
    expect(s.forms(BOW_FORM.stag)).toHaveLength(2);
    }
  });
  it('IV: the stag throws everybody aside, and quick shots call none', () => {
    const s = armed('bow', 4);
    for (let n = 0; n < 2; n++) { loose(s); s.run(40); quick(s); s.run(40); }
    expect(s.forms(BOW_FORM.stag)).toHaveLength(0);
    const beside = [s.dummy(1060, 672), s.dummy(1100, 728)];
    loose(s); s.run(60);
    expect(s.forms(BOW_FORM.stag)).toHaveLength(1);
    expect(place(s, beside[0]!).y).toBeLessThan(650);
    expect(place(s, beside[1]!).y).toBeGreaterThan(750);
    for (const z of beside) expect(lost(s, z)).toBeGreaterThan(0);
  });
  it('IV: the stag tramples an opponent, too', () => {
    const { sim, p, o, step } = duel('hunter', { weapon: ['bow', 4] }, 200);
    o.y = 728;
    // The third one calls it, and only the stag is wide enough to reach them
    for (let n = 0; n < 2; n++) { while (p.charge < 1) step(1, FIRE); step(1); step(60); }
    o.y = 728;
    const before = o.hp;
    while (p.charge < 1) step(1, FIRE);
    step(1, FIRE); step(40);
    expect(sim.bn).toBeGreaterThanOrEqual(0);
    expect(o.hp).toBeLessThan(before - 5);
  });
});

describe('Crossbow', () => {
  const shoot = (s: Scene) => { s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(45); };
  it('II: nails the first one to the next', () => {
    const s = armed('crossbow', 2), first = awake(s, 1000, 700), second = awake(s, 1150, 700);
    shoot(s);
    const [nail] = s.forms(BOLT.nailed);
    expect(nail?.n).toBe(2);
    expect(Math.abs(place(s, first).x - place(s, second).x)).toBeLessThan(45);
    expect([stun(s, first) > 0.2, stun(s, second) > 0.2]).toEqual([true, true]);
  });
  it('II: or to a wall', () => {
    const s = armed('crossbow', 2), first = awake(s, 1000, 700);
    wall(s, 1200);
    shoot(s);
    expect(s.forms(BOLT.nailed).map((e) => e.n)).toEqual([1]);
    expect(place(s, first).x).toBeGreaterThan(1110);
  });
  it('II: a brute is too heavy for it', () => {
    const s = armed('crossbow', 2), brute = awake(s, 1000, 700, Z_BRUTE);
    wall(s, 1300);
    shoot(s);
    expect(s.forms(BOLT.nailed)).toHaveLength(0);
    expect(place(s, brute).x).toBeLessThan(1060);
  });
  it('II: its small picture nails the first one to the next and stops at that moment', () => {
    const s = new PreviewScene('crossbow', 2);
    let formAt = 0, pinned = 0;
    while (s.tick()) {
      if (!formAt && s.sim.events.some((e) => e.t === 'form' && e.of === 'crossbow' && e.tier === 2 && e.kind === BOLT.nailed)) formAt = s.at;
      if (s.telling) pinned = Array.from({ length: s.sim.zn }, (_, i) => i).filter((i) => s.sim.zhp[i]! > 0 && s.sim.zstun[i]! > 0.5).length;
    }
    expect(formAt).toBeGreaterThan(0);
    expect(s.best).toBe(formAt + 7);
    expect(pinned).toBe(2);
  });
  it('II B: quick crank fires much faster and does not nail anybody', () => {
    const shots = (tier: number) => {
      const s = armed('crossbow', tier);
      awake(s, 1000, 700); awake(s, 1150, 700);
      s.run(600, FIRE);
      return { count: modes(s).length, modes: modes(s), nailed: s.forms(BOLT.nailed).length };
    };
    const slow = shots(2), fast = shots(10);
    expect(fast.count).toBeGreaterThan(slow.count);
    expect(fast.count / slow.count).toBeGreaterThan(SPEEDY.rate - 0.1);
    expect(fast.modes.every((m) => (m & CRANK) > 0)).toBe(true);
    expect(fast.nailed).toBe(0);
  });
  it('III: tripwire works with either level II form, trips whoever crosses, and goes along with the hunter', () => {
    for (const rung of [3, 11]) {
      const s = armed('crossbow', rung);
      awake(s, 1100, 700); awake(s, 1250, 700);
      s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(16);
      expect(s.forms(BOLT.strung), `rung ${rung}`).toHaveLength(1);
      const wire = s.sim.zones.find((z) => z.kind === 'wire')!;
      const under = awake(s, (s.p.x + wire.x) / 2, 700), aside = awake(s, (s.p.x + wire.x) / 2, 800);
      s.run(4);
      expect([stun(s, under) > 0, stun(s, aside) > 0], `rung ${rung}`).toEqual([true, false]);
      // The hunter goes down, and the wire sweeps over the other one
      s.p.y = s.p.py = 900;
      s.run(4);
      expect(stun(s, aside), `rung ${rung}`).toBeGreaterThan(0);
      s.run(200);
      expect(s.sim.zones.filter((z) => z.kind === 'wire')).toHaveLength(0);
      expect(wire.power).toBeGreaterThanOrEqual(WIRE.trips - 6);
    }
  });
  it('III B: first strike hits an unhurt target twice as hard, and once hurt as usual', () => {
    const s = armed('crossbow', 19), id = awake(s, 1080, 700, Z_BRUTE);
    shoot(s);
    const first = lost(s, id);
    shoot(s);
    const second = lost(s, id) - first;
    expect(first / second).toBeCloseTo(OPENING.damage, 2);
    expect(s.forms(BOLT.first)).toHaveLength(1);
    const hurt = armed('crossbow', 19), bruised = awake(hurt, 1080, 700, Z_BRUTE);
    hurt.sim.zhp[at(hurt, bruised)]! -= 1;
    shoot(hurt);
    expect(lost(hurt, bruised) - 1).toBeCloseTo(second, 1);
    expect(hurt.forms(BOLT.first)).toHaveLength(0);
  });
  it('IV: carries everybody it hits along and explodes at the end on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = armed('crossbow', rung), row = Array.from({ length: 4 }, (_, n) => s.dummy(1000 + n * 40, 700));
      wall(s, 1500);
      shoot(s);
      expect(s.forms(BOLT.burst), `rung ${rung}`).toHaveLength(1);
      for (const z of row) expect(place(s, z).x, `rung ${rung}`).toBeGreaterThan(1300);
      expect(s.events.some((e) => e.t === 'explosion'), `rung ${rung}`).toBe(true);
      expect(s.sim.zones.some((z) => z.kind === 'wire'), `rung ${rung}`).toBe(rung === 4 || rung === 12);
    }
  });
  it('IV: quick crank speeds up the ballista, and first strike hits unhurt targets twice as hard on it', () => {
    const shots = (rung: number) => { const s = armed('crossbow', rung); s.run(360, FIRE); return modes(s).length; };
    expect(shots(12)).toBeGreaterThan(shots(4));
    const s = armed('crossbow', 20), id = awake(s, 1100, 700, Z_BRUTE);
    shoot(s);
    const first = lost(s, id);
    shoot(s);
    const second = lost(s, id) - first;
    expect(first / second).toBeCloseTo((OPENING.damage + HAUL.share) / (1 + HAUL.share), 1);
    expect(s.forms(BOLT.first)).toHaveLength(1);
  });
  it('IV: no more than a handful, and brutes and bosses end its way', () => {
    const s = armed('crossbow', 4), row = Array.from({ length: HAUL.most + 4 }, (_, n) => s.dummy(1000 + n * 30, 700));
    shoot(s);
    expect(s.forms(BOLT.burst)[0]!.x).toBeLessThan(1000 + (HAUL.most + 1) * 30 + 20);
    expect(lost(s, row.at(-1)!)).toBe(0);
    for (const type of [Z_BRUTE, Z_BOSS]) {
      const o = armed('crossbow', 4);
      o.dummy(1100, 700, 1e6, type);
      shoot(o);
      expect(o.forms(BOLT.burst)[0]!.x, `${type}`).toBeLessThan(1120);
    }
  });
  it('IV: opens crates and explodes in front of an opponent', () => {
    const { o, step } = duel('hunter', { weapon: ['crossbow', 4] }, 200);
    step(1, FIRE); step(30);
    expect(o.hp).toBeLessThan(1000);
  });
});

describe('Triple bow', () => {
  it('II: all three hit the one that is aimed at, near and far, with quick shots and full ones', () => {
    for (const far of [160, 320, 480]) for (const full of [true, false]) {
      if (!full && far > 320) continue;
      const s = armed('tribow', 2), id = s.dummy(900 + far, 700);
      if (full) loose(s); else quick(s);
      s.run(50);
      expect(s.events.filter((e) => e.t === 'hit').length, `${far} ${full}`).toBe(3);
      expect(lost(s, id)).toBeGreaterThan(0);
      expect(modes(s)[0]! & CROSS).toBe(CROSS);
    }
  });
  it('II B: spark arrows arc lightning to a nearby enemy, at most twice per arrow', () => {
    const s = armed('tribow', 10), front = s.dummy(1060, 700), beside = s.dummy(1080, 760), far = s.dummy(1350, 880);
    loose(s); s.run(40);
    expect(modes(s)[0]! & SPARK).toBe(SPARK);
    expect(s.forms(HEAVEN.arc).length).toBeGreaterThan(0);
    expect(s.events.some((e) => e.t === 'bolt')).toBe(true);
    expect([lost(s, front) > 0, lost(s, beside) > 0, lost(s, far)]).toEqual([true, true, 0]);
    expect(s.forms(HEAVEN.arc).length).toBeLessThanOrEqual(3 * ARC.arcs);
  });
  it('III: frost arrows chill whoever they hit, on either level II way', () => {
    for (const rung of [3, 11]) {
      const s = armed('tribow', rung), id = s.dummy(1120, 700);
      loose(s); s.run(25);
      const i = at(s, id);
      expect(s.sim.zchill[i]!, `rung ${rung}`).toBeGreaterThan(CHILL_HIT.seconds - 0.5);
      expect(s.forms(HEAVEN.frost), `rung ${rung}`).toHaveLength(1);
    }
  });
  it('III B: piercing arrows fly further and go through a whole row, on either level II way', () => {
    for (const rung of [19, 27]) {
      const s = armed('tribow', rung), row = Array.from({ length: 6 }, (_, n) => s.dummy(1020 + n * 42, 700));
      const distant = s.dummy(1800, 700);
      loose(s); s.run(70);
      for (const z of row) expect(lost(s, z), `rung ${rung}`).toBeGreaterThan(0);
      expect(lost(s, distant), `rung ${rung} reaches past 760`).toBeGreaterThan(0);
      expect(s.forms(HEAVEN.pierce).length, `rung ${rung}`).toBeGreaterThanOrEqual(row.length);
      expect(SKEWER.range).toBeGreaterThan(WEAPONS.tribow.range!);
    }
  });
  it('IV: a shot at full draw calls nine arrows from above on all four ways, a quick one none', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = armed('tribow', rung), id = s.dummy(1200, 700);
      quick(s); s.run(90);
      expect(s.forms(HEAVEN.rain), `rung ${rung}`).toHaveLength(0);
      loose(s); s.run(40);
      const before = lost(s, id);
      expect(s.sim.zones.filter((z) => z.kind === 'rain'), `rung ${rung}`).toHaveLength(1);
      expect(modes(s).at(-1)! & SKY_RAIN, `rung ${rung}`).toBe(SKY_RAIN);
      s.run(50);
      expect(lost(s, id), `rung ${rung}`).toBeGreaterThan(before);
      s.run(60);
      expect(s.sim.zones, `rung ${rung}`).toHaveLength(0);
    }
    expect(RAIN.after + RAIN.arrows * RAIN.apart).toBeLessThan(1.6);
  });
});

describe('Leap', () => {
  const jump = (s: Scene, ticks = 40) => { s.run(1, useOf('leap')); s.run(ticks); };
  it('II: whoever has been on the caltrops limps on', () => {
    const limps = (tier: number) => { const s = able('leap', tier), id = s.dummy(905, 700); jump(s); const i = at(s, id); s.sim.zx[i] = 1200; s.run(20); return s.sim.zchill[i]! > 0; };
    expect([limps(1), limps(2)]).toEqual([false, true]);
  });
  it('III: one arrow at the closest while in the air', () => {
    const s = able('leap', 3), near = s.dummy(900, 860), far = s.dummy(900, 1050);
    jump(s);
    expect(s.forms(LEAPT.arrow)).toHaveLength(1);
    expect([lost(s, near) > 0, lost(s, far)]).toEqual([true, 0]);
  });
  it('IV: leaves something that they would rather eat', () => {
    const s = able('leap', 4);
    jump(s);
    const [bait] = s.sim.units.filter((u) => u.kind === 'meat');
    expect(Math.abs(bait!.x - 900)).toBeLessThan(5);
    s.run(150);
    expect(s.sim.units.filter((u) => u.kind === 'meat')).toHaveLength(0);
  });
  it('V: twice as long in the air, to the same place, and five arrows go where the hunter looks', () => {
    const end = (tier: number) => { const s = able('leap', tier); s.run(1, useOf('leap')); let ticks = 1; while (s.p.dash > 0) { s.run(1); ticks++; } return { x: s.p.x, ticks, s }; };
    const four = end(4), five = end(5);
    expect(Math.abs(airTime(5) - airTime(4) * 2 - 0.06)).toBeLessThan(0.01);
    expect(five.ticks / four.ticks).toBeGreaterThan(1.8);
    expect(900 - five.x).toBeGreaterThan(900 - four.x);
    expect(five.s.forms(LEAPT.arrow)).toHaveLength(5);
    const s = able('leap', 5);
    s.run(1, useOf('leap'));
    walk(s, 40, 0, 0, 0, 0, 1);
    expect(s.forms(LEAPT.arrow).filter((e) => Math.abs(e.a - Math.PI / 2) < 0.1).length).toBeGreaterThanOrEqual(4);
  });
});

describe('The dog', () => {
  const dogOf = (s: Scene) => s.sim.units.find((u) => u.kind === 'dog')!;
  const coin = (s: Scene, x: number, y: number) => s.sim.coins.push({ id: 900 + s.sim.coins.length, x, y, px: x, py: y, vx: 0, vy: 0, value: 1, age: 1, pull: false });
  it('II: fetches coins when there is nobody to bite, and none that are far away', () => {
    const money = (tier: number, x: number) => { const s = able('sic', tier), had = s.p.money; coin(s, x, 700); s.run(150); return s.p.money - had; };
    expect([money(1, 1100), money(2, 1100), money(2, 1400)]).toEqual([0, 1, 0]);
  });
  it('II: leaves coins alone that are going out', () => {
    const s = able('sic', 2), had = s.p.money;
    coin(s, 1100, 700); s.sim.coins[0]!.out = 9; s.run(150);
    expect(s.p.money).toBe(had);
    expect(Math.hypot(dogOf(s).x - s.p.x, dogOf(s).y - s.p.y)).toBeLessThan(80);
  });
  it('II: comes back to its owner afterwards', () => {
    const s = able('sic', 2);
    coin(s, 1150, 700); s.run(240);
    expect(Math.hypot(dogOf(s).x - s.p.x, dogOf(s).y - s.p.y)).toBeLessThan(80);
    expect(dogOf(s).state).toBe(DOG_STATE.sit);
  });
  it('II: rather bites than fetches', () => {
    const s = able('sic', 2), id = s.dummy(900, 560);
    coin(s, 1100, 700); s.run(120);
    expect(lost(s, id)).toBeGreaterThan(0);
  });
  it('III: whoever it has bitten limps for good, big ones less', () => {
    for (const [type, share] of [[0, 0.6], [Z_BRUTE, 0.8]] as const) {
      const s = able('sic', 3), id = awake(s, 1000, 700, type);
      s.sim.zspd[at(s, id)] = 200;
      s.run(1, useOf('sic')); s.run(60);
      expect(s.sim.zspd[at(s, id)], `${type}`).toBeCloseTo(ZOMBIES[type]!.speed * share, 1);
    }
    expect(able('sic', 3).forms(DOGGY.limp)).toHaveLength(0);
  });
  it('IV: two ghosts bite those beside the prey and are gone again', () => {
    const s = able('sic', 4), prey = s.dummy(1100, 700), beside = [s.dummy(1110, 780), s.dummy(1110, 620)];
    s.run(1, useOf('sic'));
    expect(s.sim.units.filter((u) => u.kind === 'packdog')).toHaveLength(2);
    s.run(50);
    for (const z of [prey, ...beside]) expect(lost(s, z)).toBeGreaterThan(0);
    s.run(300);
    expect(s.sim.units.map((u) => u.kind)).toEqual(['dog']);
  });
  it('V: holds three and breathes fire at a fourth', () => {
    const s = able('sic', 5), all = [[1100, 700], [1130, 730], [1130, 670], [1150, 700], [1160, 720]].map(([x, y]) => awake(s, x!, y!));
    s.run(1, useOf('sic')); s.run(60);
    expect(all.filter((z) => stun(s, z) > 0).length).toBeGreaterThanOrEqual(3);
    expect(s.forms(DOGGY.breath).length).toBeGreaterThan(0);
    expect(all.some((z) => s.sim.zburn[at(s, z)]! > 0)).toBe(true);
    expect(s.sim.units.map((u) => u.kind)).toEqual(['dog']);
  });
  it('IV and V: all of them bite the same opponent', () => {
    const hurt = (tier: number) => { const { o, step } = duel('hunter', { ability: ['sic', tier] }, 200); step(1, useOf('sic')); step(80); return 1000 - o.hp; };
    expect(hurt(4)).toBeGreaterThan(hurt(3));
    expect(hurt(5)).toBeGreaterThan(hurt(3));
  });
});

describe('Dive roll', () => {
  const ROLL_KEY = useOf('roll');
  it('II: no getting up, and faster for a second', () => {
    const s = able('roll', 2);
    walk(s, 1, 1, 0, ROLL_KEY);
    while (tumbling(s.p)) walk(s, 1, 1, 0);
    walk(s, 1, 1, 0);
    expect([s.p.roll, s.p.after[0]]).toEqual([0, RUN.seconds]);
    const pace = () => { const { x } = s.p; walk(s, 1, 1, 0); return s.p.x - x; };
    const fast = pace();
    walk(s, 70, 1, 0);
    expect(fast / pace()).toBeCloseTo(RUN.faster, 2);
  });
  it('III: a bite that misses makes the next hit a sure critical one, once', () => {
    const s = able('roll', 3), id = awake(s, 960, 700);
    s.p.weapons[0] = { id: 'machete', tier: 1 }; s.sim.fillWeapons(s.p);
    walk(s, 1, 1, 0, ROLL_KEY); s.run(40);
    expect(s.forms(ROLLED.graze)).toHaveLength(1);
    const i = at(s, id);
    const cut = () => { s.sim.zx[i] = s.p.x + 40; s.sim.zy[i] = s.p.y; const had = lost(s, id); s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(1); return lost(s, id) - had; };
    const sure = cut(), usual = cut();
    expect(sure / usual).toBeGreaterThan(1.8);
  });
  it('III: nothing close, nothing sure', () => { const s = able('roll', 3); walk(s, 1, 1, 0, ROLL_KEY); s.run(40); expect(s.p.follow).toBe(0); });
  it('IV: whoever is rolled into falls', () => {
    const s = able('roll', 4), id = awake(s, 1000, 705), aside = awake(s, 1000, 800);
    walk(s, 1, 1, 0, ROLL_KEY); s.run(14);
    expect(s.forms(ROLLED.pin)).toHaveLength(1);
    expect([stun(s, id) > 0, lost(s, id) > 0, stun(s, aside), lost(s, aside)]).toEqual([true, true, 0, 0]);
  });
  const balls = () => { const s = able('roll', 5); return { s, first: awake(s, 1000, 700), next: awake(s, 1250, 760), last: awake(s, 1430, 700) }; };
  it('V: shows where it would go, and goes nowhere without a second press', () => {
    const { s } = balls();
    walk(s, 1, 1, 0, ROLL_KEY); s.run(22);
    while (tumbling(s.p)) s.run(1);
    expect(nextPin(s.p)).toMatchObject({ x: expect.closeTo(1250, -1), y: expect.closeTo(760, -1) });
    const { x } = s.p;
    s.run(BOUNCE.seconds * 60 + 5);
    expect([nextPin(s.p), Math.round(s.p.x - x)]).toEqual([null, 0]);
    expect(s.forms(ROLLED.bounce)).toHaveLength(0);
  });
  it('V: a second press goes exactly there, and every hit is harder', () => {
    const { s, first, next } = balls();
    walk(s, 1, 1, 0, ROLL_KEY); s.run(1);
    while (tumbling(s.p)) s.run(1);
    const to = nextPin(s.p)!;
    s.run(1, ROLL_KEY); s.run(1);
    expect(s.p.dashA).toBeCloseTo(Math.atan2(to.y - s.p.y, to.x - s.p.x), 1);
    while (tumbling(s.p)) s.run(1);
    expect(Math.hypot(s.p.x - to.x, s.p.y - to.y)).toBeLessThan(30);
    expect(lost(s, next)).toBeCloseTo(lost(s, first) * (1 + BOUNCE.more), 1);
  });
  it('V: ends after four, however many there are', () => {
    const s = able('roll', 5);
    for (let n = 0; n < 9; n++) awake(s, 1000 + n * 120, 700);
    walk(s, 1, 1, 0, ROLL_KEY);
    for (let n = 0; n < 220; n++) s.run(1, n % 2 ? ROLL_KEY : 0);
    // Then there is a pause, and only after it the next roll
    const rolls = s.events.flatMap((e, i) => (e.t === 'ability' ? [i] : [])), bounces = s.events.flatMap((e, i) => (e.t === 'form' && e.kind === ROLLED.bounce ? [i] : []));
    expect(rolls.length).toBeGreaterThan(1);
    expect(bounces.filter((i) => i < rolls[1]!)).toHaveLength(BOUNCE.most);
  });
  it('V: in the arena once, and away from the opponent', () => {
    const { p, o, step } = duel('acrobat', { ability: ['roll', 5] }, 120);
    step(1, ROLL_KEY, 1); step(1, 0, 1);
    while (tumbling(p)) step(1);
    expect(o.hp).toBeLessThan(1000);
    const to = nextPin(p)!;
    expect(Math.hypot(to.x - o.x, to.y - o.y)).toBeGreaterThan(100);
    step(1, ROLL_KEY); step(1);
    while (tumbling(p)) step(1);
    expect([p.stock[0], nextPin(p)]).toEqual([0, null]);
  });
});

describe('All of them', () => {
  const GIVE: [WeaponId, AbilityId | null][] = [['bow', 'leap'], ['crossbow', 'sic'], ['tribow', 'leap'], ['bow', 'sic']];
  const busy = (weapon: WeaponId, ability: AbilityId | null): Scene => {
    const s = scene(ability === 'roll' ? 'acrobat' : 'hunter', { weapon: [weapon, 4], ...(ability && { ability: [ability, 5] }) });
    s.run(1);
    for (let n = 0; n < 9; n++) awake(s, 1000 + (n % 3) * 60, 640 + Math.floor(n / 3) * 60);
    return s;
  };
  const inputs = (n: number, ability: AbilityId | null): PlayerInput => ({ mx: 0, my: 0, ax: 1, ay: 0, buttons: (n % 60 < 55 ? FIRE : 0) | (ability && n % 40 === 5 ? useOf(ability) : 0) });
  it('go on in the same way after saving in the middle of it', () => {
    for (const [weapon, ability] of [...GIVE, ['pistol', 'roll'] as [WeaponId, AbilityId]]) {
      const s = busy(weapon, ability);
      for (let n = 0; n < 100; n++) s.sim.step([inputs(n, ability)]);
      const other = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))) as unknown)!;
      expect(other, weapon).toBeTruthy();
      other.map.solid.fill(0); // a save only knows the theme and the seed
      for (let n = 100; n < 260; n++) for (const sim of [s.sim, other]) { sim.events = []; sim.step([inputs(n, ability)]); }
      expect([other.bn, other.zn, other.units.length, other.players[0]!.x, other.players[0]!.damage], `${weapon} ${ability}`).toEqual([s.sim.bn, s.sim.zn, s.sim.units.length, s.p.x, s.p.damage]);
    }
  });
  it('hurt nobody in the prediction of a client, and leave nothing behind', () => {
    for (const [weapon, ability] of [...GIVE, ['pistol', 'roll'] as [WeaponId, AbilityId]]) {
      const s = busy(weapon, ability), hp = Array.from(s.sim.zhp.subarray(0, s.sim.zn)), money = s.p.money, health = s.p.hp;
      s.sim.replica = true;
      for (let n = 0; n < 240; n++) { s.sim.predict(0, inputs(n, ability), false); s.sim.stepReplica(new Set([0])); }
      expect(Array.from(s.sim.zhp.subarray(0, s.sim.zn)), `${weapon} ${ability}`).toEqual(hp);
      expect([s.p.money, s.p.hp, s.sim.zones.filter((z) => z.kind !== 'caltrops').length], `${weapon} ${ability}`).toEqual([money, health, 0]);
    }
  });
  it('never have more than eight new bullets for one shot', () => {
    for (const id of ['bow', 'crossbow', 'tribow'] as const) {
      const s = busy(id, null);
      for (let n = 0; n < 400; n++) { const had = s.sim.bn; s.sim.step([inputs(n, null)]); expect(s.sim.bn - had, id).toBeLessThanOrEqual(8); }
    }
  });
  it('tell clients where a second roll leads, about the dogs and the wire', () => {
    const s = able('roll', 5);
    Object.assign(s.p, { spring: 0.5, backX: 1200, backY: 640, stock: [3, 0] });
    s.sim.zones.push({ kind: 'wire', owner: 0, x: 1100, y: 700, r: 12, life: 2, power: 9 } as never);
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: [], own: new Set([0]) }));
    const text = JSON.stringify(snap);
    expect(text).toContain('"backX":1200');
    expect(text).toContain('"kind":"wire"');
  });
  it('every crossbow and tribow mode bit is distinct, and a stag is no bullet to shoot down', () => {
    for (const bits of [[CARGO, CRANK, WIRED, FIRST, HUGE], [CROSS, SPARK, FROST, PIERCE, SKY_RAIN]]) {
      expect(bits.reduce((a, b) => a | b, 0)).toBe(bits.reduce((a, b) => a + b, 0));
    }
    expect(PERFECT & STAG).toBe(0);
  });
});
