import type { Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Controllers as the browser reports them, and which number the button with this name on it has */
export const KINDS = {
  xbox: { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', buttons: { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, View: 8, Start: 9, Menu: 9, R3: 11 } },
  playstation: { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', buttons: { Cross: 0, Circle: 1, Square: 2, Triangle: 3, L1: 4, R1: 5, L2: 6, R2: 7, Create: 8, Share: 8, Options: 9, R3: 11 } },
  nintendo: { id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', buttons: { B: 0, A: 1, Y: 2, X: 3, L: 4, R: 5, ZL: 6, ZR: 7, '−': 8, '-': 8, Minus: 8, '+': 9, Plus: 9, R3: 11, RS: 11 } },
} satisfies Record<string, { id: string; buttons: Record<string, number> }>;
export type Kind = keyof typeof KINDS;

export const UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
/** Names of the arrows and of the stick that is pressed in, in hints */
const DRAWN: Record<string, number> = { 'Arrow up': UP, 'Arrow down': DOWN, 'Arrow left': LEFT, 'Arrow right': RIGHT, 'Press the right stick in': 11 };
/** The number of a button from what a hint shows. -1: the right stick, tilted */
export function buttonOf(kind: Kind, label: string): number {
  if (label === 'Right stick') return -1;
  const found = DRAWN[label] ?? (KINDS[kind].buttons as Record<string, number>)[label];
  if (found === undefined) throw new Error(`No ${kind} controller has a button called "${label}"`);
  return found;
}

/** Runs inside of the page: presses, and what is selected. Every press takes a few frames, thousands of them have to be quick. */
export async function installTour(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as any, MARKS = '.cur, nav .on, .swap [data-slot].on, .scope .on';
    const shown = (e: Element) => e.checkVisibility({ visibilityProperty: true });
    const wait = async (n: number) => { while (n--) await new Promise(requestAnimationFrame); };
    const press = async (pad: number, button: number) => {
      const it = w.pads[pad].buttons[button];
      it.pressed = true; await wait(2); it.pressed = false; await wait(2);
    };
    const tag = (e: HTMLElement) => { const { html, ...rest } = e.dataset; return `${e.tagName.toLowerCase()}${e.id && `#${e.id}`} ${JSON.stringify(rest)}`; };
    /** What it is, also after the menu was built again */
    const names = (all: HTMLElement[]) => { const n = new Map<string, number>(); return all.map((e) => { const s = tag(e), i = n.get(s) ?? 0; n.set(s, i + 1); return `${s}${i ? ` (${i + 1})` : ''}`; }); };
    /** Everything that reacts to a click or takes text */
    const reacting = () => [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => shown(e) && !(e instanceof SVGElement) && !(e as HTMLInputElement).disabled
      && (e.matches('button, input, textarea, select, a[href], [role=button], [data-row]') || (getComputedStyle(e).cursor === 'pointer' && getComputedStyle(e.parentElement!).cursor !== 'pointer')));
    /** Does the selection look like something? */
    const looksSelected = (e: HTMLElement, mark: string) => {
      const look = () => { const s = getComputedStyle(e); return [s.borderColor, s.backgroundColor, s.outline].join(); };
      const now = look(); e.classList.remove(mark); const before = look(); e.classList.add(mark);
      const r = e.getBoundingClientRect(), card = e.closest('.slot');
      // The free seat next to five people lies in the corner, outside of the list
      const box = card && getComputedStyle(card).position === 'absolute' ? undefined : e.closest('.list, .slots, .exact, .page, .entries, .cards, #lab')?.getBoundingClientRect();
      const inView = r.bottom > Math.max(0, box?.top ?? 0) && r.top < Math.min(innerHeight, box?.bottom ?? innerHeight);
      return now === before ? 'does not look selected' : inView ? '' : 'is out of sight';
    };
    w.press = press;
    /** Goes everywhere the controller can go. Returns what it has not reached, and what only has a button of its own (data-pad). part, parts: only this share of a long page. */
    w.tour = async (pad: number, order: number[], looking: boolean, most: number, part = 0, parts = 1) => {
      const mark = looking ? 'look' : 'cur', marks = looking ? '.look' : MARKS, seen = new Set<string>(), ugly = new Set<string>();
      const all = () => (looking ? [...document.querySelectorAll<HTMLElement>('[data-info]')].filter((e) => shown(e) && e.closest(w.lookIn)) : reacting().filter((e) => !e.dataset.pad));
      /** What was selected at a place, to know where it lies */
      const marked = new Map<string, HTMLElement>();
      const name = (list: HTMLElement[]) => (looking ? list.map((e) => e.dataset.info!) : names(list));
      // What the other parts look after is settled at the start. Whatever turns up later belongs to every part, so nothing falls between them.
      const start = name(all()), others = new Set(start.filter((_, i) => Math.floor(i * parts / start.length) !== part));
      const lacks = (n: string) => !seen.has(n) && !others.has(n), missing = () => [...new Set(name(all()))].filter(lacks);
      const left = () => { const list = all(), what = name(list); return list.filter((_, i) => lacks(what[i]!)); };
      const look = () => {
        const list = all(), what = name(list), found = list.map((e, i) => [e, what[i]!] as const).filter(([e]) => e.matches(marks));
        for (const [e, n] of found) {
          if (!seen.has(n) && e.classList.contains(mark)) { const bad = looksSelected(e, mark); if (bad) ugly.add(`${n} ${bad}`); }
          seen.add(n);
        }
        // The same explanation stands in several places, only their number tells them apart
        if (looking) return names([...document.querySelectorAll<HTMLElement>('[data-info]')]).filter((_, i) => document.querySelectorAll('[data-info]')[i]!.matches('.look')).join();
        return found.map(([, n]) => n).join(' + ') || [...document.querySelectorAll<HTMLElement>(marks)].filter(shown).map((e) => e.textContent!.slice(0, 20)).join();
      };
      const here = () => { const s = look(), e = [...document.querySelectorAll<HTMLElement>(looking ? '.look' : '.cur')].find(shown); if (e) marked.set(s, e); return s; };
      const ways = new Map<string, Map<number, string>>();
      const open = (s: string) => order.find((b) => !ways.get(s)?.has(b));
      /** The direction not tried yet in which the nearest of these lies, as seen from a place. Only a guess to save presses: whatever it misses, trying everything finds. */
      const towards = (s: string, rest: DOMRect[]): number | undefined => {
        const e = marked.get(s);
        if (!e || !shown(e)) return undefined;
        const a = e.getBoundingClientRect();
        let best: number | undefined, least = Infinity;
        for (const b of order) {
          if (b < 12 || ways.get(s)?.has(b)) continue;
          for (const o of rest) {
            const ahead = [a.top - o.bottom, o.top - a.bottom, a.left - o.right, o.left - a.right][b - 12]!, aside = b < 14 ? Math.max(0, o.left - a.right, a.left - o.right) : Math.max(0, o.top - a.bottom, a.top - o.bottom);
            if (ahead > -3 && aside <= Math.max(0, ahead) && ahead + aside * 3 < least) { best = b; least = ahead + aside * 3; }
          }
        }
        return best;
      };
      /** The first step to the nearest place where there is something to try */
      const back = (from: string, open: (s: string) => number | undefined): number | undefined => {
        const first = new Map<string, number>(), queue = [from];
        for (const s of queue) for (const [b, n] of ways.get(s) ?? []) {
          if (n === from || first.has(n)) continue;
          first.set(n, first.get(s) ?? b);
          if (open(n) !== undefined) return first.get(n);
          queue.push(n);
        }
        return undefined;
      };
      let at = here(), steps = 0;
      for (let rest = left(); rest.length && steps++ < most; rest = left()) {
        const boxes = rest.map((e) => e.getBoundingClientRect()), near = (s: string) => towards(s, boxes);
        const b = near(at) ?? back(at, near) ?? open(at) ?? back(at, open);
        if (b === undefined) break;
        await press(pad, b);
        const next = here();
        if (!ways.has(at)) ways.set(at, new Map());
        ways.get(at)!.set(b, next);
        at = next;
      }
      return { missing: missing(), ugly: [...ugly], seen: seen.size, steps, shortcuts: looking ? [] : [...new Set(reacting().filter((e) => e.dataset.pad).map((e) => `${e.id ? `#${e.id}` : e.classList[0] ? `.${e.classList[0]}` : e.tagName.toLowerCase()}: ${e.dataset.pad}`))].sort() };
    };
    /** Goes to an element, always in the direction in which it lies */
    w.goTo = async (pad: number, selector: string) => {
      // The lab is the longest: more than 60 rows from one end to the other
      for (let i = 0; i < 120; i++) {
        const to = document.querySelector<HTMLElement>(selector), box = to?.closest('.osk, #code, #showcase, #lab');
        if (!to) throw new Error(`${selector} is not there`);
        const at = [...(to.closest('.osk')?.closest('#code') ?? to.closest('.osk') ?? document).querySelectorAll<HTMLElement>('button.cur, input.cur, [data-a].cur')].find(shown);
        if (at === to) return;
        if (!at) throw new Error(`nothing is selected near ${selector} ${box?.id}`);
        const a = at.getBoundingClientRect(), b = to.getBoundingClientRect(), dy = (b.top + b.bottom - a.top - a.bottom) / 2, dx = (b.left + b.right - a.left - a.right) / 2;
        await press(pad, Math.abs(dy) > 8 ? (dy > 0 ? 13 : 12) : dx > 0 ? 15 : 14);
      }
      throw new Error(`no way to ${selector}`);
    };
    /** Everything that a press could change */
    w.look = () => {
      const screen = document.body.dataset.screen!, root = document.getElementById(screen);
      return JSON.stringify([screen, root?.innerHTML.replace(/<p class="guide.*?<\/p>/g, ''), document.getElementById('toasts')!.textContent, !!document.fullscreenElement,
        ...[...document.querySelectorAll('#lab, #showcase')].map((e) => e.outerHTML.replace(/<b data-n.*?<\/b>/g, '')), document.querySelectorAll('.look').length, [...document.querySelectorAll('.page, .entries, .cards, .list, .slots, #lab')].map((e) => Math.round(e.scrollTop))]);
    };
  });
}

export interface Tour { missing: string[]; ugly: string[]; seen: number; steps: number; shortcuts: string[] }
export const tour = (page: Page, order: number[] = [DOWN, RIGHT, UP, LEFT, 5, 4], pad = 0, most = 1500, part = 0, parts = 1): Promise<Tour> => page.evaluate(([p, o, m, i, n]) => (window as any).tour(p, o, false, m, i, n), [pad, order, most, part, parts] as const);
/** The same for everything the info box explains. where: selector of the part that belongs to this player */
export const lookAround = (page: Page, where: string, pad = 0): Promise<Tour> => page.evaluate(async ([p, s]) => { (window as any).lookIn = s; return (window as any).tour(p, [13, 15, 12, 14], true, 2500); }, [pad, where] as const);
export const quick = (page: Page, pad: number, button: number): Promise<void> => page.evaluate(([p, b]) => (window as any).press(p, b), [pad, button]);
/** Chooses something by its selector and confirms */
export async function choose(page: Page, pad: number, selector: string, confirm = 0): Promise<void> {
  await page.evaluate(([p, s]) => (window as any).goTo(p, s), [pad, selector] as const);
  await quick(page, pad, confirm);
}
/** Types with the keyboard on the screen, key by key */
export async function write(page: Page, pad: number, osk: string, text: string): Promise<void> {
  for (const c of text) await choose(page, pad, `${osk} [data-c=${JSON.stringify(c)}]`);
}
export const lookOf = (page: Page): Promise<string> => page.evaluate(() => (window as any).look());
/** All hints with a key cap, as they are on the screen: the names on the buttons and what they do */
export const hintsOf = (page: Page): Promise<{ labels: string[]; what: string }[]> => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.guide:not([hidden]) > span')].filter((e) => e.checkVisibility()).map((e) => ({
  labels: [...e.querySelectorAll('kbd')].map((k) => k.getAttribute('aria-label') ?? k.textContent!), what: [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join(' ').trim(),
})));
