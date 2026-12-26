import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { FIRE as BURNING, ZONES, Z_BOSS, Z_SPITTER, type AbilityId, type WeaponId, type ZoneDef, type ZoneKind } from '../../../src/sim/content';
import { ANCIENT, BIRD, BLUE, BREW, DASH, DRAGON, EATER, FLAMER, FLARE, JET, LAST, SUN, TORCH, WALL, plumes, pressure } from '../../../src/sim/levels/fire';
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
  if (give.weapon) p.weapons[0] = { id: give.weapon[0], tier: give.weapon[1] };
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
    expect(dps(['napalm', 'fire', 'trail', 'pitch', 'embers', 'oil', 'burntar'])).toBeCloseTo(dps(['napalm']), 1);
  });
  it('so many patches of one player lie on the ground at most, and one on the same spot only feeds the other', () => {
    const s = armed('torch', 1);
    for (let n = 0; n < 60; n++) addZone(s.sim, s.p, 'trail', 100 + n * 40, 300, 1);
    const all = zones(s, 'trail');
    expect([all.length, all[0]!.x]).toEqual([BURNING.patches, 100 + (60 - BURNING.patches) * 40]);
    all.at(-1)!.life = 0.1;
    expect(addZone(s.sim, s.p, 'trail', all.at(-1)!.x + 5, 300, 1)).toBe(all.at(-1));
    expect([zones(s, 'trail').length, all.at(-1)!.life]).toEqual([BURNING.patches, ZONES.trail.life]);
  });
});

describe('Flamethrower', () => {
  it('II: whoever dies burning lights whoever stands around', () => {
    const around = (tier: number, burning: boolean) => {
      const s = armed('flamer', tier), one = s.dummy(1100, 700), next = s.dummy(1150, 700);
      s.run(1);
      if (burning) s.sim.zburn[at(s, one)] = 1;
      kill(s, one);
      return [burns(s, next), s.forms(FLAMER.flare).length];
    };
    expect([around(1, true), around(2, true), around(2, false)]).toEqual([[false, 0], [true, 1], [false, 0]]);
  });
  it('II: those who burn to death do so as well, and not all of them at once', () => {
    const s = armed('flamer', 2);
    for (let n = 0; n < 3; n++) s.sim.zburn[at(s, s.dummy(1070 + n * 30, 700, 1))] = 3;
    const next = s.dummy(1100, 735);
    s.sim.zbdps.fill(50);
    s.run(8);
    expect([burns(s, next), s.forms(FLAMER.flare).length]).toEqual([true, 1]);
  });
  it('III: a second on the same one turns it blue, hotter and longer, and it cools down again', () => {
    const modes = (s: Scene) => s.events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []));
    const s = armed('flamer', 3), far = s.dummy(900 + 228, 700);
    s.dummy(960, 700);
    s.run(50, FIRE);
    expect([new Set(modes(s)), lost(s, far)]).toEqual([new Set([0]), 0]);
    s.run(60, FIRE);
    expect(modes(s).at(-1)).toBe(BLUE);
    expect(lost(s, far)).toBeGreaterThan(0);
    s.run(60); s.events.length = 0; s.run(4, FIRE);
    expect(modes(s)[0]).toBe(0);
  });
  it('IV: a tank emptied without a pause ends with a wall of fire, one with a pause does not', () => {
    const walls = (pause: number) => { const s = armed('flamer', 4); s.run(130, FIRE); s.run(pause); s.run(240, FIRE); return s; };
    expect(walls(40).forms(FLAMER.wall).length).toBe(0);
    const s = walls(0);
    expect(s.forms(FLAMER.wall).length).toBe(1);
  });
  it('IV: the wall is wide, walks 250 ahead and goes through everybody', () => {
    const s = armed('flamer', 4), near = s.dummy(1000, 700), side = s.dummy(1050, 770), end = s.dummy(1130, 640), beyond = s.dummy(1220, 700);
    s.sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons: 0 }]);
    s.p.ammo[0] = 100; s.run(272, FIRE); s.p.weaponCd[0] = 9;
    const before = [side, end].map((id) => lost(s, id));
    s.run(70);
    expect(s.sim.bmode.includes(WALL)).toBe(true);
    [side, end].forEach((id, n) => expect(lost(s, id)).toBeGreaterThan(before[n]!));
    expect([lost(s, near) > 0, lost(s, beyond)]).toEqual([true, 0]);
  });
});

describe('Torch', () => {
  it('II: drops fall while its owner walks, not while they stand', () => {
    const s = armed('torch', 2);
    s.run(120);
    expect(zones(s, 'pitch').length).toBe(0);
    walk(s, 60, 0, 1);
    expect(zones(s, 'pitch').length).toBeGreaterThanOrEqual(2);
  });
  it('III: every fifth swing breathes fire, further than the torch reaches', () => {
    const s = armed('torch', 3), id = s.dummy(1025, 700), hurt: boolean[] = [];
    for (let n = 0; n < 10; n++) { const from = lost(s, id); once(s); hurt.push(lost(s, id) - from > 5); s.sim.zburn.fill(0); }
    expect(hurt).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => n % 5 === 0));
    expect(s.events.filter((e) => e.t === 'swing' && e.mode === EATER).length).toBe(2);
  });
  it('IV: five that die burning within four seconds call the bird, which flies around once', () => {
    const birds = (gap: number) => {
      const s = armed('torch', 4), ring = [0, 1, 2, 3].map((n) => s.dummy(900 + Math.cos(n * 1.57) * BIRD.r, 700 + Math.sin(n * 1.57) * BIRD.r));
      for (let n = 0; n < BIRD.kills; n++) { const id = s.dummy(1300, 700); s.sim.zburn[at(s, id)] = 1; kill(s, id); s.run(gap); }
      s.run(100);
      return [s.forms(TORCH.bird).length, ring.filter((id) => lost(s, id) > 0).length];
    };
    expect([birds(20), birds(70)]).toEqual([[1, 4], [0, 0]]);
    const s = armed('torch', 4), id = s.dummy(1300, 700);
    s.sim.zburn[at(s, id)] = 1; kill(s, id); s.run(1);
    expect(plumes(s.p.beat[0])).toBe(1);
  });
});

describe('Flare gun', () => {
  const target = (tier: number, x = 1100) => { const s = armed('flaregun', tier); return { s, id: s.dummy(x, 700) }; };
  it('II: they go for the flare for a moment', () => {
    const goes = (tier: number) => {
      const { s } = target(tier), other = s.dummy(1200, 900);
      s.sim.zstun[at(s, other)] = 0; s.sim.zspd[at(s, other)] = 100;
      once(s, 30);
      const from = place(s, other); s.run(40); const to = place(s, other);
      return Math.hypot(to.x - 1100, to.y - 700) < Math.hypot(from.x - 1100, from.y - 700) && Math.atan2(to.y - from.y, to.x - from.x);
    };
    const straight = Math.atan2(-200, -100);
    expect(goes(2)).toBeCloseTo(straight, 0);
    const { s } = target(2); once(s, 30);
    expect([s.sim.units.filter((u) => u.kind === 'flare').length, s.forms(FLARE.signal).length]).toEqual([1, 1]);
    s.run(100);
    expect(s.sim.units.length).toBe(0);
  });
  it('III: whoever stands in its light takes 15 % more, from everything', () => {
    const { s, id } = target(3), out = s.dummy(1100, 1000);
    once(s, 30);
    const hit = (z: number) => { const from = lost(s, z); s.sim.zburn[at(s, z)] = 0; s.sim.hurtZombie(at(s, z), 100, 0, 0, 0, false, false, 0); return lost(s, z) - from; };
    expect(hit(id) / hit(out)).toBeCloseTo(1.15, 2);
  });
  it('IV: two flares close to each other call five shells, two far apart do not', () => {
    const { s } = target(4);
    once(s, 30);
    expect(s.forms(FLARE.call).length).toBe(0);
    once(s, 130);
    expect([s.forms(FLARE.call).length, s.forms(FLARE.shadow).length, s.forms(FLARE.impact).length]).toEqual([1, 5, 5]);
    once(s, 30);
    expect(s.forms(FLARE.call).length).toBe(1);
    const far = target(4);
    once(far.s, 30); far.s.sim.zx[at(far.s, far.id)] = 1000; once(far.s, 130);
    expect(far.s.forms(FLARE.call).length).toBe(0);
  });
});

describe('Sprayer', () => {
  it('II: whoever is wet burns twice as long, whoever lights them', () => {
    const seconds = (tier: number) => { const s = armed('sprayer', tier), id = s.dummy(960, 700); s.run(20, FIRE); s.run(20); s.sim.zburn[at(s, id)] = 0; addZone(s.sim, s.p, 'napalm', 960, 700, 1); s.run(8); return s.sim.zburn[at(s, id)]!; };
    expect(seconds(2) / seconds(1)).toBeCloseTo(2, 1);
  });
  it('III: a second of rest builds up pressure for a jet twice as far', () => {
    const reach = (rest: number) => { const s = armed('sprayer', 3), id = s.dummy(900 + 200, 700); s.run(rest); s.run(40, FIRE); s.run(20); return { hit: lost(s, id) > 0, jets: s.events.filter((e) => e.t === 'shot' && e.mode === JET).length }; };
    expect(reach(5)).toEqual({ hit: false, jets: 0 });
    const { hit, jets } = reach(70);
    expect([hit, jets > 8]).toEqual([true, true]);
    const s = armed('sprayer', 3); s.run(70);
    expect(pressure(s.p.beat[0])).toBe(1);
  });
  it('IV: three streams that turn towards somebody beside them', () => {
    const s = armed('sprayer', 4), id = s.dummy(960, 755);
    s.run(1, FIRE);
    expect(s.sim.bn).toBe(3);
    s.run(40, FIRE);
    expect(lost(s, id)).toBeGreaterThan(0);
  });
});

describe('Molotov', () => {
  /** A bottle that comes down there */
  const lob = (s: Scene, x: number, wait = 60) => { const id = s.dummy(x, 700); once(s, wait); s.sim.zx[at(s, id)] = 1e5; return id; };
  it('II: two pools that touch become a bigger one that burns longer', () => {
    const pools = (tier: number) => { const s = armed('molotov', tier); lob(s, 1050); lob(s, 1130); return zones(s, 'oil'); };
    expect(pools(1).length).toBe(2);
    const [one, ...others] = pools(2);
    expect(others).toEqual([]);
    expect(one!.r).toBeGreaterThan(ZONES.oil.radius);
    expect(one!.life).toBeGreaterThan(ZONES.oil.life);
  });
  it('III: fire, tar and spirits take turns, and tar that touches fire burns', () => {
    const s = armed('molotov', 3);
    lob(s, 1000);
    expect(zones(s, 'oil').length).toBe(1);
    lob(s, 1200);
    expect([zones(s, 'tar').length, s.forms(BREW.tar).length]).toEqual([1, 1]);
    const near = s.dummy(1200, 780), from = lost(s, near);
    lob(s, 1200);
    expect([s.forms(BREW.spirits).length, zones(s, 'tar').length, zones(s, 'burntar').length]).toEqual([1, 0, 1]);
    expect(lost(s, near)).toBeGreaterThan(from);
  });
  it('III: tar right into the fire burns as well, and does not put it out', () => {
    const s = armed('molotov', 3);
    lob(s, 1000); lob(s, 1000);
    expect([zones(s, 'oil').length, zones(s, 'tar').length, zones(s, 'burntar').length]).toEqual([1, 0, 1]);
  });
  it('III: tar slows down and does not hurt by itself', () => expect([(ZONES.tar as ZoneDef).slow > ZONES.oil.slow, ZONES.tar.damage]).toEqual([true, 0]));
  it('IV: the third bottle is a crate: six bursts in a row', () => {
    const s = armed('molotov', 4);
    s.p.beat[0] = 2;
    lob(s, 1050, 110);
    const bursts = s.forms(BREW.crate);
    expect(bursts.map((e) => e.n)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(bursts.at(-1)!.x - bursts[0]!.x).toBeCloseTo((LAST.bottles - 1) * LAST.gap, -1);
  });
});

describe('Dragon cannon', () => {
  it('II: a shot hits wider', () => {
    const wide = (tier: number) => { const s = armed('dragon', tier), id = s.dummy(1000, 731); once(s, 20); return lost(s, id) > 20; };
    expect([wide(1), wide(2)]).toEqual([false, true]);
  });
  it('III: whoever dies in the napalm gives a shot back', () => {
    const s = armed('dragon', 3), here = s.dummy(1100, 700), there = s.dummy(1100, 1000);
    addZone(s.sim, s.p, 'napalm', 1100, 700, 1);
    s.p.ammo[0] = 5;
    kill(s, there);
    expect(s.p.ammo[0]).toBe(5);
    kill(s, here);
    expect([s.p.ammo[0], s.forms(DRAGON.coin).length]).toEqual([6, 1]);
  });
  it('IV: every sixth shot winds from one to the next', () => {
    const s = armed('dragon', 4), way = [[1000, 700], [1130, 790], [1010, 900]].map(([x, y]) => s.dummy(x!, y!));
    s.p.beat[0] = 5;
    once(s, 125);
    for (const id of way) expect(lost(s, id)).toBeGreaterThan(20);
    expect([s.sim.bmode[0], s.p.beat[0], s.forms(DRAGON.ancient).length]).toEqual([ANCIENT, 0, 1]);
    expect(s.sim.zones.length).toBeLessThanOrEqual(BURNING.patches);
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

const ALL: readonly [WeaponId | AbilityId, number][] = [['flamer', 4], ['torch', 4], ['flaregun', 4], ['sprayer', 4], ['molotov', 4], ['dragon', 4], ['firedash', 5], ['inferno', 5]];
const give = ([id, tier]: (typeof ALL)[number]) => (id === 'firedash' || id === 'inferno' ? { ability: [id, tier] as [AbilityId, number] } : { weapon: [id as WeaponId, tier] as [WeaponId, number] });
const button = (id: string) => (id === 'firedash' || id === 'inferno' ? useOf(id) : FIRE);

describe('Online, saved and in the arena', () => {
  it('on a client nothing hurts, burns or lies on the ground', () => {
    for (const one of ALL) {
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
