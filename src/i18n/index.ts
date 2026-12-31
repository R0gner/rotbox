import { de } from './de';
import { en, type Messages } from './en';

/** To add a language: copy en.ts, translate it and register it here. TypeScript reports missing texts. */
export const LANGUAGES = { en, de } satisfies Record<string, Messages>;
export type Lang = keyof typeof LANGUAGES;

const STORAGE = 'rotbox.lang';
const known = (l: string | null | undefined): l is Lang => !!l && l in LANGUAGES;

function detect(): Lang {
  const wanted = new URLSearchParams(location.search).get('lang') ?? localStorage.getItem(STORAGE);
  if (known(wanted)) return wanted;
  for (const l of navigator.languages ?? []) {
    const short = l.slice(0, 2).toLowerCase();
    if (known(short)) return short;
  }
  return 'en';
}

let lang: Lang = detect();

/** Texts of the current language */
export let t: Messages = LANGUAGES[lang];

export const currentLang = (): Lang => lang;

export function setLang(next: Lang): void {
  lang = next;
  t = LANGUAGES[next];
  localStorage.setItem(STORAGE, next);
  applyStatic();
}
/** The language that several people at one screen have agreed on. Nothing is remembered for the next time. English if the game does not have it. */
export function speak(wanted: string): void {
  const short = wanted.slice(0, 2).toLowerCase();
  lang = known(short) ? short : 'en';
  t = LANGUAGES[lang];
}

/** Something in another language than the one that is spoken, for the gallery */
export function saidIn<T>(other: Lang, make: () => T): T {
  const before = t;
  t = LANGUAGES[other];
  try { return make(); } finally { t = before; }
}

export function nextLang(): void {
  const all = Object.keys(LANGUAGES) as Lang[];
  setLang(all[(all.indexOf(lang) + 1) % all.length]!);
}

/** Fills all elements with data-t="path.to.text" in index.html. */
export function applyStatic(): void {
  document.documentElement.lang = lang;
  for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) {
    const text = e.dataset.t!.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], t);
    if (typeof text === 'string') e.textContent = text;
  }
}
