import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { MIN_COOLDOWN, STORM, Z_BOSS, byTier, capacity, levelPower, plainPower, weaponTierFactor, type WeaponId } from '../../../src/sim/content';
import { lend } from '../../../src/sim/crates';
import {
  BEAM, BELT, BLAST, BOUNCED, CLAP, CRESCENDO, DOUBLE, FINALE, GRENADE, HOLE, HORNET, HOT, LANCE, OPEN, PIT, POPS, RIFLE, SEAM, SLAM, SMALL, SMG, STACK, STEADY, STILL, STITCH, STRAY, SWARM, TEMPEST, WARM, WHIRL,
  braced, crescendo, spotted, stacked,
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
const flying = (s: Scene, mode: number) => { let n = 0; for (let i = 0; i < s.sim.bn; i++) if (s.sim.bmode[i] === mode) n++; return n; };
const until = (s: Scene, done: () => boolean, buttons = 0, most = 1200) => { for (let n = 0; n < most && !done(); n++) s.run(1, buttons); expect(done()).toBe(true); };
const index = (s: Scene, id: number) => { for (let i = 0; i < s.sim.zn; i++) if (s.sim.zid[i] === id) return i; return -1; };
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
    for (const id of GUNS) for (const tier of [2, 3, 4]) {
      const s = armed(id, tier);
      s.p.stats.endless = 1;
      for (let n = 0; n < 400; n++) { const had = s.sim.bn; s.run(1, FIRE); expect(s.sim.bn - had, `${id} ${tier}`).toBeLessThanOrEqual(8); }
    }
  });
  it('go on in the same way after saving in the middle of it', () => {
    for (const id of GUNS) {
      const s = armed(id, 4);
      for (let n = 0; n < 8; n++) s.dummy(1000 + n * 28, 690 + (n % 3) * 12, 400);
      s.run(150, FIRE);
      const other = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))) as unknown)!;
      expect(other, id).toBeTruthy();
      for (let n = 0; n < 200; n++) for (const sim of [s.sim, other]) { sim.events = []; sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }]); }
      expect([other.bn, other.zn, other.players[0]!.beat, other.players[0]!.damage], id).toEqual([s.sim.bn, s.sim.zn, s.p.beat, s.p.damage]);
    }
  });
  it('hurt nobody in the prediction of a client', () => {
    for (const id of GUNS) {
      const s = armed(id, 4), row = [0, 1, 2, 3].map((n) => s.dummy(1000 + n * 30, 700));
      s.sim.replica = true;
      const before = row.map(s.hp), marks = row.map((z) => s.sim.zmark[index(s, z)]);
      for (let n = 0; n < 300; n++) { s.sim.predict(0, { mx: 0, my: 0, ax: 1, ay: 0, buttons: FIRE }, false); s.sim.stepReplica(new Set([0])); }
      expect(row.map(s.hp), id).toEqual(before);
      expect(row.map((z) => s.sim.zmark[index(s, z)]), id).toEqual(marks);
      expect(s.sim.zones, id).toEqual([]);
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
  it('III: what was left comes out two at a time, at most ten', () => {
    for (const [left, twos] of [[4, 4], [25, STACK.most], [0, 0]] as const) {
      const s = armed('smg', 3);
      s.p.ammo[0] = left;
      s.run(1, left ? BTN_RELOAD : 0);
      until(s, () => s.p.reload <= 0 && s.p.ammo[0] === capacity('smg', 3));
      expect(stacked(s.p, 0)).toBe(twos);
      const shots = modes(s.run(150, FIRE));
      expect(shots.filter((m) => m & DOUBLE)).toHaveLength(twos);
      expect(shots.slice(0, twos).every((m) => m & DOUBLE)).toBe(true);
    }
  });
  it('IV: every tenth round is a hornet that stings the same one three times', () => {
    const s = armed('smg', 4), z = s.dummy(1080, 760);
    const shots = modes(s.run(70, FIRE));
    expect(shots.indexOf(HORNET)).toBe(SWARM.every - 1);
    s.run(150);
    // It is off the line, so nothing else hits it
    expect(s.forms(SMG.sting)).toHaveLength(SWARM.stings);
    expect(lost(s, z)).toBeGreaterThan(0);
    expect(flying(s, HORNET)).toBe(0);
  });
});

describe('The shotgun', () => {
  it('II: the first shell after loading it from empty is the hard one', () => {
    const s = armed('shotgun', 2);
    until(s, () => s.p.ammo[0] === 0, FIRE);
    expect(modes(s.events)).not.toContain(SLAM);
    until(s, () => s.p.ammo[0] === capacity('shotgun', 2));
    const x = s.p.x;
    expect(modes(s.run(1, FIRE))).toEqual([SLAM]);
    s.run(20);
    expect(x - s.p.x).toBeGreaterThan(15);
    expect(modes(s.run(50, FIRE))).toEqual([0]);
  });
  it('II: topping it up is not enough', () => {
    const s = armed('shotgun', 2);
    s.p.ammo[0] = 4;
    s.run(1, BTN_RELOAD);
    until(s, () => s.p.ammo[0] === capacity('shotgun', 2));
    expect(modes(s.run(1, FIRE))).toEqual([0]);
  });
  it('III: whoever has somebody behind them lies down, whoever has nobody does not', () => {
    for (const behind of [true, false]) {
      const s = armed('shotgun', 3), z = s.dummy(1000, 700);
      if (behind) s.dummy(1045, 700);
      s.sim.zstun[index(s, z)] = 0;
      s.run(1, FIRE);
      until(s, () => s.hp(z) < 1e6);
      expect(s.forms(BLAST.wall).length > 0).toBe(behind);
      expect(s.sim.zstun[index(s, z)]! > 0.4).toBe(behind);
    }
  });
  it('IV: five pellets on one make it thunder, and hurt whoever stands behind', () => {
    const s = armed('shotgun', 4), z = s.dummy(950, 700), far = s.dummy(1120, 700);
    s.run(1, FIRE);
    until(s, () => s.forms(BLAST.thunder).length > 0);
    expect(flying(s, STRAY)).toBe(CLAP.on);
    s.run(60);
    expect(s.forms(BLAST.thunder)).toHaveLength(1);
    expect(lost(s, z)).toBeGreaterThan(0);
    expect(lost(s, far)).toBeGreaterThan(0);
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
  it('III: it gets stronger with every body, up to a limit', () => {
    const s = armed('rifle', 3), row = [0, 1, 2, 3, 4].map((n) => s.dummy(980 + n * 50, 700));
    s.run(1, FIRE); s.run(40);
    const hits = row.map((z) => lost(s, z));
    hits.slice(1).forEach((h, i) => expect(h / hits[i]!).toBeCloseTo(1.25));
    expect([1, 2, 3].map((k) => s.forms(k).length)).toEqual([1, 1, 1]);
  });
  it('IV: standing still braces it, walking does not', () => {
    const s = armed('rifle', 4), far = s.dummy(1700, 700);
    s.run(Math.round(LANCE.seconds * 60) - 5);
    expect(braced(s.p, 0)).toBe(false);
    s.run(6);
    expect(braced(s.p, 0)).toBe(true);
    s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons: 0 }]);
    expect(braced(s.p, 0)).toBe(false);
    s.run(45);
    expect(modes(s.run(1, FIRE))).toEqual([BEAM]);
    s.run(40);
    const once = lost(s, far);
    expect(once).toBeGreaterThan(0);
    expect(s.forms(RIFLE.seam)).toHaveLength(1);
    expect(flying(s, SEAM)).toBe(1);
    s.run(40);
    expect(s.forms(RIFLE.tear)).toHaveLength(1);
    expect(lost(s, far)).toBeGreaterThan(once * 1.2);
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
  it('II: whoever is hit gets it right away', () => {
    const s = armed('launcher', 2), z = s.dummy(1000, 700);
    s.run(1, FIRE); s.run(30);
    expect(s.forms(GRENADE.bounce)).toHaveLength(0);
    expect(lost(s, z)).toBeGreaterThan(0);
  });
  it('III: four small ones, and those make no more', () => {
    const s = armed('launcher', 3);
    s.dummy(1000, 700);
    s.run(1, FIRE);
    until(s, () => flying(s, SMALL) > 0);
    expect(flying(s, SMALL)).toBe(POPS.most);
    s.run(60);
    expect(s.events.filter((e) => e.t === 'explosion')).toHaveLength(1 + POPS.most);
    expect(s.sim.bn).toBe(0);
  });
  it('IV: every fourth pulls everybody together, then explodes', () => {
    const s = armed('launcher', 4), a = s.dummy(1200, 700), b = s.dummy(1270, 800);
    s.p.stats.endless = 1;
    s.p.beat[0] = PIT.every - 1;
    s.sim.zstun[index(s, b)] = 0; s.sim.zspd[index(s, b)] = 0;
    expect(modes(s.run(1, FIRE))).toEqual([HOLE]);
    until(s, () => flying(s, OPEN) > 0);
    const i = index(s, b), d = () => Math.hypot(s.sim.zx[i]! - s.sim.bx[0]!, s.sim.zy[i]! - s.sim.by[0]!), before = d();
    expect(s.events.some((e) => e.t === 'explosion')).toBe(false);
    s.run(30);
    expect(d()).toBeLessThan(before - 15);
    s.run(20);
    expect(s.events.some((e) => e.t === 'explosion')).toBe(true);
    expect(lost(s, a)).toBeGreaterThan(0);
    expect(modes(s.run(130, FIRE)).slice(0, 2)).toEqual([0, 0]);
  });
});

describe('The minigun', () => {
  it('II: glows after a while and sets alight, and cools down in a pause', () => {
    const s = armed('minigun', 2), z = s.dummy(1000, 700);
    const shots = modes(s.run(120, FIRE));
    expect(shots.indexOf(HOT)).toBe(WARM.rounds);
    expect(s.sim.zburn[index(s, z)]).toBeGreaterThan(0);
    s.run(30);
    expect(modes(s.run(1, FIRE))).toEqual([0]);
  });
  it('III: shoots acid out of the air in front, not behind', () => {
    const s = armed('minigun', 3), at = (x: number) => ({ id: x, x, y: 700, px: x, py: 700, vx: 0, vy: 0, life: 9, damage: 1 });
    s.sim.shots = [at(1080), at(720)];
    s.run(10, FIRE);
    expect(s.sim.shots.map((o) => o.x)).toEqual([720]);
    expect(s.forms(BELT.ping)).toHaveLength(1);
  });
  it('IV: every fifty rounds a whirl, and from the first on nothing slows its owner down', () => {
    const s = armed('minigun', 4), side = s.dummy(900, 780), pace = () => { const x = s.p.y; s.sim.events = []; s.sim.step([{ mx: 0, my: -1, ax: 0, ay: -1, buttons: FIRE }]); return x - s.p.y; };
    s.run(20, FIRE);
    const slow = pace();
    const shots = () => modes(s.events).length;
    until(s, () => shots() >= WHIRL.every, FIRE);
    expect(s.forms(BELT.whirl)).toHaveLength(1);
    expect(lost(s, side)).toBeGreaterThan(0);
    expect(pace()).toBeGreaterThan(slow * 1.6);
  });
  it('from a crate it stays what it is, whatever is carried', () => {
    const count = (tier: number) => { const s = armed('minigun', tier); lend(s.sim, s.p, 'vulcan'); const z = s.dummy(1000, 700); s.run(200, FIRE); return [lost(s, z), s.events.filter((e) => e.t === 'form').length]; };
    expect(count(4)).toEqual(count(1));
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
