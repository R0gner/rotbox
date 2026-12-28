import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lang } from '../../src/i18n';
import { SIGNS, THINGS, icon, type IconKind } from '../../src/icons';
import { ABILITIES, CHARACTERS, ENEMIES, FEEDS, ITEMS, PASSIVES, WEAPONS, ZOMBIES, type WeaponId } from '../../src/sim/content';
import { formsAt } from '../../src/sim/forms';

const ROOT = join(import.meta.dirname, '../..');
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).map((f) => join(dir, f));
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const CODE = [...['src', 'server', 'public'].flatMap(files), 'index.html'].filter((f) => /\.(ts|css|html|svg)$/.test(f));

/** Emojis, and characters that are used as pictures: arrows, technical and geometric shapes, dingbats, icon fonts, parts of emojis */
const PICTOGRAPH = /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u2190-\u21ff\u2300-\u23ff\u2460-\u24ff\u2580-\u27bf\u27f0-\u27ff\u2900-\u297f\u2b00-\u2bff\u20e3\ufe0f\ue000-\uf8ff]/gu;
/** Typography. Signs like × ± − · … ∞ and the lines of comments are not in the ranges above. */
const ALLOWED = new Set([
  '\u2192', // between two values: 12 → 16
]);
/** The same characters in disguise: \u25b6 and \u{1f525} in scripts, \25b6 in styles, &#9654; and &rarr; in HTML */
const written = (s: string) => s
  .replace(/\\u\{([\da-f]+)\}|\\u([\da-f]{4})|&#x([\da-f]+);/gi, (_, a?: string, b?: string, c?: string) => String.fromCodePoint(parseInt((a ?? b ?? c)!, 16)))
  .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
const inStyle = (s: string) => s.replace(/\\([\da-f]{4,6})\s?/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
const pictographs = (file: string, text: string) => [...written(file.endsWith('.css') ? inStyle(text) : text).matchAll(PICTOGRAPH)].map((m) => m[0]).filter((c) => !ALLOWED.has(c));

const ids: Record<IconKind, readonly string[]> = {
  character: Object.keys(CHARACTERS), weapon: Object.keys(WEAPONS), ability: Object.keys(ABILITIES), passive: Object.keys(PASSIVES), item: Object.keys(ITEMS),
  enemy: ENEMIES, ammo: Object.keys(FEEDS), thing: THINGS, ui: SIGNS, flag: Object.keys({ en: 0, de: 0 } satisfies Record<Lang, 0>),
};
const wanted = Object.entries(ids).flatMap(([kind, all]) => all.map((id) => `${kind}-${id}.svg`)).sort();
const all = readdirSync(join(ROOT, 'src/icons')).sort();
/** Pictures of higher levels, <kind>-<id>-<level>.svg. Whether each level has one is checked in levels.test.ts. */
const ofLevel = (f: string) => /^(weapon|ability)-\w+-[2-5]\.svg$/.test(f) && wanted.includes(f.replace(/-\d\.svg$/, '.svg'));
/** And of second forms, <kind>-<id>-<level>b.svg, only where there is one */
const ofForm = (f: string) => { const [, id, level] = /^weapon-(\w+)-([23])b\.svg$/.exec(f) ?? []; return !!id && id in WEAPONS && formsAt(id as WeaponId, Number(level)).length > 1; };
const there = all.filter((f) => !ofLevel(f) && !ofForm(f));

describe('Pictures in the interface', () => {
  it('are never emojis or symbol characters', () => {
    const found = CODE.flatMap((file) => read(file).split('\n').flatMap((line, i) => {
      const bad = pictographs(file, line);
      return bad.length ? [`${file}:${i + 1}: ${bad.join(' ')}`] : [];
    }));
    expect(found, 'Emojis and symbol characters are forbidden. Use icon() from src/icons.ts. If a picture is missing, draw it with tools/icons, see docs/icon-style.md').toEqual([]);
  });

  it('are found by this test in every disguise', () => {
    for (const s of ['\u{1fa99}', '\u25c0', '\u2714', '\u2764\ufe0f', '1\u20e3', '\ue001', '\u{1f1e9}\u{1f1ea}', String.raw`\u25b6`, String.raw`\u{1f525}`, '&#9654;', '&#x25b6;']) expect(pictographs('a.ts', s), s).not.toEqual([]);
    expect(pictographs('a.css', String.raw`content: '\25b6'`)).not.toEqual([]);
    expect(pictographs('a.ts', '12 → 16, 3 × 4, ±1, −5 · 20 % … ∞ „Ä“ ── 90°')).toEqual([]);
  });

  it('exist for everything in the game, and none is left over', () => {
    const missing = wanted.filter((f) => !there.includes(f)), unused = there.filter((f) => !wanted.includes(f));
    expect(missing, 'Draw these with tools/icons, see docs/icon-style.md').toEqual([]);
    expect(unused, 'Nothing in content.ts or icons.ts has this name. Delete the file and its drawing in tools/icons').toEqual([]);
    expect(ENEMIES).toHaveLength(ZOMBIES.length);
    const code = CODE.filter((f) => f.endsWith('.ts') && f !== join('src', 'icons.ts')).map(read).join('\n');
    // Either icon('ui', ...) or one of the tables of signs
    const used = [...code.matchAll(/'ui', [^)]*|(?:KEY|PURPOSE|STAT|OMEN)_SIGNS[^;]*/g)].join('\n');
    expect(SIGNS.filter((id) => !used.includes(`'${id}'`)), 'These signs are not used anywhere').toEqual([]);
  });

  it('are plain drawings: only paths, no text, nothing from elsewhere', () => {
    for (const file of all) {
      const svg = read(join('src/icons', file)).trim(), sign = file.startsWith('ui-');
      expect(svg, file).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" [^>]*>(<path [^<>]*\/>)+<\/svg>$/);
      expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', ''), file).not.toMatch(/https?:|url\(|href|style=|class=|\sid=|\son\w+=|data:/);
      expect(svg, file).toContain(sign ? 'viewBox="0 0 24 24"' : 'viewBox="0 0 128 128"');
      const colours = [...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
      if (sign) expect(colours.filter((c) => c !== 'currentColor' && c !== 'none'), file).toEqual([]);
      expect(svg.length, file).toBeLessThan(10_000);
    }
  });

  it('come as HTML that does not get in the way', () => {
    for (const kind of Object.keys(ids) as IconKind[]) for (const id of ids[kind]) {
      const html = icon(kind, id as never);
      if (kind === 'ui') { expect(html).toMatch(/^<svg class="icon sign" aria-hidden="true" .*<\/svg>$/); continue; }
      expect(html).toContain(`${kind}-${id}`);
      expect(html).toContain('alt="" draggable="false"');
    }
    expect(() => icon('item', 'nothing' as never)).toThrow(/item-nothing\.svg is missing.*icon-style/);
  });
});
