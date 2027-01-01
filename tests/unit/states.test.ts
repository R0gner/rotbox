import { describe, expect, it } from 'vitest';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { GameMap, wallSpot } from '../../src/sim/map';
import { Rng } from '../../src/sim/rng';
import { BULLET_ARRAYS, ZOMBIE_ARRAYS } from '../../src/sim/save';
import { Sim } from '../../src/sim/sim';
import { go, room, seed } from './rooms';

/** One value of a state becomes another one, or a list longer or shorter */
function change(header: unknown, rng: Rng): void {
  const values = [0, -1, 1, 0.5, -0.5, 7, 255, 1000, -1000, 1e5, -1e5, 1e9, 1e12, -1e12, 1e300, -1e300, null, true, 'x', [], {}];
  let at = header as Record<string, unknown>;
  for (let deep = 0; deep < 12; deep++) {
    const keys = Object.keys(at);
    if (!keys.length) return;
    const key = rng.pick(keys), inside = at[key];
    if (typeof inside === 'object' && inside !== null && rng.next() < 0.93) { at = inside as Record<string, unknown>; continue; }
    if (Array.isArray(inside) && inside.length && rng.next() < 0.7) { at[key] = Array.from({ length: rng.pick([1, 5, 30, 300, 3000]) }, (_, i) => inside[i % inside.length] as unknown); return; }
    if (typeof inside === 'number' && rng.next() < 0.4) { at[key] = inside * rng.pick([-1, 0.01, 2, 10, 1000]); return; }
    at[key] = rng.pick(values);
    return;
  }
}
function changed(state: Uint8Array, rng: Rng): Uint8Array {
  const r = decodeCheckpoint(state, seed)!, sim = r.sim!;
  if (rng.next() < 0.4) for (let k = rng.int(1, 3); k > 0; k--) {
    const name = rng.pick([...ZOMBIE_ARRAYS, ...BULLET_ARRAYS]), n = name.startsWith('z') ? sim.zn : sim.bn, value = rng.pick([0, -1, 1, 7, 31, 200, 255, 1e3, -1e3, 1e5, 1e9, -1e9, 1e20, NaN, Infinity]);
    // All of them, or one
    const from = rng.next() < 0.5 || !n ? 0 : rng.int(0, n - 1);
    sim[name].fill(value, from, from ? from + 1 : n);
  }
  const bytes = encodeCheckpoint(r), size = new DataView(bytes.buffer).getUint32(1, true), header = JSON.parse(new TextDecoder().decode(bytes.subarray(5, 5 + size))) as { sim: object | null };
  for (let k = rng.int(1, 4); k > 0; k--) change(rng.next() < 0.9 && header.sim ? header.sim : header, rng);
  const meta = new TextEncoder().encode(JSON.stringify(header)), out = new Uint8Array(bytes.length - size + meta.length);
  out[0] = bytes[0]!;
  new DataView(out.buffer).setUint32(1, meta.length, true);
  out.set(meta, 5);
  out.set(bytes.subarray(5 + size), 5 + meta.length);
  return out;
}

/** STATES=<how many for each part> and STATES_FROM=<another number> try others */
const PARTS = 16, EACH = Number(process.env.STATES ?? 130), FROM = Number(process.env.STATES_FROM ?? 0);
describe('States changed by chance', () => {
  // Every kind of moment: in a fight, right before a wave begins, and in the arena
  const moments = [room(1, 6), room(2, 12), room(3, 18), room(5, 9), room(6, 1, 'arena')];
  moments.forEach((r, i) => go(r, 400 + i * 90));
  const shop = room(4, 7);
  go(shop, 200);
  shop.sim!.openShop();
  const states = [...moments, shop].map(encodeCheckpoint);

  it.each(Array.from({ length: PARTS }, (_, i) => i))('are refused, or go on in ordinary time, part %i', (part) => {
    let taken = 0;
    for (let n = 0; n < EACH; n++) {
      const name = FROM + part * 100_000 + n, rng = new Rng(name), back = decodeCheckpoint(changed(rng.pick(states), rng), seed);
      if (!back) continue;
      taken++;
      const start = performance.now();
      // The next wave begins as well
      if (n % 3 === 0 && back.sim && !back.sim.arena) back.sim.startWave();
      // A full field shows soon enough how long it takes, and costs most of the time
      try { for (let t = 0; t < 150 && (t < 30 || (back.sim?.zn ?? 0) < 700); t += 10) go(back, 10); } catch (e) { throw new Error(`state ${name}`, { cause: e }); }
      // Usually it is a few hundredths of a second
      expect(performance.now() - start, `state ${name}`).toBeLessThan(10_000);
    }
    expect(taken).toBeGreaterThan(EACH / 20);
  }, 120_000);
});

describe('Looking for a place', () => {
  it('comes to an end where there is none', () => {
    const sim = new Sim(5, 1);
    sim.barrels = [];
    sim.map.solid.fill(1);
    sim.startWave();
    expect(sim.barrels).toEqual([]);
    for (const x of [1e300, NaN, Infinity]) {
      wallSpot(x, 5, 0, 14);
      sim.map.lineOfSight(5, 5, x, 5);
      sim.map.setBlocked([{ x: 75, y: 75 }]);
      sim.map.walled(5, 5, x, 5);
    }
  });
  it('takes a field only as the game makes them', () => {
    const made = new GameMap({ theme: 'yard', seed: 3 }), other = new GameMap({ theme: 'yard', seed: 4 }), [first, ...rest] = made.props;
    expect(other.rebuild(structuredClone(made.props), made.lamps)).toBe(true);
    expect([...other.solid]).toEqual([...made.solid]);
    for (const props of [[...made.props, first!], [...rest, { ...first!, w: 9 }], [...rest, { ...first!, c: 1 }], [...rest, { ...first!, c: 24, r: 16 }]]) expect(other.rebuild(props, [])).toBe(false);
  });
});
