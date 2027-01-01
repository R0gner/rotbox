import { describe, expect, it } from 'vitest';
import { BTN_ABILITY1, BTN_ABILITY2, TICK, type PlayerInput } from '../../../src/sim/sim';
import { RING, ROUND, Z_BOSS } from '../../../src/sim/content';
import { SLING } from '../../../src/sim/kits/livewire';
import { BALL, EXIT, LINGER, SPAN, joined } from '../../../src/sim/levels/livewire';
import { LIVE, POLE } from '../../../src/sim/levels/toolbox';
import { addUnit, hurtUnit } from '../../../src/sim/units';
import { checkLevels } from './check';
import { scene } from './scene';

checkLevels('livewire');

/** In the middle of an empty field, with poles of this level, and out on the wire if they want to */
function wired(tier: number, poles: [number, number][] = [[1200, 700]], of: 'swing' | 'pylon' = 'swing') {
  const s = scene('livewire', { ability: [of, tier] }), { sim, p } = s;
  sim.arrivals = [];
  const masts = poles.map(([x, y]) => { const u = addUnit(sim, p, 'pylon', x, y, 1)!; u.state = of === 'pylon' ? tier : 1; return u; });
  const go = (ticks: number, hands: Partial<PlayerInput> = {}) => { for (let n = 0; n < ticks; n++) { sim.events = []; sim.step([{ mx: 0, my: 1, ax: 1, ay: 0, buttons: 0, ...hands }]); s.events.push(...sim.events); } };
  const until = (sling: number) => { for (let n = 0; p.sling !== sling && n < 400; n++) go(1); };
  const fly = () => { go(1, { buttons: BTN_ABILITY1 }); until(SLING.round); };
  const at = (id: number) => Array.from(sim.zid.subarray(0, sim.zn)).indexOf(id);
  go(2, { my: 0 });
  return { ...s, masts, go, until, fly, at };
}

describe('Swing', () => {
  it('II, Hot Line: whoever the wire sweeps over burns, whoever it does not reach does not', () => {
    for (const tier of [1, 2]) {
      const s = wired(tier), close = s.dummy(1200, 610), far = s.dummy(1200, 440);
      s.fly(); s.go(140);
      expect(s.sim.zburn[s.at(close)]! > 0).toBe(tier > 1);
      expect(s.sim.zburn[s.at(far)]).toBe(0);
    }
  });
  it('III, Grand Exit: further, and a crack at the end', () => {
    const off = (tier: number) => { const s = wired(tier); s.fly(); s.go(20); const { x, y } = s.p; s.go(1, { buttons: BTN_ABILITY1 }); s.until(SLING.none); return { far: Math.hypot(s.p.x - x, s.p.y - y), cracks: s.forms(LIVE.crack).length, s }; };
    const low = off(2), high = off(3);
    expect(high.far).toBeGreaterThan(low.far * 1.5);
    expect([low.cracks, high.cracks]).toEqual([0, 1]);
    const s = wired(3); s.fly(); s.go(20); s.go(1, { buttons: BTN_ABILITY1 });
    s.go(5);
    const id = s.dummy(s.p.x + Math.cos(s.p.dashA) * 170, s.p.y + Math.sin(s.p.dashA) * 170), { length } = s.forms(LIVE.crack);
    s.until(SLING.none); s.go(2);
    expect(s.forms(LIVE.crack).length).toBe(length + 1);
    expect(s.hp(id)).toBeLessThan(1e6);
    expect(EXIT.r).toBeGreaterThan(100);
  });
  it('IV, Wrecking Ball: knocks over whoever is in the way once, and no boss', () => {
    const s = wired(4), id = s.dummy(1200, 700 - RING.radius), boss = s.dummy(1200, 700 + RING.radius, 1e6, Z_BOSS);
    s.sim.zstun[s.at(id)] = 0; s.sim.zspd[s.at(id)] = 0;
    s.sim.units[0]!.hp = s.sim.units[0]!.max = 1e6;
    s.fly();
    for (let n = 0; n < 130; n++) s.go(1);
    expect(s.forms(LIVE.ball).length).toBe(1);
    expect(s.sim.zfly[s.at(boss)]).toBe(0);
    expect(BALL.stun).toBeLessThan(1);
  });
  it('V, Ring of Fire: only after a whole round', () => {
    const s = wired(5);
    s.fly(); s.go(Math.round(ROUND / TICK) - 10);
    expect(s.sim.zones).toHaveLength(0);
    s.go(20);
    expect(s.sim.zones.map((z) => z.kind)).toEqual(['blaze']);
    const on = s.dummy(1200 - RING.radius, 700), middle = s.dummy(1200, 700 + 50);
    s.sim.zburn[s.at(middle)] = 0;
    s.go(1, { buttons: BTN_ABILITY1 }); s.go(20);
    expect(s.sim.zburn[s.at(on)]).toBeGreaterThan(0);
    s.go(200);
    expect(s.sim.zones).toHaveLength(0);
  });
});

describe('Pole', () => {
  it('II, Afterglow: it stays for a second', () => {
    for (const [tier, stays] of [[1, 0.1], [2, LINGER]] as const) {
      const s = wired(tier, [[900 + RING.radius, 700]], 'pylon');
      expect(s.p.hum).toBeGreaterThan(0);
      s.p.x = 300;
      let n = 0;
      while (s.p.hum > 0 && n++ < 200) s.go(1, { my: 0 });
      expect(n * TICK).toBeCloseTo(stays, 1);
    }
  });
  it('III, Electric Fence: joins those whose rings touch, and lights whoever walks through', () => {
    const s = wired(3, [[1100, 500], [1100 + SPAN - 10, 500], [1100, 500 + SPAN + 10]], 'pylon'), on = s.dummy(1250, 500), off = s.dummy(1100, 680);
    expect(joined(s.sim)).toHaveLength(1);
    s.go(10);
    expect(s.sim.zburn[s.at(on)]).toBeGreaterThan(0);
    expect(s.sim.zburn[s.at(off)]).toBe(0);
    expect(joined(wired(2, [[1100, 500], [1200, 500]], 'pylon').sim)).toHaveLength(0);
  });
  it('V, Timber: cracks when it falls, and when it is the one too many', () => {
    const s = wired(5, [[1200, 700]], 'pylon'), id = s.dummy(1300, 700);
    hurtUnit(s.sim, s.masts[0]!, 1e6); s.go(2);
    expect(s.forms(POLE.whip).length + s.sim.events.length).toBeGreaterThan(0);
    expect(s.hp(id)).toBeLessThan(1e6);
    const t = wired(5, [1, 2, 3, 4, 5, 6].map((n) => [300 * n, 300]), 'pylon');
    t.go(1, { buttons: BTN_ABILITY2 }); t.go(1);
    expect(t.sim.units).toHaveLength(6);
    expect(t.forms(POLE.whip)).toHaveLength(1);
  });
});

it('whoever only swings and never attacks is not safe forever', () => {
  const s = scene('livewire', { ability: ['swing', 5] }), { sim, p } = s;
  p.abilities[1].tier = 5;
  sim.wave = 16; sim.god = false; p.stats.maxHp = p.hp = 200;
  for (const x of [-200, 200]) for (const y of [-150, 150]) addUnit(sim, p, 'pylon', 1200 + x, 800 + y, 1)!.state = 5;
  let n = 0;
  for (; p.alive && n < 120 / TICK; n++) {
    if (sim.zn < 60) { const a = sim.rng.range(0, 6.28); sim.spawnZombie(sim.rng.next() < 0.3 ? 1 : 0, p.x + Math.cos(a) * 500, p.y + Math.sin(a) * 500, 0); }
    const u = sim.units.filter((o) => o.kind === 'pylon' && Math.hypot(o.x - p.hubX, o.y - p.hubY) > 1)[Math.floor(n / 60) % 3], a = u ? Math.atan2(u.y - p.y, u.x - p.x) : 0;
    sim.events = [];
    sim.step([{ mx: Math.cos(a), my: Math.sin(a), ax: Math.cos(a), ay: Math.sin(a), buttons: (n % 40 === 0 ? BTN_ABILITY1 : 0) | (n % 50 === 7 ? BTN_ABILITY2 : 0) }]);
  }
  expect(p.alive, `after ${(n * TICK).toFixed(0)} s`).toBe(false);
});
