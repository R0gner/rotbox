import { describe, expect, it } from 'vitest';
import { WEAPONS, levelPower, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { AIM, AIMED, DIRECT, GRENADE, HOT, NEXT, RIFLE, SHOVING } from '../../../src/sim/levels/guns';
import { BULK, PAPER, SOLO } from '../../../src/sim/levels/blades';
import { GUMS, HOME, SAW as CHAIN } from '../../../src/sim/levels/heavy';
import { FLOP, KUNAI, SAW } from '../../../src/sim/levels/thrown';
import { BLEEDING, CLAWS, CURSE, DREAD, FED, FUSED, GRAVE_SHOT, HOOKED, HOUND, PROWL, REAPER, SHRED, SKULL, STORM, THROWN, WAND, WARD, WISP } from '../../../src/sim/levels/undead';
import { BOLT, BOW_FORM, CRANK, OPENING, SHARDS, SPLINTER, THIRD } from '../../../src/sim/levels/hunt';
import { FANNED, PISTOL, TWICE } from '../../../src/sim/levels/pistol';
import { BUCKLER } from '../../../src/sim/levels/shields';
import { HAMMERED, JACKED, SHOCKED, SOLO as HAMMER_SOLO, TRAPPED } from '../../../src/sim/levels/support';
import { LUNGE, SWORD, WHIRL } from '../../../src/sim/levels/sword';
import { shieldOf } from '../../../src/sim/kits/shield';
import { climber } from '../../../src/sim/rung';
import { BTN_RELOAD, Sim, TICK, type GameEvent } from '../../../src/sim/sim';
import { FIRE } from './scene';

/** What the second forms of the weapons do to an opponent: another player loses less to them than a crowd does, but feels them. */

/** Two in the arena. The first one has this rung of a weapon and looks at the other, who stands there and has 1000 health. */
function duel(char: CharacterId, id: WeaponId, rung: number, far: number, off = 0) {
  const sim = new Sim(5, 2, { characters: [char, 'tank'], mode: 'arena' }), [p, o] = sim.players as [Sim['players'][0], Sim['players'][0]], events: GameEvent[] = [];
  sim.startWave();
  sim.map.solid.fill(0);
  sim.barrels = [];
  p.weapons[0] = { id, ...climber(rung) };
  p.active = 0;
  sim.fillWeapons(p);
  p.x = p.px = 900; o.x = o.px = 900 + far; p.y = p.py = 700; o.y = o.py = 700 + off; p.face = 0;
  for (const q of [p, o]) { q.invuln = 0; q.stats.crit = q.stats.armor = q.stats.regen = q.stats.dodge = q.stats.lifesteal = 0; q.stats.maxHp = q.hp = 1000; }
  const step = (ticks: number, buttons = 0, mx = 0, his = 0) => {
    for (let n = 0; n < ticks; n++) { sim.events = []; sim.step([{ mx, my: 0, ax: 1, ay: 0, buttons }, { mx: 0, my: 0, ax: -1, ay: 0, buttons: his }]); events.push(...sim.events); }
  };
  step(1);
  return { sim, p, o, step, events, lost: () => 1000 - o.hp, hold: () => { o.x = o.px = 900 + far; o.y = o.py = 700 + off; o.kx = o.ky = 0; } };
}
const kinds = (events: readonly GameEvent[]) => events.flatMap((e) => (e.t === 'form' ? [e.kind] : []));
type Duel = ReturnType<typeof duel>;
/** One attack after the other, with what each took and how far it pushed. The opponent goes back to the place every time. */
function attacks(d: Duel, times: number, after = 20): { mode: number; took: number; pushed: number }[] {
  return Array.from({ length: times }, () => {
    d.hold();
    const before = d.lost(), from = d.events.length, at = d.o.x, shot = () => d.events.slice(from).find((e) => e.t === 'shot' || e.t === 'swing');
    for (let n = 0; n < 200 && !shot(); n++) { d.hold(); d.step(1, FIRE); }
    d.step(after);
    return { mode: (shot() as { mode?: number }).mode ?? 0, took: d.lost() - before, pushed: d.o.x - at };
  });
}
/** Draws the bow all the way, on foot or not, and lets go */
const loose = (d: Duel, mx = 0) => { while (d.p.charge < 1) d.step(1, FIRE, mx); d.step(30, FIRE, mx); d.step(1); d.step(90); };

describe('The second forms against another player', () => {
  it('Elbow Room pushes them away and hardly hurts, and only those who are close', () => {
    const reload = (far: number) => { const d = duel('gunner', 'pistol', 10, far); d.p.ammo[0] = 3; d.p.stats.endless = 0; d.step(1, BTN_RELOAD); d.step(30); return { took: d.lost(), pushed: d.o.x - 900 - far, kinds: kinds(d.events) }; };
    const close = reload(60), [plain] = attacks(duel('gunner', 'pistol', 10, 60), 1);
    expect(close.kinds).toEqual([PISTOL.shove]);
    expect(close.pushed).toBeGreaterThan(25);
    expect(close.took).toBeGreaterThan(0);
    expect(close.took).toBeLessThan(plain!.took * 0.5);
    expect(reload(200)).toMatchObject({ took: 0, pushed: 0 });
  });

  it('Twin Fangs and Peacock: all bullets of a shot together hurt only a little more than one', () => {
    const shot = (rung: number) => { const d = duel('gunner', 'pistol', rung, 40); d.p.ammo[0] = 9; d.p.stats.endless = 0; d.step(1, FIRE); d.step(12); return d.lost() / levelPower('pistol', rung); };
    const one = shot(2);
    expect(shot(3) / one).toBeCloseTo(2 * TWICE.share, 2);
    expect(shot(19) / one).toBeCloseTo(3 * FANNED.duel, 2);
  });

  it('Heartseeker reaches them where no cut does, but is no harder than a cut', () => {
    const far = attacks(duel('knight', 'sword', 10, 135), 3, 12), near = attacks(duel('knight', 'sword', 10, 40), 3, 12), whirl = attacks(duel('knight', 'sword', 2, 135), 3, 12);
    expect(far.map((a) => [a.mode, a.took > 0])).toEqual([[0, false], [0, false], [LUNGE, true]]);
    expect(whirl.map((a) => [a.mode, a.took > 0])).toEqual([[0, false], [0, false], [WHIRL, false]]);
    expect(near[2]!.took).toBeCloseTo(near[0]!.took, 5);
    expect(far[2]!.took).toBeCloseTo(near[0]!.took, 5);
  });

  it('Iron Guard hurts a quarter more and staggers, but only whoever is attacking right now', () => {
    const cut = (busy: boolean) => { const d = duel('knight', 'sword', 19, 50); d.o.using = busy ? 1 : 0; d.step(1, FIRE); const stun = d.o.stun; d.step(3); return { took: d.lost(), stun, kinds: kinds(d.events) }; };
    const calm = cut(false), busy = cut(true);
    expect([calm.stun, calm.kinds]).toEqual([0, []]);
    expect(busy.kinds).toEqual([SWORD.parry]);
    expect(busy.stun).toBeGreaterThan(0.1);
    expect(busy.took / calm.took).toBeCloseTo(1.25, 2);
  });

  it('Windrunner: a shot on the run hits like one on the spot', () => {
    const shot = (mx: number) => { const d = duel('hunter', 'bow', 10, 500); loose(d, mx); return d.lost(); };
    expect(shot(1)).toBeGreaterThan(0);
    expect(shot(1)).toBeCloseTo(shot(0), 5);
  });

  it('Shatterstar: whoever was hit gets no splinter of the same arrow, whoever stands beside its end gets one at most', () => {
    const shot = (far: number, off: number) => { const d = duel('hunter', 'bow', 19, far, off); loose(d); return { took: d.lost(), kinds: kinds(d.events), left: d.sim.bmode.subarray(0, d.sim.bn).includes(SPLINTER) }; };
    const hit = shot(200, 0), beside = shot(WEAPONS.bow.range! - 20, 60);
    expect([hit.kinds, beside.kinds]).toEqual([[BOW_FORM.burst], [BOW_FORM.burst]]);
    expect(beside.took).toBeGreaterThan(0);
    expect(beside.took).toBeLessThan(hit.took * (SHARDS.share + 0.01));
    expect([hit.left, beside.left]).toEqual([false, false]);
    const whole = duel('hunter', 'bow', 3, 200);
    loose(whole);
    expect(hit.took / whole.lost()).toBeCloseTo(levelPower('bow', 19) / levelPower('bow', 3) / THIRD.duel, 1);
  });

  it('Bogeyman scares nobody who plays: every fourth bolt hits a third harder and pushes', () => {
    const d = duel('necromancer', 'wand', 10, 120), all = attacks(d, 8);
    expect(all.map((a) => a.mode & DREAD)).toEqual([0, 0, 0, DREAD, 0, 0, 0, DREAD]);
    expect(all[3]!.took / all[0]!.took).toBeCloseTo(1.35, 2);
    expect(all[3]!.pushed).toBeGreaterThan(all[0]!.pushed + 8);
    expect(kinds(d.events)).not.toContain(WAND.dread);
  });

  it('Forked Lightning: the two halves fly on, whoever was hit is not hit again by them', () => {
    const d = duel('necromancer', 'wand', 19, 120), all = attacks(d, 3, 40), [plain] = attacks(duel('necromancer', 'wand', 3, 120), 1, 40);
    expect(kinds(d.events)).toEqual([WAND.fork, WAND.fork, WAND.fork]);
    for (const a of all) expect(a.took).toBeCloseTo(all[0]!.took, 5);
    expect(all[0]!.took / plain!.took).toBeCloseTo(levelPower('wand', 19) / levelPower('wand', 3) / CURSE.duel, 2);
  });

  it('Clockwork is drawn again faster in the arena, and First Blood hits an unhurt opponent half as hard again', () => {
    const shots = (rung: number) => { const d = duel('hunter', 'crossbow', rung, 160); d.step(260, FIRE); return d.events.filter((e) => e.t === 'shot'); };
    const slow = shots(2), fast = shots(10);
    expect(fast.length).toBeGreaterThan(slow.length);
    expect(fast.every((e) => ((e as { mode?: number }).mode ?? 0) & CRANK)).toBe(true);
    const d = duel('hunter', 'crossbow', 19, 160);
    d.sim.units = [];
    const [first, second] = attacks(d, 2, 20);
    expect(first!.took / second!.took).toBeCloseTo(1 + OPENING.duelExtra, 2);
    expect(kinds(d.events)).toEqual([BOLT.first]);
  });

  it('Chain Lightning does not chain against a single opponent, and Shish Kebab reaches much further', () => {
    const spark = duel('hunter', 'tribow', 10, 180);
    loose(spark);
    expect(spark.lost()).toBeGreaterThan(0);
    expect(spark.events.some((e) => e.t === 'bolt')).toBe(false);
    const far = (rung: number) => { const d = duel('hunter', 'tribow', rung, 900); loose(d); return d.lost(); };
    expect(far(3)).toBe(0);
    expect(far(19)).toBeGreaterThan(0);
  });

  /** The opponent strikes the shield of the first one. raise: for how many seconds it has been up, a perfect block right after it went up */
  const struck = (id: WeaponId, rung: number, { raise = 1, from = 1, held = 0, thorns = 0 } = {}) => {
    const d = duel('knight', id, rung, 50), { max } = shieldOf(d.p)!;
    d.step(held, FIRE);
    Object.assign(d.p, { guard: max, raise, invuln: 0 });
    d.o.stats.thorns = thorns;
    d.sim.events = [];
    d.sim.strike(d.p, 1, 20, 900 + 50 * from, 700);
    return { d, took: d.lost(), stun: d.o.stun, pushed: d.o.kx, cost: max - d.p.guard, hurt: 1000 - d.p.hp, kinds: kinds(d.sim.events) };
  };

  it('Tortoise blocks a strike from behind, Umbrella only softens it', () => {
    const plain = struck('buckler', 2, { from: -1 }).hurt;
    expect(plain).toBeGreaterThan(0);
    expect(struck('buckler', 10, { from: -1 }).hurt).toBe(0);
    expect(struck('kite', 2, { from: -1 }).hurt / struck('kite', 10, { from: -1 }).hurt).toBeCloseTo(0.65, 1);
  });

  it('Right Hook and Iron Maiden: a perfect block hurts and stops whoever struck, any other does not', () => {
    const punch = struck('buckler', 19, { raise: TICK }), maiden = struck('spiked', 4, { raise: TICK });
    expect(punch.kinds).toContain(BUCKLER.punch);
    expect(punch.took).toBeGreaterThan(5);
    expect(punch.took).toBeLessThan(70);
    expect(maiden.stun).toBeGreaterThan(0.1);
    expect([struck('buckler', 19).kinds, struck('spiked', 28).stun]).toEqual([[], 0]);
  });

  it('a shield pays an opponent with thorns back once, not again and again', () => {
    for (const [id, rung] of [['spiked', 2], ['buckler', 19], ['spiked', 4]] as const) {
      const s = struck(id, rung, { raise: TICK, thorns: 40 });
      expect([s.took > 0, s.took < 80], `${id} ${rung}`).toEqual([true, true]);
    }
  });

  it('Jawbreaker saves a third of the strength, Pressure Cooker gives back what it has charged', () => {
    expect(struck('spiked', 10).cost / struck('spiked', 2).cost).toBeCloseTo(0.7, 1);
    const soon = struck('spiked', 27, { held: 60 }), late = struck('spiked', 27, { held: 130 });
    expect(late.took).toBeGreaterThan(soon.took * 1.4);
    expect(late.took).toBeLessThan(80);
  });

  it('Plan B is there once, Plough pushes an opponent along', () => {
    const d = duel('knight', 'tower', 10, 50), smash = () => { d.p.raise = 1; d.p.guard = 1; d.p.invuln = 0; d.sim.strike(d.p, 1, 40, 950, 700); d.step(1); };
    smash();
    expect(d.p.guard).toBeGreaterThan(0);
    smash();
    expect(d.p.guard).toBeLessThan(0);
    const pushed = (rung: number) => { const e = duel('knight', 'tower', rung, 45); e.step(40, FIRE, 1); return e.o.x - 945; };
    expect(pushed(19)).toBeGreaterThan(pushed(3) + 25);
  });

  it('Next, Please: a hit is enough for the next shot to come sooner', () => {
    const d = duel('survivor', 'rifle', 10, 120);
    d.step(1, FIRE); d.step(8);
    const missed = duel('survivor', 'rifle', 10, 120, 300);
    missed.step(1, FIRE); missed.step(8);
    expect(kinds(d.events)).toEqual([RIFLE.next]);
    expect(kinds(missed.events)).toEqual([]);
    expect(d.p.weaponCd[0]).toBeLessThan(missed.p.weaponCd[0] - 0.1);
    expect(NEXT.duel).toBeGreaterThan(0.5);
  });

  it('Deep Breath: after a moment of waiting a shot hits half as hard again', () => {
    const d = duel('survivor', 'rifle', 19, 120), shot = () => { d.hold(); const before = d.lost(); d.step(1, FIRE); d.step(12); return d.lost() - before; };
    const plain = shot();
    d.step(80);
    expect(shot() / plain).toBeCloseTo(AIM.duel, 2);
    expect(d.events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : []))).toEqual([0, AIMED]);
  });

  it('Knuckle Sandwich: less than half on top, and nothing for whoever only stands beside', () => {
    const shot = (rung: number, off: number) => { const d = duel('survivor', 'launcher', rung, 120, off); d.step(1, FIRE); d.step(60); return { took: d.lost() / levelPower('launcher', rung), kinds: kinds(d.events) }; };
    const hit = shot(10, 0);
    expect(hit.kinds).toContain(GRENADE.direct);
    expect(hit.took / shot(1, 0).took).toBeGreaterThan(1.2);
    expect(hit.took / shot(1, 0).took).toBeLessThan(1 + DIRECT.duel * 2);
    expect(shot(10, 300).kinds).toEqual([]);
  });

  it('Rug Pull and Liftoff stop an opponent for a moment, but not again right away', () => {
    for (const id of ['shotgun', 'launcher'] as const) {
      const d = duel('survivor', id, id === 'shotgun' ? 3 : 19, 90);
      let most = 0, stopped = 0;
      for (let n = 0; n < 180; n++) { d.hold(); d.step(1, FIRE); most = Math.max(most, d.o.stun); if (d.o.stun > 0) stopped++; }
      expect(most, id).toBeGreaterThan(0.1);
      expect(stopped, id).toBeLessThan(90);
    }
  });

  it('The minigun burns, pushes, and hits those with a lot of health harder', () => {
    const fire = (rung: number, hp = 1000) => { const d = duel('survivor', 'minigun', rung, 90); d.o.stats.maxHp = d.o.hp = hp; d.step(20, FIRE); return { took: (hp - d.o.hp) / levelPower('minigun', rung), burn: d.o.burn, pushed: d.o.x - 990, modes: d.events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : [])) }; };
    expect(fire(2).burn).toBeGreaterThan(0);
    expect(fire(2).modes[0]).toBe(HOT);
    expect(fire(11).modes[0]).toBe(SHOVING);
    expect(fire(11).pushed).toBeGreaterThan(fire(10).pushed * 1.3);
    expect(fire(27).took).toBeGreaterThan(fire(27, 100).took * 1.3);
    // Harder than on the level before even against somebody with the usual health
    const plain = (rung: number) => fire(rung, 100).took * levelPower('minigun', rung);
    expect(plain(27)).toBeGreaterThan(plain(10) * 1.1);
  });

  it('Third Strike, Evil Eye and Snowball find no mark and no row: every hit is clearly harder than on the level before, on both ways', () => {
    const arrow = (rung: number) => { const d = duel('hunter', 'bow', rung, 200); loose(d); return d.lost(); };
    const bolt = (rung: number) => attacks(duel('necromancer', 'wand', rung, 120), 1, 40)[0]!.took;
    for (const [before, after] of [[2, 3], [10, 11]] as const) {
      expect(arrow(after) / arrow(before), `bow ${after}`).toBeGreaterThan(1.15);
      expect(bolt(after) / bolt(before), `wand ${after}`).toBeGreaterThan(1.15);
    }
    const round = (rung: number) => attacks(duel('survivor', 'rifle', rung, 120), 1)[0]!.took;
    for (const [before, after] of [[2, 3], [10, 11]] as const) expect(round(after) / round(before), `rifle ${after}`).toBeGreaterThan(1.15);
    // Nor is the last level a step back
    for (const [before, after] of [[3, 4], [11, 12]] as const) expect(arrow(after), `bow ${after}`).toBeGreaterThan(arrow(before));
  });

  it('The heavy weapons find nobody behind, nobody dead and nobody close: every form does something else instead', () => {
    const swings = (id: 'bat' | 'sledge' | 'chainsaw', rung: number, times = 1, far = 45) => { const d = duel('tank', id, rung, far); return { all: attacks(d, times, id === 'chainsaw' ? 2 : 12), d }; };
    const took = (id: 'bat' | 'sledge' | 'chainsaw', rung: number) => swings(id, rung).all[0]!.took;
    // Billiards pushes, Tooth Fairy stops them, but not all the time
    expect(swings('bat', 2).all[0]!.pushed).toBeGreaterThan(swings('bat', 10).all[0]!.pushed * 1.3);
    expect(took('bat', 10) / levelPower('bat', 10) / (took('bat', 2) / levelPower('bat', 2))).toBeCloseTo(1 + GUMS.duel, 1);
    const fairy = duel('tank', 'bat', 10, 45);
    let stopped = 0;
    for (let n = 0; n < 240; n++) { fairy.hold(); fairy.step(1, FIRE); if (fairy.o.stun > 0) stopped++; }
    expect(stopped).toBeGreaterThan(5);
    expect(stopped).toBeLessThan(80);
    // A home run is half as hard again, no more
    const runs = swings('bat', 3, 5).all;
    expect(runs[4]!.took / runs[0]!.took).toBeCloseTo(HOME.duel, 2);
    // Nutcracker is harder than the level before, Watermelon reaches further
    for (const [before, after] of [[2, 3], [10, 11]] as const) expect(took('sledge', after) / took('sledge', before), `sledge ${after}`).toBeGreaterThan(1.15);
    const edge = WEAPONS.sledge.range! + 40;
    // Only the crack still gets there
    expect(swings('sledge', 19, 1, edge).all[0]!.took).toBeGreaterThan(swings('sledge', 3, 1, edge).all[0]!.took * 5);
    // Bear Hug is for those who are close, Red Line needs only a hit
    expect(took('chainsaw', 19)).toBeGreaterThan(swings('chainsaw', 19, 1, 70).all[0]!.took * 1.2);
    const line = swings('chainsaw', 3, 3).d;
    expect(kinds(line.events)).toContain(CHAIN.rev);
  });

  it('The blades find nobody else and nobody dead: every form still does something to a single opponent', () => {
    const took = (id: WeaponId, rung: number, times = 1, after = 60, far = 45) => attacks(duel('ninja', id, rung, far), times, after).map((a) => a.took);
    const share = (id: WeaponId, rung: number, times = 1, after = 60) => took(id, rung, times, after)[times - 1]! / levelPower(id, rung) / (took(id, 1)[0]! / levelPower(id, 1));
    // One of them is always alone, so that is worth less there. Nobody bites, so Disarming pushes
    expect(share('machete', 10)).toBeCloseTo(SOLO.duel, 1);
    expect(share('machete', 19)).toBeCloseTo(BULK.duel, 1);
    const pushed = (rung: number) => attacks(duel('ninja', 'machete', rung, 45), 1, 12)[0]!.pushed;
    expect(pushed(3)).toBeGreaterThan(pushed(2) * 1.3);
    expect(share('katana', 2)).toBeCloseTo(1 + PAPER.damage * PAPER.duel, 1);
    expect(took('katana', 3, 4, 40, 150).map((x) => x > 0)).toEqual([false, false, false, true]);
    expect(share('shuriken', 19)).toBeCloseTo(1 + SAW.times * SAW.duel, 1);
    // Held for a moment, but not all the time
    const pins = duel('ninja', 'kunai', 2, 60);
    let held = 0;
    for (let n = 0; n < 240; n++) { pins.hold(); pins.step(1, FIRE); if (pins.o.stun > 0) held++; }
    expect(held).toBeGreaterThan(10);
    expect(held).toBeLessThan(150);
    const back = duel('ninja', 'kunai', 10, 60);
    attacks(back, 2, 20);
    expect(kinds(back.events)).toContain(KUNAI.refund);
    const bangs = duel('ninja', 'kunai', 3, 60);
    attacks(bangs, 3, 20);
    expect(kinds(bangs.events)).toContain(KUNAI.bang);
    const nail = (hp: number) => { const d = duel('ninja', 'kunai', 19, 60); d.o.hp = hp; return attacks(d, 1)[0]!.took; };
    expect(nail(300) / nail(1000)).toBeGreaterThan(1.2);
    // Where the axe ends it splashes, and a wheel gets those further to the side
    const flop = duel('ninja', 'axe', 19, WEAPONS.axe.range!, FLOP.r * 0.7);
    attacks(flop, 1, 70);
    expect(flop.lost()).toBeGreaterThan(0);
    const beside = (rung: number) => { const d = duel('ninja', 'fuma', rung, 150, 36); attacks(d, 1, 25); return d.lost(); };
    expect(beside(2)).toBe(0);
    expect(beside(19)).toBeGreaterThan(0);
  });

  it('Skull staff: bites twice, hunts farther, lays slowing graves, and never steps back across tiers', () => {
    const bite = duel('necromancer', 'skullstaff', 2, 160);
    attacks(bite, 1, 30);
    expect(kinds(bite.events)).toContain(SKULL.bite);

    const hound = duel('necromancer', 'skullstaff', 10, 560);
    expect(attacks(hound, 1, 90)[0]!.mode).toBe(HOUND);
    expect(hound.lost()).toBeGreaterThan(0);

    const grave = duel('necromancer', 'skullstaff', 19, 160);
    expect(attacks(grave, 1, 40)[0]!.mode).toBe(GRAVE_SHOT);
    expect(kinds(grave.events)).toContain(SKULL.grave);
    expect(grave.sim.zones.some((z) => z.kind === 'grave')).toBe(true);

    const hit = (rung: number) => attacks(duel('necromancer', 'skullstaff', rung, 160), 1, 35)[0]!.took;
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(hit(after), `skullstaff ${before} -> ${after}`).toBeGreaterThan(hit(before));
    }
  });

  it('Soul storm: focuses far, fuses into one heavy soul, and never steps back across tiers', () => {
    const wisp = duel('necromancer', 'soulstorm', 10, 620);
    expect(attacks(wisp, 1, 100)[0]!.mode).toBe(WISP);
    expect(wisp.lost()).toBeGreaterThan(0);

    const fused = duel('necromancer', 'soulstorm', 19, 140), plain = duel('necromancer', 'soulstorm', 2, 140);
    const f = attacks(fused, 1, 40)[0]!, p = attacks(plain, 1, 40)[0]!;
    expect(f.mode).toBe(FUSED);
    expect(f.pushed).toBeGreaterThan(p.pushed);
    expect(f.took).toBeGreaterThan(p.took);

    const guard = duel('necromancer', 'soulstorm', 2, 140, 180);
    guard.step(1, FIRE); guard.step(120);
    expect(kinds(guard.events)).toContain(STORM.home);

    const shot = (rung: number) => attacks(duel('necromancer', 'soulstorm', rung, 120), 1, 40)[0]!.took;
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(shot(after), `soulstorm ${before} -> ${after}`).toBeGreaterThan(shot(before));
    }
  });

  it('Claws: walks faster while slashing, crits every third swing, cuts wide, and adds a blood rake', () => {
    const base = duel('vampire', 'claws', 1, 120), prowl = duel('vampire', 'claws', 10, 120);
    base.step(18, FIRE, 1); prowl.step(18, FIRE, 1);
    expect(prowl.p.x).toBeGreaterThan(base.p.x + 2);
    expect(prowl.events.some((e) => e.t === 'swing' && (e.mode ?? 0) & PROWL)).toBe(true);

    const bleed = duel('vampire', 'claws', 2, 48);
    expect(attacks(bleed, 1, 12)[0]!.mode & BLEEDING).toBeTruthy();

    const feast = duel('vampire', 'claws', 3, 48), swings = attacks(feast, 3, 12);
    expect(swings[2]!.mode & FED).toBeTruthy();
    expect(swings[2]!.took).toBeGreaterThan(swings[0]!.took * 1.4);

    const wide = duel('vampire', 'claws', 19, 10, 48), narrow = duel('vampire', 'claws', 2, 10, 48);
    expect(attacks(wide, 1, 12)[0]!.mode & SHRED).toBeTruthy();
    expect(wide.lost()).toBeGreaterThan(0);
    expect(narrow.lost()).toBe(0);

    const elder = duel('vampire', 'claws', 4, 48);
    attacks(elder, 1, 20);
    expect(kinds(elder.events)).toContain(CLAWS.blood);

    const avg = (rung: number) => attacks(duel('vampire', 'claws', rung, 48), 3, 20).reduce((s, a) => s + a.took, 0) / 3;
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(avg(after), `claws ${before} -> ${after}`).toBeGreaterThan(avg(before));
    }
  });

  it('Scythe: sweeps opponents away, hooks them from afar, throws moonlight on the fifth swing, and never steps back', () => {
    const pull = attacks(duel('vampire', 'scythe', 1, 70), 1, 15)[0]!;
    const push = attacks(duel('vampire', 'scythe', 10, 70), 1, 15)[0]!;
    expect(pull.pushed).toBeLessThan(0);
    expect(push.mode & WARD).toBeTruthy();
    expect(push.pushed).toBeGreaterThan(0);

    const hook = duel('vampire', 'scythe', 19, 160), h = attacks(hook, 1, 15)[0]!;
    expect(h.mode & HOOKED).toBeTruthy();
    expect(kinds(hook.events)).toContain(REAPER.hook);
    expect(h.took).toBeGreaterThan(0);
    expect(h.pushed).toBeLessThan(0);

    const moon = duel('vampire', 'scythe', 4, 70), five = attacks(moon, 5, 25);
    expect(five[4]!.mode & THROWN).toBeTruthy();
    expect(kinds(moon.events)).toContain(REAPER.thrown);

    const avg = (rung: number) => attacks(duel('vampire', 'scythe', rung, 70), 5, 25).reduce((s, a) => s + a.took, 0) / 5;
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(avg(after), `scythe ${before} -> ${after}`).toBeGreaterThan(avg(before));
    }
  });

  it('No level of a blade is a step back against somebody who stands still, on any way', () => {
    for (const [id, far] of [['machete', 45], ['katana', 45], ['shuriken', 120], ['kunai', 60], ['axe', 120], ['fuma', 150]] as const) {
      const known = new Map<number, number>(), rate = (rung: number) => {
        if (known.has(rung)) return known.get(rung)!;
        const d = duel('ninja', id, rung, far), ticks = 60 * 15;
        d.o.stats.maxHp = d.o.hp = 1e5;
        for (let n = 0; n < ticks; n++) { d.hold(); d.p.x = d.p.px = 900; d.p.y = d.p.py = 700; d.step(1, FIRE); d.events.length = 0; }
        known.set(rung, 1e5 - d.o.hp);
        return 1e5 - d.o.hp;
      };
      for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) expect(rate(after) / rate(before), `${id} ${before} -> ${after}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('No level of a fire weapon is a step back against somebody who stands still, on any way', () => {
    for (const [id, far] of [['flamer', 90], ['torch', 45], ['flaregun', 120], ['sprayer', 80], ['molotov', 150], ['dragon', 120]] as const) {
      const known = new Map<number, number>(), rate = (rung: number) => {
        if (known.has(rung)) return known.get(rung)!;
        const d = duel('pyro', id, rung, far);
        d.o.stats.maxHp = d.o.hp = 1e5;
        for (let n = 0; n < 60 * 25; n++) { d.hold(); d.p.x = d.p.px = 900; d.p.y = d.p.py = 700; d.step(1, FIRE); d.events.length = 0; }
        known.set(rung, 1e5 - d.o.hp);
        return 1e5 - d.o.hp;
      };
      for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) expect.soft(rate(after) / rate(before), `${id} ${before} -> ${after}`).toBeGreaterThanOrEqual(1);
    }
  });
  it('Caramel holds an opponent only for moments', () => {
    const d = duel('pyro', 'sprayer', 10, 70);
    let stopped = 0;
    for (let n = 0; n < 240; n++) { d.hold(); d.step(1, FIRE); if (d.o.stun > 0) stopped++; }
    expect(stopped).toBeGreaterThan(5);
    expect(stopped).toBeLessThan(80);
  });

  it('Hammer: Dead Blow adds duel bonus, Jackhammer swings faster, and no tier steps back on any way', () => {
    const solo = duel('builder', 'hammer', 10, 48), plain = duel('builder', 'hammer', 2, 48);
    const a = attacks(solo, 1, 12)[0]!, b = attacks(plain, 1, 12)[0]!;
    expect(kinds(solo.events)).toContain(HAMMERED.solo);
    expect(a.took / levelPower('hammer', 10) / (b.took / levelPower('hammer', 2))).toBeCloseTo(1 + HAMMER_SOLO.duel, 1);

    const fast = duel('builder', 'hammer', 19, 48);
    fast.step(120, FIRE);
    expect(fast.events.some((e) => e.t === 'swing' && ((e.mode ?? 0) & JACKED) !== 0)).toBe(true);

    const known = new Map<number, number>(), dps = (rung: number) => {
      if (known.has(rung)) return known.get(rung)!;
      const d = duel('builder', 'hammer', rung, 48);
      d.o.stats.maxHp = d.o.hp = 1e5;
      for (let n = 0; n < 60 * 12; n++) { d.hold(); d.p.x = d.p.px = 900; d.p.y = d.p.py = 700; d.step(1, FIRE); d.events.length = 0; }
      known.set(rung, 1e5 - d.o.hp);
      return 1e5 - d.o.hp;
    };
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(dps(after), `hammer ${before} -> ${after}`).toBeGreaterThan(dps(before));
    }
  });

  it('Trap: Wolf Trap snaps at half, Booby Trap shoots from afar, and no tier steps back on any way', () => {
    const place = (rung: number, far: number) => {
      const d = duel('builder', 'trap', rung, far);
      d.o.stats.maxHp = d.o.hp = 1e5;
      d.step(1, FIRE);
      return d;
    };
    const jaws = place(10, 20);
    jaws.step(5);
    expect(kinds(jaws.events)).toContain(TRAPPED.jaws);
    expect(jaws.o.stun).toBeGreaterThan(0.1);

    const dart = place(19, 130);
    dart.step(90);
    expect(kinds(dart.events)).toContain(TRAPPED.dart);
    expect(1e5 - dart.o.hp).toBeGreaterThan(0);

    const known = new Map<number, number>(), dmg = (rung: number) => {
      if (known.has(rung)) return known.get(rung)!;
      const d = place(rung, 18);
      for (let n = 0; n < 60 * 10; n++) { d.hold(); d.step(1); d.events.length = 0; }
      known.set(rung, 1e5 - d.o.hp);
      return 1e5 - d.o.hp;
    };
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(dmg(after), `trap ${before} -> ${after}`).toBeGreaterThanOrEqual(dmg(before));
    }
  });

  it('Defib: Heartstopper jolts harder, Pacemaker shocks faster, and no tier steps back on any way', () => {
    const tap = (rung: number, ticks = 60 * 15) => {
      const d = duel('medic', 'defib', rung, 70);
      d.o.stats.maxHp = d.o.hp = 1e5;
      for (let n = 0; n < ticks; n++) { d.hold(); d.step(1, n % 12 === 1 ? FIRE : 0); }
      return { d, dealt: 1e5 - d.o.hp };
    };
    expect(kinds(tap(10, 20).d.events)).toContain(SHOCKED.jolt);
    expect(kinds(tap(19, 20).d.events)).toContain(SHOCKED.pace);

    const known = new Map<number, number>(), dps = (rung: number) => {
      if (known.has(rung)) return known.get(rung)!;
      const dealt = tap(rung).dealt;
      known.set(rung, dealt);
      return dealt;
    };
    for (const [before, after] of [[1, 2], [1, 10], [2, 3], [10, 11], [2, 19], [10, 27], [3, 4], [11, 12], [19, 20], [27, 28]] as const) {
      expect(dps(after), `defib ${before} -> ${after}`).toBeGreaterThan(dps(before));
    }
  });
});
