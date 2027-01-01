import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { FIRE as BURNING, ZONES, Z_BOSS, Z_SPITTER, type AbilityId, type WeaponId, type ZoneDef, type ZoneKind } from '../../../src/sim/content';
import { ANCIENT, BIRD, BLUE, BRAND, BREATH, BREW, CARAMEL, CRATE, DASH, DRAGON, EATER, FAMILY, FLAMER, FLARE, GEYSER, HEAD, HEARTBURN, HOARD, HOT, JET, LANCE, LAST, LONG, MISSION, PHOENIX, SPARKLER, SPRAY, STICKY, SUN, TAR, TORCH, WALL, WYRM, plumes, pressure, swingsLeft } from '../../../src/sim/levels/fire';
import { beatOf } from '../../../src/sim/levels/toolbox';
import { climber, formsIn, tierIn } from '../../../src/sim/rung';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Sim, type Player, type PlayerInput } from '../../../src/sim/sim';
import { addZone } from '../../../src/sim/units';
import { checkLevels } from './check';
import { FIRE, scene, useOf, type Scene } from './scene';

checkLevels('fire');

/** After a moment: what is held when a wave begins does not count as pressed */
const armed = (id: WeaponId, tier: number): Scene => { const s = scene('pyro', { weapon: [id, tier] }); s.run(1); s.p.beat[0] = 0; return s; };
const able = (id: AbilityId, tier: number): Scene => { const s = scene('pyro', { weapon: ['torch', 1], ability: [id, tier] }); s.run(1); return s; };
const at = (s: Scene, id: number) => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
const lost = (s: Scene, id: number) => Math.max(0, 1e6 - s.hp(id));
const place = (s: Scene, id: number) => ({ x: s.sim.zx[at(s, id)]!, y: s.sim.zy[at(s, id)]! });
const burns = (s: Scene, id: number) => s.sim.zburn[at(s, id)]! > 0;
const zones = (s: Scene, ...kinds: ZoneKind[]) => s.sim.zones.filter((z) => kinds.includes(z.kind));
const kill = (s: Scene, id: number) => { s.sim.events = []; s.sim.hurtZombie(at(s, id), 1e9, 1, 0, 0, false, false, 0); s.events.push(...s.sim.events); };
/** One shot or swing right now */
const once = (s: Scene, wait = 0) => { s.p.weaponCd[0] = 0; s.p.ammo[0] = Math.max(1, s.p.ammo[0]); s.p.reload = 0; s.run(1, FIRE); s.run(wait); };
const walk = (s: Scene, ticks: number, mx: number, my: number, buttons = 0) => {
  const input: PlayerInput = { mx, my, ax: 1, ay: 0, buttons };
  for (let n = 0; n < ticks; n++) { s.sim.events = []; s.sim.step([input]); s.events.push(...s.sim.events); }
};
function duel(give: { weapon?: [WeaponId, number]; ability?: [AbilityId, number] }, far = 60) {
  const sim = new Sim(5, 2, { characters: ['pyro', 'tank'], mode: 'arena' }), [p, o] = sim.players as [Player, Player];
  sim.map.solid.fill(0);
  sim.barrels = [];
  if (give.weapon) p.weapons[0] = { id: give.weapon[0], ...climber(give.weapon[1]) };
  if (give.ability) p.abilities[give.ability[0] === 'firedash' ? 0 : 1] = { id: give.ability[0], tier: give.ability[1] };
  sim.fillWeapons(p);
  p.x = p.px = 900; o.x = o.px = 900 + far; p.y = p.py = o.y = o.py = 700; p.face = 0;
  for (const q of [p, o]) { q.invuln = 0; q.stats.crit = q.stats.armor = q.stats.regen = 0; q.stats.maxHp = q.hp = 3000; }
  const step = (ticks: number, buttons = 0) => { for (let n = 0; n < ticks; n++) sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons }, { mx: 0, my: 0, ax: -1, ay: 0, buttons: 0 }]); };
  step(1);
  return { sim, p, o, step };
}

describe('Everything that burns', () => {
  it('several fires on the same one do not add up, the strongest counts', () => {
    const dps = (kinds: ZoneKind[]) => { const s = armed('torch', 1), id = s.dummy(1100, 700); for (const k of kinds) addZone(s.sim, s.p, k, 1100, 700, 1)!.life = 9; s.run(60); const from = lost(s, id); s.run(240); return (lost(s, id) - from) / 4; };
    expect(dps(['napalm', 'fire', 'trail', 'pitch', 'embers', 'oil'])).toBeCloseTo(dps(['napalm']), 1);
  });
  it('so many patches of one player lie on the ground at most, and one on the same spot only feeds the other', () => {
    const s = armed('torch', 1);
    for (let n = 0; n < 60; n++) addZone(s.sim, s.p, 'trail', 100 + n * 40, 300, 1);
    // Those above that are on their way out
    const all = zones(s, 'trail').filter((z) => z.life > BURNING.out);
    expect([all.length, all[0]!.x]).toEqual([BURNING.patches, 100 + (60 - BURNING.patches) * 40]);
    all.at(-1)!.life = 0.1;
    expect(addZone(s.sim, s.p, 'trail', all.at(-1)!.x + 5, 300, 1)).toBe(all.at(-1));
    expect(all.at(-1)!.life).toBe(ZONES.trail.life);
    s.run(Math.ceil(BURNING.out * 60) + 1);
    expect(zones(s, 'trail').length).toBe(BURNING.patches);
  });
});

/** Every way to level IV */
const WAYS = [4, 12, 20, 28];
/** The modes of all shots or swings so far, only the bits asked for */
const modes = (s: Scene, bit: number) => s.events.flatMap((e) => (e.t === 'shot' || e.t === 'swing' ? [(e.mode ?? 0) & bit] : []));

describe('Flamethrower', () => {
  it('Wildfire: whoever dies burning lights whoever stands around', () => {
    const around = (rung: number, burning: boolean) => {
      const s = armed('flamer', rung), one = s.dummy(1100, 700), next = s.dummy(1150, 700);
      s.run(1);
      if (burning) s.sim.zburn[at(s, one)] = 1;
      kill(s, one);
      return [burns(s, next), s.forms(FLAMER.flare).length];
    };
    expect([around(1, true), around(2, true), around(2, false), around(10, true)]).toEqual([[false, 0], [true, 1], [false, 0], [false, 0]]);
  });
  it('Wildfire: those who burn to death do so as well, and not all of them at once', () => {
    const s = armed('flamer', 2);
    for (let n = 0; n < 3; n++) s.sim.zburn[at(s, s.dummy(1070 + n * 30, 700, 1))] = 3;
    const next = s.dummy(1100, 735);
    s.sim.zbdps.fill(50);
    s.run(8);
    expect([burns(s, next), s.forms(FLAMER.flare).length]).toEqual([true, 1]);
  });
  it('Fire Lance: gets further, and is thin', () => {
    const hurt = (rung: number, x: number, y: number) => { const s = armed('flamer', rung), id = s.dummy(x, y); s.run(90, FIRE); return lost(s, id) > 0; };
    expect([hurt(2, 900 + LANCE.range, 700), hurt(10, 900 + LANCE.range, 700)]).toEqual([false, true]);
    expect([hurt(2, 1010, 738), hurt(10, 1010, 738)]).toEqual([true, false]);
  });
  it('Blue Flame: a second on the same one turns it blue and hotter, and it cools down again', () => {
    const s = armed('flamer', 3), id = s.dummy(960, 700);
    s.run(50, FIRE);
    expect(new Set(modes(s, BLUE))).toEqual(new Set([0]));
    const slow = lost(s, id);
    s.run(30, FIRE); const from = lost(s, id); s.run(50, FIRE);
    expect(modes(s, BLUE).at(-1)).toBe(BLUE);
    expect((lost(s, id) - from) / slow).toBeGreaterThan((HOT.damage + 1) / 2);
    s.run(60); s.events.length = 0; s.run(4, FIRE);
    expect(modes(s, BLUE)[0]).toBe(0);
  });
  it('Blue Flame: a second on an opponent does it as well', () => {
    const { p, step } = duel({ weapon: ['flamer', 3] });
    step(90, FIRE);
    expect(beatOf(p, 0, 3)).toBeGreaterThan(0);
  });
  it('Firewall: whoever comes closer is pushed away', () => {
    const where = (rung: number) => { const s = armed('flamer', rung), id = s.dummy(960, 700); s.run(60, FIRE); return place(s, id).x; };
    expect(where(19)).toBeGreaterThan(where(3) + 25);
  });
  for (const rung of WAYS) it(`IV, way ${formsIn(rung)}: the last of the tank is a wall of fire that goes through everybody`, () => {
    const s = armed('flamer', rung), side = s.dummy(1050, 775), end = s.dummy(1130, 630), beyond = s.dummy(1240, 700);
    s.p.ammo[0] = 2; s.p.weaponCd[0] = 0; s.run(1, FIRE);
    expect(s.forms(FLAMER.wall).length).toBe(0);
    s.p.weaponCd[0] = 0; s.run(1, FIRE);
    expect(s.forms(FLAMER.wall).length).toBe(1);
    s.run(80);
    expect([side, end, beyond].map((id) => lost(s, id) > 0)).toEqual([true, true, false]);
  });
  it('IV: the pieces of the wall have their own mode', () => {
    const s = armed('flamer', 4); s.p.ammo[0] = 1; s.p.weaponCd[0] = 0; s.run(1, FIRE);
    expect(s.sim.bmode.subarray(0, s.sim.bn).filter((m) => m === WALL).length).toBeGreaterThan(4);
  });
});

describe('Torch', () => {
  it('Breadcrumbs: drops fall while its owner walks, not while they stand', () => {
    const s = armed('torch', 2);
    s.run(120);
    expect(zones(s, 'pitch').length).toBe(0);
    walk(s, 60, 0, 1);
    expect(zones(s, 'pitch').length).toBeGreaterThanOrEqual(2);
  });
  it('Branding Iron: whoever burns already is hit harder', () => {
    const s = armed('torch', 10), id = s.dummy(950, 700), hurt: number[] = [];
    for (const lit of [false, true]) { s.sim.zburn[at(s, id)] = lit ? 1 : 0; const from = lost(s, id); once(s); hurt.push(lost(s, id) - from); }
    expect(hurt[1]! / hurt[0]!).toBeGreaterThan(BRAND.damage - 0.05);
    expect(s.forms(TORCH.brand).length).toBe(1);
  });
  it('Fire Eater: every fifth swing breathes fire, further than the torch reaches', () => {
    const s = armed('torch', 3), id = s.dummy(1025, 700), hurt: boolean[] = [], ready: number[] = [];
    for (let n = 0; n < 10; n++) { ready.push(swingsLeft(s.p, 0)); const from = lost(s, id); once(s); hurt.push(lost(s, id) - from > 5); s.sim.zburn.fill(0); }
    expect(hurt).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => n % BREATH.every === 0));
    expect(ready.map((n) => !n)).toEqual(hurt);
    expect(modes(s, EATER).filter(Boolean).length).toBe(2);
  });
  it('Fire Wheel: whoever stands behind is hit as well', () => {
    const behind = (rung: number) => { const s = armed('torch', rung), id = s.dummy(845, 700); s.run(1); once(s); return lost(s, id) > 0; };
    expect([behind(3), behind(19), behind(27)]).toEqual([false, true, true]);
  });
  for (const rung of WAYS) it(`IV, way ${formsIn(rung)}: every eighth swing calls the bird, which flies around once`, () => {
    const s = armed('torch', rung), ring = [0, 1, 2, 3].map((n) => s.dummy(900 + Math.cos(n * 1.57) * BIRD.r, 700 + Math.sin(n * 1.57) * BIRD.r));
    for (let n = 1; n < BIRD.every; n++) once(s);
    expect([s.forms(TORCH.bird).length, plumes(s.p, 0)]).toEqual([0, BIRD.every - 1]);
    s.sim.zburn.fill(0);
    const from = ring.map((id) => lost(s, id));
    once(s, 100);
    expect([s.forms(TORCH.bird).length, plumes(s.p, 0), modes(s, PHOENIX).filter(Boolean).length]).toEqual([1, 0, 1]);
    ring.forEach((id, n) => expect(lost(s, id)).toBeGreaterThan(from[n]!));
  });
});

describe('Flare gun', () => {
  const target = (tier: number, x = 1100) => { const s = armed('flaregun', tier); return { s, id: s.dummy(x, 700) }; };
  it('Like Moths: they go for the flare for a moment', () => {
    const goes = (tier: number) => {
      const { s } = target(tier), other = s.dummy(1200, 900);
      s.sim.zstun[at(s, other)] = 0; s.sim.zspd[at(s, other)] = 100;
      once(s, 30);
      const from = place(s, other); s.run(40); const to = place(s, other);
      return Math.hypot(to.x - 1100, to.y - 700) < Math.hypot(from.x - 1100, from.y - 700) && Math.atan2(to.y - from.y, to.x - from.x);
    };
    expect(goes(2)).toBeCloseTo(Math.atan2(-200, -100), 0);
    const { s } = target(2); once(s, 30);
    expect([s.sim.units.filter((u) => u.kind === 'flare').length, s.forms(FLARE.signal).length]).toEqual([1, 1]);
    s.run(100);
    expect(s.sim.units.length).toBe(0);
  });
  it('Sparkler: it sticks to the one it hits and goes on hurting them, wherever they are', () => {
    const { s, id } = target(10), other = s.dummy(1140, 700);
    once(s, 22);
    s.sim.zx[at(s, id)] = 1400; s.sim.zy[at(s, id)] = 1000;
    s.run(100);
    const sparks = s.forms(FLARE.spark);
    expect(sparks.length).toBe(SPARKLER.times);
    expect(sparks.at(-1)!.x).toBeCloseTo(1400, -1);
    expect(lost(s, id)).toBeGreaterThan(lost(s, other) * 1.5);
  });
  it('Sparkler: nobody close, nothing happens', () => {
    const s = armed('flaregun', 10); once(s, 120);
    expect(s.forms(FLARE.spark).length).toBe(0);
  });
  it('Limelight: whoever stands in its light takes 15 % more, from everything', () => {
    const { s, id } = target(3), out = s.dummy(1100, 1000);
    once(s, 30);
    const hit = (z: number) => { const from = lost(s, z); s.sim.zburn[at(s, z)] = 0; s.sim.hurtZombie(at(s, z), 100, 0, 0, 0, false, false, 0); return lost(s, z) - from; };
    expect(hit(id) / hit(out)).toBeCloseTo(1.15, 2);
  });
  it('Rapid Fire: more shots in the same time', () => {
    const shots = (rung: number) => { const s = armed('flaregun', rung); s.run(600, FIRE); return modes(s, 0).length; };
    expect(shots(19) / shots(3)).toBeGreaterThan(1.3);
  });
  for (const rung of WAYS) it(`IV, way ${formsIn(rung)}: every third flare calls five shells, and only that one`, () => {
    const { s } = target(rung);
    once(s, 30); once(s, 30);
    expect(s.forms(FLARE.call).length).toBe(0);
    once(s, 130);
    expect([s.forms(FLARE.call).length, s.forms(FLARE.shadow).length, s.forms(FLARE.impact).length]).toEqual([1, MISSION.shells, MISSION.shells]);
    once(s, 130); once(s, 130);
    expect(s.forms(FLARE.call).length).toBe(1);
  });
});

describe('Sprayer', () => {
  it('Slow Burn: whoever is wet burns twice as long, whoever lights them', () => {
    const seconds = (tier: number) => { const s = armed('sprayer', tier), id = s.dummy(960, 700); s.run(20, FIRE); s.run(20); s.sim.zburn[at(s, id)] = 0; addZone(s.sim, s.p, 'napalm', 960, 700, 1); s.run(8); return s.sim.zburn[at(s, id)]!; };
    expect(seconds(2) / seconds(1)).toBeCloseTo(2, 1);
  });
  it('Caramel: every tenth shot glues whoever it hits, a boss for less', () => {
    const stuck = (type?: number) => {
      const s = armed('sprayer', 10), id = s.dummy(960, 700, 1e6, type);
      s.sim.zstun[at(s, id)] = 0;
      let most = 0;
      for (let n = 0; n < 60; n++) { s.run(1, FIRE); most = Math.max(most, s.sim.zstun[at(s, id)]!); }
      return { most, times: s.forms(SPRAY.caramel).length };
    };
    const { most, times } = stuck();
    expect([most > CARAMEL.seconds - 0.1, times]).toEqual([true, 1]);
    expect(stuck(Z_BOSS).most).toBeLessThan(CARAMEL.seconds / 2);
    const s = armed('sprayer', 10);
    for (let n = 0; n < CARAMEL.every * 2; n++) once(s);
    expect(modes(s, STICKY).map(Boolean).flatMap((on, n) => (on ? [n + 1] : []))).toEqual([CARAMEL.every, CARAMEL.every * 2]);
  });
  it('Geyser: a second of rest builds up pressure for a jet twice as far', () => {
    const reach = (rest: number) => { const s = armed('sprayer', 3), id = s.dummy(900 + 200, 700); s.run(12, FIRE); s.run(rest); s.events.length = 0; s.run(90, FIRE); s.run(20); return { hit: lost(s, id) > 0, jets: modes(s, JET).filter(Boolean).length }; };
    expect(reach(5).jets).toBe(0);
    expect(reach(70)).toEqual({ hit: true, jets: GEYSER.shots });
    const s = armed('sprayer', 3); s.run(75);
    expect(pressure(s.p, 0)).toBe(1);
  });
  it('Watering Can: three streams at once', () => {
    const s = armed('sprayer', 19), beside = s.dummy(970, 726);
    s.run(1, FIRE);
    expect(s.sim.bn).toBe(3);
    s.run(40, FIRE);
    expect(lost(s, beside)).toBeGreaterThan(0);
  });
  for (const rung of WAYS) it(`IV, way ${formsIn(rung)}: the flames turn towards somebody beside them`, () => {
    const hurt = (r: number) => { const s = armed('sprayer', r), id = s.dummy(950, 768); s.run(60, FIRE); return lost(s, id) > 0; };
    expect([hurt(rung - 1), hurt(rung)]).toEqual([false, true]);
  });
});

describe('Molotov', () => {
  /** A bottle that comes down there */
  const lob = (s: Scene, x: number, wait = 60) => { const id = s.dummy(x, 700); once(s, wait); s.sim.zx[at(s, id)] = 1e5; return id; };
  it('Family Size: every pool is bigger', () => {
    const pool = (rung: number) => { const s = armed('molotov', rung); lob(s, 1050); return zones(s, 'oil').map((z) => z.r); };
    expect([pool(1), pool(2), pool(10)]).toEqual([[ZONES.oil.radius], [FAMILY.r], [ZONES.oil.radius]]);
  });
  it('Quarterback: gets much further', () => {
    const hurt = (rung: number) => { const s = armed('molotov', rung), id = s.dummy(900 + LONG.range - 30, 700); s.run(1); once(s, 90); return lost(s, id) > 0; };
    expect([hurt(1), hurt(10)]).toEqual([false, true]);
  });
  it('Tar Pit: every second bottle is tar, which holds them and does not burn', () => {
    const s = armed('molotov', 3);
    lob(s, 1000);
    expect([zones(s, 'oil').length, zones(s, 'tar').length]).toEqual([1, 0]);
    lob(s, 1300);
    expect([zones(s, 'oil').length, zones(s, 'tar').length, s.forms(BREW.tar).length]).toEqual([1, 1, 1]);
    const id = s.dummy(1300, 760); s.run(1);
    expect(s.sim.zslow[at(s, id)]).toBeCloseTo(ZONES.tar.slow, 2);
    expect(modes(s, TAR).map(Boolean)).toEqual([false, true]);
  });
  it('Headache: the one closest to the bottle takes more', () => {
    const hurt = (rung: number) => { const s = armed('molotov', rung), id = s.dummy(1100, 700); once(s, 40); return { by: lost(s, id), heads: s.forms(BREW.head).length }; };
    const plain = hurt(2), hard = hurt(18 + 1);
    expect([plain.heads, hard.heads]).toEqual([0, 1]);
    expect(hard.by).toBeGreaterThan(plain.by * (1 + HEAD.damage / 2));
  });
  for (const rung of WAYS) it(`IV, way ${formsIn(rung)}: the third bottle is a crate, six bursts in a row`, () => {
    const s = armed('molotov', rung);
    lob(s, 1050); lob(s, 1050);
    expect(s.forms(BREW.crate).length).toBe(0);
    lob(s, 1050, 110);
    const bursts = s.forms(BREW.crate);
    expect(bursts.map((e) => e.n)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(bursts.at(-1)!.x - bursts[0]!.x).toBeCloseTo((LAST.bottles - 1) * LAST.apart, -1);
    expect(modes(s, CRATE).map(Boolean)).toEqual([false, false, true]);
  });
});

describe('Dragon cannon', () => {
  it('Big Mouth: a shot hits wider', () => {
    const wide = (rung: number) => { const s = armed('dragon', rung), id = s.dummy(1000, 731); once(s, 20); return lost(s, id) > 20; };
    expect([wide(1), wide(2), wide(10)]).toEqual([false, true, false]);
  });
  it('Heartburn: only the first one it meets is hit harder', () => {
    const s = armed('dragon', 10), first = s.dummy(980, 700), second = s.dummy(1060, 700);
    s.sim.zburn.fill(0); once(s, 14);
    const more = lost(s, first) / lost(s, second);
    expect(more).toBeGreaterThan(HEARTBURN.damage * 0.85);
    expect(s.forms(DRAGON.heart).length).toBe(1);
  });
  it('Hoard: every third kill gives a shot back, but no more than fit in', () => {
    const s = armed('dragon', 3), ids = Array.from({ length: HOARD.every * 2 }, () => s.dummy(1100, 1000));
    s.p.ammo[0] = 5;
    ids.slice(0, HOARD.every - 1).forEach((id) => kill(s, id));
    expect(s.p.ammo[0]).toBe(5);
    kill(s, ids[HOARD.every - 1]!);
    expect([s.p.ammo[0], s.forms(DRAGON.coin).length]).toEqual([6, 1]);
    s.p.ammo[0] = 12;
    ids.slice(HOARD.every).forEach((id) => kill(s, id));
    expect(s.p.ammo[0]).toBe(12);
  });
  it('Cold Feet: whoever is near a hit runs away, a boss does not', () => {
    const s = armed('dragon', 19), hit = s.dummy(1000, 700), near = s.dummy(1010, 755), far = s.dummy(1000, 900), boss = s.dummy(1080, 700, 1e6, Z_BOSS);
    once(s, 14);
    expect([hit, near, far, boss].map((id) => s.sim.zfear[at(s, id)]! > 0)).toEqual([true, true, false, false]);
  });
  for (const rung of WAYS) it(`IV, way ${formsIn(rung)}: every sixth shot winds from one to the next`, () => {
    const s = armed('dragon', rung), way = [[1000, 700], [1130, 790], [1010, 900]].map(([x, y]) => s.dummy(x!, y!));
    s.sim.zfear.fill(0);
    for (let n = 1; n < WYRM.every; n++) { s.p.face = Math.PI; s.p.weaponCd[0] = 0; s.p.ammo[0] = 9; s.sim.step([{ mx: 0, my: 0, ax: -1, ay: 0, buttons: FIRE }]); }
    s.sim.bn = 0; s.run(20);
    const from = way.map((id) => lost(s, id));
    once(s, 125);
    way.forEach((id, n) => expect(lost(s, id) - from[n]!).toBeGreaterThan(20));
    expect([modes(s, ANCIENT).filter(Boolean).length, s.forms(DRAGON.ancient).length]).toEqual([1, 1]);
    expect(s.sim.zones.filter((z) => z.life > BURNING.out).length).toBeLessThanOrEqual(BURNING.patches);
  });
});

describe('Fire dash', () => {
  const key = useOf('firedash');
  it('II: the start is a small explosion', () => {
    const start = (tier: number) => { const s = able('firedash', tier), id = s.dummy(850, 700); s.run(1, key); return lost(s, id); };
    expect([start(1), start(2) > 0]).toEqual([0, true]);
  });
  it('III: the feet go on burning, and a loop burns whoever is inside', () => {
    const round = (tier: number) => {
      const s = able('firedash', tier), id = s.dummy(990, 735), before = zones(s, 'trail').length;
      walk(s, 1, 1, 0, key); walk(s, 16, 1, 0); walk(s, 34, -0.6, 0.8); walk(s, 45, -0.74, -0.67);
      return { loop: s.forms(DASH.loop).length, burnt: burns(s, id), before };
    };
    expect(round(3)).toEqual({ loop: 1, burnt: true, before: 0 });
    expect(round(2).loop).toBe(0);
  });
  it('III: there and back again is no loop', () => {
    const s = able('firedash', 3);
    walk(s, 1, 1, 0, key); walk(s, 16, 1, 0); walk(s, 70, -1, 0);
    expect(s.forms(DASH.loop).length).toBe(0);
  });
  it('IV: the smoke slows down and swallows acid', () => {
    const s = able('firedash', 4);
    walk(s, 1, 1, 0, key); walk(s, 25, 1, 0);
    const [z] = zones(s, 'smoke');
    s.sim.shots.push({ id: 1, x: z!.x, y: z!.y, px: z!.x, py: z!.y, vx: 1, vy: 0, life: 2, damage: 5 }, { id: 2, x: 300, y: 300, px: 300, py: 300, vx: 1, vy: 0, life: 2, damage: 5 });
    const id = s.dummy(z!.x, z!.y);
    s.run(1);
    expect(s.sim.shots.map((e) => e.id)).toEqual([2]);
    s.run(1);
    expect(s.sim.zslow[at(s, id)]).toBeGreaterThan(0.3);
  });
  it('V: it can be bent, and the trail goes off from start to end', () => {
    const bent = (tier: number) => { const s = able('firedash', tier); walk(s, 1, 1, 0, key); walk(s, 20, 0, 1); return s; };
    expect(Math.abs(Math.sin(bent(4).p.dashA))).toBeCloseTo(1, 1); // over by then, it follows the feet again
    const s = able('firedash', 5), straight = able('firedash', 5);
    walk(straight, 1, 1, 0, key); walk(straight, 12, 1, 0);
    walk(s, 1, 1, 0, key); walk(s, 12, 0, 1);
    expect(straight.p.y).toBeCloseTo(700, 0);
    expect(s.p.y).toBeGreaterThan(760);
    straight.run(60);
    const rows = straight.forms(DASH.blast);
    expect(rows.length).toBeGreaterThan(4);
    expect(rows.map((e) => e.n)).toEqual(rows.map((_, n) => n));
    for (let n = 1; n < rows.length; n++) expect(rows[n]!.x).toBeGreaterThan(rows[n - 1]!.x);
  });
  it('V: a client bends it in the same way', () => {
    const real = able('firedash', 5), copy = able('firedash', 5);
    copy.sim.replica = true;
    for (const s of [real, copy]) { walk(s, 1, 1, 0, key); walk(s, 40, 0, 1); }
    expect([copy.p.x, copy.p.y, copy.p.after[0]]).toEqual([real.p.x, real.p.y, real.p.after[0]]);
    expect(copy.sim.zones.length).toBe(0);
  });
});

describe('Inferno', () => {
  const key = useOf('inferno');
  it('II: it gets bigger for everybody who burns already', () => {
    const size = (n: number) => { const s = able('inferno', 2); for (let k = 0; k < n; k++) s.sim.zburn[at(s, s.dummy(1000 + k * 5, 700))] = 9; s.run(1, key); return zones(s, 'nova')[0]!.life; };
    expect([(size(4) - size(0)) / size(0) > 0.15, size(10)]).toEqual([true, expect.closeTo(size(14), 5)]);
  });
  it('III: the ring comes back and pulls them along, a dozen at a time', () => {
    const pulled = (tier: number) => { const s = able('inferno', tier), id = s.dummy(1080, 700); s.run(1, key); s.run(80); return place(s, id).x; };
    expect(pulled(3)).toBeLessThan(pulled(2) - 25);
    const s = able('inferno', 3);
    s.run(1, key); s.run(80);
    expect(s.forms(SUN.back).length).toBe(1);
  });
  it('IV: whoever dies in it stands there as ash, in the way of others but not of players', () => {
    const s = able('inferno', 4), ids = Array.from({ length: 9 }, (_, n) => s.dummy(960 + n * 30, 640));
    s.run(1, key); s.run(20);
    for (const id of ids) kill(s, id);
    const ash = s.sim.units.filter((u) => u.kind === 'ash');
    expect(ash.length).toBe(6);
    const u = ash.at(-1)!;
    u.x = 930; u.y = 700;
    walk(s, 30, 1, 0);
    expect(s.p.x).toBeGreaterThan(970);
    const z = s.dummy(u.x + 5, u.y);
    s.run(2);
    expect(Math.hypot(place(s, z).x - u.x, place(s, z).y - u.y)).toBeGreaterThan(18);
    s.run(200);
    expect(s.sim.units.length).toBe(0);
  });
  it('V: the sun follows its owner for five seconds and burns whoever burns', () => {
    const s = able('inferno', 5), id = s.dummy(1150, 700);
    s.run(1, key); s.run(60);
    walk(s, 30, 0, 1);
    expect(Math.hypot(zones(s, 'sun')[0]!.x - s.p.x, zones(s, 'sun')[0]!.y - s.p.y)).toBeLessThan(5);
    s.sim.zburn[at(s, id)] = 0; s.events.length = 0; s.run(30);
    expect(s.forms(SUN.ray).length).toBe(0);
    s.sim.zburn[at(s, id)] = 5; s.run(60);
    expect(s.forms(SUN.ray).length).toBe(4);
    s.run(200);
    expect(zones(s, 'sun')).toEqual([]);
  });
  it('V: a ray keeps nobody burning', () => {
    const s = able('inferno', 5), id = s.dummy(1150, 700);
    addZone(s.sim, s.p, 'sun', 900, 700, 1);
    s.sim.zburn[at(s, id)] = 1; s.run(90);
    expect(burns(s, id)).toBe(false);
  });
});

const ALL: readonly [WeaponId | AbilityId, number][] = [...(['flamer', 'torch', 'flaregun', 'sprayer', 'molotov', 'dragon'] as const).flatMap((id) => WAYS.map((rung) => [id, rung] as [WeaponId, number])), ['firedash', 5], ['inferno', 5]];
const give = ([id, tier]: (typeof ALL)[number]) => (id === 'firedash' || id === 'inferno' ? { ability: [id, tier] as [AbilityId, number] } : { weapon: [id as WeaponId, tier] as [WeaponId, number] });
const button = (id: string) => (id === 'firedash' || id === 'inferno' ? useOf(id) : FIRE);

describe('Online, saved and in the arena', () => {
  it('on a client nothing hurts, burns or lies on the ground', () => {
    // One of the two ways that have everything between them
    for (const one of ALL.filter(([, rung]) => tierIn(rung) > 4 || rung === 4 || rung === 28)) {
      const s = scene('pyro', give(one)), ids = [960, 1000, 1100].map((x) => s.dummy(x, 700));
      s.run(1); s.sim.replica = true;
      for (let n = 0; n < 4; n++) { s.p.abilityCd = [0, 0]; s.run(150, button(one[0])); s.run(70); }
      expect([one[0], ids.map((id) => lost(s, id)), s.sim.zones.length, s.sim.units.length]).toEqual([one[0], [0, 0, 0], 0, 0]);
      expect(s.sim.zburn.some((t) => t > 0)).toBe(false);
    }
  });
  it('a client sees who is wet, and everything that lies on the ground', () => {
    const s = armed('sprayer', 2), wet = s.dummy(960, 700), dry = s.dummy(960, 900);
    s.run(30, FIRE);
    addZone(s.sim, s.p, 'flarelight', 1000, 700, 1);
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 4000, t: 0, b: 4000 }, bots: new Set(), events: [], own: new Set([0]) }));
    expect([snap.wet.has(wet), snap.wet.has(dry), snap.zones.map((z) => z.kind)]).toEqual([true, false, ['flarelight']]);
  });
  it('a saved run goes on in the same way', () => {
    const s = armed('molotov', 4);
    s.dummy(1100, 700);
    s.run(200, FIRE);
    s.sim.events = [];
    const copy = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))));
    expect([copy.zones, copy.players[0]!.beat]).toEqual([s.sim.zones, s.p.beat]);
    expect(copy.zwet[0]).toBe(s.sim.zwet[0]);
  });
  it('against another player everything works, and nobody falls at once', () => {
    for (const one of ALL) {
      const { sim, o, step } = duel(give(one));
      for (let n = 0; n < 60; n++) { step(4, button(one[0])); step(1); }
      expect([one[0], o.hp < 3000, o.hp > 0], one[0]).toEqual([one[0], true, true]);
      expect(sim.zones.length).toBeLessThanOrEqual(BURNING.patches + 12);
    }
  });
  it('spitters and bosses are no exception', () => {
    const s = able('inferno', 5), ids = [s.dummy(1000, 700, 1e6, Z_SPITTER), s.dummy(1080, 700, 1e6, Z_BOSS)];
    s.run(1, key5); s.run(200);
    for (const id of ids) expect(lost(s, id)).toBeGreaterThan(0);
  });
});
const key5 = useOf('inferno');
