import { describe, expect, it } from 'vitest';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { loadSim, saveSim } from '../../src/sim/save';
import { crowded, go, room, seed } from './rooms';

describe('Honest states', () => {
  it.each([1, 12, 25, 40, 80])('of wave %i can all be loaded', (wave) => {
    for (const s of wave < 25 ? [wave, wave + 1] : [wave]) {
      const r = room(s, wave);
      for (let k = 0; k < 7; k++) {
        go(r, 110);
        // Everything lies around at once: the fuses and coins of a whole field
        if (k === 5) r.sim!.zhp.fill(0.01, 0, r.sim!.zn);
        expect(decodeCheckpoint(encodeCheckpoint(r), seed), `seed ${s}, ${k}`).not.toBeNull();
        expect(loadSim(JSON.parse(JSON.stringify(saveSim(r.sim!)))), `saved, seed ${s}, ${k}`).not.toBeNull();
      }
    }
  }, 120_000);
  it('of six players can all be loaded, and stay below 120 KB', () => {
    for (const wave of [12, 19]) {
      const r = room(2, wave, 'waves', false, 6);
      expect(r.sim!.players).toHaveLength(6);
      for (let k = 0; k < 6; k++) {
        go(r, 200);
        const state = encodeCheckpoint(r);
        expect(decodeCheckpoint(state, seed), `wave ${wave}, ${k}`).not.toBeNull();
        expect(state.byteLength, `wave ${wave}, ${k}, ${r.sim!.zn} zombies`).toBeLessThan(120_000);
      }
    }
  }, 120_000);
  // Why it matters: docs/netcode.md of Couchgames, "How large a state may be"
  it('of six players whose items bring as many zombies as there can be stay below 200 KB as well', () => {
    const r = crowded(1, 25);
    let most = 0;
    for (let k = 0; k < 4; k++) {
      go(r, 250);
      // Every second one falls, and nobody has fetched the coins yet
      if (k === 3) { for (let i = 0; i < r.sim!.zn; i += 2) r.sim!.hurtZombie(i, 1e9, 0, 0, 0, false, false, 0); go(r, 2); }
      most = Math.max(most, r.sim!.zn);
      const state = encodeCheckpoint(r);
      expect(decodeCheckpoint(state, seed), `${k}`).not.toBeNull();
      expect(state.byteLength, `${k}, ${r.sim!.zn} zombies, ${r.sim!.coins.length} coins`).toBeLessThan(200_000);
    }
    expect(most).toBeGreaterThan(1500);
  }, 120_000);
  it('of the arena can all be loaded', () => {
    for (const s of [3, 4]) {
      const r = room(s, 1, 'arena');
      for (let k = 0; k < 25; k++) { go(r, 100); expect(decodeCheckpoint(encodeCheckpoint(r), seed), `seed ${s}, ${k}`).not.toBeNull(); }
    }
  });
});
