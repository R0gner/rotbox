import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { UNITS, Z_BLOATER, Z_BRUTE, Z_RUNNER, Z_SPITTER, Z_WALKER, unit, type UnitKind, type WeaponId } from '../../../src/sim/content';
import { BEARERS, EYE, HEXED, HYDRA, JOINED, LICH, MANY, NOTE, NOTES, OPENS, RAISED, SKULL, STORM, STRAY, UNDERTOW, WAND, WATCH, again, climbing, limbs, shoulders, waiting } from '../../../src/sim/levels/undead';
import { loadSim, saveSim } from '../../../src/sim/save';
import { addUnit } from '../../../src/sim/units';
import { checkLevels } from './check';
import { FIRE, scene, useOf, type Scene } from './scene';

/** The second half of the package comes on its own */
checkLevels('undead', ['claws', 'scythe', 'wraith', 'bats', 'bloodnova']);

const armed = (id: WeaponId, tier: number) => scene('necromancer', { weapon: [id, tier] });
/** How many bullets of a mode there are */
const flying = (s: Scene, mode: number) => { let n = 0; for (let i = 0; i < s.sim.bn; i++) if (s.sim.bmode[i] === mode) n++; return n; };
const modes = (s: Scene) => s.events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []));
const kill = (s: Scene, id: number) => { for (let i = 0; i < s.sim.zn; i++) if (s.sim.zid[i] === id) { s.sim.hurtZombie(i, 1e9, 1, 0, 0, false, false, 0); return; } };
/** What clients get to see */
const snapshot = (s: Scene) => decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: [], own: new Set([0]) }));

describe('Raise Dead', () => {
  const army = (tier: number) => scene('necromancer', { ability: ['raise', tier] });
  const rise = (s: Scene, kind: UnitKind, x: number, y: number) => { const u = addUnit(s.sim, s.p, kind, x, y, 1)!; u.life = 30; u.state = s.p.abilities[1].tier; return u; };
  /** What a zombie right next to it does to it in a second */
  const bitten = (s: Scene, u: { x: number; y: number; hp: number }) => {
    s.dummy(u.x + 24, u.y);
    const i = s.sim.zn - 1, before = u.hp;
    s.sim.zstun[i] = 0;
    s.run(60);
    return before - u.hp;
  };
  it('II: whoever stands close helps to carry', () => {
    const alone = army(2), a = rise(alone, 'risenBrute', 1100, 700), s = army(2), b = rise(s, 'risenBrute', 1100, 700);
    rise(s, 'risenBrute', 1100, 700 + BEARERS.near - 30);
    a.cd = b.cd = 1e9;
    for (const u of s.sim.units) u.cd = 1e9;
    expect(shoulders(s.sim.units, b)).toHaveLength(1);
    expect(bitten(s, b)).toBeLessThan(bitten(alone, a));
  });
  it('III: runners leap, brutes charge, and only from III on', () => {
    for (const [kind, form] of [['risenRunner', RAISED.leap], ['risenBrute', RAISED.charge]] as const) for (const tier of [2, 3]) {
      const s = army(tier), u = rise(s, kind, 1000, 700), id = s.dummy(1160, 700);
      s.run(60);
      expect(s.forms(form).length > 0, `${kind} ${tier}`).toBe(tier === 3);
      if (tier === 3) { expect(s.hp(id)).toBeLessThan(1e6); expect(u.x).toBeGreaterThan(1060); }
    }
  });
  it('III: the bolt of a spitter leaves a pool, and there are never too many', () => {
    const s = army(3);
    for (let n = 0; n < 5; n++) rise(s, 'risenSpitter', 1000, 640 + n * 30);
    s.dummy(1200, 700);
    let most = 0;
    for (let n = 0; n < 300; n++) { s.run(1); most = Math.max(most, s.sim.zones.filter((z) => z.kind === 'bile').length); }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThanOrEqual(6);
  });
  it('IV: whoever falls gets up once more, a bloater bursts both times', () => {
    const s = army(4), u = rise(s, 'risenBloater', 1000, 700);
    u.hp = 0;
    s.run(1);
    expect(s.sim.units).toContain(u);
    expect([again(u), u.hp / u.max > 0.45, climbing(u) > 0.9]).toEqual([true, true, true]);
    s.run(60);
    expect(climbing(u)).toBe(0);
    u.hp = 0;
    s.run(1);
    expect(s.sim.units).not.toContain(u);
    expect(s.events.filter((e) => e.t === 'explosion')).toHaveLength(2);
    expect(s.forms(RAISED.again)).toHaveLength(1);
  });
  it('III: nobody gets up again yet', () => {
    const s = army(3), u = rise(s, 'risenWalker', 1000, 700);
    u.hp = 0;
    s.run(1);
    expect(s.sim.units).toEqual([]);
  });
  it('V: six become a hydra when the key is pressed again', () => {
    const s = army(5), kinds: UnitKind[] = ['risenWalker', 'risenRunner', 'risenBrute', 'risenSpitter', 'risenWalker', 'risenWalker'];
    s.p.abilityCd[1] = 9;
    for (const [n, kind] of kinds.slice(1).entries()) rise(s, kind, 1000 + n * 20, 700);
    s.run(1);
    s.run(1, useOf('raise'));
    expect(s.forms(RAISED.merge)).toHaveLength(0);
    rise(s, kinds[0]!, 1000, 740);
    expect(limbs(s.sim, s.p)).toHaveLength(HYDRA.heads);
    s.run(1);
    s.run(1, useOf('raise'));
    expect(s.sim.units.map((u) => u.kind)).toEqual(['hydra']);
    expect(s.p.abilityCd[1]).toBeGreaterThan(8);
    const near = [0, 1, 2].map((n) => s.dummy(s.sim.units[0]!.x + 45, s.sim.units[0]!.y - 40 + n * 40));
    s.run(90);
    expect(s.forms(RAISED.heads).length).toBeGreaterThan(0);
    for (const id of near) expect(s.hp(id)).toBeLessThan(1e6);
    // One at a time, and it stays down for good
    for (let n = 0; n < 6; n++) rise(s, 'risenWalker', 900 + n * 20, 760);
    expect(limbs(s.sim, s.p)).toEqual([]);
    const [hydra] = s.sim.units;
    hydra!.hp = 0;
    s.run(1);
    expect(s.sim.units).not.toContain(hydra);
  });
  it('V: raising the next ones goes first', () => {
    const s = army(5);
    for (let n = 0; n < 6; n++) rise(s, 'risenWalker', 1000 + n * 20, 700);
    kill(s, s.dummy(940, 700, 10));
    s.p.abilityCd[1] = 0;
    expect(limbs(s.sim, s.p)).toEqual([]);
    s.run(1);
    s.run(1, useOf('raise'));
    expect(s.sim.units).toHaveLength(7);
  });
  it('saves and clients know the second life and the climbing', () => {
    const s = army(4), u = rise(s, 'risenWalker', 1000, 700);
    u.hp = 0;
    s.run(5);
    const [there] = snapshot(s).units, [loaded] = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!.units;
    for (const other of [there!, loaded!]) expect([again(other), climbing(other)]).toEqual([true, climbing(u)]);
  });
  it('there is only ever one hydra, and it counts as one of the raised', () => {
    expect(unit('hydra').limit).toBe(1);
    expect(UNITS.hydra.source).toBe('raise');
  });
});

describe('The bone wand', () => {
  it('II: a bolt grows with every one of the own dead it passes, three at most', () => {
    const dealt = (dead: number) => {
      const s = armed('wand', 2), id = s.dummy(1220, 700);
      for (let n = 0; n < dead; n++) { const u = addUnit(s.sim, s.p, 'risenWalker', 960 + n * 60, 705, 1)!; u.life = 30; u.cd = 1e9; u.state = 1 | (14 << 3); }
      s.run(1, FIRE); s.run(50);
      return { hurt: 1e6 - s.hp(id), heard: s.forms(WAND.whisper).length };
    };
    const [none, two, four] = [dealt(0), dealt(2), dealt(4)];
    expect([none.heard, two.heard, four.heard]).toEqual([0, 2, 3]);
    expect(two.hurt / none.hurt).toBeCloseTo(1.6, 1);
    expect(four.hurt / none.hurt).toBeCloseTo(1.9, 1);
  });
  it('II: whoever has just fallen counts as well', () => {
    const s = armed('wand', 2);
    kill(s, s.dummy(1000, 700, 10));
    s.dummy(1200, 700);
    s.run(1, FIRE); s.run(40);
    expect(s.forms(WAND.whisper)).toHaveLength(1);
  });
  it('III: every sixth bolt hexes, and three deaths nearby strike the hexed one', () => {
    const s = armed('wand', 3), id = s.dummy(1050, 700);
    while (modes(s).length < 6 && s.sim.tick < 2000) s.run(1, FIRE);
    expect(modes(s)).toEqual([0, 0, 0, 0, 0, HEXED]);
    s.run(40);
    expect(s.forms(WAND.hex)).toHaveLength(1);
    kill(s, s.dummy(1050 + 400, 700, 10));
    let before = s.hp(id);
    for (let n = 0; n < 4; n++) {
      kill(s, s.dummy(1060, 760, 10));
      const now = s.hp(id);
      expect(now < before, `death ${n + 1}`).toBe(n < 3);
      before = now;
    }
  });
  it('IV: every bolt leaves a note, and the sixth plays them one after the other', () => {
    const s = armed('wand', 4), id = s.dummy(1100, 700);
    let most = 0;
    for (; modes(s).length < 6 && s.sim.tick < 2000;) { s.run(1, FIRE); most = Math.max(most, s.sim.zones.filter((z) => z.kind === 'note').length); }
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(NOTES.most);
    const before = s.hp(id);
    s.run(80);
    const played = [0, 1, 2, 3, 4].flatMap((k) => s.forms(WAND.note + k));
    expect(played.length).toBeGreaterThan(2);
    expect(new Set(played.map((e) => e.kind)).size).toBe(played.length);
    expect(s.hp(id)).toBeLessThan(before);
    expect(flying(s, NOTE)).toBe(0);
  });
  it('IV: a note is only there for seven seconds', () => {
    const s = armed('wand', 4);
    s.run(1, FIRE); s.run(80);
    expect(s.sim.zones.filter((z) => z.kind === 'note')).toHaveLength(1);
    s.run(60 * 7);
    expect(s.sim.zones).toEqual([]);
  });
});

describe('The skull staff', () => {
  it('II: whoever is passed is bitten a second time', () => {
    const s = armed('skullstaff', 2), id = s.dummy(1000, 700);
    s.run(1, FIRE); s.run(60);
    expect(s.forms(SKULL.bite)).toHaveLength(1);
    expect(s.events.filter((e) => e.t === 'hit').length).toBeGreaterThanOrEqual(2);
    expect(s.hp(id)).toBeLessThan(1e6);
  });
  it('III: the skulls of the killed fly along, three at most', () => {
    const s = armed('skullstaff', 3);
    for (let n = 0; n < 7; n++) s.dummy(960 + n * 28, 700, 1);
    let most = 0;
    s.run(1, FIRE);
    for (let n = 0; n < 60; n++) { s.run(1); most = Math.max(most, flying(s, JOINED)); }
    const joined = s.forms(SKULL.join).length;
    expect(joined).toBeGreaterThan(0);
    expect(joined).toBeLessThanOrEqual(3);
    expect(most).toBeLessThanOrEqual(3);
  });
  it('IV: skulls come home and keep watch, the next shot sends them all', () => {
    const s = armed('skullstaff', 4);
    s.run(1, FIRE); s.run(120);
    expect(s.p.beat[0]).toBe(1);
    expect(s.forms(SKULL.home)).toHaveLength(1);
    const id = s.dummy(900 + LICH.reach - 30, 700);
    s.run(LICH.ticks + 5);
    expect(s.forms(SKULL.snap).length).toBeGreaterThan(0);
    expect(s.hp(id)).toBeLessThan(1e6);
    s.p.beat[0] = LICH.most;
    s.p.weaponCd[0] = 0;
    s.run(1, FIRE);
    expect(modes(s).at(-1)).toBe(MANY);
    expect(flying(s, WATCH)).toBe(LICH.most);
    // Those who were sent do not come back
    s.run(150);
    expect(s.p.beat[0]).toBeLessThanOrEqual(1);
  });
});

describe('The soul storm', () => {
  it('II: souls that find nobody come back, and leave when somebody is close', () => {
    const s = armed('soulstorm', 2);
    s.run(1, FIRE); s.run(120);
    const home = waiting(s.p.beat[0]);
    expect(home).toBeGreaterThan(0);
    expect(home).toBeLessThanOrEqual(UNDERTOW.most);
    const id = s.dummy(1050, 700);
    s.run(UNDERTOW.ticks * UNDERTOW.most + 60);
    expect(waiting(s.p.beat[0])).toBe(0);
    expect(s.forms(STORM.loose)).toHaveLength(home);
    expect(s.hp(id)).toBeLessThan(1e6);
  });
  it('III: four in the same body make it scream, which stuns the others', () => {
    const s = armed('soulstorm', 3);
    s.dummy(1000, 700);
    const other = s.dummy(1060, 760), i = s.sim.zn - 1;
    s.sim.zstun[i] = 0;
    let stunned = false;
    for (let n = 0; n < 200 && !stunned; n++) { s.run(1, FIRE); stunned = s.forms(STORM.scream).length > 0 && s.sim.zstun[i]! > 0; }
    expect(stunned).toBe(true);
    expect(s.hp(other)).toBeLessThan(1e6);
  });
  it('IV: every fifth shot in a row opens the eye, which pulls and spits', () => {
    const s = armed('soulstorm', 4);
    while (modes(s).length < 5 && s.sim.tick < 2000) s.run(1, FIRE);
    expect(modes(s)).toEqual([0, 0, 0, 0, OPENS]);
    expect(flying(s, EYE)).toBe(1);
    let spat = 0;
    for (let n = 0; n < 60; n++) { s.run(1); spat = Math.max(spat, flying(s, STRAY)); }
    expect(spat).toBeGreaterThan(1);
    s.run(200);
    expect(flying(s, EYE)).toBe(0);
  });
  it('IV: a pause starts the row again', () => {
    const s = armed('soulstorm', 4);
    while (modes(s).length < 4 && s.sim.tick < 2000) s.run(1, FIRE);
    s.run(90);
    while (modes(s).length < 5 && s.sim.tick < 2000) s.run(1, FIRE);
    expect(modes(s).at(-1)).toBe(0);
  });
});

describe('Magic of the undead everywhere', () => {
  it('does nothing special at level I', () => {
    for (const id of ['wand', 'skullstaff', 'soulstorm'] as const) {
      const s = armed(id, 1);
      s.dummy(1000, 700); s.dummy(1030, 700, 1);
      s.run(60 * 6, FIRE);
      expect(new Set(modes(s)), id).toEqual(new Set([0]));
      expect(s.events.some((e) => e.t === 'form'), id).toBe(false);
    }
  });
  it('a client that only guesses changes nobody', () => {
    for (const [id, tier] of [['wand', 4], ['skullstaff', 4], ['soulstorm', 4]] as const) {
      const s = armed(id, tier), z = s.dummy(1000, 700);
      s.sim.replica = true;
      for (let n = 0; n < 240; n++) { s.sim.predict(0, { mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }, false); s.sim.stepReplica(new Set()); }
      expect([s.hp(z), s.sim.zones.length, s.sim.units.length], id).toEqual([1e6, 0, 0]);
    }
  });
  it('the same seed gives the same fight', () => {
    const play = () => {
      const s = armed('soulstorm', 4);
      s.p.weapons[1] = { id: 'wand', tier: 4 };
      s.p.abilities[1] = { id: 'raise', tier: 5 };
      for (const [n, type] of [Z_WALKER, Z_RUNNER, Z_BRUTE, Z_SPITTER, Z_BLOATER, Z_WALKER, Z_RUNNER].entries()) s.dummy(980 + n * 15, 690 + n * 9, 30, type);
      for (let n = 0; n < 8; n++) { s.run(50, FIRE); s.run(1, useOf('raise')); }
      return JSON.stringify(saveSim(s.sim));
    };
    expect(play()).toBe(play());
  });
});
