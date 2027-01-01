import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { MIN_COOLDOWN, STORM, Z_BOSS, byTier, capacity, levelPower, plainPower, weaponAt, weaponTierFactor, type WeaponId } from '../../../src/sim/content';
import { lend } from '../../../src/sim/crates';
import {
  AIM, AIMED, BACKWARDS, BEAM, BELT, BLAST, BOUNCED, CLAP, CRESCENDO, DIRECT, FINALE, GRENADE, HEAVY, HOLE, HORNET, HOT, JOG, LANCE, LEFT, NEAR, NEXT, OPEN, PIT, POPS, RIFLE, RUNNING, SAWN, SEAM, SHOVING, SLAM, SMALL, SMG, STEADY, STILL, STITCH, STRAY, SWARM, SWEEP, TEMPEST, WHIRL,
  aimed, braced, crescendo, flips, giant, spotted,
} from '../../../src/sim/levels/guns';
import { STORMING } from '../../../src/sim/levels/types';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_RELOAD, MAX_BULLETS, type GameEvent } from '../../../src/sim/sim';
import { SOURCE } from '../../../src/sim/tally';
import { checkLevels } from './check';
import { FIRE, scene, useOf, type Scene } from './scene';

/** The mine is still the same at every level. */
checkLevels('guns', ['mine']);

const GUNS = ['smg', 'shotgun', 'rifle', 'launcher', 'minigun'] as const;
/** One tick without any button: what is held when a wave starts does not count */
const armed = (id: WeaponId, tier: number) => { const s = scene('survivor', { weapon: [id, tier] }); s.run(1); return s; };
const modes = (events: readonly GameEvent[]) => events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []));
const flying = (s: Scene, mode: number) => { let n = 0; for (let i = 0; i < s.sim.bn; i++) if (mode > 200 ? s.sim.bmode[i] === mode : s.sim.bmode[i]! < 200 && s.sim.bmode[i]! & mode) n++; return n; };
const until = (s: Scene, done: () => boolean, buttons = 0, most = 1200) => { for (let n = 0; n < most && !done(); n++) s.run(1, buttons); expect(done()).toBe(true); };
const index = (s: Scene, id: number) => { for (let i = 0; i < s.sim.zn; i++) if (s.sim.zid[i] === id) return i; return -1; };
/** Both forms of II and III, and all four ways to IV */
const WAYS = [2, 10, 3, 11, 19, 27, 4, 12, 20, 28], LAST = [4, 12, 20, 28];
/** Like run(), but on foot: mx 1 is ahead, -1 backwards */
const walk = (s: Scene, ticks: number, mx: number, buttons = 0) => { const from = s.events.length; for (let n = 0; n < ticks; n++) { s.sim.events = []; s.sim.step([{ mx, my: 0, ax: 1, ay: 0, buttons }]); s.events.push(...s.sim.events); } return s.events.slice(from); };
const lost = (s: Scene, id: number) => 1e6 - s.hp(id);

describe('All of them', () => {
  it('do nothing special at level I', () => {
    for (const id of GUNS) {
      const s = armed(id, 1);
      for (let n = 0; n < 5; n++) s.dummy(1000 + n * 30, 700);
      expect(new Set(modes(s.run(60 * 6, FIRE))), id).toEqual(new Set([0]));
      expect(s.events.some((e) => e.t === 'form'), id).toBe(false);
    }
  });
  it('never put too many bullets into the air with one shot', () => {
    for (const id of GUNS) for (const tier of WAYS) {
      const s = armed(id, tier);
      s.p.stats.endless = 1;
      for (let n = 0; n < 400; n++) { const had = s.sim.bn; s.run(1, FIRE); expect(s.sim.bn - had, `${id} ${tier}`).toBeLessThanOrEqual(8); }
    }
  });
  it('go on in the same way after saving in the middle of it', () => {
    for (const id of GUNS) for (const rung of LAST) {
      const s = armed(id, rung);
      for (let n = 0; n < 8; n++) s.dummy(1000 + n * 28, 690 + (n % 3) * 12, 400);
      s.run(150, FIRE);
      const other = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))) as unknown)!;
      expect(other, `${id} ${rung}`).toBeTruthy();
      other.map.solid.fill(0); // a save only knows the theme and the seed
      for (let n = 0; n < 200; n++) for (const sim of [s.sim, other]) { sim.events = []; sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }]); }
      expect([other.bn, other.zn, other.players[0]!.beat, other.players[0]!.damage], `${id} ${rung}`).toEqual([s.sim.bn, s.sim.zn, s.p.beat, s.p.damage]);
    }
  });
  it('hurt nobody in the prediction of a client', () => {
    for (const id of GUNS) for (const rung of LAST) {
      const s = armed(id, rung), row = [0, 1, 2, 3].map((n) => s.dummy(1000 + n * 30, 700));
      s.sim.replica = true;
      const before = row.map(s.hp), marks = row.map((z) => s.sim.zmark[index(s, z)]);
      for (let n = 0; n < 300; n++) { s.sim.predict(0, { mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }, false); s.sim.stepReplica(new Set([0])); }
      expect(row.map(s.hp), `${id} ${rung}`).toEqual(before);
      expect(row.map((z) => s.sim.zmark[index(s, z)]), `${id} ${rung}`).toEqual(marks);
      expect(s.sim.zones, `${id} ${rung}`).toEqual([]);
    }
  });
  it('tell clients what they count, also beyond 255', () => {
    const s = armed('minigun', 4);
    s.p.beat = [3000, 41];
    const snap = decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: [], own: new Set([0]) }));
    expect(JSON.stringify(snap)).toContain('"beat":[3000,41]');
  });
});

describe('The submachine gun', () => {
  it('II: is steady after ten rounds, and wild again after a pause', () => {
    const s = armed('smg', 2), shots = modes(s.run(120, FIRE));
    expect(shots.slice(0, STITCH.rounds + 1)).toEqual([...Array<number>(STITCH.rounds).fill(0), STEADY]);
    s.run(30);
    expect(modes(s.run(1, FIRE))).toEqual([0]);
  });
  it('II B: fires faster on foot, not on the spot', () => {
    const count = (mx: number) => { const s = armed('smg', 10); s.p.stats.endless = 1; return modes(walk(s, 120, mx, FIRE)); };
    const still = count(0), going = count(1);
    expect(new Set(still)).toEqual(new Set([0]));
    expect(new Set(going)).toEqual(new Set([RUNNING]));
    expect(going.length / still.length).toBeCloseTo(JOG.rate, 1);
  });
  it('III: every second reload is over at once', () => {
    const s = armed('smg', 3), size = capacity('smg', 3), took = () => { s.p.ammo[0] = 3; let n = 0; s.run(1); s.run(1, BTN_RELOAD); while (s.p.ammo[0] < size && n < 600) { s.run(1); n++; } return n; };
    s.p.stats.endless = 0;
    const all = [took(), took(), took(), took()];
    expect(all[0]).toBeLessThan(4); expect(all[2]).toBeLessThan(4);
    expect(all[1]).toBeGreaterThan(90); expect(all[3]).toBeGreaterThan(90);
    expect(s.forms(SMG.flip)).toHaveLength(2);
  });
  it('III: breaking off the slow one does not make it a quick one', () => {
    const s = armed('smg', 3);
    s.p.stats.endless = 0;
    s.p.ammo[0] = 3; s.run(3, BTN_RELOAD);
    expect(flips(s.p, 0)).toBe(false);
    s.run(1); s.p.ammo[0] = 3; s.run(20, BTN_RELOAD);
    s.run(2, FIRE);
    expect(flips(s.p, 0)).toBe(false);
  });
  it('III B: sweeps to one side and back, and hits those beside as well', () => {
    const s = armed('smg', 19), a = s.dummy(1040, 700 - 48), b = s.dummy(1040, 700 + 48), places = 2 * SWEEP.rounds * SWEEP.modes.length;
    s.p.stats.endless = 1;
    const shots = modes(s.run(240, FIRE)).map((m) => m & ~STEADY);
    expect(shots.slice(0, SWEEP.rounds * 4)).toEqual(SWEEP.modes.flatMap((m) => Array<number>(SWEEP.rounds).fill(m)));
    expect(shots.slice(places, places * 2)).toEqual(shots.slice(0, places));
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(lost(s, b)).toBeGreaterThan(0);
  });
  it('IV: every tenth round is a hornet that stings the same one three times, on every way', () => {
    for (const rung of LAST) {
      const s = armed('smg', rung), z = s.dummy(1080, 780);
      const shots = modes(s.run(rung === 4 ? 70 : 62, FIRE));
      expect(shots.findIndex((m) => m & HORNET), `${rung}`).toBe(SWARM.every - 1);
      s.run(150);
      // It is off the line, so nothing else hits it
      expect(s.forms(SMG.sting), `${rung}`).toHaveLength(SWARM.stings);
      expect(lost(s, z)).toBeGreaterThan(0);
      expect(flying(s, HORNET)).toBe(0);
    }
  });
});

describe('The shotgun', () => {
  it('II: the first shell after loading it from empty is the hard one', () => {
    const s = armed('shotgun', 2);
    s.p.stats.endless = 0;
    until(s, () => s.p.ammo[0] === 0, FIRE);
    expect(modes(s.events)).not.toContain(SLAM);
    until(s, () => s.p.ammo[0] === capacity('shotgun', 2));
    expect(modes(s.run(1, FIRE))).toEqual([SLAM]);
    expect(modes(s.run(60, FIRE))).toEqual([0]);
  });
  it('II: topping it up is not enough', () => {
    const s = armed('shotgun', 2);
    s.p.ammo[0] = 4;
    s.run(1, BTN_RELOAD);
    until(s, () => s.p.ammo[0] === capacity('shotgun', 2));
    expect(modes(s.run(1, FIRE))).toEqual([0]);
  });
  it('II B: the pellets fly further apart', () => {
    const wide = (rung: number) => { const s = armed('shotgun', rung); let most = 0; for (let n = 0; n < 6; n++) { s.p.weaponCd[0] = 0; s.p.ammo[0] = 6; s.run(1, FIRE); for (let i = 0; i < s.sim.bn; i++) most = Math.max(most, Math.abs(Math.atan2(s.sim.bvy[i]!, s.sim.bvx[i]!))); s.run(40); } return most; };
    expect(wide(2)).toBeLessThan(0.31);
    expect(wide(10)).toBeGreaterThan(0.38);
    expect(wide(10)).toBeLessThanOrEqual(SAWN.spread + 1e-6);
  });
  it('III: whoever is hit falls over, and does not fall again while they lie there', () => {
    const s = armed('shotgun', 3), z = s.dummy(1000, 700);
    s.sim.zstun[index(s, z)] = 0;
    s.run(1, FIRE);
    until(s, () => s.hp(z) < 1e6);
    expect(s.sim.zstun[index(s, z)]).toBeGreaterThan(0.4);
    s.run(10);
    expect(s.forms(BLAST.fall)).toHaveLength(1);
  });
  it('III B: reaches whoever is too far away otherwise', () => {
    const far = (rung: number) => { const s = armed('shotgun', rung), z = s.dummy(900 + 420, 700, 1e6, Z_BOSS); for (let n = 0; n < 4; n++) { s.p.weaponCd[0] = 0; s.run(1, FIRE); s.run(50); } return lost(s, z); };
    expect(far(3)).toBe(0);
    expect(far(19)).toBeGreaterThan(0);
  });
  it('IV: a full hit makes it thunder on every way, and hurts whoever stands behind', () => {
    for (const rung of LAST) {
      const s = armed('shotgun', rung), z = s.dummy(945, 700), far = s.dummy(1120, 700);
      s.run(1, FIRE);
      until(s, () => s.forms(BLAST.thunder).length > 0);
      expect(flying(s, STRAY), `${rung}`).toBe(CLAP.on);
      s.run(60);
      expect(s.forms(BLAST.thunder), `${rung}`).toHaveLength(1);
      expect(s.forms(BLAST.thunder)[0]!.tier).toBe(rung);
      expect(lost(s, z)).toBeGreaterThan(0);
      expect(lost(s, far), `${rung}`).toBeGreaterThan(0);
    }
  });
  it('IV: far away the pellets are too far apart for that', () => {
    const s = armed('shotgun', 4);
    s.dummy(1170, 700);
    s.run(1, FIRE); s.run(60);
    expect(s.forms(BLAST.thunder)).toHaveLength(0);
  });
});

describe('The rifle', () => {
  it('II: the first one hit takes more from everybody for four seconds', () => {
    const s = armed('rifle', 2), a = s.dummy(1000, 700), b = s.dummy(1060, 700);
    s.run(1, FIRE); s.run(20);
    expect([spotted(s.sim, index(s, a)), spotted(s.sim, index(s, b))]).toEqual([1.2, 1]);
    const before = s.hp(a);
    s.sim.hurtZombie(index(s, a), 100, 1, 0, -1, false, false, 0);
    expect(before - s.hp(a)).toBeCloseTo(120);
    s.run(250);
    expect(spotted(s.sim, index(s, a))).toBe(1);
  });
  it('II B: a kill makes the next shot come sooner, once per shot, a hit alone does not', () => {
    const wait = (hp: number, many = 1) => { const s = armed('rifle', 10); for (let n = 0; n < many; n++) s.dummy(960 + n * 30, 700, hp); s.run(1, FIRE); s.run(6); return { cd: s.p.weaponCd[0], told: s.forms(RIFLE.next).length }; };
    const hit = wait(1e6), kill = wait(1), row = wait(1, 3);
    expect([hit.told, kill.told, row.told]).toEqual([0, 1, 1]);
    expect(kill.cd).toBeLessThan(hit.cd - 0.2);
    expect(row.cd).toBeCloseTo(kill.cd, 1);
    expect(NEXT.left).toBeLessThan(NEXT.duel);
  });
  it('III: it gets stronger with every body, up to a limit', () => {
    const s = armed('rifle', 11), row = [0, 1, 2, 3, 4].map((n) => s.dummy(980 + n * 50, 700));
    s.run(1, FIRE); s.run(40);
    const hits = row.map((z) => lost(s, z));
    hits.slice(1).forEach((h, i) => expect(h / hits[i]!).toBeCloseTo(1.25));
    expect([1, 2, 3].map((k) => s.forms(k).length)).toEqual([1, 1, 1]);
  });
  it('III B: whoever waits a moment hits harder, whoever holds the trigger does not', () => {
    const s = armed('rifle', 27), z = s.dummy(1000, 700), took = () => { const had = s.hp(z); s.run(1, FIRE); s.run(12); return had - s.hp(z); };
    const plain = took();
    s.run(Math.round((weaponAt('rifle', 27).cooldown + AIM.wait) * 60) - 8);
    expect(aimed(s.p, 0)).toBe(true);
    expect(took() / plain).toBeCloseTo(AIM.damage, 1);
    expect(modes(s.events)).toEqual([0, AIMED]);
    s.p.stats.endless = 1;
    s.run(20, FIRE);
    expect(new Set(modes(s.run(200, FIRE)))).toEqual(new Set([0]));
  });
  it('IV: standing still braces it on every way, walking does not', () => {
    for (const rung of LAST) {
      const s = armed('rifle', rung), far = s.dummy(1700, 700);
      s.run(Math.round(LANCE.seconds * 60) - 5);
      expect(braced(s.p, 0)).toBe(false);
      s.run(6);
      expect(braced(s.p, 0)).toBe(true);
      s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons: 0 }]);
      expect(braced(s.p, 0)).toBe(false);
      s.run(45);
      const [shot] = modes(s.run(1, FIRE));
      expect(shot! & BEAM, `${rung}`).toBe(BEAM);
      expect(!!(shot! & AIMED)).toBe(rung > 16);
      s.run(40);
      const once = lost(s, far);
      expect(once).toBeGreaterThan(0);
      expect(s.forms(RIFLE.seam)).toHaveLength(1);
      expect(flying(s, SEAM)).toBe(1);
      s.run(40);
      expect(s.forms(RIFLE.tear)).toHaveLength(1);
      expect(lost(s, far)).toBeGreaterThan(once * 1.2);
    }
  });
});

describe('The grenade launcher', () => {
  it('II: bounces off a wall and goes off on this side of it', () => {
    const s = armed('launcher', 2);
    for (const y of [15, 16, 17, 18, 19, 20, 21]) for (let x = 0; x < 3; x++) s.sim.map.solid.fill(1, y * (s.sim.map.solid.length / 40) + 27 + x, y * (s.sim.map.solid.length / 40) + 28 + x);
    s.run(1, FIRE);
    until(s, () => flying(s, BOUNCED) > 0 || s.sim.bn === 0);
    expect(s.forms(GRENADE.bounce)).toHaveLength(1);
    until(s, () => s.sim.bn === 0);
    expect(s.events.filter((e) => e.t === 'explosion')).toHaveLength(1);
  });
  it('II: whoever is hit gets it right away, and whoever stands far away after a hop', () => {
    for (const [x, hops] of [[1000, 0], [900 + 560, 1]] as const) {
      const s = armed('launcher', 2), z = s.dummy(x, 700);
      s.run(1, FIRE); s.run(100);
      expect(s.forms(GRENADE.bounce)).toHaveLength(hops);
      expect(lost(s, z)).toBeGreaterThan(0);
    }
  });
  it('II B: whoever the grenade runs into takes more, whoever stands beside only the explosion', () => {
    const s = armed('launcher', 10), z = s.dummy(1000, 700), beside = s.dummy(1000, 740);
    s.run(1, FIRE);
    until(s, () => s.forms(GRENADE.direct).length > 0);
    const dmg = 46 * levelPower('launcher', 10);
    expect(lost(s, z)).toBeGreaterThan(dmg * (DIRECT.more + 0.5));
    expect(lost(s, beside)).toBeLessThan(dmg);
    s.run(60);
    expect(s.forms(GRENADE.direct)).toHaveLength(1);
  });
  it('III: four small ones, and those make no more', () => {
    const s = armed('launcher', 11);
    s.dummy(1000, 700);
    s.run(1, FIRE);
    until(s, () => flying(s, SMALL) > 0);
    expect(flying(s, SMALL)).toBe(POPS.most);
    s.run(60);
    expect(s.events.filter((e) => e.t === 'explosion')).toHaveLength(1 + POPS.most);
    // Only the big one hits directly
    expect(s.forms(GRENADE.direct)).toHaveLength(1);
    expect(s.sim.bn).toBe(0);
  });
  it('III B: throws everybody in reach into the air, bosses stay on the ground', () => {
    const s = armed('launcher', 19), z = s.dummy(1000, 700), beside = s.dummy(1010, 750), boss = s.dummy(1040, 660, 1e6, Z_BOSS);
    for (const id of [z, beside, boss]) s.sim.zstun[index(s, id)] = 0;
    s.run(1, FIRE);
    until(s, () => s.forms(GRENADE.high).length > 0);
    expect([z, beside, boss].map((id) => s.sim.zair[index(s, id)]! > 0)).toEqual([true, true, false]);
    expect(s.sim.bn).toBe(0);
  });
  it('IV: every fourth pulls everybody together on every way, then explodes', () => {
    for (const rung of LAST) {
      const s = armed('launcher', rung), a = s.dummy(1200, 700), b = s.dummy(1270, 800);
      s.p.stats.endless = 1;
      s.p.beat[0] = PIT.every - 1;
      s.sim.zstun[index(s, b)] = 0; s.sim.zspd[index(s, b)] = 0;
      expect(modes(s.run(1, FIRE))).toEqual([HOLE]);
      until(s, () => flying(s, OPEN) > 0);
      const i = index(s, b), d = () => Math.hypot(s.sim.zx[i]! - s.sim.bx[0]!, s.sim.zy[i]! - s.sim.by[0]!), before = d();
      expect(s.events.some((e) => e.t === 'explosion')).toBe(false);
      s.run(30);
      expect(d(), `${rung}`).toBeLessThan(before - 15);
      s.run(20);
      expect(s.events.some((e) => e.t === 'explosion')).toBe(true);
      expect(flying(s, SMALL), 'no bomblets out of a hole').toBe(0);
      expect(lost(s, a)).toBeGreaterThan(0);
      expect(modes(s.run(130, FIRE)).slice(0, 2)).toEqual([0, 0]);
    }
  });
});

describe('The minigun', () => {
  it('II: every round sets alight', () => {
    const s = armed('minigun', 2), z = s.dummy(1000, 700);
    expect(new Set(modes(s.run(30, FIRE)))).toEqual(new Set([HOT]));
    expect(s.sim.zburn[index(s, z)]).toBeGreaterThan(0);
  });
  it('II B: backwards one is much faster while firing, ahead and without firing nothing changes', () => {
    const far = (rung: number, mx: number, buttons: number) => { const s = armed('minigun', rung); s.p.stats.endless = 1; walk(s, 20, mx, buttons); const x = s.p.x; walk(s, 40, mx, buttons); return Math.abs(s.p.x - x); };
    expect(far(10, -1, FIRE)).toBeGreaterThan(far(2, -1, FIRE) * 1.4);
    expect(far(10, 1, FIRE)).toBeCloseTo(far(2, 1, FIRE), 3);
    expect(far(10, -1, 0)).toBeCloseTo(far(2, -1, 0), 3);
    const s = armed('minigun', 10);
    expect(new Set(modes(walk(s, 60, -1, FIRE)))).toEqual(new Set([BACKWARDS]));
  });
  it('III: every round pushes them back', () => {
    const pushed = (rung: number) => { const s = armed('minigun', rung), z = s.dummy(1000, 700); s.run(60, FIRE); return s.sim.zx[index(s, z)]! - 1000; };
    expect(pushed(3)).toBeGreaterThan(pushed(2) * 1.6);
    expect(modes(armed('minigun', 11).run(3, FIRE))[0]! & SHOVING).toBe(SHOVING);
  });
  it('III B: the bigger they are, the harder it hits', () => {
    const hit = (type: number) => { const s = armed('minigun', 27), z = s.dummy(1000, 700, 1e6, type); const [m] = modes(s.run(2, FIRE)); s.run(20); expect(m! & HEAVY).toBe(HEAVY); return lost(s, z); };
    expect(giant(14)).toBe(1);
    expect(giant(25)).toBeGreaterThan(1.3);
    expect(hit(Z_BOSS) / hit(0)).toBeCloseTo(giant(44), 1);
  });
  it('IV: every fifty rounds a whirl on every way, and from the first on nothing slows its owner down', () => {
    for (const rung of LAST) {
      const s = armed('minigun', rung), side = s.dummy(900, 780), pace = () => { const x = s.p.y; s.sim.events = []; s.sim.step([{ mx: 0, my: -1, ax: 0, ay: -1, buttons: FIRE }]); return x - s.p.y; };
      s.run(20, FIRE);
      const slow = pace();
      const shots = () => modes(s.events).length;
      until(s, () => shots() >= WHIRL.every, FIRE);
      expect(s.forms(BELT.whirl).filter((e) => e.tier === rung)).toHaveLength(1);
      expect(lost(s, side)).toBeGreaterThan(0);
      expect(pace(), `${rung}`).toBeGreaterThan(slow * 1.6);
    }
  });
  it('from a crate it stays what it is, whatever is carried', () => {
    const count = (tier: number) => { const s = armed('minigun', tier); lend(s.sim, s.p, 'vulcan'); const z = s.dummy(1000, 700); s.run(200, FIRE); return [lost(s, z), s.events.filter((e) => e.t === 'form').length]; };
    expect(count(4)).toEqual(count(1));
    expect(count(28)).toEqual(count(1));
  });
});

describe('The bullet storm', () => {
  const storm = (tier: number, gun: [WeaponId, number] = ['smg', 1]) => { const s = scene('gunner', { weapon: gun, ability: ['storm', tier] }); s.p.weapons[1] = { id: 'pistol', tier: 1 }; s.sim.fillWeapons(s.p); s.run(1); return s; };
  const seconds = (tier: number) => byTier(STORM.seconds, STORM.perTier, tier);
  it('fires plain rounds, as strong as before the guns had levels', () => {
    for (const id of GUNS) for (const tier of [1, 2, 3, 4]) {
      expect(plainPower(id, tier), `${id} ${tier}`).toBeCloseTo(weaponTierFactor(tier));
      expect(levelPower(id, tier)).toBeLessThanOrEqual(plainPower(id, tier));
    }
    for (const id of GUNS) {
      const s = storm(1, [id, 4]);
      s.dummy(1000, 700);
      s.run(1, useOf('storm')); s.run(100);
      expect(s.events.some((e) => e.t === 'form'), id).toBe(false);
      expect(new Set(modes(s.events)), id).toEqual(new Set([STORMING]));
      expect(s.p.beat, id).toEqual([0, 0]);
    }
  });
  it('II: leaves brass that makes people stumble, and only its owner has some', () => {
    const s = storm(2), z = s.dummy(1000, 700);
    s.sim.zstun[index(s, z)] = 0; s.sim.zspd[index(s, z)] = 0;
    s.run(1, useOf('storm'));
    expect(s.sim.zones.map((o) => o.kind)).toEqual(['brass']);
    s.run(180);
    expect(s.forms(TEMPEST.trip).length).toBeGreaterThan(0);
    s.run(60 * 8);
    expect(s.sim.zones).toEqual([]);
  });
  it('III: gets faster until the end', () => {
    const s = storm(3);
    s.run(1, useOf('storm'));
    const early = modes(s.run(60)).length;
    until(s, () => s.p.storm < 1.05);
    expect(modes(s.run(60)).length).toBeGreaterThan(early * 1.2);
  });
  it('III: a gun that cannot get faster hits harder instead', () => {
    expect(crescendo(2, 1)).toEqual({ pace: 1, share: 1 });
    expect(crescendo(3, 0).pace).toBeCloseTo(1 + CRESCENDO.more);
    const s = storm(3, ['minigun', 1]);
    s.run(1, useOf('storm'));
    const first = s.sim.bdmg[0]!;
    until(s, () => s.p.storm < 0.2);
    let most = 0;
    for (let i = 0; i < s.sim.bn; i++) most = Math.max(most, s.sim.bdmg[i]!);
    expect(s.p.weaponCd[0]).toBeLessThanOrEqual(MIN_COOLDOWN);
    expect(most / first).toBeGreaterThan(1.25);
  });
  it('IV: drives them around to where the gunner looks', () => {
    const s = storm(4), z = s.dummy(900, 580), i = index(s, z);
    s.sim.zstun[i] = 0; s.sim.zspd[i] = 0;
    s.run(1, useOf('storm')); s.run(200);
    expect(s.sim.zx[i]! - 900).toBeGreaterThan(30);
  });
  it('V: what hits nobody waits, never too many, and comes back at once', () => {
    const s = storm(5), z = s.dummy(900 + 200, 1600, 1e6, Z_BOSS);
    s.run(1, useOf('storm'));
    let most = 0;
    for (let n = 0; n < seconds(5) * 60 - 2; n++) { s.run(1); most = Math.max(most, flying(s, STORMING + STILL)); }
    expect(most).toBe(FINALE.most);
    expect(s.sim.bn).toBeLessThan(MAX_BULLETS / 8);
    // Somebody comes in between
    const i = index(s, z);
    s.sim.zx[i] = 1050; s.sim.zy[i] = 700;
    s.run(8);
    expect(s.forms(TEMPEST.back)).toHaveLength(0);
    s.run(24);
    expect(s.forms(TEMPEST.back)).toHaveLength(1);
    expect(flying(s, STORMING + STILL)).toBe(0);
    s.run(60);
    expect(s.sim.bn).toBe(0);
    expect(lost(s, z)).toBeGreaterThan(0);
  });
  it('V: nothing stays in the air when the gunner falls', () => {
    const s = storm(5);
    s.run(1, useOf('storm')); s.run(100);
    expect(flying(s, STORMING + STILL)).toBeGreaterThan(5);
    s.p.alive = false;
    // The run would be over with that, only the bullets go on
    for (let n = 0; n < 60; n++) (s.sim as unknown as { stepBullets: () => void }).stepBullets();
    expect(s.sim.bn).toBe(0);
  });
  it('shows the rounds of somebody else as those of a storm', () => {
    const s = storm(5), { sim } = s;
    sim.replica = true;
    sim.replayEvent({ t: 'shot', x: 900, y: 700, a: 0, weapon: 'smg', player: 0, mode: STORMING });
    expect([sim.bsource[0], sim.blevel[0], sim.bmode[0]]).toEqual([SOURCE.storm, 5, STORMING]);
  });
  it('is the same for everybody who calculates it', () => {
    const run = () => { const s = storm(5); for (let n = 0; n < 20; n++) s.dummy(900 + Math.cos(n) * 200, 700 + Math.sin(n) * 200, 200); s.run(1, useOf('storm')); s.run(500); return [s.sim.bn, s.sim.zn, s.p.damage]; };
    expect(run()).toEqual(run());
  });
});
