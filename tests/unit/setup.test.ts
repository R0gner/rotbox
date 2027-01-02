/** What a device keeps of the choice before a game */
import { describe, expect, it } from 'vitest';
import { decodeCheckpoint, encodeCheckpoint } from '../../src/net/checkpoint';
import { DEFAULT_SETTINGS, readSettings } from '../../src/net/protocol';
import { forDevice, fromDevice } from '../../src/setup';
import { FIELD_CHOICES, THEME_CHOICES } from '../../src/sim/fields';
import { loadSim, saveSim } from '../../src/sim/save';
import { Sim } from '../../src/sim/sim';
import { room } from './rooms';

const kept = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown;

describe('The field that was chosen', () => {
  it('is a new one after every boss for whoever has chosen nothing', () => {
    expect(DEFAULT_SETTINGS.fields).toBe('boss');
    for (const v of [null, undefined, {}, [], 'x', 3, { fields: 'sometimes' }]) expect([fromDevice(v).fields, readSettings(v).fields]).toEqual(['boss', 'boss']);
  });
  it('was never chosen where an older version has written "new", and everything else there stays', () => {
    const old = { ...DEFAULT_SETTINGS, difficulty: 'hard', friendlyFire: true };
    expect(fromDevice({ ...old, fields: 'new' })).toEqual({ ...old, fields: 'boss' });
    expect(fromDevice({ ...old, fields: 'same' })).toEqual({ ...old, fields: 'same' });
  });
  it('is kept from now on, whichever it is', () => {
    for (const fields of FIELD_CHOICES) {
      const s = { ...DEFAULT_SETTINGS, fields };
      expect(fromDevice(kept(forDevice(s)))).toEqual(s);
      // Also after the next change
      expect(fromDevice(kept(forDevice({ ...fromDevice(kept(forDevice(s))), friendlyFire: true }))).fields).toBe(fields);
    }
  });
  it('keeps its meaning on the line, in a room and in a run', () => {
    for (const fields of FIELD_CHOICES) {
      expect(readSettings({ ...DEFAULT_SETTINGS, fields }).fields).toBe(fields);
      expect(loadSim(kept(saveSim(new Sim(3, 1, { fields }))))!.fields).toBe(fields);
      const r = room(3, 2);
      Object.assign(r, { settings: { ...DEFAULT_SETTINGS, fields } });
      r.sim!.fields = fields;
      const b = decodeCheckpoint(encodeCheckpoint(r), () => 1)!;
      expect([b.sim!.fields, (b as unknown as { settings: { fields: string } }).settings.fields]).toEqual([fields, fields]);
    }
  });
});

describe('The map that was chosen', () => {
  it('is any of them by chance for whoever has chosen nothing, and where an older version has written the rest', () => {
    const { theme: _, ...old } = { ...DEFAULT_SETTINGS, difficulty: 'hard' as const };
    for (const v of [null, {}, old, { ...old, theme: 'toString' }, { ...old, theme: 3 }]) expect([fromDevice(v).theme, readSettings(v).theme]).toEqual(['mixed', 'mixed']);
    expect(fromDevice(old)).toEqual({ ...old, theme: 'mixed' });
  });
  it('is kept on a device, on the line, in a room and in a run', () => {
    for (const theme of THEME_CHOICES) {
      const s = { ...DEFAULT_SETTINGS, theme };
      expect([fromDevice(kept(forDevice(s))), readSettings(kept(s))]).toEqual([s, s]);
      const r = room(3, 2);
      Object.assign(r, { settings: s });
      r.sim!.theme = theme;
      const b = decodeCheckpoint(encodeCheckpoint(r), () => 1)!;
      expect([b.sim!.theme, (b as unknown as { settings: unknown }).settings]).toEqual([theme, s]);
    }
  });
  it('a run that has begun stays what it is, whatever the room has chosen for the next one', () => {
    const a = new Sim(3, 1, { theme: 'forest', fields: 'boss' }), b = loadSim(kept(saveSim(a)))!;
    for (const x of [a, b]) { x.wave = 5; x.toSpawn = 0; x.zn = 0; x.openShop(); }
    expect([b.theme, b.map.field!.theme, b.map.field]).toEqual(['forest', 'forest', a.map.field]);
  });
});
