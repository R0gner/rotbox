import { describe, expect, it } from 'vitest';
import { Writer, decodeSnapshot, encodeSnapshot } from '../../../src/net/protocol';
import { SHIELD, Z_BRUTE, ZONES, type AbilityId, type WeaponId } from '../../../src/sim/content';
import { knight } from '../../../src/sim/kits/knight';
import { raised, shieldOf, thrown } from '../../../src/sim/kits/shield';
import { BUCKLER, KITE, RUSH, SPIKED, TAUNTED, TOWER, bristling, charged, courage, planted, quick, spare, throwable, tuned, wayBack } from '../../../src/sim/levels/shields';
import { climber } from '../../../src/sim/rung';
import { loadSim, saveSim } from '../../../src/sim/save';
import { BTN_ABILITY1, BTN_ABILITY2, BTN_SECONDARY, Sim, TICK, type Player } from '../../../src/sim/sim';
import { zoneArmor } from '../../../src/sim/units';
import { beatOf } from '../../../src/sim/levels/toolbox';
import { checkLevels } from './check';
import { FIRE, scene, type Scene } from './scene';

checkLevels('shields', []);

const RAISE = BTN_SECONDARY;
/** A knight with a sword of level I, this shield (a rung, see src/sim/rung.ts), and nobody invulnerable */
function holding(id: WeaponId, rung: number, ability?: [AbilityId, number]): Scene {
  const s = scene('knight', { ability });
  s.p.weapons = [{ id: 'sword', tier: 1 }, { id, ...climber(rung) }];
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
const bite = (s: Scene, id: number, damage = 10) => { const i = at(s, id); s.p.invuln = 0; s.sim.events = []; s.sim.hurtPlayer(s.p, damage, s.sim.zx[i]!, s.sim.zy[i]!); s.events.push(...s.sim.events); s.sim.events = []; };
/** Raised just now, so that a bite is blocked perfectly */
const perfect = (s: Scene, id: number) => { s.p.raise = TICK; bite(s, id); };
const kill = (s: Scene, id: number) => { s.sim.events = []; s.sim.hurtZombie(at(s, id), 1e9, 1, 0, 0, false, false, 0); s.events.push(...s.sim.events); };
const lost = (s: Scene, id: number) => 1e6 - s.hp(id);
/** The same as somebody else's browser: everything through the wire */
const snapshot = (s: Scene) => decodeSnapshot(encodeSnapshot(new Writer(), s.sim, { frame: 1, ack: 0, shopLeft: 0, pause: null, asked: 0, area: { l: 0, r: 9999, t: 0, b: 9999 }, bots: new Set(), events: s.events, own: new Set() }));

/** The same bite as often as asked, always blocked but never perfectly */
const blocks = (s: Scene, id: number, times: number, damage = 0.1) => { for (let n = 0; n < times; n++) { s.p.raise = 1; bite(s, id, damage); } };
/** All four ways to the last level */
const LAST = [4, 12, 20, 28];
/** A knight with this shield, and a friend who carries nothing special */
function two(id: WeaponId, rung: number) {
  const sim = new Sim(5, 2, { characters: ['knight', 'survivor'] }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]];
  p.weapons[1] = { id, ...climber(rung) };
  p.face = 0; p.x = 900; p.y = o.y = 700; p.guard = 100;
  for (const q of [p, o]) { q.stats.dodge = q.stats.armor = 0; q.stats.maxHp = 1000; }
  const hurt = (who: typeof p, x: number, from: number, raise: number) => { who.x = x; who.hp = 1000; who.invuln = 0; p.raise = raise; p.guard = 100; return sim.hurtPlayer(who, 20, from, 700); };
  return { sim, p, o, hurt };
}

describe('Buckler', () => {
  it('II Riposte: after a perfect block the sword strikes at once, once', () => {
    const struck = (rung: number, raise: number) => {
      const s = holding('buckler', rung), id = s.dummy(935, 700);
      s.p.weaponCd[0] = 0.4;
      s.p.raise = raise; bite(s, id);
      s.run(1, FIRE);
      const now = s.events.some((e) => e.t === 'swing');
      s.run(1);
      return { now, left: quick(s.p) };
    };
    expect(struck(1, TICK).now).toBe(false);
    expect(struck(2, 1).now).toBe(false);
    expect(struck(2, TICK)).toEqual({ now: true, left: false });
  });
  it('II B Tortoise: it blocks from behind as well', () => {
    const through = (rung: number) => { const { p, hurt } = two('buckler', rung); return hurt(p, 900, 860, 1); };
    expect(through(2)).toBeGreaterThan(0);
    expect(through(10)).toBe(0);
  });
  it('III Discus: letting go throws it at three ahead and it comes back', () => {
    const s = holding('buckler', 3), ids = [935, 1040, 1150, 1250].map((x) => s.dummy(x, 700));
    s.run(40, RAISE);
    expect(throwable(s.p)).toBe(true);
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
  it('III Discus: just tapped, with nobody ahead, or at level II it stays on the arm', () => {
    for (const [rung, held, x] of [[3, 5, 935], [2, 40, 935], [3, 40, 1500], [3, 40, 800]] as const) {
      const s = holding('buckler', rung);
      s.dummy(x, 700);
      s.run(held, RAISE); s.run(3);
      expect([s.forms(BUCKLER.leg).length, thrown(s.p)], `${rung} ${held} ${x}`).toEqual([0, false]);
    }
  });
  it('III B Knuckleduster: a perfect block hits whoever attacked, any other does not', () => {
    const punched = (rung: number, raise: number) => { const s = holding('buckler', rung), id = s.dummy(935, 700); s.run(1); s.p.raise = raise; bite(s, id); return lost(s, id); };
    expect(punched(19, TICK)).toBeGreaterThan(punched(3, TICK) + 50);
    expect(punched(19, 1)).toBe(punched(3, 1));
  });
  it('IV Echo: a perfect block stuns everybody around, on all four ways, and not again at once', () => {
    for (const rung of LAST) {
      const s = holding('buckler', rung), id = s.dummy(935, 700), back = s.dummy(830, 700), far = s.dummy(1080, 700);
      // Nobody finds them before the first tick
      s.run(1);
      s.sim.zstun[at(s, back)] = 0;
      perfect(s, id); perfect(s, id);
      s.run(1);
      expect(s.sim.zstun[at(s, back)], `${rung}`).toBeGreaterThan(0.5);
      expect([lost(s, back) > 0, lost(s, far), s.forms(BUCKLER.ring).length]).toEqual([true, 0, 1]);
      expect(tuned(s.p)).toBeLessThan(0.2);
      s.run(125);
      expect(tuned(s.p)).toBe(1);
      perfect(s, id); s.run(1);
      expect(s.forms(BUCKLER.ring)).toHaveLength(2);
    }
  });
});

describe('Kite shield', () => {
  it('II Umbrella: raised, it softens hits for the holder from behind and for friends close by', () => {
    const { p, o, hurt } = two('kite', 2), own = hurt(p, 900, 860, 0), theirs = hurt(o, 980, 990, 0);
    expect(hurt(p, 900, 860, 1) / own).toBeCloseTo(0.65, 2);
    p.x = 900;
    expect(hurt(o, 980, 990, 1) / theirs).toBeCloseTo(0.8, 2);
    expect(hurt(o, 1200, 1210, 1) / theirs).toBeCloseTo(1, 2);
  });
  it('II B Featherweight: nobody is slower with it raised', () => {
    const walked = (rung: number, buttons: number) => { const s = holding('kite', rung); for (let n = 0; n < 60; n++) s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons }]); return s.p.x - 900; };
    expect(walked(2, RAISE)).toBeLessThan(walked(2, 0) * 0.9);
    expect(walked(10, RAISE)).toBeCloseTo(walked(10, 0), 3);
  });
  it('III Breakwater: standing still, nothing pushes, and biters fall back more than twice as far', () => {
    const push = (ticks: number) => {
      const s = holding('kite', 3), id = s.dummy(935, 700);
      s.run(ticks, RAISE);
      const { x } = s.p, firm = planted(s.p) >= 1;
      s.sim.zkx[at(s, id)] = 0;
      bite(s, id);
      const far = s.sim.zkx[at(s, id)]!;
      s.p.invuln = 0;
      s.sim.hurtPlayer(s.p, 5, 880, 700); // from behind
      s.run(10, RAISE);
      return { far, moved: s.p.x - x, firm };
    };
    const before = push(18), after = push(50);
    expect([before.firm, before.moved > 1, after.firm, after.moved]).toEqual([false, true, true, 0]);
    expect(after.far / before.far).toBeCloseTo(2.5, 1);
  });
  it('III B Thunder Block: every block hits everybody ahead, nobody behind', () => {
    const s = holding('kite', 19), id = s.dummy(935, 700), beside = s.dummy(980, 730), back = s.dummy(860, 700);
    s.run(1);
    blocks(s, id, 3);
    expect([lost(s, beside) > 0, lost(s, back), s.forms(KITE.thunder).length]).toEqual([true, 0, 3]);
  });
  it('IV Lionheart: letting go sends what it has blocked as a lion, the fuller the harder, on all four ways', () => {
    const lion = (rung: number, bites: number) => {
      const s = holding('kite', rung), id = s.dummy(935, 700), far = s.dummy(1120, 700), behind = s.dummy(800, 700);
      s.run(5, RAISE);
      const share = shieldOf(s.p)!.max * 0.2;
      blocks(s, id, bites, share);
      const full = courage(s.p);
      s.run(2);
      expect(lost(s, behind)).toBe(0);
      return { hurt: lost(s, far), full, seen: s.forms(KITE.lion).length };
    };
    for (const rung of LAST) {
      const [none, two, four] = [lion(rung, 0), lion(rung, 2), lion(rung, 4)];
      expect([none.seen, none.hurt, two.seen], `${rung}`).toEqual([0, 0, 1]);
      expect(four.full).toBeGreaterThan(two.full);
      expect(four.hurt).toBeGreaterThan(two.hurt * 1.5);
    }
  });
});

describe('Spiked shield', () => {
  it('II Barbs: a thorn stays in whoever bites it and hurts for three seconds', () => {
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
  it('II B Jawbreaker: a blocked bite costs the shield less than half', () => {
    const cost = (rung: number) => { const s = holding('spiked', rung), id = s.dummy(935, 700), full = s.p.guard; blocks(s, id, 1, 10); return full - s.p.guard; };
    expect(cost(2)).toBeGreaterThan(0);
    expect(cost(10) / cost(2)).toBeCloseTo(0.4, 1);
    // What breaks it breaks it
    const s = holding('spiked', 10), id = s.dummy(935, 700);
    s.p.guard = 1; blocks(s, id, 1, 50);
    expect(s.p.guard).toBeLessThan(0);
  });
  it('III Porcupine: the sixth block shoots seven spikes ahead', () => {
    const s = holding('spiked', 3), id = s.dummy(935, 700), far = s.dummy(1080, 700);
    s.run(20, RAISE);
    blocks(s, id, 5);
    expect([s.sim.bn, bristling(s.p)]).toEqual([0, 1]);
    blocks(s, id, 1);
    expect(s.sim.bn).toBe(7);
    s.sim.zx[at(s, id)] = 1500;
    s.run(30, RAISE);
    expect(lost(s, far)).toBeGreaterThan(0);
  });
  it('III B Pressure Cooker: the longer it was up, the harder the next one is pricked, and only that one', () => {
    const pricked = (ticks: number) => {
      const s = holding('spiked', 19), id = s.dummy(935, 700);
      s.run(ticks, RAISE);
      const full = charged(s.p), before = lost(s, id);
      bite(s, id, 0.1);
      const first = lost(s, id) - before;
      bite(s, id, 0.1);
      return { full, first, second: lost(s, id) - before - first };
    };
    const [half, whole] = [pricked(60), pricked(130)];
    expect(half.full).toBeCloseTo(0.5, 1);
    expect(whole.full).toBe(1);
    expect(whole.first).toBeGreaterThan(half.first * 1.4);
    expect(whole.second).toBeLessThan(whole.first / 2);
  });
  it('IV Iron Maiden: a perfect block shuts one in, those around take a third of what is done to them, on all four ways', () => {
    for (const rung of LAST) {
      const s = holding('spiked', rung), id = s.dummy(935, 700), next = s.dummy(935, 775);
      s.run(1);
      blocks(s, id, 1);
      expect(s.forms(SPIKED.shut), `${rung}`).toHaveLength(0);
      perfect(s, id);
      expect(s.forms(SPIKED.shut), `${rung}`).toHaveLength(1);
      s.run(5);
      const before = lost(s, next);
      s.sim.hurtZombie(at(s, id), 300, 0, 0, 0, false, false, 0);
      s.run(1);
      expect(lost(s, next) - before).toBeGreaterThanOrEqual(99.9);
      expect(lost(s, next) - before).toBeLessThan(120);
      s.run(130);
      expect(s.forms(SPIKED.open)).toHaveLength(1);
    }
  });
  it('IV Iron Maiden: also when they die in there', () => {
    const s = holding('spiked', 4), id = s.dummy(935, 700, 600), next = s.dummy(935, 775);
    s.run(1); perfect(s, id); s.run(5);
    const before = lost(s, next);
    kill(s, id);
    s.run(1);
    expect(lost(s, next)).toBeGreaterThan(before + 100);
    expect(s.forms(SPIKED.open)).toHaveLength(1);
  });
});

describe('Tower shield', () => {
  it('II Loophole: behind the raised shield the other hand is as fast as without it', () => {
    const cuts = (rung: number, buttons: number) => { const s = holding('tower', rung); s.run(300, FIRE | buttons); return s.events.filter((e) => e.t === 'swing').length; };
    expect(cuts(1, RAISE)).toBeLessThan(cuts(1, 0));
    expect(cuts(2, RAISE)).toBe(cuts(2, 0));
  });
  it('II B Plan B: when it breaks, another one is there at once, the next only after twenty seconds', () => {
    const s = holding('tower', 10), id = s.dummy(935, 700), { max } = shieldOf(s.p)!;
    const smash = () => { s.run(3, RAISE); s.p.guard = 1; blocks(s, id, 1, 50); s.run(1, RAISE); };
    smash();
    expect(s.p.guard / max).toBeCloseTo(0.6, 1);
    expect([s.forms(TOWER.spare).length, spare(s.p) < 0.1]).toEqual([1, true]);
    smash();
    expect(s.p.guard).toBeLessThan(0);
    s.run(1200);
    expect(spare(s.p)).toBe(1);
    smash();
    expect([s.p.guard > 0, s.forms(TOWER.spare).length]).toEqual([true, 2]);
  });
  it('III Drawbridge: held up for a second, letting go drops it on whoever stands ahead', () => {
    const fallen = (rung: number, held: number) => {
      const s = holding('tower', rung), id = s.dummy(1000, 700), back = s.dummy(860, 700);
      s.run(held, RAISE); s.sim.zstun[at(s, id)] = 0.02; s.run(1);
      const away = thrown(s.p); s.run(3);
      return { hurt: lost(s, id) > 0, stun: s.sim.zstun[at(s, id)]! > 0.8, seen: s.forms(TOWER.bridge).length, away, back: lost(s, back) };
    };
    const nothing = { hurt: false, stun: false, seen: 0, away: false, back: 0 };
    expect([fallen(2, 70), fallen(3, 30)]).toEqual([nothing, nothing]);
    expect(fallen(3, 70)).toEqual({ hurt: true, stun: true, seen: 1, away: true, back: 0 });
  });
  it('III B Plough: walking with it raised takes four along, nobody big', () => {
    const walk = (many: number, type = 0, mx = 1) => {
      const s = holding('tower', 19), ids = Array.from({ length: many }, (_, n) => s.dummy(938, 700 + (n - (many - 1) / 2) * 12, 1e6, type));
      for (let n = 0; n < 45; n++) s.sim.step([{ mx, my: 0, ax: 1, ay: 0, buttons: RAISE }]);
      return ids.map((id) => s.sim.zx[at(s, id)]! - 938);
    };
    expect(walk(1)[0]).toBeGreaterThan(40);
    expect(walk(1, 0, 0)[0]).toBeLessThan(5);
    expect(walk(1, Z_BRUTE)[0]).toBeLessThan(walk(1)[0]! / 2);
  });
  it('III B Plough: at most four at a time', () => {
    const s = holding('tower', 19), ids = Array.from({ length: 7 }, (_, n) => s.dummy(940, 685 + n * 5));
    s.sim.zkx.fill(0, 0, s.sim.zn);
    s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons: 0 }]);
    s.sim.zkx.fill(0, 0, s.sim.zn); s.sim.zky.fill(0, 0, s.sim.zn);
    s.sim.step([{ mx: 1, my: 0, ax: 1, ay: 0, buttons: RAISE }]);
    expect(ids.filter((id) => s.sim.zkx[at(s, id)]! > 50)).toHaveLength(4);
  });
  it('IV Castle: after two seconds walls stand on both sides, on all four ways, and stay for six when the knight has gone', () => {
    for (const rung of LAST) {
      const s = holding('tower', rung), walls = () => s.sim.units.filter((u) => u.kind === 'rampart');
      s.run(115, RAISE);
      expect(walls(), `${rung}`).toHaveLength(0);
      s.run(300, RAISE);
      expect(walls()).toHaveLength(4);
      expect(walls().filter((u) => u.y < 700)).toHaveLength(2);
      expect(s.p.x).toBeCloseTo(900, 0);
      s.p.x = 1200;
      s.run(5 * 60);
      expect(walls()).toHaveLength(4);
      s.run(70);
      expect(walls()).toHaveLength(0);
    }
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
  it('clients and saves know which forms a shield has, what it has stored and where a bash began', () => {
    const s = holding('kite', 20, ['bash', 4]), id = s.dummy(935, 700);
    s.run(5, RAISE);
    blocks(s, id, 2, 30);
    const full = courage(s.p);
    s.p.raise = 0;
    s.run(1, BTN_ABILITY1); s.run(20);
    const [there] = snapshot(s).players, [loaded] = loadSim(JSON.parse(JSON.stringify(saveSim(s.sim))))!.players;
    expect(full).toBeGreaterThan(0);
    expect(shieldOf(loaded as Player)!.tier).toBe(20);
    for (const o of [there!, loaded!]) {
      expect(o.beat[1]).toBe(s.p.beat[1]);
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
    const s = holding('buckler', 3);
    s.dummy(935, 700);
    s.run(40, RAISE); s.run(1);
    expect([throwable(s.p), beatOf(s.p, 1, 3)]).toEqual([false, 0]);
  });
});
