import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYER_CSS, readable } from '../../src/colors';

const ROOT = join(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const basics = read('src/look/basics.css');
const value = (name: string): string => new RegExp(`--${name}: (#[\\da-f]{6})`).exec(basics)![1]!;

const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const light = (c: string) => [1, 3, 5].map((i) => channel(parseInt(c.slice(i, i + 2), 16) / 255)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

describe('The basics of the look', () => {
  it('can be read: 4.5 to 1 for every text on every ground it stands on', () => {
    const grounds = ['ground', 'surface', 'raised', 'well', 'ink', 'better-row', 'worse-row'];
    const on: Record<string, readonly string[]> = {
      text: [...grounds, 'button'], quiet: grounds, coin: [...grounds, 'button'], better: grounds, worse: grounds,
    };
    const bad = Object.entries(on).flatMap(([text, all]) => all.map((ground) => ({ text, ground, is: contrast(value(text), value(ground)) }))).filter(({ is }) => is < 4.5);
    expect(bad).toEqual([]);
    for (const fill of ['better-fill', 'cap', 'heal']) expect(contrast(value('ink'), value(fill)), fill).toBeGreaterThan(4.5);
    expect(contrast(value('life'), value('life-gone')), 'health').toBeGreaterThan(3);
  });

  it('writes on the colour of every player, also on those of the lobby', () => {
    for (const c of [...PLAYER_CSS, ...['#1d4ed8', '#b91c1c', '#15803d', '#a16207', '#7e22ce', '#000080'].map(readable)]) {
      expect(contrast(value('ink'), c), c).toBeGreaterThan(4.5);
      expect(contrast(c, value('surface')), c).toBeGreaterThan(3);
    }
  });

  it('has every letter of the texts in its fonts', () => {
    const list = /letters='([^']+)'/.exec(read('tools/fonts/subset.sh'))![1]!.split(',').map((r) => r.slice(2).split('-').map((n) => parseInt(n, 16)));
    const files = readdirSync(join(ROOT, 'src/i18n'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    const used = new Set(files.flatMap((f) => [...read(`src/i18n/${f}`)]));
    used.delete('\n');
    expect([...used].filter((c) => !list.some(([from, to = from]) => c.codePointAt(0)! >= from! && c.codePointAt(0)! <= to!)), 'Add them in tools/fonts/subset.sh').toEqual([]);
  });

  it('is the only place with values: nothing else in src/look has a colour of its own', () => {
    const own = readdirSync(join(ROOT, 'src/look')).filter((f) => f.endsWith('.css') && f !== 'basics.css');
    expect(own.flatMap((f) => [...read(`src/look/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/#[\da-f]{3,8}\b(?![^{]*\{)|rgba?\([^)]*\)|font-size: ?\d+px/g)].map((m) => `${f}: ${m[0]}`))).toEqual([]);
  });
});
