import { describe, expect, it } from 'vitest';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { loadSim, saveSim } from '../../src/sim/save';
import { go, room, seed } from './rooms';

describe('Honest states', () => {
  it.each([1, 12, 25, 40, 55, 80])('of wave %i can all be loaded', (wave) => {
    for (const s of wave < 40 ? [wave, wave + 1] : [wave]) {
      const r = room(s, wave);
      for (let k = 0; k < 14; k++) {
        go(r, 110);
        // Everything lies around at once: the fuses and coins of a whole field
        if (k === 9) r.sim!.zhp.fill(0.01, 0, r.sim!.zn);
        expect(decodeCheckpoint(encodeCheckpoint(r), seed), `seed ${s}, ${k}`).not.toBeNull();
        expect(loadSim(JSON.parse(JSON.stringify(saveSim(r.sim!)))), `saved, seed ${s}, ${k}`).not.toBeNull();
      }
    }
  }, 120_000);
  it('of the arena can all be loaded', () => {
    for (const s of [3, 4]) {
      const r = room(s, 1, 'arena');
      for (let k = 0; k < 25; k++) { go(r, 100); expect(decodeCheckpoint(encodeCheckpoint(r), seed), `seed ${s}, ${k}`).not.toBeNull(); }
    }
  });
});
