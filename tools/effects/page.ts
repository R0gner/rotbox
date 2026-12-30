/** The page in which build.mjs draws the effects and compares the files with them. The game never loads it. */
import { GAP, LEAD, alwaysHeard, nameOf } from '../../src/effectfiles';
import { printOf, seeded } from '../../src/effectprint';
import { noiseOf, stepsOf } from '../../src/synth';
import { EFFECTS, RATE, draw, gainOf, loudness, variantsOf, type Effect } from '../../src/voices';

/** What is drawn: the variants one after the other, each as loud as fits, with silence around them */
interface Drawn { ends: number[]; d: Float32Array<ArrayBuffer>; takes: { at: number; length: number; db: number; peak: number }[] }
/** How a variant stands in index.json */
type Kept = [length: number, db: number, peak: number];
const drawn = new Map<string, Drawn>();
/** The highest peak in a file. The codec adds a little to it, and that must not be cut off. */
const PEAK = 0.7;
/** Another rate to decode with. In samples: how much of the beginning is compared, and by how many it may be off at most */
const SLOW = 44_100, FIRST = RATE / 5, MOST = 480;

const pack = (d: ArrayBufferView): string => {
  const bytes = new Uint8Array(d.buffer, d.byteOffset, d.byteLength), parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 32768) parts.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  return btoa(parts.join(''));
};
const unpack = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const byName = new Map<string, Effect>(EFFECTS.map((e) => [nameOf(e)!, e]));
const db = (v: number): number => 20 * Math.log10(Math.max(1e-9, v));

/**
 * Draws all variants of an effect. Chance is held still, so the same code draws the same again, apart from the last bit of
 * some samples. Where nobody hears anything any more can move by that, so a comparison takes the lengths of the file.
 */
async function paint(name: string, kept: Kept[] | null): Promise<string> {
  const e = byName.get(name)!, all: { d: Float32Array; db: number; peak: number }[] = [], ends: number[] = [];
  for (let i = 0; i < variantsOf(e); i++) {
    const c = new OfflineAudioContext(1, Math.ceil(e.len * RATE), RATE);
    // Whatever was drawn before, the noise is the same
    if (i === 0) { seeded(1, () => noiseOf(RATE)); seeded(1, () => stepsOf(RATE)); }
    seeded(1000 + i, () => draw(c, e, i));
    const d = (await c.startRendering()).getChannelData(0), m = loudness(d, RATE), up = m.peak ? PEAK / m.peak : 1;
    ends.push(m.end);
    all.push({ d: d.subarray(0, kept?.[i]?.[0] ?? Math.max(1, m.end)).map((v) => v * up), db: m.db + db(up), peak: m.peak * up });
  }
  const d = new Float32Array(LEAD + all.reduce((n, t) => n + t.d.length + GAP, 0)), takes: Drawn['takes'] = [];
  let at = LEAD;
  for (const t of all) {
    d.set(t.d, at);
    takes.push({ at, length: t.d.length, db: t.db, peak: t.peak });
    at += t.d.length + GAP;
  }
  drawn.set(name, { d, takes, ends });
  return pack(d);
}

/** By how many samples b is late, the best match of up to `most` in both directions */
function lag(a: Float32Array, b: Float32Array, most: number): number {
  let best = -Infinity, found = 0;
  for (let k = -most; k <= most; k++) {
    let sum = 0, x = 0, y = 0;
    for (let i = Math.max(0, -k); i < Math.min(a.length, b.length - k); i++) { const v = a[i]!, w = b[i + k]!; sum += v * w; x += v * v; y += w * w; }
    // As a share of what there is, otherwise a sound that swells seems to come late
    const alike = sum / Math.sqrt(x * y || 1);
    if (alike > best) { best = alike; found = k; }
  }
  return found;
}
/** The first sample that is louder than a share of the peak */
const onset = (d: Float32Array, share: number): number => {
  const peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return d.findIndex((v) => Math.abs(v) > peak * share);
};

/** Decodes the file like the game does and compares every variant with what was drawn. kept: what is known about it already */
async function compare(name: string, file: string, kept: Kept[] | null) {
  const { d, takes, ends } = drawn.get(name)!, e = byName.get(name)!, results = [];
  drawn.delete(name);
  const all = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(unpack(file).buffer)).getChannelData(0);
  // Many devices run at this rate, there the browser converts it
  const slow = (await new OfflineAudioContext(1, 1, SLOW).decodeAudioData(unpack(file).buffer)).getChannelData(0), k = SLOW / RATE;
  for (const [i, t] of takes.entries()) {
    const a = d.subarray(t.at, t.at + t.length), b = all.subarray(t.at, t.at + t.length), m = loudness(b, RATE), first = Math.min(a.length, FIRST);
    // Whatever the codec has made louder or quieter is taken back by the gain, and the limit for tiny clicks stays that of the original
    const take: Kept = kept?.[i] ?? [t.length, Number(m.db.toFixed(2)), Number((t.peak * 10 ** ((m.db - t.db) / 20)).toFixed(4))];
    const from = Math.round(t.at * k), low = Float32Array.from({ length: Math.floor(first * k) }, (_, n) => a[Math.round(n / k)] ?? 0);
    // One that swells has no sharp beginning: it counts from a little below to a little above
    const loud = onset(b, 0.1), early = onset(a, 0.07) - loud, late = loud - onset(a, 0.14);
    results.push({
      take, other: take[0] - ends[i]!, missing: Math.max(0, t.at + t.length - all.length),
      late: (lag(a.subarray(0, first), all.subarray(t.at, t.at + first + MOST), MOST) / RATE) * 1000,
      late44: (lag(low, slow.subarray(from, from + low.length + MOST), MOST) / SLOW) * 1000,
      onset: (Math.max(0, early, late) / RATE) * 1000,
      heard: db(gainOf(e, { db: take[1], peak: take[2] })) + m.db - db(gainOf(e, t)) - t.db, peak: m.peak,
    });
  }
  return results;
}

Object.assign(window, { effects: {
  list: () => { const always = new Set(alwaysHeard()); return [...byName].map(([name, e]) => ({ name, print: printOf(e), always: always.has(e) })); },
  paint, compare,
} });
