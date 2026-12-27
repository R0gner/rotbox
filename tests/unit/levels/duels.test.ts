import { describe, expect, it } from 'vitest';
import { WEAPONS, type CharacterId, type WeaponId } from '../../../src/sim/content';
import { DREAD, WAND } from '../../../src/sim/levels/undead';
import { BOW_FORM, SHARDS, SPLINTER, SWIFT } from '../../../src/sim/levels/hunt';
import { PISTOL } from '../../../src/sim/levels/pistol';
import { LUNGE, SWORD, WHIRL } from '../../../src/sim/levels/sword';
import { climber } from '../../../src/sim/rung';
import { BTN_RELOAD, Sim, type GameEvent } from '../../../src/sim/sim';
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
    const reload = (far: number, ammo: number) => { const d = duel('gunner', 'pistol', 10, far); d.p.ammo[0] = ammo; d.p.stats.endless = 0; d.step(1, BTN_RELOAD); d.step(30); return { took: d.lost(), pushed: d.o.x - 900 - far, kinds: kinds(d.events) }; };
    const close = reload(60, 3), [plain] = attacks(duel('gunner', 'pistol', 10, 60), 1);
    expect(close.kinds).toEqual([PISTOL.shove]);
    expect(close.pushed).toBeGreaterThan(25);
    expect(close.took).toBeGreaterThan(0);
    expect(close.took).toBeLessThan(plain!.took * 0.5);
    expect(reload(200, 3)).toMatchObject({ took: 0, pushed: 0 });
    expect(reload(60, 9)).toEqual({ took: 0, pushed: 0, kinds: [] });
  });

  it('Fan Fire: all three of a fan together hurt about as much as one shot', () => {
    const shot = (ammo: number) => { const d = duel('gunner', 'pistol', 19, 40); d.p.ammo[0] = ammo; d.p.stats.endless = 0; d.step(1, FIRE); d.step(12); return d.lost(); };
    expect(shot(12)).toBeGreaterThan(0);
    expect(shot(4) / shot(12)).toBeCloseTo(1.05, 2);
  });

  it('Lunge reaches them where no cut does, but is no harder than a cut', () => {
    const far = attacks(duel('knight', 'sword', 10, 135), 3, 12), near = attacks(duel('knight', 'sword', 10, 40), 3, 12), whirl = attacks(duel('knight', 'sword', 2, 135), 3, 12);
    expect(far.map((a) => [a.mode, a.took > 0])).toEqual([[0, false], [0, false], [LUNGE, true]]);
    expect(whirl.map((a) => [a.mode, a.took > 0])).toEqual([[0, false], [0, false], [WHIRL, false]]);
    expect(near[2]!.took).toBeCloseTo(near[0]!.took, 5);
    expect(far[2]!.took).toBeCloseTo(near[0]!.took, 5);
  });

  it('Counter hurts a quarter more and staggers, but only whoever is attacking right now', () => {
    const cut = (busy: boolean) => { const d = duel('knight', 'sword', 19, 50); d.o.using = busy ? 1 : 0; d.step(1, FIRE); const stun = d.o.stun; d.step(3); return { took: d.lost(), stun, kinds: kinds(d.events) }; };
    const calm = cut(false), busy = cut(true);
    expect([calm.stun, calm.kinds]).toEqual([0, []]);
    expect(busy.kinds).toEqual([SWORD.parry]);
    expect(busy.stun).toBeGreaterThan(0.1);
    expect(busy.took / calm.took).toBeCloseTo(1.25, 2);
  });

  it('Light Foot: a shot on the run hits harder, as it does everybody', () => {
    const shot = (mx: number) => { const d = duel('hunter', 'bow', 10, 500); loose(d, mx); return { took: d.lost(), modes: d.events.flatMap((e) => (e.t === 'shot' ? [e.mode ?? 0] : [])) }; };
    const still = shot(0), run = shot(1);
    expect([still.modes, run.modes]).toEqual([[0], [SWIFT]]);
    expect(run.took / still.took).toBeCloseTo(1.18, 2);
  });

  it('Splinterwood: whoever was hit gets no splinter of the same arrow, whoever stands beside its end gets one at most', () => {
    const shot = (far: number, off: number) => { const d = duel('hunter', 'bow', 19, far, off); loose(d); return { took: d.lost(), kinds: kinds(d.events), left: d.sim.bmode.subarray(0, d.sim.bn).includes(SPLINTER) }; };
    const hit = shot(200, 0), beside = shot(WEAPONS.bow.range! - 20, 60);
    expect([hit.kinds, beside.kinds]).toEqual([[BOW_FORM.burst], [BOW_FORM.burst]]);
    expect(beside.took).toBeGreaterThan(0);
    expect(beside.took).toBeLessThan(hit.took * (SHARDS.share + 0.01));
    expect([hit.left, beside.left]).toEqual([false, false]);
    const whole = duel('hunter', 'bow', 3, 200);
    loose(whole);
    expect(hit.took / whole.lost()).toBeCloseTo(1.28 / 1.24, 1);
  });

  it('Dread scares nobody who plays: every fourth bolt hits a third harder and pushes', () => {
    const d = duel('necromancer', 'wand', 10, 120), all = attacks(d, 8);
    expect(all.map((a) => a.mode & DREAD)).toEqual([0, 0, 0, DREAD, 0, 0, 0, DREAD]);
    expect(all[3]!.took / all[0]!.took).toBeCloseTo(1.35, 2);
    expect(all[3]!.pushed).toBeGreaterThan(all[0]!.pushed + 8);
    expect(kinds(d.events)).not.toContain(WAND.dread);
  });

  it('Forked Tongue: the two halves fly on, whoever was hit is not hit again by them', () => {
    const d = duel('necromancer', 'wand', 19, 120), all = attacks(d, 3, 40), [plain] = attacks(duel('necromancer', 'wand', 3, 120), 1, 40);
    expect(kinds(d.events)).toEqual([WAND.fork, WAND.fork, WAND.fork]);
    for (const a of all) expect(a.took).toBeCloseTo(all[0]!.took, 5);
    expect(all[0]!.took).toBeLessThan(plain!.took);
  });
});
