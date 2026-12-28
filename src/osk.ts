/** The keyboard on the screen for whoever holds a controller. Everybody has one of their own, so four people can type at once. */
import { Focus, direction } from './focus';
import { t } from './i18n';
import { icon } from './icons';
import type { MenuButton, MenuInput } from './input';
import { escape, key } from './markup';

/** Capitals: never, for the next letter, until switched off */
type Shift = 'off' | 'once' | 'lock';
const NEXT_SHIFT: Record<Shift, Shift> = { off: 'once', once: 'lock', lock: 'off' };
/** The same on every keyboard. Letters depend on the language, see osk.letters. */
const SIGNS = ['1234567890', '-_.,!?\'"&+', '#*=/%@:;()'] as const;

/** There is no capital that people would expect for the sharp s */
const capital = (c: string) => (c === 'ß' ? c : c.toUpperCase());

/** What is being typed, without any picture of it. The cursor is always at the end. */
export class Draft {
  shift: Shift;
  signs = false;
  constructor(public text: string, private readonly max: number) { this.shift = text ? 'off' : 'once'; }

  /** The rows of keys as they are right now */
  rows(letters: readonly string[]): string[][] {
    return (this.signs ? SIGNS : letters).map((row) => [...row].map((c) => (this.signs || this.shift === 'off' ? c : capital(c))));
  }
  /** False if it is full */
  add(c: string): boolean {
    if ([...this.text].length >= this.max) return false;
    this.text += c;
    if (this.shift === 'once' && c !== ' ') this.shift = 'off';
    return true;
  }
  /** False if there is nothing to delete */
  erase(): boolean {
    if (!this.text) return false;
    this.text = [...this.text].slice(0, -1).join('');
    if (!this.text && this.shift === 'off') this.shift = 'once';
    return true;
  }
  /** On the page with the signs it leads back to the letters */
  turnShift(): void {
    if (this.signs) { this.signs = false; return; }
    this.shift = NEXT_SHIFT[this.shift];
  }
  turnPage(): void { this.signs = !this.signs; }
}

/** sign: what is printed on a button of the controller. preview: shows the text above the keys, where the field itself is too small */
export interface Typing {
  text: string;
  max: number;
  sign: (b: MenuButton) => string;
  preview?: boolean;
  change: (text: string) => void;
  /** The finished text, null when the old one is to come back */
  done: (text: string | null) => void;
  sound: (k: 'move' | 'ok' | 'no') => void;
}

type Act = 'shift' | 'page' | 'space' | 'erase' | 'done' | 'cancel';

export class Osk {
  readonly root = document.createElement('div');
  private readonly draft: Draft;
  private readonly focus = new Focus(() => [...this.root.querySelectorAll<HTMLElement>('button')], { wrap: true });
  private readonly acts: Record<Act, () => void> = {
    shift: () => { this.draft.turnShift(); this.build(); this.options.sound('move'); },
    page: () => { this.draft.turnPage(); this.build(); this.options.sound('move'); },
    space: () => this.write(this.draft.add(' ')),
    erase: () => this.write(this.draft.erase()),
    done: () => this.options.done(this.draft.text),
    cancel: () => this.options.done(null),
  };

  constructor(private readonly options: Typing) {
    this.draft = new Draft(options.text, options.max);
    this.root.className = 'osk';
    this.root.addEventListener('mousedown', (e) => e.preventDefault()); // whoever types with real keys keeps the field
    this.root.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('button');
      if (b) this.press(b);
    });
    this.build();
  }

  get text(): string { return this.draft.text; }

  /** Somebody has typed with real keys */
  follow(text: string): void {
    this.draft.text = text;
    this.build();
  }

  private write(ok: boolean): void {
    this.options.sound(ok ? 'move' : 'no');
    if (!ok) return;
    this.options.change(this.draft.text);
    this.build();
  }

  private press(b: HTMLElement): void {
    const { act, c } = b.dataset;
    if (act) this.acts[act as Act](); else this.write(this.draft.add(c!));
  }

  private build(): void {
    const { shift, signs, text } = this.draft, { sign } = this.options, full = text !== '';
    const act = (id: Act, b: MenuButton | null, face: string, name: string, on = false) => `<button tabindex="-1" data-act="${id}" class="${on ? 'on' : ''}" aria-label="${name}">${b ? key(sign(b)) : ''}<span>${face}</span></button>`;
    // The place of a key names it, not its letter: the selection stays there when capitals or signs appear
    const rows = this.draft.rows(t.osk.letters).map((row, y) => `<div>${row.map((c, x) => `<button tabindex="-1" data-n="${y}.${x}" data-c="${escape(c)}">${escape(c)}</button>`).join('')}</div>`);
    const html = `${this.options.preview ? '<output></output>' : ''}${rows.join('')}<div class="acts">${act('shift', 'prev', icon('ui', 'shift'), t.osk.shift, !signs && shift !== 'off')}${act('page', 'next', signs ? 'abc' : '123', t.osk.signs, signs)}${
      act('space', 'extra', icon('ui', 'space'), t.osk.space)}${act('erase', full ? 'back' : null, icon('ui', 'erase'), t.osk.erase)}${act('done', 'start', icon('ui', 'check'), t.osk.done)}${act('cancel', full ? null : 'back', icon('ui', 'cross'), t.osk.cancel)}</div>`;
    if (html !== this.html) {
      const at = this.focus.current?.dataset;
      this.html = html;
      this.root.innerHTML = html;
      const again = at && (at.act ? `[data-act="${at.act}"]` : `[data-n="${at.n}"]`);
      this.focus.set(this.root.querySelector<HTMLElement>(again ?? '[data-n="1.0"]'));
    }
    this.preview();
  }
  private html = '';

  private preview(): void {
    const out = this.root.querySelector('output');
    if (!out) return;
    out.textContent = this.draft.text;
    out.scrollLeft = out.scrollWidth;
  }

  /** Call it with everything its owner presses */
  input(m: MenuInput): void {
    const dir = direction(m);
    if (dir && this.focus.move(dir)) this.options.sound('move');
    // Going back takes away the last letter first
    const short: [boolean, Act][] = [[m.back, this.draft.text ? 'erase' : 'cancel'], [m.start, 'done'], [m.extra, 'space'], [m.prev, 'shift'], [m.next, 'page']];
    const hit = short.find(([on]) => on);
    if (hit) { this.acts[hit[1]](); return; }
    if (m.confirm && this.focus.current) this.press(this.focus.current);
  }
}
