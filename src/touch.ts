/** Playing with the fingers: the device, and whether somebody touches the screen instead of using a mouse, keys or a controller. */
import { t } from './i18n';
import { Device, SEAT, START, type Labels } from './input';
import { AutoAim } from './sim/autoaim';
import type { PlayerInput, Sim } from './sim/sim';
import { Fingers } from './touchfingers';

/** Nothing is printed on glass: hints that need a key are left out for this device */
const NONE: Labels = ['', '', '', ''];
/** Phones and tablets: nothing but fingers */
export const isHandheld = (): boolean => matchMedia('(hover: none) and (pointer: coarse)').matches;

export class Touch extends Device {
  readonly id = 'touch';
  readonly kind = 'touch';
  readonly labels = NONE;
  readonly pageLabel = '';
  /**
   * A finger was used last. Taps count as clicks in menus, but they are no mouse: nothing rests on a thing, and the
   * clicks belong to this device. The body carries it as the class "touch", for larger buttons and other hints.
   */
  active = false;
  /** The fingers on the field, see touchview.ts */
  readonly fingers = new Fingers();
  private seat = false;
  private start = false;
  private menuBits = 0;
  /** In the step that was read last */
  private attacks = false;
  private helper: AutoAim | null = null;

  constructor() {
    super();
    this.connected = navigator.maxTouchPoints > 0;
    this.use(isHandheld());
    const pointer = (e: PointerEvent) => this.use(e.pointerType === 'touch');
    for (const type of ['pointerdown', 'pointermove'] as const) addEventListener(type, pointer, { capture: true, passive: true });
  }
  get name(): string { return t.devices.touch; }
  sign(): string { return ''; }
  protected override get menuButtons(): number { return this.menuBits; }
  /** Menus are tapped, a thumb on the walking stick does not move through them */
  protected override get menuMove(): readonly [number, number] { return [0, 0]; }

  private use(on: boolean): void {
    if (on) this.connected = true;
    if (on === this.active) return;
    this.active = on;
    document.body.classList.toggle('touch', on);
  }
  /** A tap on a free seat */
  sit(): void { this.seat = true; }
  /** A tap on the menu button */
  openMenu(): void { this.start = true; }

  protected read(): void {
    this.menuBits = this.seat ? SEAT : 0;
    this.buttons = this.fingers.buttons() | (this.start ? START : 0);
    this.seat = this.start = false;
    [this.mx, this.my] = this.fingers.walk();
  }
  override consume(): PlayerInput {
    // Asked in every step, not once per frame: an arrow flies in the step after the finger is gone
    this.attacks = this.fingers.attacks(performance.now());
    const input = super.consume();
    this.fingers.passed(input.buttons);
    return input;
  }
  protected override aim(): { x: number; y: number } | null { return this.fingers.aim(performance.now()); }
  override hush(): void {
    this.fingers.clear();
    this.poll();
    super.hush();
  }

  /** Whoever attacks without dragging is turned towards the nearest zombie in the window. sees: is this place in there? */
  assist(sim: Sim, pid: number, input: PlayerInput, sees: (x: number, y: number) => boolean): PlayerInput {
    this.helper ??= new AutoAim({ onlyZombies: true, sees });
    return this.helper.apply(sim, pid, input, input.ax !== undefined || !this.attacks);
  }

  protected override assisted(face: number, part: number): number | null { return this.helper?.ahead(face, part) ?? null; }

  override rumble(_strength: number, ms: number): void { navigator.vibrate?.(ms); }
}
