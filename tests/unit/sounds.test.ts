import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ABILITIES, FEEDS, WEAPONS, ZOMBIES, weapon, type AbilityId, type Feed, type UnitKind, type WeaponId } from '../../src/sim/content';
import type { GameEvent } from '../../src/sim/sim';
import { UNIT_KINDS } from '../../src/sim/units';

// Node has no Web Audio. This one makes no sound, but it counts and complains like the real one.
const RATE = 48_000;
let made = 0, now = 0, painted: { start: number; stop: number }[] = [];
const param = () => {
  const p = { value: 0, last: 0 };
  const positive = (v: number) => { if (!(v > 0) || !Number.isFinite(v)) throw new RangeError(`An exponential ramp cannot go to or from ${v}`); };
  return Object.assign(p, {
    setValueAtTime: (v: number, t: number) => { if (!Number.isFinite(v) || !(t >= 0)) throw new RangeError(`${v} at ${t}`); p.value = v; },
    linearRampToValueAtTime: (v: number) => { p.value = v; }, setTargetAtTime: () => {}, cancelScheduledValues: () => {},
    exponentialRampToValueAtTime: (v: number) => { positive(p.value); positive(v); p.value = v; },
  });
};
class FakeNode {
  gain = param(); frequency = param(); Q = param(); pan = param(); playbackRate = param();
  threshold = param(); ratio = param(); knee = param(); attack = param(); release = param();
  buffer: unknown = null;
  private from = -1;
  constructor() { made++; }
  connect<T>(to: T): T { return to; }
  disconnect(): void {}
  start(t = 0): void { this.from = t; }
  stop(t = 0): void { painted.push({ start: this.from, stop: t }); }
}
class FakeBuffer {
  readonly data: Float32Array[];
  readonly length: number; readonly sampleRate: number; readonly duration: number;
  constructor({ length, sampleRate, numberOfChannels = 1 }: { length: number; sampleRate: number; numberOfChannels?: number }) {
    this.length = length; this.sampleRate = sampleRate; this.duration = length / sampleRate;
    this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  getChannelData(i: number): Float32Array { return this.data[i]!; }
  copyToChannel(d: Float32Array, i: number): void { this.data[i]!.set(d); }
}
class FakeContext {
  destination = {}; state = 'running'; sampleRate = RATE;
  constructor(_channels = 1, private readonly size = 1) {}
  get currentTime(): number { return now; }
  addEventListener(): void {}
  async resume(): Promise<void> {}
  async startRendering(): Promise<FakeBuffer> {
    const b = new FakeBuffer({ length: this.size, sampleRate: RATE });
    b.data[0]!.fill(0.5);
    return b;
  }
}
for (const kind of ['Gain', 'BiquadFilter', 'BufferSource', 'Oscillator', 'WaveShaper', 'Convolver', 'StereoPanner', 'DynamicsCompressor'])
  Object.defineProperty(FakeContext.prototype, `create${kind}`, { value: () => new FakeNode() });

vi.mock('../../src/render/renderer', () => ({ PLAYER_CSS: [], rand: () => 0 }));
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('document', { documentElement: {}, querySelectorAll: () => [] });
vi.stubGlobal('AudioContext', FakeContext);
vi.stubGlobal('OfflineAudioContext', FakeContext);
vi.stubGlobal('AudioBuffer', FakeBuffer);

let sounds: typeof import('../../src/sounds'), voices: typeof import('../../src/voices'), audio: typeof import('../../src/audio'), Synth: typeof import('../../src/synth').Synth;
beforeAll(async () => {
  [sounds, voices, audio, { Synth }] = await Promise.all([import('../../src/sounds'), import('../../src/voices'), import('../../src/audio'), import('../../src/synth')]);
});
beforeEach(() => { made = 0; now = 0; painted = []; });

type Effect = import('../../src/voices').Effect;
const heard = (e: GameEvent): Effect[] => {
  const all: Effect[] = [];
  (sounds.EVENT_SOUNDS[e.t] as ((e: GameEvent, say: (x: Effect | null | undefined) => void) => void) | null)?.(e, (x) => { if (x) all.push(x); });
  return all;
};
const at = { x: 0, y: 0, a: 0, player: 0 };
const ids = Object.keys(WEAPONS) as WeaponId[];
/** One of every event, with every variety that sounds different */
const EVERY: GameEvent[] = [
  { t: 'form', of: 'pistol', tier: 4, kind: 2, ...at, a: 0, n: 0, seen: false },
  ...ids.flatMap((id): GameEvent[] => [
    ...(weapon(id).kind === 'ranged' ? [{ t: 'shot' as const, ...at, weapon: id }, { t: 'dry' as const, player: 0, weapon: id }] : []),
    ...(weapon(id).kind === 'melee' ? [0, 3].map((hits) => ({ t: 'swing' as const, player: 0, weapon: id, hits })) : []),
    ...(weapon(id).feed ? (['reload', 'reloaded'] as const).map((t) => ({ t, player: 0, weapon: id })) : []),
    ...(weapon(id).feed && FEEDS[weapon(id).feed!].single ? [{ t: 'insert' as const, player: 0, weapon: id }] : []),
  ]),
  ...(Object.keys(ABILITIES) as AbilityId[]).filter((id) => id !== 'dash').flatMap((id) => [0, 1].map((strength): GameEvent => ({ t: 'ability', ...at, id, strength }))),
  ...UNIT_KINDS.map((kind: UnitKind): GameEvent => ({ t: 'broken', kind, x: 0, y: 0 })),
  ...ZOMBIES.map((_, type): GameEvent => ({ t: 'kill', ...at, type, force: 100 })),
  ...([0, 1, 2, 3] as const).map((how): GameEvent => ({ t: 'block', player: 0, how })),
  ...[false, true].flatMap((yes): GameEvent[] => [
    { t: 'hit', ...at, dmg: 5, crit: yes, flame: false }, { t: 'explosion', x: 0, y: 0, r: yes ? 60 : 200, acid: yes }, { t: 'ignite', x: 0, y: 0, r: 40, big: yes }, { t: 'wave', n: 1, bosses: yes ? [5] : [] }, { t: 'brood', what: yes ? 'scream' : 'lay', x: 0, y: 0 }, { t: 'grave', what: yes ? 'up' : 'dig', x: 0, y: 0, a: 0 },
  ]),
  ...(['comes', 'passes'] as const).map((what): GameEvent => ({ t: 'train', what, x: 0, y: 0 })), { t: 'topple', n: 0, x: 0, y: 0 }, { t: 'spit', x: 0, y: 0 }, { t: 'splash', x: 0, y: 0 }, { t: 'chip', x: 0, y: 0 }, { t: 'hurt', player: 0, dmg: 5 }, { t: 'coin', id: 1, x: 0, y: 0, value: 1 }, { t: 'leech', player: 0, x: 0, y: 0 },
  { t: 'stab', ...at, dmg: 9 }, { t: 'healed', player: 0, hp: 9 }, { t: 'windup', x: 0, y: 0, r: 20 }, { t: 'fury' }, { t: 'cleared', n: 1, lost: 0 }, { t: 'gathered', player: 0, hp: 3 }, { t: 'goal' }, { t: 'over' },
  ...(['ice', 'volt'] as const).map((kind): GameEvent => ({ t: 'barrel', kind, x: 0, y: 0, r: 150 })), ...[false, true].map((gone): GameEvent => ({ t: 'looter', x: 0, y: 0, gone })),
  { t: 'tool', player: 0, weapon: 'trap', x: 0, y: 0 },
  ...(['weapon', 'medical', 'supply'] as const).flatMap((kind) => [false, true].map((open): GameEvent => ({ t: 'crate', kind, x: 0, y: 0, open }))),
  ...(['railgun', 'tesla', 'chicken'] as const).map((id): GameEvent => ({ t: 'prize', player: 0, weapon: id })), { t: 'reel', player: 0 }, { t: 'spent', player: 0 },
  ...[false, true].map((gone): GameEvent => ({ t: 'supply', x: 0, y: 0, gone })), ...(['starts', 'stopped', 'out'] as const).map((how): GameEvent => ({ t: 'generator', x: 0, y: 0, how })),
  { t: 'trophy', ...at }, { t: 'claim' }, { t: 'award', player: 0, id: 'exo', ...at },
  ...(['down', 'touchdown', 'dash', 'dodge', 'saved', 'appear', 'revived', 'spared', 'drawn'] as const).map((t): GameEvent => ({ t, player: 0 })),
];

describe('Everything that happens has a sound', () => {
  it('every weapon, ability and event', () => {
    for (const e of EVERY) expect(heard(e).length, JSON.stringify(e)).toBeGreaterThan(0);
  });

  it('only what is heard elsewhere or not at all is silent', () => {
    const silent = Object.entries(sounds.EVENT_SOUNDS).filter(([, s]) => !s).map(([t]) => t).sort();
    expect(silent).toEqual(['bet', 'bolt', 'buy', 'catches', 'dealt', 'drop', 'frag', 'landed', 'shop', 'spark', 'spawn', 'surge']);
    const tried = new Set<string>(EVERY.map((e) => e.t));
    expect(Object.keys(sounds.EVENT_SOUNDS).filter((t) => !silent.includes(t) && !tried.has(t)), 'This test does not try them').toEqual([]);
    expect(sounds.ABILITY_SOUNDS.dash).toBeNull();
    expect(heard({ t: 'hit', ...at, dmg: 1, crit: false, flame: true }), 'flames hit all the time').toEqual([]);
  });

  it('no two weapons sound the same, a hit is more than a swing through the air', () => {
    const own = ids.filter((id) => weapon(id).kind !== 'shield').map((id) => sounds.WEAPON_SOUNDS[id]!);
    expect(new Set(own.map((w) => w.shot ?? w.strike)).size).toBe(own.length);
    for (const w of own) expect(!!w.shot || (!!w.swing && !!w.strike)).toBe(true);
    for (const feed of Object.keys(FEEDS) as Feed[]) expect(!!sounds.FEED_SOUNDS[feed].insert).toBe(FEEDS[feed].single);
  });
});

describe('Effects', () => {
  it('draw something the browser accepts, and all of it is over in time', () => {
    expect(voices.EFFECTS.length).toBeGreaterThan(100);
    for (const e of voices.EFFECTS) {
      const name = `${e.level} ${e.len} ${e.paint}`;
      for (let variant = 0; variant < (e.variants ?? 3); variant++) {
        painted = [];
        const c = new FakeContext() as unknown as BaseAudioContext;
        e.paint(new Synth(c, c.destination), variant);
        expect(painted.length, name).toBeGreaterThan(0);
        for (const p of painted) { expect(p.start, name).toBeGreaterThanOrEqual(0); expect(p.stop, name).toBeGreaterThan(p.start); expect(p.stop, `cut off: ${name}`).toBeLessThanOrEqual(e.len + 0.02); }
      }
    }
  });

  it('loudness is that of the broadcasting standard', () => {
    // The weighting lifts the 997 Hz of the reference tone by 0.69 dB
    const sine = (a: number) => Float32Array.from({ length: RATE / 2 }, (_, i) => a * Math.sin((2 * Math.PI * 997 * i) / RATE));
    expect(voices.loudness(sine(1), RATE).db).toBeCloseTo(-3.01 + 0.69, 1);
    expect(voices.loudness(sine(1), RATE).db - voices.loudness(sine(0.5), RATE).db).toBeCloseTo(6.02, 1);
    const short = new Float32Array(RATE); short.set(sine(1).subarray(0, 4800));
    expect(voices.loudness(short, RATE).end).toBeLessThan(4801);
  });

  it('what matters more is louder', () => {
    const L = voices.LEVELS;
    for (const [more, less] of [['blast', 'heavy'], ['heavy', 'gun'], ['gun', 'rapid'], ['strike', 'swing'], ['kill', 'hit'], ['body', 'kill'], ['alarm', 'body'], ['rapid', 'coin']] as const) expect(L[more].db, `${more} ${less}`).toBeGreaterThan(L[less].db);
  });
});

const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };

describe('Playing', () => {
  it('nothing happens and nothing breaks before the first input', () => {
    const s = new audio.Sound();
    s.play(EVERY); s.ui('ok');
    expect(made).toBe(0);
  });

  describe('while the browser refuses sound', () => {
    let allowed = false, changed = () => {};
    class Refused extends FakeContext {
      override state = 'suspended';
      override addEventListener(_type?: string, then?: () => void): void { changed = then!; }
      override async resume(): Promise<void> {
        if (!allowed) throw new Error('NotAllowedError');
        this.state = 'running';
        changed();
      }
    }
    beforeEach(() => { allowed = false; vi.stubGlobal('AudioContext', Refused); });
    afterEach(() => { vi.stubGlobal('AudioContext', FakeContext); vi.useRealTimers(); });

    it('nothing is lined up, and the first input starts the same context once', async () => {
      vi.useFakeTimers({ toFake: ['performance'] });
      const s = new audio.Sound(), attach = vi.spyOn(s.tracks, 'attach');
      s.unlock();
      made = 0;
      for (let i = 0; i < 5; i++) { s.unlock(); s.ui('move'); s.play(EVERY); }
      await settle();
      expect([made, attach.mock.calls.length]).toEqual([0, 0]);
      vi.advanceTimersByTime(1000);
      allowed = true;
      const play = vi.spyOn(voices.Voices.prototype, 'play');
      s.unlock(); await settle(); s.unlock(); await settle();
      expect(play).not.toHaveBeenCalled(); // too late for what was pressed a second ago
      expect(attach).toHaveBeenCalledTimes(1);
      play.mockRestore();
    });

    it('the sound of the input that allows it is heard once', async () => {
      const s = new audio.Sound(), play = vi.spyOn(voices.Voices.prototype, 'play');
      s.unlock(); await settle();
      allowed = true;
      s.unlock(); s.ui('ok');
      changed(); await settle(); changed();
      expect(play).toHaveBeenCalledTimes(1);
      play.mockRestore();
    });
  });

  it('muted, not a single node is made', async () => {
    const s = new audio.Sound();
    s.unlock(); await settle();
    s.toggle();
    made = 0;
    s.play(EVERY.filter((e) => e.t === 'shot')); s.ui('buy');
    expect(made).toBe(0);
    s.toggle();
    s.play(EVERY.filter((e) => e.t === 'shot'));
    await settle();
    expect(made).toBeGreaterThan(0);
  });

  const full = async (levels: readonly Effect[]) => {
    const v = new voices.Voices(new FakeContext() as unknown as BaseAudioContext, {} as AudioNode);
    for (const e of levels) v.play(e);
    await settle();
    return v;
  };
  const plain = (level: keyof typeof voices.LEVELS, more: Partial<Effect> = {}): Effect => ({ level, len: 1, paint: (s) => s.crack(1, 1000), ...more });

  it('a mass of the same takes only a few voices, and one new node each', async () => {
    const hit = plain('hit'), v = await full([hit]);
    for (let i = 0; i < 50; i++) v.play(hit);
    expect(v.busy).toBe(voices.LEVELS.hit.most);
    made = 0;
    v.play(hit);
    expect(made).toBe(1);
    now = 5;
    expect(v.busy).toBe(0);
  });

  it('there is a limit for all together, and what matters still gets through', async () => {
    const all = (Object.keys(voices.LEVELS) as (keyof typeof voices.LEVELS)[]).map((l) => plain(l)), v = await full(all);
    for (let i = 0; i < 20; i++) for (const e of all) if (e.level !== 'alarm') v.play(e);
    const before = v.busy;
    expect(before).toBeLessThanOrEqual(32);
    made = 0;
    v.play(all.find((e) => e.level === 'alarm')!);
    expect(made).toBeGreaterThan(0);
    expect(v.busy).toBeLessThanOrEqual(32);
  });

  it('a gate counts for each player and each effect on its own', async () => {
    const shot = plain('gun', { gate: 1000 }), v = await full([plain('gun')]);
    const start = v.busy;
    v.play(shot, { player: 0 }); v.play(shot, { player: 0 }); v.play(shot, { player: 1 });
    await settle();
    expect(v.busy - start).toBe(2);
  });

  it('others are quieter, far away is quieter, the side is only a hint', () => {
    const players = [{ x: 100, y: 100, alive: true }, { x: 900, y: 100, alive: true }], ears = audio.earsOf(players, [0])!;
    expect(ears).toEqual({ x: 100, y: 100 });
    expect(audio.placed(players[0], ears, true)).toEqual({ gain: 1, pan: 0 });
    const other = audio.placed(players[1], ears, false);
    expect(other.gain).toBeLessThan(0.6); expect(other.gain).toBeGreaterThan(0.2);
    expect(other.pan).toBeCloseTo(0.6);
    // Down: listening to the others
    expect(audio.earsOf([{ ...players[0]!, alive: false }, players[1]!], [0])).toEqual({ x: 900, y: 100 });
    expect(audio.earsOf([], [])).toBeNull();
    expect(audio.placed(undefined, null, true)).toEqual({ gain: 1, pan: 0 });
  });
});
