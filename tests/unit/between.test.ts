/** What the picture does between two steps of the rules and after them: it turns, comes down, spreads and fades instead of jumping, and the rules do not notice. */
import { describe, expect, it } from 'vitest';
import { patch } from '../../src/render/fire';
import type { Renderer } from '../../src/render/renderer';
import { drawStatus } from '../../src/render/status';
import { Turns } from '../../src/render/turns';
import { AutoAim } from '../../src/sim/autoaim';
import { WEAPONS, type WeaponId } from '../../src/sim/content';
import { SOURCE } from '../../src/sim/tally';
import { saveSim } from '../../src/sim/save';
import { Sim, TICK, angleDiff } from '../../src/sim/sim';
import { toss } from '../../src/sim/levels/toolbox';
import type { Zone } from '../../src/sim/units';

const STILL = { mx: 0, my: 0, buttons: 0 };
/** A game in which one zombie stands somewhere */
function game(): Sim {
  const sim = new Sim(1, 5);
  sim.zn = 0;
  sim.spawnZombie(0, sim.players[0]!.x + 150, sim.players[0]!.y, 0);
  return sim;
}
/** As much of a renderer as somebody in the air and a patch of fire need. wide: how large everything was that has been put in */
function painter() {
  const wide: number[] = [], layer = { put: (_t: unknown, _x: number, _y: number, _a: number, size: number) => { wide.push(size); } }, any = new Proxy({}, { get: () => ({}) });
  const r = { time: 0, passed: 0, part: 1, aloft: new Map(), spreads: new Map(), lowEffects: true, atlas: { ...any, extra: any }, things: layer, glow: layer, lights: layer, fxBatch: layer, emit: () => {} };
  return { r, wide, on: (dt: number, part = 1) => { r.time += dt; r.passed = dt; r.part = part; wide.length = 0; }, as: r as unknown as Renderer };
}

describe('turning', () => {
  it('takes a moment for half a turn, and gets there', () => {
    const turns = new Turns(), dt = 1 / 60;
    turns.begin(dt);
    expect(turns.of(7, 1), 'whoever comes into the picture looks where they should').toBe(1);
    let now = 1, most = 0, took = 0;
    while (Math.abs(angleDiff(1 + 3, now)) > 0.05) { turns.begin(dt); const next = turns.of(7, 1 + 3); most = Math.max(most, Math.abs(next - now)); now = next; took += dt; if (took > 1) break; }
    expect(most).toBeLessThan(0.35);
    expect(took).toBeLessThan(0.3);
    turns.begin(dt); turns.begin(dt);
    expect(turns.of(7, -1), 'after they were away').toBe(-1);
  });
  it('is as quick at every picture rate', () => {
    const after = (rate: number) => { const turns = new Turns(); turns.begin(1 / rate); let now = turns.of(1, 0); for (let n = 0; n < rate / 10; n++) { turns.begin(1 / rate); now = turns.of(1, 1.5); } return now; };
    expect(after(60)).toBeCloseTo(after(240), 0);
  });
  it('the picture knows where the help with aiming turns somebody, before the step does it', () => {
    const sim = game(), help = new AutoAim(), p = sim.players[0]!;
    p.face = 2;
    for (let n = 0; n < 80; n++) {
      const half = help.ahead(p.face, 0.5), whole = help.ahead(p.face, 1), before = p.face, input = help.apply(sim, 0, STILL, false);
      sim.zx[0] = p.x + 150; sim.zy[0] = p.y; sim.zhp[0] = 100;
      sim.step([input]);
      if (whole === null || n < 1) continue;
      expect(angleDiff(p.face, whole), `step ${n}`).toBeCloseTo(0, 5);
      expect(Math.abs(angleDiff(half!, before))).toBeLessThanOrEqual(Math.abs(angleDiff(whole, before)) + 1e-9);
    }
    expect(Math.abs(angleDiff(p.face, 0))).toBeLessThan(0.05);
  });
  it('what was before the last step is neither saved nor does it change anything', () => {
    const one = game(), other = game();
    for (let n = 0; n < 30; n++) { one.step([{ ...STILL, mx: 1 }]); other.before.length = 0; other.step([{ ...STILL, mx: 1 }]); }
    expect(one.before[0]).toBeTruthy();
    other.before.length = 0;
    expect(saveSim(one)).toEqual(saveSim(other));
  });
});

describe('in the air', () => {
  /** Pictures at 144 per second until they are down. again: thrown up once more after so many seconds */
  function flight(seconds: number, again = Infinity) {
    const sim = game(), { on, as } = painter(), heights: number[] = [];
    let acc = 0, t = 0, twice = false, late = 0;
    toss(sim, 0, seconds);
    for (let n = 0; n < 300; n++) {
      acc += 1 / 144; t += 1 / 144;
      while (acc >= TICK) { acc -= TICK; sim.zair[0] = Math.max(0, sim.zair[0]! - TICK); }
      if (t > again && !twice) { twice = true; toss(sim, 0, seconds); }
      on(1 / 144, acc / TICK);
      const high = drawStatus(as, sim, 0, 0, 0);
      if (high > 0 && !(sim.zair[0]! > 0)) late += 1 / 144;
      heights.push(high);
    }
    return { heights, late, most: Math.max(...heights.map((h, i) => Math.abs(h - (heights[i - 1] ?? 0)))) };
  }
  it('is down when the rules say so', () => {
    for (const seconds of [0.2, 0.37, 0.55, 0.9]) {
      const { heights, late, most } = flight(seconds);
      expect(Math.max(...heights), `${seconds}`).toBeGreaterThan(10);
      expect(late, `${seconds}`).toBeLessThan(0.03);
      expect(most, `${seconds}`).toBeLessThan(2.5);
    }
  });
  it('goes on from where it is when it is thrown up again', () => { expect(flight(0.5, 0.3).most).toBeLessThan(2.5); });
  it('comes down quickly, but not at once, when the rules end it early', () => {
    const sim = game(), { on, as } = painter();
    toss(sim, 0, 0.55);
    on(0); drawStatus(as, sim, 0, 0, 0);
    sim.zair[0] = 0.28;
    on(1 / 60);
    const high = drawStatus(as, sim, 0, 0, 0);
    sim.zair[0] = 0;
    on(1 / 60);
    const next = drawStatus(as, sim, 0, 0, 0);
    expect(next).toBeLessThan(high);
    expect(next).toBeGreaterThan(high * 0.6);
    for (let n = 0; n < 6; n++) { on(1 / 60); drawStatus(as, sim, 0, 0, 0); }
    expect(as.aloft.size).toBe(0);
  });
  it('online, where only the flag is known, it goes up and comes down as well', () => {
    const sim = game(), { on, as } = painter(), heights: number[] = [];
    sim.replica = true;
    for (let n = 0; n < 60; n++) { sim.zair[0] = n < 22 ? 1 : 0; on(1 / 60); heights.push(drawStatus(as, sim, 0, 0, 0)); }
    expect(Math.max(...heights)).toBeGreaterThan(25);
    expect(heights[30]).toBe(0);
    expect(Math.max(...heights.map((h, i) => Math.abs(h - (heights[i - 1] ?? 0))))).toBeLessThan(6);
  });
});

it('a patch of fire spreads when it gets wider, also when each snapshot has a new one', () => {
  const sim = game(), { on, wide, as } = painter(), zone = (r: number) => ({ kind: 'trail', x: 300, y: 200, r, life: 2 }) as Zone, shown: number[] = [];
  for (let n = 0; n < 30; n++) { on(1 / 60); patch(as, zone(n < 5 ? 30 : 60), sim); shown.push(wide[0]! * 30); }
  expect(shown[0], 'a new one is as wide as it is').toBe(30);
  expect(shown[5]).toBeGreaterThan(30);
  expect(shown[5]).toBeLessThan(45);
  expect(shown[13]).toBeGreaterThan(55);
});

it('only what goes off, comes down or sticks in the ground is still bright at the end of its way', () => {
  const sim = game();
  sim.bn = 1; sim.blevel[0] = 1;
  const lands = (Object.keys(WEAPONS) as WeaponId[]).filter((id) => { sim.bsource[0] = SOURCE[id]; sim.bblast[0] = WEAPONS[id].kind === 'ranged' ? WEAPONS[id].blast ?? 0 : 0; return sim.lands(0); });
  for (const id of ['bow', 'crossbow', 'tribow', 'molotov', 'flaregun', 'launcher'] as const) expect(lands).toContain(id);
  for (const id of ['pistol', 'minigun', 'wand', 'skullstaff', 'axe', 'fuma'] as const) expect(lands).not.toContain(id);
});
