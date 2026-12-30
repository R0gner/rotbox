/**
 * The info box next to whatever the mouse rests on. Elements only carry data-info, see about() in src/info.ts. The
 * document listens instead of the elements, because menus are rebuilt from strings all the time. A finger has nothing
 * to rest with: it holds the thing for a moment instead, and the next tap closes the box.
 */

/** How long the mouse has to be on a thing, in milliseconds: whoever only passes by or clicks does not want to read. next: right after another box */
const DELAY = { first: 450, next: 180 };
/** The box stays this long after the mouse has left, and for so long afterwards the next one opens sooner */
const GRACE = 90, WARM = 400;
const GAP = 8, EDGE = 6;
/** The box becomes this narrow, but no narrower, to fit next to a card or column instead of covering what is in it. most: like in style.css */
const WIDTH = { least: 230, most: 400 };
/** So long a finger holds a thing, so far it may slip meanwhile, and so long after it the browser may still report a click */
const PRESS = 400, SLIP = 10, LATE = 700;

export interface Box { left: number; top: number; right: number; bottom: number }
interface Size { width: number; height: number }

/**
 * Where the box goes: never onto the anchor, always inside the window. panel: the card or column around it, better not
 * to cover that either: next to a tall one, above a wide one. height: only if there is not enough room for all of it.
 */
export function place(anchor: Box, { width, height }: Size, view: Size, panel?: Box): { left: number; top: number; height?: number } {
  const within = (at: number, size: number, all: number) => Math.max(EDGE, Math.min(at, all - EDGE - size));
  const x = within((anchor.left + anchor.right - width) / 2, width, view.width), y = within(anchor.top, height, view.height);
  const over = (b: Box) => ({ left: x, top: b.top - GAP - height }), under = (b: Box) => ({ left: x, top: b.bottom + GAP });
  const beside = (b: Box) => [{ left: b.right + GAP, top: y }, { left: b.left - GAP - width, top: y }];
  const fits = (p: { left: number; top: number }) => p.left >= EDGE && p.top >= EDGE && p.left + width <= view.width - EDGE && p.top + height <= view.height - EDGE;
  const around = panel ? (panel.right - panel.left > panel.bottom - panel.top ? [over(panel), under(panel)] : beside(panel)) : [];
  const found = [...around, over(anchor), under(anchor), ...beside(anchor)].find(fits);
  if (found) return found;
  const above = anchor.top - GAP - EDGE, below = view.height - anchor.bottom - GAP - EDGE;
  return above > below ? { left: x, top: EDGE, height: Math.max(0, above) } : { ...under(anchor), height: Math.max(0, below) };
}

/** How wide the box may be to fit next to this panel, undefined if there is no room for that anyway */
export function besideWidth(panel: Box, view: number): number | undefined {
  const room = Math.max(panel.left, view - panel.right) - GAP - EDGE;
  return room < WIDTH.least ? undefined : Math.min(WIDTH.most, room);
}

const inside = (b: Box, x: number, y: number) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
const screen = () => document.body.dataset.screen;
/** Browsers make up a mouse after every tap, see touch.ts */
const byTouch = () => document.body.classList.contains('touch');

interface Shown { element: HTMLElement; ref: string; screen: string | undefined; at: Box }

export class InfoBox {
  private x = -1;
  private y = -1;
  /** The mouse is over this and the box will open soon */
  private next: HTMLElement | null = null;
  private timer = 0;
  private closing = 0;
  /** When the last box closed */
  private closed = -1e9;
  /** Was clicked: no box for it until the mouse has been somewhere else */
  private muted: string | undefined;
  /** What the box is about right now, and where that was */
  private shown: Shown | null = null;

  private readonly root = document.createElement('div');
  /** A controller is in use: a mouse that lies somewhere explains nothing until it is moved */
  private asleep = false;
  /** The finger that may be holding something */
  private finger: { id: number; x: number; y: number; timer: number } | null = null;
  /** Until then clicks belong to a touch that has opened or closed the box, and do nothing else */
  private eaten = 0;

  /** describe: turns the value of data-info into HTML */
  constructor(private readonly describe: (ref: string) => string) {
    this.root.id = 'info';
    this.root.className = 'info';
    this.root.role = 'tooltip';
    this.root.hidden = true;
    document.body.append(this.root);
    document.addEventListener('mousemove', (e) => this.move(e), { capture: true, passive: true });
    this.listenToFingers();
    document.addEventListener('mousedown', () => {
      if (byTouch()) return;
      this.muted = (this.shown?.element ?? this.next)?.dataset.info; this.hide(); }, true);
    document.documentElement.addEventListener('mouseleave', () => this.hide());
    addEventListener('blur', () => this.hide());
  }

  // ── Fingers ──────────────────────────────────────────────────────

  private listenToFingers(): void {
    const options = { capture: true, passive: true };
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.touch(e); }, options);
    addEventListener('pointermove', (e) => {
      const f = this.finger;
      if (f?.id === e.pointerId && Math.hypot(e.clientX - f.x, e.clientY - f.y) > SLIP) this.letGo();
    }, options);
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, (e) => {
      if (e.pointerType !== 'touch') return;
      if (this.finger?.id === e.pointerId) this.letGo();
      if (this.eaten === Infinity) this.eaten = performance.now() + LATE;
    }, options);
    // Clicks by a controller are not trusted, they come from the menus themselves
    for (const type of ['mousedown', 'mouseup', 'click'] as const) addEventListener(type, (e) => {
      if (!e.isTrusted || performance.now() >= this.eaten) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    addEventListener('contextmenu', (e) => { if (byTouch() && !(e.target instanceof HTMLInputElement)) e.preventDefault(); });
  }
  private letGo(): void {
    clearTimeout(this.finger?.timer);
    this.finger = null;
  }
  private touch(e: PointerEvent): void {
    this.letGo();
    const top = e.target instanceof Element ? e.target : null, field = screen() === 'game' && !top?.closest('#lab, #showcase');
    this.eaten = 0;
    if (this.shown) {
      this.hide();
      if (!field) this.eaten = Infinity;
      return;
    }
    // In a fight fingers hold the controls all the time
    if (field || !e.isPrimary || !top?.closest('[data-info]')) return;
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: window.setTimeout(() => this.press(), PRESS) };
  }
  private press(): void {
    const { x, y } = this.finger!;
    this.letGo();
    this.x = x;
    this.y = y;
    const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-info]');
    if (!element) return;
    this.eaten = Infinity;
    this.show(element);
  }

  // ── The mouse ────────────────────────────────────────────────────

  private move(e: MouseEvent): void {
    if (byTouch()) return;
    // Browsers report a mouse that lies still when something below it changes
    if (e.clientX === this.x && e.clientY === this.y) return;
    this.x = e.clientX;
    this.y = e.clientY;
    this.asleep = false;
    if (e.buttons) { this.hide(); return; }
    this.point(this.find(e.target instanceof Element ? e.target : null));
  }

  /** The mouse is over this now. It may keep moving: what counts is how long it stays on the same thing. */
  private point(element: HTMLElement | null): void {
    const ref = element?.dataset.info;
    if (ref !== this.muted) this.muted = undefined;
    if (!element || this.muted) { this.leave(); return; }
    clearTimeout(this.closing);
    this.closing = 0;
    if (ref === this.shown?.ref) { this.drop(); return; }
    if (this.next?.dataset.info === ref) return;
    // The old one is not in the way of what the mouse goes for now
    this.hide();
    this.next = element;
    this.timer = window.setTimeout(() => this.open(), performance.now() - this.closed < WARM ? DELAY.next : DELAY.first);
  }

  private open(): void {
    this.drop();
    const element = this.find(document.elementFromPoint(this.x, this.y));
    if (element) this.show(element);
  }

  /** Nothing to explain here. A gap between two things does not close the box yet. */
  private leave(): void {
    this.drop();
    if (this.shown && !this.closing) this.closing = window.setTimeout(() => this.hide(), GRACE);
  }

  private drop(): void {
    clearTimeout(this.timer);
    this.next = null;
  }

  /**
   * What the mouse points at. The panels of the players let the mouse through to the field, so they are looked up by their
   * place. Not during a fight: there the mouse aims, and nothing may cover the field. The break is for reading.
   */
  private find(top: Element | null): HTMLElement | null {
    const direct = top?.closest<HTMLElement>('[data-info]');
    if (direct) return direct;
    if (screen() === 'game') return null;
    if (!top?.closest('#stage') && !top?.classList.contains('screen')) return null;
    const cell = [...document.querySelectorAll<HTMLElement>('#players [data-info]')].find((e) => inside(e.getBoundingClientRect(), this.x, this.y));
    return cell && getComputedStyle(cell).visibility === 'visible' ? cell : null;
  }

  private show(element: HTMLElement): void {
    const ref = element.dataset.info!, { root } = this, at = element.getBoundingClientRect(), before = this.shown;
    this.shown = { element, ref, screen: screen(), at };
    root.innerHTML = this.describe(ref);
    root.style.maxHeight = root.style.maxWidth = '';
    root.style.left = root.style.top = '0';
    root.hidden = false;
    this.put(element, at);
    if (!before) requestAnimationFrame(() => this.watch());
  }

  private put(element: HTMLElement, at: Box): void {
    const { style } = this.root, view = { width: innerWidth, height: innerHeight }, panel = element.closest('.slot, .pl, .col, #lab, #showcase')?.getBoundingClientRect();
    const width = panel && !byTouch() ? besideWidth(panel, view.width) : undefined;
    style.maxWidth = width ? `${width}px` : '';
    const box = this.root.getBoundingClientRect();
    let { left, top, height } = place(at, box, view, panel);
    // A finger is not in the way once it is lifted: better on top of the thing than cut off
    if (height !== undefined && byTouch()) { top = Math.max(EDGE, (view.height - box.height) / 2); height = view.height - 2 * EDGE; }
    Object.assign(style, { left: `${left}px`, top: `${top}px`, maxHeight: height === undefined ? '' : `${height}px` });
  }

  /** Runs only while the box is visible: the menu below it may be rebuilt, scrolled or closed without the mouse moving */
  private watch(): void {
    const { shown } = this;
    if (!shown) return;
    this.follow(shown);
    requestAnimationFrame(() => this.watch());
  }
  /** Something else is at this place now, or the same thing somewhere else */
  private follow(shown: Shown): void {
    const at = shown.element.getBoundingClientRect();
    if (!shown.element.isConnected || shown.screen !== screen()) {
      const next = this.find(document.elementFromPoint(this.x, this.y));
      // Something else is below the resting mouse now. In a running game the mouse has to move first.
      if (next?.dataset.info !== shown.ref) { this.hide(); if (screen() !== 'game' && !this.asleep && !byTouch()) this.point(next); } else this.show(next!);
      return;
    }
    if (at.left === shown.at.left && at.top === shown.at.top) return;
    shown.at = at;
    if (inside(at, this.x, this.y)) this.put(shown.element, at); else this.hide();
  }

  sleep(): void {
    if (this.asleep) return;
    this.asleep = true;
    this.hide();
  }

  /** Going back closes what a finger has opened. False if there is nothing. */
  close(): boolean {
    if (!this.shown || !byTouch()) return false;
    this.hide();
    return true;
  }

  private hide(): void {
    this.drop();
    clearTimeout(this.closing);
    this.closing = 0;
    if (!this.shown) return;
    this.closed = performance.now();
    this.shown = null;
    this.root.hidden = true;
    this.root.textContent = '';
  }
}

/** The same box for somebody with a controller: about an element that is selected. Everybody has one of their own. */
export class PadInfo {
  private readonly root = document.createElement('div');
  private ref = '';

  constructor(private readonly describe: (ref: string) => string, colour: string) {
    this.root.className = 'info';
    this.root.role = 'tooltip';
    this.root.style.setProperty('--c', colour);
    document.body.append(this.root);
  }

  /** Call once per frame. narrow: stay inside of the own card or column, the others next to it want to see theirs */
  update(element: HTMLElement | null, narrow: boolean): void {
    this.root.hidden = !element;
    if (!element) return;
    const ref = element.dataset.info!, { style } = this.root;
    if (ref !== this.ref) { this.ref = ref; this.root.innerHTML = this.describe(ref); }
    const at = element.getBoundingClientRect(), panel = element.closest('.slot, .pl, .col, #lab, #showcase')?.getBoundingClientRect(), window = { width: innerWidth, height: innerHeight };
    const inside = narrow && !!panel, left = inside ? panel.left : 0, view = inside ? { width: panel.right - panel.left, height: window.height } : window;
    this.root.classList.toggle('thin', inside && view.width < 220);
    style.maxHeight = '';
    style.maxWidth = inside ? `${view.width - 2 * EDGE}px` : '';
    const put = place({ left: at.left - left, right: at.right - left, top: at.top, bottom: at.bottom }, this.root.getBoundingClientRect(), view, inside ? undefined : panel);
    Object.assign(style, { left: `${put.left + left}px`, top: `${put.top}px`, maxHeight: put.height === undefined ? '' : `${put.height}px` });
  }

  remove(): void { this.root.remove(); }
}
