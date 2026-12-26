import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { SHIELD, Z_BRUTE, ZONES, type AbilityId, type WeaponId } from '../../../src/sim/content';
import { knight } from '../../../src/sim/kits/knight';
import { raised, shieldOf, thrown } from '../../../src/sim/kits/shield';
import { BUCKLER, KITE, LOOPHOLE_SHARE, RUSH, SPIKED, TAUNTED, TOWER, courage, planted, quick, stored, throwable, wayBack } from '../../../src/sim/levels/shields';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_SECONDARY, Sim, TICK } from '../../../src/sim/sim';
import { zoneArmor } from '../../../src/sim/units';
import { checkLevels } from './check';
import { FIRE, scene, type Scene } from './scene';

checkLevels('shields', []);

const RAISE = BTN_SECONDARY;
/** A knight with a sword of level I, this shield, and nobody invulnerable */
function holding(id: WeaponId, tier: number, ability?: [AbilityId, number]): Scene {
  const s = scene('knight', { ability });
  s.p.weapons = [{ id: 'sword', tier: 1 }, { id, tier }];
  s.sim.fillWeapons(s.p);
  knight.wave!(s.sim, s.p);
  s.sim.god = false;
  s.p.stats.maxHp = s.p.hp = 1000;
  s.p.stats.regen = 0;
  // Whatever is held when a wave begins does not count as pressed
  s.run(1);
  return s;
}
const at = (s: Scene, id: number) => s.sim.zid.subarray(0, s.sim.zn).indexOf(id);
/** Zombie id bites */
const bite = (s: Scene, id: number, damage = 10) => { const i = at(s, id); s.p.invuln = 0; s.sim.hurtPlayer(s.p, damage, s.sim.zx[i]!, s.sim.zy[i]!); };
/** Raised just now, so that a bite is blocked perfectly */
const perfect = (s: Scene, id: number) => { s.p.raise = TICK; bite(s, id); };
const kill = (s: Scene, id: number) => { s.sim.events = []; s.sim.hurtZombie(at(s, id), 1e9, 1, 0, 0, false, false, 0); s.events.push(...s.sim.events); };
const lost = (s: Scene, id: number) => 1e6 - s.hp(id);
/** The same as somebody else's browser: everything through the wire */
const snapshot = (s: Scene) => decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: s.events, own: new Set() }));

describe('Buckler', () => {
  it('II: after a perfect block the sword strikes at once, and the pause after that is half as long', () => {
    const pause = (tier: number) => {
      const s = holding('buckler', tier), id = s.dummy(935, 700);
      s.p.weaponCd[0] = 0.4;
      perfect(s, id);
      s.run(1, FIRE);
      const struck = s.events.some((e) => e.t === 'swing');
      s.run(1);
      return { struck, cd: s.p.weaponCd[0], left: quick(s.p.beat[1]) };
    };
    expect(pause(1).struck).toBe(false);
    const { struck, cd, left } = pause(2);
    expect([struck, left]).toEqual([true, false]);
    const plain = holding('buckler', 2);
    plain.run(2, FIRE);
    expect(cd).toBeLessThan(plain.p.weaponCd[0] * 0.65);
  });
  it('III: letting go right after a perfect block throws it at three and it comes back', () => {
    const s = holding('buckler', 3), ids = [935, 1040, 1150, 1250].map((x) => s.dummy(x, 700));
    perfect(s, ids[0]!);
    s.run(2, RAISE);
    s.run(1);
    expect(thrown(s.p)).toBe(true);
    // Away: nobody can raise it
    s.run(10, RAISE);
    expect(raised(s.p)).toBe(false);
    s.run(40);
    expect(ids.map((id) => lost(s, id) > 0)).toEqual([true, true, true, false]);
    expect([s.forms(BUCKLER.leg).length, s.forms(BUCKLER.back).length]).toEqual([3, 1]);
    s.run(2, RAISE);
    expect(raised(s.p)).toBe(true);
  });
  it('III: a while later, without anybody there, or at level II it stays on the arm', () => {
    for (const [tier, wait, x] of [[3, 40, 935], [2, 2, 935], [3, 2, 1500]] as const) {
      const s = holding('buckler', tier), id = s.dummy(935, 700);
      perfect(s, id);
      s.sim.zx[at(s, id)] = x;
      s.run(wait, RAISE); s.run(3);
      expect(s.forms(BUCKLER.leg), `${tier} ${wait} ${x}`).toEqual([]);
    }
  });
  it('IV: every stored block makes the waves of a throw stronger, three at most', () => {
    const waves = (blocks: number) => {
      const s = holding('buckler', 4), id = s.dummy(935, 700), other = s.dummy(935, 755);
      for (let n = 0; n < blocks; n++) perfect(s, id);
      expect(stored(s.p.beat[1])).toBe(Math.min(3, blocks));
      s.sim.zy[at(s, other)] = 755;
      s.run(2, RAISE); s.run(9);
      return { hurt: lost(s, other), rings: s.forms(BUCKLER.ring + Math.min(3, blocks)).length };
    };
    const [one, three, five] = [waves(1), waves(3), waves(5)];
    expect(one.rings).toBeGreaterThan(0);
    expect(three.hurt / one.hurt).toBeCloseTo(3, 0);
    expect(five.hurt).toBeCloseTo(three.hurt, 5);
  });
});

describe('Kite shield', () => {
  it('II: whoever stands behind it takes a fifth less, and only as long as it is raised', () => {
    const sim = new Sim(5, 2, { characters: ['knight', 'survivor'] }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]];
    p.weapons[1] = { id: 'kite', tier: 2 };
    p.face = 0; p.x = 900; p.y = o.y = 700;
    const hurt = (x: number, raise: number) => { o.x = x; o.hp = o.stats.maxHp; o.invuln = 0; p.raise = raise; return sim.hurtPlayer(o, 20, x - 10, 700); };
    const full = hurt(820, 0);
    expect(hurt(820, 1) / full).toBeCloseTo(0.8, 2);
    expect(hurt(980, 1) / full).toBeCloseTo(1, 2);
    expect(hurt(700, 1) / full).toBeCloseTo(1, 2);
  });
  it('III: standing still for a second plants it, then nothing pushes and biters fall back twice as far', () => {
    const push = (ticks: number) => {
      const s = holding('kite', 3), id = s.dummy(935, 700);
      s.run(ticks, RAISE);
      const { x } = s.p;
      s.sim.zkx[at(s, id)] = 0;
      bite(s, id);
      const far = s.sim.zkx[at(s, id)]!;
      s.p.invuln = 0;
      s.sim.hurtPlayer(s.p, 5, 880, 700); // from behind
      s.run(20, RAISE);
      return { far, moved: s.p.x - x, planted: planted(s.p.beat[1]) };
    };
    const before = push(30), after = push(70);
    expect([before.moved > 3, after.moved, after.planted]).toEqual([true, 0, true]);
    expect(after.far / before.far).toBeCloseTo(2, 1);
  });
  it('IV: what a planted shield has blocked leaves as a lion, the fuller the harder', () => {
    const lion = (bites: number) => {
      const s = holding('kite', 4), id = s.dummy(935, 700), far = s.dummy(1120, 700), behind = s.dummy(800, 700);
      s.run(70, RAISE);
      for (let n = 0; n < bites; n++) bite(s, id, 40);
      const full = courage(s.p.beat[1]);
      s.run(2);
      expect(lost(s, behind)).toBe(0);
      return { hurt: lost(s, far), full, seen: s.forms(KITE.lion).length };
    };
    const [none, two, four] = [lion(0), lion(2), lion(4)];
    expect([none.seen, none.hurt, two.seen]).toEqual([0, 0, 1]);
    expect(four.full).toBeGreaterThan(two.full);
    expect(four.hurt).toBeGreaterThan(two.hurt * 1.5);
  });
});

describe('Spiked shield', () => {
  it('II: a spike stays in whoever bites it and hurts for three seconds', () => {
    const s = holding('spiked', 2), id = s.dummy(935, 700);
    s.run(20, RAISE);
    bite(s, id);
    const first = lost(s, id);
    s.sim.zx[at(s, id)] = 1100;
    s.run(150);
    const later = lost(s, id);
    s.run(120);
    expect(later).toBeGreaterThan(first);
    const rest = lost(s, id);
    s.run(120);
    expect(lost(s, id)).toBe(rest);
  });
  it('III: the eighth blocked bite shoots seven spikes ahead', () => {
    const s = holding('spiked', 3), id = s.dummy(935, 700), far = s.dummy(1080, 700);
    s.run(20, RAISE);
    for (let n = 0; n < 7; n++) bite(s, id, 0.1);
    expect(s.sim.bn).toBe(0);
    bite(s, id, 0.1);
    expect(s.sim.bn).toBe(7);
    s.sim.zx[at(s, id)] = 1500;
    s.run(30, RAISE);
    expect(lost(s, far)).toBeGreaterThan(0);
  });
  it('IV: the bash shuts one in, and those around it take a third of what is done to them', () => {
    const s = holding('spiked', 4, ['bash', 1]), id = s.dummy(960, 700), next = s.dummy(960, 775);
    s.run(1, BTN_ABILITY1);
    expect(s.forms(SPIKED.shut)).toHaveLength(1);
    s.run(20);
    const before = lost(s, next);
    s.sim.hurtZombie(at(s, id), 300, 0, 0, 0, false, false, 0);
    s.run(1);
    expect(lost(s, next) - before).toBeGreaterThanOrEqual(100);
    expect(lost(s, next) - before).toBeLessThan(115);
    s.run(120);
    expect(s.forms(SPIKED.open)).toHaveLength(1);
  });
  it('IV: also when they die in there', () => {
    const s = holding('spiked', 4, ['bash', 1]), id = s.dummy(960, 700, 600), next = s.dummy(960, 775);
    s.run(1, BTN_ABILITY1);
    s.run(5);
    const before = lost(s, next);
    kill(s, id);
    s.run(1);
    expect(lost(s, next)).toBeGreaterThan(before + 100);
    expect(s.forms(SPIKED.open)).toHaveLength(1);
  });
});

describe('Tower shield', () => {
  it('II: the raised shield slows the other hand less', () => {
    const cuts = (tier: number) => { const s = holding('tower', tier); s.run(300, FIRE | RAISE); return s.events.filter((e) => e.t === 'swing').length; };
    expect(cuts(2)).toBeGreaterThan(cuts(1));
  });
  it('II: a shot of a friend that comes out through it is stronger, once, and no other', () => {
    const sim = new Sim(5, 2, { characters: ['knight', 'survivor'] }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]];
    sim.map.solid.fill(0); sim.barrels = []; sim.crates = []; sim.toSpawn = 0;
    sim.spawnZombie(0, 100, 100, 0);
    sim.god = true;
    p.weapons[1] = { id: 'tower', tier: 2 };
    p.x = 900; p.y = 700; p.guard = 100; o.x = 700; o.y = 400;
    const shot = (x: number, y: number, a: number, buttons: number) => {
      sim.bn = 0;
      sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons }, { mx: 0, my: 0, buttons: 0 }]);
      sim.spawnBullet(x, y, a, 600, 1, 10, 0, 0, 0, 1, false, false, 0);
      for (let n = 0; n < 20; n++) sim.step([{ mx: 0, my: 0, ax: 1, ay: 0, buttons }, { mx: 0, my: 0, buttons: 0 }]);
      return sim.bdmg[0]! / 10;
    };
    expect(shot(820, 700, 0, RAISE)).toBeCloseTo(LOOPHOLE_SHARE, 5);
    expect(shot(820, 700, 0, 0)).toBe(1);
    expect(shot(820, 640, 0, RAISE)).toBe(1);
    expect(shot(980, 700, Math.PI, RAISE)).toBe(1);
  });
  it('III: where the bash ends it falls on whoever stands ahead', () => {
    const stunned = (tier: number) => {
      const s = holding('tower', tier, ['bash', 1]), id = s.dummy(1115, 700);
      s.run(1, BTN_ABILITY1); s.sim.zstun[at(s, id)] = 0.02; s.run(16);
      return { hurt: lost(s, id) > 0, stun: s.sim.zstun[at(s, id)]! > 1, seen: s.forms(TOWER.bridge).length };
    };
    expect(stunned(2)).toEqual({ hurt: false, stun: false, seen: 0 });
    expect(stunned(3)).toEqual({ hurt: true, stun: true, seen: 1 });
  });
  it('IV: after two seconds walls stand on both sides, and they stay for six when the knight has gone', () => {
    const s = holding('tower', 4), walls = () => s.sim.units.filter((u) => u.kind === 'rampart');
    s.run(115, RAISE);
    expect(walls()).toHaveLength(0);
    s.run(300, RAISE);
    expect(walls()).toHaveLength(4);
    expect(walls().filter((u) => u.y < 700)).toHaveLength(2);
    expect(s.p.x).toBeCloseTo(900, 0);
    s.p.x = 1200;
    s.run(5 * 60);
    expect(walls()).toHaveLength(4);
    s.run(70);
    expect(walls()).toHaveLength(0);
  });
});

describe('Shield bash', () => {
  const rush = (tier: number) => holding('buckler', 1, ['bash', tier]);
  it('II: the first strike after it goes all around and hits harder, and only that one', () => {
    const s = rush(2);
    s.run(1, BTN_ABILITY1); s.run(20);
    expect(s.p.follow).toBeGreaterThan(0);
    const back = s.dummy(s.p.x - 50, 700);
    s.run(1, FIRE);
    const first = lost(s, back);
    expect(first).toBeGreaterThan(0);
    expect(s.p.follow).toBe(0);
    s.run(60, FIRE);
    expect(lost(s, back)).toBe(first);
  });
  it('II: a sword with a row ends it with the whirl', () => {
    const s = rush(2);
    s.p.weapons[0] = { id: 'sword', tier: 2 };
    s.run(1, BTN_ABILITY1); s.run(20); s.run(1, FIRE);
    expect(s.events.find((e) => e.t === 'swing')).toMatchObject({ mode: 1 });
    // A second later it is an ordinary cut
    const late = rush(2);
    late.p.weapons[0] = { id: 'sword', tier: 2 };
    late.run(1, BTN_ABILITY1); late.run(90); late.run(1, FIRE);
    expect(late.events.find((e) => e.t === 'swing')).not.toHaveProperty('mode');
  });
  it('III: they fall against each other, three rows deep', () => {
    const s = rush(3);
    const ids = [0, 1, 2, 3, 4].map((n) => s.dummy(960, 700 + n * 42));
    s.sim.hurtZombie(at(s, ids[4]!), 0, 0, 0, 0, false, false, 0);
    s.run(1, BTN_ABILITY1);
    // The first two stand in the way themselves
    const hit = ids.map((id) => lost(s, id) > 0);
    expect(hit[0]).toBe(true);
    expect(Math.max(...s.forms(RUSH.fall).map((e) => e.n))).toBeLessThanOrEqual(3);
    expect(s.forms(RUSH.fall).length).toBeGreaterThanOrEqual(2);
    const before = rush(2);
    before.dummy(960, 700); const far = before.dummy(960, 784);
    before.run(1, BTN_ABILITY1);
    expect(lost(before, far)).toBe(0);
  });
  it('IV: nothing throws the knight back, only a second press does, to where it is shown', () => {
    const s = rush(4);
    s.run(1, BTN_ABILITY1); s.run(30);
    const { x } = s.p;
    expect(x).toBeGreaterThan(1050);
    expect(wayBack(s.p)).toEqual({ x: 900, y: 700 });
    s.run(1, BTN_ABILITY1); s.run(30);
    expect(Math.abs(s.p.x - 900)).toBeLessThan(14);
    expect(wayBack(s.p)).toBeNull();
    // Once, and not later than a second
    s.run(1, BTN_ABILITY1); s.run(20);
    expect(Math.abs(s.p.x - 900)).toBeLessThan(14);
    const late = rush(4);
    late.run(1, BTN_ABILITY1); late.run(90);
    const there = late.p.x;
    late.run(1, BTN_ABILITY1); late.run(20);
    expect(late.p.x).toBe(there);
  });
  it('IV: a brute or a wall in the way makes the shield whole, open ground does not', () => {
    const guard = (what: 'brute' | 'wall' | 'nothing') => {
      const s = rush(4), full = shieldOf(s.p)!.max;
      s.p.guard = 5;
      if (what === 'brute') s.dummy(990, 700, 1e6, Z_BRUTE);
      if (what === 'wall') for (let y = 650; y < 760; y += 10) s.sim.map.solid[Math.floor(y / 50) * Math.round(s.sim.map.solid.length / 40) + 19] = 1;
      s.run(1, BTN_ABILITY1);
      if (what === 'wall') { s.p.x = 930; s.p.dash = 0; }
      s.run(20);
      return s.p.guard > full * 0.9;
    };
    expect([guard('brute'), guard('wall'), guard('nothing')]).toEqual([true, true, false]);
  });
  it('V: a ram goes on where it ends and leaves a lane on which friends are faster', () => {
    const s = rush(5), far = s.dummy(1290, 700);
    s.sim.zstun[at(s, far)] = 0;
    s.run(1, BTN_ABILITY1); s.run(22);
    expect(s.forms(RUSH.gate)).toHaveLength(1);
    expect(lost(s, far)).toBeGreaterThan(0);
    expect(s.sim.zstun[at(s, far)]).toBeGreaterThan(0.5);
    expect(s.sim.zones.filter((z) => z.kind === 'lane').length).toBeGreaterThan(3);
    expect(s.p.slow).toBe(-ZONES.lane.hastens);
    s.run(60 * 5);
    expect(s.p.slow).toBe(0);
  });
  it('a level I bash leaves nothing behind', () => {
    const s = rush(1);
    s.run(1, BTN_ABILITY1); s.run(25);
    expect([s.p.follow, s.events.filter((e) => e.t === 'form')]).toEqual([0, []]);
  });
});

describe('Taunt', () => {
  const call = (tier: number) => holding('buckler', 1, ['taunt', tier]);
  it('II: they bite each other', () => {
    const hurt = (tier: number) => {
      const s = call(tier), ids = Array.from({ length: 6 }, (_, n) => s.dummy(1050 + (n % 3) * 24, 690 + Math.floor(n / 3) * 24));
      s.sim.god = true;
      s.run(1, BTN_ABILITY2);
      for (let n = 0; n < 60; n++) { s.sim.zstun.fill(0, 0, s.sim.zn); s.run(1); }
      return ids.reduce((sum, id) => sum + lost(s, id), 0);
    };
    expect(hurt(1)).toBe(0);
    expect(hurt(2)).toBeGreaterThan(0);
  });
  it('III: beating the strongest one makes the shield whole, also a broken one', () => {
    const s = call(3), weak = s.dummy(1000, 700, 50), strong = s.dummy(1050, 700, 900);
    s.run(1, BTN_ABILITY2);
    expect(s.forms(TAUNTED.duel)).toHaveLength(1);
    s.p.guard = -SHIELD.broken;
    kill(s, weak);
    expect(s.p.guard).toBeLessThan(0);
    kill(s, strong);
    expect(s.p.guard).toBe(shieldOf(s.p)!.max);
    expect(s.forms(TAUNTED.won)).toHaveLength(1);
  });
  it('IV: a point of armour for everyone who comes, ten at most', () => {
    const armour = (tier: number, many: number) => { const s = call(tier); for (let n = 0; n < many; n++) s.dummy(1000 + n * 3, 640); s.run(1, BTN_ABILITY2); return zoneArmor(s.sim, s.p); };
    expect([armour(3, 5), armour(4, 0), armour(4, 5), armour(4, 30)]).toEqual([ZONES.challenge.armor, ZONES.challenge.armor, ZONES.challenge.armor + 5, ZONES.challenge.armor + 10]);
  });
  it('V: the banner stays where it was called, and friends near it share the armour and hit harder', () => {
    const sim = new Sim(5, 2, { characters: ['knight', 'survivor'] }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]], still = { mx: 0, my: 0, buttons: 0 };
    p.abilities[1] = { id: 'taunt', tier: 5 };
    p.x = 900; p.y = o.y = 700; o.x = 960;
    const before = sim.damageOf(o, 10, 'ranged');
    sim.step([still, still]);
    sim.step([{ ...still, buttons: BTN_ABILITY2 }, still]);
    expect(zoneArmor(sim, o)).toBe(zoneArmor(sim, p));
    expect(sim.damageOf(o, 10, 'ranged')).toBeGreaterThan(before);
    p.x = 1300;
    sim.step([still, still]);
    expect(sim.zones.find((z) => z.kind === 'banner')!.x).toBeCloseTo(900, 0);
    o.x = 1300;
    expect(zoneArmor(sim, o)).toBe(0);
  });
});

describe('Shields online', () => {
  it('clients and saves know what a shield has stored and where a bash began', () => {
    const s = holding('buckler', 4, ['bash', 4]), id = s.dummy(935, 700);
    perfect(s, id); perfect(s, id);
    s.p.raise = 0;
    s.run(1, BTN_ABILITY1); s.run(20);
    const [there] = snapshot(s).players, [loaded] = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!.players;
    for (const o of [there!, loaded!]) {
      expect(stored(o.beat[1])).toBe(2);
      expect([o.backX, o.backY, o.spring, o.follow].map((v) => Math.round(v * 100))).toEqual([s.p.backX, s.p.backY, s.p.spring, s.p.follow].map((v) => Math.round(v * 100)));
    }
  });
  it('a client predicts the way back, but never touches health or anybody else', () => {
    const s = holding('kite', 4, ['bash', 5]), id = s.dummy(1000, 700);
    s.sim.replica = true;
    s.run(1, BTN_ABILITY1); s.run(20); s.run(1, BTN_ABILITY1); s.run(20);
    expect(Math.abs(s.p.x - 900)).toBeLessThan(14);
    expect([lost(s, id), s.sim.zones.length, s.p.hp]).toEqual([0, 0, 1000]);
  });
  it('the disc cannot be thrown again and again', () => {
    const s = holding('buckler', 3), id = s.dummy(935, 700);
    perfect(s, id);
    s.run(1, RAISE); s.run(1);
    expect(throwable(s.p.beat[1])).toBe(0);
  });
});
