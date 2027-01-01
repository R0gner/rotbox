/** Nobody changes their mind with every step: whoever keeps a distance, follows somebody or stands at an edge does it calmly, and the picture shows no trembling. */
import { describe, expect, it } from 'vitest';
import { Helpers } from '../../src/render/helpers';
import { Places, Turns } from '../../src/render/turns';
import { SPITTER, Z_SPITTER, Z_WALKER, type CharacterId } from '../../src/sim/content';
import { CALM, calmRadius, paceAt } from '../../src/sim/levels/bullettime';
import { Sim, angleDiff, type Player } from '../../src/sim/sim';
import { addUnit, type Unit } from '../../src/sim/units';

const STILL = { mx: 0, my: 0, buttons: 0 };
/** A wave in which nothing spawns, far from everything solid */
function arena(char: CharacterId): Sim {
  const s = new Sim(3, 1, { characters: [char] }), p = s.players[0]!;
  s.startWave();
  s.toSpawn = 0;
  s.barrels = [];
  p.x = p.px = 900; p.y = p.py = 700; p.face = 0;
  s.spawnZombie(0, 1e5, 1e5, 0); // keeps the wave going
  s.zstun[0] = 1e9;
  s.step([STILL]);
  return s;
}
/** How often it changes between the two */
const changes = (of: readonly boolean[]): number => of.filter((now, i) => i > 0 && now !== of[i - 1]).length;

describe('in the rules', () => {
  it('a spitter backs off for a while and then stands', () => {
    const s = arena('survivor'), p = s.players[0]!, walks: boolean[] = [];
    s.spawnZombie(Z_SPITTER, p.x + SPITTER.near - 3, p.y, 0);
    const i = s.zn - 1;
    // Somebody comes slowly closer
    for (let n = 0; n < 180; n++) { p.hp = 1e6; s.step([{ ...STILL, mx: 0.15 }]); walks.push(Math.hypot(s.zx[i]! - s.zpx[i]!, s.zy[i]! - s.zpy[i]!) > 0.1); }
    expect(changes(walks)).toBeLessThanOrEqual(8);
  });
  it('a spitter between two players does not turn around in every step', () => {
    for (const [dx, dy] of [[0, 0], [1, 0], [3, 40], [-2, -90]] as const) {
      const s = new Sim(3, 2, { characters: ['survivor', 'gunner'] }), [a, b] = s.players as [Player, Player];
      s.startWave(); s.toSpawn = 0; s.barrels = [];
      a.x = a.px = 750; b.x = b.px = 1080; a.y = a.py = b.y = b.py = 700;
      s.spawnZombie(Z_SPITTER, 915 + dx, 700 + dy, 0);
      const i = s.zn - 1, turns: number[] = [];
      for (let n = 0; n < 180; n++) { const was = s.zrot[i]!; a.hp = b.hp = 1e6; s.step([STILL, STILL]); turns.push(angleDiff(s.zrot[i]!, was)); }
      expect(changes(turns.filter((t) => Math.abs(t) > 0.02).map((t) => t > 0)), `${dx} ${dy}`).toBeLessThan(15);
    }
  });
  it('whoever comes out of the night does not go in and out of it', () => {
    const s = arena('survivor'), p = s.players[0]!;
    // The way to the prey leads through the night again
    s.zones.push({ kind: 'night', owner: 0, x: p.x + 160, y: p.y, r: 100, life: 1e3, power: 1 });
    for (let n = 0; n < 24; n++) s.spawnZombie(Z_WALKER, p.x + 160 + Math.cos(n / 3.82) * 103, p.y + Math.sin(n / 3.82) * 103, 0);
    const turns = Array.from({ length: s.zn }, () => 0), last = turns.slice(), was = s.zrot.slice();
    for (let n = 0; n < 240; n++) {
      p.hp = 1e6; s.step([STILL]);
      for (let i = 1; i < s.zn; i++) {
        const turn = angleDiff(s.zrot[i]!, was[i]!);
        if (Math.abs(turn) > 0.02 && turn * last[i]! < 0) turns[i]!++;
        last[i] = turn; was[i] = s.zrot[i]!;
      }
    }
    expect(Math.max(...turns)).toBeLessThan(10);
  });
  it.each([['necromancer', 'risenWalker'], ['hunter', 'dog']] as const)('the helper of the %s walks along evenly', (char, kind) => {
    const s = arena(char), p = s.players[0]!, u = s.units.find((o) => o.kind === kind) ?? addUnit(s, p, kind, p.x - 60, p.y, 1)!, ways: number[] = [];
    u.life ||= 1e6;
    for (let n = 0; n < 150; n++) { u.hp = u.max; s.step([{ ...STILL, mx: 0.5 }]); if (n > 90) ways.push(Math.hypot(u.x - u.px, u.y - u.py)); }
    expect(Math.min(...ways)).toBeGreaterThan(0.5);
    for (const [i, way] of ways.entries()) if (i) expect(Math.abs(way - ways[i - 1]!), `step ${i}`).toBeLessThan(0.1);
    for (let n = 0; n < 60; n++) { u.hp = u.max; s.step([STILL]); }
    expect(Math.hypot(u.x - u.px, u.y - u.py), 'and stands when its owner does').toBeLessThan(0.01);
  });
  it('time comes back bit by bit at the edge of the slow circle, and half of it at the edge itself', () => {
    const p = { x: 0, y: 0, abilities: [{ tier: 1 }] } as unknown as Player, r = calmRadius(1), at = (x: number) => paceAt([p], x, 0);
    expect(at(r - CALM.rim)).toBeCloseTo(1 - CALM.slow);
    expect(at(r)).toBeCloseTo(1 - CALM.slow / 2);
    expect(at(r + CALM.rim)).toBe(1);
    for (let x = r - CALM.rim; x < r + CALM.rim; x++) expect(at(x + 1) - at(x)).toBeLessThan(0.05);
  });
});

describe('in the picture', () => {
  const DT = 1 / 60;
  it('whoever is torn between two sides that are nearly the same holds still', () => {
    const turns = new Turns(), shown: number[] = [];
    for (let n = 0; n < 60; n++) { turns.begin(DT); shown.push(turns.of(1, n % 4 < 2 ? 0 : 0.05)); }
    expect(Math.max(...shown.slice(20)) - Math.min(...shown.slice(20))).toBeLessThan(0.01);
  });
  it('a zombie that is pushed to and fro in a crowd stands, and is never far from where it is', () => {
    const places = new Places();
    for (let n = 0; n < 30; n++) { places.begin(); places.of(1, n % 2 ? 2 : 0, 0); if (n > 3) expect(places.x).toBeCloseTo(places.x < 1 ? 0.8 : 1.2, 5); }
    for (let n = 0; n < 50; n++) { places.begin(); places.of(1, n * 3, n); expect(Math.hypot(places.x - n * 3, places.y - n)).toBeLessThanOrEqual(1.21); }
  });
  it('a helper comes and goes within a moment', () => {
    const helpers = new Helpers(), u = { id: 4 } as Unit, there: number[] = [], left: number[] = [];
    for (let n = 0; n < 20; n++) { helpers.begin(DT); there.push(helpers.of(u, 5, 6)); helpers.gone(() => { throw new Error('it is still there'); }); }
    expect(there[0]).toBeLessThan(0.2);
    expect(there.at(-1)).toBe(1);
    for (let n = 0; n < 20; n++) { helpers.begin(DT); helpers.gone((_u, x, y, much) => { expect([x, y]).toEqual([5, 6]); left.push(much); }); }
    expect(left[0]).toBeGreaterThan(0.8);
    expect(left.at(-1)).toBeLessThan(0.2);
    expect(left.length).toBeLessThan(10);
  });
});
