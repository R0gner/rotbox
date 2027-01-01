import { ARROWS, DEFAULTS, LOCK_KEY, PAD_KEYS, PAGE_KEYS, SCROLL_KEYS, TURN_KEYS, actionsOf, allowed, isMouse, menuKeys, type Action, type Layout, type LayoutId, type Layouts } from './controls';
import { t } from './i18n';
import type { SignId } from './icons';
import type { DeviceKind } from './net/protocol';
import { PadPrefs, profileOf, readPad, type Model, type PadButton, type PadKey, type PadState, type Profile, type RawPad } from './pads';
import { AutoAim } from './sim/autoaim';
import type { Touch } from './touch';
import { AIMS, BTN_ABILITY1, BTN_ABILITY2, BTN_ALL, BTN_PRIMARY, BTN_RELOAD, BTN_SECONDARY, type PlayerInput, type Sim } from './sim/sim';

/** Labels of the four action buttons: primary weapon, secondary weapon, ability 1, ability 2 */
export type Labels = readonly [string, string, string, string];

export interface MenuInput {
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; alt: boolean; back: boolean; extra: boolean; start: boolean;
  /** Enter on a keyboard. Also counts as start, screens that need it for something else check it first. */
  enter: boolean;
  /** Turns the pages of the shop */
  page: boolean;
  /** The shoulder buttons of a controller, Q and E: the tab or page before and after */
  prev: boolean; next: boolean;
  /** Tells more about what is selected: opens its details and closes them again. On a controller it also opens the explanations, see PadMenu.take(). */
  details: boolean;
  /** The button for details is down */
  asking: boolean;
  /** Keeps the selected offer of the shop for later, or lets it go */
  lock: boolean;
  /** The button for extra is down. Whatever has to be held begins with a new press of it. */
  holding: boolean;
  /** A button that confirms is down, Enter and Start as well. What begins where characters are chosen is held, see hold.ts. */
  confirming: boolean;
  /** Right stick or its keys, -1 to 1: moves long contents */
  scroll: number;
  /** Asks for a seat at the cards of the players, before a game and in the lobby */
  join: boolean;
}

/**
 * The buttons of a menu by what they do. Hints ask the device what is printed on them with sign(), no menu writes a
 * letter itself: the same place has another letter on every kind of controller.
 */
export type MenuButton = 'confirm' | 'alt' | 'back' | 'extra' | 'prev' | 'next' | 'details' | 'lock' | 'start' | 'page';

/** Nothing is pressed */
export const IDLE: Readonly<MenuInput> = {
  up: false, down: false, left: false, right: false, confirm: false, alt: false, back: false, extra: false, start: false, enter: false, page: false, prev: false, next: false, details: false, asking: false, lock: false, holding: false, confirming: false, scroll: 0, join: false,
};

/** Only for menus, above the buttons of the simulation. SEAT is the press that joins: Space or A, whatever the keys have been changed to. */
export const SEAT = 128;
/** Opens the menu */
export const START = 32;
const ENTER = 64, PAGE = 256, PREV = 512, NEXT = 1024, DETAILS = 2048, LOCK = 4096;

/** Pixels per frame that the right stick moves long contents when pushed all the way */
export const SCROLL_SPEED = 22;
/** A key is always pushed all the way: this share of the speed, so that a tap is a few lines */
const KEY_SCROLL = 0.6;
/** Held directions repeat in menus: milliseconds until the second time and between the further ones, and how much of a frame counts at most */
const REPEAT = { first: 380, next: 130, frame: 50 };

export abstract class Device {
  abstract readonly id: string;
  abstract readonly kind: DeviceKind;
  abstract get name(): string;
  abstract readonly labels: Labels;
  /** Labels of the same four actions in menus */
  get menuLabels(): Labels { return this.labels; }
  /** Name of the key that turns the pages of the shop */
  abstract get pageLabel(): string;
  /** What is printed on the button that does this in menus, as a label. Empty if there is none. */
  abstract sign(b: MenuButton): string;
  /** Name of the enter key, null on controllers */
  readonly enterLabel: string | null = null;
  protected mx = 0;
  protected my = 0;
  /** Aim, 0/0 = not aiming */
  protected ax = 0;
  protected ay = 0;
  protected buttons = 0;
  /** Keeps short taps between two simulation steps from getting lost */
  private latch = 0;
  private menuPrev = 0;
  private dirPrev = '';
  /** Milliseconds until a held direction counts again, and when that was looked at last */
  private dirWait = 0;
  private dirSeen = 0;
  connected = true;

  protected abstract read(): void;

  poll(): void {
    this.read();
    this.muted &= this.buttons;
    this.latch |= this.buttons & ~this.muted;
  }

  /** Direction in menus */
  protected get menuMove(): readonly [number, number] { return [this.mx, this.my]; }
  /** How fast long contents move */
  protected get menuScroll(): number { return 0; }
  /** Buttons that count in menus */
  protected get menuButtons(): number { return this.buttons; }

  consume(): PlayerInput {
    const b = this.latch;
    this.latch = this.buttons & ~this.muted;
    const f: PlayerInput = { mx: this.mx, my: this.my, buttons: b & BTN_ALL }, aim = this.aim();
    if (aim) { f.ax = aim.x; f.ay = aim.y; }
    return f;
  }
  /** Where it is aimed right now. null: nowhere, whoever walks looks where they go */
  protected aim(): Point | null { return this.ax || this.ay ? { x: this.ax, y: this.ay } : null; }
  /**
   * Where a player with this device looks right now, by the same rules as in consume() but without using anything up: the picture shows it
   * between two steps as well. face: in the last step, part: how much of the next one is over. null: they go on looking where they did
   */
  looks(face: number, part: number): number | null {
    const aim = this.aim(), helped = aim ? null : this.assisted(face, part);
    if (helped !== null) return helped;
    const { x, y } = aim ?? { x: this.mx, y: this.my };
    return Math.hypot(x, y) > AIMS ? Math.atan2(y, x) : null;
  }
  /** Where the help with aiming turns them, null without any */
  protected assisted(_face: number, _part: number): number | null { return null; }

  /** Call once per frame: returns new button presses only, directions repeat when held. */
  menu(now: number): MenuInput {
    const hit = this.menuButtons & ~this.menuPrev;
    this.menuPrev = this.menuButtons;
    this.latch = this.buttons;
    this.gamePrev = this.buttons;
    const [x, y] = this.menuMove;
    const dir = Math.hypot(x, y) < 0.5 ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'r' : 'l') : y > 0 ? 'd' : 'u';
    // Nobody knows what happened during a long frame: it must not turn a short press into a held one
    this.dirWait -= Math.min(REPEAT.frame, now - this.dirSeen);
    this.dirSeen = now;
    const fire = this.repeat(dir);
    return {
      up: fire === 'u', down: fire === 'd', left: fire === 'l', right: fire === 'r',
      confirm: !!(hit & BTN_PRIMARY), alt: !!(hit & BTN_SECONDARY), back: !!(hit & BTN_ABILITY1), extra: !!(hit & BTN_ABILITY2), start: !!(hit & START), enter: !!(hit & ENTER), page: !!(hit & PAGE), join: !!(hit & SEAT),
      prev: !!(hit & PREV), next: !!(hit & NEXT), details: !!(hit & DETAILS), asking: !!(this.menuButtons & DETAILS), lock: !!(hit & LOCK), holding: !!(this.menuButtons & BTN_ABILITY2), confirming: !!(this.menuButtons & (BTN_PRIMARY | START)), scroll: this.menuScroll,
    };
  }

  /** The direction that counts in this frame: a new one right away, a held one again after every wait, otherwise none */
  private repeat(dir: string): string {
    if (dir !== this.dirPrev) { this.dirPrev = dir; this.dirWait = REPEAT.first; return dir; }
    if (!dir || this.dirWait > 0) return '';
    this.dirWait += REPEAT.next;
    return dir;
  }

  /** Buttons at the last look at Start and the page button during the game */
  private gamePrev = 0;
  private pressedInGame(bit: number): boolean {
    const hit = !!(this.buttons & ~this.gamePrev & bit);
    this.gamePrev = (this.gamePrev & ~bit) | (this.buttons & bit);
    // The menu must not see the same press again
    if (hit) this.menuPrev = this.menuButtons;
    return hit;
  }
  /** New press of Start/Esc during the game */
  startPressed(): boolean { return this.pressedInGame(START); }
  /** New press of the button that turns pages in menus, during the game */
  pagePressed(): boolean { return this.pressedInGame(PAGE); }

  /** What is held down right now does nothing in the game until it is pressed again */
  private muted = 0;
  hush(): void { this.muted = this.buttons; this.latch = 0; }

  rumble(_strength: number, _ms: number): void {}
}

/** The place of somebody who has left in the middle of a run */
class Vacant extends Device {
  readonly id = 'nobody';
  readonly kind = 'pad';
  readonly name = '';
  readonly labels: Labels = ['', '', '', ''];
  readonly pageLabel = '';
  override connected = false;
  sign(): string { return ''; }
  protected read(): void {}
}
export const NOBODY: Device = new Vacant();
/** Somebody is here, but the page was loaded again and nobody knows yet which controller is theirs, see sorting.ts. make: what kind it was */
export class Awaited extends Device {
  readonly kind = 'pad';
  readonly labels: Labels = ['', '', '', ''];
  readonly pageLabel = '';
  override connected = false;
  constructor(readonly id: string, readonly make: string, readonly called: string) { super(); }
  get name(): string { return t.devices.pad; }
  sign(): string { return ''; }
  protected read(): void {}
}

const held = new Set<string>();
const tapped = new Set<string>();
const on = (k: string) => held.has(k) || tapped.has(k);
/** Names of the mouse buttons by their number in the browser */
const MOUSE_BUTTONS = ['MouseLeft', 'MouseMiddle', 'MouseRight'] as const;
/** A click on a free slot, does the same as Space */
const SEAT_CLICK = 'SeatClick';
/** So many pixels without a break and the mouse takes over the aim. A bump on the table is shorter. */
const MOUSE_WAY = 24, MOUSE_BREAK = 250;
interface Point { x: number; y: number }

/** The four buttons of the simulation that also work in menus, in the order of the labels */
const BUTTONS = [['primary', BTN_PRIMARY], ['secondary', BTN_SECONDARY], ['ability1', BTN_ABILITY1], ['ability2', BTN_ABILITY2]] as const;

const AIMING = ['aimUp', 'aimLeft', 'aimDown', 'aimRight'] as const;

/** What is printed on the keys of this keyboard, e.g. Y for KeyZ on a German one */
const printed = new Map<string, string>();
function learn(code: string, key: string): void {
  const name = key.toUpperCase();
  if (!code.startsWith('Numpad') && key.trim().length === 1) printed.set(code, name.length === 1 ? name : key);
}
/** Labels that are drawn instead of written: the arrow keys and the buttons of PlayStation controllers */
export const KEY_SIGNS: Partial<Record<string, SignId>> = {
  ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right',
  PsCross: 'ps-cross', PsSquare: 'ps-square', PsCircle: 'ps-circle', PsTriangle: 'ps-triangle',
};
const SYMBOLS: Record<string, string> = {
  NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷', NumpadDecimal: 'Num ,',
};
/** Name of a key, mouse button or controller button. Those in KEY_SIGNS have to go through key() in markup.ts. */
export function keyLabel(key: string): string {
  const named = (t.keyNames as Record<string, string>)[key] ?? SYMBOLS[key] ?? printed.get(key);
  return named ?? key.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

/** WASD walks. Arrow keys and mouse both aim, whatever was used last counts. In menus the mouse clicks on things instead. */
export class Keyboard extends Device {
  /** Where the player stands in the window, the aim goes from there to the mouse */
  origin: Point | null = null;
  mouseAims = false;
  /** A key or the mouse has been used since the page was loaded. On phones there is none of them. */
  used = false;
  private pointer: Point | null = null;
  /** Position on the screen: now, and where the current movement has started */
  private at: Point | null = null;
  private from: Point | null = null;
  private movedAt = -1e9;
  private diagX = 0;
  private diagY = 0;
  private diagT = 0;
  private aimT = -1e9;
  private aimDiagT = -1e9;
  private move: readonly [number, number] = [0, 0];
  private menuBits = 0;
  /** Keys that move through menus and press buttons there. Worked out again when the layout changes. */
  private menuMap: { of: Layout; keys: Map<Action, string[]> } | null = null;
  readonly id = 'kb1'; // from the time of several keyboard players, saved names and runs know it
  readonly kind = 'keyboard';
  override readonly enterLabel = 'Enter';
  constructor(private readonly layouts: Layouts) { super(); }
  private get layout(): Layout { return this.layouts.keyboard; }
  /** Mouse buttons while the mouse aims, otherwise keys */
  get labels(): Labels { return BUTTONS.map(([a]) => keyLabel(this.layout[a]!.find((k) => isMouse(k) === this.mouseAims) ?? this.layout[a]![0]!)) as unknown as Labels; }
  override get menuLabels(): Labels { return BUTTONS.map(([a]) => (a === 'ability1' ? 'Esc' : keyLabel(this.inMenu(a)[0]!))) as unknown as Labels; }
  get pageLabel(): string { return keyLabel(PAGE_KEYS.keyboard); }
  sign(b: MenuButton): string {
    const [confirm, alt, back, extra] = this.menuLabels;
    return { confirm, alt, back, extra, prev: keyLabel(TURN_KEYS.prev), next: keyLabel(TURN_KEYS.next), details: keyLabel(this.inMenu('reload')[0]!), lock: keyLabel(LOCK_KEY), start: 'Esc', page: this.pageLabel }[b];
  }
  get name(): string { return t.devices.keyboard; }
  protected override get menuMove(): readonly [number, number] { return this.move; }
  protected override get menuButtons(): number { return this.menuBits; }
  private roll = 0;
  protected override get menuScroll(): number { return this.roll; }

  private inMenu(a: Action): string[] {
    if (this.menuMap?.of !== this.layout) this.menuMap = { of: this.layout, keys: new Map(actionsOf(this.layout).map((x) => [x, menuKeys(this.layout, x)])) };
    return this.menuMap.keys.get(a)!;
  }
  /** The keys aim until the mouse is used, so nobody notices one that is lying around */
  aimByKeys(): void {
    this.mouseAims = false;
    this.from = this.at;
  }
  /** Call for every key pressed */
  pressed(key: string): void {
    this.used = true;
    if (AIMING.some((a) => this.layout[a]!.includes(key))) this.aimByKeys();
  }
  /** Call for every movement and click. field: on the playing field, not on a menu */
  mouse(e: MouseEvent, field: boolean): void {
    this.used = true;
    const now = performance.now(), at = { x: e.screenX, y: e.screenY };
    if (!this.from || now - this.movedAt > MOUSE_BREAK) this.from = this.at ?? at;
    this.at = at;
    this.movedAt = now;
    this.pointer = { x: e.clientX, y: e.clientY };
    if (field && (e.type === 'mousedown' || Math.hypot(at.x - this.from.x, at.y - this.from.y) > MOUSE_WAY)) this.mouseAims = true;
  }
  protected read(): void {
    const l = this.layout, walks = (a: Action) => (l[a]?.some((k) => held.has(k)) ? 1 : 0);
    this.mx = walks('right') - walks('left');
    this.my = walks('down') - walks('up');
    if (this.mx && this.my) { this.diagX = this.mx; this.diagY = this.my; this.diagT = performance.now(); }
    this.readAim(performance.now(), walks('aimRight') - walks('aimLeft'), walks('aimDown') - walks('aimUp'));

    const goes = (a: keyof typeof ARROWS) => (this.inMenu(a).some(on) || on(ARROWS[a]) ? 1 : 0);
    this.move = [goes('right') - goes('left'), goes('down') - goes('up')];
    this.roll = KEY_SCROLL * (Number(on(SCROLL_KEYS.down)) - Number(on(SCROLL_KEYS.up)));
    this.buttons = (on('Escape') ? START : 0) | (on('Enter') ? START | ENTER : 0) | (on(PAGE_KEYS.keyboard) ? PAGE : 0);
    // In menus Escape goes back. Where there is nothing to go back to it opens the menu, so it is both.
    this.menuBits = this.buttons | (on('Escape') ? BTN_ABILITY1 : 0) | (on(TURN_KEYS.prev) ? PREV : 0) | (on(TURN_KEYS.next) ? NEXT : 0);
    for (const [a, bit] of BUTTONS) {
      if (l[a]!.some(on)) this.buttons |= bit;
      if (this.inMenu(a).some(on)) this.menuBits |= bit;
    }
    if (l.reload!.some(on)) this.buttons |= BTN_RELOAD;
    if (this.inMenu('reload').some(on)) this.menuBits |= DETAILS;
    if (on(LOCK_KEY)) this.menuBits |= LOCK;
    if (on('Space') || tapped.has(SEAT_CLICK)) this.menuBits |= SEAT;
  }
  private readAim(now: number, x: number, y: number): void {
    if (this.mouseAims) {
      if (!this.pointer || !this.origin) return;
      const dx = this.pointer.x - this.origin.x, dy = this.pointer.y - this.origin.y, len = Math.hypot(dx, dy);
      if (len > 6) { this.ax = dx / len; this.ay = dy / len; } // right on top of the player there is no direction, keep the last one
      return;
    }
    if (!x && !y) {
      if (now - this.aimT > 200) { this.ax = 0; this.ay = 0; } // keep the aim while changing keys
      return;
    }
    const diagonal = x !== 0 && y !== 0;
    this.aimT = now;
    if (diagonal) this.aimDiagT = now;
    if (!diagonal && now - this.aimDiagT < 70) return; // same as for walking: hold the diagonal while letting go
    this.ax = x; this.ay = y;
  }
  protected override aim(): Point | null {
    // Two keys are never released at exactly the same time. Hold the diagonal for a moment,
    // otherwise the aim snaps back to a straight direction.
    return super.aim() ?? (!(this.mx && this.my) && performance.now() - this.diagT < 70 ? { x: this.diagX, y: this.diagY } : null);
  }
}

/**
 * What the buttons do in menus, by their place and never by their letter. Nobody can change it, so nobody locks themselves out.
 * - The lower button confirms and the left one goes back, on every controller. The right one is not in here: see Pad.silent.
 * - The upper button is for the one special thing of a page: ready, a name, taking a bot away, a space.
 * - The triggers are for what comes on top of that: the right one brings something new (offers), the left one keeps what is there.
 * - Pressing the right stick in always means "tell me more": it turns to the details, and where there are none it opens the
 *   explanations. Where there are both, holding it opens the explanations, see PadMenu.take().
 */
const MENU_BUTTONS: Record<MenuButton, readonly [PadKey, number]> = {
  confirm: ['A', BTN_PRIMARY | SEAT], alt: ['RT', BTN_SECONDARY], back: ['X', BTN_ABILITY1], extra: ['Y', BTN_ABILITY2],
  prev: ['LB', PREV], next: ['RB', NEXT], details: ['R3', DETAILS], lock: ['LT', LOCK], start: ['Start', START], page: [PAGE_KEYS.pad as PadKey, PAGE],
};
/** What takes over where a controller lacks a button. The one for pages is free for that: the shoulder buttons turn them as well. */
const INSTEAD: Partial<Record<MenuButton, readonly PadKey[]>> = { details: ['L3', 'Back'], lock: ['Back'], alt: ['Back'] };
/**
 * Where a model differs. A single Joy-Con has one trigger, for new offers, and its small shoulder button locks. A phone has a button
 * that is called Back.
 */
const PLACES: Partial<Record<Model, Partial<Record<MenuButton, PadKey>>>> = { joyconLeft: { alt: 'LT', lock: 'Back' }, joyconRight: { alt: 'RT', lock: 'Back' }, phone: { back: 'B' } };
/**
 * Pressing a stick in always tilts it a little: until so many milliseconds after letting go that moves nothing in menus. A stick that
 * was pushed further than this when it gave way was scrolling, so that press does not count.
 */
const PRESS = { calm: 150, slips: 0.75 } as const;

/** Dead zones: up to here a stick does nothing, and from "full" on it walks at full speed. Aiming needs a clear direction. */
export const DEAD = { walk: 0.22, full: 0.92, aim: 0.35 } as const;
/** A controller as it is right now. Phones in the lobby have no motor. */
export interface SeenPad extends RawPad {
  readonly connected: boolean;
  readonly vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } | null;
}
/** Where controllers come from: the browser, or the lobby of Couchgames, which also has phones. The number stays the same as long as somebody plays with it. */
export interface PadSource {
  all(): readonly number[];
  of(index: number): SeenPad | null;
  /** What it is called, null: by its number */
  name(index: number): string | null;
}
const gamepads = () => navigator.getGamepads?.() ?? [];
const BROWSER: PadSource = { all: () => gamepads().flatMap((p) => (p ? [p.index] : [])), of: (index) => (gamepads()[index] ?? null) as SeenPad | null, name: () => null };

/** A phone as a controller: every button is called by what it does. The names stand in public/couchgame.json and in t.phonePad. In one with a slash the first half is for the fight and the second one for menus. */
const PHONE_LAYOUT: Layout = { primary: ['RT', 'A'], secondary: ['X'], ability1: ['LB'], ability2: ['Y'], reload: ['R3'] };
/** Buttons that the aiming help listens to, and for how many milliseconds after letting go: an arrow flies then */
const ATTACKS = BTN_PRIMARY | BTN_SECONDARY, LINGER = 250;
/** So many milliseconds more a thumb may take from the stick to an ability */
const FROM_STICK = 500;
/** Nobody has seen it yet */
const NO_PAD: RawPad = { id: '', mapping: 'standard', buttons: [], axes: [] };

export class Pad extends Device {
  readonly id: string;
  readonly kind = 'pad';
  /** What the browser reports, null while it is not there. */
  raw: SeenPad | null = null;
  /** Everything that is pressed and pushed right now, by position */
  state: PadState = readPad(NO_PAD, { buttons: {}, sticks: {} });
  private before: PadState = this.state;
  /** The kind of controller, worked out again when there is another one or somebody has changed something */
  private known: Profile = profileOf(NO_PAD);
  private knownFor = '';
  get profile(): Profile { return this.known; }
  /** What the browser calls this kind of controller, also after it was unplugged. Two of the same kind have the same. */
  make = '';
  get name(): string { return this.source.name(this.index) ?? t.devices.padNumber(this.index + 1); }
  /** A phone that the lobby has made a controller */
  get isPhone(): boolean { return this.known.model === 'phone'; }
  private get layout(): Layout { return this.isPhone ? PHONE_LAYOUT : this.layouts.pad; }
  /** The first button of each action that is there: a single Joy-Con has only one trigger */
  get labels(): Labels {
    const { missing } = this.known;
    return BUTTONS.map(([a]) => { const all = this.layout[a]!; return this.cap(all.find((k) => !missing.includes(k as PadKey)) ?? all[0]!).split(' / ')[0]!; }) as unknown as Labels;
  }
  override get menuLabels(): Labels { return (['confirm', 'alt', 'back', 'extra'] as const).map((b) => this.sign(b)) as unknown as Labels; }
  get pageLabel(): string { return this.sign('page'); }
  protected override get menuButtons(): number { return this.menuBits; }
  private menuBits = 0;
  /** The button that does this in menus, by position */
  button(b: MenuButton): PadKey {
    const k = PLACES[this.known.model]?.[b] ?? MENU_BUTTONS[b][0], has = (x: PadKey) => !this.known.missing.includes(x) && !!this.known.mapping.buttons[x];
    return has(k) ? k : INSTEAD[b]?.find(has) ?? k;
  }
  /**
   * The right button does what people of this controller are used to: it confirms on Nintendo and goes back on all others. No hint
   * names it, and it never does anything else. On a phone it is the one that is called Back, so there the left one is silent.
   */
  get silent(): { key: PadKey; does: 'confirm' | 'back' } { return { key: this.button('back') === 'B' ? 'X' : 'B', does: this.known.family === 'nintendo' ? 'confirm' : 'back' }; }
  /** The button that does this in menus is down, also the one that no hint names */
  holds(b: MenuButton): boolean { return this.state.down.has(this.button(b)) || (this.silent.does === b && this.state.down.has(this.silent.key)); }
  /** What a button does in menus */
  does(k: PadButton): MenuButton | undefined { return this.silent.key === k ? this.silent.does : (Object.keys(MENU_BUTTONS) as MenuButton[]).find((b) => this.button(b) === k); }
  sign(b: MenuButton): string { return this.cap(this.button(b)).split(' / ').at(-1)!; }
  /** What is printed on a button that has this name in the layouts */
  cap(key: string): string { return this.isPhone ? (t.phonePad as Partial<Record<string, string>>)[key] ?? '' : (this.known.labels as Partial<Record<string, string>>)[key] ?? key; }
  private tilt = 0;
  protected override get menuScroll(): number { return this.tilt; }
  protected override get menuMove(): readonly [number, number] { return this.calm && this.button('details') === 'L3' ? [0, 0] : super.menuMove; }
  /** How the stick for details was pressed: on purpose, or while it was being pushed */
  private click: 'none' | 'meant' | 'slipped' = 'none';
  private calmUntil = -Infinity;
  /** The stick is being pressed, or was a moment ago: that it is tilted means nothing */
  private calm = false;
  /** far: how far this stick is pushed */
  private pressStick(down: boolean, far: number, now: number): void {
    if (down && this.click === 'none') this.click = far > PRESS.slips ? 'slipped' : 'meant';
    if (!down && this.click === 'meant') this.calmUntil = now + PRESS.calm;
    if (!down) this.click = 'none';
    this.calm = this.click === 'meant' || now < this.calmUntil;
  }
  /** Something on it is pressed or moved */
  get busy(): boolean { return this.state.down.size > 0 || !!(this.mx || this.my || this.ax || this.ay); }
  /** A button that was not pressed a moment ago. Those that no layout knows do not count. */
  get fresh(): string | null { return PAD_NAMES.find((k) => this.state.down.has(k) && !this.before.down.has(k)) ?? null; }
  constructor(readonly index: number, private readonly layouts: Layouts, private readonly prefs = new PadPrefs(), private readonly source: PadSource = BROWSER) {
    super();
    this.id = `pad${index}`;
  }
  private recognise(p: SeenPad): void {
    const key = `${this.prefs.version} ${p.mapping} ${p.buttons.length} ${p.axes.length} ${!!p.passed} ${p.id}`;
    if (key === this.knownFor) return;
    this.knownFor = key;
    this.known = profileOf(p, this.prefs.for(p));
  }
  protected read(): void {
    const p = this.raw = this.source.of(this.index);
    this.connected = !!p?.connected;
    this.buttons = this.menuBits = 0; this.tilt = 0; this.mx = 0; this.my = 0; this.ax = 0; this.ay = 0;
    this.before = this.state;
    if (p) { this.make = p.id; this.recognise(p); }
    const s = this.state = readPad(p ?? NO_PAD, this.known.mapping), on = (k: PadButton) => (s.down.has(k) ? 1 : 0);
    const len = Math.hypot(s.lx, s.ly), aim = Math.hypot(s.rx, s.ry);
    if (len > DEAD.walk) { const by = Math.min(1, (len - DEAD.walk) / (DEAD.full - DEAD.walk)) / len; this.mx = s.lx * by; this.my = s.ly * by; }
    if (aim > DEAD.aim) { this.ax = s.rx / aim; this.ay = s.ry / aim; this.tilt = s.ry; }
    const dx = on('Right') - on('Left'), dy = on('Down') - on('Up');
    if (dx || dy) { const l = Math.hypot(dx, dy); this.mx = dx / l; this.my = dy / l; }
    if (on('Start')) this.buttons |= START;
    if (on(PAGE_KEYS.pad as PadKey)) this.buttons |= PAGE;
    for (const [a, bit] of BUTTONS) if (this.layout[a]!.some((k) => on(k as PadKey))) this.buttons |= bit;
    if (this.layout.reload!.some((k) => on(k as PadKey))) this.buttons |= BTN_RELOAD;
    // One button never does two things: the one for pages gives way
    for (const b of Object.keys(MENU_BUTTONS) as MenuButton[]) if (this.holds(b) && (b !== 'page' || this.does(this.button(b)) === b)) this.menuBits |= MENU_BUTTONS[b][1];
    const more = this.button('details'), isStick = !this.isPhone && (more === 'R3' || more === 'L3'); // on a phone it is a button of its own
    this.pressStick(isStick && !!on(more), more === 'L3' ? len : aim, performance.now());
    if (this.calm && more === 'R3') this.tilt = 0;
    if (this.click === 'slipped') this.menuBits &= ~DETAILS;
    if (this.isPhone) this.byThumbs(performance.now());
  }
  /** The last direction of the right thumb, and until when it counts */
  private thumb = { x: 0, y: 0, until: -Infinity };
  private attackedUntil = -Infinity;
  /** One thumb cannot aim and hold a button: pushing the stick attacks, as on a touch screen. Letting go lets a bow shoot where it was aimed. */
  private byThumbs(now: number): void {
    if (this.ax || this.ay) { this.buttons |= BTN_PRIMARY; this.thumb = { x: this.ax, y: this.ay, until: now + LINGER }; }
    // The thumb goes from the stick to a grenade or a wall, which is meant for where it aimed just now
    if (this.buttons & (BTN_ABILITY1 | BTN_ABILITY2) && now < this.thumb.until + FROM_STICK) this.thumb.until = now + LINGER;
    if (now < this.thumb.until) { this.ax = this.thumb.x; this.ay = this.thumb.y; }
    if (this.buttons & ATTACKS) this.attackedUntil = now + LINGER;
  }
  private helper: AutoAim | null = null;
  /** Whoever attacks with a button of a phone is turned towards the nearest zombie in the window, see touch.ts */
  assist(sim: Sim, pid: number, input: PlayerInput, sees: (x: number, y: number) => boolean): PlayerInput {
    if (!this.isPhone) return input;
    this.helper ??= new AutoAim({ onlyZombies: true, sees });
    return this.helper.apply(sim, pid, input, input.ax !== undefined || performance.now() > this.attackedUntil);
  }
  protected override assisted(face: number, part: number): number | null { return this.helper?.ahead(face, part) ?? null; }
  get canRumble(): boolean { return !!this.raw?.vibrationActuator; }
  override rumble(strength: number, ms: number): void {
    // Asking a phone outside of poll() would use up what was tapped on it, and it has no motor
    if (!this.canRumble) return;
    this.source.of(this.index)?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.7 }).catch(() => {});
  }
}
const PAD_NAMES: readonly PadKey[] = [...PAD_KEYS, 'Start'];

const isFreeSeat = (e: Element) => !!e.closest('.slot:not(.on)') && !e.closest('button');
const binds = (l: Layout, key: string) => Object.values(l).some((keys) => keys.includes(key));

/** Waits for the next key or button to use it for an action. null: cancelled. from: whose presses count */
interface Question { id: LayoutId; from: (d: Device) => boolean; answer: (key: string | null) => void; refuse: (key: string) => void }

export class Inputs {
  /** Together with the mouse. There is only one, so only one person at this screen can play with it. */
  readonly keyboard: Keyboard;
  readonly devices: Device[];
  onKey: (code: string) => void = () => {};
  private keyboardPlays = false;
  private question: Question | null = null;
  /** The press that answered a question does nothing else */
  private answered = false;
  private swallowClick = false;
  private answeredByMouse = -1e9;

  /** layouts is read all the time, so changes in there work right away */
  constructor(private readonly layouts: Layouts, private readonly prefs = new PadPrefs(), private readonly touch: Touch | null = null, private readonly source: PadSource = BROWSER) {
    this.keyboard = new Keyboard(layouts);
    this.devices = touch ? [this.keyboard, touch] : [this.keyboard];
    const board = (navigator as { keyboard?: { getLayoutMap?(): Promise<Iterable<[string, string]>> } }).keyboard;
    board?.getLayoutMap?.().then((m) => { for (const [code, key] of m) learn(code, key); }).catch(() => {});

    addEventListener('keydown', (e) => {
      if (this.question) {
        e.preventDefault();
        if (e.repeat) return;
        if (!e.shiftKey) learn(e.code, e.key);
        if (!this.question.from(this.keyboard)) return;
        if (e.code === 'Escape') { this.reply(null); return; }
        if (this.question.id !== 'pad') this.reply(e.code);
        return;
      }
      // Typing a game code must not move anybody
      if (e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
      // Left Alt attacks, so the other keys of the game work while it is held. Everything else with Alt is a shortcut.
      if (e.altKey && !this.inUse(e.code)) return;
      if (this.inUse(e.code)) e.preventDefault();
      if (e.repeat) return;
      held.add(e.code);
      tapped.add(e.code);
      this.keyboard.pressed(e.code);
      this.onKey(e.code);
    });
    addEventListener('keyup', (e) => {
      held.delete(e.code);
      if (e.code === 'AltLeft' && this.inUse(e.code)) e.preventDefault(); // or the browser opens its menu
    });
    addEventListener('blur', () => held.clear());
    // Clicks on menus and on the panel of the lab are not shots, and moving there is not aiming
    const track = (e: MouseEvent): boolean => {
      if (this.touch?.active) return false; // after a tap browsers report a mouse that is not there
      const field = this.keyboardPlays && e.target instanceof Element && !!e.target.closest('#stage, #thumbs');
      this.keyboard.mouse(e, field);
      return field;
    };
    addEventListener('mousemove', track);
    addEventListener('mousedown', (e) => {
      const button = MOUSE_BUTTONS[e.button], target = e.target;
      this.swallowClick = false;
      if (this.touch?.active) {
        this.cancel();
        if (target instanceof Element && isFreeSeat(target)) this.touch.sit();
        return;
      }
      if (this.question?.id === 'keyboard') {
        e.preventDefault();
        if (!button) return;
        this.swallowClick = e.button === 0;
        this.answeredByMouse = performance.now();
        this.reply(button);
        return;
      }
      if (this.question?.from(this.keyboard)) this.cancel(); // a click somewhere else means something else
      const field = track(e);
      if (!button) return;
      if (button === 'MouseLeft' && target instanceof Element && isFreeSeat(target)) tapped.add(SEAT_CLICK);
      if (!field) return;
      if (button === 'MouseMiddle') e.preventDefault(); // no scrolling
      held.add(button);
      tapped.add(button);
    });
    addEventListener('mouseup', (e) => held.delete(MOUSE_BUTTONS[e.button] ?? ''));
    addEventListener('click', (e) => { if (this.swallowClick) { this.swallowClick = false; e.stopImmediatePropagation(); } }, true);
    addEventListener('contextmenu', (e) => {
      const asked = performance.now() - this.answeredByMouse < 1000;
      if ((this.keyboardPlays || asked) && !(e.target instanceof HTMLInputElement)) e.preventDefault();
    });
  }

  /** The browser must not react to these keys, e.g. by scrolling */
  private inUse(code: string): boolean {
    return ['Escape', 'Enter', 'F3', PAGE_KEYS.keyboard, ...Object.values<string>(SCROLL_KEYS), ...Object.values(ARROWS)].includes(code) || [this.layouts, DEFAULTS].some((all) => Object.values(all).some((l) => binds(l, code)));
  }

  // ── Changing keys ────────────────────────────────────────────────

  /** Uses the next key or button as the answer. Escape or Start cancels. */
  ask(question: Question): void {
    this.cancel();
    this.question = question;
  }
  cancel(): void {
    if (this.question) this.reply(null);
  }
  /** Menus have to wait */
  get asking(): boolean { return this.question !== null || this.answered; }
  private reply(key: string | null): void {
    const q = this.question!;
    if (key !== null && !allowed(q.id, key)) { q.refuse(key); return; }
    this.question = null;
    this.answered = true;
    q.answer(key);
  }
  /** One of these devices does something with the key */
  binds(joined: readonly Device[], key: string): boolean {
    return joined.some((d) => d.kind !== 'touch' && binds(this.layouts[d.kind], key));
  }

  // ── Devices ──────────────────────────────────────────────────────

  /**
   * The device with this id. A browser reports a controller only after a button press, so one that is not there
   * yet gets its place now and works as soon as it shows up. Older versions had several keyboards, now it is the one.
   */
  device(id: string): Device | null {
    if (id.startsWith('kb')) return this.keyboard;
    let found = this.devices.find((d) => d.id === id);
    const pad = /^pad(\d+)$/.exec(id);
    if (!found && pad) this.devices.push((found = new Pad(Number(pad[1]), this.layouts, this.prefs, this.source)));
    return found ?? null;
  }

  /** joined: the devices in use */
  poll(joined: readonly Device[]): void {
    this.answered = false;
    this.keyboardPlays = joined.includes(this.keyboard);
    document.body.classList.toggle('mouse', this.keyboardPlays && this.keyboard.mouseAims);
    for (const index of this.source.all()) this.device(`pad${index}`);
    for (const d of this.devices) d.poll();
    tapped.clear();
    const q = this.question;
    if (!q) return;
    const pressed = this.devices.map((d) => (d instanceof Pad && q.from(d) ? d.fresh : null)).find((k) => k !== null);
    if (pressed === 'Start') { this.reply(null); return; }
    if (pressed && q.id === 'pad') this.reply(pressed);
  }
}
