import { describe, expect, it, vi } from 'vitest';
import type { Labels } from '../../src/input';

// The texts look for the language of the browser
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { Device, Keyboard, Pad } = await import('../../src/input');
const { DEFAULTS, menuKeys } = await import('../../src/controls');

class Stick extends Device {
  readonly id = 'test';
  readonly kind = 'pad';
  readonly name = 'test';
  readonly labels: Labels = ['', '', '', ''];
  readonly pageLabel = '';
  sign(): string { return ''; }
  y = 0;
  protected read(): void { this.my = this.y; }
}

/** How often "down" counts if the stick is held down during these frames, given in milliseconds */
function downs(frames: readonly number[]): number {
  const d = new Stick();
  let now = 5000, n = 0;
  d.menu(now);
  d.y = 1;
  for (const ms of frames) { now += ms; d.poll(); n += Number(d.menu(now).down); }
  return n;
}

describe('Directions in menus', () => {
  it('count once when pressed and repeat when held', () => {
    expect(downs(Array(20).fill(16))).toBe(1); // 0.3 s
    expect(downs(Array(63).fill(16))).toBe(6); // 1 s
    expect(downs(Array(30).fill(33))).toBe(6);
  });
  it('a slow frame does not turn a short press into a held one', () => {
    expect(downs([16, 900])).toBe(1);
    expect(downs([400, 400, 400, 400, 400])).toBe(1);
  });
});

describe('The buttons of the menus', () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const raw = { id: '', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
  vi.stubGlobal('navigator', { getGamepads: () => [raw] });
  const controller = (id: string) => { raw.id = id; for (const b of buttons) b.pressed = false; const d = new Pad(0, structuredClone(DEFAULTS)); d.poll(); d.menu(0); return d; };
  let now = 100;
  const press = (d: InstanceType<typeof Pad>, n: number, down = true) => { buttons[n]!.pressed = down; d.poll(); return d.menu(now += 16); };

  it('details are the right trigger, whatever it is called, and nothing else', () => {
    for (const [id, name] of [['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'RT'], ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'R2'], ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'ZR']] as const) {
      const d = controller(id);
      expect(d.sign('details')).toBe(name);
      expect(press(d, 7)).toMatchObject({ details: true, next: false, page: false, confirm: false });
      expect(press(d, 7), 'held').toMatchObject({ details: false });
      press(d, 7, false);
      for (const other of [0, 1, 2, 3, 4, 5, 6, 8]) { expect(press(d, other).details, `${name} ${other}`).toBe(false); press(d, other, false); }
    }
  });

  it('a single left Joy-Con has no right trigger, there it is the left one', () => {
    const d = controller('Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)');
    expect(d.sign('details')).toBe('ZL');
    expect(d.button('details')).toBe('LT');
    expect(press(d, 6).details).toBe(true);
  });

  it('offers are locked with the left trigger, and with the stick where there is only one trigger', () => {
    for (const [id, name, n] of [['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'LT', 6], ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'L2', 6], ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'ZL', 6], ['Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)', 'L3', 10], ['Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)', 'L3', 10]] as const) {
      const d = controller(id);
      expect(d.sign('lock'), id).toBe(name);
      expect(press(d, n), id).toMatchObject({ lock: true, details: false, prev: false, confirm: false });
      expect(press(d, n).lock, 'held').toBe(false);
      press(d, n, false);
      for (const other of [0, 1, 2, 3, 4, 5, 7, 8]) { expect(press(d, other).lock, `${name} ${other}`).toBe(false); press(d, other, false); }
    }
    expect(new Keyboard(structuredClone(DEFAULTS)).sign('lock')).toBe('T');
  });

  it('what has to be held begins with a press and lasts until it is let go', () => {
    const d = controller('Xbox 360 Controller (XInput STANDARD GAMEPAD)');
    expect(press(d, 3)).toMatchObject({ extra: true, holding: true });
    expect(press(d, 3)).toMatchObject({ extra: false, holding: true });
    expect(press(d, 3, false)).toMatchObject({ extra: false, holding: false });
  });

  it('R opens details on a keyboard and does nothing else there', () => {
    expect(new Keyboard(structuredClone(DEFAULTS)).sign('details')).toBe('R');
    expect(menuKeys('keyboard', DEFAULTS.keyboard, 'reload')).toEqual(['KeyR']);
    for (const a of ['primary', 'secondary', 'ability1', 'ability2'] as const) expect(menuKeys('keyboard', DEFAULTS.keyboard, a)).not.toContain('KeyR');
  });
});
