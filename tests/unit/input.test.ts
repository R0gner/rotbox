import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Labels } from '../../src/input';

// The texts look for the language of the browser
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
const { Device, Keyboard, Pad } = await import('../../src/input');
const { PadPrefs, profileOf } = await import('../../src/pads');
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

  it('details are the right stick pressed in and nothing else, the right trigger explains', () => {
    for (const [id, name] of [['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'RT'], ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'R2'], ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'ZR']] as const) {
      const d = controller(id);
      expect([d.sign('details'), d.sign('info')]).toEqual(['R3', name]);
      expect(press(d, 11)).toMatchObject({ details: true, info: false, next: false, page: false, confirm: false });
      expect(press(d, 11), 'held').toMatchObject({ details: false });
      press(d, 11, false);
      for (const other of [0, 1, 2, 3, 4, 5, 6, 7, 8, 10]) { expect(press(d, other), `${name} ${other}`).toMatchObject({ details: false, info: other === 7 }); press(d, other, false); }
    }
  });

  const JOYCONS = [['Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)', 'L3', 'ZL', 6], ['Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)', 'R3', 'ZR', 7]] as const;
  it('a single Joy-Con: its stick pressed in is for details, its one trigger locks', () => {
    for (const [id, stick, trigger, n] of JOYCONS) {
      const d = controller(id);
      expect([d.button('details'), d.sign('details'), d.sign('lock')], id).toEqual(['L3', stick, trigger]);
      expect(press(d, 10), id).toMatchObject({ details: true, lock: false });
      press(d, 10, false);
      expect(press(d, n), id).toMatchObject({ details: false, lock: true });
      press(d, n, false);
    }
  });

  it('a controller without a stick to press keeps the trigger for details', () => {
    const prefs = new PadPrefs(), known = profileOf({ ...raw, id: 'Odd pad' }).mapping, { L3, R3, ...rest } = known.buttons;
    prefs.set('Odd pad', { taught: { ...known, buttons: rest } });
    raw.id = 'Odd pad';
    const d = new Pad(0, structuredClone(DEFAULTS), prefs);
    d.poll();
    expect([L3 && R3 && d.button('details'), d.button('lock')]).toEqual(['RT', 'LT']);
  });

  describe('pressing a stick in tilts it', () => {
    let clock = 1000;
    const time = vi.spyOn(performance, 'now').mockImplementation(() => clock);
    afterAll(() => time.mockRestore());
    /** One frame: how far the stick is pushed down, and whether it is pressed in */
    const frame = (d: InstanceType<typeof Pad>, axis: number, far: number, down: boolean, n: number) => { clock += 16; raw.axes[axis] = far; return press(d, n, down); };

    it('a slight tilt neither scrolls nor hinders, until a moment after letting go', () => {
      const d = controller('Xbox 360 Controller (XInput STANDARD GAMEPAD)');
      expect(frame(d, 3, 0.5, true, 11)).toMatchObject({ details: true, scroll: 0 });
      expect(frame(d, 3, 0.6, true, 11)).toMatchObject({ details: false, scroll: 0 });
      expect(frame(d, 3, 0.5, false, 11)).toMatchObject({ details: false, scroll: 0 });
      clock += 200;
      expect(frame(d, 3, 0.5, false, 11).scroll).toBe(0.5);
      frame(d, 3, 0, false, 11);
    });
    it('whoever scrolls and presses it in by accident goes on scrolling', () => {
      const d = controller('Xbox 360 Controller (XInput STANDARD GAMEPAD)');
      expect(frame(d, 3, 1, false, 11).scroll).toBe(1);
      expect(frame(d, 3, 1, true, 11)).toMatchObject({ details: false, scroll: 1 });
      // Letting it come back while it is still down is no new press
      expect(frame(d, 3, 0.2, true, 11).details).toBe(false);
      expect(frame(d, 3, 0, false, 11).details).toBe(false);
      expect(frame(d, 3, 0, true, 11).details).toBe(true);
      frame(d, 3, 0, false, 11);
    });
    it('the only stick of a Joy-Con does not move the selection when it is pressed in', () => {
      for (const [id] of JOYCONS) {
        const d = controller(id);
        expect(frame(d, 1, 0.6, true, 10), id).toMatchObject({ details: true, down: false });
        expect(frame(d, 1, 0.6, false, 10).down, id).toBe(false);
        clock += 200;
        expect(frame(d, 1, 0.6, false, 10).down, id).toBe(true);
        frame(d, 1, 0, false, 10);
        clock += 200;
      }
    });
    it('in the fight the aim stays while the stick is pressed in for a reload', () => {
      const d = controller('Xbox 360 Controller (XInput STANDARD GAMEPAD)');
      frame(d, 3, 0.6, true, 11);
      expect(d.consume()).toMatchObject({ ax: 0, ay: 1 });
      frame(d, 3, 0, false, 11);
    });
  });

  it('offers are locked with the left trigger, and with the only one of a single Joy-Con', () => {
    for (const [id, name, n] of [['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'LT', 6], ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'L2', 6], ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'ZL', 6], ['Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)', 'ZL', 6], ['Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)', 'ZR', 7]] as const) {
      const d = controller(id);
      expect(d.sign('lock'), id).toBe(name);
      expect(press(d, n), id).toMatchObject({ lock: true, details: false, prev: false, confirm: false });
      expect(press(d, n).lock, 'held').toBe(false);
      press(d, n, false);
      for (const other of [0, 1, 2, 3, 4, 5, 6, 7, 8, 10].filter((b) => b !== n)) { expect(press(d, other).lock, `${name} ${other}`).toBe(false); press(d, other, false); }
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
