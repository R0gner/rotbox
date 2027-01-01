/**
 * Which controller this is, what is printed on its buttons, and where the browser reports them. No DOM in here,
 * input.ts reads the devices.
 *
 * The game names buttons by their POSITION, with the letters of an Xbox controller: A is the lower one, B the right
 * one, X the left one, Y the upper one. Key settings are stored that way. What is printed there is a label.
 *
 * Confirmed in the sources of the browsers, the Linux kernel and SDL (December 2026):
 * - Chrome: "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)", without the words in capitals if it does not
 *   know the mapping. It reads Nintendo controllers itself on every system, by position (nintendo_controller.cc). Two
 *   Joy-Cons become one "Joy-Con L+R" with the product 200e. A single one is turned to be held sideways.
 * - Everything that speaks XInput is "Xbox 360 Controller (XInput STANDARD GAMEPAD)" in Chrome and "xinput" in Firefox on
 *   Windows. A controller of another kind that pretends to be one of those cannot be told apart, so there is a choice.
 * - Firefox: "057e-2009-Pro Controller". On Windows by position. On Linux it is the standard mapping today, by position
 *   for the official driver; older versions (up to 115 for certain) report buttons and axes in the order of the kernel
 *   and no mapping: NINTENDO_LINUX for hid-nintendo.
 *   On macOS all axes of the Pro Controller end up on the first one, no mapping can repair that.
 * - Safari: "Pro Controller Extended Gamepad", a name without numbers. The system passes on the buttons of Nintendo controllers
 *   by their LETTER, not by position (SDL swaps them back for the same reason). Other controllers: "57e-2009-Name",
 *   without leading zeros and without a mapping.
 * Assumed: that controllers of HORI, PowerA and PDP for the Switch all report the order that Chrome has for one from HORI and
 * SDL for the others on Linux, also on Windows and macOS. That 8BitDo prints Nintendo letters on what is not sold for Xbox or PC.
 */
import type { PAD_KEYS } from './controls';

export type PadKey = (typeof PAD_KEYS)[number] | 'Start';
/** Everything a controller can have. Extra: the capture button or the touchpad */
export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home', 'Extra'] as const;
export type PadButton = (typeof PAD_BUTTONS)[number];
export const AXES = ['lx', 'ly', 'rx', 'ry'] as const;
export type Axis = (typeof AXES)[number];

/**
 * Where something is reported. b: number of a button. a: number of an axis, d: its value when pressed, r: when released.
 * h: an axis that stands for the whole d-pad, at: its value in this direction. It goes round in steps of 2/7 and is above 1 when released.
 */
export type Source = { b: number } | { a: number; d: number; r: number } | { h: number; at: number };
/** s: -1 if the axis is upside down */
export interface Stick { a: number; s: 1 | -1 }
export interface Mapping { buttons: Partial<Record<PadButton, Source>>; sticks: Partial<Record<Axis, Stick>> }

export const FAMILIES = ['xbox', 'playstation', 'nintendo'] as const;
export type Family = (typeof FAMILIES)[number];
export type Model = 'xbox' | 'playstation' | 'dualsense' | 'switchPro' | 'joyconPair' | 'joyconLeft' | 'joyconRight' | 'nintendo' | 'bitdo' | 'phone' | 'unknown';
/** What a browser says about a controller, as far as it matters here */
export interface RawPad {
  readonly id: string;
  readonly mapping: string;
  /** The lobby has read it, so its buttons may stand in another order than where this browser shows them itself */
  readonly passed?: boolean;
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly axes: readonly number[];
}

// ── Labels ─────────────────────────────────────────────────────────

type LabelsOf = Readonly<Record<PadButton, string>>;
const ARROW_LABELS = { Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight' } as const;
const XBOX: LabelsOf = { ...ARROW_LABELS, A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', Back: 'Back', Start: 'Start', L3: 'L3', R3: 'R3', Home: 'Xbox', Extra: 'Share' };
const PLAYSTATION: LabelsOf = { ...XBOX, A: 'PsCross', B: 'PsCircle', X: 'PsSquare', Y: 'PsTriangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Back: 'Share', Start: 'Options', Home: 'PS', Extra: 'Touchpad' };
const NINTENDO: LabelsOf = { ...XBOX, A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', Back: '−', Start: '+', Home: 'Home', Extra: 'Capture' };
const LABELS: Record<Family, LabelsOf> = { xbox: XBOX, playstation: PLAYSTATION, nintendo: NINTENDO };
/** Where a model differs from its family */
const OWN: Partial<Record<Model, Partial<LabelsOf>>> = {
  dualsense: { Back: 'Create' }, // the one of the PlayStation 5 has another name for the button at the left
  // Held sideways, as Chrome reports them. SL and SR are the shoulder buttons then
  joyconLeft: { A: 'ArrowLeft', B: 'ArrowDown', X: 'ArrowUp', Y: 'ArrowRight', LB: 'SL', RB: 'SR', Back: 'L', Start: '−', Home: 'Capture' },
  joyconRight: { A: 'A', B: 'X', X: 'B', Y: 'Y', LB: 'SL', RB: 'SR', Back: 'R', Start: '+', L3: 'R3' }, // reported as the left stick, but it is the right one of the pair
};
/** What a single Joy-Con does not have */
const NOT_THERE: Partial<Record<Model, readonly PadButton[]>> = {
  phone: ['RB', 'Back', 'L3', 'Up', 'Down', 'Left', 'Right', 'Home', 'Extra'],
  joyconLeft: ['RT', 'R3', 'Up', 'Down', 'Left', 'Right', 'Extra'], joyconRight: ['LT', 'R3', 'Up', 'Down', 'Left', 'Right', 'Extra'],
};

// ── Mappings ───────────────────────────────────────────────────────

const number = (b: number): Source => ({ b });
const push = (a: number, d: 1 | -1): Source => ({ a, d, r: 0 });
/** A trigger that is an axis from -1 to 1 */
const trigger = (a: number): Source => ({ a, d: 1, r: -1 });
type Buttons = Mapping['buttons'];
const inOrder = (order: readonly (PadButton | '')[]): Buttons => Object.fromEntries(order.flatMap((k, i) => (k ? [[k, number(i)]] : [])));
const sticks = (lx: number, ly: number, rx: number, ry: number): Mapping['sticks'] => ({ lx: { a: lx, s: 1 }, ly: { a: ly, s: 1 }, rx: { a: rx, s: 1 }, ry: { a: ry, s: 1 } });
/** The d-pad as two axes, as Linux reports it */
const cross = (x: number, y: number): Buttons => ({ Left: push(x, -1), Right: push(x, 1), Up: push(y, -1), Down: push(y, 1) });
const HAT_STEP = 2 / 7;
/** The d-pad as one axis: number 9 in Chrome on Windows and macOS (DpadFromAxis) */
const hat = (h: number): Buttons => ({ Up: { h, at: -1 }, Right: { h, at: -1 + 2 * HAT_STEP }, Down: { h, at: -1 + 4 * HAT_STEP }, Left: { h, at: -1 + 6 * HAT_STEP } });

/** W3C Gamepad, "standard gamepad". The touchpad and the capture button come after it. */
const STANDARD: Mapping = { buttons: inOrder(PAD_BUTTONS), sticks: sticks(0, 1, 2, 3) };
/** Reported by letter: see Safari above */
const BY_LETTER: Mapping = { ...STANDARD, buttons: { ...STANDARD.buttons, A: number(1), B: number(0), X: number(3), Y: number(2) } };
/** A single Joy-Con there: only B and X have changed places (SDL) */
const JOYCON_BY_LETTER: Mapping = { ...STANDARD, buttons: { ...STANDARD.buttons, B: number(2), X: number(1) } };
/** The xpad driver of Linux, and whoever imitates it */
const XPAD: Mapping = { buttons: { ...inOrder(['A', 'B', 'X', 'Y', 'LB', 'RB', 'Back', 'Start', 'Home', 'L3', 'R3']), LT: trigger(2), RT: trigger(5), ...cross(6, 7) }, sticks: sticks(0, 1, 3, 4) };
/** hid-playstation and hid-sony */
const SONY_LINUX: Mapping = { buttons: { ...inOrder(['A', 'B', 'Y', 'X', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Home', 'L3', 'R3']), ...cross(6, 7) }, sticks: sticks(0, 1, 3, 4) };
/** hid-nintendo, X and Y the other way round than Xbox and the capture button in the middle */
const NINTENDO_LINUX: Mapping = { buttons: { ...inOrder(['A', 'B', 'Y', 'X', 'Extra', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Home', 'L3', 'R3']), ...cross(4, 5) }, sticks: sticks(0, 1, 2, 3) };
/** Both Joy-Cons as one (joycond): the d-pad consists of buttons */
const JOYCOND: Mapping = { ...NINTENDO_LINUX, buttons: { ...NINTENDO_LINUX.buttons, Up: number(14), Down: number(15), Left: number(16), Right: number(17) } };
/** The Pro Controller of the Switch 2 without a driver of its own (SDL) */
const SWITCH2: Mapping = {
  buttons: inOrder(['A', 'B', 'X', 'Y', 'RB', 'RT', 'Start', 'R3', 'Down', 'Right', 'Left', 'Up', 'LB', 'LT', 'Back', 'L3', 'Home', 'Extra']),
  sticks: { lx: { a: 0, s: 1 }, ly: { a: 1, s: -1 }, rx: { a: 2, s: 1 }, ry: { a: 3, s: -1 } },
};

/** Without a driver of its own a controller reports its buttons in its own order. Sticks and d-pad depend on the system. */
function plain(order: readonly (PadButton | '')[], axes: number): Mapping {
  const buttons = inOrder(order);
  // Chrome on Windows and macOS counts the axes by their number in the HID tables
  if (axes >= 10) return { buttons: { ...buttons, ...hat(9) }, sticks: sticks(0, 1, 2, 5) };
  // Linux: the d-pad comes last, triggers may stand before it
  if (axes >= 6) return { buttons: { ...buttons, ...cross(axes - 2, axes - 1) }, sticks: sticks(0, 1, 2, 3) };
  return { buttons, sticks: axes >= 4 ? sticks(0, 1, 2, 3) : { lx: { a: 0, s: 1 }, ly: { a: 1, s: 1 } } };
}
const MIDDLE = ['LB', 'RB', 'LT', 'RT', 'Back', 'Start'] as const;
/** HORIPAD and other controllers with a cable for the Switch */
const WIRED = ['X', 'A', 'B', 'Y', ...MIDDLE, 'L3', 'R3', 'Home', 'Extra'] as const;
/** 8BitDo counts from A on: with Nintendo letters that is the right one. Two numbers are left out */
const BITDO = ['B', 'A', '', 'Y', 'X', '', ...MIDDLE, 'Home', 'L3', 'R3'] as const;
const BITDO_XBOX = ['A', 'B', '', 'X', 'Y', '', ...MIDDLE, 'Home', 'L3', 'R3'] as const;

/** Nobody knows it and there is no mapping. Most of those are on Linux and look like Xbox controllers. */
function guess(p: RawPad): Mapping {
  if (p.axes.length >= 10) return plain(PAD_BUTTONS.slice(0, 12), p.axes.length);
  if (p.axes.length >= 8) return XPAD;
  // Its other axes could be anything: rather a dead stick than one that aims all the time
  return plain(['A', 'B', 'X', 'Y', 'LB', 'RB', 'Back', 'Start', '', 'L3', 'R3', '', 'Up', 'Down', 'Left', 'Right'], 0);
}

// ── Recognising ────────────────────────────────────────────────────

interface Numbers { vendor: number; product: number }
/** Vendor and product in the formats of the browsers, null if they are not in there */
export function numbersOf(id: string): Numbers | null {
  const found = /Vendor: ([\da-f]{4}) Product: ([\da-f]{4})/i.exec(id) ?? /^([\da-f]{1,4})-([\da-f]{1,4})-/i.exec(id);
  return found && { vendor: parseInt(found[1]!, 16), product: parseInt(found[2]!, 16) };
}

const SWITCH_MODELS: Record<number, Model> = {
  0x2006: 'joyconLeft', 0x2067: 'joyconLeft', 0x2007: 'joyconRight', 0x2066: 'joyconRight', 0x2008: 'joyconPair', 0x200e: 'joyconPair', 0x2068: 'joyconPair', 0x2009: 'switchPro', 0x2069: 'switchPro',
};
/** Controllers for the Switch from vendors that also make others (SDL) */
const FOR_SWITCH: Record<number, readonly number[]> = {
  0x0f0d: [0x0092, 0x00aa, 0x00c1, 0x00dc, 0x00f0, 0x00f6], // HORI
  0x0e6f: [0x0180, 0x0181, 0x0184, 0x0185, 0x0186, 0x0187, 0x0188, 0x018b, 0x018c, 0x0193, 0x0196, 0x0197, 0x0198], // PDP
  0x20d6: [0xa711, 0xa712, 0xa713, 0xa714, 0xa715, 0xa716, 0xa718], // PowerA
};
/** These two talk like the Pro Controller, not like the ones with a cable (SDL) */
const WIRELESS = new Set([0x0f0d00f6, 0x0e6f0186]);
/** 8BitDo, from SDL's database: those with the letters of Xbox that count the buttons in their own way ... */
const BITDO_FOR_XBOX = new Set([0x3011, 0x3012, 0x3013, 0x3015, 0x3016, 0x3017, 0x301b, 0x301d, 0x6012]);
/** ... and those that imitate a controller for Xbox altogether */
const BITDO_AS_XBOX = (product: number) => [0x20, 0x21].includes(product >> 8) || [0x3106, 0x310a, 0x310b].includes(product);

interface Known { model: Model; family: Family; mapping?: Mapping }
/** What a phone is called that the lobby of Couchgames has made a controller */
export const PHONE = 'Couchgames phone';
const NAMES: readonly (readonly [RegExp, Known])[] = [
  [new RegExp(`^${PHONE}$`), { model: 'phone', family: 'xbox' }],
  [/xbox|xinput|x-box/i, { model: 'xbox', family: 'xbox' }],
  [/dualsense/i, { model: 'dualsense', family: 'playstation' }],
  [/playstation|dualshock/i, { model: 'playstation', family: 'playstation' }],
  [/joy-?con.*(l\/r|l\+r)|combined joy-?con/i, { model: 'joyconPair', family: 'nintendo' }],
  [/joy-?con.*\(l\)|left joy-?con/i, { model: 'joyconLeft', family: 'nintendo' }],
  [/joy-?con.*\(r\)|right joy-?con/i, { model: 'joyconRight', family: 'nintendo' }],
  [/^(nintendo switch )?pro controller\b|switch (2 )?pro/i, { model: 'switchPro', family: 'nintendo' }],
  [/nintendo|joy-?con|\bswitch\b/i, { model: 'nintendo', family: 'nintendo' }],
];
const byName = (id: string): Known => NAMES.find(([name]) => name.test(id))?.[1] ?? { model: 'unknown', family: 'xbox' };

function nintendo(p: RawPad, product: number): Known {
  const model = SWITCH_MODELS[product] ?? 'nintendo', raw = product === 0x2069 ? SWITCH2 : /combined/i.test(p.id) || p.buttons.length >= 18 ? JOYCOND : NINTENDO_LINUX;
  return { model, family: 'nintendo', mapping: p.axes.length >= 10 ? plain(PAD_BUTTONS.slice(0, 12), p.axes.length) : raw };
}
function bitdo(p: RawPad, product: number): Known {
  if (BITDO_AS_XBOX(product)) return { model: 'bitdo', family: 'xbox', mapping: XPAD };
  const xbox = BITDO_FOR_XBOX.has(product);
  return { model: 'bitdo', family: xbox ? 'xbox' : 'nintendo', mapping: plain(xbox ? BITDO_XBOX : BITDO, p.axes.length) };
}

/** What the numbers and the name say. mapping: where things are if the browser does not know it */
function recognise(p: RawPad): Known {
  const numbers = numbersOf(p.id), named = byName(p.id);
  if (!numbers) return named;
  const { vendor, product } = numbers;
  switch (vendor) {
    case 0x057e: return nintendo(p, product);
    case 0x054c: return { model: product === 0x0ce6 || product === 0x0df2 ? 'dualsense' : 'playstation', family: 'playstation', mapping: SONY_LINUX };
    case 0x045e: return { model: 'xbox', family: 'xbox' };
    case 0x2dc8: return bitdo(p, product);
  }
  if (!FOR_SWITCH[vendor]?.includes(product) && named.family !== 'nintendo') return named;
  const order = WIRELESS.has(vendor * 0x10000 + product) ? PAD_BUTTONS.slice(0, 12) : WIRED;
  return { model: 'nintendo', family: 'nintendo', mapping: plain(order, p.axes.length) };
}

function mappingOf(p: RawPad, known: Known): Mapping {
  if (p.mapping !== 'standard') return known.mapping ?? guess(p);
  // Only the system frameworks of Apple leave out the numbers, see above
  if (known.family !== 'nintendo' || numbersOf(p.id)) return STANDARD;
  return known.model === 'joyconLeft' || known.model === 'joyconRight' ? JOYCON_BY_LETTER : BY_LETTER;
}

/** What somebody has chosen for a kind of controller */
export interface PadPref { labels?: Family; taught?: Mapping }
export interface Profile {
  model: Model;
  family: Family;
  labels: LabelsOf;
  mapping: Mapping;
  /** Not on this controller */
  missing: readonly PadButton[];
}

export function profileOf(p: RawPad, pref: PadPref = {}): Profile {
  const known = recognise(p), family = pref.labels ?? known.family, same = family === known.family;
  return {
    model: same ? known.model : family === 'nintendo' ? 'nintendo' : family, family,
    labels: { ...LABELS[family], ...(same ? OWN[known.model] : {}) },
    mapping: pref.taught ?? mappingOf(p, known),
    missing: (same && NOT_THERE[known.model]) || [],
  };
}

// ── Reading ────────────────────────────────────────────────────────

export interface PadState { down: Set<PadButton>; lx: number; ly: number; rx: number; ry: number; lt: number; rt: number }
/** So far an axis has to be pushed to count as a pressed button. More than half: some rest at 0 until they are touched */
const PRESSED = 0.6;

/** How far something is pressed, 0 to 1 */
export function valueOf(p: RawPad, s: Source | undefined): number {
  if (!s) return 0;
  if ('b' in s) { const b = p.buttons[s.b]; return b ? Math.max(b.value, b.pressed ? 1 : 0) : 0; }
  if ('a' in s) return Math.min(1, Math.max(0, ((p.axes[s.a] ?? s.r) - s.r) / (s.d - s.r)));
  const v = p.axes[s.h] ?? 0;
  if (v > 1.05 || v === 0) return 0; // released, or never touched
  const way = Math.abs(v - s.at), round = 8 * HAT_STEP;
  // Two directions at once lie in between
  return Math.min(way, round - way) < HAT_STEP * 1.2 ? 1 : 0;
}
const isDown = (p: RawPad, s: Source): boolean => ('b' in s ? !!p.buttons[s.b]?.pressed : valueOf(p, s) > PRESSED);

export function readPad(p: RawPad, m: Mapping): PadState {
  const axis = (k: Axis) => { const s = m.sticks[k]; return s ? (p.axes[s.a] ?? 0) * s.s : 0; };
  return {
    down: new Set(PAD_BUTTONS.filter((k) => { const s = m.buttons[k]; return s && isDown(p, s); })),
    lx: axis('lx'), ly: axis('ly'), rx: axis('rx'), ry: axis('ry'), lt: valueOf(p, m.buttons.LT), rt: valueOf(p, m.buttons.RT),
  };
}

// ── What people have chosen ────────────────────────────────────────

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isIndex = (n: unknown): n is number => isNumber(n) && Number.isInteger(n) && n >= 0 && n < 128;
const isObject = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
const isSource = (s: unknown): s is Source => isObject(s) && (isIndex(s.b) || (isIndex(s.a) && isNumber(s.d) && isNumber(s.r) && s.d !== s.r) || (isIndex(s.h) && isNumber(s.at)));
const isStick = (s: unknown): s is Stick => isObject(s) && isIndex(s.a) && (s.s === 1 || s.s === -1);
function isMapping(m: unknown): m is Mapping {
  return isObject(m) && isObject(m.buttons) && isObject(m.sticks)
    && Object.entries(m.buttons).every(([k, s]) => (PAD_BUTTONS as readonly string[]).includes(k) && isSource(s))
    && Object.entries(m.sticks).every(([k, s]) => (AXES as readonly string[]).includes(k) && isStick(s));
}
function readPref(from: unknown): PadPref {
  if (!isObject(from)) return {};
  const labels = FAMILIES.find((f) => f === from.labels), taught = isMapping(from.taught) ? from.taught : undefined;
  return { ...(labels && { labels }), ...(taught && { taught }) };
}

const passedOn = (id: string): string => `${id} (Couchgames)`;
/** Labels and taught mappings, remembered per kind of controller: by what the browser calls it */
export class PadPrefs {
  private readonly all = new Map<string, PadPref>();
  /** Goes up with every change */
  version = 0;
  constructor(saved: string | null = null, private readonly save: (all: string) => void = () => {}) {
    let data: unknown;
    try { data = JSON.parse(saved ?? 'null'); } catch { data = null; }
    if (isObject(data)) for (const [id, pref] of Object.entries(data)) this.all.set(id, readPref(pref));
  }
  /** What is printed on the buttons stays the same wherever they are read. Where they are is known for each way on its own. */
  for(p: Pick<RawPad, 'id' | 'passed'>): PadPref {
    if (!p.passed) return this.of(p.id);
    const { labels } = this.of(p.id), { taught } = this.of(passedOn(p.id));
    return { ...(labels && { labels }), ...(taught && { taught }) };
  }
  teach(p: Pick<RawPad, 'id' | 'passed'>, taught: Mapping | undefined): void { this.set(p.passed ? passedOn(p.id) : p.id, { taught }); }
  of(id: string): PadPref { return this.all.get(id) ?? {}; }
  set(id: string, change: PadPref): void {
    const next = readPref({ ...this.of(id), ...change });
    if (Object.keys(next).length) this.all.set(id, next); else this.all.delete(id);
    this.version++;
    this.save(JSON.stringify(Object.fromEntries(this.all)));
  }
}
