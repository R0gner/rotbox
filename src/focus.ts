/**
 * Moves a selection between the elements of a menu with a stick or the arrows, by their place on the screen. So a new
 * button can be reached without anybody writing down what lies next to it.
 */

export interface Rect { left: number; top: number; right: number; bottom: number }
export type Direction = 'up' | 'down' | 'left' | 'right';
/** A place the selection can go to. scroller: number of the list it scrolls in, -1 outside of lists. seen: not scrolled out of sight */
export interface Stop { rect: Rect; scroller: number; seen: boolean }

/** Rounded places of neighbours may overlap by this many pixels */
const SLACK = 2;
/** So much worse is an element that lies to the side of the way than one straight ahead */
const ASIDE = { up: 2, down: 2, left: 6, right: 6 } as const;

/** Turns every direction into "to larger numbers on the first axis": near and far edge along the way, and both edges across */
const along = (r: Rect, dir: Direction): readonly [number, number, number, number] => {
  switch (dir) {
    case 'down': return [r.top, r.bottom, r.left, r.right];
    case 'up': return [-r.bottom, -r.top, r.left, r.right];
    case 'right': return [r.left, r.right, r.top, r.bottom];
    case 'left': return [-r.right, -r.left, r.top, r.bottom];
  }
};
const middle = (a: number, b: number) => (a + b) / 2;

interface Way { index: number; cost: number; straight: boolean }
/** The nearest of these in a direction, null if there is nothing that way */
function nearest(from: Rect, stops: readonly Stop[], dir: Direction, use: (s: Stop) => boolean): Way | null {
  const [near, far, a, b] = along(from, dir);
  let best: Way | null = null;
  stops.forEach((s, index) => {
    if (s.rect === from || !use(s)) return;
    const [n, f, c, d] = along(s.rect, dir);
    // Ahead means behind the far edge. Large ones next to small ones may overlap a little, then their middle decides.
    if (n < far - SLACK && !(middle(n, f) > far && n > near)) return;
    const gap = Math.max(0, c - b, a - d), straight = gap === 0;
    const cost = Math.max(0, n - far) + gap * ASIDE[dir] + Math.abs(middle(a, b) - middle(c, d)) * 0.05;
    if (!best || cost < best.cost) best = { index, cost, straight };
  });
  return best;
}

/**
 * Where a step leads: the index of the next stop, -1 if there is none. Within a list everything can be reached, also what
 * is scrolled away. From outside only what can be seen counts. wrap: at the edge it goes on at the other side.
 */
export function step(from: Stop, stops: readonly Stop[], dir: Direction, wrap = false): number {
  const listed = from.scroller >= 0, sideways = dir === 'left' || dir === 'right';
  const here = listed ? nearest(from.rect, stops, dir, (s) => s.scroller === from.scroller) : null;
  if (here && (here.straight || !sideways)) return here.index;
  const there = nearest(from.rect, stops, dir, (s) => s.scroller !== from.scroller || !listed ? s.seen : false);
  if (there && (there.straight || !here)) return there.index;
  if (here) return here.index;
  if (!wrap) return -1;
  // Seen from far outside of the opposite edge, the first one in the way is the last one of the row
  const far = 1e5, r = from.rect, { left, right, top, bottom } = r; // named, because spreading what the browser measures copies nothing
  const shift: Record<Direction, Rect> = {
    up: { left, right, top: far, bottom: far }, down: { left, right, top: -far, bottom: -far }, left: { top, bottom, left: far, right: far }, right: { top, bottom, left: -far, right: -far },
  };
  return nearest(shift[dir], stops, dir, (s) => s.rect !== r && s.seen)?.index ?? -1;
}

/** Everything that scrolls inside of a menu, see style.css */
export const SCROLLERS = '.list, .slots, .page, .entries, .cards, .exact, #lab, #overText';
export const isShown = (e: Element) => e.checkVisibility({ visibilityProperty: true });
/** Something is longer than the room it has */
export const canScroll = (e: Element) => e.scrollHeight > e.clientHeight + 1;

/** Texts that scroll without a bar: only what is longer than its room says so, and has a soft edge until the end is reached. See .exact in style.css */
export function softEdge(e: Element): void {
  e.classList.toggle('long', canScroll(e));
  e.classList.toggle('more', e.scrollTop + e.clientHeight < e.scrollHeight - 1);
}

function stopOf(e: HTMLElement, scrollers: Element[]): Stop {
  const box = e.closest(SCROLLERS), rect = e.getBoundingClientRect();
  if (!box || box === e) return { rect, scroller: -1, seen: true };
  if (!scrollers.includes(box)) scrollers.push(box);
  const r = box.getBoundingClientRect();
  return { rect, scroller: scrollers.indexOf(box), seen: rect.bottom > r.top + SLACK && rect.top < r.bottom - SLACK };
}

/** What an element is, however often the menu is built again */
const signature = (e: HTMLElement) => `${e.tagName}${e.id}${JSON.stringify(e.dataset)}`;

/** The selection of one player inside of a menu, shown by a class. It finds its place again when the menu is rebuilt. */
export class Focus {
  private at: HTMLElement | null = null;
  private what = '';
  /** The first, second ... of several that look the same */
  private nth = 0;
  private rect: Rect = { left: 0, top: 0, right: 0, bottom: 0 };

  /** find: everything it can go to right now, in reading order. instead: where to go when the selected element is gone, before the nearest one */
  constructor(private readonly find: () => HTMLElement[], private readonly options: { mark?: string; wrap?: boolean; instead?: () => HTMLElement | null } = {}) {}

  private get mark(): string { return this.options.mark ?? 'cur'; }
  get current(): HTMLElement | null { return this.at; }

  set(e: HTMLElement | null, all = this.find()): void {
    this.at?.classList.remove(this.mark);
    this.at = e;
    if (!e) return;
    e.classList.add(this.mark);
    this.what = signature(e);
    this.nth = all.filter((x) => signature(x) === this.what).indexOf(e);
    this.reveal(e, all);
    this.rect = e.getBoundingClientRect();
  }

  private reveal(e: HTMLElement, all: readonly HTMLElement[]): void {
    const box = e.closest(SCROLLERS);
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // The headline above the first one would never be seen again
    if (box && box !== e && all.find((x) => x.closest(SCROLLERS) === box) === e) box.scrollTop = 0;
  }

  /** Call once per frame while it is in use: the menu may have been built again or got another size */
  update(): void {
    const { at } = this;
    if (at?.isConnected && isShown(at)) {
      at.classList.add(this.mark);
      this.rect = at.getBoundingClientRect();
      return;
    }
    const all = this.find(), same = all.filter((e) => signature(e) === this.what);
    this.set(same[this.nth] ?? same[0] ?? this.options.instead?.() ?? this.closest(all), all);
  }

  private closest(all: readonly HTMLElement[]): HTMLElement | null {
    const { left, right, top, bottom } = this.rect, x = middle(left, right), y = middle(top, bottom);
    const way = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return Math.hypot(middle(r.left, r.right) - x, middle(r.top, r.bottom) - y); };
    return all.map((e) => ({ e, d: way(e) })).reduce<{ e: HTMLElement; d: number } | null>((a, b) => (a && a.d <= b.d ? a : b), null)?.e ?? null;
  }

  /** False if there is nothing in this direction */
  move(dir: Direction): boolean {
    this.update();
    const all = this.find(), scrollers: Element[] = [], stops = all.map((e) => stopOf(e, scrollers)), i = this.at ? all.indexOf(this.at) : -1;
    const next = i < 0 ? all[0] : all[step(stops[i]!, stops, dir, this.options.wrap)];
    if (!next) return false;
    this.set(next, all);
    return true;
  }
}

/** The direction somebody has just pressed */
export const direction = (m: { up: boolean; down: boolean; left: boolean; right: boolean }): Direction | null =>
  (['up', 'down', 'left', 'right'] as const).find((d) => m[d]) ?? null;
