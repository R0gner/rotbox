import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARACTERS } from '../../src/sim/content';
import { TICK } from '../../src/sim/sim';
import { FIGHTS, Fight } from '../../src/soundlabfight';
// @ts-expect-error a plain script, node runs it as it is
import { FOLDER, pack, readIndex } from '../../tools/effects/packs.mjs';

const RATE = 48_000;
class FakeBuffer {
  readonly data: Float32Array; readonly length: number; readonly sampleRate: number; readonly duration: number;
  constructor({ length, sampleRate }: { length: number; sampleRate: number }) { this.data = new Float32Array(length); this.length = length; this.sampleRate = sampleRate; this.duration = length / sampleRate; }
  getChannelData(): Float32Array { return this.data; }
  copyToChannel(d: Float32Array): void { this.data.set(d); }
}
vi.mock('../../src/render/renderer', () => ({ PLAYER_CSS: [], rand: () => 0 }));
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
vi.stubGlobal('AudioBuffer', FakeBuffer);

type Effect = import('../../src/voices').Effect;
let files: typeof import('../../src/effectfiles'), voices: typeof import('../../src/voices'), sounds: typeof import('../../src/sounds'), lab: typeof import('../../src/soundlablist'), printOf: typeof import('../../src/effectprint').printOf;
beforeAll(async () => {
  [files, voices, sounds, lab, { printOf }] = await Promise.all([import('../../src/effectfiles'), import('../../src/voices'), import('../../src/sounds'), import('../../src/soundlablist'), import('../../src/effectprint')]);
});
const NONE = join(import.meta.dirname, 'there-are-none');
const packOf = (which: number, recorded = NONE, prints = false) => { const b = pack(which, prints, recorded) as Buffer; return files.open(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); };
const HOW = 'Run `npm run effects`, it makes the files of these again';

describe('Every effect and its file', () => {
  const index = readIndex() as Record<string, { print: string; file: string; always: boolean; takes: [number, number, number][] }>;

  it('has a name of its own', () => {
    const names = voices.EFFECTS.map(files.nameOf);
    expect(voices.EFFECTS.filter((_, i) => !names[i]).map((e) => String(e.paint).slice(0, 120)), 'not in the sound lab').toEqual([]);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z]+\/[\w-]+$/);
  });

  it('belong together: nothing has changed, is new or is gone', () => {
    const name = (e: Effect) => files.nameOf(e)!, always = new Set(files.alwaysHeard());
    expect(voices.EFFECTS.filter((e) => index[name(e)]?.print !== printOf(e)).map(name), `Changed or new. ${HOW}`).toEqual([]);
    const known = new Set(voices.EFFECTS.map(name));
    expect(Object.keys(index).filter((n) => !known.has(n)), `Gone. ${HOW}`).toEqual([]);
    for (const e of voices.EFFECTS) {
      const { takes, always: every } = index[name(e)]!;
      expect(takes.length, `${name(e)}. ${HOW}`).toBe(voices.variantsOf(e));
      expect(every, `${name(e)}. ${HOW}`).toBe(always.has(e));
      for (const [length, , peak] of takes) { expect(length, name(e)).toBeGreaterThan(0); expect(length / RATE, name(e)).toBeLessThanOrEqual(e.len + 0.001); expect(peak, name(e)).toBeLessThan(1); }
    }
  });

  it('the file on the disk is the one that was made for it', () => {
    const there = readdirSync(FOLDER as string, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ogg')).map((f) => f.slice(0, -4).replaceAll('\\', '/')).sort();
    expect(there, HOW).toEqual(Object.keys(index).sort());
    const wrong = there.filter((n) => createHash('sha256').update(readFileSync(join(FOLDER as string, `${n}.ogg`))).digest('hex').slice(0, 12) !== index[n]!.file);
    expect(wrong, HOW).toEqual([]);
  });

  it('the packs have each of them once, in its place', () => {
    const all = [0, 1, 2].flatMap((i) => [...packOf(i)]);
    expect(all.map(([n]) => n).sort()).toEqual(Object.keys(index).sort());
    for (const [n, { data }] of all) expect(createHash('sha256').update(data).digest('hex').slice(0, 12), n).toBe(index[n]!.file);
  });
});

describe('Recorded sounds, which are only there when a version is published', () => {
  const folder = mkdtempSync(join(tmpdir(), 'rotbox-recorded-')), sha = (d: string | Uint8Array) => createHash('sha256').update(d).digest('hex').slice(0, 12);
  const list = (all: object) => writeFileSync(join(folder, 'index.json'), JSON.stringify(all)), NAME = 'weapon/shot-shotgun', data = 'recorded', takes = [[4800, -12, 0.7], [4900, -12.5, 0.7]];
  beforeAll(() => { mkdirSync(join(folder, 'weapon')); writeFileSync(join(folder, `${NAME}.ogg`), data); });
  afterAll(() => rmSync(folder, { recursive: true }));

  it('take the place of the drawn ones, and all others stay as they are', () => {
    list({ [NAME]: { file: sha(data), takes } });
    for (const which of [0, 1, 2]) {
      const without = packOf(which), all = packOf(which, folder);
      expect([...all.keys()]).toEqual([...without.keys()]);
      for (const [n, one] of all) {
        if (n !== NAME) { expect(sha(one.data), n).toBe(sha(without.get(n)!.data)); expect(one.takes, n).toEqual(without.get(n)!.takes); continue; }
        expect(sha(one.data)).toBe(sha(data));
        expect(one.takes.map((t) => [Math.round(t.length * RATE), t.db, t.peak])).toEqual(takes);
      }
    }
    // While developing as well: a fingerprint would say that it does not belong to its code
    const dev = packOf(1, folder, true);
    expect([dev.get(NAME)!.print, typeof dev.get('weapon/shot-rifle')!.print]).toEqual([undefined, 'string']);
  });
  it('one that cannot be decoded is drawn instead', async () => {
    list({ [NAME]: { file: sha(data), takes } });
    let n = 0;
    const shelf = new files.EffectFiles(async () => { const b = pack(n++, false, folder) as Buffer; return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; }, async () => {});
    await shelf.load(() => true, () => {});
    const shot = sounds.WEAPON_SOUNDS.shotgun!.shot!;
    expect(shelf.of(shot)).not.toBeNull();
    // What voices.ts says when decoding fails. Without a file it draws, see "without files" below.
    shelf.bad(shot);
    expect(shelf.of(shot)).toBeNull();
  });
  it('are refused if something is wrong with them, instead of being left out quietly', () => {
    list({ [NAME]: { file: sha('another'), takes } });
    expect(() => packOf(1, folder)).toThrow('not the one of the list');
    list({ 'weapon/shot-nothing': { file: sha(data), takes } });
    expect(() => packOf(1, folder)).toThrow('no such effect');
    list({ [NAME]: { file: sha(data), takes: [] } });
    expect(() => packOf(1, folder)).toThrow('no takes');
  });
});

describe('The fingerprint', () => {
  const e = (more: Partial<Effect> = {}): Effect => ({ level: 'gun', len: 0.3, variants: 2, paint: (s) => { s.burst(0.2, 0.5, 'lowpass', 900, 300); s.ring(800, 0.2, 0.3); }, ...more });
  it('is the same again, whatever came before and whatever chance does', () => {
    const one = printOf(e());
    printOf(voices.EFFECTS[5]!);
    Math.random();
    expect(printOf(e())).toBe(one);
  });
  it('notices what is drawn differently, and nothing that only matters while playing', () => {
    const one = printOf(e());
    expect(printOf(e({ level: 'hit', trim: 3, gate: 50, room: 'far' }))).toBe(one);
    for (const other of [
      { len: 0.31 }, { variants: 3 }, { deep: true }, { paint: () => {} },
      { paint: ((s) => { s.burst(0.2, 0.5, 'lowpass', 900, 301); s.ring(800, 0.2, 0.3); }) as Effect['paint'] },
      { paint: ((s) => { s.burst(0.2, 0.5, 'highpass', 900, 300); s.ring(800, 0.2, 0.3); }) as Effect['paint'] },
      { paint: ((s, v) => { s.burst(0.2, 0.5, 'lowpass', 900, 300); s.ring(800 + v, 0.2, 0.3); }) as Effect['paint'] },
      { paint: ((s) => s.driven(2, 1, (d) => { d.burst(0.2, 0.5, 'lowpass', 900, 300); d.ring(800, 0.2, 0.3); })) as Effect['paint'] },
    ]) expect(printOf(e(other)), JSON.stringify(other)).not.toBe(one);
    const driven = (drive: number) => printOf(e({ paint: (s) => s.driven(drive, 1, (d) => d.thump(100, 50, 0.2, 1)) }));
    expect(driven(2)).not.toBe(driven(3));
  });
});

describe('What a game needs', () => {
  it('everything with a level belongs to its weapon or ability', () => {
    for (const s of lab.samples()) if (s.level) for (const e of lab.effectsOf(s)) expect(files.heardWith([s.level.of]).has(e), s.id).toBe(true);
    // Together they are all, and one character is far less
    const { weapons, abilities } = CHARACTERS.gunner, some = files.heardWith([...weapons, ...abilities]);
    expect(some.size).toBeLessThan(voices.EFFECTS.length / 3);
  });
  it('nothing else is heard in a fight', () => {
    for (const id of FIGHTS) {
      const f = new Fight(id), told = new Set<Effect>();
      // Crates bring other weapons
      const ids = new Set<string>(), carry = () => { for (const p of f.sim.players) for (const { id: w } of [...p.weapons, ...p.abilities]) ids.add(w); };
      for (let i = 0; i < 20 / TICK; i++, carry()) for (const e of f.step(TICK * 1.0001)) (sounds.EVENT_SOUNDS[e.t] as ((e: unknown, say: (x?: Effect | null) => void, tier: number) => void) | null)?.(e, (x) => { if (x) told.add(x); }, 2);
      const ready = files.heardWith(ids);
      expect(told.size).toBeGreaterThan(15);
      expect([...told].filter((e) => !ready.has(e)).map(files.nameOf)).toEqual([]);
    }
  });
});

const settle = async (n = 40) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

describe('The files', () => {
  const can = async () => {};
  const load = async (i: number) => { const b = pack(i) as Buffer; return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
  it('come in three packs, one after the other, and only while they are wanted', async () => {
    const asked: string[] = [], shelf = new files.EffectFiles(async (url) => { asked.push(url); return load(asked.length - 1); }, can);
    let wanted = false;
    const more = vi.fn(), pistol = sounds.WEAPON_SOUNDS.pistol!.shot!, bat = sounds.WEAPON_SOUNDS.bat!.strike!;
    await shelf.load(() => wanted, more);
    expect(asked).toEqual([]);
    wanted = true;
    more.mockImplementationOnce(() => { expect(shelf.of(pistol)).not.toBeNull(); expect(shelf.of(bat)).toBeNull(); });
    await Promise.all([shelf.load(() => wanted, more), shelf.load(() => wanted, more)]);
    expect([asked.length, more.mock.calls.length, shelf.complete]).toEqual([3, 3, true]);
    expect(voices.EFFECTS.filter((e) => !shelf.of(e))).toEqual([]);
  });
  it('one that fails is tried again with the next call', async () => {
    let n = 0;
    const shelf = new files.EffectFiles(async () => { if (n++ === 0) throw new Error('offline'); return load(0); }, can);
    await shelf.load(() => true, () => {});
    expect([n, shelf.complete]).toEqual([1, false]);
    await shelf.load(() => n < 2, () => {});
    expect(shelf.of(sounds.WEAPON_SOUNDS.pistol!.shot!)).not.toBeNull();
  });
  it('a browser that decodes none gets one pack and no more, one bad file stays alone', async () => {
    let n = 0;
    const [a, b] = files.alwaysHeard(), none = new files.EffectFiles(async () => { n++; return load(0); }, async () => { throw new Error('EncodingError'); });
    await none.load(() => true, () => {}); await none.load(() => true, () => {});
    expect([n, none.refused, none.of(a!)]).toEqual([1, true, null]);
    let calls = 0;
    const one = new files.EffectFiles(async () => load(0), can);
    await one.load(() => calls++ < 1, () => {});
    one.bad(a!);
    expect([one.refused, one.of(a!)]).toEqual([false, null]);
    expect(one.of(b!)).not.toBeNull();
  });
});

describe('Voices', () => {
  let started: { at: number; length: number }[] = [], rendering = 0, most = 0, rendered = 0, refuse = false, decoded = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  class Node { gain = param(); frequency = param(); Q = param(); pan = param(); playbackRate = param(); buffer: unknown = null; connect<T>(to: T): T { return to; } disconnect() {} stop() {} start(_t = 0, at = 0, length = 0) { if (length) started.push({ at, length }); } }
  class Context {
    destination = {}; sampleRate = RATE; currentTime = 0;
    constructor(_c = 1, private readonly size = 1) {}
    async startRendering() { rendering++; rendered++; most = Math.max(most, rendering); await settle(3); rendering--; const b = new FakeBuffer({ length: this.size, sampleRate: RATE }); b.data.fill(0.5); return b; }
    async decodeAudioData() { if (refuse) throw new Error('EncodingError'); decoded++; return new FakeBuffer({ length: RATE * 2, sampleRate: RATE }); }
  }
  for (const kind of ['Gain', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'StereoPanner']) Object.defineProperty(Context.prototype, `create${kind}`, { value: () => new Node() });
  beforeEach(() => { vi.stubGlobal('OfflineAudioContext', Context); started = []; rendering = most = rendered = decoded = 0; refuse = false; });

  const plain = (): Effect => ({ level: 'gun', len: 0.2, paint: (s) => s.crack(1, 1000) });
  const takes = [{ at: 0.02, length: 0.1, db: -20, peak: 0.7 }, { at: 0.16, length: 0.2, db: -20, peak: 0.7 }];
  const setup = (has: (e: Effect) => boolean) => {
    const bad = vi.fn(), v = new voices.Voices(new Context() as unknown as BaseAudioContext, {} as AudioNode, { of: (e) => (has(e) ? { data: new Uint8Array(4), takes } : null), bad });
    started = [];
    return { v, bad };
  };

  it('a file is decoded when it is needed, once, and only its own piece is played', async () => {
    const { v } = setup(() => true), e = plain();
    v.play(e); v.play(e);
    await settle();
    v.play(e);
    expect([decoded, rendered, started.length, v.state.drawn, v.state.lost.length]).toEqual([1, 0, 3, 0, 0]);
    for (const s of started) expect(takes.some((t) => t.at === s.at && t.length === s.length)).toBe(true);
  });
  it('what a game does not need any more makes room, and is heard again all the same', async () => {
    const { v } = setup(() => true), [a, b] = [plain(), plain()];
    await v.want(new Set([a, b]));
    const both = v.state.bytes;
    await v.want(new Set([b]));
    expect([decoded, v.state.bytes]).toEqual([2, both / 2]);
    v.play(a);
    await settle();
    expect([decoded, started.length]).toEqual([3, 1]);
  });
  it('without files nothing is drawn ahead, and then one at a time', async () => {
    refuse = true;
    const all = Array.from({ length: 5 }, plain), { v, bad } = setup(() => true);
    await v.want(new Set(all));
    expect([bad.mock.calls.length, rendered]).toEqual([5, 0]);
    for (const e of all) v.play(e);
    await settle(200);
    expect([most, started.length, v.state.lost.length]).toEqual([1, 5, 0]);
    expect(rendered).toBe(5); // the other variants wait for a quiet moment
    await vi.waitFor(() => expect(rendered).toBe(15));
    expect(most).toBe(1);
  });
  it('a file that comes later takes over from what was drawn', async () => {
    let there = false;
    const { v } = setup(() => there), e = plain();
    v.play(e);
    await settle();
    there = true;
    await vi.waitFor(() => expect(decoded).toBe(1));
    expect(rendered).toBe(1);
    // Room is made and it is gone again: then it is drawn again instead of staying silent
    await v.want(new Set());
    there = false; started = [];
    v.play(e);
    await settle();
    expect(started.length).toBe(1);
  });
});
