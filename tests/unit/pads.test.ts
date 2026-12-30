import { describe, expect, it } from 'vitest';
import { PadPrefs, numbersOf, profileOf, readPad, type PadButton, type RawPad } from '../../src/pads';
import { LESSONS, Teacher, type Outcome } from '../../src/padteach';

const pad = (id: string, mapping: string, buttons: number, axes: number[]) => ({ id, mapping, axes, buttons: Array.from({ length: buttons }, () => ({ pressed: false, value: 0 })) });
const standard = (id: string) => pad(id, 'standard', 17, [0, 0, 0, 0]);
const raw = (id: string, buttons: number, axes: number[]) => pad(id, '', buttons, axes);

/** Names as the browsers build them, see the comment in src/pads.ts */
const PRO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const PS5 = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', PRO_LINUX = '057e-2009-Nintendo Switch Pro Controller';

describe('Which controller it is', () => {
  it('reads the numbers in the formats of all browsers', () => {
    expect(numbersOf(PRO)).toEqual({ vendor: 0x057e, product: 0x2009 });
    expect(numbersOf(PRO_LINUX)).toEqual({ vendor: 0x057e, product: 0x2009 });
    expect(numbersOf('57e-2009-Pro Controller')).toEqual({ vendor: 0x057e, product: 0x2009 }); // Safari leaves out zeros
    expect(numbersOf('Pro Controller Extended Gamepad')).toBeNull();
    expect(numbersOf('xinput')).toBeNull();
  });
  it.each([
    [XBOX, 'xbox', 'xbox'], ['xinput', 'xbox', 'xbox'], ['045e-028e-Microsoft X-Box 360 pad', 'xbox', 'xbox'], ['Xbox Wireless Controller Extended Gamepad', 'xbox', 'xbox'],
    [PS5, 'dualsense', 'playstation'], ['054c-0df2-DualSense Edge Wireless Controller', 'dualsense', 'playstation'], ['054c-09cc-Wireless Controller', 'playstation', 'playstation'],
    ['DualSense Wireless Controller (Vendor: 054c)', 'dualsense', 'playstation'], ['DUALSHOCK 4 Wireless Controller Extended Gamepad', 'playstation', 'playstation'],
    [PRO, 'switchPro', 'nintendo'], [PRO_LINUX, 'switchPro', 'nintendo'], ['Pro Controller Extended Gamepad', 'switchPro', 'nintendo'], ['Nintendo Co., Ltd. Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'switchPro', 'nintendo'],
    ['Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)', 'joyconPair', 'nintendo'], ['Joy-Con (L/R) Extended Gamepad', 'joyconPair', 'nintendo'],
    ['Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)', 'joyconLeft', 'nintendo'], ['Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)', 'joyconRight', 'nintendo'],
    ['HORIPAD S (STANDARD GAMEPAD Vendor: 0f0d Product: 00c1)', 'nintendo', 'nintendo'], ['20d6-a713-Controller', 'nintendo', 'nintendo'], ['0f0d-0067-HORIPAD ONE', 'unknown', 'xbox'],
    ['8BitDo SN30 Pro (Vendor: 2dc8 Product: 6001)', 'bitdo', 'nintendo'], ['2dc8-3106-8BitDo Ultimate Wireless', 'bitdo', 'xbox'], ['8BitDo Ultimate 2C (STANDARD GAMEPAD Vendor: 2dc8 Product: 301b)', 'bitdo', 'xbox'],
    ['0079-0006-Generic USB Joystick', 'unknown', 'xbox'],
  ])('%s', (id, model, family) => {
    expect(profileOf(standard(id))).toMatchObject({ model, family });
  });
});

describe('Labels', () => {
  const four = (p: RawPad) => { const { labels: l } = profileOf(p); return [l.A, l.B, l.X, l.Y]; };
  it('are the ones printed at that place', () => {
    expect(four(standard(XBOX))).toEqual(['A', 'B', 'X', 'Y']);
    expect(four(standard(PS5))).toEqual(['PsCross', 'PsCircle', 'PsSquare', 'PsTriangle']);
    expect(four(standard(PRO))).toEqual(['B', 'A', 'Y', 'X']);
    expect(profileOf(standard(PRO)).labels).toMatchObject({ LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', Back: '−', Start: '+' });
    expect(profileOf(standard(PS5)).labels.Back).toBe('Create');
    expect(profileOf(standard('054c-09cc-Wireless Controller')).labels.Back).toBe('Share');
    // Turned sideways, as Chrome does it
    expect(four(standard('Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)'))).toEqual(['A', 'X', 'B', 'Y']);
  });
  it('can be chosen for controllers that pretend to be others', () => {
    const p = profileOf(standard(XBOX), { labels: 'nintendo' });
    expect([p.model, p.family, p.labels.Y, p.labels.A]).toEqual(['nintendo', 'nintendo', 'X', 'B']);
    expect(p.mapping).toEqual(profileOf(standard(XBOX)).mapping);
  });
});

/** What is pressed when these buttons and axes are reported */
function pressed(p: ReturnType<typeof pad>, buttons: number[], axes: Record<number, number> = {}): PadButton[] {
  const now = { ...p, buttons: p.buttons.map((b, i) => (buttons.includes(i) ? { pressed: true, value: 1 } : b)), axes: p.axes.map((v, i) => axes[i] ?? v) };
  return [...readPad(now, profileOf(p).mapping).down];
}

describe('Where the buttons are', () => {
  it('with the standard mapping', () => {
    for (const id of [XBOX, PS5, PRO]) expect(pressed(standard(id), [0, 3, 6, 9, 12])).toEqual(['A', 'Y', 'LT', 'Start', 'Up']);
  });
  it('in Safari, which goes by the letters of Nintendo', () => {
    const p = standard('Pro Controller Extended Gamepad'), label = (b: number) => profileOf(p).labels[pressed(p, [b])[0]!];
    expect([0, 1, 2, 3].map(label)).toEqual(['A', 'B', 'X', 'Y']);
    const right = standard('Joy-Con (R) Extended Gamepad'), names = [0, 1, 2, 3].map((b) => profileOf(right).labels[pressed(right, [b])[0]!]);
    expect(names).toEqual(['A', 'B', 'X', 'Y']);
  });
  it('a Pro Controller without mapping, from the driver of Linux', () => {
    const p = raw(PRO_LINUX, 14, [0, 0, 0, 0, 0, 0]);
    expect([0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 12, 13].map((b) => pressed(p, [b])[0])).toEqual(['A', 'B', 'Y', 'X', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3']);
    expect(pressed(p, [], { 4: 1, 5: -1 })).toEqual(['Up', 'Right']);
    expect(readPad({ ...p, axes: [0.1, 0.2, 0.3, 0.4, 0, 0] }, profileOf(p).mapping)).toMatchObject({ lx: 0.1, ly: 0.2, rx: 0.3, ry: 0.4 });
  });
  it('an Xbox and a PlayStation controller without mapping on Linux', () => {
    const rest = [0, 0, -1, 0, 0, -1, 0, 0], xbox = raw('045e-028e-Microsoft X-Box 360 pad', 11, rest), ps = raw('054c-09cc-Sony Interactive Entertainment Wireless Controller', 13, rest);
    expect(pressed(xbox, [2, 6, 7, 10], { 5: 1, 7: 1 })).toEqual(['X', 'RT', 'Back', 'Start', 'R3', 'Down']);
    expect(pressed(ps, [2, 7, 8, 12])).toEqual(['Y', 'RT', 'Back', 'R3']);
    expect(pressed(xbox, [])).toEqual([]);
    expect(pressed(xbox, [], { 2: 0, 5: 0 })).toEqual([]); // never touched so far
  });
  it('one with a cable for the Switch, on Linux and on Windows', () => {
    const linux = raw('PowerA NSW (Vendor: 20d6 Product: a713)', 14, [0, 0, 0, 0, 0, 0]), windows = raw('PowerA NSW (Vendor: 20d6 Product: a713)', 14, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1.2857]);
    for (const p of [linux, windows]) expect([0, 1, 2, 3].map((b) => pressed(p, [b])[0])).toEqual(['X', 'A', 'B', 'Y']);
    expect(pressed(linux, [], { 5: -1 })).toEqual(['Up']);
    expect([-1, -0.714, -0.428, 0.142, 0.714, 1, 1.2857, 0].map((v) => pressed(windows, [], { 9: v }))).toEqual([['Up'], ['Up', 'Right'], ['Right'], ['Down'], ['Left'], ['Up', 'Left'], [], []]);
  });
  it('8BitDo counts from the right button on', () => {
    expect([0, 1, 3, 4, 6].map((b) => pressed(raw('8BitDo SN30 Pro (Vendor: 2dc8 Product: 6001)', 15, [0, 0, 0, 0, 0, 0]), [b])[0])).toEqual(['B', 'A', 'Y', 'X', 'LB']);
  });
  it('an unknown one does not press anything by itself', () => {
    for (const axes of [[0, 0], [0, 0, 0, 0], [0, 0, -1, 0, 0, -1], [0, 0, -1, 0, 0, -1, 0, 0]]) expect(pressed(raw('1234-5678-Thing', 12, axes), [])).toEqual([]);
  });
});

/** A person who does what the teacher says. at: where the browser reports each lesson, null: it is not there */
function teach(p: ReturnType<typeof pad>, at: (lesson: (typeof LESSONS)[number]) => number | [axis: number, value: number] | null): { teacher: Teacher; outcomes: Outcome[] } {
  const teacher = new Teacher(p, profileOf(p).mapping), outcomes: Outcome[] = [];
  let now = 0;
  const feed = () => { const o = teacher.feed(p, now += 16); if (o) outcomes.push(o); };
  feed();
  while (teacher.lesson) {
    const { lesson } = teacher, place = at(lesson!) ?? at('A')!;
    if (typeof place === 'number') {
      p.buttons[place] = { pressed: true, value: 1 }; feed(); feed();
      p.buttons[place] = { pressed: false, value: 0 }; feed(); feed();
    } else {
      const [axis, value] = place, rest = p.axes[axis]!;
      p.axes[axis] = value; feed(); feed();
      p.axes[axis] = rest; feed(); feed();
    }
    if (outcomes.length > 60) break;
  }
  return { teacher, outcomes };
}

describe('Teaching', () => {
  const ORDER = ['B', 'A', 'Y', 'X', 'LB', 'RB', 'Back', 'Start', 'L3', 'R3'];
  it('learns swapped buttons, triggers and the d-pad as axes, and a stick that is upside down', () => {
    const places: Record<string, [number, number]> = { LT: [2, 1], RT: [5, 1], Up: [7, -1], Down: [7, 1], Left: [6, -1], Right: [6, 1], lx: [0, 1], ly: [1, 1], rx: [3, 1], ry: [4, -1] };
    const p = raw('1234-5678-Thing', 10, [0, 0, -1, 0, 0, -1, 0, 0]);
    const { teacher, outcomes } = teach(p, (l) => places[l] ?? ORDER.indexOf(l));
    expect(outcomes.at(-1)).toBe('done');
    const m = teacher.mapping!;
    p.buttons[0] = { pressed: true, value: 1 };
    p.axes = [0.5, 0, 0.9, 0, -1, -1, 0, -1];
    expect(readPad(p, m)).toMatchObject({ lx: 0.5, ry: 1, down: new Set(['B', 'LT', 'Up']) });
    // It is still the same after a visit to the store
    let saved = '';
    new PadPrefs(null, (s) => { saved = s; }).set(p.id, { taught: m });
    expect(new PadPrefs(saved).of(p.id).taught).toEqual(m);
    expect(readPad(p, profileOf(p, new PadPrefs(saved).of(p.id)).mapping).down).toEqual(new Set(['B', 'LT', 'Up']));
  });
  it('learns a d-pad that is a single axis, also if it says 0 until it is touched', () => {
    for (const start of [1.2857, 0]) {
      const p = raw('1234-5678-Thing', 12, [0, 0, 0, 0, 0, 0, 0, 0, 0, start]), cross: Record<string, number> = { Up: -1, Right: -0.4286, Down: 0.1429, Left: 0.7143 };
      const teacher = new Teacher(p, profileOf(p).mapping);
      let now = 0;
      const feed = () => teacher.feed(p, now += 16);
      feed();
      while (teacher.lesson !== 'Up') teacher.skip();
      feed();
      for (const l of ['Up', 'Down', 'Left', 'Right']) { expect(teacher.lesson).toBe(l); p.axes[9] = cross[l]!; feed(); p.axes[9] = 1.2857; feed(); feed(); }
      for (const [l, v] of Object.entries(cross)) { p.axes[9] = v; expect([...readPad(p, teacher.mapping!).down], `${l} from ${start}`).toEqual([l]); }
    }
  });
  it('triggers that say 0 until they are touched rest at -1 afterwards', () => {
    const p = raw('1234-5678-Thing', 12, [0, 0, 0, 0, 0, 0, 0, 0]), teacher = new Teacher(p, profileOf(p).mapping);
    teacher.feed(p, 1);
    while (teacher.lesson !== 'LT') teacher.skip();
    const seen = [0, -0.95, -0.5, 0.2, 1, 1, 0, -1, -1].map((v, i) => { p.axes[2] = v; return teacher.feed(p, 16 * i); });
    expect(seen.filter(Boolean)).toEqual(['took']);
    expect(readPad(p, teacher.mapping!).lt).toBe(0);
    p.axes[2] = 1;
    expect(readPad(p, teacher.mapping!).lt).toBe(1);
  });
  it('the lower button skips, holding it gives up, and nothing stands for two things', () => {
    const p = raw('1234-5678-Thing', 12, [0, 0]), { teacher, outcomes } = teach(p, (l) => (l === 'A' ? 5 : null));
    expect(outcomes).toEqual(['took', ...Array(LESSONS.length - 2).fill('skipped'), 'done']);
    expect(teacher.mapping!.buttons).toMatchObject({ A: { b: 5 }, B: { b: 1 } });
    expect(teacher.mapping!.buttons.RB).toBeUndefined(); // had that place before

    const again = new Teacher(p, profileOf(p).mapping), set = (b: number, on: boolean) => { p.buttons[b] = { pressed: on, value: Number(on) }; };
    again.feed(p, 0);
    set(5, true); expect(again.feed(p, 10)).toBe('took'); set(5, false); again.feed(p, 20);
    set(6, true); expect(again.feed(p, 30)).toBe('took'); set(6, false); again.feed(p, 40);
    set(6, true); expect(again.feed(p, 50)).toBe('used'); set(6, false); again.feed(p, 60);
    set(5, true); expect([again.feed(p, 70), again.feed(p, 600), again.feed(p, 1100)]).toEqual([null, null, 'stopped']);
  });
  it('damaged data in the store are ignored', () => {
    for (const bad of ['{', '[]', 'null', '{"x":5}', '{"x":{"labels":"sega","taught":{"buttons":{"A":{"b":-1}},"sticks":{}}}}', '{"x":{"taught":{"buttons":{"Q":{"b":1}},"sticks":{}}}}']) expect(new PadPrefs(bad).of('x')).toEqual({});
  });
});
