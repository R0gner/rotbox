/**
 * The controller test: shows what arrives of every button and stick, and puts it right if something is wrong. Every
 * button is being tried out in here, so nothing happens on a short press: holding one for a second does.
 */
import './padtest.css';
import type { Layouts } from './controls';
import { t } from './i18n';
import { icon } from './icons';
import { DEAD, type MenuButton, type Pad } from './input';
import { choice, either, fill, key, named, text } from './markup';
import { REACH, TRAVEL, drawPad } from './padart';
import { FAMILIES, type PadButton, type PadPrefs } from './pads';
import { LESSONS, Teacher, type Lesson, type Outcome } from './padteach';

/** So many milliseconds a button is held, and how much of a slow frame counts */
const HOLD = 1000, FRAME = 50;
/** So many of the latest buttons are explained */
const LATEST = 3;
type Tool = 'rumble' | 'labels' | 'teach' | 'reset' | 'copy';
/** Which button does it when held. Back leaves the screen. */
const TOOLS: Record<Tool, MenuButton> = { rumble: 'confirm', labels: 'alt', teach: 'extra', reset: 'page', copy: 'details' };
type Input = PadButton | 'left' | 'right';

/** Several people hold buttons at the same time, everybody for themselves */
interface Card {
  root: HTMLElement;
  /** What the drawing and the list were made for */
  drawn: string;
  latest: Input[];
  teacher: Teacher | null;
  /** How long each button has been held. Infinity: it has done something already, or was held when the screen opened */
  held: Map<MenuButton, number>;
}
interface Host {
  layouts: Layouts;
  prefs: PadPrefs;
  sound: (k: 'move' | 'ok' | 'no') => void;
  toast: (message: string) => void;
  close: (by: Pad | null) => void;
}

const WATCHED: readonly MenuButton[] = ['back', ...Object.values(TOOLS)];
const isStickLesson = (l: Lesson) => l === 'lx' || l === 'ly' || l === 'rx' || l === 'ry';

export class PadTest {
  private readonly cards = new Map<Pad, Card>();
  private readonly list: HTMLElement;
  private readonly back: HTMLElement;
  private last = 0;

  constructor(root: HTMLElement, private readonly host: Host) {
    this.list = root.querySelector('.cards')!;
    this.back = root.querySelector('.back')!;
    root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (!b) return;
      b.blur();
      if (b === this.back) { this.host.close(null); return; }
      const found = [...this.cards].find(([, c]) => c.root.contains(b));
      if (found) this.click(found[0], found[1], b.dataset.do!);
    });
  }

  /** Call it before the screen becomes visible */
  open(): void {
    this.cards.clear();
    this.list.replaceChildren();
    this.last = performance.now();
  }
  /** Escape: ends the teaching first */
  escape(): void {
    const busy = [...this.cards.values()].filter((c) => c.teacher);
    for (const c of busy) c.teacher = null;
    if (!busy.length) this.host.close(null);
  }

  update(pads: readonly Pad[], now: number): void {
    const dt = Math.min(FRAME, now - this.last), here = pads.filter((d) => d.connected);
    this.last = now;
    for (const [d, c] of this.cards) if (!here.includes(d)) { c.root.remove(); this.cards.delete(d); }
    this.list.classList.toggle('none', !here.length);
    if (!here.length) fill(this.list, `<div class="nobody">${icon('ui', 'controller')}<b>${t.pads.none}</b><p>${t.pads.connect}</p></div>`);
    if (here.length && !this.cards.size) { this.list.replaceChildren(); delete this.list.dataset.html; }
    let leaving = 0;
    for (const d of here) {
      const c = this.cards.get(d) ?? this.add(d);
      if (c.teacher) { this.teach(d, c, c.teacher, now); continue; }
      if (this.hold(d, c, dt)) return;
      leaving = Math.max(leaving, this.progress(c, 'back'));
      this.show(d, c);
    }
    const signs = [...new Set(here.map((d) => d.sign('back')))].map(key).join(' ');
    fill(this.back, `<i></i><span>${signs ? either(t.pads.leaveHeld(signs), t.settings.back) : t.settings.back}</span>`);
    this.back.querySelector<HTMLElement>('i')!.style.transform = `scaleX(${leaving})`;
  }

  private add(d: Pad): Card {
    const root = document.createElement('section');
    const before = [...this.cards].find(([x]) => x.index > d.index)?.[1].root ?? null;
    root.className = 'pad-card';
    this.list.insertBefore(root, before);
    const c: Card = { root, drawn: '', latest: [], teacher: null, held: new Map(WATCHED.map((b) => [b, Infinity])) };
    this.cards.set(d, c);
    return c;
  }

  // ── Holding ──────────────────────────────────────────────────────

  private progress(c: Card, b: MenuButton): number {
    const ms = c.held.get(b)!;
    return ms === Infinity ? 0 : ms / HOLD;
  }
  /** True: this screen has been left */
  private hold(d: Pad, c: Card, dt: number): boolean {
    for (const b of WATCHED) {
      const before = c.held.get(b)!, ms = d.state.down.has(d.button(b)) ? before + dt : 0;
      c.held.set(b, ms >= HOLD ? Infinity : ms);
      if (ms < HOLD || before === Infinity) continue;
      if (b === 'back') { this.host.close(d); return true; }
      this.use(d, c, (Object.keys(TOOLS) as Tool[]).find((x) => TOOLS[x] === b)!);
      return false;
    }
    return false;
  }
  private use(d: Pad, c: Card, tool: Tool): void {
    const { raw } = d, { prefs, sound, toast } = this.host;
    if (!raw) return;
    const pref = prefs.of(raw.id);
    switch (tool) {
      case 'rumble':
        if (!d.canRumble) { sound('no'); toast(t.pads.noRumble); return; }
        d.rumble(1, 400);
        break;
      case 'labels': {
        const all = [undefined, ...FAMILIES];
        prefs.set(raw.id, { labels: all[(all.indexOf(pref.labels) + 1) % all.length] });
        break;
      }
      case 'teach': c.teacher = new Teacher(raw, d.profile.mapping); break;
      case 'reset':
        if (!pref.taught) { sound('no'); return; }
        prefs.set(raw.id, { taught: undefined });
        toast(t.pads.forgotten);
        break;
      case 'copy':
        // Some browsers want a click or a key for this
        if (navigator.clipboard) void navigator.clipboard.writeText(rawText(d)).then(() => toast(t.pads.copied), () => toast(t.lab.show.notCopied));
        else toast(t.lab.show.notCopied);
        break;
    }
    // Other buttons may do this now, whatever is held has done its work
    for (const b of WATCHED) c.held.set(b, Infinity);
    sound('ok');
  }
  private click(d: Pad, c: Card, what: string): void {
    switch (what) {
      case 'skip': if (c.teacher) this.learned(d, c, c.teacher, c.teacher.skip()); break;
      case 'stop': c.teacher = null; break;
      default: this.use(d, c, what as Tool);
    }
  }

  // ── Trying out ───────────────────────────────────────────────────

  private draw(d: Pad, c: Card, state: string, body: () => string): void {
    const pref = d.raw ? this.host.prefs.of(d.raw.id) : {}, drawn = `${t.locale} ${state} ${d.raw?.id} ${this.host.prefs.version} ${d.profile.model}`;
    if (c.drawn === drawn) return;
    c.drawn = drawn;
    const kind = `${t.pads.models[d.profile.model]}${pref.taught ? ` (${t.pads.taught})` : ''}`;
    c.root.innerHTML = `<header><b>${named(icon('ui', 'controller'), d.name)}</b><span>${kind}</span></header>${drawPad(d.profile, DEAD)}${body()}`;
  }

  private show(d: Pad, c: Card): void {
    const { state } = d, pref = d.raw ? this.host.prefs.of(d.raw.id) : {};
    this.draw(d, c, 'test', () => {
      const tool = (id: Tool, label: string) => `<button tabindex="-1" data-do="${id}"><i></i><span>${key(d.sign(TOOLS[id]))} ${label}</span></button>`;
      return `<div class="does"></div>
        <div class="tools">${tool('rumble', t.pads.rumble)}${tool('labels', `${t.pads.labels}: ${choice(pref.labels ? t.pads.families[pref.labels] : t.pads.auto)}`)}${tool('teach', t.pads.teach)}${pref.taught ? tool('reset', t.pads.reset) : ''}</div>
        <p class="raw"><span></span><button tabindex="-1" data-do="copy" aria-label="${t.pads.copy}"><i></i><span>${key(d.sign(TOOLS.copy))} ${icon('ui', 'copy')}</span></button></p>`;
    });
    const now: Input[] = [...state.down];
    if (Math.hypot(state.lx, state.ly) > DEAD.walk) now.push('left');
    if (Math.hypot(state.rx, state.ry) > DEAD.aim) now.push('right');
    const fresh = now.filter((k) => !c.latest.includes(k));
    if (fresh.length) {
      c.latest = [...fresh, ...c.latest].slice(0, Math.max(LATEST, fresh.length));
      c.root.scrollIntoView({ block: 'nearest' });
    }
    this.light(d, c, now);
    fill(c.root.querySelector('.does')!, c.latest.length ? c.latest.slice(0, LATEST).map((k) => `<p class="${now.includes(k) ? 'on' : ''}">${this.does(d, k)}</p>`).join('') : `<p>${t.pads.press}</p>`);
    for (const b of c.root.querySelectorAll<HTMLElement>('[data-do] > i')) b.style.transform = `scaleX(${this.progress(c, TOOLS[b.parentElement!.dataset.do as Tool])})`;
    text(c.root.querySelector('.raw span')!, rawText(d));
  }
  /** Moves and lights up the drawing */
  private light(d: Pad, c: Card, now: readonly Input[]): void {
    const { state } = d, pushed = { l: [state.lx, state.ly], r: [state.rx, state.ry] } as const;
    for (const e of c.root.querySelectorAll<SVGElement>('.pad-art [data-b]')) e.classList.toggle('on', now.includes(e.dataset.b as PadButton));
    for (const e of c.root.querySelectorAll<SVGElement>('.pad-art [data-stick]')) {
      const [x, y] = pushed[e.dataset.stick as 'l' | 'r'], far = Math.max(1, Math.hypot(x, y)), way = e.classList.contains('spot') ? REACH : TRAVEL;
      e.setAttribute('transform', `translate(${((x / far) * way).toFixed(1)} ${((y / far) * way).toFixed(1)})`);
      e.classList.toggle('on', now.includes(e.dataset.stick === 'l' ? 'left' : 'right'));
    }
    for (const e of c.root.querySelectorAll<SVGElement>('.pad-art [data-fill]')) e.style.transform = `scaleX(${e.dataset.fill === 'LT' ? state.lt : state.rt})`;
  }

  /** What the game does with it: in menus, then while playing */
  private does(d: Pad, k: Input): string {
    const line = (label: string, all: readonly string[]) => `${label} ${all.filter(Boolean).join(' / ') || t.pads.nothing}`;
    switch (k) {
      case 'left': return line(`<b>${t.keys.leftStick}</b>`, [t.pads.menu.move, t.keys.move]);
      case 'right': return line(`<b>${t.keys.rightStick}</b>`, [t.hints.scroll, t.keys.aim]);
      case 'Up': case 'Down': case 'Left': case 'Right': return line(key(d.cap(k)), [t.pads.menu.move, t.keys.move]);
    }
    const inMenu = (Object.keys(t.pads.menu) as (keyof typeof t.pads.menu)[]).find((b) => b !== 'move' && d.button(b) === k);
    const actions = Object.entries(this.host.layouts.pad).filter(([, keys]) => keys.includes(k)).map(([a]) => t.actions[a as keyof typeof t.actions]);
    return line(key(d.cap(k)), [inMenu ? t.pads.menu[inMenu] : '', ...actions, ...(k === 'Start' ? [t.menu.pause] : [])]);
  }

  // ── Teaching ─────────────────────────────────────────────────────

  private teach(d: Pad, c: Card, teacher: Teacher, now: number): void {
    const { raw } = d, outcome = raw && teacher.feed(raw, now);
    if (outcome) { this.learned(d, c, teacher, outcome); if (!c.teacher) return; }
    const lesson = teacher.lesson!, first = teacher.step === 0;
    this.draw(d, c, 'teach', () => `<div class="lesson"><small></small><b></b><p></p></div>
      <div class="tools"><button tabindex="-1" data-do="skip"><span>${t.pads.skip}</span></button><button tabindex="-1" data-do="stop"><i></i><span>${t.pads.stop}</span></button></div>`);
    text(c.root.querySelector('.lesson small')!, t.pads.step(teacher.step + 1, LESSONS.length));
    text(c.root.querySelector('.lesson b')!, t.pads.lessons[lesson]);
    text(c.root.querySelector('.lesson p')!, first ? t.pads.firstLesson : t.pads.skipHint);
    c.root.querySelector<HTMLElement>('[data-do=stop] i')!.style.transform = `scaleX(${teacher.givingUp(now)})`;
    for (const e of c.root.querySelectorAll<SVGElement>('.pad-art [data-b]')) e.classList.toggle('ask', e.dataset.b === lesson);
    for (const e of c.root.querySelectorAll<SVGElement>('.pad-art [data-stick]')) {
      const asked = isStickLesson(lesson) && lesson.startsWith(e.dataset.stick!);
      e.classList.toggle('ask', asked);
      e.setAttribute('transform', asked ? (lesson.endsWith('x') ? `translate(${TRAVEL} 0)` : `translate(0 ${TRAVEL})`) : '');
    }
  }
  private learned(d: Pad, c: Card, teacher: Teacher, outcome: Outcome): void {
    const { sound, toast, prefs } = this.host;
    switch (outcome) {
      case 'took': case 'skipped': sound('move'); return;
      case 'used': sound('no'); toast(t.pads.used); return;
      case 'done': {
        const taught = teacher.mapping;
        if (taught && d.raw) { prefs.set(d.raw.id, { taught }); toast(t.pads.learned); }
      }
    }
    c.teacher = null;
    c.latest = [];
    for (const b of WATCHED) c.held.set(b, Infinity);
    sound('ok');
  }
}

/** For whoever helps: what the browser reports, untouched */
function rawText(d: Pad): string {
  const { raw } = d;
  if (!raw) return '';
  const pressed = raw.buttons.flatMap((b, i) => (b.pressed || b.value > 0.05 ? [b.value > 0 && b.value < 1 ? `${i} (${b.value.toFixed(2)})` : String(i)] : []));
  return t.pads.raw(raw.id, raw.mapping || t.pads.noMapping, raw.buttons.length, raw.axes.map((v) => v.toFixed(2)).join(' '), pressed.join(', ') || t.pads.nothing);
}
