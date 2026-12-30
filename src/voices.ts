/**
 * Plays effects. Each one is in memory in a few variants, brought to the loudness of its level and played from there. So
 * a sound costs one new node, however many layers it has. It comes out of its file (see effectfiles.ts), and only if that
 * is missing it is drawn (synth.ts) and rendered here.
 */
import { Synth, vary } from './synth';

export interface LevelDef {
  /** Loudness in dB: K-weighted like in broadcasting, of the loudest tenth of a second */
  db: number;
  /** When voices run out, the lower ones have to go */
  priority: number;
  /** So many at once */
  most: number;
}
/** The common level plan. Balancing the loudness of effects against each other happens here. */
export const LEVELS = {
  // What everybody has to notice
  alarm: { db: -14, priority: 9, most: 3 },
  menu: { db: -25, priority: 9, most: 3 },
  body: { db: -16, priority: 8, most: 4 },
  blast: { db: -8.5, priority: 7, most: 4 },
  special: { db: -13, priority: 7, most: 4 },
  skill: { db: -18, priority: 6, most: 5 },
  heavy: { db: -13.5, priority: 6, most: 4 },
  gun: { db: -17, priority: 5, most: 5 },
  rapid: { db: -20, priority: 4, most: 8 },
  strike: { db: -17, priority: 5, most: 5 },
  kill: { db: -22, priority: 4, most: 5 },
  flame: { db: -26, priority: 3, most: 6 },
  coin: { db: -27, priority: 3, most: 3 },
  load: { db: -26, priority: 3, most: 4 },
  swing: { db: -28, priority: 2, most: 4 },
  hit: { db: -30, priority: 1, most: 4 },
} as const satisfies Record<string, LevelDef>;
export type Level = keyof typeof LEVELS;

/** How much of a sound comes back from the surroundings */
const ROOMS = { none: 0, near: 0.1, far: 0.3 } as const;
export type Room = keyof typeof ROOMS;

export interface Effect {
  level: Level;
  /** Seconds until even the last bit of it is over */
  len: number;
  /** variant: 0, 1, 2 ... */
  paint: (s: Synth, variant: number) => void;
  /** Louder or quieter than its level, in dB */
  trim?: number;
  room?: Room;
  variants?: number;
  /** The same player makes it at most once within so many milliseconds */
  gate?: number;
  /** Goes down into the bass, which otherwise belongs to the music */
  deep?: boolean;
  /** Abilities: for a second press that does something of its own (see Kit.recasts) */
  again?: Effect;
}
/** Every effect there is */
export const EFFECTS: Effect[] = [];
export function effect(level: Level, len: number, paint: Effect['paint'], more: Omit<Effect, 'level' | 'len' | 'paint'> = {}): Effect {
  const e = { level, len, paint, ...more };
  EFFECTS.push(e);
  return e;
}

export interface Where {
  /** Who makes it, for the gate. -1: nobody in particular */
  player?: number;
  gain?: number;
  /** -1 left to 1 right */
  pan?: number;
  /** Makes this one higher or lower */
  rate?: number;
}

const STRIPS = 32;
/** A sound that is not in memory yet may come so many milliseconds late, after that it is left out */
const LATE = 150;
/** Milliseconds before a further variant is drawn, so that no frame is late because of it */
const REST = 16;
/** Seconds a voice takes to make room for another */
const CUT = 0.006;
/** No peak sticks out further above the loudness than this, in dB. Otherwise tiny clicks would be the loudest of all. */
const CREST = 19;
/** Long sounds come seldom, there two are enough */
export const variantsOf = (e: Effect): number => e.variants ?? (e.len > 0.9 ? 2 : 3);
export const RATE = 48_000;
const LOWEST = 65, DEEPEST = 26;

/** One way out, used again and again */
interface Strip { gain: GainNode; pan: StereoPannerNode; room: Room; source: AudioBufferSourceNode | null; until: number; level: Level; priority: number }
/** A variant of an effect in memory: where in the buffer, in seconds, and what brings it to its loudness */
export interface Take { buffer: AudioBuffer; at: number; length: number; gain: number }
/** How loud a variant is before that: see loudness() */
export interface Measured { db: number; peak: number }
/** All variants of an effect in one compressed file, `at` and `length` in seconds */
export interface Filed { data: Uint8Array<ArrayBuffer>; takes: readonly (Measured & { at: number; length: number })[] }
/** Where the files come from. null: there is none for this effect, or not yet. */
export interface Files { of(e: Effect): Filed | null | Promise<Filed | null>; /** This one could not be decoded */ bad(e: Effect): void }

/** K-weighting of ITU-R BS.1770 for this rate: two filters that hear like ears do */
export function loudness(d: Float32Array, rate: number): { db: number; peak: number; end: number } {
  const stage = (f: number, q: number, shelf: number) => {
    const k = Math.tan((Math.PI * f) / rate), a0 = 1 + k / q + k * k, vh = 10 ** (shelf / 20), vb = vh ** 0.4996667741545416;
    const b = shelf ? [(vh + (vb * k) / q + k * k) / a0, (2 * (k * k - vh)) / a0, (vh - (vb * k) / q + k * k) / a0] : [1, -2, 1];
    return [...b, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0] as [number, number, number, number, number];
  };
  const [a, b, c, e, f] = stage(1681.974450955533, 0.7071752369554196, 3.999843853973347), [g, h, i, m, n] = stage(38.13547087602444, 0.5003270373238773, 0);
  const block = Math.round(rate / 100);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0, sum = 0, peak = 0, window = 0, best = 0;
  const blocks: number[] = [];
  for (let j = 0; j < d.length; j++) {
    const x = d[j]!, y = a * x + b * x1 + c * x2 - e * y1 - f * y2, z = g * y + h * y1 + i * y2 - m * z1 - n * z2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
    peak = Math.max(peak, Math.abs(x));
    sum += z * z;
    if (j % block !== block - 1) continue;
    blocks.push(sum);
    window += sum - (blocks.at(-11) ?? 0);
    best = Math.max(best, window);
    sum = 0;
  }
  best = Math.max(best, window + sum);
  let end = d.length;
  while (end > 0 && Math.abs(d[end - 1]!) < peak * 0.002) end--;
  return { db: 10 * Math.log10(Math.max(1e-12, best / (block * 10))), peak, end };
}

/** Everything a variant is made of. The bass of most effects stays out. */
export function draw(c: BaseAudioContext, e: Effect, variant: number): void {
  const low = c.createBiquadFilter();
  low.type = 'highpass'; low.frequency.value = e.deep ? DEEPEST : LOWEST;
  low.connect(c.destination);
  e.paint(new Synth(c, low), variant);
}
/** What brings a variant to the loudness of its level */
export function gainOf(e: Effect, { db, peak }: Measured): number {
  const wanted = LEVELS[e.level].db + (e.trim ?? 0);
  return peak ? Math.min(10 ** ((wanted - db) / 20), 10 ** ((wanted + CREST) / 20) / peak) : 0;
}
export async function render(e: Effect, variant: number, rate: number): Promise<Measured & { buffer: AudioBuffer }> {
  const c = new OfflineAudioContext(1, Math.ceil(e.len * rate), rate);
  draw(c, e, variant);
  const d = (await c.startRendering()).getChannelData(0), { db, peak, end } = loudness(d, rate);
  // Nobody hears the last bit, so it does not have to stay in memory
  const buffer = new AudioBuffer({ length: Math.max(1, end), sampleRate: rate });
  buffer.copyToChannel(d.subarray(0, end), 0);
  return { buffer, db, peak };
}
/** The variants of a file. Decoding happens in a thread of the browser. */
async function decode(e: Effect, { data, takes }: Filed, rate: number): Promise<Take[]> {
  // Its own rate, otherwise a device with 192 kHz would need four times the memory. Decoding takes the data away, hence the copy.
  const buffer = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data.slice().buffer), last = takes.at(-1)!;
  if (buffer.duration < last.at + last.length) throw new Error('cut off');
  return takes.map((t) => ({ buffer, at: t.at, length: t.length, gain: gainOf(e, t) }));
}

/** Seconds of echo. It is the only thing that is computed all the time, so it is as short as it can be: big sounds bring a tail of their own. */
const ECHO = 0.34;
/** What comes back from the ruins around: a few early echoes and a short dark tail, different left and right */
function surroundings(rate: number): AudioBuffer {
  const len = Math.round(rate * ECHO), b = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: rate });
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = Math.round(rate * 0.018); i < len; i++) {
      const t = i / rate, dull = 0.12 + 0.5 * Math.exp(-t * 9);
      low += ((Math.random() * 2 - 1) * Math.exp(-t * 9) - low) * dull;
      d[i] = low * (1 - t / ECHO);
    }
    for (const [t, v] of [[0.023, 0.8], [0.041, 0.6], [0.067, 0.5], [0.109, 0.4]] as const) d[Math.round((t + ch * 0.0047) * rate)]! += v;
  }
  return b;
}

/** A variant that has to be drawn */
interface Job { e: Effect; variant: number; done: () => void }

export class Voices {
  private readonly strips: Strip[] = [];
  private readonly rooms: Record<Room, AudioNode>;
  /** The variants there are so far. The first one is enough to play it. */
  private readonly takes = new Map<Effect, Take[]>();
  /** Those whose variants came out of a file. What was drawn stays: doing it again costs more than keeping it. */
  private readonly filed = new Set<Effect>();
  private readonly loading = new Map<Effect, Promise<boolean>>();
  private wanted: ReadonlySet<Effect> = new Set();
  private readonly drawing = new Map<Effect, Promise<void>>();
  private readonly urgent: Job[] = [];
  private readonly others: Job[] = [];
  private busyDrawing = false;
  /** Ends the pause before a further variant */
  private hurry = (): void => {};
  private painted = 0;
  private readonly lost = new Set<Effect>();
  private readonly latest = new Map<Effect, Take>();
  private readonly last = new Map<Effect, number[]>();
  private readonly rate: number;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, private readonly files?: Files) {
    this.rate = Math.min(RATE, ctx.sampleRate);
    const echo = ctx.createConvolver(), low = ctx.createBiquadFilter();
    echo.buffer = surroundings(ctx.sampleRate);
    low.type = 'highpass'; low.frequency.value = 140;
    // Mono on the way in, it comes back in stereo
    low.channelCount = 1; low.channelCountMode = 'explicit';
    low.connect(echo).connect(out);
    const room = (name: Room): AudioNode => {
      const bus = ctx.createGain(), send = ctx.createGain();
      send.gain.value = ROOMS[name];
      bus.connect(out);
      if (ROOMS[name]) bus.connect(send).connect(low);
      return bus;
    };
    this.rooms = { none: room('none'), near: room('near'), far: room('far') };
  }

  /**
   * These are going to be heard: they are decoded one after the other, so that nothing has to wait for them. What came out
   * of a file and is not among them makes room. Call it again when there are more files.
   */
  async want(effects: ReadonlySet<Effect>): Promise<void> {
    this.wanted = effects;
    for (const e of this.filed) if (!effects.has(e)) this.forget(e);
    for (const e of effects) {
      if (!this.filed.has(e)) await this.unpack(e);
      if (this.wanted !== effects) return;
    }
  }

  play(e: Effect, where: Where = {}): void {
    const now = performance.now(), player = (where.player ?? -1) + 1;
    if (e.gate) {
      let last = this.last.get(e);
      if (!last) this.last.set(e, (last = []));
      if (now - (last[player] ?? -1e9) < e.gate) return;
      last[player] = now;
    }
    if (this.takes.get(e)?.length) { this.start(e, where); return; }
    void this.load(e).then(() => { if (this.takes.get(e)?.length && performance.now() - now < LATE) this.start(e, where); else this.lost.add(e); });
  }

  /** For tests: variants drawn so far, effects that came too late, and the bytes of all that is decoded */
  get state(): { drawn: number; lost: readonly Effect[]; bytes: number } {
    return { drawn: this.painted, lost: [...this.lost], bytes: [...new Set([...this.takes.values()].flat().map((t) => t.buffer))].reduce((n, b) => n + b.length * 4, 0) };
  }

  /** Voices sounding right now */
  get busy(): number { return this.strips.filter((s) => s.until > this.ctx.currentTime).length; }

  /** Until it can be played: out of its file, or drawn */
  private async load(e: Effect): Promise<void> {
    if (!(await this.unpack(e))) await this.drawn(e);
  }

  /** Decodes its file. false: it has to be drawn. */
  private unpack(e: Effect): Promise<boolean> {
    let l = this.loading.get(e);
    if (!l) {
      l = this.decoded(e).finally(() => this.loading.delete(e));
      this.loading.set(e, l);
    }
    return l;
  }
  private async decoded(e: Effect): Promise<boolean> {
    const file = await this.files?.of(e);
    if (!file) return false;
    try {
      const takes = await decode(e, file, this.rate);
      this.takes.set(e, takes);
      this.filed.add(e);
      return true;
    } catch { this.files!.bad(e); return false; }
  }
  private forget(e: Effect): void {
    this.filed.delete(e);
    this.takes.delete(e);
    this.latest.delete(e);
    this.drawing.delete(e);
  }

  // ── Without a file ───────────────────────────────────────────────

  /** Until the first variant is there. The others follow when nothing else has to be drawn. */
  private drawn(e: Effect): Promise<void> {
    let l = this.drawing.get(e);
    if (!l) {
      l = new Promise((done) => { this.urgent.push({ e, variant: 0, done }); });
      this.drawing.set(e, l);
      for (let i = 1; i < variantsOf(e); i++) this.others.push({ e, variant: i, done: () => {} });
      this.hurry();
      if (!this.busyDrawing) void this.drawAll();
    }
    return l;
  }
  /** One at a time, whatever is waited for first */
  private async drawAll(): Promise<void> {
    this.busyDrawing = true;
    while (this.urgent.length || this.others.length) {
      if (!this.urgent.length) await new Promise<void>((done) => { this.hurry = done; setTimeout(done, REST); });
      const { e, variant, done } = (this.urgent.shift() ?? this.others.shift())!;
      // Meanwhile its file may have come, then that has all of them
      if (!this.filed.has(e) && !(variant && (await this.unpack(e)))) {
        this.painted++;
        // Without memory or offline rendering the game goes on without this sound
        const take = await render(e, variant, this.rate).then((t): Take => ({ buffer: t.buffer, at: 0, length: t.buffer.duration, gain: gainOf(e, t) }), () => null);
        if (take && !this.filed.has(e)) this.takes.set(e, [...(this.takes.get(e) ?? []), take]);
      }
      done();
    }
    this.busyDrawing = false;
  }

  private start(e: Effect, { gain = 1, pan = 0, rate = 1 }: Where): void {
    const { priority, most } = LEVELS[e.level], now = this.ctx.currentTime, room = e.room ?? 'none';
    let same = 0, oldest: Strip | null = null, free: Strip | null = null, weakest: Strip | null = null;
    for (const s of this.strips) {
      if (s.until <= now) { if (!free || s.room === room) free = s; continue; }
      if (s.level === e.level) { same++; if (!oldest || s.until < oldest.until) oldest = s; }
      if (s.priority <= priority && (!weakest || s.priority < weakest.priority || (s.priority === weakest.priority && s.until < weakest.until))) weakest = s;
    }
    if (!free && this.strips.length < STRIPS) free = this.strip();
    const s = same >= most ? oldest : free ?? weakest;
    if (!s) return;

    const takes = this.takes.get(e)!, i = Math.floor(Math.random() * takes.length);
    // Never the same one twice in a row
    const take = takes[i] === this.latest.get(e) ? takes[(i + 1) % takes.length]! : takes[i]!, speed = rate * vary(0.03);
    this.latest.set(e, take);
    let t = now;
    if (s.until > now) {
      s.gain.gain.setTargetAtTime(0, now, CUT / 4);
      s.source!.stop(now + CUT);
      t += CUT;
    }
    // Many of the same kind get quieter, otherwise ten kills are ten times as much
    s.gain.gain.setValueAtTime(take.gain * gain * vary(0.08) / Math.sqrt(1 + 0.25 * Math.min(same, most - 1)), t);
    s.pan.pan.setValueAtTime(pan, t);
    if (s.room !== room) { s.pan.disconnect(); s.pan.connect(this.rooms[room]); s.room = room; }
    const source = this.ctx.createBufferSource();
    source.buffer = take.buffer;
    source.playbackRate.value = speed;
    source.connect(s.gain);
    source.start(t, take.at, take.length);
    s.source = source; s.until = t + take.length / speed; s.level = e.level; s.priority = priority;
  }

  private strip(): Strip {
    const gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner();
    gain.connect(pan).connect(this.rooms.none);
    const s: Strip = { gain, pan, room: 'none', source: null, until: 0, level: 'hit', priority: 0 };
    this.strips.push(s);
    return s;
  }
}
