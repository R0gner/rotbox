/**
 * What a controller can do in every menu besides choosing: type with a keyboard on the screen, read the explanations
 * that the mouse gets by resting on something, and operate the panels of the lab. Everybody does so for themselves,
 * the menus never notice: they only get what is left of the input.
 */
import { Focus, SCROLLERS, direction, isShown } from './focus';
import { PadInfo } from './infobox';
import { IDLE, SCROLL_SPEED, type Device, type MenuInput } from './input';
import { Osk } from './osk';

/** So many milliseconds the button for details is held until it explains, and how much of a slow frame counts */
const HOLD = { ms: 450, frame: 50 } as const;

interface Host {
  describe: (ref: string) => string;
  sound: (k: 'move' | 'ok' | 'no') => void;
  /** Where this device finds something to ask about: its own card, its own column ... as a selector */
  scope: (d: Device) => string;
  /** Whether the button for details turns a page for this device right now */
  turns: (d: Device) => boolean;
  /** The number of the player who belongs to a device, for the colour. Several at this screen share the room. */
  colour: (d: Device) => string;
  crowded: () => boolean;
}

/** A text field that is typed into. change: for those that save every letter. done: null when the old text is to come back */
export interface FieldOptions {
  field: () => HTMLInputElement | null;
  text: string;
  max: number;
  preview?: boolean;
  /** The real keyboard may write into the field as well, because nobody plays with it */
  keys: boolean;
  change?: (text: string) => void;
  done: (text: string | null) => void;
}
interface Session { osk: Osk; options: FieldOptions }
interface Look { focus: Focus; box: PadInfo }

const shown = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter(isShown);
/** Everything in the panels of the lab that reacts to the mouse. The selected card has buttons of its own. */
const PANELS = '#showcase [data-a]:not(.card.sel), #showcase input, #showcaseOpen, #lab button';

export class PadMenu {
  private readonly typing = new Map<Device, Session>();
  private readonly looking = new Map<Device, Look>();
  /** Whoever operates the panels of the lab. Their character stands still meanwhile. */
  private by: Device | null = null;
  private readonly panels = new Focus(() => shown(PANELS), { instead: () => shown('#showcase .card.sel [data-a]')[0] ?? null });

  constructor(private readonly host: Host) {
    const whose = (e: Event) => [...this.typing].find(([, s]) => s.options.field() === e.target);
    document.addEventListener('input', (e) => {
      const found = whose(e);
      if (found) found[1].osk.follow((e.target as HTMLInputElement).value);
    });
    document.addEventListener('keydown', (e) => {
      const found = e.key === 'Enter' || e.key === 'Escape' ? whose(e) : undefined;
      if (found) this.finish(found[0], e.key === 'Enter');
    });
  }

  // ── Typing ───────────────────────────────────────────────────────

  keyboardOf(d: Device): Osk | null { return this.typing.get(d)?.osk ?? null; }

  type(d: Device, options: FieldOptions): Osk {
    this.stopLooking(d);
    const osk = new Osk({
      text: options.text, max: options.max, preview: options.preview, sign: (b) => d.sign(b), sound: this.host.sound,
      change: (text) => {
        const field = options.field();
        if (field) { field.value = text; field.scrollLeft = field.scrollWidth; }
        options.change?.(text);
      },
      done: (text) => { this.host.sound('ok'); this.end(d, text); },
    });
    this.typing.set(d, { osk, options });
    this.host.sound('ok');
    if (options.keys && !(document.activeElement instanceof HTMLInputElement)) options.field()?.focus();
    return osk;
  }
  /** keep: what has been typed so far counts */
  finish(d: Device, keep: boolean): void {
    const s = this.typing.get(d);
    if (s) this.end(d, keep ? s.osk.text : null);
  }
  private end(d: Device, text: string | null): void {
    const { osk, options } = this.typing.get(d)!, field = options.field();
    this.typing.delete(d);
    if (field) { field.value = text ?? options.text; if (field === document.activeElement) field.blur(); }
    osk.root.remove();
    options.done(text);
  }

  // ── Looking around ───────────────────────────────────────────────

  private things(d: Device): HTMLElement[] {
    const scope = this.host.scope(d), all = scope ? shown(scope.split(',').map((s) => `${s} [data-info], ${s}[data-info]`).join()) : [];
    // Picture and name of the same thing stand next to each other, once is enough
    return all.filter((e, i) => e.dataset.info !== all[i - 1]?.dataset.info);
  }
  canLook(d: Device): boolean {
    const scope = this.host.scope(d);
    return !!scope && !!document.querySelector(scope.split(',').map((s) => `${s} [data-info]`).join());
  }
  isLooking(d: Device): boolean { return this.looking.has(d); }
  /** Types or looks around: Start belongs to that */
  isBusy(d: Device): boolean { return this.typing.has(d) || this.looking.has(d); }

  private look(d: Device): void {
    const all = this.things(d);
    if (!all.length) { this.host.sound('no'); return; }
    const focus = new Focus(() => this.things(d), { mark: 'look' }), scope = this.host.scope(d);
    const selected = shown(scope.split(',').map((s) => `${s} .cur`).join())[0];
    // A page can say where to begin: with the first line that is in sight
    const first = all.find((e) => { const box = e.closest('[data-look]')?.closest(SCROLLERS); return !!box && e.getBoundingClientRect().top >= box.getBoundingClientRect().top - 1; });
    const start = first ?? (selected && (all.find((e) => e === selected || selected.contains(e)) ?? nearest(selected, all)));
    focus.set(start ?? all[0]!, all);
    this.looking.set(d, { focus, box: new PadInfo(this.host.describe, this.host.colour(d)) });
    this.host.sound('ok');
  }
  private stopLooking(d: Device): void {
    const look = this.looking.get(d);
    if (!look) return;
    look.focus.set(null);
    look.box.remove();
    this.looking.delete(d);
  }

  // ── The panels of the lab ────────────────────────────────────────

  get operator(): Device | null { return this.by; }

  /** Takes the panels, or gives them back. One at a time, everybody else goes on playing. */
  operate(d: Device): void {
    if (this.by === d) { this.leavePanels(); return; }
    if (this.by) { this.host.sound('no'); return; }
    const all = shown(PANELS);
    this.by = d;
    this.panels.set(all.find((e) => e.closest('.card.sel')) ?? all[0] ?? null, all);
    this.host.sound('ok');
  }
  private leavePanels(): void {
    const { by } = this;
    if (!by) return;
    this.finish(by, true);
    this.stopLooking(by);
    this.panels.set(null);
    this.by = null;
    by.hush(); // the button that has closed them does nothing in the game
  }

  /** One frame with the panels. turn: opens the next tab of the showcase and says which. type: opens the keyboard for a text field */
  panel(m: MenuInput, turn: (step: 1 | -1) => string, type: (field: HTMLInputElement) => void): void {
    const { panels } = this;
    panels.update();
    if (m.back) { this.host.sound('move'); this.leavePanels(); return; }
    const at = panels.current;
    if (!at) return;
    if (m.scroll) (at.closest(SCROLLERS) ?? shown('#showcase .cards')[0])?.scrollBy(0, m.scroll * SCROLL_SPEED);
    const side = m.next ? 1 : m.prev ? -1 : 0;
    if (side) {
      if (at.closest('#lab')) this.section(at, side); else { const tab = turn(side); this.panels.set(shown(`#showcase [data-a=tab][data-v=${tab}]`)[0] ?? null); }
      return;
    }
    const dir = direction(m);
    if (dir && panels.move(dir)) this.host.sound('move');
    if (!m.confirm) return;
    if (at instanceof HTMLInputElement) type(at); else at.click();
  }
  /** The first button below the previous or next headline */
  private section(at: HTMLElement, side: 1 | -1): void {
    const parts: HTMLElement[][] = [[]];
    for (const e of shown('#lab h3, #lab button')) { if (e.tagName === 'H3') parts.push([]); else parts.at(-1)!.push(e); }
    const all = parts.filter((p) => p.length), i = all.findIndex((p) => p.includes(at));
    this.panels.set(all[(i + side + all.length) % all.length]?.[0] ?? null);
    this.host.sound('move');
  }

  // ── Every frame ──────────────────────────────────────────────────

  /** Takes its part of the input and returns the rest */
  take(d: Device, m: MenuInput): MenuInput {
    const typing = this.typing.get(d);
    if (typing) { typing.osk.input(m); return IDLE; }
    const look = this.looking.get(d);
    if (look) {
      if (m.details || m.back || m.start) { this.stopLooking(d); this.host.sound('move'); return IDLE; }
      const dir = direction(m);
      if (dir && look.focus.move(dir)) this.host.sound('move');
      if (m.scroll) look.focus.current?.closest(SCROLLERS)?.scrollBy(0, m.scroll * SCROLL_SPEED);
      return IDLE;
    }
    return d.kind === 'pad' ? this.tellMore(d, m) : m;
  }
  /** Since when somebody has been pressing the button for details where it does two things, and when that was looked at last */
  private readonly pressing = new Map<Device, { ms: number; seen: number }>();
  /** A page without details explains at once. A page with both turns when the button is let go, and explains when it is held. */
  private tellMore(d: Device, m: MenuInput): MenuInput {
    const now = performance.now(), turns = this.host.turns(d), before = this.pressing.get(d);
    if (m.details && !turns) { this.look(d); return IDLE; }
    if (m.details && this.canLook(d)) { this.pressing.set(d, { ms: 0, seen: now }); return { ...m, details: false }; }
    if (!before) return m;
    // Something else is there now, so the press was not meant for it
    if (!turns) { this.pressing.delete(d); return m; }
    if (!m.asking) { this.pressing.delete(d); return { ...m, details: true }; }
    // A long frame must not turn a short press into a held one
    before.ms += Math.min(HOLD.frame, now - before.seen);
    before.seen = now;
    if (before.ms < HOLD.ms) return m;
    this.pressing.delete(d);
    this.look(d);
    return IDLE;
  }

  /** Call after everything has been drawn */
  update(): void {
    for (const [d, { focus, box }] of this.looking) {
      focus.update();
      if (!focus.current || !d.connected) { this.stopLooking(d); continue; }
      box.update(focus.current, this.host.crowded());
    }
    for (const d of this.typing.keys()) if (!d.connected) this.finish(d, true);
    if (this.by) this.panels.update();
  }

  /** Like the button for back of whoever types, looks around or uses the panels. False if nobody does. */
  stepBack(): boolean {
    const [typing] = this.typing.keys(), [looking] = this.looking.keys();
    if (typing) { this.finish(typing, false); return true; }
    if (looking) { this.stopLooking(looking); return true; }
    if (!this.by) return false;
    this.leavePanels();
    return true;
  }

  /** This device leaves, or everybody goes to another screen. What has been typed is kept. */
  drop(d: Device): void {
    this.pressing.delete(d);
    this.finish(d, true);
    this.stopLooking(d);
    if (this.by === d) this.leavePanels();
  }
  close(): void {
    this.pressing.clear();
    for (const d of new Set([...this.typing.keys(), ...this.looking.keys(), ...(this.by ? [this.by] : [])])) this.drop(d);
  }
}

function nearest(to: HTMLElement, all: readonly HTMLElement[]): HTMLElement | undefined {
  const y = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; }, at = y(to);
  return [...all].sort((a, b) => Math.abs(y(a) - at) - Math.abs(y(b) - at))[0];
}
