import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { NO_OMEN, SHIFT, UNITS, Z_BLOATER, Z_BOSS, Z_BRUTE, Z_LOOTER, Z_RUNNER, Z_SPITTER, Z_WALKER, unit, type AbilityId, type UnitKind, type WeaponId } from '../../../src/sim/content';
import {
  BAT, BEARERS, BLOOD, CLAWS, CLOTS, CURSE, DREAD, EYE, FAR, FED, FORK, FUSED, GHOST, GRAVE_SHOT, HOOKED, HOUND, HYDRA, JOINED, LAST, LICH, MANY, MOON, NOTE, NOTES, OPENS, PLAYS, PROWL, RAISED, REAPER, ROOST, SCATTER, SHRED, SKULL, STORM, STRAY, THROWN, UNDERTOW, WAND, WARD, WATCH, WISP, WOUNDS,
  again, chosen, climbing, clots, dueSouls, inTide, limbs, moon, roosting, sheaf, shoulders, waiting,
} from '../../../src/sim/levels/undead';
import { loadSim, saveSim } from '../../../src/sim/save';
import { Sim, type Player } from '../../../src/sim/sim';
import { addUnit } from '../../../src/sim/units';
import { checkLevels } from './check';
import { FIRE, scene, useOf, type Scene } from './scene';

checkLevels('undead');

const armed = (id: WeaponId, tier: number) => scene('necromancer', { weapon: [id, tier] });
/** How many bullets of a mode there are */
const flying = (s: Scene, mode: number) => { let n = 0; for (let i = 0; i < s.sim.bn; i++) if (s.sim.bmode[i]! & mode) n++; return n; };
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
  it('II: the further a bolt has flown, the harder it hits', () => {
    const dealt = (far: number) => { const s = armed('wand', 2), id = s.dummy(900 + far, 700); s.run(1, FIRE); s.run(70); return 1e6 - s.hp(id); };
    const [near, middle, end] = [dealt(60), dealt(240), dealt(440)];
    expect(middle).toBeGreaterThan(near! * 1.2);
    expect(end).toBeGreaterThan(middle! * 1.2);
    expect(end! / near!).toBeLessThan(1 + FAR.more);
  });
  it('II B: every fourth bolt frightens whoever it hits', () => {
    const s = armed('wand', 10); s.dummy(1050, 700);
    const i = s.sim.zn - 1;
    while (modes(s).length < 3) s.run(1, FIRE);
    s.run(40);
    expect(s.sim.zfear[i]).toBe(0);
    while (modes(s).length < 4) s.run(1, FIRE);
    s.run(30);
    expect(modes(s)).toEqual([0, 0, 0, DREAD]);
    expect(s.sim.zfear[i]).toBeGreaterThan(0.5);
    expect(s.forms(WAND.dread)).toHaveLength(1);
  });
  it('III B: a bolt that hits goes on as two weaker ones, which hit others and split no more', () => {
    const s = armed('wand', 19), id = s.dummy(1020, 700), others = [s.dummy(1110, 640), s.dummy(1110, 760)];
    let most = 0;
    s.run(1, FIRE);
    for (let n = 0; n < 70; n++) { s.run(1); most = Math.max(most, flying(s, FORK)); }
    expect(most).toBe(2);
    expect(s.forms(WAND.fork)).toHaveLength(1);
    const first = 1e6 - s.hp(id);
    for (const o of others) { expect(1e6 - s.hp(o)).toBeGreaterThan(0); expect(1e6 - s.hp(o)).toBeLessThan(first * 0.6); }
  });
  it('III B: a bolt that hits nobody does not split', () => { const s = armed('wand', 19); s.run(1, FIRE); s.run(120); expect(s.forms(WAND.fork)).toEqual([]); });
  it('IV: the sixth bolt plays the notes on every way', () => {
    for (const rung of [12, 20, 28]) {
      const s = armed('wand', rung); s.dummy(1100, 700);
      while (modes(s).length < 6 && s.sim.tick < 2000) s.run(1, FIRE);
      expect(modes(s).map((m) => (m & PLAYS) > 0), `${rung}`).toEqual([false, false, false, false, false, true]);
      s.run(80);
      expect([0, 1, 2, 3, 4].flatMap((k) => s.forms(WAND.note + k)).length, `${rung}`).toBeGreaterThan(2);
    }
  });
  it('III: every hit on the same one hurts more, up to a limit, and it fades', () => {
    const s = armed('wand', 11), id = s.dummy(1050, 700), hits: number[] = [], shot = () => { const had = s.hp(id); s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(30); return had - s.hp(id); };
    for (let n = 0; n < 6; n++) hits.push(shot());
    expect(hits.map((h) => Math.round((h / hits[0]! - 1) / CURSE.each))).toEqual([0, 1, 2, 3, 3, 3]);
    expect(s.forms(WAND.curse)).toHaveLength(1);
    s.run(CURSE.seconds * 60 + 10);
    expect(shot()).toBeCloseTo(hits[0]!, 1);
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
  it('II B: bloodhound skulls fly much further and hunt off-line targets', () => {
    const plain = armed('skullstaff', 2), farA = plain.dummy(1520, 700);
    plain.run(1, FIRE); plain.run(120);
    const hound = armed('skullstaff', 10), farB = hound.dummy(1520, 700);
    hound.run(1, FIRE); hound.run(120);
    expect(modes(hound)[0]! & HOUND).toBe(HOUND);
    expect(plain.hp(farA)).toBe(1e6);
    expect(hound.hp(farB)).toBeLessThan(1e6);
  });
  it('III: the skulls of the killed fly along, three at most', () => {
    for (const rung of [3, 11]) {
      const s = armed('skullstaff', rung);
      for (let n = 0; n < 7; n++) s.dummy(960 + n * 28, 700, 1);
      let most = 0;
      s.run(1, FIRE);
      for (let n = 0; n < 60; n++) { s.run(1); most = Math.max(most, flying(s, JOINED)); }
      const joined = s.forms(SKULL.join).length;
      expect(joined, `rung ${rung}`).toBeGreaterThan(0);
      expect(joined, `rung ${rung}`).toBeLessThanOrEqual(3);
      expect(most, `rung ${rung}`).toBeLessThanOrEqual(3);
    }
  });
  it('III B: grasping hands leave a slowing grave patch, three at most', () => {
    for (const rung of [19, 27]) {
      const s = armed('skullstaff', rung), id = s.dummy(1020, 700);
      s.run(1, FIRE); s.run(40);
      expect(modes(s)[0]! & GRAVE_SHOT, `rung ${rung}`).toBe(GRAVE_SHOT);
      expect(s.forms(SKULL.grave).length, `rung ${rung}`).toBeGreaterThanOrEqual(1);
      expect(s.sim.zones.filter((z) => z.kind === 'grave'), `rung ${rung}`).toHaveLength(1);
      expect(s.sim.zslow[at(s, id)], `rung ${rung}`).toBeGreaterThan(0.4);
    }
  });
  it('IV: skulls come home and keep watch, the next shot sends them all on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = armed('skullstaff', rung);
      s.run(1, FIRE); s.run(140);
      expect(s.p.beat[0], `rung ${rung}`).toBe(1);
      expect(s.forms(SKULL.home), `rung ${rung}`).toHaveLength(1);
      const id = s.dummy(900 + LICH.reach - 30, 700);
      s.run(LICH.ticks + 5);
      expect(s.forms(SKULL.snap).length, `rung ${rung}`).toBeGreaterThan(0);
      expect(s.hp(id), `rung ${rung}`).toBeLessThan(1e6);
      s.p.beat[0] = LICH.most;
      s.p.weaponCd[0] = 0;
      s.run(1, FIRE);
      expect(modes(s).at(-1)! & MANY, `rung ${rung}`).toBe(MANY);
      expect(flying(s, WATCH), `rung ${rung}`).toBe(LICH.most);
      // Those who were sent do not come back
      s.run(180);
      expect(s.p.beat[0], `rung ${rung}`).toBeLessThanOrEqual(1);
    }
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
  it('II B: will-o-wisp streams much further in a tight jet', () => {
    const plain = armed('soulstorm', 2), farA = plain.dummy(1560, 700);
    plain.run(1, FIRE); plain.run(140);
    const wisp = armed('soulstorm', 10), farB = wisp.dummy(1560, 700);
    wisp.run(1, FIRE); wisp.run(140);
    expect(modes(wisp)[0]! & WISP).toBe(WISP);
    expect(plain.hp(farA)).toBe(1e6);
    expect(wisp.hp(farB)).toBeLessThan(1e6);
  });
  it('III: four in the same body make it scream, which stuns the others', () => {
    for (const rung of [3, 11]) {
      const s = armed('soulstorm', rung);
      s.dummy(1000, 700);
      const other = s.dummy(1060, 760), i = s.sim.zn - 1;
      s.sim.zstun[i] = 0;
      let stunned = false;
      for (let n = 0; n < 200 && !stunned; n++) { s.run(1, FIRE); stunned = s.forms(STORM.scream).length > 0 && s.sim.zstun[i]! > 0; }
      expect(stunned, `rung ${rung}`).toBe(true);
      expect(s.hp(other), `rung ${rung}`).toBeLessThan(1e6);
    }
  });
  it('III B: soul eater merges all four souls into one massive soul', () => {
    for (const rung of [19, 27]) {
      const s = armed('soulstorm', rung), id = s.dummy(1040, 700);
      s.run(1, FIRE);
      expect(s.sim.bn, `rung ${rung}`).toBe(1);
      expect(modes(s)[0]! & FUSED, `rung ${rung}`).toBe(FUSED);
      s.run(40);
      expect(1e6 - s.hp(id), `rung ${rung}`).toBeGreaterThan(80);
    }
  });
  it('IV: every fifth shot in a row opens the eye on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = armed('soulstorm', rung);
      while (modes(s).length < 5 && s.sim.tick < 2000) s.run(1, FIRE);
      expect(modes(s).map((m) => (m & OPENS) > 0), `rung ${rung}`).toEqual([false, false, false, false, true]);
      expect(flying(s, EYE), `rung ${rung}`).toBe(1);
      let spat = 0;
      for (let n = 0; n < 60; n++) { s.run(1); spat = Math.max(spat, flying(s, STRAY)); }
      expect(spat, `rung ${rung}`).toBeGreaterThan(1);
      s.run(200);
      expect(flying(s, EYE), `rung ${rung}`).toBe(0);
    }
  });
  it('IV: a pause starts the row again', () => {
    const s = armed('soulstorm', 4);
    while (modes(s).length < 4 && s.sim.tick < 2000) s.run(1, FIRE);
    s.run(90);
    while (modes(s).length < 5 && s.sim.tick < 2000) s.run(1, FIRE);
    expect(modes(s).at(-1)! & OPENS).toBe(0);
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

/** Index of a zombie, and swings of a weapon in the first hand */
const at = (s: Scene, id: number) => s.sim.zid.indexOf(id);
const swings = (s: Scene, n: number) => { for (let k = 0; k < n; k++) { s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(2); } };
const blades = (id: WeaponId, tier: number) => scene('vampire', { weapon: [id, tier] });
const gifted = (id: AbilityId, tier: number) => scene(id === 'wraith' ? 'necromancer' : 'vampire', { ability: [id, tier] });
const use = (s: Scene, id: AbilityId) => { s.run(1); s.run(1, useOf(id)); };
/** Somebody who may be hurt: the thirst would get in the way */
const mortal = (s: Scene) => { s.sim.god = false; s.p.invuln = 0; return s; };

describe('The claws', () => {
  it('II: hits open wounds, five at most, which bleed and close again', () => {
    const s = blades('claws', 2), id = s.dummy(940, 700);
    swings(s, 8);
    expect(s.sim.zmark[at(s, id)]).toBe(WOUNDS.most);
    const before = s.hp(id);
    s.run(60);
    expect(s.hp(id)).toBeLessThan(before);
    s.run(120);
    const closed = s.hp(id);
    s.run(120);
    expect(s.hp(id)).toBe(closed);
  });
  it('II B: prowler moves much faster while slashing', () => {
    const run = (rung: number) => {
      const s = blades('claws', rung), start = s.p.x;
      for (let n = 0; n < 40; n++) { s.sim.events = []; s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons: FIRE }]); s.events.push(...s.sim.events); }
      return { moved: s.p.x - start, modes: s.events.flatMap((e) => (e.t === 'swing' ? [e.mode ?? 0] : [])) };
    };
    const plain = run(2), fast = run(10);
    expect(fast.moved).toBeGreaterThan(plain.moved * 1.18);
    expect(fast.modes.every((m) => (m & PROWL) > 0)).toBe(true);
  });
  it('III: killing any enemy makes the next three hits critical, on either level II way', () => {
    for (const rung of [3, 11]) {
      const s = blades('claws', rung), id = s.dummy(940, 700), other = s.dummy(945, 715);
      s.sim.events = [];
      kill(s, id);
      expect(s.sim.events.filter((e) => e.t === 'form' && e.kind === CLAWS.gulp), `rung ${rung}`).toHaveLength(1);
      const from = s.events.length;
      swings(s, 5);
      const swung = s.events.slice(from).flatMap((e) => (e.t === 'swing' ? [((e.mode ?? 0) & FED) > 0] : []));
      expect(swung, `rung ${rung}`).toEqual([true, true, true, false, false]);
      expect(s.hp(other), `rung ${rung}`).toBeLessThan(1e6);
    }
  });
  it('III: swings into nothing do not use it up', () => {
    const s = blades('claws', 3);
    s.p.beat[0] = 3;
    swings(s, 4);
    expect(s.p.beat[0]).toBe(3);
  });
  it('III B: shredder sweeps twice as wide and hits enemies to the side', () => {
    const narrow = blades('claws', 3), sideA = narrow.dummy(900, 750);
    swings(narrow, 1);
    const wide = blades('claws', 19), sideB = wide.dummy(900, 750);
    swings(wide, 1);
    expect(narrow.hp(sideA)).toBe(1e6);
    expect(wide.hp(sideB)).toBeLessThan(1e6);
    expect(wide.events.some((e) => e.t === 'swing' && ((e.mode ?? 0) & SHRED) > 0)).toBe(true);
  });
  it('IV: a third claw follows and reaches those behind, on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = blades('claws', rung), far = s.dummy(1015, 700);
      swings(s, 1); s.run(30);
      expect(s.forms(CLAWS.blood), `rung ${rung}`).toHaveLength(0);
      s.dummy(940, 700);
      s.p.weaponCd[0] = 0;
      s.run(1, FIRE);
      expect(s.forms(CLAWS.blood), `rung ${rung}`).toHaveLength(0);
      s.run(20);
      expect(s.forms(CLAWS.blood), `rung ${rung}`).toHaveLength(1);
      expect(s.hp(far), `rung ${rung}`).toBeLessThan(1e6);
    }
  });
});

describe('The scythe', () => {
  it('II: every head makes the next swing stronger, six at most', () => {
    const second = (heads: number) => {
      const s = blades('scythe', 2), id = s.dummy(950, 700);
      for (let n = 1; n < heads; n++) s.dummy(940 + n * 3, 690 + n * 3);
      swings(s, 1);
      const count = sheaf(s.p.beat[0]), before = s.hp(id);
      swings(s, 1);
      return { count, ratio: (before - s.hp(id)) / (1e6 - before) };
    };
    expect(second(1)).toMatchObject({ count: 1 });
    expect(second(1).ratio).toBeCloseTo(1.08, 2);
    expect(second(9).count).toBe(6);
    expect(second(9).ratio).toBeCloseTo(1.48, 2);
  });
  it('II B: scarecrow sweeps enemies away instead of pulling them in', () => {
    const pull = blades('scythe', 2), a = pull.dummy(965, 700);
    swings(pull, 1); pull.run(10);
    const push = blades('scythe', 10), b = push.dummy(965, 700);
    swings(push, 1); push.run(10);
    expect(pull.sim.zx[at(pull, a)]!).toBeLessThan(965);
    expect(push.sim.zx[at(push, b)]!).toBeGreaterThan(975);
    expect(push.events.some((e) => e.t === 'swing' && ((e.mode ?? 0) & WARD) > 0)).toBe(true);
  });
  it('III: whoever has almost nothing left dies, brutes and bosses do not', () => {
    for (const [type, dies] of [[Z_WALKER, true], [Z_LOOTER, true], [Z_BRUTE, false], [Z_BOSS, false]] as const) {
      const s = blades('scythe', 3), id = s.dummy(950, 700, 1e6, type);
      s.sim.zhp[at(s, id)] = 1.4e5;
      swings(s, 1);
      expect(s.hp(id) === 0, String(type)).toBe(dies);
      expect(s.forms(REAPER.due)).toHaveLength(dies ? 1 : 0);
    }
    const s = blades('scythe', 3), healthy = s.dummy(950, 700);
    s.sim.zhp[at(s, healthy)] = 2e5;
    swings(s, 1);
    expect(s.hp(healthy)).toBeGreaterThan(0);
  });
  it('III B: grapple hooks distant enemies closer from far ahead', () => {
    for (const rung of [19, 27]) {
      const s = blades('scythe', rung), far = s.dummy(1090, 700);
      swings(s, 1); s.run(12);
      expect(s.forms(REAPER.hook), `rung ${rung}`).toHaveLength(1);
      expect(s.hp(far), `rung ${rung}`).toBeLessThan(1e6);
      expect(s.sim.zx[at(s, far)]!, `rung ${rung}`).toBeLessThan(1070);
      expect(s.events.some((e) => e.t === 'swing' && ((e.mode ?? 0) & HOOKED) > 0), `rung ${rung}`).toBe(true);
    }
  });
  it('IV: after eight kills a second blade goes round once, on all four ways', () => {
    for (const rung of [4, 12, 20, 28]) {
      const s = blades('scythe', rung), front = s.dummy(1030, 700), back = s.dummy(780, 700);
      for (let k = 0; k < LAST.souls; k++) kill(s, s.dummy(1300, 700, 1));
      expect(dueSouls(s.p.beat[0]), `rung ${rung}`).toBe(LAST.souls);
      expect(s.hp(back), `rung ${rung}`).toBe(1e6);
      const from = s.events.length;
      swings(s, 1);
      expect(s.events.slice(from).some((e) => e.t === 'swing' && ((e.mode ?? 0) & THROWN) > 0), `rung ${rung}`).toBe(true);
      expect(s.forms(REAPER.thrown), `rung ${rung}`).toHaveLength(1);
      s.run(LAST.parts * LAST.ticks + 10);
      expect(s.hp(back), `rung ${rung}`).toBeLessThan(1e6);
      expect(s.hp(front), `rung ${rung}`).toBeLessThan(1e6);
      expect(dueSouls(s.p.beat[0]), `rung ${rung}`).toBe(0);
    }
  });
});

describe('Many weak or few tough zombies', () => {
  const shifted = (s: Scene, shift: number) => { s.sim.omen = { ...NO_OMEN, shift }; return s; };
  /** Every gain below is one per usual zombie, whatever they were cut into */
  const fair = (gain: (shift: number) => number) => { for (const n of [-3, 3]) expect(gain(n) * SHIFT.step ** n / gain(0), String(n)).toSatisfy((x: number) => x > 0.85 && x < 1.15); };
  it('what counts the dead counts what they were worth: court, moon and last harvest', () => {
    fair((shift) => {
      const s = shifted(gifted('bats', 5), shift);
      let n = 0;
      for (let k = 0; k < 600; k++) { s.p.stock[0] = 2; kill(s, s.dummy(1400, 700, 1)); n += s.p.stock[0] >> 3; }
      return n;
    });
    fair((shift) => {
      const s = shifted(gifted('bloodnova', 5), shift);
      let n = 0;
      for (let k = 0; k < 600; k++) { s.p.after[1] = 3; s.p.stock[1] = 0; kill(s, s.dummy(1200, 700, 1)); n += s.p.stock[1] >> 3; }
      return n;
    });
    fair((shift) => {
      const s = shifted(blades('scythe', 4), shift);
      let n = 0;
      for (let k = 0; k < 400; k++) { s.p.beat[0] = 0; kill(s, s.dummy(950, 700, 1)); n += dueSouls(s.p.beat[0]); }
      return n;
    });
  });
  it('the soul of a scared one, and whoever changes sides, are worth as much as they were alive', () => {
    const taken = (shift: number) => { const s = shifted(gifted('wraith', 4), shift); s.dummy(915, 700); use(s, 'wraith'); s.p.form = 0.01; s.run(2); return s.sim.units[0]!.max; };
    const souls = (shift: number) => {
      const s = shifted(gifted('wraith', 5), shift), id = s.dummy(1000, 700);
      s.p.souls = 0; s.sim.zfear[at(s, id)] = 1;
      kill(s, id);
      return s.p.souls;
    };
    for (const n of [-3, 3]) { expect(taken(n) * SHIFT.step ** n).toBeCloseTo(taken(0), 3); expect(souls(n) * SHIFT.step ** n).toBeCloseTo(souls(0), 3); }
  });
});

describe('The wraith form', () => {
  it('II: whoever is walked through gets cold', () => {
    const s = gifted('wraith', 2), id = s.dummy(905, 700), far = s.dummy(1000, 700);
    use(s, 'wraith'); s.run(3);
    expect(s.sim.zchill[at(s, id)]).toBeGreaterThan(1);
    expect(s.sim.zchill[at(s, far)]).toBe(0);
    expect(s.forms(GHOST.cold)).toHaveLength(1);
  });
  it('III: every fourth of them gives a soul', () => {
    for (const [tier, souls] of [[2, 0], [3, 2]] as const) {
      const s = gifted('wraith', tier);
      s.p.souls = 0;
      for (let n = 0; n < 8; n++) s.dummy(896 + n, 696 + n);
      use(s, 'wraith'); s.run(3);
      expect(s.p.souls).toBe(souls);
    }
  });
  const ending = (tier: number, type: number, x = 915) => {
    const s = gifted('wraith', tier), id = s.dummy(x, 700, 1e6, type);
    use(s, 'wraith');
    s.p.form = 0.01;
    s.run(2);
    return { s, id };
  };
  it('IV: whoever stands there when it ends changes sides for five seconds', () => {
    const { s, id } = ending(4, Z_BRUTE);
    expect(s.hp(id)).toBe(0);
    expect(s.sim.units.map((u) => u.kind)).toEqual(['risenBrute']);
    expect(s.forms(GHOST.taken)).toHaveLength(1);
    expect(s.sim.corpses).toEqual([]);
    s.run(60 * 5 + 5);
    expect(s.sim.units).toEqual([]);
    expect(ending(4, Z_BOSS).s.sim.units).toEqual([]);
    expect(ending(4, Z_WALKER, 1000).s.sim.units).toEqual([]);
    expect(ending(3, Z_WALKER).s.sim.units).toEqual([]);
  });
  it('IV: a bloater that was taken does not burst', () => {
    const { s } = ending(4, Z_BLOATER);
    s.run(60);
    expect(s.events.some((e) => e.t === 'explosion')).toBe(false);
  });
  it('V: the scream drives the cold ones away, and they do not bite', () => {
    const s = gifted('wraith', 5), cold = s.dummy(1000, 700), warm = s.dummy(1000, 760);
    s.sim.zchill[at(s, cold)] = 4;
    s.sim.zstun[at(s, cold)] = 0;
    use(s, 'wraith');
    s.p.form = 0.01;
    s.run(2);
    expect(s.forms(GHOST.scream)).toHaveLength(1);
    expect([s.sim.zfear[at(s, cold)]! > 1.5, s.sim.zfear[at(s, warm)]]).toEqual([true, 0]);
    s.run(60);
    expect(s.sim.zx[at(s, cold)]).toBeGreaterThan(1010);
    const souls = s.p.souls = 0;
    kill(s, cold);
    expect(s.p.souls).toBeGreaterThan(souls + 1);
  });
  it('V: a boss is not afraid, a loot runner runs anyway, a brute only half as long', () => {
    const s = gifted('wraith', 5), brute = s.dummy(1050, 700, 1e6, Z_BRUTE), boss = s.dummy(1050, 800, 1e6, Z_BOSS), looter = s.dummy(1050, 620, 1e6, Z_LOOTER);
    for (const id of [brute, boss, looter]) s.sim.zchill[at(s, id)] = 4;
    use(s, 'wraith');
    s.p.form = 0.01;
    s.run(2);
    expect(s.sim.zfear[at(s, brute)]).toBeCloseTo(1, 1);
    expect([s.sim.zfear[at(s, boss)], s.sim.zfear[at(s, looter)]]).toEqual([0, 0]);
  });
});

describe('The bat form', () => {
  /** Flies to the right for so many ticks */
  const fly = (s: Scene, ticks: number) => { for (let n = 0; n < ticks; n++) { s.sim.events = []; s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons: 0 }]); s.events.push(...s.sim.events); } };
  it('II: whoever is flown over is bitten once, without lifesteal', () => {
    const s = mortal(gifted('bats', 2)), id = s.dummy(1050, 700);
    s.p.stats.lifesteal = 50;
    s.p.hp = 50;
    use(s, 'bats'); fly(s, 50);
    expect(s.forms(BAT.bite)).toHaveLength(1);
    expect(s.hp(id)).toBeLessThan(1e6);
    expect(s.p.hp).toBeLessThanOrEqual(50);
  });
  it('III: two more swarms fly beside it, and the key lands at the one looked to', () => {
    for (const tier of [2, 3]) {
      const s = gifted('bats', tier), sides = [s.dummy(1080, 700 - SCATTER.beside), s.dummy(1080, 700 + SCATTER.beside)];
      use(s, 'bats'); fly(s, 40);
      for (const id of sides) expect(s.hp(id) < 1e6, String(tier)).toBe(tier === 3);
      s.p.face = Math.PI / 2;
      expect(chosen(s.p).y - s.p.y).toBeCloseTo(tier === 3 ? SCATTER.beside : 0, 0);
      s.p.face = -Math.PI / 2;
      expect(chosen(s.p).y - s.p.y).toBeCloseTo(tier === 3 ? -SCATTER.beside : 0, 0);
      s.p.face = 0;
      expect(chosen(s.p).y).toBeCloseTo(s.p.y, 5);
    }
  });
  const landed = (tier: number) => { const s = gifted('bats', tier); use(s, 'bats'); s.p.form = 0.01; s.run(3); return s; };
  it('IV: two bats stay for six seconds and bite', () => {
    const s = landed(4), id = s.dummy(960, 700);
    expect(roosting(s.p)).toBe(ROOST.bats);
    s.run(120);
    expect(s.forms(BAT.roost).length).toBeGreaterThan(1);
    expect(s.hp(id)).toBeLessThan(1e6);
    s.run(60 * 4 + 10);
    expect(roosting(s.p)).toBe(0);
    expect(roosting(landed(3).p)).toBe(0);
  });
  it('V: they stay, and every tenth own kill calls one more, six at most', () => {
    const s = landed(5);
    s.run(60 * 8);
    expect(roosting(s.p)).toBe(ROOST.bats);
    // Those nobody has killed do not count
    for (let n = 0; n < ROOST.kills; n++) s.sim.hurtZombie(at(s, s.dummy(1400, 700, 1)), 1e9, 1, 0, -1, false, false, 0);
    expect(roosting(s.p)).toBe(ROOST.bats);
    for (let n = 0; n < ROOST.kills; n++) kill(s, s.dummy(1400, 700, 1));
    expect(roosting(s.p)).toBe(ROOST.bats + 1);
    for (let n = 0; n < ROOST.kills * 6; n++) kill(s, s.dummy(1400, 700, 1));
    expect(roosting(s.p)).toBe(ROOST.most);
  });
});

describe('The blood nova', () => {
  const full = (tier: number, victims = 10) => {
    const s = mortal(gifted('bloodnova', tier));
    for (let n = 0; n < victims; n++) s.dummy(960, 660 + n * 8);
    use(s, 'bloodnova');
    return s;
  };
  it('II: what is too much becomes clots, and each one stops a hit', () => {
    const s = full(2);
    expect(clots(s.p)).toBe(CLOTS.most);
    expect(s.forms(BLOOD.clot)).toHaveLength(1);
    for (let left = CLOTS.most; left >= 0; left--) {
      s.p.invuln = 0;
      const before = s.p.hp;
      s.sim.hurtPlayer(s.p, 20, 950, 700);
      expect(s.p.hp < before, String(left)).toBe(left === 0);
    }
    expect(s.sim.events.filter((e) => e.t === 'form' && e.kind === BLOOD.burst)).toHaveLength(CLOTS.most);
  });
  it('II: whoever needs the blood gets it, nothing is left for clots', () => {
    const s = mortal(gifted('bloodnova', 2));
    s.dummy(960, 700);
    s.p.hp = 20;
    use(s, 'bloodnova');
    expect(clots(s.p)).toBe(0);
  });
  it('III: a pool that slows them and speeds up its owner, for five seconds', () => {
    const s = full(3);
    s.run(2);
    expect(s.sim.zones.map((z) => z.kind)).toEqual(['redtide']);
    expect(inTide(s.p)).toBe(true);
    s.p.x += 400;
    s.run(1);
    expect(inTide(s.p)).toBe(false);
    s.run(60 * 5);
    expect(s.sim.zones).toEqual([]);
  });
  it('IV: the heart beats a second time', () => {
    const s = full(4), id = s.sim.zid[1]!, before = s.hp(id);
    s.run(30);
    expect(s.hp(id)).toBe(before);
    s.run(20);
    expect(s.forms(BLOOD.beat)).toHaveLength(1);
    expect(s.hp(id)).toBeLessThan(before);
  });
  it('IV: what is too much goes to a hurt friend first', () => {
    const sim = new Sim(5, 2, { characters: ['vampire', 'survivor'] }), [p, o] = sim.players as [Player, Player];
    sim.map.solid.fill(0);
    sim.startWave();
    sim.toSpawn = 0;
    p.abilities[1] = { id: 'bloodnova', tier: 4 };
    p.x = 900; p.y = 700; o.x = 960; o.y = 700; o.hp = 30;
    for (let n = 0; n < 10; n++) { sim.spawnZombie(0, 940, 660 + n * 8, 0); sim.zhp[sim.zn - 1] = 1e6; sim.zstun[sim.zn - 1] = 1e6; }
    const idle = { mx: 0, my: 0, ax: 1, ay: 0, buttons: 0 };
    sim.step([idle, idle]);
    sim.step([{ ...idle, buttons: useOf('bloodnova') }, idle]);
    expect(o.hp).toBeGreaterThan(35);
    expect(sim.events.some((e) => e.t === 'form' && e.kind === BLOOD.thread && e.player === o.id)).toBe(true);
  });
  it('V: while the moon stands, the blood of the fallen strikes the next one', () => {
    const s = full(5);
    s.run(2);
    expect(moon(s.p)).toBeGreaterThan(MOON.seconds - 0.2);
    for (let n = 0; n < 5; n++) kill(s, s.dummy(1200, 700, 1));
    s.run(MOON.ticks * 6);
    expect(s.forms(BLOOD.lance)).toHaveLength(5);
    s.run(60 * MOON.seconds);
    expect(moon(s.p)).toBe(0);
    kill(s, s.dummy(1200, 700, 1));
    s.run(30);
    expect(s.forms(BLOOD.lance)).toHaveLength(5);
  });
});

describe('Blood and ghosts everywhere', () => {
  it('does nothing special at level I', () => {
    for (const id of ['claws', 'scythe'] as const) {
      const s = blades(id, 1);
      s.dummy(940, 700); s.dummy(945, 710, 1);
      s.run(60 * 4, FIRE);
      expect(s.events.some((e) => e.t === 'form'), id).toBe(false);
    }
    for (const id of ['wraith', 'bats', 'bloodnova'] as const) {
      const s = gifted(id, 1);
      s.dummy(910, 700);
      use(s, id); s.run(240);
      expect([s.events.some((e) => e.t === 'form'), s.p.stock, s.p.after], id).toEqual([false, [0, 0], [0, 0]]);
    }
  });
  it('a client that only guesses changes nobody', () => {
    for (const id of ['claws', 'scythe'] as const) {
      const s = blades(id, 4), z = s.dummy(940, 700);
      s.p.beat[0] = id === 'scythe' ? LAST.souls << 3 : 3;
      s.sim.replica = true;
      for (let n = 0; n < 240; n++) s.sim.predict(0, { mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }, false);
      expect(s.hp(z), id).toBe(1e6);
    }
    for (const id of ['wraith', 'bats', 'bloodnova'] as const) {
      const s = gifted(id, 5), z = s.dummy(910, 700), { hp, souls } = s.p;
      s.sim.replica = true;
      for (let n = 0; n < 240; n++) s.sim.predict(0, { mx: 0, my: 0, ax: 1, ay: 0, buttons: n === 1 ? useOf(id) : 0 }, false);
      expect([s.hp(z), s.p.hp, s.p.souls, s.sim.zones.length, s.sim.units.length], id).toEqual([1e6, hp, souls, 0, 0]);
    }
  });
  it('clients and saves know what is waiting, a new wave starts without it', () => {
    const s = gifted('bloodnova', 5), id = s.dummy(1100, 700);
    s.p.stock = [21, 14];
    s.p.after = [1.5, 3.25];
    s.sim.zfear[at(s, id)] = 1.5;
    s.sim.zx[0] = s.sim.zy[0] = 100; // the one that keeps the wave going is outside, where no saved run has any
    const loaded = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!;
    for (const p of [snapshot(s).players[0]!, loaded.players[0]!]) expect([p.stock, p.after]).toEqual([[21, 14], [1.5, 3.25]]);
    expect(loaded.zfear[loaded.zid.indexOf(id)]).toBe(1.5);
    s.sim.startWave();
    expect([s.p.stock, s.p.after]).toEqual([[0, 0], [0, 0]]);
  });
  it('the same seed gives the same fight', () => {
    const play = () => {
      const s = blades('scythe', 4);
      s.p.weapons[1] = { id: 'claws', tier: 4 };
      s.p.abilities = [{ id: 'bats', tier: 5 }, { id: 'bloodnova', tier: 5 }];
      for (let n = 0; n < 14; n++) s.dummy(930 + n * 9, 670 + n * 5, 60, n % 5);
      for (let n = 0; n < 6; n++) { s.run(50, FIRE); use(s, n % 2 ? 'bats' : 'bloodnova'); }
      return JSON.stringify(saveSim(s.sim));
    };
    expect(play()).toBe(play());
  });
});
