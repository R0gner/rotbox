import { describe, expect, it } from 'vitest';
import { DEFAULTS, LAYOUT_IDS, LOCK_KEY, actionsOf, allowed, menuKeys, readLayouts, rebind } from '../../src/controls';

const usual = DEFAULTS.keyboard;

describe('Changing keys', () => {
  it('replaces all keys of the action, but not its mouse button, and leaves the others alone', () => {
    const l = rebind(usual, 'primary', 'KeyF');
    expect(l).toEqual({ ...usual, primary: ['MouseLeft', 'KeyF'] });
    expect(usual.primary).toEqual(['MouseLeft', 'Space', 'KeyJ']);
    expect(rebind(l, 'primary', 'KeyG').primary).toEqual(['MouseLeft', 'KeyG']);
  });

  it('replaces only the mouse button when a new one is pressed', () => {
    expect(rebind(usual, 'primary', 'MouseMiddle')).toEqual({ ...usual, primary: ['MouseMiddle', 'Space', 'KeyJ'] });
    const l = rebind(usual, 'reload', 'MouseLeft');
    expect([l.reload, l.primary]).toEqual([['MouseLeft', 'KeyR'], ['Space', 'KeyJ']]);
  });

  it('swaps with an action that would be left with nothing', () => {
    const l = rebind(usual, 'reload', 'KeyW');
    expect([l.reload, l.up]).toEqual([['KeyW'], ['KeyR']]);
    // Q goes, L stays
    const m = rebind(usual, 'reload', 'KeyQ');
    expect([m.reload, m.ability1]).toEqual([['KeyQ'], ['KeyL']]);
    // Only a mouse button is left, and that is the one that is wanted
    const only = { ...usual, reload: ['MouseMiddle'] };
    expect(rebind(only, 'primary', 'MouseMiddle')).toEqual({ ...usual, primary: ['MouseMiddle', 'Space', 'KeyJ'], reload: ['MouseLeft'] });
    expect(rebind(only, 'up', 'MouseMiddle')).toEqual({ ...usual, up: ['MouseMiddle'], reload: ['KeyW'] });
  });

  it('never leaves an action without a key or a key with two actions', () => {
    for (const id of LAYOUT_IDS) {
      let l = DEFAULTS[id];
      const all = [...Object.values(DEFAULTS[id]).flat(), ...(id === 'pad' ? [] : ['MouseMiddle'])];
      for (let i = 0; i < 2000; i++) {
        l = rebind(l, actionsOf(l)[(i * 7) % actionsOf(l).length]!, all[(i * 5 + (i >> 4)) % all.length]!);
        const keys = Object.values(l).flat();
        expect(actionsOf(l).every((a) => l[a]!.length > 0)).toBe(true);
        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });

  it('refuses keys that menus, browser or another device need', () => {
    for (const k of ['Escape', 'Enter', 'NumpadEnter', 'F5', 'ControlLeft', 'AltRight', 'MetaRight', '', '<b>', 'A', 'LB']) expect(allowed('keyboard', k), k).toBe(false);
    for (const k of ['KeyF', 'ShiftLeft', 'AltLeft', 'Numpad4', 'ArrowUp', 'Comma', 'Tab', 'MouseLeft', 'MouseMiddle']) expect(allowed('keyboard', k), k).toBe(true);
    expect([allowed('pad', 'LB'), allowed('pad', 'Start'), allowed('pad', 'KeyA'), allowed('pad', 'MouseLeft')]).toEqual([true, false, false, false]);
  });
});

describe('Keys in menus', () => {
  it('keep working after a change, and the new one works, too', () => {
    expect(menuKeys('keyboard', rebind(usual, 'primary', 'KeyF'), 'primary')).toEqual(['KeyF', 'Space', 'KeyJ']);
  });

  it('leave the key that locks offers alone', () => {
    expect(menuKeys('keyboard', rebind(usual, 'primary', LOCK_KEY), 'primary')).toEqual(['Space', 'KeyJ']);
    expect(Object.values(usual).flat()).not.toContain(LOCK_KEY);
  });

  it('are never mouse buttons, those click', () => {
    expect(menuKeys('keyboard', usual, 'primary')).toEqual(['Space', 'KeyJ']);
    expect(menuKeys('keyboard', rebind(usual, 'ability1', 'MouseMiddle'), 'ability1')).toEqual(['KeyQ', 'KeyL']);
  });

  it('never mean two things at once', () => {
    expect(menuKeys('keyboard', rebind(usual, 'primary', 'KeyW'), 'primary')).toEqual(['Space', 'KeyJ']);
    expect(menuKeys('keyboard', rebind(usual, 'primary', 'ArrowUp'), 'primary')).not.toContain('ArrowUp');
    // The key that turns the pages of the shop
    expect(menuKeys('keyboard', rebind(usual, 'primary', 'Tab'), 'primary')).toEqual(['Space', 'KeyJ']);
    expect(menuKeys('pad', rebind(DEFAULTS.pad, 'ability1', 'Back'), 'ability1')).not.toContain('Back');
  });
});

describe('Saved keys', () => {
  it('come back as they were', () => {
    const mine = { keyboard: rebind(usual, 'primary', 'KeyF'), pad: rebind(DEFAULTS.pad, 'reload', 'LB') };
    expect(readLayouts(JSON.stringify(mine))).toEqual(mine);
  });

  it('from before left Alt was a usual key get it, own changes stay', () => {
    const changed = (l: object) => readLayouts(JSON.stringify({ keyboard: { ...usual, ...l } })).keyboard;
    expect(changed({ secondary: ['MouseRight', 'KeyV', 'KeyK'] })).toEqual(usual);
    expect(changed({ secondary: ['MouseRight', 'KeyC'] }).secondary).toEqual(['MouseRight', 'KeyC']);
    // Alt does something else now and must not come back as a second meaning
    const moved = rebind(usual, 'reload', 'AltLeft');
    expect(readLayouts(JSON.stringify({ keyboard: moved })).keyboard).toEqual(moved);
  });

  it('from the time when A, X, B and Y were shown name the shoulder buttons now, own changes stay', () => {
    const before = { primary: ['A', 'RT'], secondary: ['X', 'LT'], ability1: ['B', 'LB'], ability2: ['Y', 'RB'], reload: ['R3'] };
    expect(readLayouts(JSON.stringify({ pad: before })).pad).toEqual(DEFAULTS.pad);
    const mine = rebind(before, 'ability1', 'L3');
    expect(readLayouts(JSON.stringify({ pad: mine })).pad).toEqual({ ...DEFAULTS.pad, ability1: ['L3'] });
  });

  it('fall back to the defaults when damaged, without touching the other layout', () => {
    for (const s of [null, '', '{', '5', '[]', '{"keyboard":null}', '{"keyboard":7}', '{"kbm":null,"kb1":3}']) expect(readLayouts(s), String(s)).toEqual(DEFAULTS);
    const pad = rebind(DEFAULTS.pad, 'primary', 'RB');
    for (const primary of [[], ['Escape'], ['KeyW'], [7], 'Space', undefined])
      expect(readLayouts(JSON.stringify({ pad, keyboard: { ...usual, primary } }))).toEqual({ ...DEFAULTS, pad });
  });

  // Older versions had three keyboard layouts: with the mouse, without it, and a second player on the arrow keys
  const { aimUp, aimLeft, aimDown, aimRight, ...kbm } = usual, kb1 = { ...usual, primary: ['Space', 'KeyJ'], secondary: ['KeyV', 'KeyK'] };
  const old = { kbm, kb1, kb2: { up: ['ArrowUp'], primary: ['Numpad1'] } };
  const read = (changed: object) => readLayouts(JSON.stringify({ ...old, ...changed })).keyboard;

  it('from the time of several keyboard layouts: a changed one lives on, first the one with the mouse', () => {
    expect(read({})).toEqual(usual);
    // Some of them already knew left Alt
    expect(read({ kbm: { ...kbm, secondary: usual.secondary }, kb1: { ...kb1, secondary: ['AltLeft', 'KeyV', 'KeyK'] } })).toEqual(usual);
    expect(read({ kbm: { ...kbm, secondary: ['MouseRight', 'KeyV', 'KeyK'], reload: ['KeyF'] } })).toEqual({ ...usual, reload: ['KeyF'] });
    expect(read({ kbm: { ...kbm, reload: ['KeyF'] }, kb1: { ...kb1, reload: ['KeyG'] } })).toEqual({ ...usual, reload: ['KeyF'] });
    expect(read({ kb1: { ...kb1, primary: ['KeyF'], aimUp: ['KeyT'] } })).toEqual({ ...usual, primary: ['MouseLeft', 'KeyF'], aimUp: ['KeyT'] });
  });

  it('from that time never end up with a key used twice', () => {
    // The right button reloads already, so it does not come back as the second weapon
    expect(read({ kbm: { ...kbm, secondary: ['KeyV'], reload: ['MouseRight'] } })).toEqual({ ...usual, secondary: ['KeyV'], reload: ['MouseRight'] });
    // Walking with the arrow keys does not fit with aiming by them
    expect(read({ kbm: { ...kbm, up: ['ArrowUp'] } })).toEqual(usual);
    expect(read({ kbm: { up: ['Escape'] }, kb1: 'x' })).toEqual(usual);
  });
});
