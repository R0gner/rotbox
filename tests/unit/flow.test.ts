import { expect, it } from 'vitest';
import { COLS, GameMap, ROWS, TILE } from '../../src/sim/map';
import { Rng } from '../../src/sim/rng';

const at = (c: number, r: number) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE });
const fresh = (map: GameMap, targets: { x: number; y: number }[]) => { const dist = new Int16Array(COLS * ROWS); map.updateFlow(targets, dist); return dist; };

it('the way to the players is never an old one, although it is only worked out again when something has moved', () => {
  const map = new GameMap(new Rng(7)), wall = [at(20, 16)];
  const steps: [{ x: number; y: number }[], { x: number; y: number }[]][] = [
    [[at(24, 16)], []], [[at(24, 16)], []], [[at(25, 16)], []], [[at(25, 16), at(2, 2)], []], [[at(2, 2)], []],
    [[at(2, 2)], wall], [[at(2, 2)], [at(3, 2)]], [[at(2, 2)], []],
  ];
  for (const [targets, walls] of steps) {
    map.setBlocked(walls);
    map.updateFlow(targets);
    expect(map.dist).toEqual(fresh(map, targets));
  }
});
