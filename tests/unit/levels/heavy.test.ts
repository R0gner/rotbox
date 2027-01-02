import { describe, expect, it } from 'vitest';
import { meleeRange } from '../../../src/measure';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { ARENA, SHOCKWAVE, STORM, Z_BOSS, Z_BRUTE, abilityPower, byTier, levelPower, throwDistance, weaponAt, type AbilityId, type WeaponId } from '../../../src/sim/content';
import { BALL, BAT, COOKED, COOKED_SPEED, CRACK, DASHED, GRENADE, GUMS, HOME, HOMER, HUG, MELON, METEORS, NUT, RAMMED, RUSH, SAW, SHOCK, SLEDGE, SMALL, TEE, blastRadius, heat, racing, slips, toothless, waltzing, windup } from '../../../src/sim/levels/heavy';
import { COLS, TILE } from '../../../src/sim/map';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Sim, TICK, type PlayerInput } from '../../../src/sim/sim';
import { checkLevels } from './check';
import { FIRE, scene, useOf, type Scene } from './scene';

/** rage is still the same at every level */
checkLevels('heavy', ['rage']);

/** Whoever carries it in earnest, after a moment: what is held when a wave begins does not count as pressed */
function armed(id: WeaponId, tier: number, char: 'tank' | 'survivor' = 'tank'): Scene { const s = scene(char, { weapon: [id, tier] }); s.run(1); s.p.beat[0] = 0; return s; }
function able(id: AbilityId, tier: number): Scene { const s = scene(id === 'ram' || id === 'shockwave' ? 'tank' : 'survivor', { weapon: ['bat', 1], ability: [id, tier] }); s.run(1); return s; }
const at = (s: Scene, id: number) => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
const lost = (s: Scene, id: number) => Math.max(0, 1e6 - s.hp(id));
const place = (s: Scene, id: number) => ({ x: s.sim.zx[at(s, id)]!, y: s.sim.zy[at(s, id)]! });
const stun = (s: Scene, id: number) => s.sim.zstun[at(s, id)]!;
const kill = (s: Scene, id: number) => { s.sim.events = []; s.sim.hurtZombie(at(s, id), 1e9, 1, 0, 0, false, false, 0); s.events.push(...s.sim.events); };
/** One swing, and the time until the next one */
const swing = (s: Scene) => { s.p.weaponCd[0] = 0; s.run(1, FIRE); };
/** Whoever it hits stays there for the next one */
const still = (s: Scene, id: number, x: number, y = 700) => { const i = at(s, id); s.sim.zx[i] = x; s.sim.zy[i] = y; s.sim.zkx[i] = s.sim.zky[i] = 0; };
/** The same with the feet going somewhere */
const walk = (s: Scene, ticks: number, mx: number, my: number, buttons = 0) => {
  const input: PlayerInput = { mx, my, ax: 1, ay: 0, buttons };
  for (let n = 0; n < ticks; n++) { s.sim.events = []; s.sim.step([input]); s.events.push(...s.sim.events); }
};
/** Two on different sides, the first one with this */
function duel(give: { weapon?: [WeaponId, number]; ability?: [AbilityId, number] }, far = 40) {
  const s = scene(give.ability && ['ram', 'shockwave'].includes(give.ability[0]) ? 'tank' : 'survivor', give), sim = new Sim(5, 2, { characters: [s.p.char, 'tank'], mode: 'arena' }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]];
  sim.map.solid.fill(0);
  sim.barrels = [];
  p.weapons = s.p.weapons.map((w) => ({ ...w })) as typeof p.weapons; p.abilities = s.p.abilities.map((a) => ({ ...a })) as typeof p.abilities;
  sim.fillWeapons(p);
  p.x = p.px = 900; o.x = o.px = 900 + far; p.y = p.py = o.y = o.py = 700; p.face = 0;
  for (const q of [p, o]) { q.invuln = 0; q.stats.crit = q.stats.armor = q.stats.regen = 0; q.stats.maxHp = q.hp = 1000; }
  const step = (ticks: number, buttons = 0) => { for (let n = 0; n < ticks; n++) sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons }, { mx: 0, my: 0, ax: -1, ay: 0, buttons: 0 }]); };
  return { sim, p, o, step };
}

/** The four ways that lead to a level IV, and those of level III */
const WAYS = [4, 12, 20, 28];
/** One swing after the other at somebody who stays there. What each of them took, and its mode */
function row(s: Scene, id: number, x: number, times: number): { took: number; mode: number }[] {
  return Array.from({ length: times }, () => {
    still(s, id, x); s.sim.zfly[at(s, id)] = 0;
    const before = lost(s, id), from = s.events.length;
    swing(s);
    return { took: lost(s, id) - before, mode: (s.events.slice(from).find((e) => e.t === 'swing') as { mode?: number }).mode ?? 0 };
  });
}

describe('Bat', () => {
  it('II Billiards: whoever is knocked away knocks over the next one, for half of the damage', () => {
    const next = (tier: number) => {
      const s = armed('bat', tier), first = s.dummy(955, 700), behind = s.dummy(1035, 700);
      swing(s); s.run(20);
      return { first: lost(s, first), behind: lost(s, behind), seen: s.forms(BAT.clash).length };
    };
    expect([next(1).behind, next(10).behind]).toEqual([0, 0]);
    const { first, behind, seen } = next(2);
    expect([behind / first, seen]).toEqual([expect.closeTo(0.5, 2), 1]);
  });
  it('II Billiards: four of a swing at most send somebody over', () => {
    const s = armed('bat', 2);
    for (let n = 0; n < 8; n++) { const a = (n - 3.5) * 0.12; s.dummy(900 + Math.cos(a) * 55, 700 + Math.sin(a) * 55); s.dummy(900 + Math.cos(a) * 130, 700 + Math.sin(a) * 130); }
    swing(s); s.run(20);
    expect(s.forms(BAT.clash).length).toBeLessThanOrEqual(4);
    expect(s.forms(BAT.clash).length).toBeGreaterThan(1);
  });
  it('II Tooth Fairy: whoever is hit cannot bite for a moment, a boss for much less', () => {
    const s = armed('bat', 10), id = s.dummy(950, 700), boss = s.dummy(955, 710, 1e6, Z_BOSS), bites = (i: number) => !toothless(s.sim, at(s, i));
    expect([bites(id), bites(boss)]).toEqual([true, true]);
    swing(s);
    expect([bites(id), bites(boss), s.forms(BAT.tooth).length]).toEqual([false, false, 2]);
    s.run(Math.round(GUMS.seconds * 60 * 0.6));
    expect([bites(id), bites(boss)]).toEqual([false, true]);
    s.run(Math.round(GUMS.seconds * 60 * 0.5));
    expect(bites(id)).toBe(true);
  });
  it('II Tooth Fairy: they stand right there, and only after a while somebody loses health', () => {
    const hurt = (rung: number) => {
      const s = armed('bat', rung), id = s.dummy(925, 700);
      s.sim.god = false; s.p.hp = s.p.stats.maxHp; s.p.stats.dodge = s.p.stats.regen = 0;
      swing(s);
      s.p.invuln = 0;
      for (let n = 0; n < GUMS.seconds * 60 - 2; n++) { still(s, id, 925); s.sim.zstun[at(s, id)] = 0; s.run(1); }
      return s.p.stats.maxHp - s.p.hp;
    };
    expect(hurt(10)).toBe(0);
    expect(hurt(2)).toBeGreaterThan(0);
  });
  it('III Home Run: every fifth swing hits 2.5 times as hard, after either form of II', () => {
    for (const rung of [3, 11]) {
      const s = armed('bat', rung), all = row(s, s.dummy(950, 700), 950, 10);
      expect(all.map((a) => Math.round((a.took / all[0]!.took) * 10) / 10), `${rung}`).toEqual([1, 1, 1, 1, HOME.damage, 1, 1, 1, 1, HOME.damage]);
      expect(all.map((a) => a.mode), `${rung}`).toEqual([0, 0, 0, 0, HOMER, 0, 0, 0, 0, HOMER]);
    }
  });
  it('III Home Run: one can see when it is ready, and it is still ready after a pause', () => {
    const s = armed('bat', 3), id = s.dummy(950, 700);
    row(s, id, 950, 3);
    expect(windup(s.p, 0, 3)).toBe(false);
    row(s, id, 950, 1);
    s.run(120);
    expect([windup(s.p, 0, 3), windup(s.p, 0, 4)]).toEqual([true, false]);
  });
  it('III Home Run: the first one it hits flies out of the field, a boss does not', () => {
    const far = (type: number) => { const s = armed('bat', 3), id = s.dummy(950, 700, 1e6, type); row(s, id, 950, 5); s.run(40); return place(s, id).x; };
    expect(far(0)).toBeGreaterThan(1250);
    expect(far(Z_BOSS)).toBeLessThan(1000);
  });
  it('III Rush Hour: the more it hits, the sooner the next swing comes, up to half as fast again', () => {
    const wait = (rung: number, n: number) => { const s = armed('bat', rung); for (let k = 0; k < n; k++) s.dummy(945, 690 + k * 3); swing(s); return s.p.weaponCd[0]; };
    for (const rung of [19, 27]) {
      const none = wait(rung, 0);
      expect(none / wait(rung, 1), `${rung}`).toBeCloseTo(1 + RUSH.each, 1);
      expect(none / wait(rung, 3), `${rung}`).toBeCloseTo(1 + 3 * RUSH.each, 1);
      expect(none / wait(rung, 9), `${rung}`).toBeCloseTo(1 + RUSH.most, 1);
    }
    expect(wait(3, 9)).toBeCloseTo(wait(3, 0), 5);
  });
  it('IV Grand Slam: on every way the fifth swing sends a ball through five, each hit harder than the last', () => {
    for (const rung of WAYS) {
      const s = armed('bat', rung), id = s.dummy(950, 700);
      expect(row(s, id, 950, 4).map((a) => a.mode & BALL), `${rung}`).toEqual([0, 0, 0, 0]);
      expect(s.forms(BAT.ball + 1), `${rung}`).toHaveLength(0);
      s.run(20);
      still(s, id, 950);
      const line = [1, 2, 3, 4, 5, 6].map((n) => s.dummy(950, 700 + n * 130));
      swing(s); s.run(60);
      const hurt = line.map((i) => lost(s, i));
      expect(hurt[5], `${rung}`).toBe(0);
      for (let n = 1; n < 5; n++) expect(hurt[n]! / hurt[n - 1]!, `${rung}`).toBeCloseTo(1.2, 1);
      expect([1, 2, 3, 4, 5].map((n) => s.forms(BAT.ball + n).length), `${rung}`).toEqual([1, 1, 1, 1, 1]);
    }
  });
  it('IV Grand Slam: the ball is as hard whether the swing was a home run or not', () => {
    const ball = (rung: number) => { const s = armed('bat', rung), id = s.dummy(950, 700); row(s, id, 950, 4); s.run(20); still(s, id, 950); const other = s.dummy(950, 830); swing(s); s.run(20); return lost(s, other) / levelPower('bat', rung); };
    expect(ball(4)).toBeGreaterThan(0);
    expect(ball(4) / ball(20)).toBeCloseTo(1, 2);
  });
});

describe('Sledgehammer', () => {
  it('II Pothole: a blow leaves a crack for two seconds, whoever steps on it stumbles once', () => {
    const s = armed('sledge', 2);
    swing(s);
    const id = s.dummy(1040, 700);
    s.sim.zstun[at(s, id)] = 0.01;
    s.run(8);
    expect(stun(s, id)).toBeGreaterThan(0.3);
    const once = lost(s, id);
    expect(once).toBeGreaterThan(0);
    s.run(60);
    expect(lost(s, id)).toBe(once);
    s.run(80);
    const late = s.dummy(1040, 700);
    s.run(20);
    expect(lost(s, late)).toBe(0);
  });
  it('II Pothole: three cracks at most, and nothing beside them', () => {
    const s = armed('sledge', 2);
    for (let n = 0; n < 5; n++) { s.run(1); swing(s); }
    const beside = s.dummy(1000, 700 + CRACK.half + 60);
    s.run(20);
    expect(s.forms(SLEDGE.crack)).toHaveLength(5);
    expect(lost(s, beside)).toBe(0);
  });
  it('II Tee Time: every blow drives a rock ahead that hits whoever stands behind its reach, four at most', () => {
    const s = armed('sledge', 10), near = s.dummy(960, 700), line = [1040, 1080, 1120, 1160, 1200].map((x) => s.dummy(x, 700)), beside = s.dummy(1100, 780);
    swing(s);
    const blow = lost(s, near);
    s.run(40);
    expect(lost(s, near)).toBe(blow);
    expect(line.map((id) => Math.round((lost(s, id) / blow) * 100) / 100)).toEqual([TEE.damage, TEE.damage, TEE.damage, TEE.damage, 0]);
    expect([lost(s, beside), s.forms(SLEDGE.crack).length]).toEqual([0, 0]);
  });
  it('III Nutcracker: only the closest one is hit harder, after either form of II', () => {
    for (const rung of [3, 11]) {
      const s = armed('sledge', rung), far = s.dummy(975, 700), close = s.dummy(945, 705), beside = s.dummy(970, 720);
      swing(s);
      expect([lost(s, close) / lost(s, far), lost(s, beside) / lost(s, far)], `${rung}`).toEqual([expect.closeTo(NUT.damage, 2), expect.closeTo(1, 2)]);
      expect(s.forms(SLEDGE.nut), `${rung}`).toHaveLength(1);
    }
  });
  it('III Watermelon: whoever dies to a blow bursts over the others, and those do not burst again', () => {
    for (const rung of [19, 27]) {
      const s = armed('sledge', rung);
      s.dummy(965, 700, 1);
      const out = s.dummy(965, 700 + MELON.r - 25), weak = s.dummy(1000, 700 + MELON.r - 35, 1), far = s.dummy(1000, 700 + MELON.r * 2 - 30);
      s.sim.zx[at(s, out)] = 850; s.sim.zy[at(s, out)] = 700;
      still(s, weak, 1025, 700);
      still(s, far, 1100, 700);
      swing(s);
      expect(s.forms(SLEDGE.splat), `${rung}`).toHaveLength(1);
      expect([s.hp(weak), lost(s, out)], `${rung}`).toEqual([0, 0]);
      const none = armed('sledge', rung);
      none.dummy(965, 700);
      swing(none);
      expect(none.forms(SLEDGE.splat), `${rung}`).toHaveLength(0);
    }
  });
  it('III Watermelon: four of a blow at most', () => {
    const s = armed('sledge', 19);
    for (let n = 0; n < 9; n++) s.dummy(960, 670 + n * 7, 1);
    swing(s);
    expect(s.forms(SLEDGE.splat)).toHaveLength(MELON.most);
  });
  it('IV Meteor: on every way each blow heats the head, and the fifth calls one down where one looks', () => {
    for (const rung of WAYS) {
      const s = armed('sledge', rung), blows = Array.from({ length: 4 }, () => { swing(s); return heat(s.p, 0); });
      expect(blows, `${rung}`).toEqual([0.25, 0.5, 0.75, 1]);
      s.run(150);
      const far = s.dummy(1090, 660), wide = s.dummy(1090, 700 + METEORS.r + 90);
      const before = lost(s, far);
      swing(s);
      expect([s.forms(SLEDGE.shadow).length, s.forms(SLEDGE.impact).length, heat(s.p, 0)], `${rung}`).toEqual([1, 0, 0]);
      s.run(30);
      expect(s.forms(SLEDGE.impact), `${rung}`).toHaveLength(1);
      expect(lost(s, far), `${rung}`).toBeGreaterThan(before + 20);
      expect(lost(s, wide), `${rung}`).toBe(0);
    }
  });
});

describe('Chainsaw', () => {
  it('II Bulldog: it holds three who are in it, but no boss', () => {
    const s = armed('chainsaw', 2), ids = [-14, -5, 5, 14].map((y) => s.dummy(935, 700 + y)), boss = s.dummy(940, 700, 1e6, Z_BOSS);
    for (const id of [...ids, boss]) s.sim.zstun[at(s, id)] = 0;
    swing(s);
    expect(ids.filter((id) => stun(s, id) > 0)).toHaveLength(3);
    expect(stun(s, boss)).toBeLessThanOrEqual(0);
    expect(ids.every((id) => lost(s, id) > 0)).toBe(true);
  });
  it('II Giraffe: it reaches those that no other saw does, and holds nobody', () => {
    const saw = (rung: number) => { const s = armed('chainsaw', rung), far = s.dummy(1000, 700), near = s.dummy(935, 700); s.sim.zstun[at(s, near)] = 0; swing(s); return { far: lost(s, far) > 0, held: stun(s, near) > 0 }; };
    expect([saw(2), saw(10)]).toEqual([{ far: false, held: true }, { far: true, held: false }]);
    // The shop says so as well
    expect(meleeRange('chainsaw', 10) - meleeRange('chainsaw', 2)).toBe(weaponAt('chainsaw', 10).range! - weaponAt('chainsaw', 2).range!);
  });
  it('III Red Line: a kill makes it saw faster for two seconds, and another one starts them over', () => {
    for (const rung of [3, 11]) {
      const s = armed('chainsaw', rung);
      s.dummy(935, 700);
      s.run(3, FIRE);
      swing(s);
      const slow = s.p.weaponCd[0];
      kill(s, s.dummy(935, 705)); kill(s, s.dummy(935, 705));
      expect([racing(s.p, 0), s.forms(SAW.rev).length], `${rung}`).toEqual([true, 1]);
      swing(s);
      // The step of the swing itself is already off
      expect((slow + TICK) / (s.p.weaponCd[0] + TICK), `${rung}`).toBeCloseTo(1.3, 1);
      s.run(100);
      expect(racing(s.p, 0), `${rung}`).toBe(true);
      s.run(30);
      expect(racing(s.p, 0), `${rung}`).toBe(false);
    }
  });
  it('III Red Line: a kill without sawing does nothing', () => {
    const s = armed('chainsaw', 3);
    s.run(30);
    kill(s, s.dummy(935, 705));
    expect(racing(s.p, 0)).toBe(false);
  });
  it('III Bear Hug: the closer somebody is, the harder it cuts, down to nothing on top at the tip', () => {
    for (const rung of [19, 27]) {
      const saw = (x: number) => { const s = armed('chainsaw', rung), id = s.dummy(900 + x, 700); swing(s); return lost(s, id); }, tip = weaponAt('chainsaw', rung).range! + 13;
      expect(saw(28) / saw(tip), `${rung}`).toBeCloseTo(1 + HUG.more, 1);
      expect(saw(28), `${rung}`).toBeGreaterThan(saw(50));
      expect(saw(50), `${rung}`).toBeGreaterThan(saw(70));
    }
  });
  it('IV Waltz: on every way the third kill spins it for one second, and it cuts behind its owner as well', () => {
    for (const rung of WAYS) {
      const s = armed('chainsaw', rung), behind = s.dummy(865, 700);
      s.run(2, FIRE);
      for (let n = 0; n < 2; n++) kill(s, s.dummy(935, 705));
      s.run(5, FIRE);
      expect([lost(s, behind), waltzing(s.p, 0)], `${rung}`).toEqual([0, false]);
      kill(s, s.dummy(935, 705));
      expect([waltzing(s.p, 0), s.forms(SAW.waltz).length], `${rung}`).toEqual([true, 1]);
      s.run(10, FIRE);
      expect(lost(s, behind), `${rung}`).toBeGreaterThan(0);
      s.run(55);
      expect(waltzing(s.p, 0), `${rung}`).toBe(false);
      // From zero again
      s.run(2, FIRE);
      for (let n = 0; n < 2; n++) kill(s, s.dummy(935, 705));
      expect(waltzing(s.p, 0), `${rung}`).toBe(false);
    }
  });
});

const RUN = useOf('ram');
describe('Ram', () => {
  it('II: it pushes eight along and drops them as a heap, level I throws them aside', () => {
    const run = (tier: number) => {
      const s = able('ram', tier), ids = Array.from({ length: 11 }, (_, n) => s.dummy(945 + n * 8, 700 + ((n % 3) - 1) * 8));
      if (tier < 2) for (const id of ids) s.sim.zstun[at(s, id)] = 0;
      s.run(1, RUN); s.run(50);
      return { carried: ids.filter((id) => { const q = place(s, id); return q.x > s.p.x + 10 && Math.abs(q.y - 700) < 40; }).length, once: ids.every((id) => lost(s, id) > 0 && lost(s, id) < 40), heap: s.forms(RAMMED.heap)[0]?.n };
    };
    const [one, two] = [run(1), run(2)];
    expect([two.carried, two.heap, two.once]).toEqual([8, 8, true]);
    expect(one.heap).toBeUndefined();
    expect(one.carried).toBeLessThan(4);
  });
  it('II: walls stop whoever is pushed, too', () => {
    const s = able('ram', 2), id = s.dummy(945, 700);
    const col = Math.floor(1030 / TILE), row = Math.floor(700 / TILE);
    for (let n = -2; n <= 2; n++) s.sim.map.solid[(row + n) * COLS + col] = 1;
    s.run(1, RUN); s.run(50);
    expect(place(s, id).x).toBeLessThan(col * TILE);
  });
  it('III: a brute ends it, and the ground quakes', () => {
    const quake = (tier: number) => {
      const s = able('ram', tier), wall = s.dummy(985, 700, 1e6, Z_BRUTE), near = s.dummy(985, 780);
      s.sim.zstun[at(s, near)] = 0;
      s.run(1, RUN); s.run(12);
      return { stopped: s.p.x < 985, quakes: s.forms(RAMMED.quake).length, near: lost(s, near), wall: lost(s, wall) };
    };
    expect(quake(2)).toMatchObject({ quakes: 0, near: 0 });
    const three = quake(3);
    expect([three.stopped, three.quakes, three.near > 0]).toEqual([true, 1, true]);
  });
  it('IV: the key again turns it once towards where the feet go', () => {
    const s = able('ram', 4);
    walk(s, 1, 1, 0, RUN); walk(s, 8, 1, 0);
    const { x } = s.p;
    walk(s, 1, 0, 1, RUN); walk(s, 6, 0, 1);
    expect(s.p.y).toBeGreaterThan(740);
    expect(s.p.x - x).toBeLessThan(15);
    walk(s, 1, 1, 0, RUN);
    expect(s.forms(RAMMED.gear)).toHaveLength(1);
  });
  it('a quarter of the damage gets through as long as it goes on, in every gear, and nothing pushes it aside', () => {
    for (const tier of [1, 4, 5]) {
      const s = able('ram', tier), { p, sim } = s, hit = () => { p.invuln = 0; p.kx = p.ky = 0; const { hp } = p; sim.hurtPlayer(p, 20, p.x, p.y - 30); return hp - p.hp; };
      p.stats.maxHp = p.hp = 1000;
      sim.god = false;
      const plain = hit();
      expect(Math.abs(p.ky)).toBeGreaterThan(100);
      s.run(1, RUN);
      expect(hit(), `${tier}`).toBeCloseTo(plain * STORM.damage, 5);
      expect(p.ky).toBe(0);
      if (tier > 3) { walk(s, 1, 0, 1, RUN); expect(hit(), `gear ${tier}`).toBeCloseTo(plain * STORM.damage, 5); }
      while (p.ram > 0) s.run(1);
      expect(hit()).toBeCloseTo(plain, 5);
    }
  });
  it('in the arena half of the damage gets through, and no blow stuns or pushes it', () => {
    const blow = (buttons: number) => {
      const { sim, p, o, step } = duel({ ability: ['ram', 1] }, 400);
      step(1);
      step(1, buttons);
      const { hp } = p;
      sim.strike(p, o.id, 40, p.x + 30, p.y, { knock: 400, stun: 1 });
      return { lost: hp - p.hp, stunned: p.stun > 0, pushed: p.kx !== 0 };
    };
    const plain = blow(0), rams = blow(RUN);
    expect(plain).toMatchObject({ stunned: true, pushed: true });
    expect(rams).toMatchObject({ stunned: false, pushed: false });
    expect(rams.lost).toBeCloseTo(plain.lost * ARENA.storm.damage, 5);
  });
  it('whoever falls in the middle of it drops nobody later', () => {
    const s = able('ram', 5);
    s.dummy(945, 700);
    s.run(1, RUN); s.run(10);
    s.p.ram = 0;
    s.sim.tick += 30;
    s.run(5);
    expect(s.forms(RAMMED.boom)).toHaveLength(0);
  });
  it('V: twice as far, with brutes in tow, and the heap blows up', () => {
    const far = (tier: number) => { const s = able('ram', tier), { x } = s.p; s.run(1, RUN); s.run(90); return s.p.x - x; };
    expect(far(5) / far(4)).toBeGreaterThan(1.8);
    const s = able('ram', 5), big = s.dummy(960, 700, 1e6, Z_BRUTE), { x } = place(s, big);
    s.run(1, RUN); s.run(90);
    expect(place(s, big).x).toBeGreaterThan(x + 300);
    expect(s.forms(RAMMED.boom)).toHaveLength(1);
  });
});

const STAMP = useOf('shockwave');
describe('Shockwave', () => {
  const reach = (tier: number) => byTier(SHOCKWAVE.radius, SHOCKWAVE.perTier, tier);
  it('II: a second one follows from where the tank stands by then', () => {
    const s = able('shockwave', 2);
    s.run(1, STAMP);
    s.p.x = s.p.px = 1500;
    const id = s.dummy(1540, 700);
    s.run(30);
    expect(lost(s, id)).toBe(0);
    s.run(10);
    expect(lost(s, id)).toBeGreaterThan(0);
    expect(s.forms(SHOCK.after)).toHaveLength(1);
  });
  it('III: whoever is close is thrown up and comes down on others', () => {
    const s = able('shockwave', 3), close = s.dummy(930, 700), edge = s.dummy(900 + reach(3) * 0.9, 700);
    s.run(1, STAMP);
    expect([s.sim.zair[at(s, close)]! > 0, s.sim.zair[at(s, edge)]]).toEqual([true, 0]);
    s.run(60);
    expect(s.forms(SHOCK.fall)).toHaveLength(1);
  });
  it('IV: cracks to four sides reach far beyond it', () => {
    const s = able('shockwave', 4), out = [[270, 0], [0, 270], [-270, 0], [0, -270]].map(([x, y]) => s.dummy(900 + x!, 700 + y!)), between = s.dummy(900 + 200, 700 + 200);
    s.run(1, STAMP); s.run(2);
    expect(out.every((id) => lost(s, id) > 0)).toBe(true);
    expect(lost(s, between)).toBe(0);
    expect(s.forms(SHOCK.fault)).toHaveLength(4);
  });
  it('V: walking over the broken ground sends out waves, standing there or walking elsewhere does not', () => {
    const s = able('shockwave', 5);
    s.run(1, STAMP); s.run(50);
    expect(s.sim.zones.filter((z) => z.kind === 'rubble')).toHaveLength(1);
    expect(s.forms(SHOCK.step)).toHaveLength(0);
    walk(s, 50, 1, 0);
    const n = s.forms(SHOCK.step).length;
    expect(n).toBeGreaterThan(1);
    s.p.x = 1700;
    walk(s, 40, 1, 0);
    expect(s.forms(SHOCK.step).length).toBeLessThanOrEqual(n + 1);
  });
});

const HOP = useOf('dash');
describe('Dash', () => {
  it('II: right after it blades reach further and shots fly faster through one more', () => {
    const cut = (tier: number, wait: number) => { const s = able('dash', tier); s.run(1, HOP); s.run(wait); s.p.face = 0; const id = s.dummy(s.p.x + 98, 700); swing(s); return lost(s, id); };
    expect([cut(1, 14) > 0, cut(2, 14) > 0, cut(2, 60) > 0]).toEqual([false, true, false]);
    const shot = (tier: number) => { const s = scene('survivor', { weapon: ['pistol', 1], ability: ['dash', tier] }); s.run(1); s.run(1, HOP); s.run(14); swing(s); return { v: Math.hypot(s.sim.bvx[0]!, s.sim.bvy[0]!), through: s.sim.bpierce[0]! }; };
    const [one, two] = [shot(1), shot(2)];
    expect(two.v / one.v).toBeCloseTo(1.6, 1);
    expect(two.through).toBe(one.through + 1);
  });
  it('III: whoever is in the way is thrown aside, once', () => {
    const s = able('dash', 3), id = s.dummy(960, 704);
    s.sim.zstun[at(s, id)] = 0;
    s.run(1, HOP); s.run(20);
    expect(s.forms(DASHED.bump)).toHaveLength(1);
    expect(place(s, id).y).toBeGreaterThan(715);
  });
  it('IV: a kill right after it gives it back, but not twice in a row', () => {
    const s = able('dash', 4);
    const once = () => { s.run(1, HOP); s.run(12); const wait = s.p.abilityCd[0]; kill(s, s.dummy(s.p.x + 40, 700)); return [wait > 0, s.p.abilityCd[0] > 0]; };
    expect(once()).toEqual([true, false]);
    expect(once()).toEqual([true, true]);
    const late = able('dash', 4);
    late.run(1, HOP); late.run(90);
    kill(late, late.dummy(late.p.x + 40, 700));
    expect(late.p.abilityCd[0]).toBeGreaterThan(0);
  });
  it('V: an image stays, repeats what its owner does at half strength, and goes', () => {
    const s = able('dash', 5), there = s.dummy(935, 700);
    s.run(1, HOP); s.run(45);
    expect(s.sim.units.map((u) => u.kind)).toEqual(['image']);
    expect(slips(s.p)).toBe(false);
    const before = lost(s, there), here = s.dummy(s.p.x + 45, 700);
    swing(s);
    expect((lost(s, there) - before) / lost(s, here)).toBeCloseTo(0.5, 1);
    expect(s.forms(DASHED.echo)).toHaveLength(1);
    s.run(80);
    expect(s.sim.units).toEqual([]);
  });
});

const THROW_IT = useOf('grenade');
describe('Grenade', () => {
  const toss = (s: Scene, hold: number) => { s.run(hold, THROW_IT); s.run(1); };
  it('II: splinters reach whoever the explosion does not, and spare the one in the middle', () => {
    const far = (tier: number) => {
      const s = able('grenade', tier), r = blastRadius(abilityPower(tier), 0), mid = 900 + throwDistance(1 / 42), ring = Array.from({ length: 24 }, (_, n) => s.dummy(mid + Math.cos(n * 0.2618) * (r + 35), 700 + Math.sin(n * 0.2618) * (r + 35)));
      toss(s, 1); s.run(100);
      return { hit: ring.filter((id) => lost(s, id) > 0).length, seen: s.forms(GRENADE.splinters)[0]?.n };
    };
    expect(far(1)).toEqual({ hit: 0, seen: undefined });
    const two = far(2);
    expect(two.seen).toBe(8);
    expect(two.hit).toBeGreaterThan(3);
  });
  it('III: held for the longest throw it is faster, goes off on arrival, at the same place and wider', () => {
    const fly = (hold: number, tier = 3) => {
      const s = able('grenade', tier);
      toss(s, hold);
      const { mode, power } = s.sim.grenades[0]!;
      let n = 0, x = 0;
      while (s.sim.grenades.length && n < 200) { ({ x } = s.sim.grenades[0]!); s.run(1); n++; }
      return { mode, n, x, r: blastRadius(power, mode ?? 0) };
    };
    const [short, full, plain] = [fly(20), fly(45), fly(45, 2)];
    expect([short.mode, full.mode, plain.mode]).toEqual([undefined, COOKED, undefined]);
    expect(full.n).toBeLessThan(plain.n * 0.6);
    expect(Math.abs(full.x - plain.x)).toBeLessThan(25);
    expect([full.r > short.r, COOKED_SPEED > 1]).toEqual([true, true]);
  });
  it('IV: a tap right after the throw sends a smaller one, once', () => {
    const s = able('grenade', 4);
    toss(s, 20); s.run(1, THROW_IT); s.run(1); s.run(1, THROW_IT);
    expect(s.sim.grenades.map((g) => g.mode)).toEqual([undefined, SMALL]);
    const late = able('grenade', 4);
    toss(late, 20); late.run(55); late.run(1, THROW_IT);
    expect(late.sim.grenades.length).toBeLessThan(2);
  });
  it('V: it hovers, counts to three while it pulls, and only then goes off', () => {
    const s = able('grenade', 5), id = s.dummy(900 + throwDistance(20 / 42) + 150, 700), { x } = place(s, id);
    toss(s, 20); s.run(100);
    expect([1, 2, 3].map((n) => s.forms(GRENADE.ring + n).length)).toEqual([1, 1, 1]);
    expect(place(s, id).x).toBeLessThan(x - 15);
    expect([lost(s, id), s.sim.grenades.length]).toEqual([0, 1]);
    s.run(20);
    expect([lost(s, id) > 0, s.sim.grenades.length]).toEqual([true, 0]);
  });
  it('is saved with what is special about it', () => {
    const s = able('grenade', 3);
    toss(s, 45);
    expect(loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!.grenades.map((g) => g.mode)).toEqual([COOKED]);
  });
});

describe('In the arena', () => {
  it('a home run does half as much again, not 2.5 times', () => {
    const hurt = (rest: number) => { const d = duel({ weapon: ['bat', 3] }); d.step(1); d.p.beat[0] = rest; d.o.x = 940; d.step(1, FIRE); return 1000 - d.o.hp; };
    expect(hurt(0)).toBeGreaterThan(0);
    expect(hurt(240) / hurt(0)).toBeCloseTo(1.5, 1);
  });
  it('the meteor, the quake and the image do at most half', () => {
    const d = duel({ weapon: ['bat', 1], ability: ['dash', 5] }, 900);
    d.step(1); d.step(1, HOP); d.step(45);
    const u = d.sim.units[0]!;
    d.o.x = u.x + 40; d.o.y = u.y; d.o.invuln = 0; d.p.weaponCd[0] = 0;
    d.step(1, FIRE);
    const echoed = 1000 - d.o.hp;
    const plain = duel({ weapon: ['bat', 1] });
    plain.step(1); plain.step(1, FIRE);
    expect(echoed).toBeGreaterThan(0);
    expect(echoed / (1000 - plain.o.hp)).toBeLessThanOrEqual(0.3);
  });
});

describe('Online', () => {
  it('a client that predicts never hurts anybody, and sees the image and the broken ground', () => {
    const s = able('dash', 5);
    s.run(1, HOP); s.run(20);
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: s.events, own: new Set() }));
    expect(JSON.stringify(snap)).toContain('image');
    const everything: [WeaponId, AbilityId, number][] = [['bat', 'dash', 5], ['sledge', 'ram', 5], ['chainsaw', 'shockwave', 5], ['bat', 'grenade', 5]];
    for (const [weapon, ability, tier] of everything) {
      const c = scene(ability === 'ram' || ability === 'shockwave' ? 'tank' : 'survivor', { weapon: [weapon, 4], ability: [ability, tier] }), ids = Array.from({ length: 6 }, (_, n) => c.dummy(940 + n * 12, 690 + n * 4));
      c.run(1);
      c.sim.replica = true;
      for (let n = 0; n < 200; n++) c.run(1, (n % 3 ? FIRE : 0) | (n % 40 < 20 ? useOf(ability) : 0));
      expect(ids.map((id) => lost(c, id)), `${weapon} ${ability}`).toEqual(ids.map(() => 0));
    }
  });
});
