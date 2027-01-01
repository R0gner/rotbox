/**
 * The button that begins where everybody is still choosing a character is not pressed but held, and so is the one for ready in the
 * shop: whoever hammers a button, or still holds it from the page before, does not take their choice away from anybody. Only a new
 * press counts, for as long as it is down. Everywhere else a press is enough, on a page that has come by itself after LATE.
 * One look everywhere: a bar fills the button from the left, and the word stands behind its key, see .btn and .list in look/parts.css.
 * A click or a tap is enough, but not right after the page or the button has appeared or moved: see Settling.
 */
import { t } from './i18n';
import { key } from './markup';

/** Milliseconds that a button has to be held. In the shop everybody only speaks for themselves and can take it back, so there it is quicker. */
export const HOLD = { all: 600, own: 400 };
/** One frame counts at most this many of them, so a picture that hangs confirms nothing */
const FRAME = 50;
/** So many milliseconds a pointer has to wait for a button that has just come or moved */
export const SETTLE = 500;
/** So many milliseconds after the screen at the end has come by itself its buttons count, and are pale until then */
export const LATE = 800;

/** One press of one button by one device. Make a new one when it goes down. */
export class Hold {
  private ms = 0;
  constructor(private readonly needed = HOLD.all) {}
  /** Once per frame. short: it was let go too early */
  step(down: boolean, ms: number): 'on' | 'short' | 'done' {
    if (!down) return 'short';
    this.ms += Math.min(FRAME, Math.max(0, ms));
    return this.ms >= this.needed ? 'done' : 'on';
  }
  get share(): number { return Math.min(1, this.ms / this.needed); }
}

/** Since when everything is where it is. Two taps in a row must not hit what the first one has brought under the finger. */
export class Settling {
  private where = '';
  private since = 0;
  /** Another page */
  reset(): void { this.where = ''; }
  /** Once per frame: which buttons there are and where they stand, in words */
  look(where: string, now: number): void {
    if (where === this.where) return;
    this.where = where;
    this.since = now;
  }
  isOver(now: number): boolean { return !!this.where && now - this.since >= SETTLE; }
}

// ── Looks ──────────────────────────────────────────────────────────

/** Belongs into every button that is held, before everything else */
export const HOLD_BAR = '<u></u>';
/** The key and the word that belongs to it. sign: what is printed on the key, empty for fingers */
export const holdKey = (sign: string) => (sign ? `<small class="holds">${key(sign)}<em>${t.shop.hold}</em></small>` : '');
/** What stands on a button of a menu that has to be held */
export const holdLabel = (label: string, sign: string) => `${HOLD_BAR}<span>${label}</span>${holdKey(sign)}`;

export function fillUp(button: Element | null | undefined, share: number): void {
  button?.querySelector<HTMLElement>('u')?.style.setProperty('transform', `scaleX(${share.toFixed(3)})`);
}
/** After a short press: the bar falls back and the word moves a little, that is what was wanted */
export function nudge(button: Element | null | undefined): void {
  if (!button || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  button.querySelector('u')?.animate([{ transform: 'scaleX(.3)' }, { transform: 'scaleX(0)' }], { duration: 350, easing: 'ease-out' });
  button.querySelector('.holds')?.animate([0, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 350);
}
/** Where a button stands on its page. Being pressed or scrolled moves nothing. */
export function placeOf(e: HTMLElement): string {
  let x = 0, y = 0;
  for (let at: Element | null = e; at instanceof HTMLElement; at = at.offsetParent) { x += at.offsetLeft; y += at.offsetTop; }
  return `${Math.round(x)} ${Math.round(y)}`;
}
