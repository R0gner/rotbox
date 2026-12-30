/**
 * The fingerprint of an effect: what its code draws, call by call, with chance held still. It says whether the file of an
 * effect still belongs to its code, without a browser and without computing any sound. Loudness, room and gate are not
 * part of it: they only matter while it is played, so they can be changed without making a file again.
 */
import { noiseOf, stepsOf } from './synth';
import { draw, variantsOf, type Effect } from './voices';

/** Like Math.random(), but the same row of numbers every time (mulberry32) */
export function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
/** Runs it while chance is held still */
export function seeded<T>(seed: number, run: () => T): T {
  const { random } = Math;
  Math.random = dice(seed);
  try { return run(); } finally { Math.random = random; }
}

/** 53 bits of a text or of numbers, one after the other (cyrb53) */
class Digest {
  private a = 0xdeadbeef; private b = 0x41c6ce57;
  add(text: string): void {
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      this.a = Math.imul(this.a ^ c, 2654435761); this.b = Math.imul(this.b ^ c, 1597334677);
    }
  }
  get text(): string {
    const { a, b } = this, x = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909), y = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (2 ** 32 * (2097151 & y) + (x >>> 0)).toString(16).padStart(14, '0');
  }
}

/** The last digits of a sine may differ between two versions of a browser, nobody hears those */
const round = (v: number): string => String(Number(v.toPrecision(6)));
const known = new WeakMap<object, string>();
/** The noise and the curves of the saturation: as long as they are, they are only read once */
function content(data: Float32Array): string {
  const d = new Digest();
  for (const v of data) d.add(`${round(v)} `);
  return d.text;
}
function said(v: unknown): string {
  if (typeof v === 'number') return round(v);
  if (typeof v !== 'object' || !v) return String(v);
  if ('mark' in v) return String(v.mark);
  const data = 'getChannelData' in v ? (v as AudioBuffer).getChannelData(0) : (v as Float32Array);
  return known.get(v) ?? known.set(v, content(data)).get(v)!;
}

/** So low that no effect is ever rendered with it: the noise that is made here is never heard */
const RATE = 8000, SEED = 1;
const METHODS: ReadonlySet<unknown> = new Set(['connect', 'disconnect', 'start', 'stop']);

/** A context that makes no sound and passes on whatever is asked of it. Knows nothing about single kinds of nodes, so a new one needs no work here. */
function listener(say: (what: string) => void): BaseAudioContext {
  let count = 0;
  const call = (mark: string, name: string) => (...args: unknown[]): unknown => { say(`${mark}.${name}(${args.map(said).join()})`); return args[0]; };
  const setter = (mark: string) => (_: object, key: string | symbol, v: unknown): boolean => { say(`${mark}.${String(key)}=${said(v)}`); return true; };
  const param = (mark: string): object => new Proxy<{ mark: string }>({ mark }, { get: (o, key) => (key === 'mark' ? o.mark : call(mark, String(key))), set: setter(mark), has: (_, key) => key === 'mark' });
  const node = (mark: string): object => new Proxy<{ mark: string }>({ mark }, {
    get: (o, key) => { if (key === 'mark') return o.mark; return METHODS.has(key) ? call(mark, String(key)) : param(`${mark}.${String(key)}`); },
    set: setter(mark), has: (_, key) => key === 'mark',
  });
  return new Proxy({}, {
    get(_, key) {
      if (key === 'sampleRate') return RATE;
      if (key === 'destination') return node('out');
      return () => { const mark = `${String(key).replace('create', '')}${count++}`; say(mark); return node(mark); };
    },
  }) as BaseAudioContext;
}

export function printOf(e: Effect): string {
  const d = new Digest(), c = listener((what) => { d.add(what); d.add('\n'); });
  d.add(`${round(e.len)} ${variantsOf(e)}\n`);
  // Made before anything else, otherwise the first effect of all would get other numbers than the rest
  seeded(SEED, () => noiseOf(RATE));
  seeded(SEED, () => stepsOf(RATE));
  seeded(SEED, () => { for (let i = 0; i < variantsOf(e); i++) draw(c, e, i); });
  return d.text;
}
